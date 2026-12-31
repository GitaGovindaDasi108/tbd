/* node test/b740.js   (real server code, live and practice)
   b740 (Gita, 31 Dec 2026, 4:30 PM IST): marking a Sell to Ship order paid as Aman Dua said "Not saved (markPaidBundle) — That
   action is not available on this link." Whoever may mark a single sale paid may mark a sale of several lines paid: at their
   own places only, and a Global Seller only their own sales. */
const path = require('path'), ROOT = path.join(__dirname, '..');
require('child_process').execFileSync(process.execPath, [path.join(ROOT, 'server', 'build.cjs')], { stdio: 'ignore' });
(async () => {
  const { DatabaseSync } = require('node:sqlite'), { makeServer } = await import(path.join(ROOT, 'server', 'src', 'core.js'));
  const t = [], ck = (n, ok, why) => t.push([n + (ok || why === undefined ? '' : ' ' + JSON.stringify(why)), !!ok]);
  for (const practice of [false, true]) {
    const T = practice ? 'practice: ' : 'live: ', db = new DatabaseSync(':memory:');
    const sql = (s, ...p) => { const st = db.prepare(s); if (/^\s*select/i.test(s)) return st.all(...p); st.run(...p); return []; };
    const srv = makeServer({ exec: sql, timeZone: 'UTC', fetchImpl: async () => { throw new Error('offline'); }, googleClientId: 'c', adminEmails: 'owner@example.com', practice });
    const who = { gs: ['GS', ''], gs2: ['GS', ''], sel: ['S', 'ev_g'], el: ['EL', 'ev_g'], rs: ['RS', 'rg_d'], rl: ['RL', 'rg_d'], sl: ['SL', 'SEASON'], far: ['S', 'ev_b'], rlfar: ['RL', 'rg_m'], inv: ['IN', 'rg_d'], log: ['LL', ''] };
    for (const w of ['owner', ...Object.keys(who)]) sql('INSERT INTO session (token, email, exp, made) VALUES (?, ?, ?, ?)', w, w + '@example.com', Date.now() + 864e5, Date.now());
    const J = async (w, p) => JSON.parse(await srv.request({ postData: { contents: JSON.stringify(Object.assign({}, p, { s: w })) } }));
    const st0 = (await J('owner', { action: 'getState' })).state, SA = st0.activeSeason, B = st0.books.map(b => b.id);
    const A = (w, p) => J(w, Object.assign({ season: SA }, p)), O = async p => { const r = await A('owner', p); if (!r.ok) throw new Error(p.action + ': ' + r.error); return r; };
    for (const [r, w, n] of [['rg_d', 'wh_d', 'Delhi'], ['rg_m', 'wh_m', 'Mumbai']]) await O({ action: 'createRegion', regionId: r, whLoc: w, name: n, currencies: 'INR' });
    for (const [e, r] of [['ev_g', 'rg_d'], ['ev_b', 'rg_m']]) await O({ action: 'createEvent', eventId: e, name: e, regionId: r });
    for (const w in who) { const r = await A('owner', { action: 'peopleAdd', email: w + '@example.com', name: w.toUpperCase(), role: who[w][0], placeId: who[w][1] === 'SEASON' ? SA : who[w][1] }); if (!r.ok) throw new Error(w + ' ' + r.error); }
    await O({ action: 'adjustStockBulk', location: 'ev_g', items: B.slice(0, 2).map(b => ({ bookId: b, delta: 60 })), override: true, movePrefix: 'Mg' });
    // Two books, unpaid, shipped to the buyer in the same save.
    const sell = async (w, id) => { const r = await A(w, { action: 'sellBundle', keepBundleId: id, location: 'ev_g', items: B.slice(0, 2).map(b => ({ bookId: b, pre: false })), legs: [{ type: 'Pending', cur: 'INR', amt: 900 }],
      pending: true, name: 'Madhava', override: true, ship: { payer: 'buyer', address: '12 MG Road', confName: 'To Be Assigned' } }); if (!r.ok) throw new Error('sell ' + w + ': ' + r.error); };
    const rows = async id => (await A('owner', { action: 'getState' })).state.sales.filter(x => x.bundle === id);
    const paid = async id => { const r = await rows(id); return r.length >= 2 && r.every(x => !x.pending && x.paid && x.p1type !== 'Pending'); };
    const owed = async id => { const r = await rows(id); return r.length >= 2 && r.every(x => x.pending); };
    const pay = (w, id, x) => A(w, Object.assign({ action: 'markPaidBundle', bundle: id, payType: 'GPay' }, x));
    let r;
    await sell('gs', 'Bgs');
    r = await pay('gs2', 'Bgs'); ck(T + "a Global Seller may not mark someone else's paid", !r.ok && /sales you made yourself/.test(r.error) && await owed('Bgs'), r);
    for (const w of ['far', 'rlfar']) { r = await pay(w, 'Bgs'); ck(T + w + ', of another region, is refused', !r.ok && /another location/.test(r.error) && await owed('Bgs'), r); }
    for (const w of ['inv', 'log']) { r = await pay(w, 'Bgs'); ck(T + w + ' (books only) is refused', !r.ok && await owed('Bgs'), r); }
    r = await pay('gs', 'Bgs', { opId: 'op_same' }); ck(T + 'a Global Seller marks their own shipped sale of two books paid', r.ok && await paid('Bgs'), r);
    r = await A('gs', { action: 'undoLast' }); ck(T + '…↶ takes it back', r.ok && await owed('Bgs'), r);
    r = await A('gs', { action: 'redoLast' }); ck(T + '…↷ marks it paid again', r.ok && await paid('Bgs'), r);
    for (const w of ['sel', 'el', 'rs', 'rl', 'sl', 'owner']) { await sell('owner', 'B' + w); r = await pay(w, 'B' + w); ck(T + w + ' marks one at their own place paid', r.ok && await paid('B' + w), r); }
    // "Try again": the same change, with the same id, that was refused before.
    await sell('sel', 'Btry');
    r = await pay('far', 'Btry', { opId: 'op_try' }); const no = !r.ok;
    r = await pay('sel', 'Btry', { opId: 'op_try' }); ck(T + 'a change refused once goes through when sent again', no && r.ok && await paid('Btry'), r);
    if (practice) { await sell('gs', 'Bva'); r = await pay('owner', 'Bva', { va: { email: 'gs@example.com' } }); ck(T + 'through View as', r.ok && await paid('Bva'), r); }
  }
  t.forEach(([n, ok]) => console.log((ok ? 'PASS ' : 'FAIL ') + n));
  const bad = t.filter(x => !x[1]).length; console.log(bad ? bad + ' FAILED' : 'b740: all ' + t.length + ' passed'); process.exit(bad ? 1 : 0);
})();
