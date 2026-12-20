---
name: studio-content
description: Gunakan untuk mengisi, mengimpor, menyinkronkan atau mengaudit data Genora Studio dari .room, kode, desain, hasil pengujian, dan proyek lama. Gunakan juga untuk menelusuri status tugas, paket perubahan, bukti, hubungan fitur, prototipe dan layanan melalui ID, termasuk saat melanjutkan pekerjaan di Studio. Perubahan kode mengikuti development-workflow.
---

# Studio Content

Kelola data yang ditampilkan Genora Studio. Development Workflow tetap mengatur implementasi, keputusan proyek, pengujian aplikasi dan versi rilis. Jika pengguna hanya ingin membuka Studio, jalankan pratinjau pada sumber yang tersedia.

Gunakan [jalur konteks per tujuan](../development-workflow/references/Context.md#sumber-per-id). Buka hanya bagian [standar bersama](../../standards/README.md) yang relevan dan perluas bila cakupan belum cukup. Untuk edit, ikuti [pembaruan per bagian](references/Update.md#pembaruan-per-bagian).

Gunakan [Explore di Studio](references/Model.md#jelajah-studio) untuk relasi, paspor, aset, kesehatan, memori, simulasi dan pemeriksaan teknis.

## Pilih satu mode

Jalankan perintah dari [direktori generator](../development-workflow/scripts/change-site/) dengan path absolut ke sumber. Gunakan [panduan Studio](../development-workflow/references/Studio.md) untuk runtime, server, pemindaian rute, capture dan pemilihan desain.

| Mode | Pekerjaan |
|---|---|
| Create | Hanya untuk inisiasi yang diotorisasi. Jalankan `node open.mjs init "<proyek>/.room" "Nama" --capabilities web,api` pada folder baru. Pilih kemampuan sesuai proyek. Jika belum diketahui, hilangkan argumen kemampuan. Lengkapi sumber bertahap. |
| Import | Utamakan penelusuran AI mengikuti [pemetaan berbasis tujuan](references/Import.md#pemetaan-berbasis-tujuan). Gunakan `content import` bila membutuhkan pratinjau usulan otomatis. Ikuti [impor proyek lama](references/Import.md) untuk pemindaian kode, konversi, pemetaan dan pemeriksaan akhir. Tinjau jalur pemanggil, aturan, bukti tes dan keputusan tersimpan sesuai [jejak kode](references/Import.md#jejak-kode-dan-keputusan-relasi). |
| Update | Mulai dari `node open.mjs content lookup "<sumber>" FEAT-001` atau indeks proyek jika ID belum diketahui. Baca [alur pembaruan](references/Update.md). Periksa dampak terhadap indeks lama sebelum pengujian. Tampilkan [perkembangan dari sumber](references/Update.md#pembaruan-selama-pengembangan) pada pratinjau lokal. Sinkronkan indeks sekali setelah bukti final dicatat dan pembaruan diizinkan. |
| Audit | Jalankan `node open.mjs content audit "<sumber>" --compact` untuk orientasi, lalu audit lengkap sesuai cakupan tanpa menulis proyek. Periksa juga kesesuaian terhadap kode dan bukti. Laporkan lokasi, objek, dampak dan usulan. Bila perlu pratinjau, jalankan `node open.mjs "<sumber>" --read-only --port 0` pada salinan sementara. Jangan gunakan update, --sync atau --apply saat audit. |

## Batas kerja

- Untuk target platform eksplisit, ikuti [pemetaan multiplatform](references/Platforms.md). Untuk menu Changes baca [sumber per bagian](references/Update.md#detail-perubahan).
- Untuk mencatat pilihan visual, mendaftarkan prototipe kode, merekam persetujuannya dan membandingkan hasil implementasi, ikuti [alur desain di Studio](references/Selection.md). Saat audit gunakan server `--read-only`.
- Gunakan [profil kode](references/Model.md#profil-kode) untuk proyek yang mengaktifkannya. Untuk perbaikan bug, periksa hubungan temuan, tes regresi dan bukti sesuai [standar 10](../../standards/10-evidence/standard.md).
- Baca [identitas dan pemetaan data](references/Model.md) ketika menulis model. Gunakan [contoh](references/Examples.md) hanya jika diperlukan. Standar kolom mengikuti [skema generator](../development-workflow/scripts/change-site/schema.json).
- Pertahankan format, ID dan keputusan proyek lama. Jangan menambahkan `schemaVersion` ke sumber lama, membuat ulang proyek, memigrasikan model, menghapus aset atau memublikasikan hasil tanpa otorisasi terkait.
- Untuk kode tanpa dokumentasi, ikuti [pemetaan berbasis tujuan](references/Import.md#pemetaan-berbasis-tujuan).
- Jangan memasukkan rahasia, data personal atau contoh fiktif ke dokumentasi proyek. Tandai hal yang belum diketahui. Tanyakan hanya keputusan material yang belum dapat ditentukan.
- Untuk pratinjau dengan persetujuan desain yang diotorisasi gunakan `node open.mjs "<sumber>" --port 0`. Laporkan URL aktual, perubahan yang terjadi, hasil pemeriksaan dan keterbatasan. Pembaruan indeks tidak membuktikan implementasi berjalan.
- Untuk mengisi dan meninjau Testing & Coverage, gunakan [standar 10](../../standards/10-evidence/standard.md#pengujian-dan-cakupan) dan pertahankan riwayat bukti.

Untuk memeriksa pemanggil, alur, dan dampak gunakan [penelusuran kode](../development-workflow/references/Context.md#penelusuran-kode).
