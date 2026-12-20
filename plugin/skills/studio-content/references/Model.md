# Pemetaan data Studio

## Sumber dan identitas

Simpan setiap fakta di satu sumber pemilik. Pakai ID yang sama dari dokumen perubahan, tugas dan bukti. Daftar kolom yang dibaca mengikuti [pemetaan dalam pembaca proyek](../../development-workflow/scripts/change-site/project.mjs) dan [kontrak data](../../development-workflow/scripts/change-site/schema.json). Perbarui isi sumber terlebih dahulu. Indeks, Passport dan laporan merupakan tampilan turunan. Pertahankan pemilik dan ID proyek lama saat membacanya.

Contoh perubahan kriteria AC-001 cukup mengubah teks di Product. Delivery dan Validation menunjuk ID itu lewat `criterionIds`. Changes merujuk fitur atau tugas terkait. Pastikan arti tes masih cocok setelah perubahan, lalu tinjau ulang bukti pada revisi yang berlaku. Jika kebutuhan menjadi perilaku yang berbeda, pertahankan riwayat keputusan dan gunakan ID yang sesuai.

`INDEX.md` menyimpan nama, ID proyek, tahap dan kemampuan. Proyek baru memakai `schemaVersion: 1` dalam blok `genora-data`. Ikuti [skema](../../development-workflow/scripts/change-site/schema.json) untuk kolom terstruktur. Gunakan Markdown di luar blok untuk alasan, catatan dan rincian yang tidak dicakup skema. Satu properti punya satu sumber pemilik. Gunakan dokumen tunggal seperti `product.md` atau folder `product/README.md` dengan berkas topik. Gabungkan isi ke properti yang sudah ada.

Pertahankan ID milik generator. Untuk objek baru gunakan ID stabil dan unik dalam proyek, misalnya `FEAT-001`. Gunakan huruf, angka, tanda hubung dan garis bawah. Periksa ID yang sudah terpakai. Jangan mengubah ID ketika nama, rute, lokasi file atau urutan berubah. Jangan memakai ulang ID yang pernah mewakili objek lain. Saat menyalin proyek tentukan apakah ini kelanjutan proyek yang sama atau proyek lain yang memerlukan identitas baru.

| Pemilik | Contoh ID dan relasi |
|---|---|
| Product | Keputusan, alasan dan batasan proyek beserta `affectedIds`. `ROLE`, `GOAL`, `FEAT`, `REQ` dan `AC`. Setiap kebutuhan menunjuk fitur, setiap kriteria menunjuk kebutuhan. Rekam hasil yang diinginkan. Untuk beberapa modul gunakan `modules` berisi `id` dan `name` serta `moduleIds` pada fitur. |
| Experience | `SCR`, `VIEW`, `ACT`, `FLOW`, `CMP`. Layar merujuk fitur, peran dan komponen. Untuk layer bersama gunakan daftar `layers` berisi `id` dan `name` di genora-data, lalu `layerIds` di layar. Satu fitur bisa melintasi beberapa layar atau berjalan tanpa layar. |
| Engineering | `BIND` memetakan layar atau aksi ke kode frontend. `SVC`, `API`, `JOB`, `DB` memetakan layanan, operasi dan entitas. Hubungkan operasi melalui `featureIds`, `criterionIds`, `actionIds` dan `entityIds` yang relevan. |
| Delivery | `TASK` dan `REL`. Gunakan `depends` untuk prasyarat, `taskIds` untuk isi rilis. Pisahkan target dari rilis aktual per lingkungan. |
| Validation | Kebutuhan tes, batch, penilaian, temuan serta pelajaran. `TC` menunjuk kriteria dan target. `RUN` menghubungkan eksekusi ke kasus dan `EVD` untuk bukti. |
| Operations | `MON` menghubungkan layanan, pemilik dan panduan pemulihan. |
| changes | `CHG` mencatat waktu, status dan `affectedIds` dalam `events`. Pertahankan ID perubahan asli dan tautan ke dokumen. |

Untuk spesifikasi layar gunakan `docId`. Di awal Markdown yang dirujuk, beri ID dokumen tetap dalam frontmatter yang sudah ada atau buat seperti contoh berikut.

```yaml
---
genoraId: DOC-001
---
```

Tanpa `genoraId`, identitas dokumen diturunkan dari hash path relatif. Saat memindah dokumen yang sudah dirujuk, pertahankan ID sebelumnya di frontmatter agar tautan tetap utuh. Jangan menambahkan ID baru saat audit saja.

### Metadata proyek lama

Bila muncul `metadata-compatibility`, baca sumber asli dan peringatan lokasi. Pada skema 1, proyek terdahulu dapat memakai `testing.outcomes` untuk catatan bebas atau `tasks[].relatedIds` untuk tiket eksternal. Pembaca mempertahankan berkas dan menyisihkan nilai yang tidak dapat ditafsirkan dari model penilaian. Tautan internal yang sah tetap terlihat. Jangan menimpa catatan lama dengan hasil proyeksi. Periksa arti kolom sebelum mengusulkan perubahan. Gunakan bentuk skema yang sah untuk data baru dan pertahankan keputusan pengguna atas migrasi.

## Pilih kemampuan sesuai kebutuhan nyata

Untuk beberapa platform, ikuti [profil target](Platforms.md) dan [variasi layar](../../../standards/05-responsive-assets/platform-views.md).

| Kemampuan yang dapat digabung | Fokus |
|---|---|
| `web`, `mobile` | Rute, peran, perjalanan, aksi, perangkat dan kondisi layar. |
| `static`, `docs` | Struktur konten, navigasi, tautan dan build. Tambahkan `web` jika memerlukan prototipe web. |
| `api` | Konsumen, metode, path, kontrak, akses, kegagalan dan efek data. |
| `database` | Entitas, batasan, migrasi, pemulihan dan kepemilikan. |
| `job`, `data` | Pemicu, sumber, transformasi, hasil, mutu data, kegagalan dan pengulangan. |
| `cli`, `library` | Perintah atau antarmuka publik, masukan, keluaran dan kompatibilitas. |

Bedakan informasi belum diketahui, belum dikerjakan, belum diuji, tidak berlaku dengan alasan dan bukti yang perlu diperbarui. Proyek API murni dapat diuji dengan kasus yang menunjuk operasi. Jangan membuat UI atau basis data fiktif untuk memenuhi checklist.

## Fase dan penelusuran

Ikuti [perencanaan fase](<../../development-workflow/references/Rules/02 - Perencanaan Task dan Step.md#perencanaan-fase>). Simpan relasi sekali pada task di Delivery. Kaitkan kasus di Validation dengan kriteria dan target yang benar. Tinjau jalur dari Roadmap ke Tasks, Changes, kriteria, Canvas dan bukti, lalu kembali ke tugas asal. Penanda yang belum dipetakan harus tetap terlihat sebagai ketidakpastian.

## Layar, aset dan kode

- Simpan seluruh layar dalam satu blok `genora-canvas` di Experience. Gunakan `parent` untuk hierarki, `actions` untuk perpindahan dan `flows` di `genora-data` untuk perjalanan. Hierarki harus bebas siklus. Aksi kembali diperbolehkan. Setiap aksi dan tampilan memiliki ID sendiri.
- Tanpa target eksplisit, gunakan satu tampilan per pasangan `device` dan `state` pada satu layar. Simpan kondisi yang benar-benar diperlukan. Pakai `state` dan `targetState` pada aksi untuk menunjukkan kondisi asal dan tujuan. Gunakan `device` pada aksi yang berlaku untuk perangkat tertentu. Urutkan `actionIds` pada perjalanan sehingga tiap langkah berawal di tujuan langkah sebelumnya. `hotspot` memakai persentase gambar dari kiri atas. Jaga area di dalam 0–100 persen. Verifikasi sasaran pada perangkat terkait dan pertahankan tombol berlabel untuk akses keyboard.
- Gunakan [konvensi aset](../../../standards/05-responsive-assets/standard.md) dan pertahankan aturan aset alternatif terkelola di panduan Studio.
- Bedakan `design`, `actual` dan `before`. PNG berdimensi sama mendukung perbandingan piksel. Gambar hanya bukti tampilan. Simulasi hotspot berpindah antartampilan tanpa menjalankan operasi aplikasi.
- Catat path kode relatif terhadap repo, simbol fungsi, rute nyata, adapter dan kontrak pada pemiliknya. Pertahankan struktur kode proyek. Gunakan `bindings` untuk frontend dan `endpoints` untuk operasi, termasuk operasi tanpa layar. Cocokkan dengan [serah terima teknis](../../development-workflow/references/Handoff.md).

Gunakan ID `AST` melalui `designAssetId`, `actualAssetId` atau `beforeAssetId` pada view bila aset perlu mempertahankan identitas saat pindah lokasi. Pasangkan dengan path `design`, `actual` atau `before`. Tanpa ID eksplisit, indeks aset memakai hash path. Rekam sidik isi gambar secara otomatis. Simpan referensi prototipe pada `codePrototype` di layar terkait melalui [pendaftaran prototipe](Selection.md#prototipe-kode). Untuk perilaku fungsional, jalankan implementasi dari lokasi kode yang dipetakan dan rekam pengujian terpisah.

## Profil kode

Ikuti [arsitektur proyek](../../../standards/07-engineering/architecture.md). Untuk proyek baru, direktori aktif mengikuti capabilities. Tinjau profil saat perencanaan dan jalankan pemeriksa dari folder generator sesudah implementasi. Pada proyek tanpa architectureVersion, pertahankan prosedur lama.

Simpan hanya penyesuaian di blok genora-data Engineering. Contoh untuk aplikasi web dengan API dalam monorepo:

~~~genora-data
{"codeLayout":{"roots":{"web":"apps/site/src/features","api":"apps/server/src/modules","tests":"spec"},"reason":"Paket site dan server memakai runner di spec","sources":[{"targetId":"FEAT-001","path":"apps/server/src/modules/loans/domain/limit.ts"}]}}
~~~

Gunakan sources untuk berkas tambahan yang belum diwakili source, misalnya aturan domain, konfigurasi contoh tanpa rahasia atau migrasi. Referensikan modul, fitur, komponen, layar, binding, layanan, operasi atau entitas yang sudah ada. Path relatif dari akar repositori menggunakan garis miring. Satu direktori aktif per peran. Pertahankan rute dan lokasi handler pada pemilik aslinya. Untuk berkas tes gunakan [standar 10](../../../standards/10-evidence/standard.md).

Perintah `node open.mjs architecture "<proyek>/.room"` menampilkan profil, berkas dan temuan tanpa mengubah sumber. Opsi `--strict` memberi kode keluar gagal bila ada temuan. Hasil juga tersedia pada content audit dan Engineering → Integration. Periksa cakupan walaupun daftar temuan kosong. Pemeriksa membaca referensi eksplisit, membandingkan pola rute, dan memeriksa impor relatif yang dikenali esbuild pada berkas JS/TS terpetakan. Impor statis satu baris pada Kotlin, Dart, Python, C# dan Rust diperiksa secara terbatas. Batas per berkas 1 MiB. Lihat Teknis untuk cakupan tiap bahasa. Pemeriksaan impor melewati tes, alias, paket, impor tipe yang hilang setelah kompilasi dan pemuatan dinamis yang tidak dapat diketahui. Gunakan lint, pemeriksaan tipe, runner dan peninjauan repo untuk bagian lainnya. Jangan menganggap berkas yang tidak dipetakan telah diperiksa.

## Relasi dan revisi

Explore → Data & Relationships menelusuri indeks dari ID, dokumen pemilik, lokasi kode atau aset, termasuk hubungan masuk dan keluar. Blok Markdown pemilik tetap menjadi sumber perubahan. Untuk identitas dokumen lintas pemindahan gunakan genoraId eksplisit. Identitas otomatis untuk jalur hanya stabil selama jalur sama. Tanpa indeks terdahulu tidak ada perbandingan historis. Bandingkan sebelum menjalankan content update dan gunakan peristiwa perubahan untuk riwayat jangka panjang. Jangan mengedit indeks turunan. Model lama tetap dapat dibuka tanpa disimpan ulang.

## Paspor dan aset

Paspor mengikuti ID fitur. Nyatakan dependensi langsung sebagai `dependsOn` pada fitur pemakai. Daftar konsumen, siklus hidup dan hubungan ke domain lain diturunkan dari relasi dan peristiwa. Buka Experience → Assets untuk meninjau berkas terpetakan dan sumber daya di assets dalam .room. Untuk lisensi dan pemakai tambahan, isi blok data Experience dengan `{"resources":{"entries":[{"path":"assets/fonts/book.woff2","license":"OFL-1.1","usedBy":["CMP-001"]}]}}` sesuai bukti. Gunakan jalur relatif .room dan ID aset yang sudah dipakai bila tersedia. Penelusuran tambahan dibatasi 5.000 entri, 12 tingkat dan 128 MiB, melewati tautan, direktori tersembunyi serta eksplorasi yang tidak dipetakan. Periksa dugaan aset tanpa pemakai secara manual. Jangan menghapus otomatis.

## Jelajah Studio

Explore menghubungkan enam tahap dengan tampilan dari sumber yang sama. Kesehatan dihitung saat pemuatan model dan melalui `node open.mjs content audit "<proyek>/.room"` pada akhir batch atau atas permintaan. Bandingkan deklarasi dengan snapshot dari content update terakhir sebelum memperbarui indeks. Tautan Markdown lokal, perubahan deklarasi dan perubahan kode tanpa pembaruan uraian adalah petunjuk untuk peninjauan. Simulasi menelusuri konsumen dari target, termasuk skenario penambahan konsumen baru. Hasilnya tidak mengubah sumber, menjalankan kode, atau menggantikan pengujian revisi baru.

### Memori

Isi koleksi opsional di blok pemilik sesuai skema. Gunakan Product untuk `decisions` dengan ID DEC, waktu `at`, `status`, `affectedIds`, `rationale` dan bila tersedia `context`, `considerations`, `consequences`, `impact`. Catat pilihan yang ditolak dalam `alternatives` beserta alasan dan konteks. Saat mengganti keputusan, pertahankan yang lama, tautkan ID sebelumnya melalui `supersedes` dan simpan peristiwa status sebelumnya dalam `history`. Filter tanggal hanya menunjukkan peristiwa yang tercatat. Untuk `constraints` gunakan CST dan alasan. Gunakan pasangan `key` dan `value` yang konsisten pada aturan dan keputusan terstruktur. Daftar sasaran kosong berarti seluruh proyek. Konflik yang terdeteksi terbatas pada kunci sama dengan nilai berbeda dan cakupan beririsan. Tinjau secara manual. Di Validation, `lessons` dengan ID LSN mereferensikan `findingId` dan mencatat `rootCause` serta `lesson`. Ambil perbaikan dan regresi dari temuan.

### Operasi

Di Operations, `environments` dengan ID ENV menyimpan `name`, `platformId` opsional, `keys` berisi nama variabel saja dan `compareTo` menuju lingkungan acuan. Jangan salin nilai konfigurasi. Kaitkan `monitors` dan `incidents` dengan layanan, waktu, kondisi, lingkungan dan bukti pemeriksaan. Rekam pemulihan di `recovery`. Untuk `controls` dengan ID CTL gunakan `area`, `affectedIds`, `result`, `at`, `reason` dan `evidenceIds`. Target bukti lokal adalah ID pemeriksaan yang didukung. Nyatakan alasan pengecualian dan batas lingkup. Pemeriksaan ini membandingkan metadata dan bukti, tanpa menjalankan pemindaian atau pemantauan langsung. Untuk runtime dan distribusi lihat [profil platform](Platforms.md).
