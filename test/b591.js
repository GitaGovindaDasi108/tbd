/* node test/b591.js   (real server code)
   b591 (Gita, 26 Dec 2026: "Please make this for add stock as well"): an Add Stock entry in the Activity Log is edited by
   sending Add Stock again with replaces = the entry, as a transfer is (b590). Costs tied to the old entry (printing,
   shipping) are kept and move to the new one, for a transfer too. */
const path = require('path'), ROOT = path.join(__dirname, '..');
require('child_process').execFileSync(process.execPath, [path.join(ROOT, 'server', 'build.cjs')], { stdio: 'ignore' });
(async () => {
  const { DatabaseSync } = require('node:sqlite'), db = new DatabaseSync(':memory:');
  const sql = (s, ...p) => { const st = db.prepare(s); return /^\s*select/i.test(s) ? st.all(...p) : (st.run(...p), []); };
  const { makeServer } = await import(path.join(ROOT, 'server', 'src', 'core.js'));
  const srv = makeServer({ exec: sql, timeZone: 'UTC', fetchImpl: async () => { throw new Error('offline'); }, googleClientId: 'c', adminEmails: 'owner@example.com', practice: true });
  const who = { owner: '', ri: 'RI', sel: 'S' };
  Object.keys(who).forEach(w => sql('INSERT INTO session (token, email, exp, made) VALUES (?, ?, ?, ?)', w, w + '@example.com', Date.now() + 864e5, Date.now()));
  const J = async (w, p) => JSON.parse(await srv.request({ postData: { contents: JSON.stringify(Object.assign({}, p, { s: w })) } }));
  const t = [], ck = (n, ok) => t.push([n, !!ok]);
  const st0 = (await J('owner', { action: 'getState' })).state, SA = st0.activeSeason;
  const A = async (w, p) => { const r = await J(w, Object.assign({ season: SA }, p)); if (!r.ok) throw new Error(w + ' ' + p.action + ': ' + r.error); return r; }, O = p => A('owner', p);
  await O({ action: 'createRegion', regionId: 'rg_d', whLoc: 'wh_d', name: 'Delhi', currencies: 'INR' });
  await O({ action: 'createEvent', eventId: 'ev_n', name: 'Noida', regionId: 'rg_d' });
  await O({ action: 'createEvent', eventId: 'ev_k', name: 'Kailash', regionId: 'rg_d' });
  for (const [e, role] of Object.entries(who)) if (role) await O({ action: 'peopleAdd', email: e + '@example.com', name: e, role, placeId: role === 'RI' ? 'rg_d' : 'ev_n' });
  const bk = st0.books[0].id, bk2 = st0.books[1].id;
  await O({ action: 'adjustStockBulk', location: 'wh_d', items: [{ bookId: bk, delta: 50 }, { bookId: bk2, delta: 20 }], note: 'start', override: true, movePrefix: 'Mstart' });
  const S = async w => (await A(w || 'owner', { action: 'getState' })).state;
  const q = (st, loc, id) => ((st.inventory || []).find(x => x.location === loc && x.bookId === id) || {}).qty || 0;
  const log = async () => (await A('owner', { action: 'activity' })).result || [];
  const exps = async () => ((await A('owner', { action: 'expList', scope: 'all' })).result || []);
  const lst = async () => { const L = await log(); return Array.isArray(L) ? L : L.list || []; };
  // Add Stock: 30 copies straight onto the Noida shelf, with a printing cost and a shipping cost tied to them.
  await O({ action: 'adjustStockBulk', location: 'ev_n', items: [{ bookId: bk, delta: 30 }], note: 'From the printer', override: true, movePrefix: 'Madd' });
  await O({ action: 'expSave', id: 'Xp5911', kind: 'record', location: 'rg_hq', date: '2026-12-26', desc: 'Printing: 30 copies', cur: 'INR', amt: 3000,
    category: 'Printing and shipping', catOther: 'Printing and shipping', forEmail: '*general', receipts: [], payTo: {}, bookLink: { k: 'print', src: 'm:Madd', shares: {} } });
  await O({ action: 'expSave', id: 'Xs5912', kind: 'record', location: 'rg_d', date: '2026-12-26', desc: 'Shipping: 30 copies', cur: 'INR', amt: 500,
    category: 'Shipping', forEmail: '*general', receipts: [], payTo: {}, bookLink: { k: 'print', src: 'm:Madd', ship: 1, shares: {} } });
  let add = (await lst()).find(e => e.action === 'adjustStockBulk' && /printer/.test(e.text));
  ck('the Add Stock entry is in the log', !!add);
  // Edit: 25 copies, to Kailash instead.
  await O({ action: 'adjustStockBulk', location: 'ev_k', items: [{ bookId: bk, delta: 25 }], note: 'From the printer', override: true, movePrefix: 'Madd2', replaces: add.id });
  let st = await S();
  ck('the old Add Stock is taken back (Noida has none)', q(st, 'ev_n', bk) === 0);
  ck('the edited Add Stock is made (Kailash has 25)', q(st, 'ev_k', bk) === 25);
  let L = await lst();
  ck('the old entry stays, marked undone', (L.find(e => e.id === add.id) || {}).undoneAt);
  ck('the new entry says it replaces an earlier one', L.some(e => e.action === 'adjustStockBulk' && !e.undoneAt && /Edited: replaces an earlier entry/.test(e.text)));
  let E = await exps();
  const x1 = E.find(x => x.id === 'Xp5911'), x2 = E.find(x => x.id === 'Xs5912');
  ck('the printing cost is kept and now belongs to the new entry', x1 && x1.bookLink && x1.bookLink.src === 'm:Madd2' && x1.amt === 3000);
  ck('the shipping cost is kept and now belongs to the new entry', x2 && x2.bookLink && x2.bookLink.src === 'm:Madd2' && x2.bookLink.ship);
  // Sent twice (a phone that was offline): counted once, and no error.
  const again = await J('owner', { action: 'adjustStockBulk', location: 'ev_k', items: [{ bookId: bk, delta: 25 }], note: 'From the printer', override: true, movePrefix: 'Madd2', replaces: add.id, season: SA });
  st = await S();
  ck('the same edit sent twice counts once', again.ok && q(st, 'ev_k', bk) === 25);
  // Refused: taking back more than is there (the copies were sold or moved) changes nothing.
  const now = (await lst()).find(e => e.action === 'adjustStockBulk' && !e.undoneAt && /Edited/.test(e.text));
  await A('ri', { action: 'transferMulti', moves: [{ from: 'ev_k', to: 'ev_n', bookId: bk, qty: 20 }], note: 'moved on', movePrefix: 'Mmove' });
  const r = await J('owner', { action: 'adjustStockBulk', location: 'ev_k', items: [{ bookId: bk, delta: 5 }], note: 'x', override: true, movePrefix: 'Madd3', replaces: now.id, season: SA });
  st = await S(); E = await exps();
  ck('an edit is refused when its copies have moved on', !r.ok);
  ck('and nothing changed (Kailash 5, costs where they were)', q(st, 'ev_k', bk) === 5 && E.find(x => x.id === 'Xp5911').bookLink.src === 'm:Madd2');
  ck('a transfer cannot be sent as an Add Stock edit', !(await J('owner', { action: 'adjustStockBulk', location: 'ev_k', items: [{ bookId: bk, delta: 1 }], override: true, movePrefix: 'Mx', replaces: (await lst()).find(e => e.action === 'transferMulti' && !e.undoneAt).id, season: SA })).ok);
  // A transfer's shipping cost is kept when it is edited (it used to go with the undo).
  await A('ri', { action: 'transferMulti', moves: [{ from: 'wh_d', to: 'ev_n', bookId: bk2, qty: 6 }], note: 'ship', movePrefix: 'Mt1' });
  await O({ action: 'expSave', id: 'Xt5913', kind: 'record', location: 'rg_d', date: '2026-12-26', desc: 'Shipping: 6 books from Delhi', cur: 'INR', amt: 200,
    category: 'Shipping', forEmail: '*general', receipts: [], payTo: {}, bookLink: { k: 'tx', src: 'm:Mt1' } });
  const tr = (await lst()).find(e => e.action === 'transferMulti' && !e.undoneAt && /ship/.test(e.text));
  await A('ri', { action: 'transferMulti', moves: [{ from: 'wh_d', to: 'ev_n', bookId: bk2, qty: 4 }], note: 'ship', movePrefix: 'Mt2', replaces: tr.id });
  E = await exps(); st = await S();
  ck('an edited transfer keeps its shipping cost, now on the new transfer', (E.find(x => x.id === 'Xt5913') || {}).bookLink && E.find(x => x.id === 'Xt5913').bookLink.src === 'm:Mt2' && q(st, 'ev_n', bk2) === 4);
  // Deleting (not editing) does what it did before: the cost is no longer tied to the transfer.
  const tr2 = (await lst()).find(e => e.action === 'transferMulti' && !e.undoneAt && /ship/.test(e.text));
  await A('owner', { action: 'undoActivity', id: tr2.id });
  const x3 = (await exps()).find(x => x.id === 'Xt5913');
  ck('Delete still lets go of a transfer\'s shipping cost, as before', !x3 || !x3.bookLink);
  ck('and the books go back (Noida 0)', q(await S(), 'ev_n', bk2) === 0);

  t.forEach(([nm, ok]) => console.log((ok ? 'PASS ' : 'FAIL ') + nm));
  console.log(t.every(x => x[1]) ? 'b591: all ' + t.length + ' passed' : 'b591: ' + t.filter(x => !x[1]).length + ' FAILED');
  process.exit(t.every(x => x[1]) ? 0 : 1);
})().catch(e => { console.error('FAIL', e); process.exit(1); });
