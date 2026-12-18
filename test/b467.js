/* b467 (Gita, 18 Dec 17:52 IST): installment emails in her wording + a reminder 24 hours before each payment;
   no transfers into an event being reconciled; a delegated call for help counts as delegated (also from before b464). */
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
  await O({ action: 'createEvent', eventId: 'ev_w', name: 'Warsaw', regionId: 'rg_pl', season: SA });
  await O({ action: 'adjustStockBulk', location: 'ev_k', items: [{ bookId: book, delta: 5 }], override: true, season: SA });
  await O({ action: 'adjustStockBulk', location: 'wh_pl', items: [{ bookId: book, delta: 9 }], override: true, season: SA });
  await O({ action: 'sell', season: SA, saleId: 'IS1', location: 'ev_k', bookId: book, name: 'Radha Kunda', phone: '+48 600 1', legs: [{ type: 'Cash', cur: 'PLN', amt: 30 }], dueamt: 60, duecur: 'PLN', override: true });
  await ask({ action: 'mailTake', secret: 'sh', max: 50 });
  const t = [];
  const ist = n => new Date(Date.now() + 5.5 * 3600e3 + n * 864e5).toISOString().slice(0, 10);
  let r = await O({ season: SA, action: 'instSet', id: 'IS1', location: 'ev_k', contact: 'Rocco', contactId: 'rl@example.com', amt: 30, cur: 'PLN', dates: [ist(-29), ist(1), ist(31)], total: 90 });
  t.push(['a plan is set up (' + (r.error || 'ok') + ')', r.ok]);
  let mails = (await ask({ action: 'mailTake', secret: 'sh', max: 50 })).result || [];
  const up = mails.filter(m => /has signed up for an installment plan\./.test(m.subject));
  const rm = mails.filter(m => /^Remind /.test(m.subject));
  const toR = up.find(m => m.to === 'rl@example.com') || { body: '' };
  t.push(['sign-up subject is "Radha Kunda has signed up for an installment plan." (' + up.map(m => m.to).join(', ') + ')', up.length === 2 && up[0].subject === 'Radha Kunda has signed up for an installment plan.']);
  t.push(['…"Hare Krishna, Rocco!"', /^Hare Krishna, Rocco!/.test(toR.body)]);
  t.push(['…book, 3 installments over 3 months', /signed up to pay for .+ in 3 installments over 3 months\./.test(toR.body)]);
  t.push(['…already paid 30 PLN', /They have already paid 30 PLN\./.test(toR.body)]);
  t.push(['…their name and WhatsApp number', /Here is their contact information\.\nRadha Kunda\n\+48 600 1/.test(toR.body)]);
  t.push(['…next payment date and the 24-hour line', /Their next payment is due on \d+ \w+ \d{4}\.\n\nYou will receive an email 24 hours before this date/.test(toR.body)]);
  t.push(['…link to the transaction (b468 wording), signed IDS Book Tour Team', /The transaction can be found at the following url:\nhttps:\/\/\S+#inst=IS1@ev_k/.test(toR.body) && /Thank you for your service!!\n\nYour aspiring servants,\nIDS Book Tour Team$/.test(toR.body)]);
  t.push(['a payment due tomorrow: one reminder to the contact (' + rm.map(m => m.to + ': ' + m.subject).join(' | ') + ')', rm.length === 1 && rm[0].to === 'rl@example.com' && rm[0].subject === 'Remind Radha Kunda to make payment 2 of 3 for their installment plan.']);
  t.push(['…"This payment, they owe 30 PLN" and the QR line', rm.length === 1 && /They have already paid 30 PLN\.\n\nThis payment, they owe 30 PLN\./.test(rm[0].body) && /If you need QR codes for Gpay to forward, please find them in the app\./.test(rm[0].body)]);
  mails = (await ask({ action: 'mailTake', secret: 'sh', max: 50 })).result || [];
  if (process.env.PRINT) quiet('=====SIGNUP\n' + up.find(m => m.to === 'rl@example.com').subject + '\n\n' + toR.body + '\n=====REMIND\n' + rm[0].subject + '\n\n' + rm[0].body);
  t.push(['the reminder goes once', !mails.some(m => /^Remind /.test(m.subject))]);
  // Count at Close at Krakow: it is being reconciled, nothing may be sent there.
  r = await O({ season: SA, action: 'closeCount', location: 'ev_k', dest: 'ev_k', keep: true, counts: { [book]: 4 }, ids: { [book]: 'rcx1' }, note: '' });
  t.push(['Krakow counted at close (' + (r.error || 'ok') + ')', r.ok]);
  const MSG = 'This event is currently being reconciled, which means that it is over. Please select an active event.';
  r = await O({ season: SA, action: 'transferBulk', from: 'wh_pl', to: 'ev_k', items: [{ bookId: book, qty: 1 }] });
  t.push(['Transfer into Krakow refused with Gita\'s words (' + r.error + ')', !r.ok && r.error === MSG]);
  r = await O({ season: SA, action: 'transferMulti', moves: [{ from: 'wh_pl', to: 'ev_k', bookId: book, qty: 1 }], movePrefix: 'Mx1' });
  t.push(['…the same in several-move transfers', !r.ok && r.error === MSG]);
  r = await O({ season: SA, action: 'transferBulk', from: 'wh_pl', to: 'ev_w', items: [{ bookId: book, qty: 1 }] });
  t.push(['…another event still takes books (' + (r.error || 'ok') + ')', r.ok]);
  r = await O({ season: SA, action: 'transferBulk', from: 'ev_k', to: 'wh_pl', items: [{ bookId: book, qty: 1 }] });
  t.push(['…and books still leave Krakow (' + (r.error || 'ok') + ')', r.ok]);
  // A call for help delegated before b464 (name only) counts as delegated by its asker.
  const A = srv.app;
  t.push(['delegated by email', A.supportDelegatedBy_({ passedBy: 'owner@example.com', passedFrom: '' }, 'owner@example.com', 'The Owner')]);
  t.push(['delegated before b464, by name', A.supportDelegatedBy_({ passedBy: '', passedFrom: 'The Owner: “over to you”' }, 'owner@example.com', 'The Owner')]);
  t.push(['not someone else\'s', !A.supportDelegatedBy_({ passedBy: '', passedFrom: 'Rocco' }, 'owner@example.com', 'The Owner')]);
  console.log = quiet;
  let bad = 0;
  t.forEach(([n, ok]) => { if (!ok) bad++; console.log((ok ? '  ✓ ' : '  ✗ ') + n); });
  console.log(bad ? bad + ' FAILED' : 'all ' + t.length + ' passed');
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
