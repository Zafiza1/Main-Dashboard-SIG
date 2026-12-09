# ADR-0012: Kredensial akun — password (argon2id, cek bocor), MFA TOTP, kode pemulihan

| Field | Value |
|---|---|
| Status | Proposed (menunggu [APR-0005](../approvals/APR-0005.md)) |
| Date | 2026-12-09 |
| Deciders | system-architect (persetujuan manusia: APR-0005, area Security) |
| Related | PRD FR-020, FR-024, FR-025, FR-026, FR-045, NFR-002, NFR-004; UI-UX S11–S13, S28; ADR-0004, ADR-0006 |

## Context
Password min. 12 karakter, ditolak bila bocor, hash adaptif (NFR-002). MFA TOTP wajib bagi Operator dan setiap akun yang menjadi Super Admin di tenant mana pun, dengan 10 kode pemulihan sekali pakai (PRD §7.6); pemulihan MFA oleh Operator setelah verifikasi identitas (FR-045). Token (reset, aktivasi, undangan, konfirmasi email) acak ≥128 bit, hash di DB, constant-time, sekali pakai, token baru membatalkan yang lama (NFR-004).

## Options Considered
- **Password hash**: (1) argon2id — dipilih; (2) bcrypt — dapat diterima tetapi batas 72 byte dan tak memory-hard.
- **Cek password bocor**: (1) API range HIBP (k-anonymity, 5 karakter awal SHA-1, gratis, tanpa kunci) dengan cadangan daftar lokal; (2) daftar offline penuh (puluhan GB, tidak praktis); (3) hanya daftar password umum lokal (lemah). Dipilih (1) + cadangan lokal.
- **MFA**: (1) TOTP RFC 6238 — dipilih (sesuai PRD); (2) WebAuthn/passkey — di luar lingkup M1, jalur masa depan; (3) SMS/email OTP — ditolak (SIM-swap/biaya/ketergantungan).

## Decision
### Password
- **argon2id** dengan parameter OWASP minimum `m=19456 KiB, t=2, p=1` (diuji ulang di S8 pada perangkat produksi; naikkan selama login p95 < 500 ms). Memori per hash ≈ 19 MiB: konkurensi hash dibatasi oleh jumlah worker PHP-FPM (cukup untuk 50 pengguna bersamaan). Rehash otomatis bila parameter berubah.
- Aturan: panjang ≥ 12 (maks. 128), tanpa aturan komposisi, tidak boleh sama dengan email/nama akun; unicode dinormalisasi NFKC.
- **Cek bocor** saat set/ubah/reset password di server (setelah submit, UI-UX §3.0.5): panggilan HIBP range API timeout 2 detik; bila layanan tak dapat dihubungi → pakai **daftar lokal** 100.000 password umum (disertakan di repo, lisensi diverifikasi) dan **tidak memblokir** (fail-open untuk ketersediaan) tetapi mencatat metrik; tidak ada data pribadi yang dikirim (hanya prefiks 5 hex SHA-1, dengan `Add-Padding: true`). *Layanan eksternal gratis tanpa akun — dimintakan persetujuan eksplisit di APR-0005 sebagai ketergantungan eksternal non-berbayar.*
- Ganti password butuh password lama (FR-025); reset lewat token (60 menit) tidak butuh password lama. Setelah ganti/reset: `session_epoch++`, semua sesi dihapus, event `account.sessions_revoked` (semua sistem), email pemberitahuan (FR-024).

### Token sekali pakai
`random_bytes(32)` (256 bit) → base64url di URL; DB menyimpan `SHA-256(token)` bersama `purpose`, `subject`, `expires_at`, `used_at`, dan menggantikan token lama dengan tujuan+subjek yang sama (`UPDATE ... SET superseded_at`) dalam transaksi yang sama; verifikasi dengan `hash_equals`; kedaluwarsa `now() < issued_at + durasi` (tepat di batas = tidak berlaku, PRD §7.0). Respons gagal dibuat **seragam** (404 `LINK_INVALID`) untuk kedaluwarsa/terpakai/dibatalkan/tidak dikenal, dan waktu respons diseragamkan (tanpa cabang berbeda yang terukur).

### MFA TOTP
- RFC 6238: SHA-1, 6 digit, periode 30 detik, jendela ±1 langkah. Pustaka `pragmarx/google2fa`. Rahasia 160 bit; **dienkripsi at-rest** dengan kunci aplikasi (`APP_KEY` untuk Laravel Crypt, AES-256-GCM; kunci terpisah dari DB). Penolakan **replay**: `last_used_step` per akun, kode untuk langkah yang sama atau lebih lama ditolak.
- Pendaftaran: server membuat rahasia **tertunda** (belum aktif), mengembalikan URI `otpauth://` untuk QR yang dibuat **di klien** (`qrcode`, lazy) dan teks rahasia cadangan; aktif setelah satu kode valid; lalu menerbitkan **10 kode pemulihan** (ditampilkan sekali).
- **Tantangan MFA**: setelah password valid, server membuat `auth_challenge` (TTL **300 detik**, konfigurasi `mfaChallengeTtlSec`, menjawab UI-UX §3.0.6 butir 3) maks **5 percobaan** per tantangan; lalu harus login ulang. Penghitung gagal ikut ADR-0017.
- **Wajib MFA**: `accounts.mfa_required = true` bila ada keanggotaan `is_super_admin` aktif atau akun staf; Super Admin baru diangkat tanpa MFA → sesi level `must_enroll_mfa` (FR-019). Mengubah/mengatur ulang MFA butuh password + TOTP (atau kode pemulihan) dan menaikkan `session_epoch`.
- **Kode pemulihan**: 10 kode × 80 bit (16 karakter Crockford base32, ditampilkan 4×4), disimpan sebagai `HMAC-SHA256(kode, pepper)` (pepper di env), sekali pakai; sisa kode (`recoveryCodesRemaining`) dikembalikan di `GET /account/mfa` (UI-UX §3.0.6 butir 4); peringatan saat ≤ 3; regenerasi menghanguskan semua kode lama.
- **Pemulihan oleh Operator (FR-045)**: nonaktifkan akun (epoch++, sesi dihapus, push) → pemulihan menyetel `status = recovery_pending`, menghapus rahasia TOTP dan kode pemulihan, menghasilkan password sementara **tidak** dikirim lewat aplikasi; login berikutnya membuka sesi `must_change_password` lalu `must_enroll_mfa`. Akun staf dipulihkan lewat CLI Admin teknis (ADR-0008).

## Consequences
### Positive
- Memenuhi NFR-002, NFR-004, dan FR-026; tanpa layanan berbayar.
### Negative / Trade-offs
- HIBP adalah ketergantungan eksternal gratis (fail-open dengan daftar lokal); TOTP SHA-1 (standar kompatibilitas authenticator) — risiko diterima.
- Argon2id memakai memori; dibatasi oleh jumlah worker.
### Follow-up Actions
- [ ] security-engineer: tinjau parameter dan uji waktu-seragam respons token; SOP verifikasi identitas Operator (S7).

## Compliance / Verification
- Uji: 11 vs 12 karakter; password bocor ditolak; token dipakai ulang/kedaluwarsa tepat di batas; kode TOTP replay ditolak; kode pemulihan sekali pakai; MFA tak dapat dilewati di login sistem (ADR-0005).
