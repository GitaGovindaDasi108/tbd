/* b462 (Gita, 17 Dec 2026): a pre-order spreadsheet (Google Form responses)
   keeps the app's pre-orders up to date: rows become pre-orders at the region
   named in the city column; payment No = pending, handed over No = to deliver;
   a changed field changes the pre-order, a deleted row deletes it; anything
   missing reads Unknown. Every seller of the season sees the list and may mark
   paid / delivered; a visit that changes nothing writes nothing. */
const m = require(__dirname + '/mini.js');
m.init();
global.Utilities.getUuid = () => Math.random().toString(36).slice(2, 10) + Math.random().toString(36).slice(2, 10) + '-0000-0000';
const t = [];
const st0 = m.call({ action: 'getState' }).state;
const SA = st0.activeSeason, B1 = st0.books[0].id;
const A = p => m.call(Object.assign({ season: SA, by: 'Gita' }, p));
const S = () => A({ action: 'getState' }).state;
let r = A({ action: 'createRegion', name: 'Delhi', currencies: 'INR,USD', regionId: 'rg_delhi', whLoc: 'wh_delhi' });
A({ action: 'createRegion', name: 'Mumbai', currencies: 'INR,USD', regionId: 'rg_mum', whLoc: 'wh_mum' });
A({ action: 'setPrices', regionId: 'rg_delhi', prices: { [B1]: { INR: 2500 } } });
A({ action: 'createEvent', name: 'Delhi Kirtan', regionId: 'rg_delhi', eventId: 'ev_dk' });
A({ action: 'createEvent', name: 'Mumbai Talk', regionId: 'rg_mum', eventId: 'ev_mt' });
A({ action: 'adjustStockBulk', location: 'wh_delhi', items: [{ bookId: B1, delta: 5 }], override: true });
A({ action: 'adjustStockBulk', location: 'ev_mt', items: [{ bookId: B1, delta: 5 }], override: true });
r = A({ action: 'poSheetSet', seasonId: SA, bookId: B1, url: 'https://docs.google.com/spreadsheets/d/127x05oEh2nvcPjD9mheAhlIbAjy5_Fu7HqP3OcBI2gg/edit', title: 'India pre-orders' });
t.push(['Universal connects a sheet and gets its key (' + (r.error || 'ok') + ')', r.ok && /^pk/.test(r.result.key)]);
const KEY = r.result.key, ID = r.result.id;
const H = ['Timestamp', 'Your Legal Name', 'Your Spiritual Name (if initiated)', 'Your Email', 'Your Phone number', 'Number of books', 'I will pick up the book in this city', 'payment', 'Book Handed over', 'Remarks'];
let rows = [
  ['12/3/2026 23:01:35', 'Ritika Garg', 'Gopi mandala dasi', 'r@x.com', '8377849423', '1', 'Delhi', 'No', 'No', 'Will pay cash in Delhi'],
  ['12/5/2026 18:28:13', 'Deeksha Sharma', '', 'd@x.com', '7303072641', '2', 'Delhi', 'yes', 'No'],
  ['12/15/2026 21:58:12', 'Madhav Joshi', 'Madhav Carana Dasa', 'm@x.com', '9920434542', '1', 'Mumbai', 'No', 'No', 'cash in Mumbai'],
  ['12/18/2026 0:09:42', '', '', '', '', '', '', '', ''],
  ['12/18/2026 0:10:00', 'Saanya', '', 's@x.com', '+44 7437', '1', 'Surat']
];
const sync = () => m.call({ action: 'poSheetSync', key: KEY, header: H, rows });
r = sync();
const po = () => S().poSheet || { items: [] };
const item = n => po().items.find(x => x.name.indexOf(n) === 0);
const sales = () => S().sales || [];
t.push(['first visit brings every row in (' + (r.error || JSON.stringify(r.result && r.result.changed)) + ')', r.ok && po().items.length === 5]);
const rg = item('Ritika');
t.push(['legal + spiritual name, phone, email, remarks, Delhi warehouse, pending at the Delhi price',
  rg && rg.name === 'Ritika Garg (Gopi mandala dasi)' && rg.phone === '8377849423' && rg.email === 'r@x.com' && rg.loc === 'wh_delhi' &&
  rg.paid === 0 && rg.handed === 0 && rg.amt === 2500 && rg.cur === 'INR' && rg.comments === 'Will pay cash in Delhi']);
const sale0 = sales().find(s => s.saleId === rg.ids[0]);
t.push(['it is a real pending pre-order in Delhi’s records', sale0 && sale0.type === 'PREORDER' && sale0.pending && sale0.location === 'wh_delhi']);
const dk = item('Deeksha');
t.push(['2 books = 2 pre-orders in one multi-book sale, paid', dk && dk.qty === 2 && dk.paid === 2 && dk.ids.length === 2 && dk.bundle === dk.id]);
const unk = po().items.find(x => x.name === 'Unknown');
t.push(['a row with nothing but its time: Unknown name, phone, email, place', unk && unk.phone === 'Unknown' && unk.email === 'Unknown' && unk.city === 'Unknown']);
t.push(['a city with no region (Surat) shows Unknown too', item('Saanya') && item('Saanya').city === 'Unknown']);
// Nothing changed: nothing written.
const before = JSON.stringify(S().sales);
r = sync();
t.push(['a visit with no changes changes nothing', r.ok && r.result.changed === 0 && JSON.stringify(S().sales) === before]);
// Sheet edits.
rows[0][7] = 'yes'; rows[0][4] = '999'; rows[2][6] = 'Delhi';
r = sync();
const rg2 = item('Ritika'), mj = item('Madhav');
t.push(['payment yes in the sheet marks it paid; phone follows (' + (r.error || r.result.summary) + ')', rg2.paid === 1 && rg2.phone === '999']);
t.push(['changing the city moves it to that region', mj.loc === 'wh_delhi']);
rows[1][5] = '3';
sync();
t.push(['3 books now: a third pre-order joins the sale', item('Deeksha').qty === 3]);
rows[1][5] = '1';
sync();
t.push(['back to 1 book: one pre-order, no longer a multi-book sale', item('Deeksha').qty === 1 && item('Deeksha').bundle === '']);
rows[0][8] = 'yes';
sync();
const inv = (loc) => ((S().inventory || []).find(i => i.location === loc && i.bookId === B1) || {}).qty;
t.push(['handed over yes: delivered from the Delhi warehouse (5 -> 4)', item('Ritika').handed === 1 && inv('wh_delhi') === 4]);
// b574: a seller at a Mumbai event sees Mumbai's only, and marks one paid and delivered.
rows[2][6] = 'Mumbai'; sync();
const key = A({ action: 'setKey', kind: 'event', id: 'ev_mt' }).result;
const L = p => m.call(Object.assign({ k: key, by: 'Seller' }, p));
const ls = L({ action: 'getState' }).state;
t.push(['a Mumbai seller sees only Mumbai’s pre-orders on the sheet', ls && ls.poSheet && ls.poSheet.items.length === 1 && ls.poSheet.items[0].city === 'Mumbai']);
r = L({ action: 'markPaid', saleId: item('Deeksha').ids[0], payType: 'Cash' });
t.push(['…and may not mark a Delhi one paid', !r.ok]);
const mj2 = item('Madhav');
r = L({ action: 'markPaid', saleId: mj2.ids[0], payType: 'Cash' });
t.push(['…and may mark a Mumbai one paid (' + (r.error || 'ok') + ')', r.ok && item('Madhav').paid === 1]);
r = L({ action: 'markDelivered', saleId: mj2.ids[0], fromStock: true, fromLoc: 'ev_mt' });
t.push(['…and delivered from their own event’s books (' + (r.error || 'ok') + ')', r.ok && item('Madhav').handed === 1 && inv('ev_mt') === 4]);
r = L({ action: 'markDelivered', saleId: item('Deeksha').ids[0], fromStock: true, fromLoc: 'wh_delhi' });
t.push(['…but not from another region’s shelf', !r.ok]);
r = L({ action: 'deleteSale', saleId: item('Saanya').ids[0] });
t.push(['…and may not delete it', !r.ok]);
// The sheet still says No for Madhav: the app keeps paid + delivered and tells the sheet.
r = sync();
const bk = (r.result.back || []).find(b => b.row === 4);
t.push(['the app stays ahead; the sheet is told to write yes / yes', r.ok && item('Madhav').paid === 1 && bk && bk.pay === 'yes' && bk.handed === 'yes']);
// Deleting a row deletes its pre-order.
rows.splice(4, 1);
r = sync();
t.push(['a row deleted from the sheet deletes its pre-order (' + (r.error || r.result.summary) + ')', !item('Saanya') && po().items.length === 4]);
// An empty sheet deletes nothing.
const keep = rows; rows = [];
r = sync();
t.push(['an empty sheet deletes nothing and warns', r.ok && po().items.length === 4 && /none were deleted/.test(r.result.warn)]);
rows = keep;
r = m.call({ action: 'poSheetSync', key: 'pkwrongwrongwrongwrong', header: H, rows });
t.push(['a wrong key is refused', !r.ok]);
r = L({ action: 'poSheetSet', seasonId: SA, bookId: B1 });
t.push(['a seller cannot connect a sheet', !r.ok]);
t.forEach(([n, ok]) => console.log((ok ? 'PASS ' : 'FAIL ') + n));
const bad = t.filter(x => !x[1]).length;
console.log(bad ? bad + ' failed' : 'all ' + t.length + ' passed');
process.exitCode = bad ? 1 : 0;
