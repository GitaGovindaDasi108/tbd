/* b360 Inventory role (Gita chose on a card: a new role, given per region).
   "Inventory team can enter the books to be transferred back to the warehouse.
   In fact, they won't be able to see the money." */
const path = require('path');
const ROOT = path.join(__dirname, '..');
require('child_process').execFileSync(process.execPath, [path.join(ROOT, 'server', 'build.cjs')], { stdio: 'ignore' });

(async () => {
  const quiet = console.log; console.log = () => {};
  const { DatabaseSync } = require('node:sqlite');
  const db = new DatabaseSync(':memory:');
  const sql = (s, ...p) => { const st = db.prepare(s); return /^\s*select/i.test(s) ? st.all(...p) : (st.run(...p), []); };
  const { makeServer } = await import(path.join(ROOT, 'server', 'src', 'core.js'));
  const srv = makeServer({ exec: sql, timeZone: 'UTC', fetchImpl: async () => { throw new Error('offline'); },
    googleClientId: 'c', adminEmails: 'owner@example.com' });
  console.log = quiet;
  const session = (tok, email) => sql('INSERT INTO session (token, email, exp, made) VALUES (?, ?, ?, ?)', tok, email, Date.now() + 864e5, Date.now());
  const ask = async p => JSON.parse(await srv.request({ postData: { contents: JSON.stringify(p) } }));
  session('own', 'owner@example.com'); session('inv', 'ivan@example.com'); session('rl', 'rita@example.com');
  const O = p => ask(Object.assign({ s: 'own' }, p)), I = p => ask(Object.assign({ s: 'inv' }, p)), R = p => ask(Object.assign({ s: 'rl' }, p));
  const t = [];

  const SA = (await O({ action: 'getState' })).state.activeSeason;
  await O({ action: 'createRegion', season: SA, regionId: 'rg_md', whLoc: 'wh_md', name: 'Madurai', currencies: 'INR' });
  await O({ action: 'createRegion', season: SA, regionId: 'rg_ch', whLoc: 'wh_ch', name: 'Chennai', currencies: 'INR' });
  await O({ action: 'createEvent', season: SA, regionId: 'rg_md', eventId: 'ev_mb', name: 'Mantra Beats' });
  await O({ action: 'setStockBulk', season: SA, location: 'wh_md', items: [{ bookId: 'sr_en', qty: 10 }], override: true });
  await O({ action: 'transferMulti', season: SA, moves: [{ from: 'wh_md', to: 'ev_mb', bookId: 'sr_en', qty: 6 }] });
  await O({ action: 'sell', season: SA, saleId: 'S1', location: 'ev_mb', bookId: 'sr_en', legs: [{ type: 'Cash', cur: 'INR', amt: 2500 }] });
  await O({ action: 'reconPay', season: SA, location: 'ev_mb', items: [{ id: 'Rpay0000001', ptype: 'Cash', cur: 'INR', expected: 2500, counted: 2400 }] });

  await O({ action: 'peopleAdd', email: 'rita@example.com', name: 'Rita', role: 'RL', placeId: 'rg_md' });
  const choices = (await R({ action: 'peopleList' })).result.choices || [];
  t.push(['a Regional Lead can give "Inventory" for their region', choices.some(c => c.role === 'IN' && c.name === 'Inventory' && c.places.some(p => p.id === 'rg_md'))]);
  const add = await R({ action: 'peopleAdd', email: 'ivan@example.com', name: 'Ivan', role: 'IN', placeId: 'rg_md' });
  t.push(['…and it is given', add.ok]);
  const me = (await I({ action: 'me' })).result;
  t.push(['Inventory is a usable role', me.grants.some(g => g.role === 'IN' && g.usable)]);

  const st = (await I({ action: 'getState', season: SA })).state || {};
  t.push(['sees its region only, marked books-only', st.inventoryOnly === true && st.hideMoney === true && st.regions.length === 1 && st.regions[0].regionId === 'rg_md']);
  t.push(['…its books (6 sent, 1 sold: 5 at the event)', (st.inventory || []).some(i => i.location === 'ev_mb' && Number(i.qty) === 5)]);
  t.push(['…and never the money: no sales, cash, change or money counts', !(st.sales || []).length && !(st.cash || []).length && !(st.change || []).length && !(st.recon || []).some(r => r.kind === 'pay')]);
  const sell = await I({ action: 'sell', season: SA, saleId: 'S2', location: 'ev_mb', bookId: 'sr_en', legs: [{ type: 'Cash', cur: 'INR', amt: 2500 }] });
  t.push(['cannot sell', !sell.ok && /books only/.test(sell.error)]);
  const pay = await I({ action: 'reconPay', season: SA, location: 'ev_mb', items: [{ ptype: 'Cash', cur: 'INR', expected: 0, counted: 1 }] });
  t.push(['cannot count the money', !pay.ok]);
  const cash = await I({ action: 'cashMove', season: SA, fromAcct: 'ev_mb', toAcct: 'wh_md', cur: 'INR', amt: 1 });
  t.push(['cannot move cash', !cash.ok]);
  const cc = await I({ action: 'closeCount', season: SA, location: 'ev_mb', dest: 'wh_md', counts: { sr_en: 4 }, ids: { sr_en: 'Rbook000001' } });
  t.push(['counts the books at close and forwards them to the warehouse', cc.ok]);
  const st2 = (await O({ action: 'getState', season: SA })).state;
  const q = (l) => Number(((st2.inventory || []).find(i => i.location === l && i.bookId === 'sr_en') || {}).qty || 0);
  t.push(['…4 arrive at the warehouse, the 1 short stays to reconcile', q('wh_md') === 8 && q('ev_mb') === 1]);
  const lead = await I({ action: 'reconFix', season: SA, location: 'ev_mb', id: 'Rbook000001', fix: { type: 'lead' } });
  t.push(['passes a book gap to the Regional Lead', lead.ok]);
  const gift = await I({ action: 'reconFix', season: SA, location: 'ev_mb', id: 'Rpay0000001', fix: { type: 'note', text: 'x' } });
  t.push(['…but cannot answer a money gap', !gift.ok]);
  const note = await I({ action: 'reconNote', season: SA, location: 'ev_mb', text: 'box 3 was wet' });
  const flg = await I({ action: 'reconNote', season: SA, location: 'ev_mb', flag: true });
  t.push(['b566: Inventory may not flag a reconciliation (' + flg.error + ')', !flg.ok && /do not flag/.test(flg.error || '')]);
  const st3 = (await I({ action: 'getState', season: SA })).state || {};
  t.push(['b569: the Reconcile notes are only for the owner: not written, not seen (' + note.error + ')', !note.ok && /only for the app/.test(note.error || '') && !(st3.recon || []).some(r => r.note)]);
  const xf = await I({ action: 'transferMulti', season: SA, moves: [{ from: 'wh_md', to: 'wh_ch', bookId: 'sr_en', qty: 1 }] });
  t.push(['cannot move books to another region', !xf.ok]);
  const fin = await I({ action: 'finData' });
  t.push(['no Finance portal', !fin.ok]);
  const pg = (await O({ action: 'permGet' })).result;
  t.push(['Permissions has an Inventory column (stock yes, money no)', pg.roles.indexOf('IN') >= 0 && pg.names.IN === 'Inventory'
    && pg.defaults.closing_counts.IN === 'y' && pg.defaults.cash_tracker.IN === 'n' && pg.defaults.sell_books_take_pre_orders_r.IN === 'n']);

  t.forEach(([n, ok]) => quiet((ok ? 'PASS ' : 'FAIL ') + n));
  const bad = t.filter(x => !x[1]).length;
  quiet(bad ? bad + ' FAILED' : 'All clear.');
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
