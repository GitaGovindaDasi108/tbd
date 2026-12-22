/* b549 (Gita, 22 Dec 2026, 4:17 PM IST): deleting a sale that has a donation said
   "Not saved (deleteBundle) — That action is not available on this link."
   Anyone who may delete a single sale may delete a sale of several lines; a seller
   only their own. Real server code on Node's own SQLite. */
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
  let fails = 0; const ok = (c, m) => { console.log((c ? 'ok   ' : 'FAIL ') + m); if (!c) fails++; };
  const bsell = (f, id) => f({ action: 'sellBundle', keepBundleId: id, location: 'ev_g', items: [{ bookId: book, pre: false }], legs: [{ type: 'Cash', cur: 'INR', amt: 150 }], extraDon: 50, pending: false, override: true });
  const bund = async id => ((await O({ action: 'getState', season: SA })).state.sales || []).filter(x => x.bundle === id).length;
  let r = await bsell(S1, 'bd1'); ok(r.ok, 'a seller sells a book with a donation ' + (r.error || ''));
  ok(await bund('bd1') >= 2, 'the sale has its lines (book + donation)');
  const q0 = await qty();
  r = await S2({ action: 'deleteBundle', bundle: 'bd1' }); ok(!r.ok && /only the sales you made/i.test(r.error || ''), 'another seller may not delete it: ' + r.error);
  r = await S1({ action: 'deleteBundle', bundle: 'bd1' }); ok(r.ok, 'the seller who made it deletes it ' + (r.error || ''));
  ok(await bund('bd1') === 0, 'every line of it is gone');
  ok(await qty() === q0 + 1, 'the book is back on the shelf');
  r = await S1({ action: 'undoLast' }); ok(r.ok, 'and ↶ brings it back ' + (r.error || ''));
  ok(await bund('bd1') >= 2, 'with its lines');
  r = await bsell(DV, 'bd2'); r = await DV({ action: 'deleteBundle', bundle: 'bd2' }); ok(r.ok, 'an App Developer deletes one too ' + (r.error || ''));
  console.log(fails ? fails + ' FAILED' : 'all passed'); process.exit(fails ? 1 : 0);
})();
