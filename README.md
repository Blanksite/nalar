# <img src="assets/nalar.png" width="52" alt="Wajah kancil"> Nalar

**Kalimat mana dari laporan Solana kemarin yang perlu direvisi hari ini?**

Nalar memeriksa ulang klaim pertumbuhan untuk penulis riset dan pengelola komunitas. Setiap laporan memuat perubahan angka, hasil saat satu faktor dominan dikeluarkan, dan ambang yang bisa diperiksa saat data berikutnya masuk.

[Panduan aplikasi](docs/FITUR.md) · [Contoh laporan](examples/HARIAN.md) · [Perbandingan Nansen dan Surf](docs/PESAING.md) · [Simulasi 28 hari](examples/REPLAY.md) · [Cara menghitung](docs/METODE.md)

## Dua cara memeriksa proyek

**Reality Check** menguji apakah perubahan masih bertahan setelah satu faktor dominan dikeluarkan. Buka grafik Hylo, AgenC, Orca atau Raydium, lihat sebaran aktivitas dan unduh laporan bersumber. Aplikasi mulai dengan data contoh. Pilih **Perbarui data** untuk mengambil data publik terbaru.

**Promise Tracker** mencatat janji, tenggat, dan bukti dari pengumuman hingga penggunaan fitur. Buka contoh Votor dan pilih **Periksa sumber** untuk mengecek PR dan rilis GitHub. Untuk proyek lain, masukkan tautan pengumuman dan tentukan bukti target. Periksa sumber GitHub atau program Solana dari **Atur sumber**. Catat bukti yang sesuai setelah meninjau kaitannya dengan janji. Catatan pribadi disimpan lokal dan dapat diekspor.

![Reality Check di Nalar dengan data contoh Hylo](docs/reality-check.png)

<details>
<summary>Lihat Promise Tracker</summary>

![Promise Tracker menampilkan tahapan bukti Votor](docs/promise-tracker.png)

</details>

## Satu contoh

> **Draf awal**
>
> Permintaan AgenC makin luas karena nilai tugas yang selesai naik 79%.
>
> **Usulan revisi**
>
> Selama 30 hari hingga 15 Desember 2026, nilai tugas selesai naik 79,3%. Satu alamat pembuat menyumbang 90,2% dari nilai tersebut. Mengeluarkan alamat yang sama dari kedua periode mengubah hasil menjadi penurunan 82,4%. Jumlah alamat pembuat turun dari 10 menjadi 7. Bukti bahwa permintaan meluas masih kurang.

[Sumber AgenC](https://api.agenc.ag/api/settlements?limit=500) · [Salinan data untuk mengulang angka](examples/observations.json)

## Coba dalam satu menit

Butuh Node.js 24 atau lebih baru. Tidak perlu memasang paket, menautkan wallet, atau memiliki API key.

```sh
git clone https://github.com/Blanksite/nalar.git
cd nalar
npm start
```

Buka [Reality Check](http://127.0.0.1:4177/#reality) atau [Promise Tracker](http://127.0.0.1:4177/#promises). Gunakan Ctrl+C untuk menghentikan server. Untuk memakai port lain, atur variabel lingkungan `PORT`. Jalankan satu server per direktori data.

| Perintah | Hasil |
|---|---|
| `npm start` | Antarmuka lokal di browser. |
| `npm run reality` | Reality Check dari contoh lokal. Tambahkan `-- --live` untuk data terbaru. |
| `npm run demo` | Laporan dari data contoh 16 Desember 2026, tanpa internet. |
| `npm run replay` | Simulasi 112 pemeriksaan pada 4 proyek selama 28 hari. |
| `npm run brief` | Laporan terbaru memakai API publik AgenC dan DefiLlama. |
| `npm run brief -- agenc hylo` | Tampilkan dua proyek pilihan. Pilihan lain adalah `orca` dan `raydium`. |
| `npm test` | Jalankan pengujian lokal, termasuk perhitungan ulang contoh. |

Mode langsung menyimpan laporan Markdown dan data JSON di `.nalar/history/` yang diabaikan Git. Setiap eksekusi menulis berkas baru. Tanggal laporan mengikuti hari UTC terakhir yang sudah lengkap. Jalankan lagi setelah data hari berikutnya tersedia untuk memeriksa ambang sebelumnya. Kode keluar 2 berarti ada proyek pilihan dengan data yang belum lengkap. Semua data contoh berasal dari pembacaan API publik. Pengenal pembuat tugas diganti dengan alias di contoh.

## Pakai Nalar sebagai editor di GitHub Copilot

[Profil agen Nalar](.github/agents/nalar.agent.md) bersifat opsional dan hanya diberi alat baca serta pencarian berkas. Di klien yang mendukung [agen kustom GitHub Copilot](https://docs.github.com/en/copilot/reference/custom-agents-configuration), pilih **Nalar** secara manual. Berikan draf dan laporan yang ingin diperiksa. Contoh permintaan untuk data historis berikut bisa langsung dicoba.

> Gunakan examples/HARIAN.md. Periksa kalimat “Lonjakan biaya Hylo membuktikan adopsi merata sepanjang minggu.” Sebutkan bukti yang melemahkan kalimat itu, lalu tulis revisi dua kalimat untuk Telegram.

Untuk pemeriksaan terkini, berikan hasil `npm run brief`. Agen tidak menjalankan terminal atau mengirim pesan. Periksa isi laporan sebelum membagikannya dengan layanan AI. Akses Copilot bergantung pada akun dan pengaturan klien. Perhitungan CLI dapat dijalankan sepenuhnya tanpa model AI.

## Apa yang sudah diuji?

[Simulasi 28 hari](examples/REPLAY.md) menemukan 27 perubahan label, dengan 5 prioritas pada 4 hari. Sampel terpilih ini menjelaskan mengapa kami menguji kegunaan pemeriksaan sebelum publikasi. Belum ada bukti retensi pelanggan.

- [Riset pasar Solana dan AgenC](RISET-SOLANA.md)
- [Perbandingan pesaing dan celah produk](docs/PESAING.md)
- [Rancangan uji kebiasaan selama 14 hari](docs/UJI-PENGGUNA.md)
- [Metode, keterbatasan, dan penanganan kegagalan data](docs/METODE.md)

Versi ini memakai aturan transparan untuk dua jenis metrik. Belum ada pemantauan latar belakang, penarikan postingan X, pengiriman Telegram, maupun transaksi dana. Data terindeks dapat berubah. Kesimpulan berbasis konsentrasi perlu diperiksa lebih lanjut sebelum dipakai sebagai klaim tentang adopsi.

[Ikon kancil](assets/README.md) · [Lisensi Plus Jakarta Sans](web/OFL.txt)
