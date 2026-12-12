---
tags: [contoh, ilustrasi, dokumentasi-perubahan]
jenis: contoh-ilustratif
status_dokumen: siap digunakan
---
> **Referensi format 1.x.** Untuk 2.3 gunakan [enam domain dan tiga dokumen perubahan](../../../Studio.md) serta [protokol aktif](../../../Context.md). Jumlah dokumen dan lokasi bukti lama hanya berlaku untuk proyek 1.x.


> CONTOH FIKTIF. Seluruh peristiwa, keputusan, status, dan hasil pengujian adalah ilustrasi; bukan bukti pekerjaan nyata.

# Skenario dan hasil validasi

- Perubahan utama: [Dokumen 01](<01 - Brief Perubahan.md>).
- Pemilik dokumen: Penguji demo.
- Kriteria sumber: [Dokumen 02](<02 - Spesifikasi dan Kriteria Penerimaan.md>).
- Semua hasil di bawah adalah simulasi pengisian, tanpa file bukti atau test nyata.

## Skenario

| ID | Task | Kriteria | Skenario | Hasil diharapkan |
|---|---|---|---|---|
| S01 | T01 | AC-01 | Membuat pengajuan | Pending, stok tetap |
| S02 | T01 | AC-04 | Membaca pengajuan orang lain | Ditolak |
| S03 | T02 | AC-02 | Anggota memanggil persetujuan | Ditolak |
| S04 | T02 | AC-03 | Persetujuan ulang dan bersamaan | Alokasi sekali, stok tidak negatif |
| S05 | T02 | AC-04 | Anggota membaca keputusan terbaru | Status sesuai server |
| S06 | T02 | AC-05 | Menolak dan membaca transaksi lama | Stok tetap, riwayat terbaca |

## Riwayat batch ilustratif

| Batch | Task | Versi fiktif | Cakupan | Hasil simulasi | Bukti nyata |
|---|---|---|---|---|---|
| T01-B01 | T01 | demo-v1 | S01–S02 | Lulus | Tidak ada |
| T02-B01 | T02 | demo-v2 | S03–S06 | S04 dan S05 gagal | Tidak ada |
| T02-B02 | T02 | demo-v3 | S03–S06 | Lulus setelah kedua perbaikan selesai | Tidak ada |
| INT-B01 | Integrasi akhir | demo-v3 | S01–S06, alur anggota–petugas–data | Lulus | Tidak ada |

Lingkungan seluruh baris: staging fiktif dengan data sintetis. Nomor versi bukan commit repository nyata.

## Seluruh kegagalan diperbaiki sebelum batch ulang

| Kegagalan | Batch | Diagnosis simulasi | Perbaikan simulasi | Hasil ulang |
|---|---|---|---|---|
| F01 | T02-B01 / S04 | Status belum membatasi alokasi ulang | Periksa dan ubah status dalam transaksi | T02-B02 lulus |
| F02 | T02-B01 / S05 | UI belum membaca hasil server terbaru | Perbarui tampilan dari hasil server | T02-B02 lulus |

Tidak ada test di antara perbaikan F01 dan F02 dalam narasi. Keduanya diselesaikan sebelum T02-B02.

## Rilis dan keterbatasan

Pemeriksaan produksi belum dilakukan. Dokumen ini menunjukkan bentuk pelaporan, bukan bukti bahwa aplikasi apa pun siap dirilis.
