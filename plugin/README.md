# Genora Framework

Pasang `genora@genora-local` dari marketplace lokal. Lihat [panduan instalasi dan penggunaan luring](skills/development-workflow/references/Installation.md). Lanjutkan ke [tugas pertama di Studio](skills/development-workflow/references/FirstSteps.md).

| Skill | Kegunaan |
|---|---|
| `genora:development-workflow` | Merencanakan, mengembangkan, menguji, dan meninjau proyek melalui Genora Studio. |
| [`genora:studio-content`](skills/studio-content/SKILL.md) | Mengisi, mengimpor, memperbarui dan mengaudit konten Studio dari sumber proyek. |
| `genora:academic-writing-workflow` | Menyusun kerangka, menulis, mengaudit keterbacaan, dan merevisi dengan panduan internal. |
| `genora:academic-linguistic` | Menjalankan audit kebahasaan, perbaikan per batch, dan validasi akhir sesuai permintaan. |
| `genora:academic-formatting` | Menata atau memeriksa unsur dokumen yang relevan sesuai templat dan instruksi pengguna. |

Utamakan skill plugin jika tersedia juga salinan mandiri. Ikuti pilihan model dan penalaran pengguna. Referensi disertakan dalam paket sehingga dapat dibaca tanpa Obsidian atau koneksi internet. Layanan daring serta penyiapan pertama dependensi [Genora Studio](skills/development-workflow/references/Studio.md) dapat memerlukan jaringan. Alat bantu eksternal bersifat opsional.

Gunakan [aturan versi](skills/development-workflow/references/Versioning.md) untuk menilai dampak terhadap kontrak publik. Nomor rilis, revisi konten dan versi skema dikelola terpisah.

Perbarui sumber di folder plugin. `source-snapshot.json` menyimpan jejak sumber dan hash berkas untuk pemeliharaan rilis. Perubahan di Obsidian tidak otomatis mengubah paket.

## Standar proyek

Gunakan [12 pedoman bersama](standards/README.md) melalui `Review → Guidelines` (Project guidelines) atau perintah `node open.mjs standard list` dari direktori generator. Proyek lama dapat dibuka tanpa migrasi.

Lihat [arsitektur kode](standards/07-engineering/architecture.md), [profil direktori](skills/studio-content/references/Model.md#profil-kode) serta [bukti tes regresi](standards/10-evidence/standard.md) untuk proyek baru dan pemeliharaan.

## Rilis dan lisensi

Lihat [catatan rilis dan dukungan platform](RELEASE.md). Kode dan dokumentasi asli Genora menggunakan [lisensi MIT](LICENSE) © 2026 Glenn Ayden. [Komponen pihak ketiga](THIRD-PARTY.md) mengikuti ketentuan penerbit masing-masing.
