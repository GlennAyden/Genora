# Strategi pengujian

## Rencana
Sebelum implementasi tentukan REQ, risiko, kondisi awal, data sintetis, hasil yang diharapkan dan bukti. Gunakan unit test untuk aturan, tes kontrak untuk batas antarlapis, integrasi untuk layanan dan database, serta E2E untuk perjalanan kritis. Pilih regresi berdasarkan dampak ke pemanggil lain.

## Eksekusi
Selesaikan seluruh langkah implementasi sebelum batch validasi. Kumpulkan semua kegagalan, perbaiki bersama dan ulangi batch. Periksa sukses, input salah, penolakan akses, jaringan putus, konflik dan pemulihan. Untuk perubahan UI uji keyboard, ukuran, tema dan kesesuaian desain. Pisahkan simulasi dari verifikasi layanan nyata.

## Bukti
Tautkan setiap hasil ke ID, revisi, lingkungan, tanggal dan bukti aman. Catat belum diuji, gagal dan batas cakupan secara eksplisit. Tentukan risiko sisa dan keputusan rilis. Jangan menandai lulus berdasarkan jumlah checklist atau build saja.
