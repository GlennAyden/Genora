# Genora Studio 4.5.0 · panduan proyek

Baru menggunakan Studio? Mulai dari [tugas pertama](FirstSteps.md).

## Workspace dan Development

Buka `studio.html?workspace=overview` untuk menelusuri produk, fitur, layar, arsitektur, hasil uji dan operasi. Buka `studio.html?development=overview` untuk mengikuti satu perubahan dari diskusi hingga serah terima. Board dan List membaca kumpulan tugas yang sama. Gunakan ID tugas, percobaan, target dan revisi untuk memeriksa bukti saat berpindah area. Periksa varian layar yang sama saat kembali ke Design. Simulasi tersedia di Settings → Developer Tools dan terpisah dari data proyek. Tautan lama melalui `?view=` tetap didukung.

## Delivery · 4.5.0

Buka Delivery untuk progres dan hambatan. Di `?view=Tasks`, Board mengelompokkan status, Roadmap mengikuti urutan milestone di sumber, dan List membandingkan kolom. Progres milestone mencakup seluruh tugas dalam lingkup proyek atau fitur aktif, sedangkan jumlah yang ditampilkan mengikuti filter. Hitungan selesai memakai Done di luar Cancelled. Jangan mengasumsikan penyelesaian langkah tanpa status atau menyimpulkan alasan hambatan dari prasyarat.

Pilih judul untuk Quick view (`task`), tutup dengan Close atau Escape. `task_layout`, `task_status`, `task_milestone`, `task_query` dan `task_sort` mempertahankan tampilan saat membuka rilis dan kembali. Pengurutan berlaku pada List dan di dalam kolom Board. Roadmap mempertahankan urutan sumber. Tautan prasyarat di luar filter diberi penanda. Relasi kode dan tes melalui fitur tidak membuktikan cakupan suatu tugas.

Gunakan `?view=Releases&release=<ID>` untuk catatan distribusi dan `?view=Releases&tab=readiness` untuk penilaian proyek yang sama dengan Overview. Tautan lama `?view=Tasks#releases` diarahkan ke riwayat. Riwayat teks lama tetap terpisah dari catatan rilis. Bukti runtime, staging, distribusi dan produksi dinilai sesuai lingkupnya. Buka judul rilis untuk Quick view. Filter dan urutan disimpan sebagai `rel_query`, `rel_target`, `rel_env`, `rel_status` dan `rel_sort`. Tanggal opsional ISO dari releasedAt, deployedAt, date atau at mendukung urutan kronologis. Tanpa tanggal, gunakan urutan sumber. Kembali melalui tugas terkait mempertahankan konteks rilis asal. Readiness tetap mencakup seluruh proyek. Validitas berkas tidak membuktikan kesesuaian bukti distribusi. Cocokkan ID rilis, jenis bukti, target, lingkungan dan revisi melalui pemeriksaan teknis 33.

## Standar proyek

Gunakan [pustaka standar](../../../standards/README.md) sebagai acuan pengisian. Sumber baru hasil init menggunakan `standardsVersion: 1` dan `architectureVersion: 1` dalam metadata INDEX. Lihat [profil kode](../../studio-content/references/Model.md#profil-kode) di Engineering → Integration. Lihat detail kesiapan pada Ringkasan dan gunakan panel Pedoman proyek di Review.

## Navigasi Studio

Gunakan Search Studio (Ctrl+K atau ⌘K) untuk membuka halaman, dokumen dan ID yang terdaftar. Tekan Escape untuk menutup pencarian. Gunakan Tab lalu Skip to content untuk melewati navigasi. Antarmuka memakai bahasa Inggris. Teks Markdown, nama dan nilai dari proyek tetap mengikuti sumbernya.

Di setiap domain, pilih Review this domain untuk membuka daftar periksa dalam Studio. Contoh untuk Engineering adalah `studio.html?view=Review&domain=Engineering`. Gunakan tautan Studio untuk navigasi baru. Ekspor tetap menyediakan `review.html` untuk membuka bookmark lama, termasuk parameter lingkup dan fragmen. Health menampilkan temuan dari data proyek secara terpisah dari penilaian manual di Review.

Untuk menelusuri alur dari tombol sampai tabel atau sebaliknya, buka Engineering → Integration → [Full-stack canvas](../../studio-content/references/Import.md#peta-full-stack).

Engineering menampilkan inventaris dan hubungan tercatat per operasi. Buka Integration untuk menelusuri Architecture, Implementations, Contracts, Services & Data atau Handoff sesuai profil. Filter fitur, platform, jenis, status dan pencarian operasi mempertahankan konteks lewat URL. Pilih Reset untuk kembali ke cakupan proyek. Jangan masukkan rahasia dalam pencarian. Tautan lama Integrasi dan lingkup dari Features atau Screens tetap diterima.

Pilih operasi untuk melihat konsumen, aksi, layanan, data, simulasi dampak serta hasil uji yang terkait. Berkas implementasi berbeda dari sumber layar dan pengikatan handler. Not assessed berarti belum ada berkas yang diperiksa untuk impor statis. Partial menandai cakupan terbatas. Jika ada Findings, periksa cakupan dan tujuan tiap temuan. Ketiadaan temuan hanya berlaku dalam cakupan pemeriksaan. Gunakan Language checks dan Health untuk melihat batas pemeriksaan. Kekurangan dokumentasi pada Handoff berbeda dari kegagalan uji.

Project memuat Overview, Features, Changes, Documents dan Health. Product menyajikan arah, pengguna, lingkup, hasil dan metrik yang tersedia. Needs attention berasal dari antrean Overview. Manual review terpisah dari verifikasi kriteria. Sumber naratif ditampilkan per bagian. Untuk sumber yang hanya memuat data, ringkasan memakai nama dan hitungan objek yang dikenali. Pilih Guides and Codex prompt untuk menyiapkan tindak lanjut.

Product → Requirements menghubungkan kebutuhan, fitur dan hasil per target. Filter menggunakan rq_q, rq_feature, rq_role dan rq_gap (missing, verified, unverified atau unmapped). rq_id membuka satu kebutuhan. Gunakan ?view=Requirements. Summary dan Ringkasan tetap diterima. Jalur kembali ke Product dan Requirements hanya membawa konteks tampilan lokal. Proyek lama yang hanya memetakan layar tetap memiliki inventaris layar.

 Di Features, pilih Quick view untuk ringkasan atau nama fitur untuk membuka Feature Passport. Filter Lifecycle · In progress mengikuti tahap fitur, Verified memakai aturan Overview, dan Needs attention mencakup temuan terbuka, tes gagal atau terhambat dan tugas terhambat. Indikator dapat beririsan. Cari fitur melalui ID langsung, relasi Passport, perubahan atau riwayat uji. Quick view menampilkan tujuan, satu tindakan berdasarkan data, serta satu rincian terbuka. Filter platform memprioritaskan hasil dan hambatan target, dengan peringatan terpisah untuk platform lain. Metrik dan kesiapan berlaku untuk fitur secara keseluruhan. Tanda “—” berarti tahap belum tercatat. Progres tugas dibaca di Tasks. Perubahan terbaru memakai waktu tercatat. Parameter ft_preview dan ft_detail mempertahankan konteks saat kembali. Hasil uji dipisahkan per target di Validation dalam Passport. Inventaris layar tersedia di Experience → Screens, catatan lama dan keputusan layar di Project memory. Proyek tanpa fitur terpetakan tetap dapat membuka layar dari Features. Enam domain tetap menjadi pemilik informasi. Experience → Canvas memuat Sitemap, User flow dan Wireflow. Review this domain memakai filter domain. Tools memuat Review dan Explore. Gunakan Search atau Ctrl/Cmd+K untuk membuka halaman, alat, fitur, layar, perubahan dan dokumen dari indeks lokal. Project settings hanya mengatur sidebar pada browser ini.

### Experience

Beranda memakai perhatian yang sama dengan Overview. Angka cakupan menunjukkan layar dengan acuan, prototipe kode, capture atau verifikasi visual yang tercatat. Fase desain dan hasil tes mempunyai arti berbeda. Defined flows membaca alur bernama. Detected transitions menghitung aksi yang menghubungkan layar. Koneksi pada model lama tetap dapat dibuka tanpa menambahkan alur ke sumber.

Di Screens gunakan List untuk membandingkan status atau Grid untuk melihat gambar yang tersedia. Coverage mengikuti pencarian dan filter lain sebelum menerapkan pilihan cakupan. Klik angka untuk menyaring. Filters membuka pilihan lain dan tiap label aktif bisa dilepas. Pengelompokan memakai kombinasi fitur atau peran agar satu layar muncul sekali. Daftar panjang memuat 40 layar per halaman.

Pilih layar untuk meninjau bukti, varian, aksi masuk dan keluar. Status pengerjaan terpisah dari jumlah varian yang memiliki capture. Visual review mengacu pada verifikasi visual layar. Wireflow membuka diagram dan Related work mengelompokkan tautan teknis. Back to Screens mengembalikan konteks daftar. Escape menutup detail.

Di Canvas, Sitemap menampilkan induk yang tercatat atau navigasi jika tidak ada hierarki. User flow menampilkan tindakan dan Wireflow menambahkan pratinjau. Gunakan Filters untuk peran, perangkat, kondisi dan varian. Find screens serta Connections menelusuri layar dan hubungan.

Pada tab Exploration, gunakan gambar kecil atau tombol panah untuk mengganti alternatif yang dilihat. Tombol Home dan End pada deretan gambar membuka alternatif pertama dan terakhir. Pilih gambar utama untuk memperbesar, atau buka Open original. Parameter xp_option hanya menyimpan tampilan pada tautan. All design options menampilkan seluruh alternatif berdampingan. Periksa kondisi layar dan bukti di Preview atau Compare. Design details di kedua tab menyediakan rincian serta tautan ke gambar asli. Di Exploration, Open original membuka alternatif yang sedang dilihat. Gambar umum ditandai General preview. Bila varian tidak tersedia, periksa More previews untuk varian lain.

Pada pratinjau hanya baca, Viewing option hanya mengganti gambar. Saat penyuntingan tersedia, gunakan Active option atau tombol Select untuk menetapkan pilihan sementara. Tentukan cakupan jika beberapa layar berada dalam eksplorasi yang sama. Lengkapi alasan dan buka Preview changes. Tinjau layar, pilihan dan dampak pada aset sebelum konfirmasi. Cancel mengembalikan pengguna ke formulir tanpa menyimpan perubahan.

Pada tab Preview, pilih perangkat lalu pilih kondisi di galeri atau gunakan panah Previous state dan Next state. Galeri berada di kiri dan berubah menjadi deretan mendatar pada area sempit. Pilih judul States untuk melipat atau membuka galeri. Tombol panah tetap aktif ketika galeri dilipat. Posisi panel diingat per proyek selama sesi tab bila penyimpanan browser tersedia. Kondisi yang hanya memiliki aksi tetap muncul. Pilih varian bila tersedia beberapa tema atau orientasi. Pemilih sumber di bawah gambar mencakup desain, prototipe, tangkapan implementasi dan desain sebelumnya sesuai berkas yang tersedia. Ukuran menunjukkan dimensi asli sumber aktif. Desain sebelumnya hanya tersedia untuk dilihat. Status bukti mengikuti pemeriksaan pada varian tersebut. Buka Design details untuk melihat konteks layar, keputusan, penjelasan bukti dan tautan ke gambar asli. Tahap desain dan navigasi ke Screens, Prototype, Assets serta Validation tetap terlihat ketika rincian ditutup. Ketika tahap menunjukkan Awaiting Selection, Review options membuka Exploration untuk layar dan varian aktif. Tombol ini tidak menyimpan pilihan. Tahap dihitung otomatis dari data dan bukti.

Design memilih Exploration saat tersedia alternatif, Compare untuk beberapa gambar, atau Preview untuk meninjau satu gambar dan varian kosong. Gunakan xp_design=Preview, Exploration atau Compare untuk menautkan tab tertentu. Pencarian layar menerima ID, nama dan rute. Gunakan Fit, 1:1, tombol panah atau seret untuk memeriksa gambar. Tautan ke Screens, Prototype, Assets dan Validation mempertahankan konteks asal. Compare menyediakan tampilan berdampingan, overlay, slider dan peta selisih sesuai bukti. Persentase memakai jumlah piksel yang melampaui toleransi terhadap seluruh piksel gambar. Periksa tahap, persetujuan dan bukti secara terpisah. Selisih nol tidak menjamin verifikasi. Tinjau gambar identik antarvarian melalui Assets. Berkas identik dapat dipakai bersama secara sah.

Catalog mengutamakan Components atau langsung membuka jenis yang tersedia. Design tokens menghitung referensi eksplisit melalui tokenNames. Pencarian mencakup kedua bagian. Filter layar berlaku pada komponen, sedangkan kelompok token berlaku pada token proyek. Bila tautan lama menggabungkan filter yang bertentangan, pilih Keep screen atau Keep usage. Gunakan Filters untuk mengurutkan dan mengelompokkan. Pengelompokan sumber memakai berkas pertama agar setiap komponen tampil sekali. Detail memuat semua sumber yang tercatat. Most used menghitung layar unik termasuk nama lama yang tidak ambigu.

Pilih nama untuk membuka detail atau Escape untuk menutup. ID pada cat_id, nama unik lama pada cat_name dan nama token pada cat_key dapat ditautkan tanpa menulis ulang sumber. Layar yang cocok berdasarkan nama ambigu dikecualikan dari hitungan penggunaan. Ketiadaan pemetaan tidak membuktikan komponen tidak dipakai. Gambar yang diperbesar adalah berkas lokal statik. Salin nama atau nilai token melalui tombol Copy atau pilih teksnya jika akses clipboard dibatasi.

Prototype memakai Simulation untuk mencoba aksi pada gambar atau lewat tombol teks. Show hotspots menandai area sesuai nomor aksi. Present memperbesar pemutar, Escape mengembalikan tampilan. Pilih langkah terdahulu atau Previous step untuk kembali. Restart kembali ke layar awal alur bernama atau ke pilihan awal sesi All flows beserta varian dan perangkatnya.

Live prototype menampilkan revisi, cakupan, petunjuk dan gambar tersimpan jika tersedia. Check availability dan Open local prototype hanya menghubungi alamat HTTP loopback terdaftar atas tindakan pengguna. Available berarti server merespons. Browser dapat menyembunyikan status HTTP lintas origin. Periksa fungsi aplikasi di tab terpisah atau pada perangkat native dan lihat hasil di Testing. Persetujuan tetap terpisah dari bukti pengujian. Saat membuka detail dari Prototype, gunakan Back to Prototype dalam tab yang sama untuk melanjutkan. Riwayat disimpan sementara di browser. Tautan yang disalin ke sesi lain tetap membuka layar tujuan tanpa menjamin riwayat langkah. Untuk pilihan visual dan persetujuan ikuti [alur desain](../../studio-content/references/Selection.md).

Assets memakai Library dan Integrity dari inventaris yang sama. Jumlah pada tab dan ringkasan mengikuti pencarian dan filter selain status. Jumlah temuan dapat tumpang tindih. Klik nama untuk melihat penggunaan, kode terkait, varian, hash dan lisensi. Tautan as_id, as_screen, as_q, as_status, as_group dan point lama tetap dibaca. Pemakaian melalui komponen mengikuti ID dan nama lama unik dari Catalog. Lokasi asli menentukan kepemilikan. Hash sama hanya menunjukkan konten identik. Pemetaan belum lengkap, lisensi belum tercatat atau duplikasi tidak mengizinkan penghapusan.

Pratinjau memakai gambar yang telah diekspor. Untuk media tambahan yang boleh disertakan dalam situs statik, tambahkan `"preview": true` secara opsional pada entri `resources.entries` terkait di bawah `assets/`. Contoh `{"path":"assets/icons/home.svg","preview":true}`. Pemindaian otomatis hanya mengindeks. Batas ekspor tambahan 32 MiB per berkas, 256 KiB untuk SVG dalam konteks gambar, 128 MiB total. Periksa izin distribusi sebelum mengaktifkannya. Font, audio dan video tergantung dukungan browser. Ketiadaan preview tidak berarti berkas hilang.

Tautan Testing dari layar menggunakan scope=screen dan ID layar. Kasus terkait dapat berasal dari layar, aksi, binding atau kriteria. Baca hasil per target sebelum menyimpulkan status. Clear filter membuka cakupan proyek. Catalog menautkan pengguna komponen ke Assets.


Data & Relationships memakai satu indeks untuk Registry, Relationships, Sources, Integrity, Revisions dan Compatibility. Dari daftar, pilih nama untuk membuka panel detail atau jumlah relasi untuk membuka Graph. Pilih arah, kedalaman 1–3 dan jenis atau platform. Filter mempertahankan simpul penghubung. Grafik membatasi tata letak pada 70 simpul, sedangkan Reference list memuat semua relasi sesuai cakupan. Sources mengelompokkan pemilik dan berkas kode tertaut. Integrity membaca temuan Health. Revisions membandingkan indeks terakhir yang tersedia dengan indeks sekarang. Tanpa pembanding, status tidak diketahui. Compatibility hanya melaporkan cakupan yang terbaca. URL lama dengan `id` tetap membuka detail, tanpa migrasi. Di kategori Data, ID persis dapat membuka catatan proyek.

Di Technical & Operations, topik 31–36 memakai direktori Explore dan ID lama. All checks merangkum pemeriksaan kini per status. Runtimes mengambil hasil terakhir per kasus, target, perangkat dan lingkungan dari Testing. Riwayat terpisah dari jumlah kini. Hasil kontrak tidak membuktikan eksekusi perangkat. Distribution mencocokkan bukti dengan rilis dan revisinya. Environments membandingkan nama kunci saja. Monitoring dan Security memakai catatan serta bukti proyek, tanpa polling atau sertifikasi. Gunakan ID di pencarian kelompok Technical untuk menuju hasil tertentu.

Di Impact & Simulation, topik 25–30 dan All berbagi konteks simulasi baca saja. Current revision menunjukkan jangkauan yang terpetakan. Di What-if pilih target, Add, Modify atau Remove. Pilih atribut sesuai deklarasi atau General change. Jalur menampilkan satu rute per entitas. Gunakan Focus in graph untuk relasi lainnya. Daftar konsumen bukan bukti kegagalan runtime. Bandingkan regresi per target dan hambatan yang sudah ada sebelum menilai dampak usulan. Reset memulihkan target awal. Copy scenario mengecualikan isian bebas secara bawaan. Periksa pratinjau sebelum memilih menyertakan teks di tautan. Hindari memasukkan rahasia. Riwayat tab dapat menyimpan isian. Penerima memerlukan akses ke situs dan revisi yang sesuai.

Di Decisions & Knowledge, cari ID keputusan, batasan atau pelajaran. Buka topik 19–24 atau All untuk memori gabungan beserta keputusan layar dan catatan lama. History memakai event keputusan kecuali All events dipilih. Batas tanggal memakai akhir hari UTC. Status pada Alternatives merujuk pada keputusan induk. Filter, topik dan ID detail mengikuti URL. Periksa isi pencarian sebelum membagikan tautan. View relationships membuka indeks. Bandingkan nilai dan lingkup sebelum menyimpulkan konflik. Lessons memakai hasil dan bukti per target dari Testing. Pemeriksaan kontrak belum membuktikan eksekusi native.

Di Quality & Health, cari ID kasus, temuan, hasil uji atau bukti. Topik 13 membuka matriks dan tautan angka celah membuka filter Coverage gaps. Empat tab Testing membuka bagian utama dan Jump to section mengarah ke subbagian. Topik 14 menampilkan pemeriksaan proyek. Satu temuan dapat terkait dengan beberapa hasil. Topik 15–17 memilih area awal kecuali URL menentukan area atau detail. Gunakan Clear filters untuk seluruh proyek. Perbandingan 17 memakai indeks sebelumnya apabila tersedia. Topik 18 merangkum cakupan pada revisi yang tersedia. Membuka ringkasan tidak menjalankan pengujian baru. Waktu yang tidak tercatat dan cakupan kosong tidak membuktikan kelulusan.

Di Features & Assets, topik 07 membuka daftar Passport, 08 memperlihatkan Depends on dan Used by, sedangkan 09 mengelompokkan tahap berdasarkan riwayat yang tercatat. Nama fitur membuka bagian yang relevan. Gunakan Feature assets untuk menyaring berkas fitur atau All assets untuk seluruh inventaris. Topik 10 mengutamakan identitas layar dan variasi berkas, 11 menampilkan pemakai langsung atau melalui komponen, dan 12 mengelompokkan tindakan serta konten identik berdasarkan hash. Reset mengembalikan filter awal topik. Parameter `as_feature` membatasi relasi fitur dan `as_id` membuka detail aset. Lihat View relationships untuk menelusuri relasi lainnya. Pemetaan tidak membuktikan penggunaan saat runtime dan berkas identik belum tentu perlu dihapus.

Parameter `point=01` hingga `36` di Explore memilih bagian atau filter pada halaman yang sesuai. Tautan lama tanpa parameter ini membuka tampilan lengkap. Di Explore, cari topik, nomor, istilah atau ID. Filter kategori, Favorites dan Recently opened membatasi daftar alat. Hasil proyek berasal dari indeks Studio. Gunakan Token usage untuk estimasi token. Favorit dan delapan topik terakhir tersimpan per proyek pada browser dan alamat Studio yang sama. Jika penyimpanan diblokir, preferensi hanya berlaku selama halaman terbuka. Jumlah temuan mengikuti cakupan data yang tersedia. Sumber lama tidak perlu ditulis ulang.

## Overview

Overview membaca model yang sama dengan Features, Changes, Health, Testing, Technical dan Review. Jangan menyalin status atau membuat berkas Overview. Pada blok data INDEX, `projectVersion` dan waktu ISO `updatedAt` bersifat opsional. Versi event hanya milik perubahan. Saat tanggal proyek tidak ada, Last activity merujuk ke kejadian tercatat terbaru. Data lama tidak perlu dimigrasikan.

Project → Health mengurutkan penghambat terbuka lebih dulu. Pilih status, area pemeriksaan atau target, lalu cari nama dan ID. Buka satu baris untuk melihat sumber, kasus terkait, hasil tiap target dan tindakan di bawahnya. Enter atau Spasi membuka dan menutup detail. Halaman memakai satu gulir. Filter dokumen menampilkan judul dengan ID pada tautan. Filter target menunjukkan pemeriksaan terkait dengan status keseluruhan tetap terlihat. Gunakan Check scope untuk meninjau enam area, termasuk yang tidak memiliki temuan. Perbandingan kontrak memerlukan indeks sebelumnya. Kembali dari sumber untuk melanjutkan pemeriksaan yang dipilih. Tautan hasil dapat dibagikan melalui URL pada ekspor yang sama.

Tautan ke satu hasil, kasus atau temuan membuka objek tersebut, termasuk riwayat yang terlipat. Changes mempertahankan lingkup Validation perubahan. Gunakan View relationships untuk menelusuri relasi. Dari fitur, Testing, Tasks dan Integration menggunakan filter feature. Kartu platform membuka pemeriksaan runtime untuk target terkait. Clear filter kembali ke lingkup proyek. Tautan layar mempertahankan screen, device, state dan variant yang dipilih. Tautan lama tanpa parameter tetap berlaku.

Open issues menghitung baris Issue di Health. Needs attention memprioritaskan masalah terkait, keputusan desain, pekerjaan terhambat dan checklist, sehingga jumlah tindakan bisa berbeda. Domain status memisahkan jumlah checklist yang lulus dan hal yang membutuhkan perhatian. Validation menghitung kasus, bukan jumlah eksekusi. Release readiness merangkum pemeriksaan untuk peninjauan, bukan otorisasi rilis. Verifikasi runtime dan distribusi terpisah per target. Hanya tampilkan data yang mempunyai sumber.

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

### Skala perubahan

Untuk perubahan kecil gunakan nol atau satu catatan. Untuk perubahan substansial gunakan `changes/<id>/` dengan tiga template berikut. Ganti isian contoh sesuai bukti. Sisakan hal yang belum diketahui sebagai pertanyaan dan tautkan data yang sudah tersedia.
1. [01-proposal.md](templates/changes/01-proposal.md) dimulai dari draf tanpa peta rencana. Setelah kesepakatan tercatat, tambahkan diagram Mermaid frontend, hierarki bila perlu dan backend terpisah sesuai panduan peta 1.x. Ikuti [perkembangan dokumen](Goal-Driven.md). Jelaskan kondisi aktual, diagnosis, dampak, tujuan, lingkup, risiko, REQ dan kriteria terukur.
2. [02-plan.md](templates/changes/02-plan.md) memuat alternatif dan pilihan, desain, wireflow, kontrak, migrasi, flowchart Mermaid di awal untuk task dan dependensi, langkah, strategi validasi dan rollback.
3. [03-review.md](templates/changes/03-review.md) memuat hasil implementasi dan tiap batch (versi, lingkungan, bukti, temuan, perbaikan, keterbatasan), perbandingan, perubahan domain, keputusan rilis dan ringkasan. Tautkan dari domain utama.

Di menu Changes, buka satu entri untuk melihat delapan bagian dari sumber yang sama. Gunakan [pemetaan detail perubahan](../../studio-content/references/Update.md#detail-perubahan) saat mengisi dan memeriksa relasi.

Pertahankan urutan pembahasan dan substansi aturan lama. Padanan inisiasi 01–04 → Product, 05 dan 10–11 → Experience, 06–09 → Engineering, 12 → Validation, 13 → Delivery, 14 → Operations. Padanan perubahan 01–03 → Proposal, 04–05 → Plan, 06–07 → Review. Pertahankan paket 1.x apa adanya kecuali migrasi diminta. Untuk migrasi simpan sumber, pindahkan isi berdasar pemetaan, cek ID, tautan, bukti dan keputusan sebelum beralih. Jangan memaksa proyek lama mengikuti struktur baru.

Baca Product dan domain terdampak saja. Cocokkan alur dan kelayakan, sepakati kontrak sebelum implementasi. Gunakan Rules 01, 02, 04, 05, 06, 07 sesuai cakupan. Review per item dengan ID, usulan, status, syarat tutup dan bukti. Untuk desain baru ikuti [Rules 05](<Rules/05 - Desain Visual dan Audit UI.md>). Bila Antislop tidak tersedia gunakan audit Product Design atau inspeksi langsung dan sebut keterbatasan. Selesaikan seluruh langkah sebelum batch pengujian, kumpulkan kegagalan dan perbaiki sekaligus sebelum batch ulang. Simulasi dan screenshot tidak membuktikan integrasi.

## Menjalankan Studio

Gunakan Node.js 22.12 atau lebih baru. Versi yang diuji adalah Node.js 24.16. Dari scripts/change-site jalankan perintah berikut dengan path absolut proyek. Ikuti [panduan instalasi](Installation.md) untuk penyiapan lewat npm atau kit luring. Runtime dan hasil statis terpisah di ~/.genora/4.5.0. Gunakan Ctrl+C untuk menghentikan server terminal.

```powershell
node open.mjs C:/proyek/.room --read-only --port 0
node open.mjs C:/lama/.room/system --change C:/lama/docs/changes/fitur --model C:/lama/review/studio.json
node open.mjs ./demo
```

Ulangi --change atau --reference file.md sesuai kebutuhan. Pilih hanya dokumen yang aman ditampilkan. Default 127.0.0.1 port 8787, gunakan --port 0 untuk port bebas. Membuka pratinjau mempertahankan dokumen sumber. Konfirmasi pilihan di Studio lokal memperbarui kanvas. Review menyimpan draf di browser per proyek dan revisi. Gunakan Export project draft dan Import JSON untuk memindahkannya antarpratinjau. Periksa kembali catatan dari revisi sebelumnya. Posisi kanvas disimpan per origin di browser, server membangun ulang otomatis setelah perubahan. Untuk build statis jalankan `node open.mjs export <folder> --out <folder-baru>`. Jangan publikasikan otomatis.

## Mengelola data Studio

Untuk pembuatan, inventaris, pembaruan dan audit gunakan [Studio Content](../../studio-content/SKILL.md). Jalankan `node open.mjs content lookup "<folder>" ID` bila hanya perlu menelusuri satu objek. Gunakan [aturan versi aplikasi](Versioning.md) untuk menentukan apakah nomor perlu dipertahankan atau dinaikkan. Nomor versi aplikasi terpisah dari revisi isi dan versi format data.

## Sumber Markdown untuk proyek baru

Gunakan node open.mjs init C:/proyek/.room "Nama Proyek" hanya untuk inisiasi proyek baru yang diotorisasi. Direktori proyek harus ada, .room harus baru. Perintah menyiapkan INDEX.md, enam domain dan folder changes. Gunakan `--capabilities web,api` bila kedua kemampuan itu relevan. Format data v1 memerlukan `schemaVersion` bernilai 1, ID proyek stabil dan `capabilities` yang boleh kosong. Jalankan node open.mjs C:/proyek/.room untuk membuka Studio. Tidak perlu menyimpan studio.json, mengubah Markdown menjadi JSON secara manual atau menduplikasi isi dokumen. Generator merakit model di memori. Tulis rincian bertahap. Gunakan judul H1 INDEX.md sebagai nama proyek.

Studio membaca penanda blok versi terdahulu tanpa menulis ulang sumber. Gunakan penanda Genora untuk blok baru. Jangan menggandakan blok dengan dua awalan berbeda.

Untuk data interaktif gunakan blok berpagar genora-data berisi objek JSON di dokumen pemiliknya. Setiap kolom cukup di satu tempat. Ikuti [pemetaan domain v1](../../studio-content/references/Model.md) dan [contoh lintas domain](../../studio-content/references/Examples.md). Hindari menyalin objek yang tidak didukung sumber.

## Kompatibilitas data tanpa schemaVersion

Tabel ini menjelaskan format lama yang tetap dapat dibaca Studio. Pertahankan struktur proyek asal. Jangan mengaktifkan v1 dengan menambahkan nomor skema saja. Jika migrasi diotorisasi, periksa identitas, relasi dan bukti dalam salinan kerja dahulu.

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

Untuk layar gunakan satu blok genora-canvas sesuai bagian Sinkronisasi. Lengkapi parent, actions, views, layers dan options di Experience. Dalam format lama, integrasi dan hasil uji mengacu ke ID layar. Jika target berulang, tambahkan label untuk memilih aksi. Jangan menulis ulang properti yang sama di dua domain. Kolom history boleh muncul di beberapa perubahan menurut urutan path. Tautan dokumen changes muncul otomatis. Dokumen modular memakai direktori domain dengan README.md. Semua tautan aset model Markdown relatif terhadap .room.

## Model dan bukti

Untuk proyek lama tetap dukung [contoh model lama](../scripts/change-site/demo/studio.json) atau --model eksplisit. Gunakan ID stabil, name, route, parent untuk hierarki, roles, requirement, goal, source, status, evidence, tests, components dan actions dengan label, to, api, data, result. Ikuti [kondisi layar](../../../standards/04-ui-states/standard.md) dan [acuan aset](../../../standards/05-responsive-assets/standard.md). Untuk model lama path tetap relatif ke folder model. PNG acuan dan aktual berdimensi sama menghasilkan sorotan selisih pixelmatch threshold 0,1. Review manual tetap diperlukan. options dan decision menyimpan alternatif dan keputusan. Gunakan tokens, components, tasks, history untuk katalog, dependensi dan riwayat. Untuk ERD, dependensi, alur backend dan arsitektur gunakan blok Mermaid pada dokumen terkait. Beri label rencana, bukti kode, lokal, staging dan produksi. Status Done memerlukan bukti dengan lingkup, tanggal, revisi dan lingkungan.

```powershell
node open.mjs scan C:/proyek/src C:/temp/routes.json
```

Simpan inventaris pada berkas baru di luar proyek. Periksa kandidat SCR-, cocokkan dengan layar yang sudah ada tanpa mengganti ID, lalu tetapkan fitur, platform dan variasi. Bila ada targets eksplisit, petakan manual. Hanya setelah penulisan disetujui, untuk kanvas kosong tanpa targets, gunakan `node open.mjs scan C:/proyek/src --apply C:/proyek/.room`. Pemindaian ini membaca ulang kode. Pastikan sumber tidak berubah sejak ditinjau. Pada skema lama ID otomatis tetap mengikuti pola lama.

Ikuti [pemilihan dan prototipe](../../studio-content/references/Selection.md) untuk membedakan persetujuan visual, persetujuan prototipe, implementasi dan verifikasi. Setelah persetujuan prototipe hybrid, ambil capture pada origin implementasi dengan revisi aplikasi yang berbeda melalui contoh di panduan tersebut. Untuk layar biasa tanpa prototipe kode, contoh lama `node open.mjs capture C:/proyek/.room http://127.0.0.1:3000 --apply login home` tetap berlaku bila ID cocok.

Capture menulis PNG lokal dan memperbarui views. Jika diizinkan, `node open.mjs baseline C:/proyek/.room --apply experience.md engineering.md` menulis genora-baseline pada Validation. Tinjau dahulu dengan `baseline "<folder>" --dry-run experience.md engineering.md`. Daftar kosong ditolak. Jika ada kunci hilang, gunakan `--apply --replace` hanya setelah pemilik menyetujui pengurangan cakupan. Hindari memasukkan dokumen Validation sendiri. Perintah lama dengan berkas JSON tetap tersedia.

Scan hanya mencari kandidat rute file umum dan path literal. Tinjau kode, guard, tombol, API, hak akses, rute dinamis dan alur kembali. Lengkapi model sebelum review. Capture menggunakan Chrome lokal profil terisolasi tanpa kredensial, HTTP loopback asal sama, GET/HEAD, rute eksplisit bebas efek samping, tiga ukuran viewport. Periksa bahwa halaman benar-benar siap. Jangan mengambil data pribadi atau menganggap screenshot login sebagai bukti halaman terlindung. Periksa hasil capture dan catat bukti. Perubahan hash perlu diperiksa.

## Peta layar, layer, dan pemilihan desain

Ikuti [Rules 05](<Rules/05 - Desain Visual dan Audit UI.md>) untuk pemetaan, eksplorasi dan revisi. Gunakan [pemilihan desain](../../studio-content/references/Selection.md) untuk identitas aset, pilihan visual, pendaftaran dan persetujuan prototipe kode, serah terima serta pembandingan visual. Tambahkan `--read-only` pada server untuk audit. Ekspor statik tidak dapat menyimpan persetujuan.

## Navigasi Studio 4.5.0

Antarmuka, nama menu, kontrol dan parameter `view` yang diterbitkan memakai bahasa Inggris. Tautan lama tetap terbaca. Gunakan `?view=Explore`, `?view=FeaturePassport&feature=FEAT-001` atau `?view=Changes&change=CHG-001&section=validation` sesuai tujuan. `Validation` adalah domain, sedangkan `Testing` membuka detail pengujian. Pertahankan bahasa sumber untuk judul, isi Markdown, istilah proyek, identitas layar, keputusan, bukti dan penanda bagian dokumen. Jangan menerjemahkan data tersimpan untuk mengikuti bahasa menu.


Gunakan navigasi Studio untuk membuka Overview, Documents, Review dan Canvas bila sesuai profil proyek. Documents memuat tautan ke indeks. Pada indeks, daftar berpoin tingkat teratas dengan setidaknya dua tautan teks ke dokumen lokal dan tanpa isi lain ditampilkan sebagai kisi responsif. Urutan dan tujuan mengikuti Markdown. Gunakan Browse untuk mencari dokumen, On this page untuk menyalin tautan subjudul atau membuka detail, dan Focus mode untuk membaca tanpa panel. Pada ponsel ketiga kontrol ditampilkan sebagai ikon. Escape menutup panel atau keluar dari mode fokus. Gunakan Previous dan Next di bawah artikel untuk berpindah berkas. Blok data Studio dapat dibuka di dalam dokumen. Tombol matahari atau bulan mengganti tema. Default mengikuti perangkat dan pilihan disimpan di browser per origin. Tidak mengubah model atau gambar desain.

Jalankan node open.mjs <folder-sumber> dari scripts/change-site. Direktori kosong pun membuka Overview tanpa menulis sumber. Gunakan Open Product untuk meninjau tujuan dan kebutuhan awal. Nama proyek berasal dari title model, judul dokumen pertama atau nama folder. Sidebar enam domain dapat ditutup dan dibuka. Pada proyek dengan antarmuka, akses Canvas lewat Experience. Untuk membuka langsung gunakan studio.html?view=Wireflow. Proyek tanpa antarmuka dapat memakai operasi dan kasus uji secara langsung. Dokumen statis tetap dapat dibuka melalui index.html jika tersedia.

Halaman Product menampilkan deskripsi, pratinjau isi dokumen produk per bagian dan progres checklist. Dokumen asli tetap menjadi acuan untuk rincian, tautan, gambar dan diagram. Jika belum ada dokumen, gunakan instruksi pembuatan brief.

Di Product → Requirements, telusuri fitur, layar dan operasi terkait. Inventaris fitur mengikuti ID fitur. Jika proyek hanya memiliki layar, tampilkan inventaris layar tanpa menebak jumlah fitur. Gunakan peran dan kriteria yang dipetakan untuk menelusuri kebutuhan.

Pada Sitemap, User flow dan Wireflow, **Reset layout** mengembalikan posisi kartu pada tampilan dan peran aktif. Zoom, posisi pandang, dan layar terpilih tetap sama. Gunakan **Fit all** untuk menyesuaikan seluruh peta atau **Focus screen** untuk memusatkan pilihan.

Gunakan stage di INDEX.md dan lastValidation di validation.md. Overview menampilkan hingga tiga perubahan aktif, atau tugas tersisa bila tidak ada perubahan aktif. Hambatan didahulukan, lalu prioritas dan kebaruan. Bila perlu, periksa pilihan desain tertunda, status tugas yang belum dikenali, temuan penghambat atau brief awal. Hanya layar Done dengan bukti yang dihitung sebagai selesai. Tugas dan checklist mempunyai perhitungan terpisah. Gunakan `events` dengan waktu dan ID terdampak untuk perubahan v1. Untuk format lama, isi history dari lama ke baru. Catatan review berasal dari draf lokal atau review.json. Buka ulang Overview setelah menyimpan penilaian. Hasil ini merupakan ringkasan bukti proyek saat build, bukan pemantauan produksi.

## Penggunaan token

Buka Explore → Utilities → Token usage. Sources menautkan dokumen berdasarkan ID dan menghitung persentase dari seluruh hasil filter sebelum paginasi. Tasks membandingkan riwayat estimasi per tugas dengan pemakaian aktual yang diimpor. Ikuti [protokol konteks](Context.md) untuk memilih sumber, menyimpan pengukuran dan membaca batas telemetri. Pada Validasi, jika perubahan PNG terlokalisasi, gunakan tautan potongan area aktual dan cek acuan lengkap bila diperlukan.

## Sinkronisasi lokal 4.5.0

Jalankan node open.mjs "<proyek>/.room" sekali. Pertahankan server selama peninjauan. Setelah simpan, node:fs memantau perubahan, menunggu 220 ms, membangun salinan baru dan mengganti hasil hanya jika valid. Tab aktif memeriksa revisi lokal tiap 800 ms, tab latar tiap 3 detik atau saat kembali aktif. Waktu total bergantung ukuran proyek dan komputer. Tidak ada inferensi AI. Instalasi awal dependensi melalui npm dapat memerlukan jaringan. Ekspor statis build.mjs tidak memantau sumber.

Markdown biasa memperbarui dokumen, pencarian, indeks dan estimasi penggunaan. Untuk proyek .room sertakan dokumen Markdown di dalamnya, termasuk subfolder perubahan. Hindari berkas rahasia. Abaikan folder tersembunyi, secrets, credentials, node_modules dan symlink pada penemuan tambahan. Gambar yang dirujuk di bawah sumber dipantau. Untuk peta layar gunakan tepat satu sumber.

- Pertahankan proyek lama dengan screens di studio.json atau model campuran 2.4 tanpa migrasi paksa.
- Untuk alur berbasis Markdown, tulis satu blok di experience.md atau satu bagian experience/*.md. Gunakan larik layar sesuai skema screens. Simpan aset relatif ke .room. Jangan buat studio.json untuk proyek baru. Pada v1 setiap layar, tindakan dan variasi tampilan memerlukan ID yang unik.

~~~genora-canvas
[
  {"id":"home","name":"Beranda","route":"/","actions":[{"id":"ACT-001","label":"Buka daftar","to":"list"}]},
  {"id":"list","name":"Daftar","route":"/daftar","parent":"home"}
]
~~~

Kanvas memakai ID, parent, actions, label, status dan views yang ditulis eksplisit. Jangan simpulkan hubungan dari prosa. Kesalahan JSON, dua sumber layar aktif atau target hilang menahan pratinjau terakhir. Perbaiki dan simpan ulang. Periksa log terminal. Saat memuat ulang, halaman aktif dipertahankan jika masih ada, kontrol sementara dapat kembali ke nilai awal. Periksa revisi sumber dan aset pada checklist serta draf sebelum memakai kembali bukti. Ekspor draf penting sebelum mengubah sumber.

## Pedoman dan serah terima 4.5.0
Setiap domain memiliki Pedoman implementasi yang dibuka per topik. Buka Engineering → Integration untuk melihat jejak tindakan serta kebutuhan database, kualitas, deployment dan operasi. Gunakan [kontrak fitur](Handoff.md). Data terisi bukan pengesahan. Lihat [daftar pedoman](Guidelines.md).

## Indeks saat pratinjau

Pada `.room` skema 1, `node open.mjs "<proyek>/.room" --sync --port 0` memperbarui indeks lokal setelah build berhasil. Identitas aset yang dipetakan, hash sumber dan referensi kode dibandingkan tanpa mengirim data ke layanan luar. Gunakan `--read-only` tanpa `--sync` untuk pratinjau hanya baca. Ikuti [urutan sinkronisasi](../../studio-content/references/Update.md#indeks-lokal) untuk pembaruan satu kali dan sumber lama. Setelah memasang dependensi, jalankan `node --test content.test.mjs` dari folder generator untuk pengujian model.

### Validation dan Testing

Buka Validation untuk melihat hasil per target, penghambat dan review manual. Testing memakai sumber yang sama. Retest memisahkan kasus unik dan celah cakupan. Pilihan perubahan hanya memfilter Retest. Coverage menyatukan filter matriks dan kesiapan. Cases & evidence menyimpan kelompok dan pencarian di URL. Show all cases tetap di daftar, sedangkan Back kembali ke kontrol asal. Visual menyediakan Wide preview bila layar penuh tidak tersedia. Gunakan tautan bagian, kasus atau riwayat untuk membagikan lingkup yang diperiksa. Lihat [standar bukti](../../../standards/10-evidence/standard.md) untuk interpretasi hasil.

### Operations

Gunakan rekaman layanan, lingkungan, monitor, insiden dan bukti yang sudah terdaftar. Tautan langsung memakai `?view=Operations&op_record=<id>`. Filter daftar memakai `op_service`, `op_env`, `op_status` dan `op_group`. Rujuk Technical 34–36 untuk perbandingan nama kunci konfigurasi, kecocokan bukti dan kontrol. Status pemulihan yang dilaporkan tidak menjamin adanya bukti yang sesuai. Runbook monitor hanya membantu insiden terkait pada lingkup yang sesuai. Jangan menyalin nilai konfigurasi atau kredensial ke instruksi. Dokumen dan ringkasan pemulihan lama tetap dapat dibaca tanpa inventaris terstruktur.

### Review manual

Pilih domain, standar atau kelompok untuk membatasi daftar. Tautan `?view=Review&rv_check=<id>#review-list` membuka satu butir di dalam daftar. `rv_status=needs-review` menampilkan bukti revisi terdahulu sesuai lingkup. Ubah status secara eksplisit untuk mengesahkannya kembali. Isi bukti dan tautan referensi di catatan yang sama, tanpa kredensial. Review manual tidak menjalankan tes.

Draf tersimpan di browser per proyek dan revisi. Sesi yang menulis bersamaan menggabungkan ID berbeda. Bila dua versi butir yang sama berbenturan, bandingkan sebelum memilih. Ekspor versi lokal sebelum meninggalkannya bila penyimpanan gagal. Periksa dampak impor sebelum mengganti draf. Ekspor tetap berupa `review.json` skema 1. Penyimpanan browser tidak mengubah berkas proyek.

Jika tersedia, buka Review → Saved drafts → Compare draft. Cocokkan Project ID atau Folder identity, waktu dan revisi. Folder yang pernah dipakai ulang dapat memuat draf proyek lain. Gunakan Export current draft untuk cadangan. Cancel mempertahankan salinan lokal. Replace draft mengganti salinan lokal pada proyek dan revisi aktif, tanpa menggabungkan isi. Tinjau kembali butir Needs review sebelum mengandalkan bukti lama. Pertahankan review.json yang rusak untuk pemulihan.

Untuk menyiapkan keluaran internal atau publik, gunakan [profil ekspor dan privasi Studio](Sharing.md).

## Aktivasi proyek

Gunakan folder proyek, bukan folder instalasi. `project detect` membedakan proyek baru, kode yang sudah ada, sumber Genora, sumber lama dan pilihan ambigu. `project route` menyarankan tujuan berdasarkan permintaan bahasa Indonesia atau Inggris. Periksa maksud sebenarnya sebelum bertindak.

- Setelah izin inisialisasi, `node open.mjs project start "<root>" --name "Library" --capabilities web,api` menyiapkan sumber dan instruksi pada folder baru. Perintah `init` lama juga memasang blok AGENTS.md. Perubahan petunjuk terdahulu dilindungi dengan salinan pemulihan. Jika penulisan petunjuk terganggu setelah dokumen dibuat, periksa hasil dan lanjutkan dengan `project guide`.
- Untuk proyek berisi kode, `project start` hanya memindai. Pada proyek terdokumentasi perintah ini membuat pratinjau impor. Pilihan semua produk mencakup inventaris yang diizinkan. Batasi dengan `--product` bila perlu. Jangan memindahkan dokumentasi lama. Ikuti [prosedur impor](../../studio-content/references/Import.md). Untuk pemasangan petunjuk yang diizinkan pada proyek terdaftar, gunakan `project guide "<root>"`. Pilihan sumber ambigu memerlukan resolusi sebelum menulis.
- Jalankan `node open.mjs project check "<root>" --feature FEAT-001` sebelum sinkronisasi untuk setiap fitur baru atau yang terpengaruh. Tambahkan `--file src/account.js --doc .room/engineering.md` jika cakupan kerja tidak tersedia dari Git. Ulangi kedua opsi sesuai kebutuhan. Gunakan identitas dan perubahan yang benar-benar ditinjau. Periksa status `blocked` dan `review` (kode keluar 1), dokumentasikan batas dan periksa kembali dalam batch. Health menggunakan penilaian yang sama dengan CLI tanpa filter pada waktu build. Buka ulang setelah perubahan. Opsi --doc hanya memilih lingkup dan tidak membuktikan revisi. Ikuti [alur pembaruan](../../studio-content/references/Update.md) untuk bukti dan sinkronisasi akhir.
- Sebelum menyimpulkan pekerjaan selesai, tinjau `workflow` dan `impact.regression`. Untuk pemeriksaan wajib gunakan `node open.mjs project check "<root>" --workflow --feature FEAT-001`. Ikuti [pemeriksaan bukti proses](<Rules/04 - Batch Testing dan Perbaikan.md#bukti-penyelesaian-di-genora>).
- Instruksi lokal membutuhkan host yang membacanya. Tidak ada proses latar yang menulis dokumentasi atau mengesahkan hasil. Bila plugin tidak tersedia, ikuti instruksi proyek dan laporkan pemeriksaan yang belum dapat dijalankan.
