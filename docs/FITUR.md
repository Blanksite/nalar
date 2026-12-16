# Memeriksa klaim dan janji proyek di Nalar

Gunakan **Reality Check** untuk memeriksa apakah pertumbuhan yang terlihat di angka total juga terjadi di luar satu sumber dominan. Gunakan **Promise Tracker** untuk mencatat bukti bahwa proyek sudah mencapai tahap yang dijanjikan.

## Buka aplikasi lokal

Jalankan `npm start` dari folder proyek dengan Node.js 24 atau lebih baru. Biarkan terminal terbuka, lalu buka [http://127.0.0.1:4177](http://127.0.0.1:4177) di peramban. Tekan **Ctrl+C** di terminal untuk menghentikan server.

Aplikasi hanya tersedia di komputer ini. Pengambilan data terbaru dan pemeriksaan sumber publik memerlukan internet. Nalar memeriksa sumber atas permintaan, tanpa jadwal latar belakang. Semua tanggal memakai UTC. Hari baru dimulai pukul 07.00 WIB.

## Reality Check

Coba [data contoh](../examples/observations.json) hingga 15 Desember 2026. Nilai tugas selesai AgenC naik **79,3%**. Satu alamat pembuat menyumbang **90,2%** dari nilai terbaru. Saat alamat itu dikeluarkan dari kedua periode, nilai tugas turun **82,4%** dan jumlah tugas dari alamat lain turun dari 204 menjadi 13. Data ini belum mendukung klaim bahwa permintaan meluas.

| Proyek | Perbandingan | Pemeriksaan tambahan |
|---|---|---|
| [AgenC](https://api.agenc.ag/api/settlements?limit=500) | Dua periode 30 hari untuk tugas selesai dalam SOL. Hitung ulang tanpa alamat pembuat dengan nilai terbesar pada periode terbaru. | Jumlah tugas dari alamat lain harus bergerak searah dengan nilai total. |
| [Hylo](https://api.llama.fi/summary/fees/hylo?dataType=dailyFees), [Orca](https://api.llama.fi/summary/fees/orca?dataType=dailyFees), [Raydium](https://api.llama.fi/summary/fees/raydium?dataType=dailyFees) | Dua periode 7 hari untuk biaya protokol di Solana dalam USD dari DefiLlama. Keluarkan hari puncak terbaru dan hari yang sama sepekan sebelumnya. | Sedikitnya 4 dari 6 pasangan hari tersisa harus bergerak searah dengan total mingguan. |

**Lolos uji** berarti perubahan awal dan perubahan setelah pengecualian searah, besarnya masing-masing minimal 10%, dan pemeriksaan tambahan terpenuhi. **Klaim rapuh** berarti perubahan awal mencapai 10% tetapi salah satu syarat berikutnya gagal. **Perubahan kecil** berlaku jika perubahan awal kurang dari 10%. **Bukti belum cukup** berlaku bila data tidak lengkap atau salah satu nilai pembanding nol.

Indeks AgenC memuat hingga 500 penyelesaian terbaru. Satu alamat bisa mewakili beberapa orang, dan satu orang bisa memakai beberapa alamat. Hari puncak juga bisa memuat aktivitas sah. Ambang ini membantu memilih klaim yang perlu ditinjau. Penyebab perubahan dan adopsi pengguna perlu diperiksa terpisah. Lihat [metode lengkap](METODE.md).

### Jalankan dari terminal

| Perintah | Hasil |
|---|---|
| `npm run reality` | Laporan Markdown empat proyek dari data contoh, tanpa internet. |
| `npm run reality -- --live agenc hylo` | Laporan AgenC dan Hylo hingga hari UTC terakhir yang selesai. Mode langsung mengambil keempat sumber, lalu menyaring laporan. |

## Promise Tracker

1. Catat satu janji spesifik, nama proyek, tautan HTTPS pengumuman, tanggal pengumuman, dan tahap yang ingin dibuktikan. Isi tenggat hanya jika ada target waktu.
2. Untuk mencari petunjuk, tambahkan repositori GitHub seperti `anza-xyz/agave` dengan nomor PR atau tag rilis, atau masukkan ID program Solana. Jalankan pemeriksaan sumber.
3. Baca temuan dan periksa kaitannya dengan janji. Catat bukti yang relevan dengan tautan, tanggal peristiwa, tahap, judul, dan penjelasan. Temuan API saja tidak mengubah status target.

| Tahap | Cara menilai bukti |
|---|---|
| PR digabung | GitHub mengonfirmasi perubahan masuk ke repositori. Periksa cakupan kodenya. |
| Rilis | Periksa catatan versi dan apakah rilis masih berupa prarilis. |
| Mainnet | Cari konfirmasi aktivasi fitur. RPC hanya memeriksa apakah program dapat dijalankan saat pengecekan. |
| Penggunaan fitur | Telusuri instruksi transaksi yang relevan. Dari maksimal 20 transaksi terbaru, transaksi sukses yang mencantumkan alamat program belum membuktikan fitur dipakai. |

Contoh [Alpenglow](../examples/promises.json) membedakan [PR pendukung](https://github.com/anza-xyz/agave/pull/15657), [rilis Agave](https://github.com/anza-xyz/agave/releases/tag/v4.3.2), dan [aktivasi Votor](https://solana.com/upgrades/alpenglow). Aktivasi Votor tidak membuktikan bahwa Rotor sudah aktif. Pantau keduanya secara terpisah.

Status mengikuti bukti aktif paling awal **pada tahap yang ditargetkan**.

- **Ada bukti target** berarti bukti tercatat tanpa tenggat atau bertanggal paling lambat pada hari tenggat. Tanggal yang lebih lambat menghasilkan status **Bukti setelah target**.
- Tanpa bukti yang sesuai, statusnya **Dalam pantauan**, **Target hari ini**, atau **Target terlewat** sesuai tanggal. Tenggat yang lewat belum membuktikan kegagalan proyek. Bukti mungkin belum tercatat.

Tarik bukti manual yang keliru agar status dihitung ulang. Perubahan tersimpan di `.nalar/promises.json` yang diabaikan Git. Simpan salinan berkas ini jika ingin memindahkan catatan ke komputer lain.
