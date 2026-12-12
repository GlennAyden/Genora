---
tags: [academic-writing, panduan]
jenis: panduan
---

# Versioning tulisan

Setiap outline dan draf memiliki revisi sendiri. Audit menunjuk revisi draf yang benar-benar diperiksa. Aturan minor/major berikut adalah preferensi kerja akademik pengguna, bukan standar wajib kampus atau penerbit.

## File kerja

```text
proyek-penulisan/
  brief.md
  outline.md
  bagian-03.md
  audits/
    A001.md
    A002.md
  snapshots/                 ← opsional untuk versi yang diserahkan
```

Lokasi mengikuti proyek yang dipilih; jangan menggandakan draf yang sudah memiliki sumber utama. Folder contoh ini tidak dibuat otomatis oleh panduan.

## Metadata outline atau draf

```yaml
---
document_id: bagian-03
revision: 1
updated: YYYY-MM-DD
status: draft
---
```

Naikkan revisi per putaran perubahan bermakna pada isi/struktur, bukan per kalimat. Gunakan status draft / diaudit / direvisi / siap diserahkan; status tersebut tidak menggantikan bukti atau otorisasi publikasi. Koreksi kecil tetap disimpan dalam riwayat file.

## Acuan audit

```yaml
---
audit_id: A002
target: bagian-03.md
target_revision: 3
target_history_ref: null
updated: YYYY-MM-DD
---
```

Isi target_history_ref dengan commit atau snapshot yang memuat tepat isi yang diaudit. Nomor revisi dan tanggal saja tidak cukup untuk merekonstruksi tulisan lama. Jika belum memakai Git, simpan snapshot sebelum menimpa draf yang telah diaudit. Sertakan perubahan lokal jika commit dasar belum memuatnya.

Contoh ilustratif: A002 memeriksa draf revisi 3; perbaikannya menghasilkan revisi 4. Periksa ulang revisi 4 dan catat hasil pada audit berikutnya atau bagian pemeriksaan ulang yang menyebut revisi 4. Jangan mengganti target audit lama seolah sejak awal memeriksa revisi 4.

## Revisi minor dan major

- **Minor:** perbaikan diksi, kalimat, paragraf, sitasi atau isi yang tidak mengubah heading/subheading maupun struktur. Sunting langsung file versi terakhir; jangan otomatis membuat dokumen versi baru.
- **Major:** perubahan heading/subheading atau struktur, termasuk penamaan, penambahan, penghapusan, pemecahan, penggabungan dan perubahan urutan. Simpan sebagai dokumen versi baru, pertahankan versi sebelumnya dan perbarui penunjuk aktif bila ada.

Gunakan pola nama/nomor yang sudah berlaku pada proyek; jangan memaksakan nomor atau nama bab tesis tertentu. Jika belum ada, gunakan urutan versi sederhana yang konsisten. Instruksi eksplisit pengguna atau ketentuan wajib proyek yang berbeda perlu diperhatikan dan konflik material diklarifikasi.

Versi dokumen/file berbeda dari metadata revision. Edit minor yang mengubah isi secara bermakna boleh menaikkan revision pada file yang sama; koreksi ejaan kecil cukup tercatat dalam riwayat. Jangan mengubah struktur hanya untuk membenarkan versi baru, atau menahan revisi material hanya karena file tetap sama.

## Riwayat, snapshot dan penyerahan

Sebelum menimpa isi yang sudah diaudit, pastikan versi tepatnya bisa diperoleh dari Git atau snapshot. Snapshot bukti tidak menjadikan setiap edit minor sebagai versi dokumen baru dan tidak otomatis mengganti penunjuk aktif. Identitas audit tetap mengacu pada isi yang benar-benar diperiksa.

Untuk major, nama misalnya bagian-03-v002.md mengikuti konvensi proyek; versi sebelumnya tetap tersedia. Hindari nama final-baru-final. Jika pengguna secara eksplisit meminta setiap versi sebagai file terpisah, ikuti permintaan itu dan pertahankan satu penunjuk versi aktif.

Simpan alasan perubahan penting pada catatan proyek/audit, bukan di narasi bab; jangan salin seluruh diff. Versi tulisan dan versi aplikasi development adalah hal berbeda.

[Indeks](<00 - Indeks dan Alur Penulisan.md>)
