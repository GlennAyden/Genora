---
tags: [contoh, ilustrasi, dokumentasi-perubahan]
jenis: contoh-ilustratif
status_dokumen: siap digunakan
---
> **Referensi format 1.x.** Untuk 2.3 gunakan [enam domain dan tiga dokumen perubahan](../../../Studio.md) serta [protokol aktif](../../../Context.md). Jumlah dokumen dan lokasi bukti lama hanya berlaku untuk proyek 1.x.


> CONTOH FIKTIF. Seluruh peristiwa, keputusan, status, dan hasil pengujian adalah ilustrasi; bukan bukti pekerjaan nyata.

# Brief perubahan — persetujuan peminjaman

## Identitas dan status utama

- ID: CONTOH-BESAR-01.
- Proyek: Inventaris Demo (fiktif).
- Pemilik perubahan: Pemilik produk demo.
- Klasifikasi: besar; melibatkan transaksi stok, hak akses, backend, dan frontend.
- Status pekerjaan dalam skenario: tervalidasi.
- Status rilis dalam skenario: menunggu otorisasi.
- Bukti ilustratif: [Dokumen 06](<06 - Skenario dan Hasil Validasi.md>). Tidak ada test atau deployment nyata.

## Masalah dan tujuan

Pada aplikasi fiktif ini, pengajuan langsung mengurangi stok. Dibutuhkan pemeriksaan petugas sebelum stok dialokasikan. Tujuannya adalah pengajuan baru menunggu keputusan petugas dan persetujuan tidak menyebabkan stok negatif.

## Cakupan

Pengajuan baru, tampilan status anggota, daftar petugas, operasi setujui/tolak, serta pencatatan keputusan. Notifikasi eksternal dan perubahan transaksi historis tidak termasuk.

## Bukti kebutuhan dan laporan bug

Kebutuhan fiktif untuk menunjukkan format dokumentasi. Ini penambahan fitur, sehingga reproduksi bug awal tidak relevan.

## Prioritas dan keputusan

Prioritas tinggi dalam contoh karena mengubah proses inti. Keputusan rancangan: transaksi historis dipertahankan; workflow berlaku untuk pengajuan baru. Alasan dan solusi ada pada [Dokumen 04](<04 - Rancangan Solusi.md>). Tidak ada keputusan pengguna nyata yang diklaim.

[Panduan contoh](<../00 - Panduan Contoh.md>)
