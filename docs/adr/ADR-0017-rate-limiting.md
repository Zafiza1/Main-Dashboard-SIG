# ADR-0017: Pembatasan laju dan jeda bertahap (NFR-003)

| Field | Value |
|---|---|
| Status | Proposed (menunggu [APR-0005](../approvals/APR-0005.md)) |
| Date | 2026-12-09 |
| Deciders | system-architect (persetujuan manusia: APR-0005, area Security) |
| Related | PRD FR-002, FR-020, FR-024, FR-033, NFR-003, NFR-022; ADR-0005, ADR-0008, ADR-0011 |

## Context
Login, reset, pendaftaran, verifikasi dari sistem, dan API integrasi dibatasi per akun dan per IP dengan **jeda bertahap** (bukan kunci permanen); percobaan ke-6 dalam 15 menit ditunda; **penghitung dipakai bersama** portal dan sistem; email pemberitahuan setelah gagal berulang.

## Options Considered
1. **Limiter di PostgreSQL (tabel penghitung + fungsi)** — satu penyimpanan, bersama lintas proses; cukup untuk 50 req/detik. *Dipilih.*
2. Redis — lebih cepat, tetapi komponen tambahan (ADR-0001 menunda).
3. Limiter nginx saja — tidak mengenal akun, tidak bisa berbagi hitung login portal/sistem.

## Decision
- Lapisan 1 (nginx `limit_req`): batas kasar per IP untuk semua rute (mis. 30 r/s burst 60) untuk meredam banjir.
- Lapisan 2 (aplikasi, `rate_limit_counters` di PostgreSQL, kunci = `scope:subjek:jendela`):

| Scope | Kunci | Ambang | Berlaku untuk |
|---|---|---|---|
| `auth:account` | id akun (atau hash email bila akun tak ada → seragam) | 5 gagal / 15 mnt | login portal, login sistem (ESLP), MFA, terima undangan/aktivasi dengan password |
| `auth:ip` | IP | 20 gagal / 15 mnt | sama |
| `reset:*`, `activation-resend`, `invite-lookup` | email / IP | 5 / jam per email, 20 / jam per IP | permintaan reset, kirim ulang aktivasi, verifikasi token |
| `orders:ip`, `orders:email` | IP / email | 5 / jam, 3 / hari | `POST /public/orders` (NFR-022) |
| `integration:key` | kunci mesin | 600 / menit | API integrasi; penukaran kode 120 / menit |
| `mfa:challenge` | tantangan | 5 percobaan | verifikasi MFA |

- **Jeda bertahap** setelah melewati ambang: percobaan ke-6 → tunda 30 d, ke-7 → 1 m, ke-8 → 2 m, … ×2 sampai maksimum 15 m; reset setelah 15 menit tanpa kegagalan atau login sukses. Respons 429 `RATE_LIMITED` dengan `Retry-After`; untuk akun tak dikenal digunakan penghitung berbasis hash email yang **sama** sehingga perilaku identik (anti-enumerasi). Waktu tunda diterapkan **sebelum** memeriksa kredensial (percobaan benar saat ditunda pun ditolak).
- **Bersama**: login portal dan langkah kredensial ESLP memakai kunci `auth:account`/`auth:ip` yang sama (NFR-003).
- Email pemberitahuan ke pemilik akun setelah gagal berulang (≥ 5 dalam 15 menit; maks 1 per jam), melalui ADR-0010; peristiwa dicatat di log akun (FR-044).
- Risiko dikenal: jeda per akun dapat dipakai penyerang untuk memperlambat login korban (maks 15 menit, bukan kunci permanen). Mitigasi: IP pelaku dibatasi lebih dulu oleh `auth:ip`; dilaporkan sebagai T-S5-07.

## Consequences
### Positive
- Memenuhi NFR-003 dan NFR-022 tanpa komponen baru.
### Negative / Trade-offs
- Beban tulis kecil pada PostgreSQL untuk tiap percobaan; dibersihkan oleh job pembersih jendela.
### Follow-up Actions
- [ ] backend-engineer: middleware limiter dan tabel; uji otomatis tiap ambang.

## Compliance / Verification
- Uji otomatis: percobaan ke-6 ditunda; penghitung portal dan ESLP berbagi; akun tak dikenal vs dikenal identik (status, isi, waktu terukur dalam toleransi); jeda tidak permanen.
