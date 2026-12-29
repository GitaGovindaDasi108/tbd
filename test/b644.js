/* node test/b644.js   (real server code, live since b689; MODE=practice runs practice)
   b644 (Gita, 27 Dec 2026, 6:27 PM IST): "We also need a "no shipping cost" option" in Ship to the buyer's tabs. */
const path = require('path'), ROOT = path.join(__dirname, '..');
require('child_process').execFileSync(process.execPath, [path.join(ROOT, 'server', 'build.cjs')], { stdio: 'ignore' });
(async () => {
  const { DatabaseSync } = require('node:sqlite'), { makeServer } = await import(path.join(ROOT, 'server', 'src', 'core.js'));
  const t = [], ck = (n, ok, why) => t.push([n + (ok || why === undefined ? '' : ' ' + JSON.stringify(why)), !!ok]);
  const db = new DatabaseSync(':memory:'), sql = (s, ...p) => { const st = db.prepare(s); if (/^\s*select/i.test(s)) return st.all(...p); st.run(...p); return []; };
  const srv = makeServer({ exec: sql, timeZone: 'UTC', fetchImpl: async () => { throw new Error('offline'); }, googleClientId: 'c', adminEmails: 'owner@example.com', practice: process.env.MODE === 'practice' });
  sql('INSERT INTO session (token, email, exp, made) VALUES (?, ?, ?, ?)', 'owner', 'owner@example.com', Date.now() + 864e5, Date.now());
  const J = async p => JSON.parse(await srv.request({ postData: { contents: JSON.stringify(Object.assign({ s: 'owner' }, p)) } }));
  const st0 = (await J({ action: 'getState' })).state, SA = st0.activeSeason, B = st0.books.map(b => b.id), A = p => J(Object.assign({ season: SA }, p));
  await A({ action: 'createRegion', regionId: 'rg_d', whLoc: 'wh_d', name: 'Delhi', currencies: 'INR' });
  await A({ action: 'adjustStockBulk', location: 'wh_d', items: [{ bookId: B[0], delta: 5 }], override: true, movePrefix: 'M1' });
  let r = await A({ action: 'sell', saleId: 's1', location: 'wh_d', bookId: B[0], legs: [{ type: 'Cash', cur: 'INR', amt: 500 }], name: 'Hari', ship: { payer: 'none' } });
  const ship = async () => ((await A({ action: 'getState' })).state.saleShips || []).find(x => x.id === 's1');
  let x = await ship(); ck('No Shipping Cost is kept', r.ok && x && x.payer === 'none', [r, x]);
  r = await A({ action: 'saleShipSet', id: 's1', location: 'wh_d', ship: { payer: 'buyer' } }); x = await ship(); ck('and can be changed', r.ok && x.payer === 'buyer', x);
  r = await A({ action: 'saleShipSet', id: 's1', location: 'wh_d', ship: { payer: 'free' } }); ck('nothing else is taken', !r.ok, r);
  let bad = 0; for (const [nm, ok] of t) { console.log((ok ? '  ok    ' : '  FAIL  ') + nm); if (!ok) bad++; }
  console.log(bad ? bad + ' FAIL' : 'All ' + t.length + ' passed'); process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
