# ADR-0016: Konkurensi dan penjagaan invarian (slot, Super Admin, satu pesanan satu tenant)

| Field | Value |
|---|---|
| Status | Accepted — [APR-0005](../approvals/APR-0005.md) (2026-12-09) |
| Date | 2026-12-09 |
| Deciders | system-architect (persetujuan manusia: APR-0005) |
| Related | PRD FR-003, FR-031, FR-040, FR-043, NFR-013, G-02; SYSTEM-FLOW §5.3; ADR-0003, ADR-0007, ADR-0013 |

## Context
Invarian: **slot terpakai ≤ total slot**, **tenant punya ≥ 1 Super Admin portal aktif** (kecuali jalur pemulihan FR-045), **satu pesanan → paling banyak satu tenant**, nomor referensi pembayaran unik. Operasi yang bersamaan (undang, batal, kedaluwarsa, terima, hapus, aktifkan kembali, angkat/cabut Super Admin, konfirmasi slot) tidak boleh melanggarnya (uji N permintaan paralel).

## Options Considered
1. **Kunci baris tenant (`SELECT … FOR UPDATE` pada `tenants`) + constraint DB sebagai jaring pengaman** — operasi diserialkan per tenant; sederhana dan benar. *Dipilih.*
2. SERIALIZABLE isolation + retry — benar tetapi retry/serialization failure sulit diuji dan lebih mahal; dijadikan cadangan.
3. Penghitung slot terdenormalisasi dengan update atomik — rawan drift; ditolak (slot dihitung dari fakta).
4. Optimistic locking saja — tidak menjamin invarian agregat (jumlah) tanpa kunci.

## Decision
**Option 1.**
- **Perintah tenant yang mengubah agregat** (undang, kirim ulang, batal, terima, kedaluwarsa kosmetik, hapus, aktifkan kembali, tambah/cabut penugasan yang memengaruhi Super Admin, angkat/cabut Super Admin, konfirmasi pesanan tambahan) dijalankan di **satu transaksi** READ COMMITTED yang **pertama** mengambil `SELECT … FROM tenants WHERE id = :t FOR UPDATE`. Semua pemeriksaan (slot, Super Admin terakhir, status lisensi/hanya-baca, keunikan) dilakukan **setelah** kunci diperoleh.
- **Slot terpakai** dihitung dari fakta pada saat itu: `count(memberships active) + count(invitations pending WHERE expires_at > now()) + count(reactivations pending WHERE expires_at > now())` — stempel, bukan status job (ADR-0014).
- **Konfirmasi pesanan lisensi baru**: transaksi mengunci baris `orders` (`FOR UPDATE`); `status = pending` diperiksa; `payment_reference` dipasang pada tabel `payment_references` dengan **UNIQUE** (global); `tenants.source_order_id` **UNIQUE** → dua Operator bersamaan: satu menang, yang lain mendapat `ORDER_NOT_PENDING`/`PAYMENT_REFERENCE_USED`; tidak pernah dua tenant. Urutan kunci global: `orders` → `tenants` (tidak ada urutan terbalik, mencegah deadlock).
- **Constraint pelengkap** (jaring pengaman): `UNIQUE (tenant_id, account_id)` pada keanggotaan; indeks unik parsial `UNIQUE (tenant_id, lower(email)) WHERE status = 'pending'` pada undangan/aktivasi ulang; `UNIQUE (membership_id, system_id)` pada penugasan; indeks unik parsial satu pesanan perpanjangan tertunda per tenant (`WHERE type='renewal' AND status='pending'`, FR-007).
- **Super Admin terakhir**: pada hapus/cabut, hitung `count(is_super_admin AND status='active')` setelah kunci; tolak bila hasil akhir 0 (`LAST_SUPER_ADMIN`). Saling cabut bersamaan: yang kedua melihat satu Super Admin dan ditolak.
- **Versi sinkronisasi**: `sync_version` dinaikkan di dalam kunci tenant, sehingga urutan versi per (akun, tenant) selaras dengan urutan commit.
- **Idempotency-Key** pada POST pembuatan (pesanan, undangan, pesanan tambahan) menghindari ganda akibat retry klien: tabel `idempotency_keys` (prinsipal, kunci, hash permintaan, respons, 24 jam).
- **Optimistic concurrency** untuk konflik edit pengguna (ETag/`If-Match`, UI-UX §3.0.6 butir 5) menggunakan `row_version`.
- Waktu menahan kunci tenant dijaga singkat: tidak ada panggilan jaringan (email/HTTP) di dalam transaksi; efek samping lewat outbox/antrian.

## Consequences
### Positive
- Invarian dijamin oleh kunci + constraint; perilaku mudah diuji (N paralel).
### Negative / Trade-offs
- Seluruh perintah tulis satu tenant diserialkan (aman; throughput per tenant cukup karena tenant kecil, ≤ ~700 anggota).
### Follow-up Actions
- [ ] qa-engineer: uji konkurensi PRD NFR-013 menggunakan proses paralel nyata (bukan loop berurutan).

## Revisi v0.2 (BE-5, BE-6; menggantikan "Urutan kunci global: orders → tenants")
- **Urutan kunci tunggal: `tenants` dahulu, lalu `orders`** untuk semua jalur (O-15 konfirmasi, C-10/C-11 pesanan tenant). Konfirmasi pesanan lisensi baru (tenant belum ada): kunci baris `orders` saja, tenant dibuat di dalam transaksi yang sama (tak ada konflik karena tenant belum ada). Pesanan yang menyasar tenant ada: **mengambil `tenants` terlebih dahulu** (O-15 menemukan `tenant_id` dari pesanan dengan pembacaan tanpa kunci → kunci tenant → kunci order → periksa ulang status).
- Urutan lengkap bila beberapa objek: `tenants` (tenantId **menaik** untuk operasi multi-tenant seperti pemulihan akun) → `orders` → `memberships` (id menaik) → `accounts` (id menaik) → `audit_chain_heads` (urutan stream tetap: tenant, account, operator). Uji deadlock mengacak urutan operasi.
- **BE-6 (a)**: indeks unik parsial `status='pending'` tidak mengenal kedaluwarsa waktu; sebelum menyisipkan undangan/aktivasi ulang, transaksi **menyapu** baris `pending` milik email itu yang `expires_at <= clock_timestamp()` menjadi `expired` (di bawah kunci tenant). (b) **Peran aktor diperiksa ulang setelah kunci** (Super Admin yang dicabut bersamaan tidak boleh lolos). (c) Pesanan tambahan tertunda dikedaluwarsakan dalam transaksi konfirmasi perpanjangan (ADR-0014).

## Compliance / Verification
- Uji N=20 permintaan paralel untuk: slot terakhir, saling cabut Super Admin, dua konfirmasi, aktifkan kembali vs undang; hasil: tepat satu berhasil, invarian terjaga; uji deadlock (urutan kunci) di CI.
