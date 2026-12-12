---
tags: [room, rancangan, konteks]
jenis: rancangan
status: belum-diterapkan
---
> **Referensi format 1.x.** Untuk 2.3 gunakan [enam domain dan tiga dokumen perubahan](../Studio.md) serta [protokol aktif](../Context.md). Jumlah dokumen dan lokasi bukti lama hanya berlaku untuk proyek 1.x.


# Struktur dan sumber informasi

## Pemilik informasi

| Lokasi | Isi utama | Bukan tempat untuk |
|---|---|---|
| AGENTS.md | Batas penting proyek, instruksi baca, rujukan workflow yang dapat diakses | Seluruh riwayat dan template |
| .room/INDEX.md | Tujuan proyek singkat, peta sumber, tautan perubahan/task aktif | Status detail yang disalin dari brief |
| .room/system/ | Kebutuhan, rancangan, kontrak dan panduan sistem terkini | Catatan sementara setiap percobaan |
| .room/changes/CHG-.../ | Tujuan perubahan, task, keputusan dan hasil | Salinan lengkap dokumen sistem |
| evidence/ milik perubahan | Log, screenshot atau laporan relevan | Kredensial, data pribadi mentah, log tanpa batas |

INDEX boleh menyebut task yang dituju sebagai penunjuk. Status pekerjaan/rilis tetap berada di brief; status task dan langkah berikutnya berada di rencana task. Bukti pengujian tetap berada di catatan validasi.

## Dokumentasi sistem

Gunakan seluruh [14 panduan awal](<../Dokumentasi Awal/00 - Panduan Dokumentasi Awal.md>) saat menyusun dokumentasi awal. Masing-masing harus menjadi dokumen terpisah. Nama file untuk struktur baru:

```text
system/
  01-brief.md
  02-research.md
  03-scope.md
  04-requirements.md
  05-flows.md
  06-architecture.md
  07-access.md
  08-data.md
  09-api.md
  10-ui.md
  11-content.md
  12-validation.md
  13-roadmap.md
  14-operations.md
```

Seluruh 14 dokumen wajib dibuat dan diisi sesuai template; tidak boleh digabung. Dokumen existing yang sudah terpisah dan memadai dapat digunakan sebagai sumber tanpa disalin. Jika sumber existing mencampur beberapa topik, buat dokumen topik terpisah berisi penjelasan yang cukup dan rujukan sumber, tanpa menghapus sumber lama. Jika kontrak API sudah bersumber dari OpenAPI atau model data dari migrasi, dokumentasikan arti/keputusan dan tautkan sumber teknis; jangan menyalin semua detail menjadi versi lain.

## Batas sistem dan perubahan

| Informasi | Sistem terkini | Catatan perubahan |
|---|---|---|
| Kebutuhan | Perilaku yang sudah berlaku | Selisih perilaku dan kriteria perubahan yang sedang dikerjakan |
| Rencana | Prioritas dan milestone lintas fitur | Task, step, pemilik, dan blocker pelaksanaan |
| Validasi | Strategi, lingkungan, dan syarat rilis umum | Skenario khusus, eksekusi batch, kegagalan, dan bukti |

Sebelum perubahan berlaku, kebutuhan baru tetap ditandai sebagai rencana. Saat perubahan selesai, selaraskan sumber sistem dengan kondisi yang benar-benar berlaku. Riwayat kebutuhan dan bukti tetap berada di folder perubahan. Sumber sistem menautkan bukti jika diperlukan, bukan menyalin tabel batch. Untuk pembangunan awal tanpa paket perubahan, rencana dan bukti boleh berada di dokumentasi awal; saat memakai paket perubahan, tautkan sumber yang sama tanpa menggandakannya.

## Dokumentasi perubahan

Perubahan besar menggunakan tujuh dokumen yang sudah disepakati:

| Nama file untuk perubahan baru | Template sumber |
|---|---|
| 01-brief.md | [01 - Brief Perubahan](<../Dokumentasi Perubahan/Template Perubahan Besar/01 - Brief Perubahan.md>) |
| 02-requirements.md | [02 - Spesifikasi dan Kriteria Penerimaan](<../Dokumentasi Perubahan/Template Perubahan Besar/02 - Spesifikasi dan Kriteria Penerimaan.md>) |
| 03-investigation.md | [03 - Analisis Dampak dan Investigasi](<../Dokumentasi Perubahan/Template Perubahan Besar/03 - Analisis Dampak dan Investigasi.md>) |
| 04-design.md | [04 - Rancangan Solusi](<../Dokumentasi Perubahan/Template Perubahan Besar/04 - Rancangan Solusi.md>) |
| 05-plan.md | [05 - Rencana Implementasi dan Rilis](<../Dokumentasi Perubahan/Template Perubahan Besar/05 - Rencana Implementasi dan Rilis.md>) |
| 06-validation.md | [06 - Skenario dan Hasil Validasi](<../Dokumentasi Perubahan/Template Perubahan Besar/06 - Skenario dan Hasil Validasi.md>) |
| 07-summary.md | [07 - Ringkasan PR dan Pembaruan Dokumentasi](<../Dokumentasi Perubahan/Template Perubahan Besar/07 - Ringkasan PR dan Pembaruan Dokumentasi.md>) |

Nama file di atas berlaku untuk paket perubahan besar baru. Ikuti [aturan nama fitur dan folder](<../Dokumentasi Perubahan/00 - Panduan Dokumentasi Perubahan.md#nama-fitur-dan-berkas>). File lama seperti `03-impact.md` tetap sah; jangan ubah nama atau tautannya secara otomatis.

Perubahan kecil memakai perubahan.md dari [template ringkas](<../Dokumentasi Perubahan/Template Perubahan Kecil/01 - Catatan Perubahan Ringkas.md>), dengan validasi.md opsional. evidence/ dibuat hanya jika ada artefak yang perlu disimpan.

Isi status dan batas tiap dokumen mengikuti [panduan perubahan](<../Dokumentasi Perubahan/00 - Panduan Dokumentasi Perubahan.md>). Saat memakai template di proyek, ubah tautan Obsidian menjadi tautan Markdown relatif yang benar untuk proyek itu.

## Versi dan riwayat

Format ID, revisi dokumen, rilis, dan referensi kode mengikuti [panduan versioning](<06 - Versioning Dokumentasi Perubahan.md>). Gunakan file yang sama dan pertahankan riwayat.

- Dokumentasi penting sebaiknya ditinjau dan disimpan bersama kode melalui Git.
- Bukti besar atau sensitif mengikuti ketentuan penyimpanan proyek; jangan masukkan rahasia.
- Perubahan selesai tetap di foldernya agar tautan stabil. INDEX aktif cukup menautkan pekerjaan aktif.
- Jika riwayat sudah banyak, tambahkan changes/INDEX.md sebagai daftar historis yang dibaca sesuai kebutuhan; tidak perlu sejak awal.
- Jangan menghapus catatan hanya untuk mengurangi konteks. Kurangi pembacaan, bukan bukti penting.

[Kembali ke rancangan](<00 - Rancangan Room.md>)
