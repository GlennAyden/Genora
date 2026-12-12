---
tags: [rules, komunikasi, pengambilan-keputusan]
jenis: aturan-kerja
dibuat: 2026-09-17
---
> **2.3** Gunakan [Studio](../Studio.md) dan [konteks](../Context.md). Nomor dokumen lama hanya rujukan substansi. Perubahan 01–03 masuk Proposal, 04–05 Plan dan 06–07 Review.


# Klarifikasi dan pengambilan keputusan

## Aturan utama

Pada setiap tugas, perubahan fitur, atau permintaan lain, periksa terlebih dahulu apakah tujuan, cakupan, hasil yang diharapkan, dan batasan sudah cukup jelas. Jika ada ketidakjelasan yang dapat mengubah hasil atau menimbulkan risiko berarti, wajib meminta klarifikasi sebelum mengerjakan bagian yang bergantung pada jawaban tersebut.

Jika diperlukan keputusan pengguna, jelaskan keputusan yang perlu diambil, alasan keputusan itu penting, pilihan yang masuk akal, kelebihan dan kekurangan setiap pilihan, serta rekomendasi beserta alasannya. Ajukan pertanyaan hanya ketika jawabannya memang diperlukan. Untuk pekerjaan yang sudah jelas dan diotorisasi atau keputusan teknis kecil yang mudah dibalik, lanjutkan dengan pertimbangan profesional tanpa meminta konfirmasi berulang.

## Keputusan rutin dan keputusan material

AI mengambil keputusan rutin, minor, reversibel dan detail implementasi/tampilan sesuai konteks serta otorisasi pengguna. Catat asumsi yang relevan pada sumber pekerjaan; jangan mengubah detail kecil menjadi pertanyaan persetujuan. Hanya ajukan keputusan material yang belum diputuskan kepada pemilik/pengambil keputusan proyek (Project Master bila istilah itu digunakan). Dampak pada tujuan, scope, akses, biaya, risiko atau perilaku/pengalaman utama menjadi dasar materialitas, bukan banyaknya opsi teknis.

Ikuti preferensi jumlah pertanyaan pengguna. Jika diminta satu per satu, ajukan satu keputusan lalu tunggu jawabannya; pengelompokan hanya bila sesuai preferensi. Keputusan yang sudah ada tidak ditanyakan ulang kecuali bukti/kondisi berubah secara material, dengan alasan yang dijelaskan.

## Sebelum bertanya

1. Periksa instruksi pengguna, percakapan, dokumen, dan kondisi proyek yang relevan.
2. Gunakan keputusan atau otorisasi yang sudah diberikan selama masih berlaku pada target dan scope pekerjaan.
3. Tentukan apakah informasi yang hilang dapat ditemukan melalui pemeriksaan mandiri yang diizinkan.
4. Bedakan keputusan material pengguna dari pilihan implementasi rutin yang dapat diambil sendiri.

## Kapan wajib bertanya

- Tujuan, objek pekerjaan, cakupan, atau hasil yang diharapkan memiliki beberapa tafsir yang menghasilkan pekerjaan berbeda secara berarti.
- Ada kebutuhan yang saling bertentangan dan konteks belum menentukan prioritasnya.
- Pilihan mengubah pengalaman pengguna, aturan bisnis, biaya, jadwal, data, keamanan, kompatibilitas, atau batas pekerjaan secara berarti.
- Tindakan membutuhkan akses atau otorisasi yang belum diberikan untuk target dan scope tersebut.
- Keputusan sulit dibalik atau dapat menimbulkan kerugian berarti bila diasumsikan keliru.

Jangan bertanya hanya karena ada detail kecil yang belum disebutkan. Jika konteks cukup untuk memilih secara aman dalam scope yang diotorisasi, lanjutkan dan jelaskan asumsi yang relevan.

## Cara menyampaikan pertanyaan keputusan

- Jelaskan konteks dan alasan keputusan diperlukan secara singkat.
- Berikan dua atau tiga opsi yang nyata dan layak bila tersedia. Jangan menciptakan pilihan semu jika yang dibutuhkan adalah informasi faktual.
- Jelaskan kelebihan, kekurangan, serta dampak penting setiap opsi dengan bahasa sederhana.
- Nyatakan rekomendasi dan alasannya; rekomendasi tidak berarti pengguna sudah menyetujui.
- Ajukan pertanyaan pilihan yang spesifik. Kelompokkan pertanyaan yang berkaitan hanya jika sesuai preferensi pengguna; jika pengguna meminta satu per satu, ikuti.

### Format yang dapat digunakan

**Keputusan:** [apa yang perlu dipilih]

**Mengapa diperlukan:** [dampak pilihan terhadap hasil pekerjaan]

| Opsi | Kelebihan | Kekurangan / konsekuensi |
|---|---|---|
| A — [pilihan] | [kelebihan] | [kekurangan] |
| B — [pilihan] | [kelebihan] | [kekurangan] |

**Rekomendasi:** [opsi dan alasan berdasarkan kebutuhan pengguna]

**Pertanyaan:** [pilihan yang diminta dari pengguna]

Untuk klarifikasi faktual, cukup pertanyaan langsung seperti proyek atau halaman mana yang dimaksud; tabel opsi tidak wajib.

## Selama menunggu jawaban

- Lanjutkan pekerjaan independen yang sudah jelas dan diotorisasi.
- Tunda hanya bagian yang bergantung pada keputusan atau akses tersebut.
- Jangan menganggap diam, waktu tunggu, atau opsi yang terpilih otomatis pada UI sebagai persetujuan.
- Jika jawaban wajib belum tersedia, jelaskan bagian yang tertunda dan apa yang diperlukan untuk melanjutkannya.
- Jika pertanyaan hanya opsional, berikan kesempatan yang wajar untuk menjawab; lanjutkan dengan asumsi yang dinyatakan hanya jika aman, mudah dibalik, dan masih dalam otorisasi.

## Pencatatan keputusan

Catat pertanyaan, pilihan yang disepakati, alasan, dan dampaknya pada dokumen perubahan yang relevan. Jangan membuat dokumen tambahan hanya untuk keputusan kecil.

- Kebutuhan dan scope: dokumen 01 atau 02.
- Risiko dan rancangan: dokumen 03 atau 04; ADR hanya untuk keputusan arsitektur penting.
- Urutan kerja dan rilis: dokumen 05.
- Perubahan kecil: catatan perubahan ringkas.

Aturan ini berlaku lintas jenis tugas dan melengkapi rules lainnya. Penyimpanannya di Obsidian tidak mengaktifkannya otomatis pada proyek atau sesi lain.

[Kembali ke indeks rules](<00 - Indeks dan Cara Menggunakan Rules.md>).
