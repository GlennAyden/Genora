---
tags: [web-development, dokumentasi-perubahan, template]
jenis: template
status_dokumen: draft
change_id: null
document: change
updated: null
target_release: null
released_in: []
---
> **Referensi format 1.x.** Untuk 2.3 gunakan [enam domain dan tiga dokumen perubahan](../../Studio.md) serta [protokol aktif](../../Context.md). Jumlah dokumen dan lokasi bukti lama hanya berlaku untuk proyek 1.x.


# Catatan perubahan ringkas

Gunakan [rules yang relevan](<../../Rules/00 - Indeks dan Cara Menggunakan Rules.md>) secara proporsional: pekerjaan kecil boleh tanpa subagent, dengan pemeriksaan secukupnya setelah edit selesai.

> Untuk perubahan kecil gunakan satu catatan ini. Jika bukti validasinya cukup panjang, tambahkan dokumen 02 dan tautkan hasilnya.

## Identitas

- ID perubahan: lihat change_id pada properties.
- Proyek: [isi]
- Jenis: bug / fitur / peningkatan
- Penanggung jawab: [isi]
- Status pekerjaan: [direncanakan / dikerjakan / terhambat / tervalidasi / dibatalkan]
- Status rilis: [belum direncanakan / menunggu otorisasi / dijadwalkan / dirilis / dipulihkan / tidak diperlukan]
- Bukti status dan tanggal: [isi]

## Masalah dan hasil yang diharapkan

[Perilaku sekarang, perilaku yang diinginkan, dan kriteria penerimaan. Untuk bug: langkah reproduksi, lingkungan, dan bukti.]

## Diagnosis dan dampak

[Temuan, penyebab yang terkonfirmasi bila bug, bagian terdampak, dan alasan perubahan dianggap kecil.]

## Solusi

[Perubahan yang direncanakan; perbarui sesuai implementasi aktual.]

## Validasi

- Skenario dan hasil yang diharapkan: [isi]
- Kode/lingkungan yang diperiksa: [commit; jika lokal, commit dasar + diff/snapshot]
- Acuan kebutuhan: [catatan utama dan revisi jika digunakan]
- Hasil aktual dan bukti: [isi setelah pemeriksaan]
- Keterbatasan: [isi]
- Tautan catatan 02 jika dipisahkan: [isi atau tidak diperlukan]

## Review dan rilis

- PR/commit: [isi jika tersedia]
- Hasil review: [isi]
- Cara rilis dan pemulihan sesuai risiko: [isi]
- Pemeriksaan setelah rilis dan tautan bukti: [isi]
- Dokumentasi lama yang diperbarui: [tautan atau alasan tidak perlu]

## Aturan

Naikkan ke paket perubahan besar jika ditemukan dampak luas, risiko data/hak akses, perubahan kontrak, atau pemulihan yang kompleks. Gunakan kembali isi catatan ini agar tidak menyalin informasi yang sama ke banyak sumber.

[Kembali ke panduan](<../00 - Panduan Dokumentasi Perubahan.md>)

Versioning ringkas: change_id, updated, dan referensi kode/bukti; revision opsional. [Lihat panduan versioning](<../../Rancangan Room/06 - Versioning Dokumentasi Perubahan.md>).
