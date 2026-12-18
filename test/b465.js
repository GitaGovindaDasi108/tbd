/* b465 (Gita, 18 Dec evening): a dismissed low stock alert comes back when stock goes up and falls again,
   even inside the 5 minutes between checks. */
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
  const fetchImpl = async url => {
    if (/oauth2\/v3\/certs/.test(url)) return { ok: true, status: 200, json: async () => ({ keys: [pub] }) };
    if (/open\.er-api/.test(url)) return { ok: true, status: 200, text: async () => JSON.stringify({ rates: { USD: 1, INR: 80, PLN: 4 }, time_last_update_utc: 'today' }) };
    throw new Error('offline');
  };
  const srv = makeServer({ exec, timeZone: 'UTC', fetchImpl, googleClientId: 'client-123', adminEmails: 'owner@example.com', reportSecret: 'sh', lowOn: true });
  await srv.warm();
  console.log = quiet;
  const ask = async p => JSON.parse(await srv.request({ postData: { contents: JSON.stringify(p) } }));
  const sessionOf = async (email, name) => (await ask({ action: 'signIn', idToken: await token(email, name) })).result.session;
  const owner = await sessionOf('owner@example.com', 'The Owner');
  const O = p => ask(Object.assign({ s: owner }, p));
  await O({ action: 'saveSeason', name: 'Europe Tour' });
  const SA = (await O({ action: 'getState' })).state.activeSeason;
  await O({ action: 'createRegion', regionId: 'rg_it', whLoc: 'wh_it', name: 'Italy', currencies: 'EUR,USD', season: SA });
  const st = (await O({ action: 'getState' })).state;
  const book = st.books.find(b => !b.partnerId).id;
  const t = [];
  const low = async () => (((await O({ action: 'notices' })).result || {}).items || []).filter(n => n.group === 'alert' && n.id === book);
  const add = d => O({ action: 'adjustStockBulk', location: 'wh_hq', items: [{ bookId: book, delta: d }], override: true, season: 'HQ' });
  await add(100);
  let mails = (await ask({ action: 'mailTake', secret: 'sh', max: 50 })).result || [];
  t.push(['under 150: an alert', (await low()).length === 1]);
  await O({ action: 'setMyPref', key: 'lowOff', value: { [book]: 'crit' } });
  t.push(['dismissed: gone from Active', (await low()).length === 0]);
  await add(300);                       // 400: above both lines
  let me = (((await O({ action: 'notices' })).result) || {});
  t.push(['restocked: no longer on the dismissed list, at once', !(me.lowOffMap || {})[book]]);
  await add(-300);                      // 100 again, with no 5-minute check in between
  t.push(['falls again: the alert is back', (await low()).length === 1]);
  mails = (await ask({ action: 'mailTake', secret: 'sh', max: 50 })).result || [];
  t.push(['…and is emailed again', mails.some(m => /Critical|Review|low/i.test(m.subject || ''))]);
  // Dismissing another title keeps the server's own list, not an old copy
  await O({ action: 'setMyPref', key: 'lowOff', value: { [book]: 'crit' } });
  await add(300); await add(-300);
  t.push(['the second time round too', (await low()).length === 1]);
  // A sale or a read changes nothing
  const before = writes; await O({ action: 'getState' }); await O({ action: 'notices' });
  t.push(['reads write nothing', writes === before]);
  const bad = t.filter(x => !x[1]);
  t.forEach(x => console.log((x[1] ? '  ✓ ' : '  ✗ ') + x[0]));
  console.log(bad.length ? bad.length + ' FAILED' : 'b465: all ' + t.length + ' passed');
  process.exit(bad.length ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
