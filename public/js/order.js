(function () {
  const { esc, rm, clock, api, PAY_LABEL, t } = window.SP;
  const $ = (id) => document.getElementById(id);
  $('logo').innerHTML = SP.LOGO;

  const q = new URLSearchParams(location.search);
  const id = q.get('id');
  const tok = q.get('t');
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;

  const STEPS = [
    { key: 'created', label: t('Pesanan diterima') },
    { key: 'preparing', label: t('Dapur sedang sedia') },
    { key: 'on_the_way', label: t('Runner dalam perjalanan') },
    { key: 'delivered', label: t('Sampai di kerusi') },
  ];
  const STEP_OF = { new: 0, preparing: 1, ready: 1, on_the_way: 2, delivered: 3, cancelled: -1 };
  const TEXT = {
    new: t('Dapur dah terima pesanan anda.'),
    preparing: t('Makanan anda sedang disediakan.'),
    ready: t('Pesanan siap. Runner akan ambil sebentar lagi.'),
    on_the_way: t('Runner sedang menuju ke kerusi anda.'),
    delivered: t('Terima kasih. Selamat menonton!'),
    cancelled: '',
  };

  let order = null;
  let layoutKey = '';
  let route = null;
  let pos = 0;
  let anim = 0;

  // ---------- pelan dewan ----------
  function drawMap(o) {
    const key = JSON.stringify([o.rows, o.seat, o.entry]);
    if (key === layoutKey) return;
    layoutKey = key;
    const rows = o.rows.length ? o.rows : [{ row: 'A', from: 1, to: 10, missing: '' }];
    const maxSeat = Math.max(...rows.map((r) => r.to));
    const W = 340;
    const side = 30; // lorong tepi
    const top = 34;
    const cw = (W - side * 2) / maxSeat;
    const rh = Math.min(22, Math.max(12, 220 / rows.length));
    const sh = rh * 0.6;
    const H = top + rows.length * rh + 46;
    const left = (o.entry || o.door) !== 'Kanan';
    const aisleX = left ? side / 2 : W - side / 2;
    let seats = '';
    let target = null;
    rows.forEach((r, i) => {
      const miss = new Set(String(r.missing || '').split(',').map((x) => Number(x.trim())));
      for (let n = r.from; n <= r.to; n++) {
        if (miss.has(n)) continue;
        const x = side + (n - 1) * cw + cw * 0.12;
        const y = top + i * rh + (rh - sh) / 2;
        const me = `${r.row}${n}` === o.seat;
        if (me) target = { x: x + (cw * 0.76) / 2, y, lane: top + i * rh };
        seats += `<rect x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="${(cw * 0.76).toFixed(1)}" height="${sh.toFixed(1)}" rx="2" fill="${me ? '#ffcc33' : '#3a2a2f'}"/>`;
      }
    });
    if (!target) target = { x: W / 2, y: top, lane: top };
    const kx = aisleX;
    const ky = H - 18;
    const d = `M${kx} ${ky} V${target.lane.toFixed(1)} H${target.x.toFixed(1)} V${target.y.toFixed(1)}`;
    // Kotak label dapur: ruang untuk titik runner di hujung, lebar ikut panjang perkataan.
    const kText = t('DAPUR');
    const kW = 30 + kText.length * 8;
    const kBox = `<rect x="${left ? 4 : W - 4 - kW}" y="${H - 30}" width="${kW}" height="24" rx="6" fill="#f4f1f2"/>`;
    const kLabelX = left ? 4 + 22 + (kW - 22) / 2 : W - 4 - 22 - (kW - 22) / 2;
    $('map').setAttribute('viewBox', `0 0 ${W} ${H}`);
    $('map').innerHTML = `
      <defs><linearGradient id="glow" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff" stop-opacity=".28"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></linearGradient></defs>
      <polygon points="${W * 0.2},12 ${W * 0.8},12 ${W * 0.92},${top - 4} ${W * 0.08},${top - 4}" fill="url(#glow)"/>
      <rect x="${W * 0.2}" y="8" width="${W * 0.6}" height="5" rx="2" fill="#f4f1f2"/>
      ${seats}
      ${kBox}<text x="${kLabelX}" y="${H - 13}" text-anchor="middle" font-size="11" font-weight="700" fill="#7d0d22">${kText}</text>
      <path id="route" d="${d}" fill="none" stroke="#ffcc33" stroke-width="2.5" stroke-dasharray="5 5" stroke-linejoin="round"/>
      <circle id="dot" r="7" fill="#2fbf71" stroke="#fff" stroke-width="2.5" cx="${kx}" cy="${ky}"/>`;
    route = $('route');
    pos = 0;
  }

  function placeDot(f) {
    if (!route) return;
    const p = route.getPointAtLength(route.getTotalLength() * f);
    const dot = $('dot');
    dot.setAttribute('cx', p.x);
    dot.setAttribute('cy', p.y);
  }

  function moveDot(f) {
    cancelAnimationFrame(anim);
    if (still) { pos = f; placeDot(f); return; }
    const from = pos;
    const t0 = performance.now();
    const step = (now) => {
      const k = Math.min(1, (now - t0) / 1400);
      const e = k < 0.5 ? 2 * k * k : 1 - (-2 * k + 2) ** 2 / 2;
      pos = from + (f - from) * e;
      placeDot(pos);
      if (k < 1) anim = requestAnimationFrame(step);
    };
    anim = requestAnimationFrame(step);
  }

  // ---------- paparan ----------
  function render(o) {
    order = o;
    $('loading').hidden = true;
    $('view').hidden = false;
    document.title = `${o.number}: ${t(o.status_label)}`;
    $('meta').textContent = t('Pesanan {num}, {hall}, kerusi {seat}', { num: o.number, hall: o.hall_name, seat: o.seat });

    const step = STEP_OF[o.status];
    const done = o.status === 'delivered';
    if (o.status === 'cancelled') {
      $('etaLabel').textContent = t('Status');
      $('eta').textContent = t('Dibatalkan');
      $('etaClock').textContent = '';
    } else if (done) {
      $('etaLabel').textContent = t('Sampai pada');
      $('eta').textContent = clock(o.times.delivered);
      $('etaClock').textContent = '';
    } else {
      $('etaLabel').textContent = t('Anggaran sampai');
      $('eta').textContent = `${o.eta_minutes} min`;
      $('etaClock').textContent = clock(Date.now() + o.eta_minutes * 60000);
    }

    [...$('prog').children].forEach((s, i) => {
      s.className = step < 0 ? '' : i < step || done ? 'done' : i === step ? 'now' : '';
    });

    $('statusTitle').textContent = t(o.status_label);
    $('statusText').textContent = TEXT[o.status] || '';

    drawMap(o);
    const f = { new: 0, preparing: 0, ready: 0.05, on_the_way: 0.8, delivered: 1, cancelled: 0 }[o.status];
    moveDot(f);

    // Bayaran
    const pay = $('payBox');
    if (['on_the_way', 'ready'].includes(o.status)) {
      pay.hidden = false;
      pay.innerHTML = o.payment_method === 'qr'
        ? `<b>${t('Sediakan telefon untuk imbas DuitNow QR')}</b><div class="muted">${t('Runner akan tunjuk QR untuk {amt}.', { amt: rm(o.total_cents) })}</div>`
        : `<b>${t('Sediakan {amt} tunai', { amt: rm(o.total_cents) })}</b><div class="muted">${t('Bayar kepada runner bila sampai.')}</div>`;
    } else if (done && o.paid) {
      pay.hidden = false;
      pay.innerHTML = `<b>${t('Bayaran diterima')}</b><div class="muted">${t('{amt}, terima kasih.', { amt: rm(o.total_cents) })}</div>`;
    } else pay.hidden = true;

    $('cancelBox').hidden = o.status !== 'cancelled';
    if (o.status === 'cancelled') $('cancelBox').textContent = t('Pesanan dibatalkan: {why}.', { why: o.cancel_reason ? t(o.cancel_reason) : t('sila hubungi kaunter') });

    $('runnerBox').hidden = !o.runner_name;
    if (o.runner_name) {
      $('runnerName').textContent = o.runner_name;
      $('runnerInitial').textContent = o.runner_name.trim().charAt(0).toUpperCase();
    }
    $('payTag').textContent = PAY_LABEL[o.payment_method];
    $('payTag').className = `tag ${o.payment_method}`;

    $('tl').innerHTML = STEPS.map((s, i) => {
      const ts = o.times[s.key];
      const cls = step < 0 ? (ts ? 'done' : '') : i < step || done ? 'done' : i === step ? 'now' : '';
      return `<li class="${cls}"><span>${esc(s.label)}</span><span>${ts ? esc(clock(ts)) : ''}</span></li>`;
    }).join('');

    $('summary').innerHTML =
      o.items.map((l) => `<div class="line"><span>${l.qty}× ${esc(l.name)}${l.size ? ` ${esc(l.size)}` : ''}${l.options ? `<small class="opts">${esc(l.options)}</small>` : ''}</span><span class="nowrap">${rm(l.line_cents)}</span></div>`).join('') +
      (o.note ? `<div class="line muted small"><span>${t('Nota')}: ${esc(o.note)}</span></div>` : '') +
      `<div class="line tot"><span>${t('Jumlah')} (${esc(PAY_LABEL[o.payment_method])})</span><span class="nowrap">${rm(o.total_cents)}</span></div>`;
  }

  function fail(msg) {
    $('loading').hidden = true;
    $('err').textContent = msg;
    $('err').hidden = false;
  }

  if (!id || !tok) return fail(t('Pautan pesanan tidak lengkap.'));

  const load = () => api(`/api/public/orders/${encodeURIComponent(id)}?t=${encodeURIComponent(tok)}`).then(render);
  load().catch((e) => fail(e.message));

  // Kemas kini langsung; muat semula setiap 30 saat sebagai sandaran.
  if (window.io) {
    const socket = window.io();
    const watch = () => socket.emit('watch', { id: Number(id), t: tok });
    socket.on('connect', watch);
    socket.on('order', render);
  }
  setInterval(() => {
    if (!order || !['delivered', 'cancelled'].includes(order.status)) load().catch(() => {});
  }, 30000);
})();
