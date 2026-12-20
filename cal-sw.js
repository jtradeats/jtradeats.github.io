// J. planner service worker: only shows alerts pushed by the cal Worker. No caching and no fetch handler,
// so it never touches the other pages on this site. Registered by cal.html with scope /cal.html.
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));

self.addEventListener('push', event => {
  let m = {};
  try { m = event.data ? event.data.json() : {}; } catch (e) { m = { body: event.data ? event.data.text() : '' }; }
  const title = String(m.title || 'planner').slice(0, 80), body = String(m.body || '').slice(0, 200);
  event.waitUntil((async () => {
    // If the planner is open and in view, its own toast already shows the reminder.
    const wins = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    if (wins.some(w => w.visibilityState === 'visible') && m.tag !== 'test') return;
    await self.registration.showNotification(title, { body, tag: m.tag || undefined, renotify: false });
  })());
});

self.addEventListener('notificationclick', event => {
  event.notification.close();
  event.waitUntil((async () => {
    const wins = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    const open = wins.find(w => /\/cal(\.html)?(\?|#|$)/.test(w.url));
    if (open) return open.focus();
    return self.clients.openWindow('./cal.html');
  })());
});
