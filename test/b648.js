/* node test/b648.js   (real server code)
   b648 (Gita, 28 Dec 2026, 1:17 PM IST): a pre-order sheet's sale deleted from the Sales Log goes back to the To Do;
   deleted from the To Do it is deleted for good. Practice only. */
const path = require('path'), ROOT = path.join(__dirname, '..');
require('child_process').execFileSync(process.execPath, [path.join(ROOT, 'server', 'build.cjs')], { stdio: 'ignore' });
(async () => {
  const { DatabaseSync } = require('node:sqlite'), { makeServer } = await import(path.join(ROOT, 'server', 'src', 'core.js'));
  const t = [], ck = (n, ok, why) => t.push([n + (ok ? '' : ' ' + JSON.stringify(why)), !!ok]);
  for (const practice of [true, false]) {
    const db = new DatabaseSync(':memory:'), sql = (s, ...p) => { const st = db.prepare(s); if (/^\s*select/i.test(s)) return st.all(...p); st.run(...p); return []; };
    const srv = makeServer({ exec: sql, timeZone: 'UTC', fetchImpl: async () => { throw new Error('offline'); }, googleClientId: 'c', adminEmails: 'owner@example.com', practice });
    sql('INSERT INTO session (token, email, exp, made) VALUES (?, ?, ?, ?)', 'owner', 'owner@example.com', Date.now() + 864e5, Date.now());
    const J = async p => JSON.parse(await srv.request({ postData: { contents: JSON.stringify(Object.assign({ s: 'owner' }, p)) } }));
    const st0 = (await J({ action: 'getState' })).state, SA = st0.activeSeason, B = st0.books.map(b => b.id), A = p => J(Object.assign({ season: SA }, p));
    await A({ action: 'createRegion', regionId: 'rg_d', whLoc: 'wh_d', name: 'Delhi', currencies: 'INR' });
    await A({ action: 'adjustStockBulk', location: 'wh_d', items: [{ bookId: B[0], delta: 5 }], override: true, movePrefix: 'M1' });
    const S = async () => (await A({ action: 'getState' })).state, sale = async id => (await S()).sales.find(x => x.saleId === id);
    const qty = async () => { const s = await S(); return Number(((s.inventory || []).find(i => i.location === 'wh_d' && i.bookId === B[0]) || {}).qty); };
    for (const id of ['poabcd_h1_1', 'poabcd_h2_1']) await A({ action: 'sell', saleId: id, location: 'wh_d', bookId: B[0], isPreorder: true, pending: true, legs: [{ type: 'Pending', cur: 'INR', amt: 500 }], name: 'Hari' });
    for (const id of ['poabcd_h1_1', 'poabcd_h2_1']) await A({ action: 'markDelivered', saleId: id, fromStock: true, fromLoc: 'wh_d', payType: 'Cash' });
    const q0 = await qty(); let x = await sale('poabcd_h1_1');
    ck((practice ? 'practice' : 'live') + ': delivered and paid first', x && x.type === 'SALE' && x.delivered && x.paid, x);
    const r = await A({ action: 'deleteSale', saleId: 'poabcd_h1_1', poBack: true }); x = await sale('poabcd_h1_1');
    if (true) {   // b651: live too
      ck((practice ? 'practice' : 'live') + ': from the Sales Log it is a pre-order to hand over again', r.ok && x && x.type === 'PREORDER' && !x.delivered, x);
      ck((practice ? 'practice' : 'live') + ': and to be paid', x && !x.paid && x.pending && Number(x.p1amt) === 500, x);
      ck((practice ? 'practice' : 'live') + ': its copy is back on the shelf', (await qty()) === q0 + 1, [q0, await qty()]);
      // b650: paid by the sheet itself (paid from the start, nothing paid in the app): stays paid.
      await A({ action: 'sell', saleId: 'poabcd_h3_1', location: 'wh_d', bookId: B[0], isPreorder: true, legs: [{ type: 'Unknown', cur: 'INR', amt: 500 }], name: 'Radha' });
      await A({ action: 'markDelivered', saleId: 'poabcd_h3_1', fromStock: true, fromLoc: 'wh_d' });
      await A({ action: 'deleteSale', saleId: 'poabcd_h3_1', poBack: true }); x = await sale('poabcd_h3_1');
      ck((practice ? 'practice' : 'live') + ': paid in the sheet stays paid', x && x.type === 'PREORDER' && !x.delivered && x.paid && !x.pending, x);
      await A({ action: 'deleteSale', saleId: 'poabcd_h2_1' });
      ck((practice ? 'practice' : 'live') + ': from the To Do it is deleted', !(await sale('poabcd_h2_1')));
    }
  }
  let bad = 0; for (const [nm, ok] of t) { console.log((ok ? '  ok    ' : '  FAIL  ') + nm); if (!ok) bad++; }
  console.log(bad ? bad + ' FAIL' : 'All ' + t.length + ' passed'); process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
