# Apa yang membuat orang membuka Nalar setiap hari?

**Riset produk, 16 Desember 2026** · [Contoh laporan](../examples/HARIAN.md) · [Simulasi 28 hari](../examples/REPLAY.md) · [Rancangan uji pengguna](UJI-PENGGUNA.md)

## Keputusan

Mulai dari penulis riset Solana dan admin komunitas Indonesia yang sudah menerbitkan pembaruan rutin. Tawarkan satu pekerjaan yang berulang sebelum mereka menekan tombol kirim.

> Dari tulisan saya kemarin, klaim mana yang masih bisa saya pertahankan hari ini? Kalau ada yang berubah, kalimat penggantinya apa dan mana buktinya?

Hasil yang dicari adalah draf pendek yang bisa disalin, dua perhitungan yang dapat diperiksa, serta angka yang perlu diuji saat data berikutnya masuk. Pengguna yang hanya ingin mengecek harga sesekali punya alasan lebih lemah untuk kembali. Segmen awal ini hipotesis, dan belum ada wawancara dengan pengguna Indonesia.

## Temuan yang mempersempit peluang

Saya membandingkan dokumentasi publik, contoh laporan, catatan rilis dan proyek komunitas. Saya tidak menguji akun berbayar atau melakukan survei representatif. Sebuah fitur bisa tersedia lewat integrasi atau perintah khusus walaupun tidak ditemukan di dokumentasi.

| Pekerjaan pengguna | Bukti di Nansen | Bukti di Surf | Implikasi bagi Nalar |
|---|---|---|---|
| Memeriksa unggahan viral | [Pemeriksaan tautan X](https://academy.nansen.ai/changelog/see-a-thesis-on-x-verify-it-in-seconds) tersedia sejak 15 Okt 2026. | [Research](https://asksurf.ai/products) mencocokkan sumber pasar, berita, dan on-chain. [Contoh Solana](https://asksurf.ai/pulse/en/solana-frontier-traders-liquidity-capture) sudah mempertanyakan lonjakan adopsi. | Fitur tempel tautan saja mudah digantikan. |
| Mendapat pembaruan pagi | [Nansen Pro](https://academy.nansen.ai/help/articles/9412804-nansen-pro) mendukung ringkasan harian khusus dan pembuatan alert. [Memori agen](https://academy.nansen.ai/changelog/nansen-agent-now-has-memory) menyimpan preferensi. | [Crypto Pulse](https://asksurf.ai/products) menyebut lebih dari 80 ringkasan AI sehari. [Studio](https://asksurf.ai/blog/en/introducing-surf-studio-and-agent-stack) mendukung laporan otomatis dan integrasi notifikasi. | Ringkasan terjadwal, bahasa lokal, dan Telegram berguna sebagai distribusi. Kemampuan itu sendiri lemah sebagai pembeda. |
| Melihat apakah aktivitas bertahan | [Chain God Mode](https://academy.nansen.ai/help/articles/1025513-chain-god-mode-101) membahas alamat aktif dan biaya. [Laporan NEAR](https://nansen.ai/post/near-q3-2026-report) mengaitkan rilis dan penggunaan. | [Studi Pantera × Surf](https://agents.asksurf.ai/prediction-market/case-study) menampilkan kelompok wallet, retensi, dan pembaruan harian. | Metrik retensi dan pemisahan insentif dari aktivitas sudah dipakai kompetitor. |
| Mengoreksi tulisan kemarin | [Nansen Pulse](https://github.com/eljunie1996-droid/nansen-pulse), proyek komunitas, menyimpan hipotesis aliran dana dan mengeceknya secara manual. [Then](https://github.com/winsznx/then) memeriksa klaim memakai label historis. | [Laporan awal Hylo](https://asksurf.ai/pulse/en/hylo-pause-hyusd-solana-venue-contagion) mencatat ketidakpastian awal. [CoinDesk](https://www.coindesk.com/business/2026/12/12/defi-protocol-collected-usd2-68-million-in-fees-as-a-hack-wiped-out-usd9-9-million-in-its-deposits) memuat bukti investigasi pada tanggal yang sama. Urutan jam publikasi belum dipastikan. | Celah yang perlu diuji ialah daftar kalimat milik pengguna yang terdampak, rekaman data lama, hitung ulang, lalu draf ralat untuk pembaca semula. Belum ditemukan bukti alur lengkap ini tersedia sebagai satu fitur siap pakai. |

**Batas teknis spesifik.** Dokumentasi Surf mencantumkan Solana pada [data pemegang token](https://platform.asksurf.ai/docs/data-api/token/holders). Solana belum tercantum pada daftar jaringan untuk [swap DEX](https://platform.asksurf.ai/docs/data-api/token/dex-trades) dan [pencarian transaksi menurut hash](https://platform.asksurf.ai/docs/data-api/onchain/tx) yang diperiksa. Batas ini hanya berlaku pada endpoint tersebut. Akses transaksi Solana langsung perlu diuji sebelum menjanjikan bukti hingga tingkat transaksi.

## Pesaing yang lebih dekat dari dugaan

- [NOP Intel](https://nopintel.com/crypto-token-watchlist-alerts) sudah menawarkan penyimpanan kondisi awal, jurnal keputusan dan peringatan ketika bukti berubah.
- [CryptoDetective](https://cryptodetective.ai/) sudah mengiklankan pemantauan proyek dan konteks perubahan terhadap hipotesis awal.
- [RWA Sonar](https://rwasonar.com/watch.html) memeriksa dokumen penerbit dan data on-chain. Produk ini membedakan kegagalan mengambil data dari kondisi tanpa perubahan.
- [Open Ledger Crypto](https://www.openledgercrypto.com/call-ledger) menilai ulang prediksi arah harga setelah 24 jam.

Karena itu, janji yang lebih tajam adalah **memeriksa ulang klaim pertumbuhan penggunaan produk Solana sebelum diterbitkan ulang**. Keunggulan jangka panjang baru mungkin terbentuk bila pengguna menyimpan klaim mereka, memperbaiki definisi metrik, dan menandai peringatan yang benar-benar mengubah tulisan. Akses ke data publik saja mudah ditiru.

## Seberapa kuat sinyal kebutuhan?

Dua komentar pada [diskusi CryptoMarkets](https://www.reddit.com/r/CryptoMarkets/comments/1xzaldm/is_there_any_website_which_compiles_all_relevant/) meminta penjelasan singkat tentang perubahan dan penggabungan berita yang menyalin sumber sama. [Diskusi CoinMarketCap](https://www.reddit.com/r/CoinMarketCap/comments/1ygcntp/diamond_notifications/) menunjukkan bahwa notifikasi promosi berulang membuat seorang pengguna menonaktifkan semuanya. Keluhan ini bersifat perorangan dan berasal dari produk lain. [Satu kompetisi kecil di make.fun](https://make.fun/bounty/u-cukimbekk-the-daily-solana-research-formula-6210d10f) meminta alur otomatis untuk riset harian Solana. Hadiah US$2 hanya memberi sinyal minat awal.

Belum ada bukti pengguna Nansen atau Surf akan berpindah, bahwa mereka membenci alert, atau bahwa mereka akan membayar Nalar. Uji yang tepat harus membandingkan waktu dan kualitas tulisan dengan alat yang sudah mereka pakai.

## Menguji hipotesis dengan data asli

Dua kasus dipilih karena menjanjikan, lalu Orca dan Raydium ditambahkan untuk melihat apakah uji selalu membalik arah. Data diambil 16 Desember 2026. Semua pembanding di bawah berakhir 15 Desember UTC dan bisa diulang dari [salinan lokal](../examples/observations.json).

| Proyek | Perubahan total | Setelah pengecualian | Kalimat yang bisa dipertahankan |
|---|---:|---:|---|
| [AgenC](https://api.agenc.ag/api/settlements?limit=500) | +79,3% | −82,4% | Satu alamat pembuat menyumbang 90,2% nilai terbaru. Belum ada bukti permintaan meluas. |
| [Hylo](https://api.llama.fi/summary/fees/hylo?dataType=dailyFees) | +2.792,1% | −68,5% | Satu hari menyumbang 99,2% biaya mingguan. Data perlu dibaca bersama kabar insiden. |
| [Orca](https://api.llama.fi/summary/fees/orca?dataType=dailyFees) | −56,6% | −62,4% | Penurunan tetap terlihat setelah hari puncak dipisahkan. |
| [Raydium](https://api.llama.fi/summary/fees/raydium?dataType=dailyFees) | −34,4% | −35,3% | Hasil relatif stabil terhadap uji hari puncak ini. |

Pada AgenC, kami mengeluarkan alamat dengan nilai penyelesaian terbesar periode terbaru dari kedua periode 30 hari. Pada tiga protokol lainnya, kami mengeluarkan hari puncak periode 7 hari terbaru dan hari yang sama seminggu sebelumnya. [Rincian perhitungan](METODE.md) menjelaskan potensi bias. Perubahan setelah pengecualian menguji ketergantungan pada satu komponen. Itu tidak membuktikan manipulasi, menghitung aktivitas organik, atau mengukur jumlah orang.

## Kejutan dari simulasi

[Hasil 18 November–15 Desember](../examples/REPLAY.md) menunjukkan 27 pergantian label dari 112 pemeriksaan, tetapi hanya 5 pemeriksaan masuk prioritas pada **4 dari 28 hari**. Empat proyek ini terlalu sedikit untuk menyimpulkan pola universal. Hasilnya cukup untuk menantang gagasan bahwa notifikasi saja akan membuat orang kembali setiap hari.

Percobaan pertama untuk 2–15 Desember melewatkan lonjakan Hylo tanggal 11 karena penurunan setelah pengecualian baru 6,3%. Setelah melihat hasilnya, kami menambahkan aturan konsentrasi ekstrem. Dalam rentang itu prioritas bertambah dari 3 menjadi 4. Pengecekan mundur 18 November–1 Desember memberi 1 prioritas. Jendela data beririsan dan aturan ikut disusun dari contoh, sehingga pengujian berikutnya perlu memakai data yang benar-benar baru.

**Pilihan produk.** Pisahkan dua kebutuhan. Orang yang menerbitkan riset setiap hari mendapat pemeriksaan terhadap tulisan sebelumnya dan draf siap sunting. Orang yang sekadar mengikuti proyek mendapat pembaruan ketika bukti material berubah. Ukur berapa kali draf dipakai atau klaim direvisi. Bila manfaatnya hanya muncul mingguan, ubah ritme layanan.
