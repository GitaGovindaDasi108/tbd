/* b568 (Gita, 23 Dec 2026): "If I give someone two roles at a place, it needs to give them effortless and seamless
   access to all the permissions in the combined roles." Two roles whose places overlap work together, each within its
   own reach. Since b632 (b625 in practice before) roles at places apart work together too, with nothing to choose. */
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
  const t = [], ok = (n, v, why) => t.push([n, !!v, why]);
  const ask = async p => JSON.parse(await srv.request({ postData: { contents: JSON.stringify(p) } }));
  const as = email => { const tok = 't_' + email.split('@')[0];
    sql('INSERT OR REPLACE INTO session (token, email, exp, made) VALUES (?, ?, ?, ?)', tok, email, Date.now() + 864e5, Date.now());
    return p => ask(Object.assign({ s: tok }, p)); };
  const O = as('owner@example.com');
  const SA = (await O({ action: 'getState' })).state.activeSeason;
  for (const [r, n] of [['it', 'Italy'], ['fr', 'France']]) await O({ action: 'createRegion', season: SA, regionId: 'rg_' + r, whLoc: 'wh_' + r, name: n, currencies: 'EUR' });
  for (const [e, n, r] of [['ev_r', 'Rome', 'rg_it'], ['ev_m', 'Milan', 'rg_it'], ['ev_p', 'Paris', 'rg_fr']]) await O({ action: 'createEvent', season: SA, eventId: e, name: n, regionId: r });
  for (const l of ['wh_it', 'wh_fr', 'ev_r', 'ev_m', 'ev_p']) await O({ action: 'setStockBulk', season: SA, location: l, items: [{ bookId: 'sr_en', qty: 50 }], override: true });
  const legs = [{ type: 'Cash', cur: 'EUR', amt: 20 }];
  let n = 0; const sale = (who, loc) => who({ action: 'sell', season: SA, saleId: 'C' + (++n), location: loc, bookId: 'sr_en', legs });
  const move = (who, from, to) => who({ action: 'transferMulti', season: SA, moves: [{ from, to, bookId: 'sr_en', qty: 1 }] });
  await sale(O, 'ev_r'); await sale(O, 'ev_m'); await sale(O, 'ev_p');
  const give = async (name, ...roles) => { const email = name + '@example.com';
    for (const [role, placeId] of roles) { const r = await O({ action: 'peopleAdd', email, name, role, placeId: placeId || '' }); if (!r.ok) throw new Error(name + ' ' + role + ': ' + r.error); }
    const f = as(email); f.state = async (x) => { const r = await f(Object.assign({ action: 'getState', season: SA }, x)); if (!r.ok) throw new Error(name + ': ' + r.error); return r.state; };
    f.me = async () => (await f({ action: 'me' })).result; return f; };
  const locs = s => [...new Set((s.sales || []).map(x => x.location))].sort().join();
  const ids = (l, k) => (l || []).map(x => x[k]).sort().join();

  // Seller at Rome + Inventory for Italy.
  const a = await give('anna', ['S', 'ev_r'], ['IN', 'rg_it']);
  let s = await a.state(), r;
  ok('Seller at Rome + Inventory in Italy: both roles sent, nothing to pick', (s.combo || []).map(c => c.as).join() === 'S,IN', JSON.stringify(s.combo));
  ok('…sees Italy and its events, not France', ids(s.regions, 'regionId') === 'rg_it' && ids(s.events, 'eventId') === 'ev_m,ev_r');
  ok('…sees the sales at Rome only (where they sell)', locs(s) === 'ev_r', locs(s));
  ok('…and the shelf of the warehouse and every event in Italy', ['wh_it', 'ev_r', 'ev_m'].every(l => s.inventory.some(i => i.location === l)) && !s.inventory.some(i => i.location === 'ev_p'));
  ok('…books in one copy each (nothing doubled)', s.inventory.length === new Set(s.inventory.map(i => i.location + i.bookId)).size);
  r = await sale(a, 'ev_r'); ok('…sells at Rome', r.ok, r.error);
  r = await a({ action: 'deleteSale', season: SA, saleId: 'C' + n }); ok('…deletes their own sale', r.ok, r.error);
  r = await a({ action: 'deleteSale', season: SA, saleId: 'C1' }); ok('…not someone else’s', !r.ok);
  r = await sale(a, 'ev_m'); ok('…does not sell at Milan (books only there)', !r.ok, r.error);
  r = await move(a, 'wh_it', 'ev_r'); ok('…moves books from the warehouse to Rome', r.ok, r.error);
  r = await move(a, 'wh_it', 'wh_fr'); ok('…not to France', !r.ok);
  r = await a({ action: 'cashMove', season: SA, fromAcct: 'ev_r', toAcct: 'wh_it', cur: 'EUR', amt: 1 }); ok('…neither role tracks cash, so neither do both', !r.ok);
  r = await a({ action: 'setStockBulk', season: SA, location: 'wh_it', items: [{ bookId: 'sr_en', qty: 9 }], override: true }); ok('…nor sets stock', !r.ok);
  r = await a({ action: 'transferMulti', season: SA, wantState: true, moves: [{ from: 'wh_it', to: 'ev_r', bookId: 'sr_en', qty: 1 }] });
  ok('…a save that asks for the new page gets both roles’ page', r.ok && r.state.combo.length === 2 && locs(r.state) === 'ev_r', r.error);
  r = await a({ action: 'undoLast', season: SA }); ok('…↶ works', r.ok, r.error);
  r = await a({ action: 'finData' }); ok('…no Finance', !r.ok);
  let me = await a.me(); ok('…Profile lists them as one group', new Set(me.grants.map(g => g.group)).size === 1, JSON.stringify(me.grants.map(g => g.group)));

  // Event Lead + Inventory, Event Lead + Regional Seller.
  const b = await give('bela', ['IN', 'rg_it'], ['EL', 'ev_m']);
  r = await b({ action: 'cashMove', season: SA, fromAcct: 'ev_m', toAcct: 'BANK_rg_it', cur: 'EUR', amt: 1 }); ok('Event Lead at Milan + Inventory: tracks Milan’s cash', r.ok, r.error);
  r = await b({ action: 'cashMove', season: SA, fromAcct: 'ev_r', toAcct: 'BANK_rg_it', cur: 'EUR', amt: 1 }); ok('…not Rome’s', !r.ok);
  r = await move(b, 'ev_m', 'wh_it'); ok('…and moves Milan’s books back', r.ok, r.error);
  s = await b.state(); ok('…money for Milan only', s.cash.length > 0 && locs(s) === 'ev_m', locs(s));
  const c = await give('caro', ['RS', 'rg_it'], ['EL', 'ev_r']);
  s = await c.state(); ok('Regional Seller + Event Lead at Rome: both events', ids(s.events, 'eventId') === 'ev_m,ev_r');
  r = await sale(c, 'ev_m'); ok('…sells at Milan', r.ok, r.error);
  r = await c({ action: 'deleteSale', season: SA, saleId: 'C1' }); ok('…as Rome’s lead, deletes anyone’s sale at Rome', r.ok, r.error);
  r = await c({ action: 'deleteSale', season: SA, saleId: 'C2' }); ok('…but not at Milan', !r.ok);

  // A higher role holding a lower one: the higher one, whole.
  const d = await give('dev', ['S', 'ev_r'], ['RL', 'rg_it']);
  s = await d.state(); ok('Seller + Regional Lead: the Regional Lead’s page (it holds the Seller’s)', s.role === 'coordinator' && !s.combo && !s.hideMoney && s.lockedRegion === 'rg_it');
  r = await d({ action: 'createEvent', season: SA, eventId: 'ev_n', name: 'Naples', regionId: 'rg_it' }); ok('…adds an event', r.ok, r.error);
  const e = await give('eli', ['EL', 'ev_r'], ['RL', 'rg_it']);
  await a({ action: 'handoverCash', season: SA, id: 'H1', location: 'ev_r', amounts: { EUR: 5 } });
  r = await e({ action: 'handoverAnswer', season: SA, id: 'H1', accept: true }); ok('Event Lead + Regional Lead: still confirms cash handed to “the Event Lead”', r.ok, r.error);
  ok('…and the page knows it', (await e.state()).elEvents.join() === 'ev_r');

  // Regional Lead in Italy + Regional Inventory Lead (the season's books).
  const f = await give('fay', ['RI', 'rg_it'], ['RL', 'rg_it']);
  s = await f.state(); ok('Regional Lead + Regional Inventory Lead: the season’s regions', ids(s.regions, 'regionId') === 'rg_fr,rg_it');
  ok('…Italy’s sales, never France’s', !locs(s).includes('ev_p') && locs(s).includes('ev_m'), locs(s));
  r = await move(f, 'wh_it', 'wh_fr'); ok('…books between regions', r.ok, r.error);
  r = await sale(f, 'ev_r'); ok('…sells in Italy', r.ok, r.error);
  r = await sale(f, 'ev_p'); ok('…not in France', !r.ok);
  r = await f({ action: 'createEvent', season: SA, eventId: 'ev_x', name: 'Lyon', regionId: 'rg_fr' }); ok('…adds no event in France (nor quietly in Italy instead)', !r.ok);

  // Logistics (everywhere) + Seller; Logistics + Regional Lead.
  const g = await give('gopal', ['LL'], ['S', 'ev_r']);
  s = await g.state(); ok('Logistics + Seller at Rome: every place, sales at Rome only', ids(s.regions, 'regionId') === 'rg_fr,rg_it' && locs(s) === 'ev_r', locs(s));
  r = await g({ action: 'setStockBulk', season: SA, location: 'wh_fr', items: [{ bookId: 'sr_en', qty: 40 }], override: true }); ok('…sets stock in France', r.ok, r.error);
  r = await sale(g, 'ev_r'); ok('…sells at Rome', r.ok, r.error);
  r = await sale(g, 'ev_p'); ok('…not at Paris', !r.ok);
  r = await g({ action: 'setSeason', seasonId: 'HQ' }); ok('…opens Global Level, with no money', r.ok && !(r.state.sales || []).length && r.state.combo.map(c => c.as).join() === 'LL', r.error);
  s = await g.state(); ok('…and comes back to the season', ids(s.regions, 'regionId') === 'rg_fr,rg_it' && s.combo.length === 2);
  const h = await give('hari', ['AS'], ['IN', 'rg_it']);
  s = await h.state(); ok('All Sales + Inventory: All Sales’ page', s.allSales === true && !s.combo);

  // Places apart (b625, live since b632): together too, each still within its own reach.
  const i = await give('ira', ['S', 'ev_p'], ['IN', 'rg_it']);
  me = await i.me(); const gs = me.grants.find(x => x.role === 'S'), gi = me.grants.find(x => x.role === 'IN');
  ok('Seller in Paris + Inventory in Italy (places apart): one group', gs.group === gi.group);
  r = await move(i, 'wh_it', 'ev_r'); ok('…moves books in Italy without choosing', r.ok, r.error);
  r = await sale(i, 'ev_p'); ok('…sells at Paris without choosing', r.ok, r.error);
  r = await sale(i, 'ev_r'); ok('…does not sell at Rome', !r.ok);
  r = await move(i, 'wh_fr', 'ev_p'); ok('…does not move books in France', !r.ok);
  for (const g of [gi, gs]) { s = await i.state({ g: g.id }); ok('…a device that had chosen ' + g.role + ' gets both', !!s.combo && s.combo.length === 2 && ids(s.regions, 'regionId').includes('rg_it') && ids(s.events, 'eventId').includes('ev_p'), ids(s.events, 'eventId')); }
  // One of the two ends with its place; the other goes on alone.
  await O({ action: 'cashMoveAll', fromAcct: 'ev_r', toAcct: 'BANK', season: SA }).catch(() => {});   // b605: cash given to Rasika first
  await O({ action: 'closeLocation', kind: 'event', id: 'ev_r', season: SA, counts: {} });
  s = await a.state(); ok('Rome closes: Anna’s Seller role ends, Inventory goes on', s.inventoryOnly === true && !s.combo);

  // Reading twice writes nothing new (Cloudflare's daily limit).
  const count = () => sql('SELECT COUNT(*) + TOTAL(exp) AS n FROM temp')[0].n;
  await b.state(); const w0 = count(); await b.state(); await b.state(); ok('looking again writes nothing', count() === w0);

  let bad = 0;
  t.forEach(([nm, v, why]) => { if (!v) bad++; console.log((v ? '  ok  ' : '  FAIL ') + nm + (v || !why ? '' : ' — ' + why)); });
  console.log(bad ? 'combo568: ' + bad + ' FAILED' : 'combo568: all ' + t.length + ' passed');
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
