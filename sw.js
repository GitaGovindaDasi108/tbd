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
    .then(c => Promise.all(SHELL.map(u => c.add(new Request(u, { cache: 'reload' })).catch(() => {}))).then(() => splitKept(c)))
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
     ever change, open from the phone at once; the newest copy is fetched behind for next time. b730: config.js too, for
     the whole app waited for it, up to 6 seconds on a weak signal. */
  if (own && APP_JS.test(url.pathname)) e.respondWith(appJs(url));
  else if (!own || /\.(png|jpe?g|ico|webmanifest)$|\/config\.js$/i.test(url.pathname)) e.respondWith(keptFirst(req, e));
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

/* b710 (Gita, 29 Dec 2026: "the opening is still slow. It needs to be instant."): the version on the phone opens at once,
   and whether there is a newer one is asked at the same moment, not first. The page asks what came of it ('tbs-newer') while it
   is still waiting for the records, so a newer version that arrives in time is still the one that opens (see newerWait in
   index.html); one that would take long (a weak signal, b693) is kept for the next opening. A refresh always waits for the newest.
   The app's program, nearly all of the page, is kept as a file of its own (app-….js): a browser keeps such a file ready to run,
   but reads one written inside the page all over again at every opening. */
const APP_JS = /\/app-[0-9a-f]{16}\.js$/, BIG = 500000, QUICK_MS = 600;
let NEWER = null;                                          // what the last opening's check found: { known, ready } (promises), landed()
async function openPage(req, e) {
  const cache = await caches.open(CACHE), kept = await cache.match('index.html');
  let refresh = /^(reload|no-cache|no-store)$/.test(req.cache || '');
  try { const a = await caches.open('tbs-ask'), m = await a.match('newest'), k = await a.match('kept');
    if (m) { await a.delete('newest'); refresh = refresh || Date.now() - Number(await m.text()) < 60000; }
    if (k) { await a.delete('kept'); if (kept && Date.now() - Number(await k.text()) < 20000) refresh = false; } } catch (err) {}   // the page itself asks for the version just kept
  if (!kept || refresh) { NEWER = null; return fresh(req, true, e); }
  const tag = kept.headers.get('etag');
  /* b730 (Gita, 31 Dec 2026: "It's still sluggish"): only whether there is a newer one is asked now. Fetching it (about 1 MB) shared a
     weak signal with the records; when the answer takes long, it is fetched only once the records are here ('tbs-landed'). */
  const plain = t => String(t || '').replace(/^W\//, ''), at = Date.now(), ask = m => fetch(req.url, { method: m, cache: 'no-cache', credentials: 'same-origin' }).catch(() => null);
  let landed; const here = new Promise(r => { landed = r; setTimeout(r, 20000); });
  const known = ask('HEAD').then(res => !res || !res.ok || (tag && plain(tag) === plain(res.headers.get('etag'))) ? '' : Date.now() - at < QUICK_MS ? 'newer' : 'later');
  const ready = known.then(async is => {
    if (is === 'later') await here;
    if (is) { const res = await ask('GET'); if (!res || !res.ok || (tag && plain(tag) === plain(res.headers.get('etag')))) return false; await keep(cache, res); return true; }
    if (!kept.headers.get('x-app')) await splitKept(cache); return false; }).catch(() => false);
  NEWER = { known, ready, landed };
  try { e.waitUntil(ready); } catch (err) {}
  return kept;
}

/* The page kept, with its program beside it. The program is put away first, so the page never asks for one that is not there. */
async function keep(cache, res) {
  const text = await res.text(), tag = res.headers.get('etag');
  if (!/<\/html>\s*$/.test(text)) throw new Error('cut short');
  const H = Object.assign({ 'Content-Type': 'text/html; charset=utf-8' }, tag ? { ETag: tag } : {});
  let at = -1, end = -1;
  for (let i = text.indexOf('<script>'); i >= 0; i = text.indexOf('<script>', end)) { end = text.indexOf('</script>', i); if (end < 0) break; if (end - i > BIG) { at = i + 8; break; } }
  if (at < 0 || !(self.crypto && crypto.subtle)) return cache.put('index.html', new Response(text, { headers: H }));
  const js = text.slice(at, end), sum = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(js)));
  const name = 'app-' + Array.from(sum.slice(0, 8), b => b.toString(16).padStart(2, '0')).join('') + '.js';
  const was = await cache.match('index.html'), old = was && was.headers.get('x-app');
  if (!(await cache.match(name))) await cache.put(name, new Response(js, { headers: { 'Content-Type': 'text/javascript; charset=utf-8' } }));
  await cache.put('index.html', new Response(text.slice(0, at - 8) + '<script src="' + name + '" onerror="appLost()">' + text.slice(end),
    { headers: Object.assign(H, { 'x-app': name }) }));
  // The one before stays too: a page being opened just now may still ask for it.
  for (const k of await cache.keys()) { const p = new URL(k.url).pathname; if (APP_JS.test(p) && !p.endsWith(name) && !(old && p.endsWith(old))) await cache.delete(k); }
}
async function splitKept(cache) { try { const k = await cache.match('index.html'); if (k && !k.headers.get('x-app')) await keep(cache, k); } catch (err) {} }
async function appJs(url) {
  const cache = await caches.open(CACHE);
  return (await cache.match(url.pathname.split('/').pop())) || new Response('', { status: 404 });
}

/* The network first; the kept copy when it fails or is too slow. */
async function fresh(req, own, e) {
  const cache = await caches.open(CACHE);
  // The page is one file whatever follows the "?" (?practice, a share link).
  const kept = () => req.mode === 'navigate' ? cache.match('index.html')
    : cache.match(req, { ignoreSearch: false });
  // The page itself always asks the server, past the browser's own copy.
  const net = (own && req.mode === 'navigate' ? fetch(req.url, { cache: 'no-cache', credentials: 'same-origin' }) : fetch(req)).then(res => {
    if (res && (res.ok || res.type === 'opaque')) {
      const copy = res.clone();
      // Keep the page under one name, so any address of it opens offline.
      if (own && req.mode === 'navigate') { if (res.ok) { const p = keep(cache, copy).catch(() => {}); try { if (e) e.waitUntil(p); } catch (err) {} } }
      else cache.put(req, copy).catch(() => {});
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
  // b710: a page being opened asks whether there is a newer version, and is told again once that one is kept.
  if (e.data && e.data.type === 'tbs-newer' && e.ports[0]) { const N = NEWER, say = x => { try { e.ports[0].postMessage(x); } catch (err) {} };
    if (!N) return say('same');
    e.waitUntil(N.known.then(is => { if (!is) return say('same'); say(is); return N.ready.then(ok => say(ok ? 'ready' : 'same')); })); return; }
  if (e.data && e.data.type === 'tbs-landed') { if (NEWER) NEWER.landed(); return; }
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
