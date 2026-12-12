---
tags: [room, rancangan, konteks]
jenis: rancangan
status: belum-diterapkan
---
> **Referensi format 1.x.** Untuk 2.3 gunakan [enam domain dan tiga dokumen perubahan](../Studio.md) serta [protokol aktif](../Context.md). Jumlah dokumen dan lokasi bukti lama hanya berlaku untuk proyek 1.x.


# Template instruksi proyek

**Draf teks untuk AGENTS.md proyek.** Nama catatan ini sengaja bukan AGENTS.md agar tidak dianggap instruksi aktif. Belum ada file yang dipasang ke proyek.

Gunakan sebagai tambahan yang digabung dengan instruksi proyek yang sudah ada, bukan menimpanya. Ganti placeholder dan pastikan referensi dapat diakses dari host proyek. Jangan menyalin seluruh rules ke template ini.

```markdown
# Panduan proyek

## Batas penting
- [Tujuan singkat proyek dan batas data/lingkungan yang harus dijaga.]
- [Perintah setup atau rujukan ke README yang benar.]
- [Ketentuan otorisasi dan safeguard proyek.]

## Memilih konteks
- Jika perlu orientasi, baca .room/INDEX.md, lalu pilih perubahan/task terkait.
- Jangan membaca seluruh .room, riwayat, contoh, atau log secara otomatis.
- Baca kebutuhan, kontrak, dan kode yang relevan sebelum mengubahnya.
- Gunakan kembali konteks yang masih berlaku; baca ulang jika sumber berubah,
  konteks tidak tersedia, atau ditemukan ketidakpastian.
- Jika sumber tidak dapat diakses atau keputusan material belum jelas,
  tanyakan bagian yang diperlukan dan lanjutkan pekerjaan independen.

## Workflow
- Dokumentasi awal: 14 dokumen terpisah; baca tiap template sebelum mengisinya.
- Rujukan workflow: [lokasi sumber dan versi tetap yang dapat diakses].
- Muat aturan sesuai tahap; klasifikasi dan isian mengikuti panduan perubahan.
- Selesaikan seluruh step task sebelum batch testing; perbaiki seluruh
  kegagalan yang dapat ditangani sebelum batch ulang.
- Detail pengujian, delegasi, dan desain mengikuti sumber aturan terkait.
- Protokol baca/pembaruan: [rujukan panduan konteks yang dapat diakses].

## Pemeliharaan konteks
- Catat status utama di brief, task di rencana, bukti di validasi.
- INDEX hanya menyimpan penunjuk, bukan salinan semua status.
- Perbarui pada akhir task/batch, keputusan material, atau serah terima.
- Dokumentasi sistem existing tetap menjadi sumber bila masih berlaku.
```

Target awal sekitar 20–40 baris adalah pedoman penulisan, bukan batas keras. Batas keselamatan dan instruksi penting tidak dibuang hanya demi mengejar panjang tertentu.

Mekanisme pemuatan resmi: [AGENTS.md](https://learn.chatgpt.com/docs/agent-configuration/agents-md). Path .room adalah konvensi rancangan kita; akses file harus diverifikasi ketika nanti diterapkan.

[Kembali ke rancangan](<00 - Rancangan Room.md>)
