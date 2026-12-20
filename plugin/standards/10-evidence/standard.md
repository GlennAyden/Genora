# Bukti dan cakupan verifikasi

Setiap bukti menunjuk target, sumber yang dapat diperiksa, waktu, lingkungan, revisi dan sidik target. Catat kind yang sesuai dengan klaim. `standard 10` menyebut ruang lingkup tiap jenis. Screenshot membuktikan tampilan saja. Pemeriksaan manual mencantumkan reviewer. Hasil dari API, penyimpanan, deployment dan produksi memerlukan bukti masing-masing. Pada proyek standar v1 sertakan kind. Untuk klaim operasi Verified, rujuk bukti integration, e2e atau production yang benar-benar mencakup interaksi itu melalui evidenceIds. Hindari data pribadi dan rahasia.

Untuk kasus [multiplatform](../../skills/studio-content/references/Platforms.md#pengujian-dan-distribusi), pisahkan bukti per target, perangkat dan lingkungan. Untuk kasus lain nyatakan environments bila ada lingkungan wajib. Pakai hasil terbaru untuk setiap pasangan kasus dan lingkungan. Semua lingkungan wajib harus lulus. Bila tidak ditentukan, hitung semua lingkungan yang pernah diuji untuk kasus itu tanpa menyimpulkan lingkungan lain lulus. Bukti pada run harus cocok dengan target, revisi, lingkungan dan jenis yang diminta. Nilai yang tidak terverifikasi tidak dihitung lulus.

Gunakan expiresAt bila ada batas waktu khusus dan sha256 untuk memantau isi bukti lokal. Saat sumber berubah, tinjau ulang dan simpan run baru. Jangan mengganti sidik lama agar menjadi valid. Pemeriksaan metadata tidak mengesahkan isi atau ketersediaan tautan eksternal. Rujuk prosedur teknis pada Studio Content, bagian Update.

## Bukti perbaikan bug

Ikuti Rules 04 untuk pembuatan tes. Dalam proyek dengan architectureVersion 1, catat bug di findings dalam validation.md. Saat menutupnya sebagai Resolved, sertakan reason dan regressionCaseId yang menunjuk cases pada targetId yang sama. Gunakan kasus yang sudah ada bila sesuai. Simpan pemicu pada reproduction, hasil benar pada expected, lokasi dari akar repo pada testFile serta perintah normal runner pada testCommand. Untuk kind selain unit, catat testReason. Jangan menaruh rahasia dalam perintah. Studio tidak menjalankan perintah dari dokumen.

Contoh pengaitan pada temuan `{"regressionCaseId":"TC-007"}` dan kasus `{"id":"TC-007","name":"Pengembalian ganda","criterionIds":["AC-003"],"targetId":"API-001","kind":"unit","reproduction":"Kirim ID transaksi yang sama dua kali","expected":"Stok bertambah satu kali","testFile":"tests/loans/return.test.ts","testCommand":"npm test -- return.test.ts"}`. Gunakan ID nyata dan hasil runner sebenarnya pada runs dan evidence.

Bila berkas tes hilang, hasil tidak berlaku atau bukti tidak sesuai, Studio menampilkan kembali temuan sebagai Open dan menghambat penyelesaian tanpa menulis ulang riwayat. Perubahan tes dapat membatalkan bukti sebelumnya. Penerimaan risiko lewat Accepted bukan bukti perbaikan.

## Pengujian dan cakupan

Gunakan Validation → Testing untuk seluruh proyek dan Changes → Validation untuk meninjau dampak satu perubahan. Baca kasus, eksekusi, temuan dan bukti dari sumber yang sama. Rincian tes dibatasi pada lingkup perubahan. Kesiapan tetap dinilai untuk seluruh fitur. Persentase alat berlaku untuk cakupan laporan aslinya.

### Pemetaan dan kebijakan

Pakai `targetId` untuk sasaran utama dan `criterionIds` untuk perilaku yang diuji. Tambahkan `relatedIds` hanya untuk hubungan lain yang bermakna, seperti aksi, layar, binding, operasi atau layanan. Rujuk fungsi lewat `source` pada objek pemilik, misalnya `src/modules/orders.ts#submit`. Daftar berkas tambahan mengikuti pemetaan kode Engineering. Gunakan satu kasus per perilaku. `kind` menyatakan jenis tes. Hubungan dari `regressionCaseId` memberi tujuan regresi tanpa menggandakan kasus. Pada temuan gunakan `fix` untuk menjelaskan perubahan aktual jika belum tersedia dalam alasan penyelesaian.

Tambahkan objek `testing` pada blok data Validation hanya bila informasi itu tersedia. Berikut potongan contoh sintetis.

~~~json
{
  "testing": {
    "revision": "r17",
    "needs": [
      {"featureId":"FEAT-001","kind":"unit","state":"required","criterionIds":["AC-001"]},
      {"featureId":"FEAT-001","kind":"api","state":"not-created","reason":"Penanggung jawab memastikan tes kontrak belum dibuat."},
      {"featureId":"FEAT-001","kind":"database","state":"not-applicable","reason":"Fitur berjalan tanpa persistensi."}
    ],
    "reports": [
      {"path":"coverage/coverage-summary.json","tool":"istanbul","revision":"r17"},
      {"path":"reports/jest.json","tool":"jest","revision":"r17"}
    ]
  }
}
~~~

Gunakan satu kebutuhan per pasangan fitur dan jenis tes. `required` dan `not-created` menambah syarat penyelesaian pada proyek dengan standar kesiapan aktif. Ganti `not-created` dengan `required` setelah tersedia. Isi `reason` yang bermakna untuk `not-created` dan `not-applicable`. Teks kosong atau spasi saja ditolak. Untuk `required`, alasan boleh tidak disertakan. Pengecualian tidak meniadakan kegagalan yang tercatat. Tanpa kebijakan atau kasus yang diketahui, tampilkan ketidakpastian. Pemetaan kosong belum membuktikan tes tidak ada. Untuk lingkungan dan target wajib gunakan `environments` atau `targets` pada kasus sesuai aturan multiplatform. Tambahkan run baru saat pengujian ulang.

### Sumber dan batas

- Studio mencari kandidat berkas melalui pola nama dalam repositori .room berskema. Pencarian terbatas hingga 20.000 entri, kedalaman 16 dan 2.000 berkas. Folder tersembunyi, keluaran build dan tautan simbolik dilewati. Muat ulang generator untuk menemukan berkas baru. Tautkan tes dengan nama khusus melalui `testFile`. Satu berkas dapat berisi banyak kasus.
- Laporan JSON bersifat opsional. Gunakan lokasi relatif akar repositori dan revisi yang dapat dibuktikan dari runner. `testing.revision` menetapkan revisi yang sedang diperiksa untuk laporan dan run. Tanpa revisi yang sesuai, jangan memakai persentase. Generator tidak memeriksa Git untuk membuktikan label revisi. Jest menambah inventaris melalui `testResults[].name`. Ringkasan Istanbul menggunakan bagian `total` untuk baris, cabang, fungsi dan pernyataan. Penyebut kosong berarti belum terukur. Tersedia hingga 16 laporan, masing-masing maksimal 8 MiB.
- Untuk lampiran yang dapat dibuka, gunakan tautan HTTP(S) tanpa kredensial dan query atau berkas aman di `assets/evidence/` relatif terhadap .room. Ekspor menyertakan PNG, JPEG, WebP, PDF, TXT dan LOG yang dirujuk di sana. Bersihkan data rahasia sebelum melampirkan atau membagikan hasil build. Referensi lain tetap ditampilkan sebagai lokasi. Ketidakcocokan identitas run dan target ditolak saat validasi model.

### Dampak dan uji ulang

Di Testing pilih salah satu perubahan pada Retest scope untuk melihat kandidat uji ulang dan alasannya. Sebelum memperbarui indeks, gunakan `node open.mjs content audit "<proyek>/.room"` untuk memeriksa perubahan sejak indeks terakhir. Jalankan `node open.mjs content impact "<proyek>/.room" API-001 --file src/modules/orders.ts` untuk dampak ID, berkas, atau keduanya. Beberapa ID dan `--file` dapat digabung. Untuk riwayat perubahan, pertahankan `affectedIds` pada event dan tambahkan `changedFiles` bila jalur diperlukan. Hubungkan kontrak ke penggunanya lewat ID. Impor statik relatif JavaScript dan TypeScript ditelusuri antarberkas terpetakan. Periksa alias, pemanggilan dinamis, dependensi tak terpetakan dan bahasa lain secara manual.

Tinjau alasan tiap kasus terdampak, temuan lama dan hasil wajib. Jalankan ulang kasus yang terdampak sesuai batch Rules 04. Hasil lama dengan bukti tidak sesuai tidak dapat menutup temuan. Rekomendasi dampak menunjukkan kebutuhan peninjauan, bukan bukti bahwa tes telah dijalankan. Jalankan `content update` sesudah batch untuk memperbarui indeks.

### Batas pemeriksaan sumber tes

`sourceSignal` pada kasus terpetakan hanya memeriksa indikasi deklarasi dalam berkas lokal hingga 512 KiB. `empty` menandakan kosong atau hanya komentar yang dikenali sehingga tidak cukup untuk menutup regresi. `candidate` memerlukan konfirmasi runner. `unknown` mencakup bahasa, konstruksi dinamis dan sumber yang tidak bisa diperiksa. Catat berkas yang sengaja dikecualikan dari salinan. Gunakan hasil runner, revisi, target, runtime dan bukti aktual untuk memutuskan kelulusan. Runtime kosong tetap tidak diketahui. `contract` hanya menguji kontrak.

### Dampak perubahan kolom

Dari direktori generator, jalankan `node open.mjs content impact "<folder>" DB-001 --column total --code "<repo>"`. Gunakan ID entitas dan nama kolom sebenarnya. Tanpa checkout, hilangkan `--code`. Periksa `column.scope`, `chains`, `codeImpact.lineage` dan batasnya. Ikuti hubungan dari query ke operasi, konsumen, layar, fitur, dokumen, bug dan kasus uji. Panggilan dinamis dan proyeksi yang tidak terkonfirmasi tetap perlu diperiksa. Tanpa bukti pemisahan, pertahankan semua konsumen terpetakan dari entitas terkait.

Baca prioritas di `regression.cases` dan telusuri alasan, temuan terdahulu, dokumen serta kesenjangan bukti per target. Dahulukan regresi permanen yang relevan. Pemetaan dampak tidak menjalankan tes. Setelah seluruh implementasi selesai, jalankan batch sesuai lingkup, catat bukti tiap lingkungan, lalu ulangi perhitungan pada revisi yang sama sebelum menilai kesiapan.
