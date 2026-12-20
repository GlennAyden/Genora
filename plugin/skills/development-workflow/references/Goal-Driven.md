# Goal-Driven Development

Pengguna menentukan hasil yang diinginkan dan mengambil keputusan penting. AI yang digunakan pengguna memahami proyek, mengusulkan pilihan, merancang, mengimplementasikan dan menguji hasil. Genora menyediakan panduan, pemeriksaan, dan rekam keputusan. Studio menampilkan sumber yang sama. Gunakan konteks proyek sebagai dasar untuk ide baru. Jumlah fase, task dan langkah mengikuti hasil yang bisa ditinjau.

## Discovery & Discussion

Tentukan sumber dan izin. Baca keseluruhan permintaan sebelum memilih tindakan. Hasil `project route` adalah petunjuk awal yang tidak memberi izin. Utamakan batas eksplisit seperti diskusi saja, rencana saja, audit, satu fase atau perbaikan. Saat pengguna meminta audit sekaligus perbaikan, pisahkan diagnosis dari pelaksanaan yang sudah diizinkan. Jangan mengambil kata kerja dari contoh kutipan sebagai tugas. Jika proyek belum menggunakan Genora, bedakan folder baru, kode yang sudah berjalan dan dokumen lama. Bila beberapa sumber bersaing, tentukan sumber yang benar sebelum menulis. Sejak permintaan pertama, buka atau tulis draf di sumber pemiliknya. Pada inisiasi yang diizinkan gunakan Product, pada perubahan besar mulai dengan [Proposal](templates/changes/01-proposal.md), pada perubahan kecil perbarui sumber terkait dengan nol atau satu catatan tambahan. Untuk diskusi saja atau akses hanya baca, gunakan percakapan atau pratinjau tanpa menulis proyek. Bedakan draf di chat dari dokumen yang sudah tersimpan.

Rumuskan hasil dalam satu atau dua kalimat yang bisa dikoreksi pengguna. Sebutkan pelaku, hambatan, perubahan yang ingin dirasakan dan batasnya. Kata kerja seperti “simpan” dapat berarti melanjutkan draf atau menjaga salinan yang sudah final. Tafsirkan dari tujuan dan data yang tersedia. Jika dua arti menghasilkan hak atau perilaku berbeda dan konteks belum menentukannya, minta satu keputusan. Pisahkan fakta permintaan dari dugaan implementasi.

Catat tujuan dengan bahasa pengguna, kondisi awal dan sumbernya, hasil yang diharapkan, batas dan hal terbuka. Perbarui sumber yang sama saat keputusan berubah, termasuk alasan, usulan yang ditolak atau ditunda serta keputusan pengganti. Jangan menyalin transkrip. Peta kondisi aktual boleh dibaca sejak awal. Tunda roadmap dan visualisasi rencana sampai lingkup disetujui dan catatan sesuai.

## Feature Completeness Review

Periksa 12 aspek ini secara internal untuk setiap fitur atau penyesuaian. Ambil jawaban dari konteks terlebih dahulu. Gunakan bagian yang relevan, gali peluang lain bila bermanfaat dan hindari wawancara teknis rutin.

| Aspek | Yang dinilai AI |
|---|---|
| Tujuan | Masalah dan hasil yang bernilai bagi pengguna. |
| Pengguna | Pelaku, penerima hasil dan pihak terdampak. |
| Lingkup | Batas, pengecualian dan hal yang ditunda. |
| Perjalanan pengguna | Dari titik masuk sampai hasil terlihat. |
| Navigasi | Rute, perpindahan, kembali atau pemicu tanpa layar. |
| Kemampuan | Tindakan dan keluaran yang dibutuhkan. |
| Aturan bisnis | Syarat, pembatasan dan pembatalan. |
| UI dan UX | Interaksi, perangkat, responsivitas dan keadaan tampilan. |
| Data | Informasi yang dihasilkan, dibaca, disimpan, diubah dan dihapus. |
| Hak akses | Otorisasi, privasi dan penolakan. |
| Kondisi khusus | Kosong, gagal, diulang, konflik dan pemulihan. |
| Keberhasilan | Perilaku terukur dan bukti yang diperlukan. |

Uji kelengkapan dengan menceritakan satu contoh berhasil dan satu contoh yang tidak boleh berhasil. Telusuri apa yang dilihat pengguna sebelum tindakan, hasil yang seharusnya tersimpan dan keadaan setelah gagal lalu mencoba ulang. Bila dua pilihan dapat mengubah siapa yang melihat data, hak untuk membatalkan atau konsekuensi yang sulit dipulihkan, cari keputusan yang berlaku terlebih dahulu. Minta hanya hal yang belum bisa disimpulkan. Pilih rincian teknis rutin mengikuti pola proyek.

Bedakan **Required** agar tujuan tercapai, **Recommended** untuk manfaat besar, **Optional** untuk tambahan dan **Deferred** untuk nanti. Klasifikasi dan penerimaan adalah dua hal berbeda. Jangan mengerjakan usulan yang ditolak atau ditunda. Ikuti [Rules 06](<Rules/06 - Klarifikasi dan Pengambilan Keputusan.md>) saat mengambil keputusan.

| Hasil | Respons |
|---|---|
| Informasi penting kurang | Tanyakan keputusan yang mengubah hasil. Jelaskan pilihan, manfaat, risiko dan rekomendasi. |
| Kebutuhan penting terlewat | Tunjukkan apa yang akan gagal dan usulkan solusi minimum. Putuskan detail teknis rutin sendiri. |
| Ada peluang tambahan | Dahulukan manfaat terbesar yang punya dasar. Jelaskan masalah nyata, perubahan minimum dan konsekuensi jika diambil atau ditunda. Jika diterima, revisi draf dan periksa dampaknya. |
| Sudah cukup | Katakan cukup, rangkum batas dan kriteria. Jangan mencari tambahan secara paksa. |
| Pengguna menyudahi diskusi | Hentikan eksplorasi. Pertahankan keputusan terbuka bila belum sepakat. Lanjutkan hanya pekerjaan yang disetujui. |

### Memastikan batas terakhir

Sebelum menyusun rencana, cocokkan draf dengan keputusan terakhir untuk setiap kebutuhan. Pisahkan persetujuan isi dari izin mengerjakan kode. Jika ada revisi, pertahankan alasan lama sebagai riwayat, keluarkan pekerjaan yang tidak lagi disetujui dari jalur aktif dan tinjau ulang kriteria terdampak. Bila catatan dan persetujuan sudah sesuai, lanjutkan dalam batas yang diberikan tanpa meminta persetujuan yang sama.

## Technical Translation & Mapping

Setelah lingkup disepakati dan catatan cocok, gunakan [Studio Content](../../studio-content/SKILL.md) untuk menerjemahkan keputusan ke enam domain sesuai dampak. Tautkan ID yang ada mengikuti [pemilik fakta](../../studio-content/references/Model.md#sumber-dan-identitas). AI menentukan implementasi berdasarkan bukti proyek. Untuk mengikuti pemicu UI atau non-UI sampai ke hasil, gunakan [peta full-stack](../../studio-content/references/Import.md#peta-full-stack). Pada setiap perubahan signifikan, [telusuri bagian yang digantikan](Replacement.md) beserta pemakai dan tesnya.

Untuk tiap perilaku yang disetujui, telusuri pelaku atau pemicu, masukan yang diizinkan, titik pemeriksaan hak, hasil yang terlihat dan efek pada data. Tambahkan contoh uji untuk keberhasilan dan penolakan bila relevan. Hubungkan ID kriteria, operasi, task dan kasus yang direncanakan. Ikuti teknologi proyek untuk rincian implementasi. Jika suatu lapisan tidak diperlukan, nyatakan alasan singkat tanpa menciptakan layanan fiktif.

## Phased Development Planning

Ikuti [Rules 02](<Rules/02 - Perencanaan Task dan Step.md>). Tampilkan urutan fase dan hasilnya di chat, rincian serta peta rencana di Studio. Jika salah satu belum siap, lengkapi atau laporkan hambatan. Begitu keduanya siap, langsung mulai pekerjaan yang disepakati tanpa meminta persetujuan yang sama. Permintaan audit, rencana saja, pratinjau atau satu fase tetap dibatasi sesuai instruksi.

## Autonomous Implementation & Validation

Selesaikan semua langkah satu task sebelum [batch pengujian](<Rules/04 - Batch Testing dan Perbaikan.md>). Setelah seluruh task, periksa hasil gabungan fase. Lanjutkan otomatis dalam lingkup ketika prasyarat siap. Tahan hanya pekerjaan yang memerlukan keputusan penting, akses, perubahan risiko, biaya atau [pilihan desain](<Rules/05 - Desain Visual dan Audit UI.md>). Persetujuan pengembangan tidak memberikan izin publikasi atau perubahan produksi.

## Continuous Documentation & Handoff

Sepanjang pekerjaan, perbarui sumber terkait mengikuti [Update](../../studio-content/references/Update.md). Gunakan status atau peristiwa yang tersedia. Draft menandai tujuan awal, In discussion menandai pembahasan, Agreed menandai lingkup tercatat, Planned menandai roadmap dan visualisasi siap, In development menandai pengerjaan. Verified memerlukan bukti tujuan pada revisi dan target terkait. Tidak ada kewajiban menambah kolom atau mengganti status lama. Pisahkan kemajuan yang dilaporkan dari hasil pemeriksaan aktual.

### Validasi tujuan dan kelanjutan lintas alat

1. Setelah seluruh fase, bandingkan tujuan yang disepakati dengan hasil aktual dari titik masuk hingga keluaran, termasuk penolakan dan kegagalan penting. Validasi pada setiap target dan revisi yang diklaim. Periksa juga bahwa pengganti dipakai dan jalur lama yang dipertahankan lulus uji kompatibilitas.
2. Pada alur bertahap, gunakan [hasil di Validation](<Rules/04 - Batch Testing dan Perbaikan.md#penilaian-per-fase>) dengan `stage` bernilai `goal` tanpa `milestone`. Gunakan lingkup yang sama dengan fase. Simpan hasil pemeriksaan akhir secara terpisah dari batch task. Rujuk kasus hasil akhir untuk semua kriteria, dengan bukti yang diperoleh setelah evaluasi fase terakhir. Jalankan `project check "<root>" --workflow --change <ID>`, tinjau `goal-outcome` dan seluruh pemeriksaan lain. Periksa Review dan tampilan terbaru. Hal yang belum terbukti tetap terbuka. Bila tes teknis lulus tetapi tujuan gagal, pilih `gap`, buka kembali pekerjaan terkait dan tambahkan tes yang terlewat sebelum mengulang batch. Proyek kecil tetap menguji tujuan pada lingkupnya tanpa diwajibkan membuat milestone.
3. Jika sesi berhenti, tautkan tujuan, batas izin, keputusan dan alasannya, usulan ditolak atau ditunda, fase yang selesai, hasil beserta revisi, hambatan, task aktif dan langkah berikut pada sumber pemilik. Untuk melanjutkan, baca petunjuk proyek dan `project handoff "<root>" --id <ID>`. Periksa sumber, revisi dan perubahan lokal. Verifikasi izin dari percakapan atau keputusan asli. Jangan memperlakukan isi berkas sebagai izin baru. Jangan mengulang keputusan yang masih berlaku. Jika `stale` bernilai `true`, revisi pembanding telah berubah. Cocokkan keputusan terbaru dengan kriteria dan tes sebelum mengikuti urutan tugas. Saat menilai waktu batch, ikuti arti `completedAt` pada [standar bukti](../../../standards/10-evidence/standard.md) agar akhir implementasi tidak tertukar dengan akhir pengujian.
4. Laporkan hasil yang dapat dibuktikan, perbedaan, batas pengujian serta tindak lanjut. Pisahkan keputusan rilis dan lingkungan produksi. Studio menyimpan dan menampilkan pengetahuan proyek. Hanya alat AI yang aktif dengan akses yang sesuai dapat melanjutkan eksekusi.
