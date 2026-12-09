# ADR-0007: Integrasi EBP → sistem — transactional outbox, webhook bertanda tangan, versi, idempoten, retry/dead-letter, tarik status ≤ 5 menit

| Field | Value |
|---|---|
| Status | Accepted — [APR-0005](../approvals/APR-0005.md) (2026-12-09) |
| Date | 2026-12-09 |
| Deciders | system-architect (persetujuan manusia: APR-0005) |
| Related | PRD FR-046, FR-050, FR-051, FR-052, FR-053, FR-054, NFR-020, NFR-021; SYSTEM-FLOW UF-21, UF-22, SD-05, SD-06, ST-05; DMS ADR-0003; ADR-0006, ADR-0008, ADR-0013 |

## Context
EBP adalah sumber kebenaran lisensi, kuota, akun, kredensial, dan penugasan; sistem menerima perubahan (buat/ubah/cabut penugasan, nonaktifkan pengguna, cabut semua sesi akun, perbarui profil, status lisensi). Syarat: idempoten, berurutan per **(id akun, id tenant)** berdasarkan nomor versi, retry bertahap sampai 24 jam lalu antrian gagal + peringatan Admin teknis, sinkronisasi penuh per tenant per sistem, status sinkronisasi terlihat per sistem, tarik status lisensi ≤ 5 menit, deteksi perubahan katalog role ≤ 24 jam, kontrak berversi dengan contract test.

## Options Considered
### Option 1: Outbox transaksional + webhook bertanda tangan berbasis **status** (state-based), plus jalur tarik
- Pros: tidak ada perubahan yang hilang bila kirim gagal; tahan urutan terbalik (versi); EBP tidak menunggu sistem; sinkronisasi penuh = mengulang status terkini.
- Cons: konsistensi akhir (ditutup oleh cek sesi ADR-0006 untuk pencabutan).
### Option 2: Panggilan sinkron ke sistem dalam transaksi bisnis
- Cons: sistem mati menghambat Super Admin; tidak dapat atomik dengan basis data EBP.
### Option 3: Message broker (RabbitMQ/Kafka)
- Cons: komponen baru yang dioperasikan; tidak diperlukan pada skala ini; sistem harus menjadi konsumen broker.
### Option 4: Sistem menarik semua perubahan (polling saja)
- Cons: latensi dan beban; tidak ada urutan per kunci; ditolak sebagai jalur tunggal (dipakai hanya untuk lisensi dan katalog).

## Decision
**Option 1.** Intinya (muatan lengkap di [API-SPEC §7](../api/API-SPEC.md)):

### 1. Outbox
- Tabel `outbox_events` ditulis **dalam transaksi yang sama** dengan perubahan sumber (dan audit), per `(system_id, tenant_id?, account_id?)`. Kolom: `event_id` (UUIDv7), `event_type`, `version`, `payload`, `state` (`pending`, `retrying`, `delivered`, `dead`), `attempts`, `next_attempt_at`, `first_failed_at`, `delivered_at`.
- **Event berbasis status**, bukan delta: setiap event membawa status lengkap objeknya setelah perubahan (`assignment.upserted` memuat role+status aktif; `assignment.revoked`; `membership.deactivated`; `account.sessions_revoked`; `account.profile_updated`; `license.updated`). Akibatnya event lebih lama yang tiba belakangan dapat diabaikan dengan aman.
- **Versi**: `memberships.sync_version` (naik di bawah kunci tenant, ADR-0016) untuk event penugasan/keanggotaan per (akun, tenant); `accounts.account_version` untuk event tingkat akun; `licenses.license_version` untuk event lisensi per tenant. Sistem menyimpan versi terakhir yang diterapkan per kunci dan: `lebih kecil` → abaikan (`stale`), `sama` → terapkan ulang idempoten (memulihkan data sisi sistem), `lebih besar` → terapkan. Celah versi diperbolehkan (versi dibagi lintas sistem).

### 2. Pengirim (worker `outbox`)
- Antrian kerja memproses event **tertua belum terkirim per kunci** (ordering per kunci); kunci berbeda paralel. Event pencabutan (`membership.deactivated`, `assignment.revoked`, `account.sessions_revoked`) di jalur prioritas; poll 1 detik (+ `LISTEN/NOTIFY` opsional).
- HTTP POST ke `eventsUrl` terdaftar, **ditandatangani Ed25519** oleh EBP (kunci privat di rahasia server, bukan DB); tanda tangan dibuat **pada waktu kirim** (rotasi kunci tidak menyulitkan retry). Sistem memverifikasi dengan JWKS EBP, memeriksa selisih waktu ±300 detik, dan idempotensi berdasar `eventId`/versi.
- **Retry**: 2xx = ack; 408/425/429/5xx/jaringan/401/403 = coba ulang; 4xx lain = kegagalan permanen (langsung `dead`). Jeda: 5 d, 15 d, 30 d, 1 m, 2 m, 5 m, 10 m, lalu tiap 15 m (± jitter 10%) sampai **24 jam sejak kegagalan pertama** → `dead` + peringatan ke Admin teknis (email + metrik; ADR-0010) dan status "Gagal" pada layar S24.
- **Sinkronisasi penuh** (CLI Admin teknis, `ebp:sync:resync {sistem} {tenant}`): mengantre ulang **status terkini** (tanpa menaikkan versi) untuk seluruh keanggotaan/penugasan tenant itu pada sistem itu (termasuk yang `revoked`/`removed`) ditambah `license.updated`; event `dead` terkait ditandai `superseded`. Tidak ada tipe pesan baru.
- **Status sinkronisasi** (S24): dihitung dari outbox per (tenant, sistem): `synced` (tak ada event tertunda), `pending` (ada event `retrying` < 24 jam), `failed` (ada `dead`); plus `lastSuccessAt`, `queueDepth`, `failingSince`, `nextAttemptAt`.

### 3. Jalur tarik (sistem → EBP) dan katalog (EBP → sistem)
- **Status lisensi**: sistem memanggil `GET /integration/v1/license-status` (ETag, `If-None-Match` → 304) **setiap ≤ 5 menit** (`pollIntervalSec=120` disarankan); penegakan hanya-baca di sistem dari `expiresOn`/`readOnlyFrom` yang diterima (bukan menunggu event) dan **beralih ke hanya-baca bila pembaruan gagal ≥ 24 jam** (FR-053). Perpanjangan terlihat ≤ 5 menit (FR-010).
- **Katalog role**: sistem menyediakan `GET {catalogUrl}`; EBP mengambilnya **tiap 15 menit** (batas FR-046 ≤ 24 jam), saat `POST /integration/v1/role-catalog/changed` (petunjuk dari sistem, tanpa muatan tepercaya), saat registrasi, dan sebelum membuat penugasan baru bila cache > 5 menit. Kode role yang hilang → penugasan `needs_review`, lencana dan email ke semua Super Admin, login ditolak sampai role diganti (FR-050). Kode `super_admin` **wajib** ada; katalog tanpa kode itu ditolak EBP (tidak menimpa cache) dan memicu peringatan Admin teknis.

### 4. Versioning dan kompatibilitas (FR-054)
- Versi mayor di path (`/integration/v1`) dan header `EBP-Contract-Version: 1`; perubahan dalam satu mayor **hanya aditif**: field baru opsional, tipe event baru. Penerima **wajib mengabaikan** field dan tipe event yang tidak dikenal (merespons `ignored`). Penghentian: header `Deprecation`/`Sunset`, dukungan mayor lama ≥ 6 bulan.
- **Contract test**: skema JSON + fixture emas disimpan di repo EBP (`contracts/integration/v1/`), dijalankan di CI EBP (sisi penyedia) dan disalin ke CI sistem (sisi konsumen); sistem dummy di repo EBP membuktikan NFR-020 (onboarding tanpa mengubah kode portal).

## Consequences
### Positive
- Tidak ada perubahan hilang; urutan benar tanpa lock lintas sistem; resync trivial; sistem baru bergabung cukup dengan registrasi.
### Negative / Trade-offs
- Sistem harus menyimpan tabel versi per kunci dan mengimplementasikan penerima event + katalog (ADR-0018).
- Antrian di PostgreSQL: throughput cukup untuk skala ini; poller perlu indeks parsial `(state, next_attempt_at)`.
### Follow-up Actions
- [ ] database-engineer: skema `outbox_events` + indeks; retensi event terkirim ≥ 90 hari lalu ringkasan.
- [ ] backend-engineer: worker, jitter, metrik lag.

## Revisi v0.2 (review S5: BE-1, BE-7, SEC-13, OPS-7; menggantikan bagian bertentangan di atas)
- **BE-1 — versi**: empat stream dengan counter terpisah (`membership`, `account_sessions`, `account_profile`, `license`), tiap event membawa status lengkap stream-nya; versi `account_sessions` = `session_epoch`. Kolom `account_version` bersama v0.1 **dihapus** (diganti `profile_version`). Himpunan resync lengkap didefinisikan di API-SPEC §7.7. Kunci stream pada penerima: `(stream, kunci)`.
- **BE-7 — pengirim**: **bukan** `jobs` Laravel bawaan, melainkan poller khusus atas `outbox_events` dengan **lease**: klaim `UPDATE … SET locked_until = clock_timestamp() + 60s, locked_by = :worker WHERE id IN (SELECT id FROM outbox_events o WHERE state IN ('pending','retrying') AND next_attempt_at <= clock_timestamp() AND (locked_until IS NULL OR locked_until < clock_timestamp()) AND NOT EXISTS (SELECT 1 FROM outbox_events p WHERE p.system_id=o.system_id AND p.stream_key=o.stream_key AND p.state IN ('pending','retrying') AND p.id < o.id) ORDER BY id FOR UPDATE SKIP LOCKED LIMIT 20)`. Lease kedaluwarsa memulihkan klaim worker yang mati. **Head-of-line**: satu event gagal menahan event berikutnya pada **kunci yang sama** saja (bukan kunci lain) sampai berhasil atau `dead`; saat `dead`, event berikutnya pada kunci itu tetap dikirim (status lengkap, versi lebih tinggi) tetapi tandai kunci "perlu resync". `Retry-After` dari sistem dihormati (maks 15 menit). Satu worker `outbox` (dan advisory lock `pg_try_advisory_lock(hashtext(system_id||stream_key))` sebagai sabuk pengaman bila skala-keluar). `LISTEN/NOTIFY` hanya bila koneksi **langsung** (tanpa pooler atau mode sesi); polling 1 detik tetap jalur utama.
- **OPS-7**: kontainer `restart: unless-stopped`, `stop_grace_period: 60s` (worker menuntaskan pekerjaan berjalan), `queue:restart` pada deploy, **heartbeat eksternal** (job menulis stempel; Cloud Monitoring/Uptime memeriksa `/readyz` yang memuat umur heartbeat).
- **SEC-13 — SSRF `eventsUrl`/`catalogUrl`**: hanya `https`, port 443 (atau terdaftar), **tanpa mengikuti redirect**, resolusi DNS lalu **blokir IP privat/loopback/link-local/metadata (169.254.169.254) pada IP hasil resolusi** (pin IP selama koneksi), batas ukuran respons 64 KB dan waktu 10 detik, path sesuai pola API-SPEC §7.2; pendaftaran hanya lewat CLI dengan **daftar izin** host yang disetujui pemilik sistem (`--allow-host`).

## Compliance / Verification
- Uji: urutan terbalik (v6 sebelum v5) → v5 `stale`; kirim ganda → `duplicate`; sistem mati 24 jam → `dead` + peringatan; resync memulihkan sistem kosong; kontrak aditif tidak mematahkan fixture lama; pull ≤ 5 menit setelah perpanjangan (uji dengan jam terkendali).
