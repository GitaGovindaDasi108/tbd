/* node test/nevermore569.js [rounds] [seed]   (real server code)
   b569 (Gita, 24 Dec 2026): "when stock is added with a publishing price - the total count of books should NEVER go above
   what was entered ... ensure that nothing within it can ever create this outcome again."
   1:06 PM: only for books with a printing cost ("For books without attached printing costs, we don't need these
   protections, as sometimes things aren't yet within the system"): the second title is refused none of it, until a
   printing cost is attached to it too.
   First each gap that was found, one by one; then thousands of changes made at random (moves, batches, sales, edits,
   deliveries, counts, undo and redo), counting every copy after each: the printed title never above what was entered, no
   printed title ever raised by anything but Add Stock, and a refused change leaving nothing behind. */
const path = require('path');
const ROOT = path.join(__dirname, '..');
require('child_process').execFileSync(process.execPath, [path.join(ROOT, 'server', 'build.cjs')], { stdio: 'ignore' });
(async () => {
  const quiet = console.log; console.log = () => {};
  const { DatabaseSync } = require('node:sqlite'), { makeServer } = await import(path.join(ROOT, 'server', 'src', 'core.js'));
  const pair = await crypto.subtle.generateKey({ name: 'RSASSA-PKCS1-v1_5', modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: 'SHA-256' }, true, ['sign', 'verify']);
  const pub = Object.assign(await crypto.subtle.exportKey('jwk', pair.publicKey), { kid: 'k1', alg: 'RS256', use: 'sig' }), b64 = x => Buffer.from(typeof x === 'string' ? x : JSON.stringify(x)).toString('base64url');
  const token = async email => { const h = b64({ alg: 'RS256', kid: 'k1', typ: 'JWT' }) + '.' + b64({ iss: 'https://accounts.google.com', aud: 'c', email, name: 'Owner', email_verified: true, exp: Math.floor(Date.now() / 1000) + 3600 });
    return h + '.' + Buffer.from(await crypto.subtle.sign('RSASSA-PKCS1-v1_5', pair.privateKey, new TextEncoder().encode(h))).toString('base64url'); };
  const fetchImpl = async u => { if (/certs/.test(u)) return { ok: true, status: 200, json: async () => ({ keys: [pub] }) }; throw new Error('offline'); };
  const db = new DatabaseSync(':memory:'), exec = (q, ...p) => { const s = db.prepare(q); return /^\s*select/i.test(q) ? s.all(...p) : (s.run(...p), []); };
  const srv = makeServer({ exec, timeZone: 'UTC', fetchImpl, googleClientId: 'c', adminEmails: 'owner@example.com' });
  await srv.warm();
  const ask = async p => JSON.parse(await srv.request({ postData: { contents: JSON.stringify(p) } })), s = (await ask({ action: 'signIn', idToken: await token('owner@example.com') })).result.session;
  let SA = ''; const O = p => ask(Object.assign({ s, season: SA }, p));
  await O({ action: 'saveSeason', name: 'First' }); SA = (await O({ action: 'getState' })).state.activeSeason;
  const must = async p => { const r = await O(p); if (!r.ok) throw new Error(p.action + ': ' + r.error); return r; };
  for (const [r, w, n] of [['rg_a', 'wh_a', 'India'], ['rg_b', 'wh_b', 'Italy']]) await must({ action: 'createRegion', regionId: r, whLoc: w, name: n, currencies: 'USD,EUR' });
  for (const [e, n, r] of [['ev_a', 'Mathura', 'rg_a'], ['ev_b', 'Rome', 'rg_b'], ['ev_c', 'Milan', 'rg_b']]) await must({ action: 'createEvent', eventId: e, name: n, regionId: r });
  await must({ action: 'addBook', id: 'bk_seasons', name: 'Seasons (English)', cat: 'big' });
  const P = 'bk_seasons', N = (await O({ action: 'getState' })).state.books.find(b => b.id !== P && !b.partnerId).id;
  // The cost is saved first, as the app does it; then the stock.
  await must({ action: 'expSave', id: 'Xprint01', kind: 'record', location: 'rg_a', date: '2026-10-29', desc: 'Printing', cur: 'USD', amt: 900, forEmail: '*general', bookLink: { k: 'print', src: 'm:Mprint1' } });
  await O({ action: 'getState' });
  await must({ action: 'adjustStockBulk', location: 'wh_a', items: [{ bookId: P, delta: 60 }], override: true, movePrefix: 'Mprint1', note: 'From the printer' });
  await must({ action: 'adjustStockBulk', location: 'wh_a', items: [{ bookId: N, delta: 60 }], override: true, note: 'No printing cost' });
  const st = async () => (await O({ action: 'getState' })).state;
  const count = (S, b) => { const o = {}; let inv = 0, sold = 0, out = 0, wait = 0;
    (S.inventory || []).forEach(i => { if (i.bookId === b) inv += i.qty; });
    exec("SELECT v FROM row WHERE t='_sales'").length; (S.sales || []).forEach(x => { if (x.type === 'SALE' && x.bookId === b) { if (/^(Outside the region|Other warehouse)$/.test(x.dsource || '')) out++; else sold++; } });
    (S.recon || []).forEach(r => { if (r.kind === 'book' && r.bookId === b && r.status !== 'done' && r.counted > r.expected) wait += r.counted - r.expected; });
    return { inv, sold, out, wait, all: inv + sold + out - wait, own: inv + sold - wait }; };
  const T = async b => count(await st(), b), q = (S, l, b) => ((S.inventory || []).find(i => i.location === l && i.bookId === b) || { qty: 0 }).qty;
  // Everything saved, as text (without the log and the server's own bookkeeping).
  const photo = () => JSON.stringify(exec("SELECT t, seq, v FROM row ORDER BY t, seq")) + JSON.stringify(exec("SELECT k, v FROM prop WHERE k NOT IN ('jobsAt','printedBooks') ORDER BY k"));
  const t = [], ck = (n, ok) => t.push([n, !!ok]);
  const refused = async (n, p) => { const a = photo(), r = await O(p); ck(n + ' is refused, and nothing is left behind: ' + (r.error || ''), !r.ok && photo() === a); return r; };
  const sell = (id, loc, b, x) => must(Object.assign({ action: 'sell', saleId: id, location: loc, bookId: b, name: 'Asha', legs: [{ type: 'Cash', cur: 'USD', amt: 10 }], override: true }, x));

  ck('the app knows which title was printed', JSON.stringify((await st()).printed) === '["bk_seasons"]');
  // ---- Each gap ----
  await must({ action: 'transferMulti', moves: [{ from: 'wh_a', to: 'ev_a', bookId: P, qty: 5 }, { from: 'wh_a', to: 'ev_a', bookId: N, qty: 5 }] });
  const edit = (id, l) => ({ action: 'editSale', saleId: id, location: l, legs: [{ type: 'Cash', cur: 'USD', amt: 10 }] });
  for (const b of [P, N]) {
    const w = b === P ? 'printed' : 'other';
    await sell('s_' + b, 'ev_a', b);
    if (b === P) await refused(w + ': a sale edited to a place that has none', edit('s_' + b, 'ev_c'));
    else { const e = await O(edit('s_' + b, 'ev_c')), S = await st(); ck(w + ': a sale edited to a place that has none goes through ' + (e.error || ''), e.ok && S.sales.find(x => x.saleId === 's_' + b).location === 'ev_c' && q(S, 'ev_c', b) === 0 && q(S, 'ev_a', b) === 5); await must({ action: 'undoLast' }); }
    await sell('p_' + b, 'wh_a', b, { isPreorder: true }); await must({ action: 'markDelivered', saleId: 'p_' + b, fromStock: true, fromLoc: 'wh_a' });
    const S0 = await st(); await must({ action: 'editSale', saleId: 'p_' + b, name: 'Bala', legs: [{ type: 'Cash', cur: 'USD', amt: 10 }] }); const S1 = await st();
    ck(w + ': editing a delivered pre-order moves no copy', JSON.stringify(S0.inventory) === JSON.stringify(S1.inventory));
    // Fulfilled from another region, then only the movement undone.
    await sell('f_' + b, 'wh_b', b, { isPreorder: true }); await must({ action: 'fulfilRemote', remoteSaleId: 'f_' + b, fromLoc: 'wh_a' });
    const mv = (await st()).stockMoves.find(m => m.bookId === b && /^Fulfilled a pre-order/.test(m.note || '')), un = { action: 'undoStockMove', id: mv.id };
    if (b === P) await refused(w + ': undoing only the movement of a handed-over book', un);
    else { const e = await O(un); ck(w + ': undoing only the movement of a handed-over book goes through ' + (e.error || ''), e.ok); await must({ action: 'adjustStockBulk', location: 'wh_a', items: [{ bookId: b, delta: -1 }], override: true }); }
    ck(w + ': 60 in all', (await T(b)).all === 60);
  }
  await sell('o_p', 'wh_a', P, { isPreorder: true }); await sell('o_n', 'wh_a', N, { isPreorder: true });
  await refused('printed: delivered from outside the system', { action: 'markDelivered', saleId: 'o_p', fromStock: false });
  const on = await O({ action: 'markDelivered', saleId: 'o_n', fromStock: false }); ck('another title may still come from outside ' + (on.error || ''), on.ok);
  await refused('more received from another warehouse than it has', { action: 'transferExternal', direction: 'in', fromLoc: 'wh_a', toRegionId: 'rg_b', items: [{ bookId: P, qty: 3 }] });
  await refused('printed: stock written in from outside by name', { action: 'transferExternal', direction: 'in', fromLoc: 'wh_a', label: 'Somewhere', items: [{ bookId: P, qty: 3 }] });
  // A batch in transit holds more than the shelf it left has.
  await must({ action: 'sendShipment', shipId: 'sh_more', fromRegion: 'rg_a', toRegion: 'rg_b', mode: 'devotee', carrier: 'M', fromLoc: 'ev_a', items: [{ bookId: P, qty: 1 }, { bookId: N, qty: 1 }] });
  await refused('printed: more in a batch than its shelf has', { action: 'adjustShipment', shipId: 'sh_more', counts: { [P]: 20 } });
  const am = await O({ action: 'adjustShipment', shipId: 'sh_more', counts: { [N]: 20 } }); ck('other: more in a batch than its shelf has goes through ' + (am.error || ''), am.ok && q(await st(), 'sh_more', N) === 20 && q(await st(), 'ev_a', N) === 0);
  ck('other: received from a warehouse with none goes through', (await O({ action: 'transferExternal', direction: 'in', fromLoc: 'wh_a', toRegionId: 'rg_b', items: [{ bookId: N, qty: 3 }] })).ok);
  for (let i = 0; i < 2; i++) await must({ action: 'undoLast' });
  await must({ action: 'deleteShipment', shipId: 'sh_more' });
  // Reconcile: one more counted than recorded waits outside the total until its extra sale goes.
  const have = q(await st(), 'ev_a', P); await must({ action: 'closeCount', location: 'ev_a', dest: 'ev_a', ids: {}, counts: { [P]: have + 1 }, keep: true });
  let row = (await st()).recon.find(r => r.kind === 'book' && r.bookId === P && r.status !== 'done'), c = await T(P); ck('an extra counted waits outside the total ' + JSON.stringify(c), c.wait === 1 && c.all === 60);
  await refused('printed: "None of these" when every copy is accounted for', { action: 'reconExtraDel', location: 'ev_a', id: row.id, saleId: '' });
  await must({ action: 'reconExtraDel', location: 'ev_a', id: row.id, saleId: 's_' + P }); c = await T(P); ck('the extra sale deleted: 60 in all, none waiting ' + JSON.stringify(c), c.all === 60 && !c.wait);
  // A copy written off by hand-count and found again is within what was entered.
  ck('Add Stock itself is never held back', (await O({ action: 'adjustStockBulk', location: 'wh_b', items: [{ bookId: P, delta: 10 }], override: true, note: 'Second printing' })).ok && (await T(P)).all === 70);

  const twice = { action: 'adjustStockBulk', location: 'wh_b', items: [{ bookId: P, delta: 4 }], override: true, movePrefix: 'Mtwice1', note: 'Sent twice' };
  await must(twice); const once = (await T(P)).all; await O(twice);
  ck('the same Add Stock sent twice is entered once', once === 74 && (await T(P)).all === 74);

  // The pre-order spreadsheet says "handed over", and no copy is there: it waits, then goes by itself once one is.
  await must({ action: 'createRegion', regionId: 'rg_d', whLoc: 'wh_d', name: 'Delhi', currencies: 'USD,INR' });
  const sheet = (await must({ action: 'poSheetSet', seasonId: SA, bookId: P, url: 'https://docs.google.com/spreadsheets/d/127x05oEh2nvcPjD9mheAhlIbAjy5_Fu7HqP3OcBI2gg/edit', title: 'Pre-orders' })).result;
  const sync = h => ask({ action: 'poSheetSync', key: sheet.key, header: ['Timestamp', 'Your Legal Name', 'Your Phone number', 'Number of books', 'I will pick up the book in this city', 'payment', 'Book Handed over'], rows: [['12/3/2026 23:01:35', 'Devaki', '999', '1', 'Delhi', 'yes', h]] });
  const dev = async () => { const S = await st(); return { type: (S.sales.find(x => x.name === 'Devaki') || {}).type, at: q(S, 'wh_d', P), all: count(S, P).all }; };
  await sync('No'); let y = await sync('yes'), v = await dev();
  ck('the spreadsheet says handed over with no copy there: it waits, no copy made ' + JSON.stringify([v, y.ok, (y.result || {}).back]), y.ok && v.type === 'PREORDER' && v.all === 74 && !((y.result || {}).back || []).some(b => /no/i.test(b.handed || '')));
  const quietly = photo(); await sync('yes'); ck('asked again, nothing changes', photo() === quietly);
  await must({ action: 'transferMulti', moves: [{ from: 'wh_a', to: 'wh_d', bookId: P, qty: 2 }] }); await sync('yes'); v = await dev();
  ck('once copies are there, it is delivered from them ' + JSON.stringify(v), v.type === 'SALE' && v.at === 1 && v.all === 74);

  // ---- At random ----
  const rounds = Number(process.argv[2]) || 1500, seed0 = Number(process.argv[3]) || 569; let seed = seed0; const rnd = n => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return Math.floor(seed / 65536) % n; }, any = a => a[rnd(a.length)];
  await must({ action: 'saveHolder', holderId: '', regionId: 'rg_a', name: 'Tulasi' });
  const did = {}, no = {}, bad = []; let n = 0, cap = { [P]: 74 }, S = await st(), prev = { [P]: count(S, P), [N]: count(S, N) };
  const L = () => ['wh_a', 'wh_b', 'ev_a', 'ev_b', 'ev_c'].concat((S.holders || S.allHolders || []).map(h => h.holderId)), B = () => any([P, P, N]), leg = () => [{ type: 'Cash', cur: 'USD', amt: 10 }];
  const sale = f => { const a = (S.sales || []).filter(f || (() => true)); return a.length ? any(a) : { saleId: 'none' }; }, ship = () => any((S.shipments || []).filter(x => x.status !== 'ARRIVED').concat({ shipId: 'none', items: {} }));
  const acts = {
    transferMulti: () => ({ moves: [{ from: any(L()), to: any(L()), bookId: B(), qty: 1 + rnd(9) }, { from: any(L()), to: any(L()), bookId: B(), qty: 1 + rnd(4) }] }),
    transferBulk: () => ({ from: any(L()), to: any(L()), items: [{ bookId: B(), qty: 1 + rnd(5) }], override: true }),
    seasonTransfer: () => ({ fromRegion: 'rg_a', toRegion: 'rg_b', items: [{ bookId: B(), qty: 1 + rnd(4) }] }),
    transferExternal: () => ({ direction: any(['in', 'out']), fromLoc: 'wh_a', toRegionId: 'rg_b', items: [{ bookId: B(), qty: 1 + rnd(4) }], override: true }),
    sendShipment: () => { const a = any(['rg_a', 'rg_b']); return { shipId: 'sh_r' + (n + 1000), fromRegion: a, toRegion: a === 'rg_a' ? 'rg_b' : 'rg_a', mode: 'devotee', carrier: 'M', fromLoc: any(a === 'rg_a' ? ['wh_a', 'ev_a'] : ['wh_b', 'ev_b', 'ev_c']), items: [{ bookId: B(), qty: 1 + rnd(8) }, { bookId: B(), qty: 1 + rnd(3) }] }; },
    adjustShipment: () => ({ shipId: ship().shipId, counts: { [B()]: rnd(12) } }), deleteShipment: () => ({ shipId: ship().shipId }),
    receiveShipment: () => ({ shipId: ship().shipId, items: [{ bookId: P, qty: 1 + rnd(9) }, { bookId: N, qty: rnd(9) }] }),
    returnShipment: () => ({ shipId: ship().shipId, toLoc: any(L()), items: [{ bookId: B(), qty: 1 + rnd(4) }] }),
    sell: () => ({ saleId: 'r' + n, location: any(L().slice(0, 5)), bookId: B(), legs: leg(), override: true, isPreorder: rnd(3) === 0 }),
    sellBundle: () => ({ location: any(L().slice(0, 5)), bundleId: 'Q' + n, keepBundleId: 'Q' + n, items: [{ bookId: B(), pre: rnd(3) === 0 }, { bookId: B() }], legs: leg(), override: true }),
    editSale: () => { const x = sale(); return { saleId: x.saleId, type: rnd(4) ? x.type : any(['SALE', 'PREORDER']), location: rnd(2) ? x.location : any(L().slice(0, 5)), bookId: rnd(2) ? x.bookId : B(), legs: leg() }; },
    editBundle: () => { const x = sale(y => y.bundle); return { bundle: x.bundle || 'none', location: rnd(2) ? x.location : any(L().slice(0, 5)), items: [{ bookId: B() }, { bookId: B(), pre: rnd(3) === 0 }], legs: leg(), override: rnd(2) === 0 }; },
    deleteSale: () => ({ saleId: sale().saleId }), deleteBundle: () => ({ bundle: sale(y => y.bundle).bundle || 'none' }),
    markDelivered: () => ({ saleId: sale(x => x.type === 'PREORDER').saleId, fromStock: rnd(3) > 0, fromLoc: any(L()) }), markDeliveredBundle: () => ({ bundle: sale(y => y.bundle).bundle || 'none', fromStock: rnd(3) > 0, fromLoc: any(L()) }),
    fulfilRemote: () => ({ remoteSaleId: sale(x => x.type === 'PREORDER').saleId, fromLoc: any(L()) }),
    closeCount: () => { const l = any(['ev_a', 'ev_b', 'ev_c']), b = B(); return { location: l, dest: l, ids: {}, counts: { [b]: Math.max(0, q(S, l, b) + rnd(4) - 1) }, keep: true }; },
    reconExtraDel: () => { const r = any((S.recon || []).filter(x => x.kind === 'book' && x.status !== 'done').concat({ id: 'none' })); return { id: r.id, location: r.location, saleId: rnd(3) ? sale(x => x.bookId === r.bookId && x.location === r.location).saleId : '' }; },
    reconFix: () => { const r = any((S.recon || []).filter(x => x.status !== 'done').concat({ id: 'none' })); return { id: r.id, location: r.location, fix: { type: any(['gift', 'sale', 'done', 'accept', 'note']), legs: leg(), bookId: r.bookId, text: 'x' } }; },
    moveWhSales: () => ({ id: 'mw' + n, regionId: 'rg_b', fromLoc: any(['wh_b', 'ev_b']), toLoc: any(['ev_c', 'ev_b', 'wh_b']) }),
    undoStockMove: () => ({ id: any((S.stockMoves || []).filter(m => !/^Mprint1/.test(m.id)).concat({ id: 'none' })).id }),
    undoLast: () => depth > 0 ? {} : null, redoLast: () => ({}), undoActivity: async () => { const a = ((await O({ action: 'activity' })).result || []).filter(x => x.canUndo && new Date(x.ts) > start && !/^undo/.test(x.action)); return { id: (a.length ? any(a) : { id: 'none' }).id }; }
  };
  const names = Object.keys(acts), start = new Date(Date.now() + 5); let depth = 0; await new Promise(z => setTimeout(z, 20));
  for (n = 1; n <= rounds && bad.length < 6; n++) {
    const a = any(names), x0 = await acts[a](); if (!x0) continue; const p = Object.assign({ action: a }, x0), before = photo(), r = await O(p);
    if (r.ok) S = await st(); const now = { [P]: count(S, P), [N]: count(S, N) }, undo = /^(undo|redo)/.test(a);
    if (r.ok) { did[a] = (did[a] || 0) + 1; depth += a === 'undoLast' ? -1 : a === 'undoActivity' ? 0 : 1; } else { no[a] = (no[a] || 0) + 1; if (photo() !== before) bad.push('left something behind: ' + JSON.stringify(p) + ' ' + r.error); }
    if (now[P].all > cap[P]) bad.push('ABOVE WHAT WAS ENTERED: ' + JSON.stringify(p) + JSON.stringify([prev[P], now[P]]));
    if ((S.inventory || []).some(i => i.qty < 0)) bad.push('a shelf below 0');
    prev = now;
  }
  // The second title gets its printing cost: protected from then on.
  await must({ action: 'adjustStockBulk', location: 'wh_a', items: [{ bookId: N, delta: 2 }], override: true, movePrefix: 'Mprint2', note: 'Printed later' });
  await must({ action: 'sell', saleId: 'late1', location: 'wh_a', bookId: N, name: 'Late', isPreorder: true, legs: [{ type: 'Cash', cur: 'USD', amt: 10 }], override: true });
  const lateX = { action: 'markDelivered', saleId: 'late1', fromStock: false };
  await must({ action: 'expSave', id: 'Xprint02', kind: 'record', location: 'rg_a', date: '2026-12-24', desc: 'Printing', cur: 'USD', amt: 50, forEmail: '*general', bookLink: { k: 'print', src: 'm:Mprint2' } });
  const pr = (await st()).printed || []; ck('a printing cost attached later: that title is protected too', pr.includes(N) && pr.includes(P));
  await refused('and its delivery from outside', lateX);
  await must({ action: 'expDelete', id: 'Xprint02' }); ck('the cost deleted: not protected any more', !((await st()).printed || []).includes(N) && (await O(lateX)).ok);
  console.log = quiet;
  ck(`${n - 1} changes at random (seed ${seed0}): never above what was entered, nothing half saved` + (bad.length ? '\n   ' + bad.join('\n   ') : ''), !bad.length);
  ck('every kind of change went through at least once' + (names.filter(x => !did[x]).length ? ': not ' + names.filter(x => !did[x]).join(', ') : ''), names.every(x => did[x]));
  t.forEach(([m, ok]) => console.log((ok ? 'PASS ' : 'FAIL ') + m)); if (process.env.SHOWN) console.log(JSON.stringify({ did, no, cap, prev }));
  const f = t.filter(x => !x[1]).length; console.log(f ? f + ' failed' : 'all ' + t.length + ' passed'); process.exitCode = f ? 1 : 0;
})().catch(e => { console.error('STOPPED', e); process.exit(1); });
