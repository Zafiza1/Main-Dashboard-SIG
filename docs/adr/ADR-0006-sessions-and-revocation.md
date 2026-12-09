# ADR-0006: Sesi Portal dan token/sesi sistem — terikat (akun, tenant, sistem), pencabutan ≤ 60 detik

| Field | Value |
|---|---|
| Status | Accepted — [APR-0005](../approvals/APR-0005.md) (2026-12-09) |
| Date | 2026-12-09 |
| Deciders | system-architect (persetujuan manusia: APR-0005, area Security) |
| Related | PRD FR-023, FR-024, FR-027, FR-028, FR-039, FR-049, NFR-006, NFR-021; SYSTEM-FLOW SD-04, SD-08; UI-UX §3.0.3; ADR-0005, ADR-0007 |

## Context
NFR-021: pencabutan per (akun, tenant) — hapus pengguna, cabut penugasan, ubah role, cabut Super Admin — dan pencabutan semua tenant — ganti/reset password, perubahan MFA, penonaktifan Operator — berlaku di Portal **dan** sistem ≤ 60 detik (wajib); token akses sistem ≤ 15 menit **dan** pemberitahuan/cek status ke EBP yang menjamin ≤ 60 detik. Portal: idle 30 menit, absolut 12 jam, peringatan idle (FR-027, FR-049); timer dari stempel server (UI-UX §3.0.3). Konteks tenant eksplisit per request (FR-028).

## Options Considered
### A. Sesi Portal
1. **Sesi sisi-server opaque (cookie) di PostgreSQL** — pencabutan seketika (hapus baris), daftar/akhiri sesi sendiri (FR-027) mudah, nilai idle/absolut dari server. *Dipilih.*
2. JWT stateless — pencabutan sulit, tidak memenuhi "lihat dan akhiri sesi aktif" tanpa tabel; ditolak.
### B. Sesi/token sistem
1. **Dorong saja** (EBP kirim "cabut", sistem cabut) — gagal bila pengiriman tertunda; tidak menjamin 60 detik. Ditolak sebagai satu-satunya jalur.
2. **Tarik saja** (sistem bertanya ke EBP) — jaminan batas atas tetapi latensi tinggi bila interval besar. Dipakai sebagai jaminan.
3. **Dorong + tarik** — dorong untuk kecepatan (biasanya detik), tarik sebagai batas pasti. *Dipilih (sesuai NFR-021 "dan").*

## Decision
### A. Sesi Portal / Operator
- Cookie `__Host-ebp_sid` (Portal) dan `__Host-ebp_ops_sid` (Operator, host berbeda): 256-bit acak, `HttpOnly; Secure; SameSite=Lax; Path=/`; DB menyimpan hash. Anti-CSRF (**v0.3, F-V1**): karena `sslip.io` mungkin tidak ada di Public Suffix List (host tetangga dapat menyetel cookie bersaudara), cookie CSRF bernama **`__Host-XSRF-TOKEN`** (Secure, Path=/, tanpa Domain; tidak dapat ditimpa dari host lain) dan nilainya **terikat sesi**: `token = base64url(HMAC-SHA256(kunci_csrf, id_sesi ‖ salt acak))` ‖ salt, diverifikasi server terhadap sesi saat ini (bukan sekadar kecocokan cookie–header); dikirim lewat header `X-XSRF-TOKEN` untuk semua metode non-GET. Pemeriksaan **`Origin` persis sama** (kecocokan string penuh dengan host Portal/Operator; tidak ada kecocokan akhiran/sufiks) tetap diberlakukan. Sebelum login (tanpa sesi), token terikat ke cookie pra-sesi `__Host-ebp_pre`.
- Tabel `account_sessions` (`account_id`, `level`, `created_at`, `last_activity_at`, `idle_expires_at`, `absolute_expires_at`, `ip`, `user_agent`). `level` ∈ `full`, `mfa_pending`, `must_change_password` (sesi terbatas pasca-pemulihan), `must_enroll_mfa`; level ini adalah status B/C/D pada UI-UX §3.0.2 dan **ditegakkan server** (rute di luar allow-list → 403 `SESSION_LIMITED`).
- **Idle 30 menit, absolut 12 jam**, nilai konfigurasi `idleTimeoutSec=1800`, `idleWarnSec=120` dikirim ke klien bersama `idleExpiresAt`, `absoluteExpiresAt`, `serverNow` (UI-UX §3.0.3). Server **tidak** memperpanjang idle pada GET/polling; idle diperpanjang oleh (i) request non-GET dan (ii) `POST /session/activity` yang dilaporkan klien ≤ 1×/60 detik dari aktivitas pengguna di tab terlihat.
- Sesi per akun, **bukan per tenant**. Otorisasi tenant dicek setiap request (keanggotaan aktif pada `{tenantId}`), sehingga hapus pengguna / cabut Super Admin **berlaku seketika** di Portal tanpa menghapus sesi. Ganti/reset password, perubahan MFA, penonaktifan/pemulihan Operator, dan pengangkatan Super Admin baru (FR-019) menaikkan `accounts.session_epoch` dan menghapus seluruh sesi akun.
- Cookie anti-fixation: ID sesi baru dibuat saat login, naik level (mfa), dan ganti password.
- Operator: aturan sama, host berbeda; sesi Operator ditolak pada rute Portal dan sebaliknya (403 pada lapisan API; di produksi host Portal tidak menyajikan `/operator/*`).

### B. Sesi/token di sistem (diwajibkan oleh kontrak, diimplementasikan sistem)
1. Sesi sistem **diterbitkan oleh sistem** setelah assertion valid (ADR-0005), terikat ke `(accountId, tenantId, systemCode)` dan menyimpan `ae` (epoch) dan `av` (versi penugasan) dari assertion. Token akses buram, **umur ≤ 15 menit**; perpanjangan lewat refresh token berputar (rotating) **hanya setelah cek EBP sukses**; batas absolut sesi sistem **≤ 12 jam** dan batas idle ≤ 30 menit (usulan arsitek, lihat ARCHITECTURE §13 T-S5-02).
2. **Cek status (tarik)**: sistem **tidak boleh melayani** request pada sesi yang cek sukses terakhirnya lebih tua dari **45 detik**; ia memanggil `POST /integration/v1/sessions/check` secara sinkron (cache hasil `valid` 45 detik). Batas atas pencabutan = 45 detik + latensi < 60 detik, **tidak bergantung** pada pengiriman dorong. Cek gagal (EBP tak terjangkau) → **fail closed**: request ditolak 401/503, tidak ada perpanjangan.
3. **Dorong**: event `membership.deactivated`, `assignment.revoked`, `assignment.upserted` (ubah role), `account.sessions_revoked` dikirim segera (jalur prioritas outbox, ADR-0007) agar sistem mengakhiri sesi dalam hitungan detik.
4. Hasil cek memuat `valid`, `reason`, `roleCode` terkini, `accountEpoch`, `assignmentVersion`, status lisensi. Sistem mengakhiri sesi bila `valid=false` atau `accountEpoch` berbeda dari `ae`, dan **mengadopsi** role/lisensi baru bila berubah (ubah role ≤ 60 detik).

### C. Tabel pencabutan
| Peristiwa | Portal | Sistem |
|---|---|---|
| Hapus pengguna (tenant X) | Seketika (otorisasi per request) | Cek status → `membership_removed`; dorong `membership.deactivated` |
| Cabut penugasan / ubah role | Seketika (daftar sistem berubah) | Cek status → `assignment_revoked` / role baru; dorong |
| Cabut Super Admin | Seketika | Penugasan otomatis dicabut seluruhnya (FR-019) → seperti di atas |
| Ganti/reset password, ubah MFA | Semua sesi dihapus | `ae` berubah → cek status `epoch_changed`; dorong `account.sessions_revoked` (semua tenant) |
| Operator nonaktifkan akun | Semua sesi dihapus, login ditolak | `account_disabled` + dorong |
| Role dihapus dari katalog (FR-050) | Tidak terpengaruh | `needs_review` → sesi berakhir; login ditolak |
| Lisensi habis | Banner + penegakan hanya-baca | Dari `expiresOn` yang diterima + cek/pull (ADR-0007) |

## Consequences
### Positive
- Jaminan ≤ 60 detik tanpa mempercayai pengiriman dorong; Portal seketika; satu mekanisme tunggal untuk semua jenis pencabutan; tidak perlu daftar sesi sistem di EBP.
### Negative / Trade-offs
- **EBP menjadi dependensi keras** untuk sesi sistem yang berjalan (fail closed setelah 45 detik tanpa cek sukses). Konsisten dengan "login fail closed" tetapi lebih ketat untuk sesi berjalan; dinilai di ARCHITECTURE §10 dan dilaporkan sebagai T-S5-01 untuk konfirmasi produk.
- Beban cek: ≤ 1 panggilan/45 detik per pengguna aktif (±1–2 req/detik untuk 50 pengguna) — terbaca dari indeks, ringan.
### Follow-up Actions
- [ ] Kontrak dibekukan di S5 (API-SPEC §7); DMS menerapkan (ADR-0018).
- [ ] Uji E2E dengan stopwatch NFR-021 pada S9 (hapus pengguna, ubah role, reset password).

## Compliance / Verification
- Uji kontrak: sistem dummy menolak request pada sesi dengan cek > 45 detik; uji E2E stopwatch ≤ 60 detik dengan dorong dimatikan; uji `ae` berubah → sesi berakhir.
