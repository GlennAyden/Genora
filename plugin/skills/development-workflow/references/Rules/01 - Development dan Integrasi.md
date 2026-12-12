---
tags: [rules, web-development]
jenis: aturan-kerja
dibuat: 2026-09-17
---
> **2.3** Gunakan [Studio](../Studio.md) dan [konteks](../Context.md). Nomor dokumen lama hanya rujukan substansi. Perubahan 01–03 masuk Proposal, 04–05 Plan dan 06–07 Review.


# Development dan integrasi

## Cakupan

Berlaku ketika membuat atau mengubah aplikasi, terutama implementasi yang menghubungkan UI, backend, dan database. Untuk perubahan kecil, lakukan hanya pemeriksaan yang relevan.

## Aturan

1. Gunakan UI yang telah disepakati sebagai acuan pengalaman pengguna.
2. Periksa kebutuhan dan kontrak sebelum implementasi terkait: nama/tipe data, validasi, status, hak akses, error, serta persistensi.
3. Jika UI belum menjelaskan aturan material, tandai keputusan yang belum tersedia. Lanjutkan bagian independen, lalu minta informasi yang benar-benar diperlukan.
4. Susun implementasi modular berdasarkan tanggung jawab yang jelas. Hindari abstraksi tambahan tanpa kebutuhan.
5. Sesuaikan frontend, backend, dan database sebagai satu alur. Data mock atau tampilan berhasil saja belum membuktikan integrasi.
6. Lindungi data lama dan kompatibilitas. UI bukan otorisasi untuk menghapus data, mengganti skema produksi, atau melewati safeguard.
7. Selesaikan seluruh scope yang diotorisasi. Laporkan hambatan yang belum selesai secara jujur; jangan menandainya selesai demi menutup task.

## Bukti integrasi

Pada batch validasi task terkait, buktikan:

- Aksi UI mengirim masukan yang benar.
- Backend memvalidasi data serta hak akses.
- Database menyimpan atau membaca hasil sesuai aturan.
- Hasil muncul kembali pada UI yang relevan.
- Kondisi gagal dan fungsi lama terdampak ditangani.

Bedakan bukti lokal, staging, dan produksi. Pengujian menggunakan lingkungan serta data uji yang diizinkan; jangan membuat perubahan produksi tanpa otorisasi.

## Dokumentasi

- Dokumen 02: perilaku dan kriteria penerimaan.
- Dokumen 03: komponen, data, dan dampak.
- Dokumen 04: kontrak dan rancangan solusi.
- Dokumen 06: bukti integrasi.

[Ikuti jadwal batch validasi](<04 - Batch Testing dan Perbaikan.md>).
[Kembali ke indeks rules](<00 - Indeks dan Cara Menggunakan Rules.md>).


## Serah terima selama implementasi
Saat menulis frontend gunakan [kontrak fitur](../Handoff.md). Rekam keputusan yang nyata pada saat dibuat. Setelah perubahan terkait, cocokkan lagi sumber, route, kontrak, dependensi, skema, pemeriksaan kode dan urutan deployment. Jangan mengarang stack, endpoint, hasil atau versi. Sebelum membangun backend baca kontrak, periksa drift terhadap implementasi dan selesaikan ambiguitas material. Gunakan pedoman terkait sesuai tahapan. Catat bukti sesudah batch pengujian. Perubahan kecil cukup memperbarui bagian terdampak.
