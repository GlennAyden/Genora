# Antarmuka layanan dan penyimpanan

Mulai dari operasi dan konsumen. `standard 08` menunjukkan kolom pengenal sesuai jenis operasi. Hubungkan fitur, kriteria, layanan, pemicu, dependensi dan entitas yang terlibat. Gunakan referensi kontrak bersama bila tersedia. Rekam autentikasi dan otorisasi, request, response, validation, errors serta version sesuai dampak. Tentukan batasan, hasil ketika akses ditolak, konflik, kegagalan sementara dan cara pemulihan. Jangan memaksakan metode HTTP pada worker atau operasi GraphQL.

Untuk penyimpanan yang dikelola, petakan kolom, tipe dan nullable. Nyatakan primaryKey sebagai daftar nama kolom, references sebagai ID entitas dan nama kolom, misalnya `DB-001.id`. Tambahkan constraints, indexes, relationship, migration dan backup sesuai penggunaan. Untuk layanan eksternal cukup catat provider, kontrak dan data yang melintasi batas sistem. Jangan mengasumsikan skema internal pihak ketiga.

Gunakan `guide backend Implementasi` dan `guide database Migrasi` untuk langkah teknis. Konfirmasi batas kompatibilitas sebelum mengubah kontrak.
