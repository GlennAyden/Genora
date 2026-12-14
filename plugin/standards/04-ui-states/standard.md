# Kondisi layar dan interaksi

Pilih hanya keadaan yang didukung perjalanan pengguna. Lihat kosakata di `standard 04`. Nyatakan cakupan layar lewat expectedStates dan satu view per perangkat dan kondisi yang diperlukan. Untuk target eksplisit ikuti [variasi per platform](../05-responsive-assets/platform-views.md). Draf boleh memuat view tanpa gambar. Jika kondisi khusus seperti "Pembayaran sebagian" diperlukan, beri note. Sediakan cara melanjutkan atau pulih ketika data tidak lengkap atau operasi gagal.

Unauthorized berarti pengguna belum diautentikasi. Forbidden berarti identitas diketahui tetapi akses ditolak. Pertahankan Denied pada proyek lama sampai maknanya terkonfirmasi. Pisahkan hover, fokus keyboard, penekanan dan keadaan nonaktif komponen dari kondisi seluruh halaman.
