---
tags: [rules, web-development]
jenis: aturan-kerja
dibuat: 2026-09-17
---
> **2.3** Gunakan [Studio](../Studio.md) dan [konteks](../Context.md). Nomor dokumen lama hanya rujukan substansi. Perubahan 01–03 masuk Proposal, 04–05 Plan dan 06–07 Review.


# Rules development dan perubahan

Aturan ini merupakan kesepakatan kerja sesi. Berlaku sesuai jenis, dampak, dan otorisasi pekerjaan; bukan standar universal industri. Catatan rules mengatur cara bekerja, sedangkan dokumen perubahan mencatat keputusan dan bukti untuk satu pekerjaan.

## Daftar aturan

- [01 — Development dan Integrasi](<01 - Development dan Integrasi.md>)
- [02 — Perencanaan Task dan Step](<02 - Perencanaan Task dan Step.md>)
- [03 — Subagent dan Pembagian Kerja](<03 - Subagent dan Pembagian Kerja.md>)
- [04 — Batch Testing dan Perbaikan](<04 - Batch Testing dan Perbaikan.md>)
- [05 — Desain Visual dan Audit UI](<05 - Desain Visual dan Audit UI.md>)
- [06 — Klarifikasi dan Pengambilan Keputusan](<06 - Klarifikasi dan Pengambilan Keputusan.md>)

- [07 - Rancangan dan Review Inisiasi](<07 - Rancangan dan Review Inisiasi.md>): berlaku pada enam domain inisiasi untuk proyek apa pun yang memakai Genora.

## Sumber aturan

Aturan lengkap berada pada Rules 01–07 sesuai topiknya. Indeks, canvas, dan AGENTS hanya memberi penunjuk atau pengingat singkat. Template menyimpan isian pekerjaan; contoh tidak menjadi sumber aturan baru.

Jumlah dokumen, klasifikasi, dan status mengikuti [panduan perubahan](<../Dokumentasi Perubahan/00 - Panduan Dokumentasi Perubahan.md>). Protokol baca mengikuti [panduan konteks](<../Rancangan Room/02 - Cara Membaca dan Memperbarui Konteks.md>). Versi acuan mengikuti [panduan versioning](<../Rancangan Room/06 - Versioning Dokumentasi Perubahan.md>).

## Pemilihan workflow

| Kondisi | Aturan yang dimuat |
|---|---|
| Ketidakjelasan atau keputusan material | Rules 06; untuk keputusan rutin cukup aturan inti di SKILL.md |
| Implementasi fitur atau bug | Development dan integrasi; perencanaan; validasi sesuai dampak |
| Perubahan cukup besar | Seluruh aturan engineering yang relevan; Proposal, Plan dan Review; delegasi sesuai pembagian kerja |
| Perubahan kecil | Satu atau dua dokumen; pengerjaan langsung; pemeriksaan proporsional |
| Desain baru setelah peta layar dan layer | Desain visual: tiga alternatif Product Design |
| Audit/redesign UI | Ikuti Rules 05: audit saja menghasilkan temuan; tiga alternatif hanya jika eksplorasi/redesign termasuk scope |
| Perubahan backend tanpa kebutuhan visual | Tidak perlu workflow tiga prototype |

## Rules menurut tahap

| Tahap | Rules yang dipakai |
|---|---|
| Semua tahap, jika ada ketidakjelasan/keputusan material | [06 — Klarifikasi](<06 - Klarifikasi dan Pengambilan Keputusan.md>) |
| Memahami kontrak, implementasi, dan integrasi akhir | [01 — Integrasi](<01 - Development dan Integrasi.md>) |
| Menyiapkan task dan step | [02 — Perencanaan](<02 - Perencanaan Task dan Step.md>) |
| Membagi pekerjaan, coding, pengujian, dan koordinasi bila memakai agen | [03 — Subagent](<03 - Subagent dan Pembagian Kerja.md>) |
| Diagnosis awal, batas implementasi, batch pengujian dan perbaikan | [04 — Batch testing](<04 - Batch Testing dan Perbaikan.md>) |
| Audit atau eksplorasi desain sesuai scope | [05 — Desain](<05 - Desain Visual dan Audit UI.md>) |

Tahap rilis mengikuti otorisasi proyek dan [rencana rilis](<../Dokumentasi Awal/14 - Risiko Operasional dan Rencana Rilis.md>). Peta visual ada di Cycle Development.

## Cara mengaktifkan pada proyek

Gunakan skill development-workflow Genora. Referensi dalam skill adalah sumber aturan runtime; tidak perlu membuka Obsidian. Dokumen proyek tetap disimpan pada proyek.

## Otorisasi dan pemeliharaan

- Rules tidak memberikan izin otomatis untuk deployment, perubahan produksi, penghapusan data, atau pesan eksternal.
- Pertahankan data lama, perubahan pihak lain, dan safeguard proyek.
- Catat aturan yang dipakai pada rencana perubahan; tautkan sumber, jangan salin seluruh aturan ke setiap dokumen.
- Perbarui catatan aturan yang menjadi sumber utama jika kesepakatan berubah.
- Tidak ada kewajiban Sol Advisor dari catatan historis.

## Hubungan dengan dokumentasi

- [00 - Indeks Dokumentasi Development Web](<../00 - Indeks Dokumentasi Development Web.md>)
- [00 - Panduan Dokumentasi Perubahan](<../Dokumentasi Perubahan/00 - Panduan Dokumentasi Perubahan.md>)
- [00 - Daftar Perubahan](<../Dokumentasi Perubahan/Catatan Perubahan/00 - Daftar Perubahan.md>)

Lengkapi Proposal dan Plan sebelum pengerjaan terkait. Catat bukti aktual di Review.
