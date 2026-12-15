// Pemantauan kesihatan sistem untuk amaran Telegram.
//
// App TIDAK pegang token Telegram. Ia hanya kira "masalah semasa" dan dedahkannya di
// GET /api/health/detail (hanya dari server sendiri + kunci rahsia dalam data/health.key).
// Skrip pasang/linux/pantau.sh (root, setiap minit) baca senarai ini, tambah semakan sistem
// (disk, RAM, HTTPS, backup) dan hantar ke Telegram: masalah baru, peringatan, dan "selesai".
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { getSettings, getCinemaName } = require('./db');
const { orderNumber } = require('./orders');

// Ambang amaran (minit / bilangan). Sengaja tetap supaya tidak bising; ubah di sini jika perlu.
const T = {
  newStuckMin: 3, // pesanan "baru" tidak disentuh selama ini → skrin candy bar mungkin tak berbunyi
  lateCount: 3, // bilangan pesanan lewat serentak sebelum amaran
  errWindowMin: 5, errCount: 5, // ralat sistem (500)
  loginWindowMin: 15, loginCount: 10, // cubaan PIN / kata laluan salah
  noScanWindowMin: 10, noScanCount: 25, // cubaan pesan tanpa imbas QR (pautan tersebar?)
  busyWindowMin: 10, busyCount: 5, // pesanan ditolak sebab dapur penuh
};

// Kaunter peristiwa ringkas dalam ingatan (cap masa sahaja, dipangkas automatik).
function createMonitor() {
  const ev = { error: [], login: [], noscan: [], busy: [] };
  let lastError = '';
  const loginIps = new Map();
  const prune = (arr, ms, now) => { while (arr.length && arr[0] < now - ms) arr.shift(); };
  return {
    error(msg) { ev.error.push(Date.now()); lastError = String(msg || '').slice(0, 160); },
    loginFail(ip) { ev.login.push(Date.now()); loginIps.set(ip, (loginIps.get(ip) || 0) + 1); if (loginIps.size > 500) loginIps.clear(); },
    noScan() { ev.noscan.push(Date.now()); },
    busy() { ev.busy.push(Date.now()); },
    counts(now = Date.now()) {
      prune(ev.error, T.errWindowMin * 60000, now);
      prune(ev.login, T.loginWindowMin * 60000, now);
      prune(ev.noscan, T.noScanWindowMin * 60000, now);
      prune(ev.busy, T.busyWindowMin * 60000, now);
      if (!ev.login.length) loginIps.clear();
      const topIp = [...loginIps.entries()].sort((a, b) => b[1] - a[1])[0];
      return { errors: ev.error.length, lastError, logins: ev.login.length, topIp: topIp && topIp[0], noscan: ev.noscan.length, busy: ev.busy.length };
    },
  };
}

// Kunci rahsia untuk /api/health/detail: dicipta sekali dalam folder data (chmod 600).
function healthKey(dataDir) {
  const f = path.join(dataDir, 'health.key');
  try { const k = fs.readFileSync(f, 'utf8').trim(); if (k.length >= 32) return k; } catch { /* belum ada */ }
  const k = crypto.randomBytes(24).toString('hex');
  try { fs.writeFileSync(f, k + '\n', { mode: 0o600 }); } catch { /* folder baca sahaja (ujian) */ }
  return k;
}

const rm = (c) => `RM${(c / 100).toFixed(2)}`;
const where = (o) => `${o.hall_code} ${o.seat}`;

function report(db, io, mon, now = new Date()) {
  const t = now.getTime();
  const s = getSettings(db);
  const issues = [];
  const add = (level, key, text) => issues.push({ level, key, text });

  // 1. Pesanan baru tidak disentuh.
  // Hanya pesanan 3 jam terakhir: pesanan lama yang terlupa ditutup tidak bising selama-lamanya.
  const recent = t - 3 * 3600000;
  const stuck = db.prepare("SELECT id, hall_code, seat, created_at FROM orders WHERE status = 'new' AND created_at < ? AND created_at > ? ORDER BY created_at").all(t - T.newStuckMin * 60000, recent);
  if (stuck.length) {
    const oldest = Math.round((t - stuck[0].created_at) / 60000);
    add('kritikal', 'stuck', `${stuck.length} pesanan baru belum disentuh candy bar (paling lama ${oldest} minit): ${stuck.slice(0, 5).map((o) => `#${orderNumber(o.id)} ${where(o)}`).join(', ')}${stuck.length > 5 ? ', …' : ''}. Semak skrin staff berbunyi / terbuka.`);
  }

  // 2. Ada pesanan aktif tapi tiada skrin staff terbuka.
  const staffScreens = (io.sockets.adapter.rooms.get('staff') || new Set()).size;
  const waiting = db.prepare("SELECT COUNT(*) n FROM orders WHERE status IN ('new','preparing','ready') AND created_at < ? AND created_at > ?").get(t - 60000, recent).n;
  let pushDevices = 0;
  try { pushDevices = db.prepare('SELECT COUNT(*) n FROM push_subs').get().n; } catch { /* jadual belum wujud */ }
  if (waiting && !staffScreens) add('kritikal', 'nostaff', `${waiting} pesanan sedang menunggu tetapi TIADA skrin staff yang terbuka. Buka /dapur di tablet candy bar. ${pushDevices ? `(Popup dihantar ke ${pushDevices} peranti staff.)` : '(Tiada peranti staff yang hidupkan popup.)'}`);

  // 3. Pesanan lewat (melebihi sasaran masa hantar + masa tambahan).
  const late = db.prepare("SELECT id, hall_code, seat, created_at, extra_minutes FROM orders WHERE status IN ('new','preparing','ready','on_the_way') AND created_at > ?").all(recent)
    .filter((o) => t - o.created_at > (s.target_minutes + (o.extra_minutes || 0)) * 60000);
  if (late.length >= T.lateCount) add('amaran', 'late', `${late.length} pesanan melebihi sasaran ${s.target_minutes} minit: ${late.slice(0, 5).map((o) => `#${orderNumber(o.id)} ${where(o)}`).join(', ')}${late.length > 5 ? ', …' : ''}.`);

  // 4-7. Peristiwa dari kaunter.
  const c = mon.counts(t);
  if (c.errors >= T.errCount) add('kritikal', 'errors', `${c.errors} ralat sistem dalam ${T.errWindowMin} minit. Terakhir: ${c.lastError || '-'}`);
  if (c.logins >= T.loginCount) add('amaran', 'login', `${c.logins} cubaan PIN / kata laluan salah dalam ${T.loginWindowMin} minit${c.topIp ? ` (paling banyak dari IP ${c.topIp})` : ''}. Mungkin cubaan meneka PIN.`);
  if (c.noscan >= T.noScanCount) add('amaran', 'noscan', `${c.noscan} cubaan pesan tanpa imbas QR dalam ${T.noScanWindowMin} minit. Jika berterusan, pautan mungkin tersebar: tukar kod QR (Admin › QR) dan cetak semula poster.`);
  if (c.busy >= T.busyCount) add('amaran', 'busy', `${c.busy} pesanan ditolak dalam ${T.busyWindowMin} minit sebab dapur penuh. Pertimbang naikkan had dapur atau tambah staff.`);

  // Ringkasan 24 jam (untuk laporan harian pantau.sh).
  const since = t - 24 * 3600000;
  const day = db.prepare(`SELECT COUNT(*) n,
      SUM(CASE WHEN status = 'delivered' THEN total_cents ELSE 0 END) sales,
      SUM(status = 'delivered') done, SUM(status = 'cancelled') cancelled,
      AVG(CASE WHEN status = 'delivered' AND delivered_at THEN delivered_at - created_at END) avg
    FROM orders WHERE created_at >= ?`).get(since);
  const lateDone = db.prepare("SELECT COUNT(*) n FROM orders WHERE status = 'delivered' AND created_at >= ? AND delivered_at - created_at > ? * 60000").get(since, s.target_minutes).n;
  const summary = [
    `Pesanan: ${day.n || 0} (sampai ${day.done || 0}, batal ${day.cancelled || 0})`,
    `Jualan: ${rm(day.sales || 0)}`,
    `Purata masa hantar: ${day.avg ? Math.round(day.avg / 60000) + ' minit' : '-'}`,
    `Lewat dari sasaran ${s.target_minutes} minit: ${lateDone}`,
  ].join('\n');

  return { ok: !issues.some((i) => i.level === 'kritikal'), cinema: getCinemaName(db), staffScreens, issues, summary, uptimeMin: Math.round(process.uptime() / 60) };
}

module.exports = { createMonitor, healthKey, report, THRESHOLDS: T };
