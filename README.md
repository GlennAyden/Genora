<img src="plugin/assets/logo.png" width="76" alt="Genora">

# Genora Framework

Genora adalah plugin Codex untuk pengembangan perangkat lunak dan penulisan akademik. Empat skill menyediakan panduan, templat, dan pemeriksaan yang dapat dipakai sesuai tahap pekerjaan. Genora Studio menampilkan dokumen Markdown, peta layar, serta hasil review proyek di browser lokal.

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
| [Academic Writing Workflow](plugin/skills/academic-writing-workflow/SKILL.md) | Gunakan `genora:academic-writing-workflow` untuk meninjau susunan argumen di bab ini tanpa mengubah draf. |
| [Academic Linguistic](plugin/skills/academic-linguistic/SKILL.md) | Gunakan `genora:academic-linguistic` untuk mengaudit dan memperbaiki bahasa draf, lalu validasi kembali hasilnya. |
| [Academic Formatting](plugin/skills/academic-formatting/SKILL.md) | Gunakan `genora:academic-formatting` untuk merapikan hierarki judul dan penomoran tabel sesuai templat kampus. |

## Coba Genora Studio

Gunakan Node.js 22.12 atau lebih baru dan npm. Dari direktori utama repo, jalankan demo dengan data simulasi.

```sh
node plugin/skills/development-workflow/scripts/change-site/open.mjs ./plugin/skills/development-workflow/scripts/change-site/demo --port 0
```

Buka alamat `127.0.0.1` yang tercetak di terminal. Hentikan server dengan Ctrl+C. Saat pertama kali dibuka, Studio memasang dependensi di `~/.genora/` dan dapat memerlukan koneksi ke registry npm. Demo ini tidak mengubah dokumen proyek Anda.

Lihat [panduan Studio](plugin/skills/development-workflow/references/Studio.md) untuk membuka proyek sendiri dan [panduan plugin](plugin/README.md) untuk memahami cakupan setiap skill.

## Versi

Setiap rilis publik memiliki tag Git berbentuk `vMAJOR.MINOR.PATCH`. [Manifest plugin](plugin/.codex-plugin/plugin.json) mencantumkan versi paket. [Snapshot](plugin/source-snapshot.json) memuat hash berkas untuk pemeriksaan integritas.
