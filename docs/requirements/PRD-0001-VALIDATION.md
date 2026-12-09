# Requirement Validation Report: PRD-0001

| Field | Value |
|---|---|
| Artifact | [PRD-0001](PRD-0001.md) v0.1 → v0.5 |
| Skill | `skills/product/requirement-validation` |
| Date | 2026-12-09 |
| Author (PRD) | product-analyst |
| Reviewers (independent) | system-architect, security-engineer, qa-engineer |

## 1. Verdicts on v0.1
| Reviewer | Verdict | Blockers | Major | Minor |
|---|---|---|---|---|
| system-architect | PASS WITH CHANGES | 2 | 6 | 3 |
| security-engineer | PASS WITH CHANGES | 4 | 7 | 4 |
| qa-engineer | PASS WITH CHANGES | 4 | 12 | 8 |

## 2. Blockers and dispositions
| # | Source | Finding | Disposition in v0.2 |
|---|---|---|---|
| B1 | Architect 1, Security 1 | FR-023: who holds and verifies the shared credential; systems as credential-harvesting points; behaviour when EBP is unreachable; revocation latency | **Fixed** — FR-023 (only EBP verifies; systems never store/hash/log passwords; fail closed); NFR-021 (≤60 s propagation); NFR-003 shared counter; mechanism → ADR at S5 |
| B2 | Architect 2, QA 1 | FR-010 blocked renewal, password reset and user removal while read-only; "write" undefined for systems | **Fixed** — FR-010 allow-list and deny-list; FR-053 enforcement from expiry timestamp. Removal during read-only and Driver app behaviour → **user decision** (OQ-02b, OQ-08) |
| B3 | Security 2 | Session revocation had no latency or scope | **Fixed** — NFR-021; FR-024/037/038/039 scenarios with ≤60 s |
| B4 | Security 3, QA 3 | License code in email was undefined / tenant-wide secret | **Fixed** — FR-032: code is per invitation, single-use, bound to the invited email, 72 h; server-side verification and uniform errors in FR-033. Keeps the user's decision (code + link in email, pre-filled) |
| B5 | Security 4 | No MFA; Operator privilege unchecked | **Fixed** — FR-026 (MFA Operator mandatory; Super Admin provisional → OQ-09), FR-013/014 (Operator accounts out-of-band, separate area, price list), FR-003 unique payment reference, FR-042 Operator audit, §5.1 no impersonation |
| B6 | QA 2 | FR-007 renewal start date ambiguous | **Fixed** — §7.0 date rules; renewal starts the day after expiry; boundary scenarios added |
| B7 | QA 4 | OQ-02/03/04 due before approval but open | **Open → user** — affected FRs marked *provisional*; APR-0002 cannot be approved until OQ-02..09 are answered |

## 3. Major / minor findings and dispositions
| Source | Finding | Disposition |
|---|---|---|
| Architect 3, QA 11 | Super Admin sees all systems but needs an assignment to log in; relation to DMS "Super Admin" role | Fixed provisionally — FR-021 auto-assignment as Super Admin role (OQ-06) |
| Architect 4, Security 14, QA 13 | FR-052 delivery semantics | Fixed — idempotent, ordered by version, retry ≤24 h, dead-letter alert, full resync, scenarios |
| Architect 5 | How systems learn license state | Fixed — FR-053 (expiry date pushed, enforced locally, fail to read-only after 24 h stale) |
| Architect 6, Security 9 | Integration contract & machine auth underspecified | Fixed — FR-050 catalog change handling, FR-051 payload & source of truth, FR-054 per-system credential, rotation, tenant scope, versioning, contract tests |
| Architect 7 | DMS single-tenant; migration of existing data | Fixed — FR-062 (isolation in systems); FR-063 migration later removed in v0.3 (DMS data is dummy, OQ-07); risk raised to High |
| Architect 8, QA 9 | Concurrency scope | Fixed — NFR-013 covers all slot/Super Admin events; parallel scenarios in FR-003/031/033/034/040 |
| Architect 9, QA 5 | Prorata day count, rounding, leap year, price date | Fixed — FR-008 (inclusive days, term-length divisor, ceil once on total, cap, price locked at request) + scenarios |
| Security 5, Architect 10 | Public form abuse | Fixed — NFR-022, FR-002 order expiry & non-disclosure |
| Security 6 | Account enumeration; FR-061 leaked other tenant | Fixed — FR-020, FR-024, FR-033, FR-061 uniform responses |
| Security 7 | Rate limits incomplete, lockout DoS | Fixed — NFR-003 |
| Security 8 | Token hygiene | Fixed — NFR-004, FR-004 resend invalidates old link. Activation/invite stays 72 h (user decision) instead of the suggested ≤24 h — accepted residual risk, mitigated by single-use + email binding |
| Security 10, QA 12 | Audit scope | Fixed — FR-042 event list, fields, tamper-evident (NFR-007), log separation, scenario outline |
| Security 11, Architect 10 | UU PDP vs permanent history | Fixed — NFR-008 inventory, retention + anonymisation preserving history, breach procedure, encryption. Retention periods themselves → S7 |
| Security 12 | Defence-in-depth tenant isolation | Fixed — NFR-005 |
| Security 13 | Privilege escalation via Super Admin promotion / email change | Fixed — FR-040 re-auth + notify, FR-025 |
| Security 15 | Session & web hardening, open redirect | Fixed — FR-027, NFR-006, FR-022 |
| QA 6, 7, 14 | Expiry, 72 h, activation boundaries incl. UTC | Fixed — scenarios in FR-004/010/035 |
| QA 8, 16, 20 | Slot boundary, duplicate invites, cancel edge cases, assignment negatives | Fixed — FR-030/031/034/036/038 scenarios |
| QA 10 | Permission-denial scenarios | Fixed — FR-003/013/014/030/042/060 |
| QA 15 | FR-041 API & Driver-to-web | Fixed |
| QA 17, 18, 19, 21 | FR-001 boundaries, FR-024 split, NFR-002/003 tests, FR-025 | Fixed |
| QA 22 | NFR measurability | Fixed — load profile, business hours, "terkirim" definition, Verification column |
| QA 23 | Goal traceability | Fixed — "Traced to" column; G-09, G-10 added; US-17 → Must |
| QA 24 | Brief stale line / example date | Noted in PRD change log (no change to approved brief) |
| Architect 11 | Missing: operator bootstrap, unpaid orders, duplicate/concurrent orders, sessions, sync monitoring, migration | Fixed — FR-002/007/014/027/052/063 |

## 4. Checklist (requirement-validation)
- [x] Every goal traces to ≥1 requirement (§3 "Traced to").
- [x] Every FR has acceptance criteria (46 FRs, FR-001…FR-062, all with Gherkin); every NFR has a verification method.
- [x] Contradictions resolved (FR-010 vs FR-005/007/024; FR-021 vs FR-023; FR-052 premise) or escalated as open questions.
- [x] Feasibility risks noted with owners (§12; DMS multi-tenant risk High).
- [x] Open questions OQ-02..09 answered by the user (2026-12-09) → applied in v0.3.

## 5. v0.3 changes from user answers (focused re-review scope)
| OQ | Answer | Requirements changed |
|---|---|---|
| 02 | No grace period | FR-010 (confirmed) |
| 02b | Strict read-only — no user removal while expired | FR-010 allow-list narrowed; accepted risk in §12 (reverses reviewer suggestion B2) |
| 03 | One email may belong to several tenants | FR-061 replaced; new FR-028; FR-020/023/024/025/030/033/039 adjusted |
| 04 | Reactivate old account | New FR-043 |
| 05 | Users must see when the license ends | FR-012 → Must, in-portal warning for all users |
| 06 | Super Admin auto-role in each system | FR-021 confirmed |
| 07 | Existing DMS data is dummy | FR-063 removed |
| 08 | Driver/Helper app not bound to license | FR-010, FR-053 exclusion |
| 09 | MFA mandatory for Super Admin | FR-026 confirmed |

## 6. Re-review of v0.3 (focused on changed requirements)
| Reviewer | Verdict | v0.1 blockers | New findings |
|---|---|---|---|
| system-architect | PASS WITH CHANGES | All resolved | 3 major, 2 minor |
| security-engineer | PASS WITH CHANGES | — | 5 major, 1 minor |
| qa-engineer | PASS WITH CHANGES | All resolved (B1–B7) | 6 major, 3 minor |

| Finding | Disposition in v0.4 |
|---|---|
| Tenant selection at system login; token/tenant binding (Arch 1–2, Sec 3) | Fixed — FR-023 (picker in EBP after valid credentials, one tenant per verification, token bound to account+tenant+system), FR-028 (explicit tenant per request, checks on current tenant), NFR-021 per (account, tenant) |
| DMS web vs app enforcement (Arch 3, Sec 6) | Fixed — new FR-055 (separate credentials/endpoints, tenant-bound, rate-limited, audited) |
| Email change leak & takeover path (Sec 4, QA 4, Arch 4) | Fixed — FR-025: only the account holder changes their own email; Super Admin cannot |
| Invite acceptance by existing account (Sec 1) | Fixed — FR-033 uniform initial page, acceptance only by session with the invited email |
| Reactivation consent & gaps (Sec 2, QA 5) | Fixed — FR-043 (account-id match, consent with authentication, slot while pending, 72 h expiry returns slot, no old assignments/Super Admin, concurrency). **Kept 72 h** instead of the suggested ≤24 h to stay consistent with the user's 3-day invitation decision; mitigated by single-use + email binding |
| Tenant-scoped audit/profile (Sec 5, Arch 4) | Fixed — FR-020, FR-039, FR-042 (account-level log for owner only) |
| Sync key (Arch 5) | Fixed — FR-051/052 key = (account id, tenant id) |
| FR-012 off-by-one (QA 1) | Fixed — §7.0 day-count rule; warning from 2027-12-01; boundary, email outline, post-renewal scenarios |
| FR-010 allow-list incomplete (QA 2) | Fixed — allow/deny list extended; **Operator emergency deactivation (Sec note) → OQ-10** and **Driver/Helper master data → OQ-11**, both provisional pending the user |
| Pending add-on orders at expiry/renewal (QA 3) | Fixed — §7.0 rule + FR-007 scenario |
| FR-028 missing cases (QA 6) | Fixed — zero memberships, privilege bleed, two tabs |
| FR-039/040 wording, FR-053 boundary, traceability, ordering, FR-063 row (QA 7–9, Arch 4) | Fixed |

## 7. Result
**PASSED — ready for APR-0002.** OQ-10 and OQ-11 were answered as in the provisional text (v0.5), so FR-010 kept its wording; scenarios for both were added. All blockers from v0.1 are resolved and confirmed by the three reviewers; all v0.3 re-review findings are addressed in v0.4. If the user's answers to OQ-10/11 differ from the provisional text, only FR-010 changes and no further review is needed beyond a QA check of its scenarios.
