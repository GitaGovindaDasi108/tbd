/* node test/b676.js   (real server code)
   b676 (Gita, 28 Dec 2026: "Donations, Discount, Sales + Shipping - these should always fire when it is their time to fire, even
   when something is being edited"; "When I change information, only the information I changed is updated. Nothing else is
   duplicated, recreated, or deleted."): the buyer's shipping, a donation and a discount with Payment Pending and Partial
   Payment, and an edit of a multiple book sale that writes only what changed. Made-up names. */
const m = require(__dirname + '/mini.js');
m.init();
const t = [], ck = (n, ok, why) => t.push([n + (ok ? '' : ' ' + JSON.stringify(why)), !!ok]);
const st0 = m.call({ action: 'getState' }).state, SA = st0.activeSeason, [B1, B2, B3] = st0.books.map(b => b.id);
const A = p => m.call(Object.assign({ season: SA, by: 'Gita' }, p)), S = () => A({ action: 'getState' }).state;
const rows = b => (S().sales || []).filter(s => s.bundle === b).sort((x, y) => x.saleId < y.saleId ? -1 : 1), by = (b, id) => rows(b).find(s => s.saleId === id) || {};
const qty = b => ((S().inventory || []).find(i => i.location === 'wh_d' && i.bookId === b) || {}).qty || 0;
const J = x => JSON.stringify(x), one = (b, pre) => ({ bookId: b, pre: !!pre }), leg = (type, amt) => [{ type, cur: 'INR', amt }];
A({ action: 'createRegion', name: 'Delhi', currencies: 'INR', regionId: 'rg_d', whLoc: 'wh_d' });
A({ action: 'setPrices', regionId: 'rg_d', prices: { [B1]: { INR: 2500 }, [B2]: { INR: 2500 }, [B3]: { INR: 2500 } } });
A({ action: 'adjustStockBulk', location: 'wh_d', items: [B1, B2, B3].map(b => ({ bookId: b, delta: 5 })), override: true, movePrefix: 'M1' });
const sell = (id, p) => A(Object.assign({ action: 'sellBundle', keepBundleId: id, location: 'wh_d', name: 'Asha', comments: '' }, p));
const edit = (id, p) => A(Object.assign({ action: 'editBundle', bundle: id, location: 'wh_d', name: 'Asha', comments: '' }, p));

// Payment Pending, 2500 + 300 shipping, one book.
let r = sell('Bp', { items: [one(B1)], legs: leg('Pending', 2800), pending: true, extraDon: 300, extraShip: true });
ck('pending: the book 2500 and the shipping 300 are both waiting', r.ok && Number(by('Bp', 'Bp_0').p1amt) === 2500 && Number(by('Bp', 'Bp_s').p1amt) === 300 && rows('Bp').every(x => x.pending && !x.paid), [r.error, rows('Bp')]);
r = A({ action: 'markPaidBundle', bundle: 'Bp', payType: 'Cash' });
ck('marked paid: both are, in Cash', r.ok && rows('Bp').every(x => !x.pending && x.p1type === 'Cash'), rows('Bp'));
r = edit('Bp', { items: [one(B1)], legs: leg('Pending', 2800), pending: true, extraDon: 300, extraShip: true });
ck('edited back to Payment Pending: the shipping stays', r.ok && rows('Bp').length === 2 && rows('Bp').every(x => x.pending) && Number(by('Bp', 'Bp_s').p1amt) === 300, [r.error, rows('Bp')]);
r = edit('Bp', { items: [one(B1)], legs: leg('Cash', 2500), extraDon: 0 });
ck('the shipping taken off: one book stays, as a sale', r.ok && rows('Bp').length === 1 && Number(by('Bp', 'Bp_0').p1amt) === 2500, [r.error, rows('Bp')]);

// Partial Payment: 1000 paid, 1800 owed, of 2500 + 300 shipping.
r = sell('Bq', { items: [one(B1)], legs: leg('Cash', 1000), dueamt: 1800, duecur: 'INR', extraDon: 300, extraShip: true });
ck('part paid: the book has 1000 paid and 1500 owed, the shipping 300 owed', r.ok && Number(by('Bq', 'Bq_0').p1amt) === 1000 && Number(by('Bq', 'Bq_0').dueamt) === 1500 && Number(by('Bq', 'Bq_s').p1amt) === 0 && Number(by('Bq', 'Bq_s').dueamt) === 300, [r.error, rows('Bq')]);
const q0 = J(rows('Bq')); r = edit('Bq', { items: [one(B1)], legs: leg('Cash', 1000), dueamt: 1800, duecur: 'INR', extraDon: 300, extraShip: true });
ck('saved again untouched: nothing changes', r.ok && J(rows('Bq')) === q0, [r.error, rows('Bq')]);
r = A({ action: 'instPay', bundle: 'Bq', payType: 'UPI', amt: 1800, cur: 'INR' });
const got = rows('Bq').reduce((n, x) => n + [Number(x.p1amt) || 0, Number(x.p2amt) || 0].concat((x.pmore || []).map(l => l.amt)).reduce((a, c) => a + c, 0), 0);
ck('the 1800 paid: 2800 in all, nothing owed', r.ok && got === 2800 && rows('Bq').every(x => x.paid && !Number(x.dueamt)), [r.error, got, rows('Bq')]);
r = sell('Br', { items: [one(B1), one(B2)], legs: leg('Cash', 5200), dueamt: 100, duecur: 'INR', extraDon: 300 });
ck('part paid, more extra than owed: 100 owed and 200 paid of the donation', r.ok && Number(by('Br', 'Br_d').dueamt) === 100 && Number(by('Br', 'Br_d').p1amt) === 200, [r.error, rows('Br')]);
r = sell('Bz', { items: [one(B1), one(B2)], legs: leg('Pending', 4500), pending: true, disc: 500 });
ck('a discount with Payment Pending', r.ok && rows('Bz').reduce((n, x) => n + Number(x.disc), 0) === 500, rows('Bz'));
A({ action: 'deleteBundle', bundle: 'Bz' }); A({ action: 'deleteBundle', bundle: 'Br' });

// An edit touches only what was changed.
sell('Be', { items: [one(B1), one(B2), one(B3, true)], legs: leg('Cash', 7500), changeamt: 40, changecur: 'INR', comments: 'gift wrap' });
A({ action: 'markDelivered', saleId: 'Be_2', fromStock: true, fromLoc: 'wh_d' });
const e0 = rows('Be'), stock = () => J([qty(B1), qty(B2), qty(B3)]), s0 = stock(), base = { items: [one(B1), one(B2), one(B3)], legs: leg('Cash', 7500), changeamt: 40, changecur: 'INR', comments: 'gift wrap' };
r = edit('Be', base);
ck('saved untouched: every row and the shelf as they were', r.ok && J(rows('Be')) === J(e0) && stock() === s0, [r.error, rows('Be'), e0]);
r = edit('Be', Object.assign({}, base, { name: 'Asha Devi' }));
const strip = L => J(L.map(x => Object.assign({}, x, { name: '', editedBy: '' })));
ck('a new name changes the name only', r.ok && rows('Be').every(x => x.name === 'Asha Devi') && strip(rows('Be')) === strip(e0) && stock() === s0, [r.error, rows('Be')]);
const ids = rows('Be').map(x => x.saleId).join(), n0 = qty(B1);
r = edit('Be', Object.assign({}, base, { name: 'Asha Devi', items: base.items.concat([one(B1)]), legs: leg('Cash', 10000) }));
ck('a copy added: the others keep their rows, one copy leaves the shelf', r.ok && rows('Be').length === 4 && rows('Be').map(x => x.saleId).join().startsWith(ids) && qty(B1) === n0 - 1, [r.error, rows('Be').map(x => x.saleId)]);
ck('…and the change owed is still there', rows('Be').reduce((n, x) => n + Number(x.changeamt || 0), 0) === 40, rows('Be'));
r = edit('Be', Object.assign({}, base, { name: 'Asha Devi' }));
ck('taken off again: back on the shelf', r.ok && rows('Be').length === 3 && qty(B1) === n0, [r.error, qty(B1)]);
const e1 = J(rows('Be')), s1 = stock(); r = edit('Be', Object.assign({}, base, { items: Array(9).fill(one(B2)) }));
ck('more than there are: refused, nothing changed', !r.ok && /available at/.test(r.error) && J(rows('Be')) === e1 && stock() === s1, r.error);
r = edit('Be', { items: base.items, legs: leg('Cash', 7500), changeamt: 0, changecur: '', name: 'Asha Devi', comments: 'gift wrap', extraDon: 0 });
ck('the change owed cleared', r.ok && rows('Be').every(x => !Number(x.changeamt)), rows('Be'));
r = edit('Be', { items: base.items, legs: leg('Cash', 7800), extraDon: 300, name: 'Asha Devi', comments: 'gift wrap' });
ck('300 more counted as a donation: its own row, the books keep theirs', r.ok && rows('Be').length === 4 && Number(by('Be', 'Be_d').p1amt) === 300 && Number(by('Be', 'Be_0').p1amt) === 2500, [r.error, rows('Be')]);

t.forEach(([n, ok]) => console.log((ok ? 'PASS ' : 'FAIL ') + n));
const bad = t.filter(x => !x[1]).length;
console.log(bad ? bad + ' failed' : 'all ' + t.length + ' passed');
process.exitCode = bad ? 1 : 0;
