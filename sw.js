/* The app opens with no internet (b242).

   Without this, refreshing the page with no signal showed the browser's own
   "no internet" page instead of the app, so nobody could sell, and nobody
   could see that their waiting changes were still safe on the device.

   The page itself, its settings and its pictures are kept on the device every
   time they load. While online the newest copy always wins (the network is
   asked first), so an update is never held back. With no signal, or one too
   slow to answer, the kept copy opens instead, and the app draws the last data
   it saw plus every change still waiting to send.

   Only this site's own files and the Google fonts pass through here. The app's
   saves and reads go to the server directly and are never stored or answered
   from here. */
/* v2 (b299): v1 also kept the page under "./" from the day it was installed
   and, on a slow signal, opened that copy (Gita saw b265 days later), so the
   page is now kept under one name only and that copy is always the newest. */
const CACHE = 'tbs-shell-v2';
const SHELL = ['index.html', 'config.js', 'favicon.ico', 'favicon.png', 'favicon-192.png',
               'apple-touch-icon.png', 'Srila_Prabhupada.jpeg', 'Gurudeva.jpeg'];
const SLOW_MS = 6000;      // a signal this slow is treated as none, for opening the page

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE)
    .then(c => Promise.all(SHELL.map(u => c.add(new Request(u, { cache: 'reload' })).catch(() => {}))))
    .then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil(caches.keys()
    .then(keys => Promise.all(keys.filter(k => k.startsWith('tbs-shell-') && k !== CACHE).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});

const FONTS = /^https:\/\/fonts\.(googleapis|gstatic)\.com\//;

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  const own = url.origin === self.location.origin;
  if (!own && !FONTS.test(req.url)) return;          // the server, and everything else: untouched
  /* b668 (Gita, 28 Dec: opening from the home screen "is very slow"): the fonts and the app's own pictures, which hardly
     ever change, open from the phone at once; the newest copy is fetched behind for next time. The page itself and
     config.js still always ask the network first. */
  if (!own || /\.(png|jpe?g|ico|webmanifest)$/i.test(url.pathname)) e.respondWith(keptFirst(req, e));
  else if (own && req.mode === 'navigate') e.respondWith(openPage(req, e));
  else e.respondWith(fresh(req, own));
});

async function keptFirst(req, e) {
  const cache = await caches.open(CACHE), k = await cache.match(req);
  const net = fetch(req).then(res => {
    if (res && (res.ok || res.type === 'opaque')) return cache.put(req, res.clone()).catch(() => {}).then(() => res);
    return res;
  });
  if (!k) return net;
  try { e.waitUntil(net.catch(() => {})); } catch (err) { net.catch(() => {}); }
  return k;
}

/* b693 (Gita, 29 Dec 2026: "The app is still really slow to load on the phone"): every new version is the whole app to
   download again (about 1 MB), and on a weak signal opening waited for all of it. The network is still asked first. The same
   version: opens from the phone. A newer one: opened when it arrives within a few seconds, as nearly always; when it will
   clearly take longer, the version on the phone opens now, with the latest records from the server as ever, and the new one
   is fetched behind for the next opening. A refresh always waits for the newest. */
const NEW_LOOK_MS = 900, NEW_MOST_MS = 3000;
async function openPage(req, e) {
  const cache = await caches.open(CACHE), kept = await cache.match('index.html');
  let refresh = /^(reload|no-cache|no-store)$/.test(req.cache || '');
  try { const a = await caches.open('tbs-ask'), m = await a.match('newest'); if (m) { await a.delete('newest'); refresh = refresh || Date.now() - Number(await m.text()) < 60000; } } catch (err) {}
  if (!kept || refresh) return fresh(req, true);
  const net = fetch(req.url, { cache: 'no-cache', credentials: 'same-origin' }).catch(() => null);
  let timer; const slow = new Promise(r => { timer = setTimeout(r, SLOW_MS); });
  const res = await Promise.race([net, slow]); clearTimeout(timer);
  if (!res) {                                              // no signal, or no answer yet: kept for next time if it comes
    try { e.waitUntil(net.then(r => r && r.ok ? cache.put('index.html', r) : null).catch(() => {})); } catch (err) {}
    return kept;
  }
  if (!res.ok || !res.body) return res;
  const tag = res.headers.get('etag');
  if (tag && tag === kept.headers.get('etag')) { res.body.cancel().catch(() => {}); return kept; }
  // A newer version: read as it comes, and judged by how fast it does.
  const size = (await kept.clone().arrayBuffer()).byteLength, parts = []; let got = 0;
  const reader = res.body.getReader();
  const all = (async () => { for (;;) { const x = await reader.read(); if (x.done) break; parts.push(x.value); got += x.value.byteLength; }
    const page = () => new Response(new Blob(parts, { type: 'text/html' }), { status: 200, headers: Object.assign({ 'Content-Type': 'text/html; charset=utf-8' }, tag ? { ETag: tag } : {}) });
    await cache.put('index.html', page()).catch(() => {}); return page(); })().catch(() => null);
  try { e.waitUntil(all); } catch (err) {}
  const wait = ms => new Promise(r => setTimeout(r, ms));
  let page = await Promise.race([all, wait(NEW_LOOK_MS)]);
  if (page) return page;
  if (got > 0 && got / size > NEW_LOOK_MS / NEW_MOST_MS) page = await Promise.race([all, wait(NEW_MOST_MS - NEW_LOOK_MS)]);
  return page || kept;
}

/* The network first; the kept copy when it fails or is too slow. */
async function fresh(req, own) {
  const cache = await caches.open(CACHE);
  // The page is one file whatever follows the "?" (?practice, a share link).
  const kept = () => req.mode === 'navigate' ? cache.match('index.html')
    : cache.match(req, { ignoreSearch: false });
  // The page itself always asks the server, past the browser's own copy.
  const net = (own && req.mode === 'navigate' ? fetch(req.url, { cache: 'no-cache', credentials: 'same-origin' }) : fetch(req)).then(res => {
    if (res && (res.ok || res.type === 'opaque')) {
      const copy = res.clone();
      // Keep the page under one name, so any address of it opens offline.
      const key = own && req.mode === 'navigate' ? 'index.html' : req;
      cache.put(key, copy).catch(() => {});
    }
    return res;
  });
  let timer;
  const slow = new Promise(r => { timer = setTimeout(r, SLOW_MS); }).then(kept);
  try {
    const first = await Promise.race([net.catch(() => null), slow]);
    clearTimeout(timer);
    if (first) return first;
    const k = await kept();
    if (k) return k;
    return await net;               // nothing kept yet: whatever the network says
  } catch (err) {
    const k = await kept();
    if (k) return k;
    throw err;
  }
}

/* Phone notifications (b430). The server sends a short message through the
   phone maker's own free push service; here it is shown, and a tap opens the
   app at the bell. A red count goes on the app's icon where the phone allows. */
/* b601 (Gita, live Build Note, 26 Dec: "They should only show when something is new and only show the number of new
   notifications. Right now it shows the total number of notifications."): the icon's number counts the messages that
   came since the bell was last opened, kept here; opening the bell sets it back to nothing and clears the old messages
   from the phone. (Before, it counted every message still sitting on the phone.) */
const BADGE = 'tbs-badge';
const badgeGet = () => caches.open(BADGE).then(c => c.match('n')).then(r => r ? r.text() : '0').then(t => Number(t) || 0).catch(() => 0);
const badgeSet = n => caches.open(BADGE).then(c => c.put('n', new Response(String(n)))).catch(() => {});
self.addEventListener('push', e => {
  let m = {};
  try { m = e.data ? e.data.json() : {}; } catch (err) { m = { body: e.data ? e.data.text() : '' }; }
  const title = m.title || 'Book Sales';
  e.waitUntil(Promise.all([
    self.registration.showNotification(title, { body: m.body || '', tag: m.tag || 'tbs', renotify: true,
      icon: 'home-icon-192.png', badge: 'favicon-192.png', data: { url: m.url || './' } }),
    badgeGet().then(n => badgeSet(n + 1).then(() => (self.navigator && self.navigator.setAppBadge) ? self.navigator.setAppBadge(n + 1) : null)).catch(() => {})
  ]));
});
self.addEventListener('message', e => {
  if (!e.data || e.data.type !== 'tbs-seen') return;
  e.waitUntil(Promise.all([
    badgeSet(0),
    (self.navigator && self.navigator.clearAppBadge) ? self.navigator.clearAppBadge().catch(() => {}) : null,
    self.registration.getNotifications().then(list => list.forEach(n => n.close())).catch(() => {})
  ]));
});

self.addEventListener('notificationclick', e => {
  e.notification.close();
  const url = new URL((e.notification.data && e.notification.data.url) || './', self.location.href).href;
  /* b438: an app already open is told where to go (iPhones do not let a worker change an
     open app's address), so the bell opens at that request; otherwise the app opens there. */
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(list => {
    const base = u => u.split('#')[0].split('?')[0];
    const same = list.find(c => base(c.url) === base(url) && /[?&]practice/.test(c.url) === /[?&]practice/.test(url)) || list[0];
    if (same) {
      same.postMessage({ type: 'tbs-go', url });
      return same.focus().catch(() => {});
    }
    return self.clients.openWindow(url);
  }));
});
