---
name: academic-writing-workflow
description: Gunakan untuk outline, draf, audit keterbacaan, dan revisi isi dokumen akademik atau laporan dengan aturan bahasa Genora. Untuk tugas tata letak saja, gunakan academic-formatting.
---

# Academic writing workflow

Aturan bahasa dan template penulisan tersedia di `references/` dalam skill ini. Gunakan sumber sesuai tahap dan kebutuhan pengguna.

## Tentukan tahap

Jalankan tahap yang diminta: pahami kebutuhan → outline → draf → audit → revisi → periksa ulang. Jika permintaan mencakup penataan dokumen, lanjutkan dengan [Academic Formatting](../academic-formatting/SKILL.md) pada tahap itu. Audit saja tidak mengotorisasi penulisan ulang. Gunakan brief, draf sasaran, sumber yang relevan dan paragraf sekitar secukupnya; pakai ulang konteks yang masih valid.

Klarifikasi hanya ketidakjelasan material yang belum terjawab setelah memeriksa konteks. Jika keputusan pengguna diperlukan, berikan opsi, kelebihan, kekurangan dan rekomendasi; lanjutkan bagian independen. Gunakan `references/shared/clarification.md` bila membutuhkan panduan keputusan lebih rinci.

Untuk audit kebahasaan menyeluruh dengan pemeriksaan per batch dan Validator akhir, gunakan [Academic Linguistic](../academic-linguistic/SKILL.md) sesuai tahap yang diminta. Alur audit dan revisi biasa di bawah ini tetap berlaku untuk tugas penulisan umum.

## Bahasa dan makna

- Pilih kata yang akrab jika setara makna; pertahankan istilah teknis penting, konsisten, dan jelaskan bila pembaca membutuhkannya.
- Tulis ungkapan utuh, dengan pelaku/tindakan/objek dan rujukan yang jelas. Ringkas tidak berarti memotong penjelasan hingga pembaca menebak.
- Hubungkan kalimat dan susun paragraf dengan gagasan utama serta urutan logis. Penghubung harus mencerminkan hubungan yang didukung isi, bukan menutupi penjelasan yang hilang.
- Sampaikan maksud langsung. Sederhanakan metode tanpa menghilangkan tindakan, data, tujuan, urutan, syarat dan batasan.
- Pertahankan makna, data, sitasi, terminologi, suara penulis dan tingkat kepastian. Jangan memperkuat klaim melalui penyuntingan. Kalimat tidak harus selalu pendek; bagian yang sudah jelas dipertahankan.

## Audit, revisi dan bukti

Audit kata/frasa → kalimat → paragraf → antarparagraf → bagian utuh. Laporkan hanya masalah nyata, dengan lokasi, kutipan pendek, dampak dan usulan. Bedakan masalah makna/alur dari preferensi gaya; tidak ada kuota temuan atau kewajiban mengganti kata langka. Nyatakan bila cakupan sudah jelas dan sebutkan bagian yang belum diperiksa.

Jika revisi diotorisasi, kumpulkan temuan dalam cakupan lalu tangani semua yang dapat diperbaiki dalam satu putaran. Periksa ulang bagian terdampak dan konteks sekitarnya. Audit penuh diulang bila perubahan struktur/makna cukup luas; koreksi kecil tidak memerlukan audit penuh berulang. Validasi tulisan memakai audit tulisan, bukan unit test/typecheck/build atau tujuh dokumen perubahan development.

Gunakan sumber yang benar-benar dibaca dan dapat ditelusuri; jangan membuat data, kutipan, halaman, DOI atau sitasi. Pertahankan konteks dan batas bukti. Audit bahasa tidak membuktikan akurasi fakta/sitasi atau kepengarangan manusia/AI. Tandai yang belum terverifikasi. Pisahkan simulasi berlabel dari data empiris. Visual/tabel/persamaan hanya bila membantu; grafik data membutuhkan sumber yang benar.

Setiap draf/outline memiliki revisi sendiri; audit menunjuk revisi tepat dan commit/snapshot yang dapat direkonstruksi. Jangan memindahkan target audit lama ke revisi baru. Minor tanpa perubahan heading/subheading/struktur disunting pada file versi terakhir; major yang mengubah heading/subheading atau struktur dibuat sebagai dokumen versi baru, dengan versi lama dipertahankan dan penunjuk aktif diperbarui bila ada. Nomor/nama mengikuti konvensi proyek. Pertahankan riwayat dan versi yang telah diserahkan; simpan hasil di lokasi proyek/keluaran pengguna, bukan di template skill.

Delegasi tidak wajib untuk edit kecil.

## Baca referensi sesuai tahap

Path berikut relatif terhadap `references/`; jangan muat semuanya setiap tugas.

| Kebutuhan | Referensi |
|---|---|
| Brief dan tujuan | `Template/01 - Brief Penulisan.md` |
| Outline | `02 - Penyusunan dan Revisi.md`, `Template/02 - Outline.md` |
| Draf/revisi | `01 - Bahasa dan Keterbacaan.md`, `02 - Penyusunan dan Revisi.md` |
| Audit | `01 - Bahasa dan Keterbacaan.md`, `03 - Audit Bahasa dan Keterbacaan.md` |
| Evaluasi isi/struktur/metode subbab | `06 - Evaluasi dan Revisi Subbab.md` dan sumber terkait sesuai cakupan |
| Menyimpan temuan audit | `Template/03 - Catatan Audit.md` |
| Sumber, tabel, gambar, persamaan, simulasi | `04 - Sumber dan Ketepatan Isi.md` |
| Revisi dan acuan audit | `05 - Versioning Tulisan.md` |

Gunakan panduan internal untuk menyusun dan merevisi draf. Jika sesuai tahap dan tersedia, gunakan Avoid AI Writing untuk audit pola ungkapan atau skill dokumen untuk Word dan pratinjau. Baca hanya pendukung yang diperlukan. Jika tidak tersedia, gunakan panduan internal yang cukup dan jelaskan batasnya tanpa mengaku memakai plugin. Jangan memasang dependensi otomatis. Pencarian sumber baru dan layanan daring tetap mengikuti kebutuhan host; aturan/template dapat dibaca offline. Perubahan Obsidian tidak mengubah skill secara otomatis.
