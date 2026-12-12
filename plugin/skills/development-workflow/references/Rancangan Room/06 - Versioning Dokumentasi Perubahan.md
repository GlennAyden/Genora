---
tags: [room, versioning, dokumentasi-perubahan]
jenis: rancangan
status: belum-diterapkan
---
> **Referensi format 1.x.** Untuk 2.3 gunakan [enam domain dan tiga dokumen perubahan](../Studio.md) serta [protokol aktif](../Context.md). Jumlah dokumen dan lokasi bukti lama hanya berlaku untuk proyek 1.x.


# Versioning dokumentasi perubahan

Kesepakatan format untuk rancangan .room. Belum diterapkan ke proyek nyata. Ini konvensi kerja kita, bukan jumlah atau format wajib universal.

## Empat identitas yang berbeda

| Jenis | Contoh ilustratif | Makna |
|---|---|---|
| ID perubahan | CHG-0012 | Identitas tetap satu pekerjaan dalam proyek |
| Revisi dokumen | revision: 3 | Versi isi satu dokumen |
| Versi aplikasi | v1.4.0 | Rilis produk yang memuat perubahan |
| Kode dan batch yang diuji | commit a1b2c3d, T02-B03 | Mengikat hasil uji pada kode dan eksekusi tertentu |

Nomor rilis mengikuti kebijakan aplikasi. Tidak wajib menggunakan format versi tertentu jika proyek sudah memakai tag atau ID deployment lain.

## ID perubahan dan nama file

```text
.room/changes/CHG-0012-persetujuan-peminjaman/
  01-brief.md
  02-requirements.md
  ...
  07-summary.md
```

- ID unik per proyek, dialokasikan koordinator setelah memeriksa ID yang sudah ada. Format baru yang disarankan CHG-0001 dan seterusnya; ID lama tidak perlu dinomori ulang.
- ID tetap walaupun scope berubah atau rilis ditunda. Pertahankan nama folder agar tautan stabil.
- Subagent tidak membuat nomor secara bersamaan tanpa koordinasi.
- Perubahan baru yang berbeda scope mendapat ID baru dan menautkan perubahan asal.
- Perbarui file yang sama; hindari nama v2-final-revisi. Git menyimpan riwayat lengkap.
- Angka 01 pada nama file adalah urutan jenis dokumen, bukan nomor revisi. Untuk paket baru, ikuti [nama baku berkas perubahan](<01 - Struktur dan Sumber Informasi.md>) dan aturan penamaan di [panduan perubahan](<../Dokumentasi Perubahan/00 - Panduan Dokumentasi Perubahan.md#nama-fitur-dan-berkas>). Jangan mengganti nama yang sudah dipakai hanya untuk menyeragamkan riwayat.

## Revisi setiap dokumen

Contoh metadata pada dokumen kebutuhan:

```yaml
---
change_id: CHG-0012
document: requirements
revision: 3
status_dokumen: ditinjau
updated: 2026-09-17
---
```

Revisi dimulai dari 1 saat dokumen pertama kali diisi. Setiap dokumen memiliki revisi sendiri; perubahan pada dokumen 02 tidak menaikkan revisi semua dokumen lain.

Naikkan revisi ketika isi berubah bermakna: scope, kriteria penerimaan, aturan bisnis, rancangan, atau rencana kerja. Kelompokkan satu pembaruan yang saling terkait dalam satu kenaikan revisi, bukan per keystroke. Koreksi ejaan/format cukup dicatat oleh riwayat file. updated mencatat tanggal pembaruan, bukan identitas versi yang unik.

Untuk validasi, riwayat batch mencatat setiap eksekusi. Menambah baris hasil tidak perlu memicu revisi semua dokumen; naikkan revisi dokumen validasi jika skenario atau kesimpulan berubah bermakna. ID batch tetap menjadi acuan hasil spesifik.

revision berbeda dari status_dokumen. Dokumen revisi 3 bisa masih draft; status ditinjau bukan bukti aplikasi sudah lulus atau dirilis.

## Riwayat keputusan penting

Tambahkan tabel singkat pada dokumen yang mengalami perubahan makna, bila pembaca membutuhkan alasannya:

| Revisi | Tanggal | Perubahan penting | Alasan |
|---|---|---|---|
| 2 | 2026-09-16 | Persetujuan hanya untuk petugas | Memperjelas kewenangan |
| 3 | 2026-09-17 | Persetujuan ulang tidak mengurangi stok | Mencegah alokasi ganda |

Baris tersebut ilustratif. Tidak perlu menyalin seluruh git diff atau mencatat setiap edit kecil. Dokumen yang belum pernah berubah secara material tidak memerlukan tabel kosong tambahan.

## Bukti pengujian

Catat ID task/batch, kode yang diuji, lingkungan, serta dokumen/revisi kebutuhan yang menjadi acuan.

| Batch | Kode yang diuji (ilustrasi) | Acuan kebutuhan | Hasil ilustratif |
|---|---|---|---|
| T02-B01 | a1b2c3d | Dokumen 02, revisi 2, AC-02–AC-05 | Gagal |
| T02-B02 | d4e5f6a | Dokumen 02, revisi 3, AC-02–AC-05 | Lulus |

Tidak ada test nyata pada contoh tabel ini. Simpan versi lama melalui Git atau snapshot dokumen yang relevan jika Git belum tersedia. Nomor revisi tanpa isi yang dapat ditelusuri tidak cukup untuk merekonstruksi kebutuhan lama.

Jika kode belum di-commit:
- Catat commit dasar dan nyatakan ada perubahan lokal.
- Tautkan diff/snapshot yang relevan, termasuk file belum terlacak yang memengaruhi pengujian.
- Jangan mengklaim commit dasar sudah mencakup seluruh kode yang diuji.
- Jangan memasukkan rahasia atau data pribadi ke bukti.

Setelah kode atau kebutuhan berubah, evaluasi dampaknya sebelum menggunakan hasil lama. Jangan otomatis menyebut masih lulus atau mengulang seluruh suite tanpa alasan. Jadwal pelaksanaan tetap mengikuti [04 - Batch Testing dan Perbaikan](<../Rules/04 - Batch Testing dan Perbaikan.md>).

## Versi rilis

Catat di brief saja sebagai sumber utama:

```yaml
target_release: v1.4.0
released_in: []
```

Setelah rilis benar-benar terbukti:

```yaml
target_release: v1.4.0
released_in:
  - v1.4.0
```

released_in memakai daftar agar mendukung rilis bertahap atau backport tanpa mengganti tipe field. Daftar kosong berarti belum ada rilis yang tercatat. target_release boleh null bila belum ditentukan.

Satu rilis bisa memuat beberapa CHG. Rilis bertahap harus menjelaskan bagian perubahan, versi, dan bukti pada dokumen 07. Status rilis utama mengikuti cakupan yang benar-benar dilepas; jangan menyebut seluruh fitur dirilis jika hanya sebagian.

Jika tidak ada versi produk, gunakan ID deployment/commit yang jelas. Nomor rilis bukan otorisasi deployment. Jangan mengubah versi aplikasi ketika tugasnya hanya mencatat dokumentasi.

## Perubahan kecil

Cukup change_id, updated, dan referensi commit/bukti. revision opsional jika kebutuhan/keputusan berubah. Gunakan aturan rilis yang sama bila ada rilis, dengan catatan utama sebagai sumber.

## Versi aturan yang dipakai proyek

Saat workflow nanti diterapkan, catat lokasi sumber dan versi tetap rules pada AGENTS.md proyek. Gunakan commit/tag yang dapat ditelusuri atau snapshot aturan yang dipilih jika sumber belum memakai Git. Tanggal saja tidak cukup untuk memperoleh kembali isi lama. Snapshot menjadi acuan proyek yang terkendali, bukan salinan yang ikut diedit di banyak tempat. Tidak perlu membawa contoh, canvas, dan seluruh vault.

Pembaruan rules di Obsidian tidak otomatis mengganti versi proyek. Ketika proyek mengadopsi versi baru, tinjau perbedaannya dan perbarui rujukan. Catat pada rencana perubahan aktif hanya jika cara kerja atau keputusan task terdampak; minta keputusan pengguna hanya untuk perubahan kesepakatan yang material. Instruksi sistem/host dan instruksi pengguna yang berlaku tetap harus dipatuhi.

Ini belum membuat snapshot, commit, atau konfigurasi proyek apa pun.

## Dampak terhadap konteks

- INDEX menautkan sumber; tidak perlu menyalin semua nomor revisi ke indeks.
- Agen menggunakan revisi sebagai petunjuk perubahan, bukan cache otomatis.
- Tidak perlu memindai hash/revisi seluruh .room setiap langkah.
- Baca ulang sumber terkait bila berubah atau bukti tidak lagi cocok.

[Rancangan .room](<00 - Rancangan Room.md>)
[Panduan perubahan](<../Dokumentasi Perubahan/00 - Panduan Dokumentasi Perubahan.md>)
