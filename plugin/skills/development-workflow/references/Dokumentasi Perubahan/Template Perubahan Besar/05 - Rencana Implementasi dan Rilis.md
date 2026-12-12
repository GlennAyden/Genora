---
tags: [web-development, dokumentasi-perubahan, template]
jenis: template
status_dokumen: draft
change_id: null
document: plan
revision: 1
updated: null
---
> **Referensi format 1.x.** Untuk 2.3 gunakan [enam domain dan tiga dokumen perubahan](../../Studio.md) serta [protokol aktif](../../Context.md). Jumlah dokumen dan lokasi bukti lama hanya berlaku untuk proyek 1.x.


# Rencana implementasi dan rilis: [Nama fitur atau perubahan]

## Flowchart pengerjaan fitur

Untuk **penambahan fitur**, letakkan blok Mermaid ini di awal Plan, tepat setelah judul dan sebelum identitas atau rincian task. Gunakan `flowchart` dan ganti contoh dengan alur nyata dari langkah awal hingga kondisi selesai. Tunjukkan urutan dan dependensi task, titik keputusan yang mengubah alur, batch validasi di akhir task terkait, serta rilis atau serah terima sesuai cakupan. Jika membantu memahami rencana, tampilkan titik masuk, aktivitas fitur, dan perpindahan antarperan seperti pada contoh Trial Campaigns. Gunakan nama fitur yang sama dengan Brief pada judul Plan dan diagram. Pakai ID task yang sama dengan rincian di bawah dan perbarui diagram bila rencana berubah. Diagram ini merangkum rencana pengerjaan fitur, bukan bukti pelaksanaan.

```mermaid
flowchart TD
    A(["Mulai: Nama fitur"]) --> B["Pastikan kebutuhan dan kontrak siap"]
    B --> C["T01: Selesaikan semua step implementasi"]
    C --> D["Jalankan batch validasi T01"]
    D --> E{"Batch lulus?"}
    E -->|Tidak| F["Tangani semua temuan yang bisa diperbaiki"]
    F --> D
    E -->|Ya| G["Rilis jika diotorisasi atau serahkan hasil sesuai scope"]
    G --> H([Selesai])
```

Untuk perubahan yang tidak menambah fitur, bagian ini opsional. Bila perubahan kecil hanya memakai catatan ringkas, jangan membuat dokumen Plan tambahan semata untuk diagram.

Aturan: [02 - Perencanaan Task dan Step](<../../Rules/02 - Perencanaan Task dan Step.md>), [03 - Subagent dan Pembagian Kerja](<../../Rules/03 - Subagent dan Pembagian Kerja.md>), dan [04 - Batch Testing dan Perbaikan](<../../Rules/04 - Batch Testing dan Perbaikan.md>). Catat rules yang relevan, batas task, kepemilikan pekerjaan, serta batch validasinya.

## Identitas

- ID / tautan brief perubahan: [tautkan dokumen 01 pada folder perubahan nyata]
- Pemilik dokumen: [isi hanya jika berbeda dari pemilik perubahan]

## Isi

### Daftar task

| ID task | Hasil yang dituju | Dependensi | Pemilik / agen | Batas file / komponen | Status |
|---|---|---|---|---|---|
| T01 | [isi] | [isi atau tidak ada] | [isi] | [isi] | Direncanakan |

### Rincian task T01

- Kriteria penerimaan: [ID dari dokumen 02].
- Step implementasi: [daftar berurutan].
- Batas task siap diuji: [hasil seluruh step].
- Cakupan batch validasi: [skenario, perintah/suite yang relevan, lingkungan].
- Pemilik implementasi/pengujian: [isi; model sesuai Rules 03 bila didelegasikan].
- Risiko atau blocker: [isi].
- Hasil batch: [tautkan dokumen 06, jangan salin hasil].

Ulangi bagian rincian untuk setiap task. Status task bukan status keseluruhan perubahan; brief menyimpan status pekerjaan utama.

### Milestone atau perkiraan bila berguna

[isi]

### Strategi migrasi dan kompatibilitas

[isi]

### Lingkungan validasi

[isi]

### Website dokumentasi statik untuk review

- Sumber: [folder paket tujuh Markdown; referensi fondasi yang disetujui].
- Tooling: [salinan lokal seluruh `scripts/change-site`, Node >=22.12 dan `npm ci`; lihat panduan peta dan situs].
- Build dan output: [`node build.mjs --source <paket> --out <direktori-baru-atau-kosong>`; output di luar sumber; tambahkan `--reference <file>` bila dibutuhkan].
- Preview: [server statik lokal, URL dan perintah; tanpa API Markdown, database atau login].
- Batch situs: [buka 01–07/referensi, navigasi, pencarian, tautan dan anchor, SVG frontend/backend, label panjang, zoom, geser kanan/kiri, sesuaikan ukuran, layar penuh; catat bukti di 06].
- Publikasi: [lokal untuk review; hanya rencanakan publikasi jika diminta/diotorisasi].

Website adalah hasil build dari Markdown, bukan sumber isi tambahan. Pertahankan flowchart pengerjaan fitur di awal Plan.

### Cara rollout dan cakupan pengguna

[isi]

### Pemeriksaan setelah rilis

[isi]

### Pemantauan dan kriteria penghentian

[isi]

### Rollback atau perbaikan maju

[isi]

### Backup/pemulihan data bila terdampak

[isi]

### Otorisasi rilis sesuai proyek

[isi]

## Petunjuk

Rencana rilis disertakan di dokumen ini agar tujuh dokumen mencakup operasional. Rollback kode belum tentu membalik perubahan data. Untuk insiden aktif, catat mitigasi dan prioritaskan pemulihan tanpa menunggu semua dokumen lengkap.

## Navigasi

[Panduan dokumentasi perubahan](<../00 - Panduan Dokumentasi Perubahan.md>)
