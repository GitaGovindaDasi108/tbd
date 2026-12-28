/* node test/editrule676.js   (real server code)
   Gita, 28 Dec 2026, 6:31 PM IST: "When I change information, only the information I changed is updated. Nothing else is
   duplicated, recreated, or deleted. Just what changes, changes."
   For each Edit: saved untouched, no row changes; one thing changed, only that changes (same ids, times and people);
   refused, nothing changes; then ↶, ↷ and Delete. The rows are compared as they are stored. */
const path = require('path'), ROOT = path.join(__dirname, '..');
require('child_process').execFileSync(process.execPath, [path.join(ROOT, 'server', 'build.cjs')], { stdio: 'ignore' });
(async () => {
  const { DatabaseSync } = require('node:sqlite'), db = new DatabaseSync(':memory:');
  const sql = (s, ...p) => { const st = db.prepare(s); return /^\s*select/i.test(s) ? st.all(...p) : (st.run(...p), []); };
  const { makeServer } = await import(path.join(ROOT, 'server', 'src', 'core.js'));
  const srv = makeServer({ exec: sql, timeZone: 'UTC', fetchImpl: async () => { throw new Error('offline'); }, googleClientId: 'c', adminEmails: 'owner@example.com', practice: true });
  const who = { owner: '', ri: 'RL', sel: 'S' };
  Object.keys(who).forEach(w => sql('INSERT INTO session (token, email, exp, made) VALUES (?, ?, ?, ?)', w, w + '@example.com', Date.now() + 864e5, Date.now()));
  const J = async (w, p) => JSON.parse(await srv.request({ postData: { contents: JSON.stringify(Object.assign({}, p, { s: w })) } }));
  const t = [], ck = (n, ok, more) => { t.push([n, !!ok]); if (!ok) console.log('FAIL ' + n, more === undefined ? '' : JSON.stringify(more).slice(0, 1200)); };
  const st0 = (await J('owner', { action: 'getState' })).state, SA = st0.activeSeason;
  const A = async (w, p) => { const r = await J(w, Object.assign({ season: SA }, p)); if (!r.ok) throw new Error(w + ' ' + p.action + ': ' + r.error); return r; }, O = p => A('owner', p);

  /* Every stored row of a table, by its key. */
  const T = { _stockmoves: 'id', _shipments: 'shipId', _inventory: null, _activity: 'id', _expenses: 'id', _sales: 'saleId', _regions: 'regionId', _prices: null, _recon: 'id', _cash: 'id', _partners: 'partnerId' };
  const grab = () => {
    const o = {};
    Object.keys(T).forEach(n => {
      o[n] = {};
      let cols; try { cols = JSON.parse(sql('SELECT cols FROM tbl WHERE name = ?', n)[0].cols); } catch (e) { return; }
      sql('SELECT * FROM row WHERE t = ? ORDER BY seq', n).forEach(r => {
        const a = JSON.parse(r.v), x = {}; cols.forEach((c, i) => { const v = a[i]; x[c] = v === undefined || v === null ? '' : v && v.$d ? v.$d : v; });
        if (n === '_inventory' && !Number(x.qty)) return;   // none there
        const k = T[n] ? x[T[n]] : n === '_inventory' ? x.location + '|' + x.bookId : x.regionId + '|' + x.bookId + '|' + x.cur;
        o[n][k] = x; });
    });
    return o;
  };
  /* What differs: {table: {gone:[], made:[], changed:{key:[fields]}}} */
  const diff = (a, b, skip) => {
    const o = {};
    Object.keys(T).forEach(n => { if ((skip || []).includes(n)) return;
      const gone = Object.keys(a[n]).filter(k => !b[n][k]), made = Object.keys(b[n]).filter(k => !a[n][k]), changed = {};
      Object.keys(a[n]).forEach(k => { if (!b[n][k]) return; const f = [...new Set(Object.keys(a[n][k]).concat(Object.keys(b[n][k])))].filter(h => JSON.stringify(a[n][k][h] ?? '') !== JSON.stringify(b[n][k][h] ?? '')); if (f.length) changed[k] = f; });
      if (gone.length || made.length || Object.keys(changed).length) o[n] = { gone, made, changed }; });
    return o;
  };
  const none = d => Object.keys(d).length === 0;
  const fields = (d, n) => [...new Set(Object.values((d[n] || { changed: {} }).changed).flat())].sort().join(',');
  const inv = (g, l, b) => Number((g._inventory[l + '|' + b] || {}).qty || 0);

  await O({ action: 'createRegion', regionId: 'rg_d', whLoc: 'wh_d', name: 'Delhi', currencies: 'INR' });
  await O({ action: 'createRegion', regionId: 'rg_m', whLoc: 'wh_m', name: 'Mumbai', currencies: 'INR' });
  await O({ action: 'createEvent', eventId: 'ev_n', name: 'Noida', regionId: 'rg_d' });
  await O({ action: 'createEvent', eventId: 'ev_k', name: 'Kailash', regionId: 'rg_d' });
  await O({ action: 'createEvent', eventId: 'ev_m', name: 'Matunga', regionId: 'rg_m' });
  for (const [e, role] of Object.entries(who)) if (role) await O({ action: 'peopleAdd', email: e + '@example.com', name: e, role, placeId: role === 'RL' ? 'rg_d' : 'ev_n' });
  const [b1, b2, b3] = st0.books.map(b => b.id), name = id => st0.books.find(b => b.id === id).name;
  await O({ action: 'adjustStockBulk', location: 'wh_d', items: [{ bookId: b1, delta: 50 }, { bookId: b2, delta: 20 }, { bookId: b3, delta: 9 }], note: 'start', override: true, movePrefix: 'Mstart' });
  const log = async () => { const L = (await O({ action: 'activity' })).result || []; return Array.isArray(L) ? L : L.list || []; };

  // ---- A transfer ----
  const mv = (from, to, bookId, qty) => ({ from, to, bookId, qty });
  await A('ri', { action: 'transferMulti', moves: [mv('wh_d', 'ev_n', b1, 12), mv('wh_d', 'ev_n', b2, 4)], note: 'for Noida', movePrefix: 'Mfirst' });
  await O({ action: 'expSave', id: 'Xship1', kind: 'record', location: 'rg_d', date: '2026-12-26', desc: 'Shipping: 16 books', cur: 'INR', amt: 200, category: 'Shipping', forEmail: '*general', receipts: [], payTo: {}, bookLink: { k: 'tx', src: 'm:Mfirst' } });
  const first = (await log()).find(e => e.action === 'transferMulti');
  let g0 = grab(), g;
  const step = async (w, p) => { const was = grab(); const r = await J(w, Object.assign({ season: SA }, p)); g = grab(); return { r, d: diff(was, g), was }; };
  let x = await step('ri', { action: 'transferMulti', moves: [mv('wh_d', 'ev_n', b1, 12), mv('wh_d', 'ev_n', b2, 4)], note: 'for Noida', replaces: first.id, movePrefix: 'Mfirst' });
  ck('Transfer: saved untouched, nothing changes, not even the log', x.r.ok && none(x.d), [x.r, x.d]);
  x = await step('ri', { action: 'transferMulti', moves: [mv('wh_d', 'ev_n', b1, 10), mv('wh_d', 'ev_n', b2, 4)], note: 'for Noida', replaces: first.id, movePrefix: 'Mfirst' });
  ck('Transfer: one number changed changes that movement only', x.r.ok && Object.keys(x.d._stockmoves.changed).join() === 'Mfirst_0' && fields(x.d, '_stockmoves') === 'fromAfter,qty,toAfter' && !x.d._stockmoves.gone.length && !x.d._stockmoves.made.length, x);
  ck('Transfer: shelves move by the difference', inv(g, 'ev_n', b1) === 10 && inv(g, 'wh_d', b1) === 40 && inv(g, 'ev_n', b2) === 4 && Object.keys(x.d._inventory.changed).length === 2 && !x.d._inventory.made.length, x.d);
  ck('Transfer: its shipping cost is not touched', !x.d._expenses);
  ck('Transfer: its log line reads as it is now, and one line says what was changed', x.d._activity.made.length === 1 && Object.keys(x.d._activity.changed).join() === first.id && !x.d._activity.gone.length);
  let L = await log(), ed = L.find(e => e.action === 'stockEdit'), en = L.find(e => e.id === first.id);
  ck('the line says 12 → 10 and who', ed && ed.text.includes(name(b1) + ' 12 → 10') && !ed.text.includes(name(b2)) && ed.who === 'ri', ed);
  ck('the entry says 14 books, not undone, with its note', en && /^14 Books/.test(en.text) && /for Noida/.test(en.text) && !en.undoneAt && !/replaces/.test(en.text), en);
  let gEd = g;
  await A('ri', { action: 'undoLast' }); g = grab();
  ck('↶ puts it back exactly', none(diff(g0, g, ['_activity'])) && JSON.stringify(g._activity[first.id]) === JSON.stringify(g0._activity[first.id]), diff(g0, g));
  await A('ri', { action: 'redoLast' }); g = grab();
  ck('↷ makes it again', none(diff(gEd, g, ['_activity'])) && JSON.stringify(g._activity[first.id]) === JSON.stringify(gEd._activity[first.id]), diff(gEd, g));
  // To another place, one title out, one in, and a new note.
  x = await step('ri', { action: 'transferMulti', moves: [mv('wh_d', 'ev_k', b1, 10), mv('wh_d', 'ev_k', b3, 5)], note: 'to Kailash', replaces: first.id });
  ck('Transfer: another place keeps the movement, one goes, one comes', x.r.ok && x.d._stockmoves.gone.join() === 'Mfirst_1' && x.d._stockmoves.made.length === 1 && fields(x.d, '_stockmoves') === 'note,toLoc', x);
  const nw = g._stockmoves[x.d._stockmoves.made[0]];
  ck('the new title takes the entry\'s time, person and name', nw && nw.id.startsWith('Mfirst_') && nw.ts === g._stockmoves.Mfirst_0.ts && nw.by === 'ri' && nw.note === 'to Kailash', nw);
  ck('and the shelves add up', inv(g, 'ev_n', b1) === 0 && inv(g, 'ev_n', b2) === 0 && inv(g, 'ev_k', b1) === 10 && inv(g, 'ev_k', b3) === 5 && inv(g, 'wh_d', b1) === 40 && inv(g, 'wh_d', b2) === 20 && inv(g, 'wh_d', b3) === 4);
  await A('ri', { action: 'undoLast' }); ck('↶ again', none(diff(gEd, grab(), ['_activity'])), diff(gEd, grab()));
  await A('ri', { action: 'redoLast' });
  x = await step('ri', { action: 'transferMulti', moves: [mv('wh_d', 'ev_k', b1, 999)], note: 'x', replaces: first.id });
  ck('Transfer: more than there is: refused, nothing changes', !x.r.ok && /Nothing was changed/.test(x.r.error) && none(x.d), x);
  x = await step('sel', { action: 'transferMulti', moves: [mv('wh_d', 'ev_n', b1, 1)], replaces: first.id });
  ck('a seller cannot edit it', !x.r.ok && none(x.d));
  await A('ri', { action: 'undoActivity', id: first.id }); g = grab();
  ck('Delete takes back the edited transfer whole', inv(g, 'ev_k', b1) === 0 && inv(g, 'ev_k', b3) === 0 && inv(g, 'wh_d', b1) === 50 && inv(g, 'wh_d', b3) === 9 && !Object.keys(g._stockmoves).some(k => /^Mfirst/.test(k)));
  let r = await J('ri', { action: 'undoLast', season: SA });
  ck('and ↶ is not stuck on the edits of an entry that is gone', r.ok && !r.error, r);

  // ---- Add Stock ----
  await O({ action: 'adjustStockBulk', location: 'ev_n', items: [{ bookId: b1, delta: 30 }, { bookId: b2, delta: 6 }], note: 'From the printer', override: true, movePrefix: 'Madd' });
  await O({ action: 'expSave', id: 'Xprint', kind: 'record', location: 'rg_hq', date: '2026-12-26', desc: 'Printing', cur: 'INR', amt: 3000, category: 'Printing and shipping', catOther: 'Printing and shipping', forEmail: '*general', receipts: [], payTo: {}, bookLink: { k: 'print', src: 'm:Madd', shares: {} } });
  const add = (await log()).find(e => e.action === 'adjustStockBulk' && /printer/.test(e.text)); g0 = grab();
  const AS = (items, o) => Object.assign({ action: 'adjustStockBulk', location: 'ev_n', items: items.map(i => ({ bookId: i[0], delta: i[1] })), note: 'From the printer', override: true, replaces: add.id, movePrefix: 'Madd' }, o);
  x = await step('owner', AS([[b1, 30], [b2, 6]])); ck('Add Stock: saved untouched, nothing changes', x.r.ok && none(x.d), x);
  x = await step('owner', AS([[b1, 25], [b2, 6]]));
  ck('Add Stock: one number changed changes that movement only', x.r.ok && Object.keys(x.d._stockmoves.changed).join() === 'Madd_' + b1 && fields(x.d, '_stockmoves') === 'qty,toAfter' && !x.d._stockmoves.made.length && !x.d._stockmoves.gone.length && !x.d._expenses && inv(g, 'ev_n', b1) === 25, x);
  await O({ action: 'undoLast' }); ck('Add Stock: ↶', none(diff(g0, grab(), ['_activity'])), diff(g0, grab()));
  await O({ action: 'redoLast' });
  x = await step('owner', AS([[b1, 25], [b2, 6]], { location: 'ev_k' }));
  ck('Add Stock: another place, the same two movements', x.r.ok && Object.keys(x.d._stockmoves.changed).length === 2 && !x.d._stockmoves.made.length && inv(g, 'ev_k', b1) === 25 && inv(g, 'ev_n', b1) === 0, x);
  await A('ri', { action: 'transferMulti', moves: [mv('ev_k', 'ev_n', b1, 20)], note: 'on', movePrefix: 'Mon' });
  x = await step('owner', AS([[b1, 23], [b2, 6]], { location: 'ev_k' }));
  ck('Add Stock: fewer, while enough are still there, is allowed after some moved on', x.r.ok && inv(g, 'ev_k', b1) === 3, x);
  x = await step('owner', AS([[b1, 5]], { location: 'ev_k' })); ck('Add Stock: refused when its copies moved on, nothing changes', !x.r.ok && none(x.d), x);

  // ---- A transfer whose books are travelling after all ----
  await A('ri', { action: 'transferMulti', moves: [mv('wh_d', 'ev_n', b2, 5), mv('wh_d', 'ev_n', b1, 3)], note: 'by car', movePrefix: 'Mcar' });
  const car = (await log()).find(e => e.action === 'transferMulti' && /by car/.test(e.text)); g0 = grab();
  const SH = o => Object.assign({ local: true, mode: 'devotee', fromRegion: 'rg_d', toRegion: 'rg_d', toLoc: 'ev_n', fromLoc: 'wh_d', shipId: 'sh_car123', note: 'by car', items: [{ bookId: b2, qty: 5, fromLoc: 'wh_d' }, { bookId: b1, qty: 3, fromLoc: 'wh_d' }],
    boxes: [], carrier: 'Narada', phone: '+91 1', tracking: '', trackingUrl: '', receiver: 'Uddhava', receiverPhone: '+91 2', receiverId: '', parts: [], swb: false, dropHolders: [], eta: '2026-12-30' }, o);
  x = await step('owner', Object.assign({ action: 'sendShipment', replaces: car.id }, SH()));
  ck('Transfer to Travel: the same movements now go into the batch', x.r.ok && !x.d._stockmoves.made.length && !x.d._stockmoves.gone.length && Object.keys(x.d._stockmoves.changed).sort().join() === 'Mcar_0,Mcar_1' && x.d._shipments.made.join() === 'sh_car123', x);
  ck('the books are in transit, once', inv(g, 'sh_car123', b2) === 5 && inv(g, 'ev_n', b2) === 0 && inv(g, 'wh_d', b2) === inv(g0, 'wh_d', b2));
  en = (await log()).find(e => e.id === car.id); ck('its log line is the batch\'s', en && /in transit/.test(en.text) && en.tgt && en.tgt.k === 'sh_car123' && !en.undoneAt, en);
  await O({ action: 'undoLast' }); ck('↶ makes it the transfer it was', none(diff(g0, grab(), ['_activity'])) && JSON.stringify(grab()._activity[car.id]) === JSON.stringify(g0._activity[car.id]), diff(g0, grab()));
  await O({ action: 'redoLast' });

  // ---- A batch in transit ----
  g0 = grab();
  const RS = o => ({ action: 'reshipShipment', shipId: 'sh_car123', send: SH(o) });
  x = await step('owner', RS()); ck('Batch: saved untouched, nothing changes', x.r.ok && none(x.d), x);
  x = await step('owner', RS({ carrier: 'Uddhava' }));
  ck('Batch: another courier changes that, and the movements\' wording is their note\'s', x.r.ok && fields(x.d, '_shipments') === 'carrier' && !x.d._stockmoves && !x.d._inventory, x);
  x = await step('owner', RS({ carrier: 'Uddhava', items: [{ bookId: b2, qty: 5, fromLoc: 'wh_d' }, { bookId: b1, qty: 2, fromLoc: 'wh_d' }] }));
  ck('Batch: one number changed', x.r.ok && fields(x.d, '_shipments') === 'manifest' && Object.keys(x.d._stockmoves.changed).join() === 'Mcar_1' && !x.d._stockmoves.made.length && !x.d._stockmoves.gone.length && inv(g, 'sh_car123', b1) === 2 && inv(g, 'sh_car123', b2) === 5, x);
  let gb = g;
  x = await step('owner', RS({ carrier: 'Uddhava', items: [{ bookId: b2, qty: 5, fromLoc: 'wh_d' }, { bookId: b1, qty: 2, fromLoc: 'wh_d' }], parts: [{ carrier: 'Uddhava', phone: '+91 1', items: { [b2]: 5 }, receiver: 'A', receiverPhone: '+91 9' }, { carrier: 'Arjuna', phone: '+91 3', items: { [b1]: 2 } }] }));
  const p1 = JSON.parse(g._shipments.sh_car123.parts);
  x = await step('owner', RS({ carrier: 'Uddhava', items: [{ bookId: b2, qty: 5, fromLoc: 'wh_d' }, { bookId: b1, qty: 2, fromLoc: 'wh_d' }], parts: [{ carrier: 'Uddhava', phone: '+91 1', items: { [b2]: 5 }, receiver: 'A', receiverPhone: '+91 9' }, { carrier: 'Arjuna', phone: '+91 4', items: { [b1]: 2 } }] }));
  const p2 = JSON.parse(g._shipments.sh_car123.parts);
  ck('Batch: a courier\'s number changed keeps both couriers\' records', x.r.ok && p1.map(p => p.id).join() === p2.map(p => p.id).join() && p2[1].phone === '+91 4' && fields(x.d, '_shipments') === 'parts' && !x.d._stockmoves, [x.d, p1, p2]);
  x = await step('owner', { action: 'setShipParts', shipId: 'sh_car123', parts: p2.map(p => ({ id: p.id, carrier: p.carrier, phone: p.phone, items: p.items })) });
  ck('Couriers window saved untouched keeps each courier\'s receiver', x.r.ok && none(x.d), [x.r, x.d]);
  await O({ action: 'undoLast' }); await O({ action: 'undoLast' }); ck('Batch: ↶ ↶', none(diff(gb, grab(), ['_activity'])), diff(gb, grab()));
  // A correction made on the road, then an Edit that leaves the numbers alone.
  await O({ action: 'adjustShipment', shipId: 'sh_car123', counts: { [b2]: 4, [b1]: 2 } });
  x = await step('owner', RS({ carrier: 'Uddhava', note: 'by train', items: [{ bookId: b2, qty: 4, fromLoc: 'wh_d' }, { bookId: b1, qty: 2, fromLoc: 'wh_d' }] }));
  ck('Batch: after a correction, only the note changes', x.r.ok && fields(x.d, '_shipments') === 'note' && !x.d._inventory && fields(x.d, '_stockmoves') === 'note', x);
  x = await step('owner', RS({ carrier: 'Uddhava', note: 'by train', toRegion: 'rg_m', toLoc: 'ev_m', local: false, items: [{ bookId: b2, qty: 3, fromLoc: 'wh_d' }, { bookId: b1, qty: 2, fromLoc: 'wh_d' }] }));
  ck('Batch: another destination and one fewer', x.r.ok && inv(g, 'sh_car123', b2) === 3 && inv(g, 'sh_car123', b1) === 2 && fields(x.d, '_shipments') === 'manifest,toLoc,toRegion' && !x.d._stockmoves.made.length, x);
  ck('when it was sent, and who sent it, stay', g._shipments.sh_car123.createdAt === g0._shipments.sh_car123.createdAt && g._shipments.sh_car123.sentBy === g0._shipments.sh_car123.sentBy);
  const total = gg => Object.values(gg._inventory).filter(i => i.bookId === b2).reduce((n, i) => n + Number(i.qty), 0);
  x = await step('owner', { action: 'reshipShipment', shipId: 'sh_car123', move: { moves: [mv('wh_d', 'ev_k', b2, 3), mv('wh_d', 'ev_k', b1, 2)], note: 'arrived', movePrefix: 'Mland' } });
  ck('Batch to a shelf: no batch, the same movements, its books on the shelf once', x.r.ok && x.d._shipments.gone.join() === 'sh_car123' && inv(g, 'sh_car123', b2) === 0 && total(g) === total(x.was), x);
  ck('movements are named for the cost and keep their time and person', Object.values(g._stockmoves).filter(m => /^Mland_/.test(m.id)).length === 2 && Object.values(g._stockmoves).filter(m => /^Mland_/.test(m.id)).every(m => m.by === 'ri' && m.ts === g0._stockmoves.Mcar_0.ts || m.ts === g0._stockmoves.Mcar_1.ts), Object.values(g._stockmoves).slice(-4));
  en = (await log()).find(e => e.id === car.id); ck('its line is a transfer again, editable', en && en.action === 'transferMulti' && en.moves.length === 2 && !en.undoneAt, en);
  await O({ action: 'undoLast' }); ck('↶ puts the batch back', none(diff(x.was, grab(), ['_activity'])), diff(x.was, grab()));
  // Outside batches (Add Stock, Not there yet), whose form sends no list of couriers.
  await O({ action: 'sendShipment', fromRegion: 'OUTSIDE', toRegion: 'rg_d', toLoc: 'wh_d', mode: 'devotee', shipId: 'sh_out123', origin: 'Printer', items: [{ bookId: b3, qty: 40 }], carrier: 'Bhima', phone: '', note: '', parts: [{ carrier: 'Bhima', items: { [b3]: 25 } }, { carrier: 'Nakula', items: { [b3]: 15 } }] }).catch(e => ck('outside batch sent', false, e.message));
  g0 = grab();
  x = await step('owner', { action: 'reshipShipment', shipId: 'sh_out123', send: { fromRegion: g0._shipments.sh_out123.fromRegion, toRegion: 'rg_d', toLoc: 'wh_d', mode: 'devotee', origin: 'Printer', items: [{ bookId: b3, qty: 38 }], carrier: 'Bhima', phone: '', note: '' } });
  ck('Batch from outside: fewer copies, couriers kept', x.r.ok && fields(x.d, '_shipments') === 'manifest,parts' && JSON.parse(g._shipments.sh_out123.parts).map(p => p.carrier + p.items[b3]).join() === 'Bhima25,Nakula13' && Object.keys(x.d._stockmoves.changed).length === 1 && !x.d._stockmoves.made.length, x);
  x = await step('owner', { action: 'reshipShipment', shipId: 'sh_out123', adjust: { location: 'wh_d', items: [{ bookId: b3, delta: 38 }], note: 'here', movePrefix: 'Mhere' } });
  ck('Batch from outside to the shelf', x.r.ok && g._stockmoves['Mhere_' + b3] && Number(g._stockmoves['Mhere_' + b3].qty) === 38 && inv(g, 'wh_d', b3) - inv(x.was, 'wh_d', b3) === 38 && x.d._shipments.gone.length === 1, x);

  console.log(t.filter(x => x[1]).length + ' of ' + t.length + ' passed');
  process.exit(t.every(x => x[1]) ? 0 : 1);
})().catch(e => { console.error('FAIL', e); process.exit(1); });
