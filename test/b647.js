/* node test/b647.js
   b647 (Gita, 28 Dec 2026, 12:21 PM IST, practice): a spreadsheet pre-order is never sold at an event ("They should not count as
   being sold there"), but money taken for it at an event is that event's to reconcile, and its cash is in the taker's "My cash".
   Paid before the event: not in the event at all. Live is unchanged. The real server on Node's own SQLite. */
const path = require('path'), ROOT = path.join(__dirname, '..');
require('child_process').execFileSync(process.execPath, [path.join(ROOT, 'server', 'build.cjs')], { stdio: 'ignore' });
(async () => {
  const log = console.log; console.log = () => {};
  const { DatabaseSync } = require('node:sqlite'), { makeServer } = await import(path.join(ROOT, 'server', 'src', 'core.js'));
  const t = [];
  for (const practice of [true, false]) {
    const ck = (n, ok, why) => t.push([(practice ? '' : 'live: ') + n + (ok ? '' : ' ' + JSON.stringify(why)), !!ok]);
    const db = new DatabaseSync(':memory:'), exec = (s, ...p) => { const st = db.prepare(s); return /^\s*select/i.test(s) ? st.all(...p) : (st.run(...p), []); };
    const srv = makeServer({ exec, timeZone: 'UTC', fetchImpl: async () => { throw new Error('offline'); }, googleClientId: 'c', adminEmails: 'owner@example.com', practice });
    const as = async (w, p) => { exec('INSERT OR REPLACE INTO session (token, email, exp, made) VALUES (?, ?, ?, ?)', 'T-' + w, w + '@example.com', Date.now() + 864e5, Date.now());
      return JSON.parse(await srv.request({ postData: { contents: JSON.stringify(Object.assign({ s: 'T-' + w }, p)) } })); };
    const st0 = (await as('owner', { action: 'getState' })).state, SA = st0.activeSeason, B = st0.books[0].id;
    const O = async (p, w) => { const r = await as(w || 'owner', Object.assign({ season: SA }, p)); if (!r.ok) throw new Error(p.action + ': ' + r.error); return r; };
    const state = async w => (await O({ action: 'getState' }, w)).state;
    await O({ action: 'setMyName', name: 'Gita' });
    await O({ action: 'createRegion', regionId: 'rg_d', whLoc: 'wh_d', name: 'Delhi', currencies: 'INR' });
    await O({ action: 'setPrices', regionId: 'rg_d', prices: { [B]: { INR: 2500 } } });
    for (const [id, name] of [['ev_r', 'Rohini'], ['ev_n', 'Noida']]) await O({ action: 'createEvent', eventId: id, name, regionId: 'rg_d' });
    for (const [w, name, role, pl] of [['lead', 'Rita', 'RL', 'rg_d'], ['sel', 'Sita', 'S', 'ev_r'], ['inv', 'Inu', 'IN', 'rg_d']]) await O({ action: 'peopleAdd', email: w + '@example.com', name, role, placeId: pl });
    for (const l of ['ev_r', 'wh_d']) await O({ action: 'adjustStockBulk', location: l, items: [{ bookId: B, delta: 20 }], override: true, movePrefix: 'M' + l });
    const KEY = (await O({ action: 'poSheetSet', seasonId: SA, bookId: B, url: 'https://docs.google.com/spreadsheets/d/127x05oEh2nvcPjD9mheAhlIbAjy5_Fu7HqP3OcBI2gg/edit', title: 'Pre-orders' })).result.key;
    const header = ['Timestamp', 'Your Legal Name', 'Your Email', 'Your Phone number', 'Number of books', 'I will pick up the book in this city', 'payment', 'Book Handed over', 'Remarks'];
    const rows = ['Ann', 'Bala', 'Chitra', 'Dev', 'Esha', 'Fay'].map((n, i) => [`12/${i + 1}/2026 10:00:00`, n, n + '@x.com', '1', n === 'Bala' ? '3' : '1', 'Delhi', n === 'Chitra' ? 'yes' : 'No', 'No', '']);
    const sync = async () => { const r = JSON.parse(await srv.request({ postData: { contents: JSON.stringify({ action: 'poSheetSync', key: KEY, header, rows }) } })); if (!r.ok) throw new Error(r.error); };
    await sync();
    const legs = async n => (await state()).sales.filter(s => s.name === n), one = async n => (await legs(n))[0];
    const pays = async w => (await state(w)).poPays || [];

    const a = await one('Ann');
    await O({ action: 'markDelivered', saleId: a.saleId, fromStock: true, fromLoc: 'ev_r', payType: 'Cash', payLoc: 'ev_r' }, 'sel');
    let x = await one('Ann'), P = await pays('sel');
    ck('delivered and paid in cash at Rohini: the sale is still Delhi\'s, sold by the sheet', x.location === 'wh_d' && x.soldBy === 'Pre-order sheet' && x.type === 'SALE' && x.paid, x);
    if (!practice) ck('kept and sent the same as practice (live since b653)', x.payAt && x.payAt.l === 'ev_r' && P.length === 1, [x, P]);
    ck('its payment is Rohini\'s, by the person who took it, dated now', x.payAt && x.payAt.l === 'ev_r' && x.payAt.b === 'Sita' && x.payAt.i === 'sel@example.com' && Math.abs(new Date(x.payAt.t) - Date.now()) < 6e4, x.payAt);
    let S = await state('sel');
    ck('the Seller is not sent the sale, only its money, with no title', !S.sales.some(s => s.saleId === a.saleId) && P.length === 1 && P[0].location === 'ev_r' && P[0].p1amt === 2500 && P[0].p1type === 'Cash' && P[0].bookId === '', P);
    await O({ action: 'undoLast' }, 'sel'); x = await one('Ann'); ck('↶ takes the money and the delivery back', !x.payAt && x.pending && x.type === 'PREORDER' && !(await pays()).length, x);
    await O({ action: 'redoLast' }, 'sel'); x = await one('Ann'); ck('↷ puts both back, still the Seller\'s', x.payAt && x.payAt.b === 'Sita' && x.type === 'SALE', x);

    const b = (await legs('Bala'))[0].bundle;
    await O({ action: 'markPaidBundle', bundle: b, payType: 'GPay', payLoc: 'ev_r' }, 'sel');
    ck('three copies marked paid at Rohini before delivery: all three payments are Rohini\'s', (await legs('Bala')).every(s => s.payAt && s.payAt.l === 'ev_r' && s.type === 'PREORDER') && (await pays('sel')).length === 4, await pays('sel'));
    await O({ action: 'markDelivered', saleId: (await one('Chitra')).saleId, fromStock: true, fromLoc: 'ev_r', payLoc: 'ev_r' }, 'sel');
    ck('paid before the event, delivered at it: no money at Rohini', !(await one('Chitra')).payAt && (await pays()).length === 4);
    await O({ action: 'markPaid', saleId: (await one('Dev')).saleId, payType: 'Cash' }, 'lead');
    ck('paid on the city\'s own page: Delhi\'s money, as before', !(await one('Dev')).payAt);
    const no = await as('sel', { action: 'markPaid', season: SA, saleId: (await one('Esha')).saleId, payType: 'Cash', payLoc: 'ev_n' });
    ck('a Seller cannot put money at another event', !no.ok && (await one('Esha')).pending, no);
    ck('inventory sees no payments', !(await pays('inv')).length);

    const rec = async known => { await O({ action: 'reconPay', location: 'ev_r', part: true, since: new Date(Date.now() - 36e5).toISOString(), known, items: [{ id: 'rp' + known.length, ptype: 'UPI', cur: 'INR', expected: 0, counted: 0 }] }); return JSON.stringify((await state()).recon || []); };
    ck('a count at Rohini that missed the payment says so', (await rec([])).includes(a.saleId));

    rows[0][6] = 'yes'; await sync(); rows[0][6] = 'No'; await sync(); x = await one('Ann');
    if (x.pending) { rows[0][6] = 'yes'; await sync(); x = await one('Ann'); }
    ck('marked unpaid, then paid, in the spreadsheet: no longer Rohini\'s money', x.paid && !x.payAt, x);

    await O({ action: 'markPaid', saleId: (await one('Fay')).saleId, payType: 'Cash', payLoc: 'ev_n' });
    ck('paid at Noida', (await one('Fay')).payAt.l === 'ev_n');
    await O({ action: 'deleteEvent', eventId: 'ev_n' });
    x = await one('Fay'); ck('an event deleted: its pre-order money is the city\'s again, the sale is kept', x && x.paid && !x.payAt, x);
    await O({ action: 'undoLast' }); x = await one('Fay'); ck('↶ and it is Noida\'s again', x.payAt && x.payAt.l === 'ev_n', x);
  }
  console.log = log; t.forEach(([n, ok]) => console.log((ok ? 'ok   ' : 'FAIL ') + n));
  const f = t.filter(y => !y[1]).length; console.log(`${t.length - f} of ${t.length}`); process.exit(f ? 1 : 0);
})().catch(e => { process.stderr.write(e.stack + '\n'); process.exit(1); });
