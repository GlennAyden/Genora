---
tags: [rules, web-development]
jenis: aturan-kerja
dibuat: 2026-09-17
---
> **2.3** Gunakan [Studio](../Studio.md) dan [konteks](../Context.md). Nomor dokumen lama hanya rujukan substansi. Perubahan 01–03 masuk Proposal, 04–05 Plan dan 06–07 Review.


# Desain visual dan audit UI

## Peta layar dan layer sebelum desain

1. Klasifikasikan dari maksud. Desain baru, termasuk satu halaman baru dan perombakan total yang meminta arah baru, selalu diawali peta dan tiga desain. Perbaikan, penyempurnaan, responsivitas, revisi maupun bug pada desain yang ada cukup memperbaiki versi itu langsung, seberapa pun luas koreksinya. Audit saja hanya melaporkan temuan. Ikuti instruksi eksplisit pengguna jika jumlah atau arah telah ditetapkan.
2. Sebelum menggambar, petakan semua layar dalam lingkup, role, pintu masuk, tujuan, aksi dan transisi, jalur kembali, lapisan visual (layout, konten, komponen, overlay, modal, toast), serta perangkat. Daftar keadaan relevan termasuk default, memuat, kosong, gagal, offline, sukses, akses ditolak, validasi, fokus, hover, disabled dan data parsial. Catat yang tidak berlaku beserta alasan. Buka Peta layar dari Studio. Buat placeholder views untuk desain yang belum siap. Layar dan kondisi harus dapat ditelusuri ke desain masing-masing. Tandai gap, jangan menyimpulkan lengkap dari satu screenshot.
3. Gunakan Product Design untuk tiga alternatif A, B, C pada peta sama. Bedakan secara radikal hierarki, komposisi, navigasi, pola interaksi dan arah visual. Perubahan warna/font saja gagal. Tampilkan preview per layar dan keadaan, manfaat, konsekuensi dan rekomendasi. Tunggu pilihan eksplisit sebelum menetapkan arah atau menghapus apa pun. Pilihan gabungan perlu konfirmasi hasil gabungan.
4. Setelah pilihan final, pertahankan satu desain aktif dan hapus dua alternatif buatan Genora yang tidak dipilih dari model dan aset terkelola khusus eksplorasi itu. Periksa rujukan lintas dokumen sebelum penghapusan. Gunakan perintah choose dalam [panduan Studio](../Studio.md). Jangan hapus karya pengguna, file bersama, riwayat Git, atau bukti review terdahulu. Catat pilihan dan alasan tanpa menduplikasi alternatif, perbarui kanvas dan verifikasi tautan.
5. Pada revisi, buka peta yang ada, perbarui keadaan terdampak dan hasilkan satu versi perbaikan. Jangan mengulang eksplorasi. Untuk audit pakai Antislop jika tersedia, atau audit Product Design dan pemeriksaan langsung. Lampirkan bukti, dampak dan prioritas. Untuk v2 simpan temuan pada Proposal, rancangan pada Plan/Experience dan hasil pada Review/Validation.

## Batas klaim

- Prototype atau mockup visual belum membuktikan fungsi backend, database, atau interaksi produksi.
- Jangan menganggap gambar sebagai prototype interaktif.
- Jika tool/skill yang diminta tidak tersedia, jelaskan batasnya dan jangan mengklaim telah menggunakannya.
- Menulis aturan ini tidak berarti Antislop atau Product Design sudah dijalankan pada UI tertentu.
- Periksa hasil visual yang benar-benar dihasilkan. Untuk implementasi besar, pemeriksaan browser mengikuti batch akhir task.

## Dokumentasi lama 1.x

- Temuan audit dan dampak: dokumen 03.
- Tiga alternatif, rekomendasi, pilihan, dan alasan: dokumen 04.
- Simpan aset pada evidence di folder perubahan nyata dan tautkan dari dokumen terkait.
- Bukti hasil implementasi visual: dokumen 06.

[03 - Analisis Dampak dan Investigasi](<../Dokumentasi Perubahan/Template Perubahan Besar/03 - Analisis Dampak dan Investigasi.md>).
[04 - Rancangan Solusi](<../Dokumentasi Perubahan/Template Perubahan Besar/04 - Rancangan Solusi.md>).
[Kembali ke indeks rules](<00 - Indeks dan Cara Menggunakan Rules.md>).
