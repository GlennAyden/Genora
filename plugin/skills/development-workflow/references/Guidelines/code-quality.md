# Kualitas dan pemeliharaan kode

## Struktur
Gunakan standard 07 untuk prinsip dan pedoman arsitektur proyek. Untuk menilai desain modul, coba ubah satu aturan bisnis dan telusuri berkas yang ikut berubah. Periksa apakah perubahan itu menyentuh konsumen yang tidak terkait. Satukan aturan yang wajib konsisten, tetapi pertahankan pemisahan dua perilaku yang hanya kebetulan mirip.

## Perubahan
Gunakan tipe eksplisit di batas, validasi data eksternal saat runtime dan tangani kegagalan dengan hasil yang bisa ditindaklanjuti. Nilai lisensi, pemeliharaan, keamanan, ukuran dan biaya setiap dependensi baru. Pertahankan lockfile. Dokumentasikan alasan keputusan dan kontrak publik. Pisahkan refaktor luas dari perubahan perilaku.

## Bukti
Periksa diff dan semua pemanggil, tes regresi, lint, tipe serta build yang relevan sesuai aturan batch. Nyatakan batas cakupan. Tunjukkan perilaku tetap benar dan nilai perubahan dengan contoh nyata atau data pengukuran.

## Serah terima
Periksa manifest, lockfile dan CI yang berlaku di direktori kerja. Catat perintah instalasi, format, lint, pemeriksaan tipe, tes, build dan audit dependensi yang benar-benar tersedia. Sertakan versi runtime, lokasi konfigurasi, risiko type cast, error yang ditelan, kebocoran sumber daya, duplikasi dan cakupan jalur gagal. Catat pemeriksaan yang tidak tersedia beserta dampaknya. Setelah batch, lampirkan bukti per revisi dan bedakan kegagalan lama dari regresi.
