/* node test/b625.js   (real server code)
   b625 (Gita, practice Build Note 27 Dec 2026: "People's roles should always just be seamless. Whatever permissions they have
   should just automatically generate. No switching should be needed."): roles at places apart work together, in practice. */
const path = require('path'), ROOT = path.join(__dirname, '..');
require('child_process').execFileSync(process.execPath, [path.join(ROOT, 'server', 'build.cjs')], { stdio: 'ignore' });
(async () => {
  const t = [], ck = (n, ok) => t.push([n, !!ok]);
  for (const practice of [true, false]) {
    const P = practice ? 'practice' : 'live';
    const { DatabaseSync } = require('node:sqlite'), db = new DatabaseSync(':memory:');
    const sql = (s, ...p) => { const st = db.prepare(s); return /^\s*select/i.test(s) ? st.all(...p) : (st.run(...p), []); };
    const { makeServer } = await import(path.join(ROOT, 'server', 'src', 'core.js') + '?p=' + practice);
    const srv = makeServer({ exec: sql, timeZone: 'UTC', fetchImpl: async () => { throw new Error('offline'); }, googleClientId: 'c', adminEmails: 'owner@example.com', practice });
    for (const w of ['owner', 'two']) sql('INSERT INTO session (token, email, exp, made) VALUES (?, ?, ?, ?)', w, w + '@example.com', Date.now() + 864e5, Date.now());
    const J = async (w, p) => JSON.parse(await srv.request({ postData: { contents: JSON.stringify(Object.assign({}, p, { s: w })) } }));
    const SA = (await J('owner', { action: 'getState' })).state.activeSeason;
    const O = async p => { const r = await J('owner', Object.assign({ season: SA }, p)); if (!r.ok) throw new Error(p.action + ': ' + r.error); return r; };
    const T = p => J('two', Object.assign({ season: SA }, p));
    await O({ action: 'createRegion', regionId: 'rg_it', whLoc: 'wh_it', name: 'Italy', currencies: 'EUR' });
    await O({ action: 'createRegion', regionId: 'rg_fr', whLoc: 'wh_fr', name: 'France', currencies: 'EUR' });
    await O({ action: 'createEvent', eventId: 'ev_r', name: 'Rome', regionId: 'rg_it' });
    await O({ action: 'createEvent', eventId: 'ev_p', name: 'Paris', regionId: 'rg_fr' });
    for (const l of ['wh_it', 'wh_fr', 'ev_r', 'ev_p']) await O({ action: 'setStockBulk', location: l, items: [{ bookId: 'sr_en', qty: 20 }], override: true });
    await O({ action: 'peopleAdd', email: 'two@example.com', name: 'Two', role: 'S', placeId: 'ev_r' });
    await O({ action: 'peopleAdd', email: 'two@example.com', name: 'Two', role: 'IN', placeId: 'rg_fr' });
    const me = (await T({ action: 'me' })).result || {}, groups = [...new Set((me.grants || []).filter(g => g.usable).map(g => g.group))];
    const st = (await T({ action: 'getState' })).state || {}, evs = (st.events || []).map(e => e.eventId).sort().join(), invLocs = [...new Set((st.inventory || []).map(x => x.location))].sort().join();
    let sell = await T({ action: 'sell', saleId: 'S1', location: 'ev_r', bookId: 'sr_en', legs: [{ type: 'Cash', cur: 'EUR', amt: 10 }] });
    let move = await T({ action: 'transferMulti', moves: [{ from: 'wh_fr', to: 'ev_p', bookId: 'sr_en', qty: 2 }], note: '', movePrefix: 'Mx' });
    let sellP = await T({ action: 'sell', saleId: 'S2', location: 'ev_p', bookId: 'sr_en', legs: [{ type: 'Cash', cur: 'EUR', amt: 10 }] });
    let moveI = await T({ action: 'transferMulti', moves: [{ from: 'wh_it', to: 'ev_r', bookId: 'sr_en', qty: 2 }], note: '', movePrefix: 'My' });
    if (practice) {
      ck(P + ': Seller in Rome + Inventory in France are one group, nothing to switch (' + groups.join(' / ') + ')', groups.length === 1);
      ck(P + ': one sign-in sees both places (' + evs + ' | ' + invLocs + ')', /ev_r/.test(invLocs) && /wh_fr/.test(invLocs));
      ck(P + ': sells in Rome (' + (sell.error || 'ok') + ')', sell.ok);
      ck(P + ': moves books in France without switching (' + (move.error || 'ok') + ')', move.ok);
      ck(P + ': each role keeps to its own rules: no selling in Paris (' + (sellP.error || 'sold!') + ')', !sellP.ok);
      ck(P + ': …and no moving books in Italy (' + (moveI.error || 'moved!') + ')', !moveI.ok);
    } else {
      ck(P + ': unchanged: two groups to switch between (' + groups.length + ')', groups.length === 2);
    }
  }
  let bad = 0; t.forEach(([n, ok]) => { console.log((ok ? 'PASS ' : 'FAIL ') + n); if (!ok) bad++; });
  console.log(bad ? bad + ' FAILED' : 'b625: all ' + t.length + ' passed'); process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
