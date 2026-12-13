(function () {
  const { esc, rm, api, store, t, groupLabel, toast } = window.SP;
  SP.popcornSky(document.getElementById('pops'));
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const pic = (m) => (m.photo ? `<img src="${esc(m.photo)}" alt="" loading="lazy">` : SP.art.food(m));
  const BADGE = { hot: () => `<span class="badge hot">${t('Paling laris')}</span>`, new: () => `<span class="badge new">${t('Baru')}</span>` };
  const $ = (id) => document.getElementById(id);
  $('logo').innerHTML = SP.POPCORN;

  const state = {
    step: 'seat',
    showings: [],
    showing: null,
    seat: '',
    seats: [],
    seatLabel: '',
    groupMax: 1,
    menu: [],
    cashLimit: 0,
    cart: new Map(), // kunci (kod + pilihan) -> { code, options, qty }
    category: null,
    pay: 'qr',
    sending: false,
    taken: new Set(), // kerusi ada pesanan aktif (live)
    blocked: new Set(), // kerusi disekat sementara (live)
    off: new Set(), // kerusi rosak / ditutup admin (live)
    one: true, // satu pesanan aktif setiap kerusi
    clash: [],
  };
  const sock = window.io ? window.io() : null; // live: status kerusi + beritahu staff
  let pickTimer = null;
  let pickLast = '';

  // ---------- mod tambah item (/?add=ID&t=TOKEN) dan pesan lagi (/?again=ID&t=TOKEN) ----------
  // Kedua-dua mod terus ke menu untuk kerusi pesanan asal; token pesanan membuktikan penonton yang sama.
  const ADD = (() => {
    const q = new URLSearchParams(location.search);
    const id = q.get('add') || q.get('again');
    return id && q.get('t') ? { id, t: q.get('t'), order: null, kind: q.get('add') ? 'add' : 'again' } : null;
  })();
  const IS_ADD = !!ADD && ADD.kind === 'add';
  const AGAIN = !!ADD && ADD.kind === 'again';
  const trackUrl = (extra = '') => `/pesanan?id=${encodeURIComponent(ADD.id)}&t=${encodeURIComponent(ADD.t)}${extra}`;
  if (IS_ADD) document.body.classList.add('adding');

  // ---------- draf troli (tahan reload / tab tidur / imbas QR semula) ----------
  // Telefon (terutama iPhone) selalu muat semula tab bila tukar app atau skrin dikunci. Troli, kerusi dan
  // langkah disimpan dalam localStorage supaya penonton sambung di tempat yang sama, bukan mula semula.
  const DRAFT_KEY = 'sp_draft';
  const DRAFT_TTL = 3 * 3600 * 1000;
  let draftTimer = 0;
  function saveDraft() {
    if (ADD || placed) return; // mod tambah/pesan lagi ada pautan sendiri
    clearTimeout(draftTimer);
    draftTimer = setTimeout(() => {
      if (!state.showing || !state.seat) return;
      draftTimer = 0;
      store.set(DRAFT_KEY, {
        at: Date.now(), showingId: state.showing.id, seat: state.seat, seats: state.seats, seatLabel: state.seatLabel,
        step: state.step, cart: [...state.cart], pay: state.pay, note: $('note').value, category: state.category,
      });
    }, 150);
  }
  const readDraft = () => {
    const d = store.get(DRAFT_KEY);
    if (!d || !d.at || Date.now() - d.at > DRAFT_TTL || !Array.isArray(d.cart)) return null;
    return d;
  };
  let placed = false; // pesanan sudah dihantar: jangan simpan draf lagi
  const clearDraft = () => { placed = true; clearTimeout(draftTimer); draftTimer = 0; store.del(DRAFT_KEY); };
  window.addEventListener('pagehide', () => { if (draftTimer) { clearTimeout(draftTimer); draftTimer = 0; saveDraftNow(); } });
  function saveDraftNow() {
    if (ADD || placed || !state.showing || !state.seat) return;
    store.set(DRAFT_KEY, { at: Date.now(), showingId: state.showing.id, seat: state.seat, seats: state.seats, seatLabel: state.seatLabel, step: state.step, cart: [...state.cart], pay: state.pay, note: $('note').value, category: state.category });
  }

  // ---------- pesanan aktif sebelum ini ----------
  const last = store.get('sp_last_order');
  if (!ADD && last && Date.now() - last.at < 4 * 3600 * 1000) {
    api(`/api/public/orders/${last.id}?t=${encodeURIComponent(last.t)}`)
      .then((o) => {
        if (['delivered', 'cancelled'].includes(o.status)) return;
        $('activeOrder').hidden = false;
        $('activeOrderText').textContent = `${o.number}, ${o.hall_name} ${o.seat_label || o.seat}: ${t(o.status_label)}`;
        $('activeOrderLink').href = `/pesanan?id=${o.id}&t=${encodeURIComponent(last.t)}`;
      })
      .catch(() => {});
  }

  // ---------- langkah 1 ----------
  async function loadShowings() {
    try {
      state.showings = await api('/api/public/showings');
    } catch (e) {
      $('halls').innerHTML = `<div class="error">${esc(e.message)}</div>`;
      return;
    }
    if (!state.showings.length) {
      // Belum dibuka: sorok label dewan dan nota pas QR (mengelirukan), tunjuk waktu buka jika ada.
      $('hallLabel').hidden = true; $('passNote').hidden = true; state.closed = true;
      const opens = state.opens ? `<p class="cl-open">${t('Dibuka setiap hari jam {time}', { time: state.opens })}</p>` : '';
      $('halls').innerHTML = `<div class="empty closed-card"><span class="cl-ico" aria-hidden="true">${SP.POPCORN}</span><b>${t('Pesanan dari kerusi belum dibuka sekarang.')}</b>${opens}<p>${t('Sila cuba semula nanti atau ke kaunter.')}</p></div>`;
      $('halls').removeAttribute('aria-busy');
      return;
    }
    if (state.closed) { state.closed = false; $('hallLabel').hidden = false; $('passNote').hidden = !$('passNote').textContent; }
    // Tanpa jadual: tiada nama filem, jadi dewan disusun 2 lajur supaya kotak kerusi kelihatan.
    const noFilm = state.showings.every((s) => !s.film);
    $('halls').classList.toggle('grid2', noFilm);
    $('hallLabel').textContent = t(noFilm ? 'Dewan (lihat tiket anda)' : 'Dewan yang sedang tayang');
    const saved = store.get('sp_seat');
    const pre = saved && state.showings.find((s) => s.id === saved.showingId);
    renderHalls();
    if (pre) {
      pickShowing(pre.id);
      const p = /^([A-Z]{1,2})(\d+)$/.exec(saved.seat || '');
      if (p) { $('seatRow').value = p[1]; $('seatNum').value = p[2]; $('seatTo').value = saved.to || ''; drawPlan(); }
    } else if (state.showings.length === 1) pickShowing(state.showings[0].id);
    updateSeatCta();
  }

  // Ilustrasi dalam panggung (3D, perspektif): skrin bercahaya, baris kerusi merah, lampu dinding dan
  // lampu tangga. Warna skrin berbeza setiap dewan; dewan beanie dapat beanbag. Semua dari SVG (ringan).
  const SCREEN_TINT = [['#fff1c4', '#ffb52e'], ['#d6ecff', '#3f86ff'], ['#d4fff3', '#20b894'], ['#ffd9f3', '#c94fd6'], ['#ffe0cf', '#ff6633'], ['#e6ddff', '#7457ff'], ['#f2f5ff', '#8fa6d6'], ['#fff0d0', '#e8913a']];
  function cinemaArt(s, i) {
    const id = `hc${i}`;
    const [c1, c2] = SCREEN_TINT[i % SCREEN_TINT.length];
    const beanie = /beanie|bean ?bag/i.test(s.hall_name || '') || (s.rows || []).some((r) => /beanie|bean ?bag/i.test(r.type || ''));
    const W = 160;
    const H = 100;
    let seats = '';
    const ROWS = 5;
    for (let r = 0; r < ROWS; r++) {
      const tt = r / (ROWS - 1);
      const y = 52 + tt * 40;
      const k = 0.42 + tt * 0.78;
      const half = 34 + tt * 62;
      const step = (beanie ? 15 : 10.6) * k;
      const gap = 5 * k; // lorong tengah
      for (let side = -1; side <= 1; side += 2) {
        for (let x = gap + step / 2; x < half; x += step) {
          const cx = 80 + side * x;
          const cy = y - (1 - (x / half) ** 2) * 3.2 * k; // baris melengkung menghadap skrin
          if (beanie) {
            const hue = ['#c41f3b', '#e8913a', '#8a1fc4', '#1f7ac4'][(Math.round(x / step) + r) % 4];
            seats += `<g transform="translate(${cx.toFixed(1)} ${cy.toFixed(1)}) scale(${k.toFixed(2)})"><ellipse cx="0" cy="-2" rx="6.6" ry="4.6" fill="${hue}"/><ellipse cx="-1.4" cy="-4" rx="3.6" ry="1.8" fill="#fff" opacity=".18"/><ellipse cx="0" cy="2.4" rx="6.4" ry="1.4" fill="#000" opacity=".35"/></g>`;
          } else {
            seats += `<use href="#${id}s" transform="translate(${cx.toFixed(1)} ${cy.toFixed(1)}) scale(${k.toFixed(2)})"/>`;
          }
        }
      }
    }
    // Lampu tangga emas di sepanjang lorong tengah.
    let steps = '';
    for (let r = 0; r < ROWS; r++) { const tt = r / (ROWS - 1); steps += `<circle cx="80" cy="${(54 + tt * 40).toFixed(1)}" r="${(0.5 + tt * 0.7).toFixed(2)}" fill="#ffce35" opacity=".85"/>`; }
    return `<svg class="hc-svg" viewBox="0 0 ${W} ${H}" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
      <defs>
        <linearGradient id="${id}w" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#07070a"/><stop offset=".55" stop-color="#1a1116"/><stop offset="1" stop-color="#0c0a0d"/></linearGradient>
        <linearGradient id="${id}sc" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${c1}"/><stop offset="1" stop-color="${c2}"/></linearGradient>
        <radialGradient id="${id}gl" cx=".5" cy="0" r="1"><stop offset="0" stop-color="${c2}" stop-opacity=".55"/><stop offset=".6" stop-color="${c2}" stop-opacity=".08"/><stop offset="1" stop-color="${c2}" stop-opacity="0"/></radialGradient>
        <radialGradient id="${id}lamp"><stop offset="0" stop-color="#ffd98a" stop-opacity=".95"/><stop offset=".35" stop-color="#ffb84d" stop-opacity=".35"/><stop offset="1" stop-color="#ffb84d" stop-opacity="0"/></radialGradient>
        <linearGradient id="${id}r" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#e0344f"/><stop offset=".55" stop-color="#a5132c"/><stop offset="1" stop-color="#5c0a18"/></linearGradient>
        <linearGradient id="${id}sw" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#fff" stop-opacity="0"/><stop offset=".5" stop-color="#fff" stop-opacity=".45"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></linearGradient>
        <radialGradient id="${id}v" cx=".5" cy=".45" r=".75"><stop offset=".55" stop-color="#000" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity=".75"/></radialGradient>
        <symbol id="${id}s" overflow="visible"><rect x="-4.5" y="-9.4" width="9" height="9.6" rx="2.6" fill="url(#${id}r)"/><rect x="-3.6" y="-8.8" width="7.2" height="1.6" rx=".8" fill="#ff8a9b" opacity=".35"/><rect x="-5.3" y="-1.4" width="10.6" height="3.2" rx="1.5" fill="#4a0712"/><rect x="-5.6" y="-4.6" width="1.4" height="5" rx=".7" fill="#2a0409"/><rect x="4.2" y="-4.6" width="1.4" height="5" rx=".7" fill="#2a0409"/></symbol>
      </defs>
      <rect width="${W}" height="${H}" fill="url(#${id}w)"/>
      <path d="M0 0 L30 14 L30 54 L0 72 Z" fill="#140c10"/><path d="M160 0 L130 14 L130 54 L160 72 Z" fill="#140c10"/>
      <path d="M0 0 L22 10 L22 60 L0 76 Z" fill="#5c0a18" opacity=".55"/><path d="M160 0 L138 10 L138 60 L160 76 Z" fill="#5c0a18" opacity=".55"/>
      <circle cx="11" cy="30" r="9" fill="url(#${id}lamp)"/><circle cx="149" cy="30" r="9" fill="url(#${id}lamp)"/>
      <circle cx="11" cy="52" r="7" fill="url(#${id}lamp)" opacity=".7"/><circle cx="149" cy="52" r="7" fill="url(#${id}lamp)" opacity=".7"/>
      <ellipse cx="80" cy="40" rx="78" ry="40" fill="url(#${id}gl)" class="hc-glow"/>
      <path d="M33 12 Q80 7 127 12 L125 40 Q80 36.5 35 40 Z" fill="url(#${id}sc)" class="hc-screen"/>
      <clipPath id="${id}cp"><path d="M33 12 Q80 7 127 12 L125 40 Q80 36.5 35 40 Z"/></clipPath>
      <g clip-path="url(#${id}cp)" class="hc-reel">
        <g class="hc-sun"><circle cx="${98 + (i % 3) * 8}" cy="20" r="7" fill="#fff" opacity=".18"/><circle cx="${98 + (i % 3) * 8}" cy="20" r="5" fill="#fff" opacity=".6"/></g>
        <g class="hc-cloud"><ellipse cx="52" cy="17" rx="7" ry="2.2" fill="#fff" opacity=".22"/><ellipse cx="152" cy="15" rx="6" ry="1.8" fill="#fff" opacity=".18"/></g>
        <path class="hc-far" d="${ridge([[0, 34], [16, 27], [26, 33], [40, 22], [56, 34], [68, 28], [82, 36]], 44)}" fill="#000" opacity=".28"/>
        <path class="hc-near" d="${ridge([[0, 38], [22, 33], [36, 38], [54, 31], [74, 39], [88, 35]], 46)}" fill="#000" opacity=".26"/>
        <rect class="hc-sweep" x="0" y="6" width="12" height="40" fill="url(#${id}sw)"/>
      </g>
      <path d="M33 12 Q80 7 127 12 L126.4 18 Q80 13.5 33.6 18 Z" fill="#fff" opacity=".22"/>
      <path d="M35 40 Q80 36.5 125 40" stroke="#000" stroke-opacity=".5" stroke-width="1.2" fill="none"/>
      <path d="M68 100 L35 40 L125 40 L92 100 Z" fill="${c2}" opacity=".05" class="hc-beam"/>
      <g class="hc-dust" fill="#fff"><circle cx="66" cy="70" r=".7"/><circle cx="88" cy="62" r=".55"/><circle cx="76" cy="84" r=".6"/><circle cx="97" cy="76" r=".5"/><circle cx="58" cy="58" r=".5"/></g>
      <rect x="0" y="46" width="${W}" height="54" fill="#0a0709" opacity=".35"/>
      ${steps}${seats}
      <rect width="${W}" height="${H}" fill="url(#${id}v)"/>
    </svg>`;
  }
  // Banjaran gunung yang berulang setiap 100 unit (3 salinan) supaya boleh di-pan tanpa sambungan nampak.
  function ridge(pts, base) {
    let d = `M30 ${base}`;
    for (let k = 0; k < 3; k++) for (const [dx, y] of pts) d += ` L${30 + k * 100 + dx} ${y}`;
    return `${d} L330 ${pts[0][1]} L330 ${base} Z`;
  }
  const hallNo = (name) => { const m = /(\d+)\s*$/.exec(String(name || '')); return m ? m[1] : ''; };

  function renderHalls() {
    $('halls').innerHTML = state.showings
      .map((s, i) => {
        const on = state.showing && state.showing.id === s.id;
        const no = hallNo(s.hall_name);
        return `<button class="opt hall hcard${on ? ' on' : ''}" data-id="${s.id}" aria-pressed="${on}" style="--i:${i}">
          <span class="hc-art">${cinemaArt(s, i)}${no ? `<span class="hc-num"><small>CINEMA</small>${esc(no)}</span>` : ''}
            <span class="hc-check" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg></span></span>
          <span class="hc-info"><b class="hc-name">${esc(s.hall_name)}</b>${s.rows && s.rows.length ? `<span class="hall-seats hc-seats"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 11V7a3 3 0 0 1 3-3h6a3 3 0 0 1 3 3v4M4 12a2 2 0 0 1 4 0v2h8v-2a2 2 0 0 1 4 0v5H4zM6 17v3M18 17v3"/></svg>${esc(t('{n} kerusi', { n: SP.seatCount(s.rows) }))}</span>` : ''}
          ${s.film ? `<small class="hc-film">${esc(s.film)}, ${esc(s.start)}</small>` : ''}
          ${s.cutoff && s.cutoff - Date.now() <= CLOSING_MIN * 60000 ? `<small class="hall-closing">⏰ ${esc(t('Tutup dalam {n} min', { n: Math.max(1, Math.ceil((s.cutoff - Date.now()) / 60000)) }))}</small>` : ''}</span></button>`;
      })
      .join('');
    $('halls').removeAttribute('aria-busy');
  }

  function pickShowing(id) {
    const before = state.showing && state.showing.id;
    state.showing = state.showings.find((s) => s.id === id) || null;
    if ((state.showing && state.showing.id) !== before) watchSeats();
    paintClosing();
    renderHalls();
    const rows = state.showing ? state.showing.rows : [];
    $('seatBox').hidden = !state.showing;
    const prev = $('seatRow').value;
    $('seatRow').innerHTML = `<option value="">${t('Pilih')}</option>` + rows.map((r) => `<option>${esc(r.row)}</option>`).join('');
    if (rows.some((r) => r.row === prev)) $('seatRow').value = prev;
    seatHint();
    updateSeatCta();
    drawPlan();
  }

  function seatHint() {
    const r = state.showing && state.showing.rows.find((x) => x.row === $('seatRow').value);
    $('seatHint').textContent = r ? t('Baris {row}: kerusi {from} hingga {to}', r) + (r.missing ? ` (${t('tiada {list}', { list: r.missing.replace(/,/g, ', ') })})` : '') +
      (/beanie|bean ?bag/i.test(r.type || '') ? `. ${t('1 beanie = 2 nombor (1-2, 3-4, 5-6). Tulis nombor pada tiket anda.')}` : '') : '';
  }

  function seatValue() {
    const row = $('seatRow').value;
    const num = $('seatNum').value.replace(/\D/g, '');
    return row && num ? `${row}${Number(num)}` : '';
  }

  // ---------- kumpulan: beberapa kerusi bersebelahan (Dari ... Hingga) ----------
  api('/api/public/info').then((d) => { state.opens = d.opens || null; if (state.closed && state.opens && !document.querySelector('.cl-open')) document.querySelector('.closed-card b')?.insertAdjacentHTML('afterend', `<p class="cl-open">${t('Dibuka setiap hari jam {time}', { time: state.opens })}</p>`); state.groupMax = Math.max(1, Number(d.group_max) || 1); $('seatToBox').hidden = state.groupMax < 2; drawPlan(); }).catch(() => {});
  const missOf = (r) => new Set(String(r.missing || '').split(/[,\s]+/).filter(Boolean).map(Number));
  const curRow = () => state.showing && state.showing.rows.find((x) => x.row === $('seatRow').value);
  /** Semua kerusi dalam julat Dari–Hingga (kerusi yang tiada dilangkau). Kerusi utama (Dari) dahulu. */
  function rangeSeats() {
    const r = curRow();
    const a = Number($('seatNum').value);
    const b = Number($('seatTo').value) || a;
    if (!r || !a) return [];
    const miss = missOf(r);
    const out = [];
    for (let n = Math.min(a, b); n <= Math.max(a, b); n++) if (n >= r.from && n <= r.to && !miss.has(n)) out.push(`${r.row}${n}`);
    const first = `${r.row}${a}`;
    return out.includes(first) ? [first, ...out.filter((x) => x !== first)] : out; // kerusi utama = Nombor (yang terkecil selepas disusun)
  }
  // Susun sendiri: Nombor 8, Hingga 6 -> 6 hingga 8. Hingga sama dengan Nombor -> satu kerusi.
  function sortRange() {
    const a = Number($('seatNum').value);
    const b = Number($('seatTo').value);
    if (!a || !b) return false;
    if (b === a) { $('seatTo').value = ''; return true; }
    if (b < a) {
      $('seatNum').value = String(b); $('seatTo').value = String(a);
      [$('seatNum'), $('seatTo')].forEach((el) => { el.classList.remove('swapped'); void el.offsetWidth; el.classList.add('swapped'); });
      return true;
    }
    return false;
  }
  ['seatNum', 'seatTo'].forEach((k) => $(k).addEventListener('blur', () => { if (sortRange()) { drawPlan(); updateSeatCta(); } }));

  function labelOf(list) {
    if (list.length < 2) return list[0] || '';
    const row = list[0].replace(/\d+$/, '');
    const nums = list.map((x) => Number(x.replace(/^[A-Z]+/, ''))).sort((x, y) => x - y);
    return list.every((x) => x.startsWith(row) && /^\d+$/.test(x.slice(row.length))) && nums.every((n, i) => !i || n === nums[i - 1] + 1)
      ? `${row}${nums[0]}–${row}${nums[nums.length - 1]}` : list.join(', ');
  }

  // Pelan kerusi (paparan sahaja): muncul sebaik dewan dipilih, kerusi yang ditaip menyala serta-merta,
  // kerusi yang sudah ada pesanan (live dari pelayan) kelabu.
  function drawPlan() {
    const box = $('seatPlanBox');
    const picked = new Set(rangeSeats());
    if (!state.showing || !state.showing.rows || !state.showing.rows.length) { box.hidden = true; state.clash = []; return; }
    box.hidden = false;
    const main = seatValue();
    const busy = new Set([...state.taken, ...state.blocked]);
    SP.seatPlan($('seatPlan'), state.showing.rows, picked, main, $('seatRow').value, { busy, off: state.off });
    const list = [...picked];
    // Kerusi yang dipilih tapi sudah ada pesanan aktif / disekat: pelayan akan tolak, jadi beritahu awal.
    state.clash = list.filter((x) => state.off.has(x) || state.blocked.has(x) || (state.one && state.taken.has(x)));
    $('seatPick').hidden = !list.length;
    if (list.length) {
      const over = list.length > state.groupMax;
      const warn = state.clash.length
        ? t(state.off.has(state.clash[0]) ? 'Kerusi {seat} rosak / ditutup buat sementara waktu. Sila pilih kerusi lain.' : state.blocked.has(state.clash[0]) ? 'Kerusi {seat} disekat sebentar. Cuba lagi dalam beberapa minit.' : 'Kerusi {seat} sudah ada pesanan yang sedang diproses.', { seat: state.clash.join(', ') })
        : over ? t('Maksimum {n} kerusi', { n: state.groupMax }) : '';
      $('seatPick').innerHTML = `<b>${esc(labelOf(list))}</b> <span>${esc(t(list.length > 1 ? '{n} kerusi · hantar ke {seat}' : '1 kerusi', { n: list.length, seat: main }))}</span>${warn ? `<em>${esc(warn)}</em>` : ''}`;
      $('seatPick').classList.toggle('over', over || state.clash.length > 0);
    }
    updateSeatCta();
    sendPicking();
  }

  // ---------- live: kerusi yang sudah ada pesanan, dan beritahu staff penonton sedang memilih ----------
  function watchSeats() {
    state.taken = new Set(); state.blocked = new Set(); state.off = new Set();
    if (sock) sock.emit('seats:watch', state.showing ? state.showing.id : 0);
  }
  function sendPicking(force) {
    if (!sock) return;
    clearTimeout(pickTimer);
    pickTimer = setTimeout(() => {
      const seats = state.step === 'seat' ? rangeSeats() : (state.seats.length ? state.seats : [state.seat]).filter(Boolean);
      const lines = cartLines();
      const items = lines.reduce((a, l) => a + l.qty, 0);
      const total_cents = cartTotal();
      // Tambah item / pesan lagi: pelayan ambil dewan dan kerusi dari pesanan asal (token).
      const cart = [...state.cart.values()].slice(0, 20).map((l) => ({ code: l.code, qty: l.qty, options: l.options }));
      const msg = ADD ? (ADD.order ? { order: { id: Number(ADD.id), t: ADD.t }, kind: ADD.kind, step: state.step, items, total_cents, cart } : null)
        : state.showing ? { showing: state.showing.id, seats, step: state.step, items, total_cents, cart } : null;
      const key = JSON.stringify(msg);
      if (!force && key === pickLast) return;
      pickLast = key;
      sock.emit('picking', msg);
    }, 300);
  }
  if (sock) {
    sock.on('connect', () => { if (state.showing) sock.emit('seats:watch', state.showing.id); sendPicking(true); });
    sock.on('seats', (m) => {
      if (!state.showing || !m || m.showing !== state.showing.id) return;
      state.taken = new Set(m.taken || []); state.blocked = new Set(m.blocked || []); state.off = new Set(m.off || []); state.one = !!m.one;
      if (state.step === 'seat') drawPlan();
    });
    // Denyut: staff buang penonton yang senyap 2 minit (tutup tab / tinggal telefon).
    setInterval(() => { if (document.visibilityState === 'visible') sendPicking(true); }, 45000);
    document.addEventListener('visibilitychange', () => sendPicking(true));
  }
  // Pelan kerusi paparan sahaja (tidak boleh ditekan): elak tersalah kerusi. Pilih guna Baris / Nombor / Hingga.

  function updateSeatCta() {
    if (state.step !== 'seat') return;
    $('ctaL').textContent = t('Teruskan');
    $('ctaR').textContent = '';
    $('cta').disabled = !(state.showing && seatValue()) || !!(state.clash && state.clash.length);
    paintBar();
  }

  // ---------- bar bawah: dewan & kerusi (langkah 1), troli terapung (menu), jumlah (sahkan) ----------
  const ICO = {
    seat: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 11V7a3 3 0 0 1 3-3h6a3 3 0 0 1 3 3v4M4 12a2 2 0 0 1 4 0v2h8v-2a2 2 0 0 1 4 0v5H4zM6 17v3M18 17v3"/></svg>',
    cart: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 4h2.2l2.3 11.2a1.6 1.6 0 0 0 1.6 1.3h8.4a1.6 1.6 0 0 0 1.6-1.2L21 8H6.2"/><circle cx="9.5" cy="20" r="1.4"/><circle cx="17" cy="20" r="1.4"/></svg>',
  };
  let barKey = '';
  function paintBar() {
    let html = '';
    if (state.step === 'seat') {
      const list = state.showing ? rangeSeats() : [];
      html = `<span class="bi-ico">${ICO.seat}</span><span class="bi-txt"><b>${state.showing ? esc(state.showing.hall_name) : esc(t('Pilih dewan'))}</b><small>${list.length ? esc(t('Kerusi {seat}', { seat: labelOf(list) })) : esc(t(state.showing ? 'Taip nombor kerusi' : 'Lihat tiket anda'))}</small></span>`;
    } else {
      const n = cartCount();
      const seat = state.seatLabel || state.seat;
      html = `<span class="bi-ico cart">${ICO.cart}${n ? `<em class="bi-n">${n}</em>` : ''}</span><span class="bi-txt"><b>${n ? rm(cartTotal()) : esc(t('Troli kosong'))}</b><small>${esc(state.showing ? `${state.showing.hall_name} · ${seat}` : seat)}</small></span>`;
    }
    if (html === barKey) return;
    const bump = barKey && state.step !== 'seat' && barKey.replace(/<[^>]+>/g, '') !== html.replace(/<[^>]+>/g, '');
    barKey = html;
    $('barInfo').innerHTML = html;
    if (bump && !still) { $('barInfo').classList.remove('bump'); void $('barInfo').offsetWidth; $('barInfo').classList.add('bump'); }
  }

  $('halls').addEventListener('click', (e) => {
    const b = e.target.closest('[data-id]');
    if (!b) return;
    pickShowing(Number(b.dataset.id));
    $('seatBox').scrollIntoView({ behavior: 'smooth', block: 'center' });
  });
  $('seatRow').addEventListener('change', () => { seatHint(); updateSeatCta(); $('seatErr').hidden = true; drawPlan(); });
  $('seatNum').addEventListener('input', () => { updateSeatCta(); $('seatErr').hidden = true; drawPlan(); });
  $('seatTo').addEventListener('input', () => { updateSeatCta(); $('seatErr').hidden = true; drawPlan(); });

  function checkSeatLocally() {
    const r = state.showing.rows.find((x) => x.row === $('seatRow').value);
    const n = Number($('seatNum').value);
    const missing = r ? String(r.missing || '').split(',').map((x) => Number(x.trim())) : [];
    if (!r || !Number.isInteger(n) || n < r.from || n > r.to || missing.includes(n)) {
      $('seatErr').textContent = !r ? t('Pilih baris kerusi.') : missing.includes(n)
        ? t('Kerusi {seat} tiada dalam dewan ini. Sila semak tiket anda.', { seat: `${r.row}${n}` })
        : t('Baris {row} hanya ada kerusi {from} hingga {to}.', r);
      $('seatErr').hidden = false;
      return false;
    }
    const to = $('seatTo').value.trim();
    if (to && (Number(to) < r.from || Number(to) > r.to)) {
      $('seatErr').textContent = t('Baris {row} hanya ada kerusi {from} hingga {to}.', r);
      $('seatErr').hidden = false;
      return false;
    }
    if (rangeSeats().length > state.groupMax) {
      $('seatErr').textContent = t('Maksimum {n} kerusi untuk satu pesanan.', { n: state.groupMax });
      $('seatErr').hidden = false;
      return false;
    }
    return true;
  }

  // ---------- langkah 2 ----------
  async function loadMenu() {
    const data = await api('/api/public/menu');
    state.menu = data.items;
    state.cashLimit = data.cash_limit_cents;
    const cats = [...new Set(state.menu.map((m) => m.category))];
    state.category = state.category && cats.includes(state.category) ? state.category : cats[0];
    $('tabs').innerHTML = cats
      .map((c) => `<button role="tab" data-cat="${esc(c)}" class="${c === state.category ? 'on' : ''}" aria-selected="${c === state.category}">${esc(t(c))}</button>`)
      .join('');
    // Buang item yang sudah tiada (atau pilihannya sudah berubah) daripada troli.
    for (const [key, l] of [...state.cart]) {
      const m = state.menu.find((x) => x.code === l.code);
      if (!m || !m.options.every((g) => g.choices.includes(l.options[g.name]))) state.cart.delete(key);
    }
    renderItems();
  }

  function renderItems() {
    const list = state.menu.filter((m) => m.category === state.category);
    $('items').innerHTML = list.length
      ? list
          .map(itemCard)
          .join('')
      : `<div class="empty">${t('Tiada item dalam kategori ini.')}</div>`;
    updateMenuCta();
  }

  function itemCard(m, i) {
    const q = qtyOf(m.code);
    const desc = [m.size && `${t('Saiz')} ${m.size}`, SP.art.cleanDesc(m.description)].filter(Boolean).join(', ');
    const badges = SP.art.badges(m).map((b) => BADGE[b]()).join('');
    return `<div class="item pcard${q ? ' in' : ''}" style="--i:${i}">
      <div class="thumb" data-thumb="${esc(m.code)}" role="button" tabindex="0" aria-label="${esc(t('Besarkan gambar'))}: ${esc(m.name)}">${pic(m)}${badges ? `<div class="badges">${badges}</div>` : ''}${q ? `<span class="pc-q">${q}</span>` : ''}<span class="zoom-hint" aria-hidden="true"><svg viewBox="0 0 24 24"><g fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><circle cx="10.5" cy="10.5" r="6"/><path d="M15 15l5 5M10.5 8v5M8 10.5h5"/></g></svg></span></div>
      <div class="pc-body"><b>${esc(m.name)}</b><small>${esc(desc)}</small>
      ${m.allergens ? `<small>${t('Alahan')}: ${esc(m.allergens)}</small>` : ''}
      ${m.options.length ? `<small class="opts">${t('Pilih')} ${esc([...new Set(m.options.map((g) => groupLabel(g.name.replace(/^(.+?)\s+\d+$/, '$1')).toLowerCase()))].join(' & '))}</small>` : ''}</div>
      <div class="pc-foot"><span class="price">${rm(m.price_cents)}</span>
      <div class="qty${q ? ' has' : ''}">${q ? `<button data-dec="${esc(m.code)}" aria-label="${t('Kurang')} ${esc(m.name)}">−</button><span class="n">${q}</span>` : ''}
      <button class="plus" data-inc="${esc(m.code)}" aria-label="${t('Tambah')} ${esc(m.name)}">+</button></div></div></div>`;
  }

  // ---------- langkah 3: tambahan (add-on) ----------
  // Halaman "Nak tambah apa-apa lagi?": SEMUA item ala carte (apa-apa kategori selain set Combo/Bundle/Duo/Set/Pakej)
  // ditambah item yang admin tanda Add-on (Admin › Menu, contohnya satu combo), ikut susunan menu.
  // Item yang sudah dalam troli tetap ditunjuk (dengan kuantiti) supaya penonton boleh tambah/kurang di situ.
  const SET_CAT = /combo|bundle|duo|set\b|pakej|package|meal/i;
  function pickAddons() {
    const ok = (m) => m.available !== false;
    return state.menu.filter((m) => ok(m) && (m.addon || !SET_CAT.test(m.category || '')));
  }
  function renderAddons() {
    $('addonItems').innerHTML = state.addons.map(itemCard).join('');
    const lines = cartLines();
    $('addonCart').innerHTML = `<span class="small muted">${t('Dalam troli')}:</span> ${lines.map((l) => `<span class="ac-chip">${l.qty}× ${esc(l.m.name)}</span>`).join('')}`;
    const added = state.addons.some((m) => qtyOf(m.code) > 0);
    $('addonSkip').hidden = added;
    $('ctaL').textContent = t('Teruskan');
    $('ctaR').textContent = '';
    $('cta').disabled = !cartCount();
    paintBar();
  }

  // Animasi: gambar item terbang masuk ke butang troli, kemudian butang melantun.
  function flyToCart(fromEl) {
    const cta = $('cta');
    const bump = () => { cta.classList.remove('bump'); void cta.offsetWidth; cta.classList.add('bump'); };
    if (still || !fromEl || !fromEl.animate) return bump();
    const a = fromEl.getBoundingClientRect();
    const b = cta.getBoundingClientRect();
    const ghost = fromEl.cloneNode(true);
    ghost.className = 'fly';
    Object.assign(ghost.style, { left: `${a.left}px`, top: `${a.top}px`, width: `${a.width}px`, height: `${a.height}px` });
    document.body.appendChild(ghost);
    const dx = b.left + 36 - a.left - a.width / 2;
    const dy = b.top + b.height / 2 - a.top - a.height / 2;
    ghost.animate([
      { transform: 'translate(0,0) scale(1) rotate(0)', opacity: 1 },
      { transform: `translate(${dx * 0.45}px, ${Math.min(dy * 0.2, -40)}px) scale(.8) rotate(-12deg)`, opacity: 1, offset: 0.45 },
      { transform: `translate(${dx}px, ${dy}px) scale(.25) rotate(8deg)`, opacity: 0.6 },
    ], { duration: 650, easing: 'cubic-bezier(.4,0,.2,1)' }).onfinish = () => { ghost.remove(); bump(); };
  }

  const qtyOf = (code) => [...state.cart.values()].filter((l) => l.code === code).reduce((a, l) => a + l.qty, 0);
  const lineKey = (code, options) => [code, ...Object.keys(options).sort().map((k) => `${k}=${options[k]}`)].join('|');

  function addToCart(code, options = {}) {
    const key = lineKey(code, options);
    const cur = state.cart.get(key);
    if (qtyOf(code) >= 20) return;
    state.cart.set(key, { code, options, qty: (cur ? cur.qty : 0) + 1 });
    sendPicking();
    saveDraft();
  }

  // Kurangkan item: untuk item berpilihan, kurangkan yang terakhir ditambah.
  function removeFromCart(code) {
    const key = [...state.cart.keys()].reverse().find((k) => state.cart.get(k).code === code);
    if (!key) return;
    const l = state.cart.get(key);
    if (l.qty > 1) l.qty--; else state.cart.delete(key);
    sendPicking();
    saveDraft();
  }

  function cartLines() {
    return [...state.cart.values()]
      .map((l) => {
        const m = state.menu.find((x) => x.code === l.code);
        return m && { m, qty: l.qty, options: l.options, label: m.options.map((g) => l.options[g.name]).join(', ') };
      })
      .filter(Boolean);
  }

  // ---------- panel pilihan ----------
  let sheetItem = null;
  let sheetPick = {};
  function openSheet(m) {
    sheetItem = m;
    sheetPick = {};
    $('optArt').innerHTML = pic(m);
    $('optTitle').textContent = m.name;
    $('optPrice').textContent = rm(m.price_cents);
    $('optGroups').innerHTML = m.options
      .map((g, gi) => `<div class="label">${esc(groupLabel(g.name))}</div><div class="choices" data-g="${gi}">${g.choices
        .map((c, ci) => `<button data-c="${ci}" aria-pressed="false">${esc(c)}</button>`).join('')}</div>`)
      .join('');
    $('optAdd').disabled = true;
    $('optSheet').hidden = false;
  }
  function closeSheet() { $('optSheet').hidden = true; sheetItem = null; }
  $('optGroups').addEventListener('click', (e) => {
    const b = e.target.closest('[data-c]');
    if (!b) return;
    const box = b.parentElement;
    const g = sheetItem.options[Number(box.dataset.g)];
    sheetPick[g.name] = g.choices[Number(b.dataset.c)];
    [...box.children].forEach((x) => { x.classList.toggle('on', x === b); x.setAttribute('aria-pressed', x === b); });
    $('optAdd').disabled = !sheetItem.options.every((x) => sheetPick[x.name]);
  });
  $('optAdd').addEventListener('click', () => {
    const code = sheetItem.code;
    addToCart(code, { ...sheetPick });
    closeSheet();
    if (state.step === 'addon') renderAddons(); else renderItems();
    flyToCart(thumbOf(code));
  });
  $('optCancel').addEventListener('click', closeSheet);
  $('optSheet').addEventListener('click', (e) => { if (e.target === $('optSheet')) closeSheet(); });
  const cartTotal = () => cartLines().reduce((a, l) => a + l.m.price_cents * l.qty, 0);
  const cartCount = () => cartLines().reduce((a, l) => a + l.qty, 0);

  function updateMenuCta() {
    if (state.step !== 'menu') return;
    const n = cartCount();
    $('ctaL').textContent = n ? t('Teruskan') : t('Pilih item');
    $('ctaR').textContent = '';
    $('cta').disabled = !n;
    paintBar();
  }

  $('tabs').addEventListener('click', (e) => {
    const b = e.target.closest('[data-cat]');
    if (!b) return;
    state.category = b.dataset.cat;
    $('items').classList.remove('calm');
    [...$('tabs').children].forEach((x) => { x.classList.toggle('on', x === b); x.setAttribute('aria-selected', x === b); });
    renderItems();
  });
  // ---------- besarkan gambar menu (ketik gambar) ----------
  let zoomEl = null;
  function closeZoom() {
    if (!zoomEl) return;
    const el = zoomEl; zoomEl = null;
    el.classList.remove('on');
    document.removeEventListener('keydown', zoomKey);
    setTimeout(() => el.remove(), 220);
  }
  const zoomKey = (e) => { if (e.key === 'Escape') closeZoom(); };
  function openZoom(code) {
    const m = state.menu.find((x) => x.code === code) || (state.addons || []).find((x) => x.code === code);
    if (!m) return;
    closeZoom();
    const desc = [m.size && `${t('Saiz')} ${m.size}`, SP.art.cleanDesc(m.description)].filter(Boolean).join(', ');
    const el = document.createElement('div');
    el.className = 'zoom';
    el.setAttribute('role', 'dialog');
    el.setAttribute('aria-modal', 'true');
    el.setAttribute('aria-label', m.name);
    el.innerHTML = `<button class="zoom-x" type="button" aria-label="${esc(t('Tutup'))}">✕</button>
      <figure class="zoom-card">
        <div class="zoom-img${m.photo ? '' : ' art'}">${m.photo ? `<img src="${esc(m.photo)}" alt="${esc(m.name)}">` : SP.art.food(m)}</div>
        <figcaption><b>${esc(m.name)}</b>${desc ? `<small>${esc(desc)}</small>` : ''}
          <div class="zoom-foot"><span class="price">${rm(m.price_cents)}</span><button class="btn primary" type="button" data-zadd="${esc(m.code)}">+ ${esc(t('Tambah'))}</button></div>
          <p class="illus-note">${esc(t('Gambar hanya untuk tujuan ilustrasi.'))}</p></figcaption>
      </figure>`;
    el.addEventListener('click', (e) => {
      const add = e.target.closest('[data-zadd]');
      if (add) {
        closeZoom();
        const b = document.querySelector(`#${state.step === 'addon' ? 'addonItems' : 'items'} [data-inc="${CSS.escape(add.dataset.zadd)}"]`);
        if (b) b.click();
        return;
      }
      // Ketik gambar foto: besarkan lagi (2x) / kecilkan semula.
      const img = e.target.closest('.zoom-img img');
      if (img) {
        const r = img.getBoundingClientRect();
        img.style.transformOrigin = `${((e.clientX - r.left) / r.width) * 100}% ${((e.clientY - r.top) / r.height) * 100}%`;
        img.classList.toggle('z2');
        return;
      }
      if (!e.target.closest('.zoom-card figcaption')) closeZoom();
    });
    document.body.appendChild(el);
    zoomEl = el;
    document.addEventListener('keydown', zoomKey);
    requestAnimationFrame(() => el.classList.add('on'));
    el.querySelector('.zoom-x').focus({ preventScroll: true });
  }

  const onItemsClick = (e) => {
    const th = e.target.closest('[data-thumb]');
    if (th && !e.target.closest('[data-inc],[data-dec]')) return openZoom(th.dataset.thumb);
    const inc = e.target.closest('[data-inc]');
    const dec = e.target.closest('[data-dec]');
    if (inc) {
      const m = state.menu.find((x) => x.code === inc.dataset.inc);
      if (m && m.options.length) return openSheet(m);
      addToCart(inc.dataset.inc);
    }
    if (dec) removeFromCart(dec.dataset.dec);
    if (inc || dec) {
      const y = window.scrollY;
      $('items').classList.add('calm'); // tiada animasi masuk bila hanya kuantiti berubah
      $('addonItems').classList.add('calm');
      if (state.step === 'addon') renderAddons(); else renderItems();
      window.scrollTo(0, y);
      if (inc) flyToCart(thumbOf(inc.dataset.inc));
    }
  };
  $('items').addEventListener('click', onItemsClick);
  $('addonItems').addEventListener('click', onItemsClick);
  const onThumbKey = (e) => { const th = e.target.closest('[data-thumb]'); if (th && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); openZoom(th.dataset.thumb); } };
  $('items').addEventListener('keydown', onThumbKey);
  $('addonItems').addEventListener('keydown', onThumbKey);
  const thumbOf = (code) => document.querySelector(`#${state.step === 'addon' ? 'addonItems' : 'items'} [data-thumb="${CSS.escape(code)}"]`);
  $('changeSeat').addEventListener('click', () => { if (ADD) cancelAdd(); else go('seat'); });
  // Tak jadi tambah / pesan lagi: beritahu candy bar (supaya crew tak tunggu), kemudian balik ke pesanan.
  let cancelling = false;
  function cancelAdd() {
    if (cancelling) return;
    if (state.cart.size && !confirm(t('Batal dan buang item yang dipilih?'))) return;
    cancelling = true;
    const back = () => { location.href = trackUrl(); };
    if (!sock || !sock.connected) { back(); return; }
    clearTimeout(pickTimer);
    const timer = setTimeout(back, 1200);
    sock.emit('picking:cancel', { order: { id: Number(ADD.id), t: ADD.t }, kind: ADD.kind, items: [...state.cart.values()].reduce((a, l) => a + l.qty, 0) }, () => { clearTimeout(timer); back(); });
  }
  $('addCancel').addEventListener('click', cancelAdd);

  // ---------- langkah 3 ----------
  // Nama diingat untuk pesanan seterusnya di telefon yang sama.
  { const nm = store.get('sp_name'); if (typeof nm === 'string') $('custName').value = nm; }
  function renderConfirm() {
    $('confirmSeat').textContent = IS_ADD
      ? t('Tambah ke pesanan {n} · {hall}, {seat}', { n: `#${ADD.order.number}`, hall: state.showing.hall_name, seat: state.seatLabel || state.seat })
      : AGAIN ? `🍿 ${t('Pesan lagi ke {hall}, {seat}', { hall: state.showing.hall_name, seat: state.seatLabel || state.seat })}` : t('Hantar ke {hall}, {seat}', { hall: state.showing.hall_name, seat: state.seatLabel || state.seat });
    const nm = IS_ADD ? (ADD.order.customer_name || '') : $('custName').value.trim();
    $('coWhere').innerHTML = `<div><small>${esc(t('Dewan'))}</small><b>${esc(state.showing.hall_name)}</b></div><div><small>${esc(t('Kerusi'))}</small><b class="gold">${esc(state.seatLabel || state.seat)}</b></div>${nm ? `<div><small>${esc(t('Nama'))}</small><b>${esc(nm)}</b></div>` : ''}${IS_ADD ? `<div><small>${esc(t('Pesanan'))}</small><b>#${esc(ADD.order.number)}</b></div>` : ''}`;
    const lines = cartLines();
    $('summary').innerHTML =
      lines.map((l) => `<div class="line"><span class="row" style="gap:10px;align-items:flex-start"><span class="thumb xs">${pic(l.m)}</span><span>${l.qty}× ${esc(l.m.name)}${l.m.size ? ` ${esc(l.m.size)}` : ''}${l.label ? `<small class="opts">${esc(l.label)}</small>` : ''}</span></span><span class="nowrap">${rm(l.m.price_cents * l.qty)}</span></div>`).join('') +
      `<div class="line tot"><span>${t('Jumlah')}</span><span class="nowrap">${rm(cartTotal())}</span></div>`;
    const cashOk = !state.cashLimit || cartTotal() <= state.cashLimit; // 0 = tiada had tunai
    const cashBtn = document.querySelector('[data-pay="cash"]');
    cashBtn.disabled = !cashOk;
    $('cashNote').textContent = cashOk ? t('Sediakan duit kecil jika boleh') : t('Tunai hanya untuk pesanan sehingga {amt}', { amt: rm(state.cashLimit) });
    if (!cashOk && state.pay === 'cash') setPay('qr');
    $('ctaL').textContent = t('Hantar pesanan');
    $('ctaR').textContent = '';
    $('cta').disabled = state.sending;
    paintBar();
    if (IS_ADD) {
      // Bayar sekali dengan pesanan asal, cara bayar yang sama.
      const o = ADD.order;
      const total = o.total_cents + cartTotal();
      const cashOver = o.payment_method === 'cash' && state.cashLimit > 0 && total > state.cashLimit;
      $('addPayNote').textContent = t('Jumlah baru {amt} ({pay}). Bayar sekali kepada runner bila semua sampai.', { amt: rm(total), pay: o.payment_method === 'qr' ? 'DuitNow QR' : t('Tunai') });
      $('ctaL').textContent = t('Tambah item');
      $('ctaR').textContent = '';
      $('orderErr').textContent = cashOver ? t('Tunai hanya untuk pesanan sehingga {amt}', { amt: rm(state.cashLimit) }) : '';
      $('orderErr').hidden = !cashOver;
      $('cta').disabled = state.sending || cashOver;
    }
  }

  $('note').addEventListener('input', () => saveDraft());
  $('custName').addEventListener('input', () => { if (state.step === 'confirm' && !IS_ADD) renderConfirm(); });
  function setPay(p) {
    state.pay = p;
    document.querySelectorAll('[data-pay]').forEach((b) => {
      b.classList.toggle('on', b.dataset.pay === p);
      b.setAttribute('aria-pressed', b.dataset.pay === p);
    });
  }
  $('payOpts').addEventListener('click', (e) => {
    const b = e.target.closest('[data-pay]');
    if (b && !b.disabled) { setPay(b.dataset.pay); saveDraft(); }
  });
  $('backToMenu').addEventListener('click', () => (state.addons && state.addons.length ? go('addon') : go('menu')));

  async function submit() {
    state.sending = true;
    $('cta').disabled = true;
    $('cta').classList.add('sending');
    $('orderErr').hidden = true;
    try {
      if (IS_ADD) {
        await api(`/api/public/orders/${encodeURIComponent(ADD.id)}/add`, {
          method: 'POST',
          body: { t: ADD.t, items: cartLines().map((l) => ({ code: l.m.code, qty: l.qty, options: l.options })) },
        });
        location.href = trackUrl('&added=1');
        return;
      }
      const out = await api('/api/public/orders', {
        method: 'POST',
        body: {
          showingId: state.showing.id,
          seat: state.seat,
          seats: state.seats.length > 1 ? state.seats : undefined,
          parent: AGAIN ? { id: Number(ADD.id), t: ADD.t } : undefined,
          items: cartLines().map((l) => ({ code: l.m.code, qty: l.qty, options: l.options })),
          payment: state.pay,
          note: $('note').value,
          name: $('custName').value.trim(),
        },
      });
      store.set('sp_last_order', { id: out.id, t: out.token, at: Date.now() });
      clearDraft();
      location.href = `/pesanan?id=${out.id}&t=${encodeURIComponent(out.token)}`;
    } catch (e) {
      $('orderErr').textContent = e.message;
      $('orderErr').hidden = false;
      state.sending = false;
      $('cta').disabled = false;
      $('cta').classList.remove('sending');
      // Item habis atau kerusi salah: muat semula supaya penonton nampak keadaan terkini.
      const code = e.data && e.data.code;
      if (code === 'sold_out') loadMenu().catch(() => {});
      if (code === 'add_state' || code === 'add_limit') setTimeout(() => { location.href = trackUrl(); }, 2200);
      if (code === 'scan_required') { saveDraftNow(); scanGate(true); }
      if (['seat_format', 'seat_row', 'seat_number', 'closed', 'showing'].includes(code)) setTimeout(() => go('seat'), 1800);
    }
  }

  // ---------- amaran pesanan hampir tutup ----------
  // Tayangan yang dipilih: 10 minit terakhir sebelum pesanan ditutup, tunjuk kiraan; selepas tutup, beritahu.
  const CLOSING_MIN = 10;
  function paintClosing() {
    const box = $('closing');
    const s = state.showing;
    if (!s || !s.cutoff) { box.hidden = true; return; }
    const left = s.cutoff - Date.now();
    if (left > CLOSING_MIN * 60000) { box.hidden = true; return; }
    box.hidden = false;
    box.classList.toggle('shut', left <= 0);
    const mins = Math.ceil(left / 60000);
    box.innerHTML = left <= 0
      ? `⛔ <b>${esc(t('Pesanan untuk {hall} sudah ditutup.', { hall: s.hall_name }))}</b>`
      : `<span class="cl-ico" aria-hidden="true">⏰</span><span><b>${esc(mins <= 1 ? t('Pesanan tutup kurang 1 minit lagi!') : t('Pesanan tutup dalam {n} minit', { n: mins }))}</b><small>${esc(t('Hantar pesanan anda sebelum {time}.', { time: SP.clock(s.cutoff) }))}</small></span>`;
  }
  setInterval(paintClosing, 10000);

  // ---------- navigasi ----------
  // Penunjuk langkah: 1 Dewan & Kerusi, 2 Menu (termasuk tambahan), 3 Pembayaran, 4 Jejak (halaman pesanan).
  function paintStepper() {
    const cur = { seat: 0, menu: 1, addon: 1, confirm: 2 }[state.step] || 0;
    document.querySelectorAll('#stepper li').forEach((li) => {
      const n = Number(li.dataset.st);
      li.className = n < cur ? 'done' : n === cur ? 'now' : '';
      if (n === cur) li.setAttribute('aria-current', 'step'); else li.removeAttribute('aria-current');
    });
  }
  const SKEL = (n) => Array.from({ length: n }, () => '<div class="pcard sk"><div class="thumb"></div><div class="pc-body"><b></b><small></small></div></div>').join('');
  async function go(step) {
    state.step = step;
    paintStepper();
    document.body.dataset.step = step;
    $('stepSeat').hidden = step !== 'seat';
    $('stepMenu').hidden = step !== 'menu';
    $('stepConfirm').hidden = step !== 'confirm';
    $('stepAddon').hidden = step !== 'addon';
    $('items').classList.remove('calm');
    $('addonItems').classList.remove('calm');
    const shown = { seat: 'stepSeat', menu: 'stepMenu', addon: 'stepAddon', confirm: 'stepConfirm' }[step];
    $(shown).classList.remove('enter'); void $(shown).offsetWidth; $(shown).classList.add('enter');
    window.scrollTo(0, 0);
    if (step === 'seat') { await loadShowings(); updateSeatCta(); }
    if (step === 'menu') {
      $('changeSeat').textContent = IS_ADD
        ? `➕ ${t('Tambah ke pesanan {n}', { n: `#${ADD.order.number}` })} · ${state.seatLabel || state.seat} ✕`
        : AGAIN ? `🍿 ${t('Pesan lagi')} · ${state.showing.hall_name}, ${state.seatLabel || state.seat} ✕` : `${state.showing.hall_name}, ${state.seatLabel || state.seat} ✎`;
      $('items').innerHTML = `<div class="pop-loader" role="status"><span class="pl-bucket" aria-hidden="true">${SP.POPCORN}<i></i><i></i><i></i></span><span>${esc(t('Memuatkan menu…'))}</span></div>${SKEL(4)}`;
      updateMenuCta();
      try { await loadMenu(); } catch (e) { $('items').innerHTML = `<div class="error">${esc(e.message)}</div>`; }
    }
    if (step === 'addon') renderAddons();
    if (step === 'confirm') renderConfirm();
    sendPicking();
    if (step !== 'seat') saveDraft();
  }
  // Dari menu: ke halaman tambahan jika ada cadangan, selain itu terus ke sahkan.
  function afterMenu() {
    state.addons = pickAddons();
    go(state.addons.length ? 'addon' : 'confirm');
  }
  $('addonBack').addEventListener('click', () => go('menu'));
  $('addonSkip').addEventListener('click', () => go('confirm'));

  $('cta').addEventListener('click', () => {
    if (state.step === 'seat') {
      if (sortRange()) drawPlan();
      if (!checkSeatLocally()) return;
      state.seat = seatValue();
      state.seats = rangeSeats();
      state.seatLabel = labelOf(state.seats) || state.seat;
      store.set('sp_seat', { showingId: state.showing.id, seat: state.seat, to: $('seatTo').value.trim() });
      go('menu');
    } else if (state.step === 'menu') afterMenu();
    else if (state.step === 'addon') go('confirm');
    else if (state.step === 'confirm' && !state.sending) openOk();
  });

  // ---------- pengesahan terakhir ----------
  function openOk() {
    $('okHall').textContent = state.showing.hall_name;
    $('okSeat').textContent = state.seatLabel || state.seat;
    $('okItems').innerHTML = cartLines().map((l) => `<li><span>${l.qty}× ${esc(l.m.name)}${l.m.size ? ` ${esc(l.m.size)}` : ''}${l.label ? `<small class="opts">${esc(l.label)}</small>` : ''}</span><span class="nowrap">${rm(l.m.price_cents * l.qty)}</span></li>`).join('');
    $('okPay').textContent = `${t('Jumlah')} · ${state.pay === 'qr' ? 'DuitNow QR' : t('Tunai')} ${t('bila sampai')}`;
    $('okTotal').textContent = rm(cartTotal());
    if (IS_ADD) {
      $('okPay').textContent = t('Tambahan');
      $('okTotal').textContent = `+${rm(cartTotal())}`;
      $('okName').hidden = !ADD.order.customer_name;
      $('okName').textContent = ADD.order.customer_name ? t('Untuk {name}', { name: ADD.order.customer_name }) : '';
      $('okNote').hidden = true;
      $('okSheet').hidden = false;
      $('okGoAdd').disabled = false;
      $('okGoAdd').focus();
      return;
    }
    const nm = $('custName').value.trim();
    $('okName').hidden = !nm;
    $('okName').textContent = nm ? t('Untuk {name}', { name: nm }) : '';
    store.set('sp_name', nm);
    const note = $('note').value.trim();
    $('okNote').hidden = !note;
    $('okNote').textContent = note ? `${t('Nota')}: ${note}` : '';
    $('okSheet').hidden = false;
    $('okGo').disabled = false;
    $('okGo').focus();
  }
  const closeOk = () => { $('okSheet').hidden = true; };
  $('okBack').addEventListener('click', closeOk);
  $('okSheet').addEventListener('click', (e) => { if (e.target === $('okSheet')) closeOk(); });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !$('okSheet').hidden) closeOk(); });
  $('okGo').addEventListener('click', async () => {
    if (state.sending) return;
    $('okGo').disabled = true;
    closeOk();
    await submit();
  });
  $('okGoAdd').addEventListener('click', async () => {
    if (state.sending) return;
    $('okGoAdd').disabled = true;
    closeOk();
    await submit();
  });

  // ---------- pas imbas QR ----------
  // Pesanan hanya dibenarkan untuk tempoh tertentu selepas imbas QR di panggung.
  function scanGate(kept, pass) {
    ['stepSeat', 'stepMenu', 'stepConfirm', 'stepAddon', 'stepper'].forEach((id) => { $(id).hidden = true; });
    // Tempoh pesan lagi selepas pesanan pertama sudah tamat (elak pesanan palsu): terangkan, dan beri pautan sejarah.
    const p = pass || SP.lastPass;
    const ended = !!(p && p.reorder_until && p.window_minutes);
    $('scanWhy').hidden = !ended;
    if (ended) $('scanWhy').textContent = t('Masa {n} minit untuk pesan lagi sudah tamat. Imbas QR di panggung untuk pesan semula.', { n: p.window_minutes });
    const lo = store.get('sp_last_order');
    $('scanMine').hidden = !(lo && lo.id && lo.t);
    if (lo && lo.id) $('scanMine').href = `/pesanan?id=${encodeURIComponent(lo.id)}&t=${encodeURIComponent(lo.t)}`;
    $('okSheet').hidden = true;
    const d = readDraft();
    const n = d ? d.cart.reduce((a, [, l]) => a + (l.qty || 0), 0) : 0;
    $('scanKept').hidden = !n;
    if (n) $('scanKept').textContent = t('Troli anda ({n} item) disimpan. Imbas QR semula untuk sambung.', { n });
    $('bar').hidden = true;
    $('stepScan').hidden = false;
  }
  SP.scanGate = scanGate;

  // ---------- pengimbas QR dalam halaman ----------
  // Android Chrome guna BarcodeDetector terbina; iPhone Safari guna jsQR (dimuat bila perlu sahaja).
  let camStream = null;
  let camTimer = 0;
  let camBusy = false;
  const camCanvas = document.createElement('canvas');
  const camCtx = camCanvas.getContext('2d', { willReadFrequently: true });
  const loadJsQR = () => window.jsQR ? Promise.resolve() : new Promise((ok, no) => {
    const s = document.createElement('script');
    s.src = '/js/vendor/jsQR.js';
    s.onload = ok;
    s.onerror = () => no(new Error(t('Tiada sambungan internet. Sila cuba lagi.')));
    document.head.appendChild(s);
  });
  function camStop() {
    clearTimeout(camTimer);
    if (camStream) camStream.getTracks().forEach((tr) => tr.stop());
    camStream = null;
    $('camVideo').srcObject = null;
    $('cam').hidden = true;
    document.body.classList.remove('cam-on');
  }
  function camSay(msg, bad) {
    $('camHint').textContent = msg;
    $('camHint').classList.toggle('bad', !!bad);
  }
  // QR JustScan: alamat laman ini dengan kod ?k=. Lain-lain ditolak.
  function camHandle(text) {
    let u = null;
    try { u = new URL(String(text).trim()); } catch { /* bukan pautan */ }
    const host = (h) => h.replace(/^www\./, '');
    if (u && host(u.host) === host(location.host) && u.searchParams.get('k')) {
      camSay(t('QR dikesan. Membuka menu…'));
      $('cam').classList.add('ok');
      if (navigator.vibrate) navigator.vibrate(60);
      // Imbas semula dari "Pesan lagi" / "Tambah item": bawa pesanan asal bersama.
      if (ADD) { u.searchParams.set(ADD.kind, ADD.id); u.searchParams.set('t', ADD.t); }
      setTimeout(() => { camStop(); location.replace(u.pathname + u.search); }, 250);
      return true;
    }
    camSay(t('Ini bukan QR JustScan. Imbas QR pada poster atau kad di panggung.'), true);
    return false;
  }
  async function camTick(detector) {
    const v = $('camVideo');
    if (!camStream) return;
    if (!camBusy && v.readyState >= 2 && v.videoWidth) {
      camBusy = true;
      try {
        let found = null;
        if (detector) {
          const codes = await detector.detect(v);
          found = codes[0] && codes[0].rawValue;
        } else {
          // Kecilkan bingkai supaya laju di telefon lama; potong ke segi empat di tengah.
          const side = Math.min(v.videoWidth, v.videoHeight);
          const n = Math.min(720, side);
          camCanvas.width = n; camCanvas.height = n;
          camCtx.drawImage(v, (v.videoWidth - side) / 2, (v.videoHeight - side) / 2, side, side, 0, 0, n, n);
          const img = camCtx.getImageData(0, 0, n, n);
          const r = window.jsQR(img.data, n, n, { inversionAttempts: 'dontInvert' });
          found = r && r.data;
        }
        if (found && camHandle(found)) return;
      } catch { /* bingkai rosak, cuba lagi */ }
      camBusy = false;
    }
    camTimer = setTimeout(() => camTick(detector), 120);
  }
  async function camStart() {
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      toast(t('Telefon ini tidak benarkan kamera di pelayar. Guna aplikasi Kamera untuk imbas QR.'));
      return;
    }
    $('cam').hidden = false;
    $('cam').classList.remove('ok');
    document.body.classList.add('cam-on');
    camSay(t('Halakan ke QR pada poster atau kad di panggung'));
    try {
      let detector = null;
      if ('BarcodeDetector' in window) {
        try {
          const fm = await window.BarcodeDetector.getSupportedFormats();
          if (fm.includes('qr_code')) detector = new window.BarcodeDetector({ formats: ['qr_code'] });
        } catch { detector = null; }
      }
      const [stream] = await Promise.all([
        navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 }, height: { ideal: 720 } }, audio: false }),
        detector ? null : loadJsQR(),
      ]);
      if ($('cam').hidden) { stream.getTracks().forEach((tr) => tr.stop()); return; }
      camStream = stream;
      $('camVideo').srcObject = stream;
      await $('camVideo').play().catch(() => {});
      camBusy = false;
      camTick(detector);
    } catch (e) {
      const denied = e && (e.name === 'NotAllowedError' || e.name === 'SecurityError');
      camStop();
      toast(denied
        ? t('Kamera tidak dibenarkan. Benarkan kamera untuk laman ini dalam tetapan pelayar, atau guna aplikasi Kamera.')
        : (e && e.message && !e.name) ? e.message : t('Kamera tidak dapat dibuka. Guna aplikasi Kamera untuk imbas QR.'));
    }
  }
  $('camBtn').addEventListener('click', camStart);
  $('camClose').addEventListener('click', camStop);
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !$('cam').hidden) camStop(); });
  document.addEventListener('visibilitychange', () => { if (document.hidden && camStream) camStop(); });
  // Mod tambah / pesan lagi: terus ke menu (token pesanan sudah membuktikan pemilik; tiada imbas QR diperlukan).
  if (ADD) {
    // Tempoh pesan lagi tamat: terus minta imbas QR semula (pesanan asal dibawa selepas imbas).
    Promise.all([api(`/api/public/orders/${encodeURIComponent(ADD.id)}?t=${encodeURIComponent(ADD.t)}`), api('/api/public/pass').catch(() => null)]).then(([o, p]) => {
      if (p) SP.lastPass = p;
      if (p && !p.ok) { scanGate(false, p); return; }
      if (AGAIN && !o.can_reorder && !o.can_add) {
        toast(t('Pesanan ini tidak boleh diulang.'));
        setTimeout(() => { location.href = trackUrl(); }, 2200);
        return;
      }
      if (AGAIN && !$('custName').value && o.customer_name) $('custName').value = o.customer_name;
      if (IS_ADD && !o.can_add) {
        toast(t('Pesanan ini sudah siap atau sedang dihantar. Buat pesanan baru selepas ia sampai.'));
        setTimeout(() => { location.href = trackUrl(); }, 2200);
        return;
      }
      ADD.order = o;
      $('addCancelTxt').textContent = IS_ADD ? `➕ ${t('Tambah ke pesanan {n}', { n: `#${o.number}` })}` : `🔁 ${t('Pesan lagi')} · #${o.number}`;
      $('addCancel').textContent = IS_ADD ? t('✕ Tak jadi tambah') : t('✕ Tak jadi');
      $('addCancelBar').hidden = false;
      state.showing = { id: null, hall_name: o.hall_name };
      state.seat = o.seat;
      state.seatLabel = o.seat_label || o.seat;
      go('menu');
    }).catch((e) => toast(e.message));
    return;
  }
  // ---------- karusel promosi ----------
  async function initPromo() {
    const [pr, menu] = await Promise.all([api('/api/public/promos').catch(() => ({})), api('/api/public/menu').then((d) => d.items).catch(() => [])]);
    // Admin › Promosi: gambar (ikut susunan), slaid menu paling laris dan slaid info (teks boleh diubah).
    const P = Array.isArray(pr) ? { images: pr, hot: true, info: true, text: {} } : { images: [], hot: true, info: true, text: {}, ...pr };
    const imgs = P.images || [];
    let hot = [];
    if (P.hot) {
      hot = menu.filter((m) => m.photo && SP.art.badges(m).includes('hot')).slice(0, 2);
      if (!hot.length) hot = menu.filter((m) => m.photo).slice(0, 1);
    }
    const tx = (P.text && (P.text[SP.LANG] || (SP.LANG !== 'ms' ? null : P.text.ms))) || {};
    const slides = [
      ...imgs.map((u) => `<figure class="ps ps-img"><img class="ps-bg" src="${esc(u)}" alt="" aria-hidden="true"><img class="ps-fg" src="${esc(u)}" alt="${esc(t('Promosi'))}" loading="lazy"></figure>`),
      ...hot.map((m) => `<figure class="ps ps-item"><figcaption><span class="badge hot">${esc(t('Paling laris'))}</span><b>${esc(m.name)}</b><span class="ps-price">${rm(m.price_cents)}</span><small>${esc(t('Pilih kerusi dahulu, kemudian tambah dari menu.'))}</small></figcaption><img src="${esc(m.photo)}" alt="" loading="lazy"></figure>`),
      ...(P.info ? [`<figure class="ps ps-info"><figcaption><b>${esc(tx.title || t('Pesan dari kerusi anda'))}</b><small>${esc(tx.sub || t('Kami hantar ke kerusi. Bayar bila makanan sampai.'))}</small><span class="ps-pays"><span>DuitNow QR</span><span>${esc(t('Tunai'))}</span></span></figcaption><span class="ps-pop">${SP.POPCORN}</span></figure>`] : []),
    ];
    if (!slides.length) return;
    const box = $('promo');
    const track = $('promoTrack');
    track.innerHTML = slides.join('');
    $('promoDots').innerHTML = slides.map((_, i) => `<button type="button" role="tab" aria-label="${i + 1}" aria-selected="${i === 0}"></button>`).join('');
    box.hidden = false;
    let idx = 0;
    let hold = 0;
    const dots = [...$('promoDots').children];
    const show = (i, smooth = true) => { idx = (i + slides.length) % slides.length; track.scrollTo({ left: idx * track.clientWidth, behavior: smooth && !still ? 'smooth' : 'auto' }); };
    const mark = () => { const i = Math.round(track.scrollLeft / Math.max(1, track.clientWidth)); if (i !== idx || !dots[i].classList.contains('on')) { idx = i; dots.forEach((d, k) => { d.classList.toggle('on', k === i); d.setAttribute('aria-selected', k === i); }); } };
    dots[0].classList.add('on');
    let raf = 0;
    track.addEventListener('scroll', () => { cancelAnimationFrame(raf); raf = requestAnimationFrame(mark); }, { passive: true });
    $('promoDots').addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) { hold = Date.now(); show(dots.indexOf(b)); } });
    ['pointerdown', 'touchstart', 'wheel'].forEach((ev) => track.addEventListener(ev, () => { hold = Date.now(); }, { passive: true }));
    // Bergerak sendiri setiap 5 saat (berhenti 8 saat selepas disentuh; tiada auto untuk "Kurangkan Gerakan").
    if (!still && slides.length > 1) setInterval(() => { if (document.hidden || state.step !== 'seat' || Date.now() - hold < 8000) return; show(idx + 1); }, 5000);
  }

  api('/api/public/pass').then(async (p) => {
    SP.lastPass = p;
    if (!p.ok) return scanGate(false, p);
    initPromo().catch(() => {});
    if (p.expires_at) {
      const hm = new Date(p.expires_at - (p.now ? p.now - Date.now() : 0)).toLocaleTimeString(SP.LANG === 'en' ? 'en-MY' : 'ms-MY', { hour: 'numeric', minute: '2-digit' });
      $('passNote').textContent = p.reorder_until
        ? t('Boleh pesan lagi sehingga {time} ({n} minit selepas pesanan pertama). Selepas itu, imbas QR sekali lagi.', { time: hm, n: p.window_minutes })
        : t('Boleh pesan sehingga {time}. Selepas itu, imbas QR sekali lagi.', { time: hm });
      $('passNote').hidden = !!state.closed;
    }
    if (!(await resumeDraft())) go('seat');
  }).catch(() => go('seat'));

  // Sambung draf: dewan masih dibuka dan kerusi sama -> terus ke menu (atau pembayaran) dengan troli lama.
  async function resumeDraft() {
    const d = !ADD && readDraft();
    if (!d) return false;
    try {
      await go('seat');
      const s = state.showings.find((x) => x.id === d.showingId);
      if (!s) { store.del(DRAFT_KEY); return true; }
      if (!state.showing || state.showing.id !== s.id) pickShowing(s.id);
      state.seat = d.seat;
      state.seats = Array.isArray(d.seats) ? d.seats : [];
      state.seatLabel = d.seatLabel || d.seat;
      state.cart = new Map(d.cart.filter((e) => Array.isArray(e) && e[1] && e[1].code));
      if (d.category) state.category = d.category;
      if (d.pay === 'qr' || d.pay === 'cash') setPay(d.pay);
      if (typeof d.note === 'string') $('note').value = d.note;
      if (!state.cart.size && d.step === 'menu') { await go('menu'); return true; }
      if (!state.cart.size) return true;
      await go('menu');
      if (d.step === 'confirm' || d.step === 'addon') {
        if (state.cart.size) { state.addons = pickAddons(); await go(d.step === 'addon' && state.addons.length ? 'addon' : 'confirm'); }
      }
      const n = [...state.cart.values()].reduce((a, l) => a + l.qty, 0);
      if (n) toast(t('Troli anda dipulihkan ({n} item)', { n }));
      return true;
    } catch { return false; }
  }

  // Denyut pas QR: selagi halaman terbuka & kelihatan, lanjutkan pas yang masih sah.
  let lastTouch = 0;
  function touchPass() {
    if (ADD || Date.now() - lastTouch < 50000 || document.hidden) return;
    lastTouch = Date.now();
    api('/api/public/pass/touch', { method: 'POST', body: {} }).then((p) => {
      if (p) SP.lastPass = p;
      if (p && p.required && !p.ok && state.step !== 'seat' && state.cart.size) { saveDraftNow(); scanGate(true); }
    }).catch(() => {});
  }
  setInterval(touchPass, 60000);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) { lastTouch = 0; touchPass(); } });
  ['click', 'touchstart'].forEach((ev) => document.addEventListener(ev, () => touchPass(), { passive: true }));
})();
