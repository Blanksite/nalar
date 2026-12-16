# Bagaimana Nalar menghitung perubahan

Aturan versi 1 · [Kode perhitungan](../src/checks.mjs) · [Penyaring prioritas](../src/report.mjs) · [Pengumpul data](../src/sources.mjs)

## 1. Waktu dan cakupan

Setiap pemeriksaan menggunakan hari kalender UTC terakhir yang sudah usai. Pergantian hari terjadi pukul 07.00 WIB. Sumber bisa terlambat diperbarui. Nalar membedakan hari pengukuran dan waktu pengambilan. Nilai yang tersedia bisa direvisi oleh penyedia.

- **AgenC**. Ambil hingga 500 penyelesaian terbaru dari [indeks publik](https://api.agenc.ag/api/settlements?limit=500). [Dokumentasi AgenC](https://agenc.ag/docs/api) menjelaskan mode terindeks dan keterbatasan data aktivitas internal. Gunakan hanya transaksi dengan rewardMint kosong dalam bentuk null dan sumber indexed. Tentukan cakupan dari halaman mentah sebelum menyaring token. Bila halaman penuh, abaikan hari tertua yang mungkin terpotong. Dua periode memerlukan 60 hari penuh. Rekaman identik dihitung satu kali, konflik ID atau tanda tangan menahan penilaian. Nilai dijumlahkan dalam lamport sebelum konversi ke SOL. Hari kosong di dalam cakupan indeks dianggap tidak ada penyelesaian tercatat. Gangguan pengindeksan masih mungkin terjadi.
- **DefiLlama**. Ambil [biaya harian](https://github.com/DefiLlama/api-docs/blob/main/llms-free.txt) untuk [Hylo](https://api.llama.fi/summary/fees/hylo?dataType=dailyFees), [Orca](https://api.llama.fi/summary/fees/orca?dataType=dailyFees) dan [Raydium](https://api.llama.fi/summary/fees/raydium?dataType=dailyFees). Jumlahkan hanya komponen Solana di totalDataChartBreakdown. Periode 14 hari yang berlubang menghasilkan status belum lengkap. Nilai nol eksplisit tetap sah.
- Pengumpul membatasi setiap respons sampai 8 MiB dan 15 detik tanpa pengalihan URL. Maksimal 90 hari disimpan. Mode langsung mengakses keempat sumber publik sekali per eksekusi. Argumen proyek menyaring laporan.

## 2. Dua uji sederhana

Perubahan persen = 100 × (nilai baru − nilai lama) ÷ nilai lama. Jika pembanding nol, persentase tidak tersedia. Angka di laporan dibulatkan.

**AgenC, 30 hari lawan 30 hari.** Temukan alamat pembuat yang menyumbang nilai tugas terbesar pada periode baru, lalu hitung kedua periode tanpa alamat yang sama. Jika nilainya seri, pilih pengenal pertama menurut urutan leksikografis. Alamat berulang adalah irisan kedua kelompok pembuat tugas. Mereka dapat memiliki beberapa alamat, dan pekerjaan internal dapat ikut terhitung. Uji ini tidak menilai reputasi pembuat atau kualitas pekerja.

**Biaya, 7 hari lawan 7 hari.** Temukan hari dengan biaya paling tinggi di minggu terbaru. Jika seri, pilih hari pertama. Hitung ulang setelah mengeluarkan hari itu di minggu baru dan hari yang sama tujuh hari sebelumnya di minggu lama. Dengan begitu, kedua sisi memuat enam hari yang sama dalam sepekan. Memilih puncak dari periode terbaru memberi bias ke arah pelemahan. Hasilnya hanya mengukur seberapa peka kesimpulan pada pilihan itu. Mengeluarkan satu hari juga menghapus aktivitas yang sah.

## 3. Apa yang berubah sejak kemarin?

Jika nilai sebelum dan sesudah uji bergerak berlawanan, arah berbalik. Bila tidak, perubahan awal di bawah 10% dianggap kecil. Jika hanya perubahan setelah uji yang di bawah 10%, sinyal melemah. Selain itu arahnya bertahan. Status ini memakai besaran absolut.

Laporan menyorot perubahan berikut.

1. Arah berbalik dengan besaran minimal 10% di kedua sisi, kondisi tersebut berakhir, atau arah pembalikan berganti.
2. Kenaikan yang bertahan langsung menjadi penurunan yang bertahan, atau sebaliknya.
3. Hari pertama saat kenaikan mencapai 100% dan satu komponen menyumbang sedikitnya 90% dari nilai terbaru. Aturan ini ditambahkan setelah melihat Hylo. Hasil sebelum perubahan tetap dihitung dalam simulasi.
4. Perubahan masukan yang memengaruhi angka atau komponen yang disimpan untuk akhir periode yang sama dan versi metode yang cocok. Nalar membandingkan catatan lokal terakhir yang berhasil untuk hari evaluasi sekarang atau kemarin. Ia tidak memindai ulang seluruh arsip.

Tidak ada peringatan eksternal yang dikirim. Label prioritas muncul di Markdown. Simulasi menghitung ulang hari lampau memakai satu set data. Simulasi tidak dapat mereproduksi revisi dari penyedia tanpa arsip yang diambil saat itu.

## 4. Angka pemeriksaan berikutnya

Geser kedua jendela satu hari. Periode pembanding berikutnya sudah lengkap hari ini. Dari periode baru, semua hari kecuali hari berikutnya sudah diketahui.

**Minimum besok = maksimum dari 0 dan selisih antara pembanding berikutnya dan nilai yang masih masuk setelah jendela bergeser.**

Contoh Orca per 15 Desember 2026. Pembanding berikutnya US$1.784.019. Enam hari yang masih masuk menyumbang US$611.301. Agar nilai tujuh hari setidaknya sama dengan periode sebelumnya, biaya tanggal 16 perlu mencapai US$1.172.718. Ini batas aritmetika. Sama sekali tidak ada perkiraan bahwa angka itu akan tercapai. Bila pemasukan hari berikutnya nol pun sudah cukup, laporan menulis “Sudah tercakup”.

Saat pemeriksaan berikutnya dijalankan di mesin yang sama, Nalar memakai ambang dari arsip terakhir untuk tanggal sebelumnya jika tersedia. Selebihnya ia menandai perhitungan sebagai rekonstruksi. Catatan berada di folder lokal .nalar/history dan dapat diedit pemilik perangkat. Arsip ini tidak ditandatangani.

## 5. Batas interpretasi

Nilai penyelesaian tugas dan biaya protokol berbeda satuan serta makna. Tidak ada skor gabungan. Nalar belum mengukur manusia unik, menyaring semua aktivitas bot, mencocokkan transaksi dengan insiden, memverifikasi penggunaan produk per fitur, atau membuktikan sebab-akibat. Pemeriksaan yang meragukan harus ditelusuri sampai sumber asli sebelum diterbitkan.
