/* b464 (Gita 18 Dec afternoon round): Logistics sees books, never money or sales; Help tabs (who passed a call
   on); a whole batch marked arrived still fills its receivers' sub-warehouses; one installment payment at a time;
   a dismissed low stock alert comes back once restocked; the pre-order sheet fed from the back. */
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
  let r, S;
  const qty = (st, loc) => ((st.inventory || []).find(i => i.location === loc && i.bookId === book) || {}).qty || 0;
  // ---- Logistics: books everywhere, no money, no sales ----
  await O({ action: 'peopleAdd', email: 'lg@example.com', name: 'Madhu', role: 'LL', placeId: '' });
  await O({ action: 'sell', season: SA, saleId: 'LS1', location: 'ev_rome', bookId: book, legs: [{ type: 'Cash', cur: 'EUR', amt: 20 }] });
  const lg = await sessionOf('lg@example.com', 'Madhu');
  const LG = p => ask(Object.assign({ s: lg, season: SA }, p));
  r = await LG({ action: 'getState' });
  t.push(['Logistics opens the app (' + (r.error || 'ok') + ')', r.ok && !!r.state]);
  S = r.state || {};
  t.push(['…sees every region\'s books', S.logistics === true && S.inventoryOnly === true && (S.regions || []).length >= 2 && qty(S, 'wh_pl') > 0]);
  t.push(['…and no sales or money', (S.sales || []).length === 0 && (S.cash || []).length === 0 && (S.costs || []).length === 0 && S.hideMoney === true]);
  r = await LG({ action: 'adjustStockBulk', location: 'wh_pl', items: [{ bookId: book, delta: 3 }], override: true });
  t.push(['Logistics adds stock (' + (r.error || 'ok') + ')', r.ok]);
  r = await LG({ action: 'adjustStockBulk', location: 'wh_pl', items: [{ bookId: book, delta: -1 }], override: true });
  t.push(['…and subtracts it (' + (r.error || 'ok') + ')', r.ok]);
  r = await LG({ action: 'transferMulti', moves: [{ from: 'wh_it', to: 'ev_rome', bookId: book, qty: 0 }], movePrefix: 'Mlg1' });
  r = await LG({ action: 'sendShipment', fromRegion: 'rg_pl', toRegion: 'rg_it', toLoc: 'wh_it', fromLoc: 'wh_pl', shipId: 'sh_lg1', mode: 'devotee', items: [{ bookId: book, qty: 2, fromLoc: 'wh_pl' }], carrier: 'Gopal' });
  t.push(['…and sends books between regions (' + (r.error || 'ok') + ')', r.ok]);
  r = await LG({ action: 'sell', saleId: 'LS2', location: 'ev_rome', bookId: book, legs: [{ type: 'Cash', cur: 'EUR', amt: 20 }] });
  t.push(['…but cannot sell (' + (r.error || '') + ')', !r.ok]);
  r = await LG({ action: 'peopleList' });
  t.push(['…and is not Universal (no App Access list)', !r.ok || !((r.result || {}).people || []).length]);
  // ---- Help: who passed a call on keeps it under Delegated until it is resolved ----
  await E({ action: 'supportRequest', id: 'hp1', subject: 'Boxes missing', toPerson: 'rl@example.com', text: 'Two boxes' });
  r = await R({ action: 'supportSet', id: 'hp1', status: 'passed', toPerson: 'pl@example.com', toName: 'Piotr' });
  t.push(['Rocco passes it to Piotr (' + (r.error || 'ok') + ')', r.ok]);
  let L = (await R({ action: 'supportList' })).result || {};
  t.push(['Rocco sees it as delegated, still open', (L.passed || []).length === 1 && L.passed[0].status === 'open' && L.passed[0].to === 'Piotr' && !(L.forMe || []).some(x => x.id === 'sup:hp1')]);
  L = (await PL({ action: 'supportList' })).result || {};
  t.push(['Piotr has it to work on', (L.forMe || []).some(x => x.id === 'sup:hp1' && x.status === 'open')]);
  await E({ action: 'supportSet', id: 'hp1', status: 'solved' });
  L = (await R({ action: 'supportList' })).result || {};
  t.push(['marked solved by the person who asked: resolved for Rocco too', (L.passed || []).length === 1 && L.passed[0].status === 'solved']);
  // ---- A whole batch marked arrived at once still fills each receiver's sub-warehouse ----
  await O({ action: 'adjustStockBulk', location: 'wh_pl', items: [{ bookId: book, delta: 10 }], override: true, season: SA });
  r = await O({ season: SA, action: 'sendShipment', fromRegion: 'rg_pl', toRegion: 'rg_it', toLoc: 'wh_it', fromLoc: 'wh_pl', shipId: 'sh_all1', mode: 'devotee',
    items: [{ bookId: book, qty: 7, fromLoc: 'wh_pl' }], carrier: 'Madhava', receiver: 'Lalita', swb: true,
    parts: [{ carrier: 'Madhava', items: { [book]: 4 }, receiver: 'Lalita' }, { carrier: 'Gopal', items: { [book]: 3 }, receiver: 'Vishakha' }] });
  t.push(['a batch for two receivers is sent (' + (r.error || 'ok') + ')', r.ok]);
  S = (await O({ action: 'getState', season: SA })).state;
  const whIt = qty(S, 'wh_it');
  r = await O({ season: SA, action: 'receiveShipment', shipId: 'sh_all1', toLoc: 'wh_it', items: [{ bookId: book, qty: 7 }] });
  S = (await O({ action: 'getState', season: SA })).state;
  const hl = n => (S.holders || []).find(h => h.regionId === 'rg_it' && h.name === n);
  t.push(['marked arrived in one go: each courier\'s books are in their receiver\'s sub-warehouse (' + (r.error || 'ok') + ')',
    r.ok && !!hl('Lalita') && !!hl('Vishakha') && qty(S, hl('Lalita').holderId) === 4 && qty(S, hl('Vishakha').holderId) === 3 && qty(S, 'wh_it') === whIt]);
  t.push(['…and the batch has arrived', ((S.shipments || []).find(x => x.shipId === 'sh_all1') || {}).status === 'ARRIVED']);
  // ---- Installments: one payment at a time ----
  await O({ action: 'sell', season: SA, saleId: 'IN1', location: 'ev_rome', bookId: book, legs: [{ type: 'Cash', cur: 'EUR', amt: 30 }], dueamt: 90, duecur: 'EUR' });
  const sale = async id => ((await O({ action: 'getState', season: SA })).state.sales || []).find(x => x.saleId === id) || {};
  r = await O({ season: SA, action: 'instPay', saleId: 'IN1', amt: 40, cur: 'EUR', payType: 'Cash' });
  let s1 = await sale('IN1');
  t.push(['a payment of 40 leaves 50 owed (' + (r.error || 'ok') + ')', r.ok && r.result.left === 50 && Number(s1.dueamt) === 50 && !s1.paid]);
  r = await O({ season: SA, action: 'instPay', saleId: 'IN1', amt: 60, cur: 'EUR', payType: 'Cash' });
  t.push(['more than is owed is refused (' + (r.error || '') + ')', !r.ok && /more than is owed/.test(r.error)]);
  r = await O({ season: SA, action: 'instPay', saleId: 'IN1', amt: 50, cur: 'EUR', payType: 'UPI' });
  s1 = await sale('IN1');
  t.push(['the last 50 pays it off', r.ok && !!s1.paid && !Number(s1.dueamt)]);
  await O({ action: 'sell', season: SA, saleId: 'IN2', location: 'ev_rome', bookId: book, legs: [{ type: 'Pending', cur: 'EUR', amt: 100 }], pending: true });
  r = await O({ season: SA, action: 'instPay', saleId: 'IN2', amt: 25, cur: 'EUR', payType: 'Cash' });
  const s2 = await sale('IN2');
  t.push(['nothing paid yet, then 25: part paid, 75 owed (' + (r.error || 'ok') + ')', r.ok && !s2.pending && Number(s2.dueamt) === 75 && Number(s2.p1amt) === 25 && s2.p1type === 'Cash']);
  // ---- Low stock: a dismissed title comes back once restocked ----
  const HQW = (S.regions || []).find(x => x.regionId === 'rg_hq') ? 'wh_hq' : 'wh_hq';
  r = await O({ action: 'adjustStockBulk', location: 'wh_hq', items: [{ bookId: book, delta: 100 }], override: true, season: 'HQ' });
  await ask({ action: 'mailTake', secret: 'sh', max: 50 });
  await O({ action: 'setMyPref', key: 'lowOff', value: { [book]: 'crit' } });
  let me = (await O({ action: 'notices' })).result || {};
  t.push(['dismissed: listed under Dismissed', (me.lowOff || []).some(x => x.id === book)]);
  await O({ action: 'adjustStockBulk', location: 'wh_hq', items: [{ bookId: book, delta: 300 }], override: true, season: 'HQ' });
  await ask({ action: 'mailTake', secret: 'sh', max: 50 });
  me = (await O({ action: 'getState' }));
  const prefs = ((await O({ action: 'me' })).result || {}).prefs || {};
  t.push(['restocked above both lines: the dismissal is gone, so the next fall alerts again', !(prefs.lowOff || {})[book]]);
  // ---- Pre-order sheet fed from the back ----
  r = await ask({ action: 'poSheetFeed', secret: 'nope', sheetId: 'x', rows: [] });
  t.push(['the feed needs the shared secret', !r.ok]);
  r = await ask({ action: 'poSheetFeed', secret: 'sh', sheetId: '127x05oEh2nvcPjD9mheAhlIbAjy5_Fu7HqP3OcBI2gg', header: ['Timestamp', 'Name'], rows: [['1/1/2027', 'A']], iso: [''], rowNums: [2] });
  t.push(['on live, with no sheet connected, the rows are only kept (' + (r.error || 'ok') + ')', r.ok && r.result.connected === false]);
  const bad = t.filter(x => !x[1]);
  t.forEach(x => console.log((x[1] ? '  ✓ ' : '  ✗ ') + x[0]));
  console.log(bad.length ? bad.length + ' FAILED' : 'b464: all ' + t.length + ' passed');
  process.exit(bad.length ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
