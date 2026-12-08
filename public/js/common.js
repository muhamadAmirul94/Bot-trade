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
    return name.replace(/^perisa\b/i, 'Flavour').replace(/^air\b/i, 'Drink');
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

  // Warna "gambar" item ikut kategori (tiada gambar sebenar dalam Fasa 1).
  const THUMB = {
    combo: 'radial-gradient(circle at 35% 35%,#ffe7a0,#e2405c 65%,#7d0d22)',
    popcorn: 'radial-gradient(circle at 35% 35%,#fff1c2,#f3c24a 60%,#c98a12)',
    minuman: 'radial-gradient(circle at 35% 35%,#e2c2a0,#9b6236 60%,#5a3218)',
    snek: 'radial-gradient(circle at 35% 35%,#ffe08a,#e98a15 60%,#b2470f)',
  };
  const thumb = (cat) => THUMB[String(cat).toLowerCase()] || 'radial-gradient(circle at 35% 35%,#d9cfe0,#6d6080 60%,#3a3044)';

  async function logout() {
    await api('/api/auth/logout', { method: 'POST' }).catch(() => {});
    location.href = '/login.html';
  }

  // Bunyi amaran ringkas (perlu satu klik pengguna dahulu untuk dibenarkan pelayar).
  let audio;
  // Tiga nada naik, cukup kuat untuk dapur yang bising.
  function beep() {
    try {
      audio = audio || new (window.AudioContext || window.webkitAudioContext)();
      const t = audio.currentTime;
      [[0, 880], [0.18, 1175], [0.36, 1568]].forEach(([d, f]) => {
        const o = audio.createOscillator();
        const g = audio.createGain();
        o.type = 'triangle';
        o.frequency.value = f;
        g.gain.setValueAtTime(0.0001, t + d);
        g.gain.exponentialRampToValueAtTime(0.8, t + d + 0.02);
        g.gain.exponentialRampToValueAtTime(0.0001, t + d + 0.16);
        o.connect(g).connect(audio.destination);
        o.start(t + d);
        o.stop(t + d + 0.18);
      });
    } catch { /* tiada bunyi */ }
  }

  function unlockAudio() {
    try {
      audio = audio || new (window.AudioContext || window.webkitAudioContext)();
      if (audio.state === 'suspended') audio.resume();
    } catch { /* abaikan */ }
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
    let pending = 0;
    let timer = null;
    let lock = null;

    const keepAwake = async () => {
      try { if (on && 'wakeLock' in navigator && !lock) { lock = await navigator.wakeLock.request('screen'); lock.addEventListener('release', () => { lock = null; }); } } catch { /* tidak disokong */ }
    };
    const ring = () => {
      if (!on || !unlocked) return;
      beep();
      try { navigator.vibrate && navigator.vibrate([250, 120, 250]); } catch { /* iPhone tidak bergetar */ }
    };
    const paint = () => {
      button.textContent = t(!on ? 'Bunyi: mati' : unlocked ? 'Bunyi: hidup' : 'Ketik untuk hidupkan bunyi');
      button.className = `btn small ${on && unlocked ? 'ghost' : 'primary'}`;
      document.title = pending ? `(${pending}) ${t(title)}` : t(title);
    };
    const unlock = () => {
      if (unlocked || !on) return;
      unlockAudio();
      unlocked = true;
      keepAwake();
      paint();
    };
    // Sentuhan pertama di mana-mana skrin membenarkan bunyi.
    document.addEventListener('pointerdown', unlock, { capture: true });
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') keepAwake(); });
    button.addEventListener('click', () => {
      on = !on;
      store.set('sp_sound', on);
      if (on) { unlock(); ring(); }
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

  window.SP = { esc, rm, clock, api, toast, store, thumb, logout, beep, unlockAudio, alerter, PAY_LABEL, LOGO, LANG, t, groupLabel };
  applyI18n();
})();
