/* b576 (Gita, 24 Dec 2026): the payment type chosen on Deliver marks the pre-order paid in the same save: one Activity Log
   line, one ↶; without a type it stays pending; a bundle is paid as a whole. */
const m = require(__dirname + '/mini.js'); m.init();
const t = [], st = m.call({ action: 'getState' }).state, SA = st.activeSeason, B = st.books[0].id;
const A = p => m.call(Object.assign({ season: SA, by: 'Gita' }, p)), S = () => A({ action: 'getState' }).state;
const must = p => { const r = A(p); if (!r.ok) throw new Error(p.action + ': ' + r.error); return r; };
must({ action: 'createRegion', name: 'Delhi', currencies: 'INR', regionId: 'rg_d', whLoc: 'wh_d' });
must({ action: 'createEvent', name: 'Noida', regionId: 'rg_d', eventId: 'ev_n' });
must({ action: 'adjustStockBulk', location: 'ev_n', items: [{ bookId: B, delta: 10 }], override: true });
const pre = (id, x) => must(Object.assign({ action: 'sell', saleId: id, location: 'ev_n', bookId: B, isPreorder: true, type: 'PREORDER', name: 'Buyer ' + id, pending: true, legs: [{ type: 'Pending', cur: 'INR', amt: 500 }] }, x));
const sale = id => S().sales.find(x => x.saleId === id), qty = () => S().inventory.find(i => i.location === 'ev_n' && i.bookId === B).qty;
pre('P1'); pre('P2');
const q0 = qty();
t.push(['the pre-order starts pending, to deliver', sale('P1').type === 'PREORDER' && sale('P1').pending]);
let r = A({ action: 'markDelivered', saleId: 'P1', fromStock: true, fromLoc: 'ev_n', payType: 'Cash' }), x = sale('P1');
t.push(['Deliver with a type: delivered, paid in Cash, one copy off the shelf (' + (r.error || 'ok') + ')', r.ok && x.type === 'SALE' && !x.pending && x.p1type === 'Cash' && Number(x.p1amt) === 500 && qty() === q0 - 1]);
r = A({ action: 'undoLast' }); x = sale('P1');
t.push(['one ↶ takes back both (' + (r.error || 'ok') + ')', r.ok && x.type === 'PREORDER' && !!x.pending && x.p1type === 'Pending' && qty() === q0]);
r = A({ action: 'markDelivered', saleId: 'P2', fromStock: true, fromLoc: 'ev_n' }); x = sale('P2');
t.push(['Deliver without one: delivered, still pending', r.ok && x.type === 'SALE' && !!x.pending && x.p1type === 'Pending']);
r = A({ action: 'markDelivered', saleId: 'P1', fromStock: true, fromLoc: 'ev_n', payType: 'Pending' });
t.push(['"Pending" is no payment type, and nothing is saved then', !r.ok && sale('P1').type === 'PREORDER' && qty() === q0 - 1]);
t.forEach(([n, ok]) => console.log((ok ? 'PASS ' : 'FAIL ') + n));
const bad = t.filter(y => !y[1]).length; console.log(bad ? bad + ' failed' : 'all ' + t.length + ' passed'); process.exitCode = bad ? 1 : 0;
