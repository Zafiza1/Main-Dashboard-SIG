# Project Brief: EBP Portal — Lisensi Seat & Provisioning Pengguna per Sistem

| Field | Value |
|---|---|
| Stage | 1 — Discovery & Brainstorming |
| Version | 0.2 |
| Author | product-analyst |
| Status | Draft |
| Approval | [APR-0001](../approvals/APR-0001.md) (Pending) |
| Sumber | Penjelasan konsep dari user (2026-12-09) + jawaban open questions (2026-12-09); pembahasan lanjutan dengan atasan menyusul |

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
| Lisensi kedaluwarsa ditegakkan | Akses setelah masa berlaku habis | Sesuai aturan yang disepakati (OQ-3) | Uji dengan tanggal kedaluwarsa |

## 3. Target Users
| Persona | Needs | Current workaround |
|---|---|---|
| **Perusahaan pelanggan** (uji coba: PT SIG, PT CDO) | Membeli lisensi sistem yang dibutuhkan, menambah slot sesuai kebutuhan | Belum ada |
| **Super Admin portal** (pengguna pertama yang mendaftar/masuk portal untuk perusahaannya) | Akses semua sistem yang dilisensikan; mendaftarkan & menghapus pengguna; menentukan role pengguna di tiap sistem; membeli slot tambahan | Belum ada — user dibuat manual di tiap sistem |
| **Pengguna terdaftar** | Membuka sistem yang ditugaskan ke dia dari portal | Login terpisah di tiap sistem |
| **Pemilik sistem** (tim DMS, ERP, Asset Tracker, dst.) | Tetap mengatur role & permission di sistemnya sendiri | — |

## 4. Proposed Solution (high level)
Portal EBP memegang **lisensi**, **kuota slot** dan **daftar pengguna** per perusahaan; setiap sistem tetap memegang **role & permission**-nya sendiri.

### 4.1 Lisensi
1. **Per perusahaan (multi-tenant).** Setiap perusahaan punya lisensinya sendiri; data dan pengguna antar perusahaan terpisah.
2. **Sistem yang dibeli.** Lisensi mencakup sistem tertentu (mis. hanya ERP; ERP + DMS; atau semua).
3. **Masa berlaku 1 tahun.**
4. **Lisensi tidak bisa dihapus.** Yang bisa dihapus hanya pengguna yang memakai slot lisensi tersebut.

### 4.2 Seat & slot
1. **1 seat = 7 slot pengguna** (paket awal).
2. **1 pengguna = 1 slot**, berapa pun jumlah sistem tempat ia didaftarkan. Contoh: user A didaftarkan ke DMS, ERP dan Asset Tracker → tetap memakai **1 slot**.
3. **Super Admin ikut terhitung** dalam kuota (mis. 1 seat = Super Admin + 6 pengguna lain).
4. **Hapus pengguna.** Pengguna bisa dihapus dari lisensi (mis. resign); slotnya kembali tersedia untuk pengguna lain.
5. **Tambah slot per pengguna.** Jika semua slot terpakai, Super Admin membeli **slot sesuai kebutuhan** (mis. 1 atau 2 slot), tidak harus membeli 1 seat penuh (7 slot).

### 4.3 Portal & navigasi
1. **Super Admin** = pengguna pertama yang mendaftar/masuk portal untuk perusahaannya; dapat mengakses semua sistem yang dilisensikan.
2. **Portal mengikuti lisensi**: beli ERP saja → hanya ERP tampil; ERP + DMS → keduanya tampil; semua → semua tampil.
3. **Klik ikon → diarahkan ke sistem tersebut, lalu pengguna login di sistem itu.** Tidak ada SSO (login otomatis) di lingkup ini.

### 4.4 Pendaftaran pengguna & role
1. Super Admin mendaftarkan pengguna ke **satu atau beberapa sistem yang termasuk lisensi**, dan memilih role **per sistem**. Contoh: user A → **DMS: Admin**, **ERP: Manager**.
2. **Role standar: Super Admin, Supervisor, Manager, Admin.** *(Detail lanjutan menyusul — To be continued.)*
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
- **In scope (MVP):** tenant per perusahaan (PT SIG, PT CDO); lisensi per sistem dengan masa berlaku 1 tahun; kuota slot (seat 7 slot + slot tambahan satuan); Super Admin = pendaftar pertama dan ikut dihitung; portal menampilkan hanya sistem berlisensi; ikon → redirect ke halaman login sistem; Super Admin mendaftarkan/menghapus pengguna dengan role per sistem; katalog role ditarik dari sistem tujuan; integrasi pertama: **DMS**.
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
| Role standar (Super Admin, Supervisor, Manager, Admin) berbeda dari 9 role DMS saat ini | Risk | Tinggi — mengubah RBAC & alur approval DMS (APR-0004) | Klarifikasi OQ-5; perubahan RBAC DMS lewat change entry + approval di repo DMS |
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

## 9. Open Questions
**Terjawab (2026-12-09)**
- ~~Seat per sistem atau bersama?~~ → 1 pengguna = 1 slot lintas semua sistem tempat ia didaftarkan.
- ~~Super Admin dihitung?~~ → Ya.
- ~~Kuota penuh?~~ → Beli slot tambahan satuan; hapus pengguna membebaskan slot; lisensi tidak bisa dihapus.
- ~~Masa berlaku / single vs multi-tenant?~~ → 1 tahun; dijual ke banyak perusahaan, uji coba PT SIG & PT CDO.
- ~~SSO?~~ → Tidak; klik ikon → diarahkan ke sistem, pengguna login di sana.

**Masih terbuka**
1. **Kredensial login:** saat diarahkan ke sistem, pengguna login memakai **akun yang dibuat di portal** (satu email + password yang sama untuk semua sistem), atau setiap sistem punya password sendiri? Siapa yang mengirim/menentukan password awal?
2. **Login portal:** apakah pengguna biasa juga login ke portal, dan portal hanya menampilkan sistem yang ditugaskan ke dia (bukan semua sistem berlisensi)?
3. **Lisensi kedaluwarsa:** apa yang terjadi setelah 1 tahun bila belum diperpanjang (akses diblokir, read-only, masa tenggang)? Apakah slot tambahan berlaku sampai tanggal yang sama dengan lisensi utama? Apakah masa berlaku per sistem atau satu untuk seluruh lisensi?
4. **Super Admin:** boleh lebih dari satu Super Admin portal per perusahaan? Bisakah peran Super Admin dialihkan (mis. Super Admin resign)?
5. **Role standar vs role DMS:** apakah Super Admin / Supervisor / Manager / Admin **menggantikan** 9 role DMS saat ini, atau menjadi level akses di atas role operasional (Requester, Driver, Warehouse, dll.)? Apakah role ini sama untuk semua sistem? *(Menunggu lanjutan — To be continued.)*
6. **Menambah sistem:** bisakah perusahaan menambah sistem ke lisensi berjalan (mis. awalnya DMS, lalu tambah ERP)?
7. Apakah pengguna masih boleh dibuat langsung di dalam sistem (tanpa portal)? Setelah didaftarkan dari portal, apakah role-nya boleh diubah di dalam sistem?
8. **Hapus pengguna:** pengguna dihapus dari lisensi = dinonaktifkan di semua sistem sekaligus? Data/riwayat transaksinya di sistem (mis. trip DMS) tetap disimpan?
9. **Pembelian:** siapa yang menerbitkan lisensi/slot ke portal (tim internal sebagai vendor, input manual) selama uji coba?

## Change Log
| Version | Date | Change | By |
|---|---|---|---|
| 0.1 | 2026-12-09 | Draft awal dari penjelasan konsep lisensi EBP oleh user | product-analyst |
| 0.2 | 2026-12-09 | Jawaban user: 1 user = 1 slot lintas sistem; Super Admin dihitung; lisensi tidak bisa dihapus, user bisa dihapus; slot tambahan satuan; masa berlaku 1 tahun; multi-tenant (uji coba PT SIG & PT CDO); role standar Super Admin/Supervisor/Manager/Admin (TBC); tanpa SSO, login di sistem tujuan | product-analyst |
