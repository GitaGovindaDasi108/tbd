/* node test/swbadge601.js — b601 (Gita, live Build Note, 26 Dec: the phone icon should show only the number of new notifications): the
   worker counts messages since the bell was last opened; opening the bell clears the count and the old messages. */
const fs = require('fs'), vm = require('vm');
const src = fs.readFileSync(require('path').join(__dirname, '..', 'sw.js'), 'utf8');
const L = {}, store = {}, shown = []; let badge = null, closed = 0;
const caches = { open: async n => ({ match: async k => store[n + k] !== undefined ? { text: async () => store[n + k] } : undefined,
  put: async (k, r) => { store[n + k] = await r.text(); }, add: async () => {} }), keys: async () => [], delete: async () => {} };
class Response { constructor(b) { this.b = b; } async text() { return this.b; } }
const self = { addEventListener: (t, f) => { L[t] = f; }, location: { href: 'https://x/' }, skipWaiting() {}, clients: { claim() {} },
  navigator: { setAppBadge: async n => { badge = n; }, clearAppBadge: async () => { badge = 0; } },
  registration: { showNotification: async (t) => { shown.push({ t, close() { closed++; } }); }, getNotifications: async () => shown } };
vm.runInNewContext(src, { self, caches, Response, URL, Request: class {}, fetch: async () => {}, setTimeout, clearTimeout, console });
const fire = async (t, data) => { let p; L[t]({ data, waitUntil: x => { p = x; } }); await p; };
(async () => {
  const msg = o => ({ json: () => o, text: () => '' });
  await fire('push', msg({ title: 'A' })); await fire('push', msg({ title: 'B' })); await fire('push', msg({ title: 'C' }));
  const r = [];
  r.push(['three new messages: icon says 3', badge === 3]);
  await fire('message', { type: 'tbs-seen' });
  r.push(['bell opened: icon cleared and old messages taken off the phone', badge === 0 && closed === 3]);
  await fire('push', msg({ title: 'D' }));
  r.push(['one more new: icon says 1, not the total', badge === 1]);
  r.forEach(([n, ok]) => console.log((ok ? 'PASS ' : 'FAIL ') + n));
  console.log(r.every(x => x[1]) ? 'sw badge: all passed' : 'FAILED');
})();
