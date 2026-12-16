# Proyek Solana ini benar-benar tumbuh?

**Catatan riset produk · 16 Desember 2026 · Nalar, nama sementara**

Usulan saya adalah menguji agen yang memeriksa klaim pertumbuhan proyek Solana. Pengguna mengirim tautan pengumuman atau nama proyek. Agen menunjukkan metrik yang naik, siapa yang menyumbang kenaikan, dan bukti yang masih kurang. Jika pengguna memasukkan proyek ke daftar pantauan, agen memberi kabar saat kesimpulan berubah.

## Contoh jawaban untuk komunitas

> **AgenC · Apakah permintaannya makin luas?** Nilai tugas selesai naik 79%, tetapi jumlah tugas turun 84%. Satu alamat pembuat tugas menyumbang 90% dari nilai periode terbaru. Data mendukung adanya tugas bernilai lebih besar. Bukti bahwa lebih banyak pelanggan datang masih lemah.

Saya menghitung ulang dua periode penuh dari [500 penyelesaian tugas terbaru di API AgenC](https://api.agenc.ag/api/settlements?limit=500) pada 16 Desember 2026. Keduanya memakai batas hari UTC.

| Indikator | 17 Okt–15 Nov | 16 Nov–15 Des |
|---|---:|---:|
| Tugas selesai dengan ID unik | 204 | 32 |
| Alamat pembuat tugas yang berbeda | 10 | 7 |
| Nilai penyelesaian yang tercatat | 1,0251 SOL | 1,8384 SOL |
| Median per tugas | 0,005 SOL | 0,010 SOL |
| Porsi nilai dari alamat terbesar di tiap periode | 21,95% | 90,19% |

**Apa yang menjelaskan perubahan?** Pada periode kedua, satu alamat membuat 19 dari 32 tugas senilai total 1,6581 SOL. Enam alamat lainnya menyumbang sekitar 0,1803 SOL. Konsentrasi ini membuat total sangat peka terhadap keputusan satu pembuat tugas. Pelanggan besar yang kembali, perubahan jenis pekerjaan, atau pengujian internal sama-sama layak diperiksa.

**Apa yang belum terbukti?** Satu alamat tidak selalu mewakili satu pelanggan. Riwayat ini tidak mengidentifikasi seluruh transaksi internal. Nilai penyelesaian bukan pendapatan platform. [Dokumentasi API AgenC](https://agenc.ag/docs/api) membedakan riwayat penyelesaian dari umpan aktivitas yang dapat memberi tanda transaksi internal. Data ini belum cukup untuk menyimpulkan manipulasi atau menghitung permintaan organik.

**Cara memeriksa ulang.** Respons memakai indeks dengan status `indexed`. Entri tertua pada saat pengecekan berasal dari 5 Juli 2026. Saya mengelompokkan `settledAtUnix` mulai 17 Oktober, 16 November, dan 16 Desember pukul 00.00 UTC dengan batas akhir eksklusif. Setiap baris dalam kedua rentang punya `pda` dan `settleSignature` unik, dan semua `rewardMint` kosong. Total masing-masing periode adalah 1.025.062.593 dan 1.838.362.116 lamport, dengan 1 miliar lamport per SOL. Porsi terbesar dihitung dengan menjumlahkan nilai per `creator`, lalu membagi nilai terbesar dengan total periode. Endpoint bergulir dan dapat kehilangan baris lama.

## Mana yang ramai pada Desember 2026?

| Sinyal | Bukti | Cara membacanya |
|---|---|---|
| Pengembang membangun agen berbasis data | Hackathon [Long Tail di Solana, 1–15 Desember](https://superteam.fun/earn/hackathon/long-tail/) mencatat [1.056 kiriman AI Agents](https://superteam.fun/earn/listing/long-tail-ai-agents-with-coingecko-data/), [907 analitik](https://superteam.fun/earn/listing/long-tail-analytics-data-and-media-with-coingecko-data), [838 perdagangan](https://superteam.fun/earn/listing/long-tail-trading-and-financial-markets-with-coingecko-data/), [777 aplikasi konsumen](https://superteam.fun/earn/listing/long-tail-consumer-apps-with-coingecko-data/) dan [430 aplikasi Seeker](https://superteam.fun/earn/listing/long-tail-seeker-mobile-apps-with-coingecko-data). | Kategori agen menduduki urutan pertama di acara ini. Hadiah memengaruhi minat pengembang. Jumlah pengguna aktif atau pelanggan berbayar tidak diukur. |
| Bot Telegram digunakan untuk perdagangan | [DefiLlama](https://defillama.com/protocol/trojan) mencatat volume transaksi Trojan di Solana sekitar US$28,21 juta dalam 30 hari saat diperiksa. | Ada aktivitas lewat Telegram. Volume transaksi tidak mengukur keuntungan, jumlah pengguna, atau tingkat otonomi AI. |
| Agen membayar akses data | [Solana Foundation](https://solana.com/news/payments-on-solana-september-2026-in-five-stories) mencatat rekor mingguan pembelian data Nansen oleh agen di Solana pada September, dengan biaya sekitar US$0,01 per panggilan. | Ada permintaan data mesin ke mesin. Belum diketahui berapa orang yang mau membayar laporan kita. |
| Kualitas transaksi perlu diperiksa | [Enterprise Onchain](https://www.enterpriseonchain.com/state-of-agents) memperkirakan 25% nilai x402 di Solana pada Januari–November 2026 memenuhi kriteria pembelian independen mereka. | Penyaring mensyaratkan setidaknya tiga pembeli independen per penjual per bulan dan menilai sumber pendanaan. Transaksi sah dengan sedikit pembeli bisa tersisih. Angka sisanya tidak otomatis palsu. |

## Mengapa sebuah agen pemeriksa klaim?

[Surf](https://asksurf.ai/products) sudah menggabungkan berita, dokumen, dan data pasar. [Dune Agent](https://dune.com/docs/docs/agents/dune-agent) sudah menulis dan menjalankan kueri. [Birdeye](https://birdeye.so/data-api/blog/detail/birdeye-data-skills-on-chain-crypto-research-skills-for-ai-agents) menyediakan alat untuk memeriksa wallet dan token Solana. Pembeda yang perlu diuji adalah apakah pengguna menghargai pemeriksaan berulang atas satu klaim spesifik, termasuk peringatan ketika bukti baru membalik kesimpulan awal.

Contoh kedua datang dari **Hylo**. Pada 16 Desember, [DefiLlama](https://defillama.com/fees/chain/solana) menunjukkan kenaikan biaya mingguan sebesar 2.792%. [CoinDesk pada 12 Desember](https://www.coindesk.com/business/2026/12/12/defi-protocol-collected-usd2-68-million-in-fees-as-a-hack-wiped-out-usd9-9-million-in-its-deposits) melaporkan sekitar US$2,68 juta biaya terkait transaksi pelaku insiden. Agen yang berguna akan menandai periode itu dan meminta perhitungan ulang di luar jendela insiden sebelum menyimpulkan pertumbuhan. Angka dari dua sumber ini tidak boleh dikurangkan langsung tanpa menyamakan metodologi.

## Uji ide sebelum membuat aplikasi

1. **Pilih pengguna awal.** Ajak lima pengelola komunitas atau penulis riset Solana Indonesia untuk mencoba format ini. Minta satu klaim publik yang mereka ragukan. Belum ada peserta yang dihubungi.
2. **Buat dua versi jawaban.** Bandingkan ringkasan berita biasa dengan laporan singkat berisi klaim, bukti pendukung, bukti yang melemahkan, dan langkah pemeriksaan berikutnya. Tautkan angka ke sumber, sebutkan waktu, dan nyatakan jika data tidak cukup.
3. **Pantau selama tujuh hari.** Kirim pembaruan hanya untuk proyek yang mereka pilih dan jika ada perubahan berarti. Mulai dari dua atau tiga protokol yang punya data publik. Pemantauan ini masih berupa usulan.
4. **Tentukan keputusan.** Sebagai ambang eksperimen awal, lanjutkan bila minimal tiga dari lima orang meminta pemeriksaan kedua dan setidaknya satu mau mencoba layanan berbayar. Sampel sekecil ini membantu memilih arah dan belum mewakili pasar.

Untuk uji awal cukup gunakan tautan, data publik, dan pesan pendek. Wallet, transaksi, token baru, dan pasar agen sendiri bisa menunggu sampai ada permintaan berulang.
