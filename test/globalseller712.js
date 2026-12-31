/* b712 (Gita, 30 Dec 2026): the Global Seller role. Sells from the Global warehouse, transfers books anywhere, and sees
   only their own sales and cash: no totals, no Cash Tracker, nobody else's amounts. Live since b720; PRACTICE=1 runs it as practice. */
const path = require('path'), ROOT = path.join(__dirname, '..');
require('child_process').execFileSync(process.execPath, [path.join(ROOT, 'server', 'build.cjs')], { stdio: 'ignore' });
(async () => {
  const quiet = console.log; console.log = () => {};
  const { DatabaseSync } = require('node:sqlite'), { makeServer } = await import(path.join(ROOT, 'server', 'src', 'core.js'));
  const t = [], ok = (n, v, why) => t.push([n, !!v, why]);
  const mk = practice => {
    const db = new DatabaseSync(':memory:'), sql = (s, ...p) => { const st = db.prepare(s); return /^\s*select/i.test(s) ? st.all(...p) : (st.run(...p), []); };
    const srv = makeServer({ exec: sql, timeZone: 'UTC', fetchImpl: async () => { throw new Error('offline'); }, googleClientId: 'c', adminEmails: 'owner@example.com', practice });
    return email => { const tok = 't_' + email.split('@')[0];
      sql('INSERT OR REPLACE INTO session (token, email, exp, made) VALUES (?, ?, ?, ?)', tok, email, Date.now() + 864e5, Date.now());
      return async p => JSON.parse(await srv.request({ postData: { contents: JSON.stringify(Object.assign({ s: tok }, p)) } })); };
  };
  let r; const PR = true;   // b735: at every event and region, live and practice
  const as = mk(process.env.PRACTICE === '1'), O = as('owner@example.com');   // live by default (b720)
  r = await O({ action: 'peopleList' });
  ok('it is offered in People', r.ok && JSON.stringify(r.result.choices).includes('Global Seller'));
  const SA = (await O({ action: 'getState' })).state.activeSeason;
  for (const [i, n] of [['it', 'Italy'], ['fr', 'France']]) await O({ action: 'createRegion', season: SA, regionId: 'rg_' + i, whLoc: 'wh_' + i, name: n, currencies: 'EUR' });
  await O({ action: 'createEvent', season: SA, eventId: 'ev_r', name: 'Rome', regionId: 'rg_it' });
  for (const [l, s] of [['wh_hq', 'HQ'], ['wh_it', SA], ['wh_fr', SA], ['ev_r', SA]]) await O({ action: 'setStockBulk', season: s, location: l, items: [{ bookId: 'sr_en', qty: 50 }], override: true });
  const legs = [{ type: 'Cash', cur: 'EUR', amt: 777 }], sell = (w, id, loc, s, x) => w(Object.assign({ action: 'sell', season: s, saleId: id, location: loc, bookId: 'sr_en', legs }, x));
  for (const [id, l, s] of [['O1', 'wh_hq', 'HQ'], ['O2', 'ev_r', SA]]) { r = await sell(O, id, l, s, { name: 'Secret Buyer' }); if (!r.ok) throw new Error(r.error); }
  await O({ action: 'peopleAdd', email: 'aman@example.com', name: 'Aman', role: 'GS', placeId: '' });
  await O({ action: 'peopleAdd', email: 'both@example.com', name: 'Both', role: 'GS', placeId: '' });
  await O({ action: 'peopleAdd', email: 'both@example.com', name: 'Both', role: 'RS', placeId: 'rg_it' });
  await O({ action: 'peopleAdd', email: 'uni@example.com', name: 'Uni', role: 'U', placeId: '' });
  const A = as('aman@example.com'), B = as('both@example.com'), st = async (w, s) => { const x = await w({ action: 'getState', season: s }); if (!x.ok) throw new Error(x.error); return x.state; };
  let s = await st(A, 'HQ');
  ok('Global: nobody else’s sale is sent', !(s.sales || []).length && !JSON.stringify(s).includes('Secret Buyer') && !JSON.stringify(s).includes('777'));
  ok('Global: how many books were sold still shows', s.soldCounts.wh_hq.sr_en === 1, JSON.stringify(s.soldCounts));
  ok('Global: no totals of every season, no costs, no bank', s.hideMoney && s.hideBank && !(s.everywhere.sales || []).length && !(s.costs || []).length);
  r = await sell(A, 'A1', 'wh_hq', 'HQ'); ok('sells from the Global warehouse', r.ok, r.error);
  r = await sell(A, 'A2', 'wh_hq', 'HQ', { legs: [], pending: true, name: 'Later', dueAmt: 5, dueCur: 'EUR' }); ok('…and with payment to come', r.ok, r.error);
  s = await st(A, 'HQ');
  ok('sees the sales they made, and only those', s.sales.map(x => x.saleId).sort().join() === 'A1,A2', s.sales.map(x => x.saleId).join());
  ok('stock went down by both', s.inventory.find(i => i.location === 'wh_hq' && i.bookId === 'sr_en').qty === 47);
  r = await B({ action: 'getState', season: 'HQ' }); ok('another Global Seller does not see them (no shared copy)', r.ok && !r.state.sales.length);
  for (const a of [{ action: 'deleteSale', saleId: 'O1' }, { action: 'editSale', saleId: 'O1', legs }, { action: 'settle', saleId: 'O1', legs }, { action: 'giveChange', saleId: 'O1' }])
    { r = await A(Object.assign({ season: 'HQ' }, a)); ok(a.action + ' on someone else’s sale is refused', !r.ok, JSON.stringify(r).slice(0, 120)); }
  r = await A({ action: 'deleteSale', season: 'HQ', saleId: 'A2' }); ok('deletes their own', r.ok, r.error);
  const move = (from, to, x) => A({ action: 'transferMulti', season: x || 'HQ', moves: [{ from, to, bookId: 'sr_en', qty: 1 }] });
  for (const [f, to, x] of [['wh_hq', 'wh_it'], ['wh_it', 'wh_fr', SA], ['wh_fr', 'ev_r', SA], ['ev_r', 'wh_hq', SA]]) { r = await move(f, to, x); ok('moves books ' + f + ' to ' + to, r.ok, r.error); }
  r = await A({ action: 'sendShipment', season: 'HQ', shipId: 'sh_1', fromRegion: 'rg_hq', fromLoc: 'wh_hq', toRegion: 'rg_fr', toLoc: 'wh_fr', items: [{ bookId: 'sr_en', qty: 2 }] }); ok('sends books in transit', r.ok, r.error);
  r = await sell(A, 'A3', 'ev_r', SA); ok(PR ? 'sells at an event' : 'does not sell at an event', !!r.ok === PR, r.error);
  if (PR) {
    s = await st(A, SA); const gs = s.combo.find(c => c.as === 'GS');
    ok('…sees only their own sale there', s.sales.map(x => x.saleId).join() === 'A3' && !JSON.stringify(s).includes('Secret Buyer'), s.sales.map(x => x.saleId).join());
    ok('…the app offers selling at every event and region', gs && ['ev_r', 'wh_it', 'wh_fr'].every(e => gs.events.includes(e)), JSON.stringify(gs));
    r = await B({ action: 'getState', season: SA }); ok('…Universal and the Regional Seller there see it', r.state.sales.some(x => x.saleId === 'A3') && (await st(O, SA)).sales.some(x => x.saleId === 'A3'));
    for (const a of [{ action: 'deleteSale', saleId: 'O2' }, { action: 'editSale', saleId: 'O2', legs }, { action: 'settle', saleId: 'O2', legs }, { action: 'markDelivered', saleId: 'O2' }, { action: 'editSaleNotes', saleId: 'O2', name: 'x' }])
      { r = await A(Object.assign({ season: SA }, a)); ok(a.action + ' on someone else’s sale at an event is refused', !r.ok, JSON.stringify(r).slice(0, 120)); }
    await O({ action: 'peopleAdd', email: 'lead@example.com', name: 'Lead', role: 'EL', placeId: 'ev_r' });
    const l = (await A({ action: 'me' })).result.grants[0].leads; ok('…its Event Lead can take their cash', l.some(x => x.email === 'lead@example.com' && x.eventId === 'ev_r'), JSON.stringify(l));
    r = await A({ action: 'handoverCash', season: SA, id: 'H9', location: 'ev_r', toId: 'lead@example.com', toName: 'Lead', amounts: { EUR: 777 } }); ok('…cash handed to them', r.ok, r.error);
    r = await as('lead@example.com')({ action: 'handoverAnswer', season: SA, id: 'H9', accept: true }); ok('…and confirmed', r.ok, r.error);
    r = await A({ action: 'cashMove', season: SA, fromAcct: 'ev_r', toAcct: 'BANK', cur: 'EUR', amt: 1 }); ok('…no cash moved in the Cash Tracker', !r.ok);
    r = await A({ action: 'deleteSale', season: SA, saleId: 'A3' }); ok('…deletes their own there', r.ok, r.error);
    r = await A({ action: 'undoLast', season: SA }); ok('…and ↶ brings it back', r.ok, r.error); await A({ action: 'deleteSale', season: SA, saleId: 'A3' });
  }
  r = await sell(A, 'A4', 'wh_it', SA); ok('…and at a region’s warehouse', r.ok, r.error);
  r = await O({ action: 'sell', season: SA, saleId: 'OP', location: 'wh_it', bookId: 'sr_en', isPreorder: true, name: 'Secret Buyer', legs }); if (!r.ok) throw new Error(r.error);
  s = await st(A, SA); ok('…told how many copies are held for others’ pre-orders, and nothing more', s.heldOthers.wh_it.sr_en === 1 && !JSON.stringify(s).includes('Secret'), JSON.stringify(s.heldOthers));
  ok('…only their own sale there', s.sales.map(x => x.saleId).join() === 'A4', s.sales.map(x => x.saleId).join());
  r = await A({ action: 'deleteSale', season: SA, saleId: 'A4' }); ok('…and deletes it', r.ok, r.error); await O({ action: 'deleteSale', season: SA, saleId: 'OP' });
  s = await st(A, SA);
  ok('a season: no sales at all, its books are there', !s.sales.length && s.inventory.some(i => i.location === 'wh_fr') && !JSON.stringify(Object.assign({}, s, { handovers: (s.handovers || []).filter(h => h.id !== 'H9'), cash: (s.cash || []).filter(c => c.ofId !== 'aman@example.com' && c.byId !== 'aman@example.com') })).includes('777'), Object.keys(s).filter(k => JSON.stringify(s[k]).includes('777')).join());
  for (const a of ['finData', 'cashTracker', 'netSales']) { r = await A({ action: a, season: 'HQ' }); ok(a + ' is refused', !r.ok, JSON.stringify(r).slice(0, 100)); }
  r = await A({ action: 'cashMove', season: 'HQ', fromAcct: 'wh_hq', toAcct: 'BANK', cur: 'EUR', amt: 1 }); ok('moves no cash in the Cash Tracker', !r.ok);
  r = await A({ action: 'activityList', season: 'HQ' }); ok('the Activity Log shows no amounts', !JSON.stringify(r).includes('777') && !JSON.stringify(r).includes('Secret'), JSON.stringify(r).slice(0, 200));
  r = await A({ action: 'notices' }); ok('nor do the notifications', !JSON.stringify(r).includes('777') && !JSON.stringify(r).includes('Secret'));
  const me = (await A({ action: 'me' })).result, leads = me.grants[0].leads.map(l => l.email).sort().join();
  ok('hands cash to the owner or Universal', leads === (PR ? 'lead@example.com,' : '') + 'owner@example.com,uni@example.com', leads);
  r = await A({ action: 'handoverCash', season: 'HQ', id: 'H1', location: 'wh_hq', toId: 'uni@example.com', toName: 'Uni', amounts: { EUR: 777 } }); ok('hands their cash over', r.ok, r.error);
  s = await st(A, 'HQ'); ok('…and sees it waiting', (s.handovers || []).length === 1);
  r = await as('uni@example.com')({ action: 'handoverAnswer', season: 'HQ', id: 'H1', accept: true }); ok('…and Universal confirms it', r.ok, r.error);
  s = await st(B, SA); ok('with Regional Seller in Italy: Rome’s sales as a Regional Seller has them', s.sales.map(x => x.saleId).join() === 'O2');
  r = await sell(B, 'B1', 'ev_r', SA); ok('…sells at Rome', r.ok, r.error);
  r = await sell(B, 'B2', 'wh_hq', 'HQ'); ok('…and from the Global warehouse', r.ok, r.error);
  r = await O({ action: 'undoLast', season: 'HQ' }); ok('Undo still answers', r.ok || !!r.error);
  s = await st(O, 'HQ'); ok('Universal still sees every sale there', ['A1', 'B2', 'O1'].every(i => s.sales.some(x => x.saleId === i)), s.sales.map(x => x.saleId).join());
  console.log = quiet; let bad = 0;
  t.forEach(([n, v, w]) => { if (!v) bad++; console.log((v ? 'ok   ' : 'FAIL ') + n + (v ? '' : '  [' + w + ']')); });
  console.log(`${t.length - bad}/${t.length}`); process.exit(bad ? 1 : 0);
})().catch(e => { console.error('STOPPED', e); process.exit(1); });
