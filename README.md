# Scan & Pesan Wayang (Fasa 1)

Sistem pesan makanan dari kerusi wayang. Penonton imbas **satu QR**, pilih dewan, masukkan nombor kerusi dan pesan dari menu. Mereka boleh jejak pesanan secara langsung macam Grab. Staff candy bar sediakan pesanan dan terus hantar ke kerusi (satu skrin, satu orang boleh buat semua). Bayaran **DuitNow QR atau tunai** semasa makanan sampai.

## Cara jalankan

Perlu Node.js 20 atau lebih baharu.

```bash
npm install
npm run demo     # data contoh + tayangan "sekarang", terus boleh cuba
npm start        # mod biasa (guna data dalam folder data/)
npm test         # ujian automatik
```

Buka `http://localhost:3000`.

| Halaman | Untuk | Log masuk |
|---|---|---|
| `/` | Penonton pesan (link dalam QR) | Tidak perlu |
| `/pesanan?id=..&t=..` | Jejak pesanan | Token dalam link |
| `/dapur` | Staff (tablet atau telefon): sedia, hantar, terima bayaran | Pilih Staff, taip **PIN sendiri sahaja** (sistem kenal siapa dari PIN). PIN staff bersama: perlu taip nama juga. `/runner` lama dialihkan ke sini |
| `/admin` | Pengurus: laporan, sejarah pesanan, import, menu, tetapan | "Admin sistem" + PIN admin |
| `/poster` | Poster QR: A4, kad kerusi, poster menu, skrin iklan 16:9, story IG | Admin |

## Bahasa

Halaman penonton, log masuk, dapur dan runner ada dalam BM dan English. Bahasa dipilih ikut tetapan telefon, dan butang **EN / BM** di bahagian atas boleh menukarnya. Poster dicetak dalam kedua-dua bahasa. Teks Inggeris ada dalam `public/js/i18n.js` (halaman) dan `server/i18n.js` (mesej ralat). Panel admin juga ada versi English: tekan **BM | EN** di kepala panel. Kamus admin dalam `public/js/i18n-admin.js`, yang menterjemah teks panel secara automatik (termasuk toast, dialog sahkan, laporan cetak dan tarikh).

## Rupa telefon penonton (premium sinematik)

- Tema gelap #101014 / emas #FFCE35 / merah #99152D, fon Plus Jakarta Sans (fail sendiri di `public/fonts/`).
- **Banner promo (Admin › Promosi)**: tambah gambar promosi dari telefon/komputer (dikecilkan sendiri, maks 10),
  susun ◀ ▶, sorok atau padam. Hidupkan/matikan slaid "Menu paling laris" dan slaid info, dan ubah teks slaid info
  (BM dan English). Perubahan terus keluar di karusel atas halaman penonton. Gambar disimpan dalam `data/promo/`.
- Kad dewan ilustrasi pawagam 3D dengan skrin beranimasi (gunung bergerak, matahari, kilauan cahaya, cahaya projektor), penunjuk 4 langkah, bar bawah emas, kad menu, checkout dan jejak 4 peringkat.
- CSS dihadkan pada `body.home` / `body.track`; skrin staff dan admin tidak berubah.

## Rupa skrin staff (papan premium sinematik)

- **Ketik tiket untuk paparan besar**: tekan mana-mana bahagian tiket (atau kad hantar), bukan butang. Keluar paparan penuh dengan kerusi besar, dewan, nombor, masa menunggu, nama penonton, setiap item bergambar dengan kuantiti besar dan pilihan (perisa/air/roti) sebagai label jelas, nota dan bayaran. Ketik setiap item untuk tanda ✓ bila siap ("Ditanda 2/3", disimpan dalam peranti itu) supaya tiada item tertinggal. Butang tindakan sama seperti tiket; paparan tutup sendiri selepas Mula sedia / Siap / Kutip bayaran, atau bila pesanan dibatalkan. ✕, ketik luar atau Esc untuk tutup.

- Tema gelap burgundy/emas, ilustrasi 3D dalam `public/img/staff/`, jam besar dengan saat berdetik dan jam undur (pesanan tutup / dibuka dalam, atau tayangan seterusnya), kad statistik live,
  kolum Baru / Sedang sedia / Hantar dengan warna masa menunggu (hijau < 5 min, oren 5–10, merah > 10).
- Butang Admin di header (ke `/admin`, masih perlu PIN admin). CSS dihadkan pada `body.staff-page`.

## Rupa panel admin (premium sinematik)

- Tema gelap sama seperti skrin staff: header dan tab melekit dengan ikon, kad KPI berwarna, jadual bergaya,
  lencana status/bayaran, dropzone import, tetapan dikumpul dalam kad bertema dengan teks bantuan dan butang Simpan melekit.
- Semua fungsi, nama medan, laluan API dan laporan cetak A4 kekal sama. CSS dihadkan pada `body.adm-page`.

## Gambar, poster dan animasi

- **Gambar promosi auto 16:9** (Admin › Promosi): setiap gambar yang dimuat naik diselaraskan ke 1600 × 900 (saiz slaid penonton). Hampir 16:9 dipotong tepi sedikit; poster tegak/segi empat dipapar penuh di tengah dengan latar kabur; gambar produk atas putih diisi putih. Gambar lama yang belum 16:9 → kotak amaran dengan butang **Selaraskan semua ke 16:9** (proses dalam pelayar, ganti gambar di tempat sama).

- **Pilihan penonton (Admin › Menu › Sunting)**: kotak kumpulan pilihan, bukan lagi teks. Tukar nama kumpulan, tambah pilihan (taip + Enter, atau beberapa sekali dengan koma), buang pilihan (×), susun kumpulan (↑), buang kumpulan (✕). Butang cepat: **+ Perisa popcorn**, **+ Air**, **+ Air panas**, **+ Roti** (siap dengan pilihan biasa) atau **+ Kumpulan baru**. Tambah kumpulan sama dua kali jadi "Roti 1", "Roti 2". Mod teks lama masih ada di bawah (lanjutan).
- **Roti**: Bites Combo (1 roti) dan Cafe Bundle (2 roti) ada pilihan **Cranberry / Sausage / Chicken Slice**. Server sedia ada dikemas kini sendiri sekali sahaja; item yang admin dah ubah tidak disentuh.
- **Gambar menu auto saiz** (Admin › Menu › Sunting › Gambar): apa pun saiz yang dimuat naik, gambar diselaraskan jadi segi empat 800 × 800. Gambar berlatar rata (cth. produk atas putih) dipapar penuh di tengah atas warna latar yang sama, tiada yang terpotong. Gambar hampir segi empat (±8%) dipotong tengah sedikit; poster tinggi atau gambar lebar dipapar penuh dengan latar kabur gambar yang sama. Pratonton dalam penyunting ialah hasil sebenar. Gambar lama tidak berubah; muat naik semula untuk guna cara baru.
- **Ketik gambar menu untuk besarkan**: gambar dipapar penuh dengan nama, harga dan butang **+ Tambah**. Ketik gambar sekali lagi untuk zoom 2x di tempat diketik; ✕, ketik luar atau Esc untuk tutup. Ikon 🔍 kecil di bucu gambar sebagai petunjuk.
- Bawah senarai menu penonton ada nota kecil **"Gambar hanya untuk tujuan ilustrasi."** (EN: "Pictures are for illustration purposes only."), sama seperti poster menu panggung.

- **Gambar menu**: setiap item dapat ilustrasi automatik ikut nama dan penerangannya (popcorn, chips, nachos, mandu, nugget, hot dog, pizza, kentang goreng, air dan lain-lain), jadi item baru terus ada gambar.
- **Gambar sebenar asal**: `setup/gambar-menu/<KOD>.jpg` (dipotong dari papan menu kaunter) dipasang sendiri sekali bagi setiap kod menu yang sepadan, semasa server mula atau selepas import Excel. Kalau admin buang atau tukar gambar, pilihan admin kekal. Gambar lebih tajam: ambil foto produk sebenar dan muat naik di admin.
- **Sunting menu di admin** (tab **Menu**, butang **Sunting** atau **+ Tambah item**): ubah nama, harga, kategori, penerangan, pilihan perisa/air dan gambar tanpa Excel. Untuk gambar, pilih **Ilustrasi** (tukar makanan, air dan warna latar) atau **Gambar sebenar** (ambil gambar dengan telefon; dipotong segi empat dan dikecilkan sendiri). Import Excel menimpa butiran item dalam fail, tetapi gambar kekal.
- **Lencana**: tulis "Best seller" atau "New" dalam penerangan item untuk papar lencana *Paling laris* atau *Baru*.
- **Poster** (`/poster`): lima reka bentuk dengan QR dan harga terkini. Boleh dicetak atau dimuat turun sebagai PNG.
- **Edit poster** (butang **✏️ Edit poster**): admin boleh ubah semua teks poster (BM dan English), pilih item untuk poster menu dan story, dan pilih gambar ilustrasi (asal) atau gambar sebenar. Tekan **Simpan** untuk simpan dalam server; **Kembali ke reka bentuk asal** buang semua perubahan.
- **Animasi**: item terbang masuk troli, menu muncul berperingkat, panel pilihan meluncur naik. Halaman jejak ada ilustrasi bergerak ikut status dan konfeti bila makanan sampai. Animasi dimatikan sendiri jika telefon ditetapkan "kurangkan gerakan".

## Pasang

Lihat [`pasang/PANDUAN_SEMUA_CARA.md`](pasang/PANDUAN_SEMUA_CARA.md) untuk perbandingan semua cara: laptop Windows, mini PC / Raspberry Pi (Ubuntu), VPS dengan atau tanpa domain, Oracle Cloud percuma, dan Docker.

- Laptop Windows: [`pasang/PANDUAN_LAPTOP.md`](pasang/PANDUAN_LAPTOP.md) (skrip dalam `pasang/windows`)
- Linux (VPS, mini PC, Raspberry Pi): `sudo bash pasang/linux/pasang.sh`
- Docker: `docker compose up -d --build` (lihat `docker-compose.yml`)

## Ujian stres

`npm run stress` tiru waktu puncak: ramai penonton pesan dalam masa singkat, dapur masak, runner hantar, dan setiap penonton buka halaman jejak. Skrip jalankan server ujian sendiri dalam folder sementara, jadi data sebenar tidak disentuh.

```bash
npm run stress                                   # 300 pesanan dalam 60 saat, had dapur ikut tetapan
npm run stress -- --order 600 --masa 120 --dapur 4 --runner 8
npm run stress -- --had-dapur 40                 # cuba had pesanan serentak lain
npm run stress -- --kilat                        # had kemampuan server: 1000 pesanan serentak
npm run stress -- --help                         # semua pilihan
```

Laporan menunjukkan pesanan berjaya/ditolak (dan sebabnya), masa pesan → sampai, barisan dapur, masa respon setiap endpoint, serta CPU dan RAM server. Untuk uji server sebenar sebelum buka: `STAFF_PIN=xxxx npm run stress -- --url https://justscan.my --sungguh`. Pesanan ujian masuk ke sistem sebenar, jadi buat backup dahulu dan pulihkan selepas itu (`pasang/linux/pulih.sh`).

Setiap penonton dalam ujian juga buka socket live seperti telefon sebenar: tengok pelan kerusi (`seats:watch`) dan hantar status memilih (kerusi → menu → sahkan) selama `--pilih 20-60` saat. Jadi panel "Penonton sedang memilih" dan pelan kerusi kelabu turut diuji.

Keputusan sebelum lancar (300 penonton memilih serentak, 300 pesanan dalam 20 saat, 26 skrin staff): 300/300 berjaya, tiada ralat, 95% permintaan siap dalam 104 ms, CPU purata 19%, RAM 159 MB. Mod kilat 1000 pesanan dalam satu saat: semua berjaya, cuma lambat (sehingga ~5 saat). Senarai skrin staff dikira sekali dan dikongsi semua skrin (cache 1 saat, dibuang setiap kali pesanan berubah), dan jadual pesanan ada index pada (tayangan, kerusi).

## Di mana data disimpan

| Apa | Lokasi di server |
| --- | --- |
| Semua pesanan, menu, dewan, tetapan, staff, laporan | `/opt/scanpesan/data/app.db` (SQLite, + `app.db-wal`) |
| Backup harian (dalam server yang sama, 14 hari) | `/opt/scanpesan/data/backup/app-YYYY-MM-DD.db` |
| Gambar menu | `/opt/scanpesan/data/menu-photo/` |
| QR DuitNow | `/opt/scanpesan/data/duitnow*` |
| PIN admin/staff, alamat awam | `/opt/scanpesan/config.env` (rahsia, chmod 600) |
| Kunci sesi log masuk | `/opt/scanpesan/data/session-secret` |
| Kod sistem (boleh dipasang semula dari GitHub) | `~/justscan` → disalin ke `/opt/scanpesan` |

## Backup ke luar server (setiap malam)

Backup harian di atas masih dalam droplet yang sama. Jika droplet rosak/terpadam, ia hilang sekali. `pasang/linux/backup-luar.sh` hantar satu fail `.tar.gz` (app.db + gambar menu + QR DuitNow, tanpa PIN) ke luar setiap malam jam 3:30 pagi waktu Malaysia:

```bash
sudo bash /opt/scanpesan/pasang/linux/backup-luar.sh telegram   # ke bot Telegram sendiri (paling mudah)
sudo bash /opt/scanpesan/pasang/linux/backup-luar.sh rclone     # atau ke Google Drive melalui rclone
sudo bash /opt/scanpesan/pasang/linux/backup-luar.sh sekarang   # hantar sekarang
sudo bash /opt/scanpesan/pasang/linux/backup-luar.sh status     # jadual + hantaran terakhir
```

Setiap kali `pasang.sh` dijalankan (update/upgrade), satu backup penuh dihantar dahulu **sebelum** kod baru dipasang (caption "🛠️ Backup sebelum kemas kini"), jadi data boleh dipulihkan jika update bermasalah. Backup malam 3:30 pagi tetap berjalan seperti biasa.

Setiap kali `pasang.sh` dijalankan dengan kod baru, `docs/PROMPT_SISTEM.md` (prompt penuh sistem untuk AI) dan senarai perubahan baru turut dihantar ke bot Telegram yang sama, bersama **laporan sistem PDF bergambar** dalam dua versi: BM (`docs/Laporan_Sistem_JustScan.pdf`) dan English (`docs/JustScan_System_Report_EN.pdf`).

Laporan PDF dijana dengan `npm run laporan` (perlu Chromium + Playwright, jadi jalankan di mesin pembangunan, bukan server). Skrip buka server demo sementara, ambil gambar skrin penonton, staff dan admin, dan cetak laporan A4 BM: ringkasan, aliran kerja, ciri, keselamatan, teknikal dan senarai kemas kini terkini. Jana semula sebelum commit setiap ciri baru.

Video promo menegak (1080×1920, ~39 saat, ada muzik latar) dijana dengan `npm run promo` (perlu Chromium + Playwright + ffmpeg) ke `docs/JustScan_Promo.mp4`, guna gambar skrin sebenar sistem: masalah → imbas QR → pilih kerusi → menu → jejak → skrin staff → admin → justscan.my. Sesuai untuk TikTok, Instagram Reels, WhatsApp status atau ditunjuk kepada HQ. `pasang.sh` hantar video ini ke bot Telegram yang sama **hanya bila video berubah** (bukan setiap kemas kini).

Video promo **untuk pelanggan** (`npm run promo:pelanggan` → `docs/JustScan_Promo_Pelanggan.mp4`, 1080×1920, ~37 saat) hanya tunjuk aliran penonton guna gambar skrin telefon sebenar dari justscan.my dan gambar combo sebenar: lapar tengah wayang → imbas QR di kerusi → menu penuh → combo dari RM20 → tambah item → bayar bila sampai (DuitNow / tunai) → crew hantar terus ke kerusi → justscan.my. Gambar sumber dalam `docs/promo-src/` (status bar, notifikasi dan nama sebenar sudah dibuang); ganti fail dengan nama sama untuk kemas kini gambar. Dihantar ke Telegram dengan cara yang sama (hanya bila video berubah).

### Notifikasi popup staff (Web Push)

Supaya pesanan tidak terlepas bila skrin `/dapur` tertutup, staff terlupa log masuk atau sesi tamat: tekan butang **Popup** di skrin staff sekali pada setiap telefon / tablet. Selepas itu peranti dapat popup (macam WhatsApp) walaupun pelayar ditutup atau skrin terkunci:

- 🍿 **Pesanan baru**: nombor, dewan · kerusi, bilangan item, jumlah, cara bayar, nama penonton
- 📣 **Penonton panggil candy bar**
- ⏰ **Belum disentuh N minit** (sekali, ikut tetapan "amaran belum dimula", lalai 5 minit)

Ketik popup → terus buka skrin staff. Jika skrin staff sedang dibuka dan kelihatan, popup senyap (tidak berbunyi dua kali). Langganan ikut **peranti**, bukan sesi log masuk. Staff yang dinyahaktif / dipadam: langganan perantinya dibuang. Butang berkelip emas selagi popup belum dihidupkan.

- **Android**: Chrome, terus tekan **Popup** → Benarkan.
- **iPhone / iPad** (iOS 16.4+): Safari → Kongsi → **Tambah ke Skrin Utama**, buka JustScan dari ikon itu, log masuk, tekan **Popup** → Benarkan. (Butang tunjuk langkah ini jika dibuka terus dalam Safari.)

Teknikal: `server/push.js` (pustaka `web-push`, kunci VAPID dicipta sekali dalam jadual `settings`, langganan dalam `push_subs`, hanya endpoint perkhidmatan push sebenar diterima), `public/sw.js` (service worker notifikasi sahaja, tiada cache), `public/manifest.webmanifest`, `public/js/staff-push.js`. API: `GET/POST /api/staff/push`, `POST /api/staff/push/off`.

### Amaran Telegram (pemantauan)

Bot Telegram yang sama juga jadi **pemantau sistem**. `pasang/linux/pantau.sh` jalan setiap minit (systemd timer `scanpesan-pantau.timer`, dihidupkan automatik oleh `pasang.sh` / `backup-luar.sh telegram`) dan hantar mesej:

| | Bila |
|---|---|
| 🔴 Kritikal | Sistem tidak menjawab 2 minit (restart automatik pada minit ke-3), Caddy/HTTPS mati, laman tidak boleh dibuka dari internet, pesanan baru tidak disentuh candy bar > 3 minit, pesanan menunggu tapi tiada skrin staff terbuka, ≥ 5 ralat sistem dalam 5 minit, disk ≥ 90% |
| 🟠 Amaran | ≥ 3 pesanan lewat, ≥ 10 PIN/kata laluan salah dalam 15 minit, ≥ 25 cubaan pesan tanpa imbas QR dalam 10 minit, ≥ 5 pesanan ditolak (dapur penuh), sijil HTTPS < 14 hari, RAM < 8%, disk ≥ 80%, backup malam > 26 jam |
| ⚠️ Sekali | Sistem crash dan hidup semula sendiri (dengan ralat terakhir) |
| ⏰ / ✅ | Peringatan setiap 15 minit (kritikal) / 60 minit (amaran) jika masih berlaku; "Selesai" bila pulih |
| 🌙 📄 | **Laporan penutupan harian** selepas operasi tutup: mesej bertaip (jualan, pesanan, DuitNow/tunai, purata hantar, lewat, rating, jam paling sibuk, terlaris, tunai ikut staff, bayaran belum dipadan) **dan fail PDF** (kad KPI, bayaran, tunai ikut staff, carta pesanan ikut jam, semua item, ikut dewan, crew, pesanan batal, komen rating rendah) |

```bash
sudo bash /opt/scanpesan/pasang/linux/pantau.sh uji         # hantar mesej ujian + keadaan semasa
sudo bash /opt/scanpesan/pasang/linux/pantau.sh status      # lihat masalah semasa di skrin
sudo bash /opt/scanpesan/pasang/linux/pantau.sh senyap 60   # senyap 60 minit (penyelenggaraan)
sudo bash /opt/scanpesan/pasang/linux/pantau.sh buang       # hentikan
```

Laporan penutupan dikira ikut **hari operasi** (dari waktu tutup semalam hingga waktu tutup hari itu, jadi pesanan selepas tengah malam masuk hari yang betul) dan dihantar 15 minit selepas tutup bila tiada pesanan aktif, atau 60 minit selepas tutup walau apa pun. Sekali sehari; jika Telegram gagal, dicuba lagi minit seterusnya.

App tidak pegang token Telegram: ia hanya kira masalah operasi di `GET /api/health/detail` (hanya dari server sendiri, bukan melalui Caddy, dengan kunci `data/health.key`). `GET /api/health` awam pulang `{ ok: true }` sahaja.

Pulih dari fail itu (server sama atau server baru selepas `pasang.sh`): `sudo bash /opt/scanpesan/pasang/linux/pulih.sh justscan-backup-....tar.gz`. Pangkalan data, gambar menu dan QR DuitNow dipulihkan sekali.

## Tetapan (environment variables)

| Nama | Default | Keterangan |
|---|---|---|
| `PORT` | `3000` | Port server |
| `ADMIN_PIN` | `0000` | **Tukar sebelum guna sebenar** |
| `STAFF_PIN` | `1234` | PIN staff bersama, untuk staff yang belum ada PIN sendiri (Admin → Staff). **Tukar** |
| `PUBLIC_URL` | URL pelayar | Alamat awam yang dimasukkan ke dalam QR, contoh `https://pesan.wayangku.my` |
| `DATA_DIR` | `./data` | Pangkalan data SQLite, imej DuitNow dan kunci sesi |
| `BACKUP_DIR` | `data/backup` | Backup automatik setiap jam, satu fail sehari |
| `BACKUP_KEEP_DAYS` | `14` | Bilangan hari backup disimpan |
| `SESSION_SECRET` | auto | Dijana sendiri dan disimpan dalam `data/session-secret` |

## Keselamatan admin (kata laluan + OTP)

Tab **Admin → Keselamatan**. Buat sekali sahaja, sebaik sahaja kemas kini:

1. Pasang **Google Authenticator** / **Microsoft Authenticator** / **Authy** di telefon pemilik.
2. Masukkan PIN admin semasa → **Sediakan authenticator** → imbas QR → masukkan kod 6 digit.
3. **Simpan 8 kod pemulihan** yang dipapar (sekali sahaja). Tulis/cetak, simpan bukan di kaunter.
4. **Tukar kata laluan admin** (min 8 aksara) dengan kod OTP. Selepas itu PIN `ADMIN_PIN` dalam config.env tidak diterima lagi, dan semua peranti lain yang log masuk admin dilog keluar.

- Tukar kata laluan dan tukar telefon authenticator **wajib kod OTP** dari telefon pemilik. Staff yang tahu PIN atau terjumpa iPad yang masih log masuk admin tidak boleh menukarnya.
- **Lupa kata laluan**: di `/login` pilih Admin → **Lupa kata laluan?** → kod OTP (atau satu kod pemulihan) + kata laluan baru.
- Cubaan salah 5 kali dalam 15 minit dari satu IP akan disekat 15 minit.
- Telefon **dan** kod pemulihan hilang: `cd ~/justscan && sudo bash pasang/linux/reset-admin.sh` (taip RESET). Admin kembali guna PIN dalam config.env (`sudo grep ADMIN_PIN /opt/scanpesan/config.env`) dan sediakan semula.

## Setup pertama kali

1. Isi `Template_Setup_Wayang.xlsx`: Dewan, Susun_Atur_Kerusi, Jadual_Tayangan, Menu, Staff dan Tetapan. Baris kuning ialah contoh.
2. Log masuk ke `/admin`, kemudian buka tab **Import Excel** dan seret fail tersebut. Ralat akan dipaparkan ikut tab dan baris.
3. (Pilihan) Tab **QR & DuitNow**: muat naik satu gambar QR DuitNow jika mahu staff tunjuk QR yang sama pada telefon. Tanpanya, penonton imbas QR staff sendiri dan staff tekan **Bayaran QR diterima**, sama seperti tunai.
4. Buka `/poster`, cetak, dan tampal di kerusi, lobi atau skrin iklan.
5. Jadual tayangan boleh diimport semula setiap minggu. Tayangan yang sama dikemas kini, tidak berganda.

### Kunci PIN + OTP admin (satu kunci untuk semua bahagian sensitif)

- **Editor pelan dewan**, **tutup / buka kerusi rosak**, **tambah / sunting staff & PIN** dan import Excel yang mengubah susun atur kerusi perlukan kata laluan/PIN admin **dan** kod OTP authenticator (atau kod pemulihan).
- Sahkan sekali sahaja: semua bahagian itu terbuka. Bar hijau **🔓 Mod admin terbuka** di bawah skrin tunjuk baki masa; terkunci sendiri selepas 10 minit tanpa digunakan (setiap perubahan memanjangkan masa). Tekan **Kunci sekarang** bila siap.
- Perlu sediakan authenticator di tab Keselamatan dahulu. Matikan / hidupkan "Aktif" staff tidak perlu kunci (supaya boleh sekat staff dengan cepat).

### Padanan bayaran (Admin → Hari ini)

- Senarai setiap bayaran yang diterima pada tarikh itu: masa, nombor pesanan, kerusi, cara bayar (DuitNow / Tunai / Online), jumlah dan staff yang kutip.
- Pengurus semak DuitNow dengan **penyata bank** (rujukan = nombor pesanan, cth. A012; penonton diminta tulis nombor ini di ruangan rujukan) dan tunai dengan **laci**, kemudian tanda **Sepadan**. Butang **Tanda semua sepadan** untuk satu cara bayar bila jumlah sudah sama.
- Pesanan yang dibayar dengan cara lain daripada pilihan penonton ditanda ⇄ (contoh pilih tunai, bayar DuitNow) untuk disemak dengan staff.
- Tapis: Semua / Belum disemak / DuitNow / Tunai. **Muat turun CSV** untuk Excel atau pihak akaun.

### Payment gateway (soket, menunggu keputusan HQ)

- Lalai `PAYMENT_PROVIDER=manual`: tiada bayaran online, sama seperti sekarang.
- Gateway (iPay88, Billplz, Curlec, Stripe ...) ditambah sebagai satu penyedia dalam `server/payments.js` (`create` buat bil, `verify` sahkan tandatangan webhook). Endpoint sudah tersedia: `POST /api/public/orders/:id/pay` (pulang url halaman bayar) dan `POST /api/pay/webhook/<penyedia>` (tanda dibayar bila rujukan + jumlah sepadan, idempoten). Pesanan dibayar online kekal "Online" bila staff tandakan sampai dan muncul dalam padanan bayaran dengan rujukan gateway.
- Bila HQ pilih gateway: tulis penyedia itu, tambah butang "Bayar online" pada halaman pesanan, set `PAYMENT_PROVIDER`.

### Staff & PIN sendiri (Admin → Staff)

- Tekan **+ Tambah staff**: nama (seperti staff taip semasa log masuk), peranan Dapur/Runner, **PIN 4 hingga 8 nombor**, telefon dan syif (pilihan). PIN disimpan dalam bentuk hash (scrypt), admin pun tidak boleh baca semula, hanya tukar.
- **Sunting**: ubah nama/peranan/syif, tetapkan PIN baru, atau buang PIN sendiri (kembali ke PIN bersama).
- **🗑 Padam staff** (dalam Sunting): staff tanpa sejarah pesanan dipadam terus. Staff yang pernah hantar/kutip/batal pesanan disembunyikan dan dinyahaktif; laporan lama tunjuk "Nama (dipadam)" dan nama asal boleh ditambah semula. Staff yang sedang pegang pesanan aktif tidak boleh dipadam. Tukar PIN atau matikan **Aktif** terus menamatkan sesi staff itu yang sedang log masuk.
- **Log masuk PIN sahaja**: staff pilih Staff dan taip PIN; tiada nama. Sebab itu PIN mesti **unik** (sistem tolak PIN yang sudah digunakan staff lain). Cadangan 6 nombor.
- Staff yang ada PIN sendiri **tidak boleh** guna PIN bersama. Staff lama tanpa PIN sendiri masih guna `STAFF_PIN`: selepas taip PIN bersama, ruangan nama muncul (nama diingat di telefon itu).
- Suis **Benarkan nama baru log masuk sendiri**: hidup (asal) = nama baru dengan PIN bersama dicipta sendiri seperti dahulu; mati = hanya staff dalam senarai boleh log masuk. Cadangan: tambah semua staff dengan PIN sendiri, kemudian matikan suis ini.
- 10 kali PIN salah dari satu alamat IP dalam 15 minit = disekat 15 minit. Staff di WiFi panggung yang sama berkongsi had ini, jadi elakkan main-main teka PIN.

### Kerusi rosak / ditutup sementara (Admin → Dewan & jadual)

- Pilih dewan, **ketik kerusi pada pelan** (atau taip cth. F5, F6), pilih **tempoh** (2 jam, 1/3/7/30 hari, tarikh & masa tertentu, atau sehingga dibuka semula) dan sebab (Rosak, Kotor / basah, Penyelenggaraan ...), tekan **Tutup kerusi**.
- Penonton nampak kerusi itu gelap dengan ✕ ("Rosak / ditutup") dan tidak boleh pesan atau tukar ke kerusi itu (pelayan pun tolak). Pelan penonton yang sedang terbuka dikemas kini serta-merta.
- Kerusi dibuka sendiri bila tempoh tamat. Tekan **Buka semula** dalam senarai untuk buka lebih awal.
- Tutup / buka semula kerusi perlukan **PIN + OTP admin** (kunci yang sama dengan editor pelan dan urus staff). Senarai kerusi ditutup boleh dilihat tanpa kunci.

### Editor pelan dewan (Admin → Dewan & jadual)

- Tekan **Sunting pelan** pada mana-mana dewan, atau **+ Tambah dewan** untuk dewan baru. Tak perlu Excel.
- **Dikunci:** sebelum editor dibuka, admin perlu isi **kata laluan/PIN admin + kod OTP authenticator** (atau kod pemulihan). Authenticator mesti disediakan di tab Keselamatan dahulu. Kunci terbuka 10 minit (dipanjangkan bila digunakan) (kunci yang sama dengan tutup kerusi dan urus staff; tekan **Kunci sekarang** pada bar hijau bila siap). Import Excel yang **mengubah** susun atur kerusi dewan sedia ada juga minta PIN + OTP; dewan baru / setup pertama tidak.
- Sebelah kiri: kod, nama, pintu masuk, jenis, nota, dan senarai baris (nama baris, kerusi dari–hingga, Biasa/Beanie). Butang ↑ ↓ susun baris (baris paling atas = paling dekat skrin), ✕ padam baris, **+ Tambah baris** / **+ 5 baris** salin julat baris terakhir.
- Sebelah kanan: pratonton pelan sebenar (sama dengan telefon penonton dan peta crew). **Ketik kerusi** untuk buang/kembalikan (tiang, ruang kosong). **Ketik celah di jalur atas** untuk letak atau buang lorong. Butang **Auto** kembali ke lorong automatik (ikut baris depan).
- Dewan Beanie dipapar sama seperti pelan tiket: satu sofa ungu = dua nombor (1–2, 3–4, 5–6); ketik sofa untuk buang/kembalikan kedua-dua nombor. Tiada jalur lorong untuk Beanie.
- Bila simpan, jika ada pesanan aktif pada kerusi yang dibuang, admin diminta sahkan dahulu.
- Setiap kali simpan (atau import Excel), pelan lama disimpan sebagai **versi lama** (maks 20 setiap dewan) dan boleh **Pulihkan**.

## Peraturan yang sudah ada

- Kerusi disemak ikut susun atur dewan. Kerusi yang tiada (contoh F9) akan ditolak.
- Pesanan dibuka 30 minit sebelum tayangan dan ditutup 30 minit sebelum tamat. Kedua-dua tempoh boleh diubah.
- Setiap kerusi hanya boleh ada satu pesanan aktif. Ada juga had pesanan serentak di dapur.
- Tunai: tiada had nilai secara lalai (`cash_limit_rm` = 0). Admin boleh set had di Tetapan (contoh 80); pesanan tunai melebihi had mesti guna QR.
- Jika staff tekan "Tiada orang di kerusi", pesanan dibatalkan dan kerusi serta telefon itu disekat 2 minit sahaja (boleh ubah di Admin › Tetapan). Penonton yang ke tandas boleh pesan semula selepas itu.
- **Elak pesanan palsu.** QR poster ada kod rahsia (`?k=...`). Penonton boleh imbas dengan aplikasi Kamera, atau tekan **Buka kamera & imbas QR** di laman (pengimbas dalam pelayar, perlu HTTPS). Penonton hanya boleh pesan selama 180 minit selepas imbas QR. **Selepas pesanan pertama, penonton ada 10 minit sahaja untuk pesan lagi atau tambah item**; selepas itu imbasan "dimatikan" dan perlu imbas QR semula (pesanan seterusnya tidak memanjangkan 10 minit itu). Halaman jejak tunjuk kira detik "Boleh pesan lagi dalam masa 8:12"; bila tamat, sejarah pesanan (**Pesanan saya**) masih boleh dibaca dan skrin imbas ada butang **Lihat pesanan saya**. Imbas semula dari butang Pesan lagi / Tambah item kekalkan pesanan asal. Tetapan: Admin › Tetapan › *Boleh pesan lagi selepas pesanan pertama* (0 = tiada had). Pelayar dialihkan ke alamat bersih, jadi membuka semula dari sejarah pelayar di rumah selepas tamat tempoh tidak boleh pesan. Setiap telefon boleh ada 2 pesanan aktif sahaja. Semua had boleh diubah di Admin › Tetapan (0 = matikan). Jika gambar QR tersebar, tekan **Tukar kod QR** di Admin › QR dan cetak semula poster.
- Laporan harian merangkumi jualan, pecahan QR dan tunai, tunai ikut runner, item terlaris dan purata masa hantar.
- **Nama penonton (pilihan).** Penonton boleh isi nama di langkah sahkan; runner nampak "Panggil: Aina" di skrin staff. Nama diingat di telefon untuk pesanan seterusnya, dan boleh dicari di Sejarah pesanan.
- **Masa tambahan.** Staff tekan **+ Masa** pada pesanan (Baru, Sedang sedia atau Siap), pilih +3/5/10/15 minit dan sebab (atau tulis sendiri). Penonton nampak terus anggaran baru dan sebabnya di halaman jejak; telefon bergetar. Direkod dalam Sejarah pesanan dan CSV.
- **Bunyi notifikasi penonton.** Halaman jejak berbunyi (dan bergetar) bila staff tambah masa, bila pesanan siap/dalam perjalanan, bila sampai dan bila dibatalkan. Butang loceng di bawah tiket untuk hidup/matikan; iPhone perlukan satu ketik dahulu. Bunyi hanya keluar semasa halaman dibuka (bukan semasa skrin dikunci).
- **Skrin wayang hidup.** Skrin di peta jejak bercahaya, berkelip dan bertukar warna (biru, jingga, merah jambu, hijau) macam filem sedang ditayang, dengan pancaran cahaya ke arah penonton.
- **Kerusi berkelip.** Di peta jejak, kerusi penonton berkelip dengan gelang cahaya dan pin merah melompat (berhenti bila sampai).
- **Ketik crew.** Gelembung "Sentuh saya!" (EN: "Touch me!") berkelip atas crew; hilang selepas disentuh dan keluar semula bila status berubah atau ada masa tambahan. Di halaman jejak, penonton boleh ketik watak crew (di peta atau di candy bar) atau butang "Ketik crew" untuk lihat apa yang sedang disediakan/dibawa: gambar item, kuantiti, pilihan, nota dan jumlah, dengan ayat crew ikut status.
- **Skrin staff.** Latar panggung malap, jam, tanda "Langsung" (merah bila sambungan putus), kad ringkasan (baru masuk, dalam proses, sampai 30 minit terakhir, purata masa sampai), kolum berwarna dengan kiraan, kartun bila kolum kosong, dan tiket dengan kerusi besar, gambar item dan bar masa (hijau → kuning → merah bila hampir/lewat sasaran).
- **Trend jualan.** Admin → Hari ini: graf bar jualan harian (7/14/30/90 hari, RM atau bilangan pesanan) berakhir pada tarikh dipilih, dengan jumlah, purata sehari, hari terbaik dan perbandingan dengan tempoh sebelumnya. Halakan tetikus/jari pada bar untuk butiran; ketik bar untuk buka laporan hari itu. "Lihat jadual" untuk angka penuh.
- **Cetak laporan.** Admin → Hari ini → pilih tarikh → **🖨️ Cetak laporan**. Laporan A4 hitam putih: jumlah jualan, QR/tunai, status pesanan, tunai setiap staff dengan ruang tandatangan, semakan tunai dalam laci, jualan setiap item, pesanan dibatalkan dan tandatangan pengurus. Boleh juga "Simpan sebagai PDF" dari tetingkap cetak.
- **Amaran pesanan lewat dimula.** Pesanan yang masih di kolum Baru melebihi had (lalai 5 minit, Tetapan > "Bunyi amaran bila pesanan belum dimula", 0 = tidak): bunyi penggera khas (sekali bila melepasi had, kemudian setiap minit selagi belum dimula), jalur merah di atas skrin staff dengan senarai pesanan, dan tiket bertanda "⏰ Belum dimula". Hilang sebaik staff tekan Mula sedia.
- **Peta hantaran runner.** Bila runner bawa satu atau lebih pesanan, skrin staff tunjuk pelan dewan dengan semua kerusi yang perlu dihantar, ditanda pin bernombor 1, 2, 3 ikut susunan paling dekat dengan pintu masuk, dan satu laluan melalui semuanya. Crew berjalan di sepanjang laluan ikut masa sejak runner ambil pesanan, sama seperti di telefon penonton (untuk satu hantaran, kedudukannya sama). Kad "Hantar sekarang" disusun ikut nombor yang sama. Pesanan dari dewan berlainan dapat peta sendiri. Di tablet peta di sebelah kanan; di telefon runner peta di atas kad. Peta dan kad ini terletak terus di bawah tab Hantar; kotak "Belum ada yang perlu dihantar" disorok selagi runner masih ada hantaran. Kerusi kumpulan yang bersebelahan dalam satu baris ditanda dengan satu bingkai bercahaya (bukan bulatan bertindih). Di tablet/TV, kad dan peta jadi dua bahagian berasingan setinggi skrin yang skrol sendiri; jika ada lebih dari satu dewan, butang "Cinema 1 · Cinema 2" di atas peta lompat terus ke pelan dewan itu.
- **Tambah item ke pesanan sama.** Selagi pesanan belum siap (Baru atau Sedang sedia), penonton nampak butang **➕ Tambah item ke pesanan ini** di halaman jejak. Butang ini terus buka menu (tanpa pilih kerusi; imbas QR semula hanya jika tempoh pesan lagi 10 minit sudah tamat). Item tambahan masuk ke pesanan yang sama, dihantar sekali, dan dibayar sekali dengan cara bayar asal (had tunai tetap terpakai). Candy bar dapat bunyi, toast dan tiket berkelip dengan tanda "➕ Item ditambah"; item baru ditanda "+ Tambahan". Maksimum 5 kali tambah setiap pesanan. Selepas siap, penonton perlu buat pesanan baru selepas pesanan pertama sampai.
- **Pesan lagi (penonton yang sama).** Selepas pesanan siap, dihantar atau sampai, halaman jejak tunjuk butang **🍿 Pesan lagi ke kerusi ini**: terus ke menu untuk kerusi dan tayangan yang sama (imbas QR semula hanya jika tempoh pesan lagi 10 minit sudah tamat), nama diisi sendiri, cara bayar boleh dipilih. Pesanan baru disimpan dalam kumpulan yang sama dan penonton nampak senarai **Pesanan anda** (semua pesanan dengan status masing-masing). Di skrin staff, tiket dan kad tunjuk "🔁 Pesanan ke-2 penonton ini · pertama #A001". Peraturan satu pesanan aktif setiap kerusi tidak menghalang pesan lagi.
- **Banner crew di telefon penonton.** Bila crew bawa lebih dari satu pesanan, atas pelan dewan ada banner "Crew sedang hantar N pesanan" dengan pecahan ("2 dalam dewan ini · 1 di Cinema 1") dan kiraan sampai (cth. 1/3). Kerusi bersebelahan dalam satu kumpulan dibalut satu bingkai bercahaya (bukan bulatan bertindih). Kelipan kerusi guna animasi SMIL dalam SVG supaya jalan di Safari iPhone/iPad.
- **Nombor pesanan atas kerusi.** Peta hantaran staff dan peta penonton tunjuk label nombor pesanan (cth. #A035) di atas pin kerusi. Beberapa pesanan ke kerusi yang sama dikongsi satu pin dan satu nombor hentian, dengan label "#A001 + #A002". Di peta hantaran staff, label kuning itu ada baris kedua dengan nombor kerusi (cth. "Kerusi J12"), jadi crew tak perlu kira baris dan lajur. Untuk kerusi barisan depan, label diletak di bawah kerusi supaya tidak terpotong.
- **Halaman tambahan (add-on).** Aliran pesanan kini 4 langkah: kerusi → menu → **tambahan** → sahkan. Halaman tambahan menunjuk **semua item ala carte** (apa-apa kategori selain Combo/Bundle/Duo/Set/Pakej), termasuk yang sudah dalam troli (dengan kuantiti), dengan senarai troli dan butang "Tak perlu, teruskan". Jika tiada item, terus ke sahkan. Juga digunakan dalam mod Tambah item dan Pesan lagi. Suis **Add-on** di Admin › Menu menambah item lain (contohnya combo) ke halaman itu, ikut susunan menu. Import Excel tidak memadam tanda Add-on.
- **Rating penonton.** Selepas pesanan sampai, halaman jejak minta rating 1–5 bintang dan komen pilihan (sekali sahaja). Admin › Laporan tunjuk purata, taburan bintang, rating ikut runner dan komen terkini (rating 1–2 ditanda merah).
- **Amaran pesanan hampir tutup.** Dalam 10 minit terakhir sebelum pesanan untuk tayangan ditutup, penonton nampak jalur oren melekat di atas ("Pesanan tutup dalam N minit, hantar sebelum HH:MM") dan kad dewan bertanda "⏰ Tutup dalam N min". Selepas tutup, jalur bertukar merah.
### Popcorn berjalan atas bar progress

- Bar 4 bahagian di halaman pesanan penonton: popcorn 🍿 berjalan terhuyung-hayang di hujung bar hijau yang sedang diisi.
- Bila pesanan sampai, popcorn duduk di hujung bar dan melompat. Bar hijau dengan sedikit kecerunan.

### Kumpulan: satu pesanan untuk beberapa kerusi

- Langkah 1 ada tiga kotak: **Baris**, **Nombor** dan **Hingga (ramai)**. Datang bertiga di N2, N3, N4: Baris N, Nombor 2, Hingga 4. Seorang: biarkan Hingga kosong.
- **Pelan kerusi** di bawahnya: tekan kerusi pertama, kemudian kerusi terakhir dalam baris yang sama untuk julat. Kerusi dipilih menyala (kuning), kerusi utama (hantar ke sini) merah jambu. Tekan kerusi utama sekali lagi untuk kosongkan. Pelan dan kotak input sentiasa sama.
- Taip berterabur pun tak apa: Nombor 8, Hingga 6 disusun sendiri jadi 6 hingga 8 (kotak berkelip sekejap). Server juga menyusun kerusi tambahan.
- Label ringkas di mana-mana: **N2–N4** (halaman pesanan, skrin staff, kad runner, peta, resit, laporan).
- Peta penonton dan peta runner menyalakan semua kerusi kumpulan; pin dan crew ke kerusi utama.
- Kerusi dalam kumpulan dikira "ada pesanan" (orang lain tidak boleh pesan ke N3 semasa pesanan N2–N4 aktif). "Tiada orang" menyekat semua kerusi kumpulan.
- Tetapan admin: `group_max_seats` (lalai 8, 1 = satu kerusi sahaja). Tukar dewan/kerusi juga sokong kumpulan (lihat bawah).

### Padam data test (Admin → Tetapan)

- Kotak merah **🗑️ Padam data test** di bawah Backup data.
- Padam semua pesanan (termasuk rating, laporan jualan, sejarah) dan sekatan kerusi/telefon. Nombor pesanan bermula semula dari **A001**.
- Tidak dipadam: menu, gambar, dewan, susun atur kerusi, jadual, staff, tetapan, QR dan DuitNow.
- Keselamatan: perlu kata laluan/PIN admin, taip `PADAM` dan **kod OTP dari aplikasi authenticator** (atau satu kod pemulihan), kemudian sahkan sekali lagi. Jika authenticator belum disediakan (tab Keselamatan), padam disekat. Backup penuh disimpan dahulu sebagai `data/backup/sebelum-padam-TARIKH_MASA.db`.
- Nak kembalikan data lama (jika tersilap padam):
  ```
  sudo systemctl stop scanpesan
  cd ~/justscan/data && rm -f app.db-wal app.db-shm
  cp backup/sebelum-padam-TARIKH_MASA.db app.db
  sudo systemctl start scanpesan
  ```

### Crew gembira selepas sampai

- Bila pesanan sampai (runner tekan bayaran diterima), crew dalam pelan dewan penonton lepaskan dulang popcorn, angkat dua tangan melambai, senyum lebar dan melompat-lompat di kerusi dengan bintang berkelip. Animasi guna SVG terus (SMIL) supaya jalan di Safari iPhone; telefon dengan "Kurangkan Gerakan" dapat lompatan kecil yang perlahan.
- Pin kerusi disorok supaya crew nampak jelas; laluan dimalapkan.
- Gambar crew dalam popup "Sentuh saya!" pun ikut gaya gembira.
- Semua watak crew (skrin staff, peta dewan penonton, candy bar, popup crew, peta runner) ialah watak kartun crew yang dilukis sendiri, menghadap sisi, dengan baju seragam navy berpaip biru muda, lanyard + kad ID dan tag nama. Animasi jalan penuh: kaki melangkah dengan lutut bengkok, tangan berhayun, badan melantun dan condong ke depan, dulang popcorn + air terbuai, popcorn melompat dan habuk di kaki. Dia berpusing ikut arah jalan. Bila sampai dia berdiri pegang dulang (mata berkelip), dan selepas hantar dia melompat dengan dua tangan ke atas. Di skrin staff dia melambai (kolum Baru kosong) dan berjalan perlahan di tempat (kolum Hantar). Di peta runner staff, crew kini betul-betul berjalan (dahulu hanya meluncur).

### Skrin "Terima kasih!" selepas bayaran

- Kad Hantar runner ada satu butang **Kutip bayaran** (dengan jumlah) sahaja. Bila ditekan, sistem kesan sendiri cara bayar yang penonton pilih semasa pesan (DuitNow QR atau tunai) dan rekod dalam laporan.
- Runner tekan **Kutip bayaran**: skrin iPad/telefon runner keluar animasi penuh: tanda ✓ dilukis, huruf "Terima kasih!" melompat, popcorn dan bintang meletup, jumlah bayaran, nombor pesanan, kerusi dan nama penonton, bunyi loceng.
- Telefon penonton pada masa yang sama keluar skrin "Terima kasih!" dengan jumlah dibayar dan "Selamat menonton!" (sekali sahaja setiap pesanan).
- Tutup sendiri selepas ~3 saat, atau ketik untuk tutup.

### Nama dewan dan jumlah kerusi

- Pelan dewan (halaman pesanan penonton dan peta hantaran runner) tunjuk nama dewan dan jumlah kerusi di sudut bawah, bertentangan dengan kotak Candy Bar.
- Kad pilih dewan dan popup tukar dewan/kerusi juga tunjuk jumlah kerusi setiap dewan.
- Jumlah dikira dari susun atur Excel (tolak nombor kerusi yang tiada).
- Bila penonton tukar dewan, pelan dewan terus dilukis semula dengan dewan dan jumlah kerusi baru.

### Resit penonton

- Selepas pesanan sampai, halaman pesanan ada butang **🧾 Simpan resit**.
- Resit dijana sebagai gambar PNG terus dalam telefon (nama pawagam, nombor pesanan, tarikh dan masa, dewan, kerusi, nama, runner, item dengan pilihan, jumlah, cara bayar).
- **Simpan / Kongsi**: iPhone/Android buka menu kongsi (ada "Simpan Imej" / WhatsApp); komputer terus muat turun `resit-A001.png`. Boleh juga tekan lama pada gambar untuk simpan.
- Ikut bahasa yang dipilih (BM / EN).

### Penonton tukar dewan / kerusi (tersalah pilih)

- Halaman pesanan ada butang **Salah dewan atau kerusi? Tukar di sini** selagi pesanan belum sampai (Baru, Disediakan, Siap, Dalam perjalanan).
- Popup: pilih dewan, baris dan nombor kerusi. Ada semakan kerusi wujud, dan tunjuk "C6 → B5" sebelum tekan **Tukar kerusi**.
- Kumpulan: popup ada kotak **Hingga (ramai)** dan pelan kerusi yang boleh ditekan. Kerusi sekarang (cth. C6–C8) terisi sendiri bila popup dibuka. Nombor berterabur disusun sendiri. Boleh tukar kumpulan ke kerusi lain, tambah/kurang kerusi (had `group_max_seats`), atau jadi seorang. Kerusi sendiri boleh bertindih dengan kerusi baru; kerusi orang lain ditolak.
- **Sejarah (elak penipuan):** setiap tukar dewan/kerusi direkod kekal (masa, dari, ke) dalam lajur `move_log`.
  - Fon penonton: kad **Sejarah pesanan ini** (dibuat ke mana, setiap tukar, sedia, dibawa oleh siapa, sampai, bayar/batal) dengan nota "rekod tidak boleh diubah".
  - Fon penonton: kad **Pesanan saya dari telefon ini** (3 terbaru + butang Lihat semua; 30 hari, maks 30) dengan tag "Tukar 2×" / "Anda batalkan". Ikut sesi telefon + senarai yang disimpan dalam telefon (`POST /api/public/my-orders`).
  - Skrin staff: tag "Kerusi ditukar 2×" dengan rantaian penuh (C6 → E6 → B5).
  - Admin > Sejarah: ikon 🔄 bilangan tukar, butiran setiap tukar; CSV ada lajur "Batal oleh penonton" dan "Tukar dewan/kerusi".
- Dalam popup batal, bila pilih "Tersalah kerusi atau dewan", keluar jalan pintas **Tak perlu batal. Tukar dewan / kerusi sahaja**.
- Had tukar: tetapan admin `customer_move_limit` (lalai 2 kali, 0 = mati). Pesanan "Pesan lagi" ke kerusi yang sama ikut ditukar sekali.
- Skrin candy bar: **alarm kuat** (bunyi sama macam amaran lambat) dengan popup berjalur kuning **KERUSI DITUKAR!**, kerusi lama dicoret, kerusi baru besar. Alarm berulang setiap 12 saat sehingga staff tekan **Faham, kerusi baru**. Kalau runner sedang hantar, ada peringatan untuk beritahu runner.
- Tiket dan kad runner tunjuk tag "🔄 Kerusi ditukar · dulu Cinema 2 · C6". Peta hantaran ikut kerusi baru.

### Penonton batal pesanan sendiri

- Dalam masa **2 minit** selepas pesan (tetapan admin `Penonton boleh batal (minit)`, 0 = mati), halaman pesanan papar butang **Batal pesanan** dengan kiraan masa.
- Butang hilang sebaik candy bar tekan mula sedia, atau selepas masa tamat. Server juga menolak.
- Penonton wajib pilih sebab (Tersalah pilih item, Tersalah kerusi atau dewan, Tukar fikiran, Nak keluar dari panggung, Lain-lain) dan boleh tulis maklumat tambahan.
- Skrin candy bar terus keluar popup merah **Penonton batalkan pesanan** dengan kerusi, nombor, nama, sebab dan item (bunyi amaran). Tekan **Faham** untuk tutup. Senarai selesai tunjuk "dibatalkan penonton (sebab)".

- **Butang panggil candy bar (kecemasan).** Bila pesanan masih belum dimula selepas had (lalai 3 minit, Tetapan > "Butang panggil candy bar", 0 = tidak), penonton nampak butang **🚨 Panggil candy bar** di halaman jejak. Boleh tekan sekali sahaja. Skrin staff terus jadi merah berkelip dengan siren kecemasan tanpa henti dan butiran pesanan, sampai staff tekan **Mula sedia sekarang** atau **Faham, berhenti siren**. Jika audio tablet tergantung (skrin malap, tukar aplikasi), muncul butang kuning "🔊 Ketik di sini untuk bunyikan siren"; sentuh mana-mana bahagian skrin merah untuk bunyikan. Penonton nampak "Candy bar sedang dipanggil…" kemudian "✅ Candy bar dah terima panggilan anda".
- **Amaran pesanan besar.** Bila satu pesanan ada jumlah item sekurang-kurangnya nilai di Tetapan (lalai 5, 0 = tidak), skrin staff keluarkan popup "Pesanan besar!" (kekal sehingga staff tekan Faham), bunyi amaran khas selepas loceng, getar, dan tiket bertanda jalur oren. Pesanan biasa hanya loceng.
- **Suara staff.** Hanya untuk pesanan besar: selepas amaran, iPad menyebut pesanan (cth. "Pesanan besar. 6 item. Cinema 1, kerusi F 7. 3 Royale Popcorn Combo, ..."). Guna suara Melayu peranti jika ada (iPhone/iPad: Tetapan > Kebolehcapaian > Kandungan Dituturkan > Suara > Melayu). **Mati secara lalai**: admin hidupkan di Tetapan > "Suara di skrin staff". Bila dihidupkan, butang "Suara" muncul di skrin staff untuk hidup/mati pada iPad itu sahaja.
- **Bunyi skrin staff.** Jika audio tergantung (skrin dikunci, tukar aplikasi, panggilan masuk), tirai "Ketik di mana-mana untuk mula" keluar semula supaya staff tahu bunyi perlu dihidupkan; satu ketik memulihkannya. Bunyi tetap keluar walaupun suis senyap iPhone/iPad dihidupkan (Safari 16.4+).
- **Sejarah pesanan** (Admin → Sejarah pesanan): cari pesanan lama ikut tarikh, nombor (A012), kerusi (E17 atau baris E), dewan, status atau bayaran. Tekan satu baris untuk garis masa penuh (dipesan, mula sedia, siap, dibawa, sampai), siapa hantar, siapa kutip bayaran, siapa batal dan sebabnya, nota penonton dan kod telefon. Butang "Muat turun CSV" buka terus dalam Excel.

## Had Fasa 1

- Lokasi runner di peta ditunjukkan ikut status, bukan GPS.
- Bayaran DuitNow QR disahkan secara manual: staff semak notifikasi bank kemudian tekan **Bayaran QR diterima**, dan pesanan terus selesai.
- Semua staff guna satu PIN bersama.

## Struktur

```
server/   index.js (mula), app.js (API + socket), orders.js, logic.js, db.js, importExcel.js
public/   halaman penonton, dapur, runner, admin, poster (js/art.js: ilustrasi makanan)
scripts/  demo.js
test/     ujian logik dan API
```

## Cache telefon selepas kemas kini
Halaman HTML dihantar dengan `Cache-Control: no-cache`, dan setiap pautan `/css/*` dan `/js/*` diberi `?v=<cap jari kandungan>`.
Jadi selepas `git pull` + pasang semula, telefon penonton terus guna CSS/JS baru (tak perlu clear cache Safari).

## Animasi comel
- **Maskot popcorn** (`SP.popMascot(mode, size)` dalam common.js): tong popcorn bermuka, mata berkelip. `walk` = kaki dan tangan melangkah; `cheer` = tangan diangkat, melompat. Animasi SMIL dalam SVG supaya berjalan di Safari iPhone.
- **Bar progress:** maskot berjalan di hujung bar hijau dengan jejak bijirin popcorn; bila sampai dia melompat dan popcorn meletup keluar.
- **Crew dalam pelan dewan:** semasa berjalan kaki melangkah, badan beralun, dulang bergoyang, bijirin popcorn melompat dari dulang, garis laju di belakang. Bila sampai: melompat, melambai dan hati kecil terapung.
- **Skrin Terima kasih:** maskot melompat dengan lencana ✓, popcorn senyum jatuh macam salji, hati terapung naik, huruf melantun masuk dan beralun.
- **Sejarah pesanan:** baris muncul satu-satu, garis masa "mengisi" ke bawah, ikon 🔄 berpusing sekali, item terbaru berdenyut. Hanya baris baru dianimasikan.
- **Memuatkan:** maskot popcorn melompat dengan titik bergerak (`SP.loadingMascot(el)`), di halaman pesanan dan senarai dewan.
- **Pesanan dihantar!:** kali pertama buka pesanan baru (kurang 2 minit, sekali setiap pesanan): maskot gembira, tiket 🎟️ terbang, bintang. Ketik untuk tutup.
- **Maskot sedih** (`popMascot('sad')`) dengan air mata menitis bila pesanan dibatalkan.
- **Ikon status melantun masuk** setiap kali status bertukar, dan **minit ETA bergolek** bila nombor berubah.
- Semua animasi dikurangkan bila telefon set "Kurangkan gerakan" (Reduce Motion).

## Warna kerusi dalam pelan dewan (telefon penonton)
- **Skrin staff: tab peringkat.** Bila tiada pesanan, skrin tunjuk tiga kolum (Baru | Sedang sedia | Hantar). Bila ada pesanan, tab Baru / Sedang sedia / Hantar (dengan bilangan) muncul di atas dan satu peringkat dipapar penuh (kad dalam satu baris mendatar: pesanan baru masuk ke kanan, swipe ke tepi bila tidak muat, tepi kanan pudar bila ada lagi kad). Pesanan pertama masuk → tab Baru. Tekan "Mula sedia" → terus ke tab Sedang sedia; "Siap, hantar sekarang"/"Ambil & hantar" → tab Hantar (peta hantaran runner hanya di tab Hantar). Pesanan baru masuk semasa staff di tab lain: skrin tidak tukar sendiri, tetapi tab Baru berdenyut dan bergoyang; staff tekan tab Baru. Tab yang kosong ditukar sendiri ke tab yang ada pesanan.
- **Trip crew (banyak hantaran dalam satu dewan).** Bila crew yang sama bawa beberapa pesanan ke dewan yang sama (diambil dalam 10 minit), peta penonton tunjuk laluan penuh crew melalui semua hentian, Kerusi pesanan lain dalam trip menyala kuning dengan gelombang, sama seperti peta candy bar, tanpa nombor susunan (crew boleh hantar ikut mana-mana susunan) dan tanpa nombor pesanan, nama atau item (privasi); kerusi bertukar hijau bila sudah sampai. Mesej kira pesanan: "Crew perlu hantar N pesanan dalam dewan ini. D daripada N sudah sampai." Crew berjalan ikut masa ke arah kerusi penonton (lebih lama bila banyak hentian), maju setiap kali satu hentian sampai (kemas kini terus ke semua penonton dalam trip), dan tidak melepasi kerusi penonton. Jika crew yang sama juga bawa pesanan ke dewan lain dalam trip itu, penonton nampak nama dewan dan bilangan kerusi sahaja, contohnya "Crew juga hantar ke 2 pesanan di Cinema 2 (1 sudah sampai)." Kalau hanya kerusi penonton dalam dewannya: "...jadi mungkin singgah di sana dahulu." Crew dalam peta bergerak lebih perlahan dan maju bila hentian di dewan lain sampai.
- **Berkelip kuning:** crew sedang menuju (status "Sedang dihantar"). Semua kerusi kumpulan berkelip, dan setiap kerusi ada gelombang (cincin berdenyut) yang bergerak dari kerusi ke kerusi (peta penonton dan peta runner).
- **Hijau:** pesanan sudah dihantar ke kerusi ini (pesanan pertama).
- **Ungu:** pesanan ke-2 penonton yang sama ke kerusi yang sama (pelanggan ulang).
- **Merah jambu:** pesanan ke-3 dan seterusnya.
- "Penonton yang sama" = telefon yang sama atau pesanan dalam kumpulan yang sama (`visit` dalam `server/orders.js`). Pesanan yang dibatalkan tidak dikira.
- Ada keterangan warna di bawah pelan.

## Pilih kerusi: taip sahaja
- Penonton pilih kerusi melalui Baris / Nombor / Hingga, macam biasa. Pelan dewan **tidak boleh ditekan**, supaya peluang tersalah kerusi rendah.
- Pelan hanya muncul selepas kerusi ditaip, untuk semakan: kerusi yang dipilih menyala dan kerusi utama berkelip merah jambu. Sama untuk popup tukar kerusi.

## Animasi bayaran
- Runner tekan **Bayaran QR diterima**: animasi telefon imbas DuitNow QR (garis imbas, ✓). Kalau **Tunai diterima**: duit kertas dan syiling jatuh ke tangan. Lepas ~2 saat baru keluar skrin "Terima kasih!". Ini berlaku di skrin runner dan telefon penonton.
- Skrin staf: kad pesanan meluncur keluar dengan tanda ✓ dan tag "+RMxx" terapung (hijau untuk QR, emas untuk tunai). Nombor kiraan (Baru / Disediakan / Selesai) bergolek naik.
- Kerusi dilukis sebagai **ikon kerusi wayang merah** (sandaran, kusyen, tempat letak tangan) dengan nombor di sandaran (`SP.seatIcon` dalam common.js). Kerusi dipilih bertukar kuning, kemudian ikut warna di atas.
- **Lorong antara blok** macam pelan tiket TGV (kiri | tengah | kanan). Dikesan auto dari baris paling depan dalam tab `Susun_Atur_Kerusi`: kalau baris depan lebih pendek (cth A3-16 dalam dewan 1-18), kerusi 1-2 = blok kiri, 3-16 = tengah, 17-18 = kanan. Dewan yang baris depannya penuh (cth Cinema 5, 1-14) dilukis tanpa lorong. Kerusi yang tiada (cth N x17) kekal kosong di tempatnya. Guna di pelan penonton, pelan semakan dan peta hantaran staff (`SP.seatGrid`).

## Pilih kerusi secara live
- **Pelan sentiasa nampak** sebaik penonton pilih dewan. Setiap nombor yang ditaip terus menyala di pelan, dan kerusi yang baru menyala "pop" masuk. Popup tukar kerusi pun sama.
- **Kerusi yang sudah ada pesanan aktif** (atau disekat sementara kerana tiada orang) jadi **kelabu**, dikemas kini live melalui socket bila orang lain order, batal atau tukar kerusi. Kerusi yang baru diambil orang berkelip sekejap.
- Kalau penonton taip kerusi yang sudah ada pesanan, kerusi itu berkelip merah dengan amaran, dan butang "Teruskan ke menu" dikunci (pelayan memang akan tolak). Kerusi pesanan sendiri tidak dikira dalam popup tukar kerusi.
- **Skrin staff: "Penonton sedang memilih"** (di bawah kiraan): dewan, kerusi yang sedang ditaip, dan langkah (🪑 pilih kerusi / 🍿 pilih menu / ✅ sahkan pesanan). Hilang bila penonton tutup halaman atau senyap 2 minit. Tiada nama atau data peribadi dihantar.
- Socket: `seats:watch` (penonton sertai bilik `seats:<tayangan>`, terima `seats` = `{ taken, blocked, one }`), `picking` (penonton → pelayan → bilik `staff`). `O.seatStatus` dalam `server/orders.js`.
- **Tambah item / Pesan lagi pun nampak live.** Penonton yang buka "Tambah item" muncul di panel staff sebagai "➕ Tambah item ke #A001 · nama" (oren, paling atas), dan "Pesan lagi" sebagai "🔁 Pesan lagi (#A001)" (ungu). Dewan, kerusi dan nombor diambil dari pesanan asal (token disemak di pelayan). Kad pesanan itu sendiri dapat tanda berdenyut "Penonton sedang tambah item…" supaya dapur tunggu sebelum siapkan. Semua penonton juga tunjuk isi troli (🛒 item · RM) bila ada.

## Penambahbaikan status pesanan
- **Semua kerusi pilihan berkelip** sepanjang pesanan aktif (diterima, disediakan, dalam perjalanan), bukan kerusi utama sahaja.
- **Dot hijau langkah semasa berkelip** dalam garis masa (Pesanan diterima → Candy bar sedang sediakan → ...).
- **Tukar dewan/kerusi ditutup bila crew dalam perjalanan** (`on_the_way`): butang hilang di telefon penonton dan pelayan tolak (`move_state`).
- **Butang "✕ Tak jadi tambah"** dalam mod Tambah item / Pesan lagi (bar oren di atas menu). Penonton balik ke pesanan, dan skrin staff dapat toast "❌ #A055 · nama tak jadi tambah item" serta tanda merah pada kad pesanan selama 90 saat, supaya crew terus siapkan pesanan asal tanpa tunggu.
- **Kitchen nampak makanan yang sedang ditambah (live).** Isi troli penonton (contoh "1× Classic Popcorn Combo · Caramel, Coca-Cola") dipapar dalam panel "Penonton sedang memilih" dan dalam tanda oren pada kad pesanan yang sedang ditambah. Nama dan harga diambil dari menu pelayan (telefon hanya hantar kod item), maksimum 20 baris.
- **Waktu sibuk (ramai penonton):** panel "Penonton sedang memilih" kekal padat:
  - kiraan ikut langkah (🪑 pilih kerusi · 🍿 pilih menu · ✅ sahkan);
  - **🛒 Dalam troli**: jumlah semua item dalam troli semua penonton (contoh "9× Golden Stars Chips Combo · 7× Classic Popcorn"), supaya dapur boleh sedia awal;
  - chip satu baris yang boleh diskrol ke tepi, senarai makanan disembunyi (ketik 🛒 pada chip untuk buka). Senarai item "Tambah item" sentiasa ada pada kad pesanan itu sendiri;
  - butang **Kecilkan/Besarkan** (diingat di peranti itu): bila dikecilkan, hanya kiraan dan ringkasan troli dipapar.

## Maskot popcorn ikut status (bar progress)
- **Pesanan diterima** (`order`): pegang resit pesanan yang bergoyang, loceng berdenting di sebelah kepala.
- **Sedang disediakan** (`cook`): pakai topi chef, goncang kuali, bijirin popcorn meletup keluar.
- **Siap** (`ready`): angkat kotak popcorn dengan kilauan, melompat kecil.
- **Dalam perjalanan** (`deliver`): berjalan sepanjang bar sambil bawa dulang (popcorn + air).
- **Sampai** (`cheer`): angkat tangan dan melompat, popcorn meletup.
- Semasa diterima / disediakan / siap, maskot berdiri di tengah langkah semasa (tidak berjalan). `SP.popMascot(mode, saiz)` dalam common.js; semua animasi SMIL (jalan di Safari iPhone) dan dimatikan bila "Kurangkan gerakan".

## Sejarah pesanan di skrin staff

- Butang **📜 Sejarah** di bar atas skrin staff (dan "Lihat semua sejarah pesanan hari ini" di bawah senarai Selesai 30 minit).
- Hari ini / Semalam sahaja (sejarah lebih lama di Admin). Ringkasan: bilangan pesanan, jumlah dibayar, QR, tunai, dibatalkan.
- Cari nombor pesanan (A012 / 12), kerusi (E13), baris (E) atau nama penonton. Tapis Semua / Aktif / Sampai / Dibatalkan.
- Ketik satu pesanan untuk butiran: item dengan pilihan, nota, masa setiap langkah, runner dan siapa terima bayaran, masa tambahan, tukar kerusi, sebab batal.
- Kemas kini sendiri semasa panel dibuka. Endpoint `GET /api/staff/history?day=today|yesterday&status=&q=` (log masuk staff, tanpa id telefon).
