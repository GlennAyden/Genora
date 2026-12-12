# Implementasi frontend

## Komponen
Mulai dari konvensi repositori. Pisahkan tampilan, pengelolaan alur dan akses layanan saat masing-masing punya alasan berubah sendiri. Bentuk API komponen dengan properti bertipe, slot dan varian terbatas. Gunakan struktur fitur yang sama untuk route, komponen dan tes terkait. Ekstrak pola ketika ada penggunaan ulang nyata.

## Data
Tempatkan state lokal dekat pemilik. Simpan filter yang perlu dibagikan di URL. Bedakan cache server, sesi dan draf pengguna. Petakan setiap aksi ke handler dan adapter. Validasi formulir untuk umpan balik awal. Tampilkan error per bidang dan lindungi draf. Abaikan respons usang, cegah submit berulang dan invalidasi hanya kueri terdampak sesudah commit. Pulihkan perubahan optimistis jika gagal.

## Bukti
Uji pembukaan langsung URL, sesi kedaluwarsa, tombol kembali dan error boundary. Ukur stabilitas halaman, ukuran bundle dan waktu interaktif sebelum memilih lazy loading, SSR atau pemisahan bundle. Buktikan konsistensi setelah reload melalui sumber data aktual, bukan state sementara.

## Serah terima
Catat route, guard, handler, adapter dan dependensi ke Engineering sewaktu menulis fitur. Gunakan kontrak bertipe di batas klien. Bedakan DTO dan model tampilan bila transformasi diperlukan. Catat field opsional, versi dan jalur gagal. Pastikan jalur produksi tidak kembali ke mock diam-diam. Tautkan kontrak database, pemeriksaan kode dan rencana rilis sesuai dampak.
