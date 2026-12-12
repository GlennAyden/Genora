# Database dan persistensi

## Model
Turunkan entitas, kepemilikan, kunci, kardinalitas dan masa hidup dari aturan produk. Dokumentasikan relasi dengan ERD. Pilih tipe, batas null, nilai unik, foreign key dan perilaku penghapusan. Normalisasi lebih dulu. Denormalisasi hanya jika pengukuran mendukungnya. Untuk penyimpanan lokal petakan object store, indeks, versi skema, kuota dan strategi ekspor.

## Migrasi
Periksa data lama dan pembaca yang masih aktif. Tambah skema kompatibel, isi ulang secara bertahap, verifikasi jumlah serta integritas, lalu alihkan pembaca. Tunda pelepasan skema lama sampai ada otorisasi dan jalur pemulihan. Gunakan transaksi atau kontrol versi untuk mencegah penulisan saling menimpa. Batasi akses per objek dan tenant.

## Bukti
Uji instalasi bersih dan peningkatan versi pada salinan sintetis. Uji konflik, rollback dan pemulihan cadangan. Pilih indeks dari pola kueri dan rencana eksekusi. Ukur biaya tulis, keterlambatan replika dan perilaku data kedaluwarsa jika berlaku. Jangan migrasikan produksi hanya karena desain baru selesai.

## Serah terima
Catat sumber skema atau ERD, kolom yang dipakai UI, nullability, kardinalitas, pemilik, foreign key dan aturan hapus. Kaitkan pola baca/tulis ke kebutuhan indeks dan transaksi. Bedakan skema usulan dari migrasi yang sudah dijalankan. Rujuk file migrasi, urutan kompatibilitas, backup dan prosedur pemulihan. Catat kebutuhan offline, konflik dan sinkronisasi bila relevan.
