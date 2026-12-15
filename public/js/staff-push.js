// Butang "Popup" di skrin staff: langgan notifikasi popup (Web Push) untuk peranti ini.
// Selepas dihidupkan, peranti dapat popup setiap pesanan baru walaupun /dapur ditutup atau skrin terkunci.
// iPhone / iPad: hanya berfungsi bila dibuka dari ikon "Tambah ke Skrin Utama" (iOS 16.4+).
(function () {
  const { api, toast, t } = window.SP;
  const btn = document.getElementById('pushBtn');
  if (!btn) return;
  const ios = /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const standalone = window.matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
  const supported = 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
  const keyBytes = (s) => {
    const raw = atob((s + '='.repeat((4 - (s.length % 4)) % 4)).replace(/-/g, '+').replace(/_/g, '/'));
    return Uint8Array.from(raw, (c) => c.charCodeAt(0));
  };
  let reg = null;
  let sub = null;

  const paint = (state) => {
    btn.dataset.state = state;
    btn.textContent = state === 'on' ? t('Popup: hidup') : t('Popup: mati');
    btn.title = state === 'on' ? t('Peranti ini dapat popup setiap pesanan baru, walaupun skrin ini ditutup.') : t('Hidupkan popup supaya pesanan baru tetap dimaklumkan walaupun skrin ini ditutup.');
  };

  function help() {
    let d = document.getElementById('pushHelp');
    if (!d) {
      d = document.createElement('dialog');
      d.id = 'pushHelp';
      d.className = 'push-help';
      d.innerHTML = `<h3>${t('Popup di iPhone / iPad')}</h3>
        <ol><li>${t('Di Safari, tekan butang Kongsi (petak dengan anak panah ke atas).')}</li>
        <li>${t('Pilih "Tambah ke Skrin Utama", kemudian "Tambah".')}</li>
        <li>${t('Buka JustScan dari ikon baru di skrin utama dan log masuk.')}</li>
        <li>${t('Tekan butang "Popup" sekali lagi dan benarkan notifikasi.')}</li></ol>
        <p class="muted small">${t('Perlu iOS 16.4 atau lebih baru.')}</p>
        <button class="btn primary" type="button">${t('Faham')}</button>`;
      d.querySelector('button').addEventListener('click', () => d.close());
      document.body.appendChild(d);
    }
    d.showModal();
  }

  async function sw() {
    reg = reg || (await navigator.serviceWorker.register('/sw.js'));
    await navigator.serviceWorker.ready;
    return reg;
  }

  async function init() {
    if (!supported) {
      if (ios && !standalone) paint('off'); else btn.hidden = true;
      return;
    }
    await sw();
    sub = await reg.pushManager.getSubscription();
    if (sub && Notification.permission === 'granted') {
      paint('on');
      // Pastikan server masih simpan langganan ini (cth. selepas staff dipadam / server dipulih).
      api('/api/staff/push', { method: 'POST', body: { subscription: sub.toJSON() } }).catch(() => {});
    } else paint('off');
  }

  async function enable() {
    if (!supported) return help();
    const perm = await Notification.requestPermission();
    if (perm !== 'granted') {
      paint('off');
      return toast(t('Notifikasi disekat. Benarkan notifikasi untuk laman ini dalam tetapan pelayar.'));
    }
    const { key } = await api('/api/staff/push');
    await sw();
    const old = await reg.pushManager.getSubscription();
    if (old) await old.unsubscribe().catch(() => {});
    try {
      sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyBytes(key) });
    } catch {
      paint('off');
      return toast(t('Peranti ini tidak dapat melanggan popup. Guna Chrome (Android) atau buka dari ikon Skrin Utama (iPhone).'));
    }
    await api('/api/staff/push', { method: 'POST', body: { subscription: sub.toJSON(), test: true } });
    paint('on');
    toast(t('Popup dihidupkan. Mesej ujian dihantar ke peranti ini.'));
  }

  async function disable() {
    if (!window.confirm(t('Matikan popup pesanan baru di peranti ini?'))) return;
    if (sub) {
      await api('/api/staff/push/off', { method: 'POST', body: { endpoint: sub.endpoint } }).catch(() => {});
      await sub.unsubscribe().catch(() => {});
      sub = null;
    }
    paint('off');
  }

  btn.addEventListener('click', () => {
    (btn.dataset.state === 'on' ? disable() : enable()).catch((e) => toast((e && e.message) || t('Ralat. Sila cuba lagi.')));
  });
  init().catch(() => paint('off'));
})();
