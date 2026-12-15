// Peta hantaran runner: satu pelan dewan bagi setiap dewan, semua kerusi yang perlu dihantar ditanda
// dengan nombor ikut susunan hantar (paling dekat dengan pintu masuk dahulu) dan satu laluan melalui semuanya.
(function () {
  const SP = window.SP;
  const { esc, t } = SP;
  const isBean = (r) => /beanie|bean bag|beanbag/i.test(r.type || '');
  const rowOf = (seat) => String(seat || '').match(/^[A-Za-z]+/)?.[0] || '';
  // Kelipan SMIL (jalan di Safari iPad/iPhone); CSS boleh hentikan dengan opacity !important.
  const BLINK = '<animate attributeName="opacity" values="1;.28;1" dur="1s" repeatCount="indefinite"/>';
  const numOf = (seat) => Number(String(seat || '').replace(/^[A-Za-z]+/, '')) || 0;

  /** Pilih pintu: hanya satu pintu -> itu; dua pintu -> sebelah yang lebih dekat dengan kebanyakan kerusi. */
  function pickSide(door, orders, maxSeat) {
    const d = String(door || '').toLowerCase();
    const kiri = d.includes('kiri');
    const kanan = d.includes('kanan');
    if (kiri && kanan) {
      const avg = orders.reduce((a, o) => a + numOf(o.seat), 0) / orders.length;
      return avg <= (maxSeat + 1) / 2 ? 'Kiri' : 'Kanan';
    }
    return kanan ? 'Kanan' : 'Kiri';
  }

  /** Lukis satu dewan. Pulang { html, seq } (seq = pesanan ikut susunan hantar). */
  function hall(orders) {
    const o0 = orders[0];
    const rows = o0.rows && o0.rows.length ? o0.rows : [{ row: 'A', from: 1, to: 10, missing: '' }];
    const maxSeat = Math.max(...rows.map((r) => r.to));
    const W = 340;
    const side = 34;
    const top = 34;
    const grid = SP.seatGrid(rows, W, side); // lorong antara blok kiri | tengah | kanan
    const cw = grid.cw;
    const allBean = rows.every(isBean);
    const rh = Math.min(allBean ? 34 : 22, Math.max(12, 220 / rows.length));
    const sh = rh * 0.72;
    const H = top + rows.length * rh + 40;
    // Satu kerusi sahaja: pintu sama seperti halaman penonton (supaya crew berada di tempat yang sama).
    const oneSeat = new Set(orders.map((o) => String(o.seat).toUpperCase())).size === 1;
    const entry = oneSeat && o0.entry ? o0.entry : pickSide(o0.door, orders, maxSeat);
    const left = entry !== 'Kanan';
    const kx = left ? 12 : W - 12;
    const ky = H - 18;
    const want = new Map(orders.map((o) => [String(o.seat).toUpperCase(), o]));
    const myRows = new Set(orders.map((o) => rowOf(o.seat).toUpperCase()));
    // Kumpulan: kerusi lain dalam pesanan yang sama menyala juga (pin di kerusi utama sahaja).
    const grp = new Set(orders.flatMap((o) => (o.seats || []).map((x) => String(x).toUpperCase())));
    const spots = new Map(); // kerusi -> kedudukan
    let seats = '';
    const rings = []; // gelombang pada kerusi kumpulan (selain kerusi utama yang ada pin)
    const runs = []; // kerusi kumpulan bersebelahan dalam satu baris: satu bingkai sahaja (bukan bulatan bertindih)
    let labels = '';
    const fs = Math.max(6, Math.min(9.5, rh * 0.6));
    const nfs = Math.min(sh * 0.42, (cw * 0.84) / 1.8);
    rows.forEach((r, i) => {
      const hot = myRows.has(String(r.row).toUpperCase());
      const y = (top + i * rh + rh / 2).toFixed(1);
      const style = `dy=".35em" text-anchor="middle" font-size="${fs.toFixed(1)}" font-weight="${hot ? 800 : 600}" fill="${hot ? '#ffcc33' : '#8c7d83'}"`;
      labels += `<text x="${side - 11}" y="${y}" ${style}>${esc(r.row)}</text><text x="${W - side + 11}" y="${y}" ${style}>${esc(r.row)}</text>`;
      const miss = new Set(String(r.missing || '').split(',').map((x) => Number(x.trim())));
      const lane = top + i * rh;
      if (isBean(r)) {
        for (let n = r.from; n <= r.to; n += 2) {
          const pair = [n, n + 1].filter((k) => k <= r.to && !miss.has(k));
          if (!pair.length) continue;
          const span = cw * pair.length;
          const bw = span * 0.7;
          const bx = grid.x(n) + (span - bw) / 2;
          const by = lane + (rh - sh) / 2;
          const hits = pair.filter((k) => want.has(`${r.row}${k}`.toUpperCase()));
          hits.forEach((k) => {
            const half = pair.length > 1 ? (k === pair[0] ? -bw / 4 : bw / 4) : 0;
            spots.set(`${r.row}${k}`.toUpperCase(), { x: bx + bw / 2 + half, y: by, lane, cy: by + sh * 0.45, r: Math.min(bw / 2, 9), i });
          });
          const me = hits.length > 0 || pair.some((k) => grp.has(`${r.row}${k}`.toUpperCase()));
          if (me && !hits.length) rings.push([bx + bw / 2, by + sh * 0.45, Math.min(bw / 2, 9)]);
          const fill = me ? '#ffcc33' : '#c995c0';
          const dark = me ? '#d9a400' : '#9c6a94';
          const arm = Math.max(3, bw * 0.09);
          seats += `<g${me ? ' class="my-seat"' : ''}>${me ? BLINK : ''}
            <rect x="${bx.toFixed(1)}" y="${by.toFixed(1)}" width="${bw.toFixed(1)}" height="${(sh * 0.62).toFixed(1)}" rx="${(sh * 0.2).toFixed(1)}" fill="${fill}"/>
            <rect x="${bx.toFixed(1)}" y="${(by + sh * 0.5).toFixed(1)}" width="${bw.toFixed(1)}" height="${(sh * 0.5).toFixed(1)}" rx="${(sh * 0.16).toFixed(1)}" fill="${dark}"/>
            <rect x="${(bx + arm).toFixed(1)}" y="${(by + sh * 0.5).toFixed(1)}" width="${(bw - arm * 2).toFixed(1)}" height="${(sh * 0.3).toFixed(1)}" rx="${(sh * 0.1).toFixed(1)}" fill="${fill}"/></g>`;
          seats += `<text x="${(bx + bw / 2).toFixed(1)}" y="${(by + sh * 0.31).toFixed(1)}" dy=".36em" text-anchor="middle" font-size="${Math.min(sh * 0.42, 9).toFixed(1)}" font-weight="${me ? 800 : 700}" fill="${me ? '#3b2a00' : '#4a2a45'}">${pair.join(' · ')}</text>`;
        }
        return;
      }
      let run = null;
      const endRun = () => { if (run) runs.push(run); run = null; };
      for (let n = r.from; n <= r.to; n++) {
        if (miss.has(n)) { endRun(); continue; }
        const sw = cw * 0.84;
        const x = grid.x(n) + cw * 0.08;
        const sy = lane + (rh - sh) / 2;
        const key = `${r.row}${n}`.toUpperCase();
        const main = want.has(key);
        const me = main || grp.has(key);
        if (main) spots.set(key, { x: x + sw / 2, y: sy, lane, cy: sy + sh / 2, r: Math.max(sw, sh) / 2, i });
        if (me) {
          if (run && x - run.x2 < cw * 0.5) { run.x2 = x + sw; run.keys.push(key); } else { endRun(); run = { x1: x, x2: x + sw, y: sy, h: sh, keys: [key] }; }
        } else endRun();
        seats += `<g${me ? ' class="my-seat"' : ''}>${me ? BLINK : ''}${SP.seatIcon(x, sy, sw, sh, me ? '#ffcc33' : '#a3172f', me ? '#d9a400' : '#650f1f')}</g>`;
        if (nfs >= 4) seats += `<text x="${(x + sw / 2).toFixed(1)}" y="${(sy + sh * 0.37).toFixed(1)}" dy=".36em" text-anchor="middle" font-size="${nfs.toFixed(1)}" font-weight="${me ? 800 : 700}" fill="${me ? '#3b2a00' : '#ffd6dd'}" fill-opacity="${me ? 1 : 0.8}">${n}</text>`;
      }
      endRun();
    });
    // Satu kerusi: gelombang bulat. Beberapa kerusi bersebelahan: satu bingkai bercahaya merangkumi semuanya.
    const inRun = new Set();
    const multi = new Set(orders.flatMap((o) => { const l = (o.seats || []).map((x) => String(x).toUpperCase()); return l.length > 1 ? l : []; }));
    const frames = [];
    runs.forEach((g) => {
      if (g.keys.length < 2 && !multi.has(g.keys[0])) {
        if (!want.has(g.keys[0])) rings.push([(g.x1 + g.x2) / 2, g.y + g.h / 2, Math.max(g.x2 - g.x1, g.h) / 2]);
        return;
      }
      g.keys.forEach((k) => inRun.add(k));
      frames.push(g);
    });

    // Susunan hantar: baris paling dekat dengan pintu (bawah) dahulu, dalam baris yang sama ikut jarak dari lorong.
    const placed = orders.map((o) => ({ o, p: spots.get(String(o.seat).toUpperCase()) }));
    const known = placed.filter((x) => x.p).sort((a, b) => (b.p.i - a.p.i) || (Math.abs(a.p.x - kx) - Math.abs(b.p.x - kx)));
    const unknown = placed.filter((x) => !x.p);
    const seq = [...known, ...unknown].map((x) => x.o);
    // Nombor hentian: pesanan ke kerusi yang sama berkongsi nombor.
    const stopOf = new Map();
    const stops = [];
    seq.forEach((o) => {
      const key = String(o.seat).toUpperCase();
      let st = stops.find((x) => x.key === key);
      if (!st) { st = { key, n: stops.length + 1, orders: [] }; stops.push(st); }
      st.orders.push(o);
      stopOf.set(o.id, st.n);
    });

    // Laluan: naik lorong, masuk baris ke kerusi, keluar semula ke lorong, ulang.
    let d = `M${kx} ${ky}`;
    let cur = null;
    if (known.length && new Set(known.map((k) => k.p)).size === 1) {
      // Satu kerusi: laluan sama seperti halaman penonton (lorong dekat, atau lintas belakang ke lorong sebelah).
      const p = known[0].p;
      const ROW_COST = allBean ? 1 : 3;
      const otherX = left ? W - 12 : 12;
      const walkY = top + rows.length * rh + 8;
      const near = (ky - p.lane) + ROW_COST * Math.abs(p.x - kx);
      const far = (ky - walkY) + Math.abs(otherX - kx) + (walkY - p.lane) + ROW_COST * Math.abs(p.x - otherX);
      const tail = `V${p.lane.toFixed(1)} H${p.x.toFixed(1)} V${p.y.toFixed(1)}`;
      d = far < near ? `M${kx} ${ky} V${walkY.toFixed(1)} H${otherX} ${tail}` : `M${kx} ${ky} ${tail}`;
    } else known.forEach(({ p }) => {
      if (cur && cur.lane === p.lane) d += ` V${cur.lane.toFixed(1)} H${p.x.toFixed(1)} V${p.y.toFixed(1)}`;
      else {
        if (cur) d += ` V${cur.lane.toFixed(1)} H${kx}`;
        d += ` V${p.lane.toFixed(1)} H${p.x.toFixed(1)} V${p.y.toFixed(1)}`;
      }
      cur = p;
    });

    // Pin bernombor di setiap kerusi.
    // Satu pin bagi setiap kerusi; jika beberapa pesanan ke kerusi yang sama, label menyenaraikan semua nombor.
    const bySeat = [];
    known.forEach(({ o, p }, k) => {
      const hit = bySeat.find((x) => x.p === p);
      if (hit) hit.nums.push(o.number); else bySeat.push({ p, n: stopOf.get(o.id), nums: [o.number], seat: String(o.seat || '').toUpperCase(), grouped: inRun.has(String(o.seat).toUpperCase()) });
    });
    const pins = bySeat.map(({ p, n, nums, seat, grouped }) => {
      const lbl = nums.map((x) => `#${x}`).join(' + ');
      // Baris kedua: nombor kerusi, supaya crew tak perlu kira baris/lajur di peta.
      // Barisan depan: label diletak di bawah kerusi supaya tidak terpotong di atas.
      const sLbl = seat ? t('Kerusi {seat}', { seat }) : '';
      const lw = 8 + Math.max(lbl.length * 4.9, sLbl.length * 4.1);
      return `${grouped ? '' : `
      <g class="seat-ping" aria-hidden="true" transform="translate(${p.x.toFixed(1)} ${p.cy.toFixed(1)})">
        <circle r="${(p.r + 2).toFixed(1)}" fill="none" stroke="#ffcc33" stroke-width="2"/><circle r="${(p.r + 2).toFixed(1)}" fill="none" stroke="#ffcc33" stroke-width="2" style="animation-delay:.8s"/></g>`}
      <g class="seat-pin" transform="translate(${p.x.toFixed(1)} ${(p.cy - p.r - 2).toFixed(1)})"><g class="pin-in">
        <path d="M0 0 C-2.6 -5 -8 -8 -8 -13 A8 8 0 0 1 8 -13 C8 -8 2.6 -5 0 0 Z" fill="#e2405c" stroke="#fff" stroke-width="1.3"/>
        <text y="-13" dy=".36em" text-anchor="middle" font-size="10" font-weight="900" fill="#fff">${n}</text>
        ${sLbl ? `<g transform="translate(0 ${(p.cy - p.r - 2 - 47 < 1 ? 2 * p.r + 16 : -36).toFixed(1)})"><rect x="${(-lw / 2).toFixed(1)}" y="-10.5" width="${lw.toFixed(1)}" height="21" rx="6" fill="#ffcc33" stroke="#3b2a00" stroke-width=".8"/><text y="-4" dy=".35em" text-anchor="middle" font-size="8" font-weight="900" fill="#3b2a00">${esc(lbl)}</text><text class="pin-seat" y="4.5" dy=".35em" text-anchor="middle" font-size="6.8" font-weight="800" fill="#5a3f00">${esc(sLbl)}</text></g>`
          : `<g transform="translate(0 -31)"><rect x="${(-lw / 2).toFixed(1)}" y="-6.5" width="${lw.toFixed(1)}" height="13" rx="6.5" fill="#ffcc33" stroke="#3b2a00" stroke-width=".8"/><text dy=".35em" text-anchor="middle" font-size="8" font-weight="900" fill="#3b2a00">${esc(lbl)}</text></g>`}</g></g>`;
    }).join('');

    const kText = 'CANDY BAR';
    const kW = 30 + kText.length * 8;
    const kLabelX = left ? 1 + 22 + (kW - 22) / 2 : W - 1 - 22 - (kW - 22) / 2;
    const picked = Math.min(...orders.map((o) => o.picked_at || Date.now()));
    const svg = `<svg class="rm-svg" data-picked="${picked}" data-stops="${new Set(known.map((k) => k.p)).size}" viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(t('Pelan dewan {h}', { h: o0.hall_name }))}">
      <rect class="scr-halo" x="${W * 0.2 - 3}" y="5" width="${W * 0.6 + 6}" height="11" rx="5" fill="#cfe6ff"/>
      <rect class="scr" x="${W * 0.2}" y="8" width="${W * 0.6}" height="5" rx="2" fill="#f4f1f2"/>
      <text x="${W / 2}" y="26" text-anchor="middle" font-size="7.5" font-weight="700" fill="#8c7d83" letter-spacing="2">${esc(t('SKRIN'))}</text>
      <text x="${left ? W - 4 : 4}" y="${H - 21}" text-anchor="${left ? 'end' : 'start'}" font-size="11" font-weight="900" fill="#ffcc33" letter-spacing="1">${esc(o0.hall_name.toUpperCase())}</text>
      <text x="${left ? W - 4 : 4}" y="${H - 8}" text-anchor="${left ? 'end' : 'start'}" font-size="9" font-weight="700" fill="#a99aa0">${esc(t('{n} kerusi', { n: SP.seatCount(rows) }))}</text>
      ${seats}${labels}
      <rect x="${left ? 1 : W - 1 - kW}" y="${H - 30}" width="${kW}" height="24" rx="6" fill="#f4f1f2"/>
      <text x="${kLabelX}" y="${H - 13}" text-anchor="middle" font-size="11" font-weight="700" fill="#7d0d22">${kText}</text>
      ${known.length ? `<path class="route-glow" d="${d}" fill="none" stroke="#ffcc33" stroke-width="7" stroke-linejoin="round" stroke-linecap="round"/>
      <path class="rm-route" d="${d}" fill="none" stroke="#ffcc33" stroke-width="2.5" stroke-dasharray="5 5" stroke-linejoin="round"/>` : ''}
      <g class="rm-crew crew-map" data-x="${kx}" data-y="${ky}" transform="translate(${kx} ${ky + 6})"><g class="rm-flip" transform="scale(${left ? 0.95 : -0.95} 0.95)">${SP.art.crew(true)}</g></g>
      ${rings.map(([x, cy, r], k) => `<g class="seat-ping" aria-hidden="true" transform="translate(${x.toFixed(1)} ${cy.toFixed(1)})"><circle r="${(r + 2).toFixed(1)}" fill="none" stroke="#ffcc33" stroke-width="2" style="animation-delay:${((k + 1) * 0.2) % 1.6}s"/><circle r="${(r + 2).toFixed(1)}" fill="none" stroke="#ffcc33" stroke-width="2" style="animation-delay:${((k + 1) * 0.2) % 1.6 + 0.8}s"/></g>`).join('')}
      ${frames.map((g) => `<rect class="grp-frame" aria-hidden="true" x="${(g.x1 - 2.5).toFixed(1)}" y="${(g.y - 2.5).toFixed(1)}" width="${(g.x2 - g.x1 + 5).toFixed(1)}" height="${(g.h + 5).toFixed(1)}" rx="${((g.h + 5) / 2).toFixed(1)}" fill="none" stroke="#ffcc33" stroke-width="1.8"><animate attributeName="stroke-opacity" values="1;.3;1" dur="1.2s" repeatCount="indefinite"/><animate attributeName="stroke-width" values="1.8;3.2;1.8" dur="1.2s" repeatCount="indefinite"/></rect>`).join('')}
      ${pins}
    </svg>`;

    const html = `<section class="rm-hall" data-hall="${esc(o0.hall_code)}">
      <header class="rm-head"><b>${esc(o0.hall_name)}</b><span class="rm-seats">${esc(t('{n} kerusi', { n: SP.seatCount(rows) }))}</span><span class="rm-door">🚪 ${esc(t(`Masuk pintu ${entry.toLowerCase()}`))}</span>
        <span class="rm-count">${esc(t('{n} hantaran', { n: orders.length }))}</span></header>
      ${svg}
      <ol class="rm-seq">${stops.map((st) => { const o = st.orders[0]; return `<li><span class="rm-n">${st.n}</span><b>${esc(o.seat_label || o.seat)}</b>${o.customer_name ? `<span class="muted">${esc(o.customer_name)}</span>` : ''}${st.orders.length > 1 ? `<span class="rm-x">×${st.orders.length}</span>` : ''}</li>`; }).join('<li class="rm-arrow" aria-hidden="true">→</li>')}</ol>
    </section>`;
    return { html, seq, entry, stopOf, nStops: stops.length };
  }

  // ---------- crew berjalan (sama formula dengan halaman penonton) ----------
  // Halaman penonton: 0.12 + 0.76 x (masa sejak diambil / tempoh), tempoh = max(90s, anggaran minit).
  function progress(svg) {
    const picked = Number(svg.dataset.picked) || Date.now();
    const stops = Number(svg.dataset.stops) || 1;
    const since = Date.now() - picked;
    let span;
    if (stops <= 1) {
      const eta = Math.max(1, Math.round(2 - since / 60000)); // sama seperti anggaran pelayan
      span = Math.max(90, eta * 60) * 1000;
    } else span = (90 + 45 * (stops - 1)) * 1000;
    return 0.12 + 0.76 * Math.min(1, since / span);
  }
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  function tick() {
    document.querySelectorAll('.rm-svg').forEach((svg) => {
      const route = svg.querySelector('.rm-route');
      const crew = svg.querySelector('.rm-crew');
      if (!route || !crew) return;
      const L = route.getTotalLength();
      const f = progress(svg);
      const p = route.getPointAtLength(L * f);
      const ahead = route.getPointAtLength(Math.min(L, L * f + 3));
      let facing = Number(crew.dataset.facing) || 1;
      if (Math.abs(ahead.x - p.x) > 1) facing = ahead.x > p.x ? 1 : -1;
      crew.dataset.facing = facing;
      crew.setAttribute('transform', `translate(${p.x.toFixed(1)} ${(p.y + 6).toFixed(1)})`);
      crew.querySelector('.rm-flip').setAttribute('transform', `scale(${0.95 * facing} 0.95)`);
      // Tukar watak: berjalan (kitaran kaki penuh) semasa menuju kerusi, berdiri pegang dulang bila sampai.
      const walking = !still && f < 0.879;
      if (crew.classList.contains('walking') !== walking || !crew.dataset.drawn) {
        crew.classList.toggle('walking', walking);
        crew.dataset.drawn = '1';
        crew.querySelector('.rm-flip').innerHTML = SP.art.crew(walking ? 'walk' : true);
      }
    });
  }
  if (still) setInterval(tick, 1000);
  else (function loop() { tick(); requestAnimationFrame(loop); })();

  /** Semua hantaran runner, dikumpul ikut dewan. Pulang { html, order: Map(id -> nombor susunan) }. */
  SP.runMap = function (orders) {
    const groups = new Map();
    orders.forEach((o) => {
      if (!groups.has(o.hall_code)) groups.set(o.hall_code, []);
      groups.get(o.hall_code).push(o);
    });
    const parts = [];
    const order = new Map();
    let base = 0;
    [...groups.values()].forEach((g) => {
      const { html, seq, entry, stopOf, nStops } = hall(g);
      parts.push(html);
      seq.forEach((o, k) => order.set(o.id, { n: stopOf.get(o.id), rank: base + k, entry, multi: nStops > 1 }));
      base += seq.length;
    });
    // Lebih dari satu dewan: butang lompat ke peta dewan itu (panel sisi skrol sendiri).
    const halls = [...groups.values()];
    const jump = halls.length > 1 ? `<nav class="rm-jump">${halls.map((g) => `<button type="button" data-jump="${esc(g[0].hall_code)}">${esc(g[0].hall_name)}<b>${g.length}</b></button>`).join('')}</nav>` : '';
    return { html: jump + parts.join(''), order };
  };
  document.addEventListener('click', (e) => {
    const b = e.target.closest('.rm-jump [data-jump]');
    if (!b) return;
    const sec = [...document.querySelectorAll('.rm-hall')].find((x) => x.dataset.hall === b.dataset.jump);
    if (!sec) return;
    const box = sec.parentElement; // .rm-body (skrol sendiri); jika tidak boleh skrol, skrol halaman
    if (box.scrollHeight > box.clientHeight + 4) {
      const nav = box.querySelector('.rm-jump');
      const top = box.scrollTop + sec.getBoundingClientRect().top - box.getBoundingClientRect().top - (nav ? nav.offsetHeight : 0);
      box.scrollTo({ top, behavior: 'smooth' });
    }
    else sec.scrollIntoView({ behavior: 'smooth', block: 'start' });
  });
})();
