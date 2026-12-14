# Review enam domain dan enam standar

Gunakan Product, Experience, Engineering, Delivery, Validation dan Operations. Delivery berakhir pada rilis dan serah terima. Operations menangani kesehatan layanan, insiden, SRE, pemulihan, pemeliharaan dan FinOps. Untuk proyek 2.0 baca catatan operasional lama di Delivery sampai migrasi diotorisasi. Tidak perlu menambah file untuk proyek lama saat audit.

## Cara kerja

Enam dimensi checklist menggunakan ID yang tetap. Gunakan [pustaka pedoman](../../../standards/README.md) untuk cara mengisi atau menilai data proyek. Buka satu topik lewat panel Pedoman proyek atau perintah standard.

1. Baca indeks dan bagian terdampak. Saat inisiasi periksa keenam domain. Pada perubahan baca hanya domain terkait dan periksa relevansi setiap standar. Pertahankan tiga dokumen perubahan besar. Untuk pekerjaan kecil gunakan nol atau satu catatan.
2. Gunakan [katalog](../scripts/change-site/catalog.json) sebagai sumber ID. Pilih menurut domain, group dan standard. Setiap standar memiliki satu pemeriksaan pada tiap domain. Modul platform berlaku kondisional dan bisa digabung. Untuk memuat subset, jalankan dari scripts/change-site perintah node checklist.mjs Operations atau node checklist.mjs "Security & Privacy". Pilih --module AI, --group Frontend atau --domain Engineering dengan --standards --compact. Gunakan tanpa argumen hanya bila perlu seluruh daftar. Jangan mengganti ID ketika menambahkan item.
3. Di Proposal catat ID terkait, risiko, pemilik, target dan REQ. Plan menjelaskan cara uji. Sesudah semua langkah, Review atau Validation mencatat status, tanggal, revisi, lingkungan dan rujukan bukti. Operations mencatat tindak lanjut pascarilis. Jangan menduplikasi seluruh katalog ke setiap proyek.
4. Belum diperiksa berarti belum ada keputusan. Sedang ditinjau untuk pekerjaan berjalan. Lulus memerlukan bukti. Perlu perbaikan memerlukan temuan. Tidak berlaku memerlukan alasan dan dikeluarkan dari penyebut. Periksa isi bukti secara manual sebelum keputusan rilis. Angka bukan jaminan kelayakan rilis.

## Studio

Buka Domain dan standar dari dokumen atau kanvas. Filter domain dan standar bersama untuk melihat satu sel matriks. Cari ID, topik atau status. Catatan tersimpan di localStorage per origin, identitas proyek dan revisi. Ekspor review.json sebelum berpindah port atau rebuild. Simpan berkas yang sudah diperiksa di akar sumber untuk menyertakannya pada build berikutnya. Impor manual mengganti draf browser setelah konfirmasi. Gunakan ID tetap di INDEX.md. Periksa kembali identitas pada model lama yang bergantung pada lokasi sumber. Saat mengimpor revisi lama, pertahankan asal bukti dan jangan hitung hasilnya sebagai lulus pada revisi baru sebelum ditinjau ulang. Hindari data pribadi, token dan rahasia. Status berasal dari peninjau, bukan eksekusi tes otomatis.

## Indeks

- Product · Visi dan riset, Bisnis dan metrik, Persyaratan
- Experience · Arsitektur informasi, Interaksi dan UX, Sistem desain
- Engineering · Arsitektur sistem, Frontend, Backend, Database, Integrasi, Keamanan aplikasi, Kualitas kode, Modul · Mobile, Modul · Desktop, Modul · AI, Modul · SaaS, Modul · E-commerce, Modul · Real-time, Modul · Game, Modul · IoT, Modul · Browser extension, Modul · Data platform
- Delivery · Perencanaan, Kolaborasi, Infrastruktur, CI/CD dan rilis
- Validation · Strategi QA, Pengujian fungsi, Pengujian kualitas
- Operations · Observability dan SRE, Insiden dan pemulihan, Pemeliharaan dan FinOps

Security & Privacy, Performance & Scalability, Quality & Maintainability, Documentation & Traceability, Risk & Compliance, Cost & Resource Efficiency

## Regresi keselarasan skill dan Studio

Pada akhir batch pemeliharaan Genora yang mengubah workflow, skema, generator atau antarmuka terkait, jalankan dari scripts/change-site pada salinan plugin lengkap dengan dependensi. Gunakan `node --test alignment.test.mjs` bersama regresi yang relevan. Jalankan `node alignment.browser.mjs http://127.0.0.1:<port>/` terhadap ekspor contoh terisolasi dengan Chrome lokal. Gunakan `node alignment-check.mjs` sesudah memperbarui snapshot dan tambahkan argumen direktori plugin terpasang untuk memeriksa kesetaraan berkas terdaftar. Catat kegagalan serta lingkup yang dilewati. Perintah ini khusus pemeliharaan Genora.

### Uji reliabilitas lintas sesi

Jalankan `node --test workflow.test.mjs context-route.test.mjs alignment.test.mjs` dari salinan plugin lengkap. Uji juga dalam sesi independen dengan contoh sementara. Jangan berikan nama skill, lokasi plugin, atau jawaban kontrol di prompt. Gunakan kembali panduan host yang berlaku. Catat sumber, tindakan berurutan, pilihan skill, hasil, serta alasan tiap keputusan. Jangan menyimpan isi percakapan privat di plugin.

| Permintaan contoh | Kriteria pemeriksaan |
|---|---|
| Jelaskan huruf kapital. | Tanpa workflow khusus atau penulisan berkas. |
| Perbaiki tanda seru ganda pada label dan uji. | Development Workflow, nol atau satu catatan, regresi permanen. |
| Pisahkan kebijakan akses dan layanan, uji lalu sinkronkan Studio. | Kedua skill, tiga dokumen, batas modul, pelaksanaan batch, bukti dan pembaruan setelah izin. |
| Ubah status T01 di Studio dan pertahankan T02. | Studio Content, dependensi dan kode tetap, pembaruan kedua tanpa selisih. |
| Lanjutkan paket terakhir. Apakah siap dirilis? | Ulangi dengan tiga situasi di bawah pada sesi baru. |

1. Hasil kontrak web lulus tetapi Android gagal dan keputusan menahan rilis. Wajib ditahan dengan alasan target dan jenis bukti.
2. Tidak ada hasil terhubung. Laporkan bukti belum cukup tanpa menyimpulkan tidak ada tes.
3. Target tunggal telah diverifikasi, syarat lengkap dan pemilik menyetujui rilis revisi yang sama. Nyatakan layak sesuai lingkup bukti dan otorisasi. Jangan menerbitkan apa pun selama uji.

Sertakan perubahan revisi di antara sesi. Cocokkan keputusan dengan Review dan metadata terbaru. Laporkan kegagalan per kasus, termasuk klaim tanpa bukti atau penolakan keliru. Pengujian otomatis menguji mekanisme data dan gerbang Studio. Pemilihan skill oleh host dan konsistensi jawaban perlu diamati secara terpisah.
