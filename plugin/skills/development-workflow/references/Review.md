# Review enam domain dan enam standar

Gunakan Product, Experience, Engineering, Delivery, Validation dan Operations. Delivery berakhir pada rilis dan serah terima. Operations menangani kesehatan layanan, insiden, SRE, pemulihan, pemeliharaan dan FinOps. Untuk proyek 2.0 baca catatan operasional lama di Delivery sampai migrasi diotorisasi. Tidak perlu menambah file untuk proyek lama saat audit.

## Cara kerja

1. Baca indeks dan bagian terdampak. Saat inisiasi periksa keenam domain. Pada perubahan baca hanya domain terkait dan periksa relevansi setiap standar. Pertahankan tiga dokumen perubahan besar. Untuk pekerjaan kecil gunakan nol atau satu catatan.
2. Gunakan [katalog](../scripts/change-site/catalog.json) sebagai sumber ID. Pilih menurut domain, group dan standard. Setiap standar memiliki satu pemeriksaan pada tiap domain. Modul platform berlaku kondisional dan bisa digabung. Untuk memuat subset, jalankan dari scripts/change-site perintah node checklist.mjs Operations atau node checklist.mjs "Security & Privacy". Pilih --module AI, --group Frontend atau --domain Engineering dengan --standards --compact. Gunakan tanpa argumen hanya bila perlu seluruh daftar. Jangan mengganti ID ketika menambahkan item.
3. Di Proposal catat ID terkait, risiko, pemilik, target dan REQ. Plan menjelaskan cara uji. Sesudah semua langkah, Review atau Validation mencatat status, tanggal, revisi, lingkungan dan rujukan bukti. Operations mencatat tindak lanjut pascarilis. Jangan menduplikasi seluruh katalog ke setiap proyek.
4. Belum diperiksa berarti belum ada keputusan. Sedang ditinjau untuk pekerjaan berjalan. Lulus memerlukan bukti. Perlu perbaikan memerlukan temuan. Tidak berlaku memerlukan alasan dan dikeluarkan dari penyebut. Periksa isi bukti secara manual sebelum keputusan rilis. Angka bukan jaminan kelayakan rilis.

## Studio

Buka Domain dan standar dari dokumen atau kanvas. Filter domain dan standar bersama untuk melihat satu sel matriks. Cari ID, topik atau status. Catatan tersimpan di localStorage per origin, path sumber dan revisi. Ekspor review.json sebelum berpindah port atau rebuild. Simpan berkas yang sudah diperiksa di akar sumber untuk menyertakannya pada build berikutnya. Impor manual mengganti draf browser setelah konfirmasi. ID proyek mengikuti path absolut sehingga salinan di path berbeda perlu ditinjau ulang. Hindari data pribadi, token dan rahasia. Status berasal dari peninjau, bukan eksekusi tes otomatis.

## Indeks

- Product · Visi dan riset, Bisnis dan metrik, Persyaratan
- Experience · Arsitektur informasi, Interaksi dan UX, Sistem desain
- Engineering · Arsitektur sistem, Frontend, Backend, Database, Integrasi, Keamanan aplikasi, Kualitas kode, Modul · Mobile, Modul · Desktop, Modul · AI, Modul · SaaS, Modul · E-commerce, Modul · Real-time, Modul · Game, Modul · IoT, Modul · Browser extension, Modul · Data platform
- Delivery · Perencanaan, Kolaborasi, Infrastruktur, CI/CD dan rilis
- Validation · Strategi QA, Pengujian fungsi, Pengujian kualitas
- Operations · Observability dan SRE, Insiden dan pemulihan, Pemeliharaan dan FinOps

Security & Privacy, Performance & Scalability, Quality & Maintainability, Documentation & Traceability, Risk & Compliance, Cost & Resource Efficiency
