---
tags: [web-development, dokumentasi-perubahan, template]
jenis: template
status_dokumen: draft
change_id: null
document: validation
revision: 1
updated: null
---
> **Referensi format 1.x.** Untuk 2.3 gunakan [enam domain dan tiga dokumen perubahan](../../Studio.md) serta [protokol aktif](../../Context.md). Jumlah dokumen dan lokasi bukti lama hanya berlaku untuk proyek 1.x.


# Skenario dan hasil validasi

Ikuti [04 - Batch Testing dan Perbaikan](<../../Rules/04 - Batch Testing dan Perbaikan.md>): eksekusi validasi setelah seluruh step task selesai; perbaiki seluruh kegagalan yang dapat ditangani sebelum batch ulang.

## Identitas

- ID / tautan brief perubahan: [tautkan dokumen 01 pada folder perubahan nyata]
- Pemilik dokumen: [isi hanya jika berbeda dari pemilik perubahan]

## Katalog skenario

| ID skenario | Task | Kriteria penerimaan (tautan/ID dokumen 02) | Skenario dan data uji | Hasil diharapkan |
|---|---|---|---|---|
| S01 | T01 | [AC-01] | [isi] | [isi] |

Cakup kondisi normal, gagal, hak akses, dan regresi yang relevan. Referensi kriteria tetap berada di dokumen 02.

## Diagnosis awal

[Jika dilakukan: tujuan, lingkungan/versi, pemeriksaan terarah dan bukti. Tautkan diagnosis pada dokumen 03. Ini bukan hasil penerimaan.]

## Riwayat batch

| ID batch | Task | Kode yang diuji | Acuan dokumen/revisi | Lingkungan/perangkat | Cakupan / perintah | Hasil | Bukti |
|---|---|---|---|---|---|---|---|
| T01-B01 | T01 | [commit; jika lokal, commit dasar + diff/snapshot] | [dokumen 02, revisi, ID kriteria] | [isi] | [skenario/suite] | Belum dijalankan | [isi setelah dijalankan] |

## Hasil per skenario

| Batch | Skenario | Hasil aktual | Status | Bukti |
|---|---|---|---|---|
| T01-B01 | S01 | [isi setelah dijalankan] | Belum diuji | [tautan] |

Status skenario: belum diuji / lulus / gagal / terhambat / tidak berlaku beserta alasan. Test yang terlewati bukan lulus.

## Kegagalan dan batch perbaikan

| ID kegagalan | Ditemukan pada batch/skenario | Penyebab / status diagnosis | Perbaikan dan pemilik | Versi perbaikan | Batch ulang dan hasil |
|---|---|---|---|---|---|
| F01 | [isi] | [isi] | [isi] | [isi] | [isi sesudah batch ulang] |

Perbaiki seluruh kegagalan yang dapat ditangani sebelum batch ulang. Jangan menimpa hasil batch terdahulu. Jika ada blocker, catat di bawah.

## Pemeriksaan website dokumentasi statik

Rencanakan lalu jalankan sebagai bagian batch setelah seluruh step task selesai. Rujuk [panduan peta dan situs](<../01 - Peta dan Situs Perubahan.md>); sesuaikan tautan pada salinan kerja.

- Sumber/revisi tujuh Markdown, referensi, versi generator dan Node: [isi].
- Perintah build, lokasi output dan server statik lokal: [isi setelah dijalankan].

| Pemeriksaan | Hasil aktual / status | Bukti |
|---|---|---|
| Seluruh 01–07 dan referensi terbuka dari server file biasa | Belum diuji | [isi] |
| Navigasi, pencarian, tautan antarhalaman dan anchor bagian | Belum diuji | [isi] |
| Frontend dan backend dirender menjadi SVG yang terbaca; hierarki bila relevan | Belum diuji | [isi] |
| Zoom masuk/keluar, geser kanan/kiri, sesuaikan ukuran, layar penuh | Belum diuji | [isi] |
| Label panjang utuh dan dapat dijangkau setelah zoom | Belum diuji | [isi] |
| Halaman/aset tanpa API pembaca Markdown, database atau login | Belum diuji | [isi] |

Sertakan sumber dan hasil build yang diperiksa. Situs dokumentasi yang lulus tidak membuktikan integrasi aplikasi atau rilis produk.

## Keterbatasan dan tindak lanjut

[Bagian belum diuji, blocker, dampak perubahan lain terhadap bukti, serta pemilik tindak lanjut.]

## Pemeriksaan setelah rilis

[Versi yang dirilis, lingkungan, waktu, pemeriksaan, hasil aktual, dan bukti. Jika belum rilis, nyatakan demikian.]

## Petunjuk

Jangan menandai lulus hanya karena skenario sudah ditulis. Bedakan bukti lokal, staging, dan produksi. Pengujian mengikuti dampak dan risiko perubahan.

## Navigasi

[Panduan dokumentasi perubahan](<../00 - Panduan Dokumentasi Perubahan.md>)
