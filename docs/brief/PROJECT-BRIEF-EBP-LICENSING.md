# Project Brief: EBP Portal — Lisensi Seat & Provisioning Pengguna per Sistem

| Field | Value |
|---|---|
| Stage | 1 — Discovery & Brainstorming |
| Version | 1.0 |
| Author | product-analyst |
| Status | Approved |
| Approval | [APR-0001](../approvals/APR-0001.md) (Approved with conditions, 2026-12-09) |
| Sumber | Penjelasan konsep dari user (2026-12-09) + jawaban open questions putaran 1–7 (2026-12-09); pembahasan lanjutan dengan atasan menyusul |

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
| Kuota slot pengguna ditegakkan | Undangan pengguna melebihi jumlah slot | Ditolak, 0 lolos | Uji batas kuota (Super Admin dan undangan yang belum diterima ikut dihitung) |
| Riwayat transaksi pengguna yang dihapus tetap utuh | Transaksi pengguna terhapus yang hilang/berubah | 0 | Uji hapus pengguna lalu cek riwayat di DMS |
| Pembeli langsung menjadi Super Admin | Pembelian di EBP Console → akun Super Admin aktif dengan 1 slot terpakai | 100% | Uji E2E pembelian → login portal |
| Pendaftaran user + role per sistem dari portal | User terdaftar di sistem tujuan dengan role yang dipilih Super Admin | 100% | Uji integrasi portal ↔ DMS |
| Data antar perusahaan terpisah | Data/pengguna perusahaan A terlihat oleh perusahaan B | 0 | Uji isolasi tenant (PT SIG vs PT CDO) |
| Lisensi kedaluwarsa ditegakkan | Aksi tulis (create/update/delete) setelah masa berlaku habis | 0 — hanya baca | Uji dengan tanggal kedaluwarsa (lisensi utama & slot tambahan) |
| Pengguna baru mendaftar lewat undangan | Pendaftaran dari link undangan tanpa mengetik ulang email & kode lisensi | 100% | Uji E2E undangan → registrasi |
| Pengguna hanya melihat sistem yang ditugaskan | Sistem tak ditugaskan yang tampil di portal pengguna | 0 | Uji E2E per pengguna |

## 3. Target Users
| Persona | Needs | Current workaround |
|---|---|---|
| **Perusahaan pelanggan** (uji coba: PT SIG, PT CDO) | Membeli lisensi sistem yang dibutuhkan dan slot tambahan di **EBP Console** | Belum ada |
| **Super Admin portal** (orang yang membeli lisensi di EBP Console untuk perusahaannya) | Akses semua sistem yang dilisensikan; mendaftarkan & menghapus pengguna; menentukan role pengguna di tiap sistem; membeli slot tambahan | Belum ada — user dibuat manual di tiap sistem |
| **Pengguna terdaftar** | Login ke portal, melihat dan membuka hanya sistem yang ditugaskan ke dia, dengan satu akun untuk semua sistem | Akun & login terpisah di tiap sistem |
| **Pemilik sistem** (tim DMS, ERP, Asset Tracker, dst.) | Tetap mengatur role & permission di sistemnya sendiri | — |
| **Driver & Helper** (aplikasi DMS) | Memakai aplikasi DMS; **tidak** memakai portal dan **tidak** memakai slot lisensi | — |

## 4. Proposed Solution (high level)
Portal EBP memegang **lisensi**, **kuota slot** dan **daftar pengguna** per perusahaan; setiap sistem tetap memegang **role & permission**-nya sendiri.

### 4.1 Lisensi
0. **EBP Console** (nama final menyusul) adalah tempat membeli lisensi. Saat pertama kali membeli, pembeli **langsung mendapat lisensi dan menjadi Super Admin**. Contoh: beli 1 seat (7 slot) → 1 slot langsung terpakai oleh Super Admin, sisa 6.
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
6. **Masa berlaku slot tambahan = masa berlaku lisensi utama** (co-terminus). Contoh: lisensi utama 1 Jan 2027 – 1 Jan 2028; slot tambahan dibeli 1 Jun 2027 → juga habis 1 Jan 2028, dan diperpanjang bersama lisensi utama.
7. **Slot terpakai saat undangan dikirim.** Undangan bisa dibatalkan, dan slotnya kembali tersedia.
8. **Harga slot tambahan prorata** — dihitung dari sisa masa lisensi utama.
9. **Uji coba (PT SIG & PT CDO): pembelian dicatat manual**, tanpa payment gateway.
10. **Sistem bisa ditambahkan ke lisensi yang sedang berjalan** (mis. awalnya DMS saja, lalu tambah ERP). Asumsi: seperti slot tambahan — harga prorata dan habis bersamaan dengan lisensi utama.

### 4.3 Portal & navigasi
1. **Super Admin** = pembeli lisensi di EBP Console; dapat mengakses semua sistem yang dilisensikan. **Boleh lebih dari satu Super Admin** per perusahaan; setiap Super Admin memakai 1 slot; **Super Admin terakhir tidak boleh dihapus**.
2. **Portal mengikuti lisensi**: beli ERP saja → hanya ERP tampil; ERP + DMS → keduanya tampil; semua → semua tampil.
3. **Semua pengguna login ke portal.** Portal hanya menampilkan sistem yang **ditugaskan** ke pengguna tersebut (Super Admin: semua sistem berlisensi).
4. **Klik ikon → diarahkan ke sistem tersebut, lalu pengguna login di sistem itu.** Tidak ada SSO (login otomatis) di lingkup ini.
5. **Satu akun untuk semua sistem.** Email + password yang dibuat di portal sama di semua sistem; yang berbeda per sistem hanya role & permission.
6. **Reset password di portal.**

### 4.4 Pendaftaran pengguna & role
**Satu pintu:** pengguna web **hanya** bisa ditambahkan oleh **Super Admin di portal** (lewat undangan). Tidak ada menu tambah pengguna web di dalam sistem (DMS, ERP, dst.). **Perubahan role** pengguna web juga **hanya di portal**.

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

5. **Pengguna yang sudah punya akun** cukup diberi **penugasan baru** (sistem + role) — tanpa undangan/kode baru dan tanpa slot tambahan.
6. **Undangan bisa dibatalkan** sebelum diterima → slot kembali.
7. **Link undangan berlaku 3 hari.** Jika kedaluwarsa, slot **otomatis kembali**.
8. **Hapus pengguna:** slot kembali, akun langsung tidak bisa login ke portal **dan semua sistem** sekaligus, tetapi **riwayat transaksinya tetap ada dan tidak bisa hilang atau dihapus** (di portal maupun di sistem, mis. trip DMS).

**Role:**
1. Super Admin mendaftarkan pengguna ke **satu atau beberapa sistem yang termasuk lisensi**, dan memilih role **per sistem**. Contoh: user A → **DMS: Admin**, **ERP: Manager**.
2. **Role standar (web): Super Admin, Supervisor, Manager, Admin.** Untuk DMS, 4 role ini **menggantikan** 9 role yang ada sekarang (lihat §6). *(Penjelasan role & permission tiap role menyusul — To be continued.)*
   - **DMS punya web dan aplikasi mobile.** Web memakai 4 role standar; **aplikasi** memakai role **Driver** dan **Helper**, terpisah dari 4 role web.
   - **Driver & Helper tidak memakai lisensi/slot dan tidak lewat portal** — aplikasi terikat ke sistem DMS, bukan ke portal. Akun mereka dikelola di **master data Driver & Helper** di dalam DMS, **hanya oleh Super Admin**, dan mereka login ke aplikasi memakai **username + password**.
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
- **In scope (MVP):** EBP Console untuk membeli lisensi & slot, dengan pencatatan manual selama uji coba (pembeli otomatis jadi Super Admin); tenant per perusahaan (PT SIG, PT CDO); lisensi per sistem dengan masa berlaku 1 tahun dan mode hanya baca setelah habis; kuota slot (seat 7 slot + slot tambahan satuan, habis bersamaan dengan lisensi utama; slot terpakai saat undangan dikirim, batal undangan → slot kembali); Super Admin = pembeli dan ikut dihitung; login portal; portal menampilkan hanya sistem berlisensi yang ditugaskan ke pengguna; satu akun (email + password) untuk semua sistem; ikon → redirect ke halaman login sistem; undangan pengguna via email (kode lisensi + link, email & kode terisi otomatis); reset password di portal; Super Admin mendaftarkan/menghapus pengguna dengan role per sistem; katalog role ditarik dari sistem tujuan; integrasi pertama: **DMS**.
- **Out of scope:** akun Driver/Helper aplikasi DMS (master data di DMS, bukan portal); menu tambah pengguna web / ubah role di dalam sistem; integrasi payment gateway berbayar (lihat §6 dan OQ-N); SSO / login otomatis; pengaturan permission detail dari portal (tetap di tiap sistem); sistem selain DMS di iterasi pertama (kecuali diputuskan lain).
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
| Satu backend melayani Console (pembelian) dan Portal | Risk | Tinggi — satu celah berdampak ke lisensi, pengguna dan semua tenant | Syarat user: tanpa celah. Threat model + RBAC + isolasi tenant di S7, review security-engineer per sprint, audit independen di S10 sebelum rilis; detail arsitektur lewat ADR + approval di S5 |
| Driver & Helper tidak lewat portal | Risk | Sedang — DMS punya dua jalur login: akun portal (web) dan akun lokal DMS (aplikasi); harus dipastikan akun aplikasi tidak bisa masuk ke web DMS | Pisahkan jalur autentikasi web vs aplikasi di ADR DMS (S5/S7) |
| EBP Console menerima pembayaran | Risk | Tinggi — payment gateway umumnya berbayar (bertentangan dengan zero-cost mode) dan menyangkut data keuangan | Selama uji coba: pembelian dicatat manual tanpa gateway; gateway perlu approval record Cost + Security (OQ-N) |
| Kode lisensi & link undangan dikirim via email | Risk | Sedang — link bisa diteruskan/dipakai orang lain | Link sekali pakai, ada masa berlaku, terikat ke email undangan (Stage 7) |
| Multi-tenant untuk produk yang dijual: kebocoran data antar perusahaan | Risk | Tinggi | Isolasi tenant jadi requirement keamanan wajib (Stage 7) |

## 8. Options Explored During Brainstorming
| Option | Why chosen / rejected |
|---|---|
| Role & permission terpusat di portal | Ditolak — tiap sistem mengatur role & permission sendiri |
| Portal pegang lisensi + pengguna, sistem pegang role & permission (ditarik saat pendaftaran) | **Dipilih** |
| Slot dihitung per sistem | Ditolak — 1 pengguna = 1 slot lintas sistem |
| Tambah kapasitas hanya per seat (7 slot) | Ditolak — slot bisa dibeli satuan |
| SSO (klik ikon langsung masuk) | Ditolak untuk lingkup ini — pengguna login di sistem tujuan |
| Slot tambahan berlaku 1 tahun sejak dibeli | Ditolak — membingungkan setelah perpanjangan; diganti co-terminus dengan lisensi utama |
| Driver/Helper memakai slot lisensi | Ditolak — aplikasi terikat ke DMS, bukan ke portal |
| **Console & Portal: dua aplikasi terpisah** (masing-masing backend & database sendiri) | Tidak direkomendasikan — data lisensi/slot/pengguna harus disinkronkan dua arah; biaya hosting & pemeliharaan dobel |
| **Console & Portal: satu backend (lisensi, slot, pengguna, undangan) dengan dua area** — Console (beli & kelola lisensi, khusus Super Admin + halaman pembelian publik) dan Portal (login & peluncur sistem) | **Dipilih (disetujui user 2026-12-09, dengan syarat sistem dibangun benar tanpa celah keamanan)** — satu sumber data, tidak ada sinkronisasi, satu deployment (zero-cost); area Console bisa dipisah jadi aplikasi sendiri nanti bila dibutuhkan. Main_Dashboard saat ini hanya frontend, jadi backend-nya perlu dibangun. Keputusan final lewat ADR di S5 |
| Pengguna web & role bisa dikelola juga dari dalam sistem | Ditolak — satu pintu: hanya Super Admin di portal |
| Super Admin tunggal yang bisa dialihkan | Tidak perlu — boleh lebih dari satu Super Admin |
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

- ~~OQ-B Slot tambahan?~~ → Masa berlaku disamakan dengan lisensi utama (co-terminus).
- ~~OQ-J Driver & Helper?~~ → Tidak memakai lisensi/slot; aplikasi terikat ke DMS, bukan ke portal.
- ~~OQ-K Undangan?~~ → Slot terpakai saat undangan dikirim; undangan bisa dibatalkan (slot kembali).
- ~~OQ-L Super Admin pertama?~~ → Membeli di EBP Console → langsung mendapat lisensi dan memakai 1 slot.
- ~~OQ-M Pengguna lama?~~ → Cukup penugasan baru.

- ~~OQ-K2 Masa berlaku undangan?~~ → 3 hari; kedaluwarsa → slot otomatis kembali.
- ~~OQ-N Pembayaran?~~ → Slot tambahan prorata; uji coba dicatat manual. Struktur Console vs Portal: rekomendasi di §8.
- ~~OQ-J2 Akun Driver & Helper?~~ → Dibuat oleh Super Admin di DMS; login aplikasi dengan username + password.
- ~~OQ-E Super Admin?~~ → Boleh lebih dari satu; pengalihan tidak perlu.
- ~~OQ-H Hapus pengguna?~~ → Riwayat tetap ada dan tidak bisa hilang/dihapus.

- ~~OQ-E2 Super Admin tambahan?~~ → Memakai 1 slot; Super Admin terakhir tidak boleh dihapus.
- ~~OQ-F Menambah sistem?~~ → Bisa saat lisensi berjalan (asumsi prorata + habis bersamaan, lihat §4.1).
- ~~OQ-G Pengguna di dalam sistem?~~ → Tidak; tambah pengguna web & ubah role hanya oleh Super Admin di portal. Driver/Helper di master data DMS.
- ~~OQ-H2 Hapus pengguna?~~ → Ya, nonaktif di semua sistem sekaligus.

- ~~OQ-N2 Console & Portal?~~ → Setuju satu backend dua area, dengan syarat dibangun benar tanpa celah keamanan.

**Masih terbuka**
- **OQ-D2 Role DMS web:** siapa di antara 4 role yang mengajukan permintaan pengiriman, menyetujui di tingkat departemen, dan memvalidasi di Distribution? *(To be continued — tidak memblokir brief portal; dibawa ke change entry DMS.)*

## Change Log
| Version | Date | Change | By |
|---|---|---|---|
| 0.1 | 2026-12-09 | Draft awal dari penjelasan konsep lisensi EBP oleh user | product-analyst |
| 0.2 | 2026-12-09 | Jawaban user: 1 user = 1 slot lintas sistem; Super Admin dihitung; lisensi tidak bisa dihapus, user bisa dihapus; slot tambahan satuan; masa berlaku 1 tahun; multi-tenant (uji coba PT SIG & PT CDO); role standar Super Admin/Supervisor/Manager/Admin (TBC); tanpa SSO, login di sistem tujuan | product-analyst |
| 0.3 | 2026-12-09 | Jawaban user: satu akun untuk semua sistem; login portal + hanya sistem yang ditugaskan; lisensi habis → hanya baca; slot tambahan berlaku 1 tahun sejak dibeli; 4 role standar menggantikan 9 role DMS (TBC). Open questions diberi kode OQ-A..I | product-analyst |
| 0.4 | 2026-12-09 | Jawaban user: portal ikut hanya baca saat lisensi habis; alur undangan email (kode lisensi + link, email & kode terisi otomatis, pengguna isi nama + password); reset password di portal; DMS web = 4 role standar, aplikasi = Driver & Helper. OQ-B diperjelas dengan contoh perpanjangan; OQ-J..M baru | product-analyst |
| 0.5 | 2026-12-09 | Jawaban user: slot tambahan co-terminus dengan lisensi utama; Driver/Helper tanpa lisensi/slot dan di luar portal; slot terpakai saat undangan dikirim, undangan bisa dibatalkan; EBP Console untuk pembelian, pembeli langsung jadi Super Admin (1 slot); pengguna lama cukup penugasan baru. OQ-I digantikan OQ-N; OQ-K2, J2 baru | product-analyst |
| 0.6 | 2026-12-09 | Jawaban user: undangan berlaku 3 hari, kedaluwarsa → slot kembali; slot tambahan prorata; uji coba dicatat manual; akun Driver/Helper dibuat Super Admin, login username + password; boleh >1 Super Admin; riwayat pengguna terhapus permanen ada. Rekomendasi Console + Portal satu backend (§8). OQ-F & G diperjelas dengan contoh; OQ-N2, E2, H2 baru | product-analyst |
| 0.7 | 2026-12-09 | Jawaban user: Super Admin tambahan pakai slot, Super Admin terakhir tak bisa dihapus; sistem bisa ditambah saat lisensi berjalan; satu pintu — pengguna web & role hanya dikelola Super Admin di portal, Driver/Helper di master data DMS; hapus pengguna nonaktif di semua sistem | product-analyst |
| 0.8 | 2026-12-09 | Jawaban user: setuju Console + Portal satu backend dengan syarat tanpa celah keamanan. Semua open question portal terjawab; status → In review (siap gate S1) | product-analyst |
| 1.0 | 2026-12-09 | Gate S1 disetujui (APR-0001, Approved with conditions) | product-analyst |
