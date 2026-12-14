# Prinsip engineering

Pisahkan tanggung jawab tampilan, aturan bisnis, akses data dan integrasi dengan batas yang dapat diuji. Gunakan komponen atau layanan yang sudah sesuai. Tambahkan abstraksi jika ada kebutuhan nyata. Ikuti konvensi repositori dan catat dependensi serta versi yang diperlukan.

Pada engineeringReview, catat hanya keputusan teknis yang relevan dan tautkan ke kode atau pedoman. Daftar aspek tersedia lewat `standard 07`. Catat nama konfigurasi tanpa nilai rahasia. Rancang jalur gagal yang bisa dipulihkan, log tanpa data sensitif, pembatasan akses, sasaran kinerja, aksesibilitas dan cara memelihara modul.

Contoh `"engineeringReview":{"boundaries":"Katalog memanggil layanan lewat adapter peminjaman","logging":"Simpan ID korelasi tanpa identitas pembaca"}`. Gunakan `guide code-quality` untuk teknik implementasi.

Gunakan dua belas bagian arsitektur pada topik ini untuk menentukan struktur dan batas kode. Lihat architecture.md di folder yang sama. Untuk profil efektif proyek gunakan `node open.mjs architecture "<proyek>/.room"`.
