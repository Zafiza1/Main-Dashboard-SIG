# ADR-0011: Anti-bot untuk formulir pembelian publik

| Field | Value |
|---|---|
| Status | Accepted — [APR-0005](../approvals/APR-0005.md) (2026-12-09) |
| Date | 2026-12-09 |
| Deciders | system-architect (persetujuan manusia: APR-0005) |
| Related | PRD FR-001, FR-002, NFR-016, NFR-022, §7.6 (tanpa CAPTCHA gambar); UI-UX S01 |

## Context
Formulir `/beli` terbuka untuk umum dan memicu email. NFR-022: tantangan anti-bot **gratis/self-hosted**, ≤ 5 pesanan/jam/IP, ≤ 3/hari/email, validasi dan batas panjang di server. PRD §7.6: tantangan wajib **dapat diakses**, tanpa CAPTCHA gambar (WCAG 2.2 AA, SC 3.3.8 Authentication/Accessible).

## Options Considered
### Option 1: reCAPTCHA / hCaptcha / Turnstile
- Cons: pihak ketiga (data pengguna keluar), seringkali tantangan gambar/teka-teki (aksesibilitas), ketergantungan eksternal. Ditolak.
### Option 2: Proof-of-work self-hosted (protokol ALTCHA atau hashcash setara) + honeypot + waktu minimum
- Pros: tanpa interaksi pengguna (aksesibel), tanpa pihak ketiga, tanpa biaya; sulit diotomasi massal karena biaya komputasi dan batas laju; lisensi MIT.
- Cons: tidak menghentikan penyerang bermodal CPU (mitigasi: batas laju server); perangkat sangat lambat menyelesaikan tantangan lebih lama.
### Option 3: Hanya honeypot + batas laju
- Cons: terlalu lemah terhadap bot yang menargetkan.
### Option 4: Tantangan teks/matematika
- Cons: beban kognitif, buruk untuk aksesibilitas (SC 3.3.8).

## Decision
**Option 2**, berlapis:
1. **PoW**: server menerbitkan tantangan `POST /public/antibot/challenge` → `{challengeId, algorithm:"SHA-256", salt, maxNumber, expiresAt, signature}` (HMAC-SHA256 dengan kunci server; tingkat kesulitan ≈ 0,2–1 detik pada perangkat menengah; naik otomatis bila laju dari IP/subnet meningkat). Klien menyelesaikan di **Web Worker** (tanpa memblokir UI) dan mengirim `solution` bersama formulir. Server memverifikasi tanda tangan, kedaluwarsa (5 menit), dan **sekali pakai** (`challengeId` dicatat sampai kedaluwarsa).
2. **Honeypot** (field `website` tersembunyi dari tab-order dan pembaca layar, `aria-hidden`, `tabindex=-1`) dan **waktu minimum** isi formulir (≥ 3 detik dari tantangan diterbitkan).
3. **Batas laju server (NFR-022)**: ≤ 5 pesanan/jam/IP dan ≤ 3/hari/email (email dinormalisasi lowercase; alias `+tag` dihitung terpisah — tidak dinormalisasi karena sah), 429 + `Retry-After`; tambahan global (mis. ≤ 200 pesanan/jam seluruh situs) untuk meredam serangan terdistribusi.
4. **Validasi server**: batas panjang (nama perusahaan 3–150, alamat 5–300, NPWP 15–16 digit opsional dengan format, nama 2–100, email RFC valid ≤ 254, HP E.164/Indonesia 9–15 digit), seat bilangan bulat 1–100, ≥ 1 sistem terdaftar dan aktif; semua field string dibersihkan dan di-escape saat tampil (termasuk di email dan area Operator).
5. **Aksesibilitas**: status "Memverifikasi bahwa Anda bukan bot…" / "Terverifikasi" disampaikan lewat `role="status"` (`aria-live="polite"`); tidak ada elemen interaktif tambahan; bila PoW gagal/timeout → pesan galat + tombol "Coba lagi" yang dapat difokus. Tidak bergantung pada warna, gambar, atau waktu respons pengguna (SC 2.2.1/3.3.8).
6. Respons pengajuan seragam (FR-002): tidak mengungkap email/perusahaan sudah terdaftar; batas ≤ 3/hari/email menghasilkan 429 generik yang sama untuk email apa pun yang melebihi batas, bukan indikator keberadaan akun.

Implementasi: pustaka PHP ALTCHA (MIT) atau implementasi sendiri (~100 baris, `hash_hmac`); widget klien **tidak dipakai**, diganti komponen sendiri agar sesuai desain/WCAG. Verifikasi lisensi pustaka saat implementasi.

## Consequences
### Positive
- Gratis, aksesibel, privat; nol pihak ketiga.
### Negative / Trade-offs
- Perlindungan terhadap penyerang terdistribusi bergantung pada batas laju; pesanan palsu tetap mungkin tetapi tidak berefek sebelum Operator mengonfirmasi (tidak ada lisensi otomatis).
### Follow-up Actions
- [ ] qa-engineer: uji aksesibilitas widget PoW dengan NVDA (S9).

## Revisi v0.2 (FE-2, FE-3, SEC-15)
- **FE-2**: waktu terbit (`issuedAt`) berada **di dalam payload tantangan yang ditandatangani HMAC**; field `challengeIssuedAt` dari klien dihapus dari P-05 (klien tidak dapat memalsukan "waktu minimum"). Server membaca `issuedAt` dari tantangan terverifikasi.
- **FE-3 — PoW**: `maxNumber` **dibatasi** (bawaan kesulitan ≈ 50.000–200.000 hash; naik bertahap per tingkat risiko, batas atas keras 2.000.000); target **p95 ≤ 3 detik pada CPU 6× throttle** (diverifikasi S9); SHA-256 **sinkron di JS/WASM dalam worker** (tanpa ketergantungan `crypto.subtle` yang mensyaratkan konteks aman/async); tantangan diambil **saat interaksi pertama** dengan form (fokus ke field pertama) dan **diperbarui otomatis** sebelum kedaluwarsa (5 menit); teks status "Memverifikasi…" tampil bila > 2 detik; worker sebagai berkas statis `'self'`; kesulitan **tidak** dinaikkan berdasarkan IP tunggal yang dipakai bersama (NAT kantor): penaikan memakai laju global/subnet agregat + sinyal perilaku, bukan hitungan per IP saja.
- **SEC-15**: batas laju IPv6 memakai **/64**; email ringkasan pesanan tidak memuat teks bebas dari pembeli di subjek, dan di badan hanya sebagai teks ter-escape dengan panjang dibatasi.

## Compliance / Verification
- Uji otomatis: tanpa solusi → 400; solusi dipakai dua kali → 400; honeypot terisi → ditolak diam-diam; laju 6 pesanan/jam/IP → 429; 4 pesanan/hari/email → 429.
