// Sediakan data demo daripada template Excel, kemudian jalankan server.
// Tayangan contoh dianjak ke masa sekarang supaya boleh terus cuba pesan.
process.env.TZ = process.env.TZ || 'Asia/Kuala_Lumpur';

const fs = require('fs');
const path = require('path');
const { openDb } = require('../server/db');
const { importWorkbook } = require('../server/importExcel');
const { localDateString } = require('../server/logic');

(async () => {
  const dataDir = path.resolve(process.env.DATA_DIR || path.join(__dirname, '..', 'data'));
  const db = openDb(path.join(dataDir, 'app.db'));
  const buf = fs.readFileSync(path.join(__dirname, '..', 'Template_Setup_Wayang.xlsx'));
  const res = await importWorkbook(db, buf);
  console.log('Import template:', res.counts, res.errors.length ? res.errors : '');

  // Dewan tanpa susun atur dalam template: beri susun atur ringkas A–H, kerusi 1–14.
  const halls = db.prepare('SELECT code FROM halls').all();
  const ins = db.prepare('INSERT OR IGNORE INTO seat_rows (hall_code, row, seat_from, seat_to, missing, sort) VALUES (?, ?, 1, 14, ?, ?)');
  for (const { code } of halls) {
    if (db.prepare('SELECT 1 FROM seat_rows WHERE hall_code = ?').get(code)) continue;
    'ABCDEFGH'.split('').forEach((r, i) => ins.run(code, r, '', i));
  }

  // Tayangan demo: setiap dewan bermula 20 minit lalu, tamat 2 jam 10 minit kemudian.
  const now = new Date();
  const start = new Date(now.getTime() - 20 * 60000);
  const end = new Date(start.getTime() + 130 * 60000);
  const hm = (d) => `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
  const films = ['Kapten Bulan', 'The Last Orbit', 'Hantu Kampung Baru', 'Misi Rahsia'];
  const up = db.prepare(
    `INSERT INTO showings (date, hall_code, film, start, end) VALUES (?, ?, ?, ?, ?)
     ON CONFLICT(date, hall_code, start) DO UPDATE SET film = excluded.film, end = excluded.end`
  );
  halls.forEach(({ code }, i) => up.run(localDateString(start), code, films[i % films.length], hm(start), hm(end)));
  db.close();
  console.log(`Tayangan demo ${hm(start)}–${hm(end)} untuk ${halls.length} dewan.\n`);

  require('../server/index');
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
