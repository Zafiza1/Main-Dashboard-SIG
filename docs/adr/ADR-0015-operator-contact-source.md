# ADR-0015: Sumber kontak Operator pada layar pemulihan

| Field | Value |
|---|---|
| Status | Accepted — [APR-0005](../approvals/APR-0005.md) (2026-12-09) |
| Date | 2026-12-09 |
| Deciders | system-architect (persetujuan manusia: APR-0005) |
| Related | PRD §7.6 ("Kontak Operator ... berasal dari konfigurasi"), FR-045; UI-UX S13, §3.0.6 butir 6; ADR-0009 |

## Context
Layar pemulihan MFA (S13) dan banner "tenant tanpa Super Admin" menampilkan cara menghubungi penjual EBP. Nilainya milik penjual, berubah jarang, dan tidak rahasia (tampil sebelum login). UI-UX meminta keputusan: variabel build vs endpoint konfigurasi publik.

## Options Considered
1. **Variabel build (`VITE_*`)** — Pros: sederhana. Cons: mengubah kontak = build ulang kedua frontend; tertanam di bundel; nilai berbeda per lingkungan memaksa build per lingkungan.
2. **Endpoint konfigurasi publik dari backend, nilai dari konfigurasi server (env)** — Pros: satu build untuk semua lingkungan; ubah tanpa rebuild; dapat di-cache. Cons: satu panggilan tambahan (di-cache).
3. **Tabel `platform_settings` diedit lewat UI Admin teknis** — Cons: UI Admin teknis tidak ada di M1 (UI-UX §2.2); menambah permukaan serangan.

## Decision
**Option 2.** `GET /api/v1/public/config` mengembalikan `operatorContact {name, email, phone, hours}` (timer sesi tidak termasuk; itu dari `GET /session`). Sumber: `config/ebp.php` dari variabel lingkungan `EBP_OPERATOR_CONTACT_*`, diubah Admin teknis lewat berkas lingkungan + `php artisan config:cache`/restart (tercatat sebagai perubahan konfigurasi). Respons `Cache-Control: public, max-age=300`; nilai divalidasi saat boot (email format, telepon).
- Frontend memanggil sekali per muat (query dengan `staleTime` 5 menit); gagal → tampilkan teks "Hubungi penjual EBP" tanpa kontak (tidak memblokir layar).
- Kontak yang sama dipakai untuk "Hubungi Operator EBP" (S10/S13/S24). Tidak menyertakan data tenant.

## Consequences
### Positive
- Satu build lintas lingkungan; kontak berubah tanpa rilis frontend.
### Negative / Trade-offs
- Perubahan kontak masih butuh akses server (Admin teknis) — diterima (frekuensi sangat rendah).
### Follow-up Actions
- [ ] Pemilik: tentukan nilai kontak Operator (nama, email, telepon, jam layanan).

## Compliance / Verification
- Uji: endpoint publik tanpa sesi, tanpa data tenant; layar S13 menampilkan nilai dari endpoint; fallback saat endpoint gagal.
