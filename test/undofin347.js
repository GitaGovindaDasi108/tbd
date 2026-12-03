/* b347 (Gita, 2026-12-03): ↶ ↷ for "All changes across the entire app" —
   Finance too (expenses, kinds of expense, settings), on the real Cloudflare
   server code (server/src/core.js) on Node's own SQLite. */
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

  // A kind of expense (a Finance setting).
  let r = await O({ action: 'expCatAdd', name: 'Tolls', season: SA });
  t.push(['Finance: a kind of expense is added', r.ok && (await cats()).includes('Tolls')]);
  r = await undo();
  t.push(['↶ takes it back (' + JSON.stringify(r.result || r.error) + ')', r.ok && !(await cats()).includes('Tolls') && /Tolls/.test((r.result || {}).text || '')]);
  r = await redo();
  t.push(['↷ puts it back', r.ok && (await cats()).includes('Tolls')]);

  // An expense.
  r = await O({ action: 'expSave', id: 'Xu1aaaaa', kind: 'record', location: 'rg_pl', desc: 'Packing tape', cur: 'PLN', amt: 40, season: SA });
  t.push(['an expense is recorded', r.ok && (await exps()).some(x => x.id === 'Xu1aaaaa')]);
  r = await O({ action: 'expSave', id: 'Xu1aaaaa', kind: 'record', location: 'rg_pl', desc: 'Packing tape (big)', cur: 'PLN', amt: 55, season: SA });
  const ex = async () => (await exps()).find(x => x.id === 'Xu1aaaaa');
  t.push(['…and changed', r.ok && Number((await ex()).amt) === 55]);
  r = await undo();
  t.push(['↶ undoes the change to the expense', r.ok && Number((await ex()).amt) === 40 && (await ex()).desc === 'Packing tape']);
  r = await undo();
  t.push(['↶ again takes the expense away', r.ok && !(await ex())]);
  r = await redo();
  t.push(['↷ brings the expense back', r.ok && !!(await ex()) && Number((await ex()).amt) === 40]);

  // Finance and sales changes are one history.
  await O({ action: 'adjustStockBulk', location: 'wh_pl', items: [{ bookId: (await O({ action: 'getState', season: SA })).state.books[0].id, delta: 5 }], override: true, season: SA });
  await O({ action: 'expCatAdd', name: 'Parking', season: SA });
  r = await undo();
  t.push(['↶ takes back the latest first: the Finance change', r.ok && /Parking/.test(r.result.text) && !(await cats()).includes('Parking')]);
  r = await undo();
  t.push(['…then the stock added before it', r.ok && /Books Added/.test(r.result.text)]);

  // Dollars received (kept as a Finance setting, not a table).
  const convs = async () => JSON.stringify((await O({ action: 'finData', season: SA })).result || {});
  r = await O({ action: 'finConvSet', place: 'rg_pl', parts: [{ cur: 'PLN', amt: 400 }], usd: 99, date: '2026-12-01', season: SA });
  t.push(['dollars received are written down', r.ok && /"usd":99/.test(await convs())]);
  r = await undo();
  t.push(['↶ takes the dollars received back (' + ((r.result || {}).text || r.error) + ')', r.ok && !/"usd":99/.test(await convs())]);
  r = await redo();
  t.push(['↷ puts them back', r.ok && /"usd":99/.test(await convs())]);

  // A reimbursement marked paid.
  r = await O({ action: 'expSave', id: 'Xu2aaaaa', kind: 'reimburse', location: 'rg_pl', desc: 'Taxi', cur: 'PLN', amt: 30,
    method: 'Cash', reimbCur: 'PLN', payTo: { phone: '1' }, season: SA });
  const ex2 = async () => (await exps()).find(x => x.id === 'Xu2aaaaa') || {};
  await O({ action: 'expMark', id: 'Xu2aaaaa', status: 'paid', paidOn: '2026-12-03', season: SA });
  t.push(['a reimbursement is marked paid (' + (await ex2()).status + ')', (await ex2()).status === 'paid']);
  r = await undo();
  t.push(['↶ makes it waiting again (' + (await ex2()).status + ')', r.ok && (await ex2()).status === 'pending']);

  let bad = 0;
  t.forEach(([what, pass]) => { if (!pass) bad++; console.log((pass ? 'PASS ' : 'FAIL ') + what); });
  console.log(bad ? bad + ' failed' : 'all ' + t.length + ' passed');
  process.exit(bad ? 1 : 0);
})().catch(e => { console.log('STOPPED ' + e.stack); process.exit(1); });
