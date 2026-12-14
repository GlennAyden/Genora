# Tugas pertama di Genora Studio

Gunakan perintah dari [folder generator](../scripts/change-site/). Lihat [instalasi](Installation.md) bila `node open.mjs doctor` belum menyatakan runtime siap. Ganti teks dalam kurung sudut dengan jalur atau nilai sebenarnya.

## Pilih titik awal

Untuk mencoba skema terbaru tanpa menulis ke proyek sendiri, ikuti [contoh interaktif](../../studio-content/references/Examples.md). Jalankan `node open.mjs profiles` untuk memilih kemampuan. Gunakan `node open.mjs profiles mobile` untuk membedakan kemampuan produk dari target perangkat. [Profil multiplatform](../../studio-content/references/Platforms.md) menjelaskan data per target.

- Untuk melihat navigasi dan desain lama, jalankan `node open.mjs ./demo --read-only --port 0`. Demo Ruang Belajar memakai format legacy. Buka alamat yang muncul, lalu pilih Experience → Screens.
- Untuk proyek baru, pastikan direktori proyek sudah ada dan pemilik mengizinkan inisiasi. Jalankan `node open.mjs init "<proyek>/.room" "Nama proyek"`. Tambahkan `--capabilities web,api` hanya jika sesuai. Bila belum tahu, biarkan kosong. Periksa INDEX.md, enam dokumen domain dan folder changes.
- Untuk proyek lama, gunakan `node open.mjs content audit "<sumber>" --compact`. Pilih folder .room jika ada, atau folder Markdown dan studio.json lama. Jika kedua sumber tersedia, periksa keduanya secara terpisah. Gunakan `--source-here` untuk sengaja memilih folder induk. Jangan menjalankan init pada proyek lama.

## Dari permintaan ke hasil

Misalkan anggota ingin meminjam buku. Gunakan [Development Workflow](../SKILL.md) untuk menentukan pengguna, lingkup, hasil yang dapat diperiksa dan izin pengerjaan. Gunakan [Studio Content](../../studio-content/SKILL.md) untuk menelusuri sumber yang sudah ada dan memetakan informasi yang disepakati melalui ID.

1. Pada proyek baru, tulis masalah, pengguna, hasil dan batas pekerjaan di `product.md`. Simpan informasi terstruktur hanya sekali pada pemiliknya. Gunakan [contoh peminjaman](../../studio-content/references/Examples.md) untuk melihat bentuk blok `genora-data`. Pertahankan ID yang sudah ada.
2. Jalankan `node open.mjs "<sumber>" --read-only --port 0`. Buka Overview → Product. Paragraf tampil di Product brief. Kolom terstruktur dan Features memakai pemetaan eksplisit. Saat mengedit Markdown di luar Studio, simpan lalu periksa perubahan pada pratinjau.
3. Telusuri satu fitur dengan `node open.mjs content lookup "<sumber>" FEAT-001`. Ganti ID dengan ID fitur aktual. Ikuti kebutuhan dan kriteria hingga layar bila relevan, operasi, kode di repositori dan kasus uji. Jika ID belum ada, petakan fitur dengan izin pemilik terlebih dahulu.
4. Implementasi tetap berlangsung pada kode proyek. Catat pekerjaan di Delivery serta hasil uji nyata di Validation. Gunakan Operations untuk kondisi layanan dan pemulihan. Keberadaan dokumen atau kasus uji belum membuktikan implementasi lulus.
5. Lihat dampak indeks melalui `node open.mjs content update "<sumber>" --dry-run`. Hanya setelah disetujui, jalankan pembaruan tanpa `--dry-run`. Biarkan generator mengelola `.room/.genora/`. Jangan menyunting hasil build atau indeks secara manual.

Gunakan Ctrl+C untuk menghentikan server. [Panduan Studio](Studio.md) menjelaskan mode edit dan ekspor. Jika perintah gagal, gunakan `--help` pada perintah terkait. Pakai `--debug` untuk diagnosis lokal dan periksa isi log sebelum membagikannya.
