/* b380 (Gita, 8 Dec): "Printing and shipping of seasons was not done in dollars
   it was done in rupees." The books' cost on the totals card counts in the bills'
   own currency: exact rupees when the bills were rupees. */
const { T, store } = require(__dirname + '/clientsim.js');
T.setMe({ universal: true, grants: [], prefs: {} });
const sale = (id, amt) => ({ saleId: id, ts: 't', location: 'e1', type: 'SALE', bookId: 'b', qty: 1,
  p1type: 'GPay', p1cur: 'INR', p1amt: amt, p2type: '', p2cur: '', p2amt: 0, pending: false, paid: true,
  dueamt: 0, duecur: '', delivered: true, name: '', phone: '', comments: '', bundle: '' });
T.setUp({ seasonName: 'S', activeSeason: 'sA', role: 'admin', books: [{ id: 'b', name: 'Seasons', cat: 'big' }],
  payTypes: ['GPay'], currencies: ['INR', 'USD'], rates: { perUsd: { INR: 80, USD: 1 } },
  regions: [{ regionId: 'r', name: 'Madurai', whLoc: 'w', currencies: ['INR', 'USD'], books: [], counts: {}, closedAt: '', bookOrder: [] }],
  events: [{ eventId: 'e1', regionId: 'r', name: 'Mantra Beats' }],
  sales: [sale('s1', 2150), sale('s2', 2150)], costs: [{ id: 'c1', location: 'e1', cur: 'INR', amt: 400, category: 'Other', ts: 't' }],
  cash: [], stockMoves: [], org: [], outstanding: {}, qr: [], keys: { regions: {}, events: {}, sellers: {} }, allRegions: [], inventory: [] });
const BC = T.bc(); BC.at = Date.now(); BC.busy = true;
BC.sales = { s1: { u: 4.5, o: { INR: 361.22 } }, s2: { u: 4.5, o: { INR: 361.22 } } };
const t = [];
T.goTo('event', 'e1'); T.renderTotals();
const h = store['#totals'].innerHTML;
const exp = (h.match(/Expenses <\/span>([^<]*)</) || [])[1] || '', net = (h.match(/tc-net">([^<]*)</) || [])[1] || '';
console.log('   expenses:', exp, ' net:', net);
t.push(['rupee bills: Expenses is exact rupees (400 + 722.44), no ≈', /^−₹1,122\.44$/.test(exp)]);
t.push(['…and Net Sales is exact too (4,300 − 1,122.44)', /^₹3,177\.56$/.test(net)]);
BC.sales.s2 = { u: 4.5, o: { USD: 4.5 } };
T.renderTotals();
const h2 = store['#totals'].innerHTML, exp2 = (h2.match(/Expenses <\/span>([^<]*)</) || [])[1] || '';
t.push(['a bill paid in dollars still converts, with ≈', /^−≈₹/.test(exp2)]);
/* b381 (Gita, 8 Dec): "In totals by payment type --- expenses are showing in
   dollars. Expenses should show in the currency they were entered in." */
BC.sales.s2 = { u: 4.5, o: { INR: 361.22 } };
store['#payBody'] = store['#payBody'] || { innerHTML: '' };
T.renderPayments('#payBody');
const ph = store['#payBody'].innerHTML.replace(/\s+/g, ' ');
const cellsAfter = lab => { const i = ph.indexOf('>' + lab + '</div>'); if (i < 0) return []; return (ph.slice(i).match(/<div class="ptg-t[^"]*">(?:<span class="z">)?[^<]*/g) || []).slice(0, 3).map(x => x.replace(/<[^>]+>/g, '')); };
const expRow = cellsAfter('Expenses'), netRow = cellsAfter('Net Sales');
console.log('   payment-type expenses:', expRow.join(' | '), '  net:', netRow.join(' | '));
t.push(['b381 Totals by Payment Type: Expenses in rupees (−1,122.44 under INR)', expRow[0] === '−1,122.44']);
t.push(['…nothing in the USD column, and the books keep their own dollars ($14.00)', expRow[1] === '0' && /\$14\.00$/.test(expRow[2])]);
t.push(['…Net Sales in rupees 4,300 − 1,122.44 = 3,177.56', netRow[0] === '3,177.56' && netRow[1] === '0']);
const rep = T.buildReport ? String(T.buildReport('cash') || '') : '';
console.log('   report expenses line:', (rep.match(/Expenses[^\n]*/) || [''])[0]);
t.push(['…WhatsApp report Expenses line is in rupees too', /Expenses[^\n]*−₹\s?1,?122\.44(?!\d)/.test(rep)]);
/* b602 (Gita, 26 Dec): "undo that rule, and have everything show exactly as it is calculated, to the second decimal point." */
t.push(['b602 rupees show their paise in every formatter, never rounded up',
  T.cashFmt(1122.6, 'INR') === '₹1122.60' && T.cashFmt(1122, 'INR') === '₹1122.00' && T.cashTrim(1122.01, 'INR') === '₹1,122.01' && T.cashTrim(1122, 'INR') === '₹1,122' && T.fmt(2150.5, 'INR') === '2,150.50' && T.fmt(2150, 'INR') === '2,150' && T.priceFmt(99.5, 'INR') === '₹99.50' && T.priceFmt(2500, 'INR') === '₹2500']);
t.push(['…dollars and euros keep their cents', T.cashFmt(5.5, 'USD') === '$5.50' && T.cashTrim(6283.99, 'EUR').startsWith('6,283.99') && T.fmt(2.25) === '2.25']);
t.forEach(([n, ok]) => console.log((ok ? 'PASS ' : 'FAIL ') + n));
const bad = t.filter(x => !x[1]).length;
console.log(bad ? bad + ' failed' : 'all ' + t.length + ' passed');
process.exitCode = bad ? 1 : 0;
