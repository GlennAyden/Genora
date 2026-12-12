# Integrasi dari UI sampai penyimpanan

## Pemetaan
Mulai dari satu REQ dan satu aksi yang bernilai bagi pengguna. Telusuri layar → handler → adapter → layanan → penyimpanan → respons → layar tujuan. Cari mock, fixture dan state sementara di kode. Bedakan navigasi murni, lokal, API dan belum diketahui. Simpan alur di Experience, kontrak di Engineering, bukti di Validation. Periksa pemanggil lama sebelum mengganti antarmuka.

## Implementasi
Setelah kontrak disepakati, siapkan skema kompatibel dan aturan akses, implementasikan operasi layanan, sambungkan adapter frontend, lalu segarkan state terkait. Pastikan pemetaan tipe, waktu, nilai kosong, status dan error konsisten. Ganti mock pada jalur nyata. Jangan diam-diam kembali ke mock saat server gagal. Gunakan perubahan vertikal per fitur agar jalur data dapat dilacak.

## Dependensi
Tetapkan batas waktu, retry terbatas dengan jeda dan deduplikasi untuk operasi yang aman diulang. Untuk webhook periksa asal dan ID peristiwa. Untuk stream tentukan urutan, putus-sambung, resume dan konflik. Dokumentasikan versi, batas penyedia, pemilik dan alternatif kegagalan jika relevan.

## Contoh
Contoh ilustratif untuk catatan bersama. Aksi Simpan dari create ke detail memanggil POST /notes dengan judul, isi dan kunci permintaan. Identitas pemilik berasal dari sesi. Setelah commit server mengembalikan 201, ID dan versi. UI membuka detail dengan ID itu, memperbarui daftar, lalu GET /notes/{id} sesudah reload harus mengembalikan data yang sama. Jika versi bertentangan saat edit, pertahankan draf dan tawarkan pemuatan versi baru.

## Bukti
Dalam batch akhir, gunakan data sintetis. Cocokkan request, respons, persistensi, muat ulang dan izin akun kedua. Uji gagal, batal, retry dan duplikasi. Bila dependensi hanya berupa mock atau sandbox, sebutkan lapis yang belum dibuktikan. Catat build, tanggal, lingkungan, hasil per tindakan dan rujukan bukti yang sudah disamarkan.
