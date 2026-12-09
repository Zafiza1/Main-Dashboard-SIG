# ADR-0001: Tech stack — Laravel 13 + PostgreSQL 17 + React 19/Vite

| Field | Value |
|---|---|
| Status | Accepted — [APR-0005](../approvals/APR-0005.md) (2026-12-09) |
| Date | 2026-12-09 |
| Deciders | system-architect (persetujuan manusia: APR-0005, area Architecture/Security) |
| Related | PRD NFR-001, NFR-005, NFR-019, NFR-020; DMS ADR-0001; Asset_Tracker `docs/02-architecture.md` |

## Context
EBP adalah satu backend dengan tiga area (Console, Operator, Portal) dan sebuah frontend yang sudah ada (Main_Dashboard: React 19, Vite 6, TypeScript, Tailwind 3.4, three.js/R3F/drei). Perusahaan sudah menjalankan Laravel + React + PostgreSQL pada DMS dan Asset_Tracker; Asset_Tracker memakai PostgreSQL 17 dengan RLS. Mode zero-cost: tidak ada layanan berbayar (NFR-019). Tim kecil, trafik sedang (NFR-009/010: 50 pengguna bersamaan, 50 req/detik).

## Options Considered
### Option 1: Stack perusahaan — Laravel 13 (PHP 8.3) + PostgreSQL 17 + React 19/Vite/TS
- Pros: keterampilan dan pola sudah ada (modul `app/Domain/<Modul>`, RLS `platform_context` dari Asset_Tracker, outbox DMS ADR-0003); semua gratis dan self-hosted; pustaka matang untuk argon2id, TOTP, antrian, mailer, scheduler; frontend existing dipertahankan.
- Cons: dua runtime (PHP + Node untuk build); PHP-FPM memakai memori per worker (relevan untuk argon2id, lihat ADR-0012).
### Option 2: Node.js (NestJS/Fastify) + PostgreSQL + React
- Pros: satu bahasa FE/BE; tipe bersama.
- Cons: menyimpang dari stack perusahaan; pustaka RLS/antrian/TOTP/mailer harus dipilih dan diaudit ulang; tidak ada preseden internal.
### Option 3: Laravel + Inertia/Livewire (tanpa SPA)
- Pros: satu runtime.
- Cons: Portal sudah SPA dengan scene 3D dan banyak state sisi klien (timer sesi, polling, BroadcastChannel); memaksa penulisan ulang UI yang disetujui (APR-0004).

## Decision
**Option 1.** Rincian (versi dikunci saat scaffold, bukan di dokumen ini):

| Lapisan | Pilihan | Catatan |
|---|---|---|
| Backend | Laravel 13, PHP 8.3+, PHPUnit | Modular monolith (ADR-0002); `deptrac` (OSS) untuk aturan dependensi antarmodul |
| Basis data | PostgreSQL 17 | RLS, `citext`, `jsonb`, partial unique index, advisory/row lock (ADR-0003, ADR-0016) |
| Antrian & cache | Driver `database` Laravel (antrian, cache, limiter) | Tanpa Redis di M1: satu penyimpanan, satu backup; revisit bila outbox lag > target (lihat ARCHITECTURE §10) |
| Sesi | Sesi sisi server di PostgreSQL (tabel sendiri) | ADR-0006; tidak memakai token Sanctum untuk Portal/Operator |
| Kripto | `ext-sodium` (Ed25519, XChaCha20), argon2id bawaan PHP, `firebase/php-jwt` (EdDSA), `pragmarx/google2fa` | Semua MIT/BSD; tanpa layanan eksternal |
| Frontend | React 19, Vite 6, TypeScript, **Tailwind 3.4 (dipertahankan)**, react-router, TanStack Query, react-hook-form (tanpa zod; v0.2/v0.3) | Tailwind tetap 3.4 karena UI-UX §5.7 sudah dipetakan ke `tailwind.config.js`; penyimpangan dari DMS (Tailwind 4) dicatat, migrasi dapat dilakukan terpisah |
| 3D | three, @react-three/fiber, @react-three/drei (existing) | Hanya lewat impor dinamis di Beranda (ADR-0009) |
| QR (S11) | `qrcode` (MIT), dimuat lazy hanya di S11 | Menutup "dependensi baru untuk S5" (UI-UX §6 butir d); pembuatan QR di klien |
| Uji | PHPUnit (+ ParaTest untuk konkurensi), Vitest, Playwright, axe | Semua gratis |
| Gaya API | REST/JSON, `camelCase`, versi di path `/api/v1` | [API-SPEC](../api/API-SPEC.md) |
| ID | UUIDv7 (74 bit acak) sebagai PK; nomor pesanan manusiawi `EBP-YYYYMMDD-NNNN` terpisah | NFR-005 "tidak dapat ditebak" dipenuhi oleh bit acak + pemeriksaan otorisasi + RLS |

Sanctum tidak dipasang: Portal/Operator memakai sesi cookie sisi-server dengan CSRF bawaan Laravel; token sistem diterbitkan oleh sistem masing-masing (ADR-0006).

## Consequences
### Positive
- Biaya lisensi $0; kurva belajar minimal; pola RLS dan outbox bisa dipakai ulang dari Asset_Tracker dan DMS.
### Negative / Trade-offs
- Antrian di PostgreSQL membatasi throughput (cukup untuk skala NFR; lihat penilaian skala di ARCHITECTURE §10).
- Tailwind 3.4 vs 4: dua versi di perusahaan sampai ada migrasi.
### Follow-up Actions
- [ ] Kunci versi saat scaffold (S6/S8); tinjau lisensi setiap dependensi baru (`composer`/`npm` license check di CI).
- [ ] Tambah `qrcode` ke `package.json` hanya bila S11 dibangun; verifikasi lisensi MIT.

## Revisi v0.2 (review S5; menggantikan baris yang bertentangan di atas)
- **FE-6 — inventaris dependensi frontend**: Main_Dashboard saat ini memakai `framer-motion` dan `lucide-react` (selain three/R3F/drei). Keputusan: `lucide-react` **dipertahankan** dengan impor ikon bernama (tree-shaken; dicek `size-limit`); `framer-motion` **dipensiunkan** bila hanya dipakai untuk transisi sederhana (diganti CSS; hormati `prefers-reduced-motion`) — dievaluasi di S8 terhadap anggaran bundel; bila tetap dibutuhkan hanya di chunk Beranda. **`zod` dihapus** dari daftar (validasi klien hanya panjang & kecocokan password, UI-UX §3.0.5; server otoritatif; `react-hook-form` cukup dengan aturan bawaan).
- **QR (S11)**: bandingkan pustaka dengan ukuran gzip sebelum memilih (kandidat `qrcode`, `qr-creator`, `uqr`); pilih yang terkecil berlisensi MIT/ISC; dimuat lazy hanya di S11.
- **Hosting**: Google Cloud satu VM (ADR-0019) menggantikan asumsi "server perusahaan/zero-cost permanen"; biaya mengikuti approval Cost terpisah. Seluruh komponen perangkat lunak tetap OSS gratis.
- **Email**: Gmail SMTP pilot (ADR-0010).

## Compliance / Verification
- CI: `composer audit`, `npm audit`, pemeriksaan lisensi dependensi, `deptrac`; tidak ada paket/jasa berbayar (review S5/S8, NFR-019).
