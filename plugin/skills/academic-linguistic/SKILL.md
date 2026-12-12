---
name: academic-linguistic
description: Gunakan untuk audit kebahasaan menyeluruh pada draf akademik yang sudah ada, terutama untuk siklus Auditor dan Fixer berulang hingga lulus Validator. Audit saja menghasilkan laporan usulan.
---

# Academic Linguistic

Audit dan perbaiki bahasa draf akademik sesuai jenis tulisan dan pembacanya. Baca [prompt Auditor, Validator, dan Fixer](references/prompts.md). Jalankan ketiganya sebagai peran dalam alur ini. Permintaan menulis draf baru, memeriksa validitas sumber, atau menata halaman tetap mengikuti skill yang sesuai.

## Tentukan cakupan

- Gunakan draf yang diminta. Catat nama dan versi draf, bagian yang masuk cakupan, jenis tulisan, pembaca, dan ketentuan bahasa atau istilah yang sudah tersedia. Jika cakupan tidak dibatasi, periksa seluruh draf yang tersedia, termasuk hubungan antarbagian. Untuk draf panjang, kerjakan per bagian dalam satu putaran dan periksa juga peralihannya sebelum menutup putaran.
- Jika pengguna meminta **audit saja**, jalankan Auditor dan sampaikan tabel temuan. Jika pengguna meminta **validasi saja**, jalankan Validator dan laporkan hasilnya. Kedua permintaan ini tidak memberi wewenang untuk merevisi. Gunakan siklus lengkap ketika pengguna memanggil skill ini tanpa membatasi tahap atau meminta audit sekaligus perbaikan.

## Jalankan siklus per batch

1. **Auditor.** Periksa seluruh cakupan pada versi yang sedang berlaku dengan prompt Auditor. Kumpulkan temuan dahulu dan urutkan yang paling mengganggu pemahaman. Laporkan tabelnya sebelum menyunting. Jika tidak ada temuan, nyatakan bagian yang sudah jelas dan lanjut ke Validator.
2. **Fixer.** Terapkan semua perbaikan yang dapat dilakukan dari tabel untuk versi tersebut sebagai satu batch. Penggunaan siklus lengkap memberi wewenang untuk langsung melanjutkan dari laporan ke perbaikan. Baca kembali konteks sebelum menyunting, selesaikan usulan yang saling terkait bersama-sama, dan jaga makna, data, kutipan, sitasi, istilah teknis, suara penulis, serta tingkat kepastian klaim. Pertahankan bagian yang sudah jelas.
3. **Audit lagi.** Jalankan Auditor dari awal pada seluruh cakupan versi terbaru. Periksa temuan yang tersisa, dampak revisi, dan masalah baru yang benar-benar muncul. Ulangi laporan dan Fixer per batch sampai Auditor tidak menemukan masalah kebahasaan dalam cakupan. Jumlah putaran mengikuti hasil pemeriksaan.

## Tutup dengan Validator

- Periksa versi terbaru dari awal dengan prompt Validator, kata demi kata, kalimat demi kalimat, dan paragraf demi paragraf. Gunakan draf mutakhir dan konteks sumber yang diperlukan agar pemeriksaan tidak terbatas pada daftar temuan Auditor. Pastikan revisi mempertahankan substansi draf.
- Jika Validator menemukan masalah, laporkan tabelnya, jalankan Fixer untuk semua temuan yang dapat diperbaiki, lalu ulangi Validator pada versi hasil perbaikan. Lanjutkan siklus ini hingga seluruh cakupan versi terakhir diperiksa tanpa temuan. Setiap perubahan setelah validasi memerlukan pemeriksaan akhir ulang.
- Jika temuan memerlukan penjelasan maksud penulis atau bagian draf yang belum tersedia, selesaikan dahulu perbaikan independen. Bila hanya tersisa kendala tersebut, jeda di pemeriksaan yang menemukannya, laporkan lokasi dan informasi yang diperlukan, lalu lanjutkan dari tahap itu setelah mendapat jawaban. Statusnya belum lulus. Jika usulan berulang kali saling membatalkan, gunakan makna dan konteks untuk memilih susunan yang tepat. Padanan yang sama-sama tepat dan alami bukan temuan. Jangan ulangi batch tanpa perubahan.

## Laporkan dan serahkan

Untuk setiap batch, sebutkan pemeriksa, putaran, versi draf, dan cakupan. Gunakan tabel berikut untuk temuan yang ada. Jika tidak ada temuan, cukup nyatakan hasil pemeriksaan. Kutip hanya bagian yang diperlukan dan beri lokasi yang bisa ditemukan kembali.

| Lokasi | Kutipan asli | Masalah dan alasan | Usulan perbaikan |
| --- | --- | --- | --- |
| Bab atau subbab, paragraf/kalimat | Potongan yang bermasalah | Dampaknya bagi pembaca | Padanan atau susunan yang disarankan |

Untuk laporan panjang, gunakan satu catatan audit dengan bagian per putaran jika pekerjaan memakai file. Sampaikan lokasi catatan sebelum melanjutkan ke Fixer. Pada akhir pekerjaan, serahkan draf hasil revisi atau tautannya, status Validator, dan masalah yang masih menunggu keputusan jika ada. Untuk teks di chat, tampilkan versi revisinya. Jika proyek mengatur versi dan keluaran, ikuti [versioning Academic Writing](<../academic-writing-workflow/references/05 - Versioning Tulisan.md>) dan catat audit terhadap versi yang benar-benar diperiksa.
