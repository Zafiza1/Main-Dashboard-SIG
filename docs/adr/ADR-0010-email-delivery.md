# ADR-0010: Pengiriman email tanpa biaya

| Field | Value |
|---|---|
| Status | Proposed (menunggu [APR-0005](../approvals/APR-0005.md)) |
| Date | 2026-12-09 |
| Deciders | system-architect (persetujuan manusia: APR-0005, area Cost/Security) |
| Related | PRD FR-002, FR-004, FR-012, FR-024, NFR-003, NFR-018, NFR-019; ADR-0004 |

## Context
Email transaksional: ringkasan pesanan, aktivasi, undangan, reset, pengingat 30/7/1 hari, peringatan keamanan, notifikasi Admin teknis. NFR-018: diterima server SMTP ≤ 2 menit setelah pemicu; SMTP tanpa biaya; SPF/DKIM; batas per penerima (anti email-bombing). Email memuat token rahasia (aktivasi/undangan/reset) sehingga penyedia pihak ketiga akan melihat tautan sakti.

## Options Considered
### Option 1: Server SMTP perusahaan yang sudah ada (relay internal)
- Pros: nol biaya baru; data tetap di perusahaan; SPF/DKIM bisa di domain perusahaan. Cons: bergantung pada ketersediaan dan kebijakan admin email; belum dikonfirmasi.
### Option 2: Postfix + OpenDKIM self-hosted di host EBP
- Pros: mandiri, gratis. Cons: reputasi IP/deliverability, port 25 sering diblokir ISP/VPS, beban operasional (DMARC, bounce).
### Option 3: Relay SMTP tier gratis pihak ketiga (mis. Brevo/Mailjet)
- Pros: deliverabilitas baik. Cons: kuota harian rendah, pihak ketiga melihat token; layanan di luar perusahaan — memerlukan approval record (Cost/Security) walau gratis.

## Decision
**Option 1 sebagai default; Option 2 sebagai cadangan; Option 3 hanya dengan approval terpisah.**
- Laravel `smtp` transport, host/kredensial dari env, TLS wajib (STARTTLS/SMTPS). Domain pengirim `no-reply@<domain>` dengan **SPF, DKIM, DMARC** (`p=quarantine` setelah uji).
- Semua email lewat **antrian `mail`** (worker terpisah); pemicu transaksi menulis pekerjaan di transaksi yang sama (tidak ada email untuk transaksi yang di-rollback). Target "diterima SMTP ≤ 2 menit" = metrik `mail_queue_age_p95` (ARCHITECTURE §10).
- Retry: 1 m, 5 m, 15 m, 1 j, 4 j lalu `failed`; kegagalan terakhir menaikkan peringatan; pesanan tetap ada bila SMTP gagal (SYSTEM-FLOW §2).
- **Anti email-bombing**: batas per penerima per jenis (token): ≤ 5/jam dan ≤ 20/hari untuk email bertoken (reset, aktivasi, undangan, konfirmasi email), ≤ 3/hari untuk pengingat; penghitung di PostgreSQL; kelebihan ditunda diam-diam dan tidak mengubah respons (anti-enumerasi).
- **Tidak menyimpan isi email** yang berisi token; `email_log` menyimpan jenis templat, penerima tersamarkan, status, waktu. Templat Bahasa Indonesia (NFR-015), tautan memakai host Portal; tautan token tanpa parameter lain; halaman token `Referrer-Policy: no-referrer`.
- Pemantauan bounce: kotak surat bounce dibaca manual oleh Admin teknis (M1); bounce keras berulang pada satu penerima tidak mengubah status akun.

## Consequences
### Positive
- $0, data tidak keluar dari perusahaan (default).
### Negative / Trade-offs
- Deliverabilitas bergantung pada SMTP perusahaan; risiko ke spam bila SPF/DKIM salah.
### Follow-up Actions
- [ ] **Pertanyaan ke pemilik**: apakah ada SMTP/relay perusahaan dan domain pengirim? (jawaban menentukan Option 1 vs 2).
- [ ] devops-engineer: SPF/DKIM/DMARC dan uji penerimaan.

## Compliance / Verification
- Uji integrasi dengan SMTP tangkap (MailHog/Mailpit) pada CI; uji batas per penerima; ukur ≤ 2 menit pada staging.
