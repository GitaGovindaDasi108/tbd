/* b483 (Gita, 19 Dec 17:54 IST): App Improvement. Three answers, all needed; it always goes to the
   app's owner, under App Upgrades; practice only for now; one row written. */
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
    const srv = makeServer({ exec, timeZone: 'UTC', fetchImpl, googleClientId: 'client-123', adminEmails: 'owner@example.com', reportSecret: 'sh', practice });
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
  await O({ action: 'peopleAdd', email: 'sam@example.com', name: 'Sam', role: 'S', placeId: 'ev_rome' });
  await O({ action: 'peopleAdd', email: 'rl@example.com', name: 'Rocco', role: 'RL', placeId: 'rg_it' });
  const sam = await P.session('sam@example.com', 'Sam');
  const S = p => P.ask(Object.assign({ s: sam, season: SA }, p));
  const base = { action: 'supportRequest', cat: 'upg', subject: 'The sale button is hard to find', text: 'On my phone it is under the fold. [📎n_abc12345]', solution: 'Put it at the top.' };
  // all three are needed
  let r = await S(Object.assign({}, base, { id: 'au1', subject: '  ' }));
  t.push(['no "What isn’t working" → refused', !r.ok && /improved/.test(r.error)]);
  r = await S(Object.assign({}, base, { id: 'au2', text: '' }));
  t.push(['no details → refused', !r.ok && /describe/.test(r.error)]);
  r = await S(Object.assign({}, base, { id: 'au3', solution: ' ' }));
  t.push(['no solution → refused', !r.ok && /solution/.test(r.error)]);
  // sent to someone else by hand: still goes to the owner
  r = await S(Object.assign({}, base, { id: 'au4', toPerson: 'rl@example.com', byEmail: 'sam@example.com' }));
  t.push(['all three filled → sent', r.ok]);
  const items = ((await O({ action: 'notices' })).result || {}).items || [];
  const n = items.find(x => x.id === 'au4');
  t.push(['the owner is notified', !!n && n.group === 'req' && n.upg === true]);
  t.push(['…as an App Improvement, with its question', !!n && /sent an App Improvement: “The sale button is hard to find”/.test(n.text)]);
  t.push(['…all three answers, each under its question', !!n && /What isn’t working or could be improved\?\nThe sale button[\s\S]*The issue in detail:\nOn my phone[\s\S]*Proposed solution:\nPut it at the top\./.test(n.chat[0].text)]);
  t.push(['…screenshot kept with the details', !!n && /\[📎n_abc12345\]/.test(n.chat[0].text)]);
  const rocco = await P.session('rl@example.com', 'Rocco');
  const ri = ((await P.ask({ s: rocco, action: 'notices' })).result || {}).items || [];
  t.push(['not sent to the person the page named', !ri.some(x => x.id === 'au4')]);
  const mine = ((await S({ action: 'supportList' })).result || {}).mine || [];
  t.push(['the sender sees it in their own Help Requests', mine.some(x => x.id === 'sup:au4' && x.upg && /You sent an App Improvement/.test(x.text))]);
  // a plain call for help is unchanged
  r = await S({ action: 'supportRequest', id: 'hp1', cat: 'app', toPerson: 'owner@example.com', subject: 'Help', text: 'Stuck' });
  const hp = (((await O({ action: 'notices' })).result || {}).items || []).find(x => x.id === 'hp1');
  t.push(['a call for help is still a call for help', r.ok && hp && !hp.upg && /asked you for help/.test(hp.text) && hp.chat[0].text === 'Stuck']);
  // writes, once the table exists: the request is one row, plus the Activity Log's line
  const w1 = P.writes;
  r = await S(Object.assign({}, base, { id: 'au5' }));
  const wUp = P.writes - w1, w2 = P.writes;
  await S({ action: 'supportRequest', id: 'hp2', cat: 'app', toPerson: 'owner@example.com', subject: 'Help', text: 'Stuck' });
  const wHelp = P.writes - w2;
  t.push(['no more rows written than a call for help (' + wUp + ' vs ' + wHelp + ')', r.ok && wUp <= wHelp && wUp <= 4]);
  // live: not yet
  const L = await server(false);
  const lo = await L.session('owner@example.com', 'Gita Govinda');
  r = await L.ask(Object.assign({ s: lo }, base, { id: 'au9' }));
  t.push(['live refuses it for now', !r.ok && /practice/.test(r.error)]);
  console.log = quiet;
  let fails = 0;
  t.forEach(([name, ok]) => { if (!ok) fails++; console.log((ok ? '  ✓ ' : '  ✗ ') + name); });
  console.log(fails ? fails + ' FAILED' : 'appup483: all ' + t.length + ' passed');
  process.exit(fails ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
