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

  // Watak crew (vektor, pandangan sisi menghadap kanan): baju seragam navy dengan paip biru muda, lanyard + kad
  // ID, tag nama, seluar navy, kasut hitam. Kaki di y=0, tinggi ~36 unit. Peta balikkan (scale -1) ikut arah.
  // true: berdiri pegang dulang popcorn + air; false: berdiri melambai (candy bar); 'walk': kitaran jalan
  // penuh (pinggul + lutut, tangan berhayun, badan melantun & condong, dulang terbuai, habuk di kaki);
  // 'stroll': jalan perlahan di tempat; 'cheer': melompat gembira, dua tangan ke atas + bintang & hati.
  // Animasi guna SVG SMIL supaya berjalan di Safari iPhone juga (animasi CSS pada SVG tidak selalu).
  const C = { skin: '#f2c29b', skinD: '#dba27c', hair: '#1c1820', shirt: '#24336f', shirtD: '#1a2554', pipe: '#9cc3ff',
    pants: '#1b2452', pantsD: '#121937', shoe: '#101014', tray: '#d9dde5' };
  const SPL = 'calcMode="spline" keyTimes="0;.5;1" keySplines=".45 0 .55 1;.45 0 .55 1"';
  const spl = (n) => Array(n).fill('.45 0 .55 1').join(';');
  // Putaran berulang di sekitar titik (cx, cy). vals = darjah dipisah ';'.
  const rot = (vals, cx, cy, dur, o = {}) => {
    const v = vals.split(';');
    const kt = o.kt || v.map((_, i) => +(i / (v.length - 1)).toFixed(3)).join(';');
    return `<animateTransform attributeName="transform" type="rotate" values="${v.map((a) => `${a} ${cx} ${cy}`).join(';')}" dur="${dur}s" begin="${o.begin || 0}s" repeatCount="indefinite" keyTimes="${kt}" calcMode="spline" keySplines="${spl(v.length - 1)}"/>`;
  };
  const move = (vals, dur, o = {}) => {
    const v = vals.split(';');
    return `<animateTransform attributeName="transform" type="translate" values="${vals}" dur="${dur}s" begin="${o.begin || 0}s" repeatCount="indefinite" keyTimes="${o.kt || v.map((_, i) => +(i / (v.length - 1)).toFixed(3)).join(';')}" calcMode="spline" keySplines="${spl(v.length - 1)}"/>`;
  };
  const HIP = [0.4, -12];
  // Kaki: peha berpusing di pinggul, betis berpusing di lutut (y=-6). a = animasi pinggul, k = animasi lutut.
  const leg = (fill, a = '', k = '', rest = 0) => `<g${rest ? ` transform="rotate(${rest} ${HIP[0]} ${HIP[1]})"` : ''}><g>${a}
      <rect x="-1.5" y="-12.6" width="3.8" height="7.2" rx="1.8" fill="${fill}"/>
      <g>${k}<rect x="-1.3" y="-6.6" width="3.4" height="5.6" rx="1.6" fill="${fill}"/>
        <path d="M-1.5 -1.7 Q-1.6 -.9 -1.6 0 H4.2 Q4.2 -1.7 1.6 -1.7 Z" fill="${C.shoe}"/><path d="M-1.6 -.35 H4.2" stroke="#3a3a44" stroke-width=".5"/></g></g></g>`;
  // Tangan lurus ke bawah dari bahu (sx, sy).
  const arm = (fill, a = '', rest = 0) => `<g${rest ? ` transform="rotate(${rest} .9 -20.6)"` : ''}><g>${a}
      <rect x="-.5" y="-21.6" width="2.9" height="4.6" rx="1.4" fill="${fill}"/><path d="M-.4 -17.3 H2.3" stroke="${C.pipe}" stroke-width=".45"/>
      <rect x="-.1" y="-17.4" width="2.1" height="4.6" rx="1" fill="${C.skin}"/><circle cx=".95" cy="-12.7" r="1.2" fill="${C.skin}"/></g></g>`;
  // Tangan bersendi: lengan atas berpusing di bahu (up), lengan bawah di siku (fo). ua/fa = animasi.
  const jarm = (fill, up, fo, ua = '', fa = '') => `<g transform="rotate(${up} .9 -20.6)"><g>${ua}
      <rect x="-.5" y="-21.6" width="2.9" height="4.8" rx="1.4" fill="${fill}"/><path d="M-.4 -17.1 H2.3" stroke="${C.pipe}" stroke-width=".45"/>
      <g transform="rotate(${fo} .95 -17)"><g>${fa}<rect x="-.1" y="-17.4" width="2.1" height="4.6" rx="1" fill="${C.skin}"/><circle cx=".95" cy="-12.7" r="1.25" fill="${C.skin}"/></g></g></g></g>`;
  // Kepala + badan (tanpa tangan/kaki). blink = kelip mata.
  const body = (blink, happy) => `
      <rect x="-3.6" y="-13.2" width="8.2" height="2.8" rx="1.2" fill="${C.pants}"/>
      <path d="M-3.7 -12.4 L-4.3 -19.4 Q-4.2 -22.5 -1 -22.7 H2.8 Q5.6 -22.5 5.4 -19.4 L4.7 -12.4 Z" fill="${C.shirt}"/>
      <path d="M-3.7 -12.4 L-4.3 -19.4 Q-4.2 -21.4 -2.6 -22.2 L-2.4 -12.4 Z" fill="${C.shirtD}" opacity=".7"/>
      <rect x="-3.8" y="-13.3" width="8.6" height="1.3" rx=".4" fill="#0d0d12"/><rect x="2.7" y="-13.45" width="1.5" height="1.6" rx=".3" fill="#c9ced8"/>
      <path d="M.2 -22.6 L1.6 -20.6 L3 -22.6" fill="none" stroke="${C.pipe}" stroke-width=".55" stroke-linejoin="round"/>
      <path d="M.7 -22.2 L1.5 -17.6 M2.6 -22.2 L1.9 -17.6" stroke="#e9eef8" stroke-width=".4"/>
      <rect x=".6" y="-17.9" width="2.3" height="2.9" rx=".35" fill="#fff"/><rect x=".6" y="-17.9" width="2.3" height=".8" rx=".3" fill="#ffcc33"/>
      <rect x="3.3" y="-20.6" width="1.7" height=".8" rx=".2" fill="#fff"/>
      <rect x=".4" y="-24.6" width="2.2" height="2.4" fill="${C.skinD}"/>
      <g>
        <ellipse cx="1.9" cy="-29.4" rx="5.6" ry="6" fill="${C.skin}"/>
        <circle cx="-1.6" cy="-28.6" r="1.4" fill="${C.skin}"/><path d="M-1.9 -29.3 q.7 .7 0 1.4" stroke="${C.skinD}" stroke-width=".4" fill="none"/>
        <path d="M-3.9 -28.2 Q-4.8 -35.8 2.1 -36 Q8.4 -35.9 7.9 -30.6 Q7.1 -33 4.4 -32.6 Q2.4 -32.4 1.2 -31 Q.2 -29.8 -.6 -30.6 L-1.2 -27.4 Q-3 -26.6 -3.9 -28.2 Z" fill="${C.hair}"/>
        <path d="M2.2 -35.6 Q5.6 -37.4 8.2 -33.6 Q6.4 -34.6 4.4 -34.4 Z" fill="${C.hair}"/>
        <path d="M4.3 -31.1 Q5.2 -31.7 6.2 -31.2" stroke="${C.hair}" stroke-width=".55" fill="none" stroke-linecap="round"/>
        ${happy ? `<path d="M4.4 -29.6 Q5.2 -30.6 6 -29.6" stroke="${C.hair}" stroke-width=".7" fill="none" stroke-linecap="round"/>`
          : `<ellipse cx="5.2" cy="-29.4" rx=".65" ry=".95" fill="${C.hair}">${blink ? '<animate attributeName="ry" values=".95;.95;.1;.95" keyTimes="0;.93;.96;1" dur="3.8s" repeatCount="indefinite"/>' : ''}</ellipse><circle cx="5.45" cy="-29.75" r=".22" fill="#fff"/>`}
        <ellipse cx="3.4" cy="-27" rx="1.1" ry=".6" fill="#ff8f86" opacity=".45"/>
        ${happy ? `<path d="M4.2 -26.9 Q5.7 -24.4 7.2 -26.9 Z" fill="#8a2e2a"/>` : `<path d="M4.4 -26.5 Q5.7 -25.3 7 -26.7" stroke="#8a3b2e" stroke-width=".55" fill="none" stroke-linecap="round"/>`}
      </g>`;
  // Dulang di tangan hadapan (tangan bengkok ke depan) dengan popcorn + air. Lengan atas dari bahu, lengan bawah mendatar.
  const trayArm = (walk) => {
    const kern = (x, y, d, bg) => `<circle cx="${x}" cy="${y}" r=".8" fill="#ffe9a8" opacity="0"><animate attributeName="cy" values="${y};${y - 5};${y - 1.5}" dur="${d}" begin="${bg}" repeatCount="indefinite"/><animate attributeName="opacity" values="0;1;0" dur="${d}" begin="${bg}" repeatCount="indefinite"/></circle>`;
    return `<g>${walk ? rot('-3;2;-3;2;-3', .9, -20.6, .6) : ''}
      <g transform="rotate(-25 .9 -20.6)"><rect x="-.4" y="-21.6" width="2.9" height="5.2" rx="1.4" fill="${C.shirt}"/><path d="M-.3 -16.9 H2.4" stroke="${C.pipe}" stroke-width=".45"/></g>
      <rect x="2" y="-17.4" width="6.8" height="2" rx="1" fill="${C.skin}"/>
      <g transform="translate(1.8 1.2)"><g>${walk ? move('0 0;0 .5;0 0;0 .5;0 0', .6) : ''}
        <rect x="3.2" y="-18.6" width="9.4" height="1" rx=".5" fill="${C.tray}"/><rect x="3.2" y="-18.1" width="9.4" height=".5" rx=".25" fill="#aab0bc"/>
        <path d="M4 -18.6 L3.5 -23.6 H8.3 L7.8 -18.6 Z" fill="#fff"/>
        <path d="M5.1 -18.6 L4.8 -23.6 M6.6 -18.6 L6.8 -23.6" stroke="#d42129" stroke-width=".9"/>
        <circle cx="4.4" cy="-24.2" r="1.2" fill="#ffd86b"/><circle cx="6" cy="-25" r="1.4" fill="#ffe9a8"/><circle cx="7.5" cy="-24.2" r="1.2" fill="#ffd86b"/><circle cx="5.2" cy="-25.4" r=".9" fill="#fff4cf"/>
        <path d="M9 -18.6 L8.6 -22.8 H12 L11.6 -18.6 Z" fill="#d42129"/><path d="M8.8 -20.8 H11.8" stroke="#fff" stroke-width=".7"/>
        <rect x="8.4" y="-23.4" width="3.8" height=".7" rx=".35" fill="#f4f1f2"/><path d="M10.6 -23.2 L11.4 -26 H12.4" stroke="#ffcc33" stroke-width=".6" fill="none" stroke-linecap="round"/>
        ${walk ? kern(5, -25.5, '.9s', '0s') + kern(6.8, -25.5, '.9s', '.45s') : ''}</g></g>
      <circle cx="8.8" cy="-16.4" r="1.3" fill="${C.skin}"/></g>`;
  };
  const shadow = (anim = '') => `<ellipse cx=".8" cy="0" rx="6.2" ry="1.5" fill="#000" opacity=".32">${anim}</ellipse>`;

  // Kitaran jalan: D = tempoh satu kitaran (dua langkah), amp = darjah hayun pinggul.
  const walker = (D, amp, extra) => {
    const a = amp, k = Math.round(amp * 1.9);
    const kt = '0;.5;.75;1';
    const hipF = rot(`${-a};${a};${-a}`, HIP[0], HIP[1], D);
    const hipB = rot(`${-a};${a};${-a}`, HIP[0], HIP[1], D, { begin: -D / 2 });
    const kneeF = rot(`3;3;${k};3`, .4, -6, D, { kt });
    const kneeB = rot(`3;3;${k};3`, .4, -6, D, { kt, begin: -D / 2 });
    const armB = rot(`${a + 4};${-a - 4};${a + 4}`, .9, -20.6, D);
    const dust = (bg) => `<circle cx="-2" cy="-.6" r=".6" fill="#c9b9a6" opacity="0"><animate attributeName="r" values=".6;2.2" dur="${D / 2}s" begin="${bg}s" repeatCount="indefinite"/><animate attributeName="cx" values="-1.5;-4.5" dur="${D / 2}s" begin="${bg}s" repeatCount="indefinite"/><animate attributeName="opacity" values=".55;0" dur="${D / 2}s" begin="${bg}s" repeatCount="indefinite"/></circle>`;
    return `${shadow(`<animate attributeName="rx" values="6.2;5.2;6.2;5.2;6.2" dur="${D}s" repeatCount="indefinite"/>`)}
      ${extra ? dust(0) + dust(-D / 2) : ''}
      <g>${move('0 0;0 -.9;0 0;0 -.9;0 0', D)}<g transform="rotate(3 ${HIP[0]} ${HIP[1]})">
        ${arm(C.shirtD, armB)}${leg(C.pantsD, hipB, kneeB)}${leg(C.pants, hipF, kneeF)}
        <g>${rot('-1;1.5;-1;1.5;-1', HIP[0], -24, D)}${body(true)}</g>
        ${trayArm(true)}</g></g>`;
  };

  function crew(tray = true) {
    if (tray === 'cheer') return crewCheer();
    const calm = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (tray === 'walk' && !calm) {
      return `<g stroke="#ffcc33" stroke-width="1" stroke-linecap="round"><path d="M-7 -22 h-5" opacity="0"><animate attributeName="opacity" values="0;.8;0" dur=".5s" repeatCount="indefinite"/></path><path d="M-6 -15 h-6" opacity="0"><animate attributeName="opacity" values="0;.8;0" dur=".5s" begin=".25s" repeatCount="indefinite"/></path></g>${walker(.6, 24, true)}`;
    }
    if (tray === 'stroll' && !calm) return walker(1.1, 14, false);
    const idle = calm ? '' : move('0 0;0 -.45;0 0', 2.8);
    if (tray === false || tray === 'stroll') {
      // Berdiri di candy bar dan melambai.
      const wave = calm ? '' : rot('10;-22;10;-22;10;10', .95, -17, 2.4, { kt: '0;.12;.24;.36;.48;1' });
      return `${shadow()}<g>${idle}${arm(C.shirtD, '', 6)}${leg(C.pantsD, '', '', 4)}${leg(C.pants, '', '', -3)}${body(!calm)}
        ${jarm(C.shirt, -60, -75, '', wave)}</g>`;
    }
    return `${shadow()}<g>${idle}${arm(C.shirtD, '', 4)}${leg(C.pantsD, '', '', 4)}${leg(C.pants, '', '', -3)}${body(!calm)}${trayArm(false)}</g>`;
  }

  // Selepas berjaya hantar: tiada dulang, melompat gembira dua tangan ke atas, bintang berkelip dan hati terapung.
  function crewCheer() {
    const calm = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
    const hop = calm ? 3 : 10;
    const D = calm ? 1.4 : .8;
    const tuck = calm ? '' : rot('0;-18;0', HIP[0], HIP[1], D);
    const tuckB = calm ? '' : rot('0;14;0', HIP[0], HIP[1], D);
    const knee = calm ? '' : rot('0;40;0', .4, -6, D);
    const armUp = (up, fo, sw) => jarm(up > 0 ? C.shirtD : C.shirt, up, fo, calm ? '' : rot(`0;${sw};0`, .9, -20.6, D), calm ? '' : rot(`0;${sw};0`, .95, -17, D));
    return `<ellipse cx=".8" cy="0" rx="6.2" ry="1.5" fill="#000" opacity=".32">
        <animate attributeName="rx" values="6.2;3.6;6.2" dur="${D}s" repeatCount="indefinite" ${SPL}/>
        <animate attributeName="opacity" values=".32;.12;.32" dur="${D}s" repeatCount="indefinite" ${SPL}/></ellipse>
      <g class="jump">
      <animateTransform attributeName="transform" type="translate" values="0 0;0 -${hop};0 0" dur="${D}s" repeatCount="indefinite" ${SPL}/>
      ${armUp(100, 25, 12)}${leg(C.pantsD, tuckB, knee)}${leg(C.pants, tuck, knee)}${body(false, true)}${armUp(-95, -20, -12)}
      <g fill="#ffcc33"><animate attributeName="opacity" values=".2;1;.2" dur="0.8s" repeatCount="indefinite"/>
        <path d="M-11 -36 l1 2.4 2.4 1 -2.4 1 -1 2.4 -1 -2.4 -2.4 -1 2.4 -1 z"/><path d="M13 -38 l.8 2 2 .8 -2 .8 -.8 2 -.8 -2 -2 -.8 2 -.8 z"/></g>
      </g>
      ${calm ? '' : [[-8, '0s', '#ff6b8a'], [9, '.8s', '#ffcc33'], [2, '1.6s', '#ff8a9a']].map(([x, b, c]) => `<path d="M${x} -42 c-1.6 -2.4 -4.6 -.6 -2.6 1.8 l2.6 2.6 2.6 -2.6 c2 -2.4 -1 -4.2 -2.6 -1.8 z" fill="${c}" opacity="0">
        <animateTransform attributeName="transform" type="translate" values="0 0;${x > 0 ? 3 : -3} -14" dur="2.4s" begin="${b}" repeatCount="indefinite"/>
        <animate attributeName="opacity" values="0;1;0" dur="2.4s" begin="${b}" repeatCount="indefinite"/></path>`).join('')}`;
  }

  SP.art = { crew, food, part, recipe, guess, spec, badges, cleanDesc, PARTS, ITEMS, FOODS, DRINKS, COLORS };
})();
