# UI/UX Design: EBP Console & Portal — Lisensi Seat dan Pengelolaan Pengguna

| Field | Value |
|---|---|
| Stage | 4 — UI/UX Design |
| Version | 0.5 |
| Author | ui-ux-designer |
| Inputs | [PRD-0001 v1.2](../requirements/PRD-0001.md) (APR-0002; v1.1: FR-015..019, FR-044..049; v1.2: resolusi R-03..R-12, perubahan FR-010/011/023/051/053, NFR-016 = WCAG 2.2 AA, persona Admin teknis EBP), [SYSTEM-FLOW](../flows/SYSTEM-FLOW.md) (commit a8ee47b; arsitek sedang memperbarui ke v0.2), [Project Brief](../brief/PROJECT-BRIEF-EBP-LICENSING.md), UI portal yang ada (`company_project/Main_Dashboard/src`, read-only) |
| Status | Approved — [APR-0005](../approvals/APR-0005.md) (2026-12-09) |
| Approval | [APR-0004](../approvals/APR-0004.md) — Approved with conditions (2026-12-09) |
| Note | Tidak ada alat Figma/MagicPath dan proyek zero-cost; wireframe disajikan sebagai markdown terstruktur + ASCII (mengikuti preseden `DMS/docs/design/UI-UX.md`). Konversi ke Figma bila akses alat diberikan. Perubahan v0.2 tercatat di §11; hasil silang-periksa UF ada di §9.2. |

Konvensi dokumen: kode peran pada rute — **P** publik (tanpa login), **O** Operator EBP, **S** Super Admin tenant terpilih, **W** pengguna web non-Super Admin, **A** = S + W (semua akun yang sudah login dan punya keanggotaan aktif di tenant terpilih), **Akun** = akun login tanpa syarat keanggotaan tenant. Contoh tanggal memakai lisensi 2027-01-01 s/d 2027-12-31 seperti PRD §9. Harga di wireframe adalah **placeholder** (OQ-01 belum dijawab).

## 1. Prinsip Desain
1. **Satu pintu, tiga area yang jelas terpisah** — Console publik (calon pembeli), Area Operator (staf internal, path/host sendiri, tampilan diberi penanda berbeda), Portal (pengguna tenant). Pengguna tidak pernah bingung sedang berada di area mana (FR-014).
2. **Status lisensi selalu terlihat** — masa berlaku, sisa slot, dan mode hanya baca ditampilkan di tempat yang konsisten (banner + kartu), bukan disembunyikan di halaman lisensi (FR-011, FR-012).
3. **Jangan hanya menonaktifkan, jelaskan** — setiap aksi yang tidak diizinkan (hanya baca, slot penuh, Super Admin terakhir) tetap terlihat dengan alasan tertulis dan jalan keluar (beli slot, perpanjang) — tidak ada tombol mati tanpa penjelasan (FR-010, FR-031, FR-040).
4. **Anti-enumerasi tanpa membingungkan** — pesan identik untuk kasus yang harus tak terbedakan (FR-002, 020, 024, 033, 061) ditulis ramah dan memberi langkah berikutnya yang sama bagi semua orang.
5. **Konteks tenant tak pernah ambigu** — nama perusahaan terpilih selalu tampil di bilah atas, dan URL membawa konteks tenant sehingga dua tab berbeda tenant tidak saling memengaruhi (FR-028).
6. **Aksi destruktif dan sensitif butuh konfirmasi bermakna** — hapus pengguna, cabut Super Admin, tolak/konfirmasi pesanan menampilkan dampak (slot, sistem, sesi) sebelum dijalankan; angkat Super Admin meminta autentikasi ulang (FR-040).
7. **Pertahankan bahasa visual "universe" yang sudah ada** — gelap/antariksa, kaca (`glass`), aksen sky; tetapi halaman kerja (lisensi, pengguna, audit) memakai kartu datar yang padat dan mudah dipindai, bukan 3D.
8. **3D adalah peningkatan, bukan satu-satunya jalan** — semua fungsi beranda tersedia lewat daftar sistem yang aksesibel; animasi menghormati *reduced motion* (NFR-016).
9. **Bahasa Indonesia formal-ramah**, kalimat pendek, tanggal "31 Desember 2027", waktu "10:00 WIB", mata uang "Rp 27.398" (Rp + spasi tak-terputus, tanpa desimal; token format di 5.6) (NFR-015).
10. **Mobile ≥360 px sejak awal** — tabel menjadi kartu, dialog menjadi sheet penuh (NFR-017).

## 2. Information Architecture

### 2.1 Model navigasi
- **Console publik**: tanpa navigasi akun; header logo + tautan "Beli lisensi" dan "Masuk ke Portal".
- **Area Operator** (`/operator/...`, bisa host terpisah): sidebar tetap — Pesanan, Daftar harga, Lisensi tenant, Akun (insiden & pemulihan), Log audit; menu akun (Profil, Keluar). Pita warna berbeda (ungu/indigo) + label "Area Operator" agar tidak tertukar dengan Portal.
- **Portal** (`/t/{tenantId}/...`): bilah atas = logo EBP, **pemilih tenant** (nama perusahaan, hanya bila ≥2 tenant tampil sebagai menu; 1 tenant tampil sebagai label), tautan peran (S: Beranda · Lisensi · Pengguna · Log audit; W: Beranda), menu akun (Profil, Sesi saya, Keluar). Pada beranda, bilah atas mengambang di atas scene 3D (seperti `TopNavigation` sekarang) dengan tautan yang sama.
- **Label**: memakai istilah PRD — "Slot", "Sistem berlisensi", "Penugasan", "Super Admin", "Undangan tertunda", "Hanya baca", "Aktifkan kembali".
- ID tenant di URL **opak** (tidak dapat ditebak, NFR-005), mis. `/t/k7Qx2.../pengguna`.

### 2.2 Sitemap dan peran (sesuai §5.1)
```
EBP
|-- CONSOLE PUBLIK
|   |-- /beli                         Pembelian lisensi baru            [P]
|   `-- /beli/terkirim                Konfirmasi pesanan                [P]
|
|-- AREA OPERATOR  (/operator, terpisah dari area pelanggan)
|   |-- /operator/masuk               Login Operator (+MFA wajib)       [O belum login]
|   |-- /operator/pesanan             Daftar pesanan                    [O]
|   |-- /operator/pesanan/:id         Detail: konfirmasi / tolak        [O]
|   |-- /operator/harga               Daftar harga                      [O]
|   |-- /operator/lisensi             Status lisensi semua tenant (baca)[O]
|   |-- /operator/akun                Nonaktifkan, mulai pemulihan akun/MFA, antrian persetujuan Operator kedua   [O]   (FR-045)
|   |-- /operator/audit               Log audit Operator                [O]
|   `-- /operator/profil              Nama, password, MFA               [O]
|
|-- AKUN & AUTENTIKASI  (host portal, tanpa konteks tenant)
|   |-- /masuk                        Login                             [P]
|   |-- /masuk/mfa                    Verifikasi MFA                    [Akun]
|   |-- /masuk/mfa/pemulihan          Kode pemulihan                    [Akun]
|   |-- /mfa/daftar                   Pendaftaran MFA (+kode pemulihan) [Akun, wajib bagi S/O]
|   |-- /masuk/sistem/:kodeSistem     Login untuk sistem (pilih tenant) [P -> Akun]
|   |-- /pilih-perusahaan             Pemilih tenant                    [Akun]
|   |-- /lupa-password                Minta tautan reset                [P]
|   |-- /reset-password/:token        Atur password baru                [P (token)]
|   |-- /aktivasi/:token              Aktivasi pembeli / aktivasi ulang [P (token)]
|   |-- /aktivasi/kirim-ulang         Kirim ulang aktivasi (publik, respons seragam) [P]  (FR-017)
|   |-- /pemulihan/batalkan/:token    Batalkan pemulihan akun (email pemberitahuan) [P (token)]  (FR-045)
|   |-- /pemulihan/:token             Atur password baru setelah pemulihan Operator [P (token)]  (FR-045)
|   |-- /undangan/:token              Pendaftaran/penerimaan undangan   [P (token)]
|   |-- /email/konfirmasi/:token      Konfirmasi email baru             [P (token)]
|   |-- /profil                       Profil akun (nama, password, email, MFA, log aktivitas akun) [Akun]
|   `-- /sesi                         Sesi saya                         [Akun]
|
`-- PORTAL  (/t/{tenantId}/...)
    |-- /beranda                      Universe sistem (+ daftar)        [A]
    |-- /lisensi                      Ringkasan lisensi, riwayat pesanan[S]
    |-- /lisensi/ajukan/slot          Ajukan slot tambahan              [S]
    |-- /lisensi/ajukan/sistem        Ajukan sistem tambahan            [S]
    |-- /lisensi/ajukan/perpanjang    Ajukan perpanjangan               [S]
    |-- /pengguna                     Daftar pengguna (tab: Aktif | Undangan tertunda | Dihapus)  [S]
    |-- /pengguna/undang              Undang pengguna (dialog/halaman)  [S]
    |-- /pengguna/:id                 Detail + editor penugasan         [S]
    |-- /sinkronisasi                 Status sinkronisasi per sistem    [S]
    `-- /audit                        Log audit tenant                  [S]

ADMIN TEKNIS EBP (persona baru, PRD §5, FR-046): TANPA UI di M1. Prosedur operasional
(CLI/skrip terkontrol di server, akun dibuat di luar aplikasi): registrasi sistem &
rotasi kredensial mesin, antrian gagal, sinkronisasi penuh, pendaftaran sistem ke daftar
harga, pemulihan akun Operator. Alasan: pengguna sangat sedikit, tanpa data bisnis tenant,
dan UI tambahan menambah permukaan serangan. Konsekuensi untuk UI lain: Portal hanya
menampilkan status + teks "Hubungi Admin teknis EBP" (S24); tidak ada tombol sinkron penuh.
```
Catatan peran:
- Rute Portal untuk **W** selain `/beranda` dijawab 403 dengan halaman "Anda tidak memiliki akses ke halaman ini" (S34); tautan tidak ditampilkan di navigasi W.
- **Tenant hanya baca**: rute S tetap dapat dibuka (lihat data, ajukan perpanjangan); aksi tulis ditolak (S32).
- **Akun tanpa keanggotaan aktif**: hanya `/pilih-perusahaan` (pesan "Anda belum terdaftar di perusahaan mana pun"), `/profil`, `/sesi`.
- Operator tidak punya rute ke pengguna/penugasan/audit tenant (FR-060, §5.1). Tidak ada rute pendaftaran Operator (FR-014).
- Pada `/masuk/sistem/:kodeSistem`, parameter adalah **kode sistem terdaftar**, bukan URL (FR-022: tak ada open redirect).

### 2.3 Peta perjalanan pengguna (ringkas)
| Perjalanan | Langkah | Titik gesekan yang ditangani |
|---|---|---|
| Pembeli baru (FR-001–004) | /beli -> ringkasan harga -> kirim -> /beli/terkirim -> (email ringkasan, tunggu Operator) -> email aktivasi 72 jam -> /aktivasi -> password -> MFA wajib + kode pemulihan -> Beranda | Instruksi pembayaran hanya lewat email (FR-015); halaman terkirim menjelaskan "Menunggu pembayaran, kedaluwarsa 14 hari"; tautan aktivasi kedaluwarsa -> kirim ulang publik (FR-017) |
| Super Admin undang (FR-030–033) | Pengguna -> Undang -> email + sistem + role katalog -> terkirim (slot terpakai +1) -> tab "Undangan tertunda" | Slot penuh -> tawaran beli slot; email sudah aktif/pernah dihapus -> diarahkan ke Penugasan/Aktifkan kembali |
| Pengguna diundang (FR-033) | Email -> /undangan/:token -> langkah 1 verifikasi (email & kode terkunci) -> langkah 2 sesuai server (daftar atau login) -> Beranda | Tampilan awal identik akun baru vs lama; tanpa mengetik email/kode |
| Pengguna harian (FR-020–028) | /masuk -> (MFA) -> [pilih tenant] -> Beranda -> klik ikon -> /masuk/sistem/:kode (login ulang, bukan SSO) -> sistem | Menjelaskan mengapa login ulang di sistem (non-goal SSO) |
| Lisensi mau habis (FR-012) | Banner 30 hari -> (S) Perpanjang -> pratinjau harga -> kirim -> menunggu Operator | W hanya melihat banner + teks "Hubungi Super Admin" |
| Pengguna dihapus/dipulihkan (FR-039, 043) | Hapus (dampak ditampilkan) -> tab Dihapus -> Aktifkan kembali -> pilih ulang penugasan -> email 72 jam -> diterima | Tanpa penugasan/Super Admin lama dijelaskan di dialog |

## 3. Wireframe

### 3.0 Pola global (berlaku untuk semua layar)
| Pola | Spesifikasi |
|---|---|
| Kerangka Portal | Bilah atas (logo, pemilih tenant, navigasi peran, menu akun). Di bawahnya **banner status lisensi** (satu slot, lihat 3.0.1), lalu konten. Tautan "Lewati ke konten utama" sebagai fokus pertama. |
| Loading | Kerangka (skeleton) berbentuk konten asli, `aria-busy="true"` pada wilayah, teks tersembunyi visual "Memuat…" (`role="status"`). Tombol yang sedang mengirim: label berubah ("Mengirim…"), tidak dapat diklik ulang, lebar tetap. Setelah 10 detik tanpa respons -> status Error. |
| Empty | Ikon + judul + 1 kalimat sebab + 1 aksi utama (bila peran berhak). Peran yang tidak berhak: hanya penjelasan. |
| Error | Galat lapangan: teks di bawah field + ringkasan di atas formulir (`role="alert"`, fokus dipindah ke ringkasan, tiap item adalah tautan ke field). Galat halaman/jaringan: kartu "Gagal memuat {objek}" + [Coba lagi] + "Kode referensi: {id}" (tanpa detail teknis). |
| Hanya baca | Banner (3.0.1) + aksi tulis tampil `aria-disabled` dengan alasan (S32). |
| Tenant tanpa Super Admin (R-12) | Banner info semua anggota di bawah bilah atas (varian 3.0.1): "Perusahaan Anda sementara tanpa Super Admin — hubungi penjual EBP." Tidak dapat ditutup; hilang otomatis saat akun Super Admin dipulihkan. |
| Peringatan 30 hari | Banner (3.0.1) tampil di semua halaman Portal, semua peran. |
| Slot penuh | Pesan inline pada Undang/Aktifkan kembali + tautan "Beli slot tambahan" (S18). |
| Waktu | Semua waktu "WIB" eksplisit; tanggal panjang di teks, ISO di `<time datetime>`. |
| Sesi idle (FR-049; nilai dan timer: 3.0.3) | `idleWarnSec` sebelum `idleExpiresAt` dari server (saat ini 2 menit sebelum batas 30 menit): dialog `role="alertdialog"` "Sesi Anda akan berakhir dalam 2:00" [Tetap masuk] [Keluar]; hitung mundur dibacakan hanya pada 1:00 dan 0:30 (bukan tiap detik); [Tetap masuk] memperpanjang idle (aktivitas) dan fokus kembali ke elemen sebelumnya; tanpa tindakan -> halaman "Sesi berakhir" (S34). Batas mutlak 12 jam: pesan non-modal 5 menit sebelumnya "Sesi berakhir pukul 20:00 WIB karena batas keamanan 12 jam; simpan pekerjaan Anda", tidak dapat diperpanjang (pengecualian SC 2.2.1 yang diterima PRD, NFR-016). |

#### 3.0.1 Banner status lisensi (satu komponen, empat varian)
```
[Info]   tidak tampil bila > 30 hari
[Peringatan] (i) Lisensi berakhir 31 Desember 2027 (30 hari lagi).      [Perpanjang]*   <- *hanya S
             W: ... "Hubungi Super Admin perusahaan Anda untuk perpanjangan."
[Pesanan perpanjangan tertunda]  (i) Perpanjangan menunggu konfirmasi Operator.   (S)
[Hanya baca] (!) Lisensi habis — hanya baca. Data masih bisa dilihat; perubahan
             ditolak. [Lihat yang masih bisa dilakukan]   [Ajukan perpanjangan]*
```
- Peringatan: latar amber, ikon segitiga + teks (tidak mengandalkan warna). Hanya baca: latar rose. Tidak dapat ditutup (status penting); tinggi maksimum 2 baris di desktop, 3 di mobile.
- "(0 hari lagi)" pada hari terakhir; mulai 00:00:00 WIB hari berikutnya otomatis menjadi banner Hanya baca (status dihitung server; klien memperbarui lewat polling 60 detik, lihat 3.0.4).
- **Tata letak banner (SC 1.4.10/1.4.12)**: tinggi mengikuti isi (tanpa `height` tetap, tanpa `line-clamp`/`overflow:hidden`), teks membungkus; pada zoom 200% dan spasi teks SC 1.4.12 (line-height 1,5; letter 0,12em; word 0,16em; paragraf 2em) tidak ada teks terpotong dan tombol [Perpanjang] turun ke baris baru. Banner dan bilah atas **lekat (sticky) hanya bila tinggi viewport >= 600 px**; di bawah itu menjadi non-sticky agar tidak menutupi konten/fokus (SC 2.4.11). `scroll-padding-top` = tinggi bilah lekat.
- Varian tambahan **tanpa Super Admin** (FR-045): banner info untuk semua anggota "Perusahaan Anda sementara tanpa Super Admin — hubungi penjual EBP."; token warna banner di 5.7.

---

### 3.0.2 Matriks status autentikasi dan route guard
Guard dijalankan di klien (UX) **dan** server (otoritas). Status ditentukan server dari sesi; klien hanya mengarahkan.

| Status | Definisi | Rute diizinkan | Redirect |
|---|---|---|---|
| A. Anonim | Tanpa sesi | `/beli*`, `/masuk`, `/masuk/sistem/:kode`, `/lupa-password`, `/reset-password/:token`, `/aktivasi/*`, `/pemulihan/*`, `/undangan/:token`, `/email/konfirmasi/:token`, `/operator/masuk` | Rute terproteksi -> `/masuk?kembali=<path>` (Portal) atau `/operator/masuk` (Operator) |
| B. MFA tertunda | Kredensial valid, TOTP belum diverifikasi | `/masuk/mfa`, `/masuk/mfa/pemulihan`, Keluar | Semua rute lain -> `/masuk/mfa`; berlaku sama untuk alur S15 |
| C. Sesi terbatas — hanya ganti password | Pasca pemulihan akun/MFA (FR-045) | Layar "Atur password baru", Keluar | Semua rute lain -> layar ganti password; setelah sukses -> status D |
| D. Hanya daftar MFA | Super Admin/Operator tanpa MFA, atau MFA baru dipulihkan | `/mfa/daftar` (S11), Keluar | Semua rute lain -> `/mfa/daftar`; setelah selesai -> tujuan semula (allow-list di bawah), atau ke S15 bila asalnya login-sistem |
| E. Tanpa keanggotaan | Login valid, 0 keanggotaan aktif | `/pilih-perusahaan` (pesan kosong), `/profil`, `/sesi`, Keluar | Rute `/t/{id}/...` -> `/pilih-perusahaan` |
| F. Normal | >=1 tenant dipilih, lisensi aktif | Sesuai peran (sitemap 2.2) | `/` -> satu tenant: `/t/{id}/beranda`; >1 tenant dan belum dipilih: `/pilih-perusahaan`; tenant bukan miliknya -> 404 seragam |
| G. Tenant hanya baca | F dengan lisensi habis | Semua rute F; aksi tulis ditolak (S32) | Tidak ada redirect; banner Hanya baca |
| Operator vs Portal | Sesi Operator hanya berlaku di `/operator/*`; sesi Portal hanya di rute Portal | Sesi Operator di rute Portal -> 403; sesi Portal di `/operator/*` -> 403 (tanpa membocorkan struktur) | Anonim di `/operator/*` -> `/operator/masuk` (tanpa parameter kembali ke host lain) |

- **Return-to-path (allow-list)**: parameter `kembali` hanya berisi path relatif internal yang cocok dengan pola rute terdaftar di sitemap 2.2 (bukan `//`, bukan skema/host, tanpa karakter kontrol), dan `tenantId` di dalamnya harus milik akun; selain itu diabaikan -> status F default. Tidak pernah mengarah ke URL sistem lain; tujuan sistem hanya lewat **kode sistem** terdaftar (FR-022). Tidak berlaku di area Operator.
- **Super Admin tanpa MFA yang login lewat sistem** (menutup §9.4 baris 13): S15 kredensial valid -> status D -> redirect ke **S11 di EBP** (pendaftaran MFA + kode pemulihan) -> selesai -> kembali ke **halaman login EBP sistem tersebut (S15)** dengan konteks kode sistem yang sama; password dan MFA tetap diketik ulang (UF-15), lalu pemilih tenant bila perlu, lalu kembali ke sistem.
- Guard klien juga membersihkan data tenant dari memori saat berpindah status/tenant.

### 3.0.3 Timer sesi, aktivitas, dan sinkron antar-tab
- **Satu sumber kebenaran**: server mengirim `idleExpiresAt`, `absoluteExpiresAt` (stempel waktu absolut) dan konfigurasi `idleTimeoutSec` dan `idleWarnSec` (saat ini 1800 dan 120, FR-027/FR-049). UI **tidak** memuat konstanta 28/2 menit; semua nilai (28 menit, 2:00, peringatan 12 jam 5 menit) diturunkan dari data server.
- Jam klien hanya menghitung mundur dari selisih `serverNow` yang dikirim bersama stempel (koreksi pergeseran jam perangkat); keputusan akhir kedaluwarsa selalu dari respons 401 server.
- **Yang dihitung aktivitas**: klik/ketuk, penekanan tombol, scroll, dan interaksi scene 3D oleh pengguna pada tab **terlihat**. **Tidak dihitung**: polling lisensi, heartbeat, animasi, tab tersembunyi. Aktivitas dilaporkan ke server paling cepat tiap 60 detik (throttle) dan memperpanjang `idleExpiresAt`; klik [Tetap masuk] = aktivitas.
- **BroadcastChannel** `ebp-sesi` (satu sesi per peramban): menyiarkan `aktivitas`, `diperpanjang`, `keluar`, `berakhir`, dan `idleExpiresAt` terbaru; dialog IdleDialog hanya tampil di tab yang terlihat dan tertutup di semua tab saat salah satu memperpanjang. **Konteks tenant tidak disiarkan**: tiap tab memegang tenant dari URL-nya (FR-028); Keluar/berakhir berlaku untuk semua tab (sesi satu).
- Fallback bila BroadcastChannel tidak ada: event `storage` (stempel saja, tanpa data tenant).

### 3.0.4 Polling status lisensi
Banner 30 hari dan Hanya baca dibaca dari satu endpoint status lisensi per tenant yang mengembalikan `serverNow`, `tanggalHabis`, `status`, `adaPerpanjanganTertunda`.
- Polling tiap **60 detik** saat tab terlihat; juga saat tab kembali fokus, setiap navigasi rute, setelah ajukan/batalkan perpanjangan, dan **segera saat pindah tenant** (untuk tenant baru; banner tenant lama dibersihkan lebih dulu). Dijeda saat tab tersembunyi; galat -> retry bertahap, banner terakhir tetap tampil.
- "N hari lagi" dihitung dari tanggal server (WIB), bukan jam perangkat. Perubahan status (mis. habis pukul 00:00:00 WIB atau pulih setelah perpanjangan, FR-010 <=5 menit) tampil paling lambat satu siklus polling berikutnya.
- Aksi tulis yang ditolak server dengan "Lisensi habis" memicu polling segera.

### 3.0.5 Pola validasi password (S25, S26, S28, dialog ganti password S29)
- **Sisi klien**: hanya **panjang >= 12** dan **ulangi password sama**. Galat format tampil saat **blur** (di bawah field, `aria-invalid`), tidak saat mengetik.
- **Pengecekan password bocor** dilakukan **server setelah submit** (NFR-002); hasilnya muncul sebagai ringkasan galat.
- Saat submit: ringkasan galat `role="alert"` di atas formulir, fokus ke ringkasan, tiap butir menaut ke field (SC 3.3.1/3.3.3). Tombol kirim tidak dinonaktifkan karena validasi (hanya saat memproses).
- Pesan: "Password minimal 12 karakter." · "Password tidak sama." · (server) "Password ini pernah bocor di internet. Pilih password lain."

### 3.0.6 Asumsi field API (konfirmasi di ADR/kontrak S5)
Elemen UI berikut bergantung pada field yang belum ada di PRD/kontrak; ditandai **asumsi field API — konfirmasi di ADR/kontrak S5**, atau dihapus bila tidak disetujui:
| Elemen | Layar | Asumsi |
|---|---|---|
| Jumlah antrian per sistem dan label "Gagal 24j" | S24 | Field `antrian` dan `gagalSejak` pada status sinkronisasi |
| Waktu "kirim ulang 15m" | S22 | Field `percobaanBerikutnya`; bila tidak ada, hanya teks "dicoba ulang otomatis" |
| Tantangan MFA kedaluwarsa 5 menit | S12 | Durasi dari konfigurasi server, bukan konstanta UI |
| "Sisa N kode" pemulihan | S13 | Field `sisaKodePemulihan` (jumlah awal 10 ditetapkan PRD §7.6) |
| Konflik versi "Data berubah. Memuat ulang…" | S07, S22, S23 | Header/field versi (ETag) pada resource; tanpa itu pesan galat umum |
| Sumber kontak Operator | S13 | Variabel build vs endpoint konfigurasi publik — diputuskan di S5 |

### 3.0.7 Panduan UX untuk sistem terintegrasi (sisi DMS; di luar cakupan UI EBP)
Hanya catatan dan microcopy; implementasi ada di repo sistem (mis. DMS).
- **Sesi sistem gagal-tertutup (fail closed)**: bila EBP tidak dapat dihubungi saat sistem memvalidasi/memperbarui sesi (FR-023c, ADR-0005/0006), sesi di sistem **berakhir**; sistem tidak melanjutkan sesi basi. Tampilkan halaman/dialog yang jelas, bukan galat teknis kosong, dan arahkan ke login EBP-hosted (S15) untuk mencoba lagi.
- **Batas idle sesi sistem = 30 menit**; peringatan 2 menit sebelumnya dengan pola IdleDialog yang sama (3.0.3), nilai dari server.
- Bahasa Indonesia, tanpa menyebut detail teknis (host, kode status); status Hanya baca memakai teks banner yang sama dengan Portal (S32).
- Microcopy rujukan (4.2): "Sesi berakhir karena layanan EBP tidak dapat dihubungi; coba masuk lagi" dan "Layanan tidak dapat diverifikasi saat ini. Coba lagi nanti."
- Jangan menyimpan atau menampilkan password; login selalu lewat halaman EBP (S15).

### S01 Pembelian lisensi — `/beli` (P) — FR-001, FR-002, NFR-015, NFR-022
```
+------------------------------------------------------------------+
| EBP  Console                        [Beli lisensi] [Masuk Portal]|
+------------------------------------------------------------------+
| Beli Lisensi EBP                                                 |
| Satu akun, satu lisensi untuk sistem bisnis Anda.                |
|                                                                  |
| 1. Pilih sistem *  (min. 1)                                      |
|   [x] DMS - Distribution Management   Rp ____ /tahun             |
|   [ ] ERP - SIG Enterprise ERP         Rp ____ /tahun            |
|   [ ] Asset Tracker                    Rp ____ /tahun            |
|   [ ] Warehouse                        Rp ____ /tahun            |
|                                                                  |
| 2. Jumlah seat *   [ - ] [ 2 ] [ + ]   (1-100; 1 seat = 7 slot)  |
|    = 14 slot pengguna                                            |
|                                                                  |
| 3. Data perusahaan                                               |
|   Nama perusahaan *  [___________________]                       |
|   Alamat *           [___________________]                       |
|   NPWP (opsional)    [___________________]                       |
| 4. Data pembeli (calon Super Admin)                              |
|   Nama *  [_________]  Email *  [_________]  No. HP * [_______]  |
|                                                                  |
| [ Verifikasi anti-bot (self-hosted) ]                            |
|                                                                  |
| +- Ringkasan harga ---------------------------------------+     |
| | DMS x 2 seat ............................ Rp  __________ |     |
| | Total (1 tahun)                           Rp  __________ |     |
| | Masa berlaku: 1 tahun sejak aktivasi.                    |     |
| +----------------------------------------------------------+     |
| Dengan mengajukan, Anda setuju pesanan menunggu pembayaran       |
| dan dikonfirmasi Operator.            [ Ajukan pembelian ]       |
+------------------------------------------------------------------+
```
- Mobile: ringkasan harga menjadi bilah lekat di bawah (total + tombol), detail dapat dibuka.
- Total harga dihitung di server dan ditampilkan sebelum pengajuan (FR-001); pembaruan live (`aria-live="polite"`), pembulatan rupiah penuh.
- Seat: input angka dengan stepper; nilai non-bulat/0/negatif/>100 -> galat lapangan "Masukkan bilangan bulat 1–100."

| Status | Perilaku |
|---|---|
| Loading | Skeleton daftar sistem + harga saat memuat daftar harga; tombol "Ajukan" nonaktif sampai harga termuat. |
| Empty | Daftar sistem kosong (belum ada harga): "Pembelian belum tersedia. Silakan hubungi penjual EBP." + tombol ajukan nonaktif. |
| Error | Validasi (FR-001): "Pilih minimal 1 sistem.", "Masukkan bilangan bulat 1–100.", "Format email tidak valid.", "Nomor HP tidak valid." Gagal jaringan: kartu error + coba lagi, isian tidak hilang. Batas laju NFR-022: "Terlalu banyak pengajuan. Coba lagi nanti." (tanpa menyebut batas per email/IP). |
| Read-only / 30 hari / slot penuh | Tidak berlaku (publik). |
| Anti-enumerasi | Respons sukses selalu sama (S02) apa pun status email/perusahaan (FR-002). |

### S02 Konfirmasi pesanan — `/beli/terkirim` (P) — FR-002, FR-015, FR-016
Format nomor `EBP-YYYYMMDD-NNNN` (FR-015). **Instruksi pembayaran hanya lewat email** (keputusan user): halaman ini tidak memuat rekening dan tidak ada halaman status pesanan publik. Kedaluwarsa 14 hari hanya untuk pesanan lisensi baru (FR-016).
```
+------------------------------------------------------------------+
| (v) Pengajuan diterima                                           |
| Nomor pesanan: EBP-20270101-0001   Status: [Menunggu pembayaran] |
| Ringkasan dan instruksi pembayaran sudah dikirim ke email Anda.  |
|                                                                  |
| Ringkasan:  DMS x 2 seat (14 slot) ......... Rp ________         |
| Langkah berikutnya:                                              |
|  1. Lakukan pembayaran sesuai instruksi di email (rekening dan   |
|     batas 14 hari ada di email; tidak ada halaman status).       |
|  2. Operator mengonfirmasi pembayaran Anda.                      |
|  3. Anda menerima email aktivasi (berlaku 72 jam).               |
| Pesanan yang tidak dikonfirmasi dalam 14 hari akan kedaluwarsa   |
| pada 15 Januari 2027 10:00 WIB.                                  |
|                                  [ Kembali ke beranda Console ]  |
+------------------------------------------------------------------+
```
| Status | Perilaku |
|---|---|
| Loading | Setelah klik Ajukan, layar S01 menahan tombol "Mengirim…"; S02 hanya muncul setelah server menjawab. |
| Empty | Dibuka langsung tanpa pengajuan: arahkan ke `/beli` ("Belum ada pengajuan."). |
| Error | Refresh halaman -> ringkasan tidak dapat diambil ulang (tanpa login); tampil pesan umum "Ringkasan pesanan telah dikirim ke email Anda." (tidak menampilkan data pesanan lagi). |
| Anti-enumerasi | Teks, struktur, dan nomor pesanan format identik untuk email/perusahaan baru maupun sudah terdaftar. Email ringkasan selalu dikirim ke alamat yang diisi (pemilik email yang menentukan). |

### S03 Operator — daftar pesanan — `/operator/pesanan` (O) — FR-003, FR-013, FR-014
```
+--[Area Operator]--------------------------------------------------+
| Pesanan  | Harga | Lisensi | Insiden | Audit        [Operator v] |
+------------------------------------------------------------------+
| Pesanan   [Cari no./perusahaan] Status [Menunggu pembayaran v]   |
|           Jenis [Semua v]                                        |
| No.         Jenis          Perusahaan  Total     Diajukan  Status |
| ORD-000123  Lisensi baru   PT CDO      Rp ___  01 Jan 2027 Menunggu|
| ORD-000118  Slot +2        PT SIG      Rp ___  28 Des 2027 Menunggu|
| ORD-000110  Perpanjangan   PT SIG      Rp ___  20 Des 2027 Kedaluwarsa|
|                                         [< 1 2 3 >]  25 / hal.  |
+------------------------------------------------------------------+
```
| Status | Perilaku |
|---|---|
| Loading | Skeleton baris tabel (5 baris). |
| Empty | "Tidak ada pesanan yang cocok." (filter) / "Belum ada pesanan." |
| Error | Kartu "Gagal memuat pesanan" + coba lagi. |
| Lainnya | Status berupa chip ikon+teks: Menunggu pembayaran, Dikonfirmasi, Ditolak, Kedaluwarsa, **Dibatalkan** (oleh Super Admin, FR-016; status resmi PRD v1.2). Paginasi server 25/halaman + pencarian no./perusahaan; tanpa ekspor (FR-047). Tabel -> kartu di <768 px. Default filter "Menunggu pembayaran", urut tertua dulu. Tidak ada kolom/tautan pengguna tenant (§5.1). Tidak ada konsep hanya baca/slot di area ini. |

### S04 Operator — detail pesanan: konfirmasi/tolak — `/operator/pesanan/:id` (O) — FR-003, FR-004, FR-008
```
+------------------------------------------------------------------+
| < Pesanan   ORD-000123              [Menunggu pembayaran]        |
| Jenis: Lisensi baru     Diajukan: 01 Jan 2027 10:00 WIB          |
| Kedaluwarsa: 15 Jan 2027 10:00 WIB                               |
| Sistem: DMS     Seat: 2 (14 slot)    Total: Rp ______ (terkunci) |
| Perusahaan: PT CDO | Alamat ... | NPWP: **.***.***.*-***.000     |
| Pembeli: Budi S. | b***@cdo.co.id (tampilkan penuh) | 08**-****-12|
|                                                                  |
| Nomor referensi pembayaran *  [________________]                |
| Catatan (wajib bila menolak)  [________________]                 |
|           [ Tolak pesanan ]   [ Konfirmasi pembayaran ]          |
+------------------------------------------------------------------+
Dialog konfirmasi (modal):
 "Konfirmasi ORD-000123 dengan referensi TRF-001?
  Akan dibuat perusahaan PT CDO, lisensi DMS berlaku sampai
  31 Desember 2027, dan Budi S. menjadi Super Admin.
  Tindakan ini tidak dapat diulang."      [Batal] [Ya, konfirmasi]
```
- Jenis pesanan tambahan: dialog menyebut dampak (mis. "Total slot PT SIG menjadi 9, berakhir 31 Desember 2027").
- NPWP dan No. HP **disamarkan** (NFR-008); email pembeli ditampilkan penuh agar Operator dapat memverifikasi pembayaran.

| Status | Perilaku |
|---|---|
| Loading | Skeleton kartu detail. |
| Empty | Pesanan tak ditemukan -> halaman 404 area Operator. |
| Error | "Nomor referensi sudah dipakai pesanan lain." (FR-003, tanpa menyebut pesanan mana); "Pesanan sudah diproses." bila konfirmasi ganda bersamaan (FR-003) — tombol dinonaktifkan dan status dimuat ulang; "Pesanan telah kedaluwarsa dan tidak dapat dikonfirmasi." Tolak tanpa catatan: "Catatan wajib diisi." |
| Status final | Pesanan Dikonfirmasi/Ditolak/Kedaluwarsa: formulir diganti ringkasan hasil (referensi, waktu, operator); tidak ada tombol. |
| Lainnya | Tidak ada tombol hapus (FR-009). |

### S05 Operator — daftar harga — `/operator/harga` (O) — FR-013
```
+------------------------------------------------------------------+
| Daftar Harga (per tahun)                       [Riwayat perubahan]|
| Item                    Harga/tahun        Terakhir diubah        |
| Sistem: DMS             Rp [__________]    01 Des 2026 oleh ...   |
| Sistem: ERP             Rp [__________]                           |
| Sistem: Asset Tracker   Rp [__________]                           |
| Sistem: Warehouse       Rp [__________]                           |
| Slot pengguna           Rp [__________]                           |
| (i) Perubahan berlaku untuk pengajuan baru. Pesanan yang sudah   |
|     diajukan tidak berubah.            [ Batal ] [ Simpan harga ]|
+------------------------------------------------------------------+
```
| Status | Perilaku |
|---|---|
| Loading | Skeleton baris. |
| Empty | "Belum ada sistem terdaftar." (tanpa baris sistem; sistem baru didaftarkan oleh Admin teknis EBP, FR-046, tanpa UI) dan harga slot tetap tampil. Teks bantu: "Sistem baru muncul di sini setelah didaftarkan oleh Admin teknis EBP." |
| Error | Nilai bukan bilangan bulat rupiah >= 0: "Masukkan harga dalam rupiah penuh." Simpan gagal: error + isian dipertahankan. Dialog konfirmasi sebelum simpan menampilkan harga lama -> baru. |
| Lainnya | Perubahan tercatat di log Operator (FR-042). Super Admin/pengguna tidak memiliki rute ini. |

### S06 Operator — lisensi tenant (baca) — `/operator/lisensi` (O) — §5.1 baris "Lihat status lisensi"
Tabel tenant: Perusahaan, Sistem berlisensi, Total slot, Habis pada, Status (Aktif / Habis 30 hari / Hanya baca), Pesanan tertunda. **Tanpa** jumlah pengguna per orang, nama pengguna, atau tautan ke pengguna (FR-060). Status Loading/Empty ("Belum ada tenant")/Error mengikuti pola 3.0.

### S07 Operator — nonaktifkan dan pulihkan akun / MFA — `/operator/akun` (O) — FR-010, FR-045, FR-042
Tanpa daftar dan tanpa pencarian bebas: satu field **email persis**. Operator tidak melihat pengguna/tenant (FR-060); hasil hanya nama + email tersamarkan. Berlaku untuk **seluruh akun** (semua tenant). Berfungsi saat tenant hanya baca.
```
+------------------------------------------------------------------+
| Akun: insiden dan pemulihan                                      |
| Email akun (persis) *  [____________________]   [Periksa]        |
|                                                                  |
| -- Hasil (hanya setelah email persis cocok) --                   |
| Budi S. (b***@cdo.co.id)      Status akun: [Aktif]               |
|                                                                  |
| TAB A: Nonaktifkan (insiden keamanan)                            |
|  Alasan * [ insiden keamanan: ____________________ ]             |
|  Dampak: akun tidak dapat memakai Portal maupun sistem apa pun   |
|  di semua perusahaan dalam 60 detik; semua sesi dicabut.         |
|  [ Nonaktifkan seluruh akun ]  (dialog + autentikasi ulang)      |
|                                                                  |
| TAB B (semua status akun): Mulai pemulihan  (UF-27, FR-045)      |
|  [x] Identitas pemilik sudah diverifikasi di luar aplikasi (SOP) |
|  Catatan verifikasi * [__________________________]  (wajib)      |
|  [ ] Pulihkan akun (hanya bila Dinonaktifkan)                    |
|  [ ] Pulihkan MFA (perangkat dan kode pemulihan hilang)          |
|  Dampak (ditampilkan sebelum mulai):                             |
|   - Password lama LANGSUNG tidak berlaku dan semua sesi dicabut. |
|   - Tautan pemulihan hanya dikirim ke email TERDAFTAR akun;      |
|     Operator tidak dapat mengetik atau mengubah alamat tujuan.   |
|   - Masa tunggu >= 24 jam sebelum tautan dapat dipakai.          |
|   - Pemilik dan semua Super Admin terkait diberi tahu + tautan   |
|     batalkan.                                                    |
|   [ ] Akun ini Super Admin: butuh persetujuan Operator kedua.    |
|  [ Mulai pemulihan ]  (dialog + autentikasi ulang)               |
|                                                                  |
| TAB C: Persetujuan pemulihan (antrian Operator kedua)            |
|  Akun             Dimulai oleh  Catatan        Status   Aksi     |
|  Budi S. (b***)   Operator A    "KTP cocok.."  Menunggu [Setujui]|
|  Sari W. (s***)   Anda (Op. B)  "..."          Menunggu  -       |
|   ^ baris yang Anda mulai sendiri tidak dapat Anda setujui:      |
|     "Persetujuan harus dari Operator lain."                      |
+------------------------------------------------------------------+
Status pemulihan pada kartu hasil (Tab B) — status `recovery_cooling`:
 [Menunggu persetujuan Operator kedua]  atau
 [Masa tunggu pemulihan]  Tautan baru dapat dipakai dalam 23:41:07
                          (selesai 10 Des 2027, 14:02 WIB)   [Kirim ulang pemberitahuan]
 Sisa waktu = hitung mundur dari `coolingEndsAt` (stempel server, WIB); teks statis
 berisi tanggal-waktu absolut (hitung mundur tidak diumumkan tiap detik; role=timer
 dengan aria-live="off", pembaruan terbaca hanya saat diminta); tombol Batalkan
 pemulihan tersedia untuk Operator pemrakarsa.
```
- **Alur mulai pemulihan** (API O-23): `identityVerified` dan catatan **wajib**; hasil `202` dengan status `recovery_cooling` dan `coolingEndsAt`; bila akun adalah Super Admin di >= 1 tenant (`requiresSecondApproval` — satu-satunya sinyal tenant yang terlihat Operator) kartu menampilkan "Menunggu persetujuan Operator kedua" dan masa tunggu 24 jam **baru berjalan setelah persetujuan** (O-24).
- **Antrian persetujuan (Tab C)**: hanya pemulihan Super Admin yang menunggu; Operator berbeda menekan [Setujui] (dialog dampak + autentikasi ulang password + MFA; catatan wajib). **Operator yang sama tidak dapat menyetujui permintaannya sendiri**: tombol `aria-disabled` dengan alasan terlihat "Persetujuan harus dari Operator lain." (server 403 tetap menegakkan). Daftar berpaginasi 25/halaman, tanpa ekspor.
- Status akun yang ditampilkan: Aktif · Dinonaktifkan · **Masa tunggu pemulihan** (`recovery_cooling`) · **Menunggu persetujuan** (`recovery_pending`). Selama status ini akun tidak dapat login.
- Pemulihan MFA (FR-045, UF-27) memakai Tab B pada akun **Aktif** maupun Dinonaktifkan; kedua kotak dapat dipilih bersamaan. Password lama langsung tidak berlaku dan sesi dicabut saat pemulihan dimulai; TOTP dan kode pemulihan lama dihapus saat tautan dipakai; pemilik lalu mengganti password dan daftar ulang MFA (S11) lewat sesi terbatas.
- Peringatan sebelum menonaktifkan: "Bila akun ini Super Admin terakhir sebuah perusahaan, perusahaan itu sementara tanpa Super Admin aktif sampai akun dipulihkan." (tanpa menyebut nama perusahaan agar Operator tetap tidak melihat data tenant).
- Akun **Operator** tidak dipulihkan di layar ini: dipulihkan Admin teknis di luar aplikasi (FR-045).

| Status | Perilaku |
|---|---|
| Loading | "Memeriksa…" pada tombol; hasil sebelumnya dikosongkan. |
| Empty | Belum memeriksa: hanya field email + teks "Masukkan email persis akun yang dilaporkan." |
| Error | Email tak ditemukan **atau** tak dapat dinonaktifkan: pesan netral "Akun tidak ditemukan atau tidak dapat diproses." (FR-045). Tanpa alasan/catatan: "Alasan wajib diisi." / "Catatan verifikasi wajib diisi." (ditolak); `identityVerified` tidak dicentang: "Konfirmasi verifikasi identitas diperlukan." Sudah dinonaktifkan/diubah oleh Operator lain (412): "Status akun berubah. Memuat ulang…". Setujui oleh Operator yang sama (403): "Persetujuan harus dari Operator lain." Sudah disetujui/dibatalkan (409): "Pemulihan ini sudah disetujui atau dibatalkan." Batas laju lookup (429, 30/jam): "Terlalu banyak pencarian. Coba lagi nanti." |
| Pemulihan berjalan | Kartu hasil menampilkan status Masa tunggu/Menunggu persetujuan dengan hitung mundur `coolingEndsAt`; tombol [Mulai pemulihan] disembunyikan (tidak ada pemulihan ganda); loading/kosong/galat antrian Tab C mengikuti pola 3.0. |
| Read-only | Tidak ada pembatasan (diizinkan, FR-010); tidak ada banner tenant karena Operator tak memilih tenant. |
| Audit | Teks: "Semua langkah dicatat di log audit Operator dan log tenant terkait." |

### S08 Operator — log audit Operator — `/operator/audit` (O) — FR-042
Tabel append-only: Waktu (WIB), Pelaku, Aksi, Objek, Nilai lama -> baru, IP, User agent. Filter: tanggal, aksi, pelaku. Tidak ada tombol ubah/hapus. Loading/Empty ("Tidak ada entri pada rentang ini")/Error mengikuti 3.0. Hanya log Operator — **bukan** log tenant (FR-042, "Batas akses log").

---

### S10 Login — `/masuk`, `/operator/masuk` (P) — FR-020, FR-014, NFR-003
```
+--------------------------------------+
|            EBP                       |
|  Masuk                               |
|  Email *     [____________________]  |
|  Password *  [____________] [Lihat]  |
|  [ Masuk ]                           |
|  Lupa password?                      |
+--------------------------------------+
```
- Varian Operator: tajuk "Masuk Area Operator", pita indigo; **tanpa** tautan "Lupa password" ke alur pelanggan dan tanpa tautan daftar. (Akun Operator yang terkunci/lupa password dipulihkan Admin teknis EBP di luar aplikasi, FR-045; halaman menampilkan teks "Hubungi Admin teknis EBP".)
- `autocomplete="username"` / `"current-password"`; tombol "Lihat" (toggle `aria-pressed`); tempel dan manajer password diizinkan.

| Status | Perilaku |
|---|---|
| Loading | Tombol "Memeriksa…"; field tidak dikosongkan. |
| Error | **Identik** untuk email tak terdaftar, password salah, dan pengguna dihapus: "Email atau password salah." (FR-020). Percobaan berlebih: "Terlalu banyak percobaan. Coba lagi beberapa saat." — diberlakukan seragam (juga untuk email tak terdaftar) agar tidak membedakan. Jaringan: "Tidak dapat terhubung. Coba lagi." |
| Sesudah berhasil | Super Admin/Operator tanpa MFA -> S11; dengan MFA -> S12; satu tenant -> Beranda; >=2 tenant -> S14; 0 tenant -> S14 keadaan kosong. |
| Hanya baca | Login tetap diizinkan; banner tampil di Beranda. |
| Lainnya | Tidak ada pesan yang menunjukkan tenant/keanggotaan sebelum kredensial valid (FR-023). |

### S11 MFA — pendaftaran — `/mfa/daftar` (Akun; wajib bagi S/O) — FR-026
```
Langkah 1 dari 3: Pasang aplikasi autentikator (mis. Google Authenticator, FreeOTP)
Langkah 2 dari 3: Pindai kode QR
   +--------+   Tidak bisa memindai? Masukkan kunci ini manual:
   |  [QR]  |   ABCD EFGH IJKL MNOP    [Salin]
   +--------+   (QR dibuat di peramban Anda, tidak lewat layanan luar)
   Masukkan kode 6 digit *  [ _ _ _ _ _ _ ]   [Verifikasi]
Langkah 3 dari 3: Simpan kode pemulihan
   Kode pemulihan (sekali pakai). Simpan di tempat aman; tidak ditampilkan lagi.
   1) xxxx-xxxx   2) xxxx-xxxx ...        [Salin] [Unduh .txt] [Cetak]
   [ ] Saya sudah menyimpan kode pemulihan         [ Selesai ]  (nonaktif sampai dicentang)
```
- Selama belum selesai, semua fitur lain terkunci ("wajib mendaftarkan TOTP sebelum dapat memakai fitur apa pun"); satu-satunya aksi lain: Keluar.
- Dialog yang sama dipakai untuk **ubah MFA** dari Profil (FR-010 mengizinkan saat hanya baca).

| Status | Perilaku |
|---|---|
| Loading | Pembuatan rahasia: skeleton QR; tombol Verifikasi nonaktif. |
| Error | "Kode tidak sesuai. Periksa kode di aplikasi autentikator Anda." (maks. beberapa percobaan, jeda bertahap NFR-003). Gagal membuat QR: kunci manual tetap ditampilkan. |
| Lainnya | Penghapusan/ganti MFA -> autentikasi ulang + semua sesi akun di semua tenant dicabut (FR-024/NFR-021) — dijelaskan di dialog sebelum lanjut. |

### S12 MFA — verifikasi — `/masuk/mfa` (Akun) — FR-026
```
Verifikasi dua langkah
Masukkan kode 6 digit dari aplikasi autentikator Anda.
Kode *  [ _ _ _ _ _ _ ]                 [ Verifikasi ]
Tidak bisa mengakses aplikasi? Gunakan kode pemulihan
```
`inputmode="numeric"`, `autocomplete="one-time-code"`, tempel diizinkan, kirim otomatis TIDAK (menghindari kirim tak disengaja).
| Status | Perilaku |
|---|---|
| Loading | "Memeriksa…" |
| Error | "Kode tidak sesuai atau sudah tidak berlaku." (dicatat di audit); batas laju: "Terlalu banyak percobaan. Coba lagi beberapa saat." |
| Lainnya | Tantangan kedaluwarsa (diam > 5 menit; durasi = [A-API] konfigurasi server, bukan konstanta UI): kembali ke S10 dengan "Sesi masuk berakhir. Silakan masuk lagi." |

### S13 Kode pemulihan dan jalur MFA hilang — `/masuk/mfa/pemulihan` (Akun) — FR-026, FR-045
```
+--------------------------------------------+
| Gunakan kode pemulihan                     |
| Kode pemulihan *  [ xxxx-xxxx ]            |
| [ Verifikasi ]                             |
| Kembali ke kode autentikator               |
| ------------------------------------------ |
| Perangkat dan kode pemulihan hilang?       |
| Pemulihan dimulai Operator EBP setelah     |
| identitas Anda diverifikasi di luar        |
| aplikasi. Hubungi Operator EBP:            |
| {kontak dari konfigurasi; bukan hardcode}  |
| Penting: begitu pemulihan dimulai, password|
| lama Anda langsung tidak berlaku. Tautan   |
| hanya dikirim ke email terdaftar setelah   |
| masa tunggu minimal 24 jam.                |
+--------------------------------------------+
```
- Berhasil dengan kode pemulihan: "Kode pemulihan terpakai. Sisa N dari 10 kode." (N = field `sisaKodePemulihan`, [A-API]; jumlah 10 ditetapkan PRD §7.6) + saran daftar ulang MFA di Profil. Error: "Kode pemulihan tidak valid atau sudah dipakai."
- **Jalur MFA hilang (FR-045)**: tidak ada pemulihan mandiri; pemilik menghubungi Operator (kontak tampil di layar ini, bukan alamat email yang dibangun otomatis), Operator memverifikasi identitas di luar aplikasi dan memakai S07 Tab B. Kontak Operator dibaca dari konfigurasi (sumber: variabel build vs endpoint konfigurasi publik — diputuskan di S5) dan SOP verifikasi identitas didefinisikan di S7 (PRD v1.2); layar tidak memodelkan verifikasi. Setelah pulih: login -> **sesi terbatas** yang hanya mengizinkan ganti password ("Atur password baru", pola S28 tanpa token; navigasi lain dikunci, hanya Keluar) -> **daftar ulang MFA** (S11, kode pemulihan baru) -> Beranda. Pesan di layar pemulihan: "Akun Anda telah dipulihkan. Atur password baru dan daftarkan ulang verifikasi dua langkah."
- **Pengaman pemulihan (PRD v1.3, FR-045)**: password lama **segera tidak berlaku**; tautan pemulihan **hanya ke email terdaftar** (pemilik yang tidak lagi menguasai email itu tidak dapat dipulihkan lewat jalur ini — layar menyebut: "Anda perlu akses ke email terdaftar. Bila tidak, hubungi Admin teknis EBP"); masa tunggu >= 24 jam; pemilik menerima email pemberitahuan dengan tautan batalkan (S35); halaman tautan pemulihan = S36.
- Akun Operator yang kehilangan MFA: Admin teknis (di luar aplikasi); layar yang sama menampilkan "Hubungi Admin teknis EBP" pada varian `/operator/masuk`.
- Bila Super Admin terakhir kehilangan MFA, tenant sementara tanpa Super Admin aktif sampai dipulihkan (FR-045); pengguna biasa melihat banner Beranda biasa, tanpa tindakan baru.

### S14 Pemilih tenant dan pengalih — `/pilih-perusahaan` (Akun), menu bilah atas (A) — FR-028, FR-012, FR-047
```
+--------------------------------------------------------------+
| Pilih perusahaan                                             |
| Anda terdaftar di beberapa perusahaan.                       |
| +----------------------------------------------------------+ |
| | PT CDO · Jakarta (#A7K2)   Super Admin  [Berlaku s.d. 31 Des 2027]| |
| +----------------------------------------------------------+ |
| | PT SIG · Surabaya (#M3Q9)  Pengguna     [Berakhir 30 hari lagi]  | |
| +----------------------------------------------------------+ |
| | PT ABC · Bandung (#C8Z1)   Pengguna     [Hanya baca]             | |
| +----------------------------------------------------------+ |
+--------------------------------------------------------------+
Pengalih (bilah atas):  [ PT CDO · Jakarta v ]  -> menu: PT CDO · Jakarta (aktif, centang)
                                               PT SIG · Surabaya
                                               PT ABC · Bandung
Pembeda (FR-047): nama perusahaan + kota; bila kota juga sama, ditambah ID pendek
(#xxxx). Nama aksesibel kartu memuat ketiganya. Daftar >10 tenant: kolom cari di menu.
```
- Tiap kartu adalah satu tombol/tautan (seluruh area dapat diklik), membuka `/t/{id}/beranda` di tab yang sama.
- Pengalih tidak mengakhiri sesi sistem tenant lain (FR-028); setelah pindah, fokus ke judul Beranda dan pengumuman `role="status"`: "Sekarang di PT SIG."
- Nama, peran, dan status hanya milik akun ini (tidak ada data tenant lain, FR-020).

| Status | Perilaku |
|---|---|
| Loading | 3 kartu skeleton. |
| Empty | Tanpa keanggotaan aktif: ikon + "Anda belum terdaftar di perusahaan mana pun." + tautan Profil, Sesi saya, Keluar. Tidak ada ikon sistem (FR-028). |
| Error | "Gagal memuat daftar perusahaan" + coba lagi. Tenant tidak lagi valid saat dipilih: "Anda tidak lagi terdaftar di perusahaan ini." dan daftar dimuat ulang. |
| Hanya baca / 30 hari | Chip status per kartu (ikon+teks) membantu pengguna sebelum masuk. |
| Satu tenant | Dilewati; langsung Beranda. |

### S15 Login untuk sistem — `/masuk/sistem/:kodeSistem` (P -> Akun) — FR-022, FR-023
```
+--------------------------------------+
| Masuk ke DMS dengan akun EBP         |
| Email * [____]  Password * [____]    |
| [ Lanjut ]                           |
+--------------------------------------+
-> (MFA bila aktif) -> 
+--------------------------------------+
| Pilih perusahaan untuk DMS           |
| ( ) PT CDO   ( ) PT SIG   [Lanjut]   |
+--------------------------------------+
```
- **Halaman login milik EBP per sistem** (PRD v1.2; final di ADR S5): pengguna diarahkan dari sistem ke EBP lalu kembali dengan hasil verifikasi; password dan MFA **selalu diketik ulang** di sini (tidak ada pelewatan karena sesi portal sudah ada), password tidak pernah diketik di halaman sistem (FR-023 a, d). Judul layar memuat nama sistem agar pengguna tahu konteksnya. Akun Super Admin tanpa MFA yang login lewat sistem diarahkan ke S11 di EBP lebih dulu (FR-023d).
- Daftar perusahaan hanya muncul **setelah** kredensial valid dan hanya tenant yang punya penugasan di sistem itu; bila hanya satu, dilewati (FR-023).
- Gagal: "Email atau password salah." (sama dengan S10, tanpa daftar tenant). Valid tetapi tanpa penugasan: "Anda tidak memiliki akses ke sistem ini." Layanan verifikasi mati: "Layanan tidak dapat diverifikasi saat ini. Coba lagi nanti." (fail closed). Role perlu ditinjau (FR-050): "Role Anda di sistem ini perlu ditinjau. Hubungi Super Admin."
- Kode sistem tidak terdaftar: halaman 404 umum (tidak ada pengalihan terbuka).

---

### S16 Beranda Portal — universe sistem — `/t/{id}/beranda` (A) — FR-021, FR-022, FR-012, FR-028, G-01
Mempertahankan scene 3D yang ada (`UniverseScene`, `OrbitingNode`, panel detail, `BottomInformation`), tetapi **sumber node = daftar sistem yang diizinkan** (FR-021) dan **semua node punya padanan di Daftar Sistem**.
```
+------------------------------------------------------------------+
| EBP  [PT CDO v]   Lisensi  Pengguna  Audit      [ZA Zafi Aziz v] |
+------------------------------------------------------------------+
| (!) Lisensi berakhir 31 Desember 2027 (30 hari lagi). [Perpanjang]|
+------------------------------------------------------------------+
|                                                                  |
|        .        *          [ Universe | Daftar ]  [|| Jeda]      |
|   *        ( DMS )      .                      +----------------+|
|        .-- orbit --.                           | Distribution   ||
|     (ERP)   [EBP]   (Asset)                    | Management Sys.||
|        '-- orbit --'      *                    | Logistik       ||
|   .         *                                  | o Siap dibuka  ||
|                                                | [Buka sistem ->]|
|                                                +----------------+|
| Sistem aktif untuk Anda: 3 dari 3   | Klik/Enter pada sistem...  |
+------------------------------------------------------------------+
```
```
Tampilan "Daftar" (alternatif aksesibel; juga tampilan bawaan di mobile / reduced motion / tanpa WebGL)
+------------------------------------------------------------------+
| Sistem Anda (3)                                                  |
| [ikon] Distribution Management System   Logistik   o Siap dibuka |
|        Rencanakan dan pantau distribusi ...     [Buka sistem ->] |
| [ikon] SIG Enterprise ERP    Core System  o Siap dibuka  [Buka ->]|
| [ikon] Asset Tracker         Aset   (!) Hanya baca       [Buka ->]|
+------------------------------------------------------------------+
```
Aturan konten:
- **Sumber node**: sistem berlisensi tenant ∩ penugasan pengguna; Super Admin: semua sistem berlisensi (FR-021). Sistem tak berlisensi/tak ditugaskan **tidak dirender sama sekali** (bukan abu-abu). Orbit/ukuran/warna tetap dari metadata (`color`, `orbit*`) sistem yang tersisa; jumlah orbit menyesuaikan.
- **Pusat scene (FR-049)**: node pusat adalah **inti EBP** netral (label nama perusahaan terpilih), non-interaktif dan bukan sistem. `ERP_NODE` yang sekarang menjadi pusat interaktif dipindah menjadi node orbit biasa (jika berlisensi/ditugaskan) dengan metadata orbit sendiri di data sistem; kosong-orbit tetap menampilkan inti. Implikasi frontend: `ERP_NODE` dihapus dari `systems.ts`; semua sistem dari API.
- **Panel detail**: judul, kategori, deskripsi (Bahasa Indonesia), status, tombol "Buka sistem". Teks `mockup only` / `Demo only — no real system is linked yet` dihapus. Tombol mengarah ke `/masuk/sistem/{kode}` (FR-022). Di bawah tombol: "Anda akan masuk lagi di sistem ini dengan akun EBP yang sama." (non-goal SSO, menjelaskan login ulang).
- **Status per sistem**: "Siap dibuka" (hijau + titik), "Hanya baca" (lisensi habis; tombol tetap aktif karena data masih dapat dilihat), "Role perlu ditinjau" (FR-050; tombol dinonaktifkan dengan alasan "Hubungi Super Admin untuk mengganti role Anda"), "Sinkronisasi tertunda" (hanya S; informasi, tidak menghalangi).
- **Daftar Sistem selalu terlihat di mode Universe** (blocker v0.3 diperbaiki): sebagai **rail samping kiri** (lebar 280 px, >= lg) atau **drawer yang dapat dilipat** (< lg; tombol "Daftar sistem" terlihat dengan `aria-expanded`/`aria-controls`, default tertutup di mobile). Rail/drawer adalah jalur keyboard utama; tidak pernah `visually-hidden` di Universe.
```
Mode Universe (>= lg)
+----------------+---------------------------------+----------------+
| Sistem Anda (3)|       scene 3D (inti EBP)       | Panel detail   |
| [> DMS      ]  |   orbit: DMS  ERP  Asset        | (muncul bila   |
|  | ERP      ]  |                                 |  ada pilihan)  |
|  | Asset    ]  |  [Reset] [+][-] [|| Jeda]       |                |
+----------------+---------------------------------+----------------+
```
  - Tiap item: tombol dengan cincin fokus 2 px `accent-strong` + offset 2 px (terlihat di atas latar kaca), status (ikon+teks), tinggi >= 44 px. Navigasi roving: Atas/Bawah memindah fokus (Home/End), fokus ke item **menyorot** node (pratinjau, tanpa kamera); Enter/Spasi/klik = **memilih**.
  - **Memilih tidak mencuri fokus**: fokus tetap pada item di daftar; panel detail muncul sebagai `aside` (berlabel, diumumkan lewat `aria-live="polite"`), bukan menerima fokus otomatis. Pengguna menuju panel dengan Tab (urutan DOM: rail lalu panel); Esc dari mana pun menutup panel dan fokus tetap/kembali ke item daftar yang terpilih.
  - **Aturan pilihan 3D (FR-049)**: memilih hanya **memfokuskan kamera dan menyorot node** (`selectedId`). Pusat scene **tidak pernah berubah**: kode saat ini memanggil `setCenterId(id)` pada pilihan — pemanggilan itu **dihapus**; inti EBP konstan di pusat.
  - **Anggaran performa scene** (nilai usulan; verifikasi di S9): target **60 fps** (minimum 30 fps) pada laptop kelas menengah; `dpr` desktop `[1, 1.5]` (kode: `[1, 2]`), mobile `[1, 1.25]`; **Stars <= 800** desktop / 300 mobile (kode: 2000); **Sparkles <= 40** desktop / 0–20 mobile (kode: 80); tanpa bayangan dan tanpa post-processing; chunk three.js/R3F lazy <= 300 KB gzip (usulan).
- Teks UI existing (My Profile, Change Password, Logout, Administrator) diganti Bahasa Indonesia (Profil Saya, Ganti Password, Keluar) dan peran nyata ("Super Admin"/"Pengguna").
- Aksi "Perpanjang" hanya S; W melihat teks "Hubungi Super Admin perusahaan Anda."

| Status | Perilaku |
|---|---|
| Loading | Latar universe statis + kerangka bilah atas; pusat EBP berdenyut halus (dihentikan bila reduced motion); daftar skeleton 3 baris; `role="status"` "Memuat sistem Anda…". Scene 3D dimuat lazy; fallback daftar tampil lebih dulu (NFR-009 p95 < 2 detik untuk daftar). |
| Empty | Penugasan 0 (mis. penugasan terakhir dicabut, FR-038): pusat EBP tanpa orbit + kartu "Anda belum ditugaskan ke sistem apa pun. Hubungi Super Admin perusahaan Anda." (W). Super Admin tanpa sistem berlisensi tidak mungkin; bila terjadi: "Belum ada sistem berlisensi." + tautan Lisensi. Tanpa tenant: S14 keadaan kosong. |
| Error | Gagal memuat daftar: kartu "Gagal memuat sistem Anda" + [Coba lagi]; bilah atas tetap tampil. WebGL tak tersedia/gagal: pesan "Tampilan 3D tidak tersedia di perangkat ini." dan Daftar tampil otomatis. |
| Read-only | Banner Hanya baca (3.0.1) di bawah bilah atas; node tetap dapat dibuka; chip "Hanya baca" di panel & daftar. |
| 30 hari | Banner peringatan (3.0.1) untuk semua peran; "Perpanjang" hanya S. |
| Slot penuh | Tidak ada di Beranda; S melihat ringkasan slot kecil pada bilah bawah ("Slot 7/7 — penuh") sebagai tautan ke Lisensi. |
| Interaksi | Hover node / fokus item daftar -> sorot + label; klik node atau Enter/Spasi pada item -> pilih (kamera fokus, panel detail) tanpa memindahkan fokus dari daftar; Esc menutup panel, fokus tetap di item daftar. Pusat tidak pernah berganti. |

### S17 Lisensi — `/t/{id}/lisensi` (S) — FR-011, FR-012, FR-007, FR-009, FR-016, FR-047
```
+------------------------------------------------------------------+
| Lisensi PT CDO                                                   |
| (!) Lisensi berakhir 31 Desember 2027 (30 hari lagi) [Perpanjang]|
+------------------+------------------+----------------------------+
| SLOT             | MASA BERLAKU     | SISTEM BERLISENSI          |
| Terpakai 5 / 7   | 1 Jan 2027 -     | [DMS] [ERP]                |
| [#####-- ] 71%   | 31 Des 2027      | [+ Tambah sistem]          |
| Sisa 2           | Sisa 30 hari     |                            |
| 4 aktif + 1 undangan tertunda (+ pengangkatan/aktivasi ulang    |
| tertunda)                                                        |
| [ + Tambah slot ]                    [ Perpanjang 1 tahun ]      |
+------------------+------------------+----------------------------+
| Riwayat pesanan                       [Cari]  25 / halaman        |
| No.            Jenis        Total   Diajukan  Status       Aksi   |
| EBP-20270101-0001 Lisensi baru Rp __ 01 Jan 2027 Dikonfirmasi  -  |
| EBP-20270702-0007 Slot +2      Rp __ 02 Jul 2027 Dikonfirmasi  -  |
| EBP-20271210-0012 Perpanjangan Rp __ 10 Des 2027 Menunggu pembayaran [Batalkan pesanan] |
|                                              [< 1 2 >]           |
+------------------------------------------------------------------+
Dialog Batalkan pesanan (FR-016; hanya slot/sistem/perpanjangan Menunggu pembayaran):
  "Batalkan pesanan EBP-20271210-0012? Pesanan tidak akan diproses. Bila Anda sudah
   membayar, pengembalian dana dilakukan manual di luar aplikasi - hubungi penjual EBP."
  [ Kembali ]  [ Ya, batalkan pesanan ]      -> status "Dibatalkan"; tombol Perpanjang aktif lagi
```
- Pembatalan pesanan **tidak** untuk pesanan lisensi baru (pembeli belum punya akun; kedaluwarsa 14 hari).
- Pembatalan saat hanya baca: **diizinkan** sesuai SYSTEM-FLOW UF-19/UF-26. Pesanan slot/sistem sudah Kedaluwarsa otomatis saat habis (§7.0), sehingga praktis hanya perpanjangan tertunda yang dapat dibatalkan; setelah itu tombol Perpanjang aktif lagi. Status "Dibatalkan" resmi dan pembatalan saat hanya baca diizinkan (PRD v1.2).
- Meter slot: batang + teks "5 dari 7" (tidak hanya warna); >=85% amber, penuh = rose + ikon.
- Tidak ada aksi hapus lisensi/slot di UI (FR-009).
- "Perpanjang" dinonaktifkan **dengan alasan** bila sudah ada pesanan perpanjangan tertunda (FR-007): "Perpanjangan sudah diajukan dan menunggu konfirmasi."

| Status | Perilaku |
|---|---|
| Loading | Skeleton 3 kartu + tabel. |
| Empty | Riwayat kosong: tidak mungkin (minimal pesanan awal); bila riwayat gagal dimuat tampil error lokal. |
| Error | Kartu "Gagal memuat lisensi" + coba lagi; angka tidak ditampilkan setengah-benar. |
| Read-only | Banner Hanya baca; **Perpanjang tetap aktif**; "Tambah slot" dan "Tambah sistem" `aria-disabled` dengan teks "Tidak tersedia saat lisensi habis. Perpanjang lisensi terlebih dahulu." (FR-010). |
| 30 hari | Banner + tombol Perpanjang menonjol (primer). |
| Slot penuh | Meter rose + teks "Slot penuh. Tambah slot untuk mengundang pengguna baru."; tombol Tambah slot menjadi primer. |
| Pesanan tertunda | Baris status "Menunggu pembayaran" + catatan: "Pesanan slot/sistem yang masih tertunda akan kedaluwarsa bila lisensi habis atau perpanjangan dikonfirmasi." (§7.0). |

### S18 Pengajuan slot / sistem / perpanjangan — `/t/{id}/lisensi/ajukan/...` (S) — FR-005, FR-006, FR-007, FR-008, FR-010
Dialog (desktop) / halaman penuh (mobile) dengan pratinjau harga dihitung server, dikunci pada tanggal pengajuan.
```
Tambah slot
  Jumlah slot *  [ - ] [ 2 ] [ + ]   (bilangan bulat >= 1)
+- Pratinjau harga ------------------------------------------------+
| Harga slot Rp ____/tahun x 2 x (100 hari / 365 hari)             |
| Sisa masa: 23 Sep 2027 s.d. 31 Des 2027 = 100 hari (inklusif)    |
| Total prorata ................................ Rp 82.192        |
| (format: "Rp" + spasi tak-terputus, tanpa desimal; 5.6)          |
| (dibulatkan ke atas satu kali pada total; harga dikunci hari ini)|
| Slot berakhir bersamaan dengan lisensi utama (31 Des 2027).      |
| Slot bertambah setelah Operator mengonfirmasi pembayaran.        |
+------------------------------------------------------------------+
                                  [ Batal ] [ Ajukan pesanan ]
Tambah sistem:   pilih sistem yang belum berlisensi (radio) + pratinjau sama.
Perpanjang:      "Perpanjang 1 tahun untuk semua sistem dan 9 slot."
                 Masa baru: 1 Jan 2028 - 31 Des 2028. Total Rp ____ (penuh).
                 (i) Pesanan slot/sistem tertunda akan kedaluwarsa dan
                     perlu diajukan ulang.
                 Bila sudah habis: "Masa baru mulai tanggal konfirmasi."
```
| Status | Perilaku |
|---|---|
| Loading | Pratinjau skeleton saat jumlah berubah (debounce); tombol Ajukan nonaktif sampai pratinjau cocok dengan input. |
| Empty | Tambah sistem: semua sistem sudah berlisensi -> "Semua sistem yang tersedia sudah dalam lisensi Anda." |
| Error | Jumlah 0/-1/pecahan: "Masukkan bilangan bulat minimal 1." Harga tak tersedia: "Harga belum tersedia. Hubungi penjual EBP." Perpanjangan ganda: "Perpanjangan sudah diajukan dan menunggu konfirmasi." Sukses: toast + baris baru di Riwayat. |
| Read-only | Slot & sistem: tidak dapat dibuka; Perpanjang: tersedia dan **tidak** menampilkan istilah prorata. |
| 30 hari | Perpanjang tampil primer dengan tanggal habis. |
| Slot penuh | Dialog dibuka dari tautan "Beli slot tambahan" di S20, jumlah awal = 1. |

---

### S19 Daftar pengguna — `/t/{id}/pengguna` (S) — FR-011, FR-030–040, FR-043, FR-052, FR-061
```
+------------------------------------------------------------------+
| Pengguna PT CDO                    Slot 5/7  [ + Undang pengguna ]|
| [Aktif (4)] [Undangan tertunda (1)] [Dihapus (2)]  [Cari nama/email]|
|                                                                  |
| Nama        Email          Sistem & role          Status    Aksi |
| Budi S.     b@cdo.co.id    DMS: Admin; ERP: Mgr.  Aktif     [...] |
| Sari W.     s@cdo.co.id    Semua sistem: Super Admin  (SA)   [...]|
| Rina A.     r@cdo.co.id    DMS: Supervisor (!) Perlu ditinjau [...]|
| Tono        t@cdo.co.id    -                      Aktif     [...] |
+------------------------------------------------------------------+
Menu aksi [...] : Lihat/ubah penugasan | Angkat Super Admin / Cabut Super Admin
                 | Hapus pengguna
```
- Lencana: "Super Admin" (ikon mahkota + teks), "MFA belum aktif" (FR-019: Super Admin baru dihitung untuk "minimal 1" tetapi wajib daftar MFA), "Perlu ditinjau", ikon sinkronisasi per sistem (lihat S24).
- Kolom "Sistem & role": chip per sistem; tanda sinkronisasi kecil ("Tertunda") bila status per pengguna bukan "Tersinkron".
- Informasi akun hanya nama dan email (FR-020/061); tidak ada tampilan keanggotaan tenant lain.
- Teks informasi: "Pengguna web hanya dikelola di Portal EBP. Sistem lain tidak menyediakan penambahan pengguna." (FR-041).

| Status | Perilaku |
|---|---|
| Loading | Skeleton 6 baris; tab menampilkan hitungan setelah dimuat. |
| Empty | Aktif: tidak mungkin (minimal Super Admin). Undangan tertunda: "Tidak ada undangan tertunda." + [Undang pengguna]. Dihapus: "Belum ada pengguna yang dihapus." Pencarian: "Tidak ada pengguna yang cocok." |
| Error | Kartu gagal muat + coba lagi; aksi baris gagal: toast error spesifik. |
| Read-only | Daftar dapat dibaca. [Undang pengguna] dan menu aksi tulis `aria-disabled` + banner alasan (S32); "Lihat penugasan" tetap tersedia (mode baca). |
| 30 hari | Banner lisensi di atas. |
| Slot penuh | Indikator "Slot 7/7 — penuh" rose; tombol Undang tetap dapat dibuka (S20 menjelaskan). |
| Paginasi | 25 baris/halaman sisi server + cari nama/email (FR-047); kontrol: "Menampilkan 26–50 dari 120", Sebelumnya/Berikutnya, nomor halaman (`nav aria-label="Paginasi"`, halaman aktif `aria-current`); perubahan halaman diumumkan `role=status`; tidak ada tombol ekspor di M1. **Deep-link** tab dan filter lewat query parameter: `?tab=aktif|undangan|dihapus&q=<cari>&page=<n>` (nilai tidak valid -> `aktif`, halaman 1); tab = `role=tablist` yang mengubah URL (`history.replaceState`) sehingga tautan dapat dibagikan dan tombol Kembali bekerja. Tabel -> kartu <768 px. |

### S20 Undang pengguna — dialog/halaman — `/t/{id}/pengguna/undang` (S) — FR-030, FR-031, FR-032, FR-061, FR-010
```
+------------------------------------------------------------------+
| Undang pengguna                         Slot tersisa: 2 dari 7   |
| Email *  [____________________]                                  |
| Sistem dan role *  (pilih minimal 1)                             |
| [x] DMS      Role *  [ Admin           v ]  <- katalog DMS       |
| [ ] ERP      Role *  [ pilih role...   v ]  <- katalog ERP       |
| (i) Undangan memakai 1 slot sejak dikirim dan berlaku 72 jam.    |
|                              [ Batal ]  [ Kirim undangan ]       |
+------------------------------------------------------------------+
```
- Daftar sistem = sistem berlisensi; opsi role = isi katalog sistem tersebut (FR-030, FR-050). Katalog gagal dimuat -> field role error "Daftar role tidak dapat dimuat. Coba lagi." (tidak ada input bebas).
- Tidak ada pilihan "Super Admin portal" di sini (pengangkatan di S23).

| Status | Perilaku |
|---|---|
| Loading | Skeleton opsi role; tombol Kirim nonaktif sampai katalog termuat. |
| Empty | Tidak ada sistem berlisensi -> "Belum ada sistem berlisensi untuk ditugaskan." |
| Error | Email tidak valid: "Format email tidak valid." **Sudah aktif di tenant**: "Pengguna ini sudah terdaftar di perusahaan Anda. Tambahkan penugasan lewat halaman pengguna." [Buka pengguna] (FR-036). **Pernah dihapus**: "Pengguna ini pernah dihapus dari perusahaan Anda. Gunakan Aktifkan kembali." [Buka tab Dihapus] (FR-043). **Undangan tertunda**: "Sudah ada undangan tertunda untuk email ini." [Kirim ulang] [Batalkan undangan] (FR-030). **Aktivasi ulang tertunda untuk email ini**: "Pengguna ini sedang menunggu aktivasi ulang. Lihat di Undangan tertunda." [Buka] (FR-018). Role di luar katalog / sistem tak berlisensi: pesan galat umum + muat ulang katalog. **Sukses (identik untuk email baru dan email yang sudah punya akun di tenant lain)**: "Undangan dikirim ke {email}." (FR-061). |
| Slot penuh | Banner di atas dialog: "Slot penuh: 7 dari 7 terpakai (termasuk undangan tertunda). Beli slot tambahan untuk mengundang pengguna lagi." + [Beli slot tambahan] -> S18. Tombol Kirim `aria-disabled`; server tetap menolak (FR-031). |
| Read-only | Dialog tidak dapat dibuka; tombol Undang `aria-disabled` + alasan "Lisensi habis — undangan baru tidak dapat dikirim. Perpanjang lisensi." (FR-010). |
| 30 hari | Tidak memengaruhi dialog; banner tampil di halaman. |

### S21 Undangan tertunda — tab pada `/t/{id}/pengguna` (S) — FR-034, FR-035, FR-018, FR-043, FR-010
```
Email          Sistem & role         Dikirim          Berakhir        Aksi
b@cdo.co.id    DMS: Admin            01 Mar 2027, 10:00 WIB   04 Mar 2027, 10:00 WIB   [Kirim ulang] [Batalkan]
(i) Berakhir dalam 2 hari 3 jam                       
```
- **Kirim ulang** (FR-018): token & kode baru, token lama batal, 72 jam dihitung ulang, slot tetap 1 (undangan yang sama). Pada aktivasi ulang, penugasan yang dipilih saat pengiriman ditampilkan di baris dan dibuat saat diterima. **Batalkan**: dialog "Batalkan undangan untuk b@cdo.co.id? Slot kembali tersedia dan tautan tidak berlaku lagi." Undangan kedaluwarsa muncul sebagai "Kedaluwarsa" dengan [Undang ulang] (undangan baru) dan tidak dapat dibatalkan (FR-034).
- Aktivasi ulang yang menunggu penerimaan (FR-043) tampil di tab yang sama dengan jenis "Aktivasi ulang".

| Status | Perilaku |
|---|---|
| Loading | Skeleton baris. |
| Empty | "Tidak ada undangan tertunda." |
| Error | Batal gagal karena sudah diterima/kedaluwarsa: "Undangan ini sudah diterima atau kedaluwarsa dan tidak dapat dibatalkan." dan daftar dimuat ulang. Kirim ulang gagal -> toast. |
| Read-only (FR-010) | **Batalkan: aktif** (undangan dan aktivasi ulang tertunda; membebaskan slot) dengan teks bantu "Membatalkan tetap diizinkan saat lisensi habis." **Kirim ulang: `aria-disabled`** dengan alasan "Lisensi habis — undangan tidak dapat dikirim ulang. Perpanjang lisensi." **Undang ulang** (pada baris Kedaluwarsa): `aria-disabled` (= undangan baru). |
| Slot penuh | Pembatalan menjadi cara membebaskan slot: teks bantu "Batalkan undangan yang tidak diperlukan untuk membebaskan slot." |

### S22 Detail pengguna dan editor penugasan — `/t/{id}/pengguna/:id` (S) — FR-036, FR-037, FR-038, FR-050, FR-052, FR-061
```
+------------------------------------------------------------------+
| < Pengguna   Budi S.   b@cdo.co.id        [Aktif] [Super Admin?] |
| Email tidak dapat diubah oleh Super Admin. Untuk koreksi, hapus  |
| pengguna lalu undang email yang benar.                           |
|                                                                  |
| PENUGASAN                                              [+ Tambah]|
| Sistem   Role                    Sinkronisasi           Aksi     |
| DMS      [ Admin          v ]    o Tersinkron           [Cabut]  |
| ERP      [ Manager        v ]    (!) Tertunda (dicoba ulang otomatis; waktu coba berikut = [A-API])  [Cabut]|
| Asset    [ ! Role perlu ditinjau v ]  -> pilih role baru  [Cabut]|
|                                                                  |
| Super Admin portal: otomatis role "Super Admin" di semua sistem  |
| (penugasan tidak dapat diubah)       [Cabut status Super Admin]  |
|                                          [Hapus pengguna]        |
+------------------------------------------------------------------+
```
- Perubahan role disimpan per baris dengan tombol [Simpan] yang muncul saat berubah; dialog dampak: "Role berlaku di sistem dalam 60 detik."
- [+ Tambah]: pilih sistem berlisensi yang belum ditugaskan + role katalog; "Tidak memakai slot tambahan." (FR-036).
- [Cabut]: dialog; bila penugasan terakhir: "Pengguna tetap bisa masuk Portal tetapi tidak melihat sistem apa pun. Slot tetap terpakai." (FR-038).
- Super Admin portal: baris sistem dikunci dengan keterangan; tidak ada Cabut per sistem (FR-021, FR-040).
- Tidak ada informasi keanggotaan/penugasan di tenant lain (FR-061).

| Status | Perilaku |
|---|---|
| Loading | Skeleton kartu + baris. |
| Empty | Tanpa penugasan: "Belum ada penugasan. Tambahkan penugasan agar pengguna dapat membuka sistem." |
| Error | Role di luar katalog / sistem tak berlisensi: "Role atau sistem tidak valid." Pengguna tidak ditemukan (ID lain tenant / salah): 404 umum (FR-060). Konflik versi (diubah Super Admin lain): "Data berubah. Memuat ulang…". |
| Read-only | Seluruh editor mode baca; [Tambah], [Cabut], [Simpan], [Hapus], [Cabut Super Admin] `aria-disabled`; satu keterangan di atas: "Perubahan pengguna tidak dapat dilakukan saat lisensi habis." (S32). |
| Slot penuh | Tidak memengaruhi (penugasan tidak memakai slot). |
| Sinkronisasi | Chip: Tersinkron / Tertunda / Gagal (butuh perhatian) per sistem; baris "Gagal" menampilkan "Hubungi Admin teknis EBP" (FR-046). |

### S23 Dialog sensitif — hapus, aktifkan kembali, angkat/cabut Super Admin — (S) — FR-039, FR-040, FR-043, FR-019, FR-025, FR-010
```
Hapus pengguna
  "Hapus Budi S. dari PT CDO?"
  Dampak:  - Akses Portal dan 2 sistem tertutup dalam 60 detik.
           - 1 slot kembali tersedia (5 -> 4).
           - Riwayat dan audit Budi tetap tersimpan atas namanya.
           - Anda dapat mengaktifkannya kembali nanti.
  [ Batal ]  [ Hapus pengguna ]  (tombol danger)

Aktifkan kembali (tab Dihapus -> baris -> Aktifkan kembali)
  Pilih sistem dan role *   (karena penugasan & status Super Admin lama tidak dipulihkan)
  (i) Memakai 1 slot sejak dikirim. Email aktivasi (72 jam) menyebut PT CDO.
      Jika tidak diterima dalam 72 jam, slot kembali dan pengguna tetap Dihapus.
  [ Batal ]  [ Kirim aktivasi ulang ]

Angkat Super Admin  (butuh autentikasi ulang)
  "Angkat Sari W. menjadi Super Admin?"
  - Ia akan memegang role Super Admin di semua sistem berlisensi.
  - Semua Super Admin lain akan diberi tahu. Slot tidak berubah.
  - Ia wajib mendaftarkan MFA sebelum memakai fitur apa pun; sesinya
    diakhiri agar ia login ulang (FR-019).
  Password Anda *  [______]   Kode MFA *  [ _ _ _ _ _ _ ]
  [ Batal ]  [ Angkat Super Admin ]

Cabut Super Admin  (butuh autentikasi ulang; FR-019)
  "Cabut status Super Admin dari Sari W.?"
  - Penugasan otomatis Super Admin di SEMUA sistem akan dicabut seluruhnya.
  - Pilih penugasan baru untuk Sari W. (opsional; **boleh dikosongkan**, PRD v1.2):
      [ ] DMS   Role [ Admin v ]     [ ] ERP   Role [ pilih v ]   (role dari katalog)
  - Slot tidak berubah. Semua Super Admin lain diberi tahu.
  Password Anda *  [______]   Kode MFA *  [ _ _ _ _ _ _ ]
  [ Batal ]  [ Cabut status Super Admin ]
  Error khusus: "Tenant harus memiliki minimal 1 Super Admin." (bila ia terakhir)
```
| Status | Perilaku |
|---|---|
| Loading | Tombol "Memproses…"; dialog tidak dapat ditutup dengan Esc selama permintaan berjalan. |
| Empty | -- |
| Error | **Super Admin terakhir**: "Tenant harus memiliki minimal 1 Super Admin. Angkat Super Admin lain terlebih dahulu." (menghapus/mencabut diri sendiri/orang lain yang terakhir). **Slot penuh (aktifkan kembali)**: "Slot penuh: 7 dari 7 terpakai. Beli slot tambahan atau batalkan undangan tertunda." + [Beli slot tambahan]. Autentikasi ulang salah: "Password atau kode MFA tidak sesuai." Saling cabut bersamaan -> pesan di atas pada pihak yang kalah. Hapus + undang email yang sama bersamaan -> "Data berubah. Memuat ulang…". |
| Read-only | Semua menu ini `aria-disabled` + alasan: "Lisensi habis — pengguna tidak dapat dihapus, diaktifkan kembali, atau diubah hak Super Admin-nya. Perpanjang lisensi untuk melanjutkan." Risiko diterima (OQ-02b) dijelaskan: pengguna yang resign tetap dapat melihat data sampai perpanjangan -> teks bantu untuk S, bukan peringatan menakutkan. |
| Slot penuh | Lihat Error di atas. |
| Fokus | Fokus awal pada tombol aman ("Batal") untuk aksi destruktif; setelah selesai fokus ke baris hasil/judul halaman. |

### S24 Status sinkronisasi per sistem — `/t/{id}/sinkronisasi` (S) — FR-052, FR-050, FR-051
```
Sistem   Status         Terakhir berhasil    Antrian   Keterangan
DMS      o Tersinkron   09 Des 2027, 10:02 WIB   0         -
ERP      (!) Tertunda   09 Des 2027, 09:30 WIB   3 [A-API]  Dicoba ulang otomatis
Asset    (x) Gagal      08 Des 2027, 10:00 WIB   12 [A-API] (antrian gagal)  Hubungi Admin teknis EBP
([A-API] = jumlah antrian dan label "Gagal 24j" adalah asumsi field API; konfirmasi di ADR/kontrak S5, lihat 3.0.6)
(Tidak ada tombol sinkron penuh untuk Super Admin: dijalankan Admin teknis EBP, FR-046.)
Penugasan perlu ditinjau (1): Rina A. - DMS: Supervisor (dihapus dari katalog)  [Tinjau]
```
| Status | Perilaku |
|---|---|
| Loading | Skeleton baris. |
| Empty | "Belum ada sistem berlisensi." |
| Error | "Gagal memuat status sinkronisasi." + coba lagi. |
| Read-only | Dapat dibaca penuh (hanya baca layar status; tidak ada aksi tulis di layar ini). Tautan "Tinjau" menuju S22 yang sendiri hanya-baca saat lisensi habis. |
| Catatan | Penjelasan: "Penonaktifan pengguna tetap berlaku di sistem walau pengiriman tertunda, karena login diverifikasi oleh EBP." (FR-052). |

---

### S25 Pendaftaran dari undangan — `/undangan/:token` (P) — FR-032, FR-033, FR-010, NFR-003
Langkah 1 (tampilan awal **identik** untuk akun baru dan akun lama):
```
+--------------------------------------+
| Terima undangan                      |
| Email   [ budi@cdo.co.id        ] (terkunci)   <- readonly, bukan input aktif
| Kode undangan [ K7Q2-9MXA ]      (terkunci)
| Email dan kode diisi otomatis dari tautan undangan Anda.
| [ Lanjutkan ]                        |
+--------------------------------------+
```
Langkah 2 (ditentukan server **setelah** token+kode+email diverifikasi):
```
Akun baru:                                  Akun sudah ada:
 Nama lengkap *   [______]                   "Masuk dengan akun EBP Anda"
 Password *       [______] [Lihat]            Password *   [______]
   min. 12 karakter, tidak boleh password    (+ kode MFA bila aktif)
   yang pernah bocor                         [ Masuk dan terima undangan ]
 [ Buat akun dan terima undangan ]
 Anda akan ditugaskan ke: DMS (Admin)        Anda akan ditugaskan ke: DMS (Admin)
```
- Email & kode: elemen `readonly` + `aria-readonly`, nilai juga dikirim sebagai token; server menolak perubahan. Bukan field input visual (tampil seperti teks terkunci dengan ikon gembok + teks "terkunci").
- Tidak menampilkan informasi tenant lain. Nama tenant pengundang serta sistem/role yang ditugaskan hanya ditampilkan di langkah 2, setelah token diverifikasi (FR-048).
- Sukses: ke Beranda tenant pengundang, toast "Selamat datang di {Perusahaan}." Bila Super Admin dan belum MFA -> S11.
- Saat tenant hanya baca setelah pengiriman undangan: tetap berhasil; Beranda tampil banner hanya baca (FR-010).
- Validasi password memakai pola tunggal **3.0.5** (klien: panjang dan kecocokan, galat saat blur, ringkasan saat submit; cek password bocor di server setelah submit). Nama wajib diisi (blur).

| Status | Perilaku |
|---|---|
| Loading | Verifikasi token: skeleton form dan "Memeriksa undangan…". |
| Empty | Tautan tanpa token: halaman pesan seragam di bawah. |
| Error | **Pesan seragam** untuk kedaluwarsa/terpakai/dibatalkan/tidak valid: "Tautan undangan tidak valid atau sudah tidak berlaku. Minta Super Admin perusahaan Anda mengirim undangan baru." Password < 12 / bocor: "Password minimal 12 karakter dan tidak boleh password yang pernah bocor." Dikirim ganda: pesan seragam di atas pada permintaan kedua. Sesi akun lain sedang login (mis. Sari membuka undangan Rina): "Anda sedang masuk sebagai akun lain. Keluar terlebih dahulu untuk menerima undangan ini." [Keluar] (tanpa membongkar email lain selain yang tertulis di tautan itu sendiri). Batas laju: "Terlalu banyak percobaan. Coba lagi beberapa saat." |
| Responsif | Satu kolom, tombol penuh lebar. |

### S26 Aktivasi — `/aktivasi/:token`, `/aktivasi/kirim-ulang` (P) — FR-004, FR-017, FR-043, FR-026
Langkah 1 (tampilan awal **sama** untuk semua jenis aktivasi, pola FR-033/FR-017):
```
Aktivasi akun
Email  [ budi@cdo.co.id ] (terkunci)
[ Lanjutkan ]
```
Langkah 2 (setelah token valid; ditentukan server):
```
Akun baru:                                  Email sudah punya akun EBP (FR-017):
Selamat datang, Budi S. Atur password        "Masuk dengan akun EBP Anda untuk
untuk mengaktifkan akun Super Admin           mengaktifkan akun Super Admin PT CDO"
PT CDO.                                       Password * [______] (+ MFA bila aktif)
Password baru * [______]                      [ Masuk dan aktifkan ]
Ulangi password * [______]
[ Aktifkan akun ]
```
Kirim ulang aktivasi publik (FR-017; tanpa sesi), tampil di halaman "tautan tidak berlaku":
```
Tautan aktivasi tidak valid atau sudah tidak berlaku.
Email * [____________________]   [ Kirim ulang aktivasi ]
-> (selalu sama) "Jika email tersebut menunggu aktivasi, kami telah mengirim tautan baru
   yang berlaku 72 jam. Tautan lama tidak lagi berlaku."
```
Respons seragam (tidak menyebut apakah email dikenal), batas laju NFR-003, diizinkan saat hanya baca (FR-010).
- Jenis 1 (pembeli, FR-004): atur password -> MFA wajib (S11) -> Beranda.
- Jenis 2 (aktivasi ulang, FR-043): menyebut tenant pengundang; akun masih aktif di tenant lain -> tidak meminta password baru, cukup "Masuk dengan password akun Anda" + MFA; ditampilkan hanya setelah token valid.
- Link kedaluwarsa (72 jam): pesan seragam "Tautan aktivasi tidak valid atau sudah tidak berlaku." + formulir "Kirim ulang aktivasi" publik di atas (FR-017). Super Admin yang sudah aktif juga dapat mengirim ulang dari S19 untuk anggota yang menunggu.
- Loading/Error/hanya baca: sama dengan S25; aktivasi yang sudah terkirim sebelum habis tetap diizinkan (FR-010).

### S27 Lupa password — `/lupa-password` (P) — FR-024, NFR-003
```
Lupa password
Email * [________________]       [ Kirim tautan reset ]
-- setelah kirim (selalu sama) --
"Jika email tersebut terdaftar, kami telah mengirim tautan untuk mengatur ulang password. Tautan berlaku 60 menit. Periksa juga folder spam."
```
- Respons dan tampilan **identik** untuk email terdaftar, tak dikenal, dan pengguna terhapus; waktu respons dibuat seragam (catatan untuk backend).
- Status Loading: "Mengirim…". Error hanya untuk format email tak valid dan batas laju ("Terlalu banyak permintaan. Coba lagi nanti."), seragam.
- Diizinkan saat hanya baca (FR-010).

### S28 Reset password — `/reset-password/:token` (P) — FR-024, NFR-002
```
Atur password baru
Password baru * [______] [Lihat]   Ulangi password * [______]
Minimal 12 karakter; tidak boleh password yang pernah bocor.
[ Simpan password ]
Berhasil: "Password diperbarui. Semua sesi Anda di Portal dan sistem telah diakhiri. Silakan masuk lagi." [Masuk]
```
- Tautan salah/kedaluwarsa (tepat 60 menit sudah tidak berlaku)/terpakai/dibatalkan: pesan seragam "Tautan tidak valid atau sudah tidak berlaku. Minta tautan reset yang baru." + [Minta tautan baru].
- Validasi memakai pola yang **sama dengan S25** (3.0.5): klien hanya panjang >= 12 dan kecocokan (saat blur); cek bocor di server setelah submit lewat ringkasan galat. Meter kekuatan bukan penentu; hanya aturan NFR-002. Galat: "Password minimal 12 karakter." / "Password ini pernah bocor di internet. Pilih password lain." / "Password tidak sama."

### S29 Profil — `/profil` (Akun, O juga) — FR-025, FR-044, FR-048, FR-010, FR-026
```
+------------------------------------------------------------------+
| Profil Saya                                                      |
| Nama         [Zafi Aziz__________]            [Simpan nama]      |
| Email        zafi@cdo.co.id   [ Ubah email ]                     |
| MFA          Aktif (TOTP)     [ Ganti perangkat MFA ]            |
| Password     [ Ganti password ]                                  |
+------------------------------------------------------------------+
Ganti password (dialog): Password lama * | Password baru * | Ulangi *
   "Setelah diganti, semua sesi Anda di semua perusahaan dan sistem diakhiri
    dan Anda menerima email pemberitahuan."
Ubah email (dialog): Email baru * | Password * | Kode MFA (bila aktif)
   Setelah kirim (SELALU sama, FR-048 v1.2): "Bila email dapat dipakai, kami telah mengirim
   tautan konfirmasi ke email baru. Email berubah setelah tautan dibuka; email lama diberi tahu."
   Status tertunda: "Perubahan ke baru@x.id menunggu konfirmasi."  [Batalkan]
```
- Berlaku di semua tenant akun; kartu "Berlaku untuk semua perusahaan Anda".
- Pengguna web/Super Admin/Operator memakai layar yang sama (Operator di host Operator).
- **Aktivitas akun saya** (FR-044, bagian `#aktivitas` pada halaman ini; Should):
```
Aktivitas akun saya   (Hanya Anda yang dapat melihat ini)
Waktu (WIB)        Peristiwa                 IP          Perangkat
09 Des 2027, 10:02 WIB   Login berhasil     10.x.x.x    Chrome - Windows
08 Des 2027, 22:15 WIB   Login gagal        10.x.x.x    Firefox - Linux
05 Des 2027, 09:00 WIB   Password diganti   10.x.x.x    Chrome - Windows
                                         [< 1 2 >] 25 / halaman
```
  Jenis peristiwa: login, ganti password/email, MFA, sesi (tanpa password/token). **Login gagal ditampilkan kepada pemilik dengan waktu dan IP** (PRD v1.2); baris login gagal diberi ikon+teks dan tautan "Bukan Anda? Ganti password". Hanya entri **tingkat-akun**; entri tenant ada di S31 untuk Super Admin. Loading: skeleton; Empty: "Belum ada aktivitas."; Error: gagal muat + coba lagi; Read-only: tetap tampil; tanpa ekspor.

| Status | Perilaku |
|---|---|
| Loading | Skeleton field. |
| Empty | -- |
| Error | Password lama salah: "Password lama tidak sesuai." Email baru sudah dipakai akun lain: **tidak ada galat** — pesan seragam yang sama dengan sukses ("Bila email dapat dipakai, kami telah mengirim tautan konfirmasi…"); email konfirmasi tidak dikirim (FR-048 v1.2; tidak membocorkan akun lain). Password baru lemah: pesan S28. |
| Read-only | Seluruh isi **tetap aktif** (FR-010 mengizinkan ubah nama, password, email, MFA). Tidak ada banner pembatas di halaman ini selain banner global. |
| 30 hari / slot | Banner global saja. |

### S30 Sesi saya — `/sesi` (Akun) — FR-027, FR-010
```
+------------------------------------------------------------------+
| Sesi saya                         [ Akhiri semua sesi lain ]     |
| Perangkat/peramban     Lokasi (IP)   Terakhir aktif    Aksi      |
| Chrome - Windows (ini) 10.x.x.x      Sekarang          -         |
| Edge - Android         10.x.x.x      09 Des 2027, 08:10 WIB [Akhiri] |
| Tautan: "Lihat aktivitas akun saya" -> /profil#aktivitas (FR-044)|
+------------------------------------------------------------------+
```
- Log aktivitas akun (FR-044) berada di **Profil** (S29), bukan di halaman ini.
- Sesi ini tidak dapat diakhiri lewat tombol Akhiri (gunakan Keluar) -> tombol diganti "Keluar".
| Status | Perilaku |
|---|---|
| Loading | Skeleton baris. |
| Empty | "Tidak ada sesi lain yang aktif." |
| Error | Gagal memuat + coba lagi; akhiri sesi gagal: toast. Berhasil: "Sesi berakhir. Perangkat itu tidak dapat lagi memakai akun Anda." |
| Read-only | Tetap aktif (FR-010). |

### S31 Log audit — `/t/{id}/audit` (S) — FR-042, FR-039, FR-060
```
+------------------------------------------------------------------+
| Log audit PT CDO  (hanya baca, tidak dapat diubah)               |
| Tanggal [01 Des - 09 Des v]  Aksi [Semua v]  Pelaku [____]  [Cari]|
| Waktu (WIB)       Pelaku    Aksi              Objek    Perubahan |
| 09 Des 2027, 10:02:11 WIB  Sari W.  Ubah role  Budi S.  Admin -> Manager |
|   IP 10.x.x.x | User agent: Chrome 120 ...                [rinci v]|
|                                          [< 1 2 3 >]             |
+------------------------------------------------------------------+
```
- Rinci (accordion): nilai lama/baru, IP, user agent. Tanpa password/token. Tidak ada tombol ubah/hapus.
- Entri terkait pengguna yang dihapus tetap atas nama pengguna itu; hanya entri tenant ini (FR-039).
- Filter: rentang tanggal, aksi (daftar dari FR-042), pelaku; paginasi sisi server 25/halaman (FR-047, pola kontrol sama seperti S19); **tanpa ekspor di M1** (tidak ada tombol Unduh/Cetak).
| Status | Perilaku |
|---|---|
| Loading | Skeleton baris. |
| Empty | "Tidak ada entri pada filter ini." |
| Error | Gagal muat + coba lagi. |
| Read-only | Tetap dapat dibaca penuh (hanya baca tidak membatasi membaca). |
| Lainnya | W tidak memiliki rute (403, S34). |

### S32 Pengalaman Hanya Baca — lintas layar — FR-010, FR-012, FR-053
Tenant hanya baca mulai 00:00:00 WIB hari setelah tanggal habis, tanpa masa tenggang. Pada semua halaman Portal: banner Hanya baca (3.0.1) + perilaku kontrol di bawah.

| Aksi | Status saat hanya baca | Keterangan tertulis (tampil di dekat kontrol dan sebagai `aria-describedby`) |
|---|---|---|
| Login, logout, pindah tenant, lihat data/daftar/log | Aktif | -- |
| Ubah nama/password/email sendiri, atur MFA, akhiri sesi sendiri, reset password | Aktif | -- |
| Ajukan perpanjangan | **Aktif dan ditonjolkan (S)** | -- |
| Selesaikan pendaftaran/aktivasi (termasuk aktivasi ulang) dari undangan terkirim sebelum habis | Aktif | Banner di Beranda baru: "Lisensi perusahaan ini habis — Anda hanya dapat melihat data." |
| Kirim ulang link aktivasi pembeli (publik, FR-017) | Aktif | -- |
| **Batalkan** undangan/aktivasi ulang tertunda | **Aktif** | "Membatalkan tetap diizinkan saat lisensi habis (slot kembali)." |
| Nonaktifkan/pulihkan akun oleh Operator (S07) | Aktif (area Operator) | -- |
| Buka sistem dari ikon | Aktif | Chip "Hanya baca" di sistem |
| Undang pengguna, **kirim ulang** undangan, undang ulang | Nonaktif | "Lisensi habis — undangan tidak dapat dikirim atau dikirim ulang. Perpanjang lisensi." |
| Batalkan pesanan tertunda (FR-016, UF-26) | **Aktif** (praktis perpanjangan; slot/sistem sudah Kedaluwarsa otomatis) | -- |
| Tambah/ubah/cabut penugasan, ubah role | Nonaktif | "Lisensi habis — penugasan tidak dapat diubah. Perpanjang lisensi." |
| Hapus pengguna, aktifkan kembali | Nonaktif | "Lisensi habis — pengguna tidak dapat dihapus atau diaktifkan kembali. Perpanjang lisensi." |
| Angkat/cabut Super Admin | Nonaktif | "Lisensi habis — hak Super Admin tidak dapat diubah. Perpanjang lisensi." |
| Ajukan slot/sistem tambahan | Nonaktif | "Lisensi habis — slot dan sistem tambahan tidak dapat diajukan. Perpanjang lisensi dulu." |

Cara kontrol nonaktif dirancang:
1. Memakai `aria-disabled="true"` (bukan atribut `disabled`) sehingga tetap dapat difokus dan dibaca pembaca layar; klik/Enter tidak menjalankan aksi dan **memindahkan fokus ke teks alasan** (satu perilaku tunggal; elemen alasan memiliki `id`, `tabindex="-1"`, dan dirujuk lewat `aria-describedby`; **tidak ada popover**). Fokus dapat kembali ke tombol dengan Shift+Tab.
2. Teks alasan **terlihat permanen** (bukan tooltip saja — layar sentuh dan keyboard) pada baris judul halaman atau di bawah tombol; tooltip hanya tambahan.
3. Gaya: opasitas dikurangi, ikon gembok kecil; kontras teks alasan memenuhi AA (slate-300).
4. Aksi yang ditolak server tetap ditangani: "Lisensi habis — aksi ini tidak dapat dilakukan." (bila status klien tertinggal).
5. Sistem terintegrasi (mis. DMS) menegakkan hanya baca sendiri (FR-053); catatan untuk frontend sistem: gunakan bahasa banner yang sama. Master data Driver/Helper DMS tetap aktif (FR-010) — di luar cakupan dokumen ini.
6. Setelah perpanjangan dikonfirmasi, banner hilang dan kontrol aktif kembali paling lambat 5 menit (FR-010): klien memuat ulang status lisensi saat fokus jendela dan tiap 60 detik saat banner terlihat.

### S33 Konfirmasi perubahan email — `/email/konfirmasi/:token` (P) — FR-025
Halaman hasil: "Email Anda telah diperbarui ke baru@x.id. Silakan masuk lagi." / pesan seragam "Tautan tidak valid atau sudah tidak berlaku." Loading: "Mengonfirmasi…". Diizinkan saat hanya baca.

### S34 Halaman sistem — sesi berakhir, 403, 404, 500 — lintas area — FR-027, FR-060, FR-028
- **Sesi berakhir** (idle 30 menit / absolut 12 jam / dicabut): "Sesi Anda berakhir. Silakan masuk lagi." [Masuk]; setelah masuk kembali ke halaman semula (hanya path internal terdaftar; tanpa open redirect).
- **403**: "Anda tidak memiliki akses ke halaman ini." [Kembali ke Beranda].
- **404** (termasuk ID tenant/pengguna/pesanan yang bukan miliknya — tidak dibedakan): "Halaman tidak ditemukan."
- **500/jaringan**: "Terjadi kesalahan. Coba lagi." + kode referensi.
- **Tenant tak valid / dicabut keanggotaan saat sesi berjalan**: "Anda tidak lagi terdaftar di perusahaan ini." [Pilih perusahaan lain].

---

### S35 Batalkan pemulihan akun (tautan dari email pemberitahuan) — `/pemulihan/batalkan/:token` (P) — FR-045 (v1.3), API P-16
**Email pemberitahuan** (dikirim saat pemulihan dimulai — atau, untuk akun Super Admin, saat disetujui dan masa tunggu mulai — dan lagi saat tautan pemulihan dikirim; ke email terdaftar pemilik **dan semua Super Admin** di semua tenant akun itu):
```
Subjek: Permintaan pemulihan akun EBP — batalkan bila bukan Anda
Operator EBP memulai pemulihan untuk akun {nama} ({email tersamarkan}).
Password lama akun ini sudah tidak berlaku. Tautan pemulihan akan dikirim ke email
terdaftar setelah {tanggal-waktu WIB} (masa tunggu minimal 24 jam).
Bila Anda tidak mengajukan atau tidak mengenali permintaan ini:
   [ Bukan saya — batalkan pemulihan ]   (tautan sekali pakai)
(Penerima Super Admin: "Anda menerima ini karena {nama} adalah Super Admin di {Perusahaan}.")
```
Landing (token diverifikasi saat memuat; tanpa sesi):
```
+--------------------------------------------+
| Batalkan pemulihan akun?                   |
| Pemulihan untuk {nama} ({email tersamarkan})|
| akan dihentikan. Akun tetap nonaktif sampai |
| Operator EBP menindaklanjuti.              |
| [ Ya, batalkan pemulihan ]   [ Tutup ]     |
+--------------------------------------------+
Sukses: "Pemulihan dibatalkan. Operator EBP dan pemilik akun telah diberi tahu."
```
| Status | Perilaku |
|---|---|
| Loading | "Memeriksa tautan…" |
| Empty | Tanpa token: pesan seragam di bawah. |
| Error | **Seragam** untuk kedaluwarsa/terpakai/tidak dikenal: "Tautan tidak valid atau sudah tidak berlaku." (404 `LINK_INVALID`, 429: "Terlalu banyak percobaan. Coba lagi beberapa saat."). Tidak membedakan "sudah dibatalkan" dari "tidak ada". |
| Catatan | Tidak membutuhkan login (penerima bisa Super Admin tenant lain); tidak menampilkan data tenant selain nama akun dan email tersamarkan; referrer disembunyikan (NFR-006). Satu klik konfirmasi mencegah pembatalan tak sengaja oleh pemindai email (GET tidak mengubah status). |

### S36 Tautan pemulihan — atur password baru — `/pemulihan/:token` (P) — FR-045 (v1.3), FR-026, NFR-002
Halaman memakai pola S28 (3.0.5) dan **selalu menyatakan** batas waktu:
```
+--------------------------------------------------------+
| Atur password baru untuk akun Anda                      |
| (i) Tautan pemulihan hanya dapat dipakai setelah masa   |
|     tunggu 24 jam sejak pemulihan disetujui             |
|     (paling cepat 10 Des 2027, 14:02 WIB).              |
| Password baru *  [______] [Lihat]                       |
| Ulangi password * [______]                              |
| [ Simpan password ]                                     |
| Setelah ini Anda mendaftarkan ulang verifikasi dua      |
| langkah (bila dipulihkan) lalu masuk.                   |
+--------------------------------------------------------+
```
| Status | Perilaku |
|---|---|
| Loading | "Memeriksa tautan…" |
| Error | Dibuka **sebelum** masa tunggu selesai: "Tautan ini baru dapat dipakai setelah {tanggal-waktu WIB}." (formulir dinonaktifkan; tanggal dari server; tidak dihitung dari jam perangkat). Tautan tidak valid/kedaluwarsa/dibatalkan/terpakai: pesan seragam "Tautan tidak valid atau sudah tidak berlaku. Hubungi Operator EBP." Password < 12 / tidak sama / bocor: pola 3.0.5. |
| Sukses | Password diganti -> bila `recoverMfa`: sesi terbatas -> S11 (TOTP + kode pemulihan baru) -> Beranda; bila hanya akun: login normal. Teks: "Akun Anda telah dipulihkan." |
| Catatan | Tautan hanya dikirim ke email terdaftar (ADR-0012); bila implementasi mengirim tautan hanya setelah masa tunggu, pesan "sebelum masa tunggu" jarang muncul tetapi tetap ditangani (konfirmasi urutan di UF-27). |

---

## 4. Microcopy (Bahasa Indonesia)

### 4.1 Pesan generik wajib anti-enumerasi
| Konteks (FR) | Teks |
|---|---|
| Login gagal — email tak terdaftar, password salah, pengguna dihapus (FR-020) | "Email atau password salah." |
| Batas percobaan (NFR-003, seragam untuk email apa pun) | "Terlalu banyak percobaan. Coba lagi beberapa saat." |
| Minta reset password — apa pun statusnya (FR-024) | "Jika email tersebut terdaftar, kami telah mengirim tautan untuk mengatur ulang password. Tautan berlaku 60 menit. Periksa juga folder spam." |
| Tautan reset/aktivasi tidak berlaku (FR-024, FR-004) | "Tautan tidak valid atau sudah tidak berlaku. Minta tautan yang baru." |
| Pengajuan pembelian diterima — email/perusahaan baru atau lama (FR-002) | "Pengajuan diterima. Ringkasan pesanan telah dikirim ke email Anda." |
| Tautan undangan kedaluwarsa/terpakai/dibatalkan/tidak valid (FR-033) | "Tautan undangan tidak valid atau sudah tidak berlaku. Minta Super Admin perusahaan Anda mengirim undangan baru." |
| Undangan terkirim — email baru atau sudah punya akun di tenant lain (FR-061) | "Undangan dikirim ke {email}." |
| Super Admin mencoba ubah email pengguna (FR-025; tanpa menyebut tenant lain) | "Email tidak dapat diubah oleh Super Admin. Untuk koreksi, hapus pengguna lalu undang email yang benar." |
| Ubah email sendiri — email baru dapat dipakai atau tidak (FR-048 v1.2) | "Bila email dapat dipakai, kami telah mengirim tautan konfirmasi ke email baru." |
| Banner tenant tanpa Super Admin, semua anggota (FR-045 v1.2) | "Perusahaan Anda sementara tanpa Super Admin — hubungi penjual EBP." |
| Login sistem gagal sebelum kredensial valid (FR-023) | "Email atau password salah." (tanpa daftar tenant) |
| Akun tanpa tenant (FR-028) | "Anda belum terdaftar di perusahaan mana pun." |

### 4.2 Pesan kunci lain
| Situasi | Teks |
|---|---|
| Peringatan 30 hari (FR-012) | "Lisensi berakhir 31 Desember 2027 (30 hari lagi)." — varian "(1 hari lagi)", "(0 hari lagi)" |
| Peringatan untuk W | "Hubungi Super Admin perusahaan Anda untuk perpanjangan." |
| Banner habis (FR-012) | "Lisensi habis — hanya baca." Detail: "Anda masih dapat melihat data. Perubahan tidak dapat dilakukan sampai lisensi diperpanjang." |
| Aksi ditolak saat hanya baca (server) | "Lisensi habis — aksi ini tidak dapat dilakukan." |
| Slot penuh (FR-031) | "Slot penuh: 7 dari 7 terpakai (termasuk undangan tertunda). Beli slot tambahan untuk mengundang pengguna lagi." |
| Super Admin terakhir (FR-040) | "Tenant harus memiliki minimal 1 Super Admin." |
| Tidak punya akses sistem (FR-023) | "Anda tidak memiliki akses ke sistem ini." |
| Role perlu ditinjau (FR-050) | "Role Anda di sistem ini perlu ditinjau. Hubungi Super Admin untuk menggantinya." |
| Layanan verifikasi mati (FR-023) | "Layanan tidak dapat diverifikasi saat ini. Coba lagi nanti." |
| MFA salah (FR-026) | "Kode tidak sesuai atau sudah tidak berlaku." |
| MFA wajib (FR-026) | "Akun Super Admin dan Operator wajib memakai verifikasi dua langkah. Daftarkan aplikasi autentikator untuk melanjutkan." |
| Referensi pembayaran dipakai (FR-003) | "Nomor referensi sudah dipakai pesanan lain." |
| Pesanan sudah diproses (FR-003) | "Pesanan sudah diproses." |
| Pesanan kedaluwarsa (FR-002) | "Pesanan telah kedaluwarsa dan tidak dapat dikonfirmasi." |
| Perpanjangan ganda (FR-007) | "Perpanjangan sudah diajukan dan menunggu konfirmasi." |
| Pesanan tambahan kedaluwarsa (§7.0) | "Pesanan ini kedaluwarsa karena lisensi berubah. Ajukan ulang dengan harga terbaru." |
| Konfirmasi hapus pengguna (FR-039) | "Hapus {nama}? Akses ke Portal dan semua sistem ditutup dalam 60 detik dan 1 slot kembali. Riwayat tetap tersimpan." |
| Aktifkan kembali (FR-043) | "Kami mengirim email aktivasi (berlaku 72 jam). Slot terpakai sejak dikirim." |
| Login ulang di sistem (non-goal SSO) | "Anda akan masuk lagi di sistem ini dengan akun EBP yang sama." |
| Sesi akan habis | "Sesi Anda akan berakhir dalam {m}:{ss}. Tetap masuk?" |
| Sukses umum (toast `role="status"`) | "Perubahan disimpan." / "Undangan dibatalkan. Slot kembali tersedia." |
| Pindah tenant | "Sekarang di {Perusahaan}." |
| Sinkronisasi | "Tersinkron", "Tertunda — dicoba ulang otomatis", "Gagal — hubungi Admin teknis EBP" |
| Kirim ulang aktivasi publik — apa pun statusnya (FR-017) | "Jika email tersebut menunggu aktivasi, kami telah mengirim tautan baru yang berlaku 72 jam. Tautan lama tidak lagi berlaku." |
| Operator: akun tak ditemukan/tak dapat diproses (FR-045) | "Akun tidak ditemukan atau tidak dapat diproses." |
| Operator: konfirmasi nonaktifkan | "Nonaktifkan seluruh akun {nama} (b***@...)? Akun tidak dapat memakai Portal maupun sistem apa pun dalam 60 detik. Tindakan dicatat di audit." |
| MFA hilang (FR-045) | "Pemulihan verifikasi dua langkah dilakukan Operator EBP setelah identitas Anda diverifikasi di luar aplikasi." |
| Setelah pemulihan akun/MFA | "Akun Anda telah dipulihkan. Atur password baru dan daftarkan ulang verifikasi dua langkah." |
| Batalkan undangan saat hanya baca (FR-010) | "Membatalkan tetap diizinkan saat lisensi habis." |
| Kirim ulang undangan saat hanya baca | "Lisensi habis — undangan tidak dapat dikirim ulang. Perpanjang lisensi." |
| Batalkan pesanan (FR-016) | "Batalkan pesanan {no.}? Bila Anda sudah membayar, pengembalian dana dilakukan manual di luar aplikasi — hubungi penjual EBP." |
| Cabut Super Admin (FR-019) | "Penugasan otomatis Super Admin di semua sistem akan dicabut. Pilih penugasan baru untuk {nama} bila perlu." |
| Pembeda tenant (FR-047) | "{Perusahaan} · {Kota}" (+ "(#ID pendek)" bila masih sama) |
| Peringatan idle (FR-049) | "Sesi Anda akan berakhir dalam 2:00 karena tidak ada aktivitas. [Tetap masuk]" |
| Aktivitas akun (FR-044) | "Hanya Anda yang dapat melihat riwayat ini." |
| Sistem: sesi berakhir karena EBP tak terjangkau (FR-023c, fail closed) | "Sesi berakhir karena layanan EBP tidak dapat dihubungi; coba masuk lagi." |
| Sistem: sesi idle (30 menit) | "Sesi Anda akan berakhir dalam 2:00 karena tidak ada aktivitas. [Tetap masuk]" |
| Operator: mulai pemulihan — konfirmasi (FR-045 v1.3) | "Mulai pemulihan untuk {nama}? Password lama langsung tidak berlaku dan sesi dicabut. Tautan hanya dikirim ke email terdaftar setelah masa tunggu minimal 24 jam. Pemilik dan semua Super Admin terkait diberi tahu dan dapat membatalkan." |
| Operator: butuh persetujuan kedua | "Akun ini Super Admin. Pemulihan menunggu persetujuan Operator lain; masa tunggu 24 jam dimulai setelah disetujui." |
| Operator: persetujuan oleh pemrakarsa | "Persetujuan harus dari Operator lain." |
| Operator: masa tunggu pemulihan | "Masa tunggu pemulihan. Tautan baru dapat dipakai setelah {tanggal-waktu WIB}." |
| Email pemberitahuan pemulihan (pemilik dan Super Admin) | "Operator EBP memulai pemulihan akun {nama}. Password lama sudah tidak berlaku. Bila bukan Anda atau Anda tidak mengenalinya, batalkan sekarang." [Bukan saya — batalkan pemulihan] |
| Pembatalan pemulihan sukses (S35) | "Pemulihan dibatalkan. Operator EBP dan pemilik akun telah diberi tahu." |
| Tautan pemulihan dibuka sebelum waktunya (S36) | "Tautan ini baru dapat dipakai setelah {tanggal-waktu WIB}." |
| Tautan pemulihan/batalkan tidak berlaku | "Tautan tidak valid atau sudah tidak berlaku." |
| S13: password langsung tidak berlaku | "Begitu pemulihan dimulai, password lama Anda langsung tidak berlaku. Tautan hanya dikirim ke email terdaftar setelah masa tunggu minimal 24 jam." |

Gaya: kalimat aktif; tidak menyalahkan pengguna; satu pesan = satu langkah berikut; istilah teknis (token, TOTP) dijelaskan ("kode 6 digit dari aplikasi autentikator"); email transaksional memakai nada dan tanggal yang sama.

---

## 5. Design System

Basis: Tailwind + `src/index.css` portal yang ada (kelas `glass`, `universe-bg`, `font-display`, `text-glow`). Token berikut diusulkan sebagai ekstensi `tailwind.config` (file token: review frontend-engineer sebelum diterapkan — izin ui-ux-designer).

### 5.1 Warna (tema gelap tunggal)
| Token | Hex | Pemakaian | Kontras vs `bg` #04070f / panel kaca ≈#0B1224 |
|---|---|---|---|
| `bg-base` | #04070F | latar | — |
| `surface-glass` | rgba(9,16,32,.55) + blur | kartu/panel | — |
| `text-primary` | #F1F5F9 (slate-100) | judul, isi utama | 17,1 / 15,5 — AA, AAA |
| `text-secondary` | #CBD5E1 (slate-300) | label, isi sekunder | 13,6 / 12,3 — AA, AAA |
| `text-muted` | #94A3B8 (slate-400) | teks bantu, placeholder, meta | 8,0 / 7,4 — AA, AAA |
| `slate-500` #64748B | **hanya ikon/dekorasi non-teks, border input** | | 4,2 / 3,9 — **gagal untuk teks (<4,5)**; lolos non-teks 3:1 |
| `accent` | #38BDF8 (sky-400) | tautan, fokus, aksen primer | 9,4 / 8,5 — AA |
| `accent-strong` | #7DD3FC (sky-300) | cincin fokus, hover tautan | 12,1 / 10,9 |
| `on-accent` | #04121F | teks pada tombol primer sky-400 | 8,8 |
| `success` | #34D399 (emerald-400) | aktif, tersinkron | 10,5 / 9,5 |
| `warning` | #FCD34D (amber-300) | peringatan 30 hari, tertunda | 14,0 / 12,7 |
| `danger` | #FDA4AF (rose-300) untuk teks; tombol danger = latar #BE123C + teks #FFFFFF | galat, hanya baca, hapus | teks 10,6 / 9,6; tombol 6,6 |
| `operator` | #A78BFA (violet-400) | penanda Area Operator | 7,4 / 6,7 |
| Warna sistem | dari `systems.ts` (#38BDF8, #34D399, #A78BFA, dst.) | ikon/node/teks kategori | semua >= 7 pada bg; teks di atas panel dipakai bila >= 4,5 |
| Border input | #64748B | batas field | 4,2 / 3,9 (>= 3:1, SC 1.4.11) |
| Border kartu | rgba(96,165,250,.14) | dekoratif (bukan pembawa informasi) | rendah — **tidak boleh** satu-satunya penanda batas kontrol |

Catatan kontras:
- Rasio dihitung dengan rumus luminansi relatif WCAG pada latar #04070F; nilai panel kaca memakai estimasi #0B1224. **Verifikasi ulang dengan alat saat implementasi** (QA, S9); angka ini hasil perhitungan desain, bukan hasil audit terhadap UI jadi.
- **Temuan pada UI yang ada**: `text-slate-500` untuk teks 10 px (`SystemDetailPanel`, mis. "Demo only…", ikon menu) berkontras ≈ 4,2 dan berukuran terlalu kecil -> dilarang untuk teks di desain baru; ganti ke `text-muted` (slate-400).
- Tombol danger: latar #BE123C (rose-700) + teks #FFFFFF = 6,6 (AA). Banner hanya baca: latar rose/12% + teks #FECDD3 (rose-200) >= 12.
- Info tidak pernah hanya lewat warna: setiap status memakai ikon + teks (mis. "Tertunda", "Hanya baca").
- Fokus: cincin 2 px `accent-strong` + offset 2 px, terlihat pada semua latar (>= 3:1).

### 5.2 Tipografi
| Token | Spesifikasi |
|---|---|
| Font tampilan | Space Grotesk (judul, angka besar) — `font-display` |
| Font isi | Inter, fallback system-ui |
| Hosting font | **Self-host** (paket gratis @fontsource) — selaras CSP (NFR-006), privasi, dan zero-cost; tidak memakai CDN pihak ketiga |
| Skala | `display` 28/36 semibold; `h1` 24/32; `h2` 20/28; `h3` 16/24 semibold; `body` 14/20 (tablet+) dan **16/24 pada input mobile** (cegah zoom iOS); `caption` 12/16 (minimum); **tidak ada teks <12 px** (portal sekarang memakai 10–11 px) |
| Angka | `tabular-nums` untuk harga, slot, tanggal; huruf kapital besar+tracking hanya untuk label pendek |
| Teks | `lang="id"`; istilah Inggris (nama produk) tidak perlu `lang` kecuali kalimat penuh |

### 5.3 Spasi, bentuk, elevasi
| Token | Nilai |
|---|---|
| Spasi | skala Tailwind basis 4 px: 4, 8, 12, 16, 24, 32, 48 |
| Kontainer | maks 1200 px (halaman kerja), 480 px (form otentikasi), 720 px (form panjang) |
| Radius | `md` 8 (input/tombol), `xl` 12 (kartu kecil), `2xl` 16 (panel kaca), `full` (avatar, chip) |
| Elevasi | `glass` (shadow + inset highlight) untuk panel; dialog `glass` + scrim `rgba(2,6,18,.7)` |
| Target sentuh | min **44x44 px** di mobile (AA 2.2: min 24x24 px); jarak antar target >= 8 px |
| Z-index | konten 0, bilah atas 30, panel/popover 40, dialog 50, toast 60 |
| Gerak | durasi 150–350 ms, `ease-out`; semua non-esensial dimatikan bila `prefers-reduced-motion`; **`framer-motion` hanya di Beranda** (§6 butir e), di tempat lain CSS |

### 5.4 Komponen dan status
| Komponen | Varian | Status yang harus dirancang |
|---|---|---|
| Tombol | primer (gradasi sky), sekunder (kaca), ghost, danger | default, hover, fokus, aktif, **aria-disabled** (dengan alasan), loading (label berganti + spinner, lebar tetap) |
| Tautan | inline, navigasi | default, hover (garis bawah), fokus, visited tidak dibedakan |
| Input teks/email/password/telepon | label di atas, bantuan, galat | default, fokus, terisi, galat (ikon + teks + `aria-invalid` + `aria-describedby`), readonly/terkunci (ikon gembok + teks), disabled, loading |
| Input password | toggle "Lihat" | tersembunyi/terlihat (`aria-pressed`) |
| Input kode 6 digit | satu field `inputmode=numeric`, `autocomplete=one-time-code` | default, galat, terkunci sementara (batas laju) |
| Stepper angka | -/+ | min/maks tercapai (tombol `aria-disabled` + teks), galat |
| Select/combobox role | pola ARIA listbox native `<select>` pada mobile | default, galat, loading katalog, kosong |
| Checkbox/radio | label klik | tercentang, galat grup, disabled |
| Chip status | Pesanan (4), Pengguna (Aktif/Undangan/Dihapus/Perlu ditinjau/MFA belum aktif), Sinkronisasi (3), Sistem (Siap/Hanya baca/Perlu ditinjau) | ikon + teks + warna |
| Banner | info, peringatan, hanya baca, galat, sukses | tidak dapat ditutup (status lisensi) / dapat ditutup (sukses); `role="status"` atau `"alert"` sesuai urgensi |
| Toast | sukses/galat | auto-hilang >= 8 detik, dapat dijeda, tidak untuk info kritis |
| Dialog | konfirmasi, form, alertdialog | fokus terperangkap, Esc menutup, fokus kembali ke pemicu, sheet penuh di mobile |
| Tabel -> kartu | sortable seperlunya | loading skeleton, kosong, galat; `<caption>`, `scope` |
| Tab | Aktif / Undangan / Dihapus | `role=tablist`, panah kiri/kanan, hitungan dalam label |
| Meter slot | batang + teks | normal, hampir penuh (>=85%), penuh |
| Ringkasan harga | rincian + total | menghitung ulang, galat harga, final terkunci |
| Kartu pemilih tenant | tombol penuh | default, hover, fokus, saat ini |
| Node sistem (3D) + panel | ikon, nama, status | hover, fokus (cincin 3D + label), terpilih, hanya baca, perlu ditinjau |
| Daftar Sistem (aksesibel) | baris/kartu | default, fokus, terpilih, disabled-beralasan |
| Skeleton, EmptyState, ErrorCard | — | `aria-busy`, tombol coba lagi |
| Tooltip | hanya pelengkap | tampil saat hover & fokus, dapat ditutup (Esc), tidak memuat info satu-satunya (SC 1.4.13) |
| Kode pemulihan | blok monospace | salin, unduh, cetak, tersalin (status) |
| DataTable / CardList | tabel >= md, kartu < md; sort `aria-sort`; aksi baris = menu | loading skeleton, kosong, galat, baris terpilih, baris "perlu perhatian" |
| Pagination | `nav aria-label="Paginasi"`, "Menampilkan 26–50 dari 120", Sebelumnya/Berikutnya + nomor | halaman pertama/terakhir (tombol `aria-disabled`), loading, galat; halaman aktif `aria-current="page"` |
| Popover / Menu | menu aksi baris, menu akun, pemilih tenant | tertutup, terbuka, item fokus, item `aria-disabled` + alasan, Esc/klik luar menutup |
| Drawer | daftar sistem (S16 < lg), navigasi mobile | tertutup, terbuka, fokus dikelola (non-modal untuk daftar sistem; modal untuk navigasi), Esc menutup |
| ToastRegion | satu wilayah `role="status"` (+ `alert` untuk galat) | antrian maks 3, dijeda saat hover/fokus, >= 8 detik |
| Tenant combobox | pemilih tenant bila > 10 tenant (cari) | `role=combobox` + listbox, hasil kosong, loading, pembeda nama·kota·ID |
| Date-range picker | filter audit (S31), aktivitas | field tanggal teks (format `DD/MM/YYYY`) + kalender opsional; galat rentang terbalik; keyboard penuh; zona WIB |
| Accordion | baris rinci audit | tertutup/terbuka (`aria-expanded`), fokus |
| Wizard / Stepper | MFA 3 langkah (S11), undangan 2 langkah (S25), login-sistem (S15) | langkah aktif/selesai/terkunci, `aria-current="step"`, kembali tanpa kehilangan isian |
| ReauthDialog | angkat/cabut Super Admin, ubah email, nonaktifkan akun | idle, memproses, password/MFA salah, batas laju |
| QR | kode QR MFA | pustaka QR sisi klien, lazy hanya di S11, tanpa layanan luar; pilihan pustaka mengikuti **ADR-0001/ADR-0012** (saat ini `qrcode`, MIT; bandingkan ukuran gzip sebelum dikunci) — bukan lagi dependensi terbuka; gagal -> kunci manual tetap tampil |
| CountdownTimer | hitung mundur masa tunggu pemulihan (S07) | `role="timer"`, `aria-live="off"`, teks tanggal-waktu absolut selalu ada, selesai -> "Siap" |
| Stylesheet cetak kode pemulihan | `@media print` S11 | hanya blok kode + judul, tanpa navigasi/banner, hitam di atas putih, font monospace >= 12 pt |
| Utilitas salin/unduh | salin (Clipboard API + fallback `execCommand`/seleksi), unduh `.txt` (Blob lokal) | tersalin (`role=status`), gagal salin (tampil teks terpilih), tanpa jaringan |
| IdleDialog | `alertdialog` peringatan sesi (3.0.3) | hitung mundur, diperpanjang, berakhir; tertutup di semua tab saat diperpanjang |
| Navigasi mobile Operator | drawer untuk sidebar Operator < md | tertutup/terbuka, item aktif `aria-current`, pita "Area Operator" tetap terlihat |

### 5.5 Penyesuaian terhadap UI portal yang ada
| Yang ada | Perubahan di desain |
|---|---|
| `TopNavigation` hanya "My Profile / Change Password / Logout", avatar "ZA", "Administrator" statis | Menu berbahasa Indonesia: Profil Saya, Sesi saya, Keluar; nama & peran nyata; ditambah pemilih tenant dan navigasi peran; menu dapat dioperasikan keyboard (tombol `aria-expanded`, Esc, panah) — saat ini hanya klik mouse |
| `SystemDetailPanel` "Open System" + "mockup only" | Tombol mengarah ke S15; label status Indonesia; hapus teks demo; tombol tutup berlabel "Tutup panel"; fokus dikelola |
| Teks 10–11 px, slate-500 | Minimal 12 px, `text-muted` |
| `SYSTEMS` statis | Diisi dari API (FR-021); deskripsi & kategori Bahasa Indonesia (sumber data = registrasi sistem FR-054) |

### 5.6 Token format lokal (satu modul formatter; tanpa format ad-hoc di komponen)
| Jenis | Aturan | Contoh benar | Implementasi |
|---|---|---|---|
| Mata uang | `Rp` + spasi tak-terputus (U+00A0), titik ribuan, **tanpa desimal** | `Rp 27.398` | `Intl.NumberFormat('id-ID', {style:'currency', currency:'IDR', minimumFractionDigits:0, maximumFractionDigits:0})`; uji unit memastikan U+00A0 |
| Tanggal (tabel) | `DD Mon YYYY`, **tahun selalu tampil** | `09 Des 2027` | `Intl.DateTimeFormat('id-ID', {timeZone:'Asia/Jakarta', day:'2-digit', month:'short', year:'numeric'})` |
| Tanggal (prosa/banner) | hari bulan-penuh tahun | `31 Desember 2027` | `month:'long'` |
| Waktu | `HH:mm WIB`, **titik dua** (id-ID menghasilkan "10.00" — tidak dipakai) | `10:00 WIB` | `formatToParts` (`hourCycle:'h23'`), gabung `hour:minute` + ` WIB` |
| Tanggal-waktu | tanggal + koma + waktu | `09 Des 2027, 10:02 WIB`; audit dengan detik `10:02:11 WIB` | gabungan di atas |
| Zona | selalu `Asia/Jakarta`, tidak pernah zona perangkat/server | — | uji batas 16:59 UTC / 00:00 WIB (NFR-014) |
| "N hari lagi" | selisih tanggal kalender WIB dari tanggal server | `30 hari lagi` | 3.0.4 |
| Angka/hitungan | titik ribuan, tanpa desimal | `1.250` | `Intl.NumberFormat('id-ID')` |
Contoh di wireframe yang menulis `Rp ___`/tanpa tahun hanyalah placeholder ASCII; implementasi mengikuti tabel ini.

### 5.7 Pemetaan Tailwind (rekonsiliasi dengan `tailwind.config.js` dan `index.css`)
Config saat ini: `sig.bg #04070F`, `sig.panel rgba(10,18,34,.55)`, `sig.line rgba(94,148,255,.14)`; `index.css` `.glass` memakai nilai berbeda (`rgba(9,16,32,.55)`, `rgba(96,165,250,.14)`). **Keputusan: config adalah sumber kebenaran**; `.glass` diubah memakai `theme('colors.sig.panel')` dan `sig.line` (selisih sangat kecil, kontras pada 5.1 tetap berlaku karena estimasi panel #0B1224 lebih konservatif daripada panel efektif ~#070D1A).
| Token desain | Kelas/konfigurasi Tailwind | Nilai |
|---|---|---|
| bg-base | `sig.bg` (ada) | #04070F |
| surface-glass | `sig.panel` (ada) | rgba(10,18,34,.55) + blur 18 px |
| border-glass | `sig.line` (ada) | rgba(94,148,255,.14) (dekoratif) |
| text-primary / secondary / muted | `sig.text.DEFAULT` / `.secondary` / `.muted` | #F1F5F9 / #CBD5E1 / #94A3B8 |
| accent / accent-strong | `sig.accent.DEFAULT` / `.strong` | #38BDF8 / #7DD3FC |
| on-accent | `sig.accent.on` | #04121F |
| success / warning | `sig.success`, `sig.warning` | #34D399 / #FCD34D |
| **danger-text** | `sig.danger.text` | #FDA4AF (hanya untuk teks/ikon di atas gelap) |
| **danger-solid** | `sig.danger.solid` | #BE123C dengan teks #FFFFFF (tombol/lencana pekat) |
| operator | `sig.operator` | #A78BFA |
| input-border | `sig.input` | #64748B (>= 3:1; **bukan** untuk teks) |
| banner-info | `bg: sig.banner.info.bg`, `text: sig.banner.info.text` | rgba(56,189,248,.12) / #BAE6FD |
| banner-warning | `sig.banner.warning.*` | rgba(252,211,77,.12) / #FDE68A |
| banner-readonly | `sig.banner.readonly.*` | rgba(244,63,94,.12) / #FECDD3 |
| banner-success | `sig.banner.success.*` | rgba(52,211,153,.12) / #A7F3D0 |
| banner-error | `sig.banner.error.*` | rgba(244,63,94,.16) / #FECDD3 |
`fontSize` (menimpa default; tidak ada ukuran di bawah 12 px):
```
xs:   ['0.75rem',  { lineHeight: '1rem' }]      // 12px minimum (caption)
sm:   ['0.875rem', { lineHeight: '1.25rem' }]   // 14px body
base: ['1rem',     { lineHeight: '1.5rem' }]    // 16px input mobile
lg:   ['1.125rem', { lineHeight: '1.75rem' }]
xl:   ['1.25rem',  { lineHeight: '1.75rem' }]   // h2
'2xl':['1.5rem',   { lineHeight: '2rem' }]      // h1
'3xl':['1.75rem',  { lineHeight: '2.25rem' }]   // display
```
**Larangan lewat lint** (ESLint `no-restricted-syntax` atau `eslint-plugin-tailwindcss`): nilai arbitrer `text-[<12px]` dan `text-[10px]`/`text-[11px]` (pola regex `text-\[(?:[0-9]|1[01])(?:\.\d+)?px\]`) serta `text-slate-500` untuk teks (kontras ~4,2) gagal CI; kelas ukuran hanya dari map di atas.

---

## 6. Aturan Responsif
Pendekatan mobile-first; target minimum **360 px**, desain menjaga reflow tanpa scroll horizontal hingga 320 px (SC 1.4.10).

| Breakpoint | Rentang | Perilaku |
|---|---|---|
| xs (default) | 360–639 | satu kolom; tabel -> kartu; dialog -> sheet penuh; navigasi -> tombol menu (drawer); banner dapat 3 baris; ringkasan harga (S01) lekat di bawah; beranda **default Daftar** (3D opsional lewat toggle) |
| sm | >=640 | form 2 kolom pada kelompok pendek; panel detail sistem kembali melayang di kanan (seperti `sm:right-8` sekarang) |
| md | >=768 | tabel penuh; sidebar Operator tetap; dialog tengah (maks 560 px) |
| lg | >=1024 | beranda memakai 3D secara bawaan; kartu lisensi 3 kolom |
| xl | >=1280 | kontainer maks 1200 px; rapat tabel penuh |

Aturan per elemen:
- **Tabel** (Pesanan, Pengguna, Audit, Sesi): di <768 px tiap baris menjadi kartu (judul = kolom utama, pasangan label:nilai); aksi baris = menu "Aksi" 44 px.
- **Dialog**: <640 px menjadi layar penuh dengan tombol aksi lekat di bawah; keyboard virtual tidak menutupi field fokus.
- **Bilah atas**: <768 px ringkas — logo, pemilih tenant (ikon + nama dipotong dengan elipsis dan `title` penuh), tombol menu; navigasi peran di drawer.
- **Beranda 3D di mobile**: kanvas dengan DPR dan jumlah partikel sesuai anggaran di S16; gestur seret/cubit memiliki padanan (SC 2.5.1) lewat Daftar; tidak menggunakan sensor gerak. Tampilan awal mengikuti presedensi di 7.1 (reduced-motion, lalu tanpa WebGL, lalu preferensi tersimpan, lalu breakpoint); `PerformanceMonitor`/`webglcontextlost` dan anggaran performa di S16.
- **Teks**: mendukung perbesaran 200% dan spasi teks SC 1.4.12 tanpa terpotong; tidak memakai tinggi tetap pada kartu berisi teks.
- **Input**: `inputmode` sesuai (email, numeric, tel); `autocomplete` benar; label tidak hanya placeholder.
- **Orientasi**: tidak mengunci portrait/landscape (SC 1.3.4).
- **Host Portal vs area Operator**: cara frontend membedakan keduanya (host/path terpisah) diputuskan di ADR S5 bersama keputusan satu SPA vs build terpisah.
- **Chip & banner**: membungkus baris; tidak memotong tanggal habis.
- **Pengujian**: 360x640, 390x844, 768x1024, 1280x800, 1920x1080; Chrome/Edge/Firefox 2 versi terakhir (NFR-017).
- **Batasan build** (bentuk SPA tunggal vs build terpisah diputuskan di ADR S5; desain hanya menetapkan batasan): (a) three.js/R3F/drei dimuat **hanya** pada rute Beranda lewat impor dinamis setelah probe WebGL lulus; tidak ada di rute lain; (b) **anggaran bundel awal** (JS gzip, usulan; verifikasi di S9) <= 150 KB untuk rute Console publik, Auth, dan Operator, <= 250 KB untuk rute Portal non-Beranda; (c) font self-host `font-display: swap`, subset Latin; (d) pustaka QR (S11) dimuat lazy hanya di S11; **pilihan pustaka final per ADR-0001/ADR-0012** (bukan lagi dependensi terbuka); (e) **`framer-motion` dibatasi pada Beranda** (chunk portal-home, bersama panel detail/scene); semua transisi lain (dialog, drawer, menu, toast, banner) memakai CSS (`transition`/`@keyframes`) dan menghormati `prefers-reduced-motion`; `TopNavigation` yang kini memakai `AnimatePresence` menggantinya dengan CSS di luar Beranda; (f) **CSRF**: klien membaca cookie **`__Host-XSRF-TOKEN`** dan mengirimnya sebagai header `X-XSRF-TOKEN` pada semua POST/PUT/PATCH/DELETE ber-cookie sesi; membaca ulang setelah login, MFA, atau perubahan status sesi (API §3.1); POST publik tanpa sesi tidak memerlukannya.

---

## 7. Review Aksesibilitas (WCAG 2.2 AA, NFR-016)
Ini review tingkat **desain**. Verifikasi pada UI jadi (manual keyboard + pembaca layar NVDA gratis + axe/Lighthouse lokal) dilakukan di S9 oleh qa-engineer. NFR-016 (PRD v1.1) kini mewajibkan **WCAG 2.2 AA**; butir baru 2.2 (bertanda +) karena itu **wajib**, bukan tambahan. Batas sesi absolut 12 jam diterima PRD sebagai pengecualian keamanan SC 2.2.1.

### 7.1 Scene 3D — persyaratan khusus
| Kebutuhan | Rancangan |
|---|---|
| Alternatif non-3D | **Daftar Sistem** berfungsi penuh (buka sistem, status, deskripsi). Pengalih tampilan "Universe | Daftar" memakai **`role="tablist"`** (dua `tab`, panah kiri/kanan, roving tabindex; **bukan** `aria-pressed`) dan selalu terlihat; pada mode Universe Daftar Sistem tetap tampil sebagai rail/drawer (S16), tidak tersembunyi. Preferensi disimpan di `localStorage` (non-sensitif). |
| Keyboard | Kanvas **tidak** menjadi tab-stop; kanvas diberi `role="img"` + `aria-label="Visualisasi 3D sistem Anda. Gunakan Daftar Sistem untuk membuka sistem."`. Semua interaksi lewat Daftar: Tab/Shift+Tab antar item; Enter/Spasi memilih (membuka panel detail & menyorot node di scene); Esc menutup panel; fokus kembali ke item. **Tidak ada pan kamera dengan panah** (dihapus dari v0.3; panah dipakai untuk navigasi daftar/tab). Kamera hanya dapat digerakkan lewat seret/cubit (OrbitControls) dan tombol Reset/zoom +/-, dan otomatis memfokus ke item terpilih. |
| Gestur | Seret-putar dan cubit-zoom (OrbitControls) bukan satu-satunya cara; tersedia tombol "Reset tampilan" (target >= 44 px) dan zoom +/-. (SC 2.5.1) |
| Reduced motion | `prefers-reduced-motion: reduce` -> orbit berhenti pada `initialAngle`, bintang/sparkle statis, tanpa `animate-ping`, panel detail memakai fade singkat tanpa geser, transisi kamera dimatikan; Daftar menjadi tampilan awal. |
| Jeda | Tombol "Jeda animasi" / "Putar animasi" (SC 2.2.2) untuk animasi >5 detik pada pengguna tanpa reduced-motion; keadaan disimpan. |
| Kedip | Tidak ada kedipan >3 kali/detik (SC 2.3.1); `ping` hanya pulsa lambat. |
| Fokus visual | Item Daftar terpilih menyorot node (cincin + label) — sorotan tidak hanya warna. |
| Kontras | Label node 3D (HTML overlay) memakai `text-primary` pada latar kaca; node di scene bersifat dekoratif karena ada padanan teks. |
| Presedensi tampilan awal | Urutan: (1) `prefers-reduced-motion: reduce` -> Daftar; (2) WebGL tidak tersedia -> Daftar; (3) preferensi tersimpan (`localStorage`); (4) breakpoint (< lg Daftar, >= lg Universe). Hanya menentukan tampilan **awal**; pengguna selalu dapat berpindah lewat tab. |
| Probe WebGL | Sebelum memasang `<Canvas>`: probe konteks WebGL pada canvas sementara (`failIfMajorPerformanceCaveat: true`); gagal -> Daftar + pesan "Tampilan 3D tidak tersedia di perangkat ini." Chunk three.js tidak diunduh bila probe gagal. |
| `webglcontextlost` | Pada event: `preventDefault()`, hentikan render, tampil pesan "Tampilan 3D terhenti" dan **beralih ke Daftar** otomatis dengan tombol "Muat ulang 3D"; pada `webglcontextrestored` atau tombol itu, pasang ulang kanvas. Pilihan/fokus daftar dipertahankan. |
| PerformanceMonitor (drei) | `onDecline` bila < 30 fps selama 3 detik -> turunkan `dpr` ke 1 dan kurangi Stars/Sparkles; bila masih menurun 3 detik berikutnya -> tawarkan Daftar (banner non-modal "Tampilan 3D berat di perangkat ini. [Beralih ke Daftar]"; bukan paksaan). |
| `frameloop` | `frameloop="demand"` saat tab tersembunyi (`document.hidden`) atau pengguna menekan Jeda; `invalidate()` pada pilihan, hover, atau perubahan kamera. Animasi orbit berhenti saat demand. |
| Pembaca layar | Pengumuman `aria-live="polite"` saat pilihan berubah ("Distribution Management System dipilih. Tombol Buka sistem tersedia."). |

### 7.2 Daftar periksa
| SC | Persyaratan | Respons rancangan | Status desain |
|---|---|---|---|
| 1.1.1 | Alternatif teks | Ikon dekoratif `aria-hidden`; ikon bermakna ada teks; QR MFA ada kunci manual; scene = Daftar | Lulus (rancangan) |
| 1.3.1 | Info & relasi | Heading hierarkis, `<th scope>`, `<caption>`, label terhubung `for`/`id`, grup radio `fieldset/legend`, daftar `ul` | Lulus; verifikasi implementasi |
| 1.3.2 | Urutan bermakna | Urutan DOM = urutan visual; kanvas di luar alur baca | Lulus |
| 1.3.4 | Orientasi | Tidak mengunci orientasi | Lulus |
| 1.3.5 | Tujuan input | `autocomplete`: `username`, `email`, `current-password`, `new-password`, `name`, `tel`, `organization`, `one-time-code`, `street-address` | Lulus |
| 1.4.1 | Bukan warna saja | Ikon+teks pada status, banner, meter slot, galat | Lulus |
| 1.4.3 | Kontras teks | Lihat 5.1; `slate-500` dilarang untuk teks | Lulus (rancangan); **temuan pada UI ada** |
| 1.4.4 | Ubah ukuran 200% | Unit rem; tanpa tinggi tetap | Lulus; uji |
| 1.4.5 | Gambar teks | Tidak ada | Lulus |
| 1.4.10 | Reflow 320 px | Satu kolom, tabel -> kartu | Lulus; uji |
| 1.4.11 | Kontras non-teks | Border input #64748B (4,2); fokus 2 px; ikon status; batas kartu bukan pembawa info | Lulus |
| 1.4.12 | Spasi teks | Tanpa kontainer tinggi tetap | Lulus; uji |
| 1.4.13 | Hover/fokus | Tooltip dapat ditutup, dapat dihover, tidak memuat info tunggal | Lulus |
| 2.1.1 | Keyboard | Semua fungsi (termasuk 3D lewat Daftar, menu akun, dialog) | Lulus; ubah `TopNavigation` (saat ini mouse-only) |
| 2.1.2 | Tanpa jebakan | Dialog: fokus terperangkap tetapi Esc keluar; kanvas bukan tab-stop | Lulus |
| 2.1.4 | Pintasan karakter | Tidak ada pintasan satu-karakter | Lulus |
| 2.2.1 | Waktu dapat diatur | Peringatan idle 2 menit + "Tetap masuk"; batas mutlak 12 jam diperingatkan (pengecualian keamanan diterima NFR-016); detail 3.0, FR-049 | Lulus |
| 2.2.2 | Jeda/henti/sembunyi | Tombol Jeda animasi; reduced-motion; toast tidak auto-hilang <8 dtk | Lulus |
| 2.3.1 | Ambang kedip | Tidak ada | Lulus |
| 2.4.1 | Lewati blok | Tautan "Lewati ke konten utama" | Lulus |
| 2.4.2 | Judul halaman | `<title>`: "{Layar} — {Perusahaan} — EBP" | Lulus |
| 2.4.3 | Urutan fokus | Logis; fokus dipindah ke judul/ringkasan galat saat rute/dialog berubah | Lulus |
| 2.4.4 | Tujuan tautan | Teks tautan bermakna ("Beli slot tambahan") | Lulus |
| 2.4.5 | Beragam cara | Navigasi + pencarian (daftar pengguna/pesanan) + sitemap konsisten | Lulus |
| 2.4.6 | Judul & label | Deskriptif | Lulus |
| 2.4.7 | Fokus terlihat | Cincin sky-300 2 px di semua kontrol (UI sekarang tidak punya gaya fokus kustom) | Lulus (rancangan) |
| 2.5.1 | Gestur penunjuk | Seret/cubit punya padanan tombol | Lulus |
| 2.5.2 | Pembatalan penunjuk | Aksi pada `click`/`up`, bukan `down` | Lulus |
| 2.5.3 | Label dalam nama | Nama aksesibel memuat teks yang terlihat | Lulus |
| 2.5.4 | Aktuasi gerak | Tidak ada | Lulus |
| 3.1.1 | Bahasa halaman | `<html lang="id">` | Lulus |
| 3.2.1/3.2.2 | Fokus/input tak mengubah konteks | Tidak ada pengiriman/pindah halaman otomatis (kode MFA tidak auto-submit; pemilih tenant butuh klik) | Lulus |
| 3.2.3/3.2.4 | Navigasi/identifikasi konsisten | Bilah atas & komponen konsisten antar halaman | Lulus |
| 3.3.1 | Identifikasi galat | Teks galat jelas + ringkasan | Lulus |
| 3.3.2 | Label/instruksi | Label permanen, bantuan format ("min. 12 karakter") | Lulus |
| 3.3.3 | Saran galat | Pesan menyarankan perbaikan | Lulus |
| 3.3.4 | Pencegahan galat (hukum/keuangan/data) | Pembelian & pengajuan: ringkasan + konfirmasi; hapus pengguna & konfirmasi pesanan: dialog dampak; angkat Super Admin: autentikasi ulang; Operator tolak/konfirmasi: dialog | Lulus |
| 4.1.1/4.1.2 | Parsing / Nama, peran, nilai | Komponen native bila mungkin; ARIA seperlunya (`aria-expanded`, `aria-current`, `aria-sort`, `aria-disabled`) | Lulus; uji |
| 4.1.3 | Pesan status | `role=status` untuk toast/hasil; `role=alert` untuk galat; pengumuman pindah tenant & hasil pencarian | Lulus |
| + 2.4.11 (2.2) | Fokus tidak tertutup | Bilah atas/banner lekat tidak menutupi fokus (scroll-padding) | Wajib (2.2) |
| + 3.2.6 (2.2) | Bantuan konsisten | Tautan bantuan/kontak ("Hubungi Operator EBP", "Hubungi Admin teknis EBP") di posisi relatif sama pada S10, S13, S24 | Wajib (2.2) |
| + 2.5.7 (2.2) | Gerakan menyeret | Seret kamera 3D punya padanan tombol | Wajib (2.2) |
| + 2.5.8 (2.2) | Ukuran target | >=24 px (dirancang 44 px mobile) | Wajib (2.2) |
| + 3.3.7 (2.2) | Entri berulang | Email/kode undangan terisi otomatis; pilihan tenant tidak diminta ulang | Wajib (2.2) |
| + 3.3.8 (2.2) | Autentikasi aksesibel | Tempel & manajer password diizinkan; TOTP tanpa tes kognitif; anti-bot self-hosted tidak boleh berupa CAPTCHA gambar/tes kognitif (masih terbuka, §9.1 T-17) | Wajib (2.2) |

Hasil review: **tidak ada pelanggaran WCAG 2.2 AA pada tingkat rancangan, dengan syarat butir bertanda "uji/temuan" diverifikasi pada implementasi**; temuan terhadap UI yang ada (slate-500 10 px, menu mouse-only, tanpa fokus kustom, tanpa reduced-motion, tanpa alternatif keyboard untuk 3D, teks Inggris) dicatat di 5.5.

---

## 8. Traceability — Layar -> FR

### 8.1 Layar -> FR
| Layar | FR / NFR |
|---|---|
| S01 Pembelian | FR-001, FR-002, NFR-015, NFR-022 |
| S02 Konfirmasi pesanan | FR-002, FR-015, FR-016 |
| S03 Operator: daftar pesanan | FR-003, FR-014, FR-016, FR-047 |
| S04 Operator: konfirmasi/tolak | FR-003, FR-004, FR-008 |
| S05 Operator: daftar harga | FR-013, FR-046 |
| S06 Operator: lisensi tenant | FR-011 (sisi Operator, §5.1), FR-060 |
| S07 Operator: nonaktifkan, mulai pemulihan akun/MFA, antrian persetujuan kedua | FR-010, FR-045 (v1.3), FR-042 |
| S08 Operator: log audit | FR-042 |
| S10 Login (+varian Operator) | FR-020, FR-014, FR-045, NFR-003 |
| S11 MFA pendaftaran | FR-026, FR-024, FR-045 |
| S12 MFA verifikasi | FR-026 |
| S13 Kode pemulihan & jalur MFA hilang | FR-026, FR-045 |
| S14 Pemilih & pengalih tenant | FR-028, FR-012, FR-061, FR-047 |
| S15 Login untuk sistem | FR-022, FR-023 (a–d) |
| S16 Beranda (universe) | FR-021, FR-022, FR-012, FR-028, FR-038, FR-049, FR-050, FR-053 (status Hanya baca) |
| S17 Lisensi | FR-011, FR-012, FR-007, FR-009, FR-016, FR-047 |
| S18 Pengajuan slot/sistem/perpanjangan | FR-005, FR-006, FR-007, FR-008, FR-016 |
| S19 Daftar pengguna | FR-030, FR-039, FR-040, FR-041, FR-043, FR-047, FR-061 |
| S20 Undang pengguna | FR-030, FR-031, FR-032, FR-018, FR-050, FR-061 |
| S21 Undangan tertunda | FR-034, FR-035, FR-018, FR-043, FR-010 |
| S22 Detail & editor penugasan | FR-021, FR-019, FR-036, FR-037, FR-038, FR-050, FR-051, FR-052, FR-061 |
| S23 Dialog sensitif | FR-039, FR-040, FR-043, FR-019, FR-025 |
| S24 Status sinkronisasi | FR-050, FR-051, FR-052, FR-046 |
| S25 Pendaftaran dari undangan | FR-032, FR-033, FR-048, FR-010 |
| S26 Aktivasi + kirim ulang publik | FR-004, FR-017, FR-043 |
| S27 Lupa password | FR-024 |
| S28 Reset password | FR-024 |
| S29 Profil (+ aktivitas akun) | FR-025, FR-044, FR-048, FR-026, FR-024 |
| S30 Sesi saya | FR-027 |
| S31 Log audit | FR-042, FR-039, FR-060, FR-047 |
| S32 Hanya baca | FR-010, FR-012, FR-053 |
| S33 Konfirmasi email | FR-025 |
| S34 Halaman sistem | FR-027, FR-028, FR-060 |
| S35 Batalkan pemulihan akun (tautan email) + email pemberitahuan | FR-045 (v1.3), NFR-004, NFR-006 |
| S36 Tautan pemulihan — atur password baru | FR-045 (v1.3), FR-026, NFR-002 |
| 3.0.7 Panduan UX sistem terintegrasi (catatan, bukan layar EBP) | FR-023 (c), FR-027, FR-053 |

Total: **35 layar bernomor** (S01–S08, S10–S36; S09 sengaja dilewati agar blok Operator dan Auth rapi) ditambah pola global 3.0 dan komponen banner 3.0.1.

### 8.2 FR -> Layar (cek kelengkapan)
| FR | Layar | FR | Layar |
|---|---|---|---|
| FR-001 | S01 | FR-036 | S22 |
| FR-002 | S01, S02 | FR-037 | S22 |
| FR-003 | S03, S04 | FR-038 | S22, S16 (kosong) |
| FR-004 | S04, S26 | FR-039 | S19, S23, S31 |
| FR-015 | S02 (email saja, tanpa halaman status) | FR-044 | S29 |
| FR-016 | S02, S03, S17, S18 | FR-045 | S07, S13, S10 (varian Operator), S11, S35, S36 |
| FR-017 | S26 | FR-046 | S24, S05 (Admin teknis tanpa UI) |
| FR-018 | S20, S21 | FR-047 | S03, S14, S17, S19, S31 |
| FR-019 | S22, S23, S19 | FR-048 | S25, S29 |
| | | FR-049 | S16, 3.0 (peringatan idle) |
| FR-005 | S18 | FR-040 | S19, S23 |
| FR-006 | S18 | FR-041 | S19 (teks informasi); tidak ada UI di sistem |
| FR-007 | S17, S18 | FR-042 | S07, S08, S29, S31 |
| FR-008 | S04, S18 | FR-043 | S19, S21, S23, S26 |
| FR-009 | S17 (tidak ada aksi hapus), S04 | FR-050 | S20, S22, S24 |
| FR-010 | S32, S07, S17–S23, S25, S26, S29 | FR-051 | S22, S24 (status) |
| FR-011 | S17, S06 | FR-052 | S22, S24 |
| FR-012 | 3.0.1, S16, S17, S14 | FR-053 | S16 (chip Hanya baca), S32 |
| FR-013 | S05 | FR-054 | **tanpa UI** (registrasi sistem oleh Admin teknis, FR-046) |
| FR-014 | S03, S10 (path/host terpisah) | FR-055 | **tanpa UI** (aplikasi Driver/Helper; backend) |
| FR-020 | S10 | FR-060 | S06, S31, S34 (404 seragam) |
| FR-021 | S16, S22 | FR-061 | S14, S19, S20, S22 |
| FR-022 | S15, S16 | FR-062 | **tanpa UI** (isolasi data sistem; satu tenant per tampilan) |
| FR-023 | S15 | | |
| FR-024 | S27, S28, S11, S29 | | |
| FR-025 | S29, S33, S22 (teks), S23 | | |
| FR-026 | S11, S12, S13 | | |
| FR-027 | S30, S34 | | |
| FR-028 | S14, S16, S34 | | |
| FR-030 | S19, S20 | | |
| FR-031 | S20, S23, S17 | | |
| FR-032 | S25 | | |
| FR-033 | S25 | | |
| FR-034 | S21 | | |
| FR-035 | S21 | | |

Hasil: semua FR yang berwajah pengguna **tercakup** (termasuk FR-015..019 dan FR-044..049). FR tanpa layar langsung: FR-054, FR-055, FR-062 (kontrak/backend); Admin teknis EBP (FR-046) **tanpa UI** di M1 (prosedur operasional).

---

## 9. Temuan untuk product-analyst dan Review S3

### 9.1 Resolusi temuan v0.1 (PRD v1.1)
Desain tidak mengubah perilaku PRD. Tiap T-xx dari v0.1 ditandai **Selesai** (dengan FR dan layar yang menerapkannya) atau **Terbuka** (alasan).

| ID | Ringkasan temuan | Status | Resolusi / alasan | Layar |
|---|---|---|---|---|
| T-01 | Cara Operator mengidentifikasi akun untuk dinonaktifkan; cakupan; pemulihan | Selesai | FR-045: email persis, seluruh akun, respons netral, pemulihan oleh Operator setelah verifikasi identitas | S07 |
| T-02 | Reset password/MFA akun Operator | Selesai | FR-045/FR-014: dipulihkan Admin teknis di luar aplikasi | S10, S13 |
| T-03 | Jalur MFA hilang (perangkat + kode pemulihan) | Selesai | FR-045 | S13, S07 Tab B, S11 |
| T-04 | Instruksi pembayaran, halaman status, format nomor | Selesai | FR-015: lewat email saja; `EBP-YYYYMMDD-NNNN`; tanpa halaman status | S02 |
| T-05 | Nasib penugasan otomatis saat cabut Super Admin | Selesai (sebagian) | FR-019: dicabut seluruhnya, dialog memilih penugasan baru. **Terbuka kecil:** boleh tanpa pilihan? (lihat R-05) | S23, S22 |
| T-06 | Super Admin baru tanpa MFA | Selesai | FR-019: dihitung untuk "minimal 1", wajib MFA, sesi diakhiri | S19, S23 |
| T-07 | Batal/kirim ulang undangan saat hanya baca | Selesai | FR-010: batal diizinkan, kirim ulang ditolak | S21, S32 |
| T-08 | Pusat scene = ERP interaktif | Selesai | FR-049: inti EBP netral, ERP node orbit | S16 |
| T-09 | Siapa menjalankan sinkron penuh; persona teknis | Selesai | FR-046 + persona Admin teknis: **tanpa UI di M1** (prosedur operasional); Super Admin hanya melihat status | S24, §2.2 |
| T-10 | Nama tenant/penugasan di langkah 2 undangan | Selesai | FR-048 (risiko enumerasi pada pemegang tautan dirujuk ke security-engineer, bukan blokir UI) | S25 |
| T-11 | Siapa menambah sistem ke daftar harga | Selesai | FR-046: Admin teknis | S05 |
| T-12 | Paginasi/pencarian/ekspor | Selesai | FR-047: 25/halaman, cari nama/email, tanpa ekspor | S03, S17, S19, S29, S31 |
| T-13 | Kirim ulang aktivasi untuk pembeli tanpa sesi | Selesai | FR-017: tombol publik, respons seragam | S26 |
| T-14 | Ubah email ke email yang dipakai akun lain | Selesai | FR-048: pesan netral, tanpa email konfirmasi (catatan R-06) | S29 |
| T-15 | Log aktivitas akun | Selesai | FR-044 (Should) di Profil | S29 |
| T-16 | Idle warning dan batas 12 jam | Selesai | FR-049 + NFR-016 (pengecualian 2.2.1 diterima) | 3.0 |
| T-17 | Anti-bot aksesibel (NFR-022) | **Terbuka** | Jenis tantangan belum dipilih (ADR S5); harus tanpa CAPTCHA gambar (WCAG 2.2 SC 3.3.8) | S01 |
| T-18 | Rumus harga total (OQ-01) | **Terbuka** | OQ-01 masih terbuka (juga FR-015 rekening); wireframe memakai placeholder | S01, S18 |
| T-19 | Nama perusahaan ambigu | Selesai | FR-047: nama + kota/ID pendek | S14 |
| T-20 | Target WCAG | Selesai | NFR-016 = WCAG 2.2 AA; §7 diperbarui | §7 |
| T-21 | Pembatalan pesanan tertunda | Selesai | FR-016 (Super Admin); pembeli publik tidak membatalkan (kedaluwarsa 14 hari) | S17 |
| T-22 | Slot terpakai termasuk aktivasi ulang tertunda | Selesai | FR-011 | S17 |
| T-23 | Bahasa nama/deskripsi sistem | Selesai | FR-046/NFR-015: dari registrasi sistem | S16 |

### 9.2 Resolusi temuan v0.2 (PRD v1.2)
Semua **Selesai**. Terbuka tersisa hanya T-17 (anti-bot, ADR S5) dan T-18 (harga, OQ-01) di 9.1.
| ID | Status | Resolusi PRD v1.2 | Diterapkan di |
|---|---|---|---|
| R-03 | Selesai | Halaman login EBP per sistem; password + MFA selalu diketik ulang (final di ADR S5) | S15 |
| R-05 | Selesai | Dialog cabut Super Admin boleh dikosongkan | S23 |
| R-06 | Selesai | Pesan seragam "Bila email dapat dipakai, kami telah mengirim tautan konfirmasi" | S29, 4.1 |
| R-07 | Selesai | Pembatalan pesanan diizinkan saat hanya baca | S17, S32 |
| R-08 | Selesai | Status "Dibatalkan" resmi | S03, S17 |
| R-09 | Selesai | Kontak Operator dari konfigurasi; SOP verifikasi di S7 | S13 |
| R-10 | Selesai | Sesi terbatas: hanya ganti password, lalu daftar ulang MFA | S13 |
| R-11 | Selesai | Pemilik melihat login gagal dengan waktu dan IP | S29 |
| R-12 | Selesai | Banner semua anggota: "Perusahaan Anda sementara tanpa Super Admin — hubungi penjual EBP" | 3.0, 4.2 |

#### Teks asli temuan v0.2 (arsip; sudah digantikan tabel di atas)
| ID | Temuan | Usulan |
|---|---|---|
| R-03 | Kanal kredensial login-sistem (UF-15 langkah 2) belum ditetapkan; S15 mengasumsikan halaman login milik EBP. Bila password diketik di halaman sistem, sistem melihat plaintext walau tidak menyimpannya, dan MFA/pemilih tenant sulit ditampilkan. | ADR S5 memilih redirect ke halaman EBP (authorization-code); catat di FR-023 |
| R-05 | FR-019: dialog cabut Super Admin "meminta memilih penugasan baru" — boleh kosong? UF-29 juga membuka ini (T-18 flow). Desain: boleh kosong. | Konfirmasi |
| R-06 | FR-048 membuat pesan "Email ini tidak dapat dipakai" membocorkan keberadaan akun kepada pemilik akun yang sudah terautentikasi ulang (+MFA); risiko rendah tetapi bertentangan dengan semangat anti-enumerasi. | Konfirmasi security-engineer; alternatif: respons seragam "kami mengirim tautan" tanpa email |
| R-07 | FR-010 tidak mencantumkan **batalkan pesanan tertunda** pada daftar izin, sementara SYSTEM-FLOW UF-19/UF-26 mengizinkannya. | Samakan PRD FR-010 dengan UF-19 |
| R-08 | Status pesanan **Dibatalkan** belum ada di PRD §9 FR-002/FR-016 (hanya 4 status); S03/S17 memakainya. | Tambahkan ke PRD |
| R-09 | FR-045: "Operator memulihkan MFA" — kontak Operator yang ditampilkan di S13 (alamat/nomor) belum ditetapkan; verifikasi identitas "di luar aplikasi" butuh prosedur tertulis (siapa, bukti apa). | Tetapkan kontak (konfigurasi) dan SOP verifikasi |
| R-10 | Setelah pemulihan: layar "wajib ganti password" tanpa token (sesi terbatas) belum didefinisikan di FR-045/UF-27 (hanya "wajib mengganti"). | Konfirmasi mekanisme; S13 mengasumsikan sesi terbatas |
| R-11 | Aktivitas akun (FR-044) mencakup "login" tenant-agnostik; apakah login gagal dari IP lain boleh ditampilkan ke pemilik (informasi sensitif)? | Konfirmasi |
| R-12 | Tenant sementara tanpa Super Admin (FR-045): pengguna biasa tidak diberi tahu; Beranda tidak menampilkan apa pun. Apakah perlu banner/info "Hubungi penjual EBP"? | Konfirmasi |

### 9.3 Arsip teks temuan v0.1 (rujukan historis saja; seluruh asumsi di tabel ini sudah digantikan 9.1/PRD v1.1 dan **tidak berlaku**)
| ID | Temuan | FR | Asumsi di wireframe | Usulan |
|---|---|---|---|---|
| T-01 | Operator wajib dapat menonaktifkan akun karena insiden tetapi **tidak boleh melihat pengguna** (§5.1, FR-010, FR-060). Cara mengidentifikasi akun (email persis? ID akun?), dan apakah pencarian membocorkan keberadaan akun ke Operator, tidak diatur. Tidak ada juga aturan **mengaktifkan kembali** akun yang dinonaktifkan Operator (siapa, kapan) dan apa efeknya pada slot/keanggotaan per tenant. | FR-010, FR-042 | S07: cari berdasarkan email persis, hasil hanya nama + email tersamarkan, pesan netral bila tak ditemukan | Tetapkan prosedur identifikasi, cakupan (satu akun lintas semua tenant?), dan jalur pemulihan |
| T-02 | Reset password Operator: FR-024 hanya untuk "Super Admin dan pengguna web". Operator tanpa jalur reset dan jalur kehilangan MFA. | FR-014, FR-024, FR-026 | Login Operator tanpa tautan lupa password | Tetapkan prosedur di luar aplikasi atau izinkan reset + MFA ulang oleh admin teknis |
| T-03 | **Kehilangan perangkat MFA dan kode pemulihan** (terutama Super Admin tunggal) tidak ada jalur pemulihan. Jumlah kode pemulihan juga tidak ditetapkan. | FR-026, FR-040 | S13 hanya menyebut "tidak dapat mengakses"; 10 kode diasumsikan | Putuskan prosedur (Super Admin lain mereset MFA? verifikasi manual Operator?) dan jumlah kode |
| T-04 | **Instruksi pembayaran**: PRD tidak menyatakan di mana pembeli mendapat rekening/instruksi, bukti transfer, atau bagaimana Operator mencocokkan pembayaran selain "nomor referensi". Juga apakah ada halaman status pesanan publik atau hanya email. | FR-001, FR-002, FR-003 | S02 menyebut "instruksi di email"; tanpa halaman status publik | Tetapkan isi email/instruksi pembayaran dan format nomor pesanan |
| T-05 | Setelah **cabut Super Admin**, nasib penugasan otomatis ke semua sistem (FR-021) tidak ditentukan: dihapus semua, dipertahankan dengan role Super Admin sistem, atau Super Admin memilih? Begitu juga saat sistem baru berlisensi: apakah penugasan Super Admin otomatis dibuat untuk Super Admin yang ada. | FR-021, FR-040 | S23: dialog cabut menampilkan pilihan penugasan (belum dipastikan) | Tetapkan aturan; usul: cabut -> penugasan Super Admin otomatis dicabut dan Super Admin memilih penugasan baru di dialog |
| T-06 | Super Admin yang baru diangkat **belum punya MFA**: apakah tetap dihitung untuk aturan "minimal 1 Super Admin" dan dapat bertindak sebelum MFA aktif? Sesi aktifnya? | FR-026, FR-040 | Lencana "MFA belum aktif" di S19; dihitung sebagai Super Admin; wajib daftar MFA saat login berikutnya (FR-026 "sebelum dapat memakai fitur apa pun") | Konfirmasi |
| T-07 | FR-010 tidak menyebut apakah **batalkan undangan tertunda** dan **kirim ulang undangan** saat hanya baca diizinkan (membebaskan slot tidak berbahaya). Daftar "Ditolak" menyebut "undangan baru", bukan pembatalan/kirim ulang. | FR-010, FR-034 | S21: keduanya ditolak (paling ketat) | Tetapkan; usul: batal diizinkan, kirim ulang ditolak |
| T-08 | Node **pusat** scene saat ini = ERP interaktif (`ERP_NODE`). Bila pengguna/tenant tidak punya ERP, pusat harus apa? | FR-021, G-01 | Pusat = inti EBP non-interaktif; ERP menjadi node orbit biasa | Konfirmasi keputusan produk/pemilik portal |
| T-09 | **Sinkronisasi penuh** (FR-052): siapa yang boleh memicu — Super Admin atau Operator teknis? "Operator teknis" tidak ada di §5.1/persona. Halaman pemantauan antrian gagal & registrasi/rotasi kredensial sistem (FR-054) tidak punya pengguna/UI yang ditetapkan. | FR-052, FR-054 | S24: tombol "Sinkron penuh" opsional bagi S, antrian gagal -> "Hubungi Operator teknis" | Tetapkan persona & layar (atau konfirmasi tanpa UI, lewat CLI) |
| T-10 | Halaman undangan: boleh menampilkan **nama tenant pengundang dan sistem/role yang ditugaskan**? FR-033 hanya melarang info tenant lain; tampilan awal harus identik, jadi info ini hanya di langkah 2. Juga langkah 2 yang berbeda (akun baru vs lama) hanya terlihat oleh pemegang tautan — risiko enumerasi diterima? | FR-033 | Nama tenant & penugasan di langkah 2 | Konfirmasi dengan security-engineer |
| T-11 | Pendaftaran sistem baru dan **katalog harga per sistem**: Operator menampilkan harga per sistem tetapi siapa yang menambah sistem ke daftar harga? NFR-020 menyiratkan registrasi tanpa mengubah portal, namun tanpa pemilik/UI. | FR-013, FR-054 | S05 hanya mengubah harga sistem yang sudah terdaftar | Tetapkan |
| T-12 | **Paginasi, pencarian, ekspor** daftar pengguna/pesanan/audit tidak diatur (seat sampai 100 -> 700 slot). | FR-011, FR-042 | 25/halaman sisi server; cari nama/email; **tanpa ekspor** | Konfirmasi kebutuhan ekspor audit dan batas |
| T-13 | **Kirim ulang aktivasi pembeli**: pembeli yang tautannya kedaluwarsa belum bisa login, sedangkan FR-004 menyebut "Super Admin dapat meminta" (pembeli = satu-satunya Super Admin). Siapa yang menekan kirim ulang, di layar mana? Padahal FR-010 menyebutnya sebagai aksi pembeli. | FR-004, FR-010 | S26 menyediakan tautan "Kirim ulang aktivasi" untuk pembeli (memakai email pada tautan lama, respons seragam) | Tetapkan jalur (halaman publik dengan respons seragam) |
| T-14 | Ubah email sendiri ke email yang sudah dipakai akun lain: perilaku tidak diatur (konflik vs anti-enumerasi). | FR-025 | Pesan netral "Email ini tidak dapat dipakai"; bila email baru dipakai akun lain, tidak ada email konfirmasi | Konfirmasi |
| T-15 | Log aktivitas **tingkat akun** (FR-042) hanya terlihat pemilik, tetapi §5.1 menandai "Lihat log audit" pengguna web "—" dan tidak ada FR tampilan. | FR-042 | S30 tab "Aktivitas akun" | Tambahkan ke PRD sebagai kebutuhan pengguna (FR/Should) atau hapus |
| T-16 | Peringatan sesi idle (FR-027): "aktivitas" apakah termasuk klik "Tetap masuk"? Batas mutlak 12 jam melanggar SC 2.2.1 secara teknis (diterima sebagai pengecualian keamanan, perlu dicatat). | FR-027, NFR-016 | Dialog peringatan 2 menit; "Tetap masuk" memperpanjang idle | Konfirmasi |
| T-17 | **Anti-bot self-hosted** (NFR-022) harus memenuhi WCAG (hindari CAPTCHA gambar). Jenis tantangan belum dipilih. | NFR-022, NFR-016 | Placeholder "verifikasi anti-bot" tanpa bentuk visual | Pilih proof-of-work/honeypot atau tantangan aksesibel di S5 |
| T-18 | **Harga**: OQ-01 belum dijawab — rumus total FR-001 (per sistem x seat? per slot?) tak pasti; wireframe S01/S18 tak bisa menampilkan rincian final. | FR-001, FR-008, OQ-01 | Tabel rincian generik | Jawab OQ-01 sebelum S8; rinci rumus tampilan |
| T-19 | **Nama perusahaan ambigu** pada pemilih tenant bila dua tenant bernama sama; serta batas panjang. | FR-028 | Nama + peran + status | Tambahkan pembeda (kota/ID pendek) |
| T-20 | NFR-016 menyebut WCAG 2.1 AA, kerangka kerja agen memakai 2.2 AA. Desain memakai 2.1 AA wajib + butir 2.2 murah. | NFR-016 | Seperti di 7.2 | Konfirmasi target |
| T-21 | **Pesanan tertunda** saat pembeli kehabisan 14 hari: pembeli tak punya cara membatalkan atau melacak; Super Admin juga tak punya pembatalan pesanan slot/sistem tertunda (hanya menunggu kedaluwarsa atau Operator menolak). | FR-002, FR-005–007 | Tanpa tombol batalkan pesanan | Tetapkan apakah perlu |
| T-22 | **Slot terpakai** ditampilkan "aktif + undangan tertunda" (FR-011); aktivasi ulang tertunda (FR-043) juga memakai slot sehingga perlu masuk ke hitungan tampilan. | FR-011, FR-043 | S17 menyebut ketiganya | Konfirmasi |
| T-23 | UI portal sekarang berbahasa Inggris dan teks status "mockup only"; data `systems.ts` (nama/deskripsi/kategori) berbahasa Inggris. NFR-015 mewajibkan Indonesia: siapa pemilik terjemahan deskripsi sistem terdaftar (registrasi FR-054)? | NFR-015 | Deskripsi diterjemahkan oleh pemilik sistem | Tetapkan kolom bahasa pada registrasi sistem |

### 9.4 Review S3 (ui-ux-designer)
Silang-periksa layar terhadap UF di SYSTEM-FLOW v0.2 (SYSTEM-FLOW **tidak diubah** oleh dokumen ini; arsitek sedang memperbarui ke v0.3). Status: **Selesai** = layar dan UF sejalan; **Terbuka** = menunggu pembaruan SYSTEM-FLOW v0.3 (keputusan PRD v1.2 sudah diterapkan di UI, sehingga butir "Terbuka" berikut kini hanya tinggal penyelarasan dokumen flow: baris 2, 10, 11, 13, 15, 17, 21, 25 = R-03/05/07/08/10/12 sudah final di PRD).

| # | UF | Layar | Pemeriksaan | Status |
|---|---|---|---|---|
| 1 | UF-01 | S01, S02 | Nomor `EBP-YYYYMMDD-NNNN`, tanpa halaman status, respons identik, anti-bot, batas laju — sejalan | Selesai |
| 2 | UF-02 | S03, S04 | Konfirmasi atomik, referensi unik, penolakan catatan — sejalan; status **Dibatalkan** resmi (PRD v1.2, ST-01 v0.3) | Selesai (v0.3) |
| 3 | UF-03 | S26 | Tampilan awal sama, akun lama login, kirim ulang publik seragam — sejalan | Selesai |
| 4 | UF-04/05 | S17, S18 | Prorata, perpanjangan ganda ditolak, kedaluwarsa pesanan — sejalan. UF-04/05 tidak menyebut pembatalan pesanan di langkahnya (hanya UF-26): UI menaruh tombol di S17 | Selesai |
| 5 | UF-06 | S20 | Cabang aktif/dihapus/tertunda/aktivasi ulang (FR-018) — sejalan | Selesai |
| 6 | UF-07/08 | S25 | Langkah 1 identik, langkah 2 ditentukan server, sesi akun lain ditolak — sejalan | Selesai |
| 7 | UF-09/28 | S21 | Batal aktif saat hanya baca, kirim ulang ditolak, slot tetap 1 — sejalan dengan FR-010 | Selesai |
| 8 | UF-10 | S22 | Penugasan otomatis tak dapat diubah per baris (UF-29) — sejalan | Selesai |
| 9 | UF-11/12 | S23, S19 | Dampak hapus, slot 5->4, aktifkan kembali dengan pilih penugasan saat kirim — sejalan | Selesai |
| 10 | UF-13/29 | S23 | Dialog cabut memilih penugasan baru: UI mengizinkan kosong; UF-13/UF-29 v0.3 menyatakan dialog boleh dikosongkan | Selesai (v0.3) |
| 11 | UF-29 | S22, S24 | Kode role "Super Admin" katalog dihapus (penugasan otomatis jadi "perlu ditinjau"?) UF-22/UF-29 v0.3: kode "Super Admin" wajib ada di katalog, sehingga penugasan otomatis tidak pernah "perlu ditinjau"; tidak perlu perilaku UI | Selesai (v0.3) |
| 12 | UF-14 | S10–S14, 3.0 | Idle warning 2 menit, pemilih tenant dengan pembeda, MFA wajib — sejalan | Selesai |
| 13 | UF-15 | S15 | Kanal kredensial kini halaman login EBP dengan password+MFA diketik ulang (UF-15 v0.3) — sejalan. **Sisa:** UF-15 langkah 4 hanya "menerapkan MFA"; pendaftaran MFA bagi Super Admin yang belum punya MFA saat login via sistem belum dijabarkan (S15 mengasumsikan diarahkan ke S11 di EBP) | Selesai di sisi UI (v0.4: 3.0.2 — redirect S11 lalu kembali ke S15); UF-15 perlu menjabarkan hal yang sama |
| 14 | UF-16/17 | S27–S29, S33 | Reset seragam, ubah email, FR-044 di profil — sejalan | Selesai |
| 15 | UF-17/UF-27 | S29, S13 | UF-27 v0.3 langkah 4: sesi terbatas (ganti password lalu daftar ulang MFA) — sejalan dengan S13 | Selesai (v0.3) |
| 16 | UF-18 | 3.0.1, S16, S17 | Hitungan hari kalender, tombol perpanjang S saja — sejalan | Selesai |
| 17 | UF-19 | S32 | Daftar izin/ditolak sejalan dengan tabel S32; UF-19 v0.3 mengizinkan "batalkan pesanan tertunda" (status Dibatalkan) — sejalan dengan S17/S32 | Selesai (v0.3) |
| 18 | UF-20 | S07 | Email persis, seluruh akun, alasan, respons netral — sejalan | Selesai |
| 19 | UF-27 | S07 Tab B, S13 | "Pulihkan akun dan/atau MFA" diterapkan sebagai dua kotak pada S07; MFA reset untuk akun Aktif — sejalan (draf awal UI membatasi Tab B pada akun nonaktif; sudah diperbaiki) | Selesai |
| 20 | UF-21/30 | S24, S05 | Super Admin hanya melihat status; Admin teknis tanpa UI; antrian gagal -> "Hubungi Admin teknis EBP" — sejalan | Selesai |
| 21 | UF-22 | S22, S24 | "Perlu ditinjau" ditampilkan sebagai lencana + tautan Tinjau; UF-22 v0.3: notifikasi ke semua Super Admin lewat lencana di daftar pengguna + email — sejalan dengan S19 | Selesai (v0.3) |
| 22 | UF-23 | S05 | Harga hanya untuk pengajuan baru — sejalan | Selesai |
| 23 | UF-24/26 | S17, S19, S31 | Paginasi 25/halaman tanpa ekspor; Dibatalkan — sejalan | Selesai |
| 24 | UF-25 | — | Tanpa UI (Admin teknis); UI hanya menerima nama/deskripsi Bahasa Indonesia dari registrasi | Selesai |
| 25 | UF-20 / UF-13 | S23, S19 | Tenant sementara tanpa Super Admin (FR-045): flow mencatat pengecualian, UF-20 v0.3 menambah banner "tenant tanpa Super Admin" untuk pengguna tenant — sejalan dengan banner di 3.0 | Selesai (v0.3) |

**Cacat flow yang ditemukan (untuk arsitek/koordinator; SYSTEM-FLOW tidak diubah):**
1. UF-15 langkah 2 membiarkan kanal kredensial terbuka; perlu keputusan ADR agar password tidak diketik di halaman sistem (R-03).
2. UF-19 dan UF-26 mengizinkan pembatalan pesanan saat hanya baca, FR-010 PRD tidak mencantumkannya (R-07); status Dibatalkan belum di PRD (R-08).
3. UF-29 langkah 3 dan failure path (role "Super Admin" katalog dihapus) tetap terbuka; membuat UI S23/S22 bersandar pada asumsi (R-05).
4. UF-27 tidak mendefinisikan mekanisme "wajib ganti password" pasca-pemulihan (R-10) dan kanal kontak/SOP verifikasi identitas (R-09).
5. UF-22 tidak menetapkan kanal notifikasi "perlu ditinjau" (R-12).

### 9.5 Review Gate S4 oleh frontend-engineer (v0.3: PASS WITH CHANGES) — resolusi v0.4
| # | Butir review | Status | Diterapkan di |
|---|---|---|---|
| 1 | BLOCKER: daftar tersembunyi di Universe; fokus dicuri | Selesai | S16 (rail/drawer terlihat, cincin fokus, memilih tidak memindahkan fokus), 7.1 |
| 2 | `setCenterId` pada pilihan; anggaran performa (fps, Stars, Sparkles, DPR) | Selesai | S16 (pilihan hanya fokus kamera + sorot; anggaran) |
| 3 | PerformanceMonitor, probe WebGL, context lost, frameloop demand, presedensi tampilan awal | Selesai | 7.1, §6 |
| 4 | Matriks status auth/route guard, allow-list return-to, Super Admin tanpa MFA via sistem (baris 13) | Selesai | 3.0.2; §9.4 baris 13 tertutup |
| 5 | Batasan build (three.js hanya Beranda, anggaran bundel; bentuk build di ADR S5) | Selesai | §6 Batasan build |
| 6 | Timer idle/12 jam dari stempel server, definisi aktivitas, BroadcastChannel, sumber nilai tunggal | Selesai | 3.0.3, 3.0 (baris idle) |
| 7 | Token formatter lokal; contoh tidak konsisten diperbaiki | Selesai | 5.6, contoh S03/S17/S21/S24/S29/S30/S31 |
| 8 | Pemetaan Tailwind, danger-text/solid, token banner, fontSize, larangan `text-[10px]` | Selesai | 5.7 |
| 9 | Asumsi field API ditandai | Selesai | 3.0.6, S12, S13, S22, S24 |
| 10 | Sumber kontak Operator diputuskan di S5 | Selesai | S13, 3.0.6 |
| 11 | Pola validasi tunggal S25/S28 | Selesai | 3.0.5, S25, S28 |
| 12 | Inventaris komponen lengkap (termasuk QR sebagai dependensi baru) | Selesai | 5.4 |
| 13 | Satu perilaku `aria-disabled`; banner tidak terpotong (200%/SC 1.4.12); sticky non-aktif di viewport pendek | Selesai | S32, 3.0.1 |
| 14 | tablist vs aria-pressed; pan panah dihapus; deep-link tab pakai query | Selesai | 7.1, S19 |
| 15 | Polling status lisensi 60 detik, termasuk saat pindah tenant | Selesai | 3.0.4 |

## 10. Serah Terima
- **frontend-engineer**: wireframe (3), token & komponen (5), aturan responsif (6), perilaku scene 3D (7.1; `ERP_NODE` dihapus, pusat = inti EBP); token file perlu review bersama sebelum penerapan.
- **qa-engineer**: daftar periksa a11y WCAG 2.2 AA (7.2), skenario hanya baca (S32), pesan generik (4.1), batas responsif (6).
- **product-analyst**: §9.2 (R-03..R-12) dan T-17/T-18 yang masih terbuka.
- **security-engineer**: R-03, R-06, R-11, T-17.
- **system-architect**: §9.4 (cacat flow 1–5).

## 11. Change Log
| Version | Date | Author | Change |
|---|---|---|---|
| 0.1 | 2026-12-09 | ui-ux-designer | Draf awal dari PRD-0001 v1.0; SYSTEM-FLOW belum tersedia. |
| 0.5 | 2026-12-09 | ui-ux-designer | Selaras PRD v1.3 (FR-045 diperkeras, OD-8), API-SPEC v0.3, ADR-0001/0005/0006/0012: S07 mulai pemulihan dengan catatan wajib, status `recovery_cooling` + hitung mundur, antrian persetujuan Operator kedua (Operator sama tidak dapat menyetujui sendiri); layar baru S35 (batalkan pemulihan dari email pemberitahuan ke pemilik + semua Super Admin) dan S36 (tautan pemulihan, menyatakan baru dapat dipakai setelah masa tunggu 24 jam); S13: password lama langsung tidak berlaku dan tautan hanya ke email terdaftar; 3.0.7 panduan sesi sistem fail closed dan idle 30 menit; microcopy 4.2; §8 traceability (S35, S36); penyelarasan §5/§6: cookie `__Host-XSRF-TOKEN`, `framer-motion` hanya di Beranda, pustaka QR mengikuti ADR-0001/0012 (bukan dependensi terbuka). |
| 0.4 | 2026-12-09 | ui-ux-designer | Menanggapi Gate S4 review frontend-engineer (PASS WITH CHANGES), 15 butir Selesai (§9.5): daftar sistem terlihat di Universe + pilihan tanpa pindah fokus/tanpa `setCenterId` + anggaran performa (S16); fallback WebGL/PerformanceMonitor/frameloop/presedensi (7.1, §6); matriks route guard + allow-list + Super Admin tanpa MFA via sistem (3.0.2, menutup §9.4 baris 13); timer sesi stempel server + BroadcastChannel (3.0.3); polling lisensi 60 dtk (3.0.4); pola validasi password (3.0.5); asumsi field API (3.0.6); token format lokal (5.6); pemetaan Tailwind/fontSize/lint (5.7); inventaris komponen lengkap (5.4); satu perilaku aria-disabled, banner anti-terpotong, sticky bersyarat (S32, 3.0.1); tablist + deep-link query (7.1, S19); batasan build (§6). |
| 0.3 | 2026-12-09 | ui-ux-designer | (Re-check §9.4 terhadap SYSTEM-FLOW v0.3: baris 2, 10, 11, 15, 17, 21, 25 Selesai; baris 13 tetap Terbuka hanya untuk pendaftaran MFA saat login-sistem di UF-15; tanpa kenaikan versi.) Selaras PRD v1.2: R-03..R-12 Selesai (S15 halaman login EBP per sistem dengan password+MFA diketik ulang; S13 kontak dari konfigurasi + sesi terbatas ganti password; S23 cabut Super Admin boleh kosong; S29 pesan ubah email seragam dan login gagal + IP tampil; S17/S32 pembatalan pesanan saat hanya baca, status Dibatalkan resmi; banner tenant tanpa Super Admin di 3.0 dan 4.2). Terbuka tersisa: T-17, T-18. |
| 0.2 | 2026-12-09 | ui-ux-designer | Selaras PRD v1.1 (FR-015..019, FR-044..049, FR-010/011/023/051/053, NFR-016 = WCAG 2.2 AA, persona Admin teknis) dan keputusan user: S07 nonaktifkan/pulihkan akun & MFA (email persis, seluruh akun); jalur MFA hilang (S13); kirim ulang aktivasi publik (S26); hanya baca: batal diizinkan, kirim ulang ditolak (S21, S32); dialog cabut Super Admin (S23); batalkan pesanan (S17); aktivitas akun pindah ke Profil (S29, S30); paginasi tanpa ekspor dan pembeda tenant (S14, S19, S31); pusat 3D netral (S16); peringatan idle (3.0); Admin teknis tanpa UI di M1; §7 ke WCAG 2.2; §8 traceability FR-015..019/044..049; §9 menjadi tabel resolusi + Review S3 terhadap SYSTEM-FLOW v0.2. |
| 0.4a | 2026-12-09 | product-analyst (koordinator) | Sisa catatan minor verifikasi frontend: DPR mobile di §6 merujuk S16; penentuan host Portal vs Operator dicatat untuk ADR S5. Verifikasi frontend-engineer atas v0.4: **PASS**. |
| approved | 2026-12-09 | ui-ux-designer | Gate S4 disetujui (APR-0004) |
