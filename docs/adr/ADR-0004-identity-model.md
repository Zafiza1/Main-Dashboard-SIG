# ADR-0004: Model identitas — akun global + keanggotaan per tenant; akun staf terpisah

| Field | Value |
|---|---|
| Status | Accepted — [APR-0005](../approvals/APR-0005.md) (2026-12-09) |
| Date | 2026-12-09 |
| Deciders | system-architect (persetujuan manusia: APR-0005) |
| Related | PRD FR-014, FR-020, FR-028, FR-033, FR-039, FR-043, FR-061; ADR-0003, ADR-0006 |

## Context
Satu akun (email + password + MFA) dapat menjadi anggota banyak tenant; tiap keanggotaan memakai 1 slot, punya penugasan & role sendiri, dan riwayat per tenant. Tenant hanya boleh melihat nama dan email akun (FR-020). Akun Operator dan Admin teknis dibuat di luar aplikasi dan berada di area terpisah (FR-014).

## Options Considered
### Option 1: Akun global + `memberships` per (tenant, akun)
- Pros: sesuai FR-061 persis; password/MFA satu tempat; riwayat tetap tersambung lewat keanggotaan; reaktivasi cocok berdasarkan id akun (FR-043).
- Cons: kueri lintas konteks butuh view/fungsi agar tenant tidak melihat data akun.
### Option 2: Akun terpisah per tenant (email sama, password berbeda)
- Pros: isolasi sederhana. Cons: melanggar FR-020/061 (satu password untuk semua tenant, G-04).
### Option 3: Penyedia identitas eksternal (Keycloak/Authentik self-hosted)
- Pros: fitur siap pakai. Cons: layanan tambahan yang dioperasikan dan diamankan; PRD menegaskan EBP sebagai sumber kebenaran akun dan alur kustom (undangan, kuota slot, verifikasi per sistem) sulit dipetakan; ditunda (dapat dievaluasi pasca-M1).

## Decision
**Option 1**, dengan entitas:

| Entitas | Kunci / catatan |
|---|---|
| `accounts` | `id` UUIDv7 (stabil lintas tenant, dikirim ke sistem sebagai `accountId`), `email` `citext` unik global, `name`, `password_hash`, `status` (`active`, `disabled`, `recovery_pending`), `session_epoch`, `profile_version`, `account_version` |
| `memberships` | unik `(tenant_id, account_id)`; `id` (dipakai API tenant sebagai `memberId`; **`accountId` tidak diekspos ke tenant**), `status` (`active`, `removed`), `is_super_admin`, `removed_at`, `sync_version`, `row_version` |
| `assignments` | `(membership_id, system_id)` unik; `role_code`, `status` (`active`, `revoked`), `source` (`manual`, `auto_super_admin`, `invitation`, `reactivation`), `needs_review` |
| `staff_accounts` | tabel **terpisah** untuk Operator dan Admin teknis (`role` ∈ `operator`, `tech_admin`), tidak pernah satu baris dengan `accounts`; dibuat lewat CLI (ADR-0008); guard dan cookie berbeda (ADR-0006, ADR-0009) |

Aturan:
- Pengguna "dihapus" = `memberships.status = removed` (baris tetap; riwayat/audit tetap atas namanya, FR-039); reaktivasi mencocokkan `account_id`, bukan email (FR-043) dan membuat keanggotaan kembali `active` **tanpa** penugasan/Super Admin lama.
- Tenant membaca akun hanya lewat view `v_tenant_members` (nama + email); password, MFA, riwayat login tidak dapat dijangkau peran tenant (ADR-0003).
- Super Admin portal = `memberships.is_super_admin`; berbeda dari role "Super Admin" di katalog sistem (FR-040). Penugasan otomatis (`source = auto_super_admin`) dibuat/dicabut oleh modul Membership saat status berubah atau sistem baru dilisensikan (FR-019).
- Email akun: unik global; perubahan email lewat konfirmasi tautan (FR-025/048); tidak ada pencarian email lintas tenant bagi Super Admin; undangan ke email yang sudah punya akun memberi respons yang sama dengan email baru (FR-061).
- Penonaktifan Operator (FR-045) menyetel `accounts.status = disabled` dan menaikkan `session_epoch`; pemulihan → `recovery_pending` → sesi terbatas (ganti password + daftar ulang MFA) → `active`.

## Consequences
### Positive
- Satu password/MFA, riwayat per tenant utuh, kuota per tenant jelas, model dapat dipetakan ke sistem lewat `accountId` stabil.
### Negative / Trade-offs
- Kueri tenant yang butuh nama/email harus lewat view; kesalahan menambah kolom ke view akan membocorkan data akun (dijaga uji skema: kolom view dienumerasi).
- Operator yang juga karyawan tenant harus punya dua identitas terpisah (by design).
### Follow-up Actions
- [ ] database-engineer: skema dan indeks (S6); uji bahwa `ebp_app_tenant` tidak dapat `SELECT` dari `accounts`.

## Revisi v0.2
- SEC-8: spesifikasi view `v_tenant_members` (kolom tepat, `security_barrier`, filter GUC) dan fungsi `fn_is_active_member` ada di [ADR-0003 Revisi v0.2](ADR-0003-tenant-isolation.md).
- Status akun bertambah: `recovery_cooling` (masa tunggu pemulihan OD-8, ADR-0012) selain `active`, `disabled`, `recovery_pending`. Hitungan "Super Admin aktif" (`LAST_SUPER_ADMIN`) menghitung **keanggotaan aktif milik akun dengan status `active`**; akun `disabled`/`recovery_*` tidak dihitung sebagai Super Admin aktif untuk pemeriksaan penghapusan/pencabutan oleh Super Admin lain (tetapi penonaktifan oleh Operator tetap diizinkan, FR-045).
- Akun pembeli baru dibuat **tanpa password** dengan status `pending_activation`.

## Compliance / Verification
- Uji: akun di dua tenant; Super Admin A tidak dapat mengambil data tenant B atau melihat bahwa email terdaftar di B; reaktivasi mencocokkan `account_id`.
