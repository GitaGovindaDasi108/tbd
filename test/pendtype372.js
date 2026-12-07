/* b372 (Gita, 2026-12-07): "When you mark a payment as "pending" it should omit
   the payment type. When you mark the sale as "paid" the app should ask you for
   the type of payment." */
const m = require(__dirname + '/mini.js');
m.init();
global.Utilities.getUuid = () => Math.random().toString(36).slice(2, 10) + Math.random().toString(36).slice(2, 10) + '-0000-0000';
const t = [];
const st0 = m.call({ action: 'getState' }).state;
const SA = st0.activeSeason, WH = st0.regions[0].whLoc, B1 = st0.books[0].id, B2 = st0.books[1].id;
const A = p => m.call(Object.assign({ season: SA, by: 'Gita' }, p));
const S = () => A({ action: 'getState' }).state;
const sale = id => (S().sales || []).find(s => s.saleId === id);
A({ action: 'adjustStockBulk', location: WH, items: [{ bookId: B1, delta: 10 }, { bookId: B2, delta: 10 }], override: true });
let r = A({ action: 'sell', saleId: 'p1', location: WH, bookId: B1, legs: [{ type: 'Pending', cur: 'PLN', amt: 35 }], pending: true, name: 'Hari', override: true });
t.push(['a pending sale is recorded with no real payment type (' + (r.error || 'ok') + ')', r.ok && sale('p1').p1type === 'Pending' && Number(sale('p1').p1amt) === 35]);
r = A({ action: 'markPaid', saleId: 'p1' });
t.push(['marking it paid without a type is refused', !r.ok && /how it was paid/.test(r.error || '') && sale('p1').pending]);
r = A({ action: 'markPaid', saleId: 'p1', payType: 'GPay' });
const s1 = sale('p1');
t.push(['marked paid as GPay: type set, amount kept, no longer pending', r.ok && s1.p1type === 'GPay' && Number(s1.p1amt) === 35 && !s1.pending]);
r = A({ action: 'undoLast' });
t.push(['↶ puts it back to pending with no type', sale('p1').pending && sale('p1').p1type === 'Pending']);
// An older pending sale that already has a type: the chosen type replaces it.
A({ action: 'sell', saleId: 'p2', location: WH, bookId: B1, legs: [{ type: 'Cash', cur: 'PLN', amt: 35 }], pending: true, name: 'Old', override: true });
r = A({ action: 'markPaid', saleId: 'p2', payType: 'Card' });
t.push(['an older pending sale takes the type chosen', r.ok && sale('p2').p1type === 'Card']);
r = A({ action: 'sell', saleId: 'p3', location: WH, bookId: B1, legs: [{ type: 'Cash', cur: 'PLN', amt: 35 }], pending: true, name: 'Old2', override: true });
r = A({ action: 'markPaid', saleId: 'p3' });
t.push(['…and with no type sent it is marked paid as before', r.ok && sale('p3').p1type === 'Cash' && !sale('p3').pending]);
// A pending multi-book sale.
A({ action: 'sellBundle', keepBundleId: 'Bp', location: WH, items: [{ bookId: B1 }, { bookId: B2 }], legs: [{ type: 'Pending', cur: 'PLN', amt: 60 }], pending: true, name: 'Group', override: true });
r = A({ action: 'markPaidBundle', bundle: 'Bp', payType: 'GPay' });
const bp = (S().sales || []).filter(s => s.bundle === 'Bp');
t.push(['a pending multi-book sale marked paid as GPay: every book GPay, total 60', r.ok && bp.length === 2 && bp.every(s => s.p1type === 'GPay' && !s.pending) && bp.reduce((x, s) => x + Number(s.p1amt), 0) === 60]);
A({ action: 'sell', saleId: 'p4', location: WH, bookId: B1, legs: [{ type: 'Pending', cur: 'PLN', amt: 35 }], pending: true, name: 'X', override: true });
r = A({ action: 'markPaid', saleId: 'p4', payType: 'Pending' });
t.push(['"Pending" is never accepted as the paid type', !r.ok && sale('p4').pending]);
t.forEach(([n, ok]) => console.log((ok ? 'PASS ' : 'FAIL ') + n));
const bad = t.filter(x => !x[1]).length;
console.log(bad ? bad + ' failed' : 'all ' + t.length + ' passed');
process.exitCode = bad ? 1 : 0;
