# Genora 4.5.0 · Workspace dan Development

- Workspace menghubungkan sepuluh halaman dari Overview hingga Settings. Development menyediakan 18 tampilan untuk menelusuri permintaan, rancangan, pekerjaan, validasi, serah terima dan riwayat. Lihat [panduan Studio](skills/development-workflow/references/Studio.md#workspace-dan-development).
- Dari Releases, buka tugas lalu periksa bukti di Quality sesuai target dan revisinya. Dari spesifikasi layar, ikuti perubahan terkait dan kembali ke varian yang dipilih. Simulasi di Settings → Developer Tools memakai data terpisah.
- Alur pengembangan mencatat tujuan dan keputusan sebelum menyusun peta serta rencana kerja. Setiap fase menghubungkan pekerjaan dengan hasil uji dan bukti serah terima.
- Pemindai lintas bahasa memperluas penelusuran simbol, rute, operasi dan data. Analisis dampak dapat memakai ulang indeks graf lokal yang sesuai dengan revisi. Lihat [asal kode dan lisensi pemindai](SCANNER-NOTICES.md). Hasil analisis statis masih memerlukan verifikasi saat aplikasi berjalan.
- Proyek lama dan tautan Classic Studio tetap dapat dibuka tanpa migrasi wajib.

## Genora 4.4.0 · Full-stack canvas

Versi 4.4.0 menambahkan [Full-stack canvas](skills/studio-content/references/Import.md#peta-full-stack) untuk menelusuri komponen, aksi, layanan dan data dalam satu berkas atau lintas modul. Pada proyek yang dipetakan, Canvas mengikuti hubungan tindakan dua arah dan membedakan kueri tiap operasi yang memakai handler bersama. Usulan jalur tetap terpisah dari dokumentasi resmi. Tidak diperlukan migrasi.

Versi 4.3.1 memperbaiki bukti dampak perubahan. Memilih operasi atau menemukan URL yang mungkin terkait tidak lagi dianggap sebagai bukti pemanggilan fungsi. Saran pengujian tetap tersedia. Bila pembacaan status Git melewati batas waktu, Genora memeriksa ulang konfigurasi filter dan mencoba sekali lagi. Kegagalan berulang tetap memerlukan tinjauan.

Genora membandingkan perubahan per ID dan mempertahankan temuan dokumentasi saat indeks diperbarui. Analisis statis JS dan TS menelusuri simbol, pemanggil serta kemungkinan perubahan perilaku. Perbandingan kontrak memakai deklarasi yang bisa dipasangkan dengan kode. Health, Engineering dan Testing menyajikan status proses, sumber, kueri, dampak, tes dan batas bukti. Gunakan pemeriksaan runtime terpisah untuk menilai implementasi pada lingkungan sebenarnya.

Aktivasi proyek menyiapkan petunjuk agen. Pemeriksaan dokumentasi, penelusuran layar sampai data, ERD, pemindaian inkremental, serah terima berdasarkan ID dan matriks platform dapat diperiksa di [panduan plugin](README.md). Laboratorium menggunakan data sementara dan persetujuan simulasi.

Health → Import checks dan CLI memisahkan penerimaan struktur dari bukti tiap aspek. Pratinjau impor memuat peran dokumen lama, dampak migrasi, inventaris entitas dan usulan metadata. Batas salinan dapat dinyatakan dengan `--scope-manifest`. Lihat panduan impor di Studio Content.

Studio membaca masukan Vite, pengalihan HTML, alias navigasi klien, fungsi Vercel dan pendaftaran API worker. Pemindai menelusuri fungsi lokal sesuai cakupannya serta membedakan penolakan eksplisit dari keberhasilan saat aplikasi berjalan. Temuan ini berasal dari analisis statis.

Jika aplikasi Vite dan keluaran statisnya berada di satu repositori, Studio mencocokkan alamat dengan konfigurasi hosting. Saat kecocokannya unik, kedua lokasi sumber tersedia di satu rute. Pengalihan yang hanya berlaku pada kondisi tertentu tetap menyisakan halaman asal.

Inventaris pengujian membedakan berkas pembantu, tes Node di folder alat, masukan perulangan dan deklarasi bertemplat. Artefak build tetap memerlukan verifikasi terpisah. Nama dokumen dampak lama tetap terbaca. Pratinjau Windows melepaskan direktori kerja plugin agar salinan dapat diperbarui.

## Genora 4.2.0 · Project Intelligence & Traceability

15 Desember 2026 · [Tag v4.2.0](https://github.com/GlennAyden/Genora/releases/tag/v4.2.0) · [Manifest plugin](.codex-plugin/plugin.json)

## Perubahan untuk pengguna

- Genora dapat memindai proyek yang sudah berjalan. Telusuri layar, pemanggil API, fungsi, akses data dan tes dari kode serta dokumentasi yang tersedia. Peta lama tetap dapat dibuka tanpa migrasi.
- Gunakan `node open.mjs content impact "<folder-dokumen>" --code "<repositori>" --file "<jalur-relatif>"` dari folder generator untuk mencari bagian yang terdampak dan tes yang perlu diulang. Lihat [panduan impor](skills/studio-content/references/Import.md) untuk meninjau sumber, pembanding dan batas pemindaian.
- Pemeriksaan statis memisahkan masukan, hasil, render, respons browser dan hasil kelompok. Cocokkan bukti dengan revisi dan lingkungan uji sebelum menyatakan tes lulus.
- Canvas menata layar dan garis penghubung, termasuk lompatan dan alur balik. Panel detail dapat dilipat. Health menunjukkan perubahan bukti dan batas penelusuran.

## Dukungan yang dipertahankan

- Studio menghubungkan fitur dengan kebutuhan, kode, tugas, perubahan dan bukti pengujian. Navigasi memakai bahasa Inggris. Dokumen tetap mengikuti bahasa sumber.
- Proyek baru dapat dimulai dengan profil sesuai kebutuhan. Contoh web dan API bisa dicoba di direktori terpisah. Generator menolak pembuatan proyek di repositori, plugin atau cache Genora. Proyek lama tetap dapat dibaca tanpa migrasi otomatis.
- Pemeriksaan instalasi mencakup runtime, penggunaan luring, checkpoint dan pemulihan. Ekspor dan kit luring baru menyertakan [atribusi komponen](THIRD-PARTY.md).

## Pemasangan dan pembaruan

Jika pemasangan luring berhenti dengan pesan `Truncated kit`, pertahankan instalasi yang ada. Dapatkan salinan lengkap untuk target yang sama lalu [periksa hash sebelum memasang kembali](skills/development-workflow/references/Installation.md#pindahkan-runtime-dengan-kit-luring).

Ikuti [panduan instalasi](skills/development-workflow/references/Installation.md) untuk Node.js, npm dan kit luring. Dari folder generator, jalankan `node open.mjs doctor --strict` setelah runtime siap. Untuk memperbarui, [buat checkpoint dan simpan ID pemulihan](skills/development-workflow/references/Installation.md#perbarui-dan-pulihkan-instalasi) sebelum mengganti sumber versi lama. Bila ada file contoh di dalam instalasi sebelumnya, simpan salinan lengkap di luar Genora dan selesaikan konflik integritas sebelum memperbarui. Perintah pemeriksaan tidak menghapus file tersebut.

## Cakupan dukungan

| Target host Studio | Cakupan pemeriksaan |
| --- | --- |
| Windows x64, Node 24.16 | Target uji utama untuk instalasi, pembaruan dan rollback pada iterasi ini |
| Windows x64, Node 22.12 | Target minimum untuk uji runtime dan ekspor luring |
| Windows ARM64, macOS dan Linux | Belum terverifikasi pada perangkat yang sesuai |

Kemampuan memetakan proyek native di Studio tidak membuktikan aplikasi berjalan di perangkat. Pemeriksaan otomatis tugas awal belum menggantikan uji pengguna baru.

## Pemeriksaan sebelum rilis

Jika laporan menampilkan `byteMismatch`, bandingkan berkas tersebut dengan isi commit dan aturan `.gitattributes`. Periksa khususnya konversi akhir baris dan filter Git. Pertahankan suntingan yang belum disimpan. Uji ulang dari salinan bersih dengan byte yang sama sebelum menggunakan laporan kandidat.

Langkah berikut untuk pemelihara. Pengguna biasa cukup mengikuti panduan instalasi.

1. Mulai dari klon Git yang bersih di revisi tujuan. Dari folder `skills/development-workflow/scripts/change-site`, jalankan [matriks portabilitas](skills/development-workflow/references/Installation.md#uji-portabilitas-untuk-pemelihara). Gunakan `--codex` dan `--previous` untuk memeriksa pembaruan dari plugin publik sebelumnya. Untuk kandidat 4.5.0 gunakan tag publik 4.2.0 sebagai sumber pembaruan. Simpan JSON di luar repo. Gunakan satu berkas per host dan versi Node.
2. Untuk memperbarui bukti kerentanan dengan akses internet, jalankan `node release-audit.mjs`. Perintah mengirim inventaris dependensi npm ke registry npm publik. Simpan JSON dalam UTF-8 di luar repo, lalu periksa melalui `node open.mjs supply "<laporan.json>"`. Audit tidak menyetujui skrip instalasi secara otomatis.
3. Dari direktori yang sama, jalankan `python -B ../release_check.py --advisory "<laporan.json>" --matrix "<hasil-utama.json>" --matrix "<hasil-minimum.json>"`. Pemeriksa pemelihara memerlukan Git, Node dan Python 3.10+ dengan pustaka standar. Tanpa arsip, ZIP diperiksa di memori. Gunakan `--artifact "<arsip.zip>"` untuk memeriksa paket yang sudah tersedia.
4. Tinjau daftar penghambat dan [bukti dari kandidat](#bukti-dari-kandidat). Periksa berkas baru, data pribadi dan skrip instalasi secara manual. Hasil pemeriksaan berlaku untuk isi kandidat yang diuji. Hanya pemilik yang dapat menutup iterasi dan mengizinkan penerbitan.

## Bukti dari kandidat

Gunakan `--evidence "<review.json>"` untuk membaca hasil review di luar repo. Isi `revision` dengan `inventory.head` dan `digest` dengan `inventory.sha256` pada keluaran pemeriksa. Catat bukti dengan jalur relatif ke berkas lokal beserta SHA-256 setiap berkas. Jangan memakai ulang laporan dari revisi berbeda. Kolom wajib yang masih kosong muncul pada `blockers`. Sebagai contoh, potongan berikut hanya menunjukkan satu bukti.

```json
{
  "revision": "<commit>",
  "digest": "<hash>",
  "checks": {
    "regression": {"passed": true, "file": "suite.log", "sha256": "<hash>"}
  }
}
```

Tambahkan `--github-branch main --codex "<jalur-executable-Codex>"` hanya untuk pemeriksaan daring. Pemeriksa mengklon GitHub ke folder sementara dan memasang plugin lewat profil Codex terisolasi jika revisi dan isi sama dengan checkout bersih. Tanpa verifikasi ini hasil tetap diblokir. Kode keluar 2 menandakan masukan atau eksekusi bermasalah, 1 berarti bukti belum memadai, dan 0 berarti menunggu keputusan pemilik. Tidak ada perintah penerbitan otomatis.

Tinjau hasil regresi, pembacaan proyek lama, ekspor, atribusi, skrip instalasi, privasi dan pengalaman pengguna baru. Periksa ulang sumber publik yang dituju melalui klon terisolasi dan pastikan versi plugin terpasang sesuai. Rekam kendala yang tersisa. Pemeriksa memvalidasi kecocokan berkas bukti, sedangkan kesimpulan pemeriksaan manual tetap menjadi tanggung jawab peninjau.
