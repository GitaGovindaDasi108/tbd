/* node test/b647.js
   b647 (Gita, 27 Dec 2026, 9:14 PM IST: "The sale should be counted at the location where it was sold."): a spreadsheet
   pre-order delivered at an event is that event's sale and the deliverer's, dated when delivered; ↶ ↷ take it back whole;
   the spreadsheet can still change or un-deliver it. The real server (server/src/core.js) on Node's own SQLite. */
const path = require('path'), ROOT = path.join(__dirname, '..');
require('child_process').execFileSync(process.execPath, [path.join(ROOT, 'server', 'build.cjs')], { stdio: 'ignore' });
(async () => {
  const log = console.log; console.log = () => {};
  const { DatabaseSync } = require('node:sqlite'), { makeServer } = await import(path.join(ROOT, 'server', 'src', 'core.js'));
  const t = [], ck = (n, ok, why) => t.push([n + (ok ? '' : ' ' + JSON.stringify(why)), !!ok]);
  const db = new DatabaseSync(':memory:'), exec = (s, ...p) => { const st = db.prepare(s); return /^\s*select/i.test(s) ? st.all(...p) : (st.run(...p), []); };
  const srv = makeServer({ exec, timeZone: 'UTC', fetchImpl: async () => { throw new Error('offline'); }, googleClientId: 'c', adminEmails: 'owner@example.com' });
  const as = async (w, p) => { exec('INSERT OR REPLACE INTO session (token, email, exp, made) VALUES (?, ?, ?, ?)', 'T-' + w, w + '@example.com', Date.now() + 864e5, Date.now());
    return JSON.parse(await srv.request({ postData: { contents: JSON.stringify(Object.assign({ s: 'T-' + w }, p)) } })); };
  const st0 = (await as('owner', { action: 'getState' })).state, SA = st0.activeSeason, B = st0.books[0].id;
  const O = async (p, w) => { const r = await as(w || 'owner', Object.assign({ season: SA }, p)); if (!r.ok) throw new Error(p.action + ': ' + r.error); return r; };
  const state = async () => (await O({ action: 'getState' })).state;
  await O({ action: 'setMyName', name: 'Gita' });
  for (const [id, wh, name] of [['rg_d', 'wh_d', 'Delhi'], ['rg_m', 'wh_m', 'Mumbai']]) await O({ action: 'createRegion', regionId: id, whLoc: wh, name, currencies: 'INR' });
  for (const [id, name] of [['ev_r', 'Rohini'], ['ev_n', 'Noida']]) await O({ action: 'createEvent', eventId: id, name, regionId: 'rg_d' });
  for (const [w, role, pl] of [['lead', 'RL', 'rg_d'], ['sel', 'S', 'ev_r']]) await O({ action: 'peopleAdd', email: w + '@example.com', name: w === 'sel' ? 'Sita' : 'Rita', role, placeId: pl });
  for (const l of ['ev_r', 'ev_n', 'wh_d']) await O({ action: 'adjustStockBulk', location: l, items: [{ bookId: B, delta: 20 }], override: true, movePrefix: 'M' + l });
  const KEY = (await O({ action: 'poSheetSet', seasonId: SA, bookId: B, url: 'https://docs.google.com/spreadsheets/d/127x05oEh2nvcPjD9mheAhlIbAjy5_Fu7HqP3OcBI2gg/edit', title: 'Pre-orders' })).result.key;
  const header = ['Timestamp', 'Your Legal Name', 'Your Email', 'Your Phone number', 'Number of books', 'I will pick up the book in this city', 'payment', 'Book Handed over', 'Remarks'];
  const rows = ['Ann', 'Bala', 'Chitra', 'Dev', 'Esha', 'Fay', 'Gopal'].map((n, i) => [`12/${i + 1}/2026 10:00:00`, n, n + '@x.com', '1', n === 'Bala' ? '3' : '1', 'Delhi', 'No', 'No', '']);
  const sync = async () => { const r = JSON.parse(await srv.request({ postData: { contents: JSON.stringify({ action: 'poSheetSync', key: KEY, header, rows }) } })); if (!r.ok) throw new Error(r.error); return r; };
  await sync();
  const legs = async n => (await state()).sales.filter(s => s.name === n), item = async n => (await state()).poSheet.items.find(x => x.name === n);
  const qty = async l => ((await state()).inventory.find(i => i.location === l && i.bookId === B) || {}).qty;
  const id = async n => (await legs(n))[0].saleId, today = x => Math.abs(new Date(x.ts) - Date.now()) < 6e4;
  const core = x => JSON.stringify([x.location, x.type, x.ts, x.soldBy, x.soldById, x.delivered, x.pending]);

  const a0 = (await legs('Ann'))[0], q0 = await qty('ev_r');
  await O({ action: 'markDelivered', saleId: a0.saleId, fromStock: true, fromLoc: 'ev_r', soldAt: 'ev_r', payType: 'Cash' }, 'sel');
  let x = (await legs('Ann'))[0];
  ck('delivered at Rohini by a Seller: Rohini\'s sale, theirs, dated now, cash', x.location === 'ev_r' && x.soldBy === 'Sita' && x.soldById === 'sel@example.com' && today(x) && x.p1type === 'Cash' && x.paid, x);
  ck('one book off Rohini\'s shelf', await qty('ev_r') === q0 - 1);
  let it = await item('Ann'); ck('the pre-order list still says Delhi, handed over', it.city === 'Delhi' && it.loc === 'wh_d' && it.handed === 1 && it.at[a0.saleId] === 'ev_r', it);
  const sent = (await as('sel', { action: 'getState' })).state; ck('the Seller is sent it as their own event\'s sale', sent.sales.some(s => s.saleId === a0.saleId && s.location === 'ev_r'));

  await O({ action: 'undoLast' }, 'sel'); x = (await legs('Ann'))[0];
  ck('↶ puts it back at Delhi, waiting, as it was', core(x) === core(a0) && await qty('ev_r') === q0, x);
  await O({ action: 'redoLast' }, 'sel'); x = (await legs('Ann'))[0];
  ck('↷ delivers it at Rohini again', x.location === 'ev_r' && x.type === 'SALE' && x.soldBy === 'Sita' && await qty('ev_r') === q0 - 1, x);

  const b = (await legs('Bala'));
  await O({ action: 'markDeliveredBundle', bundle: b[0].bundle, fromStock: true, fromLoc: 'wh_d', soldAt: 'ev_r' });
  let l = await legs('Bala'); ck('three copies off the warehouse shelf, delivered while at Rohini: all three Rohini\'s, not paid yet', l.length === 3 && l.every(s => s.location === 'ev_r' && s.soldBy === 'Gita' && s.pending), l);
  await O({ action: 'markPaidBundle', bundle: b[0].bundle, payType: 'Cash' }, 'sel'); ck('the Seller there can mark it paid', (await legs('Bala')).every(s => s.paid));

  await O({ action: 'markDelivered', saleId: await id('Chitra'), fromStock: true, fromLoc: 'ev_n' }, 'lead'); x = (await legs('Chitra'))[0];
  ck('delivered from the region\'s page off Noida\'s shelf: Noida\'s sale', x.location === 'ev_n' && x.soldBy === 'Rita', x);
  await O({ action: 'markDelivered', saleId: await id('Dev'), fromStock: true, fromLoc: 'wh_d' }, 'lead'); x = (await legs('Dev'))[0];
  ck('delivered at the warehouse: Delhi\'s, the deliverer\'s, dated now', x.location === 'wh_d' && x.soldBy === 'Rita' && today(x), x);
  const no = await as('sel', { action: 'markDelivered', season: SA, saleId: await id('Esha'), fromStock: false, soldAt: 'ev_n' });
  ck('a Seller cannot count one at another event', !no.ok && (await legs('Esha'))[0].type === 'PREORDER', no);

  // The spreadsheet afterwards
  const n0 = (await legs('Ann'))[0]; rows[0][5] = 'Mumbai'; await sync();
  ck('its city changed in the sheet: the sale stays at Rohini', core((await legs('Ann'))[0]) === core(n0));
  rows[4][5] = 'Mumbai'; await sync(); ck('one still waiting moves to its new city', (await legs('Esha'))[0].location === 'wh_m');
  rows[5][7] = 'yes'; await sync(); x = (await legs('Fay'))[0];
  ck('handed over in the sheet itself: Delhi\'s and undated by anyone, as before', x.location === 'wh_d' && x.type === 'SALE' && x.soldBy === 'Pre-order sheet' && !today(x), x);
  rows[2][7] = 'yes'; await sync(); rows[2][7] = 'No'; const qn = await qty('ev_n'); await sync(); x = (await legs('Chitra'))[0];
  ck('un-delivered in the sheet: back at Delhi, its order date, the book back at Noida', x.location === 'wh_d' && x.type === 'PREORDER' && x.soldBy === 'Pre-order sheet' && new Date(x.ts).getUTCDate() === 3 && await qty('ev_n') === qn + 1, x);

  await O({ action: 'sell', saleId: 'ord1', location: 'wh_d', isPreorder: true, bookId: B, name: 'Hari', pending: true, legs: [{ type: 'Pending', cur: 'INR', amt: 100 }] });
  const h = (await legs('Hari'))[0];
  if (h && h.type === 'PREORDER') { await O({ action: 'markDelivered', saleId: 'ord1', fromStock: true, fromLoc: 'ev_r', soldAt: 'ev_r' }); x = (await legs('Hari'))[0]; ck('an ordinary pre-order stays where it was taken', x.location === 'wh_d' && x.soldBy === h.soldBy && x.ts === h.ts, x); }
  else ck('ordinary pre-order made', false, h);
  console.log = log; t.forEach(([n, ok]) => console.log((ok ? 'ok   ' : 'FAIL ') + n));
  const f = t.filter(y => !y[1]).length; console.log(`${t.length - f} of ${t.length}`); process.exit(f ? 1 : 0);
})().catch(e => { process.stderr.write(e.stack + '\n'); process.exit(1); });
