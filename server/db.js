const fs = require('fs');
const path = require('path');
const Database = require('better-sqlite3');

const SCHEMA = `
CREATE TABLE IF NOT EXISTS halls (
  code TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  door TEXT NOT NULL DEFAULT 'Kiri',
  type TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'Aktif',
  note TEXT NOT NULL DEFAULT ''
);
CREATE TABLE IF NOT EXISTS seat_rows (
  hall_code TEXT NOT NULL REFERENCES halls(code) ON DELETE CASCADE,
  row TEXT NOT NULL,
  seat_from INTEGER NOT NULL,
  seat_to INTEGER NOT NULL,
  missing TEXT NOT NULL DEFAULT '',
  seat_type TEXT NOT NULL DEFAULT 'Biasa',
  sort INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (hall_code, row)
);
CREATE TABLE IF NOT EXISTS showings (
  id INTEGER PRIMARY KEY,
  date TEXT NOT NULL,
  hall_code TEXT NOT NULL REFERENCES halls(code) ON DELETE CASCADE,
  film TEXT NOT NULL,
  start TEXT NOT NULL,
  end TEXT NOT NULL,
  UNIQUE (date, hall_code, start)
);
CREATE TABLE IF NOT EXISTS menu (
  code TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  category TEXT NOT NULL,
  price_cents INTEGER NOT NULL,
  size TEXT NOT NULL DEFAULT '',
  description TEXT NOT NULL DEFAULT '',
  allergens TEXT NOT NULL DEFAULT '',
  available INTEGER NOT NULL DEFAULT 1,
  sort INTEGER NOT NULL DEFAULT 0,
  options TEXT NOT NULL DEFAULT '',
  art TEXT NOT NULL DEFAULT ''
);
CREATE TABLE IF NOT EXISTS staff (
  id INTEGER PRIMARY KEY,
  name TEXT NOT NULL UNIQUE,
  role TEXT NOT NULL CHECK (role IN ('kitchen','runner','admin')),
  phone TEXT NOT NULL DEFAULT '',
  shift TEXT NOT NULL DEFAULT '',
  active INTEGER NOT NULL DEFAULT 1
);
CREATE TABLE IF NOT EXISTS settings (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS orders (
  id INTEGER PRIMARY KEY,
  token TEXT NOT NULL,
  showing_id INTEGER NOT NULL REFERENCES showings(id),
  hall_code TEXT NOT NULL,
  seat TEXT NOT NULL,
  items TEXT NOT NULL,
  total_cents INTEGER NOT NULL,
  payment_method TEXT NOT NULL CHECK (payment_method IN ('qr','cash')),
  note TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL,
  runner_id INTEGER REFERENCES staff(id),
  created_at INTEGER NOT NULL,
  preparing_at INTEGER,
  ready_at INTEGER,
  picked_at INTEGER,
  delivered_at INTEGER,
  paid INTEGER NOT NULL DEFAULT 0,
  paid_method TEXT,
  collected_by INTEGER REFERENCES staff(id),
  cancel_reason TEXT
);
CREATE INDEX IF NOT EXISTS idx_orders_status ON orders(status);
CREATE INDEX IF NOT EXISTS idx_orders_created ON orders(created_at);
CREATE INDEX IF NOT EXISTS idx_orders_seat ON orders(showing_id, seat);
CREATE TABLE IF NOT EXISTS blocked_devices (
  device TEXT PRIMARY KEY,
  until INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS blocked_seats (
  showing_id INTEGER NOT NULL REFERENCES showings(id),
  seat TEXT NOT NULL,
  created_at INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (showing_id, seat)
);
`;

// Nilai lalai tetapan (sama seperti tab Tetapan dalam template Excel).
const DEFAULT_SETTINGS = {
  cutoff_minutes: 30, // tutup order N minit sebelum tayangan tamat
  preshow_minutes: 30, // dewan muncul dalam senarai N minit sebelum tayangan mula
  cash_limit_rm: 0, // had nilai pesanan tunai (RM); 0 = tiada had
  max_active_orders: 15, // had pesanan serentak di dapur
  one_order_per_seat: 1, // satu pesanan aktif setiap kerusi
  target_minutes: 10, // sasaran masa hantar
  use_schedule: 0, // 0: semua dewan aktif dibuka dalam waktu operasi; 1: ikut jadual tayangan
  open_minutes: 600, // waktu buka pesanan (minit selepas tengah malam), 10:00
  close_minutes: 60, // waktu tutup pesanan, 01:00 (lepas tengah malam dikira hari esok)
  seat_block_minutes: 2, // kerusi dan telefon disekat selama ini selepas 'tiada orang di kerusi' (0 = tidak)
  scan_pass_minutes: 180, // pesanan dibenarkan selama ini selepas imbas QR di panggung (0 = tiada had)
  device_active_limit: 2, // pesanan aktif serentak setiap telefon
  nudge_minutes: 3, // penonton boleh tekan butang 'panggil candy bar' (siren di skrin staff) bila pesanan belum dimula selepas N minit (0 = tiada butang)
  group_max_seats: 8, // penonton boleh pilih beberapa kerusi (kumpulan) dalam satu pesanan, maksimum N (1 = satu kerusi sahaja)
  customer_move_limit: 2, // berapa kali penonton boleh tukar dewan/kerusi sendiri sebelum pesanan sampai (0 = tidak)
  customer_cancel_minutes: 2, // penonton boleh batal sendiri dalam N minit selepas pesan, selagi candy bar belum mula sedia (0 = tidak)
  unstarted_alert_minutes: 5, // bunyi amaran bila pesanan belum dimula selepas N minit (0 = tidak)
  big_order_items: 5, // amaran 'pesanan besar' di skrin staff bila jumlah item >= ini (0 = tidak)
  staff_voice: 0, // 1: skrin staff sebut pesanan baru dengan suara selepas loceng
  reorder_window_minutes: 10, // selepas pesanan pertama dari satu imbas QR, penonton boleh pesan/tambah lagi N minit sahaja; selepas itu perlu imbas semula (0 = tiada had)
  staff_signup: 1, // 1: nama baru boleh log masuk dengan PIN staff bersama (akaun dicipta sendiri); 0: hanya staff yang admin tambah
};

const HOT_DRINKS = 'Americano / Milk Tea / Hot Chocolate / Latte';

/**
 * Sekali sahaja (Dis 2026): tambah hot drink ke menu sedia ada tanpa perlu import semula Excel.
 * Combo/Bundle/Duo boleh pilih hot drink (tiada caj), Bites Combo dan Cafe Bundle dapat pilihan
 * air panas, dan item baru MN03 Hot Drink RM8. Item yang admin dah ubah sendiri tidak disentuh.
 */
function migrateHotDrinks(db) {
  if (db.prepare("SELECT 1 FROM settings WHERE key = 'mig_hot_drinks'").get()) return;
  db.transaction(() => {
    const rows = db.prepare("SELECT code, options FROM menu WHERE code GLOB 'CB*' OR code GLOB 'BD*' OR code GLOB 'DU*'").all();
    const upd = db.prepare('UPDATE menu SET options = ? WHERE code = ?');
    for (const r of rows) {
      if (/americano/i.test(r.options)) continue;
      if (r.code === 'CB10' && !r.options.trim()) upd.run(`Air panas: ${HOT_DRINKS}`, r.code);
      else if (r.code === 'BD03') upd.run(`${r.options ? `${r.options}; ` : ''}Air panas: ${HOT_DRINKS}`, r.code);
      else if (/Minute Maid Oren/.test(r.options)) upd.run(r.options.replace(/Minute Maid Oren/g, `Minute Maid Oren / ${HOT_DRINKS}`), r.code);
    }
    // Item baru hanya untuk menu yang sudah diimport (pangkalan data kosong diisi oleh Excel).
    if (rows.length && !db.prepare("SELECT 1 FROM menu WHERE code = 'MN03'").get()) {
      const sort = (db.prepare('SELECT MAX(sort) s FROM menu').get().s || 0) + 1;
      db.prepare(`INSERT INTO menu (code, name, category, price_cents, size, description, allergens, available, sort, options)
        VALUES ('MN03', 'Hot Drink', 'Minuman', 800, '', 'Hot drink', '', 1, ?, ?)`).run(sort, `Air: ${HOT_DRINKS}`);
    }
    db.prepare("INSERT INTO settings (key, value) VALUES ('mig_hot_drinks', '1')").run();
  })();
}

const BUNS = 'Cranberry / Sausage / Chicken Slice';
/**
 * Sekali sahaja (Dis 2026): roti dalam Bites Combo (1 roti) dan Cafe Bundle (2 roti) jadi pilihan penonton.
 * Item yang sudah ada pilihan roti (admin ubah sendiri) tidak disentuh.
 */
function migrateBuns(db) {
  if (db.prepare("SELECT 1 FROM settings WHERE key = 'mig_buns'").get()) return;
  db.transaction(() => {
    const upd = db.prepare('UPDATE menu SET options = ? WHERE code = ?');
    for (const r of db.prepare("SELECT code, options FROM menu WHERE code IN ('CB10', 'BD03')").all()) {
      if (/roti/i.test(r.options)) continue;
      const buns = r.code === 'CB10' ? `Roti: ${BUNS}` : `Roti 1: ${BUNS}; Roti 2: ${BUNS}`;
      upd.run(r.options.trim() ? `${buns}; ${r.options}` : buns, r.code);
    }
    // Penerangan asal sahaja dikemas kini (yang admin dah ubah dikekalkan).
    db.prepare("UPDATE menu SET description = '1 bun (Cranberry / Sausage / Chicken Slice) + 1 hot drink' WHERE code = 'CB10' AND description = '1 assorted bun + 1 hot drink'").run();
    db.prepare("UPDATE menu SET description = '2 buns (Cranberry / Sausage / Chicken Slice) + 1 soft drink + 1 hot drink' WHERE code = 'BD03' AND description = '2 assorted buns + 1 soft drink + 1 hot drink'").run();
    db.prepare("INSERT INTO settings (key, value) VALUES ('mig_buns', '1')").run();
  })();
}

const newScanKey = () => require('crypto').randomBytes(6).toString('base64url');
const getScanKey = (db) => db.prepare("SELECT value FROM settings WHERE key = 'scan_key'").get().value;
const getCinemaName = (db) => (db.prepare("SELECT value FROM settings WHERE key = 'cinema_name'").get() || {}).value || '';
const setCinemaName = (db, v) => db.prepare("INSERT INTO settings (key, value) VALUES ('cinema_name', ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value")
  .run(String(v).replace(/\s+/g, ' ').trim().slice(0, 40));
const rotateScanKey = (db) => { const k = newScanKey(); db.prepare("UPDATE settings SET value = ? WHERE key = 'scan_key'").run(k); return k; };

function openDb(file) {
  if (file !== ':memory:') fs.mkdirSync(path.dirname(file), { recursive: true });
  const db = new Database(file);
  db.pragma('journal_mode = WAL');
  db.pragma('foreign_keys = ON');
  db.exec(SCHEMA);
  // Migrasi: pangkalan data lama tanpa lajur pilihan menu.
  if (!db.prepare('PRAGMA table_info(menu)').all().some((c) => c.name === 'options')) {
    db.exec("ALTER TABLE menu ADD COLUMN options TEXT NOT NULL DEFAULT ''");
  }
  // Ilustrasi pilihan admin (JSON); kosong = ikut nama item.
  if (!db.prepare('PRAGMA table_info(menu)').all().some((c) => c.name === 'art')) {
    db.exec("ALTER TABLE menu ADD COLUMN art TEXT NOT NULL DEFAULT ''");
  }
  // Telefon yang membuat pesanan (id rawak dalam kuki sesi), untuk had setiap telefon dan sekatan 'tiada orang'.
  if (!db.prepare('PRAGMA table_info(orders)').all().some((c) => c.name === 'device')) {
    db.exec("ALTER TABLE orders ADD COLUMN device TEXT NOT NULL DEFAULT ''");
  }
  // Siapa dan bila pesanan dibatalkan (untuk sejarah pesanan).
  for (const [col, type] of [['cancelled_at', 'INTEGER'], ['cancelled_by', 'INTEGER']]) {
    if (!db.prepare('PRAGMA table_info(orders)').all().some((c) => c.name === col)) db.exec(`ALTER TABLE orders ADD COLUMN ${col} ${type}`);
  }
  // Nama penonton (pilihan) supaya runner boleh panggil nama semasa hantar.
  if (!db.prepare('PRAGMA table_info(orders)').all().some((c) => c.name === 'customer_name')) {
    db.exec("ALTER TABLE orders ADD COLUMN customer_name TEXT NOT NULL DEFAULT ''");
  }
  // Masa tambahan yang staff beri (cth. makanan perlu dimasak) dan nota untuk penonton.
  for (const [col, type] of [['extra_minutes', 'INTEGER NOT NULL DEFAULT 0'], ['delay_note', "TEXT NOT NULL DEFAULT ''"], ['delayed_at', 'INTEGER']]) {
    if (!db.prepare('PRAGMA table_info(orders)').all().some((c) => c.name === col)) db.exec(`ALTER TABLE orders ADD COLUMN ${col} ${type}`);
  }
  // Butang kecemasan penonton: bila dipanggil dan bila staff terima.
  for (const [col, type] of [['nudged_at', 'INTEGER'], ['nudge_ack_at', 'INTEGER']]) {
    if (!db.prepare('PRAGMA table_info(orders)').all().some((c) => c.name === col)) db.exec(`ALTER TABLE orders ADD COLUMN ${col} ${type}`);
  }
  // Penonton tambah item ke pesanan sedia ada: bila kali terakhir dan berapa kali.
  // Pesanan berulang oleh penonton yang sama: semua dikumpul di bawah pesanan pertama (group_id).
  for (const [col, type] of [['added_at', 'INTEGER'], ['add_count', 'INTEGER NOT NULL DEFAULT 0'], ['group_id', 'INTEGER'], ['rating', 'INTEGER'], ['rating_note', "TEXT NOT NULL DEFAULT ''"], ['rated_at', 'INTEGER'], ['cancelled_by_customer', 'INTEGER NOT NULL DEFAULT 0'], ['moved_at', 'INTEGER'], ['move_count', 'INTEGER NOT NULL DEFAULT 0'], ['moved_from', "TEXT NOT NULL DEFAULT ''"], ['seats', "TEXT NOT NULL DEFAULT ''"], ['move_log', "TEXT NOT NULL DEFAULT ''"]]) {
    if (!db.prepare('PRAGMA table_info(orders)').all().some((c) => c.name === col)) db.exec(`ALTER TABLE orders ADD COLUMN ${col} ${type}`);
  }
  db.exec('CREATE INDEX IF NOT EXISTS idx_orders_group ON orders(group_id)');
  // Lorong dewan yang ditetapkan admin (editor pelan): "2,16" = lorong selepas kerusi 2 dan 16. Kosong = auto ikut baris depan.
  if (!db.prepare('PRAGMA table_info(halls)').all().some((c) => c.name === 'aisles')) db.exec("ALTER TABLE halls ADD COLUMN aisles TEXT NOT NULL DEFAULT ''");
  // Versi lama susun atur dewan (sebelum disunting / diimport), untuk pulihkan semula.
  db.exec(`CREATE TABLE IF NOT EXISTS hall_layout_history (
    id INTEGER PRIMARY KEY, hall_code TEXT NOT NULL, saved_at INTEGER NOT NULL, saved_by TEXT NOT NULL DEFAULT '', data TEXT NOT NULL)`);
  db.exec('CREATE INDEX IF NOT EXISTS idx_hlh_hall ON hall_layout_history(hall_code, saved_at)');
  // Padanan bayaran (pengurus tanda baris sepadan dengan penyata bank) dan rujukan payment gateway (soket).
  for (const [col, type] of [['recon_at', 'INTEGER'], ['recon_by', "TEXT NOT NULL DEFAULT ''"], ['pay_ref', "TEXT NOT NULL DEFAULT ''"], ['pay_provider', "TEXT NOT NULL DEFAULT ''"]]) {
    if (!db.prepare('PRAGMA table_info(orders)').all().some((c) => c.name === col)) db.exec(`ALTER TABLE orders ADD COLUMN ${col} ${type}`);
  }
  db.exec("CREATE INDEX IF NOT EXISTS idx_orders_payref ON orders(pay_ref) WHERE pay_ref <> ''");
  // PIN staff sendiri (scrypt) dan versi sesi (naik bila PIN ditukar / dinyahaktif, sesi lama tamat).
  if (!db.prepare('PRAGMA table_info(staff)').all().some((c) => c.name === 'pin_hash')) db.exec("ALTER TABLE staff ADD COLUMN pin_hash TEXT NOT NULL DEFAULT ''");
  // pin_key = HMAC(pin_pepper, PIN): cari staff terus dari PIN (log masuk tanpa nama). PIN mesti unik.
  if (!db.prepare('PRAGMA table_info(staff)').all().some((c) => c.name === 'pin_key')) db.exec("ALTER TABLE staff ADD COLUMN pin_key TEXT NOT NULL DEFAULT ''");
  db.exec("CREATE UNIQUE INDEX IF NOT EXISTS idx_staff_pinkey ON staff(pin_key) WHERE pin_key <> ''");
  db.prepare("INSERT OR IGNORE INTO settings (key, value) VALUES ('pin_pepper', ?)").run(require('crypto').randomBytes(32).toString('hex'));
  if (!db.prepare('PRAGMA table_info(staff)').all().some((c) => c.name === 'deleted')) db.exec('ALTER TABLE staff ADD COLUMN deleted INTEGER NOT NULL DEFAULT 0');
  if (!db.prepare('PRAGMA table_info(staff)').all().some((c) => c.name === 'sver')) db.exec('ALTER TABLE staff ADD COLUMN sver INTEGER NOT NULL DEFAULT 0');
  // Kerusi rosak / ditutup sementara oleh admin. until = NULL: sehingga dibuka semula.
  db.exec(`CREATE TABLE IF NOT EXISTS seat_off (
    hall_code TEXT NOT NULL, seat TEXT NOT NULL, reason TEXT NOT NULL DEFAULT '', until INTEGER,
    created_at INTEGER NOT NULL, created_by TEXT NOT NULL DEFAULT '', PRIMARY KEY (hall_code, seat))`);
  // Item yang dicadangkan di halaman tambahan (add-on) sebelum sahkan. Tiada yang ditanda = pilihan automatik.
  if (!db.prepare('PRAGMA table_info(menu)').all().some((c) => c.name === 'addon')) db.exec('ALTER TABLE menu ADD COLUMN addon INTEGER NOT NULL DEFAULT 0');
  // Kod rahsia dalam QR poster. Pesanan hanya dibenarkan selepas imbas QR (lihat scan_pass_minutes).
  db.prepare("INSERT OR IGNORE INTO settings (key, value) VALUES ('scan_key', ?)").run(newScanKey());
  // Nama panggung dipapar kepada penonton dan pada poster (boleh ubah di Admin › Tetapan).
  db.prepare("INSERT OR IGNORE INTO settings (key, value) VALUES ('cinema_name', 'TGV TAIPING')").run();
  if (!db.prepare('PRAGMA table_info(blocked_seats)').all().some((c) => c.name === 'created_at')) {
    db.exec('ALTER TABLE blocked_seats ADD COLUMN created_at INTEGER NOT NULL DEFAULT 0');
  }
  // Sekatan telefon dikira dari masa disekat + tetapan semasa (seat_block_minutes), supaya tukar tetapan
  // berkuat kuasa serta-merta dan sekatan 24 jam versi lama terus luput (blocked_at = 0).
  if (!db.prepare('PRAGMA table_info(blocked_devices)').all().some((c) => c.name === 'blocked_at')) {
    db.exec('ALTER TABLE blocked_devices ADD COLUMN blocked_at INTEGER NOT NULL DEFAULT 0');
  }
  migrateHotDrinks(db);
  migrateBuns(db);
  // Sekali sahaja (Dis 2026): sekatan 'tiada orang' dipendekkan ke 2 minit (dulu 150 minit / sepanjang tayangan).
  if (!db.prepare("SELECT 1 FROM settings WHERE key = 'mig_block_2min'").get()) {
    db.prepare("INSERT INTO settings (key, value) VALUES ('seat_block_minutes', '2') ON CONFLICT(key) DO UPDATE SET value = '2'").run();
    db.prepare("DELETE FROM settings WHERE key = 'noshow_block_hours'").run();
    db.prepare("INSERT INTO settings (key, value) VALUES ('mig_block_2min', '1')").run();
  }
  // Sekali sahaja (Dis 2026): had tunai RM80 lalai dibuang (0 = tiada had). Nilai lain yang admin set kekal.
  if (!db.prepare("SELECT 1 FROM settings WHERE key = 'mig_cash_nolimit'").get()) {
    db.prepare("UPDATE settings SET value = '0' WHERE key = 'cash_limit_rm' AND CAST(value AS REAL) = 80").run();
    db.prepare("INSERT INTO settings (key, value) VALUES ('mig_cash_nolimit', '1')").run();
  }
  const ins = db.prepare('INSERT OR IGNORE INTO settings (key, value) VALUES (?, ?)');
  for (const [k, v] of Object.entries(DEFAULT_SETTINGS)) ins.run(k, String(v));
  return db;
}

function getSettings(db) {
  const out = { ...DEFAULT_SETTINGS };
  for (const { key, value } of db.prepare('SELECT key, value FROM settings').all()) {
    if (key in DEFAULT_SETTINGS) {
      const n = Number(value);
      if (Number.isFinite(n)) out[key] = n;
    }
  }
  return out;
}

function saveSettings(db, values) {
  const up = db.prepare('INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value');
  const saved = {};
  for (const [k, v] of Object.entries(values || {})) {
    if (!(k in DEFAULT_SETTINGS)) continue;
    const n = Number(v);
    if (!Number.isFinite(n) || n < 0 || n > 100000) continue;
    up.run(k, String(n));
    saved[k] = n;
  }
  return saved;
}

module.exports = { openDb, getSettings, saveSettings, getScanKey, rotateScanKey, getCinemaName, setCinemaName, DEFAULT_SETTINGS };
