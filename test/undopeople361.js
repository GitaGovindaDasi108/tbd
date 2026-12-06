/* b361 (Gita, 2026-12-06): "ABSOLUTELY EVERY ACTION SHOULD BE ABLE TO BE
   UNDONE OR REDONE." Who has access (People, Permissions) and each person's own
   settings (book order, Pending Expenses…) live on the Cloudflare server
   itself; ↶ ↷ take those back too. Real server code on Node's own SQLite. */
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
    if (/open\.er-api/.test(url)) return { ok: true, status: 200, text: async () => JSON.stringify({ rates: { USD: 1, INR: 80, PLN: 4, EUR: 0.9 }, time_last_update_utc: 'today' }) };
    throw new Error('offline');
  };
  const srv = makeServer({ exec: mkExec(new DatabaseSync(':memory:')), timeZone: 'UTC', fetchImpl,
    googleClientId: 'client-123', adminEmails: 'owner@example.com', practice: true });
  await srv.warm();
  console.log = quiet;
  const ask = async p => JSON.parse(await srv.request({ postData: { contents: JSON.stringify(p) } }));
  const owner = (await ask({ action: 'signIn', idToken: await token('owner@example.com', 'The Owner') })).result.session;
  const O = p => ask(Object.assign({ s: owner }, p));
  await O({ action: 'saveSeason', name: 'Europe Tour' });
  const SA = (await O({ action: 'getState' })).state.activeSeason;
  await O({ action: 'createRegion', regionId: 'rg_pl', whLoc: 'wh_pl', name: 'Poland', currencies: 'PLN,EUR,USD', season: SA });
  const t = [];
  const cats = async () => ((await O({ action: 'expRulesGet', season: SA })).result || {}).cats || [];
  const exps = async () => (await O({ action: 'expList', scope: 'all', season: SA })).result || [];
  const undo = () => O({ action: 'undoLast', season: SA });
  const redo = () => O({ action: 'redoLast', season: SA });


  const people = async () => ((await O({ action: 'peopleList' })).result || {}).people || [];
  const hasRole = async (email, role) => (await people()).some(x => x.email === email && x.grants.some(g => g.role === role));
  const prefs = async () => ((await O({ action: 'me' })).result || {}).prefs || {};

  // Giving someone a role.
  r = await O({ action: 'peopleAdd', email: 'ana@example.com', name: 'Ana', role: 'RL', placeId: 'rg_pl', season: SA });
  t.push(['a role is given', r.ok && await hasRole('ana@example.com', 'RL')]);
  r = await undo();
  t.push(['↶ takes the role back (' + JSON.stringify(r.result || r.error) + ')', r.ok && !(await hasRole('ana@example.com', 'RL')) && /Ana/.test((r.result || {}).text || '')]);
  r = await redo();
  t.push(['↷ gives it again', r.ok && await hasRole('ana@example.com', 'RL')]);

  // Removing a role.
  const gid = (await people()).find(x => x.email === 'ana@example.com').grants[0].id;
  r = await O({ action: 'peopleRemove', id: gid, season: SA });
  t.push(['the role is removed', r.ok && !(await hasRole('ana@example.com', 'RL'))]);
  r = await undo();
  t.push(['↶ brings the removed role back', r.ok && await hasRole('ana@example.com', 'RL')]);

  // Permissions table.
  const perm = async () => JSON.stringify(((await O({ action: 'permGet' })).result || {}).table || {});
  const p0 = await perm();
  r = await O({ action: 'permSet', table: { see_money_totals: { RL: 'n' } }, people: {} });
  const p1 = await perm();
  r = await undo();
  t.push(['↶ undoes a Permissions change', r.ok && p1 !== p0 && (await perm()) === p0]);

  // Your own settings.
  r = await O({ action: 'setMyPref', key: 'stockOrder', value: ['b1', 'b2'] });
  r = await O({ action: 'setMyPref', key: 'stockOrder', value: ['b2', 'b1'] });
  r = await undo();
  t.push(['↶ undoes a change to your own order', r.ok && JSON.stringify((await prefs()).stockOrder) === '["b1","b2"]' && /stock title order/.test((r.result || {}).text || '')]);
  r = await undo();
  t.push(['↶ again: the setting is gone', r.ok && !(await prefs()).stockOrder]);
  r = await redo();
  t.push(['↷ brings it back', r.ok && JSON.stringify((await prefs()).stockOrder) === '["b1","b2"]']);

  // Saving the same thing again is not a change.
  const before = (await O({ action: 'activity', season: SA })).result;
  await O({ action: 'setMyPref', key: 'stockOrder', value: ['b1', 'b2'] });
  r = await undo();
  t.push(['saving the same order again is not a new step', r.ok && !(await prefs()).stockOrder]);

  // Mixed with sales changes: one history.
  const B = (await O({ action: 'getState', season: SA })).state.books[0].id;
  await O({ action: 'adjustStockBulk', location: 'wh_pl', items: [{ bookId: B, delta: 5 }], override: true, season: SA });
  await O({ action: 'setMyPref', key: 'pendExp', value: [{ id: 'pe1', desc: 'Box' }] });
  r = await undo();
  t.push(['↶ takes back the latest first (Pending Expenses), then the stock', r.ok && !(await prefs()).pendExp && /Pending Expenses/.test(r.result.text)]);
  r = await undo();
  t.push(['…then the stock', r.ok && /Books Added|Added/.test(r.result.text)]);

  let bad = 0;
  t.forEach(([n, ok]) => { console.log((ok ? 'PASS ' : 'FAIL ') + n); if (!ok) bad++; });
  console.log(bad ? bad + ' failed' : 'all ' + t.length + ' passed');
  process.exitCode = bad ? 1 : 0;
})().catch(e => { console.log('STOPPED', e && e.stack || e); process.exitCode = 1; });
