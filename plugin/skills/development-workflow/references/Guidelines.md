# Pedoman selektif

Untuk kontrak data gunakan [standar bersama](../../../standards/README.md). Perintah standard memilih aturan dan guide memilih teknik implementasi.

Aturan mengatur proses. Pedoman membantu memilih implementasi. Dokumen proyek menyimpan keputusan dan referensi. Checklist menilai bukti. Pertahankan pilihan eksplisit proyek dan gunakan pedoman secara proporsional. Gunakan perintah dari scripts/change-site, misalnya node open.mjs guide frontend Data atau node open.mjs guide integration Pemetaan. Untuk daftar topik gunakan node open.mjs guide list. Bila CLI tidak tersedia, baca bagian yang sama di bawah.

| Kebutuhan | Topik utama | Perluas bila relevan |
|---|---|---|
| Tujuan, prioritas, REQ | [product](Guidelines/product.md) | testing |
| Navigasi, komponen, status UI | [ui-ux](Guidelines/ui-ux.md) | frontend |
| Route dan kode pengguna | [frontend](Guidelines/frontend.md) | integration, code-quality |
| API dan layanan | [backend](Guidelines/backend.md) | security, database |
| Persistensi dan migrasi | [database](Guidelines/database.md) | operations |
| Penghubung UI ke layanan | [integration](Guidelines/integration.md) | backend, testing |
| Identitas, data sensitif | [security](Guidelines/security.md) | backend |
| Refaktor dan standar kode | [code-quality](Guidelines/code-quality.md) | testing |
| Skenario dan bukti | [testing](Guidelines/testing.md) | domain terdampak |
| Rencana sampai rilis | [deployment](Guidelines/deployment.md) | database, operations |
| Pemantauan dan pemulihan | [operations](Guidelines/operations.md) | security |

Cocokkan ID kelompok dengan katalog melalui checklist.mjs. Jangan menyalin pustaka ke proyek. Ambil hanya informasi yang memengaruhi keputusan dan sebutkan pengecualian jika material.
