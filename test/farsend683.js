/* node test/farsend683.js   (real server code)
   b683 (Gita, 29 Dec 2026: "as regional lead, he needs to be able to move books to other regions and other seasons. He shouldn't
   be able to see the information there, just have the option to transfer books from his palce there." "For everyone."). */
const path = require('path'), ROOT = path.join(__dirname, '..');
require('child_process').execFileSync(process.execPath, [path.join(ROOT, 'server', 'build.cjs')], { stdio: 'ignore' });
(async () => {
  const t = [], ck = (n, ok) => t.push([n, !!ok]);
  for (const practice of [true, false]) {
    const P = practice ? 'practice' : 'live';
    const { DatabaseSync } = require('node:sqlite'), db = new DatabaseSync(':memory:'); let writes = 0;
    const sql = (s, ...p) => { const st = db.prepare(s); if (/^\s*select/i.test(s)) return st.all(...p); writes += Number(st.run(...p).changes) || 0; return []; };
    const { makeServer } = await import(path.join(ROOT, 'server', 'src', 'core.js') + '?p=' + practice);
    const srv = makeServer({ exec: sql, timeZone: 'UTC', fetchImpl: async () => { throw new Error('offline'); }, googleClientId: 'c', adminEmails: 'owner@example.com', practice });
    const J = async (w, p) => JSON.parse(await srv.request({ postData: { contents: JSON.stringify(Object.assign({}, p, { s: w })) } }));
    for (const w of ['owner', 'rl', 'sl', 'in', 'el', 'two']) sql('INSERT INTO session (token, email, exp, made) VALUES (?, ?, ?, ?)', w, w + '@example.com', Date.now() + 864e5, Date.now());
    const SA = (await J('owner', { action: 'getState' })).state.activeSeason;
    const O = async p => { const r = await J('owner', Object.assign({ season: SA }, p)); if (!r.ok) throw new Error(p.action + ': ' + r.error); return r; };
    await O({ action: 'saveSeason', name: 'Second Season' });
    const SB = (await O({ action: 'getState' })).state.seasons.find(x => x.name === 'Second Season').seasonId;
    for (const [s, id, n] of [[SA, 'it', 'Italy'], [SA, 'fr', 'France'], [SB, 'in', 'India'], [SB, 'cl', 'Closed']]) await O({ action: 'createRegion', season: s, regionId: 'rg_' + id, whLoc: 'wh_' + id, name: n, currencies: 'EUR' });
    await O({ action: 'createEvent', eventId: 'ev_r', name: 'Rome', regionId: 'rg_it' }); await O({ action: 'createEvent', eventId: 'ev_p', name: 'Paris', regionId: 'rg_fr' });
    await O({ action: 'createEvent', season: SB, eventId: 'ev_d', name: 'Delhi Fest', regionId: 'rg_in' });
    for (const [s, l, q] of [[SA, 'wh_it', 50], [SA, 'wh_fr', 771], [SA, 'ev_p', 772], [SB, 'wh_in', 773], [SB, 'ev_d', 774]]) await O({ action: 'setStockBulk', season: s, location: l, items: [{ bookId: 'sr_en', qty: q }], override: true });
    await O({ action: 'closeLocation', season: SB, kind: 'region', id: 'rg_cl', force: true, leftovers: 'leave' }).catch(() => 0);
    for (const [w, role, pl] of [['rl', 'RL', 'rg_it'], ['sl', 'SL', SA], ['in', 'IN', 'rg_it'], ['el', 'EL', 'ev_r'], ['two', 'RL', 'rg_it'], ['two', 'IN', 'rg_fr']]) await O({ action: 'peopleAdd', email: w + '@example.com', name: w, role, placeId: pl });
    let n = 0; const mv = (w, from, to, qty) => J(w, { action: 'transferMulti', season: SA, moves: [{ from, to, bookId: 'sr_en', qty: qty || 1 }], note: '', movePrefix: 'M' + practice + (++n) });
    const ship = (w, from, toR, to, x) => J(w, Object.assign({ action: 'sendShipment', season: SA, mode: 'devotee', carrier: 'N', fromRegion: from, toRegion: toR, toLoc: to, shipId: 'sh_t' + (++n) + 'abc', items: [{ bookId: 'sr_en', qty: 2, fromLoc: 'wh_it' }] }, x));
    const qty = l => (db.prepare("SELECT 1").all(), O({ action: 'getState', season: /in|ev_d/.test(l) && l !== 'wh_it' ? SB : SA }).then(r => (r.state.inventory.find(i => i.location === l && i.bookId === 'sr_en') || {}).qty || 0));
    const say = r => r.ok ? 'ok' : r.error;
    // b682 + b683: another region's Pre-Settings (names, phones) and sub-warehouse phones stay there.
    if (practice) { for (const [s, id] of [[SA, 'fr'], [SB, 'in'], [SA, 'it']]) await O({ action: 'setTransferPre', season: s, regionId: 'rg_' + id, pre: { how: 'travel', mode: 'devotee', carrier: 'Carrier-' + id, phone: '+00-c-' + id, receiver: 'Receiver-' + id, receiverPhone: '+00-r-' + id } });
      for (const [s, id] of [[SA, 'fr'], [SB, 'in']]) await O({ action: 'saveHolder', season: s, newHolderId: 'hd_' + id + '0001', regionId: 'rg_' + id, name: 'Keeper ' + id, phone: '+00-k-' + id });
      for (const id of ['fr', 'it']) await O({ action: 'savePartner', newPartnerId: 'pt_' + id + '0001', regionId: 'rg_' + id, name: 'Group-' + id }); }
    if (!practice) {
      ck(P + ': still refused to another region', !(await mv('rl', 'wh_it', 'wh_fr')).ok);
      ck(P + ': still refused in transit to another region', !(await ship('rl', 'rg_it', 'rg_fr', 'wh_fr')).ok);
      continue;
    }
    for (const [to, was] of [['wh_fr', 771], ['ev_p', 772], ['wh_in', 773], ['ev_d', 774]]) { const w0 = writes, r = await mv('rl', 'wh_it', to); ck(`moves at once to ${to} (${say(r)}, ${writes - w0} rows written)`, r.ok && await qty(to) === was + 1 && writes - w0 < 25);
      ck('the answer to that save holds none of its counts', !/[^0-9a-z]77[1-5][^0-9a-z]/i.test(JSON.stringify(r))); }
    const s1 = await ship('rl', 'rg_it', 'rg_in', 'ev_d'); ck('sends in transit to another season (' + say(s1) + ')', s1.ok);
    const s2 = await ship('rl', 'rg_it', 'rg_fr', 'wh_fr'); ck('sends in transit to another region (' + say(s2) + ')', s2.ok);
    const s3 = await ship('rl', 'rg_it', 'rg_it', 'ev_r', { local: true }); ck('sends in transit inside their own region (' + say(s3) + ')', s3.ok);
    const st = JSON.stringify((await J('rl', { action: 'getState' })).state), S = JSON.parse(st);
    ck('state: no count of the other places anywhere', !/[^0-9a-z]77[1-5][^0-9a-z]/i.test(st));
    ck('state: no Pre-Settings, courier, receiver or keeper phone of another place; their own Pre-Settings are there', !/(Carrier|Receiver)-(fr|in)|00-[crk]-(fr|in)/.test(st) && /Carrier-it/.test(st));
    ck('state: no prices or consignment groups of another region, their own prices stay', !S.prices.rg_fr && !!S.prices.rg_it && !/Group-fr/.test(st) && /Group-it/.test(st));
    ck('state: no share-link entry of another region or event', !S.keys.regions.rg_fr && S.keys.regions.rg_fr === undefined && S.keys.events.ev_p === undefined && S.keys.events.ev_r !== undefined && S.keys.sellers.rg_in === undefined);
    ck('state: the other keepers by name only', S.allHolders.some(h => h.name === 'Keeper fr'));
    ck('state: only their own region, stock and events', S.regions.every(r => r.regionId === 'rg_it') && S.inventory.every(i => !/fr|ev_p|wh_in|ev_d/.test(i.location)) && S.events.every(e => e.regionId === 'rg_it'));
    ck('state: their own side of each movement stays', S.stockMoves.some(m => m.toLoc === 'wh_fr' && Number(m.fromBefore) === 50 && m.toBefore === ''));
    ck('state: the batches they sent show', S.shipments.length === 3);
    const L = (await J('rl', { action: 'activity' })).result; ck('Activity Log: no counts either', !/[^0-9a-z]77[1-5][^0-9a-z]/i.test(JSON.stringify(L)));
    ck('never takes books from another region', !(await mv('rl', 'wh_fr', 'wh_it')).ok && !(await mv('rl', 'wh_fr', 'ev_d')).ok && !(await ship('rl', 'rg_fr', 'rg_in', 'wh_in')).ok);
    ck('nor to Global Level, nor a place that is not there', !(await mv('rl', 'wh_it', 'wh_hq')).ok && !(await mv('rl', 'wh_it', 'wh_zz')).ok && !(await ship('rl', 'rg_it', 'rg_hq', 'wh_hq')).ok);
    const cl = await mv('rl', 'wh_it', 'wh_cl'); ck('nor to a closed region (' + say(cl) + ')', !cl.ok && /closed/.test(cl.error));
    ck('cannot change stock, sell or receive there', !(await J('rl', { action: 'setStockBulk', location: 'wh_fr', items: [{ bookId: 'sr_en', qty: 1 }], override: true })).ok && !(await J('rl', { action: 'sell', saleId: 'S9', location: 'ev_p', bookId: 'sr_en', legs: [{ type: 'Cash', cur: 'EUR', amt: 10 }] })).ok);
    for (const w of ['in', 'el']) ck('unchanged for ' + w, !(await mv(w, w === 'el' ? 'ev_r' : 'wh_it', 'wh_fr')).ok);
    ck('unchanged for a Season Lead (another season refused)', !(await mv('sl', 'wh_it', 'wh_in')).ok);
    // Undo.
    const u0 = await J('rl', { action: 'undoActivity', id: L.find(e => /Delhi Fest/.test(e.text) && e.undoType === 'moves').id }); ck('Activity Log Delete takes their own transfer back (' + say(u0) + ')', u0.ok && await qty('ev_d') === 774);
    const e1 = L.find(e => /France/.test(e.text) && e.undoType === 'moves'), ed = await J('rl', { action: 'transferMulti', season: SA, replaces: e1.id, moves: [{ from: 'wh_it', to: 'wh_fr', bookId: 'sr_en', qty: 3 }], note: '' });
    ck('Edit changes how many (' + say(ed) + ')', ed.ok && await qty('wh_fr') === 774);
    await mv('rl', 'wh_it', 'wh_in', 4); const b4 = await qty('wh_in'), u1 = await J('rl', { action: 'undoLast' }), a1 = await qty('wh_in'), r1 = await J('rl', { action: 'redoLast' });
    ck(`↶ and ↷ (${say(u1)}, ${say(r1)})`, u1.ok && a1 === b4 - 4 && r1.ok && await qty('wh_in') === b4);
    await O({ action: 'setStockBulk', season: SB, location: 'wh_in', items: [{ bookId: 'sr_en', qty: 1 }], override: true });
    const L2 = (await J('rl', { action: 'activity' })).result, u2 = await J('rl', { action: 'undoLast' }), u3 = await J('rl', { action: 'undoActivity', cascade: true, id: L2.find(e => /India/.test(e.text) && e.undoType === 'moves' && !e.undoneAt).id });
    ck('books already gone from there: refused, without saying how many are left (' + say(u2) + ')', !u2.ok && !u3.ok && !/Only|left at/.test(u2.error + u3.error));
    const ow = await O({ action: 'activity' }), oid = (await mv('owner', 'wh_it', 'wh_fr'), (await O({ action: 'activity' })).result.find(e => /France/.test(e.text) && !e.undoneAt).id);
    ck("someone else's transfer is not theirs to take back", !(await J('rl', { action: 'undoActivity', id: oid })).ok);
    const x = await J('rl', { action: 'expSave', id: 'X' + 'a'.repeat(12), kind: 'record', location: 'rg_it', category: 'Shipping', desc: 'd', cur: 'EUR', amt: 5, date: '2026-12-29', receipts: [], payTo: {}, by: 'rl', bookLink: { k: 'ship', sh: 'sh_t' + 5 + 'abc' } });
    ck('its shipping cost is saved at their own region (' + say(x) + ')', x.ok);
    // Two roles: Regional Lead of Italy and Inventory of France.
    const w1 = await mv('two', 'wh_it', 'wh_fr'), w2 = await mv('two', 'wh_it', 'ev_d'), w3 = await mv('two', 'wh_fr', 'ev_d'), T = (await J('two', { action: 'getState' })).state;
    ck(`with a second role: sends from the region led only (${say(w1)} / ${say(w2)} / ${say(w3)})`, w1.ok && w2.ok && !w3.ok);
    ck('with a second role: keepers and prices of its own two regions only', T.holders.some(h => h.regionId === 'rg_fr') && !!T.prices.rg_fr && !!T.prices.rg_it);
    ck('with a second role: its movements are all there, without the far counts', T.stockMoves.some(m => m.toLoc === 'ev_d') && !T.stockMoves.some(m => m.toLoc === 'ev_d' && m.toBefore !== '') && T.stockMoves.some(m => m.toLoc === 'wh_fr' && m.toBefore !== ''));
  }
  let bad = 0; t.forEach(([n, ok]) => { console.log((ok ? 'PASS ' : 'FAIL ') + n); if (!ok) bad++; });
  console.log(bad ? bad + ' FAILED' : 'farsend683: all ' + t.length + ' passed'); process.exit(bad ? 1 : 0);
})().catch(e => { console.error('STOPPED', e); process.exit(1); });
