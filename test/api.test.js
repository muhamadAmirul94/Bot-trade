process.env.TZ = 'Asia/Kuala_Lumpur';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { openDb, saveSettings, getScanKey } = require('../server/db');
const { createApp } = require('../server/app');

const NOW = new Date(2026, 11, 14, 20, 50); // 14 Dis 2026, 8:50 PM
const C01 = { Perisa: 'Caramel', 'Air 1': 'Coca-Cola', 'Air 2': 'Sprite' };

async function setup(extra = {}) {
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'sp-'));
  const db = openDb(':memory:');
  // Ujian umum tanpa pas imbas QR; ada ujian khusus untuk pas di bawah.
  saveSettings(db, { scan_pass_minutes: 0, device_active_limit: 0 });
  const { server } = createApp({ db, dataDir, adminPin: '9999', staffPin: '1111', sessionSecret: 'test', now: () => NOW, ...extra });
  await new Promise((r) => server.listen(0, r));
  const base = `http://127.0.0.1:${server.address().port}`;

  // Klien ringkas yang simpan kuki sesi.
  const client = () => {
    let cookie = '';
    return async (method, url, body, raw) => {
      const headers = {};
      if (cookie) headers.cookie = cookie;
      let payload;
      if (raw) { payload = body; headers['content-type'] = raw === true ? 'application/octet-stream' : raw; }
      else if (body !== undefined) { payload = JSON.stringify(body); headers['content-type'] = 'application/json'; }
      const res = await fetch(base + url, { method, headers, body: payload, redirect: 'manual' });
      const set = res.headers.getSetCookie();
      if (set.length) cookie = set.map((c) => c.split(';')[0]).join('; ');
      const text = await res.text();
      let json = null;
      try { json = JSON.parse(text); } catch { /* bukan JSON */ }
      return { status: res.status, body: json, text, headers: res.headers };
    };
  };
  return { db, server, base, client, close: () => new Promise((r) => server.close(r)) };
}

async function login(c, who, pin) {
  return c('POST', '/api/auth/login', { staffId: who, pin });
}

// Hidupkan authenticator dan buka kunci bahagian sensitif admin (PIN + kod pemulihan).
async function adminUnlock(admin) {
  const { totpAt } = require('../server/security');
  const s1 = (await admin('POST', '/api/admin/security/totp/start', { current: '9999' })).body;
  const rec = (await admin('POST', '/api/admin/security/totp/confirm', { code: totpAt(s1.secret.replace(/\s/g, ''), Math.floor(NOW.getTime() / 30000)) })).body.recovery;
  const r = await admin('POST', '/api/admin/unlock', { pin: '9999', code: rec[0] });
  assert.equal(r.status, 200);
  return rec;
}

test('aliran penuh: import, pesan, dapur, runner, bayar, laporan', async (t) => {
  const env = await setup();
  t.after(env.close);
  const admin = env.client();
  const kitchen = env.client();
  const runner = env.client();
  const guest = env.client();

  // Admin import template.
  assert.equal((await login(admin, 'admin', 'salah')).status, 401);
  assert.equal((await login(admin, 'admin', '9999')).status, 200);
  const xlsx = fs.readFileSync(path.join(__dirname, '..', 'Template_Setup_Wayang.xlsx'));
  const imp = await admin('POST', '/api/admin/import', xlsx, true);
  assert.equal(imp.status, 200, JSON.stringify(imp.body));
  assert.deepEqual(imp.body.errors, []);
  assert.equal(imp.body.counts.halls, 3);
  assert.equal(imp.body.counts.seat_rows, 7);
  assert.equal(imp.body.counts.showings, 3);
  assert.equal(imp.body.counts.menu, 4);
  assert.equal(imp.body.counts.staff, 3);

  const ov = await admin('GET', '/api/admin/overview');
  const d3 = ov.body.halls.find((h) => h.code === 'D3');
  assert.equal(d3.seats, 104);

  // Penonton nampak tayangan yang dibuka (template: 14/12/2026, D3 20:30–22:40).
  const shows = await guest('GET', '/api/public/showings');
  const s3 = shows.body.find((s) => s.hall_code === 'D3');
  assert.ok(s3, 'D3 sepatutnya menerima order');

  // Kerusi tidak wujud ditolak.
  let r = await guest('POST', '/api/public/orders', { showingId: s3.id, seat: 'F9', items: [{ code: 'C01', qty: 1, options: C01 }], payment: 'qr' });
  assert.equal(r.status, 400);
  assert.equal(r.body.code, 'seat_number');

  // Had tunai (jika admin set, cth RM80). Lalai 0 = tiada had.
  saveSettings(env.db, { cash_limit_rm: 80 });
  r = await guest('POST', '/api/public/orders', { showingId: s3.id, seat: 'F12', items: [{ code: 'C01', qty: 3, options: C01 }], payment: 'cash' });
  assert.equal(r.body.code, 'cash_limit');
  saveSettings(env.db, { cash_limit_rm: 0 });

  // Pesanan sah.
  r = await guest('POST', '/api/public/orders', { showingId: s3.id, seat: 'f 12', items: [{ code: 'C01', qty: 1 }], payment: 'cash' });
  assert.equal(r.body.code, 'option', 'combo tanpa pilihan ditolak');
  r = await guest('POST', '/api/public/orders', { showingId: s3.id, seat: 'f 12', items: [{ code: 'C01', qty: 1, options: C01 }, { code: 'M01', qty: 1 }], payment: 'cash', note: 'tanpa ais' });
  assert.equal(r.status, 201);
  const { id, token } = r.body;

  // Satu pesanan aktif setiap kerusi.
  r = await guest('POST', '/api/public/orders', { showingId: s3.id, seat: 'F12', items: [{ code: 'P01', qty: 1 }], payment: 'qr' });
  assert.equal(r.body.code, 'duplicate');

  // Tracking perlukan token betul.
  assert.equal((await guest('GET', `/api/public/orders/${id}?t=salah`)).status, 404);
  let track = await guest('GET', `/api/public/orders/${id}?t=${token}`);
  assert.equal(track.body.status, 'new');
  assert.equal(track.body.seat, 'F12');
  assert.equal(track.body.total_cents, 3290 + 650);
  assert.equal(track.body.items[0].options, 'Caramel, Coca-Cola, Sprite');

  // Staff tanpa log masuk ditolak.
  assert.equal((await guest('GET', '/api/staff/orders')).status, 401);

  const staff = (await kitchen('GET', '/api/auth/staff')).body;
  const siti = staff.find((s) => s.role === 'kitchen');
  const aiman = staff.find((s) => s.role === 'runner');
  assert.equal((await login(kitchen, siti.id, '1111')).status, 200);
  assert.equal((await login(runner, aiman.id, '1111')).status, 200);

  // Dapur dan runner disatukan: mana-mana staff boleh buat semua langkah.
  assert.equal((await kitchen('POST', `/api/staff/orders/${id}/advance`)).body.status, 'preparing');
  assert.equal((await runner('POST', `/api/staff/orders/${id}/advance`)).body.status, 'ready');
  assert.equal((await runner('POST', `/api/staff/orders/${id}/advance`)).body.status, 'on_the_way');
  // Pesanan yang dibawa oleh staff lain tidak boleh ditandakan sampai oleh orang lain.
  assert.equal((await kitchen('POST', `/api/staff/orders/${id}/deliver`, { method: 'cash' })).status, 400);

  track = await guest('GET', `/api/public/orders/${id}?t=${token}`);
  assert.equal(track.body.status, 'on_the_way');
  assert.equal(track.body.runner_name, 'Aiman');

  // Runner sahkan tunai diterima.
  assert.equal((await runner('POST', `/api/staff/orders/${id}/deliver`, { method: 'cash' })).status, 200);
  track = await guest('GET', `/api/public/orders/${id}?t=${token}`);
  assert.equal(track.body.status, 'delivered');
  assert.equal(track.body.paid, true);

  // Laporan harian.
  const rep = await admin('GET', '/api/admin/report?date=2026-12-14');
  assert.equal(rep.body.delivered, 1);
  assert.equal(rep.body.cash_cents, 3940);
  assert.deepEqual(rep.body.cash_by_runner, [{ name: 'Aiman (contoh)', cents: 3940 }]);
  // Data untuk laporan bercetak
  assert.equal(rep.body.cash_count, 1);
  assert.equal(rep.body.qr_count, 0);
  assert.equal(rep.body.items.reduce((a, i) => a + i.cents, 0), 3940);
  assert.ok(Array.isArray(rep.body.cancelled_list));
  // Trend jualan: 7 hari berakhir 14 Dis, jualan hari ini masuk bar terakhir.
  const tr = await admin('GET', '/api/admin/trend?days=7&end=2026-12-14');
  assert.equal(tr.body.days.length, 7);
  assert.equal(tr.body.days[0].date, '2026-12-08');
  assert.equal(tr.body.days[6].date, '2026-12-14');
  assert.equal(tr.body.days[6].sales_cents, 3940);
  assert.equal(tr.body.total_cents, 3940);
  assert.equal(tr.body.prev_total_cents, 0);
  assert.equal((await admin('GET', '/api/admin/trend?days=999')).body.days.length, 14);
});

test('tiada orang: batal dan sekat kerusi', async (t) => {
  const env = await setup();
  t.after(env.close);
  const admin = env.client();
  const runner = env.client();
  const guest = env.client();
  await login(admin, 'admin', '9999');
  await admin('POST', '/api/admin/import', fs.readFileSync(path.join(__dirname, '..', 'Template_Setup_Wayang.xlsx')), true);
  const s3 = (await guest('GET', '/api/public/showings')).body.find((s) => s.hall_code === 'D3');

  const { id } = (await guest('POST', '/api/public/orders', { showingId: s3.id, seat: 'A1', items: [{ code: 'P01', qty: 1 }], payment: 'qr' })).body;
  const aiman = (await runner('GET', '/api/auth/staff')).body.find((s) => s.role === 'runner');
  await login(runner, aiman.id, '1111');
  assert.equal((await runner('POST', `/api/staff/orders/${id}/cancel`, { blockSeat: true })).status, 200);

  const again = await guest('POST', '/api/public/orders', { showingId: s3.id, seat: 'A1', items: [{ code: 'P01', qty: 1 }], payment: 'qr' });
  assert.equal(again.body.code, 'blocked');

  // Sejarah pesanan: cari ikut kerusi, nombor dan tarikh; siapa batal direkod.
  const other = (await env.client()('POST', '/api/public/orders', { showingId: s3.id, seat: 'B2', items: [{ code: 'P01', qty: 2 }], payment: 'cash' })).body;
  let h = await admin('GET', '/api/admin/orders?from=2026-12-14&to=2026-12-14');
  assert.equal(h.status, 200);
  assert.equal(h.body.orders.length, 2);
  h = await admin('GET', '/api/admin/orders?from=2026-12-14&q=a1');
  assert.equal(h.body.orders.length, 1);
  const o = h.body.orders[0];
  assert.equal(o.id, id);
  assert.equal(o.status, 'cancelled');
  assert.equal(o.canceller_name, aiman.name);
  assert.ok(o.times.created && o.times.cancelled);
  assert.equal(o.items[0].qty, 1);
  h = await admin('GET', `/api/admin/orders?q=A${String(other.id).padStart(3, "0")}`);
  assert.deepEqual(h.body.orders.map((x) => x.seat), ['B2']);
  h = await admin('GET', '/api/admin/orders?from=2026-12-13&to=2026-12-13');
  assert.equal(h.body.orders.length, 0);
  h = await admin('GET', '/api/admin/orders?status=cancelled');
  assert.equal(h.body.orders.length, 1);
  assert.equal((await guest('GET', '/api/admin/orders')).status, 401);
  const csv = await admin('GET', '/api/admin/orders.csv?from=2026-12-14');
  assert.equal(csv.status, 200);
  assert.match(csv.headers.get('content-disposition'), /sejarah-pesanan-2026-12-14/);
  assert.match(csv.text, /Tarikh & masa/);
  assert.match(csv.text, /Batal oleh/);
  assert.equal(csv.text.trim().split('\n').length, 3);

  // Sejarah untuk staff (skrin /dapur): hari ini sahaja, tapis, ringkasan; tiada id telefon; perlu log masuk.
  let sh = await runner('GET', '/api/staff/history');
  assert.equal(sh.status, 200);
  assert.equal(sh.body.date, '2026-12-14');
  assert.equal(sh.body.orders.length, 2);
  assert.equal(sh.body.sum.cancelled, 1);
  assert.equal(sh.body.sum.orders, 1);
  assert.ok(!('device' in sh.body.orders[0]));
  sh = await runner('GET', '/api/staff/history?status=cancelled');
  assert.deepEqual(sh.body.orders.map((x) => x.id), [id]);
  sh = await runner('GET', '/api/staff/history?q=b2');
  assert.deepEqual(sh.body.orders.map((x) => x.seat), ['B2']);
  sh = await runner('GET', '/api/staff/history?day=yesterday');
  assert.equal(sh.body.date, '2026-12-13');
  assert.equal(sh.body.orders.length, 0);
  assert.equal((await guest('GET', '/api/staff/history')).status, 401);
});

test('dapur penuh menolak pesanan baru', async (t) => {
  const env = await setup();
  t.after(env.close);
  const admin = env.client();
  const guest = env.client();
  await login(admin, 'admin', '9999');
  await admin('POST', '/api/admin/import', fs.readFileSync(path.join(__dirname, '..', 'Template_Setup_Wayang.xlsx')), true);
  await admin('PUT', '/api/admin/settings', { max_active_orders: 2 });
  const s3 = (await guest('GET', '/api/public/showings')).body.find((s) => s.hall_code === 'D3');
  const order = (seat) => guest('POST', '/api/public/orders', { showingId: s3.id, seat, items: [{ code: 'M01', qty: 1 }], payment: 'qr' });
  assert.equal((await order('A1')).status, 201);
  assert.equal((await order('A2')).status, 201);
  assert.equal((await order('A3')).body.code, 'busy');
});

test('halaman staff perlukan log masuk', async (t) => {
  const env = await setup();
  t.after(env.close);
  const guest = env.client();
  const r = await guest('GET', '/dapur');
  assert.equal(r.status, 302);
  assert.match(r.headers.get('location'), /login/);
  assert.equal((await guest('GET', '/api/admin/overview')).status, 401);
});

test('backup harian dan muat turun backup', async (t) => {
  const { runBackup } = require('../server/backup');
  const env = await setup();
  t.after(env.close);
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'sp-bk-'));
  for (let d = 1; d <= 5; d++) await runBackup(env.db, dir, 3, new Date(2026, 11, d, 12));
  assert.deepEqual(fs.readdirSync(dir).sort(), ['app-2026-12-03.db', 'app-2026-12-04.db', 'app-2026-12-05.db']);

  const admin = env.client();
  await login(admin, 'admin', '9999');
  const r = await admin('GET', '/api/admin/backup.db');
  assert.equal(r.status, 200);
  assert.match(r.headers.get('content-disposition'), /scan-pesan-.*\.db/);
});

test('staff log masuk dengan nama sendiri tanpa didaftar', async (t) => {
  const env = await setup();
  t.after(env.close);
  const a = env.client();
  assert.equal((await a('POST', '/api/auth/login', { role: 'runner', name: 'Amir', pin: 'salah' })).status, 401);
  assert.equal((await a('POST', '/api/auth/login', { role: 'runner', name: ' ', pin: '1111' })).status, 400);
  let r = await a('POST', '/api/auth/login', { role: 'runner', name: '  Amir  ', pin: '1111' });
  assert.equal(r.status, 200);
  assert.equal(r.body.name, 'Amir');
  assert.equal(r.body.role, 'runner');
  assert.equal((await a('GET', '/api/staff/orders')).status, 200);

  // Nama sama (huruf besar/kecil berbeza) guna akaun yang sama, peranan bertukar.
  const b = env.client();
  r = await b('POST', '/api/auth/login', { role: 'kitchen', name: 'amir', pin: '1111' });
  assert.equal(r.body.name, 'Amir');
  assert.equal(env.db.prepare('SELECT COUNT(*) n FROM staff').get().n, 1);
  // Skrin staff satu sahaja: /runner dialihkan ke /dapur.
  const page = await fetch(`${env.base}/runner`, { redirect: 'manual' });
  assert.equal(page.status, 302);
  assert.equal(page.headers.get('location'), '/dapur');

  // Admin boleh sekat nama.
  env.db.prepare('UPDATE staff SET active = 0').run();
  assert.equal((await env.client()('POST', '/api/auth/login', { role: 'runner', name: 'Amir', pin: '1111' })).status, 403);
});

test('mod tanpa jadual: semua dewan aktif dibuka, sekatan kerusi tamat', async (t) => {
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'sp-'));
  const db = openDb(':memory:');
  saveSettings(db, { scan_pass_minutes: 0, device_active_limit: 0 });
  let clock = new Date(2026, 11, 14, 14, 0);
  const { server } = createApp({ db, dataDir, adminPin: '9999', staffPin: '1111', sessionSecret: 'test', now: () => clock });
  await new Promise((r) => server.listen(0, r));
  t.after(() => new Promise((r) => server.close(r)));
  const base = `http://127.0.0.1:${server.address().port}`;
  const { importWorkbook } = require('../server/importExcel');
  const r0 = await importWorkbook(db, fs.readFileSync(path.join(__dirname, '..', 'setup', 'Setup_Wayang.xlsx')));
  assert.deepEqual(r0.errors, []);

  const shows = await (await fetch(`${base}/api/public/showings`)).json();
  assert.deepEqual(shows.map((s) => s.hall_name), ['Cinema 1', 'Cinema 2', 'Cinema 3', 'Cinema 4', 'Cinema 5', 'Cinema 6', 'Beanie']);
  const c2 = shows.find((s) => s.hall_code === 'C2');

  const order = (seat) => fetch(`${base}/api/public/orders`, { method: 'POST', headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ showingId: c2.id, seat, items: [{ code: 'MN02', qty: 1 }], payment: 'qr' }) }).then((r) => r.json());
  const o = await order('G15');
  assert.ok(o.id);

  // Runner tanda tiada orang: kerusi disekat sementara sahaja.
  const { cancelOrder } = require('../server/orders');
  cancelOrder(db, o.id, { name: 'x', role: 'runner' }, '', true, clock);
  assert.equal((await order('G15')).code, 'blocked');
  clock = new Date(2026, 11, 14, 14, 1, 50);
  assert.equal((await order('G15')).code, 'blocked', 'masih disekat dalam 2 minit');
  clock = new Date(2026, 11, 14, 14, 2, 1);
  assert.ok((await order('G15')).id, 'selepas 2 minit boleh pesan semula');

  // Luar waktu operasi.
  clock = new Date(2026, 11, 15, 2, 0);
  assert.deepEqual(await (await fetch(`${base}/api/public/showings`)).json(), []);
});

test('mesej ralat dalam bahasa Inggeris bila X-Lang: en', async (t) => {
  const env = await setup();
  t.after(env.close);
  const admin = env.client();
  await login(admin, 'admin', '9999');
  await admin('POST', '/api/admin/import', fs.readFileSync(path.join(__dirname, '..', 'Template_Setup_Wayang.xlsx')), true);
  const s3 = (await (await fetch(`${env.base}/api/public/showings`)).json()).find((s) => s.hall_code === 'D3');
  const post = (body, lang) => fetch(`${env.base}/api/public/orders`, {
    method: 'POST', headers: { 'content-type': 'application/json', ...(lang ? { 'x-lang': lang } : {}) }, body: JSON.stringify(body),
  }).then((r) => r.json());
  const base = { showingId: s3.id, items: [{ code: 'M01', qty: 1 }], payment: 'qr' };
  assert.equal((await post({ ...base, seat: 'F9' }, 'en')).error, 'Seat F9 does not exist in this hall.');
  assert.equal((await post({ ...base, seat: 'F9' })).error, 'Kerusi F9 tiada dalam dewan ini.');
  assert.equal((await post({ ...base, seat: 'F12', items: [{ code: 'C01', qty: 1 }] }, 'en')).error, 'Please choose a flavour for Combo Couple.');
  assert.equal((await post({ ...base, seat: 'F12', payment: 'x' }, 'en')).error, 'Please choose a payment method.');
});

test('gambar menu: upload, papar dalam menu, buang', async (t) => {
  const env = await setup();
  t.after(env.close);
  env.db.prepare("INSERT INTO menu (code, name, category, price_cents) VALUES ('P1', 'Popcorn', 'Snek', 900)").run();
  const anon = env.client();
  const admin = env.client();
  await login(admin, 'admin', '9999');
  const jpg = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3]);

  assert.equal((await anon('GET', '/api/public/menu')).body.items[0].photo, null);
  assert.equal((await anon('POST', '/api/admin/menu/P1/photo', jpg, 'image/jpeg')).status, 401);
  assert.equal((await admin('POST', '/api/admin/menu/P1/photo', jpg, true)).status, 400); // bukan gambar
  assert.equal((await admin('POST', '/api/admin/menu/TIADA/photo', jpg, 'image/jpeg')).status, 404);
  assert.equal((await admin('POST', '/api/admin/menu/P1/photo', jpg, 'image/jpeg')).status, 200);

  const photo = (await anon('GET', '/api/public/menu')).body.items[0].photo;
  assert.match(photo, /^\/api\/public\/menu-photo\/P1\?v=\d+$/);
  const img = await fetch(env.base + photo);
  assert.equal(img.headers.get('content-type'), 'image/jpeg');
  assert.deepEqual(Buffer.from(await img.arrayBuffer()), jpg);

  assert.equal((await admin('DELETE', '/api/admin/menu/P1/photo')).status, 200);
  assert.equal((await anon('GET', '/api/public/menu')).body.items[0].photo, null);
  assert.equal((await fetch(env.base + photo)).status, 404);
});

test('admin tambah, sunting dan padam item menu', async (t) => {
  const env = await setup();
  t.after(env.close);
  const anon = env.client();
  const admin = env.client();
  await login(admin, 'admin', '9999');
  const item = { code: 'pz01', name: 'Pizza Slice', category: 'Snek', price: '12.5', description: 'Cheesy pizza', options: 'Sos: Cili / Tomato' };

  assert.equal((await anon('POST', '/api/admin/menu', item)).status, 401);
  const add = await admin('POST', '/api/admin/menu', item);
  assert.equal(add.status, 200);
  assert.equal(add.body.code, 'PZ01');
  assert.equal((await admin('POST', '/api/admin/menu', item)).status, 409);
  assert.equal((await admin('POST', '/api/admin/menu', { ...item, code: 'X2', price: 'abc' })).status, 400);
  assert.equal((await admin('POST', '/api/admin/menu', { ...item, code: 'X3', options: 'Sos tanpa titik dua' })).status, 400);

  let m = (await anon('GET', '/api/public/menu')).body.items.find((x) => x.code === 'PZ01');
  assert.equal(m.price_cents, 1250);
  assert.deepEqual(m.options, [{ name: 'Sos', choices: ['Cili', 'Tomato'] }]);
  assert.equal(m.art, '');

  const art = { m: ['pizza', 'fries'], d: ['cup'], bg: 'oren', junk: 1 };
  assert.equal((await admin('PUT', '/api/admin/menu/PZ01', { ...item, price: 13, art })).status, 200);
  m = (await anon('GET', '/api/public/menu')).body.items.find((x) => x.code === 'PZ01');
  assert.equal(m.price_cents, 1300);
  assert.deepEqual(JSON.parse(m.art), { m: ['pizza', 'fries'], d: ['cup'], bg: 'oren' });

  // Sorok: tidak dipaparkan kepada penonton.
  await admin('PUT', '/api/admin/menu/PZ01', { ...item, available: false });
  assert.ok(!(await anon('GET', '/api/public/menu')).body.items.some((x) => x.code === 'PZ01'));

  assert.equal((await admin('PUT', '/api/admin/menu/TIADA', item)).status, 404);
  assert.equal((await admin('DELETE', '/api/admin/menu/PZ01')).status, 200);
  assert.equal((await admin('DELETE', '/api/admin/menu/PZ01')).status, 404);
});

test('gambar asal menu dipasang sekali sahaja', async () => {
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'sp-'));
  const defaultPhotoDir = fs.mkdtempSync(path.join(os.tmpdir(), 'sp-def-'));
  fs.writeFileSync(path.join(defaultPhotoDir, 'CB01.jpg'), Buffer.from([0xff, 0xd8, 0xff, 9]));
  const db = openDb(':memory:');
  db.prepare("INSERT INTO menu (code, name, category, price_cents) VALUES ('CB01', 'Royale', 'Combo', 2200), ('X1', 'Lain', 'Snek', 500)").run();
  const start = async () => {
    const { server } = createApp({ db, dataDir, defaultPhotoDir, adminPin: '9999', staffPin: '1111', sessionSecret: 'test', now: () => NOW });
    await new Promise((r) => server.listen(0, r));
    const base = `http://127.0.0.1:${server.address().port}`;
    const items = (await (await fetch(`${base}/api/public/menu`)).json()).items;
    await new Promise((r) => server.close(r));
    return Object.fromEntries(items.map((m) => [m.code, m.photo]));
  };
  const first = await start();
  assert.match(first.CB01, /^\/api\/public\/menu-photo\/CB01/);
  assert.equal(first.X1, null);
  // Admin buang gambar: bila server mula semula, gambar asal tidak dipasang lagi.
  fs.rmSync(path.join(dataDir, 'menu-photo', 'CB01'));
  assert.equal((await start()).CB01, null);
});

test('staff config: jam undur tutup/buka pesanan', async (t) => {
  const env = await setup();
  t.after(env.close);
  const k = env.client();
  await k('POST', '/api/auth/login', { role: 'kitchen', name: 'Amir', pin: '1111' });
  const c = (await k('GET', '/api/staff/config')).body;
  assert.equal(typeof c.now, 'number');
  assert.ok(c.next && ['open', 'close'].includes(c.next.kind));
  assert.ok(c.next.at > c.now && c.next.from < c.next.at);
});

test('admin urus promosi: tambah, susun, sorok, teks, padam', async (t) => {
  const env = await setup();
  t.after(env.close);
  const anon = env.client();
  const admin = env.client();
  await login(admin, 'admin', '9999');
  assert.equal((await anon('GET', '/api/admin/promo')).status, 401);
  // Kali pertama: gambar asal dari setup/promo disalin masuk.
  const seeded = (await admin('GET', '/api/admin/promo')).body;
  const n0 = seeded.images.length;
  assert.ok(n0 >= 1);
  const png = Buffer.from([0x89, 0x50, 0x4e, 0x47, 1, 2, 3]);
  assert.equal((await admin('POST', '/api/admin/promo/image', Buffer.from('x'), 'text/plain')).status, 400);
  const add = await admin('POST', '/api/admin/promo/image', png, 'image/png');
  assert.equal(add.status, 200);
  assert.equal(add.body.images.length, n0 + 1);
  const added = add.body.images[n0];
  const img = await anon('GET', added.url);
  assert.equal(img.status, 200);
  assert.equal(img.headers.get('content-type'), 'image/png');
  // Susun: gambar baru ke depan, sorok yang asal, tukar teks dan matikan slaid paling laris.
  const ids = add.body.images.map((i) => i.id);
  const r = await admin('POST', '/api/admin/promo', {
    order: [added.id, 'bukan-id', ...ids.slice(0, n0)], on: { [ids[0]]: false }, hot: false,
    text: { ms: { title: '  Promo   hujung minggu ', sub: '' }, en: { title: '', sub: '' }, xx: { title: 'abaikan' } },
  });
  assert.equal(r.status, 200);
  assert.equal(r.body.images[0].id, added.id);
  assert.deepEqual(r.body.text, { ms: { title: 'Promo hujung minggu', sub: '' } });
  const pub = (await anon('GET', '/api/public/promos')).body;
  assert.equal(pub.images[0], added.url);
  assert.equal(pub.images.length, n0); // satu disorok
  assert.equal(pub.hot, false);
  assert.equal(pub.info, true);
  assert.equal(pub.text.ms.title, 'Promo hujung minggu');
  // Ganti kandungan (selaras 16:9): id dan susunan kekal, versi URL berubah.
  const jpg = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 7, 7]);
  assert.equal((await anon('PUT', `/api/admin/promo/image/${added.id}`, jpg, 'image/jpeg')).status, 401);
  assert.equal((await admin('PUT', '/api/admin/promo/image/tiadaid1', jpg, 'image/jpeg')).status, 404);
  const rep = await admin('PUT', `/api/admin/promo/image/${added.id}`, jpg, 'image/jpeg');
  assert.equal(rep.status, 200);
  assert.equal(rep.body.images[0].id, added.id);
  assert.notEqual(rep.body.images[0].url, added.url);
  const img2 = await anon('GET', rep.body.images[0].url);
  assert.equal(img2.headers.get('content-type'), 'image/jpeg');
  // Padam.
  assert.equal((await admin('DELETE', `/api/admin/promo/image/${added.id}`)).status, 200);
  assert.equal((await admin('DELETE', `/api/admin/promo/image/${added.id}`)).status, 404);
  assert.equal((await anon('GET', added.url)).status, 404);
  assert.equal((await admin('GET', '/api/admin/promo')).body.images.length, n0);
});

test('admin simpan tetapan poster', async (t) => {
  const env = await setup();
  t.after(env.close);
  const anon = env.client();
  const admin = env.client();
  await login(admin, 'admin', '9999');
  assert.equal((await anon('GET', '/api/admin/poster')).status, 401);
  assert.deepEqual((await admin('GET', '/api/admin/poster')).body, {});
  const r = await admin('PUT', '/api/admin/poster', {
    mode: 'photo', text: { 'Lapar?': { ms: '  Lapar   ke? ', en: '' }, x: 'bukan objek' },
    polaroid: ['CB01', 'jahat!'], story: ['CB01', '', 'CB02'], menu: ['CB01'],
  });
  assert.equal(r.status, 200);
  assert.deepEqual(r.body, { mode: 'photo', text: { 'Lapar?': { ms: ' Lapar ke? ' } }, polaroid: ['CB01'], story: ['CB01', 'CB02'], menu: ['CB01'] });
  assert.deepEqual((await admin('GET', '/api/admin/poster')).body, r.body);
  assert.equal((await admin('PUT', '/api/admin/poster', {})).body.mode, 'art');
});

test('migrasi hot drink: menu lama dapat pilihan air panas dan item Hot Drink', () => {
  const file = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'sp-mig-')), 'app.db');
  let db = openDb(file);
  const cold = 'Air: Coca-Cola / Sprite / Minute Maid Oren';
  const ins = db.prepare("INSERT INTO menu (code, name, category, price_cents, sort, options) VALUES (?, ?, 'Combo', 2000, ?, ?)");
  ins.run('CB01', 'Royale', 1, cold);
  ins.run('CB10', 'Bites', 2, '');
  ins.run('BD03', 'Cafe', 3, cold);
  ins.run('MN01', 'Soft Drink', 4, cold);
  db.prepare("DELETE FROM settings WHERE key = 'mig_hot_drinks'").run();
  db.close();
  db = openDb(file);
  const opt = (c) => db.prepare('SELECT options FROM menu WHERE code = ?').get(c).options;
  assert.match(opt('CB01'), /Minute Maid Oren \/ Americano \/ Milk Tea \/ Hot Chocolate \/ Latte$/);
  assert.equal(opt('CB10'), 'Air panas: Americano / Milk Tea / Hot Chocolate / Latte');
  assert.match(opt('BD03'), /; Air panas: Americano/);
  assert.equal(opt('MN01'), cold);
  const hot = db.prepare("SELECT price_cents, options FROM menu WHERE code = 'MN03'").get();
  assert.equal(hot.price_cents, 800);
  // Sekali sahaja: perubahan admin selepas itu kekal.
  db.prepare("UPDATE menu SET options = 'Air: Latte' WHERE code = 'CB01'").run();
  db.close();
  db = openDb(file);
  assert.equal(opt('CB01'), 'Air: Latte');
  db.close();
});

test('pesanan perlu imbas QR, had setiap telefon dan sekatan tiada orang', async (t) => {
  const env = await setup();
  t.after(env.close);
  const admin = env.client();
  await login(admin, 'admin', '9999');
  const xlsx = fs.readFileSync(path.join(__dirname, '..', 'setup', 'Setup_Wayang.xlsx'));
  assert.equal((await admin('POST', '/api/admin/import', xlsx, true)).status, 200);
  saveSettings(env.db, { scan_pass_minutes: 180, device_active_limit: 1, open_minutes: 0, close_minutes: 0, use_schedule: 0 });
  const sh = (await admin('GET', '/api/public/showings')).body[0];
  const item = (await admin('GET', '/api/public/menu')).body.items.find((m) => !m.options.length);
  const order = (c, seat) => c('POST', '/api/public/orders', { showingId: sh.id, seat, items: [{ code: item.code, qty: 1 }], payment: 'cash' });
  const row = sh.rows[1].row;

  // Taip alamat sahaja (tanpa kod QR): tidak boleh pesan.
  const home = env.client();
  assert.equal((await home('GET', '/api/public/pass')).body.ok, false);
  let r = await order(home, `${row}1`);
  assert.equal(r.status, 403);
  assert.equal(r.body.code, 'scan_required');
  // Kod salah juga tidak membuka pas.
  await home('GET', '/?k=salah');
  assert.equal((await home('GET', '/api/public/pass')).body.ok, false);

  // Imbas QR: dialihkan ke alamat bersih dan boleh pesan.
  const fan = env.client();
  r = await fan('GET', `/?k=${getScanKey(env.db)}`);
  assert.equal(r.status, 302);
  assert.equal(r.headers.get('location'), '/');
  const pass = (await fan('GET', '/api/public/pass')).body;
  assert.equal(pass.ok, true);
  assert.equal(pass.expires_at, NOW.getTime() + 180 * 60000);
  r = await order(fan, `${row}1`);
  assert.equal(r.status, 201);
  // Had satu pesanan aktif setiap telefon.
  assert.equal((await order(fan, `${row}2`)).body.code, 'device_limit');

  // QR poster membawa kod rahsia; tukar kod menjadikan kod lama tidak sah.
  const svgRes = await admin('GET', '/api/admin/qr.svg');
  assert.equal(svgRes.status, 200);
  const oldKey = getScanKey(env.db);
  await admin('POST', '/api/admin/scan-key/rotate', {});
  assert.notEqual(getScanKey(env.db), oldKey);
  const late = env.client();
  await late('GET', `/?k=${oldKey}`);
  assert.equal((await late('GET', '/api/public/pass')).body.ok, false);

  // Tiada orang di kerusi: telefon itu disekat.
  const staff = env.client();
  assert.equal((await staff('POST', '/api/auth/login', { role: 'kitchen', name: 'Amir', pin: '1111' })).status, 200);
  assert.equal((await staff('POST', `/api/staff/orders/${r.body.id}/cancel`, { blockSeat: true })).status, 200);
  assert.equal((await order(fan, `${row}3`)).body.code, 'device_blocked');
});

test('selepas 2 minit sekatan tiada orang, telefon dan kerusi sama boleh pesan semula', async (t) => {
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'sp-'));
  const db = openDb(':memory:');
  let clock = new Date(NOW.getTime());
  const { server } = createApp({ db, dataDir, adminPin: '9999', staffPin: '1111', sessionSecret: 'test', now: () => clock });
  await new Promise((r) => server.listen(0, r));
  t.after(() => new Promise((r) => server.close(r)));
  const base = `http://127.0.0.1:${server.address().port}`;
  const { importWorkbook } = require('../server/importExcel');
  await importWorkbook(db, fs.readFileSync(path.join(__dirname, '..', 'setup', 'Setup_Wayang.xlsx')));
  saveSettings(db, { open_minutes: 0, close_minutes: 0, use_schedule: 0 });
  let cookie = '';
  const call = async (method, url, body) => {
    const res = await fetch(base + url, { method, redirect: 'manual', headers: { cookie, 'content-type': 'application/json' }, body: body && JSON.stringify(body) });
    const set = res.headers.getSetCookie();
    if (set.length) cookie = set.map((c) => c.split(';')[0]).join('; ');
    return { status: res.status, body: await res.json().catch(() => null) };
  };
  await call('GET', `/?k=${getScanKey(db)}`);
  const sh = (await call('GET', '/api/public/showings')).body[0];
  const item = (await call('GET', '/api/public/menu')).body.items.find((m) => !m.options.length);
  const seat = `${sh.rows[2].row}3`;
  const order = () => call('POST', '/api/public/orders', { showingId: sh.id, seat, items: [{ code: item.code, qty: 1 }], payment: 'cash' });
  const o = await order();
  assert.equal(o.status, 201, JSON.stringify(o.body));
  const { cancelOrder } = require('../server/orders');
  cancelOrder(db, o.body.id, { name: 'x', role: 'runner' }, '', true, clock);
  assert.match((await order()).body.code, /blocked/);
  clock = new Date(clock.getTime() + 2 * 60000 + 1000);
  // Imbas semula QR, kemudian pesan.
  await call('GET', `/?k=${getScanKey(db)}`);
  const again = await order();
  assert.equal(again.status, 201, JSON.stringify(again.body));
});

test('sekatan telefon 24 jam dari versi lama terus luput selepas kemas kini', () => {
  const file = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'sp-')), 'app.db');
  let db = openDb(file);
  db.exec('DROP TABLE blocked_devices; CREATE TABLE blocked_devices (device TEXT PRIMARY KEY, until INTEGER NOT NULL)');
  db.prepare('INSERT INTO blocked_devices (device, until) VALUES (?, ?)').run('lama', Date.now() + 24 * 3600000);
  db.close();
  db = openDb(file);
  assert.equal(db.prepare('SELECT blocked_at FROM blocked_devices WHERE device = ?').get('lama').blocked_at, 0);
  db.close();
});

test('staff tambah masa dan nota: penonton nampak, anggaran dipanjangkan', async (t) => {
  const env = await setup();
  t.after(env.close);
  const admin = env.client();
  const staff = env.client();
  const guest = env.client();
  await login(admin, 'admin', '9999');
  await admin('POST', '/api/admin/import', fs.readFileSync(path.join(__dirname, '..', 'Template_Setup_Wayang.xlsx')), true);
  const s3 = (await guest('GET', '/api/public/showings')).body.find((s) => s.hall_code === 'D3');
  const { id, token } = (await guest('POST', '/api/public/orders', { showingId: s3.id, seat: 'A2', items: [{ code: 'P01', qty: 1 }], payment: 'cash' })).body;
  const before = (await guest('GET', `/api/public/orders/${id}?t=${token}`)).body;
  assert.equal(before.delay, null);

  await staff('POST', '/api/auth/login', { role: 'kitchen', name: 'Siti', pin: '1111' });
  assert.equal((await guest('POST', `/api/staff/orders/${id}/delay`, { minutes: 5 })).status, 401);
  assert.equal((await staff('POST', `/api/staff/orders/${id}/delay`, { minutes: 0 })).body.code, 'minutes');
  let r = await staff('POST', `/api/staff/orders/${id}/delay`, { minutes: 5, note: 'Makanan sedang dimasak' });
  assert.equal(r.status, 200);
  const after = (await guest('GET', `/api/public/orders/${id}?t=${token}`)).body;
  assert.deepEqual({ m: after.delay.minutes, n: after.delay.note }, { m: 5, n: 'Makanan sedang dimasak' });
  assert.equal(after.eta_minutes, before.eta_minutes + 5);

  // Tambah lagi: minit dijumlahkan, nota terkini dipakai.
  await staff('POST', `/api/staff/orders/${id}/delay`, { minutes: 10, note: 'Popcorn baru sedang dibuat' });
  const st = (await staff('GET', '/api/staff/orders')).body.find((o) => o.id === id);
  assert.equal(st.extra_minutes, 15);
  assert.equal(st.delay_note, 'Popcorn baru sedang dibuat');
  const h = (await admin('GET', '/api/admin/orders?from=2026-12-14')).body.orders.find((o) => o.id === id);
  assert.equal(h.extra_minutes, 15);

  // Selepas dibawa, tidak boleh tambah masa lagi.
  for (let i = 0; i < 3; i++) await staff('POST', `/api/staff/orders/${id}/advance`, {});
  assert.equal((await staff('POST', `/api/staff/orders/${id}/delay`, { minutes: 5 })).body.code, 'state');
});

test('nama penonton disimpan, dipapar kepada staff dan boleh dicari', async (t) => {
  const env = await setup();
  t.after(env.close);
  const admin = env.client();
  const staff = env.client();
  const guest = env.client();
  await login(admin, 'admin', '9999');
  await admin('POST', '/api/admin/import', fs.readFileSync(path.join(__dirname, '..', 'Template_Setup_Wayang.xlsx')), true);
  const s3 = (await guest('GET', '/api/public/showings')).body.find((s) => s.hall_code === 'D3');
  const { id, token } = (await guest('POST', '/api/public/orders', { showingId: s3.id, seat: 'A3', items: [{ code: 'P01', qty: 1 }], payment: 'cash', name: '  Nur   Aina <b>\n' })).body;
  assert.equal((await guest('GET', `/api/public/orders/${id}?t=${token}`)).body.customer_name, 'Nur Aina b');
  await staff('POST', '/api/auth/login', { role: 'kitchen', name: 'Siti', pin: '1111' });
  assert.equal((await staff('GET', '/api/staff/orders')).body.find((o) => o.id === id).customer_name, 'Nur Aina b');
  assert.equal((await admin('GET', '/api/admin/orders?q=nur%20aina')).body.orders.length, 1);
  assert.equal((await admin('GET', '/api/admin/orders?q=a')).body.orders.length, 1); // baris A
  const csv = await admin('GET', '/api/admin/orders.csv');
  assert.match(csv.text, /Nama/);
  assert.match(csv.text, /Nur Aina b/);
  // Tanpa nama pun boleh.
  assert.equal((await guest('POST', '/api/public/orders', { showingId: s3.id, seat: 'A4', items: [{ code: 'P01', qty: 1 }], payment: 'cash' })).status, 201);
});

test('suara skrin staff dikawal admin (mati secara lalai)', async (t) => {
  const env = await setup();
  t.after(env.close);
  const admin = env.client();
  const guest = env.client();
  await login(admin, 'admin', '9999');
  assert.equal((await guest('GET', '/api/staff/config')).status, 401);
  assert.equal((await admin('GET', '/api/staff/config')).body.voice, false);
  assert.equal((await admin('GET', '/api/staff/config')).body.big, 5);
  assert.equal((await admin('GET', '/api/staff/config')).body.overdue, 5);
  await admin('PUT', '/api/admin/settings', { staff_voice: 1, big_order_items: 8 });
  assert.equal((await admin('GET', '/api/staff/config')).body.big, 8);
  assert.equal((await admin('GET', '/api/staff/config')).body.voice, true);
  await admin('PUT', '/api/admin/settings', { staff_voice: 0 });
  assert.equal((await admin('GET', '/api/staff/config')).body.voice, false);
});

test('butang panggil candy bar: selepas 3 minit, sekali sahaja, staff terima', async (t) => {
  let clock = new Date(NOW.getTime());
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'sp-'));
  const db = openDb(':memory:');
  saveSettings(db, { scan_pass_minutes: 0, device_active_limit: 0 });
  const { server } = createApp({ db, dataDir, adminPin: '9999', staffPin: '1111', sessionSecret: 'test', now: () => clock });
  await new Promise((r) => server.listen(0, r));
  t.after(() => new Promise((r) => server.close(r)));
  const base = `http://127.0.0.1:${server.address().port}`;
  const mk = () => { let cookie = ''; return async (m, u, b) => { const h = { 'content-type': 'application/json' }; if (cookie) h.cookie = cookie; const r = await fetch(base + u, { method: m, headers: h, body: b === undefined ? undefined : JSON.stringify(b) }); const set = r.headers.getSetCookie(); if (set.length) cookie = set.map((c) => c.split(';')[0]).join('; '); return { status: r.status, body: await r.json().catch(() => null) }; }; };
  const admin = mk(); const guest = mk(); const kitchen = mk();
  await admin('POST', '/api/auth/login', { staffId: 'admin', pin: '9999' });
  const buf = fs.readFileSync(path.join(__dirname, '..', 'Template_Setup_Wayang.xlsx'));
  let cookieAdmin; // import guna klien admin (raw)
  await fetch(base + '/api/admin/import', { method: 'POST', headers: { 'content-type': 'application/octet-stream', cookie: await (async () => { const r = await fetch(base + '/api/auth/login', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ staffId: 'admin', pin: '9999' }) }); cookieAdmin = r.headers.getSetCookie().map((c) => c.split(';')[0]).join('; '); return cookieAdmin; })() }, body: buf });
  const sh = (await guest('GET', '/api/public/showings')).body.find((x) => x.hall_code === 'D3');
  const created = await guest('POST', '/api/public/orders', { showingId: sh.id, seat: 'A1', items: [{ code: 'M01', qty: 1 }], payment: 'qr' });
  assert.equal(created.status, 201, JSON.stringify(created.body));
  const o = created.body;
  const nudge = () => guest('POST', `/api/public/orders/${o.id}/nudge`, { t: o.token });
  assert.equal((await guest('POST', `/api/public/orders/${o.id}/nudge`, { t: 'salah' })).status, 404);
  assert.equal((await nudge()).body.code, 'early');
  clock = new Date(clock.getTime() + 3 * 60000);
  const r = await nudge();
  assert.equal(r.status, 200);
  assert.ok(r.body.nudge.at);
  assert.equal((await nudge()).body.code, 'nudged');
  await kitchen('POST', '/api/auth/login', { role: 'kitchen', name: 'Siti', pin: '1111' });
  const list = (await kitchen('GET', '/api/staff/orders')).body;
  assert.ok(list.find((x) => x.id === o.id).nudged_at);
  assert.equal((await kitchen('POST', `/api/staff/orders/${o.id}/ack-nudge`, {})).status, 200);
  const pv = (await guest('GET', `/api/public/orders/${o.id}?t=${o.token}`)).body;
  assert.ok(pv.nudge.ack);
});

test('tambah item ke pesanan sedia ada: sebelum siap sahaja, jumlah dikemas kini', async (t) => {
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'sp-'));
  const db = openDb(':memory:');
  saveSettings(db, { scan_pass_minutes: 0, device_active_limit: 0 });
  const { server } = createApp({ db, dataDir, adminPin: '9999', staffPin: '1111', sessionSecret: 'test', now: () => NOW });
  await new Promise((r) => server.listen(0, r));
  t.after(() => new Promise((r) => server.close(r)));
  const base = `http://127.0.0.1:${server.address().port}`;
  const mk = () => { let cookie = ''; return async (m, u, b) => { const h = { 'content-type': 'application/json' }; if (cookie) h.cookie = cookie; const r = await fetch(base + u, { method: m, headers: h, body: b === undefined ? undefined : JSON.stringify(b) }); const set = r.headers.getSetCookie(); if (set.length) cookie = set.map((c) => c.split(';')[0]).join('; '); return { status: r.status, body: await r.json().catch(() => null) }; }; };
  const guest = mk(); const kitchen = mk();
  const r0 = await fetch(base + '/api/auth/login', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ staffId: 'admin', pin: '9999' }) });
  const ck = r0.headers.getSetCookie().map((c) => c.split(';')[0]).join('; ');
  await fetch(base + '/api/admin/import', { method: 'POST', headers: { 'content-type': 'application/octet-stream', cookie: ck }, body: fs.readFileSync(path.join(__dirname, '..', 'Template_Setup_Wayang.xlsx')) });
  const sh = (await guest('GET', '/api/public/showings')).body.find((x) => x.hall_code === 'D3');
  const created = await guest('POST', '/api/public/orders', { showingId: sh.id, seat: 'A1', items: [{ code: 'M01', qty: 1 }], payment: 'qr' });
  assert.equal(created.status, 201, JSON.stringify(created.body));
  const o = created.body;
  const add = (items, tok = o.token) => guest('POST', `/api/public/orders/${o.id}/add`, { t: tok, items });
  const before = (await guest('GET', `/api/public/orders/${o.id}?t=${o.token}`)).body;
  assert.equal(before.can_add, true);
  assert.equal((await add([{ code: 'M01', qty: 1 }], 'salah')).status, 404);
  const r = await add([{ code: 'M01', qty: 2 }]);
  assert.equal(r.status, 200, JSON.stringify(r.body));
  assert.equal(r.body.total_cents, before.total_cents * 3);
  assert.equal(r.body.add_count, 1);
  assert.equal(r.body.items.length, 2);
  assert.equal(r.body.items[1].added, 1);
  assert.equal(r.body.items[1].qty, 2);
  await kitchen('POST', '/api/auth/login', { role: 'kitchen', name: 'Siti', pin: '1111' });
  const row = (await kitchen('GET', '/api/staff/orders')).body.find((x) => x.id === o.id);
  assert.ok(row.added_at);
  assert.equal(row.add_count, 1);
  // Masih boleh tambah semasa disediakan, tetapi tidak selepas siap.
  await kitchen('POST', `/api/staff/orders/${o.id}/advance`, {});
  assert.equal((await add([{ code: 'M01', qty: 1 }])).status, 200);
  await kitchen('POST', `/api/staff/orders/${o.id}/advance`, {});
  const late = await add([{ code: 'M01', qty: 1 }]);
  assert.equal(late.body.code, 'add_state');
  assert.equal((await guest('GET', `/api/public/orders/${o.id}?t=${o.token}`)).body.can_add, false);
});

test('pesan lagi: pesanan baru dalam kumpulan penonton yang sama, kerusi sama', async (t) => {
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'sp-'));
  const db = openDb(':memory:');
  saveSettings(db, { scan_pass_minutes: 0, device_active_limit: 0 });
  const { server } = createApp({ db, dataDir, adminPin: '9999', staffPin: '1111', sessionSecret: 'test', now: () => NOW });
  await new Promise((r) => server.listen(0, r));
  t.after(() => new Promise((r) => server.close(r)));
  const base = `http://127.0.0.1:${server.address().port}`;
  const mk = () => { let cookie = ''; return async (m, u, b) => { const h = { 'content-type': 'application/json' }; if (cookie) h.cookie = cookie; const r = await fetch(base + u, { method: m, headers: h, body: b === undefined ? undefined : JSON.stringify(b) }); const set = r.headers.getSetCookie(); if (set.length) cookie = set.map((c) => c.split(';')[0]).join('; '); return { status: r.status, body: await r.json().catch(() => null) }; }; };
  const guest = mk(); const kitchen = mk();
  const r0 = await fetch(base + '/api/auth/login', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ staffId: 'admin', pin: '9999' }) });
  const ck = r0.headers.getSetCookie().map((c) => c.split(';')[0]).join('; ');
  await fetch(base + '/api/admin/import', { method: 'POST', headers: { 'content-type': 'application/octet-stream', cookie: ck }, body: fs.readFileSync(path.join(__dirname, '..', 'Template_Setup_Wayang.xlsx')) });
  const sh = (await guest('GET', '/api/public/showings')).body.find((x) => x.hall_code === 'D3');
  const o = (await guest('POST', '/api/public/orders', { showingId: sh.id, seat: 'A1', items: [{ code: 'M01', qty: 1 }], payment: 'qr', name: 'Amirul' })).body;
  // Kerusi sama tanpa token: ditolak (satu pesanan aktif setiap kerusi).
  assert.equal((await guest('POST', '/api/public/orders', { showingId: sh.id, seat: 'A1', items: [{ code: 'M01', qty: 1 }], payment: 'qr' })).body.code, 'duplicate');
  await kitchen('POST', '/api/auth/login', { role: 'kitchen', name: 'Siti', pin: '1111' });
  await kitchen('POST', `/api/staff/orders/${o.id}/advance`, {});
  await kitchen('POST', `/api/staff/orders/${o.id}/advance`, {});
  const pv = (await guest('GET', `/api/public/orders/${o.id}?t=${o.token}`)).body;
  assert.equal(pv.can_reorder, true);
  assert.equal((await guest('POST', '/api/public/orders', { parent: { id: o.id, t: 'salah' }, items: [{ code: 'M01', qty: 1 }], payment: 'qr' })).status, 404);
  const again = await guest('POST', '/api/public/orders', { parent: { id: o.id, t: o.token }, items: [{ code: 'M01', qty: 2 }], payment: 'cash' });
  assert.equal(again.status, 201, JSON.stringify(again.body));
  const nv = (await guest('GET', `/api/public/orders/${again.body.id}?t=${again.body.token}`)).body;
  assert.equal(nv.seat, 'A1');
  assert.equal(nv.customer_name, 'Amirul');
  assert.deepEqual(nv.group.map((g) => g.id), [o.id, again.body.id]);
  assert.deepEqual((await guest('GET', `/api/public/orders/${o.id}?t=${o.token}`)).body.group.map((g) => g.id), [o.id, again.body.id]);
  const row = (await kitchen('GET', '/api/staff/orders')).body.find((x) => x.id === again.body.id);
  assert.equal(row.group_no, 2);
  assert.ok(row.group_first);
  // Pesanan ketiga dari pesanan kedua kekal dalam kumpulan yang sama.
  await kitchen('POST', `/api/staff/orders/${again.body.id}/advance`, {});
  await kitchen('POST', `/api/staff/orders/${again.body.id}/advance`, {});
  const third = await guest('POST', '/api/public/orders', { parent: { id: again.body.id, t: again.body.token }, items: [{ code: 'M01', qty: 1 }], payment: 'qr' });
  assert.equal((await kitchen('GET', '/api/staff/orders')).body.find((x) => x.id === third.body.id).group_no, 3);
});

test('rating penonton: selepas sampai sahaja, sekali, masuk laporan', async (t) => {
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'sp-'));
  const db = openDb(':memory:');
  saveSettings(db, { scan_pass_minutes: 0, device_active_limit: 0 });
  const { server } = createApp({ db, dataDir, adminPin: '9999', staffPin: '1111', sessionSecret: 'test', now: () => NOW });
  await new Promise((r) => server.listen(0, r));
  t.after(() => new Promise((r) => server.close(r)));
  const base = `http://127.0.0.1:${server.address().port}`;
  const mk = () => { let cookie = ''; return async (m, u, b) => { const h = { 'content-type': 'application/json' }; if (cookie) h.cookie = cookie; const r = await fetch(base + u, { method: m, headers: h, body: b === undefined ? undefined : JSON.stringify(b) }); const set = r.headers.getSetCookie(); if (set.length) cookie = set.map((c) => c.split(';')[0]).join('; '); return { status: r.status, body: await r.json().catch(() => null) }; }; };
  const guest = mk(); const runner = mk(); const admin = mk();
  await admin('POST', '/api/auth/login', { staffId: 'admin', pin: '9999' });
  const r0 = await fetch(base + '/api/auth/login', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ staffId: 'admin', pin: '9999' }) });
  const ck = r0.headers.getSetCookie().map((c) => c.split(';')[0]).join('; ');
  await fetch(base + '/api/admin/import', { method: 'POST', headers: { 'content-type': 'application/octet-stream', cookie: ck }, body: fs.readFileSync(path.join(__dirname, '..', 'Template_Setup_Wayang.xlsx')) });
  const sh = (await guest('GET', '/api/public/showings')).body.find((x) => x.hall_code === 'D3');
  const o = (await guest('POST', '/api/public/orders', { showingId: sh.id, seat: 'A1', items: [{ code: 'M01', qty: 1 }], payment: 'qr' })).body;
  const rate = (stars, note, tok = o.token) => guest('POST', `/api/public/orders/${o.id}/rate`, { t: tok, stars, note });
  assert.equal((await rate(5, '')).body.code, 'rate_state');
  await runner('POST', '/api/auth/login', { role: 'runner', name: 'Ali', pin: '1111' });
  for (let i = 0; i < 3; i++) await runner('POST', `/api/staff/orders/${o.id}/advance`, {});
  const d = await runner('POST', `/api/staff/orders/${o.id}/deliver`, { method: 'qr' });
  assert.equal(d.status, 200, JSON.stringify(d.body));
  assert.equal((await rate(5, '', 'salah')).status, 404);
  assert.equal((await rate(6, '')).body.code, 'stars');
  const ok = await rate(4, 'Runner <b>cepat</b>');
  assert.equal(ok.status, 200);
  assert.deepEqual(ok.body.rating, { stars: 4, note: 'Runner b cepat /b' });
  assert.equal((await rate(1, 'ubah')).body.code, 'rated');
  const rep = (await admin('GET', `/api/admin/report?date=${NOW.getFullYear()}-${String(NOW.getMonth() + 1).padStart(2, '0')}-${String(NOW.getDate()).padStart(2, '0')}`)).body;
  assert.equal(rep.rating.count, 1);
  assert.equal(rep.rating.avg, 4);
  assert.deepEqual(rep.rating.stars, [0, 0, 0, 1, 0]);
  assert.equal(rep.rating.by_runner[0].name, 'Ali');
  assert.equal(rep.rating.comments[0].note, 'Runner b cepat /b');
});

test('admin tanda item add-on: dipapar dalam menu awam', async (t) => {
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'sp-'));
  const db = openDb(':memory:');
  const { server } = createApp({ db, dataDir, adminPin: '9999', staffPin: '1111', sessionSecret: 'test', now: () => NOW });
  await new Promise((r) => server.listen(0, r));
  t.after(() => new Promise((r) => server.close(r)));
  const base = `http://127.0.0.1:${server.address().port}`;
  const mk = () => { let cookie = ''; return async (m, u, b) => { const h = { 'content-type': 'application/json' }; if (cookie) h.cookie = cookie; const r = await fetch(base + u, { method: m, headers: h, body: b === undefined ? undefined : JSON.stringify(b) }); const set = r.headers.getSetCookie(); if (set.length) cookie = set.map((c) => c.split(';')[0]).join('; '); return { status: r.status, body: await r.json().catch(() => null) }; }; };
  const admin = mk(); const guest = mk();
  await admin('POST', '/api/auth/login', { staffId: 'admin', pin: '9999' });
  const r0 = await fetch(base + '/api/auth/login', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ staffId: 'admin', pin: '9999' }) });
  const ck = r0.headers.getSetCookie().map((c) => c.split(';')[0]).join('; ');
  await fetch(base + '/api/admin/import', { method: 'POST', headers: { 'content-type': 'application/octet-stream', cookie: ck }, body: fs.readFileSync(path.join(__dirname, '..', 'Template_Setup_Wayang.xlsx')) });
  const before = (await guest('GET', '/api/public/menu')).body.items;
  assert.ok(before.every((m) => !m.addon));
  const code = before[0].code;
  assert.equal((await guest('POST', `/api/admin/menu/${code}/addon`, { addon: true })).status, 401);
  assert.equal((await admin('POST', `/api/admin/menu/${code}/addon`, { addon: true })).status, 200);
  assert.equal((await admin('POST', '/api/admin/menu/TIADA/addon', { addon: true })).status, 404);
  const after = (await guest('GET', '/api/public/menu')).body.items;
  assert.deepEqual(after.filter((m) => m.addon).map((m) => m.code), [code]);
  // Import semula tidak memadam tanda add-on.
  await fetch(base + '/api/admin/import', { method: 'POST', headers: { 'content-type': 'application/octet-stream', cookie: ck }, body: fs.readFileSync(path.join(__dirname, '..', 'Template_Setup_Wayang.xlsx')) });
  assert.ok((await guest('GET', '/api/public/menu')).body.items.find((m) => m.code === code).addon);
});

test('penonton batal sendiri: dalam 2 minit, perlu sebab, tidak selepas candy bar mula', async (t) => {
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'sp-'));
  const db = openDb(':memory:');
  saveSettings(db, { scan_pass_minutes: 0, device_active_limit: 0, one_order_per_seat: 0 });
  let clock = new Date(NOW.getTime());
  const { server } = createApp({ db, dataDir, adminPin: '9999', staffPin: '1111', sessionSecret: 'test', now: () => clock });
  await new Promise((r) => server.listen(0, r));
  t.after(() => new Promise((r) => server.close(r)));
  const base = `http://127.0.0.1:${server.address().port}`;
  const mk = () => { let cookie = ''; return async (m, u, b) => { const h = { 'content-type': 'application/json' }; if (cookie) h.cookie = cookie; const r = await fetch(base + u, { method: m, headers: h, body: b === undefined ? undefined : JSON.stringify(b) }); const set = r.headers.getSetCookie(); if (set.length) cookie = set.map((c) => c.split(';')[0]).join('; '); return { status: r.status, body: await r.json().catch(() => null) }; }; };
  const guest = mk(); const runner = mk();
  const r0 = await fetch(base + '/api/auth/login', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ staffId: 'admin', pin: '9999' }) });
  const ck = r0.headers.getSetCookie().map((c) => c.split(';')[0]).join('; ');
  await fetch(base + '/api/admin/import', { method: 'POST', headers: { 'content-type': 'application/octet-stream', cookie: ck }, body: fs.readFileSync(path.join(__dirname, '..', 'Template_Setup_Wayang.xlsx')) });
  const sh = (await guest('GET', '/api/public/showings')).body.find((x) => x.hall_code === 'D3');
  const mkOrder = async (seat) => (await guest('POST', '/api/public/orders', { showingId: sh.id, seat, items: [{ code: 'M01', qty: 1 }], payment: 'qr' })).body;
  const cancel = (o, reason, tok = o.token) => guest('POST', `/api/public/orders/${o.id}/cancel`, { t: tok, reason });
  const a = await mkOrder('A1');
  const view = (await guest('GET', `/api/public/orders/${a.id}?t=${a.token}`)).body;
  assert.equal(view.cancel_until, NOW.getTime() + 2 * 60000);
  assert.equal((await cancel(a, '')).body.code, 'reason');
  assert.equal((await cancel(a, 'Tukar fikiran', 'salah')).status, 404);
  const ok = await cancel(a, 'Tukar fikiran');
  assert.equal(ok.status, 200, JSON.stringify(ok.body));
  await runner('POST', '/api/auth/login', { role: 'runner', name: 'Ali', pin: '1111' });
  const staff = (await runner('GET', '/api/staff/orders')).body;
  const list = staff.orders || staff;
  const sa = list.find((o) => o.id === a.id);
  assert.equal(sa.status, 'cancelled');
  assert.ok(sa.cancelled_by_customer);
  assert.equal(sa.cancel_reason, 'Tukar fikiran');
  assert.equal((await cancel(a, 'lagi')).body.code, 'state');
  // Candy bar sudah mula sedia: tidak boleh batal.
  const b = await mkOrder('A2');
  await runner('POST', `/api/staff/orders/${b.id}/advance`, {});
  assert.equal((await cancel(b, 'Tukar fikiran')).body.code, 'cancel_started');
  // Lebih 2 minit: tidak boleh batal.
  const c = await mkOrder('A3');
  clock = new Date(clock.getTime() + 2 * 60000 + 1000);
  assert.equal((await cancel(c, 'Tukar fikiran')).body.code, 'cancel_late');
});

test('penonton tukar dewan/kerusi: sebelum sampai, had 2 kali, kumpulan ikut, staff nampak kerusi lama', async (t) => {
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'sp-'));
  const db = openDb(':memory:');
  saveSettings(db, { scan_pass_minutes: 0, device_active_limit: 0 });
  const { server } = createApp({ db, dataDir, adminPin: '9999', staffPin: '1111', sessionSecret: 'test', now: () => NOW });
  await new Promise((r) => server.listen(0, r));
  t.after(() => new Promise((r) => server.close(r)));
  const base = `http://127.0.0.1:${server.address().port}`;
  const mk = () => { let cookie = ''; return async (m, u, b) => { const h = { 'content-type': 'application/json' }; if (cookie) h.cookie = cookie; const r = await fetch(base + u, { method: m, headers: h, body: b === undefined ? undefined : JSON.stringify(b) }); const set = r.headers.getSetCookie(); if (set.length) cookie = set.map((c) => c.split(';')[0]).join('; '); return { status: r.status, body: await r.json().catch(() => null) }; }; };
  const guest = mk(); const runner = mk();
  const r0 = await fetch(base + '/api/auth/login', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ staffId: 'admin', pin: '9999' }) });
  const ck = r0.headers.getSetCookie().map((c) => c.split(';')[0]).join('; ');
  await fetch(base + '/api/admin/import', { method: 'POST', headers: { 'content-type': 'application/octet-stream', cookie: ck }, body: fs.readFileSync(path.join(__dirname, '..', 'Template_Setup_Wayang.xlsx')) });
  const shows = (await guest('GET', '/api/public/showings')).body;
  const sh = shows.find((x) => x.hall_code === 'D3');
  const o = (await guest('POST', '/api/public/orders', { showingId: sh.id, seat: 'A1', items: [{ code: 'M01', qty: 1 }], payment: 'qr' })).body;
  const other1 = (await guest('POST', '/api/public/orders', { showingId: sh.id, seat: 'A3', items: [{ code: 'M01', qty: 1 }], payment: 'qr' })).body;
  const move = (showingId, seat, tok = o.token) => guest('POST', `/api/public/orders/${o.id}/move`, { t: tok, showingId, seat });
  assert.equal((await guest('GET', `/api/public/orders/${o.id}?t=${o.token}`)).body.can_move, true);
  assert.equal((await move(sh.id, 'A2', 'salah')).status, 404);
  assert.equal((await move(sh.id, 'A1')).body.code, 'move_same');
  assert.equal((await move(sh.id, 'ZZ9')).status, 400);
  assert.equal((await move(sh.id, 'A3')).body.code, 'duplicate');
  await runner('POST', '/api/auth/login', { role: 'runner', name: 'Ali', pin: '1111' });
  await runner('POST', `/api/staff/orders/${o.id}/advance`, {});
  const m1 = await move(sh.id, 'A2');
  assert.equal(m1.status, 200, JSON.stringify(m1.body));
  assert.equal(m1.body.seat, 'A2');
  assert.match(m1.body.moved.from, /· A1$/);
  const list = (await runner('GET', '/api/staff/orders')).body;
  const so = (list.orders || list).find((x) => x.id === o.id);
  assert.equal(so.seat, 'A2');
  assert.match(so.moved_from, /A1/);
  assert.ok(so.moved_at);
  const m2 = await move(sh.id, 'A4');
  assert.equal(m2.status, 200, JSON.stringify(m2.body));
  assert.equal(m2.body.can_move, false);
  assert.equal((await move(sh.id, 'A5')).body.code, 'move_limit');
  void other1;
});

test('tukar kerusi kumpulan: julat baru, kerusi sendiri boleh bertindih, duplicate_seat, group_max', async (t) => {
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'sp-'));
  const db = openDb(':memory:');
  saveSettings(db, { scan_pass_minutes: 0, device_active_limit: 0, customer_move_limit: 5, group_max_seats: 3 });
  const { server } = createApp({ db, dataDir, adminPin: '9999', staffPin: '1111', sessionSecret: 'test', now: () => NOW });
  await new Promise((r) => server.listen(0, r));
  t.after(() => new Promise((r) => server.close(r)));
  const base = `http://127.0.0.1:${server.address().port}`;
  const mk = () => { let cookie = ''; return async (m, u, b) => { const h = { 'content-type': 'application/json' }; if (cookie) h.cookie = cookie; const r = await fetch(base + u, { method: m, headers: h, body: b === undefined ? undefined : JSON.stringify(b) }); const set = r.headers.getSetCookie(); if (set.length) cookie = set.map((c) => c.split(';')[0]).join('; '); return { status: r.status, body: await r.json().catch(() => null) }; }; };
  const guest = mk();
  const r0 = await fetch(base + '/api/auth/login', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ staffId: 'admin', pin: '9999' }) });
  const ck = r0.headers.getSetCookie().map((c) => c.split(';')[0]).join('; ');
  await fetch(base + '/api/admin/import', { method: 'POST', headers: { 'content-type': 'application/octet-stream', cookie: ck }, body: fs.readFileSync(path.join(__dirname, '..', 'Template_Setup_Wayang.xlsx')) });
  const sh = (await guest('GET', '/api/public/showings')).body.find((x) => x.hall_code === 'D3');
  const o = (await guest('POST', '/api/public/orders', { showingId: sh.id, seat: 'A1', seats: ['A2'], items: [{ code: 'M01', qty: 1 }], payment: 'qr' })).body;
  await guest('POST', '/api/public/orders', { showingId: sh.id, seat: 'A5', items: [{ code: 'M01', qty: 1 }], payment: 'qr' });
  const move = (seat, seats) => guest('POST', `/api/public/orders/${o.id}/move`, { t: o.token, showingId: sh.id, seat, seats });
  assert.equal((await move('A1', ['A2'])).body.code, 'move_same');
  assert.equal((await move('A4', ['A5'])).body.code, 'duplicate_seat');
  assert.equal((await move('A1', ['A2', 'A3', 'A4'])).body.code, 'group_max');
  const m1 = await move('A2', ['A3']); // A2 milik sendiri: dibenarkan
  assert.equal(m1.status, 200, JSON.stringify(m1.body));
  assert.deepEqual(m1.body.seats, ['A2', 'A3']);
  assert.equal(m1.body.seat_label, 'A2–A3');
  assert.match(m1.body.moved.from, /A1–A2/);
  const m2 = await move('A2', ['A4', 'A3']); // berterabur -> disusun
  assert.equal(m2.status, 200, JSON.stringify(m2.body));
  assert.equal(m2.body.seat_label, 'A2–A4');
  const m3 = await move('A1'); // kumpulan -> seorang
  assert.equal(m3.status, 200, JSON.stringify(m3.body));
  assert.deepEqual(m3.body.seats, ['A1']);
  // Kerusi lama kumpulan kini kosong untuk pesanan baru.
  const n = await guest('POST', '/api/public/orders', { showingId: sh.id, seat: 'A3', items: [{ code: 'M01', qty: 1 }], payment: 'qr' });
  assert.equal(n.status, 201, JSON.stringify(n.body));
});

test('sejarah: log tukar kerusi kekal (penonton, staff, admin, CSV) dan pesanan saya ikut telefon', async (t) => {
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'sp-'));
  const db = openDb(':memory:');
  saveSettings(db, { scan_pass_minutes: 0, device_active_limit: 0, customer_move_limit: 5 });
  const { server } = createApp({ db, dataDir, adminPin: '9999', staffPin: '1111', sessionSecret: 'test', now: () => NOW });
  await new Promise((r) => server.listen(0, r));
  t.after(() => new Promise((r) => server.close(r)));
  const base = `http://127.0.0.1:${server.address().port}`;
  const mk = () => { let cookie = ''; return async (m, u, b) => { const h = { 'content-type': 'application/json' }; if (cookie) h.cookie = cookie; const r = await fetch(base + u, { method: m, headers: h, body: b === undefined ? undefined : JSON.stringify(b) }); const set = r.headers.getSetCookie(); if (set.length) cookie = set.map((c) => c.split(';')[0]).join('; '); const txt = await r.text(); let body = txt; try { body = JSON.parse(txt); } catch { /* csv */ } return { status: r.status, body }; }; };
  const phone = mk(); const other = mk(); const admin = mk(); const runner = mk();
  await admin('POST', '/api/auth/login', { staffId: 'admin', pin: '9999' });
  const r0 = await fetch(base + '/api/auth/login', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ staffId: 'admin', pin: '9999' }) });
  const ck = r0.headers.getSetCookie().map((c) => c.split(';')[0]).join('; ');
  await fetch(base + '/api/admin/import', { method: 'POST', headers: { 'content-type': 'application/octet-stream', cookie: ck }, body: fs.readFileSync(path.join(__dirname, '..', 'Template_Setup_Wayang.xlsx')) });
  const sh = (await phone('GET', '/api/public/showings')).body.find((x) => x.hall_code === 'D3');
  const mkOrder = (who, seat) => who('POST', '/api/public/orders', { showingId: sh.id, seat, items: [{ code: 'M01', qty: 2 }], payment: 'qr' });
  const o = (await mkOrder(phone, 'A1')).body;
  const o2 = (await mkOrder(phone, 'A6')).body;
  const x = (await mkOrder(other, 'A8')).body;
  const move = (seat) => phone('POST', `/api/public/orders/${o.id}/move`, { t: o.token, showingId: sh.id, seat });
  assert.equal((await move('A2')).status, 200);
  const m2 = await move('A3');
  assert.equal(m2.body.moves.length, 2);
  assert.match(m2.body.moves[0].from, /A1$/);
  assert.match(m2.body.moves[0].to, /A2$/);
  assert.match(m2.body.moves[1].from, /A2$/);
  assert.match(m2.body.moves[1].to, /A3$/);
  await runner('POST', '/api/auth/login', { role: 'runner', name: 'Ali', pin: '1111' });
  const list = (await runner('GET', '/api/staff/orders')).body;
  assert.equal((list.orders || list).find((y) => y.id === o.id).moves.length, 2);
  const his = (await admin('GET', '/api/admin/orders')).body.orders.find((y) => y.id === o.id);
  assert.equal(his.moves.length, 2);
  const csv = (await admin('GET', '/api/admin/orders.csv')).body;
  assert.match(csv, /Tukar dewan\/kerusi/);
  assert.match(csv, /A1 -> .*A2; .*A2 -> .*A3/);
  // Pesanan saya: ikut sesi telefon; telefon lain tak nampak; token salah ditolak.
  const mine = (await phone('POST', '/api/public/my-orders', { orders: [] })).body.orders;
  assert.deepEqual(mine.map((y) => y.id).sort(), [o.id, o2.id].sort());
  assert.equal(mine.find((y) => y.id === o.id).move_count, 2);
  assert.equal(mine.find((y) => y.id === o.id).item_count, 2);
  const theirs = (await other('POST', '/api/public/my-orders', { orders: [{ id: o.id, t: 'salah' }] })).body.orders;
  assert.deepEqual(theirs.map((y) => y.id), [x.id]);
  const fresh = mk();
  const viaToken = (await fresh('POST', '/api/public/my-orders', { orders: [{ id: o.id, t: o.token }] })).body.orders;
  assert.deepEqual(viaToken.map((y) => y.id), [o.id]);
});

test('admin padam data test: perlu PIN + PADAM, backup dibuat, nombor mula semula A001', async (t) => {
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'sp-'));
  const db = openDb(':memory:');
  saveSettings(db, { scan_pass_minutes: 0, device_active_limit: 0 });
  const { server } = createApp({ db, dataDir, adminPin: '9999', staffPin: '1111', sessionSecret: 'test', now: () => NOW });
  await new Promise((r) => server.listen(0, r));
  t.after(() => new Promise((r) => server.close(r)));
  const base = `http://127.0.0.1:${server.address().port}`;
  const mk = () => { let cookie = ''; return async (m, u, b) => { const h = { 'content-type': 'application/json' }; if (cookie) h.cookie = cookie; const r = await fetch(base + u, { method: m, headers: h, body: b === undefined ? undefined : JSON.stringify(b) }); const set = r.headers.getSetCookie(); if (set.length) cookie = set.map((c) => c.split(';')[0]).join('; '); return { status: r.status, body: await r.json().catch(() => null) }; }; };
  const guest = mk(); const admin = mk(); const runner = mk();
  await admin('POST', '/api/auth/login', { staffId: 'admin', pin: '9999' });
  const r0 = await fetch(base + '/api/auth/login', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ staffId: 'admin', pin: '9999' }) });
  const ck = r0.headers.getSetCookie().map((c) => c.split(';')[0]).join('; ');
  await fetch(base + '/api/admin/import', { method: 'POST', headers: { 'content-type': 'application/octet-stream', cookie: ck }, body: fs.readFileSync(path.join(__dirname, '..', 'Template_Setup_Wayang.xlsx')) });
  const sh = (await guest('GET', '/api/public/showings')).body.find((x) => x.hall_code === 'D3');
  const order = (seat) => guest('POST', '/api/public/orders', { showingId: sh.id, seat, items: [{ code: 'M01', qty: 1 }], payment: 'qr' });
  const a = (await order('A1')).body;
  await order('A2');
  await runner('POST', '/api/auth/login', { role: 'runner', name: 'Ali', pin: '1111' });
  const menuBefore = (await guest('GET', '/api/public/menu')).body.items.length;
  // Staff biasa tidak boleh.
  assert.equal((await runner('POST', '/api/admin/clear-test-data', { pin: '9999', confirm: 'PADAM' })).status, 403);
  assert.equal((await admin('POST', '/api/admin/clear-test-data', { pin: '0000', confirm: 'PADAM' })).body.code, 'pin');
  assert.equal((await admin('POST', '/api/admin/clear-test-data', { pin: '9999', confirm: 'ya' })).body.code, 'confirm');
  // Wajib authenticator: belum disediakan -> disekat.
  assert.equal((await admin('POST', '/api/admin/clear-test-data', { pin: '9999', confirm: 'PADAM', code: '123456' })).body.code, 'no_totp');
  const { totpAt } = require('../server/security');
  const s1 = (await admin('POST', '/api/admin/security/totp/start', { current: '9999' })).body;
  const codes = (await admin('POST', '/api/admin/security/totp/confirm', { code: totpAt(s1.secret.replace(/\s/g, ''), Math.floor(NOW.getTime() / 30000)) })).body.recovery;
  assert.equal(codes.length, 8);
  assert.equal((await admin('POST', '/api/admin/clear-test-data', { pin: '9999', confirm: 'PADAM', code: '000000' })).body.code, 'otp');
  assert.equal(db.prepare('SELECT COUNT(*) n FROM orders').get().n, 2);
  const r = await admin('POST', '/api/admin/clear-test-data', { pin: '9999', confirm: 'padam', code: codes[0] });
  assert.equal(r.status, 200, JSON.stringify(r.body));
  assert.equal(r.body.orders, 2);
  assert.ok(fs.existsSync(path.join(dataDir, 'backup', r.body.backup)));
  assert.equal(db.prepare('SELECT COUNT(*) n FROM orders').get().n, 0);
  assert.equal((await guest('GET', `/api/public/orders/${a.id}?t=${a.token}`)).status, 404);
  assert.equal((await guest('GET', '/api/public/menu')).body.items.length, menuBefore);
  assert.ok(db.prepare("SELECT 1 FROM staff WHERE name = 'Ali'").get());
  const fresh = (await order('A3')).body;
  assert.equal(fresh.number || `A${String(fresh.id).padStart(3, '0')}`, 'A001');
});

test('kumpulan kerusi: satu pesanan untuk beberapa kerusi, label N2–N4, kerusi lain disekat', async (t) => {
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'sp-'));
  const db = openDb(':memory:');
  saveSettings(db, { scan_pass_minutes: 0, device_active_limit: 0, group_max_seats: 4 });
  const { server } = createApp({ db, dataDir, adminPin: '9999', staffPin: '1111', sessionSecret: 'test', now: () => NOW });
  await new Promise((r) => server.listen(0, r));
  t.after(() => new Promise((r) => server.close(r)));
  const base = `http://127.0.0.1:${server.address().port}`;
  const mk = () => { let cookie = ''; return async (m, u, b) => { const h = { 'content-type': 'application/json' }; if (cookie) h.cookie = cookie; const r = await fetch(base + u, { method: m, headers: h, body: b === undefined ? undefined : JSON.stringify(b) }); const set = r.headers.getSetCookie(); if (set.length) cookie = set.map((c) => c.split(';')[0]).join('; '); return { status: r.status, body: await r.json().catch(() => null) }; }; };
  const guest = mk(); const runner = mk();
  const r0 = await fetch(base + '/api/auth/login', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ staffId: 'admin', pin: '9999' }) });
  const ck = r0.headers.getSetCookie().map((c) => c.split(';')[0]).join('; ');
  await fetch(base + '/api/admin/import', { method: 'POST', headers: { 'content-type': 'application/octet-stream', cookie: ck }, body: fs.readFileSync(path.join(__dirname, '..', 'Template_Setup_Wayang.xlsx')) });
  const sh = (await guest('GET', '/api/public/showings')).body.find((x) => x.hall_code === 'D3');
  const order = (seat, seats) => guest('POST', '/api/public/orders', { showingId: sh.id, seat, seats, items: [{ code: 'M01', qty: 1 }], payment: 'qr' });
  assert.equal((await order('A1', ['A2', 'A3', 'A4', 'A5'])).body.code, 'group_max');
  assert.equal((await order('A1', ['A2', 'ZZ9'])).status, 400);
  const g = await order('A2', ['A4', 'A3']); // berterabur: disusun sendiri
  assert.equal(g.status, 201, JSON.stringify(g.body));
  const v = (await guest('GET', `/api/public/orders/${g.body.id}?t=${g.body.token}`)).body;
  assert.equal(v.seat, 'A2');
  assert.deepEqual(v.seats, ['A2', 'A3', 'A4']);
  assert.equal(v.seat_label, 'A2–A4');
  // Kerusi dalam kumpulan sudah diambil.
  const dup = await order('A4');
  assert.equal(dup.body.code, 'duplicate');
  const dup2 = await order('A5', ['A3']);
  assert.equal(dup2.body.code, 'duplicate_seat');
  await runner('POST', '/api/auth/login', { role: 'runner', name: 'Ali', pin: '1111' });
  const list = (await runner('GET', '/api/staff/orders')).body;
  const so = (list.orders || list).find((x) => x.id === g.body.id);
  assert.equal(so.seat_label, 'A2–A4');
  // Tidak bersambung: senarai.
  const L = require('../server/logic');
  assert.equal(L.seatLabel('A2', 'A2,A5,B3'), 'A2, A5, B3');
  assert.equal(L.seatLabel('A2', ''), 'A2');
  // Status kerusi live (pelan penonton): semua kerusi kumpulan diambil; selepas batal, kosong semula.
  const O = require('../server/orders');
  const ss = O.seatStatus(db, sh.id, NOW);
  assert.deepEqual([...ss.taken].sort(), ['A2', 'A3', 'A4']);
  assert.deepEqual(ss.blocked, []);
  assert.equal(ss.one, true);
  db.prepare("UPDATE orders SET status = 'cancelled' WHERE id = ?").run(g.body.id);
  assert.deepEqual(O.seatStatus(db, sh.id, NOW).taken, []);
});

test('halaman HTML: CSS/JS diberi ?v= (elak cache lama di telefon), HTML no-cache', async (t) => {
  const db = openDb(':memory:');
  const { server } = createApp({ db, dataDir: fs.mkdtempSync(path.join(os.tmpdir(), 'sp-')), adminPin: '9999', staffPin: '1111', sessionSecret: 'test', now: () => NOW });
  await new Promise((r) => server.listen(0, r));
  t.after(() => new Promise((r) => server.close(r)));
  const base = `http://127.0.0.1:${server.address().port}`;
  for (const u of ['/', '/pesanan', '/login.html']) {
    const r = await fetch(base + u);
    assert.equal(r.status, 200, u);
    assert.equal(r.headers.get('cache-control'), 'no-cache', u);
    const html = await r.text();
    assert.match(html, /\/css\/app\.css\?v=[0-9a-f]{10}/, u);
    assert.doesNotMatch(html, /src="\/js\/[^"?]+\.js"/, u);
  }
  assert.equal((await fetch(base + '/css/app.css?v=abc')).status, 200);
});

test('had tunai: lalai tiada had (0), dan RM80 lama dibuang sekali sahaja', async (t) => {
  const { getSettings } = require('../server/db');
  const db = openDb(':memory:');
  assert.equal(getSettings(db).cash_limit_rm, 0);
  saveSettings(db, { cash_limit_rm: 120 }); // nilai pilihan admin kekal
  assert.equal(getSettings(db).cash_limit_rm, 120);
  // Pangkalan data lama: 80 tersimpan, belum dipindahkan -> jadi 0 selepas dibuka semula.
  const file = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'sp-')), 'app.db');
  let d2 = openDb(file);
  d2.prepare("DELETE FROM settings WHERE key = 'mig_cash_nolimit'").run();
  saveSettings(d2, { cash_limit_rm: 80 });
  d2.close();
  d2 = openDb(file);
  assert.equal(getSettings(d2).cash_limit_rm, 0);
  saveSettings(d2, { cash_limit_rm: 80 }); // admin set semula selepas itu: kekal
  d2.close();
  d2 = openDb(file);
  assert.equal(getSettings(d2).cash_limit_rm, 80);
  d2.close();
});

test('pas QR: minimum 30 minit dan dilanjutkan selagi halaman aktif', async (t) => {
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'sp-'));
  const db = openDb(':memory:');
  saveSettings(db, { scan_pass_minutes: 2 });
  let clock = new Date(2026, 11, 14, 14, 0);
  const { server } = createApp({ db, dataDir, adminPin: '9999', staffPin: '1111', sessionSecret: 'test', now: () => clock });
  await new Promise((r) => server.listen(0, r));
  t.after(() => new Promise((r) => server.close(r)));
  const base = `http://127.0.0.1:${server.address().port}`;
  let cookie = '';
  const call = async (method, url) => {
    const res = await fetch(base + url, { method, headers: { cookie, 'content-type': 'application/json' }, body: method === 'POST' ? '{}' : undefined, redirect: 'manual' });
    const set = res.headers.getSetCookie(); if (set.length) cookie = set.map((c) => c.split(';')[0]).join('; ');
    return res.status === 302 ? null : res.json();
  };
  await call('GET', `/?k=${getScanKey(db)}`);
  const t0 = clock.getTime();
  assert.equal((await call('GET', '/api/public/pass')).expires_at, t0 + 30 * 60000, 'tetapan 2 minit dinaikkan ke 30');
  // Aktif 25 minit kemudian: dilanjutkan dari sekarang.
  clock = new Date(t0 + 25 * 60000);
  assert.equal((await call('POST', '/api/public/pass/touch')).expires_at, clock.getTime() + 30 * 60000);
  // Tab tertutup lama: pas tamat dan denyut tidak boleh menghidupkannya semula.
  clock = new Date(clock.getTime() + 31 * 60000);
  const p = await call('POST', '/api/public/pass/touch');
  assert.equal(p.ok, false);
  assert.equal((await call('GET', '/api/public/pass')).ok, false);
});

test('keselamatan admin: authenticator, tukar & lupa kata laluan, had cubaan', async (t) => {
  const { totpAt } = require('../server/security');
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'sp-'));
  const db = openDb(':memory:');
  let clock = new Date(2026, 11, 14, 20, 0);
  const { server } = createApp({ db, dataDir, adminPin: '9999', staffPin: '1111', sessionSecret: 'test', now: () => clock });
  await new Promise((r) => server.listen(0, r));
  t.after(() => new Promise((r) => server.close(r)));
  const base = `http://127.0.0.1:${server.address().port}`;
  const client = () => {
    let cookie = '';
    return async (method, url, body) => {
      const res = await fetch(base + url, { method, headers: { cookie, 'content-type': 'application/json' }, body: body ? JSON.stringify(body) : undefined });
      const set = res.headers.getSetCookie(); if (set.length) cookie = set.map((c) => c.split(';')[0]).join('; ');
      return { status: res.status, body: await res.json().catch(() => null) };
    };
  };
  const tick = () => { clock = new Date(clock.getTime() + 30000); };
  let secret;
  const otp = () => totpAt(secret, Math.floor(clock.getTime() / 30000));

  const a = client();
  assert.equal((await a('POST', '/api/auth/login', { staffId: 'admin', pin: '9999' })).status, 200);
  let st = (await a('GET', '/api/admin/security')).body;
  assert.deepEqual(st, { password: false, totp: false, recovery_left: 0 });
  // Tukar kata laluan sebelum authenticator: ditolak.
  assert.equal((await a('POST', '/api/admin/security/password', { current: '9999', password: 'BaruSangat1', code: '000000' })).body.code, 'no_totp');
  // Lupa kata laluan tanpa authenticator: ditolak.
  assert.equal((await client()('POST', '/api/auth/forgot', { code: '123456', password: 'BaruSangat1' })).body.code, 'no_totp');

  // Sedia authenticator: perlu PIN semasa.
  assert.equal((await a('POST', '/api/admin/security/totp/start', { current: 'salah' })).status, 403);
  const s1 = await a('POST', '/api/admin/security/totp/start', { current: '9999' });
  assert.equal(s1.status, 200);
  assert.match(s1.body.svg, /<svg/);
  assert.match(s1.body.uri, /^otpauth:\/\/totp\//);
  secret = s1.body.secret;
  assert.equal((await a('POST', '/api/admin/security/totp/confirm', { code: '000000' === otp() ? '111111' : '000000' })).status, 400);
  const c1 = await a('POST', '/api/admin/security/totp/confirm', { code: otp() });
  assert.equal(c1.status, 200);
  assert.equal(c1.body.recovery.length, 8);
  const recovery = c1.body.recovery;
  st = (await a('GET', '/api/admin/security')).body;
  assert.deepEqual(st, { password: false, totp: true, recovery_left: 8 });
  // Rahsia tidak bocor melalui tetapan.
  assert.ok(!JSON.stringify((await a('GET', '/api/admin/settings')).body).includes('admin_'));

  // Peranti kedua (cth. iPad kaunter) log masuk dengan PIN.
  const ipad = client();
  assert.equal((await ipad('POST', '/api/auth/login', { staffId: 'admin', pin: '9999' })).status, 200);
  // Staff dengan sesi admin tapi tiada telefon: tidak boleh tukar kata laluan.
  assert.equal((await ipad('POST', '/api/admin/security/password', { current: '9999', password: 'StaffJahat1', code: '123456' === otp() ? '654321' : '123456' })).body.code, 'otp');
  // Kod OTP yang sama tidak boleh diguna semula (sudah diguna semasa sahkan).
  assert.equal((await a('POST', '/api/admin/security/password', { current: '9999', password: 'BaruSangat1', code: otp() })).body.code, 'otp');
  tick();
  assert.equal((await a('POST', '/api/admin/security/password', { current: '9999', password: 'pendek', code: otp() })).body.code, 'weak');
  const p1 = await a('POST', '/api/admin/security/password', { current: '9999', password: 'BaruSangat1', code: otp() });
  assert.equal(p1.status, 200);
  // Sesi ini kekal; sesi iPad dilog keluar; PIN lama tidak lagi diterima.
  assert.equal((await a('GET', '/api/admin/security')).status, 200);
  assert.equal((await ipad('GET', '/api/admin/security')).status, 401);
  assert.equal((await ipad('POST', '/api/auth/login', { staffId: 'admin', pin: '9999' })).status, 401);
  assert.equal((await ipad('POST', '/api/auth/login', { staffId: 'admin', pin: 'BaruSangat1' })).status, 200);
  // Padam data test kini guna kata laluan baru.
  assert.equal((await a('POST', '/api/admin/clear-test-data', { pin: '9999', confirm: 'PADAM' })).status, 403);

  // Lupa kata laluan: kod pemulihan, sekali guna sahaja.
  const f = client();
  const r1 = await f('POST', '/api/auth/forgot', { code: recovery[0].toLowerCase(), password: 'LupaTadi22' });
  assert.equal(r1.status, 200);
  assert.equal(r1.body.role, 'admin');
  assert.equal((await f('GET', '/api/admin/security')).body.recovery_left, 7);
  assert.equal((await client()('POST', '/api/auth/forgot', { code: recovery[0], password: 'LagiSekali3' })).status, 401);
  assert.equal((await a('GET', '/api/admin/security')).status, 401, 'sesi lama tamat selepas reset');
  assert.equal((await client()('POST', '/api/auth/login', { staffId: 'admin', pin: 'LupaTadi22' })).status, 200);

  // Tukar telefon: perlu kata laluan + OTP lama.
  assert.equal((await f('POST', '/api/admin/security/totp/start', { current: 'LupaTadi22' })).body.code, 'otp');
  tick();
  const s2 = await f('POST', '/api/admin/security/totp/start', { current: 'LupaTadi22', code: otp() });
  assert.equal(s2.status, 200);

  // Had cubaan: 5 salah, kemudian disekat walaupun betul.
  const x = client();
  for (let i = 0; i < 5; i++) assert.equal((await x('POST', '/api/auth/login', { staffId: 'admin', pin: 'teka' + i })).status, 401);
  const lim = await x('POST', '/api/auth/login', { staffId: 'admin', pin: 'LupaTadi22' });
  assert.equal(lim.status, 429);
  assert.equal(lim.body.code, 'limit');
  clock = new Date(clock.getTime() + 16 * 60000);
  assert.equal((await x('POST', '/api/auth/login', { staffId: 'admin', pin: 'LupaTadi22' })).status, 200);
});

test('migrasi roti: Bites Combo dan Cafe Bundle dapat pilihan roti, sekali sahaja', () => {
  const file = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'sp-bun-')), 'app.db');
  let db = openDb(file);
  const hotd = 'Air panas: Americano / Latte';
  const ins = db.prepare("INSERT INTO menu (code, name, category, price_cents, sort, description, options) VALUES (?, ?, 'Combo', 1200, ?, ?, ?)");
  ins.run('CB10', 'Bites Combo', 1, '1 assorted bun + 1 hot drink', hotd);
  ins.run('BD03', 'Cafe Bundle', 2, 'Ubah admin', hotd);
  db.prepare("DELETE FROM settings WHERE key = 'mig_buns'").run();
  db.close();
  db = openDb(file);
  const row = (c) => db.prepare('SELECT description, options FROM menu WHERE code = ?').get(c);
  assert.equal(row('CB10').options, `Roti: Cranberry / Sausage / Chicken Slice; ${hotd}`);
  assert.match(row('CB10').description, /Cranberry/);
  assert.equal(row('BD03').options, `Roti 1: Cranberry / Sausage / Chicken Slice; Roti 2: Cranberry / Sausage / Chicken Slice; ${hotd}`);
  assert.equal(row('BD03').description, 'Ubah admin');
  const { parseOptions } = require('../server/logic');
  assert.deepEqual(parseOptions(row('CB10').options)[0], { name: 'Roti', choices: ['Cranberry', 'Sausage', 'Chicken Slice'] });
  db.prepare("UPDATE menu SET options = 'Roti: Cranberry' WHERE code = 'CB10'").run();
  db.close();
  db = openDb(file);
  assert.equal(row('CB10').options, 'Roti: Cranberry');
  db.close();
});

test('ralat admin diterjemah ke EN (statik dan berpola)', () => {
  const { translateError } = require('../server/i18n');
  assert.equal(translateError({ error: 'Tiada fail.' }), 'No file.');
  assert.equal(translateError({ error: 'Kod CB11 sudah digunakan.' }), 'Code CB11 is already in use.');
  assert.equal(translateError({ error: 'Maksimum 10 gambar promosi. Padam satu dahulu.' }), 'Maximum 10 promo pictures. Delete one first.');
  assert.equal(translateError({ error: 'Teks lain' }), 'Teks lain');
});

test('trip crew: penonton nampak bilangan hentian dalam dewan tanpa maklumat pesanan lain', async (t) => {
  const env = await setup();
  t.after(env.close);
  const admin = env.client();
  const staff = env.client();
  const other = env.client();
  await login(admin, 'admin', '9999');
  await admin('POST', '/api/admin/import', fs.readFileSync(path.join(__dirname, '..', 'Template_Setup_Wayang.xlsx')), true);
  const s3 = (await env.client()('GET', '/api/public/showings')).body.find((s) => s.hall_code === 'D3');
  const orders = [];
  for (const [seat, name] of [['A2', 'Ali'], ['C5', 'Abu'], ['F12', 'Siti']]) {
    const g = env.client();
    const o = (await g('POST', '/api/public/orders', { showingId: s3.id, seat, items: [{ code: 'P01', qty: 1 }], payment: 'cash', name })).body;
    orders.push({ ...o, g });
  }
  await staff('POST', '/api/auth/login', { role: 'kitchen', name: 'Amir', pin: '1111' });
  await other('POST', '/api/auth/login', { role: 'kitchen', name: 'Zul', pin: '1111' });
  // Belum dibawa: tiada trip.
  const view = async (o) => (await o.g('GET', `/api/public/orders/${o.id}?t=${o.token}`)).body;
  assert.equal((await view(orders[0])).trip, null);
  // Amir bawa dua pesanan pertama; Zul bawa yang ketiga (trip lain).
  for (const [o, who] of [[orders[0], staff], [orders[1], staff], [orders[2], other]]) {
    for (let i = 0; i < 3; i++) await who('POST', `/api/staff/orders/${o.id}/advance`, {});
  }
  const v0 = await view(orders[0]);
  assert.equal(v0.trip.stops.length, 2);
  assert.deepEqual(v0.trip.stops.map((x) => [x.seat, x.mine, x.done]), [['A2', true, false], ['C5', false, false]]);
  assert.ok(v0.trip.picked_at > 0 && ['Kiri', 'Kanan'].includes(v0.trip.entry));
  // Privasi: hentian lain tiada nombor pesanan, nama, item atau token.
  const txt = JSON.stringify(v0.trip);
  for (const leak of ['Abu', 'Siti', 'P01', orders[1].token, 'A002', 'number']) assert.ok(!txt.includes(leak), leak);
  assert.equal((await view(orders[2])).trip, null); // Zul seorang: satu hentian sahaja
  // Amir sampai ke C5: penonton A2 nampak hentian itu siap.
  await staff('POST', `/api/staff/orders/${orders[1].id}/deliver`, { method: 'cash' });
  const v1 = await view(orders[0]);
  assert.deepEqual(v1.trip.stops.map((x) => x.done), [false, true]);
  assert.equal((await view(orders[1])).trip.stops.length, 2); // yang sudah sampai masih nampak trip sendiri
});

test('trip crew: hantaran di dewan lain ditunjuk sebagai nama dewan + bilangan sahaja', async (t) => {
  const env = await setup();
  t.after(env.close);
  const admin = env.client();
  const staff = env.client();
  await login(admin, 'admin', '9999');
  await admin('POST', '/api/admin/import', fs.readFileSync(path.join(__dirname, '..', 'Template_Setup_Wayang.xlsx')), true);
  const shows = (await env.client()('GET', '/api/public/showings')).body;
  const s3 = shows.find((s) => s.hall_code === 'D3');
  const s5 = shows.find((s) => s.hall_code !== 'D3');
  for (const row of ['A', 'B']) env.db.prepare('INSERT INTO seat_rows (hall_code, row, seat_from, seat_to) VALUES (?, ?, 1, 10)').run(s5.hall_code, row);
  const mk = async (sh, seat) => { const g = env.client(); return { ...(await g('POST', '/api/public/orders', { showingId: sh.id, seat, items: [{ code: 'P01', qty: 1 }], payment: 'cash', name: 'Zara' })).body, g }; };
  const mine = await mk(s3, 'A2');
  const far1 = await mk(s5, 'A1');
  const far2 = await mk(s5, 'B3');
  await staff('POST', '/api/auth/login', { role: 'kitchen', name: 'Amir', pin: '1111' });
  for (const o of [mine, far1, far2]) for (let i = 0; i < 3; i++) await staff('POST', `/api/staff/orders/${o.id}/advance`, {});
  const v = (await mine.g('GET', `/api/public/orders/${mine.id}?t=${mine.token}`)).body;
  assert.equal(v.trip.stops.length, 1); // dewan ini: kerusi sendiri sahaja
  assert.deepEqual(v.trip.elsewhere, [{ hall: s5.hall_name, stops: 2, orders: 2, done: 0 }]);
  assert.ok(!JSON.stringify(v.trip.elsewhere).includes('A1') && !JSON.stringify(v.trip).includes('Zara'));
  await staff('POST', `/api/staff/orders/${far1.id}/deliver`, { method: 'cash' });
  const v2 = (await mine.g('GET', `/api/public/orders/${mine.id}?t=${mine.token}`)).body;
  assert.equal(v2.trip.elsewhere[0].done, 1);
});

test('editor pelan dewan: simpan, lorong, sekat kerusi pesanan aktif, sejarah dan pulih', async (t) => {
  const env = await setup();
  t.after(env.close);
  const admin = env.client();
  await login(admin, 'admin', '9999');
  await admin('POST', '/api/admin/import', fs.readFileSync(path.join(__dirname, '..', 'Template_Setup_Wayang.xlsx')), true);
  // Terkunci: tanpa authenticator tidak boleh buka; selepas PIN + OTP baru boleh
  assert.equal((await admin('GET', '/api/admin/halls/D3/layout')).body.code, 'locked');
  assert.equal((await admin('POST', '/api/admin/halls/unlock', { pin: '9999', code: '123456' })).body.code, 'no_totp');
  const { totpAt } = require('../server/security');
  const s1 = (await admin('POST', '/api/admin/security/totp/start', { current: '9999' })).body;
  const rec = (await admin('POST', '/api/admin/security/totp/confirm', { code: totpAt(s1.secret.replace(/\s/g, ''), Math.floor(NOW.getTime() / 30000)) })).body.recovery;
  assert.equal((await admin('POST', '/api/admin/halls/unlock', { pin: '0000', code: rec[0] })).body.code, 'pin');
  assert.equal((await admin('POST', '/api/admin/halls/unlock', { pin: '9999', code: '00000000' })).body.code, 'otp');
  // Import Excel yang ubah susun atur juga terkunci
  env.db.prepare("UPDATE seat_rows SET seat_to = seat_to + 1 WHERE hall_code = 'D3' AND sort = 0").run();
  const imp = await admin('POST', '/api/admin/import', fs.readFileSync(path.join(__dirname, '..', 'Template_Setup_Wayang.xlsx')), true);
  assert.equal(imp.status, 403);
  assert.deepEqual(imp.body.halls, ['D3']);
  env.db.prepare("UPDATE seat_rows SET seat_to = seat_to - 1 WHERE hall_code = 'D3' AND sort = 0").run();
  assert.equal((await admin('POST', '/api/admin/import', fs.readFileSync(path.join(__dirname, '..', 'Template_Setup_Wayang.xlsx')), true)).status, 200);
  assert.equal((await admin('POST', '/api/admin/halls/unlock', { pin: '9999', code: rec[1] })).status, 200);
  assert.equal((await admin('GET', '/api/admin/halls/lock')).body.open, true);
  const before = (await admin('GET', '/api/admin/halls/D3/layout')).body;
  assert.ok(before.rows.length > 0);
  const n0 = before.history.length;
  // Dewan baru
  const rows = [{ row: 'A', from: 1, to: 8, missing: [] }, { row: 'B', from: 1, to: 8, missing: [4] }];
  let r = await admin('PUT', '/api/admin/halls/C9/layout', { create: true, name: 'Cinema 9', door: 'Kanan', rows, aisles: [2, 6] });
  assert.equal(r.status, 200);
  assert.equal(r.body.hall.aisles, '2,6');
  assert.equal(r.body.rows[1].missing, '4');
  r = await admin('PUT', '/api/admin/halls/C9/layout', { create: true, name: 'X', rows });
  assert.equal(r.status, 409); // kod sudah ada
  r = await admin('PUT', '/api/admin/halls/C9/layout', { name: 'X', rows: [{ row: 'A', from: 5, to: 2 }] });
  assert.equal(r.status, 400);
  r = await admin('PUT', '/api/admin/halls/C9/layout', { name: 'X', rows: [{ row: 'A', from: 1, to: 5 }, { row: 'a', from: 1, to: 5 }] });
  assert.equal(r.status, 400); // baris berganda
  // Pesanan aktif di D3: buang kerusi itu perlu pengesahan
  const shows = (await env.client()('GET', '/api/public/showings')).body;
  const s3 = shows.find((s) => s.hall_code === 'D3');
  const row0 = before.rows[0];
  const seat = `${row0.row}${row0.from}`;
  const o = (await env.client()('POST', '/api/public/orders', { showingId: s3.id, seat, items: [{ code: 'P01', qty: 1 }], payment: 'cash' })).body;
  assert.ok(o.id);
  const cut = before.rows.map((x, i) => (i === 0 ? { ...x, from: x.from + 1 } : x));
  r = await admin('PUT', '/api/admin/halls/D3/layout', { ...before.hall, rows: cut });
  assert.equal(r.status, 409);
  assert.equal(r.body.stranded[0].seat, seat);
  r = await admin('PUT', '/api/admin/halls/D3/layout', { ...before.hall, rows: cut, force: true, aisles: '3' });
  assert.equal(r.status, 200);
  assert.equal(r.body.history.length, n0 + 1); // versi lama disimpan
  // Penonton nampak lorong baru dalam pelan
  const pub = (await env.client()('GET', '/api/public/showings')).body.find((s) => s.hall_code === 'D3');
  assert.equal(pub.rows[0].aisles, '3');
  // Pulih versi sebelum (perlu force sebab layout lama ... tetap ada kerusi pesanan -> tiada sekatan)
  r = await admin('POST', `/api/admin/halls/D3/layout/restore/${r.body.history[0].id}`, {});
  assert.equal(r.status, 200);
  assert.equal(r.body.rows[0].from, row0.from);
  assert.equal(r.body.hall.aisles, '');
  // Kunci semula
  await admin('POST', '/api/admin/halls/lock', {});
  assert.equal((await admin('PUT', '/api/admin/halls/D3/layout', { ...before.hall, rows: before.rows })).body.code, 'locked');
  // Bukan admin tidak boleh
  const anon = env.client();
  assert.equal((await anon('GET', '/api/admin/halls/D3/layout')).status, 401);
});

test('kerusi rosak: admin tutup sementara, penonton tidak boleh pesan, buka semula / tamat tempoh', async (t) => {
  const env = await setup();
  t.after(env.close);
  const admin = env.client();
  await login(admin, 'admin', '9999');
  await admin('POST', '/api/admin/import', fs.readFileSync(path.join(__dirname, '..', 'Template_Setup_Wayang.xlsx')), true);
  const shows = (await env.client()('GET', '/api/public/showings')).body;
  const s3 = shows.find((s) => s.hall_code === 'D3');
  const r0 = s3.rows[1];
  const a = `${r0.row}${r0.from}`, b = `${r0.row}${r0.from + 1}`;
  // Terkunci sehingga PIN + OTP disahkan.
  assert.equal((await admin('POST', '/api/admin/seat-off', { hall: 'D3', seats: a })).body.code, 'locked');
  assert.equal((await admin('DELETE', `/api/admin/seat-off/D3/${a}`)).body.code, 'locked');
  assert.equal((await admin('GET', '/api/admin/seat-off')).status, 200); // senarai boleh dilihat
  await adminUnlock(admin);
  assert.equal((await admin('POST', '/api/admin/seat-off', { hall: 'D3', seats: [] })).status, 400);
  assert.equal((await admin('POST', '/api/admin/seat-off', { hall: 'D3', seats: 'ZZ99' })).status, 400);
  assert.equal((await admin('POST', '/api/admin/seat-off', { hall: 'D3', seats: a, until: NOW.getTime() - 1 })).status, 400);
  let r = await admin('POST', '/api/admin/seat-off', { hall: 'D3', seats: `${a}, ${b}`, reason: 'Rosak', until: NOW.getTime() + 3600000 });
  assert.equal(r.status, 200);
  assert.equal(r.body.list.length, 2);
  assert.deepEqual(require('../server/orders').seatStatus(env.db, s3.id, NOW).off.sort(), [a, b].sort());
  const order = (seat, seats) => env.client()('POST', '/api/public/orders', { showingId: s3.id, seat, seats, items: [{ code: 'P01', qty: 1 }], payment: 'cash' });
  r = await order(a);
  assert.equal(r.status, 400);
  assert.equal(r.body.code, 'seat_off');
  const c = `${r0.row}${r0.from + 2}`;
  assert.equal((await order(c, [c, b])).body.code, 'seat_off'); // kumpulan termasuk kerusi rosak
  // Buka semula b lebih awal
  r = await admin('DELETE', `/api/admin/seat-off/D3/${b}`);
  assert.equal(r.body.list.length, 1);
  assert.ok((await order(b)).body.id);
  // Tanpa had masa: kekal sehingga dibuka
  await admin('POST', '/api/admin/seat-off', { hall: 'D3', seats: c, until: null });
  assert.equal((await admin('GET', '/api/admin/seat-off')).body.list.find((x) => x.seat === c).until, null);
  assert.equal((await order(c)).body.code, 'seat_off');
  // Tamat tempoh: kerusi a dibuka sendiri
  env.db.prepare("UPDATE seat_off SET until = ? WHERE seat = ?").run(NOW.getTime() - 1000, a);
  assert.ok((await order(a)).body.id);
  // Penonton biasa tidak boleh guna API admin
  assert.equal((await env.client()('POST', '/api/admin/seat-off', { hall: 'D3', seats: a })).status, 401);
});

test('admin tambah staff dengan PIN sendiri, tukar PIN tamatkan sesi, tutup daftar sendiri', async (t) => {
  const env = await setup();
  t.after(env.close);
  const admin = env.client();
  await login(admin, 'admin', '9999');
  assert.equal((await admin('POST', '/api/admin/staff', { name: 'Siti', role: 'kitchen', pin: '4321' })).body.code, 'locked');
  const rec = await adminUnlock(admin);
  // Satu kunci untuk semua: pelan dewan juga terbuka.
  assert.equal((await admin('GET', '/api/admin/lock')).body.open, true);
  // Tiada PIN / PIN sama dengan PIN bersama / peranan salah ditolak.
  assert.equal((await admin('POST', '/api/admin/staff', { name: 'Siti', role: 'kitchen' })).status, 400);
  assert.equal((await admin('POST', '/api/admin/staff', { name: 'Siti', role: 'kitchen', pin: '12' })).status, 400);
  assert.equal((await admin('POST', '/api/admin/staff', { name: 'Siti', role: 'kitchen', pin: '1111' })).status, 400);
  assert.equal((await admin('POST', '/api/admin/staff', { name: 'Siti', role: 'admin', pin: '4321' })).status, 400);
  let r = await admin('POST', '/api/admin/staff', { name: '  Siti  ', role: 'kitchen', pin: '4321', phone: '012', shift: 'Malam' });
  assert.equal(r.status, 200);
  assert.equal(r.body.name, 'Siti');
  assert.equal(r.body.has_pin, 1);
  const id = r.body.id;
  assert.equal((await admin('POST', '/api/admin/staff', { name: 'siti', role: 'runner', pin: '5555' })).status, 409);
  // Senarai staff tidak bocorkan hash PIN.
  const ov = (await admin('GET', '/api/admin/overview')).body;
  const row = ov.staff.find((s) => s.id === id);
  assert.equal(row.has_pin, 1);
  assert.equal(row.pin_hash, undefined);

  // Staff yang ada PIN sendiri tidak boleh guna PIN bersama.
  const s = env.client();
  assert.equal((await s('POST', '/api/auth/login', { role: 'kitchen', name: 'Siti', pin: '1111' })).status, 401);
  r = await s('POST', '/api/auth/login', { role: 'runner', name: 'siti', pin: '4321' });
  assert.equal(r.status, 200);
  assert.equal(r.body.name, 'Siti');
  assert.equal((await s('GET', '/api/staff/orders')).status, 200);

  // Tukar PIN: sesi lama tamat, PIN lama tidak sah lagi.
  r = await admin('PUT', `/api/admin/staff/${id}`, { name: 'Siti Aminah', role: 'kitchen', pin: '8642' });
  assert.equal(r.status, 200);
  assert.equal(r.body.name, 'Siti Aminah');
  assert.equal((await s('GET', '/api/staff/orders')).status, 401);
  assert.equal((await s('POST', '/api/auth/login', { role: 'kitchen', name: 'Siti Aminah', pin: '4321' })).status, 401);
  assert.equal((await s('POST', '/api/auth/login', { role: 'kitchen', name: 'Siti Aminah', pin: '8642' })).status, 200);
  // Sunting tanpa PIN: PIN kekal, sesi tidak tamat.
  r = await admin('PUT', `/api/admin/staff/${id}`, { name: 'Siti Aminah', role: 'kitchen', shift: 'Pagi' });
  assert.equal(r.body.shift, 'Pagi');
  assert.equal((await s('GET', '/api/staff/orders')).status, 200);
  // Nyahaktif: sesi terus tamat.
  await admin('POST', `/api/admin/staff/${id}/active`, { active: false });
  assert.equal((await s('GET', '/api/staff/orders')).status, 401);
  await admin('POST', `/api/admin/staff/${id}/active`, { active: true });
  // Buang PIN sendiri: guna semula PIN bersama.
  r = await admin('PUT', `/api/admin/staff/${id}`, { name: 'Siti Aminah', role: 'kitchen', clearPin: true });
  assert.equal(r.body.has_pin, 0);
  assert.equal((await env.client()('POST', '/api/auth/login', { role: 'kitchen', name: 'Siti Aminah', pin: '1111' })).status, 200);

  // Tutup daftar sendiri: nama baru ditolak, nama sedia ada masih boleh.
  await admin('PUT', '/api/admin/settings', { staff_signup: 0 });
  r = await env.client()('POST', '/api/auth/login', { role: 'runner', name: 'Orang Baru', pin: '1111' });
  assert.equal(r.status, 403);
  assert.equal(r.body.code, 'no_staff');
  assert.equal((await env.client()('POST', '/api/auth/login', { role: 'kitchen', name: 'Siti Aminah', pin: '1111' })).status, 200);

  // Kunci semula: sunting staff ditolak lagi.
  await admin('POST', '/api/admin/lock');
  assert.equal((await admin('PUT', `/api/admin/staff/${id}`, { name: 'Siti Aminah', role: 'kitchen', pin: '8642' })).body.code, 'locked');
  assert.equal((await admin('POST', '/api/admin/unlock', { pin: '9999', code: rec[1] })).status, 200);
  // Log masuk dengan PIN sahaja (tanpa nama): sistem kenal staff dari PIN.
  await admin('PUT', `/api/admin/staff/${id}`, { name: 'Siti Aminah', role: 'kitchen', pin: '8642' });
  r = await env.client()('POST', '/api/auth/login', { role: 'kitchen', pin: '8642' });
  assert.equal(r.status, 200);
  assert.equal(r.body.name, 'Siti Aminah');
  // PIN mesti unik.
  r = await admin('POST', '/api/admin/staff', { name: 'Ali', role: 'runner', pin: '8642' });
  assert.equal(r.status, 409);
  assert.equal(r.body.code, 'pin_taken');
  const ali = (await admin('POST', '/api/admin/staff', { name: 'Ali', role: 'runner', pin: '97531' })).body;
  assert.equal((await admin('PUT', `/api/admin/staff/${ali.id}`, { name: 'Ali', role: 'runner', pin: '8642' })).body.code, 'pin_taken');
  r = await env.client()('POST', '/api/auth/login', { role: 'kitchen', pin: '97531' });
  assert.equal(r.body.name, 'Ali');
  // PIN bersama tanpa nama: pelayan minta nama.
  r = await env.client()('POST', '/api/auth/login', { role: 'kitchen', pin: '1111' });
  assert.equal(r.status, 400);
  assert.equal(r.body.code, 'need_name');
  // Staff lama (pin_hash sahaja, sebelum pin_key) masih boleh log masuk dengan PIN sahaja.
  env.db.prepare("UPDATE staff SET pin_key = '' WHERE id = ?").run(ali.id);
  assert.equal((await env.client()('POST', '/api/auth/login', { role: 'runner', pin: '97531' })).body.name, 'Ali');
  assert.notEqual(env.db.prepare('SELECT pin_key FROM staff WHERE id = ?').get(ali.id).pin_key, '');

  // Had cubaan PIN salah: 10 setiap 15 minit bagi satu alamat.
  const x = env.client();
  let tries = 0;
  while ((await x('POST', '/api/auth/login', { role: 'kitchen', pin: '0000' })).status === 401) tries++;
  assert.ok(tries <= 10, String(tries));
  assert.equal((await x('POST', '/api/auth/login', { role: 'kitchen', pin: '8642' })).status, 429);
});

test('elak pesanan palsu: 10 minit selepas pesanan pertama sahaja boleh pesan lagi, kemudian perlu imbas semula', async (t) => {
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'sp-'));
  const db = openDb(':memory:');
  let clock = new Date(NOW.getTime());
  const { server } = createApp({ db, dataDir, adminPin: '9999', staffPin: '1111', sessionSecret: 'test', now: () => clock });
  await new Promise((r) => server.listen(0, r));
  t.after(() => new Promise((r) => server.close(r)));
  const base = `http://127.0.0.1:${server.address().port}`;
  const { importWorkbook } = require('../server/importExcel');
  await importWorkbook(db, fs.readFileSync(path.join(__dirname, '..', 'setup', 'Setup_Wayang.xlsx')));
  saveSettings(db, { open_minutes: 0, close_minutes: 0, use_schedule: 0, scan_pass_minutes: 180, device_active_limit: 0, one_order_per_seat: 0 });
  let cookie = '';
  const call = async (method, url, body) => {
    const res = await fetch(base + url, { method, redirect: 'manual', headers: { cookie, 'content-type': 'application/json' }, body: body && JSON.stringify(body) });
    const set = res.headers.getSetCookie();
    if (set.length) cookie = set.map((c) => c.split(';')[0]).join('; ');
    return { status: res.status, body: await res.json().catch(() => null) };
  };
  const min = (n) => { clock = new Date(clock.getTime() + n * 60000); };
  await call('GET', `/?k=${getScanKey(db)}`);
  let p = (await call('GET', '/api/public/pass')).body;
  assert.equal(p.ok, true);
  assert.equal(p.reorder_until, null); // belum pesan: had biasa (180 minit)
  assert.equal(p.window_minutes, 10);
  const sh = (await call('GET', '/api/public/showings')).body[0];
  const item = (await call('GET', '/api/public/menu')).body.items.find((m) => !m.options.length);
  const order = (n) => call('POST', '/api/public/orders', { showingId: sh.id, seat: `${sh.rows[2].row}${n}`, items: [{ code: item.code, qty: 1 }], payment: 'cash' });

  min(20); // lama memilih sebelum pesan pertama: tidak dikira
  const o1 = await order(3);
  assert.equal(o1.status, 201, JSON.stringify(o1.body));
  p = (await call('GET', '/api/public/pass')).body;
  assert.equal(p.reorder_until, clock.getTime() + 10 * 60000);
  assert.equal(p.expires_at, p.reorder_until);
  const cap = p.reorder_until;

  min(6);
  assert.equal((await order(4)).status, 201); // dalam 10 minit: boleh
  await call('POST', '/api/public/pass/touch', {});
  assert.equal((await call('GET', '/api/public/pass')).body.expires_at, cap); // pesanan kedua / aktiviti tidak memanjangkan

  min(5); // 11 minit selepas pesanan pertama
  assert.equal((await call('GET', '/api/public/pass')).body.ok, false);
  let r = await order(5);
  assert.equal(r.status, 403);
  assert.equal(r.body.code, 'scan_required');
  // Pesan lagi & tambah item dengan token pesanan juga ditolak.
  r = await call('POST', '/api/public/orders', { parent: { id: o1.body.id, t: o1.body.token }, items: [{ code: item.code, qty: 1 }], payment: 'cash' });
  assert.equal(r.body.code, 'scan_required');
  r = await call('POST', `/api/public/orders/${o1.body.id}/add`, { t: o1.body.token, items: [{ code: item.code, qty: 1 }] });
  assert.equal(r.body.code, 'scan_required');
  // Sejarah pesanan masih boleh dibaca.
  assert.equal((await call('GET', `/api/public/orders/${o1.body.id}?t=${o1.body.token}`)).status, 200);
  assert.equal((await call('POST', '/api/public/my-orders', { orders: [{ id: o1.body.id, t: o1.body.token }] })).body.orders.length >= 2, true);

  // Imbas semula: boleh pesan, tempoh 10 minit bermula semula dari pesanan itu.
  await call('GET', `/?k=${getScanKey(db)}`);
  p = (await call('GET', '/api/public/pass')).body;
  assert.equal(p.ok, true);
  assert.equal(p.reorder_until, null);
  assert.equal((await order(5)).status, 201);
  assert.equal((await call('GET', '/api/public/pass')).body.reorder_until, clock.getTime() + 10 * 60000);

  // 0 = tiada had tambahan.
  saveSettings(db, { reorder_window_minutes: 0 });
  await call('GET', `/?k=${getScanKey(db)}`);
  assert.equal((await order(6)).status, 201);
  min(30);
  assert.equal((await order(7)).status, 201);
});

test('padanan bayaran: senarai ikut cara bayar, tanda sepadan, CSV', async (t) => {
  const env = await setup();
  t.after(env.close);
  const admin = env.client();
  await login(admin, 'admin', '9999');
  await admin('POST', '/api/admin/import', fs.readFileSync(path.join(__dirname, '..', 'Template_Setup_Wayang.xlsx')), true);
  const s3 = (await env.client()('GET', '/api/public/showings')).body.find((s) => s.hall_code === 'D3');
  const staff = env.client();
  await staff('POST', '/api/auth/login', { role: 'runner', name: 'Amir', pin: '1111' });
  const done = async (seat, chosen, paid) => {
    const g = env.client();
    const c0 = (await g('POST', '/api/public/orders', { showingId: s3.id, seat, items: [{ code: 'P01', qty: 1 }], payment: chosen })).body;
    const o = (await g('GET', `/api/public/orders/${c0.id}?t=${c0.token}`)).body;
    for (let i = 0; i < 3; i++) await staff('POST', `/api/staff/orders/${o.id}/advance`, {});
    assert.equal((await staff('POST', `/api/staff/orders/${o.id}/deliver`, { method: paid })).status, 200);
    return o;
  };
  const a = await done('A2', 'qr', 'qr');
  const b = await done('C5', 'cash', 'cash');
  const c = await done('F12', 'cash', 'qr'); // penonton pilih tunai tetapi bayar DuitNow
  await env.client()('POST', '/api/public/orders', { showingId: s3.id, seat: 'G3', items: [{ code: 'P01', qty: 1 }], payment: 'qr' }); // belum dibayar: tidak masuk
  const date = require('../server/logic').localDateString(NOW);
  let r = (await admin('GET', `/api/admin/reconcile?date=${date}`)).body;
  assert.equal(r.rows.length, 3);
  assert.equal(r.totals.qr.count, 2);
  assert.equal(r.totals.cash.count, 1);
  assert.equal(r.totals.qr.cents, a.total_cents + c.total_cents);
  assert.equal(r.switched, 1);
  assert.equal(r.unchecked, 3);
  assert.equal(r.by_staff[0].name, 'Amir');
  assert.equal(r.rows.find((x) => x.id === c.id).switched, true);
  // Tanda semua DuitNow sepadan, kemudian buang tanda satu.
  assert.equal((await admin('POST', '/api/admin/reconcile', { date, method: 'qr' })).body.changed, 2);
  r = (await admin('GET', `/api/admin/reconcile?date=${date}`)).body;
  assert.equal(r.totals.qr.checked_count, 2);
  assert.equal(r.rows.find((x) => x.id === a.id).recon_by, 'Admin');
  await admin('POST', '/api/admin/reconcile', { ids: [a.id], ok: false });
  await admin('POST', '/api/admin/reconcile', { ids: [b.id] });
  r = (await admin('GET', `/api/admin/reconcile?date=${date}`)).body;
  assert.equal(r.totals.qr.checked_count, 1);
  assert.equal(r.totals.cash.checked_count, 1);
  const csv = await admin('GET', `/api/admin/reconcile.csv?date=${date}`);
  assert.match(csv.headers.get('content-type'), /text\/csv/);
  assert.match(csv.text, /Pesanan.*Cara bayar/);
  assert.equal(csv.text.trim().split('\r\n').length, 4);
  // Staff tidak boleh akses.
  assert.equal((await staff('GET', `/api/admin/reconcile?date=${date}`)).status, 403);
});

test('soket payment gateway: lalai manual, penyedia palsu buat bil dan webhook tanda dibayar', async (t) => {
  // Tanpa gateway: butang bayar online ditolak.
  const env0 = await setup();
  t.after(env0.close);
  assert.equal((await env0.client()('GET', '/api/public/pay-info')).body.online, false);

  const crypto = require('crypto');
  const SECRET = 'rahsia-ujian';
  require('../server/payments').register({
    name: 'ujian',
    online: true,
    async create(order) { return { url: `https://gateway.contoh/bayar/${order.number}`, ref: `REF-${order.id}` }; },
    verify(req, raw) {
      const sig = crypto.createHmac('sha256', SECRET).update(raw).digest('hex');
      if (req.get('x-signature') !== sig) return null;
      const b = JSON.parse(raw.toString());
      return { ref: b.ref, paid: b.status === 'paid', amount_cents: b.amount };
    },
  });
  const env = await setup({ paymentProvider: 'ujian' });
  t.after(env.close);
  const admin = env.client();
  await login(admin, 'admin', '9999');
  await admin('POST', '/api/admin/import', fs.readFileSync(path.join(__dirname, '..', 'Template_Setup_Wayang.xlsx')), true);
  const s3 = (await env.client()('GET', '/api/public/showings')).body.find((s) => s.hall_code === 'D3');
  const fan = env.client();
  assert.equal((await fan('GET', '/api/public/pay-info')).body.online, true);
  const o0 = (await fan('POST', '/api/public/orders', { showingId: s3.id, seat: 'A2', items: [{ code: 'P01', qty: 1 }], payment: 'qr' })).body;
  const o = { ...(await fan('GET', `/api/public/orders/${o0.id}?t=${o0.token}`)).body, token: o0.token };
  assert.equal((await fan('POST', `/api/public/orders/${o.id}/pay`, { t: 'salah' })).status, 404);
  const pay = await fan('POST', `/api/public/orders/${o.id}/pay`, { t: o.token });
  assert.equal(pay.body.url, `https://gateway.contoh/bayar/${o.number}`);

  const hook = (body, sig) => fetch(`${env.base}/api/pay/webhook/ujian`, { method: 'POST', headers: { 'content-type': 'application/json', 'x-signature': sig }, body });
  const send = (obj, good = true) => { const raw = JSON.stringify(obj); return hook(raw, good ? crypto.createHmac('sha256', SECRET).update(raw).digest('hex') : 'palsu'); };
  assert.equal((await send({ ref: `REF-${o.id}`, status: 'paid', amount: o.total_cents }, false)).status, 400); // tandatangan palsu
  assert.equal((await send({ ref: `REF-${o.id}`, status: 'paid', amount: o.total_cents - 1 })).status, 400); // jumlah salah
  assert.equal((await send({ ref: 'REF-x', status: 'paid', amount: o.total_cents })).status, 400);
  assert.equal((await fetch(`${env.base}/api/pay/webhook/lain`, { method: 'POST' })).status, 404);
  let v = (await fan('GET', `/api/public/orders/${o.id}?t=${o.token}`)).body;
  assert.equal(v.paid, false);
  assert.equal((await send({ ref: `REF-${o.id}`, status: 'paid', amount: o.total_cents })).status, 200);
  assert.equal((await send({ ref: `REF-${o.id}`, status: 'paid', amount: o.total_cents })).status, 200); // idempoten
  v = (await fan('GET', `/api/public/orders/${o.id}?t=${o.token}`)).body;
  assert.equal(v.paid, true);
  assert.equal(v.paid_method, 'online');
  assert.equal((await fan('POST', `/api/public/orders/${o.id}/pay`, { t: o.token })).body.code, 'paid');

  // Staff hantar: cara bayar online kekal walaupun butang kutip dihantar.
  const staff = env.client();
  await staff('POST', '/api/auth/login', { role: 'runner', name: 'Amir', pin: '1111' });
  for (let i = 0; i < 3; i++) await staff('POST', `/api/staff/orders/${o.id}/advance`, {});
  assert.equal((await staff('POST', `/api/staff/orders/${o.id}/deliver`, {})).status, 200);
  const date = require('../server/logic').localDateString(NOW);
  const r = (await admin('GET', `/api/admin/reconcile?date=${date}`)).body;
  assert.equal(r.rows[0].method, 'online');
  assert.equal(r.rows[0].ref, `REF-${o.id}`);
  assert.equal(r.rows[0].switched, false);
});

test('admin padam staff: tanpa sejarah dipadam terus, ada sejarah disembunyikan, sedang hantar ditolak', async (t) => {
  const env = await setup();
  t.after(env.close);
  const admin = env.client();
  await login(admin, 'admin', '9999');
  await admin('POST', '/api/admin/import', fs.readFileSync(path.join(__dirname, '..', 'Template_Setup_Wayang.xlsx')), true);
  const add = (name, pin = '4321') => admin('POST', '/api/admin/staff', { name, role: 'runner', pin });
  assert.equal((await add('Baru')).body.code, 'locked');
  await adminUnlock(admin);
  const baru = (await add('Baru', '5678')).body;
  const amir = (await add('Amir')).body;
  // Tiada sejarah: dipadam terus.
  let r = await admin('DELETE', `/api/admin/staff/${baru.id}`);
  assert.equal(r.body.mode, 'deleted');
  assert.equal(env.db.prepare('SELECT COUNT(*) n FROM staff WHERE id = ?').get(baru.id).n, 0);

  // Amir pegang pesanan dalam perjalanan: tidak boleh padam.
  const s3 = (await env.client()('GET', '/api/public/showings')).body.find((s) => s.hall_code === 'D3');
  const o = (await env.client()('POST', '/api/public/orders', { showingId: s3.id, seat: 'A2', items: [{ code: 'P01', qty: 1 }], payment: 'cash' })).body;
  const s = env.client();
  await s('POST', '/api/auth/login', { role: 'runner', name: 'Amir', pin: '4321' });
  for (let i = 0; i < 3; i++) await s('POST', `/api/staff/orders/${o.id}/advance`, {});
  r = await admin('DELETE', `/api/admin/staff/${amir.id}`);
  assert.equal(r.status, 409);
  assert.equal(r.body.code, 'busy');
  await s('POST', `/api/staff/orders/${o.id}/deliver`, { method: 'cash' });

  // Ada sejarah: disembunyikan, sesi tamat, laporan lama masih tunjuk nama, nama asal boleh diguna semula.
  r = await admin('DELETE', `/api/admin/staff/${amir.id}`);
  assert.equal(r.body.mode, 'archived');
  assert.equal((await s('GET', '/api/staff/orders')).status, 401);
  assert.equal((await env.client()('POST', '/api/auth/login', { role: 'runner', name: 'Amir', pin: '4321' })).status, 401);
  const ov = (await admin('GET', '/api/admin/overview')).body;
  assert.ok(!ov.staff.some((x) => x.id === amir.id));
  const date = require('../server/logic').localDateString(NOW);
  assert.equal((await admin('GET', `/api/admin/reconcile?date=${date}`)).body.rows[0].collector, 'Amir (dipadam)');
  assert.equal((await add('Amir', '4321')).status, 200); // nama dan PIN lama boleh diguna semula
  assert.equal((await admin('DELETE', `/api/admin/staff/${amir.id}`)).status, 404);
  // Admin tidak boleh dipadam di sini.
  const adm = env.db.prepare("INSERT INTO staff (name, role) VALUES ('Boss', 'admin')").run().lastInsertRowid;
  assert.equal((await admin('DELETE', `/api/admin/staff/${adm}`)).status, 400);
});

test('kesihatan: /api/health awam ringkas, butiran hanya tempatan dengan kunci, kesan pesanan tersangkut dan cubaan PIN', async (t) => {
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'sp-h-'));
  const env = await setup({ dataDir });
  t.after(env.close);
  const c = env.client();
  let r = await c('GET', '/api/health');
  assert.deepEqual(r.body, { ok: true });
  const key = fs.readFileSync(path.join(dataDir, 'health.key'), 'utf8').trim();
  assert.ok(key.length >= 32);
  const detail = (headers) => fetch(env.base + '/api/health/detail', { headers }).then(async (x) => ({ status: x.status, body: await x.json() }));
  assert.equal((await detail({})).status, 404);
  assert.equal((await detail({ 'x-health-key': 'salah'.padEnd(key.length, 'x') })).status, 404);
  assert.equal((await detail({ 'x-health-key': key, 'x-forwarded-for': '1.2.3.4' })).status, 404); // melalui Caddy
  r = await detail({ 'x-health-key': key });
  assert.equal(r.status, 200);
  assert.equal(r.body.ok, true);
  assert.deepEqual(r.body.issues, []);

  // Pesanan baru tidak disentuh 5 minit + tiada skrin staff terbuka.
  const admin = env.client();
  await login(admin, 'admin', '9999');
  await admin('POST', '/api/admin/import', fs.readFileSync(path.join(__dirname, '..', 'Template_Setup_Wayang.xlsx')), true);
  const s3 = (await c('GET', '/api/public/showings')).body.find((s) => s.hall_code === 'D3');
  const o = (await c('POST', '/api/public/orders', { showingId: s3.id, seat: 'A2', items: [{ code: 'P01', qty: 1 }], payment: 'cash' })).body;
  env.db.prepare('UPDATE orders SET created_at = ? WHERE id = ?').run(NOW.getTime() - 5 * 60000, o.id);
  // Cubaan PIN salah berulang.
  for (let i = 0; i < 10; i++) await env.client()('POST', '/api/auth/login', { role: 'runner', pin: '000000' });
  r = await detail({ 'x-health-key': key });
  assert.equal(r.body.ok, false);
  const keys = r.body.issues.map((i) => i.key).sort();
  assert.deepEqual(keys, ['login', 'nostaff', 'stuck']);
  assert.match(r.body.issues.find((i) => i.key === 'stuck').text, /D3 A2/);
  assert.match(r.body.summary, /Pesanan: 1/);

  // Laporan penutupan: hari operasi terakhir yang sudah tutup (tutup 01:00 → 13 Dis sudah tutup pada 20:50 14 Dis).
  assert.deepEqual(r.body.closing, { date: '2026-12-13', ready: true, active: 0 });
  const get = (u) => fetch(env.base + u, { headers: { 'x-health-key': key } });
  assert.equal((await fetch(env.base + '/api/health/closing.pdf')).status, 404); // tanpa kunci
  const txt = await (await get('/api/health/closing?date=2026-12-14')).json();
  assert.match(txt.text, /Laporan penutupan/);
  assert.match(txt.text, /Isnin, 14 Disember 2026 \(10:00 – 01:00\)/);
  assert.match(txt.text, /0 sampai · 0 batal · 1 belum selesai/);
  const pdf = Buffer.from(await (await get('/api/health/closing.pdf?date=2026-12-14')).arrayBuffer());
  assert.equal(pdf.subarray(0, 5).toString(), '%PDF-');
  assert.match((await (await get('/api/health/closing?date=2026-12-13')).json()).text, /Tiada pesanan/);
});

test('notifikasi popup staff: langgan, pesanan baru / panggil / peringatan dihantar, endpoint palsu ditolak, staff nyahaktif dibuang', async (t) => {
  const sent = [];
  let clock = NOW.getTime();
  const env = await setup({ now: () => new Date(clock), pushSender: async (sub, payload) => { sent.push({ ep: sub.endpoint, msg: JSON.parse(payload) }); } });
  t.after(env.close);
  const admin = env.client();
  await login(admin, 'admin', '9999');
  await admin('POST', '/api/admin/import', fs.readFileSync(path.join(__dirname, '..', 'Template_Setup_Wayang.xlsx')), true);
  const s = env.client();
  assert.equal((await s('GET', '/api/staff/push')).status, 401);
  const st = await s('POST', '/api/auth/login', { role: 'kitchen', name: 'Ali', pin: '1111' });
  assert.equal(st.status, 200);
  const k = (await s('GET', '/api/staff/push')).body;
  assert.ok(k.key.length > 40);
  const keys = { p256dh: 'B'.repeat(87), auth: 'A'.repeat(22) };
  // Endpoint bukan perkhidmatan push sebenar ditolak (elak server dipaksa hantar ke mana-mana).
  assert.equal((await s('POST', '/api/staff/push', { subscription: { endpoint: 'https://evil.example.com/x', keys } })).status, 400);
  assert.equal((await s('POST', '/api/staff/push', { subscription: { endpoint: 'http://fcm.googleapis.com/fcm/send/x', keys } })).status, 400);
  const ep = 'https://fcm.googleapis.com/fcm/send/abc123';
  let r = await s('POST', '/api/staff/push', { subscription: { endpoint: ep, keys }, test: true });
  assert.equal(r.status, 200);
  assert.equal(r.body.devices, 1);
  assert.equal(sent.pop().msg.tag, 'test');

  // Pesanan baru → popup.
  const c = env.client();
  const s3 = (await c('GET', '/api/public/showings')).body.find((x) => x.hall_code === 'D3');
  const o = (await c('POST', '/api/public/orders', { showingId: s3.id, seat: 'A2', items: [{ code: 'P01', qty: 2 }], payment: 'cash', name: 'Amin' })).body;
  await new Promise((res) => setTimeout(res, 50));
  const m = sent.pop().msg;
  assert.match(m.title, /Pesanan baru #A\d+/);
  assert.match(m.body, /A2 · 2 item · RM\d+\.\d\d · Tunai · Amin/);
  assert.equal(m.url, '/dapur');

  // Penonton panggil candy bar → popup.
  clock += 4 * 60000;
  await c('POST', `/api/public/orders/${o.id}/nudge`, { t: o.token });
  await new Promise((res) => setTimeout(res, 50));
  assert.match(sent.pop().msg.title, /panggil candy bar/);

  // Berhenti langgan.
  r = await s('POST', '/api/staff/push/off', { endpoint: ep });
  assert.equal(r.body.devices, 0);
  // Langgan semula, kemudian admin nyahaktifkan staff itu → langganan peranti dibuang.
  await s('POST', '/api/staff/push', { subscription: { endpoint: ep, keys } });
  const ali = env.db.prepare("SELECT id FROM staff WHERE name = 'Ali'").get();
  r = await admin('POST', `/api/admin/staff/${ali.id}/active`, { active: false });
  assert.equal(env.db.prepare('SELECT COUNT(*) n FROM push_subs').get().n, 0);
});
