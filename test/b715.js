/* node test/b715.js   (real server code)
   b715 (Gita, practice Build Note #225, 28 Dec 2026): "Devotee in charge of delivery confirmation is not optional. If we don't
   know, there should be a "To Be Assigned" Then a to-do comes up for the person entering to remind them to assign it. ... The
   person in charge of delivery confirmation gets a notification, "Please confirm when BUYER has received BOOK NAME (if just
   one) or # of BOOKS (if more than one)." */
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
    const T = practice ? 'practice: ' : 'live: ';
    let n = (await nt('sel')).find(i => i.kind === 'ssassign');
    ck(T + 'To Be Assigned: "Assign who confirms delivery" on the To Do of whoever chose it', n && n.id === 's1' && /^Assign who confirms delivery: .* \u2014 Madhava$/.test(n.text), n);
    ck(T + 'and on nobody else\u2019s', !(await nt('owner')).some(i => i.kind === 'ssassign') && !(await nt('rid')).some(i => i.kind === 'ssassign'));
    let r2 = await A('sel', { action: 'saleShipSet', id: 's1', location: 'ev_g', ship: { confId: 'rl@example.com', confName: 'RL' } });
    ck(T + 'assigned', r2.ok, r2);
    ck(T + 'it leaves the To Do once someone is named', !(await nt('sel')).some(i => i.kind === 'ssassign'));
    n = (await nt('rl')).find(i => i.kind === 'ssconf');
    ck(T + 'the person named: "Please confirm when Madhava has received <book>"', n && /^Please confirm when Madhava has received \S/.test(n.text) && !/books$/.test(n.text), n);
    await O({ action: 'adjustStockBulk', location: 'ev_g', items: B.slice(1, 2).map(b => ({ bookId: b, delta: 5 })), override: true, movePrefix: 'Mh' });
    r2 = await A('sel', { action: 'sellBundle', keepBundleId: 'B2', location: 'ev_g', items: [{ bookId: B[0] }, { bookId: B[1] }], legs: [{ type: 'Cash', cur: 'INR', amt: 900 }], name: 'Lila', ship: { payer: 'buyer', address: 'x', confId: 'rl@example.com', confName: 'RL' } });
    n = (await nt('rl')).find(i => i.kind === 'ssconf' && i.id === 'B2');
    ck(T + 'more than one book: the number of books', r2.ok && n && n.text === 'Please confirm when Lila has received 2 books', [r2.ok, n && n.text]);
  }
  t.forEach(([n, ok]) => console.log((ok ? 'PASS ' : 'FAIL ') + n));
  const bad = t.filter(x => !x[1]).length; console.log(bad ? bad + ' FAILED' : 'b715: all ' + t.length + ' passed'); process.exit(bad ? 1 : 0);
})();
