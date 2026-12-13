(function () {
  const { esc, rm, clock, api, PAY_LABEL, t } = window.SP;
  const $ = (id) => document.getElementById(id);
  $('logo').innerHTML = SP.POPCORN;

  const q = new URLSearchParams(location.search);
  const id = q.get('id');
  const tok = q.get('t');
  $('loadPop').insertAdjacentHTML('afterbegin', SP.POPCORN);
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;

  SP.popcornSky($('pops'));

  const STEPS = [
    { key: 'created', label: t('Pesanan diterima') },
    { key: 'preparing', label: t('Candy bar sedang sedia') },
    { key: 'on_the_way', label: t('Runner dalam perjalanan') },
    { key: 'delivered', label: t('Sampai di kerusi') },
  ];
  const STEP_OF = { new: 0, preparing: 1, ready: 2, on_the_way: 2, delivered: 3, cancelled: -1 };
  // Penjejak 4 peringkat (ikon): Diterima, Disediakan, Sedia dihantar (siap + dalam perjalanan), Sampai.
  const TRK = [
    { label: t('Pesanan diterima'), ico: '<path d="M7 3h10a2 2 0 0 1 2 2v16l-3-2-2 2-2-2-2 2-2-2-3 2V5a2 2 0 0 1 2-2z"/><path d="M9 8h6M9 12h6M9 16h3"/>' },
    { label: t('Sedang disediakan'), ico: '<path d="M4 11h16v2a7 7 0 0 1-7 7h-2a7 7 0 0 1-7-7z"/><path d="M9 7c0-1.5 1-2 1-3.5M13 7c0-1.5 1-2 1-3.5M2 11h20"/>' },
    { label: t('Sedia dihantar'), ico: '<circle cx="14" cy="5" r="2"/><path d="M8 21l3-6 3 2v4M11 15l1-5 4 2 3-1M12 10l-4 1-2 3"/>' },
    { label: t('Sampai'), ico: '<path d="M5 12.5l4.5 4.5L19 7.5"/>' },
  ];
  const TEXT = {
    new: t('Candy bar dah terima pesanan anda.'),
    preparing: t('Makanan anda sedang disediakan.'),
    ready: t('Pesanan siap. Runner akan ambil sebentar lagi.'),
    on_the_way: t('Runner sedang menuju ke kerusi anda.'),
    delivered: t('Terima kasih. Selamat menonton!'),
    cancelled: '',
  };

  // Watak crew kartun (dikongsi dengan skrin staff).
  const crew = SP.art.crew;

  // Gelembung "Sentuh saya!" atas crew supaya penonton tahu ada mesej dari crew.
  const TIP_W = () => Math.round(t('Sentuh saya!').length * 5.4 + 16);
  function tipBubble(dx, tail = 'down') {
    const w = TIP_W();
    const tl = tail === 'down' ? '<path d="M-3.5 -46.5 L0 -40.5 L3.5 -46.5 Z" fill="#ffcc33"/>' : '';
    return `<g class="crew-tip" aria-hidden="true"><g class="tip-in"><g class="tip-box" transform="translate(${dx} 0)"><rect y="-63" width="${w}" height="17" rx="8.5" fill="#ffcc33"/><text x="${w / 2}" y="-51.5" text-anchor="middle" font-size="9" font-weight="800" fill="#7d0d22">${esc(t('Sentuh saya!'))}</text></g>${tl}</g></g>`;
  }

  // Gelombang (cincin berdenyut) pada setiap kerusi kumpulan, bukan kerusi utama sahaja.
  // k: kedudukan dalam kumpulan, supaya gelombang bergerak dari kerusi ke kerusi (bukan serentak).
  const pingAt = (x, cy, r, k = 0, other = null) => {
    const d = ((k * 0.2) % 1.6).toFixed(2);
    const c = (dl) => `<circle r="${(r + 2).toFixed(1)}" fill="none" stroke="#ffcc33" stroke-width="2" style="animation-delay:${dl}s"/>`;
    return `<g class="seat-ping${other ? ' trip-ping' : ''}"${other ? ` data-t="${other}"` : ''} aria-hidden="true" transform="translate(${x.toFixed(1)} ${cy.toFixed(1)})">${c(d)}${c((+d + 0.8).toFixed(2))}</g>`;
  };

  // Kelipan kerusi menyala: SMIL (jalan di Safari iPhone walaupun animasi CSS pada SVG tidak). CSS
  // `opacity: 1 !important` menghentikannya bila sudah sampai (hijau/ungu) atau Kurangkan Gerakan.
  const BLINK = '<animate attributeName="opacity" values="1;.28;1" dur="1s" repeatCount="indefinite"/>';
  // Beberapa kerusi bersebelahan dalam satu baris (kumpulan / pesanan lain): satu bingkai bercahaya,
  // bukan bulatan gelombang bertindih.
  const frameAt = (x1, x2, y, h, other) => `<rect class="seat-frame${other ? ' trip-ping' : ''}"${other ? ` data-t="${other}"` : ''} aria-hidden="true" x="${(x1 - 2.5).toFixed(1)}" y="${(y - 2.5).toFixed(1)}" width="${(x2 - x1 + 5).toFixed(1)}" height="${(h + 5).toFixed(1)}" rx="${((h + 5) / 2).toFixed(1)}" fill="none" stroke="#ffcc33" stroke-width="1.8"><animate attributeName="stroke-opacity" values="1;.3;1" dur="1.2s" repeatCount="indefinite"/><animate attributeName="stroke-width" values="1.8;3.2;1.8" dur="1.2s" repeatCount="indefinite"/></rect>`;

  // Babak candy bar: mesin popcorn meletup, air sedang diisi, crew mencedok. Tiga keadaan: new, preparing, ready.
  function sceneSvg() {
    const kern = [-14, -8, -3, 3, 8, 13, -11, 10].map((dx, i) =>
      `<circle class="kern" cx="44" cy="32" r="${2.4 + (i % 3) * 0.4}" fill="${i % 2 ? '#ffe9a8' : '#ffd86b'}" style="--dx:${dx};animation-delay:${(i * 0.23).toFixed(2)}s"/>`).join('');
    let pile = '';
    for (let i = 0; i < 34; i++) {
      const x = 6 + ((i * 37) % 78);
      const y = 76 - (Math.sin(i * 1.7) + 1) * 3 - (i % 4 === 0 ? 4 : 0) + (x < 18 || x > 74 ? 3 : 0);
      pile += `<circle cx="${x}" cy="${y.toFixed(1)}" r="${3 + (i % 3) * 0.5}" fill="${['#ffd86b', '#ffe9a8', '#f6c14d'][i % 3]}"/>`;
    }
    const bulbs = Array.from({ length: 16 }, (_, i) => `<circle class="sbulb" cx="${10 + i * 20}" cy="${8 + (i % 2) * 2}" r="2.4" fill="#ffcc33" style="animation-delay:${(i % 4) * 0.35}s"/>`).join('');
    return `<svg viewBox="0 0 320 160" xmlns="http://www.w3.org/2000/svg">
      <defs>
        <linearGradient id="sWall" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#3a1220"/><stop offset="1" stop-color="#150a0e"/></linearGradient>
        <linearGradient id="sGlass" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff3c4" stop-opacity=".22"/><stop offset="1" stop-color="#ffcc33" stop-opacity=".1"/></linearGradient>
        <clipPath id="sCup"><path d="M261 96 L265 118 H279 L283 96 Z"/></clipPath>
      </defs>
      <rect width="320" height="160" fill="url(#sWall)"/>
      <path d="M0 4 Q80 14 160 6 T320 6" stroke="#2a1f24" stroke-width="1" fill="none"/>${bulbs}
      <g transform="translate(120 24)">
        <rect width="80" height="34" rx="5" fill="#0d0b0c" stroke="#ffcc33" stroke-opacity=".55"/>
        <text x="40" y="13.5" text-anchor="middle" font-size="8.5" font-weight="900" fill="#ffcc33" letter-spacing="1">CANDY BAR</text>
        <rect x="10" y="19" width="34" height="2.4" rx="1.2" fill="#f4f1f2" opacity=".5"/><rect x="54" y="19" width="16" height="2.4" rx="1.2" fill="#ffcc33" opacity=".6"/>
        <rect x="10" y="25" width="26" height="2.4" rx="1.2" fill="#f4f1f2" opacity=".5"/><rect x="54" y="25" width="16" height="2.4" rx="1.2" fill="#ffcc33" opacity=".6"/>
      </g>
      <g transform="translate(14 30)">
        <rect x="-2" y="0" width="92" height="17" rx="5" fill="#c21a3a"/>
        <text x="44" y="12" text-anchor="middle" font-size="9" font-weight="900" fill="#ffcc33" letter-spacing="1.2">POPCORN</text>
        <rect x="1" y="17" width="86" height="62" fill="url(#sGlass)" stroke="#f4f1f2" stroke-opacity=".55"/>
        <path d="M36 18 H52 V22 Q52 31 44 31 Q36 31 36 22 Z" fill="#a9aeb3"/><path d="M38 22 H50" stroke="#fff" stroke-opacity=".5"/>
        ${pile}${kern}
        <g class="steam" stroke="#fff" stroke-opacity=".5" stroke-width="2" fill="none" stroke-linecap="round"><path d="M30 14 q-4 -6 0 -12"/><path d="M58 14 q4 -6 0 -12"/></g>
        <rect x="-2" y="79" width="92" height="12" rx="2" fill="#7d0d22"/>
      </g>
      <g class="s-ready" transform="translate(188 0)">
        <rect x="0" y="113" width="44" height="5" rx="2.5" fill="#f4f1f2"/>
        <g transform="translate(2 78) scale(.5)">${SP.art.PARTS.bucket('caramel')}</g>
        <g transform="translate(22 82) scale(.42)">${SP.art.PARTS.cup('#c21a3a')}</g>
        <g fill="#ffcc33"><path class="spark" d="M4 70l1.6 4 4 1.6-4 1.6L4 81l-1.6-3.8-4-1.6 4-1.6z"/><path class="spark" style="animation-delay:.4s" d="M44 66l1.3 3.2 3.2 1.3-3.2 1.3L44 75l-1.3-3.2-3.2-1.3 3.2-1.3z"/></g>
      </g>
      <g class="s-new" transform="translate(196 92)">
        <rect x="0" y="12" width="36" height="20" rx="4" fill="#3a2a2f"/><rect x="5" y="12" width="26" height="3" fill="#0d0b0c"/>
        <g class="ticket"><rect x="8" y="-6" width="20" height="20" fill="#f4f1f2"/><path d="M11 -1h14M11 3h10M11 7h12" stroke="#7d0d22" stroke-width="1.4"/></g>
        <circle cx="30" cy="24" r="1.6" fill="#2fbf71"/>
      </g>
      <g transform="translate(236 24)">
        <rect width="72" height="56" rx="6" fill="#3a2a2f"/>
        <rect x="6" y="6" width="18" height="20" rx="3" fill="#c21a3a"/><rect x="27" y="6" width="18" height="20" rx="3" fill="#2fbf71"/><rect x="48" y="6" width="18" height="20" rx="3" fill="#f08a24"/>
        <rect x="30" y="56" width="12" height="6" rx="1.5" fill="#a9aeb3"/>
        <rect class="stream" x="34.8" y="62" width="2.4" height="30" fill="#5a2a14"/>
      </g>
      <path d="M261 96 L265 118 H279 L283 96 Z" fill="#f4f1f2" opacity=".14"/><g clip-path="url(#sCup)"><rect class="fillcup" x="259" y="96" width="26" height="22" fill="#5a2a14"/></g>
      <path d="M261 96 L265 118 H279 L283 96 Z" fill="none" stroke="#f4f1f2" stroke-width="2" stroke-linejoin="round"/><path d="M266 104 h12" stroke="#c21a3a" stroke-width="3"/>
      <g class="tap-crew"><rect x="130" y="70" width="60" height="85" fill="transparent"/><g transform="translate(160 150) scale(2.2)">${crew(false)}</g>
        <g transform="translate(${142 - TIP_W() * 1.3} 154) scale(1.3)">${tipBubble(0, 'none')}<path class="crew-tip" d="M${TIP_W()} -58 L${TIP_W() + 6} -54.5 L${TIP_W()} -51 Z" fill="#ffcc33"/></g></g>
      <g class="s-new"><g class="bubble"><circle cx="186" cy="66" r="9" fill="#ffcc33"/><text x="186" y="70.5" text-anchor="middle" font-size="13" font-weight="900" fill="#2a1300">!</text></g></g>
      <rect x="0" y="122" width="320" height="38" fill="#7d0d22"/>
      <rect x="0" y="118" width="320" height="6" fill="#3a2a2f"/>
      <path d="${Array.from({ length: 16 }, (_, i) => `M${10 + i * 20} 126 V160`).join(' ')}" stroke="#000" stroke-opacity=".18" stroke-width="5"/>
    </svg>`;
  }

  // Ilustrasi beranimasi ikut status.
  const HERO = {
    new: () => `<svg viewBox="0 0 60 72"><g class="ring"><path d="M30 10c-10 0-16 8-16 18v12l-5 8h42l-5-8V28c0-10-6-18-16-18z" fill="#ffcc33"/><rect x="27" y="5" width="6" height="7" rx="3" fill="#ffcc33"/><circle cx="30" cy="54" r="5" fill="#e9a91a"/><path d="M20 26c1-5 4-8 8-9" stroke="#fff" stroke-width="3" opacity=".5" fill="none" stroke-linecap="round"/></g></svg>`,
    preparing: () => SP.art.part('bucket', ['butter', true]),
    ready: () => `<svg viewBox="0 0 60 72"><g class="burst">${SP.art.PARTS.bucket('caramel')}</g><g fill="#ffcc33" class="burst" style="animation-delay:.2s"><path d="M6 14l2 5 5 2-5 2-2 5-2-5-5-2 5-2z"/><path d="M54 8l1.5 3.5 3.5 1.5-3.5 1.5L54 18l-1.5-3.5L49 13l3.5-1.5z"/></g></svg>`,
    on_the_way: () => `<svg viewBox="-14 -39 28 41">${crew('walk')}</svg>`,
    delivered: () => `<svg viewBox="0 0 60 72"><circle class="burst" cx="30" cy="36" r="26" fill="#2fbf71"/><path class="tick" d="M17 37l9 9 18-19" stroke="#fff" stroke-width="6" fill="none" stroke-linecap="round" stroke-linejoin="round"/></svg>`,
    cancelled: () => SP.popMascot('sad', 60),
  };
  // Bunyi notifikasi untuk pelanggan (masa tambahan, siap, dalam perjalanan, sampai).
  // Pelayar perlukan satu ketik dahulu; selepas itu bunyi dibenarkan sepanjang laman dibuka.
  let soundOn = SP.store.get('sp_csound') !== false;
  let soundOk = false;
  const paintBell = () => {
    const b = $('bell');
    b.hidden = false;
    b.classList.toggle('on', soundOn && soundOk);
    b.textContent = !soundOn ? t('🔕 Bunyi notifikasi: mati') : soundOk ? t('🔔 Bunyi notifikasi: hidup') : t('🔔 Ketik untuk hidupkan bunyi notifikasi');
  };
  const armSound = () => {
    if (!soundOn) return;
    SP.unlockAudio();
    SP.wakeAudio().then((ok) => { soundOk = ok; paintBell(); });
  };
  let lastChime = 0;
  const notify = (kind, buzz) => {
    // Status boleh lompat dua kali serentak (siap -> dalam perjalanan): jangan bunyi bertindih.
    if (Date.now() - lastChime < 2500 && kind !== 'done') return;
    lastChime = Date.now();
    try { if (navigator.vibrate && (!navigator.userActivation || navigator.userActivation.hasBeenActive)) navigator.vibrate(buzz); } catch { /* iPhone tidak bergetar */ }
    if (!soundOn) return;
    SP.wakeAudio().then((ok) => { soundOk = ok; paintBell(); if (ok) SP.chime(kind); });
  };
  ['pointerdown', 'touchstart', 'keydown'].forEach((ev) => document.addEventListener(ev, () => { if (soundOn && !soundOk) armSound(); }, { capture: true }));
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible' && soundOn) SP.wakeAudio().then((ok) => { soundOk = ok; paintBell(); });
  });
  $('bell').addEventListener('click', () => {
    if (soundOn && !soundOk) { armSound(); setTimeout(() => SP.chime('info'), 120); return; }
    soundOn = !soundOn;
    SP.store.set('sp_csound', soundOn);
    if (soundOn) { armSound(); setTimeout(() => SP.chime('info'), 120); }
    paintBell();
  });
  SP.wakeAudio().then((ok) => { soundOk = ok; paintBell(); });

  let heroStatus = '';
  let delaySeen; // masa tambahan terakhir yang sudah ditunjuk (undefined = belum muat)

  // Konfeti bila pesanan sampai (sekali sahaja untuk setiap pesanan).
  function confetti() {
    if (still) return;
    const key = `sp_party_${tok}`;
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
  // Trip crew (beberapa hentian dalam dewan yang sama): susunan hentian & pecahan laluan di setiap hentian.
  let trip = null;
  let pos = 0;
  let anim = 0;

  // Warna kerusi ikut status: berkelip semasa crew dalam perjalanan; hijau bila sudah dihantar;
  // ungu (pesanan ke-2) / merah jambu (ke-3 dan seterusnya) bila penonton sama pesan lagi ke kerusi sama.
  let seatState = '';
  function paintSeatState(o) {
    const st = o.status === 'on_the_way' ? 'go'
      : o.status === 'delivered' ? (o.visit >= 3 ? 'again3' : o.visit === 2 ? 'again' : 'done') : '';
    const map = $('map');
    if (st !== seatState) {
      // Animasi "settle" hanya bila baru bertukar (bukan setiap kali muat semula).
      map.classList.toggle('settle', !!seatState && /done|again/.test(st));
      seatState = st;
    }
    map.dataset.seat = st;
    const lg = $('seatLegend');
    const n = (o.seats || [o.seat]).length;
    let tripTxt = '';
    if (st === 'go') {
      if (trip) {
        tripTxt = t('Crew perlu hantar {n} pesanan dalam dewan ini.', { n: trip.orders });
        if (trip.ordersDone) tripTxt += ` ${t('{d} daripada {n} sudah sampai.', { d: trip.ordersDone, n: trip.orders })}`;
      }
      // Dewan lain dalam trip yang sama: nama dewan + bilangan kerusi (tiada maklumat pesanan).
      const ex = (o.trip && o.trip.elsewhere) || [];
      if (ex.length) {
        const list = ex.map((h) => `${t('{n} pesanan di {hall}', { n: h.orders, hall: h.hall })}${h.done ? ` (${t('{d} sudah sampai', { d: h.done })})` : ''}`).join(', ');
        tripTxt += `${tripTxt ? ' ' : ''}${t(trip ? 'Crew juga hantar ke {list}.' : 'Crew juga hantar ke {list}, jadi mungkin singgah di sana dahulu.', { list })}`;
      }
    }
    const txt = {
      go: tripTxt || t(n > 1 ? 'Kerusi anda berkelip: crew sedang menuju ke {n} kerusi ini' : 'Kerusi anda berkelip: crew sedang menuju ke sini', { n }),
      done: t('Hijau: pesanan sudah dihantar ke kerusi ini'),
      again: t('Ungu: pesanan ke-2 anda ke kerusi ini. Terima kasih kerana pesan lagi!'),
      again3: t('Merah jambu: pesanan ke-{n} anda ke kerusi ini. Peminat popcorn sejati!', { n: o.visit }),
    }[st];
    lg.hidden = !txt;
    if (txt) { lg.dataset.st = st; lg.innerHTML = `<i aria-hidden="true"></i>${esc(txt)}`; }
    paintTripBanner(o, st);
  }

  // Banner besar atas pelan: berapa pesanan crew sedang hantar (semua dewan), berapa sudah sampai.
  function paintTripBanner(o, st) {
    const box = $('tripBanner');
    const ex = (o.trip && o.trip.elsewhere) || [];
    const here = trip ? trip.orders : 1;
    const hereDone = trip ? trip.ordersDone : 0;
    const total = here + ex.reduce((a, h) => a + h.orders, 0);
    const done = hereDone + ex.reduce((a, h) => a + h.done, 0);
    const show = st === 'go' && total > 1;
    box.hidden = !show;
    if (!show) return;
    const parts = [t('{n} dalam dewan ini', { n: here }), ...ex.map((h) => t('{n} di {hall}', { n: h.orders, hall: h.hall }))];
    const html = `<span class="tb-ico" aria-hidden="true"><svg viewBox="-14 -39 28 41">${SP.art.crew('walk')}</svg></span>
      <span class="tb-txt"><b>${esc(t('Crew sedang hantar {n} pesanan', { n: total }))}</b><small>${esc(parts.join(' · '))}</small></span>
      <span class="tb-done"><b>${done}/${total}</b><small>${esc(t('sampai'))}</small></span>`;
    if (box.dataset.k !== html) { box.dataset.k = html; box.innerHTML = html; }
  }

  // ---------- pelan dewan ----------
  function drawMap(o) {
    const multi = tripMulti(o);
    const key = JSON.stringify([o.hall_name, o.rows, o.seat, o.seats, o.entry, multi && [o.trip.entry, o.trip.stops.map((x) => x.seat)]]);
    if (key === layoutKey) { syncTrip(o); return; }
    layoutKey = key;
    const rows = o.rows.length ? o.rows : [{ row: 'A', from: 1, to: 10, missing: '' }];
    const W = 340;
    const side = 34; // lorong tepi: huruf baris di kiri dan kanan, laluan runner di sebelah luar
    const top = 34;
    const grid = SP.seatGrid(rows, W, side); // lorong antara blok kiri | tengah | kanan
    const cw = grid.cw;
    // Beanie: satu beanbag = dua nombor (1-2, 3-4, 5-6), dilukis sebagai sofa lebar macam pelan tiket.
    const isBean = (r) => /beanie|bean bag|beanbag/i.test(r.type || '');
    const allBean = rows.every(isBean);
    const rh = Math.min(allBean ? 34 : 22, Math.max(12, 220 / rows.length));
    const sh = rh * 0.72;
    const H = top + rows.length * rh + 40;
    const left = ((multi && o.trip.entry) || o.entry || o.door) !== 'Kanan';
    const aisleX = left ? 12 : W - 12;
    let seats = '';
    let labels = '';
    let target = null;
    const myRow = String(o.seat || '').match(/^[A-Za-z]+/)?.[0] || '';
    const group = new Set(o.seats || [o.seat]); // kumpulan: semua kerusi menyala, crew hantar ke kerusi utama
    const pings = []; // gelombang pada kerusi bersendirian
    const frames = []; // bingkai pada kerusi bersebelahan (kumpulan)
    const spots = new Map(); // kedudukan setiap kerusi (untuk hentian trip crew)
    // Kerusi pesanan lain dalam trip crew (dewan ini): menyala kuning + gelombang seperti peta candy bar.
    // tripSeat: kerusi -> kerusi utama pesanan itu (untuk tanda hijau bila sudah sampai).
    const tripSeat = new Map();
    if (multi) o.trip.stops.filter((x) => !x.mine).forEach((x) => (x.seats || [x.seat]).forEach((k) => { if (!group.has(k)) tripSeat.set(String(k).toUpperCase(), String(x.seat).toUpperCase()); }));
    const fs = Math.max(6, Math.min(9.5, rh * 0.6));
    const nfs = Math.min(sh * 0.42, (cw * 0.84) / 1.8); // nombor dalam kerusi, kecil supaya dua digit muat
    rows.forEach((r, i) => {
      const mine = r.row === myRow;
      const y = (top + i * rh + rh / 2).toFixed(1);
      const style = `dy=".35em" text-anchor="middle" font-size="${fs.toFixed(1)}" font-weight="${mine ? 800 : 600}" fill="${mine ? '#ffcc33' : '#8c7d83'}"`;
      labels += `<text x="${side - 11}" y="${y}" ${style}>${esc(r.row)}</text><text x="${W - side + 11}" y="${y}" ${style}>${esc(r.row)}</text>`;
      const miss = new Set(String(r.missing || '').split(',').map((x) => Number(x.trim())));
      if (isBean(r)) {
        for (let n = r.from; n <= r.to; n += 2) {
          const pair = [n, n + 1].filter((k) => k <= r.to && !miss.has(k));
          if (!pair.length) continue;
          const span = cw * pair.length;
          const x0 = grid.x(n);
          const bw = span * 0.7;
          const bx = x0 + (span - bw) / 2;
          const by = top + i * rh + (rh - sh) / 2;
          pair.forEach((k) => spots.set(`${r.row}${k}`, { x: bx + bw / 2 + (pair.length > 1 ? (k === pair[0] ? -bw / 4 : bw / 4) : 0), y: by, lane: top + i * rh, cy: by + sh * 0.45, r: Math.min(bw / 2, 9), i }));
          const me = pair.some((k) => `${r.row}${k}` === o.seat);
          if (me) {
            const k = Number(String(o.seat).replace(/^[A-Z]+/i, ''));
            const half = pair.length > 1 ? (k === pair[0] ? -bw / 4 : bw / 4) : 0;
            target = { x: bx + bw / 2 + half, y: by, lane: top + i * rh, cy: by + sh * 0.45, r: Math.min(bw / 2, 9) };
          }
          const other = !me && !pair.some((k) => group.has(`${r.row}${k}`)) ? pair.map((k) => tripSeat.get(`${r.row}${k}`.toUpperCase())).find(Boolean) : null;
          const lit = me || pair.some((k) => group.has(`${r.row}${k}`)) || !!other;
          if (lit) pings.push([bx + bw / 2, by + sh * 0.45, Math.min(bw / 2, 9), other]);
          const fill = lit ? '#ffcc33' : '#c995c0';
          const dark = lit ? '#d9a400' : '#9c6a94';
          const arm = Math.max(3, bw * 0.09);
          seats += `<g${me ? ' class="my-seat"' : other ? ` class="trip-seat" data-t="${other}"` : lit ? ' class="grp-seat"' : ''}>${lit ? BLINK : ''}
            <rect x="${bx.toFixed(1)}" y="${by.toFixed(1)}" width="${bw.toFixed(1)}" height="${(sh * 0.62).toFixed(1)}" rx="${(sh * 0.2).toFixed(1)}" fill="${fill}"/>
            <rect x="${bx.toFixed(1)}" y="${(by + sh * 0.5).toFixed(1)}" width="${bw.toFixed(1)}" height="${(sh * 0.5).toFixed(1)}" rx="${(sh * 0.16).toFixed(1)}" fill="${dark}"/>
            <rect x="${(bx + arm).toFixed(1)}" y="${(by + sh * 0.5).toFixed(1)}" width="${(bw - arm * 2).toFixed(1)}" height="${(sh * 0.3).toFixed(1)}" rx="${(sh * 0.1).toFixed(1)}" fill="${fill}"/>
          </g>`;
          const lbl = pair.join(' · ');
          seats += `<text x="${(bx + bw / 2).toFixed(1)}" y="${(by + sh * 0.31).toFixed(1)}" dy=".36em" text-anchor="middle" font-size="${Math.min(sh * 0.42, 9).toFixed(1)}" font-weight="${lit ? 800 : 700}" fill="${lit ? '#3b2a00' : '#4a2a45'}">${lbl}</text>`;
        }
        return;
      }
      let run = null;
      const endRun = () => {
        if (!run) return;
        if (run.n > 1 || (o.seats || []).length > 1) frames.push(run);
        else pings.push([(run.x1 + run.x2) / 2, run.y + run.h / 2, run.r, run.own || null]);
        run = null;
      };
      for (let n = r.from; n <= r.to; n++) {
        if (miss.has(n)) { endRun(); continue; }
        const sw = cw * 0.84;
        const x = grid.x(n) + cw * 0.08;
        const sy = top + i * rh + (rh - sh) / 2;
        const me = `${r.row}${n}` === o.seat;
        spots.set(`${r.row}${n}`, { x: x + sw / 2, y: sy, lane: top + i * rh, cy: sy + sh / 2, r: Math.max(sw, sh) / 2, i });
        if (me) target = { x: x + sw / 2, y: sy, lane: top + i * rh, cy: sy + sh / 2, r: Math.max(sw, sh) / 2 };
        const other = !me && !group.has(`${r.row}${n}`) ? tripSeat.get(`${r.row}${n}`.toUpperCase()) : null;
        const lit = me || group.has(`${r.row}${n}`) || !!other;
        if (lit) {
          const own = other || '';
          if (run && run.own === own && x - run.x2 < cw * 0.5) { run.x2 = x + sw; run.n++; } else { endRun(); run = { own, x1: x, x2: x + sw, y: sy, h: sh, n: 1, r: Math.max(sw, sh) / 2 }; }
        } else endRun();
        // Ikon kerusi wayang merah; kerusi dipilih kuning (CSS tukar warna ikut status hantar)
        seats += `<g${me ? ' class="my-seat"' : other ? ` class="trip-seat" data-t="${other}"` : lit ? ' class="grp-seat"' : ' class="cin-seat"'}>${lit ? BLINK : ''}${SP.seatIcon(x, sy, sw, sh, lit ? '#ffcc33' : '#a3172f', lit ? '#d9a400' : '#650f1f')}</g>`;
        if (nfs >= 4) seats += `<text x="${(x + sw / 2).toFixed(1)}" y="${(sy + sh * 0.37).toFixed(1)}" dy=".36em" text-anchor="middle" font-size="${nfs.toFixed(1)}" font-weight="${lit ? 800 : 700}" fill="${lit ? '#3b2a00' : '#ffd6dd'}" fill-opacity="${lit ? 1 : 0.8}">${n}</text>`;
      }
      endRun();
    });
    if (!target) target = { x: W / 2, y: top, lane: top };
    const kx = aisleX;
    const ky = H - 18;
    // Laluan terpantas: terus naik lorong sebelah candy bar, atau lintas laluan belakang ke lorong
    // sebelah lagi. Berjalan dalam baris (celah kaki penonton) dikira 3x lebih lambat daripada lorong,
    // jadi runner masuk baris dari hujung yang paling dekat dengan kerusi.
    const ROW_COST = allBean ? 1 : 3; // Beanie: ruang lebar antara beanbag, senang dilalui
    const otherX = left ? W - 12 : 12;
    const walkY = top + rows.length * rh + 8;
    const near = (ky - target.lane) + ROW_COST * Math.abs(target.x - kx);
    const far = (ky - walkY) + Math.abs(otherX - kx) + (walkY - target.lane) + ROW_COST * Math.abs(target.x - otherX);
    const tail = `V${target.lane.toFixed(1)} H${target.x.toFixed(1)} V${target.y.toFixed(1)}`;
    let d = far < near
      ? `M${kx} ${ky} V${walkY.toFixed(1)} H${otherX} ${tail}`
      : `M${kx} ${ky} ${tail}`;
    // Trip crew: laluan sama seperti peta runner, lalu semua hentian (baris paling dekat pintu dahulu,
    // dalam baris yang sama ikut jarak dari lorong). Panjang laluan dikira terus (semua garisan lurus).
    trip = null;
    let tripMarks = '';
    if (multi) {
      const seen = new Map();
      o.trip.stops.forEach((st) => {
        const k = String(st.seat).toUpperCase();
        const p = spots.get(k) || spots.get(st.seat);
        if (!p) return;
        if (!seen.has(k)) seen.set(k, { seat: k, p, mine: false });
        if (st.mine) seen.get(k).mine = true;
      });
      const stops = [...seen.values()].sort((a, b) => (b.p.i - a.p.i) || (Math.abs(a.p.x - kx) - Math.abs(b.p.x - kx)));
      if (stops.length > 1 && stops.some((x) => x.mine)) {
        let cx = kx, cy = ky, len = 0, cur = null;
        d = `M${kx} ${ky}`;
        const go = (axis, v) => { if (axis === 'V') { len += Math.abs(v - cy); cy = v; } else { len += Math.abs(v - cx); cx = v; } d += ` ${axis}${v.toFixed(1)}`; };
        const at = [];
        stops.forEach(({ p }) => {
          if (cur && cur.lane === p.lane) { go('V', cur.lane); go('H', p.x); go('V', p.y); }
          else { if (cur) { go('V', cur.lane); go('H', kx); } go('V', p.lane); go('H', p.x); go('V', p.y); }
          at.push(len); cur = p;
        });
        trip = { seats: stops.map((x) => x.seat), frac: at.map((x) => x / len), mine: stops.findIndex((x) => x.mine), done: stops.map(() => false), n: stops.length, picked: o.trip.picked_at, orders: 0, ordersDone: 0 };

      }
    }
    // Kotak label candy bar: ruang untuk titik runner di hujung, lebar ikut panjang perkataan.
    const kText = 'CANDY BAR';
    const kW = 30 + kText.length * 8;
    const kBox = `<rect x="${left ? 1 : W - 1 - kW}" y="${H - 30}" width="${kW}" height="24" rx="6" fill="#f4f1f2"/>`;
    const kLabelX = left ? 1 + 22 + (kW - 22) / 2 : W - 1 - 22 - (kW - 22) / 2;
    $('map').setAttribute('viewBox', `0 0 ${W} ${H}`);
    $('map').innerHTML = `
      <defs><linearGradient id="glow" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff" stop-opacity=".28"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></linearGradient>
        <linearGradient id="tint" x1="0" y1="0" x2="0" y2="1"><stop class="tint-stop" offset="0" stop-color="#9fd0ff" stop-opacity=".5"/><stop class="tint-stop" offset="1" stop-color="#9fd0ff" stop-opacity="0"/></linearGradient></defs>
      <g class="scr-light" aria-hidden="true">
        <polygon class="scr-glow" points="${W * 0.2},12 ${W * 0.8},12 ${W * 0.92},${top - 4} ${W * 0.08},${top - 4}" fill="url(#glow)"/>
        <polygon class="scr-tint" points="${W * 0.2},12 ${W * 0.8},12 ${W * 0.92},${top - 4} ${W * 0.08},${top - 4}" fill="url(#tint)"/>
      </g>
      <rect class="scr-halo" x="${W * 0.2 - 3}" y="5" width="${W * 0.6 + 6}" height="11" rx="5" fill="#cfe6ff"/>
      <rect class="scr" x="${W * 0.2}" y="8" width="${W * 0.6}" height="5" rx="2" fill="#f4f1f2"/>
      <text class="map-hall" x="${left ? W - 4 : 4}" y="${H - 21}" text-anchor="${left ? 'end' : 'start'}" font-size="11" font-weight="900" fill="#ffcc33" letter-spacing="1">${esc(o.hall_name.toUpperCase())}</text>
      <text class="map-seats" x="${left ? W - 4 : 4}" y="${H - 8}" text-anchor="${left ? 'end' : 'start'}" font-size="9" font-weight="700" fill="#a99aa0">${esc(t('{n} kerusi', { n: SP.seatCount(o.rows) }))}</text>
      ${seats}
      ${labels}
      ${kBox}<text x="${kLabelX}" y="${H - 13}" text-anchor="middle" font-size="11" font-weight="700" fill="#7d0d22">${kText}</text>
      ${pings.map(([x, cy, r, other], k) => pingAt(x, cy, r, k, other)).join('')}
      ${frames.map((g) => frameAt(g.x1, g.x2, g.y, g.h, g.own || null)).join('')}
      ${target.cy ? `<g class="seat-pin" aria-hidden="true" transform="translate(${target.x.toFixed(1)} ${(target.cy - target.r - 2).toFixed(1)})"><g class="pin-in">
        <path d="M0 0 C-2 -4 -6 -6.5 -6 -10.5 A6 6 0 0 1 6 -10.5 C6 -6.5 2 -4 0 0 Z" fill="#e2405c" stroke="#fff" stroke-width="1.2"/><circle cy="-10.5" r="2.3" fill="#fff"/>
        <g transform="translate(0 -26)"><rect x="-17" y="-6.5" width="34" height="13" rx="6.5" fill="#ffcc33" stroke="#3b2a00" stroke-width=".8"/><text dy=".35em" text-anchor="middle" font-size="8" font-weight="900" fill="#3b2a00">#${esc(o.number)}</text></g></g></g>` : ''}
      <path class="route-glow" d="${d}" fill="none" stroke="#ffcc33" stroke-width="7" stroke-linejoin="round" stroke-linecap="round"/>
      <path id="route" d="${d}" fill="none" stroke="#ffcc33" stroke-width="2.5" stroke-dasharray="5 5" stroke-linejoin="round"/>
      ${tripMarks}
      <g id="crew" class="crew-map tap-crew" transform="translate(${kx} ${ky + 6})"><circle class="hit" cx="0" cy="-16" r="20" fill="transparent"/><g id="crewFlip" transform="scale(${left ? 0.95 : -0.95} 0.95)">${crew(true)}</g>
        ${tipBubble(tipDx(kx))}</g>`;
    route = $('route');
    crewMode = 'tray';
    $('map').classList.remove('arrived');
    facing = left ? 1 : -1;
    pos = 0;
    syncTrip(o);
  }
  const tripMulti = (o) => !!(o.trip && ['on_the_way', 'delivered'].includes(o.status) && new Set(o.trip.stops.map((x) => String(x.seat).toUpperCase())).size > 1);
  // Kemas kini hentian yang sudah sampai (tanpa lukis semula peta, supaya crew tidak bermula semula).
  function syncTrip(o) {
    if (!trip || !o.trip) return;
    const doneSeat = new Set(o.trip.stops.filter((x) => x.done).map((x) => String(x.seat).toUpperCase()));
    trip.done = trip.seats.map((k) => doneSeat.has(k));
    trip.picked = o.trip.picked_at;
    // Bilangan pesanan (bukan kerusi) dalam trip di dewan ini; kerusi yang sudah sampai jadi hijau.
    trip.orders = o.trip.stops.length;
    trip.ordersDone = o.trip.stops.filter((x) => x.done).length;
    document.querySelectorAll('#map [data-t]').forEach((g) => g.classList.toggle('done', doneSeat.has(g.dataset.t)));
  }

  // Letak crew pada laluan; pusing menghadap arah jalan (kiri/kanan).
  let facing = 1;
  function placeDot(f) {
    if (!route) return;
    const L = route.getTotalLength();
    const p = route.getPointAtLength(L * f);
    const ahead = route.getPointAtLength(Math.min(L, L * f + 3));
    if (Math.abs(ahead.x - p.x) > 1) facing = ahead.x > p.x ? 1 : -1;
    $('crew').setAttribute('transform', `translate(${p.x.toFixed(1)} ${(p.y + 6).toFixed(1)})`);
    $('crewFlip').setAttribute('transform', `scale(${0.95 * facing} 0.95)`);
    const tb = $('crew').querySelector('.tip-box');
    if (tb) tb.setAttribute('transform', `translate(${tipDx(p.x).toFixed(1)} 0)`);
  }

  // Gelembung sentiasa dalam peta: tengah atas kepala, ditolak ke dalam bila crew di tepi.
  function tipDx(x) {
    const w = TIP_W();
    return Math.max(4 - x, Math.min(-w / 2, 340 - 4 - x - w));
  }

  // Berjalan: tukar gambar crew kepada versi beranimasi SMIL (berjalan di iPhone juga).
  const walking = (on) => { if (crewMode !== 'cheer') setCrewMode(on ? 'walk' : 'tray'); };

  // Dalam perjalanan: crew berjalan perlahan dari candy bar ke arah kerusi (anggaran, bukan GPS).
  function walkProgress(o) {
    // Hantaran crew di dewan lain dalam trip yang sama: crew mungkin ke sana dahulu, jadi lebih perlahan.
    const ex = (o.trip && o.trip.elsewhere) || [];
    const exN = ex.reduce((a, h) => a + (h.orders || h.stops), 0);
    const exDone = ex.reduce((a, h) => a + h.done, 0);
    if (trip) {
      // Crew boleh hantar ikut mana-mana susunan: berjalan ikut masa (lebih lama bila banyak hentian),
      // maju sedikit setiap kali satu hentian sampai, dan tidak melepasi kerusi anda.
      const n = (trip.orders || trip.n) + exN;
      const span = (90 + 45 * (n - 1)) * 1000;
      const ft = Math.min(1, (Date.now() - (trip.picked || Date.now())) / span);
      const share = (trip.ordersDone + exDone) / n;
      const mine = trip.frac[trip.mine];
      return Math.min(mine, 0.04 + (mine - 0.04) * Math.max(ft, share) * 0.97);
    }
    const since = Date.now() - (o.times.on_the_way || Date.now());
    if (exN) {
      const span = (90 + 45 * exN) * 1000;
      return 0.12 + 0.76 * Math.min(1, Math.max(since / span, exDone / (exN + 1)));
    }
    const span = Math.max(90, (o.eta_minutes || 3) * 60) * 1000;
    return 0.12 + 0.76 * Math.min(1, since / span);
  }

  // Selepas sampai: crew lepaskan dulang popcorn dan melompat gembira di kerusi.
  let crewMode = 'tray';
  function setCrewMode(mode) {
    if (mode === crewMode || !$('crewFlip')) return;
    crewMode = mode;
    $('crewFlip').innerHTML = crew(mode === 'cheer' ? 'cheer' : mode === 'walk' ? 'walk' : true);
    $('crew').classList.toggle('cheer', mode === 'cheer');
    $('map').classList.toggle('arrived', mode === 'cheer');
  }
  function moveDot(f, o) {
    cancelAnimationFrame(anim);
    const enRoute = o && o.status === 'on_the_way';
    const happy = o && o.status === 'delivered';
    if (!happy && crewMode === 'cheer') setCrewMode('tray');
    if (still) { pos = enRoute ? walkProgress(o) : f; placeDot(pos); walking(false); if (happy) setCrewMode('cheer'); return; }
    const from = pos;
    const goal = enRoute ? walkProgress(o) : f;
    const t0 = performance.now();
    walking(goal !== from || enRoute);
    const step = (now) => {
      const k = Math.min(1, (now - t0) / 1400);
      const e = k < 0.5 ? 2 * k * k : 1 - (-2 * k + 2) ** 2 / 2;
      pos = from + (goal - from) * e;
      placeDot(pos);
      if (k < 1) { anim = requestAnimationFrame(step); return; }
      if (enRoute && order && order.status === 'on_the_way') {
        // Teruskan berjalan sedikit demi sedikit ikut masa.
        const cruise = () => {
          if (!order || order.status !== 'on_the_way') return;
          pos = Math.max(pos, walkProgress(order));
          placeDot(pos);
          anim = requestAnimationFrame(cruise);
        };
        anim = requestAnimationFrame(cruise);
      } else { walking(false); if (happy) setCrewMode('cheer'); }
    };
    anim = requestAnimationFrame(step);
  }

  // ---------- paparan ----------
  function render(o) {
    order = o;
    $('loading').hidden = true;
    $('view').hidden = false;
    document.title = `${o.number}: ${t(o.status_label)}`;
    $('meta').textContent = t('Pesanan {num}, {hall}, kerusi {seat}', { num: o.number, hall: o.hall_name, seat: o.seat_label || o.seat });
    $('mNum').textContent = `#${o.number}`;
    $('mHall').textContent = o.hall_name;
    $('mSeat').textContent = o.seat_label || o.seat;
    $('mSeat').classList.toggle('multi', (o.seats || []).length > 1);
    $('mName').hidden = !o.customer_name;
    $('mName').textContent = o.customer_name ? t('Untuk {name}', { name: o.customer_name }) : '';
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
      const etaTxt = `${o.eta_minutes} min`;
      // Nombor minit bergolek bila berubah (cth. 10 -> 9).
      if ($('eta').textContent && $('eta').textContent !== etaTxt && /min$/.test($('eta').textContent)) {
        $('eta').classList.remove('roll'); void $('eta').offsetWidth; $('eta').classList.add('roll');
      }
      $('eta').textContent = etaTxt;
      $('etaClock').textContent = clock(Date.now() + o.eta_minutes * 60000);
    }

    [...$('prog').children].forEach((s, i) => {
      s.className = step < 0 ? '' : i < step || done ? 'done' : i === step ? 'now' : '';
    });
    $('trk').hidden = step < 0;
    $('trk').innerHTML = TRK.map((k, i) => {
      const cls = i < step || done ? 'done' : i === step ? 'now' : '';
      const sub = i === 2 && o.status === 'on_the_way' ? `<small>${esc(t('Runner dalam perjalanan'))}</small>` : '';
      return `<li class="${cls}"${i === step && !done ? ' aria-current="step"' : ''}><span class="tk-ico"><svg viewBox="0 0 24 24" aria-hidden="true">${k.ico}</svg></span><span>${esc(k.label)}${sub}</span></li>`;
    }).join('');
    document.querySelectorAll('#stepper li').forEach((li) => { if (li.dataset.st === '3') li.className = done ? 'done' : 'now'; });
    // Popcorn berjalan di hujung bar hijau; bila sampai, melompat di hujung.
    const walk = $('progWalk');
    walk.hidden = step < 0;
    // Maskot ikut status: diterima = pegang resit + loceng, sedia = topi chef + kuali, siap = angkat kotak,
    // dalam perjalanan = berjalan bawa dulang, sampai = bersorak. Hanya "dalam perjalanan" bergerak sepanjang bar.
    const MASCOT = { new: 'order', preparing: 'cook', ready: 'ready', on_the_way: 'deliver', delivered: 'cheer' };
    const look = MASCOT[o.status] || 'order';
    const mode = done ? 'done' : o.status === 'on_the_way' ? 'walk' : 'work';
    const seg = done ? 3 : Math.max(0, step);
    if (walk.dataset.key !== `${look}${seg}`) {
      walk.dataset.key = `${look}${seg}`;
      walk.dataset.mode = mode;
      walk.dataset.look = look;
      walk.style.setProperty('--s', seg);
      walk.querySelector('.pw-hop').innerHTML = SP.popMascot(look, done ? 30 : mode === 'work' ? 32 : 30);
      // Mulakan semula animasi supaya seiring dengan isian bar.
      const now = $('prog').children[seg];
      [walk.querySelector('.pw-pop'), now].forEach((el) => { if (!el) return; el.style.animation = 'none'; void el.offsetWidth; el.style.animation = ''; });
    }

    if (o.status !== heroStatus) {
      const first = !heroStatus;
      heroStatus = o.status;
      if (!first) {
        document.body.classList.remove('crew-seen'); // mesej crew baru: tunjuk "Sentuh saya!" semula
        if (o.status === 'ready' || o.status === 'on_the_way') notify('go', [200, 100, 200]);
        else if (o.status === 'delivered') notify('done', [150, 80, 150, 80, 300]);
        else if (o.status === 'cancelled') notify('info', [400]);
      }
      $('heroArt').innerHTML = (HERO[o.status] || HERO.new)();
      // Ikon status melantun masuk setiap kali status bertukar.
      if (!first) { $('heroArt').classList.remove('swap'); void $('heroArt').offsetWidth; $('heroArt').classList.add('swap'); }
      // Kali pertama buka pesanan yang baru dihantar: sambutan "Pesanan dihantar!" (sekali sahaja).
      if (first && o.status === 'new' && Date.now() - o.times.created < 2 * 60000) {
        let seenSent = false;
        try { seenSent = !!sessionStorage.getItem(`sp_sent_${tok}`); sessionStorage.setItem(`sp_sent_${tok}`, '1'); } catch { /* abaikan */ }
        if (!seenSent) SP.thanks({ title: t('Pesanan dihantar!'), sub: t('Candy bar dah terima pesanan anda. Kami sediakan sekarang!'), mood: 'sent' });
      }
      if (!first) { $('statusTitle').classList.remove('change'); void $('statusTitle').offsetWidth; $('statusTitle').classList.add('change'); }
      if (o.status === 'delivered' && (!first || Date.now() - o.times.delivered < 10 * 60000)) {
        // Skrin terima kasih sekali sahaja untuk setiap pesanan (bukan setiap kali muat semula).
        let seen = false;
        try { seen = !!sessionStorage.getItem(`sp_thx_${tok}`); sessionStorage.setItem(`sp_thx_${tok}`, '1'); } catch { /* abaikan */ }
        if (!seen) SP.thanks({ sub: t('Pesanan anda sudah sampai. Selamat menonton!'), amount: o.paid ? rm(o.total_cents) : '', method: o.paid ? PAY_LABEL[o.paid_method] || '' : '', pay: o.paid ? o.paid_method : '' });
        confetti();
      }
    }
    $('statusTitle').textContent = t(o.status_label);
    $('statusText').textContent = TEXT[o.status] || '';

    drawMap(o);
    paintSeatState(o);
    let f = { new: 0, preparing: 0, ready: 0.05, on_the_way: 0.8, delivered: 1, cancelled: 0 }[o.status];
    if (trip && o.status === 'delivered') f = trip.frac[trip.mine]; // trip: crew berhenti di kerusi anda
    moveDot(f, o);

    // Masa tambahan dari staff: tunjuk minit dan sebab; goyang dan getar bila baru diberi.
    const dl = o.delay && ['new', 'preparing', 'ready'].includes(o.status) ? o.delay : null;
    $('delayBox').hidden = !dl;
    if (dl) {
      $('delayTitle').textContent = t('Perlu masa tambahan sekitar {n} minit', { n: dl.minutes });
      $('delayWhy').textContent = dl.note ? t(dl.note) : '';
      $('delayWhy').hidden = !dl.note;
      $('delaySorry').textContent = t('Maaf menunggu. Kami hantar sebaik sahaja siap.');
      const fresh = delaySeen === undefined ? Date.now() - (dl.at || 0) < 60000 : dl.at !== delaySeen;
      if (fresh) {
        $('delayBox').classList.remove('bump'); void $('delayBox').offsetWidth; $('delayBox').classList.add('bump');
        notify('info', [120, 80, 120]);
        document.body.classList.remove('crew-seen');
      }
    }
    delaySeen = dl ? dl.at : null;
    paintNudge();
    // Tambah item: hanya sebelum pesanan siap.
    $('addBox').hidden = !o.can_add;
    if (o.can_add) $('addBtn').href = `/?add=${encodeURIComponent(o.id)}&t=${encodeURIComponent(tok)}`;
    paintRate(o);
    paintSelfCancel();
    paintMove(o);
    $('receiptBox').hidden = o.status !== 'delivered';
    // Pesan lagi (selepas siap/dihantar/sampai) dan senarai semua pesanan penonton yang sama.
    $('againBox').hidden = !o.can_reorder;
    if (o.can_reorder) $('againBtn').href = `/?again=${encodeURIComponent(o.id)}&t=${encodeURIComponent(tok)}`;
    const grp = o.group || [];
    $('groupBox').hidden = grp.length < 2;
    if (grp.length > 1) {
      $('groupList').innerHTML = grp.map((g, i) => `<a class="grp-item${g.id === o.id ? ' on' : ''}" href="/pesanan?id=${encodeURIComponent(g.id)}&t=${encodeURIComponent(g.token)}"${g.id === o.id ? ' aria-current="page"' : ''}>
        <span class="grp-n">${i + 1}</span><b>#${esc(g.number)}</b><span class="grp-st st-${esc(g.status)}">${esc(t(g.status_label))}</span><span class="nowrap">${rm(g.total_cents)}</span></a>`).join('');
    }

    // Babak candy bar semasa pesanan diterima, disediakan dan siap.
    const sc = $('scene');
    const inKitchen = ['new', 'preparing', 'ready'].includes(o.status);
    sc.hidden = !inKitchen;
    if (inKitchen && !sc.firstChild) sc.innerHTML = sceneSvg();
    sc.dataset.st = o.status;

    // Bayaran
    const pay = $('payBox');
    if (['on_the_way', 'ready'].includes(o.status)) {
      pay.hidden = false;
      pay.innerHTML = o.payment_method === 'qr'
        ? `<b>${t('Sediakan telefon untuk imbas DuitNow QR')}</b><div class="muted">${t('Imbas QR staff dan bayar {amt} bila makanan sampai.', { amt: rm(o.total_cents) })}</div><div class="pay-ref">${t('Tulis {n} di ruangan rujukan semasa bayar.', { n: `<b>${esc(o.number)}</b>` })}</div>`
        : `<b>${t('Sediakan {amt} tunai', { amt: rm(o.total_cents) })}</b><div class="muted">${t('Bayar kepada runner bila sampai.')}</div>`;
    } else if (done && o.paid) {
      pay.hidden = false;
      pay.innerHTML = `<b>${t('Bayaran diterima')}</b><div class="muted">${t('{amt}, terima kasih.', { amt: rm(o.total_cents) })}</div>`;
    } else pay.hidden = true;

    $('cancelBox').hidden = o.status !== 'cancelled';
    if (o.status === 'cancelled') {
      $('cancelBox').textContent = o.cancelled_by_customer
        ? t('Anda telah membatalkan pesanan ini. Sebab: {why}.', { why: o.cancel_reason })
        : t('Pesanan dibatalkan: {why}.', { why: o.cancel_reason ? t(o.cancel_reason) : t('sila hubungi kaunter') });
    }

    $('runnerBox').hidden = !o.runner_name;
    if (o.runner_name) {
      $('runnerName').textContent = o.runner_name;
      $('runnerInitial').textContent = o.runner_name.trim().charAt(0).toUpperCase();
    }
    $('payTag').textContent = PAY_LABEL[o.payment_method];
    $('payTag').className = `tag ${o.payment_method}`;

    // Garis masa terperinci: siap masih di baris "sedang sedia" sehingga runner ambil.
    const tlStep = { new: 0, preparing: 1, ready: 1, on_the_way: 2, delivered: 3 }[o.status] ?? -1;
    $('tl').innerHTML = STEPS.map((s, i) => {
      const ts = o.times[s.key];
      const cls = tlStep < 0 ? (ts ? 'done' : '') : i < tlStep || done ? 'done' : i === tlStep ? 'now' : '';
      return `<li class="${cls}"><span>${esc(s.label)}</span><span>${ts ? esc(clock(ts)) : ''}</span></li>`;
    }).join('');

    $('summary').innerHTML =
      o.items.map((l) => `<div class="line${l.added ? ' added' : ''}"><span>${l.added ? `<em class="add-tag">+ ${t('Tambahan')}</em> ` : ''}${l.qty}× ${esc(l.name)}${l.size ? ` ${esc(l.size)}` : ''}${l.options ? `<small class="opts">${esc(l.options)}</small>` : ''}</span><span class="nowrap">${rm(l.line_cents)}</span></div>`).join('') +
      (o.note ? `<div class="line muted small"><span>${t('Nota')}: ${esc(o.note)}</span></div>` : '') +
      `<div class="line tot"><span>${t('Jumlah')} (${esc(PAY_LABEL[o.payment_method])})</span><span class="nowrap">${rm(o.total_cents)}</span></div>`;
    paintLog(o);
    rememberMine(o);
    loadMine(o);
  }

  // ---------- sejarah pesanan + pesanan saya (elak pertikaian) ----------
  const dayTime = (ms) => {
    const d = new Date(ms);
    const today = new Date();
    const same = d.toDateString() === today.toDateString();
    return same ? clock(ms) : `${d.toLocaleDateString(SP.LANG === 'en' ? 'en-GB' : 'ms-MY', { day: 'numeric', month: 'short' })}, ${clock(ms)}`;
  };
  function paintLog(o) {
    const moves = o.moves || [];
    const where = (x) => x;
    const first = moves.length ? moves[0].from : `${o.hall_name} · ${o.seat_label || o.seat}`;
    const ev = [{ at: o.times.created, icon: '🧾', title: t('Pesanan dibuat'), sub: where(first) }];
    moves.forEach((m, i) => ev.push({
      at: m.at, icon: '🔄', cls: 'mv',
      title: moves.length > 1 ? t('Anda tukar kerusi ({n})', { n: i + 1 }) : t('Anda tukar kerusi'),
      sub: `${m.from}${m.to ? ` → ${m.to}` : ''}`,
    }));
    if (o.times.preparing) ev.push({ at: o.times.preparing, icon: '👩‍🍳', title: t('Candy bar mula sediakan') });
    if (o.times.ready) ev.push({ at: o.times.ready, icon: '✅', title: t('Pesanan siap') });
    if (o.times.on_the_way) ev.push({ at: o.times.on_the_way, icon: '🏃', title: t('Runner dalam perjalanan'), sub: o.runner_name || '' });
    if (o.times.delivered) ev.push({
      at: o.times.delivered, icon: '🍿', cls: 'ok', title: t('Sampai di kerusi'),
      sub: `${o.hall_name} · ${o.seat_label || o.seat}${o.paid ? ` · ${t('Dibayar')}${o.paid_method ? ` (${PAY_LABEL[o.paid_method] || o.paid_method})` : ''}` : ''}`,
    });
    if (o.status === 'cancelled') ev.push({
      at: o.cancelled_at || null, icon: '✕', cls: 'cx',
      title: o.cancelled_by_customer ? t('Anda batalkan pesanan') : t('Dibatalkan oleh candy bar'),
      sub: o.cancel_reason ? t(o.cancel_reason) : '',
    });
    ev.sort((x, y) => (x.at || Infinity) - (y.at || Infinity));
    // Lukis semula hanya bila ada perubahan; baris baru sahaja yang dianimasikan (muncul satu-satu).
    const key = ev.map((e) => `${e.title}|${e.sub || ''}|${e.at}`).join('~');
    if (key === logKey) return;
    const before = logKey ? logKey.split('~').length : 0;
    logKey = key;
    const calm = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
    $('logList').innerHTML = ev.map((e, i) => {
      const fresh = !calm && i >= before;
      const delay = fresh ? (before ? 0.1 : i * 0.12) + (i - before) * 0.12 * (before ? 1 : 0) : 0;
      return `<li class="${e.cls || ''}${fresh ? ' in' : ''}${i === ev.length - 1 ? ' last-ev' : ''}" style="--d:${delay.toFixed(2)}s"><span class="lg-ic" aria-hidden="true">${e.icon}</span>
      <div class="lg-body"><div class="lg-top"><b>${esc(e.title)}</b><time>${e.at ? esc(dayTime(e.at)) : ''}</time></div>${e.sub ? `<div class="lg-sub">${esc(e.sub)}</div>` : ''}</div></li>`;
    }).join('');
    $('logBox').hidden = false;
  }
  let logKey = '';
  // Tempoh pesan lagi / tambah item selepas pesanan pertama (elak pesanan palsu). Selepas tamat, butang
  // masih membuka halaman pesan tetapi penonton perlu imbas QR semula; sejarah pesanan tetap boleh dibaca.
  let pass = null, passSkew = 0;
  const loadPass = () => api('/api/public/pass').then((p) => { pass = p; passSkew = p.now ? p.now - Date.now() : 0; paintWindow(); }).catch(() => {});
  function paintWindow() {
    const els = document.querySelectorAll('[data-ow]');
    if (!pass || !pass.required) { els.forEach((el) => { el.hidden = true; }); return; }
    const left = pass.ok && pass.expires_at ? pass.expires_at - (Date.now() + passSkew) : 0;
    let txt = '', bad = false;
    if (left <= 0) { txt = t('Masa untuk pesan lagi sudah tamat. Tekan butang di atas dan imbas QR di panggung untuk pesan semula.'); bad = true; }
    else if (pass.reorder_until) {
      const m = Math.floor(left / 60000), s = Math.floor((left % 60000) / 1000);
      txt = t('Boleh pesan lagi dalam masa {time}', { time: `${m}:${String(s).padStart(2, '0')}` });
    }
    els.forEach((el) => { el.hidden = !txt; el.textContent = txt; el.classList.toggle('bad', bad); });
  }
  loadPass();
  setInterval(paintWindow, 1000);
  setInterval(loadPass, 30000);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) loadPass(); });

  const MY_KEY = 'sp_my';
  function rememberMine(o) {
    try {
      const list = (SP.store.get(MY_KEY) || []).filter((x) => x && x.id !== o.id);
      list.unshift({ id: o.id, t: tok });
      SP.store.set(MY_KEY, list.slice(0, 30));
    } catch { /* storan disekat */ }
  }
  let mineKey = '';
  async function loadMine(o) {
    const key = `${o.id}:${o.status}:${(o.moves || []).length}`;
    if (key === mineKey) return;
    mineKey = key;
    let list = [];
    try { list = (await api('/api/public/my-orders', { method: 'POST', body: { orders: SP.store.get(MY_KEY) || [] } })).orders || []; } catch { return; }
    mineAll = list;
    paintMine(o);
  }
  let mineAll = [];
  let mineOpen = false;
  function paintMine(o) {
    const list = mineAll;
    $('mineBox').hidden = list.length < 2; // satu pesanan sahaja: sudah ada di atas
    const MAX = 3;
    // Pesanan semasa sentiasa dipapar; selebihnya ikut masa.
    const shown = mineOpen ? list : list.filter((m, i) => i < MAX || m.id === o.id).slice(0, MAX + 1);
    $('mineMore').hidden = list.length <= MAX;
    $('mineMore').textContent = mineOpen ? t('Tutup') : t('Lihat semua ({n})', { n: list.length });
    $('mineCount').textContent = String(list.length);
    $('mineList').innerHTML = shown.map((m) => {
      const cur = m.id === o.id;
      const tags = [
        m.move_count ? `<em class="mn-tag mv">🔄 ${esc(t('Tukar {n}×', { n: m.move_count }))}</em>` : '',
        m.cancelled_by_customer ? `<em class="mn-tag cx">${esc(t('Anda batalkan'))}</em>` : '',
      ].join('');
      return `<a class="mine-row${cur ? ' cur' : ''}" href="/pesanan?id=${m.id}&t=${encodeURIComponent(m.token)}"${cur ? ' aria-current="page"' : ''}>
        <span class="mn-l"><span class="mn-head"><b>${esc(m.number)}</b><span class="mn-time">${esc(dayTime(m.created_at))}</span>${cur ? `<span class="mn-cur">${esc(t('Sedang dilihat'))}</span>` : ''}</span>
          <span class="mn-where">${esc(m.hall_name)} · ${esc(m.seat_label)} · ${esc(t('{n} item', { n: m.item_count }))}</span>${tags ? `<span class="mn-tags">${tags}</span>` : ''}</span>
        <span class="mn-r"><b>${rm(m.total_cents)}</b><span class="mn-st st-${esc(m.status)}">${esc(t(m.status_label))}</span></span></a>`;
    }).join('');
  }
  $('mineMore').addEventListener('click', () => { mineOpen = !mineOpen; if (order) paintMine(order); });

  // Ketik crew: popup crew tunjuk apa yang sedang disediakan / dibawa.
  let menuInfo = null;
  const loadMenu = () => menuInfo || (menuInfo = api('/api/public/menu').then((m) => new Map((m.items || []).map((x) => [x.code, x]))).catch(() => new Map()));
  const SAY = {
    new: 'Hai{name}! Saya dah terima pesanan awak. Sekejap lagi saya mula sediakan:',
    preparing: 'Hai{name}! Saya tengah sediakan ini untuk awak:',
    ready: 'Dah siap{name}! Sekejap lagi saya bawa ke kerusi {seat}:',
    on_the_way: 'Saya tengah bawa ini ke kerusi {seat}{name}! Tunggu ya:',
    delivered: 'Dah sampai{name}! Selamat menonton 🍿',
    cancelled: 'Maaf{name}, pesanan ini dibatalkan:',
  };
  async function openCrew() {
    if (!order) return;
    const o = order;
    document.body.classList.add('crew-seen');
    $('crewAva').innerHTML = `<svg viewBox="-22 -40 44 44" class="${o.status === 'delivered' ? 'crew-map cheer' : ''}">${crew(o.status === 'delivered' ? 'cheer' : ['ready', 'on_the_way'].includes(o.status))}</svg>`;
    $('crewSay').textContent = t(SAY[o.status] || SAY.new, { name: o.customer_name ? ` ${o.customer_name}` : '', seat: o.seat_label || o.seat });
    const row = (l, m) => {
      const pic = m && m.photo ? `<img src="${esc(m.photo)}" alt="" loading="lazy">` : SP.art.food(m || { name: l.name });
      return `<li><div class="ci-pic">${pic}</div><div class="grow"><b>${esc(l.name)}${l.size ? ` ${esc(l.size)}` : ''}</b>${l.options ? `<small class="opts">${esc(l.options)}</small>` : ''}</div><span class="ci-qty">×${l.qty}</span></li>`;
    };
    $('crewItems').innerHTML = o.items.map((l) => row(l)).join('');
    $('crewNote').hidden = !o.note;
    $('crewNote').textContent = o.note ? `${t('Nota')}: ${o.note}` : '';
    $('crewPay').textContent = `${t('Jumlah')} (${PAY_LABEL[o.payment_method]})`;
    $('crewTot').textContent = rm(o.total_cents);
    $('crewSheet').hidden = false;
    document.documentElement.classList.add('sheet-open');
    $('crewItems').scrollTop = 0;
    $('crewItems').classList.toggle('long', o.items.length > 4);
    $('crewClose').focus({ preventScroll: true });
    // Gambar sebenar dari menu (jika ada) menggantikan ilustrasi.
    const info = await loadMenu();
    if (!$('crewSheet').hidden && order === o) $('crewItems').innerHTML = o.items.map((l) => row(l, info.get(l.code))).join('');
  }
  const closeCrew = () => { $('crewSheet').hidden = true; document.documentElement.classList.remove('sheet-open'); };
  document.addEventListener('click', (e) => {
    if (e.target.closest('.tap-crew') || e.target.closest('#crewBtn')) openCrew();
  });
  $('crewClose').addEventListener('click', closeCrew);
  $('crewSheet').addEventListener('click', (e) => { if (e.target === $('crewSheet')) closeCrew(); });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') closeCrew(); });

  // Butang "panggil candy bar": muncul bila pesanan masih baru selepas had minit; sekali sahaja.
  let nudging = false;
  // ---------- penonton batal sendiri (dalam had masa, sebelum candy bar mula) ----------
  const SC_REASONS = ['Tersalah pilih item', 'Tersalah kerusi atau dewan', 'Tukar fikiran', 'Nak keluar dari panggung', 'Lain-lain'];
  let scPick = '';
  function paintSelfCancel() {
    const o = order;
    const left = o && o.status === 'new' && o.cancel_until ? o.cancel_until - Date.now() : 0;
    $('selfCancel').hidden = left <= 0;
    if (left <= 0) { if (!$('scSheet').hidden && o && o.status !== 'new') closeSc(); return; }
    const sec = Math.ceil(left / 1000);
    $('scLeft').textContent = t('Boleh batal dalam {t} lagi, sebelum candy bar mula sedia.', { t: `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}` });
  }
  setInterval(paintSelfCancel, 1000);
  function closeSc() { $('scSheet').hidden = true; document.documentElement.classList.remove('sheet-open'); }
  $('scBtn').addEventListener('click', () => {
    scPick = '';
    $('scReasons').innerHTML = SC_REASONS.map((r) => `<button type="button" data-r="${esc(r)}" aria-pressed="false">${esc(t(r))}</button>`).join('');
    $('scNote').value = ''; $('scNote').hidden = true; $('scErr').hidden = true; $('scMove').hidden = true; $('scGo').disabled = true;
    $('scSheet').hidden = false;
    document.documentElement.classList.add('sheet-open');
  });
  const scReady = () => { $('scGo').disabled = !scPick || (scPick === 'Lain-lain' && $('scNote').value.trim().length < 2); };
  $('scReasons').addEventListener('click', (e) => {
    const b = e.target.closest('[data-r]');
    if (!b) return;
    scPick = b.dataset.r;
    [...$('scReasons').children].forEach((x) => { x.classList.toggle('on', x === b); x.setAttribute('aria-pressed', x === b); });
    $('scNote').hidden = false;
    $('scNote').placeholder = t(scPick === 'Lain-lain' ? 'Tulis sebab anda' : 'Maklumat tambahan (pilihan)');
    $('scMove').hidden = !(scPick === 'Tersalah kerusi atau dewan' && order && order.can_move);
    if (scPick === 'Lain-lain') $('scNote').focus();
    scReady();
  });
  $('scNote').addEventListener('input', scReady);
  $('scKeep').addEventListener('click', closeSc);
  $('scSheet').addEventListener('click', (e) => { if (e.target === $('scSheet')) closeSc(); });
  $('scGo').addEventListener('click', async () => {
    const extra = $('scNote').value.trim();
    const reason = scPick === 'Lain-lain' ? extra : extra ? `${scPick}: ${extra}` : scPick;
    $('scGo').disabled = true;
    try {
      const out = await api(`/api/public/orders/${encodeURIComponent(id)}/cancel`, { method: 'POST', body: { t: tok, reason } });
      closeSc();
      render(out);
    } catch (err) {
      $('scErr').textContent = err.message; $('scErr').hidden = false;
      load().catch(() => {});
      setTimeout(closeSc, 2500);
    }
  });

  // ---------- penonton tersalah dewan/kerusi: tukar sendiri ----------
  let mvShowings = [];
  let mvPick = null; // showing dipilih
  function paintMove(o) {
    $('moveBox').hidden = !(o.can_move || o.moved);
    $('mvBtn').hidden = !o.can_move;
    $('mvMoved').hidden = !o.moved;
    if (o.moved) $('mvMoved').textContent = t('Kerusi ditukar dari {from}. Candy bar sudah dimaklumkan.', { from: o.moved.from });
    if (!o.can_move && !$('mvSheet').hidden) closeMv();
  }
  function closeMv() { $('mvSheet').hidden = true; document.documentElement.classList.remove('sheet-open'); }
  const mvLabel = (s) => `${s.hall_name}${s.film ? ` · ${s.film}${s.start ? ` ${s.start}` : ''}` : ''}${s.rows && s.rows.length ? ` · ${t('{n} kerusi', { n: SP.seatCount(s.rows) })}` : ''}`;
  function mvPaintHalls() {
    $('mvHalls').innerHTML = mvShowings.map((s) => `<button type="button" data-s="${s.id}" class="${mvPick && mvPick.id === s.id ? 'on' : ''}" aria-pressed="${!!(mvPick && mvPick.id === s.id)}">${esc(mvLabel(s))}</button>`).join('');
    const rows = mvPick ? mvPick.rows : [];
    const keep = $('mvRow').value;
    $('mvRow').innerHTML = rows.map((r) => `<option value="${esc(r.row)}">${esc(r.row)}</option>`).join('');
    if (rows.some((r) => r.row === keep)) $('mvRow').value = keep;
    mvCheck();
  }
  let mvMax = 1; // had kerusi satu pesanan (group_max_seats)
  const mvMiss = (r) => new Set(String(r.missing || '').split(/[,\s]+/).filter(Boolean).map(Number));
  const mvCurRow = () => mvPick && mvPick.rows.find((x) => x.row === $('mvRow').value);
  function mvSeat() {
    const n = $('mvNum').value.replace(/\D/g, '');
    return n ? `${$('mvRow').value}${Number(n)}` : '';
  }
  /** Semua kerusi Dari–Hingga (yang tiada dilangkau); kerusi utama dahulu. */
  function mvSeats() {
    const r = mvCurRow();
    const a = Number($('mvNum').value);
    const b = Number($('mvSeatTo').value) || a;
    if (!r || !a) return [];
    const miss = mvMiss(r);
    const out = [];
    for (let n = Math.min(a, b); n <= Math.max(a, b); n++) if (n >= r.from && n <= r.to && !miss.has(n)) out.push(`${r.row}${n}`);
    const first = `${r.row}${a}`;
    return out.includes(first) ? [first, ...out.filter((x) => x !== first)] : out;
  }
  function mvSort() {
    const a = Number($('mvNum').value);
    const b = Number($('mvSeatTo').value);
    if (!a || !b) return false;
    if (b === a) { $('mvSeatTo').value = ''; return true; }
    if (b < a) {
      $('mvNum').value = String(b); $('mvSeatTo').value = String(a);
      [$('mvNum'), $('mvSeatTo')].forEach((el) => { el.classList.remove('swapped'); void el.offsetWidth; el.classList.add('swapped'); });
      return true;
    }
    return false;
  }
  function mvLabelOf(list) {
    if (list.length < 2) return list[0] || '';
    const row = list[0].replace(/\d+$/, '');
    const nums = list.map((x) => Number(x.replace(/^[A-Z]+/, ''))).sort((x, y) => x - y);
    return list.every((x) => x.startsWith(row) && /^\d+$/.test(x.slice(row.length))) && nums.every((n, i) => !i || n === nums[i - 1] + 1)
      ? `${row}${nums[0]}–${row}${nums[nums.length - 1]}` : list.join(', ');
  }
  // Live: kerusi yang sudah ada pesanan orang lain di tayangan yang dipilih (kelabu di pelan).
  let mvSock = null;
  let mvBusy = new Set();
  let mvOff = new Set(); // kerusi rosak / ditutup admin
  let mvBusyFor = 0;
  let mvClash = [];
  function mvWatch() {
    const sid = mvPick ? mvPick.id : 0;
    if (!mvSock || sid === mvBusyFor) return;
    mvBusyFor = sid; mvBusy = new Set(); mvOff = new Set();
    mvSock.emit('seats:watch', sid);
  }
  function mvDrawPlan(list) {
    const box = $('mvPlanBox');
    if (!mvPick || !mvPick.rows || !mvPick.rows.length) { box.hidden = true; mvClash = []; return; }
    mvWatch();
    box.hidden = false;
    SP.seatPlan($('mvPlan'), mvPick.rows, new Set(list), mvSeat(), $('mvRow').value, { busy: mvBusy, off: mvOff });
    mvClash = list.filter((x) => mvBusy.has(x) || mvOff.has(x));
    $('mvPick').hidden = !list.length;
    if (list.length) {
      const over = list.length > mvMax;
      const warn = mvClash.length ? t(mvOff.has(mvClash[0]) ? 'Kerusi {seat} rosak / ditutup buat sementara waktu. Sila pilih kerusi lain.' : 'Kerusi {seat} sudah ada pesanan yang sedang diproses.', { seat: mvClash.join(', ') }) : over ? t('Maksimum {n} kerusi', { n: mvMax }) : '';
      $('mvPick').innerHTML = `<b>${esc(mvLabelOf(list))}</b> <span>${esc(t(list.length > 1 ? '{n} kerusi · hantar ke {seat}' : '1 kerusi', { n: list.length, seat: mvSeat() }))}</span>${warn ? `<em>${esc(warn)}</em>` : ''}`;
      $('mvPick').classList.toggle('over', over || mvClash.length > 0);
    }
  }
  function mvCheck() {
    const r = mvCurRow();
    $('mvHint').textContent = r ? t('Baris {row}: kerusi {from} hingga {to}', { row: r.row, from: r.from, to: r.to }) : '';
    $('mvSeatToBox').hidden = mvMax < 2;
    const n = Number($('mvNum').value);
    const to = Number($('mvSeatTo').value);
    const list = mvSeats();
    const outOf = (x) => !r || x < r.from || x > r.to || mvMiss(r).has(x);
    const bad = !r || !n || outOf(n) || (to && (to < r.from || to > r.to)) || !list.length || list.length > mvMax;
    const before = (order.seats && order.seats.length ? order.seats : [order.seat]).join(',');
    const same = mvPick && order && mvPick.id === order.showing_id && list.join(',') === before;
    $('mvGo').disabled = bad || same;
    $('mvTo').hidden = bad || same;
    if (!bad && !same) $('mvTo').innerHTML = `<span>${esc(order.hall_name)} · ${esc(order.seat_label || order.seat)}</span><b aria-hidden="true">→</b><strong>${esc(mvPick.hall_name)} · ${esc(mvLabelOf(list))}</strong>`;
    mvDrawPlan(list);
    if (mvClash.length) { $('mvGo').disabled = true; $('mvTo').hidden = true; }
  }
  async function openMv() {
    closeSc();
    $('mvErr').hidden = true;
    $('mvNow').textContent = t('Sekarang: {hall}, kerusi {seat}', { hall: order.hall_name, seat: order.seat_label || order.seat });
    const [sh, info] = await Promise.all([
      api('/api/public/showings').catch(() => []),
      api('/api/public/info').catch(() => ({})),
    ]);
    mvShowings = sh;
    mvMax = Math.max(1, Number(info.group_max) || 1);
    // Tayangan semasa sentiasa ada (walaupun sudah ditutup untuk pesanan baru).
    if (!mvShowings.some((s) => s.id === order.showing_id)) {
      mvShowings.unshift({ id: order.showing_id, hall_name: order.hall_name, film: order.film || '', start: '', rows: order.rows });
    }
    mvPick = mvShowings.find((s) => s.id === order.showing_id);
    // Isi sendiri dengan kerusi sekarang (kumpulan: Dari = terkecil, Hingga = terbesar dalam baris sama).
    const cur = (order.seats && order.seats.length ? order.seats : [order.seat]).map((x) => /^([A-Z]+)(\d+)$/i.exec(x)).filter(Boolean);
    const sameRow = cur.length && cur.every((m) => m[1] === cur[0][1]);
    const nums = cur.map((m) => Number(m[2]));
    $('mvNum').value = ''; $('mvSeatTo').value = '';
    if (cur.length) $('mvRow').value = cur[0][1];
    mvPaintHalls();
    if (cur.length) {
      $('mvRow').value = cur[0][1];
      $('mvNum').value = String(sameRow ? Math.min(...nums) : nums[0]);
      if (sameRow && nums.length > 1 && mvMax > 1) $('mvSeatTo').value = String(Math.max(...nums));
      mvCheck();
    }
    $('mvSheet').hidden = false;
    document.documentElement.classList.add('sheet-open');
  }
  $('mvBtn').addEventListener('click', openMv);
  $('scMove').addEventListener('click', openMv);
  $('mvHalls').addEventListener('click', (e) => {
    const b = e.target.closest('[data-s]');
    if (!b) return;
    mvPick = mvShowings.find((s) => String(s.id) === b.dataset.s) || mvPick;
    mvPaintHalls();
  });
  $('mvRow').addEventListener('change', () => { $('mvErr').hidden = true; mvCheck(); });
  $('mvNum').addEventListener('input', () => { $('mvErr').hidden = true; mvCheck(); });
  $('mvSeatTo').addEventListener('input', () => { $('mvErr').hidden = true; mvCheck(); });
  ['mvNum', 'mvSeatTo'].forEach((k) => $(k).addEventListener('blur', () => { if (mvSort()) mvCheck(); }));
  // Pelan kerusi paparan sahaja (tidak boleh ditekan): elak tersalah kerusi. Pilih guna Baris / Nombor / Hingga.
  $('mvKeep').addEventListener('click', closeMv);
  $('mvSheet').addEventListener('click', (e) => { if (e.target === $('mvSheet')) closeMv(); });
  $('mvGo').addEventListener('click', async () => {
    if (mvSort()) mvCheck();
    if ($('mvGo').disabled) return;
    $('mvGo').disabled = true;
    try {
      const out = await api(`/api/public/orders/${encodeURIComponent(id)}/move`, { method: 'POST', body: { t: tok, showingId: mvPick.id, seat: mvSeat(), seats: mvSeats() } });
      closeMv();
      render(out);
      SP.toast(t('Kerusi ditukar. Candy bar sudah dimaklumkan.'));
    } catch (err) {
      $('mvErr').textContent = err.message; $('mvErr').hidden = false;
      mvCheck();
    }
  });

  // ---------- resit (gambar PNG) selepas pesanan sampai ----------
  let rcBlob = null;
  function receiptCanvas(o) {
    const W = 720, P = 48, scale = 2;
    const font = getComputedStyle(document.body).fontFamily;
    const cinema = (document.querySelector('[data-cinema]') || {}).textContent || 'JustScan';
    const c = document.createElement('canvas');
    const g = c.getContext('2d');
    const f = (w, size) => `${w} ${size}px ${font}`;
    // Pecah teks panjang ikut lebar.
    const wrap = (text, w, size, weight = 400) => {
      g.font = f(weight, size);
      const out = []; let line = '';
      for (const word of String(text).split(' ')) {
        const tryLine = line ? `${line} ${word}` : word;
        if (g.measureText(tryLine).width > w && line) { out.push(line); line = word; } else line = tryLine;
      }
      if (line) out.push(line);
      return out;
    };
    const d = new Date(o.times.delivered || o.times.created);
    const date = d.toLocaleDateString(SP.LANG === 'en' ? 'en-MY' : 'ms-MY', { day: 'numeric', month: 'short', year: 'numeric' });
    const rows = o.items.map((i) => ({
      name: wrap(`${i.name}${i.size ? ` (${i.size})` : ''}`, W - P * 2 - 230, 26, 700),
      opts: i.options ? wrap(i.options, W - P * 2 - 230, 21) : [],
      qty: i.qty, cents: i.line_cents,
    }));
    // Lukis dua kali: kali pertama untuk dapat tinggi sebenar, kali kedua pada saiz itu.
    const paint = (H) => {
    c.width = W * scale; c.height = H * scale;
    g.setTransform(scale, 0, 0, scale, 0, 0);
    // Latar kertas resit + hujung bergerigi.
    g.fillStyle = '#1a0a10'; g.fillRect(0, 0, W, H);
    g.fillStyle = '#fffaf0';
    g.beginPath(); g.moveTo(24, 20);
    for (let x = 24; x < W - 24; x += 24) { g.lineTo(x + 12, 32); g.lineTo(x + 24, 20); }
    g.lineTo(W - 24, H - 20);
    for (let x = W - 24; x > 24; x -= 24) { g.lineTo(x - 12, H - 32); g.lineTo(x - 24, H - 20); }
    g.closePath(); g.fill();
    let y = 92;
    const text = (s, x, size, weight = 400, color = '#241016', align = 'left') => { g.font = f(weight, size); g.fillStyle = color; g.textAlign = align; g.fillText(s, x, y); };
    const dash = () => { g.strokeStyle = '#c9b9a6'; g.setLineDash([8, 8]); g.lineWidth = 2; g.beginPath(); g.moveTo(P, y); g.lineTo(W - P, y); g.stroke(); g.setLineDash([]); };
    text('🍿', W / 2, 44, 400, '#000', 'center'); y += 46;
    text(cinema.trim().toUpperCase(), W / 2, 30, 900, '#c21a3a', 'center'); y += 30;
    text(t('Resit pesanan ke kerusi'), W / 2, 22, 500, '#6b5a50', 'center'); y += 34;
    dash(); y += 44;
    const kv = (k, v, big) => { text(k, P, 22, 500, '#6b5a50'); text(v, W - P, big ? 30 : 24, big ? 900 : 700, '#241016', 'right'); y += big ? 44 : 38; };
    kv(t('Pesanan'), `#${o.number}`, true);
    kv(t('Tarikh'), `${date}, ${clock(o.times.delivered || o.times.created)}`);
    kv(t('Dewan'), o.hall_name);
    kv(t('Kerusi'), o.seat_label || o.seat);
    if (o.customer_name) kv(t('Nama'), o.customer_name);
    if (o.runner_name) kv(t('Dihantar oleh'), o.runner_name);
    y += 2; dash(); y += 42;
    for (const r of rows) {
      r.name.forEach((ln, i) => { text(ln, P, 26, 700); if (i === 0) { text(`×${r.qty}`, W - P - 150, 26, 700, '#6b5a50', 'right'); text(rm(r.cents), W - P, 26, 700, '#241016', 'right'); } y += 34; });
      r.opts.forEach((ln) => { text(ln, P + 4, 21, 400, '#8a776b'); y += 28; });
      y += 18;
    }
    dash(); y += 52;
    text(t('Jumlah'), P, 30, 900); text(rm(o.total_cents), W - P, 38, 900, '#c21a3a', 'right'); y += 46;
    const how = PAY_LABEL[o.paid_method || o.payment_method] || '';
    text(o.paid ? t('Dibayar: {how}', { how }) : t('Bayaran: {how}', { how }), P, 22, 600, o.paid ? '#18864b' : '#6b5a50'); y += 56;
    text(t('Terima kasih & selamat menonton!'), W / 2, 24, 800, '#241016', 'center'); y += 30;
    text('justscan.my', W / 2, 20, 500, '#8a776b', 'center');
    return y;
    };
    paint(paint(4000) + 64);
    return c;
  }
  async function openReceipt() {
    const c = receiptCanvas(order);
    $('rcImg').src = c.toDataURL('image/png');
    rcBlob = await new Promise((r) => c.toBlob(r, 'image/png'));
    $('rcSheet').hidden = false;
    document.documentElement.classList.add('sheet-open');
  }
  const closeRc = () => { $('rcSheet').hidden = true; document.documentElement.classList.remove('sheet-open'); };
  $('rcBtn').addEventListener('click', openReceipt);
  $('rcClose').addEventListener('click', closeRc);
  $('rcSheet').addEventListener('click', (e) => { if (e.target === $('rcSheet')) closeRc(); });
  $('rcSave').addEventListener('click', async () => {
    if (!rcBlob) return;
    const name = `resit-${order.number}.png`;
    const file = new File([rcBlob], name, { type: 'image/png' });
    // Telefon: kongsi terus (iPhone ada "Simpan Imej"). Komputer: muat turun fail.
    try {
      if (navigator.canShare && navigator.canShare({ files: [file] })) { await navigator.share({ files: [file], title: name }); return; }
    } catch (err) { if (err && err.name === 'AbortError') return; }
    const a = document.createElement('a');
    a.href = URL.createObjectURL(rcBlob); a.download = name;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  });

  // ---------- rating selepas sampai ----------
  let rateKey = '';
  let rateStars = 0;
  function paintRate(o) {
    const box = $('rateBox');
    const show = o.status === 'delivered';
    box.hidden = !show;
    const key = !show ? '' : o.rating ? `done${o.rating.stars}` : 'ask';
    if (key === rateKey) return; // jangan lukis semula semasa penonton menaip
    rateKey = key;
    if (!show) { box.innerHTML = ''; return; }
    const starsHtml = (n, btn) => [1, 2, 3, 4, 5].map((i) => btn
      ? `<button type="button" class="star${i <= n ? ' on' : ''}" data-star="${i}" aria-label="${t('{n} bintang', { n: i })}" aria-pressed="${i <= n}">★</button>`
      : `<span class="star${i <= n ? ' on' : ''}" aria-hidden="true">★</span>`).join('');
    if (o.rating) {
      box.innerHTML = `<div class="rate-done"><div class="stars" role="img" aria-label="${t('{n} bintang', { n: o.rating.stars })}">${starsHtml(o.rating.stars)}</div>
        <b>${t('Terima kasih atas rating anda!')}</b>${o.rating.note ? `<small class="muted">“${esc(o.rating.note)}”</small>` : ''}</div>`;
      return;
    }
    rateStars = 0;
    box.innerHTML = `<b class="rate-q">${t('Macam mana servis kami?')}</b>
      <div class="stars big" id="rateStars" role="group" aria-label="${t('Rating')}">${starsHtml(0, true)}</div>
      <p class="rate-word small muted" id="rateWord">${t('Ketik bintang')}</p>
      <textarea class="input" id="rateNote" maxlength="200" rows="2" placeholder="${t('Komen (pilihan), cth. runner sangat cepat')}" hidden></textarea>
      <button class="btn primary block" id="rateSend" type="button" disabled>${t('Hantar rating')}</button>
      <p class="error" id="rateErr" hidden></p>`;
  }
  const RATE_WORD = ['', 'Teruk', 'Kurang baik', 'Okey', 'Bagus', 'Terbaik!'];
  $('rateBox').addEventListener('click', async (e) => {
    const s = e.target.closest('[data-star]');
    if (s) {
      rateStars = Number(s.dataset.star);
      $('rateStars').querySelectorAll('[data-star]').forEach((b) => {
        const on = Number(b.dataset.star) <= rateStars;
        b.classList.toggle('on', on);
        b.setAttribute('aria-pressed', on);
      });
      $('rateWord').textContent = t(RATE_WORD[rateStars]);
      $('rateNote').hidden = false;
      $('rateSend').disabled = false;
      return;
    }
    if (e.target.closest('#rateSend') && rateStars) {
      $('rateSend').disabled = true;
      try {
        const out = await api(`/api/public/orders/${encodeURIComponent(id)}/rate`, { method: 'POST', body: { t: tok, stars: rateStars, note: $('rateNote').value } });
        render(out);
      } catch (err) {
        $('rateErr').textContent = err.message; $('rateErr').hidden = false; $('rateSend').disabled = false;
      }
    }
  });

  function paintNudge() {
    const box = $('nudgeBox');
    const o = order;
    const n = o && o.nudge;
    if (!n || !n.after || !['new', 'preparing'].includes(o.status)) { box.hidden = true; return; }
    let html = '';
    if (n.at && (n.ack || o.status !== 'new')) {
      html = `<div class="nb-row"><span class="nb-ico" aria-hidden="true">✅</span><div><b>${t('Candy bar dah terima panggilan anda')}</b><div class="small muted">${t('Pesanan anda sedang diuruskan sekarang. Terima kasih kerana bersabar.')}</div></div></div>`;
    } else if (n.at) {
      html = `<div class="nb-row calling"><span class="nb-ico" aria-hidden="true">🔔</span><div><b>${t('Candy bar sedang dipanggil…')}</b><div class="small muted">${t('Siren sedang berbunyi di candy bar.')}</div></div></div>`;
    } else if (o.status === 'new' && Date.now() >= n.after) {
      html = `<div class="nb-row"><span class="nb-ico" aria-hidden="true">⏳</span><div><b>${t('Lama sangat?')}</b><div class="small muted">${t('Pesanan anda belum mula disediakan. Tekan butang ini sekali untuk bunyikan siren di candy bar.')}</div></div></div>
        <button class="btn block nudge-btn" id="nudgeBtn" type="button">🚨 ${t('Panggil candy bar')}</button>`;
    }
    box.hidden = !html;
    if (box.dataset.html !== html) { box.dataset.html = html; box.innerHTML = html; }
  }
  $('nudgeBox').addEventListener('click', async (e) => {
    if (!e.target.closest('#nudgeBtn') || nudging) return;
    if (!confirm(t('Bunyikan siren di candy bar untuk pesanan anda?'))) return;
    nudging = true;
    e.target.closest('#nudgeBtn').disabled = true;
    try { render(await api(`/api/public/orders/${encodeURIComponent(id)}/nudge`, { method: 'POST', body: { t: tok } })); }
    catch (err) { SP.toast(err.message); load().catch(() => {}); }
    nudging = false;
  });
  setInterval(paintNudge, 5000);

  function fail(msg) {
    $('loading').hidden = true;
    $('err').textContent = msg;
    $('err').hidden = false;
  }

  if (!id || !tok) return fail(t('Pautan pesanan tidak lengkap.'));
  if (q.get('added')) {
    setTimeout(() => SP.toast(t('Item ditambah ke pesanan anda!')), 400);
    history.replaceState(null, '', `${location.pathname}?id=${encodeURIComponent(id)}&t=${encodeURIComponent(tok)}`);
  }

  const load = () => api(`/api/public/orders/${encodeURIComponent(id)}?t=${encodeURIComponent(tok)}`).then(render);
  load().catch((e) => fail(e.message));

  // Kemas kini langsung; muat semula setiap 30 saat sebagai sandaran.
  if (window.io) {
    const socket = window.io();
    const watch = () => socket.emit('watch', { id: Number(id), t: tok });
    socket.on('connect', () => { watch(); if (mvBusyFor) socket.emit('seats:watch', mvBusyFor); });
    socket.on('order', render);
    mvSock = socket;
    socket.on('seats', (m) => {
      if (!m || !mvPick || m.showing !== mvPick.id) return;
      // Kerusi pesanan sendiri bukan "orang lain": boleh kekal / tukar dalam kumpulan sendiri.
      const own = new Set(order && order.showing_id === m.showing ? (order.seats && order.seats.length ? order.seats : [order.seat]) : []);
      mvBusy = new Set([...(m.one ? m.taken || [] : []), ...(m.blocked || [])].filter((x) => !own.has(x)));
      mvOff = new Set(m.off || []);
      if (!$('mvSheet') || !$('mvSheet').hidden) mvCheck();
    });
  }
  setInterval(() => {
    if (!order || !['delivered', 'cancelled'].includes(order.status)) load().catch(() => {});
  }, 30000);
})();
