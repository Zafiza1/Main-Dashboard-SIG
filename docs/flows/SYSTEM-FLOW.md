# System Flow: EBP Console & Portal — Lisensi Seat dan Pengelolaan Pengguna

| Field | Value |
|---|---|
| Stage | 3 — System Flow Design |
| Version | 0.1 |
| Author | system-architect |
| Inputs | [PRD-0001 v1.0](../requirements/PRD-0001.md) (APR-0002), [Brief v1.0](../brief/PROJECT-BRIEF-EBP-LICENSING.md) (APR-0001), [PRD-0001-VALIDATION](../requirements/PRD-0001-VALIDATION.md). SRS: belum ada. |
| Status | Draft |

## 0. Konvensi dan Batasan Dokumen
- Dokumen ini hanya menjelaskan **alur**: siapa/komponen mana melakukan apa, urutan, data yang berpindah, batas transaksi, dan penanganan gagal. Tidak ada pilihan tech stack, skema DB, atau bentuk endpoint.
- Mekanisme yang oleh PRD ditunda ke S5 (verifikasi login sistem, propagasi pencabutan ≤60 detik, serialisasi konkurensi, penyimpanan token, isolasi data, dst.) ditulis abstrak dan diberi label **"Mekanisme ditetapkan ADR S5"**.
- Semua tanggal/batas waktu mengikuti PRD §7.0 (WIB, status kedaluwarsa dihitung dari stempel waktu, bukan dari job terjadwal). Diagram tidak mengulang rumus; rujuk §7.0.
- **Sinkron** = pemanggil menunggu hasil; **Async** = dikirim lewat antrian/pekerjaan latar, hasil tidak ditunggu. Pada sequence diagram, panah `->>` = sinkron dan `-)` = async.
- Bagian yang tidak jelas atau saling bertentangan di PRD **tidak diubah diam-diam**; asumsi S3 ditandai `[Asumsi S3 → T-xx]` dan dicantumkan di §8 "Temuan untuk product-analyst".
- Slot terpakai = anggota aktif + undangan tertunda (FR-011, FR-031) + aktivasi ulang tertunda (FR-043).

## 1. Actors
| Actor | Type (human/system) | Description |
|---|---|---|
| Calon pembeli | human | Perwakilan perusahaan, publik, belum punya akun. Mengajukan pembelian lisensi baru (FR-001). |
| Operator EBP | human | Staf internal penjual. Konfirmasi/tolak pesanan, kelola harga, nonaktifkan akun karena insiden. Area terpisah, MFA wajib (FR-014, FR-026). Tidak melihat data pengguna/penugasan tenant. |
| Super Admin | human | Pembeli otomatis atau pengguna yang diangkat. Kelola pengguna, undangan, penugasan, lisensi (tenant sendiri). Memegang role "Super Admin" di semua sistem berlisensi (FR-021). MFA wajib. |
| Pengguna web | human | Karyawan tenant. Satu akun dapat menjadi anggota banyak tenant (FR-061). |
| Pemilik akun (peran sementara) | human | Penerima undangan/aktivasi ulang/reset password yang belum atau sedang tidak login. |
| Driver / Helper (aplikasi) | human | Akun master data DMS, tidak memakai slot, hanya lewat endpoint aplikasi (FR-041, FR-055). |
| Operator teknis | human | Menerima peringatan antrian gagal sinkronisasi, mencabut/merotasi kredensial mesin (FR-052, FR-054). Peran ini belum ada di matriks §5.1 → T-12. |
| Sistem terintegrasi (mis. DMS) | system | Menyediakan katalog role, menerima penugasan, meminta verifikasi login ke EBP, menegakkan hanya baca dan isolasi tenant. |
| Server email (SMTP) | system | Pengirim email transaksional (NFR-018). |
| Waktu/penjadwal | system | Pemicu berbasis waktu: kedaluwarsa pesanan/undangan/aktivasi ulang, pengingat 30/7/1 hari, retry sinkronisasi. Status tetap dihitung dari stempel waktu. |

### 1.1 Komponen dan tanggung jawab
Satu backend EBP dengan tiga area (PRD §1). Nama modul di bawah adalah peran logis, bukan struktur kode.

| Komponen | Tanggung jawab | Data yang dimiliki (source of truth) |
|---|---|---|
| EBP Console (publik + area Super Admin) | Form pembelian, ringkasan lisensi, pengajuan slot/sistem/perpanjangan | — (UI) |
| Area Operator | Daftar pesanan, konfirmasi/tolak, harga, nonaktifkan akun insiden | — (UI) |
| EBP Portal (Main_Dashboard) | Login, MFA, pilih tenant, ikon sistem, peringatan lisensi, pengelolaan pengguna, sesi saya, audit | — (UI) |
| Modul Pesanan & Lisensi | Pesanan, harga prorata, tenant, masa lisensi, slot, status baca/tulis | Pesanan, tenant, lisensi, slot, daftar harga |
| Modul Identitas & Sesi | Akun, password, MFA, reset, email, sesi, pembatasan percobaan | Akun, kredensial, sesi |
| Modul Keanggotaan & Penugasan | Keanggotaan per tenant, Super Admin, penugasan (sistem + role), undangan, aktivasi ulang | Keanggotaan, penugasan, undangan |
| Antarmuka Verifikasi Sistem | Menerima permintaan verifikasi dari sistem, pemilihan tenant, hasil verifikasi, cek status | — (stateless terhadap data; membaca Identitas & Keanggotaan) |
| Pengirim Sinkronisasi | Antrian perubahan per (akun, tenant), retry, dead-letter, resync, status sinkronisasi | Antrian perubahan, nomor versi |
| Log Audit | Tulis append-only, tamper-evident; tiga cakupan: tenant, Operator, akun | Entri audit |
| Penjadwal & Pengirim Email | Pemicu waktu, pengingat, email transaksional | — |
| Sistem terintegrasi (DMS) | Katalog role, salinan penugasan, penegakan hanya baca, sesi terikat (akun, tenant, sistem), data per tenant | Role & permission, data bisnis sistem, master Driver/Helper |

Aturan kepemilikan data: EBP adalah sumber kebenaran lisensi, kuota, akun, kredensial, dan penugasan; sistem tidak mengubahnya (FR-051). Sistem adalah sumber kebenaran role/permission dan data bisnisnya.

## 2. Business Process
Siklus hidup tenant dari pembelian sampai perpanjangan (to-be).

```mermaid
flowchart TD
  A["Calon pembeli mengajukan pembelian"] --> B["Pesanan Menunggu pembayaran"]
  B -->|"14 hari tanpa konfirmasi"| X1["Pesanan Kedaluwarsa"]
  B -->|"Operator menolak"| X2["Pesanan Ditolak"]
  B -->|"Operator konfirmasi + ref unik"| C["Tenant dibuat, lisensi aktif, pembeli = Super Admin"]
  C --> D["Pembeli aktivasi akun: password + MFA"]
  D --> E["Tenant Aktif"]
  E --> F["Kelola pengguna: undang, terima, tugaskan, ubah role, hapus, aktifkan kembali, angkat Super Admin"]
  F --> G["Pengguna login portal, buka sistem, login di sistem lewat verifikasi EBP"]
  E --> H["Tambah slot atau sistem prorata"]
  H --> E
  E -->|"30 hari sebelum habis"| I["Peringatan + email pengingat 30, 7, 1 hari"]
  I -->|"Perpanjangan dikonfirmasi"| J["Masa baru, pesanan tambahan tertunda Kedaluwarsa"]
  J --> E
  I -->|"Lewat 23:59:59 WIB hari habis"| K["Tenant Hanya baca, tanpa masa tenggang"]
  K -->|"Perpanjangan dikonfirmasi, normal kembali paling lambat 5 menit"| J
  K --> L["Tetap boleh: login, lihat, akun sendiri, ajukan perpanjangan, Driver/Helper, aplikasi Driver"]
```

Pemetaan langkah ke komponen dan sifatnya:

| Langkah | Komponen pelaksana | Sinkron/Async | Batas transaksi | Titik gagal → respons |
|---|---|---|---|---|
| Ajukan pembelian | Console → Pesanan & Lisensi | Sinkron; email async | Satu transaksi: pesanan | Validasi/anti-bot/rate limit gagal → pesan validasi, tanpa data tersimpan; SMTP gagal → pesanan tetap ada, email dicoba ulang |
| Konfirmasi pesanan | Area Operator → Pesanan & Lisensi + Keanggotaan | Sinkron; email, sinkronisasi async | **Satu transaksi atomik**: pesanan→Dikonfirmasi, tenant, lisensi, slot, keanggotaan Super Admin, penugasan otomatis, token aktivasi, audit | Ref bukan unik / status bukan Menunggu / konfirmasi ganda → ditolak, tanpa perubahan |
| Aktivasi akun | Portal → Identitas | Sinkron | Atomik: set password, token hangus | Token kedaluwarsa/terpakai → pesan seragam; kirim ulang |
| Undang / terima / hapus / aktifkan kembali / angkat | Portal → Keanggotaan | Sinkron; email + sinkronisasi async | Atomik per perintah, serial per tenant (§5.3) | Slot penuh, guard Super Admin, hanya baca → ditolak tanpa perubahan |
| Teruskan ke sistem | Pengirim Sinkronisasi → Sistem | Async | Perubahan dicatat di transaksi yang sama (outbox logis) lalu dikirim | Gagal → retry bertahap ≤24 jam → dead-letter → peringatan |
| Login sistem | Sistem → Antarmuka Verifikasi | Sinkron | — | EBP tak terjangkau → login gagal (fail closed) |
| Peringatan & pengingat | Portal / Penjadwal | Sinkron / Async | — | Job terlambat → status tetap benar (dihitung dari stempel) |

## 3. User Flows

Legenda kegagalan umum: "ditolak" = UI dan API sama-sama ditolak tanpa perubahan data (PRD §9). Tanda `[RO]` = aksi ditolak saat tenant hanya baca (FR-010), lihat UF-19.

### UF-01: Pengajuan pembelian lisensi baru
- Actor: Calon pembeli
- Trigger: Membuka halaman pembelian publik.
- Steps:
  1. Pilih ≥1 sistem, seat 1–100 (1 seat = 7 slot), isi data perusahaan dan pembeli (FR-001).
  2. Console menampilkan total harga dari daftar harga saat ini sebelum pengajuan.
  3. Lolos tantangan anti-bot dan batas laju (≤5 pesanan/jam/IP, ≤3/hari/email) (NFR-022).
  4. Server memvalidasi ulang dan mencatat pesanan **Menunggu pembayaran** dengan harga terkunci (FR-013).
  5. Email ringkasan dikirim async. Respons identik untuk email/perusahaan baru atau sudah terdaftar (FR-002).
  6. Penjadwal: pesanan tak dikonfirmasi 14 hari → Kedaluwarsa (ST-01).
- Success outcome: Pesanan Menunggu pembayaran; belum ada tenant/lisensi.
- Failure paths: Input tidak valid → pesan validasi; batas laju/anti-bot gagal → ditolak; SMTP gagal → email dicoba ulang, pesanan tetap sah.

### UF-02: Operator konfirmasi atau tolak pembayaran, aktivasi tenant
- Actor: Operator EBP (login area Operator + MFA, FR-014, FR-026)
- Trigger: Pembayaran manual diterima di luar aplikasi.
- Steps:
  1. Operator membuka daftar pesanan (hanya data lisensi & pesanan).
  2. Konfirmasi dengan nomor referensi pembayaran **unik**, atau tolak dengan catatan (FR-003).
  3. Konfirmasi (pesanan lisensi baru), satu transaksi atomik: pesanan→Dikonfirmasi; buat tenant; aktifkan lisensi (§7.0); slot = seat×7; pembeli jadi anggota Super Admin (1 slot); penugasan otomatis role "Super Admin" ke semua sistem berlisensi (FR-021); terbitkan token aktivasi 72 jam; audit Operator + tenant (FR-004, FR-042).
  4. Async: email aktivasi ke pembeli; antrian sinkronisasi penugasan ke sistem (UF-21).
  5. Tolak: pesanan→Ditolak, email penolakan, tanpa tenant.
- Success outcome: Tenant aktif; satu pesanan menghasilkan tepat satu tenant.
- Failure paths: Referensi sudah dipakai → ditolak; pesanan sudah Dikonfirmasi/Ditolak/Kedaluwarsa → ditolak; dua Operator bersamaan → satu berhasil (NFR-013); non-Operator → 401/403.

### UF-03: Aktivasi akun Super Admin pembeli
- Actor: Pembeli (calon Super Admin)
- Trigger: Email aktivasi (link sekali pakai 72 jam).
- Steps:
  1. Buka link; server memverifikasi token (hash, waktu terbit+72 jam, belum dipakai) (NFR-004).
  2. Atur password (≥12 karakter, tidak bocor, NFR-002).
  3. Wajib daftar TOTP + simpan kode pemulihan sebelum fitur lain (FR-026).
  4. Masuk portal sebagai Super Admin; semua ikon sistem berlisensi tampil.
  5. Bila link kedaluwarsa: Super Admin/pembeli meminta kirim ulang; link baru membatalkan link lama (FR-004). Boleh saat hanya baca (FR-010).
- Success outcome: Akun aktif, password + MFA terpasang.
- Failure paths: Token kedaluwarsa/terpakai/diganti → pesan seragam; password lemah → validasi. Pembeli yang emailnya sudah punya akun EBP → belum didefinisikan `[Asumsi S3 → T-01]`; pembeli yang belum punya password tidak punya sesi untuk meminta kirim ulang `[→ T-02]`.

### UF-04: Pengajuan slot atau sistem tambahan (prorata)
- Actor: Super Admin; Operator (konfirmasi)
- Trigger: Slot penuh (tawaran dari UF-06) atau kebutuhan sistem baru.
- Steps:
  1. `[RO]` Tenant harus belum hanya baca.
  2. Slot: jumlah bilangan bulat ≥1 (FR-005). Sistem: pilih sistem yang belum berlisensi (FR-006).
  3. Hitung harga prorata (FR-008): sisa hari inklusif dari tanggal pengajuan sampai tanggal habis, pembulatan ke atas satu kali pada total, tidak melebihi harga setahun; harga **dikunci** pada tanggal pengajuan.
  4. Pesanan tambahan **Menunggu pembayaran**.
  5. Operator mengonfirmasi (ref unik). Satu transaksi: slot bertambah / sistem masuk lisensi, berakhir bersamaan lisensi utama. Penugasan otomatis "Super Admin" untuk sistem baru ke semua Super Admin; sinkronisasi async.
  6. Bila lisensi habis atau perpanjangan dikonfirmasi sebelum pesanan ini dikonfirmasi → pesanan otomatis Kedaluwarsa (§7.0); ajukan ulang dengan harga baru.
- Success outcome: Total slot/sistem bertambah, Console menampilkan ringkasan baru (FR-011).
- Failure paths: Jumlah ≤0 → ditolak; tenant hanya baca → ditolak; harga tidak terpengaruh perubahan harga setelah pengajuan; tidak ada aksi hapus slot/lisensi (CR-01).

### UF-05: Perpanjangan lisensi
- Actor: Super Admin (ajukan), Operator (konfirmasi)
- Trigger: Peringatan 30 hari (tombol perpanjang) atau banner hanya baca.
- Steps:
  1. Ajukan perpanjangan 1 tahun untuk semua sistem dan semua slot. Diizinkan juga saat hanya baca (FR-010).
  2. Ditolak bila sudah ada pesanan perpanjangan tertunda (FR-007). Boleh bersamaan dengan pesanan slot/sistem tertunda.
  3. Operator konfirmasi (ref unik). Satu transaksi: masa baru mulai hari setelah tanggal habis bila konfirmasi ≤ hari habis, atau tanggal konfirmasi bila sesudahnya; pesanan slot/sistem tertunda → Kedaluwarsa; tenant → Aktif; audit.
  4. Async: status lisensi (tanggal habis baru) dikirim ke semua sistem; tenant normal kembali ≤5 menit (FR-010) `[→ T-09]`.
  5. Peringatan hilang; pengingat dihitung ulang dari tanggal habis baru.
- Success outcome: Lisensi diperpanjang tanpa jeda bila dikonfirmasi tepat waktu.
- Failure paths: Perpanjangan kedua tertunda → ditolak; pesanan kedaluwarsa 14 hari → harus diajukan ulang.

### UF-06: Super Admin mengundang pengguna
- Actor: Super Admin
- Trigger: Kebutuhan menambah anggota tenant.
- Steps:
  1. `[RO]` Tenant harus belum hanya baca.
  2. Isi email, ≥1 sistem berlisensi, 1 role per sistem dari katalog sistem itu (FR-030).
  3. Server memeriksa status email **pada tenant ini**: aktif → arahkan ke UF-10 (penugasan); pernah dihapus → arahkan ke UF-12; undangan tertunda → arahkan kirim ulang/batal; akun baru atau akun di tenant lain → lanjut dengan respons yang sama, tanpa mengungkap tenant lain (FR-061).
  4. Dalam transaksi serial per tenant: slot terpakai < total? lalu buat undangan (token + kode lisensi undangan, 72 jam, terikat email) dan hitung 1 slot sejak dikirim (FR-031, FR-032, NFR-013).
  5. Email undangan async; audit; sinkronisasi **tidak** dikirim sampai undangan diterima.
- Success outcome: Undangan **Tertunda**, slot terpakai +1.
- Failure paths: Slot penuh → ditolak + tawaran UF-04; sistem tak berlisensi / role di luar katalog → ditolak; dua Super Admin bersamaan pada slot terakhir → tepat satu berhasil. Kirim ulang undangan belum didefinisikan rinci `[→ T-06]`.

### UF-07: Terima undangan — akun baru
- Actor: Pemilik email undangan
- Trigger: Link undangan.
- Steps:
  1. Halaman awal **sama** untuk akun baru dan lama (FR-033); server memverifikasi token (hash, status Tertunda, waktu terbit+72 jam).
  2. Server memutuskan alur: email belum punya akun → form dengan email dan kode terisi, tidak dapat diubah.
  3. Pengguna isi nama + password (≥12, tidak bocor). Server memverifikasi ulang token, kode, email (nilai berubah → ditolak).
  4. Satu transaksi: undangan→Diterima (sekali pakai, aman terhadap submit ganda), akun dibuat, keanggotaan Aktif, penugasan dibuat; audit.
  5. Async: penugasan dikirim ke sistem (FR-051). Ikon sistem tampil setelah login (UF-14). Wajib MFA hanya bila ia Super Admin (FR-026).
- Success outcome: Tepat satu akun, slot tetap (sudah dihitung sejak undangan).
- Failure paths: Kedaluwarsa/terpakai/dibatalkan → **pesan identik**; submit dua kali → satu berhasil; diperbolehkan saat tenant hanya baca (hanya lihat data) (FR-010).

### UF-08: Terima undangan — akun sudah ada (anggota tenant lain)
- Actor: Pemilik akun yang sudah punya akun EBP
- Trigger: Link undangan dari tenant lain.
- Steps:
  1. Halaman awal identik dengan UF-07; setelah token valid, server menentukan "akun sudah ada" dan meminta **login** (password + MFA bila aktif), tanpa membuat password baru (FR-033).
  2. Server memeriksa email sesi = email undangan; sesi akun lain tidak boleh menerima.
  3. Satu transaksi: undangan→Diterima; keanggotaan baru di tenant pengundang (slot tenant itu sudah terpakai sejak undangan; slot tenant lain tidak berubah); penugasan; audit tenant pengundang.
  4. Tidak ada informasi tenant lain yang ditampilkan di langkah mana pun (FR-061).
- Success outcome: Akun yang sama menjadi anggota tenant kedua; portal menampilkan pemilih tenant (UF-14).
- Failure paths: Password/MFA salah → pesan seragam + pembatasan percobaan (NFR-003); sesi akun lain → tidak dapat diterima; token tidak valid → pesan seragam.

### UF-09: Batalkan dan kedaluwarsa undangan
- Actor: Super Admin (batal); Waktu (kedaluwarsa)
- Trigger: Super Admin membatalkan, atau waktu terbit+72 jam tercapai.
- Steps:
  1. Batal: hanya undangan **Tertunda**; transaksi: undangan→Dibatalkan, slot kembali seketika, link tidak berlaku, audit (FR-034).
  2. Kedaluwarsa: status dihitung dari stempel waktu; undangan yang mencapai batas tepat (waktu sekarang = terbit+72 jam) sudah tidak dihitung sebagai slot dan tidak dapat dipakai, walau job pembersih belum berjalan (FR-035). Job hanya menulis status & audit "kedaluwarsa".
  3. Super Admin dapat mengirim undangan baru ke email yang sama (token + kode baru; yang lama ditolak).
- Success outcome: Slot kembali; riwayat undangan tersimpan.
- Failure paths: Batal pada undangan Diterima/Kedaluwarsa → ditolak; batal bersamaan dengan terima → tepat satu menang, slot konsisten (NFR-013). Batal saat hanya baca tidak disebut PRD `[→ T-06]`.

### UF-10: Tambah penugasan, ubah role, cabut penugasan
- Actor: Super Admin
- Trigger: Perubahan hak akses pengguna aktif.
- Steps:
  1. `[RO]` Tenant harus belum hanya baca (semua aksi ini ditolak saat hanya baca).
  2. Tambah (FR-036): sistem berlisensi + role katalog ke anggota aktif, tanpa undangan dan tanpa slot.
  3. Ubah role (FR-037) atau cabut penugasan (FR-038); cabut penugasan terakhir diperbolehkan, slot tetap terpakai, pengguna tetap bisa login portal tanpa ikon.
  4. Transaksi: ubah penugasan, naikkan versi per (akun, tenant), audit; enqueue sinkronisasi (UF-21).
  5. Pencabutan/ubah role berlaku di portal segera dan di sistem ≤60 detik (NFR-021; SD-04).
- Success outcome: Hak akses sistem sesuai penugasan.
- Failure paths: Sistem tak berlisensi / role di luar katalog / hanya baca → ditolak; sistem tak terjangkau → status sinkronisasi "tertunda", login sistem tetap diputuskan oleh verifikasi EBP (FR-052).

### UF-11: Hapus pengguna dari tenant
- Actor: Super Admin
- Trigger: Pengguna resign/koreksi email salah.
- Steps:
  1. `[RO]` Ditolak saat hanya baca (risiko diterima OQ-02b).
  2. Guard: bukan Super Admin portal terakhir (FR-040).
  3. Satu transaksi: keanggotaan→Dihapus, penugasan nonaktif, slot kembali, sesi/token tenant itu dicabut, audit; riwayat tetap atas nama pengguna dan per tenant (FR-039).
  4. Async: perintah nonaktifkan ke semua sistem (versi naik). Keanggotaan di tenant lain tidak terpengaruh.
- Success outcome: Pengguna tidak bisa memakai portal/sistem tenant itu ≤60 detik (SD-04); slot −1.
- Failure paths: Super Admin terakhir → ditolak; pengiriman ke sistem tertunda → login sistem tetap gagal karena verifikasi EBP.

### UF-12: Aktifkan kembali pengguna yang pernah dihapus
- Actor: Super Admin; pemilik akun (terima)
- Trigger: Pengguna yang dihapus perlu kembali, atau undangan ke email bekas anggota diarahkan ke sini.
- Steps:
  1. `[RO]` Ditolak saat hanya baca.
  2. Cocokkan berdasarkan **id akun** (bukan email); pilih ulang penugasan (tanpa penugasan & status Super Admin lama) `[Asumsi S3 → T-05]`.
  3. Transaksi serial per tenant: slot terpakai < total? keanggotaan→**Aktivasi ulang tertunda**, slot +1 sejak dikirim, token 72 jam; email menyebut nama tenant pengundang (FR-043).
  4. Pemilik akun menerima dengan autentikasi: verifikasi email + password baru; atau cukup login (+MFA) bila akun masih aktif di tenant lain.
  5. Diterima → keanggotaan Aktif, penugasan dibuat, riwayat lama tersambung; sinkronisasi async.
  6. Tidak diterima 72 jam → slot kembali, tetap Dihapus.
- Success outcome: Anggota aktif kembali di tenant ini.
- Failure paths: Slot penuh → ditolak; reaktivasi dan undangan bersamaan → satu berhasil, 1 slot; bekas Super Admin tidak otomatis Super Admin.

### UF-13: Angkat/cabut Super Admin dan aturan Super Admin terakhir
- Actor: Super Admin
- Trigger: Pergantian pengelola tenant.
- Steps:
  1. `[RO]` Ditolak saat hanya baca.
  2. Angkat: pilih pengguna aktif; autentikasi ulang pelaku (FR-040); transaksi: tandai Super Admin portal, penugasan otomatis "Super Admin" ke semua sistem, slot terpakai tidak berubah; semua Super Admin lain diberi tahu (email); pengguna terangkat wajib MFA pada akses berikutnya (FR-026).
  3. Cabut atau hapus Super Admin (UF-11): transaksi serial per tenant memeriksa jumlah Super Admin portal aktif setelah operasi ≥1; hanya Super Admin portal yang dihitung, bukan pemegang role "Super Admin" katalog sistem.
  4. Sinkronisasi penugasan async.
- Success outcome: Tenant selalu punya ≥1 Super Admin portal aktif.
- Failure paths: Operasi yang membuat 0 Super Admin → ditolak "minimal 1"; dua Super Admin saling mencabut bersamaan → tepat satu berhasil (NFR-013). Nasib penugasan otomatis setelah dicabut tidak didefinisikan `[→ T-08]`; Operator menonaktifkan Super Admin terakhir `[→ T-04]`.

### UF-14: Login portal dengan MFA dan pemilih tenant
- Actor: Pengguna web / Super Admin / Operator
- Trigger: Membuka portal.
- Steps:
  1. Email + password; respons gagal identik untuk email terdaftar/tidak (FR-020); batas laju per akun & per IP, jeda bertahap (NFR-003).
  2. Bila akun wajib MFA (Operator, Super Admin di tenant mana pun): TOTP atau kode pemulihan; belum terdaftar → wajib daftar dulu (FR-026). Kode salah → ditolak + audit.
  3. Sesi dibuat (idle 30 menit, absolut 12 jam; FR-027).
  4. Keanggotaan aktif: 0 → pesan "Anda belum terdaftar di perusahaan mana pun", tanpa ikon; 1 → langsung masuk; >1 → pilih tenant (FR-028).
  5. Konteks tenant dikirim eksplisit di tiap permintaan; setiap aksi sensitif memeriksa keanggotaan & status Super Admin pada tenant terpilih.
  6. Portal menampilkan ikon: lisensi tenant ∩ penugasan (Super Admin: semua sistem berlisensi) (FR-021) dan peringatan lisensi (UF-18).
  7. Pindah tenant tanpa login ulang; tidak mengakhiri sesi sistem tenant lain.
- Success outcome: Sesi portal dengan tenant terpilih.
- Failure paths: Password/TOTP salah → respons seragam, penundaan bertahap; akun dihapus dari semua tenant tetap bisa login; idle/absolut habis → login ulang; id tenant bukan miliknya → ditolak.

### UF-15: Klik ikon lalu login di sistem terintegrasi (verifikasi EBP)
- Actor: Pengguna web; Sistem terintegrasi (DMS); EBP
- Trigger: Klik ikon sistem di portal.
- Steps:
  1. Portal mengarahkan **hanya** ke URL login sistem yang terdaftar (tidak ada parameter tujuan bebas) (FR-022).
  2. Di sistem, pengguna memasukkan email + password EBP (kanal kredensial: Mekanisme ditetapkan ADR S5).
  3. Sistem meminta verifikasi ke EBP dengan kredensial mesin sistem (FR-054). EBP **satu-satunya** yang memverifikasi password; sistem tidak menyimpan, men-hash, atau mencatat password (FR-023a).
  4. EBP menerapkan batas laju bersama portal (NFR-003), lalu MFA bila akun wajib MFA `[→ T-03]`.
  5. EBP mencari tenant dengan keanggotaan aktif, tenant aktif/hanya baca, dan penugasan aktif di sistem ini. 0 → "tidak memiliki akses"; 1 → lanjut; >1 → **pilih tenant di EBP**, hanya tenant yang relevan, daftar tidak tampil sebelum kredensial valid.
  6. Hasil verifikasi memuat tepat satu tenant dan satu penugasan (role), berumur singkat (≤5 menit, sekali pakai bila memakai token; mekanisme ditetapkan ADR S5). Sistem menerima klaim tenant hanya dari EBP dan hanya bila terdaftar untuk tenant itu.
  7. Sistem membuat sesi terikat (akun, tenant, sistem); pindah tenant di sistem butuh verifikasi ulang EBP (SD-03).
- Success outcome: Pengguna masuk sistem dengan role dari penugasan; password tidak pernah disimpan sistem.
- Failure paths: EBP tak terjangkau → login gagal (fail closed); tanpa penugasan/keanggotaan nonaktif → ditolak; role "perlu ditinjau" → ditolak sampai role diganti (FR-050); klaim tenant tak terdaftar → ditolak + audit; akun Driver/Helper → tidak dapat login web (FR-041).

### UF-16: Reset password
- Actor: Pemilik akun
- Trigger: Lupa password.
- Steps:
  1. Minta reset dengan email; respons selalu identik; email hanya terkirim untuk akun aktif (FR-024).
  2. Token acak, hash tersimpan, berlaku selama sekarang < terbit+60 menit, sekali pakai; permintaan baru membatalkan yang lama (NFR-004).
  3. Buka link, atur password baru (NFR-002).
  4. Transaksi: password diganti, token hangus, semua sesi portal dan **semua sistem di semua tenant** dicabut (NFR-021; SD-08); audit tingkat akun.
  5. Email pemberitahuan ke pemilik akun.
- Success outcome: Password baru berlaku di portal dan semua sistem.
- Failure paths: Token tepat 60 menit/terpakai/diganti → ditolak; email tak dikenal/pengguna terhapus → respons identik tanpa email; diizinkan saat hanya baca.

### UF-17: Kelola akun sendiri (nama, password, email, MFA, sesi)
- Actor: Pemilik akun (semua peran)
- Trigger: Menu akun.
- Steps:
  1. Ubah nama; ubah password (password lama wajib; mencabut semua sesi, NFR-021) (FR-025).
  2. Ubah email: autentikasi ulang + MFA bila aktif → link konfirmasi ke email **baru** → email baru berlaku setelah dibuka; email lama diberi tahu.
  3. Daftar/ubah MFA (mencabut sesi di semua tenant); lihat dan akhiri sesi sendiri (FR-027).
  4. Super Admin tidak dapat mengubah email orang lain; koreksi = hapus + undang email benar.
  5. Semua diizinkan saat hanya baca (FR-010).
- Success outcome: Data akun terbarui; pencabutan sesi sesuai aturan.
- Failure paths: Password lama salah → ditolak; token konfirmasi email kedaluwarsa → email lama tetap; perubahan nama/email ke sistem tidak ada di daftar pesan FR-051 `[→ T-10]`.

### UF-18: Peringatan masa berlaku dan email pengingat
- Actor: Semua pengguna tenant; Super Admin (tombol, email); Penjadwal
- Trigger: Tanggal hari ini ≥ tanggal habis − 30 hari; atau pembukaan portal.
- Steps:
  1. Portal menghitung "N hari lagi" = tanggal habis − tanggal hari ini (WIB, selisih kalender); peringatan tampil untuk **semua** pengguna tenant terpilih dan hanya tenant itu (FR-012, FR-028).
  2. Super Admin: tombol perpanjang → UF-05.
  3. Penjadwal mengirim email ke semua Super Admin tepat sekali pada H-30, H-7, H-1.
  4. Setelah lewat 23:59:59 WIB hari habis: banner "Lisensi habis — hanya baca" (UF-19).
  5. Setelah perpanjangan: peringatan hilang, pengingat dihitung ulang.
- Success outcome: Semua pengguna melihat peringatan sebelum habis (G-11).
- Failure paths: Job terlambat → peringatan portal tetap benar (dari stempel); email duplikat dicegah oleh penanda per tenant-per-tenggat.

### UF-19: Lisensi habis — hanya baca dan pengecualian yang diizinkan
- Actor: Semua; Sistem terintegrasi
- Trigger: 00:00:00 WIB hari setelah tanggal habis (tanpa masa tenggang), atau status lisensi tak dapat diperbarui >24 jam di sistem (FR-053).
- Steps:
  1. Portal/Console memeriksa status dari stempel waktu pada setiap aksi tulis; sistem memeriksa dari tanggal habis yang diterima (bukan menunggu pemberitahuan) (FR-053; AD-08, SD-06).
  2. **Diizinkan:** login/logout, lihat data, reset/ganti password, ubah nama & email sendiri, daftar/ubah MFA, akhiri sesi sendiri, pindah tenant, kirim ulang link aktivasi pembeli, selesaikan pendaftaran dari undangan/aktivasi yang sudah terkirim sebelum habis, ajukan perpanjangan, penonaktifan akun oleh Operator karena insiden (UF-20), master data Driver & Helper di DMS web.
  3. **Ditolak:** undangan baru, penugasan baru, ubah/cabut role, hapus/aktifkan kembali pengguna, angkat/cabut Super Admin, slot/sistem tambahan, semua transaksi bisnis di sistem web.
  4. **Dikecualikan:** aplikasi Driver/Helper DMS lewat endpoint khusus aplikasi: token web tidak dapat memanggil endpoint aplikasi dan sebaliknya; token aplikasi terikat satu tenant, dibatasi laju, diaudit, tanpa operasi pengguna/role/portal (FR-055).
  5. Perpanjangan dikonfirmasi → normal kembali ≤5 menit (UF-05).
- Success outcome: Tidak ada aksi tulis web di luar daftar izin yang berhasil (G-05).
- Failure paths: Pembaruan status tertunda >24 jam → sistem beralih hanya baca sendiri, aplikasi Driver tetap jalan; pembatalan undangan, kirim ulang undangan, dan penerimaan aktivasi ulang saat hanya baca tidak tercantum di salah satu daftar `[→ T-06]`.

### UF-20: Operator menonaktifkan akun karena insiden keamanan
- Actor: Operator EBP
- Trigger: Laporan akun dibobol.
- Steps:
  1. Operator memilih akun dan mengisi **alasan wajib** (tanpa alasan → ditolak) (FR-010). Boleh saat tenant hanya baca.
  2. Transaksi: akun/keanggotaan ditandai nonaktif, semua sesi dicabut, audit di log Operator **dan** log tenant.
  3. Async: perintah nonaktifkan ke sistem; pengguna tak dapat memakai portal maupun sistem ≤60 detik (NFR-021).
- Success outcome: Akun tidak dapat dipakai; jejak audit lengkap.
- Failure paths: Tanpa alasan → ditolak; cara Operator mengidentifikasi akun tanpa melihat data pengguna, cakupan akun vs tenant, dan pemulihan bila akun itu satu-satunya Super Admin tidak didefinisikan `[→ T-04]`.

### UF-21: Sinkronisasi ke sistem (retry, dead-letter, resync)
- Actor: Pengirim Sinkronisasi; Sistem terintegrasi; Operator teknis
- Trigger: Perubahan penugasan/role/pencabutan/penonaktifan/status lisensi.
- Steps:
  1. Perubahan ditulis dalam transaksi yang sama dengan perubahan sumbernya dengan nomor versi per (akun, tenant); muatan: id tenant, id akun, email, nama, kode role, versi (FR-051).
  2. Pengirim mengirim async, berurutan per (akun, tenant), idempoten; sistem menolak versi lebih lama dari yang diketahui (FR-052).
  3. Gagal → retry jeda bertahap hingga 24 jam; portal menampilkan status per sistem (Menunggu/Tertunda/Terkirim/Gagal).
  4. Setelah 24 jam → antrian gagal (dead-letter) + peringatan Operator teknis.
  5. Sinkronisasi penuh per tenant per sistem dapat dijalankan setelah sistem pulih (SD-05).
- Success outcome: Salinan di sistem konsisten dengan EBP.
- Failure paths: Sistem mati → EBP tetap berfungsi; penonaktifan tetap efektif lewat verifikasi login; urutan terbalik → versi lama diabaikan. Siapa yang boleh memicu resync belum disebut `[→ T-12]`.

### UF-22: Perubahan katalog role
- Actor: Sistem terintegrasi; EBP; Super Admin
- Trigger: Sistem menambah/menghapus kode role.
- Steps:
  1. EBP memperoleh katalog (kode + nama) dari sistem; pilihan role di UI dan validasi API memakai katalog terbaru (FR-050, FR-030).
  2. Kode role dihapus → semua penugasan yang memakainya ditandai "perlu ditinjau", Super Admin diberi tahu, pengguna itu tidak dapat login ke sistem tersebut sampai role diganti (UF-10).
  3. Audit perubahan katalog (FR-042).
- Success outcome: Tidak ada penugasan dengan role tak dikenal yang bisa login.
- Failure paths: Cara/waktu EBP mengetahui perubahan katalog (tarik berkala vs dorong) tidak ditetapkan → "Mekanisme ditetapkan ADR S5" `[→ T-11]`; role "Super Admin" katalog yang dihapus untuk Super Admin portal tidak didefinisikan `[→ T-08]`.

### UF-23: Operator mengelola daftar harga
- Actor: Operator EBP
- Trigger: Perubahan harga.
- Steps:
  1. Ubah harga per sistem dan per slot per tahun (FR-013).
  2. Harga baru berlaku untuk **pengajuan baru**; pesanan yang sudah diajukan tetap memakai harga terkunci (FR-008).
  3. Audit Operator (nilai lama/baru).
- Success outcome: Perhitungan prorata memakai harga yang benar.
- Failure paths: Super Admin/pengguna web memanggil API harga → 403. Harga 1 seat = 7 × harga slot belum pasti (OQ-01) → perhitungan total mengikuti daftar harga yang ditetapkan Operator.

### UF-24: Ringkasan lisensi dan log audit
- Actor: Super Admin; Operator
- Trigger: Membuka halaman lisensi atau audit.
- Steps:
  1. Super Admin: sistem berlisensi, total slot, terpakai (aktif + undangan tertunda + aktivasi ulang tertunda), sisa, tanggal habis, riwayat pesanan (FR-011); status sinkronisasi per sistem (FR-052).
  2. Log audit tenant: hanya entri tenant sendiri; entri tingkat akun hanya terlihat pemilik akun; Operator hanya log Operator (FR-042).
  3. Entri tidak dapat diubah/dihapus (append-only, tamper-evident, retensi ≥5 tahun, NFR-007).
- Success outcome: Perubahan dapat ditelusuri.
- Failure paths: Operator membuka audit tenant atau Super Admin tenant lain → ditolak.

### UF-25: Registrasi sistem terintegrasi dan kredensial mesin
- Actor: Operator teknis; Sistem terintegrasi
- Trigger: Onboarding sistem baru, rotasi, atau pencabutan kredensial.
- Steps:
  1. Sistem didaftarkan di EBP: URL login terdaftar, daftar tenant, kredensial mesin unik per sistem (FR-054, NFR-020), tanpa mengubah kode portal.
  2. Kredensial dapat dirotasi/dicabut tanpa downtime; panggilan dengan kredensial lama ditolak.
  3. Kontrak API berversi, kompatibel mundur dalam satu versi mayor (contract test).
  4. Sistem wajib menyediakan isolasi tenant (FR-062), tidak menyediakan pintu pengelolaan pengguna web (FR-041), menegakkan hanya baca (FR-053).
- Success outcome: Sistem baru bergabung hanya dengan registrasi.
- Failure paths: Klaim tenant yang tidak terdaftar untuk sistem → ditolak + audit.

### 3.1 Aturan Lintas Alur (CR)
| ID | Aturan | Requirement | Tempat berlaku |
|---|---|---|---|
| CR-01 | Lisensi dan slot tidak dapat dihapus lewat UI/API oleh siapa pun; tidak ada transisi "hapus" di ST-01..04 | FR-009 | UF-04, UF-05, ST-04 |
| CR-02 | Semua data terikat tepat satu tenant; isolasi di lapisan data; ID tak dapat ditebak; cache, file, ekspor, job terikat tenant; akun lintas tenant hanya terlihat nama + email; Super Admin tenant A tidak melihat tenant B | FR-060, FR-061, FR-062, NFR-005 | Semua UF; SD-02, SD-03, SD-04 |
| CR-03 | Sistem terintegrasi tidak punya fitur tambah pengguna web / ubah role; Driver/Helper tidak bisa login web | FR-041 | UF-15, UF-19, UF-25, SD-06 |
| CR-04 | Setiap peristiwa pada FR-042 menulis audit (pelaku, waktu WIB, tenant, aksi, objek, nilai lama/baru, IP, UA; tanpa password/token) di cakupan yang benar | FR-042, NFR-007 | Semua UF yang mengubah data |
| CR-05 | Semua tanggal WIB; kedaluwarsa dari stempel waktu | PRD §7.0, NFR-014 | UF-01, 02, 05, 06, 09, 12, 16, 18, 19 |
| CR-06 | Respons seragam anti-enumerasi + batas laju per akun & IP dengan jeda bertahap | FR-002, FR-020, FR-024, FR-033, FR-061, NFR-003 | UF-01, 07, 08, 14, 15, 16 |
| CR-07 | Token acak ≥128 bit, disimpan hash, sekali pakai, token baru membatalkan token lama sejenis | NFR-004 | UF-03, 06, 12, 15, 16, 17 |
| CR-08 | Pengecualian Driver/Helper hanya lewat endpoint aplikasi dan akun Driver/Helper | FR-055 | UF-19, SD-06 |

## 4. Use Cases
Spec = alur rinci di §3 dan skenario Gherkin di [PRD-0001 §9](../requirements/PRD-0001.md).

| ID | Name | Actor | Requirement IDs | Spec |
|---|---|---|---|---|
| UC-01 | Ajukan pembelian lisensi baru | Calon pembeli | FR-001, FR-002, NFR-022 | UF-01, AD-01 |
| UC-02 | Konfirmasi pembayaran dan aktifkan lisensi | Operator EBP | FR-003, FR-004, FR-014, FR-060 | UF-02, SD-01 |
| UC-03 | Tolak pembayaran | Operator EBP | FR-003 | UF-02, ST-01 |
| UC-04 | Aktivasi akun Super Admin pembeli / kirim ulang link | Pembeli, Super Admin | FR-004, FR-026 | UF-03 |
| UC-05 | Ajukan slot tambahan | Super Admin | FR-005, FR-008 | UF-04, AD-02 |
| UC-06 | Ajukan sistem tambahan | Super Admin | FR-006, FR-008 | UF-04, AD-02 |
| UC-07 | Ajukan perpanjangan | Super Admin | FR-007 | UF-05, AD-02 |
| UC-08 | Konfirmasi pesanan tambahan / perpanjangan | Operator EBP | FR-003, FR-005, FR-006, FR-007, FR-010 | UF-04, UF-05, SD-07 |
| UC-09 | Undang pengguna | Super Admin | FR-030, FR-031, FR-032 | UF-06, AD-03 |
| UC-10 | Terima undangan (akun baru / akun lama) | Pemilik email | FR-033, FR-061 | UF-07, UF-08, AD-04, SD-02 |
| UC-11 | Batalkan undangan | Super Admin | FR-034 | UF-09, ST-02 |
| UC-12 | Kedaluwarsakan undangan | Waktu | FR-035 | UF-09, ST-02 |
| UC-13 | Tambah penugasan | Super Admin | FR-036 | UF-10 |
| UC-14 | Ubah role | Super Admin | FR-037 | UF-10, SD-04 |
| UC-15 | Cabut penugasan | Super Admin | FR-038 | UF-10, SD-04 |
| UC-16 | Hapus pengguna dari tenant | Super Admin | FR-039 | UF-11, AD-05, SD-04 |
| UC-17 | Aktifkan kembali pengguna | Super Admin, pemilik akun | FR-043 | UF-12, AD-05, ST-03 |
| UC-18 | Angkat / cabut Super Admin | Super Admin | FR-040 | UF-13, AD-06 |
| UC-19 | Login portal dengan MFA | Semua pengguna | FR-020, FR-026, FR-027 | UF-14, AD-07 |
| UC-20 | Pilih / pindah tenant | Pengguna web | FR-028 | UF-14, AD-07 |
| UC-21 | Lihat ikon sistem dan buka sistem | Pengguna web, Super Admin | FR-021, FR-022 | UF-14, UF-15 |
| UC-22 | Login ke sistem terintegrasi | Pengguna web, Sistem | FR-023, FR-041 | UF-15, SD-03 |
| UC-23 | Reset password | Pemilik akun | FR-024 | UF-16, SD-08 |
| UC-24 | Kelola akun sendiri | Pemilik akun | FR-025, FR-026, FR-027 | UF-17 |
| UC-25 | Lihat peringatan masa berlaku dan terima pengingat | Pengguna, Super Admin, Penjadwal | FR-012 | UF-18, ST-04 |
| UC-26 | Penegakan hanya baca | Portal, Sistem | FR-010, FR-053, FR-055 | UF-19, AD-08, SD-06, ST-04 |
| UC-27 | Nonaktifkan akun karena insiden | Operator EBP | FR-010, FR-042 | UF-20 |
| UC-28 | Sinkronisasi penugasan ke sistem | Pengirim Sinkronisasi, Sistem | FR-051, FR-052 | UF-21, AD-09, ST-05, SD-05 |
| UC-29 | Kelola katalog role | Sistem, Super Admin | FR-050 | UF-22 |
| UC-30 | Kelola daftar harga | Operator EBP | FR-013 | UF-23 |
| UC-31 | Lihat ringkasan lisensi | Super Admin, Operator | FR-011 | UF-24 |
| UC-32 | Lihat log audit | Super Admin, Operator, pemilik akun | FR-042 | UF-24 |
| UC-33 | Registrasi sistem dan kredensial mesin | Operator teknis, Sistem | FR-054 | UF-25 |
| UC-34 | Kelola master data Driver/Helper dan aplikasi Driver | Super Admin, Driver/Helper | FR-041, FR-053, FR-055 | UF-19, SD-06 |
| UC-35 | Kedaluwarsakan pesanan | Waktu | FR-002, PRD §7.0 | UF-01, UF-04, ST-01 |

## 5. Activity Diagrams dan State Diagrams

### 5.1 Activity Diagrams

#### AD-01: Pesanan lisensi baru sampai aktivasi
```mermaid
flowchart TD
  start((Mulai)) --> f1["Pembeli mengisi form"]
  f1 --> v1{"Input valid dan lolos anti-bot dan batas laju?"}
  v1 -->|tidak| e1["Tolak dengan pesan validasi"] --> stop1((Selesai))
  v1 -->|ya| p1["Hitung total, tampilkan, pembeli ajukan"]
  p1 --> p2["Catat pesanan Menunggu pembayaran, harga terkunci"]
  p2 --> p3["Kirim email ringkasan async, respons seragam"]
  p3 --> w1{"Keputusan dalam 14 hari?"}
  w1 -->|"tidak, 14 hari lewat"| x1["Pesanan Kedaluwarsa"] --> stop2((Selesai))
  w1 -->|"Operator menolak"| x2["Pesanan Ditolak + email penolakan"] --> stop3((Selesai))
  w1 -->|"Operator konfirmasi"| c1{"Ref unik dan status masih Menunggu?"}
  c1 -->|tidak| e2["Tolak, tanpa perubahan"] --> w1
  c1 -->|ya| t1["Transaksi atomik: tenant, lisensi, slot, Super Admin, penugasan otomatis, token aktivasi, audit"]
  t1 --> m1["Email aktivasi 72 jam async + antrian sinkronisasi"]
  m1 --> a1{"Link dibuka sebelum 72 jam?"}
  a1 -->|tidak| r1["Minta kirim ulang, link lama batal"] --> a1
  a1 -->|ya| a2["Atur password dan daftar MFA"]
  a2 --> a3["Super Admin aktif, ikon tampil"] --> stop4((Selesai))
```

#### AD-02: Pesanan tambahan (slot/sistem) dan perpanjangan
```mermaid
flowchart TD
  start((Mulai)) --> j1{"Jenis pengajuan"}
  j1 -->|"slot atau sistem"| r1{"Tenant hanya baca?"}
  r1 -->|ya| e1["Ditolak"] --> stop1((Selesai))
  r1 -->|tidak| s1{"Jumlah slot bilangan bulat 1 atau lebih / sistem belum berlisensi?"}
  s1 -->|tidak| e2["Ditolak"] --> stop1
  s1 -->|ya| h1["Hitung prorata inklusif, bulatkan satu kali pada total, kunci harga"]
  j1 -->|perpanjangan| p1{"Sudah ada perpanjangan tertunda?"}
  p1 -->|ya| e3["Ditolak"] --> stop1
  p1 -->|tidak| h2["Harga setahun penuh, kunci harga"]
  h1 --> o1["Pesanan Menunggu pembayaran"]
  h2 --> o1
  o1 --> w1{"Operator konfirmasi?"}
  w1 -->|tolak| x1["Ditolak"] --> stop1
  w1 -->|ya| k1{"Jenis dan masa lisensi"}
  k1 -->|"slot atau sistem, lisensi sudah habis atau sudah diperpanjang"| x2["Kedaluwarsa, ajukan ulang dengan harga baru"] --> stop1
  k1 -->|"slot atau sistem, lisensi berjalan"| a1["Transaksi: slot bertambah atau sistem masuk, berakhir bersama lisensi"]
  k1 -->|perpanjangan| a2["Transaksi: masa baru, pesanan tambahan tertunda Kedaluwarsa, tenant Aktif"]
  a1 --> y1["Sinkronisasi async ke sistem"]
  a2 --> y1
  y1 --> stop2((Selesai))
```

#### AD-03: Undang pengguna (slot dan arahan email)
```mermaid
flowchart TD
  start((Mulai)) --> r1{"Tenant hanya baca?"}
  r1 -->|ya| e1["Ditolak, lisensi habis"] --> stop((Selesai))
  r1 -->|tidak| v1{"Sistem berlisensi dan role di katalog sistem itu?"}
  v1 -->|tidak| e2["Ditolak"] --> stop
  v1 -->|ya| m1{"Status email di tenant ini"}
  m1 -->|"aktif"| d1["Arahkan ke penugasan FR-036"] --> stop
  m1 -->|"pernah dihapus"| d2["Arahkan ke aktifkan kembali FR-043"] --> stop
  m1 -->|"undangan tertunda"| d3["Arahkan ke kirim ulang atau batal"] --> stop
  m1 -->|"baru atau akun di tenant lain, respons seragam"| l1["Masuk bagian kritis serial per tenant"]
  l1 --> s1{"Slot terpakai kurang dari total?"}
  s1 -->|tidak| e3["Ditolak slot penuh, tawarkan slot tambahan"] --> stop
  s1 -->|ya| i1["Buat undangan: token + kode, 72 jam, terikat email, slot terpakai +1"]
  i1 --> i2["Audit + email undangan async"] --> stop
```

#### AD-04: Penerimaan undangan (akun baru vs akun lama)
```mermaid
flowchart TD
  start((Buka link)) --> t1{"Token valid: hash cocok, Tertunda, sekarang kurang dari terbit + 72 jam?"}
  t1 -->|tidak| e1["Pesan seragam kedaluwarsa atau terpakai atau batal"] --> stop((Selesai))
  t1 -->|ya| k1{"Email sudah punya akun EBP? ditentukan server"}
  k1 -->|"tidak, akun baru"| n1["Form: email dan kode terkunci, isi nama dan password"]
  n1 --> n2{"Email dan kode sama dengan undangan, password lolos NFR-002?"}
  n2 -->|tidak| e2["Tolak"] --> stop
  n2 -->|ya| c1["Transaksi: kunci undangan sekali pakai"]
  k1 -->|"ya, akun lama"| o1["Login password + MFA bila aktif"]
  o1 --> o2{"Email sesi sama dengan email undangan?"}
  o2 -->|tidak| e3["Tidak dapat diterima"] --> stop
  o2 -->|ya| c1
  c1 --> c2{"Undangan masih Tertunda saat dikunci?"}
  c2 -->|"tidak, kalah dari batal atau terima ganda"| e1
  c2 -->|ya| c3["Undangan Diterima, akun baru dibuat bila perlu, keanggotaan Aktif, penugasan dibuat"]
  c3 --> c4["Audit + sinkronisasi async"] --> stop
```

#### AD-05: Hapus pengguna dan aktifkan kembali
```mermaid
flowchart TD
  start((Mulai)) --> j1{"Aksi"}
  j1 -->|hapus| r1{"Hanya baca atau Super Admin terakhir?"}
  r1 -->|ya| e1["Ditolak"] --> stop((Selesai))
  r1 -->|tidak| d1["Transaksi: keanggotaan Dihapus, penugasan nonaktif, slot kembali, sesi tenant dicabut, audit"]
  d1 --> d2["Async: nonaktifkan di semua sistem"] --> stop
  j1 -->|"aktifkan kembali"| r2{"Hanya baca?"}
  r2 -->|ya| e1
  r2 -->|tidak| m1{"Cocok id akun dan status Dihapus?"}
  m1 -->|tidak| e1
  m1 -->|ya| s1{"Slot kosong? kritis serial per tenant"}
  s1 -->|tidak| e2["Ditolak slot penuh"] --> stop
  s1 -->|ya| a1["Aktivasi ulang tertunda: slot +1, token 72 jam, email menyebut tenant"]
  a1 --> a2{"Pemilik akun menerima sebelum 72 jam?"}
  a2 -->|tidak| x1["Slot kembali, tetap Dihapus"] --> stop
  a2 -->|"ya, login atau password baru"| a3["Keanggotaan Aktif tanpa penugasan dan tanpa Super Admin lama, Super Admin memilih ulang penugasan"]
  a3 --> stop
```

#### AD-06: Angkat/cabut Super Admin dan aturan terakhir
```mermaid
flowchart TD
  start((Mulai)) --> r1{"Tenant hanya baca?"}
  r1 -->|ya| e1["Ditolak"] --> stop((Selesai))
  r1 -->|tidak| j1{"Aksi"}
  j1 -->|angkat| u1{"Target pengguna aktif dan pelaku autentikasi ulang?"}
  u1 -->|tidak| e2["Ditolak"] --> stop
  u1 -->|ya| u2["Transaksi: tandai Super Admin, penugasan otomatis semua sistem, slot tidak berubah"]
  u2 --> u3["Beritahu Super Admin lain, target wajib MFA"] --> stop
  j1 -->|"cabut atau hapus Super Admin"| g1["Bagian kritis serial per tenant"]
  g1 --> g2{"Jumlah Super Admin portal aktif setelah operasi paling sedikit 1?"}
  g2 -->|tidak| e3["Ditolak, minimal 1 Super Admin"] --> stop
  g2 -->|ya| g3["Terapkan, audit, sinkronisasi async"] --> stop
```

#### AD-07: Login portal, MFA, pemilih tenant
```mermaid
flowchart TD
  start((Mulai)) --> c1["Input email dan password"]
  c1 --> l1{"Di bawah batas laju per akun dan IP?"}
  l1 -->|tidak| e0["Tunda bertahap, respons seragam"] --> stop((Selesai))
  l1 -->|ya| c2{"Kredensial benar?"}
  c2 -->|tidak| e1["Respons gagal seragam, audit, hitung percobaan"] --> stop
  c2 -->|ya| m1{"Akun wajib MFA?"}
  m1 -->|ya| m2{"TOTP atau kode pemulihan benar, atau MFA baru didaftarkan?"}
  m2 -->|tidak| e2["Tolak dan audit"] --> stop
  m2 -->|ya| s1["Buat sesi: idle 30 menit, absolut 12 jam"]
  m1 -->|tidak| s1
  s1 --> t1{"Keanggotaan aktif"}
  t1 -->|"0"| z1["Pesan belum terdaftar di perusahaan, tanpa ikon"] --> stop
  t1 -->|"1"| p1["Masuk tenant itu"]
  t1 -->|"lebih dari 1"| p2["Pilih tenant"] --> p1
  p1 --> p3["Tampilkan ikon: lisensi irisan penugasan, peringatan lisensi tenant ini"] --> stop
```

#### AD-08: Penegakan hanya baca (portal dan sistem web)
```mermaid
flowchart TD
  start((Permintaan masuk)) --> k1{"Kredensial dan endpoint"}
  k1 -->|"token aplikasi Driver/Helper ke endpoint aplikasi"| a1["Tidak dibatasi lisensi, tetap terautentikasi, terikat satu tenant, dibatasi laju, diaudit"] --> stop((Selesai))
  k1 -->|"token aplikasi ke endpoint web atau token web ke endpoint aplikasi"| e0["Ditolak"] --> stop
  k1 -->|"token web ke endpoint web"| s1{"Sekarang lewat 23:59:59 WIB tanggal habis, atau status lisensi tidak berhasil diperbarui 24 jam atau lebih?"}
  s1 -->|tidak| ok1["Proses normal"] --> stop
  s1 -->|"ya, hanya baca"| w1{"Jenis aksi"}
  w1 -->|"baca, login, akun sendiri, MFA, sesi, pindah tenant, ajukan perpanjangan, master data Driver/Helper, selesaikan undangan atau aktivasi yang sudah terkirim, penonaktifan insiden oleh Operator"| ok2["Diizinkan"] --> stop
  w1 -->|"undang, penugasan, role, hapus, aktifkan kembali, Super Admin, slot atau sistem tambahan, transaksi bisnis"| no1["Ditolak, pesan lisensi habis, data lama tetap terlihat"] --> stop
```

#### AD-09: Pengiriman sinkronisasi dengan retry dan dead-letter
```mermaid
flowchart TD
  start((Perubahan tersimpan di transaksi sumber)) --> q1["Antrian per akun dan tenant, versi naik"]
  q1 --> d1["Kirim ke sistem async, idempoten"]
  d1 --> r1{"Sistem merespons sukses?"}
  r1 -->|ya| ok1["Status Terkirim"] --> stop((Selesai))
  r1 -->|tidak| t1{"Lebih dari 24 jam sejak perubahan?"}
  t1 -->|tidak| b1["Status Tertunda, tunggu jeda bertahap"] --> d1
  t1 -->|ya| dl1["Antrian gagal dan peringatan Operator teknis"]
  dl1 --> rs1["Sinkronisasi penuh per tenant per sistem setelah sistem pulih"] --> d1
```

### 5.2 State Diagrams

#### ST-01: Pesanan (Order)
Berlaku untuk pesanan lisensi baru, slot, sistem, dan perpanjangan. Aturan 14 hari berasal dari FR-002; kedaluwarsa pesanan tambahan juga dipicu §7.0 `[→ T-07]`.
```mermaid
stateDiagram-v2
  state "Menunggu pembayaran" as MP
  state "Dikonfirmasi" as DK
  state "Ditolak" as DT
  state "Kedaluwarsa" as KD
  [*] --> MP: pengajuan
  MP --> DK: Operator konfirmasi, ref unik, sekali saja
  MP --> DT: Operator tolak
  MP --> KD: 14 hari tanpa konfirmasi
  MP --> KD: pesanan tambahan, lisensi habis atau perpanjangan dikonfirmasi
  DK --> [*]
  DT --> [*]
  KD --> [*]
```

#### ST-02: Undangan (Invitation)
```mermaid
stateDiagram-v2
  state "Tertunda (1 slot terpakai)" as TD
  state "Diterima" as DR
  state "Dibatalkan" as DB
  state "Kedaluwarsa" as KD
  state "Diganti" as GT
  [*] --> TD: Super Admin kirim, slot +1
  TD --> DR: pemilik email menerima sebelum 72 jam
  TD --> DB: Super Admin batalkan, slot kembali
  TD --> KD: sekarang sama atau lebih dari terbit + 72 jam, slot kembali
  TD --> GT: undangan baru atau kirim ulang membatalkan token lama
  DR --> [*]
  DB --> [*]
  KD --> [*]
  GT --> [*]
```
Keadaan "Diganti" mengikuti NFR-004 (token baru membatalkan token lama sejenis); perilaku kirim ulang undangan belum dirinci PRD `[→ T-06]`.

#### ST-03: Keanggotaan tenant (Membership)
Keanggotaan adalah relasi (akun, tenant); satu akun dapat punya keanggotaan di banyak tenant, masing-masing dengan status sendiri.
```mermaid
stateDiagram-v2
  state "Aktif (1 slot)" as AK
  state "Dihapus" as DH
  state "Aktivasi ulang tertunda (1 slot)" as AU
  [*] --> AK: undangan diterima atau pembeli diaktifkan
  AK --> DH: Super Admin hapus, kecuali Super Admin terakhir
  DH --> AU: Super Admin aktifkan kembali, slot +1, token 72 jam
  AU --> AK: pemilik akun menerima dengan autentikasi, tanpa penugasan lama
  AU --> DH: 72 jam lewat, slot kembali
```
Catatan: penonaktifan akun oleh Operator karena insiden (FR-010) tidak punya status di PRD `[→ T-04]`.

#### ST-04: Lisensi tenant
```mermaid
stateDiagram-v2
  state "Hanya baca" as HB
  state Aktif {
    [*] --> Normal
    Normal --> Peringatan: H-30 sebelum tanggal habis
    Peringatan --> Normal: perpanjangan dikonfirmasi
  }
  [*] --> Aktif: konfirmasi pesanan lisensi baru
  Aktif --> HB: 00:00:00 WIB hari setelah tanggal habis, tanpa masa tenggang
  HB --> Aktif: perpanjangan dikonfirmasi, normal paling lambat 5 menit
```
Tidak ada transisi penghapusan lisensi (CR-01). Perpanjangan saat Aktif memperbarui tanggal habis tanpa mengubah status.

#### ST-05: Perubahan sinkronisasi per (akun, tenant, sistem)
```mermaid
stateDiagram-v2
  state "Menunggu" as MG
  state "Tertunda" as TD
  state "Terkirim" as TK
  state "Antrian gagal" as DL
  [*] --> MG: perubahan dibuat, versi naik
  MG --> TK: sistem menerima
  MG --> TD: pengiriman gagal
  TD --> TK: retry berhasil
  TD --> DL: 24 jam tetap gagal, peringatan Operator teknis
  DL --> MG: sinkronisasi penuh
  TK --> [*]
```

### 5.3 Batas Transaksi dan Konkurensi (NFR-013)
Seluruh operasi di bawah mengubah salah satu invarian: **slot terpakai ≤ total slot**, **tenant punya ≥1 Super Admin portal aktif**, **satu pesanan → paling banyak satu tenant**. Setiap operasi dijalankan sebagai satu transaksi atomik yang diserialkan per tenant (atau per pesanan untuk konfirmasi). Mekanisme ditetapkan ADR S5.

| Operasi | Invarian yang dijaga | Hasil bila bersamaan |
|---|---|---|
| Undang (UF-06) | slot ≤ total | Tepat satu pada slot terakhir |
| Batal / kedaluwarsa / terima undangan (UF-09, 07, 08) | undangan sekali pakai; slot konsisten | Salah satu menang; terima ganda → satu akun |
| Hapus pengguna (UF-11) | slot, ≥1 Super Admin | Slot kembali tepat sekali |
| Aktifkan kembali vs undang (UF-12, 06) | 1 slot per anggota | Hanya satu proses berhasil |
| Angkat/cabut Super Admin (UF-13) | ≥1 Super Admin | Saling cabut: tepat satu berhasil |
| Konfirmasi slot tambahan (UF-04) | slot ≤ total saat operasi lain berjalan | Total naik atomik |
| Konfirmasi pesanan (UF-02) | 1 pesanan → 1 tenant | Tepat satu konfirmasi berhasil |

## 6. Sequence Diagrams

### SD-01: Aktivasi lisensi baru (Operator konfirmasi sampai Super Admin aktif)
```mermaid
sequenceDiagram
  actor OP as Operator EBP
  actor PB as Pembeli
  participant AO as Area Operator
  participant BE as Backend EBP
  participant DB as Penyimpanan data
  participant SY as Pengirim Sinkronisasi
  participant ML as Email SMTP
  participant DMS as Sistem DMS
  OP->>AO: Konfirmasi pesanan + ref pembayaran
  AO->>BE: konfirmasi(pesananId, ref) dengan sesi Operator + MFA
  BE->>DB: BEGIN, kunci pesanan
  BE->>DB: cek status = Menunggu dan ref belum pernah dipakai
  alt ref dipakai atau status bukan Menunggu atau kedaluwarsa
    BE-->>AO: ditolak, tanpa perubahan
  else valid
    BE->>DB: pesanan = Dikonfirmasi, buat tenant, lisensi (§7.0 WIB), slot = seat x 7
    BE->>DB: keanggotaan pembeli = Super Admin, penugasan otomatis semua sistem
    BE->>DB: token aktivasi (hash, 72 jam), perubahan sinkronisasi (versi), audit Operator + tenant
    BE->>DB: COMMIT
    BE-->>AO: berhasil
    BE-)ML: email aktivasi (async)
    BE-)SY: enqueue penugasan Super Admin
    SY-)DMS: buat penugasan (tenantId, akunId, email, nama, role, versi)
  end
  PB->>BE: buka link aktivasi (token)
  BE->>DB: verifikasi hash, belum dipakai, sekarang kurang dari terbit + 72 jam
  alt token tidak valid
    BE-->>PB: pesan seragam, dapat minta kirim ulang
  else valid
    PB->>BE: password baru + daftar TOTP
    BE->>DB: simpan hash password, MFA, hanguskan token, audit
    BE-->>PB: masuk portal sebagai Super Admin
  end
```

### SD-02: Penerimaan undangan, akun baru vs akun yang sudah ada
```mermaid
sequenceDiagram
  actor U as Pemilik email
  participant FE as Portal halaman undangan
  participant BE as Backend EBP
  participant DB as Penyimpanan data
  participant SY as Pengirim Sinkronisasi
  participant SYS as Sistem terintegrasi
  U->>FE: buka link undangan
  FE->>BE: verifikasi(token)
  BE->>DB: hash cocok, status Tertunda, sekarang kurang dari terbit + 72 jam
  alt token tidak valid, kedaluwarsa, terpakai, atau dibatalkan
    BE-->>FE: pesan seragam
  else valid
    BE->>DB: email undangan sudah punya akun EBP?
    alt akun baru
      BE-->>FE: form, email dan kode terkunci
      U->>FE: nama + password
      FE->>BE: daftar(token, kode, email, nama, password)
      BE->>DB: BEGIN, kunci undangan (sekali pakai)
      BE->>DB: cek ulang token, kode, email, Tertunda, password lolos NFR-002
      alt kalah balapan atau nilai berubah
        BE-->>FE: ditolak, tepat satu akun dibuat
      else menang
        BE->>DB: buat akun, undangan = Diterima, keanggotaan Aktif, penugasan, audit
        BE->>DB: COMMIT
        BE-)SY: enqueue penugasan
        SY-)SYS: buat penugasan
        BE-->>FE: akun aktif, arahkan login
      end
    else akun sudah ada, mis. anggota tenant lain
      BE-->>FE: minta login, tanpa info tenant lain
      U->>FE: password dan MFA bila aktif
      FE->>BE: login + terima(token)
      BE->>DB: email sesi = email undangan?
      alt email sesi berbeda
        BE-->>FE: tidak dapat diterima
      else sama
        BE->>DB: BEGIN, undangan = Diterima, keanggotaan Aktif di tenant pengundang, penugasan, audit tenant pengundang, COMMIT
        BE-)SY: enqueue penugasan
        SY-)SYS: buat penugasan
        BE-->>FE: berhasil, tampil pemilih tenant
      end
    end
  end
```
Catatan: pada tenant hanya baca, penerimaan undangan yang sudah terkirim sebelum habis tetap diproses, tetapi pengguna hanya dapat melihat data (FR-010).

### SD-03: Login sistem lewat verifikasi EBP (fail closed)
Kanal pengambilan kredensial dan bentuk hasil verifikasi: Mekanisme ditetapkan ADR S5.
```mermaid
sequenceDiagram
  actor U as Pengguna
  participant P as Portal
  participant S as Sistem DMS
  participant V as Antarmuka Verifikasi EBP
  participant DB as Penyimpanan data
  U->>P: klik ikon DMS
  P-->>U: arahkan ke URL login DMS terdaftar saja
  U->>S: email + password EBP
  S->>V: verifikasi(kredensial, sistemId) dengan kredensial mesin
  alt EBP tidak terjangkau atau timeout
    S-->>U: login gagal (fail closed), tidak ada sesi
  else EBP merespons
    V->>V: kredensial mesin sah dan batas laju bersama portal
    V->>DB: cek password
    alt password salah atau akun tak dikenal
      V-->>S: gagal seragam, audit
      S-->>U: login gagal tanpa daftar tenant
    else benar
      opt akun wajib MFA (lihat T-03)
        V-->>U: minta TOTP
        U->>V: kode
      end
      V->>DB: tenant dengan keanggotaan aktif, tenant aktif atau hanya baca, penugasan aktif di sistem ini
      alt tidak ada
        V-->>S: tolak, tidak memiliki akses
        S-->>U: pesan tidak memiliki akses
      else lebih dari satu tenant
        V-->>U: pilih tenant (hanya tenant relevan)
        U->>V: pilih tenant
      end
      V->>DB: cek penugasan bukan perlu ditinjau
      V->>DB: audit verifikasi
      V-->>S: hasil untuk tepat satu tenant dan satu penugasan (role), berumur singkat
      S->>S: terima klaim tenant hanya dari EBP, tolak bila sistem tak terdaftar untuk tenant
      S-->>U: sesi terikat (akun, tenant, sistem)
    end
  end
```

### SD-04: Propagasi pencabutan ≤ 60 detik (hapus pengguna)
Berlaku juga untuk cabut penugasan, ubah role, cabut Super Admin, dan penonaktifan oleh Operator. Cara sesi sistem diputus dalam 60 detik: Mekanisme ditetapkan ADR S5 (token akses pendek dan/atau cek status ke EBP).
```mermaid
sequenceDiagram
  actor SA as Super Admin
  actor B as Budi (pengguna dihapus)
  participant BE as Backend EBP
  participant DB as Penyimpanan data
  participant SY as Pengirim Sinkronisasi
  participant DMS as Sistem DMS
  Note over SA,DMS: T0 = commit di EBP, batas efektif T0 + 60 detik
  SA->>BE: hapus Budi (tenant terpilih)
  BE->>DB: BEGIN, guard Super Admin terakhir, keanggotaan = Dihapus
  BE->>DB: penugasan nonaktif, slot kembali, versi naik, cabut sesi portal tenant ini, audit, COMMIT
  BE-->>SA: berhasil
  Note over B,BE: Portal: permintaan Budi berikutnya ditolak seketika (sesi dicek di EBP)
  par jalur dorong
    BE-)SY: enqueue nonaktifkan (versi n)
    SY-)DMS: nonaktifkan pengguna (tenantId, akunId, versi n)
    DMS->>DMS: akhiri sesi Budi untuk tenant itu
  and jalur cek status
    B->>DMS: permintaan dengan sesi lama
    DMS->>BE: cek status (akun, tenant, sistem) paling lama setiap 60 detik
    BE-->>DMS: tidak aktif
    DMS-->>B: ditolak, sesi diakhiri
  end
  Note over DMS: Login baru selalu lewat verifikasi EBP sehingga ditolak walau dorongan tertunda
```

### SD-05: Sinkronisasi dengan retry, dead-letter, dan resync
```mermaid
sequenceDiagram
  participant BE as Backend EBP
  participant Q as Antrian perubahan
  participant SY as Pengirim Sinkronisasi
  participant DMS as Sistem DMS
  participant PT as Portal (status sinkronisasi)
  actor OT as Operator teknis
  BE->>Q: perubahan v5 ubah role dan v6 hapus untuk (akun, tenant) dalam transaksi sumber
  loop sampai sukses atau 24 jam
    SY->>Q: ambil perubahan tertua per (akun, tenant)
    SY-)DMS: kirim perubahan (idempoten, versi)
    alt DMS sukses
      DMS-->>SY: ack
      SY->>Q: tandai Terkirim
    else DMS gagal atau tidak merespons
      SY->>Q: tandai Tertunda, jadwalkan jeda bertahap
      PT->>Q: baca status, tampil Tertunda
    end
  end
  alt 24 jam tetap gagal
    SY->>Q: pindah ke antrian gagal
    SY-)OT: peringatan
    OT->>SY: sinkronisasi penuh tenant X sistem DMS, setelah DMS pulih
    SY-)DMS: kirim keadaan penuh (penugasan, versi, status lisensi)
    DMS-->>SY: ack
  end
  Note over DMS: Bila v6 tiba sebelum v5, DMS menerapkan v6 dan mengabaikan v5 karena versi lebih lama
```

### SD-06: Penegakan hanya baca di DMS, termasuk fallback status basi
```mermaid
sequenceDiagram
  actor U as Pengguna web DMS
  actor D as Driver (aplikasi)
  participant DMS as Sistem DMS
  participant EBP as Backend EBP
  EBP-)DMS: status lisensi (tanggal habis) saat aktivasi, perpanjangan, atau tarik berkala
  DMS->>DMS: simpan tanggalHabis dan waktuPembaruanTerakhir
  U->>DMS: simpan data (token web)
  DMS->>DMS: sekarang WIB lewat 23:59:59 tanggalHabis?
  alt ya, hanya baca meski pemberitahuan EBP tidak pernah tiba
    DMS-->>U: ditolak, lisensi habis, data lama tetap terlihat
  else belum
    DMS->>DMS: waktuPembaruanTerakhir lebih dari 24 jam lalu (status basi)?
    alt basi
      DMS-->>U: ditolak, hanya baca
      DMS-)EBP: coba perbarui status
    else segar
      DMS-->>U: tersimpan
    end
  end
  U->>DMS: tambah Driver di master data (web)
  DMS-->>U: diizinkan walau hanya baca
  D->>DMS: perbarui status trip atau unggah POD (token aplikasi, endpoint aplikasi)
  DMS->>DMS: token aplikasi, satu tenant, batas laju, audit
  DMS-->>D: diterima, tidak dibatasi lisensi
  U->>DMS: panggil endpoint aplikasi dengan token web
  DMS-->>U: ditolak
  D->>DMS: panggil endpoint web dengan token aplikasi
  DMS-->>D: ditolak
  EBP-)DMS: perpanjangan dikonfirmasi, tanggalHabis baru
  DMS->>DMS: kembali normal, paling lambat 5 menit sejak konfirmasi
```

### SD-07: Konfirmasi perpanjangan
```mermaid
sequenceDiagram
  actor OP as Operator EBP
  participant AO as Area Operator
  participant BE as Backend EBP
  participant DB as Penyimpanan data
  participant SY as Pengirim Sinkronisasi
  participant DMS as Sistem terintegrasi
  participant ML as Email SMTP
  OP->>AO: konfirmasi perpanjangan + ref
  AO->>BE: konfirmasi(pesananId, ref)
  BE->>DB: BEGIN, kunci tenant dan pesanan
  BE->>DB: cek status Menunggu dan ref unik
  alt konfirmasi pada atau sebelum tanggal habis
    BE->>DB: masa baru mulai hari setelah tanggal habis
  else setelah tanggal habis
    BE->>DB: masa baru mulai tanggal konfirmasi
  end
  BE->>DB: perluas semua sistem dan semua slot, pesanan slot/sistem tertunda = Kedaluwarsa, tenant = Aktif, audit
  BE->>DB: COMMIT
  BE-)SY: enqueue status lisensi
  SY-)DMS: status lisensi (tanggal habis baru)
  BE-)ML: email konfirmasi ke Super Admin
  Note over DMS: normal kembali paling lambat 5 menit (lihat T-09)
```

### SD-08: Reset password dengan pencabutan sesi semua sistem
```mermaid
sequenceDiagram
  actor U as Pemilik akun
  participant FE as Portal
  participant BE as Backend EBP
  participant DB as Penyimpanan data
  participant ML as Email SMTP
  participant SY as Pengirim Sinkronisasi
  participant SYS as Sistem terintegrasi semua tenant
  U->>FE: minta reset (email)
  FE->>BE: reset(email)
  BE->>BE: batas laju per akun dan IP
  BE-->>FE: respons identik untuk semua email
  opt akun aktif
    BE->>DB: token baru (hash, 60 menit), batalkan token lama
    BE-)ML: email link reset
  end
  U->>FE: buka link, password baru
  FE->>BE: setPassword(token, password)
  BE->>DB: sekarang kurang dari terbit + 60 menit, belum dipakai, password lolos NFR-002
  alt token tidak valid
    BE-->>FE: ditolak
  else valid
    BE->>DB: BEGIN, hash password baru, token hangus, cabut semua sesi portal semua tenant, audit akun, COMMIT
    BE-->>FE: berhasil
    BE-)ML: email pemberitahuan ke pemilik akun
    BE-)SY: cabut sesi akun di semua sistem semua tenant (lihat T-10)
    SY-)SYS: akhiri sesi akun
  end
```

## 7. Traceability
Setiap FR PRD-0001 (46 requirement: FR-001–014, FR-020–028, FR-030–043, FR-050–055, FR-060–062; PRD tidak memuat FR-015–019, FR-029, FR-044–049, FR-056–059) dan NFR kunci. Dikonfirmasi tanpa FR yang tidak terpetakan.

| Requirement | User flow | Use case | Diagram |
|---|---|---|---|
| FR-001 | UF-01 | UC-01 | AD-01 |
| FR-002 | UF-01 | UC-01, UC-35 | AD-01, ST-01 |
| FR-003 | UF-02 | UC-02, UC-03, UC-08 | AD-01, ST-01, SD-01 |
| FR-004 | UF-02, UF-03 | UC-02, UC-04 | AD-01, SD-01 |
| FR-005 | UF-04 | UC-05, UC-08 | AD-02, ST-01 |
| FR-006 | UF-04 | UC-06, UC-08 | AD-02, ST-01 |
| FR-007 | UF-05 | UC-07, UC-08 | AD-02, SD-07, ST-04 |
| FR-008 | UF-04 | UC-05, UC-06 | AD-02 |
| FR-009 | CR-01, UF-04, UF-05 | UC-05..UC-07 (tidak ada UC hapus) | ST-04 |
| FR-010 | UF-19, UF-20 | UC-26, UC-27, UC-08 | AD-08, ST-04, SD-06 |
| FR-011 | UF-24 | UC-31 | — (layar baca; data dari ST-01..04) |
| FR-012 | UF-18 | UC-25 | ST-04 |
| FR-013 | UF-23, UF-01 | UC-30 | AD-02 |
| FR-014 | UF-02, UF-25 | UC-02, UC-33 | SD-01 |
| FR-020 | UF-14 | UC-19 | AD-07 |
| FR-021 | UF-14, UF-02 | UC-21 | AD-07, SD-01 |
| FR-022 | UF-15 | UC-21 | SD-03 |
| FR-023 | UF-15 | UC-22 | SD-03 |
| FR-024 | UF-16 | UC-23 | SD-08 |
| FR-025 | UF-17 | UC-24 | — (lihat UF-17; token pada CR-07) |
| FR-026 | UF-03, UF-14, UF-13 | UC-04, UC-19 | AD-07, SD-01 |
| FR-027 | UF-14, UF-17 | UC-19, UC-24 | AD-07 |
| FR-028 | UF-14 | UC-20 | AD-07 |
| FR-030 | UF-06 | UC-09 | AD-03 |
| FR-031 | UF-06 | UC-09 | AD-03 |
| FR-032 | UF-06 | UC-09 | AD-03, ST-02 |
| FR-033 | UF-07, UF-08 | UC-10 | AD-04, SD-02 |
| FR-034 | UF-09 | UC-11 | ST-02 |
| FR-035 | UF-09 | UC-12 | ST-02 |
| FR-036 | UF-10 | UC-13 | SD-04 |
| FR-037 | UF-10 | UC-14 | SD-04 |
| FR-038 | UF-10 | UC-15 | SD-04 |
| FR-039 | UF-11 | UC-16 | AD-05, ST-03, SD-04 |
| FR-040 | UF-13 | UC-18 | AD-06 |
| FR-041 | UF-15, UF-19, UF-25, CR-03 | UC-22, UC-34 | SD-06 |
| FR-042 | UF-24, CR-04 | UC-27, UC-32 | Semua SD (langkah audit) |
| FR-043 | UF-12 | UC-17 | AD-05, ST-03 |
| FR-050 | UF-22 | UC-29 | — (lihat UF-22; efek login pada SD-03) |
| FR-051 | UF-21 | UC-28 | SD-01, SD-02, SD-04, SD-05, ST-05 |
| FR-052 | UF-21 | UC-28 | AD-09, SD-05, ST-05 |
| FR-053 | UF-19 | UC-26, UC-34 | AD-08, SD-06 |
| FR-054 | UF-25, UF-15 | UC-33 | SD-03 |
| FR-055 | UF-19, CR-08 | UC-26, UC-34 | AD-08, SD-06 |
| FR-060 | CR-02 | Semua UC | SD-01..SD-08 (scoping tenant pada langkah data) |
| FR-061 | UF-06, UF-08, CR-02 | UC-09, UC-10 | SD-02 |
| FR-062 | UF-25, CR-02 | UC-33 | SD-06 (isolasi dalam sistem), SD-03 |
| NFR-003 | UF-01, UF-07, UF-08, UF-14, UF-15, UF-16, CR-06 | UC-19, UC-22, UC-23 | AD-07, SD-03, SD-08 |
| NFR-004 | UF-03, UF-06, UF-12, UF-15, UF-16, CR-07 | UC-04, UC-09, UC-10, UC-17, UC-23 | SD-01, SD-02, SD-08, ST-02 |
| NFR-005 | CR-02 | Semua UC | SD-01..SD-08 |
| NFR-013 | UF-02, UF-06, UF-09, UF-11, UF-12, UF-13 | UC-02, UC-09, UC-10, UC-11, UC-12, UC-16, UC-17, UC-18 | §5.3, AD-03, AD-05, AD-06, SD-02 |
| NFR-021 | UF-10, UF-11, UF-13, UF-16, UF-17, UF-20 | UC-14, UC-15, UC-16, UC-18, UC-23, UC-27 | SD-04, SD-08 |
| NFR-022 | UF-01 | UC-01 | AD-01 |

Ringkasan: FR terpetakan 46 dari 46; FR tidak terpetakan: tidak ada. NFR lain (001, 002, 006–012, 014–020) tidak diturunkan menjadi alur pada S3; diteruskan ke S5/S7 (arsitektur, threat model). NFR-014 (WIB) tercakup oleh CR-05.

## 8. Temuan untuk product-analyst
Tidak ada perilaku PRD yang diubah. Item di bawah adalah celah/ambiguitas yang ditemukan saat merancang alur; asumsi sementara S3 disebut. Usulan: jawab sebelum Gate S3 atau catat sebagai keputusan di S5.

| ID | Requirement | Temuan | Asumsi sementara S3 |
|---|---|---|---|
| T-01 | FR-004, FR-002, FR-033 | Aktivasi pembeli ditulis sebagai "mengatur password", tetapi emailnya mungkin sudah punya akun EBP (anggota tenant lain). Alur akun-lama (login + MFA, FR-033) tidak disebut untuk aktivasi, sedangkan FR-002 melarang pengungkapan keberadaan email. | Mengikuti pola FR-033: halaman aktivasi tampil sama, server memutuskan alur. |
| T-02 | FR-004, FR-010 | "Super Admin dapat meminta kirim ulang link aktivasi", tetapi pembeli yang belum aktivasi belum punya sesi. Siapa/lewat apa kirim ulang dimintakan (halaman publik dari link kedaluwarsa? Operator?) tidak dijelaskan. | Permintaan lewat halaman link kedaluwarsa, respons seragam. |
| T-03 | FR-023, FR-026 | Verifikasi login sistem (FR-023) tidak menyebut MFA. Jika dilewati, MFA Super Admin dapat dihindari lewat login di sistem. | Verifikasi EBP menerapkan MFA bagi akun wajib MFA (digambar `opt` di SD-03). |
| T-04 | FR-010, FR-040, §5.1 | Penonaktifan akun oleh Operator: (a) bagaimana Operator menemukan akun tanpa boleh melihat data pengguna; (b) cakupan: akun (semua tenant) atau keanggotaan; (c) apa status dan jalur pemulihannya; (d) bila yang dinonaktifkan Super Admin terakhir, tenant tanpa Super Admin aktif bertentangan dengan semangat FR-040 dan tak ada jalur pemulihan. | Cakupan akun; pemulihan tak dimodelkan. |
| T-05 | FR-043 | Alur: pilih penugasan saat mengaktifkan kembali (skenario "memilih DMS sebagai Admin") vs "keanggotaan diaktifkan kembali tanpa penugasan, Super Admin memilih ulang". Urutan (sebelum kirim atau setelah diterima) dan perlakuan penugasan yang dipilih tidak jelas. FR-030 tidak mengatur undangan baru ke email yang berstatus aktivasi ulang tertunda (hanya konkurensi di FR-043). | Penugasan dibuat saat diterima dari pilihan Super Admin. |
| T-06 | FR-010, FR-030, FR-034, FR-035, FR-042 | Tidak dirinci: (a) pembatalan undangan, kirim ulang undangan, dan penerimaan aktivasi ulang (FR-043) saat hanya baca tidak ada di daftar izin maupun tolak FR-010; (b) "kirim ulang" undangan disebut di FR-030/FR-042 tetapi tidak ada FR yang mendefinisikannya (token lama batal? slot tetap 1? masa 72 jam diulang?). | (a) tidak dimodelkan di S3 (menunggu keputusan); (b) kirim ulang = token baru, token lama batal, slot tetap 1 (state "Diganti"). |
| T-07 | FR-002, §7.0 | Aturan 14 hari ditulis untuk pesanan lisensi baru; pesanan slot/sistem/perpanjangan tertunda tidak punya batas waktu selain kedaluwarsa karena habis/perpanjangan. Juga tidak ada ketentuan untuk konfirmasi tepat pada saat batas habis. | 14 hari hanya untuk pesanan baru; lainnya mengikuti §7.0. |
| T-08 | FR-021, FR-040, FR-050 | Penugasan otomatis "Super Admin" untuk Super Admin portal: setelah dicabut (FR-040), apakah penugasan otomatis ikut dicabut? Dapatkah dicabut/diubah dengan FR-038/FR-037? Bagaimana bila kode role "Super Admin" dihapus dari katalog? Saat sistem baru ditambah (FR-006), penugasan otomatis dibuat untuk semua Super Admin. | Penugasan otomatis dicabut saat status Super Admin dicabut; tidak dapat diubah individual. |
| T-09 | FR-010, FR-052, FR-053 | "Normal kembali ≤5 menit setelah perpanjangan" bertabrakan dengan pengiriman status via retry bertahap hingga 24 jam: bila dorongan gagal, DMS tetap hanya baca (tanggal habis lama). Tidak ada jaminan 5 menit di sisi sistem (perlu tarik berkala status lisensi, mekanisme di S5). Juga "lebih dari 24 jam" (FR-053 kalimat) vs skenario tepat 24:00:00 sudah ditolak. | Sistem menarik status berkala; batas basi = ≥24 jam (mengikuti skenario). |
| T-10 | FR-024, FR-025, FR-051, NFR-021 | Daftar pesan EBP→sistem di FR-051 (buat, ubah role, cabut, nonaktifkan, status lisensi) tidak mencakup: (a) cabut sesi akun setelah reset/ganti password/perubahan MFA di semua sistem semua tenant (FR-024, NFR-021); (b) perubahan nama/email akun yang dibawa muatan penugasan. | Ditambahkan sebagai pesan logis "cabut sesi" dan "perbarui profil" pada SD-08 (tanpa mengubah FR-051). |
| T-11 | FR-050 | Bagaimana EBP mengetahui kode role dihapus dari katalog (tarik berkala, dorong dari sistem, saat login?) dan batas waktunya tidak disebut; "DMS menghapus Supervisor" mengesankan dorongan dari sistem sedangkan "EBP meminta katalog" mengesankan tarik. | Abstrak; Mekanisme ditetapkan ADR S5. |
| T-12 | §5.1, FR-052, FR-054 | "Operator teknis" (peringatan antrian gagal, kredensial mesin, resync) bukan persona/matriks hak akses; tidak jelas apakah sama dengan Operator EBP (yang tidak boleh melihat data tenant) dan siapa boleh memicu "sinkronisasi penuh per tenant per sistem". | Peran terpisah dengan akses operasional, bukan data bisnis tenant. |
| T-13 | NFR-021, FR-023 | NFR-021 menulis "token akses di sistem ≤15 menit **atau** cek status ke EBP ≤60 detik" padahal target ≤60 detik; token 15 menit saja tidak memenuhi 60 detik kecuali disertai cek status/dorongan. | SD-04 menggambarkan dorongan + cek status ≤60 detik. |
| T-14 | FR-011, FR-043, FR-031 | Definisi "slot terpakai" di FR-011/FR-031 (aktif + undangan tertunda) tidak menyebut aktivasi ulang tertunda yang juga memakai slot (FR-043). | Aktivasi ulang tertunda dihitung (§0). |
| T-15 | FR-026 | Pemulihan MFA bila kode pemulihan habis atau perangkat hilang (terutama untuk Super Admin terakhir dan Operator) tidak ada; tanpa jalur ini tenant bisa terkunci. | Tidak dimodelkan. |
| T-16 | FR-005, FR-006, FR-008 | Pesanan slot/sistem diajukan sebelum hari habis tetapi harga dikunci pada tanggal pengajuan; bila Operator mengonfirmasi tepat setelah habis pesanan Kedaluwarsa (konsisten §7.0), tetapi tidak disebut apakah pembeli dapat meminta pengembalian/penyesuaian pembayaran manual yang sudah diterima di luar aplikasi. | Di luar lingkup S3 (proses bisnis manual). |
