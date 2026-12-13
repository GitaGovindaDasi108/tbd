/* b398 (Gita, 13 Dec): Transfer Sales can move a region's warehouse sales to
   another region's warehouse in the same season (for a region with no events),
   and the Activity Log undoes it. */
const m = require(__dirname + '/mini.js');
m.init();
const t = [];
let st = m.call({ action: 'getState' }).state;
const SA = st.activeSeason, A = st.regions[0], B0 = st.books[0].id;
const S = p => m.call(Object.assign({ season: SA }, p));
S({ action: 'createRegion', regionId: 'rg_to', whLoc: 'wh_to', name: 'Mayapur', currencies: 'INR,USD' });
S({ action: 'setStockBulk', location: A.whLoc, items: [{ bookId: B0, qty: 10 }], override: true });
S({ action: 'sell', saleId: 'w1', location: A.whLoc, bookId: B0, legs: [{ type: 'Cash', cur: 'INR', amt: 500 }] });
S({ action: 'sell', saleId: 'w2', location: A.whLoc, bookId: B0, qty: 2, legs: [{ type: 'Cash', cur: 'INR', amt: 1000 }] });
const qty = (s, loc) => { const r = (s.inventory || []).find(i => i.location === loc && i.bookId === B0); return r ? Number(r.qty) : 0; };
const before = qty(S({ action: 'getState' }).state, A.whLoc);
let r = S({ action: 'moveWhSales', regionId: A.regionId, toRegion: 'rg_to', moveId: 'wm_r1' });
st = S({ action: 'getState' }).state;
t.push(['the sales go to Mayapur\'s warehouse', r.ok && st.sales.filter(x => x.location === 'wh_to').length === 2 && !st.sales.some(x => x.location === A.whLoc)]);
t.push(['…the first warehouse keeps its count (' + before + ' → ' + qty(st, A.whLoc) + ')', qty(st, A.whLoc) === before]);
t.push(['…the books show as sent to Mayapur and sold there', qty(st, 'wh_to') === 0 && (st.stockMoves || []).some(x => x.fromLoc === A.whLoc && x.toLoc === 'wh_to' && Number(x.qty) > 0)]);
t.push(['…and no event is made', !(st.events || []).some(e => e.regionId === A.regionId && e.name === "Mayapur's warehouse")]);
t.push(['a region in another season, or itself, is refused', !S({ action: 'moveWhSales', regionId: 'rg_to', toRegion: 'rg_to', moveId: 'wm_r2' }).ok]);
const act = (S({ action: 'activity' }).result || {});
const row = (act.rows || act || []).find(x => /Moved 2 sales from .*'s warehouse to Mayapur's warehouse/.test(x.text || ''));
t.push(['the Activity Log says it', !!row]);
if (row) {
  const u = S({ action: 'undoActivity', id: row.id });
  st = S({ action: 'getState' }).state;
  t.push(['undo puts the sales back', u.ok && st.sales.filter(x => x.location === A.whLoc).length === 2 && qty(st, A.whLoc) === before && !(st.stockMoves || []).some(x => x.toLoc === 'wh_to')]);
}
// Cross over: an event in another region of the season.
S({ action: 'createEvent', eventId: 'ev_mp', name: 'Parikrama', regionId: 'rg_to' });
r = S({ action: 'moveWhSales', regionId: A.regionId, eventId: 'ev_mp', moveId: 'wm_r3' });
st = S({ action: 'getState' }).state;
t.push(['…or to an event in another region (Parikrama in Mayapur)', r.ok && st.sales.filter(x => x.location === 'ev_mp').length === 2 && qty(st, A.whLoc) === before]);
let bad = 0; t.forEach(([n, ok]) => { if (!ok) bad++; console.log((ok ? '  ok  ' : '  FAIL ') + n); });
console.log('whmovereg398: ' + (bad ? bad + ' failed' : 'all ' + t.length + ' passed')); process.exit(bad ? 1 : 0);
