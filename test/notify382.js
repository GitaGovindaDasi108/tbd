/* Notifications and requests (b382, Gita 8 Dec): "When something is on
   someone's to-do list, they get notified. When a request is made of someone,
   they get notified. People can opt into getting notifications forwarded to
   their email." Requests for more stock go up the hierarchy only; asking
   another region to fulfill a pre-order is for Regional Leads and up. */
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
  const srv = makeServer({ exec, timeZone: 'UTC', fetchImpl, googleClientId: 'client-123', adminEmails: 'owner@example.com', reportSecret: 'sh' });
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
  await O({ action: 'createEvent', eventId: 'ev_rome', name: 'Rome Festival', regionId: 'rg_it', season: SA });
  await O({ action: 'peopleAdd', email: 'el@example.com', name: 'Elena', role: 'EL', placeId: 'ev_rome' });
  await O({ action: 'peopleAdd', email: 'rl@example.com', name: 'Rocco', role: 'RL', placeId: 'rg_it' });
  await O({ action: 'peopleAdd', email: 'pl@example.com', name: 'Piotr', role: 'RL', placeId: 'rg_pl' });
  const st = (await O({ action: 'getState' })).state;
  const book = st.books.find(b => !b.partnerId).id;
  await O({ action: 'adjustStockBulk', location: 'wh_pl', items: [{ bookId: book, delta: 5 }], override: true, season: SA });
  await O({ action: 'adjustStockBulk', location: 'ev_rome', items: [{ bookId: book, delta: 5 }], override: true, season: SA });
  const el = await sessionOf('el@example.com', 'Elena'), rl = await sessionOf('rl@example.com', 'Rocco'), pl = await sessionOf('pl@example.com', 'Piotr');
  const E = p => ask(Object.assign({ s: el, season: SA }, p)), R = p => ask(Object.assign({ s: rl, season: SA }, p)), PL = p => ask(Object.assign({ s: pl, season: SA }, p));
  const notes = async who => ((await who({ action: 'notices' })).result || {}).items || [];
  const t = [];

  // Stock: up the hierarchy only.
  let r = await E({ action: 'stockRequest', id: 'q1', location: 'ev_rome', toRegion: 'rg_it', items: { [book]: 4 }, note: 'for Sunday' });
  t.push(['an Event Lead asks its region for more stock (' + (r.error || 'ok') + ')', r.ok]);
  r = await E({ action: 'stockRequest', id: 'q2', location: 'ev_rome', toRegion: 'rg_pl', items: { [book]: 1 } });
  t.push(['…but not another region (' + (r.error || '') + ')', !r.ok && /above/.test(r.error)]);
  r = await R({ action: 'stockRequest', id: 'q3', location: 'wh_it', toRegion: 'rg_it', items: { [book]: 1 } });
  t.push(['a region cannot ask itself (' + (r.error || '') + ')', !r.ok]);
  let rn = await notes(R);
  t.push(['the Regional Lead is notified of the request', rn.some(n => n.key === 'stk:q1' && n.group === 'req' && n.text === 'Elena has requested 4 Books from you.' && n.lines.some(l => / × 4$/.test(l)) && n.lines.includes('Note: “for Sunday”'))]);
  t.push(['Poland is not', !(await notes(PL)).some(n => n.key === 'stk:q1')]);
  r = await E({ action: 'stockRequestSet', id: 'q1', status: 'sent' });
  t.push(['the place that asked cannot mark it sent (' + (r.error || '') + ')', !r.ok]);
  // b517: a look keeps its answer in one row per person (so a server woken from sleep reads 1 row, not ~2,000);
  // looking again with nothing changed writes nothing.
  let before = writes;
  await notes(R); await notes(E);
  t.push(['looking at notifications keeps at most one row a person (' + (writes - before) + ')', writes - before <= 2]);
  before = writes;
  await notes(R); await notes(E);
  t.push(['looking again writes nothing (' + (writes - before) + ')', writes === before]);

  // Pre-orders: Regional Leads and up may ask another region.
  r = await E({ action: 'sell', saleId: 'p1', location: 'ev_rome', bookId: book, isPreorder: true, name: 'Lucia', fulfilBy: 'rg_pl', legs: [{ type: 'Cash', cur: 'EUR', amt: 10 }], override: true });
  t.push(['an Event Lead cannot ask another region to fulfill (' + (r.error || 'ok') + ')', !r.ok && /Regional Lead/.test(r.error)]);
  r = await E({ action: 'sell', saleId: 'p1', location: 'ev_rome', bookId: book, isPreorder: true, name: 'Lucia', legs: [{ type: 'Cash', cur: 'EUR', amt: 10 }], override: true });
  t.push(['the Event Lead records the pre-order for its own region', r.ok]);
  t.push(['it is on the Event Lead\'s To Do', (await notes(E)).some(n => n.key === 'pre:p1' && n.group === 'todo')]);
  r = await E({ action: 'setFulfilBy', remoteSaleId: 'p1', fulfilBy: 'rg_pl' });
  t.push(['…and still cannot hand it to another region (' + (r.error || '') + ')', !r.ok]);
  r = await R({ action: 'setFulfilBy', remoteSaleId: 'p1', fulfilBy: 'rg_pl' });
  t.push(['the Regional Lead can (' + (r.error || 'ok') + ')', r.ok]);
  t.push(['Poland\'s lead is notified', (await notes(PL)).some(n => n.key === 'ful:p1' && n.text === 'Elena has requested 1 Book from you.' && n.lines.some(l => /for Lucia/.test(l)))]);

  // Email: opt in, nothing old is sent, then new things are.
  r = await PL({ action: 'setMyPref', key: 'mail', value: 'req' });
  t.push(['Piotr turns on email for requests', r.ok && (await PL({ action: 'notices' })).result.mail === 'req']);
  let box = await ask({ action: 'mailTake', secret: 'sh', max: 10 });
  t.push(['what was already waiting is not emailed (' + JSON.stringify(box.result) + ')', box.ok && box.result.length === 0]);
  await R({ action: 'adjustStockBulk', location: 'wh_it', items: [{ bookId: book, delta: 3 }], override: true });
  await R({ action: 'sell', saleId: 'p2', location: 'wh_it', bookId: book, isPreorder: true, name: 'Marco', fulfilBy: 'rg_pl', legs: [{ type: 'Cash', cur: 'EUR', amt: 10 }], override: true });
  box = await ask({ action: 'mailTake', secret: 'sh', max: 10 });
  const m = (box.result || [])[0] || {};
  t.push(['a new request is emailed to Piotr (' + m.subject + ')', box.result.length === 1 && m.to === 'pl@example.com' && m.subject === 'Rocco has requested 1 Book from you.' && /Marco/.test(m.body) && !/Lucia/.test(m.body)]);
  box = await ask({ action: 'mailTake', secret: 'sh', max: 10 });
  t.push(['…once', box.result.length === 0]);
  // b432: each request its own email, its subject the one line; books one per line.
  await E({ action: 'stockRequest', id: 'q7', location: 'ev_rome', toRegion: 'rg_it', items: { [book]: 2 } });
  await R({ action: 'setMyPref', key: 'mail', value: 'req' });
  await E({ action: 'stockRequest', id: 'q8', location: 'ev_rome', toRegion: 'rg_it', items: { [book]: 3, [st.books.filter(b => !b.partnerId)[1].id]: 9 }, note: 'for the Ratha-yatra' });
  await E({ action: 'stockRequest', id: 'q9', location: 'ev_rome', toRegion: 'rg_it', items: { [book]: 1 } });
  box = await ask({ action: 'mailTake', secret: 'sh', max: 10 });
  const subs = (box.result || []).map(x => x.subject).sort();
  t.push(['two requests, two emails (' + subs.join(' | ') + ')', subs.join('|') === 'Elena has requested 1 Book from you.|Elena has requested 12 Books from you.']);
  const b12 = ((box.result || []).find(x => /12 Books/.test(x.subject)) || {}).body || '';
  t.push(['the books are one per line in the email', /\n[^\n]+ × 3\n[^\n]+ × 9\nNote: “for the Ratha-yatra”\nFor: /.test(b12)]);
  await R({ action: 'setMyPref', key: 'mail', value: null });
  t.push(['mailTake needs the secret', !(await ask({ action: 'mailTake', secret: 'no', max: 10 })).ok]);
  t.push(['his own contact email is used when he set one', await (async () => {
    await PL({ action: 'setMyPref', key: 'contact', value: { email: 'piotr@home.example' } });
    await R({ action: 'sell', saleId: 'p3', location: 'wh_it', bookId: book, isPreorder: true, name: 'Gina', fulfilBy: 'rg_pl', legs: [{ type: 'Cash', cur: 'EUR', amt: 10 }], override: true });
    const b = await ask({ action: 'mailTake', secret: 'sh', max: 10 });
    return b.result.length === 1 && b.result[0].to === 'piotr@home.example';
  })()]);
  await PL({ action: 'setMyPref', key: 'mail', value: null });
  await R({ action: 'sell', saleId: 'p4', location: 'wh_it', bookId: book, isPreorder: true, name: 'Nino', fulfilBy: 'rg_pl', legs: [{ type: 'Cash', cur: 'EUR', amt: 10 }], override: true });
  t.push(['turned off, nothing more is sent', (await ask({ action: 'mailTake', secret: 'sh', max: 10 })).result.length === 0]);

  // b440 Modify: the one asked changes the numbers; it stays open and the asker is told.
  r = await E({ action: 'stockRequestSet', id: 'q1', status: 'changed', items: { [book]: 2 } });
  t.push(['b440: the asker cannot Modify their own request (' + (r.error || '') + ')', !r.ok]);
  r = await R({ action: 'stockRequestSet', id: 'q1', status: 'changed', items: { [book]: 2 }, answer: 'only 2 spare', by: 'Rocco' });
  const chg = (await notes(E)).find(n => n.group === 'ans' && n.id === 'q1');
  t.push(['b440: Modify tells the asker (' + (chg && chg.text) + ')', r.ok && chg && chg.text === 'Rocco has changed your request to 2 Books.' && chg.lines.some(l => /You first asked for: .*×4/.test(l))]);
  t.push(['b440: …and it is still waiting for the Regional Lead', (await notes(R)).some(n => n.key === 'stk:q1' && n.items[book] === 2)]);
  // b440 Modify on a reimbursement: Finance changes the amount, the claimant is told.
  await E({ action: 'expSave', id: 'Xm1aaaaa', kind: 'reimburse', location: 'ev_rome', date: '2026-10-17', desc: 'Flowers', cur: 'EUR', amt: 45, method: 'Cash', reimbCur: 'EUR', payTo: { phone: '1' } });
  r = await O({ action: 'expSave', id: 'Xm1aaaaa', kind: 'reimburse', location: 'ev_rome', date: '2026-10-17', desc: 'Flowers', cur: 'EUR', amt: 40, method: 'Cash', reimbCur: 'EUR', payTo: { phone: '1' } });
  const xc = (await notes(E)).find(n => n.group === 'ans' && n.id === 'Xm1aaaaa');
  t.push(['b440: Finance changing a claim tells the claimant (' + (r.error || (xc && xc.text)) + ')', r.ok && xc && /changed your reimbursement request to €40/.test(xc.text) && xc.lines.some(l => /You asked for: €45/.test(l))]);

  // Answering, and the Activity Log.
  r = await R({ action: 'stockRequestSet', id: 'q1', status: 'sent' });
  t.push(['the Regional Lead marks it sent', r.ok && !(await notes(R)).some(n => n.key === 'stk:q1')]);
  const gs = (await E({ action: 'getState' })); const sq = ((gs.state || {}).stockReqs || []).find(x => x.id === 'q1');
  t.push(['the Event Lead sees it was sent', sq && sq.status === 'sent' && sq.answeredBy === 'Rocco']);
  const act = JSON.stringify((await O({ action: 'activity', season: SA })).result || '');
  t.push(['both are in the Activity Log', /Asked Italy for more stock for Rome Festival/.test(act) && /Marked as sent the request for more stock/.test(act)]);
  // Global Level: Universal's requests.
  t.push(['Universal sees sign-in requests', await (async () => {
    await ask({ action: 'signIn', idToken: await token('new@example.com', 'Newbie') });
    return (await notes(O)).some(n => n.key === 'sgn:new@example.com');
  })()]);

  let fails = 0;
  t.forEach(([name, ok]) => { if (!ok) fails++; console.log((ok ? '  ✓ ' : '  ✗ ') + name); });
  console.log(fails ? fails + ' FAILED' : 'notify382: all ' + t.length + ' passed');
  process.exit(fails ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
