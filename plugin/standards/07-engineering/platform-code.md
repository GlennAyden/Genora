# Kode per target

Pada proyek yang mendeklarasikan `targets`, buka Engineering → Integration atau jalankan `node open.mjs architecture "<proyek>/.room"`. Profil yang tampil mengikuti `platform` dan `technology` aktual. Nama teknologi yang belum dikenal menggunakan saran direktori platform. Untuk paket dalam monorepo atau konvensi khusus, isi `root` relatif dari repositori dan `reason` pada target. Beberapa target boleh memakai akar yang sama.

Contoh target portal dalam monorepo memakai `{"id":"TGT-WEB","name":"Portal","platform":"web","technology":"Next.js","root":"apps/portal/src/app","reason":"Paket portal di workspace","publicPaths":["apps/portal/src/app/bridge/index.ts"]}`. Pada implementasinya, pertahankan ID fitur bisnis dan tautkan `platformId` ke target. Gunakan [profil kode bersama](../../skills/studio-content/references/Model.md#profil-kode) untuk sumber tambahan dan lokasi lintas target.

Tempatkan kontrak yang dipakai bersama di area shared. Kode bersama dan target lain hanya boleh mengakses kode khusus target melalui berkas antarmuka yang dinyatakan di `publicPaths`. Cantumkan berkas dalam akar pemilik secara tepat. Menyebut satu titik masuk tidak membuka seluruh direktori. Tinjau dependensi antarpaket dan injeksikan implementasi khusus OS dari sisi platform.

Baca `checked`, `skipped`, `missing`, `nonRelative` dan rincian `gaps` per target. Pemeriksaan impor mengikuti cakupan profil kode bersama. Satu berkas yang dipakai dua target dihitung sekali dalam total global. Untuk bahasa yang belum didukung, periksa impor dengan alat asli paket. Nol temuan tidak membuktikan build, instalasi atau pengujian native telah berhasil.
