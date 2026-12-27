/* node test/b642.js   (real server code)
   b642 (Gita's build notes, 27 Dec 2026): the whole Movement log for Universal, Finance, Season and Regional Leads; the
   devotee in charge of delivery confirmation (practice); Reconcile screenshots deleted two months after their season closed
   (practice). */
const path = require('path'), ROOT = path.join(__dirname, '..');
require('child_process').execFileSync(process.execPath, [path.join(ROOT, 'server', 'build.cjs')], { stdio: 'ignore' });
(async () => {
  const { DatabaseSync } = require('node:sqlite'), { makeServer } = await import(path.join(ROOT, 'server', 'src', 'core.js'));
  const t = [], ck = (n, ok, why) => t.push([n + (ok || why === undefined ? '' : ' ' + JSON.stringify(why)), !!ok]);
  const make = async practice => {
    const db = new DatabaseSync(':memory:');
    const sql = (s, ...p) => { const st = db.prepare(s); if (/^\s*select/i.test(s)) return st.all(...p); st.run(...p); return []; };
    const srv = makeServer({ exec: sql, timeZone: 'UTC', fetchImpl: async () => { throw new Error('offline'); }, googleClientId: 'c', adminEmails: 'owner@example.com', practice });
    for (const w of ['owner', 'sel', 'sel2', 'rl', 'rl2', 'sl', 'fin']) sql('INSERT INTO session (token, email, exp, made) VALUES (?, ?, ?, ?)', w, w + '@example.com', Date.now() + 864e5, Date.now());
    const J = async (w, p) => JSON.parse(await srv.request({ postData: { contents: JSON.stringify(Object.assign({}, p, { s: w })) } }));
    const st0 = (await J('owner', { action: 'getState' })).state, SA = st0.activeSeason, B = st0.books.map(b => b.id);
    const A = (w, p) => J(w, Object.assign({ season: SA }, p)), O = async p => { const r = await A('owner', p); if (!r.ok) throw new Error(p.action + ': ' + r.error); return r; };
    const S = async (w, x) => (await A(w || 'owner', Object.assign({ action: 'getState' }, x))).state;
    await O({ action: 'setMyName', name: 'Gita' });
    for (const [r, w, n] of [['rg_d', 'wh_d', 'Delhi'], ['rg_m', 'wh_m', 'Mumbai']]) await O({ action: 'createRegion', regionId: r, whLoc: w, name: n, currencies: 'INR' });
    await O({ action: 'createEvent', eventId: 'ev_g', name: 'Gurugram', regionId: 'rg_d' });
    await O({ action: 'createEvent', eventId: 'ev_b', name: 'Bandra', regionId: 'rg_m' });
    for (const [w, role, pl] of [['sel', 'S', 'ev_g'], ['sel2', 'S', 'ev_b'], ['rl', 'RL', 'rg_d'], ['rl2', 'RL', 'rg_m'], ['sl', 'SL', SA], ['fin', 'F', '']])
      await A('owner', { action: 'peopleAdd', email: w + '@example.com', name: w.toUpperCase(), role, placeId: pl });
    for (const l of ['ev_g', 'ev_b']) await O({ action: 'adjustStockBulk', location: l, items: B.slice(0, 2).map(b => ({ bookId: b, delta: 20 })), override: true, movePrefix: 'M' + l });
    return { A, O, S, B, SA, sql, srv };
  };
  const inr = (amt, type) => [{ type: type || 'Cash', cur: 'INR', amt }];

  /* 1. The whole Movement log (live). */
  { const { A, O, B } = await make(false);
    await A('sel', { action: 'sell', saleId: 'g1', location: 'ev_g', bookId: B[0], legs: inr(500) });
    await A('sel2', { action: 'sell', saleId: 'b1', location: 'ev_b', bookId: B[0], legs: inr(700) });
    await O({ action: 'cashMove', fromAcct: 'ev_g', toAcct: 'BANK', cur: 'INR', amt: 500, id: 'cm1' });
    await O({ action: 'cashMove', fromAcct: 'ev_b', toAcct: 'BANK', cur: 'INR', amt: 700, id: 'cm2' });
    const L = async w => (await A(w, { action: 'cashLog' })), ids = r => ((r.result || {}).cash || []).map(c => c.fromAcct).sort().join(',');
    let r = await L('owner'); ck('Universal: every region\u2019s movements', r.ok && ids(r) === 'ev_b,ev_g', r);
    r = await L('fin'); ck('Finance: every region\u2019s movements', r.ok && ids(r) === 'ev_b,ev_g', r);
    r = await L('sl'); ck('a Season Lead: every movement in their season', r.ok && ids(r) === 'ev_b,ev_g', r);
    r = await L('rl'); ck('a Regional Lead: every movement in their region, not another', r.ok && ids(r) === 'ev_g', r);
    ck('with the names to read each line', r.ok && r.result.events.some(e => e.eventId === 'ev_g' && e.name === 'Gurugram') && !r.result.events.some(e => e.eventId === 'ev_b'), r.result && r.result.events);
    r = await L('sel'); ck('a Seller gets nothing extra', r.ok && r.result === null, r); }

  /* 2. The devotee in charge of delivery confirmation (practice). */
  const { A, S, B, SA, sql, srv } = await make(true), ship = async (w, id) => ((await S(w)).saleShips || []).find(x => x.id === id);
  let r = await A('sel', { action: 'sell', saleId: 's1', location: 'ev_g', bookId: B[0], legs: inr(500), name: 'Madhava', ship: { payer: 'buyer', address: '12 MG Road', confId: 'SEL2@example.com', confName: 'SEL2' } });
  let x = await ship('owner', 's1');
  ck('the person named is kept, with who chose them', r.ok && x && x.confId === 'sel2@example.com' && x.confName === 'SEL2' && x.confById === 'sel@example.com', [r, x]);
  // (In practice the bell shows what is still in practice to App Developers only, so it is read here as the live bell will.)
  const WHO = { sel: { role: 'seller', eventId: 'ev_g', eventIds: ['ev_g'] }, sel2: { role: 'seller', eventId: 'ev_b', eventIds: ['ev_b'] }, owner: { role: 'admin' } };
  const nt = async w => { srv.app.sheetMemoClear_(); srv.app.setSeasonContext_(''); return srv.app.noticesFor_(WHO[w], w === 'owner' ? 'U' : 'S', w + '@example.com', {}); };
  let n = (await nt('sel2')).find(i => i.kind === 'ssconf');
  ck('it is on their To Do, though the sale is at another region', n && n.id === 's1' && /Confirm the buyer received: .* \u2014 Madhava/.test(n.text) && n.lines.includes('Asked by SEL'), n);
  ck('not on the To Do of whoever chose them', !(await nt('sel')).some(i => i.kind === 'ssconf'));
  r = await A('sel2', { action: 'saleShipSet', id: 's1', location: 'ev_g', ship: { address: 'elsewhere' } }); ck('they may not change anything else', !r.ok, r);
  r = await A('sel', { action: 'saleShipSet', id: 's1', location: 'ev_g', ship: { mode: 'devotee', carrier: 'Narada' } }); ck('courier assigned', r.ok, r);
  r = await A('sel2', { action: 'saleShipSet', id: 's1', location: 'ev_g', ship: { delivered: true } }); x = await ship('owner', 's1');
  ck('they confirm the buyer has it', r.ok && x.delAt && x.delBy === 'SEL2', [r, x]);
  ck('and it leaves their To Do', !(await nt('sel2')).some(i => i.kind === 'ssconf'));
  await A('sel', { action: 'sell', saleId: 's2', location: 'ev_g', bookId: B[1], legs: inr(500), name: 'Radha', ship: { payer: 'buyer', confId: 'sel@example.com', confName: 'SEL' } });
  n = (await nt('sel')).find(i => i.kind === 'ssconf' && i.id === 's2'); ck('choosing yourself: your own To Do, no "Asked by"', n && !n.lines.some(l => /Asked by/.test(l)), n);
  await A('sel', { action: 'sell', saleId: 's3', location: 'ev_g', bookId: B[1], legs: inr(500), name: 'Lalita', ship: { payer: 'buyer', confId: '', confName: 'Uncle Hari' } });
  x = await ship('owner', 's3'); ck('a name typed in is kept, with no To Do', x.confName === 'Uncle Hari' && !x.confId && !(await nt('owner')).some(i => i.kind === 'ssconf' && i.id === 's3'), x);
  r = await A('sel', { action: 'saleShipSet', id: 's3', location: 'ev_g', ship: { confId: '', confName: '' } }); x = await ship('owner', 's3');
  ck('taken off again', r.ok && !x.confName && !x.confById, x);

  /* 2b. The buyer's shipping, its own line (Gita chose it, 27 Dec 6:04 PM IST). */
  r = await A('sel', { action: 'sellBundle', keepBundleId: 'BSHIP1', location: 'ev_g', items: [{ bookId: B[0], pre: false }], legs: inr(2550), extraDon: 50, extraShip: true, name: 'Gopal', ship: { payer: 'buyer' } });
  let rows = ((await S()).sales || []).filter(x => x.bundle === 'BSHIP1');
  const sf = rows.find(x => /_s$/.test(x.saleId)), bk = rows.find(x => x.type === 'SALE');
  ck('the extra is its own line, named _s, with the books at their price', r.ok && sf && sf.type === 'DONATION' && Number(sf.p1amt) === 50 && /paid by the buyer for shipping/.test(sf.comments) && Number(bk.p1amt) === 2500 && !rows.some(x => /_d$/.test(x.saleId)), [r, rows]);
  srv.app.sheetMemoClear_(); srv.app.setSeasonContext_('');
  const fd = srv.app.financeData_(), fr = (fd.sales || []).find(x => x.id === sf.saleId);
  ck('Finance counts it as shipping, not a donation', fr && fr.k === 'SHIP' && fr.cur.INR === 50, fr);
  r = await A('sel', { action: 'sellBundle', keepBundleId: 'BDON1', location: 'ev_g', items: [{ bookId: B[0], pre: false }], legs: inr(2550), extraDon: 50, name: 'Gopal' });
  rows = ((await S()).sales || []).filter(x => x.bundle === 'BDON1');
  ck('without shipping it is still a donation', r.ok && rows.some(x => /_d$/.test(x.saleId)) && !rows.some(x => /_s$/.test(x.saleId)), rows);

  /* 3. Reconcile screenshots, two months after their season closed (practice). */
  r = await A('owner', { action: 'reconPay', location: 'ev_g', items: [{ id: 'p1', ptype: 'UPI', cur: 'INR', expected: 500, counted: 500, files: 'n_aaa111 n_bbb222' }] });
  ck('a money count with two screenshots', r.ok, r);
  const files = () => sql("SELECT id FROM notefile").map(r => r.id).sort().join(',');
  try { sql('CREATE TABLE IF NOT EXISTS notefile (id TEXT NOT NULL, part INTEGER NOT NULL, parts INTEGER NOT NULL, name TEXT NOT NULL, mime TEXT NOT NULL, size INTEGER NOT NULL, at INTEGER NOT NULL, data TEXT NOT NULL, PRIMARY KEY (id, part))'); } catch (e) {}
  for (const id of ['n_aaa111', 'n_bbb222', 'n_keep99']) sql('INSERT INTO notefile (id, part, parts, name, mime, size, at, data) VALUES (?, 0, 1, ?, ?, 1, 0, ?)', id, id, 'image/png', 'x');
  const recFiles = async () => ((await S()).recon || []).filter(r => r.kind === 'pay').map(r => r.files).join('|');
  ck('the count holds its screenshots', /n_aaa111/.test(await recFiles()), await recFiles());
  const sweep = async () => { sql("DELETE FROM prop WHERE k = 'rcShotsAt'"); srv.housekeeping(); };
  await sweep(); ck('an open season keeps them', files() === 'n_aaa111,n_bbb222,n_keep99' && /n_aaa111/.test(await recFiles()), files());
  const closeAt = d => { srv.app.sheetMemoClear_(); srv.app.dbUpdate_('_seasons', { seasonId: SA }, { closedAt: d }); srv.app.cacheClear_(); };
  const seasonRow = () => sql("SELECT v FROM row WHERE t = '_seasons'").map(r => r.v).join('|');
  closeAt(new Date(Date.now() - 50 * 864e5).toISOString());
  await sweep(); ck('closed 50 days: kept', files() === 'n_aaa111,n_bbb222,n_keep99', [files(), seasonRow().slice(0, 300)]);
  closeAt(new Date(Date.now() - 61 * 864e5).toISOString());
  await sweep(); ck('closed 61 days: that season\u2019s screenshots are gone, others stay', files() === 'n_keep99', [files(), seasonRow().slice(0, 300)]);
  ck('and the count no longer names them', !/n_aaa111/.test(await recFiles()), await recFiles());

  let bad = 0; for (const [nm, ok] of t) { console.log((ok ? '  ok    ' : '  FAIL  ') + nm); if (!ok) bad++; }
  console.log(bad ? bad + ' FAIL' : 'All ' + t.length + ' passed'); process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
