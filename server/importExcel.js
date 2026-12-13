// Import fail Template_Setup_Wayang.xlsx ke pangkalan data.
// Setiap tab dibaca ikut nama kolum (bukan kedudukan), jadi kolum boleh disusun semula.
const ExcelJS = require('exceljs');
const { saveSettings } = require('./db');
const { toMinutes, parseMissing, parseOptions } = require('./logic');
const { saveLayoutHistory } = require('./orders');

function cellValue(v) {
  if (v === null || v === undefined) return null;
  if (v instanceof Date) return v;
  if (typeof v === 'object') {
    if ('result' in v) return cellValue(v.result);
    if (Array.isArray(v.richText)) return v.richText.map((t) => t.text).join('');
    if ('text' in v) return v.text;
    return null;
  }
  return v;
}

function str(v) {
  const x = cellValue(v);
  if (x === null) return '';
  if (x instanceof Date) return x.toISOString();
  return String(x).trim();
}

function num(v) {
  const x = cellValue(v);
  if (x === null || x === '') return NaN;
  return typeof x === 'number' ? x : Number(String(x).replace(/[^0-9.\-]/g, ''));
}

/** Masa Excel (Date pada 1899-12-30, pecahan hari, atau "20:30") -> "HH:MM". */
function time(v) {
  const x = cellValue(v);
  if (x === null || x === '') return null;
  let mins;
  if (x instanceof Date) mins = x.getUTCHours() * 60 + x.getUTCMinutes() + Math.round(x.getUTCSeconds() / 60);
  else if (typeof x === 'number') mins = Math.round((x % 1) * 1440);
  else {
    const m = String(x).trim().match(/^(\d{1,2})[:.](\d{2})/);
    if (!m) return null;
    mins = Number(m[1]) * 60 + Number(m[2]);
  }
  if (!Number.isFinite(mins) || mins < 0 || mins >= 1440) return null;
  return `${String(Math.floor(mins / 60)).padStart(2, '0')}:${String(mins % 60).padStart(2, '0')}`;
}

/** Tarikh Excel (Date, nombor siri, "14/12/2026" atau "2026-12-14") -> "YYYY-MM-DD". */
function date(v) {
  const x = cellValue(v);
  if (x === null || x === '') return null;
  const p = (n) => String(n).padStart(2, '0');
  if (x instanceof Date) return `${x.getUTCFullYear()}-${p(x.getUTCMonth() + 1)}-${p(x.getUTCDate())}`;
  if (typeof x === 'number') {
    const d = new Date(Date.UTC(1899, 11, 30) + Math.floor(x) * 86400000);
    return `${d.getUTCFullYear()}-${p(d.getUTCMonth() + 1)}-${p(d.getUTCDate())}`;
  }
  let m = String(x).trim().match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
  if (m) return `${m[1]}-${p(m[2])}-${p(m[3])}`;
  m = String(x).trim().match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})/);
  if (m) return `${m[3]}-${p(m[2])}-${p(m[1])}`;
  return null;
}

/** "kiri dan kanan", "Kiri/Kanan", "kanan" -> nilai seragam. */
function normDoor(v) {
  const d = v.toLowerCase();
  if (d.includes('kiri') && d.includes('kanan')) return 'Kiri & Kanan';
  if (d.includes('kanan')) return 'Kanan';
  if (d.includes('kiri') || !d) return 'Kiri';
  return v.charAt(0).toUpperCase() + v.slice(1);
}

/** Baca satu tab sebagai senarai objek {headerText: cellValue, _row}. */
function readSheet(wb, name) {
  const ws = wb.getWorksheet(name);
  if (!ws) return null;
  const headers = [];
  ws.getRow(1).eachCell({ includeEmpty: true }, (cell, col) => {
    headers[col] = str(cell.value).toLowerCase();
  });
  const out = [];
  ws.eachRow({ includeEmpty: false }, (row, idx) => {
    if (idx === 1) return;
    const obj = { _row: idx };
    let any = false;
    headers.forEach((h, col) => {
      if (!h) return;
      const v = row.getCell(col).value;
      obj[h] = v;
      // Kolum formula (auto) tidak dikira sebagai data diisi.
      if (cellValue(v) !== null && cellValue(v) !== '' && !(v && typeof v === 'object' && 'formula' in v)) any = true;
    });
    if (any) out.push(obj);
  });
  return out;
}

/** Cari nilai kolum yang tajuknya bermula dengan awalan tertentu. */
function col(obj, prefix) {
  const key = Object.keys(obj).find((k) => k.startsWith(prefix));
  return key ? obj[key] : null;
}

const ROLE = { dapur: 'kitchen', runner: 'runner', admin: 'admin' };
const SETTING_KEYS = [
  ['tutup order', 'cutoff_minutes'],
  ['had nilai pesanan tunai', 'cash_limit_rm'],
  ['had pesanan serentak', 'max_active_orders'],
  ['satu pesanan aktif', 'one_order_per_seat'],
  ['sasaran masa hantar', 'target_minutes'],
  ['dewan muncul', 'preshow_minutes'],
  ['guna jadual', 'use_schedule'],
  ['waktu buka', 'open_minutes'],
  ['waktu tutup', 'close_minutes'],
  ['sekat kerusi', 'seat_block_minutes'],
];

async function importWorkbook(db, buffer, opts = {}) {
  const wb = new ExcelJS.Workbook();
  try {
    await wb.xlsx.load(buffer);
  } catch {
    return { ok: false, errors: ['Fail ini bukan fail Excel (.xlsx) yang sah.'], counts: {} };
  }

  const errors = [];
  const counts = { halls: 0, seat_rows: 0, showings: 0, menu: 0, staff: 0, settings: 0 };
  const err = (sheet, row, msg) => errors.push(`${sheet} baris ${row}: ${msg}`);

  const halls = readSheet(wb, 'Dewan');
  const seats = readSheet(wb, 'Susun_Atur_Kerusi');
  const shows = readSheet(wb, 'Jadual_Tayangan');
  const menu = readSheet(wb, 'Menu');
  const staff = readSheet(wb, 'Staff');
  const sets = readSheet(wb, 'Tetapan');
  if (![halls, seats, shows, menu, staff, sets].some(Boolean)) {
    return { ok: false, errors: ['Tiada tab yang dikenali. Guna template Template_Setup_Wayang.xlsx.'], counts };
  }

  try {
  db.transaction(() => {
    if (halls) {
      const up = db.prepare(
        `INSERT INTO halls (code, name, door, type, status, note) VALUES (?, ?, ?, ?, ?, ?)
         ON CONFLICT(code) DO UPDATE SET name = excluded.name, door = excluded.door, type = excluded.type, status = excluded.status, note = excluded.note`
      );
      for (const r of halls) {
        const code = str(col(r, 'kod dewan')).toUpperCase();
        const name = str(col(r, 'nama dewan'));
        if (!code || !name) { err('Dewan', r._row, 'Kod Dewan dan Nama Dewan wajib diisi.'); continue; }
        const status = str(col(r, 'status')) === 'Tutup' ? 'Tutup' : 'Aktif';
        up.run(code, name, normDoor(str(col(r, 'pintu'))), str(col(r, 'jenis')), status, str(col(r, 'nota')));
        counts.halls++;
      }
    }

    const hallExists = db.prepare('SELECT 1 FROM halls WHERE code = ?');

    if (seats) {
      // Susun atur untuk dewan yang ada dalam fail diganti sepenuhnya.
      const byHall = new Map();
      for (const r of seats) {
        const hall = str(col(r, 'kod dewan')).toUpperCase();
        const row = str(col(r, 'baris')).toUpperCase();
        const from = num(col(r, 'kerusi dari'));
        const to = num(col(r, 'kerusi hingga'));
        if (!hall || !hallExists.get(hall)) { err('Susun_Atur_Kerusi', r._row, `Kod Dewan "${hall}" tiada dalam tab Dewan.`); continue; }
        if (!/^[A-Z]{1,2}$/.test(row)) { err('Susun_Atur_Kerusi', r._row, 'Baris mesti huruf, cth. A atau AA.'); continue; }
        if (!Number.isInteger(from) || !Number.isInteger(to) || from < 1 || to < from || to > 999) {
          err('Susun_Atur_Kerusi', r._row, 'Kerusi Dari dan Hingga mesti nombor, dan Hingga >= Dari.');
          continue;
        }
        const missing = [...parseMissing(str(col(r, 'kerusi tiada')))].filter((n) => n >= from && n <= to).sort((a, b) => a - b).join(',');
        if (!byHall.has(hall)) byHall.set(hall, []);
        const list = byHall.get(hall);
        if (list.some((x) => x.row === row)) { err('Susun_Atur_Kerusi', r._row, `Baris ${row} berganda untuk ${hall}.`); continue; }
        list.push({ row, from, to, missing, type: str(col(r, 'jenis kerusi')) || 'Biasa' });
      }
      // Tanpa kunci pelan dibuka: tolak import jika susun atur mana-mana dewan berubah (semua dibatalkan).
      if (opts.allowLayout === false) {
        const cur = db.prepare('SELECT row, seat_from AS "from", seat_to AS "to", missing, seat_type AS type FROM seat_rows WHERE hall_code = ? ORDER BY sort, row');
        // Dewan yang belum ada susun atur (setup pertama / dewan baru) dibenarkan.
        const changed = [...byHall].filter(([hall, list]) => {
          const now = cur.all(hall).map((r) => ({ ...r, type: r.type || 'Biasa' }));
          return now.length && JSON.stringify(now) !== JSON.stringify(list);
        }).map(([hall]) => hall);
        if (changed.length) throw Object.assign(new Error('layout_locked'), { halls: changed });
      }
      const del = db.prepare('DELETE FROM seat_rows WHERE hall_code = ?');
      const ins = db.prepare('INSERT INTO seat_rows (hall_code, row, seat_from, seat_to, missing, seat_type, sort) VALUES (?, ?, ?, ?, ?, ?, ?)');
      for (const [hall, list] of byHall) {
        saveLayoutHistory(db, hall, 'Import Excel');
        del.run(hall);
        list.forEach((x, i) => ins.run(hall, x.row, x.from, x.to, x.missing, x.type, i));
        counts.seat_rows += list.length;
      }
    }

    if (shows) {
      const up = db.prepare(
        `INSERT INTO showings (date, hall_code, film, start, end) VALUES (?, ?, ?, ?, ?)
         ON CONFLICT(date, hall_code, start) DO UPDATE SET film = excluded.film, end = excluded.end`
      );
      for (const r of shows) {
        const d = date(col(r, 'tarikh'));
        const hall = str(col(r, 'kod dewan')).toUpperCase();
        const film = str(col(r, 'filem'));
        const start = time(col(r, 'masa mula'));
        const end = time(col(r, 'masa tamat'));
        if (!d) { err('Jadual_Tayangan', r._row, 'Tarikh tidak sah.'); continue; }
        if (!hallExists.get(hall)) { err('Jadual_Tayangan', r._row, `Kod Dewan "${hall}" tiada dalam tab Dewan.`); continue; }
        if (!film) { err('Jadual_Tayangan', r._row, 'Nama filem kosong.'); continue; }
        if (!start || !end || toMinutes(start) === toMinutes(end)) { err('Jadual_Tayangan', r._row, 'Masa mula/tamat tidak sah.'); continue; }
        up.run(d, hall, film, start, end);
        counts.showings++;
      }
    }

    if (menu) {
      const up = db.prepare(
        `INSERT INTO menu (code, name, category, price_cents, size, description, allergens, available, sort, options) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT(code) DO UPDATE SET name = excluded.name, category = excluded.category, price_cents = excluded.price_cents,
           size = excluded.size, description = excluded.description, allergens = excluded.allergens, available = excluded.available,
           sort = excluded.sort, options = excluded.options`
      );
      for (const r of menu) {
        const code = str(col(r, 'kod item')).toUpperCase();
        const name = str(col(r, 'nama item'));
        const price = num(col(r, 'harga'));
        if (!code || !name) { err('Menu', r._row, 'Kod Item dan Nama Item wajib diisi.'); continue; }
        if (!Number.isFinite(price) || price < 0) { err('Menu', r._row, 'Harga tidak sah.'); continue; }
        const available = str(col(r, 'tersedia')).toLowerCase() === 'tidak' ? 0 : 1;
        const options = str(col(r, 'pilihan'));
        if (parseOptions(options).some((g) => !g)) {
          err('Menu', r._row, 'Format Pilihan tidak sah. Contoh: Perisa: Caramel / Butter; Air: Coca-Cola / Sprite');
          continue;
        }
        up.run(code, name, str(col(r, 'kategori')) || 'Lain-lain', Math.round(price * 100), str(col(r, 'saiz')),
          str(col(r, 'penerangan')), str(col(r, 'alahan')), available, r._row, options);
        counts.menu++;
      }
    }

    if (staff) {
      const up = db.prepare(
        `INSERT INTO staff (name, role, phone, shift, active) VALUES (?, ?, ?, ?, 1)
         ON CONFLICT(name) DO UPDATE SET role = excluded.role, phone = excluded.phone, shift = excluded.shift, active = 1`
      );
      for (const r of staff) {
        const name = str(col(r, 'nama'));
        const role = ROLE[str(col(r, 'peranan')).toLowerCase()];
        if (!name) { err('Staff', r._row, 'Nama kosong.'); continue; }
        if (!role) { err('Staff', r._row, 'Peranan mesti Dapur, Runner atau Admin.'); continue; }
        up.run(name.slice(0, 60), role, str(col(r, 'no. telefon')), str(col(r, 'syif')));
        counts.staff++;
      }
    }

    if (sets) {
      const values = {};
      for (const r of sets) {
        const label = str(col(r, 'tetapan')).toLowerCase();
        const match = SETTING_KEYS.find(([p]) => label.startsWith(p));
        if (!match) continue;
        const raw = str(col(r, 'nilai'));
        if (match[1] === 'open_minutes' || match[1] === 'close_minutes') {
          const t = time(col(r, 'nilai'));
          if (!t) { err('Tetapan', r._row, 'Masa tidak sah. Contoh: 10:00'); continue; }
          values[match[1]] = toMinutes(t);
          continue;
        }
        values[match[1]] = /^ya$/i.test(raw) ? 1 : /^tidak$/i.test(raw) ? 0 : num(col(r, 'nilai'));
      }
      counts.settings = Object.keys(saveSettings(db, values)).length;
    }
  })();
  } catch (e) {
    if (e.message !== 'layout_locked') throw e;
    return { ok: false, locked: true, halls: e.halls, errors: [`Susun atur kerusi berubah untuk ${e.halls.join(', ')}. Sahkan PIN dan kod OTP dahulu, kemudian import semula.`], counts: {} };
  }

  return { ok: true, errors, counts };
}

module.exports = { importWorkbook, time, date };
