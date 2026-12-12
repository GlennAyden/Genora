---
tags: [rules, web-development]
jenis: aturan-kerja
dibuat: 2026-09-17
---
> **2.3** Gunakan [Studio](../Studio.md) dan [konteks](../Context.md). Nomor dokumen lama hanya rujukan substansi. Perubahan 01–03 masuk Proposal, 04–05 Plan dan 06–07 Review.


# Perencanaan task dan step

## Cakupan

Gunakan untuk memecah implementasi yang cukup besar. Perubahan kecil boleh menggunakan checklist singkat dalam satu catatan.

## Definisi

- **Task:** satu hasil yang cukup utuh untuk diverifikasi.
- **Step:** kegiatan implementasi di dalam task; bukan titik pengujian tersendiri.
- **Batch validasi:** kumpulan pemeriksaan yang mencakup hasil serta dampak task.

## Isi setiap task

- Tujuan dan hasil yang dapat diamati.
- Cakupan dan bagian terdampak.
- Dependensi task lain.
- Daftar step.
- Penanggung jawab dan kepemilikan file bila didelegasikan.
- Kriteria penerimaan.
- Cakupan batch pengujian.
- Risiko, keputusan terbuka, dan status.

## Urutan kerja

1. Baca kebutuhan dan analisis dampak.
2. Pecah pekerjaan menjadi task yang terbatas; usahakan hasilnya mencakup alur pengguna yang dapat diverifikasi.
3. Tentukan dependensi dan pekerjaan independen.
4. Tentukan batas implementasi dan cakupan validasi setiap task pada dokumen 05.
5. Jalankan pekerjaan mengikuti [siklus implementasi, testing, dan perbaikan](<04 - Batch Testing dan Perbaikan.md>). Rules 04 adalah sumber utama jadwal validasi; aturan ini hanya mengatur pembagian task.

Jangan membuat task sebesar seluruh proyek jika hasil antarkomponen baru dapat diperiksa di akhir. Jika desain task membuatnya belum bisa diuji, perjelas dependensi atau ubah pembagiannya sebelum implementasi.

Untuk Plan penambahan fitur, buat flowchart Mermaid di awal dokumen sesuai [template Plan](<../Dokumentasi Perubahan/Template Perubahan Besar/05 - Rencana Implementasi dan Rilis.md>). Selaraskan ID dan urutan task pada diagram dengan rincian rencana.

## Jejak kebutuhan sampai bukti

Untuk alur penting atau perubahan lintas komponen, tautkan **kriteria penerimaan → kontrak terkait → task → bukti batch** menggunakan ID/tautan bagian yang sudah ada. Rencana task menunjuk kriteria/kontrak; bukti batch menunjuk task, kriteria, kode/revisi yang diuji, lingkungan dan hasil. Ikuti tautannya untuk menilai dampak saat kebutuhan atau kontrak berubah. Bila belum ada bukti, tulis belum dijalankan dan jangan memakai rencana sebagai hasil.

Contoh: AC-02 menetapkan petugas berizin boleh menyetujui pengajuan. Task T02 merujuk AC-02, matriks akses dan operasi persetujuan di kontrak API; hasil batch T02-B01 nantinya mencatat jalur izin/penolakan pada revisi yang diuji. Simpan masing-masing informasi pada sumbernya. Perubahan lokal sederhana cukup satu catatan dan tidak perlu rantai dokumen tambahan.

## Contoh

**Task:** pengajuan tersimpan dan dapat dilihat petugas.

1. Sesuaikan struktur serta aturan data.
2. Implementasikan operasi backend dan izin.
3. Hubungkan formulir frontend.
4. Lengkapi tampilan petugas serta kondisi berhasil/gagal.
5. Setelah seluruh step implementasi selesai, jalankan batch validasi alur dan dampaknya.

## Dokumentasi

Simpan breakdown pada [dokumen 05](<../Dokumentasi Perubahan/Template Perubahan Besar/05 - Rencana Implementasi dan Rilis.md>) atau catatan ringkas untuk perubahan kecil.

[03 - Subagent dan Pembagian Kerja](<03 - Subagent dan Pembagian Kerja.md>).
[04 - Batch Testing dan Perbaikan](<04 - Batch Testing dan Perbaikan.md>).
[Kembali ke indeks rules](<00 - Indeks dan Cara Menggunakan Rules.md>).
