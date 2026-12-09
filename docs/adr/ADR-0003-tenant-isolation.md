# ADR-0003: Isolasi tenant — PostgreSQL RLS + scoping aplikasi + peran DB per konteks

| Field | Value |
|---|---|
| Status | Proposed (menunggu [APR-0005](../approvals/APR-0005.md)) |
| Date | 2026-12-09 |
| Deciders | system-architect (persetujuan manusia: APR-0005, area Security) |
| Related | PRD FR-020, FR-060, FR-061, FR-062, NFR-005, G-06; ADR-0004, ADR-0013, ADR-0016, ADR-0018; Asset_Tracker `platform_context` |

## Context
Data tenant A tidak boleh terbaca/terubah tenant B (G-06 target 0). NFR-005: isolasi di **lapisan data**, bukan hanya endpoint; ID tak dapat ditebak; cache, file, ekspor, job terikat tenant; uji lintas tenant di setiap endpoint. Data akun (password, MFA, riwayat login) bersifat **global per akun** dan tidak boleh tampil ke tenant (FR-020); Operator hanya boleh data lisensi & pesanan (§5.1); Admin teknis tanpa data bisnis tenant. Asset_Tracker sudah memakai RLS dengan setelan sesi (`platform_context`).

## Options Considered
### Option 1: Hanya scoping aplikasi (Eloquent global scope `tenant_id`)
- Pros: sederhana. Cons: satu `withoutGlobalScopes()`/query mentah/job yang lupa konteks = kebocoran; tidak memenuhi "bukan hanya endpoint".
### Option 2: Hanya RLS
- Pros: dijamin DB. Cons: kesalahan konfigurasi GUC sulit didiagnosis di aplikasi; tanpa scoping eksplisit, query lambat/planner tidak terbantu.
### Option 3: RLS **dan** scoping aplikasi (defense in depth) + peran DB per konteks
- Pros: dua lapisan independen; kebocoran butuh dua kesalahan bersamaan; preseden Asset_Tracker.
- Cons: biaya disiplin (transaksi per request, uji meta).
### Option 4: Basis data/skema per tenant
- Pros: isolasi terkuat. Cons: migrasi N kali, biaya operasional dan backup per tenant, tidak cocok dijual ke banyak perusahaan; tidak dibutuhkan pada risiko ini.

## Decision
**Option 3.**

### 1. Tabel dan penentuan lingkup
| Kelas | Contoh tabel | Perlindungan |
|---|---|---|
| **Tenant-scoped** (punya `tenant_id` NOT NULL) | `memberships`, `assignments`, `invitations`, `license_periods`, `license_systems`, `tenant_audit_entries`, `outbox_events` (kolom tenant nullable untuk event akun), pesanan tambahan | RLS `ENABLE` + `FORCE`, policy per peran |
| **Pesanan lisensi baru** | `orders` (`tenant_id` null sampai dikonfirmasi) | RLS: peran tenant hanya baris `tenant_id = app.tenant_id`; peran operator membaca semua |
| **Global-akun** | `accounts`, `credentials`, `mfa_*`, `account_sessions`, `account_audit_entries` | Tidak ada grant ke peran tenant; akses lewat peran akun dengan RLS `account_id = app.account_id` + fungsi `SECURITY DEFINER` untuk pencarian saat login |
| **Platform** | `systems`, `system_credentials`, `price_items`, `staff_accounts`, `operator_audit_entries` | Grant per peran; tanpa `tenant_id` |

### 2. Empat peran DB (kredensial berbeda, koneksi Laravel berbeda)
| Peran DB | Dipakai oleh | Hak |
|---|---|---|
| `ebp_app_tenant` | Rute Portal/Console tenant (`/api/v1/tenants/{id}/…`) | CRUD pada tabel tenant-scoped **dibatasi RLS** `tenant_id = NULLIF(current_setting('app.tenant_id', true), '')::uuid`; SELECT pada view `v_tenant_members` (nama + email saja; `security_barrier`); **tanpa** grant ke `accounts`/`credentials` |
| `ebp_app_account` | Login, MFA, sesi, profil, reset, undangan/aktivasi publik | Tabel identitas dengan RLS `account_id = app.account_id`; pencarian email lewat fungsi `SECURITY DEFINER` (kolom minimal, `search_path` terkunci) |
| `ebp_app_operator` | Rute Operator | Hanya `orders`, `price_items`, view lisensi-tenant (baca), `operator_audit_entries`, `systems` (baca). **Tidak ada** grant ke `memberships`, `assignments`, `invitations`, `tenant_audit_entries` |
| `ebp_app_system` | Worker (outbox, penjadwal, email), antarmuka integrasi mesin, dan `ProvisioningService` | Akses luas **hanya dari proses non-pengguna**; policy `TO ebp_app_system USING (true)`. Satu-satunya jalur HTTP yang menyentuhnya: konfirmasi pesanan Operator memanggil `ProvisioningService` (transaksi atomik FR-004) setelah otorisasi Operator; jalur ini wajib uji khusus. Job yang menangani data satu tenant tetap menyetel `app.tenant_id` (konteks eksplisit) |

`ebp_owner` hanya untuk migrasi (tidak dipakai aplikasi). Tidak ada peran yang `BYPASSRLS`.

### 3. Konteks per transaksi
- Middleware `ResolveTenant`: validasi bahwa sesi akun adalah anggota **aktif** tenant `{tenantId}` di URL → buka transaksi → `set_config('app.tenant_id', :id, true)` (**transaction-local**; hilang otomatis saat commit/rollback, aman terhadap koneksi yang dipakai ulang). Tanpa GUC, `NULLIF(...)` menghasilkan NULL → **tidak ada baris** (fail closed).
- Job antrian membawa `tenant_id` di payload; middleware job menyetel konteks dan menolak job tenant-scoped tanpa `tenant_id`.
- Cache: kunci selalu diawali `t:{tenantId}:`; tidak ada cache bersama lintas tenant selain data platform. File/ekspor: tidak ada di M1 (FR-047); bila ditambah, path memuat `tenantId` dan diunduh lewat otorisasi tenant.
- Scoping aplikasi: trait `BelongsToTenant` (global scope + pengisian `tenant_id` otomatis); `withoutGlobalScopes()` dilarang di luar `app/Domain/*/Infrastructure/Platform` (aturan `deptrac`/grep CI).
- FK komposit `(tenant_id, id)` antar tabel tenant-scoped sehingga baris tenant A tidak dapat mereferensikan baris tenant B.

### 4. Pengujian wajib (NFR-005)
1. **Uji meta skema**: setiap tabel dengan kolom `tenant_id` harus `relrowsecurity` dan `relforcerowsecurity` aktif serta memiliki policy — dicek di CI terhadap `pg_class`/`pg_policies`.
2. **Uji lintas tenant per endpoint**: dihasilkan dari daftar rute; dengan sesi tenant A memanggil setiap rute `/tenants/{B}/…` dan setiap ID milik B → harus 404 seragam, nol baris bocor.
3. **Uji RLS langsung**: koneksi `ebp_app_tenant` dengan `app.tenant_id = A` mencoba `SELECT/UPDATE/DELETE/INSERT` baris B → 0 baris / `WITH CHECK` gagal; tanpa GUC → 0 baris.
4. Uji bahwa peran Operator mendapat `permission denied` pada tabel keanggotaan/penugasan/audit tenant.

### 5. Sistem terintegrasi (FR-062)
EBP tidak menentukan internal sistem, tetapi mewajibkan hasil isolasi yang sama. Model deployment untuk DMS: **satu instans multi-tenant dengan `tenant_id` + RLS** (pola yang sama), lihat ADR-0018. Kontrak integrasi netral terhadap model (sistem boleh mendaftarkan instans per tenant bila perlu; yang diikat adalah `systemCode`, bukan host).

## Consequences
### Positive
- Kebocoran lintas tenant memerlukan dua kegagalan independen (aplikasi dan DB); Operator/Admin teknis dibatasi di DB, bukan hanya di UI.
### Negative / Trade-offs
- Setiap request tenant memakai transaksi eksplisit (overhead kecil); migrasi harus mendefinisikan policy per tabel; peran DB bertambah (4) dan perlu manajemen kredensial.
- `ProvisioningService` pada peran sistem adalah titik berisiko; dikunci dengan uji dan review keamanan.
### Follow-up Actions
- [ ] database-engineer: skema S6 (policy, view `v_tenant_members`, fungsi login `SECURITY DEFINER`).
- [ ] security-engineer: tinjau daftar grant per peran dan jalur `ProvisioningService`.

## Compliance / Verification
- Uji meta skema + uji lintas tenant per endpoint + uji RLS langsung di CI; target G-06 = 0 kebocoran.
