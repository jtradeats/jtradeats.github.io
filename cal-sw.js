// J. planner service worker: opens the planner from a copy kept on the device, and shows alerts pushed by the cal Worker.
// Registered by cal.html with scope /cal.html, so it never touches the other pages on this site.
// Only cal.html itself is kept. Each opening shows the kept copy at once; if the newest one differs, the page reloads itself.
const PAGE_CACHE = 'cal-page-v1';
const PAGE_URL = new URL('cal.html', self.location.href).href;
const keptPage = () => caches.match(PAGE_URL, { cacheName: PAGE_CACHE }).catch(() => undefined);

// Fetches the newest page, keeps it, and says whether it differs from the copy held before.
async function updatePage(before) {
  const old = before ? before.then(r => r && r.clone().text()) : keptPage().then(r => r && r.text());
  const res = await fetch(PAGE_URL, { cache: 'no-cache' });   // unchanged pages come back as a small "not modified"
  if (!res.ok || res.redirected) return { res, changed: false };
  const text = await res.clone().text(), had = await old;
  if (had !== text) await (await caches.open(PAGE_CACHE)).put(PAGE_URL, res.clone());
  return { res, changed: !!had && had !== text };
}

let latest = null;   // the check started by the last opening

self.addEventListener('install', e => {
  self.skipWaiting();
  e.waitUntil(updatePage().catch(() => {}));
});
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));

self.addEventListener('fetch', event => {
  const req = event.request;
  if (req.mode !== 'navigate' || req.url.split(/[?#]/)[0] !== PAGE_URL) return;
  const kept = keptPage();
  const check = latest = updatePage(kept);
  event.waitUntil(check.catch(() => {}));
  event.respondWith((async () => (await kept) || check.then(x => x.res.clone(), () => fetch(req)))());
});

// The page asks whether it is out of date: on opening, and again each time it comes back to the screen.
self.addEventListener('message', event => {
  const m = event.data || {}, port = event.ports && event.ports[0];
  if (m.type !== 'newer?' || !port) return;
  const check = (!m.again && latest) || updatePage();
  event.waitUntil(check.then(x => port.postMessage(x.changed), () => port.postMessage(false)));
});

self.addEventListener('push', event => {
  let m = {};
  try { m = event.data ? event.data.json() : {}; } catch (e) { m = { body: event.data ? event.data.text() : '' }; }
  const title = String(m.title || 'planner').slice(0, 80), body = String(m.body || '').slice(0, 200);
  event.waitUntil((async () => {
    // Always show it: iOS can drop a subscription after pushes that show nothing.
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
