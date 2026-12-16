/* b429 (Gita, 16 Dec): "If a transfer logs a shipping cost, and the transfer is deleted, the shipping cost
   should also be deleted. In addition, if something is deleted back to the level of a transfer (even if the
   book was sold), everything following that transfer should be deleted." The second is practice only
   (core.js switches it on): what followed is taken back newest first, as much as is needed. */
const m = require(__dirname + '/mini.js');
m.init();
const t = [];
const st0 = m.call({ action: 'getState' }).state, SA = st0.activeSeason, R = st0.regions[0], W = R.whLoc, B = st0.books[0].id;
m.call({ action: 'createEvent', eventId: 'ev_c', name: 'Mela', regionId: R.regionId, season: SA });
m.call({ action: 'adjustStockBulk', location: W, items: [{ bookId: B, delta: 10 }], override: true, season: SA });
const q = loc => { const r = (m.call({ action: 'getState', season: SA }).state.inventory || []).find(x => x.location === loc && x.bookId === B); return r ? Number(r.qty) : 0; };
const actOf = re => m.ev("JSON.stringify(objectsOf_('_activity').filter(function(e){ return !e.undoneAt && String(e.undo||'').indexOf('moves')>=0; }).map(function(e){ return {id:e.id, moves:String(e.moves||''), text:String(e.text)}; }))");
const exp = (id, link) => m.ev("dbEnsure_('_expenses', ['id','bookLink','amt','cur']); dbInsert_('_expenses', { id: '" + id + "', bookLink: '" + JSON.stringify(link) + "', amt: 50, cur: 'EUR' })");
const has = id => m.ev("objectsOf_('_expenses').some(function(x){ return String(x.id)==='" + id + "'; })");
// 1. A plain undo takes the transfer's shipping cost with it.
m.call({ action: 'transferMulti', moves: [{ from: W, to: 'ev_c', bookId: B, qty: 2 }], movePrefix: 'MZ', season: SA });
exp('X0', { k: 'tx', src: 'm:MZ' }); exp('XK', { k: 'tx', src: 'm:OTHER' });
let A = JSON.parse(actOf()).find(e => /MZ_/.test(e.moves));
const u0 = m.call({ action: 'undoActivity', id: A.id, season: SA });
t.push(['the plain undo works', u0.ok]);
t.push(['undoing a transfer deletes its shipping cost', !has('X0') && q('ev_c') === 0 && q(W) === 10]);
t.push(['…and no one else\'s', has('XK')]);
t.push(['…the log says so', /shipping cost was deleted too/.test(m.ev("JSON.stringify(objectsOf_('_activity').map(function(e){return String(e.text)}))"))]);
// 2. Sold and moved on since: refused unless asked, and only in practice.
m.call({ action: 'transferMulti', moves: [{ from: W, to: 'ev_c', bookId: B, qty: 6 }], movePrefix: 'MA', season: SA });
exp('X1', { k: 'tx', src: 'm:MA' });
for (let i = 1; i <= 3; i++) m.call({ action: 'sell', saleId: 'SC' + i, location: 'ev_c', bookId: B, legs: [{ type: 'Cash', cur: 'EUR', amt: 10 }], season: SA });
m.call({ action: 'transferMulti', moves: [{ from: 'ev_c', to: W, bookId: B, qty: 2 }], movePrefix: 'MB', season: SA });
A = JSON.parse(actOf()).find(e => /MA_/.test(e.moves));
const tryUndo = p => { const o = m.call(Object.assign({ action: 'undoActivity', id: A.id, season: SA }, p)); return o.ok ? 'ok' : String(o.error); };
t.push(['live: still refused when the books were sold (' + tryUndo({ cascade: true }).slice(0, 40) + ')', /not enough/.test(tryUndo({ cascade: true }))]);
m.ev('setCascadeOn_(true)');
t.push(['practice, not asked: refused', /not enough/.test(tryUndo({}))]);
const r = tryUndo({ cascade: true });
const sales = m.ev("objectsOf_('_sales').filter(function(x){ return /^SC/.test(String(x.saleId)); }).length");
t.push(['practice, asked: undone (' + r + ')', r === 'ok']);
t.push(['…the later transfer and the 3 sales are taken back, all books home (W ' + q(W) + ', event ' + q('ev_c') + ', sales ' + sales + ')', q(W) === 10 && q('ev_c') === 0 && Number(sales) === 0]);
t.push(['…its shipping cost went too', !has('X1')]);
const txt = m.ev("JSON.stringify(objectsOf_('_activity').map(function(e){return String(e.text)}))");
t.push(['…the log names what was taken back', /Also taken back: .*a sale of/.test(txt) && /the transfer of 2/.test(txt)]);
t.push(['…and the later transfer\'s own line shows undone', m.ev("objectsOf_('_activity').filter(function(e){ return String(e.moves||'').indexOf('MB_')>=0; }).every(function(e){ return !!e.undoneAt; })") === true]);
let bad = 0; t.forEach(([n, ok]) => { if (!ok) bad++; console.log((ok ? '  ok  ' : '  FAIL ') + n); });
console.log('cascade429: ' + (bad ? bad + ' failed' : 'all ' + t.length + ' passed')); process.exit(bad ? 1 : 0);
