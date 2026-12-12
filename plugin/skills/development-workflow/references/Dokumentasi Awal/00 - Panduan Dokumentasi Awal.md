---
tags: [dokumentasi, web-development]
jenis: panduan
---
> **Referensi format 1.x.** Untuk 2.3 gunakan [enam domain dan tiga dokumen perubahan](../Studio.md) serta [protokol aktif](../Context.md). Jumlah dokumen dan lokasi bukti lama hanya berlaku untuk proyek 1.x.


# Dokumentasi awal

Folder ini menyimpan 14 panduan/template sumber. Saat menyusun atau melengkapi dokumentasi awal proyek, wajib sediakan 14 dokumen 01–14 secara terpisah. Baca setiap template sebelum mengisi dokumennya; jangan menggabungkan atau melewatkan dokumen untuk menghemat konteks. Isi berdasarkan bukti proyek. Informasi yang belum diketahui ditandai belum ditentukan dengan kebutuhan klarifikasinya; bagian tidak berlaku diberi alasan. Jangan membuat hasil riset, keputusan, atau bukti pengujian fiktif. Dokumen tidak cukup berupa judul kosong atau tautan saja.

Semua dokumen wajib tersedia, tetapi kedalamannya berkembang sesuai tahap. Sebelum implementasi terkait, kebutuhan dan kontraknya harus cukup jelas. Bukti hasil baru diisi setelah tindakan nyata. Perubahan fitur berikutnya memperbarui dokumen terdampak, bukan membuat ulang 14 dokumen.

## Rancangan dan review seluruh dokumen

Setiap dokumen 01–14 menghasilkan rancangan awal siap direview dengan subbagian sesuai kebutuhan proyek, usulan konkret, kebutuhan rincian dan checklist item ber-ID stabil. Terapkan [protokol rancangan dan review](<../Rules/07 - Rancangan dan Review Inisiasi.md>) pada semuanya; jangan menetapkan struktur satu produk sebagai template universal. Bagian wajib yang tidak relevan diberi alasan, bukan dibiarkan kosong.

## Urutan pembahasan utama

ID 01–14 mengikuti urutan baru untuk inisiasi berikutnya. Dokumen 05 dan 06 tetap dibahas berulang. Riwayat ID lama dijelaskan pada [peta migrasi](<../Migrasi/01 - Peta ID Dokumentasi Awal.md>); jangan menomori ulang proyek lama tanpa migrasi yang diotorisasi. Urutan utama berikut iteratif: temuan baru boleh membuka kembali dokumen terdampak; jangan memperlakukannya sebagai waterfall sekali lewat.

| Fokus | Urutan dokumen | Hasil review yang diperlukan |
|---|---|---|
| 1. Tujuan dan kebutuhan | 01 Brief → 02 Riset Pengguna → 03 Scope/MVP → 04 PRD | Masalah, bukti/asumsi, batas, kebutuhan dan kriteria awal jelas. |
| 2. Alur dan kelayakan | 05 Sitemap/User Flow ↔ 06 Rancangan Teknis | Alur, arsitektur, tech stack, integrasi dan risiko kelayakan saling cocok. |
| 3. Kontrak sistem | 07 Hak Akses/Keamanan → 08 Model Data/Kamus Data → 09 API/Integrasi | Identitas, izin, kepemilikan/persistensi data dan komunikasi antarkomponen cukup jelas. |
| 4. Pengalaman pengguna | Finalisasi 10 UX/UI → 11 Konten | UX dan konten mengikuti kontrak yang cukup jelas serta kelayakan teknis yang ditinjau. |
| 5. Validasi dan pelaksanaan | 12 Pengujian/Kriteria Penerimaan → 13 Backlog/Development → 14 Risiko Operasional/Rilis | Strategi pembuktian, pekerjaan dan operasi/risiko/rencana rilis dirinci oleh pemiliknya. |

Pada sesi tanya-jawab, tetap satu dokumen aktif. Saat 05 dan 06 dibahas berulang, catat pertanyaan silang dan arahkan pembaruan ke pemilik topiknya; jangan menggandakan keputusan teknis di 05 atau mengambil alih alur pengguna di 06. Tautkan keputusan antar-sumber.

Kriteria keberhasilan/penerimaan, keamanan, batas biaya dan risiko operasional dipertimbangkan sejak Brief/Scope/PRD serta checkpoint teknis. Urutan 07 atau 12–14 menunjukkan fokus perincian, bukan waktu pertama hal itu dipikirkan. Eksplorasi visual boleh lebih awal. Finalisasi bagian UX yang bergantung pada keputusan teknis menunggu hasil checkpoint untuk lingkup itu; bagian independen boleh dilanjutkan. Rencana validasi bukan hasil uji; keputusan desain bukan implementasi atau rilis.

## Prasyarat substansi dan finalisasi

Draf awal seluruh 14 dokumen boleh disiapkan dengan asumsi/ketidakpastian berlabel. Memulai draf, membahas pertanyaan, menutup review, memfinalkan rancangan, mengimplementasikan dan membuktikan hasil adalah keadaan berbeda. Gerbang berikut membatasi keputusan/finalisasi yang bergantung pada substansi sebelumnya, bukan melarang eksplorasi atau pekerjaan independen. Final berarti cukup jelas untuk cakupan dan revisi terkait, bukan tidak boleh berubah lagi.

| Dokumen | Substansi yang perlu cukup jelas untuk review/finalisasi terkait |
|---|---|
| 01 Brief | Tujuan, masalah, pengguna, ukuran keberhasilan serta batas utama. Fakta yang belum tersedia tetap berlabel; jangan mengarang bukti. |
| 02 Riset | Pertanyaan dan pengguna dari 01 menjadi dasar riset; bukti/asumsi dipisahkan sebelum dipakai memutuskan scope. Temuan dapat memperbarui 01. |
| 03 Scope/MVP | Dasar 01/02 cukup untuk menentukan wajib, opsional, ditunda, biaya dan batas risiko; ketidakpastian yang mengubah scope memiliki tindak lanjut. |
| 04 PRD | Tujuan dan scope 01–03 cukup jelas untuk perilaku, aturan bisnis, kondisi gagal dan kriteria penerimaan. |
| 05 Alur | Aktor, tujuan dan perilaku 04 tersedia; alur utama/gagal dicocokkan berulang dengan kelayakan 06. |
| 06 Teknis | Kebutuhan 01–04 dan alur 05 cukup untuk memilih arsitektur/stack serta memeriksa integrasi, biaya dan risiko. Temuan teknis yang mengubah alur kembali ke 05 atau kebutuhan pemiliknya. |
| 07 Akses/Keamanan | Aktor, batas sistem dan kelayakan 05/06 cukup untuk identitas, izin, kepemilikan serta perlindungan data. |
| 08 Data | Batas akses/kepemilikan 07 dan kebutuhan persistensi cukup untuk entitas, integritas, retensi serta kamus data; temuan balik memperbarui 07. |
| 09 API/Integrasi | Keputusan teknis 06, izin 07 dan data 08 cukup untuk kontrak masukan/keluaran, kegagalan, retry dan batas provider. |
| 10 UX/UI | Alur/kelayakan 05/06 serta kontrak 07–09 cukup jelas untuk finalisasi perilaku utama, status dan akses. Eksplorasi awal boleh; fitur bergantung provider yang belum layak belum disebut final. |
| 11 Konten | Perilaku dan keadaan UI 10 serta kontrak yang relevan cukup jelas agar label, bantuan dan pesan tidak menjanjikan kemampuan yang belum didukung. |
| 12 Validasi | Kriteria 04, risiko serta kontrak/alur/UX cukup untuk menentukan bukti, skenario dan lingkungan. Pengujian dipikirkan sejak awal; hasil hanya setelah eksekusi. |
| 13 Backlog | Scope, rancangan dan strategi validasi 12 cukup untuk memecah task, dependensi, kriteria serta batch. Backlog kasar lebih awal boleh. |
| 14 Operasi/Rilis | Risiko teknis, data, strategi validasi dan rencana 13 cukup untuk deployment, pemantauan, pemulihan serta syarat rilis. Risiko/biaya dibahas sejak awal; kelayakan rilis nyata memerlukan bukti uji/operasi serta otorisasi. |

Jika prasyarat belum terpenuhi, catat keputusan yang tertahan, sumber, pemilik, kebutuhan bukti/jawaban dan blocker. Lanjutkan bagian independen yang jelas. Jangan menandai review tuntas untuk melewati gerbang; jelaskan bagian yang belum selesai. Terapkan pembaruan lintas dokumen pada [protokol review](<../Rules/07 - Rancangan dan Review Inisiasi.md>) sebelum melanjutkan keputusan yang terdampak. Proyek existing tidak dinomori ulang atau dimigrasi otomatis.

## Checkpoint kelayakan sebelum finalisasi UX

Periksa dasar pemilihan arsitektur/stack, batas biaya, integrasi, risiko dan keputusan terbuka yang bisa mengubah pengalaman pengguna. Untuk aplikasi agent atau integrasi eksternal, periksa identitas, akses, mekanisme wake/event/schedule, persistensi serta kelayakan provider sesuai kebutuhan proyek. Bedakan kemampuan terverifikasi, asumsi dan eksperimen yang masih diperlukan. Tidak ada provider/produk tertentu yang wajib digunakan; jelaskan alasan bila aspek tidak relevan.

Finalisasi UX bergantung pada kejelasan kontrak dan bukti kelayakan yang cukup untuk keputusan terkait, bukan klaim semua implementasi sudah selesai. Jika ada blocker material, tunda bagian UX yang bergantung padanya dan lanjutkan bagian independen yang diotorisasi.

## Checklist review dokumentasi awal

Gunakan urutan pembahasan di atas untuk review, lalu periksa seluruh ID 01–14. Perbarui checklist dari sumber tertulis setelah review; banyaknya percakapan atau adanya 14 file tidak membuktikan kelengkapan.

- [ ] Seluruh 14 file terpisah tersedia dan tiap template telah dibaca sebelum pengisian; isi minimum tercakup, bukan judul/tautan saja.
- [ ] Seluruh dokumen memiliki bagian kebutuhan penjelasan lebih rinci, usulan konkret pada subbagian relevan, dan checklist review per item dengan ID/status/syarat penutupan.
- [ ] Opsi keputusan relevan dan beralasan; item fakta/pengujian memiliki metode serta kebutuhan bukti. Jawaban ditindaklanjuti pada sumber utama dan rujukan terdampak.
- [ ] Tiap dokumen memiliki sumber yang dapat ditelusuri, keputusan/asumsi/ketidakpastian, pemilik dan tindak lanjut yang relevan. Bagian tidak berlaku dijelaskan.
- [ ] Review kebutuhan 01–04 mempertimbangkan keberhasilan, keamanan, biaya dan risiko sejak awal.
- [ ] Alur 05 dan kelayakan 06 ditinjau berulang; pertanyaan silang diperbarui pada pemilik informasi dan checkpoint teknis memiliki dasar tertulis.
- [ ] Kontrak 07 → 08 → 09 selaras; finalisasi 10 → 11 mengacu ke kontrak serta checkpoint yang cukup jelas.
- [ ] Strategi validasi 12 mengacu pada kriteria kebutuhan; backlog 13 dan operasi/rilis 14 konsisten dengan risiko serta dependensi.
- [ ] Jika proyek memakai INDEX, pastikan penunjuknya benar. Tautan sumber diperiksa; dokumen yang belum siap, blocker dan bukti yang belum tersedia dilaporkan.

Jika mencatat status per dokumen, pisahkan status pembahasan/keputusan dari status implementasi, hasil uji dan rilis. Catat bagian/revisi yang ditinjau dan sumber buktinya; jangan menggandakan status yang sudah memiliki sumber utama proyek.

## Pengisian sepanjang siklus

Sebelum implementasi terkait, kebutuhan serta kontraknya cukup jelas dan pendekatan validasi tersedia. Selama implementasi, perbarui rancangan yang terdampak; isi hasil hanya setelah tindakan nyata. Sebelum rilis yang diotorisasi, periksa bukti validasi serta kesiapan operasi/pemulihan. Evaluasi penggunaan dapat memperbarui kebutuhan dan prioritas. Dokumen yang siap dibahas tidak otomatis siap diimplementasikan atau dirilis.

## Daftar panduan

- [01 - Project Brief](<01 - Project Brief.md>) — Masalah, tujuan, pengguna, dan batas proyek.
- [02 - Ringkasan Riset Pengguna](<02 - Ringkasan Riset Pengguna.md>) — Temuan kebutuhan dan asumsi yang perlu diperiksa.
- [03 - Scope dan MVP](<03 - Scope dan MVP.md>) — Batas versi pertama dan yang ditunda.
- [04 - PRD dan Spesifikasi Kebutuhan](<04 - PRD dan Spesifikasi Kebutuhan.md>) — Perilaku, aturan bisnis, dan kriteria penerimaan.
- [05 - Sitemap dan User Flow](<05 - Sitemap dan User Flow.md>) — Susunan halaman dan langkah pengguna.
- [06 - Rancangan Teknis](<06 - Rancangan Teknis.md>) — Komponen sistem dan keputusan teknis.
- [07 - Hak Akses dan Kebutuhan Keamanan](<07 - Hak Akses dan Kebutuhan Keamanan.md>) — Peran, izin, dan risiko keamanan.
- [08 - Model Data dan Kamus Data](<08 - Model Data dan Kamus Data.md>) — Struktur, hubungan, dan arti data.
- [09 - Kontrak API dan Integrasi](<09 - Kontrak API dan Integrasi.md>) — Masukan, keluaran, dan error integrasi.
- [10 - Spesifikasi UX dan UI](<10 - Spesifikasi UX dan UI.md>) — Tampilan dan perilaku layar.
- [11 - Rencana Konten](<11 - Rencana Konten.md>) — Isi halaman dan pemilik konten.
- [12 - Rencana Pengujian dan Kriteria Penerimaan](<12 - Rencana Pengujian dan Kriteria Penerimaan.md>) — Cara menguji, lalu hasil dan bukti.
- [13 - Backlog dan Rencana Development](<13 - Backlog dan Rencana Development.md>) — Task, step, dependensi, dan pemilik.
- [14 - Risiko Operasional dan Rencana Rilis](<14 - Risiko Operasional dan Rencana Rilis.md>) — Risiko, rilis, pemantauan, dan pemulihan.

## Tempat hasil pengisian

Rancangan lokasi per proyek sedang disiapkan sebagai [.room/system](<../Rancangan Room/00 - Rancangan Room.md>). Belum diterapkan; sumber dokumentasi yang sudah ada tetap dipertahankan.

Panduan sumber di folder ini tidak diisi menjadi dokumen satu proyek tertentu. Simpan hasil pada dokumentasi proyek di repositori atau, jika dikelola di vault, folder seperti `Proyek/Nama Proyek/Dokumentasi Sistem/`. Pilih satu sumber utama dan tautkan dari vault; contoh struktur itu belum dibuat.

Untuk perubahan pada aplikasi yang sudah ada, gunakan [paket perubahan besar/kecil](<../Dokumentasi Perubahan/00 - Panduan Dokumentasi Perubahan.md>). Perbarui dokumen sistem yang terdampak tanpa menyalin ulang seluruh panduan.

## Navigasi

- Canvas cycle development
- [Rules menurut tahap](<../Rules/00 - Indeks dan Cara Menggunakan Rules.md>)
- [Indeks utama](<../00 - Indeks Dokumentasi Development Web.md>)
