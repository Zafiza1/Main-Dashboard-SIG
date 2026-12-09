# ADR-0013: Log audit append-only dan tamper-evident (hash chain + segel bertanda tangan)

| Field | Value |
|---|---|
| Status | Accepted — [APR-0005](../approvals/APR-0005.md) (2026-12-09) |
| Date | 2026-12-09 |
| Deciders | system-architect (persetujuan manusia: APR-0005, area Security) |
| Related | PRD FR-039, FR-042, FR-044, NFR-007, NFR-008, G-07; SYSTEM-FLOW CR-04; ADR-0003, ADR-0016 |

## Context
Audit harus append-only, tamper-evident (hash chain atau setara), retensi ≥ 5 tahun, dalam tiga cakupan: **tenant** (Super Admin melihat tenantnya), **Operator** (terpisah), **akun** (hanya pemilik; FR-044). Entri: pelaku, waktu WIB, tenant, aksi, objek, nilai lama/baru, IP, user agent; tanpa password/token. Riwayat pengguna terhapus tidak boleh hilang (G-07) sementara NFR-008 mewajibkan anonimisasi setelah retensi tanpa merusak referensi riwayat.

## Options Considered
### Option 1: Tabel biasa + trigger larangan UPDATE/DELETE
- Cons: administrator DB masih dapat mengubah tanpa terdeteksi.
### Option 2: Hash chain per aliran + segel bertanda tangan yang diekspor ke penyimpanan terpisah
- Pros: perubahan/penghapusan/penyisipan terdeteksi; segel di luar jangkauan DB; gratis.
### Option 3: Layanan ledger eksternal / blockchain
- Cons: berbayar/berlebihan.

## Decision
**Option 2**, plus kontrol Option 1.

1. **Tiga keluarga tabel** dengan struktur sama: `tenant_audit_entries` (RLS per tenant, ADR-0003), `operator_audit_entries`, `account_audit_entries`. Peristiwa yang menyentuh dua cakupan (mis. Operator menonaktifkan akun — audit Operator **dan** audit tenant terkait; FR-010/045) menulis **dua entri** dalam transaksi yang sama.
2. **Append-only**: peran aplikasi hanya `INSERT`/`SELECT`; trigger `BEFORE UPDATE OR DELETE OR TRUNCATE` melempar galat (kecuali fungsi redaksi retensi, poin 6, yang dimiliki peran terpisah).
3. **Hash chain per aliran** (`stream` = `tenant:{id}`, `account:{id}`, `operator`, dan `anon:{0..15}` untuk login gagal pada email tak dikenal, dipilih dari hash IP): `entry_hash = SHA-256(prev_hash ‖ canonical(metadata) ‖ payload_digest)`. `audit_chain_heads(stream, last_seq, last_hash)` dikunci `FOR UPDATE` di **transaksi bisnis yang sama** (tenant sudah diserialkan oleh ADR-0016, jadi tidak menambah kontensi berarti).
4. **Metadata vs muatan**: `audit_entries` memuat `seq`, `occurred_at` (UTC; tampil WIB), `actor_*` (id + label nama saat itu), `tenant_id`, `action`, `object_type/id`, `ip`, `user_agent`, `payload_digest` (SHA-256 dari JSON kanonis muatan), `prev_hash`, `entry_hash`. Muatan (nilai lama/baru, mungkin memuat email/nama) disimpan di `audit_payloads(entry_id, payload jsonb)`. **Tidak pernah** memuat password, token, rahasia TOTP, atau kode pemulihan (daftar field terlarang ditegakkan oleh pembuat entri dan uji).
5. **Segel (seal)**: penjadwal tiap **10 menit** menghitung digest atas seluruh `last_hash` aliran yang berubah, menandatanganinya dengan **kunci audit Ed25519** (berkas rahasia terpisah dari kunci integrasi, tidak dapat dibaca peran DB) dan menulis `audit_seals` serta **mengekspornya sebagai berkas append-only** ke penyimpanan terpisah dari DB (volume/host cadangan; bila memakai MinIO self-hosted, aktifkan *object lock*). Pekerjaan malam `audit:verify` menghitung ulang seluruh rantai dan membandingkan dengan segel; ketidakcocokan → peringatan kritis.
6. **Retensi dan anonimisasi (NFR-008)**: entri disimpan ≥ 5 tahun. Setelah masa retensi, **hanya `audit_payloads`** dan label pelaku dapat diredaksi (fungsi `SECURITY DEFINER` khusus, tercatat di audit Operator); rantai tetap valid karena hash mencakup `payload_digest`, bukan isi muatan. Entri yang diredaksi ditandai `redacted_at` dan verifikator melewati pencocokan digest muatan untuknya.
7. **Visibilitas**: Super Admin: `tenant_audit_entries` tenantnya saja (termasuk entri pengguna yang sudah dihapus, **hanya** untuk tenantnya; FR-039); Operator: `operator_audit_entries`; pemilik akun: `account_audit_entries` miliknya (FR-044), termasuk login gagal dengan waktu dan IP (PRD v1.2). Peristiwa akun (ganti password, MFA, login gagal) muncul di log tenant hanya bila terjadi dalam konteks tenant itu.
8. **Panggilan API integrasi** (FR-042): setiap panggilan mutasi/penting (`system-login/token`, perubahan katalog, kegagalan klien) diaudit per kejadian; polling berfrekuensi tinggi (`license-status`, `sessions/check`) diaudit sebagai **ringkasan per sistem per menit** (jumlah, jumlah gagal) agar volume wajar — lihat T-S5-04 untuk konfirmasi produk.

## Consequences
### Positive
- Modifikasi diam-diam terdeteksi walaupun oleh admin DB (segel di luar DB); anonimisasi PDP tanpa merusak rantai.
### Negative / Trade-offs
- Penulisan audit menambah satu kunci baris dan satu hash per aksi; ekspor segel butuh penyimpanan kedua.
- Rantai per aliran memerlukan transaksi serial per aliran (sudah terjadi per tenant).
### Follow-up Actions
- [ ] database-engineer: skema, trigger, fungsi redaksi (S6).
- [ ] devops-engineer: lokasi penyimpanan segel terpisah (zero-cost: volume/host kedua atau MinIO).

## Revisi v0.2 (SEC-12, OPS-2)
- **SEC-12**: `audit_chain_heads` dan tabel entri **tidak dapat ditulis langsung** oleh peran aplikasi; satu-satunya jalur adalah fungsi `SECURITY DEFINER audit_append(stream, metadata, payload)` (pemilik `ebp_migrator`) yang mengunci kepala, menghitung hash, menyisipkan entri + muatan, dan memperbarui kepala secara atomik; peran aplikasi hanya `EXECUTE` fungsi itu dan `SELECT` pada entri yang diizinkan RLS.
- **Segel membawa** `(stream, last_seq, last_hash)` per aliran yang berubah (bukan hanya digest gabungan) sehingga satu aliran dapat diverifikasi sendiri dan penghapusan ekor terdeteksi (`last_seq` turun).
- **`payload_digest` tidak lagi SHA-256 polos**: `HMAC-SHA256(kunci_digest, salt_entri ‖ canonical(payload))` dengan **salt per entri** disimpan bersama metadata (di luar `audit_payloads`); redaksi retensi menghapus muatan tetapi digest tetap memverifikasi rantai, dan payload bernilai rendah-entropi (mis. nama) tidak dapat dibongkar lewat tebakan digest.
- **OPS-2**: segel diekspor ke bucket `audit-seals` terpisah (retention terkunci, akun write-only); penanda tangan di kontainer/UID terpisah; cakupan perlindungan dinyatakan jujur di ADR-0020 §4.

## Compliance / Verification
- Uji integritas NFR-007: ubah satu baris langsung di DB → `audit:verify` gagal; hapus baris tengah → gagal; segel tidak cocok → peringatan; redaksi muatan → verifikasi tetap lulus.
