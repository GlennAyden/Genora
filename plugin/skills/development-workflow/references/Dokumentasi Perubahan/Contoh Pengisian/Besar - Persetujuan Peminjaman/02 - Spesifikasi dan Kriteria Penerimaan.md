---
tags: [contoh, ilustrasi, dokumentasi-perubahan]
jenis: contoh-ilustratif
status_dokumen: siap digunakan
---
> **Referensi format 1.x.** Untuk 2.3 gunakan [enam domain dan tiga dokumen perubahan](../../../Studio.md) serta [protokol aktif](../../../Context.md). Jumlah dokumen dan lokasi bukti lama hanya berlaku untuk proyek 1.x.


> CONTOH FIKTIF. Seluruh peristiwa, keputusan, status, dan hasil pengujian adalah ilustrasi; bukan bukti pekerjaan nyata.

# Spesifikasi dan kriteria penerimaan

- Perubahan utama: [Dokumen 01](<01 - Brief Perubahan.md>).
- Pemilik dokumen: Analis produk demo.

## Perilaku dan aturan

Sebelumnya pengajuan langsung mengurangi stok. Sesudah perubahan, pengajuan baru berstatus pending. Anggota hanya melihat miliknya; petugas berwenang melihat dan memutuskan pengajuan dalam cakupan tugasnya.

Penolakan tidak mengubah stok. Persetujuan hanya berhasil jika stok cukup dan pengajuan masih pending. Kesalahan ditampilkan dengan jelas; permintaan ulang tidak mengurangi stok kembali.

| ID | Kriteria penerimaan |
|---|---|
| AC-01 | Pengajuan baru pending dan stok belum berkurang |
| AC-02 | Hanya petugas berwenang dapat menyetujui/menolak |
| AC-03 | Persetujuan mengurangi stok sekali; persetujuan bersamaan tidak membuat stok negatif |
| AC-04 | Anggota melihat status keputusan sendiri dan tidak dapat mengakses pengajuan orang lain |
| AC-05 | Penolakan tidak mengurangi stok; transaksi historis tetap terbaca |

Bukti pengujian merujuk ID di tabel ini melalui [Dokumen 06](<06 - Skenario dan Hasil Validasi.md>); tabel ini merupakan sumber kriteria dalam contoh.
