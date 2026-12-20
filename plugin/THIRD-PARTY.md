# Komponen pihak ketiga

Workspace menyertakan Inter Variable Latin dari Fontsource untuk tampilan luring. Informasi hak cipta dan teks SIL Open Font License disertakan bersama font di [workspace-type.json](skills/development-workflow/scripts/change-site/workspace-type.json).

Lihat [lisensi dan asal kode pemindai](SCANNER-NOTICES.md) untuk bagian yang diadaptasi dari Graphify dan tata bahasa yang digunakan pemindai sesuai versi paket.

Paket sumber menyertakan [manifest](skills/development-workflow/scripts/change-site/package.json) dan [lockfile](skills/development-workflow/scripts/change-site/package-lock.json). Periksa versi, integritas dan skrip instalasi melalui `node open.mjs supply`. Kode dependensi npm dipasang terpisah dari plugin. Lisensi masing-masing komponen tetap berlaku.

- Ekspor statik menyertakan `THIRD-PARTY-NOTICES.txt` untuk komponen yang berkontribusi pada bundel. Pertahankan berkas tersebut saat membagikan situs.
- Kit luring baru memuat `node_modules/THIRD-PARTY-NOTICES.txt` sesuai paket yang dikemas. Periksa `notices.gaps` pada tanda terima. Untuk kit lama yang tidak memiliki ringkasan, tinjau lisensi paket secara manual.
- Hak atas dokumen, gambar dan kode milik pengguna perlu ditinjau tersendiri sebelum publikasi. Periksa pilihan lisensi ganda dan kewajiban distribusi sesuai komponen yang disertakan.

[Petunjuk rilis](RELEASE.md) menjelaskan verifikasi untuk pemelihara.

Canvas HTML mandiri memuat kredit dan lisensi pada bagian **Third-party notices**. Saat kode pencarian disertakan, ekspor Studio menyertakan pemberitahuan pemindai yang hash-nya cocok dengan inventaris plugin.
