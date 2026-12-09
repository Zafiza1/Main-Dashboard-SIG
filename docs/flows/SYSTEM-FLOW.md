# System Flow: EBP Console & Portal — Lisensi Seat dan Pengelolaan Pengguna

| Field | Value |
|---|---|
| Stage | 3 — System Flow Design |
| Version | 0.4 |
| Author | system-architect |
| Inputs | [PRD-0001 v1.3](../requirements/PRD-0001.md) (APR-0002 + klarifikasi §7.6; v1.3 menunggu APR-0005), [API-SPEC](../api/API-SPEC.md) (nama endpoint), [Brief v1.0](../brief/PROJECT-BRIEF-EBP-LICENSING.md) (APR-0001), [PRD-0001-VALIDATION](../requirements/PRD-0001-VALIDATION.md). SRS: belum ada. |
| Status | Change entry v0.4 menunggu approval (APR-0005); v0.3 Approved — [APR-0003](../approvals/APR-0003.md) (2026-12-09) |

## 0. Konvensi dan Batasan Dokumen
- Dokumen ini hanya menjelaskan **alur**: siapa/komponen mana melakukan apa, urutan, data yang berpindah, batas transaksi, dan penanganan gagal. Tidak ada pilihan tech stack, skema DB, atau bentuk endpoint.
- Mekanisme yang oleh PRD ditunda ke S5 (verifikasi login sistem, propagasi pencabutan ≤60 detik, serialisasi konkurensi, penyimpanan token, isolasi data, dst.) ditulis abstrak dan diberi label **"Mekanisme ditetapkan ADR S5"**.
- Semua tanggal/batas waktu mengikuti PRD §7.0 (WIB, status kedaluwarsa dihitung dari stempel waktu, bukan dari job terjadwal). Diagram tidak mengulang rumus; rujuk §7.0.
- **Sinkron** = pemanggil menunggu hasil; **Async** = dikirim lewat antrian/pekerjaan latar, hasil tidak ditunggu. Pada sequence diagram, panah `->>` = sinkron dan `-)` = async.
- Bagian yang tidak jelas atau saling bertentangan di PRD **tidak diubah diam-diam**; temuan dicantumkan di §8 "Temuan untuk product-analyst". Pada v0.2 semua asumsi S3 sebelumnya diganti aturan PRD v1.1 (§7.6 FR-015..019, FR-044..049 dan perubahan FR-010/011/023/031/051/053, NFR-021).
- Slot terpakai = anggota aktif + undangan tertunda + aktivasi ulang tertunda (FR-011, FR-031, FR-043).

## 1. Actors
| Actor | Type (human/system) | Description |
|---|---|---|
| Calon pembeli | human | Perwakilan perusahaan, publik, belum punya akun. Mengajukan pembelian lisensi baru (FR-001). |
| Operator EBP | human | Staf internal penjual. Konfirmasi/tolak pesanan, kelola harga, nonaktifkan dan pulihkan akun (termasuk MFA) setelah verifikasi identitas (FR-045). Area terpisah, MFA wajib (FR-014, FR-026). Tidak melihat data pengguna/penugasan tenant. |
| Super Admin | human | Pembeli otomatis atau pengguna yang diangkat. Kelola pengguna, undangan, penugasan, lisensi (tenant sendiri). Memegang role "Super Admin" di semua sistem berlisensi (FR-021). MFA wajib. |
| Pengguna web | human | Karyawan tenant. Satu akun dapat menjadi anggota banyak tenant (FR-061). |
| Pemilik akun (peran sementara) | human | Penerima undangan/aktivasi ulang/reset password yang belum atau sedang tidak login. |
| Driver / Helper (aplikasi) | human | Akun master data DMS, tidak memakai slot, hanya lewat endpoint aplikasi (FR-041, FR-055). |
| Admin teknis EBP | human | Staf teknis internal; akun dibuat di luar aplikasi. Registrasi sistem & kredensial mesin, antrian gagal, sinkronisasi penuh, pendaftaran sistem baru ke daftar harga, pemulihan akun Operator (FR-046, FR-052, FR-054, FR-045). **Tanpa** akses data bisnis tenant. |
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
  5. Pesanan diberi nomor `EBP-YYYYMMDD-NNNN`. Email ringkasan dikirim async berisi nomor pesanan, rincian harga, dan instruksi pembayaran (rekening tujuan, batas 14 hari); tidak ada halaman status pesanan publik (FR-015). Respons identik untuk email/perusahaan baru atau sudah terdaftar (FR-002).
  6. Penjadwal: pesanan **lisensi baru** tak dikonfirmasi 14 hari → Kedaluwarsa (ST-01). Batas 14 hari hanya untuk pesanan lisensi baru (FR-016).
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

### UF-03: Aktivasi akun Super Admin pembeli (akun baru atau akun yang sudah ada)
- Actor: Pembeli (calon Super Admin)
- Trigger: Email aktivasi (link sekali pakai 72 jam).
- Steps:
  1. Buka link; halaman aktivasi tampil **sama** untuk email baru dan email yang sudah punya akun EBP; server memverifikasi token (hash, waktu terbit+72 jam, belum dipakai) (NFR-004) lalu menentukan alur (FR-017, pola FR-033).
  2. Akun baru: atur password (≥12 karakter, tidak bocor, NFR-002). Akun sudah ada (mis. anggota tenant lain): aktivasi dengan **login password (+MFA bila aktif)**, tanpa password baru; sesi harus beremail sama dengan email pembeli.
  3. Wajib daftar TOTP + simpan kode pemulihan sebelum fitur lain bila belum punya MFA (FR-026).
  4. Masuk portal sebagai Super Admin; semua ikon sistem berlisensi tampil.
  5. Link kedaluwarsa menampilkan tombol **kirim ulang publik** (tanpa sesi, respons seragam) dengan email pembeli; bila email cocok pesanan, token baru terbit dan token lama batal (FR-004, FR-017). Diizinkan saat hanya baca (FR-010).
- Success outcome: Akun aktif, password + MFA terpasang.
- Failure paths: Token kedaluwarsa/terpakai/diganti → pesan seragam; password lemah → validasi; kirim ulang dibatasi laju (NFR-003) dan tidak mengungkap apakah email terdaftar.

### UF-04: Pengajuan slot atau sistem tambahan (prorata)
- Actor: Super Admin; Operator (konfirmasi)
- Trigger: Slot penuh (tawaran dari UF-06) atau kebutuhan sistem baru.
- Steps:
  1. `[RO]` Tenant harus belum hanya baca.
  2. Slot: jumlah bilangan bulat ≥1 (FR-005). Sistem: pilih sistem yang belum berlisensi (FR-006).
  3. Hitung harga prorata (FR-008): sisa hari inklusif dari tanggal pengajuan sampai tanggal habis, pembulatan ke atas satu kali pada total, tidak melebihi harga setahun; harga **dikunci** pada tanggal pengajuan.
  4. Pesanan tambahan **Menunggu pembayaran**.
  5. Operator mengonfirmasi (ref unik). Satu transaksi: slot bertambah / sistem masuk lisensi, berakhir bersamaan lisensi utama. Penugasan otomatis "Super Admin" untuk sistem baru ke semua Super Admin; sinkronisasi async.
  6. Bila lisensi habis atau perpanjangan dikonfirmasi sebelum pesanan ini dikonfirmasi → pesanan otomatis Kedaluwarsa (§7.0); ajukan ulang dengan harga baru. Konfirmasi dengan stempel waktu ≥ 00:00:00 WIB hari hanya baca diperlakukan sebagai setelah habis (FR-016). Tidak ada batas 14 hari untuk pesanan ini. Super Admin dapat membatalkan pesanan tertunda miliknya (UF-26).
  7. **Setelah perpanjangan dikonfirmasi tetapi sebelum periode baru dimulai** (PRD v1.3, T-S5-03): pesanan slot/sistem yang diajukan pada jendela itu diterapkan ke **periode baru** (berakhir di akhir periode baru; prorata terhadap periode baru sejak tanggal mulainya), tidak dikedaluwarsakan dan tidak mengikuti periode lama.
- Success outcome: Total slot/sistem bertambah, Console menampilkan ringkasan baru (FR-011).
- Failure paths: Jumlah ≤0 → ditolak; tenant hanya baca → ditolak; harga tidak terpengaruh perubahan harga setelah pengajuan; tidak ada aksi hapus slot/lisensi (CR-01).

### UF-05: Perpanjangan lisensi
- Actor: Super Admin (ajukan), Operator (konfirmasi)
- Trigger: Peringatan 30 hari (tombol perpanjang) atau banner hanya baca.
- Steps:
  1. Ajukan perpanjangan 1 tahun untuk semua sistem dan semua slot. Diizinkan juga saat hanya baca (FR-010).
  2. Ditolak bila sudah ada pesanan perpanjangan tertunda (FR-007). Boleh bersamaan dengan pesanan slot/sistem tertunda. Pesanan perpanjangan tertunda dapat dibatalkan Super Admin (UF-26); tidak ada batas 14 hari (FR-016).
  3. Operator konfirmasi (ref unik). Satu transaksi: masa baru mulai hari setelah tanggal habis bila konfirmasi ≤ hari habis, atau tanggal konfirmasi bila sesudahnya; pesanan slot/sistem tertunda → Kedaluwarsa; tenant → Aktif; audit.
  4. Async: status lisensi (tanggal habis baru) didorong ke semua sistem; sistem juga **menarik** status dari EBP berkala ≤5 menit sehingga tenant normal kembali ≤5 menit walau dorongan tertunda (FR-010, FR-053; SD-06).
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
- Failure paths: Slot penuh → ditolak + tawaran UF-04; sistem tak berlisensi / role di luar katalog → ditolak; dua Super Admin bersamaan pada slot terakhir → tepat satu berhasil; email berstatus aktivasi ulang tertunda → ditolak dan diarahkan ke undangan tersebut (FR-018). Kirim ulang: UF-28.

### UF-07: Terima undangan — akun baru
- Actor: Pemilik email undangan
- Trigger: Link undangan.
- Steps:
  1. Halaman awal **sama** untuk akun baru dan lama (FR-033); server memverifikasi token (hash, status Tertunda, waktu terbit+72 jam).
  2. Server memutuskan alur: email belum punya akun → form dengan email dan kode terisi, tidak dapat diubah. Setelah token terverifikasi, langkah 2 boleh menampilkan nama tenant pengundang serta sistem/role yang ditugaskan (FR-048).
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
  4. Pembatalan undangan/aktivasi ulang tertunda **diizinkan saat hanya baca** (membebaskan slot); undangan baru dan kirim ulang tidak (FR-010).
- Success outcome: Slot kembali; riwayat undangan tersimpan.
- Failure paths: Batal pada undangan Diterima/Kedaluwarsa → ditolak; batal bersamaan dengan terima → tepat satu menang, slot konsisten (NFR-013).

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
  2. Cocokkan berdasarkan **id akun** (bukan email). Super Admin **memilih penugasan saat mengirim** (tanpa penugasan & status Super Admin lama); penugasan dibuat **saat diterima** (FR-018, FR-043).
  3. Transaksi serial per tenant: slot terpakai < total? keanggotaan→**Aktivasi ulang tertunda**, slot +1 sejak dikirim, token 72 jam; email menyebut nama tenant pengundang (FR-043). Undangan baru ke email ini ditolak dan diarahkan ke aktivasi ulang tertunda (FR-018).
  4. Pemilik akun menerima dengan autentikasi: verifikasi email + password baru; atau cukup login (+MFA) bila akun masih aktif di tenant lain.
  5. Diterima → keanggotaan Aktif, penugasan dibuat dari pilihan Super Admin, riwayat lama tersambung; sinkronisasi async. Diterima saat hanya baca diizinkan bila dikirim sebelum habis (FR-010); dibatalkan Super Admin diizinkan.
  6. Tidak diterima 72 jam → slot kembali, tetap Dihapus.
- Success outcome: Anggota aktif kembali di tenant ini.
- Failure paths: Slot penuh → ditolak; reaktivasi dan undangan bersamaan → satu berhasil, 1 slot; bekas Super Admin tidak otomatis Super Admin.

### UF-13: Angkat/cabut Super Admin dan aturan Super Admin terakhir
- Actor: Super Admin
- Trigger: Pergantian pengelola tenant.
- Steps:
  1. `[RO]` Ditolak saat hanya baca.
  2. Angkat: pilih pengguna aktif; autentikasi ulang pelaku (FR-040); transaksi: tandai Super Admin portal, penugasan otomatis "Super Admin" ke semua sistem, slot terpakai tidak berubah; semua Super Admin lain diberi tahu (email); **sesi pengguna terangkat diakhiri** agar login ulang dan ia wajib mendaftar MFA sebelum memakai fitur apa pun; ia sudah dihitung untuk aturan minimal 1 (FR-019, FR-026). Siklus penugasan otomatis: UF-29.
  3. Cabut status Super Admin: dialog pencabutan meminta Super Admin memilih penugasan baru untuk pengguna itu; penugasan otomatis dicabut seluruhnya (FR-019). Hapus Super Admin (UF-11): transaksi serial per tenant memeriksa jumlah Super Admin portal aktif setelah operasi ≥1; hanya Super Admin portal yang dihitung, bukan pemegang role "Super Admin" katalog sistem.
  4. Sinkronisasi penugasan async.
- Success outcome: Tenant selalu punya ≥1 Super Admin portal aktif.
- Failure paths: Operasi yang membuat 0 Super Admin → ditolak "minimal 1"; dua Super Admin saling mencabut bersamaan → tepat satu berhasil (NFR-013). Pengecualian tunggal atas "minimal 1": Operator menonaktifkan akun Super Admin terakhir karena insiden → tenant sementara tanpa Super Admin aktif sampai akun dipulihkan (UF-27, FR-045).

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
  7. Pindah tenant tanpa login ulang; tidak mengakhiri sesi sistem tenant lain. Pemilih tenant menampilkan nama perusahaan + kota/ID pendek sebagai pembeda (FR-047).
  8. Peringatan sesi idle tampil 2 menit sebelum batas 30 menit dengan tombol "Tetap masuk" yang memperpanjang sesi idle (FR-049). Scene 3D portal berpusat pada inti EBP netral; semua sistem (termasuk ERP) tampil sebagai node orbit sesuai FR-021 (FR-049).
- Success outcome: Sesi portal dengan tenant terpilih.
- Failure paths: Password/TOTP salah → respons seragam, penundaan bertahap; akun dihapus dari semua tenant tetap bisa login; idle/absolut habis → login ulang; id tenant bukan miliknya → ditolak.

### UF-15: Klik ikon lalu login di sistem terintegrasi (verifikasi EBP)
- Actor: Pengguna web; Sistem terintegrasi (DMS); EBP
- Trigger: Klik ikon sistem di portal.
- Steps:
  1. Portal mengarahkan **hanya** ke URL login sistem yang terdaftar (tidak ada parameter tujuan bebas) (FR-022).
  2. Halaman login sistem **mengalihkan** pengguna ke **halaman login yang dihosting EBP**; email + password diketik di halaman EBP, bukan di sistem (arah S5; bentuk teknis tetap ADR S5). Kredensial **selalu dimasukkan ulang beserta MFA** (bila wajib); sesi portal tidak dipakai ulang.
  3. Sistem meminta/menerima verifikasi dari EBP dengan kredensial mesin sistem (FR-054). EBP **satu-satunya** yang menerima dan memverifikasi password; sistem tidak pernah melihat, menyimpan, men-hash, atau mencatat password (FR-023a).
  4. EBP menerapkan batas laju bersama portal (NFR-003), lalu **menerapkan MFA** bagi akun yang wajib MFA sehingga MFA tidak dapat dilewati lewat login sistem (FR-023d). Bila akun wajib MFA (mis. Super Admin) **belum mendaftar MFA**, EBP mengarahkan ke **pendaftaran MFA di EBP**; setelah selesai, alur kembali ke halaman login EBP milik sistem itu dan verifikasi dilanjutkan, tanpa memakai ulang sesi.
  5. EBP mencari tenant dengan keanggotaan aktif, tenant aktif/hanya baca, dan penugasan aktif di sistem ini. 0 → "tidak memiliki akses"; 1 → lanjut; >1 → **pilih tenant di EBP**, hanya tenant yang relevan, daftar tidak tampil sebelum kredensial valid.
  6. Hasil verifikasi memuat tepat satu tenant dan satu penugasan (role), berumur singkat (≤5 menit, sekali pakai bila memakai token; mekanisme ditetapkan ADR S5). Sistem menerima klaim tenant hanya dari EBP dan hanya bila terdaftar untuk tenant itu.
  7. Sistem membuat sesi terikat (akun, tenant, sistem); pindah tenant di sistem butuh verifikasi ulang EBP (SD-03).
  8. **Umur sesi sistem** (PRD v1.3, T-S5-02): idle ≤30 menit, absolut ≤12 jam (sejajar FR-027); perpanjangan sesi hanya setelah pemeriksaan EBP berhasil.
  9. **Sesi berjalan gagal tertutup** (PRD v1.3, T-S5-01): sistem memeriksa status sesi ke EBP secara berkala (`POST /integration/v1/sessions/check`, ≤45 detik). Bila pemeriksaan tidak berhasil (EBP tak terjangkau), sesi web sistem berakhir dalam ≤60 detik sampai EBP dapat dihubungi lagi. **Aplikasi Driver/Helper tidak terpengaruh** (FR-055). EBP menjadi dependensi wajib untuk pemakaian sistem web.
- Success outcome: Pengguna masuk sistem dengan role dari penugasan; password tidak pernah disimpan sistem.
- Failure paths: EBP tak terjangkau → login gagal (fail closed) dan sesi berjalan berakhir ≤60 detik (langkah 9); tanpa penugasan/keanggotaan nonaktif → ditolak; role "perlu ditinjau" → ditolak sampai role diganti (FR-050); klaim tenant tak terdaftar → ditolak + audit; akun Driver/Helper → tidak dapat login web (FR-041).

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
  2. Ubah email: autentikasi ulang + MFA bila aktif → link konfirmasi ke email **baru** → email baru berlaku setelah dibuka; email lama diberi tahu. Bila email baru sudah dipakai akun lain: pesan netral "Email ini tidak dapat dipakai" dan tidak ada email konfirmasi (FR-048).
  3. Daftar/ubah MFA (mencabut sesi di semua tenant); lihat dan akhiri sesi sendiri (FR-027); lihat **log aktivitas akun** sendiri di halaman profil (FR-044).
  4. Perubahan nama/email didorong ke sistem sebagai pesan "perbarui profil"; perubahan password/MFA memicu "cabut semua sesi akun" (FR-051, SD-08).
  5. Super Admin tidak dapat mengubah email orang lain; koreksi = hapus + undang email benar.
  6. Semua diizinkan saat hanya baca (FR-010).
- Success outcome: Data akun terbarui; pencabutan sesi sesuai aturan.
- Failure paths: Password lama salah → ditolak; token konfirmasi email kedaluwarsa → email lama tetap.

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
  2. **Diizinkan:** login/logout, lihat data, reset/ganti password, ubah nama & email sendiri, daftar/ubah MFA, akhiri sesi sendiri, pindah tenant, kirim ulang link aktivasi pembeli, selesaikan pendaftaran dari undangan/aktivasi (termasuk aktivasi ulang) yang sudah terkirim sebelum habis, **batalkan undangan/aktivasi ulang tertunda (membebaskan slot)**, ajukan perpanjangan, **batalkan pesanan tertunda sendiri (status Dibatalkan, FR-016; UF-26)**, penonaktifan/pemulihan akun oleh Operator (UF-20, UF-27), master data Driver & Helper di DMS web.
  3. **Ditolak:** undangan baru, **kirim ulang undangan**, penugasan baru, ubah/cabut role, hapus/aktifkan kembali pengguna, angkat/cabut Super Admin, slot/sistem tambahan, semua transaksi bisnis di sistem web.
  4. **Dikecualikan:** aplikasi Driver/Helper DMS lewat endpoint khusus aplikasi: token web tidak dapat memanggil endpoint aplikasi dan sebaliknya; token aplikasi terikat satu tenant, dibatasi laju, diaudit, tanpa operasi pengguna/role/portal (FR-055).
  5. Perpanjangan dikonfirmasi → normal kembali ≤5 menit (UF-05).
  6. Pesanan slot/sistem tambahan yang diajukan **setelah perpanjangan dikonfirmasi tetapi sebelum periode baru dimulai** diterapkan ke periode baru (prorata terhadap periode baru), bukan periode lama yang akan berakhir (PRD v1.3, T-S5-03; UF-04 langkah 7). Pengajuan pada jendela ini bukan transaksi "setelah habis": tenant belum hanya baca.
- Success outcome: Tidak ada aksi tulis web di luar daftar izin yang berhasil (G-05).
- Failure paths: Pembaruan status tertunda >24 jam → sistem beralih hanya baca sendiri, aplikasi Driver tetap jalan. Status lisensi di sistem diperbarui lewat dorongan EBP **dan** tarik berkala ≤5 menit; basi ≥24 jam → hanya baca (FR-053).

### UF-20: Operator menonaktifkan akun karena insiden keamanan
- Actor: Operator EBP
- Trigger: Laporan akun dibobol.
- Steps:
  1. Operator memasukkan **email persis** (O-21 `POST /operator/accounts/lookup`; tanpa daftar/pencarian bebas; hasil memuat `lookupRef` buram) lalu menonaktifkan dengan **alasan wajib** (O-22 `POST /operator/accounts/{lookupRef}/deactivate`, autentikasi ulang) (FR-045, FR-010). Respons netral bila email tidak ditemukan; bila ditemukan hanya nama + email tersamarkan yang tampil. Boleh saat tenant hanya baca.
  2. Transaksi: **seluruh akun** (semua tenant) ditandai nonaktif, semua sesi portal dicabut, audit di log Operator **dan** log setiap tenant terkait.
  3. Async: pesan "nonaktifkan pengguna" dan "cabut semua sesi akun" ke semua sistem semua tenant (FR-051); pengguna tak dapat memakai portal maupun sistem ≤60 detik (NFR-021, SD-04).
  4. Bila akun itu Super Admin terakhir sebuah tenant: tenant **sementara tanpa Super Admin aktif** sampai akun dipulihkan lewat UF-27; guard "minimal 1" (FR-040) tidak berlaku untuk jalur ini. Portal menampilkan **banner** "tenant tanpa Super Admin" kepada pengguna tenant itu selama kondisi berlangsung.
- Success outcome: Akun tidak dapat dipakai; jejak audit lengkap. Status: akun **Dinonaktifkan Operator** (ST-06).
- Failure paths: Tanpa alasan → ditolak; email tak ditemukan → respons netral; bukan Operator → ditolak.

### UF-27: Pemulihan akun dan pemulihan MFA oleh Operator
- Actor: Operator EBP (pelaksana); Admin teknis EBP (untuk akun Operator); pemilik akun
- Trigger: Pemilik akun yang dinonaktifkan melapor aman, atau kehilangan perangkat MFA **dan** kode pemulihan (mis. Super Admin terakhir terkunci).
- Steps:
  1. **Verifikasi identitas pemilik dilakukan di luar aplikasi** (FR-045); Operator menegaskan `identityVerified` dan mencatat catatan verifikasi.
  2. Operator mencari email persis (O-21; hasil memuat `status` akun dan `requiresSecondApproval` = akun adalah Super Admin di ≥1 tenant) lalu memulai pemulihan (O-23 `POST /operator/accounts/{lookupRef}/recover`; pilihan "pulihkan akun" dan/atau "pulihkan MFA", ≥1; "pulihkan akun" hanya bila akun nonaktif). Boleh saat hanya baca.
  3. **Pengaman (PRD v1.3, FR-045)**: (a) password lama **langsung tidak berlaku** dan sesi dicabut; (b) tautan pemulihan **hanya dikirim ke email terdaftar** akun, tidak pernah ke alamat yang diketik Operator; (c) **masa tunggu ≥24 jam** sebelum tautan dikirim/dapat dipakai; (d) pemilik akun dan **semua Super Admin** tenant terkait diberi tahu lewat email dengan **tautan batalkan**; (e) bila akun berstatus Super Admin (`requiresSecondApproval`), pemulihan berstatus **menunggu persetujuan** sampai **Operator kedua yang berbeda** menyetujui (O-24 `POST /operator/accounts/recoveries/{recoveryId}/approve`); masa tunggu 24 jam baru dimulai setelah persetujuan. Audit Operator (kedua Operator) + audit tenant terkait.
  4. **Pembatalan**: pemilik atau Super Admin membuka tautan batalkan (P-16 `POST /public/account-recoveries/cancel`, tanpa sesi) → pemulihan dibatalkan, akun tetap nonaktif, Operator dan pemilik diberi tahu. Dapat dilakukan selama menunggu persetujuan, masa tunggu, atau sebelum kredensial disetel ulang.
  5. Setelah masa tunggu, tautan pengaturan password dikirim ke email terdaftar. Login berikutnya membuka **sesi terbatas** yang hanya mengizinkan **ganti password lalu pendaftaran ulang MFA** (FR-026, FR-045); bila "pulihkan MFA", TOTP + kode pemulihan lama dihapus saat tautan dipakai. Fitur lain terkunci sampai keduanya selesai.
  6. Tenant tanpa Super Admin aktif kembali memiliki Super Admin begitu akun pulih.
  7. Akun **Operator** dipulihkan oleh Admin teknis EBP di luar aplikasi (FR-014, FR-045). Pemilik yang tidak lagi menguasai email terdaftar tidak dapat dipulihkan lewat jalur ini.
- Success outcome: Pemilik akun dapat masuk kembali dengan password dan MFA baru.
- Failure paths: Email tak ditemukan → respons netral; `identityVerified` tidak true / catatan kosong → ditolak; Operator kedua sama dengan pemrakarsa → ditolak (403); pemulihan sudah disetujui/dibatalkan → 409; status berubah → 412 (muat ulang); sebelum persetujuan/masa tunggu selesai akun tetap tidak dapat login.

### UF-21: Sinkronisasi ke sistem (retry, dead-letter, resync)
- Actor: Pengirim Sinkronisasi; Sistem terintegrasi; Admin teknis EBP
- Trigger: Perubahan penugasan/role/pencabutan/penonaktifan/cabut semua sesi akun/perbarui profil/status lisensi.
- Steps:
  1. Perubahan ditulis dalam transaksi yang sama dengan perubahan sumbernya dengan nomor versi per (akun, tenant); jenis pesan: buat penugasan, ubah role, cabut penugasan, nonaktifkan pengguna, **cabut semua sesi akun**, **perbarui profil** (nama/email), status lisensi; muatan: id tenant, id akun, email, nama, kode role, versi (FR-051).
  2. Pengirim mengirim async, berurutan per (akun, tenant), idempoten; sistem menolak versi lebih lama dari yang diketahui (FR-052).
  3. Gagal → retry jeda bertahap hingga 24 jam; portal menampilkan status per sistem (Menunggu/Tertunda/Terkirim/Gagal).
  4. Setelah 24 jam → antrian gagal (dead-letter) + peringatan Admin teknis EBP.
  5. **Admin teknis EBP** menjalankan sinkronisasi penuh per tenant per sistem setelah sistem pulih (FR-046; SD-05, UF-30). Super Admin hanya melihat status sinkronisasi per sistem untuk tenantnya.
- Success outcome: Salinan di sistem konsisten dengan EBP.
- Failure paths: Sistem mati → EBP tetap berfungsi; penonaktifan tetap efektif lewat verifikasi login; urutan terbalik → versi lama diabaikan.

### UF-22: Perubahan katalog role
- Actor: Sistem terintegrasi; EBP; Super Admin
- Trigger: Sistem menambah/menghapus kode role.
- Steps:
  1. EBP memperoleh katalog (kode + nama) dari sistem; pilihan role di UI dan validasi API memakai katalog terbaru (FR-050, FR-030).
  2. Kode role "Super Admin" **wajib ada** di katalog setiap sistem web (PRD v1.2). Kode role lain dihapus → semua penugasan yang memakainya ditandai "perlu ditinjau"; **semua Super Admin** diberi tahu lewat **lencana di daftar pengguna dan email**; pengguna itu tidak dapat login ke sistem tersebut sampai role diganti (UF-10).
  3. Audit perubahan katalog (FR-042).
- Success outcome: Tidak ada penugasan dengan role tak dikenal yang bisa login.
- Failure paths: EBP mendeteksi perubahan katalog **paling lambat 24 jam**; cara (tarik berkala/dorong) = "Mekanisme ditetapkan ADR S5" (FR-046). Katalog tanpa kode role "Super Admin" tidak valid (wajib ada di setiap sistem web), sehingga penugasan otomatis Super Admin portal tidak dapat menjadi "perlu ditinjau".

### UF-23: Operator mengelola daftar harga
- Actor: Operator EBP
- Trigger: Perubahan harga.
- Steps:
  1. Ubah harga per sistem dan per slot per tahun (FR-013). Sistem baru yang diregistrasi (UF-25) didaftarkan ke daftar harga oleh Admin teknis EBP (FR-046).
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
  4. Daftar pengguna, pesanan, dan audit berpaginasi di server (25/halaman) dengan pencarian nama/email; tanpa ekspor di M1 (FR-047). Pemilik akun melihat log aktivitas akunnya sendiri di profil (FR-044, UF-17).
- Success outcome: Perubahan dapat ditelusuri.
- Failure paths: Operator membuka audit tenant atau Super Admin tenant lain → ditolak.

### UF-25: Registrasi sistem terintegrasi dan kredensial mesin
- Actor: Admin teknis EBP; Sistem terintegrasi
- Trigger: Onboarding sistem baru, rotasi, atau pencabutan kredensial.
- Steps:
  1. Admin teknis mendaftarkan sistem di EBP: URL login terdaftar, **nama & deskripsi Bahasa Indonesia dari pemilik sistem**, daftar tenant, kredensial mesin unik per sistem (FR-054, FR-046, NFR-015, NFR-020), tanpa mengubah kode portal; sistem didaftarkan ke daftar harga.
  2. Kredensial dapat dirotasi/dicabut tanpa downtime; panggilan dengan kredensial lama ditolak.
  3. Kontrak API berversi, kompatibel mundur dalam satu versi mayor (contract test).
  4. Sistem wajib menyediakan isolasi tenant (FR-062), tidak menyediakan pintu pengelolaan pengguna web (FR-041), menegakkan hanya baca (FR-053).
- Success outcome: Sistem baru bergabung hanya dengan registrasi.
- Failure paths: Klaim tenant yang tidak terdaftar untuk sistem → ditolak + audit.

### UF-26: Batalkan pesanan tertunda dan kedaluwarsa pesanan
- Actor: Super Admin (batal); Operator EBP (konfirmasi); Waktu
- Trigger: Super Admin membatalkan pesanan miliknya, atau kondisi kedaluwarsa tercapai.
- Steps:
  1. Pesanan **lisensi baru**: kedaluwarsa otomatis 14 hari setelah pengajuan bila tak dikonfirmasi (FR-002). Pembeli publik tidak punya sesi, jadi tidak ada pembatalan oleh pembeli; tidak ada halaman status pesanan publik (FR-015).
  2. Pesanan **slot/sistem/perpanjangan**: tidak ada batas 14 hari (FR-016). Kedaluwarsa bila (a) lisensi habis, atau (b) perpanjangan dikonfirmasi (§7.0). Konfirmasi Operator yang stempel waktunya ≥ 00:00:00 WIB hari hanya baca diperlakukan sebagai setelah habis → pesanan slot/sistem Kedaluwarsa, tidak diterapkan.
  3. Super Admin dapat **membatalkan** pesanan slot/sistem/perpanjangan miliknya yang masih tertunda (FR-016), termasuk saat hanya baca. Transaksi: pesanan→Dibatalkan, audit tenant; pesanan perpanjangan tertunda yang dibatalkan membuka kembali kemungkinan pengajuan perpanjangan baru (FR-007).
  4. Pesanan Dikonfirmasi/Ditolak/Kedaluwarsa tidak dapat dibatalkan; konfirmasi dan batal bersamaan → tepat satu menang (serial per pesanan).
  5. Pengembalian dana pembayaran manual dilakukan di luar aplikasi (FR-016).
- Success outcome: Tidak ada pesanan tertunda yang "menggantung" melewati masa lisensinya.
- Failure paths: Batal pesanan milik tenant lain → ditolak (FR-060); pesanan sudah final → ditolak. "Dibatalkan" adalah status resmi (PRD v1.2); pembatalan pesanan tertunda diizinkan saat hanya baca.

### UF-28: Kirim ulang undangan
- Actor: Super Admin
- Trigger: Undangan tertunda belum diterima (email tak sampai/spam).
- Steps:
  1. `[RO]` **Ditolak saat hanya baca** (FR-010).
  2. Hanya undangan **Tertunda**; transaksi: token + kode baru, token lama batal (status "Diganti"), **slot tetap 1** (tidak bertambah), masa 72 jam dihitung ulang dari waktu kirim ulang (FR-018, NFR-004).
  3. Email baru async; audit tenant "undangan kirim ulang".
  4. Kirim ulang **aktivasi ulang tertunda** (FR-043) mengikuti aturan yang sama (FR-018, PRD v1.2): token baru, slot tetap 1, 72 jam diulang, ditolak saat hanya baca. Undangan Kedaluwarsa/Dibatalkan/Diterima tidak dapat dikirim ulang; untuk yang kedaluwarsa gunakan undangan baru (UF-09).
  5. Undangan baru ke email berstatus aktivasi ulang tertunda ditolak dan diarahkan ke aktivasi ulang tersebut (FR-018, UF-12).
- Success outcome: Satu-satunya link berlaku adalah yang terbaru; slot tidak bertambah.
- Failure paths: Kirim ulang bersamaan dengan terima/batal → tepat satu menang; link lama → pesan seragam (FR-033).

### UF-29: Siklus penugasan otomatis Super Admin
- Actor: Sistem (EBP); Super Admin
- Trigger: Aktivasi tenant, pengangkatan Super Admin, penambahan sistem berlisensi, pencabutan status Super Admin, penghapusan Super Admin.
- Steps:
  1. **Dibuat**: untuk semua Super Admin pada setiap sistem berlisensi dengan role "Super Admin" katalog sistem itu — saat aktivasi tenant (UF-02), pengangkatan (UF-13), dan saat sistem baru dilisensikan (UF-04) (FR-019, FR-021). Dikirim ke sistem lewat UF-21.
  2. **Tidak dapat diubah/dicabut satu per satu** (UI dan API menolak FR-037/FR-038 atas penugasan otomatis).
  3. **Dicabut seluruhnya** saat status Super Admin dicabut. Dialog pencabutan wajib meminta Super Admin memilih penugasan baru untuk pengguna itu (dialog **boleh dikosongkan**; pengguna tetap bisa login portal tanpa ikon, FR-038); keduanya dalam satu transaksi, versi naik, sinkronisasi async, efektif ≤60 detik (NFR-021).
  4. Dihapusnya Super Admin (UF-11) ikut menonaktifkan penugasan otomatis.
  5. Pengangkatan mengakhiri sesi pengguna terangkat agar login ulang dan mendaftar MFA (FR-019).
- Success outcome: Super Admin portal selalu memegang role Super Admin di semua sistem berlisensi, dan hanya selama berstatus Super Admin.
- Failure paths: pencabutan saat hanya baca → ditolak. Kode role "Super Admin" wajib ada di katalog setiap sistem web.

### UF-30: Operasi Admin teknis EBP
- Actor: Admin teknis EBP
- Trigger: Peringatan antrian gagal, onboarding/rotasi sistem, pemulihan akun Operator.
- Steps:
  1. Menangani antrian gagal dan menjalankan **sinkronisasi penuh** per tenant per sistem (UF-21).
  2. Registrasi sistem, rotasi/pencabutan kredensial mesin, pendaftaran ke daftar harga (UF-25).
  3. Memulihkan akun Operator di luar aplikasi (FR-045, UF-27).
  4. Semua tindakan tercatat di audit (panggilan API integrasi, perubahan akun Operator; FR-042).
  5. Batas peran: **tanpa** akses data bisnis tenant (pengguna, penugasan, audit tenant) (FR-046, §5, FR-060).
- Success outcome: Integrasi berjalan tanpa Admin teknis perlu melihat data tenant.
- Failure paths: Mengakses data tenant → ditolak.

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
| UC-04 | Aktivasi akun Super Admin pembeli (akun baru/lama) dan kirim ulang link publik | Pembeli | FR-004, FR-017, FR-026 | UF-03, SD-01 |
| UC-05 | Ajukan slot tambahan | Super Admin | FR-005, FR-008 | UF-04, AD-02 |
| UC-06 | Ajukan sistem tambahan | Super Admin | FR-006, FR-008 | UF-04, AD-02 |
| UC-07 | Ajukan perpanjangan | Super Admin | FR-007 | UF-05, AD-02 |
| UC-08 | Konfirmasi pesanan tambahan / perpanjangan | Operator EBP | FR-003, FR-005, FR-006, FR-007, FR-010 | UF-04, UF-05, SD-07 |
| UC-09 | Undang pengguna | Super Admin | FR-030, FR-031, FR-032 | UF-06, AD-03 |
| UC-10 | Terima undangan (akun baru / akun lama) | Pemilik email | FR-033, FR-061 | UF-07, UF-08, AD-04, SD-02 |
| UC-11 | Batalkan undangan / aktivasi ulang tertunda (boleh saat hanya baca) | Super Admin | FR-034, FR-010 | UF-09, ST-02, ST-03 |
| UC-12 | Kedaluwarsakan undangan | Waktu | FR-035 | UF-09, ST-02 |
| UC-13 | Tambah penugasan | Super Admin | FR-036 | UF-10 |
| UC-14 | Ubah role | Super Admin | FR-037 | UF-10, SD-04 |
| UC-15 | Cabut penugasan | Super Admin | FR-038 | UF-10, SD-04 |
| UC-16 | Hapus pengguna dari tenant | Super Admin | FR-039 | UF-11, AD-05, SD-04 |
| UC-17 | Aktifkan kembali pengguna (pilih penugasan saat kirim) | Super Admin, pemilik akun | FR-043, FR-018 | UF-12, AD-05, ST-03 |
| UC-18 | Angkat / cabut Super Admin | Super Admin | FR-040 | UF-13, AD-06 |
| UC-19 | Login portal dengan MFA | Semua pengguna | FR-020, FR-026, FR-027 | UF-14, AD-07 |
| UC-20 | Pilih / pindah tenant | Pengguna web | FR-028 | UF-14, AD-07 |
| UC-21 | Lihat ikon sistem dan buka sistem | Pengguna web, Super Admin | FR-021, FR-022 | UF-14, UF-15 |
| UC-22 | Login ke sistem terintegrasi | Pengguna web, Sistem | FR-023, FR-041 | UF-15, SD-03 |
| UC-23 | Reset password | Pemilik akun | FR-024 | UF-16, SD-08 |
| UC-24 | Kelola akun sendiri | Pemilik akun | FR-025, FR-026, FR-027 | UF-17 |
| UC-25 | Lihat peringatan masa berlaku dan terima pengingat | Pengguna, Super Admin, Penjadwal | FR-012 | UF-18, ST-04 |
| UC-26 | Penegakan hanya baca | Portal, Sistem | FR-010, FR-053, FR-055 | UF-19, AD-08, SD-06, ST-04 |
| UC-27 | Nonaktifkan akun karena insiden | Operator EBP | FR-010, FR-042, FR-045 | UF-20, ST-06, SD-04 |
| UC-28 | Sinkronisasi penugasan ke sistem | Pengirim Sinkronisasi, Sistem | FR-051, FR-052 | UF-21, AD-09, ST-05, SD-05 |
| UC-29 | Kelola katalog role | Sistem, Super Admin | FR-050 | UF-22 |
| UC-30 | Kelola daftar harga | Operator EBP | FR-013 | UF-23 |
| UC-31 | Lihat ringkasan lisensi | Super Admin, Operator | FR-011 | UF-24 |
| UC-32 | Lihat log audit | Super Admin, Operator, pemilik akun | FR-042 | UF-24 |
| UC-33 | Registrasi sistem dan kredensial mesin | Admin teknis EBP, Sistem | FR-054, FR-046 | UF-25 |
| UC-34 | Kelola master data Driver/Helper dan aplikasi Driver | Super Admin, Driver/Helper | FR-041, FR-053, FR-055 | UF-19, SD-06 |
| UC-35 | Kedaluwarsakan pesanan | Waktu | FR-002, FR-016, PRD §7.0 | UF-01, UF-26, ST-01 |
| UC-36 | Batalkan pesanan tambahan/perpanjangan tertunda | Super Admin | FR-016, FR-007 | UF-26, ST-01 |
| UC-37 | Pulihkan akun dan pemulihan MFA | Operator EBP, Admin teknis EBP (akun Operator), pemilik akun | FR-045, FR-026 | UF-27, ST-06, AD-10, SD-09 |
| UC-38 | Kirim ulang undangan | Super Admin | FR-018, FR-010 | UF-28, ST-02, AD-03 |
| UC-39 | Kelola penugasan otomatis Super Admin | Sistem EBP, Super Admin | FR-019, FR-021, FR-040 | UF-29, AD-06 |
| UC-40 | Tangani antrian gagal dan sinkronisasi penuh | Admin teknis EBP | FR-046, FR-052 | UF-30, UF-21, AD-09, SD-05 |
| UC-41 | Lihat log aktivitas akun sendiri | Pemilik akun | FR-044 | UF-17 |
| UC-42 | Telusuri daftar pengguna/pesanan/audit (paginasi, cari) | Super Admin, Operator | FR-047 | UF-24 |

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
  a1 -->|tidak| r1["Kirim ulang publik tanpa sesi, respons seragam, link lama batal"] --> a1
  a1 -->|ya| a0{"Email pembeli sudah punya akun EBP? ditentukan server"}
  a0 -->|tidak| a2["Atur password dan daftar MFA"]
  a0 -->|ya| a4["Login password plus MFA bila aktif, daftar MFA bila belum"] --> a3
  a2 --> a3["Super Admin aktif, ikon tampil"] --> stop4((Selesai))
```

#### AD-02: Pesanan tambahan (slot/sistem) dan perpanjangan
```mermaid
flowchart TD
  start((Mulai)) --> j1{"Jenis pengajuan"}
  j1 -->|"batalkan pesanan tertunda milik sendiri"| bt1{"Pesanan masih Menunggu pembayaran?"}
  bt1 -->|tidak| e4["Ditolak"] --> stop1
  bt1 -->|ya| bt2["Pesanan Dibatalkan, audit, pengembalian dana manual di luar aplikasi"] --> stop1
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
  k1 -->|"slot atau sistem, stempel konfirmasi sama atau setelah awal hari hanya baca, atau sudah diperpanjang"| x2["Kedaluwarsa, ajukan ulang dengan harga baru"] --> stop1
  k1 -->|"slot atau sistem, lisensi berjalan"| k2{"Perpanjangan sudah dikonfirmasi dan periode baru belum mulai?"}
  k2 -->|tidak| a1["Transaksi: slot bertambah atau sistem masuk, berakhir bersama lisensi"]
  k2 -->|"ya, diajukan setelah konfirmasi perpanjangan"| a3["Transaksi: diterapkan ke periode baru, berakhir akhir periode baru, prorata terhadap periode baru"]
  a3 --> y1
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
  m1 -->|"aktivasi ulang tertunda"| d4["Ditolak, arahkan ke aktivasi ulang tersebut FR-018"] --> stop
```

Alur kirim ulang undangan (FR-018):
```mermaid
flowchart TD
  start((Mulai)) --> r1{"Tenant hanya baca?"}
  r1 -->|ya| e1["Ditolak, kirim ulang tidak diizinkan saat hanya baca"] --> stop((Selesai))
  r1 -->|tidak| s1{"Undangan masih Tertunda?"}
  s1 -->|tidak| e2["Ditolak, gunakan undangan baru"] --> stop
  s1 -->|ya| t1["Transaksi: token dan kode baru, token lama Diganti, slot tetap 1, 72 jam dihitung ulang"]
  t1 --> t2["Audit + email async"] --> stop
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
  u1 -->|ya| u2["Transaksi: tandai Super Admin, penugasan otomatis semua sistem, slot tidak berubah, sesi target diakhiri"]
  u2 --> u3["Beritahu Super Admin lain, target login ulang dan wajib daftar MFA sebelum fitur apa pun"] --> stop
  j1 -->|"cabut atau hapus Super Admin"| g1["Bagian kritis serial per tenant"]
  g1 --> g2{"Jumlah Super Admin portal aktif setelah operasi paling sedikit 1?"}
  g2 -->|tidak| e3["Ditolak, minimal 1 Super Admin"] --> stop
  g2 -->|ya| g3{"Aksi cabut status?"}
  g3 -->|ya| g4["Dialog pilih penugasan baru, penugasan otomatis dicabut seluruhnya"] --> g5["Audit, sinkronisasi async"] --> stop
  g3 -->|"tidak, hapus"| g5
```
Penugasan otomatis (FR-019): dibuat untuk semua Super Admin saat sistem baru dilisensikan atau saat diangkat; tidak dapat diubah/dicabut satu per satu (lihat UF-29).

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
  w1 -->|"baca, login, akun sendiri, MFA, sesi, pindah tenant, ajukan perpanjangan, batalkan pesanan atau undangan atau aktivasi ulang tertunda, master data Driver/Helper, selesaikan undangan atau aktivasi yang sudah terkirim, penonaktifan dan pemulihan akun oleh Operator"| ok2["Diizinkan"] --> stop
  w1 -->|"undang, kirim ulang undangan, penugasan, role, hapus, aktifkan kembali, Super Admin, slot atau sistem tambahan, transaksi bisnis"| no1["Ditolak, pesan lisensi habis, data lama tetap terlihat"] --> stop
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
  t1 -->|ya| dl1["Antrian gagal dan peringatan Admin teknis EBP"]
  dl1 --> rs1["Admin teknis EBP menjalankan sinkronisasi penuh per tenant per sistem setelah sistem pulih"] --> d1
```

#### AD-10: Penonaktifan dan pemulihan akun oleh Operator (insiden, MFA, Super Admin terakhir)
```mermaid
flowchart TD
  start((Mulai)) --> j1{"Aksi Operator"}
  j1 -->|nonaktifkan| n1["Masukkan email persis dan alasan wajib"]
  n1 --> n2{"Alasan terisi dan email ditemukan?"}
  n2 -->|"alasan kosong"| e1["Ditolak"] --> stop((Selesai))
  n2 -->|"email tidak ditemukan"| e2["Respons netral tanpa detail"] --> stop
  n2 -->|ya| n3["Tampil hanya nama dan email tersamarkan, Operator konfirmasi"]
  n3 --> n4["Transaksi: seluruh akun semua tenant Dinonaktifkan, semua sesi dicabut, audit Operator dan setiap tenant"]
  n4 --> n5["Async: nonaktifkan pengguna dan cabut semua sesi akun ke semua sistem, efektif dalam 60 detik"]
  n5 --> n6{"Akun Super Admin terakhir sebuah tenant?"}
  n6 -->|ya| n7["Tenant sementara tanpa Super Admin aktif"] --> stop
  n6 -->|tidak| stop
  j1 -->|"pulihkan akun atau MFA"| p0["Verifikasi identitas pemilik di luar aplikasi"]
  p0 --> p1["O-23 recover: email persis, identityVerified, catatan, pilihan akun dan atau MFA"]
  p1 --> p2["Password lama langsung tidak berlaku, sesi dicabut, email pemberitahuan dengan tautan batalkan ke pemilik dan semua Super Admin tenant terkait"]
  p2 --> p5{"Akun Super Admin? requiresSecondApproval"}
  p5 -->|ya| p6["Status Menunggu persetujuan"]
  p6 --> p7{"Operator kedua berbeda menyetujui? O-24"}
  p7 -->|"sama atau tidak menyetujui"| e3["Ditolak 403 atau tetap menunggu"] --> stop
  p7 -->|ya| p8
  p5 -->|tidak| p8["Masa tunggu paling sedikit 24 jam dimulai"]
  p8 --> c1{"Tautan batalkan dibuka P-16?"}
  c1 -->|ya| c2["Pemulihan Dibatalkan, akun tetap nonaktif, Operator dan pemilik diberi tahu"] --> stop
  c1 -->|"tidak, masa tunggu selesai"| p9["Tautan setel password dikirim hanya ke email terdaftar"]
  p9 --> p3["Login membuka sesi terbatas: ganti password lalu daftar ulang MFA"]
  p3 --> p4["Akun aktif, tenant kembali punya Super Admin bila akun itu Super Admin"] --> stop
  j1 -->|"akun Operator perlu pulih"| a1["Admin teknis EBP memulihkan di luar aplikasi"] --> stop
```

### 5.2 State Diagrams

#### ST-01: Pesanan (Order)
Berlaku untuk pesanan lisensi baru, slot, sistem, dan perpanjangan. Aturan 14 hari hanya untuk pesanan lisensi baru (FR-002, FR-016); pesanan slot/sistem/perpanjangan kedaluwarsa menurut §7.0. Status "Dibatalkan" (FR-016) resmi sejak PRD v1.2; berlaku untuk pesanan tambahan/perpanjangan milik tenant, juga saat hanya baca.
```mermaid
stateDiagram-v2
  state "Menunggu pembayaran" as MP
  state "Dikonfirmasi" as DK
  state "Ditolak" as DT
  state "Kedaluwarsa" as KD
  state "Dibatalkan" as BT
  [*] --> MP: pengajuan
  MP --> DK: Operator konfirmasi, ref unik, sekali saja
  MP --> DT: Operator tolak
  MP --> KD: pesanan lisensi baru, 14 hari tanpa konfirmasi
  MP --> KD: pesanan tambahan atau perpanjangan, lisensi habis atau perpanjangan dikonfirmasi
  MP --> BT: Super Admin batalkan, hanya slot sistem perpanjangan
  DK --> [*]
  DT --> [*]
  KD --> [*]
  BT --> [*]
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
  TD --> TD: kirim ulang, token baru, slot tetap 1, 72 jam dihitung ulang
  TD --> GT: token lama diganti saat kirim ulang
  DR --> [*]
  DB --> [*]
  KD --> [*]
  GT --> [*]
```
Kirim ulang (FR-018) membuat token+kode baru dan membatalkan token lama; slot tetap 1. Saat tenant hanya baca: Tertunda→Dibatalkan **diizinkan**, kirim ulang **ditolak** (FR-010).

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
  AU --> DH: 72 jam lewat atau Super Admin batalkan, slot kembali
```
Catatan: penonaktifan akun oleh Operator (FR-045) berlaku pada **akun** (semua tenant), bukan keanggotaan; lihat ST-06. Aktivasi ulang tertunda dapat dibatalkan Super Admin saat hanya baca (FR-010).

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

#### ST-06: Status akun (penonaktifan dan pemulihan oleh Operator)
```mermaid
stateDiagram-v2
  state "Aktif" as AK
  state "Dinonaktifkan Operator" as NA
  state "Menunggu persetujuan (recovery_pending)" as MP
  state "Masa tunggu 24 jam (recovery_cooling)" as MT
  state "Menunggu setel ulang kredensial" as WR
  state "Pemulihan dibatalkan" as DB
  [*] --> AK: akun dibuat lewat undangan atau aktivasi
  AK --> NA: O-22 Operator nonaktifkan, email persis + alasan, semua tenant
  NA --> MP: O-23 pulihkan, akun Super Admin, password lama tidak berlaku
  NA --> MT: O-23 pulihkan, bukan Super Admin
  MP --> MT: O-24 Operator kedua berbeda menyetujui
  MT --> WR: 24 jam lewat, tautan dikirim hanya ke email terdaftar
  WR --> AK: pemilik ganti password dan daftar ulang MFA di sesi terbatas
  MP --> DB: P-16 tautan batalkan
  MT --> DB: P-16 tautan batalkan
  WR --> DB: P-16 tautan batalkan sebelum kredensial disetel
  DB --> NA: akun tetap nonaktif
```
Pemulihan **MFA saja** pada akun aktif memakai jalur yang sama tanpa status nonaktif; tautan dan masa tunggu identik. Status API: `active`, `disabled`, `recovery_pending`, `recovery_cooling` (O-21).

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
  TD --> DL: 24 jam tetap gagal, peringatan Admin teknis EBP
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
  PB->>BE: buka link aktivasi (token), tampilan awal sama untuk email baru dan lama
  BE->>DB: verifikasi hash, belum dipakai, sekarang kurang dari terbit + 72 jam
  alt token tidak valid
    BE-->>PB: pesan seragam + tombol kirim ulang publik (tanpa sesi, respons seragam)
    PB->>BE: kirim ulang(email)
    BE-)ML: link baru bila cocok, link lama batal (respons tetap seragam)
  else valid, email pembeli belum punya akun
    PB->>BE: password baru + daftar TOTP
    BE->>DB: simpan hash password, MFA, hanguskan token, audit
    BE-->>PB: masuk portal sebagai Super Admin
  else valid, email pembeli sudah punya akun EBP
    PB->>BE: login password + MFA bila aktif (email sesi = email pembeli)
    BE->>DB: hanguskan token, daftar MFA bila belum, audit
    BE-->>PB: masuk portal, tenant baru muncul di pemilih tenant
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
Arah S5: kredensial diketik di halaman login **yang dihosting EBP** setelah pengalihan dari sistem, dan selalu dimasukkan ulang (plus MFA bila wajib), tanpa memakai ulang sesi portal. Bentuk teknis hasil verifikasi: Mekanisme ditetapkan ADR S5.
```mermaid
sequenceDiagram
  actor U as Pengguna
  participant P as Portal
  participant S as Sistem DMS
  participant V as Antarmuka Verifikasi EBP
  participant DB as Penyimpanan data
  U->>P: klik ikon DMS
  P-->>U: arahkan ke URL login DMS terdaftar saja
  U->>S: buka halaman login DMS
  S-->>U: alihkan ke halaman login EBP (sistemId terdaftar)
  U->>V: email + password diketik di halaman EBP, sesi portal tidak dipakai ulang
  V->>V: kredensial mesin sistem sah dan batas laju bersama portal
  alt EBP tidak terjangkau atau timeout
    S-->>U: login gagal (fail closed), tidak ada sesi
  else EBP merespons
    V->>DB: cek password
    alt password salah atau akun tak dikenal
      V-->>U: gagal seragam, audit, tanpa daftar tenant
    else benar
      opt akun wajib MFA (FR-023d, tidak dapat dilewati)
        alt MFA belum didaftarkan
          V-->>U: arahkan ke pendaftaran MFA di EBP
          U->>V: daftar TOTP + simpan kode pemulihan
          V-->>U: kembali ke halaman login EBP sistem ini, verifikasi dilanjutkan tanpa pakai ulang sesi
        end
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
      S-->>U: sesi terikat (akun, tenant, sistem), idle ≤30 menit, absolut ≤12 jam
    end
  end
  loop sesi web berjalan, paling lama setiap 45 detik
    S->>V: POST /integration/v1/sessions/check (akun, tenant, sistem)
    alt EBP merespons valid
      V-->>S: valid, sesi boleh diperpanjang (idle)
    else tidak valid
      V-->>S: valid=false
      S-->>U: sesi diakhiri
    else EBP tak terjangkau atau pemeriksaan gagal
      S-->>U: sesi web berakhir dalam 60 detik (fail closed), sampai EBP pulih
    end
  end
  Note over S: Aplikasi Driver/Helper (endpoint aplikasi) tidak ikut berakhir
```

### SD-04: Propagasi pencabutan ≤ 60 detik (hapus pengguna)
Berlaku juga untuk cabut penugasan, ubah role, cabut Super Admin, dan penonaktifan akun oleh Operator (pesan "nonaktifkan pengguna" + "cabut semua sesi akun", semua tenant). Target ≤60 detik **wajib** (NFR-021): token akses sistem ≤15 menit **dan** pemberitahuan/cek status ke EBP yang menjamin ≤60 detik; mekanisme ditetapkan ADR S5.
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
    DMS->>BE: POST /integration/v1/sessions/check (akun, tenant, sistem) paling lama setiap 45 detik
    alt EBP merespons
      BE-->>DMS: valid=false
      DMS-->>B: ditolak, sesi diakhiri
    else EBP tak terjangkau
      DMS-->>B: sesi web diakhiri dalam 60 detik (fail closed, PRD v1.3)
    end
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
  actor OT as Admin teknis EBP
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
  EBP-)DMS: dorong status lisensi (tanggal habis) saat aktivasi atau perpanjangan
  loop berkala paling lama setiap 5 menit
    DMS->>EBP: tarik status lisensi tenant
    EBP-->>DMS: tanggal habis terkini
  end
  DMS->>DMS: simpan tanggalHabis dan waktuPembaruanTerakhir
  U->>DMS: simpan data (token web)
  DMS->>DMS: sekarang WIB lewat 23:59:59 tanggalHabis?
  alt ya, hanya baca meski pemberitahuan EBP tidak pernah tiba
    DMS-->>U: ditolak, lisensi habis, data lama tetap terlihat
  else belum
    DMS->>DMS: waktuPembaruanTerakhir 24 jam atau lebih lalu (status basi)?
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
  DMS->>DMS: kembali normal, paling lambat 5 menit sejak konfirmasi (dorongan atau tarik berkala, mana lebih dulu)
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
  Note over DMS: normal kembali paling lambat 5 menit lewat dorongan atau tarik berkala (FR-010, FR-053)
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
    BE-)SY: enqueue pesan "cabut semua sesi akun" ke semua sistem semua tenant (FR-051)
    SY-)SYS: cabut semua sesi akun
  end
```

### SD-09: Pemulihan akun yang diperkeras (Operator kedua, masa tunggu, tautan batalkan)
```mermaid
sequenceDiagram
  actor O1 as Operator pemrakarsa
  actor O2 as Operator kedua
  actor PM as Pemilik akun
  actor SA as Super Admin tenant terkait
  participant BE as Backend EBP
  participant DB as Penyimpanan data
  participant ML as Email SMTP
  participant SY as Pengirim Sinkronisasi
  O1->>BE: POST /operator/accounts/lookup (email persis)
  BE-->>O1: lookupRef, status disabled, requiresSecondApproval
  O1->>BE: POST /operator/accounts/lookupRef/recover (identityVerified, catatan, pilihan)
  BE->>DB: BEGIN, password lama tidak berlaku, sesi dicabut, buat pemulihan, audit Operator + tenant terkait, COMMIT
  BE-)SY: cabut semua sesi akun ke semua sistem
  BE-)ML: pemberitahuan + tautan batalkan ke email terdaftar pemilik
  BE-)ML: pemberitahuan + tautan batalkan ke semua Super Admin tenant terkait
  alt akun Super Admin
    BE-->>O1: 202 recovery_pending (menunggu persetujuan)
    O2->>BE: POST /operator/accounts/recoveries/recoveryId/approve (autentikasi ulang)
    alt Operator sama dengan pemrakarsa
      BE-->>O2: 403 ditolak
    else berbeda
      BE->>DB: masa tunggu 24 jam dimulai, audit kedua Operator
      BE-->>O2: 200 recovery_cooling, coolingEndsAt
    end
  else bukan Super Admin
    BE-->>O1: 202 recovery_cooling, coolingEndsAt
  end
  alt tautan batalkan dibuka sebelum selesai
    PM->>BE: POST /public/account-recoveries/cancel (token)
    BE->>DB: pemulihan dibatalkan, akun tetap disabled, audit
    BE-)ML: Operator dan pemilik diberi tahu
  else masa tunggu selesai
    BE-)ML: tautan setel password hanya ke email terdaftar
    PM->>BE: buka tautan, login sesi terbatas
    PM->>BE: ganti password lalu daftar ulang MFA
    BE->>DB: akun aktif, audit akun + tenant
  end
```

## 7. Traceability
Setiap FR PRD-0001 v1.1 (57 requirement: FR-001–019, FR-020–028, FR-030–043, FR-044–049, FR-050–055, FR-060–062; PRD tidak memuat FR-029, FR-056–059) dan NFR kunci. Tidak ada FR yang tidak terpetakan.

| Requirement | User flow | Use case | Diagram |
|---|---|---|---|
| FR-001 | UF-01 | UC-01 | AD-01 |
| FR-002 | UF-01, UF-26 | UC-01, UC-35 | AD-01, ST-01 |
| FR-003 | UF-02 | UC-02, UC-03, UC-08 | AD-01, ST-01, SD-01 |
| FR-004 | UF-02, UF-03 | UC-02, UC-04 | AD-01, SD-01 |
| FR-005 | UF-04 | UC-05, UC-08 | AD-02, ST-01 |
| FR-006 | UF-04 | UC-06, UC-08 | AD-02, ST-01 |
| FR-007 | UF-05, UF-26 | UC-07, UC-08, UC-36 | AD-02, SD-07, ST-01, ST-04 |
| FR-008 | UF-04 | UC-05, UC-06 | AD-02 |
| FR-009 | CR-01, UF-04, UF-05 | UC-05..UC-07 (tidak ada UC hapus) | ST-04 |
| FR-010 | UF-19, UF-20, UF-27, UF-09, UF-28, UF-26 | UC-26, UC-27, UC-37, UC-11, UC-38, UC-08 | AD-08, ST-04, SD-06 |
| FR-011 | UF-24 | UC-31 | — (layar baca; data dari ST-01..04, slot terpakai termasuk aktivasi ulang tertunda) |
| FR-012 | UF-18 | UC-25 | ST-04 |
| FR-013 | UF-23, UF-01 | UC-30 | AD-02 |
| FR-014 | UF-02, UF-25, UF-27 | UC-02, UC-33, UC-37 | SD-01, AD-10 |
| FR-015 | UF-01 | UC-01 | AD-01 |
| FR-016 | UF-26, UF-04, UF-05 | UC-35, UC-36 | AD-02, ST-01, SD-07 |
| FR-017 | UF-03 | UC-04 | AD-01, SD-01 |
| FR-018 | UF-28, UF-12, UF-06 | UC-38, UC-17, UC-09 | AD-03, AD-05, ST-02, ST-03 |
| FR-019 | UF-29, UF-13, UF-02, UF-04 | UC-39, UC-18 | AD-06, SD-01 |
| FR-020 | UF-14 | UC-19 | AD-07 |
| FR-021 | UF-14, UF-02 | UC-21 | AD-07, SD-01 |
| FR-022 | UF-15 | UC-21 | SD-03 |
| FR-023 | UF-15 | UC-22 | SD-03 (a-d, termasuk MFA) |
| FR-024 | UF-16 | UC-23 | SD-08 |
| FR-025 | UF-17 | UC-24 | SD-08 (pesan "perbarui profil"/"cabut sesi"; token pada CR-07) |
| FR-026 | UF-03, UF-14, UF-13, UF-27 | UC-04, UC-19, UC-37 | AD-07, AD-10, SD-01, SD-03 |
| FR-027 | UF-14, UF-17 | UC-19, UC-24 | AD-07 |
| FR-028 | UF-14 | UC-20 | AD-07 |
| FR-030 | UF-06 | UC-09 | AD-03 |
| FR-031 | UF-06 | UC-09 | AD-03 |
| FR-032 | UF-06 | UC-09 | AD-03, ST-02 |
| FR-033 | UF-07, UF-08 | UC-10 | AD-04, SD-02 |
| FR-034 | UF-09 | UC-11 | ST-02, ST-03 |
| FR-035 | UF-09 | UC-12 | ST-02 |
| FR-036 | UF-10 | UC-13 | SD-04 |
| FR-037 | UF-10 | UC-14 | SD-04 |
| FR-038 | UF-10 | UC-15 | SD-04 |
| FR-039 | UF-11 | UC-16 | AD-05, ST-03, SD-04 |
| FR-040 | UF-13, UF-29, UF-20 | UC-18, UC-39 | AD-06, AD-10 |
| FR-041 | UF-15, UF-19, UF-25, CR-03 | UC-22, UC-34 | SD-06 |
| FR-042 | UF-24, CR-04 | UC-27, UC-32 | Semua SD (langkah audit) |
| FR-043 | UF-12 | UC-17 | AD-05, ST-03 |
| FR-044 | UF-17 | UC-41 | — (layar baca; sumber: log akun FR-042) |
| FR-045 | UF-20, UF-27, UF-30 | UC-27, UC-37 | AD-10, ST-06, SD-04, SD-09 |
| FR-046 | UF-30, UF-21, UF-22, UF-25 | UC-40, UC-33, UC-29 | AD-09, SD-05, ST-05 |
| FR-047 | UF-24, UF-14 | UC-42, UC-20 | AD-07 |
| FR-048 | UF-17, UF-07 | UC-24, UC-10 | SD-02 |
| FR-049 | UF-14 | UC-19, UC-21 | AD-07 |
| FR-050 | UF-22 | UC-29 | — (lihat UF-22; efek login pada SD-03) |
| FR-051 | UF-21 | UC-28 | SD-01, SD-02, SD-04, SD-05, SD-08, ST-05 |
| FR-052 | UF-21, UF-30 | UC-28, UC-40 | AD-09, SD-05, ST-05 |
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
| NFR-021 | UF-10, UF-11, UF-13, UF-16, UF-17, UF-20 | UC-14, UC-15, UC-16, UC-18, UC-23, UC-27 | SD-04, SD-08, AD-10 |
| NFR-022 | UF-01 | UC-01 | AD-01 |

Ringkasan: FR terpetakan 57 dari 57 (46 pada v0.1 + FR-015..019 + FR-044..049); FR tidak terpetakan: tidak ada. NFR lain (001, 002, 006–012, 014–020) tidak diturunkan menjadi alur pada S3; diteruskan ke S5/S7 (arsitektur, threat model). NFR-014 (WIB) tercakup oleh CR-05.

## 8. Temuan untuk product-analyst
Status per v0.2 terhadap PRD v1.1. Tidak ada perilaku PRD yang diubah oleh dokumen ini. "Selesai" = diputuskan PRD v1.1 dan sudah tercermin di dokumen ini; "Terbuka" = masih perlu keputusan product-analyst.

| ID | Requirement | Temuan (v0.1) | Status | Keterangan / tempat tercermin |
|---|---|---|---|---|
| T-01 | FR-004, FR-002, FR-033 | Aktivasi pembeli untuk email yang sudah punya akun EBP | **Selesai — FR-017** | Login (+MFA) bagi akun lama, tampilan awal sama; UF-03, SD-01, AD-01 |
| T-02 | FR-004, FR-010 | Kirim ulang link aktivasi tanpa sesi | **Selesai — FR-017, FR-010** | Tombol kirim ulang publik, respons seragam; UF-03, SD-01 |
| T-03 | FR-023, FR-026 | MFA pada verifikasi login sistem | **Selesai — FR-023(d)** | MFA diterapkan EBP; UF-15, SD-03 |
| T-04 | FR-010, FR-040, §5.1 | Penonaktifan akun Operator: identifikasi, cakupan, pemulihan, Super Admin terakhir | **Selesai — FR-045** | Email persis, seluruh akun, pemulihan + MFA, tenant sementara tanpa Super Admin; UF-20, UF-27, AD-10, ST-06 |
| T-05 | FR-043 | Pilih penugasan saat aktivasi ulang; undangan ke email aktivasi ulang tertunda | **Selesai — FR-018** | Pilih saat kirim, dibuat saat diterima, undangan baru ditolak; UF-12, UF-28, AD-03 |
| T-06 | FR-010, FR-030, FR-034, FR-035, FR-042 | Batal/kirim ulang undangan dan terima aktivasi ulang saat hanya baca; definisi kirim ulang | **Selesai — FR-010, FR-018** | Batal dan terima yang sudah terkirim diizinkan, kirim ulang ditolak; kirim ulang = token baru, slot tetap 1, 72 jam diulang; UF-09, UF-28, ST-02, AD-08 |
| T-07 | FR-002, §7.0 | Batas 14 hari hanya untuk pesanan apa; konfirmasi tepat saat batas habis | **Selesai — FR-016** | 14 hari hanya lisensi baru; konfirmasi ≥ awal hari hanya baca = setelah habis; UF-26, ST-01 |
| T-08 | FR-021, FR-040, FR-050 | Siklus penugasan otomatis Super Admin | **Selesai — FR-019** (sebagian; sisa lihat T-18) | Dibuat untuk semua Super Admin, tak dapat dicabut satuan, dicabut seluruhnya saat status dicabut; UF-29. Sisa: kode role "Super Admin" dihapus dari katalog, dan apakah dialog boleh tanpa pilihan |
| T-09 | FR-010, FR-052, FR-053 | Jaminan 5 menit dan batas basi 24 jam | **Selesai — FR-053, FR-010** | Dorong + tarik ≤5 menit; basi ≥24 jam; SD-06, SD-07, UF-05 |
| T-10 | FR-024, FR-025, FR-051, NFR-021 | Pesan "cabut sesi akun" dan "perbarui profil" | **Selesai — FR-051** | UF-17, UF-21, SD-08 |
| T-11 | FR-050 | Cara/waktu deteksi perubahan katalog role | **Selesai — FR-046** | Paling lambat 24 jam; mekanisme ADR S5; UF-22 |
| T-12 | §5.1, FR-052, FR-054 | Peran "Operator teknis" dan pemicu sinkronisasi penuh | **Selesai — FR-046, §5** (sisa penamaan lihat T-17) | Persona Admin teknis EBP tanpa akses data tenant; UF-30, UF-21, UF-25 |
| T-13 | NFR-021, FR-023 | "atau" antara token 15 menit dan cek status | **Selesai — NFR-021** | Target ≤60 detik wajib, token ≤15 menit **dan** pemberitahuan/cek status; SD-04 |
| T-14 | FR-011, FR-043, FR-031 | Slot terpakai tidak menyebut aktivasi ulang tertunda | **Selesai — FR-011, FR-031** | §0, UF-24 |
| T-15 | FR-026 | Pemulihan MFA | **Selesai — FR-045** | UF-27, AD-10, ST-06 |
| T-16 | FR-005, FR-006, FR-008 | Pengembalian dana pesanan kedaluwarsa | **Selesai — FR-016** | Pengembalian dana manual di luar aplikasi; UF-26 |
| T-17 | FR-052, FR-054, §5 | Penamaan "Operator teknis" vs "Admin teknis EBP" | **Selesai — FR-052, FR-054 (v1.2)** | Seragam "Admin teknis EBP" |
| T-18 | FR-019, FR-050, FR-038 | Kode role "Super Admin" dihapus dari katalog; dialog cabut Super Admin boleh kosong | **Selesai — FR-050/FR-019 (v1.2)** | Kode "Super Admin" wajib di setiap katalog web; dialog boleh kosong; UF-22, UF-29 |
| T-19 | FR-016, FR-043, FR-018 | Status "Dibatalkan"; kirim ulang aktivasi ulang; batal saat hanya baca | **Selesai — FR-016, FR-018 (v1.2)** | "Dibatalkan" resmi, batal pesanan boleh saat hanya baca, kirim ulang aktivasi ulang mengikuti FR-018; UF-26, UF-28, ST-01 |

Tidak ada temuan terbuka pada v0.3.

## 9. Riwayat Perubahan
| Versi | Tanggal | Penulis | Perubahan |
|---|---|---|---|
| 0.1 | 2026-12-09 | system-architect | Draft awal dari PRD-0001 v1.0: 25 UF, 35 UC, 23 diagram, 16 temuan. |
| 0.2 | 2026-12-09 | system-architect | Selaras PRD-0001 v1.1 (§7.6 FR-015..019, FR-044..049; perubahan FR-010/011/023/031/051/052/053, NFR-021, persona Admin teknis EBP). Asumsi S3 diganti aturan PRD. UF baru UF-26..UF-30 (batal/kedaluwarsa pesanan, pemulihan akun & MFA, kirim ulang undangan, penugasan otomatis Super Admin, operasi Admin teknis); UF-01/03/04/05/09/12/13/14/15/17/19/20/21/22/24/25 disesuaikan. UC-36..UC-42. Diagram baru AD-10 (penonaktifan/pemulihan akun), ST-06 (status akun), alur kirim ulang undangan (di AD-03); ST-01 + "Dibatalkan"; SD-01/03/04/06/07/08 disesuaikan. Traceability 57 FR. §8 menjadi tabel resolusi: T-01..T-16 selesai, T-17..T-19 terbuka. |
| 0.3 | 2026-12-09 | system-architect | Selaras PRD-0001 v1.2: UF-15/SD-03 (kredensial diketik di halaman login EBP setelah pengalihan, selalu diulang + MFA, tanpa pakai ulang sesi), UF-19/26 (batal pesanan saat hanya baca, "Dibatalkan" resmi), UF-20/UF-27 (banner tenant tanpa Super Admin; sesi terbatas ganti password lalu daftar ulang MFA), UF-22 (kode "Super Admin" wajib di katalog; lencana + email ke semua Super Admin), UF-28/29 (kirim ulang aktivasi ulang mengikuti FR-018; dialog cabut Super Admin boleh kosong). T-17..T-19 Selesai; tidak ada temuan terbuka. |
| 0.3a | 2026-12-09 | system-architect | UF-15/SD-03: akun wajib MFA yang belum mendaftar MFA diarahkan ke pendaftaran MFA di EBP, lalu kembali ke halaman login EBP sistem itu dan verifikasi dilanjutkan tanpa pakai ulang sesi. |
| 0.4 | 2026-12-09 | system-architect | Change entry selaras PRD-0001 v1.3 dan API-SPEC. (1) FR-045 diperkeras: UF-27, AD-10, ST-06 (+Menunggu persetujuan, Masa tunggu, Pemulihan dibatalkan), SD-09 baru; password lama langsung tidak berlaku, tautan hanya ke email terdaftar, masa tunggu ≥24 jam, pemberitahuan + tautan batalkan ke pemilik dan semua Super Admin, Operator kedua untuk akun Super Admin; nama endpoint O-21..O-24, P-16. (2) Sesi sistem berjalan gagal tertutup ≤60 detik bila EBP tak terjangkau (`sessions/check` ≤45 detik), Driver/Helper tidak terpengaruh; umur sesi sistem idle 30 menit, absolut 12 jam: UF-15, SD-03, SD-04. (3) Pesanan tambahan setelah konfirmasi perpanjangan dan sebelum periode baru berlaku untuk periode baru: UF-04, UF-19, AD-02. UF-20 memakai nama O-21/O-22. Menunggu APR-0005. |
| approved | 2026-12-09 | system-architect | Gate S3 disetujui (APR-0003) |
