---
tags:
  - web-development
  - dokumentasi
jenis: panduan-template
document_id: "07"
legacy_document_id: "10"
dibuat: 2026-09-17
---
> **Referensi format 1.x.** Untuk 2.3 gunakan [enam domain dan tiga dokumen perubahan](../Studio.md) serta [protokol aktif](../Context.md). Jumlah dokumen dan lokasi bukti lama hanya berlaku untuk proyek 1.x.


# Matriks Hak Akses dan Kebutuhan Keamanan

> Catatan ini adalah panduan dan template yang disarankan, bukan dokumen proyek yang sudah diisi atau kewajiban universal industri. Peran dapat dirangkap pada tim kecil.

## Tujuan

Menentukan batas tindakan dan perlindungan data sejak desain.

## Kapan diperlukan dan dibuat

- **Kebutuhan:** Jika ada akun, peran, data sensitif, atau akses layanan eksternal.
- **Waktu:** Rancang dasar sebelum fitur terkait; tinjau ketika peran, data, dan integrasi berubah.
- **Penanggung jawab:** Developer bersama pemilik produk/data; ahli keamanan jika risikonya membutuhkan.

## Posisi pembahasan

Rinci kontrak identitas, akses dan keamanan sebelum 08 dan 09. Keamanan sudah dipertimbangkan sejak 01–04 dan checkpoint 06; jangan menunggu sesi ini untuk mengenali risiko.

Ikuti [urutan dan checklist inisiasi](<00 - Panduan Dokumentasi Awal.md>); ID baru berlaku untuk inisiasi berikutnya.

Draf awal boleh disusun sebelum seluruh keputusan tersedia. Untuk menutup review/finalisasi, periksa prasyarat substansi dokumen ini pada [panduan inisiasi](<00 - Panduan Dokumentasi Awal.md>); tandai ketergantungan yang belum jelas dan lanjutkan bagian independen.

Isi bagian berikut dengan rancangan konkret sesuai kebutuhan proyek; ikuti [protokol rancangan dan review](<../Rules/07 - Rancangan dan Review Inisiasi.md>) untuk menilai usulan, risiko dan ketidakpastian.

## Isi minimum / template

- **Peran pengguna:** [isi sesuai proyek]
- **Objek data dan kepemilikan:** [isi sesuai proyek]
- **Izin melihat, membuat, mengubah, menyetujui, menghapus:** [isi sesuai proyek]
- **Batas organisasi/akun:** [isi sesuai proyek]
- **Data sensitif dan pengelolaan rahasia:** [isi sesuai proyek]
- **Ancaman utama serta mitigasi:** [isi sesuai proyek]
- **Skenario uji penolakan akses:** [isi sesuai proyek]

## Kebutuhan penjelasan lebih rinci

Identifikasi topik, fungsi rincian, cakupan serta rujukan sumbernya. Pilih subbagian pada dokumen ini atau subdokumen bila cukup luas; hindari salinan informasi paralel. Jika tidak ada kebutuhan tambahan, jelaskan alasannya berdasarkan proyek. Bagian ini harus diisi saat menyusun dokumen nyata, bukan dibiarkan sebagai petunjuk template.

## Checklist review per item

Baris berikut kerangka, bukan keputusan atau bukti proyek. Ganti dengan item rancangan nyata, tambahkan ID stabil berikutnya sesuai kebutuhan dan ikuti [syarat review](<../Rules/07 - Rancangan dan Review Inisiasi.md>).

| ID | Topik/pertanyaan dan jenis item | Rujukan rancangan | Status review | Syarat penutupan | Hasil/rujukan keputusan atau bukti |
|---|---|---|---|---|---|
| INIT-07-R001 | [topik nyata; keputusan/fakta/pengujian] | [bagian pemilik usulan konkret] | belum direview | [keputusan atau bukti spesifik serta pembaruan sumber yang diperlukan] | [isi setelah review; jangan mengarang hasil] |

Opsi, verifikasi fakta/pengujian, dan pembaruan setelah review mengikuti protokol yang ditautkan di atas.

## Contoh singkat

Anggota membaca pengajuan sendiri. Mengganti ID pada URL tidak boleh memberi akses ke pengajuan orang lain.

## Kapan cukup siap

Batas izin dapat diuji dan ditegakkan pada lapisan yang dipercaya; tidak hanya menyembunyikan tombol.

## Hubungan dengan catatan lain

- [08 - Model Data dan Kamus Data](<08 - Model Data dan Kamus Data.md>)
- [12 - Rencana Pengujian dan Kriteria Penerimaan](<12 - Rencana Pengujian dan Kriteria Penerimaan.md>)
- [00 - Indeks Dokumentasi Development Web](<../00 - Indeks Dokumentasi Development Web.md>)

## Rujukan

[Rujukan praktik terkait](https://cheatsheetseries.owasp.org/cheatsheets/Threat_Modeling_Cheat_Sheet.html). Rujukan mendukung prinsip terkait, bukan menetapkan seluruh template di atas sebagai format wajib.
