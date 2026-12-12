# Operations

Contoh ilustratif untuk Ruang Belajar. Belum ada pengukuran produksi.

## Kesehatan layanan

Ukur persentase pengiriman jawaban yang berhasil dan latensi persentil ke-95. Tinjau tren mingguan, biaya per latihan dan kapasitas antrean.

## Saat insiden
```mermaid
flowchart LR
A[Alert] --> B[Konfirmasi dampak] --> C[Pulihkan layanan] --> D[Periksa hasil] --> E[Catat tindak lanjut]
```

Pemilik layanan memeriksa kehilangan jawaban. Uji pemulihan cadangan pada lingkungan terisolasi, catat waktu pulih dan selisih data. Bandingkan dengan RTO dan RPO yang disepakati. Simpan bukti di [Validation](validation.md).
