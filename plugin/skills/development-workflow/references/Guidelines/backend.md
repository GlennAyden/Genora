# Backend dan middleware

## Inventaris
Saat UI sudah ada, telusuri layar, handler, adapter, request dan route server untuk tiap tindakan. Periksa kontrak, skema, endpoint lama, fungsi serverless dan pekerjaan latar. Tandai navigasi, lokal, mock, API atau belum dipetakan. Gunakan layanan yang sudah sesuai. Aplikasi lokal dapat tetap tanpa server bila kebutuhan akses dan persistensinya terpenuhi.

## Kontrak
Sepakati aktor, tenant, kepemilikan, metode, path, parameter, tipe, batas ukuran, nilai kosong, status dan bentuk respons. Bedakan gagal autentikasi, ditolak, validasi, data hilang, konflik dan gangguan sementara. Tentukan kompatibilitas, pagination, aturan percobaan ulang dan kebutuhan kunci idempotensi. Tautkan ke OpenAPI atau tipe bersama jika tersedia.

## Implementasi
Pisahkan transport dari aturan bisnis dan akses data. Middleware menangani identitas, batas permintaan, korelasi dan error umum. Periksa hak terhadap objek aktual dalam operasi layanan. Validasi input di server, tolak kolom tidak dikenal dan ambil identitas dari sesi tepercaya. Gunakan transaksi untuk perubahan yang harus berhasil bersama. Jangan menahan transaksi saat menunggu API luar. Untuk pekerjaan asinkron tetapkan deduplikasi, batas percobaan, antrean gagal, pencatatan dan pemulihan.

## Bukti
Buktikan hasil lewat klien sebenarnya, pembacaan baru dan pemeriksaan penyimpanan di lingkungan uji. Sertakan dua akun sintetis terpisah, kegagalan transaksi, konflik pembaruan, klik ganda, timeout dan pemulihan. Catat ID korelasi tanpa rahasia. Jangan menganggap route terdaftar sebagai bukti integrasi berhasil.
