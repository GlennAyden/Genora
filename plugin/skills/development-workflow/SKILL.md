---
name: development-workflow
description: Gunakan untuk pengembangan aplikasi, perencanaan teknis, fitur, perbaikan bug, dan dokumentasi proyek dengan aturan Genora serta .room. Pertanyaan umum tidak memerlukan workflow penuh.
---

# Development workflow

## Versi 4.0.4 · alur adaptif

Desain baru wajib diawali peta layar dan layer seluruh kondisi, lalu tiga alternatif radikal. Setelah pilihan eksplisit, sisakan pilihan dan hapus dua alternatif terkelola sesuai Rules 05. Perbaikan cukup revisi langsung. Baca bagian [panduan](references/Studio.md) yang relevan saja. Untuk pertanyaan umum jawab langsung. Gunakan enam domain, enam standar dan [checklist terarah](references/Review.md) sesuai dampak. Gunakan struktur modular dan Proposal → Plan → Review pada proyek baru. Pertahankan format eksplisit pengguna dan proyek lama. Ketentuan jumlah dokumen dan lokasi bukti 1.x dalam referensi lama hanya berlaku bagi struktur lama. Gunakan aturan 01–07 sesuai tahap dengan pemetaan di panduan 4.0.4. Untuk frontend baru dan perubahan besar UI atau alur, buat atau perbarui kanvas lalu jalankan Studio lokal pada tahap review dan laporkan URL aktual. Untuk proyek existing, rekonstruksi peta berdasarkan kode dan bukti yang tersedia. Jangan menginisialisasi proyek, memigrasikan data, menerbitkan atau mengirim hasil tanpa otorisasi.

Terapkan [pedoman selektif](references/Guidelines.md) sesuai pekerjaan. Dari scripts/change-site gunakan node open.mjs guide list lalu guide <topik> [bagian] untuk mengambil bagian relevan saja. Saat menulis atau mengubah frontend, langsung catat serah terima per fitur sesuai Rules 01 dan [kontrak](references/Handoff.md). Sertakan rute UI, handler aktual, dependensi, mock, API, database, pemeriksaan kualitas dan rencana rilis sesuai dampak. Sebelum backend dan integrasi baca node open.mjs context studio "<folder>" handoff --screen ID dan verifikasi terhadap kode. Bedakan rencana, implementasi dan bukti. Jangan otomatis membangun layanan yang tidak diminta atau melakukan deployment.

Baca [protokol konteks](references/Context.md) per bagian bila diperlukan. Mulai dari task dan delta yang relevan. Perluas bila ada risiko, kontrak atau bukti belum jelas. Jangan muat katalog, demo atau kode generator untuk menjalankan Studio.

Dari scripts/change-site jalankan node open.mjs "<folder>" untuk Studio dengan sinkronisasi lokal otomatis selama server aktif. Untuk setiap proyek baru, Markdown wajib menjadi sumber utama secara default. Jika inisiasi diotorisasi, gunakan node open.mjs init "<proyek>/.room" "<nama>" pada folder .room yang belum ada. Jangan membuat studio.json. Simpan layar dan alur dalam satu blok genora-canvas di experience.md. Baca bagian Sumber Markdown di references/Studio.md untuk data domain, choose dan capture. Pertahankan sumber proyek lama tanpa migrasi otomatis. Gunakan node open.mjs context route "<folder>" "<topik>" --task ID --remember untuk konteks, node checklist.mjs --group Frontend --standards --compact untuk checklist terarah. Gunakan --delta hanya bila konteks sebelumnya masih tersedia. Laporkan URL aktual.
