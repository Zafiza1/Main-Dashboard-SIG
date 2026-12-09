# ADR-0002: Modular monolith (satu deployable, modul per bounded context)

| Field | Value |
|---|---|
| Status | Accepted — [APR-0005](../approvals/APR-0005.md) (2026-12-09) |
| Date | 2026-12-09 |
| Deciders | system-architect (persetujuan manusia: APR-0005) |
| Related | ADR-0001, ADR-0003, ADR-0007, DMS ADR-0002; PRD NFR-011, NFR-019, NFR-020 |

## Context
Domain EBP memiliki konteks yang jelas (lisensi, pesanan, identitas, keanggotaan, integrasi, audit) tetapi transaksi lintas konteks bersifat atomik (mis. konfirmasi pesanan membuat tenant + lisensi + keanggotaan + penugasan + token aktivasi + audit + outbox dalam satu transaksi; SYSTEM-FLOW §2). Skala: puluhan hingga ratusan tenant, ≤50 req/detik. Tim kecil, tanpa biaya infrastruktur tambahan.

## Options Considered
### Option 1: Modular monolith (satu aplikasi Laravel, modul dengan batas ketat)
- Pros: transaksi ACID lintas modul tanpa saga; satu deployable/backup; konsisten dengan DMS/Asset_Tracker; invarian NFR-013 dijaga di satu basis data.
- Cons: disiplin batas modul harus ditegakkan (alat + review); deploy bersama.
### Option 2: Layanan terpisah (Identity, Licensing, Integration)
- Pros: skala dan deploy independen.
- Cons: konsistensi terdistribusi untuk invarian slot/Super Admin (NFR-013) menjadi saga; overhead operasional; tidak dibutuhkan pada skala ini; biaya server lebih tinggi.
### Option 3: Monolith tanpa batas modul
- Pros: tercepat di awal.
- Cons: ketergantungan silang tak terkendali; sulit diuji isolasi tenant; sulit dipecah nanti.

## Decision
**Option 1.** Satu aplikasi Laravel; modul di `app/Domain/<Modul>` dengan lapisan `Http → Application → Domain → Infrastructure`. Aturan:
1. Modul hanya memanggil modul lain lewat **Application Service/Interface publik** modul itu dan **domain event**; tidak boleh mengakses Model/tabel modul lain (ditegakkan `deptrac` di CI).
2. Event domain dipublikasikan **di dalam transaksi** dan ditulis ke outbox/audit pada transaksi yang sama (ADR-0007, ADR-0013).
3. Tiga "area" (Console/Portal, Operator, Integrasi) adalah **grup rute + middleware + koneksi DB** yang berbeda, bukan deployable berbeda (ADR-0003, ADR-0009). Worker antrian dan penjadwal adalah **proses terpisah dari image yang sama**.
4. Daftar modul: lihat ARCHITECTURE §6.

## Consequences
### Positive
- Invarian slot/Super Admin/1-pesanan-1-tenant dijaga oleh transaksi lokal (ADR-0016).
- Pemecahan modul menjadi layanan kelak dimungkinkan karena antarmuka publik dan event sudah eksplisit.
### Negative / Trade-offs
- Satu kegagalan deploy memengaruhi semua area; mitigasi: worker terpisah, health/readiness, rollback image.
### Follow-up Actions
- [ ] Konfigurasi `deptrac` dan uji arsitektur pada scaffold.

## Compliance / Verification
- `deptrac` gagal bila ada dependensi terlarang; review PR memeriksa akses lintas modul.
