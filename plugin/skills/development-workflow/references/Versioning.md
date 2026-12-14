# Menentukan versi aplikasi

Gunakan [Semantic Versioning](https://semver.org/) sebagai standar bawaan dengan siklus kerja berikut. Dahulukan nomor yang ditetapkan eksplisit oleh pemilik serta kebijakan versi yang sudah berlaku pada proyek. Bila keduanya bertentangan, jelaskan dampak kompatibilitas dan konfirmasikan keputusan material yang masih terbuka.

## Putuskan dahulu apakah perlu mengganti angka

1. Periksa versi di sumber resmi proyek, status iterasi dan perubahan terhadap kontrak yang dipakai pengguna atau sistem lain. Kontrak dapat mencakup format data, opsi perintah, API, skill dan cara membuka proyek lama. Jumlah file atau baris yang berubah tidak menentukan kenaikan versi.
2. Selama iterasi terbuka, pertahankan satu nomor kerja. Gabungkan catatan dalam satu entri perubahan. Diskusi, audit, revisi satu layar, commit, pengujian, build dan pemasangan lokal tidak otomatis menghasilkan versi baru.
3. Pemilik menentukan saat iterasi selesai. Finalisasi nomor kerja yang sama. Jangan menulis ulang artefak yang sudah dirilis. Mulai nomor berikutnya setelah ada pembaruan substantif pada siklus berikutnya. Jika cakupan berkembang, catat perubahan dampak dan jelaskan bila ada konflik dengan versi yang telah dipilih.
4. Untuk siklus baru pilih dampak tertinggi dari seluruh perubahan. Bila bukti kompatibilitas belum cukup, laporkan ketidakpastian dan periksa konsumen lama sebelum memutuskan. Jelaskan keputusan dalam satu kalimat dengan nomor lama, nomor yang dipilih, dampak dan alasan.

| Keputusan | Kapan | Contoh |
|---|---|---|
| Pertahankan | Iterasi masih terbuka atau belum ada pembaruan substantif | `4.1.0 → 4.1.0` selama revisi dan pengujian |
| PATCH | Perbaikan yang kompatibel, seperti memperbaiki perhitungan atau tampilan yang keliru | `4.0.9 → 4.0.10` |
| MINOR | Fitur baru yang tetap menerima proyek, API atau cara pakai lama | `4.0.10 → 4.1.0` |
| MAJOR | Kontrak lama rusak, misalnya migrasi wajib, penghapusan skill publik atau konsumen API harus diubah | `4.2.3 → 5.0.0` |

Setiap bagian berupa bilangan bulat nonnegatif tanpa nol di depan. Tidak ada pergantian otomatis dari PATCH ke MINOR saat mencapai 9. Kenaikan MINOR mengembalikan PATCH ke nol. Kenaikan MAJOR mengembalikan kedua angka di kanan ke nol.

## Bantuan perhitungan lokal

Dari `scripts/change-site`, berikan versi saat ini, status `open` atau `next` dan satu atau lebih dampak `none`, `fix`, `feature`, `breaking`. Tentukan dampak dari bukti terlebih dahulu. Perintah ini memberikan rekomendasi dan tidak mengubah proyek.

```sh
node open.mjs version 4.1.0 open fix feature
node open.mjs version 4.1.0 next none
node open.mjs version 4.1.0 next fix feature
node open.mjs version 4.1.0 next feature breaking
```

Hasil yang diharapkan berturut-turut adalah mempertahankan `4.1.0`, mempertahankan `4.1.0`, menyarankan `4.2.0` dan menyarankan `5.0.0`. Jika pemilik menetapkan nomor tertentu, catat keputusan tersebut beserta dampaknya.

## Catatan dan kewenangan

Pisahkan versi aplikasi, versi plugin Genora, `schemaVersion` format data, ID perubahan, revisi dokumen, hash konten dan ID eksekusi pengujian. Penggantian gambar dapat membuat bukti perlu diperiksa ulang tanpa menaikkan versi aplikasi. Catat target di rencana rilis dan hasil aktual di Review sesuai lingkungan. Pertahankan [konvensi revisi dokumen lama](<Rancangan Room/06 - Versioning Dokumentasi Perubahan.md>) jika proyek menggunakannya.

Pada permintaan penilaian saja, sampaikan saran tanpa menyunting nomor. Saat perubahan versi diotorisasi, selaraskan sumber resmi, metadata paket, tampilan, instalasi dan catatan yang relevan. Periksa pembukaan proyek lama sebelum menyatakan kompatibel. Penomoran tidak otomatis memberi izin membuat rilis publik, mendorong Git atau melakukan deployment.
