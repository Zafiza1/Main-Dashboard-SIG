# Project Brief: EBP Portal — Lisensi Seat & Provisioning Pengguna per Sistem

| Field | Value |
|---|---|
| Stage | 1 — Discovery & Brainstorming |
| Version | 0.4 |
| Author | product-analyst |
| Status | Draft |
| Approval | [APR-0001](../approvals/APR-0001.md) (Pending) |
| Sumber | Penjelasan konsep dari user (2026-12-09) + jawaban open questions putaran 1–3 (2026-12-09); pembahasan lanjutan dengan atasan menyusul |

## 1. Problem
Main_Dashboard ("SIG Central Portal") adalah portal **EBP (Enterprise Business Planning)** yang
menjadi pintu masuk ke semua sistem yang sedang/akan dikembangkan (ERP, DMS, Warehouse,
Asset Tracker, dst.). Portal ini akan **dijual sebagai produk** ke banyak perusahaan; tahap uji coba
dipakai oleh **PT SIG** dan **PT CDO**.

Saat ini portal hanya menampilkan daftar sistem statis (`src/data/systems.ts`) tanpa:
- konsep **lisensi** — semua sistem selalu tampil, tidak tergantung apa yang dibeli;
- **identitas & pengguna** — tidak ada login, Super Admin, atau pendaftaran pengguna;
- **kuota pengguna** — tidak ada batas jumlah pengguna sesuai lisensi;
- **penugasan role per sistem** — setiap sistem (mis. DMS) mengelola user & role-nya sendiri secara terpisah.

Akibatnya tidak ada satu tempat untuk mengontrol perusahaan mana memakai sistem apa, siapa boleh
masuk ke sistem apa dengan role apa, dan berapa banyak pengguna yang sesuai lisensi.

## 2. Goals & Success Metrics
| Goal | Metric | Target | How measured |
|---|---|---|---|
| Portal hanya menampilkan sistem yang dilisensikan | Sistem tak berlisensi yang tampil/bisa dibuka | 0 | Uji E2E per kombinasi lisensi (1 sistem, 2 sistem, semua) |
| Kuota slot pengguna ditegakkan | Pendaftaran pengguna melebihi jumlah slot | Ditolak, 0 lolos | Uji batas kuota (termasuk Super Admin dihitung) |
| Pendaftaran user + role per sistem dari portal | User terdaftar di sistem tujuan dengan role yang dipilih Super Admin | 100% | Uji integrasi portal ↔ DMS |
| Data antar perusahaan terpisah | Data/pengguna perusahaan A terlihat oleh perusahaan B | 0 | Uji isolasi tenant (PT SIG vs PT CDO) |
| Lisensi kedaluwarsa ditegakkan | Aksi tulis (create/update/delete) setelah masa berlaku habis | 0 — hanya baca | Uji dengan tanggal kedaluwarsa (lisensi utama & slot tambahan) |
| Pengguna baru mendaftar lewat undangan | Pendaftaran dari link undangan tanpa mengetik ulang email & kode lisensi | 100% | Uji E2E undangan → registrasi |
| Pengguna hanya melihat sistem yang ditugaskan | Sistem tak ditugaskan yang tampil di portal pengguna | 0 | Uji E2E per pengguna |

## 3. Target Users
| Persona | Needs | Current workaround |
|---|---|---|
| **Perusahaan pelanggan** (uji coba: PT SIG, PT CDO) | Membeli lisensi sistem yang dibutuhkan, menambah slot sesuai kebutuhan | Belum ada |
| **Super Admin portal** (pengguna pertama yang mendaftar/masuk portal untuk perusahaannya) | Akses semua sistem yang dilisensikan; mendaftarkan & menghapus pengguna; menentukan role pengguna di tiap sistem; membeli slot tambahan | Belum ada — user dibuat manual di tiap sistem |
| **Pengguna terdaftar** | Login ke portal, melihat dan membuka hanya sistem yang ditugaskan ke dia, dengan satu akun untuk semua sistem | Akun & login terpisah di tiap sistem |
| **Pemilik sistem** (tim DMS, ERP, Asset Tracker, dst.) | Tetap mengatur role & permission di sistemnya sendiri | — |

## 4. Proposed Solution (high level)
Portal EBP memegang **lisensi**, **kuota slot** dan **daftar pengguna** per perusahaan; setiap sistem tetap memegang **role & permission**-nya sendiri.

### 4.1 Lisensi
1. **Per perusahaan (multi-tenant).** Setiap perusahaan punya lisensinya sendiri; data dan pengguna antar perusahaan terpisah.
2. **Sistem yang dibeli.** Lisensi mencakup sistem tertentu (mis. hanya ERP; ERP + DMS; atau semua).
3. **Masa berlaku 1 tahun.** Setelah habis (dan belum diperpanjang) **portal dan semua sistem** menjadi **hanya baca (read-only)** — termasuk Super Admin tidak bisa menambah/menghapus pengguna.
4. **Lisensi tidak bisa dihapus.** Yang bisa dihapus hanya pengguna yang memakai slot lisensi tersebut.

### 4.2 Seat & slot
1. **1 seat = 7 slot pengguna** (paket awal).
2. **1 pengguna = 1 slot**, berapa pun jumlah sistem tempat ia didaftarkan. Contoh: user A didaftarkan ke DMS, ERP dan Asset Tracker → tetap memakai **1 slot**.
3. **Super Admin ikut terhitung** dalam kuota (mis. 1 seat = Super Admin + 6 pengguna lain).
4. **Hapus pengguna.** Pengguna bisa dihapus dari lisensi (mis. resign); slotnya kembali tersedia untuk pengguna lain.
5. **Tambah slot per pengguna.** Jika semua slot terpakai, Super Admin membeli **slot sesuai kebutuhan** (mis. 1 atau 2 slot), tidak harus membeli 1 seat penuh (7 slot).
6. **Masa berlaku slot tambahan terpisah:** setiap slot tambahan berlaku 1 tahun **sejak tanggal pembeliannya**, tidak mengikuti tanggal lisensi utama. Contoh: lisensi utama dibeli 1 Jan 2027 (habis 1 Jan 2028); slot tambahan dibeli 1 Jun 2027 (habis 1 Jun 2028).

### 4.3 Portal & navigasi
1. **Super Admin** = pengguna pertama yang mendaftar/masuk portal untuk perusahaannya; dapat mengakses semua sistem yang dilisensikan.
2. **Portal mengikuti lisensi**: beli ERP saja → hanya ERP tampil; ERP + DMS → keduanya tampil; semua → semua tampil.
3. **Semua pengguna login ke portal.** Portal hanya menampilkan sistem yang **ditugaskan** ke pengguna tersebut (Super Admin: semua sistem berlisensi).
4. **Klik ikon → diarahkan ke sistem tersebut, lalu pengguna login di sistem itu.** Tidak ada SSO (login otomatis) di lingkup ini.
5. **Satu akun untuk semua sistem.** Email + password yang dibuat di portal sama di semua sistem; yang berbeda per sistem hanya role & permission.
6. **Reset password di portal.**

### 4.4 Pendaftaran pengguna & role
**Alur undangan:**
1. Super Admin mengundang pengguna: isi **email**, pilih sistem (mis. DMS) dan role per sistem → memakai 1 slot.
2. Portal mengirim **email undangan** berisi **kode lisensi** dan link pendaftaran.
3. Pengguna klik link → membuka halaman **pendaftaran di portal** dengan **email dan kode lisensi sudah terisi otomatis**.
4. Pengguna cukup mengisi **nama dan password** → akun aktif, dan sistem yang ditugaskan tampil di portalnya.

```
Super Admin ──undang (email + sistem + role)──► Portal ──email: kode lisensi + link──► Pengguna
Pengguna ──klik link──► Portal /daftar  [email ✓ otomatis] [kode ✓ otomatis] [nama] [password]
         ──► akun aktif ──► login portal ──► sistem yang ditugaskan
```

**Role:**
1. Super Admin mendaftarkan pengguna ke **satu atau beberapa sistem yang termasuk lisensi**, dan memilih role **per sistem**. Contoh: user A → **DMS: Admin**, **ERP: Manager**.
2. **Role standar (web): Super Admin, Supervisor, Manager, Admin.** Untuk DMS, 4 role ini **menggantikan** 9 role yang ada sekarang (lihat §6). *(Penjelasan role & permission tiap role menyusul — To be continued.)*
   - **DMS punya web dan aplikasi mobile.** Web memakai 4 role standar; **aplikasi** memakai role **Driver** dan **Helper**, terpisah dari 4 role web.
3. **Role & Permission tetap milik sistem.** Aturan permission diatur di dalam tiap sistem; portal **menarik daftar role** dari sistem tujuan saat Super Admin mendaftarkan pengguna, lalu meneruskan penugasan role ke sistem tersebut.

```
Perusahaan (tenant) ── Lisensi: sistem yang dibeli + jumlah slot + berlaku 1 tahun
   │                     (1 seat = 7 slot; tambah slot satuan)
   └─ Portal EBP: tampilkan hanya sistem berlisensi
        └─ Super Admin daftarkan user (pakai 1 slot)
              ├─► DMS  : pilih role (katalog dari DMS)
              ├─► ERP  : pilih role (katalog dari ERP)
              └─► ...  ; sistem simpan user + role, tegakkan permission
        └─ Klik ikon sistem ──► diarahkan ke sistem ──► login di sistem
```

## 5. Scope
- **In scope (MVP):** tenant per perusahaan (PT SIG, PT CDO); lisensi per sistem dengan masa berlaku 1 tahun dan mode hanya baca setelah habis; kuota slot (seat 7 slot + slot tambahan satuan, masing-masing berlaku 1 tahun sejak dibeli); Super Admin = pendaftar pertama dan ikut dihitung; login portal; portal menampilkan hanya sistem berlisensi yang ditugaskan ke pengguna; satu akun (email + password) untuk semua sistem; ikon → redirect ke halaman login sistem; undangan pengguna via email (kode lisensi + link, email & kode terisi otomatis); reset password di portal; Super Admin mendaftarkan/menghapus pengguna dengan role per sistem; katalog role ditarik dari sistem tujuan; integrasi pertama: **DMS**.
- **Out of scope:** pembayaran/checkout online (pembelian slot dicatat, mekanisme bayar diputuskan nanti); SSO / login otomatis; pengaturan permission detail dari portal (tetap di tiap sistem); sistem selain DMS di iterasi pertama (kecuali diputuskan lain).
- **Later phases:** penjualan komersial ke perusahaan lain; integrasi ERP, Asset Tracker, Warehouse dan sistem lain; laporan pemakaian slot; SSO bila dibutuhkan. Flow DMS lanjutan dari pembahasan dengan atasan akan ditambahkan sebagai change entry.

## 6. Constraints
- Budget: zero-cost mode — tanpa layanan/API berbayar (mis. payment gateway, IdP SaaS) tanpa approval record.
- Timeline: belum ditetapkan.
- Regulatory / data: data pengguna (nama, email, role) dan data per perusahaan = data pribadi/rahasia; isolasi tenant & klasifikasi data di Stage 7.
- Existing systems to integrate: **DMS** (Laravel, autentikasi lokal Sanctum, role saat ini: Requester, Dept Head, Dispatch Planner, Fleet Coordinator, Warehouse, Driver, Admin, Distribution Manager, Auditor); **SIG ERP** (in-house, detail API belum diketahui); **Asset Tracker**.

## 7. Assumptions & Risks
| Item | Type (assumption/risk) | Impact | Validation / mitigation |
|---|---|---|---|
| Setiap sistem menyediakan endpoint katalog role & endpoint provisioning/de-provisioning user | Assumption | Tinggi | Definisikan kontrak API bersama di Stage 5 (ADR + approval Architecture) |
| **Keputusan:** 4 role standar menggantikan 9 role DMS saat ini | Risk | Tinggi — RBAC, policy, seeder, UI dan alur approval DMS (APR-0004: approval dept, validasi Distribution, persetujuan darurat oleh Distribution Manager, aplikasi driver) dibangun di atas 9 role | Pemetaan 9 role lama → 4 role + permission per role (menunggu penjelasan lanjutan); perubahan DMS lewat change entry + approval record di repo DMS sebelum diimplementasikan |
| Satu akun untuk semua sistem, tapi login dilakukan di tiap sistem | Assumption | Tinggi — tiap sistem harus memverifikasi kredensial milik portal (bukan tabel user sendiri) | Cara verifikasi (portal sebagai penyedia identitas / API autentikasi bersama) diputuskan lewat ADR + approval Security/Architecture di S5/S7 |
| Slot tambahan dengan tanggal habis berbeda-beda | Risk | Sedang — perlu tahu pengguna mana memakai slot mana saat slot habis | Klarifikasi OQ-B |
| Driver & Helper (aplikasi DMS) dalam jumlah banyak | Risk | Tinggi — bila tiap driver/helper memakai slot, 7 slot cepat habis; bila tidak, perlu jalur akun terpisah | Klarifikasi OQ-J |
| Kode lisensi & link undangan dikirim via email | Risk | Sedang — link bisa diteruskan/dipakai orang lain | Link sekali pakai, ada masa berlaku, terikat ke email undangan (Stage 7) |
| Kuota slot bisa dilewati jika user dibuat langsung di dalam sistem | Risk | Sedang | Klarifikasi OQ-7 |
| Multi-tenant untuk produk yang dijual: kebocoran data antar perusahaan | Risk | Tinggi | Isolasi tenant jadi requirement keamanan wajib (Stage 7) |
| Super Admin tunggal = single point of failure (akun hilang/resign) | Risk | Sedang | Klarifikasi OQ-4 |

## 8. Options Explored During Brainstorming
| Option | Why chosen / rejected |
|---|---|
| Role & permission terpusat di portal | Ditolak — tiap sistem mengatur role & permission sendiri |
| Portal pegang lisensi + pengguna, sistem pegang role & permission (ditarik saat pendaftaran) | **Dipilih** |
| Slot dihitung per sistem | Ditolak — 1 pengguna = 1 slot lintas sistem |
| Tambah kapasitas hanya per seat (7 slot) | Ditolak — slot bisa dibeli satuan |
| SSO (klik ikon langsung masuk) | Ditolak untuk lingkup ini — pengguna login di sistem tujuan |
| Akun/password berbeda per sistem | Ditolak — satu akun untuk semua sistem, beda hanya role & permission |
| Mempertahankan 9 role DMS di bawah 4 role standar | Ditolak — 4 role standar menggantikan 9 role DMS |

## 9. Open Questions
**Terjawab (2026-12-09)**
- ~~Seat per sistem atau bersama?~~ → 1 pengguna = 1 slot lintas semua sistem tempat ia didaftarkan.
- ~~Super Admin dihitung?~~ → Ya.
- ~~Kuota penuh?~~ → Beli slot tambahan satuan; hapus pengguna membebaskan slot; lisensi tidak bisa dihapus.
- ~~Masa berlaku / single vs multi-tenant?~~ → 1 tahun; dijual ke banyak perusahaan, uji coba PT SIG & PT CDO.
- ~~SSO?~~ → Tidak; klik ikon → diarahkan ke sistem, pengguna login di sana.

- ~~Kredensial login?~~ → Satu akun (email + password) untuk semua sistem; beda hanya role & permission.
- ~~Login portal?~~ → Ya, semua pengguna login ke portal dan hanya melihat sistem yang ditugaskan.
- ~~Lisensi kedaluwarsa?~~ → Hanya baca. Slot tambahan berlaku 1 tahun sejak tanggal pembeliannya masing-masing.
- ~~Role standar vs role DMS?~~ → 4 role standar menggantikan 9 role DMS (detail menyusul).

- ~~OQ-A Hanya baca?~~ → Portal juga hanya baca saat lisensi habis.
- ~~OQ-C Password?~~ → Reset di portal; pengguna baru mendaftar sendiri lewat undangan email (lihat §4.4).
- ~~OQ-D Role DMS?~~ → Web: 4 role standar; aplikasi: Driver & Helper (detail menyusul).

**Masih terbuka**
- **OQ-B Slot tambahan setelah perpanjangan:** slot tambahan memang tidak bisa habis sebelum lisensi utama di tahun pertama. Kasusnya muncul **setelah lisensi utama diperpanjang**. Contoh: lisensi utama 1 Jan 2027 → diperpanjang 1 Jan 2028 (berlaku s/d 1 Jan 2029); slot tambahan dibeli 1 Jun 2027 → habis 1 Jun 2028, saat lisensi utama masih aktif. Apa yang terjadi pada pengguna di slot itu: (a) slot tambahan ikut diperpanjang bersama lisensi utama, (b) Super Admin harus perpanjang slot itu sendiri, kalau tidak satu pengguna jadi hanya baca/nonaktif — dan pengguna yang mana? Juga: saat lisensi utama habis tapi slot tambahan masih berlaku, sisa masa slot tambahan itu hilang atau tetap dihitung setelah perpanjangan?
- **OQ-J Driver & Helper:** apakah Driver/Helper juga memakai slot lisensi dan diundang lewat portal (email + kode), atau akunnya dibuat langsung di DMS oleh Admin/Supervisor? Mereka login aplikasi pakai email + password juga?
- **OQ-K Undangan:** slot terpakai saat undangan dikirim atau saat pengguna selesai mendaftar? Berapa lama link/kode berlaku? Bisakah undangan dikirim ulang atau dibatalkan (slot kembali)?
- **OQ-L Super Admin pertama:** bagaimana Super Admin mendapat kode lisensi pertama kali — dikirim saat pembelian lisensi ke email perusahaan?
- **OQ-M Pengguna yang sudah punya akun:** jika pengguna sudah terdaftar (mis. di DMS) lalu Super Admin menambahkannya ke ERP, apakah cukup penugasan baru tanpa undangan/kode baru dan tanpa slot tambahan?
- **OQ-D2 Role DMS web:** siapa di antara 4 role yang mengajukan permintaan pengiriman, menyetujui di tingkat departemen, dan memvalidasi di Distribution? *(To be continued.)*
- **OQ-E Super Admin:** boleh lebih dari satu Super Admin portal per perusahaan? Bisakah peran Super Admin dialihkan (mis. Super Admin resign)?
- **OQ-F Menambah sistem:** bisakah perusahaan menambah sistem ke lisensi berjalan (mis. awalnya DMS, lalu tambah ERP)? Masa berlakunya ikut lisensi utama atau 1 tahun sejak dibeli?
- **OQ-G Pengguna di dalam sistem:** apakah pengguna masih boleh dibuat langsung di dalam sistem (tanpa portal)? Setelah didaftarkan dari portal, bolehkah role-nya diubah di dalam sistem?
- **OQ-H Hapus pengguna:** dihapus dari lisensi = dinonaktifkan di semua sistem sekaligus? Riwayat transaksinya (mis. trip DMS) tetap disimpan?
- **OQ-I Pembelian:** selama uji coba, siapa yang menerbitkan lisensi/slot ke portal (tim internal sebagai vendor, input manual)?

## Change Log
| Version | Date | Change | By |
|---|---|---|---|
| 0.1 | 2026-12-09 | Draft awal dari penjelasan konsep lisensi EBP oleh user | product-analyst |
| 0.2 | 2026-12-09 | Jawaban user: 1 user = 1 slot lintas sistem; Super Admin dihitung; lisensi tidak bisa dihapus, user bisa dihapus; slot tambahan satuan; masa berlaku 1 tahun; multi-tenant (uji coba PT SIG & PT CDO); role standar Super Admin/Supervisor/Manager/Admin (TBC); tanpa SSO, login di sistem tujuan | product-analyst |
| 0.3 | 2026-12-09 | Jawaban user: satu akun untuk semua sistem; login portal + hanya sistem yang ditugaskan; lisensi habis → hanya baca; slot tambahan berlaku 1 tahun sejak dibeli; 4 role standar menggantikan 9 role DMS (TBC). Open questions diberi kode OQ-A..I | product-analyst |
| 0.4 | 2026-12-09 | Jawaban user: portal ikut hanya baca saat lisensi habis; alur undangan email (kode lisensi + link, email & kode terisi otomatis, pengguna isi nama + password); reset password di portal; DMS web = 4 role standar, aplikasi = Driver & Helper. OQ-B diperjelas dengan contoh perpanjangan; OQ-J..M baru | product-analyst |
