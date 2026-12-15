// Service worker JustScan: HANYA untuk notifikasi popup staff (Web Push). Tiada cache / fetch handler,
// jadi halaman sentiasa dimuat terus dari server seperti biasa.
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));

self.addEventListener('push', (e) => {
  let d = {};
  try { d = e.data ? e.data.json() : {}; } catch { d = { title: 'JustScan', body: e.data ? e.data.text() : '' }; }
  e.waitUntil((async () => {
    // Jika skrin staff sedang dibuka dan kelihatan, ia sudah berbunyi: popup senyap sahaja (tidak menjerit dua kali).
    const wins = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    const watching = wins.some((c) => c.visibilityState === 'visible' && new URL(c.url).pathname.startsWith('/dapur'));
    await self.registration.showNotification(d.title || 'JustScan', {
      body: d.body || '',
      tag: d.tag || 'justscan',
      renotify: !watching,
      silent: watching,
      requireInteraction: !!d.sticky && !watching,
      icon: '/img/icon-192.png',
      badge: '/img/badge-96.png',
      vibrate: watching ? [] : [250, 120, 250, 120, 500],
      timestamp: d.at || Date.now(),
      data: { url: d.url || '/dapur' },
    });
  })());
});

self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  const url = (e.notification.data && e.notification.data.url) || '/dapur';
  e.waitUntil((async () => {
    const wins = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    const open = wins.find((c) => new URL(c.url).pathname.startsWith('/dapur'));
    if (open) return open.focus();
    return self.clients.openWindow(url);
  })());
});
