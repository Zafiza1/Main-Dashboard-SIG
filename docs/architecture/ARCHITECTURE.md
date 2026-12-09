# Architecture Document: EBP Console & Portal — Lisensi Seat dan Pengelolaan Pengguna

| Field | Value |
|---|---|
| Stage | 5 — System Architecture |
| Version | 0.3 (verifikasi ulang S5; resolusi di [S5-REVIEW](S5-REVIEW.md) §4–§5) |
| Author | system-architect |
| Reviewers | security-engineer, devops-engineer, backend-engineer, frontend-engineer, database-engineer |
| Status | Approved — [APR-0005](../approvals/APR-0005.md) (2026-12-09) |
| Approval | [APR-0005](../approvals/APR-0005.md) — Pending (area Architecture/Security) |
| Inputs | [Brief v1.0](../brief/PROJECT-BRIEF-EBP-LICENSING.md) (APR-0001), [PRD-0001 v1.2](../requirements/PRD-0001.md) (APR-0002/0003), [SYSTEM-FLOW v0.3](../flows/SYSTEM-FLOW.md) (APR-0003), [UI-UX v0.4](../design/UI-UX.md) (APR-0004); konteks perusahaan (read-only): DMS ADR-0001..0004/ARCHITECTURE/SECURITY-PLAN, Asset_Tracker `02-architecture.md` (RLS), Main_Dashboard `src` |
| Kontrak API | [API-SPEC v0.1.0](../api/API-SPEC.md) — §7 kandidat beku Gate S5 |

Syarat APR-0001: "dibangun dengan benar, tanpa celah keamanan". **Mode biaya (v0.2)**: perangkat lunak seluruhnya OSS/gratis; **infrastruktur Google Cloud tidak zero-cost permanen** — pilot berjalan di atas kredit free trial (biaya nol selama trial) dan **setiap peningkatan ke akun berbayar memerlukan record approval Cost terpisah** berisi harga dari GCP Pricing Calculator (ADR-0019; OD-10: lanjut berbayar dengan approval dibuat sebelum trial berakhir). NFR-019 tetap dipatuhi lewat approval itu. Ketergantungan eksternal non-berbayar: HIBP range API (**disetujui, OD-6**), Let's Encrypt, sslip.io (DNS pihak ketiga, risiko R-13), Gmail SMTP (pilot, OD-3).

**Status keputusan pemilik (OD)**: OD-1 sslip.io+IP statis, OD-2 Google Cloud, OD-3 Gmail SMTP, OD-4 NFR-011 best-effort (risiko diterima), OD-5 escrow kertas, OD-6 HIBP, OD-7 peringatan email saja, OD-8 pemulihan Operator diperkeras, OD-9 pemilik memegang deploy, OD-10 lanjut GCP berbayar dengan approval Cost — **semuanya diputuskan; tidak ada OD terbuka di S5** (rincian: [APR-0005](../approvals/APR-0005.md), [S5-REVIEW](S5-REVIEW.md) §3–§4).

## 1. Quality Attribute Goals
| Attribute | Target | Source requirement |
|---|---|---|
| Security | OWASP ASVS 4.0 L2; isolasi tenant di lapisan data; MFA; pencabutan ≤ 60 dtk; audit tamper-evident | NFR-001, 005, 007, 021, G-06 |
| Correctness | Slot ≤ total, ≥ 1 Super Admin, 1 pesanan → 1 tenant di bawah konkurensi; aturan tanggal WIB benar pada server UTC | NFR-013, NFR-014 |
| Performance | Portal p95 < 2 dtk (50 pengguna); API p95 < 300 ms baca, < 800 ms pengelolaan (50 req/dtk) | NFR-009, NFR-010 |
| Availability | ≥ 99,5%/bulan 07:00–19:00 WIB Sen–Sab | NFR-011 |
| Recoverability | Backup harian terenkripsi, restore diuji bulanan, RPO ≤ 24 j, RTO ≤ 4 j | NFR-012 |
| Cost | Perangkat lunak $0; infrastruktur GCP: kredit trial lalu berbayar **hanya dengan approval Cost** | NFR-019, ADR-0019 |
| Maintainability | Sistem baru bergabung lewat registrasi tanpa mengubah kode portal | NFR-020 |
| Accessibility/Compat. | WCAG 2.2 AA; Chrome/Edge/Firefox 2 versi; ≥ 360 px | NFR-016, NFR-017 |
| Privacy | UU PDP: inventaris data, retensi, anonimisasi, enkripsi at-rest | NFR-008 |

## 2. Technology Stack
| Layer | Choice | ADR | Cost impact |
|---|---|---|---|
| Frontend | React 19 + Vite 6 + TypeScript + Tailwind 3.4 + react-router + TanStack Query; three/R3F/drei lazy; dua build (portal, operator) | [0001](../adr/ADR-0001-tech-stack.md), [0009](../adr/ADR-0009-frontend-builds-and-hosts.md) | $0 |
| Backend | Laravel 13 (PHP 8.3+), modular monolith | [0001](../adr/ADR-0001-tech-stack.md), [0002](../adr/ADR-0002-modular-monolith.md) | $0 |
| Database | PostgreSQL 17 (RLS, `citext`, `jsonb`) | [0003](../adr/ADR-0003-tenant-isolation.md) | $0 self-hosted |
| Queue/cache/limiter | Driver `database` (PostgreSQL), tanpa Redis di M1 | 0001, [0017](../adr/ADR-0017-rate-limiting.md) | $0 |
| Hosting | **Google Cloud**: 1 VM Compute Engine (Docker Compose, Caddy), Persistent Disk + snapshot, IP statis, GCS (backup, segel), Secret Manager | [0019](../adr/ADR-0019-gcp-deployment-and-runbook.md), [0020](../adr/ADR-0020-key-management-escrow-backup.md) | **Berbayar setelah trial**; butir harga di ADR-0019; approval Cost terpisah |
| Email | **Pilot: Gmail SMTP + App Password** (`smtp.gmail.com:587`; rahasia `MAIL_PASSWORD`); target pindah ke domain perusahaan | [0010](../adr/ADR-0010-email-delivery.md) | $0 |
| Third-party | HIBP range API (gratis, k-anonymity; **disetujui OD-6**); Let's Encrypt via Caddy; sslip.io (DNS pihak ketiga, pilot) | [0012](../adr/ADR-0012-account-credentials-mfa.md) | $0 |

### Indeks ADR
| ADR | Keputusan |
|---|---|
| [0001](../adr/ADR-0001-tech-stack.md) | Stack perusahaan: Laravel 13 + PostgreSQL 17 + React 19/Vite; Tailwind 3.4 dipertahankan |
| [0002](../adr/ADR-0002-modular-monolith.md) | Modular monolith, batas modul ditegakkan `deptrac` |
| [0003](../adr/ADR-0003-tenant-isolation.md) | RLS + scoping aplikasi + 4 peran DB per konteks |
| [0004](../adr/ADR-0004-identity-model.md) | Akun global + keanggotaan per tenant; akun staf terpisah |
| [0005](../adr/ADR-0005-system-login-verification.md) | Login sistem: halaman login EBP + authorization code PKCE + autentikasi ulang paksa + assertion Ed25519 |
| [0006](../adr/ADR-0006-sessions-and-revocation.md) | Sesi server-side Portal; sesi sistem terikat (akun, tenant, sistem), cek EBP ≤ 45 dtk + dorong |
| [0007](../adr/ADR-0007-system-integration-outbox.md) | Outbox transaksional, webhook bertanda tangan berbasis status, versi, retry 24 j, tarik lisensi ≤ 5 m |
| [0008](../adr/ADR-0008-machine-credentials.md) | Kunci mesin bearer (2 slot), tanda tangan Ed25519 EBP, registri sistem, CLI Admin teknis |
| [0009](../adr/ADR-0009-frontend-builds-and-hosts.md) | Dua build (portal, operator), tiga host, batasan bundel |
| [0010](../adr/ADR-0010-email-delivery.md) | SMTP perusahaan, antrian, batas per penerima |
| [0011](../adr/ADR-0011-anti-bot.md) | Proof-of-work self-hosted + honeypot + batas laju |
| [0012](../adr/ADR-0012-account-credentials-mfa.md) | argon2id, cek bocor HIBP, TOTP, 10 kode pemulihan |
| [0013](../adr/ADR-0013-audit-tamper-evidence.md) | Hash chain per aliran + segel bertanda tangan di luar DB |
| [0014](../adr/ADR-0014-time-and-scheduling.md) | UTC di simpanan, WIB di domain, status dari stempel, penjadwal idempoten |
| [0015](../adr/ADR-0015-operator-contact-source.md) | Kontak Operator dari konfigurasi server lewat `GET /public/config` |
| [0016](../adr/ADR-0016-concurrency-and-invariants.md) | Kunci baris tenant + constraint DB untuk invarian |
| [0017](../adr/ADR-0017-rate-limiting.md) | Limiter PostgreSQL dengan jeda bertahap, penghitung bersama |
| [0018](../adr/ADR-0018-dms-adaptation-handoff.md) | DMS multi-tenant satu instans + daftar perubahan D-01..D-15 (+ sekuens/penerimaan v0.2) |
| [0019](../adr/ADR-0019-gcp-deployment-and-runbook.md) | Topologi GCP satu VM, sslip.io + Caddy, biaya (butir untuk kalkulator), ketersediaan, runbook deploy/rollback |
| [0020](../adr/ADR-0020-key-management-escrow-backup.md) | Inventaris kunci, escrow kertas, backup lengkap (`ebp_backup`), segel off-host, pencabutan darurat |

## 3. System Context (C4 level 1)
```mermaid
flowchart LR
  Buyer["Calon pembeli"] -->|"HTTPS /beli"| EBP
  SA["Super Admin / Pengguna web"] -->|"HTTPS Portal"| EBP
  Op["Operator EBP"] -->|"HTTPS host Operator + MFA"| EBP
  TA["Admin teknis EBP"] -.->|"CLI di server"| EBP
  EBP["EBP Console & Portal\n(backend + 2 SPA)"]
  DMS["DMS (sistem terintegrasi #1)"]
  FUT["ERP, Asset Tracker, ... (kelak)"]
  SMTP[("SMTP perusahaan")]
  HIBP[("HIBP range API\n(gratis, k-anonymity)")]
  EBP -->|"webhook Ed25519 (events), GET katalog role"| DMS
  DMS -->|"kunci mesin: token, cek sesi, status lisensi"| EBP
  EBP -.->|"kontrak sama"| FUT
  EBP --> SMTP
  EBP --> HIBP
  SA -->|"login ulang di halaman EBP (ESLP), lalu kembali"| DMS
```
Batas kepercayaan: browser pengguna (tidak tepercaya) · EBP (sumber kebenaran lisensi, kuota, akun, kredensial, penugasan) · sistem terintegrasi (tepercaya hanya melalui kunci mesin / tanda tangan EBP; sumber kebenaran role & data bisnis) · SMTP · HIBP (hanya prefiks hash).

## 4. Containers (C4 level 2)
> v0.3: diagram dan tabel memakai **Caddy** (TLS otomatis, ADR-0019); tidak ada nginx. Peran DB v0.2: `ebp_app_tenant`, `ebp_app_account`, `ebp_app_operator`, `ebp_worker`, `ebp_integration` (pool FPM terpisah), `ebp_migrator`, `ebp_backup` (ADR-0003 Revisi v0.2). Lokasi hosting: satu VM GCP.
```mermaid
flowchart TB
  subgraph Browser
    SPA1["SPA portal\nConsole publik, Auth, Portal"]
    SPA2["SPA operator"]
  end
  subgraph Host["Satu host (Docker Compose)"]
    NGX["Caddy\nTLS (Let's Encrypt), HSTS/CSP,\nstatic SPA, 3 host"]
    API["Laravel API (PHP-FPM)\nmodular monolith"]
    WQ["Worker antrian\nqueue: outbox | mail | default"]
    SCH["Scheduler (cron per menit)"]
    PG[("PostgreSQL 17\nRLS, 4 peran")]
    SEAL[("Penyimpanan segel audit\nvolume/host terpisah")]
    BK[("Backup terenkripsi\nke target kedua")]
  end
  SPA1 -->|"portal.domain /api/v1 (cookie, CSRF)"| NGX
  SPA2 -->|"ops.domain /api/v1/operator"| NGX
  DMS["Sistem terintegrasi"] -->|"int.domain /integration/v1 (kunci mesin)"| NGX
  NGX --> API
  API --> PG
  WQ --> PG
  SCH --> PG
  WQ -->|"POST eventsUrl, GET catalogUrl (Ed25519)"| DMS
  WQ --> SMTP[("SMTP")]
  SCH --> SEAL
  PG --> BK
```
| Kontainer | Tanggung jawab | Komunikasi |
|---|---|---|
| Caddy | TLS otomatis, header keamanan, melayani aset SPA per host, proksi ke PHP-FPM; host Portal tak menyajikan `/operator/*`; pembatasan kasar per IP di lapisan aplikasi/firewall GCP (ADR-0017) | HTTPS masuk; FastCGI ke API |
| Laravel API | Semua logika domain; grup rute: `portal` (koneksi `ebp_app_tenant`/`ebp_app_account`), `operator` (`ebp_app_operator`), `integration` (`ebp_app_system`, auth kunci mesin) | PostgreSQL; antrian via DB |
| Worker | `outbox` (webhook + tarik katalog), `mail`, `default` (pekerjaan lain); proses terpisah dari image yang sama; membawa konteks tenant | PostgreSQL; HTTP keluar; SMTP |
| Scheduler | Kedaluwarsa kosmetik, pengingat 30/7/1, `audit:seal`, `audit:verify`, pembersih limiter/token, heartbeat | PostgreSQL |
| PostgreSQL | Satu-satunya penyimpanan stateful (data, sesi, antrian, cache, limiter, outbox, audit) | — |
| Segel audit & backup | Penyimpanan di luar jangkauan peran DB aplikasi | berkas append-only / enkripsi |

## 5. Frontend Architecture
- **Struktur** (ADR-0009): monorepo `apps/portal`, `apps/operator`, `packages/ui` (komponen, token Tailwind sesuai UI-UX §5.7, formatter lokal id-ID/WIB §5.6), `packages/api` (klien bertipe, galat, ETag). Main_Dashboard dipindah ke `apps/portal`.
- **Rute** (UI-UX §2.2): `portal` — Console publik (`/beli*`), Auth/Akun (`/masuk*`, `/mfa/daftar`, `/lupa-password`, `/reset-password/:token`, `/aktivasi/*`, `/undangan/:token`, `/email/konfirmasi/:token`, `/pilih-perusahaan`, `/profil`, `/sesi`), Portal `/t/{tenantId}/…`. `operator` — `/operator/*`. Guard klien memakai `GET /session` (status A–G UI-UX §3.0.2); **otoritas ada di server**.
- **Code splitting** per grup: `console-public`, `auth`, `portal-home`, `portal-admin`, `profile`; **three.js/R3F/drei hanya** di chunk `vendor-3d`, diimpor dinamis di Beranda setelah probe WebGL lulus (UI-UX §7.1); `qrcode` lazy di S11; anggaran bundel dijaga `size-limit` di CI.
- **State**: server state = TanStack Query (kunci selalu memuat `tenantId`; cache dikosongkan saat pindah tenant); UI state = React state/context kecil (`SessionProvider`, `TenantProvider` dari parameter URL — **tidak ada tenant global**, sehingga dua tab tenant berbeda tidak saling memengaruhi, FR-028); form = react-hook-form (tanpa zod; ADR-0001 v0.2) (validasi klien hanya panjang & kecocokan password, UI-UX §3.0.5; server tetap otoritas).
- **Sesi & waktu**: timer idle/12 jam diturunkan dari `idleExpiresAt`/`absoluteExpiresAt`/`serverNow` (A-06/A-07); `BroadcastChannel('ebp-sesi')` untuk aktivitas/keluar lintas tab, tanpa data tenant (UI-UX §3.0.3). Polling `GET /tenants/{id}/license/status` tiap 60 dtk saat tab terlihat (UI-UX §3.0.4).
- **Beranda 3D**: node dari `GET /tenants/{id}/systems`; `ERP_NODE` dihapus (FR-049); daftar aksesibel selalu tersedia; `PerformanceMonitor`, `frameloop="demand"`, anggaran Stars/Sparkles/DPR sesuai UI-UX S16.
- **API client**: tipe ditulis tangan dari API-SPEC lalu dihasilkan dari `openapi.yaml` (S6/S8); `If-Match`/ETag otomatis untuk mutasi; penanganan `LINK_INVALID`/`RATE_LIMITED`/`SESSION_LIMITED` terpusat; "Kode referensi" dari `correlationId`.
- **Keamanan klien**: CSP `script-src 'self'`; tidak menyimpan token/rahasia di `localStorage` (hanya preferensi tampilan non-sensitif); parameter `kembali` allow-list (UI-UX §3.0.2); semua teks Bahasa Indonesia dari satu modul string.

## 6. Backend Architecture
### 6.1 Lapisan
`Http` (controller, FormRequest, resource) → `Application` (use case/command, transaksi, otorisasi) → `Domain` (aturan, state machine, `LicensePeriod`, `Money`, `Wib`) → `Infrastructure` (Eloquent, mail, HTTP klien). Controller tipis; transaksi dibuka di Application layer.

### 6.2 Modul (bounded context; `app/Domain/<Modul>`)
```mermaid
flowchart LR
  SK["SharedKernel\nClock/Wib, Money, Ids, Tenancy ctx,\nRateLimit, AntiBot, Idempotency"]
  TL["Tenancy & Licensing"]
  OP["Orders & Pricing"]
  ID["Identity & Auth\n(akun, MFA, sesi, reset)"]
  MB["Membership & Invitations"]
  AS["Assignments & RoleCatalog"]
  IN["Integration\n(registri, kunci mesin, ESLP, cek sesi,\nstatus lisensi, outbox/sync)"]
  AU["Audit"]
  NT["Notifications & Email"]
  ST["Staff (Operator & Admin teknis)"]
  OP --> TL
  OP --> MB
  MB --> TL
  MB --> ID
  AS --> MB
  AS --> TL
  IN --> AS
  IN --> MB
  IN --> ID
  IN --> TL
  ST --> OP
  ST --> ID
  OP -.->|"event"| NT
  MB -.->|"event"| NT
  TL -.->|"event"| IN
  MB -.->|"event"| IN
  AS -.->|"event"| IN
  ID -.->|"event"| IN
  TL -.->|"event"| AU
  MB -.->|"event"| AU
  ID -.->|"event"| AU
  OP -.->|"event"| AU
  ST -.->|"event"| AU
```
| Modul | Tanggung jawab | Data milik | Catatan utama |
|---|---|---|---|
| **Tenancy & Licensing** | Tenant, `license_periods` (append-only), `license_systems`, slot total, status lisensi dihitung dari stempel, `license_version`, banner/status | `tenants`, `license_periods`, `license_systems` | `LicensePeriod` satu-satunya tempat aturan tanggal (ADR-0014); kunci baris tenant (ADR-0016) |
| **Orders & Pricing** | Daftar harga, pesanan (baru/slot/sistem/perpanjangan), kuotasi prorata, konfirmasi/tolak/batalkan/kedaluwarsa; memanggil `ProvisioningService` saat konfirmasi | `price_items`, `orders`, `payment_references`, `order_sequences`, `idempotency_keys` | Harga dikunci saat pengajuan; konfirmasi atomik FR-004 |
| **Identity & Auth** | Akun, password (argon2id), reset, perubahan email, MFA TOTP + kode pemulihan, sesi portal (level), tantangan, limiter, log akun | `accounts`, `credentials`, `mfa_*`, `account_sessions`, `auth_challenges`, `one_time_tokens`, `rate_limit_counters` | Tidak pernah dipanggil langsung oleh peran tenant (hanya view nama+email) |
| **Membership & Invitations** | Keanggotaan, undangan, aktivasi (pembeli), aktivasi ulang, hapus/aktifkan kembali, Super Admin, penghitungan slot | `memberships`, `invitations` | Semua perintah di bawah kunci tenant; `sync_version` dinaikkan di sini |
| **Assignments & RoleCatalog** | Penugasan (sistem + role), penugasan otomatis Super Admin (FR-019), cache katalog role dari sistem, `needs_review`, proksi `GET …/roles` | `assignments`, `role_catalog_cache` | Validasi `roleCode` terhadap katalog |
| **Integration** | Registri sistem, kunci mesin, JWKS/penandatangan, ESLP (transaksi login, kode, assertion), cek sesi, feed status lisensi, **outbox**/pengirim, status sinkronisasi, penarik katalog | `systems`, `system_credentials`, `system_login_transactions`, `authorization_codes`, `outbox_events` | Antarmuka kontrak beku (API-SPEC §7); contract test |
| **Audit** | Penulisan append-only bertautan hash (3 cakupan), segel, verifikasi, redaksi retensi | `*_audit_entries`, `audit_payloads`, `audit_chain_heads`, `audit_seals` | Ditulis dalam transaksi bisnis yang sama |
| **Notifications & Email** | Templat Indonesia, antrian email, batas per penerima, pengingat 30/7/1, peringatan Admin teknis | `email_log`, `reminder_log` | Tanpa menyimpan isi email bertoken |
| **Staff (Operator & Admin teknis)** | Akun staf, auth Operator (MFA wajib), operasi Operator (pesanan, harga, lisensi baca, nonaktif/pulihkan akun), CLI Admin teknis | `staff_accounts` | Operator hanya lewat peran DB `ebp_app_operator` |
| **SharedKernel** | `Clock`/`Wib`, `Money`, ID UUIDv7, konteks tenancy (GUC), limiter, anti-bot PoW, idempotensi | — | Tidak bergantung ke modul lain |

Aturan dependensi (`deptrac`): panah penuh = pemanggilan Application Service publik; panah putus = domain event dalam transaksi (outbox/audit/email). Tidak ada akses Model lintas modul.

**Koreksi siklus (BE-12, v0.2)**: panah `OP → AS`/`MB → AS` pada diagram membentuk siklus dengan `AS → MB`; diselesaikan dengan **port**: `Assignments` mendefinisikan antarmuka `AssignmentCreator`/`AutoAssignmentPort` yang dipanggil Membership/Orders **hanya lewat domain event** (`MemberAccepted`, `SystemLicensed`, `SuperAdminChanged`) dan listener di modul Assignments dalam transaksi yang sama; tidak ada panah penuh dari OP/MB ke AS. Tabel `idempotency_keys` dan `rate_limit_counters` dipindah ke **SharedKernel**; `Identity → Notifications` ditambahkan sebagai panah event (email reset/pemberitahuan). `deptrac` memuat aturan ini.

### 6.3 Pekerjaan latar
| Antrian/proses | Pekerjaan | Idempotensi |
|---|---|---|
| `outbox` | Kirim event ke sistem, tarik katalog role | `eventId`, versi per kunci |
| `mail` | Kirim email | Tabel log + kunci tujuan |
| `default` | Pembersihan token/limiter/idempotensi, sinkronisasi penuh | Aman diulang |
| Scheduler | Kedaluwarsa kosmetik, pengingat (unik `(tenant, periode, N hari)`), `audit:seal`/`verify`, heartbeat | Status dari stempel; job terlambat tidak berdampak (PRD §7.0) |

### 6.4 CLI Admin teknis (tanpa UI di M1)
Lihat ADR-0008: `ebp:system:*`, `ebp:system:credential:*`, `ebp:signing-key:rotate`, `ebp:sync:resync`, `ebp:outbox:dead-letters`, `ebp:staff:*`. **Admin teknis adalah batas kepercayaan (SEC-3)**: perintah hanya lewat **pembungkus** `ebp-admin <subperintah>` dengan `sudo` per-perintah (daftar putih), **tanpa shell root, tanpa `psql`, tanpa membaca berkas rahasia**; akses darurat (*break-glass*) hanya pemilik dan diaudit; `ebp:staff:reset-mfa` butuh dua orang; tiap perintah menulis audit platform; tanpa akses ke data bisnis tenant (view antrian tanpa muatan: hanya id, tenant, sistem, status, umur).

## 7. Data and Tenant Isolation Strategy
Rincian keputusan: ADR-0003, ADR-0004, ADR-0013, ADR-0016.
- **Kelas data**: global-akun (accounts, MFA, sesi, log akun) · tenant-scoped (keanggotaan, penugasan, undangan, lisensi, audit tenant, outbox) · pesanan (tenant null sampai konfirmasi) · platform (sistem, harga, staf, audit Operator).
- **Isolasi berlapis**: (1) otorisasi aplikasi + trait scoping; (2) RLS `ENABLE`+`FORCE` per tabel tenant dengan GUC `app.tenant_id` transaction-local (fail closed bila kosong); (3) **empat peran DB** dengan grant minimal — peran tenant tidak punya grant ke `accounts`; Operator tidak punya grant ke keanggotaan/penugasan/audit tenant; (4) FK komposit `(tenant_id, id)`; (5) cache/job/file terikat tenant; (6) uji meta skema + uji lintas tenant per endpoint di CI.
- **Akun lintas tenant**: tenant hanya melihat nama + email lewat `v_tenant_members`; `accountId` tidak keluar ke API tenant; undangan tidak membocorkan keberadaan akun di tenant lain.
- **Konkurensi**: kunci baris `tenants` + constraint unik/parsial (ADR-0016); slot dihitung dari fakta dan stempel.
- **Waktu**: `timestamptz` UTC + `date` WIB; status dari stempel (ADR-0014).
- **Enkripsi at-rest (NFR-008)**: PostgreSQL tanpa TDE bawaan → volume data terenkripsi (LUKS/dm-crypt) di host, backup terenkripsi `age`; rahasia TOTP dienkripsi aplikasi (kunci terpisah); NPWP/no. HP disamarkan di UI/log; data produksi tidak dipakai di non-produksi (data uji sintetis).
- **Retensi/anonimisasi**: audit ≥ 5 tahun lalu redaksi muatan tanpa merusak rantai; data akun: anonimisasi setelah penutupan sesuai kebijakan retensi (ditetapkan di Security Plan S7); inventaris data pribadi (nama, email, no. HP, NPWP, IP/UA di audit) disusun S7.
- **Skema rinci** (kolom, indeks, policy): tanggung jawab database-engineer di S6, mengikuti kelas dan aturan di atas.

## 8. Integrations and API Communication
- **Gaya**: REST/JSON `camelCase`, `/api/v1`, galat `{error:{code,message,details,correlationId}}`, paginasi `page/pageSize`, ETag/`If-Match`, `Idempotency-Key` — [API-SPEC](../api/API-SPEC.md). **Kontrak §7 beku di Gate S5.**
- **Ringkasan inventaris**: Portal/Console 68 endpoint, Operator 25 endpoint, kontrak integrasi 9 endpoint (7 milik EBP, 2 milik sistem) + 6 tipe event.

| Sistem | Tujuan | Protokol | Auth | Penanganan gagal |
|---|---|---|---|---|
| DMS (dan sistem lain) → EBP | Tukar kode login (ESLP), cek sesi ≤ 45 dtk, tarik status lisensi ≤ 5 m, hint katalog | HTTPS REST (`int.<domain>`) | Kunci mesin `ebpk_…` 2 slot | Login/sesi **fail closed**; hanya baca bila status basi ≥ 24 j |
| EBP → DMS | Event penugasan/profil/lisensi/sesi; tarik katalog role | HTTPS POST/GET ke URL terdaftar | Tanda tangan Ed25519 + JWKS | Outbox, retry bertahap ≤ 24 j, antrian gagal + peringatan, resync |
| Browser ↔ EBP ↔ sistem | Verifikasi kredensial (ESLP) | OAuth2 authorization code + PKCE, autentikasi ulang paksa | `state`, PKCE, `redirect_uri` persis, kode 120 dtk sekali pakai | Fail closed; tanpa pengalihan ke URL tak terdaftar |
| SMTP | Email transaksional | SMTP + TLS, antrian | Kredensial env | Retry, pesanan tetap ada |
| HIBP range API | Cek password bocor | HTTPS, prefiks 5 hex | tanpa | Cadangan daftar lokal, fail-open |

### 8.1 Alur kunci
```mermaid
sequenceDiagram
  autonumber
  participant A as Super Admin (browser)
  participant API as EBP API
  participant PG as PostgreSQL
  participant W as Worker outbox
  participant D as DMS
  A->>API: DELETE /tenants/{t}/members/{m} (If-Match)
  API->>PG: BEGIN; set app.tenant_id; lock tenants; cek Super Admin terakhir
  API->>PG: membership=removed, assignments nonaktif, slot kembali, sync_version++
  API->>PG: INSERT outbox_events (membership.deactivated), INSERT audit (hash chain); COMMIT
  API-->>A: 204 (Portal: akses ditolak seketika, otorisasi per request)
  par dorong (prioritas)
    W->>D: POST eventsUrl membership.deactivated (Ed25519)
    D->>D: akhiri sesi (tid, aid)
  and tarik (jaminan batas)
    D->>API: sessions/check (sesi tertua > 45 dtk)
    API-->>D: valid=false reason=membership_removed
  end
  Note over D: Pengguna yang dihapus tidak dapat memakai DMS paling lambat T0+45 dtk + latensi (<60 dtk)
```

## 9. Deployment View (Google Cloud, satu VM — ADR-0019/0020)
> **Bukan zero-cost permanen.** Pilot berjalan di atas **kredit free trial Google Cloud** (biaya nol selama trial; nilai/tanggal berakhir dikonfirmasi pemilik). Provisioning menunggu **approval Cost terpisah** (butir harga: ADR-0019 §Biaya). Setelah trial: **OD-10 diputuskan** — lanjut GCP berbayar dengan record approval Cost (berisi harga Pricing Calculator) dibuat sebelum trial berakhir.
```mermaid
flowchart TB
  Internet(("Internet")) --> FW["Firewall VPC: 80/443 saja\nSSH hanya via IAP"]
  FW --> CDY["Caddy :443 (Let's Encrypt per host)\nportal.IP.sslip.io | ops.IP.sslip.io | int.IP.sslip.io"]
  subgraph VM["1 VM Compute Engine (asia-southeast2), Docker Compose, IP eksternal statis"]
    CDY --> FPM["php-fpm pool portal/ops"]
    CDY --> FPI["php-fpm pool integration (UID terpisah)"]
    W1["worker-outbox"]:::w
    W2["worker-mail (Gmail SMTP 587)"]:::w
    W3["worker-default"]:::w
    CR["scheduler (cron)"]:::w
    SG["seal-signer (UID terpisah)"]:::w
    FPM --> PG[("postgres 17\nPersistent Disk")]
    FPI --> PG
    W1 --> PG
    W2 --> PG
    W3 --> PG
    CR --> PG
  end
  PG -->|"dump age + manifest"| B1[("GCS bucket backup\n(retensi, region lain bila anggaran)")]
  PG -.->|"snapshot PD harian"| SNAP[("Snapshot PD")]
  SG -->|"segel audit (write-only)"| B2[("GCS bucket audit-seals\nretention terkunci")]
  SM[("Secret Manager\n(dibaca hanya oleh deploy.sh pemilik;\nVM tanpa secretAccessor)")] -.->|"didorong saat deploy"| VM
  MON[("Cloud Monitoring uptime check\n(di luar VM)")] -.-> CDY
  classDef w fill:#eef,stroke:#88a
```
- **Lingkungan** (OPS-9): `dev` (lokal, Docker Compose, Mailpit), `staging` (**proyek compose terpisah + basis data terpisah**, VM sementara atau VM sama bila memadai; PostgreSQL mayor sama; NTP aktif; data sintetis; sistem dummy + DMS uji; restore drill di sini), `prod`. Konfigurasi dari Secret Manager/env; tak pernah di git (gitleaks + aturan `ebpk_`).
- **OD-1 (diputuskan)**: hostname pilot **`portal.<ip-dashed>.sslip.io`, `ops.…`, `int.…`** dari IP eksternal statis; hostname = konfigurasi env (`EBP_*_HOST`); Caddy menerbitkan Let's Encrypt **per hostname**; cookie per host (`__Host-` tetap berlaku); **tanpa HSTS preload**; pindah IP/domain = konfigurasi + **daftar ulang URL sistem lewat CLI FR-054**; tautan email memakai hostname Portal; **risiko ketergantungan DNS pihak ketiga sslip.io** (mitigasi: pindah ke subdomain perusahaan sebelum penjualan komersial; R-13). Rincian: ADR-0019. `<domain>` di dokumen = nilai env ini.
- **CI/CD dan deploy/rollback** (OPS-8, OD-9: **pemilik sendiri** memegang akses deploy): CI gratis (lint, uji, `deptrac`, `size-limit`, audit, gitleaks) → image ke **GHCR (gratis)** dirujuk **digest** → gerbang persetujuan manual: pemilik menjalankan `deploy.sh <digest>` lewat IAP; pra-deploy snapshot + dump; migrasi **expand/contract** dengan peran `ebp_migrator`; rilis graceful (`stop_grace_period`, `queue:restart`); verifikasi `/healthz` `/readyz`; rollback = digest sebelumnya. Runbook lengkap: ADR-0019.
- **Backup** (NFR-012, SEC-6, OPS-4): jalur A dump logis harian oleh peran `ebp_backup` (BYPASSRLS, **bukan** `--enable-row-security`) + `pg_dumpall --globals-only` + manifest jumlah baris, dienkripsi `age` ke bucket GCS; jalur B snapshot Persistent Disk harian (**crash-consistent**; **dump logis adalah jalur utama pemulihan**, snapshot untuk pemulihan cepat dan wajib diuji); retensi **7 harian/4 mingguan/12 bulanan**; peringatan umur backup > 26 jam/gagal; **uji restore bulanan** dengan rekonsiliasi jumlah baris, `audit:verify`, uji ESLP, dan dekripsi memakai escrow kertas (OD-5); lingkungan restore diperlakukan seperti produksi; RPO ≤ 24 j; RTO termasuk TTL DNS (ADR-0020).
- **Segel audit** (OPS-2): bucket `audit-seals` terpisah, retention terkunci, akun write-only, penanda tangan di kontainer/UID terpisah; cakupan perlindungan dinyatakan jujur (ADR-0020 §4).
- **Escrow kunci** (OPS-3, **OD-5 diputuskan: kertas offline**): satu **passphrase induk** melindungi bundel escrow terenkripsi di GCS; lembar kertas pendek dipegang pemilik (ADR-0020 §2); diverifikasi di uji restore bulanan.
- **Pemeliharaan**: di luar 07:00–19:00 WIB Sen–Sab (NFR-011). **Hak istimewa**: akun OS Admin teknis terpisah dari akun deploy (SEC-3); kredensial DB per peran di Secret Manager; service account VM khusus.

## 10. Scalability, Availability and Observability
### 10.1 Sizing dan titik patah (scalability-assessment)
Asumsi: uji coba 2 tenant; target "banyak perusahaan" ≈ 100 tenant × ≤ 700 anggota (100 seat × 7 slot) ≈ 70.000 akun; puncak NFR: 50 pengguna bersamaan, 50 req/dtk.

| Beban | Perkiraan | Titik patah pertama | Tindakan bila tercapai |
|---|---|---|---|
| Request API | 50 req/dtk ≪ kapasitas satu host PHP-FPM + PostgreSQL | CPU hash argon2id saat lonjakan login (≈19 MiB/hash; dibatasi jumlah worker) | Naikkan worker/CPU; atur ulang parameter; antrian login tidak diperlukan |
| `sessions/check` | ≤ 1 per 45 dtk per pengguna aktif sistem (≈ 1–2 req/dtk untuk 50 pengguna) | Latensi query keanggotaan/penugasan | Indeks `(tenant_id, account_id)`; cache per-request singkat bila perlu |
| Outbox | Perubahan manusia: puluhan/menit | Poller 1 dtk + `FOR UPDATE SKIP LOCKED` pada tabel besar | Indeks parsial `(state, next_attempt_at)`, retensi event terkirim 90 hari, `LISTEN/NOTIFY`, lalu Redis bila > beberapa ratus event/dtk |
| Audit | Beberapa entri/aksi; kunci kepala rantai per aliran | Kontensi aliran `anon:*` saat serangan | 16 shard + batas laju |
| Limiter/antrian di PostgreSQL | Tulis kecil per percobaan | Vacuum/bloat tabel counter | Pembersih jendela, autovacuum disetel; pindah ke Redis bila perlu (ADR-0001) |
| Ukuran data | 70 rb akun, audit ~ jutaan baris/5 th | Paginasi offset pada audit besar | Indeks `(tenant_id, occurred_at)`; pertimbangkan keyset pagination (kontrak tetap) |

Skala vertikal dahulu; modular monolith dapat dipecah kelak (worker/integration). Tidak ada kebutuhan HA di M1.

### 10.2 Ketersediaan dan kegagalan
| Skenario | Dampak | Perilaku |
|---|---|---|
| EBP mati/tak terjangkau dari sistem | Tidak ada login baru; sesi sistem berjalan berhenti setelah ≤ 45 dtk tanpa cek (fail closed) | Pesan "Layanan tidak dapat diverifikasi"; lihat T-S5-01 |
| Sistem (DMS) mati | Event menumpuk di outbox; EBP tetap normal | Retry ≤ 24 j → antrian gagal + peringatan; resync |
| SMTP mati | Pesanan/transaksi tetap ada; email antre | Retry bertahap; peringatan |
| Worker/scheduler mati | Event/email tertunda; status lisensi tetap benar (dari stempel) | Heartbeat + peringatan "job terlambat" |
| VM tunggal mati | Seluruh EBP mati | Pulihkan dari snapshot PD ke VM baru (target kerja ≤ 1–2 j) atau dump (RTO ≤ 4 j); **anggaran henti NFR-011 ≈ 1,56 j/bulan** (312 j jendela × 0,5%) sehingga satu insiden RTO 4 j melampaui target bulan itu — **risiko DITERIMA pemilik (OD-4)**; NFR-011 = best-effort selama pilot (T-S5-06) |
| HIBP mati | Cek bocor memakai daftar lokal | Fail-open + metrik |

### 10.3 Observability
- **Log**: JSON terstruktur (Monolog) dengan `correlationId` (`X-Request-Id`), `tenant_id` hash-aman, tanpa password/token/rahasia (scrubber + uji); log akses Caddy tanpa query token (path token disamarkan), rotasi log Docker.
- **Metrik** (Laravel Pulse atau Prometheus + Grafana self-hosted; gratis): p95 latensi per rute, error rate, antrian (`outbox_lag_seconds`, `dead_letter_count`, `mail_queue_age_p95`), `sessions_check_latency`, login gagal/429, umur job terakhir (heartbeat), ukuran tabel limiter/outbox, `audit_verify_ok`, `license_poll_age_per_system`.
- **Peringatan (OD-7 diputuskan: hanya email lewat Gmail SMTP; OPS-5)**: dead-letter > 0, outbox lag > 60 dtk, mail age > 2 mnt, job terlambat > 10 mnt, `audit:verify` gagal, kunci mesin gagal berulang, restore bulanan terlewat, umur backup > 26 jam/gagal, sertifikat < 14 hari, disk > 80%, kontainer restart berulang, penggunaan kuota Gmail > 80%, budget GCP. **Risiko yang diterima**: peringatan dari VM **senasib dengan host dan SMTP** (VM mati atau Gmail terhenti ⇒ peringatan tidak terkirim). **Mitigasi WAJIB (O-V1, v0.3)**: **Cloud Monitoring uptime check** terhadap `https://portal.<…>/healthz` dan `/readyz` dari ≥ 2 lokasi, dengan **saluran notifikasi email milik Cloud Monitoring sendiri** (bukan SMTP/Gmail aplikasi), sehingga VM mati atau Gmail diblokir tetap memicu peringatan. Rotasi log kontainer Docker (`max-size`/`max-file`) wajib.
- **Health**: `/healthz`, `/readyz`; uji sintetis ESLP dengan sistem dummy tiap 5 menit di staging.
- **Pelacakan galat**: log + (opsional) GlitchTip/Sentry self-hosted; tidak memakai SaaS berbayar.

## 11. NFR Mapping and Traceability
### 11.1 Setiap NFR → taktik arsitektur
| NFR | Taktik | ADR / bagian |
|---|---|---|
| NFR-001 ASVS L2 | Checklist ASVS dipetakan ke kontrol di bawah; verifikasi S7/S10; semua area (portal, console, operator, integrasi) | ADR-0003/5/6/12/13/17 |
| NFR-002 password | argon2id, ≥ 12, cek bocor HIBP + daftar lokal, rehash | ADR-0012 |
| NFR-003 pembatasan | Limiter PostgreSQL per akun & IP, jeda bertahap, penghitung bersama portal+sistem, email pemberitahuan | ADR-0017 |
| NFR-004 token | 256 bit, hash SHA-256, `hash_equals`, sekali pakai, supersede, respons seragam | ADR-0012 |
| NFR-005 isolasi tenant | RLS + scoping + peran DB + FK komposit + uji meta/lintas tenant; cache/job terikat tenant | ADR-0003, ADR-0004 |
| NFR-006 komunikasi | TLS 1.2+, HSTS, CSP ketat, cookie `__Host-`/HttpOnly/Secure/SameSite, CSRF token + Origin, `no-referrer` pada halaman token | ADR-0006, ADR-0009 |
| NFR-007 audit | Hash chain per aliran + segel bertanda tangan di luar DB, append-only, retensi ≥ 5 th | ADR-0013 |
| NFR-008 PDP | Inventaris data, redaksi retensi, masking NPWP/HP, enkripsi at-rest (LUKS + backup `age`), data uji sintetis, prosedur notifikasi 3×24 j (S7) | §7, ADR-0013 |
| NFR-009 performa Portal | Chunk per rute, 3D lazy, daftar sistem ringan, bundel ≤ 250 KB non-Beranda | ADR-0009 |
| NFR-010 performa API | Indeks, transaksi singkat (tanpa I/O jaringan di dalam kunci), paginasi, p95 dipantau; uji beban S9 | ADR-0016, §10 |
| NFR-011 ketersediaan | Host tunggal + worker terpisah + health + pemeliharaan di luar jam kerja + Uptime Kuma; risiko dicatat | §9, §10, T-S5-06 |
| NFR-012 backup | Dump terenkripsi harian, target kedua, restore bulanan | §9 |
| NFR-013 konkurensi | Kunci tenant + constraint unik/parsial + urutan kunci + uji N paralel | ADR-0016 |
| NFR-014 zona waktu | UTC di simpanan, WIB hanya di `Wib`/`LicensePeriod`, jam DB, uji 16:59 UTC | ADR-0014 |
| NFR-015 bahasa | Templat email dan string UI Bahasa Indonesia, pesan galat id | ADR-0010, API-SPEC §2 |
| NFR-016 WCAG 2.2 AA | Desain UI-UX; anti-bot PoW tanpa interaksi; daftar alternatif 3D; verifikasi S9 | ADR-0011, ADR-0009 |
| NFR-017 browser | Build target browser modern (2 versi), E2E lintas browser | ADR-0009 |
| NFR-018 email | SMTP perusahaan, antrian khusus, batas per penerima, SPF/DKIM/DMARC, metrik umur antrian | ADR-0010 |
| NFR-019 biaya | Semua komponen OSS self-hosted; pengecualian gratis dimintakan persetujuan | APR-0005 |
| NFR-020 integrasi tanpa ubah kode | Registri sistem + kontrak beku + sistem dummy + CLI | ADR-0007, ADR-0008 |
| NFR-021 pencabutan ≤ 60 dtk | Sesi Portal server-side (seketika) + cek sistem ≤ 45 dtk + dorong prioritas + epoch/versi | ADR-0006, ADR-0007 |
| NFR-022 formulir publik | PoW self-hosted + honeypot + batas 5/jam/IP & 3/hari/email + validasi server | ADR-0011 |

### 11.2 Kelompok FR → modul
| Kelompok FR | Modul pemilik | Kolaborator |
|---|---|---|
| FR-001–008, 013, 015, 016 (pesanan, harga, prorata) | Orders & Pricing | Tenancy & Licensing, Notifications |
| FR-004, 009–012 (aktivasi, lisensi, hanya baca, peringatan) | Tenancy & Licensing | Orders, Membership, Notifications, Integration (`license.updated`) |
| FR-014, 045, 046 (Operator, Admin teknis, pemulihan) | Staff | Identity, Orders, Integration |
| FR-020, 024–027 (login, reset, profil, MFA, sesi) | Identity & Auth | Notifications, Audit |
| FR-021, 036–038, 050 (tampilan sistem, penugasan, katalog) | Assignments & RoleCatalog | Integration, Membership |
| FR-022, 023, 051–055 (login sistem, kontrak, hanya baca di sistem) | Integration | Identity, Assignments, Tenancy |
| FR-028, 047, 060–062 (multi-tenant, pemilih tenant, paginasi) | SharedKernel + semua modul (RLS) | Frontend `TenantProvider` |
| FR-030–035, 039, 040, 043, 018, 019 (undangan, hapus, Super Admin, aktivasi ulang) | Membership & Invitations | Assignments, Tenancy (slot), Notifications |
| FR-041 (sistem tak mengelola pengguna web) | Integration (kontrak) + DMS (ADR-0018 D-07) | — |
| FR-042, 044 (audit, log akun) | Audit | Semua modul (event) |
| FR-049 (3D inti netral, idle) | Frontend (Portal) | Identity (stempel sesi) |
| FR-055 (Driver/Helper DMS) | DMS (ADR-0018 D-09) | Kontrak: tidak ada dampak di EBP |

## 12. Risks & Open Decisions
| Risk | Mitigation | Owner |
|---|---|---|
| R-1 `ProvisioningService` memakai peran sistem dari rute Operator (jalur hak istimewa) | Otorisasi Operator sebelum; uji khusus; review security-engineer; audit ganda | security-engineer |
| R-2 Kesalahan RLS/grant membuka data lintas tenant | Uji meta skema + lintas tenant + uji peran Operator; code review wajib untuk migrasi | database-engineer |
| R-3 Ketergantungan keras sistem pada EBP (fail closed) | Disengaja; metrik/uptime; T-S5-01 untuk keputusan produk | product-analyst |
| R-4 DMS belum multi-tenant → jadwal integrasi | ADR-0018 D-01..D-15; change entry DMS; sistem dummy untuk uji EBP lebih dulu | koordinator |
| R-5 Deliverabilitas email (SPF/DKIM, SMTP perusahaan belum dikonfirmasi) | ADR-0010 cadangan Postfix; uji staging; konfirmasi pemilik | devops-engineer |
| R-6 Host tunggal (NFR-011/012) | Backup + restore teruji; pemeliharaan di luar jam; opsional standby dingin | devops-engineer |
| R-7 Rahasia (kunci audit, APP_KEY, TOTP, kunci Ed25519, kunci mesin) bocor atau hilang | Secret Manager + tmpfs, UID terpisah, rotasi, gitleaks; escrow kertas + bundel terenkripsi; runbook pencabutan darurat; diuji bulanan (ADR-0020) | devops-engineer |
| R-12 Ketergantungan pada satu orang (pemilik memegang deploy, escrow kertas, akun GCP/Gmail) | Dokumentasi runbook, restore drill, lembar kedua escrow; penunjukan penerus = keputusan pemilik pasca-M1 | pemilik |
| R-13 sslip.io (DNS pihak ketiga) dan batas laju Let's Encrypt bersama | Pindah ke subdomain perusahaan sebelum penjualan komersial (gerbang rilis); simpan sertifikat, perpanjang ≥ 30 hari lebih awal, alert | devops-engineer |
| R-14 Peringatan aplikasi senasib dengan host dan Gmail (OD-7 diterima) | **Wajib (O-V1)**: Cloud Monitoring uptime check (`/healthz`, `/readyz`, ≥ 2 lokasi) dengan saluran email milik Cloud Monitoring sendiri, independen dari VM dan Gmail aplikasi | devops-engineer |
| R-15 Gmail pribadi: kuota harian, deliverabilitas, salinan "Terkirim" bertoken, data pribadi di layanan konsumen | Batas harian aplikasi, akun khusus pilot, token berumur pendek, pindah ke domain perusahaan sebelum produksi (ADR-0010) | devops-engineer |
| R-8 Kebocoran PII via log/audit | Scrubber + daftar field terlarang + uji; masking | backend-engineer |
| R-9 Antrian/limiter di PostgreSQL tidak cukup pada pertumbuhan | Metrik lag; jalur migrasi ke Redis (ADR-0001) | system-architect |
| R-10 Phishing halaman login EBP (pengguna terbiasa mengetik password di domain EBP dari tautan sistem); **v0.3 (S-V3): hostname `*.sslip.io` bersifat publik dan murah ditiru — penyerang dapat mendaftarkan IP/hostname mirip (`portal.<ip-lain>.sslip.io`)** | Nama sistem + tenant di halaman, kode anti-phishing pada email, edukasi pengguna pilot untuk hanya memakai tautan dari email EBP/bookmark, `redirect_uri` terdaftar persis, **pindah ke subdomain perusahaan sebelum penjualan komersial (gerbang rilis)**; HSTS preload tidak dipakai | security-engineer |
| R-11 Beban verifikasi akses `needs_review`/role dihapus pada skala | Cache katalog 15 mnt; indeks | backend-engineer |
| OQ-1 (OD-1) | ~~Domain/hostname~~ **Diputuskan**: sslip.io dari IP statis + Caddy/Let's Encrypt per host | — |
| OQ-2 (OD-3) | ~~SMTP~~ **Diputuskan**: Gmail SMTP App Password (pilot) | — |
| OQ-3 | Nilai kontak Operator (ADR-0015) — **masih perlu diisi pemilik** (konfigurasi, bukan keputusan arsitektur) | pemilik |
| OQ-4 (OD-2) | ~~Lokasi segel/backup~~ **Diputuskan**: bucket GCS terpisah (ADR-0019/0020) | — |
| OQ-5 | Nilai kredit dan tanggal akhir free trial GCP; harga dari Pricing Calculator untuk approval Cost (OD-10) | pemilik |

## 13. Temuan untuk product-analyst
Tidak ada perilaku PRD/flow/desain yang diubah. Butir di bawah adalah celah atau konfirmasi yang diperlukan; arsitektur sudah memilih perilaku bawaan yang aman (kolom "Bawaan arsitektur").

| ID | Requirement | Temuan | Bawaan arsitektur sementara | Status |
|---|---|---|---|---|
| T-S5-01 | NFR-021, FR-023(c) | Jaminan ≤ 60 dtk untuk **sesi sistem yang berjalan** hanya dapat dipenuhi bila sistem gagal-tertutup ketika EBP tak terjangkau (tidak ada cek sukses > 45 dtk). Artinya EBP menjadi dependensi keras untuk sesi berjalan, bukan hanya login baru; gangguan jaringan EBP↔sistem ≥ ~1 menit mengeluarkan semua pengguna sistem. PRD hanya mengatur fail closed untuk login. | Fail closed (ADR-0006). Alternatif bila produk menolak: masa tenggang cek (mis. 5 menit) dengan risiko pencabutan tertunda saat partisi jaringan | Perlu konfirmasi |
| T-S5-02 | FR-023, NFR-021 | PRD tidak menetapkan **umur sesi sistem** (idle/absolut) selain token akses ≤ 15 menit; tanpa batas absolut, refresh dapat berlangsung tanpa verifikasi ulang kredensial. | Absolut ≤ 12 jam, idle ≤ 30 menit, refresh hanya setelah cek EBP (sejajar FR-027) | Perlu konfirmasi |
| T-S5-03 | FR-005, FR-006, FR-007, FR-008 | Slot/sistem tambahan yang diajukan **setelah perpanjangan dikonfirmasi tetapi sebelum periode baru mulai** (perpanjangan sebelum habis): "berakhir bersamaan dengan lisensi utama" bisa berarti akhir periode lama atau baru; basis prorata (sisa hari ÷ hari masa berjalan) ikut berbeda. PRD hanya mengatur pesanan tertunda yang kedaluwarsa saat perpanjangan. | Model `license_periods` mendukung keduanya; implementasi menunggu keputusan. Usulan: aplikasikan ke periode **baru** (akhir = akhir periode baru, prorata terhadap periode baru dari tanggal mulainya) | Perlu keputusan |
| T-S5-04 | FR-042 | "Panggilan API integrasi" dicatat di audit: polling `license-status` dan `sessions/check` berfrekuensi tinggi akan membanjiri log. | Mutasi/penting diaudit per kejadian; polling diaudit sebagai ringkasan per sistem per menit (ADR-0013) | Perlu konfirmasi |
| T-S5-05 | FR-005 | Slot tambahan "bilangan bulat ≥ 1" tanpa batas atas (juga total slot); berisiko input salah/penyalahgunaan dan melebihi asumsi skala. | Validasi server: ≤ 1.000 slot per pesanan; total slot per tenant ≤ 10.000 (usulan) | Perlu keputusan |
| T-S5-06 | NFR-011, NFR-012 | **Hitungan dikoreksi (OPS-1)**: jendela NFR-011 = 12 j × 26 hari ≈ 312 j/bulan; 99,5% ⇒ anggaran henti ≈ **1,56 j (≈ 94 mnt)/bulan** (bukan ±3,6 j). RTO 4 j (NFR-012) **melampaui** anggaran: satu insiden VM di jam layanan melanggar target bulan itu. Satu VM tanpa HA ⇒ NFR-011 hanya best-effort. | Pemeliharaan di luar jam layanan, runbook restore + `bootstrap.sh`, cold standby dari snapshot PD (target kerja ≤ 1–2 j), DNS TTL 300 d; HA di luar M1 | **Diterima pemilik (OD-4)**; PRD tetap menyatakan target — product-analyst mencatat target sebagai best-effort pilot |
| T-S5-07 | NFR-003 | Jeda bertahap per akun memungkinkan pihak lain memperlambat login korban (maks 15 menit) dengan percobaan gagal sengaja; bukan kunci permanen, tetapi ada dampak ketersediaan akun. | **Dimitigasi (SEC-4, ADR-0017 v0.2)**: jeda keras hanya pada (akun, IP /32 atau /64, cookie perangkat); ambang akun hanya memicu step-up PoW/email, tidak menolak; perangkat tepercaya dan reset email tidak terkena jeda; pemilik diberi peringatan | Selesai (residual rendah) |
| T-S5-08 | FR-022, UI-UX §3.0.2 | (a) UI-UX S16 menautkan tombol ke `/masuk/sistem/{kode}` sementara FR-022 menyebut "halaman login sistem": diselaraskan — rute itu tanpa `tx` mengalihkan ke `loginUrl` terdaftar, dengan `tx` menampilkan S15 (ADR-0005/0009, `GET /systems/{code}/entry`). (b) Matriks §3.0.2 menyebut 403 untuk sesi lintas host; di produksi host Portal **tidak menyajikan** `/operator/*` (404, lebih ketat), 403 tetap di lapisan API. | Seperti disebut | Klarifikasi (tanpa perubahan perilaku) |
| T-S5-09 | FR-045, UI-UX S07 | API pemulihan memuat `identityVerified` dan `verificationNote` wajib serta autentikasi ulang pada penonaktifan — sudah sesuai S07; SOP verifikasi identitas diserahkan S7 (PRD §7.6). Kontak Operator dari konfigurasi (ADR-0015) membutuhkan nilai dari pemilik. | Seperti disebut | Info |
| T-S5-10 | NFR-008 | PRD mengharuskan "retensi per jenis data dan anonimisasi" tetapi belum menetapkan masa retensi untuk akun yang seluruh keanggotaannya dihapus, email log, outbox terkirim. | Usulan: outbox terkirim 90 hari; log email 12 bulan; akun tanpa keanggotaan aktif ≥ 5 tahun mengikuti retensi audit; final di Security Plan S7 | Perlu keputusan di S7 |
| T-S5-11 | **FR-045** (PRD §7.6 v1.2, §5.1) | **Perubahan perilaku disetujui pemilik (OD-8)**: pemulihan akun/MFA oleh Operator diperkeras — password lama langsung tidak berlaku; tautan hanya ke kotak surat terdaftar; masa tunggu ≥ 24 j; pemberitahuan + tautan batalkan ke pemilik dan semua Super Admin tenant; Operator kedua untuk akun Super Admin. Ini **mengubah FR-045 yang telah disetujui** (sebelumnya pemulihan langsung setelah verifikasi identitas di luar aplikasi) dan menambah dampak: UF-27/AD-10/ST-06, UI-UX S07 (status `recovery_cooling`, persetujuan kedua, tautan batalkan, email), P-16/O-23/O-24 di API. Akibat: pemilik tanpa akses kotak surat tidak dapat dipulihkan di jalur ini. | API-SPEC v0.2 dan ADR-0012 sudah memakai desain baru; **butuh PRD change entry** (product-analyst) lalu pembaruan flow dan UI | **Butuh PRD change entry** |
| T-S5-12 | NFR-018, NFR-019, NFR-008 | (a) NFR-018 meminta SMTP tanpa biaya dengan SPF/DKIM: pilot memakai Gmail pribadi — SPF/DKIM milik `gmail.com`, **tanpa domain pengirim sendiri**, kuota harian terbatas, salinan "Terkirim" memuat tautan bertoken, data pribadi di layanan konsumen. (b) NFR-019 "zero-cost" tidak lagi berlaku untuk infrastruktur setelah trial GCP; dipenuhi lewat approval Cost (ADR-0019). | Pilot diterima pemilik (OD-3); pindah ke domain perusahaan sebelum produksi; approval Cost sebelum trial berakhir | PRD perlu mencatat pengecualian pilot NFR-018 dan konteks biaya NFR-019 |
| T-S5-13 | NFR-011 / NFR-021 | Dengan OD-7 (peringatan hanya email) dan satu VM, peringatan kegagalan tidak terkirim saat host/SMTP mati; pemantauan ketersediaan formal NFR-011 memerlukan pemeriksa independen. | **Uptime check Cloud Monitoring WAJIB** dengan notifikasi email Cloud Monitoring sendiri (O-V1); peringatan internal aplikasi tetap lewat Gmail (OD-7) | Selesai (mitigasi wajib) |
