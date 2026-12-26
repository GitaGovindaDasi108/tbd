/* node test/negstock595.js   (real server code)
   b595 (Gita, 26 Dec 2026): "when there is an extra book logged in the system, it needs to appear as a negative number in
   the stock (so that when we fix the transaction we don't have to do anything extra using extra functionality.)" */
const path = require('path'), ROOT = path.join(__dirname, '..');
require('child_process').execFileSync(process.execPath, [path.join(ROOT, 'server', 'build.cjs')], { stdio: 'ignore' });
(async () => {
  const { DatabaseSync } = require('node:sqlite'), { makeServer } = await import(path.join(ROOT, 'server', 'src', 'core.js'));
  const t = [], ck = (n, ok) => t.push([n, !!ok]);
  const world = async () => {
    const db = new DatabaseSync(':memory:'), sql = (s, ...p) => { const st = db.prepare(s); return /^\s*select/i.test(s) ? st.all(...p) : (st.run(...p), []); };
    const srv = makeServer({ exec: sql, timeZone: 'UTC', fetchImpl: async () => { throw new Error('offline'); }, googleClientId: 'c', adminEmails: 'owner@example.com' });
    sql('INSERT INTO session (token, email, exp, made) VALUES (?, ?, ?, ?)', 'own', 'owner@example.com', Date.now() + 864e5, Date.now());
    const J = async p => JSON.parse(await srv.request({ postData: { contents: JSON.stringify(Object.assign({ season: W.SA }, p, { s: 'own' })) } }));
    const W = { J, O: async p => { const r = await J(p); if (!r.ok) throw new Error(p.action + ': ' + r.error); return r; } }, O = W.O;
    const st0 = (await O({ action: 'getState' })).state; W.SA = st0.activeSeason; [W.B, W.C] = st0.books.map(b => b.id);
    await O({ action: 'createRegion', regionId: 'rg_it', whLoc: 'wh_it', name: 'Italy', currencies: 'EUR,USD' });
    for (const e of ['ev_r', 'ev_m']) await O({ action: 'createEvent', eventId: e, name: e, regionId: 'rg_it' });
    await O({ action: 'reconOwner', location: 'wh_it', email: 'owner@example.com', name: 'Gita' });
    await O({ action: 'adjustStockBulk', location: 'ev_r', items: [{ bookId: W.B, delta: 8 }, { bookId: W.C, delta: 4 }], override: true });
    W.sell = (id, b) => O({ action: 'sell', saleId: id, location: 'ev_r', bookId: b || W.B, legs: [{ type: 'Cash', cur: 'EUR', amt: 10 }], override: true });
    W.S = async () => (await O({ action: 'getState' })).state;
    W.q = async (l, b) => (((await W.S()).inventory || []).find(i => i.location === (l || 'ev_r') && i.bookId === (b || W.B)) || {}).qty || 0;
    W.rows = async b => ((await W.S()).recon || []).filter(r => r.kind === 'book' && r.bookId === (b || W.B));
    W.gap = async b => (await W.rows(b)).filter(r => r.status !== 'done').map(r => r.counted - r.expected).join();
    W.note = async () => (((await O({ action: 'notices' })).result || {}).items || []).filter(n => n.kind === 'extrasale').map(n => n.text).join('|');
    W.count = (counts, x) => O(Object.assign({ action: 'closeCount', location: 'ev_r', dest: 'ev_r', keep: true, minus: true, counts, ids: {} }, x));
    W.move = (n, x) => J(Object.assign({ action: 'transferMulti', moves: [{ from: 'ev_r', to: 'wh_it', bookId: W.B, qty: n }], movePrefix: 'M' + Math.random().toString(36).slice(2, 8) }, x));
    W.is = async (n, ev, wh, gap) => { const g = [await W.q(), await W.q('wh_it'), await W.gap()]; ck(n + ' ' + JSON.stringify(g), g[0] === ev && g[1] === wh && g[2] === gap); };
    for (const i of [1, 2, 3]) await W.sell('s' + i);
    return W;
  };
  let W = await world(), r;                                     // 5 recorded, 3 sold
  await W.count({ [W.B]: 7 }); await W.is('counted 7: the stock stays 5, 2 extra', 5, 0, '2');
  ck('the note, in her words', /Please investigate if 2 entries need to be deleted\.$/.test(await W.note()));
  r = await W.move(8); ck('more than was counted cannot go: ' + r.error, !r.ok);
  r = await W.move(7); await W.is('7 go to the warehouse: the event shows -2 ' + (r.error || ''), -2, 7, '2');
  r = await W.move(1); ck('nothing more can go', !r.ok); r = await W.J({ action: 'sell', saleId: 'x', location: 'ev_r', bookId: W.B, legs: [{ type: 'Cash', cur: 'EUR', amt: 10 }], override: true }); ck('nor be sold', !r.ok);
  await W.count({ [W.C]: 4 }); await W.is('counting another title keeps it', -2, 7, '2');
  await W.O({ action: 'deleteSale', saleId: 's1' }); await W.is('ordinary Delete of a wrong sale: -1', -1, 7, '1');
  ck('the note follows', /one entry needs to be deleted\.$/.test(await W.note()));
  await W.O({ action: 'undoLast' }); await W.is('↶ the sale is back: -2', -2, 7, '2');
  await W.O({ action: 'redoLast' }); await W.is('↷ -1 again', -1, 7, '1');
  await W.O({ action: 'deleteSale', saleId: 's2' }); await W.is('the second: 0, settled', 0, 7, '');
  ck('the note is gone', !(await W.note()));
  await W.O({ action: 'undoLast' }); await W.is('↶ from 0 back to -1', -1, 7, '1');
  await W.O({ action: 'undoLast' }); await W.O({ action: 'undoLast' }); await W.O({ action: 'undoLast' }); await W.is('↶ the transfer too', 5, 0, '2');
  // The wrong sale is changed instead of deleted.
  W = await world(); await W.count({ [W.B]: 6, [W.C]: 4 }); await W.move(6); await W.is('one extra: -1', -1, 6, '1');
  const s1 = (await W.S()).sales.find(s => s.saleId === 's1');
  await W.O({ action: 'editSale', saleId: 's1', type: 'SALE', location: 'ev_r', bookId: W.B, legs: [{ type: 'Cash', cur: 'EUR', amt: 12 }], ts: s1.ts }); await W.is('its price corrected: nothing moves', -1, 6, '1');
  await W.O({ action: 'editSale', saleId: 's1', type: 'SALE', location: 'ev_r', bookId: W.C, legs: [{ type: 'Cash', cur: 'EUR', amt: 12 }], ts: s1.ts }); await W.is('it was another title: 0, settled', 0, 6, ''); ck('the other title has one less', await W.q('ev_r', W.C) === 3);
  // A sale undone in place of deleted; ↷ brings it back below 0.
  W = await world(); await W.count({ [W.B]: 6 }); await W.move(6); await W.O({ action: 'undoLast' }); await W.O({ action: 'redoLast' }); await W.is('↶ ↷ of the transfer: -1', -1, 6, '1');
  // Multi-book sale.
  W = await world(); await W.O({ action: 'sellBundle', location: 'ev_r', bundleId: 'Bx1', keepBundleId: 'Bx1', items: [{ bookId: W.B }, { bookId: W.C }], legs: [{ type: 'Cash', cur: 'EUR', amt: 30 }], name: 'Asha', override: true });
  await W.count({ [W.B]: 5, [W.C]: 4 }); r = await W.J({ action: 'transferMulti', moves: [W.B, W.C].map(b => ({ from: 'ev_r', to: 'wh_it', bookId: b, qty: b === W.B ? 5 : 4 })), movePrefix: 'Mb' });
  await W.is('a wrong multi-book sale: both -1 ' + (r.error || ''), -1, 5, '1'); ck('the other title too', await W.q('ev_r', W.C) === -1);
  await W.O({ action: 'editBundle', bundle: 'Bx1', location: 'ev_r', items: [{ bookId: W.B }, { bookId: W.C }], legs: [{ type: 'Cash', cur: 'EUR', amt: 40 }], name: 'Asha', override: true }); await W.is('its price edited: nothing moves', -1, 5, '1');
  await W.O({ action: 'deleteBundle', bundle: 'Bx1' }); await W.is('deleted: 0, settled', 0, 5, ''); ck('the other title too, settled', await W.q('ev_r', W.C) === 0 && !(await W.gap(W.C)));
  // No sale is wrong: the missing copies are added. In transit. In two loads.
  W = await world(); await W.count({ [W.B]: 7 }); await W.move(4); await W.is('first load', 1, 4, '2');
  r = await W.J({ action: 'sendShipment', local: true, mode: 'devotee', fromRegion: 'rg_it', toRegion: 'rg_it', toLoc: 'wh_it', fromLoc: 'ev_r', shipId: 'sh_abcd', carrier: 'X', items: [{ bookId: W.B, qty: 3, fromLoc: 'ev_r' }] });
  await W.is('the rest in transit: -2 ' + (r.error || ''), -2, 4, '2');
  await W.O({ action: 'adjustStockBulk', location: 'ev_r', items: [{ bookId: W.B, delta: 2 }], override: true }); await W.is('stock that was never entered, added: 0, settled', 0, 4, '');
  // Counted again; short; a count saved by the version before.
  W = await world(); await W.count({ [W.B]: 7 }, { minus: false }); await W.is('a count from before: 7 on the shelf', 7, 0, '2');
  await W.count({ [W.B]: 7 }); await W.is('counted again: 5, still 2 extra', 5, 0, '2'); await W.count({ [W.B]: 6 }); await W.is('6: 1 extra', 5, 0, '1');
  await W.count({ [W.B]: 3 }); await W.is('short: as before', 5, 0, '-2'); await W.count({ [W.B]: 5 }); await W.is('a match', 5, 0, '');
  await W.O({ action: 'deleteSale', saleId: 's1' }); await W.is('no extra: Delete is as it always was', 6, 0, '');
  t.forEach(([n, ok]) => console.log((ok ? 'PASS ' : 'FAIL ') + n));
  const f = t.filter(x => !x[1]).length; console.log(f ? f + ' failed' : 'all ' + t.length + ' passed'); process.exitCode = f ? 1 : 0;
})().catch(e => { console.error('STOPPED', e); process.exit(1); });
