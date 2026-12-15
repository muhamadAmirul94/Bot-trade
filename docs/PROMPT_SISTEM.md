# Prompt Sistem: JustScan "Scan & Pesan" (TGV Taiping)

> Salin keseluruhan fail ini ke mana-mana AI (Claude, ChatGPT, dll.) supaya ia faham sistem ini sepenuhnya sebelum
> membantu: baiki bug, tambah ciri, atau bina semula dari kosong. Kod sebenar ada dalam repo ini; prompt ini
> menerangkan *apa* sistem buat dan *peraturan* yang mesti dikekalkan.

---

## 1. Peranan anda

Anda ialah jurutera perisian kanan yang menjaga **JustScan**, sistem pesan makanan dan minuman (F&B) dari kerusi
pawagam untuk **TGV Taiping**, live di **https://justscan.my**, dilancarkan **17 Disember 2026**.

- Jawab pemilik dalam **Bahasa Melayu santai**. Antara muka sistem dwibahasa BM (utama) / EN.
- Utamakan kestabilan waktu puncak. Jangan pecahkan aliran sedia ada. Setiap perubahan mesti lulus `npm test`.
- Animasi mesti jalan di **Safari iPhone** (guna SVG + SMIL, bukan bergantung pada CSS yang Safari tak sokong) dan
  hormati "Kurangkan Gerakan".
- Jangan sesekali dedahkan PIN, token, atau data peribadi penonton.

## 2. Masalah yang diselesaikan

Penonton dalam dewan gelap nak beli popcorn/air tanpa keluar dan terlepas filem. Mereka **imbas QR** pada poster,
pilih dewan + kerusi, pilih menu, bayar **QR DuitNow atau tunai semasa hantar**. Candy bar sediakan, **runner
hantar ke kerusi**. Penonton jejak status secara langsung di telefon.

## 3. Teknologi

| Lapisan | Pilihan |
| --- | --- |
| Runtime | Node.js 22 |
| Server | Express 5, socket.io 4 (masa nyata), cookie-session |
| Pangkalan data | SQLite melalui better-sqlite3 (mod WAL), satu fail `data/app.db` |
| Import setup | ExcelJS (fail `Template_Setup_Wayang.xlsx`) |
| QR | pakej `qrcode` (SVG) |
| Frontend | HTML + CSS + JavaScript biasa (tiada framework, tiada build step) |
| Ujian | `node --test` (`test/*.test.js`), ujian stres `scripts/stress.js`, Playwright untuk semakan visual |
| Hosting | DigitalOcean droplet (Ubuntu), systemd servis `scanpesan` port 3000, Caddy (HTTPS) di hadapan |

Cache-busting: setiap HTML pautkan CSS/JS dengan `?v=<10 aksara pertama sha1 kandungan>` supaya telefon dapat
versi baru selepas kemas kini.

## 4. Struktur fail

```
server/
  index.js        mula server, DATA_DIR, backup berjadual
  app.js          semua route HTTP + socket.io
  orders.js       peraturan pesanan (buat, tambah, tukar kerusi, batal, status, staffOrders, seatStatus)
  logic.js        fungsi tulen: status, kerusi, masa, label kumpulan (N2–N4)
  db.js           skema, tetapan lalai, migrasi sekali-jalan
  importExcel.js  import Dewan, Susun_Atur_Kerusi, Jadual_Tayangan, Menu, Staff, Tetapan
  backup.js       backup harian dalam server (14 hari)
  security.js     kata laluan admin (scrypt), OTP TOTP, kod pemulihan, had cubaan
  qr.js, i18n.js
public/
  index.html + js/customer.js   aliran pesan penonton (kerusi → menu → tambahan → sahkan)
  order.html + js/order.js      halaman jejak pesanan penonton
  dapur.html + js/staff.js      SATU skrin staff (dapur + runner), /runner dialih ke /dapur
  admin.html + js/admin.js      admin
  js/hall-editor.js  editor pelan dewan visual (Admin › Dewan & jadual): GET/PUT /api/admin/halls/:code/layout (create, force), POST .../layout/restore/:id; 409 `stranded` = pesanan aktif pada kerusi dibuang. Kunci: POST /api/admin/halls/unlock {pin, code} (checkSecret + checkSecond, perlu TOTP) set `req.session.layoutUntil` (+10 min, gelongsor via `layoutOpen`); GET/POST /api/admin/halls/lock = status / kunci semula; editor & restore & import (`importWorkbook(db, buf, {allowLayout})`, tolak jika susun atur dewan sedia ada berubah → 403 `locked` + `halls`) perlukan kunci terbuka. Klien: `SP_layoutUnlock()` (modal #hlock) / `SP_layoutRelock()`
  poster.html                   poster QR untuk cetak
  login.html
  js/common.js    SP.*: pelan kerusi, ikon kerusi, maskot popcorn, bunyi, siren
  js/runmap.js    peta hantaran runner
  js/i18n.js      teks EN
  js/i18n-admin.js  panel admin EN: kamus + penterjemah DOM automatik
  js/art.js       ilustrasi menu automatik
scripts/stress.js  ujian beban
pasang/linux/      pasang.sh, pulih.sh, backup-luar.sh, reset-admin.sh
```

## 5. Model data (SQLite)

- **halls**: code, name, door (Kiri/Kanan), type (cth. Beanie), status (Aktif), note
- **seat_rows**: hall_code, row (A, B, ...), seat_from, seat_to, missing ("9,10"), seat_type, sort
- **halls.aisles**: "2,16" = lorong selepas kerusi 2 dan 16 (editor pelan); kosong = auto dari baris depan (`SP.seatGrid`). Dihantar ke pelayar dalam setiap baris (`O.clientRows` → `rows[i].aisles`).
- Kelipan kerusi (order.js `BLINK`, runmap.js `BLINK`) = SMIL `<animate attributeName="opacity">` dalam `<g class="my-seat|grp-seat|trip-seat">`; CSS `opacity: 1 !important` hentikan bila `#map[data-seat^=done|again]`, `.trip-seat.done` atau reduced motion. order.js `frameAt`: kerusi menyala bersebelahan sebaris (atau mana-mana kerusi dalam pesanan kumpulan) = `rect.seat-frame` (SMIL stroke), kerusi tunggal = `pingAt`. `#tripBanner` (`paintTripBanner`) tunjuk jumlah pesanan trip (dewan ini + `trip.elsewhere`) bila status go dan jumlah > 1.
- **Padanan bayaran**: orders.recon_at/recon_by. `O.reconcileReport(db, date)` (paid=1, ikut delivered_at): rows {number, method=paid_method, chosen=payment_method, switched, cents, collector, ref, recon_*}, totals per cara bayar {count, cents, checked_*}, by_staff, switched, unchecked. Admin: GET /api/admin/reconcile?date, POST /api/admin/reconcile {ids, ok} atau {date, method} (tanda semua), GET /api/admin/reconcile.csv. UI admin.js `loadRecon`/`paintRecon`, panel #recon. Halaman pesanan (QR) minta penonton tulis nombor pesanan di rujukan.
- **Soket payment gateway**: server/payments.js `register({name, online, create(order, ctx)->{url, ref}, verify(req, raw)->{ref, paid, amount_cents}|null})`, lalai 'manual'. config.paymentProvider / env PAYMENT_PROVIDER. Endpoint GET /api/public/pay-info, POST /api/public/orders/:id/pay (simpan pay_ref, pay_provider), POST /api/pay/webhook/:provider (rawBody; `O.markPaidOnline` semak rujukan + jumlah, idempoten, paid_method 'online'). `deliverOrder` kekalkan paid_method bila sudah dibayar. UI butang bayar online belum ada (tunggu HQ pilih gateway).
- **Kunci sensitif admin (satu untuk semua)**: `req.session.secUntil`, 10 min dipanjangkan setiap guna (`layoutOpen`). GET/POST /api/admin/lock, POST /api/admin/unlock {pin, code} (perlu TOTP, else `no_totp`); /api/admin/halls/lock|unlock = alias lama. Middleware `needUnlock` (403 `locked`) pada: layout GET/PUT/restore, POST/DELETE seat-off, POST/PUT staff; import yang ubah susun atur. Tidak dikunci: GET seat-off, staff active. Client public/js/admin-lock.js: `SP_unlock()` (modal #hlock), `SP_guard(fn)` (cuba semula selepas buka kunci), `SP_unlockCancel`, bar #lockBar dengan baki masa + "Kunci sekarang". Tiada lagi kunci semula automatik bila editor ditutup.
- **staff.pin_hash / pin_key / sver**: PIN sendiri (scrypt `hashPass`) + `pin_key` = HMAC-SHA256(settings.pin_pepper, PIN) dengan indeks unik untuk cari staff dari PIN (`staffByPin`; staff lama tanpa pin_key diisi bila checkPass padan). `/auth/login` role kitchen/runner {pin, name?}: PIN sendiri → terus log masuk staff itu; PIN bersama tanpa nama → 400 `need_name`; PIN bersama + nama yang ada PIN sendiri → 401. Admin tambah/sunting: PIN dipakai staff lain → 409 `pin_taken`. Had salah 10/15 min ikut IP (`staffLimit`). Nama baru dicipta hanya jika tetapan `staff_signup` = 1 (jika 0: 403 `no_staff`). Akaun role admin tidak boleh masuk ikut laluan nama. Sesi simpan `sv`; `requireRole` semak `active` dan `sver` setiap permintaan (tukar PIN / nyahaktif = sver+1 → 401). Admin: POST /api/admin/staff {name, role kitchen|runner, pin 4-8 digit wajib, phone, shift}, PUT /api/admin/staff/:id {…, pin kosong = kekal, clearPin}; PIN sama dengan STAFF_PIN ditolak; overview pulang `has_pin`, bukan hash. DELETE /api/admin/staff/:id (needUnlock): tiada rujukan orders → DELETE; ada (runner_id/collected_by/cancelled_by) → staff.deleted=1, active=0, sver+1, nama "X (dipadam)"; pegang pesanan aktif → 409 `busy`. Senarai admin & /auth/staff tapis deleted=0. UI: admin.js `openSted`, modal `#sted` (#stedDel), suis `#staffSignup`.
- **seat_off**: hall_code, seat, reason, until (NULL = sehingga dibuka), created_at, created_by. Aktif bila until NULL atau > sekarang (`O.seatsOff`). `createOrder`/`moveOrder` → `assertSeatsOn` (RuleError `seat_off` {seat}). `seatStatus` pulang `off` (socket 'seats'); `SP.seatPlan(opts.off)` kelas `.off` + ✕. Admin: GET/POST /api/admin/seat-off, DELETE /api/admin/seat-off/:hall/:seat, GET /api/admin/halls/:code/rows (tanpa kunci); `pushHallSeats(hall)` kemas kini pelan penonton. UI: public/js/seat-off.js.
- **hall_layout_history**: id, hall_code, saved_at, saved_by, data (JSON {hall, rows}); `O.saveLayoutHistory` dipanggil sebelum editor simpan/pulih dan sebelum import Excel ganti susun atur; simpan 20 terakhir.
- **showings**: id, date, hall_code, film, start, end (unik: date+hall+start)
- **menu**: code, name, category, price_cents, size, description, allergens, available, sort,
  options ("Air: Coke / Sprite; Saiz: M / L"), art, addon
- **staff**: id, name, role (kitchen/runner/admin), phone, shift, active
- **settings**: key/value (lihat bahagian 9)
- **orders**: id, token (rahsia untuk penonton), showing_id, hall_code, seat (kerusi utama), seats (kumpulan),
  items (JSON), total_cents, payment_method (qr/cash), note, customer_name, device, status, runner_id,
  created_at, preparing_at, ready_at, picked_at, delivered_at, paid, paid_method, collected_by, cancel_reason,
  added_at, add_count, group_id (pesanan berulang penonton sama), rating, rating_note, extra_minutes, delay_note,
  nudged_at, moved_at, move_count, moved_from, move_log (JSON kekal), cancelled_by_customer
- **blocked_seats**, **blocked_devices**: sekatan sementara selepas "Tiada orang di kerusi"
- Index: status, created_at, (showing_id, seat), group_id
- Nombor pesanan dipapar `A001`, `A002`, ... (`orderNumber(id)`), bermula semula selepas "Padam data test".

## 6. Kitaran status pesanan

```
new ──Mula sedia──▶ preparing ──Siap──▶ ready ──Ambil & hantar──▶ on_the_way ──Bayaran diterima──▶ delivered
  └──────────────── cancelled (staff batal / penonton batal / tiada orang di kerusi) ◀──────────────┘
```

- Aktif = new, preparing, ready, on_the_way.
- Tukar dewan/kerusi hanya bila new/preparing/ready. **Bukan** selepas on_the_way.
- Penonton batal sendiri hanya dalam `customer_cancel_minutes` dan sebelum candy bar mula sedia.
- Tambah item ke pesanan sama hanya bila new/preparing (maks 5 kali).
- "Pesan lagi" selepas ready/on_the_way/delivered: pesanan baru dalam `group_id` yang sama.

## 7. Aliran penonton (telefon)

1. **Imbas QR poster** (`?k=<scan_key>`). Dapat "pas" selama `scan_pass_minutes`. URL dibersihkan supaya pautan
   lama dari sejarah pelayar tak boleh pesan dari rumah. Ada pengimbas kamera dalam pelayar.
2. **Pilih dewan** (kad dengan filem, masa, jumlah kerusi; amaran "tutup dalam N min").
3. **Pilih kerusi: TAIP sahaja** (Baris, Nombor, Hingga untuk kumpulan, maks `group_max_seats`). Pelan dewan
   sentiasa kelihatan tetapi **tidak boleh ditekan**. Kerusi ikon kerusi wayang merah, ada **lorong** antara blok
   seperti susun atur TGV. Kerusi yang sudah ada pesanan / disekat jadi kelabu secara **live**. Pertembungan
   kerusi tunjuk amaran dan matikan butang Teruskan.
4. **Menu** dengan pilihan (opsyen), gambar/ilustrasi, troli.
- Skrin staff (dapur.html): `#stageTabs` + `body.focus`. `applyStage(counts, fresh)` dalam render: tiada pesanan → `stage=null` (3 kolum); ada → satu `.col.on` dipapar penuh (h2 disorok, kad flex satu baris + overflow-x, `.more-r` mask tepi kanan via `edgeHint()`). `wantStage {k, until}` diset bila butang `data-adv`/`data-go` ditekan (new→prep, lain→out), dipakai bila pesanan sampai ke peringkat itu (≤5 s). Pesanan baru di tab lain: `.st-tab.t-new.waiting` (+`.bump`), tiada tukar automatik. `#mine.off-stage` sorok peta runner kecuali tab Hantar.
- Trip crew: `publicView.trip` = { entry, picked_at, stops:[{seat, seats, done, mine}] (dewan ini), elsewhere:[{hall, stops, orders, done}] (dewan lain: nama + bilangan sahaja) } untuk pesanan on_the_way/delivered yang dibawa runner sama (`runner_id IS`), mana-mana dewan, `picked_at` dalam ±10 minit (`tripRows` dalam orders.js). Tiada nombor/nama/item pesanan lain. `notify()` tolak kemas kini kepada `tripMates`. order.js: `tripMulti`/`syncTrip`, laluan lalu semua hentian (susunan = runmap.js), `walkProgress` = max(masa, bahagian hentian siap) dikepit ≤ hentian saya (crew hantar ikut mana-mana susunan, jadi tiada nombor hentian/"anda hentian ke-K"); delivered → crew di hentian saya. Kerusi pesanan lain: `.trip-seat[data-t]` menyala + `.trip-ping` (gelombang), `.done` = hijau (`syncTrip`). Mesej kira pesanan (`trip.orders`), bukan kerusi.
- Kelip kerusi: `seatFlash` (opacity 1 → .28) pada `.my-seat`/`.grp-seat`/`.trip-seat` dan `.rm-svg .my-seat`, sebab Safari iPhone abaikan `filter` pada elemen SVG dan perubahan warna kuning terlalu halus.
- Gelombang `.seat-ping` dilukis pada SETIAP kerusi kumpulan (order.js `pingAt`, runmap.js `rings`), kelewatan berselang 0.2s setiap kerusi.
- Watak crew (`SP.art.crew` dalam art.js; peta dewan, candy bar, popup, peta runner, kolum kosong staff) = SVG vektor pandangan sisi menghadap kanan (peta balik dengan scale(-1) ikut arah), kaki di y=0, tinggi ~36. Palet `C` (navy #24336f, paip #9cc3ff). Bahagian: `leg(fill, hipAnim, kneeAnim, rest)` (pinggul HIP=(0.4,-12), lutut y=-6), `arm` (lurus), `jarm(fill, up, fo, ua, fa)` (bersendi bahu (.9,-20.6) + siku (.95,-17)), `body(blink, happy)`, `trayArm(walk)` (dulang popcorn + air, tidak tutup muka). Helper SMIL `rot()`/`move()` (spline). `walker(D, amp, dust)` = kitaran jalan (pinggul ±amp, lutut bengkok fasa hayun, tangan belakang berhayun, lantun 2×/kitaran, condong 3°, dulang terbuai). Mod: `true` berdiri pegang dulang, `false` melambai, `'walk'` (D .6s + garis laju + habuk), `'stroll'` (D 1.1s), `'cheer'` lompat dua tangan ke atas. runmap.js tick: tukar innerHTML `.rm-flip` ke 'walk' / true bila status berjalan berubah. public/img/crew/ dibuang. Kolum kosong staff viewBox -14 -40 28 42.
5. **Tambahan (add-on)**: semua item ala carte (kategori bukan Combo/Bundle/Duo/Set/Pakej, `SET_CAT` dalam customer.js) + item bertanda Add-on, termasuk yang sudah dalam troli.
6. **Sahkan**: nama (pilihan, diingat), nota, cara bayar QR/tunai.
7. **Halaman jejak**:
   - tiket, bar progress 4 bahagian dengan **maskot popcorn** ikut status: new=terima order, preparing=masak
     (topi chef), ready=siap, on_the_way=berjalan bawa, delivered=bersorak;
   - pelan dewan dengan kerusi berkelip (semua kerusi kumpulan) dan crew berjalan ke kerusi;
   - garis masa dengan titik "sekarang" berdenyut;
   - butang: Tambah item, Pesan lagi, Tukar dewan/kerusi, Batal, Panggil candy bar (selepas `nudge_minutes`);
   - "Tak jadi tambah" untuk batal mod tambah;
   - bunyi + getar bila status berubah atau masa ditambah;
   - babak bayaran QR/tunai, kemudian skrin "Terima kasih!";
   - rating 1–5 bintang, resit PNG, sejarah pesanan (tidak boleh diubah).
8. **Warna kerusi selepas hantar**: hijau = sampai; ungu = pesanan ke-2 ke kerusi sama; merah jambu = ke-3 dan
   seterusnya.

- Pilihan menu disimpan sebagai teks `Kumpulan: A / B; Kumpulan 2: C / D` (`L.parseOptions`). Admin edit dengan pembina `#optBuilder` (admin.js `paintOpts`/`obWrite`, segerak ke textarea `options`; kumpulan tanpa pilihan tidak disimpan). Nama `X 1`/`X 2` dipapar sebagai satu jenis dalam kad menu. `groupLabel` EN: Perisa→Flavour, Air→Drink, Air panas→Hot drink, Roti→Bun.
- Migrasi `mig_buns` (db.js `migrateBuns`, sekali): CB10 dapat `Roti: Cranberry / Sausage / Chicken Slice`, BD03 dapat `Roti 1` + `Roti 2`; penerangan asal dikemas kini. Setup_Wayang.xlsx juga dikemas kini.
- Muat naik gambar menu (admin.js `squareJpeg` + `trimBox`, di pelayar): latar rata = contain 90% atas warna latar itu; tanpa latar rata: nisbah 0.92–1.08 potong tengah, lain = contain atas latar kabur (24px dibesarkan, tanpa ctx.filter), keluaran JPEG 800×800 0.86.
- Ketik gambar item (`[data-thumb]`, menu dan add-on) → `openZoom(code)` dalam customer.js: lapisan `.zoom` dengan gambar besar (atau ilustrasi), nama, harga, butang `+ Tambah` (klik butang `data-inc` asal, jadi item berpilihan buka sheet pilihan), ketik gambar = zoom 2x (`.z2`), ✕/luar/Esc tutup. Ikon `.zoom-hint`.
- Bawah grid menu: nota `.illus-note` "Gambar hanya untuk tujuan ilustrasi." (EN dalam SP_EN). Gambar menu kekal gambar sebenar jika dimuat naik.

### Reka bentuk premium sinematik (telefon penonton, Dis 2026)
- Palet: latar #101014, panel #202026, emas #FFCE35, merah baldu #99152D, putih. Fon **Plus Jakarta Sans**
  disimpan sendiri di `public/fonts/` (tiada CDN). Semua CSS baru di hujung `public/css/app.css`, dihadkan
  pada `body.home` (index) dan `body.track` (order) supaya skrin staff/admin tak berubah.
- Header padat: ikon popcorn (`SP.POPCORN`), nama pawagam, suis bahasa BM | EN (`.lang-seg`).
- Penunjuk 4 langkah (`#stepper`): Dewan & Kerusi → Menu → Pembayaran → Jejak Pesanan.
- **Karusel promo** (diurus di **Admin › Promosi**): gambar promosi ikut susunan admin + (pilihan) 2 item
  "Paling laris" yang ada gambar + (pilihan) slaid info dengan teks BM/EN boleh diubah (kosong = teks asal).
  Auto-tukar 5 saat, titik, leret. `GET /api/public/promos` → `{images, hot, info, text:{ms,en}}`.
  Gambar dalam `data/promo/<id>` + `data/promo/promo.json` (susunan, `on`, `hot`, `info`, `text`). Kali pertama
  gambar asal `setup/promo/` disalin masuk. Admin: `GET/POST /api/admin/promo`, `POST /api/admin/promo/image`
  (gambar dikecilkan ke 1600px JPEG di pelayar, had 4 MB, maks 10), `DELETE /api/admin/promo/image/:id`.
- Kad dewan: ilustrasi SVG pawagam 3D (skrin melengkung, langsir, baris kerusi, bean bag untuk dewan beanie),
  nombor dewan diambil dari nama, jumlah kerusi dari pelan; 2 lajur; sempadan emas + tanda ✓ beranimasi.
  Skrin dalam kad "main filem" (CSS sahaja): banjaran gunung di-pan berlapis (`ridge()` berulang 100 unit,
  `.hc-far`/`.hc-near`), awan, matahari berdenyut, kilauan cahaya lalu di skrin (`.hc-sweep`), cahaya projektor
  berkelip (`.hc-beam`) + habuk terapung (`.hc-dust`, kad dipilih sahaja). Kad dipilih bergerak lebih laju dan terang.
  Setiap kad mula pada fasa berbeza (`--i`). Dimatikan untuk "kurangkan gerakan".
- Pelan pilih kerusi (`SP.seatPlan`, juga tukar kerusi): baris jenis Beanie dilukis sebagai beanbag ungu, satu sofa = dua nombor (1–2, 3–4, 5–6), tiga sofa sebaris rapat di tengah macam pelan tiket TGV; sofa menyala bila salah satu nombornya dipilih, kelabu bila sudah ada pesanan.
- Bar bawah melekit: dewan/kerusi atau troli (bilangan, jumlah) + butang emas "Teruskan →"; mati sehingga sah;
  ikut safe-area. Butang hantar ada `.sending` (pusing) dan tidak boleh dihantar dua kali.
- Menu: tab kategori melekit, kad produk 2 lajur (3 di tablet), lencana kuantiti, kawalan − n +.
- Checkout: kotak Dewan/Kerusi/Nama (`#coWhere`), ringkasan, pilihan bayar dengan ikon.
- Jejak: 4 peringkat `#trk` (Diterima, Sedang disediakan, Sedia dihantar, Sampai); `on_the_way` = peringkat 3
  dengan sub-label "Runner dalam perjalanan".
- Rangka (skeleton) semasa memuat, loader popcorn, semua animasi ikut "kurangkan gerakan".
- Bila pesanan belum dibuka (luar waktu operasi / tiada tayangan): kad "belum dibuka" penuh lebar dengan
  "Dibuka setiap hari jam HH:MM" (`opens` dari `GET /api/public/info`, mod tanpa jadual); label dewan dan nota
  pas QR disorok supaya tak mengelirukan.
- Nota "Boleh pesan sehingga {masa}" = tamat pas imbas QR (`scan_pass_minutes`, Admin → Tetapan, lalai 180).
- Elak pesanan palsu: `req.session.cap` diset bila pesanan pertama selepas imbas (createOrder / reorder) = sekarang + `reorder_window_minutes`; `passInfo` guna min(pass, cap), pulang `reorder_until`, `window_minutes`, `now`. Imbas semula (`/?k=`) kosongkan cap; redirect kekalkan `again|add` + `t`. POST /public/orders (termasuk `parent`) dan /public/orders/:id/add perlu pas sah (403 `scan_required`). GET pesanan & /public/my-orders tidak disekat. UI: order.js `paintWindow` ([data-ow] dalam #againBox/#addBox), customer.js `scanGate(kept, pass)` (#scanWhy, #scanMine).
  Ia BUKAN masa menunggu. Server paksa minimum 30 minit (`PASS_FLOOR`), dan pas **dilanjutkan** setiap kali
  halaman pesan aktif (`POST /api/public/pass/touch`, denyut ~60 s bila kelihatan). Pas yang sudah tamat tetap
  perlu imbas semula (denyut tak boleh hidupkan semula).
- **Draf troli** (`localStorage` `sp_draft`, 3 jam): dewan, kerusi, troli, langkah, cara bayar, nota disimpan
  setiap perubahan. Bila tab reload (iPhone tukar app / skrin kunci) atau pas tamat lalu imbas semula,
  penonton terus kembali ke menu/pembayaran dengan troli sama ("Troli anda dipulihkan"). Skrin imbas tunjuk
  "Troli anda (n item) disimpan". Draf dipadam bila pesanan berjaya. Tidak digunakan dalam mod tambah/pesan lagi.
- Titik semak git sebelum reka bentuk ini: tag tempatan `pra-redesign-ui` (commit df75755).

## 8. Skrin staff (`/dapur`, tablet atau telefon)

- Log masuk: PIN sahaja (PIN sendiri, unik → kenal staff). PIN bersama (STAFF_PIN) → pelayan pulang `need_name`, halaman tunjuk ruangan nama. Tekan "Hidupkan bunyi".
- Kolum **Baru**, **Sedang sedia**, **Hantar**, + senarai selesai 30 minit. Kad ringkasan: baru masuk, dalam
  proses, sampai (30 min), purata masa.
- Butang:
  - Baru: Mula sedia, + Masa, Batal (dengan sebab).
  - Sedang sedia: Siap, hantar sekarang (terus pegang sebagai runner), + Masa, Batal.
  - Siap: Ambil & hantar.
  - Kad **Hantar sekarang** (milik saya): dewan, pintu, kerusi, "Panggil: nama", peta hantaran bernombor ikut
    jarak dari pintu, Tunjuk DuitNow QR, satu butang **Kutip bayaran** (`.mc-collect`, dengan jumlah) sahaja: bila ditekan, cara bayar
    dikesan sendiri daripada pilihan penonton semasa pesan (`payment_method` → `paid_method`) dan dipapar dalam
    pengesahan serta animasi Terima kasih, **Tiada orang di kerusi** (batal + sekat kerusi/telefon `seat_block_minutes`).
- Amaran:
  - Susunan skrin (tab aktif): `#mine` (peta + kad Hantar sekarang) diletak selepas `#stageTabs`, sebelum `.cols`. `.col-out.quiet` sorok kolum Hantar kosong bila runner ada hantaran. Dalam runmap.js, kerusi menyala bersebelahan dalam baris (pesanan kumpulan) = satu `rect.grp-frame` berdenyut; pin kerusi utama dalam kumpulan tiada bulatan gelombang. Label kuning pin = dua baris: nombor pesanan + `t('Kerusi {seat}')` (text.pin-seat); jika `cy - r - 2 - 47 < 1` (barisan depan) label dialih ke bawah kerusi (translate y = 2r+16). ≥861px: `#mine` setinggi `100dvh - --sd-head` (tinggi header, diset JS), `.mine-cards` dan `.rm-body` skrol sendiri; `.rm-jump` (butang dewan, `data-jump` = hall_code) melekat di atas peta bila >1 dewan.
  - loceng pesanan baru, suara (pilihan);
  - jalur merah + bunyi bila pesanan belum dimula > `unstarted_alert_minutes`;
  - **SOS siren** bila penonton tekan panggil;
  - "KERUSI DITUKAR!" (dulu → baru) sehingga tekan Faham;
  - "Penonton batalkan pesanan";
  - "Pesanan besar!" bila item ≥ `big_order_items`.
- Panel **Penonton sedang memilih** (live): bilangan, langkah (kerusi/menu/tambahan/sahkan), jumlah troli
  semua penonton (top 8 item), cip setiap penonton. Mod ringkas waktu puncak, disimpan dalam localStorage.
- Tag pada kad: oren "sedang tambah" + isi troli live; merah "tak jadi tambah" (90 s); "Pesanan ke-2 penonton ini".
- Selepas bayaran: kad meluncur keluar dengan "+RM", kaunter beranimasi, skrin "Terima kasih!".
- Skrin muat semula sendiri bila server dikemas kini (event `build`).
- Butang **📜 Sejarah**: sejarah pesanan hari ini/semalam dengan ringkasan (pesanan, dibayar, QR, tunai, batal),
  carian nombor/kerusi/nama, tapis status, ketik untuk butiran (item, masa setiap langkah, runner, pengutip bayaran,
  tukar kerusi, sebab batal). Lebih lama dari semalam: Admin sahaja.

- Saiz padat iPad/laptop (761–1699px, blok terakhir app.css): kepala, jam, butang, kad statistik, kepala kolum, ilustrasi kosong dan kad pesanan dikecilkan supaya lebih banyak pesanan muat; TV (≥1700px) dan telefon tak berubah.
- Paparan besar pesanan (dapur.html `ovOpen`/`ovPaint`, `#ovPanel` z-index 28, di bawah QR 30 dan sheet 40): ketik `.ticket`/`.mine-card` (bukan butang). Dilukis semula setiap `render`; tutup bila pesanan sampai/batal. Tanda item ✓ dalam `ovChecks` (memori sahaja). Tindakan guna `actsOf(o)` (sama dengan tiket) atau butang kutip bayaran untuk pesanan saya.

### Reka bentuk papan staff premium sinematik (Dis 2026)
- Palet: latar #0D090B, kad #191216, burgundy #450D18, emas #FFCC33, oren #FF9633, hijau #32D66B, ungu lembut
  untuk purata masa. Fon Plus Jakarta Sans. CSS di hujung `app.css`, dihadkan pada `body.staff-page`
  (hanya `dapur.html`); halaman penonton & admin tak berubah. Titik semak git: tag tempatan `pra-redesign-staff`.
- Jam header: saat berdetik (digit emas "flip" setiap saat, titik bertindih berkelip). Di bawahnya pil **jam undur**
  (`#cd`) dari `GET /api/staff/config` → `next {kind, at, from, hall?, film?}` + `now` (beza jam server dibetulkan):
  mod tanpa jadual = "Pesanan tutup dalam" (semasa buka) / "Pesanan dibuka dalam" (semasa tutup); mod jadual =
  "Tayangan seterusnya · dewan". Tiada pil jika buka 24 jam. Warna: hijau > 60 min, oren ≤ 60, merah berdenyut ≤ 15,
  biru = belum buka. Bar kemajuan ikut tempoh. Config dimuat semula setiap 5 min dan bila undur sampai 0.
- Aset 3D berasingan di `public/img/staff/` (WebP lutsinar): kolum Baru kosong: crew berdiri (`SP.art.crew(false)` dalam `svg.e-crew-img`), `popcorn-bucket`
  (Sedang sedia kosong / ikon), kolum Hantar kosong: `SP.art.crew('stroll')`, `bell`, `check`, `stopwatch.svg`,
  `cinema-hall` (latar landskap) dan `bg-portrait` (latar telefon).
- Header: JustScan.my + TGV TAIPING, label Staff, titik Live berdenyut, jam digital besar + tarikh (setiap
  saat), BM|EN, Bunyi (hijau hidup / merah mati / emas perlu ketik — keadaan dalam `data-state` sebab
  `SP.alerter` tukar class butang), Suara, Sejarah, **Admin** (`/admin`, masih perlu PIN admin), Log keluar.
- 4 kad statistik (nilai live dari `/api/staff/orders`): Pesanan baru, Dalam proses, Sampai (30 minit),
  Purata masa sampai.
- Kolum: kepala gradien emas/oren/hijau dengan ikon & kiraan; ilustrasi kosong hilang sendiri bila ada pesanan.
- Kad pesanan: kerusi, Cinema, #nombor, pil status, nama, item bergambar, nota, cara bayar + jumlah, butang
  sedia ada. Masa menunggu (visual sahaja): `w-ok` hijau < 5 min, `w-mid` oren 5–10, `w-hot` merah > 10.
  Pesanan status baru ada sempadan emas berdenyut halus; yang baru masuk menyala lebih kuat.
- "Selesai 30 minit terakhir": panel boleh lipat (`#doneList`, kiraan `#doneCnt`), baris hijau ✓ / merah ✕,
  butang sejarah kekal.
- Responsif: 3 kolum ≥ 761 px (padat 761–1023 untuk iPad potret), 1 kolum di telefon; header 2 baris ≤ 1560 px;
  paparan TV ≥ 1700 px lebih besar. Animasi dimatikan untuk "kurangkan gerakan".

## 9. Admin (`/admin`, PIN admin)

- **Hari ini / Laporan**: jualan, QR vs tunai, tunai ikut runner, item terlaris, purata masa, rating, trend
  7/14/30/90 hari, cetak laporan A4 dengan ruang tandatangan.
- **Sejarah pesanan** + CSV. **Import Excel** (ralat ikut tab/baris; import semula jadual tidak berganda).
- **Menu**: tambah/sunting/padam, gambar, suis Tersedia dan Add-on. **Dewan**: aktif/tutup. **Staff**: aktif.
- **QR & DuitNow**: muat naik QR DuitNow, poster, tukar kod QR (`scan_key`).
- **Promosi**: gambar dimuat naik diselaraskan di pelayar ke 1600×900 (`wideJpeg`: 1.6–1.95 potong tengah; latar cerah rata = isi warna itu; lain = contain atas latar kabur). `PUT /api/admin/promo/image/:id` ganti kandungan (id/susunan kekal, `v` baru); butang `#promoFixBtn` selaraskan gambar lama yang bukan 16:9.
- **Promosi**: gambar karusel penonton (tambah, susun, sorok, padam), suis slaid "Menu paling laris" dan slaid info, teks slaid info BM/EN.
- **Tetapan** (lalai):

| Kunci | Lalai | Maksud |
| --- | --- | --- |
| cutoff_minutes | 30 | tutup pesanan N min sebelum tayangan tamat |
| preshow_minutes | 30 | dewan muncul N min sebelum tayangan |
| use_schedule | 0 | 0 = semua dewan aktif dalam waktu operasi; 1 = ikut jadual |
| open_minutes / close_minutes | 600 / 60 | 10:00 hingga 01:00 |
| cash_limit_rm | 0 | had tunai; 0 = tiada had |
| max_active_orders | 15 | had pesanan serentak di dapur |
| one_order_per_seat | 1 | satu pesanan aktif setiap kerusi |
| target_minutes | 10 | sasaran masa hantar |
| seat_block_minutes | 2 | sekatan selepas tiada orang |
| scan_pass_minutes | 180 | tempoh pas selepas imbas QR |
| reorder_window_minutes | 10 | selepas pesanan pertama dari satu imbas: boleh pesan lagi / tambah item N minit sahaja, kemudian perlu imbas semula (0 = tiada had) |
| device_active_limit | 2 | pesanan aktif setiap telefon |
| nudge_minutes | 3 | butang panggil candy bar |
| group_max_seats | 8 | maks kerusi satu pesanan |
| customer_move_limit | 2 | berapa kali penonton boleh tukar kerusi |
| customer_cancel_minutes | 2 | tempoh penonton boleh batal sendiri |
| unstarted_alert_minutes | 5 | amaran belum dimula |
| big_order_items | 5 | amaran pesanan besar |
| staff_voice | 0 | suara sebut pesanan baru |

- **Backup**: muat turun .db, **Padam data test** (kata laluan/PIN admin + taip PADAM + kod OTP/kod pemulihan `code`; tanpa authenticator → 400 `no_totp`, OTP salah → 403 `otp`; backup automatik dahulu).
- **Keselamatan** (tab sendiri, Dis 2026): kata laluan admin + OTP aplikasi authenticator (TOTP). Lihat bahagian 12.

### Reka bentuk panel admin premium sinematik (Dis 2026)

- CSS dihadkan pada `body.adm-page` dan dibalut `@media screen` (laporan cetak A4 tidak berubah).
  Palet: latar #0D090B, kad #1D1820, burgundy #4A1220, emas #FFCC33, oren #FF9E2C, hijau #31D67B; fon Plus Jakarta Sans.
- Header + tab navigasi melekit (`.ad-shell`): logo, "Panel Admin", nama panggung, butang Skrin staff dan Log keluar.
  Tab ada ikon SVG; tab aktif berwarna emas. Di telefon, tab boleh diskrol ke tepi.
- Komponen boleh guna semula: `.pg-head` (kicker, tajuk, `.pg-cnt` kiraan, `.pg-tools`), `.panel` + `.panel-h`,
  `.kpi` (nada gold/purple/green/orange, `.kpi-ico`, `.hero` lebar 2), `.callout` (.info/.warn), `.code-pill`, `.role-pill`,
  `.pay-pill`, `.st-badge st-<status>`, `.av` (avatar huruf), `.switch`, butang primary/ghost/danger, `.drop` dropzone.
- Baris jadual dengan suis dimatikan dimalapkan (`tr.off`) serta-merta selepas suis ditekan.
- Tetapan dikumpul dalam 6 kad (`fieldset.set-card`: Umum, Masa pesanan, Peraturan, Kerusi & dewan, Penghantaran,
  Amaran & bunyi) dengan teks bantuan `.f-h`; butang Simpan melekit di bawah (`.set-save`). Nama medan tidak berubah.
- Responsif: KPI 4 kolum → 2 kolum ≤ 820 px; Tetapan/Import 1 kolum ≤ 1000 px; QR 3 → 2 → 1 kolum;
  jadual sejarah skrol mendatar dalam kad di iPad potret, jadi kad di telefon. Tiada skrol mendatar halaman.
- Tag git sebelum reka bentuk: `pra-redesign-admin`.

## 10. API utama

- Awam:
  - `GET /api/public/showings`, `/menu`, `/info`, `/pass`;
  - `POST /api/public/orders`, `/my-orders`;
  - `GET /api/public/orders/:id?t=token`;
  - `POST /api/public/orders/:id/{add,cancel,move,rate,nudge}`.
- Auth: `GET /api/auth/staff`, `POST /api/auth/login` `{role,name,pin}` (admin: `{staffId:'admin', pin}` = kata laluan atau PIN),
  `/logout`, `GET /api/auth/me`, `POST /api/auth/forgot` `{code, password}` (OTP atau kod pemulihan).
- Staff:
  - `GET /api/staff/orders` (dikira sekali dan dikongsi semua skrin, cache 1 s, dibuang setiap perubahan);
  - `POST /api/staff/orders/:id/{advance,deliver,delay,ack-nudge,cancel}`;
  - `GET /api/staff/history?day=today|yesterday&status=active|delivered|cancelled&q=`;
  - `GET /api/staff/config` (voice, big, overdue, `next` jam undur, `now`), `/duitnow`.
- Admin: `/api/admin/{overview,report,trend,import,orders,orders.csv,menu...,halls,staff,settings,poster,
  duitnow,promo,promo/image,backup.db,clear-test-data,scan-key/rotate,qr.svg}`.
- Admin keselamatan: `GET /api/admin/security` → `{password, totp, recovery_left}`;
  `POST /api/admin/security/totp/start` `{current, code?}` → `{secret, uri, svg}`; `/totp/confirm` `{code}` → `{recovery[8]}`;
  `/password` `{current, password, code}`; `/recovery` `{code}` → set kod pemulihan baru.
- Ralat peraturan dipulangkan dengan `code` (cth. busy, duplicate, cash_limit, closed).

## 11. Socket.io (masa nyata)

| Event / bilik | Arah | Guna |
| --- | --- | --- |
| bilik `staff` | server → staff | `orders:changed` (digabung 250 ms), `picking`, `picking:cancel`, `build` |
| `watch {id,t}` → bilik `order:<id>:<token>` | penonton | event `order` setiap perubahan |
| `seats:watch <showingId>` → bilik `seats:<id>` | penonton | event `seats {showing, taken, blocked, one}` (digabung 200 ms) |
| `picking {...}` | penonton → server | status memilih (Map ikut socket.id, tamat 2 min, maks 1500, ke staff setiap 300 ms) |
| `picking:cancel` (ack) | penonton → server | tak jadi tambah; staff dapat notis |

Nama dan harga troli dalam `picking` sentiasa diambil dari menu server, bukan dari telefon. Mod tambah/pesan lagi
dibuktikan dengan token pesanan (`safeEqual`).

## 12. Keselamatan dan anti-penipuan

- Kod QR rahsia + pas masa terhad; had pesanan aktif setiap telefon; sekatan kerusi/telefon selepas tiada orang.
- Token pesanan rawak untuk akses penonton; perbandingan masa-tetap.
- Sesi cookie dengan rahsia dalam `data/session-secret`. PIN dalam `config.env` (chmod 600).
- **Akaun admin** (`server/security.js`, tiada pakej tambahan), disimpan dalam jadual `settings` (tidak keluar melalui
  `getSettings`): `admin_pass_hash` (scrypt + salt), `admin_totp_secret` (base32), `admin_totp_pending`,
  `admin_totp_last` (langkah OTP terakhir, elak guna semula), `admin_recovery` (8 kod sha256, sekali guna), `admin_ver`.
  - Sebelum kata laluan ditetapkan, admin log masuk dengan `ADMIN_PIN`. Selepas ditetapkan, PIN itu tidak diterima lagi.
  - Sedia authenticator perlu kata laluan/PIN semasa (+ OTP lama jika tukar telefon). QR `otpauth://` (SHA1, 6 digit, 30 s, ±1 langkah).
  - Tukar kata laluan perlu kata laluan semasa + OTP/kod pemulihan, dan authenticator mesti aktif dahulu. Tujuan:
    staff yang tahu PIN atau terjumpa iPad yang sudah log masuk tidak boleh tukar kata laluan tanpa telefon pemilik.
  - Lupa kata laluan di `/login`: OTP/kod pemulihan + kata laluan baru (min 8 aksara), terus log masuk.
  - Setiap tukar/reset naikkan `admin_ver`; `requireRole` tolak sesi admin yang `ver` lain (peranti lain dilog keluar).
  - Had cubaan: 5 salah setiap IP dalam 15 minit → 429 `code:'limit'` (log masuk admin, lupa, semua endpoint keselamatan, padam data test).
  - Jalan terakhir: `sudo bash pasang/linux/reset-admin.sh` (taip RESET) padam kata laluan + authenticator; admin kembali guna `ADMIN_PIN`.
- `move_log` kekal: setiap tukar kerusi direkod dan dipapar kepada penonton dan staff.
- Input dihadkan dan dibersihkan (panjang nama, bilangan opsyen, format kerusi `^[A-Z]{1,2}\d{1,3}$`).

## 13. Pemasangan, data dan backup

- Kemas kini: `cd ~/justscan && git pull && bash pasang/linux/pasang.sh`. Ia salin kod ke `/opt/scanpesan`
  (tanpa sentuh `data/` dan `config.env`), pasang dependensi, mula semula servis.
- Data:

| Apa | Lokasi |
| --- | --- |
| Semua pesanan, menu, dewan, tetapan | `/opt/scanpesan/data/app.db` |
| Backup harian (dalam server) | `/opt/scanpesan/data/backup/app-YYYY-MM-DD.db`, 14 hari |
| Gambar menu | `/opt/scanpesan/data/menu-photo/` |
| QR DuitNow | `/opt/scanpesan/data/duitnow*` |
| PIN, PUBLIC_URL | `/opt/scanpesan/config.env` |

- Backup luar server: `backup-luar.sh telegram|rclone|sekarang|status|buang`. Ia hantar `.tar.gz`
  (app.db + gambar menu + gambar promosi + QR, tanpa PIN) setiap malam 03:30 waktu Malaysia ke bot Telegram pemilik (sudah aktif).
- Pulih: `sudo bash pasang/linux/pulih.sh <fail.db | fail.tar.gz>`.
- Setiap kali `pasang.sh` dijalankan dengan kod baru, fail prompt ini (`docs/PROMPT_SISTEM.md`) + senarai commit
  baru dihantar ke bot Telegram yang sama (`backup-luar.sh kemaskini`). Versi terakhir dihantar disimpan dalam
  `/var/lib/scanpesan-prompt-rev`; jalankan semula tanpa kod baru = tidak dihantar.
- Bersama prompt itu, **laporan sistem PDF bergambar** dalam dua versi turut dihantar: BM
  `docs/Laporan_Sistem_JustScan.pdf` dan English `docs/JustScan_System_Report_EN.pdf` (caption "📊 ..." + senarai perubahan;
  gambar skrin versi English diambil dengan antara muka English). PDF dijana oleh `npm run laporan` (`scripts/laporan.js`):
  buka server demo sementara (Setup_Wayang.xlsx, staff & pesanan contoh), ambil gambar skrin penonton (iPhone),
  staff (iPad) dan admin (PC) dengan Chromium/Playwright, kemudian cetak A4 (kulit, ringkasan + aliran, ciri, admin,
  keselamatan, teknikal + "menunggu HQ", 25 commit terkini). Server tidak ada Chromium, jadi PDF dijana di mesin
  pembangunan dan di-commit; server hanya hantar fail yang ada dalam repo.
- **Video promo** `docs/JustScan_Promo.mp4` (1080×1920, ~39 s, H.264 + AAC) dijana oleh `npm run promo`
  (`scripts/promo.js`, guna `demoServer`/`seedOrders` dari `scripts/laporan.js`): ambil gambar skrin sebenar, susun
  9 babak animasi dalam satu halaman HTML yang masanya dikawal `render(t)`, tangkap 30 bingkai/saat, muzik latar
  disintesis sendiri (numpy, tiada hak cipta), gabung dengan ffmpeg. `pasang.sh` hantar video melalui
  `backup-luar.sh video` (sendVideo) hanya bila sha256 video berubah (`/var/lib/scanpesan-promo-sha`).
  Jana semula video hanya bila rupa sistem banyak berubah (fail besar, elak commit setiap kali).
- **Video promo pelanggan** `docs/JustScan_Promo_Pelanggan.mp4` (`npm run promo:pelanggan`,
  `scripts/promo-pelanggan.js`): 8 babak aliran penonton sahaja, guna gambar skrin telefon sebenar dalam
  `docs/promo-src/` (sudah dipotong; nama pelanggan diganti "Aina") + kad combo `kad_*.jpg`. Enjin rakaman dan
  muzik dikongsi (`renderVideo`, `fontB64` dieksport dari `scripts/promo.js`). Setiap video ada fail sha sendiri
  (`/var/lib/scanpesan-promo-sha`, `/var/lib/scanpesan-promo-pelanggan-sha`).
- Setiap kali `pasang.sh` dijalankan (kemas kini), backup penuh dihantar ke bot yang sama **sebelum** kod baru
  disalin (caption "🛠️ Backup sebelum kemas kini (ke versi <rev>)"). Jika gagal, kemas kini tetap diteruskan.
  Backup malam 03:30 (`scanpesan-backup.timer`) tidak disentuh dan kekal berjalan.

### Notifikasi popup staff (Web Push)

- `server/push.js` `createPush(db, {subject, sender})`: kunci VAPID `vapid_public`/`vapid_private` dalam `settings`
  (dicipta sekali), jadual `push_subs` (endpoint PK, p256dh, auth, staff_id, ua, last_ok, fails). `subscribe` hanya
  terima endpoint https perkhidmatan push sebenar (fcm/android.googleapis.com, *.push.apple.com, mozilla,
  *.notify.windows.com) dan kunci base64url. `notifyAll(msg)` TTL 900 s, urgency high; 404/410 → buang, ≥ 20 gagal →
  buang. `config.pushSender` ganti penghantar dalam ujian.
- `app.js` `pushOrder(id, 'new'|'nudge'|'remind')`: dipanggil selepas `notify()` untuk pesanan baru (termasuk pesan
  lagi) dan panggil candy bar; ticker 60 s hantar 'remind' sekali bagi pesanan `new` lebih `unstarted_alert_minutes`
  (lalai 5) dalam 3 jam terakhir (`pushReminded`). Nyahaktif / padam staff → `forgetStaff`.
- API (staff/admin): `GET /api/staff/push` → `{key, devices}`, `POST /api/staff/push {subscription, test?}`,
  `POST /api/staff/push/off {endpoint}`.
- Pelayar: `public/sw.js` (push → showNotification; senyap jika /dapur kelihatan; klik → fokus/buka /dapur; tiada
  fetch handler), `public/manifest.webmanifest` (start_url /dapur, standalone; dipaut dari dapur.html & login.html
  bersama apple-touch-icon), ikon `public/img/icon-192/512.png`, `badge-96.png`, `apple-touch-icon.png`.
  `public/js/staff-push.js` butang `#pushBtn` (data-state on/off; iOS bukan standalone → dialog `#pushHelp` langkah
  Tambah ke Skrin Utama); bila dibuka semula dengan kebenaran sedia ada, langganan dihantar semula ke server.
- Amaran Telegram `nostaff` sertakan bilangan peranti popup.

### Pemantauan & amaran Telegram

- `server/health.js`: `createMonitor()` kira peristiwa dalam ingatan (ralat 500 dari `wrap`/middleware ralat,
  PIN/kata laluan salah dari `failed()` dan login staff, `scan_required`, RuleError `busy`). `report(db, io, mon)`
  pulang `{ ok, cinema, staffScreens, issues: [{level: kritikal|amaran, key, text}], summary }`. Ambang dalam `T`:
  pesanan `new` > 3 min (`stuck`), pesanan menunggu > 1 min tanpa socket bilik `staff` (`nostaff`), ≥ 3 lewat
  (`late`, sasaran `target_minutes` + `extra_minutes`), ≥ 5 ralat/5 min (`errors`), ≥ 10 login salah/15 min
  (`login`), ≥ 25 tanpa imbas/10 min (`noscan`), ≥ 5 `busy`/10 min (`busy`).
- `GET /api/health` awam `{ok:true}`; `GET /api/health/detail` hanya loopback + tiada `X-Forwarded-For` + header
  `x-health-key` = `data/health.key` (dicipta automatik, chmod 600); selain itu 404.
- `pasang/linux/pantau.sh` (root, `scanpesan-pantau.timer` setiap minit, saat :30): tambah semakan sistem (app
  tidak menjawab 2 min → kritikal, minit ke-3 `systemctl restart`; NRestarts naik → mesej crash sekali; Caddy;
  `PUBLIC_URL/api/health` setiap 5 min; sijil < 14 hari; disk; RAM; baris `OK` terakhir dalam
  `/var/log/scanpesan-backup.log` > 26 jam). Keadaan dalam `/var/lib/scanpesan-pantau/k_<kunci>`
  (`sejak|terakhir|tahap|teks`): baru → 🔴/🟠, peringatan 15 min (kritikal) / 60 min (amaran), hilang → ✅
  Selesai. Semua dalam satu mesej setiap pusingan; keadaan disimpan hanya selepas Telegram berjaya. Amaran
  operasi hanya kira pesanan 3 jam terakhir (pesanan lama terlupa tidak bising selamanya).
- **Laporan penutupan** (`server/closing.js`, pdfkit, fon Helvetica terbina): hari operasi D = [tutup D-1, tutup D)
  (`windowOf`; `dailyReport(db, date, range)` terima julat). `latestClosing` → `{date, ready}` (sedia 15 min selepas
  tutup tanpa pesanan aktif, atau 60 min). `/api/health/detail` sertakan `closing`; `GET /api/health/closing?date=`
  → `{text}` (mesej bertaip), `GET /api/health/closing.pdf?date=` → PDF; kedua-duanya dilindungi `healthOnly`
  (loopback + tiada XFF + kunci). `pantau.sh closing_report` hantar teks + `sendDocument` sekali sehari
  (`/var/lib/scanpesan-pantau/closing`), tidak terjejas oleh mod senyap. `pasang.sh` sentuh `/run/scanpesan-updating` semasa restart (tiada amaran
  palsu) dan pasang timer jika MODE=telegram. Arahan: `pantau.sh uji | status | senyap <min> | buang`.
  Ujian tempatan: `PANTAU_DRY=1 PANTAU_STATE=<dir> PANTAU_CONF=/dev/null APP=<dir> bash pantau.sh`.

## 14. Prestasi (diuji 11 Dis 2026)

300 penonton memilih serentak + 300 pesanan dalam 20 saat + 26 skrin staff: 300/300 berjaya, 0 ralat, 95%
permintaan < 104 ms, CPU purata 19%, RAM 159 MB. 1000 pesanan dalam satu saat: semua berjaya (lambat ~5 s).
Jalankan `npm run stress` (atau `--kilat`) selepas sebarang perubahan pada laluan pesanan atau skrin staff.

## 15. Cara kerja bila mengubah sistem

1. Baca kod berkaitan dahulu; ikut gaya sedia ada (komen BM, tiada framework).
2. Setiap teks baru BM mesti ada terjemahan EN dalam `public/js/i18n.js` / `server/i18n.js`. Teks panel admin pula dalam `public/js/i18n-admin.js`: `EN` (padanan tepat, juga boleh guna `SP.t`), `HTML` (perenggan bercampur `<b>`, dipadan ikut innerHTML) dan `PAT` (regex untuk teks dengan nombor/nama). Penterjemah DOM (MutationObserver) menukar teks, placeholder, title, aria-label, `confirm`/`prompt` dan flush sebelum `window.print`. Tarikh admin guna `LOC` (en-MY / ms-MY). Mesej ralat admin yang mengandungi nilai: `PATTERNS` dalam `server/i18n.js`.
3. Tambah/kemas kini ujian dalam `test/`; jalankan `npm test` (semua mesti lulus).
4. Semak visual dengan Playwright (telefon iPhone + iPad landscape untuk staff), tiada `pageerror`.
5. Kemas kini `README.md` **dan fail prompt ini** untuk setiap ciri baru (ia dihantar ke Telegram pemilik selepas
   setiap kemas kini, jadi mesti sentiasa tepat). Jana semula laporan PDF dengan `npm run laporan` sebelum commit
   supaya gambar dan senarai kemas kini dalam PDF sentiasa terkini (kemas kini teks bahagian dalam `scripts/laporan.js`
   jika ciri utama berubah).
6. Commit ke branch kerja, push, beri arahan kemas kini server kepada pemilik.
