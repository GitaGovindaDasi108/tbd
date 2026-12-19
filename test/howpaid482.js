/* b482 (Gita, 19 Dec 2026): "There is now a new column on the sheet that says how the person paid.
   Can you have the integration add this information to their data?" The pre-order sheet's
   "how they paid" column becomes the pre-order's payment type. */
const m = require(__dirname + '/mini.js');
m.init();
global.Utilities.getUuid = () => Math.random().toString(36).slice(2, 10) + Math.random().toString(36).slice(2, 10) + '-0000-0000';
const t = [];
const st0 = m.call({ action: 'getState' }).state;
const SA = st0.activeSeason, B1 = st0.books[0].id;
const A = p => m.call(Object.assign({ season: SA, by: 'Gita' }, p));
const S = () => A({ action: 'getState' }).state;
A({ action: 'createRegion', name: 'Delhi', currencies: 'INR,USD', regionId: 'rg_delhi', whLoc: 'wh_delhi' });
A({ action: 'setPrices', regionId: 'rg_delhi', prices: { [B1]: { INR: 2500 } } });
let r = A({ action: 'poSheetSet', seasonId: SA, bookId: B1, url: 'https://docs.google.com/spreadsheets/d/127x05oEh2nvcPjD9mheAhlIbAjy5_Fu7HqP3OcBI2gg/edit', title: 'India pre-orders' });
const KEY = r.result.key;
const H0 = ['Timestamp', 'Your Legal Name', 'Your Email', 'Your Phone number', 'Number of books', 'City', 'payment', 'Book Handed over'];
const H = ['Timestamp', 'Your Legal Name', 'Your Email', 'Your Phone number', 'Number of books', 'City', 'Payment method', 'payment', 'Book Handed over'];
let rows = [
  ['12/3/2026 23:01:35', 'Ritika Garg', 'r@x.com', '8377849423', '1', 'Delhi', 'yes', 'No'],
  ['12/5/2026 18:28:13', 'Deeksha Sharma', 'd@x.com', '7303072641', '2', 'Delhi', 'yes', 'No'],
  ['12/6/2026 10:00:00', 'Madhav Joshi', 'm@x.com', '9920434542', '1', 'Delhi', 'No', 'No']
];
const sync = (h, rs) => m.call({ action: 'poSheetSync', key: KEY, header: h, rows: rs });
const sales = () => S().sales || [];
const of = email => sales().filter(s => s.email === email);
r = sync(H0, rows);
t.push(['before the column: paid rows read Unknown', of('r@x.com')[0].p1type === 'Unknown']);
// The column is added, before the yes/No payment column.
rows = rows.map((x, i) => x.slice(0, 6).concat([['cash ', 'Cash', ''][i]], x.slice(6)));
r = sync(H, rows);
t.push(['"Payment method" is not taken for the yes/No column (' + (r.error || r.result.summary) + ')', r.ok && of('m@x.com')[0].pending]);
t.push(['an existing Unknown takes the sheet’s type, spelt as the app spells it (cash → Cash)', of('r@x.com')[0].p1type === 'Cash']);
t.push(['every book of a multi-book row takes it', of('d@x.com').length === 2 && of('d@x.com').every(s => s.p1type === 'Cash')]);
r = sync(H, rows);
t.push(['a visit with no changes changes nothing', r.ok && r.result.changed === 0]);
// A type chosen in the app is kept on the first visit, then the sheet wins for what changes in the sheet.
rows[2][6] = 'Card'; rows[2][7] = 'yes';
r = sync(H, rows);
t.push(['marked paid in the sheet with a type: paid by that type', !of('m@x.com')[0].pending && of('m@x.com')[0].p1type === 'Card']);
rows[0][6] = 'PayPal';
r = sync(H, rows);
t.push(['a type changed in the sheet changes the pre-order', of('r@x.com')[0].p1type === 'PayPal']);
rows.push(['12/7/2026 9:00:00', 'Saanya', 's@x.com', '+44 7437', '1', 'Delhi', 'Zelle', 'yes', 'No']);
r = sync(H, rows);
t.push(['a new paid row comes in with its type', of('s@x.com')[0] && of('s@x.com')[0].p1type === 'Zelle']);
t.forEach(([n, ok]) => console.log((ok ? 'PASS ' : 'FAIL ') + n));
const bad = t.filter(x => !x[1]).length;
console.log(bad ? bad + ' failed' : 'all ' + t.length + ' passed');
process.exitCode = bad ? 1 : 0;
