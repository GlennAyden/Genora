<img src="plugin/assets/logo.png" width="76" alt="Genora">

# Genora Framework

Genora adalah plugin Codex untuk pengembangan perangkat lunak dan penulisan akademik. Lima skill menyediakan panduan, templat, dan pemeriksaan yang dapat dipakai sesuai tahap pekerjaan. Genora Studio menampilkan dokumen Markdown, peta layar, serta hasil review proyek di browser lokal.

## Instalasi

Jalankan perintah berikut dengan Git dan Codex CLI yang mendukung `codex plugin`.

```sh
git clone https://github.com/GlennAyden/Genora.git
cd Genora
codex plugin marketplace add .
codex plugin add genora@genora-local
codex plugin list --marketplace genora-local
```

Pertahankan folder hasil klon karena Codex menggunakannya sebagai sumber marketplace lokal. Buka sesi baru jika daftar skill belum diperbarui. Panduan disertakan dalam plugin dan dapat dibaca tanpa Obsidian.

## Pilih skill sesuai tugas

| Skill | Contoh permintaan |
| --- | --- |
| [Development Workflow](plugin/skills/development-workflow/SKILL.md) | Gunakan `genora:development-workflow` untuk memetakan alur reset kata sandi, menyusun rencana, dan menentukan kriteria penerimaan. |
| [Studio Content](plugin/skills/studio-content/SKILL.md) | Gunakan `genora:studio-content` untuk menelusuri satu fitur dari kebutuhan hingga bukti uji atau memperbarui data Studio. |
| [Academic Writing Workflow](plugin/skills/academic-writing-workflow/SKILL.md) | Gunakan `genora:academic-writing-workflow` untuk meninjau susunan argumen di bab ini tanpa mengubah draf. |
| [Academic Linguistic](plugin/skills/academic-linguistic/SKILL.md) | Gunakan `genora:academic-linguistic` untuk mengaudit dan memperbaiki bahasa draf, lalu validasi kembali hasilnya. |
| [Academic Formatting](plugin/skills/academic-formatting/SKILL.md) | Gunakan `genora:academic-formatting` untuk merapikan hierarki judul dan penomoran tabel sesuai templat kampus. |

## Mulai di Genora Studio

Dari folder utama repo, jalankan `cd plugin/skills/development-workflow/scripts/change-site`. Siapkan Node.js 22.12 atau lebih baru. [Panduan instalasi](plugin/skills/development-workflow/references/Installation.md) menjelaskan npm, kit luring dan pemeriksaan awal.

| Tujuan | Langkah pertama |
|---|---|
| Membuat contoh di luar repo dan cache Genora, dengan folder induk yang sudah ada | `node open.mjs example "<jalur-absolut-di-luar-genora>/pinjaman"` |
| Mencoba demo lama tanpa mengubah sumber | `node open.mjs ./demo --read-only --port 0` |
| Memulai proyek baru di folder yang sudah ada | `node open.mjs init "<proyek>/.room" "Nama proyek"` |
| Memeriksa proyek lama tanpa migrasi | `node open.mjs content audit "<sumber>" --compact` |

Ganti placeholder dengan jalur absolut. Buka alamat lokal yang dicetak pratinjau. Hentikan server dengan Ctrl+C. Gunakan `node open.mjs --help` untuk bantuan. Lanjutkan dengan [panduan tugas pertama](plugin/skills/development-workflow/references/FirstSteps.md).

## Versi

Ikuti [aturan versi](plugin/skills/development-workflow/references/Versioning.md). Pertahankan satu versi di sepanjang iterasi. Setelah pemilik menutupnya, pilih PATCH, MINOR atau MAJOR sesuai dampak pembaruan berikutnya.

Setiap rilis publik memiliki tag Git berbentuk `vMAJOR.MINOR.PATCH`. [Manifest plugin](plugin/.codex-plugin/plugin.json) mencantumkan versi paket. [Snapshot](plugin/source-snapshot.json) memuat hash berkas untuk pemeriksaan integritas.

## Standar proyek

Gunakan [12 pedoman bersama](plugin/standards/README.md) melalui `Review → Guidelines` (Project guidelines) atau perintah `node open.mjs standard list` dari direktori generator. Proyek lama dapat dibuka tanpa migrasi.

## Rilis dan lisensi

Lihat [catatan rilis dan dukungan platform](plugin/RELEASE.md). Kode dan dokumentasi asli Genora menggunakan [lisensi MIT](plugin/LICENSE) © 2026 Glenn Ayden. [Komponen pihak ketiga](plugin/THIRD-PARTY.md) mengikuti ketentuan penerbit masing-masing.
