---
tags:
  - web-development
  - dokumentasi
jenis: panduan-template
document_id: "08"
legacy_document_id: "09"
dibuat: 2026-09-17
---
> **Referensi format 1.x.** Untuk 2.3 gunakan [enam domain dan tiga dokumen perubahan](../Studio.md) serta [protokol aktif](../Context.md). Jumlah dokumen dan lokasi bukti lama hanya berlaku untuk proyek 1.x.


# Model Data / ERD dan Data Dictionary

> Catatan ini adalah panduan dan template yang disarankan, bukan dokumen proyek yang sudah diisi atau kewajiban universal industri. Peran dapat dirangkap pada tim kecil.

## Tujuan

Menyamakan arti, hubungan, dan aturan data agar implementasi konsisten.

## Kapan diperlukan dan dibuat

- **Kebutuhan:** Jika menyimpan data terstruktur.
- **Waktu:** Model inti sebelum implementasi penyimpanan; perubahan dicatat bersama migrasi fitur.
- **Penanggung jawab:** Developer/pengelola database bersama pemilik aturan bisnis.

## Posisi pembahasan

Bahas setelah batas identitas/izin 07, sebelum kontrak 09; selaraskan kepemilikan, persistensi dan batas akses. Kembali ke 07 bila temuan data mengubah izin.

Ikuti [urutan dan checklist inisiasi](<00 - Panduan Dokumentasi Awal.md>); ID baru berlaku untuk inisiasi berikutnya.

Draf awal boleh disusun sebelum seluruh keputusan tersedia. Untuk menutup review/finalisasi, periksa prasyarat substansi dokumen ini pada [panduan inisiasi](<00 - Panduan Dokumentasi Awal.md>); tandai ketergantungan yang belum jelas dan lanjutkan bagian independen.

Isi bagian berikut dengan rancangan konkret sesuai kebutuhan proyek; ikuti [protokol rancangan dan review](<../Rules/07 - Rancangan dan Review Inisiasi.md>) untuk menilai usulan, risiko dan ketidakpastian.

## Isi minimum / template

- **Entitas dan relasi:** [isi sesuai proyek]
- **Kunci utama dan relasi referensi:** [isi sesuai proyek]
- **Arti kolom, tipe, dan nilai yang diperbolehkan:** [isi sesuai proyek]
- **Keunikan dan aturan integritas:** [isi sesuai proyek]
- **Kepemilikan data:** [isi sesuai proyek]
- **Aturan perubahan, penghapusan, dan retensi:** [isi sesuai proyek]
- **Strategi migrasi jika ada data lama:** [isi sesuai proyek]

## Kebutuhan penjelasan lebih rinci

Identifikasi topik, fungsi rincian, cakupan serta rujukan sumbernya. Pilih subbagian pada dokumen ini atau subdokumen bila cukup luas; hindari salinan informasi paralel. Jika tidak ada kebutuhan tambahan, jelaskan alasannya berdasarkan proyek. Bagian ini harus diisi saat menyusun dokumen nyata, bukan dibiarkan sebagai petunjuk template.

## Checklist review per item

Baris berikut kerangka, bukan keputusan atau bukti proyek. Ganti dengan item rancangan nyata, tambahkan ID stabil berikutnya sesuai kebutuhan dan ikuti [syarat review](<../Rules/07 - Rancangan dan Review Inisiasi.md>).

| ID | Topik/pertanyaan dan jenis item | Rujukan rancangan | Status review | Syarat penutupan | Hasil/rujukan keputusan atau bukti |
|---|---|---|---|---|---|
| INIT-08-R001 | [topik nyata; keputusan/fakta/pengujian] | [bagian pemilik usulan konkret] | belum direview | [keputusan atau bukti spesifik serta pembaruan sumber yang diperlukan] | [isi setelah review; jangan mengarang hasil] |

Opsi, verifikasi fakta/pengujian, dan pembaruan setelah review mengikuti protokol yang ditautkan di atas.

## Contoh singkat

Pengajuan memiliki pemohon dan sejumlah detail alat. Jumlah setiap detail harus positif. Catat kapan stok dianggap terpakai.

## Kapan cukup siap

Relasi dan aturan penting jelas; perubahan tidak mengabaikan data yang sudah tersimpan.

## Hubungan dengan catatan lain

- [04 - PRD dan Spesifikasi Kebutuhan](<04 - PRD dan Spesifikasi Kebutuhan.md>)
- [07 - Hak Akses dan Kebutuhan Keamanan](<07 - Hak Akses dan Kebutuhan Keamanan.md>)
- [00 - Indeks Dokumentasi Development Web](<../00 - Indeks Dokumentasi Development Web.md>)

## Rujukan

[Rujukan praktik terkait](https://docs.aws.amazon.com/prescriptive-guidance/latest/architectural-decision-records/adr-process.html). Rujukan mendukung prinsip terkait, bukan menetapkan seluruh template di atas sebagai format wajib.
