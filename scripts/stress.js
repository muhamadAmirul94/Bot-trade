#!/usr/bin/env node
// Ujian stres: ramai penonton pesan serentak, dapur masak, runner hantar.
//
//   npm run stress                         (300 pesanan dalam 60 saat, server ujian sendiri)
//   npm run stress -- --order 1000 --masa 120 --dapur 3 --runner 6
//   npm run stress -- --kilat --order 1000  (had kemampuan server: tiada had dapur, semua serentak)
//
// Secara lalai skrip ini jalankan server ujian dalam folder sementara, jadi data sebenar tidak disentuh.
// Untuk uji server sebenar (cth. sebelum buka): --url https://justscan.my --sungguh, dan STAFF_PIN=xxxx.
// Pesanan ujian akan masuk ke sistem sebenar: buat backup dahulu, dan pulihkan selepas ujian.
process.env.TZ = process.env.TZ || 'Asia/Kuala_Lumpur';

const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawn } = require('child_process');
// WebSocket Node tidak hantar kuki sendiri: suntik kuki sesi staff semasa sambungan dibuat.
let nextCookie = '';
const NativeWS = globalThis.WebSocket;
globalThis.WebSocket = class extends NativeWS {
  constructor(url, protocols) { super(url, nextCookie ? { protocols, headers: { cookie: nextCookie } } : protocols); }
};
// (Mesti sebelum klien socket.io dimuat kerana ia simpan rujukan WebSocket.)
// Klien socket.io yang sama dengan halaman (dibundel dalam pakej socket.io).
const io = require(path.join(path.dirname(require.resolve('socket.io')), '..', 'client-dist', 'socket.io.js'));

// ---------- pilihan ----------
const argv = process.argv.slice(2);
const opt = (name, def) => {
  const i = argv.indexOf(`--${name}`);
  if (i < 0) return def;
  const v = argv[i + 1];
  return v === undefined || v.startsWith('--') ? true : v;
};
const range = (s) => { const [a, b] = String(s).split('-').map(Number); return [a, Number.isFinite(b) ? b : a]; };
const KILAT = !!opt('kilat', false);
const N = Number(opt('order', KILAT ? 1000 : 300));
const SPREAD = Number(opt('masa', KILAT ? 0 : 60)); // saat: tempoh penonton datang
const KITCHEN = Number(opt('dapur', KILAT ? 6 : 2)); // bilangan staff dapur
const PARALLEL = Number(opt('serentak-masak', 4)); // pesanan dimasak serentak setiap staff dapur
const RUNNERS = Number(opt('runner', KILAT ? 10 : 4));
const SCREENS = Number(opt('skrin', 4)); // skrin dapur/runner lain yang hanya memaparkan
const COOK = range(opt('masak', KILAT ? '0' : '20-40')); // saat untuk sediakan satu pesanan
const WALK = range(opt('hantar', KILAT ? '0' : '15-30')); // saat untuk hantar ke kerusi
const PICK = range(opt('pilih', KILAT ? '0' : '20-60')); // saat penonton pilih kerusi & menu (socket live)
const RETRY = Number(opt('cuba-semula', KILAT ? 0 : 3)); // kali penonton cuba lagi bila dapur penuh
const RETRY_WAIT = Number(opt('tunggu', 20)); // saat sebelum cuba lagi
const LIMIT = opt('had-dapur', KILAT ? '0' : '') ; // had pesanan serentak di dapur ('' = ikut tetapan, 0 = tiada had)
const URL_ARG = opt('url', '');
const SUNGGUH = !!opt('sungguh', false);
const STAFF_PIN = process.env.STAFF_PIN || '1111';

if (argv.includes('--help') || argv.includes('-h')) {
  console.log(fs.readFileSync(__filename, 'utf8').split('\n').slice(1, 10).map((l) => l.replace(/^\/\/ ?/, '')).join('\n'));
  console.log(`Pilihan: --order N  --masa SAAT  --dapur N  --serentak-masak N  --runner N  --skrin N
         --pilih 20-60  --masak 20-40  --hantar 15-30  --cuba-semula N  --tunggu SAAT  --had-dapur N (0 = tiada had)
         --kilat  --url URL --sungguh`);
  process.exit(0);
}

// ---------- alat ----------
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const rnd = (a, b) => a + Math.random() * (b - a);
const pick = (a) => a[Math.floor(Math.random() * a.length)];
const pct = (arr, p) => { if (!arr.length) return 0; const s = [...arr].sort((x, y) => x - y); return s[Math.min(s.length - 1, Math.floor((p / 100) * s.length))]; };
const fmtMs = (ms) => (ms >= 1000 ? `${(ms / 1000).toFixed(1)} s` : `${Math.round(ms)} ms`);
const fmtMin = (ms) => `${Math.floor(ms / 60000)}m ${String(Math.round((ms % 60000) / 1000)).padStart(2, '0')}s`;

let BASE = '';
const lat = {}; // endpoint -> [ms]
const httpErr = { network: 0, '5xx': 0, '4xx_lain': 0 };
const errSamples = [];
function client() {
  let cookie = '';
  return async (method, url, body) => {
    const key = `${method} ${url.replace(/\/\d+(\/|\?|$)/, '/:id$1').replace(/\?.*$/, '')}`;
    const headers = {};
    if (cookie) headers.cookie = cookie;
    if (body !== undefined) headers['content-type'] = 'application/json';
    const t0 = performance.now();
    let res;
    try {
      res = await fetch(BASE + url, { method, headers, body: body === undefined ? undefined : JSON.stringify(body), signal: AbortSignal.timeout(30000) });
    } catch (e) {
      httpErr.network++;
      if (errSamples.length < 5) errSamples.push(`${key}: ${e.cause ? e.cause.code || e.cause.message : e.message}`);
      return { status: 0, body: null };
    }
    const text = await res.text();
    (lat[key] = lat[key] || []).push(performance.now() - t0);
    const set = res.headers.getSetCookie();
    if (set.length) cookie = set.map((c) => c.split(';')[0]).join('; ');
    if (res.status >= 500) { httpErr['5xx']++; if (errSamples.length < 5) errSamples.push(`${key}: ${res.status} ${text.slice(0, 100)}`); }
    let json = null;
    try { json = JSON.parse(text); } catch { /* bukan JSON */ }
    return { status: res.status, body: json, cookie: () => cookie };
  };
}
const sock = (cookie) => {
  nextCookie = cookie || '';
  const s = io(BASE, { transports: ['websocket'], forceNew: true, reconnection: true });
  s.io.on('reconnect_attempt', () => { nextCookie = cookie || ''; });
  nextCookie = '';
  return s;
};

// ---------- server ujian ----------
let child = null;
async function startLocalServer() {
  const { openDb, saveSettings } = require('../server/db');
  const { importWorkbook } = require('../server/importExcel');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'justscan-stres-'));
  const db = openDb(path.join(dir, 'app.db'));
  const src = ['setup/Setup_Wayang.xlsx', 'Template_Setup_Wayang.xlsx'].map((f) => path.join(__dirname, '..', f)).find((f) => fs.existsSync(f));
  const r = await importWorkbook(db, fs.readFileSync(src));
  // Buka 24 jam supaya ujian boleh jalan bila-bila masa.
  const s = { open_minutes: 0, close_minutes: 0, use_schedule: 0, scan_pass_minutes: 0, device_active_limit: 0 };
  if (LIMIT !== '') s.max_active_orders = Number(LIMIT) === 0 ? 100000 : Number(LIMIT);
  saveSettings(db, s);
  const limit = db.prepare("SELECT value FROM settings WHERE key = 'max_active_orders'").get().value;
  db.close();
  const port = 20000 + Math.floor(Math.random() * 20000);
  child = spawn(process.execPath, [path.join(__dirname, '..', 'server', 'index.js')], {
    env: { ...process.env, DATA_DIR: dir, PORT: String(port), ADMIN_PIN: '9999', STAFF_PIN, SESSION_SECRET: 'stres', BACKUP_KEEP_DAYS: '1' },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  let log = '';
  child.stdout.on('data', (d) => { log += d; });
  child.stderr.on('data', (d) => { log += d; });
  BASE = `http://127.0.0.1:${port}`;
  for (let i = 0; i < 100; i++) {
    try { if ((await fetch(`${BASE}/api/public/menu`)).ok) break; } catch { /* belum sedia */ }
    await sleep(100);
  }
  return { dir, counts: r.counts, limit, log: () => log };
}

// Guna CPU dan RAM server (Linux, server ujian sahaja).
const usage = { cpu: [], rss: [] };
function sampleUsage() {
  if (!child) return null;
  const tick = 100; // USER_HZ
  let last = null;
  return setInterval(() => {
    try {
      const st = fs.readFileSync(`/proc/${child.pid}/stat`, 'utf8').split(') ')[1].split(' ');
      const cpu = (Number(st[11]) + Number(st[12])) / tick;
      const rss = Number(/VmRSS:\s+(\d+)/.exec(fs.readFileSync(`/proc/${child.pid}/status`, 'utf8'))[1]) / 1024;
      const t = performance.now() / 1000;
      if (last) usage.cpu.push((100 * (cpu - last.cpu)) / (t - last.t));
      usage.rss.push(rss);
      last = { cpu, t };
    } catch { /* bukan Linux */ }
  }, 1000);
}

// ---------- penonton ----------
const pickStat = { events: 0, maxList: 0, maxBytes: 0, lag: [], seatEvents: 0, seatLag: [] };
const seatPosted = new Map(); // showing id -> masa pesanan terakhir (untuk ukur kelajuan 'kerusi diambil')
const stat = { ok: 0, gave_up: 0, rejected: {}, retries: 0, delivered: 0, e2e: [], placeTimes: [] };
const usedSeats = new Set();
let showings = [];
let seatsTotal = 0;
let menu = [];
const sockets = new Set();

function randomSeat(sh) {
  for (let i = 0; i < 50; i++) {
    const row = pick(sh.rows);
    const missing = new Set(String(row.missing || '').split(/[,\s]+/).filter(Boolean).map(Number));
    const num = Math.floor(rnd(row.from, row.to + 1));
    const seat = `${row.row}${num}`;
    if (missing.has(num) || usedSeats.has(`${sh.id}:${seat}`)) continue;
    usedSeats.add(`${sh.id}:${seat}`);
    return seat;
  }
  return null;
}

function randomItems() {
  const n = 1 + Math.floor(Math.random() * Math.min(3, menu.length));
  const chosen = [...menu].sort(() => Math.random() - 0.5).slice(0, n);
  return chosen.map((m) => ({
    code: m.code,
    qty: Math.random() < 0.8 ? 1 : 2,
    options: Object.fromEntries((m.options || []).map((g) => [g.name, pick(g.choices)])),
  }));
}

async function customer(i) {
  const api = client();
  await api('GET', '/api/public/showings');
  await api('GET', '/api/public/menu');
  // Dewan besar dapat lebih ramai penonton (ikut bilangan kerusi).
  let w = Math.random() * seatsTotal;
  const sh = showings.find((x) => (w -= x.seats) < 0) || showings[0];
  const seat = randomSeat(sh);
  if (!seat) { stat.rejected.kerusi_penuh = (stat.rejected.kerusi_penuh || 0) + 1; return; }
  const items = randomItems();
  const total = items.reduce((s, it) => s + menu.find((m) => m.code === it.code).price_cents * it.qty, 0);
  const payment = total > 8000 || Math.random() < 0.6 ? 'qr' : 'cash';
  // Penonton pilih kerusi & menu: socket live (pelan kerusi + panel 'sedang memilih' di skrin staff).
  const browse = rnd(...PICK) * 1000;
  const ps = sock();
  sockets.add(ps);
  ps.on('connect', () => { ps.emit('seats:watch', sh.id); ps.emit('picking', { showing: sh.id, seats: [], step: 'seat' }); });
  ps.on('seats', (m) => {
    pickStat.seatEvents++;
    const t = seatPosted.get(m.showing);
    if (t && Date.now() - t < 5000) pickStat.seatLag.push(Date.now() - t);
  });
  const steps = [
    { seats: [seat], step: 'seat' },
    { seats: [seat], step: 'menu', cart: items.slice(0, 1) },
    { seats: [seat], step: 'menu', cart: items },
    { seats: [seat], step: 'confirm', cart: items },
  ];
  for (const st of steps) {
    await sleep(browse / steps.length);
    if (ps.connected) ps.emit('picking', { showing: sh.id, ...st });
  }
  const t0 = Date.now();
  for (let attempt = 0; ; attempt++) {
    const r = await api('POST', '/api/public/orders', { showingId: sh.id, seat, items, payment, note: `UJIAN STRES #${i + 1}` });
    if (r.status === 201) {
      seatPosted.set(sh.id, Date.now());
      ps.close(); sockets.delete(ps);
      stat.ok++;
      stat.placeTimes.push(Date.now());
      await api('GET', `/api/public/orders/${r.body.id}?t=${r.body.token}`);
      return track(r.body, t0);
    }
    const code = (r.body && r.body.code) || `http_${r.status}`;
    if (code === 'busy' && attempt < RETRY) { stat.retries++; await sleep(RETRY_WAIT * 1000); continue; }
    stat.rejected[code] = (stat.rejected[code] || 0) + 1;
    if (code === 'busy') stat.gave_up++;
    ps.close(); sockets.delete(ps);
    return;
  }
}

// Penonton buka halaman jejak (socket) sehingga makanan sampai.
function track({ id, token }, t0) {
  return new Promise((resolve) => {
    const s = sock();
    sockets.add(s);
    const done = () => { s.close(); sockets.delete(s); resolve(); };
    s.on('connect', () => s.emit('watch', { id, t: token }));
    s.on('order', (o) => {
      if (o.status === 'delivered') { stat.delivered++; stat.e2e.push(Date.now() - t0); done(); }
      if (o.status === 'cancelled') done();
    });
    tracking.push(done);
  });
}
const tracking = [];

// ---------- staff ----------
const taken = new Set();
let staffStop = false;
let maxQueue = 0;
const queueSeries = [];

async function staffLogin(role, name) {
  const api = client();
  const r = await api('POST', '/api/auth/login', { role, name, pin: STAFF_PIN });
  if (r.status !== 200) throw new Error(`Log masuk ${role} gagal (${r.status}): ${r.body && r.body.error}. Semak STAFF_PIN.`);
  return { api, cookie: r.cookie() };
}

// Skrin staff sebenar: muat semula senarai setiap kali ada perubahan (seperti public/js/staff.js).
async function screen(role, i) {
  const { api, cookie } = await staffLogin(role, `Ujian Skrin ${i}`);
  let list = [];
  let busy = false, again = false;
  const refresh = async () => {
    if (busy) { again = true; return; }
    busy = true;
    const r = await api('GET', '/api/staff/orders');
    if (Array.isArray(r.body)) list = r.body;
    busy = false;
    if (again) { again = false; refresh(); }
  };
  const s = sock(cookie);
  sockets.add(s);
  s.on('orders:changed', refresh);
  s.on('picking', (l) => {
    if (!Array.isArray(l)) return;
    pickStat.events++;
    pickStat.maxList = Math.max(pickStat.maxList, l.length);
    pickStat.last = l.length;
    if (pickStat.events % 10 === 0) pickStat.maxBytes = Math.max(pickStat.maxBytes, JSON.stringify(l).length);
    const at = Math.max(0, ...l.map((e) => e.at || 0));
    // Ukur hanya bila ada isyarat baru (bukan bila penonton keluar dari senarai).
    if (at > (pickStat.lastAt || 0) && !URL_ARG) { pickStat.lastAt = at; pickStat.lag.push(Date.now() - at); }
  });
  s.on('connect', refresh);
  await refresh();
  return { api, list: () => list, refresh, close: () => { s.close(); sockets.delete(s); } };
}

async function kitchenWorker(i) {
  const scr = await screen('kitchen', `Dapur ${i}`);
  const cooking = new Set();
  while (!staffStop) {
    const free = PARALLEL - cooking.size;
    const next = scr.list().filter((o) => o.status === 'new' && !taken.has(o.id)).slice(0, free);
    for (const o of next) {
      taken.add(o.id);
      cooking.add(o.id);
      (async () => {
        const r = await scr.api('POST', `/api/staff/orders/${o.id}/advance`);
        if (r.status === 200) {
          await sleep(rnd(...COOK) * 1000);
          await scr.api('POST', `/api/staff/orders/${o.id}/advance`);
        }
        cooking.delete(o.id);
      })();
    }
    await sleep(next.length ? 50 : 300);
  }
  scr.close();
}

async function runnerWorker(i) {
  const scr = await screen('runner', `Runner ${i}`);
  while (!staffStop) {
    const o = scr.list().find((x) => x.status === 'ready' && !taken.has(`r${x.id}`));
    if (!o) { await sleep(300); continue; }
    taken.add(`r${o.id}`);
    const r = await scr.api('POST', `/api/staff/orders/${o.id}/advance`);
    if (r.status !== 200) continue;
    await sleep(rnd(...WALK) * 1000);
    await scr.api('POST', `/api/staff/orders/${o.id}/deliver`, { method: o.payment_method === 'cash' ? 'cash' : 'qr' });
  }
  scr.close();
}

// ---------- jalan ----------
(async () => {
  let local = null;
  if (URL_ARG) {
    if (!SUNGGUH) {
      console.error(`Ini akan masukkan ${N} pesanan SEBENAR ke ${URL_ARG}.\nBuat backup dahulu, kemudian tambah --sungguh untuk teruskan. Selepas ujian, pulihkan backup (pasang/linux/pulih.sh).`);
      process.exit(1);
    }
    BASE = URL_ARG.replace(/\/$/, '');
  } else {
    local = await startLocalServer();
  }

  const probe = client();
  showings = (await probe('GET', '/api/public/showings')).body || [];
  menu = ((await probe('GET', '/api/public/menu')).body || {}).items || [];
  if (!showings.length || !menu.length) {
    console.error('Tiada dewan dibuka atau menu kosong. Semak waktu operasi dan tetapan.');
    if (child) child.kill();
    process.exit(1);
  }
  for (const sh of showings) sh.seats = sh.rows.reduce((a, r) => a + (r.to - r.from + 1), 0);
  seatsTotal = showings.reduce((s, sh) => s + sh.seats, 0);

  console.log(`\n🎬 Ujian stres JustScan ${KILAT ? '(mod kilat: had kemampuan server)' : ''}`);
  console.log(`   Server     : ${local ? `ujian sendiri (data dalam ${local.dir})` : BASE}`);
  console.log(`   Dewan      : ${showings.length} dewan, ${seatsTotal} kerusi; menu ${menu.length} item`);
  console.log(`   Penonton   : ${N} pesanan dalam ${SPREAD} saat${RETRY ? `, cuba semula ${RETRY}x setiap ${RETRY_WAIT}s bila dapur penuh` : ''}`);
  console.log(`   Staff      : ${KITCHEN} dapur (×${PARALLEL} serentak, ${COOK.join('–')}s/pesanan), ${RUNNERS} runner (${WALK.join('–')}s/hantaran), ${SCREENS} skrin tambahan`);
  if (local) console.log(`   Had dapur  : ${Number(local.limit) >= 100000 ? 'tiada had' : `${local.limit} pesanan serentak`}`);
  console.log('');

  const timer = sampleUsage();
  const extra = [];
  for (let i = 0; i < SCREENS; i++) extra.push(await screen(i % 2 ? 'runner' : 'kitchen', i + 1));
  const workers = [
    ...Array.from({ length: KITCHEN }, (_, i) => kitchenWorker(i + 1)),
    ...Array.from({ length: RUNNERS }, (_, i) => runnerWorker(i + 1)),
  ];

  // Pantau barisan dapur dan cetak kemajuan.
  const tStart = Date.now();
  const mon = setInterval(() => {
    const l = extra[0] ? extra[0].list() : [];
    const q = l.filter((o) => ['new', 'preparing'].includes(o.status)).length;
    maxQueue = Math.max(maxQueue, q);
    queueSeries.push(q);
    const cpu = usage.cpu.length ? ` | CPU ${Math.round(usage.cpu[usage.cpu.length - 1])}%` : '';
    process.stdout.write(`\r   ${fmtMin(Date.now() - tStart)}  memilih ${pickStat.last || 0}  dihantar ${stat.ok}/${N}  ditolak ${Object.values(stat.rejected).reduce((a, b) => a + b, 0)}  dapur ${q}  sampai ${stat.delivered}  socket ${sockets.size}${cpu}      `);
  }, 1000);

  // Penonton datang secara rawak dalam tempoh SPREAD saat.
  const arrivals = Array.from({ length: N }, (_, i) => sleep(SPREAD ? rnd(0, SPREAD * 1000) : 0).then(() => customer(i)));
  await Promise.all(arrivals);
  const placedAt = Date.now();

  // Tunggu semua pesanan sampai (maksimum 15 minit).
  while (stat.delivered < stat.ok && Date.now() - placedAt < 15 * 60000) await sleep(500);
  staffStop = true;
  clearInterval(mon);
  if (timer) clearInterval(timer);
  tracking.forEach((d) => d());
  await Promise.all(workers);
  extra.forEach((s) => s.close());
  const elapsed = Date.now() - tStart;

  // ---------- laporan ----------
  const rejected = Object.entries(stat.rejected);
  const label = { busy: 'dapur penuh (selepas cuba semula)', duplicate: 'kerusi sudah ada pesanan', cash_limit: 'had tunai', kerusi_penuh: 'tiada kerusi kosong', closed: 'pesanan ditutup' };
  console.log('\n\n📊 KEPUTUSAN');
  console.log(`   Tempoh ujian        : ${fmtMin(elapsed)}`);
  console.log(`   Pesanan berjaya     : ${stat.ok} / ${N}  (${((100 * stat.ok) / N).toFixed(1)}%)`);
  if (stat.retries) console.log(`   Cuba semula (penuh) : ${stat.retries} kali`);
  for (const [k, v] of rejected) console.log(`   Ditolak             : ${v} × ${label[k] || k}`);
  console.log(`   Sampai ke kerusi    : ${stat.delivered} / ${stat.ok}`);
  if (stat.e2e.length) {
    console.log(`   Masa pesan → sampai : purata ${fmtMin(stat.e2e.reduce((a, b) => a + b, 0) / stat.e2e.length)}, 95% dalam ${fmtMin(pct(stat.e2e, 95))}, paling lama ${fmtMin(Math.max(...stat.e2e))}`);
  }
  if (stat.placeTimes.length > 1) {
    const secs = Math.max(1, (Math.max(...stat.placeTimes) - Math.min(...stat.placeTimes)) / 1000);
    console.log(`   Kadar pesanan masuk : ${(stat.ok / secs).toFixed(1)} pesanan/saat`);
  }
  console.log(`   Barisan dapur max   : ${maxQueue} pesanan`);
  console.log('\n👀 LIVE (pelan kerusi & panel "sedang memilih")');
  console.log(`   Paling ramai memilih serentak : ${pickStat.maxList} penonton (saiz senarai ke staff ${Math.round(pickStat.maxBytes / 1024)} KB)`);
  if (pickStat.lag.length) console.log(`   Kemas kini ke skrin staff     : ${pickStat.events} kali, median ${fmtMs(pct(pickStat.lag, 50))}, 95% ${fmtMs(pct(pickStat.lag, 95))}`);
  if (pickStat.seatLag.length) console.log(`   Kerusi diambil → pelan kelabu  : ${pickStat.seatEvents} kemas kini, median ${fmtMs(pct(pickStat.seatLag, 50))}, 95% ${fmtMs(pct(pickStat.seatLag, 95))}`);

  console.log('\n⏱️  MASA RESPON SERVER');
  console.log('   Endpoint                             bil.     median     95%       max');
  for (const [k, v] of Object.entries(lat).sort((a, b) => b[1].length - a[1].length)) {
    console.log(`   ${k.padEnd(36)} ${String(v.length).padStart(5)}  ${fmtMs(pct(v, 50)).padStart(9)} ${fmtMs(pct(v, 95)).padStart(9)} ${fmtMs(Math.max(...v)).padStart(9)}`);
  }
  console.log(`   Ralat rangkaian: ${httpErr.network}, ralat server (5xx): ${httpErr['5xx']}`);
  errSamples.forEach((e) => console.log(`     • ${e}`));
  if (usage.rss.length) {
    console.log(`   Server: CPU purata ${Math.round(usage.cpu.reduce((a, b) => a + b, 0) / Math.max(1, usage.cpu.length))}% (puncak ${Math.round(Math.max(0, ...usage.cpu))}% daripada 1 teras), RAM puncak ${Math.round(Math.max(...usage.rss))} MB`);
  }

  // Kesimpulan ringkas
  const all = Object.values(lat).flat();
  const p95 = pct(all, 95);
  const bad = httpErr.network + httpErr['5xx'];
  console.log('\n✅ KESIMPULAN');
  console.log(`   ${bad ? `⚠️  ${bad} permintaan gagal. Lihat ralat di atas.` : 'Tiada permintaan gagal.'}`);
  console.log(`   ${p95 < 300 ? 'Server laju' : p95 < 1000 ? 'Server boleh tahan tetapi mula perlahan' : '⚠️  Server perlahan'}: 95% permintaan siap dalam ${fmtMs(p95)}.`);
  if (stat.rejected.busy) {
    console.log(`   ⚠️  ${stat.rejected.busy} penonton tidak dapat pesan kerana dapur penuh. Tambah staff dapur, atau naikkan "Had pesanan serentak" di Admin › Tetapan jika dapur mampu.`);
  }
  if (local) {
    if (child) child.kill();
    fs.rmSync(local.dir, { recursive: true, force: true });
  }
  process.exit(bad ? 1 : 0);
})().catch((e) => {
  console.error('\n', e);
  if (child) child.kill();
  process.exit(1);
});
