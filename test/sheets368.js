/* b368 (Gita, 2026-12-07): "On the google sheets - the currency amount and type
   of currency need to be in two separate columns. please fix this for all
   spreadsheets." */
const m = require(__dirname + '/mini.js');
m.init();
const t = [];
const st0 = m.call({ action: 'getState' }).state;
const SA = st0.activeSeason, WH = st0.regions[0].whLoc, B1 = st0.books[0].id;
const A = p => m.call(Object.assign({ season: SA, by: 'Gita' }, p));
A({ action: 'adjustStockBulk', location: WH, items: [{ bookId: B1, delta: 10 }], override: true });
A({ action: 'sell', saleId: 's1', location: WH, bookId: B1, legs: [{ type: 'Cash', cur: 'PLN', amt: 50 }], name: 'One', override: true });
A({ action: 'sell', saleId: 's2', location: WH, bookId: B1, legs: [{ type: 'Cash', cur: 'PLN', amt: 20 }, { type: 'Card', cur: 'PLN', amt: 30 }], name: 'Split', override: true });
A({ action: 'sell', saleId: 's3', location: WH, bookId: B1, legs: [{ type: 'Cash', cur: 'PLN', amt: 20 }, { type: 'Cash', cur: 'EUR', amt: 5 }], name: 'Mixed', override: true });
A({ action: 'donate', saleId: 'd1', location: WH, legs: [{ type: 'Cash', cur: 'EUR', amt: 7 }], name: 'Giver', override: true });
const q = A({ action: 'sell', saleId: 'p1', type: 'PREORDER', location: WH, bookId: B1, legs: [{ type: 'Cash', cur: 'PLN', amt: 15 }], name: 'Later', override: true });
m.sync(true);
const grids = [];
const ss = SpreadsheetApp;
ss.getActive().getSheets().forEach(sh => grids.push(['master/' + sh.getName(), sh.grid]));
Object.keys(ss._files).forEach(id => ss._files[id].getSheets().forEach(sh => grids.push([ss._files[id].getName() + '/' + sh.getName(), sh.grid])));
let tables = 0, bad = [];
grids.forEach(([name, g]) => {
  g.forEach((row, i) => {
    const ai = row.indexOf('Amount');
    if (ai < 0) return;
    tables++;
    if (row[ai + 1] !== 'Currency') { bad.push(name + ' row ' + (i + 1) + ': no Currency column after Amount'); return; }
    for (let j = i + 1; j < g.length && g[j] && g[j].some(v => v !== '' && v != null) && g[j].indexOf('Amount') < 0; j++) {
      const v = g[j][ai];
      if (/[A-Z]{3}/.test(String(v))) bad.push(name + ' row ' + (j + 1) + ': amount still holds a currency (' + v + ')');
    }
  });
});
const all = grids.flatMap(([n, g]) => g.map(r => r.map(String).join('|')));
t.push(['every table with an Amount column has a Currency column right after it (' + tables + ' tables)', tables > 0 && !bad.length]);
if (bad.length) console.log(bad.slice(0, 8).join('\n'));
t.push(['one payment: the amount is a plain number, the currency beside it', all.some(r => /\|50\|PLN\|/.test(r))]);
t.push(['split payment in one currency: "20 + 30" and PLN once', all.some(r => /\|20 \+ 30\|PLN\|/.test(r))]);
t.push(['two currencies: "20 + 5" and "PLN + EUR"', all.some(r => /\|20 \+ 5\|PLN \+ EUR\|/.test(r))]);
t.push(['donation: 7 and EUR', all.some(r => /\|7\|EUR\|/.test(r))]);
let n = 0;
t.forEach(([s, ok]) => { console.log((ok ? 'PASS ' : 'FAIL ') + s); if (!ok) n++; });
console.log(n ? n + ' failed' : 'all ' + t.length + ' passed');
process.exitCode = n ? 1 : 0;
