> **Referensi format 1.x.** Untuk 2.3 gunakan [enam domain dan tiga dokumen perubahan](../Studio.md) serta [protokol aktif](../Context.md). Jumlah dokumen dan lokasi bukti lama hanya berlaku untuk proyek 1.x.

# Migrasi ID dokumentasi awal — versi historis 0.1.12

Berlaku untuk inisiasi baru. Paket hingga 0.1.11 memakai ID lama. Nomor saja ambigu tanpa versi/identitas topik: selalu cocokkan judul, lokasi dan versi sumber. Arsip ZIP/cache versi lama dan backup sebelum migrasi mempertahankan isi serta tautan historis; tidak dibuat alias template ganda yang membuat jumlah dokumen lebih dari 14.

| ID lama | ID baru | Template saat ini |
|---|---|---|
| 01 | 01 | [01 - Project Brief](<../Dokumentasi Awal/01 - Project Brief.md>) |
| 02 | 02 | [02 - Ringkasan Riset Pengguna](<../Dokumentasi Awal/02 - Ringkasan Riset Pengguna.md>) |
| 03 | 03 | [03 - Scope dan MVP](<../Dokumentasi Awal/03 - Scope dan MVP.md>) |
| 04 | 04 | [04 - PRD dan Spesifikasi Kebutuhan](<../Dokumentasi Awal/04 - PRD dan Spesifikasi Kebutuhan.md>) |
| 05 | 05 | [05 - Sitemap dan User Flow](<../Dokumentasi Awal/05 - Sitemap dan User Flow.md>) |
| 06 | 10 | [10 - Spesifikasi UX dan UI](<../Dokumentasi Awal/10 - Spesifikasi UX dan UI.md>) |
| 07 | 11 | [11 - Rencana Konten](<../Dokumentasi Awal/11 - Rencana Konten.md>) |
| 08 | 06 | [06 - Rancangan Teknis](<../Dokumentasi Awal/06 - Rancangan Teknis.md>) |
| 09 | 08 | [08 - Model Data dan Kamus Data](<../Dokumentasi Awal/08 - Model Data dan Kamus Data.md>) |
| 10 | 07 | [07 - Hak Akses dan Kebutuhan Keamanan](<../Dokumentasi Awal/07 - Hak Akses dan Kebutuhan Keamanan.md>) |
| 11 | 09 | [09 - Kontrak API dan Integrasi](<../Dokumentasi Awal/09 - Kontrak API dan Integrasi.md>) |
| 12 | 12 | [12 - Rencana Pengujian dan Kriteria Penerimaan](<../Dokumentasi Awal/12 - Rencana Pengujian dan Kriteria Penerimaan.md>) |
| 13 | 13 | [13 - Backlog dan Rencana Development](<../Dokumentasi Awal/13 - Backlog dan Rencana Development.md>) |
| 14 | 14 | [14 - Risiko Operasional dan Rencana Rilis](<../Dokumentasi Awal/14 - Risiko Operasional dan Rencana Rilis.md>) |

ID dokumen perubahan 01–07, kode keputusan, task, batch dan ID database tidak berubah. Proyek lama di luar sumber Genora tidak dimigrasikan otomatis. Jika migrasi proyek diotorisasi, inventarisasi rujukan lebih dahulu, cocokkan berdasarkan topik, ubah nama/tautan/metadata secara terkoordinasi, simpan peta serta riwayat, lalu periksa seluruh rujukan dan penunjuk aktif. Jangan melakukan penggantian angka global.

Urutan tetap iteratif, satu dokumen aktif pada tanya-jawab. Alur 05 ↔ rancangan teknis 06, kontrak 07 → 08 → 09, lalu finalisasi UX 10 dan konten 11. Keamanan, penerimaan, biaya dan risiko dipikirkan sejak awal; hasil uji dan rilis hanya dicatat setelah terjadi.
