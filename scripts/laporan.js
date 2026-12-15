// Jana laporan sistem (PDF) dengan gambar skrin sebenar, dua versi:
//   docs/Laporan_Sistem_JustScan.pdf (BM) dan docs/JustScan_System_Report_EN.pdf (English)
//
//   npm run laporan
//
// Perlu Playwright + Chromium (mesin pembangunan sahaja, bukan server). Skrip ini:
//   1. buka server sementara dengan data demo (pelan dewan TGV Taiping, pesanan contoh, staff contoh)
//   2. ambil gambar skrin penonton, staff dan admin
//   3. susun laporan HTML (ringkasan, ciri, keselamatan, teknikal, kemas kini terkini) dan cetak ke PDF A4.
// pasang.sh hantar PDF ini ke bot Telegram backup setiap kali ada kemas kini baru.
process.env.TZ = process.env.TZ || 'Asia/Kuala_Lumpur';

const fs = require('fs');
const os = require('os');
const path = require('path');
const crypto = require('crypto');
const { spawn, execSync } = require('child_process');

const ROOT = path.join(__dirname, '..');
const OUTS = {
  ms: { file: path.join(ROOT, 'docs', 'Laporan_Sistem_JustScan.pdf'), foot: 'JustScan · Laporan Sistem' },
  en: { file: path.join(ROOT, 'docs', 'JustScan_System_Report_EN.pdf'), foot: 'JustScan · System Report' },
};

let chromium, devices;
try { ({ chromium, devices } = require('playwright')); } catch {
  if (require.main === module) {
    console.error('Playwright tiada. Jalankan di mesin pembangunan: npm i -D playwright && npx playwright install chromium');
    process.exit(1);
  }
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const git = (cmd) => { try { return execSync(`git ${cmd}`, { cwd: ROOT, encoding: 'utf8' }).trim(); } catch { return ''; } };
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

async function demoServer() {
  const { openDb, saveSettings, getScanKey } = require('../server/db');
  const { importWorkbook } = require('../server/importExcel');
  const { hashPass } = require('../server/security');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'justscan-laporan-'));
  const db = openDb(path.join(dir, 'app.db'));
  await importWorkbook(db, fs.readFileSync(path.join(ROOT, 'setup', 'Setup_Wayang.xlsx')));
  saveSettings(db, { open_minutes: 0, close_minutes: 0, use_schedule: 0, scan_pass_minutes: 180, device_active_limit: 0, one_order_per_seat: 0 });
  // Staff contoh dengan PIN sendiri.
  const pepper = db.prepare("SELECT value FROM settings WHERE key = 'pin_pepper'").get().value;
  const key = (p) => crypto.createHmac('sha256', pepper).update(p).digest('hex');
  const st = db.prepare("INSERT INTO staff (name, role, phone, shift, active, pin_hash, pin_key) VALUES (?, ?, ?, ?, 1, ?, ?)");
  [['Aiman', 'kitchen', 'Malam', '481920'], ['Siti', 'runner', 'Malam', '572031'], ['Farah', 'runner', 'Pagi', '663142']]
    .forEach(([n, r, s, p]) => st.run(n, r, '', s, hashPass(p), key(p)));
  // Kerusi rosak contoh.
  db.prepare("INSERT INTO seat_off (hall_code, seat, reason, until, created_at, created_by) VALUES ('C1', 'H9', 'Rosak', NULL, ?, 'Admin')").run(Date.now());
  const scanKey = getScanKey(db);
  db.close();
  const port = 3700 + Math.floor(Math.random() * 200);
  const child = spawn(process.execPath, [path.join(ROOT, 'server', 'index.js')], {
    env: { ...process.env, DATA_DIR: dir, PORT: String(port), ADMIN_PIN: '9999', STAFF_PIN: '1111', SESSION_SECRET: 'laporan' }, stdio: 'ignore',
  });
  const base = `http://127.0.0.1:${port}`;
  for (let i = 0; i < 100; i++) { try { if ((await fetch(base + '/api/public/menu')).ok) break; } catch { /* belum */ } await sleep(100); }
  return { base, scanKey, stop: () => { child.kill(); fs.rmSync(dir, { recursive: true, force: true }); } };
}

// Klien API ringkas dengan kuki sesi.
function client(base) {
  let cookie = '';
  return async (method, url, body) => {
    const res = await fetch(base + url, { method, redirect: 'manual', headers: { cookie, 'content-type': 'application/json' }, body: body && JSON.stringify(body) });
    const set = res.headers.getSetCookie();
    if (set.length) cookie = set.map((c) => c.split(';')[0]).join('; ');
    return res.json().catch(() => null);
  };
}

async function seedOrders(base, scanKey) {
  const shows = await (await fetch(base + '/api/public/showings')).json();
  const menu = (await (await fetch(base + '/api/public/menu')).json()).items.filter((m) => !m.options.length);
  const A = menu[0] && menu[0].code, B = (menu.find((m, i) => i > 0 && /pop|nacho|fries|hot/i.test(m.name)) || menu[1] || menu[0]).code;
  const by = (code) => shows.find((s) => s.hall_code === code) || shows[0];
  const staff = client(base);
  await staff('POST', '/api/auth/login', { role: 'runner', pin: '572031' });
  const list = [
    ['C1', 'F7', 'qr', [[A, 2], [B, 1]], 'Amin', 3, 'qr'],
    ['C1', 'G10', 'cash', [[B, 1]], 'Lina', 3, 'cash'],
    ['C2', 'E5', 'cash', [[A, 1]], 'Hafiz', 3, 'qr'],
    ['C1', 'D12', 'qr', [[A, 1]], 'Nora', 3, null],
    ['C1', 'J4', 'cash', [[B, 2]], 'Rizal', 2, null],
    ['C2', 'C8', 'qr', [[A, 1], [B, 1]], 'Aina', 1, null],
    ['C3', 'F9', 'cash', [[B, 1]], 'Danial', 0, null],
  ];
  const out = [];
  for (const [hall, seat, pay, items, name, steps, paid] of list) {
    const c = client(base);
    await c('GET', `/?k=${scanKey}`); // imbas QR (pas pesanan)
    const merged = [...items.reduce((m, [code, qty]) => m.set(code, (m.get(code) || 0) + qty), new Map())].map(([code, qty]) => ({ code, qty }));
    const o = await c('POST', '/api/public/orders', { showingId: by(hall).id, seat, items: merged, payment: pay, name });
    if (!o || !o.id) { console.warn('Pesanan contoh gagal:', seat, o && o.error); continue; }
    for (let i = 0; i < steps; i++) await staff('POST', `/api/staff/orders/${o.id}/advance`, {});
    if (paid) await staff('POST', `/api/staff/orders/${o.id}/deliver`, { method: paid });
    out.push({ ...o, steps, paid });
  }
  return out;
}

async function shots(base, scanKey, orders, lang) {
  const browser = await chromium.launch();
  const img = {};
  // Bahasa antara muka ikut versi laporan.
  const ms = async (ctx) => { await ctx.addInitScript((l) => { try { localStorage.setItem('sp_lang', JSON.stringify(l)); } catch { /* */ } }, lang); return ctx; };
  const snap = async (page, name, opts = {}) => {
    const buf = await (opts.el ? page.locator(opts.el).first().screenshot({ type: 'jpeg', quality: 78 }) : page.screenshot({ type: 'jpeg', quality: 78, fullPage: !!opts.full }));
    img[name] = `data:image/jpeg;base64,${buf.toString('base64')}`;
  };
  const phone = { ...devices['iPhone 13'], deviceScaleFactor: 2, timezoneId: 'Asia/Kuala_Lumpur' };

  // Penonton
  let ctx = await ms(await browser.newContext(phone));
  let p = await ctx.newPage();
  await p.goto(`${base}/?k=${scanKey}`); await sleep(1800);
  await snap(p, 'cust_home');
  await p.locator('.hcard').first().click(); await sleep(1200);
  const seat = p.locator('#seatPlan [data-s="F8"]');
  if (await seat.count()) { await seat.click({ force: true }).catch(() => {}); await sleep(600); }
  await p.locator('#seatPlanBox').scrollIntoViewIfNeeded().catch(() => {});
  await snap(p, 'cust_seat');
  if (!(await p.locator('#cta').isDisabled())) { await p.click('#cta'); await sleep(1500); await snap(p, 'cust_menu'); }
  await ctx.close();
  const track = orders.find((o) => o.steps === 3 && !o.paid) || orders[0];
  ctx = await ms(await browser.newContext(phone));
  p = await ctx.newPage();
  await p.goto(`${base}/pesanan?id=${track.id}&t=${track.token}`); await sleep(4500);
  await snap(p, 'cust_track');
  await ctx.close();

  // Staff (iPad mendatar)
  ctx = await ms(await browser.newContext({ ...devices['iPad Pro 11 landscape'], deviceScaleFactor: 1.5, timezoneId: 'Asia/Kuala_Lumpur' }));
  p = await ctx.newPage();
  await p.goto(`${base}/login.html`); await sleep(500);
  await snap(p, 'login');
  await p.evaluate(() => fetch('/api/auth/login', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ role: 'runner', pin: '572031' }) }));
  await p.goto(`${base}/dapur`); await sleep(2000);
  await p.mouse.click(5, 5).catch(() => {}); await sleep(800); // tutup tirai "ketik untuk mula" (bunyi)
  await p.evaluate(() => document.querySelectorAll('.sound-veil, [class*="veil"]').forEach((e) => e.remove()));
  await snap(p, 'staff');
  await ctx.close();

  // Admin (PC)
  ctx = await ms(await browser.newContext({ viewport: { width: 1366, height: 900 }, deviceScaleFactor: 1.5, timezoneId: 'Asia/Kuala_Lumpur' }));
  p = await ctx.newPage();
  await p.goto(`${base}/login.html`);
  await p.evaluate(() => fetch('/api/auth/login', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ staffId: 'admin', pin: '9999' }) }));
  await p.goto(`${base}/admin`); await sleep(2200);
  await snap(p, 'admin_today');
  await p.locator('#recon').scrollIntoViewIfNeeded(); await sleep(300);
  await snap(p, 'admin_recon', { el: '#recon' });
  await p.click('[data-tab="staff"]').catch(() => {}); await sleep(800);
  await snap(p, 'admin_staff', { el: '[data-pane="staff"]' });
  await p.click('[data-tab="halls"]').catch(() => {}); await sleep(900);
  await p.selectOption('#soHall', 'C1').catch(() => {}); await sleep(700);
  await p.locator('.so-panel').scrollIntoViewIfNeeded().catch(() => {}); await sleep(300);
  await snap(p, 'admin_seatoff', { el: '.so-panel' });
  await ctx.close();
  await browser.close();
  return img;
}

function stats() {
  const testSrc = fs.readdirSync(path.join(ROOT, 'test')).filter((f) => f.endsWith('.js')).map((f) => fs.readFileSync(path.join(ROOT, 'test', f), 'utf8')).join('\n');
  const lines = (dir, ext) => fs.readdirSync(path.join(ROOT, dir)).filter((f) => f.endsWith(ext)).reduce((a, f) => a + fs.readFileSync(path.join(ROOT, dir, f), 'utf8').split('\n').length, 0);
  return {
    tests: (testSrc.match(/^test\(/gm) || []).length,
    server: lines('server', '.js'),
    web: lines('public/js', '.js') + lines('public', '.html') + lines('public/css', '.css'),
    commits: Number(git('rev-list --count HEAD')) || 0,
    rev: git('rev-parse --short HEAD') || '?',
    log: git('log -25 --format=%cs%x09%s').split('\n').filter(Boolean).map((l) => l.split('\t')),
  };
}

function html(img, s, lang) {
  const en = lang === 'en';
  const L = (ms, eng) => (en ? eng : ms);
  const today = new Date().toLocaleDateString(en ? 'en-MY' : 'ms-MY', { day: 'numeric', month: 'long', year: 'numeric' });
  const num = (n) => n.toLocaleString(en ? 'en-MY' : 'ms-MY');
  const fig = (k, cap, cls = '') => (img[k] ? `<figure class="${cls}"><img src="${img[k]}" alt=""><figcaption>${cap}</figcaption></figure>` : '');
  const li = (a) => a.map((x) => `<li>${x}</li>`).join('');
  return `<!doctype html><html lang="${en ? 'en' : 'ms'}"><head><meta charset="utf-8"><style>  @page { size: A4; margin: 16mm 15mm 18mm; }
  * { box-sizing: border-box; }
  body { font-family: 'Helvetica Neue', Arial, sans-serif; color: #1d1a1c; font-size: 10.5pt; line-height: 1.5; margin: 0; }
  h1 { font-size: 30pt; margin: 0 0 6px; letter-spacing: -.5px; }
  h2 { font-size: 16pt; margin: 0 0 10px; padding-bottom: 6px; border-bottom: 2px solid #e8b400; break-after: avoid; }
  h3 { font-size: 11.5pt; margin: 14px 0 4px; color: #8f1830; break-after: avoid; }
  p { margin: 0 0 8px; }
  ul { margin: 0 0 8px; padding-left: 18px; } li { margin: 2px 0; }
  section { margin-bottom: 18px; }
  .pb { break-before: page; }
  .cover { height: 250mm; display: flex; flex-direction: column; justify-content: space-between; padding: 26mm 6mm 6mm; background: linear-gradient(160deg, #1b0f14, #3a0f1d 60%, #6a0f22); color: #fff; border-radius: 6px; margin: -2mm 0 0; }
  .cover .kick { color: #ffcc33; font-weight: 800; letter-spacing: 3px; font-size: 10pt; }
  .cover p { color: #f3dfe4; font-size: 12pt; max-width: 140mm; }
  .cover .meta { display: grid; grid-template-columns: repeat(3, 1fr); gap: 8px; }
  .cover .meta div { background: rgba(255,255,255,.08); border: 1px solid rgba(255,255,255,.18); border-radius: 8px; padding: 10px 12px; }
  .cover .meta small { display: block; color: #ffcc33; font-size: 8pt; letter-spacing: 1px; text-transform: uppercase; }
  .cover .meta b { font-size: 12.5pt; }
  .pop { font-size: 52pt; line-height: 1; }
  .kpi { display: grid; grid-template-columns: repeat(4, 1fr); gap: 8px; margin: 8px 0 12px; }
  .kpi div { border: 1px solid #eadfd8; border-radius: 8px; padding: 8px 10px; background: #fffaf0; }
  .kpi b { display: block; font-size: 16pt; color: #8f1830; } .kpi small { color: #6b5f63; }
  .flow { display: flex; align-items: stretch; gap: 6px; margin: 8px 0 12px; }
  .flow div { flex: 1; border-radius: 8px; padding: 8px; background: #f6f1ee; border: 1px solid #eadfd8; font-size: 9pt; }
  .flow b { display: block; color: #8f1830; font-size: 10pt; }
  .flow i { align-self: center; font-style: normal; color: #b08d00; font-weight: 800; }
  .two { display: grid; grid-template-columns: 1fr 1fr; gap: 14px; }
  figure { margin: 0 0 10px; break-inside: avoid; }
  figure img { width: 100%; border-radius: 8px; border: 1px solid #ddd; display: block; }
  figcaption { font-size: 8.5pt; color: #6b5f63; margin-top: 4px; }
  .phones { display: grid; grid-template-columns: repeat(4, 1fr); gap: 10px; }
  .phones img { max-height: 120mm; object-fit: cover; object-position: top; }
  table { width: 100%; border-collapse: collapse; font-size: 9pt; }
  td, th { border-bottom: 1px solid #eee5e0; padding: 4px 6px; text-align: left; vertical-align: top; }
  th { background: #f6f1ee; }
  .note { background: #fff6d6; border-left: 4px solid #e8b400; padding: 8px 10px; border-radius: 4px; font-size: 9.5pt; }
  .tag { display: inline-block; background: #eaf7ee; color: #1d6b3a; border-radius: 99px; padding: 0 8px; font-size: 8.5pt; font-weight: 700; }
  .tag.wait { background: #fff1d6; color: #8a5a00; }
  </style></head><body>

  <div class="cover">
    <div><div class="pop">🍿</div><div class="kick">${L('LAPORAN SISTEM', 'SYSTEM REPORT')}</div><h1>JustScan · Scan &amp; Pesan</h1>
      <p>${L('Sistem pesan makanan dan minuman dari kerusi panggung wayang: penonton imbas QR, pesan, dan crew hantar terus ke kerusi. Laporan ini merangkum fungsi, gambar skrin, keselamatan, teknikal dan kemas kini terkini.',
        'In-seat food and drink ordering for cinemas: moviegoers scan a QR code, order, and the crew delivers straight to their seat. This report covers features, screenshots, security, technical details and recent updates.')}</p></div>
    <div class="meta">
      <div><small>${L('Lokasi', 'Location')}</small><b>TGV Taiping</b></div>
      <div><small>${L('Tarikh laporan', 'Report date')}</small><b>${esc(today)}</b></div>
      <div><small>${L('Versi', 'Version')}</small><b>${esc(s.rev)}</b></div>
      <div><small>${L('Laman', 'Website')}</small><b>justscan.my</b></div>
      <div><small>Go-live</small><b>${L('17 Disember 2026', '17 December 2026')}</b></div>
      <div><small>${L('Ujian automatik', 'Automated tests')}</small><b>${s.tests} ${L('ujian', 'tests')}</b></div>
    </div>
  </div>

  <section class="pb"><h2>1. ${L('Ringkasan', 'Summary')}</h2>
    <p>${L('Penonton dalam dewan gelap tidak mahu keluar dan terlepas filem untuk beli popcorn atau air. JustScan menyelesaikannya: <b>imbas QR di kerusi atau poster, pilih dewan dan kerusi, pesan, dan makanan dihantar ke kerusi</b>. Tiada aplikasi perlu dimuat turun dan tiada akaun perlu didaftar. Bayaran tunai atau DuitNow QR semasa makanan sampai.',
      'Moviegoers in a dark hall do not want to step out and miss the film just to buy popcorn or a drink. JustScan solves this: <b>scan the QR code on the seat or poster, pick the hall and seat, order, and the food is delivered to the seat</b>. No app to download and no account to register. Pay by cash or DuitNow QR when the food arrives.')}</p>
    <div class="kpi">
      <div><b>3</b><small>${L('Peranan: penonton, staff, admin', 'Roles: moviegoer, staff, admin')}</small></div>
      <div><b>2</b><small>${L('Bahasa: BM dan English', 'Languages: Malay and English')}</small></div>
      <div><b>${s.tests}</b><small>${L('Ujian automatik (lulus)', 'Automated tests (passing)')}</small></div>
      <div><b>${s.commits}</b><small>${L('Kemas kini kod setakat ini', 'Code updates so far')}</small></div>
    </div>
    <h3>${L('Aliran kerja', 'Workflow')}</h3>
    <div class="flow">
      <div><b>1. ${L('Imbas QR', 'Scan QR')}</b>${L('Penonton imbas QR di panggung. Pas pesanan sah untuk tempoh tertentu.', 'Moviegoer scans the QR in the cinema. The order pass is valid for a set time.')}</div><i>→</i>
      <div><b>2. ${L('Pesan', 'Order')}</b>${L('Pilih dewan, kerusi (atau kumpulan kerusi), menu, cara bayar.', 'Pick hall, seat (or a group of seats), menu and payment method.')}</div><i>→</i>
      <div><b>3. Candy bar</b>${L('Skrin staff berbunyi, staff sedia pesanan dan tandakan siap.', 'Staff screen chimes; staff prepare the order and mark it ready.')}</div><i>→</i>
      <div><b>4. ${L('Hantar', 'Deliver')}</b>${L('Crew bawa ke dewan; peta kerusi berkelip tunjuk lokasi.', 'Crew carries it to the hall; a blinking seat map shows where.')}</div><i>→</i>
      <div><b>5. ${L('Bayar', 'Pay')}</b>${L('Tunai atau DuitNow QR di kerusi; laporan dan padanan bayaran.', 'Cash or DuitNow QR at the seat; reports and payment reconciliation.')}</div>
    </div>
    <div class="phones">
      ${fig('cust_home', L('Penonton: pilih dewan', 'Moviegoer: choose hall'))}
      ${fig('cust_seat', L('Penonton: pelan kerusi sebenar dewan', "Moviegoer: the hall's real seat plan"))}
      ${fig('cust_menu', L('Penonton: menu', 'Moviegoer: menu'))}
      ${fig('cust_track', L('Penonton: jejak pesanan secara langsung', 'Moviegoer: live order tracking'))}
    </div>
  </section>

  <section class="pb"><h2>2. ${L('Ciri utama', 'Key features')}</h2>
    <div class="two"><div>
      <h3>${L('Penonton', 'Moviegoers')}</h3><ul>${li(en ? [
        'Scan a QR code, no app; Malay and English',
        'Real seat plan for every hall, broken seats marked ✕',
        'Order for one seat or a group of seats (maximum is configurable)',
        'Live status: received, preparing, ready, on the way, delivered',
        '"Crew is delivering N orders" banner and blinking seats on the map',
        'Add items, order again, change hall/seat, cancel within a set time',
        'Call the candy bar if late; rating and comment after delivery',
        '"My orders" history from the same phone',
      ] : [
        'Imbas QR, tiada aplikasi; BM dan English',
        'Pelan kerusi sebenar setiap dewan, kerusi rosak ditanda ✕',
        'Pesan untuk satu atau sekumpulan kerusi (maksimum boleh ditetapkan)',
        'Status langsung: diterima, disedia, siap, dalam perjalanan, sampai',
        'Banner "Crew sedang hantar N pesanan" dan kerusi berkelip pada peta',
        'Tambah item, pesan lagi, tukar dewan/kerusi, batal dalam tempoh tertentu',
        'Butang panggil candy bar jika lambat; rating dan komen selepas sampai',
        'Sejarah "Pesanan saya" dari telefon yang sama',
      ])}</ul>
      <h3>${L('Staff (candy bar &amp; crew)', 'Staff (candy bar &amp; crew)')}</h3><ul>${li(en ? [
        'Log in with a personal PIN only (the system knows who it is)',
        'One screen: prepare, pick up, deliver, collect payment',
        'Bell, late / large order alerts, voice (optional)',
        'Delivery map: blinking seats, one frame per group, jump between halls',
        '<b>Popup notifications</b> on phones / tablets even when the staff screen is closed',
        'Show DuitNow QR with the order number as reference',
        'Add time with a note; "nobody at seat" blocks the seat and phone',
      ] : [
        'Log masuk dengan PIN sendiri sahaja (sistem kenal siapa)',
        'Satu skrin: sedia, ambil, hantar, kutip bayaran',
        'Loceng, amaran pesanan lambat / besar, suara (pilihan)',
        'Peta hantaran: kerusi berkelip, satu bingkai untuk satu kumpulan, lompat antara dewan',
        '<b>Notifikasi popup</b> di telefon / tablet walaupun skrin staff ditutup',
        'Tunjuk DuitNow QR dengan rujukan nombor pesanan',
        'Tambah masa dengan nota, "tiada orang di kerusi" sekat kerusi dan telefon',
      ])}</ul>
    </div><div>
      <h3>${L('Admin / pengurus', 'Admin / manager')}</h3><ul>${li(en ? [
        'Daily report, 7–90 day sales trend, best sellers, rating per runner',
        '<b>Payment reconciliation</b>: match DuitNow against the bank statement and cash against the drawer, CSV export',
        'Order history for complaints (who delivered, who cancelled, when)',
        'Menu: prices, options, photos, add-ons; promotion carousel',
        'Visual <b>hall layout editor</b> with aisles, beanie sofas and version history',
        'Temporarily <b>close broken seats</b> (2 hours to 30 days, or until reopened)',
        '<b>Manage staff</b>: add, edit, unique PIN, deactivate, delete',
        'Excel import (halls, seats, menu, staff, schedule), printable QR posters',
        'Settings: operating hours, order limits, scan pass duration and more',
      ] : [
        'Laporan harian, trend jualan 7–90 hari, item terlaris, rating ikut runner',
        '<b>Padanan bayaran</b>: semak DuitNow dengan penyata bank, tunai dengan laci, eksport CSV',
        'Sejarah pesanan untuk aduan (siapa hantar, siapa batal, masa)',
        'Menu: harga, pilihan, gambar, add-on; promosi karusel',
        '<b>Editor pelan dewan</b> visual dengan lorong, sofa beanie, sejarah versi',
        '<b>Tutup kerusi rosak</b> sementara (2 jam hingga 30 hari atau sehingga dibuka)',
        '<b>Urus staff</b>: tambah, sunting, PIN unik, nyahaktif, padam',
        'Import Excel (dewan, kerusi, menu, staff, jadual), poster QR bercetak',
        'Tetapan waktu operasi, had pesanan, tempoh pas imbas, dan lain-lain',
      ])}</ul>
    </div></div>
    ${fig('staff', L('Skrin staff (iPad): pesanan masuk, disedia dan dihantar dalam satu paparan', 'Staff screen (iPad): incoming, preparing and delivering orders in one view'))}
  </section>

  <section class="pb"><h2>3. Admin</h2>
    ${fig('admin_today', L('Admin › Hari ini: jualan, pesanan, purata masa hantar dan trend', 'Admin › Today: sales, orders, average delivery time and trend'))}
    <div class="two">
      ${fig('admin_recon', L('Padanan bayaran: tanda sepadan dengan bank / laci', 'Payment reconciliation: mark as matched with bank / drawer'))}
      ${fig('admin_staff', L('Staff dengan PIN sendiri dan suis daftar sendiri', 'Staff with personal PINs and the self sign-up switch'))}
    </div>
    ${fig('admin_seatoff', L('Tutup kerusi rosak: ketik kerusi pada pelan, pilih tempoh', 'Close broken seats: tap seats on the plan, choose a duration'))}
  </section>

  <section class="pb"><h2>4. ${L('Keselamatan &amp; elak pesanan palsu', 'Security &amp; fake-order prevention')}</h2>
    <ul>${li(en ? [
      '<b>Secret-coded QR</b>: opening the website from home cannot place orders. The code can be changed (reprint posters) if a photo of the QR leaks.',
      '<b>Scan pass</b>: ordering is allowed for a set time after scanning (default 180 minutes).',
      '<b>10 minutes to order again</b>: after the first order, the moviegoer has 10 minutes to order again or add items; after that they must scan again. History stays visible.',
      '<b>Per-phone limit</b> and one active order per seat (configurable).',
      '<b>Nobody at seat</b>: crew marks it, and the seat and phone are blocked temporarily.',
      '<b>Pay on delivery</b>: fake orders involve no money.',
      '<b>Staff</b>: unique personal PIN (stored hashed), limited wrong attempts, session ends when the PIN is changed or the account deactivated.',
      '<b>Admin</b>: password + authenticator app (OTP) and recovery codes. Sensitive areas (hall layout, seat closing, staff &amp; PINs) require PIN + OTP; one unlock, auto-locks after 10 minutes.',
      '<b>Backup</b>: daily on the server, every night at 03:30 to the owner\'s Telegram, and before every update.',
      '<b>Telegram monitoring</b>: checks every minute and alerts the owner when the system is down (auto-restart), orders are not picked up by the candy bar, no staff screen is open, orders run late, repeated wrong PINs, the website or HTTPS fails, or the disk is full. Sends "resolved" when fixed, and a closing report (message + PDF) after closing time every day.',
    ] : [
      '<b>QR berkod rahsia</b>: membuka alamat laman dari rumah tidak boleh pesan. Kod boleh ditukar (cetak semula poster) jika gambar QR tersebar.',
      '<b>Pas imbas</b>: boleh pesan untuk tempoh tertentu selepas imbas (lalai 180 minit).',
      '<b>10 minit pesan lagi</b>: selepas pesanan pertama, penonton ada 10 minit untuk pesan lagi atau tambah item; selepas itu perlu imbas semula. Sejarah masih boleh dilihat.',
      '<b>Had setiap telefon</b> dan satu pesanan aktif setiap kerusi (boleh ditetapkan).',
      '<b>Tiada orang di kerusi</b>: crew tanda, kerusi dan telefon disekat sementara.',
      '<b>Bayar bila sampai</b>: pesanan palsu tidak melibatkan duit.',
      '<b>Staff</b>: PIN sendiri yang unik (disimpan sebagai hash), had cubaan salah, sesi tamat bila PIN ditukar atau dinyahaktif.',
      '<b>Admin</b>: kata laluan + aplikasi authenticator (OTP) dan kod pemulihan. Bahagian sensitif (pelan dewan, tutup kerusi, staff &amp; PIN) memerlukan PIN + OTP; satu kali buka kunci, tamat sendiri selepas 10 minit.',
      '<b>Backup</b>: harian di server, setiap malam 03:30 ke Telegram pemilik, dan sebelum setiap kemas kini.',
      '<b>Pemantauan Telegram</b>: semak setiap minit dan beri amaran bila sistem mati (restart automatik), pesanan tidak disentuh candy bar, tiada skrin staff terbuka, pesanan lewat, PIN salah berulang, laman / HTTPS gagal, atau disk penuh. Hantar "selesai" bila pulih, dan laporan penutupan (mesej + PDF) selepas operasi tutup setiap hari.',
    ])}</ul>
    <div class="two">${fig('login', L('Log masuk: staff guna PIN sahaja', 'Login: staff use a PIN only'))}<div></div></div>
  </section>

  <section class="pb"><h2>5. ${L('Teknikal', 'Technical')}</h2>
    <table><tbody>
      <tr><th>${L('Pelayan', 'Server')}</th><td>${L('DigitalOcean droplet, Caddy (HTTPS automatik), perkhidmatan systemd', 'DigitalOcean droplet, Caddy (automatic HTTPS), systemd service')} <i>scanpesan</i></td></tr>
      <tr><th>${L('Aplikasi', 'Application')}</th><td>Node.js 22, Express 5, Socket.IO (${L('kemas kini langsung', 'live updates')}), SQLite (better-sqlite3)</td></tr>
      <tr><th>${L('Saiz kod', 'Code size')}</th><td>${L('Pelayan', 'Server')} ±${num(s.server)} ${L('baris', 'lines')} · ${L('Halaman web', 'Web pages')} ±${num(s.web)} ${L('baris', 'lines')}</td></tr>
      <tr><th>${L('Ujian', 'Tests')}</th><td>${s.tests} ${L('ujian API automatik (aliran penuh, keselamatan, pelan dewan, staff, bayaran)', 'automated API tests (full flow, security, hall layout, staff, payments)')}</td></tr>
      <tr><th>${L('Peranti', 'Devices')}</th><td>${L('Penonton: telefon sendiri. Staff: tablet / telefon. Admin: PC atau telefon.', 'Moviegoers: their own phone. Staff: tablet / phone. Admin: PC or phone.')}</td></tr>
      <tr><th>${L('Kemas kini', 'Updates')}</th><td><code>cd ~/justscan &amp;&amp; git pull &amp;&amp; bash pasang/linux/pasang.sh</code> (${L('backup automatik dahulu, kemudian laporan ini dihantar ke Telegram', 'automatic backup first, then this report is sent to Telegram')})</td></tr>
    </tbody></table>
    <h3>${L('Menunggu keputusan HQ', 'Awaiting HQ decision')}</h3>
    <table><tbody>
      <tr><td><span class="tag wait">${L('Sedia', 'Ready')}</span></td><td><b>Payment gateway</b>: ${L('soket siap (bil, webhook bertandatangan, padanan). Aktif bila HQ pilih gateway.', 'socket is built (bills, signed webhook, reconciliation). Goes live once HQ picks a gateway.')}</td></tr>
      <tr><td><span class="tag wait">${L('Ditangguh', 'Postponed')}</span></td><td><b>${L('Semakan lokasi (GPS)', 'Location check (GPS)')}</b>: ${L('tunggu data minggu pertama selepas go-live.', 'waiting for first-week data after go-live.')}</td></tr>
      <tr><td><span class="tag wait">${L('Masa depan', 'Future')}</span></td><td><b>${L('Multi-cawangan', 'Multi-branch')}</b>: ${L('satu sistem untuk semua lokasi TGV dengan papan pemuka HQ.', 'one system for all TGV locations with an HQ dashboard.')}</td></tr>
    </tbody></table>
  </section>

  <section class="pb"><h2>6. ${L('Kemas kini terkini', 'Recent updates')}</h2>
    <table><thead><tr><th style="width:24mm">${L('Tarikh', 'Date')}</th><th>${L('Perubahan', 'Change')}</th></tr></thead><tbody>
      ${s.log.map(([d, m]) => `<tr><td>${esc(d)}</td><td>${esc(m)}</td></tr>`).join('')}
    </tbody></table>
    <p class="note" style="margin-top:10px">${L('Laporan ini dijana automatik', 'This report is generated automatically')} (<code>npm run laporan</code>) ${L('dengan data demo; gambar skrin diambil dari sistem sebenar versi', 'with demo data; screenshots are taken from the real system, version')} ${esc(s.rev)}.</p>
  </section>
  </body></html>`;
}

module.exports = { demoServer, seedOrders, client, sleep };

if (require.main === module) (async () => {
  const srv = await demoServer();
  try {
    const orders = await seedOrders(srv.base, srv.scanKey);
    const st = stats();
    for (const lang of ['ms', 'en']) {
      const img = await shots(srv.base, srv.scanKey, orders, lang);
      const browser = await chromium.launch();
      const page = await browser.newPage();
      await page.setContent(html(img, st, lang), { waitUntil: 'load' });
      const out = OUTS[lang];
      await page.pdf({
        path: out.file, format: 'A4', printBackground: true, displayHeaderFooter: true,
        headerTemplate: '<span></span>',
        footerTemplate: `<div style="font-size:8px;color:#888;width:100%;padding:0 15mm;display:flex;justify-content:space-between"><span>${out.foot}</span><span><span class="pageNumber"></span> / <span class="totalPages"></span></span></div>`,
      });
      await browser.close();
      console.log(`Laporan disimpan: ${path.relative(ROOT, out.file)} (${Math.round(fs.statSync(out.file).size / 1024)} KB)`);
    }
  } finally { srv.stop(); }
})().catch((e) => { console.error(e); process.exit(1); });
