/* b427 (Gita, 16 Dec): "If I only have seller permissions, I should not be able to edit any sales other
   than my own." On the practice server (core.js switches it on); Event Leads and up are not limited. */
const m = require(__dirname + '/mini.js');
m.init();
const t = [];
const st0 = m.call({ action: 'getState' }).state, SA = st0.activeSeason, W = st0.regions[0].whLoc, B = st0.books[0].id;
m.call({ action: 'adjustStockBulk', location: W, items: [{ bookId: B, delta: 5 }], override: true, season: SA });
m.call({ action: 'sell', saleId: 'SX', location: W, bookId: B, legs: [{ type: 'Cash', cur: 'EUR', amt: 10 }], season: SA });
m.ev("dbUpdate_('_sales', { saleId: 'SX' }, { soldById: 'gita@example.com', soldBy: 'Gita' })");
m.call({ action: 'sell', saleId: 'SY', location: W, bookId: B, legs: [{ type: 'Cash', cur: 'EUR', amt: 10 }], season: SA });
m.ev("dbUpdate_('_sales', { saleId: 'SY' }, { soldById: 'sam@example.com', soldBy: 'Sam' })");
const check = (who, action, p) => { try { m.ev('assertAllowed_(' + JSON.stringify(who) + ', ' + JSON.stringify(action) + ', ' + JSON.stringify(p) + ')'); return 'ok'; } catch (e) { return e.message; } };
const sam = { role: 'seller', email: 'sam@example.com', name: 'Sam', eventId: W, eventIds: [W] };
m.ev('setSellerOwnOn_(false)');   // b454: on everywhere now; the switch still turns it off
t.push(['off: a seller is not limited', check(sam, 'editSaleNotes', { saleId: 'SX' }) === 'ok' || !/only the sales you made/.test(check(sam, 'editSaleNotes', { saleId: 'SX' }))]);
m.ev('setSellerOwnOn_(true)');
t.push(['on (practice): someone else\'s sale is refused', /only the sales you made/.test(check(sam, 'editSaleNotes', { saleId: 'SX' })) && /only the sales you made/.test(check(sam, 'deleteSale', { saleId: 'SX' }))]);
t.push(['…their own is not', !/only the sales you made/.test(check(sam, 'editSaleNotes', { saleId: 'SY' }))]);
t.push(['…an Event Lead is not limited', !/only the sales you made/.test(check(Object.assign({}, sam, { eventLead: true }), 'deleteSale', { saleId: 'SX' }))]);
t.push(['…an admin is not limited', check({ role: 'admin' }, 'deleteSale', { saleId: 'SX' }) === 'ok']);
let bad = 0; t.forEach(([n, ok]) => { if (!ok) bad++; console.log((ok ? '  ok  ' : '  FAIL ') + n); });
console.log('sellerown427: ' + (bad ? bad + ' failed' : 'all ' + t.length + ' passed')); process.exit(bad ? 1 : 0);
