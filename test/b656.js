/* node test/b656.js
   b656 (Gita, 28 Dec 2026, 1:52 PM IST): Ritika's sheet pre-order, delivered with cash at an event after it had been taken back
   to the To Do, went back to unpaid and not handed over at the sheet's next visit. The app's own write-back ("No", written
   while it sat in the To Do) was read as the sheet changing. Made-up names. */
const m = require(__dirname + '/mini.js');
m.init(); m.ev('setPoBack_(true); setPoPay_(true)');   // as live (core.js)
global.Utilities.getUuid = () => Math.random().toString(36).slice(2, 10) + Math.random().toString(36).slice(2, 10) + '-0000-0000';
const t = [];
const st0 = m.call({ action: 'getState' }).state;
const SA = st0.activeSeason, B1 = st0.books[0].id;
const A = p => m.call(Object.assign({ season: SA, by: 'Gita' }, p));
const S = () => A({ action: 'getState' }).state;
A({ action: 'createRegion', name: 'Delhi', currencies: 'INR', regionId: 'rg_delhi', whLoc: 'wh_delhi' });
A({ action: 'setPrices', regionId: 'rg_delhi', prices: { [B1]: { INR: 2500 } } });
A({ action: 'adjustStockBulk', location: 'wh_delhi', items: [{ bookId: B1, delta: 5 }], override: true, movePrefix: 'M1' });
let r = A({ action: 'poSheetSet', seasonId: SA, bookId: B1, url: 'https://docs.google.com/spreadsheets/d/127x05oEh2nvcPjD9mheAhlIbAjy5_Fu7HqP3OcBI2gg/edit', title: 'Pre-orders' });
const KEY = r.result.key;
const H = ['Timestamp', 'Your Legal Name', 'Your Spiritual Name (if initiated)', 'Your Email', 'Your Phone number', 'Number of books',
  'I will pick up the book in this city', 'payment', 'Payment Type', 'Book Handed over', 'Remarks'];
const rows = [['12/3/2026 23:01:35', 'Asha One', 'Dasi One', 'a1@x.com', '1000000001', '1', 'Delhi', 'No', '', 'No', 'Will pay cash in Delhi']];
// The sheet's own script writes back what the app sends, as it does for real.
const sync = () => { const r = m.call({ action: 'poSheetSync', key: KEY, header: H, rows }); ((r.result || {}).back || []).forEach(b => { rows[0][7] = b.pay; rows[0][9] = b.handed; }); return r; };
const one = () => (S().sales || []).find(s => s.email === 'a1@x.com');
sync();
const id = one().saleId;
const deliver = () => A({ action: 'markDelivered', saleId: id, fromStock: true, fromLoc: 'wh_delhi', payType: 'Cash' });
deliver(); sync();
t.push(['delivered and paid; the sheet gets "yes"', rows[0][7] === 'yes' && rows[0][9] === 'yes' && !one().pending]);
A({ action: 'deleteSale', saleId: id, poBack: true }); sync();
t.push(['taken back to the To Do: pending, and the sheet gets "No"', one().pending && !one().delivered && rows[0][7] === 'No' && rows[0][9] === 'No']);
deliver(); r = sync();
let x = one();
t.push(['delivered again: still paid and handed over after the sheet visits (' + JSON.stringify({ p: x.pending, d: x.delivered, t: x.type }) + ')', !x.pending && x.delivered && x.type === 'SALE']);
sync(); x = one();
t.push(['and after one more visit', !x.pending && x.delivered && rows[0][7] === 'yes' && rows[0][9] === 'yes']);
// The sheet changing its own mind still counts.
rows[0][7] = 'No'; sync(); x = one();
t.push(['the sheet itself set back to "No": unpaid in the app', x.pending]);
t.forEach(([n, ok]) => console.log((ok ? 'PASS ' : 'FAIL ') + n));
const bad = t.filter(x => !x[1]).length;
console.log(bad ? bad + ' failed' : 'all ' + t.length + ' passed');
process.exitCode = bad ? 1 : 0;
