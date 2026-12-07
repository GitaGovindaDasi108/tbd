/* b371 (Gita, 2026-12-07): "someone paid 13000 for 6 books using UPI. The total
   should've been 12900. I want to keep the UPI entry as 13000, but I want the
   numbers to show 12900 for the books and then 100 as donation." */
const m = require(__dirname + '/mini.js');
m.init();
global.Utilities.getUuid = () => Math.random().toString(36).slice(2, 10) + Math.random().toString(36).slice(2, 10) + '-0000-0000';
const t = [];
const st0 = m.call({ action: 'getState' }).state;
const SA = st0.activeSeason, WH = st0.regions[0].whLoc, B1 = st0.books[0].id, B2 = st0.books[1].id;
const A = p => m.call(Object.assign({ season: SA, by: 'Gita' }, p));
const S = () => A({ action: 'getState' }).state;
A({ action: 'adjustStockBulk', location: WH, items: [{ bookId: B1, delta: 10 }, { bookId: B2, delta: 10 }], override: true });
const rows = b => (S().sales || []).filter(s => s.bundle === b);
const sum = (rs, f) => Math.round(rs.reduce((x, s) => x + (Number(s.p1amt) || 0) + (Number(s.p2amt) || 0), 0) * 100) / 100;
let r = A({ action: 'sellBundle', keepBundleId: 'Bx1', location: WH, items: [{ bookId: B1 }, { bookId: B2 }],
  legs: [{ type: 'GPay', cur: 'PLN', amt: 130 }], extraDon: 10, override: true, name: 'Madurai' });
let rs = rows('Bx1');
const books = rs.filter(s => s.type === 'SALE'), don = rs.filter(s => s.type === 'DONATION');
t.push(['recorded (' + (r.error || 'ok') + ')', r.ok]);
t.push(['the books carry 120 between them', books.length === 2 && sum(books) === 120]);
t.push(['a donation of 10 sits in the same transaction', don.length === 1 && sum(don) === 10 && don[0].p1type === 'GPay']);
t.push(['the transaction still totals 130 GPay (UPI matching)', sum(rs) === 130]);
t.push(['stock: two copies off the shelf only', (S().inventory.find(i => i.location === WH && i.bookId === B1) || {}).qty === 9]);
// Edit keeps it when the page sends it again.
r = A({ action: 'editBundle', bundle: 'Bx1', location: WH, items: [{ bookId: B1 }, { bookId: B2 }], legs: [{ type: 'GPay', cur: 'PLN', amt: 130 }], extraDon: 15, override: true, name: 'Madurai' });
rs = rows('Bx1');
t.push(['edit: extra changed to 15 (' + (r.error || 'ok') + ')', r.ok && sum(rs.filter(s => s.type === 'DONATION')) === 15 && sum(rs.filter(s => s.type === 'SALE')) === 115 && sum(rs) === 130]);
r = A({ action: 'editBundle', bundle: 'Bx1', location: WH, items: [{ bookId: B1 }, { bookId: B2 }], legs: [{ type: 'GPay', cur: 'PLN', amt: 130 }], override: true, name: 'Madurai' });
rs = rows('Bx1');
t.push(['edit: extra taken off, books carry it all again', r.ok && !rs.some(s => s.type === 'DONATION') && sum(rs) === 130]);
// One book with an extra.
r = A({ action: 'sellBundle', keepBundleId: 'Bx2', location: WH, items: [{ bookId: B1 }], legs: [{ type: 'Cash', cur: 'PLN', amt: 70 }], extraDon: 20, override: true });
rs = rows('Bx2');
t.push(['one book + extra works (' + (r.error || 'ok') + ')', r.ok && rs.length === 2 && sum(rs.filter(s => s.type === 'SALE')) === 50 && sum(rs.filter(s => s.type === 'DONATION')) === 20]);
r = A({ action: 'sellBundle', keepBundleId: 'Bx3', location: WH, items: [{ bookId: B1 }], legs: [{ type: 'Cash', cur: 'PLN', amt: 70 }], override: true });
t.push(['one book without an extra is still refused as a multi-book sale', !r.ok]);
r = A({ action: 'sellBundle', keepBundleId: 'Bx4', location: WH, items: [{ bookId: B1 }, { bookId: B2 }], legs: [{ type: 'Cash', cur: 'PLN', amt: 70 }], extraDon: 70, override: true });
t.push(['an extra as big as the payment is refused', !r.ok && /less than what was paid/.test(r.error || '')]);
// Mixed payment: the extra comes off both in proportion.
r = A({ action: 'sellBundle', keepBundleId: 'Bx5', location: WH, items: [{ bookId: B1 }, { bookId: B2 }], legs: [{ type: 'Cash', cur: 'PLN', amt: 60 }, { type: 'GPay', cur: 'PLN', amt: 40 }], extraDon: 10, override: true });
rs = rows('Bx5');
const d5 = rs.find(s => s.type === 'DONATION');
t.push(['mixed: the donation takes 6 Cash + 4 GPay', r.ok && Number(d5.p1amt) + Number(d5.p2amt || 0) === 10 && sum(rs) === 100]);
// Delete the transaction: donation goes with it.
r = A({ action: 'deleteBundle', bundle: 'Bx2' });
t.push(['deleting the transaction removes its donation too', r.ok && !rows('Bx2').length]);
// Undo the original sale.
r = A({ action: 'undoLast' });
t.push(['↶ brings it back, donation included', r.ok && rows('Bx2').length === 2]);
let bad = 0; t.forEach(([n, ok]) => { console.log((ok ? 'PASS ' : 'FAIL ') + n); if (!ok) bad++; });
console.log(bad ? bad + ' failed' : 'all ' + t.length + ' passed'); process.exitCode = bad ? 1 : 0;
