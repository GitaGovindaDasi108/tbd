/* b485 (Gita, 19 Dec 2026, 6:43 PM IST): "Please fill out payment type from the pre-order spreadsheet from the
   Payment Type column I." Her sheet's own headings, in her order: H "payment" (yes/No), I "Payment Type"
   (gpay, cash, or blank). Names and numbers below are made up. */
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
A({ action: 'setPayTypes', kind: 'region', id: 'rg_delhi', types: ['Cash', 'GPay', 'Card', 'Other', 'Gift'] });
let r = A({ action: 'poSheetSet', seasonId: SA, bookId: B1, url: 'https://docs.google.com/spreadsheets/d/127x05oEh2nvcPjD9mheAhlIbAjy5_Fu7HqP3OcBI2gg/edit', title: 'India pre-orders' });
const KEY = r.result.key;
const H = ['Timestamp', 'Your Legal Name', 'Your Spiritual Name (if initiated)', 'Your Email', 'Your Phone number', 'Number of books',
  'I will pick up the book in this city', 'payment', 'Payment Type', 'Book Handed over', 'Remarks'];
const rows = [
  ['12/3/2026 23:01:35', 'Asha One', 'Dasi One', 'a1@x.com', '1000000001', '1', 'Delhi', 'No', '', 'No', 'Will pay cash in Delhi'],
  ['12/5/2026 18:28:13', 'Asha Two', '', 'a2@x.com', '1000000002', '1', 'Delhi', 'yes', 'gpay', 'No', ''],
  ['12/15/2026 21:58:12', 'Asha Three', 'Das Three', 'a3@x.com', '1000000003', '1', 'Delhi', 'No', 'cash', 'No', 'Will pay in cash'],
  ['12/18/2026 0:09:42', 'Asha Four', '', 'a4@x.com', '1000000004', '1', 'Delhi', 'yes', 'gpay', 'yes', 'shipped']
];
const sync = rs => m.call({ action: 'poSheetSync', key: KEY, header: H, rows: rs });
const of = email => (S().sales || []).filter(s => s.email === email);
r = sync(rows);
t.push(['her sheet reads (' + (r.error || r.result.summary) + ')', r.ok]);
t.push(['"gpay" in Payment Type becomes the app’s GPay (' + of('a2@x.com').map(s => s.p1type) + ')', of('a2@x.com')[0].p1type === 'GPay']);
t.push(['paid and handed over: GPay too', of('a4@x.com')[0].p1type === 'GPay' && !of('a4@x.com')[0].pending]);
t.push(['"No" in payment stays pending, whatever Payment Type says', of('a3@x.com')[0].pending && of('a1@x.com')[0].pending]);
t.push(['"payment" (H) is still the yes/No column, not Payment Type', !of('a2@x.com')[0].pending]);
rows[2][7] = 'yes';
r = sync(rows);
t.push(['marked yes later: paid by Cash, from Payment Type (' + of('a3@x.com').map(s => s.p1type) + ')', !of('a3@x.com')[0].pending && of('a3@x.com')[0].p1type === 'Cash']);
t.forEach(([n, ok]) => console.log((ok ? 'PASS ' : 'FAIL ') + n));
const bad = t.filter(x => !x[1]).length;
console.log(bad ? bad + ' failed' : 'all ' + t.length + ' passed');
process.exitCode = bad ? 1 : 0;
