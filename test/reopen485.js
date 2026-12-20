/* b485 (Gita, 19 Dec 2026, 6:43 PM IST): "People need to be able to re-open requests marked 'solved' if they
   don't think they're resolved." and "I'd like to be able to see the 'Practice Only access' in practice." */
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
  let r = await S({ action: 'supportRequest', id: 'hp1', cat: 'app', toPerson: 'owner@example.com', subject: 'Stuck on a sale', text: 'It will not save' });
  r = await O({ action: 'supportSet', id: 'hp1', status: 'solved' });
  t.push(['marked solved', r.ok]);
  const w0 = P.writes;
  r = await S({ action: 'supportSet', id: 'hp1', status: 'open', answer: 'Still will not save', mid: 'mre1' });
  const w = P.writes - w0;
  t.push(['the asker re-opens a solved request (' + (r.error || 'ok') + ')', r.ok]);
  const ws0 = P.writes; await O({ action: 'supportMsg', id: 'hp1', text: 'Looking', mid: 'mlk1' }); const wMsg = P.writes - ws0;
  await S({ action: 'supportRequest', id: 'hp9', cat: 'app', toPerson: 'owner@example.com', subject: 'Z', text: 'Z' });
  const wz = P.writes; await O({ action: 'supportSet', id: 'hp9', status: 'solved' }); const wSolve = P.writes - wz;
  t.push(['rows written: no more than Mark Solved plus one message (' + w + ' vs ' + wSolve + ' + ' + wMsg + ')', w <= wSolve + wMsg]);
  let list = ((await S({ action: 'supportList' })).result || {}).mine || [];
  let it = list.find(x => x.id === 'sup:hp1') || {};
  t.push(['it is open again (' + it.status + ')', it.status === 'open']);
  const items = ((await O({ action: 'notices' })).result || {}).items || [];
  const n = items.find(x => x.id === 'hp1');
  t.push(['the helper is told again, with the reason', !!n && n.group === 'req' && /Re-opened: Still will not save/.test(JSON.stringify(n.chat))]);
  r = await S({ action: 'supportSet', id: 'hp1', status: 'open', mid: 'mre1' });
  t.push(['a resend changes nothing', r.ok]);
  await O({ action: 'supportSet', id: 'hp1', status: 'solved' });
  const sn = (((await S({ action: 'notices' })).result || {}).items || []).filter(x => x.id === 'hp1' && /marked solved/.test(x.text));
  t.push(['solved again: the asker is told again (' + sn.map(x => x.key) + ')', sn.some(x => /:solved:r1$/.test(x.key))]);
  r = await O({ action: 'supportSet', id: 'hp1', status: 'open' });
  t.push(['the helper can re-open it too', r.ok]);
  await S({ action: 'supportRequest', id: 'hp2', cat: 'app', toPerson: 'owner@example.com', subject: 'Q', text: 'Q' });
  await S({ action: 'supportSet', id: 'hp2', status: 'withdrawn' });
  r = await S({ action: 'supportSet', id: 'hp2', status: 'open' });
  t.push(['a withdrawn one is not re-opened', !r.ok]);
  await O({ action: 'peopleAdd', email: 'rl@example.com', name: 'Rocco', role: 'RL', placeId: 'rg_it' });
  await S({ action: 'supportRequest', id: 'hp3', cat: 'app', toPerson: 'owner@example.com', subject: 'Q', text: 'Q' });
  await O({ action: 'supportSet', id: 'hp3', status: 'solved' });
  const rocco = await P.session('rl@example.com', 'Rocco');
  r = await P.ask({ s: rocco, action: 'supportSet', id: 'hp3', status: 'open' });
  t.push(['someone else cannot re-open it', !r.ok]);
  // Practice Only Access, given in practice
  r = await O({ action: 'peopleAdd', email: 'tr@example.com', name: 'Tara', role: 'S', placeId: 'ev_rome', practiceOnly: true });
  t.push(['Practice only can be given in practice (' + (r.error || 'ok') + ')', r.ok]);
  const pl = JSON.stringify(r.result || r);
  t.push(['…and shows as Practice only', /"practiceOnly":true/.test(pl)]);
  const tara = await P.session('tr@example.com', 'Tara');
  const me = await P.ask({ s: tara, action: 'me' });
  t.push(['…and they are a trainee in practice (' + JSON.stringify(me).slice(0, 80) + ')', /"trainee":true/.test(JSON.stringify(me))]);
  // live: re-open is live since b497 (Gita, 20 Dec), so live no longer says "practice" (x is simply not listed)
  const L = await server(false);
  const lo = await L.session('owner@example.com', 'Gita Govinda');
  r = await L.ask({ s: lo, action: 'supportSet', id: 'x', status: 'open' });
  t.push(['live no longer refuses re-open as practice only (' + r.error + ')', !r.ok && !/practice/.test(r.error || '')]);
  console.log = quiet;
  let fails = 0;
  t.forEach(([name, ok]) => { if (!ok) fails++; console.log((ok ? '  ✓ ' : '  ✗ ') + name); });
  console.log(fails ? fails + ' FAILED' : 'reopen485: all ' + t.length + ' passed');
  process.exit(fails ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
