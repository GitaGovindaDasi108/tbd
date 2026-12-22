/* b539 (Gita, 22 Dec 2026): "make sure everyone at every permission level has
   undo/redo buttons, and make sure those undo/redo buttons ONLY undo/redo what
   is related to what that individual user did (this includes app developer)."
   Real server code on Node's own SQLite. */
const path = require('path');
const ROOT = path.join(__dirname, '..');
require('child_process').execFileSync(process.execPath, [path.join(ROOT, 'server', 'build.cjs')], { stdio: 'ignore' });

(async () => {
  const quiet = console.log; console.log = () => {};
  const { DatabaseSync } = require('node:sqlite');
  let READ = 0, WROTE = 0;
  const mkExec = db => (sql, ...p) => { const st = db.prepare(sql); if (/^\s*select/i.test(sql)) { const r = st.all(...p); READ += r.length; return r; } const x = st.run(...p); WROTE += Number(x.changes) || 0; return []; };
  const { makeServer } = await import(path.join(ROOT, 'server', 'src', 'core.js'));
  const pair = await crypto.subtle.generateKey({ name: 'RSASSA-PKCS1-v1_5', modulusLength: 2048,
    publicExponent: new Uint8Array([1, 0, 1]), hash: 'SHA-256' }, true, ['sign', 'verify']);
  const pub = Object.assign(await crypto.subtle.exportKey('jwk', pair.publicKey), { kid: 'k1', alg: 'RS256', use: 'sig' });
  const b64 = x => Buffer.from(typeof x === 'string' ? x : JSON.stringify(x)).toString('base64url');
  async function token(email, name) {
    const head = b64({ alg: 'RS256', kid: 'k1', typ: 'JWT' });
    const body = b64({ iss: 'https://accounts.google.com', aud: 'client-123', email, name, email_verified: true,
      exp: Math.floor(Date.now() / 1000) + 3600 });
    const sig = await crypto.subtle.sign('RSASSA-PKCS1-v1_5', pair.privateKey, new TextEncoder().encode(head + '.' + body));
    return head + '.' + body + '.' + Buffer.from(sig).toString('base64url');
  }
  const fetchImpl = async url => {
    if (/oauth2\/v3\/certs/.test(url)) return { ok: true, status: 200, json: async () => ({ keys: [pub] }) };
    if (/open\.er-api/.test(url)) return { ok: true, status: 200, text: async () => JSON.stringify({ rates: { USD: 1, INR: 80 }, time_last_update_utc: 'today' }) };
    throw new Error('offline');
  };
  const srv = makeServer({ exec: mkExec(new DatabaseSync(':memory:')), timeZone: 'UTC', fetchImpl,
    googleClientId: 'client-123', adminEmails: 'owner@example.com', practice: true });
  await srv.warm();
  const ask = async p => JSON.parse(await srv.request({ postData: { contents: JSON.stringify(p) } }));
  const sessionOf = async (email, name) => (await ask({ action: 'signIn', idToken: await token(email, name) })).result.session;
  const owner = await sessionOf('owner@example.com', 'The Owner');
  const O = p => ask(Object.assign({ s: owner }, p));
  await O({ action: 'saveSeason', name: 'Book Tour' });
  const SA = (await O({ action: 'getState' })).state.activeSeason;
  await O({ action: 'createRegion', regionId: 'rg_d', whLoc: 'wh_d', name: 'Delhi', currencies: 'INR', season: SA });
  await O({ action: 'createEvent', eventId: 'ev_g', name: 'Gita Jayanti', regionId: 'rg_d', season: SA });
  // Two different sellers who happen to share a display name, and an App Developer.
  await O({ action: 'peopleAdd', email: 'sam@example.com', name: 'Sam', role: 'S', placeId: 'ev_g' });
  await O({ action: 'peopleAdd', email: 'sam2@example.com', name: 'Sam', role: 'S', placeId: 'ev_g' });
  await O({ action: 'peopleAdd', email: 'dev@example.com', name: 'Devi', role: 'AD', placeId: '' });
  // Everyone who just got the buttons: an Event Lead, a Regional Seller, a Regional Lead.
  await O({ action: 'peopleAdd', email: 'el@example.com', name: 'Ela', role: 'EL', placeId: 'ev_g' });
  await O({ action: 'peopleAdd', email: 'rs@example.com', name: 'Rasa', role: 'RS', placeId: 'rg_d' });
  await O({ action: 'peopleAdd', email: 'rl@example.com', name: 'Rocco', role: 'RL', placeId: 'rg_d' });
  const st = (await O({ action: 'getState', season: SA })).state;
  const book = st.books.find(b => !b.partnerId).id;
  await O({ action: 'adjustStockBulk', location: 'ev_g', items: [{ bookId: book, delta: 20 }], override: true, season: SA });
  const s1 = await sessionOf('sam@example.com', 'Sam'), s2 = await sessionOf('sam2@example.com', 'Sam'), dv = await sessionOf('dev@example.com', 'Devi');
  const S1 = p => ask(Object.assign({ s: s1, season: SA }, p)), S2 = p => ask(Object.assign({ s: s2, season: SA }, p));
  const DV = p => ask(Object.assign({ s: dv, season: SA }, p));
  const sales = async () => ((await O({ action: 'getState', season: SA })).state.sales || []).map(x => x.saleId).sort().join(',');
  const qty = async () => (((await O({ action: 'getState', season: SA })).state.inventory || []).find(i => i.location === 'ev_g' && i.bookId === book) || {}).qty;
  const sell = (f, id) => f({ action: 'sell', saleId: id, location: 'ev_g', bookId: book, legs: [{ type: 'Cash', cur: 'INR', amt: 100 }] });
  console.log = quiet;
  console.log = quiet;
  const t = [];
  // b547 (Gita, 22 Dec: "In training, they only undo/redo training things. In practice, practice things ... View as, view as things.")
  const OS = (id, extra) => O(Object.assign({ action: 'sell', saleId: id, location: 'ev_g', bookId: book, legs: [{ type: 'Cash', cur: 'INR', amt: 100 }], season: SA }, extra || {}));
  const VA = { role: 'RS', placeId: '' };
  let r = await OS('p1'); t.push(['practice sale (' + (r.error || 'ok') + ')', r.ok]);
  r = await OS('t1', { tr: 1 }); t.push(['training sale (' + (r.error || 'ok') + ')', r.ok]);
  r = await OS('v1', { va: { email: 'sam@example.com' } }); t.push(['View as sale (' + (r.error || 'ok') + ')', r.ok]);
  r = await O({ action: 'undoLast', season: SA, tr: 1 });
  t.push(['Training ↶ takes back only the training sale', r.ok && (await sales()) === 'p1,v1']);
  r = await O({ action: 'undoLast', season: SA, tr: 1 });
  t.push(['…and nothing more in Training', r.ok && !r.result.text && (await sales()) === 'p1,v1']);
  r = await O({ action: 'undoLast', season: SA });
  t.push(['Practice ↶ takes back only the practice sale', r.ok && (await sales()) === 'v1']);
  r = await O({ action: 'undoLast', season: SA, va: { email: 'rs@example.com' } });
  t.push(['viewing as someone else finds nothing of this View as', r.ok && !r.result.text && (await sales()) === 'v1']);
  r = await O({ action: 'undoLast', season: SA, vo: { email: 'sam@example.com' } });
  t.push(['Developer Override at that View as takes back the View as sale', r.ok && (await sales()) === '']);
  r = await O({ action: 'redoLast', season: SA, va: { email: 'sam@example.com' } });
  t.push(['↷ in that View as brings it back', r.ok && (await sales()) === 'v1']);
  r = await O({ action: 'redoLast', season: SA, tr: 1 });
  t.push(['↷ in Training brings back the training sale', r.ok && (await sales()) === 't1,v1']);
  let bad = 0;
  t.forEach(([w, p]) => { if (!p) bad++; console.log((p ? '  ✓ ' : '  ✗ ') + w); });
  console.log('undoctx547: ' + (bad ? bad + ' FAILED' : 'all ' + t.length + ' passed'));
  process.exit(bad ? 1 : 0);
})();
