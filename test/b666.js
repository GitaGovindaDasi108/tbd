/* node test/b666.js
   b666 (Gita, practice Build Note 28 Dec 2026: "Rather than two sales boxes, it should show just one sales box ... 2500 + 300
   shipping."): the extra taken off an edited sale joins that sale's transaction. Made-up names. */
const m = require(__dirname + '/mini.js');
m.init();
const t = [];
const st0 = m.call({ action: 'getState' }).state, SA = st0.activeSeason, B1 = st0.books[0].id;
const A = p => m.call(Object.assign({ season: SA, by: 'Gita' }, p));
const S = () => A({ action: 'getState' }).state;
A({ action: 'createRegion', name: 'Delhi', currencies: 'INR', regionId: 'rg_d', whLoc: 'wh_d' });
A({ action: 'adjustStockBulk', location: 'wh_d', items: [{ bookId: B1, delta: 5 }], override: true, movePrefix: 'M1' });
A({ action: 'sell', saleId: 'Sone', location: 'wh_d', bookId: B1, legs: [{ type: 'Cash', cur: 'INR', amt: 2800 }], name: 'Asha' });
let r = A({ action: 'donate', saleId: 'Sone_xab_s', location: 'wh_d', legs: [{ type: 'Cash', cur: 'INR', amt: 300 }], joinSale: 'Sone', name: 'Asha' });
A({ action: 'editSale', saleId: 'Sone', type: 'SALE', location: 'wh_d', bookId: B1, legs: [{ type: 'Cash', cur: 'INR', amt: 2500 }], name: 'Asha' });
const of = id => (S().sales || []).find(s => s.saleId === id);
t.push(['the shipping joins the sale (' + r.ok + ')', of('Sone_xab_s') && of('Sone_xab_s').bundle === 'Sone' && of('Sone').bundle === 'Sone']);
t.push(['the sale keeps its 2500', Number(of('Sone').p1amt) === 2500]);
r = A({ action: 'donate', saleId: 'Stwo_d', location: 'wh_d', legs: [{ type: 'Cash', cur: 'INR', amt: 100 }], name: 'Ravi' });
t.push(['a donation on its own stays on its own', of('Stwo_d') && !of('Stwo_d').bundle]);
r = A({ action: 'deleteBundle', bundle: 'Sone' });
t.push(['the whole transaction deletes as one (' + (r.error || 'ok') + ')', r.ok && !of('Sone') && !of('Sone_xab_s')]);
t.forEach(([n, ok]) => console.log((ok ? 'PASS ' : 'FAIL ') + n));
const bad = t.filter(x => !x[1]).length;
console.log(bad ? bad + ' failed' : 'all ' + t.length + ' passed');
process.exitCode = bad ? 1 : 0;
