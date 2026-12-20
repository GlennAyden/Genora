---
tags: [web-development, dokumentasi-perubahan, mermaid, situs-statik]
jenis: panduan
dibuat: 2026-12-11
---
> **Referensi format 1.x.** Untuk proyek baru gunakan [enam domain dan tiga dokumen perubahan](../Studio.md) serta [protokol aktif](../Context.md). Jumlah dokumen dan lokasi bukti lama hanya berlaku untuk proyek 1.x.


# Peta dan situs perubahan substansial

Gunakan bersama [panduan perubahan](<00 - Panduan Dokumentasi Perubahan.md>) dan tujuh template yang ada. Ketentuan ini berlaku untuk paket perubahan substansial; jalur inisiasi dan perubahan kecil tidak berubah. Contoh alur di sini hanya menunjukkan pola penyajian. Tentukan status fitur berdasarkan bukti dari proyek yang sedang ditinjau.

## Posisi dan isi peta

Untuk perubahan baru ikuti [urutan dokumentasi](../Goal-Driven.md). Terapkan posisi peta berikut saat perencanaan setelah kesepakatan. Pertahankan paket lama.

Di `01-brief.md`, letakkan bagian peta tepat setelah judul, sebelum identitas dan uraian kebutuhan. Gunakan diagram Mermaid `flowchart TD` sederhana dengan ID stabil, label pendek dan jalur dari atas ke bawah. Pecah diagram yang terlalu besar berdasarkan alur atau peran; jelaskan detail dan label panjang dalam paragraf atau tabel yang ditautkan. Jangan mengubahnya menjadi kumpulan kartu layar yang perlu digambar ulang.

1. **Frontend:** layar dan perpindahan pengguna, pintu masuk dari produk yang sudah ada, cabang peserta/admin atau peran relevan, serta hasil dan jalur kembali bila penting.
2. **Hierarki program:** tambahkan diagram terpisah bila produk memiliki beberapa program atau turunan. Tunjukkan induk, program, bagian/submateri yang relevan dan cabang yang belum didefinisikan. Jangan membuat cabang baru seolah sudah disetujui.
3. **Backend:** diagram tersendiri untuk tindakan pada layar → masukan/identitas → pemeriksaan izin dan validasi → proses/penyimpanan → hasil yang diterima pengguna. Tampilkan penolakan atau kegagalan bila memengaruhi kontrak. Cabang backend harus dapat ditelusuri ke tindakan frontend; jangan menganggap keberadaan layar membuktikan integrasi.

Flowchart `05-plan.md` tetap diperlukan untuk penambahan fitur dan menggambarkan task, dependensi, batch validasi dan serah terima. Peta Brief tidak menggantikannya.

## Bahasa status dan legenda

Tulis status pada label simpul; warna hanya membantu membaca. Gunakan palet yang sama pada semua diagram paket.

| Teks status | Kelas Mermaid | Isi / garis | Penggunaan |
|---|---|---|---|
| Done | done | `#d9f1e3` / `#398057` | Tersedia pada lingkup yang disebut, dengan bukti yang cukup untuk klaim tersebut. Sebutkan apakah bukti hanya kode, uji lokal, staging, atau produksi. |
| In progress | progress | `#dbe8ff` / `#4976a8` | Ada bukti pengerjaan sebagian; pekerjaan, integrasi atau validasi masih tersisa. |
| Adaptasi | adapt | `#fff0cf` / `#a1782e` | Padanan existing sudah terbukti di program/lingkup lain; perubahan untuk lingkup tujuan masih diperlukan. |
| To do | todo | `#ebedf2` / `#717989` | Kebutuhan sudah ditetapkan dalam rancangan; implementasi pada lingkup tujuan belum tersedia atau belum ditemukan dalam pemeriksaan yang disebut. |
| Perlu definisi | undefined | `#f0e5f7` / `#88639c` | Cabang dicatat untuk dibahas; kebutuhan atau batasnya belum diputuskan. |

Gunakan `color:#17202a` agar teks konsisten. Legenda garis pada setiap kelompok diagram: `-->` = hubungan/alur yang ditetapkan dalam lingkup peta; `-.->` = usulan, adaptasi, atau hubungan yang belum diverifikasi. Garis utuh sendiri tidak membuktikan implementasi; baca status simpul dan dasar buktinya. Jika memakai makna tambahan, tulis secara eksplisit dan konsisten.

Setelah diagram, tulis **dasar status**: tanggal pemeriksaan, lingkup produk/program, lingkungan, commit atau versi, sumber kode dan tautan bukti pada `03-investigation.md` atau `06-validation.md`. Bedakan existing dari pekerjaan baru. Contoh: “Masuk produk induk — Done berdasarkan kode pada commit X; konektor program baru — In progress, hanya diuji dengan identitas simulasi; login produksi dari awal sampai akhir belum diverifikasi.” Jangan menaikkan status hanya karena dokumen siap, build lulus atau PR di-merge. Lima status peta tidak mengganti status dokumen, pekerjaan, atau rilis utama di Brief.

## Template Mermaid

Gunakan blok pada [template Brief](<Template Perubahan Besar/01 - Brief Perubahan.md>), lalu sesuaikan simpul, peran dan buktinya. Status dalam template hanya ilustrasi, bukan hasil proyek. Hapus status contoh yang tidak didukung bukti. Untuk hierarki multiprogram, tambahkan blok berikut di antara peta frontend dan backend:

```mermaid
flowchart TD
    ROOT["Produk induk"] --> OLD["Program existing · Done"]
    ROOT --> NEW["Program baru · To do"]
    NEW --> PART["Bagian program · To do"]
    ROOT -.-> FUTURE["Program berikutnya · Perlu definisi"]
    classDef done fill:#d9f1e3,stroke:#398057,color:#17202a
    classDef progress fill:#dbe8ff,stroke:#4976a8,color:#17202a
    classDef adapt fill:#fff0cf,stroke:#a1782e,color:#17202a
    classDef todo fill:#ebedf2,stroke:#717989,color:#17202a
    classDef undefined fill:#f0e5f7,stroke:#88639c,color:#17202a
    class OLD done
    class NEW,PART todo
    class FUTURE undefined
```

Legenda garis: utuh = hubungan yang ditetapkan; putus-putus = usulan/adaptasi/belum diverifikasi. Simpul induk tanpa status hanya pengelompokan, bukan klaim implementasi. Sebutkan dasar status aktual sesudah blok.

## Generator situs yang dipelihara

Generator berada pada `scripts/change-site` relatif terhadap direktori skill `development-workflow`. Salin **seluruh folder** tersebut ke direktori tooling build lokal di luar sumber Markdown; jangan memasang dependensi ke cache plugin atau menyalin `node_modules`. Gunakan Node.js **22.12 atau lebih baru** dan lockfile yang disertakan.

Paket baru memakai tujuh sumber terpisah: `01-brief.md`, `02-requirements.md`, `03-investigation.md`, `04-design.md`, `05-plan.md`, `06-validation.md`, `07-summary.md`. Jangan menggabungkannya ke satu Markdown. Output HTML boleh memiliki indeks tambahan. Pertahankan Markdown sumber; jangan mengedit HTML hasil build untuk mengubah isi.

Contoh PowerShell dari direktori tooling yang sudah disalin (sesuaikan path lokal):

```powershell
npm ci
node build.mjs --source "C:\Proyek\docs\changes\nama-fitur" --out "C:\Proyek\preview\nama-fitur" --reference "C:\Proyek\docs\foundation\product.md"
python -m http.server 8787 --bind 127.0.0.1 --directory "C:\Proyek\preview\nama-fitur"
```

`--source` menunjuk direktori paket Markdown. `--out` harus direktori baru atau kosong, di luar direktori sumber Markdown. `--reference` opsional dan dapat diulang untuk file Markdown fondasi yang disetujui; file tersebut dibangun sebagai halaman tambahan dan tautan ke sumber yang disertakan ditulis ulang. Periksa tautan ke dokumen di luar paket; sertakan referensi yang dibutuhkan atau gunakan URL referensi yang memang dapat diakses reviewer. Jangan menganggap path file di komputer pembuat dapat dibuka di hosting statik.

Build menghasilkan HTML dan aset lokal. Browser merender blok Mermaid menjadi SVG saat halaman dibuka. Pembaca tidak memerlukan API pembaca Markdown, database, login, atau layanan render diagram. Situs menyediakan navigasi, pencarian dokumen, anchor antarbagian, zoom, geser kanan/kiri, sesuaikan ukuran dan layar penuh. Perubahan Markdown memerlukan build ulang. Sajikan output di `http://127.0.0.1:8787` untuk review lokal. Hosting statik hanya dilakukan jika publikasi diminta atau sudah diotorisasi; keberhasilan build tidak memberi izin publikasi.

## Batch pemeriksaan situs

Rencanakan pemeriksaan pada dokumen 06, lalu jalankan setelah seluruh step task selesai sesuai [Rules 04](<../Rules/04 - Batch Testing dan Perbaikan.md>). Uji satu paket fitur nyata atau fixture berlabel ilustrasi dengan seluruh tujuh dokumen, frontend, backend dan label panjang. Dalam satu batch:

- Bangun situs dari Markdown dan jalankan lewat server file statik biasa; catat versi generator, Node, sumber/revisi dan output.
- Buka seluruh tujuh dokumen dan setiap referensi yang disertakan. Periksa navigasi, pencarian, tautan antarhalaman dan anchor bagian; jangan hanya memeriksa halaman awal.
- Pastikan frontend dan backend menjadi SVG yang terbaca, bukan kode Mermaid mentah. Jika ada hierarki, periksa juga diagram tersebut.
- Periksa zoom masuk/keluar, geser kanan/kiri, sesuaikan ukuran dan layar penuh; semua label termasuk label panjang harus utuh, dapat dijangkau dan terbaca.
- Pastikan halaman dan aset bekerja tanpa endpoint pembaca Markdown, database atau login. Catat gagal/belum diuji secara terpisah dari lulus.

Catat hasil aktual dan bukti pada `06-validation.md`; `07-summary.md` menautkan lokasi sumber, hasil build, perintah preview dan keterbatasan. Kumpulkan semua kegagalan, perbaiki seluruh yang dapat ditangani, lalu jalankan ulang batch. Bukti situs dokumentasi tidak membuktikan integrasi aplikasi atau rilis produk.
