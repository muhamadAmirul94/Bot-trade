// Titik mula server. Konfigurasi melalui pemboleh ubah persekitaran (lihat README).
process.env.TZ = process.env.TZ || 'Asia/Kuala_Lumpur';

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { openDb } = require('./db');
const { createApp } = require('./app');
const { scheduleBackups } = require('./backup');

const dataDir = path.resolve(process.env.DATA_DIR || path.join(__dirname, '..', 'data'));
fs.mkdirSync(dataDir, { recursive: true });

// Rahsia sesi dijana sekali dan disimpan, supaya staff tidak log keluar bila server restart.
function sessionSecret() {
  if (process.env.SESSION_SECRET) return process.env.SESSION_SECRET;
  const file = path.join(dataDir, 'session-secret');
  if (!fs.existsSync(file)) fs.writeFileSync(file, crypto.randomBytes(32).toString('hex'), { mode: 0o600 });
  return fs.readFileSync(file, 'utf8').trim();
}

const adminPin = process.env.ADMIN_PIN || '0000';
const staffPin = process.env.STAFF_PIN || '1234';
if (!process.env.ADMIN_PIN || !process.env.STAFF_PIN) {
  console.warn('AMARAN: ADMIN_PIN / STAFF_PIN belum ditetapkan. PIN lalai (0000 / 1234) sedang digunakan. Tukar sebelum guna sebenar.');
}

const db = openDb(path.join(dataDir, 'app.db'));
const backupDir = path.resolve(process.env.BACKUP_DIR || path.join(dataDir, 'backup'));
const { server } = createApp({
  db,
  dataDir,
  backupDir,
  adminPin,
  staffPin,
  sessionSecret: sessionSecret(),
  publicUrl: process.env.PUBLIC_URL || '',
  paymentProvider: process.env.PAYMENT_PROVIDER || 'manual',
});

scheduleBackups(db, backupDir, Number(process.env.BACKUP_KEEP_DAYS || 14));

const port = Number(process.env.PORT || 3000);
server.listen(port, () => {
  console.log(`Scan & Pesan berjalan di http://localhost:${port}`);
  console.log(`  Penonton : http://localhost:${port}/`);
  console.log(`  Staff    : http://localhost:${port}/dapur`);
  console.log(`  Admin    : http://localhost:${port}/admin`);
  if (process.env.PUBLIC_URL) console.log(`  Alamat awam (QR): ${process.env.PUBLIC_URL}`);
  else console.warn('AMARAN: PUBLIC_URL belum ditetapkan. QR akan guna alamat pelayar admin.');
});
