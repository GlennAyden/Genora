---
tags: [contoh, ilustrasi, dokumentasi-perubahan]
jenis: contoh-ilustratif
status_dokumen: siap digunakan
---
> **Referensi format 1.x.** Untuk 2.3 gunakan [enam domain dan tiga dokumen perubahan](../../../Studio.md) serta [protokol aktif](../../../Context.md). Jumlah dokumen dan lokasi bukti lama hanya berlaku untuk proyek 1.x.


# Koreksi label tombol

> CONTOH FIKTIF. Tidak ada aplikasi, pengujian, atau rilis nyata yang dikerjakan.

## Identitas

- ID: CONTOH-KECIL-01.
- Proyek: Inventaris Demo.
- Pemilik: Developer demo.
- Status pekerjaan dalam skenario: tervalidasi.
- Status rilis dalam skenario: belum direncanakan.

## Masalah dan hasil yang diharapkan

Tombol mengirim pengajuan tertulis “Simpam”. Ubah menjadi “Kirim pengajuan” agar sesuai tindakan. Kriteria: teks tampil benar, tombol tetap dapat diaktifkan, dan aksi yang dipanggil tetap sama.

## Diagnosis dan dampak

Dalam skenario, kesalahan hanya pada label. Tidak ada perubahan data, handler, API, atau izin. Scope lokal dan mudah dibalik sehingga diklasifikasikan kecil.

## Solusi

Ubah string label pada komponen terkait; tidak perlu subagent. Tidak melakukan eksplorasi tiga desain.

## Validasi ilustratif

Sesudah edit selesai, periksa tampilan label, tidak terpotong pada ukuran layar sasaran, navigasi keyboard, dan handler yang terhubung. Hasil simulasi: sesuai kriteria. Tidak ada screenshot, test otomatis, atau bukti nyata; kolom ini hanya contoh bentuk pelaporan.

## Review dan rilis

Tidak ada PR/commit nyata. Rencana dalam skenario: ikut rilis rutin dan pulihkan string jika diperlukan. Tidak ada perubahan panduan pengguna karena tindakan tidak berubah. Dokumen validasi kedua tidak diperlukan untuk contoh sekecil ini.

[Kembali ke panduan contoh](<../00 - Panduan Contoh.md>)
