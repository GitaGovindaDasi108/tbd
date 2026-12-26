/* b338 (Gita, 2026-12-02): "I need to be able to edit information on anything
   pending in closed events. The event is closed, but because the items are
   still pending, they are not closed." A pending payment, change owed, or an
   undelivered pre-order can be fully edited at its closed place; a settled
   sale there, a delete, and new sales are still refused. */
const m = require(__dirname + '/mini.js');
m.init();
const t = [];
const st0 = m.call({ action: 'getState' }).state;
const SA = st0.activeSeason, R = st0.regions[0].regionId;
const A = p => m.call(Object.assign({ season: SA }, p));
A({ action: 'createEvent', eventId: 'ev_pc', name: 'Closed Fair', regionId: R });
A({ action: 'createEvent', eventId: 'ev_x2', name: 'Other Closed', regionId: R });
const B = st0.books[0].id;
const cash = n => [{ type: 'Cash', cur: 'PLN', amt: n }];
A({ action: 'sell', saleId: 'p_pre', location: 'ev_pc', bookId: B, isPreorder: true, legs: cash(50), name: 'Radha', override: true });
A({ action: 'sell', saleId: 'p_due', location: 'ev_pc', bookId: B, isPreorder: true, legs: cash(50), dueamt: 30, duecur: 'PLN', name: 'Gopal', override: true });
A({ action: 'donate', saleId: 'p_chg', location: 'ev_pc', legs: cash(100), changeamt: 20, changecur: 'PLN', name: 'Hari' });
A({ action: 'donate', saleId: 'p_pend', location: 'ev_pc', legs: cash(40), pending: true, name: 'Syama' });
A({ action: 'donate', saleId: 'p_done', location: 'ev_pc', legs: cash(10), name: 'Dev' });
A({ action: 'sellBundle', location: 'ev_pc', keepBundleId: 'bn_pc', items: [{ bookId: B, pre: true }, { bookId: B, pre: true }],
    legs: cash(200), name: 'Govinda', override: 'true' });
// b605: an event closes only once its cash is given to Rasika (BANK).
A({ action: 'cashMoveAll', fromAcct: 'ev_pc', toAcct: 'BANK' });
const cl = A({ action: 'closeLocation', kind: 'event', id: 'ev_pc', counts: {} });
A({ action: 'closeLocation', kind: 'event', id: 'ev_x2', counts: {} });
t.push(['the event closed', cl.ok]);
const sale = id => A({ action: 'getState' }).state.sales.find(s => s.saleId === id) || {};

const e1 = A({ action: 'editSale', saleId: 'p_pre', type: 'PREORDER', location: 'ev_pc', bookId: B, legs: cash(60), name: 'Radha Dasi' });
t.push(['an undelivered pre-order can be fully edited (money too)', e1.ok && Number(sale('p_pre').p1amt) === 60 && sale('p_pre').name === 'Radha Dasi']);
const e2 = A({ action: 'editSale', saleId: 'p_due', type: 'PREORDER', location: 'ev_pc', bookId: B, legs: cash(50), dueamt: 10, duecur: 'PLN', name: 'Gopal' });
t.push(['a payment still owed can be edited', e2.ok && Number(sale('p_due').dueamt) === 10]);
const e3 = A({ action: 'editSale', saleId: 'p_chg', type: 'DONATION', location: 'ev_pc', bookId: '', legs: cash(100), changeamt: 15, changecur: 'PLN', name: 'Hari' });
if (!e3.ok) console.log(e3.error);
t.push(['change owed can be edited', e3.ok && Number(sale('p_chg').changeamt) === 15]);
const e4 = A({ action: 'editSale', saleId: 'p_pend', type: 'DONATION', location: 'ev_pc', bookId: '', legs: cash(45), pending: true, name: 'Syama' });
t.push(['a pending payment can be edited', e4.ok && Number(sale('p_pend').p1amt) === 45]);
const e5 = A({ action: 'editBundle', bundle: 'bn_pc', location: 'ev_pc', items: [{ bookId: B, pre: true }, { bookId: B, pre: true }],
               legs: cash(220), name: 'Govinda Das', override: true });
if (!e5.ok) console.log(e5.error);
const mem = A({ action: 'getState' }).state.sales.filter(s => s.bundle === 'bn_pc');
t.push(['a multi-book sale with pre-orders still to deliver can be edited', e5.ok && mem.length === 2 && mem.every(s => s.name === 'Govinda Das')]);

const r1 = A({ action: 'editSale', saleId: 'p_done', type: 'DONATION', location: 'ev_pc', bookId: '', legs: cash(99), name: 'Dev' });
t.push(['a settled sale at the closed event is still refused', !r1.ok && /closed/.test(r1.error || '')]);
const r2 = A({ action: 'editSale', saleId: 'p_pre', type: 'PREORDER', location: 'ev_x2', bookId: B, legs: cash(60), name: 'Radha' });
t.push(['a pending item cannot be moved into another closed event', !r2.ok && /closed/.test(r2.error || '')]);
const r3 = A({ action: 'deleteSale', saleId: 'p_pre' });
t.push(['deleting a pending item is still refused', !r3.ok && /closed/.test(r3.error || '')]);
const r4 = A({ action: 'sell', saleId: 'p_new', location: 'ev_pc', bookId: B, isPreorder: true, legs: cash(5), name: 'N', override: true });
t.push(['a new sale at the closed event is still refused', !r4.ok && /closed/.test(r4.error || '')]);
const st = A({ action: 'getState' }).state;
t.push(['the event is still closed', !!(st.events.find(e => e.eventId === 'ev_pc') || {}).closedAt]);

let bad = 0;
t.forEach(([what, pass]) => { if (!pass) bad++; console.log((pass ? 'PASS ' : 'FAIL ') + what); });
console.log(bad ? bad + ' failed' : 'all ' + t.length + ' passed');
process.exit(bad ? 1 : 0);
