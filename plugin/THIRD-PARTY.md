# Komponen pihak ketiga

Paket sumber menyertakan [manifest](skills/development-workflow/scripts/change-site/package.json) dan [lockfile](skills/development-workflow/scripts/change-site/package-lock.json). Periksa versi, integritas dan skrip instalasi melalui `node open.mjs supply`. Kode dependensi npm dipasang terpisah dari plugin. Lisensi masing-masing komponen tetap berlaku.

- Ekspor statik menyertakan `THIRD-PARTY-NOTICES.txt` untuk komponen yang berkontribusi pada bundel. Pertahankan berkas tersebut saat membagikan situs.
- Kit luring baru memuat `node_modules/THIRD-PARTY-NOTICES.txt` sesuai paket yang dikemas. Periksa `notices.gaps` pada tanda terima. Untuk kit lama yang tidak memiliki ringkasan, tinjau lisensi paket secara manual.
- Hak atas dokumen, gambar dan kode milik pengguna perlu ditinjau tersendiri sebelum publikasi. Periksa pilihan lisensi ganda dan kewajiban distribusi sesuai komponen yang disertakan.

[Petunjuk rilis](RELEASE.md) menjelaskan verifikasi untuk pemelihara.
