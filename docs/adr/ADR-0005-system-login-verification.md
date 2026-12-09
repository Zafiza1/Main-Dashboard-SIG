# ADR-0005: Verifikasi kredensial untuk sistem terintegrasi — halaman login EBP + authorization code (PKCE) dengan autentikasi ulang paksa

| Field | Value |
|---|---|
| Status | Accepted — [APR-0005](../approvals/APR-0005.md) (2026-12-09) |
| Date | 2026-12-09 |
| Deciders | system-architect (persetujuan manusia: APR-0005, area Security) |
| Related | PRD FR-022, FR-023, FR-026, §4 (tanpa SSO), §7.6 "arah untuk ADR S5", NFR-003, NFR-004; SYSTEM-FLOW SD-03; UI-UX S15, §3.0.2; ADR-0006, ADR-0008, ADR-0012 |

## Context
Pengguna klik ikon sistem lalu login di sistem itu dengan akun EBP yang sama. Syarat PRD: (a) hanya EBP memverifikasi kredensial; sistem tidak melihat/menyimpan/men-hash/mencatat password; (b) hasil memuat tepat satu tenant + satu penugasan; sistem hanya menerima klaim tenant dari EBP; (c) EBP tak terjangkau → login gagal (fail closed); (d) MFA tidak dapat dilewati; non-goal: **sesi lintas sistem tanpa login ulang**. Arah v1.2: password diketik di **halaman login milik EBP**, selalu meminta password dan MFA, sesi portal tidak dipakai ulang; hasil verifikasi dikembalikan ke sistem sebagai **hasil bertanda tangan, berumur pendek, sekali pakai** (FR-023: ≤5 menit).

## Options Considered
### Option 1: Sistem menerima email+password lalu memanggil API verifikasi EBP (password pass-through)
- Pros: sederhana. Cons: **melanggar (a)** — password transit/terlihat di sistem; MFA di antarmuka sistem; menambah permukaan pencatatan tak sengaja.
### Option 2: OIDC/OAuth2 SSO penuh (sesi EBP dipakai ulang, `prompt=none` mungkin)
- Pros: standar, UX mulus. Cons: **melanggar non-goal "tanpa SSO"** dan keputusan pemilik; satu sesi EBP membuka semua sistem.
### Option 3: OAuth2 authorization code + PKCE sebagai *pembawa hasil verifikasi*, dengan autentikasi ulang paksa (setara `prompt=login`) dan tanpa sesi EBP baru
- Pros: halaman login di EBP (password tidak pernah ke sistem); kode sekali pakai + penukaran back-channel berautentikasi mesin; PKCE mengikat kode ke sesi browser sistem (anti code-injection/login-CSRF); hasil bertanda tangan Ed25519 sehingga sistem tidak mempercayai data tak bertanda tangan; memakai pola yang dikenal tim.
- Cons: tiga hop pengalihan; sistem harus mengimplementasikan klien (tercakup di ADR-0018).
### Option 4: SAML 2.0
- Pros: standar enterprise. Cons: berat untuk SPA/Laravel; tidak perlu; XML-signature risk.

## Decision
**Option 3** — "EBP System Login Protocol" (ESLP v1), profil OAuth2 authorization-code. Spesifikasi muatan ada di [API-SPEC §7.3](../api/API-SPEC.md); keputusan intinya:

1. **Titik awal**: sistem membuat `state` (≥128 bit acak), `code_verifier` (43–128 karakter) dan `code_challenge = BASE64URL(SHA256(verifier))`, menyimpannya di sesi pra-login sistem, lalu mengarahkan browser ke `GET {portalHost}/system-login/authorize` dengan `client_id` (= kode sistem), `redirect_uri`, `state`, `code_challenge`, `code_challenge_method=S256`, `response_type=code`.
2. **Tanpa open redirect**: `client_id` harus terdaftar dan `redirect_uri` harus **sama persis** dengan salah satu URI terdaftar (https, tanpa wildcard/fragmen). Bila tidak, EBP menampilkan halaman galat dan **tidak pernah mengalihkan**. Klik ikon di Portal hanya mengalihkan ke `loginUrl` terdaftar (FR-022): rute `/masuk/sistem/:kode` tanpa `tx` → alihkan ke `loginUrl` sistem; dengan `tx` → tampilkan form S15.
3. **Autentikasi ulang paksa (selalu)**: EBP membuat *transaksi login sistem* (`tx`, 128 bit acak, berlaku 10 menit) terikat ke cookie `__Host-ebp_slt` (HttpOnly, Secure, SameSite=Lax) dan **tidak membaca sesi portal**. Pengguna selalu mengetik email + password, lalu TOTP/kode pemulihan bila akun wajib MFA (urutan: password → MFA → baru tenant/akses ditampilkan, agar status akses tidak bocor sebelum MFA). Akun Super Admin tanpa MFA diarahkan mendaftar MFA di EBP, lalu **kembali ke langkah kredensial** (kata sandi dan MFA diketik ulang; UI-UX §3.0.2).
4. **Pilih tenant di EBP**: setelah kredensial valid, hanya tenant yang (a) keanggotaannya aktif, (b) lisensinya aktif atau hanya baca, dan (c) punya penugasan aktif (bukan "perlu ditinjau") di sistem itu; dilewati bila hanya satu. Hasil memuat tepat satu tenant dan satu penugasan.
5. **Kode otorisasi**: 256 bit acak, disimpan sebagai hash, **sekali pakai**, berlaku **120 detik**, terikat ke (sistem, tx, akun, tenant, `code_challenge`). Dikembalikan lewat 302 ke `redirect_uri?code=…&state=…`.
6. **Penukaran back-channel**: sistem memanggil `POST {intHost}/integration/v1/system-login/token` dengan **kredensial mesin** (ADR-0008), `code`, `code_verifier`, `redirect_uri`. EBP memeriksa: kredensial mesin milik sistem yang sama dengan kode; PKCE; kode belum dipakai/belum kedaluwarsa; lalu **mengevaluasi ulang** keanggotaan, penugasan, lisensi, `needs_review`, status akun; menandai kode terpakai secara atomik. Respons: **assertion JWS (EdDSA/Ed25519)** berumur **60 detik**, `aud` = kode sistem, memuat `sub` (id akun), `tid` (id tenant), email, nama, `role` (kode role), `asg`, `ae` (epoch sesi akun), `av` (versi penugasan), `lic` (status & tanggal habis), `amr`, `auth_time`, `jti`. Pemakaian ulang kode ditolak dan dicatat sebagai peristiwa keamanan.
7. **Fail closed**: bila penukaran gagal/timeout/EBP tak terjangkau, sistem **tidak** membuat sesi dan menampilkan "Layanan tidak dapat diverifikasi saat ini".
8. **Sesi di sistem**: sistem membuat sesi sendiri terikat (akun, tenant, sistem) dan tunduk pada ADR-0006 (cek ke EBP ≤45 detik). Pindah tenant di sistem = mengulang ESLP dari awal (FR-023b).
9. **Pembatasan laju**: langkah kredensial/MFA memakai **penghitung yang sama** dengan login portal (ADR-0017); penukaran kode dibatasi per kunci mesin.

### Mengapa ini bukan SSO
| Sifat SSO | ESLP |
|---|---|
| Satu sesi IdP dipakai ulang oleh banyak aplikasi | EBP **tidak membuat dan tidak membaca** sesi; transaksi login (`tx`) dihapus setelah selesai atau 10 menit |
| Login ke aplikasi kedua tanpa mengetik | **Selalu** password + MFA, bahkan bila sesi portal aktif |
| Token identitas dapat dipakai ulang | Kode 120 detik sekali pakai; assertion 60 detik dan hanya ditukar oleh sistem tujuan (`aud`) |
| Logout tunggal / sesi bersama | Tidak ada; sesi tiap sistem mandiri, dicabut lewat cek status (ADR-0006) |

```mermaid
sequenceDiagram
  actor U as Pengguna
  participant S as Sistem (DMS)
  participant E as EBP (portal host)
  participant I as EBP (integration host)
  U->>S: buka halaman login sistem
  S->>S: buat state, code_verifier, code_challenge (simpan di sesi pra-login)
  S-->>U: 302 /system-login/authorize?client_id&redirect_uri&state&code_challenge
  U->>E: GET authorize
  E->>E: validasi client_id + redirect_uri persis; buat tx + cookie; abaikan sesi portal
  E-->>U: 302 /masuk/sistem/dms?tx=...
  U->>E: email + password (+ TOTP bila wajib)
  E->>E: cek laju bersama, password, MFA, tenant/penugasan/lisensi
  E-->>U: pilih tenant bila >1 (hanya tenant relevan)
  E-->>U: 302 redirect_uri?code=...&state=...
  U->>S: GET redirect_uri (code, state)
  S->>S: state cocok dengan sesi pra-login
  S->>I: POST /integration/v1/system-login/token (kunci mesin, code, code_verifier)
  I->>I: kunci = sistem kode; PKCE; kode sekali pakai; evaluasi ulang akses
  I-->>S: assertion JWS EdDSA (60 dtk) atau galat
  S->>S: verifikasi tanda tangan (JWKS), aud, exp, jti
  S-->>U: sesi sistem terikat (akun, tenant, sistem)
```

## Consequences
### Positive
- Password tidak pernah menyentuh sistem; MFA tidak dapat dilewati; tidak ada SSO; klaim tenant hanya dari EBP dan bertanda tangan; kode dan assertion sekali pakai.
### Negative / Trade-offs
- UX: pengguna mengetik ulang kredensial setiap login sistem dan setiap pindah tenant (sesuai keputusan produk).
- Sistem harus mengimplementasikan klien ESLP + verifikasi JWS (kontrak beku di S5; contoh referensi disediakan di repo EBP).
- Dua tab/dua sistem sekaligus: satu cookie `__Host-ebp_slt` per browser; `authorize` baru menggantikan transaksi sebelumnya (tab lama mendapat "mulai lagi dari sistem").
### Follow-up Actions
- [ ] backend-engineer: implementasi `tx`, kode, penukaran; fixture kontrak.
- [ ] security-engineer: threat model (login CSRF, code interception, replay, open redirect, phishing halaman login — mitigasi: domain tetap, nama sistem + tenant di halaman).
- [ ] DMS change entry (ADR-0018).

## Compliance / Verification
- Uji otomatis: redirect_uri tak terdaftar → galat tanpa pengalihan; kode dipakai dua kali → kedua-duanya ditolak; verifier salah → ditolak; password benar tetapi sistem lain → tak ada kode; MFA tak dapat dilewati; EBP mati → sistem tidak membuat sesi; sesi portal aktif tetap diminta password; assertion `aud` sistem lain ditolak.
