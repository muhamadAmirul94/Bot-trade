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
    return name.replace(/^air panas\b/i, 'Hot drink').replace(/^perisa\b/i, 'Flavour').replace(/^air\b/i, 'Drink');
  };
  function applyI18n() {
    document.documentElement.lang = LANG === 'en' ? 'en' : 'ms';
    document.title = t(document.title);
    document.querySelectorAll('[data-i18n]').forEach((el) => { el.textContent = t(el.textContent.trim()); });
    document.querySelectorAll('[data-i18n-ph]').forEach((el) => { el.placeholder = t(el.placeholder); });
    document.querySelectorAll('[data-i18n-label]').forEach((el) => { el.setAttribute('aria-label', t(el.getAttribute('aria-label'))); });
    const btn = document.getElementById('lang');
    if (btn) {
      btn.textContent = LANG === 'en' ? 'BM' : 'EN';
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
  function thanks({ title, sub, amount, method } = {}) {
    const old = document.getElementById('thanksFx');
    if (old) old.remove();
    const word = title || t('Terima kasih!');
    const letters = [...word].map((ch, i) => `<span style="animation-delay:${0.35 + i * 0.045}s">${ch === ' ' ? '&nbsp;' : esc(ch)}</span>`).join('');
    const bits = Array.from({ length: 26 }, (_, i) => {
      const ang = (i / 26) * Math.PI * 2 + Math.random() * 0.3;
      const dist = 140 + Math.random() * 160;
      const kind = ['🍿', '✨', '🎉', '⭐'][i % 4];
      return `<i style="--x:${(Math.cos(ang) * dist).toFixed(0)}px;--y:${(Math.sin(ang) * dist - 40).toFixed(0)}px;--r:${(Math.random() * 540 - 270).toFixed(0)}deg;animation-delay:${(0.15 + Math.random() * 0.15).toFixed(2)}s">${kind}</i>`;
    }).join('');
    const el = document.createElement('div');
    el.id = 'thanksFx';
    el.className = 'thanks-fx';
    el.setAttribute('role', 'status');
    el.innerHTML = `<div class="tx-card">
      <div class="tx-burst" aria-hidden="true">${bits}</div>
      <svg class="tx-check" viewBox="0 0 100 100" aria-hidden="true"><circle cx="50" cy="50" r="44"/><path d="M29 52 L44 66 L72 37"/></svg>
      <h2 class="tx-title" aria-label="${esc(word)}">${letters}</h2>
      ${amount ? `<p class="tx-amount">${esc(amount)}${method ? ` <small>${esc(method)}</small>` : ''}</p>` : ''}
      ${sub ? `<p class="tx-sub">${esc(sub)}</p>` : ''}
    </div>`;
    document.body.appendChild(el);
    const close = () => { el.classList.add('out'); setTimeout(() => el.remove(), 350); };
    el.addEventListener('click', close);
    setTimeout(close, 3200);
    chime('done');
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
  function seatPlan(svg, rows, picked, main, row) {
    const missOf = (r) => new Set(String(r.missing || '').split(/[,\s]+/).filter(Boolean).map(Number));
    const maxSeat = Math.max(...rows.map((r) => r.to));
    const W = 340, side = 20, top = 22;
    const cw = (W - side * 2) / maxSeat;
    const rh = Math.min(22, Math.max(14, cw * 1.15));
    const H = top + rows.length * rh + 6;
    let g = '';
    rows.forEach((r, i) => {
      const y = top + i * rh;
      const miss = missOf(r);
      const mine = r.row === row;
      g += `<text x="${side / 2}" y="${y + rh / 2}" dy=".35em" text-anchor="middle" font-size="9" font-weight="800" fill="${mine ? '#ffcc33' : '#8c7d83'}">${esc(r.row)}</text>`;
      g += `<text x="${W - side / 2}" y="${y + rh / 2}" dy=".35em" text-anchor="middle" font-size="9" font-weight="800" fill="${mine ? '#ffcc33' : '#8c7d83'}">${esc(r.row)}</text>`;
      for (let n = r.from; n <= r.to; n++) {
        if (miss.has(n)) continue;
        const id = `${r.row}${n}`;
        const on = picked.has(id);
        const x = side + (n - 1) * cw;
        g += `<g class="sp-seat${on ? ' on' : ''}${id === main ? ' main' : ''}" data-s="${esc(id)}" role="button" aria-pressed="${on}" aria-label="${esc(id)}">
          <rect x="${(x + 0.8).toFixed(1)}" y="${(y + 1.5).toFixed(1)}" width="${(cw - 1.6).toFixed(1)}" height="${(rh - 3).toFixed(1)}" rx="3"/>
          ${cw >= 13 ? `<text x="${(x + cw / 2).toFixed(1)}" y="${(y + rh / 2).toFixed(1)}" dy=".35em" text-anchor="middle" font-size="${Math.min(8, cw * 0.5).toFixed(1)}">${n}</text>` : ''}</g>`;
      }
    });
    svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
    svg.innerHTML = `<rect x="${W * 0.2}" y="4" width="${W * 0.6}" height="4" rx="2" fill="#f4f1f2" opacity=".85"/>
      <text x="${W / 2}" y="17" text-anchor="middle" font-size="7" font-weight="700" fill="#8c7d83" letter-spacing="2">${esc(t('SKRIN'))}</text>${g}`;
  }

  window.SP = { seatPlan, thanks, seatCount, esc, rm, clock, api, toast, store, logout, beep, alarm, urgent, siren, chime, speak, primeSpeech, wakeAudio, unlockAudio, alerter, popcornSky, PAY_LABEL, LOGO, LANG, t, groupLabel };
  applyI18n();
  // Nama panggung (cth. TGV TAIPING) untuk header dan skrin penonton.
  if (document.querySelector('[data-cinema]')) {
    fetch('/api/public/info').then((r) => r.json()).then((d) => {
      document.querySelectorAll('[data-cinema]').forEach((el) => { el.textContent = d.cinema || ''; el.hidden = !d.cinema; });
    }).catch(() => {});
  }
})();
