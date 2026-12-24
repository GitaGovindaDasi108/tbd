/* b576 (Gita, 24 Dec 2026: "Yes, at their own places"): sellers at their events and leads in their regions deliver ordinary
   pre-orders, off their own shelves only. On the real server, every role. */
const path = require('path'), ROOT = path.join(__dirname, '..');
require('child_process').execFileSync(process.execPath, [path.join(ROOT, 'server', 'build.cjs')], { stdio: 'ignore' });
(async () => {
  const quiet = console.log; console.log = () => {};
  const { DatabaseSync } = require('node:sqlite'), db = new DatabaseSync(':memory:');
  const sql = (s, ...p) => { const st = db.prepare(s); return /^\s*select/i.test(s) ? st.all(...p) : (st.run(...p), []); };
  const { makeServer } = await import(path.join(ROOT, 'server', 'src', 'core.js'));
  const srv = makeServer({ exec: sql, timeZone: 'UTC', fetchImpl: async () => { throw new Error('offline'); }, googleClientId: 'c', adminEmails: 'owner@example.com' });
  console.log = quiet;
  const t = [], ok = (n, v, why) => t.push([n, !!v, why]);
  const ask = async p => JSON.parse(await srv.request({ postData: { contents: JSON.stringify(p) } }));
  const as = email => { const tok = 't_' + email.split('@')[0]; sql('INSERT OR REPLACE INTO session (token, email, exp, made) VALUES (?, ?, ?, ?)', tok, email, Date.now() + 864e5, Date.now()); return p => ask(Object.assign({ s: tok }, p)); };
  const O = as('owner@example.com'), SA = (await O({ action: 'getState' })).state.activeSeason, B = 'sr_en';
  const must = async p => { const r = await O(Object.assign({ season: SA }, p)); if (!r.ok) throw new Error(p.action + ': ' + r.error); return r; };
  for (const [r, n] of [['it', 'Italy'], ['fr', 'France']]) await must({ action: 'createRegion', regionId: 'rg_' + r, whLoc: 'wh_' + r, name: n, currencies: 'EUR' });
  for (const [e, n, r] of [['ev_r', 'Rome', 'rg_it'], ['ev_m', 'Milan', 'rg_it'], ['ev_p', 'Paris', 'rg_fr']]) await must({ action: 'createEvent', eventId: e, name: n, regionId: r });
  for (const l of ['wh_it', 'wh_fr', 'ev_r', 'ev_m', 'ev_p']) await must({ action: 'setStockBulk', location: l, items: [{ bookId: B, qty: 90 }], override: true });
  let n = 0; const legs = [{ type: 'Pending', cur: 'EUR', amt: 20 }];
  const pre = async loc => { const id = 'D' + (++n); await must({ action: 'sell', saleId: id, location: loc, bookId: B, isPreorder: true, name: 'x', pending: true, legs }); return id; };
  const two = async loc => { const id = 'BN' + (++n); await must({ action: 'sellBundle', saleId: id, bundle: id, bundleId: id, location: loc, name: id, pending: true, legs, items: [{ bookId: B, pre: true }, { bookId: B, pre: true }] });
    return (await O({ action: 'getState', season: SA })).state.sales.find(x => x.name === id).bundle; };
  const sale = async id => (await O({ action: 'getState', season: SA })).state.sales.find(x => x.saleId === id);
  const give = async (name, ...roles) => { const email = name + '@example.com'; for (const [role, placeId] of roles) await must({ action: 'peopleAdd', email, name, role, placeId: placeId || '' }); return as(email); };
  const dl = (w, id, from, x) => w(Object.assign({ action: 'markDelivered', season: SA, saleId: id, fromStock: !!from, fromLoc: from || '', payType: 'Cash' }, x));
  // role(s), a place that is theirs, its shelf, shelves and places that are not
  const ROLES = [['Seller', [['S', 'ev_r']], 'ev_r', 'ev_r', ['wh_it', 'ev_m', 'ev_p'], ['ev_m', 'ev_p']], ['Event Lead', [['EL', 'ev_r']], 'ev_r', 'ev_r', ['wh_it', 'ev_m'], ['ev_m']],
    ['Regional Seller', [['RS', 'rg_it']], 'ev_m', 'ev_r', ['wh_it', 'ev_p'], ['ev_p']], ['Regional Lead', [['RL', 'rg_it']], 'ev_m', 'wh_it', ['wh_fr', 'ev_p'], ['ev_p']],
    ['Season Lead', [['SL', SA]], 'ev_p', 'wh_it', [], []], ['Seller + Inventory', [['S', 'ev_r'], ['IN', 'rg_it']], 'ev_r', 'ev_r', ['ev_p'], ['ev_m', 'ev_p']]];
  for (const [i, [name, roles, at, shelf, notShelves, notPlaces]] of ROLES.entries()) {
    const w = await give('p' + i, ...roles); let id = await pre(at), r = await dl(w, id, shelf), x = await sale(id);
    ok(name + ': delivers one of theirs from their own shelf, and it is paid', r.ok && x.type === 'SALE' && !x.pending && x.p1type === 'Cash', r.error);
    r = await w({ action: 'undoLast', season: SA }); x = await sale(id); ok('…and ↶ takes it back', r.ok && x.type === 'PREORDER' && x.pending, r.error);
    r = await dl(w, id, ''); ok('…or from outside the system', r.ok, r.error);
    const b = await two(at); r = await w({ action: 'markDeliveredBundle', season: SA, bundle: b, fromStock: true, fromLoc: shelf, payType: 'Cash' }); ok('…several books at once', r.ok, r.error);
    for (const l of notShelves) { id = await pre(at); r = await dl(w, id, l); ok(`…not off ${l}`, !r.ok && (await sale(id)).type === 'PREORDER'); }
    for (const p of notPlaces) { id = await pre(p); r = await dl(w, id, ''); ok(`…not one of ${p}`, !r.ok && (await sale(id)).type === 'PREORDER');
      const q = await two(p); r = await w({ action: 'markDeliveredBundle', season: SA, bundle: q, fromStock: false }); ok(`…nor several of ${p}`, !r.ok); }
    if (roles[0][0] === 'S' && roles.length === 1) { id = await pre(at); r = await w({ action: 'markDelivered', season: SA, saleId: id }); ok('…nor off the warehouse by naming no shelf', !r.ok); }
    if (name === 'Regional Lead') { r = await w({ action: 'stockWhere', season: SA, bookIds: [B] }); ok('…is offered Italy’s places only', r.ok && r.result.map(z => z.loc).sort().join() === 'ev_m,ev_r,wh_it', JSON.stringify(r.result || r.error)); }
  }
  for (const [name, role] of [['Inventory', 'IN'], ['Regional Inventory Lead', 'RI']]) { const w = await give('q' + role, [role, 'rg_it']), id = await pre('ev_r'), r = await dl(w, id, 'ev_r'); ok(name + ': still books only', !r.ok); }
  let r = await O({ action: 'stockWhere', season: SA, bookIds: [B] }); ok('Global Level is still offered every place', r.result.length === 5);
  t.forEach(([a, v, why]) => console.log((v ? 'PASS ' : 'FAIL ') + a + (v || !why ? '' : ' — ' + why)));
  const bad = t.filter(x => !x[1]).length; console.log(bad ? bad + ' failed' : 'all ' + t.length + ' passed'); process.exitCode = bad ? 1 : 0;
})().catch(e => { console.error('STOPPED', e); process.exit(1); });
