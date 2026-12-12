---
tags: [room, rancangan, konteks]
jenis: rancangan
status: belum-diterapkan
---
> **Referensi format 1.x.** Untuk 2.3 gunakan [enam domain dan tiga dokumen perubahan](../Studio.md) serta [protokol aktif](../Context.md). Jumlah dokumen dan lokasi bukti lama hanya berlaku untuk proyek 1.x.


# Cara membaca dan memperbarui konteks

Ini protokol yang dirancang untuk .room, belum dipasang sebagai instruksi proyek.

## Saat mulai

1. Pahami permintaan dan instruksi yang berlaku.
2. Jika file/task sudah disebutkan dan konteks cukup, buka langsung bagian terkait.
3. Jika perlu orientasi, baca INDEX untuk memilih sumber.
4. Baca hanya bagian dokumen yang dibutuhkan. Gunakan judul, ID kriteria, ID task, dan pencarian terarah.
5. Perluas pembacaan bila ada dependensi, kontrak yang belum jelas, atau risiko.

INDEX dan ringkasan adalah peta, bukan pengganti pembacaan aturan penting. Untuk perubahan izin, data, atau API, periksa kontrak serta implementasi yang relevan.

Saat menyusun dokumentasi awal, baca seluruh 14 template secara bertahap dan isi masing-masing dokumen. Pembacaan selektif untuk task lanjutan tidak membolehkan melewatkan template saat penyusunan awal.

## Peta baca per tahap

| Tahap | Sumber yang dipilih sesuai kebutuhan |
|---|---|
| Orientasi | INDEX jika lokasi belum diketahui; brief dan batas proyek |
| Perencanaan | Kebutuhan, dampak, rancangan terkait; Rules 02 |
| Implementasi | Task pada dokumen 05, kriteria terkait, kontrak dan kode; Rules 01/04 |
| Delegasi | Paket task dan Rules 03, hanya jika memakai subagent |
| Desain | Bagian UI dan Rules 05, hanya jika masuk scope |
| Pengujian/perbaikan | Kriteria, skenario, bukti batch dan kode terdampak; Rules 04 |
| Penutupan/rilis | Bukti, ringkasan, sumber sistem terdampak, dan ketentuan rilis proyek |

Tabel ini bukan daftar wajib baca ulang. Gunakan konteks yang masih tersedia dan berlaku. Rules 06 dimuat jika perlu klarifikasi atau keputusan material; batas pentingnya tetap ada pada instruksi proyek.

## Kapan membaca ulang

| Kondisi | Tindakan |
|---|---|
| Informasi masih ada dalam konteks dan sumber tidak berubah | Gunakan kembali pemahaman yang ada |
| Memasuki task berbeda | Baca bagian yang relevan dengan task baru |
| Sesi/agen baru atau konteks diringkas | Pulihkan konteks dari penunjuk task dan sumber penting |
| Sumber diubah pengguna/agen lain | Baca ulang bagian terdampak sebelum mengandalkannya |
| Ringkasan bertentangan dengan kode/dokumen | Verifikasi sumber dan catat ketidaksesuaian |
| Bukti test berasal dari versi berbeda | Tentukan dampaknya; jangan otomatis menganggap masih berlaku |

Jangan memeriksa hash semua dokumen pada setiap langkah. Gunakan perubahan yang diketahui, diff yang relevan, atau metadata saat diperlukan. Ini tidak menjamin agen dapat mengingat semua isi tanpa pembacaan ulang.

## Saat memperbarui

- Akhir task: perbarui status task, sisa pekerjaan, dan penunjuk bukti.
- Akhir batch: tambahkan hasil dan kegagalan ke dokumen 06.
- Keputusan material: catat pada sumber keputusan yang sesuai.
- Sebelum serah terima: tulis langkah berikutnya dan blocker pada task aktif di dokumen 05.
- Sebelum menutup perubahan: selaraskan dokumentasi sistem yang terdampak dan status brief.
- INDEX berubah jika peta sumber atau pekerjaan aktif berubah; tidak perlu setiap edit kode.

Jangan membuat satu file status bersama yang selalu ditulis semua subagent. Koordinator mengelola penunjuk aktif; agen memperbarui dokumen/bagian yang memang menjadi tanggung jawabnya.

## Melanjutkan pekerjaan tanpa membaca semuanya

Gunakan tempat pencatatan yang sudah ada: checklist pada dokumen inisiasi untuk review, rencana (dokumen 05 perubahan besar) untuk task implementasi, atau catatan ringkas untuk perubahan kecil. Perbarui setelah review, perubahan blocker, atau serah terima:

- Dokumen/item atau task aktif dan statusnya untuk lingkup yang ditinjau.
- Keputusan material atau bukti yang masih dibutuhkan; bagian yang tertahan dan penanggung jawabnya.
- Satu langkah berikutnya dan tautan ke sumber yang perlu dibuka.

Draf yang siap dibahas sudah punya usulan/pertanyaan konkret, tetapi kesiapan dibangun perlu prasyarat kebutuhan, kontrak, dan rencana validasi yang cukup untuk task terkait. Jangan anggap persetujuan review sebagai bukti implementasi, uji atau rilis. INDEX cukup menunjuk, tanpa menyalin status; jangan membuat file status baru atau memaksa satu task global.

## Paket untuk subagent

Berikan tujuan task, scope/file yang dimiliki, kriteria relevan, batas data, tautan kontrak, aturan yang diperlukan, dan format hasil. Jangan otomatis memberikan seluruh riwayat percakapan atau seluruh .room.

Subagent boleh membaca dependensi tambahan ketika diperlukan dan harus melaporkan konflik atau ketidakjelasan. Pembagian kerja mengikuti [03 - Subagent dan Pembagian Kerja](<../Rules/03 - Subagent dan Pembagian Kerja.md>); jadwal uji mengikuti [04 - Batch Testing dan Perbaikan](<../Rules/04 - Batch Testing dan Perbaikan.md>).

## Ringkasan dan bukti

Ringkasan task cukup memuat tujuan, keputusan penting, bagian selesai/tersisa, versi bukti, dan tindakan berikutnya. Jangan menyalin kriteria, kontrak, serta hasil lengkap ke ringkasan baru. Tautkan sumbernya.

Log panjang disimpan terpisah. Saat mencari penyebab, baca bagian log terkait. Ringkasan hasil bukan pengganti bukti bahwa pengujian benar-benar dijalankan.

[Kembali ke rancangan](<00 - Rancangan Room.md>)
