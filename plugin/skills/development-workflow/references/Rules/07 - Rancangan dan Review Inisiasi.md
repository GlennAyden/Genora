# Rancangan awal dan review inisiasi

Gunakan [pemeriksaan kebutuhan](../Goal-Driven.md#feature-completeness-review) untuk inisiasi dan perubahan fitur.

Berlaku pada enam domain inisiasi dengan kedalaman sesuai proyek. Tujuannya rancangan awal yang konkret dan siap direview, bukan sekadar formulir terisi. Urutan/ID mengikuti [panduan inisiasi](<../Dokumentasi Awal/00 - Panduan Dokumentasi Awal.md>); aturan ini tidak menginisialisasi atau mengubah proyek lama secara otomatis.

## Menyusun rancangan awal

1. Baca kebutuhan dan bukti proyek. Susun bagian/subbagian menurut fungsi dokumen dan kebutuhan nyata; isi minimum template adalah cakupan yang diperiksa, bukan struktur universal yang harus disalin persis. Jangan menyalin susunan produk tertentu sebagai aturan semua proyek atau mewajibkan 14 subbagian dalam setiap dokumen.
2. Jelajahi kebutuhan utama, pengembangan relevan, kondisi gagal, kasus khusus, keterkaitan dan batas kelayakan secara kreatif tetapi rasional. Implementasi existing adalah pembanding dan sumber kendala nyata, bukan batas seluruh eksplorasi. Usulan bukan otorisasi memperluas implementasi.
3. Bedakan kebutuhan wajib, usulan opsional, asumsi dan yang ditunda. Jelaskan dasar tiap klasifikasi; jangan menyajikan asumsi atau rancangan yang belum disepakati sebagai fakta.
4. Isi setiap subbagian dengan apa yang diusulkan, kegunaan, cara kerja yang cukup spesifik, risiko dan ketidakpastian. Jangan berhenti pada judul, daftar pertanyaan atau placeholder. Jika fakta belum tersedia, berikan usulan berlabel serta cara memeriksanya; jangan mengarang hasil riset/pengujian.

## Kebutuhan penjelasan lebih rinci

Setiap dokumen wajib memiliki bagian ini. Identifikasi topik yang belum cukup dijelaskan, fungsi rincian, cakupan, lokasi sumber dan rujukannya. Jika tidak membutuhkan rincian tambahan, nyatakan alasan sesuai proyek, bukan menghapus pemeriksaannya.

Utamakan subbagian pada dokumen pemilik. Buat subdokumen hanya bila cakupannya cukup luas atau memiliki kebutuhan pemeliharaan tersendiri; tautkan kembali dengan fungsi dan batas yang jelas. Pertahankan enam domain modular. Satu informasi memiliki satu sumber utama; dokumen lain menautkannya, bukan membuat salinan yang perlu diperbarui paralel.

## Checklist review per item

Pecah rancangan menjadi item yang cukup kecil untuk dibahas satu per satu. Gunakan ID stabil, misalnya `INIT-06-R001`: 06 adalah dokumen inisiasi saat ini dan R001 nomor item lokal. Periksa ID yang sudah ada, jangan daur ulang atau menomori ulang karena urutan review berubah. Jika item dipecah/diganti, tautkan penggantinya dan pertahankan riwayat. Kode keputusan/ID database existing tidak diganti oleh pola ini.

Setiap item menyimpan:

- ID, topik/pertanyaan dan jenis: keputusan, verifikasi fakta atau pengujian.
- Rujukan subbagian/usulan awal dan ketergantungan bila ada.
- Status review: belum direview / dibahas / menunggu bukti atau jawaban / ditutup / ditunda (dengan alasan dan pemicu review ulang).
- Syarat penutupan yang spesifik, keputusan atau bukti yang diperlukan, serta hasil/rujukan yang memenuhi syarat tersebut.

Untuk item keputusan, siapkan dua atau tiga opsi nyata bila memang ada alternatif relevan: perbedaan, kelebihan, kekurangan, dampak dan rekomendasi beralasan. Jangan membuat pilihan palsu atau membuka ulang keputusan yang masih berlaku; tautkan keputusan tersebut dan tinjau dampaknya. Jika tidak ada alternatif nyata, jelaskan batasnya dan tanyakan hanya hal yang benar-benar belum jelas.

Untuk fakta/pengujian, tentukan bukti, sumber, metode verifikasi, hasil yang diharapkan dan ketidakpastian. Jangan menggantinya dengan opsi rekaan. Rencana uji tidak berarti uji telah dijalankan; pelaksanaannya mengikuti otorisasi dan aturan batch yang berlaku.

## Penyelarasan setelah keputusan atau koreksi

Setiap keputusan penting, koreksi atau keputusan baru memicu pemeriksaan dampak terarah. Gunakan sumber dan rujukan yang relevan untuk mengidentifikasi dokumen, subdokumen, kriteria penerimaan, diagram, checklist dan kontrak yang benar-benar terdampak. Mulai dari ID/tautan kriteria, kontrak, task dan bukti terkait menurut [Rules 02](<02 - Perencanaan Task dan Step.md>). Tidak perlu membaca atau menulis ulang semua dokumen jika tidak terpengaruh.

Perbarui sumber utama per topik, lalu selaraskan sumber turunan atau rujukan terdampak segera, sebelum melanjutkan pembahasan/pekerjaan yang mengandalkan keputusan itu. Pertahankan ID, riwayat keputusan dan bukti lama; tandai bukti/kesimpulan yang perlu ditinjau ulang tanpa mengubah hasil historis. Jangan membuat salinan aturan/status yang dipelihara paralel.

Catat ringkas dampak dan rujukan yang sudah diperbarui pada item review/catatan perubahan yang ada. Jika sebagian belum dapat diselaraskan, catat sumber/item tertunda, pemilik, blocker dan dampaknya. Tunda keputusan atau pekerjaan dependen; pekerjaan independen yang diotorisasi tetap boleh berjalan. Jangan menyebut penyelarasan tuntas sebelum semua pembaruan yang diwajibkan selesai. Persetujuan baru tidak otomatis mengubah implementasi, meluluskan pengujian atau membuktikan rilis.

## Review bersama pengguna

Tetap satu dokumen aktif; proses checklist per item tanpa mengubah setiap item menjadi pertanyaan. AI menyelesaikan keputusan rutin sesuai [aturan klarifikasi](<06 - Klarifikasi dan Pengambilan Keputusan.md>); hanya keputusan material yang belum diputuskan dibawa ke pengguna. Ikuti preferensi jumlah pertanyaan, termasuk satu per satu bila diminta. Gunakan jawaban serta otorisasi yang sudah ada; jangan meminta persetujuan ulang yang sama. Setelah jawaban, perbarui rancangan pada sumber utama, rujukan/dampak pada dokumen terkait dan checklist. Pemilik topik memperbarui pasangannya, terutama alur dan rancangan teknis. Lanjutkan sampai item yang diperlukan telah direview atau blocker/penundaan dijelaskan.

Pisahkan keputusan disetujui, isi terdokumentasi, implementasi, hasil uji dan rilis. Checklist review menautkan sumber implementasi/bukti bila relevan; jangan membuat salinan status paralel. Item keputusan dapat ditutup saat keputusan tercatat dan sumber terdampak diperbarui, tanpa menyatakan implementasi selesai. Item pengujian belum lulus hanya karena pendekatan dipilih. Item ditunda bukan berarti selesai.

Setelah review, cocokkan checklist dengan isi sumber tertulis dan syarat penutupan. Jumlah percakapan, jumlah centang atau tersedianya file tidak membuktikan kelengkapan. Pertahankan revisi, keputusan lama dan bukti; laporkan yang belum diputuskan, belum terdokumentasi atau belum diuji secara terpisah.
