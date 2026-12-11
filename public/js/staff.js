// Papan pesanan staff: muat, kemas kini langsung melalui socket, dan muat semula berkala.
(function () {
  const { api } = window.SP;

  window.SP.staffBoard = function ({ render, onError }) {
    let busy = false;
    let again = false;
    let last = [];

    async function refresh() {
      if (busy) { again = true; return; }
      busy = true;
      try {
        last = await api('/api/staff/orders');
        render(last);
        onError('');
      } catch (e) {
        onError(e.message);
      } finally {
        busy = false;
        if (again) { again = false; refresh(); }
      }
    }

    if (window.io) {
      const socket = window.io();
      socket.on('orders:changed', refresh);
      socket.on('config:changed', () => window.dispatchEvent(new Event('sp:config')));
      // Penonton yang sedang memilih kerusi / menu (live, sebelum pesanan dihantar).
      socket.on('picking:cancel', (c) => window.dispatchEvent(new CustomEvent('sp:pickcancel', { detail: c || {} })));
      socket.on('picking', (list) => window.dispatchEvent(new CustomEvent('sp:picking', { detail: Array.isArray(list) ? list : [] })));
      socket.on('connect', refresh);
      // Pelayan dikemas kini (versi berubah): muat semula halaman untuk dapatkan kod terbaru.
      let build = null;
      socket.on('build', (b) => {
        if (build && b !== build) setTimeout(() => location.reload(), 1500 + Math.random() * 3000);
        build = b;
      });
      socket.on('disconnect', () => onError(window.SP.t('Sambungan terputus. Menyambung semula…')));
    }
    // Sandaran jika socket tidak sampai, dan untuk kemas kini kiraan minit.
    setInterval(refresh, 20000);
    refresh();

    return {
      refresh,
      get orders() { return last; },
      me: () => api('/api/auth/me').catch(() => null),
    };
  };
})();
