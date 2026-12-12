# Perencanaan dan rilis

## Rencana
Uraikan fitur menjadi tugas, langkah, pemilik, prasyarat, kriteria selesai dan titik pemulihan. Gunakan branch dan review sesuai kebiasaan repo. Pisahkan konfigurasi lokal, staging dan produksi. Simpan nama variabel yang diperlukan tanpa nilai rahasia.

## Rilis
Bangun artefak berversi yang dapat dilacak ke commit dan lockfile. Tentukan pemeriksaan CI, kompatibilitas migrasi dan urutan peluncuran. Gunakan staging bila tersedia. Tentukan ambang penghentian, penanggung jawab, rollback atau perbaikan maju. Dapatkan otorisasi sebelum deployment yang belum diminta.

## Bukti
Setelah rilis yang diizinkan, periksa versi aktif, kesehatan layanan dan alur kritis tanpa mengubah data pengguna. Bandingkan error dan latensi dengan kondisi sebelumnya. Dokumentasikan hasil, status migrasi dan serah terima ke Operations. Bedakan siap rilis dari sudah dirilis.

## Serah terima
Petakan web, API, worker dan database ke target serta lingkungan masing-masing. Tentukan runtime, direktori kerja, perintah build dan start, artefak, port, URL publik, redirect, CORS dan health check. Catat lokasi konfigurasi, nama variabel build dan runtime, izin CI dan layanan eksternal tanpa rahasia. Rujuk urutan migrasi, verifikasi setelah rilis, indikator regresi, rollback per komponen dan penanggung jawab. Jika belum memilih penyedia, biarkan keputusan terbuka.
