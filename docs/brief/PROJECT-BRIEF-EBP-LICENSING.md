# Project Brief: EBP Portal — Lisensi Seat & Provisioning Pengguna per Sistem

| Field | Value |
|---|---|
| Stage | 1 — Discovery & Brainstorming |
| Version | 0.1 |
| Author | product-analyst |
| Status | Draft |
| Approval | [APR-0001](../approvals/APR-0001.md) (Pending) |
| Sumber | Penjelasan konsep dari user (2026-12-09); pembahasan lanjutan dengan atasan menyusul |

## 1. Problem
Main_Dashboard ("SIG Central Portal") adalah portal **EBP (Enterprise Business Planning)** yang
menjadi pintu masuk ke semua sistem PT SIG yang sedang/akan dikembangkan (ERP, DMS, Warehouse,
Asset, dst.). Saat ini portal hanya menampilkan daftar sistem statis (`src/data/systems.ts`) tanpa:
- konsep **lisensi** — semua sistem selalu tampil, tidak tergantung apa yang dibeli;
- **identitas & pengguna** — tidak ada login, Super Admin, atau pendaftaran pengguna;
- **penugasan role per sistem** — setiap sistem (mis. DMS) mengelola user & role-nya sendiri secara terpisah.

Akibatnya tidak ada satu tempat untuk mengontrol siapa boleh masuk ke sistem apa, dengan role apa,
dan berapa banyak pengguna yang sesuai lisensi.

## 2. Goals & Success Metrics
| Goal | Metric | Target | How measured |
|---|---|---|---|
| Portal hanya menampilkan sistem yang dilisensikan | Sistem tak berlisensi yang tampil/bisa dibuka | 0 | Uji E2E per kombinasi lisensi (1 sistem, 2 sistem, semua) |
| Satu pintu masuk ke semua sistem | Klik ikon sistem → masuk sistem tanpa login ulang | 100% sistem terintegrasi | Uji E2E portal → DMS |
| Pendaftaran user + role per sistem dari portal | User terdaftar di sistem tujuan dengan role yang dipilih Super Admin | 100% | Uji integrasi portal ↔ DMS |
| Kuota seat ditegakkan | Pendaftaran melebihi kuota seat | Ditolak, 0 lolos | Uji batas kuota |

## 3. Target Users
| Persona | Needs | Current workaround |
|---|---|---|
| **Super Admin portal** (pengguna pertama yang mendaftar/masuk ke portal) | Akses semua sistem yang dilisensikan; mendaftarkan pengguna baru; menentukan role pengguna di tiap sistem | Belum ada — user dibuat manual di tiap sistem |
| **Pengguna terdaftar** | Melihat & membuka sistem yang ditugaskan ke dia dari satu portal | Login terpisah di tiap sistem |
| **Pemilik sistem** (tim DMS, ERP, dst.) | Tetap mengatur role & permission di sistemnya sendiri | — |

## 4. Proposed Solution (high level)
Portal EBP memegang **lisensi** dan **identitas pengguna**; setiap sistem tetap memegang **role & permission**-nya sendiri.

1. **Lisensi per sistem, model seat.** Organisasi membeli lisensi untuk sistem tertentu (mis. hanya ERP; ERP + DMS; atau semua). Lisensi berbasis seat — contoh: **1 seat = 7 pengguna**.
2. **Super Admin.** Pengguna pertama yang mendaftar/masuk portal otomatis menjadi Super Admin dan bisa mengakses **semua sistem yang dilisensikan**.
3. **Portal mengikuti lisensi.** Yang tampil di portal hanya sistem yang dilisensikan:
   - beli ERP saja → hanya ERP tampil;
   - beli ERP + DMS → ERP dan DMS tampil;
   - beli semua → semua tampil.
4. **Klik ikon → langsung ke sistem.** Mis. lisensi hanya DMS → hanya ikon DMS tampil; klik ikon DMS langsung membuka sistem DMS.
5. **Pendaftaran pengguna oleh Super Admin.** Super Admin mendaftarkan pengguna baru **ke sistem yang termasuk lisensi**, dan memilih role pengguna itu **per sistem**. Satu pengguna bisa punya role berbeda di sistem berbeda.
   - Contoh: user A → **DMS: Admin**, **ERP: Manager**.
   - Pilihan role (mis. Super Admin / Supervisor / Manager / Admin) **diambil dari sistem masing-masing**.
6. **Role & Permission tetap milik sistem.** Aturan role & permission diatur di dalam tiap sistem; portal hanya **menarik daftar role** dari sistem tujuan saat Super Admin mendaftarkan pengguna, lalu meneruskan penugasan role ke sistem tersebut.

```
Lisensi (sistem yang dibeli + jumlah seat)
   └─ Portal EBP: tampilkan hanya sistem berlisensi
        └─ Super Admin daftarkan user ──► pilih sistem ──► pilih role (katalog dari sistem itu)
                                                └─► sistem (DMS/ERP/...) simpan user + role, tegakkan permission
```

## 5. Scope
- **In scope (MVP):** model lisensi per sistem + seat; Super Admin = pendaftar pertama; portal menampilkan hanya sistem berlisensi; navigasi ikon → sistem; Super Admin mendaftarkan pengguna dengan role per sistem; katalog role ditarik dari sistem tujuan; penegakan kuota seat; integrasi pertama: **DMS**.
- **Out of scope:** pembayaran/checkout lisensi online; pengaturan permission detail dari portal (tetap di tiap sistem); sistem selain DMS di iterasi pertama (kecuali diputuskan lain).
- **Later phases:** integrasi ERP, Warehouse, Asset, dan sistem lain; perpanjangan/upgrade lisensi; laporan pemakaian seat. Flow DMS lanjutan dari pembahasan dengan atasan akan ditambahkan sebagai change entry.

## 6. Constraints
- Budget: zero-cost mode — tanpa layanan/API berbayar (mis. IdP SaaS berbayar) tanpa approval record.
- Timeline: belum ditetapkan.
- Regulatory / data: data pengguna (nama, email, role) = data pribadi; perlu klasifikasi di Stage 7.
- Existing systems to integrate: **DMS** (Laravel, autentikasi lokal Sanctum saat ini, role sendiri: Requester, Dept Head, Dispatch Planner, Fleet Coordinator, Warehouse, Driver, Admin, Distribution Manager, Auditor); **SIG ERP** (in-house, detail API belum diketahui).

## 7. Assumptions & Risks
| Item | Type (assumption/risk) | Impact | Validation / mitigation |
|---|---|---|---|
| Portal menjadi sumber identitas tunggal (SSO) untuk semua sistem | Assumption | Tinggi — mengubah autentikasi DMS & sistem lain | Putuskan di Stage 5 lewat ADR + approval (Architecture/Security) |
| Setiap sistem menyediakan endpoint katalog role & endpoint provisioning user | Assumption | Tinggi | Definisikan kontrak API bersama di Stage 5 |
| Role yang disebut (Super Admin, Supervisor) belum ada di DMS | Risk | Sedang — katalog role DMS berbeda dari contoh | Konfirmasi: contoh ilustratif, atau DMS perlu role baru (change request DMS) |
| Kuota seat tidak sinkron antara portal dan sistem (user dibuat langsung di sistem) | Risk | Sedang — kuota bisa dilewati | Tentukan apakah pembuatan user langsung di sistem masih diizinkan |
| Super Admin tunggal = single point of failure (akun hilang/keluar) | Risk | Sedang | Mekanisme pemulihan / Super Admin cadangan |

## 8. Options Explored During Brainstorming
| Option | Why chosen / rejected |
|---|---|
| Role & permission terpusat di portal | Ditolak oleh konsep user — tiap sistem mengatur role & permission sendiri |
| Portal pegang lisensi + identitas, sistem pegang role & permission (ditarik saat pendaftaran) | **Dipilih** — sesuai konsep user |

## 9. Open Questions
**Lisensi & seat**
1. Seat dihitung **per sistem** (mis. DMS 1 seat = 7 user, ERP 1 seat = 7 user) atau **satu kuota bersama** untuk semua sistem?
2. Jika user A terdaftar di DMS **dan** ERP, apakah ia memakai 1 slot di tiap sistem atau 1 slot total?
3. Apakah Super Admin ikut dihitung dalam kuota seat?
4. Apa yang terjadi saat kuota penuh: pendaftaran ditolak, atau bisa tambah seat? Apakah menonaktifkan user mengembalikan slot?
5. Apakah lisensi punya masa berlaku (expired/perpanjangan)? Apa yang terjadi pada akses saat lisensi habis?
6. Bagaimana lisensi diterbitkan/dimasukkan ke portal (kunci lisensi, diatur vendor, atau manual oleh admin internal)? Apakah portal dipakai satu organisasi (PT SIG) atau dijual ke banyak perusahaan (multi-tenant)?

**Super Admin**
7. Apakah Super Admin portal otomatis memiliki role tertinggi di setiap sistem berlisensi (mis. Admin di DMS), atau tetap perlu didaftarkan per sistem?
8. Boleh ada lebih dari satu Super Admin portal? Bisakah peran Super Admin dialihkan?

**Role per sistem**
9. Untuk DMS: role "Super Admin" dan "Supervisor" di contoh — apakah perlu ditambahkan ke DMS, atau contoh saja (role DMS yang ada saat ini tercantum di §6)?
10. Setelah pendaftaran dari portal, apakah role user masih boleh diubah di dalam sistem (mis. oleh Admin DMS), dan apakah perubahan itu perlu terlihat di portal?
11. Apakah user masih boleh dibuat langsung di dalam sistem (tanpa portal)?

**Navigasi & login**
12. Saat ikon sistem diklik, user diharapkan langsung masuk tanpa login ulang (SSO)? Apakah ada SSO/LDAP perusahaan yang sudah tersedia (juga pertanyaan terbuka di DMS SECURITY-PLAN)?
13. Pengguna biasa: apakah portal hanya menampilkan sistem yang ditugaskan ke dia (bukan semua sistem berlisensi)?

## Change Log
| Version | Date | Change | By |
|---|---|---|---|
| 0.1 | 2026-12-09 | Draft awal dari penjelasan konsep lisensi EBP oleh user | product-analyst |
