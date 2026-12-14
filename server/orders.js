const crypto = require('crypto');
const { getSettings } = require('./db');
const L = require('./logic');

const { STATUS, RuleError } = L;

function orderNumber(id) {
  return `A${String(id).padStart(3, '0')}`;
}

function hallRows(db, hallCode) {
  return db.prepare('SELECT row, seat_from, seat_to, missing, seat_type FROM seat_rows WHERE hall_code = ? ORDER BY sort, row').all(hallCode);
}

/** Susun atur untuk pelan dewan di pelayar: setiap baris membawa lorong dewan (kosong = auto). */
function clientRows(db, hallCode) {
  const h = db.prepare('SELECT aisles FROM halls WHERE code = ?').get(hallCode);
  const aisles = (h && h.aisles) || '';
  return hallRows(db, hallCode).map((r) => ({ row: r.row, from: r.seat_from, to: r.seat_to, missing: r.missing, type: r.seat_type || '', ...(aisles ? { aisles } : {}) }));
}

/** Simpan susun atur semasa dewan ke sejarah (maks 20 versi setiap dewan). */
function saveLayoutHistory(db, hallCode, by, now = Date.now()) {
  const h = db.prepare('SELECT code, name, door, type, note, aisles FROM halls WHERE code = ?').get(hallCode);
  if (!h) return;
  const rows = hallRows(db, hallCode);
  if (!rows.length) return;
  db.prepare('INSERT INTO hall_layout_history (hall_code, saved_at, saved_by, data) VALUES (?, ?, ?, ?)')
    .run(hallCode, now, String(by || '').slice(0, 60), JSON.stringify({ hall: h, rows }));
  db.prepare(`DELETE FROM hall_layout_history WHERE hall_code = ? AND id NOT IN
    (SELECT id FROM hall_layout_history WHERE hall_code = ? ORDER BY saved_at DESC, id DESC LIMIT 20)`).run(hallCode, hallCode);
}

function menuMap(db) {
  const map = new Map();
  for (const m of db.prepare('SELECT * FROM menu').all()) map.set(m.code, m);
  return map;
}

/** Tayangan yang boleh terima pesanan sekarang, untuk skrin pertama penonton. */
function orderableShowings(db, now = new Date()) {
  const settings = getSettings(db);
  const rowsOf = (code) => clientRows(db, code);

  // Mod tanpa jadual: setiap dewan aktif (yang ada susun atur) dibuka sepanjang waktu operasi.
  if (!settings.use_schedule) {
    const w = L.serviceWindow(now, settings);
    if (!w) return [];
    const halls = db
      .prepare(
        `SELECT h.code, h.name FROM halls h WHERE h.status = 'Aktif'
         AND EXISTS (SELECT 1 FROM seat_rows r WHERE r.hall_code = h.code) ORDER BY h.rowid`
      )
      .all();
    const find = db.prepare("SELECT id FROM showings WHERE date = ? AND hall_code = ? AND film = ''");
    const ins = db.prepare("INSERT OR IGNORE INTO showings (date, hall_code, film, start, end) VALUES (?, ?, '', ?, ?)");
    return halls.map((h) => {
      let row = find.get(w.date, h.code);
      if (!row) {
        ins.run(w.date, h.code, w.start, w.end);
        row = find.get(w.date, h.code);
      }
      return { id: row.id, hall_code: h.code, hall_name: h.name, film: '', start: '', end: '', cutoff: w.endsAt.getTime(), rows: rowsOf(h.code) };
    }).filter((s) => s.id);
  }

  const today = L.localDateString(now);
  const yesterday = L.localDateString(new Date(now.getTime() - 86400000));
  const rows = db
    .prepare(
      `SELECT s.*, h.name AS hall_name, h.door FROM showings s JOIN halls h ON h.code = s.hall_code
       WHERE s.date IN (?, ?) AND h.status = 'Aktif' AND s.film != '' ORDER BY s.date, s.start`
    )
    .all(yesterday, today);
  return rows
    .filter((s) => L.isOrderable(s, now, settings))
    .map((s) => {
      const t = L.showingTimes(s, settings);
      return {
        id: s.id,
        hall_code: s.hall_code,
        hall_name: s.hall_name,
        film: s.film,
        start: s.start,
        end: s.end,
        cutoff: t.cutoff.getTime(),
        rows: rowsOf(s.hall_code),
      };
    });
}

/** Kumpulan: beberapa kerusi dalam satu pesanan (dihantar ke kerusi utama). Kerusi tambahan disusun (baris, nombor); kerusi utama kekal di depan. */
function groupSeats(hallLayout, seat, seats, settings) {
  const extra = Array.isArray(seats) ? seats : [];
  const seatKey = (x) => { const p = L.parseSeat(x); return [p.row.length, p.row, p.num]; };
  const cmp = (x, y) => { const a = seatKey(x); const b = seatKey(y); return a[0] - b[0] || a[1].localeCompare(b[1]) || a[2] - b[2]; };
  const all = [...new Set([seat, ...extra.map((x) => L.validateSeat(hallLayout, String(x))).sort(cmp)])];
  const maxSeats = Math.max(1, settings.group_max_seats || 1);
  if (all.length > maxSeats) throw new RuleError(`Maksimum ${maxSeats} kerusi untuk satu pesanan.`, 'group_max', { max: maxSeats });
  return all;
}

/**
 * Status kerusi live untuk satu tayangan: kerusi yang ada pesanan aktif (taken) dan kerusi yang
 * disekat sementara kerana tiada orang semasa hantar (blocked). Dipapar di pelan penonton.
 */
/** Kerusi dewan yang sedang ditutup admin (rosak dsb.). Pulang Map(kerusi -> { reason, until }). */
function seatsOff(db, hallCode, now = new Date()) {
  const out = new Map();
  db.prepare('SELECT seat, reason, until FROM seat_off WHERE hall_code = ? AND (until IS NULL OR until > ?)').all(hallCode, now.getTime())
    .forEach((r) => out.set(r.seat, { reason: r.reason, until: r.until }));
  return out;
}
function assertSeatsOn(db, hallCode, seats, now) {
  const off = seatsOff(db, hallCode, now);
  const bad = seats.find((s) => off.has(s));
  if (bad) throw new RuleError(`Kerusi ${bad} ditutup buat sementara waktu (rosak). Sila pilih kerusi lain.`, 'seat_off', { seat: bad });
}

function seatStatus(db, showingId, now = new Date()) {
  const settings = getSettings(db);
  const taken = new Set();
  db.prepare(`SELECT seat, seats FROM orders WHERE showing_id = ? AND status IN (${L.ACTIVE_STATUSES.map(() => '?').join(',')})`)
    .all(Number(showingId), ...L.ACTIVE_STATUSES)
    .forEach((r) => L.seatList(r.seat, r.seats).forEach((x) => taken.add(x)));
  const since = now.getTime() - settings.seat_block_minutes * 60000;
  const blocked = db.prepare('SELECT seat FROM blocked_seats WHERE showing_id = ? AND created_at > ?').all(Number(showingId), since).map((r) => r.seat);
  const sh = db.prepare('SELECT hall_code FROM showings WHERE id = ?').get(Number(showingId));
  const off = sh ? [...seatsOff(db, sh.hall_code, now).keys()] : [];
  return { taken: [...taken], blocked, off, one: !!settings.one_order_per_seat };
}

function createOrder(db, input, now = new Date()) {
  const settings = getSettings(db);
  const tx = db.transaction(() => {
    const showing = db
      .prepare('SELECT s.*, h.status AS hall_status FROM showings s JOIN halls h ON h.code = s.hall_code WHERE s.id = ?')
      .get(Number(input.showingId));
    if (!showing || showing.hall_status !== 'Aktif') throw new RuleError('Tayangan tidak dijumpai.', 'showing');
    if (!L.isOrderable(showing, now, settings)) {
      throw new RuleError('Pesanan untuk tayangan ini sudah ditutup.', 'closed');
    }

    const hallLayout = hallRows(db, showing.hall_code);
    const seat = L.validateSeat(hallLayout, input.seat);
    const all = groupSeats(hallLayout, seat, input.seats, settings);
    assertSeatsOn(db, showing.hall_code, all, now);

    const blockQ = db.prepare('SELECT created_at FROM blocked_seats WHERE showing_id = ? AND seat = ?');
    for (const s of all) {
      const block = blockQ.get(showing.id, s);
      // Sekatan sementara sahaja (lalai 2 minit): penonton mungkin ke tandas, boleh pesan semula selepas itu.
      if (block && now.getTime() - block.created_at < settings.seat_block_minutes * 60000) {
        throw new RuleError('Kerusi ini disekat sebentar kerana tiada orang semasa penghantaran. Cuba lagi dalam beberapa minit.', 'blocked');
      }
    }

    const active = L.ACTIVE_STATUSES.map(() => '?').join(',');
    // "Pesan lagi" dari pesanan sendiri: dibenarkan walaupun pesanan pertama masih dalam perjalanan.
    if (settings.one_order_per_seat && !input.groupId) {
      const taken = new Set();
      db.prepare(`SELECT seat, seats FROM orders WHERE showing_id = ? AND status IN (${active})`)
        .all(showing.id, ...L.ACTIVE_STATUSES)
        .forEach((r) => L.seatList(r.seat, r.seats).forEach((x) => taken.add(x)));
      const clash = all.find((x) => taken.has(x));
      if (clash) {
        throw all.length > 1
          ? new RuleError(`Kerusi ${clash} sudah ada pesanan yang sedang diproses.`, 'duplicate_seat', { seat: clash })
          : new RuleError('Kerusi ini sudah ada pesanan yang sedang diproses.', 'duplicate');
      }
    }

    // Perlindungan pesanan palsu: had pesanan aktif setiap telefon, dan telefon yang pernah 'tiada orang' disekat sementara.
    const device = String(input.device || '');
    if (device) {
      const ban = db.prepare('SELECT blocked_at FROM blocked_devices WHERE device = ?').get(device);
      if (ban && now.getTime() - ban.blocked_at < settings.seat_block_minutes * 60000) {
        throw new RuleError('Telefon ini disekat sebentar kerana tiada orang di kerusi semasa penghantaran. Cuba lagi dalam beberapa minit.', 'device_blocked');
      }
      const mine = db.prepare(`SELECT COUNT(*) AS n FROM orders WHERE device = ? AND status IN (${active})`).get(device, ...L.ACTIVE_STATUSES).n;
      if (settings.device_active_limit > 0 && mine >= settings.device_active_limit) {
        throw new RuleError('Anda sudah ada pesanan yang sedang diproses. Tunggu sehingga ia sampai.', 'device_limit');
      }
    }

    const kitchen = L.KITCHEN_STATUSES.map(() => '?').join(',');
    const busy = db.prepare(`SELECT COUNT(*) AS n FROM orders WHERE status IN (${kitchen})`).get(...L.KITCHEN_STATUSES).n;
    if (busy >= settings.max_active_orders) {
      throw new RuleError('Dapur sedang penuh. Sila cuba lagi dalam beberapa minit.', 'busy');
    }

    const { lines, total_cents } = L.computeOrder(input.items, menuMap(db));

    const payment = input.payment === 'cash' ? 'cash' : input.payment === 'qr' ? 'qr' : null;
    if (!payment) throw new RuleError('Pilih cara bayar.', 'payment');
    if (payment === 'cash' && settings.cash_limit_rm > 0 && total_cents > settings.cash_limit_rm * 100) {
      throw new RuleError(`Pesanan tunai maksimum RM${settings.cash_limit_rm}. Sila pilih DuitNow QR.`, 'cash_limit', { limit: settings.cash_limit_rm });
    }

    const note = String(input.note || '').trim().slice(0, 120);
    // Nama pendek sahaja: buang aksara kawalan dan ruang berlebihan.
    const name = String(input.name || '').replace(/[\u0000-\u001f\u007f<>]/g, '').replace(/\s+/g, ' ').trim().slice(0, 30);
    const token = crypto.randomBytes(12).toString('hex');
    const info = db
      .prepare(
        `INSERT INTO orders (token, showing_id, hall_code, seat, items, total_cents, payment_method, note, status, created_at, device, customer_name, group_id, seats)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(token, showing.id, showing.hall_code, seat, JSON.stringify(lines), total_cents, payment, note, STATUS.NEW, now.getTime(), device, name, input.groupId || null, all.length > 1 ? all.join(',') : '');
    return { id: Number(info.lastInsertRowid), token };
  });
  return tx();
}

/**
 * Penonton tambah item ke pesanan yang sama (sebelum siap). Item baru ditanda `added` (kali ke-berapa)
 * supaya candy bar nampak; item yang sama dengan pilihan yang sama digabung kuantitinya.
 */
const ADD_STATUSES = [STATUS.NEW, STATUS.PREPARING];
// Selepas siap/dihantar/sampai: penonton boleh "pesan lagi" (pesanan baru dalam kumpulan yang sama).
const AGAIN_STATUSES = [STATUS.READY, STATUS.ON_THE_WAY, STATUS.DELIVERED];

/**
 * Penonton batal sendiri: hanya dalam customer_cancel_minutes selepas pesan, dan hanya selagi
 * candy bar belum mula sedia (status Baru). Sebab wajib supaya candy bar tahu.
 */
function customerCancel(db, id, reason, now = new Date()) {
  const mins = getSettings(db).customer_cancel_minutes;
  if (!mins) throw new RuleError('Pembatalan oleh penonton tidak dibenarkan. Sila hubungi candy bar.', 'cancel_off');
  const why = String(reason || '').replace(/[\u0000-\u001f\u007f<>]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 120);
  if (why.length < 2) throw new RuleError('Sila beritahu sebab pembatalan.', 'reason');
  return db.transaction(() => {
    const o = requireOrder(db, id);
    if (o.status === STATUS.CANCELLED) throw new RuleError('Pesanan ini sudah dibatalkan.', 'state');
    if (o.status !== STATUS.NEW) throw new RuleError('Candy bar sudah mula menyediakan pesanan anda. Pesanan tidak boleh dibatalkan lagi.', 'cancel_started');
    if (now.getTime() - o.created_at > mins * 60000) throw new RuleError(`Masa untuk batal (${mins} minit) sudah tamat.`, 'cancel_late', { minutes: mins });
    const r = db.prepare(`UPDATE orders SET status = 'cancelled', cancel_reason = ?, cancelled_at = ?, cancelled_by_customer = 1 WHERE id = ? AND status = 'new'`)
      .run(why, now.getTime(), o.id);
    if (r.changes !== 1) throw new RuleError('Candy bar sudah mula menyediakan pesanan anda. Pesanan tidak boleh dibatalkan lagi.', 'cancel_started');
    return getOrderRow(db, o.id);
  })();
}

/**
 * Penonton tersalah pilih dewan/kerusi: tukar sendiri sebelum pesanan sampai (had customer_move_limit kali).
 * Pesanan lain dalam kumpulan yang sama (ke kerusi yang sama, belum sampai) ikut sekali.
 * Candy bar dapat alarm kuat (moved_at) dengan kerusi lama (moved_from).
 */
/**
 * Pesanan ke berapa penonton ini ke kerusi yang sama dalam tayangan yang sama (tidak kira yang dibatalkan).
 * Penonton sama = kumpulan pesanan sama ("Pesan lagi") atau telefon sama. 1 = pesanan pertama.
 */
function visitNo(db, o) {
  const root = o.group_id || o.id;
  return db.prepare(`SELECT COUNT(*) AS n FROM orders WHERE showing_id = ? AND seat = ? AND status <> 'cancelled' AND id <= ?
    AND (id = ? OR group_id = ? OR (device <> '' AND device = ?))`).get(o.showing_id, o.seat, o.id, root, root, o.device || '').n || 1;
}

/** Semua tukar dewan/kerusi: [{at, from, to}] (lama dahulu). Pesanan lama tanpa log: guna moved_from sahaja. */
function movesOf(o) {
  try { const a = JSON.parse(o.move_log || '[]'); if (Array.isArray(a) && a.length) return a; } catch { /* abaikan */ }
  return o.moved_at && o.moved_from ? [{ at: o.moved_at, from: o.moved_from, to: '' }] : [];
}
// Selepas crew keluar hantar (on_the_way), kerusi tidak boleh ditukar lagi.
const MOVE_STATUSES = [STATUS.NEW, STATUS.PREPARING, STATUS.READY];
function moveOrder(db, id, input, now = new Date()) {
  const settings = getSettings(db);
  const limit = settings.customer_move_limit;
  if (!limit) throw new RuleError('Tukar kerusi tidak dibenarkan. Sila hubungi candy bar.', 'move_off');
  return db.transaction(() => {
    const o = requireOrder(db, id);
    if (!MOVE_STATUSES.includes(o.status)) throw new RuleError('Pesanan ini sudah sampai atau dibatalkan. Kerusi tidak boleh ditukar.', 'move_state');
    if ((o.move_count || 0) >= limit) throw new RuleError('Kerusi sudah ditukar. Sila hubungi candy bar untuk tukar lagi.', 'move_limit');
    const sid = Number(input.showingId) || o.showing_id;
    const showing = db
      .prepare('SELECT s.*, h.status AS hall_status, h.name AS hall_name FROM showings s JOIN halls h ON h.code = s.hall_code WHERE s.id = ?')
      .get(sid);
    if (!showing || showing.hall_status !== 'Aktif') throw new RuleError('Tayangan tidak dijumpai.', 'showing');
    // Dewan lain: mesti masih dibuka untuk pesanan. Dewan sama: tukar kerusi sahaja dibenarkan.
    if (showing.id !== o.showing_id && !L.isOrderable(showing, now, settings)) {
      throw new RuleError('Pesanan untuk tayangan ini sudah ditutup.', 'closed');
    }
    const seat = L.validateSeat(hallRows(db, showing.hall_code), input.seat);
    const all = groupSeats(hallRows(db, showing.hall_code), seat, input.seats, settings);
    assertSeatsOn(db, showing.hall_code, all, now);
    const before = L.seatList(o.seat, o.seats);
    if (showing.id === o.showing_id && all.join(',') === before.join(',')) {
      throw new RuleError('Itu kerusi yang sama. Pilih dewan atau kerusi lain.', 'move_same');
    }
    const blockQ = db.prepare('SELECT created_at FROM blocked_seats WHERE showing_id = ? AND seat = ?');
    for (const s of all) {
      const block = blockQ.get(showing.id, s);
      if (block && now.getTime() - block.created_at < settings.seat_block_minutes * 60000) {
        throw new RuleError('Kerusi ini disekat sebentar kerana tiada orang semasa penghantaran. Cuba lagi dalam beberapa minit.', 'blocked');
      }
    }
    const root = o.group_id || o.id;
    const mates = db
      .prepare(`SELECT id FROM orders WHERE (id = ? OR group_id = ?) AND showing_id = ? AND seat = ? AND status IN (${MOVE_STATUSES.map(() => '?').join(',')})`)
      .all(root, root, o.showing_id, o.seat, ...MOVE_STATUSES).map((r) => r.id);
    if (!mates.includes(o.id)) mates.push(o.id);
    if (settings.one_order_per_seat) {
      const active = L.ACTIVE_STATUSES.map(() => '?').join(',');
      const taken = new Set();
      db.prepare(`SELECT id, group_id, seat, seats FROM orders WHERE showing_id = ? AND status IN (${active})`)
        .all(showing.id, ...L.ACTIVE_STATUSES)
        .filter((r) => (r.group_id || r.id) !== root)
        .forEach((r) => L.seatList(r.seat, r.seats).forEach((x) => taken.add(x)));
      const clash = all.find((x) => taken.has(x));
      if (clash) {
        throw all.length > 1
          ? new RuleError(`Kerusi ${clash} sudah ada pesanan yang sedang diproses.`, 'duplicate_seat', { seat: clash })
          : new RuleError('Kerusi ini sudah ada pesanan yang sedang diproses.', 'duplicate');
      }
    }
    const from = `${o.hall_name} · ${L.seatLabel(o.seat, o.seats)}`;
    const seatsCol = all.length > 1 ? all.join(',') : '';
    const to = `${showing.hall_name} · ${L.seatLabel(seat, seatsCol)}`;
    const up = db.prepare('UPDATE orders SET showing_id = ?, hall_code = ?, seat = ?, seats = ?, moved_at = ?, moved_from = ?, move_count = move_count + 1, move_log = ? WHERE id = ?');
    const logQ = db.prepare('SELECT move_log, moved_at, moved_from FROM orders WHERE id = ?');
    for (const m of mates) {
      // Rekod kekal setiap tukar (elak pertikaian: "saya tak pernah tukar kerusi").
      const log = [...movesOf(logQ.get(m)), { at: now.getTime(), from, to }].slice(-20);
      up.run(showing.id, showing.hall_code, seat, seatsCol, now.getTime(), from, JSON.stringify(log), m);
    }
    return { order: getOrderRow(db, o.id), ids: mates };
  })();
}

/**
 * Padam semua data pesanan (untuk bersihkan data ujian sebelum mula operasi sebenar).
 * Menu, dewan, susun atur, tayangan, staff dan tetapan TIDAK disentuh.
 * Nombor pesanan bermula semula dari A001.
 */
function clearTestData(db) {
  return db.transaction(() => {
    const orders = db.prepare('DELETE FROM orders').run().changes;
    const seats = db.prepare('DELETE FROM blocked_seats').run().changes;
    const devices = db.prepare('DELETE FROM blocked_devices').run().changes;
    return { orders, seats, devices };
  })();
}

/** Penonton beri rating (1-5 bintang + komen pendek) selepas pesanan sampai. Sekali sahaja. */
function rateOrder(db, id, stars, note, now = new Date()) {
  const o = requireOrder(db, id);
  if (o.status !== STATUS.DELIVERED) throw new RuleError('Rating boleh diberi selepas pesanan sampai.', 'rate_state');
  if (o.rating) throw new RuleError('Terima kasih, rating anda sudah diterima.', 'rated');
  const n = Number(stars);
  if (!Number.isInteger(n) || n < 1 || n > 5) throw new RuleError('Pilih 1 hingga 5 bintang.', 'stars');
  const text = String(note || '').replace(/[\u0000-\u001f\u007f<>]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 200);
  db.prepare('UPDATE orders SET rating = ?, rating_note = ?, rated_at = ? WHERE id = ?').run(n, text, now.getTime(), o.id);
  return getOrderRow(db, o.id);
}

/** Semua pesanan penonton yang sama (pesanan pertama + pesanan berulang), ikut masa. */
function groupOf(db, order) {
  const root = order.group_id || order.id;
  return db.prepare('SELECT id, token, status, total_cents, created_at FROM orders WHERE id = ? OR group_id = ? ORDER BY id').all(root, root);
}

/** Pesanan baru oleh penonton yang sama, ke kerusi dan tayangan yang sama. */
function reorder(db, parent, input, now = new Date()) {
  if (!AGAIN_STATUSES.includes(parent.status) && !ADD_STATUSES.includes(parent.status)) {
    throw new RuleError('Pesanan ini tidak boleh diulang.', 'again_state');
  }
  return createOrder(db, {
    ...input,
    showingId: parent.showing_id,
    seat: parent.seat,
    seats: L.seatList(parent.seat, parent.seats),
    name: input.name || parent.customer_name || '',
    groupId: parent.group_id || parent.id,
  }, now);
}
function addToOrder(db, id, items, now = new Date()) {
  const settings = getSettings(db);
  const tx = db.transaction(() => {
    const o = requireOrder(db, id);
    if (!ADD_STATUSES.includes(o.status)) {
      throw new RuleError('Pesanan ini sudah siap atau sedang dihantar. Buat pesanan baru selepas ia sampai.', 'add_state');
    }
    if ((o.add_count || 0) >= 5) throw new RuleError('Tidak boleh tambah lagi untuk pesanan ini.', 'add_limit');
    const { lines } = L.computeOrder(items, menuMap(db));
    const round = (o.add_count || 0) + 1;
    const cur = JSON.parse(o.items);
    for (const l of lines) {
      const same = cur.find((c) => c.code === l.code && (c.options || '') === (l.options || '') && c.added === round);
      if (same) { same.qty += l.qty; same.line_cents += l.line_cents; } else cur.push({ ...l, added: round });
    }
    if (cur.reduce((a, l) => a + l.qty, 0) > 60) throw new RuleError('Terlalu banyak item.', 'too_many');
    const total = cur.reduce((a, l) => a + l.line_cents, 0);
    if (o.payment_method === 'cash' && settings.cash_limit_rm > 0 && total > settings.cash_limit_rm * 100) {
      throw new RuleError(`Pesanan tunai maksimum RM${settings.cash_limit_rm}. Kurangkan item, atau buat pesanan baru dengan DuitNow QR.`, 'cash_limit', { limit: settings.cash_limit_rm });
    }
    db.prepare('UPDATE orders SET items = ?, total_cents = ?, added_at = ?, add_count = ? WHERE id = ?')
      .run(JSON.stringify(cur), total, now.getTime(), round, o.id);
    return getOrderRow(db, o.id);
  });
  return tx();
}

function getOrderRow(db, id) {
  return db
    .prepare(
      `SELECT o.*, s.film, s.start, s.end, s.date, h.name AS hall_name, h.door,
       (SELECT MAX(seat_to) FROM seat_rows sr WHERE sr.hall_code = o.hall_code) AS max_seat, r.name AS runner_name
       FROM orders o JOIN showings s ON s.id = o.showing_id JOIN halls h ON h.code = o.hall_code
       LEFT JOIN staff r ON r.id = o.runner_id WHERE o.id = ?`
    )
    .get(Number(id));
}

/** Paparan untuk penonton: tiada maklumat dalaman. */
/**
 * Trip crew: pesanan lain yang dibawa crew yang sama dalam satu perjalanan (diambil dalam 10 minit
 * antara satu sama lain), di dewan ini dan di dewan lain. Penonton hanya dapat lokasi kerusi (dewan ini)
 * atau nama dewan + bilangan (dewan lain), dan sama ada sudah sampai: tiada nombor pesanan, nama atau
 * item orang lain. Pintu ikut formula peta runner.
 */
const TRIP_WINDOW = 10 * 60000;
function tripRows(db, order) {
  if (!order.picked_at || ![STATUS.ON_THE_WAY, STATUS.DELIVERED].includes(order.status)) return [];
  return db.prepare(
    `SELECT o.id, o.seat, o.seats, o.status, o.picked_at, o.hall_code, h.name AS hall_name FROM orders o JOIN halls h ON h.code = o.hall_code
     WHERE o.runner_id IS ? AND o.picked_at BETWEEN ? AND ?
     AND o.status IN ('on_the_way','delivered') AND (o.status = 'on_the_way' OR o.delivered_at >= ?) ORDER BY o.id`
  ).all(order.runner_id ?? null, order.picked_at - TRIP_WINDOW, order.picked_at + TRIP_WINDOW, order.picked_at - TRIP_WINDOW);
}
function tripOf(db, order) {
  const all = tripRows(db, order);
  if (!all.some((r) => r.id !== order.id)) return null;
  const rows = all.filter((r) => r.hall_code === order.hall_code);
  const num = (x) => Number(String(x || '').replace(/^[A-Za-z]+/, '')) || 0;
  const d = String(order.door || '').toLowerCase();
  let entry = L.entrySide(order.door, order.seat, order.max_seat);
  if (d.includes('kiri') && d.includes('kanan') && new Set(rows.map((r) => String(r.seat).toUpperCase())).size > 1) {
    const avg = rows.reduce((a, r) => a + num(r.seat), 0) / rows.length;
    entry = avg <= ((order.max_seat || 0) + 1) / 2 ? 'Kiri' : 'Kanan';
  }
  // Dewan lain: satu baris setiap dewan: bilangan kerusi (unik), bilangan pesanan dan berapa pesanan sudah sampai.
  const other = new Map();
  all.filter((r) => r.hall_code !== order.hall_code).forEach((r) => {
    if (!other.has(r.hall_code)) other.set(r.hall_code, { hall: r.hall_name, seats: new Map(), orders: 0, done: 0 });
    const h = other.get(r.hall_code);
    const k = String(r.seat).toUpperCase();
    h.seats.set(k, (h.seats.get(k) ?? true) && r.status === STATUS.DELIVERED);
    h.orders += 1;
    if (r.status === STATUS.DELIVERED) h.done += 1;
  });
  return {
    entry,
    picked_at: Math.min(...all.map((r) => r.picked_at)),
    stops: rows.map((r) => ({ seat: r.seat, seats: L.seatList(r.seat, r.seats), done: r.status === STATUS.DELIVERED, mine: r.id === order.id })),
    elsewhere: [...other.values()].map((h) => ({ hall: h.hall, stops: h.seats.size, orders: h.orders, done: h.done })),
  };
}
/** Id pesanan dalam trip yang sama (untuk tolak kemas kini kepada penonton lain bila satu hentian berubah). */
function tripMates(db, order) {
  return tripRows(db, order).map((r) => r.id).filter((id) => id !== order.id);
}

function publicView(db, order, now = new Date()) {
  const settings = getSettings(db);
  return {
    id: order.id,
    number: orderNumber(order.id),
    hall_name: order.hall_name,
    hall_code: order.hall_code,
    showing_id: order.showing_id,
    door: order.door,
    entry: L.entrySide(order.door, order.seat, order.max_seat),
    film: order.film,
    seat: order.seat,
    seats: L.seatList(order.seat, order.seats),
    seat_label: L.seatLabel(order.seat, order.seats),
    items: JSON.parse(order.items),
    total_cents: order.total_cents,
    payment_method: order.payment_method,
    note: order.note,
    status: order.status,
    status_label: L.STATUS_LABEL[order.status],
    eta_minutes: L.etaMinutes(order, now, settings),
    runner_name: order.runner_name ? order.runner_name.replace(/\s*\(.*\)\s*$/, '') : null,
    paid: !!order.paid,
    paid_method: order.paid ? order.paid_method : null,
    cancel_reason: order.status === STATUS.CANCELLED ? order.cancel_reason : null,
    customer_name: order.customer_name || '',
    // Butang panggil candy bar: boleh ditekan sekali bila pesanan masih baru selepas nudge_minutes.
    can_add: ADD_STATUSES.includes(order.status) && (order.add_count || 0) < 5,
    can_reorder: AGAIN_STATUSES.includes(order.status),
    cancel_until: order.status === STATUS.NEW && settings.customer_cancel_minutes > 0 ? order.created_at + settings.customer_cancel_minutes * 60000 : null,
    cancelled_by_customer: !!order.cancelled_by_customer,
    can_move: MOVE_STATUSES.includes(order.status) && settings.customer_move_limit > 0 && (order.move_count || 0) < settings.customer_move_limit,
    moved: order.moved_at ? { at: order.moved_at, from: order.moved_from } : null,
    moves: movesOf(order),
    visit: visitNo(db, order),
    cancelled_at: order.cancelled_at || null,
    rating: order.rating ? { stars: order.rating, note: order.rating_note || '' } : null,
    group: groupOf(db, order).map((g) => ({ id: g.id, number: orderNumber(g.id), token: g.token, status: g.status, status_label: L.STATUS_LABEL[g.status], total_cents: g.total_cents, created_at: g.created_at })),
    add_count: order.add_count || 0,
    nudge: {
      after: settings.nudge_minutes > 0 ? order.created_at + settings.nudge_minutes * 60000 : null,
      at: order.nudged_at || null,
      ack: order.nudge_ack_at || null,
    },
    delay: order.extra_minutes ? { minutes: order.extra_minutes, note: order.delay_note || '', at: order.delayed_at } : null,
    times: {
      created: order.created_at,
      preparing: order.preparing_at,
      ready: order.ready_at,
      on_the_way: order.picked_at,
      delivered: order.delivered_at,
    },
    rows: clientRows(db, order.hall_code),
    trip: tripOf(db, order),
  };
}

function staffView(order, now = new Date(), settings) {
  return {
    id: order.id,
    number: orderNumber(order.id),
    hall_code: order.hall_code,
    hall_name: order.hall_name,
    door: order.door,
    entry: L.entrySide(order.door, order.seat, order.max_seat),
    film: order.film,
    seat: order.seat,
    seats: L.seatList(order.seat, order.seats),
    seat_label: L.seatLabel(order.seat, order.seats),
    items: JSON.parse(order.items),
    total_cents: order.total_cents,
    payment_method: order.payment_method,
    note: order.note,
    status: order.status,
    runner_id: order.runner_id,
    runner_name: order.runner_name,
    created_at: order.created_at,
    picked_at: order.picked_at,
    ready_at: order.ready_at,
    delivered_at: order.delivered_at,
    paid: !!order.paid,
    paid_method: order.paid_method,
    cancel_reason: order.cancel_reason,
    customer_name: order.customer_name || '',
    extra_minutes: order.extra_minutes || 0,
    delay_note: order.delay_note || '',
    nudged_at: order.nudged_at || null,
    nudge_ack_at: order.nudge_ack_at || null,
    added_at: order.added_at || null,
    cancelled_by_customer: !!order.cancelled_by_customer,
    cancelled_at: order.cancelled_at || null,
    moved_at: order.moved_at || null,
    moved_from: order.moved_from || '',
    move_count: order.move_count || 0,
    moves: movesOf(order),
    add_count: order.add_count || 0,
    target_minutes: settings.target_minutes + (order.extra_minutes || 0),
    late: [STATUS.NEW, STATUS.PREPARING].includes(order.status) && now.getTime() - order.created_at > (settings.target_minutes + (order.extra_minutes || 0)) * 60000,
  };
}

/** Pesanan aktif + yang selesai dalam 30 minit terakhir (untuk skrin staff). */
function staffOrders(db, now = new Date()) {
  const settings = getSettings(db);
  const since = now.getTime() - 30 * 60000;
  const rows = db
    .prepare(
      `SELECT o.*, s.film, h.name AS hall_name, h.door,
       (SELECT MAX(seat_to) FROM seat_rows sr WHERE sr.hall_code = o.hall_code) AS max_seat, r.name AS runner_name
       FROM orders o JOIN showings s ON s.id = o.showing_id JOIN halls h ON h.code = o.hall_code
       LEFT JOIN staff r ON r.id = o.runner_id
       WHERE o.status IN ('new','preparing','ready','on_the_way')
          OR (o.status = 'delivered' AND o.delivered_at >= ?)
          OR (o.status = 'cancelled' AND o.created_at >= ?)
       ORDER BY o.created_at`
    )
    .all(since, since);
  // Pelan dewan untuk peta hantaran runner (hanya pesanan yang siap/dalam perjalanan).
  const hallCache = new Map();
  return rows.map((o) => {
    const v = staffView(o, now, settings);
    v.visit = visitNo(db, o);
    if (o.group_id) {
      const g = db.prepare('SELECT id FROM orders WHERE id = ? OR group_id = ? ORDER BY id').all(o.group_id, o.group_id).map((x) => x.id);
      v.group_no = g.indexOf(o.id) + 1;
      v.group_first = orderNumber(o.group_id);
    }
    if (o.status === 'ready' || o.status === 'on_the_way') {
      if (!hallCache.has(o.hall_code)) {
        hallCache.set(o.hall_code, clientRows(db, o.hall_code));
      }
      v.rows = hallCache.get(o.hall_code);
    }
    return v;
  });
}

function requireOrder(db, id) {
  const o = getOrderRow(db, id);
  if (!o) throw new RuleError('Pesanan tidak dijumpai.', 'not_found');
  return o;
}

/** Staff (dapur/runner disatukan): new -> preparing -> ready -> on_the_way. Semua langkah boleh dibuat oleh mana-mana staff. */
const STAFF_ROLES = ['kitchen', 'runner', 'admin'];

function advanceOrder(db, id, user, now = new Date()) {
  const o = requireOrder(db, id);
  const next = L.NEXT_STATUS[o.status];
  if (!next) throw new RuleError('Status pesanan ini tidak boleh diubah.', 'state');
  if (!STAFF_ROLES.includes(user.role)) throw new RuleError('Hanya staff boleh ubah status ini.', 'role');

  const col = { preparing: 'preparing_at', ready: 'ready_at', on_the_way: 'picked_at' }[next];
  const runner = next === STATUS.ON_THE_WAY ? user.staffId || null : o.runner_id;
  const res = db
    .prepare(`UPDATE orders SET status = ?, ${col} = ?, runner_id = ? WHERE id = ? AND status = ?`)
    .run(next, now.getTime(), runner, o.id, o.status);
  if (res.changes !== 1) throw new RuleError('Pesanan sudah dikemas kini oleh staff lain.', 'conflict');
  return getOrderRow(db, o.id);
}

/** Staff tandakan sampai dan bayaran diterima. */
function deliverOrder(db, id, user, method, now = new Date()) {
  if (!STAFF_ROLES.includes(user.role)) throw new RuleError('Hanya staff boleh tandakan hantaran.', 'role');
  const o = requireOrder(db, id);
  if (!o.paid && !['qr', 'cash'].includes(method)) throw new RuleError('Pilih cara bayaran yang diterima.', 'payment');
  if (o.status !== STATUS.ON_THE_WAY) throw new RuleError('Ambil pesanan dahulu sebelum tandakan sampai.', 'state');
  if (user.role !== 'admin' && o.runner_id && o.runner_id !== user.staffId) {
    throw new RuleError('Pesanan ini dipegang oleh staff lain.', 'owner');
  }
  // Sudah dibayar online (gateway): kekalkan cara bayar itu; staff hanya tandakan sampai.
  db.prepare(
    `UPDATE orders SET status = 'delivered', delivered_at = ?, paid = 1, paid_method = ?, collected_by = ? WHERE id = ? AND status = 'on_the_way'`
  ).run(now.getTime(), o.paid && o.paid_method ? o.paid_method : method, o.paid ? o.collected_by : user.staffId || null, o.id);
  return getOrderRow(db, o.id);
}

/**
 * Staff beri masa tambahan (cth. makanan perlu dimasak) dengan nota untuk penonton.
 * Hanya sebelum pesanan dibawa keluar. Jumlah masa tambahan dihadkan 60 minit.
 */
function delayOrder(db, id, user, minutes, note, now = new Date()) {
  if (!STAFF_ROLES.includes(user.role)) throw new RuleError('Hanya staff boleh tambah masa.', 'role');
  const o = requireOrder(db, id);
  if (![STATUS.NEW, STATUS.PREPARING, STATUS.READY].includes(o.status)) {
    throw new RuleError('Masa hanya boleh ditambah sebelum pesanan dibawa.', 'state');
  }
  const m = Math.round(Number(minutes));
  if (!Number.isFinite(m) || m < 1 || m > 30) throw new RuleError('Pilih masa tambahan antara 1 hingga 30 minit.', 'minutes');
  const total = Math.min(60, (o.extra_minutes || 0) + m);
  const text = String(note || '').replace(/\s+/g, ' ').trim().slice(0, 120);
  db.prepare('UPDATE orders SET extra_minutes = ?, delay_note = ?, delayed_at = ? WHERE id = ?')
    .run(total, text || o.delay_note || '', now.getTime(), o.id);
  return getOrderRow(db, o.id);
}

/** Penonton tekan "panggil candy bar": sekali sahaja, hanya bila pesanan belum dimula selepas nudge_minutes. */
function nudgeOrder(db, id, now = new Date()) {
  const o = requireOrder(db, id);
  const mins = getSettings(db).nudge_minutes;
  if (!mins) throw new RuleError('Butang ini tidak digunakan.', 'nudge_off');
  if (o.status !== STATUS.NEW) throw new RuleError('Candy bar sudah mula menyediakan pesanan anda.', 'state');
  if (o.nudged_at) throw new RuleError('Candy bar sudah dipanggil untuk pesanan ini.', 'nudged');
  if (now.getTime() - o.created_at < mins * 60000) throw new RuleError('Sila tunggu sebentar lagi.', 'early');
  db.prepare('UPDATE orders SET nudged_at = ? WHERE id = ?').run(now.getTime(), o.id);
  return getOrderRow(db, o.id);
}

/** Staff terima panggilan penonton (siren berhenti). */
function ackNudge(db, id, user, now = new Date()) {
  if (!STAFF_ROLES.includes(user.role)) throw new RuleError('Hanya staff.', 'role');
  const o = requireOrder(db, id);
  if (o.nudged_at && !o.nudge_ack_at) db.prepare('UPDATE orders SET nudge_ack_at = ? WHERE id = ?').run(now.getTime(), o.id);
  return getOrderRow(db, o.id);
}

/** Batal pesanan. blockSeat = tandakan "tiada orang", sekat kerusi dan telefon itu sebentar (seat_block_minutes). */
function cancelOrder(db, id, user, reason, blockSeat, now = new Date()) {
  const o = requireOrder(db, id);
  if (!L.ACTIVE_STATUSES.includes(o.status)) throw new RuleError('Pesanan ini sudah selesai.', 'state');
  const why = String(reason || '').trim().slice(0, 120) || (blockSeat ? 'Tiada orang di kerusi' : 'Dibatalkan oleh staff');
  db.transaction(() => {
    db.prepare(`UPDATE orders SET status = 'cancelled', cancel_reason = ?, cancelled_at = ?, cancelled_by = ? WHERE id = ?`)
      .run(why, now.getTime(), user.staffId || null, o.id);
    if (blockSeat) {
      const blk = db.prepare(
        `INSERT INTO blocked_seats (showing_id, seat, created_at) VALUES (?, ?, ?)
         ON CONFLICT(showing_id, seat) DO UPDATE SET created_at = excluded.created_at`
      );
      for (const s of L.seatList(o.seat, o.seats)) blk.run(o.showing_id, s, now.getTime());
      // Telefon yang buat pesanan ini tidak boleh pesan lagi buat sementara (elak pesanan palsu berulang).
      const mins = getSettings(db).seat_block_minutes;
      if (o.device && mins > 0) {
        db.prepare(
          `INSERT INTO blocked_devices (device, until, blocked_at) VALUES (?, ?, ?)
           ON CONFLICT(device) DO UPDATE SET until = excluded.until, blocked_at = excluded.blocked_at`
        ).run(o.device, now.getTime() + mins * 60000, now.getTime());
      }
    }
  })();
  return getOrderRow(db, o.id);
}

/**
 * Pesanan saya (telefon penonton): pesanan dari sesi telefon ini + pasangan id/token yang disimpan dalam telefon.
 * Hanya 30 hari terakhir, maksimum 30 pesanan.
 */
function myOrders(db, device, pairs, now = new Date()) {
  const since = now.getTime() - 30 * 86400000;
  const q = `SELECT o.*, h.name AS hall_name, s.film FROM orders o JOIN halls h ON h.code = o.hall_code JOIN showings s ON s.id = o.showing_id WHERE o.created_at >= ?`;
  const byId = new Map();
  if (device) db.prepare(`${q} AND o.device = ? ORDER BY o.id DESC LIMIT 30`).all(since, device).forEach((o) => byId.set(o.id, o));
  const one = db.prepare(`${q} AND o.id = ? AND o.token = ?`);
  for (const p of (Array.isArray(pairs) ? pairs : []).slice(0, 40)) {
    const id = Number(p && p.id);
    if (!id || byId.has(id)) continue;
    const o = one.get(since, id, String(p.t || ''));
    if (o) byId.set(o.id, o);
  }
  return [...byId.values()].sort((a, b) => b.created_at - a.created_at).slice(0, 30).map((o) => ({
    id: o.id,
    number: orderNumber(o.id),
    token: o.token,
    created_at: o.created_at,
    hall_name: o.hall_name,
    film: o.film || '',
    seat_label: L.seatLabel(o.seat, o.seats),
    total_cents: o.total_cents,
    status: o.status,
    status_label: L.STATUS_LABEL[o.status],
    paid: !!o.paid,
    cancelled_by_customer: !!o.cancelled_by_customer,
    move_count: movesOf(o).length,
    item_count: JSON.parse(o.items).reduce((a, l) => a + (l.qty || 0), 0),
  }));
}

/**
 * Sejarah pesanan untuk admin: tapis ikut tarikh, nombor pesanan/kerusi, dewan, status dan cara bayar.
 * Tarikh dalam waktu tempatan (YYYY-MM-DD), termasuk kedua-dua hari.
 */
function orderHistory(db, f = {}) {
  const day = (s, add = 0) => {
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(s || ''));
    return m ? new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]) + add).getTime() : null;
  };
  const where = [];
  const args = [];
  const from = day(f.from);
  const to = day(f.to, 1);
  if (from != null) { where.push('o.created_at >= ?'); args.push(from); }
  if (to != null) { where.push('o.created_at < ?'); args.push(to); }
  const q = String(f.q || '').trim().toUpperCase().replace(/\s+/g, '');
  if (q) {
    // "A012" atau "12" = nombor pesanan; "E17" = kerusi; "E" = semua kerusi baris E.
    const num = /^A?0*(\d+)$/.exec(q);
    // "A012" ialah nombor pesanan, tapi "A1"/"A12" juga nama kerusi: cari kedua-duanya.
    if (num && /^A/.test(q)) { where.push('(o.id = ? OR o.seat = ?)'); args.push(Number(num[1]), q); }
    else if (num) { where.push('(o.id = ? OR o.seat LIKE ?)'); args.push(Number(num[1]), `%${q}`); }
    else if (/^[A-Z]{1,2}\d+$/.test(q)) { where.push('o.seat = ?'); args.push(q); }
    else if (/^[A-Z]{1,2}$/.test(q)) { where.push('o.seat LIKE ?'); args.push(`${q}%`); }
    // Lebih panjang: cari nama penonton (cth. "aina" atau "nur aina").
    else { where.push('UPPER(o.customer_name) LIKE ?'); args.push(`%${String(f.q).trim().toUpperCase().replace(/\s+/g, ' ')}%`); }
  }
  if (f.hall) { where.push('o.hall_code = ?'); args.push(String(f.hall)); }
  if (f.status === 'active') { where.push(`o.status IN (${L.ACTIVE_STATUSES.map(() => '?').join(',')})`); args.push(...L.ACTIVE_STATUSES); }
  else if (f.status) { where.push('o.status = ?'); args.push(String(f.status)); }
  if (f.payment) { where.push('o.payment_method = ?'); args.push(String(f.payment)); }
  const limit = Math.min(Math.max(Number(f.limit) || 300, 1), 5000);
  const rows = db.prepare(
    `SELECT o.*, h.name AS hall_name, s.film, r.name AS runner_name, c.name AS collector_name, x.name AS canceller_name
     FROM orders o JOIN halls h ON h.code = o.hall_code JOIN showings s ON s.id = o.showing_id
     LEFT JOIN staff r ON r.id = o.runner_id LEFT JOIN staff c ON c.id = o.collected_by LEFT JOIN staff x ON x.id = o.cancelled_by
     ${where.length ? `WHERE ${where.join(' AND ')}` : ''} ORDER BY o.created_at DESC, o.id DESC LIMIT ?`
  ).all(...args, limit + 1);
  const more = rows.length > limit;
  const list = rows.slice(0, limit).map((o) => ({
    id: o.id,
    number: orderNumber(o.id),
    created_at: o.created_at,
    hall_code: o.hall_code,
    hall_name: o.hall_name,
    film: o.film || '',
    seat: L.seatLabel(o.seat, o.seats),
    items: JSON.parse(o.items),
    total_cents: o.total_cents,
    payment_method: o.payment_method,
    paid: !!o.paid,
    paid_method: o.paid_method,
    status: o.status,
    note: o.note,
    times: { created: o.created_at, preparing: o.preparing_at, ready: o.ready_at, on_the_way: o.picked_at, delivered: o.delivered_at, cancelled: o.cancelled_at },
    runner_name: o.runner_name || '',
    collector_name: o.collector_name || '',
    cancel_reason: o.cancel_reason || '',
    canceller_name: o.canceller_name || (o.status === 'cancelled' && o.cancelled_at ? 'Admin' : ''),
    // Telefon penonton: hanya 6 aksara pertama, cukup untuk kenal pesanan dari telefon yang sama.
    device: o.device ? o.device.slice(0, 6) : '',
    customer_name: o.customer_name || '',
    extra_minutes: o.extra_minutes || 0,
    delay_note: o.delay_note || '',
    delayed_at: o.delayed_at || null,
    cancelled_by_customer: !!o.cancelled_by_customer,
    moves: movesOf(o),
  }));
  return { orders: list, more };
}

/**
 * Trend jualan harian untuk graf admin: `days` hari berakhir pada `endStr` (YYYY-MM-DD, waktu tempatan),
 * dengan jumlah tempoh sebelumnya (sama panjang) untuk perbandingan.
 */
function salesTrend(db, endStr, days) {
  const [y, m, d] = endStr.split('-').map(Number);
  const dayStart = (i) => new Date(y, m - 1, d - i).getTime(); // i hari sebelum tarikh akhir
  const from = dayStart(days - 1);
  const to = new Date(y, m - 1, d + 1).getTime();
  const prevFrom = dayStart(days * 2 - 1);
  const rows = db.prepare('SELECT created_at, status, total_cents FROM orders WHERE created_at >= ? AND created_at < ?').all(prevFrom, to);
  const out = [];
  for (let i = days - 1; i >= 0; i--) {
    const s = dayStart(i);
    const dt = new Date(s);
    out.push({ date: `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}`, start: s, end: dayStart(i - 1), sales_cents: 0, orders: 0, cancelled: 0 });
  }
  let prev = 0;
  for (const r of rows) {
    if (r.created_at < from) { if (r.status === STATUS.DELIVERED) prev += r.total_cents; continue; }
    const b = out.find((x) => r.created_at >= x.start && r.created_at < x.end);
    if (!b) continue;
    if (r.status === STATUS.DELIVERED) { b.sales_cents += r.total_cents; b.orders += 1; }
    else if (r.status === STATUS.CANCELLED) b.cancelled += 1;
  }
  return {
    end: endStr,
    days: out.map(({ start, end, ...x }) => x),
    total_cents: out.reduce((a, x) => a + x.sales_cents, 0),
    orders: out.reduce((a, x) => a + x.orders, 0),
    prev_total_cents: prev,
  };
}

/** Laporan harian untuk admin. */
/** Ringkasan rating penonton: purata, taburan bintang, ikut runner, dan komen terkini. */
function ratingSummary(delivered) {
  const rated = delivered.filter((o) => o.rating);
  const avg = (arr) => (arr.length ? Math.round((arr.reduce((a, o) => a + o.rating, 0) / arr.length) * 10) / 10 : null);
  const byRunner = new Map();
  for (const o of rated) {
    const k = o.runner_name || '–';
    if (!byRunner.has(k)) byRunner.set(k, []);
    byRunner.get(k).push(o);
  }
  return {
    count: rated.length,
    avg: avg(rated),
    stars: [1, 2, 3, 4, 5].map((n) => rated.filter((o) => o.rating === n).length),
    by_runner: [...byRunner].map(([name, arr]) => ({ name, count: arr.length, avg: avg(arr) })).sort((a, b) => b.count - a.count),
    comments: rated.filter((o) => o.rating_note || o.rating <= 2).sort((a, b) => b.rated_at - a.rated_at).slice(0, 30)
      .map((o) => ({ number: orderNumber(o.id), seat: L.seatLabel(o.seat, o.seats), stars: o.rating, note: o.rating_note || '', runner: o.runner_name || '', at: o.rated_at })),
  };
}

// range (pilihan) { from, to } dalam ms: ganti hari kalendar, cth. hari operasi untuk laporan penutupan.
function dailyReport(db, dateStr, range) {
  const [y, m, d] = dateStr.split('-').map(Number);
  const from = range ? range.from : new Date(y, m - 1, d).getTime();
  const to = range ? range.to : new Date(y, m - 1, d + 1).getTime();
  const rows = db
    .prepare(
      `SELECT o.*, r.name AS runner_name, c.name AS collector_name FROM orders o
       LEFT JOIN staff r ON r.id = o.runner_id LEFT JOIN staff c ON c.id = o.collected_by
       WHERE o.created_at >= ? AND o.created_at < ?`
    )
    .all(from, to);
  const delivered = rows.filter((o) => o.status === STATUS.DELIVERED);
  const sum = (arr) => arr.reduce((a, o) => a + o.total_cents, 0);
  const byCollector = new Map();
  for (const o of delivered.filter((x) => x.paid_method === 'cash')) {
    const k = o.collector_name || 'Admin';
    byCollector.set(k, (byCollector.get(k) || 0) + o.total_cents);
  }
  const items = new Map();
  for (const o of delivered) {
    for (const it of JSON.parse(o.items)) {
      const cur = items.get(it.name) || { name: it.name, qty: 0, cents: 0 };
      cur.qty += it.qty;
      cur.cents += it.line_cents;
      items.set(it.name, cur);
    }
  }
  const durations = delivered.filter((o) => o.delivered_at).map((o) => (o.delivered_at - o.created_at) / 60000);
  return {
    date: dateStr,
    orders: rows.length,
    delivered: delivered.length,
    cancelled: rows.filter((o) => o.status === STATUS.CANCELLED).length,
    active: rows.filter((o) => L.ACTIVE_STATUSES.includes(o.status)).length,
    sales_cents: sum(delivered),
    qr_cents: sum(delivered.filter((o) => o.paid_method === 'qr')),
    cash_cents: sum(delivered.filter((o) => o.paid_method === 'cash')),
    avg_delivery_minutes: durations.length ? Math.round((durations.reduce((a, b) => a + b, 0) / durations.length) * 10) / 10 : null,
    cash_by_runner: [...byCollector].map(([name, cents]) => ({ name, cents })).sort((a, b) => b.cents - a.cents),
    top_items: [...items.values()].sort((a, b) => b.qty - a.qty).slice(0, 10),
    // Untuk laporan bercetak: semua item, dan senarai pesanan dibatalkan.
    items: [...items.values()].sort((a, b) => b.qty - a.qty || a.name.localeCompare(b.name)),
    cash_count: delivered.filter((o) => o.paid_method === 'cash').length,
    qr_count: delivered.filter((o) => o.paid_method === 'qr').length,
    rating: ratingSummary(delivered),
    cancelled_list: rows.filter((o) => o.status === STATUS.CANCELLED).sort((a, b) => a.created_at - b.created_at)
      .map((o) => ({ number: orderNumber(o.id), seat: L.seatLabel(o.seat, o.seats), hall_code: o.hall_code, time: o.created_at, reason: o.cancel_reason || '', cents: o.total_cents })),
  };
}

/**
 * Padanan bayaran untuk satu hari (ikut masa bayaran diterima = masa sampai): setiap pesanan yang dibayar,
 * cara bayar, jumlah, siapa kutip dan sama ada pengurus sudah tanda sepadan dengan penyata bank / laci tunai.
 */
function reconcileReport(db, dateStr) {
  const [y, m, d] = dateStr.split('-').map(Number);
  const from = new Date(y, m - 1, d).getTime();
  const to = new Date(y, m - 1, d + 1).getTime();
  const rows = db.prepare(
    `SELECT o.id, o.hall_code, o.seat, o.seats, o.total_cents, o.payment_method, o.paid_method, o.delivered_at, o.recon_at, o.recon_by,
            o.pay_ref, o.pay_provider, c.name AS collector_name
     FROM orders o LEFT JOIN staff c ON c.id = o.collected_by
     WHERE o.paid = 1 AND o.delivered_at >= ? AND o.delivered_at < ? ORDER BY o.delivered_at`
  ).all(from, to).map((o) => ({
    id: o.id, number: orderNumber(o.id), at: o.delivered_at, hall_code: o.hall_code, seat: L.seatLabel(o.seat, o.seats),
    method: o.paid_method, chosen: o.payment_method, switched: o.paid_method !== o.payment_method && o.paid_method !== 'online',
    cents: o.total_cents, collector: o.collector_name || (o.paid_method === 'online' ? '' : 'Admin'),
    ref: o.pay_ref || '', provider: o.pay_provider || '', recon_at: o.recon_at || null, recon_by: o.recon_by || '',
  }));
  const totals = {};
  for (const r of rows) {
    const t = totals[r.method] || (totals[r.method] = { count: 0, cents: 0, checked_count: 0, checked_cents: 0 });
    t.count += 1; t.cents += r.cents;
    if (r.recon_at) { t.checked_count += 1; t.checked_cents += r.cents; }
  }
  const staff = new Map();
  for (const r of rows.filter((x) => x.method !== 'online')) {
    const s = staff.get(r.collector) || { name: r.collector, cash_cents: 0, qr_cents: 0, count: 0 };
    s.count += 1;
    if (r.method === 'cash') s.cash_cents += r.cents; else s.qr_cents += r.cents;
    staff.set(r.collector, s);
  }
  return {
    date: dateStr, rows, totals,
    by_staff: [...staff.values()].sort((a, b) => b.cash_cents + b.qr_cents - (a.cash_cents + a.qr_cents)),
    switched: rows.filter((r) => r.switched).length,
    unchecked: rows.filter((r) => !r.recon_at).length,
  };
}

/** Pengurus tanda (atau buang tanda) baris sepadan. ids: senarai id pesanan yang sudah dibayar. */
function setReconciled(db, ids, ok, by, now = new Date()) {
  const up = db.prepare('UPDATE orders SET recon_at = ?, recon_by = ? WHERE id = ? AND paid = 1');
  let n = 0;
  db.transaction(() => { for (const id of ids) n += up.run(ok ? now.getTime() : null, ok ? String(by || '').slice(0, 40) : '', Number(id)).changes; })();
  return n;
}

/** Webhook gateway: tandakan dibayar online bila rujukan dan jumlah sepadan (idempoten). */
function markPaidOnline(db, provider, ref, amountCents, now = new Date()) {
  const o = ref ? db.prepare('SELECT * FROM orders WHERE pay_ref = ? AND pay_provider = ?').get(String(ref), String(provider)) : null;
  if (!o) throw new RuleError('Rujukan bayaran tidak dijumpai.', 'pay_ref');
  if (Number(amountCents) !== o.total_cents) throw new RuleError('Jumlah bayaran tidak sepadan dengan pesanan.', 'pay_amount');
  if (o.paid) return o;
  if (o.status === STATUS.CANCELLED) throw new RuleError('Pesanan ini sudah dibatalkan.', 'state');
  db.prepare("UPDATE orders SET paid = 1, paid_method = 'online' WHERE id = ? AND paid = 0").run(o.id);
  return getOrderRow(db, o.id);
}

module.exports = {
  reconcileReport,
  setReconciled,
  markPaidOnline,
  seatsOff,
  clientRows,
  saveLayoutHistory,
  tripMates,
  seatStatus,
  clearTestData,
  moveOrder,
  nudgeOrder,
  addToOrder,
  customerCancel,
  rateOrder,
  reorder,
  ackNudge,
  salesTrend,
  delayOrder,
  orderNumber,
  hallRows,
  orderableShowings,
  createOrder,
  getOrderRow,
  publicView,
  staffOrders,
  advanceOrder,
  deliverOrder,
  cancelOrder,
  dailyReport,
  orderHistory,
  myOrders,
};
