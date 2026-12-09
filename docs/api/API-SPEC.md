# API Specification: EBP Console & Portal

| Field | Value |
|---|---|
| Version | v0.3.0 (verifikasi ulang S5 selesai; lihat [S5-REVIEW](../architecture/S5-REVIEW.md) §4–§5) |
| Status | Draft — **§7 (kontrak integrasi) adalah kandidat BEKU** pada Gate S5; perubahan sesudahnya wajib ADR + pemberitahuan ke konsumen (agents/system-architect/AGENT.md) |
| Base URL | Portal/Console: `https://portal.<domain>/api/v1` · Operator: `https://ops.<domain>/api/v1` · Integrasi mesin: `https://int.<domain>/integration/v1` |
| Owner | system-architect |
| Inputs | PRD-0001 v1.2, SYSTEM-FLOW v0.3, UI-UX v0.4, [ARCHITECTURE](../architecture/ARCHITECTURE.md) v0.1, ADR-0001..0018 |
| OpenAPI file | belum ada; diturunkan dari dokumen ini di S6/S8 (artefak `openapi.yaml` dibuat backend-engineer dan diuji CI terhadap dokumen ini) |
| Approval | [APR-0005](../approvals/APR-0005.md) (Pending) |

## 1. Overview
Tiga permukaan API dengan konsumen berbeda:

| Permukaan | Konsumen | Host | Autentikasi |
|---|---|---|---|
| **Portal/Console API** (§5) | SPA `apps/portal` | `portal.<domain>` (same-origin) | Cookie sesi akun + CSRF; sebagian publik |
| **Operator API** (§6) | SPA `apps/operator` | `ops.<domain>` | Cookie sesi staf + CSRF |
| **Kontrak integrasi EBP ↔ sistem** (§7) | Sistem terintegrasi (DMS, …) | `int.<domain>` (+ endpoint milik sistem) | Kunci mesin (sistem→EBP), tanda tangan Ed25519 (EBP→sistem) |

**Total endpoint (konsisten dengan ARCHITECTURE §8)**: Portal/Console **68** (P-01..P-16 = 16, A-01..A-10 = 10, L-01..L-07 = 7, B-01..B-09 = 9, C-01..C-26 = 26), Operator **25** (O-01..O-25), kontrak integrasi **9** endpoint (7 milik EBP + 2 milik sistem) dengan **6** tipe event.

Admin teknis **tidak** memiliki API HTTP di M1 (CLI di server; ADR-0008). Tidak ada endpoint untuk menghapus lisensi atau slot (FR-009).

## 2. Konvensi
- JSON UTF-8, field `camelCase`, nama dalam Bahasa Inggris (label tampilan Bahasa Indonesia ada di UI). Path dalam Bahasa Inggris.
- **ID**: UUIDv7 string; ID tak dapat ditebak. Nomor pesanan manusiawi `EBP-YYYYMMDD-NNNN` adalah field terpisah (`number`).
- **Waktu**: instan = ISO 8601 UTC (`2027-12-31T17:00:00Z`); **tanggal bisnis** = `YYYY-MM-DD` dalam WIB (`expiresOn`); klien memformat dengan `Asia/Jakarta` (ADR-0014).
- **Uang**: bilangan bulat rupiah (`*Amount`), tanpa desimal.
- **Paginasi** (FR-047): `?page=1&pageSize=25&q=<teks>`; `pageSize` maks 50 (bawaan 25); respons `{ "data": [...], "meta": { "page", "pageSize", "total", "totalPages" } }`. Pencarian `q` pada nama/email (panjang ≥ 2).
- **Urutan**: `?sort=field` / `-field` hanya pada field yang disebut di tiap endpoint.
- **Versi sumber daya (ETag)** (UI-UX §3.0.6 butir 5): sumber daya tunggal yang dapat diubah mengembalikan `ETag: W/"<rowVersion>"` dan memuat field `rowVersion` (integer). Mutasi atas sumber daya itu **wajib** `If-Match`; tidak ada → 428 `PRECONDITION_REQUIRED`; tidak cocok → 412 `VERSION_CONFLICT` (klien menampilkan "Data berubah. Memuat ulang…").
- **Idempotensi** (SEC-9, BE-10, FE-11): `Idempotency-Key` (UUID) **wajib** pada `POST` pembuatan yang ditandai ✱ (§5); tidak ada ⇒ `400 VALIDATION_FAILED` (`details.fields[0].issue="required"`). Cakupan kunci = **(prinsipal, tenant, rute)**; prinsipal untuk endpoint publik (P-05) = **IP klien /32 atau /64** + kunci (bukan global). Kunci + hash permintaan disimpan 24 jam; permintaan sama ⇒ respons asli diputar ulang (status + badan); kunci sama dengan isi berbeda ⇒ `409 IDEMPOTENCY_KEY_REUSED`; permintaan ganda yang **sedang diproses** ⇒ `409 REQUEST_IN_PROGRESS` dengan `Retry-After: 1`. **Pemeriksaan idempotensi dilakukan sebelum solusi anti-bot dikonsumsi**, sehingga retry jaringan tidak menghabiskan solusi PoW.
- **Konteks tenant**: **eksplisit di path** `/tenants/{tenantId}/…` pada setiap permintaan (FR-028); tidak ada tenant "aktif" di sesi server. Tenant yang bukan milik akun → **404 seragam**.
- **Korelasi**: tiap respons memuat header `X-Request-Id`; galat memuat `correlationId` (sama) untuk "Kode referensi" UI.
- **Cache**: respons ber-sesi `Cache-Control: no-store`; kecuali `GET /public/config` dan `GET /public/catalog` (`public, max-age=300`).
- **Bahasa**: pesan galat `message` dalam Bahasa Indonesia untuk tampilan; klien memakai `code` untuk logika. Teks anti-enumerasi persis mengikuti UI-UX §4.1.
- **Batas ukuran dan tipe**: badan ≤ 64 KB (`413 PAYLOAD_TOO_LARGE`); `Content-Type: application/json` wajib pada badan (`415 UNSUPPORTED_MEDIA_TYPE`). Batas per field (BE-11; ditegakkan server, string dipangkas spasi tepi lalu **ditolak** bila melanggar):

| Field | Aturan |
|---|---|
| `email` | RFC 5322 sederhana, ≤ 254, dinormalisasi huruf kecil |
| `name` (akun/pembeli) | 2–100; `company.name` 3–150; `company.address` 5–300 |
| `npwp` | opsional, 15–16 digit (titik/strip dibuang) |
| `phone` | 9–15 digit (boleh `+62`/`08`) |
| `password`/`newPassword` | 12–128 |
| `code` MFA | 6 digit; `recoveryCode` 16 karakter Crockford base32 (tanda strip diabaikan) |
| `seats` | bilangan bulat 1–100; `slots` 1–1.000 per pesanan (usulan, T-S5-05) |
| `reason`/`note` | 3–500 |
| `q` | 2–100 |
| `systemCode` | `^[a-z][a-z0-9-]{1,23}$`; `roleCode` `^[a-z][a-z0-9_]{1,39}$` |
| UUID di path | UUID valid, selain itu `404` |

- **CSRF**: endpoint `/integration/*`, `/.well-known/*`, dan POST publik tanpa sesi (P-03..P-14, A-01, O-01) **dikecualikan** dari pemeriksaan `X-XSRF-TOKEN`/`__Host-XSRF-TOKEN` karena tidak memakai cookie sesi (A-01/O-01 tetap memeriksa `Origin`); semua POST ber-cookie sesi wajib CSRF (§3.1).

## 3. Autentikasi dan otorisasi
### 3.1 Prinsipal dan sesi
| Prinsipal | Cookie | Level sesi |
|---|---|---|
| Akun (Super Admin, pengguna web) — Portal | `__Host-ebp_sid` | `full`, `mfa_pending`, `must_change_password`, `must_enroll_mfa` (ADR-0006) |
| Staf (Operator) — Ops | `__Host-ebp_ops_sid` | sama |
| Transaksi login sistem | `__Host-ebp_slt` (HttpOnly, Secure, Lax) | tidak membuat sesi akun (ADR-0005) |

- **CSRF**: semua metode selain GET/HEAD memerlukan header `X-XSRF-TOKEN` yang nilainya sama dengan cookie **`__Host-XSRF-TOKEN`** (dikeluarkan oleh `GET /session`; awalan `__Host-` karena `sslip.io` mungkin tidak ada di Public Suffix List — F-V1) **dan terikat sesi** (HMAC dari id sesi + salt, diverifikasi server; ADR-0006) serta `Origin` yang **persis sama** dengan host Portal/Operator (tanpa kecocokan sufiks); selain itu 403 `CSRF_MISMATCH`. **Setiap endpoint yang membuat atau menaikkan sesi** (A-01, A-02, A-04, B-03, P-07, P-09, P-13 dan padanan Operator) dan **L-01** mengeluarkan `__Host-XSRF-TOKEN` baru; klien **wajib membaca ulang** cookie itu setelah respons tersebut (FE-1). Endpoint `tx` (L-0x) juga memeriksa `Origin` dan cookie `__Host-ebp_slt` (SEC-17).
- **Sesi terbatas** (`level` ≠ `full`): hanya rute allow-list (UI-UX §3.0.2 status B/C/D); lainnya 403 `SESSION_LIMITED` dengan `details.requiredStep` ∈ `mfa`, `change_password`, `enroll_mfa`.
- Sesi akun di rute Operator atau sebaliknya → 403 `FORBIDDEN`.

### 3.2 Legenda otorisasi (kolom "Auth")
`P` publik · `A` sesi akun `full` · `A*` sesi akun level apa pun yang diizinkan rute (lihat baris) · `M` anggota **aktif** tenant `{tenantId}` · `S` Super Admin aktif tenant · `O` Operator `full` · `TX` memegang `tx` + cookie `__Host-ebp_slt`.
Kolom **RO** = aksi diizinkan saat tenant **hanya baca**: ✓ diizinkan; ✗ ditolak 403 `TENANT_READ_ONLY` (FR-010). Aksi baca selalu ✓.

### 3.3 Otorisasi per lapisan
Controller → Policy (peran) → transaksi dengan `app.tenant_id` + RLS (ADR-0003). Tiap endpoint tenant juga lolos uji lintas tenant otomatis.

## 4. Model galat
```json
{
  "error": {
    "code": "SLOT_LIMIT_REACHED",
    "message": "Slot penuh. Beli slot tambahan untuk mengundang pengguna.",
    "details": { "fields": [{ "field": "email", "issue": "invalid_format" }] },
    "correlationId": "01HZY…"
  }
}
```
| HTTP | `code` | Keterangan |
|---|---|---|
| 400 | `VALIDATION_FAILED` | Input tidak valid; `details.fields[]` = `{field, issue}` (**`details` selalu objek**; kunci lain per kode, mis. `reason`, `total`, `used`, `hint`, `readOnlyFrom`, `requiredStep`) (`required`, `invalid_format`, `too_long`, `too_short`, `out_of_range`, `breached_password`, `not_in_catalog`) |
| 400 | `ANTIBOT_FAILED` | Tantangan anti-bot salah/kedaluwarsa/dipakai |
| 401 | `UNAUTHENTICATED` | Tidak ada sesi / sesi berakhir (`details.reason`: `idle`, `absolute`, `revoked`) |
| 401 | `AUTH_FAILED` | Email atau password salah (**seragam**, juga untuk email tak dikenal) / kode MFA salah |
| 403 | `FORBIDDEN` | Peran tidak cukup / prinsipal salah |
| 403 | `CSRF_MISMATCH`, `SESSION_LIMITED` | Lihat §3 |
| 403 | `TENANT_READ_ONLY` | Lisensi habis (FR-010); `details.readOnlyFrom` |
| 403 | `ACCESS_DENIED_NO_ASSIGNMENT` | Kredensial valid tetapi tak punya penugasan di sistem (hanya ESLP) |
| 404 | `NOT_FOUND` | Tak ada **atau** bukan milik tenant (seragam) |
| 404 | `LINK_INVALID` | Token undangan/aktivasi/reset/konfirmasi tidak valid, kedaluwarsa, terpakai, atau dibatalkan (**seragam**) |
| 409 | `CONFLICT` | Umum |
| 409 | `SLOT_LIMIT_REACHED` | `details`: `total`, `used` |
| 409 | `MEMBER_ALREADY_ACTIVE` / `MEMBER_REMOVED` / `INVITATION_PENDING` / `REACTIVATION_PENDING` | Arahan FR-030/FR-018 (`details.hint`: `assign`, `reactivate`, `resend_or_cancel`) |
| 409 | `LAST_SUPER_ADMIN` | Tenant tidak boleh tanpa Super Admin (FR-040) |
| 409 | `RENEWAL_ALREADY_PENDING` | FR-007 |
| 409 | `ORDER_NOT_PENDING`, `PAYMENT_REFERENCE_USED`, `ORDER_EXPIRED` | FR-003 |
| 409 | `IDEMPOTENCY_KEY_REUSED` | Kunci sama, isi beda |
| 412 | `VERSION_CONFLICT` | `If-Match` tidak cocok |
| 422 | `ROLE_NOT_IN_CATALOG`, `SYSTEM_NOT_LICENSED`, `EMAIL_NOT_CHANGEABLE` | Aturan bisnis terhadap input valid |
| 428 | `PRECONDITION_REQUIRED` | `If-Match` hilang |
| 429 | `RATE_LIMITED` | Header `Retry-After` (detik) |
| 500 | `INTERNAL_ERROR` | Tanpa detail teknis |
| 503 | `SERVICE_UNAVAILABLE` | Dependensi tak tersedia |

Aturan anti-enumerasi: respons login gagal, reset, kirim ulang aktivasi, pengajuan pesanan, undangan/aktivasi tak valid **identik** (status, badan, dan jenis waktu) untuk kasus "ada" dan "tidak ada" (FR-002, FR-020, FR-024, FR-033, FR-061).

### 4.1 Galat tambahan: integrasi, pemetaan klien
Amplop sama (`{error:{code,message,details,correlationId}}`) dipakai di **kontrak integrasi** (kedua arah).

| HTTP | `code` | Arah / kapan |
|---|---|---|
| 400 | `CODE_INVALID` | Sistem→EBP: kode login kedaluwarsa/terpakai/tak cocok (seragam) |
| 400 | `UNSUPPORTED_CONTRACT_VERSION` | `EBP-Contract-Version` tidak didukung |
| 400 | `AUDIENCE_MISMATCH` | EBP→sistem: `EBP-Audience`/`systemCode` di data bukan milik penerima (tidak dicoba ulang) |
| 401 | `CLIENT_AUTH_FAILED` | Sistem→EBP: kunci mesin tak sah (seragam) |
| 401 | `SIGNATURE_INVALID`, `TIMESTAMP_SKEW` | EBP→sistem (dicoba ulang oleh pengirim) |
| 403 | `SYSTEM_DISABLED` | Sistem dinonaktifkan |
| 403 | `ACCESS_REVOKED` | Penukaran kode: status berubah (`details.reason`: `membership_removed`, `assignment_revoked`, `needs_review`, `account_disabled`, `tenant_not_registered`) |
| 404 | `TENANT_NOT_REGISTERED_FOR_SYSTEM` | `license-status?tenantId=` asing. **Pasangan di `sessions/check` tidak pernah 404** (`valid:false` dalam 200) |
| 409 | `REQUEST_IN_PROGRESS` | Idempotensi (§2) |
| 413 / 415 | `PAYLOAD_TOO_LARGE` / `UNSUPPORTED_MEDIA_TYPE` | §2 |
| 409 | `ORDER_EXPIRED` | `details.reason`: `expired_14d`, `read_only_started`, `superseded_by_renewal` |

**Pemetaan klien (FE-10)**: UI memilih teks berdasarkan `code` (bukan `message`); **hanya `UNAUTHENTICATED` yang mengakhiri sesi** di klien; `403 TENANT_READ_ONLY` memicu polling status lisensi; `412` memuat ulang sumber daya; `429` menampilkan `Retry-After`; kode tak dikenal ⇒ pesan umum + "Kode referensi".

## 5. Portal/Console API (`https://portal.<domain>/api/v1`)

### 5.1 Publik (tanpa sesi)
| # | Endpoint | Request | Response | Galat |
|---|---|---|---|---|
| P-01 | `GET /public/config` (tersedia juga di host Operator) | — | `{ "operatorContact": { "name","email","phone","hours" }, "auditActions":[{ "code","label" }] }` (ADR-0015) | — |
| P-02 | `GET /public/catalog` | — | `{ "systems":[{ "code","name","description","category","pricePerYearAmount" }], "slotPricePerYearAmount", "slotsPerSeat":7, "seatsMin":1, "seatsMax":100 }`. Sistem tanpa harga diatur tidak tampil | — |
| P-03 | `POST /public/antibot/challenge` | — | `{ "challengeId","algorithm":"SHA-256","salt","maxNumber","expiresAt","signature" }` (ADR-0011) | 429 |
| P-04 | `POST /public/orders/quote` | `{ "systems":["dms"], "seats":2 }` | `{ "items":[{ "code","name","quantity":2,"unitAmount","lineAmount" }], "slots":14, "totalAmount" }` | 400 |
| P-05 ✱ | `POST /public/orders` | `{ "systems":["dms","erp"], "seats":2, "company":{ "name","address","npwp?" }, "buyer":{ "name","email","phone" }, "antiBot":{ "challengeId","solution" }, "website":"" }` (waktu terbit tantangan ada **di dalam** tantangan bertanda tangan HMAC, bukan field klien — FE-2; teks bebas penyerang tidak dimasukkan ke subjek/badan email, hanya ke templat ter-escape — SEC-15) | `201` `{ "number":"EBP-20271201-0007","status":"pending_payment","totalAmount","paymentDeadline":"2027-12-15T16:59:59Z" }` — **identik** bagi email/perusahaan baru maupun lama; email ringkasan dikirim async (FR-002, FR-015) | 400 `VALIDATION_FAILED`/`ANTIBOT_FAILED`, 429 (5/jam/IP; 3/hari/email) |
| P-06 | `POST /public/invitations/verify` | `{ "token" }` | `200` `{ "email","code":"K7Q2-9MXA","flow":"new_account"\|"existing_account","tenantName","assignments":[{ "systemName","roleName" }] }` (`code` adalah **tanda tampilan anti-phishing**, bukan rahasia; keamanan bertumpu pada token — SEC-16; tampilan awal memakai `email`+`code`; `tenantName`/`assignments` baru ditampilkan di langkah 2, FR-048) | 404 `LINK_INVALID`, 429 |
| P-07 | `POST /public/invitations/accept` | akun baru: `{ "token","code","email","name","password" }`; akun lama: `{ "token","code","email","password" }` | `200` + sesi `full` (cookie) `{ "tenantId","nextStep":"home"\|"enroll_mfa" }`; akun lama ber-MFA: `202` `{ "challenge":{ "id","type":"mfa","expiresAt" } }` lalu `A-02`. `code` dan `email` dibandingkan server dengan token; selisih → `LINK_INVALID` | 400 (`breached_password`, panjang), 404 `LINK_INVALID`, 401 `AUTH_FAILED` (akun lama), 409 `CONFLICT` (sesi akun lain aktif: `details.reason="other_session"`), 429 |
| P-08 | `POST /public/activations/verify` | `{ "token" }` | `{ "email","kind":"buyer"\|"reactivation","flow":"new_account"\|"existing_account","tenantName?" }` | 404 `LINK_INVALID`, 429 |
| P-09 | `POST /public/activations/accept` | akun baru: `{ "token","password" }`; akun lama: `{ "token","password" }` (login) | seperti P-07 (`200` sesi / `202` tantangan MFA); pembeli baru → `nextStep:"enroll_mfa"` (FR-026) | seperti P-07 |
| P-10 | `POST /public/activations/resend` | `{ "email" }` | `202` `{ "message":"Jika email tersebut menunggu aktivasi…" }` (selalu sama; token lama dibatalkan bila ada) | 429 |
| P-11 | `POST /public/password-resets` | `{ "email" }` | `202` seragam; email reset (60 mnt) bila akun ada; permintaan baru membatalkan tautan lama (FR-024) | 429 |
| P-12 | `POST /public/password-resets/verify` | `{ "token" }` | `204` bila valid | 404 `LINK_INVALID` |
| P-13 | `POST /public/password-resets/redeem` | `{ "token","newPassword" }` | `204`; semua sesi akun dihapus + `account.sessions_revoked` (semua sistem) + email pemberitahuan | 404 `LINK_INVALID`, 400 (`breached_password`) |
| P-14 | `POST /public/email-confirmations` | `{ "token" }` | `204`; email berubah; email lama diberi tahu; event `account.profile_updated` | 404 `LINK_INVALID`, 409 (email kini dipakai akun lain → pesan seragam `LINK_INVALID`) |
| P-15 | `GET /systems/{code}/entry` | — | `{ "code","name","loginUrl" }` — `loginUrl` terdaftar (FR-022: tanpa open redirect; SPA hanya mengalihkan ke nilai ini) | 404 (kode tak terdaftar/nonaktif) |
| P-16 | `POST /public/account-recoveries/cancel` | `{ "token" }` (tautan "Bukan saya / batalkan" dari email pemberitahuan pemulihan; OD-8) | `204`; pemulihan akun dibatalkan, akun tetap `disabled`, Operator dan pemilik diberi tahu | 404 `LINK_INVALID`, 429 |

> Header hanya: P-05 mewajibkan `Idempotency-Key`. Endpoint P-06..P-10, P-12..P-14 dibatasi laju (ADR-0017). Tidak ada endpoint publik yang menerima `tenantId` dari klien.

### 5.2 Autentikasi dan sesi akun
| # | Endpoint | Auth | Request | Response | Galat |
|---|---|---|---|---|---|
| A-01 | `POST /auth/login` | P | `{ "email","password" }` | `200` sesi `full` `{ "state":"normal"\|"no_membership","nextStep":"select_tenant"\|"home"\|"none" }`; `202` `{ "challenge":{ "id","type":"mfa"\|"mfa_enroll","expiresAt" } }` (sesi level `mfa_pending`/`must_enroll_mfa`); sesi pasca-pemulihan `{ "state":"must_change_password" }` | 401 `AUTH_FAILED` (seragam), 429 |
| A-02 | `POST /auth/mfa/verify` | A* (`mfa_pending`) | `{ "challengeId","code" }` atau `{ "challengeId","recoveryCode" }` | `200` sesi dinaikkan ke `full` (ID sesi baru) `{ "nextStep","recoveryCodesRemaining" }` | 401 `AUTH_FAILED`, 429 (maks 5 percobaan/tantangan; tantangan 300 dtk) |
| A-03 | `POST /auth/mfa/enroll/start` | A* (`must_enroll_mfa`) | — | `{ "secret","otpauthUri","periodSec":30,"digits":6 }` | 403 |
| A-04 | `POST /auth/mfa/enroll/confirm` | A* (`must_enroll_mfa`) | `{ "code" }` | `{ "recoveryCodes":["XXXX-XXXX-XXXX-XXXX", … 10 item] }` (hanya sekali); sesi → `full` | 401 `AUTH_FAILED` |
| A-05 | `POST /auth/logout` | A* | — | `204`; mengakhiri sesi portal saja (sesi sistem tidak terpengaruh, FR-028) | — |
| A-06 | `GET /session` | P | — | `{ "serverNow","state":"anonymous"\|"mfa_pending"\|"must_change_password"\|"must_enroll_mfa"\|"no_membership"\|"normal","account":{ "name","email","mfaEnabled","mfaRequired" }\|null,"idleExpiresAt","absoluteExpiresAt","idleTimeoutSec":1800,"idleWarnSec":120,"mfaChallengeTtlSec":300,"tenants":[{ "id","name","shortId","city","isSuperAdmin","licenseStatus":"active"\|"read_only" }] }` + cookie `__Host-XSRF-TOKEN`; tidak pernah 401 (anonim → `state:"anonymous"`) | — |
| A-07 | `POST /session/activity` | A | — | `{ "serverNow","idleExpiresAt" }`; klien paling sering 1×/60 dtk (aktivitas pengguna di tab terlihat; "Tetap masuk"); **hanya** request non-GET dan endpoint ini yang memperpanjang idle (ADR-0006) | 401 |
| A-08 | `GET /sessions` | A | — | `{ "data":[{ "id","createdAt","lastActivityAt","ip","userAgent","current":true }] }` | — |
| A-09 | `DELETE /sessions/{sessionId}` | A | — | `204` (sesi sendiri lain atau saat ini) | 404 |
| A-10 | `DELETE /sessions` | A | `?scope=others` | `204` mengakhiri semua sesi portal lain milik akun | — |

#### 5.2.1 Transaksi login sistem (dipakai halaman S15; ADR-0005)
Seluruh endpoint di bawah memerlukan `tx` di path + cookie `__Host-ebp_slt` yang cocok; tidak memakai/membuat sesi akun. Status transaksi: `awaiting_credentials` → `awaiting_mfa` / `awaiting_mfa_enroll` → `awaiting_tenant` → `completed`; berlaku 10 menit.

| # | Endpoint | Request | Response | Galat |
|---|---|---|---|---|
| L-01 | `GET /system-login/{tx}` | — | `{ "system":{ "code","name","color","icon" },"step":"credentials"\|"mfa"\|"mfa_enroll"\|"tenant","expiresAt" }` | 404 (tx tak ada/kedaluwarsa/cookie tak cocok) |
| L-02 | `POST /system-login/{tx}/credentials` | `{ "email","password" }` | `{ "step":"mfa"\|"mfa_enroll"\|"tenant"\|"done"\|"denied","challenge?":{ "id","expiresAt" },"redirectTo?":"<redirect_uri>?code=…&state=…","denied?":{ "reason":"no_access"\|"needs_review","returnTo":"<redirect_uri>?error=access_denied&state=…" } }`. Urutan: MFA **sebelum** daftar tenant/penolakan akses | 401 `AUTH_FAILED`, 429 |
| L-03 | `POST /system-login/{tx}/mfa` | `{ "challengeId","code" }` atau `{ "challengeId","recoveryCode" }` | seperti L-02 (satu langkah `denied` dengan `reason`) ditambah `recoveryCodesRemaining` bila `recoveryCode` dipakai | 401, 429 |
| L-04 | `POST /system-login/{tx}/mfa-enroll/start` | — | seperti A-03 | 403 |
| L-05 | `POST /system-login/{tx}/mfa-enroll/confirm` | `{ "code" }` | seperti A-04 (kode pemulihan); transaksi **kembali ke `awaiting_credentials`** — kata sandi dan MFA diketik ulang (UI-UX §3.0.2) | 401 |
| L-06 | `GET /system-login/{tx}/tenants` | — | `{ "tenants":[{ "id","name","shortId","city","roleName","licenseStatus" }] }` hanya tenant dengan keanggotaan aktif, lisensi aktif/hanya baca, dan penugasan aktif bukan `needs_review` di sistem ini; hanya setelah kredensial+MFA valid | 403 `SESSION_LIMITED` (belum lolos MFA) |
| L-07 | `POST /system-login/{tx}/tenant` | `{ "tenantId" }` | `{ "step":"done","redirectTo":"<redirect_uri>?code=<kode>&state=<state>" }`; SPA melakukan `location.assign(redirectTo)` | 404 (tenant tak relevan, seragam) |

### 5.3 Akun
| # | Endpoint | Auth / RO | Request | Response | Galat |
|---|---|---|---|---|---|
| B-01 | `GET /account` | A | — | `{ "name","email","mfaEnabled","mfaRequired","hasPendingEmailChange":false,"createdAt","rowVersion" }` | — |
| B-02 | `PATCH /account` | A (`If-Match`) | `{ "name" }` (2–100) | akun; event `account.profile_updated` | 400, 412, 428 |
| B-03 | `PUT /account/password` | A atau sesi `must_change_password` | `{ "currentPassword","newPassword" }` (pada `must_change_password`, `currentPassword` tidak diperlukan) | `204`; sesi lain dihapus (epoch++), sesi saat ini diganti ID baru; `account.sessions_revoked` ke semua sistem; email pemberitahuan | 400 (`breached_password`, `too_short`), 401 `AUTH_FAILED`, 429 |
| B-04 | `POST /account/email-change` | A | `{ "newEmail","currentPassword","mfaCode?" }` | `202` `{ "message":"Bila email dapat dipakai, kami telah mengirim tautan konfirmasi" }` **selalu sama**; email konfirmasi ke alamat baru hanya bila belum dipakai; email lama diberi tahu (FR-025/048). Super Admin tidak punya jalur ubah email akun lain | 401 `AUTH_FAILED`, 429 |
| B-05 | `GET /account/activity` | A | `?page&pageSize` | `{ "data":[{ "occurredAt","action","ip","userAgent","outcome":"success"\|"failed" }], "meta" }` (log akun, FR-044; termasuk login gagal) | — |
| B-06 | `GET /account/mfa` | A | — | `{ "enabled","required","recoveryCodesRemaining":8,"enrolledAt" }` | — |
| B-07 | `POST /account/mfa/rotate` | A | `{ "password","code" }` (atau `recoveryCode`) | `200` `{ "secret","otpauthUri" }` (rahasia tertunda); konfirmasi lewat `A-04`; setelah selesai `session_epoch++` | 401, 429 |
| B-08 | `POST /account/mfa/recovery-codes` | A | `{ "password","code" }` | `{ "recoveryCodes":[…10] }` (kode lama hangus) | 401 |
| B-09 | `GET /tenants` | A | — | `{ "data":[{ "id","name","shortId","city","isSuperAdmin","licenseStatus" }] }` (pemilih tenant S14, FR-047) | — |

### 5.4 Tenant (`/tenants/{tenantId}/…`; semua `M` kecuali disebut; konteks eksplisit, FR-028)
| # | Endpoint | Auth | RO | Request | Response | Galat |
|---|---|---|---|---|---|---|
| C-01 | `POST /tenants/{tid}/enter` | M | ✓ | — | `204`; mencatat audit "pergantian tenant" (FR-042); dipanggil saat klien memasuki/berpindah tenant | 404 |
| C-02 | `GET /tenants/{tid}` | M | ✓ | — | `{ "id","name","shortId","city","isSuperAdmin","noSuperAdmin":false }` | 404 |
| C-03 | `GET /tenants/{tid}/systems` | M | ✓ | — | `{ "data":[{ "code","name","category","description","color","orbit":{ "radius","speed","size","initialAngle" },"status":"ready"\|"read_only"\|"needs_review"\|"sync_pending","roleName" }] }` = berlisensi ∩ ditugaskan; Super Admin = semua berlisensi (FR-021); `sync_pending` hanya untuk S. Sistem tak berlisensi/tak ditugaskan **tidak muncul** | 404 |
| C-04 | `GET /tenants/{tid}/systems/{code}/roles` | S | ✓ | — | `{ "systemCode","roles":[{ "code","name" }],"fetchedAt","stale":false }` (proksi katalog role dari cache EBP; ADR-0007) | 404 |
| C-05 | `GET /tenants/{tid}/license/status` | M | ✓ | — | `{ "serverNow","status":"active"\|"read_only","expiresOn":"2027-12-31","readOnlyFrom":"2027-12-31T17:00:00Z","daysLeft":30,"warning":true,"hasPendingRenewal":false,"noSuperAdmin":false }` (polling 60 dtk, UI-UX §3.0.4; `daysLeft` = tanggal habis − hari ini WIB; `null` bila hanya baca; `warning` = `daysLeft ≤ 30`) | 404 |
| C-06 | `GET /tenants/{tid}/license` | S | ✓ | — | `{ "status","expiresOn","readOnlyFrom","systems":[{ "code","name","addedOn" }],"slots":{ "total":7,"used":5,"available":2,"activeMembers":4,"pendingInvitations":1,"pendingReactivations":0 },"periodStartsOn" }` (FR-011) | 404 |
| C-07 | `GET /tenants/{tid}/orders` | S | ✓ | `?page&pageSize&status` | `{ "data":[Order], "meta" }` | — |
| C-08 | `GET /tenants/{tid}/orders/{orderId}` | S | ✓ | — | `Order` + `ETag` | 404 |
| C-09 | `POST /tenants/{tid}/orders/quote` | S | ✓ hanya `renewal` | `{ "type":"extra_slots"\|"add_system"\|"renewal", "slots?":2, "systemCode?":"erp" }` | `{ "type","quantity","pricePerYearAmount","remainingDays","totalDays","totalAmount","lockedOn":"2027-09-23","startsOn?","endsOn?" }` (rumus ADR-0014; kunci harga hanya di `C-10`) | 422 `SYSTEM_NOT_LICENSED`/ sudah berlisensi, 400 |
| C-10 ✱ | `POST /tenants/{tid}/orders` | S | ✓ hanya `renewal` | sama dengan C-09 | `201` `Order` status `pending_payment`; email instruksi ke pembeli/Super Admin; harga dikunci pada hari pengajuan (FR-008) | 403 `TENANT_READ_ONLY` (slot/sistem), 409 `RENEWAL_ALREADY_PENDING`, 422 |
| C-11 | `POST /tenants/{tid}/orders/{orderId}/cancel` | S (`If-Match`) | ✓ | — | `Order` status `cancelled` (hanya pesanan slot/sistem/perpanjangan tertunda, FR-016) | 409 `ORDER_NOT_PENDING` |
| C-12 | `GET /tenants/{tid}/members` | S | ✓ | `?page&pageSize&q&status=active\|removed&sort=name` | `{ "data":[MemberSummary], "meta" }` | — |
| C-13 | `GET /tenants/{tid}/members/{memberId}` | S | ✓ | — | `Member` + `ETag` | 404 |
| C-14 | `DELETE /tenants/{tid}/members/{memberId}` | S (`If-Match`) | ✗ | — | `204`; keanggotaan `removed`, semua penugasan nonaktif, slot kembali; event `membership.deactivated` (FR-039) | 409 `LAST_SUPER_ADMIN`, 412, 428 |
| C-15 ✱ | `POST /tenants/{tid}/members/{memberId}/reactivation` | S (`If-Match`) | ✗ | `{ "assignments":[{ "systemCode","roleCode" }] }` (≥ 0; dibuat saat diterima, FR-018) | `201` `Invitation` `kind:"reactivation"` (memakai 1 slot, 72 jam) | 409 `SLOT_LIMIT_REACHED`, `REACTIVATION_PENDING`, 422 |
| C-16 ✱ | `POST /tenants/{tid}/members/{memberId}/assignments` | S (`If-Match`) | ✗ | `{ "systemCode","roleCode" }` | `201` `Member` (tanpa slot baru, FR-036) | 422 `ROLE_NOT_IN_CATALOG`/`SYSTEM_NOT_LICENSED`, 409 (sudah ada) |
| C-17 | `PATCH /tenants/{tid}/members/{memberId}/assignments/{systemCode}` | S (`If-Match`) | ✗ | `{ "roleCode" }` | `Member`; berlaku di sistem ≤ 60 dtk (FR-037) | 422, 409 (penugasan otomatis Super Admin tak dapat diubah: `CONFLICT` `details.reason="auto_assignment"`) |
| C-18 | `DELETE /tenants/{tid}/members/{memberId}/assignments/{systemCode}` | S (`If-Match`) | ✗ | — | `Member` (slot tetap terpakai; penugasan terakhir boleh dicabut, FR-038) | 409 (penugasan otomatis) |
| C-19 | `POST /tenants/{tid}/members/{memberId}/super-admin` | S (`If-Match`) | ✗ | `{ "reauth":{ "password","mfaCode" } }` | `Member`; Super Admin lain diberi tahu; penugasan otomatis dibuat; sesi anggota diakhiri bila perlu (FR-019/040) | 401 `AUTH_FAILED`, 409 |
| C-20 | `POST /tenants/{tid}/members/{memberId}/super-admin/revoke` | S (`If-Match`) | ✗ | `{ "reauth":{ "password","mfaCode" },"assignments":[{ "systemCode","roleCode" }] }` (boleh `[]`, PRD v1.2) | `Member`; penugasan otomatis dicabut seluruhnya, penugasan baru dibuat | 409 `LAST_SUPER_ADMIN`, 401 |
| C-21 | `GET /tenants/{tid}/invitations` | S | ✓ | `?page&pageSize&status=pending\|expired\|cancelled\|accepted&kind` | `{ "data":[Invitation], "meta" }` | — |
| C-22 ✱ | `POST /tenants/{tid}/invitations` | S | ✗ | `{ "email","assignments":[{ "systemCode","roleCode" }] }` (≥ 1) | `201` `Invitation` (memakai 1 slot; email dengan tautan + kode berlaku 72 jam). Respons tidak mengungkap apakah email punya akun di tenant lain (FR-061) | 409 `SLOT_LIMIT_REACHED`/`MEMBER_ALREADY_ACTIVE`/`MEMBER_REMOVED`/`INVITATION_PENDING`/`REACTIVATION_PENDING`, 422 |
| C-23 | `POST /tenants/{tid}/invitations/{invitationId}/resend` | S | ✗ | — | `Invitation` (token+kode baru, lama batal, slot tetap 1, 72 jam dihitung ulang, FR-018); berlaku juga `kind:"activation"` dan `"reactivation"` | 409 `CONFLICT` (bukan pending) |
| C-24 | `DELETE /tenants/{tid}/invitations/{invitationId}` | S | ✓ | — | `204`; slot kembali seketika (FR-034) | 409 (sudah diterima/kedaluwarsa) |
| C-25 | `GET /tenants/{tid}/sync-status` | S | ✓ | — | `{ "systems":[{ "code","name","status":"synced"\|"pending"\|"failed","lastSuccessAt","queueDepth":3,"failingSince":"…"\|null,"nextAttemptAt":"…"\|null }],"needsReview":[{ "memberId","memberName","systemCode","roleCode" }] }` | — |
| C-26 | `GET /tenants/{tid}/audit` | S | ✓ | `?page&pageSize&q&action&from&to&memberId` | `{ "data":[AuditEntry], "meta" }` — hanya `tenant_audit_entries` tenant ini | — |

✱ = `Idempotency-Key` wajib.

#### Skema bersama
```json
// Order
{ "id":"…","number":"EBP-20271201-0007","type":"new_license|extra_slots|add_system|renewal",
  "status":"pending_payment|confirmed|rejected|expired|cancelled",
  "items":[{ "code","name","quantity","unitAmount","lineAmount" }],"totalAmount":27398,
  "lockedPrices":true,"createdAt":"…","expiresAt":"…|null","confirmedAt":"…|null",
  "periodStartsOn":"…|null","periodEndsOn":"…|null","rowVersion":1 }

// MemberSummary
{ "id":"…","name":"Budi S.","email":"budi@cdo.co.id","status":"active|removed","isSuperAdmin":false,
  "systemCodes":["dms"],"hasNeedsReview":false,"joinedAt":"…","removedAt":null,"rowVersion":7 }

// Member (ETag)
{ …MemberSummary,
  "assignments":[{ "systemCode":"dms","systemName":"…","roleCode":"admin","roleName":"Admin",
    "source":"manual|auto_super_admin|invitation|reactivation","auto":false,"needsReview":false,
    "sync":{ "status":"synced|pending|failed","nextAttemptAt":null } }],
  "rowVersion":7 }

// Invitation
{ "id":"…","kind":"invitation|reactivation|activation","email":"…","status":"pending|accepted|expired|cancelled",
  "sentAt":"…","expiresAt":"…","assignments":[{ "systemCode","roleCode" }],"rowVersion":2 }

// AuditEntry
{ "id":"…","occurredAt":"…","actor":{ "kind":"member|operator|system","name":"…" },"action":"member.invited",
  "object":{ "type":"invitation","id":"…","label":"budi@cdo.co.id" },
  "oldValue":null,"newValue":{ },"ip":"…","userAgent":"…" }
```
`AuditEntry` tidak pernah memuat password, token, rahasia TOTP; NPWP/no. HP disamarkan (NFR-008).
**Katalog `action` (FE-12)** — nilai tetap untuk filter dan label UI (`GET /public/config` → `auditActions[]` mengembalikan daftar `{code,label}` yang sama): `tenant.activated`, `license.renewed`, `license.slots_added`, `license.system_added`, `order.created`, `order.cancelled`, `invitation.sent|resent|cancelled|expired|accepted`, `member.removed|reactivation_sent|reactivated`, `assignment.created|role_changed|revoked`, `super_admin.promoted|revoked`, `login.succeeded|failed`, `password.changed|reset`, `mfa.enrolled|reset`, `email.change_requested|changed`, `tenant.switched`, `integration.call`, `role_catalog.changed`, `account.disabled_by_operator|recovered`. `accountId` tidak pernah muncul pada antarmuka tenant (ADR-0004).

## 6. Operator API (`https://ops.<domain>/api/v1`)
Semua rute di bawah prefiks `/operator` dan memerlukan `O` kecuali auth. Operator **tidak** punya endpoint untuk pengguna, penugasan, atau audit tenant (§5.1 PRD; ditegakkan juga di DB, ADR-0003).

| # | Endpoint | Auth | Request | Response | Galat |
|---|---|---|---|---|---|
| O-01 | `POST /operator/auth/login` | P | `{ "email","password" }` | seperti A-01 (selalu `202` tantangan MFA atau `mfa_enroll`; Operator wajib MFA) | 401 `AUTH_FAILED`, 429 |
| O-02 | `POST /operator/auth/mfa/verify` | staf `mfa_pending` | seperti A-02 | sesi `full` | 401, 429 |
| O-03 | `POST /operator/auth/mfa/enroll/start` | staf `must_enroll_mfa` | — | seperti A-03 | — |
| O-04 | `POST /operator/auth/mfa/enroll/confirm` | staf `must_enroll_mfa` | `{ "code" }` | seperti A-04 | 401 |
| O-05 | `POST /operator/auth/logout` | O* | — | `204` | — |
| O-06 | `GET /operator/session` | P | — | `{ "serverNow","state","staff":{ "name","email","role":"operator" }\|null,"idleExpiresAt","absoluteExpiresAt","idleTimeoutSec","idleWarnSec" }` | — |
| O-07 | `POST /operator/session/activity` | O | — | seperti A-07 | — |
| O-08 | `GET /operator/account` | O | — | `{ "name","email","mfaEnabled","recoveryCodesRemaining","rowVersion" }` | — |
| O-09 | `PATCH /operator/account` | O (`If-Match`) | `{ "name" }` | akun | 400, 412 |
| O-10 | `PUT /operator/account/password` | O | `{ "currentPassword","newPassword" }` | `204`; sesi staf lain dihapus | 400, 401 |
| O-11 | `POST /operator/account/mfa/rotate` | O | `{ "password","code" }` | seperti B-07 | 401 |
| O-12 | `POST /operator/account/mfa/recovery-codes` | O | `{ "password","code" }` | seperti B-08 | 401 |
| O-13 | `GET /operator/orders` | O | `?page&pageSize&q&status&type&sort=-createdAt` | `{ "data":[{ "id","number","type","status","companyName","buyerName","totalAmount","createdAt","expiresAt" }], "meta" }` | — |
| O-14 | `GET /operator/orders/{orderId}` | O | — | `{ …Order,"company":{ "name","address","npwpMasked" },"buyer":{ "name","email","phoneMasked" },"tenantName?","paymentReference?","note?","rowVersion" }` + `ETag` | 404 |
| O-15 | `POST /operator/orders/{orderId}/confirm` | O (`If-Match`) | `{ "paymentReference":"TRF-001","note?" }` | `200` `Order` status `confirmed` + `{ "period":{ "startsOn","endsOn" },"tenantId?" }`; satu transaksi atomik: tenant, lisensi, slot, Super Admin, token aktivasi 72 jam, outbox, audit (FR-004, ADR-0016) | 409 `ORDER_NOT_PENDING`/`PAYMENT_REFERENCE_USED`/`ORDER_EXPIRED`, 412, 428 |
| O-16 | `POST /operator/orders/{orderId}/reject` | O (`If-Match`) | `{ "note" }` (wajib 3–500) | `Order` status `rejected`; email penolakan ke pembeli | 409 `ORDER_NOT_PENDING` |
| O-17 | `GET /operator/prices` | O | — | `{ "data":[{ "itemCode":"system:dms"\|"slot","name","pricePerYearAmount","updatedAt","updatedBy","configured":true }] }` | — |
| O-18 | `PUT /operator/prices/{itemCode}` | O | `{ "pricePerYearAmount":100000 }` (bulat ≥ 0) | harga baru berlaku untuk pesanan **berikutnya**; pesanan yang sudah diajukan tidak berubah (FR-013); riwayat di audit Operator | 400, 404 |
| O-19 | `GET /operator/tenants` | O | `?page&pageSize&q&status` | `{ "data":[{ "tenantId","name","shortId","city","status","expiresOn","readOnlyFrom","systems":["dms"],"slotsTotal" }], "meta" }` (hanya data lisensi, S06) | — |
| O-20 | `GET /operator/tenants/{tenantId}/license` | O | — | `{ …license ringkas,"orders":[Order ringkas] }` tanpa data pengguna | 404 |
| O-21 | `POST /operator/accounts/lookup` | O | `{ "email" }` (persis; tanpa daftar/pencarian bebas) | `200` `{ "results":[{ "lookupRef","maskedName","maskedEmail","status":"active"\|"disabled"\|"recovery_cooling"\|"recovery_pending","requiresSecondApproval":false,"rowVersion" }] }` (`requiresSecondApproval` = akun adalah Super Admin di ≥ 1 tenant — satu-satunya sinyal tenant yang terlihat Operator); `results: []` bila tak ditemukan atau tak dapat diproses (netral, "Akun tidak ditemukan atau tidak dapat diproses."); `lookupRef` buram, berlaku 10 menit, terikat sesi Operator; akun staf tidak pernah muncul | 429 (30 lookup/jam per Operator; **setiap lookup diaudit** — SEC-17) |
| O-22 | `POST /operator/accounts/{lookupRef}/deactivate` | O (`If-Match` = `rowVersion`) | `{ "reason","reauth":{ "password","mfaCode" } }` (alasan wajib 5–500; UI S07 meminta autentikasi ulang) | `204`; seluruh akun semua tenant nonaktif, sesi dihapus, push `account.sessions_revoked`, audit Operator **dan** audit tenant terkait; berlaku saat hanya baca (FR-010/045) | 400 (alasan kosong), 401, 404, 412 ("Status akun berubah. Memuat ulang…") |
| O-23 | `POST /operator/accounts/{lookupRef}/recover` | O (`If-Match`) | `{ "identityVerified":true,"verificationNote","recoverAccount":true\|false,"recoverMfa":true\|false }` (≥ 1 pilihan; `recoverAccount` hanya bila status `disabled`; keduanya boleh bersamaan, UI-UX S07 Tab B) | `202` `{ "recoveryId","status":"recovery_cooling","coolingEndsAt","awaitingSecondApproval":false }`. **Desain pemulihan diperkeras (SEC-2; keputusan pemilik OD-8 disetujui; mengubah FR-045 → butuh change entry PRD, lihat ARCHITECTURE §13 T-S5-11)**: (1) password lama **langsung tidak berlaku** dan sesi dihapus; (2) tautan pengaturan password **hanya dikirim ke kotak surat terdaftar** (tidak pernah ke alamat yang diketik Operator) **setelah masa tunggu ≥ 24 jam**; (3) saat dimulai, email pemberitahuan ke alamat terdaftar **dan** ke semua Super Admin tenant akun itu, masing-masing dengan tautan **batalkan** (P-16); (4) untuk akun yang menjadi Super Admin (`requiresSecondApproval`), masa tunggu baru berjalan setelah **Operator kedua** yang berbeda menyetujui (O-24); (5) bila `recoverMfa`, TOTP + kode pemulihan dihapus saat tautan dipakai; login berikutnya sesi terbatas ganti password lalu daftar ulang MFA (PRD v1.3: "link dikirim setelah masa tunggu berakhir"). **Pemulihan MFA saja (`recoverMfa` tanpa `recoverAccount`) pada akun yang masih `active` memakai pengamanan yang sama persis**: masa tunggu ≥ 24 jam, pemberitahuan + tautan batalkan ke pemilik dan semua Super Admin, Operator kedua untuk akun Super Admin, tautan hanya dikirim setelah masa tunggu berakhir. Sebelum persetujuan/tunggu selesai akun tetap tidak dapat login | 400 (`identityVerified` tidak true / catatan kosong), 404, 412 |
| O-24 | `POST /operator/accounts/recoveries/{recoveryId}/approve` | O **berbeda** dari pemrakarsa (`If-Match`) | `{ "note","reauth":{ "password","mfaCode" } }` | `200` `{ "recoveryId","status":"recovery_cooling","coolingEndsAt" }`; masa tunggu 24 jam dimulai; audit Operator (kedua Operator) + audit tenant terkait | 403 (Operator sama), 404, 409 (sudah disetujui/dibatalkan), 412 |
| O-25 | `GET /operator/audit` | O | `?page&pageSize&q&action&from&to` | `{ "data":[AuditEntry], "meta" }` — hanya `operator_audit_entries` | — |

**Efek konfirmasi pesanan per jenis (O-15, BE-11)** — satu transaksi atomik (ADR-0016), konfirmasi tunggal per pesanan:

| Jenis | Efek |
|---|---|
| `new_license` | Buat tenant (`source_order_id` unik), `license_periods` (mulai hari konfirmasi WIB), slot 7 × seat, `license_systems`, akun pembeli (tanpa password bila baru) + keanggotaan Super Admin + penugasan otomatis, token aktivasi 72 j, outbox `license.updated` + penugasan |
| `extra_slots` | `slots_total += n` pada periode berjalan; tidak ada event ke sistem (slot tidak ada di kontrak); audit tenant; periode yang berlaku ditentukan T-S5-03 |
| `add_system` | Tambah `license_systems`; penugasan otomatis untuk semua Super Admin; outbox `license.updated` + `assignment.upserted` |
| `renewal` | Periode baru (§7.0, ADR-0014); pesanan slot/sistem tertunda lain → `expired` (`superseded_by_renewal`) **dalam transaksi yang sama**; outbox `license.updated` |

Catatan: pemulihan akun **Operator** dan akun Admin teknis dilakukan Admin teknis via CLI (ADR-0008), bukan lewat API.

## 7. Kontrak integrasi EBP ↔ sistem — v1 (KANDIDAT BEKU Gate S5)

### 7.1 Gambaran, host, versi
| Arah | Endpoint | Pemilik | Autentikasi |
|---|---|---|---|
| Browser → EBP | `GET https://portal.<domain>/system-login/authorize` | EBP | — (parameter tervalidasi) |
| Sistem → EBP | `POST /integration/v1/system-login/token` | EBP | Kunci mesin |
| Sistem → EBP | `POST /integration/v1/sessions/check` | EBP | Kunci mesin |
| Sistem → EBP | `GET /integration/v1/license-status` | EBP | Kunci mesin |
| Sistem → EBP | `POST /integration/v1/role-catalog/changed` | EBP | Kunci mesin |
| Sistem → EBP | `GET /integration/v1/ping` | EBP | Kunci mesin |
| Sistem → EBP | `GET https://int.<domain>/.well-known/ebp-jwks.json` | EBP | publik |
| EBP → Sistem | `POST {eventsUrl}` | **Sistem** | Tanda tangan Ed25519 EBP |
| EBP → Sistem | `GET {catalogUrl}` | **Sistem** | Tanda tangan Ed25519 EBP |

- **Versi**: major di path (`/integration/v1`) dan header `EBP-Contract-Version: 1` pada semua pesan kedua arah; `specVersion: "1.0"` di badan event/katalog. Dalam satu major: **hanya perubahan aditif**; penerima **wajib mengabaikan** field/tipe event/nilai enum tak dikenal. Penghentian: `Deprecation`/`Sunset`, dukungan major lama ≥ 6 bulan.
- Transport: HTTPS TLS ≥ 1.2; badan ≤ 64 KB; `Content-Type: application/json`.
- Waktu: instan UTC ISO 8601; tanggal bisnis WIB `YYYY-MM-DD`.

### 7.2 Autentikasi
**Sistem → EBP**: `Authorization: Bearer ebpk_<keyId>_<secret>` (ADR-0008). `systemCode` ditentukan dari kunci; tidak pernah dari badan. Galat: `401 CLIENT_AUTH_FAILED` (seragam), `403 SYSTEM_DISABLED`, `429 RATE_LIMITED` (600/menit/kunci).

**EBP → sistem** (v0.2: format kawat dikunci; menutup SEC-5, SEC-11, BE-2): setiap permintaan membawa

| Header | Nilai |
|---|---|
| `EBP-Timestamp` | detik Unix desimal ASCII, tanpa nol di depan |
| `EBP-Audience` | `systemCode` tujuan (mis. `dms`) |
| `EBP-Key-Id` | `kid` kunci penandatangan (ada di JWKS) |
| `EBP-Signature` | base64url **tanpa padding** dari tanda tangan Ed25519 (64 byte → 86 karakter) atas `signingString` |
| `EBP-Jwks-Version` | bilangan bulat `jwksVersion` terkini (lihat JWKS) |
| `EBP-Event-Id`, `Idempotency-Key` | UUID event (hanya `eventsUrl`) |
| `EBP-Contract-Version` | `1` |

**Kanonikalisasi `signingString`** — delapan baris dipisah satu LF (`\n`, 0x0A), **tanpa LF di akhir**, UTF-8:
```
EBP-SIG-V1
<timestamp>
<audience>
<METHOD>
<host>
<path>
<bodySha256Hex>
<keyId>
```
| Bagian | Aturan |
|---|---|
| `METHOD` | huruf besar ASCII (`POST`, `GET`) |
| `host` | host dari URL terdaftar, **huruf kecil**; sertakan `:port` hanya bila bukan 443; tanpa skema |
| `path` | persis path URL terdaftar (`eventsUrl`/`catalogUrl`); registrasi hanya menerima `^/[A-Za-z0-9._~/-]*$` (tanpa percent-encoding, tanpa `..`, tanpa `//`); **tanpa normalisasi** (huruf besar/kecil dan garis miring akhir bermakna) |
| query | **Dilarang** pada endpoint milik sistem di v1: EBP tidak pernah mengirim query; penerima **wajib menolak** permintaan ber-query (`400 VALIDATION_FAILED`). Dengan demikian urutan/encoding query tidak ambigu |
| `bodySha256Hex` | SHA-256 atas **byte badan persis seperti dikirim** (tanpa re-serialisasi JSON), heksadesimal **huruf kecil** 64 karakter; badan kosong = `e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855` |
| `timestamp`, `audience`, `keyId` | sama dengan nilai header |
| Transport | `Content-Length` eksplisit; tanpa `Transfer-Encoding: chunked`/kompresi; JSON UTF-8 tanpa BOM; tanpa pengalihan (redirect tidak diikuti, SEC-13) |

**`Content-Type` (B-V1)**: EBP **selalu** mengirim `Content-Type: application/json; charset=utf-8` pada `POST {eventsUrl}`. Penerima **wajib memeriksa** media type = `application/json` (parameter `charset` boleh; selain itu `415 UNSUPPORTED_MEDIA_TYPE`, tidak dicoba ulang) **sebelum** mem-parse badan, dan wajib menghitung hash atas byte mentah (bukan hasil parse). Untuk `GET {catalogUrl}` EBP mengirim `Accept: application/json` dan penerima menjawab `Content-Type: application/json`; EBP menolak katalog dengan tipe lain. Permintaan sistem→EBP: `415` bila badan POST bukan `application/json`.

**Urutan verifikasi penerima** (gagal pada langkah mana pun ⇒ galat §4.1, tanpa efek samping): (1) tidak ada query; (2) `EBP-Contract-Version` didukung; (3) `EBP-Audience` **sama dengan `systemCode` sistem sendiri** (`400 AUDIENCE_MISMATCH`, tidak dicoba ulang oleh pengirim); (4) `|now − EBP-Timestamp| ≤ 300` detik (`401 TIMESTAMP_SKEW`); (5) `kid` ada di JWKS (ambil ulang bila tak dikenal atau `EBP-Jwks-Version` > yang tersimpan); (6) bangun `signingString` dari **nilai yang diterima** dan verifikasi Ed25519 (`401 SIGNATURE_INVALID`) — bandingkan dalam waktu konstan tidak diperlukan (verifikasi kunci publik); (7) untuk event: `eventId` belum diproses (idempoten) dan **`data` yang memuat `systemCode` harus sama dengan sistem sendiri** (`assignment.systemCode`; `license.updated.data.systems` hanya berisi kode sistem penerima) — selisih ⇒ `400 AUDIENCE_MISMATCH`.

**Vektor uji emas (fixture, wajib untuk Gate S5/S6)** — direktori `contracts/integration/v1/signing/`:
- `test-key.json`: kunci uji Ed25519 dengan seed RFC 8032 §7.1 (TEST 1): privat `9d61b19deffd5a60ba844af492ec2cc44449c5697b326919703bac031cae7f60`, publik `d75a980182b10ab7d54bfed3c964073a0ee172f3daa62325af021a68f707511a`, `kid = "ebp-test-01"`. **Hanya untuk fixture; tidak pernah dipakai di lingkungan nyata** (dipindai agar tak ada di konfigurasi non-test).
- `vectors.json`: tiap vektor berisi `name`, `request` (method, host, path, header, badan sebagai string byte persis), `signingString` (persis, dengan `\n`), `bodySha256Hex`, `signature` (base64url), `expect` (`accept` atau kode galat). Nilai `bodySha256Hex`/`signature` **dihasilkan oleh skrip referensi** (`contracts/integration/v1/signing/generate.php`) dan wajib **direproduksi secara independen oleh dua implementasi berbeda** (PHP libsodium dan Node/Python) sebelum pembekuan; pembekuan §7 bersyarat pada selesainya langkah ini (prasyarat awal S6, dicatat di S5-REVIEW).
- Contoh masukan V1 (nilai tanda tangan tertera di fixture): GET katalog, `timestamp=1798761600` (2027-01-01T00:00:00Z):
```
EBP-SIG-V1
1798761600
dms
GET
dms.example.co.id
/ebp/v1/role-catalog
e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855
ebp-test-01
```
| Vektor | Skenario | Hasil |
|---|---|---|
| V1 | GET katalog, badan kosong (di atas) | accept |
| V2 | POST event `assignment.upserted` dengan badan JSON non-trivial berisi karakter non-ASCII (`é`, `日`) dan `\n` di dalam string | accept (hash atas byte persis) |
| V3 | Sama dengan V2, satu byte badan diubah / spasi ditambahkan | `SIGNATURE_INVALID` |
| V4 | `EBP-Audience: erp` tetapi diterima oleh `dms` | `AUDIENCE_MISMATCH` (sebelum verifikasi tanda tangan) |
| V5 | Tanda tangan sah untuk `erp` dengan header `EBP-Audience` diubah menjadi `dms` | `SIGNATURE_INVALID` |
| V6 | Path `/ebp/v1/Role-Catalog` (huruf besar) atau `/ebp/v1/role-catalog/` (garis miring akhir) | `SIGNATURE_INVALID` |
| V7 | Permintaan ber-query (`?a=1`) | `VALIDATION_FAILED` |
| V8 | `host` huruf besar atau berport 443 eksplisit pada `signingString` | `SIGNATURE_INVALID` |
| V9 | Hex hash huruf besar; atau tanda tangan dengan padding `=` | `SIGNATURE_INVALID` |
| V10 | Selisih waktu 300 d → accept; 301 d → `TIMESTAMP_SKEW` | accept / galat |
| V11 | `kid` tak dikenal lalu JWKS diambil ulang berisi kunci itu | accept setelah ambil ulang |
| V12 | Event `assignment.upserted` dengan `data.assignment.systemCode` ≠ sistem penerima, tanda tangan sah | `AUDIENCE_MISMATCH` |
| V13 | Pengiriman ulang `eventId` sama | `200 {"status":"duplicate"}` |

**JWKS**: `GET https://int.<domain>/.well-known/ebp-jwks.json` →
```json
{ "jwksVersion": 7, "keys":[ { "kty":"OKP","crv":"Ed25519","alg":"EdDSA","use":"sig","kid":"ebp-2027-01","x":"<base64url tanpa padding>" } ] }
```
`Cache-Control: public, max-age=900`. Penerima/sistem **wajib** ambil ulang: saat `kid` tak dikenal (maks 1×/menit), saat `EBP-Jwks-Version` pada permintaan EBP, `jwksVersion` pada `ping`, atau respons token **lebih besar** dari yang tersimpan, dan paling lambat tiap 15 menit.
**Pencabutan darurat kunci penandatangan (SEC-11)**: `ebp:signing-key:revoke --kid=…` (a) menghapus kunci dari JWKS dan menaikkan `jwksVersion`; (b) mulai menandatangani dengan kunci cadangan yang sudah ada di JWKS; (c) setiap permintaan EBP→sistem berikutnya membawa `EBP-Jwks-Version` baru sehingga sistem aktif langsung mengambil ulang JWKS; sistem yang tidak dihubungi mengikuti `max-age` 15 menit. Assertion yang sudah terbit tetap valid ≤ 60 detik (`exp`). Runbook rinci: ADR-0020. Jendela eksposur maksimum ≈ 15 menit untuk sistem yang tidak menerima permintaan EBP (kasus terburuk dicatat, bukan 1 jam).

### 7.3 Handshake verifikasi login (ESLP v1)
#### 7.3.1 `GET https://portal.<domain>/system-login/authorize`
Query (semua wajib): `response_type=code`, `client_id=<systemCode>`, `redirect_uri=<URI persis terdaftar>`, `state=<22–128 karakter [A-Za-z0-9._~-], ≥ 128 bit acak>`, `code_challenge=<base64url SHA-256 verifier, 43 karakter>`, `code_challenge_method=S256`.
- `client_id` tak terdaftar/nonaktif atau `redirect_uri` tak persis cocok → `400` halaman galat EBP, **tanpa pengalihan**.
- Parameter lain salah (mis. `response_type`, `code_challenge_method`) → `302` ke `redirect_uri?error=invalid_request&state=…` (`unsupported_response_type`, `invalid_request`, `server_error`).
- Sukses → membuat transaksi (`tx`), mengeluarkan cookie `__Host-ebp_slt`, `302 /masuk/sistem/{code}?tx=<tx>`. **Sesi portal tidak dibaca** (autentikasi ulang paksa).
- Selesai → `302 redirect_uri?code=<kode>&state=<state>`; ditolak akses → `302 redirect_uri?error=access_denied&state=<state>`.
- Kode: 256 bit, sekali pakai, **berlaku 120 detik**.

#### 7.3.2 `POST /integration/v1/system-login/token`
Request:
```json
{ "grantType":"authorization_code", "code":"<kode>", "codeVerifier":"<43–128 karakter>", "redirectUri":"https://dms.example/auth/ebp/callback" }
```
Response `200`:
```json
{ "assertion": "<JWS compact EdDSA>", "expiresIn": 60 }
```
Assertion — header: `{ "alg":"EdDSA","kid":"<kid>","typ":"ebp-assertion+jwt" }`; klaim:

| Klaim | Tipe | Arti |
|---|---|---|
| `iss` | string | URL issuer EBP (`https://int.<domain>`), dikunci sistem |
| `aud` | string | `systemCode` tujuan; sistem **wajib** menolak bila berbeda |
| `sub` | uuid | `accountId` (stabil lintas tenant) |
| `tid` | uuid | `tenantId` — **tepat satu** |
| `email`, `name` | string | profil akun saat ini |
| `role` | string | kode role pada penugasan (tepat satu) |
| `asg` | uuid | id penugasan |
| `av` | int | versi penugasan (`sync_version` keanggotaan) |
| `ae` | int | epoch sesi akun (`accountEpoch`) |
| `lic` | object | `{ "status":"active"\|"read_only","expiresOn":"2027-12-31","readOnlyFrom":"…Z" }` |
| `amr` | string[] | `["pwd","otp"]` atau `["pwd","rcv"]`; `["pwd"]` hanya untuk akun yang tak wajib MFA dan belum mendaftar MFA |
| `auth_time`, `iat`, `exp` | int | detik Unix; `exp = iat + 60` |
| `jti` | uuid | id unik; sistem **menolak jti yang pernah dipakai** sampai `exp` |

Sistem **wajib** memeriksa `iss` persis sama dengan nilai yang dikonfigurasi saat registrasi (ping mengembalikan `issuer`), `alg` persis `EdDSA` (tolak `none`/algoritma lain), dan `kid` terdaftar di JWKS. Galat (envelope §4.1): `400 CODE_INVALID` (kedaluwarsa, terpakai, verifier/redirectUri tidak cocok, atau kode milik sistem lain — **seragam**), `403 ACCESS_REVOKED` (status berubah sejak kode dikeluarkan: keanggotaan/penugasan/akun; `details.reason`), `401 CLIENT_AUTH_FAILED`, `429`. Pemakaian kode kedua → `CODE_INVALID` dan peristiwa keamanan dicatat. Sistem **tidak boleh** membuat sesi bila panggilan gagal/timeout (fail closed); rekomendasi timeout 5 detik, tanpa retry otomatis untuk penukaran (pengguna mengulang dari awal).

Kewajiban sistem setelah menerima assertion: verifikasi JWS, `iss`, `aud`, `exp`, `jti`; buat sesi terikat `(sub, tid, systemCode)` menyimpan `ae`, `av`, `role`; **tidak** menerima klaim tenant dari sumber lain; memuat ulang sesi hanya lewat §7.4.

### 7.4 `POST /integration/v1/sessions/check`
Dipanggil sistem sebelum melayani request pada sesi yang cek sukses terakhirnya **> 45 detik** (ADR-0006).
Request:
```json
{ "items":[ { "accountId":"…", "tenantId":"…", "accountEpoch":3, "assignmentVersion":12 } ] }
```
(1–100 item; `accountId`/`tenantId` UUID.) Ember laju **terpisah** dari endpoint lain: 1.200 permintaan/menit/kunci (SEC-10, BE-13); batas kapasitas dipantau (≈ 1–2 req/dtk untuk 50 pengguna). Timeout klien **≤ 5 detik**; timeout/5xx ⇒ fail closed. Pasangan `(accountId, tenantId)` yang tidak berkaitan dengan sistem pemanggil ⇒ `valid:false`, `reason:"unknown"` (tidak membedakan "tak ada" dan "milik sistem lain"); tenant yang tidak memiliki lisensi sistem itu ⇒ `tenant_not_registered`. **Tidak pernah 404** untuk pasangan individual (BE-3).
Response `200`:
```json
{ "serverNow":"2027-03-01T03:00:00Z", "checkValidForSec":45,
  "results":[ { "accountId":"…","tenantId":"…","valid":true,"reason":null,
    "roleCode":"admin","assignmentVersion":12,"accountEpoch":3,
    "license":{ "status":"active","expiresOn":"2027-12-31","readOnlyFrom":"2027-12-31T17:00:00Z" } } ] }
```
`valid=false` ⇒ sistem mengakhiri sesi. `reason` ∈ `account_disabled`, `epoch_changed` (`accountEpoch` ≠ yang dikirim), `membership_removed`, `assignment_revoked`, `needs_review`, `tenant_not_registered`, `unknown`. Bila `valid=true` tetapi `roleCode`/`license` berbeda dari sesi, sistem **mengadopsi nilai baru**. Galat transport/5xx/timeout ⇒ sistem menolak request (fail closed).

### 7.5 `GET /integration/v1/license-status`
Query opsional: `tenantId`, `page[cursor]`, `page[size]` (maks 500). Mendukung `ETag`/`If-None-Match` → `304`. Hanya tenant yang **memiliki/pernah memiliki lisensi sistem pemanggil**; field `systems` hanya berisi **kode sistem pemanggil** (tidak membocorkan sistem lain yang dilisensikan tenant). `tenantId` asing ⇒ `404 TENANT_NOT_REGISTERED_FOR_SYSTEM`.
```json
{ "serverNow":"2027-03-01T03:00:00Z", "pollIntervalSec":120,
  "tenants":[ { "tenantId":"…","name":"PT CDO","status":"active","expiresOn":"2027-12-31",
    "readOnlyFrom":"2027-12-31T17:00:00Z","systems":["dms"],"licenseVersion":4 } ],
  "meta":{ "nextCursor":null } }
```
Kewajiban sistem (FR-053): panggil ≤ **5 menit** sekali (disarankan `pollIntervalSec`); tegakkan hanya baca dari `readOnlyFrom`/`expiresOn` yang diterima (bukan menunggu event); beralih **hanya baca** bila pembaruan tak berhasil **≥ 24 jam**; bandingkan `serverNow` untuk mendeteksi selisih jam > 60 detik (peringatan lokal).

### 7.6 Katalog role
**Dimiliki sistem**: `GET {catalogUrl}` (permintaan bertanda tangan EBP, §7.2).
```json
{ "specVersion":"1.0","systemCode":"dms","catalogVersion":"2027-01-01.3",
  "roles":[ { "code":"super_admin","name":"Super Admin" }, { "code":"supervisor","name":"Supervisor" },
            { "code":"manager","name":"Manager" }, { "code":"admin","name":"Admin" } ] }
```
Aturan: `code` `^[a-z][a-z0-9_]{1,39}$`, `name` 1–60 karakter Bahasa Indonesia, maks 50 role, **wajib memuat `super_admin`** (PRD v1.2); katalog tanpanya ditolak EBP (cache lama dipertahankan, peringatan Admin teknis). EBP mengambil tiap **15 menit**, saat registrasi, saat hint, dan sebelum membuat penugasan bila cache > 5 menit. Kode yang hilang ⇒ penugasan `needs_review`, pemberitahuan Super Admin, login ditolak sampai role diganti (FR-050).
**Keaslian katalog (BE-13)**: katalog diambil hanya dari `catalogUrl` terdaftar lewat TLS (sertifikat valid; tanpa pengalihan; blokir IP privat/loopback/link-local **setelah** resolusi DNS; batas 64 KB dan 10 detik — SEC-13); permintaan EBP bertanda tangan sehingga sistem dapat menolak peminta lain. Pengambilan pertama saat registrasi adalah **ping bertanda tangan** (uji onboarding §7.9) yang juga memastikan sistem memverifikasi tanda tangan.
**Hint**: `POST /integration/v1/role-catalog/changed` body `{ "catalogVersion?":"…" }` → `202 { "queued":true }` (maks 12/jam/sistem); tidak membawa data tepercaya.

### 7.7 Pengiriman event: `POST {eventsUrl}`
Envelope (semua tipe):
```json
{ "specVersion":"1.0","eventId":"uuid","eventType":"assignment.upserted","stream":"membership",
  "occurredAt":"…Z","tenantId":"uuid|null","accountId":"uuid|null","version":12,"data":{ } }
```
`stream` ∈ `membership`, `account_sessions`, `account_profile`, `license`; **`version` selalu counter milik `stream` itu untuk kunci stream itu** (bukan counter bersama). Pemetaan di bawah.
Respons sistem: `200 { "status":"applied"|"duplicate"|"stale"|"ignored" }`. Kebijakan pengirim: **2xx = ack**; `408/425/429/5xx`, timeout (10 d), kegagalan jaringan, `401/403` ⇒ coba ulang; 4xx lain ⇒ permanen (`dead`, peringatan). Retry: 5 d, 15 d, 30 d, 1 m, 2 m, 5 m, 10 m, lalu tiap 15 m (± jitter 10%) hingga **24 jam sejak kegagalan pertama**, lalu antrian gagal (FR-052).

**Aturan versi dan urutan** (FR-052; v0.2 menutup BE-1): **empat stream, empat counter terpisah** — tidak ada dua jenis status berbeda yang berbagi counter:

| `stream` | Kunci | Counter (`version`) | Event |
|---|---|---|---|
| `membership` | `(tenantId, accountId)` | `memberships.sync_version` | `assignment.upserted`, `assignment.revoked`, `membership.deactivated` |
| `account_sessions` | `(accountId)` | `accounts.session_epoch` (= `data.accountEpoch`) | `account.sessions_revoked` |
| `account_profile` | `(accountId)` | `accounts.profile_version` | `account.profile_updated` |
| `license` | `(tenantId)` | `license_version` | `license.updated` |

Setiap event membawa **status lengkap stream-nya**, bukan sebagian: event `membership` selalu memuat `membershipStatus` dan `assignment` (atau `null`) sehingga urutan antar-jenis dalam stream yang sama aman. Penerima menyimpan versi terakhir per `(stream, kunci)`: `version <` tersimpan ⇒ `stale` (abaikan); `==` ⇒ terapkan ulang idempoten; `>` ⇒ terapkan. Celah versi diperbolehkan. Event berbasis **status lengkap**, bukan delta. Pengirim mengirim satu per kunci berurutan (tertua dulu).

| `eventType` | Kunci | Tujuan | `data` |
|---|---|---|---|
| `assignment.upserted` | membership | Buat penugasan **atau** ubah role (FR-051); mengaktifkan kembali keanggotaan | `{ "tenant":{ "id","name" },"member":{ "email","name","isPortalSuperAdmin":false },"membershipStatus":"active","assignment":{ "id","systemCode","roleCode","status":"active","source":"manual\|auto_super_admin\|invitation\|reactivation" } }` |
| `assignment.revoked` | membership | Cabut penugasan (keanggotaan tetap) | `{ "tenant":{ "id","name" },"member":{ "email","name","isPortalSuperAdmin":false },"membershipStatus":"active","assignment":{ "id","systemCode","status":"revoked" } }` |
| `membership.deactivated` | membership | Nonaktifkan pengguna di tenant (semua penugasan tenant itu nonaktif) | `{ "tenant":{ "id","name" },"membershipStatus":"removed","removedAt":"…Z","assignment":null }` |
| `account.sessions_revoked` | account_sessions | **Batas bawah epoch sesi akun** (semua tenant): sistem mengakhiri semua sesi akun dengan `ae` < `accountEpoch` | `{ "accountEpoch":4,"reason":"password_changed\|mfa_changed\|operator_disabled\|account_recovered\|promoted_super_admin\|resync" }` |
| `account.profile_updated` | account_profile | Perbarui profil | `{ "email","name","profileVersion":9 }` |
| `license.updated` | license | Status lisensi tenant | `{ "tenant":{ "id","name" },"status":"active\|read_only","expiresOn":"2027-12-31","readOnlyFrom":"…Z","systems":["dms"],"licenseVersion":4 }` (`systems` hanya berisi kode sistem penerima) |

Muatan minimal FR-051 (id tenant, id akun, email, nama, kode role, versi) terpenuhi oleh `assignment.upserted`. Setelah `membership.deactivated`, `assignment.upserted` dengan versi lebih besar mengaktifkan kembali kunci itu (aktivasi ulang). Sistem tidak pernah membuat/mengubah data ini sendiri (FR-041, FR-051).

**Sinkronisasi penuh** (CLI Admin teknis, per tenant per sistem) = EBP mengantre ulang **status terkini** tanpa menaikkan versi: (1) stream `membership` untuk setiap `(tid, aid)` tenant itu pada sistem itu (termasuk `revoked`/`removed`), (2) stream `license` tenant, (3) untuk setiap akun yang terlibat: `account.profile_updated` (versi terkini) dan `account.sessions_revoked` dengan `reason:"resync"` (epoch terkini; tidak mengakhiri sesi bila `ae` ≥ epoch). Himpunan ini lengkap; tidak ada tipe pesan tambahan. Versi sama ⇒ terapkan ulang idempoten.

### 7.8 `GET /integration/v1/ping`
`200 { "serverNow":"…Z","contractVersion":"1.0","systemCode":"dms","keyId":"…","issuer":"https://int.<domain>","jwksVersion":7,"jwksUrl":"https://int.<domain>/.well-known/ebp-jwks.json" }` — untuk uji onboarding/validasi kunci (NFR-020). `401` bila kunci tidak sah.

### 7.9 Kontrak uji dan kompatibilitas
- Skema JSON + fixture emas: `contracts/integration/v1/*.json` (repo EBP): `authorize-request`, `token-request`, `token-response`, `assertion-claims`, `sessions-check-{request,response}`, `license-status-response`, `role-catalog`, `event-{tipe}` (6), `error`. Dijalankan di CI penyedia (EBP) dan disalin ke CI konsumen (sistem).
- **Fixture penandatanganan** (§7.2): `contracts/integration/v1/signing/{test-key.json,vectors.json,generate.php}`; dua implementasi independen harus lulus semua vektor V1–V13 sebelum pembekuan.
- **Uji onboarding** (BE-13): `ebp:system:register` menjalankan (a) `ping` dengan kunci mesin, (b) `GET catalogUrl` bertanda tangan (sistem harus memverifikasi dan menjawab), (c) `POST eventsUrl` dengan event uji `license.updated` untuk tenant uji; registrasi `active` hanya bila lulus.
- Sistem dummy di repo EBP mengimplementasikan penerima + klien untuk membuktikan NFR-020.
- Perubahan non-aditif ⇒ `v2` + ADR + pemberitahuan sebelum rilis.

### 7.9.1 Syarat pembekuan (final)
Fixture **dibangkitkan oleh skrip dari masukan RFC 8032 (kunci uji §7.1 TEST 1), tidak ditulis tangan**. Pembekuan §7 menjadi **final** bila **V1–V13 lulus pada dua implementasi independen**: (1) implementasi **backend** (PHP libsodium), dan (2) implementasi terpisah yang **ditulis oleh security-engineer** (bahasa/pustaka berbeda, tanpa berbagi kode). Paling lambat **sebelum pekerjaan integrasi DMS dimulai**. Sebelum itu §7 berstatus "kandidat beku".

### 7.10 Inventaris kontrak
EBP-hosted: **7** (authorize, token, sessions/check, license-status, role-catalog/changed, ping, JWKS). Sistem-hosted: **2** (events, role-catalog). Tipe event: **6**. Total endpoint kontrak: **9**.

## 8. Resolusi asumsi field API (UI-UX §3.0.6)
| # | Elemen UI | Putusan | Field/mekanisme |
|---|---|---|---|
| 1 | Antrian per sistem dan "Gagal 24j" (S24) | **Dikonfirmasi** | `C-25`: `queueDepth` (UI `antrian`), `failingSince` (UI `gagalSejak`; label "Gagal 24j" bila status `failed`), `lastSuccessAt`, `status` |
| 2 | "kirim ulang 15m" (S22) | **Dikonfirmasi** | `Member.assignments[].sync.nextAttemptAt` (UI `percobaanBerikutnya`); `null` ⇒ hanya teks "dicoba ulang otomatis" |
| 3 | Tantangan MFA kedaluwarsa 5 menit (S12) | **Dikonfirmasi, dari server** | `A-06.mfaChallengeTtlSec=300` dan `challenge.expiresAt` pada A-01/L-02; UI tidak memuat konstanta |
| 4 | "Sisa N kode" (S13) | **Dikonfirmasi** | `GET /account/mfa` → `recoveryCodesRemaining` (awal 10); juga di `A-02` |
| 5 | Konflik versi "Data berubah. Memuat ulang…" (S07, S22, S23) | **Dikonfirmasi** | ETag/`If-Match` + `rowVersion`; 412 `VERSION_CONFLICT`, 428 bila hilang (§2) |
| 6 | Sumber kontak Operator (S13) | **Diputuskan** | `GET /public/config` → `operatorContact` (ADR-0015); bukan variabel build |
| 7 | Endpoint status lisensi §3.0.4 | **Dikonfirmasi** | `C-05` (`serverNow`, `expiresOn`, `status`, `hasPendingRenewal`, plus `daysLeft`, `warning`, `readOnlyFrom`, `noSuperAdmin`) |
| 8 | Timer sesi §3.0.3 | **Dikonfirmasi** | `A-06`/`A-07`: `idleExpiresAt`, `absoluteExpiresAt`, `serverNow`, `idleTimeoutSec`, `idleWarnSec` |

Padanan nama (UI-UX memakai nama Indonesia pada beberapa asumsi; API memakai bahasa Inggris — klien memetakan, bukan mengubah kontrak): `antrian`→`queueDepth`, `gagalSejak`→`failingSince`, `percobaanBerikutnya`→`nextAttemptAt`, `sisaKodePemulihan`→`recoveryCodesRemaining`, `tanggalHabis`→`expiresOn`, `adaPerpanjanganTertunda`→`hasPendingRenewal`.

## 9. Pembatasan laju (ringkas; rinci di ADR-0017)
| Permukaan | Batas |
|---|---|
| Login/MFA/terima undangan dengan password | 5 gagal/15 mnt per akun, 20 per IP; jeda bertahap ≥ percobaan ke-6, maks 15 mnt (429 + `Retry-After`) |
| `POST /public/orders` | 5/jam/IP (IPv4 /32, IPv6 **/64**), 3/hari/email |
| `sessions/check` | 1.200/menit/kunci (ember terpisah) |
| Reset, kirim ulang aktivasi, verifikasi token | 5/jam per email, 20/jam per IP |
| `integration/*` | 600/menit/kunci; `system-login/token` 120/menit |

## 10. Versioning & Deprecation
- Portal/Operator API: `/api/v1`; perubahan breaking ⇒ `/api/v2`, dukungan v1 ≥ 6 bulan dengan header `Deprecation`/`Sunset`. SPA dan backend dirilis berpasangan; tidak ada konsumen eksternal untuk §5–§6.
- Kontrak integrasi §7: lihat §7.1 dan §7.9.

## 11. Change Log
| Version | Date | Change |
|---|---|---|
| 0.3.0 | 2026-12-09 | Verifikasi ulang S5: cookie `__Host-XSRF-TOKEN` terikat sesi + Origin persis (F-V1); aturan `Content-Type` penerima (B-V1); total endpoint dinyatakan di §1 (B-V2: 68/25/9); syarat pembekuan final §7.9.1 (dua implementasi independen, fixture dibangkitkan). |
| 0.2.0 | 2026-12-09 | Revisi review S5. Format kawat §7.2 dikunci (kanonikalisasi 8 baris, `EBP-Audience`, tanpa query, vektor V1–V13, JWKS `jwksVersion`/pencabutan darurat); §7.7 empat stream versi terpisah + status lengkap + himpunan resync (BE-1); galat integrasi §4.1 dan `details` objek (BE-3); idempotensi/CSRF/batas field (BE-10/11, SEC-9); pemulihan akun diperkeras OD-8 (P-16, O-23, O-24 baru); `rowVersion` pada MemberSummary/Invitation; katalog `action`. Jumlah: Portal/Console 68, Operator 25, kontrak integrasi 9 endpoint + 6 tipe event. |
| 0.1.0 | 2026-12-09 | Draf awal Stage 5 oleh system-architect: Portal/Console (67 endpoint), Operator (24), kontrak integrasi (9 endpoint, 6 tipe event); resolusi UI-UX §3.0.6. Menunggu APR-0005 dan review konsumen (frontend/backend/DMS). |
