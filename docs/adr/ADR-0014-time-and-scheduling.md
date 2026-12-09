# ADR-0014: Penanganan waktu (WIB) dan penjadwalan

| Field | Value |
|---|---|
| Status | Accepted — [APR-0005](../approvals/APR-0005.md) (2026-12-09) |
| Date | 2026-12-09 |
| Deciders | system-architect (persetujuan manusia: APR-0005) |
| Related | PRD §7.0, FR-002, FR-004, FR-007, FR-008, FR-010, FR-012, FR-016, FR-035, NFR-014; SYSTEM-FLOW CR-05 |

## Context
Semua tanggal/batas dihitung dalam WIB (Asia/Jakarta, UTC+7, **tanpa DST**) walau server UTC (NFR-014). Status kedaluwarsa dihitung dari **stempel waktu**, bukan dari job (PRD §7.0). Uji batas wajib: 16:59 UTC / 00:00 WIB.

## Options Considered
- **Zona waktu aplikasi/DB**: (1) server & DB UTC, konversi eksplisit ke WIB di modul domain — dipilih; (2) mengubah zona server/DB ke WIB — rapuh (lingkungan berbeda, job, backup) dan menyembunyikan bug; ditolak.
- **Status kedaluwarsa**: (1) dihitung saat dibaca dari stempel — dipilih; (2) ditulis oleh job terjadwal — melanggar PRD (job terlambat → status salah).

## Decision
1. **Penyimpanan**: semua instan `timestamptz` (UTC). **Tanggal bisnis WIB** disimpan sebagai `date` (mis. `license_periods.starts_on`, `ends_on`). Aplikasi: `config('app.timezone')='UTC'`, `date.timezone=UTC`, `Asia/Jakarta` hanya di kelas domain `Wib` (satu-satunya tempat konversi) dan formatter FE (`Intl` dengan `timeZone:'Asia/Jakarta'`).
2. **Jam tunggal**: antarmuka `Clock`; produksi memakai `now()` basis data untuk keputusan kedaluwarsa/slot (satu sumber, tahan terhadap selisih jam antar proses), tes memakai jam terkendali.
3. **Aturan lisensi** (`LicensePeriod`, bilangan bulat, tanpa float):
   - `ends_on = (starts_on + 1 tahun kalender dengan limpahan) − 1 hari`; 29 Feb + 1 tahun → 1 Mar (limpahan), −1 hari → 28 Feb. Vektor uji: 2027-01-01→2027-12-31; 2028-02-29→2029-02-28; 2028-01-10→2029-01-09; 2027-03-01→2028-02-29; 2028-02-28→2029-02-27.
   - `read_only_from = (ends_on + 1 hari) 00:00:00 WIB` (instan UTC = `ends_on + 1 hari − 7 jam`, mis. 2028-01-01 00:00 WIB = 2027-12-31 17:00 UTC). Status = `read_only` bila `now() >= read_only_from`.
   - Perpanjangan: `starts_on = max(ends_on + 1, tanggal_konfirmasi_WIB)` menurut PRD §7.0 (sebelum atau pada hari habis → hari setelah habis; setelah habis → tanggal konfirmasi). Konfirmasi yang stempelnya ≥ awal hari hanya baca = "setelah habis" (FR-016).
   - Durasi 72 jam/60 menit/14 hari: berlaku selama `now() < issued_at + durasi`; tepat pada batas = tidak berlaku.
   - Hitungan hari peringatan: `ends_on − tanggal_hari_ini_WIB` (selisih tanggal kalender); prorata: `remaining = (ends_on − tanggal_pengajuan_WIB) + 1` inklusif.
4. **Uang**: bilangan bulat rupiah; `price_total = ceil_div(price_per_year × qty × remaining, total_days)` (`total_days` = jumlah hari masa lisensi berjalan, 365/366) lalu `min(price_total, price_per_year × qty)`; pembulatan **satu kali pada total** (FR-008). Vektor uji: 100.000 × 1 × 100 / 365 → 27.398; × 3 → 82.192. Harga dikunci pada pesanan (`price_snapshot`).
5. **Penjadwal** (cron tiap menit → `schedule:run`; worker terpisah): (a) *transisi kosmetik* kedaluwarsa pesanan/undangan/aktivasi ulang/token (hanya membersihkan status; penghitungan slot dan keabsahan token **selalu** berbasis stempel sehingga job terlambat tidak berefek); (b) pengingat 30/7/1 hari — job tiap jam, idempoten lewat `reminder_log` unik `(tenant_id, period, days_before)`, mengirim bila `ends_on − hari_ini_WIB ≤ N` dan belum terkirim (menutup job yang terlewat); (c) outbox, email, `audit:seal`, `audit:verify`, pembersihan token; (d) **heartbeat**: setiap job menulis stempel terakhir sukses; metrik "job terlambat > 10 menit" memberi peringatan.
6. **Nomor pesanan** `EBP-YYYYMMDD-NNNN`: tanggal WIB pengajuan; `NNNN` dari tabel `order_sequences(date_wib, last)` yang dikunci per baris (tanpa celah ganda).
7. **API**: instan = ISO 8601 UTC (`...Z`); tanggal bisnis = `YYYY-MM-DD` (WIB); tidak pernah mengirim instan lokal tanpa offset.

## Consequences
### Positive
- Tahan server UTC, job terlambat, dan perbedaan jam antar proses; satu tempat untuk aturan tanggal.
### Negative / Trade-offs
- Setiap pembaruan aturan tanggal harus melalui `LicensePeriod`/`Wib` (diwajibkan oleh `deptrac`/review).
### Follow-up Actions
- [ ] qa-engineer: uji batas 16:59 UTC / 00:00 WIB, kabisat, prorata, kedaluwarsa tepat di batas.

## Revisi v0.2 (BE-9, BE-6)
- **BE-9**: keputusan kedaluwarsa/slot memakai **`clock_timestamp()` dibaca setelah kunci tenant diperoleh** (bukan `now()` awal transaksi, yang beku pada `BEGIN`). `total_days = ends_on − starts_on + 1` (inklusif; 365/366) dan `remaining = ends_on − tanggal_pengajuan + 1`.
- **BE-6**: pesanan tambahan tertunda dikedaluwarsakan **di dalam transaksi konfirmasi perpanjangan** (PRD §7.0; status `expired`, `details.reason=superseded_by_renewal`), bukan menunggu job; sapuan kedaluwarsa undangan/aktivasi ulang (lihat ADR-0016) memakai stempel yang sama.

## Compliance / Verification
- Suite uji domain dengan jam terkendali untuk seluruh skenario PRD §9 FR-004…FR-012, FR-016, FR-035; uji server dengan `TZ=UTC` dan `TZ=Asia/Jakarta` menghasilkan hasil sama.
