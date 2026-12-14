---
tags: [web-development, dokumentasi-perubahan, panduan]
dibuat: 2026-09-17
---
> **Referensi format 1.x.** Untuk proyek baru gunakan [enam domain dan tiga dokumen perubahan](../Studio.md) serta [protokol aktif](../Context.md). Jumlah dokumen dan lokasi bukti lama hanya berlaku untuk proyek 1.x.


# Panduan dokumentasi perubahan

## Kesepakatan kerja

Ikuti [Rules development dan perubahan](<../Rules/00 - Indeks dan Cara Menggunakan Rules.md>) sesuai scope. Rencana task serta pembagian agen mengacu pada rules; validasi dilakukan per batch pada akhir task. Workflow desain tiga alternatif hanya berlaku ketika pemicunya terpenuhi.

- **Perubahan cukup besar:** buat tujuh dokumen terpisah dari template perubahan besar serta satu website dokumentasi statik dari sumber Markdown tersebut.
- **Perubahan kecil:** cukup satu catatan ringkas; gunakan dokumen kedua jika bukti validasi/rilis perlu dipisahkan.
- Aturan ini adalah pilihan kerja yang disepakati dalam sesi, bukan standar universal industri.
- Template adalah panduan kosong, bukan bukti pekerjaan sudah dilakukan.
- Semua dokumen tidak harus lengkap di awal. Isi kebutuhan dan rencana sebelum implementasi terkait; isi bukti setelah tindakan nyata.

## Memilih besar atau kecil

| Perubahan kecil | Perubahan cukup besar |
|---|---|
| Scope lokal, perilaku jelas, dependensi sedikit | Mengubah alur utama atau beberapa komponen yang saling bergantung |
| Dampak mudah diperiksa, risiko rendah, mudah dipulihkan | Menyangkut data lama, hak akses, kontrak API, atau integrasi dengan dampak berarti |
| Contoh: koreksi teks, perbaikan tampilan lokal, validasi sederhana dengan dampak terbatas | Contoh: fitur persetujuan baru, perubahan model izin, migrasi data, perbaikan stok ganda lintas transaksi |

Jumlah baris kode bukan ukuran utama. Saat ragu, lakukan analisis dampak singkat dahulu. Naikkan klasifikasi jika temuan menunjukkan risiko lebih besar; jangan menggandakan isi tanpa kebutuhan.

## Isi folder ini

```text
Dokumentasi Perubahan/
  00 - Panduan Dokumentasi Perubahan.md
  Template Perubahan Besar/       ← tujuh template sumber
  Template Perubahan Kecil/       ← satu template utama + satu opsional
  Contoh Pengisian/               ← ilustrasi terpisah, bukan pekerjaan aktif
  Catatan Perubahan/              ← tempat pekerjaan nyata
    00 - Daftar Perubahan.md
    CHG-001 - Nama perubahan/     ← dibuat ketika ada pekerjaan nyata
      [salinan template sesuai klasifikasi]
```

Folder CHG-001 pada contoh struktur belum dibuat untuk pekerjaan nyata. Contoh pengisian ilustratif berada terpisah di Contoh Pengisian. Simpan diagram, desain, dan bukti tambahan dalam subfolder evidence milik perubahan jika diperlukan. Nama ini juga dipakai dalam rancangan proyek.

## Perubahan besar: tujuh dokumen

- [01 - Brief Perubahan](<Template Perubahan Besar/01 - Brief Perubahan.md>)
- [02 - Spesifikasi dan Kriteria Penerimaan](<Template Perubahan Besar/02 - Spesifikasi dan Kriteria Penerimaan.md>)
- [03 - Analisis Dampak dan Investigasi](<Template Perubahan Besar/03 - Analisis Dampak dan Investigasi.md>)
- [04 - Rancangan Solusi](<Template Perubahan Besar/04 - Rancangan Solusi.md>)
- [05 - Rencana Implementasi dan Rilis](<Template Perubahan Besar/05 - Rencana Implementasi dan Rilis.md>)
- [06 - Skenario dan Hasil Validasi](<Template Perubahan Besar/06 - Skenario dan Hasil Validasi.md>)
- [07 - Ringkasan PR dan Pembaruan Dokumentasi](<Template Perubahan Besar/07 - Ringkasan PR dan Pembaruan Dokumentasi.md>)

Dokumen 01 menggunakan nama **Brief Perubahan** agar dapat dipakai untuk bug maupun fitur. Investigasi bug ditempatkan pada dokumen 03. Rencana rilis berada pada dokumen 05. Ini mempertahankan tujuh dokumen yang disepakati sekaligus mencakup kebutuhan perbaikan dan operasional.

Untuk penambahan fitur yang memakai dokumen 05 (Plan), mulai isi Plan dengan flowchart Mermaid dari awal pengerjaan sampai kondisi selesai. Ikuti posisi dan petunjuk pada template 05; aturan ini tidak menambah jumlah dokumen.

### Peta awal Brief dan website review

Awali isi Brief, setelah judul dan sebelum identitas, dengan peta layar/navigasi frontend dari atas ke bawah. Tampilkan cabang peran relevan dan hubungan dengan produk yang sudah ada. Tambahkan peta hierarki bila produk mempunyai beberapa program atau turunan. Tampilkan diagram backend tersendiri yang mengikuti tindakan pada layar dari masukan sampai hasil. Diagram Brief menjelaskan produk dan status cakupannya; flowchart Plan tetap menjelaskan urutan pengerjaan.

Gunakan simpul ringkas, legenda garis, serta lima status teks dan warna yang konsisten: **Done**, **In progress**, **Adaptasi**, **To do**, **Perlu definisi**. Status harus memiliki bukti dan batas program/lingkungan; bedakan fitur existing, pekerjaan baru, serta integrasi yang belum diverifikasi. Jangan menggambar ulang kartu layar untuk memelihara peta. [Panduan peta dan situs perubahan](<01 - Peta dan Situs Perubahan.md>) menjelaskan arti status, contoh Mermaid, cara membangun situs, dan batch pemeriksaannya.

Website statik adalah keluaran standar paket perubahan substansial, bukan dokumen kedelapan atau sumber isi baru. Semua halaman berasal dari Markdown yang diedit. Situs menyediakan navigasi dan pencarian dokumen, tautan antarbagian, Mermaid yang dirender saat build, serta zoom, geser kanan/kiri, sesuaikan ukuran dan layar penuh. Hasil build berjalan di hosting statik atau server file biasa tanpa API pembaca Markdown, database, atau login. Dokumen fondasi yang disetujui dapat ditautkan atau disertakan sebagai halaman referensi. Gunakan situs secara lokal untuk review; jangan memublikasikannya tanpa permintaan atau otorisasi yang berlaku. Jalur inisiasi 14 dokumen serta satu/dua catatan untuk perubahan kecil tetap berlaku.

### Nama fitur dan berkas

- Tetapkan satu nama tampilan fitur di Brief (misalnya **Trial Campaigns**); gunakan nama yang sama saat menyebut fitur di judul Plan, diagram, spesifikasi, dan ringkasan. Nama jenis dokumen tetap boleh menjadi bagian judul. Simpan nama fitur di satu sumber utama dan tautkan Brief bila diperlukan.
- Gunakan slug huruf kecil dengan tanda hubung untuk bagian nama folder, misalnya `trial-campaigns`. Pertahankan skema ID yang dipakai proyek. `CHG-20261115-trial-campaigns` hanya contoh format bila proyek memakai ID berbasis tanggal. Jangan ulangi slug dalam setiap nama file.
- Paket baru memakai nama file pendek, bernomor, dan konsisten: `01-brief.md`, `02-requirements.md`, `03-investigation.md`, `04-design.md`, `05-plan.md`, `06-validation.md`, `07-summary.md`. Nama template sumber tetap dipakai untuk menemukan petunjuk pengisian. File perubahan lama tidak perlu diganti nama; gunakan tautan yang sesuai dengan file nyata.

## Perubahan kecil: satu atau dua dokumen

- [01 - Catatan Perubahan Ringkas](<Template Perubahan Kecil/01 - Catatan Perubahan Ringkas.md>) — selalu digunakan untuk perubahan kecil.
- [02 - Bukti Validasi dan Rilis](<Template Perubahan Kecil/02 - Bukti Validasi dan Rilis.md>) — opsional; jangan menduplikasi bukti yang sudah ada pada catatan utama.

## Sumber utama informasi dan status

| Informasi | Sumber utama | Catatan lain |
|---|---|---|
| Identitas, pemilik perubahan, scope, status pekerjaan/rilis | Dokumen 01 (catatan utama untuk perubahan kecil) | Tautkan, jangan salin status |
| Laporan bug dan reproduksi awal | Dokumen 01 | Dokumen 03 menambahkan investigasi |
| Kriteria penerimaan | Dokumen 02 | Dokumen 05/06 merujuk ID kriteria |
| Analisis, diagnosis dan risiko | Dokumen 03 | Ringkasan boleh merujuk sumber |
| Rancangan dan alasan keputusan | Dokumen 04 | ADR/lampiran jika dibutuhkan |
| Task, pemilik task, rencana rilis | Dokumen 05 | Dokumen 06 mencatat hasil |
| Hasil pengujian dan pemeriksaan rilis | Dokumen 06 | Dokumen 07 cukup merangkum dan menautkan |
| Perubahan akhir, review dan referensi PR | Dokumen 07 | Brief merujuk bukti untuk status |
| Kondisi sistem terkini | Dokumentasi proyek (PRD/ERD/API/panduan) | Catatan perubahan menyimpan sejarah |

**Status dokumen** pada properties: draft / ditinjau / siap digunakan / digantikan. Status ini menunjukkan kematangan catatan, bukan kelulusan implementasi. Ubah `jenis: template` menjadi `jenis: catatan-perubahan` pada salinan yang diisi.

**Status pekerjaan** utama: direncanakan / dikerjakan / terhambat / tervalidasi / dibatalkan.

**Status rilis** utama: belum direncanakan / menunggu otorisasi / dijadwalkan / dirilis / dipulihkan / tidak diperlukan.

Jangan menyamakan dokumen siap, task tervalidasi, PR di-merge, dan aplikasi dirilis. Daftar perubahan hanya menautkan status pada brief agar tidak menjadi sumber status kedua. Pekerjaan tanpa rilis dapat menggunakan “tidak diperlukan” dengan alasan; bukan memaksakan deployment.

## Versioning

Gunakan [panduan versioning](<../Rancangan Room/06 - Versioning Dokumentasi Perubahan.md>): ID perubahan tetap, revisi dokumen terpisah, dan versi rilis dicatat pada brief. Bukti pengujian menunjuk kode serta revisi kebutuhan yang diuji. Metadata template diisi saat disalin ke pekerjaan nyata; bukan bukti bahwa proyek telah diterapkan.

## Contoh pengisian

Lihat [contoh kecil dan besar](<Contoh Pengisian/00 - Panduan Contoh.md>). Semua isi dan hasilnya merupakan ilustrasi, bukan pekerjaan atau pengujian nyata. Jangan masukkan contoh ke daftar perubahan aktif.

## Cara memakai

Pilih satu lokasi utama. Untuk proyek yang nanti mengaktifkan [workflow .room](<../Rancangan Room/00 - Rancangan Room.md>), hasil pengisian berada di .room/changes pada repositori. Catatan Perubahan di vault hanya untuk pekerjaan yang memang dikelola di vault; jangan membuat salinan pekerjaan yang sama di kedua lokasi. Contoh tetap berada di Contoh Pengisian. Belum ada proyek yang diaktifkan atau catatan nyata yang dipindahkan.

1. Tentukan ID, proyek, nama, dan klasifikasi perubahan.
2. Buat subfolder perubahan pada lokasi utama yang dipilih.
3. Salin tujuh template besar atau satu/dua template kecil ke subfolder tersebut; isi salinannya.
4. Tautkan pekerjaan dari INDEX proyek, atau dari [Daftar Perubahan](<Catatan Perubahan/00 - Daftar Perubahan.md>) jika dikelola di vault.
5. Lengkapi dokumen sesuai tahap; tautkan PR, pengujian, desain, dan bukti rilis yang relevan.
6. Perbarui dokumentasi sistem yang terdampak. Catatan perubahan menyimpan sejarah, sedangkan dokumentasi sistem menjelaskan kondisi terkini.
7. Untuk perubahan substansial, bangun atau perbarui website statik dari sumber Markdown; lakukan batch pemeriksaan situs setelah seluruh step terkait selesai. Catat hasilnya di dokumen 06 dan tautkan lokasi situs dari dokumen 07.

## Batas pengisian template

Salin metadata dan bagian isian yang relevan. Petunjuk pemakaian di panduan ini tidak perlu disalin ke setiap pekerjaan. Ubah jenis menjadi catatan-perubahan, isi change_id dan updated, serta ikuti panduan versioning. Status dokumen menunjukkan kematangan catatan; status pekerjaan/rilis hanya di brief.

Tujuh dokumen tetap dipakai untuk perubahan besar, tetapi panjangnya mengikuti kebutuhan. Hapus bagian opsional yang tidak relevan. Untuk bagian berisiko seperti data, izin, migrasi, atau rilis, beri alasan singkat bila tidak berlaku agar jelas sudah dipertimbangkan. Pemilik dokumen boleh mengikuti pemilik perubahan; isi terpisah hanya jika berbeda. Jangan meninggalkan placeholder seolah pekerjaan telah selesai.

Untuk pembagian kebutuhan, task, dan bukti antara sistem dengan perubahan, gunakan [batas sumber informasi](<../Rancangan Room/01 - Struktur dan Sumber Informasi.md#batas-sistem-dan-perubahan>).

## Waktu pengisian perubahan besar

| Dokumen | Sebelum implementasi | Selama/sesudah implementasi |
|---|---|---|
| 01 Brief | Masalah, tujuan, scope | Koreksi jika arah berubah |
| 02 Spesifikasi | Perilaku dan kriteria penerimaan | Catat keputusan kebutuhan baru |
| 03 Dampak/investigasi | Bukti, diagnosis, risiko | Tambahkan temuan dan dampak aktual |
| 04 Solusi | Pendekatan yang cukup jelas | Sesuaikan dengan solusi akhir |
| 05 Implementasi/rilis | Urutan kerja dan risiko rilis | Rincikan serta verifikasi prosedur sebelum rilis |
| 06 Validasi | Rencanakan skenario | Isi bukti dan hasil nyata |
| 07 PR/dokumentasi | Belum perlu lengkap | Ringkas perubahan akhir, review, dan tautan bukti rilis |

Untuk insiden aktif, prioritaskan pemulihan dan pencatatan tindakan/bukti; jangan menunda penanganan hanya demi melengkapi tujuh file. Lengkapi sesudah situasi terkendali. Postmortem tambahan diperlukan sesuai dampak dan kebijakan proyek.

## Hubungan dengan dokumentasi awal

[00 - Indeks Dokumentasi Development Web](<../00 - Indeks Dokumentasi Development Web.md>) tetap menjadi indeks persiapan dan dokumentasi sistem. Perubahan fitur tidak mengharuskan membuat ulang semua dokumen awal. Perbarui hanya sumber yang terdampak, misalnya PRD, ERD, hak akses, API contract, atau panduan penggunaan.

## Dasar rujukan

- [Rails: pelaporan dan reproduksi bug](https://guides.rubyonrails.org/contributing_to_ruby_on_rails.html#reporting-an-issue).
- [Google: deskripsi perubahan](https://google.github.io/eng-practices/review/developer/cl-descriptions.html).
- [Google: pembaruan dokumentasi saat review](https://google.github.io/eng-practices/review/reviewer/looking-for.html#documentation).
- [GitLab: desain arsitektur](https://handbook.gitlab.com/handbook/engineering/architecture/workflow/).
- [AWS: ADR untuk keputusan penting](https://docs.aws.amazon.com/prescriptive-guidance/latest/architectural-decision-records/adr-process.html).
- [Google SRE: rilis terbatas](https://sre.google/workbook/canarying-releases/).

Sumber mendukung praktik terkait; jumlah tujuh dokumen dan pembagian folder merupakan kesepakatan kerja sesi ini.
