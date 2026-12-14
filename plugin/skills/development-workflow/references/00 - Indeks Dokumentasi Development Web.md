---
tags: [web-development, dokumentasi]
jenis: indeks
dibuat: 2026-09-17
---
> **Referensi format 1.x.** Untuk proyek baru gunakan [enam domain dan tiga dokumen perubahan](Studio.md) serta [protokol aktif](Context.md). Jumlah dokumen dan lokasi bukti lama hanya berlaku untuk proyek 1.x.


# Dokumentasi Development Web

Indeks ini adalah pintu masuk. Aturan dan petunjuk rinci berada pada catatan sumber masing-masing agar tidak perlu dipelihara di beberapa tempat.

## Mulai dari pekerjaan yang sesuai

| Pekerjaan | Sumber utama |
|---|---|
| Melihat alur kerja sederhana | Canvas cycle development |
| Memahami cara bekerja | [Indeks Rules](<Rules/00 - Indeks dan Cara Menggunakan Rules.md>) |
| Memperjelas permintaan atau keputusan | [06 - Klarifikasi dan Pengambilan Keputusan](<Rules/06 - Klarifikasi dan Pengambilan Keputusan.md>) |
| Membangun website baru | [Dokumentasi Awal — dokumen dan waktu penyusunan](<Dokumentasi Awal/00 - Panduan Dokumentasi Awal.md>) |
| Mengubah fitur atau memperbaiki bug | [Panduan perubahan](<Dokumentasi Perubahan/00 - Panduan Dokumentasi Perubahan.md>) — tujuh dokumen untuk perubahan cukup besar, satu atau dua untuk perubahan kecil |
| Mencari catatan pekerjaan nyata | [Daftar perubahan](<Dokumentasi Perubahan/Catatan Perubahan/00 - Daftar Perubahan.md>) |
| Melihat contoh pengisian | [Contoh ilustratif](<Dokumentasi Perubahan/Contoh Pengisian/00 - Panduan Contoh.md>) |
| Merancang dokumentasi per proyek dan pembacaan konteks | [Rancangan .room — belum diterapkan](<Rancangan Room/00 - Rancangan Room.md>) |

## Rujukan pengelolaan konteks

- [Batas dokumentasi sistem dan perubahan](<Rancangan Room/01 - Struktur dan Sumber Informasi.md>).
- [Peta baca per tahap](<Rancangan Room/02 - Cara Membaca dan Memperbarui Konteks.md>).
- [Batas pengisian template](<Dokumentasi Perubahan/00 - Panduan Dokumentasi Perubahan.md#batas-pengisian-template>).
- [Versi dokumen dan acuan rules proyek](<Rancangan Room/06 - Versioning Dokumentasi Perubahan.md>).

## Pengembangan awal

Ke-14 panduan sudah berada di folder **Dokumentasi Awal**. Lihat [daftar dokumen dan tahap pembuatannya](<Dokumentasi Awal/00 - Panduan Dokumentasi Awal.md>). Canvas menjelaskan kapan menyiapkannya serta rules yang berlaku pada setiap tahap.

## Menyimpan dokumentasi proyek

Ke-14 panduan dalam folder Dokumentasi Awal merupakan panduan/template sumber, bukan spesifikasi proyek yang sudah diisi. Simpan hasil pengisian pada folder dokumentasi proyek, lalu tautkan lokasi tersebut dari catatan proyek di vault.

Jika proyek dikelola di vault, gunakan misalnya `Proyek/Nama Proyek/Dokumentasi Sistem/`. Jika dokumentasi sudah berada pada repositori proyek, gunakan lokasi tersebut sebagai sumber utama dan jangan membuat salinan kedua. Folder contoh ini belum dibuat karena belum ada proyek yang sedang diisi.

Dokumentasi sistem menjelaskan kondisi terkini. Riwayat perubahan disimpan mengikuti [panduan perubahan](<Dokumentasi Perubahan/00 - Panduan Dokumentasi Perubahan.md>). Kriteria penerimaan memiliki satu sumber pada PRD/spesifikasi; pengujian merujuk sumber itu.

## Pemakaian dan batas

Daftar dokumen adalah sintesis praktik dan kesepakatan kerja, bukan jumlah file wajib universal. Dokumen disusun bertahap; detail fitur terdekat harus cukup jelas sebelum implementasi terkait. Rujukan dan waktu penyusunan tersedia di masing-masing panduan.

Rules Obsidian perlu dimuat melalui instruksi sesi atau rujukan AGENTS.md proyek; keberadaannya tidak mengaktifkan aturan secara otomatis.

## Rujukan umum

- [ISO/IEC/IEEE 29148:2018](https://www.iso.org/obp/ui?_escaped_fragment_=iso%3Astd%3Aiso-iec-ieee%3A29148%3Aed-2%3Av1%3Aen): rekayasa kebutuhan, berdasarkan cakupan publik.
- [ISO/IEC/IEEE 15289:2019](https://www.iso.org/standard/74909.html): dokumentasi siklus hidup.
- [C4](https://c4model.com/diagrams): pilih diagram yang memberi manfaat.
