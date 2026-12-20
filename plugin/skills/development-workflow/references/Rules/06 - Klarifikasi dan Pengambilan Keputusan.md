---
tags: [rules, komunikasi, pengambilan-keputusan]
jenis: aturan-kerja
dibuat: 2026-09-17
---

# Klarifikasi dan pengambilan keputusan

Gunakan [pemeriksaan kebutuhan](../Goal-Driven.md#feature-completeness-review) untuk inisiasi dan perubahan fitur.

## Aturan utama

Pada setiap tugas, perubahan fitur, atau permintaan lain, periksa terlebih dahulu apakah tujuan, cakupan, hasil yang diharapkan, dan batasan sudah cukup jelas. Jika ada ketidakjelasan yang dapat mengubah hasil atau menimbulkan risiko berarti, wajib meminta klarifikasi sebelum mengerjakan bagian yang bergantung pada jawaban tersebut.

Jika diperlukan keputusan pengguna, jelaskan keputusan yang perlu diambil, alasan keputusan itu penting, pilihan yang masuk akal, kelebihan dan kekurangan setiap pilihan, serta rekomendasi beserta alasannya. Ajukan pertanyaan hanya ketika jawabannya memang diperlukan. Untuk pekerjaan yang sudah jelas dan diotorisasi atau keputusan teknis kecil yang mudah dibalik, lanjutkan dengan pertimbangan profesional tanpa meminta konfirmasi berulang.

## Keputusan rutin dan keputusan material

AI mengambil keputusan rutin, minor, reversibel dan detail implementasi/tampilan sesuai konteks serta otorisasi pengguna. Catat asumsi yang relevan pada sumber pekerjaan; jangan mengubah detail kecil menjadi pertanyaan persetujuan. Hanya ajukan keputusan material yang belum diputuskan kepada pemilik/pengambil keputusan proyek (Project Master bila istilah itu digunakan). Dampak pada tujuan, scope, akses, biaya, risiko atau perilaku/pengalaman utama menjadi dasar materialitas, bukan banyaknya opsi teknis.

Ikuti preferensi jumlah pertanyaan pengguna. Jika diminta satu per satu, ajukan satu keputusan lalu tunggu jawabannya; pengelompokan hanya bila sesuai preferensi. Keputusan yang sudah ada tidak ditanyakan ulang kecuali bukti/kondisi berubah secara material, dengan alasan yang dijelaskan.

## Bila aturan tampak bertentangan

Periksa [asal dan kewenangan](../Context.md#batas-kepercayaan), lingkup pekerjaan, versi yang berlaku serta tindakan yang diminta. Bandingkan akibatnya pada objek yang sama. Urutan tanggal saja tidak cukup untuk membatalkan keputusan yang masih berlaku.

| Situasi | Tindakan |
|---|---|
| Pengingat dan pedoman meminta hasil yang sama | Gunakan pedoman pemilik. Cukup satu pemeriksaan dan satu bukti. Gunakan izin yang masih berlaku untuk tindakan, objek dan cakupan yang sama tanpa meminta ulang. |
| Contoh lama berbeda dari standar aktif | Pertahankan format sumber lama saat membacanya. Untuk pekerjaan baru, gunakan aturan aktif yang berlaku pada proyek itu. |
| Satu keputusan secara eksplisit menggantikan yang lama | Tautkan keduanya. Catat bagian yang berubah dan pertahankan keputusan lain yang masih berlaku. |
| Dua ketentuan yang sama-sama berlaku menghasilkan tindakan yang tidak dapat dijalankan bersama | Jelaskan sumber dan akibat bagi pengguna. Jika material, minta keputusan hanya untuk bagian yang bergantung padanya. Lanjutkan pekerjaan yang tetap jelas. |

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

1. Jelaskan keputusan yang diperlukan dan hubungannya dengan tujuan pengguna.
2. Bila tersedia, tawarkan dua atau tiga pilihan yang benar-benar layak. Bandingkan dengan kriteria yang sama, termasuk manfaat, risiko bagi pihak terdampak dan pekerjaan ulang bila keputusan berubah.
3. Rekomendasikan pilihan berdasarkan kebutuhan pengguna. Sebutkan asumsi penting dan tunggu keputusan bila diperlukan.
4. Ajukan satu pertanyaan yang spesifik sesuai preferensi pengguna.

### Format yang dapat digunakan

**Keputusan** — [apa yang perlu dipilih dan dampaknya]

| Opsi | Kelebihan | Kekurangan dan konsekuensi |
|---|---|---|
| A — [pilihan] | [kelebihan] | [kekurangan] |
| B — [pilihan] | [kelebihan] | [kekurangan] |

**Rekomendasi** — [opsi, alasan dan asumsi]

**Pertanyaan** — [pilihan yang diminta dari pengguna]

Untuk klarifikasi faktual, cukup pertanyaan langsung seperti proyek atau halaman mana yang dimaksud; tabel opsi tidak wajib.

## Selama menunggu jawaban

- Lanjutkan pekerjaan independen yang sudah jelas dan diotorisasi.
- Tunda hanya bagian yang bergantung pada keputusan atau akses tersebut.
- Jangan menganggap diam, waktu tunggu, atau opsi yang terpilih otomatis pada UI sebagai persetujuan.
- Jika jawaban wajib belum tersedia, jelaskan bagian yang tertunda dan apa yang diperlukan untuk melanjutkannya.
- Jika pertanyaan hanya opsional, berikan kesempatan yang wajar untuk menjawab; lanjutkan dengan asumsi yang dinyatakan hanya jika aman, mudah dibalik, dan masih dalam otorisasi.

## Pencatatan keputusan

Catat pertanyaan, pilihan yang disepakati, alasan, dan dampaknya pada dokumen perubahan yang relevan. Jangan membuat dokumen tambahan hanya untuk keputusan kecil.

- Kebutuhan dan scope: Proposal.
- Risiko dan rancangan: Proposal dan Plan sesuai konteks. Gunakan ADR hanya untuk keputusan arsitektur penting.
- Urutan kerja dan rilis: Plan.
- Perubahan kecil: sumber terkait, dengan satu catatan ringkas bila perlu. Pertahankan struktur lama sesuai [padanannya](../Studio.md#routing-konteks-dan-template).

Aturan ini berlaku lintas jenis tugas dan melengkapi rules lainnya. Penyimpanannya di Obsidian tidak mengaktifkannya otomatis pada proyek atau sesi lain.

[Kembali ke indeks rules](<00 - Indeks dan Cara Menggunakan Rules.md>).
