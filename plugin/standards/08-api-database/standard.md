# Antarmuka layanan dan penyimpanan

Mulai dari operasi dan konsumen. `standard 08` menunjukkan kolom pengenal sesuai jenis operasi. Hubungkan fitur, kriteria, layanan, pemicu, dependensi dan entitas yang terlibat. Gunakan referensi kontrak bersama bila tersedia. Rekam autentikasi dan otorisasi, request, response, validation, errors serta version sesuai dampak. Tentukan batasan, hasil ketika akses ditolak, konflik, kegagalan sementara dan cara pemulihan. Jangan memaksakan metode HTTP pada worker atau operasi GraphQL.

Untuk penyimpanan yang dikelola, petakan kolom, tipe dan nullable. Nyatakan primaryKey sebagai daftar nama kolom, references sebagai ID entitas dan nama kolom, misalnya `DB-001.id`. Tambahkan constraints, indexes, relationship, migration dan backup sesuai penggunaan. Untuk layanan eksternal cukup catat provider, kontrak dan data yang melintasi batas sistem. Jangan mengasumsikan skema internal pihak ketiga.

Gunakan `guide backend Implementasi` dan `guide database Migrasi` untuk langkah teknis. Konfirmasi batas kompatibilitas sebelum mengubah kontrak.

## Penelusuran operasi

Pada operasi yang memerlukan rincian, gunakan `executionPath` sesuai urutan yang didokumentasikan. Setiap langkah berisi `kind` dan `label`, dengan `source`, `entityId`, `serviceId` atau `operationId` sesuai bukti. Jenis langkah mencakup request, middleware, handler, service, query, transform, transaction, event, response dan error. Untuk query gunakan action create, read, update atau delete. Gunakan from dan to untuk nama bidang transformasi tanpa nilai data pribadi. Untuk transaksi catat begin lalu hasil commit atau rollback pada jalur yang dijelaskan. Tuliskan kondisi cabang gagal pada errors. Untuk event gunakan publish atau consume dan tautkan operasi lawan bila diketahui. Jangan menebak urutan dari kemunculan teks pada kode.

Gunakan `columns[].references` dengan format `ID.kolom`. Lihat peta dan ERD melalui Engineering → Integration → Architecture atau telusuri hubungan dua arah dengan `node open.mjs project trace "<root>" --id ID`. Periksa detail kontrak dan bukti runtime sebelum menyatakan integrasi berhasil. Lihat [contoh peminjaman](../../skills/studio-content/references/Examples.md).
