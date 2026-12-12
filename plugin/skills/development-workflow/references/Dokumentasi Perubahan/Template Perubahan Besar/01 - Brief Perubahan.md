---
tags: [web-development, dokumentasi-perubahan, template]
jenis: template
status_dokumen: draft
change_id: null
document: brief
revision: 1
updated: null
target_release: null
released_in: []
---
> **Referensi format 1.x.** Untuk 2.3 gunakan [enam domain dan tiga dokumen perubahan](../../Studio.md) serta [protokol aktif](../../Context.md). Jumlah dokumen dan lokasi bukti lama hanya berlaku untuk proyek 1.x.


# Brief perubahan: [Nama fitur atau perubahan]

## Peta layar dan status pengembangan

Letakkan bagian ini di awal Brief perubahan substansial. Gunakan nama fitur pada judul sebagai acuan Plan dan diagram. Blok di bawah hanya ilustrasi: ganti nama layar, peran, status dan dasar bukti sebelum dipakai. Baca dari atas ke bawah; gunakan simpul ringkas. Ikuti [panduan peta dan situs](<../01 - Peta dan Situs Perubahan.md>) untuk palet, arti status dan generator. Pada salinan kerja, sesuaikan tautan ke lokasi panduan yang dapat diakses reviewer.

Legenda garis: `-->` = hubungan/alur yang ditetapkan dalam lingkup peta; `-.->` = usulan, adaptasi, atau hubungan belum diverifikasi. Garis utuh bukan bukti implementasi. Label status wajib terbaca tanpa warna: **Done**, **In progress**, **Adaptasi**, **To do**, **Perlu definisi**.

### Frontend · layar dan navigasi

```mermaid
flowchart TD
    ENTRY["Produk existing · Done"] -.-> ACCESS["Akses fitur · In progress"]
    ACCESS --> USER["Beranda peserta · To do"]
    USER -.-> ACTION["Jalankan sesi · Adaptasi"]
    ACTION --> RESULT["Hasil peserta · To do"]
    RESULT --> USER
    ACCESS --> ADMIN["Halaman admin · To do"]
    ADMIN --> PUBLISH["Tinjau dan terbitkan · To do"]
    PUBLISH --> USER
    ADMIN -.-> OTHER["Peran tambahan · Perlu definisi"]
    classDef done fill:#d9f1e3,stroke:#398057,color:#17202a
    classDef progress fill:#dbe8ff,stroke:#4976a8,color:#17202a
    classDef adapt fill:#fff0cf,stroke:#a1782e,color:#17202a
    classDef todo fill:#ebedf2,stroke:#717989,color:#17202a
    classDef undefined fill:#f0e5f7,stroke:#88639c,color:#17202a
    class ENTRY done
    class ACCESS progress
    class ACTION adapt
    class USER,RESULT,ADMIN,PUBLISH todo
    class OTHER undefined
```

[Jika ada beberapa program/turunan, tambahkan peta hierarki terpisah di sini memakai contoh pada panduan. Jika tidak ada, hapus petunjuk ini.]

### Backend · dari tindakan layar sampai hasil

```mermaid
flowchart TD
    INPUT["Masukan dari layar"] --> IDENTITY["Identitas existing · Done"]
    IDENTITY -.-> PERMIT["Izin fitur · In progress"]
    PERMIT --> CHECK["Validasi masukan · To do"]
    CHECK --> VALID{"Masukan sah?"}
    VALID -->|Tidak| REJECT["Pesan penolakan · To do"]
    VALID -->|Ya| SAVE["Proses dan simpan · Adaptasi"]
    SAVE --> OUTPUT["Hasil ke layar · To do"]
    classDef done fill:#d9f1e3,stroke:#398057,color:#17202a
    classDef progress fill:#dbe8ff,stroke:#4976a8,color:#17202a
    classDef adapt fill:#fff0cf,stroke:#a1782e,color:#17202a
    classDef todo fill:#ebedf2,stroke:#717989,color:#17202a
    classDef undefined fill:#f0e5f7,stroke:#88639c,color:#17202a
    class IDENTITY done
    class PERMIT progress
    class SAVE adapt
    class CHECK,REJECT,OUTPUT todo
```

Simpul tanpa status hanya masukan atau keputusan alur. Sesuaikan proses agar mendukung tindakan peserta/admin pada peta frontend; pecah alur bila perlu.

**Dasar status:** [tanggal, produk/program/lingkungan, commit/versi, sumber kode dan tautan investigasi/validasi]. [Sebutkan fitur existing, pekerjaan baru, asal padanan Adaptasi, serta integrasi yang belum diverifikasi. Done berdasarkan kode tidak otomatis berarti sudah diuji di produksi.]

**Arti status:** Done = tersedia dengan bukti pada lingkup yang disebut; In progress = ada pekerjaan sebagian dan sisa yang jelas; Adaptasi = padanan existing memerlukan penyesuaian; To do = kebutuhan ditetapkan, implementasi tujuan belum tersedia/ditemukan; Perlu definisi = lingkup masih menunggu keputusan. Status peta tidak mengganti status pekerjaan atau rilis di bawah.

## Identitas

- ID perubahan: lihat change_id pada properties.
- Proyek: [isi]
- Pemilik perubahan: [isi]
- Klasifikasi dan alasan: [isi]
- Status pekerjaan: direncanakan / dikerjakan / terhambat / tervalidasi / dibatalkan
- Status rilis: belum direncanakan / menunggu otorisasi / dijadwalkan / dirilis / dipulihkan / tidak diperlukan
- Bukti status: [tautkan dokumen 06/07; jangan klaim hasil tanpa bukti]

## Isi

### Jenis: bug / fitur / peningkatan

[isi]

### Masalah atau kebutuhan

[isi]

### Pengguna dan proses terdampak

[isi]

### Bukti kebutuhan

[Untuk fitur: bukti kebutuhan. Untuk bug: rujuk bagian laporan awal di bawah.]

### Tujuan dan ukuran keberhasilan

[isi]

### Cakupan

[isi]

### Di luar cakupan

[isi]

### Prioritas dan alasannya

[isi]

### Laporan awal dan reproduksi bug

[Jika bug: lingkungan/versi, langkah reproduksi, hasil aktual, hasil yang diharapkan, dan tautan bukti. Jika fitur: tidak relevan. Investigasi lanjutan berada di dokumen 03.]

### Pertanyaan terbuka

[isi]

## Petunjuk

Untuk bug, sertakan versi/lingkungan, langkah reproduksi, hasil aktual dan hasil seharusnya. Penyebab belum harus diketahui pada saat laporan pertama dibuat.

## Navigasi

[Panduan dokumentasi perubahan](<../00 - Panduan Dokumentasi Perubahan.md>)
