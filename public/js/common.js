// Fungsi kongsi untuk semua halaman.
(function () {
  const esc = (s) =>
    String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  const rm = (cents) => `RM${(Number(cents || 0) / 100).toFixed(2)}`;

  // ---------- bahasa (BM / EN) ----------
  // Teks sumber dalam BM; kamus EN dalam /js/i18n.js. Pilihan disimpan, jika tiada ikut bahasa telefon.
  const LANG = (() => {
    try {
      const s = JSON.parse(localStorage.getItem('sp_lang'));
      if (s === 'en' || s === 'ms') return s;
    } catch { /* abaikan */ }
    return /^(ms|id)/i.test(navigator.language || '') ? 'ms' : 'en';
  })();
  const DICT = LANG === 'en' ? window.SP_EN || {} : {};
  const t = (s, vars) => {
    let out = DICT[s] || s;
    if (vars) out = out.replace(/\{(\w+)\}/g, (m, k) => (k in vars ? vars[k] : m));
    return out;
  };
  // Nama kumpulan pilihan menu (Perisa, Air 1, Perisa mandu) dalam bahasa semasa.
  const groupLabel = (name) => {
    if (LANG !== 'en') return name;
    const m = /^perisa\s+(.+)$/i.exec(name);
    if (m) return `${m[1].charAt(0).toUpperCase()}${m[1].slice(1)} flavour`;
    return name.replace(/^air panas\b/i, 'Hot drink').replace(/^roti\b/i, 'Bun').replace(/^perisa\b/i, 'Flavour').replace(/^air\b/i, 'Drink');
  };
  function applyI18n() {
    document.documentElement.lang = LANG === 'en' ? 'en' : 'ms';
    document.title = t(document.title);
    document.querySelectorAll('[data-i18n]').forEach((el) => { el.textContent = t(el.textContent.trim()); });
    document.querySelectorAll('[data-i18n-ph]').forEach((el) => { el.placeholder = t(el.placeholder); });
    document.querySelectorAll('[data-i18n-label]').forEach((el) => { el.setAttribute('aria-label', t(el.getAttribute('aria-label'))); });
    const btn = document.getElementById('lang');
    if (btn) {
      // Suis segmen (halaman penonton): BM | EN, yang aktif ditonjolkan.
      if (btn.classList.contains('lang-seg')) btn.innerHTML = `<span class="${LANG === 'en' ? '' : 'on'}">BM</span><span class="${LANG === 'en' ? 'on' : ''}">EN</span>`;
      else btn.textContent = LANG === 'en' ? 'BM' : 'EN';
      btn.setAttribute('aria-label', LANG === 'en' ? 'Tukar ke Bahasa Melayu' : 'Switch to English');
      btn.addEventListener('click', () => {
        try { localStorage.setItem('sp_lang', JSON.stringify(LANG === 'en' ? 'ms' : 'en')); } catch { /* abaikan */ }
        location.reload();
      });
    }
  }

  const clock = (ts) => {
    if (!ts) return '';
    return new Date(ts).toLocaleTimeString(LANG === 'en' ? 'en-MY' : 'ms-MY', { hour: 'numeric', minute: '2-digit', hour12: true });
  };

  async function api(path, opts = {}) {
    const init = { method: opts.method || 'GET', headers: { 'X-Lang': LANG }, credentials: 'same-origin' };
    if (opts.body !== undefined) {
      if (opts.raw) {
        init.body = opts.body;
        init.headers['Content-Type'] = opts.type || 'application/octet-stream';
      } else {
        init.body = JSON.stringify(opts.body);
        init.headers['Content-Type'] = 'application/json';
      }
    }
    let res;
    try {
      res = await fetch(path, init);
    } catch {
      throw new Error(t('Tiada sambungan internet. Sila cuba lagi.'));
    }
    const data = await res.json().catch(() => ({}));
    if (res.status === 401 && opts.redirectOnAuth !== false && !location.pathname.startsWith('/login')) {
      location.href = `/login.html?next=${encodeURIComponent(location.pathname)}`;
    }
    if (!res.ok) {
      const e = new Error(data.error || t('Ralat. Sila cuba lagi.'));
      e.data = data;
      throw e;
    }
    return data;
  }

  let toastTimer;
  function toast(msg) {
    let el = document.getElementById('toast');
    if (!el) {
      el = document.createElement('div');
      el.id = 'toast';
      el.className = 'toast';
      el.setAttribute('role', 'status');
      document.body.appendChild(el);
    }
    el.textContent = msg;
    el.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => (el.hidden = true), 3200);
  }

  const store = {
    get(k) { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } },
    set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* abaikan */ } },
    del(k) { try { localStorage.removeItem(k); } catch { /* abaikan */ } },
  };

  async function logout() {
    await api('/api/auth/logout', { method: 'POST' }).catch(() => {});
    location.href = '/login.html';
  }

  // Bunyi amaran (pelayar perlukan satu sentuhan pengguna dahulu sebelum bunyi dibenarkan).
  let audio;
  const ctx = () => {
    // Konteks yang ditutup tak boleh dipakai semula: buat yang baru.
    if (audio && audio.state === 'closed') audio = null;
    if (!audio) {
      // iPhone: tanpa ini bunyi senyap bila suis "silent" dihidupkan.
      try { if (navigator.audioSession) navigator.audioSession.type = 'playback'; } catch { /* tidak disokong */ }
      audio = new (window.AudioContext || window.webkitAudioContext)();
    }
    return audio;
  };
  /** Sambung semula audio yang tergantung (skrin dikunci, tukar aplikasi). Pulang true jika boleh berbunyi. */
  async function wakeAudio() {
    try {
      const a = ctx();
      if (a.state !== 'running') await Promise.race([a.resume(), new Promise((r) => setTimeout(r, 800))]);
      return a.state === 'running';
    } catch { return false; }
  }
  // Loceng panjang ~3 saat: tiga nada naik diulang 4 kali, cukup kuat untuk kaunter yang bising.
  function beep(times = 4) {
    try {
      const a = ctx();
      if (a.state !== 'running') a.resume();
      const t0 = a.currentTime + 0.02;
      const master = a.createGain();
      master.gain.value = 0.9;
      master.connect(a.destination);
      for (let r = 0; r < times; r++) {
        [[0, 880], [0.16, 1175], [0.32, 1568], [0.48, 1175]].forEach(([d, f]) => {
          const start = t0 + r * 0.78 + d;
          [['triangle', 1], ['square', 0.18]].forEach(([type, vol]) => {
            const o = a.createOscillator();
            const g = a.createGain();
            o.type = type;
            o.frequency.value = f;
            g.gain.setValueAtTime(0.0001, start);
            g.gain.exponentialRampToValueAtTime(vol, start + 0.02);
            g.gain.exponentialRampToValueAtTime(0.0001, start + 0.15);
            o.connect(g).connect(master);
            o.start(start);
            o.stop(start + 0.17);
          });
        });
      }
    } catch { /* tiada bunyi */ }
  }

  /** Cuba benarkan bunyi. Pulang true jika pelayar sudah benarkan. */
  function unlockAudio() {
    try {
      let a = ctx();
      // iPhone kadang-kadang tersangkut "interrupted" selepas panggilan/kunci skrin: ganti dengan konteks baru
      // (ini dalam sentuhan pengguna, jadi konteks baru terus dibenarkan).
      if (a.state === 'interrupted') { try { a.close(); } catch { /* abaikan */ } audio = null; a = ctx(); }
      if (a.state !== 'running') a.resume();
      // Bunyi senyap pendek untuk "buka kunci" audio di iPhone.
      const o = a.createOscillator(); const g = a.createGain();
      g.gain.value = 0.0001; o.connect(g).connect(a.destination); o.start(); o.stop(a.currentTime + 0.05);
      return a.state === 'running';
    } catch { return false; }
  }

  /** Bunyi lembut untuk pelanggan: 'info' (ding-dong), 'go' (naik), 'done' (meriah). */
  function chime(kind = 'info') {
    try {
      const a = ctx();
      if (a.state !== 'running') a.resume();
      const notes = { info: [[0, 988], [0.28, 784]], go: [[0, 784], [0.14, 988], [0.28, 1319]], done: [[0, 784], [0.12, 988], [0.24, 1175], [0.36, 1568]] }[kind] || [[0, 988]];
      const t0 = a.currentTime + 0.02;
      const master = a.createGain();
      master.gain.value = 0.7;
      master.connect(a.destination);
      // Dua kali supaya mudah didengar di dalam panggung.
      [0, 0.9].forEach((rep) => notes.forEach(([d, f]) => {
        const start = t0 + rep + d;
        const o = a.createOscillator(); const g = a.createGain();
        o.type = 'sine'; o.frequency.value = f;
        g.gain.setValueAtTime(0.0001, start);
        g.gain.exponentialRampToValueAtTime(1, start + 0.015);
        g.gain.exponentialRampToValueAtTime(0.0001, start + 0.6);
        o.connect(g).connect(master); o.start(start); o.stop(start + 0.62);
      }));
    } catch { /* tiada bunyi */ }
  }

  /** Bunyi amaran pesanan besar: dua nada bergilir laju (lain daripada loceng biasa), ~2.4 saat. */
  function alarm() {
    try {
      const a = ctx();
      if (a.state !== 'running') a.resume();
      const t0 = a.currentTime + 0.02;
      const master = a.createGain(); master.gain.value = 0.8; master.connect(a.destination);
      for (let i = 0; i < 12; i++) {
        const start = t0 + i * 0.2;
        const o = a.createOscillator(); const g = a.createGain();
        o.type = 'square'; o.frequency.value = i % 2 ? 740 : 1100;
        g.gain.setValueAtTime(0.0001, start);
        g.gain.exponentialRampToValueAtTime(0.35, start + 0.01);
        g.gain.exponentialRampToValueAtTime(0.0001, start + 0.18);
        o.connect(g).connect(master); o.start(start); o.stop(start + 0.19);
      }
    } catch { /* tiada bunyi */ }
  }

  /** Bunyi amaran "pesanan lewat dimula": nada rendah-tinggi berdenyut (macam penggera), ~2.6 saat. */
  function urgent() {
    try {
      const a = ctx();
      if (a.state !== 'running') a.resume();
      const t0 = a.currentTime + 0.02;
      const master = a.createGain(); master.gain.value = 0.85; master.connect(a.destination);
      for (let r = 0; r < 3; r++) {
        const start = t0 + r * 0.85;
        const o = a.createOscillator(); const g = a.createGain();
        o.type = 'sawtooth';
        o.frequency.setValueAtTime(520, start);
        o.frequency.linearRampToValueAtTime(1040, start + 0.55);
        g.gain.setValueAtTime(0.0001, start);
        g.gain.exponentialRampToValueAtTime(0.35, start + 0.03);
        g.gain.setValueAtTime(0.35, start + 0.5);
        g.gain.exponentialRampToValueAtTime(0.0001, start + 0.65);
        o.connect(g).connect(master); o.start(start); o.stop(start + 0.66);
      }
    } catch { /* tiada bunyi */ }
  }

  /**
   * Siren kecemasan berterusan (naik-turun macam ambulans/penggera kebakaran) sehingga siren(false).
   * Jika konteks audio diganti (iPhone selepas gangguan), panggil siren(true) semula untuk sambung.
   */
  let sirenNodes = null;
  let sirenCtx = null;
  function siren(on) {
    try {
      if (!on || (sirenNodes && sirenCtx !== audio)) {
        if (sirenNodes) sirenNodes.forEach((n) => { try { n.stop(); } catch { /* abaikan */ } });
        sirenNodes = null;
        if (!on) return;
      }
      if (sirenNodes) return;
      const a = ctx();
      if (a.state !== 'running') a.resume();
      const out = a.createGain(); out.gain.value = 0.45; out.connect(a.destination);
      // Dua nada kasar sedikit berbeza untuk bunyi yang menusuk.
      const o1 = a.createOscillator(); o1.type = 'sawtooth'; o1.frequency.value = 950;
      const o2 = a.createOscillator(); o2.type = 'square'; o2.frequency.value = 955;
      const g2 = a.createGain(); g2.gain.value = 0.35;
      // LFO: frekuensi naik turun ~1 kali sesaat (wail).
      const lfo = a.createOscillator(); lfo.type = 'triangle'; lfo.frequency.value = 0.85;
      const depth = a.createGain(); depth.gain.value = 420;
      lfo.connect(depth); depth.connect(o1.frequency); depth.connect(o2.frequency);
      o1.connect(out); o2.connect(g2).connect(out);
      o1.start(); o2.start(); lfo.start();
      sirenNodes = [o1, o2, lfo];
      sirenCtx = a;
    } catch { /* tiada bunyi */ }
  }

  // Suara (text-to-speech pelayar). Pilih suara Melayu jika ada, kemudian Indonesia, selain itu bahasa semasa.
  const synth = window.speechSynthesis;
  function pickVoice() {
    if (!synth) return null;
    const vs = synth.getVoices() || [];
    const want = LANG === 'en' ? [/^en-(GB|US|AU|MY)/i, /^en/i] : [/^ms/i, /^id/i];
    for (const re of want) { const v = vs.find((x) => re.test(x.lang)); if (v) return v; }
    return null;
  }
  /** Sebut ayat. Pulang false jika pelayar tiada suara. */
  function speak(text, { rate = 1, volume = 1 } = {}) {
    try {
      if (!synth || !text) return false;
      const u = new SpeechSynthesisUtterance(text);
      const v = pickVoice();
      if (v) u.voice = v;
      u.lang = v ? v.lang : LANG === 'en' ? 'en-US' : 'ms-MY';
      u.rate = rate; u.volume = volume;
      synth.speak(u);
      return true;
    } catch { return false; }
  }
  /** iPhone/iPad: suara mesti dimulakan dalam sentuhan pengguna sekali. */
  function primeSpeech() {
    try { if (synth) { synth.getVoices(); const u = new SpeechSynthesisUtterance(' '); u.volume = 0; synth.speak(u); } } catch { /* abaikan */ }
  }
  try { if (synth) synth.addEventListener('voiceschanged', () => {}); } catch { /* abaikan */ }

  // Popcorn terapung di latar belakang (kedudukan, saiz dan kelajuan rawak).
  function popcornSky(el) {
    if (!el) return;
    const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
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
    el.innerHTML = html.join('');
  }


  const PAY_LABEL = { qr: 'DuitNow QR', cash: t('Tunai') };
  const LOGO = '<svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true"><path d="M5 9h14l-1.6 12H6.6z" fill="#fff"/><path d="M5 9h3l1 12H6.6zM10.5 9h3v12h-3zM16 9h3l-1.6 12H15z" fill="#e2405c"/><g fill="#ffe7a0"><circle cx="7.5" cy="7.5" r="2.4"/><circle cx="11" cy="6" r="2.6"/><circle cx="14.5" cy="6.4" r="2.6"/><circle cx="17" cy="8" r="2.2"/></g></svg>';

  /**
   * Amaran untuk skrin staff: bunyi + getar bila ada kerja baru, berulang selagi belum diambil
   * tindakan, dan skrin dikekalkan hidup. Pelayar perlukan satu sentuhan sebelum bunyi dibenarkan.
   */
  function alerter(button, { every = 20000, title = document.title } = {}) {
    let on = store.get('sp_sound') !== false;
    let unlocked = false;
    let unlockedAt = 0;
    let pending = 0;
    let timer = null;
    let lock = null;

    const keepAwake = async () => {
      try { if (on && 'wakeLock' in navigator && !lock) { lock = await navigator.wakeLock.request('screen'); lock.addEventListener('release', () => { lock = null; }); } } catch { /* tidak disokong */ }
    };
    // Audio tergantung (skrin dikunci, tukar aplikasi, panggilan masuk): minta ketik semula.
    const lost = () => { unlocked = false; veil.hidden = !on; paint(); };
    const ring = async () => {
      if (!on || !unlocked) return;
      if (!(await wakeAudio())) { lost(); return; }
      beep();
      try { navigator.vibrate && navigator.vibrate([500, 150, 500, 150, 500, 150, 800]); } catch { /* iPhone tidak bergetar */ }
    };
    const paint = () => {
      button.textContent = t(!on ? 'Bunyi: mati' : unlocked ? 'Bunyi: hidup' : 'Ketik untuk hidupkan bunyi');
      button.className = `btn small ${on && unlocked ? 'ghost' : 'primary'}`;
      document.title = pending ? `(${pending}) ${t(title)}` : t(title);
    };
    // Tirai penuh skrin: satu ketik di mana-mana terus hidupkan bunyi, supaya staff tak terlepas.
    const veil = document.createElement('button');
    veil.type = 'button';
    veil.className = 'sound-veil';
    veil.innerHTML = `<span class="sound-ico" aria-hidden="true">🔔</span><b>${t('Ketik di mana-mana untuk mula')}</b><small>${t('Bunyi amaran akan dihidupkan.')}</small>`;
    veil.hidden = true;
    document.body.appendChild(veil);
    const unlock = () => {
      if (unlocked || !on) return;
      unlockAudio();
      primeSpeech();
      unlocked = true;
      unlockedAt = Date.now();
      veil.hidden = true;
      keepAwake();
      paint();
      if (pending) ring();
    };
    // Bunyi hidup secara automatik: jika pelayar dah benarkan (pernah guna laman ini), terus hidup.
    // Jika belum, sentuhan pertama di mana-mana skrin (atau tirai) membenarkannya.
    let primed = false;
    const onTouch = () => {
      if (!primed) { primed = true; primeSpeech(); }
      if (!on) return;
      if (!unlocked) return unlock();
      // Sudah hidup tetapi audio tergantung: sentuhan ini menyambungnya semula.
      if (ctx().state !== 'running') unlockAudio();
    };
    ['pointerdown', 'keydown', 'touchstart'].forEach((ev) => document.addEventListener(ev, onTouch, { capture: true }));
    try {
      if (on && ctx().state === 'running') { unlocked = true; keepAwake(); }
      else if (on) {
        audio.resume().then(() => { if (audio.state === 'running') { unlocked = true; veil.hidden = true; keepAwake(); paint(); } }).catch(() => {});
        setTimeout(() => { if (on && !unlocked) veil.hidden = false; }, 400);
      }
    } catch { /* tiada audio */ }
    // Kembali ke skrin: hidupkan semula kunci skrin dan semak audio masih boleh berbunyi.
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState !== 'visible') return;
      keepAwake();
      if (on && unlocked) wakeAudio().then((ok) => { if (!ok) lost(); else if (pending) ring(); });
    });
    // Semakan berkala: jika audio tergantung secara senyap, tunjuk tirai supaya staff tahu.
    setInterval(() => { if (on && unlocked && audio && audio.state !== 'running') wakeAudio().then((ok) => { if (!ok) lost(); }); }, 5000);
    button.addEventListener('click', () => {
      // Ketik yang baru membuka kunci bunyi jangan pula matikannya.
      if (Date.now() - unlockedAt < 1000) { ring(); return; }
      on = !on;
      store.set('sp_sound', on);
      if (on) { unlock(); ring(); } else veil.hidden = true;
      paint();
    });
    paint();

    return {
      /** Bunyi dihidupkan dan dibenarkan pelayar (untuk suara). */
      get ready() { return on && unlocked; },
      /** n = bilangan kerja menunggu; fresh = ada yang baru masuk sejak kemas kini lepas. */
      update(n, fresh) {
        pending = n;
        if (fresh) ring();
        clearInterval(timer);
        timer = n ? setInterval(ring, every) : null;
        paint();
      },
    };
  }

  /**
   * Skrin "Terima kasih!" penuh: tanda ✓ dilukis, huruf melompat, popcorn meletup.
   * Tutup sendiri selepas ~3 saat atau bila diketik.
   */
  /** Babak bayaran sebelum "Terima kasih": telefon imbas DuitNow QR, atau duit tunai masuk ke tangan. */
  function payScene(kind, amount) {
    if (kind === 'qr') {
      // Kod QR hiasan (bukan kod sebenar): petak rawak + tiga penanda sudut.
      let cells = '';
      let seed = 7;
      const rnd = () => { seed = (seed * 9301 + 49297) % 233280; return seed / 233280; };
      for (let y = 0; y < 21; y++) for (let x = 0; x < 21; x++) {
        const corner = (x < 8 && y < 8) || (x > 12 && y < 8) || (x < 8 && y > 12);
        if (!corner && rnd() > 0.52) cells += `<rect x="${x}" y="${y}" width="1" height="1"/>`;
      }
      const finder = (x, y) => `<rect x="${x}" y="${y}" width="7" height="7" fill="none" stroke="#111" stroke-width="1"/><rect x="${x + 2}" y="${y + 2}" width="3" height="3"/>`;
      return `<div class="tx-pay pq" aria-hidden="true">
        <div class="pq-phone"><div class="pq-notch"></div><div class="pq-screen">
          <div class="pq-brand">DuitNow</div>
          <svg class="pq-code" viewBox="-1 -1 23 23"><rect x="-1" y="-1" width="23" height="23" fill="#fff"/><g fill="#111">${cells}${finder(0.5, 0.5)}${finder(13.5, 0.5)}${finder(0.5, 13.5)}</g></svg>
          <span class="pq-scan"></span>
          <span class="pq-ok"><svg viewBox="0 0 100 100"><circle cx="50" cy="50" r="44"/><path d="M29 52 L44 66 L72 37"/></svg></span>
        </div></div>
        <p class="pay-step"><span class="ps-a">${esc(t('Mengimbas DuitNow QR…'))}</span><span class="ps-b">${esc(t('Bayaran QR diterima!'))}</span></p>
        ${amount ? `<p class="pay-amt">${esc(amount)}</p>` : ''}
      </div>`;
    }
    const note = (i) => `<i class="pc-note" style="--i:${i}"><b>RM</b><span></span></i>`;
    const coin = (i) => `<i class="pc-coin" style="--i:${i}"></i>`;
    return `<div class="tx-pay pc" aria-hidden="true">
      <div class="pc-stage">${[0, 1, 2, 3].map(note).join('')}${[0, 1, 2].map(coin).join('')}
        <div class="pc-hand">🤲</div>
        <span class="pq-ok pc-ok"><svg viewBox="0 0 100 100"><circle cx="50" cy="50" r="44"/><path d="M29 52 L44 66 L72 37"/></svg></span>
      </div>
      <p class="pay-step"><span class="ps-a">${esc(t('Mengira duit tunai…'))}</span><span class="ps-b">${esc(t('Tunai diterima!'))}</span></p>
      ${amount ? `<p class="pay-amt">${esc(amount)}</p>` : ''}
    </div>`;
  }

  function thanks({ title, sub, amount, method, mood, pay } = {}) {
    const sent = mood === 'sent';
    const calmFx = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
    const payKind = !sent && !calmFx && (pay === 'qr' || pay === 'cash') ? pay : '';
    const old = document.getElementById('thanksFx');
    if (old) old.remove();
    const word = title || t('Terima kasih!');
    // Huruf melantun masuk satu-satu, kemudian beralun perlahan macam ombak.
    const letters = [...word].map((ch, i) => `<span style="animation-delay:${(0.35 + i * 0.045).toFixed(3)}s,${(1.2 + i * 0.08).toFixed(2)}s">${ch === ' ' ? '&nbsp;' : esc(ch)}</span>`).join('');
    const bits = Array.from({ length: 26 }, (_, i) => {
      const ang = (i / 26) * Math.PI * 2 + Math.random() * 0.3;
      const dist = 140 + Math.random() * 160;
      const kind = ['🍿', '✨', '🎉', '⭐'][i % 4];
      return `<i style="--x:${(Math.cos(ang) * dist).toFixed(0)}px;--y:${(Math.sin(ang) * dist - 40).toFixed(0)}px;--r:${(Math.random() * 540 - 270).toFixed(0)}deg;animation-delay:${(0.15 + Math.random() * 0.15).toFixed(2)}s">${kind}</i>`;
    }).join('');
    // Popcorn senyum jatuh macam salji + hati terapung naik.
    const kernel = '<svg viewBox="-10 -10 20 20"><circle cx="-3" cy="-1" r="5" fill="#ffd86b"/><circle cx="3" cy="-2" r="5" fill="#fff1c2"/><circle cx="0" cy="3" r="5.4" fill="#ffe9a8"/><circle cx="-2" cy="1.6" r=".9" fill="#2a1f24"/><circle cx="2.2" cy="1.6" r=".9" fill="#2a1f24"/><path d="M-1.4 3.6 Q0 5 1.4 3.6" stroke="#2a1f24" stroke-width=".8" fill="none" stroke-linecap="round"/></svg>';
    const snow = Array.from({ length: 18 }, () => `<i class="tx-snow" style="left:${(Math.random() * 100).toFixed(1)}%;--d:${(2.2 + Math.random() * 1.6).toFixed(2)}s;--w:${(Math.random() * 60 - 30).toFixed(0)}px;--s:${(0.7 + Math.random() * 0.8).toFixed(2)};animation-delay:${(Math.random() * 1.2).toFixed(2)}s">${kernel}</i>`).join('');
    const hearts = Array.from({ length: 9 }, (_, i) => `<i class="tx-heart" style="left:${(8 + i * 10.5 + Math.random() * 4).toFixed(1)}%;animation-delay:${(0.5 + Math.random() * 1.4).toFixed(2)}s;--w:${(Math.random() * 40 - 20).toFixed(0)}px">${(sent ? ['⭐', '✨', '🎟️', '🌟'] : ['💛', '❤️', '🧡', '💖'])[i % 4]}</i>`).join('');
    const el = document.createElement('div');
    el.id = 'thanksFx';
    el.className = `thanks-fx${sent ? ' tx-sent' : ''}${payKind ? ` has-pay pay-${payKind}` : ''}`;
    el.setAttribute('role', 'status');
    el.innerHTML = `${payKind ? payScene(payKind, amount) : ''}<div class="tx-sky" aria-hidden="true">${snow}${hearts}</div><div class="tx-card">
      <div class="tx-burst" aria-hidden="true">${bits}</div>
      <div class="tx-hero" aria-hidden="true">${popMascot('cheer', 130)}
        ${sent ? '<span class="tx-ticket">🎟️</span>' : '<svg class="tx-check" viewBox="0 0 100 100"><circle cx="50" cy="50" r="44"/><path d="M29 52 L44 66 L72 37"/></svg>'}</div>
      <h2 class="tx-title" aria-label="${esc(word)}">${letters}</h2>
      ${amount ? `<p class="tx-amount">${esc(amount)}${method ? ` <small>${esc(method)}</small>` : ''}</p>` : ''}
      ${sub ? `<p class="tx-sub">${esc(sub)}</p>` : ''}
    </div>`;
    document.body.appendChild(el);
    const close = () => { el.classList.add('out'); setTimeout(() => el.remove(), 350); };
    el.addEventListener('click', close);
    // Babak bayaran dahulu (~2.2 saat), kemudian baru "Terima kasih".
    const PAY_MS = payKind ? 2200 : 0;
    if (payKind) {
      chime('go');
      setTimeout(() => { el.classList.add('paid'); chime('done'); }, PAY_MS);
    } else chime(sent ? 'go' : 'done');
    setTimeout(close, PAY_MS + (sent ? 2800 : 3800));
    try { if (navigator.vibrate && (!navigator.userActivation || navigator.userActivation.hasBeenActive)) navigator.vibrate([60, 40, 60]); } catch { /* iPhone */ }
  }

  // Jumlah kerusi sebenar dalam dewan (tolak nombor yang tiada).
  function seatCount(rows) {
    return (rows || []).reduce((sum, r) => {
      const miss = new Set(String(r.missing || '').split(/[,\s]+/).filter(Boolean).map(Number));
      let n = 0;
      for (let i = Number(r.from); i <= Number(r.to); i++) if (!miss.has(i)) n++;
      return sum + n;
    }, 0);
  }
  /** Pelan kerusi SVG (pesan & tukar kerusi). picked = Set kerusi menyala, main = kerusi utama, row = baris aktif. */
  /**
   * Ikon kerusi wayang dalam kotak (x, y, w, h): dua tempat letak tangan, sandaran dan kusyen.
   * light = warna sandaran, dark = tangan + kusyen. cls = [kelas sandaran, kelas gelap] (pilihan).
   */
  function seatIcon(x, y, w, h, light, dark, cls = ['', '']) {
    const f = (n) => n.toFixed(1);
    const L = cls[0] ? ` class="${cls[0]}"` : '', D = cls[1] ? ` class="${cls[1]}"` : '';
    const fl = light ? ` fill="${light}"` : '', fd = dark ? ` fill="${dark}"` : '';
    const aw = w * 0.17;
    return `<rect${D}${fd} x="${f(x)}" y="${f(y + h * 0.4)}" width="${f(aw)}" height="${f(h * 0.6)}" rx="${f(aw / 2)}"/>`
      + `<rect${D}${fd} x="${f(x + w - aw)}" y="${f(y + h * 0.4)}" width="${f(aw)}" height="${f(h * 0.6)}" rx="${f(aw / 2)}"/>`
      + `<rect${L}${fl} x="${f(x + w * 0.13)}" y="${f(y)}" width="${f(w * 0.74)}" height="${f(h * 0.74)}" rx="${f(Math.min(w, h) * 0.22)}"/>`
      + `<rect${D}${fd} x="${f(x + w * 0.1)}" y="${f(y + h * 0.66)}" width="${f(w * 0.8)}" height="${f(h * 0.3)}" rx="${f(h * 0.12)}"/>`;
  }

  /**
   * Grid kerusi dengan lorong macam pelan TGV (blok kiri | tengah | kanan).
   * Lorong dikesan dari baris paling depan: kalau baris depan lebih pendek (cth A3-16 dalam dewan 1-18),
   * kerusi 1-2 dan 17-18 jadi blok kiri/kanan. Jika admin tetapkan lorong dalam editor pelan (rows[i].aisles = "2,16"),
   * itu yang dipakai. Pulang { max, cw, x(n), aisles }; x(n) = tepi kiri ruang kerusi n.
   */
  function seatGrid(rows, W, side, gap = 0.9) {
    const max = Math.max(...rows.map((r) => r.to));
    const f = rows[0] || {};
    const bean = /beanie|bean bag|beanbag/i.test(f.type || '');
    const aisles = [];
    const set = String(f.aisles || '').split(',').map(Number).filter((n) => Number.isInteger(n) && n > 0 && n < max);
    if (set.length && !bean) aisles.push(...new Set(set));
    else if (!bean && rows.length > 1) {
      if (f.from > 1) aisles.push(f.from - 1);
      if (f.to < max) aisles.push(f.to);
    }
    const cw = (W - side * 2) / (max + gap * aisles.length);
    const x = (n) => side + (n - 1 + gap * aisles.filter((a) => a < n).length) * cw;
    return { max, cw, x, aisles };
  }

  /**
   * opts.busy = Set kerusi yang sudah ada pesanan / disekat (kelabu, live). Kerusi yang baru menyala
   * dapat animasi "pop"; kerusi yang baru diambil orang lain berkelip sekejap (bandingan dengan lukisan lepas).
   */
  function seatPlan(svg, rows, picked, main, row, opts = {}) {
    const offSet = opts.off || new Set(); // kerusi rosak / ditutup admin (kelabu gelap + ✕)
    const busySet = new Set([...(opts.busy || []), ...offSet]);
    const prevOn = svg._spOn, prevBusy = svg._spBusy;
    svg._spOn = new Set(picked); svg._spBusy = new Set(busySet);
    const missOf = (r) => new Set(String(r.missing || '').split(/[,\s]+/).filter(Boolean).map(Number));
    const W = 340, side = 20, top = 22;
    const grid = seatGrid(rows, W, side);
    const cw = grid.cw;
    const isBean = (r) => /beanie|bean bag|beanbag/i.test(r.type || '');
    const allBean = rows.length && rows.every(isBean);
    const rh = allBean ? Math.min(34, Math.max(22, 200 / rows.length)) : Math.min(22, Math.max(14, cw * 1.15));
    const H = top + rows.length * rh + 6;
    const cell = (r, n, miss, y, draw) => {
      if (miss.has(n)) return '';
      const id = `${r.row}${n}`;
      const on = picked.has(id);
      const busy = busySet.has(id);
      const cls = `${on ? ' on' : ''}${id === main ? ' main' : ''}${busy ? ' busy' : ''}${offSet.has(id) ? ' off' : ''}${on && prevOn && !prevOn.has(id) ? ' pop' : ''}${busy && prevBusy && !prevBusy.has(id) ? ' now-busy' : ''}`;
      return draw(id, cls);
    };
    let g = '';
    rows.forEach((r, i) => {
      const y = top + i * rh;
      const miss = missOf(r);
      const mine = r.row === row;
      g += `<text x="${side / 2}" y="${y + rh / 2}" dy=".35em" text-anchor="middle" font-size="9" font-weight="800" fill="${mine ? '#ffcc33' : '#8c7d83'}">${esc(r.row)}</text>`;
      g += `<text x="${W - side / 2}" y="${y + rh / 2}" dy=".35em" text-anchor="middle" font-size="9" font-weight="800" fill="${mine ? '#ffcc33' : '#8c7d83'}">${esc(r.row)}</text>`;
      if (isBean(r)) {
        // Beanie (ikut pelan tiket TGV): satu sofa ungu = dua nombor (1-2, 3-4, 5-6), tiga sofa sebaris
        // rapat di tengah. Sofa menyala bila salah satu nombornya dipilih; kelabu bila sudah ada pesanan.
        for (let n = r.from; n <= r.to; n += 2) {
          const pair = [n, n + 1].filter((k) => k <= r.to && !miss.has(k));
          if (!pair.length) continue;
          const ids = pair.map((k) => `${r.row}${k}`);
          const on = ids.some((id) => picked.has(id));
          const isMain = ids.includes(main);
          const busy = ids.some((id) => busySet.has(id));
          const off = ids.every((id) => offSet.has(id));
          const was = (set) => set && ids.some((id) => set.has(id));
          const cls = `${on ? ' on' : ''}${isMain ? ' main' : ''}${busy ? ' busy' : ''}${off ? ' off' : ''}${on && prevOn && !was(prevOn) ? ' pop' : ''}${busy && prevBusy && !was(prevBusy) ? ' now-busy' : ''}`;
          const span = cw * 2;
          const bw = span * 0.62, bh = rh * 0.62;
          const bx = grid.x(n) + (span - bw) / 2, by = y + (rh - bh) / 2;
          const arm = bw * 0.07;
          const f = (v) => v.toFixed(1);
          g += `<g class="sp-seat bean${cls}" data-s="${esc(ids[0])}">
            <rect class="sb" x="${f(bx + arm * 0.6)}" y="${f(by)}" width="${f(bw - arm * 1.2)}" height="${f(bh * 0.7)}" rx="${f(bh * 0.16)}"/>
            <rect class="sd" x="${f(bx)}" y="${f(by + bh * 0.45)}" width="${f(arm)}" height="${f(bh * 0.55)}" rx="${f(arm / 2)}"/>
            <rect class="sd" x="${f(bx + bw - arm)}" y="${f(by + bh * 0.45)}" width="${f(arm)}" height="${f(bh * 0.55)}" rx="${f(arm / 2)}"/>
            <rect class="sd" x="${f(bx)}" y="${f(by + bh * 0.78)}" width="${f(bw)}" height="${f(bh * 0.22)}" rx="${f(bh * 0.08)}"/>
            <text x="${f(bx + bw / 2)}" y="${f(by + bh * 0.35)}" dy=".35em" text-anchor="middle" font-size="${Math.min(8.5, bh * 0.36).toFixed(1)}">${pair.join('–')}</text></g>`;
        }
        return;
      }
      for (let n = r.from; n <= r.to; n++) {
        g += cell(r, n, miss, y, (id, cls) => {
          const x = grid.x(n);
          return `<g class="sp-seat${cls}" data-s="${esc(id)}">
          ${seatIcon(x + 1.1, y + 1.5, cw - 2.2, rh - 3, '', '', ['sb', 'sd'])}
          ${cw >= 11 ? `<text x="${(x + cw / 2).toFixed(1)}" y="${(y + 1.5 + (rh - 3) * 0.36).toFixed(1)}" dy=".35em" text-anchor="middle" font-size="${Math.min(7.5, cw * 0.5).toFixed(1)}">${offSet.has(id) ? '✕' : n}</text>` : ''}</g>`;
        });
      }
    });
    svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
    svg.innerHTML = `<rect x="${W * 0.2}" y="4" width="${W * 0.6}" height="4" rx="2" fill="#f4f1f2" opacity=".85"/>
      <text x="${W / 2}" y="17" text-anchor="middle" font-size="7" font-weight="700" fill="#8c7d83" letter-spacing="2">${esc(t('SKRIN'))}</text>${g}`;
  }

  /**
   * Maskot popcorn comel (SVG, kaki di y=0). mode: 'walk' (kaki melangkah), 'cheer' (tangan diangkat, melompat), 'idle'.
   * Animasi guna SMIL dalam SVG supaya berjalan di Safari iPhone juga.
   */
  function popMascot(mode = 'idle', size = 30) {
    const calm = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
    const A = (x) => (calm ? '' : x);
    const rot = (cx, cy, a, b, dur, begin = '0s') => A(`<animateTransform attributeName="transform" type="rotate" values="${a} ${cx} ${cy};${b} ${cx} ${cy};${a} ${cx} ${cy}" dur="${dur}" begin="${begin}" repeatCount="indefinite"/>`);
    // Mod ikut status pesanan: order (resit + loceng), cook (topi chef + kuali), ready (kotak + kilauan),
    // deliver (berjalan bawa dulang). walk / cheer / sad / idle kekal untuk kegunaan lain.
    const deliver = mode === 'deliver';
    const walk = mode === 'walk' || deliver;
    const cheer = mode === 'cheer';
    const sad = mode === 'sad';
    const order = mode === 'order';
    const cook = mode === 'cook';
    const ready = mode === 'ready';
    const step = '.46s';
    const bob = walk ? A(`<animateTransform attributeName="transform" type="translate" values="0 0;0 -1.6;0 0" dur=".23s" repeatCount="indefinite"/>`)
      : cheer ? A(`<animateTransform attributeName="transform" type="translate" values="0 0;0 -9;0 0" dur=".7s" repeatCount="indefinite" calcMode="spline" keyTimes="0;.5;1" keySplines=".3 0 .5 1;.5 0 .7 1"/>`)
      : sad ? A(`<animateTransform attributeName="transform" type="rotate" values="-3 0 0;3 0 0;-3 0 0" dur="3s" repeatCount="indefinite"/>`)
      : cook ? A(`<animateTransform attributeName="transform" type="translate" values="0 0;0 -1.2;0 0" dur=".3s" repeatCount="indefinite"/>`)
      : ready ? A(`<animateTransform attributeName="transform" type="translate" values="0 0;0 -4;0 0" dur=".6s" repeatCount="indefinite" calcMode="spline" keyTimes="0;.5;1" keySplines=".3 0 .5 1;.5 0 .7 1"/>`)
      : order ? A(`<animateTransform attributeName="transform" type="rotate" values="-4 0 0;4 0 0;-4 0 0" dur="1.2s" repeatCount="indefinite"/>`)
      : A(`<animateTransform attributeName="transform" type="translate" values="0 0;0 -.8;0 0" dur="2.4s" repeatCount="indefinite"/>`);
    const blink = A(`<animate attributeName="ry" values="2.1;2.1;.25;2.1" keyTimes="0;.92;.96;1" dur="3.6s" repeatCount="indefinite"/>`);
    const tear = A(`<path d="M-5.6 -18.6 q-1.6 2.6 0 3.6 q1.6 -1 0 -3.6 z" fill="#7ec8ff"><animateTransform attributeName="transform" type="translate" values="0 0;0 9" dur="1.6s" repeatCount="indefinite"/><animate attributeName="opacity" values="0;1;1;0" keyTimes="0;.15;.75;1" dur="1.6s" repeatCount="indefinite"/></path>`);
    const eyes = sad
      ? `<path d="M-8 -22.8 L-3.4 -24.6 M8 -22.8 L3.4 -24.6" stroke="#2a1f24" stroke-width="1.2" stroke-linecap="round"/>
         <ellipse cx="-5.2" cy="-20.6" rx="1.7" ry="1.9" fill="#2a1f24">${blink}</ellipse><ellipse cx="5.2" cy="-20.6" rx="1.7" ry="1.9" fill="#2a1f24">${blink}</ellipse>${tear}`
      : cheer
      ? '<path d="M-7.4 -21.6 q2.2 -2.6 4.4 0 M3 -21.6 q2.2 -2.6 4.4 0" stroke="#2a1f24" stroke-width="1.6" fill="none" stroke-linecap="round"/>'
      : `<ellipse cx="-5.2" cy="-21.4" rx="1.9" ry="2.1" fill="#2a1f24">${blink}</ellipse><ellipse cx="5.2" cy="-21.4" rx="1.9" ry="2.1" fill="#2a1f24">${blink}</ellipse>
         <circle cx="-4.6" cy="-22.2" r=".6" fill="#fff"/><circle cx="5.8" cy="-22.2" r=".6" fill="#fff"/>`;
    const mouth = sad
      ? '<path d="M-2.8 -14.6 Q0 -17.2 2.8 -14.6" stroke="#2a1f24" stroke-width="1.3" fill="none" stroke-linecap="round"/>'
      : cheer
      ? '<path d="M-3.4 -17.6 Q0 -12.6 3.4 -17.6 Z" fill="#7d0d22"/><path d="M-1.6 -15.2 Q0 -13.9 1.6 -15.2" stroke="#ff8a9a" stroke-width="1.2" fill="none"/>'
      : '<path d="M-2.6 -17.4 Q0 -15 2.6 -17.4" stroke="#2a1f24" stroke-width="1.3" fill="none" stroke-linecap="round"/>';
    const hand = (x, y) => `<circle cx="${x}" cy="${y}" r="1.9" fill="#f6c9a0"/>`;
    const armL = '<path d="M-12 -18 Q-16 -14 -15.5 -10" stroke="#f4f1f2" stroke-width="2.6" fill="none" stroke-linecap="round"/>' + hand(-15.4, -9.6);
    const arms = order
      // Tangan kanan angkat resit pesanan (bergoyang), loceng berdenting di sebelah kepala.
      ? `<g>${armL}</g><g><path d="M12 -18 Q17 -21 17.5 -26" stroke="#f4f1f2" stroke-width="2.6" fill="none" stroke-linecap="round"/>
           <g>${rot(18, -27, -10, 10, '.6s')}<rect x="14.5" y="-38" width="9" height="11" rx="1" fill="#fff" stroke="#d9cfd3" stroke-width=".5"/><path d="M16.3 -35 h5.4 M16.3 -32.6 h5.4 M16.3 -30.2 h3.4" stroke="#c21a3a" stroke-width=".9" stroke-linecap="round"/></g>${hand(17.6, -26.6)}</g>`
      : cook
      // Dua tangan pegang kuali di depan, kuali bergoncang.
      ? `<path d="M-12 -18 Q-13 -12 -7.6 -9.6 M12 -18 Q13 -12 7.6 -9.6" stroke="#f4f1f2" stroke-width="2.6" fill="none" stroke-linecap="round"/>`
      : ready
      // Angkat kotak popcorn siap dengan tangan kanan.
      ? `<g>${armL}</g><g><path d="M12 -18 Q18 -20 18.5 -27" stroke="#f4f1f2" stroke-width="2.6" fill="none" stroke-linecap="round"/>
           <path d="M14.4 -36 L23.6 -36 L22.4 -27.6 L15.6 -27.6 Z" fill="#c21a3a"/><path d="M16.8 -36 L17.2 -27.6 M21.2 -36 L20.8 -27.6" stroke="#fff" stroke-width="1"/>
           <circle cx="16.4" cy="-37.2" r="1.8" fill="#ffd86b"/><circle cx="19" cy="-38.4" r="2" fill="#fff1c2"/><circle cx="21.6" cy="-37.2" r="1.8" fill="#ffd86b"/>${hand(18.6, -27.4)}</g>`
      : deliver
      // Berjalan: tangan kiri berayun, tangan kanan bawa dulang (bergoyang sedikit).
      ? `<g>${rot(-12, -18, 18, -18, step)}${armL}</g><g><path d="M12 -18 Q17 -19 17 -24" stroke="#f4f1f2" stroke-width="2.6" fill="none" stroke-linecap="round"/>
           <g>${rot(17, -25, -5, 5, '.46s')}<rect x="10" y="-26.2" width="15" height="1.8" rx=".9" fill="#a9aeb3"/>
           <path d="M12 -26.2 L12.8 -32 L16.4 -32 L17.2 -26.2 Z" fill="#c21a3a"/><circle cx="13.4" cy="-33" r="1.5" fill="#ffd86b"/><circle cx="15.8" cy="-33.4" r="1.6" fill="#fff1c2"/>
           <path d="M19 -26.2 L19.4 -31.4 L23 -31.4 L23.4 -26.2 Z" fill="#f4f1f2"/><path d="M21.2 -31.4 L22 -34.4" stroke="#c21a3a" stroke-width=".8"/></g>${hand(17, -24.4)}</g>`
      : cheer
      ? `<g>${rot(-12, -19, -12, 12, '.35s')}<path d="M-12 -19 Q-17 -24 -17 -31" stroke="#f4f1f2" stroke-width="2.6" fill="none" stroke-linecap="round"/><circle cx="-17" cy="-31.6" r="2" fill="#f6c9a0"/></g>
         <g>${rot(12, -19, 12, -12, '.35s')}<path d="M12 -19 Q17 -24 17 -31" stroke="#f4f1f2" stroke-width="2.6" fill="none" stroke-linecap="round"/><circle cx="17" cy="-31.6" r="2" fill="#f6c9a0"/></g>`
      : `<g>${walk ? rot(-12, -18, 18, -18, step) : ''}<path d="M-12 -18 Q-16 -14 -15.5 -10" stroke="#f4f1f2" stroke-width="2.6" fill="none" stroke-linecap="round"/><circle cx="-15.4" cy="-9.6" r="1.9" fill="#f6c9a0"/></g>
         <g>${walk ? rot(12, -18, -18, 18, step) : ''}<path d="M12 -18 Q16 -14 15.5 -10" stroke="#f4f1f2" stroke-width="2.6" fill="none" stroke-linecap="round"/><circle cx="15.4" cy="-9.6" r="1.9" fill="#f6c9a0"/></g>`;
    const leg = (x, a, b) => `<g>${walk ? rot(x, -6, a, b, step) : ''}<path d="M${x} -6 L${x} -1.2" stroke="#2a1f24" stroke-width="2.8" stroke-linecap="round"/><ellipse cx="${x + 1}" cy="-.9" rx="2.6" ry="1.4" fill="#c21a3a"/></g>`;
    // Kuali + bijirin meletup + topi chef (cook); loceng berdenting (order); kilauan (ready).
    const kernel = (x, dx, begin) => A(`<circle cx="${x}" cy="-10" r="1.5" fill="#fff1c2" opacity="0"><animate attributeName="cy" values="-10;-20;-15" dur=".9s" begin="${begin}" repeatCount="indefinite"/><animate attributeName="cx" values="${x};${x + dx}" dur=".9s" begin="${begin}" repeatCount="indefinite"/><animate attributeName="opacity" values="0;1;1;0" keyTimes="0;.1;.7;1" dur=".9s" begin="${begin}" repeatCount="indefinite"/></circle>`);
    const extra = cook
      ? `<g transform="translate(0 -1)">${rot(0, -9, -7, 7, '.3s')}<path d="M10 -9.6 L19 -11.2" stroke="#2a1f24" stroke-width="2" stroke-linecap="round"/><path d="M-10 -10 Q0 -3.6 10 -10 Z" fill="#3b3438"/><ellipse cx="0" cy="-10" rx="10" ry="1.8" fill="#57505a"/>${hand(-7.6, -9.6)}${hand(7.6, -9.6)}</g>
         ${kernel(-3, -5, '0s')}${kernel(1, 4, '.3s')}${kernel(4, 7, '.6s')}
         <g><circle cx="-5.6" cy="-43.4" r="4.8" fill="#fff"/><circle cx="0" cy="-46.4" r="5.6" fill="#fff"/><circle cx="5.6" cy="-43.4" r="4.8" fill="#fff"/><rect x="-10" y="-40.6" width="20" height="6" rx="1.4" fill="#fff" stroke="#e1d8dc" stroke-width=".6"/><path d="M-10 -36.4 H10" stroke="#e1d8dc" stroke-width=".6"/></g>`
      : '';
    const outside = order
      ? `<g transform="translate(-15 -42)"><g>${rot(0, -4, -22, 22, '.5s')}<path d="M-4 1 Q-4 -6 0 -6 Q4 -6 4 1 Z" fill="#ffcc33"/><rect x="-5" y=".4" width="10" height="1.8" rx=".9" fill="#e9a91a"/><circle cx="0" cy="3.2" r="1.3" fill="#e9a91a"/></g>
           ${A('<path d="M-7.4 -4 q-1.6 2.4 0 4.8 M7.4 -4 q1.6 2.4 0 4.8" stroke="#ffcc33" stroke-width="1" fill="none" stroke-linecap="round"><animate attributeName="opacity" values="0;1;0" dur=".5s" repeatCount="indefinite"/></path>')}</g>`
      : ready
      ? A(`<g fill="#ffe27a"><path d="M-17 -40 l1 2.4 2.4 1 -2.4 1 -1 2.4 -1 -2.4 -2.4 -1 2.4 -1 z"><animate attributeName="opacity" values="0;1;0" dur="1s" repeatCount="indefinite"/></path><path d="M25 -42 l.8 1.8 1.8 .8 -1.8 .8 -.8 1.8 -.8 -1.8 -1.8 -.8 1.8 -.8 z"><animate attributeName="opacity" values="0;1;0" dur="1s" begin=".5s" repeatCount="indefinite"/></path></g>`)
      : '';
    const puff = (x, y, r, c, d) => `<circle cx="${x}" cy="${y}" r="${r}" fill="${c}">${walk || cheer || cook || ready ? A(`<animate attributeName="cy" values="${y};${y - 1.2};${y}" dur="${d}" repeatCount="indefinite"/>`) : ''}</circle>`;
    return `<svg class="pop-mascot" viewBox="-22 -56 44 58" width="${size}" height="${Math.round(size * 58 / 44)}" overflow="visible" aria-hidden="true">
      <ellipse cx="0" cy="0" rx="10" ry="2" fill="#000" opacity=".35">${cheer ? A('<animate attributeName="rx" values="10;6;10" dur=".7s" repeatCount="indefinite"/>') : ''}</ellipse>
      ${leg(-5, 22, -22)}${leg(5, -22, 22)}
      <g>${bob}
        ${arms}
        ${puff(-8, -32, 5.2, '#ffd86b', '.5s')}${puff(8, -32, 5.2, '#ffd86b', '.6s')}${puff(-3, -36, 5.6, '#fff1c2', '.55s')}${puff(4, -37, 5.4, '#ffe9a8', '.45s')}${puff(0, -40.5, 4.2, '#ffd86b', '.65s')}
        <path d="M-13 -31 L13 -31 L10.4 -5 L-10.4 -5 Z" fill="#fff"/>
        <path d="M-7.6 -31 L-6.2 -5 L-3 -5 L-3.6 -31 Z M3.6 -31 L3 -5 L6.2 -5 L7.6 -31 Z" fill="#e2405c"/>
        <path d="M-13.6 -33 H13.6 V-30 H-13.6 Z" fill="#c21a3a" rx="1"/>
        <rect x="-8.6" y="-25.4" width="17.2" height="11.6" rx="5.8" fill="#fff" opacity=".92"/>
        ${eyes}
        <circle cx="-7.6" cy="-17.6" r="1.6" fill="#ff8a9a" opacity=".7"/><circle cx="7.6" cy="-17.6" r="1.6" fill="#ff8a9a" opacity=".7"/>
        ${mouth}
        ${extra}
      </g>
      ${outside}
    </svg>`;
  }

  /** Isi elemen "Memuatkan…" dengan maskot popcorn melompat (teks asal kekal di bawah). */
  function loadingMascot(el) {
    if (!el || el.dataset.mascot) return;
    el.dataset.mascot = '1';
    const txt = el.textContent.trim().replace(/(…|\.{3})$/, '');
    el.classList.add('loading-pop');
    el.innerHTML = `${popMascot('cheer', 64)}<span class="lp-shadow" aria-hidden="true"></span><span class="lp-txt">${esc(txt)}<b class="lp-dots" aria-hidden="true"><i>.</i><i>.</i><i>.</i></b></span>`;
  }

  // Ikon popcorn premium untuk header penonton (baldi merah-putih berjalur, bertih emas berkilat).
  const POPCORN = `<svg viewBox="0 0 48 48" aria-hidden="true"><defs>
    <linearGradient id="pcB" x1="0" x2="1"><stop offset="0" stop-color="#7a0f22"/><stop offset=".5" stop-color="#c41f3b"/><stop offset="1" stop-color="#7a0f22"/></linearGradient>
    <radialGradient id="pcK" cx=".35" cy=".3" r=".8"><stop offset="0" stop-color="#fff6d6"/><stop offset=".55" stop-color="#ffd257"/><stop offset="1" stop-color="#e0a516"/></radialGradient></defs>
    <path d="M11 19h26l-3.2 23.2a2.4 2.4 0 0 1-2.4 2H16.6a2.4 2.4 0 0 1-2.4-2Z" fill="url(#pcB)"/>
    <path d="M17.2 19l1.6 25.2h3.6L21.6 19ZM26.4 19l-.8 25.2h3.6L30.8 19Z" fill="#fff" opacity=".92"/>
    <path d="M10 17.5h28a1.5 1.5 0 0 1 0 3H10a1.5 1.5 0 0 1 0-3Z" fill="#ffce35"/>
    <g fill="url(#pcK)"><circle cx="14.5" cy="15" r="4.6"/><circle cx="21" cy="11.5" r="5.2"/><circle cx="27.8" cy="12" r="5"/><circle cx="33.6" cy="15.4" r="4.4"/><circle cx="24.6" cy="6.8" r="4"/><circle cx="17.4" cy="8.4" r="3.4"/><circle cx="31" cy="8" r="3.2"/></g>
    <g fill="#fff" opacity=".7"><circle cx="20" cy="9.6" r="1.2"/><circle cx="26.6" cy="10" r="1.1"/><circle cx="13.6" cy="13.4" r="1"/></g></svg>`;
  window.SP = { POPCORN, loadingMascot, popMascot, seatPlan, seatIcon, seatGrid, thanks, seatCount, esc, rm, clock, api, toast, store, logout, beep, alarm, urgent, siren, chime, speak, primeSpeech, wakeAudio, unlockAudio, alerter, popcornSky, PAY_LABEL, LOGO, LANG, t, groupLabel };
  applyI18n();
  // Nama panggung (cth. TGV TAIPING) untuk header dan skrin penonton.
  if (document.querySelector('[data-cinema]')) {
    fetch('/api/public/info').then((r) => r.json()).then((d) => {
      document.querySelectorAll('[data-cinema]').forEach((el) => { el.textContent = d.cinema || ''; el.hidden = !d.cinema; });
    }).catch(() => {});
  }
})();
