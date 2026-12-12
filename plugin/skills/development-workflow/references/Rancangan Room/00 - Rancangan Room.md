---
tags: [room, rancangan, konteks]
jenis: rancangan
status: belum-diterapkan
---
> **Referensi format 1.x.** Untuk 2.3 gunakan [enam domain dan tiga dokumen perubahan](../Studio.md) serta [protokol aktif](../Context.md). Jumlah dokumen dan lokasi bukti lama hanya berlaku untuk proyek 1.x.


# Rancangan .room

**Status: rancangan di Obsidian.** Belum dibuat pada proyek, belum dipasang sebagai instruksi Codex, dan belum ada skill/plugin yang dibuat.

## Tujuan

Simpan dokumentasi satu proyek di tempat yang jelas, lalu baca hanya bagian yang diperlukan untuk tugas. Banyaknya file tersimpan tidak berarti semua harus dimuat ke konteks.

## Susunan

```text
project/
  AGENTS.md                 ← pintu masuk singkat
  .room/
    INDEX.md                ← peta sumber dan pekerjaan aktif
    system/                 ← dokumentasi sistem terkini
    changes/
      CHG-001-nama/
        01-brief.md
        ...                 ← tujuh dokumen untuk perubahan besar
        07-summary.md
        evidence/           ← hanya jika ada bukti file
      CHG-002-nama/
        perubahan.md        ← perubahan kecil
```

Nama .room adalah konvensi kita, bukan pengganti mekanisme AGENTS.md. Folder dan contoh di atas belum dibuat pada proyek nyata.

## Baca sesuai kebutuhan

Pilih task, lalu muat sumber yang diperlukan untuk tahap pekerjaan. Ikuti [peta baca dan pembaruan konteks](<02 - Cara Membaca dan Memperbarui Konteks.md>); tidak perlu membaca semua note rancangan.

Jangan membuat folder perubahan untuk pertanyaan umum atau audit baca-saja secara otomatis. Inisialisasi proyek hanya ketika pengguna memilih proyek dan meminta penerapan workflow.

## Catatan rancangan

- [Struktur dan sumber informasi](<01 - Struktur dan Sumber Informasi.md>)
- [Cara membaca dan memperbarui konteks](<02 - Cara Membaca dan Memperbarui Konteks.md>)
- [Template AGENTS.md — belum aktif](<03 - Template Instruksi Proyek.md>)
- [Template INDEX.md](<04 - Template Indeks Room.md>)
- [Contoh pemuatan satu task](<05 - Contoh Alur Satu Task.md>)

- [Versioning dokumentasi perubahan](<06 - Versioning Dokumentasi Perubahan.md>)

## Yang tetap digunakan

Rules dan template umum tetap dikelola di Obsidian. Dokumen proyek yang sudah ada tidak dipindah otomatis: gunakan sumber lama bila masih menjadi acuan, lalu tautkan dari INDEX. Jangan menyalin semua rules, contoh, atau canvas ke setiap proyek.

Rancangan ini tidak menjanjikan penghematan token tertentu. Pembacaan selektif perlu diuji pada proyek nyata untuk menilai kelengkapan konteks, pembacaan berulang, dan biaya pemeliharaan.

[Indeks utama](<../00 - Indeks Dokumentasi Development Web.md>)
