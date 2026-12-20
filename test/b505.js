/* b505 (Gita, 20 Dec 2:02 PM IST): the "You sent stock to …" item can be delegated to someone else to watch, and
   the one who delegates chooses whether it stays in their own Active too. Practice only; one row written. */
const path = require('path');
const ROOT = path.join(__dirname, '..');
require('child_process').execFileSync(process.execPath, [path.join(ROOT, 'server', 'build.cjs')], { stdio: 'ignore' });

(async () => {
  const quiet = console.log; console.log = () => {};
  const { DatabaseSync } = require('node:sqlite');
  const db = new DatabaseSync(':memory:');
  let writes = 0;
  const exec = (sql, ...p) => { const st = db.prepare(sql); if (/^\s*select/i.test(sql)) return st.all(...p); const r = st.run(...p); writes += Number(r.changes) || 0; return []; };
  const { makeServer } = await import(path.join(ROOT, 'server', 'src', 'core.js'));
  const pair = await crypto.subtle.generateKey({ name: 'RSASSA-PKCS1-v1_5', modulusLength: 2048,
    publicExponent: new Uint8Array([1, 0, 1]), hash: 'SHA-256' }, true, ['sign', 'verify']);
  const pub = Object.assign(await crypto.subtle.exportKey('jwk', pair.publicKey), { kid: 'k1', alg: 'RS256', use: 'sig' });
  const b64 = x => Buffer.from(typeof x === 'string' ? x : JSON.stringify(x)).toString('base64url');
  async function token(email, name) {
    const head = b64({ alg: 'RS256', kid: 'k1', typ: 'JWT' });
    const body = b64({ iss: 'https://accounts.google.com', aud: 'client-123', email, name, email_verified: true, exp: Math.floor(Date.now() / 1000) + 3600 });
    const sig = await crypto.subtle.sign('RSASSA-PKCS1-v1_5', pair.privateKey, new TextEncoder().encode(head + '.' + body));
    return head + '.' + body + '.' + Buffer.from(sig).toString('base64url');
  }
  const liveMail = [];
  const fetchImpl = async function (url) {
    if (/oauth2\/v3\/certs/.test(url)) return { ok: true, status: 200, json: async () => ({ keys: [pub] }) };
    if (/open\.er-api/.test(url)) return { ok: true, status: 200, text: async () => JSON.stringify({ rates: { USD: 1, INR: 80, PLN: 4 }, time_last_update_utc: 'today' }) };
    if (/live\.test/.test(url)) { const b = JSON.parse(arguments[1].body); if (b.action === 'practiceMail') liveMail.push(...b.mails); if (b.action === 'practiceAccess') return { ok: true, status: 200, text: async () => JSON.stringify({ ok: true, result: { owners: ['gita@example.com', 'rl@example.com', 'mk@example.com'], grants: [], table: {}, people: {} } }) }; return { ok: true, status: 200, text: async () => '{"ok":true}', json: async () => ({ ok: true }) }; }
    throw new Error('offline');
  };
  const mkSrv = practice => makeServer({ exec, timeZone: 'UTC', fetchImpl, googleClientId: 'client-123', adminEmails: 'gita@example.com', reportSecret: 'sh', practice, liveUrl: 'https://live.test/', liveSecret: 'ls' });
  const srv = mkSrv(true); await srv.warm();
  console.log = quiet;
  const ask = async p => JSON.parse(await srv.request({ postData: { contents: JSON.stringify(p) } }));
  const sessionOf = async (email, name) => { const x = await ask({ action: 'signIn', idToken: await token(email, name) }); if (!x.result) { console.log = quiet; console.log('SIGNIN', email, JSON.stringify(x)); } return x.result.session; };
  const owner = await sessionOf('gita@example.com', 'Gita Govinda');
  const O = p => ask(Object.assign({ s: owner }, p));
  console.log = () => {};
  await O({ action: 'saveSeason', name: 'Book Tour' });
  const SA = (await O({ action: 'getState' })).state.activeSeason;
  await O({ action: 'createRegion', regionId: 'rg_d', whLoc: 'wh_d', name: 'Delhi', currencies: 'INR', season: SA });
  await O({ action: 'createEvent', eventId: 'ev_g', name: 'Gita Jayanti', regionId: 'rg_d', season: SA });
  await O({ action: 'peopleAdd', email: 'rl@example.com', name: 'Rocco', role: 'RL', placeId: 'rg_d' });
  await O({ action: 'peopleAdd', email: 'mk@example.com', name: 'Madhu Krishna', role: 'RL', placeId: 'rg_d' });
  await O({ action: 'peopleAdd', email: 'rl@example.com', name: 'Rocco', role: 'AD', placeId: '' });   // App Developers see practice features
  await O({ action: 'peopleAdd', email: 'mk@example.com', name: 'Madhu Krishna', role: 'AD', placeId: '' });
  await O({ action: 'peopleAdd', email: 'sam@example.com', name: 'Sam', role: 'S', placeId: 'ev_g' });
  const rl = await sessionOf('rl@example.com', 'Rocco'), mk = await sessionOf('mk@example.com', 'Madhu Krishna');
  const RL = p => ask(Object.assign({ s: rl, season: SA }, p)), MK = p => ask(Object.assign({ s: mk, season: SA }, p));
  const st = (await O({ action: 'getState', season: SA })).state;
  const book = st.books.find(b => !b.partnerId).id;
  await O({ action: 'createRegion', regionId: 'rg_m', whLoc: 'wh_m', name: 'Mumbai', currencies: 'INR', season: SA });
  await O({ action: 'adjustStockBulk', location: 'wh_d', items: [{ bookId: book, delta: 9 }], override: true, season: SA });
  const t = [];
  let r = await O({ season: SA, action: 'sendShipment', fromRegion: 'rg_d', toRegion: 'rg_m', fromLoc: 'wh_d', toLoc: 'wh_m', shipId: 'sh1', mode: 'devotee', receiver: 'Vishal', items: [{ bookId: book, qty: 5, fromLoc: 'wh_d' }], carrier: 'Gopal' });
  const SH = r.result; t.push(['Gita sends 5 books to Vishal (' + (r.error || 'ok') + ')', r.ok]);
  const ship = async who => ((await who({ action: 'getState', season: SA })).state.shipments || []).find(x => x.shipId === SH) || {};
  t.push(['no one has delegated it yet', (await ship(O)).monitor === null]);
  r = await O({ season: SA, action: 'shipDelegate', shipId: SH, toPerson: 'nobody@example.com' });
  t.push(['only to someone who uses the app (' + r.error + ')', !r.ok]);
  let w0 = writes;
  r = await O({ season: SA, action: 'shipDelegate', shipId: SH, toPerson: 'rl@example.com', note: 'please follow up', keep: false });
  t.push(['Gita delegates it to Rocco, not keeping it (' + (r.error || 'ok') + ')', r.ok]);
  t.push(['…a handful of rows written (' + (writes - w0) + ')', writes - w0 <= 6]);
let m = (await ship(RL)).monitor || {};
  t.push(['…Rocco watches it now, Gita is under Delegated (' + JSON.stringify(m.ids) + ' / ' + JSON.stringify(m.passed) + ')', JSON.stringify(m.ids) === '["rl@example.com"]' && JSON.stringify(m.passed) === '["gita@example.com"]']);
  t.push(['…with Gita\'s note and his name', m.notes.slice(-1)[0].note === 'please follow up' && m.names['rl@example.com'] === 'Rocco']);
  const log = ((await O({ action: 'activity', season: SA })).result || []).find(a => a.action === 'shipDelegate');
  t.push(['…in the Activity Log (' + (log ? log.text : 'missing') + ')', !!log && /Delegated watching the books sent to Vishal to Rocco/.test(log.text)]);
  r = await RL({ action: 'shipDelegate', shipId: SH, toPerson: 'mk@example.com', keep: true });
  t.push(['Rocco delegates it to Madhu and keeps it too (' + (r.error || 'ok') + ')', r.ok]);
  m = (await ship(MK)).monitor || {};
  t.push(['…both watch it (' + JSON.stringify(m.ids) + ')', JSON.stringify(m.ids) === '["rl@example.com","mk@example.com"]']);
  r = await RL({ action: 'shipDelegate', shipId: SH, toPerson: 'mk@example.com' });
  r = await O({ season: SA, action: 'shipDelegate', shipId: SH, toPerson: 'sam@example.com' });
  t.push(['Universal may delegate any batch (' + (r.error || 'ok') + ')', r.ok]);
  r = await O({ action: 'undoLast', season: SA });
  t.push(['…and ↶ takes it back (' + (r.error || 'ok') + ')', r.ok && !((await ship(O)).monitor.ids.includes('sam@example.com'))]);
  r = await RL({ action: 'shipDelegate', shipId: SH, toPerson: 'mk@example.com' });
  t.push(['…not twice to the same person (' + r.error + ')', !r.ok]);
  r = await RL({ action: 'undoLast', season: SA });
  m = (await ship(O)).monitor || {};
  t.push(['↶ takes Rocco\'s delegation back (' + (r.error || 'ok') + ', ' + JSON.stringify(m.ids) + ')', r.ok && JSON.stringify(m.ids) === '["rl@example.com"]']);
  // b515 (Gita, 20 Dec): live too, so the live app no longer calls it practice only.
  const live = mkSrv(false); await live.warm();
  const lask = async p => JSON.parse(await live.request({ postData: { contents: JSON.stringify(p) } }));
  const ls = (await lask({ action: 'signIn', idToken: await token('gita@example.com', 'Gita Govinda') })).result.session;
  r = await lask({ s: ls, action: 'shipDelegate', shipId: SH, toPerson: 'rl@example.com' });
  t.push(['b515: the live app no longer says practice only (' + (r.error || 'ok') + ')', !/practice/.test(r.error || '')]);
  console.log = quiet;
  let bad = 0;
  t.forEach(([n, ok]) => { if (!ok) bad++; console.log((ok ? '  ✓ ' : '  ✗ ') + n); });
  console.log(bad ? bad + ' FAILED' : 'all ' + t.length + ' passed');
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
