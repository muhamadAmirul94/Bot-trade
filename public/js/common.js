// Fungsi kongsi untuk semua halaman.
(function () {
  const esc = (s) =>
    String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  const rm = (cents) => `RM${(Number(cents || 0) / 100).toFixed(2)}`;

  const clock = (ts) => {
    if (!ts) return '';
    return new Date(ts).toLocaleTimeString('ms-MY', { hour: 'numeric', minute: '2-digit', hour12: true });
  };

  async function api(path, opts = {}) {
    const init = { method: opts.method || 'GET', headers: {}, credentials: 'same-origin' };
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
      throw new Error('Tiada sambungan internet. Sila cuba lagi.');
    }
    const data = await res.json().catch(() => ({}));
    if (res.status === 401 && opts.redirectOnAuth !== false && !location.pathname.startsWith('/login')) {
      location.href = `/login.html?next=${encodeURIComponent(location.pathname)}`;
    }
    if (!res.ok) {
      const e = new Error(data.error || 'Ralat. Sila cuba lagi.');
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
  function beep() {
    try {
      audio = audio || new (window.AudioContext || window.webkitAudioContext)();
      const t = audio.currentTime;
      [0, 0.22].forEach((d) => {
        const o = audio.createOscillator();
        const g = audio.createGain();
        o.frequency.value = 880;
        g.gain.setValueAtTime(0.0001, t + d);
        g.gain.exponentialRampToValueAtTime(0.4, t + d + 0.02);
        g.gain.exponentialRampToValueAtTime(0.0001, t + d + 0.18);
        o.connect(g).connect(audio.destination);
        o.start(t + d);
        o.stop(t + d + 0.2);
      });
    } catch { /* tiada bunyi */ }
  }
  function unlockAudio() {
    try {
      audio = audio || new (window.AudioContext || window.webkitAudioContext)();
      if (audio.state === 'suspended') audio.resume();
    } catch { /* abaikan */ }
  }

  const PAY_LABEL = { qr: 'DuitNow QR', cash: 'Tunai' };
  const LOGO = '<svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true"><path d="M5 9h14l-1.6 12H6.6z" fill="#fff"/><path d="M5 9h3l1 12H6.6zM10.5 9h3v12h-3zM16 9h3l-1.6 12H15z" fill="#e2405c"/><g fill="#ffe7a0"><circle cx="7.5" cy="7.5" r="2.4"/><circle cx="11" cy="6" r="2.6"/><circle cx="14.5" cy="6.4" r="2.6"/><circle cx="17" cy="8" r="2.2"/></g></svg>';

  window.SP = { esc, rm, clock, api, toast, store, thumb, logout, beep, unlockAudio, PAY_LABEL, LOGO };
})();
