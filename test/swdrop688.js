/* node test/swdrop688.js   (real server code, practice and live)
   b688 (Gita, 29 Dec 2026: "Only high level people should be able to delete sub-warehouses."). */
const path = require('path'), ROOT = path.join(__dirname, '..');
require('child_process').execFileSync(process.execPath, [path.join(ROOT, 'server', 'build.cjs')], { stdio: 'ignore' });
(async () => {
  const t = [], ck = (n, ok) => t.push([n, !!ok]);
  for (const practice of [true, false]) {
    const P = practice ? 'practice' : 'live', { DatabaseSync } = require('node:sqlite'), db = new DatabaseSync(':memory:');
    const sql = (s, ...p) => { const st = db.prepare(s); return /^\s*select/i.test(s) ? st.all(...p) : (st.run(...p), []); };
    const { makeServer } = await import(path.join(ROOT, 'server', 'src', 'core.js') + '?p=' + practice);
    const srv = makeServer({ exec: sql, timeZone: 'UTC', fetchImpl: async () => { throw new Error('offline'); }, googleClientId: 'c', adminEmails: 'owner@example.com', practice });
    const J = async (w, p) => JSON.parse(await srv.request({ postData: { contents: JSON.stringify(Object.assign({}, p, { s: w })) } }));
    const who = { ri: 'RI', in: 'IN', rl: 'RL', sl: 'SL', ll: 'LL', as: 'AS' };
    for (const w of ['owner', ...Object.keys(who)]) sql('INSERT INTO session (token, email, exp, made) VALUES (?, ?, ?, ?)', w, w + '@example.com', Date.now() + 864e5, Date.now());
    const SA = (await J('owner', { action: 'getState' })).state.activeSeason, O = async p => { const r = await J('owner', Object.assign({ season: SA }, p)); if (!r.ok) throw new Error(p.action + ': ' + r.error); return r; };
    await O({ action: 'createRegion', regionId: 'rg_it', whLoc: 'wh_it', name: 'Italy', currencies: 'EUR' }); await O({ action: 'createEvent', eventId: 'ev_r', name: 'Rome', regionId: 'rg_it' });
    for (const [w, r] of Object.entries(who)) await O({ action: 'peopleAdd', email: w + '@example.com', name: w, role: r, placeId: r === 'SL' ? SA : /LL|AS/.test(r) ? '' : 'rg_it' });
    const S = async () => (await O({ action: 'getState' })).state, has = async id => (await S()).holders.find(h => h.holderId === id && !h.archived), qty = async l => ((await S()).inventory.find(i => i.location === l && i.bookId === 'sr_en') || {}).qty || 0;
    await O({ action: 'saveSeason', name: 'Other' });
    let n = 0; const make = async () => { const id = 'hd_test' + (++n); await O({ action: 'saveHolder', newHolderId: id, regionId: 'rg_it', name: 'Keeper ' + n }); await O({ action: 'setStockBulk', location: id, items: [{ bookId: 'sr_en', qty: 4 }], override: true }); return id; };
    for (const [w, r] of Object.entries(who)) {
      const top = /LL|AS|SL/.test(r), id = await make(), say = x => x.ok ? 'done' : x.error;
      const arch = await J(w, { action: 'saveHolder', season: SA, holderId: id, regionId: 'rg_it', name: 'Keeper', archived: true });
      if (practice) ck(`${P} ${r}: Remove ${top ? 'works' : 'is refused'} (${say(arch)})`, !!arch.ok === top && !!(await has(id)) === !top && (top || /Season Leads and Global Level/.test(arch.error)));
      if (arch.ok) await O({ action: 'saveHolder', holderId: id, regionId: 'rg_it', name: 'Keeper', archived: false });
      const ed = await J(w, { action: 'saveHolder', season: SA, holderId: id, regionId: 'rg_it', name: 'New name' }), add = await J(w, { action: 'saveHolder', season: SA, newHolderId: 'hd_add' + n, regionId: 'rg_it', name: 'Added' });
      ck(`${P} ${r}: still adds and edits them (${say(ed)}, ${say(add)})`, ed.ok && add.ok && (await has(id)).name === 'New name');
      const del = await J(w, { action: 'deleteHolder', season: SA, holderId: id });
      if (practice) ck(`${P} ${r}: Delete ${top ? 'works' : 'is refused'} (${say(del)})`, !!del.ok === top && !!(await has(id)) === !top && (top || await qty(id) === 4));
      else if (r === 'RI') ck(`${P} RI: Delete was refused already (${say(del)})`, !del.ok);
      if (practice && r === 'SL') { const u = await J(w, { action: 'undoLast', season: SA }); ck(`${P} SL: the arrow back brings it back with its books (${say(u)})`, u.ok && !!(await has(id)) && await qty(id) === 4);
        const SB = (await J('owner', { action: 'getState' })).state.seasons.find(x => x.name === 'Other').seasonId; await O({ action: 'createRegion', season: SB, regionId: 'rg_o', whLoc: 'wh_o', name: 'Oslo', currencies: 'EUR' }); await O({ action: 'saveHolder', season: SB, newHolderId: 'hd_oslo1', regionId: 'rg_o', name: 'Oslo Keeper' });
        const no = await J(w, { action: 'deleteHolder', season: SA, holderId: 'hd_oslo1' }); ck(`${P} SL: never in another season (${say(no)})`, !no.ok); }
      // A batch that empties it and asks for it to go.
      const id2 = await make(), sh = 'sh_bat' + n + 'x', ship = await J(w, { action: 'sendShipment', season: SA, mode: 'devotee', carrier: 'N', fromRegion: 'rg_it', toRegion: 'rg_it', toLoc: 'ev_r', local: true, shipId: sh, fromLoc: id2, items: [{ bookId: 'sr_en', qty: 4, fromLoc: id2 }], dropHolders: [id2] });
      if (ship.ok) { const rc = await J('owner', { action: 'receiveShipment', season: SA, shipId: sh, toLoc: 'ev_r', items: [{ bookId: 'sr_en', qty: 4 }] });
        ck(`${P} ${r}: the batch goes and arrives, the sub-warehouse ${top || !practice ? 'goes' : 'stays'} (${say(rc)})`, rc.ok && !!(await has(id2)) === (practice && !top)); }
      else ck(`${P} ${r}: sends no batches, as before (${say(ship)})`, r === 'IN');
    }
  }
  t.forEach(([n, ok]) => console.log((ok ? 'PASS ' : 'FAIL ') + n)); const f = t.filter(x => !x[1]).length; console.log(f ? f + ' failed' : 'all ' + t.length + ' passed'); process.exitCode = f ? 1 : 0;
})().catch(e => { console.error('STOPPED', e); process.exit(1); });
