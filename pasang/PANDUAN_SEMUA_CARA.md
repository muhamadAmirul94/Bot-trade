# Semua cara pasang Scan & Pesan

Sistem ini perlu satu mesin yang **hidup 24 jam** dan boleh dicapai dari telefon penonton melalui **https://**. Mesin itu boleh berada di dalam panggung (laptop, mini PC, Raspberry Pi) atau di internet (VPS / cloud).

## Ringkasan

| Cara | Mesin | Kos lebih kurang* | Kestabilan | Kesukaran | Sesuai untuk |
|---|---|---|---|---|---|
| **A** | Laptop / PC Windows di panggung | Percuma (elektrik sahaja) | Sederhana | Paling mudah | Cuba dulu, trial dengan bos |
| **B** | Mini PC / laptop dipasang Ubuntu | RM0 (mesin lama) hingga beberapa ratus (mini PC terpakai) | Baik | Mudah | Guna tetap tanpa bil bulanan |
| **C** | Raspberry Pi 4 / 5 | Beberapa ratus ringgit sekali beli | Baik | Mudah | Kecil, senyap, jimat elektrik |
| **D** | VPS berbayar + domain sendiri | Lebih kurang RM15–30 sebulan + domain RM50–100 setahun | Terbaik | Sederhana | Guna sebenar jangka panjang (cadangan) |
| **E** | VPS berbayar tanpa domain | Lebih kurang RM15–30 sebulan | Terbaik | Sederhana | Sama seperti D tapi tak nak beli domain |
| **F** | Oracle Cloud "Always Free" | Percuma | Baik | Paling leceh (daftar) | Nak VPS tapi tak nak bayar |
| **G** | Docker (VPS, NAS Synology, Coolify, CasaOS) | Ikut mesin | Ikut mesin | Untuk yang biasa Docker | Dah ada server Docker |

\* Harga ialah anggaran dan berubah. Semak di laman penyedia sebelum beli.

### Mana satu nak pilih?

- **Baru nak cuba / tunjuk bos:** Cara **A**. Dah ada laptop dan skrip dah siap.
- **Bos setuju guna betul-betul:** Cara **D**. Sistem tak terjejas kalau wifi atau elektrik panggung bermasalah, dan alamat QR cantik (cth. `pesan.wayangku.my`).
- **Tak nak bil bulanan langsung:** Cara **B** atau **C** (mesin di panggung) atau **F** (cloud percuma).

### Beza utama: mesin di panggung lawan di internet

| | Di panggung (A, B, C) | Di internet (D, E, F) |
|---|---|---|
| Internet panggung putus | Penonton **tak boleh** pesan | Penonton masih boleh pesan guna data telefon |
| Elektrik panggung putus | Sistem berhenti | Tak terjejas |
| Bil bulanan | Tiada | Ada (kecuali F) |
| Alamat QR | `https://nama.xxxx.ts.net` (Tailscale) | Domain sendiri atau `xx-xx-xx-xx.sslip.io` |

> **Penting:** alamat dalam QR mesti kekal. Pilih cara dan alamat **sebelum cetak poster**. Kalau pindah cara kemudian dengan alamat berbeza, poster perlu dicetak semula.

### Yang tak sesuai

Hosting percuma seperti **Vercel, Netlify, GitHub Pages, Render (free), Glitch**. Sistem ini perlu simpan pesanan dalam pangkalan data secara kekal dan sentiasa berjalan untuk tracking live. Hosting jenis tu sama ada tidur bila tiada pengunjung, padam data bila restart, atau tak boleh jalankan server langsung.

---

## Cara A: Laptop / PC Windows

Ikut [`PANDUAN_LAPTOP.md`](PANDUAN_LAPTOP.md). Ringkasnya: extract ke `C:\ScanPesan`, jalankan `pasang\windows\1-pasang.bat`, kemudian `2-internet.bat` (Tailscale Funnel).

---

## Cara B: Mini PC atau laptop dengan Ubuntu

Untuk mesin yang dikhaskan untuk sistem ini sahaja. Ubuntu lebih ringan dan stabil daripada Windows untuk jalan 24 jam.

**Perlu:** mesin 64-bit, RAM 2 GB atau lebih, kabel LAN ke router panggung (lebih stabil daripada wifi).

1. Pasang **Ubuntu Server 24.04 LTS** (percuma, https://ubuntu.com/download/server). Masa pasang, tandakan **Install OpenSSH server**.
2. Dapatkan fail sistem ke mesin itu (lihat [Ambil fail sistem ke server](#ambil-fail-sistem-ke-server)).
3. Jalankan:
   ```bash
   cd ~/Bot-trade
   sudo bash pasang/linux/pasang.sh
   ```
4. Masukkan PIN admin dan PIN staff.
5. Bila ditanya cara alamat, pilih **3 (Tailscale Funnel)**. Log masuk Tailscale guna link yang dipaparkan, dan tekan **Enable** jika diminta.
6. Skrip akan papar alamat untuk QR. Uji di telefon guna data (matikan wifi).

Dalam BIOS mesin, set **"Restore on AC power loss" = Power On** supaya mesin hidup sendiri lepas elektrik putus.

---

## Cara C: Raspberry Pi 4 / 5

Sama seperti Cara B. Bezanya hanya sistem pengendalian.

1. Guna **Raspberry Pi Imager** (https://www.raspberrypi.com/software/) untuk tulis **Raspberry Pi OS Lite (64-bit)** ke kad SD. Dalam tetapan Imager, hidupkan SSH dan tetapkan nama pengguna dan kata laluan.
2. Cucuk kabel LAN dan kuasa, kemudian SSH masuk.
3. Ikut langkah 2–6 Cara B (`sudo bash pasang/linux/pasang.sh`, pilihan **3**).

Tip: guna kad SD jenama baik (A2) atau SSD USB. Kad SD murah cepat rosak bila ditulis setiap hari. Backup automatik tetap berjalan, tapi muat turun backup seminggu sekali dari Admin.

---

## Cara D: VPS berbayar + domain sendiri (cadangan untuk guna sebenar)

### 1. Sewa VPS

Mana-mana penyedia yang beri **Ubuntu 24.04**, **1 GB RAM** (cukup), dan pusat data **Singapura** atau **Malaysia** (lebih laju untuk penonton). Contoh: DigitalOcean, Vultr, Linode/Akamai, Hostinger VPS, atau syarikat tempatan seperti Exabytes dan Shinjiru.

Masa cipta server:
- Pilih **Ubuntu 24.04 LTS**.
- Pilih lokasi **Singapore** (atau Malaysia jika ada).
- Pilih saiz paling kecil (1 vCPU, 1 GB RAM).
- Tetapkan kata laluan root atau kunci SSH.

Catat **alamat IP** server (cth. `203.0.113.25`).

### 2. Beli domain dan halakan ke server

1. Beli domain, cth. `wayangku.my` (`.my` dari penjual berdaftar MYNIC seperti Exabytes / Shinjiru) atau `.com` (cth. Cloudflare, Namecheap).
2. Dalam tetapan DNS domain, tambah rekod:
   - Jenis: **A**
   - Nama: **pesan** (jadi `pesan.wayangku.my`)
   - Nilai: **IP server**
3. Tunggu beberapa minit. Semak dengan `ping pesan.wayangku.my` dan pastikan IP betul.

### 3. Pasang

1. Masuk ke server:
   - Windows: buka **PowerShell**, taip `ssh root@203.0.113.25`
   - Telefon: guna aplikasi **Termius**
2. Dapatkan fail sistem (lihat [Ambil fail sistem ke server](#ambil-fail-sistem-ke-server)).
3. Jalankan:
   ```bash
   cd ~/Bot-trade
   sudo bash pasang/linux/pasang.sh
   ```
4. Masukkan PIN, pilih **1 (Domain sendiri)**, dan taip `pesan.wayangku.my`.
5. Skrip pasang **Caddy** yang ambil sijil HTTPS percuma secara automatik dan sambung semula setiap 3 bulan sendiri.
6. Buka `https://pesan.wayangku.my/admin` dan teruskan setup seperti biasa (import Excel, upload DuitNow, cetak poster).

Jika penyedia VPS ada **firewall di panel web** (cth. DigitalOcean Cloud Firewall), buka port **22, 80 dan 443**.

---

## Cara E: VPS tanpa domain

Sama seperti Cara D, tetapi langkau langkah 2. Masa skrip tanya, pilih **2**. Alamat akan jadi seperti:

```
https://203-0-113-25.sslip.io
```

`sslip.io` ialah perkhidmatan percuma yang tukar alamat ini terus ke IP server, jadi HTTPS boleh berfungsi tanpa beli domain. Kekurangannya:
- Alamat nampak teknikal.
- Kalau IP server berubah (cth. pindah penyedia), alamat pun berubah dan poster perlu dicetak semula.

Boleh tukar ke domain sendiri kemudian: `sudo UBAH_ALAMAT=1 bash pasang/linux/pasang.sh`, pilih 1. Kemudian cetak poster baharu.

---

## Cara F: Oracle Cloud "Always Free"

Oracle beri VM percuma selamanya, cukup untuk sistem ini. Daftar perlukan kad debit/kredit untuk pengesahan (tiada caj selagi guna sumber percuma sahaja).

1. Daftar di https://www.oracle.com/cloud/free/. Pilih **Home Region: Singapore**. Region tak boleh ditukar kemudian.
2. **Create a VM instance**:
   - Image: **Canonical Ubuntu 24.04**
   - Shape: **Ampere (VM.Standard.A1.Flex)**, 1 OCPU, 6 GB RAM. Jika tiada kapasiti, cuba **VM.Standard.E2.1.Micro**.
   - Muat turun kunci SSH yang diberi.
3. Buka port web: **Networking**, kemudian **Virtual Cloud Networks**, VCN anda, **Security Lists**, **Default Security List**, **Add Ingress Rules**:
   - Source CIDR `0.0.0.0/0`, TCP, Destination Port **80**
   - Ulang untuk port **443**
4. SSH masuk: `ssh -i kunci.key ubuntu@<IP awam>`
5. Ikut Cara D (dengan domain) atau Cara E (tanpa domain). Skrip akan buka sendiri port 80 dan 443 dalam firewall dalaman Ubuntu Oracle.

---

## Cara G: Docker

Untuk yang dah guna Docker (VPS dengan Docker, NAS Synology / QNAP, Coolify, CasaOS, Portainer).

```bash
cd Bot-trade
cp pasang/docker/config.env.contoh config.env
nano config.env                       # tukar ADMIN_PIN, STAFF_PIN, PUBLIC_URL

# Sistem sahaja di port 3000 (guna reverse proxy / Tailscale sendiri):
docker compose up -d --build

# Atau dengan HTTPS automatik (domain mesti dah menghala ke mesin ini):
DOMAIN=pesan.wayangku.my docker compose --profile https up -d --build
```

Data disimpan dalam volume Docker `data`, jadi tak hilang bila container dibina semula.

- Log: `docker compose logs -f app`
- Pulih backup:
  ```bash
  docker compose stop app
  docker compose cp backup.db app:/app/data/app.db
  docker compose start app
  ```

---

## Ambil fail sistem ke server

**Cara 1: git (paling senang untuk kemas kini nanti)**

```bash
sudo apt-get update && sudo apt-get install -y git
git clone -b claude/determined-davinci-7bnqmt https://github.com/muhamadAmirul94/Bot-trade.git
```

Jika repo GitHub ini **private**, git akan minta username dan password. Untuk password, guna **Personal Access Token**: GitHub, Settings, Developer settings, Fine-grained tokens, beri akses *Contents: Read-only* kepada repo ini sahaja.

**Cara 2: upload ZIP dari laptop**

1. Di GitHub, pilih branch, tekan **Code**, kemudian **Download ZIP**.
2. Upload ke server guna **WinSCP** (Windows), atau dari PowerShell:
   `scp Bot-trade.zip root@203.0.113.25:~`
3. Di server: `sudo apt-get install -y unzip && unzip Bot-trade.zip && mv Bot-trade-* Bot-trade`

---

## Pindah dari laptop ke server (tanpa hilang data)

1. Di laptop, buka Admin, tab **Tetapan**, tekan **Muat turun backup sekarang**. Dapat fail `scan-pesan-YYYY-MM-DD.db`.
2. Upload fail itu ke server (WinSCP atau `scp`).
3. Di server:
   ```bash
   sudo bash /opt/scanpesan/pasang/linux/pulih.sh ~/scan-pesan-2026-12-08.db
   ```
   Data lama di server disimpan dahulu sebelum diganti.
4. Gambar menu sebenar dan gambar DuitNow QR tiada dalam backup. Upload semula di Admin, atau salin folder `data\menu-photo` dan fail `data\duitnow*` dari laptop ke `/opt/scanpesan/data/` di server.
5. Kalau alamat QR berubah, cetak poster baharu dari Admin.

---

## Kemas kini sistem (bila ada versi baharu)

**Linux (B, C, D, E, F):**

```bash
cd ~/Bot-trade
git pull                                  # atau upload ZIP baharu dan extract
sudo bash pasang/linux/pasang.sh          # PIN, data dan alamat dikekalkan
```

**Docker (G):** `git pull && docker compose up -d --build`

**Windows (A):** extract ZIP baharu ke `C:\ScanPesan` (jangan padam folder `data` dan fail `config.env`), kemudian jalankan `pasang\windows\mula-semula.bat`.

---

## Arahan berguna (Linux)

| Perlu | Arahan |
|---|---|
| Tengok sistem jalan atau tidak | `systemctl status scanpesan` |
| Log (ralat) | `journalctl -u scanpesan -f` |
| Mula semula | `sudo systemctl restart scanpesan` |
| Tukar PIN | `sudo nano /opt/scanpesan/config.env` kemudian mula semula |
| Tukar alamat QR | `sudo UBAH_ALAMAT=1 bash pasang/linux/pasang.sh` |
| Lokasi data | `/opt/scanpesan/data` (backup automatik dalam `data/backup`) |
