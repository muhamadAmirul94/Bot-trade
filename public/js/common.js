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
  const ctx = () => (audio = audio || new (window.AudioContext || window.webkitAudioContext)());
  // Loceng panjang ~3 saat: tiga nada naik diulang 4 kali, cukup kuat untuk kaunter yang bising.
  function beep(times = 4) {
    try {
      const a = ctx();
      if (a.state === 'suspended') a.resume();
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
      const a = ctx();
      if (a.state === 'suspended') a.resume();
      // Bunyi senyap pendek untuk "buka kunci" audio di iPhone.
      const o = a.createOscillator(); const g = a.createGain();
      g.gain.value = 0.0001; o.connect(g).connect(a.destination); o.start(); o.stop(a.currentTime + 0.05);
      return a.state === 'running';
    } catch { return false; }
  }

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
    const ring = () => {
      if (!on || !unlocked) return;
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
      unlocked = true;
      unlockedAt = Date.now();
      veil.hidden = true;
      keepAwake();
      paint();
      if (pending) ring();
    };
    // Bunyi hidup secara automatik: jika pelayar dah benarkan (pernah guna laman ini), terus hidup.
    // Jika belum, sentuhan pertama di mana-mana skrin (atau tirai) membenarkannya.
    ['pointerdown', 'keydown', 'touchstart'].forEach((ev) => document.addEventListener(ev, unlock, { capture: true }));
    try {
      if (on && ctx().state === 'running') { unlocked = true; keepAwake(); }
      else if (on) {
        audio.resume().then(() => { if (audio.state === 'running') { unlocked = true; veil.hidden = true; keepAwake(); paint(); } }).catch(() => {});
        setTimeout(() => { if (on && !unlocked) veil.hidden = false; }, 400);
      }
    } catch { /* tiada audio */ }
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') keepAwake(); });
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

  window.SP = { esc, rm, clock, api, toast, store, logout, beep, unlockAudio, alerter, popcornSky, PAY_LABEL, LOGO, LANG, t, groupLabel };
  applyI18n();
  // Nama panggung (cth. TGV TAIPING) untuk header dan skrin penonton.
  if (document.querySelector('[data-cinema]')) {
    fetch('/api/public/info').then((r) => r.json()).then((d) => {
      document.querySelectorAll('[data-cinema]').forEach((el) => { el.textContent = d.cinema || ''; el.hidden = !d.cinema; });
    }).catch(() => {});
  }
})();
