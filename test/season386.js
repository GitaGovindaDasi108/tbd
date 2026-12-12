/* b386 (Gita, 11 Dec): "set the book order and the book prices for an entire
   season from the season level ... a trickle down effect ... the ability to
   choose which regions changes trickle down to." */
const m = require(__dirname + '/mini.js');
m.init();
global.Utilities.getUuid = () => Math.random().toString(36).slice(2, 10) + Math.random().toString(36).slice(2, 10) + '-0000-0000';
const t = [];
const st0 = m.call({ action: 'getState' }).state;
const SA = st0.activeSeason, B = st0.books.filter(b => !b.partnerId).map(b => b.id);
const A = p => m.call(Object.assign({ season: SA, by: 'Gita' }, p));
const S = () => A({ action: 'getState' }).state;
A({ action: 'createRegion', regionId: 'rg_in', whLoc: 'wh_in', name: 'India', currencies: 'INR,USD' });
A({ action: 'createRegion', regionId: 'rg_hr', whLoc: 'wh_hr', name: 'Croatia', currencies: 'EUR,USD' });
A({ action: 'createRegion', regionId: 'rg_x', whLoc: 'wh_x', name: 'Excluded', currencies: 'INR', books: B[0] });
A({ action: 'setPrices', regionId: 'rg_x', prices: { [B[0]]: { INR: 999 } } });
const price = (rid, b, c) => { const x = ((S().prices || {})[rid] || {})[b]; return x ? x[c] : undefined; };
let r = A({ action: 'setSeasonPrices', regionIds: ['rg_in', 'rg_hr'], prices: { [B[0]]: { INR: 2150, EUR: 25, USD: 30 }, [B[1]]: { INR: 500 } } });
t.push(['season prices reach each ticked region in the currencies it takes (' + (r.error || 'ok') + ')',
  r.ok && price('rg_in', B[0], 'INR') === 2150 && price('rg_in', B[0], 'USD') === 30 && price('rg_hr', B[0], 'EUR') === 25 && price('rg_hr', B[0], 'USD') === 30 && price('rg_in', B[1], 'INR') === 500]);
t.push(['…a region does not get a currency it does not take', price('rg_hr', B[0], 'INR') === undefined && price('rg_in', B[0], 'EUR') === undefined]);
t.push(['…an unticked region keeps its own price', price('rg_x', B[0], 'INR') === 999]);
r = A({ action: 'setSeasonPrices', regionIds: ['rg_x'], prices: { [B[1]]: { INR: 77 } } });
t.push(['…a title a region does not sell is not priced there', r.ok && price('rg_x', B[1], 'INR') !== 77]);
r = A({ action: 'setSeasonPrices', regionIds: [], prices: { [B[0]]: { INR: 1 } } });
t.push(['no regions ticked is refused', !r.ok]);
A({ action: 'undoLast' }); r = A({ action: 'undoLast' });   // the last one changed nothing (rg_x), the one before it is the real change
t.push(['↶ undoes a season price change', r.ok && price('rg_in', B[0], 'INR') !== 2150 && price('rg_hr', B[0], 'EUR') !== 25]);
const order = B.slice().reverse();
r = A({ action: 'reorderBooks', regionIds: ['rg_in', 'rg_hr'], ids: order });
const reg = id => (S().regions || []).find(x => x.regionId === id) || {};
const asList = v => Array.isArray(v) ? v.map(String) : String(v || '').split(',').filter(Boolean);
t.push(['season book order goes to the ticked regions (' + (r.error || 'ok') + ')', r.ok && asList(reg('rg_in').bookOrder).join() === order.join() && asList(reg('rg_hr').bookOrder).join() === order.join()]);
t.push(['…not to an unticked region', asList(reg('rg_x').bookOrder).join() !== order.join()]);
t.push(['…and the season keeps it for regions with no order of their own', String(S().seasonBookOrder || '') === order.join(',')]);
t.forEach(([n, ok]) => console.log((ok ? 'PASS ' : 'FAIL ') + n));
const bad = t.filter(x => !x[1]).length;
console.log(bad ? bad + ' failed' : 'all ' + t.length + ' passed');
process.exitCode = bad ? 1 : 0;
