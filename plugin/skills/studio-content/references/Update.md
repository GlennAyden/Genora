# Pembaruan dan pemeriksaan

Ikuti [sumber pemilik per domain](Model.md#sumber-dan-identitas) untuk setiap fakta yang berubah.

1. Tentukan cakupan, target, bukti yang diperlukan dan rencana verifikasi. Baca indeks, perubahan yang diminta dan sumber yang dirujuk oleh `content lookup`. Periksa perubahan Git, berkas baru, konsumen kontrak, aset dan dependensi yang mungkin belum tercatat. Gunakan [konteks selektif](../../development-workflow/references/Context.md) untuk tugas panjang.
2. Bandingkan sumber saat ini dengan keputusan terakhir. Jangan menimpa suntingan yang muncul sejak pembacaan. Pertahankan ID saat mengganti label dan periksa semua rujukan sebelum menghapus objek. Catat perubahan substansial dalam Proposal, Plan dan Review secara bertahap. Perubahan kecil cukup nol atau satu catatan.
3. Ubah domain pemilik. Jangan mengisi jumlah fitur, persentase atau relasi balik secara manual. Simpan bukti lama dan tandai dampaknya ketika kode, kontrak, desain atau lingkungan berubah. Tinjau dampak pada akses, data, simpul terkait dan uji regresi. Jika sumber lama perlu migrasi, laporkan konflik dan minta keputusan.
4. Sertakan [pemeriksaan profil kode](Model.md#profil-kode) dan [bukti regresi](../../../standards/10-evidence/standard.md) sesuai lingkup. Kerjakan semua langkah sebelum menguji. Sebelum pengujian, ikuti [urutan pemeriksaan dampak](../../../standards/10-evidence/standard.md#dampak-dan-uji-ulang) dan simpan hasil `content audit` serta `content impact` yang relevan di catatan kerja. Pertahankan indeks sebelumnya selama implementasi dan perbaikan. Jalankan satu batch pemeriksaan perilaku sesuai risiko dan pratinjau bila relevan. Kumpulkan seluruh kegagalan, perbaiki semua yang dapat ditangani, lalu ulangi batch. Periksa tautan, navigasi, keadaan kosong, akses keyboard, kondisi gagal dan cakupan perangkat yang relevan.
5. Periksa [kelengkapan dokumentasi fitur](../../development-workflow/references/Studio.md#aktivasi-proyek) sebelum sinkronisasi. Laporkan sumber berubah, ID terdampak, bukti yang masih valid atau kedaluwarsa dan sisa risiko. Setelah hasil aktual dan keterbatasan dicatat di sumber pemilik, sinkronkan sekali dari sumber final yang diotorisasi sesuai langkah di bawah. Buka pratinjau terbaru dan pastikan hasil yang dilaporkan sesuai dengan revisi yang ditampilkan.

## Pembaruan per bagian

Gunakan [jalur konteks](../../development-workflow/references/Context.md#sumber-per-id) untuk menentukan sumber utama dan ID. Bandingkan perubahan terhadap judul, baris, tautan, konsumen dan bukti sebelumnya. Ubah hanya bagian yang terdampak di domain pemilik. Pertahankan isi lain, ID, revisi historis, dan keputusan. Gunakan tautan relatif ke bagian sumber ketika fakta yang sama diperlukan di tempat lain. Periksa diff, tautan dan konteks sekitar sebelum sinkronisasi.

Ikuti [aturan skala dan template](../../development-workflow/references/Studio.md#routing-konteks-dan-template). Buka template untuk tahap aktif saja. Pertahankan struktur lama dan baca pedoman 1.x hanya jika berlaku. Jika fokus tidak ditemukan, periksa dokumen asal dan alias ID sebelum membuat entri. Jangan menyimpulkan bahwa bagian yang tidak terbaca boleh dihapus.

## Bukti

Ikuti [cakupan bukti](../../../standards/10-evidence/standard.md). Simpan hasil aktual di Validation dan jaga keterkaitan target, lingkungan dan revisi antara kasus, eksekusi dan bukti.

Untuk bukti v1, ambil `fingerprint` target dari `node open.mjs content lookup "<sumber>" API-001` dengan ID aktual. Simpan nilai tersebut pada `evidence.fingerprint` bersama revisi kode yang diuji. Gunakan sidik data target pada saat pemeriksaan. Jika target berubah di tengah eksekusi, tinjau perbedaannya dan ulangi pemeriksaan yang terdampak. Jangan menyalin sidik terbaru ke bukti lama untuk meluluskan pemeriksaan. Jika sidik tidak dapat dicocokkan, perlakukan bukti sebagai belum terverifikasi.

## Pembaruan selama pengembangan

Gunakan pratinjau lokal dari sumber terbaru tanpa `--sync` untuk memisahkan perkembangan pekerjaan dari indeks pembanding. Buka dengan `node open.mjs "<sumber>" --read-only --port 0` untuk melihat saja. Mode ini tidak mengizinkan server menyimpan keputusan atau indeks. AI menulis sumber hanya jika pekerjaan mengizinkannya.

| Saat | Tampilan yang diperbarui |
|---|---|
| Permintaan pertama | Documents atau Changes memperlihatkan draf awal. |
| Keputusan berubah | Product dan sumber terdampak mengikuti revisi terakhir. Pertahankan riwayat. |
| Cakupan disepakati dan dicatat | Hubungkan Roadmap, Tasks, Changes dan Canvas. Periksa rincian fase dan rencana yang akan dikerjakan. |
| Sesudah batch task | Catat status task dan langkah, hasil, regresi, bukti dan celah di Validation. |
| Sesudah integrasi fase | Cocokkan Feature Passport, Screens, Design, Prototype, Full-stack Canvas, lokasi kode, Health serta Changes dengan hasil aktual. Periksa [hasil fase](<../../development-workflow/references/Rules/04 - Batch Testing dan Perbaikan.md#penilaian-per-fase>). |
| Tujuan akhir | Periksa seluruh tujuan, hasil, selisih dan keputusan akhir di Review. |

Perbarui hanya sumber yang terdampak. Jika pemuatan gagal, pertahankan tampilan terakhir, periksa revisi dan selesaikan masalah sebelum menggunakan bukti tersebut. Simpan indeks lama untuk pemeriksaan dampak, lalu sinkronkan sekali di akhir lingkup yang diizinkan setelah hasil tercatat.

## Indeks lokal

Generator mengelola `.room/.genora/index.json`, `relations.json`, `assets.json` dan `revisions.json`. Gunakan untuk mencari lokasi, relasi, aset dan perubahan. Jangan menyunting berkas ini secara manual atau memperlakukannya sebagai riwayat permanen. Apabila indeks berbeda dari sumber, periksa sumber lebih dahulu. Pada tugas audit saja, laporkan perbedaannya tanpa meregenerasi indeks proyek. Draf review browser perlu diekspor sebelum berganti lokasi atau lingkungan jika ingin mempertahankannya.

Untuk sinkronisasi satu kali, tinjau `node open.mjs content update "<sumber>" --dry-run`. Periksa plannedFiles, lokasi serta izin, lalu jalankan `node open.mjs content update "<sumber>"`. Untuk proyek lama gunakan audit secara default. Pembuatan indeks pertama di sumber lama memerlukan izin spesifik dan opsi `--allow-legacy-index`. Pembaruan indeks lama yang sudah ada tetap memakai perintah semula. Tidak ada migrasi skema.

Untuk memantau proyek v1 setelah sinkronisasi akhir diotorisasi, ketika perbandingan dengan indeks sebelumnya sudah dicatat,, jalankan `node open.mjs "<proyek>/.room" --sync --port 0`. Mode ini menulis empat indeks turunan setelah build berhasil dan memantau berkas kode yang dirujuk. Hindari `--sync` untuk audit atau proyek lama. Tanpa --sync, server tidak menyegarkan indeks tetapi masih dapat menyimpan keputusan desain setelah konfirmasi. Untuk audit gunakan `--read-only --port 0`. Mode ini tetap mengizinkan draf browser. Bila menggunakan bukti file lokal, sertakan `evidence.sha256` berisi 64 digit heksadesimal huruf kecil agar perubahan isi bukti terdeteksi walaupun path sama.

## Documents

Pustaka, pencarian global dan pembaca menggunakan indeks turunan yang sama. Build dari Markdown dan sertakan direktori assets lengkap saat menyalin hasil statik. Untuk menghubungkan informasi, gunakan heading, tautan Markdown, docId dan ID fitur atau perubahan yang sudah ada. Jangan menyalin isi untuk membentuk koleksi, daftar isi atau tautan balik.

Periksa hasil pencarian frasa, tautan heading, jalur kembali dan akses keyboard pada layar sempit. Label Health mengacu pada temuan dokumentasi dan tautan yang gagal diresolusikan. Unknown berarti belum tersedia kesimpulan. Hash isi membedakan revisi teks. Tanggal hanya ditampilkan bila front matter memuat updatedAt, updated atau last_updated dalam format tanggal ISO. Jangan memakai waktu build sebagai tanggal penulisan.

## Detail perubahan

Changes menghitung satu entri per paket. Status berjalan dapat bersamaan dengan kebutuhan tindak lanjut. Periksa hasil tiap target, temuan terbuka dan tugas terhambat. Angka cakupan kode proyek tetap di Testing. Direct menandai ID yang disebut dalam sumber atau affectedIds, Related mengikuti relasi. Graf menampilkan hubungan tercatat dalam lingkup paket. Catatan tunggal dapat dibuka lewat Show all sections untuk melihat seluruh bagian.

Ikuti [paket perubahan](../../development-workflow/references/Studio.md#routing-konteks-dan-template) yang berlaku. Delapan bagian di Studio adalah tampilan dari data yang sudah tercatat. Jangan membuat berkas, JSON atau daftar progres tersendiri untuk setiap tampilan.

| Bagian | Sumber yang dipakai |
|---|---|
| Overview | Judul dan pengantar, skala serta status bila tercatat, jumlah tugas selesai dari tugas nonbatal. |
| Proposal | Masalah, alasan, tujuan, batas lingkup dan kriteria pada usulan. |
| Plan | Pilihan solusi, rencana, diagram dan strategi uji. |
| Impact Analysis | ID terdampak dan relasi ke domain, fitur, layar, kode, layanan dan entitas. |
| Implementation | Tugas di Delivery dan langkah di bawah judul Implementasi atau Langkah di rencana. |
| Validation | Kasus dan bukti di Validation, regresi, temuan dan bagian Hasil pengujian dalam ulasan. |
| Review | Hasil, keterbatasan, keputusan akhir dan tindak lanjut. |
| History | Peristiwa menurut waktu, versi, catatan perubahan dan rilis terkait. |

Gunakan folder sebagai identitas perubahan. Simpan peristiwa dengan ID unik, at dan affectedIds di satu sumber pemilik dalam folder tersebut. Jika membatasi pekerjaan pada satu tugas tertentu, sertakan ID tugas. Tautan dokumen, docId dan ID eksplisit dalam prosa membantu penelusuran. Hindari menyebut ID yang tidak terkait. Rujukan dari domain menunjukkan keadaan saat build. Untuk hasil historis gunakan bukti dan keputusan yang dicatat saat revisi.

Bila sudah tersedia, gunakan judul tingkat dua seperti Analisis dampak, Implementasi, Hasil pengujian atau Riwayat untuk mengarahkan pembahasan ke bagian yang tepat. Informasi tanpa judul khusus tetap memakai bagian dokumen asal. Skala, status dan versi dapat dibaca dari baris pengantar seperti `Skala: Besar` atau peristiwa terkait. Tambahkan baris opsional `Type: Bug fix` atau `Priority: High` pada pengantar hanya bila informasinya diketahui. Gunakan judul Keputusan akhir atau Release decision pada Review untuk cuplikan keputusan. Jangan menyimpulkan persetujuan dari progres. Proyek lama tetap dapat membuka sumber asli. Perubahan kecil tanpa catatan cukup memperbarui domain pemilik dan hasilnya. Jangan menciptakan riwayat fiktif demi mengisi halaman.

## Pengujian dan cakupan

Untuk perubahan kode dan kontrak, gunakan [standar 10](../../../standards/10-evidence/standard.md#pengujian-dan-cakupan) sebelum menyegarkan indeks. Periksa rekomendasi uji ulang, perubahan dependensi, celah per fitur, riwayat dan kesiapan tiap target. Pertahankan hasil terdahulu.

### Membaca hasil sebelum menyimpan

Jalankan `node open.mjs context studio "<sumber>" project` untuk prioritas dan kesiapan proyek. Gunakan `packages` sebagai pengganti `project` untuk daftar Changes dan `packages "<ID>"` untuk rincian. Bagian yang tersedia belum tentu lengkap. Gunakan ID dari keluaran, jangan menebak ID dari judul. Graf layar dan riwayat model tetap tersedia melalui `overview` dan `changes`.

Pada `node open.mjs content audit "<sumber>"`, baca `coverage`, peringatan dan `projectReadiness` terpisah dari `readiness` per fitur. Periksa revisi dan centang lama di review.json. Cakupan awal mengikuti direktori sumber. Draf peramban, pembandingan gambar dan pengujian runtime berada di luar audit CLI. Periksa hasil render dan bukti aktual sesuai lingkup sebelum menyatakan siap.

### Mempertahankan tautan Documents

Gunakan tautan yang dihasilkan Studio untuk ID dokumen. Saat memindahkan sumber, pertahankan genoraId unik. Simpan tautan Markdown relatif yang benar. Parameter doc_focus dan doc_y menyimpan konteks kembali ke daftar, bukan identitas permanen halaman.

Setelah dependensi tersedia, bangun ke direktori baru dengan `node build.mjs --source "<sumber>" --out "<folder-baru>" --previous "<ekspor-terdahulu>"`. Gunakan hanya ekspor tepercaya milik proyek yang sama. Cocokkan ID, judul, tujuan alias lama dan jangkar setelah membangun. Jangan memasangkan URL bernomor berdasarkan urutan bila identitas lama tidak dapat dipastikan. Jangan menimpa ekspor lama.

### Review proyek campuran

- Buka Overview → Source scope atau baca `sourceScope` pada hasil audit. Bedakan versi generator, revisi isi dasar, indeks pembanding dan status Git. Tanpa informasi ini, tandai pemeriksaan yang belum tersedia. Daftar opsional lokal hanya meninjau nama berkas langsung di `docs`, `docs/changes` dan `docs/perubahan`. Tinjau isi paket sebelum menyertakannya.
- Gunakan `--change "<folder>"` dan `--reference "<file.md>"` berulang sesuai pilihan pada `content audit`, pratinjau dan build. Cocokkan jumlah halaman serta `referenceWarnings`. Jangan menyertakan lampiran yang diblokir. Rujukan tambahan tidak memperluas indeks dasar.
- Gunakan penanda seperti `## [validation]` bila judul ambigu. Rentang seperti `T01–T10` hanya berlaku untuk urutan ID terdaftar yang lengkap dan sejenis. Uraikan satu per satu jika diminta meninjau relasi. Pilihan sementara di Features dapat ditolak atau disalin untuk ditinjau. Simpan pemetaan resmi hanya setelah dikonfirmasi.
- Periksa `routeEvidence` dan `candidates` dari `scan`. Rute literal, konvensi berkas, nama komponen dan eksekusi memiliki kekuatan bukti berbeda. Di Screens, pisahkan bukti kode, persetujuan visual, prototipe, implementasi, runtime dan verifikasi visual.
- Dengan izin pemilik, tambahkan `--discover-tests` pada `content audit` atau pratinjau untuk menginventarisasi tes pada proyek `.room` lama. Opsi ini juga tersedia pada build jika nama berkas boleh dibagikan. Perkiraan deklarasi `node:test` statis tidak membuktikan cakupan atau kelulusan. Periksa kasus dan hasil per target.
- Mulai dari `content lookup` untuk ID, atau `context route` untuk objek, istilah dan rujukan langsung. Hasil terarah bisa melewatkan kaitan tidak langsung. Perluas dengan `--include` atau `--full` sebelum keputusan lintas domain bila konteks belum cukup.

## Konfirmasi pembaruan

Bandingkan status pada `content lookup` dengan tugas dan sumber keputusan. `statusScope` membedakan tugas dan peristiwa historis. Baca `packages` untuk status terkini, versi, peristiwa terakhir dan kutipan yang terkait. Nilai kosong tetap belum diketahui. Jika ada lebih dari satu keputusan, periksa konteks dan tanggal sumber. Catatan persetujuan desain tidak cukup untuk mengesahkan rilis. Sesudah pembaruan, periksa perubahan ID dan relasi terhadap cakupan yang disetujui. `content update "<sumber>" --dry-run` yang tidak lagi merencanakan penulisan merupakan pemeriksaan konsistensi indeks.

## Integritas dan pemulihan lokal

Jalankan dari `scripts/change-site` dengan awalan `node open.mjs`. Utamakan sumber Markdown, model, aset, dan bukti asli. Indeks dan cache dapat dibuat ulang. Periksa `content audit "<folder>"` atau Health → Data integrity dan `content update "<folder>" --dry-run`. Periksa `blocked`, keempat berkas, revisi, `moves` dan `removals` sebelum sinkronisasi. Nol berkas yang direncanakan saat terblokir belum membuktikan indeks sehat.

- Sebelum perubahan berisiko gunakan `content checkpoint "<folder>" create`. Tinjau berkas dan pengecualian. Salinan lokal mencakup dokumen yang dikenali, studio.json, review.json dan aset atau bukti lokal terpetakan di .room. Cadangkan kode, berkas eksternal, draf browser dan berkas yang dikecualikan secara terpisah. Periksa isi sensitif sendiri. Penyaringan nama berkas tidak memeriksa isi.
- Gunakan `content checkpoint "<folder>" list`, lalu `preview <id>` dan `restore <id> "<folder-baru>"` sebagai pengganti `list`. Tambahkan `--file <jalur-relatif>` pada ketiganya untuk salinan satu sumber yang dibuat sebelum penyuntingan oleh Studio. Tujuan harus baru di luar sumber dan penyimpanan pemulihan. Bandingkan SHA-256, ID, relasi dan bukti sebelum menerapkan perubahan yang disetujui. Arsipkan cadangan saat batas tercapai. Penyimpanan lokal `~/.genora/recovery-v1` membatasi 20 salinan proyek masing-masing 128 MiB serta 100 salinan per berkas. Lindungi folder ini dan jangan menyertakannya dalam ekspor.
- Koreksi kunci ganda, ID bentrok atau relasi rusak di sumber setelah meninjau kedua nilai. Pertahankan `genoraId` di front matter saat memindahkan dokumen. Periksa kesamaan isi, tautan dan paket asal serta tujuan sebelum menerima usulan ID. Pemetaan ambigu perlu keputusan pemilik. `historyReceipt` mencatat perubahan indeks lokal setelah sinkronisasi. Gunakan catatan dengan penanda `.committed` dan hash yang cocok. Pemulihan isi memerlukan salinan sumber sebelumnya.
- Untuk indeks rusak, hentikan penulisan, simpan berkas dan jurnal. Gunakan Health → Preview repair atau `content recover "<folder>"`. Tinjau rencana dan pemilik kunci. Setelah disetujui, gunakan Confirm repair atau ulangi dengan `--confirm <token>`. Untuk kunci berkas sumber tambahkan `--source <jalur-relatif>` pada kedua perintah. Perubahan di antara keduanya membatalkan pratinjau. Jangan memaksa kunci aktif, asing atau tidak diketahui. Jangan menghapus kunci berdasarkan umur. Karantina menyimpan indeks sebelumnya. Verifikasi kembali dengan audit dan dry run. Jika revisions.json rusak, Genora hanya memakai rujukan revisi sebelumnya dari bukti sinkronisasi lokal terakhir jika hash berkas yang dibangun ulang identik. Jika bukti tidak cocok atau hilang, periksa riwayat dari cadangan.
- Saat cache tugas rusak, baca ulang sumber. Ekspor draf Review yang terbuka, bandingkan isinya dan gunakan Replace draft hanya setelah verifikasi. Periksa hasil setelah memuat ulang. Jika penyimpanan penuh, pertahankan ekspor dan selesaikan konflik antartab sebelum mencoba kembali.

Untuk menyiapkan keluaran internal atau publik, gunakan [profil ekspor dan privasi Studio](../../development-workflow/references/Sharing.md).

## Pemeriksaan inkremental

Untuk sesi berulang yang mengizinkan cache di profil lokal, gunakan `node open.mjs project rescan "<root>"`. Batasi proyek dengan `--product`. Lihat `scan.incremental` untuk berkas tambah, ubah dan hapus, dampak berantai, alasan kandidat tes, batas, waktu, memori RSS, volume data dan token ringkasan. Pemetaan tes berpijak pada jalur dan relasi statis. Gunakan `content impact` untuk menyelesaikan analisis terhadap indeks proyek. Jangan mempersempit batch bila pemetaan kurang atau batas tercapai.

Pemindaian tetap membaca daftar dan sidik isi berkas yang dipilih. Genora memakai ulang hasil analisis modul JS/TS yang cocok, memeriksa resolusi impor lagi, dan membangun ulang relasi serta bukti. SQL dan Prisma digunakan kembali bila inventarisnya identik. Perubahan struktur, konfigurasi, versi pemeriksa atau data cache yang rusak memerlukan analisis penuh. Catat mode dan limits. Waktu aktual mencakup pemeriksaan tambahan sehingga cache dapat lebih lambat untuk proyek kecil.

Cache tersimpan terenkripsi di profil lokal terpisah dari proyek. Jalankan `project rescan "<root>" --forget` dengan pilihan produk yang sama untuk menghapus entri itu. Untuk pemindaian sumber tanpa model, `scan "<kode>" "<laporan-baru.json>" --incremental` menggunakan penyimpanan privat per cakupan. Pada keluaran berkas ini `stored: null` berarti penyimpanan cache ditunda sampai berkas laporan berhasil ditulis. Kegagalan penyimpanan dilaporkan secara terpisah. Hapus entri tersebut dengan `scan "<kode>" --forget-cache` dan opsi cakupan yang sama. Gunakan pemindaian biasa tanpa cache untuk audit yang melarang penulisan lokal. Jangan menyalin folder cache, kunci atau laporan privat ke repositori.

## Definisi selesai untuk dokumentasi

Sebelum sinkronisasi, jalankan `node open.mjs project check "<root>" --feature FEAT-001` untuk pemilik terdampak dan ulangi tanpa filter untuk seluruh proyek. Tinjau `quality.files`, `changedFacts`, `removed` dan `issues`. Perbarui data pemilik, kontrak atau uraian sesuai fakta. Dalam dokumen bersama, awali bagian dengan heading seperti `## FEAT-001 Login`. Penyebutan berkas, spasi, perubahan status dan perubahan fitur lain tidak cukup. Berkas bersama memerlukan peninjauan semua pemilik. Tautkan tes regresi dan bukti terkini sesuai standar pengujian.

Cakupan Git membandingkan commit acuan, HEAD dan salinan kerja, termasuk sesudah berpindah cabang. Periksa `scope.comparison`, `changes` dan `limits`. Tanpa Git, sebutkan berkas dengan `--file` dan periksa sumber yang belum terdaftar secara manual. Indeks lama tanpa acuan tidak membuktikan riwayat sebelumnya. Setelah sinkronisasi yang disetujui, indeks revisi menyimpan sidik data, dasar Git, temuan tertunda dan riwayat penyelesaian. Menjalankan pemeriksaan hanya membaca data.

Untuk refaktor tanpa perubahan perilaku, catat keputusan `Accepted` di Product dengan alasan, semua pemilik dalam `affectedIds`, `key` berupa `documentation-neutral:src/account.js` dan `value` persis `sourceHash` dari hasil pemeriksaan. Perubahan byte berikutnya memerlukan tinjauan baru. Untuk penghapusan yang disengaja, gunakan `documentation-removal:<ID>` dan `previousHash` dari temuan yang bersangkutan serta pemilik yang masih aktif. Jangan mengecualikan kontrak yang berubah atau hasil uji yang hilang.

Status ready hanya menyatakan keterlacakan dalam lingkup ini. Periksa makna perubahan, ketepatan implementasi dan bukti runtime tersendiri. Simpan alasan yang belum terselesaikan ketika hasil review atau blocked.

## Meninjau hasil di Studio

- Di Health, buka **Workflow evidence** untuk memeriksa syarat yang masih terbuka. **Documentation check** menautkan perubahan sumber ke pemilik dan dokumen. **Contract checks** membandingkan deklarasi dengan pengamatan statis. Tautan langsung pada `studio.html?view=Health` mendukung `#workflow`, `#documentation`, `#contracts` dan `#mapping-changes` ketika datanya tersedia.
- Di Engineering → Integration → Architecture, pilih langkah operasi atau kolom entitas. Baca tingkat kepastian hubungan sebelum menyimpulkan dampak. Informasi yang belum didukung oleh sumber tetap memerlukan peninjauan.
- Di Testing → Impact and retesting, pilih cakupan kerja atau satu perubahan. Periksa urutan kasus, alasan regresi dan bukti tiap sasaran. Detail Changes menggunakan cakupan perubahan itu sendiri. Perbandingan indeks hanya merujuk revisi yang dibandingkan.

Saat meninjau ekspor statis, periksa revisi dan waktu build. Data baru terlihat setelah dibuat ulang dari sumber terkait. Navigasi ini tidak mengubah dokumen atau menjalankan pengujian.
