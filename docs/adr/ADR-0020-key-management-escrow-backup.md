# ADR-0020: Manajemen kunci, escrow, backup, dan pencabutan darurat

| Field | Value |
|---|---|
| Status | Proposed (menunggu [APR-0005](../approvals/APR-0005.md)); OD-5 **diputuskan** (escrow kertas offline) |
| Date | 2026-12-09 |
| Deciders | system-architect; persetujuan manusia: APR-0005 |
| Related | PRD NFR-007, NFR-008, NFR-012; ADR-0008, ADR-0012, ADR-0013, ADR-0019; S5-REVIEW SEC-6, SEC-11, SEC-14, OPS-2, OPS-3, OPS-4 |

## Context
Kehilangan kunci enkripsi (backup `age`, kunci TOTP) membuat backup/MFA tak dapat dipulihkan; kebocoran kunci penandatangan membatalkan kepercayaan integrasi; backup `pg_dump --enable-row-security` di bawah FORCE RLS menghasilkan dump **parsial** (SEC-6).

## Decision
### 1. Inventaris kunci dan penyimpanan
| Rahasia | Fungsi | Penyimpanan | Catatan |
|---|---|---|---|
| `APP_KEY` | Enkripsi umum Laravel (bukan TOTP) | Secret Manager | Rotasi lewat `APP_PREVIOUS_KEYS` |
| `TOTP_ENC_KEY` + `key_id` | Enkripsi rahasia TOTP (SEC-14) — **kunci khusus, bukan `APP_KEY`**; kolom menyimpan `key_id` sehingga dapat dirotasi | Secret Manager | Re-enkripsi bertahap saat rotasi |
| `RECOVERY_PEPPER` | HMAC kode pemulihan | Secret Manager | — |
| `EBP_SIGNING_KEY` (Ed25519) | Tanda tangan assertion/webhook | Secret Manager → berkas 0400 milik UID kontainer penandatangan integrasi | UID berbeda dari aplikasi web |
| `AUDIT_SEAL_KEY` (Ed25519) | Tanda tangan segel audit | Secret Manager → hanya kontainer `seal-signer` (UID terpisah) | Bukan di kontainer aplikasi (SEC-14, OPS-2) |
| `ANTIBOT_HMAC_KEY` | HMAC tantangan PoW | Secret Manager | — |
| Sandi peran DB (`ebp_app_tenant`, `ebp_app_account`, `ebp_app_operator`, `ebp_worker`, `ebp_integration`, `ebp_migrator`, `ebp_backup`) | Koneksi | Secret Manager; hanya diekspos ke proses yang memerlukan | `ebp_migrator` hanya dibaca `deploy.sh` |
| `MAIL_PASSWORD` | Gmail App Password (ADR-0010) | Secret Manager; **tidak pernah ditulis di berkas repo/dokumen** | Nilai asli tidak ada di artefak mana pun |
| Kunci publik `age` (penerima backup) | Enkripsi backup | Di VM | **Kunci privat `age` tidak pernah di VM**; hanya ada **terenkripsi at-rest (passphrase induk) di dalam bundel escrow di GCS** (O-V2) |
**Penyaluran rahasia (v0.3, S-V1)**: Secret Manager adalah **penyimpanan catatan** yang hanya dibaca **skrip deploy milik pemilik dari mesin pemilik** (IAM pemilik, MFA); skrip **mendorong** rahasia ke VM saat deploy (SSH via IAP) ke tmpfs/Docker secrets. **Service account VM TIDAK memiliki `secretmanager.secretAccessor`** (maupun peran Secret Manager lain); izin runtime hanya `storage.objectCreator` pada dua bucket (dan `logging.logWriter`/`monitoring.metricWriter`). Konsekuensi: rahasia berada di tmpfs/Docker secrets yang **hilang saat VM reboot**; setelah reboot atau VM baru pemilik menjalankan `deploy.sh --secrets` (langkah ini termasuk dalam RTO). Berkas rahasia permanen di disk **tidak** dipakai. **Bila akses runtime ke rahasia tetap diberikan** (mis. rahasia dibaca dari berkas di disk oleh kontainer), kontainer aplikasi **diblokir dari metadata server** (`169.254.169.254`) lewat aturan firewall host (`iptables`/`DOCKER-USER` DROP dari jaringan Docker) sehingga RCE di aplikasi tidak dapat meminta token service account. **Lingkup perlindungan (jujur)**: ini mengurangi dampak kompromi aplikasi; pemilik proyek GCP dan siapa pun dengan akses root VM tetap dapat membaca rahasia di memori/berkas — tidak ada perlindungan terhadap root pada VM tunggal.

### 2. Escrow (OD-5 — **DIPUTUSKAN pemilik: dicatat di kertas, offline**)
**Pilihan desain (dipilih, agar lembar tetap pendek dan dapat disalin tangan): satu passphrase induk** melindungi **bundel escrow terenkripsi** yang disimpan di GCS (bucket `backup`, awalan `escrow/`, versi disimpan). Isi bundel (dienkripsi `age -p` dengan passphrase induk): **kunci privat `age`** (penerima backup), `TOTP_ENC_KEY`, `APP_KEY`, `RECOVERY_PEPPER`, `ANTIBOT_HMAC_KEY`, **kunci privat penandatangan integrasi dan audit (atau passphrase cadangannya)**, dan **sandi semua peran DB** serta daftar rahasia lain §1 (kecuali `MAIL_PASSWORD`, yang dapat diterbitkan ulang di akun Google).
**Prosedur kertas**:
1. Pemilik membuat passphrase induk (≥ 6 kata acak diceware, ≥ 70 bit) di perangkatnya, **menulis tangan di kertas** (dua lembar identik: **huruf cetak, tanpa ambiguitas O/0, l/1**), tidak pernah mengetik ke VM atau menyimpan digital/foto.
2. Lembar memuat juga: nama bucket + awalan bundel, ID proyek GCP, versi bundel terbaru, dan tanggal penulisan.
3. Simpan **di tempat aman** (mis. brankas/lemari terkunci); lembar kedua di lokasi terpisah milik pemilik. Hanya pemilik yang tahu lokasi.
4. Bundel diperbarui oleh skrip pemilik (`escrow-update.sh`) **setiap rotasi kunci** dan saat rahasia baru ditambah; versi lama dipertahankan; passphrase **diganti** bila diduga terlihat orang lain (lembar baru ditulis, lama dimusnahkan).
5. **Diverifikasi di uji restore bulanan**: pemilik membaca passphrase **dari kertas** (bukan dari tempat lain), mendekripsi bundel terbaru di lingkungan restore, memeriksa semua rahasia yang diharapkan ada (checklist tanpa menampilkan nilai), dan mendekripsi sebuah backup dengan kunci `age` dari bundel; hasil dicatat di laporan restore.
Risiko tersisa: kertas hilang/rusak (salinan kedua), pemilik tak tersedia (bus-factor; penunjukan penerima warisan akses adalah keputusan pemilik di luar M1).

### 3. Backup (SEC-6, OPS-4)
- **Jalur A (logis)**: harian, `pg_dumpall --globals-only` (peran + konfigurasi) dan `pg_dump -Fc` basis data oleh peran **`ebp_backup`** (read-only, **BYPASSRLS**, hanya dari localhost, tanpa login interaktif) — **tidak** memakai `--enable-row-security`, sehingga dump lengkap. Manifest jumlah baris per tabel + checksum ditulis bersama dump. Dienkripsi `age` lalu diunggah ke bucket `backup`.
- **Jalur B (fisik)**: snapshot Persistent Disk harian + sebelum deploy. **Snapshot PD bersifat crash-consistent** (setara pemulihan setelah mati listrik; PostgreSQL pulih lewat WAL) — **jalur utama pemulihan adalah dump logis (Jalur A)**; snapshot adalah jalur cepat/cadangan dan **wajib diuji** (pemulihan + `audit:verify` + rekonsiliasi baris) sebelum dipercaya (O-V4).
- **Retensi backup vs penghapusan data pribadi (UU PDP; S-V3)**: subjek data yang dihapus/dianonimkan di basis data **masih dapat ada di backup sampai backup itu berotasi** (maks 12 bulan untuk bulanan; harian 7 hari). Kebijakan: tidak ada "pembersihan selektif" backup; saat restore dari backup, **proses penghapusan/anonimisasi yang tercatat dijalankan ulang** (daftar penghapusan `erasure_log` disimpan di luar rotasi) sebelum data dipakai; subjek diberi tahu bahwa salinan backup dihapus otomatis setelah masa rotasi; ditetapkan final di Security Plan S7.
- **Retensi**: 7 harian, 4 mingguan, 12 bulanan (lifecycle bucket + retention policy).
- **Uji restore bulanan**: restore ke lingkungan sementara; **rekonsiliasi jumlah baris** terhadap manifest, uji integritas `audit:verify`, uji login ESLP; lingkungan restore diperlakukan **seperti produksi** (akses terbatas, dihancurkan setelahnya, data tidak dipakai lagi).
- **Peringatan**: umur backup terakhir > 26 jam, kegagalan job, ukuran anomali, uji restore terlewat.
- **RTO**: termasuk propagasi DNS (TTL 300 d) dan pemasangan IP statis; lihat ADR-0019 untuk koreksi anggaran ketersediaan.

### 4. Segel audit di luar host (OPS-2)
Penanda tangan berjalan di kontainer/UID terpisah, menulis berkas segel ke bucket `audit-seals` dengan **retention policy terkunci** lewat akun layanan **write-only** (tanpa hapus/timpa). **Lingkup perlindungan (jujur)**: melindungi dari penyusup aplikasi/admin DB dan dari penghapusan oleh kompromi VM; **tidak** melindungi dari pemilik proyek GCP yang berniat jahat sebelum retensi berakhir (bucket lock membatasi pemendekan retensi, bukan pencurian akun pemilik) — kompensasi: MFA wajib akun pemilik GCP dan salinan segel berkala yang diunduh pemilik.

### 5. Pencabutan darurat kunci (SEC-11)
Runbook "kunci penandatangan terduga bocor": (1) `ebp:signing-key:revoke --kid` (hapus dari JWKS, `jwksVersion++`, tandatangani dengan kunci cadangan); (2) putar kunci cadangan baru; (3) hubungi pemilik sistem terhubung agar `GET JWKS` dijalankan segera (otomatis lewat `EBP-Jwks-Version`); (4) naikkan `session_epoch` massal bila assertion mungkin dipalsukan (cabut semua sesi sistem); (5) audit ex-post jendela eksposur (≤ 15 menit untuk sistem tak aktif; assertion hidup ≤ 60 d); (6) pasca-insiden laporan. Kunci mesin sistem bocor: `ebp:system:credential:revoke` (seketika). Kunci audit bocor: rotasi `AUDIT_SEAL_KEY` dan segel baru memuat `kid`; segel lama tetap terverifikasi dengan kunci publik arsip.

## Consequences
### Positive
- Tidak ada kunci privat backup di GCP; dump lengkap dan teruji; kunci berpisah per fungsi.
### Negative / Trade-offs
- Ketergantungan pada pemilik untuk escrow (bus-factor); operasi rotasi manual.
### Follow-up Actions
- [ ] Pemilik: tulis passphrase induk di kertas (dua lembar) dan simpan aman (OD-5 diputuskan); verifikasi pada uji restore pertama.
- [ ] database-engineer: peran `ebp_backup` dan manifest.

## Compliance / Verification
- Laporan restore bulanan memuat rekonsiliasi baris dan dekripsi dengan kunci escrow; uji bahwa peran `ebp_backup` tidak dapat login lewat jaringan; pemindaian repo tidak menemukan nilai rahasia (gitleaks).
