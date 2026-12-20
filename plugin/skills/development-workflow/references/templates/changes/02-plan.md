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

## Fase dan keterkaitan

Tautkan tujuan, batas, prasyarat, dampak, hasil dan syarat lanjut per milestone sesuai [Rules 02](<../../Rules/02 - Perencanaan Task dan Step.md>). Rujuk peta alur dan data. Gunakan ID aktif yang sama pada diagram dan uraian dalam urutan dependensi.

## Task dan langkah

- T01 — Rujuk kebutuhan, kriteria, layar atau operasi, target dan dependensi dari Delivery. Gunakan `criterionIds` dan `relatedIds` untuk penelusuran dua arah.
  1. Tentukan komponen dan kontrak yang berubah.
  2. Terapkan perubahan serta tes regresi yang diperlukan.

## Strategi validasi

Tentukan kasus uji, cakupan batch, perintah, target, integrasi, kondisi gagal, regresi, kriteria lulus dan bukti yang akan dikumpulkan. Untuk penggantian, catat [sumber lama, pemakai, pengganti dan tes](../../Replacement.md) pada task terkait. Rencanakan peralihan dan pembersihan setelah pengganti teruji.

## Rollback

Tentukan pemicu, langkah pemulihan dan cara memeriksa hasilnya.
