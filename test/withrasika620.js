/* node test/withrasika620.js
   b620 (Gita, 27 Dec 2026): "Already with Rasika" on a cash sale or donation: the cash goes to Rasika with the sale, and
   an edit, a delete or an undo of the sale takes it along. */
const path = require('path'), ROOT = path.join(__dirname, '..');
require('child_process').execFileSync(process.execPath, [path.join(ROOT, 'server', 'build.cjs')], { stdio: 'ignore' });
let bad = 0, n = 0; const ck = (t, ok, why) => { n++; if (!ok) bad++; console.log((ok ? 'PASS ' : 'FAIL ') + t + (ok || why === undefined ? '' : ' ' + JSON.stringify(why))); };
(async () => {
  const { DatabaseSync } = require('node:sqlite'), { makeServer } = await import(path.join(ROOT, 'server', 'src', 'core.js'));
  const db = new DatabaseSync(':memory:'), exec = (q, ...p) => { const s = db.prepare(q); return /^\s*select/i.test(q) ? s.all(...p) : (s.run(...p), []); };
  const srv = makeServer({ exec, timeZone: 'UTC', fetchImpl: async () => { throw new Error('offline'); }, googleClientId: 'c', adminEmails: 'owner@example.com', practice: true });
  const as = async (who, p) => { exec('INSERT OR REPLACE INTO session (token, email, exp, made) VALUES (?, ?, ?, ?)', 'T-' + who, who + '@example.com', Date.now() + 864e5, Date.now());
    return JSON.parse(await srv.request({ postData: { contents: JSON.stringify(Object.assign({ s: 'T-' + who }, p)) } })); };
  const S = (await as('owner', { action: 'getState' })).state, sea = S.activeSeason, book = S.books[0].id, book2 = S.books[1].id;
  const O = async (p, w) => { const r = await as(w || 'owner', Object.assign({ season: sea }, p)); if (!r.ok) throw new Error(p.action + ': ' + r.error); return r; };
  const st = async () => (await as('owner', { action: 'getState', season: sea })).state;
  const rk = async () => (await st()).cash.filter(c => c.purpose === 'RASIKA').map(c => c.fromAcct + '>' + c.toAcct + ' ' + c.amt + ' ' + c.cur + ' ' + c.changeRef).sort();
  await O({ action: 'createRegion', regionId: 'rg_v', whLoc: 'wh_v', name: 'Delhi', currencies: 'INR,USD' });
  await O({ action: 'createEvent', eventId: 'ev_a', name: 'Noida', regionId: 'rg_v' });
  await O({ action: 'createEvent', eventId: 'ev_b', name: 'Rohini', regionId: 'rg_v' });
  for (const l of ['ev_a', 'ev_b']) await O({ action: 'adjustStockBulk', location: l, items: [{ bookId: book, delta: 9 }, { bookId: book2, delta: 9 }] });
  await O({ action: 'peopleAdd', email: 'sel@example.com', name: 'Sel', role: 'S', placeId: 'ev_a' });
  const cash = (amt, cur) => ({ type: 'Cash', cur: cur || 'INR', amt }), same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

  await O({ action: 'sell', saleId: 's1', location: 'ev_a', bookId: book, legs: [cash(500)] });
  ck('a plain cash sale moves nothing', same(await rk(), []));
  await O({ action: 'sell', saleId: 's2', location: 'ev_a', bookId: book, legs: [cash(700)], withRasika: true });
  ck('a sale already with Rasika: its cash is with Rasika', same(await rk(), ['ev_a>BANK 700 INR s2']), await rk());
  await O({ action: 'sell', saleId: 's2', location: 'ev_a', bookId: book, legs: [cash(700)], withRasika: true });
  ck('sent twice counts once', (await rk()).length === 1);
  await O({ action: 'donate', saleId: 'd1', location: 'ev_a', legs: [cash(50, 'USD'), { type: 'Card', cur: 'INR', amt: 900 }], withRasika: true });
  ck('a mixed donation: only its cash', (await rk()).includes('ev_a>BANK 50 USD d1') && (await rk()).length === 2, await rk());
  await O({ action: 'sellBundle', keepBundleId: 'Bx', location: 'ev_a', items: [{ bookId: book }, { bookId: book2 }], legs: [cash(1000.01)], withRasika: true });
  ck('several books: one amount for the whole sale', (await rk()).includes('ev_a>BANK 1000.01 INR Bx'), await rk());
  await O({ action: 'undoLast' });
  ck('one ↶ takes back the sale and its cash', !(await rk()).some(x => /Bx/.test(x)) && !(await st()).sales.some(s => s.bundle === 'Bx'), await rk());
  await O({ action: 'redoLast' });
  ck('↷ brings back both', (await rk()).some(x => /1000.01 INR Bx/.test(x)) && (await st()).sales.filter(s => s.bundle === 'Bx').length === 2, await rk());

  await O({ action: 'editSale', saleId: 's2', type: 'SALE', location: 'ev_a', bookId: book, legs: [cash(650)] });
  ck('an edit that says nothing about it keeps it, at the new amount', (await rk()).includes('ev_a>BANK 650 INR s2') && !(await rk()).some(x => /700/.test(x)), await rk());
  await O({ action: 'editSale', saleId: 's2', type: 'SALE', location: 'ev_b', bookId: book, legs: [cash(650)], withRasika: true });
  ck('the sale moves to another event: so does its cash', (await rk()).includes('ev_b>BANK 650 INR s2'), await rk());
  await O({ action: 'editSale', saleId: 's2', type: 'SALE', location: 'ev_b', bookId: book, legs: [{ type: 'Card', cur: 'INR', amt: 650 }], withRasika: false });
  ck('changed to card: no cash with Rasika', !(await rk()).some(x => /s2/.test(x)));
  await O({ action: 'editSale', saleId: 's1', type: 'SALE', location: 'ev_a', bookId: book, legs: [cash(500)], withRasika: true });
  ck('the Activity Log says so, on an edit', /cash already with Rasika/.test(JSON.stringify(await as('owner', { action: 'activity', season: sea }))));
  ck('ticked later, on an edit', (await rk()).includes('ev_a>BANK 500 INR s1'));
  await O({ action: 'editSale', saleId: 's1', type: 'SALE', location: 'ev_a', bookId: book, legs: [cash(500)], withRasika: false });
  ck('and unticked', !(await rk()).some(x => /s1/.test(x)));
  await O({ action: 'editBundle', bundle: 'Bx', location: 'ev_a', items: [{ bookId: book }, { bookId: book }, { bookId: book2 }], legs: [cash(1500)] });
  ck('a multi-book edit keeps it', (await rk()).includes('ev_a>BANK 1500 INR Bx') && (await rk()).filter(x => /Bx/.test(x)).length === 1, await rk());
  await O({ action: 'deleteBundle', bundle: 'Bx' });
  ck('deleting the sale takes its cash back too', !(await rk()).some(x => /Bx/.test(x)), await rk());
  await O({ action: 'undoLast' });
  ck('↶ of the delete brings both back', (await rk()).includes('ev_a>BANK 1500 INR Bx'), await rk());

  let r = await as('sel', { season: sea, action: 'sell', saleId: 's9', location: 'ev_a', bookId: book, legs: [cash(300)], withRasika: true });
  ck('a Seller cannot', !r.ok && /Only a lead/.test(r.error), r.error); ck('…and nothing was recorded', !(await st()).sales.some(s => s.saleId === 's9'));
  r = await as('sel', { season: sea, action: 'sell', saleId: 's10', location: 'ev_a', bookId: book, legs: [cash(300)] }); ck('a Seller still sells as before', r.ok, r.error);
  await O({ action: 'cashMove', cashId: 'm1', fromAcct: 'ev_a', toAcct: 'BANK', cur: 'INR', amt: 800 });
  r = await as('owner', { season: sea, action: 'editSale', saleId: 's1', type: 'SALE', location: 'ev_a', bookId: book, legs: [cash(500)], withRasika: true });
  ck('cash that already moved on cannot go twice', !r.ok && /already moved on/.test(r.error), r.error);
  ck('…and the sale is as it was', (await st()).sales.find(s => s.saleId === 's1').p1amt === 500 && !(await rk()).some(x => /s1/.test(x)));
  await O({ action: 'editSale', saleId: 's2', type: 'SALE', location: 'ev_b', bookId: book, legs: [cash(5)], pending: true, name: 'X', withRasika: true });
  ck('a pending sale has no cash yet', !(await rk()).some(x => /s2/.test(x)));
  console.log(bad ? bad + ' failed' : 'withrasika620: all ' + n + ' passed'); process.exitCode = bad ? 1 : 0;
})().catch(e => { console.error('STOPPED', e); process.exit(1); });
