# Instalasi Genora dan penggunaan luring

| Kebutuhan | Yang perlu disiapkan |
| --- | --- |
| Skill di Codex | Codex CLI dengan dukungan plugin dan salinan repositori Genora tepercaya. Plugin menyediakan panduan lokal. Model AI tetap disediakan oleh aplikasi yang menjalankannya. |
| Studio lokal standar | Node.js 22.12 atau lebih baru dan npm. Penyiapan awal dapat memerlukan jaringan. |
| Studio lokal dengan kit luring | Node.js 22.12 atau lebih baru, generator Genora dan kit runtime tepercaya yang cocok. Komputer tujuan tidak memerlukan npm. |
| Membaca hasil ekspor | Browser dan server berkas statik biasa. Pembaca tidak memerlukan Node.js, Codex atau model AI. |

## Pasang plugin lokal

Dari direktori utama repositori, jalankan perintah berikut. Pertahankan folder sumber marketplace dan buka sesi Codex baru jika daftar skill belum berubah.

```sh
codex plugin marketplace add .
codex plugin add genora@genora-local
codex plugin list --marketplace genora-local
```

## Siapkan Studio

Jalankan semua perintah berikut dari `plugin/skills/development-workflow/scripts/change-site`. Ganti teks dalam tanda kurung sudut dengan nilai sebenarnya.

Deteksi dan pemilihan alur melalui `project detect` serta `project route` hanya membutuhkan Node dan berkas plugin. Keduanya dapat berjalan sebelum persiapan runtime dan tidak memasang dependensi. Untuk membuka Studio secara luring, siapkan runtime atau impor kit lebih dahulu. Pemeriksaan instalasi memuat modul perender. Pastikan diagram yang sebenarnya tetap terbaca melalui contoh lokal.

1. Jalankan `node open.mjs doctor` untuk memeriksa lingkungan dan runtime. Untuk otomatisasi, gunakan `node open.mjs doctor --strict`. Perintah ini keluar dengan kode 1 bila `offlineReady` atau `runtime.verified` belum benar atau status runtime belum `ready`. Tanpa flag tersebut, kegagalan kesiapan tetap ditampilkan dalam JSON. Gunakan `node open.mjs supply` untuk melihat inventaris dependensi dari berkas pengunci.
2. Pilih `node open.mjs prepare` jika akses ke registry diperbolehkan. Gunakan `node open.mjs prepare --offline` jika runtime sudah tersedia atau cache npm sudah lengkap. Jika komputer tujuan tidak memiliki npm, gunakan kit di bawah.
3. Buka proyek dengan `node open.mjs "<sumber>" --read-only --port 0` dan kunjungi alamat lokal yang ditampilkan. Lihat **Operations → Genora Doctor** atau buka pemeriksaan dari **Explore → Technical & Operations**.

Jika runtime rusak, jalankan `node open.mjs repair` atau `node open.mjs repair --offline`. Perbaikan menyiapkan generasi runtime baru secara terpisah. Jalankan `node open.mjs doctor` lagi untuk memeriksa hasilnya.

## Pindahkan runtime dengan kit luring

Pastikan sistem operasi, arsitektur prosesor, libc bila relevan, ABI Node.js, versi plugin dan isi `package-lock.json` sama di kedua komputer. Jangan menyalin folder profil pengguna.

1. Pada komputer sumber dengan runtime terverifikasi, jalankan `node open.mjs offline pack "<berkas-baru.kit>"`.
2. Pada komputer tujuan, jalankan `node open.mjs offline inspect "<berkas.kit>"`. Cocokkan SHA-256 dengan nilai resmi dari pengelola kit melalui saluran tepercaya yang terpisah. Jika nilai tidak tersedia atau berbeda, hentikan pemasangan.
3. Jalankan `node open.mjs offline install "<berkas.kit>" --sha256 "<SHA-256-tepercaya>"` lalu `node open.mjs doctor`. Buka proyek dengan perintah baca saja di atas.

## Baca hasil ekspor

Untuk tinjauan internal, jalankan `node open.mjs export "<sumber>" --out "<folder-baru>"`. Sajikan hanya folder hasil melalui server statik lokal dan buka alamatnya di browser. Ekspor internal dapat memuat informasi privat. Untuk profil Public, ikuti [panduan berbagi](Sharing.md).

## Kenali masalah sebelum memperbaiki

Jalankan perintah dari folder generator. Ganti `<sumber>` dengan folder dokumentasi yang sudah dipilih. Jika sumber masih meragukan, mulai dengan `node open.mjs project detect "<proyek>"`.

| Gejala | Periksa | Pemulihan dan verifikasi |
|---|---|---|
| Studio tidak terbuka atau runtime tidak lengkap | Periksa `runtime.state` dan `offlineReady` melalui `node open.mjs doctor`. | Ikuti [penyiapan atau perbaikan runtime](#siapkan-studio). Untuk komputer luring tanpa cache lengkap gunakan [kit yang cocok](#pindahkan-runtime-dengan-kit-luring). Ulangi `doctor --strict` dan buka contoh baca saja. |
| Health menunjukkan indeks belum dibuat | Pastikan Markdown ada, lalu jalankan `node open.mjs content update "<sumber>" --dry-run`. | Tinjau perubahan. Setelah mendapat izin, [perbarui indeks](../../studio-content/references/Update.md#indeks-lokal) dan ulangi pratinjau hingga tidak ada selisih. |
| Indeks rusak atau ada penulis lain | Simpan salinan dokumen dan hentikan perubahan pada bagian terkait. | Ikuti [pemulihan lokal](../../studio-content/references/Update.md#integritas-dan-pemulihan-lokal). Periksa status integritas, revisi, relasi dan bukti setelah pemulihan. |
| ID, rute atau tautan tidak ditemukan | Jalankan `node open.mjs content audit "<sumber>" --compact`. Telusuri berkas pemilik dan tujuan rujukan. | Perbaiki rujukan yang disetujui di sumber, pertahankan ID yang masih digunakan dan ulangi audit. Periksa tujuan tautan di Studio. Untuk ekspor, tautkan dokumen Markdown atau lampiran gambar dan PDF yang didukung. Simpan jalur log teks di rekaman bukti. Jika perlu, tulis jalurnya sebagai teks biasa di panduan lokal. |
| Metadata lama mendapat peringatan | Bandingkan informasi tersimpan dengan arti bidang saat ini. Buka proyek dalam mode baca saja. | Pertahankan data lama dan [tinjau usulan pemetaan](../../studio-content/references/Import.md). Pastikan ID dan riwayat tetap terbaca tanpa menjadikan data yang meragukan sebagai bukti. |
| Dua sumber bertentangan | Bandingkan revisi, simpan kedua salinan dan identifikasi pemilik keputusan. | Tentukan sumber yang sah sebelum menulis. Ulangi deteksi dan pemeriksaan. Pemulihan indeks tidak menyelesaikan pertentangan isi. |

## Perbarui dan pulihkan instalasi

Gunakan generator terkini dari checkout tepercaya di luar cache Codex. Pertahankan lokasi marketplace asal. Tutup server lama sebelum mengganti plugin. Simpan cadangan konfigurasi privat sesuai kebijakan perangkat. Genora memeriksa perubahan konfigurasi melalui hash lokal dan tidak menyalin kredensial.

1. Siapkan runtime versi yang terpasang dan versi tujuan. Jalankan `node open.mjs lifecycle plan "<repo>"`. Untuk membandingkan isi ZIP yang sudah diekstrak, tambahkan `--artifact "<folder-plugin>"`. Pastikan hanya satu versi terpasang di cache genora-local. Bagian `incomplete` mencantumkan folder tanpa manifest yang dilewati dan tetap disimpan. Periksa hasilnya. Kecocokan snapshot tidak membuktikan keaslian sumber.
2. Ulangi perintah yang sama dengan `--confirm <confirm>`. Studio menguji ekspor contoh dari kedua salinan dan menyimpan plugin terpasang, marketplace lokal dan kit runtime di `~/.genora/recovery-v1/installations/<checkpoint>`. Simpan ID yang dikembalikan secara terpisah. Jika perintah gagal, tunda pembaruan.
3. Bila sumber marketplace sama, cukup jalankan `codex plugin add genora@genora-local`. Saat beralih lokasi, termasuk untuk rollback, periksa `codex plugin list --marketplace genora-local`. Pastikan marketplace tersebut hanya memuat Genora, catat jalur semula dan simpan checkpoint terlebih dahulu. Lepas registrasi lama dengan `codex plugin marketplace remove genora-local` lalu jalankan perintah pemasangan Codex di awal panduan dari lokasi tujuan. Jika gagal, daftarkan kembali sumber sebelumnya. Jalankan kembali pratinjau dan pastikan `identical` bernilai `true`. Periksa juga daftar plugin dan buka proyek baca saja.
4. Untuk kembali, jalankan `node open.mjs lifecycle restore <checkpoint>`. Periksa versi lalu ulangi dengan `--confirm <checkpoint>`. Studio memeriksa kembali kit, memulihkan runtime bila perlu dan menguji ekspor. Jika folder runtime lama rusak dan masih terisi, hentikan dan periksa terpisah. Aktifkan melalui perintah pemasangan Codex dari folder marketplace yang dikembalikan. Untuk maju kembali, ulangi pemasangan dari repo tujuan. Jalankan perintah pemulihan dari checkout terbaru meskipun versi lama belum mengenalnya.

## Riwayat dan pelepasan plugin

- Setelah pindah, jalankan `node open.mjs storage "<baru>" --relink-from "<asal>" --task <ID>`. Periksa kecocokan dokumen dan jumlah pengukuran. Ulangi dengan `--confirm <confirm>` untuk menyalin riwayat satu tugas ke tujuan kosong. Bila asal sudah tidak tersedia, gunakan jalur absolut asli. Hash Markdown pada cache harus cocok. Indeks dan bukti tidak disalin.
- Jalankan `node open.mjs storage "<proyek>" --uninstall-preview` untuk melihat ukuran logis data yang tetap tersimpan. Hanya jika ingin melepas plugin, gunakan `codex plugin remove genora@genora-local`. Pembersihan cache terpisah dari pelepasan plugin. Pertahankan proyek, bukti, konfigurasi, riwayat dan checkpoint pemulihan.

## Uji portabilitas untuk pemelihara

Jalankan `node portability-check.mjs` dari generator pada setiap target. Gunakan `npm_config_cache` untuk menunjuk cache npm yang sudah lengkap, atau tambahkan `--online` untuk mengizinkan pengunduhan dependensi. Skrip memerlukan npm dan ruang sementara untuk beberapa instalasi. Pemeriksaan tanpa npm tetap berjalan dengan PATH terisolasi. Pengujian tidak mengubah jaringan sistem.

Untuk memeriksa pembaruan, rollback, pemasangan ulang dan pelepasan, sertakan `--codex "<lokasi executable Codex>" --previous "<folder plugin lama tepercaya>"`. Gunakan checkout lengkap dengan snapshot valid dan rilis lama yang berbeda. Skrip memakai profil Codex sementara. Hasil `host: skipped` berarti siklus Codex belum diuji.

Matriks target mencakup Windows, macOS dan Linux pada x64 dan arm64 dengan Node 22.12 dan versi kerja. Jalankan pada host yang cocok dengan setiap target, termasuk libc Linux yang dipakai. Catat keluaran JSON tiap host secara terpisah. Ketersediaan paket di lockfile tidak membuktikan dukungan runtime.

## Laboratorium pemelihara

Untuk memeriksa satu perjalanan lengkap dari folder generator yang dependensinya telah disiapkan, jalankan `node lab-journey.browser.mjs` pada Node 24 dengan Chrome. Skenario menggunakan proyek buku sementara, pilihan visual sintetis, prototipe, API loopback, SQLite, pemeriksaan dokumentasi dan bukti eksekusi. Proyek uji dibuat dalam direktori temporer terpisah dan dibersihkan setelah proses berakhir. Persetujuan dalam simulasi tidak berlaku untuk produk pengguna. Gunakan `node full-stack.browser.mjs` untuk memeriksa penelusuran balik kontrak, ERD dan navigasi pada dua lebar layar.
