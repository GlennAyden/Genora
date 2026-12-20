# Peralihan dan pembersihan implementasi

Terapkan saat perubahan signifikan dapat mengganti perilaku, kode, tampilan, rute, penyimpanan, tes atau konfigurasi. AI menilai setiap bagian yang berubah meskipun belum ada catatan pengganti. Utamakan memperbaiki jalur yang ada bila masih sesuai. Gunakan satu implementasi utama untuk perilaku yang sama.

## Identifikasi dari bukti

1. Bandingkan sebelum dan sesudah melalui Git, sumber proyek, indeks lama, pemetaan simbol dan kontrak. Temukan bagian yang digantikan seluruhnya atau sebagian. Periksa implementasi paralel, salinan, ekspor, impor, rute, pemanggil langsung dan dinamis, konfigurasi, flag, gaya, aset, dokumentasi serta tes yang masih menunjuk versi lama.
2. Telusuri pemilik, konsumen bersama dan target di luar modul. Periksa dukungan proyek lama, ekstensi, pemanggil eksternal, tugas terjadwal dan dependensi tidak langsung. Pencarian teks kosong tidak membuktikan keamanan penghapusan.
3. Untuk perubahan yang mengganti kode, tautkan asal, pengganti, pemakai, cara menguji dan cara memulihkan pada Plan atau task yang sama. Bila tidak ada pengganti, cukup catat kesimpulan relevan pada review. Hindari membuat catatan kosong.

## Satu sumber untuk task penggantian

Pada task Delivery terkait, `replacements` bersifat opsional untuk proyek lama. Gunakan jalur relatif terhadap akar proyek tanpa rahasia. Tambahkan `#simbol` jika hanya satu fungsi diganti. Tautkan ke kasus yang sama dalam Validation.

~~~json
"replacements": [
  {"from":"src/old.ts#previous","to":"src/current.ts#current","disposition":"remove",
   "reason":"Pemanggil sudah dialihkan ke satu fungsi utama.",
   "consumers":["src/client.ts"],"rollback":"Pulihkan ekspor previous dan pemanggil dari revisi pembanding.",
   "caseIds":["CASE-001"]}
]
~~~

Gunakan nilai `remove` atau `retain` persis seperti tertulis. Jika asal dan tujuan berada dalam satu berkas, sebutkan dua simbol berbeda. Pencatatan tidak lengkap, jalur identik atau keputusan yang tidak dikenali harus dikoreksi sebelum diterima.

Gunakan `retain` dan `reason` bila masih ada kontrak atau pemakai yang sah. Nyatakan siapa yang memakai, kapan perlu ditinjau dan tes kompatibilitasnya. Pertahankan penghubung minimal bila memungkinkan. Jangan menggandakan logika di balik penghubung.

Untuk pekerjaan baru, catat alasan, pemakai dan langkah pemulihan pada tugas penggantian atau tautkan bagian Plan yang memuatnya. Contoh ini menggunakan `reason`, `consumers` dan `rollback` pada catatan yang sama. Penjelasan itu ditinjau AI bersama pemilik kode. Pemeriksaan otomatis terbatas pada bukti yang dapat dibaca. Proyek lama tetap memakai metadata yang tersedia.

## Urutan dan bukti

- Rencanakan tes perilaku utama, kegagalan, konsumen terdampak, regresi dan jalur kompatibilitas. Siapkan jalan kembali sebelum peralihan. Untuk bug, simpan tes permanen yang mereproduksi pemicunya.
- Lengkapi pengganti dan alihkan pemakai. Ikuti [aturan batch](<Rules/04 - Batch Testing dan Perbaikan.md>). Bila perlu membuktikan pengganti dahulu, selesaikan task peralihan beserta batch sebelum task pembersihan. Jangan menghapus bukti kegagalan atau melemahkan tes agar lolos.
- Setelah pengganti dan peralihan terbukti, AI menghapus kode usang yang berada dalam lingkup persetujuan, impor, flag, rute dan dependensi yang tersisa. Periksa diff lalu uji perubahan pembersihan dalam batch lengkap. Pastikan pemakai menggunakan pengganti dan hanya ada satu jalur utama. Perbarui dokumentasi aktif, pertahankan riwayat.
- Lindungi karya pengguna, data, migrasi yang sudah berlaku, arsip, artefak bersama dan jalur kompatibilitas yang masih dibutuhkan. Jika berisiko kehilangan data, akses kurang atau masih ragu atas konsumen, tahan penghapusan tersebut. Catat alasan dan dampak. Minta keputusan hanya jika material.
- `project check` menyajikan `quality.replacements` bila ada temuan atau catatan. Pemeriksa hanya membaca sumber terbatas. Baca jumlah yang diperiksa dan tersisa per tugas. Periksa pemakai dinamis, alias, simbol privat dan hubungan antarbahasa secara terpisah. Hasil cocok pada pemeriksaan statis masih memerlukan uji pemanggil yang nyata. Temuan otomatis adalah bantuan untuk peninjauan AI. Tidak ada perintah yang menghapus kode pengguna secara otomatis. Tutup setelah hasil tes, keterbatasan dan keputusan menjadi bagian Review.
