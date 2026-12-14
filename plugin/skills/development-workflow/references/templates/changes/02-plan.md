# Rencana pengerjaan

~~~mermaid
flowchart TD
  A["Kriteria disepakati"] --> B["T01 · Terapkan seluruh langkah"]
  B --> C["Validasi satu batch"]
  C -->|Ada kegagalan| D["Perbaiki seluruh temuan yang dapat ditangani"]
  D --> C
  C -->|Sesuai| E["Review dan bukti"]
  C -->|Terhambat| F["Catat batas dan tindak lanjut"]
~~~

## Rancangan solusi

Rujuk [Proposal](01-proposal.md). Catat alternatif, alasan pilihan, alur layar, kontrak, dependensi dan migrasi sesuai lingkup.

## Task dan langkah

- T01 — Isi ID kebutuhan, target, dependensi dan batas pekerjaan.
  1. Tentukan komponen dan kontrak yang berubah.
  2. Terapkan perubahan serta tes regresi yang diperlukan.

## Strategi validasi

Tentukan cakupan batch, perintah, lingkungan, kriteria lulus dan bukti yang akan dikumpulkan.

## Rollback

Tentukan pemicu, langkah pemulihan dan cara memeriksa hasilnya.
