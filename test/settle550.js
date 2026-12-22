/* b550 (Gita, 22 Dec 5:06 PM IST): "When I click "settle" have it ask me the payment type for how the buyer is
   settling. This way, if they originally paid in cash, but settled with another form of payment, we can record this
   accurately." The balance is recorded as a payment of the chosen type (setType). */
const m = require(__dirname + '/mini.js');
m.init();
global.Utilities.getUuid = () => Math.random().toString(36).slice(2, 10) + Math.random().toString(36).slice(2, 10) + '-0000-0000';
const t = [];
const st0 = m.call({ action: 'getState' }).state;
const SA = st0.activeSeason, WH = st0.regions[0].whLoc, B1 = st0.books[0].id, B2 = st0.books[1].id;
const A = p => m.call(Object.assign({ season: SA, by: 'Gita' }, p));
const S = () => A({ action: 'getState' }).state;
const sale = id => (S().sales || []).find(s => s.saleId === id);
const L = s => [[s.p1type, s.p1cur, Number(s.p1amt)], [s.p2type, s.p2cur, Number(s.p2amt)]].filter(x => x[0]).concat((s.pmore || []).map(l => [l.type, l.cur, Number(l.amt)]));
A({ action: 'adjustStockBulk', location: WH, items: [{ bookId: B1, delta: 20 }, { bookId: B2, delta: 20 }], override: true });
let r = A({ action: 'sell', saleId: 'q1', location: WH, bookId: B1, legs: [{ type: 'Cash', cur: 'PLN', amt: 20 }], dueamt: 15, duecur: 'PLN', name: 'Hari', override: true });
t.push(['a part-paid sale is recorded (' + (r.error || 'ok') + ')', r.ok && Number(sale('q1').dueamt) === 15]);
r = A({ action: 'markPaid', saleId: 'q1', setType: 'GPay' });
t.push(['settled by GPay: Cash 20 stays, GPay 15 added, paid (' + JSON.stringify(L(sale('q1'))) + ')', r.ok && JSON.stringify(L(sale('q1'))) === JSON.stringify([['Cash', 'PLN', 20], ['GPay', 'PLN', 15]]) && !Number(sale('q1').dueamt)]);
A({ action: 'undoLast' });
t.push(['↶ puts the balance back as owed', Number(sale('q1').dueamt) === 15 && JSON.stringify(L(sale('q1'))) === JSON.stringify([['Cash', 'PLN', 20]])]);
r = A({ action: 'markPaid', saleId: 'q1', setType: 'Cash' });
t.push(['settled by Cash: added to the Cash payment', r.ok && JSON.stringify(L(sale('q1'))) === JSON.stringify([['Cash', 'PLN', 35]])]);
A({ action: 'sell', saleId: 'q2', location: WH, bookId: B1, legs: [{ type: 'Cash', cur: 'PLN', amt: 10 }, { type: 'Card', cur: 'PLN', amt: 10 }], dueamt: 15, duecur: 'PLN', name: 'Two', override: true });
r = A({ action: 'markPaid', saleId: 'q2', setType: 'GPay' });
t.push(['two payments already: GPay goes in as a third', r.ok && JSON.stringify(L(sale('q2'))) === JSON.stringify([['Cash', 'PLN', 10], ['Card', 'PLN', 10], ['GPay', 'PLN', 15]])]);
A({ action: 'sell', saleId: 'q3', location: WH, bookId: B1, legs: [{ type: 'Cash', cur: 'PLN', amt: 20 }], dueamt: 15, duecur: 'PLN', name: 'Old', override: true });
r = A({ action: 'markPaid', saleId: 'q3' });
t.push(['no type sent: settled as before', r.ok && JSON.stringify(L(sale('q3'))) === JSON.stringify([['Cash', 'PLN', 35]])]);
A({ action: 'sellBundle', keepBundleId: 'Bq', location: WH, items: [{ bookId: B1 }, { bookId: B2 }], legs: [{ type: 'Cash', cur: 'PLN', amt: 40 }], dueamt: 30, duecur: 'PLN', name: 'Group', override: true });
r = A({ action: 'markPaidBundle', bundle: 'Bq', setType: 'UPI' });
const bq = (S().sales || []).filter(s => s.bundle === 'Bq');
const tot = ty => bq.reduce((x, s) => x + L(s).filter(l => l[0] === ty).reduce((y, l) => y + l[2], 0), 0);
t.push(['multi-book sale settled by UPI: Cash 40 + UPI 30 (' + tot('Cash') + '+' + tot('UPI') + ')', r.ok && tot('Cash') === 40 && tot('UPI') === 30 && bq.every(s => !Number(s.dueamt))]);
t.forEach(([n, ok]) => console.log((ok ? 'PASS ' : 'FAIL ') + n));
const bad = t.filter(x => !x[1]).length;
console.log(bad ? bad + ' failed' : 'all ' + t.length + ' passed');
process.exitCode = bad ? 1 : 0;
