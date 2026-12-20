# Tugas pertama di Genora Studio

Gunakan perintah dari [folder generator](../scripts/change-site/). Lihat [instalasi](Installation.md) bila `node open.mjs doctor` belum menyatakan runtime siap. Ganti teks dalam kurung sudut dengan jalur atau nilai sebenarnya.

## Mulai dari folder kosong

Gunakan langkah ini hanya untuk proyek baru yang sudah diizinkan. Siapkan [Studio](Installation.md#siapkan-studio) atau [kit luring](Installation.md#pindahkan-runtime-dengan-kit-luring) dahulu. Dari folder generator, ganti `<proyek>` dengan jalur absolut folder kosong yang sudah ada di luar instalasi. Contoh ini memakai web dan API.

```sh
node open.mjs doctor --strict
node open.mjs init "<proyek>/.room" "Tasks" --capabilities web,api
node open.mjs project detect "<proyek>"
node open.mjs "<proyek>/.room" --read-only --port 0
```

Jika pemeriksaan pertama gagal, selesaikan masalah runtime sebelum melanjutkan. Deteksi sesudah inisiasi akan menunjukkan proyek Genora. Buka alamat lokal dari terminal, pilih **Overview → Open Product** dan baca panduan di Product. Tekan **Ctrl+C** untuk menghentikan pratinjau.

## Pilih titik awal

Untuk mencoba skema terbaru tanpa menulis ke proyek sendiri, ikuti [contoh interaktif](../../studio-content/references/Examples.md). Jalankan `node open.mjs profiles` untuk memilih kemampuan. Gunakan `node open.mjs profiles mobile` untuk membedakan kemampuan produk dari target perangkat. [Profil multiplatform](../../studio-content/references/Platforms.md) menjelaskan data per target.

- Untuk melihat navigasi dan desain lama, jalankan `node open.mjs ./demo --read-only --port 0`. Demo Ruang Belajar memakai format legacy. Buka alamat yang muncul, lalu pilih Experience → Screens.
- Untuk proyek baru, [ikuti langkah inisiasi](#mulai-dari-folder-kosong) dengan kemampuan yang sesuai. Bila belum tahu, biarkan kosong. Periksa INDEX.md, enam dokumen domain dan folder changes.
- Untuk proyek lama, gunakan `node open.mjs content audit "<sumber>" --compact`. Pilih folder .room jika ada, atau folder Markdown dan studio.json lama. Jika kedua sumber tersedia, periksa keduanya secara terpisah. Gunakan `--source-here` untuk sengaja memilih folder induk. Jangan menjalankan init pada proyek lama.

## Melanjutkan proyek

| Kebutuhan | Langkah berikut |
|---|---|
| Kode sudah ada tanpa catatan Genora | Mulai dari [pratinjau impor](../../studio-content/references/Import.md). Periksa hasil bersama kode sebelum mencatat fitur. |
| Ada koreksi kecil atau fitur baru | Pilih [skala perubahan](Studio.md#skala-perubahan). Lihat pekerjaan di Changes dan urutannya di Delivery. |
| Rencana siap diperiksa | Ikuti [perencanaan](Goal-Driven.md#phased-development-planning). Cocokkan peta yang terlihat dengan kriteria dan batas izin. |
| Implementasi selesai | Ikuti [batch pengujian dan regresi](<Rules/04 - Batch Testing dan Perbaikan.md>). Buka Validation → Testing untuk melihat hasil per target. |
| Pekerjaan berpindah sesi | Ikuti [serah terima](Goal-Driven.md#validasi-tujuan-dan-kelanjutan-lintas-alat). Jika status belum diketahui, buka sumber atau bukti yang ditunjuk sebelum melanjutkan. |

## Dari permintaan ke hasil

Misalkan anggota ingin meminjam buku. Gunakan [Development Workflow](../SKILL.md) untuk menentukan pengguna, lingkup, hasil yang dapat diperiksa dan izin pengerjaan. Gunakan [Studio Content](../../studio-content/SKILL.md) untuk menelusuri sumber yang sudah ada dan memetakan informasi yang disepakati melalui ID.

1. Pada proyek baru, tulis masalah, pengguna, hasil dan batas pekerjaan di `product.md`. Simpan informasi terstruktur hanya sekali pada pemiliknya. Gunakan [contoh peminjaman](../../studio-content/references/Examples.md) untuk melihat bentuk blok `genora-data`. Pertahankan ID yang sudah ada.
2. Jalankan `node open.mjs "<sumber>" --read-only --port 0`. Buka Overview → Product. Paragraf tampil di Product brief. Kolom terstruktur dan Features memakai pemetaan eksplisit. Saat mengedit Markdown di luar Studio, simpan lalu periksa perubahan pada pratinjau.
3. Telusuri satu fitur dengan `node open.mjs content lookup "<sumber>" FEAT-001`. Ganti ID dengan ID fitur aktual. Ikuti kebutuhan dan kriteria hingga layar bila relevan, operasi, kode di repositori dan kasus uji. Jika ID belum ada, petakan fitur dengan izin pemilik terlebih dahulu.
4. Implementasi tetap berlangsung pada kode proyek. Catat pekerjaan di Delivery serta hasil uji nyata di Validation. Gunakan Operations untuk kondisi layanan dan pemulihan. Keberadaan dokumen atau kasus uji belum membuktikan implementasi lulus.
5. Lihat dampak indeks melalui `node open.mjs content update "<sumber>" --dry-run`. Hanya setelah disetujui, jalankan pembaruan tanpa `--dry-run`. Biarkan generator mengelola `.room/.genora/`. Jangan menyunting hasil build atau indeks secara manual.

Gunakan Ctrl+C untuk menghentikan server. [Panduan Studio](Studio.md) menjelaskan mode edit dan ekspor. Jika perintah gagal, [periksa gejala dan pemulihan](Installation.md#kenali-masalah-sebelum-memperbaiki) atau gunakan `--help` pada perintah terkait. Pakai `--debug` untuk diagnosis lokal dan periksa isi log sebelum membagikannya.
