/* b339 (Gita, 2026-12-02): "Pre-order fulfillments need to be in the activity
   log. I also need the ability to edit pre-orders even after they're fulfilled
   in a closed event." */
const m = require(__dirname + '/mini.js');
m.init();
const t = [];
const st0 = m.call({ action: 'getState' }).state;
const SA = st0.activeSeason, R = st0.regions[0].regionId, WH = st0.regions[0].whLoc;
const A = p => m.call(Object.assign({ season: SA }, p));
const B = st0.books[0].id;
const cash = n => [{ type: 'Cash', cur: 'PLN', amt: n }];
const acts = () => JSON.stringify((A({ action: 'activity' }) || {}).result || '');
A({ action: 'createEvent', eventId: 'ev_d', name: 'Delivery Fair', regionId: R });
A({ action: 'adjustStockBulk', location: WH, items: [{ bookId: B, delta: 5 }], override: true });
A({ action: 'sell', saleId: 'd1', location: 'ev_d', bookId: B, isPreorder: true, legs: cash(50), name: 'Lalita', override: true });
A({ action: 'sell', saleId: 'd2', location: 'ev_d', bookId: B, isPreorder: true, legs: cash(50), name: 'Visakha', override: true });
A({ action: 'sellBundle', location: 'ev_d', keepBundleId: 'bn_d', items: [{ bookId: B, pre: true }, { bookId: B, pre: true }],
    legs: cash(100), name: 'Govinda', override: 'true' });
A({ action: 'sell', saleId: 'd_walk', location: 'ev_d', bookId: B, legs: cash(50), name: 'Walk-up', override: true });

const r1 = A({ action: 'markDelivered', saleId: 'd1', fromStock: true, fromLoc: WH });
t.push(['a pre-order is delivered from the warehouse', r1.ok]);
t.push(['…and the Activity Log says so, for whom, where and from which shelf',
  /Delivered a pre-order: [^"]* for Lalita at [^"]*Delivery Fair[^"]*, from /.test(acts())]);
const r2 = A({ action: 'markDelivered', saleId: 'd2', fromStock: false });
t.push(['delivering from outside the system is logged as such', r2.ok && /Delivered a pre-order: [^"]* for Visakha[^"]*, from outside the system/.test(acts())]);
const r3 = A({ action: 'markDeliveredBundle', bundle: 'bn_d', fromStock: false });
t.push(['a multi-book delivery is logged as one line', r3.ok && /Delivered 2 pre-orders \([^"]*\) for Govinda/.test(acts())]);

// b605: an event closes only once its cash is given to Rasika (BANK).
A({ action: 'cashMoveAll', fromAcct: 'ev_d', toAcct: 'BANK' });
const cl = A({ action: 'closeLocation', kind: 'event', id: 'ev_d', counts: {} });
t.push(['the event closed', cl.ok]);
const sale = id => A({ action: 'getState' }).state.sales.find(s => s.saleId === id) || {};
const e1 = A({ action: 'editSale', saleId: 'd1', type: 'SALE', location: 'ev_d', bookId: B, legs: cash(55), name: 'Lalita Devi' });
if (!e1.ok) console.log(e1.error);
t.push(['a delivered pre-order can be edited at the closed event', e1.ok && Number(sale('d1').p1amt) === 55 && sale('d1').name === 'Lalita Devi']);
t.push(['…and stays a delivered pre-order (where it came from is kept)', !!sale('d1').dsource && String(sale('d1').delivered) === 'true']);
const e2 = A({ action: 'editBundle', bundle: 'bn_d', location: 'ev_d', items: [{ bookId: B, pre: true }, { bookId: B, pre: true }],
               legs: cash(110), name: 'Govinda Das', override: true });
if (!e2.ok) console.log(e2.error);
t.push(['a delivered multi-book pre-order can be edited too', e2.ok]);
const r4 = A({ action: 'editSale', saleId: 'd_walk', type: 'SALE', location: 'ev_d', bookId: B, legs: cash(1), name: 'X' });
t.push(['a walk-up sale at the closed event is still refused', !r4.ok && /closed/.test(r4.error || '')]);
const r5 = A({ action: 'deleteSale', saleId: 'd1' });
t.push(['deleting a delivered pre-order is still refused', !r5.ok && /closed/.test(r5.error || '')]);

let bad = 0;
t.forEach(([what, pass]) => { if (!pass) bad++; console.log((pass ? 'PASS ' : 'FAIL ') + what); });
console.log(bad ? bad + ' failed' : 'all ' + t.length + ' passed');
process.exit(bad ? 1 : 0);
