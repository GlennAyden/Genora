# Serah terima per fitur

## Saat implementasi frontend
Mulai dari REQ dan ID layar. Periksa route nyata termasuk parameter, query, guard, handler dan adapter. Letakkan kontrak bertipe atau skema bersama pada lokasi yang mengikuti pola repo. Pisahkan adapter mock dan adapter nyata bila perlu. Tautkan path dan simbolnya dari Engineering. Jangan menyisipkan spesifikasi panjang di komentar komponen, menyalin lockfile atau membuat endpoint fiktif. Jika belum ada kode, sebutkan sebagai rencana.

Catat stack backend yang ada atau usulan beserta alasan, penyimpanan, dependensi runtime dan layanan eksternal, sumber versi serta nama konfigurasi tanpa nilai. Rujuk kontrak operasi dan tambahkan perilaku cache, retry, pembatalan dan hasil UI jika relevan. Tentukan apa yang diperlukan untuk melanjutkan. Route UI berbeda dari endpoint API. Untuk operasi di layar yang sama gunakan operations tanpa to. Untuk tindakan berpindah layar cocokkan actions ke to dan label Experience. Gunakan navigation untuk navigasi saja, local untuk penyimpanan lokal, mock untuk simulasi, planned untuk usulan dan api untuk adapter API. Status api tidak membuktikan koneksi berhasil.

Ikuti [standar antarmuka](../../../standards/08-api-database/standard.md) untuk kebutuhan tiap jenis operasi dan [standar bukti](../../../standards/10-evidence/standard.md) untuk cakupan pemeriksaan.

Untuk [alur desain baru](<Rules/05 - Desain Visual dan Audit UI.md>), periksa [acuan per layar dan revisi prototipe yang disetujui](../../studio-content/references/Selection.md#implementasi-dan-pembandingan). Pastikan pengguna telah mengizinkan lingkup implementasi. Gunakan kembali komponen dan perilaku yang layak. Pertahankan revisi prototipe agar dapat ditinjau ulang. Ganti data uji melalui adapter produksi sesuai kebutuhan fitur. Periksa autentikasi, otorisasi, aturan bisnis, validasi masukan, API, persistensi serta penanganan kegagalan yang berlaku. Persetujuan prototipe tidak memberi izin rilis, migrasi atau akses produksi.

## Pemetaan v1

Gunakan [pemetaan Studio Content](../../studio-content/references/Model.md) untuk menghubungkan `bindings` ke layar dan aksi, serta `endpoints` ke layanan, entitas, fitur dan kriteria. Baca `node open.mjs content lookup "<folder>" API-001` dan periksa kode terkait. Pertahankan operasi tanpa UI seperti job, CLI dan event. Periksa kasus uji serta bukti per lingkungan. Isi kebutuhan penyimpanan hanya bila relevan dengan proyek.

Rujuk [pemetaan berbasis tujuan](../../studio-content/references/Import.md#pemetaan-berbasis-tujuan) ketika menghubungkan aksi, kontrak dan bukti. Pemeriksaan statis tambahan bersifat opsional.

## Contoh ilustratif untuk integrasi berdasarkan layar pada proyek lama
Proyek catatan bersama berikut hanya contoh format. Gunakan data repositori sebenarnya. Di experience.md, layar create pada /baru memiliki aksi Simpan menuju detail. Tambahkan properti ke blok genora-data pemilik yang sudah ada. Jangan menggandakan properti. Teks contoh di bawah bukan bukti pengujian.

engineering.md

~~~genora-data
{
 "architecture":{"backend":"Usulan layanan HTTP yang sudah dipakai proyek","database":"Usulan PostgreSQL","dependencies":"Lihat package.json, lockfile dan adapter identitas","config":"Nama variabel API_BASE_URL","decisions":"Kebijakan retensi belum dipilih"},
 "integrations":{"create":{"source":"src/routes/new.tsx","actions":[{"label":"Simpan","to":"detail","kind":"mock","handler":"src/notes.ts#saveNote","api":"Usulan POST /notes","service":"Usulan NotesService.create","contract":"Usulan CreateNote → 201 Note, lihat kontrak fitur","data":"notes, judul wajib, versi awal 1","access":"Pemilik dari sesi","errors":"422 per bidang, pertahankan draf saat gagal","pending":"Ganti adapter mock setelah kontrak disepakati"}],"operations":[{"label":"Simpan draf","kind":"local","handler":"saveDraft","data":"IndexedDB drafts","errors":"Kuota penuh, pertahankan teks"}]}},
 "persistence":{"schema":"ERD notes → users, lihat skema","constraints":"Pemilik wajib, judul tidak kosong","queries":"Daftar per pemilik dan waktu","migration":"Tambahkan tabel sebelum endpoint","restore":"Pulihkan salinan uji dan cocokkan jumlah baris"}
}
~~~

validation.md

~~~genora-data
{"quality":{"conventions":"Rujuk aturan repo dan konfigurasi lint","commands":"Belum diperiksa","coverage":"Unit adapter, kontrak, akses dan E2E simpan","evidence":"Belum diuji"}}
~~~

delivery.md

~~~genora-data
{"release":{"target":"Staging yang disetujui","build":"Rujuk skrip build dan versi artefak","configuration":"Rujuk nama konfigurasi di Engineering","pipeline":"Rujuk workflow CI","sequence":"Skema kompatibel → API → UI","smoke":"Buat dan baca ulang data sintetis","rollback":"Kembalikan versi aplikasi yang kompatibel, pertahankan data"}}
~~~

operations.md

~~~genora-data
{"recovery":{"health":"Kegagalan simpan dan latensi","alerts":"Pemilik layanan catatan","runbook":"Rujuk prosedur pemulihan di Operations"}}
~~~

## Ketika diminta membangun backend
Baca node open.mjs context studio "<folder>" handoff --screen create. Baca satu bagian proyek dengan handoff persistence, quality, release atau recovery. Bandingkan dokumen dengan route dan handler, lockfile, schema, migrasi, konfigurasi CI dan lingkungan. Jika belum dipetakan, rekonstruksi dari sumber yang valid. Konfirmasi keputusan material yang tidak bisa disimpulkan. Jangan membuat API untuk navigation atau local tanpa kebutuhan baru.

Untuk scope yang diminta, sepakati kontrak, bangun penyimpanan dan migrasi kompatibel, layanan dan middleware, lalu ganti mock dan periksa konsumen. Selesaikan semua langkah implementasi sebelum batch validasi. Periksa perilaku di UI, respons, persistensi setelah reload, pembatasan antar akun dan pemulihan. Tautkan proof ke bukti Validation dan catat batas simulasi. Dokumen, kelengkapan kolom atau screenshot saja tidak membuktikan layanan terhubung. Jangan mengeksekusi rilis atau migrasi produksi tanpa otorisasi.

## Proporsi
Untuk perubahan visual murni, cukup pastikan kontrak tidak berubah. Gunakan alasan singkat untuk bagian yang tidak berlaku. Perbarui informasi saat berubah, tanpa mengulang rincian yang sudah tersedia pada sumber pemilik.
