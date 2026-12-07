/* b364 (6 Dec 2026): Cloudflare's free plan allows 100,000 rows written a day,
   and the live app ran out. One ↶ or ↷ of a sale rewrote every sale (an old
   duplicate sale id made the save give up on writing only what changed), and
   "Start practice over" deleted and rewrote every row. Checks, on the real
   Cloudflare store (SQLite) counting every row written, that:
     - a sale, its ↶ and ↷ each write a handful of rows, duplicates or not;
     - a table made to hold almost the same rows writes only the difference;
     - copying the same records in again writes almost nothing;
     - and what is stored is still exactly right after each. */
const path = require('path');
const ROOT = path.join(__dirname, '..');
require('child_process').execFileSync(process.execPath, [path.join(ROOT, 'server', 'build.cjs')], { stdio: 'ignore' });

(async () => {
  const quiet = console.log; console.log = () => {};
  const { DatabaseSync } = require('node:sqlite');
  const db = new DatabaseSync(':memory:');
  let W = 0;
  const exec = (sql, ...p) => { const st = db.prepare(sql); if (/^\s*select/i.test(sql)) return st.all(...p); W += Number(st.run(...p).changes) || 0; return []; };
  const { makeServer } = await import(path.join(ROOT, 'server', 'src', 'core.js'));
  const { makeSqlStore } = await import(path.join(ROOT, 'server', 'src', 'sqlstore.js'));
  const srv = makeServer({ exec, timeZone: 'UTC', fetchImpl: async () => { throw new Error('offline'); }, googleClientId: 'c', adminEmails: 'owner@example.com' });
  const cf = p => JSON.parse(srv.answer({ postData: { contents: JSON.stringify(p) } }));
  const t = [];
  const SA = cf({ action: 'getState' }).state.activeSeason;
  cf({ action: 'createRegion', season: SA, regionId: 'rg_t', whLoc: 'wh_t', name: 'Testland', currencies: 'PLN,USD' });
  const st0 = cf({ action: 'getState', season: SA }).state;
  const WH = 'wh_t', B1 = st0.books[0].id;
  const A = p => cf(Object.assign({ season: SA, by: 'Gita' }, p));
  const cash = n => [{ type: 'Cash', cur: 'PLN', amt: n }];
  A({ action: 'adjustStockBulk', location: WH, items: [{ bookId: B1, delta: 400 }], override: true });
  for (let i = 0; i < 300; i++) A({ action: 'sell', saleId: 'old' + i, location: WH, bookId: B1, legs: cash(10), override: true });
  // Old data as on live: two rows with one sale id.
  const row = srv.app.objectsOf_('_sales').find(r => String(r.saleId) === 'old5');
  srv.app.dbInsert_('_sales', [Object.assign({}, row, { p1type: 'Card' })]);
  const count = f => { W = 0; const r = f(); return [W, r]; };
  const sales = () => { srv.forget(); return srv.app.objectsOf_('_sales'); };

  let [w, r] = count(() => A({ action: 'sell', saleId: 'n1', location: WH, bookId: B1, legs: cash(50), override: true }));
  t.push(['a sale writes a handful of rows (' + w + ')', r.ok && w < 40]);
  [w, r] = count(() => A({ action: 'undoLast' }));
  t.push(['↶ of it writes a handful too, not all 300 sales (' + w + ')', r.ok && w < 40 && !sales().some(s => s.saleId === 'n1')]);
  [w, r] = count(() => A({ action: 'redoLast' }));
  t.push(['↷ the same (' + w + ')', r.ok && w < 40 && sales().some(s => s.saleId === 'n1')]);
  t.push(['…both duplicate rows still there', sales().filter(s => s.saleId === 'old5').length === 2]);
  [w, r] = count(() => A({ action: 'deleteSale', saleId: 'old100' }));
  const u = count(() => A({ action: 'undoLast' }));
  t.push(['↶ of a delete in the middle writes a handful (' + u[0] + ')', u[1].ok && u[0] < 60 && sales().some(s => s.saleId === 'old100')]);

  // Reading the state after a save writes nothing (its copy is kept in memory).
  A({ action: 'sell', saleId: 'n2', location: WH, bookId: B1, legs: cash(50), override: true });
  [w] = count(() => A({ action: 'getState' }));
  t.push(['reading the state after a save writes nothing (' + w + ')', w === 0]);
  [w] = count(() => srv.kv.setProp('rev', srv.kv.getProp('rev')));
  t.push(['a setting saved unchanged is not written again', w === 0]);

  // The store itself: only the difference is written, and it reads back right.
  const s = makeSqlStore(exec).store;
  const rows = n => Array.from({ length: n }, (x, i) => ['k' + i, i]);
  s.create('_x', ['id', 'n']); s.append('_x', rows(500));
  let want = rows(500); want.splice(250, 1); want[10] = ['k10', 'changed'];
  W = 0; s.rewrite('_x', ['id', 'n'], want);
  const back = () => { const s2 = makeSqlStore(exec).store; return JSON.stringify(s2.read('_x').rows); };
  t.push(['a table rewritten with one row gone and one changed writes far fewer than 1,000 rows (' + W + ')', W < 300 && back() === JSON.stringify(want)]);
  want = want.slice(); want.splice(3, 0, ['new1', 1], ['new2', 2]);
  W = 0; s.rewrite('_x', ['id', 'n'], want);
  t.push(['…rows added in the middle land in their place (' + W + ' written)', back() === JSON.stringify(want)]);
  want = want.concat([['end', 9]]);
  W = 0; s.rewrite('_x', ['id', 'n'], want);
  t.push(['…a row added at the end writes one row (' + W + ')', W === 1 && back() === JSON.stringify(want)]);

  // Practice: copying in the same records again.
  const ex = srv.app && makeSqlStore(exec).exportAll();
  const props = srv.kv.allProps();
  W = 0; const got = makeSqlStore(exec).importAll(ex, props);
  t.push(['copying the same records in again writes almost nothing (' + W + ')', W < 20 && got.rows > 300]);
  srv.forget();
  t.push(['…and the records read the same', JSON.stringify(makeSqlStore(exec).exportAll()) === JSON.stringify(ex)]);
  const ex2 = JSON.parse(JSON.stringify(ex)); delete ex2._x; ex2._sales.rows.pop();
  makeSqlStore(exec).importAll(ex2, props);
  t.push(['a copy without a table removes it, and one fewer row is one fewer', JSON.stringify(makeSqlStore(exec).exportAll()) === JSON.stringify(ex2)]);

  console.log = quiet;
  let bad = 0;
  t.forEach(([n, ok]) => { if (!ok) bad++; console.log((ok ? 'ok   ' : 'FAIL ') + n); });
  console.log(bad ? bad + ' failed' : t.length + ' checks');
  process.exit(bad ? 1 : 0);
})();
