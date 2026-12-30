/* node test/inregion687.js   (real server code, live and practice)
   b687 (Gita, 29 Dec 2026: "Books can travel within the region to events. Definitely needs to be fixed."). */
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
    let n = 0; const ship = (w, from, toR, to, x) => J(w, Object.assign({ action: 'sendShipment', season: SA, mode: 'devotee', carrier: 'N', fromRegion: from, toRegion: toR, toLoc: to, local: from === toR, shipId: 'sh_t' + (++n) + 'abc', items: [{ bookId: 'sr_en', qty: 2 }] }, x || {}));
    const S = async () => (await O({ action: 'getState' })).state, qty = async l => ((await S()).inventory.find(i => i.location === l && i.bookId === 'sr_en') || {}).qty || 0, say = r => r.ok ? 'ok' : r.error;
    for (const w of ['rl', 'sl']) { const a = await qty('wh_it'), w0 = writes, r = await ship(w, 'rg_it', 'rg_it', 'ev_r'); ck(`${P} ${w}: warehouse to its event, in transit (${say(r)}, ${writes - w0} rows)`, r.ok && await qty('wh_it') === a - 2);
      const id = 'sh_t' + n + 'abc', e0 = await qty('ev_r'), v = await J(w, { action: 'receiveShipment', season: SA, shipId: id, toLoc: 'ev_r', items: [{ bookId: 'sr_en', qty: 2 }] }); ck(`${P} ${w}: marked arrived there (${say(v)})`, v.ok && await qty('ev_r') === e0 + 2);
      const b = await ship(w, 'rg_it', 'rg_it', 'wh_it', { fromLoc: 'ev_r' }); ck(`${P} ${w}: and back, event to warehouse (${say(b)})`, b.ok && await qty('ev_r') === e0); }
    const a = await qty('wh_it'), x = await ship('rl', 'rg_it', 'rg_it', 'ev_r'), u = await J('rl', { action: 'undoLast', season: SA }), au = await qty('wh_it'), d = await J('rl', { action: 'redoLast', season: SA });
    ck(`${P}: undo and redo (${say(x)}, ${say(u)}, ${say(d)})`, u.ok && au === a && d.ok && await qty('wh_it') === a - 2);
    const f0 = await qty('wh_fr');
    ck(P + ': never inside a region that is not theirs', !(await ship('rl', 'rg_fr', 'rg_fr', 'ev_p')).ok && !(await ship('in', 'rg_fr', 'rg_fr', 'ev_p')).ok);
    ck(P + ': nor out of another region', !(await ship('rl', 'rg_fr', 'rg_it', 'wh_it')).ok && !(await ship('rl', 'rg_it', 'rg_it', 'ev_p')).ok && !(await ship('rl', 'rg_it', 'rg_it', 'ev_r', { fromLoc: 'wh_fr' })).ok);
    await ship('rl', 'rg_it', 'rg_it', 'ev_r', { items: [{ bookId: 'sr_en', qty: 1, fromLoc: 'wh_fr' }] }); ck(P + ': another region’s shelf named in a line is never touched', await qty('wh_fr') === f0);
    ck(P + ': an Inventory role as before', !(await ship('in', 'rg_it', 'rg_it', 'ev_r')).ok);
    ck(P + ': an Event Lead as before', !(await ship('el', 'rg_it', 'rg_it', 'wh_it', { fromLoc: 'ev_r' })).ok);
    ck(P + ': to another region too (b683, live since b724)', (await ship('rl', 'rg_it', 'rg_fr', 'wh_fr')).ok);
  }
  let bad = 0; t.forEach(([n, ok]) => { console.log((ok ? 'PASS ' : 'FAIL ') + n); if (!ok) bad++; });
  console.log(bad ? bad + ' FAILED' : 'inregion687: all ' + t.length + ' passed'); process.exit(bad ? 1 : 0);
})().catch(e => { console.error('STOPPED', e); process.exit(1); });
