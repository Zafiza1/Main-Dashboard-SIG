# ADR-0009: Frontend — dua build (Portal dan Operator) dari satu monorepo; pemisahan host

| Field | Value |
|---|---|
| Status | Accepted — [APR-0005](../approvals/APR-0005.md) (2026-12-09) |
| Date | 2026-12-09 |
| Deciders | system-architect (persetujuan manusia: APR-0005) |
| Related | PRD FR-014, NFR-006, NFR-009, NFR-016; UI-UX §2.2, §3.0.2, §6 "Batasan build", §7.1; ADR-0006 |

## Context
UI-UX menetapkan batasan build: three.js/R3F/drei hanya di Beranda lewat impor dinamis setelah probe WebGL; anggaran bundel awal (gzip, usulan) ≤ 150 KB untuk rute Console publik, Auth, dan Operator, ≤ 250 KB untuk rute Portal non-Beranda; font self-host. Area Operator harus terpisah (path/host sendiri, FR-014); sesi Operator dan Portal tidak saling berlaku.

## Options Considered
### Option 1: Satu SPA untuk semuanya (Console + Auth + Portal + Operator)
- Pros: satu build. Cons: kode Operator terkirim ke pelanggan (permukaan serangan dan ukuran bundel); sulit menerapkan CSP/cookie/host berbeda.
### Option 2: Dua build — `portal` (Console publik + Auth + Portal) dan `operator` — dari satu monorepo dengan paket bersama
- Pros: Operator terisolasi (host, cookie, CSP); bundel Operator kecil dan tak memuat three.js; kode UI/format/klien API dipakai bersama; satu repo dan CI.
- Cons: dua artefak deploy; disiplin paket bersama.
### Option 3: Tiga build (Console publik, Portal, Operator)
- Pros: bundel publik minimal. Cons: duplikasi shell/auth; Console dan Portal berbagi komponen dan alur akun (beli → aktivasi → login); tidak sebanding. Pembagian rute + code-splitting di dalam build `portal` sudah cukup memenuhi anggaran.

## Decision
**Option 2.**

### Struktur
```
frontend/
  apps/portal/     (Console publik, Auth/Akun, Portal tenant)  -> host portal
  apps/operator/   (Area Operator)                             -> host operator
  packages/ui/     (komponen, token Tailwind, formatter lokal id-ID/WIB)
  packages/api/    (klien API bertipe, penanganan galat, ETag/If-Match)
```
Main_Dashboard dipindah ke `apps/portal` (komponen `universe/*` dipertahankan; `ERP_NODE` dihapus, sumber node dari API; UI-UX S16).

### Host dan routing
| Host (placeholder) | Isi | Cookie sesi | CSP / catatan |
|---|---|---|---|
| `portal.<domain>` | Build `portal` + `/api/v1/*` (same-origin, tanpa CORS) + `/system-login/authorize` | `__Host-ebp_sid`, `__Host-ebp_slt` | `script-src 'self'`; `worker-src 'self'` (PoW worker = berkas statis, **tanpa `blob:`**); `frame-ancestors 'none'` |
| `ops.<domain>` | Build `operator` dengan basename `/operator`; `/` → `/operator/masuk`; + `/api/v1/operator/*` | `__Host-ebp_ops_sid` | CSP sama (tanpa `blob:`); akses opsional dibatasi IP di Caddy |
| `int.<domain>` | Hanya API mesin `/integration/v1/*` dan JWKS | tanpa cookie | Tanpa CORS; rate limit per kunci; bukan untuk browser |

- Host Portal **tidak** menyajikan `/operator/*` (404); host Operator tidak menyajikan rute Portal. Di dev (satu origin Vite), guard API tetap menolak prinsipal salah (403, UI-UX §3.0.2). Cookie `__Host-` tidak dapat dibagi antar host.
- Rute `/masuk/sistem/:kode` pada build Portal: tanpa `tx` → alihkan ke `loginUrl` terdaftar yang dikembalikan `GET /api/v1/systems/{code}/entry`; dengan `tx` → form ESLP (ADR-0005).

### Batasan build (menegakkan UI-UX §6)
1. Vite `manualChunks`: `three`, `@react-three/*` di chunk `vendor-3d`, **hanya diimpor dinamis** dari rute Beranda **setelah** probe WebGL lulus; uji CI memastikan chunk itu tidak ada di grafik impor rute lain.
2. Pemisahan rute (`React.lazy`) per grup: `console-public`, `auth`, `portal-home`, `portal-admin` (lisensi, pengguna, audit, sinkronisasi), `profile`; `qrcode` dimuat lazy hanya di S11.
3. **Anggaran bundel** diverifikasi di CI (`size-limit`, gratis): ≤ 150 KB gzip untuk `console-public`, `auth`, dan seluruh `operator`; ≤ 250 KB untuk rute Portal non-Beranda; chunk 3D ≤ 300 KB (usulan UI-UX; verifikasi final S9).
4. Font self-host (subset Latin, `font-display: swap`); tanpa CDN pihak ketiga.
5. Tanpa skrip inline; CSP `script-src 'self'` (tidak ada `unsafe-inline`/`unsafe-eval`); `Referrer-Policy: no-referrer` pada halaman token (NFR-006).

## Consequences
### Positive
- Operator terisolasi dari pelanggan; bundel publik kecil; CSP ketat dan cookie terpisah.
### Negative / Trade-offs
- Migrasi Main_Dashboard ke monorepo (S8); dua pipeline deploy statis.
### Follow-up Actions
- [ ] frontend-engineer: skeleton monorepo; uji "chunk 3D hanya di Beranda".
- [ ] devops-engineer: Caddy per host, sertifikat (ADR-0019).

## Revisi v0.2 (FE-7, FE-8, FE-3)
- **FE-7 — anggaran**: angka UI-UX §6 diukur pada **grafik impor awal penuh per rute** (entry + semua chunk sinkron + CSS + font kritis), bukan hanya entry; dihitung `size-limit` per rute. Impor drei **bernama** (tanpa `import * as`), mis. `{ OrbitControls, Stars, Sparkles, PerformanceMonitor }`. Angka chunk 3D ≤ 300 KB **bersifat sementara** sampai pengukuran S8/S9; angka 150/250 KB tetap batas CI, dengan prosedur perubahan lewat ADR bila terbukti tak realistis.
- **FE-8 — CSP untuk R3F/drei**: R3F/drei dan HTML overlay (`<Html>`) menyetel atribut `style` inline. CSP: `default-src 'self'; script-src 'self'; style-src 'self'; style-src-attr 'unsafe-inline'; img-src 'self' data:; font-src 'self'; connect-src 'self'; worker-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'`. `style-src-attr 'unsafe-inline'` hanya mengizinkan **atribut** style (bukan elemen `<style>`/skrip) dan dibatasi pada host Portal; host Operator tanpa itu (`style-src-attr 'none'`). Uji CSP otomatis (Playwright) pada rute Beranda memastikan tidak ada pelanggaran di konsol.
- **FE-3 — worker PoW**: `blob:` **dihapus** dari `worker-src`; worker PoW berupa **berkas statis** di `'self'` (`/assets/pow-worker.[hash].js`).

## Compliance / Verification
- CI: `size-limit` untuk tiap rute; uji grafik impor; uji E2E sesi Operator di Portal → 403 dan sebaliknya; pemindai header (CSP/HSTS) pada tiap host.
