/* b389 (Gita, 11 Dec): stock in Mayapur was out of sight because the titles had
   been hidden there by hand before copies arrived. Copies arriving bring a
   hidden title back into view at that place. */
const m = require(__dirname + '/mini.js');
m.init();
global.Utilities.getUuid = () => Math.random().toString(36).slice(2, 10) + Math.random().toString(36).slice(2, 10) + '-0000-0000';
const t = [];
const st0 = m.call({ action: 'getState' }).state;
const SA = st0.activeSeason, B = st0.books.filter(b => !b.partnerId).map(b => b.id);
const A = p => m.call(Object.assign({ season: SA, by: 'Gita' }, p));
const S = () => A({ action: 'getState' }).state;
A({ action: 'createRegion', regionId: 'rg_m', whLoc: 'wh_m', name: 'Mayapur', currencies: 'INR' });
A({ action: 'createEvent', eventId: 'ev_m', name: 'Parikrama', regionId: 'rg_m' });
const hid = () => String((S().regions.find(r => r.regionId === 'rg_m') || {}).hidden || '');
const evHid = () => String((S().events.find(e => e.eventId === 'ev_m') || {}).hidden || '');
A({ action: 'setRegionHidden', regionId: 'rg_m', hidden: [B[0], B[1], B[2]].join(',') });
t.push(['three titles hidden in the warehouse', hid().split(',').length === 3]);
let r = A({ action: 'adjustStockBulk', location: 'wh_m', items: [{ bookId: B[0], delta: 3 }, { bookId: B[1], delta: 2 }], override: true });
t.push(['Add Stock of two of them brings those two back into view (' + (r.error || hid()) + ')', r.ok && hid() === B[2]]);
A({ action: 'setEventHidden', eventId: 'ev_m', hidden: [B[0], B[3]].join(',') });
r = A({ action: 'transferBulk', from: 'wh_m', to: 'ev_m', items: [{ bookId: B[0], qty: 1 }], override: true });
t.push(['a transfer into an event brings the title back into view there (' + (r.error || evHid()) + ')', r.ok && evHid() === B[3]]);
t.push(['…and leaves the warehouse list alone', hid() === B[2]]);
t.forEach(([n, ok]) => console.log((ok ? 'PASS ' : 'FAIL ') + n));
const bad = t.filter(x => !x[1]).length;
console.log(bad ? bad + ' failed' : 'all ' + t.length + ' passed');
process.exitCode = bad ? 1 : 0;
