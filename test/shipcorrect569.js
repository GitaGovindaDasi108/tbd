/* b569 (Gita, 24 Dec 2026: "This can't happen again. Seasons has to be very precisely transferred."): Correct Contents
   of a batch in transit took added copies from the sending region's warehouse even when it had none, and an undo then
   "returned" them there, so copies were made. On 3 and 5 Dec 2 Seasons were made that way. Checks, after every step,
   that the number of copies in the app stays the same, and that they leave and return to the right shelf. */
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
  const srv = makeServer({ exec, timeZone: 'UTC', fetchImpl: async () => { throw new Error('offline'); }, googleClientId: 'c', adminEmails: 'owner@example.com' });
  const cf = p => JSON.parse(srv.answer({ postData: { contents: JSON.stringify(p) } }));
  const SA = cf({ action: 'getState' }).state.activeSeason;
  const A = p => cf(Object.assign({ season: SA, by: 'Gita' }, p));
  const must = p => { const r = A(p); if (!r.ok) throw new Error(p.action + ': ' + r.error); return r; };
  must({ action: 'createRegion', regionId: 'rg_in', whLoc: 'wh_in', name: 'India', currencies: 'INR,USD' });
  must({ action: 'createRegion', regionId: 'rg_md', whLoc: 'wh_md', name: 'Madurai', currencies: 'INR,USD' });
  must({ action: 'createEvent', eventId: 'ev_vr', name: 'Vrindavana', regionId: 'rg_in' });
  must({ action: 'createEvent', eventId: 'ev_mt', name: 'Mathura', regionId: 'rg_in' });
  const st = () => A({ action: 'getState' }).state;
  const S = st().books[0].id, R = st().books[1].id;
  const q = (loc, b) => ((st().inventory || []).find(i => i.location === loc && i.bookId === (b || S)) || { qty: 0 }).qty;
  const total = b => (st().inventory || []).filter(i => i.bookId === (b || S)).reduce((n, i) => n + i.qty, 0);
  const send = (id, items, fromLoc) => must({ action: 'sendShipment', shipId: id, fromRegion: 'rg_in', toRegion: 'rg_md', mode: 'devotee', carrier: 'Manjari', fromLoc, items });
  const fix = (id, counts) => A({ action: 'adjustShipment', shipId: id, counts });
  const undoLast = act => { const e = (A({ action: 'activity' }).result || []).find(x => x.action === act && x.canUndo); return e ? A({ action: 'undoActivity', id: e.id }) : { ok: false, error: 'no ' + act + ' to undo' }; };
  const t = [];
  let r;

  exec('INSERT INTO session (token, email, exp, made) VALUES (?, ?, ?, ?)', 'own', 'owner@example.com', Date.now() + 864e5, Date.now());
  const pc = JSON.parse(await srv.request({ postData: { contents: JSON.stringify({ s: 'own', season: SA, action: 'expSave', id: 'Xprint01', kind: 'record', location: 'rg_in', date: '2026-10-29', desc: 'Printing', cur: 'USD', amt: 900, forEmail: '*general', bookLink: { k: 'print', src: 'm:Mprint1' } }) } })); if (!pc.ok) throw new Error(pc.error);   // Seasons has a printing cost

  // ---- 3 Dec: a batch sent from the event, 2 Seasons added to it while the warehouse has none, then the batch undone ----
  must({ action: 'adjustStockBulk', location: 'ev_vr', items: [{ bookId: S, delta: 96 }], override: true, movePrefix: 'Mprint1' });
  must({ action: 'adjustStockBulk', location: 'ev_vr', items: [{ bookId: R, delta: 20 }], override: true });
  send('sh_aaaa', [{ bookId: R, qty: 8 }], 'ev_vr');
  r = fix('sh_aaaa', { [R]: 6, [S]: 2 });
  t.push(['3 Dec: 2 Seasons added to a batch leave the event it was sent from (event ' + q('ev_vr') + ', warehouse ' + q('wh_in') + ', batch ' + q('sh_aaaa') + ')', r.ok && q('ev_vr') === 94 && q('wh_in') === 0 && q('sh_aaaa') === 2]);
  t.push(['no copies made (' + total() + ' of 96)', total() === 96]);
  r = undoLast('sendShipment');
  if (!r.ok) r = A({ action: 'deleteShipment', shipId: 'sh_aaaa' });
  t.push(['the batch undone: all 96 back at the event, none at the warehouse (event ' + q('ev_vr') + ', warehouse ' + q('wh_in') + ')', r.ok && q('ev_vr') === 96 && q('wh_in') === 0 && total() === 96]);

  // ---- 5 Dec: 2 more found in the bags; the warehouse happens to show 2 of its own ----
  must({ action: 'adjustStockBulk', location: 'wh_in', items: [{ bookId: S, delta: 2 }], override: true });
  send('sh_bbbb', [{ bookId: S, qty: 16 }], 'ev_vr');
  must({ action: 'receiveShipment', shipId: 'sh_bbbb', items: [{ bookId: S, qty: 2 }] });
  r = fix('sh_bbbb', { [S]: 16 });
  t.push(['5 Dec: 2 more leave the event, not the warehouse (event ' + q('ev_vr') + ', warehouse ' + q('wh_in') + ')', r.ok && q('ev_vr') === 78 && q('wh_in') === 2 && total() === 98]);
  r = undoLast('adjustShipment');
  t.push(['↶ of the correction puts them back at the event (' + (r.error || 'ok') + ', event ' + q('ev_vr') + ')', r.ok && q('ev_vr') === 80 && q('sh_bbbb') === 14 && total() === 98]);

  // ---- More than the shelf has: refused, and nothing changes ----
  const before = JSON.stringify(st().inventory); W = 0;
  r = fix('sh_bbbb', { [R]: 3, [S]: 14 + 81 });
  t.push(['more than the shelf has is refused: ' + r.error, !r.ok && /Only 80 ×/.test(r.error || '') && /Vrindavana/.test(r.error) && /Nothing was changed/.test(r.error)]);
  t.push(['and nothing at all changed, not even the other title', JSON.stringify(st().inventory) === before]);
  r = fix('sh_bbbb', { [S]: 14 + 80 });
  t.push(['exactly what the shelf has is allowed (event ' + q('ev_vr') + ')', r.ok && q('ev_vr') === 0 && total() === 98]);
  A({ action: 'deleteShipment', shipId: 'sh_bbbb' });
  t.push(['deleting it: 96 back at the event less the 2 that arrived (event ' + q('ev_vr') + ', Madurai ' + q('wh_md') + ')', q('ev_vr') === 94 && q('wh_md') === 2 && q('wh_in') === 2 && total() === 98]);

  // ---- A title with no printing cost (Gita, 24 Dec 1:06 PM: "sometimes things aren't yet within the system"): never refused ----
  send('sh_free', [{ bookId: R, qty: 4 }], 'ev_vr'); r = fix('sh_free', { [R]: 30 });
  t.push(['no printing cost: more than its shelf has goes through (' + (r.error || 'batch ' + q('sh_free', R) + ', event ' + q('ev_vr', R)) + ')', r.ok && q('sh_free', R) === 30 && q('ev_vr', R) === 0]);
  r = undoLast('adjustShipment');
  t.push(['↶ puts it back as it was (' + (r.error || 'ok') + ')', r.ok && q('sh_free', R) === 4 && q('ev_vr', R) === 16]);
  A({ action: 'deleteShipment', shipId: 'sh_free' });

  // ---- Sent from two shelves: each copy goes back to its own ----
  must({ action: 'adjustStockBulk', location: 'ev_mt', items: [{ bookId: S, delta: 5 }], override: true });
  send('sh_cccc', [{ bookId: S, qty: 5, fromLoc: 'ev_vr' }, { bookId: S, qty: 5, fromLoc: 'ev_mt' }], 'ev_vr');
  r = fix('sh_cccc', { [S]: 5 });
  t.push(['5 taken out go back to the last shelf (Vrindavana ' + q('ev_vr') + ', Mathura ' + q('ev_mt') + ')', r.ok && q('ev_vr') === 89 && q('ev_mt') === 5]);
  A({ action: 'deleteShipment', shipId: 'sh_cccc' });
  t.push(['the other 5 go back to the first shelf, not the last one again (Vrindavana ' + q('ev_vr') + ', Mathura ' + q('ev_mt') + ')', q('ev_vr') === 94 && q('ev_mt') === 5 && total() === 103]);

  // ---- The add has its own movement on record, with the shelf's before and after ----
  send('sh_dddd', [{ bookId: S, qty: 1 }], 'ev_vr'); fix('sh_dddd', { [S]: 4 });
  const mv = (st().stockMoves || []).filter(m => m.toLoc === 'sh_dddd' && Number(m.qty) === 3)[0];
  t.push(['the movement names the event (' + (mv && mv.fromLoc) + ')', !!mv && mv.fromLoc === 'ev_vr']);

  // ---- From outside the tour (a printer): extras are new stock, as before ----
  must({ action: 'sendShipment', shipId: 'sh_eeee', fromRegion: 'OUTSIDE', origin: 'Printer', toRegion: 'rg_md', mode: 'shipping', items: [{ bookId: S, qty: 10 }] });
  r = fix('sh_eeee', { [S]: 12 });
  t.push(['a printer\'s batch can still turn out to hold more (' + (r.error || q('sh_eeee')) + ')', r.ok && q('sh_eeee') === 12]);
  console.log = quiet;
  let bad = 0; t.forEach(([n, ok]) => { console.log((ok ? 'PASS ' : 'FAIL ') + n); if (!ok) bad++; });
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error('STOPPED', e); process.exit(1); });
