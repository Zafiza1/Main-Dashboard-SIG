# ADR-0008: Registrasi sistem dan kredensial mesin (FR-054)

| Field | Value |
|---|---|
| Status | Proposed (menunggu [APR-0005](../approvals/APR-0005.md)) |
| Date | 2026-12-09 |
| Deciders | system-architect (persetujuan manusia: APR-0005, area Security) |
| Related | PRD FR-014, FR-046, FR-054, NFR-003, NFR-020, UF-25, UF-30; ADR-0005, ADR-0007 |

## Context
Setiap sistem terdaftar di EBP dengan kredensial mesin unik yang dapat dirotasi/dicabut tanpa downtime dan hanya berlaku untuk sistem itu; EBP menolak klaim tenant yang tidak terdaftar untuk sistem tersebut. Registrasi dilakukan oleh Admin teknis **tanpa UI di M1** (UI-UX §2.2).

## Options Considered
### Option 1: Kunci API bertipe bearer (acak 256 bit, hash di DB, dua slot aktif)
- Pros: sederhana, rotasi tanpa downtime, mudah dicabut, cocok untuk Laravel/sistem lain.
- Cons: rahasia bersama; bocor lewat log bila ceroboh (dimitigasi format dikenali + scanner rahasia).
### Option 2: OAuth2 client-credentials (JWT bertanda tangan klien)
- Pros: tidak ada rahasia dikirim. Cons: sistem harus mengelola pasangan kunci + JWT assertion; lebih rumit tanpa manfaat signifikan pada saluran TLS tertutup.
### Option 3: mTLS
- Pros: kuat. Cons: PKI untuk host zero-cost, beban operasional; dapat ditambahkan nanti di lapisan nginx.

## Decision
**Option 1** untuk arah **sistem → EBP**; **tanda tangan Ed25519 EBP** untuk arah **EBP → sistem** (ADR-0007).

### Registri sistem (`systems`)
`code` (unik, `^[a-z][a-z0-9-]{1,23}$`, dipakai di `/masuk/sistem/{kode}`), `name`, `description` (Bahasa Indonesia, dari pemilik sistem, NFR-015), `category`, `presentation` (`color`, orbit: `radius`, `speed`, `size`, `initialAngle`), `loginUrl` (https), `redirectUris[]` (ADR-0005), `eventsUrl`, `catalogUrl`, `status` (`active`, `disabled`). Mendaftarkan sistem otomatis membuat butir harga (`price_item`) dengan harga belum diatur (Operator mengisi; FR-046). Menambah sistem baru **tidak mengubah kode portal** (NFR-020).

### Kunci mesin (`system_credentials`)
- Format: `ebpk_<keyId>_<secret>`; `keyId` 12 karakter base32, `secret` 52 karakter base32 (256 bit). Tampil **sekali** saat dibuat; DB menyimpan `keyId`, `SHA-256(secret)`, `system_id`, `status` (`active`, `revoked`), `created_at`, `expires_at` (opsional, default 365 hari), `last_used_at`.
- Dibandingkan **constant-time**; `system_id` dipastikan dari kunci, **bukan** dari klaim di body; kunci sistem A tidak pernah sah untuk data sistem B.
- **Maksimal 2 kunci aktif** per sistem: rotasi = buat kunci baru → pasang di sistem → cabut yang lama (tanpa downtime). Pencabutan berlaku seketika (pencarian per request, tanpa cache).
- Pembatasan: 600 req/menit/kunci (NFR-003) dengan 429 + `Retry-After`; daftar IP asal opsional per sistem; kunci yang gagal berulang memicu peringatan.
- Klaim tenant: EBP hanya mengembalikan data tenant yang **memiliki lisensi sistem itu** (`license_systems`); permintaan untuk tenant lain → 404 seragam (`TENANT_NOT_REGISTERED_FOR_SYSTEM`) dan dicatat.
- Format kunci dikenali oleh `gitleaks`/pemeriksaan pre-commit (aturan kustom `ebpk_`).

### Kunci tanda tangan EBP
Pasangan Ed25519 (`kid` bertanggal), privat di berkas rahasia server (mode 0400, bukan di DB/repo), publik di JWKS `GET /.well-known/ebp-jwks.json` (cache sistem ≤ 1 jam; ambil ulang saat `kid` tak dikenal). Rotasi: terbitkan kunci baru ke JWKS, mulai menandatangani dengan kunci baru setelah ≥ 1 jam, pertahankan kunci lama di JWKS ≥ 25 jam (assertion 60 detik dan retry ≤ 24 jam ditandatangani ulang per percobaan).

### Operasi Admin teknis (CLI di server, tercatat di audit Operator/platform)
`ebp:system:register`, `ebp:system:update`, `ebp:system:disable`, `ebp:system:credential:create|list|revoke`, `ebp:signing-key:rotate`, `ebp:sync:resync`, `ebp:outbox:dead-letters`, `ebp:staff:create|reset-password|reset-mfa` (akun Operator/Admin teknis dibuat dan dipulihkan di luar aplikasi web; FR-014, FR-045). CLI hanya dapat dijalankan oleh akun OS yang berwenang dan menulis entri audit.

## Consequences
### Positive
- Rotasi tanpa downtime; sistem tidak dapat memalsukan sistem lain; sistem tidak menyimpan rahasia penandatangan EBP.
### Negative / Trade-offs
- Rahasia bersama di tiap sistem (disimpan di env sistem); pencurian = peniruan sampai dicabut — dimitigasi rate limit, IP allowlist, alert, rotasi.
- Tanpa UI: operasi lewat CLI (sesuai UI-UX).
### Follow-up Actions
- [ ] devops-engineer: penyimpanan rahasia (berkas 0400/Docker secrets) dan prosedur rotasi.
- [ ] security-engineer: tinjau CLI sebagai permukaan hak istimewa.

## Compliance / Verification
- Uji: kunci A untuk data B → ditolak; kunci dicabut → ditolak pada request berikutnya; rotasi dengan dua kunci aktif tanpa kegagalan; kunci tak pernah muncul di log (uji scrubber).
