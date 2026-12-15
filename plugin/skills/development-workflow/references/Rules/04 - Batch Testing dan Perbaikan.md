---
tags: [rules, web-development]
jenis: aturan-kerja
dibuat: 2026-09-17
---

# Batch implementation dan batch testing

## Cakupan

Untuk setiap task perubahan cukup besar, selesaikan seluruh step implementasi dahulu, lalu lakukan batch validasi menyeluruh terhadap hasil dan dampak task. Perubahan kecil menggunakan pemeriksaan yang proporsional setelah edit selesai.

## Diagnosis awal sebelum implementasi

Pemeriksaan terarah untuk memahami kondisi awal atau mereproduksi bug boleh dilakukan bila diperlukan, sebelum fase implementasi dimulai. Catat tujuan, cakupan, dan hasilnya. Jangan menjalankan seluruh suite secara otomatis jika bukti yang ada sudah cukup.

Urutan: diagnosis awal → implementasi seluruh step task → batch testing → batch perbaikan → batch testing ulang.

Setelah implementasi dimulai, jangan kembali memberi label “diagnosis awal” pada test per step. Selama perbaikan, gunakan kode, log, dan bukti batch yang tersedia. Jika bukti belum cukup dan aturan menghambat diagnosis yang diperlukan, jelaskan hambatan dan minta keputusan sesuai Rules 06; jangan diam-diam melewati aturan.

## Selama fase implementasi dan perbaikan task

Jangan menjalankan:

- Unit test.
- Typecheck.
- Build verifikasi.
- Playwright.
- Test repository.
- Test gelombang sebagian.
- Pengujian berulang untuk mengejar angka kelulusan sementara.

Membaca kode, menelusuri alur, meninjau diff, dan memeriksa log/bukti yang sudah tersedia tetap dapat dilakukan untuk diagnosis. Menulis test boleh dilakukan; eksekusinya menunggu akhir batch implementasi. Jangan menyamarkan eksekusi test sebagai pemeriksaan lain.

## Regresi permanen untuk setiap bug

Untuk setiap bug yang dikonfirmasi dan diperbaiki, termasuk perbaikan kecil atau kegagalan dalam batch, tambahkan atau perluas tes regresi di repositori dalam task yang sama. Periksa dulu tes dan riwayat temuan terkait. Gunakan input pemicu minimal, keadaan awal yang terkontrol, nama yang menjelaskan perilaku dan assertion atas hasil yang benar. Tes harus menangkap kegagalan lama. Utamakan unit test. Jika batas terkecil yang dapat mereproduksi bug memerlukan integrasi, API, database atau E2E, pilih tingkat tersebut dan catat alasan. Jangan membuat tes duplikat atau bergantung pada data privat.

Pastikan runner reguler dan CI yang tersedia menemukan tes itu. Gunakan kegagalan yang sudah tercatat atau, bila aman, buktikan pada revisi lama yang terisolasi di batch akhir. Jika belum dapat membuktikan perilaku lama, laporkan batasnya. Jangan mengembalikan kode kerja yang sudah diperbaiki hanya untuk menjalankan tes. Simpan tes bersama kode dan jalankan kembali ketika perilaku terkait berubah. Jangan menonaktifkan tes, melonggarkan assertion, atau menghapusnya demi meluluskan batch. Bila kontrak resmi berubah, sesuaikan cakupan dengan alasan dan pertahankan riwayat.

Tautkan temuan ke tes dan bukti sesuai [standar 10](../../../../standards/10-evidence/standard.md). Jika tes belum dapat dibuat atau dijalankan, catat hambatan dan sisakan temuan terbuka. Aturan tes berlaku juga di proyek lama lewat runner dan pencatatan yang sudah ada.

## Di akhir task

1. Pastikan semua step implementasi task selesai.
2. Jalankan seluruh pemeriksaan dalam batch yang sudah ditentukan sesuai cakupan dan dampak task.
3. Kumpulkan semua kegagalan. Gunakan laporan lengkap jika tooling mendukung; jika runner terhenti, catat bagian yang belum dijalankan.
4. Diagnosis seluruh kegagalan yang ditemukan.
5. Perbaiki semua kegagalan yang dapat ditangani tanpa menyelingi test per perbaikan.
6. Setelah batch perbaikan selesai, jalankan ulang batch validasi task.
7. Jika masih gagal, tinjau ulang akar masalah dan ulangi siklus batch.

Jangan memakai pola memperbaiki satu kegagalan lalu test, memperbaiki kegagalan berikutnya lalu test. Jika ada blocker yang membutuhkan informasi/akses, nyatakan blocker tersebut; jangan klaim task lulus atau selesai.

## Cakupan dan efisiensi

- Menyeluruh berarti mencakup perilaku dan dampak task, bukan selalu seluruh test repository.
- Pilih unit, integrasi, typecheck, build, browser, atau pemeriksaan lain berdasarkan risiko dan ketentuan proyek.
- Setelah semua task, verifikasi integrasi akhir yang relevan. Gunakan kembali bukti jika input tidak berubah; uji ulang bagian yang terkena perubahan.
- Jangan menambahkan test otomatis untuk edit rendah risiko yang cukup dibuktikan dengan pemeriksaan langsung.
- Hasil build bukan bukti browser atau produksi. Catat batas bukti.

### Memilih cakupan dari dampak

| Perubahan | Pemeriksaan yang relevan |
|---|---|
| Label atau tampilan lokal | Periksa teks, lokasi dan tampilan yang terdampak setelah edit; gunakan otomatisasi hanya bila memberi bukti tambahan yang diperlukan. |
| Aturan bisnis/data | Periksa hasil normal, batas yang relevan dan persistensi bila berubah; sertakan konsumen dan regresi yang terkena. |
| Kontrak API/integrasi | Periksa penyedia dan pemakai kontrak, masukan/keluaran, kondisi gagal, serta kompatibilitas bila terdampak. |
| Hak akses | Cakup tindakan yang diizinkan dan ditolak, termasuk batas kepemilikan bila relevan; periksa lapisan yang menegakkan izin, bukan hanya visibilitas tombol. |

Pilih menurut risiko, kriteria dan ketentuan proyek; gabungkan baris bila dampaknya bertumpuk. Ini panduan memilih isi batch, bukan izin menjalankan tes di sela step. Bedakan pemeriksaan yang lulus, gagal, belum dijalankan, atau tertahan; bukti lingkungan lokal tidak membuktikan hasil di produksi.

## Penyimpanan hasil

Simpan hasil di Validation dan tautkan dari Review. Pertahankan dokumen 06 bila sudah digunakan proyek lama. Setiap eksekusi memiliki ID task, ID batch, versi, cakupan, hasil, dan tautan bukti. Catat kegagalan serta perbaikannya tanpa menimpa riwayat batch sebelumnya. Diagnosis awal dicatat terpisah dari batch penerimaan. Untuk pekerjaan kecil, hasil boleh berada dalam catatan utama.

[03 - Subagent dan Pembagian Kerja](<03 - Subagent dan Pembagian Kerja.md>).
[Kembali ke indeks rules](<00 - Indeks dan Cara Menggunakan Rules.md>).

## Bukti penyelesaian di Genora

Gunakan `node open.mjs project check "<root>" --workflow --feature FEAT-001`. Untuk perubahan tertentu tambahkan `--change CHG-001` dan, bila diperlukan, `--scale substantial` atau `--scale small`. Pakai ID sebenarnya. Opsi tersebut mengaktifkan pemeriksaan penyelesaian dengan kode keluar 1 bila bukti belum siap. Pemanggilan lama tanpa ketiga opsi tetap mengikuti status dokumentasi. Keduanya melaporkan `quality` dan `workflow` secara terpisah.

Periksa syarat yang relevan di `workflow.checks`, masalah di `outstanding` serta prioritas tes dan bukti di `impact.regression`. Catat langkah pada `tasks[].steps` menggunakan ID, nama dan status ketika pekerjaan memiliki beberapa langkah. Pertahankan catatan lama. Jangan membuat paket perubahan tambahan hanya untuk memenuhi pemeriksa pada perbaikan kecil.

Apabila ingin memverifikasi urutan batch, tambahkan referensi di `testing.batches` dalam Validation. Contoh berikut hanya menunjukkan bentuk data.

~~~json
{
  "id": "BATCH-003",
  "changeId": "CHG-001",
  "taskIds": ["TASK-002"],
  "completedAt": "2026-01-12T09:00:00+07:00",
  "revision": "r3",
  "runIds": ["RUN-006", "RUN-007"]
}
~~~

`completedAt` adalah saat semua langkah implementasi atau perbaikan selesai, sebelum tes pada batch tersebut dimulai. Gunakan waktu aktual dengan zona waktu, revisi yang sama, serta ID semua pelaksanaan yang diwajibkan untuk tiap target. Rujuk bukti melalui data pelaksanaan yang sudah ada. Simpan sejarah batch sebelumnya, termasuk kegagalan. Bila waktu penyelesaian atau cakupan tidak diketahui, biarkan sebagai informasi yang belum terverifikasi. Pemeriksa membaca bukti proyek yang dicatat dan tidak memantau sesi agen atau memberi izin rilis.
