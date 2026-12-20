# Contoh model Studio v1

Contoh fiktif ini memetakan peminjaman buku. Gunakan hanya bagian yang sesuai konteks. Setiap blok berada di dokumen yang disebutkan. Gabungkan isi dengan blok yang sudah ada. Pertahankan ID proyek yang dibuat oleh `init`.

Dari [generator](../../development-workflow/scripts/change-site/), jalankan `node open.mjs example "<jalur-absolut-di-luar-genora>/pinjaman"`. Ganti teks dalam kurung sudut dengan jalur absolut ke folder induk yang sudah ada di luar repositori, plugin, dan cache Genora. Folder `pinjaman` harus baru. Tambahkan `--profile api` untuk layanan tanpa layar. Periksa FEAT-001 melalui Features dan CHG-001 melalui Changes. Semua data bersifat simulasi. Contoh tidak menghubungi layanan sebenarnya.

Buka jalur `.room` yang dicetak generator dengan [mode baca saja](../../development-workflow/references/FirstSteps.md#dari-permintaan-ke-hasil). Di Changes → CHG-001, buka Proposal dan Plan. Contoh web memiliki dua layar. Contoh API hanya menggambarkan pemicu layanan. Keduanya memuat satu kasus uji tanpa hasil pelaksanaan.

Untuk mengadaptasi contoh, ambil [template perubahan](../../development-workflow/references/Studio.md#skala-perubahan) sesuai skala pekerjaan. Ganti ID dan perilaku dengan catatan yang dapat diperiksa di proyek tujuan.

## Proyek web dan API

Di `INDEX.md`, pilih kemampuan `["web","api","database"]`. Gunakan judul proyek di H1. Contoh ini merupakan draf awal. Ikuti [contoh lanjutan](../../../standards/README.md) sebelum menilai kesiapan.

### product.md

~~~genora-data
{
  "roles": [{"id":"ROLE-001","name":"Anggota"}],
  "goals": [{"id":"GOAL-001","name":"Mempermudah peminjaman"}],
  "features": [{"id":"FEAT-001","name":"Pinjam buku","problem":"Anggota kesulitan memastikan peminjaman tercatat.","scope":"Satu buku yang tersedia per transaksi.","outcome":"Anggota mendapat bukti pinjaman.","roleIds":["ROLE-001"],"goalIds":["GOAL-001"]}],
  "requirements": [{"id":"REQ-001","featureId":"FEAT-001","text":"Anggota dapat meminjam buku yang tersedia."}],
  "criteria": [{"id":"AC-001","requirementId":"REQ-001","text":"Peminjaman yang berhasil menghasilkan satu nomor pinjaman."}]
}
~~~

### experience.md

~~~genora-data
{
  "components": [{"id":"CMP-001","name":"Tombol pinjam"}],
  "flows": [{"id":"FLOW-001","name":"Pinjam dari katalog","roleId":"ROLE-001","startId":"SCR-001","actionIds":["ACT-001"]}]
}
~~~

Ganti isi blok `genora-canvas` kosong. Dua layar di bawah merupakan bagian satu fitur.

~~~genora-canvas
[
  {
    "id":"SCR-001","name":"Katalog","route":"/katalog","roleIds":["ROLE-001"],
    "featureIds":["FEAT-001"],"componentIds":["CMP-001"],"layers":["Daftar buku","Tombol pinjam"],
    "views":[{"id":"VIEW-001","device":"Mobile","state":"Default"}],
    "actions":[{"id":"ACT-001","label":"Pinjam","to":"SCR-002","device":"Mobile","state":"Default","targetState":"Default","hotspot":{"x":10,"y":75,"width":80,"height":8}}]
  },
  {
    "id":"SCR-002","name":"Bukti pinjaman","route":"/bukti","parent":"SCR-001",
    "roleIds":["ROLE-001"],"featureIds":["FEAT-001"],"layers":["Nomor pinjaman"],
    "views":[{"id":"VIEW-002","device":"Mobile","state":"Default"}]
  }
]
~~~

Jika gambar tersedia di `.room/assets/designs/SCR-001/mobile/default.png`, tambahkan `"design":"assets/designs/SCR-001/mobile/default.png"` pada VIEW-001. Sesuaikan area klik dengan letak tombol pada gambar sungguhan. Tanpa gambar, aksi tetap dapat dibaca dari labelnya.

### engineering.md

Contoh lokasi kode ini mengandaikan repositori yang memiliki berkas tersebut. Pada proyek nyata gunakan simbol dan lokasi yang terkonfirmasi.

~~~genora-data
{
  "bindings":[{"id":"BIND-001","screenId":"SCR-001","actionId":"ACT-001","source":"src/features/catalog/catalog.tsx","handler":"borrow"}],
  "services":[{"id":"SVC-001","name":"Layanan pinjaman"}],
  "entities":[
    {"id":"DB-001","name":"loans","columns":[{"name":"id","type":"integer"},{"name":"book_id","type":"integer","nullable":false,"references":"DB-002.id"}],"primaryKey":["id"]},
    {"id":"DB-002","name":"books","columns":[{"name":"id","type":"integer"}],"primaryKey":["id"]}
  ],
  "endpoints":[{
    "id":"API-001","name":"Buat pinjaman","kind":"api","method":"POST","path":"/loans",
    "featureIds":["FEAT-001"],"criterionIds":["AC-001"],"actionIds":["ACT-001"],
    "serviceId":"SVC-001","entityIds":["DB-001"],"contract":"bookId → loanId",
    "access":"Anggota aktif","errors":"409 saat buku sudah dipinjam",
    "executionPath":[
      {"kind":"request","label":"Receive book ID"},
      {"kind":"middleware","label":"Check membership"},
      {"kind":"handler","label":"Validate request"},
      {"kind":"service","label":"Create loan","serviceId":"SVC-001"},
      {"kind":"transaction","label":"Reserve a copy","action":"begin"},
      {"kind":"query","label":"Check availability","action":"read","entityId":"DB-002"},
      {"kind":"transform","label":"Map book ID","from":"request.bookId","to":"loans.book_id"},
      {"kind":"query","label":"Save loan","action":"create","entityId":"DB-001"},
      {"kind":"transaction","label":"Save changes","action":"commit"},
      {"kind":"response","label":"Return loan ID"}
    ]
  }]
}
~~~

### delivery.md

~~~genora-data
{"tasks":[{"id":"TASK-001","name":"Hubungkan layanan pinjaman","status":"To do","featureIds":["FEAT-001"],"depends":[]}]}
~~~

### validation.md

~~~genora-data
{"cases":[{"id":"TC-001","name":"Peminjaman berhasil","criterionIds":["AC-001"],"targetId":"API-001","expected":"Tepat satu nomor pinjaman dikembalikan."}]}
~~~

Tambahkan `runs` dan `evidence` setelah pelaksanaan. Jangan mengisi hasil berdasarkan keberadaan kasus uji.

### operations.md

~~~genora-data
{"monitors":[{"id":"MON-001","name":"Kegagalan peminjaman","serviceId":"SVC-001","owner":"Tim sirkulasi"}]}
~~~

## Variasi tanpa UI

Untuk layanan API murni pada contoh tersebut, pilih `["api","database"]`. Pertahankan data Product, kasus uji, pekerjaan dan monitor. Hilangkan `bindings` serta `actionIds` pada endpoint. Biarkan kanvas kosong dan abaikan blok komponen serta alur. Satu fitur tetap dapat ditelusuri hingga API dan kasus ujinya.

Untuk proses latar, gunakan kemampuan `job`. Contoh item di `endpoints` untuk fitur peminjaman di atas adalah `{"id":"JOB-001","name":"Periksa jatuh tempo","kind":"job","featureIds":["FEAT-001"],"serviceId":"SVC-001","entityIds":["DB-001"]}`. Lengkapi kebutuhan, kriteria, jadwal dan skenario pengujiannya berdasarkan sumber proyek.
