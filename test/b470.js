/* b470 (Gita, 19 Dec 00:21-00:30 IST): receipts emailed by the app, books sold for Inventory, Dollars Received per
   season, Set Reimbursement. */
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
    if (/frankfurter\.app\/2026-11-30/.test(url)) return { ok: true, status: 200, text: async () => JSON.stringify({ date: '2026-11-30', rates: { INR: 85 } }) };
    if (/open\.er-api/.test(url)) return { ok: true, status: 200, text: async () => JSON.stringify({ rates: { USD: 1, INR: 80, PLN: 4 }, time_last_update_utc: 'today' }) };
    if (/live\.test/.test(url)) { const b = JSON.parse(arguments[1].body); if (b.action === 'practiceMail') liveMail.push(...b.mails); if (b.action === 'practiceAccess') return { ok: true, status: 200, text: async () => JSON.stringify({ ok: true, result: { owners: ['gita@example.com', 'rl@example.com', 'mk@example.com', 'ri@example.com'], grants: [], table: {}, people: {} } }) }; return { ok: true, status: 200, text: async () => '{"ok":true}', json: async () => ({ ok: true }) }; }
    throw new Error('offline');
  };
  const srv = makeServer({ exec, timeZone: 'UTC', fetchImpl, googleClientId: 'client-123', adminEmails: 'gita@example.com', reportSecret: 'sh', practice: true, liveUrl: 'https://live.test/', liveSecret: 'ls' });
  await srv.warm();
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
  await O({ action: 'peopleAdd', email: 'mk@example.com', name: 'Madhu Krishna', role: 'IN', placeId: 'rg_d' });
  const rl = await sessionOf('rl@example.com', 'Rocco'), mk = await sessionOf('mk@example.com', 'Madhu Krishna');
  const RL = p => ask(Object.assign({ s: rl, season: SA }, p)), MK = p => ask(Object.assign({ s: mk, season: SA }, p));
  const st = (await O({ action: 'getState', season: SA })).state;
  const book = st.books.find(b => !b.partnerId).id;
  await O({ action: 'adjustStockBulk', location: 'ev_g', items: [{ bookId: book, delta: 9 }], override: true, season: SA });
  await O({ action: 'sell', season: SA, saleId: 'S1', location: 'ev_g', bookId: book, name: 'Buyer', phone: '+1234567', legs: [{ type: 'Cash', cur: 'INR', amt: 500 }], override: true });
  await O({ action: 'sell', season: SA, saleId: 'S2', location: 'ev_g', bookId: book, name: 'Buyer', phone: '+1234567', legs: [{ type: 'Cash', cur: 'INR', amt: 500 }], override: true });
  console.log = quiet;
  const t = [];
  // Receipts: Email sends from the app itself, to one address.
  liveMail.length = 0;
  let r = await RL({ action: 'receiptMail', to: 'buyer@example.com', subject: 'Receipt S1', body: '*Receipt*\nTotal: 500 INR' });
  t.push(['receipt email goes out (' + (r.error || 'ok') + ')', r.ok && liveMail.some(m => m.to === 'buyer@example.com' && /Receipt S1/.test(m.subject) && /Total: 500 INR/.test(m.body))]);
  // b472: the receipt's PDF goes with it; the live outbox keeps it for the mailer to attach.
  liveMail.length = 0;
  r = await RL({ action: 'receiptMail', to: 'buyer@example.com', subject: 'Receipt S2', body: 'Total: 1', pdf: { name: 'Receipt S2.pdf', b64: Buffer.from('%PDF-1.4 test').toString('base64') } });
  t.push(['b472: the receipt email carries its PDF', r.ok && r.result.pdf && liveMail.some(m => m.pdf && m.pdf.name === 'Receipt S2.pdf' && Buffer.from(m.pdf.b64, 'base64').toString() === '%PDF-1.4 test')]);
  r = await RL({ action: 'receiptMail', to: 'buyer@example.com', subject: 'Receipt S3', body: 'Total: 1', pdf: { name: 'x', b64: '<script>' } });
  t.push(['b472: a bad PDF is dropped, the email still goes', r.ok && !r.result.pdf]);
  liveMail.length = 0;
  r = await RL({ action: 'mailTest' });
  t.push(['b472: Send me a test email goes to me (' + (r.result || {}).to + ')', r.ok && liveMail.some(m => /Test email from Transcendental Book Sales/.test(m.subject))]);
  r = await RL({ action: 'receiptMail', to: 'a@b.com, c@d.com', body: 'x' });
  t.push(['…one address only (' + r.error + ')', !r.ok]);
  r = await ask({ action: 'receiptMail', to: 'buyer@example.com', body: 'x' });
  t.push(['…signed in only', !r.ok]);
  // Books sold: the Inventory role sees the count, but no sales.
  const inv = (await MK({ action: 'getState' })).state;
  t.push(['Inventory sees how many were sold (' + JSON.stringify(inv.soldCounts) + ')', !(inv.sales || []).length && inv.soldCounts && inv.soldCounts.ev_g && inv.soldCounts.ev_g[book] === 2]);
  // Dollars Received on and off per season.
  r = await O({ action: 'finDrSet', season: SA, off: true });
  t.push(['Finance turns Dollars Received off for the season (' + (r.error || 'ok') + ')', r.ok && r.result.off[SA] === true]);
  t.push(['…the app knows it is off there', (await O({ action: 'getState', season: SA })).state.drOff === true]);
  t.push(['…Finance figures say so', ((await O({ action: 'finData' })).result.drOff || {})[SA] === true]);
  t.push(['…the expense form asks no exact dollars there', (await O({ action: 'expOptions', location: 'rg_d' })).result.drOff === true]);
  r = await RL({ action: 'finDrSet', season: SA, off: false });
  t.push(['…only Finance may switch it', !r.ok]);
  await O({ action: 'finDrSet', season: SA, off: false });
  t.push(['…and on again', (await O({ action: 'getState', season: SA })).state.drOff === false]);
  t.push(['…and asks again once it is on', (await O({ action: 'expOptions', location: 'rg_d' })).result.drOff === false]);
  // Set Reimbursement: an exact amount in the currency asked for, or no exchange at all.
  const rx = await O({ action: 'expSave', id: 'Xrb4701', kind: 'reimburse', location: 'rg_d', date: '2026-12-01', desc: 'Rickshaws', cur: 'INR', amt: 400,
    category: 'Shipping', receipts: [], method: 'Cash', reimbCur: 'USD', payTo: { phone: '+91 1' }, forEmail: 'rl@example.com', forName: 'Rocco', contactEmail: 'rl@example.com' });
  t.push(['a reimbursement in another currency is saved (' + (rx.error || 'ok') + ')', rx.ok]);
  r = await RL({ action: 'expSetPay', id: 'Xrb4701', amt: 5 });
  t.push(['…only Finance sets the amount (' + r.error + ')', !r.ok]);
  r = await O({ action: 'expSetPay', id: 'Xrb4701', amt: 4.85 });
  t.push(['Set Reimbursement: $4.85 (' + JSON.stringify(r.result && r.result.payAmt) + ')', r.ok && r.result.payAmt.amt === 4.85 && r.result.payAmt.cur === 'USD' && r.result.payAmt.exact]);
  r = await O({ action: 'expSetPay', id: 'Xrb4701', same: true });
  t.push(['…or reimburse in the same currency, no exchange', r.ok && r.result.reimbCur === 'INR' && r.result.amt === 400]);
  // Regional Inventory Lead: every region of its own season, books only, nothing higher up.
  await O({ action: 'createRegion', regionId: 'rg_s', whLoc: 'wh_s', name: 'Surat', currencies: 'INR', season: SA });
  await O({ action: 'saveSeason', name: 'Other Tour' });
  const SB = (await O({ action: 'getState' })).state.seasons.find(x => x.name === 'Other Tour').seasonId;
  await O({ action: 'createRegion', regionId: 'rg_o', whLoc: 'wh_o', name: 'Oslo', currencies: 'NOK', season: SB });
  await O({ action: 'adjustStockBulk', location: 'wh_d', items: [{ bookId: book, delta: 20 }], override: true, season: SA });
  r = await O({ action: 'peopleAdd', email: 'ri@example.com', name: 'Indira', role: 'RI', placeId: 'rg_d' });
  t.push(['Universal gives "Regional Inventory Lead" (' + (r.error || 'ok') + ')', r.ok]);
  const ri = await sessionOf('ri@example.com', 'Indira'), RI = p => ask(Object.assign({ s: ri, season: SA }, p));
  const rs = (await RI({ action: 'getState' })).state;
  t.push(['…sees its season\'s regions (' + rs.regions.map(x => x.regionId).join() + ')', rs.regions.map(x => x.regionId).sort().join() === 'rg_d,rg_s']);
  t.push(['…no money, no sales, but books sold', rs.hideMoney && rs.logistics && !(rs.sales || []).length && rs.soldCounts && rs.soldCounts.ev_g && rs.soldCounts.ev_g[book] === 2]);
  t.push(['…not Global Level (locked to its season)', rs.lockedSeason === SA && rs.role === 'coordinator']);
  r = await RI({ action: 'adjustStockBulk', location: 'wh_s', items: [{ bookId: book, delta: 3 }] });
  t.push(['…adds stock in another region of its season (' + (r.error || 'ok') + ')', r.ok]);
  r = await RI({ action: 'sell', saleId: 'SX', location: 'ev_g', bookId: book, legs: [{ type: 'Cash', cur: 'INR', amt: 500 }] });
  t.push(['…cannot sell (' + r.error + ')', !r.ok]);
  r = await RI({ action: 'adjustStockBulk', location: 'wh_o', season: SB, items: [{ bookId: book, delta: 3 }] });
  t.push(['…cannot touch another season (' + r.error + ')', !r.ok]);
  r = await RI({ action: 'sendShipment', fromRegion: 'rg_d', toRegion: 'rg_s', fromLoc: 'wh_d', toLoc: 'wh_s', shipId: 'sh_ri1', mode: 'devotee', items: [{ bookId: book, qty: 2, fromLoc: 'wh_d' }], carrier: 'Gopal' });
  t.push(['…ships between its season\'s regions (' + (r.error || 'ok') + ')', r.ok]);
  // An event with nothing left closes by itself: no books, money counted, nothing owed or to do.
  await O({ action: 'createEvent', eventId: 'ev_a', name: 'Auto Close Fair', regionId: 'rg_d', season: SA });
  await O({ action: 'adjustStockBulk', location: 'ev_a', items: [{ bookId: book, delta: 2 }], override: true, season: SA });
  await O({ action: 'sell', season: SA, saleId: 'SA1', location: 'ev_a', bookId: book, name: 'Buyer', legs: [{ type: 'Cash', cur: 'INR', amt: 500 }], override: true });
  const evOf = async id => ((await O({ action: 'getState', season: SA })).state.events || []).find(e => e.eventId === id) || {};
  t.push(['…still open while a book is on its shelf', !(await evOf('ev_a')).closedAt]);
  await O({ action: 'reconPay', season: SA, location: 'ev_a', items: [{ id: 'rp_a1', ptype: 'Cash', cur: 'INR', expected: 500, counted: 500 }] });
  t.push(['…still open with the money counted but a book left', !(await evOf('ev_a')).closedAt]);
  r = await O({ action: 'transferMulti', season: SA, moves: [{ from: 'ev_a', to: 'wh_d', bookId: book, qty: 1 }], movePrefix: 'Mac1' });
  const ea = await evOf('ev_a');
  t.push(['…closes by itself once the last book goes back (' + (r.error || 'ok') + ', closedAt ' + ea.closedAt + ')', r.ok && !!ea.closedAt]);
  t.push(['…its dollars freeze then, as it had no dates (' + JSON.stringify(ea.rates) + ')', ea.rates && ea.rates.INR === 80]);
  const act = (await O({ action: 'activity', season: SA })) || {};
  t.push(['…the Activity Log says so', JSON.stringify(act).indexOf('Auto Close Fair automatically') >= 0]);
  // b472: a region closes by itself once its events are closed and its warehouse is empty.
  await O({ action: 'createRegion', regionId: 'rg_m', whLoc: 'wh_m', name: 'Madurai', currencies: 'INR', season: SA });
  await O({ action: 'createEvent', eventId: 'ev_m', name: 'Mantra Beats', regionId: 'rg_m', season: SA });
  await O({ action: 'adjustStockBulk', location: 'ev_m', items: [{ bookId: book, delta: 1 }], override: true, season: SA });
  r = await O({ action: 'sell', season: SA, saleId: 'SM1', location: 'ev_m', bookId: book, name: 'Buyer', legs: [{ type: 'Cash', cur: 'INR', amt: 500 }], override: true });
  const stM = (await O({ action: 'getState', season: SA })).state;
  t.push(['b472: an event sold out with nothing owed closes, no Reconcile count needed', !!(stM.events.find(e => e.eventId === 'ev_m') || {}).closedAt]);
  t.push(['b472: …and its region closes with it (' + JSON.stringify((stM.regions.find(x => x.regionId === 'rg_m') || {}).closedAt) + ')', !!(stM.regions.find(x => x.regionId === 'rg_m') || {}).closedAt]);
  r = await O({ action: 'reopenLocation', kind: 'region', id: 'rg_m', season: SA });
  t.push(['b472: …and it can be reopened (' + (r.error || 'ok') + ')', r.ok && !((await O({ action: 'getState', season: SA })).state.regions.find(x => x.regionId === 'rg_m') || {}).closedAt]);
  // One still owed money stays open.
  await O({ action: 'createEvent', eventId: 'ev_b', name: 'Owed Fair', regionId: 'rg_d', season: SA });
  await O({ action: 'adjustStockBulk', location: 'ev_b', items: [{ bookId: book, delta: 1 }], override: true, season: SA });
  await O({ action: 'sell', season: SA, saleId: 'SB1', location: 'ev_b', bookId: book, name: 'Buyer', pending: true, legs: [{ type: 'Cash', cur: 'INR', amt: 500 }], override: true });
  await O({ action: 'reconPay', season: SA, location: 'ev_b', items: [{ id: 'rp_b1', ptype: 'Cash', cur: 'INR', expected: 0, counted: 0 }] });
  t.push(['an event with a payment still owed stays open', !(await evOf('ev_b')).closedAt]);
  // Dates given: its dollars freeze at its last day's rate.
  await O({ action: 'createEvent', eventId: 'ev_c', name: 'Dated Fair', regionId: 'rg_d', season: SA });
  r = await O({ action: 'placeMetaSet', kind: 'events', id: 'ev_c', from: '2026-11-28', to: '2026-11-30' });
  t.push(['Finance gives the event its dates (' + (r.error || 'ok') + ')', r.ok]);
  await O({ action: 'ping' });
  const ec = await evOf('ev_c');
  t.push(['…its dollars count at its last day\'s rate (' + JSON.stringify(ec.rates) + ')', ec.rates && ec.rates.INR === 85]);
  // Emails: one To Do item = one email, its own subject.
  { const src = require('fs').readFileSync(path.join(ROOT, 'server', 'src', 'notify.js'), 'utf8');
    t.push(['every To Do item is its own email', /Open this To Do item: /.test(src) && !/new items are on your To Do'\s*:/.test(src)]); }
  console.log = quiet;
  let bad = 0;
  t.forEach(([n, ok]) => { if (!ok) bad++; console.log((ok ? '  ✓ ' : '  ✗ ') + n); });
  console.log(bad ? bad + ' FAILED' : 'all ' + t.length + ' passed');
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
