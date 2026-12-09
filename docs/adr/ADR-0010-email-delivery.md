# ADR-0010: Pengiriman email tanpa biaya

| Field | Value |
|---|---|
| Status | Accepted — [APR-0005](../approvals/APR-0005.md) (2026-12-09) |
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

## Revisi v0.2 — keputusan pemilik OD-3: Gmail pribadi lewat SMTP + App Password (pilot) (OPS-6)
**Menggantikan** "Decision" di atas untuk masa pilot (default SMTP perusahaan menjadi target pasca-pilot).
- **Konfigurasi**: `smtp.gmail.com:587` STARTTLS; akun Gmail milik pemilik dengan 2-Step Verification dan **App Password**. Kredensial hanya di rahasia **`MAIL_PASSWORD`** (Secret Manager → env kontainer `worker-mail`); **nilai sebenarnya tidak pernah ditulis di berkas repo atau dokumen mana pun**; `MAIL_USERNAME`/`MAIL_FROM_ADDRESS` juga dari env. Saran: akun Gmail **khusus pilot** (bukan kotak surat utama pemilik) agar paparan data dan salinan "Terkirim" terisolasi.
- **Batas pengiriman**: Gmail membatasi jumlah penerima per hari untuk akun pribadi (angka resmi dalam urutan **±500 penerima/hari**; verifikasi pada dokumentasi Google saat go-live) dan dapat menangguhkan akun yang terlihat massal. Antrian `mail` memberi **batas global per hari** di bawah ambang (konfigurasi, bawaan 400) dan metrik sisa kuota; pengiriman melebihi batas **ditunda** ke hari berikutnya dengan peringatan Admin teknis. Volume pilot (2 tenant) jauh di bawah batas.
- **Risiko deliverabilitas/merek**: pengirim tampil sebagai alamat Gmail (bukan domain perusahaan), SPF/DKIM/DMARC milik `gmail.com` (NFR-018 "SPF/DKIM" terpenuhi secara teknis oleh Google tetapi **tanpa kontrol domain sendiri**; dicatat sebagai temuan T-S5-12); Gmail menulis ulang `From` bila berbeda dari akun; email transaksional dapat masuk spam; ada salinan di folder **Terkirim** yang memuat tautan bertoken (tautan sekali pakai dan berumur pendek 60 menit/72 jam, lihat ADR-0012; folder dibersihkan berkala; akun 2FA).
- **Privasi (UU PDP)**: data pribadi (nama, email, nama perusahaan) transit/tersimpan di layanan konsumen Google; diterima pada pilot, dicatat di inventaris data S7.
- **Rencana pindah** ke domain perusahaan: (1) siapkan subdomain/alamat `no-reply@<domain perusahaan>`; (2) relay SMTP perusahaan atau Postfix + SPF/DKIM/DMARC (opsi lama ADR ini); (3) ganti `MAIL_*` di Secret Manager, uji di staging, ubah `From`; (4) tanpa perubahan kode (transport `smtp` Laravel). Pemicu pindah: sebelum tenant produksi pertama berbayar atau bila kuota/deliverabilitas bermasalah.
- **Cadangan (OPS-6)**: peralihan ke SMTP lain adalah **penggantian env manual** (belum teruji sampai uji staging); relay pihak ketiga hanya dengan approval terpisah (OD-3). Port 25 keluar GCP diblokir tetapi 587 tidak terpengaruh (ADR-0019).

## Revisi v0.3 (S-V2 — risiko diterima untuk pilot, dengan syarat)
Folder **Terkirim** akun Gmail berisi **tautan bertoken yang masih hidup** (aktivasi 72 j, undangan 72 j, reset 60 mnt). Penerimaan risiko pilot **bersyarat**:
1. Akun Gmail pilot memakai **MFA/2-Step Verification** (App Password hanya untuk SMTP), kata sandi akun kuat dan tidak dipakai di tempat lain; pemulihan akun diamankan.
2. **Hapus-otomatis/filter Terkirim**: filter Gmail yang menghapus atau melabeli otomatis pesan dari `no-reply`/subjek template (atau pembersihan terjadwal harian) sehingga token kedaluwarsa tidak tersisa; verifikasi berkala oleh pemilik.
3. **Hanya pengguna pilot dengan persetujuan** (pemberitahuan privasi singkat: email transaksional melalui Gmail); tidak ada pelanggan komersial.
4. Token tetap sekali pakai dan berumur pendek (ADR-0012), sehingga paparan terbatas.
**Gerbang keras (APR-0005)**: **tidak ada penjualan komersial** selama EBP berjalan pada Gmail pribadi **atau** hostname sslip.io; pindah ke domain perusahaan + SMTP layak (SPF/DKIM/DMARC) adalah **prasyarat M3**.

## Compliance / Verification
- Uji integrasi dengan SMTP tangkap (MailHog/Mailpit) pada CI; uji batas per penerima; ukur ≤ 2 menit pada staging.
