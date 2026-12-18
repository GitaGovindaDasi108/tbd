/* b466 (Gita, 18 Dec 16:43 IST): a new payment plan is told at once, by email, to the local contact and the owners; once. */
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
  await O({ action: 'createRegion', regionId: 'rg_pl', whLoc: 'wh_pl', name: 'Poland', currencies: 'PLN,USD', season: SA });
  await O({ action: 'createEvent', eventId: 'ev_k', name: 'Krakow', regionId: 'rg_pl', season: SA });
  await O({ action: 'peopleAdd', email: 'rl@example.com', name: 'Rocco', role: 'RL', placeId: 'rg_pl' });
  const st = (await O({ action: 'getState', season: SA })).state;
  const book = st.books.find(b => !b.partnerId).id;
  await O({ action: 'adjustStockBulk', location: 'ev_k', items: [{ bookId: book, delta: 5 }], override: true, season: SA });
  await O({ action: 'sell', season: SA, saleId: 'IS1', location: 'ev_k', bookId: book, name: 'Radha Kunda', phone: '+48 1', legs: [{ type: 'Cash', cur: 'PLN', amt: 30 }], dueamt: 90, duecur: 'PLN', override: true });
  await ask({ action: 'mailTake', secret: 'sh', max: 50 });
  const t = [];
  const d = n => new Date(Date.now() + n * 864e5).toISOString().slice(0, 10);
  let r = await O({ season: SA, action: 'instSet', id: 'IS1', location: 'ev_k', contact: 'Rocco', contactId: 'rl@example.com', amt: 30, cur: 'PLN', dates: [d(10), d(40), d(70)], total: 90 });
  t.push(['a plan is set up (' + (r.error || 'ok') + ')', r.ok]);
  let mails = (await ask({ action: 'mailTake', secret: 'sh', max: 50 })).result || [];
  const plan = mails.filter(m => /signed up for an installment plan/.test(m.subject));   // b467: Gita's wording
  t.push(['an email about it to the contact and the owner (' + plan.map(m => m.to).join(', ') + ')', plan.some(m => m.to === 'rl@example.com') && plan.some(m => m.to === 'owner@example.com')]);
  t.push(['…saying who, how much and when', plan.length > 0 && /Radha Kunda/.test(plan[0].subject) && /in 3 installments over 3 months/.test(plan[0].body) && /#inst=IS1@ev_k/.test(plan[0].body)]);
  r = await O({ season: SA, action: 'instSet', id: 'IS1', location: 'ev_k', contact: 'Rocco', contactId: 'rl@example.com', amt: 30, cur: 'PLN', dates: [d(11), d(41), d(71)], total: 90 });
  mails = (await ask({ action: 'mailTake', secret: 'sh', max: 50 })).result || [];
  t.push(['changing the plan later sends no second one', !mails.some(m => /installment plan/.test(m.subject))]);
  const bad = t.filter(x => !x[1]);
  t.forEach(x => console.log((x[1] ? '  ✓ ' : '  ✗ ') + x[0]));
  console.log(bad.length ? bad.length + ' FAILED' : 'b466: all ' + t.length + ' passed');
  process.exit(bad.length ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
