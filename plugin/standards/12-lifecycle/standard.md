# Siklus hidup dan riwayat perubahan

Gunakan lifecycle pada fitur sebagai titik awal bila belum ada riwayat. Rekam perpindahan pada events dengan fromStage, toStage, at, reason dan affectedIds. Setelah ada transisi, tahap aktif diambil dari transisi terakhir. Gunakan `standard 12` untuk melihat jalur yang diperbolehkan. Jangan tulis ulang riwayat lama sekadar untuk melengkapi tahap.

Kegagalan validasi mengembalikan pekerjaan ke tahap implementasi. Untuk revisi fitur yang dirilis, perbarui definisi dan keterkaitan, simpan bukti lama dan tinjau dampak pada konsumen. Saat menghentikan fitur, catat pengganti, jadwal penghentian dan jalur pemulihan. Arsip mempertahankan ID serta bukti. Catatan transisi tidak mengizinkan deployment atau penghapusan.
