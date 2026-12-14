(function () {
  const { esc, rm, api, toast } = window.SP;
  const $ = (id) => document.getElementById(id);
  $('logo').innerHTML = SP.LOGO;
  $('logout').addEventListener('click', SP.logout);
  const ROLE = { kitchen: 'Dapur', runner: 'Runner', admin: 'Admin' };
  const LOC = SP.LANG === 'en' ? 'en-MY' : 'ms-MY'; // tarikh/masa ikut bahasa panel
  const L = SP.t;
  const today = () => {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  };
  let data = null;

  // ---------- tab ----------
  function show(tab) {
    document.querySelectorAll('#nav button').forEach((b) => b.classList.toggle('on', b.dataset.tab === tab));
    document.querySelectorAll('[data-pane]').forEach((p) => (p.hidden = p.dataset.pane !== tab));
    if (tab === 'report') loadReport();
    else loadOverview();
    if (tab === 'history') loadHistory();
    if (tab === 'promo') loadPromo();
    if (tab === 'security') window.SP_loadSecurity && window.SP_loadSecurity();
    if (/^[a-z]+$/.test(tab)) history.replaceState(null, '', `#${tab}`);
  }
  $('nav').addEventListener('click', (e) => { const b = e.target.closest('[data-tab]'); if (b) show(b.dataset.tab); });

  const sw = (on, attrs) => `<button class="switch" role="switch" aria-checked="${on}" ${attrs}></button>`;

  // ---------- laporan ----------
  $('repDate').value = today();
  $('repDate').addEventListener('change', loadReport);
  $('repPrint').addEventListener('click', printReport);
  let cinemaName = '';
  api('/api/public/info').then((d) => { cinemaName = d.cinema || ''; }).catch(() => {});

  // Laporan harian untuk dicetak (A4, hitam putih, dengan ruang tandatangan).
  async function printReport() {
    const date = $('repDate').value || today();
    let r;
    try { r = await api(`/api/admin/report?date=${date}`); } catch (e) { toast(e.message); return; }
    const [y, m, d] = date.split('-').map(Number);
    const day = new Date(y, m - 1, d).toLocaleDateString(LOC, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
    const now = new Date().toLocaleString(LOC, { day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit' });
    const hm = (ts) => new Date(ts).toLocaleTimeString(LOC, { hour: 'numeric', minute: '2-digit' });
    const qty = r.items.reduce((a, i) => a + i.qty, 0);
    const row = (l, v, cls = '') => `<tr class="${cls}"><td>${esc(l)}</td><td class="num">${esc(v)}</td></tr>`;
    $('printRep').innerHTML = `
      <header class="pr-head">
        <div><div class="pr-brand">${esc(cinemaName || 'Menu Wayang')}</div><h1>Laporan Jualan Harian</h1><div class="pr-date">${esc(day)}</div></div>
        <div class="pr-meta">Scan &amp; Pesan<br>Dicetak: ${esc(now)}</div>
      </header>

      <section class="pr-kpis">
        <div><small>Jumlah jualan</small><b>${rm(r.sales_cents)}</b></div>
        <div><small>Pesanan selesai</small><b>${r.delivered}</b></div>
        <div><small>Item dijual</small><b>${qty}</b></div>
        <div><small>Purata masa hantar</small><b>${r.avg_delivery_minutes == null ? '–' : `${r.avg_delivery_minutes} min`}</b></div>
      </section>

      <div class="pr-cols">
        <section>
          <h2>Ringkasan bayaran</h2>
          <table>
            <tr><th>Kaedah</th><th class="num">Pesanan</th><th class="num">Jumlah</th></tr>
            <tr><td>DuitNow QR</td><td class="num">${r.qr_count}</td><td class="num">${rm(r.qr_cents)}</td></tr>
            <tr><td>Tunai</td><td class="num">${r.cash_count}</td><td class="num">${rm(r.cash_cents)}</td></tr>
            <tr class="tot"><td>Jumlah</td><td class="num">${r.delivered}</td><td class="num">${rm(r.sales_cents)}</td></tr>
          </table>
          <h2>Status pesanan</h2>
          <table>
            ${row('Jumlah pesanan diterima', r.orders)}
            ${row('Selesai (dihantar dan dibayar)', r.delivered)}
            ${row('Dibatalkan', r.cancelled)}
            ${r.active ? row('Belum selesai semasa dicetak', r.active, 'warn') : ''}
          </table>
        </section>
        <section>
          <h2>Tunai dikutip setiap staff</h2>
          <table>
            <tr><th>Staff</th><th class="num">Tunai</th><th class="sig">Tandatangan</th></tr>
            ${r.cash_by_runner.map((c) => `<tr><td>${esc(c.name)}</td><td class="num">${rm(c.cents)}</td><td class="sig"></td></tr>`).join('') || '<tr><td colspan="3" class="muted">Tiada kutipan tunai.</td></tr>'}
            <tr class="tot"><td>Jumlah tunai</td><td class="num">${rm(r.cash_cents)}</td><td></td></tr>
          </table>
          <table class="pr-check"><tr><td>Tunai sebenar dalam laci</td><td class="line">RM</td></tr><tr><td>Beza (lebih / kurang)</td><td class="line">RM</td></tr></table>
        </section>
      </div>

      <section>
        <h2>Jualan mengikut item</h2>
        <table class="pr-items">
          <tr><th>#</th><th>Item</th><th class="num">Kuantiti</th><th class="num">Jualan</th></tr>
          ${r.items.map((i, n) => `<tr><td>${n + 1}</td><td>${esc(i.name)}</td><td class="num">${i.qty}</td><td class="num">${rm(i.cents)}</td></tr>`).join('') || '<tr><td colspan="4" class="muted">Tiada jualan.</td></tr>'}
          ${r.items.length ? `<tr class="tot"><td></td><td>Jumlah</td><td class="num">${qty}</td><td class="num">${rm(r.sales_cents)}</td></tr>` : ''}
        </table>
      </section>

      ${r.cancelled_list.length ? `<section>
        <h2>Pesanan dibatalkan</h2>
        <table>
          <tr><th>No.</th><th>Masa</th><th>Kerusi</th><th>Sebab</th><th class="num">Nilai</th></tr>
          ${r.cancelled_list.map((c) => `<tr><td>${esc(c.number)}</td><td>${esc(hm(c.time))}</td><td>${esc(c.hall_code)} ${esc(c.seat)}</td><td>${esc(c.reason || '–')}</td><td class="num">${rm(c.cents)}</td></tr>`).join('')}
        </table>
      </section>` : ''}

      <footer class="pr-sign">
        <div><span></span>Disediakan oleh (nama &amp; tandatangan)</div>
        <div><span></span>Disemak oleh (pengurus)</div>
        <div><span></span>Tarikh</div>
      </footer>`;
    const old = document.title;
    document.title = `Laporan-Jualan-${date}`; // nama fail bila simpan sebagai PDF
    window.addEventListener('afterprint', () => { document.title = old; }, { once: true });
    window.print();
  }
  // ---------- trend jualan (graf bar harian) ----------
  const tr = { days: 14, metric: 'sales', data: null, hover: -1 };
  const rmShort = (c) => { const v = c / 100; return v >= 1000 ? `RM${(v / 1000).toFixed(v >= 10000 ? 0 : 1)}k` : `RM${Math.round(v)}`; };
  const dLabel = (s, opts) => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d).toLocaleDateString(LOC, opts); };
  const valOf = (x) => (tr.metric === 'sales' ? x.sales_cents : x.orders);
  const fmtVal = (v) => (tr.metric === 'sales' ? rm(v) : `${v} pesanan`);
  const niceMax = (v) => {
    if (v <= 0) return tr.metric === 'sales' ? 10000 : 4;
    const raw = v / 4; const p = 10 ** Math.floor(Math.log10(raw));
    const step = [1, 2, 2.5, 5, 10].map((k) => k * p).find((k) => k >= raw);
    return step * 4;
  };
  const segPick = (el, attr, cb) => el.addEventListener('click', (e) => {
    const b = e.target.closest('button'); if (!b) return;
    el.querySelectorAll('button').forEach((x) => x.classList.toggle('on', x === b));
    cb(b.dataset[attr]);
  });
  segPick($('trRange'), 'days', (v) => { tr.days = Number(v); loadTrend(); });
  segPick($('trMetric'), 'm', (v) => { tr.metric = v; drawTrend(); });

  async function loadTrend() {
    const end = $('repDate').value || today();
    try { tr.data = await api(`/api/admin/trend?days=${tr.days}&end=${end}`); } catch (e) { toast(e.message); return; }
    const t = tr.data;
    const best = t.days.reduce((a, x) => (x.sales_cents > (a ? a.sales_cents : -1) ? x : a), null);
    const pct = t.prev_total_cents ? Math.round(((t.total_cents - t.prev_total_cents) / t.prev_total_cents) * 100) : null;
    $('trSub').textContent = `${dLabel(t.days[0].date, { day: 'numeric', month: 'short' })} – ${dLabel(t.end, { day: 'numeric', month: 'short', year: 'numeric' })}`;
    const stat = (l, v, extra = '') => `<div><small class="muted">${esc(l)}</small><b>${esc(v)}</b>${extra}</div>`;
    $('trStats').innerHTML =
      stat(`Jumlah ${tr.days} hari`, rm(t.total_cents), `<span class="small muted">${t.orders} pesanan</span>`) +
      stat('Purata sehari', rm(Math.round(t.total_cents / tr.days))) +
      stat('Hari terbaik', best && best.sales_cents ? rm(best.sales_cents) : '–', best && best.sales_cents ? `<span class="small muted">${esc(dLabel(best.date, { weekday: 'short', day: 'numeric', month: 'short' }))}</span>` : '') +
      stat(`Banding ${tr.days} hari sebelum`, pct == null ? '–' : `${pct >= 0 ? '▲' : '▼'} ${Math.abs(pct)}%`,
        `<span class="small muted">${t.prev_total_cents ? `dahulu ${rm(t.prev_total_cents)}` : 'tiada data dahulu'}</span>`).replace('<b>', pct == null ? '<b>' : `<b class="${pct >= 0 ? 'up' : 'down'}">`);
    $('trTbl').innerHTML = t.days.slice().reverse().map((x) => `<tr><td>${esc(dLabel(x.date, { weekday: 'short', day: 'numeric', month: 'short' }))}</td><td class="num">${x.orders}</td><td class="num">${x.cancelled}</td><td class="num">${rm(x.sales_cents)}</td></tr>`).join('');
    drawTrend();
  }

  function drawTrend() {
    const t = tr.data; if (!t) return;
    const svg = $('trSvg');
    const W = Math.max(280, $('trPlot').clientWidth);
    const H = W < 600 ? 200 : 240;
    const L = 54, R = 8, T = 10, B = 26;
    const pw = W - L - R, ph = H - T - B;
    const n = t.days.length;
    const vals = t.days.map(valOf);
    const max = niceMax(Math.max(...vals));
    const band = pw / n;
    const bw = Math.min(24, Math.max(3, band * 0.62));
    const y = (v) => T + ph - (v / max) * ph;
    const sel = $('repDate').value || today();
    svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
    svg.setAttribute('width', W); svg.setAttribute('height', H);
    let g = '';
    for (let i = 0; i <= 4; i++) {
      const v = (max / 4) * i; const yy = y(v).toFixed(1);
      g += `<line class="tr-grid${i ? '' : ' base'}" x1="${L}" x2="${W - R}" y1="${yy}" y2="${yy}"/>`;
      g += `<text class="tr-ax" x="${L - 8}" y="${yy}" dy=".32em" text-anchor="end">${esc(tr.metric === 'sales' ? rmShort(v) : String(Math.round(v)))}</text>`;
    }
    const every = Math.max(1, Math.ceil(n / Math.floor(pw / 46)));
    t.days.forEach((x, i) => {
      const cx = L + band * i + band / 2;
      const v = vals[i];
      const top = y(v); const h = T + ph - top;
      const cls = `tr-bar${x.date === sel ? ' sel' : ''}${i === tr.hover ? ' hov' : ''}`;
      if (h > 0.5) {
        const r = Math.min(4, bw / 2, h);
        // Hujung data bulat 4px, rata di garis dasar.
        g += `<path class="${cls}" d="M${(cx - bw / 2).toFixed(1)} ${(T + ph).toFixed(1)} V${(top + r).toFixed(1)} q0 ${-r} ${r} ${-r} H${(cx + bw / 2 - r).toFixed(1)} q${r} 0 ${r} ${r} V${(T + ph).toFixed(1)} Z"/>`;
      }
      // Label tarikh dikira dari hari terakhir supaya hari terkini sentiasa berlabel.
      if ((n - 1 - i) % every === 0) {
        g += `<text class="tr-ax${x.date === sel ? ' sel' : ''}" x="${cx.toFixed(1)}" y="${H - 8}" text-anchor="middle">${esc(dLabel(x.date, { day: 'numeric', month: n > 14 ? 'numeric' : 'short' }))}</text>`;
      }
    });
    if (tr.hover >= 0) g = `<line class="tr-cross" x1="${(L + band * tr.hover + band / 2).toFixed(1)}" x2="${(L + band * tr.hover + band / 2).toFixed(1)}" y1="${T}" y2="${T + ph}"/>` + g;
    svg.innerHTML = g;
    svg.dataset.l = L; svg.dataset.band = band;
    $('trEmpty').hidden = vals.some((v) => v > 0);
  }

  function trendTip(i, px) {
    const t = tr.data; const tip = $('trTip');
    if (!t || i < 0) { tip.hidden = true; return; }
    const x = t.days[i];
    tip.replaceChildren();
    const b = document.createElement('b'); b.textContent = fmtVal(valOf(x));
    const d = document.createElement('div'); d.textContent = dLabel(x.date, { weekday: 'long', day: 'numeric', month: 'long' });
    const s = document.createElement('small');
    s.textContent = tr.metric === 'sales' ? `${x.orders} pesanan selesai${x.cancelled ? ` · ${x.cancelled} batal` : ''}` : `${rm(x.sales_cents)}${x.cancelled ? ` · ${x.cancelled} batal` : ''}`;
    tip.append(b, d, s);
    tip.hidden = false;
    const pw = $('trPlot').clientWidth;
    const w = tip.offsetWidth;
    // Di sebelah garis silang (kanan, atau kiri jika tiada ruang) supaya bar tidak ditutup.
    tip.style.left = `${px + 12 + w <= pw ? px + 12 : Math.max(0, px - 12 - w)}px`;
  }
  const trIndex = (clientX) => {
    const svg = $('trSvg'); const r = svg.getBoundingClientRect();
    const i = Math.floor((clientX - r.left - Number(svg.dataset.l)) / Number(svg.dataset.band));
    return tr.data && i >= 0 && i < tr.data.days.length ? i : -1;
  };
  const setHover = (i) => {
    if (i === tr.hover) return;
    tr.hover = i; drawTrend();
    const svg = $('trSvg');
    trendTip(i, i < 0 ? 0 : Number(svg.dataset.l) + Number(svg.dataset.band) * (i + 0.5));
  };
  $('trSvg').addEventListener('pointermove', (e) => setHover(trIndex(e.clientX)));
  $('trSvg').addEventListener('pointerleave', () => setHover(-1));
  $('trSvg').addEventListener('click', (e) => {
    const i = trIndex(e.clientX); if (i < 0) return;
    $('repDate').value = tr.data.days[i].date;
    loadReport(false);
    drawTrend();
  });
  $('trSvg').addEventListener('keydown', (e) => {
    if (!tr.data) return;
    const n = tr.data.days.length;
    if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') { e.preventDefault(); setHover(Math.max(0, Math.min(n - 1, (tr.hover < 0 ? n - 1 : tr.hover) + (e.key === 'ArrowRight' ? 1 : -1)))); }
    if (e.key === 'Enter' && tr.hover >= 0) { $('repDate').value = tr.data.days[tr.hover].date; loadReport(false); drawTrend(); }
  });
  $('trSvg').addEventListener('blur', () => setHover(-1));
  let trRs; window.addEventListener('resize', () => { clearTimeout(trRs); trRs = setTimeout(drawTrend, 120); });

  // Rating penonton: purata, taburan bintang, ikut runner, komen.
  const starStr = (n) => '★'.repeat(n) + '☆'.repeat(5 - n);
  function paintRating(g) {
    if (!g || !g.count) {
      $('rateSum').innerHTML = '<p class="muted">Belum ada rating untuk tarikh ini.</p>';
      $('rateRunner').innerHTML = '<tr><td colspan="3" class="muted">–</td></tr>';
      $('rateComments').innerHTML = '<p class="muted small">Tiada komen.</p>';
      return;
    }
    const max = Math.max(...g.stars, 1);
    $('rateSum').innerHTML = `<div class="rs-big"><b>${g.avg.toFixed(1)}</b><span class="rs-stars" aria-hidden="true">${starStr(Math.round(g.avg))}</span><span class="small muted">${g.count} rating</span></div>
      <div class="rs-bars">${[5, 4, 3, 2, 1].map((n) => `<div class="rs-row"><span>${n} ★</span><div class="rs-track"><i style="width:${(g.stars[n - 1] / max) * 100}%"></i></div><span class="num">${g.stars[n - 1]}</span></div>`).join('')}</div>`;
    $('rateRunner').innerHTML = g.by_runner.map((x) => `<tr><td>${esc(x.name)}</td><td class="num">${x.count}</td><td class="num">${x.avg.toFixed(1)} ★</td></tr>`).join('');
    $('rateComments').innerHTML = g.comments.length ? g.comments.map((c) => `<div class="rc-item${c.stars <= 2 ? ' low' : ''}">
      <div class="row between"><span class="rs-stars">${starStr(c.stars)}</span><span class="small muted">#${esc(c.number)} · ${esc(c.seat)}${c.runner ? ` · ${esc(c.runner)}` : ''} · ${esc(SP.clock(c.at))}</span></div>
      ${c.note ? `<p>“${esc(c.note)}”</p>` : '<p class="muted small">Tiada komen.</p>'}</div>`).join('') : '<p class="muted small">Tiada komen.</p>';
  }

  // ---------- padanan bayaran (semak dengan penyata bank / laci tunai) ----------
  let recon = null, reconF = 'all';
  const PM = { qr: 'DuitNow QR', cash: 'Tunai', online: 'Online' };
  async function loadRecon() {
    const date = $('repDate').value || today();
    $('reconCsv').href = `/api/admin/reconcile.csv?date=${date}`;
    try { recon = await api(`/api/admin/reconcile?date=${date}`); } catch (e) { toast(e.message); return; }
    paintRecon();
  }
  function paintRecon() {
    const r = recon;
    const order = ['qr', 'cash', 'online'].filter((m) => r.totals[m]);
    $('reconSum').innerHTML = order.map((m) => {
      const x = r.totals[m];
      const all = x.checked_count === x.count;
      return `<div class="rc-tile ${m}${all ? ' ok' : ''}"><span class="small muted">${esc(L(PM[m]))}</span><b>${rm(x.cents)}</b>
        <span class="small">${esc(x.count === 1 ? L('1 bayaran') : L('{n} bayaran', { n: x.count }))} · ${all ? `✅ ${esc(L('Semua disemak'))}` : esc(L('Disemak {a}/{b}', { a: x.checked_count, b: x.count }))}</span>
        ${all ? '' : `<button class="btn sm primary" type="button" data-rall="${m}">${esc(L('Tanda semua sepadan'))}</button>`}</div>`;
    }).join('') || `<p class="muted small">${esc(L('Tiada bayaran diterima pada tarikh ini.'))}</p>`;
    $('reconSwitch').hidden = !r.switched;
    if (r.switched === 1) $('reconSwitch').textContent = L('1 pesanan dibayar dengan cara berbeza daripada pilihan penonton (ditanda ⇄). Semak dengan staff yang kutip.');
    else if (r.switched) $('reconSwitch').textContent = L('{n} pesanan dibayar dengan cara berbeza daripada pilihan penonton (ditanda ⇄). Semak dengan staff yang kutip.', { n: r.switched });
    const rows = r.rows.filter((x) => reconF === 'all' || (reconF === 'todo' ? !x.recon_at : x.method === reconF));
    $('reconTbl').innerHTML = rows.map((x) => `<tr class="${x.recon_at ? 'ok' : ''}"><td class="nowrap">${esc(SP.clock(x.at))}</td><td><b>#${esc(x.number)}</b></td><td>${esc(x.hall_code)} · ${esc(x.seat)}</td>
      <td class="nowrap"><span class="tag ${x.method === 'cash' ? '' : 'qr'}">${esc(L(PM[x.method] || x.method))}</span>${x.switched ? ` <span class="rc-sw" title="${esc(L('Penonton pilih {m}', { m: L(PM[x.chosen]) }))}">⇄</span>` : ''}</td>
      <td class="num">${rm(x.cents)}</td><td>${esc(x.collector)}</td>
      <td><label class="rc-chk"><input type="checkbox" data-rid="${x.id}"${x.recon_at ? ' checked' : ''}><span class="small muted">${x.recon_at ? esc(x.recon_by) : ''}</span></label></td></tr>`).join('') ||
      `<tr><td colspan="7" class="muted">${esc(L(r.rows.length ? 'Semua sudah disemak.' : 'Tiada bayaran.'))}</td></tr>`;
  }
  $('reconF').addEventListener('click', (e) => {
    const b = e.target.closest('[data-f]');
    if (!b) return;
    reconF = b.dataset.f;
    $('reconF').querySelectorAll('button').forEach((x) => x.classList.toggle('on', x === b));
    if (recon) paintRecon();
  });
  $('recon').addEventListener('change', async (e) => {
    const c = e.target.closest('[data-rid]');
    if (!c) return;
    try { await api('/api/admin/reconcile', { method: 'POST', body: { ids: [Number(c.dataset.rid)], ok: c.checked } }); } catch (err) { toast(err.message); }
    loadRecon();
  });
  $('recon').addEventListener('click', async (e) => {
    const b = e.target.closest('[data-rall]');
    if (!b) return;
    const x = recon.totals[b.dataset.rall];
    if (!confirm(L('Tanda {n} bayaran {m} ({amt}) sebagai sepadan? Pastikan jumlah sama dengan penyata bank / laci.', { n: x.count - x.checked_count, m: L(PM[b.dataset.rall]), amt: rm(x.cents - x.checked_cents) }))) return;
    try { await api('/api/admin/reconcile', { method: 'POST', body: { date: recon.date, method: b.dataset.rall } }); } catch (err) { toast(err.message); }
    loadRecon();
  });

  async function loadReport(withTrend = true) {
    if (withTrend) loadTrend();
    loadRecon();
    try {
      const r = await api(`/api/admin/report?date=${$('repDate').value || today()}`);
      // [label, nilai, warna, ikon] — nilai sentiasa dari laporan pelayan.
      const k = [
        ['Jualan (selesai)', rm(r.sales_cents), 'gold hero', '💰'],
        ['DuitNow QR', rm(r.qr_cents), 'purple', '📲'],
        ['Tunai', rm(r.cash_cents), 'green', '💵'],
        ['Pesanan', `${r.orders}`, 'orange', '🧾'],
        ['Selesai / batal', `${r.delivered} / ${r.cancelled}`, 'green', '✅'],
        ['Sedang diproses', `${r.active}`, 'orange', '🍿'],
        ['Purata masa hantar', r.avg_delivery_minutes == null ? '–' : `${r.avg_delivery_minutes} min`, 'purple', '⏱️'],
      ];
      $('kpis').innerHTML = k.map(([l, v, tone, ico]) => `<div class="kpi ${tone}"><span class="kpi-ico" aria-hidden="true">${ico}</span><span class="small muted">${esc(l)}</span><b>${esc(v)}</b></div>`).join('');
      $('cashTbl').innerHTML = r.cash_by_runner.map((c) => `<tr><td>${esc(c.name)}</td><td class="num">${rm(c.cents)}</td></tr>`).join('') || '<tr><td colspan="2" class="muted">Tiada kutipan tunai.</td></tr>';
      paintRating(r.rating);
      $('itemTbl').innerHTML = r.top_items.map((i) => `<tr><td>${esc(i.name)}</td><td class="num">${i.qty}</td><td class="num">${rm(i.cents)}</td></tr>`).join('') || '<tr><td colspan="3" class="muted">Tiada jualan.</td></tr>';
    } catch (e) { toast(e.message); }
  }

  // ---------- data utama ----------
  window.SP_reloadOverview = () => loadOverview();
  async function loadOverview() {
    try { data = await api('/api/admin/overview'); } catch (e) { toast(e.message); return; }
    const cnt = (id, n) => { const el = $(id); if (el) el.textContent = n; };
    cnt('menuCnt', data.menu.length); cnt('hallCnt', data.halls.length); cnt('showCnt', data.showings.length); cnt('staffCnt', data.staff.length);
    $('menuTbl').innerHTML = data.menu.map((m) => `<tr class="${m.available ? '' : 'off'}">
      <td><div class="thumb sm">${m.photo ? `<img src="${esc(m.photo)}" alt="">` : SP.art.food(m)}</div></td>
      <td class="menu-name"><b>${esc(m.name)}${m.size ? ` (${esc(m.size)})` : ''}</b><small>${esc(m.code)}${m.photo ? ' · gambar sebenar' : m.art ? ' · ilustrasi pilihan' : ''}</small></td>
      <td>${esc(m.category)}</td><td class="num">${rm(m.price_cents)}</td>
      <td>${sw(!!m.available, `data-menu="${esc(m.code)}" aria-label="Tersedia: ${esc(m.name)}"`)}</td>
      <td>${sw(!!m.addon, `data-addon="${esc(m.code)}" aria-label="Add-on: ${esc(m.name)}"`)}</td>
      <td><button class="btn small ghost" data-edit="${esc(m.code)}">Sunting</button></td></tr>`).join('') ||
      '<tr><td colspan="7" class="muted">Belum ada menu. Tekan "Tambah item" atau import template Excel.</td></tr>';
    $('hallTbl').innerHTML = data.halls.map((h) => `<tr class="${h.status === 'Aktif' ? '' : 'off'}"><td><span class="code-pill">${esc(h.code)}</span></td><td>${esc(h.name)}</td><td>${esc(h.door)}</td><td class="num">${h.rows}</td>
      <td class="num">${h.seats}${h.rows ? '' : ' <span class="tag late">Tiada susun atur</span>'}</td><td>${sw(h.status === 'Aktif', `data-hall="${esc(h.code)}" aria-label="Aktif: ${esc(h.name)}"`)}</td>
      <td><button class="btn small ghost" type="button" data-plan="${esc(h.code)}">Sunting pelan</button></td></tr>`).join('') ||
      '<tr><td colspan="7" class="muted">Belum ada dewan. Tekan "Tambah dewan" atau import template Excel.</td></tr>';
    const open = new Set(data.orderable);
    $('showTbl').innerHTML = data.showings.map((s) => `<tr><td class="nowrap">${esc(s.date)}</td><td>${esc(s.hall_code)}</td><td>${esc(s.film)}</td><td>${esc(s.start)}</td><td>${esc(s.end)}</td>
      <td>${open.has(s.id) ? '<span class="tag qr">Ya</span>' : '<span class="muted small">Tidak</span>'}</td></tr>`).join('') ||
      '<tr><td colspan="6" class="muted">Tiada jadual akan datang. Import tab Jadual_Tayangan.</td></tr>';
    $('staffTbl').innerHTML = data.staff.map((s) => `<tr class="${s.active ? '' : 'off'}"><td><span class="av" aria-hidden="true">${esc((s.name || '?').trim().charAt(0).toUpperCase())}</span><b>${esc(s.name)}</b></td><td><span class="role-pill ${esc(s.role)}">${esc(ROLE[s.role])}</span></td>
      <td>${s.role === 'admin' ? '' : s.has_pin ? '<span class="tag qr">PIN sendiri</span>' : '<span class="tag">PIN bersama</span>'}</td><td>${esc(s.phone)}</td><td>${esc(s.shift)}</td>
      <td>${sw(!!s.active, `data-staff="${s.id}" aria-label="Aktif: ${esc(s.name)}"`)}</td><td>${s.role === 'admin' ? '' : `<button class="btn sm ghost" data-sted="${s.id}">Sunting</button>`}</td></tr>`).join('') ||
      '<tr><td colspan="7" class="muted">Belum ada staff.</td></tr>';
    $('staffSignup').setAttribute('aria-checked', String(!!data.settings.staff_signup));
    const f = $('setForm');
    for (const [k, v] of Object.entries(data.settings)) if (f.elements[k]) f.elements[k].value = v;
    const hm = (m) => `${String(Math.floor(m / 60) % 24).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
    f.elements.open_time.value = hm(data.settings.open_minutes);
    f.elements.close_time.value = hm(data.settings.close_minutes);
    $('dnStatus').innerHTML = data.duitnow ? '<span class="tag qr">Sudah dimuat naik</span>' : '<span class="tag">Tiada, staff guna QR sendiri</span>';
  }

  // ---------- promosi (karusel halaman penonton) ----------
  let promo = null;
  // Kecilkan gambar telefon (biasanya beberapa MB) ke lebar maksimum 1600px, nisbah asal dikekalkan.
  // Auto saiz gambar promosi: sentiasa 1600 x 900 (16:9, saiz karusel penonton), tiada bahagian terpotong.
  // Hampir 16:9: potong tepi sedikit. Latar rata: isi warna latar itu. Lain (poster tegak/segi empat):
  // gambar penuh di tengah, kiri kanan diisi versi kabur gambar yang sama.
  async function wideJpeg(file) {
    const img = await createImageBitmap(file);
    const W = 1600, H = 900;
    const c = document.createElement('canvas');
    c.width = W; c.height = H;
    const x = c.getContext('2d');
    x.imageSmoothingQuality = 'high';
    const r = img.width / img.height;
    const b = trimBox(img);
    // Isi warna rata hanya untuk latar cerah (gambar produk atas putih); latar gelap/berwarna guna kabur.
    if (b.bg && (b.bg[0] + b.bg[1] + b.bg[2]) / 3 < 215) b.bg = null;
    if (r >= 1.6 && r <= 1.95) {
      const sw = Math.min(img.width, img.height * 16 / 9), sh = sw * 9 / 16;
      x.drawImage(img, (img.width - sw) / 2, (img.height - sh) / 2, sw, sh, 0, 0, W, H);
    } else {
      if (b.bg) {
        x.fillStyle = `rgb(${b.bg[0]},${b.bg[1]},${b.bg[2]})`;
        x.fillRect(0, 0, W, H);
      } else {
        // Latar kabur: kecilkan ke 32 x 18 kemudian besarkan (tanpa ctx.filter, jalan di Safari lama).
        const t = document.createElement('canvas');
        t.width = 32; t.height = 18;
        const sw = Math.min(img.width, img.height * 16 / 9), sh = sw * 9 / 16;
        t.getContext('2d').drawImage(img, (img.width - sw) / 2, (img.height - sh) / 2, sw, sh, 0, 0, 32, 18);
        x.drawImage(t, -60, -40, W + 120, H + 80);
        x.fillStyle = 'rgba(0,0,0,.35)';
        x.fillRect(0, 0, W, H);
        x.shadowColor = 'rgba(0,0,0,.55)'; x.shadowBlur = 40;
      }
      const src = b.bg ? b : { x: 0, y: 0, w: img.width, h: img.height };
      const s = Math.min((W * (b.bg ? 0.92 : 1)) / src.w, (H * (b.bg ? 0.92 : 1)) / src.h);
      const dw = src.w * s, dh = src.h * s;
      x.drawImage(img, src.x, src.y, src.w, src.h, (W - dw) / 2, (H - dh) / 2, dw, dh);
    }
    return new Promise((res) => c.toBlob(res, 'image/jpeg', 0.86));
  }
  function paintPromo() {
    const list = promo.images;
    $('promoMax').textContent = promo.max;
    $('promoCnt').textContent = list.length ? `${list.filter((i) => i.on).length}/${list.length}` : '';
    $('promoList').innerHTML = list.length
      ? list.map((i, k) => `<div class="promo-card${i.on ? '' : ' off'}" data-pid="${esc(i.id)}">
          <div class="pc-img"><img src="${esc(i.url)}" alt="" loading="lazy"><span class="pc-no">${k + 1}</span>${i.on ? '' : '<span class="pc-hid">Disorok</span>'}</div>
          <div class="pc-bar">
            <span class="pc-sw">${sw(i.on, `data-pon="${esc(i.id)}" aria-label="Papar kepada penonton"`)}<small>${i.on ? 'Dipapar' : 'Disorok'}</small></span>
            <span class="pc-acts">
              <button class="btn ghost small" type="button" data-pmove="-1" ${k === 0 ? 'disabled' : ''} aria-label="Naik">◀</button>
              <button class="btn ghost small" type="button" data-pmove="1" ${k === list.length - 1 ? 'disabled' : ''} aria-label="Turun">▶</button>
              <button class="btn danger small" type="button" data-pdel aria-label="Padam">Padam</button>
            </span>
          </div></div>`).join('')
      : '<div class="promo-empty"><b>Tiada gambar promosi.</b><span class="small muted">Tekan "Tambah gambar" untuk muat naik poster atau gambar combo.</span></div>';
    $('promoHot').setAttribute('aria-checked', promo.hot !== false);
    $('promoInfo').setAttribute('aria-checked', promo.info !== false);
    const f = $('promoForm');
    for (const lang of ['ms', 'en']) for (const k of ['title', 'sub']) f.elements[`${lang}_${k}`].value = ((promo.text || {})[lang] || {})[k] || '';
  }
  async function loadPromo() {
    try { promo = await api('/api/admin/promo'); paintPromo(); } catch (e) { toast(e.message); }
    checkWide();
  }
  // Gambar lama yang bukan 16:9: tunjuk butang "Selaraskan semua".
  async function checkWide() {
    const list = (promo && promo.images) || [];
    const dims = await Promise.all(list.map((i) => new Promise((ok) => {
      const im = new Image();
      im.onload = () => ok(Math.abs(im.naturalWidth / im.naturalHeight - 16 / 9) > 0.02);
      im.onerror = () => ok(false);
      im.src = i.url;
    })));
    const n = dims.filter(Boolean).length;
    $('promoFix').hidden = !n;
    $('promoFixN').textContent = n;
    promoOdd = list.filter((_, k) => dims[k]).map((i) => i.id);
  }
  let promoOdd = [];
  $('promoFixBtn').addEventListener('click', async () => {
    const btn = $('promoFixBtn');
    btn.disabled = true;
    let done = 0;
    for (const id of promoOdd) {
      const it = promo.images.find((i) => i.id === id);
      if (!it) continue;
      btn.textContent = `Menyelaras ${done + 1}/${promoOdd.length}…`;
      try {
        const blob = await wideJpeg(await (await fetch(it.url)).blob());
        promo = await api(`/api/admin/promo/image/${encodeURIComponent(id)}`, { method: 'PUT', body: await blob.arrayBuffer(), raw: true, type: 'image/jpeg' });
        done++;
      } catch (err) { toast(err.message || 'Gagal selaraskan satu gambar.'); }
    }
    btn.disabled = false;
    btn.textContent = 'Selaraskan semua ke 16:9';
    paintPromo();
    checkWide();
    if (done) toast(`${done} gambar diselaraskan ke 16:9.`);
  });
  const savePromo = async (body, msg) => {
    try { promo = await api('/api/admin/promo', { method: 'POST', body }); paintPromo(); if (msg) toast(msg); } catch (e) { toast(e.message); loadPromo(); }
  };
  $('promoFile').addEventListener('change', async (e) => {
    const files = [...e.target.files];
    e.target.value = '';
    for (const f of files) {
      try {
        const blob = await wideJpeg(f);
        promo = await api('/api/admin/promo/image', { method: 'POST', body: await blob.arrayBuffer(), raw: true, type: 'image/jpeg' });
        paintPromo();
      } catch (err) { toast(err.message || 'Gambar tidak dapat dibaca. Cuba JPG atau PNG.'); break; }
    }
    if (files.length) toast(files.length > 1 ? `${files.length} gambar ditambah.` : 'Gambar ditambah.');
  });
  $('promoList').addEventListener('click', async (e) => {
    const card = e.target.closest('[data-pid]');
    if (!card) return;
    const id = card.dataset.pid;
    const ids = promo.images.map((i) => i.id);
    const mv = e.target.closest('[data-pmove]');
    if (mv) {
      const k = ids.indexOf(id); const j = k + Number(mv.dataset.pmove);
      if (j < 0 || j >= ids.length) return;
      [ids[k], ids[j]] = [ids[j], ids[k]];
      return savePromo({ order: ids });
    }
    const on = e.target.closest('[data-pon]');
    if (on) return savePromo({ on: { [id]: on.getAttribute('aria-checked') !== 'true' } });
    if (e.target.closest('[data-pdel]')) {
      if (!confirm('Padam gambar promosi ini? Penonton tidak akan nampak lagi.')) return;
      try { promo = await api(`/api/admin/promo/image/${encodeURIComponent(id)}`, { method: 'DELETE' }); paintPromo(); toast('Gambar dipadam.'); } catch (err) { toast(err.message); }
    }
  });
  $('promoHot').addEventListener('click', () => savePromo({ hot: $('promoHot').getAttribute('aria-checked') !== 'true' }));
  $('promoInfo').addEventListener('click', () => savePromo({ info: $('promoInfo').getAttribute('aria-checked') !== 'true' }));
  $('promoForm').addEventListener('submit', (e) => {
    e.preventDefault();
    const f = e.target.elements;
    savePromo({ text: { ms: { title: f.ms_title.value, sub: f.ms_sub.value }, en: { title: f.en_title.value, sub: f.en_sub.value } } }, 'Teks promosi disimpan.');
  });

  // ---------- penyunting menu ----------
  // Auto saiz gambar menu: semua jadi segi empat 800 x 800 JPEG walau apa pun saiz asal.
  // 1. Buang tepi kosong (putih/warna rata) supaya makanan penuhkan bingkai.
  // 2. Latar rata: gambar penuh di tengah atas warna latar yang sama (tiada potongan).
  //    Hampir segi empat (±8%): potong tengah sedikit.
  //    Lain (poster tinggi, gambar lebar): gambar penuh di tengah, ruang kosong diisi versi kabur gambar sama.
  function trimBox(img) {
    const S = 160;
    const k = S / Math.max(img.width, img.height);
    const w = Math.max(1, Math.round(img.width * k)), h = Math.max(1, Math.round(img.height * k));
    const c = document.createElement('canvas');
    c.width = w; c.height = h;
    const x = c.getContext('2d', { willReadFrequently: true });
    x.drawImage(img, 0, 0, w, h);
    const d = x.getImageData(0, 0, w, h).data;
    const px = (i, j) => { const o = (j * w + i) * 4; return [d[o], d[o + 1], d[o + 2], d[o + 3]]; };
    const corners = [px(0, 0), px(w - 1, 0), px(0, h - 1), px(w - 1, h - 1)];
    const diff = (a, b) => Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1]) + Math.abs(a[2] - b[2]) + Math.abs(a[3] - b[3]);
    const full = { x: 0, y: 0, w: img.width, h: img.height };
    // Tepi hanya dibuang bila keempat-empat bucu sama warna (latar rata).
    if (corners.some((c2) => diff(c2, corners[0]) > 40)) return full;
    const bg = corners[0];
    let x0 = w, y0 = h, x1 = -1, y1 = -1;
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
      if (diff(px(i, j), bg) > 48) { if (i < x0) x0 = i; if (i > x1) x1 = i; if (j < y0) y0 = j; if (j > y1) y1 = j; }
    }
    if (x1 < 0 || (x1 - x0) < w * 0.2 || (y1 - y0) < h * 0.2) return { ...full, bg };
    const pad = Math.round(Math.max(x1 - x0, y1 - y0) * 0.04);
    x0 = Math.max(0, x0 - pad); y0 = Math.max(0, y0 - pad); x1 = Math.min(w - 1, x1 + pad); y1 = Math.min(h - 1, y1 + pad);
    return { x: x0 / k, y: y0 / k, w: (x1 - x0 + 1) / k, h: (y1 - y0 + 1) / k, bg };
  }
  async function squareJpeg(file) {
    const img = await createImageBitmap(file);
    const b = trimBox(img);
    const OUT = 800;
    const c = document.createElement('canvas');
    c.width = c.height = OUT;
    const x = c.getContext('2d');
    x.imageSmoothingQuality = 'high';
    const r = b.w / b.h;
    if (b.bg) {
      // Latar rata (cth. gambar produk atas putih): isi dengan warna latar itu, gambar penuh di tengah, tiada yang terpotong.
      x.fillStyle = `rgb(${b.bg[0]},${b.bg[1]},${b.bg[2]})`;
      x.fillRect(0, 0, OUT, OUT);
      const s = (OUT * 0.9) / Math.max(b.w, b.h);
      const dw = b.w * s, dh = b.h * s;
      x.drawImage(img, b.x, b.y, b.w, b.h, (OUT - dw) / 2, (OUT - dh) / 2, dw, dh);
    } else if (r >= 0.92 && r <= 1.08) {
      const side = Math.min(b.w, b.h);
      x.drawImage(img, b.x + (b.w - side) / 2, b.y + (b.h - side) / 2, side, side, 0, 0, OUT, OUT);
    } else {
      // Latar kabur: kecilkan ke 24px kemudian besarkan semula (kabur tanpa ctx.filter, jalan di Safari lama).
      const t = document.createElement('canvas');
      t.width = t.height = 24;
      const side = Math.min(b.w, b.h);
      t.getContext('2d').drawImage(img, b.x + (b.w - side) / 2, b.y + (b.h - side) / 2, side, side, 0, 0, 24, 24);
      x.drawImage(t, -40, -40, OUT + 80, OUT + 80);
      x.fillStyle = 'rgba(0,0,0,.28)';
      x.fillRect(0, 0, OUT, OUT);
      const s = OUT / Math.max(b.w, b.h);
      const dw = b.w * s, dh = b.h * s;
      x.shadowColor = 'rgba(0,0,0,.45)'; x.shadowBlur = 24;
      x.drawImage(img, b.x, b.y, b.w, b.h, (OUT - dw) / 2, (OUT - dh) / 2, dw, dh);
    }
    return new Promise((res) => c.toBlob(res, 'image/jpeg', 0.86));
  }

  const A = SP.art;

  // ---------- pembina pilihan penonton (kumpulan + pilihan, disegerakkan ke textarea options) ----------
  const OB_PRESET = {
    Perisa: ['Caramel', 'Butter'],
    Air: ['Coca-Cola', 'Coke Zero', 'Sprite', 'Fanta Grape', 'Fuze Tea Lemon', 'Minute Maid Oren'],
    'Air panas': ['Americano', 'Milk Tea', 'Hot Chocolate', 'Latte'],
    Roti: ['Cranberry', 'Sausage', 'Chicken Slice'],
  };
  const obClean = (s) => String(s || '').replace(/[;:/|\n]/g, ' ').replace(/\s+/g, ' ').trim();
  function obRead() {
    return String($('edForm').elements.options.value || '').split(/[;\n]/).map((g) => g.trim()).filter(Boolean).map((g) => {
      const i = g.indexOf(':');
      return i < 1 ? null : { name: g.slice(0, i).trim(), choices: g.slice(i + 1).split(/[/|]/).map((c) => c.trim()).filter(Boolean) };
    }).filter(Boolean);
  }
  function obWrite(groups) {
    const ta = $('edForm').elements.options;
    ta.value = groups.filter((g) => g.name && g.choices.length).map((g) => `${g.name}: ${g.choices.join(' / ')}`).join('; ');
    ta.dispatchEvent(new Event('input', { bubbles: true }));
  }
  let obGroups = [];
  function paintOpts(read = true) {
    if (read) obGroups = obRead();
    $('optBuilder').innerHTML = obGroups.map((g, gi) => `<div class="ob-g" data-g="${gi}">
        <div class="ob-h"><input class="input ob-name" value="${esc(g.name)}" maxlength="30" aria-label="Nama kumpulan" placeholder="Nama kumpulan, cth. Roti">
          <button type="button" class="ob-up" data-obup="${gi}" title="Naik" ${gi ? '' : 'disabled'}>↑</button>
          <button type="button" class="ob-del" data-obdel="${gi}" title="Buang kumpulan">✕</button></div>
        <div class="ob-chips">${g.choices.map((c, ci) => `<span class="ob-chip">${esc(c)}<button type="button" data-obrm="${gi}:${ci}" aria-label="Buang ${esc(c)}">×</button></span>`).join('')}
          <span class="ob-new"><input class="input" data-obin="${gi}" maxlength="40" placeholder="Tambah pilihan…"><button type="button" class="btn small" data-obadd="${gi}">Tambah</button></span></div>
        ${g.choices.length ? '' : '<small class="ob-warn">Tambah sekurang-kurangnya satu pilihan, jika tidak kumpulan ini tidak disimpan.</small>'}
      </div>`).join('') || '<p class="small muted" style="margin:0">Tiada pilihan. Penonton terus tambah ke troli.</p>';
  }
  const obCommit = () => { obWrite(obGroups); };
  const obAddChoice = (gi) => {
    const inp = document.querySelector(`[data-obin="${gi}"]`);
    const vals = String(inp.value).split(/[,/]/).map(obClean).filter(Boolean);
    if (!vals.length) return;
    const g = obGroups[gi];
    for (const v of vals) if (!g.choices.some((c) => c.toLowerCase() === v.toLowerCase())) g.choices.push(v);
    obCommit(); paintOpts(false);
    const again = document.querySelector(`[data-obin="${gi}"]`); if (again) again.focus();
  };
  $('optBuilder').addEventListener('click', (e) => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.dataset.obadd != null) return obAddChoice(Number(b.dataset.obadd));
    if (b.dataset.obrm) { const [gi, ci] = b.dataset.obrm.split(':').map(Number); obGroups[gi].choices.splice(ci, 1); }
    else if (b.dataset.obdel != null) { if (!confirm(`Buang kumpulan "${obGroups[b.dataset.obdel].name}"?`)) return; obGroups.splice(Number(b.dataset.obdel), 1); }
    else if (b.dataset.obup != null) { const i = Number(b.dataset.obup); [obGroups[i - 1], obGroups[i]] = [obGroups[i], obGroups[i - 1]]; }
    else return;
    obCommit(); paintOpts(false);
  });
  $('optBuilder').addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && e.target.dataset.obin != null) { e.preventDefault(); obAddChoice(Number(e.target.dataset.obin)); }
  });
  $('optBuilder').addEventListener('change', (e) => {
    const n = e.target.closest('.ob-name'); if (!n) return;
    const gi = Number(n.closest('.ob-g').dataset.g);
    obGroups[gi].name = obClean(n.value) || obGroups[gi].name;
    obCommit(); paintOpts(false);
  });
  document.querySelector('.ob-add').addEventListener('click', (e) => {
    const b = e.target.closest('[data-obnew]'); if (!b) return;
    let name = b.dataset.obnew;
    if (!name) { name = obClean(prompt('Nama kumpulan pilihan (cth. Roti, Sos, Saiz):') || ''); if (!name) return; }
    // Nama sama sudah ada (cth. dua air): jadikan "Air 1", "Air 2".
    const same = obGroups.filter((g) => g.name.replace(/\s+\d+$/, '').toLowerCase() === name.toLowerCase());
    if (same.length) {
      if (same.length === 1 && !/\s\d+$/.test(same[0].name)) same[0].name = `${name} 1`;
      name = `${name} ${same.length + 1}`;
    }
    obGroups.push({ name, choices: [...(OB_PRESET[b.dataset.obnew] || [])] });
    obCommit(); paintOpts(false);
    const inp = document.querySelector(`[data-obin="${obGroups.length - 1}"]`); if (inp) inp.focus();
  });
  document.querySelector('.ob-raw textarea').addEventListener('change', () => paintOpts());
  const ed = { code: null, mode: 'art', photoUrl: null, newPhoto: null, art: null };
  const opt = (ids, none) => (none ? '<option value="">Tiada</option>' : '') + ids.map((id) => `<option value="${id}">${esc(A.ITEMS[id].label)}</option>`).join('');
  $('edM1').innerHTML = opt(A.FOODS, false);
  $('edM2').innerHTML = opt(A.FOODS, true);
  $('edD1').innerHTML = opt(A.DRINKS, true);
  $('edD2').innerHTML = opt(A.DRINKS, true);
  $('edBg').innerHTML = `<button type="button" class="auto" data-bg="auto" title="Auto"></button>` +
    Object.entries(A.COLORS).map(([k, [, c]]) => `<button type="button" data-bg="${k}" title="${k}" style="background:${c}"></button>`).join('');

  const form = $('edForm');
  const formItem = () => ({ name: form.elements.name.value, description: form.elements.description.value });

  function setArtFields(a) {
    $('edM1').value = a.m[0] || A.FOODS[0];
    $('edM2').value = a.m[1] || '';
    $('edD1').value = a.d[0] || '';
    $('edD2').value = a.d[1] || '';
    [...$('edBg').children].forEach((b) => b.classList.toggle('on', b.dataset.bg === (a.bg || 'auto')));
  }
  const readArt = () => ({
    m: [$('edM1').value, $('edM2').value].filter(Boolean),
    d: [$('edD1').value, $('edD2').value].filter(Boolean),
    bg: ($('edBg').querySelector('.on') || {}).dataset?.bg || 'auto',
  });

  function preview() {
    const photo = ed.newPhoto ? URL.createObjectURL(ed.newPhoto) : ed.photoUrl;
    $('edPrev').innerHTML = ed.mode === 'photo' && photo
      ? `<img src="${esc(photo)}" alt="">`
      : A.food({ ...formItem(), art: ed.art || '' });
  }
  function setMode(mode) {
    ed.mode = mode;
    document.querySelectorAll('.seg [data-mode]').forEach((b) => b.classList.toggle('on', b.dataset.mode === mode));
    $('edArt').hidden = mode !== 'art';
    $('edPhoto').hidden = mode !== 'photo';
    $('edPick').textContent = ed.photoUrl || ed.newPhoto ? 'Tukar gambar' : 'Pilih / ambil gambar';
    preview();
  }

  function openEditor(m) {
    ed.code = m ? m.code : null;
    ed.photoUrl = m ? m.photo : null;
    ed.newPhoto = null;
    ed.art = m && m.art ? m.art : null;
    $('edTitle').textContent = m ? `Sunting: ${m.name}` : 'Tambah item baru';
    form.reset();
    const f = form.elements;
    f.code.value = m ? m.code : '';
    f.code.readOnly = !!m;
    f.name.value = m ? m.name : '';
    f.category.value = m ? m.category : (data.menu[0] && data.menu[0].category) || 'Combo';
    f.price.value = m ? (m.price_cents / 100).toFixed(2) : '';
    f.size.value = m ? m.size : '';
    f.description.value = m ? m.description : '';
    f.allergens.value = m ? m.allergens : '';
    f.options.value = m ? m.options : '';
    paintOpts();
    f.available.checked = m ? !!m.available : true;
    $('edCats').innerHTML = [...new Set(data.menu.map((x) => x.category))].map((c) => `<option value="${esc(c)}">`).join('');
    setArtFields(A.spec({ ...formItem(), art: ed.art || '' }));
    $('edDel').hidden = !m;
    $('edErr').hidden = true;
    setMode(ed.photoUrl ? 'photo' : 'art');
    $('ed').hidden = false;
    (m ? f.name : f.code).focus();
  }
  const closeEditor = () => { $('ed').hidden = true; };

  // Ubah ilustrasi: simpan pilihan sendiri (bukan auto lagi).
  const artChanged = () => { ed.art = JSON.stringify(readArt()); preview(); };
  ['edM1', 'edM2', 'edD1', 'edD2'].forEach((id) => $(id).addEventListener('change', artChanged));
  $('edBg').addEventListener('click', (e) => {
    const b = e.target.closest('[data-bg]');
    if (!b) return;
    [...$('edBg').children].forEach((x) => x.classList.toggle('on', x === b));
    artChanged();
  });
  $('edAuto').addEventListener('click', () => {
    ed.art = null;
    setArtFields(A.guess(formItem()));
    preview();
  });
  // Nama/penerangan berubah: ilustrasi auto ikut sama.
  form.addEventListener('input', (e) => {
    if (!ed.art && ['name', 'description'].includes(e.target.name)) setArtFields(A.guess(formItem()));
    preview();
  });
  document.querySelectorAll('.seg [data-mode]').forEach((b) => b.addEventListener('click', () => setMode(b.dataset.mode)));
  $('edPick').addEventListener('click', () => { $('edFile').value = ''; $('edFile').click(); });
  $('edFile').addEventListener('change', async () => {
    const f = $('edFile').files[0];
    if (!f) return;
    try { ed.newPhoto = await squareJpeg(f); setMode('photo'); } catch { toast('Gambar tidak dapat dibaca. Cuba JPG atau PNG.'); }
  });
  $('edCancel').addEventListener('click', closeEditor);
  $('ed').addEventListener('click', (e) => { if (e.target === $('ed')) closeEditor(); });

  $('edSave').addEventListener('click', async () => {
    const f = form.elements;
    const body = {
      code: f.code.value, name: f.name.value, category: f.category.value, price: String(f.price.value).replace(',', '.'),
      size: f.size.value, description: f.description.value, allergens: f.allergens.value, options: f.options.value,
      available: f.available.checked, art: ed.art ? JSON.parse(ed.art) : null,
    };
    const err = (m) => { $('edErr').textContent = m; $('edErr').hidden = false; };
    if (ed.mode === 'photo' && !ed.photoUrl && !ed.newPhoto) return err('Pilih gambar dahulu, atau tukar ke Ilustrasi.');
    $('edSave').disabled = true;
    try {
      let code = ed.code;
      if (code) await api(`/api/admin/menu/${encodeURIComponent(code)}`, { method: 'PUT', body });
      else code = (await api('/api/admin/menu', { method: 'POST', body })).code;
      const path = `/api/admin/menu/${encodeURIComponent(code)}/photo`;
      if (ed.mode === 'photo' && ed.newPhoto) await api(path, { method: 'POST', body: await ed.newPhoto.arrayBuffer(), raw: true, type: 'image/jpeg' });
      if (ed.mode === 'art' && ed.photoUrl) await api(path, { method: 'DELETE' });
      closeEditor();
      toast(ed.code ? 'Item dikemas kini.' : 'Item ditambah.');
      loadOverview();
    } catch (e) { err(e.message); } finally { $('edSave').disabled = false; }
  });

  $('edDel').addEventListener('click', async () => {
    if (!confirm('Padam item ini terus dari menu? Pesanan lama tidak terjejas. Untuk sorok sementara, guna suis Tersedia.')) return;
    try {
      await api(`/api/admin/menu/${encodeURIComponent(ed.code)}`, { method: 'DELETE' });
      closeEditor();
      toast('Item dipadam.');
      loadOverview();
    } catch (e) { toast(e.message); }
  });

  $('menuAdd').addEventListener('click', () => openEditor(null));
  $('menuTbl').addEventListener('click', (e) => {
    const b = e.target.closest('[data-edit]');
    if (b) openEditor(data.menu.find((m) => m.code === b.dataset.edit));
  });

  document.body.addEventListener('click', async (e) => {
    const s = e.target.closest('.switch');
    if (!s || s.closest('[data-pane="promo"]') || s.id === 'staffSignup') return; // suis promosi & daftar staff ada pengendali sendiri
    const on = s.getAttribute('aria-checked') !== 'true';
    try {
      if (s.dataset.addon) {
        await api(`/api/admin/menu/${encodeURIComponent(s.dataset.addon)}/addon`, { method: 'POST', body: { addon: on } });
        const m = data.menu.find((x) => x.code === s.dataset.addon);
        if (m) m.addon = on ? 1 : 0;
      }
      if (s.dataset.menu) await api(`/api/admin/menu/${encodeURIComponent(s.dataset.menu)}/available`, { method: 'POST', body: { available: on } });
      if (s.dataset.hall) await api(`/api/admin/halls/${encodeURIComponent(s.dataset.hall)}/status`, { method: 'POST', body: { status: on ? 'Aktif' : 'Tutup' } });
      if (s.dataset.staff) await api(`/api/admin/staff/${s.dataset.staff}/active`, { method: 'POST', body: { active: on } });
      s.setAttribute('aria-checked', on);
      // Baris dimalapkan bila item/dewan/staff dimatikan (suis add-on tidak memalapkan).
      if (!s.dataset.addon) { const tr = s.closest('tr'); if (tr) tr.classList.toggle('off', !on); }
    } catch (err) { toast(err.message); }
  });

  // ---------- staff: tambah / sunting + PIN sendiri ----------
  let stedId = null;
  function openSted(id) {
    const st = id ? data.staff.find((x) => x.id === id) : null;
    stedId = st ? st.id : null;
    const f = $('stedForm');
    f.reset();
    $('stedErr').hidden = true;
    $('stedTitle').textContent = st ? SP.t('Sunting staff') : SP.t('Tambah staff');
    $('stedPinLbl').textContent = st ? SP.t('PIN baru (biarkan kosong jika tidak tukar)') : SP.t('PIN (4 hingga 8 nombor, unik untuk setiap staff)');
    f.elements.pin.required = !st;
    $('stedClearRow').hidden = !(st && st.has_pin);
    $('stedDel').hidden = !st;
    if (st) {
      f.elements.name.value = st.name;
      f.elements.role.value = st.role;
      f.elements.phone.value = st.phone || '';
      f.elements.shift.value = st.shift || '';
    }
    $('sted').hidden = false;
    setTimeout(() => f.elements[st ? 'pin' : 'name'].focus(), 30);
  }
  const closeSted = () => { $('sted').hidden = true; stedId = null; };
  $('staffAdd').addEventListener('click', async () => { if (await window.SP_unlock()) openSted(null); });
  $('stedCancel').addEventListener('click', closeSted);
  $('sted').addEventListener('click', (e) => { if (e.target === $('sted')) closeSted(); });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && $('hlock').hidden && !$('sted').hidden) closeSted(); });
  $('staffTbl').addEventListener('click', (e) => {
    const b = e.target.closest('[data-sted]');
    if (b) window.SP_unlock().then((ok) => ok && openSted(Number(b.dataset.sted)));
  });
  $('stedForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const f = e.target;
    const body = { name: f.elements.name.value, role: f.elements.role.value, pin: f.elements.pin.value.trim(), phone: f.elements.phone.value, shift: f.elements.shift.value, clearPin: f.elements.clearPin.checked };
    $('stedGo').disabled = true;
    try {
      const wasNew = !stedId;
      await window.SP_guard(() => api(stedId ? `/api/admin/staff/${stedId}` : '/api/admin/staff', { method: stedId ? 'PUT' : 'POST', body }));
      closeSted();
      toast(wasNew ? SP.t('Staff ditambah. Beritahu PIN kepada staff itu.') : body.pin ? SP.t('Disimpan. PIN baru berkuat kuasa; sesi lama staff ini tamat.') : SP.t('Disimpan.'));
      await loadOverview();
    } catch (err) {
      $('stedErr').textContent = err.message;
      $('stedErr').hidden = false;
    } finally { $('stedGo').disabled = false; }
  });
  $('stedDel').addEventListener('click', async () => {
    const st = data.staff.find((x) => x.id === stedId);
    if (!st || !confirm(L('Padam {name} daripada senarai staff? Nama ini tidak boleh log masuk lagi. Sejarah pesanan lama masih disimpan.', { name: st.name }))) return;
    $('stedDel').disabled = true;
    try {
      await window.SP_guard(() => api(`/api/admin/staff/${st.id}`, { method: 'DELETE' }));
      closeSted();
      toast(L('{name} dipadam.', { name: st.name }));
      await loadOverview();
    } catch (err) {
      $('stedErr').textContent = err.message;
      $('stedErr').hidden = false;
    } finally { $('stedDel').disabled = false; }
  });
  $('staffSignup').addEventListener('click', async (e) => {
    e.preventDefault();
    const b = $('staffSignup');
    const on = b.getAttribute('aria-checked') !== 'true';
    try {
      await api('/api/admin/settings', { method: 'PUT', body: { staff_signup: on ? 1 : 0 } });
      b.setAttribute('aria-checked', String(on));
      data.settings.staff_signup = on ? 1 : 0;
    } catch (err) { toast(err.message); }
  });

  // ---------- import ----------
  async function upload(file) {
    if (!file) return;
    $('dropFile').hidden = false;
    $('dropFile').textContent = `📄 ${file.name}`;
    $('importOut').innerHTML = '<p class="muted imp-busy">Mengimport…</p>';
    try {
      const buf = await file.arrayBuffer();
      const send = () => api('/api/admin/import', { method: 'POST', body: buf, raw: true }).catch((e) => e.data || { ok: false, errors: [e.message], counts: {} });
      let r = await send();
      // Susun atur kerusi berubah: perlu PIN + OTP (sama seperti editor pelan), kemudian import semula.
      if (r.locked && (await window.SP_unlock())) r = await send();
      const c = r.counts || {};
      const sum = `Dewan ${c.halls || 0}, baris kerusi ${c.seat_rows || 0}, tayangan ${c.showings || 0}, menu ${c.menu || 0}, staff ${c.staff || 0}, tetapan ${c.settings || 0}`;
      $('importOut').innerHTML = (r.ok ? `<p class="ok">Import selesai: ${esc(sum)}.</p>` : '') +
        (r.errors && r.errors.length ? `<div class="error"><b>${r.errors.length} baris tidak diimport:</b><ul>${r.errors.slice(0, 50).map((x) => `<li>${esc(x)}</li>`).join('')}</ul></div>` : '');
    } catch (e) {
      $('importOut').innerHTML = `<p class="error">${esc(e.message)}</p>`;
    }
    $('file').value = '';
  }
  $('file').addEventListener('change', () => upload($('file').files[0]));
  const drop = $('drop');
  drop.addEventListener('dragover', (e) => { e.preventDefault(); drop.classList.add('over'); });
  drop.addEventListener('dragleave', () => drop.classList.remove('over'));
  drop.addEventListener('drop', (e) => { e.preventDefault(); drop.classList.remove('over'); upload(e.dataTransfer.files[0]); });

  // ---------- tetapan ----------
  $('setForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const body = Object.fromEntries(new FormData(e.target));
    const mins = (t) => { const m = /^(\d{1,2}):(\d{2})/.exec(t || ''); return m ? Number(m[1]) * 60 + Number(m[2]) : undefined; };
    body.open_minutes = mins(body.open_time);
    body.close_minutes = mins(body.close_time);
    delete body.open_time;
    delete body.close_time;
    try { await api('/api/admin/settings', { method: 'PUT', body }); toast('Tetapan disimpan.'); } catch (err) { toast(err.message); }
  });

  // ---------- sejarah pesanan ----------
  const STAT = { new: ['Baru', ''], preparing: ['Sedang sedia', ''], ready: ['Siap', ''], on_the_way: ['Dalam perjalanan', ''], delivered: ['Sampai', 'qr'], cancelled: ['Dibatalkan', 'late'] };
  const when = (ms, withDate) => {
    if (!ms) return '';
    const d = new Date(ms);
    const tm = d.toLocaleTimeString(LOC, { hour: 'numeric', minute: '2-digit', second: withDate ? undefined : '2-digit' });
    return withDate ? `${d.toLocaleDateString(LOC, { day: 'numeric', month: 'short', year: 'numeric' })}, ${tm}` : tm;
  };
  const gap = (a, b) => (a && b ? ` (${Math.max(0, Math.round((b - a) / 60000))} min)` : '');
  {
    const f = $('hisForm');
    f.elements.from.value = today();
    f.elements.to.value = today();
  }
  let hisRows = [];
  const hisQuery = () => new URLSearchParams([...new FormData($('hisForm'))].filter(([, v]) => v !== '')).toString();
  async function loadHistory() {
    const hall = $('hisHall');
    if (!data) data = await api('/api/admin/overview').catch(() => null);
    if (data && hall.options.length <= 1) hall.insertAdjacentHTML('beforeend', data.halls.map((h) => `<option value="${esc(h.code)}">${esc(h.name)}</option>`).join(''));
    $('hisCsv').href = `/api/admin/orders.csv?${hisQuery()}`;
    $('hisTbl').innerHTML = '<tr><td colspan="8" class="muted">Memuatkan…</td></tr>';
    try {
      const r = await api(`/api/admin/orders?${hisQuery()}`);
      hisRows = r.orders;
      const done = hisRows.filter((o) => o.status === 'delivered');
      $('hisSum').textContent = `${hisRows.length}${r.more ? '+' : ''} pesanan, ${done.length} sampai (${rm(done.reduce((a, o) => a + o.total_cents, 0))}), ${hisRows.filter((o) => o.status === 'cancelled').length} batal` +
        (r.more ? '. Hanya 300 terbaru dipapar; kecilkan tarikh atau muat turun CSV untuk semua.' : '');
      $('hisTbl').innerHTML = hisRows.map((o) => {
        const [label, cls] = STAT[o.status] || [o.status, ''];
        return `<tr class="his-row" data-his="${o.id}" tabindex="0">
          <td class="nowrap">${esc(when(o.created_at, true))}</td><td><b>${esc(o.number)}</b></td>
          <td class="nowrap">${esc(o.hall_name)}, <b>${esc(o.seat)}</b>${o.moves && o.moves.length ? ` <span class="tag" title="Kerusi ditukar">🔄${o.moves.length}</span>` : ''}${o.customer_name ? `<div class="small muted">${esc(o.customer_name)}</div>` : ''}</td>
          <td>${o.items.map((i) => `${i.qty}× ${esc(i.name)}`).join(', ')}</td>
          <td class="num amt">${rm(o.total_cents)}</td><td><span class="pay-pill ${o.payment_method}">${o.payment_method === 'qr' ? 'DuitNow QR' : 'Tunai'}</span></td>
          <td><span class="tag st-badge st-${esc(o.status)} ${cls}">${label}</span></td><td>${esc(o.collector_name || o.runner_name || o.canceller_name || '')}</td></tr>`;
      }).join('') || '<tr><td colspan="8" class="muted">Tiada pesanan untuk carian ini.</td></tr>';
    } catch (e) { $('hisTbl').innerHTML = `<tr><td colspan="8" class="error">${esc(e.message)}</td></tr>`; }
  }
  function hisDetail(o) {
    const T = o.times;
    const step = (label, ms, prev, extra = '') => (ms ? `<li><b>${label}</b> ${esc(when(ms))}${gap(prev, ms)}${extra}</li>` : '');
    return `<tr class="his-detail"><td colspan="8"><div class="his-box">
      <div><h3>${esc(o.number)} · ${esc(o.hall_name)}, ${L('kerusi')} ${esc(o.seat)}</h3>
        ${o.customer_name ? `<p class="small" style="margin:-4px 0 8px">${L('Nama penonton:')} <b>${esc(o.customer_name)}</b></p>` : ''}
        <ul class="his-items">${o.items.map((i) => `<li>${i.qty}× ${esc(i.name)}${i.size ? ` ${esc(i.size)}` : ''}${i.options ? `<div class="small muted">${esc(i.options)}</div>` : ''}<span class="num">${rm(i.line_cents)}</span></li>`).join('')}</ul>
        <p class="small"><b>${L('Jumlah')} ${rm(o.total_cents)}</b>, ${o.payment_method === 'qr' ? 'DuitNow QR' : L('Tunai')}${o.paid ? `, ${L(o.paid_method === 'qr' ? 'dibayar (QR)' : 'dibayar (tunai)')}` : `, ${L('belum dibayar')}`}</p>
        ${o.note ? `<p class="small">${L('Nota penonton:')} ${esc(o.note)}</p>` : ''}
        ${o.film ? `<p class="small muted">${L('Filem:')} ${esc(o.film)}</p>` : ''}</div>
      <div><h3>Garis masa</h3><ol class="his-tl">
        ${step('Dipesan', T.created)}
        ${step('Mula sedia', T.preparing, T.created)}
        ${step('Siap', T.ready, T.preparing)}
        ${step('Dibawa', T.on_the_way, T.ready, o.runner_name ? ` ${L('oleh {n}', { n: esc(o.runner_name) })}` : '')}
        ${step('Sampai', T.delivered, T.on_the_way, o.collector_name ? `, ${L('bayaran dikutip oleh {n}', { n: esc(o.collector_name) })}` : '')}
        ${step('Dibatalkan', T.cancelled, null, o.cancelled_by_customer ? ` ${L('oleh penonton sendiri')}` : o.canceller_name ? ` ${L('oleh {n}', { n: esc(o.canceller_name) })}` : '')}
        ${o.status === 'cancelled' && !T.cancelled ? '<li><b>Dibatalkan</b></li>' : ''}
      </ol>
      ${o.moves && o.moves.length ? `<p class="small"><b>${L('Tukar dewan/kerusi oleh penonton ({n}×):', { n: o.moves.length })}</b></p><ol class="his-tl">${o.moves.map((m) => `<li>${esc(when(m.at))}: ${esc(m.from)} → <b>${esc(m.to || '?')}</b></li>`).join('')}</ol>` : ''}
      ${o.extra_minutes ? `<p class="small">${L('Masa tambahan diberi:')} <b>+${o.extra_minutes} min</b>${o.delay_note ? ` (${esc(o.delay_note)})` : ''}${o.delayed_at ? `, ${L('terakhir {t}', { t: esc(when(o.delayed_at)) })}` : ''}</p>` : ''}
      ${o.cancel_reason ? `<p class="small">${L('Sebab batal:')} <b>${esc(o.cancel_reason)}</b></p>` : ''}
      ${T.delivered ? `<p class="small muted">${L('Jumlah masa dari pesan hingga sampai: {n} min', { n: Math.round((T.delivered - T.created) / 60000) })}</p>` : ''}
      ${o.device ? `<p class="small muted">${L('Telefon penonton: {d} (pesanan dari telefon sama berkongsi kod ini)', { d: esc(o.device) })}</p>` : ''}</div>
    </div></td></tr>`;
  }
  $('hisForm').addEventListener('submit', (e) => { e.preventDefault(); loadHistory(); });
  $('hisForm').addEventListener('change', () => { $('hisCsv').href = `/api/admin/orders.csv?${hisQuery()}`; });
  const toggleHis = (tr) => {
    const open = tr.nextElementSibling && tr.nextElementSibling.classList.contains('his-detail');
    document.querySelectorAll('.his-detail').forEach((d) => d.remove());
    document.querySelectorAll('.his-row.on').forEach((r) => r.classList.remove('on'));
    if (open) return;
    const o = hisRows.find((x) => String(x.id) === tr.dataset.his);
    if (!o) return;
    tr.classList.add('on');
    tr.insertAdjacentHTML('afterend', hisDetail(o));
  };
  $('hisTbl').addEventListener('click', (e) => { const tr = e.target.closest('.his-row'); if (tr) toggleHis(tr); });
  $('hisTbl').addEventListener('keydown', (e) => { const tr = e.target.closest('.his-row'); if (tr && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); toggleHis(tr); } });

  // ---------- QR ----------
  fetch('/api/admin/qr.svg', { method: 'HEAD' }).then((r) => {
    const u = r.headers.get('X-Order-Url');
    if (u) $('qrUrl').textContent = `QR membuka: ${u}`;
  }).catch(() => {});
  $('rotateKey').addEventListener('click', async () => {
    if (!confirm('Tukar kod QR? Semua poster dan kad QR yang sudah dicetak akan berhenti berfungsi dan perlu dicetak semula.')) return;
    try {
      await api('/api/admin/scan-key/rotate', { method: 'POST', body: {} });
      document.querySelectorAll('img[src^="/api/admin/qr.svg"]').forEach((im) => { im.src = `/api/admin/qr.svg?ts=${Date.now()}`; });
      toast('Kod QR ditukar. Cetak semula poster.');
    } catch (e) { toast(e.message); }
  });
  $('dnFile').addEventListener('change', async () => {
    const f = $('dnFile').files[0];
    if (!f) return;
    try {
      await api('/api/admin/duitnow', { method: 'POST', body: await f.arrayBuffer(), raw: true, type: f.type });
      toast('QR DuitNow dimuat naik.');
      loadOverview();
    } catch (e) { toast(e.message); }
  });

  const start = location.hash.slice(1);
  show(document.querySelector(`[data-tab="${start}"]`) ? start : 'report');
})();

// ---------- padam data test ----------
(() => {
  const f = document.getElementById('clearForm');
  if (!f) return;
  const btn = document.getElementById('clearBtn');
  let totpOn = true;
  const ready = () => { btn.disabled = !(totpOn && f.pin.value && f.code.value.trim() && f.confirm.value.trim().toUpperCase() === 'PADAM'); };
  // Padam data perlukan authenticator: tunjuk amaran jika belum disediakan.
  SP.api('/api/admin/security').then((st) => {
    totpOn = !!st.totp;
    document.getElementById('clearNoTotp').hidden = totpOn;
    ready();
  }).catch(() => {});
  f.addEventListener('input', ready);
  f.addEventListener('submit', async (e) => {
    e.preventDefault();
    const err = document.getElementById('clearErr');
    const ok = document.getElementById('clearOk');
    err.hidden = true; ok.hidden = true;
    if (!confirm('Padam SEMUA pesanan dan laporan? Tindakan ini tidak boleh dibatalkan (backup akan disimpan).')) return;
    btn.disabled = true;
    try {
      const r = await SP.api('/api/admin/clear-test-data', { method: 'POST', body: { pin: f.pin.value, confirm: f.confirm.value, code: f.code.value } });
      ok.textContent = `Siap. ${r.orders} pesanan dipadam${r.seats ? `, ${r.seats} sekatan kerusi` : ''}${r.devices ? `, ${r.devices} sekatan telefon` : ''}. Backup: ${r.backup}`;
      ok.hidden = false;
      f.reset();
      SP.toast('Data test dipadam. Pesanan seterusnya: A001');
    } catch (ex) {
      err.textContent = ex.message; err.hidden = false;
    }
    ready();
  });
})();

// ---------- keselamatan admin ----------
(() => {
  const $ = (id) => document.getElementById(id);
  if (!$('secStat')) return;
  let st = null;
  const err = (id, m) => { const e = $(id); e.textContent = m || ''; e.hidden = !m; };
  const pill = (ok, a, b) => `<span class="sec-pill ${ok ? 'ok' : 'no'}">${ok ? '✔' : '!'} ${ok ? a : b}</span>`;

  async function load() {
    try { st = await SP.api('/api/admin/security'); } catch { return; }
    $('secStat').innerHTML = `
      <div class="sec-tile"><small>Kata laluan</small>${pill(st.password, 'Ditetapkan', 'Masih guna PIN config.env')}</div>
      <div class="sec-tile"><small>Authenticator (OTP)</small>${pill(st.totp, 'Aktif', 'Belum disediakan')}</div>
      <div class="sec-tile"><small>Kod pemulihan</small>${pill(st.recovery_left > 2, `${st.recovery_left} tinggal`, st.totp ? `${st.recovery_left} tinggal` : 'Tiada')}</div>`;
    $('secTotpTag').textContent = st.totp ? 'Aktif' : 'Belum';
    $('secTotpTag').classList.toggle('gold', !st.totp);
    $('secStartOtp').hidden = !st.totp;
    $('secStartF').code.required = st.totp;
    $('secStartBtn').textContent = st.totp ? 'Tukar ke telefon baru' : 'Sediakan authenticator';
    $('secPassLock').hidden = st.totp;
    $('secPassF').querySelectorAll('input,button').forEach((x) => { x.disabled = !st.totp; });
    $('secRecF').hidden = !st.totp;
    $('secRecTag').textContent = `${st.recovery_left} tinggal`;
  }
  window.SP_loadSecurity = load;
  if (location.hash === '#security') load();

  function showCodes(codes) {
    $('secList').innerHTML = codes.map((c) => `<li><code>${c}</code></li>`).join('');
    $('secCodes').hidden = false;
    $('secCodes').scrollIntoView({ behavior: 'smooth', block: 'center' });
  }
  $('secCopy').addEventListener('click', async () => {
    const txt = [...$('secList').querySelectorAll('code')].map((c) => c.textContent).join('\n');
    try { await navigator.clipboard.writeText(txt); SP.toast('Kod pemulihan disalin'); } catch { SP.toast('Tidak dapat salin. Tulis secara manual.'); }
  });
  $('secPrint').addEventListener('click', () => {
    const w = window.open('', '_blank');
    if (!w) return;
    const codes = [...$('secList').querySelectorAll('code')].map((c) => `<li>${c.textContent}</li>`).join('');
    w.document.write(`<title>${SP.t('Kod pemulihan admin')}</title><body style="font:16px monospace;padding:24px"><h2>${SP.t('JustScan: kod pemulihan admin')}</h2><p>${SP.t('Setiap kod boleh diguna sekali.')}</p><ol>${codes}</ol></body>`);
    w.document.close(); w.print();
  });
  $('secDone').addEventListener('click', () => {
    if (!confirm('Pasti kod pemulihan sudah disimpan? Ia tidak akan dipapar lagi.')) return;
    $('secCodes').hidden = true; $('secList').innerHTML = '';
  });

  $('secStartF').addEventListener('submit', async (e) => {
    e.preventDefault();
    const f = e.target; err('secStartErr');
    try {
      const r = await SP.api('/api/admin/security/totp/start', { method: 'POST', body: { current: f.current.value, code: f.code.value } });
      $('secQr').innerHTML = r.svg;
      $('secKey').textContent = r.secret;
      $('secSetup').hidden = false;
      f.hidden = true; f.reset();
      $('secConfF').code.focus();
    } catch (ex) { err('secStartErr', ex.message); }
  });
  $('secConfF').addEventListener('submit', async (e) => {
    e.preventDefault();
    const f = e.target; err('secConfErr');
    try {
      const r = await SP.api('/api/admin/security/totp/confirm', { method: 'POST', body: { code: f.code.value } });
      f.reset();
      $('secSetup').hidden = true; $('secQr').innerHTML = ''; $('secKey').textContent = '';
      $('secStartF').hidden = false;
      SP.toast('Authenticator aktif ✔');
      showCodes(r.recovery);
      load();
    } catch (ex) { err('secConfErr', ex.message); f.code.select(); }
  });
  $('secPassF').addEventListener('submit', async (e) => {
    e.preventDefault();
    const f = e.target; err('secPassErr');
    if (f.password.value !== f.password2.value) return err('secPassErr', 'Kata laluan baru tidak sama.');
    try {
      await SP.api('/api/admin/security/password', { method: 'POST', body: { current: f.current.value, password: f.password.value, code: f.code.value } });
      f.reset();
      SP.toast('Kata laluan admin ditukar ✔');
      load();
    } catch (ex) { err('secPassErr', ex.message); }
  });
  $('secRecF').addEventListener('submit', async (e) => {
    e.preventDefault();
    const f = e.target; err('secRecErr');
    if (!confirm('Jana set kod pemulihan baru? Kod lama tidak sah lagi.')) return;
    try {
      const r = await SP.api('/api/admin/security/recovery', { method: 'POST', body: { code: f.code.value } });
      f.reset(); showCodes(r.recovery); load();
    } catch (ex) { err('secRecErr', ex.message); }
  });
  document.querySelectorAll('.sec-otp').forEach((i) => i.addEventListener('input', () => { if (/^\d+$/.test(i.value.replace(/\s/g, ''))) i.value = i.value.replace(/\D/g, '').slice(0, 6); }));
})();
