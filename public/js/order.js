(function () {
  const { esc, rm, clock, api, PAY_LABEL, t } = window.SP;
  const $ = (id) => document.getElementById(id);
  $('logo').innerHTML = SP.LOGO;

  const q = new URLSearchParams(location.search);
  const id = q.get('id');
  const tok = q.get('t');
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;

  // Popcorn terapung di latar belakang (kedudukan, saiz dan kelajuan rawak).
  (function popcornSky() {
    const kernel = (c) => `<svg viewBox="0 0 40 40"><g fill="${c}"><circle cx="14" cy="16" r="9"/><circle cx="25" cy="13" r="9"/><circle cx="27" cy="25" r="9"/><circle cx="15" cy="27" r="8"/><circle cx="20" cy="20" r="8"/></g><g fill="#fff" opacity=".55"><circle cx="12" cy="13" r="3"/><circle cx="23" cy="10" r="2.5"/></g><circle cx="21" cy="22" r="3" fill="#e9a91a" opacity=".55"/></svg>`;
    const html = [];
    const n = still ? 8 : 14;
    for (let i = 0; i < n; i++) {
      const size = 14 + Math.random() * 22;
      const style = `left:${(Math.random() * 100).toFixed(1)}%;width:${size.toFixed(0)}px;height:${size.toFixed(0)}px;` +
        `animation-duration:${(16 + Math.random() * 18).toFixed(1)}s,${(3 + Math.random() * 3).toFixed(1)}s;animation-delay:-${(Math.random() * 30).toFixed(1)}s,-${(Math.random() * 3).toFixed(1)}s;` +
        (still ? `top:${(Math.random() * 100).toFixed(1)}%;` : '');
      html.push(`<i style="${style}">${kernel(i % 4 ? '#fff3d6' : '#ffd36b')}</i>`);
    }
    for (let i = 0; i < 18; i++) {
      html.push(`<b style="left:${(Math.random() * 100).toFixed(1)}%;top:${(Math.random() * 100).toFixed(1)}%;animation-delay:-${(Math.random() * 4).toFixed(1)}s"></b>`);
    }
    $('pops').innerHTML = html.join('');
  })();

  const STEPS = [
    { key: 'created', label: t('Pesanan diterima') },
    { key: 'preparing', label: t('Candy bar sedang sedia') },
    { key: 'on_the_way', label: t('Runner dalam perjalanan') },
    { key: 'delivered', label: t('Sampai di kerusi') },
  ];
  const STEP_OF = { new: 0, preparing: 1, ready: 1, on_the_way: 2, delivered: 3, cancelled: -1 };
  const TEXT = {
    new: t('Candy bar dah terima pesanan anda.'),
    preparing: t('Makanan anda sedang disediakan.'),
    ready: t('Pesanan siap. Runner akan ambil sebentar lagi.'),
    on_the_way: t('Runner sedang menuju ke kerusi anda.'),
    delivered: t('Terima kasih. Selamat menonton!'),
    cancelled: '',
  };

  // Ilustrasi beranimasi ikut status.
  const HERO = {
    new: () => `<svg viewBox="0 0 60 72"><g class="ring"><path d="M30 10c-10 0-16 8-16 18v12l-5 8h42l-5-8V28c0-10-6-18-16-18z" fill="#ffcc33"/><rect x="27" y="5" width="6" height="7" rx="3" fill="#ffcc33"/><circle cx="30" cy="54" r="5" fill="#e9a91a"/><path d="M20 26c1-5 4-8 8-9" stroke="#fff" stroke-width="3" opacity=".5" fill="none" stroke-linecap="round"/></g></svg>`,
    preparing: () => SP.art.part('bucket', ['butter', true]),
    ready: () => `<svg viewBox="0 0 60 72"><g class="burst">${SP.art.PARTS.bucket('caramel')}</g><g fill="#ffcc33" class="burst" style="animation-delay:.2s"><path d="M6 14l2 5 5 2-5 2-2 5-2-5-5-2 5-2z"/><path d="M54 8l1.5 3.5 3.5 1.5-3.5 1.5L54 18l-1.5-3.5L49 13l3.5-1.5z"/></g></svg>`,
    on_the_way: () => `<svg viewBox="0 0 60 72"><g class="speed" stroke="#ffcc33" stroke-width="2.5" stroke-linecap="round" stroke-dasharray="8 4"><line x1="0" y1="30" x2="12" y2="30"/><line x1="2" y1="40" x2="14" y2="40"/><line x1="0" y1="50" x2="10" y2="50"/></g>
      <g class="walk"><circle cx="34" cy="14" r="7" fill="#f4c8a0"/><path d="M27 12c1-6 13-7 14 0z" fill="#3a2a2f"/><path d="M26 24h16l2 22H24z" fill="#2fbf71"/><path d="M28 46l-4 20M40 46l4 20" stroke="#3a2a2f" stroke-width="5" stroke-linecap="round"/>
      <path d="M42 28l10 2" stroke="#f4c8a0" stroke-width="4" stroke-linecap="round"/><rect x="44" y="24" width="16" height="4" rx="2" fill="#f4f1f2"/><g transform="translate(46 4) scale(.3)">${SP.art.PARTS.bucket('classic')}</g></g></svg>`,
    delivered: () => `<svg viewBox="0 0 60 72"><circle class="burst" cx="30" cy="36" r="26" fill="#2fbf71"/><path class="tick" d="M17 37l9 9 18-19" stroke="#fff" stroke-width="6" fill="none" stroke-linecap="round" stroke-linejoin="round"/></svg>`,
    cancelled: () => `<svg viewBox="0 0 60 72"><circle cx="30" cy="36" r="26" fill="#4a444c"/><path d="M20 26l20 20M40 26L20 46" stroke="#fff" stroke-width="6" stroke-linecap="round"/></svg>`,
  };
  let heroStatus = '';

  // Konfeti bila pesanan sampai (sekali sahaja untuk setiap pesanan).
  function confetti() {
    if (still) return;
    const key = `sp_party_${id}`;
    try { if (sessionStorage.getItem(key)) return; sessionStorage.setItem(key, '1'); } catch { /* abaikan */ }
    const c = document.createElement('canvas');
    c.id = 'confetti';
    document.body.appendChild(c);
    const dpr = window.devicePixelRatio || 1;
    c.width = innerWidth * dpr;
    c.height = innerHeight * dpr;
    const g = c.getContext('2d');
    g.scale(dpr, dpr);
    const colors = ['#ffcc33', '#e2405c', '#2fbf71', '#ffffff', '#4aa3e8', '#ff8a3d'];
    const bits = Array.from({ length: 140 }, () => ({
      x: innerWidth / 2 + (Math.random() - 0.5) * 80, y: innerHeight * 0.35,
      vx: (Math.random() - 0.5) * 14, vy: -Math.random() * 15 - 4,
      r: Math.random() * Math.PI, vr: (Math.random() - 0.5) * 0.3,
      w: 5 + Math.random() * 6, h: 3 + Math.random() * 4, c: colors[Math.floor(Math.random() * colors.length)],
      round: Math.random() < 0.3,
    }));
    const t0 = performance.now();
    (function frame(now) {
      const k = (now - t0) / 1000;
      g.clearRect(0, 0, innerWidth, innerHeight);
      for (const b of bits) {
        b.vy += 0.42; b.vx *= 0.99; b.x += b.vx; b.y += b.vy; b.r += b.vr;
        g.save(); g.translate(b.x, b.y); g.rotate(b.r); g.globalAlpha = Math.max(0, 1 - Math.max(0, k - 2) / 1.2); g.fillStyle = b.c;
        if (b.round) { g.beginPath(); g.arc(0, 0, b.h, 0, 7); g.fill(); } else g.fillRect(-b.w / 2, -b.h / 2, b.w, b.h * Math.abs(Math.cos(b.r * 2)) + 1);
        g.restore();
      }
      if (k < 3.3) requestAnimationFrame(frame); else c.remove();
    })(t0);
  }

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
    let labels = '';
    let target = null;
    const myRow = String(o.seat || '').match(/^[A-Za-z]+/)?.[0] || '';
    const myNum = Number(String(o.seat || '').replace(/^[A-Za-z]+/, ''));
    const fs = Math.max(6, Math.min(9, cw * 0.5, rh * 0.6));
    const labelX = left ? W - side / 2 : side / 2; // huruf baris di sebelah yang bukan lorong
    rows.forEach((r, i) => {
      const mine = r.row === myRow;
      labels += `<text x="${labelX}" y="${(top + i * rh + rh / 2).toFixed(1)}" dy=".35em" text-anchor="middle" font-size="${fs.toFixed(1)}" font-weight="${mine ? 800 : 600}" fill="${mine ? '#ffcc33' : '#8c7d83'}">${esc(r.row)}</text>`;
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
    // Nombor kerusi di bawah baris terakhir (selang satu jika terlalu rapat); nombor kerusi sendiri sentiasa ditunjuk.
    const numY = top + rows.length * rh + 9;
    const step = cw < 11 ? 2 : 1;
    for (let n = 1; n <= maxSeat; n++) {
      const mine = n === myNum;
      if (!mine && (n - 1) % step) continue;
      labels += `<text x="${(side + (n - 1) * cw + cw / 2).toFixed(1)}" y="${numY.toFixed(1)}" text-anchor="middle" font-size="${fs.toFixed(1)}" font-weight="${mine ? 800 : 500}" fill="${mine ? '#ffcc33' : '#8c7d83'}">${n}</text>`;
    }
    const kx = aisleX;
    const ky = H - 18;
    const d = `M${kx} ${ky} V${target.lane.toFixed(1)} H${target.x.toFixed(1)} V${target.y.toFixed(1)}`;
    // Kotak label candy bar: ruang untuk titik runner di hujung, lebar ikut panjang perkataan.
    const kText = 'CANDY BAR';
    const kW = 30 + kText.length * 8;
    const kBox = `<rect x="${left ? 4 : W - 4 - kW}" y="${H - 30}" width="${kW}" height="24" rx="6" fill="#f4f1f2"/>`;
    const kLabelX = left ? 4 + 22 + (kW - 22) / 2 : W - 4 - 22 - (kW - 22) / 2;
    $('map').setAttribute('viewBox', `0 0 ${W} ${H}`);
    $('map').innerHTML = `
      <defs><linearGradient id="glow" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff" stop-opacity=".28"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></linearGradient></defs>
      <polygon points="${W * 0.2},12 ${W * 0.8},12 ${W * 0.92},${top - 4} ${W * 0.08},${top - 4}" fill="url(#glow)"/>
      <rect x="${W * 0.2}" y="8" width="${W * 0.6}" height="5" rx="2" fill="#f4f1f2"/>
      ${seats}
      ${labels}
      ${kBox}<text x="${kLabelX}" y="${H - 13}" text-anchor="middle" font-size="11" font-weight="700" fill="#7d0d22">${kText}</text>
      <path class="route-glow" d="${d}" fill="none" stroke="#ffcc33" stroke-width="7" stroke-linejoin="round" stroke-linecap="round"/>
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
    $('mNum').textContent = `#${o.number}`;
    $('mHall').textContent = o.hall_name;
    $('mSeat').textContent = o.seat;
    document.body.dataset.st = o.status;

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

    if (o.status !== heroStatus) {
      const first = !heroStatus;
      heroStatus = o.status;
      $('heroArt').innerHTML = (HERO[o.status] || HERO.new)();
      if (!first) { $('statusTitle').classList.remove('change'); void $('statusTitle').offsetWidth; $('statusTitle').classList.add('change'); }
      if (o.status === 'delivered' && (!first || Date.now() - o.times.delivered < 10 * 60000)) confetti();
    }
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
