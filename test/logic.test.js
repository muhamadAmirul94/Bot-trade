process.env.TZ = 'Asia/Kuala_Lumpur';
const test = require('node:test');
const assert = require('node:assert/strict');
const L = require('../server/logic');

const rows = [
  { row: 'A', seat_from: 1, seat_to: 14, missing: '' },
  { row: 'F', seat_from: 1, seat_to: 18, missing: '9,10' },
];

test('parseSeat menerima pelbagai format', () => {
  assert.equal(L.parseSeat('f12').label, 'F12');
  assert.equal(L.parseSeat(' F-12 ').label, 'F12');
  assert.equal(L.parseSeat('aa 3').label, 'AA3');
  assert.equal(L.parseSeat('12F'), null);
  assert.equal(L.parseSeat('F0'), null);
});

test('validateSeat menolak kerusi yang tiada', () => {
  assert.equal(L.validateSeat(rows, 'F12'), 'F12');
  assert.throws(() => L.validateSeat(rows, 'F9'), /tiada/);
  assert.throws(() => L.validateSeat(rows, 'F19'), /tiada/);
  assert.throws(() => L.validateSeat(rows, 'Z1'), /Baris Z/);
  assert.throws(() => L.validateSeat(rows, 'hello'), /Format/);
});

test('rowSeatCount tolak kerusi yang tiada', () => {
  assert.equal(L.rowSeatCount(rows[1]), 16);
  assert.equal(L.rowSeatCount({ seat_from: 1, seat_to: 10, missing: '11, x' }), 10);
});

test('isOrderable ikut masa buka dan tutup order', () => {
  const s = { date: '2026-12-14', film: 'X', start: '20:30', end: '22:40' };
  const set = { preshow_minutes: 30, cutoff_minutes: 30 };
  const at = (h, m) => new Date(2026, 11, 14, h, m);
  assert.equal(L.isOrderable(s, at(19, 59), set), false);
  assert.equal(L.isOrderable(s, at(20, 0), set), true);
  assert.equal(L.isOrderable(s, at(22, 9), set), true);
  assert.equal(L.isOrderable(s, at(22, 10), set), false);
});

test('tayangan melepasi tengah malam', () => {
  const s = { date: '2026-12-14', film: 'X', start: '23:30', end: '01:40' };
  const set = { preshow_minutes: 30, cutoff_minutes: 30 };
  assert.equal(L.isOrderable(s, new Date(2026, 11, 15, 0, 30), set), true);
  assert.equal(L.isOrderable(s, new Date(2026, 11, 15, 1, 15), set), false);
});

test('computeOrder kira jumlah dan tolak item habis', () => {
  const menu = new Map([
    ['C01', { code: 'C01', name: 'Combo', price_cents: 3290, available: 1 }],
    ['X', { code: 'X', name: 'Habis', price_cents: 100, available: 0 }],
  ]);
  const r = L.computeOrder([{ code: 'C01', qty: 2 }], menu);
  assert.equal(r.total_cents, 6580);
  assert.throws(() => L.computeOrder([{ code: 'X', qty: 1 }], menu), /habis/);
  assert.throws(() => L.computeOrder([{ code: 'C01', qty: 0 }], menu), /Kuantiti/);
  assert.throws(() => L.computeOrder([], menu), /kosong/);
});

test('entrySide pilih pintu paling dekat untuk dewan berpintu dua', () => {
  assert.equal(L.entrySide('Kiri & Kanan', 'K3', 22), 'Kiri');
  assert.equal(L.entrySide('Kiri & Kanan', 'K11', 22), 'Kiri');
  assert.equal(L.entrySide('Kiri & Kanan', 'K12', 22), 'Kanan');
  assert.equal(L.entrySide('Kiri & Kanan', 'N22', 22), 'Kanan');
  assert.equal(L.entrySide('Kanan', 'A1', 22), 'Kanan');
  assert.equal(L.entrySide('Kiri', 'A22', 22), 'Kiri');
});

test('pilihan item: wajib pilih, varian berbeza dibenarkan', () => {
  assert.deepEqual(L.parseOptions('Perisa: Caramel / Butter; Air: Coca-Cola | Sprite'), [
    { name: 'Perisa', choices: ['Caramel', 'Butter'] },
    { name: 'Air', choices: ['Coca-Cola', 'Sprite'] },
  ]);
  assert.equal(L.parseOptions('tanpa titik bertindih')[0], null);
  const menu = new Map([['P', { code: 'P', name: 'Classic', price_cents: 2000, available: 1, options: 'Perisa: Caramel / Butter' }]]);
  assert.throws(() => L.computeOrder([{ code: 'P', qty: 1 }], menu), /pilih perisa/);
  assert.throws(() => L.computeOrder([{ code: 'P', qty: 1, options: { Perisa: 'Coklat' } }], menu), /pilih perisa/);
  const r = L.computeOrder([
    { code: 'P', qty: 1, options: { Perisa: 'Caramel' } },
    { code: 'P', qty: 2, options: { Perisa: 'Butter' } },
  ], menu);
  assert.equal(r.total_cents, 6000);
  assert.deepEqual(r.lines.map((l) => l.options), ['Caramel', 'Butter']);
  assert.throws(() => L.computeOrder([
    { code: 'P', qty: 1, options: { Perisa: 'Caramel' } },
    { code: 'P', qty: 1, options: { Perisa: 'Caramel' } },
  ], menu), /berganda/);
});

test('waktu operasi tanpa jadual, termasuk lepas tengah malam', () => {
  const set = { open_minutes: 600, close_minutes: 60 };
  assert.equal(L.serviceWindow(new Date(2026, 11, 14, 9, 59), set), null);
  assert.equal(L.serviceWindow(new Date(2026, 11, 14, 10, 0), set).date, '2026-12-14');
  assert.equal(L.serviceWindow(new Date(2026, 11, 15, 0, 45), set).date, '2026-12-14');
  assert.equal(L.serviceWindow(new Date(2026, 11, 15, 1, 0), set), null);
  const implicit = { date: '2026-12-14', film: '' };
  assert.equal(L.isOrderable(implicit, new Date(2026, 11, 14, 15, 0), { ...set, use_schedule: 0 }), true);
  assert.equal(L.isOrderable(implicit, new Date(2026, 11, 14, 15, 0), { ...set, use_schedule: 1 }), false);
});
