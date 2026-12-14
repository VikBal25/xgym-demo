// Сервис-воркер: приложение открывается мгновенно и без сети показывает оболочку.
const CACHE = 'xgym-app-v16';
const SHELL = ['/app/', '/app/app.js', '/app/app.css', '/shared/base.css', '/shared/ui.js', '/shared/version.js', '/shared/special.js', '/vendor/jsQR.js', '/shared/xgym-emblem-white.svg', '/shared/img/g16.jpg', '/shared/img/g1.jpg'];
self.addEventListener('install', (e) => { e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL)).then(() => self.skipWaiting())); });
self.addEventListener('activate', (e) => { e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener('fetch', (e) => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.pathname.startsWith('/api/')) return; // данные — всегда с сервера
  e.respondWith(fetch(e.request).then(r => { const copy = r.clone(); caches.open(CACHE).then(c => c.put(e.request, copy)); return r; }).catch(() => caches.match(e.request, { ignoreSearch: true })));
});

// Push-уведомления: «абонемент заканчивается через 3 дня», «с днём рождения»
self.addEventListener('push', (e) => {
  let d = {}; try { d = e.data.json(); } catch { d = { title: 'X-GYM', body: e.data?.text() || '' }; }
  e.waitUntil(self.registration.showNotification(d.title || 'X-GYM', {
    body: d.body || '', icon: '/app/icon-192.png', badge: '/app/icon-192.png', tag: d.type || 'xgym', data: { url: d.url || '/app/' }, vibrate: [80, 40, 80],
  }));
});
self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  const url = e.notification.data?.url || '/app/';
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(ws => {
    const w = ws.find(x => new URL(x.url).pathname.startsWith('/app'));
    return w ? w.focus() : self.clients.openWindow(url);
  }));
});
