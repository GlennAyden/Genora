---
tags: [room, rancangan, konteks]
jenis: rancangan
status: belum-diterapkan
---
> **Referensi format 1.x.** Untuk 2.3 gunakan [enam domain dan tiga dokumen perubahan](../Studio.md) serta [protokol aktif](../Context.md). Jumlah dokumen dan lokasi bukti lama hanya berlaku untuk proyek 1.x.


# Template INDEX untuk .room

Draf isi .room/INDEX.md. Simpan sebagai note rancangan dahulu. Contoh tautan relatif di dalam blok belum menunjuk proyek nyata; ganti saat penerapan.

```markdown
# Peta proyek

Tujuan: [satu atau dua kalimat].
Petunjuk: pilih sumber sesuai tugas; tidak perlu membaca semuanya.

## Sumber sistem
| Dokumen | Sumber |
|---|---|
| 01 Brief | [Brief](system/01-brief.md) |
| 02 Riset | [Riset](system/02-research.md) |
| 03 Scope | [Scope](system/03-scope.md) |
| 04 Kebutuhan | [Kebutuhan](system/04-requirements.md) |
| 05 Sitemap dan alur | [Sitemap dan alur](system/05-flows.md) |
| 06 Arsitektur | [Arsitektur](system/06-architecture.md) |
| 07 Izin dan keamanan | [Izin dan keamanan](system/07-access.md) |
| 08 Data | [Data](system/08-data.md) |
| 09 API dan integrasi | [API dan integrasi](system/09-api.md) |
| 10 UX dan UI | [UX dan UI](system/10-ui.md) |
| 11 Konten | [Konten](system/11-content.md) |
| 12 Validasi | [Validasi](system/12-validation.md) |
| 13 Roadmap | [Roadmap](system/13-roadmap.md) |
| 14 Operasional | [Operasional](system/14-operations.md) |

## Pekerjaan aktif
| Perubahan | Brief dan status utama | Rencana/task |
|---|---|---|
| CHG-001 — [nama] | [Brief](changes/CHG-001-nama/01-brief.md) | [Task](changes/CHG-001-nama/05-plan.md#t01) |

## Memilih bukti
Buka catatan validasi perubahan terkait ketika menguji atau memperbaiki.
Status utama berada pada brief; langkah berikutnya ada pada task.
Riwayat perubahan lama dibaca hanya jika dibutuhkan.
```

Inisiasi baru memakai ID 01 → 02 → 03 → 04 → (05 ↔ 06) → 07 → 08 → 09 → 10 → 11 → 12 → 13 → 14 sesuai [panduan](<../Dokumentasi Awal/00 - Panduan Dokumentasi Awal.md>). ID lama dapat ditelusuri melalui [peta migrasi](<../Migrasi/01 - Peta ID Dokumentasi Awal.md>). Proyek existing mempertahankan konvensinya sampai migrasi diotorisasi; INDEX bukan bukti kelulusan review.

## Petunjuk pengisian

- Hapus baris pekerjaan aktif yang belum relevan. Pertahankan 14 entri dokumen awal; sesuaikan tautannya dengan file nyata, jangan menautkan file yang tidak ada.
- Jika sumber berada di docs atau direktori lain, tautkan sumber tersebut.
- Banyak perubahan dapat aktif bersamaan; jangan mengandalkan satu pointer global “task saat ini”.
- Gunakan heading stabil untuk ID task sehingga tautan tidak mudah putus.
- Tidak perlu kolom status duplikat atau log aktivitas di INDEX.
- Daftar historis terpisah baru dibuat ketika diperlukan.

[Kembali ke rancangan](<00 - Rancangan Room.md>)
