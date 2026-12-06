/* b361 (Gita, 2026-12-06): "ABSOLUTELY EVERY ACTION SHOULD BE ABLE TO BE
   UNDONE OR REDONE. INCLUDING EDITS INCLUDING EVERYTHING… This should go back
   at least 20 moves." On live, two old sale rows sharing one id stopped ↶ for
   every sale, sale edit, Mark as Paid and payment-type merge. */
const m = require(__dirname + '/mini.js');
m.init();
global.Utilities.getUuid = () => Math.random().toString(36).slice(2, 10) + Math.random().toString(36).slice(2, 10) + '-0000-0000';
const t = [];
const st0 = m.call({ action: 'getState' }).state;
const SA = st0.activeSeason, WH = st0.regions[0].whLoc;
const A = p => m.call(Object.assign({ season: SA, by: 'Gita' }, p));
const B1 = st0.books[0].id;
const S = () => A({ action: 'getState' }).state;
const sale = id => (S().sales || []).find(s => s.saleId === id);
const undo = () => A({ action: 'undoLast' });
const redo = () => A({ action: 'redoLast' });
const cash = n => [{ type: 'Cash', cur: 'PLN', amt: n }];

A({ action: 'adjustStockBulk', location: WH, items: [{ bookId: B1, delta: 60 }], override: true });
// Old data as on live: two rows with one sale id (an early split payment).
A({ action: 'sell', saleId: 'dup1', location: WH, bookId: B1, legs: cash(35), name: 'Old', override: true });
const row = m.ev('objectsOf_')('_sales').find(r => String(r.saleId) === 'dup1');
m.ev('dbInsert_')('_sales', [Object.assign({}, row, { p1type: 'Card' })]);
m.clear();
t.push(['the live-like duplicate is there', m.ev('objectsOf_')('_sales').filter(r => String(r.saleId) === 'dup1').length === 2]);

// A new sale, then an edit, then Mark as Paid: each undoable despite the duplicate.
A({ action: 'sell', saleId: 'n1', location: WH, bookId: B1, legs: cash(50), name: 'Lalita', override: true });
let u = undo();
t.push(['↶ takes back a new sale even with old duplicate rows (' + (u.result || {}).text + ')', u.ok && !sale('n1')]);
let r = redo();
t.push(['↷ brings it back', r.ok && !!sale('n1')]);
A({ action: 'editSale', saleId: 'n1', type: 'SALE', location: WH, bookId: B1, legs: cash(70), name: 'Lalita Devi' });
u = undo();
t.push(['↶ undoes a sale edit', u.ok && Number(sale('n1').p1amt) === 50 && sale('n1').name === 'Lalita']);
r = redo();
t.push(['↷ redoes the sale edit', r.ok && Number(sale('n1').p1amt) === 70]);

// Editing one of the duplicate rows itself.
A({ action: 'editSaleNotes', saleId: 'dup1', notes: 'checked' });
u = undo();
t.push(['↶ undoes an edit to an old duplicated sale (' + (u.error || 'ok') + ')', u.ok && m.ev('objectsOf_')('_sales').filter(r => String(r.saleId) === 'dup1').length === 2]);

// Pending payment marked paid.
A({ action: 'sell', saleId: 'p1', location: WH, bookId: B1, legs: [{ type: 'Cash', cur: 'PLN', amt: 20, pending: true }], name: 'Later', override: true, pending: true });
const pend = () => { const s = m.ev('objectsOf_')('_sales').find(x => String(x.saleId) === 'p1'); return s ? JSON.stringify(s) : ''; };
const before = pend();
A({ action: 'markPaid', saleId: 'p1' });
const after = pend();
u = undo();
t.push(['↶ undoes Mark as Paid', u.ok && before !== after && pend() === before]);

// Payment type merge.
A({ action: 'mergePayType', from: 'Card', to: 'Cash' });
t.push(['merge changed the old row', !m.ev('objectsOf_')('_sales').some(r => r.p1type === 'Card')]);
u = undo();
t.push(['↶ undoes a payment type merge', u.ok && m.ev('objectsOf_')('_sales').some(r => r.p1type === 'Card')]);

// Book sections (kept as a setting, not a table).
const secs = () => JSON.stringify((S().sections || []).map(x => x.name));
const s0 = secs();
A({ action: 'setSections', sections: [{ id: 'big', name: 'Big Books' }, { id: 'aotm', name: 'Adventures' }, { id: 'other', name: 'Other' }, { id: 'new', name: 'Kirtan' }] });
const s1 = secs();
u = undo();
t.push(['↶ undoes a change to book sections (' + s0 + ' → ' + s1 + ' → ' + secs() + ')', u.ok && s1 !== s0 && secs() === s0]);
r = redo();
t.push(['↷ redoes it', r.ok && secs() === s1]);

// Payment QR pictures (each ~120 KB on live) are big; a change to them can still be undone.
const pic = c => 'data:image/jpeg;base64,' + c.repeat(130000);
A({ action: 'qrSave', scope: 'SEASON', rows: [{ id: 'Qa', label: 'GPay A', src: pic('A') }, { id: 'Qb', label: 'GPay B', src: pic('B') }] });
A({ action: 'qrSave', scope: 'SEASON', rows: [{ id: 'Qa', label: 'GPay A', src: pic('C') }, { id: 'Qb', label: 'GPay B', src: pic('D') }] });
const qa = () => (m.ev('objectsOf_')('_qr').find(q => q.id === 'Qa') || {}).src || '';
u = undo();
t.push(['↶ undoes a change to payment QR pictures (' + (u.error || 'ok') + ')', u.ok && qa().slice(-1) === 'A']);
r = redo();
t.push(['↷ redoes it', r.ok && qa().slice(-1) === 'C']);

// At least 20 moves back, and forward again.
const N = 25;
for (let i = 1; i <= N; i++) A({ action: 'sell', saleId: 'deep' + i, location: WH, bookId: B1, legs: cash(i), name: 'D' + i, override: true });
let okBack = true;
for (let i = N; i >= 1; i--) { u = undo(); if (!u.ok || sale('deep' + i)) { okBack = false; break; } }
t.push(['↶ goes back ' + N + ' moves, one at a time', okBack]);
let okFwd = true;
for (let i = 1; i <= N; i++) { r = redo(); if (!r.ok || !sale('deep' + i)) { okFwd = false; break; } }
t.push(['↷ comes forward ' + N + ' moves again', okFwd]);

let bad = 0;
t.forEach(([n, ok]) => { console.log((ok ? 'PASS ' : 'FAIL ') + n); if (!ok) bad++; });
console.log(bad ? bad + ' failed' : 'all ' + t.length + ' passed');
process.exitCode = bad ? 1 : 0;
