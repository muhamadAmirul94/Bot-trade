// Notifikasi popup (Web Push) ke telefon / tablet staff: keluar walaupun skrin /dapur tertutup, pelayar
// ditutup atau skrin terkunci (Android Chrome; iPhone/iPad perlu "Tambah ke Skrin Utama", iOS 16.4+).
//
// Kunci VAPID dicipta sekali dan disimpan dalam jadual settings. Langganan setiap peranti dalam push_subs
// (ikut peranti, bukan sesi: staff yang terlupa log masuk / sesi tamat tetap dapat notifikasi).
// Penghantar boleh diganti (config.pushSender) untuk ujian.
const webpush = require('web-push');

// Hanya perkhidmatan push pelayar yang sebenar (elak server dipaksa POST ke alamat sembarangan).
const PUSH_HOSTS = [/^fcm\.googleapis\.com$/, /^android\.googleapis\.com$/, /(^|\.)push\.apple\.com$/,
  /^updates\.push\.services\.mozilla\.com$/, /(^|\.)notify\.windows\.com$/, /(^|\.)push\.services\.mozilla\.com$/];
const validEndpoint = (u) => {
  try { const x = new URL(u); return x.protocol === 'https:' && PUSH_HOSTS.some((r) => r.test(x.hostname)); } catch { return false; }
};
const b64url = (s) => typeof s === 'string' && /^[A-Za-z0-9_-]{16,200}=*$/.test(s);

function createPush(db, { subject, sender } = {}) {
  db.exec(`CREATE TABLE IF NOT EXISTS push_subs (
    endpoint TEXT PRIMARY KEY,
    p256dh TEXT NOT NULL,
    auth TEXT NOT NULL,
    staff_id INTEGER,
    ua TEXT NOT NULL DEFAULT '',
    created_at INTEGER NOT NULL,
    last_ok INTEGER,
    fails INTEGER NOT NULL DEFAULT 0
  )`);
  const get = (k) => (db.prepare('SELECT value FROM settings WHERE key = ?').get(k) || {}).value;
  if (!get('vapid_public') || !get('vapid_private')) {
    const k = webpush.generateVAPIDKeys();
    db.prepare("INSERT OR REPLACE INTO settings (key, value) VALUES ('vapid_public', ?), ('vapid_private', ?)").run(k.publicKey, k.privateKey);
  }
  const publicKey = get('vapid_public');
  const vapid = { subject: /^(https:|mailto:)/.test(subject || '') ? subject : 'https://justscan.my', publicKey, privateKey: get('vapid_private') };
  const send = sender || ((sub, payload, opts) => webpush.sendNotification(sub, payload, { ...opts, vapidDetails: vapid }));

  const subscribe = (sub, staffId, ua) => {
    if (!sub || !validEndpoint(sub.endpoint) || !sub.keys || !b64url(sub.keys.p256dh) || !b64url(sub.keys.auth)) return false;
    db.prepare(`INSERT INTO push_subs (endpoint, p256dh, auth, staff_id, ua, created_at, fails) VALUES (?, ?, ?, ?, ?, ?, 0)
      ON CONFLICT(endpoint) DO UPDATE SET p256dh = excluded.p256dh, auth = excluded.auth, staff_id = excluded.staff_id, ua = excluded.ua, fails = 0`)
      .run(sub.endpoint, sub.keys.p256dh, sub.keys.auth, staffId || null, String(ua || '').slice(0, 120), Date.now());
    return true;
  };
  const unsubscribe = (endpoint) => db.prepare('DELETE FROM push_subs WHERE endpoint = ?').run(String(endpoint || '')).changes;
  const forgetStaff = (staffId) => db.prepare('DELETE FROM push_subs WHERE staff_id = ?').run(staffId).changes;
  const count = () => db.prepare('SELECT COUNT(*) n FROM push_subs').get().n;

  // Hantar ke semua peranti (atau satu). Langganan yang sudah tamat (404/410) dibuang; gagal berulang dibuang selepas 20 kali.
  async function notifyAll(msg, only) {
    const rows = only ? db.prepare('SELECT * FROM push_subs WHERE endpoint = ?').all(only) : db.prepare('SELECT * FROM push_subs').all();
    const payload = JSON.stringify({ ...msg, at: Date.now() });
    const res = await Promise.allSettled(rows.map((r) => send({ endpoint: r.endpoint, keys: { p256dh: r.p256dh, auth: r.auth } }, payload, { TTL: msg.ttl || 900, urgency: 'high', topic: msg.topic })));
    let ok = 0;
    res.forEach((x, i) => {
      const ep = rows[i].endpoint;
      if (x.status === 'fulfilled') { ok++; db.prepare('UPDATE push_subs SET last_ok = ?, fails = 0 WHERE endpoint = ?').run(Date.now(), ep); return; }
      const code = x.reason && x.reason.statusCode;
      if (code === 404 || code === 410) unsubscribe(ep);
      else db.prepare('UPDATE push_subs SET fails = fails + 1 WHERE endpoint = ?').run(ep);
    });
    db.prepare('DELETE FROM push_subs WHERE fails >= 20').run();
    return { sent: ok, total: rows.length };
  }
  return { publicKey, subscribe, unsubscribe, forgetStaff, count, notifyAll, validEndpoint };
}

module.exports = { createPush, validEndpoint };
