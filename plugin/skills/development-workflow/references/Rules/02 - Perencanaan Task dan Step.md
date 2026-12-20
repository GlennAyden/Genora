---
tags: [rules, web-development]
jenis: aturan-kerja
dibuat: 2026-09-17
---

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
4. Tentukan batas implementasi dan cakupan validasi setiap task di Plan atau catatan yang berlaku.
5. Jalankan pekerjaan mengikuti [siklus implementasi, testing, dan perbaikan](<04 - Batch Testing dan Perbaikan.md>). Rules 04 adalah sumber utama jadwal validasi; aturan ini hanya mengatur pembagian task.

Jangan membuat task sebesar seluruh proyek jika hasil antarkomponen baru dapat diperiksa di akhir. Jika desain task membuatnya belum bisa diuji, perjelas dependensi atau ubah pembagiannya sebelum implementasi.

Untuk Plan penambahan fitur, buat flowchart Mermaid di awal dokumen sesuai [template Plan](../templates/changes/02-plan.md). Selaraskan ID dan urutan task pada diagram dengan rincian rencana.

## Perencanaan fase

Urutkan pekerjaan menurut dependensi. Gunakan urutan itu pada Delivery, diagram dan uraian. Tinjau dependensi antarfase yang saling mengunci. Setiap tugas aktif membutuhkan langkah yang masih berlaku. Tautkan layar dan operasi ke fitur pemilik kriteria atau dependensi yang terbukti. ID objek yang terdaftar saja belum menunjukkan kepemilikan.

Sesudah kesepakatan dicatat, bentuk Project → Feature → Phase → Task → Step sesuai kompleksitas. Fase adalah hasil yang bisa diperiksa dan dapat melibatkan beberapa fitur. Gunakan milestone dan daftar tugas Delivery, ID fitur yang stabil serta `depends` untuk urutan. Untuk tiap fase tautkan tujuan, batas, hasil, prasyarat, task, langkah, dampak, kriteria, pengujian, bukti, status dan syarat lanjut dari pemiliknya. Sebelum implementasi tentukan jenis bukti yang diperlukan tanpa mengisi hasil aktual.

Untuk pekerjaan substansial gunakan ID kriteria di `tasks[].criterionIds` dan ID layar, operasi atau entitas yang mewakili pekerjaan di `tasks[].relatedIds`. Cantumkan ID yang sama pada perubahan. Sertakan jalur penggantian dan [tes peralihan](../Replacement.md) bila relevan. Gunakan satu baris task per pekerjaan meski beberapa bagian membutuhkannya. Proyek lama dapat mempertahankan pemetaan asli.

Jalankan `node open.mjs project check "<root>" --plan --change <ID>` pada rencana yang sudah dicatat. Periksa urutan, kelengkapan task, hubungan kriteria dan peta. Untuk lingkup kecil gunakan `--plan --feature <ID> --scale small` dengan sumber dan visualisasi relevan yang ada. Jangan membuat paket tambahan untuk memenuhi pemeriksa. Konfirmasikan secara langsung bahwa roadmap serta visualisasi dapat dibuka di Studio dan sesuai lingkup. Pemeriksaan struktur tidak mengesahkan desain, persetujuan atau hasil uji. Perbaiki selisih sebelum pekerjaan terkait dan lanjutkan sesuai [batas pengembangan](../Goal-Driven.md#autonomous-implementation-validation).

Pada hasil pemeriksaan fase, `next.taskIds` memuat seluruh tugas fase berikutnya. Gunakan `next.availableTaskIds` bila tersedia untuk memilih tugas dengan prasyarat yang terpenuhi. Tetap cocokkan lingkup, izin dan akses. Bila daftar ini tidak tersedia, periksa status dan dependensi di Delivery.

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

Simpan breakdown pada [Plan](../templates/changes/02-plan.md) atau di sumber terkait untuk perubahan kecil. Pertahankan struktur paket lama sesuai [padanannya](../Studio.md#routing-konteks-dan-template).

[03 - Subagent dan Pembagian Kerja](<03 - Subagent dan Pembagian Kerja.md>).
[04 - Batch Testing dan Perbaikan](<04 - Batch Testing dan Perbaikan.md>).
[Kembali ke indeks rules](<00 - Indeks dan Cara Menggunakan Rules.md>).
