/* b718 (Gita, 30 Dec 2026): "undo should be able to always undo that which can be undone for the user. If there isn't something
   that can't be undone, it should skip over that until the last thing that can be undone can be undone. Same for redo" */
const m = require(__dirname + '/mini.js');
m.init();
global.Utilities.getUuid = () => Math.random().toString(36).slice(2, 10) + Math.random().toString(36).slice(2, 10) + '-0000-0000';
const t = [];
const st0 = m.call({ action: 'getState' }).state;
const SA = st0.activeSeason, WH = st0.regions[0].whLoc;
const A = p => m.call(Object.assign({ season: SA, by: 'Gita' }, p));
const B1 = st0.books[0].id, B2 = st0.books[1].id;
const S = () => A({ action: 'getState' }).state;
const qty = (b) => ((S().inventory || []).find(i => i.location === WH && i.bookId === b) || {}).qty || 0;
const sale = id => (S().sales || []).find(s => s.saleId === id);
const cash = n => [{ type: 'Cash', cur: 'PLN', amt: n }];
const undo = () => A({ action: 'undoLast' }), redo = () => A({ action: 'redoLast' });
const acts = () => JSON.stringify((A({ action: 'activity' }) || {}).result || '');

// ↶ : the newest can't be taken back (sold since), so the one before it is.
A({ action: 'adjustStockBulk', location: WH, items: [{ bookId: B2, delta: 3 }], override: true });
A({ action: 'adjustStockBulk', location: WH, items: [{ bookId: B1, delta: 5 }], override: true });
A({ action: 'adjustStockBulk', location: WH, items: [{ bookId: B1, delta: -4 }], override: true, by: 'Madhava' });
let u = undo();
t.push(['↶ passes over the stock sold since and takes back the one before (' + JSON.stringify(u.result || u.error) + ')', u.ok && u.result.skipped === 1 && qty(B2) === 0 && qty(B1) === 1]);
t.push(['the one passed over is left exactly as it was', qty(B1) === 1 && !/Undid: 5 Books/.test(acts())]);
u = undo();
t.push(['↶ with only the stuck one left says why (' + (u.error || 'no error') + ')', !u.ok && /not enough/.test(u.error || '') && qty(B1) === 1]);
let r = redo();
t.push(['↷ brings back what ↶ took (' + JSON.stringify(r.result || r.error) + ')', r.ok && qty(B2) === 3 && !r.result.skipped]);
r = redo();
t.push(['↷ again has nothing', r.ok && !r.result.text]);

// ↷ : the most recently undone can't come back (changed since), so the next one does.
A({ action: 'sell', saleId: 's9', location: WH, bookId: B2, legs: cash(50), name: 'Lalita', override: true, by: 'Madhava' });
A({ action: 'editSale', saleId: 's9', type: 'SALE', location: WH, bookId: B2, legs: cash(60), name: 'Lalita' });
A({ action: 'adjustStockBulk', location: WH, items: [{ bookId: B1, delta: 2 }], override: true });
u = undo(); t.push(['↶ takes back the stock', u.ok && qty(B1) === 1]);
u = undo(); t.push(['↶ takes back the edit', u.ok && Number(sale('s9').p1amt) === 50]);
A({ action: 'editSale', saleId: 's9', type: 'SALE', location: WH, bookId: B2, legs: cash(70), name: 'Lalita', by: 'Madhava' });
r = redo();
t.push(['↷ passes over the edit changed since and brings back the stock (' + JSON.stringify(r.result || r.error) + ')', r.ok && r.result.skipped === 1 && qty(B1) === 3 && Number(sale('s9').p1amt) === 70]);
r = redo();
t.push(['↷ with only the stuck one left says why (' + (r.error || 'no error') + ')', !r.ok && /changed since/.test(r.error || '') && Number(sale('s9').p1amt) === 70]);

let f = 0; t.forEach(([n, ok]) => { console.log((ok ? 'PASS ' : 'FAIL ') + n); if (!ok) f++; });
console.log(f ? f + ' failed' : 'all ' + t.length + ' passed'); process.exit(f ? 1 : 0);
