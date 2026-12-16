# Nalar · 2026-12-15

**Pemutaran ulang data contoh.**
Data diambil 2026-12-16T06:05:29.530Z. Batas hari memakai UTC.

## Apa yang perlu ditinjau sebelum terbit?

Tidak ada perubahan prioritas baru pada perbandingan lengkap. Kesimpulan yang masih sensitif ditandai di tabel.

| Proyek | Perubahan awal | Setelah uji | Status |
|---|---:|---:|---|
| [AgenC](https://api.agenc.ag/api/settlements?limit=500) | +79,3% | -82,4% | kenaikan berbalik |
| [Hylo](https://api.llama.fi/summary/fees/hylo?dataType=dailyFees) | +2.792,1% | -68,5% | kenaikan berbalik |
| [Orca](https://api.llama.fi/summary/fees/orca?dataType=dailyFees) | -56,6% | -62,4% | turun setelah uji |
| [Raydium](https://api.llama.fi/summary/fees/raydium?dataType=dailyFees) | -34,4% | -35,3% | turun setelah uji |

Uji AgenC mengecualikan alamat pembuat tugas terbesar pada periode terkini dari kedua periode 30 hari. Uji biaya mengecualikan hari puncak terkini dan hari yang sama seminggu sebelumnya dari dua periode 7 hari.

## Angka yang perlu dicek berikutnya

Berapa nilai harian minimum pada 2026-12-16 agar total bergulir menyamai atau melampaui periode pembanding berikutnya? Ini hitungan aritmetika dari data yang tersedia. Revisi sumber dapat mengubah hasil.

| Proyek | Nilai yang masih masuk | Pembanding berikutnya | Minimum hari berikutnya |
|---|---:|---:|---:|
| AgenC | 1,83836 SOL | 1,02506 SOL | Sudah tercakup |
| Hylo | US$2.765.608 | US$97.106 | Sudah tercakup |
| Orca | US$611.301 | US$1.784.019 | US$1.172.718 |
| Raydium | US$1.204.503 | US$2.165.135 | US$960.632 |

## Bukti dan draf pembaruan

### AgenC · Pantau

> Hingga 2026-12-15, nilai tugas selesai untuk AgenC naik 79,3%. Jika dihitung tanpa alamat pembuat terbesar periode terbaru di kedua periode, nilainya turun 82,4%.

- Kemarin (2026-12-14) **kenaikan berbalik** dengan +80,7% → -81,8%. Kini **kenaikan berbalik**.
- Ambang kemarin (rekonstruksi) 0 SOL. Nilai pada 2026-12-15 sebesar 0 SOL. Ambang sudah tertutup oleh periode sebelumnya.
- Nilai awal 1,02506 SOL → 1,83836 SOL. Setelah uji 1,02506 SOL → 0,18026 SOL.
- Alamat terbesar menyumbang 90,2% dari nilai terkini (19 dari 32 tugas). Nilai alamat itu 0 SOL → 1,6581 SOL.
- Tugas 204 → 32. Alamat pembuat 10 → 7. Ada 0 alamat yang muncul di kedua periode.
- Periksa lagi apakah alamat lain kembali. Satu alamat belum tentu mewakili satu pelanggan. Aktivitas internal mungkin ikut terhitung.

[Sumber](https://api.agenc.ag/api/settlements?limit=500) · 2026-10-17 s.d. 2026-11-15 dibanding 2026-11-16 s.d. 2026-12-15 (UTC).

### Hylo · Pantau

> Hingga 2026-12-15, biaya protokol di Solana untuk Hylo naik 2.792,1%. Jika dihitung tanpa 2026-12-11 dan hari pembanding 2026-12-04, nilainya turun 68,5%.

- Kemarin (2026-12-14) **kenaikan berbalik** dengan +2.760,2% → -63,9%. Kini **kenaikan berbalik**.
- Ambang kemarin (rekonstruksi) US$0. Nilai pada 2026-12-15 sebesar US$2.468. Ambang sudah tertutup oleh periode sebelumnya.
- Nilai awal US$95.929 → US$2.774.349. Setelah uji US$71.323 → US$22.462.
- Puncak 2026-12-11 menyumbang 99,2% (US$2.751.887). Hari yang sama seminggu sebelumnya bernilai US$24.606.
- Periksa kembali saat puncak keluar dari periode terkini pada 2026-12-18. Biaya tidak mengukur jumlah pengguna unik.

[Sumber](https://api.llama.fi/summary/fees/hylo?dataType=dailyFees) · 2026-12-02 s.d. 2026-12-08 dibanding 2026-12-09 s.d. 2026-12-15 (UTC).

### Orca · Pantau

> Hingga 2026-12-15, biaya protokol di Solana untuk Orca turun 56,6%. Jika dihitung tanpa 2026-12-09 dan hari pembanding 2026-12-02, nilainya turun 62,4%.

- Kemarin (2026-12-14) **turun setelah uji** dengan -54,3% → -59,9%. Kini **turun setelah uji**.
- Ambang kemarin (rekonstruksi) US$1.108.166. Nilai pada 2026-12-15 sebesar US$104.733. Ambang belum tercapai.
- Nilai awal US$1.771.630 → US$768.197. Setelah uji US$1.627.123 → US$611.301.
- Puncak 2026-12-09 menyumbang 20,4% (US$156.896). Hari yang sama seminggu sebelumnya bernilai US$144.507.
- Periksa kembali saat puncak keluar dari periode terkini pada 2026-12-16. Biaya tidak mengukur jumlah pengguna unik.

[Sumber](https://api.llama.fi/summary/fees/orca?dataType=dailyFees) · 2026-12-02 s.d. 2026-12-08 dibanding 2026-12-09 s.d. 2026-12-15 (UTC).

### Raydium · Pantau

> Hingga 2026-12-15, biaya protokol di Solana untuk Raydium turun 34,4%. Jika dihitung tanpa 2026-12-09 dan hari pembanding 2026-12-02, nilainya turun 35,3%.

- Kemarin (2026-12-14) **turun setelah uji** dengan -37% → -38,4%. Kini **turun setelah uji**.
- Ambang kemarin (rekonstruksi) US$1.043.615. Nilai pada 2026-12-15 sebesar US$252.588. Ambang belum tercapai.
- Nilai awal US$2.297.962 → US$1.506.935. Setelah uji US$1.862.703 → US$1.204.503.
- Puncak 2026-12-09 menyumbang 20,1% (US$302.432). Hari yang sama seminggu sebelumnya bernilai US$435.259.
- Periksa kembali saat puncak keluar dari periode terkini pada 2026-12-16. Biaya tidak mengukur jumlah pengguna unik.

[Sumber](https://api.llama.fi/summary/fees/raydium?dataType=dailyFees) · 2026-12-02 s.d. 2026-12-08 dibanding 2026-12-09 s.d. 2026-12-15 (UTC).


Perbandingan kemarin dihitung ulang dari data saat ini. Koreksi memerlukan catatan lokal sebelumnya. Perubahan arah setelah pengecualian menunjukkan sensitivitas. Penyebabnya perlu diteliti terpisah.
