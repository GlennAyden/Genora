# Proyek multiplatform

Baca panduan ini hanya jika ada target eksplisit. Pertahankan enam domain dan ID bisnis. Proyek lama tanpa daftar targets tetap mengikuti model semula. Hindari menambah penanda atau memigrasikan proyek untuk membuka tampilan baru.

## Profil produk dan target

Gunakan capabilities untuk jenis pekerjaan, misalnya web, mobile dan api. Di INDEX.md, tambahkan targets ke blok genora-data yang sudah ada jika perlu membedakan produk lintas platform. Pilih platform yang didukung skema dan teknologi sebenarnya. Satu produk bisa memiliki beberapa aplikasi pada OS yang sama. Web pada perangkat Mobile tetap web. Untuk aturan khusus teknologi ikuti [profil kode](../../../standards/07-engineering/platform-code.md).

~~~genora-data
{"targets":[{"id":"TGT-WEB","name":"Portal","platform":"web","technology":"Next.js"},{"id":"TGT-ANDROID","name":"Aplikasi Android","platform":"android","technology":"Kotlin/Compose"}]}
~~~

## Implementasi dan data

Pertahankan satu fitur di Product. Gunakan implementations di engineering.md untuk mengaitkan fitur dengan tiap target, layar, layanan, operasi, modul atau pemicu nonvisual. Ikuti [pemetaan tampilan dan aset](../../../standards/05-responsive-assets/platform-views.md) di Experience. Isi hanya kebutuhan yang benar-benar ada, termasuk batas akses OS, pemulihan setelah interupsi dan kepemilikan data. Contoh potongan satu implementasi berikut menggunakan ID ilustratif.

~~~genora-data
{"implementations":[{"id":"IMP-ANDROID","name":"Peminjaman Android","platformId":"TGT-ANDROID","featureId":"FEAT-001","screenIds":["SCR-002"],"endpointIds":["API-001"],"source":"app/src/main/loans/Loans.kt","nativeApis":["Camera"],"permissions":[{"name":"Camera","purpose":"Pindai kode buku","denied":"pakai isian manual"}],"lifecycle":"Batalkan pemindaian ketika aplikasi ditangguhkan","storage":{"location":"Antrean lokal","offline":"Simpan draf","sync":"Kirim ulang saat jaringan pulih","conflict":"Cocokkan ID transaksi dengan server"}}]}
~~~

Untuk perubahan bersama, telusuri ID operasi, layanan atau modul melalui content lookup. Catat ID yang benar-benar berubah di affectedIds. Periksa implementasi, dokumen, kode dan tes konsumennya di Impact Analysis. Hindari menghubungkan perubahan lain hanya karena keduanya berbagi penyimpanan.

## Pengujian dan distribusi

Gunakan [aturan bukti](../../../standards/10-evidence/standard.md). Dalam cases, targetId utama tetap ID objek bisnis. Jika menguji beberapa platform, ganti environments pada kasus itu dengan targets. Setiap entri menyebut targetId platform, device dan environment. Contoh untuk membandingkan dua aplikasi pada ukuran perangkat sama:

~~~genora-data
{"targets":[{"targetId":"TGT-WEB","device":"Mobile","environment":"staging"},{"targetId":"TGT-ANDROID","device":"Mobile","environment":"staging"}]}
~~~

Pada setiap run dan bukti, pakai platformId, device dan environment yang sama. Untuk bukti visual, isi captureKind sesuai sumber. Jangan gunakan capture browser untuk menyatakan keberhasilan aplikasi native. Catat platformId dan perangkat pada temuan khusus target. Tautkan kasus regresi yang mencakup pasangan tersebut. Bukti backend bersama dapat memakai kasus tanpa platform. Kemampuan yang belum diuji tetap ditandai per target.

Delivery memuat tugas dan releases per target dengan platformId, build, artifact, signing, installation, update dan rollback. Tuliskan cara atau referensi prosedur tanpa materi kunci. Catat distribusi dan pemulihan aktual di Operations. Pembuatan catatan tidak memberi izin publikasi, signing atau deployment. Build web tidak membuktikan paket native dapat dipasang. Periksa kompilasi, instalasi, pembaruan dan rollback pada perangkat atau emulator yang sesuai, lalu nyatakan cakupan dan keterbatasannya.

Pada run yang relevan, catat `runtime` (device, emulator, simulator, browser atau contract) dan `runtimeName` dengan nama perangkat atau runtime tanpa identitas pribadi. Kaitkan bukti lokal yang sesuai pada revisi yang diuji. Bukti kontrak tetap dibedakan dari eksekusi perangkat. Untuk konfirmasi distribusi, tautkan `revision`, `distribution` dan `evidenceIds` pada rilis Delivery ke bukti deployment atau production dengan ID rilis, revisi, target dan lingkungan yang sama. Operations mencatat kondisi setelah penempatan.

Untuk CLI atau Review, buka [panduan platform sesuai topik](../../../standards/README.md#platform-guidance).

## Matriks pemeriksaan

Gunakan `node open.mjs project matrix "<root>"` dan lihat **Technical & Operations → Platform matrix**. Cocokkan daftar target, implementasi fitur, rute atau pemicu, deklarasi izin, penyimpanan, pemeriksaan arsitektur, hasil per perangkat dan bukti distribusi. Ringkasan memakai penilaian yang sama dengan Overview. Buka detail sumber untuk perilaku izin ditolak dan lifecycle. Profil backend mengikuti layanan dan jenis operasi yang didokumentasikan. Proyek tanpa targets tetap dapat dibaca tanpa memaksa pembuatan target.

Laporkan pengujian kontrak, pemeriksaan paket dan eksekusi runtime secara terpisah. Keberhasilan browser ponsel hanya berlaku untuk target web. Build, penandatanganan dan eksekusi perangkat memerlukan bukti berbeda. Untuk platform yang tidak tersedia, sebutkan prasyarat dan cakupan yang belum teruji.
