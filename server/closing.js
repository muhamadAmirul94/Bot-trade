// Laporan penutupan harian: dihantar ke Telegram (teks + PDF) oleh pasang/linux/pantau.sh selepas operasi tutup.
//
// Hari operasi D = dari waktu tutup hari sebelumnya hingga waktu tutup hari D (24 jam), jadi pesanan selepas
// tengah malam (cth. tutup 01:00) masuk hari yang betul. Laporan "sedia" 15 minit selepas tutup bila tiada lagi
// pesanan aktif, atau 60 minit selepas tutup walau apa pun.
const PDFDocument = require('pdfkit');
const { getSettings, getCinemaName } = require('./db');
const O = require('./orders');
const L = require('./logic');

const DAY = 86400000;
const rm = (c) => `RM${((c || 0) / 100).toLocaleString('en-MY', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const hhmm = (min) => `${String(Math.floor(min / 60) % 24).padStart(2, '0')}:${String(min % 60).padStart(2, '0')}`;
const HARI = ['Ahad', 'Isnin', 'Selasa', 'Rabu', 'Khamis', 'Jumaat', 'Sabtu'];
const BULAN = ['Januari', 'Februari', 'Mac', 'April', 'Mei', 'Jun', 'Julai', 'Ogos', 'September', 'Oktober', 'November', 'Disember'];
const longDate = (ds) => { const [y, m, d] = ds.split('-').map(Number); return `${HARI[new Date(y, m - 1, d).getDay()]}, ${d} ${BULAN[m - 1]} ${y}`; };

// Julat hari operasi untuk tarikh D.
function windowOf(dateStr, s) {
  let close = s.close_minutes;
  if (close <= s.open_minutes) close += 1440;
  const to = L.localDate(dateStr, close).getTime();
  return { from: to - DAY, to, open: hhmm(s.open_minutes), close: hhmm(close), allDay: s.open_minutes % 1440 === s.close_minutes % 1440 };
}

// Hari operasi terakhir yang sudah tutup, dan sama ada laporannya sudah boleh dihantar.
function latestClosing(db, now) {
  const s = getSettings(db);
  const t = now.getTime();
  for (const back of [0, 1, 2]) {
    const date = L.localDateString(new Date(t - back * DAY));
    const w = windowOf(date, s);
    if (w.to > t) continue;
    const active = db.prepare("SELECT COUNT(*) n FROM orders WHERE status IN ('new','preparing','ready','on_the_way') AND created_at >= ? AND created_at < ?").get(w.from, w.to).n;
    const since = t - w.to;
    return { date, ready: since >= 15 * 60000 && (!active || since >= 60 * 60000), active };
  }
  return null;
}

function closingReport(db, dateStr) {
  const s = getSettings(db);
  const w = windowOf(dateStr, s);
  const r = O.dailyReport(db, dateStr, w);
  const rows = db.prepare(`SELECT o.id, o.hall_code, o.status, o.total_cents, o.created_at, o.delivered_at, o.extra_minutes, o.paid, o.recon_at, r.name runner
    FROM orders o LEFT JOIN staff r ON r.id = o.runner_id WHERE o.created_at >= ? AND o.created_at < ?`).all(w.from, w.to);
  const done = rows.filter((o) => o.status === 'delivered');
  const hours = new Map();
  for (const o of done) {
    const h = new Date(o.created_at).getHours();
    const x = hours.get(h) || { hour: h, count: 0, cents: 0 };
    x.count++; x.cents += o.total_cents; hours.set(h, x);
  }
  // Susun jam ikut hari operasi (buka → tutup, lepas tengah malam di hujung).
  const openH = Math.floor(s.open_minutes / 60);
  const byHour = [...hours.values()].sort((a, b) => ((a.hour - openH + 24) % 24) - ((b.hour - openH + 24) % 24));
  const halls = new Map();
  for (const o of done) { const x = halls.get(o.hall_code) || { hall: o.hall_code, count: 0, cents: 0 }; x.count++; x.cents += o.total_cents; halls.set(o.hall_code, x); }
  const runners = new Map();
  for (const o of done.filter((x) => x.runner && x.delivered_at)) {
    const x = runners.get(o.runner) || { name: o.runner, count: 0, mins: 0 };
    x.count++; x.mins += (o.delivered_at - o.created_at) / 60000; runners.set(o.runner, x);
  }
  const late = done.filter((o) => o.delivered_at && o.delivered_at - o.created_at > (s.target_minutes + (o.extra_minutes || 0)) * 60000).length;
  const peak = byHour.reduce((a, b) => (b.count > (a ? a.count : 0) ? b : a), null);
  return {
    ...r,
    cinema: getCinemaName(db),
    longDate: longDate(dateStr),
    window: w.allDay ? `24 jam, tutup buku ${w.close}` : `${w.open} – ${w.close}`,
    target: s.target_minutes,
    late,
    unreconciled: done.filter((o) => o.paid && !o.recon_at).length,
    by_hour: byHour,
    peak,
    by_hall: [...halls.values()].sort((a, b) => b.cents - a.cents),
    by_runner: [...runners.values()].map((x) => ({ name: x.name, count: x.count, avg: Math.round((x.mins / x.count) * 10) / 10 })).sort((a, b) => b.count - a.count),
  };
}

// Mesej Telegram bertaip.
function closingText(r) {
  const L1 = [`🌙 Laporan penutupan${r.cinema ? ` · ${r.cinema}` : ''}`, `${r.longDate} (${r.window})`, ''];
  if (!r.orders) return [...L1, 'Tiada pesanan hari ini.', '', '📎 PDF di bawah.'].join('\n');
  L1.push(
    `💰 Jualan: ${rm(r.sales_cents)}`,
    `🧾 Pesanan: ${r.delivered} sampai · ${r.cancelled} batal${r.active ? ` · ${r.active} belum selesai` : ''}`,
    `   📱 DuitNow ${rm(r.qr_cents)} (${r.qr_count}) · 💵 Tunai ${rm(r.cash_cents)} (${r.cash_count})`,
    `⏱️ Purata hantar: ${r.avg_delivery_minutes == null ? '-' : `${r.avg_delivery_minutes} minit`} · lewat dari ${r.target} minit: ${r.late}`,
  );
  if (r.rating && r.rating.count) L1.push(`⭐ Rating: ${r.rating.avg} (${r.rating.count} undian)`);
  if (r.peak) L1.push(`🔥 Jam paling sibuk: ${String(r.peak.hour).padStart(2, '0')}:00 (${r.peak.count} pesanan)`);
  if (r.top_items.length) L1.push(`🏆 Terlaris: ${r.top_items.slice(0, 3).map((i) => `${i.name} ×${i.qty}`).join(', ')}`);
  if (r.cash_by_runner.length) L1.push(`💵 Tunai ikut staff (semak laci): ${r.cash_by_runner.map((x) => `${x.name} ${rm(x.cents)}`).join(', ')}`);
  if (r.unreconciled) L1.push(`🔎 Belum ditanda sepadan: ${r.unreconciled} bayaran (Admin › Hari ini › Padanan bayaran)`);
  L1.push('', '📎 Laporan penuh (PDF) di bawah.');
  return L1.join('\n');
}

// PDF A4 satu-dua muka surat.
function closingPdf(r) {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({ size: 'A4', margin: 40, bufferPages: true, info: { Title: `Laporan penutupan ${r.date}`, Author: 'JustScan' } });
    const out = [];
    doc.on('data', (b) => out.push(b)).on('end', () => resolve(Buffer.concat(out))).on('error', reject);
    const W = doc.page.width - 80;
    const RED = '#8f1830', GOLD = '#e8b400', INK = '#1d1a1c', MUTED = '#6b5f63', LINE = '#eadfd8';
    const B = 'Helvetica-Bold', N = 'Helvetica';

    // Kepala.
    doc.rect(0, 0, doc.page.width, 110).fill('#2a0c15');
    doc.fill(GOLD).font(B).fontSize(9).text('LAPORAN PENUTUPAN HARIAN', 40, 30, { characterSpacing: 2 });
    doc.fill('#ffffff').font(B).fontSize(22).text(`JustScan${r.cinema ? ` · ${r.cinema}` : ''}`, 40, 46);
    doc.fill('#f3dfe4').font(N).fontSize(11).text(`${r.longDate}   ·   Waktu operasi ${r.window}`, 40, 78);
    doc.y = 130;

    const section = (title) => {
      if (doc.y > doc.page.height - 140) doc.addPage();
      doc.moveDown(0.6).fill(RED).font(B).fontSize(12).text(title, 40);
      doc.moveTo(40, doc.y + 2).lineTo(40 + W, doc.y + 2).lineWidth(1.5).stroke(GOLD);
      doc.moveDown(0.6);
    };
    const table = (cols, rowsArr, widths) => {
      const x0 = 40;
      const drawRow = (vals, bold, shade) => {
        if (doc.y > doc.page.height - 60) doc.addPage();
        const y = doc.y;
        if (shade) doc.rect(x0, y - 2, W, 16).fill('#f6f1ee');
        let x = x0;
        vals.forEach((v, i) => {
          const right = i > 0 && widths[i] < 0.3;
          doc.fill(bold ? INK : '#333').font(bold ? B : N).fontSize(9)
            .text(String(v), x + 4, y + 1, { width: W * widths[i] - 8, align: right ? 'right' : 'left', lineBreak: false, ellipsis: true });
          x += W * widths[i];
        });
        doc.y = y + 16;
      };
      drawRow(cols, true, true);
      rowsArr.forEach((row) => { drawRow(row, false, false); doc.moveTo(x0, doc.y - 2).lineTo(x0 + W, doc.y - 2).lineWidth(0.5).stroke(LINE); });
      doc.moveDown(0.3);
    };

    if (!r.orders) {
      doc.fill(INK).font(N).fontSize(12).text('Tiada pesanan pada hari operasi ini.', 40, 140);
      doc.end();
      return;
    }

    // Kad KPI.
    const kpis = [
      ['Jualan', rm(r.sales_cents)],
      ['Pesanan sampai', `${r.delivered}`],
      ['Batal', `${r.cancelled}`],
      ['Purata hantar', r.avg_delivery_minutes == null ? '-' : `${r.avg_delivery_minutes} min`],
      ['Lewat (> ' + r.target + ' min)', `${r.late}`],
      ['Rating', r.rating && r.rating.count ? `${r.rating.avg} / 5` : '-'],
    ];
    const kw = (W - 5 * 8) / 6;
    kpis.forEach(([k, v], i) => {
      const x = 40 + i * (kw + 8);
      doc.roundedRect(x, 130, kw, 54, 6).fillAndStroke('#fffaf0', LINE);
      doc.fill(MUTED).font(N).fontSize(7.5).text(k.toUpperCase(), x + 7, 138, { width: kw - 14 });
      doc.fill(RED).font(B).fontSize(i === 0 ? 13 : 15).text(v, x + 7, 158, { width: kw - 14 });
    });
    doc.y = 196;

    section('Bayaran');
    table(['Cara bayar', 'Bil.', 'Jumlah'], [
      ['DuitNow QR', r.qr_count, rm(r.qr_cents)],
      ['Tunai', r.cash_count, rm(r.cash_cents)],
      ['Jumlah', r.qr_count + r.cash_count, rm(r.sales_cents)],
    ], [0.6, 0.15, 0.25]);
    if (r.cash_by_runner.length) {
      doc.fill(MUTED).font(N).fontSize(8.5).text('Tunai dikutip ikut staff (padankan dengan laci):', 40);
      doc.moveDown(0.3);
      table(['Staff', 'Tunai'], r.cash_by_runner.map((x) => [x.name, rm(x.cents)]), [0.75, 0.25]);
    }
    if (r.unreconciled) doc.fill(RED).font(B).fontSize(9).text(`${r.unreconciled} bayaran belum ditanda sepadan (Admin › Hari ini › Padanan bayaran).`, 40).moveDown(0.3);

    // Carta jualan ikut jam.
    if (r.by_hour.length) {
      section('Pesanan ikut jam');
      const top = doc.y + 12, h = 90, n = r.by_hour.length, bw = Math.min(34, (W - 10) / n - 6);
      const max = Math.max(...r.by_hour.map((x) => x.count));
      r.by_hour.forEach((x, i) => {
        const bh = Math.max(2, (x.count / max) * h);
        const bx = 40 + i * (bw + 6);
        doc.rect(bx, top + h - bh, bw, bh).fill(r.peak && x.hour === r.peak.hour ? GOLD : RED);
        doc.fill(INK).font(B).fontSize(7.5).text(String(x.count), bx, top + h - bh - 10, { width: bw, align: 'center' });
        doc.fill(MUTED).font(N).fontSize(7).text(`${String(x.hour).padStart(2, '0')}:00`, bx - 3, top + h + 3, { width: bw + 6, align: 'center' });
      });
      doc.y = top + h + 18;
    }

    section('Item terjual');
    table(['Item', 'Kuantiti', 'Jumlah'], r.items.map((i) => [i.name, i.qty, rm(i.cents)]), [0.6, 0.15, 0.25]);

    if (r.by_hall.length) {
      section('Ikut dewan');
      table(['Dewan', 'Pesanan', 'Jualan'], r.by_hall.map((x) => [x.hall, x.count, rm(x.cents)]), [0.6, 0.15, 0.25]);
    }
    if (r.by_runner.length) {
      section('Crew penghantar');
      table(['Nama', 'Hantar', 'Purata (min)'], r.by_runner.map((x) => [x.name, x.count, x.avg]), [0.6, 0.15, 0.25]);
    }
    if (r.cancelled_list.length) {
      section('Pesanan dibatalkan');
      const t = (ms) => { const d = new Date(ms); return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`; };
      table(['Masa', 'Pesanan', 'Kerusi', 'Sebab', 'Nilai'], r.cancelled_list.map((x) => [t(x.time), `#${x.number}`, `${x.hall_code} ${x.seat}`, x.reason || '-', rm(x.cents)]), [0.1, 0.13, 0.17, 0.42, 0.18]);
    }
    if (r.rating && r.rating.comments && r.rating.comments.length) {
      section('Komen / rating rendah');
      table(['Pesanan', 'Bintang', 'Komen', 'Crew'], r.rating.comments.slice(0, 15).map((c) => [`#${c.number}`, c.stars, c.note || '-', c.runner || '-']), [0.14, 0.1, 0.56, 0.2]);
    }

    // Kaki.
    const range = doc.bufferedPageRange();
    for (let i = range.start; i < range.start + range.count; i++) {
      doc.switchToPage(i);
      doc.page.margins.bottom = 0; // tulis di kaki tanpa cipta muka surat baru
      doc.fill(MUTED).font(N).fontSize(7.5).text(`Dijana automatik oleh JustScan · ${r.date} · muka ${i + 1}/${range.count}`, 40, doc.page.height - 30, { width: W, align: 'center', lineBreak: false });
    }
    doc.end();
  });
}

module.exports = { latestClosing, closingReport, closingText, closingPdf, windowOf };
