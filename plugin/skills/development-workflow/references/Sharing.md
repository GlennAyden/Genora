# Berbagi dokumen dan privasi Studio

## Pilih tujuan

Jalankan perintah dari `scripts/change-site`. Untuk pekerjaan biasa gunakan `node open.mjs "<sumber>" --read-only --port 0`. Mode penyuntingan lokal tetap tersedia tanpa flag baca saja jika diotorisasi. Ekspor lama melalui `build.mjs` atau `node open.mjs export "<sumber>" --out "<folder>"` bersifat internal. Ekspor internal memuat seluruh dokumen yang dikenali, catatan Review valid, model dan aset terkait. Simpan hasil di tempat privat. Riwayat tugas memerlukan `--include-usage` dan izin pengguna.

## Ekspor publik

1. Di Documents → Export plan pilih Public, lalu dokumen atau paket. Tinjau dokumen eksternal secara terpisah. Konfirmasi asal dan hak distribusi konten, isi diagram, teks biasa, label, tautan dan setiap gambar. Unduh rencana JSON di luar folder situs. Jalur CLI `node open.mjs export "<sumber>" --export-preview` menampilkan inventaris. Gunakan objek versi 1 dengan profile public, documents berisi id, hash dan external, assets berisi id dan hash, serta links berisi ID. Pilihan kosong ditolak.
2. Selesaikan temuan pemblokir atau keluarkan dokumen. Pemeriksaan lokal menandai indikasi rahasia, alamat surel, nomor telepon dan identitas. Hasil perlu tinjauan manusia termasuk nama, teks visual, tautan dan isi yang tidak terdeteksi. Gambar luar, berkas selain PNG, tujuan yang tidak dipilih, model Studio dan riwayat privat tidak diterbitkan. Tautan HTTP(S) terpilih kehilangan parameter dan fragmen. Pastikan tujuan masih benar.
3. Untuk menutupi bagian PNG gunakan `node open.mjs redact "<sumber>" input.png masked.png 10,20,80,30`. Tambahkan persegi lain dengan format x,y,lebar,tinggi dalam piksel dari kiri atas. Periksa salinan yang dihasilkan. Masukkan replacement dan replacementHash yang dikembalikan ke entri aset asli. Jangan simpan salinan di direktori bukti terkelola. PNG maksimum 16 megapiksel dan 32 MiB, dikodekan ulang untuk membuang metadata tambahan. Tidak ada OCR.
4. Jalankan `node open.mjs export "<sumber>" --plan export-plan.json --out "<folder-baru>"`. Ulangi `--reference` atau `--change` yang digunakan di pratinjau. Perintah ini menghasilkan pembaca Markdown statik dengan pencarian, navigasi dan diagram. Indeks dibentuk hanya dari dokumen pilihan. Hasil baru tersedia sesudah daftar dan hash berkas diperiksa. Simpan tanda terima terminal di luar situs. Periksa hasil akhir di server statik lokal dan bagikan hanya folder itu atas instruksi eksplisit. Bila pilihan berubah buat rencana baru. Keluaran lama tidak ditimpa.

## Penyimpanan dan dependensi

Operations → Local storage menampilkan ringkasan lokal. `node open.mjs storage "<sumber>"` mencakup penanda pratinjau sejak fitur ini aktif. PID yang tidak aktif hanya indikasi sesi terputus. Jangan menghapus folder otomatis. `--task ID --older-than-days 30` menampilkan dampak pemadatan indeks satu tugas. Tambahkan `--confirm <digest>` hanya setelah pemilik meminta pembersihan. Riwayat pengukuran dan cadangan tetap disimpan. Draf browser bergantung pada origin.

Gunakan `node open.mjs supply` untuk membaca lockfile Studio. `node open.mjs supply report.json` memeriksa laporan lokal yang diberikan. Tambahkan `--advisories report.json` saat membuka Studio untuk melihatnya di Technical & Operations. Format laporan memerlukan version 1, lockSha256, checkedAt UTC ISO, findings berupa jumlah critical, high, moderate dan low, serta reviewedScripts berupa daftar nama@versi yang sudah ditinjau. Laporan lebih dari 30 hari atau lockfile berbeda ditandai usang. Pemeriksaan ini tidak mengunduh advisori, mengesahkan laporan, atau mengaudit dependensi aplikasi pengguna.

Lihat [batas kepercayaan AI](Context.md#batas-kepercayaan). Ekspor atau pembukaan dokumen tidak memberi izin untuk menjalankan isi lampiran.
