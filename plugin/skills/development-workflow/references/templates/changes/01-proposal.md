# Judul perubahan

## Peta layar

~~~mermaid
flowchart TD
  A["Produk · Perlu definisi"]:::unknown --> B["Pengguna · To do"]:::todo
  A --> C["Pengelola · To do"]:::todo
  B -.-> D["Hasil · Perlu definisi"]:::unknown
  C -.-> D
  classDef unknown fill:#f0e5f7,stroke:#88639c,color:#17202a
  classDef todo fill:#ebedf2,stroke:#717989,color:#17202a
~~~

Garis penuh menunjukkan alur yang direncanakan. Garis putus-putus menunjukkan hubungan yang masih perlu dikonfirmasi. Ganti contoh dengan layar, peran dan status yang didukung bukti. Tambahkan hierarki bila ada beberapa program.

## Proses backend

~~~mermaid
flowchart TD
  A["Masukan · To do"]:::todo --> B["Periksa akses dan data · To do"]:::todo
  B -->|Valid| C["Proses · To do"]:::todo
  B -->|Tidak valid| D["Pesan kesalahan · To do"]:::todo
  C --> E["Hasil · To do"]:::todo
  classDef todo fill:#ebedf2,stroke:#717989,color:#17202a
~~~

## Masalah dan tujuan

Jelaskan perilaku saat ini, bukti diagnosis, pengguna terdampak, tujuan dan batas lingkup.

## Kebutuhan dan kriteria penerimaan

Tautkan ID kebutuhan ke perilaku terukur, termasuk kondisi gagal dan hak akses.

## Analisis dampak

Tautkan fitur, target, layar, modul bersama, API, data dan tes yang terpengaruh. Catat risiko, asumsi serta hal yang belum pasti.

[Rencana pengerjaan](02-plan.md)
