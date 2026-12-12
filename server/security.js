'use strict';
// Keselamatan admin: kata laluan (scrypt), OTP aplikasi authenticator (TOTP, RFC 6238),
// kod pemulihan sekali guna dan had cubaan. Tiada pakej tambahan.
const crypto = require('crypto');
const QRCode = require('qrcode');

const K = {
  hash: 'admin_pass_hash',
  totp: 'admin_totp_secret',
  pending: 'admin_totp_pending',
  last: 'admin_totp_last',
  recovery: 'admin_recovery',
  ver: 'admin_ver',
};

const B32 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
function b32encode(buf) {
  let bits = 0, val = 0, out = '';
  for (const b of buf) {
    val = (val << 8) | b; bits += 8;
    while (bits >= 5) { out += B32[(val >>> (bits - 5)) & 31]; bits -= 5; }
  }
  if (bits > 0) out += B32[(val << (5 - bits)) & 31];
  return out;
}
function b32decode(s) {
  const clean = String(s).toUpperCase().replace(/[^A-Z2-7]/g, '');
  let bits = 0, val = 0;
  const out = [];
  for (const ch of clean) {
    val = (val << 5) | B32.indexOf(ch); bits += 5;
    if (bits >= 8) { out.push((val >>> (bits - 8)) & 255); bits -= 8; }
  }
  return Buffer.from(out);
}

function totpAt(secret, step) {
  const msg = Buffer.alloc(8);
  msg.writeBigUInt64BE(BigInt(step));
  const h = crypto.createHmac('sha1', b32decode(secret)).update(msg).digest();
  const o = h[h.length - 1] & 15;
  const n = (h.readUInt32BE(o) & 0x7fffffff) % 1e6;
  return String(n).padStart(6, '0');
}
const stepOf = (ms) => Math.floor(ms / 30000);
/** Pulangkan langkah masa yang sepadan (±1 langkah), atau -1. */
function matchTotp(secret, code, ms) {
  const c = String(code || '').replace(/\s/g, '');
  if (!/^\d{6}$/.test(c) || !secret) return -1;
  const s = stepOf(ms);
  for (const d of [0, -1, 1]) {
    const a = Buffer.from(totpAt(secret, s + d));
    if (crypto.timingSafeEqual(a, Buffer.from(c))) return s + d;
  }
  return -1;
}

function hashPass(pw) {
  const salt = crypto.randomBytes(16);
  const h = crypto.scryptSync(String(pw), salt, 32, { N: 16384, r: 8, p: 1 });
  return `s1$${salt.toString('hex')}$${h.toString('hex')}`;
}
function checkPass(pw, stored) {
  const [tag, salt, hex] = String(stored || '').split('$');
  if (tag !== 's1' || !salt || !hex) return false;
  const h = crypto.scryptSync(String(pw), Buffer.from(salt, 'hex'), 32, { N: 16384, r: 8, p: 1 });
  return crypto.timingSafeEqual(h, Buffer.from(hex, 'hex'));
}

const RC = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const normRc = (c) => String(c || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
const shaRc = (c) => crypto.createHash('sha256').update(normRc(c)).digest('hex');
function newRecoveryCodes(n = 8) {
  const codes = [];
  for (let i = 0; i < n; i++) {
    const b = crypto.randomBytes(8);
    let s = '';
    for (let j = 0; j < 8; j++) s += RC[b[j] % RC.length];
    codes.push(`${s.slice(0, 4)}-${s.slice(4)}`);
  }
  return codes;
}

/** Had cubaan gagal setiap kunci (IP): max kali dalam windowMs. */
function limiter(max = 5, windowMs = 15 * 60 * 1000) {
  const m = new Map();
  return {
    blocked(key, t = Date.now()) {
      const e = m.get(key);
      if (!e) return 0;
      if (t - e.first > windowMs) { m.delete(key); return 0; }
      return e.n >= max ? Math.ceil((e.first + windowMs - t) / 60000) : 0;
    },
    fail(key, t = Date.now()) {
      const e = m.get(key);
      if (!e || t - e.first > windowMs) m.set(key, { n: 1, first: t });
      else e.n++;
      if (m.size > 5000) m.delete(m.keys().next().value);
    },
    ok(key) { m.delete(key); },
  };
}

/** Lapisan storan atas jadual settings. */
function adminSecurity(db, adminPin) {
  const get = (k) => { const r = db.prepare('SELECT value FROM settings WHERE key = ?').get(k); return r ? r.value : null; };
  const set = (k, v) => db.prepare('INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value').run(k, String(v));
  const del = (k) => db.prepare('DELETE FROM settings WHERE key = ?').run(k);
  const recov = () => { try { return JSON.parse(get(K.recovery) || '[]'); } catch { return []; } };

  const api = {
    hasPassword: () => !!get(K.hash),
    hasTotp: () => !!get(K.totp),
    ver: () => Number(get(K.ver) || 0),
    status: () => ({ password: api.hasPassword(), totp: api.hasTotp(), recovery_left: recov().length }),
    /** Kata laluan admin (atau PIN admin dari config.env jika kata laluan belum ditetapkan). */
    checkSecret(pw) {
      const h = get(K.hash);
      if (h) return checkPass(pw, h);
      const a = Buffer.from(String(pw || '')), b = Buffer.from(String(adminPin));
      return a.length === b.length && crypto.timingSafeEqual(a, b);
    },
    /** OTP authenticator atau kod pemulihan (yang dipakai akan dibuang). */
    checkSecond(code, ms) {
      const secret = get(K.totp);
      if (!secret) return false;
      const step = matchTotp(secret, code, ms);
      if (step >= 0) {
        if (step <= Number(get(K.last) || -1)) return false; // kod sama tidak boleh diguna dua kali
        set(K.last, step);
        return true;
      }
      const h = shaRc(code);
      const list = recov();
      const i = normRc(code).length === 8 ? list.indexOf(h) : -1;
      if (i < 0) return false;
      list.splice(i, 1);
      set(K.recovery, JSON.stringify(list));
      return true;
    },
    setPassword(pw) {
      set(K.hash, hashPass(pw));
      set(K.ver, api.ver() + 1);
    },
    async startTotp(label) {
      const secret = b32encode(crypto.randomBytes(20));
      set(K.pending, secret);
      const uri = `otpauth://totp/${encodeURIComponent('JustScan:' + label)}?secret=${secret}&issuer=JustScan&algorithm=SHA1&digits=6&period=30`;
      const svg = await QRCode.toString(uri, { type: 'svg', errorCorrectionLevel: 'M', margin: 2, color: { dark: '#1C0B10', light: '#ffffff' } });
      return { secret: secret.replace(/(.{4})/g, '$1 ').trim(), uri, svg };
    },
    confirmTotp(code, ms) {
      const p = get(K.pending);
      const step = matchTotp(p, code, ms);
      if (!p || step < 0) return null;
      set(K.totp, p);
      set(K.last, step);
      del(K.pending);
      return api.newRecovery();
    },
    newRecovery() {
      const codes = newRecoveryCodes();
      set(K.recovery, JSON.stringify(codes.map(shaRc)));
      return codes;
    },
  };
  return api;
}

module.exports = { adminSecurity, limiter, totpAt, matchTotp, b32encode, b32decode, hashPass, checkPass, KEYS: K };
