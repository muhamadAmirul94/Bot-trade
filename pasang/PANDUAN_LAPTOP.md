# Pasang Scan & Pesan di laptop panggung (Windows)

Sistem jalan atas laptop dalam panggung. Tailscale Funnel (percuma) memberi laptop itu satu alamat `https://` tetap supaya telefon penonton boleh capai guna data mereka sendiri. Tiada bil hosting.

## Apa yang perlu

- Laptop Windows 10 atau 11 (64-bit), RAM 4 GB pun cukup.
- Charger sentiasa dicucuk. Kalau boleh, guna kabel LAN berbanding wifi.
- Internet panggung.
- Akaun Google (untuk log masuk Tailscale).
- Kira-kira 30 minit.

## Langkah 1: Ambil fail sistem

1. Di GitHub, buka repo ini dan pilih branch `claude/determined-davinci-7bnqmt`.
2. Tekan **Code**, kemudian **Download ZIP**.
3. Extract ke `C:\ScanPesan`. Elakkan Desktop atau Downloads supaya folder tak terpadam secara tak sengaja.
   Pastikan fail `package.json` berada terus dalam `C:\ScanPesan`, bukan dalam subfolder lain.

## Langkah 2: Pasang sistem

1. Buka `C:\ScanPesan\pasang\windows`.
2. Klik kanan **`1-pasang.bat`**, kemudian pilih **Run as administrator**.
3. Skrip akan:
   - pasang Node.js jika belum ada
   - minta **PIN admin** dan **PIN staff**. Pilih nombor baharu dan simpan baik-baik.
   - setkan laptop supaya tak tidur, dan tutup skrin tak mematikan sistem
   - daftarkan sistem supaya **mula sendiri** setiap kali laptop dihidupkan, walaupun tiada orang log masuk Windows
4. Bila siap, pelayar akan buka `http://localhost:3000/admin`. Ini tandanya sistem dah jalan dalam laptop.

## Langkah 3: Buka kepada internet (Tailscale Funnel)

1. Pasang Tailscale dari https://tailscale.com/download/windows dan log masuk dengan akaun Google.
2. *(Pilihan, tapi buat sebelum cetak poster.)* Nama alamat ditetapkan oleh dua perkara:
   - **Nama laptop.** Tukar di Settings > System > About > Rename this PC, contohnya `wayang`, kemudian restart.
   - **Nama tailnet.** Di https://login.tailscale.com/admin/dns, pilih nama tailnet yang mudah.
   Hasilnya alamat seperti `https://wayang.nama-tailnet.ts.net`.
3. Klik kanan **`2-internet.bat`**, kemudian pilih **Run as administrator**.
   - Kalau keluar link *"To enable, visit ..."*, buka link itu, tekan **Enable**, dan tunggu skrip teruskan.
4. Skrip akan papar alamat awam dan simpannya sebagai alamat dalam QR.
5. **Uji guna telefon:** matikan wifi, guna data, kemudian buka alamat itu. Menu sepatutnya keluar.

## Langkah 4: Setup data dan cetak poster

1. Buka `https://<alamat>/admin` dan log masuk sebagai **Admin sistem** dengan PIN admin.
2. Pergi ke tab **Import Excel** dan seret `Template_Setup_Wayang.xlsx` yang dah diisi dengan data sebenar.
3. Pergi ke tab **QR & DuitNow**, muat naik gambar DuitNow QR kedai, kemudian tekan **Buka poster untuk dicetak**.
4. **Tablet dapur:** buka `https://<alamat>/dapur`, log masuk, dan tekan "Hidupkan bunyi".
5. **Telefon runner:** buka `https://<alamat>/runner`, kemudian *Add to Home Screen* supaya senang dibuka.

## Harian

- Tiada apa yang perlu dibuat. Hidupkan laptop dan sistem akan jalan sendiri.
- Backup automatik dibuat setiap jam dan disimpan dalam `C:\ScanPesan\data\backup`, 14 hari terakhir.
- **Seminggu sekali:** pergi ke Admin, tab **Tetapan**, tekan **Muat turun backup sekarang**, dan simpan di Google Drive atau emel.

## Fail dalam `pasang\windows`

| Fail | Guna |
|---|---|
| `1-pasang.bat` | Pasang kali pertama. Boleh dijalankan semula selepas kemas kini sistem |
| `2-internet.bat` | Buka alamat awam melalui Tailscale |
| `mula-semula.bat` | Mula semula server, contohnya selepas ubah `config.env` |
| `berhenti.bat` | Hentikan server |

Semua fail ini perlu dijalankan dengan **Run as administrator**.

## Tukar PIN

Buka `C:\ScanPesan\config.env` dengan Notepad, ubah `ADMIN_PIN` atau `STAFF_PIN`, simpan, kemudian jalankan `mula-semula.bat`.

## Kemas kini sistem

1. Download ZIP yang baharu.
2. Salin dan tindih ke `C:\ScanPesan`. **Jangan padam** folder `data` dan fail `config.env`.
3. Jalankan `1-pasang.bat` semula.

## Masalah biasa

| Masalah | Semak |
|---|---|
| Penonton tak dapat buka menu | Laptop hidup? Internet panggung ok? Buka `http://localhost:3000` pada laptop. Kalau di laptop ok, jalankan `2-internet.bat` semula |
| `localhost:3000` pun tak dapat dibuka | Jalankan `mula-semula.bat`, kemudian lihat `C:\ScanPesan\data\server.log` |
| Dapur tak dapat pesanan baru | Refresh halaman dapur dan semak internet tablet |
| Lupa PIN | Lihat `config.env` dalam laptop |

## Perlu tahu

- Kalau laptop mati atau internet panggung putus, penonton tak dapat pesan. Sediakan 4G backup untuk tablet dapur dan telefon runner, dan simpan laptop di tempat yang selamat dengan charger dicucuk.
- Alamat `.ts.net` terikat pada akaun Tailscale. Kalau nanti pindah ke hosting berbayar, alamat akan berubah dan poster perlu dicetak semula. Untuk elak cetak semula, beli domain sendiri (dalam RM50 setahun) dan guna Cloudflare Tunnel. Domain yang sama boleh dibawa ke hosting nanti.
