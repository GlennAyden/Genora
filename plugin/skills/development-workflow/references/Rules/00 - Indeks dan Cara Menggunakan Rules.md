---
tags: [rules, web-development]
jenis: aturan-kerja
dibuat: 2026-09-17
---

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

Jika ada perbedaan, ikuti [penilaian konflik](<06 - Klarifikasi dan Pengambilan Keputusan.md#bila-aturan-tampak-bertentangan>).

Aturan lengkap berada pada Rules 01–07 sesuai topiknya. Indeks, canvas, dan AGENTS hanya memberi penunjuk atau pengingat singkat. Template menyimpan isian pekerjaan; contoh tidak menjadi sumber aturan baru.

Tentukan jumlah dan isi dokumen menurut [alur aktif dan padanan lama](../Studio.md#routing-konteks-dan-template). Ikuti [protokol baca](../Context.md). Keputusan mempertahankan versi atau memilih PATCH, MINOR dan MAJOR mengikuti [aturan versi aplikasi](../Versioning.md). Revisi dokumen lama mengikuti [panduan versioning](<../Rancangan Room/06 - Versioning Dokumentasi Perubahan.md>).

## Pemilihan workflow

| Kondisi | Aturan yang dimuat |
|---|---|
| Ketidakjelasan atau keputusan material | Rules 06; untuk keputusan rutin cukup aturan inti di SKILL.md |
| Implementasi fitur atau bug | Development dan integrasi; perencanaan; validasi sesuai dampak |
| Perubahan cukup besar | Seluruh aturan engineering yang relevan; Proposal, Plan dan Review; delegasi sesuai pembagian kerja |
| Perubahan kecil | Nol atau satu catatan, pengerjaan langsung dan pemeriksaan proporsional |
| Desain baru setelah peta layar dan layer | [Alur desain baru](<05 - Desain Visual dan Audit UI.md>) |
| Audit/redesign UI | Ikuti Rules 05: audit saja menghasilkan temuan; tiga alternatif hanya jika eksplorasi/redesign termasuk scope |
| Perubahan backend tanpa kebutuhan visual | Langsung ke aturan integrasi yang relevan |
| Penomoran dan penutupan iterasi | [Versi aplikasi](../Versioning.md) |
| Isi dan pemeliharaan data Studio | [Studio Content](../../../studio-content/SKILL.md) |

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

### Rujukan proyek 1.x

- [00 - Indeks Dokumentasi Development Web](<../00 - Indeks Dokumentasi Development Web.md>)
- [00 - Panduan Dokumentasi Perubahan](<../Dokumentasi Perubahan/00 - Panduan Dokumentasi Perubahan.md>)
- [00 - Daftar Perubahan](<../Dokumentasi Perubahan/Catatan Perubahan/00 - Daftar Perubahan.md>)

Lengkapi Proposal dan Plan sebelum pengerjaan terkait. Catat bukti aktual di Review.
