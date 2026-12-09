# ADR-0003: Isolasi tenant — PostgreSQL RLS + scoping aplikasi + peran DB per konteks

| Field | Value |
|---|---|
| Status | Accepted — [APR-0005](../approvals/APR-0005.md) (2026-12-09) |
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

## Revisi v0.2 (review S5: SEC-1, SEC-8, BE-4, BE-8; **menggantikan** tabel "Empat peran DB" di atas bila bertentangan)
### Peran DB (SEC-1)
`ebp_app_system` **dipecah**:
| Peran | Dipakai oleh | Hak |
|---|---|---|
| `ebp_worker` | **Hanya proses non-HTTP** (worker outbox/mail/default, scheduler, CLI) | Seperti rancangan v0.1 untuk pekerjaan latar; tidak pernah dipakai oleh PHP-FPM yang menerima request internet. Pekerjaan per tenant menyetel `app.tenant_id` |
| `ebp_integration` | **Pool PHP-FPM `integration` terpisah** (UID berbeda; hanya rahasia kunci penandatangan + sandi peran ini) | **SELECT saja** pada **view** terfilter oleh `app.system_id` (di-set dari kunci mesin) — mis. `v_sys_assignments`, `v_sys_license_status`, `v_sys_session_check`; INSERT/UPDATE hanya pada `authorization_codes` (penandaan terpakai), `system_login_transactions`, `outbox_events` lewat fungsi `SECURITY DEFINER` sempit |
| `ebp_app_tenant`, `ebp_app_account`, `ebp_app_operator` | Seperti v0.1 | Seperti v0.1 |
| `ebp_migrator` | Hanya `deploy.sh` | Pemilik skema; bukan peran aplikasi |
| `ebp_backup` | Hanya job backup lokal | Read-only, BYPASSRLS (ADR-0020) |
**Provisioning** (konfirmasi pesanan) tidak lagi memakai peran sistem luas dari rute Operator: fungsi **`SECURITY DEFINER provision_order(order_id uuid, operator_id uuid, payment_ref text)`** (pemilik `ebp_migrator`, `search_path` terkunci, memvalidasi `status='pending'`) dengan `EXECUTE` hanya untuk `ebp_app_operator`; fungsi inilah satu-satunya jalur yang membuat tenant/keanggotaan/penugasan dari rute Operator (menggantikan `ProvisioningService` pada peran luas). Hak `ebp_app_operator` tetap tanpa grant langsung ke tabel keanggotaan/penugasan/audit tenant.

### `v_tenant_members` dan pembacaan pra-GUC (SEC-8)
- View `v_tenant_members` dimiliki `ebp_migrator`, `WITH (security_barrier = true, security_invoker = false)`, kolom **tepat** `(member_id, tenant_id, name, email, status)` dan `WHERE tenant_id = NULLIF(current_setting('app.tenant_id', true), '')::uuid`; `GRANT SELECT` hanya ke `ebp_app_tenant`; peran lain dicabut. Uji CI: set kolom view = daftar di atas (menambah kolom memerlukan perubahan uji).
- **Pembacaan pra-GUC** (`ResolveTenant` memeriksa keanggotaan akun sebelum `app.tenant_id` disetel): memakai fungsi `SECURITY DEFINER` **`fn_is_active_member(account_id, tenant_id) → boolean`** (peran `ebp_app_account`), bukan SELECT tabel; tidak membuka tabel keanggotaan ke peran tenant tanpa GUC.

### Operasi lintas konteks (BE-4) — pemetaan endpoint → mekanisme
| Endpoint | Mekanisme |
|---|---|
| B-09 `GET /tenants`, A-06 `GET /session` (daftar tenant akun) | Peran `ebp_app_account`: fungsi `SECURITY DEFINER fn_account_tenants(account_id)` mengembalikan kolom tenant minimal (id, nama, kota, status lisensi, is_super_admin) |
| L-06 daftar tenant ESLP | Peran `ebp_integration`/`ebp_app_account`: `fn_system_login_candidates(account_id, system_id)` |
| P-07/P-09 terima undangan/aktivasi | Peran `ebp_app_account` memverifikasi token; **satu fungsi `SECURITY DEFINER` `accept_invitation(token_hash, …)`** membuat akun/keanggotaan/penugasan di bawah kunci tenant (ADR-0016) |
| O-22/O-23/O-24 pemulihan akun | Fungsi `SECURITY DEFINER` per aksi milik `ebp_migrator`, `EXECUTE` hanya untuk `ebp_app_operator`: `operator_lookup_account(email)`, `operator_deactivate_account`, `operator_start_recovery`, `operator_approve_recovery`; fungsi menulis audit operator **dan** audit tenant terkait dalam satu transaksi |
| C-19/C-20/C-22 | Peran `ebp_app_tenant` (RLS) + `fn_account_for_invitation(email)` untuk pencocokan akun yang **tidak** membocorkan keberadaan (selalu mengembalikan hasil seragam ke kode aplikasi) |
| Baris `outbox_events` dengan `tenant_id` NULL (event tingkat akun) | Dua policy: untuk `ebp_worker` `USING (true)`; untuk `ebp_integration` hanya baris `system_id = app.system_id`; peran tenant **tidak punya grant** pada tabel ini |

### Counter limiter dan audit login gagal pada koneksi otonom (BE-8)
Penambahan penghitung `rate_limit_counters` dan entri audit login gagal harus **tidak ikut rollback** transaksi request: ditulis lewat **koneksi terpisah** (`pgsql_autonomous`, peran `ebp_app_account` dengan grant hanya `INSERT/UPDATE` pada dua tabel itu) atau `dblink`-setara (autonomous). Uji: request gagal → rollback → penghitung tetap bertambah.

## Compliance / Verification
- Uji meta skema + uji lintas tenant per endpoint + uji RLS langsung di CI; target G-06 = 0 kebocoran.
