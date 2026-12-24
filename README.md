# Sisa Berapa

**Ketik yang laku hari ini, langsung tahu sisa stok dan uangnya.**

<p align="center">
  <a href="https://stok.admuiux.com"><img src="docs/demo.gif" width="340" alt="Video: stok pagi dan yang laku diketik, muncul sisa risol 16, kopi 13, lemper habis, rekap Rp 74.000 siap dikirim, lalu hari ditutup dan stok besok sudah terisi"></a>
</p>

<h3 align="center"><a href="https://stok.admuiux.com">Coba sekarang, gratis</a></h3>
<p align="center">Langsung jalan di HP. Tanpa daftar, tanpa pasang aplikasi.</p>

## Pernah begini?

Warung sudah mau tutup. Catatannya ada di HP: risol 4, kopi 2, lemper habis. Sekarang tinggal dihitung satu-satu, dikurangi dari stok tadi pagi, lalu diketik ulang buat dikirim. Besok pagi, stoknya ditulis lagi dari awal.

Di sini catatannya cukup diketik seperti biasa. Sisanya langsung kelihatan, uangnya langsung terjumlah, dan sisa hari ini jadi stok awal besok.

## Yang kamu dapat

- **Tahu apa yang harus dibeli lagi.** Sisa tiap barang kelihatan, yang habis ditandai merah.
- **Rekapnya tinggal kirim.** Bisa teks buat WhatsApp, bisa gambar.
- **Besok tidak mulai dari nol.** Tutup hari, stok awal berikutnya sudah terisi.
- **Uang hari ini tinggal berapa.** Tulis juga yang keluar, seperti `gas 22rb`. Sisa uangnya langsung terhitung, dan sebulan dijumlahkan sendiri.
- **Selisihnya ketahuan.** Hitungannya 16 tapi di rak cuma 8? Kamu ditanya yang 8 itu ke mana.
- **Catatanmu tetap di HP kamu.** Tidak dikirim ke mana pun.

## Cara pakainya

1. Tulis **Stok awal**, misalnya `risol 20 @5rb`. Harganya boleh tidak ditulis.
2. Tulis yang **Laku hari ini**, misalnya `risol 4, kopi 2`.
3. Ketuk **Kirim rekap**. Sudah selesai hari itu, ketuk **Tutup hari**.

Ada uang yang keluar? Ketuk **+ Uang keluar**, lalu tulis, misalnya `beli bahan 60rb, gas 22rb, parkir 2rb`.

| Sisanya langsung kelihatan | Rekapnya tinggal kirim |
|---|---|
| <img src="docs/phone.png" width="300" alt="Stok awal dan yang laku diketik biasa, di bawahnya muncul sisa risol 26, kopi 13, lemper habis, dan total Rp 74.000"> | <img src="docs/recap.png" width="300" alt="Gambar rekap Warung Sari: yang laku, total Rp 74.000, barang masuk, dan sisa stok"> |

| Uangnya tinggal berapa | Sebulan kelihatan |
|---|---|
| <img src="docs/money.png" width="300" alt="Jual 150rb dan tiga uang keluar diketik biasa, di bawahnya: uang masuk Rp 150.000, uang keluar Rp 84.000, sisa uang hari ini Rp 66.000"> | <img src="docs/month.png" width="300" alt="Bulan ini, Desember 2026: uang masuk, uang keluar, dan sisa uang dari 4 hari yang sudah ditutup, dengan rincian per hari"> |

## Yang bisa ditulis

| Kamu tulis | Artinya |
|---|---|
| `risol 4` | laku 4 |
| `tambah risol 10` | ada 10 yang masuk |
| `risol rusak 2` | 2 tidak bisa dijual |
| `risol habis` | sisanya laku semua |
| `risol sisa 8` | di rak tinggal 8, yang laku dihitungkan |
| `jual 150rb` | uang jualan hari ini, tanpa rincian barang |

## Cocok buat siapa?

Warung, kantin, jajanan, gerobak, titip jual. Siapa pun yang mencatat jualannya di HP dan menghitung sisanya sendiri.

## Yang sering ditanya

**Harus isi stok awal dulu?** Tidak. Tulis yang laku saja, totalnya sudah bisa dikirim. Kalau mau tahu sisanya, baru isi stok awalnya.

**Tulisannya harus rapi?** Tidak. Boleh satu baris, boleh ke bawah, `5rb` atau `5.000` sama saja.

**Kalau salah baca?** Yang meragukan ditanyakan, tidak ditebak. `risoles` itu `risol` atau barang lain? Kamu yang pilih, dan jawabannya bisa dibatalkan. Tetap cek angkanya sebelum dikirim, ya.

**Salah ketuk Tutup hari?** Ketuk **Batalkan**, catatannya kembali, dan hari itu keluar lagi dari hitungan bulan.

**Ganti HP, catatannya ikut?** Tidak, karena hanya tersimpan di HP itu. Tapi teks rekapnya bisa ditempel di Stok awal, jadi sisanya langsung terisi. Harganya perlu ditulis lagi.

**Bisa lihat rekap minggu lalu, untung, atau utang?** Uangnya bisa: tiap hari yang kamu tutup masuk ke **Bulan ini**, dan bulan sebelumnya masih bisa dibuka. Yang disimpan per hari hanya uang masuk dan uang keluarnya, bukan barangnya. Untung dan utang belum ada.

**Sisa uang itu untung?** Belum tentu. Belanja hari ini bisa dipakai beberapa hari, jadi sisa uang yang kecil belum berarti rugi.

## Barangnya sudah terlalu banyak buat diketik sendiri?

Saya bisa pasangkan yang jalan sendiri untuk usahamu, misalnya stok yang berkurang sendiri tiap ada pesanan, atau rekap penjualan yang sudah ada di WhatsApp sebelum toko buka.

Gratis sampai jalan: saya pasang dulu, kamu coba 3 hari dengan data sendiri. Cocok, baru bayar.

**[Lihat jasa otomatisasinya](https://admuiux.com/checkout/jasa-automation)**

---

## Buat developer

- Halaman statis: HTML, CSS, dan JavaScript biasa (ES modules). Tanpa build step, tanpa dependency.
- Tidak ada request ke host lain: tanpa CDN, web font, atau analytics. `Content-Security-Policy` di `index.html` juga memblokir pengiriman data (`connect-src 'none'`). Catatannya disimpan di `localStorage`.
- Parser-nya dari project [chat-receipt](https://github.com/mudiadamz/chat-receipt), disalin tanpa diubah ke `src/chat-receipt/`. `src/read-notes.js` membaca catatan stok, `src/count-day.js` menghitungnya, `src/count-money.js` menghitung uangnya, dan `src/month.js` bulannya. Semuanya pure function tanpa DOM, jadi bisa dipakai di project lain:

  ```js
  import { countDay } from "./src/count-day.js";
  import { createDay, setText } from "./src/day-state.js";

  let day = setText(createDay(), "stock", "risol 20 @5rb", "2026-12-23");
  day = setText(day, "sold", "risol 4", "2026-12-23");
  countDay(day).items[0].left; // 16
  countDay(day).total; // 20000
  ```

- Yang bisa berarti dua hal masuk ke `questions`, tidak dihitung diam-diam.
- Gambar rekap digambar di canvas, lebar 1200 px. Kirimnya lewat Web Share API; kalau tidak ada, gambarnya disimpan.

Jalankan di komputer sendiri (ES modules butuh server, tidak bisa dibuka langsung dari file):

```sh
git clone https://github.com/mudiadamz/daily-stock-recap.git
cd daily-stock-recap
python -m http.server 8000   # lalu buka http://localhost:8000
node --test "tests/*.test.js" # Node 22
```

Catatan pengerjaan, keputusan tersulit, dan kesalahannya ada di [NOTES.md](NOTES.md).

## English summary

A static page for small food stalls and shops in Indonesia. Type the opening stock and what was sold, the way people already write it in their phone's notes, and get what is left, the total, and a recap to send as WhatsApp text or as a picture. Expenses can be typed too, for what is left of the day's money. Closing the day turns what is left into the next opening stock and adds the day to the month. Anything that can mean two things is asked, never guessed. Vanilla JavaScript, no dependencies, no build step, no requests to other hosts. MIT licence.

## Pembuatnya

Dibuat oleh [Adam Mudianto](https://mudiadamz.github.io/speaking/), developer lead. Membuat software sejak 2015. Ada yang mau ditanyakan? Sapa saja di [Threads @adm.uiux](https://www.threads.com/@adm.uiux).
