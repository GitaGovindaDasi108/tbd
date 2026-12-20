/* b508 (Gita, 20 Dec 2:21 PM IST): choose the right contact pairing. One _meta row per choice, in getState for
   everyone, undoable, logged; the same choice again writes nothing; any signed-in role; practice only for now. */
const path = require('path');
const ROOT = path.join(__dirname, '..');
require('child_process').execFileSync(process.execPath, [path.join(ROOT, 'server', 'build.cjs')], { stdio: 'ignore' });

(async () => {
  const quiet = console.log; console.log = () => {};
  const { DatabaseSync } = require('node:sqlite');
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
  const fetchImpl = async url => {
    if (/oauth2\/v3\/certs/.test(url)) return { ok: true, status: 200, json: async () => ({ keys: [pub] }) };
    if (/open\.er-api/.test(url)) return { ok: true, status: 200, text: async () => JSON.stringify({ rates: { USD: 1, INR: 80, PLN: 4 }, time_last_update_utc: 'today' }) };
    throw new Error('offline');
  };
  async function server(practice) {
    const db = new DatabaseSync(':memory:'); const box = { writes: 0 };
    const exec = (sql, ...p) => { const st = db.prepare(sql); if (/^\s*select/i.test(sql)) return st.all(...p); const r = st.run(...p); box.writes += Number(r.changes) || 0; return []; };
    const srv = makeServer({ exec, timeZone: 'UTC', fetchImpl, googleClientId: 'client-123', adminEmails: 'owner@example.com', reportSecret: 'sh', practice, readKey: 'r'.repeat(30) });
    await srv.warm();
    box.ask = async p => JSON.parse(await srv.request({ postData: { contents: JSON.stringify(p) } }));
    box.session = async (email, name) => (await box.ask({ action: 'signIn', idToken: await token(email, name) })).result.session;
    return box;
  }
  const t = [];
  const P = await server(true);
  const owner = await P.session('owner@example.com', 'Gita Govinda');
  const O = p => P.ask(Object.assign({ s: owner }, p));
  await O({ action: 'saveSeason', name: 'Europe Tour' });
  const SA = (await O({ action: 'getState' })).state.activeSeason;
  await O({ action: 'createRegion', regionId: 'rg_it', whLoc: 'wh_it', name: 'Italy', currencies: 'EUR,USD', season: SA });
  await O({ action: 'createEvent', eventId: 'ev_rome', name: 'Rome Festival', regionId: 'rg_it', season: SA });
  await O({ action: 'peopleAdd', email: 'dev@example.com', name: 'Dev', role: 'AD', placeId: '' });
  await O({ action: 'peopleAdd', email: 'uni@example.com', name: 'Uma', role: 'U', placeId: '' });
  await O({ action: 'peopleAdd', email: 'sam@example.com', name: 'Sam', role: 'S', placeId: 'ev_rome' });
  const dev = await P.session('dev@example.com', 'Dev'), uni = await P.session('uni@example.com', 'Uma'), sam = await P.session('sam@example.com', 'Sam');
  const D = p => P.ask(Object.assign({ s: dev, season: SA }, p));
  const U = p => P.ask(Object.assign({ s: uni, season: SA }, p));
  const S = p => P.ask(Object.assign({ s: sam, season: SA }, p));
  const st = async f => (await f({ action: 'getState' })).state.ctPairs || [];
  let w = P.writes; let r = await S({ action: 'ctPair', name: 'Danvir Nitai Prabhu', phone: '+91 92000 22233' });
  const w1 = P.writes - w;
  let cp = await st(U);
  t.push(['a seller can choose; everyone sees it (' + JSON.stringify(cp) + ')', r.ok && cp.length === 1 && cp[0].n === 'Danvir Nitai Prabhu' && cp[0].p === '+91 92000 22233']);
  t.push(['one row and the log line (' + w1 + ' rows)', w1 > 0 && w1 <= 4]);
  w = P.writes; r = await S({ action: 'ctPair', name: 'Danvir Nitai Prabhu', phone: '+91 92000 22233' });
  t.push(['the same choice again writes no contact row and no log line (' + (P.writes - w) + ', as any no-change request)', r.ok && P.writes - w <= 2]);
  r = await U({ action: 'ctPair', name: 'Anmol Store', phone: '+919200022233' });
  cp = await st(U);
  t.push(['choosing again for that number replaces it (' + JSON.stringify(cp.map(c=>c.n)) + ')', r.ok && cp.length === 1 && cp[0].n === 'Anmol Store']);
  r = await U({ action: 'undoLast' });
  cp = await st(U);
  t.push(['↶ puts the earlier choice back (' + ((r.result || {}).text || r.error) + ')', r.ok && cp.length === 1 && cp[0].n === 'Danvir Nitai Prabhu']);
  const act = ((await O({ action: 'activity' })).result || []);
  const acts = (Array.isArray(act) ? act : (act.list || act.items || [])).map(a => a.text || '').join('\n');
  t.push(['in the Activity Log', /Chose the right contact: Danvir Nitai Prabhu with \+91 92000 22233/.test(acts)]);
  r = await U({ action: 'ctPair', name: 'X', phone: '12' });
  t.push(['a number too short is refused', !r.ok]);
  const L = await server(false);
  const lo = await L.session('owner@example.com', 'Gita Govinda');
  { const lr = await L.ask({ s: lo, action: 'ctPair', name: 'A B', phone: '+91 92000 22233' });
    t.push(['b515: live takes it too (' + (lr.error || 'ok') + ')', lr.ok]); }
  console.log = quiet;
  let fails = 0;
  t.forEach(([name, ok]) => { if (!ok) fails++; console.log((ok ? '  ✓ ' : '  ✗ ') + name); });
  console.log(fails ? fails + ' FAILED' : 'ctpair508: all ' + t.length + ' passed');
  process.exit(fails ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
