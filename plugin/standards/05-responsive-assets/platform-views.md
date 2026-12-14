# Layar dan aset untuk beberapa target

Gunakan bagian ini jika `targets` sudah dideklarasikan. Pada tiap layar isi `platformId` dengan ID target. Gunakan ID layar terpisah untuk web dan aplikasi native dengan ID fitur yang sama. Tentukan `navigationKind` sesuai pintu masuk, misalnya `route` untuk rute web, `screen` untuk layar native, `deep-link` untuk tautan aplikasi, `window` untuk jendela atau `menu` untuk menu. Gunakan `parent` dalam target yang sama. Catat aksi dan tujuan secara eksplisit. Pekerjaan tanpa antarmuka cukup memakai operasi dan pemicu di Engineering.

Satu variasi per kombinasi perangkat, kondisi, orientasi dan tema di dalam layar. Gunakan ID variasi unik. Contoh variasi untuk web pada ponsel dengan tema gelap:

```json
{"id":"VIEW-004","device":"Mobile","state":"Default","orientation":"portrait","theme":"dark"}
```

Gunakan `portrait` atau `landscape` dan `light` atau `dark` bila perlu. Untuk acuan ukuran khusus gunakan ketentuan [standar 05](standard.md). Pada desain alternatif gunakan kombinasi yang sama dengan variasi sasaran.

Simpan aset baru dengan target eksplisit menurut pola berikut. Pertahankan lokasi sumber lama.

- Desain di `assets/designs/<platformId>/<screenId>/<device>/<viewId>/`.
- Hasil tangkapan di `assets/captures/<platformId>/<screenId>/<device>/<viewId>/`.
- Bukti di `assets/evidence/<caseId>/<platformId>/<device>/<environment>/<runId>/`.

Pisahkan path dan identitas aset desain, tangkapan aktual, dan acuan lama. Tautkan bukti ke hasil tangkapan yang sesuai bila berasal dari target dan perangkat yang sama.

`capture` hanya membuka rute web. Untuk layar dengan target eksplisit, perintah memakai variasi `Default` yang telah dideklarasikan. Jika belum ada, perintah memakai ukuran acuan standar. Tema mengatur preferensi warna browser. Verifikasi tema aktual dan keadaan layar sebelum menyimpan bukti. Gunakan hasil pengujian perangkat, emulator atau simulator yang relevan untuk platform native dan sebutkan lingkungan yang dipakai.
