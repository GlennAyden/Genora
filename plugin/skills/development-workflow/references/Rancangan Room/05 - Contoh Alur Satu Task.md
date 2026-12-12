---
tags: [room, rancangan, konteks]
jenis: rancangan
status: belum-diterapkan
---
> **Referensi format 1.x.** Untuk 2.3 gunakan [enam domain dan tiga dokumen perubahan](../Studio.md) serta [protokol aktif](../Context.md). Jumlah dokumen dan lokasi bukti lama hanya berlaku untuk proyek 1.x.


# Contoh alur satu task

**Ilustrasi, bukan eksekusi nyata.** Tidak ada proyek, pembacaan agen, atau penghematan token yang dibuktikan oleh catatan ini.

## Permintaan

“Lanjutkan T02, fitur persetujuan peminjaman.”

## Yang dibaca

1. Instruksi proyek yang berlaku.
2. INDEX hanya jika lokasi CHG/task belum diketahui.
3. Bagian T02 pada dokumen 05: hasil, langkah, pemilik, dan cakupan uji.
4. Kriteria AC-02 sampai AC-05 pada dokumen 02.
5. Bagian transaksi/izin pada dokumen 04 dan sumber sistem yang ditautkan.
6. Kode terkait dan rules untuk tahap yang akan dikerjakan.

Riwayat perubahan lain, riset produk lengkap, dan canvas tidak dibuka tanpa alasan.

## Saat implementasi

Agen menyelesaikan seluruh step T02. Jika kontrak izin belum jelas, ia memeriksa sumber atau meminta keputusan; ia tidak menebak hanya demi menghemat konteks.

## Saat testing

Agen memuat cakupan batch T02 dan aturan testing jika belum tersedia dalam konteks. Hasil disimpan di dokumen 06, log lengkap di evidence jika diperlukan.

Jika dua skenario gagal, agen membaca kedua kegagalan, memperbaiki keduanya, lalu menguji ulang batch. Bukti versi lama tidak otomatis digunakan untuk perubahan baru.

## Saat serah terima

Dokumen 05 diperbarui: step selesai, blocker, penunjuk batch terakhir, dan langkah berikutnya. Dokumen 06 menyimpan bukti. Brief diperbarui jika status utama berubah. INDEX hanya berubah jika daftar pekerjaan aktif/peta sumber berubah.

Agen berikutnya memulai dari penunjuk tersebut dan membaca sumber relevan, bukan seluruh percakapan.

## Yang dinilai ketika nanti diuji pada proyek

- Apakah kriteria, kontrak, dan batas data tetap dipahami?
- Apakah ada pembacaan file yang sama tanpa alasan?
- Apakah ringkasan menjadi usang atau bertentangan?
- Apakah serah terima cukup untuk melanjutkan dengan benar?
- Apakah biaya memelihara catatan sebanding dengan manfaatnya?

[Contoh dokumen yang sudah ada](<../Dokumentasi Perubahan/Contoh Pengisian/00 - Panduan Contoh.md>)
[Kembali ke rancangan](<00 - Rancangan Room.md>)
