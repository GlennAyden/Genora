# Strategi pengujian

## Rencana
Sebelum implementasi tentukan REQ, risiko, kondisi awal, data sintetis, hasil yang diharapkan dan bukti. Gunakan unit test untuk aturan, tes kontrak untuk batas antarlapis, integrasi untuk layanan dan database, serta E2E untuk perjalanan kritis. Pilih regresi berdasarkan dampak ke pemanggil lain.

## Eksekusi
Ikuti Rules 04 untuk batch dan tes regresi permanen setelah perbaikan bug. Periksa sukses, input salah, penolakan akses, jaringan putus, konflik dan pemulihan. Untuk perubahan UI uji keyboard, ukuran, tema dan kesesuaian desain. Pisahkan simulasi dari verifikasi layanan nyata.

## Bukti
Gunakan standard 10 untuk cakupan bukti dan standard 11 untuk temuan. Rujuk keputusan rilis di Delivery.
