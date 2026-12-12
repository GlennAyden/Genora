# Genora Studio 4.0.4 · panduan proyek

## Kapan Studio berjalan

Saat skill aktif di Codex, untuk proyek frontend baru, perubahan besar UX, navigasi, atau permintaan kanvas, siapkan model dari sumber proyek lalu jalankan open.mjs otomatis pada tahap review. Berikan URL aktual dan lingkup bukti. Server aktif memantau revisi lokal secara otomatis. Jalankan ulang hanya bila server berhenti atau versi plugin berubah. Jangan anggap server berjalan setelah sesi ditutup. Plugin tidak memasang daemon. Gunakan satu server per hasil, hentikan hanya proses preview yang dibuat sendiri bila diganti. Jika audit saja, gunakan salinan kerja di luar repo, jangan ubah sumber. Perbaikan kecil, penjelasan dan backend murni tidak perlu kanvas kecuali diminta. Jika hanya ada dokumen, Overview tetap tersedia. Jangan mengarang data layar. Jangan gunakan model contoh sebagai data produk.

## Routing konteks dan template

Baca indeks, instruksi pengguna dan sumber terkait. Ikuti aturan proyek eksplisit, termasuk jumlah dokumen. Untuk proyek baru yang diotorisasi, pakai .room/INDEX.md berisi tautan domain, pemilik informasi, keputusan terbuka dan sumber bukti. Gunakan [checklist domain dan standar](Review.md). Buat enam file berikut sesuai kebutuhan, atau ganti setiap file besar dengan folder senama berisi README.md dan bagian .md. Jangan simpan dua salinan. Isi bagian relevan secara konkret, tandai asumsi, risiko, pemilik, keputusan dan cara verifikasi. Semua daftar berikut merupakan template minimum sesuai lingkup.

| File | Isi dan keterkaitan |
|---|---|
| product.md | Masalah, riset, persona, tujuan, metrik, lingkup masuk/keluar, fitur, kebutuhan fungsional dan nonfungsional, user story, aturan bisnis, batasan, ID REQ dan kriteria penerimaan. |
| experience.md | IA, perjalanan per peran, hierarki, alur keputusan, gagal/batal/pulih, wireflow, token dan komponen, interaksi, animasi, konten, aksesibilitas keyboard, responsivitas, alternatif dan keputusan desain. Tautkan REQ ke ID layar model. |
| engineering.md | Arsitektur, stack, dependensi, struktur kode, diagram Mermaid frontend → API → data, ERD, kontrak masukan/keluaran, otorisasi dan kepemilikan, privasi, skema, migrasi, cache, error, performa, integrasi, observabilitas dan alasan keputusan. |
| delivery.md | Milestone, prioritas, task → step, prasyarat, CI/CD, konfigurasi tanpa rahasia, rilis, rollback dan serah terima operasi. |
| validation.md | Strategi dan skenario per REQ, batas dan kegagalan, fungsi, integrasi, akses, E2E, UI, responsif, aksesibilitas, performa, keamanan, hasil, cacat, bukti serta kesiapan rilis. |
| operations.md | Pemilik layanan, kesehatan, SLI/SLO/SLA, error budget, insiden, RTO/RPO, backup dan uji restore, kapasitas, pemeliharaan, risiko sisa dan biaya. |

Untuk perubahan substansial gunakan changes/<id>/ dengan tiga template berikut.
1. 01-proposal.md memuat diagram Mermaid frontend, hierarki bila perlu dan backend terpisah sesuai panduan peta 1.x. Jelaskan kondisi aktual, diagnosis, dampak, tujuan, lingkup, risiko, REQ dan kriteria terukur.
2. 02-plan.md memuat alternatif dan pilihan, desain, wireflow, kontrak, migrasi, diagram task dan dependensi, langkah, strategi validasi dan rollback.
3. 03-review.md memuat hasil implementasi dan tiap batch (versi, lingkungan, bukti, temuan, perbaikan, keterbatasan), perbandingan, perubahan domain, keputusan rilis dan ringkasan. Tautkan dari domain utama. Untuk perubahan kecil gunakan nol atau satu catatan.

Pertahankan urutan pembahasan dan substansi aturan lama. Padanan inisiasi 01–04 → Product, 05 dan 10–11 → Experience, 06–09 → Engineering, 12 → Validation, 13 → Delivery, 14 → Operations. Padanan perubahan 01–03 → Proposal, 04–05 → Plan, 06–07 → Review. Pertahankan paket 1.x apa adanya kecuali migrasi diminta. Untuk migrasi simpan sumber, pindahkan isi berdasar pemetaan, cek ID, tautan, bukti dan keputusan sebelum beralih. Jangan memaksa proyek lama mengikuti struktur baru.

Baca Product dan domain terdampak saja. Cocokkan alur dan kelayakan, sepakati kontrak sebelum implementasi. Gunakan Rules 01, 02, 04, 05, 06, 07 sesuai cakupan. Review per item dengan ID, usulan, status, syarat tutup dan bukti. Untuk setiap desain baru ikuti Rules 05, peta dahulu lalu Product Design untuk tiga alternatif radikal, minta keputusan material bila belum diberikan. Bila Antislop tidak tersedia gunakan audit Product Design atau inspeksi langsung dan sebut keterbatasan. Selesaikan seluruh langkah sebelum batch pengujian, kumpulkan kegagalan dan perbaiki sekaligus sebelum batch ulang. Simulasi dan screenshot tidak membuktikan integrasi.

## Menjalankan Studio

Gunakan Node.js dan npm. Versi yang diuji adalah Node.js 24.16. Dari scripts/change-site jalankan perintah berikut dengan path absolut proyek. Instalasi pertama memerlukan registry npm atau cache yang memadai. Runtime dan hasil statis terpisah di ~/.genora/4.0.4. Gunakan Ctrl+C untuk menghentikan server terminal.

```powershell
node open.mjs C:/proyek/.room
node open.mjs C:/lama/.room/system --change C:/lama/docs/changes/fitur --model C:/lama/review/studio.json
node open.mjs ./demo
```

Ulangi --change atau --reference file.md sesuai kebutuhan. Pilih hanya dokumen yang aman ditampilkan. Default 127.0.0.1 port 8787, gunakan --port 0 untuk port bebas. Dokumen sumber tetap hanya baca. Review menyimpan draf browser dan mendukung ekspor atau impor JSON. Posisi kanvas disimpan per origin di browser, server membangun ulang otomatis setelah perubahan. Untuk build statis jalankan npm ci di salinan generator lalu node build.mjs --source <folder> --out <folder-baru>. Jangan publikasikan otomatis.

## Sumber Markdown untuk proyek baru

Gunakan node open.mjs init C:/proyek/.room "Nama Proyek" hanya untuk inisiasi proyek baru yang diotorisasi. Direktori proyek harus ada, .room harus baru. Perintah menyiapkan indeks, enam domain dan folder changes. Jalankan node open.mjs C:/proyek/.room untuk membuka Studio. Tidak perlu menyimpan studio.json, mengubah Markdown menjadi JSON secara manual atau menduplikasi isi dokumen. Generator merakit model di memori. Tulis rincian bertahap. Gunakan judul H1 INDEX.md sebagai nama proyek.

Studio membaca penanda blok versi terdahulu tanpa menulis ulang sumber. Gunakan penanda Genora untuk blok baru. Jangan menggandakan blok dengan dua awalan berbeda.

Untuk data interaktif gunakan blok berpagar genora-data berisi objek JSON di dokumen pemiliknya. Setiap kolom cukup di satu tempat. Berikut contoh terpisah per domain. Hapus contoh yang tidak didukung bukti.

| Sumber | Isi blok genora-data |
|---|---|
| INDEX.md | {"stage":"Perencanaan","id":"kelas"} |
| product.md | {"scope":"MVP","description":"Guru mengelola catatan."} |
| experience.md | {"tokens":{"utama":"#175D58"},"components":[{"name":"Tombol"}]} |
| engineering.md | {"integrations":{"home":{"source":"src/home","actions":[{"to":"list","api":"GET /notes","data":"notes"}]}}} |
| delivery.md | {"tasks":[{"id":"T1","name":"Daftar","status":"In progress","depends":[]}]} |
| validation.md | {"lastValidation":"Belum diuji","checks":{"home":{"status":"Draft","tests":["Periksa daftar kosong"]}}} |
| operations.md | {"operations":"Belum ada deployment."} |
| changes/<id>/03-review.md | {"history":["Keputusan yang sudah dikonfirmasi"]} |

Contoh untuk Product

~~~genora-data
{"description":"Guru mengelola catatan."}
~~~

Untuk layar gunakan satu blok genora-canvas sesuai bagian Sinkronisasi. Lengkapi parent, actions, views, layers dan options di Experience. Integrasi dan hasil uji mengacu ke ID layar. Jika target berulang, tambahkan label untuk memilih aksi. Jangan menulis ulang properti yang sama di dua domain. Kolom history boleh muncul di beberapa perubahan menurut urutan path. Tautan dokumen changes muncul otomatis. Dokumen modular memakai direktori domain dengan README.md. Semua tautan aset model Markdown relatif terhadap .room.

## Model dan bukti

Untuk proyek lama tetap dukung [contoh model lama](../scripts/change-site/demo/studio.json) atau --model eksplisit. Gunakan ID stabil, name, route, parent untuk hierarki, roles, requirement, goal, source, status, evidence, tests, components dan actions dengan label, to, api, data, result. Isi views per device Desktop/Tablet/Mobile dan state Default/Loading/Empty/Error/Denied atau kondisi lain. Tautkan design, actual, before relatif ke folder model. Semua gambar PNG, JPG atau WebP. PNG acuan dan aktual berdimensi sama menghasilkan sorotan selisih pixelmatch threshold 0,1. Review manual tetap diperlukan. options dan decision menyimpan alternatif dan keputusan. Gunakan tokens, components, tasks, history untuk katalog, dependensi dan riwayat. Untuk ERD, dependensi, alur backend dan arsitektur gunakan blok Mermaid pada dokumen terkait. Beri label rencana, bukti kode, lokal, staging dan produksi. Status Done memerlukan bukti dengan lingkup, tanggal, revisi dan lingkungan.

```powershell
node open.mjs scan C:/proyek/src --apply C:/proyek/.room
node open.mjs capture C:/proyek/.room http://127.0.0.1:3000 --apply login home
node open.mjs baseline C:/proyek/.room --apply experience.md engineering.md
```

Opsi --apply memperbarui blok Markdown yang dituju. Scan membutuhkan kanvas kosong. Capture menulis PNG lokal dan memperbarui views. Baseline menulis genora-baseline pada Validation. Hindari memasukkan dokumen Validation sendiri. Untuk kompatibilitas, perintah lama yang memakai argumen berkas JSON tetap tersedia.

Scan hanya mencari kandidat rute file umum dan path literal. Tinjau kode, guard, tombol, API, hak akses, rute dinamis dan alur kembali. Lengkapi model sebelum review. Capture menggunakan Chrome lokal profil terisolasi tanpa kredensial, HTTP loopback asal sama, GET/HEAD, rute eksplisit bebas efek samping, tiga ukuran viewport. Periksa bahwa halaman benar-benar siap. Jangan mengambil data pribadi atau menganggap screenshot login sebagai bukti halaman terlindung. Periksa hasil capture dan catat bukti. Perubahan hash perlu diperiksa.

## Peta layar, layer, dan pemilihan desain

Isi layers dan views setiap layar sebelum menggambar. Setiap state yang belum memiliki gambar akan tampak sebagai gap di Peta layar. Gunakan options dengan id A, B, C yang konsisten untuk semua layar dalam eksplorasi yang sama. Setiap opsi berisi name, note, image, dan views berisi device, state, design. Untuk pemilihan otomatis, setiap opsi buatan Genora wajib diberi managed bernilai true dan file gambar eksklusif di alternatives/A/, alternatives/B/, alternatives/C/ langsung tanpa subfolder. Jangan tandai aset milik pengguna. Demo bawaan bersifat ilustratif dan tidak terkelola. Gunakan model terpisah per eksplorasi.

Setelah pengguna memilih misalnya B, jalankan pratinjau node open.mjs choose C:/proyek/.room B. Pastikan daftar berkas hanya mencakup aset eksklusif yang tidak dirujuk dokumen lain. Ulangi dengan --confirm. Perintah menetapkan desain B ke views dan melepas opsi A/B/C dari daftar eksplorasi, menghapus aset A dan C yang terkelola, serta mempertahankan aset B. Verifikasi hasil di tab Studio. Salinan statis terdahulu merupakan snapshot dan tidak berubah otomatis.

## Navigasi Studio 4.0.4

Bilah atas di semua halaman menyediakan Overview, Dokumen, Kanvas dan Review. Daftar Dokumen memuat tautan ke indeks. Gunakan Sebelumnya dan Berikutnya di bawah artikel untuk berpindah berkas. Blok data Studio dapat dibuka di dalam dokumen. Tombol matahari atau bulan mengganti tema. Default mengikuti perangkat dan pilihan disimpan di browser per origin. Tidak mengubah model atau gambar desain.

Jalankan node open.mjs <folder-sumber> dari scripts/change-site. Direktori kosong pun membuka Overview tanpa menulis sumber. Tombol Siapkan brief menyediakan instruksi yang dapat disalin ke Codex. Nama proyek berasal dari title model, judul dokumen pertama atau nama folder. Sidebar enam domain dapat ditutup dan dibuka. Akses kanvas lewat Kanvas atau Experience. Untuk membuka langsung gunakan studio.html?view=Wireflow. Tanpa model, menu visual menjelaskan langkah berikutnya. Dokumen statis tetap dapat dibuka melalui index.html jika tersedia.

Halaman Product menampilkan deskripsi, pratinjau isi dokumen produk per bagian dan progres checklist. Dokumen asli tetap menjadi acuan untuk rincian, tautan, gambar dan diagram. Jika belum ada dokumen, gunakan instruksi pembuatan brief.

Di Product → Ringkasan, angka di atas mencakup seluruh proyek. Cari nama fitur, ID, rute atau kriteria, lalu pilih peran dan status untuk mempersempit inventaris. Filter hanya berlaku di daftar ini. Pilih satu baris untuk membuka layar terkait di Wireflow. Keputusan dan riwayat tetap tersedia di tab terpisah. Data diambil dari model dan dokumen lokal.

Pada Sitemap, User flow dan Wireflow, **Tata ulang** mengembalikan posisi kartu pada tampilan dan peran aktif. Zoom, posisi pandang, dan layar terpilih tetap sama. Gunakan **Lihat semua** untuk menyesuaikan seluruh peta atau **Fokus layar** untuk memusatkan pilihan.

Gunakan stage di INDEX.md dan lastValidation di validation.md. Jika stage kosong, tugas In progress pertama menjadi petunjuk aktivitas. Hanya layar Done dengan bukti yang dihitung sebagai selesai. Tugas dan checklist mempunyai perhitungan terpisah. Isi history dari lama ke baru. Catatan review berasal dari draf lokal atau review.json. Buka ulang Overview setelah menyimpan penilaian. Hasil ini merupakan ringkasan bukti proyek saat build, bukan pemantauan produksi.

## Penggunaan token

Buka Penggunaan token di sidebar. Ikuti [protokol konteks](Context.md) untuk memilih sumber, menyimpan pengukuran dan membaca batas telemetri. Pada Validasi, jika perubahan PNG terlokalisasi, gunakan tautan potongan area aktual dan cek acuan lengkap bila diperlukan.

## Sinkronisasi lokal 4.0.4

Jalankan node open.mjs "<proyek>/.room" sekali. Pertahankan server selama peninjauan. Setelah simpan, node:fs memantau perubahan, menunggu 220 ms, membangun salinan baru dan mengganti hasil hanya jika valid. Tab aktif memeriksa revisi lokal tiap 800 ms, tab latar tiap 3 detik atau saat kembali aktif. Waktu total bergantung ukuran proyek dan komputer. Tidak ada inferensi AI. Instalasi awal dependensi melalui npm dapat memerlukan jaringan. Ekspor statis build.mjs tidak memantau sumber.

Markdown biasa memperbarui dokumen, pencarian, indeks dan estimasi penggunaan. Untuk proyek .room sertakan dokumen Markdown di dalamnya, termasuk subfolder perubahan. Hindari berkas rahasia. Abaikan folder tersembunyi, secrets, credentials, node_modules dan symlink pada penemuan tambahan. Gambar yang dirujuk di bawah sumber dipantau. Untuk peta layar gunakan tepat satu sumber.

- Pertahankan proyek lama dengan screens di studio.json atau model campuran 2.4 tanpa migrasi paksa.
- Untuk alur berbasis Markdown, tulis satu blok berikut di experience.md atau satu bagian experience/*.md. Gunakan larik layar sesuai skema screens. Simpan aset relatif ke .room. Jangan buat studio.json untuk proyek baru.

~~~genora-canvas
[
  {"id":"home","name":"Beranda","route":"/","actions":[{"label":"Buka daftar","to":"list"}]},
  {"id":"list","name":"Daftar","route":"/daftar","parent":"home"}
]
~~~

Kanvas memakai ID, parent, actions, label, status dan views yang ditulis eksplisit. Jangan simpulkan hubungan dari prosa. Kesalahan JSON, dua sumber layar aktif atau target hilang menahan pratinjau terakhir. Perbaiki dan simpan ulang. Periksa log terminal. Saat memuat ulang, halaman aktif dipertahankan jika masih ada, kontrol sementara dapat kembali ke nilai awal. Checklist dan draf mengikuti versi dokumen. Ekspor draf penting sebelum mengubah sumber.

## Pedoman dan serah terima 4.0.4
Setiap domain memiliki Pedoman implementasi yang dibuka per topik. Buka Engineering → Integrasi untuk melihat jejak tindakan serta kebutuhan database, kualitas, deployment dan operasi. Gunakan [kontrak fitur](Handoff.md). Data terisi bukan pengesahan. Lihat [daftar pedoman](Guidelines.md).
