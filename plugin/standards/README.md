# Pedoman bersama Genora

Gunakan satu topik yang dibutuhkan oleh tugas. Dari [generator](../skills/development-workflow/scripts/change-site/) jalankan `node open.mjs standard list` dan `node open.mjs standard 09`. Perintah per topik menampilkan pedoman dan nilai kontrak dari [schema.json](../skills/development-workflow/scripts/change-site/schema.json). Panel **Pedoman proyek** pada Review menggunakan sumber yang sama. Tidak perlu menyalin pustaka ke proyek.

| Tahap | Acuan | Hasil yang diperiksa |
|---|---|---|
| 1 | [01 Nama](01-naming/standard.md) · [02 Status](02-status/standard.md) · [12 Siklus](12-lifecycle/standard.md) | Identitas, perubahan tahap dan hubungan pekerjaan |
| 2 | [03 Dokumentasi](03-documentation/standard.md) · [09 Kesiapan](09-readiness-completion/standard.md) | Kebutuhan, keputusan dan batas penyelesaian |
| 3 | [04 Kondisi](04-ui-states/standard.md) · [05 Aset](05-responsive-assets/standard.md) · [06 Sistem desain](06-design-system/standard.md) | Elemen antarmuka yang relevan |
| 4 | [07 Engineering](07-engineering/standard.md) dan [12 pedoman arsitektur](07-engineering/architecture.md) · [08 Antarmuka dan data](08-api-database/standard.md) | Kode, skema dan dependensi |
| 5 | [10 Bukti](10-evidence/standard.md) · [11 Temuan](11-severity-priority/standard.md) | Hasil per lingkungan, dampak dan prioritas |

Untuk proyek dengan target eksplisit, lihat [profil multiplatform](../skills/studio-content/references/Platforms.md). Buka hanya detail platform yang dipakai.

## Pemilik informasi

- Berkas standard.md menjelaskan penerapan dan pengecualian. Nilai baku dan tipe terstruktur dikelola satu kali di skema generator. Hindari skema dan daftar aturan paralel.
- [Rules](<../skills/development-workflow/references/Rules/00 - Indeks dan Cara Menggunakan Rules.md>) mengatur jadwal kerja. [Guidelines](../skills/development-workflow/references/Guidelines.md) memberi teknik implementasi. [Review](../skills/development-workflow/references/Review.md) mempertahankan enam dimensi dan ID pemeriksaan. Contoh pengisian terdapat di [Studio Content](../skills/studio-content/references/Examples.md).
- Proyek baru melalui init menerima `architectureVersion: 1` dan `standardsVersion: 1` bersama `schemaVersion: 1` pada INDEX.md. Ini terpisah dari versi produk. Tanpa penanda standar, pembaca lama tetap berlaku. Jangan menambahkan penanda secara otomatis saat mengimpor proyek lama. Pertahankan struktur dan konvensi repositori yang telah disepakati.
- Untuk migrasi yang telah disetujui, uji pada salinan dengan `content audit`, cocokkan pemilik data dan rujukan, lalu periksa perubahan sebelum mengganti sumber. Pelanggaran kontrak mesin seperti referensi salah menghentikan build. Draf yang belum lengkap menghasilkan catatan kesiapan. Tafsir bisnis, kualitas visual, kebenaran bukti dan pengecualian tetap ditinjau manusia.

## Contoh lanjutan

Setelah mengisi contoh perpustakaan, tambahkan pada fitur yang sama kolom problem, scope, dependencies, decision, contract, documentation dan residualRisk sesuai kebutuhan. Gunakan stages dari `standard 12` untuk mencatat perubahan. Untuk kasus integrasi, gunakan `"kind":"integration","environments":["staging","production"]` jika kedua lingkungan wajib. Jangan melakukan pengujian produksi tanpa izin. Tambahkan temuan pada `validation.md` lewat `findings`. Periksa kesiapan dan peringatan dengan `node open.mjs content audit "<proyek>/.room"`.

## Panduan platform

Untuk target eksplisit, gunakan `node open.mjs standard 05 --platform` untuk variasi tampilan atau `node open.mjs standard 07 --platform` untuk kode. Di Review buka Project guidelines, pilih topik 05 atau 07 dan perluas Platform guidance. Isi berasal dari berkas platform pada topik tersebut dan dimuat saat dibuka.
