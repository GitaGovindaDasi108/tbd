/* b480 (Gita, 19 Dec 15:42 IST): "I should be able to transfer sales wherever I want to": events, warehouses,
   Global Level, closed places and other seasons. */
const m = require(__dirname + '/mini.js');
m.init();
const st = m.call({ action: 'getState' }).state, SA = st.activeSeason, R = st.regions[0].regionId, WH = st.regions[0].whLoc;
const c = (p, sn) => { const r = m.call(Object.assign({ season: sn || SA, by: 'Gita' }, p)); if (!r.ok) throw new Error(p.action + ': ' + r.error); return r; };
const B = st.books.filter(b => !b.partnerId)[0].id;
c({ action: 'createEvent', eventId: 'ev_a', name: 'Krakow', regionId: R });
c({ action: 'adjustStockBulk', location: 'ev_a', items: [{ bookId: B, delta: 5 }], override: true });
c({ action: 'sell', saleId: 'sa1', location: 'ev_a', bookId: B, legs: [{ type: 'Cash', cur: 'PLN', amt: 30 }], name: 'Radha', override: true });
const S2 = c({ action: 'saveSeason', name: 'India 27' }).result;
const sid = (S2 && (S2.seasonId || S2)) || '';
c({ action: 'createRegion', regionId: 'rg_dl', whLoc: 'wh_dl', name: 'Delhi', currencies: 'INR,USD' }, sid);
c({ action: 'createEvent', eventId: 'ev_d', name: 'Delhi Sunday', regionId: 'rg_dl' }, sid);
m.call({ action: 'getState', season: 'HQ' });
const t = [];
const loc = id => { const all = m.call({ action: 'getState', season: SA }).state.sales.concat(m.call({ action: 'getState', season: sid }).state.sales); return (all.find(s => s.saleId === id) || {}).location; };
// an event in another season
let r = m.call({ action: 'moveWhSales', season: SA, fromLoc: 'ev_a', toLoc: 'ev_d', moveId: 'wm_x1', by: 'Gita' });
t.push(['an event\'s sales go to an event in another season (' + (r.error || '') + ')', r.ok && loc('sa1') === 'ev_d']);
// on to a region's warehouse in the other season, then to Global Level
r = m.call({ action: 'moveWhSales', season: sid, fromLoc: 'ev_d', toLoc: 'wh_dl', moveId: 'wm_x2', by: 'Gita' });
t.push(['…then to that season\'s warehouse (' + (r.error || '') + ')', r.ok && loc('sa1') === 'wh_dl']);
r = m.call({ action: 'moveWhSales', season: sid, fromLoc: 'wh_dl', toLoc: 'wh_hq', moveId: 'wm_x3', by: 'Gita' });
t.push(['…then to the Delhi Warehouse (Global) (' + (r.error || '') + ')', r.ok]);
// a closed event as destination
c({ action: 'closeLocation', kind: 'event', id: 'ev_a', counts: {} });
r = m.call({ action: 'moveWhSales', season: HQ = 'HQ', fromLoc: 'wh_hq', toLoc: 'ev_a', moveId: 'wm_x4', by: 'Gita' });
t.push(['…and back to a closed event (' + (r.error || '') + ')', r.ok && loc('sa1') === 'ev_a']);
let bad = 0;
t.forEach(([n, ok]) => { if (!ok) bad++; console.log((ok ? '  ok  ' : '  FAIL ') + n); });
console.log(bad ? 'whmove480: ' + bad + ' FAILED' : 'whmove480: all ' + t.length + ' passed');
process.exit(bad ? 1 : 0);
