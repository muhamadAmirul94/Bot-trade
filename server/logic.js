// Peraturan perniagaan yang tidak bergantung pada pangkalan data.
// Semua fungsi di sini "pure" supaya mudah diuji.

const STATUS = {
  NEW: 'new',
  PREPARING: 'preparing',
  READY: 'ready',
  ON_THE_WAY: 'on_the_way',
  DELIVERED: 'delivered',
  CANCELLED: 'cancelled',
};
const ACTIVE_STATUSES = [STATUS.NEW, STATUS.PREPARING, STATUS.READY, STATUS.ON_THE_WAY];
const KITCHEN_STATUSES = [STATUS.NEW, STATUS.PREPARING];

const STATUS_LABEL = {
  new: 'Pesanan diterima',
  preparing: 'Dapur sedang sedia',
  ready: 'Sedia untuk dihantar',
  on_the_way: 'Runner dalam perjalanan',
  delivered: 'Sampai di kerusi',
  cancelled: 'Dibatalkan',
};

// Peralihan status yang dibenarkan untuk butang "seterusnya".
const NEXT_STATUS = {
  new: 'preparing',
  preparing: 'ready',
  ready: 'on_the_way',
};

class RuleError extends Error {
  constructor(message, code = 'rule', params = null) {
    super(message);
    this.code = code;
    this.params = params;
  }
}

/** "f 12", "F-12", "f12" -> { row: 'F', num: 12, label: 'F12' }; null jika format salah. */
function parseSeat(input) {
  if (typeof input !== 'string') return null;
  const m = input.trim().toUpperCase().match(/^([A-Z]{1,2})\s*-?\s*(\d{1,3})$/);
  if (!m) return null;
  const num = Number(m[2]);
  if (num < 1) return null;
  return { row: m[1], num, label: `${m[1]}${num}` };
}

/**
 * Label kerusi untuk kumpulan: ["N2","N3","N4"] -> "N2–N4" (baris sama, bersambung), selain itu "N2, N5, M3".
 * seats kosong -> kerusi utama sahaja.
 */
function seatLabel(seat, seats) {
  const list = seatList(seat, seats);
  if (list.length < 2) return list[0] || seat || '';
  const parsed = list.map(parseSeat).filter(Boolean);
  const sameRow = parsed.every((p) => p.row === parsed[0].row);
  if (sameRow) {
    const nums = parsed.map((p) => p.num).sort((a, b) => a - b);
    if (nums.every((n, i) => i === 0 || n === nums[i - 1] + 1)) return `${parsed[0].row}${nums[0]}–${parsed[0].row}${nums[nums.length - 1]}`;
  }
  return list.join(', ');
}

/** Semua kerusi pesanan (kerusi utama dahulu). */
function seatList(seat, seats) {
  const extra = String(seats || '').split(',').map((x) => x.trim()).filter(Boolean);
  return extra.length ? [...new Set([seat, ...extra])] : [seat];
}

/** "9, 10 ,11" -> Set {9,10,11}. Nilai bukan nombor diabaikan. */
function parseMissing(str) {
  const out = new Set();
  for (const part of String(str || '').split(',')) {
    const n = Number(part.trim());
    if (part.trim() !== '' && Number.isInteger(n) && n > 0) out.add(n);
  }
  return out;
}

/** Bilangan kerusi sebenar dalam satu baris. */
function rowSeatCount(row) {
  const missing = parseMissing(row.missing);
  let count = 0;
  for (let n = row.seat_from; n <= row.seat_to; n++) if (!missing.has(n)) count++;
  return count;
}

/** Semak kerusi wujud dalam susun atur dewan. Pulangkan label kerusi atau buang RuleError. */
function validateSeat(rows, input) {
  const seat = parseSeat(input);
  if (!seat) throw new RuleError('Format kerusi tidak sah. Contoh: F12', 'seat_format');
  const row = rows.find((r) => r.row.toUpperCase() === seat.row);
  if (!row) throw new RuleError(`Baris ${seat.row} tiada dalam dewan ini.`, 'seat_row', { row: seat.row });
  if (seat.num < row.seat_from || seat.num > row.seat_to || parseMissing(row.missing).has(seat.num)) {
    throw new RuleError(`Kerusi ${seat.label} tiada dalam dewan ini.`, 'seat_number', { seat: seat.label });
  }
  return seat.label;
}

/** "HH:MM" -> minit sejak tengah malam. */
function toMinutes(hhmm) {
  const m = String(hhmm).match(/^(\d{1,2}):(\d{2})$/);
  if (!m) return NaN;
  return Number(m[1]) * 60 + Number(m[2]);
}

/** Tarikh tempatan "YYYY-MM-DD" + minit -> Date (ikut zon waktu proses). */
function localDate(dateStr, minutes) {
  const [y, mo, d] = dateStr.split('-').map(Number);
  return new Date(y, mo - 1, d, 0, minutes, 0, 0);
}

function localDateString(date) {
  const p = (n) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${p(date.getMonth() + 1)}-${p(date.getDate())}`;
}

/**
 * Masa penting satu tayangan.
 * Tayangan yang tamat selepas tengah malam (tamat < mula) dikira tamat pada hari esok.
 */
function showingTimes(showing, settings) {
  const startMin = toMinutes(showing.start);
  let endMin = toMinutes(showing.end);
  if (endMin <= startMin) endMin += 24 * 60;
  const start = localDate(showing.date, startMin);
  const end = localDate(showing.date, endMin);
  const opensAt = new Date(start.getTime() - settings.preshow_minutes * 60000);
  const cutoff = new Date(end.getTime() - settings.cutoff_minutes * 60000);
  return { start, end, opensAt, cutoff };
}

const hhmm = (mins) => `${String(Math.floor(mins / 60) % 24).padStart(2, '0')}:${String(mins % 60).padStart(2, '0')}`;

/**
 * Waktu operasi (mod tanpa jadual). Pulangkan { date, start, end, endsAt } jika sekarang dalam waktu
 * buka; date ialah hari operasi (waktu selepas tengah malam dikira hari sebelumnya).
 */
function serviceWindow(now, settings) {
  const open = settings.open_minutes;
  let close = settings.close_minutes;
  if (close <= open) close += 1440;
  for (const back of [0, 1]) {
    const date = localDateString(new Date(now.getTime() - back * 86400000));
    const startsAt = localDate(date, open);
    const endsAt = localDate(date, close);
    if (now >= startsAt && now < endsAt) return { date, start: hhmm(open), end: hhmm(close), endsAt };
  }
  return null;
}

/**
 * Untuk jam undur di skrin staff (mod tanpa jadual): bila pesanan tutup (jika sedang buka)
 * atau bila dibuka semula. Pulangkan { kind: 'close'|'open', at: ms, from: ms } atau null.
 */
function serviceCountdown(now, settings) {
  if (settings.open_minutes % 1440 === settings.close_minutes % 1440) return null; // buka 24 jam
  const w = serviceWindow(now, settings);
  let close = settings.close_minutes;
  if (close <= settings.open_minutes) close += 1440;
  const span = (close - settings.open_minutes) * 60000;
  if (w) return { kind: 'close', at: w.endsAt.getTime(), from: w.endsAt.getTime() - span };
  for (const ahead of [0, 1]) {
    const date = localDateString(new Date(now.getTime() + ahead * 86400000));
    const at = localDate(date, settings.open_minutes).getTime();
    if (at > now.getTime()) {
      // Tempoh tutup = dari waktu tutup terakhir hingga buka seterusnya.
      return { kind: 'open', at, from: at - (1440 * 60000 - span) };
    }
  }
  return null;
}

/** Boleh terima pesanan untuk tayangan ini sekarang? Tayangan tanpa filem = mod tanpa jadual. */
function isOrderable(showing, now, settings) {
  if (!showing.film) {
    const w = !settings.use_schedule && serviceWindow(now, settings);
    return !!w && w.date === showing.date;
  }
  if (settings.use_schedule === 0) return false;
  const t = showingTimes(showing, settings);
  return now >= t.opensAt && now < t.cutoff;
}

/**
 * Kira jumlah pesanan daripada senarai item penonton.
 * items: [{ code, qty }], menu: Map(code -> row menu)
 */
/**
 * Pilihan item, cth. "Perisa: Caramel / Butter; Air: Coca-Cola / Sprite"
 * -> [{ name: 'Perisa', choices: ['Caramel', 'Butter'] }, ...]
 */
function parseOptions(text) {
  return String(text || '')
    .split(/[;\n]/)
    .map((s) => s.trim())
    .filter(Boolean)
    .map((g) => {
      const i = g.indexOf(':');
      if (i < 1) return null;
      const choices = g.slice(i + 1).split(/[/|]/).map((c) => c.trim()).filter(Boolean);
      return choices.length ? { name: g.slice(0, i).trim(), choices } : null;
    });
}

function computeOrder(items, menu) {
  if (!Array.isArray(items) || items.length === 0) throw new RuleError('Pesanan kosong.', 'empty');
  if (items.length > 30) throw new RuleError('Terlalu banyak item.', 'too_many');
  const lines = [];
  let total = 0;
  const seen = new Set();
  for (const it of items) {
    const code = String(it && it.code);
    const qty = Number(it && it.qty);
    if (!Number.isInteger(qty) || qty < 1 || qty > 20) throw new RuleError('Kuantiti tidak sah.', 'qty');
    const m = menu.get(code);
    if (!m) throw new RuleError('Item tidak dijumpai.', 'item');
    if (!m.available) throw new RuleError(`${m.name} sudah habis.`, 'sold_out', { item: m.name });
    const chosen = (it && typeof it.options === 'object' && it.options) || {};
    const picks = parseOptions(m.options).filter(Boolean).map((g) => {
      const c = chosen[g.name];
      if (!g.choices.includes(c)) throw new RuleError(`Sila pilih ${g.name.toLowerCase()} untuk ${m.name}.`, 'option', { group: g.name, item: m.name });
      return c;
    });
    const key = [code, ...picks].join('|');
    if (seen.has(key)) throw new RuleError('Item berganda dalam pesanan.', 'dup');
    seen.add(key);
    const lineTotal = m.price_cents * qty;
    total += lineTotal;
    lines.push({ code, name: m.name, size: m.size || '', options: picks.join(', '), qty, price_cents: m.price_cents, line_cents: lineTotal });
  }
  return { lines, total_cents: total };
}

/** Anggaran minit sebelum sampai, untuk paparan penonton. */
function etaMinutes(order, now, settings) {
  const minsSince = (ts) => (now.getTime() - ts) / 60000;
  // Masa tambahan dari staff (makanan perlu dimasak) memanjangkan sasaran.
  const target = settings.target_minutes + (order.extra_minutes || 0);
  switch (order.status) {
    case STATUS.NEW:
      return Math.max(4, Math.round(target - minsSince(order.created_at)));
    case STATUS.PREPARING:
      return Math.max(3, Math.round(target - minsSince(order.created_at)));
    case STATUS.READY:
      return 2;
    case STATUS.ON_THE_WAY:
      return Math.max(1, Math.round(2 - minsSince(order.picked_at || now.getTime())));
    default:
      return 0;
  }
}

function formatRM(cents) {
  return `RM${(cents / 100).toFixed(2)}`;
}

/**
 * Pintu yang runner patut guna. Untuk dewan berpintu dua ("Kiri & Kanan"), pilih yang paling dekat:
 * kerusi bernombor kecil di belah kiri (menghadap skrin), sama seperti peta tracking.
 */
function entrySide(door, seatLabel, maxSeat) {
  const d = String(door || '').toLowerCase();
  const kiri = d.includes('kiri');
  const kanan = d.includes('kanan');
  if (kiri && kanan) {
    const seat = parseSeat(seatLabel);
    if (!seat || !maxSeat) return 'Kiri';
    return seat.num <= (maxSeat + 1) / 2 ? 'Kiri' : 'Kanan';
  }
  if (kanan) return 'Kanan';
  if (kiri) return 'Kiri';
  return door || 'Kiri';
}

module.exports = {
  entrySide,
  serviceWindow,
  serviceCountdown,
  parseOptions,
  STATUS,
  STATUS_LABEL,
  NEXT_STATUS,
  ACTIVE_STATUSES,
  KITCHEN_STATUSES,
  RuleError,
  parseSeat,
  parseMissing,
  rowSeatCount,
  validateSeat,
  seatLabel,
  seatList,
  toMinutes,
  localDate,
  localDateString,
  showingTimes,
  isOrderable,
  computeOrder,
  etaMinutes,
  formatRM,
};
