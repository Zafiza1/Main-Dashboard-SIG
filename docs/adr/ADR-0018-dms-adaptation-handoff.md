# ADR-0018: Strategi adaptasi DMS — daftar perubahan wajib (hand-off untuk change entry DMS)

| Field | Value |
|---|---|
| Status | Accepted — [APR-0005](../approvals/APR-0005.md) (2026-12-09) |
| Date | 2026-12-09 |
| Deciders | system-architect (persetujuan manusia: APR-0005) |
| Related | PRD FR-023, FR-041, FR-050–FR-055, FR-062; ADR-0003, ADR-0005, ADR-0006, ADR-0007; DMS ADR-0001..0004, SECURITY-PLAN |

## Context
DMS (Laravel 13 + React 19 + PostgreSQL 16 + Sanctum) saat ini single-tenant dengan akun Sanctum lokal; datanya dummy. Agar menjadi sistem terintegrasi pertama, DMS harus menjadi multi-tenant dan memenuhi kontrak integrasi EBP. **Dokumen ini tidak mendesain internal DMS**; hanya menetapkan model deployment dan daftar perubahan wajib untuk change entry di repo DMS (disiapkan/dikerjakan oleh pemilik DMS melalui alur kerja DMS sendiri).

## Options Considered (model deployment, FR-062)
### Option 1: Satu instans DMS multi-tenant (`tenant_id` + RLS)
- Pros: satu deployment untuk semua pelanggan; konsisten dengan EBP/Asset_Tracker (ADR-0003); ops efisien; onboarding tenant tanpa deploy.
- Cons: perubahan skema luas pada DMS; risiko kebocoran bila RLS lalai (dimitigasi uji lintas tenant).
### Option 2: Satu instans DMS per tenant
- Pros: isolasi fisik, tanpa perubahan skema besar. Cons: N deployment/DB/backup/migrasi; EBP butuh pemetaan tenant→instans; biaya dan ops tumbuh linear dengan jumlah pelanggan.
### Option 3: Hibrida (default multi-tenant, instans khusus untuk pelanggan tertentu)
- Cons: dua mode harus didukung dan diuji.

## Decision
**Option 1** sebagai model target. Kontrak EBP netral: sistem mengikat `systemCode`; bila kelak ada instans per tenant, URL ditangani di sisi sistem (ADR-0003 §5). Karena data DMS hanya dummy, **tidak ada migrasi data produksi**: data dummy dibuang atau dimuat ke tenant uji PT SIG.

### Perubahan wajib pada DMS (hand-off; ID D-xx dipakai sebagai acuan kontrak/uji)
| ID | Perubahan | Sumber |
|---|---|---|
| D-01 | Multi-tenant: kolom `tenant_id` pada semua tabel bisnis, FK komposit, RLS dengan GUC per transaksi (pola ADR-0003), cache/job/file terikat tenant, uji lintas tenant per endpoint | FR-062, NFR-005 |
| D-02 | Hapus login lokal untuk pengguna web: halaman login DMS hanya memulai ESLP (ADR-0005): bangkitkan `state`/PKCE, alihkan ke EBP, terima `code`, tukar via back-channel, **verifikasi JWS (JWKS EBP, `aud`, `exp`, `jti`)**; password EBP tidak pernah diterima/disimpan/dicatat | FR-023 |
| D-03 | Sesi DMS terikat `(accountId, tenantId, systemCode)`; token akses ≤ 15 menit; refresh hanya setelah `sessions/check` sukses; absolut ≤ 12 jam; **tolak request bila cek sukses terakhir > 45 detik** (fail closed); adopsi role/lisensi hasil cek; akhiri sesi bila `valid=false` atau `accountEpoch` berubah | NFR-021, ADR-0006 |
| D-04 | Pindah tenant di DMS = ESLP ulang; klaim tenant hanya dari assertion EBP | FR-023(b) |
| D-05 | Implementasi **penerima event** `POST /ebp/v1/events` (verifikasi tanda tangan Ed25519 + jendela waktu, idempotensi berdasarkan `eventId`, aturan versi per kunci, 6 tipe event, abaikan tipe/field tak dikenal) dan tabel salinan: penugasan (role kode, status, versi), keanggotaan (aktif/dihapus), profil (nama, email), lisensi per tenant (`expiresOn`, `readOnlyFrom`, `licenseVersion`) | FR-051, FR-052 |
| D-06 | Menyediakan **katalog role** `GET /ebp/v1/role-catalog` (kode + nama; wajib `super_admin`, `supervisor`, `manager`, `admin` untuk web) ditandatangani/diautentikasi sesuai kontrak; memanggil `role-catalog/changed` saat berubah; peta role web lama → 4 role standar ditangani di change entry DMS (OQ-D2) | FR-050 |
| D-07 | **Hapus** fitur UI/API tambah/ubah pengguna web dan ubah role web; pengguna web hanya berasal dari penugasan EBP; Driver & Helper tetap master data DMS (tanpa slot) dan **tidak dapat login web** | FR-041 |
| D-08 | **Penegakan hanya baca** di antarmuka web berdasarkan `expiresOn`/`readOnlyFrom` (dari event, pull, dan cek sesi); daftar izin: login/logout, lihat data, master data Driver/Helper, kelola kredensial Driver/Helper; transaksi bisnis web ditolak; tarik `GET /integration/v1/license-status` **≤ 5 menit**; **hanya baca bila pembaruan gagal ≥ 24 jam** | FR-010, FR-053 |
| D-09 | Pemisahan **aplikasi Driver/Helper**: endpoint khusus, token terpisah (token web tidak dapat memanggil endpoint aplikasi dan sebaliknya), terikat satu tenant, rate limit, audit, tidak dibatasi status lisensi; kredensial dicabut per akun/tenant oleh Super Admin DMS | FR-055 |
| D-10 | Kredensial mesin EBP (`ebpk_…`) di env DMS, dua slot untuk rotasi tanpa downtime; kunci tidak pernah di log | FR-054 |
| D-11 | Audit panggilan integrasi (event diterima, hasil cek, gagal verifikasi) dan perubahan katalog; tanpa password/token | FR-042 |
| D-12 | Pendaftaran di EBP (Admin teknis): `code=dms`, nama/deskripsi Bahasa Indonesia, `loginUrl`, `redirectUris`, `eventsUrl`, `catalogUrl`; DMS menyediakan sandbox/sistem uji | FR-046, NFR-015 |
| D-13 | **Contract test** konsumen (fixture emas EBP `contracts/integration/v1/`) di CI DMS; uji E2E: login ESLP, ubah role ≤ 60 d, hapus pengguna ≤ 60 d, perpanjangan ≤ 5 m, hanya baca basi 24 j | FR-054, NFR-021 |
| D-14 | Versi PostgreSQL DMS (16) boleh tetap; RLS dan `citext`/`jsonb` tersedia; selaraskan ke 17 hanya bila ada alasan lain | — |
| D-15 | Menghentikan rencana "evaluasi SSO/LDAP" di SECURITY-PLAN DMS; autentikasi web sepenuhnya delegasi ke EBP; SECURITY-PLAN DMS diperbarui (token, sesi, isolasi tenant) | SECURITY-PLAN DMS |

## Consequences
### Positive
- DMS menjadi tenant-aware dan satu pintu pengguna; kontrak yang sama dipakai ulang oleh ERP/Asset_Tracker kelak (NFR-020).
### Negative / Trade-offs
- Perubahan DMS luas dan dirilis terkoordinasi dengan EBP; DMS tidak dapat dipakai di produksi multi-tenant sebelum D-01..D-09 selesai.
### Follow-up Actions
- [ ] Koordinator: buka change entry di repo DMS yang merujuk tabel D-xx (di luar izin system-architect).
- [ ] product-analyst: peta role lama → 4 role standar (OQ-D2).

## Revisi v0.2 (BE-14; penyesuaian kontrak)
- **Penyesuaian D-05/D-02/D-03**: penerima event memverifikasi `EBP-Audience` dan tanda tangan kanonik delapan baris (API-SPEC §7.2, vektor V1–V13), menyimpan versi per **`(stream, kunci)`** (empat stream), menolak permintaan ber-query, dan memuat ulang JWKS lewat `EBP-Jwks-Version`; klien ESLP memeriksa `iss`, `alg=EdDSA`, `state` ≥ 22 karakter; `jti` disimpan sampai `exp`; toleransi jam ±300 detik dan peringatan lokal bila `serverNow` selisih > 60 detik.
- **Sekuens dan penerimaan** (tiap D-xx diuji pada pintu integrasi; pemilik = pemilik DMS kecuali disebut):
| ID | Urutan | Uji penerimaan | Prasyarat |
|---|---|---|---|
| D-01 | 1 | Suite lintas tenant lulus; RLS meta-test | — |
| D-12, D-10 | 2 | `ebp:system:register` lulus uji onboarding (ping, catalog bertanda tangan, event uji) | fixture + sistem dummy |
| D-06 | 3 | Katalog valid dengan `super_admin`; hint | D-12 |
| D-05 | 3 | V1–V13 + urutan terbalik/duplikat/resync | **fixture penandatanganan** |
| D-02, D-04 | 4 | ESLP E2E; kode dipakai ulang ditolak; jti ulang ditolak | D-05; sistem dummy |
| D-03 | 5 | Sesi ditolak bila cek > 45 d; role/epoch berubah ≤ 60 d | **T-S5-01 dan T-S5-02 diputuskan** |
| D-07, D-08 | 5 | Fitur pengguna dihapus; hanya baca (24 j basi, 5 m pull) | D-05 |
| D-09, D-11 | 6 | Pemisahan token Driver; audit integrasi | — |
| D-13 | 7 | Contract test konsumen di CI DMS | **D-13 diblokir sampai fixture dan sistem dummy ada** |
- **UX/ops DMS**: saat EBP tak terjangkau, DMS menampilkan "Layanan tidak dapat diverifikasi saat ini" dan tidak membuat sesi; job per tenant memakai konteks RLS; login untuk akun `account_disabled`/`needs_review` ditolak dengan pesan UI-UX S15.

## Compliance / Verification
- Gate integrasi: suite kontrak lulus di EBP (penyedia) dan DMS (konsumen); uji lintas tenant DMS; uji E2E stopwatch.
