---
tags:
  - web-development
  - dokumentasi
jenis: panduan-template
document_id: "12"
legacy_document_id: "12"
dibuat: 2026-09-17
---
> **Referensi format 1.x.** Untuk 2.3 gunakan [enam domain dan tiga dokumen perubahan](../Studio.md) serta [protokol aktif](../Context.md). Jumlah dokumen dan lokasi bukti lama hanya berlaku untuk proyek 1.x.


# Test Plan dan Kriteria Penerimaan

> Catatan ini adalah panduan dan template yang disarankan, bukan dokumen proyek yang sudah diisi atau kewajiban universal industri. Peran dapat dirangkap pada tim kecil.

## Tujuan

Menentukan perilaku yang diterima, cara pembuktian, serta bukti hasilnya.

## Kapan diperlukan dan dibuat

- **Kebutuhan:** Semua proyek; kedalaman sesuai risiko.
- **Waktu:** Strategi awal dan rujukan kriteria fitur sebelum implementasi; skenario dan hasil berkembang selama pengerjaan.
- **Penanggung jawab:** Developer/penguji bersama penanggung jawab produk.

Jika memakai paket perubahan, simpan skenario khusus dan hasil batch pada dokumen 06 perubahan. Catatan sistem ini menyimpan strategi umum dan tautan bukti, bukan salinan hasil eksekusi.

## Posisi pembahasan

Perinci strategi pembuktian setelah kebutuhan/kontrak dan UX cukup jelas, sebelum rencana pelaksanaan 13/14. Kriteria keberhasilan/penerimaan telah dipikirkan sejak 01/04; hasil uji baru dicatat setelah pengujian nyata.

Ikuti [urutan dan checklist inisiasi](<00 - Panduan Dokumentasi Awal.md>); ID baru berlaku untuk inisiasi berikutnya.

Draf awal boleh disusun sebelum seluruh keputusan tersedia. Untuk menutup review/finalisasi, periksa prasyarat substansi dokumen ini pada [panduan inisiasi](<00 - Panduan Dokumentasi Awal.md>); tandai ketergantungan yang belum jelas dan lanjutkan bagian independen.

Isi bagian berikut dengan rancangan konkret sesuai kebutuhan proyek; ikuti [protokol rancangan dan review](<../Rules/07 - Rancangan dan Review Inisiasi.md>) untuk menilai usulan, risiko dan ketidakpastian.

## Isi minimum / template

- **Tautan/ID kriteria penerimaan pada PRD atau spesifikasi:** [tautkan sumber utama; jangan salin sebagai versi terpisah]
- **Risiko yang menjadi prioritas pengujian:** [isi sesuai proyek]
- **Skenario normal, gagal, dan hak akses:** [isi sesuai proyek]
- **Unit, integrasi, dan end-to-end sesuai kebutuhan:** [isi sesuai proyek]
- **Perangkat/browser sasaran:** [isi sesuai proyek]
- **Data serta lingkungan pengujian:** [isi sesuai proyek]
- **Hasil, temuan, dan masalah tersisa:** [tautkan catatan validasi perubahan jika tersedia; isi langsung hanya jika belum ada sumber tersebut]
- **Syarat kelayakan rilis:** [isi sesuai proyek]

## Kebutuhan penjelasan lebih rinci

Identifikasi topik, fungsi rincian, cakupan serta rujukan sumbernya. Pilih subbagian pada dokumen ini atau subdokumen bila cukup luas; hindari salinan informasi paralel. Jika tidak ada kebutuhan tambahan, jelaskan alasannya berdasarkan proyek. Bagian ini harus diisi saat menyusun dokumen nyata, bukan dibiarkan sebagai petunjuk template.

## Checklist review per item

Baris berikut kerangka, bukan keputusan atau bukti proyek. Ganti dengan item rancangan nyata, tambahkan ID stabil berikutnya sesuai kebutuhan dan ikuti [syarat review](<../Rules/07 - Rancangan dan Review Inisiasi.md>).

| ID | Topik/pertanyaan dan jenis item | Rujukan rancangan | Status review | Syarat penutupan | Hasil/rujukan keputusan atau bukti |
|---|---|---|---|---|---|
| INIT-12-R001 | [topik nyata; keputusan/fakta/pengujian] | [bagian pemilik usulan konkret] | belum direview | [keputusan atau bukti spesifik serta pembaruan sumber yang diperlukan] | [isi setelah review; jangan mengarang hasil] |

Opsi, verifikasi fakta/pengujian, dan pembaruan setelah review mengikuti protokol yang ditautkan di atas.

## Contoh singkat

Kriteria: peminjaman tidak melebihi stok. Pengujian: kirim dua permintaan bersamaan untuk unit terakhir dan periksa hasil serta data.

## Kapan cukup siap

Sebelum coding, perilaku yang diharapkan jelas. Sebelum rilis, bukti pengujian memadai dan masalah penting terselesaikan.

## Hubungan dengan catatan lain

- [04 - PRD dan Spesifikasi Kebutuhan](<04 - PRD dan Spesifikasi Kebutuhan.md>)
- [14 - Risiko Operasional dan Rencana Rilis](<14 - Risiko Operasional dan Rencana Rilis.md>)
- [00 - Indeks Dokumentasi Development Web](<../00 - Indeks Dokumentasi Development Web.md>)

## Rujukan

[Rujukan praktik terkait](https://dora.dev/capabilities/test-automation/). Rujukan mendukung prinsip terkait, bukan menetapkan seluruh template di atas sebagai format wajib.
