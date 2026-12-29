/* node test/b712.js   (real server code)
   b712 (Gita, practice Build Note #228, 30 Dec 2026): Ahmedabad's "Sales to ship" was on the To Do of Mumbai's Regional
   Inventory Lead. A Regional Inventory Lead reaches its whole season to move books, but a sale to ship is its own region's. */
const path = require('path'), ROOT = path.join(__dirname, '..');
require('child_process').execFileSync(process.execPath, [path.join(ROOT, 'server', 'build.cjs')], { stdio: 'ignore' });
(async () => {
  const { DatabaseSync } = require('node:sqlite'), { makeServer } = await import(path.join(ROOT, 'server', 'src', 'core.js'));
  const t = [], ck = (n, ok, why) => t.push([n + (ok || why === undefined ? '' : ' ' + JSON.stringify(why)), !!ok]);
  for (const practice of [false, true]) {
    const db = new DatabaseSync(':memory:');
    const sql = (s, ...p) => { const st = db.prepare(s); if (/^\s*select/i.test(s)) return st.all(...p); st.run(...p); return []; };
    const srv = makeServer({ exec: sql, timeZone: 'UTC', fetchImpl: async () => { throw new Error('offline'); }, googleClientId: 'c', adminEmails: 'owner@example.com', practice });
    for (const w of ['owner', 'sel', 'rid', 'rim', 'rl']) sql('INSERT INTO session (token, email, exp, made) VALUES (?, ?, ?, ?)', w, w + '@example.com', Date.now() + 864e5, Date.now());
    const J = async (w, p) => JSON.parse(await srv.request({ postData: { contents: JSON.stringify(Object.assign({}, p, { s: w })) } }));
    const st0 = (await J('owner', { action: 'getState' })).state, SA = st0.activeSeason, B = st0.books.map(b => b.id);
    const A = (w, p) => J(w, Object.assign({ season: SA }, p)), O = async p => { const r = await A('owner', p); if (!r.ok) throw new Error(p.action + ': ' + r.error); return r; };
    await O({ action: 'setMyName', name: 'Gita' });
    for (const [r, w, n] of [['rg_d', 'wh_d', 'Delhi'], ['rg_m', 'wh_m', 'Mumbai']]) await O({ action: 'createRegion', regionId: r, whLoc: w, name: n, currencies: 'INR' });
    await O({ action: 'createEvent', eventId: 'ev_g', name: 'Gurugram', regionId: 'rg_d' });
    await O({ action: 'createEvent', eventId: 'ev_b', name: 'Bandra', regionId: 'rg_m' });
    for (const [w, role, pl] of [['sel', 'S', 'ev_g'], ['rid', 'RI', 'rg_d'], ['rim', 'RI', 'rg_m'], ['rl', 'RL', 'rg_m']])
      await A('owner', { action: 'peopleAdd', email: w + '@example.com', name: w.toUpperCase(), role, placeId: pl });
    await O({ action: 'adjustStockBulk', location: 'ev_g', items: B.slice(0, 1).map(b => ({ bookId: b, delta: 20 })), override: true, movePrefix: 'Mg' });
    const r = await A('sel', { action: 'sell', saleId: 's1', location: 'ev_g', bookId: B[0], legs: [{ type: 'Cash', cur: 'INR', amt: 500 }], name: 'Madhava', ship: { payer: 'buyer', address: '12 MG Road', confName: 'To Be Assigned' } });
    ck((practice ? 'practice' : 'live') + ': the sale ships', r.ok, r);
    const nt = async w => ((JSON.parse(await srv.request({ postData: { contents: JSON.stringify({ action: 'notices', s: w }) } })).result || {}).items || []);
    const has = async w => (await nt(w)).some(i => i.kind === 'ordship');
    const T = practice ? 'practice: ' : 'live: ';
    ck(T + "Mumbai's Regional Inventory Lead is not told of Delhi's sale to ship", !(await has('rim')));
    ck(T + "Delhi's Regional Inventory Lead is", await has('rid'));
    ck(T + "Mumbai's Regional Lead is not", !(await has('rl')));
    ck(T + 'Universal is', await has('owner'));
  }
  t.forEach(([n, ok]) => console.log((ok ? 'PASS ' : 'FAIL ') + n));
  const bad = t.filter(x => !x[1]).length; console.log(bad ? bad + ' FAILED' : 'b712: all ' + t.length + ' passed'); process.exit(bad ? 1 : 0);
})();
