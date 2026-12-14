# Pemilihan desain dan bukti visual

Gunakan [Rules 05](<../../development-workflow/references/Rules/05 - Desain Visual dan Audit UI.md>) untuk menentukan kapan eksplorasi diperlukan. Panduan ini mengatur penyimpanan dan pengoperasian di Studio.

## Identitas

Simpan satu explorationId yang stabil pada layar terkait di blok kanvas Experience. Setiap layar memiliki identitas sendiri. Isi layer, kondisi dan views sebelum menggambar. Gunakan peta variasi yang konsisten di ketiga opsi. Gunakan note untuk manfaat, konsekuensi dan rekomendasi. Contoh potongan layar untuk satu variasi:

~~~json
{
  "id":"SCR-001", "name":"Masuk", "explorationId":"EXP-001",
  "views":[{"id":"VIEW-001","device":"Desktop","state":"Default"}],
  "options":[
    {"id":"A","name":"Formulir ringkas","note":"Fokus pada satu tindakan.","managed":true,"image":"assets/explorations/EXP-001/A/SCR-001/desktop/VIEW-001.png"},
    {"id":"B","name":"Panel bantuan","note":"Panduan tersedia di sisi formulir.","managed":true,"image":"assets/explorations/EXP-001/B/SCR-001/desktop/VIEW-001.png"},
    {"id":"C","name":"Langkah bertahap","note":"Masukan bertahap dengan satu langkah tambahan.","managed":true,"image":"assets/explorations/EXP-001/C/SCR-001/desktop/VIEW-001.png"}
  ]
}
~~~

Untuk beberapa variasi, isi options[].views dengan device, state, design dan bila relevan theme serta orientation. Pada [proyek multiplatform](../../../standards/05-responsive-assets/platform-views.md) tambahkan ID target sebelum ID layar dalam lokasi alternatif dan gunakan ID view unik. Hanya tandai managed untuk berkas eksklusif buatan Genora. Pertahankan sumber lama di alternatives/A, B atau C. Tanpa ID eksplorasi, pilih satu layar secara eksplisit.

## Persetujuan

Di Studio lokal buka Canvas → Design. Pilih layar atau satu eksplorasi, tentukan huruf untuk setiap layar dan tulis alasan. Tinjau layar, aset tujuan, berkas dilindungi dan daftar penghapusan. Batal tidak menulis sumber. Konfirmasi hanya untuk pilihan yang telah disetujui. Perubahan sumber memerlukan pratinjau baru. Untuk audit gunakan server dengan `--read-only`. Ekspor statik tidak memiliki kontrol tulis.

Dari direktori generator gunakan satu perintah pratinjau berikut sesuai cakupan yang telah disepakati:

~~~sh
node open.mjs choose "<proyek>/.room" A --screen SCR-001 --reason "Formulir ringkas"
node open.mjs choose "<proyek>/.room" --pick SCR-001=A --pick SCR-002=B --pick SCR-003=C --reason "Pilihan per layar"
node open.mjs choose "<proyek>/.room" B --exploration EXP-001 --reason "Seluruh layar dalam eksplorasi ini memakai B"
~~~

Sesudah konfirmasi pengguna, ulangi argumen persis sama dengan tambahan `--confirm --ticket <nilai-pratinjau>`. Perintah lama yang hanya memilih huruf berlaku jika hanya satu layar memiliki opsi. Berkas studio.json masih bisa dipilih sebagai sumber CLI. Pembukaan atau pratinjau tidak memindahkan aset. Jika sumber tidak bisa diaudit, pertahankan alternatif dan periksa manual.

Simpan desain pilihan sesuai [standar aset](../../../standards/05-responsive-assets/standard.md). Generator membuat salinan aktif dengan identitas aset dan sidik isi, memperbarui tampilan serta riwayat keputusan, lalu memeriksa indeks proyek Markdown v1. Bersihkan hanya berkas terkelola yang tidak terpilih, eksklusif, tidak dirujuk dan tidak berubah. Jangan memindahkan sumber bersama. Simpan bukti pemeriksaan di assets/evidence dan capture aktual di assets/captures.

## Prototipe kode

Pada kanvas Markdown v1, pilihan visual baru menandai `approval.workflow` dengan `hybrid`. Pertahankan layar lama, `studio.json`, referensi gambar dan simulasi hotspot yang belum memakai alur ini. Membuka proyek lama tidak memerlukan pendaftaran prototipe, pembuatan ulang aset, atau migrasi. Untuk penambahan baru ikuti [Rules 05](<../../development-workflow/references/Rules/05 - Desain Visual dan Audit UI.md>).

Setelah persetujuan visual, jalankan prototipe yang dibangun di proyek secara terpisah. Studio menyediakan tautan atau petunjuk untuk mencobanya. Studio tidak menjalankan kode proyek maupun mengubah gambar menjadi aplikasi secara otomatis. Rekam setiap variasi yang memiliki desain aktif sebagai PNG pada target dan ukuran yang tepat. Gunakan nama berkas unik per target, layar, variasi dan revisi.

Daftarkan satu revisi per layar dari direktori generator. Contoh berikut menggunakan satu variasi web.

~~~sh
node open.mjs prototype "<proyek>/.room" --screen SCR-001 --source prototypes/app.html --revision proto-1 --url http://127.0.0.1:3000/login --view VIEW-001=assets/captures/prototypes/login.png
~~~

- Isi `--source` dengan berkas utama relatif terhadap akar proyek. Ulangi `--file` untuk berkas lain yang memengaruhi tampilan dan interaksi. Gunakan revisi yang bisa dipulihkan, misalnya tag atau commit yang sudah tersedia. Sidik isi hanya mencakup berkas yang didaftarkan. Jaga versi sumber dalam repositori.
- Ulangi `--view` untuk setiap variasi berdesain aktif. Jalur PNG relatif terhadap `.room`. Studio menyimpan salinan per revisi di `assets/prototypes/` dan mengaitkannya ke layar melalui `codePrototype`. Pertahankan riwayat dan salinan yang disetujui saat memperbarui revisi.
- Untuk web gunakan URL HTTP lokal di `localhost` atau `127.0.0.1` tanpa kredensial, parameter kueri atau fragmen. Cocokkan versi yang berjalan dengan revisi terdaftar sebelum menilai perilakunya.
- Untuk native ganti `--url` dan nilainya dengan petunjuk seperti `--native "Jalankan build proto-1 di emulator Android dan buka layar Masuk"`. Gunakan PNG dari runtime target. Jika alat atau perangkat tidak tersedia, laporkan batasannya dan biarkan pengujian native tertunda. Tampilan web berukuran ponsel tidak membuktikan perilaku aplikasi native.

Di Studio lokal buka Canvas → Prototype untuk mencoba revisi. Periksa layar, variasi, navigasi, interaksi dan kondisi yang dipetakan. Catat alasan dan tinjau cakupan persetujuan sebelum mengonfirmasi. Jika revisi kedaluwarsa, perbarui sumber dan hasil tangkapan terkait, daftarkan revisi baru lalu tinjau kembali.

Sebagai alternatif, tinjau persetujuan prototipe melalui CLI.

~~~sh
node open.mjs prototype "<proyek>/.room" --screen SCR-001 --approve --reason "Navigasi dan penanganan kesalahan sudah ditinjau"
~~~

Setelah pengguna menyetujui revisi ini, ulangi perintah dengan `--confirm --ticket <nilai-pratinjau>`. Persetujuan ini berlaku untuk prototipe pada layar dan revisi yang ditinjau.

## Implementasi dan pembandingan

Jalankan `node open.mjs context studio "<proyek>/.room" handoff --screen SCR-001`. Cocokkan ID fitur, rute, komponen, binding, implementasi platform dan tugas terkait dengan [serah terima implementasi](../../development-workflow/references/Handoff.md).

Setelah implementasi, ambil tampilan web dari aplikasi yang diuji. Pastikan URL mengarah ke aplikasi tersebut karena prototipe dapat memakai port yang berbeda. Perintah berikut mencatat revisi implementasi serta kaitannya dengan prototipe yang disetujui.

~~~sh
node open.mjs capture "<proyek>/.room" http://127.0.0.1:4000 --apply SCR-001 --revision app-1
~~~

Untuk native gunakan alat target aktual dan rekam `captureMeta` beserta asal tangkapan, identitas layar, platform, variasi, perangkat, kondisi, tema, orientasi, hash PNG, revisi desain, `prototypeRevision` dan revisi kode. Catat waktu tangkapan pada `captured`.

Di Canvas → Design telaah desain terpilih, tampilan prototipe yang disetujui dan tangkapan aktual. Periksa selisih implementasi terhadap masing-masing acuan sesuai [standar aset](../../../standards/05-responsive-assets/standard.md). Sidik isi, revisi, waktu dan identitas variasi harus sesuai. Nyatakan bila acuan hilang, kedaluwarsa atau tidak sebanding. Aset lama yang tidak memiliki metadata lengkap hanya memberi pembandingan sementara.

Tahap desain diturunkan dari pilihan, status layar dan bukti. `Implemented` memerlukan layar `Done` dengan bukti implementasi yang berlaku setelah persetujuan terkait. Untuk `Verified`, periksa pula hasil visual yang lulus per variasi sesuai revisi, waktu, perangkat, platform dan lingkungan tanpa temuan penghambat. Ikuti [standar bukti](../../../standards/10-evidence/standard.md). Gambar yang sama persis pun belum cukup untuk menyimpulkan aplikasi telah teruji.
