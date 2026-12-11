// Ilustrasi makanan (SVG) untuk menu, poster dan status pesanan.
// Gambar dipilih ikut nama dan penerangan item, jadi item baru dari Excel terus dapat gambar yang sesuai.
(function () {
  const SP = (window.SP = window.SP || {});

  // ---------- bahagian kecil: setiap satu dilukis dalam kotak 60 x 70, tapak di (30, 70) ----------
  const KERNELS = {
    classic: ['#fff8e1', '#ffeeb8', '#fffdf5', '#f7e2a2'],
    caramel: ['#e9a63d', '#cf7f1f', '#f5c46a', '#b8691a'],
    butter: ['#ffe68a', '#ffd84d', '#fff3bf', '#f5c935'],
  };
  const POPS = [[14, 24, 7], [22, 17, 8], [31, 13, 8.5], [40, 17, 8], [47, 24, 7], [19, 27, 6.5], [29, 22, 7.5], [38, 25, 7], [25, 9, 6], [36, 8, 6], [10, 29, 5], [50, 29, 5]];

  function bucket(flavour = 'classic', popping = false) {
    const k = KERNELS[flavour] || KERNELS.classic;
    const top = [8, 16.8, 25.6, 34.4, 43.2, 52];
    const bot = [13, 19.8, 26.6, 33.4, 40.2, 47];
    let stripes = '';
    for (let i = 0; i < 5; i++) {
      stripes += `<path d="M${top[i]} 30L${top[i + 1]} 30L${bot[i + 1]} 70L${bot[i]} 70Z" fill="${i % 2 ? '#fff4ef' : '#d8233f'}"/>`;
    }
    const pops = POPS.map(([x, y, r], i) => `<g${popping ? ` class="pop pop${i % 4}"` : ''}><circle cx="${x}" cy="${y}" r="${r}" fill="${k[i % 4]}"/><circle cx="${x - r * 0.35}" cy="${y - r * 0.35}" r="${r * 0.32}" fill="#fff" opacity=".55"/></g>`).join('');
    return `${pops}${stripes}<path d="M8 30h44l-0.6 4H8.6z" fill="#000" opacity=".12"/><rect x="5" y="26" width="50" height="6" rx="3" fill="#fff4ef"/><rect x="5" y="29.5" width="50" height="2.5" rx="1.2" fill="#d8233f"/><path d="M13 70h34l.3-2.5H12.7z" fill="#000" opacity=".15"/>`;
  }

  function cup(color = '#d8233f') {
    return `<path d="M36 19 43 1" stroke="#ffcc33" stroke-width="4.5" stroke-linecap="round"/><path d="M37.4 15.2 39.6 9.4" stroke="#fff" stroke-width="4.5" stroke-dasharray="2 3"/>
      <path d="M13 22h34l-4.6 48H17.6z" fill="${color}"/><path d="M13 22h7l2.8 48h-5.2z" fill="#fff" opacity=".18"/>
      <path d="M14.6 40c6 4 24.8 4 30.8 0l-.9 9c-6 4-23 4-29 0z" fill="#fff" opacity=".92"/><circle cx="30" cy="44.6" r="3.4" fill="${color}"/>
      <rect x="10" y="16" width="40" height="7" rx="3.5" fill="#f4f1f2"/><path d="M15 16c2-6 28-6 30 0z" fill="#e7e1e3"/>`;
  }

  function coffee() {
    return `<g class="steam" stroke="#fff" stroke-width="2.6" stroke-linecap="round" fill="none" opacity=".7"><path d="M24 14c-4-4 4-6 0-11"/><path d="M33 14c-4-4 4-6 0-11"/></g>
      <path d="M15 26h30l-4 44H19z" fill="#fbf7f2"/><path d="M15.9 38h28.2l-1.6 17H17.5z" fill="#8a5330"/><text x="30" y="50.6" text-anchor="middle" font-size="9" font-weight="800" fill="#fbe3c8" font-family="system-ui,sans-serif">☕</text>
      <rect x="12" y="20" width="36" height="7" rx="3.5" fill="#5b3420"/><rect x="17" y="17" width="26" height="5" rx="2.5" fill="#6d4128"/>`;
  }

  function bottle() {
    return `<rect x="24" y="4" width="12" height="7" rx="2" fill="#1f6fb8"/><path d="M25 11h10l5 9v-1H20v1z" fill="#cfeaff"/>
      <rect x="19" y="18" width="22" height="52" rx="8" fill="#d6eeff"/><rect x="22" y="22" width="4" height="44" rx="2" fill="#fff" opacity=".7"/>
      <rect x="19" y="38" width="22" height="14" fill="#2f8fd8"/><path d="M26 45c2-3 6-3 8 0" stroke="#fff" stroke-width="2" fill="none" stroke-linecap="round"/>`;
  }

  function chips() {
    const star = (x, y, s) => `<path transform="translate(${x} ${y}) scale(${s})" d="M0-6 1.8-1.9 6.3-1.9 2.7.8 4 5.2 0 2.6-4 5.2-2.7.8-6.3-1.9-1.8-1.9z" fill="#d8233f"/>`;
    return `<path d="M10 12Q30 7 50 12L53 66Q30 71 7 66Z" fill="#f2b82d"/><path d="M10 12Q30 7 50 12l.5 8Q30 15 9.6 20z" fill="#d8233f"/>
      <path d="M7.4 60Q30 65 52.6 60L53 66Q30 71 7 66Z" fill="#d8233f"/><path d="M14 16l2 46" stroke="#fff" stroke-width="3" opacity=".35" stroke-linecap="round"/>
      ${star(30, 36, 1.5)}${star(20, 48, 0.8)}${star(41, 49, 0.9)}<ellipse cx="30" cy="36" rx="13" ry="12" fill="none" stroke="#fff" stroke-width="1.5" opacity=".6"/>`;
  }

  // Bekas kertas (untuk snek goreng)
  const boat = (fill = '#d8233f') => `<path d="M4 48h52l-5 22H9z" fill="${fill}"/><path d="M4 48h52l-.8 3.6H4.8z" fill="#fff" opacity=".85"/><path d="M14 55v11M22 55v12M30 55v12M38 55v12M46 55v11" stroke="#fff" stroke-width="2" opacity=".25"/>`;

  function nachos() {
    const tri = (x, y, r) => `<path transform="translate(${x} ${y}) rotate(${r})" d="M0-15 13 9H-13Z" fill="#f2b33a" stroke="#d98d1c" stroke-width="1.5" stroke-linejoin="round"/>`;
    return `${tri(16, 38, -18)}${tri(28, 32, 8)}${tri(40, 37, 28)}${tri(22, 42, 40)}${boat('#2b8a4b')}
      <path d="M38 53h18l-2 13H40z" fill="#fff"/><ellipse cx="47" cy="53" rx="9" ry="3" fill="#ffc531"/><path d="M40 54c2 4 4 0 6 4" stroke="#ffc531" stroke-width="3" fill="none" stroke-linecap="round"/>`;
  }

  function mandu(spicy = false) {
    const one = (x, y, s) => `<g transform="translate(${x} ${y}) scale(${s})"><path d="M-14 4C-14-10 14-10 14 4Z" fill="#f8ead2"/><path d="M-14 4C-12 7 12 7 14 4Z" fill="#e8cfa6"/><path d="M-8-4l2 5M-2-6l1 6M4-6l-1 6M9-4l-2 5" stroke="#d9bd8c" stroke-width="1.6" stroke-linecap="round"/></g>`;
    return `${one(18, 40, 1)}${one(42, 40, 1)}${one(30, 34, 1.08)}${spicy ? '<path d="M14 45q16-6 32 0" stroke="#d8233f" stroke-width="3" fill="none" stroke-linecap="round"/>' : ''}${boat()}`;
  }

  function minis() {
    const s = (x, y, r) => `<g transform="translate(${x} ${y}) rotate(${r})"><rect x="-4" y="-15" width="8" height="30" rx="4" fill="#c8562a"/><rect x="-2.2" y="-12" width="2.4" height="18" rx="1.2" fill="#fff" opacity=".35"/></g>`;
    return `${s(16, 36, -20)}${s(26, 32, -6)}${s(35, 32, 8)}${s(44, 36, 22)}${s(30, 40, 0)}${boat()}`;
  }

  function nuggets() {
    const n = (x, y, r, s = 1) => `<g transform="translate(${x} ${y}) rotate(${r}) scale(${s})"><path d="M-10-5C-8-11 6-11 10-6S12 7 4 8-12 7-11 1z" fill="#e3a447"/><circle cx="-3" cy="-3" r="1.2" fill="#b8741f"/><circle cx="4" cy="1" r="1.2" fill="#b8741f"/><circle cx="1" cy="-6" r="1" fill="#f6cf85"/></g>`;
    return `${n(17, 39, -15)}${n(41, 39, 20)}${n(29, 33, 5, 1.1)}${n(24, 42, 0)}${n(36, 43, -8)}${boat()}`;
  }

  function tofu() {
    const c = (y) => `<rect x="-8" y="${y}" width="16" height="12" rx="3" fill="#f1c66e"/><rect x="-6" y="${y + 2}" width="12" height="4" rx="2" fill="#fff" opacity=".35"/>`;
    const stick = (x, r) => `<g transform="translate(${x} 0) rotate(${r} 0 60)"><path d="M0 4V62" stroke="#c8a06a" stroke-width="2.5" stroke-linecap="round"/>${c(10)}${c(24)}${c(38)}</g>`;
    return `${stick(20, -10)}${stick(40, 10)}${boat()}`;
  }

  function hotdog() {
    return `<path d="M6 46c0-10 48-10 48 0v4c0 12-48 12-48 0z" fill="#e2a052"/>
      <rect x="3" y="34" width="54" height="13" rx="6.5" fill="#b9432b"/><rect x="8" y="36" width="40" height="3" rx="1.5" fill="#fff" opacity=".3"/>
      <path d="M8 40l5-4 5 4 5-4 5 4 5-4 5 4 5-4 5 4" stroke="#ffd23f" stroke-width="2.6" fill="none" stroke-linecap="round" stroke-linejoin="round"/>
      <path d="M6 47c4 6 44 6 48 0" stroke="#c98336" stroke-width="2" fill="none"/>`;
  }

  function bun() {
    return `<path d="M6 60C6 30 54 30 54 60c0 6-48 6-48 0z" fill="#d48a3a"/><path d="M12 48C16 36 30 34 38 37" stroke="#fff" stroke-width="3" opacity=".3" fill="none" stroke-linecap="round"/>
      <g fill="#fff4dc"><ellipse cx="22" cy="44" rx="1.6" ry=".9"/><ellipse cx="31" cy="40" rx="1.6" ry=".9"/><ellipse cx="40" cy="45" rx="1.6" ry=".9"/><ellipse cx="28" cy="50" rx="1.6" ry=".9"/><ellipse cx="37" cy="52" rx="1.6" ry=".9"/></g>
      <path d="M6 60c0 6 48 6 48 0" fill="#a8652a"/>`;
  }

  function pizza() {
    return `<path d="M30 70 6 18Q30 8 54 18Z" fill="#f2c14e"/><path d="M6 18Q30 8 54 18l-2.4 5.2Q30 14 8.4 23.2Z" fill="#c9822f"/>
      <path d="M10 26Q30 18 50 26L30 66Z" fill="#ffd761"/><g fill="#c8372d"><circle cx="24" cy="32" r="4.5"/><circle cx="36" cy="34" r="4"/><circle cx="30" cy="46" r="4"/></g>
      <g fill="#2b8a4b"><circle cx="31" cy="27" r="1.6"/><circle cx="22" cy="42" r="1.4"/><circle cx="38" cy="44" r="1.4"/></g>`;
  }

  function fries() {
    const f = (x, h, r) => `<rect x="${x}" y="${50 - h}" width="5" height="${h + 6}" rx="1.5" fill="#ffd34d" transform="rotate(${r} ${x} 50)"/>`;
    return `${f(15, 30, -10)}${f(21, 38, -4)}${f(27, 42, 0)}${f(33, 40, 4)}${f(39, 34, 8)}${f(24, 28, 2)}${f(35, 26, -3)}
      <path d="M12 38h36l-4 32H16z" fill="#d8233f"/><path d="M12 38q18 10 36 0l-1 6q-17 9-34 0z" fill="#b51a33"/><circle cx="30" cy="56" r="5" fill="#ffcc33"/>`;
  }

  const PARTS = { pizza, fries, bucket, cup, coffee, bottle, chips, nachos, mandu, minis, nuggets, tofu, hotdog, bun };

  // ---------- senarai ilustrasi yang boleh dipilih admin ----------
  const ITEMS = {
    popcorn_classic: { label: 'Popcorn classic', part: ['bucket', 'classic'] },
    popcorn_caramel: { label: 'Popcorn caramel', part: ['bucket', 'caramel'] },
    popcorn_butter: { label: 'Popcorn butter', part: ['bucket', 'butter'] },
    chips: { label: 'Chips (paket)', part: ['chips'] },
    nachos: { label: 'Nachos + dip', part: ['nachos'] },
    mandu: { label: 'Mandu / dumpling', part: ['mandu'] },
    mandu_pedas: { label: 'Mandu pedas', part: ['mandu', true] },
    minis: { label: 'Sosej mini', part: ['minis'] },
    nuggets: { label: 'Nugget', part: ['nuggets'] },
    tofu: { label: 'Tofu / cucuk', part: ['tofu'] },
    hotdog: { label: 'Hot dog', part: ['hotdog'] },
    pizza: { label: 'Pizza', part: ['pizza'] },
    fries: { label: 'Kentang goreng', part: ['fries'] },
    bun: { label: 'Roti / bun', part: ['bun'] },
    cup: { label: 'Cawan merah', part: ['cup', '#d8233f'] },
    cup_blue: { label: 'Cawan biru', part: ['cup', '#1f6fb8'] },
    cup_green: { label: 'Cawan hijau', part: ['cup', '#2b8a4b'] },
    coffee: { label: 'Kopi / panas', part: ['coffee'] },
    bottle: { label: 'Botol mineral', part: ['bottle'] },
  };
  const FOODS = Object.keys(ITEMS);
  const DRINKS = ['cup', 'cup_blue', 'cup_green', 'coffee', 'bottle'];

  // Warna latar: [terang, gelap]. "auto" ikut makanan pertama.
  const COLORS = {
    kuning: ['#ffe9a6', '#f6b93b'], oren: ['#ffe3a1', '#f08c2b'], merah: ['#ffd0d8', '#e2405c'], pic: ['#fde3d3', '#e38a6a'],
    hijau: ['#d9f0c4', '#6fb35a'], biru: ['#d7efff', '#4aa3e8'], coklat: ['#ecdccb', '#9b6a45'], ungu: ['#e6dcf7', '#8a6bc9'],
  };
  const AUTO_BG = {
    bucket: 'kuning', chips: 'oren', nachos: 'hijau', mandu: 'pic', minis: 'merah', nuggets: 'kuning', tofu: 'kuning',
    hotdog: 'merah', pizza: 'oren', fries: 'kuning', bun: 'coklat', cup: 'merah', bottle: 'biru', coffee: 'coklat',
  };

  // ---------- kenal pasti isi item dari teks ----------
  const MAINS = [
    [/hot ?dog/, () => 'hotdog'],
    [/pizza/, () => 'pizza'],
    [/fries|kentang/, () => 'fries'],
    [/mandu|dumpling/, (s) => (/spicy|pedas/.test(s) ? 'mandu_pedas' : 'mandu')],
    [/minis|sausage|sosej/, () => 'minis'],
    [/nugget/, () => 'nuggets'],
    [/tofu|fish ?ball|bebola/, () => 'tofu'],
    [/dipper|nacho|\bdip\b/, () => 'nachos'],
    [/golden stars|chips|kerepek/, () => 'chips'],
    [/\bbuns?\b|roti|bites|pastry/, () => 'bun'],
    [/royale|caramel/, () => 'popcorn_caramel'],
    [/butter/, () => 'popcorn_butter'],
    [/popcorn|bertih/, () => 'popcorn_classic'],
  ];

  // Teka ilustrasi dari nama dan penerangan: { m: [makanan], d: [air], bg }
  function guess(item) {
    const name = String(item.name || '').toLowerCase();
    const desc = String(item.description || '').toLowerCase();
    const text = `${name} ${desc}`;
    // Cari semua makanan utama ikut kedudukan dalam teks (penerangan dahulu, sebab ia senarai isi set).
    const found = [];
    for (const src of [desc, name]) {
      for (const [re, make] of MAINS) {
        const m = re.exec(src);
        if (m) found.push({ at: m.index, id: make(src) });
      }
      if (found.length) break;
    }
    found.sort((a, b) => a.at - b.at);
    const mains = [];
    // Satu bucket popcorn sahaja walaupun teks sebut "Royale" dan "popcorn".
    for (const f of found) if (!mains.some((x) => x === f.id || (x.startsWith('popcorn') && f.id.startsWith('popcorn')))) mains.push(f.id);

    const drinks = [];
    if (/hot drink|kopi|coffee|teh tarik|minuman panas/.test(text)) drinks.push('coffee');
    const n = /(\d+)\s*(soft )?drinks?/.exec(desc);
    const cold = n ? Number(n[1]) - (/hot drink/.test(desc) && !/soft drink/.test(desc) ? 1 : 0) : 0;
    for (let i = 0; i < Math.min(2, Math.max(0, cold)); i++) drinks.push(i ? 'cup_blue' : 'cup');
    if (/mineral|air kosong|water/.test(name)) return { m: ['bottle'], d: [], bg: 'auto' };
    if (!mains.length && /drink|minuman|air|soda|coke|sprite|fanta|tea|teh|oren/.test(text)) return { m: ['cup'], d: [], bg: 'auto' };
    if (!mains.length && !drinks.length) mains.push('popcorn_classic');
    return { m: mains.slice(0, 2), d: drinks.slice(0, 2), bg: 'auto' };
  }

  // Ilustrasi yang dipilih admin (lajur "art"), jika tiada guna tekaan.
  function spec(item) {
    let a = item.art;
    if (typeof a === 'string' && a) { try { a = JSON.parse(a); } catch { a = null; } }
    if (!a || typeof a !== 'object') return guess(item);
    const ok = (list, allowed) => (Array.isArray(list) ? list.filter((x) => allowed.includes(x)).slice(0, 2) : []);
    const out = { m: ok(a.m, FOODS), d: ok(a.d, DRINKS), bg: COLORS[a.bg] ? a.bg : 'auto' };
    return out.m.length || out.d.length ? out : guess(item);
  }

  function recipe(item) {
    const s = spec(item);
    return { mains: s.m.map((x) => ITEMS[x].part), drinks: s.d.map((x) => ITEMS[x].part), bg: s.bg };
  }

  const place = (part, x, y, s) => {
    const [name, ...args] = part;
    return `<g transform="translate(${x} ${y}) scale(${s}) translate(-30 -70)">${PARTS[name](...args)}</g>`;
  };

  // Gambar penuh item: kotak 100 x 100 dengan latar, bayang dan susunan makanan + air.
  let uid = 0;
  function food(item, { bg = true, rounded = 22 } = {}) {
    const id = `fa${++uid}`;
    const r = recipe(item);
    let M = r.mains;
    let D = r.drinks;
    if (!M.length && D.length) { M = [D[0]]; D = D.slice(1); } // hanya air: letak di depan
    const first = (M[0] || ['cup'])[0];
    const [c1, c2] = COLORS[r.bg] || COLORS[AUTO_BG[first]] || COLORS.merah;
    let g = '';
    // Air di belakang, makanan di depan.
    if (D.length === 1) g += place(D[0], 70, 80, M.length ? 0.78 : 1.05);
    if (D.length === 2) { g += place(D[0], 26, 78, 0.72); g += place(D[1], 74, 78, 0.72); }
    if (M.length === 1) g += place(M[0], D.length === 1 ? 40 : 50, 90, D.length ? 0.95 : 1.1);
    if (M.length === 2) { g += place(M[0], 33, 91, 0.82); g += place(M[1], 67, 91, 0.82); }
    const shadow = '<ellipse cx="50" cy="91" rx="38" ry="5" fill="#000" opacity=".16"/>';
    const back = bg
      ? `<clipPath id="${id}"><rect width="100" height="100" rx="${rounded}"/></clipPath><g clip-path="url(#${id})"><rect width="100" height="100" fill="${c2}"/><circle cx="34" cy="30" r="58" fill="${c1}" opacity=".85"/><circle cx="84" cy="16" r="6" fill="#fff" opacity=".35"/><circle cx="12" cy="74" r="3.5" fill="#fff" opacity=".35"/></g>`
      : '';
    return `<svg viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">${back}${shadow}${g}</svg>`;
  }

  // Satu bahagian sahaja, cth. bucket popcorn untuk poster atau animasi status.
  const part = (name, args = [], opts = {}) =>
    `<svg viewBox="0 0 60 72" xmlns="http://www.w3.org/2000/svg" aria-hidden="true"${opts.cls ? ` class="${opts.cls}"` : ''}>${PARTS[name](...args)}</svg>`;

  // Lencana dari penerangan ("Best seller", "New").
  function badges(item) {
    const d = String(item.description || '');
    const out = [];
    if (/best ?seller|paling laris/i.test(d)) out.push('hot');
    if (/\b(new|baru)\b/i.test(d)) out.push('new');
    return out;
  }
  const cleanDesc = (d) => String(d || '').replace(/[.,]?\s*\b(best ?seller|paling laris|new|baru)\b\.?/gi, '').trim();

  // Watak crew kartun (kaki di y=0, menghadap kanan). tray: bawa dulang popcorn; 'cheer': tangan diangkat, melompat gembira.
  // 'walk': bawa dulang + animasi SMIL (kaki melangkah, badan beralun, dulang bergoyang, bijirin popcorn melompat,
  // garis laju di belakang). SMIL berjalan di Safari iPhone; animasi CSS pada SVG tidak selalu.
  function crew(tray = true) {
    if (tray === 'cheer') return crewCheer();
    const calm = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
    const walk = tray === 'walk' && !calm;
    const st = '.48s';
    const rot = (cx, cy, a, b, dur) => `<animateTransform attributeName="transform" type="rotate" values="${a} ${cx} ${cy};${b} ${cx} ${cy};${a} ${cx} ${cy}" dur="${dur}" repeatCount="indefinite"/>`;
    const blink = calm ? '' : '<animate attributeName="ry" values="1.05;1.05;.15;1.05" keyTimes="0;.93;.96;1" dur="4s" repeatCount="indefinite"/>';
    const kern = (x, y, d, b) => `<circle cx="${x}" cy="${y}" r="1.3" fill="#ffe9a8" opacity="0"><animate attributeName="cy" values="${y};${y - 7};${y - 2}" dur="${d}" begin="${b}" repeatCount="indefinite"/><animate attributeName="opacity" values="0;1;0" dur="${d}" begin="${b}" repeatCount="indefinite"/></circle>`;
    return `<ellipse cx="0" cy="0" rx="7.5" ry="2" fill="#000" opacity=".35">${walk ? '<animate attributeName="rx" values="7.5;6.4;7.5" dur=".24s" repeatCount="indefinite"/>' : ''}</ellipse>
      ${walk ? `<g stroke="#ffcc33" stroke-width="1.1" stroke-linecap="round" opacity=".7"><path d="M-12 -20 h-5"><animate attributeName="opacity" values="0;.9;0" dur=".5s" repeatCount="indefinite"/></path><path d="M-11 -14 h-7"><animate attributeName="opacity" values="0;.9;0" dur=".5s" begin=".25s" repeatCount="indefinite"/></path></g>` : ''}
      <path class="leg l" d="M-2.6 -11 L-3 -1.2" stroke="#2a1f24" stroke-width="3.4" stroke-linecap="round">${walk ? rot(-2.6, -11, -26, 26, st) : ''}</path>
      <path class="leg r" d="M2.6 -11 L3 -1.2" stroke="#2a1f24" stroke-width="3.4" stroke-linecap="round">${walk ? rot(2.6, -11, 26, -26, st) : ''}</path>
      <g class="bob"><g>${walk ? '<animateTransform attributeName="transform" type="translate" values="0 0;0 -1.5;0 0" dur=".24s" repeatCount="indefinite"/>' : ''}
        <path d="M-7.5 -10 Q-8 -22.5 0 -22.5 Q8 -22.5 7.5 -10 Z" fill="#c21a3a"/>
        <rect x="-7.6" y="-13" width="15.2" height="3" fill="#7d0d22"/>
        <path d="M-2.4 -22.4 L0 -18.6 L2.4 -22.4 Z" fill="#ffcc33"/>
        ${tray ? `<g>${walk ? rot(11.6, -19.2, -5, 5, st) : ''}<path d="M4.5 -18 Q8.5 -15.5 11.5 -19" stroke="#c21a3a" stroke-width="3.2" fill="none" stroke-linecap="round"/>
        <circle cx="11.6" cy="-19.2" r="1.7" fill="#f6c9a0"/>
        <rect x="6.5" y="-21.6" width="13" height="2.2" rx="1.1" fill="#f4f1f2"/>
        <path d="M9 -21.4 L9.8 -28.4 L16.4 -28.4 L15.6 -21.4 Z" fill="#fff"/>
        <path d="M11.4 -21.4 L11.6 -28.4 M13.9 -21.4 L14.1 -28.4" stroke="#c21a3a" stroke-width="1.3"/>
        <circle cx="10.6" cy="-29.2" r="1.8" fill="#ffd86b"/><circle cx="13.1" cy="-30.4" r="2" fill="#ffe9a8"/><circle cx="15.5" cy="-29.2" r="1.8" fill="#ffd86b"/>
        ${walk ? kern(11, -31, '.96s', '0s') + kern(15, -31, '.96s', '.48s') : ''}</g>` : ''}
        <circle cx="0" cy="-28.5" r="6.8" fill="#f6c9a0"/>
        <circle cx="-3.8" cy="-26.4" r="1.3" fill="#ff8a8a" opacity=".55"/><circle cx="4.4" cy="-26.4" r="1.3" fill="#ff8a8a" opacity=".55"/>
        <g><ellipse cx="-2" cy="-29" rx="1.05" ry="1.05" fill="#2a1f24">${blink}</ellipse><ellipse cx="2.7" cy="-29" rx="1.05" ry="1.05" fill="#2a1f24">${blink}</ellipse></g>
        <path d="M-1.6 -26 Q0.6 -24 2.8 -26" stroke="#2a1f24" stroke-width="1" fill="none" stroke-linecap="round"/>
        <path d="M-7 -30 A7 7 0 0 1 7 -30 Z" fill="#7d0d22"/>
        <path d="M4.2 -30.6 H10.6 a1.3 1.3 0 0 1 0 2.6 H4.2 Z" fill="#ffcc33"/>
        <circle cx="-0.4" cy="-33" r="1.3" fill="#ffcc33"/>
      </g></g>`;
  }

  // Selepas berjaya hantar: tiada dulang, dua tangan diangkat melambai, senyum lebar, melompat.
  function crewCheer() {
    // Animasi SVG (SMIL) terus dalam gambar: berjalan di Safari iPhone juga, tidak bergantung pada CSS.
    const calm = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
    const hop = calm ? 6 : 20;
    const dur = calm ? '1.4s' : '0.7s';
    const ease = 'keySplines=".3 0 .5 1;.5 0 .7 1" calcMode="spline" keyTimes="0;.5;1"';
    const wave = (cx, from, to) => `<animateTransform attributeName="transform" type="rotate" values="${from} ${cx} -18;${to} ${cx} -18;${from} ${cx} -18" dur="0.7s" repeatCount="indefinite"/>`;
    return `<ellipse cx="0" cy="0" rx="7.5" ry="2" fill="#000" opacity=".35">
        <animate attributeName="rx" values="7.5;4.2;7.5" dur="${dur}" repeatCount="indefinite" ${ease}/>
        <animate attributeName="opacity" values=".35;.15;.35" dur="${dur}" repeatCount="indefinite" ${ease}/></ellipse>
      <g class="jump">
      <animateTransform attributeName="transform" type="translate" values="0 0;0 -${hop};0 0" dur="${dur}" repeatCount="indefinite" ${ease}/>
      <path d="M-2.6 -11 L-3.4 -1.6" stroke="#2a1f24" stroke-width="3.4" stroke-linecap="round"/>
      <path d="M2.6 -11 L3.4 -1.6" stroke="#2a1f24" stroke-width="3.4" stroke-linecap="round"/>
      <g><path d="M-5.5 -18 Q-10 -22 -10.5 -30" stroke="#c21a3a" stroke-width="3.2" fill="none" stroke-linecap="round"/><circle cx="-10.6" cy="-30.6" r="1.9" fill="#f6c9a0"/>${calm ? '' : wave(-5.5, -14, 14)}</g>
      <g><path d="M5.5 -18 Q10 -22 10.5 -30" stroke="#c21a3a" stroke-width="3.2" fill="none" stroke-linecap="round"/><circle cx="10.6" cy="-30.6" r="1.9" fill="#f6c9a0"/>${calm ? '' : wave(5.5, 14, -14)}</g>
      <path d="M-7.5 -10 Q-8 -22.5 0 -22.5 Q8 -22.5 7.5 -10 Z" fill="#c21a3a"/>
      <rect x="-7.6" y="-13" width="15.2" height="3" fill="#7d0d22"/>
      <path d="M-2.4 -22.4 L0 -18.6 L2.4 -22.4 Z" fill="#ffcc33"/>
      <circle cx="0" cy="-28.5" r="6.8" fill="#f6c9a0"/>
      <circle cx="-3.8" cy="-26.4" r="1.4" fill="#ff8a8a" opacity=".75"/><circle cx="4.4" cy="-26.4" r="1.4" fill="#ff8a8a" opacity=".75"/>
      <path d="M-3.2 -29.6 q1.2 -1.4 2.4 0 M1.6 -29.6 q1.2 -1.4 2.4 0" stroke="#2a1f24" stroke-width="1" fill="none" stroke-linecap="round"/>
      <path d="M-2.4 -26.3 Q0.6 -22.6 3.6 -26.3 Z" fill="#7d0d22"/>
      <path d="M-7 -30 A7 7 0 0 1 7 -30 Z" fill="#7d0d22"/>
      <path d="M4.2 -30.6 H10.6 a1.3 1.3 0 0 1 0 2.6 H4.2 Z" fill="#ffcc33"/>
      <circle cx="-0.4" cy="-33" r="1.3" fill="#ffcc33"/>
      <g fill="#ffcc33"><animate attributeName="opacity" values=".2;1;.2" dur="0.7s" repeatCount="indefinite"/>
        <path d="M-15 -36 l1 2.4 2.4 1 -2.4 1 -1 2.4 -1 -2.4 -2.4 -1 2.4 -1 z"/><path d="M15 -38 l.8 2 2 .8 -2 .8 -.8 2 -.8 -2 -2 -.8 2 -.8 z"/></g>
      </g>
      ${calm ? '' : [[-9, '0s', '#ff6b8a'], [8, '.8s', '#ffcc33'], [1, '1.6s', '#ff8a9a']].map(([x, b, c]) => `<path d="M${x} -40 c-1.6 -2.4 -4.6 -.6 -2.6 1.8 l2.6 2.6 2.6 -2.6 c2 -2.4 -1 -4.2 -2.6 -1.8 z" fill="${c}" opacity="0">
        <animateTransform attributeName="transform" type="translate" values="0 0;${x > 0 ? 3 : -3} -14" dur="2.4s" begin="${b}" repeatCount="indefinite"/>
        <animate attributeName="opacity" values="0;1;0" dur="2.4s" begin="${b}" repeatCount="indefinite"/></path>`).join('')}`;
  }

  SP.art = { crew, food, part, recipe, guess, spec, badges, cleanDesc, PARTS, ITEMS, FOODS, DRINKS, COLORS };
})();
