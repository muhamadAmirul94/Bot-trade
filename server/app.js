const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const http = require('http');
const express = require('express');
const cookieSession = require('cookie-session');
const { Server } = require('socket.io');
const { brandedQrSvg } = require('./qr');
const { adminSecurity, limiter, hashPass, checkPass } = require('./security');

const { getSettings, saveSettings, getScanKey, rotateScanKey, getCinemaName, setCinemaName } = require('./db');
const O = require('./orders');
const Pay = require('./payments');
const L = require('./logic');
const { translateError } = require('./i18n');
const { importWorkbook } = require('./importExcel');
const Health = require('./health');
const Closing = require('./closing');
const { createPush } = require('./push');

const PUBLIC_DIR = path.join(__dirname, '..', 'public');
const TEMPLATE = path.join(__dirname, '..', 'Template_Setup_Wayang.xlsx');

function safeEqual(a, b) {
  const x = Buffer.from(String(a));
  const y = Buffer.from(String(b));
  return x.length === y.length && crypto.timingSafeEqual(x, y);
}

/**
 * config: { db, dataDir, adminPin, staffPin, sessionSecret, publicUrl, now? }
 * now() boleh diganti dalam ujian.
 */
function createApp(config) {
  const { db, dataDir } = config;
  const now = config.now || (() => new Date());
  const app = express();
  const server = http.createServer(app);
  const io = new Server(server);

  app.disable('x-powered-by');
  // Mesej ralat dalam bahasa klien (X-Lang: en).
  app.use((req, res, next) => {
    if (req.get('x-lang') === 'en') {
      const json = res.json.bind(res);
      res.json = (body) => json(body && typeof body.error === 'string' ? { ...body, error: translateError(body) } : body);
    }
    next();
  });
  app.set('trust proxy', 1);
  const session = cookieSession({
    name: 'sp_sess',
    keys: [config.sessionSecret],
    maxAge: 14 * 3600 * 1000, // satu syif panjang
    httpOnly: true,
    sameSite: 'lax',
  });
  app.use(session);
  app.use((req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'same-origin');
    next();
  });

  // ---------- helper ----------
  const wrap = (fn) => async (req, res) => {
    try {
      await fn(req, res);
    } catch (e) {
      if (e instanceof L.RuleError) {
        if (e.code === 'busy') mon.busy();
        return res.status(400).json({ error: e.message, code: e.code, params: e.params || undefined });
      }
      console.error(e);
      mon.error(e && e.message);
      res.status(500).json({ error: 'Ralat sistem. Sila cuba lagi.' });
    }
  };
  const user = (req) => (req.session && req.session.user) || null;
  // Kaunter untuk amaran Telegram (lihat server/health.js dan pasang/linux/pantau.sh).
  const mon = Health.createMonitor();
  // Notifikasi popup (Web Push) ke peranti staff, walaupun skrin /dapur tertutup.
  const push = createPush(db, { subject: config.publicUrl, sender: config.pushSender });
  const pushReminded = new Set();
  const pushOrder = (id, kind) => {
    const o = O.getOrderRow(db, id);
    if (!o) return;
    const v = O.publicView(db, o, now());
    const qty = v.items.reduce((a, i) => a + (i.qty || 0), 0);
    const where = `${v.hall_name || v.hall_code} · ${v.seat_label}`;
    const waited = Math.max(1, Math.round((now().getTime() - o.created_at) / 60000));
    const msg = kind === 'nudge'
      ? { title: `📣 Penonton panggil candy bar · #${v.number}`, body: `${where} · sudah tunggu ${waited} minit`, tag: `n${o.id}` }
      : kind === 'remind'
        ? { title: `⏰ Belum disentuh ${waited} minit · #${v.number}`, body: `${where} · ${qty} item. Buka skrin staff.`, tag: `o${o.id}` }
        : { title: `🍿 Pesanan baru #${v.number}`, body: `${where} · ${qty} item · RM${(v.total_cents / 100).toFixed(2)} · ${v.payment_method === 'qr' ? 'DuitNow' : 'Tunai'}${v.customer_name ? ` · ${v.customer_name}` : ''}`, tag: `o${o.id}` };
    push.notifyAll({ ...msg, url: '/dapur', sticky: true }).catch((e) => console.error('push:', e.message));
  };
  const sec = adminSecurity(db, config.adminPin);
  const secLimit = limiter(5, 15 * 60 * 1000);
  // PIN staff: had 10 cubaan salah setiap 15 minit bagi setiap alamat IP.
  const staffLimit = limiter(10, 15 * 60 * 1000);
  const pinPepper = () => db.prepare("SELECT value FROM settings WHERE key = 'pin_pepper'").get().value;
  const pinKey = (pin) => crypto.createHmac('sha256', pinPepper()).update(String(pin)).digest('hex');
  // Cari staff dari PIN sendiri. Staff dari versi sebelum pin_key (hanya pin_hash) diisi pin_key bila padan.
  const staffByPin = (pin) => {
    const k = pinKey(pin);
    const s = db.prepare('SELECT id, name, role, active, deleted, sver FROM staff WHERE pin_key = ?').get(k);
    if (s) return s;
    for (const o of db.prepare("SELECT id, name, role, active, deleted, sver, pin_hash FROM staff WHERE pin_hash <> '' AND pin_key = '' AND deleted = 0").all()) {
      if (checkPass(pin, o.pin_hash)) { db.prepare('UPDATE staff SET pin_key = ? WHERE id = ?').run(k, o.id); return o; }
    }
    return null;
  };
  const pinTaken = (pin, exceptId) => { const s = staffByPin(pin); return !!s && s.id !== exceptId && !s.deleted; };
  const ipOf = (req) => req.ip || 'x';
  const tooMany = (req, res) => {
    const m = secLimit.blocked(ipOf(req), now().getTime());
    if (m) res.status(429).json({ error: `Terlalu banyak cubaan salah. Cuba lagi dalam ${m} minit.`, code: 'limit', params: { m } });
    return !!m;
  };
  const failed = (req) => { mon.loginFail(ipOf(req)); return secLimit.fail(ipOf(req), now().getTime()); };
  const staffVer = db.prepare('SELECT active, sver FROM staff WHERE id = ?');
  const requireRole = (...roles) => (req, res, next) => {
    const u = user(req);
    if (!u) return res.status(401).json({ error: 'Sila log masuk.' });
    // Sesi admin lama tamat bila kata laluan admin ditukar.
    if (u.role === 'admin' && (u.ver || 0) !== sec.ver()) {
      req.session = null;
      return res.status(401).json({ error: 'Sila log masuk.' });
    }
    // Sesi staff tamat bila admin tukar PIN atau nyahaktifkan nama itu.
    if (u.role !== 'admin' && u.staffId) {
      const st = staffVer.get(u.staffId);
      if (!st || !st.active || (st.sver || 0) !== (u.sv || 0)) {
        req.session = null;
        return res.status(401).json({ error: 'Sila log masuk.' });
      }
    }
    if (u.role !== 'admin' && !roles.includes(u.role)) return res.status(403).json({ error: 'Akses tidak dibenarkan.' });
    next();
  };
  const pushToCustomer = (orderId) => {
    const row = O.getOrderRow(db, orderId);
    if (row) io.to(`order:${row.id}:${row.token}`).emit('order', O.publicView(db, row, now()));
  };
  // Skrin staff muat semula senarai bila diberitahu. Masa sibuk, gabungkan isyarat:
  // paling kerap sekali setiap 250 ms, supaya 100 pesanan serentak tidak jadi 100 muat semula.
  let staffTimer = null;
  let staffLast = 0;
  // Senarai staff dikira sekali dan dikongsi semua skrin (waktu puncak: puluhan skrin muat serentak).
  let staffCache = null;
  const staffChanged = () => {
    staffCache = null;
    if (staffTimer) return;
    const wait = Math.max(0, staffLast + 250 - Date.now());
    staffTimer = setTimeout(() => {
      staffTimer = null;
      staffLast = Date.now();
      io.to('staff').emit('orders:changed');
    }, wait);
  };
  // Pelan kerusi live: penonton yang sedang memilih kerusi menyertai bilik `seats:<tayangan>` dan
  // dapat senarai kerusi yang sudah ada pesanan setiap kali pesanan berubah (digabung 200 ms).
  const seatTimers = new Map();
  const pushSeats = (sid) => {
    sid = Number(sid);
    if (!sid || seatTimers.has(sid)) return;
    seatTimers.set(sid, setTimeout(() => {
      seatTimers.delete(sid);
      io.to(`seats:${sid}`).emit('seats', { showing: sid, ...O.seatStatus(db, sid, now()) });
    }, 200));
  };
  const notify = (orderId) => {
    staffChanged();
    if (orderId) {
      pushToCustomer(orderId);
      // Trip crew: penonton lain dalam perjalanan yang sama nampak hentian ini dah sampai / crew dah keluar.
      const row = O.getOrderRow(db, orderId);
      if (row) for (const id of O.tripMates(db, row)) pushToCustomer(id);
      const r = db.prepare('SELECT showing_id FROM orders WHERE id = ?').get(orderId);
      if (r) pushSeats(r.showing_id);
    }
  };

  // ---------- awam (penonton) ----------
  const api = express.Router();
  // rawBody untuk webhook gateway (tandatangan dikira atas bait asal).
  api.use(express.json({ limit: '50kb', verify: (req, res, buf) => { if (req.url.startsWith('/pay/')) req.rawBody = buf; } }));

  api.get('/public/showings', wrap((req, res) => res.json(O.orderableShowings(db, now()))));

  // Gambar sebenar item menu (pilihan). Tanpa gambar, halaman guna ilustrasi.
  const photoDir = path.join(dataDir, 'menu-photo');
  const photoFile = (code) => path.join(photoDir, String(code).replace(/[^A-Za-z0-9_-]/g, '_'));
  const photoVersion = (code) => {
    try { return Math.round(fs.statSync(photoFile(code)).mtimeMs); } catch { return 0; }
  };
  // Gambar asal (dipotong dari papan menu) dalam setup/gambar-menu/<KOD>.jpg.
  // Dipasang sekali sahaja bagi setiap kod; kalau admin buang/tukar, kekal pilihan admin.
  const defaultPhotoDir = config.defaultPhotoDir === undefined ? path.join(__dirname, '..', 'setup', 'gambar-menu') : config.defaultPhotoDir;
  function seedDefaultPhotos() {
    if (!defaultPhotoDir || !fs.existsSync(defaultPhotoDir)) return 0;
    const markFile = path.join(photoDir, '.gambar-asal.json');
    let done = [];
    try { done = JSON.parse(fs.readFileSync(markFile, 'utf8')); } catch { /* belum ada */ }
    let n = 0;
    for (const { code } of db.prepare('SELECT code FROM menu').all()) {
      const src = path.join(defaultPhotoDir, `${code}.jpg`);
      if (done.includes(code) || !fs.existsSync(src)) continue;
      fs.mkdirSync(photoDir, { recursive: true });
      const f = photoFile(code);
      if (!fs.existsSync(f)) {
        fs.copyFileSync(src, f);
        fs.writeFileSync(`${f}.json`, JSON.stringify({ type: 'image/jpeg' }));
        n++;
      }
      done.push(code);
    }
    if (n || done.length) fs.writeFileSync(markFile, JSON.stringify(done));
    return n;
  }
  seedDefaultPhotos();

  api.get('/public/menu-photo/:code', (req, res) => {
    const f = photoFile(req.params.code);
    if (!fs.existsSync(f)) return res.status(404).json({ error: 'Tiada gambar.' });
    const meta = JSON.parse(fs.readFileSync(`${f}.json`, 'utf8'));
    res.setHeader('Content-Type', meta.type);
    res.setHeader('Cache-Control', 'public, max-age=604800, immutable');
    fs.createReadStream(f).pipe(res);
  });

  api.get('/public/menu', wrap((req, res) => {
    const items = db.prepare('SELECT code, name, category, price_cents, size, description, allergens, options, art, addon FROM menu WHERE available = 1 ORDER BY sort, name').all()
      .map((m) => {
        const v = photoVersion(m.code);
        return { ...m, options: L.parseOptions(m.options).filter(Boolean), photo: v ? `/api/public/menu-photo/${encodeURIComponent(m.code)}?v=${v}` : null };
      });
    const s = getSettings(db);
    res.json({ items, cash_limit_cents: s.cash_limit_rm * 100 });
  }));

  // Pas imbas: pesanan hanya dibenarkan untuk tempoh tertentu selepas penonton imbas QR di panggung.
  // Pautan dalam QR ada kod rahsia (?k=...). Pelayar dialihkan ke alamat bersih, jadi sejarah pelayar
  // tidak menyimpan kod itu: buka semula dari rumah selepas tamat tempoh tidak boleh pesan.
  // Tempoh pas tidak kurang daripada PASS_FLOOR minit: nilai sangat kecil (cth. 2) buat penonton tercampak keluar
  // semasa masih memilih makanan. Pas juga "bergerak": selagi halaman terbuka dan aktif, ia dilanjutkan.
  const PASS_FLOOR = 30;
  const passMins = () => { const m = getSettings(db).scan_pass_minutes; return m > 0 ? Math.max(m, PASS_FLOOR) : 0; };
  // Elak pesanan palsu: selepas pesanan pertama dari satu imbas, penonton ada reorder_window_minutes sahaja untuk
  // pesan lagi / tambah item. Selepas itu pas "dimatikan" dan perlu imbas QR semula (sejarah pesanan masih boleh dibaca).
  const passInfo = (req) => {
    const mins = passMins();
    const pass = (req.session && req.session.pass) || 0;
    const cap = (req.session && req.session.cap) || 0;
    const until = cap && pass ? Math.min(pass, cap) : pass;
    return {
      required: mins > 0,
      ok: mins <= 0 || until > now().getTime(),
      expires_at: mins > 0 ? until || null : null,
      reorder_until: mins > 0 && cap ? cap : null,
      window_minutes: getSettings(db).reorder_window_minutes,
      now: now().getTime(),
    };
  };
  // Pesanan pertama selepas imbas memulakan tempoh pesan lagi (pesanan seterusnya tidak memanjangkannya).
  const startWindow = (req) => {
    const w = getSettings(db).reorder_window_minutes;
    if (passMins() > 0 && w > 0 && !req.session.cap) req.session.cap = now().getTime() + w * 60000;
  };
  const scanRequired = (res) => mon.noScan() || res.status(403).json({ error: 'Sila imbas QR di panggung untuk membuat pesanan.', code: 'scan_required' });
  app.get('/', (req, res, next) => {
    if (!req.query.k) return next();
    if (safeEqual(String(req.query.k), getScanKey(db))) {
      req.session.pass = now().getTime() + Math.max(passMins(), 1) * 60000;
      req.session.cap = 0; // imbas semula: tempoh pesan lagi bermula semula selepas pesanan seterusnya
      req.session.dev = req.session.dev || crypto.randomBytes(9).toString('base64url');
    }
    // Imbas semula dari "Pesan lagi" / "Tambah item" (pengimbas dalam halaman): kekalkan pesanan asal.
    const keep = new URLSearchParams();
    for (const k of ['again', 'add', 't']) if (typeof req.query[k] === 'string' && /^[\w-]{1,80}$/.test(req.query[k])) keep.set(k, req.query[k]);
    res.redirect(302, keep.has('t') && (keep.has('again') || keep.has('add')) ? `/?${keep}` : '/');
  });
  api.get('/public/pass', (req, res) => res.json(passInfo(req)));
  // Denyut dari halaman pesan yang terbuka: lanjutkan pas yang MASIH sah (pas tamat tetap perlu imbas semula).
  api.post('/public/pass/touch', (req, res) => {
    const p = passInfo(req);
    if (p.required && p.ok) {
      req.session.pass = now().getTime() + passMins() * 60000;
      return res.json(passInfo(req));
    }
    res.json(p);
  });
  // ---------- Promosi (karusel atas halaman penonton) ----------
  // Gambar dalam data/promo/<id>; tetapan (susunan, papar, slaid automatik, teks) dalam data/promo/promo.json.
  // Kali pertama: gambar asal dari setup/promo/ disalin masuk supaya admin boleh tukar atau padam.
  const promoDir = path.join(dataDir, 'promo');
  const promoConf = path.join(promoDir, 'promo.json');
  const PROMO_MAX = 10;
  const promoId = (id) => (/^[a-z0-9]{6,24}$/.test(String(id)) ? String(id) : null);
  const promoTypes = { 'image/jpeg': 1, 'image/png': 1, 'image/webp': 1 };
  const promoText = (v) => String(v || '').replace(/\s+/g, ' ').trim().slice(0, 80);
  function readPromo() {
    let c = null;
    try { c = JSON.parse(fs.readFileSync(promoConf, 'utf8')); } catch { /* belum ada */ }
    if (!c) {
      c = { images: [], hot: true, info: true, text: {} };
      const src = config.defaultPromoDir === undefined ? path.join(__dirname, '..', 'setup', 'promo') : config.defaultPromoDir;
      let files = [];
      try { files = fs.readdirSync(src).filter((f) => /\.(jpe?g|png|webp)$/i.test(f)).sort(); } catch { /* tiada */ }
      fs.mkdirSync(promoDir, { recursive: true });
      for (const f of files.slice(0, PROMO_MAX)) {
        const id = crypto.randomBytes(6).toString('hex');
        fs.copyFileSync(path.join(src, f), path.join(promoDir, id));
        c.images.push({ id, type: /png$/i.test(f) ? 'image/png' : /webp$/i.test(f) ? 'image/webp' : 'image/jpeg', on: true, v: Date.now() });
      }
      fs.writeFileSync(promoConf, JSON.stringify(c));
    }
    c.images = (c.images || []).filter((i) => promoId(i.id) && fs.existsSync(path.join(promoDir, i.id)));
    c.text = c.text || {};
    return c;
  }
  const writePromo = (c) => { fs.mkdirSync(promoDir, { recursive: true }); fs.writeFileSync(promoConf, JSON.stringify(c)); };
  const promoUrl = (i) => `/api/public/promo-img/${i.id}?v=${i.v || 0}`;

  api.get('/public/promos', wrap((req, res) => {
    const c = readPromo();
    res.set('Cache-Control', 'no-cache').json({
      images: c.images.filter((i) => i.on).map(promoUrl),
      hot: c.hot !== false,
      info: c.info !== false,
      text: c.text,
    });
  }));
  api.get('/public/promo-img/:id', (req, res) => {
    const id = promoId(req.params.id);
    const i = id && readPromo().images.find((x) => x.id === id);
    if (!i) return res.status(404).json({ error: 'Tiada gambar.' });
    res.setHeader('Content-Type', i.type);
    res.setHeader('Cache-Control', 'public, max-age=604800, immutable');
    fs.createReadStream(path.join(promoDir, i.id)).pipe(res);
  });
  api.get('/public/info', (req, res) => {
    const s = getSettings(db);
    // Waktu buka pesanan (mod tanpa jadual) supaya penonton tahu bila boleh pesan bila belum dibuka.
    const hm = (m) => `${String(Math.floor((m % 1440) / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
    const opens = s.use_schedule ? null : hm(s.open_minutes);
    res.json({ cinema: getCinemaName(db), group_max: Math.max(1, s.group_max_seats || 1), opens });
  });

  api.post('/public/orders', wrap((req, res) => {
    const b = req.body || {};
    // "Pesan lagi": token pesanan asal membuktikan penonton yang sama; kerusi dan tayangan diambil daripadanya.
    if (b.parent && typeof b.parent === 'object') {
      const parent = O.getOrderRow(db, b.parent.id);
      if (!parent || !safeEqual(parent.token, String(b.parent.t || ''))) return res.status(404).json({ error: 'Pesanan tidak dijumpai.' });
      if (!passInfo(req).ok) return scanRequired(res);
      if (!req.session.dev) req.session.dev = crypto.randomBytes(9).toString('base64url');
      const out = O.reorder(db, parent, { items: b.items, payment: b.payment, note: b.note, name: b.name, device: req.session.dev }, now());
      startWindow(req);
      notify(out.id);
      pushOrder(out.id, 'new');
      return res.status(201).json(out);
    }
    if (!passInfo(req).ok) return scanRequired(res);
    if (!req.session.dev) req.session.dev = crypto.randomBytes(9).toString('base64url');
    const out = O.createOrder(db, { showingId: b.showingId, seat: b.seat, seats: Array.isArray(b.seats) ? b.seats.slice(0, 20) : [], items: b.items, payment: b.payment, note: b.note, name: b.name, device: req.session.dev }, now());
    startWindow(req);
    notify(out.id);
    pushOrder(out.id, 'new');
    res.status(201).json(out);
  }));

  // Pesanan saya: senarai pesanan dari telefon ini (sesi + id/token yang disimpan dalam telefon).
  api.post('/public/my-orders', wrap((req, res) => {
    res.json({ orders: O.myOrders(db, req.session.dev || '', (req.body || {}).orders, now()) });
  }));
  api.get('/public/orders/:id', wrap((req, res) => {
    const row = O.getOrderRow(db, req.params.id);
    if (!row || !safeEqual(row.token, req.query.t || '')) return res.status(404).json({ error: 'Pesanan tidak dijumpai.' });
    res.json(O.publicView(db, row, now()));
  }));

  // Penonton tekan butang "panggil candy bar" (siren di skrin staff). Had kadar biasa untuk API awam terpakai.
  api.post('/public/orders/:id/nudge', wrap((req, res) => {
    const row = O.getOrderRow(db, req.params.id);
    const tok = (req.body && req.body.t) || req.query.t || '';
    if (!row || !safeEqual(row.token, tok)) return res.status(404).json({ error: 'Pesanan tidak dijumpai.' });
    const r = O.nudgeOrder(db, row.id, now());
    notify(r.id);
    pushOrder(r.id, 'nudge');
    res.json(O.publicView(db, r, now()));
  }));

  // ---------- payment gateway (soket; lalai 'manual' = tiada bayaran online) ----------
  const payProvider = () => Pay.get(config.paymentProvider || process.env.PAYMENT_PROVIDER || 'manual');
  api.get('/public/pay-info', (req, res) => res.json({ online: !!payProvider().online, provider: payProvider().name }));
  // Penonton minta bil gateway untuk pesanan sendiri; pulang url halaman bayar gateway.
  api.post('/public/orders/:id/pay', wrap(async (req, res) => {
    const row = O.getOrderRow(db, req.params.id);
    const b = req.body || {};
    if (!row || !safeEqual(row.token, String(b.t || ''))) return res.status(404).json({ error: 'Pesanan tidak dijumpai.' });
    const p = payProvider();
    if (!p.online) return res.status(400).json({ error: 'Bayaran online belum disediakan.', code: 'no_gateway' });
    if (row.paid) return res.status(400).json({ error: 'Pesanan ini sudah dibayar.', code: 'paid' });
    if (row.status === 'cancelled') return res.status(400).json({ error: 'Pesanan ini sudah dibatalkan.', code: 'state' });
    const base = config.publicUrl || `${req.protocol}://${req.get('host')}`;
    const out = await p.create(O.publicView(db, row, now()), { returnUrl: `${base}/pesanan?id=${row.id}&t=${encodeURIComponent(row.token)}`, callbackUrl: `${base}/api/pay/webhook/${p.name}` });
    if (!out || !out.url || !out.ref) throw new Error('Gateway tidak pulangkan url / rujukan.');
    db.prepare('UPDATE orders SET pay_ref = ?, pay_provider = ? WHERE id = ?').run(String(out.ref), p.name, row.id);
    res.json({ url: out.url });
  }));
  // Webhook gateway: penyedia sahkan tandatangan; pesanan ditanda dibayar bila rujukan + jumlah sepadan.
  api.post('/pay/webhook/:provider', express.raw({ type: (req) => !req.is('json'), limit: '50kb' }), wrap(async (req, res) => {
    const p = payProvider();
    if (!p.online || p.name !== req.params.provider || typeof p.verify !== 'function') return res.status(404).json({ error: 'Tidak dijumpai.' });
    const raw = req.rawBody || (Buffer.isBuffer(req.body) ? req.body : Buffer.alloc(0));
    const v = await p.verify(req, raw);
    if (!v) return res.status(400).json({ error: 'Tandatangan webhook tidak sah.', code: 'signature' });
    if (v.paid) {
      const row = O.markPaidOnline(db, p.name, v.ref, v.amount_cents, now());
      notify(row.id);
    }
    res.json({ ok: true });
  }));

  // Penonton tambah item ke pesanan sendiri (token pesanan membuktikan pemilik). Ikut tempoh pesan lagi yang sama.
  api.post('/public/orders/:id/add', wrap((req, res) => {
    const row = O.getOrderRow(db, req.params.id);
    const b = req.body || {};
    if (!row || !safeEqual(row.token, b.t || '')) return res.status(404).json({ error: 'Pesanan tidak dijumpai.' });
    if (!passInfo(req).ok) return scanRequired(res);
    const r = O.addToOrder(db, row.id, b.items, now());
    notify(r.id);
    res.json(O.publicView(db, r, now()));
  }));

  // Penonton batal sendiri (dalam had masa, sebelum candy bar mula sedia), dengan sebab.
  api.post('/public/orders/:id/cancel', wrap((req, res) => {
    const row = O.getOrderRow(db, req.params.id);
    const b = req.body || {};
    if (!row || !safeEqual(row.token, String(b.t || ''))) return res.status(404).json({ error: 'Pesanan tidak dijumpai.' });
    const r = O.customerCancel(db, row.id, b.reason, now());
    notify(r.id);
    res.json(O.publicView(db, r, now()));
  }));

  // Penonton tersalah dewan/kerusi: tukar sendiri, candy bar dapat alarm.
  api.post('/public/orders/:id/move', wrap((req, res) => {
    const row = O.getOrderRow(db, req.params.id);
    const b = req.body || {};
    if (!row || !safeEqual(row.token, String(b.t || ''))) return res.status(404).json({ error: 'Pesanan tidak dijumpai.' });
    const r = O.moveOrder(db, row.id, { showingId: b.showingId, seat: b.seat, seats: Array.isArray(b.seats) ? b.seats.slice(0, 20) : [] }, now());
    r.ids.forEach((i) => notify(i));
    pushSeats(row.showing_id); // kerusi lama kosong semula di pelan penonton lain
    res.json(O.publicView(db, r.order, now()));
  }));

  // Rating penonton selepas pesanan sampai.
  api.post('/public/orders/:id/rate', wrap((req, res) => {
    const row = O.getOrderRow(db, req.params.id);
    const b = req.body || {};
    if (!row || !safeEqual(row.token, String(b.t || ''))) return res.status(404).json({ error: 'Pesanan tidak dijumpai.' });
    const r = O.rateOrder(db, row.id, b.stars, b.note, now());
    staffChanged();
    res.json(O.publicView(db, r, now()));
  }));

  // ---------- log masuk staff ----------
  api.get('/auth/staff', wrap((req, res) => {
    res.json(db.prepare(`SELECT id, name, role FROM staff WHERE active = 1 AND deleted = 0 ORDER BY role, name`).all());
  }));

  api.post('/auth/login', wrap((req, res) => {
    const { staffId, pin, role } = req.body || {};
    // Staff: taip PIN sahaja. PIN sendiri (admin tetapkan, unik) terus mengenal pasti staff itu.
    // PIN staff bersama (STAFF_PIN) tidak mengenal pasti sesiapa: pelayan minta nama (need_name), cara lama.
    if (role === 'kitchen' || role === 'runner') {
      const ip = 'ip:' + ipOf(req);
      const m = staffLimit.blocked(ip, now().getTime());
      if (m) return res.status(429).json({ error: `Terlalu banyak cubaan salah. Cuba lagi dalam ${m} minit.`, code: 'limit', params: { m } });
      const p = String(pin || '').trim();
      const fail = () => { mon.loginFail(ip); staffLimit.fail(ip, now().getTime()); return res.status(401).json({ error: 'PIN salah.' }); };
      const done = (s) => {
        if (s.role !== role) db.prepare('UPDATE staff SET role = ? WHERE id = ?').run(role, s.id);
        staffLimit.ok(ip);
        req.session.user = { staffId: Number(s.id), name: s.name, role, sv: s.sver || 0 };
        return res.json(req.session.user);
      };
      let s = p ? staffByPin(p) : null;
      if (s) {
        if (!s.active || s.deleted) return res.status(403).json({ error: 'Nama ini telah dinyahaktifkan oleh admin.' });
        if (s.role === 'admin') return res.status(403).json({ error: 'Akaun ini akaun admin. Log masuk sebagai Admin.' });
        return done(s);
      }
      if (!p || !safeEqual(p, config.staffPin)) return fail();
      // PIN bersama: perlukan nama.
      const name = String(req.body.name || '').replace(/\s+/g, ' ').trim();
      if (!name) return res.status(400).json({ error: 'PIN bersama: masukkan nama anda.', code: 'need_name' });
      if (name.length < 2 || name.length > 30) return res.status(400).json({ error: 'Masukkan nama anda (2 hingga 30 huruf).', code: 'need_name' });
      s = db.prepare('SELECT id, name, role, active, pin_hash, sver FROM staff WHERE name = ? COLLATE NOCASE AND deleted = 0').get(name);
      if (s && s.pin_hash) return fail(); // ada PIN sendiri: PIN bersama tidak diterima
      if (s && !s.active) return res.status(403).json({ error: 'Nama ini telah dinyahaktifkan oleh admin.' });
      if (s && s.role === 'admin') return res.status(403).json({ error: 'Akaun ini akaun admin. Log masuk sebagai Admin.' });
      if (!s) {
        if (!getSettings(db).staff_signup) return res.status(403).json({ error: 'Nama ini belum didaftar. Minta admin tambah anda dalam senarai staff.', code: 'no_staff' });
        const id = db.prepare("INSERT INTO staff (name, role, phone, shift, active) VALUES (?, ?, '', '', 1)").run(name, role).lastInsertRowid;
        s = { id, name, role, sver: 0 };
      }
      return done(s);
    }
    if (staffId === 'admin') {
      if (tooMany(req, res)) return;
      if (!sec.checkSecret(pin || '')) {
        failed(req);
        return res.status(401).json(sec.hasPassword() ? { error: 'Kata laluan salah.' } : { error: 'PIN salah.' });
      }
      secLimit.ok(ipOf(req));
      req.session.user = { staffId: null, name: 'Admin', role: 'admin', ver: sec.ver() };
      return res.json(req.session.user);
    }
    const s = db.prepare('SELECT id, name, role, pin_hash, sver FROM staff WHERE id = ? AND active = 1').get(Number(staffId));
    if (!s) return res.status(401).json({ error: 'Staff tidak dijumpai.' });
    if (s.role === 'admin') {
      if (tooMany(req, res)) return;
      if (!sec.checkSecret(pin || '')) { failed(req); return res.status(401).json({ error: 'PIN salah.' }); }
      secLimit.ok(ipOf(req));
    } else {
      const key = 'ip:' + ipOf(req);
      const m = staffLimit.blocked(key, now().getTime());
      if (m) return res.status(429).json({ error: `Terlalu banyak cubaan salah. Cuba lagi dalam ${m} minit.`, code: 'limit', params: { m } });
      const ok = s.pin_hash ? checkPass(String(pin || ''), s.pin_hash) : safeEqual(pin || '', config.staffPin);
      if (!ok) { mon.loginFail(ipOf(req)); staffLimit.fail(key, now().getTime()); return res.status(401).json({ error: 'PIN salah.' }); }
      staffLimit.ok(key);
    }
    req.session.user = { staffId: s.id, name: s.name, role: s.role };
    if (s.role !== 'admin') req.session.user.sv = s.sver || 0;
    if (s.role === 'admin') req.session.user.ver = sec.ver();
    res.json(req.session.user);
  }));

  api.post('/auth/logout', (req, res) => {
    req.session = null;
    res.json({ ok: true });
  });

  api.get('/auth/me', (req, res) => res.json(user(req)));

  // Lupa kata laluan admin: OTP authenticator (atau kod pemulihan) + kata laluan baru.
  api.post('/auth/forgot', wrap((req, res) => {
    if (tooMany(req, res)) return;
    const b = req.body || {};
    if (!sec.hasTotp()) return res.status(400).json({ error: 'Aplikasi authenticator belum disediakan. Log masuk dengan PIN admin dari config.env, atau minta pemilik server jalankan reset-admin.sh.', code: 'no_totp' });
    const pw = String(b.password || '');
    if (pw.length < 8 || pw.length > 128) return res.status(400).json({ error: 'Kata laluan baru mesti sekurang-kurangnya 8 aksara.', code: 'weak' });
    if (!sec.checkSecond(b.code, now().getTime())) { failed(req); return res.status(401).json({ error: 'Kod OTP atau kod pemulihan salah.', code: 'otp' }); }
    secLimit.ok(ipOf(req));
    sec.setPassword(pw);
    req.session.user = { staffId: null, name: 'Admin', role: 'admin', ver: sec.ver() };
    res.json(req.session.user);
  }));

  // ---------- staff (dapur + runner, satu peranan) ----------
  // Notifikasi popup: kunci awam VAPID, langgan / berhenti untuk peranti ini, dan hantar ujian.
  api.get('/staff/push', requireRole('kitchen', 'runner'), (req, res) => res.json({ key: push.publicKey, devices: push.count() }));
  api.post('/staff/push', requireRole('kitchen', 'runner'), wrap(async (req, res) => {
    const b = req.body || {};
    if (!push.subscribe(b.subscription, (user(req) || {}).staffId, req.get('user-agent'))) return res.status(400).json({ error: 'Langganan notifikasi tidak sah.' });
    if (b.test) await push.notifyAll({ title: '✅ Notifikasi popup aktif', body: 'Peranti ini akan dapat popup setiap kali ada pesanan baru, walaupun skrin staff tertutup.', tag: 'test', url: '/dapur' }, b.subscription.endpoint);
    res.json({ ok: true, devices: push.count() });
  }));
  api.post('/staff/push/off', requireRole('kitchen', 'runner'), wrap((req, res) => {
    push.unsubscribe((req.body || {}).endpoint);
    res.json({ ok: true, devices: push.count() });
  }));

  api.get('/staff/orders', requireRole('kitchen', 'runner'), wrap((req, res) => {
    const t = Date.now();
    if (!staffCache || t - staffCache.at > 1000) staffCache = { at: t, json: JSON.stringify(O.staffOrders(db, now())) };
    res.type('json').send(staffCache.json);
  }));

  api.post('/staff/orders/:id/advance', requireRole('kitchen', 'runner'), wrap((req, res) => {
    const row = O.advanceOrder(db, req.params.id, user(req), now());
    notify(row.id);
    res.json({ ok: true, status: row.status });
  }));

  api.post('/staff/orders/:id/deliver', requireRole('kitchen', 'runner'), wrap((req, res) => {
    const row = O.deliverOrder(db, req.params.id, user(req), (req.body || {}).method, now());
    notify(row.id);
    res.json({ ok: true });
  }));

  api.post('/staff/orders/:id/delay', requireRole('kitchen', 'runner'), wrap((req, res) => {
    const b = req.body || {};
    const row = O.delayOrder(db, req.params.id, user(req), b.minutes, b.note, now());
    notify(row.id);
    res.json({ ok: true, extra_minutes: row.extra_minutes });
  }));

  api.post('/staff/orders/:id/ack-nudge', requireRole('kitchen', 'runner'), wrap((req, res) => {
    const row = O.ackNudge(db, req.params.id, user(req), now());
    notify(row.id);
    res.json({ ok: true });
  }));

  api.post('/staff/orders/:id/cancel', requireRole('kitchen', 'runner'), wrap((req, res) => {
    const b = req.body || {};
    const row = O.cancelOrder(db, req.params.id, user(req), b.reason, !!b.blockSeat, now());
    notify(row.id);
    res.json({ ok: true });
  }));

  const duitnowFile = path.join(dataDir, 'duitnow');
  // QR bayaran tidak wajib: staff boleh guna QR sendiri. Skrin staff tanya sama ada admin ada muat naik satu.
  // Tetapan yang skrin staff perlukan.
  // Sejarah pesanan untuk staff: hari ini atau semalam sahaja (tapis nombor/kerusi/nama, status).
  api.get('/staff/history', requireRole('kitchen', 'runner'), wrap((req, res) => {
    const back = req.query.day === 'yesterday' ? 1 : 0;
    const d = L.localDateString(new Date(now().getTime() - back * 86400000));
    const st = ['active', 'delivered', 'cancelled'].includes(req.query.status) ? req.query.status : '';
    const r = O.orderHistory(db, { from: d, to: d, q: String(req.query.q || '').slice(0, 40), status: st, limit: 500 });
    const all = O.orderHistory(db, { from: d, to: d, limit: 5000 }).orders;
    const sum = { orders: 0, cents: 0, qr: 0, cash: 0, cancelled: 0 };
    for (const o of all) {
      if (o.status === 'cancelled') { sum.cancelled++; continue; }
      sum.orders++;
      if (o.status === 'delivered' && o.paid) { sum.cents += o.total_cents; sum[o.paid_method === 'cash' ? 'cash' : 'qr'] += o.total_cents; }
    }
    res.json({ date: d, sum, more: r.more, orders: r.orders.map(({ device, ...o }) => o) });
  }));
  // Jam undur di skrin staff: mod tanpa jadual = tutup/buka pesanan; mod jadual = tayangan seterusnya bermula.
  function staffCountdown(s) {
    const t = now();
    if (!s.use_schedule) return L.serviceCountdown(t, s);
    const today = L.localDateString(t);
    const tomorrow = L.localDateString(new Date(t.getTime() + 86400000));
    const rows = db.prepare(
      `SELECT s.*, h.name AS hall_name FROM showings s JOIN halls h ON h.code = s.hall_code
       WHERE s.date IN (?, ?) AND h.status = 'Aktif' AND s.film != ''`
    ).all(today, tomorrow);
    let best = null;
    for (const r of rows) {
      const at = L.showingTimes(r, s).start.getTime();
      if (at > t.getTime() && (!best || at < best.at)) best = { kind: 'show', at, from: at - 3600000, hall: r.hall_name, film: r.film };
    }
    return best;
  }
  api.get('/staff/config', requireRole('kitchen', 'runner'), (req, res) => {
    const s = getSettings(db);
    res.json({ voice: !!s.staff_voice, big: s.big_order_items, overdue: s.unstarted_alert_minutes, next: staffCountdown(s), now: now().getTime() });
  });
  api.get('/staff/duitnow/status', requireRole('kitchen', 'runner'), (req, res) => res.json({ uploaded: fs.existsSync(duitnowFile) }));
  api.get('/staff/duitnow', requireRole('kitchen', 'runner'), (req, res) => {
    if (!fs.existsSync(duitnowFile)) return res.status(404).json({ error: 'QR DuitNow belum dimuat naik.' });
    const meta = JSON.parse(fs.readFileSync(`${duitnowFile}.json`, 'utf8'));
    res.setHeader('Content-Type', meta.type);
    res.setHeader('Cache-Control', 'private, max-age=300');
    fs.createReadStream(duitnowFile).pipe(res);
  });

  // ---------- admin ----------
  const admin = express.Router();
  admin.use(requireRole('admin'));

  // ---------- keselamatan admin ----------
  admin.get('/security', (req, res) => res.json(sec.status()));
  // Sedia / tukar aplikasi authenticator. Perlu kata laluan semasa; jika sudah ada, perlu OTP lama juga.
  admin.post('/security/totp/start', wrap(async (req, res) => {
    if (tooMany(req, res)) return;
    const b = req.body || {};
    if (!sec.checkSecret(String(b.current || ''))) { failed(req); return res.status(403).json({ error: 'Kata laluan / PIN admin salah.', code: 'current' }); }
    if (sec.hasTotp() && !sec.checkSecond(b.code, now().getTime())) { failed(req); return res.status(403).json({ error: 'Kod OTP atau kod pemulihan salah.', code: 'otp' }); }
    secLimit.ok(ipOf(req));
    res.json(await sec.startTotp(getCinemaName(db) || 'Admin'));
  }));
  admin.post('/security/totp/confirm', wrap((req, res) => {
    if (tooMany(req, res)) return;
    const codes = sec.confirmTotp((req.body || {}).code, now().getTime());
    if (!codes) { failed(req); return res.status(400).json({ error: 'Kod OTP salah. Pastikan jam telefon tepat dan cuba kod terbaru.', code: 'otp' }); }
    secLimit.ok(ipOf(req));
    res.json({ ok: true, recovery: codes });
  }));
  admin.post('/security/recovery', wrap((req, res) => {
    if (tooMany(req, res)) return;
    if (!sec.checkSecond((req.body || {}).code, now().getTime())) { failed(req); return res.status(403).json({ error: 'Kod OTP atau kod pemulihan salah.', code: 'otp' }); }
    secLimit.ok(ipOf(req));
    res.json({ ok: true, recovery: sec.newRecovery() });
  }));
  // Tukar kata laluan: kata laluan semasa + OTP. Staff yang tahu PIN tidak boleh tukar tanpa telefon pemilik.
  admin.post('/security/password', wrap((req, res) => {
    if (tooMany(req, res)) return;
    const b = req.body || {};
    if (!sec.hasTotp()) return res.status(400).json({ error: 'Sediakan aplikasi authenticator dahulu.', code: 'no_totp' });
    const pw = String(b.password || '');
    if (pw.length < 8 || pw.length > 128) return res.status(400).json({ error: 'Kata laluan baru mesti sekurang-kurangnya 8 aksara.', code: 'weak' });
    if (!sec.checkSecret(String(b.current || ''))) { failed(req); return res.status(403).json({ error: 'Kata laluan / PIN admin salah.', code: 'current' }); }
    if (!sec.checkSecond(b.code, now().getTime())) { failed(req); return res.status(403).json({ error: 'Kod OTP atau kod pemulihan salah.', code: 'otp' }); }
    secLimit.ok(ipOf(req));
    sec.setPassword(pw);
    req.session.user = { ...user(req), ver: sec.ver() }; // sesi ini kekal, sesi lain dilog keluar
    res.json({ ok: true });
  }));

  admin.get('/overview', wrap((req, res) => {
    const halls = db.prepare('SELECT * FROM halls ORDER BY code').all().map((h) => {
      const rows = O.hallRows(db, h.code);
      return { ...h, rows: rows.length, seats: rows.reduce((a, r) => a + L.rowSeatCount(r), 0) };
    });
    const today = L.localDateString(now());
    res.json({
      halls,
      showings: db.prepare("SELECT * FROM showings WHERE date >= ? AND film != '' ORDER BY date, start LIMIT 300").all(today),
      menu: db.prepare('SELECT * FROM menu ORDER BY sort, name').all().map((m) => {
        const v = photoVersion(m.code);
        return { ...m, photo: v ? `/api/public/menu-photo/${encodeURIComponent(m.code)}?v=${v}` : null };
      }),
      staff: db.prepare("SELECT id, name, role, phone, shift, active, pin_hash <> '' AS has_pin FROM staff WHERE deleted = 0 ORDER BY role, name").all(),
      settings: { ...getSettings(db), cinema_name: getCinemaName(db) },
      duitnow: fs.existsSync(duitnowFile),
      orderable: O.orderableShowings(db, now()).map((s) => s.id),
    });
  }));

  admin.get('/report', wrap((req, res) => {
    const d = /^\d{4}-\d{2}-\d{2}$/.test(req.query.date || '') ? req.query.date : L.localDateString(now());
    res.json(O.dailyReport(db, d));
  }));

  // Padanan bayaran: pengurus semak DuitNow dengan penyata bank dan tunai dengan laci, kemudian tanda sepadan.
  const dayOf = (q) => (/^\d{4}-\d{2}-\d{2}$/.test(q || '') ? q : L.localDateString(now()));
  admin.get('/reconcile', wrap((req, res) => res.json(O.reconcileReport(db, dayOf(req.query.date)))));
  admin.post('/reconcile', express.json(), wrap((req, res) => {
    const b = req.body || {};
    let ids = Array.isArray(b.ids) ? b.ids.slice(0, 2000) : [];
    if (!ids.length && b.date && b.method) ids = O.reconcileReport(db, dayOf(b.date)).rows.filter((r) => r.method === b.method && !r.recon_at).map((r) => r.id);
    const n = O.setReconciled(db, ids, b.ok !== false, (user(req) || {}).name || 'Admin', now());
    res.json({ ok: true, changed: n });
  }));
  admin.get('/reconcile.csv', wrap((req, res) => {
    const r = O.reconcileReport(db, dayOf(req.query.date));
    const q = (v) => `"${String(v == null ? '' : v).replace(/"/g, '""')}"`;
    const hm = (t) => { const d = new Date(t); return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`; };
    const lines = [['Tarikh', 'Masa', 'Pesanan', 'Dewan', 'Kerusi', 'Cara bayar', 'Pilihan penonton', 'Jumlah (RM)', 'Dikutip oleh', 'Rujukan', 'Sepadan', 'Disemak oleh'].map(q).join(',')];
    for (const x of r.rows) lines.push([r.date, hm(x.at), x.number, x.hall_code, x.seat, x.method, x.chosen, (x.cents / 100).toFixed(2), x.collector, x.ref || x.number, x.recon_at ? 'Ya' : 'Belum', x.recon_by].map(q).join(','));
    res.type('text/csv').attachment(`padanan-bayaran-${r.date}.csv`).send('\ufeff' + lines.join('\r\n'));
  }));

  admin.get('/trend', wrap((req, res) => {
    const d = /^\d{4}-\d{2}-\d{2}$/.test(req.query.end || '') ? req.query.end : L.localDateString(now());
    const days = [7, 14, 30, 90].includes(Number(req.query.days)) ? Number(req.query.days) : 14;
    res.json(O.salesTrend(db, d, days));
  }));

  admin.post('/import', express.raw({ type: '*/*', limit: '10mb' }), wrap(async (req, res) => {
    if (!req.body || !req.body.length) return res.status(400).json({ error: 'Tiada fail.' });
    // Import yang mengubah susun atur kerusi perlu kunci pelan dibuka (PIN + OTP), sama seperti editor.
    const result = await importWorkbook(db, req.body, { allowLayout: layoutOpen(req) });
    if (result.locked) return res.status(403).json({ ...result, code: 'locked' });
    seedDefaultPhotos();
    notify();
    res.status(result.ok ? 200 : 400).json(result);
  }));

  // Sejarah pesanan: senarai bertapis dan muat turun CSV (untuk Excel).
  admin.get('/orders', wrap((req, res) => res.json(O.orderHistory(db, req.query))));
  admin.get('/orders.csv', wrap((req, res) => {
    const { orders } = O.orderHistory(db, { ...req.query, limit: 5000 });
    const STAT = { new: 'Baru', preparing: 'Sedang sedia', ready: 'Siap', on_the_way: 'Dalam perjalanan', delivered: 'Sampai', cancelled: 'Batal' };
    const t = (ms) => {
      if (!ms) return '';
      const d = new Date(ms);
      const p = (n) => String(n).padStart(2, '0');
      return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}`;
    };
    const cell = (v) => {
      const s = String(v ?? '');
      // Elak formula Excel daripada input penonton (cth. nota bermula dengan "=").
      const safe = /^[=+\-@]/.test(s) ? `'${s}` : s;
      return /[",\n]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
    };
    const head = ['No', 'Tarikh & masa', 'Dewan', 'Kerusi', 'Nama', 'Item', 'Jumlah (RM)', 'Bayaran', 'Status', 'Mula sedia', 'Siap', 'Dibawa', 'Sampai', 'Dibawa oleh', 'Kutip bayaran', 'Batal pada', 'Batal oleh', 'Sebab batal', 'Masa tambahan (min)', 'Sebab masa tambahan', 'Nota', 'Telefon', 'Batal oleh penonton', 'Tukar dewan/kerusi'];
    const lines = orders.map((o) => [
      o.number, t(o.created_at), o.hall_name, o.seat, o.customer_name,
      o.items.map((i) => `${i.qty}x ${i.name}${i.size ? ` ${i.size}` : ''}${i.options ? ` (${i.options})` : ''}`).join('; '),
      (o.total_cents / 100).toFixed(2), o.payment_method === 'qr' ? 'DuitNow QR' : 'Tunai', STAT[o.status] || o.status,
      t(o.times.preparing), t(o.times.ready), t(o.times.on_the_way), t(o.times.delivered),
      o.runner_name, o.collector_name, t(o.times.cancelled), o.canceller_name, o.cancel_reason, o.extra_minutes || '', o.delay_note, o.note, o.device,
      o.cancelled_by_customer ? 'Ya' : '', o.moves.map((m) => `${t(m.at)} ${m.from} -> ${m.to || '?'}`).join('; '),
    ].map(cell).join(','));
    const name = `sejarah-pesanan-${req.query.from || 'semua'}${req.query.to && req.query.to !== req.query.from ? `-hingga-${req.query.to}` : ''}.csv`;
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="${name.replace(/[^\w.-]/g, '')}"`);
    res.send(`\uFEFF${[head.join(','), ...lines].join('\r\n')}`);
  }));

  admin.get('/template', (req, res) => res.download(TEMPLATE, 'Template_Setup_Wayang.xlsx'));

  admin.post('/menu/:code/addon', express.json(), wrap((req, res) => {
    const r = db.prepare('UPDATE menu SET addon = ? WHERE code = ?').run(req.body && req.body.addon ? 1 : 0, req.params.code);
    if (!r.changes) return res.status(404).json({ error: 'Item tidak dijumpai.' });
    res.json({ ok: true });
  }));

  admin.post('/menu/:code/available', express.json(), wrap((req, res) => {
    const r = db.prepare('UPDATE menu SET available = ? WHERE code = ?').run(req.body && req.body.available ? 1 : 0, req.params.code);
    if (!r.changes) return res.status(404).json({ error: 'Item tidak dijumpai.' });
    res.json({ ok: true });
  }));

  // ---------- sunting menu terus dari admin ----------
  // Semak dan bersihkan satu item menu dari borang admin.
  function menuInput(b) {
    const str = (v, n = 200) => String(v ?? '').trim().slice(0, n);
    const name = str(b.name, 80);
    const price = Number(b.price);
    if (!name) throw new L.RuleError('Nama item wajib diisi.', 'menu');
    if (!Number.isFinite(price) || price < 0 || price > 9999) throw new L.RuleError('Harga tidak sah.', 'menu');
    const options = str(b.options, 1000);
    if (L.parseOptions(options).some((g) => !g)) throw new L.RuleError('Format Pilihan tidak sah. Contoh: Perisa: Caramel / Butter; Air: Coca-Cola / Sprite', 'menu');
    let art = '';
    if (b.art && typeof b.art === 'object') {
      const ids = (a) => (Array.isArray(a) ? a.filter((x) => /^[a-z_]{1,30}$/.test(x)).slice(0, 2) : []);
      const a = { m: ids(b.art.m), d: ids(b.art.d), bg: /^[a-z]{1,20}$/.test(b.art.bg) ? b.art.bg : 'auto' };
      if (a.m.length || a.d.length) art = JSON.stringify(a);
    }
    return {
      name, price_cents: Math.round(price * 100), category: str(b.category, 40) || 'Lain-lain', size: str(b.size, 40),
      description: str(b.description, 300), allergens: str(b.allergens, 120), options, art, available: b.available === false ? 0 : 1,
    };
  }

  admin.post('/menu', express.json(), wrap((req, res) => {
    const b = req.body || {};
    const code = String(b.code || '').trim().toUpperCase();
    if (!/^[A-Z0-9_-]{1,20}$/.test(code)) throw new L.RuleError('Kod item hanya huruf dan nombor, cth. CB11.', 'menu');
    if (db.prepare('SELECT 1 FROM menu WHERE code = ?').get(code)) return res.status(409).json({ error: `Kod ${code} sudah digunakan.` });
    const m = menuInput(b);
    const sort = (db.prepare('SELECT MAX(sort) AS s FROM menu').get().s || 0) + 1;
    db.prepare(`INSERT INTO menu (code, name, category, price_cents, size, description, allergens, available, sort, options, art)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`).run(code, m.name, m.category, m.price_cents, m.size, m.description, m.allergens, m.available, sort, m.options, m.art);
    res.json({ ok: true, code });
  }));

  admin.put('/menu/:code', express.json(), wrap((req, res) => {
    const m = menuInput(req.body || {});
    const r = db.prepare(`UPDATE menu SET name = ?, category = ?, price_cents = ?, size = ?, description = ?, allergens = ?, available = ?, options = ?, art = ?
      WHERE code = ?`).run(m.name, m.category, m.price_cents, m.size, m.description, m.allergens, m.available, m.options, m.art, req.params.code);
    if (!r.changes) return res.status(404).json({ error: 'Item tidak dijumpai.' });
    res.json({ ok: true });
  }));

  admin.delete('/menu/:code', wrap((req, res) => {
    const r = db.prepare('DELETE FROM menu WHERE code = ?').run(req.params.code);
    if (!r.changes) return res.status(404).json({ error: 'Item tidak dijumpai.' });
    const f = photoFile(req.params.code);
    fs.rmSync(f, { force: true });
    fs.rmSync(`${f}.json`, { force: true });
    res.json({ ok: true });
  }));

  admin.post('/menu/:code/photo', express.raw({ type: ['image/png', 'image/jpeg', 'image/webp'], limit: '4mb' }), wrap((req, res) => {
    if (!db.prepare('SELECT 1 FROM menu WHERE code = ?').get(req.params.code)) return res.status(404).json({ error: 'Item tidak dijumpai.' });
    if (!req.body || !req.body.length) return res.status(400).json({ error: 'Pilih gambar PNG, JPG atau WebP.' });
    fs.mkdirSync(photoDir, { recursive: true });
    const f = photoFile(req.params.code);
    fs.writeFileSync(f, req.body);
    fs.writeFileSync(`${f}.json`, JSON.stringify({ type: req.headers['content-type'] }));
    res.json({ ok: true });
  }));

  admin.delete('/menu/:code/photo', wrap((req, res) => {
    const f = photoFile(req.params.code);
    fs.rmSync(f, { force: true });
    fs.rmSync(`${f}.json`, { force: true });
    res.json({ ok: true });
  }));

  admin.post('/halls/:code/status', express.json(), wrap((req, res) => {
    const status = req.body && req.body.status === 'Tutup' ? 'Tutup' : 'Aktif';
    const r = db.prepare('UPDATE halls SET status = ? WHERE code = ?').run(status, req.params.code);
    if (!r.changes) return res.status(404).json({ error: 'Dewan tidak dijumpai.' });
    res.json({ ok: true });
  }));

  // Kunci bahagian sensitif admin (pelan dewan, tutup kerusi, tambah/sunting staff & PIN): perlu kata laluan/PIN
  // admin + kod OTP authenticator (atau kod pemulihan). Satu kali buka kunci untuk semua bahagian, sah 10 minit
  // (dipanjangkan setiap kali digunakan). Staff yang tahu PIN sahaja tidak boleh buat perubahan ini.
  const LOCK_MS = 10 * 60 * 1000;
  const layoutOpen = (req) => {
    const until = Number(req.session && req.session.secUntil) || 0;
    if (until <= now().getTime()) return false;
    req.session.secUntil = now().getTime() + LOCK_MS;
    return true;
  };
  const layoutLocked = (res) => res.status(403).json({ error: 'Sahkan PIN dan kod OTP admin dahulu.', code: 'locked' });
  const needUnlock = (req, res, next) => (layoutOpen(req) ? next() : layoutLocked(res));
  const lockState = (req, res) => {
    const until = Number(req.session.secUntil) || 0;
    res.json({ open: until > now().getTime(), until, totp: sec.hasTotp() });
  };
  const doUnlock = (req, res) => {
    if (tooMany(req, res)) return;
    const b = req.body || {};
    if (!sec.hasTotp()) return res.status(400).json({ error: 'Sediakan aplikasi authenticator dahulu (tab Keselamatan).', code: 'no_totp' });
    if (!sec.checkSecret(String(b.pin || ''))) { failed(req); return res.status(403).json({ error: 'Kata laluan / PIN admin salah.', code: 'pin' }); }
    if (!sec.checkSecond(b.code, now().getTime())) { failed(req); return res.status(403).json({ error: 'Kod OTP atau kod pemulihan salah.', code: 'otp' }); }
    secLimit.ok(ipOf(req));
    req.session.secUntil = now().getTime() + LOCK_MS;
    res.json({ ok: true, until: req.session.secUntil });
  };
  const doLock = (req, res) => { req.session.secUntil = 0; res.json({ ok: true }); };
  for (const base of ['', '/halls']) { // /halls/* = nama lama
    admin.get(base + '/lock', wrap(lockState));
    admin.post(base + '/unlock', express.json(), wrap(doUnlock));
    admin.post(base + '/lock', wrap(doLock));
  }

  // ---------- kerusi rosak / ditutup sementara ----------
  // Admin tutup kerusi (cth. rosak) untuk tempoh tertentu atau sehingga dibuka semula. Penonton nampak kerusi
  // itu kelabu dan tidak boleh pesan; pelan penonton yang sedang terbuka dikemas kini serta-merta.
  const pushHallSeats = (hall) => {
    for (const room of io.sockets.adapter.rooms.keys()) {
      if (!room.startsWith('seats:')) continue;
      const sh = db.prepare('SELECT hall_code FROM showings WHERE id = ?').get(Number(room.slice(6)));
      if (sh && sh.hall_code === hall) pushSeats(room.slice(6));
    }
  };
  const offList = () => db.prepare(`SELECT o.*, h.name AS hall_name FROM seat_off o JOIN halls h ON h.code = o.hall_code
      WHERE o.until IS NULL OR o.until > ? ORDER BY h.code, o.seat`).all(now().getTime());
  admin.get('/halls/:code/rows', wrap((req, res) => res.json({ rows: O.clientRows(db, String(req.params.code).toUpperCase()) })));
  admin.get('/seat-off', wrap((req, res) => {
    db.prepare('DELETE FROM seat_off WHERE until IS NOT NULL AND until <= ?').run(now().getTime() - 7 * 86400000);
    res.json({ list: offList(), now: now().getTime() });
  }));
  admin.post('/seat-off', needUnlock, express.json(), wrap((req, res) => {
    const b = req.body || {};
    const hall = String(b.hall || '').toUpperCase();
    const rows = O.hallRows(db, hall);
    if (!rows.length) return res.status(404).json({ error: 'Dewan tidak dijumpai.' });
    const seats = [...new Set((Array.isArray(b.seats) ? b.seats : String(b.seats || '').split(/[,\s]+/)).map((x) => String(x).trim().toUpperCase()).filter(Boolean))].slice(0, 200);
    if (!seats.length) throw new L.RuleError('Pilih sekurang-kurangnya satu kerusi.', 'seat_off_none');
    for (const x of seats) {
      try { L.validateSeat(rows, x); } catch { throw new L.RuleError(`Kerusi ${x} tiada dalam dewan ini.`, 'seat_off_bad'); }
    }
    let until = null;
    if (b.until !== null && b.until !== undefined && b.until !== '') {
      until = Number(b.until);
      if (!Number.isFinite(until) || until <= now().getTime()) throw new L.RuleError('Tarikh tamat mesti pada masa hadapan.', 'seat_off_until');
    }
    const reason = String(b.reason || '').trim().slice(0, 80);
    const by = (user(req) || {}).name || 'Admin';
    const up = db.prepare(`INSERT INTO seat_off (hall_code, seat, reason, until, created_at, created_by) VALUES (?, ?, ?, ?, ?, ?)
      ON CONFLICT(hall_code, seat) DO UPDATE SET reason = excluded.reason, until = excluded.until, created_at = excluded.created_at, created_by = excluded.created_by`);
    db.transaction(() => seats.forEach((x) => up.run(hall, x, reason, until, now().getTime(), by)))();
    pushHallSeats(hall);
    res.json({ ok: true, list: offList() });
  }));
  // Buka semula sebelum tempoh tamat.
  admin.delete('/seat-off/:hall/:seat', needUnlock, wrap((req, res) => {
    const hall = String(req.params.hall).toUpperCase();
    db.prepare('DELETE FROM seat_off WHERE hall_code = ? AND seat = ?').run(hall, String(req.params.seat).toUpperCase());
    pushHallSeats(hall);
    res.json({ ok: true, list: offList() });
  }));

  // ---------- editor pelan dewan ----------
  const DOORS = ['Kiri', 'Kanan', 'Kiri & Kanan'];
  /** Semak & bersihkan susun atur dari editor. Pulang { hall, rows } atau buang RuleError. */
  function layoutInput(b) {
    const name = String(b.name || '').trim().slice(0, 40);
    if (!name) throw new L.RuleError('Nama dewan wajib diisi.', 'hall');
    const door = DOORS.includes(b.door) ? b.door : 'Kiri';
    const list = Array.isArray(b.rows) ? b.rows : [];
    if (!list.length) throw new L.RuleError('Tambah sekurang-kurangnya satu baris kerusi.', 'hall');
    if (list.length > 40) throw new L.RuleError('Maksimum 40 baris.', 'hall');
    const seen = new Set();
    const rows = list.map((r, i) => {
      const row = String(r.row || '').trim().toUpperCase();
      const from = Number(r.from), to = Number(r.to);
      if (!/^[A-Z]{1,2}$/.test(row)) throw new L.RuleError(`Baris ${i + 1}: nama baris mesti huruf, cth. A atau AA.`, 'hall');
      if (seen.has(row)) throw new L.RuleError(`Baris ${row} berganda.`, 'hall');
      seen.add(row);
      if (!Number.isInteger(from) || !Number.isInteger(to) || from < 1 || to < from || to > 60) {
        throw new L.RuleError(`Baris ${row}: kerusi Dari dan Hingga mesti nombor 1–60, dan Hingga >= Dari.`, 'hall');
      }
      const missing = [...L.parseMissing(Array.isArray(r.missing) ? r.missing.join(',') : r.missing)].filter((n) => n >= from && n <= to).sort((a, c) => a - c);
      if (missing.length >= to - from + 1) throw new L.RuleError(`Baris ${row}: semua kerusi dibuang. Padam baris itu sahaja.`, 'hall');
      const type = /beanie|bean bag|beanbag/i.test(String(r.type || '')) ? 'Beanie' : 'Biasa';
      return { row, from, to, missing: missing.join(','), type };
    });
    const max = Math.max(...rows.map((r) => r.to));
    const aisles = [...L.parseMissing(Array.isArray(b.aisles) ? b.aisles.join(',') : b.aisles)].filter((n) => n < max).sort((a, c) => a - c).slice(0, 6).join(',');
    return { hall: { name, door, type: String(b.type || '').trim().slice(0, 20), note: String(b.note || '').trim().slice(0, 200), aisles }, rows };
  }
  const seatSet = (rows) => {
    const out = new Set();
    for (const r of rows) {
      const miss = L.parseMissing(r.missing);
      for (let n = r.from; n <= r.to; n++) if (!miss.has(n)) out.add(`${r.row}${n}`);
    }
    return out;
  };
  const layoutOf = (code) => {
    const hall = db.prepare('SELECT * FROM halls WHERE code = ?').get(code);
    if (!hall) return null;
    const rows = O.hallRows(db, code).map((r) => ({ row: r.row, from: r.seat_from, to: r.seat_to, missing: r.missing, type: r.seat_type || 'Biasa' }));
    const history = db.prepare('SELECT id, saved_at, saved_by, data FROM hall_layout_history WHERE hall_code = ? ORDER BY saved_at DESC, id DESC').all(code)
      .map((h) => { const d = JSON.parse(h.data); return { id: h.id, saved_at: h.saved_at, saved_by: h.saved_by, rows: d.rows.length, seats: d.rows.reduce((a, r) => a + L.rowSeatCount(r), 0) }; });
    return { hall, rows, history };
  };
  /** Pesanan aktif dewan ini yang kerusinya tiada dalam susun atur baru. */
  const strandedOrders = (code, rows) => {
    const ok = seatSet(rows);
    return db.prepare(`SELECT id, seat, seats FROM orders WHERE hall_code = ? AND status IN (${L.ACTIVE_STATUSES.map(() => '?').join(',')})`).all(code, ...L.ACTIVE_STATUSES)
      .filter((o) => L.seatList(o.seat, o.seats).some((x) => !ok.has(String(x).toUpperCase())))
      .map((o) => ({ number: O.orderNumber ? O.orderNumber(o.id) : o.id, seat: o.seat }));
  };
  function writeLayout(code, { hall, rows }, by) {
    db.transaction(() => {
      O.saveLayoutHistory(db, code, by, Date.now());
      db.prepare(`INSERT INTO halls (code, name, door, type, status, note, aisles) VALUES (?, ?, ?, ?, 'Aktif', ?, ?)
        ON CONFLICT(code) DO UPDATE SET name = excluded.name, door = excluded.door, type = excluded.type, note = excluded.note, aisles = excluded.aisles`)
        .run(code, hall.name, hall.door, hall.type, hall.note, hall.aisles);
      db.prepare('DELETE FROM seat_rows WHERE hall_code = ?').run(code);
      const ins = db.prepare('INSERT INTO seat_rows (hall_code, row, seat_from, seat_to, missing, seat_type, sort) VALUES (?, ?, ?, ?, ?, ?, ?)');
      rows.forEach((r, i) => ins.run(code, r.row, r.from, r.to, r.missing, r.type, i));
    })();
  }


  admin.get('/halls/:code/layout', wrap((req, res) => {
    if (!layoutOpen(req)) return layoutLocked(res);
    const out = layoutOf(String(req.params.code).toUpperCase());
    if (!out) return res.status(404).json({ error: 'Dewan tidak dijumpai.' });
    res.json(out);
  }));

  // Simpan susun atur (dewan baru: create = true). Kerusi pesanan aktif yang hilang perlu pengesahan (force).
  admin.put('/halls/:code/layout', express.json({ limit: '200kb' }), wrap((req, res) => {
    if (!layoutOpen(req)) return layoutLocked(res);
    const code = String(req.params.code || '').trim().toUpperCase();
    if (!/^[A-Z0-9_-]{1,10}$/.test(code)) throw new L.RuleError('Kod dewan hanya huruf dan nombor (maks 10), cth. C7.', 'hall');
    const b = req.body || {};
    const exists = !!db.prepare('SELECT 1 FROM halls WHERE code = ?').get(code);
    if (b.create && exists) return res.status(409).json({ error: `Kod ${code} sudah digunakan.` });
    if (!b.create && !exists) return res.status(404).json({ error: 'Dewan tidak dijumpai.' });
    const lay = layoutInput(b);
    const lost = exists ? strandedOrders(code, lay.rows) : [];
    if (lost.length && !b.force) return res.status(409).json({ error: 'Ada pesanan aktif pada kerusi yang dibuang.', stranded: lost });
    writeLayout(code, lay, (user(req) || {}).name || 'Admin');
    res.json({ ok: true, ...layoutOf(code) });
  }));

  // Pulihkan versi lama (versi semasa disimpan ke sejarah dahulu).
  admin.post('/halls/:code/layout/restore/:id', express.json(), wrap((req, res) => {
    if (!layoutOpen(req)) return layoutLocked(res);
    const code = String(req.params.code).toUpperCase();
    const h = db.prepare('SELECT data FROM hall_layout_history WHERE id = ? AND hall_code = ?').get(Number(req.params.id), code);
    if (!h) return res.status(404).json({ error: 'Versi tidak dijumpai.' });
    const d = JSON.parse(h.data);
    const lay = layoutInput({ ...d.hall, rows: d.rows.map((r) => ({ row: r.row, from: r.seat_from, to: r.seat_to, missing: r.missing, type: r.seat_type })) });
    const lost = strandedOrders(code, lay.rows);
    if (lost.length && !(req.body && req.body.force)) return res.status(409).json({ error: 'Ada pesanan aktif pada kerusi yang dibuang.', stranded: lost });
    writeLayout(code, lay, (user(req) || {}).name || 'Admin');
    res.json({ ok: true, ...layoutOf(code) });
  }));

  admin.post('/staff/:id/active', express.json(), wrap((req, res) => {
    const on = req.body && req.body.active ? 1 : 0;
    db.prepare(`UPDATE staff SET active = ?, sver = sver + ${on ? 0 : 1} WHERE id = ?`).run(on, Number(req.params.id));
    if (!on) push.forgetStaff(Number(req.params.id));
    res.json({ ok: true });
  }));

  // Tambah / ubah staff dapur & runner, termasuk PIN sendiri (4 hingga 8 digit).
  const staffInput = (b, isNew) => {
    const name = String(b.name || '').replace(/\s+/g, ' ').trim();
    if (name.length < 2 || name.length > 30) throw new L.RuleError('Nama mesti 2 hingga 30 huruf.', 'staff');
    if (b.role !== 'kitchen' && b.role !== 'runner') throw new L.RuleError('Peranan mesti Dapur atau Runner.', 'staff');
    const pin = b.pin == null ? '' : String(b.pin).trim();
    if (pin && !/^\d{4,8}$/.test(pin)) throw new L.RuleError('PIN mesti 4 hingga 8 nombor.', 'staff');
    if (isNew && !pin) throw new L.RuleError('Tetapkan PIN untuk staff ini.', 'staff');
    if (pin && safeEqual(pin, config.staffPin)) throw new L.RuleError('PIN ini sama dengan PIN staff bersama. Pilih PIN lain.', 'staff');
    return { name, role: b.role, phone: String(b.phone || '').trim().slice(0, 30), shift: String(b.shift || '').trim().slice(0, 30), pin };
  };
  const staffRow = (id) => db.prepare("SELECT id, name, role, phone, shift, active, pin_hash <> '' AS has_pin FROM staff WHERE id = ?").get(id);
  admin.post('/staff', needUnlock, express.json(), wrap((req, res) => {
    const v = staffInput(req.body || {}, true);
    if (db.prepare('SELECT 1 FROM staff WHERE name = ? COLLATE NOCASE').get(v.name)) return res.status(409).json({ error: 'Nama ini sudah ada dalam senarai staff.' });
    if (pinTaken(v.pin)) return res.status(409).json({ error: 'PIN ini sudah digunakan oleh staff lain. Pilih PIN lain.', code: 'pin_taken' });
    const id = db.prepare('INSERT INTO staff (name, role, phone, shift, active, pin_hash, pin_key) VALUES (?, ?, ?, ?, 1, ?, ?)')
      .run(v.name, v.role, v.phone, v.shift, hashPass(v.pin), pinKey(v.pin)).lastInsertRowid;
    res.json(staffRow(id));
  }));
  // Padam staff. Tiada sejarah pesanan: dipadam terus. Ada sejarah (hantar / kutip / batal): disembunyikan dan
  // dinyahaktif, nama ditanda "(dipadam)" supaya laporan lama masih tunjuk siapa, dan nama asal boleh diguna semula.
  admin.delete('/staff/:id', needUnlock, wrap((req, res) => {
    const id = Number(req.params.id);
    const cur = db.prepare('SELECT id, name, role FROM staff WHERE id = ? AND deleted = 0').get(id);
    if (!cur) return res.status(404).json({ error: 'Staff tidak dijumpai.' });
    if (cur.role === 'admin') return res.status(400).json({ error: 'Akaun admin diurus di Tetapan > Keselamatan.' });
    const busy = db.prepare(`SELECT COUNT(*) n FROM orders WHERE runner_id = ? AND status IN (${L.ACTIVE_STATUSES.map(() => '?').join(',')})`).get(id, ...L.ACTIVE_STATUSES).n;
    if (busy) return res.status(409).json({ error: 'Staff ini sedang pegang pesanan aktif. Selesaikan atau pindahkan pesanan itu dahulu.', code: 'busy' });
    const used = db.prepare('SELECT 1 FROM orders WHERE runner_id = ? OR collected_by = ? OR cancelled_by = ? LIMIT 1').get(id, id, id);
    push.forgetStaff(id);
    if (!used) {
      db.prepare('DELETE FROM staff WHERE id = ?').run(id);
      return res.json({ ok: true, mode: 'deleted' });
    }
    let name = `${cur.name} (dipadam)`;
    if (db.prepare('SELECT 1 FROM staff WHERE name = ? COLLATE NOCASE').get(name)) name = `${cur.name} (dipadam ${id})`;
    db.prepare("UPDATE staff SET deleted = 1, active = 0, sver = sver + 1, pin_hash = '', pin_key = '', phone = '', shift = '', name = ? WHERE id = ?").run(name, id);
    res.json({ ok: true, mode: 'archived' });
  }));

  admin.put('/staff/:id', needUnlock, express.json(), wrap((req, res) => {
    const id = Number(req.params.id);
    const cur = db.prepare('SELECT id, role FROM staff WHERE id = ? AND deleted = 0').get(id);
    if (!cur) return res.status(404).json({ error: 'Staff tidak dijumpai.' });
    if (cur.role === 'admin') return res.status(400).json({ error: 'Akaun admin diurus di Tetapan > Keselamatan.' });
    const b = req.body || {};
    const v = staffInput(b, false);
    if (db.prepare('SELECT 1 FROM staff WHERE name = ? COLLATE NOCASE AND id <> ?').get(v.name, id)) return res.status(409).json({ error: 'Nama ini sudah ada dalam senarai staff.' });
    if (v.pin && pinTaken(v.pin, id)) return res.status(409).json({ error: 'PIN ini sudah digunakan oleh staff lain. Pilih PIN lain.', code: 'pin_taken' });
    db.prepare('UPDATE staff SET name = ?, role = ?, phone = ?, shift = ? WHERE id = ?').run(v.name, v.role, v.phone, v.shift, id);
    if (v.pin) db.prepare('UPDATE staff SET pin_hash = ?, pin_key = ?, sver = sver + 1 WHERE id = ?').run(hashPass(v.pin), pinKey(v.pin), id);
    else if (b.clearPin) db.prepare("UPDATE staff SET pin_hash = '', pin_key = '', sver = sver + 1 WHERE id = ?").run(id);
    res.json(staffRow(id));
  }));

  admin.put('/settings', express.json(), wrap((req, res) => {
    saveSettings(db, req.body);
    if (req.body && typeof req.body.cinema_name === 'string') setCinemaName(db, req.body.cinema_name);
    io.to('staff').emit('config:changed');
    res.json({ ...getSettings(db), cinema_name: getCinemaName(db) });
  }));

  // Tetapan poster (teks, item, mod gambar) yang admin ubah di /poster.
  const posterGet = () => {
    const r = db.prepare("SELECT value FROM settings WHERE key = 'poster'").get();
    try { return r ? JSON.parse(r.value) : {}; } catch { return {}; }
  };
  admin.get('/poster', wrap((req, res) => res.json(posterGet())));
  admin.put('/poster', express.json({ limit: '50kb' }), wrap((req, res) => {
    const b = req.body && typeof req.body === 'object' && !Array.isArray(req.body) ? req.body : {};
    const codes = (a) => (Array.isArray(a) ? a : []).map((c) => String(c || '')).filter((c) => c === '' || /^[A-Z0-9_-]{1,20}$/.test(c)).slice(0, 12);
    const text = {};
    for (const [k, v] of Object.entries(b.text && typeof b.text === 'object' ? b.text : {}).slice(0, 200)) {
      if (typeof k !== 'string' || k.length > 200 || !v || typeof v !== 'object') continue;
      const o = {};
      for (const l of ['ms', 'en']) if (typeof v[l] === 'string' && v[l].trim()) o[l] = v[l].replace(/\s+/g, ' ').slice(0, 120);
      if (Object.keys(o).length) text[k] = o;
    }
    const out = { mode: b.mode === 'photo' ? 'photo' : 'art', text, polaroid: codes(b.polaroid).slice(0, 2), story: codes(b.story).filter(Boolean).slice(0, 3), menu: codes(b.menu).filter(Boolean) };
    db.prepare("INSERT INTO settings (key, value) VALUES ('poster', ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value").run(JSON.stringify(out));
    res.json(out);
  }));

  admin.post('/duitnow', express.raw({ type: ['image/png', 'image/jpeg', 'image/webp'], limit: '3mb' }), wrap((req, res) => {
    const type = req.headers['content-type'];
    if (!req.body || !req.body.length) return res.status(400).json({ error: 'Pilih gambar PNG atau JPG.' });
    fs.writeFileSync(duitnowFile, req.body);
    fs.writeFileSync(`${duitnowFile}.json`, JSON.stringify({ type }));
    res.json({ ok: true });
  }));

  // Promosi: senarai, tambah gambar, padam, simpan susunan/papar/teks.
  const promoOut = (c) => ({ ...c, images: c.images.map((i) => ({ ...i, url: promoUrl(i) })), max: PROMO_MAX });
  admin.get('/promo', wrap((req, res) => res.json(promoOut(readPromo()))));
  admin.post('/promo/image', express.raw({ type: Object.keys(promoTypes), limit: '4mb' }), wrap((req, res) => {
    const type = req.headers['content-type'];
    if (!promoTypes[type] || !req.body || !req.body.length) return res.status(400).json({ error: 'Pilih gambar PNG, JPG atau WebP.' });
    const c = readPromo();
    if (c.images.length >= PROMO_MAX) return res.status(400).json({ error: `Maksimum ${PROMO_MAX} gambar promosi. Padam satu dahulu.` });
    const id = crypto.randomBytes(6).toString('hex');
    fs.mkdirSync(promoDir, { recursive: true });
    fs.writeFileSync(path.join(promoDir, id), req.body);
    c.images.push({ id, type, on: true, v: Date.now() });
    writePromo(c);
    res.json(promoOut(c));
  }));
  // Ganti kandungan gambar sedia ada (cth. selaras ke 16:9), kekal di tempat yang sama dalam susunan.
  admin.put('/promo/image/:id', express.raw({ type: Object.keys(promoTypes), limit: '4mb' }), wrap((req, res) => {
    const id = promoId(req.params.id);
    const type = req.headers['content-type'];
    if (!promoTypes[type] || !req.body || !req.body.length) return res.status(400).json({ error: 'Pilih gambar PNG, JPG atau WebP.' });
    const c = readPromo();
    const img = id && c.images.find((i) => i.id === id);
    if (!img) return res.status(404).json({ error: 'Gambar tidak dijumpai.' });
    fs.writeFileSync(path.join(promoDir, id), req.body);
    img.type = type;
    img.v = Date.now();
    writePromo(c);
    res.json(promoOut(c));
  }));
  admin.delete('/promo/image/:id', wrap((req, res) => {
    const id = promoId(req.params.id);
    const c = readPromo();
    if (!id || !c.images.some((i) => i.id === id)) return res.status(404).json({ error: 'Gambar tidak dijumpai.' });
    c.images = c.images.filter((i) => i.id !== id);
    fs.rmSync(path.join(promoDir, id), { force: true });
    writePromo(c);
    res.json(promoOut(c));
  }));
  admin.post('/promo', express.json(), wrap((req, res) => {
    const b = req.body || {};
    const c = readPromo();
    if (Array.isArray(b.order)) {
      const byId = new Map(c.images.map((i) => [i.id, i]));
      const seen = new Set();
      const next = [];
      for (const id of b.order) { const i = byId.get(id); if (i && !seen.has(id)) { seen.add(id); next.push(i); } }
      for (const i of c.images) if (!seen.has(i.id)) next.push(i);
      c.images = next;
    }
    if (b.on && typeof b.on === 'object') for (const i of c.images) if (b.on[i.id] !== undefined) i.on = !!b.on[i.id];
    if (b.hot !== undefined) c.hot = !!b.hot;
    if (b.info !== undefined) c.info = !!b.info;
    if (b.text && typeof b.text === 'object') {
      const t = {};
      for (const lang of ['ms', 'en']) {
        const src = b.text[lang] || {};
        const o = { title: promoText(src.title), sub: promoText(src.sub) };
        if (o.title || o.sub) t[lang] = o;
      }
      c.text = t;
    }
    writePromo(c);
    res.json(promoOut(c));
  }));

  // Muat turun salinan pangkalan data semasa (untuk simpan di tempat lain).
  admin.get('/backup.db', wrap(async (req, res) => {
    const tmp = path.join(dataDir, `muat-turun-${Date.now()}.db`);
    await db.backup(tmp);
    const stamp = new Date().toISOString().slice(0, 10);
    res.download(tmp, `scan-pesan-${stamp}.db`, () => fs.rm(tmp, { force: true }, () => {}));
  }));

  // Padam semua data ujian (pesanan, rating, sekatan). Perlu PIN admin + taip PADAM. Backup dibuat dahulu.
  admin.post('/clear-test-data', wrap(async (req, res) => {
    const b = req.body || {};
    if (tooMany(req, res)) return;
    if (!sec.checkSecret(String(b.pin || ''))) { failed(req); return res.status(403).json({ error: 'Kata laluan / PIN admin salah.', code: 'pin' }); }
    if (String(b.confirm || '').trim().toUpperCase() !== 'PADAM') return res.status(400).json({ error: 'Taip PADAM untuk sahkan.', code: 'confirm' });
    // Lapisan kedua: kod OTP dari telefon pemilik (atau kod pemulihan). Tanpa authenticator, padam disekat.
    if (!sec.hasTotp()) return res.status(400).json({ error: 'Sediakan aplikasi authenticator dahulu (tab Keselamatan) sebelum padam data.', code: 'no_totp' });
    if (!sec.checkSecond(b.code, now().getTime())) { failed(req); return res.status(403).json({ error: 'Kod OTP atau kod pemulihan salah.', code: 'otp' }); }
    const dir = config.backupDir || path.join(dataDir, 'backup');
    fs.mkdirSync(dir, { recursive: true });
    const d = new Date();
    const p2 = (n) => String(n).padStart(2, '0');
    const stamp = `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}_${p2(d.getHours())}${p2(d.getMinutes())}${p2(d.getSeconds())}`;
    const file = path.join(dir, `sebelum-padam-${stamp}.db`);
    await db.backup(file);
    const r = O.clearTestData(db);
    staffChanged();
    res.json({ ok: true, ...r, backup: path.basename(file) });
  }));

  admin.post('/scan-key/rotate', (req, res) => { rotateScanKey(db); res.json({ ok: true }); });
  admin.get('/qr.svg', wrap(async (req, res) => {
    const base = config.publicUrl || `${req.protocol}://${req.get('host')}/`;
    // QR membawa kod rahsia; alamat biasa (tanpa kod) tidak boleh membuat pesanan.
    const u = new URL(base);
    u.searchParams.set('k', getScanKey(db));
    const url = u.toString();
    const svg = brandedQrSvg(url);
    res.setHeader('Content-Type', 'image/svg+xml');
    res.setHeader('X-Order-Url', base);
    res.send(svg);
  }));

  // Kesihatan: awam = ringkas sahaja. Butiran (masalah semasa) hanya untuk pantau.sh di server yang sama:
  // mesti dari loopback, bukan melalui Caddy (tiada X-Forwarded-For), dan bawa kunci data/health.key.
  const hKey = Health.healthKey(dataDir);
  api.get('/health', (req, res) => res.set('Cache-Control', 'no-store').json({ ok: true }));
  const healthOnly = (req, res, next) => {
    const a = req.socket.remoteAddress || '';
    const local = a === '127.0.0.1' || a === '::1' || a === '::ffff:127.0.0.1';
    const k = String(req.get('x-health-key') || '');
    const okKey = k.length === hKey.length && crypto.timingSafeEqual(Buffer.from(k), Buffer.from(hKey));
    if (!local || req.get('x-forwarded-for') || !okKey) return res.status(404).json({ error: 'Tidak dijumpai.' });
    res.set('Cache-Control', 'no-store');
    next();
  };
  api.get('/health/detail', healthOnly, wrap(async (req, res) => {
    res.json({ ...Health.report(db, io, mon, now()), closing: Closing.latestClosing(db, now()) });
  }));
  // Laporan penutupan harian (teks + PDF) untuk Telegram; ?date=YYYY-MM-DD (hari operasi).
  const closingDate = (q) => (/^\d{4}-\d{2}-\d{2}$/.test(q || '') ? q : (Closing.latestClosing(db, now()) || {}).date || L.localDateString(now()));
  api.get('/health/closing', healthOnly, wrap(async (req, res) => {
    const r = Closing.closingReport(db, closingDate(req.query.date));
    res.json({ date: r.date, text: Closing.closingText(r) });
  }));
  api.get('/health/closing.pdf', healthOnly, wrap(async (req, res) => {
    const r = Closing.closingReport(db, closingDate(req.query.date));
    res.type('application/pdf').send(await Closing.closingPdf(r));
  }));

  api.use('/admin', admin);
  app.use('/api', api);
  app.use('/api', (req, res) => res.status(404).json({ error: 'Tidak dijumpai.' }));
  // Ralat dari middleware (JSON rosak, fail terlalu besar): pulang JSON ringkas, tiada stack trace.
  // eslint-disable-next-line no-unused-vars
  app.use('/api', (err, req, res, next) => {
    const st = Number(err.status || err.statusCode) || 500;
    if (st >= 500) { console.error(err); mon.error(err && err.message); }
    res.status(st).json({ error: st === 413 ? 'Fail terlalu besar.' : st < 500 ? 'Permintaan tidak sah.' : 'Ralat sistem. Sila cuba lagi.' });
  });

  // Elak fail CSS/JS lama dalam cache telefon (Safari/Cloudflare) selepas kemas kini: setiap pautan
  // /css/* dan /js/* dalam HTML diberi ?v=<cap jari kandungan>. HTML sendiri tidak di-cache.
  const assetVer = new Map();
  const verOf = (rel) => {
    const file = path.join(PUBLIC_DIR, rel);
    let st;
    try { st = fs.statSync(file); } catch { return ''; }
    const hit = assetVer.get(rel);
    if (hit && hit.m === st.mtimeMs) return hit.v;
    const v = crypto.createHash('sha1').update(fs.readFileSync(file)).digest('hex').slice(0, 10);
    assetVer.set(rel, { m: st.mtimeMs, v });
    return v;
  };
  const sendPage = (res, file) => {
    let html;
    try { html = fs.readFileSync(path.join(PUBLIC_DIR, file), 'utf8'); } catch { return res.status(404).end(); }
    html = html.replace(/(href|src)="\/((?:css|js)\/[^"?#]+)"/g, (m, attr, rel) => {
      const v = verOf(rel);
      return v ? `${attr}="/${rel}?v=${v}"` : m;
    });
    res.setHeader('Cache-Control', 'no-cache');
    res.type('html').send(html);
  };
  // Halaman staff: hantar ke log masuk jika belum.
  const page = (file, roles) => (req, res) => {
    const u = user(req);
    if (roles && (!u || (u.role !== 'admin' && !roles.includes(u.role)))) {
      return res.redirect(`/login.html?next=${encodeURIComponent(req.path)}`);
    }
    sendPage(res, file);
  };
  // Dapur dan runner disatukan: satu skrin staff. /runner kekal untuk pautan lama.
  app.get('/dapur', page('dapur.html', ['kitchen', 'runner']));
  app.get('/runner', (req, res) => res.redirect('/dapur'));
  app.get('/admin', page('admin.html', ['admin']));
  app.get('/poster', page('poster.html', ['admin']));
  app.get('/pesanan', page('order.html'));
  // Halaman HTML lain (/, /login.html, /index ...) juga melalui sendPage.
  app.get(/^\/(?:([\w-]+)(?:\.html)?)?$/, (req, res, next) => {
    const name = req.params[0] || 'index';
    if (!fs.existsSync(path.join(PUBLIC_DIR, `${name}.html`))) return next();
    sendPage(res, `${name}.html`);
  });
  app.use(express.static(PUBLIC_DIR, { extensions: ['html'], maxAge: '5m' }));

  // ---------- masa nyata ----------
  io.engine.use(session);
  // Versi pelayan: berubah setiap kali pelayan dimulakan semula (selepas kemas kini). Skrin staff
  // yang masih memakai kod lama akan muat semula sendiri supaya ciri baharu terus berfungsi.
  const BUILD = String(Date.now());
  // Penonton yang sedang memilih (live untuk skrin staff): socket.id -> { hall, seats, step, ... }.
  const picking = new Map();
  let pickSeq = 0;
  let pickTimer = null;
  const pickList = () => {
    const cut = Date.now() - 120000; // tiada isyarat 2 minit = sudah pergi
    for (const [k, v] of picking) if (v.at < cut) picking.delete(k);
    return [...picking.values()];
  };
  const pushPicking = () => {
    if (pickTimer) return;
    pickTimer = setTimeout(() => { pickTimer = null; io.to('staff').emit('picking', pickList()); }, 300);
  };
  const pickMenu = db.prepare('SELECT name, size, price_cents FROM menu WHERE code = ?');
  const pickShowing = db.prepare('SELECT s.id, s.film, s.start, h.name AS hall_name FROM showings s JOIN halls h ON h.code = s.hall_code WHERE s.id = ?');
  io.on('connection', (socket) => {
    const u = socket.request.session && socket.request.session.user;
    if (u) { socket.join('staff'); socket.emit('build', BUILD); socket.emit('picking', pickList()); }
    socket.on('seats:watch', (sid) => {
      sid = Number(sid) || 0;
      for (const r of socket.rooms) if (String(r).startsWith('seats:')) socket.leave(r);
      if (!sid || !pickShowing.get(sid)) return;
      socket.join(`seats:${sid}`);
      socket.emit('seats', { showing: sid, ...O.seatStatus(db, sid, now()) });
    });
    socket.on('picking', (m) => {
      // Tambah item / pesan lagi: tayangan, kerusi dan nombor diambil dari pesanan asal (token dibuktikan).
      let ref = null;
      if (m && m.order && Number(m.order.id)) {
        const row = O.getOrderRow(db, Number(m.order.id));
        if (row && safeEqual(row.token, String(m.order.t || ''))) ref = row;
      }
      const sid = ref ? ref.showing_id : m && Number(m.showing);
      const s = sid ? pickShowing.get(sid) : null;
      if (!s) { if (picking.delete(socket.id)) pushPicking(); return; }
      if (!picking.has(socket.id) && picking.size >= 1500) return;
      const max = Math.max(1, getSettings(db).group_max_seats || 1);
      const seats = ref ? L.seatList(ref.seat, ref.seats)
        : (Array.isArray(m.seats) ? m.seats : []).map((x) => String(x).toUpperCase()).filter((x) => /^[A-Z]{1,2}\d{1,3}$/.test(x)).slice(0, max);
      const step = ['seat', 'menu', 'addon', 'confirm'].includes(m.step) ? m.step : 'seat';
      const kind = ref ? (m.kind === 'add' ? 'add' : 'again') : 'new';
      // Isi troli: nama dan harga dari menu pelayan (bukan dari telefon), pilihan dihadkan.
      const cart = (Array.isArray(m.cart) ? m.cart : []).slice(0, 20).map((l) => {
        const it = l && pickMenu.get(String(l.code || ''));
        if (!it) return null;
        const qty = Math.max(1, Math.min(20, Math.floor(Number(l.qty) || 1)));
        const options = Object.values(l.options && typeof l.options === 'object' ? l.options : {}).slice(0, 6).map((x) => String(x).slice(0, 30)).filter(Boolean).join(', ');
        return { name: `${it.name}${it.size ? ` ${it.size}` : ''}`, qty, options, cents: it.price_cents * qty };
      }).filter(Boolean);
      if (cart.length) { m.items = cart.reduce((a, l) => a + l.qty, 0); m.total_cents = cart.reduce((a, l) => a + l.cents, 0); }
      const prev = picking.get(socket.id);
      picking.set(socket.id, {
        cart: cart.map(({ name, qty, options }) => ({ name, qty, options })),
        id: prev ? prev.id : ++pickSeq, hall: s.hall_name, film: s.film || '', seats, step, kind,
        order_id: ref ? ref.id : null, number: ref ? O.orderNumber(ref.id) : '', name: ref ? String(ref.customer_name || '').slice(0, 40) : '',
        items: Math.max(0, Math.min(99, Number(m.items) || 0)), total_cents: Math.max(0, Math.min(1e6, Number(m.total_cents) || 0)),
        since: prev ? prev.since : Date.now(), at: Date.now(),
      });
      pushPicking();
    });
    // Penonton tak jadi tambah item / pesan lagi: crew tak perlu tunggu.
    socket.on('picking:cancel', (m, ack) => {
      const row = m && m.order && Number(m.order.id) ? O.getOrderRow(db, Number(m.order.id)) : null;
      if (row && safeEqual(row.token, String(m.order.t || ''))) {
        io.to('staff').emit('picking:cancel', {
          order_id: row.id, number: O.orderNumber(row.id), name: String(row.customer_name || '').slice(0, 40), hall: row.hall_name,
          seats: L.seatList(row.seat, row.seats), kind: m.kind === 'add' ? 'add' : 'again', items: Math.max(0, Math.min(99, Number(m.items) || 0)),
        });
      }
      if (picking.delete(socket.id)) pushPicking();
      if (typeof ack === 'function') ack(true);
    });
    socket.on('disconnect', () => { if (picking.delete(socket.id)) pushPicking(); });
    socket.on('watch', (msg) => {
      const row = msg && O.getOrderRow(db, msg.id);
      if (row && safeEqual(row.token, msg.t || '')) {
        socket.join(`order:${row.id}:${row.token}`);
        socket.emit('order', O.publicView(db, row, now()));
      }
    });
  });

  // Kemas kini anggaran masa penonton setiap minit.
  const ticker = setInterval(() => {
    const active = db.prepare(`SELECT id FROM orders WHERE status IN ('new','preparing','ready','on_the_way')`).all();
    for (const { id } of active) pushToCustomer(id);
    if (active.length) io.to('staff').emit('orders:tick');
    // Sekatan kerusi tamat tempoh dan tayangan lain: segarkan semua pelan kerusi yang sedang dibuka.
    for (const room of io.sockets.adapter.rooms.keys()) if (room.startsWith('seats:')) pushSeats(room.slice(6));
    if (picking.size) pushPicking();
    // Popup peringatan sekali bagi pesanan yang belum disentuh (ikut tetapan amaran belum dimula, lalai 5 minit).
    const mins = getSettings(db).unstarted_alert_minutes || 5;
    const stale = db.prepare("SELECT id FROM orders WHERE status = 'new' AND created_at < ? AND created_at > ?").all(now().getTime() - mins * 60000, now().getTime() - 3 * 3600000);
    const ids = new Set(stale.map((o) => o.id));
    for (const id of pushReminded) if (!ids.has(id)) pushReminded.delete(id);
    for (const id of ids) if (!pushReminded.has(id)) { pushReminded.add(id); pushOrder(id, 'remind'); }
  }, 60000);
  ticker.unref();
  server.on('close', () => { clearInterval(ticker); clearTimeout(staffTimer); clearTimeout(pickTimer); for (const t of seatTimers.values()) clearTimeout(t); });

  return { app, server, io };
}

module.exports = { createApp };
