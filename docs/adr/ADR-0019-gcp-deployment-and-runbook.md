# ADR-0019: Topologi deployment di Google Cloud (satu VM), biaya, dan runbook deploy/rollback

| Field | Value |
|---|---|
| Status | Proposed (menunggu [APR-0005](../approvals/APR-0005.md)); **provisioning menunggu approval Cost terpisah** |
| Date | 2026-12-09 |
| Deciders | system-architect; keputusan pemilik: OD-1 (sslip.io), OD-2 (Google Cloud), OD-4 (diterima), OD-7 (email saja), OD-9, OD-10 (lanjut GCP berbayar dengan approval Cost sebelum trial berakhir); persetujuan manusia: APR-0005 + approval Cost |
| Related | PRD NFR-008, NFR-011, NFR-012, NFR-019; ADR-0009, ADR-0010, ADR-0013, ADR-0020; S5-REVIEW OPS-1, OPS-4, OPS-8, OPS-9, OPS-10 |

## Context
Pemilik memilih **Google Cloud** (OD-1/OD-2) dengan jejak minimal: satu VM Compute Engine menjalankan `docker compose`, snapshot Persistent Disk, dan bucket Cloud Storage terpisah (retensi/object lock) sebagai lokasi backup kedua dan penyimpan segel audit. Pemilik memiliki **free trial Google Cloud** (berbasis kredit dan terbatas waktu; nilai dan tanggal berakhir **dikonfirmasi pemilik dari konsol penagihan**). Ini **bukan zero-cost permanen**: setelah trial, GCP berbayar. NFR-019 melarang layanan berbayar tanpa approval record. Nama domain belum ada.

## Options Considered
### Option 1: Satu VM Compute Engine (Docker Compose) + Cloud Storage + Secret Manager — *dipilih*
- Pros: jejak minimal, mirip pola dev, mudah dipulihkan dari snapshot; semua stateful di satu PostgreSQL.
- Cons: titik kegagalan tunggal (NFR-011 best-effort, OPS-1).
### Option 2: Layanan terkelola (Cloud Run + Cloud SQL + Memorystore)
- Pros: HA/patching dikelola. Cons: biaya jauh lebih tinggi, kompleksitas, RLS/peran DB memerlukan penyesuaian; tidak sebanding untuk pilot.
### Option 3: VM e2-micro tier gratis selamanya (region AS)
- Pros: gratis permanen (batas tier berlaku). Cons: hanya region AS tertentu (latensi tinggi ke Indonesia, data pribadi pengguna Indonesia di luar negeri — pertimbangan UU PDP), 1 GB RAM tidak cukup untuk PostgreSQL + PHP-FPM + 3 worker + argon2id.

## Decision
**Option 1**, **region preferensi `asia-southeast2` (Jakarta)** (latensi dan lokasi data PDP); trade-off terhadap region AS tier gratis dicatat di atas dan pada §Biaya. Bila Jakarta tidak tersedia/tak sesuai anggaran, fallback `asia-southeast1` (Singapura) dengan keputusan pemilik.

### Topologi
| Komponen GCP | Peran | Catatan keamanan |
|---|---|---|
| 1 VM Compute Engine (ukuran ditentukan uji beban; Debian/Ubuntu LTS, Docker Compose) | Caddy, php-fpm (pool `portal`/`ops` dan **pool `integration` terpisah** dengan UID berbeda — SEC-1), worker `outbox`/`mail`/`default`, scheduler, PostgreSQL 17, segel-signer (kontainer/UID terpisah) | Service account khusus (bukan default); **tanpa `secretAccessor`** (v0.3, ADR-0020 §1); hanya `storage.objectCreator` pada bucket backup/segel + penulis log/metrik |
| Persistent Disk (boot + data) | Data PostgreSQL pada disk data; **snapshot harian terjadwal** + snapshot sebelum deploy | Enkripsi at-rest bawaan Google; CMEK opsional (Cloud KMS, jika Security meminta) |
| **IP eksternal statis** (dicadangkan) | Alamat tetap untuk DNS, daftar IP sistem, dan pemulihan VM | Wajib: DNS dan `redirect_uri`/allowlist bergantung pada IP tetap |
| Firewall VPC | Hanya 80/443 masuk dari internet; SSH **tidak** terbuka publik (IAP TCP forwarding / OS Login); `ops.` dapat dibatasi IP | Egress dibatasi bila perlu |
| Cloud Storage bucket `backup` (lokasi/region **berbeda** dari VM bila anggaran memungkinkan) | Dump terenkripsi `age`, retensi 7 harian/4 mingguan/12 bulanan, *retention policy* | Akun layanan backup hanya `objectCreator` |
| Cloud Storage bucket `audit-seals` terpisah | Segel audit append-only; **retention policy terkunci** (bucket lock) | Akun layanan hanya `objectCreator`, tanpa hak hapus (ADR-0013/0020) |
| Secret Manager | Rahasia aplikasi (ADR-0020) termasuk `MAIL_PASSWORD` | Hanya **pemilik** (deploy script di mesin pemilik) yang membaca; **VM tidak punya akses**; versi disimpan |
| Cloud Monitoring (uptime check dari luar VM) + saluran peringatan OD-7 | Pemantauan di luar host (OPS-5) | — |
| DNS | Pilot: **sslip.io** (tanpa rekaman yang dikelola; IP tertanam di nama). Setelah domain sungguhan: rekaman `A` ×3, **TTL 300 detik** | Lihat risiko ketergantungan sslip.io |

**Domain (OD-1 — DIPUTUSKAN pemilik, menggantikan opsi subdomain perusahaan untuk pilot)**: pilot memakai hostname **sslip.io yang diturunkan dari IP eksternal statis**, tanpa membeli domain: `portal.<ip-dashed>.sslip.io`, `ops.<ip-dashed>.sslip.io`, `int.<ip-dashed>.sslip.io` (mis. IP `203.0.113.7` → `portal.203-0-113-7.sslip.io`). Implikasi desain:
- **Hostname adalah konfigurasi** (`EBP_PORTAL_HOST`, `EBP_OPS_HOST`, `EBP_INT_HOST` di env; tidak ada hostname di kode). `<domain>` di semua dokumen berarti nilai ini. **Tautan email memakai hostname Portal** (`https://portal.<…>/undangan/<token>` dst.).
- **Cookie per-host**: tiga host berbeda tidak berbagi cookie; awalan `__Host-` tetap berlaku (Secure, Path=/, tanpa atribut Domain) — tidak ada cookie lintas host yang bergantung pada domain induk (`sslip.io` adalah domain pihak ketiga; **tidak boleh** menyetel `Domain=`).
- **IP statis wajib**: IP eksternal statis dicadangkan; berubahnya IP = hostname berubah.
- **Pindah IP atau ke domain sungguhan nanti = hanya konfigurasi**: ubah env host, terbitkan sertifikat baru, dan **daftarkan ulang `loginUrl`/`redirectUris`/`eventsUrl`/`catalogUrl` setiap sistem lewat CLI FR-054** (`ebp:system:update`); `iss` assertion dan `jwksUrl` berubah sehingga sistem (DMS) harus memperbarui konfigurasi `iss`/JWKS (ping mengembalikannya). Kunci mesin dan kontrak tidak berubah.
- **Risiko ketergantungan pihak ketiga (sslip.io)**: layanan DNS pihak ketiga gratis yang tidak berada dalam kendali kita: gangguan/penghentian/penyalahgunaan membuat ketiga hostname tidak dapat di-resolve; reputasi bersama dapat memengaruhi batas laju penerbitan Let's Encrypt (batas per domain terdaftar `sslip.io` bersama pengguna lain → **penerbitan/perpanjangan dapat ditolak**; mitigasi: simpan sertifikat terbit, perpanjang lebih awal (≥ 30 hari), alert kegagalan). **Mitigasi strategis: beralih ke subdomain domain perusahaan sebelum penjualan komersial** (batas pilot; dicatat sebagai risiko R-13 dan prasyarat gerbang rilis komersial).
- Tidak ada **HSTS preload** (domain bersama tak layak preload); HSTS biasa (`max-age`, tanpa `includeSubDomains`/`preload`).

**TLS (OPS-10; menggantikan "nginx+certbot")**: reverse proxy **Caddy** (gratis, otomatis) menggantikan nginx sebagai terminasi TLS dan penyaji statis: sertifikat **Let's Encrypt per hostname** (HTTP-01/TLS-ALPN-01 otomatis; tidak ada wildcard), perpanjangan otomatis, penyimpanan sertifikat pada volume persisten yang masuk backup; TLS ≥ 1.2; header keamanan (HSTS, CSP per host sesuai ADR-0009, `Referrer-Policy`) dikonfigurasi di Caddyfile; peringatan bila sisa masa sertifikat < 14 hari atau penerbitan gagal. Pembatasan kasar per IP (sebelumnya `limit_req` nginx) dipindahkan ke **lapisan aplikasi** (ADR-0017) dan firewall GCP; referensi "nginx" di dokumen lain dibaca sebagai "Caddy". Host Operator dapat dibatasi IP di Caddy (`remote_ip`).

**SMTP**: GCP memblokir port keluar **25**; ini **tidak** memengaruhi Gmail SMTP port **587** (STARTTLS) pada ADR-0010.

### Biaya (WAJIB approval Cost sebelum provisioning)
Tidak ada harga yang dicantumkan di sini. Setiap butir berikut diisi lewat **GCP Pricing Calculator** oleh pemilik/devops dan dilampirkan pada approval Cost:
1. Compute Engine: tipe mesin + jam/bulan (VM utama; staging on-demand bila ada).
2. Persistent Disk: boot, data, dan snapshot (jumlah dan retensi).
3. IP eksternal statis (termasuk bila VM berhenti).
4. Egress jaringan (≈ trafik Portal + webhook + unduh backup).
5. Cloud Storage: bucket `backup` (kelas penyimpanan, retensi, operasi), bucket `audit-seals`.
6. Secret Manager (jumlah rahasia dan versi, akses).
7. Cloud Monitoring/Logging di atas kuota gratis (Cloud DNS hanya setelah pindah ke domain sungguhan).
8. Opsional: Cloud KMS (CMEK).
9. Domain: **tidak ada biaya pilot** (sslip.io); biaya domain/subdomain muncul hanya bila pindah (subdomain domain perusahaan: tanpa biaya tambahan).

**Trial**: pilot berjalan di atas **kredit free trial** (biaya nol selama trial berlaku; jumlah kredit dan tanggal berakhir menunggu konfirmasi pemilik dari konsol). Aturan: (a) **budget alert** pada akun penagihan (ambang mis. 50/90/100% dari kredit, penerima: pemilik); (b) **tidak meng-upgrade ke akun berbayar** tanpa **record approval Cost terpisah**; (c) **rencana akhir trial — OD-10 DIPUTUSKAN pemilik**: **lanjut di GCP berbayar**, dengan **record approval Cost terpisah dibuat sebelum trial berakhir** (target ≥ 30 hari sebelumnya) yang **wajib memuat butir harga dari GCP Pricing Calculator** (daftar 1–9 di atas); tanpa record itu tidak ada peningkatan ke akun berbayar. Jalur migrasi tetap tersedia lewat runbook restore (restore drill dari backup) sebagai rencana cadangan bila approval Cost ditolak; (d) resource trial yang habis/ditangguhkan tidak boleh menghapus backup: salinan terenkripsi bulanan diunduh ke penyimpanan milik pemilik (offline) sebagai jaring pengaman.

### Ketersediaan (OPS-1, koreksi hitungan; **OD-4 DITERIMA pemilik**: NFR-011 best-effort pada satu VM selama pilot, RTO hingga ≈ 4 jam; dicatat sebagai risiko diterima di APR-0005)
- Jendela NFR-011: 07:00–19:00 WIB Senin–Sabtu = 12 jam × 26 hari ≈ **312 jam/bulan**. Target 99,5% ⇒ anggaran henti ≈ 0,5% × 312 = **±1,56 jam (≈ 94 menit) per bulan** di dalam jendela. (Hitungan v0.1 "±3,6 jam" memakai 720 jam/bulan dan **salah**.)
- **RTO 4 jam (NFR-012) melebihi anggaran bulanan**: satu insiden kehilangan VM yang dipulihkan 4 jam di jam layanan melanggar target bulan itu. Satu VM ⇒ **NFR-011 best-effort**.
- Mitigasi: (1) runbook restore tertulis dan **diuji** (bulanan); (2) `bootstrap.sh` + `docker-compose.yml` + env dari Secret Manager sehingga VM baru dapat berdiri tanpa langkah manual lain; (3) **cold standby**: pemulihan dari snapshot Persistent Disk terbaru ke VM baru (target RTO kerja ≤ 1–2 jam, diverifikasi saat restore drill; bukan jaminan) dan dump terenkripsi sebagai jalur kedua (RTO ≤ 4 jam); (4) pemeliharaan hanya di luar jendela; (5) DNS TTL 300 detik dan IP statis yang dapat dipasang ulang menghapus waktu propagasi dari RTO.
- Opsi anggaran (tidak diambil sekarang): VM standby hangat atau instance group — butuh approval Cost.

## Runbook deploy dan rollback (OPS-8; OD-9: **pemilik sendiri** memegang akses deploy)
1. **Build** di CI (gratis): lint, uji, `deptrac`, `size-limit`, `composer/npm audit`, gitleaks; image dipush ke **GHCR (gratis)** atau Artifact Registry; rilis dirujuk dengan **digest** (`@sha256:…`), bukan tag mengambang.
2. **Gerbang persetujuan manual**: CI tidak punya kredensial ke VM. Pemilik menjalankan skrip `deploy.sh <digest>` dari mesinnya melalui IAP/OS Login (tidak ada kunci SSH deploy di CI atau VM).
3. **Pra-deploy**: snapshot PD + dump logis (`ebp_backup`) bertanda waktu; periksa ruang disk dan `/readyz`.
4. **Migrasi pola expand/contract**: rilis N hanya menambah (kolom/tabel/indeks, nullable atau default); langkah `contract` (hapus/ubah) hanya di rilis N+1 setelah N stabil. Migrasi memakai peran **`ebp_migrator`** (pemilik skema) terpisah dari peran aplikasi; kata sandinya hanya dibaca skrip deploy.
5. **Mode pemeliharaan** (`artisan down`, di luar jendela layanan) hanya bila migrasi tidak kompatibel dua arah.
6. **Rilis**: `docker compose pull` (digest) → `up -d` dengan `stop_grace_period: 60s` dan `restart: unless-stopped`; `php artisan queue:restart` dan penyegaran pool PHP-FPM; worker selesai pekerjaan berjalan dahulu (graceful).
7. **Verifikasi**: `/healthz`, `/readyz`, smoke test ESLP dengan sistem dummy, antrian/outbox lag normal.
8. **Rollback**: kembali ke digest sebelumnya (migrasi expand kompatibel mundur, sehingga tanpa restore DB); bila data rusak: restore snapshot pra-deploy (jalur runbook restore). Setiap rilis mencatat digest sebelumnya di `releases.log` di VM.
9. **Catatan rilis** dan perubahan kontrak: kontrak integrasi beku → perubahan non-aditif tidak boleh dirilis tanpa ADR.

### Staging dan lingkungan (OPS-9)
Staging = **proyek compose terpisah** dengan basis data terpisah (pada VM staging sementara yang dinyalakan saat dibutuhkan, atau VM yang sama bila sumber daya cukup — keputusan setelah ukuran VM diketahui); versi PostgreSQL mayor **sama** dengan produksi; NTP (chrony/NTP GCE) aktif; data sintetis; restore drill dijalankan di staging. Tidak ada data produksi di non-produksi (NFR-008).

## Consequences
### Positive
- Jejak kecil, pemulihan dari snapshot, backup/segel di luar VM, tidak ada akses deploy dari CI.
### Negative / Trade-offs
- Tidak gratis setelah trial; NFR-011 best-effort; ketergantungan pada satu orang (pemilik) untuk deploy (risiko bus-factor — dicatat sebagai risiko R-12).
### Follow-up Actions
- [ ] Pemilik: konfirmasi nilai kredit dan tanggal akhir trial; set budget alert; buat approval Cost berisi harga Pricing Calculator **sebelum trial berakhir** (OD-10 diputuskan; tidak ada OD terbuka di S5); pindah ke subdomain perusahaan sebelum penjualan komersial.
- [ ] devops-engineer: harga lewat Pricing Calculator → approval Cost; `bootstrap.sh`, `deploy.sh`, runbook restore.

## Revisi v0.3 (verifikasi ulang S5)
- **O-V1 — pemantauan eksternal WAJIB** (bukan opsional): **Cloud Monitoring uptime check** (di luar VM) terhadap `https://portal.<…>/healthz` dan `/readyz`, dengan **saluran notifikasi email milik Cloud Monitoring sendiri** (alamat pemilik) — **bukan** melalui SMTP/Gmail aplikasi — sehingga kematian VM atau pemblokiran Gmail tetap menghasilkan peringatan. Kebijakan peringatan: gagal 2 pemeriksaan berturut-turut dari ≥ 2 lokasi. Peringatan internal aplikasi tetap lewat email aplikasi (OD-7). Kuota gratis/trial dicantumkan pada butir biaya 7; bila melebihi, masuk approval Cost.
- **O-V3 — menarik image privat GHCR**: VM menarik image dengan **token baca-saja (`read:packages`, fine-grained/PAT klasik minimal)** yang **didorong skrip deploy pemilik** ke berkas kredensial Docker (`~/.docker/config.json`, 0600) pada setiap deploy dan **tidak disimpan di Secret Manager/VM jangka panjang** (dihapus/diganti setelah `pull`; kedaluwarsa pendek). Alternatif: image publik tanpa rahasia hanya bila tidak memuat kode sensitif (tidak diambil). Artifact Registry: service account VM mendapat `artifactregistry.reader` (satu-satunya peran runtime tambahan, tanpa akses rahasia).
- **O-V4**: snapshot PD crash-consistent; **dump logis adalah jalur utama pemulihan**; snapshot untuk pemulihan cepat dan harus diuji (ADR-0020 §3). Runbook restore menempatkan dump lebih dulu; RTO kerja snapshot ≤ 1–2 j adalah target, bukan jaminan.
- **O-V5**: seluruh referensi diagram/narasi "nginx" → **Caddy**.
- **S-V1**: lihat ADR-0020 §1 (tanpa `secretAccessor` runtime; blokir metadata server bila ada akses runtime).
- **Gerbang rilis komersial (S-V2)**: tidak ada penjualan komersial selama EBP masih berjalan di **Gmail pribadi** atau **hostname sslip.io**; pindah ke domain perusahaan + SMTP layak adalah **prasyarat M3** (APR-0005 Conditions).

## Compliance / Verification
- Restore drill bulanan (snapshot dan dump) dengan laporan; uji rollback pada staging; peringatan umur backup/sertifikat; tinjauan biaya terhadap budget alert.
