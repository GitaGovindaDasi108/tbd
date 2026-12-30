/* b347 (Gita, 2026-12-03): "a simpler undo, redo. Like in Google Docs mobile.
   There is simple two arrows. You press the back arrow to undo, and the
   forward arrow to redo." Every change can be taken back, sales too. */
const m = require(__dirname + '/mini.js');
m.init();
// The harness's ids repeat every 26; real ones never do, and undo/redo finds rows by id.
global.Utilities.getUuid = () => Math.random().toString(36).slice(2, 10) + Math.random().toString(36).slice(2, 10) + '-0000-0000';
const t = [];
const st0 = m.call({ action: 'getState' }).state;
const SA = st0.activeSeason, R = st0.regions[0].regionId, WH = st0.regions[0].whLoc;
const A = p => m.call(Object.assign({ season: SA, by: 'Gita' }, p));
const B1 = st0.books[0].id, B2 = st0.books[1].id;
const S = () => A({ action: 'getState' }).state;
const qty = (loc, b) => ((S().inventory || []).find(i => i.location === loc && i.bookId === b) || {}).qty || 0;
const sale = id => (S().sales || []).find(s => s.saleId === id);
const undo = () => A({ action: 'undoLast' });
const redo = () => A({ action: 'redoLast' });
const log = () => JSON.stringify((A({ action: 'activity' }) || {}).result || '');
const cash = n => [{ type: 'Cash', cur: 'PLN', amt: n }];

A({ action: 'adjustStockBulk', location: WH, items: [{ bookId: B1, delta: 10 }], override: true });
t.push(['stock added', qty(WH, B1) === 10]);
let u = undo();
t.push(['↶ takes the stock back (' + JSON.stringify(u.result) + ')', u.ok && qty(WH, B1) === 0 && /10 Books Added/.test(u.result.text)]);
let r = redo();
t.push(['↷ puts it back', r.ok && qty(WH, B1) === 10]);
t.push(['the Activity Log says Undid and Redid', /Undid: 10 Books Added/.test(log()) && /Redid: 10 Books Added/.test(log())]);

// A sale can be taken back and brought back.
A({ action: 'sell', saleId: 'u1', location: WH, bookId: B1, legs: cash(50), name: 'Lalita', override: true });
t.push(['a sale is recorded', !!sale('u1') && qty(WH, B1) === 9]);
t.push(['…and is in the Activity Log with its buyer (b692)', /Recorded a sale: .* for Lalita/.test(log().replace(/Undid: Recorded a sale[^"]*/g, ''))]);
u = undo();
t.push(['↶ takes the sale back, copy back on the shelf (' + (u.result || {}).text + ')', u.ok && !sale('u1') && qty(WH, B1) === 10 && /Recorded a sale/.test(u.result.text)]);
r = redo();
t.push(['↷ brings the sale back', r.ok && !!sale('u1') && qty(WH, B1) === 9]);

// Editing a sale (Gita's example) can be undone.
A({ action: 'editSale', saleId: 'u1', type: 'SALE', location: WH, bookId: B1, legs: cash(70), name: 'Lalita Devi' });
t.push(['the sale is edited', Number(sale('u1').p1amt) === 70]);
u = undo();
t.push(['↶ undoes the edit', u.ok && Number(sale('u1').p1amt) === 50 && sale('u1').name === 'Lalita']);

// A new change clears ↷ (as in Google Docs).
A({ action: 'adjustStockBulk', location: WH, items: [{ bookId: B2, delta: 3 }], override: true });
r = redo();
t.push(['after a new change ↷ has nothing to bring back', r.ok && !r.result.text && Number(sale('u1').p1amt) === 50]);

// Someone else's change is not yours to undo; and a row changed again since is protected.
A({ action: 'adjustStockBulk', location: WH, items: [{ bookId: B2, delta: 2 }], override: true, by: 'Madhava' });
u = undo();
t.push(['↶ takes back YOUR last change, not someone else’s', u.ok && qty(WH, B2) === 2 && /3 Books Added/.test(u.result.text)]);
// Gita undoes her stock-add from the start, but Madhava's later sale used those rows.
A({ action: 'createRegion', regionId: 'rg_u', whLoc: 'wh_u', name: 'Undo Region', currencies: 'PLN' });
A({ action: 'adjustStockBulk', location: 'wh_u', items: [{ bookId: B1, delta: 4 }], override: true });
A({ action: 'sell', saleId: 'u2', location: 'wh_u', bookId: B1, legs: cash(10), override: true, by: 'Madhava' });
u = undo();
/* b718 (Gita, 30 Dec): ↶ passes over what can't be undone and takes back the newest that can. The stock can't go (sold since),
   the region it stands on is held with it, so the older sale is what goes; ↷ brings it straight back. */
t.push(['stock that has since been sold is passed over, not taken back (' + JSON.stringify(u.result || u.error) + ')', u.ok && u.result.skipped === 2 && /Recorded a sale/.test(u.result.text) && qty('wh_u', B1) === 3 && S().regions.some(x => x.regionId === 'rg_u')]);
r = redo();
t.push(['…and ↷ brings back what was taken instead', r.ok && !!sale('u1') && /Recorded a sale/.test(r.result.text)]);
A({ action: 'adjustStockBulk', location: 'wh_u', items: [{ bookId: B1, delta: -3 }], override: true, by: 'Madhava' });
// A sale edited by Gita, then edited again by Madhava: Gita's edit is protected from being undone over his.
A({ action: 'editSale', saleId: 'u1', type: 'SALE', location: WH, bookId: B1, legs: cash(60), name: 'Lalita' });
A({ action: 'editSale', saleId: 'u1', type: 'SALE', location: WH, bookId: B1, legs: cash(65), name: 'Lalita', by: 'Madhava' });
u = undo();
// b718: nothing older of Gita's can go either (each is held by this sale or its stock), so the newest one's reason is given.
t.push(['a change edited again since cannot be undone on its own (' + (u.error || 'no error') + ')', !u.ok && /changed again/.test(u.error || '') && Number(sale('u1').p1amt) === 65]);
// Madhava undoes his; then Gita's can go.
A({ action: 'undoLast', by: 'Madhava' });
u = undo();
t.push(['once the newer change is undone, the older one can be', u.ok && Number(sale('u1').p1amt) === 50]);

// Carriers (b345) can be undone too.
A({ action: 'sendShipment', shipId: 'sh_undo1', mode: 'devotee', fromRegion: R, toRegion: 'rg_u', toLoc: 'wh_u', carrier: 'Several', items: [{ bookId: B1, qty: 2 }] });
A({ action: 'setShipParts', shipId: 'sh_undo1', parts: [{ id: 'cpA', carrier: 'Radha', items: { [B1]: 2 } }] });
const parts = () => ((S().shipments || []).find(x => x.shipId === 'sh_undo1') || {}).parts || [];
t.push(['carriers saved', parts().length === 1]);
u = undo();
t.push(['↶ takes the carriers back', u.ok && parts().length === 0]);
u = undo();
t.push(['↶ again takes the shipment back, books back on the shelf', u.ok && !(S().shipments || []).some(x => x.shipId === 'sh_undo1')]);
r = redo(); r = redo();
t.push(['↷ twice brings back the shipment and its carriers', r.ok && parts().length === 1]);

// Nothing to undo for someone who has done nothing.
u = A({ action: 'undoLast', by: 'Nobody' });
t.push(['nothing to undo says so', u.ok && !u.result.text]);

let bad = 0;
t.forEach(([what, pass]) => { if (!pass) bad++; console.log((pass ? 'PASS ' : 'FAIL ') + what); });
console.log(bad ? bad + ' failed' : 'all ' + t.length + ' passed');
process.exit(bad ? 1 : 0);
