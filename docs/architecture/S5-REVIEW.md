# Gate S5 Review Record — EBP Architecture, ADRs, API Spec (v0.1)

| Field | Value |
|---|---|
| Artifacts | ARCHITECTURE.md v0.1, ADR-0001..0018, API-SPEC.md v0.1 (commit e847aed) |
| Author | system-architect |
| Reviewers (independent) | security-engineer, devops-engineer, backend-engineer, frontend-engineer |
| Date | 2026-12-09 |

## 1. Verdicts
| Reviewer | Verdict | Blocks freeze of §7 contract until |
|---|---|---|
| security-engineer | PASS WITH CHANGES | SEC-5, SEC-11 (wire format) land; SEC-1..4, 6..8 written into ADRs before S6 |
| devops-engineer | PASS WITH CHANGES | — (owner decisions needed, §3) |
| backend-engineer | PASS WITH CHANGES | BE-1..4 fixed |
| frontend-engineer | PASS WITH CHANGES | — |

No FR lacks an endpoint (backend). All UI-UX §3.0.6 assumptions resolved (frontend). RLS with `set_config(...,true)`, DB-backed queue without Redis, and prorata/date vectors confirmed feasible/correct (backend).

## 2. Findings to resolve in v0.2 (author: system-architect)
### Security (SEC)
| ID | Sev | Where | Required change |
|---|---|---|---|
| SEC-1 | Major | ADR-0003 | Split `ebp_app_system`: `ebp_worker` (non-HTTP only); `ebp_integration` SELECT-only on views filtered by `app.system_id`; provisioning via `SECURITY DEFINER provision_order(order_id)` (EXECUTE to operator role). Integration host as separate FPM pool/user with only its secrets. |
| SEC-2 | Major | ADR-0012, API O-23 | Operator recovery hardening — **owner decision OD-8 (§3)**: reset link only to registered mailbox, invalidate old password, cooling-off ≥24 h, notify old address + all tenant Super Admins with cancel link, second Operator for Super Admin accounts. |
| SEC-3 | Major | ARCH §6.4 | State Admin teknis as a trust boundary; command-wrapper-only sudo, no shell/psql, no read of secret files, audited break-glass; `ebp:staff:reset-mfa` needs a second person. |
| SEC-4 | Major | ADR-0017 | Hard delay keyed on (account, IPv4/32 or IPv6/64, device cookie); account-wide threshold only triggers PoW/email step-up, never rejects; trusted-device cookie and reset-by-email bypass; keep owner alert. |
| SEC-5 | Major | API §7.2 | Add `EBP-Audience` (systemCode) to signing string; receiver checks it; `data.assignment.systemCode` must match. **Before freeze.** |
| SEC-6 | Major | ARCH §9 backup | `pg_dump --enable-row-security` under FORCE RLS dumps partial data: use `pg_basebackup`+WAL or locked-down `ebp_backup` BYPASSRLS role; row-count reconciliation in restore test; restore env treated as production. |
| SEC-7 | Major | ADR-0012 | Constant-cost dummy argon2 verify for unknown emails + timing test. |
| SEC-8 | Major | ADR-0004/0003 | Exact policy / `SECURITY DEFINER` for `v_tenant_members` and `ResolveTenant` pre-GUC read; test view columns = (memberId, name, email). |
| SEC-9 | Minor | API §2 | Idempotency key scoped to (principal, tenant, route). |
| SEC-10 | Minor | API §7.3/7.4 | Separate higher rate bucket for `sessions/check`; ≤5 s timeout; `unknown` for pairs not tied to system; `state` ≥22 chars; `iss` check. |
| SEC-11 | Minor | API §7.2, ADR-0008 | Emergency JWKS revocation runbook; note ≤1 h cache. (Wire-relevant — before freeze.) |
| SEC-12 | Minor | ADR-0013 | Heads writable only via `SECURITY DEFINER audit_append()`; seals carry (stream, seq, hash); `payload_digest` HMAC/per-entry salt. |
| SEC-13 | Minor | ADR-0007/0008 | SSRF guards on `eventsUrl`/`catalogUrl` (https only, no redirects, block private IPs post-DNS, size/time caps); CLI allow-list registration. |
| SEC-14 | Minor | ADR-0012 | Dedicated TOTP encryption key with key id (not `APP_KEY`); signing & audit keys under distinct OS user. |
| SEC-15 | Minor | ADR-0011/0017 | Rate limits on IPv6 /64; order emails carry no attacker free text. |
| SEC-16 | Minor | API P-06 | Label invitation `code` as anti-phishing display (not a secret). |
| SEC-17 | Minor | API §3.1 | Origin check on `tx` endpoints; rate-limit + audit O-21 lookups. |
| SEC-18 | Note | ADR-0012 | HIBP range API acceptable (server-side, 5-hex prefix, Add-Padding, local fallback, never log prefix/password) — **owner decision OD-6**; record in APR-0005. |

### Backend (BE)
| ID | Sev | Where | Required change |
|---|---|---|---|
| BE-1 | High | API §7.7, ADR-0007 | `account.sessions_revoked` vs `account.profile_updated` share key+counter with partial state → lost revocation. Separate key/counter per type or full account state per event; state which counter is envelope `version`; define full-resync event set. **Before freeze.** |
| BE-2 | High | API §7.2 | Canonicalisation: raw vs normalised path/query, query order, percent-encoding, hex case, base64url padding, bind host/systemCode (see SEC-5); golden test vectors in `contracts/`. **Before freeze.** |
| BE-3 | High | API §4/§7 | Integration error envelope + codes (`CLIENT_AUTH_FAILED`, `CODE_INVALID`, `ACCESS_REVOKED`…) in §4; resolve 404 vs `valid:false` for foreign tenant; `details` is an object. **Before freeze.** |
| BE-4 | High | ADR-0003 | Cross-tenant/role operations (B-09, A-06, L-06, P-07/P-09, O-22/O-23, C-22/C-19): enumerate `SECURITY DEFINER` functions or role per endpoint; RLS policy for null-tenant outbox rows. |
| BE-5 | High | ADR-0016 | Lock-order inversion (O-15 orders→tenants vs C-10/C-11 tenants→orders): always tenants then orders; ordering for multi-tenant account ops (ascending tenantId), `accounts`, audit heads. |
| BE-6 | High | ADR-0016/0014 | Partial unique on `status='pending'` vs time-based expiry: sweep expired rows under tenant lock before insert; re-check actor role after lock; expire pending add-on orders inside renewal confirm transaction (PRD §7.0). |
| BE-7 | Med | ADR-0007 | Outbox worker: custom poller vs `jobs`; lease/`locked_until`, crash recovery, claim query (SKIP LOCKED + NOT EXISTS older same key) or single worker/per-key advisory lock (also DevOps-7); head-of-line blocking; `Retry-After`; no pooler / session mode for LISTEN/NOTIFY. |
| BE-8 | Med | ADR-0003/0017 | Rate-limit counters & failed-login audit on an autonomous connection (not rolled back). |
| BE-9 | Med | ADR-0014 | `clock_timestamp()` after lock; `total_days = ends_on − starts_on + 1`. |
| BE-10 | Med | API §2 | Idempotency: P-05 public scope, missing-key behaviour, in-flight duplicate, replay before anti-bot (also FE-11), mark C-15/C-16 ✱. |
| BE-11 | Med | API | Per-field constraint table, 413/415, CSRF exemption for `/integration/*` & public POSTs, O-15 confirm effects per order type. |
| BE-12 | Med | ARCH §6.2 | deptrac: OP→AS, MB→AS cycle → assignment creation behind port/event; idempotency tables to SharedKernel; Identity→Notifications. |
| BE-13 | Med | API §7 | Catalog response authenticity; signed ping at onboarding; SSRF (SEC-13); `license-status.systems` scope; `sessions/check` batching/capacity. |
| BE-14 | Low | ADR-0018 | Per D-xx acceptance tests, owner, sequencing; D-13 blocked on fixtures + dummy system; T-S5-01/02 preconditions for D-03; jti/JWKS caching, clock skew, EBP-outage UX, per-tenant jobs under RLS, `account_disabled` login path; `LAST_SUPER_ADMIN` count vs disabled accounts. |

### Frontend (FE)
| ID | Sev | Where | Required change |
|---|---|---|---|
| FE-1 | High | API §3.1/§5.2.1 | L-01 and every session-creating/upgrading endpoint sets fresh `XSRF-TOKEN`; client re-reads after login/MFA. |
| FE-2 | High | ADR-0011, P-05 | `issuedAt` inside HMAC-signed challenge; drop client field. |
| FE-3 | High | ADR-0011 | PoW: cap `maxNumber`; p95 ≤3 s on 6× CPU throttle (verify S9); sync JS/WASM SHA-256 in worker (no `subtle` dependency); fetch on first interaction + auto-refresh; "Memverifikasi…" after 2 s; worker as static `'self'` file (drop `blob:`); avoid NAT penalty for shared office IPs. |
| FE-4 | Med | API §5.4 | `rowVersion` in `MemberSummary` and `Invitation`. |
| FE-5 | Med | API §4/L-02/L-03 | Single `denied` step with `reason`; `recoveryCodesRemaining` in L-03. |
| FE-6 | Med | ADR-0001, ARCH §5 | List/retire `framer-motion`, `lucide-react`; drop zod; compare QR libs by size. |
| FE-7 | Med | ADR-0009 | Budget = full initial graph per route; named drei imports; 3D budget provisional. |
| FE-8 | Med | ADR-0009 | CSP `style-src`/`style-src-attr` for R3F/drei; CSP test on Home. |
| FE-9 | Low | API L-01 | `color`/`icon` in L-01 if S15 shows them; S11 inside `tx` renders at `/masuk/sistem/:kode?tx=`. |
| FE-10 | Low | API §4 | Client maps `code`→copy; only `UNAUTHENTICATED` ends session; `details.reason` on `ORDER_EXPIRED`. |
| FE-11 | Low | API P-05 | Idempotency check before consuming PoW solution. |
| FE-12 | Low | API | Audit `action` filter enum/catalog endpoint; `/public/config` on ops host. |

### DevOps (OPS)
| ID | Sev | Where | Required change |
|---|---|---|---|
| OPS-1 | High | ARCH T-S5-06, §10.2 | Fix maths: NFR-011 window ≈312 h/month → budget ≈1.56 h; RTO 4 h exceeds it. Explicit risk acceptance (**OD-4**); mitigations: restore runbook, compose+bootstrap provisioning, cold-standby/snapshot. |
| OPS-2 | High | §9, ADR-0013 | Seals off-host (second host/NAS/MinIO object lock); signer in separate container/UID; document protection scope honestly. |
| OPS-3 | High | §9, R-7 | Key escrow (age private key offline with owner — **OD-5**; APP_KEY/TOTP key, signing keys, DB role passwords) included in monthly restore test. |
| OPS-4 | High | §9 backup | Retention (7d/4w/12m), globals/roles + RLS config (with SEC-6), backup-age/failed alert, RTO incl. DNS TTL, second location (**OD-2**). |
| OPS-5 | Med | §10.3 | Monitoring off-host; non-SMTP alert channel (**OD-7**); disk/backup-age/restart alerts; docker log rotation. |
| OPS-6 | Med | ADR-0010 | SMTP fallback = manual env switch, unverified until staging test; approval-gated relay as last resort (**OD-3**). |
| OPS-7 | Med | §6.3, ADR-0007/0014 | Restart policies, graceful stop, `queue:restart` on deploy, external heartbeat; single outbox worker or per-key advisory lock (with BE-7). |
| OPS-8 | Med | §9 CI/CD | Deploy & rollback runbook: expand/contract, pre-migration backup, migration DB role, maintenance mode, backward-compatible rollback, registry (GHCR free) + digest pinning, deploy access holder, manual approval gate. |
| OPS-9 | Med | §9 | Staging separate compose project + DB (or host); NTP; identical PG major; restore test in staging. |
| OPS-10 | Low | §9 | TLS automation (Caddy/certbot), cert-expiry alert, wildcard vs 3 certs, HSTS preload caution, internal CA trust if used (**OD-1**). |

## 3. Owner decisions (OD) — asked to the user
| ID | Decision |
|---|---|
| OD-1 | Domain & access: owned domain (or purchase → approval Cost), public vs internal |
| OD-2 | Server: VPS or on-prem; second host/NAS for backups, seals, monitoring |
| OD-3 | SMTP: company relay available? sender domain |
| OD-4 | Accept NFR-011 risk on a single host (best-effort) and any standby budget |
| OD-5 | Custody of offline key escrow |
| OD-6 | HIBP range API (free, external, k-anonymity) allowed |
| OD-7 | Non-SMTP alert channel (self-hosted ntfy, or Telegram) |
| OD-8 | Operator recovery hardening (changes approved FR-045) |
| OD-9 | Container registry & who holds deploy access |

Status OD (v0.2): **semua diputuskan pemilik** — OD-1 sslip.io+IP statis; OD-2 Google Cloud; OD-3 Gmail SMTP App Password (pilot); OD-4 diterima (best-effort); OD-5 escrow kertas offline; OD-6 HIBP disetujui; OD-7 peringatan email saja; OD-8 pemulihan diperkeras disetujui (→ PRD change entry FR-045, T-S5-11); OD-9 pemilik memegang deploy, GHCR/Artifact Registry; OD-10 (tambahan) lanjut GCP berbayar dengan approval Cost sebelum trial berakhir. Rincian: [APR-0005](../approvals/APR-0005.md).

## 4. Resolusi v0.2 (ARCHITECTURE v0.2, ADR-0001..0020, API-SPEC v0.2.0)
Kolom: ID → **Selesai** (berkas/bagian) atau **Menunggu** (OD/pihak). Tidak ada OD yang masih menunggu keputusan pemilik; "Menunggu" tersisa hanya untuk tindak lanjut pihak lain.

| ID | Status | Berkas / bagian |
|---|---|---|
| SEC-1 | Selesai | ADR-0003 Revisi v0.2 (peran `ebp_worker`/`ebp_integration`, `provision_order()` definer, pool FPM integrasi); ADR-0019 topologi |
| SEC-2 | Selesai (OD-8 disetujui) — **Menunggu PRD change entry FR-045** | ADR-0012 Revisi v0.2; API-SPEC O-21/O-23/O-24/P-16; ARCHITECTURE §13 T-S5-11 |
| SEC-3 | Selesai | ARCHITECTURE §6.4; ADR-0008 Revisi v0.2 |
| SEC-4 | Selesai | ADR-0017 Revisi v0.2; ARCHITECTURE T-S5-07 |
| SEC-5 | Selesai | API-SPEC §7.2 (`EBP-Audience`, urutan verifikasi, V4/V5/V12) |
| SEC-6 | Selesai | ADR-0020 §3 (`ebp_backup` BYPASSRLS, rekonsiliasi baris, restore = produksi); ARCHITECTURE §9 |
| SEC-7 | Selesai | ADR-0012 Revisi v0.2 (argon2 dummy, uji timing) |
| SEC-8 | Selesai | ADR-0003 Revisi v0.2 (`v_tenant_members`, `fn_is_active_member`); ADR-0004 Revisi v0.2 |
| SEC-9 | Selesai | API-SPEC §2 Idempotensi (prinsipal, tenant, rute) |
| SEC-10 | Selesai | API-SPEC §7.3 (`state` ≥ 22, `iss`/`alg`), §7.4 (ember terpisah, timeout 5 d, `unknown`) |
| SEC-11 | Selesai | API-SPEC §7.2 (`jwksVersion`, `EBP-Jwks-Version`, `max-age` 900, pencabutan darurat); ADR-0020 §5 |
| SEC-12 | Selesai | ADR-0013 Revisi v0.2 (`audit_append()`, segel `(stream, seq, hash)`, digest HMAC bergaram) |
| SEC-13 | Selesai | ADR-0007 Revisi v0.2 (guard SSRF); ADR-0008 Revisi v0.2; API-SPEC §7.6 |
| SEC-14 | Selesai | ADR-0012 Revisi v0.2; ADR-0020 §1 (`TOTP_ENC_KEY`+`key_id`, UID terpisah) |
| SEC-15 | Selesai | ADR-0011/ADR-0017 Revisi v0.2 (/64, email tanpa teks bebas); API-SPEC P-05, §9 |
| SEC-16 | Selesai | API-SPEC P-06 (`code` = tanda anti-phishing) |
| SEC-17 | Selesai | API-SPEC §3.1 (Origin pada `tx`), O-21 (30/jam, audit) |
| SEC-18 | Selesai (OD-6 disetujui) | ADR-0012 Revisi v0.2; APR-0005 |
| BE-1 | Selesai | API-SPEC §7.7 (empat stream/counter, status lengkap, himpunan resync); ADR-0007 Revisi v0.2 |
| BE-2 | Selesai (fixture: **menunggu pembangkitan di S6**, prasyarat pembekuan) | API-SPEC §7.2 (kanonikalisasi 8 baris, V1–V13, kunci uji RFC 8032), §7.9 |
| BE-3 | Selesai | API-SPEC §4 (`details` objek), §4.1 (galat integrasi), §7.4 (tidak pernah 404 per pasangan), §7.5 |
| BE-4 | Selesai | ADR-0003 Revisi v0.2 (pemetaan endpoint → fungsi/peran, kebijakan outbox null-tenant) |
| BE-5 | Selesai | ADR-0016 Revisi v0.2 (tenants→orders; urutan lengkap) |
| BE-6 | Selesai | ADR-0016/ADR-0014 Revisi v0.2 (sapuan kedaluwarsa, cek ulang peran, expire pesanan tambahan dalam konfirmasi perpanjangan) |
| BE-7 | Selesai | ADR-0007 Revisi v0.2 (poller+lease, klaim `SKIP LOCKED NOT EXISTS`, head-of-line, `Retry-After`, LISTEN/NOTIFY syarat) |
| BE-8 | Selesai | ADR-0003/ADR-0017 Revisi v0.2 (koneksi otonom) |
| BE-9 | Selesai | ADR-0014 Revisi v0.2 (`clock_timestamp()`, `total_days`) |
| BE-10 | Selesai | API-SPEC §2 Idempotensi (publik, kunci hilang, in-flight, urutan vs PoW); C-15/C-16 ✱ |
| BE-11 | Selesai | API-SPEC §2 (tabel batas field, 413/415, CSRF dikecualikan), efek konfirmasi per jenis (§6) |
| BE-12 | Selesai | ARCHITECTURE §6.2 (koreksi siklus via port/event, SharedKernel) |
| BE-13 | Selesai | API-SPEC §7.5 (`systems` hanya sistem pemanggil), §7.6 (keaslian katalog), §7.9 (uji onboarding), §7.4 (kapasitas) |
| BE-14 | Selesai | ADR-0018 Revisi v0.2 (sekuens, penerimaan, prasyarat T-S5-01/02) |
| FE-1 | Selesai | API-SPEC §3.1 (XSRF segar pada L-01 dan endpoint sesi) |
| FE-2 | Selesai | ADR-0011 Revisi v0.2; API-SPEC P-05 |
| FE-3 | Selesai (angka p95 diverifikasi di S9) | ADR-0011/ADR-0009 Revisi v0.2 |
| FE-4 | Selesai | API-SPEC skema `MemberSummary`, `Invitation` (`rowVersion`) |
| FE-5 | Selesai | API-SPEC L-02/L-03 |
| FE-6 | Selesai | ADR-0001 Revisi v0.2; ARCHITECTURE §5 |
| FE-7 | Selesai | ADR-0009 Revisi v0.2 |
| FE-8 | Selesai | ADR-0009 Revisi v0.2 (CSP `style-src-attr`) |
| FE-9 | Selesai | API-SPEC L-01 (`color`, `icon`); S11 di dalam `tx` |
| FE-10 | Selesai | API-SPEC §4.1 (pemetaan klien), `ORDER_EXPIRED.details.reason` |
| FE-11 | Selesai | API-SPEC §2 Idempotensi sebelum konsumsi PoW |
| FE-12 | Selesai | API-SPEC katalog `action`; P-01 `auditActions`; P-01 di host Operator |
| OPS-1 | Selesai; **OD-4 diterima** | ADR-0019 §Ketersediaan; ARCHITECTURE §10.2, T-S5-06 |
| OPS-2 | Selesai | ADR-0013/ADR-0020 §4; ARCHITECTURE §9 |
| OPS-3 | Selesai (OD-5: kertas) | ADR-0020 §2 |
| OPS-4 | Selesai (OD-2: bucket GCS) | ADR-0020 §3; ARCHITECTURE §9 |
| OPS-5 | Selesai (OD-7: email saja, risiko diterima) | ARCHITECTURE §10.3, R-14 |
| OPS-6 | Selesai (OD-3: Gmail) | ADR-0010 Revisi v0.2 |
| OPS-7 | Selesai | ADR-0007 Revisi v0.2 |
| OPS-8 | Selesai (OD-9) | ADR-0019 runbook; ARCHITECTURE §9 |
| OPS-9 | Selesai | ADR-0019 §Staging; ARCHITECTURE §9 |
| OPS-10 | Selesai (OD-1: Caddy + sslip.io) | ADR-0019 §Domain/TLS |
| T-S5-06 | Selesai (hitungan dikoreksi; OD-4 diterima) | ARCHITECTURE §13 |
| T-S5-07 | Selesai (dimitigasi SEC-4) | ARCHITECTURE §13, ADR-0017 |
| T-S5-09 | Selesai | ARCHITECTURE §13 (SOP identitas ke S7; kontak Operator = konfigurasi) |
| T-S5-01..05, 08, 10 | Menunggu product-analyst | ARCHITECTURE §13 (tidak dicakup reviewer) |
| T-S5-11..13 (baru) | Menunggu product-analyst | ARCHITECTURE §13 (FR-045 change entry; NFR-018/019 pilot; peringatan senasib) |
| Pembekuan §7 (v0.3: syarat final §7.9.1 — dua implementasi independen, backend + security-engineer, fixture dibangkitkan dari RFC 8032, paling lambat sebelum kerja integrasi DMS) | **Menunggu** fixture penandatanganan dibangkitkan dan lulus V1–V13 pada dua implementasi independen (backend-engineer + security-engineer), review konsumen | API-SPEC §7.2/§7.9/§7.9.1; APR-0005 Conditions |

## 5. Verifikasi v0.2 → v0.3
Temuan verifikasi ulang (backend PASS; security, devops, frontend PASS WITH CHANGES). Semua perbaikan di bawah **Selesai** pada v0.3.

| ID | Status | Berkas / bagian |
|---|---|---|
| S-V1 | Selesai | ADR-0020 §1 (tanpa `secretAccessor` runtime; rahasia didorong skrip deploy pemilik; blok metadata server bila ada akses runtime; lingkup perlindungan jujur); ADR-0019 baris VM SA dan Secret Manager; ARCHITECTURE §9 diagram |
| S-V2 | Selesai (risiko diterima bersyarat) | ADR-0010 Revisi v0.3 (MFA akun, hapus-otomatis/filter Terkirim, hanya pengguna pilot dengan persetujuan); **gerbang keras** APR-0005 Conditions 7 (tidak ada penjualan komersial di Gmail pribadi/sslip.io; prasyarat M3) |
| S-V3 | Selesai | ADR-0020 §3 (retensi backup vs penghapusan PDP, `erasure_log` dijalankan ulang saat restore); ARCHITECTURE R-10 (lookalike host sslip.io) |
| F-V1 | Selesai | ADR-0006 (cookie `__Host-XSRF-TOKEN`, token terikat sesi HMAC, Origin persis); API-SPEC §3.1 dan A-06 |
| F-V2 | Selesai | ADR-0009 tabel host (`blob:` dihapus, Caddy); ADR-0001 tabel stack (zod dihapus) |
| O-V1 | Selesai | Uptime check Cloud Monitoring **wajib** dengan saluran email sendiri: ADR-0019 Revisi v0.3, ARCHITECTURE §10.3, R-14, T-S5-13, APR-0005 Conditions 9 |
| O-V2 | Selesai | ADR-0020 §1 (kunci privat `age` hanya terenkripsi at-rest di bundel escrow GCS, tidak pernah di VM) |
| O-V3 | Selesai | ADR-0019 Revisi v0.3 (token baca-saja GHCR didorong saat deploy; Artifact Registry `reader`) |
| O-V4 | Selesai | ADR-0019/ADR-0020 §3/ARCHITECTURE §9 (snapshot crash-consistent; dump logis jalur utama) |
| O-V5 | Selesai | ARCHITECTURE §4 diagram + tabel; ADR-0008, ADR-0009, ADR-0017, ADR-0019 (nginx → Caddy; `limit_req` dipindah ke aplikasi/firewall) |
| B-V1 | Selesai | API-SPEC §7.2 (`Content-Type` wajib diperiksa penerima, 415) |
| B-V2 | Selesai | API-SPEC §1 (total 68/25/9 terperinci), ARCHITECTURE §8; changelog v0.1 mempertahankan angka historis |
| B-V3 | Selesai (spot-check) | BE-12: ARCHITECTURE §6.2 (siklus via port/event, SharedKernel, Identity→Notifications); BE-13: API-SPEC §7.5/§7.6/§7.9 (+ ADR-0007 SSRF); BE-14: ADR-0018 Revisi v0.2 (sekuens, penerimaan, prasyarat) — lengkap |
| Pembekuan §7 | Menunggu pelaksanaan | API-SPEC §7.9.1; APR-0005 Conditions 8 |
