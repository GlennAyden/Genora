# Arsitektur kode proyek

Bagian ini menerapkan [prinsip engineering](standard.md) pada kode aplikasi. Dari direktori generator, gunakan `node open.mjs standard 07` untuk prinsip dasar dan `node open.mjs architecture "<proyek>/.room"` untuk profil serta pemeriksaan proyek.

## 1. Direktori sesuai jenis proyek

Inisiasi baru mengaktifkan `architectureVersion: 1`. Pilih kemampuan sesuai produk. Gunakan lokasi dari profil hanya untuk bagian yang diperlukan. Aplikasi CLI tidak memerlukan direktori layar. Pada monorepo, tentukan paket pemilik lebih dahulu. Jika framework atau repositori menentukan lokasi lain, catat penyesuaian dan alasannya pada `codeLayout` di `engineering.md`. Proyek lama tanpa penanda tetap memakai strukturnya. Jangan mengaktifkan standar baru atau memindahkan kode lama tanpa persetujuan migrasi.

## 2. Fitur dan modul

Kelompokkan kode berdasarkan kemampuan bisnis yang berubah bersama. Contohnya, modul peminjaman memiliki tindakan pinjam dan kembali. Katalog mengaksesnya melalui antarmuka publik. Ekstrak komponen bersama hanya setelah beberapa konsumen memerlukan perilaku dan aturan perubahan yang sama.

## 3. Penamaan

Ikuti [identitas dan nama berkas](../01-naming/standard.md). Untuk kode JavaScript atau TypeScript tanpa konvensi lain, gunakan nama tindakan untuk fungsi seperti `borrowBook`, kondisi untuk predikat seperti `canBorrow` dan nama benda untuk komponen seperti `LoanForm`. Contoh berkas komponen adalah `loan-form.tsx`. Pertahankan nama wajib framework, simbol publik dan gaya bahasa yang digunakan.

## 4. Rute dan pemicu

Daftarkan setiap rute pada satu pemilik dalam router terkait. Contoh alur, halaman `/books/:id` memicu `POST /api/v1/loans` melalui tindakan Pinjam. Periksa tabrakan pola dinamis dengan rute tetap, cakupan akses, dan konsumen tautan lama saat mengganti jalur. Untuk job atau CLI, gunakan pemicu atau perintah sebenarnya. Rujuk [kontrak operasi](../08-api-database/standard.md).

## 5. Batas tanggung jawab

Layar mengumpulkan pilihan buku. Handler menerjemahkan permintaan, layanan memutuskan kelayakan pinjam, dan adapter menyimpan hasil. Aturan kelayakan harus dapat diuji tanpa browser atau koneksi database. Pisahkan lapisan secara logis, tanpa mewajibkan satu folder untuk setiap fungsi. Lihat teknik [frontend](../../skills/development-workflow/references/Guidelines/frontend.md) dan [backend](../../skills/development-workflow/references/Guidelines/backend.md).

## 6. Arah dependensi

Aturan bisnis tidak mengimpor UI atau driver penyimpanan. Hubungkan adapter saat aplikasi dirakit. Antarfitur gunakan ekspor publik atau kontrak pesan yang disepakati. Jangan mengimpor berkas internal fitur lain. Jika dua modul saling memanggil, tentukan pemilik orkestrasi atau pisahkan kontrak yang dipakai bersama. Periksa juga alias, ekspor ulang dan dependensi lintas paket.

## 7. Konfigurasi dan lingkungan

Baca konfigurasi di batas aplikasi. Validasi nilai wajib saat mulai, berikan kesalahan yang menyebut nama pengaturan, lalu teruskan hanya nilai yang dibutuhkan tiap modul. Pisahkan konfigurasi publik dan server. Sediakan contoh konfigurasi dengan nilai pengganti sesuai [pedoman keamanan](../../skills/development-workflow/references/Guidelines/security.md).

## 8. Skema dan migrasi

Tentukan pemilik skema dan gunakan satu jalur migrasi per penyimpanan yang dikelola. Letakkan migrasi berurutan di lokasi yang dibaca alat proyek. Jika revisi sudah diterapkan pada lingkungan bersama, buat migrasi koreksi baru. Gunakan [standar data](../08-api-database/standard.md) dan [prosedur migrasi](../../skills/development-workflow/references/Guidelines/database.md).

## 9. Lokasi pengujian

Ikuti pola penemuan tes oleh runner proyek. Tempatkan uji unit di dekat modul atau cerminkan jalur modul dalam direktori tes sesuai profil. Simpan kasus lintas modul di kelompok integrasi atau perjalanan pengguna. Pastikan runner lokal dan CI menemukan kasus yang sama. Pilih cakupan melalui [strategi pengujian](../../skills/development-workflow/references/Guidelines/testing.md). Untuk uji regresi permanen setelah perbaikan bug, ikuti [Rules 04](<../../skills/development-workflow/references/Rules/04 - Batch Testing dan Perbaikan.md>) dan [standar bukti](../10-evidence/standard.md).

## 10. Hubungan dengan Studio

Mulai dari ID fitur dan ikuti [pemetaan kode](../../skills/studio-content/references/Model.md) serta [serah terima](../../skills/development-workflow/references/Handoff.md). Pastikan setiap langkah dapat ditelusuri sampai simbol aktual, termasuk operasi tanpa layar. Gunakan tautan ke pemilik informasi agar perubahan path cukup dicatat satu kali.

## 11. Perubahan fitur

- Saat menambah fitur, tentukan pemilik dan periksa apakah modul atau rute lama sudah memenuhi kebutuhan.
- Saat memindahkan implementasi, perbarui impor, registrasi, pengujian dan rujukan pada ID yang sama. Pertahankan jalur kompatibel untuk konsumen yang masih aktif.
- Sebelum penghapusan yang diizinkan, telusuri pemanggil, tautan, tugas terjadwal dan data tersimpan. Setelah penghapusan, periksa referensi aktif yang tertinggal. Ikuti [siklus fitur](../12-lifecycle/standard.md) dan [pembaruan indeks](../../skills/studio-content/references/Update.md).

## 12. Pemeriksaan kepatuhan

Gunakan hasil perintah arsitektur pada batch validasi. Cocokkan cakupan berkas dan temuan dengan perubahan aktual. Lengkapi bagian di luar jangkauan pemeriksa, misalnya pemuatan dinamis dan perilaku saat aplikasi berjalan, dengan alat proyek atau tinjauan manual. Catat penyimpangan yang diterima beserta alasan dan risikonya. Gunakan [standar bukti](../10-evidence/standard.md) untuk menyatakan apa yang telah diuji.
