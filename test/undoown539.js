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
  const mkExec = db => (sql, ...p) => { const st = db.prepare(sql); return /^\s*select/i.test(sql) ? st.all(...p) : (st.run(...p), []); };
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
  const t = [];
  let r = await sell(S1, 'a1'); t.push(['Sam sells (' + (r.error || 'ok') + ')', r.ok]);
  r = await sell(S2, 'b1'); t.push(['the other Sam sells (' + (r.error || 'ok') + ')', r.ok]);
  r = await O({ action: 'adjustStockBulk', location: 'ev_g', items: [{ bookId: book, delta: 5 }], override: true, season: SA });
  t.push(['the owner adds 5 books', r.ok && (await qty()) === 23]);
  r = await S1({ action: 'undoLast' });
  t.push(['a seller may press ↶ (' + (r.error || 'ok') + ')', r.ok]);
  t.push(['…it takes back only Sam\'s own sale (' + (await sales()) + ')', (await sales()) === 'b1' && (await qty()) === 24]);
  r = await S1({ action: 'undoLast' });
  t.push(['…and again finds nothing more of his (not the other Sam\'s, not the owner\'s)', r.ok && !r.result.text && (await sales()) === 'b1']);
  r = await S1({ action: 'redoLast' });
  t.push(['Sam\'s ↷ brings his sale back', r.ok && (await sales()) === 'a1,b1']);
  r = await S2({ action: 'redoLast' });
  t.push(['the other Sam has nothing to ↷', r.ok && !r.result.text]);
  r = await S2({ action: 'undoLast' });
  t.push(['the other Sam\'s ↶ takes back only her sale', r.ok && (await sales()) === 'a1']);
  r = await O({ action: 'undoLast', season: SA });
  t.push(['the owner\'s ↶ takes back only the owner\'s 5 books', r.ok && (await qty()) === 19 && (await sales()) === 'a1']);
  // An App Developer viewing the app as Sam: the change is theirs to undo, not Sam's.
  r = await DV({ action: 'sell', saleId: 'd1', location: 'ev_g', bookId: book, legs: [{ type: 'Cash', cur: 'INR', amt: 100 }], va: { email: 'sam@example.com' } });
  t.push(['the App Developer sells while viewing as Sam (' + (r.error || 'ok') + ')', r.ok]);
  r = await S1({ action: 'undoLast' });
  t.push(['Sam\'s ↶ skips it and takes back his own sale', r.ok && (await sales()) === 'd1']);
  r = await DV({ action: 'undoLast', va: { email: 'sam@example.com' } });
  t.push(['the App Developer\'s ↶ takes back what they did', r.ok && (await sales()) === '']);
  r = await DV({ action: 'undoLast' });
  t.push(['…and nothing else (not the owner\'s stock)', r.ok && !r.result.text && (await qty()) === 20]);
  let bad = 0;
  t.forEach(([w, p]) => { if (!p) bad++; console.log((p ? '  ✓ ' : '  ✗ ') + w); });
  console.log('undoown539: ' + (bad ? bad + ' FAILED' : 'all ' + t.length + ' passed'));
  process.exit(bad ? 1 : 0);
})();
