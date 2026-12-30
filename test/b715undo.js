/* node test/b715undo.js   (real server code)
   b715 (Gita, practice Build Note #226, 28 Dec 2026): "Make sure redo works at all levels. If I do something from my permission
   level whatever it is, the undo button should just work". Every role makes a change of its own, then ↶ takes it back and ↷
   brings it again. Before b715 Inventory, Regional Inventory Lead, Logistics, Global Seller, Finance and Finance Assistant were
   refused. Nobody's ↶ reaches anyone else's change. */
const path = require('path'), ROOT = path.join(__dirname, '..');
require('child_process').execFileSync(process.execPath, [path.join(ROOT, 'server', 'build.cjs')], { stdio: 'ignore' });
(async () => {
  const log = console.log; console.log = () => {};
  const { DatabaseSync } = require('node:sqlite'), { makeServer } = await import(path.join(ROOT, 'server', 'src', 'core.js'));
  const t = [], ck = (n, ok, why) => t.push([n + (ok || why === undefined ? '' : ' ' + JSON.stringify(why)), !!ok]);
  for (const practice of [false, true]) {
    const T = practice ? 'practice: ' : 'live: ';
    const db = new DatabaseSync(':memory:');
    const sql = (s, ...p) => { const st = db.prepare(s); if (/^\s*select/i.test(s)) return st.all(...p); st.run(...p); return []; };
    const srv = makeServer({ exec: sql, timeZone: 'UTC', fetchImpl: async () => { throw new Error('offline'); }, googleClientId: 'c', adminEmails: 'owner@example.com', practice });
    const roles = { U: '', LL: '', GS: '', F: '', FA: '', AS: '', SL: 'S', SA: 'S', RL: 'rg_d', RA: 'rg_d', IN: 'rg_d', RI: 'rg_d', EL: 'ev_g', RS: 'rg_d', S: 'ev_g' };
    if (!practice) delete roles.GS;   // the Global Seller role is practice only
    for (const w of ['owner', ...Object.keys(roles).map(r => r.toLowerCase())]) sql('INSERT INTO session (token, email, exp, made) VALUES (?, ?, ?, ?)', w, w + '@example.com', Date.now() + 864e5, Date.now());
    const J = async (w, p) => JSON.parse(await srv.request({ postData: { contents: JSON.stringify(Object.assign({}, p, { s: w })) } }));
    const st0 = (await J('owner', { action: 'getState' })).state, SA = st0.activeSeason, B = st0.books[0].id;
    const A = (w, p) => J(w, Object.assign({ season: SA }, p)), O = async p => { const r = await A('owner', p); if (!r.ok) throw new Error(p.action + ': ' + r.error); return r; };
    await O({ action: 'createRegion', regionId: 'rg_d', whLoc: 'wh_d', name: 'Delhi', currencies: 'INR' });
    await O({ action: 'createEvent', eventId: 'ev_g', name: 'Gurugram', regionId: 'rg_d' });
    for (const [r, pl] of Object.entries(roles)) await O({ action: 'peopleAdd', email: r.toLowerCase() + '@example.com', name: 'P' + r, role: r, placeId: pl === 'S' ? SA : pl });
    await O({ action: 'adjustStockBulk', location: 'wh_d', items: [{ bookId: B, delta: 100 }], override: true });
    await O({ action: 'adjustStockBulk', location: 'ev_g', items: [{ bookId: B, delta: 100 }], override: true });
    const qty = async loc => { const s = (await J('owner', { action: 'getState', season: SA })).state; return Number(((s.inventory || []).find(x => x.location === loc && x.bookId === B) || {}).qty) || 0; };
    const cats = async () => JSON.stringify(((await A('owner', { action: 'expRulesGet' })).result || {}));
    let n = 0;
    const sell = w => () => A(w, { action: 'sell', saleId: 'x' + (++n), location: 'ev_g', bookId: B, legs: [{ type: 'Cash', cur: 'INR', amt: 300 }] });
    const sells = { probe: () => qty('ev_g') };
    const moves = { probe: () => qty('wh_d') };
    const plan = {
      U: [sell('u'), sells], AS: [sell('as'), sells], SL: [sell('sl'), sells], RL: [sell('rl'), sells], EL: [sell('el'), sells], RS: [sell('rs'), sells], S: [sell('s'), sells],
      IN: [() => A('in', { action: 'transferBulk', from: 'wh_d', to: 'ev_g', items: [{ bookId: B, qty: 1 }] }), moves],
      RI: [() => A('ri', { action: 'transferBulk', from: 'wh_d', to: 'ev_g', items: [{ bookId: B, qty: 1 }] }), moves],
      LL: [() => A('ll', { action: 'adjustStockBulk', location: 'wh_d', items: [{ bookId: B, delta: 1 }] }), moves],
      GS: [() => A('gs', { action: 'transferBulk', from: 'wh_d', to: 'ev_g', items: [{ bookId: B, qty: 1 }] }), moves],
      F: [() => A('f', { action: 'expCatAdd', name: 'Tolls ' + (++n) }), { probe: cats }],
    };
    for (const r of Object.keys(roles)) {
      const w = r.toLowerCase(), p = plan[r];
      if (!p) {   // no change of their own to make: ↶ ↷ still answer, and take back nothing of anyone else's
        const before = await qty('ev_g'), u = await A(w, { action: 'undoLast' }), d = await A(w, { action: 'redoLast' });
        ck(T + r + ': ↶ ↷ answer, with nothing of theirs to take back', u.ok && d.ok && !(u.result || {}).text && await qty('ev_g') === before, [u.error, d.error]);
        continue;
      }
      const was = await p[1].probe(), m = await p[0]();
      const now = await p[1].probe();
      ck(T + r + ': makes a change', m.ok && now !== was, [m.error, was, now]);
      const u = await A(w, { action: 'undoLast' }), afterU = await p[1].probe();
      ck(T + r + ': ↶ takes it back', u.ok && !!(u.result || {}).text && afterU === was, [u.error, u.result, was, afterU]);
      const d = await A(w, { action: 'redoLast' }), afterD = await p[1].probe();
      ck(T + r + ': ↷ brings it again', d.ok && afterD === now, [d.error, now, afterD]);
      if (r === 'F') ck(T + 'F: no app state comes back to Finance', !u.state && !d.state);
    }
    // Universal's own last change (the stock it entered) is still in place: nobody else's ↶ reached it.
    const sold = ['U', 'AS', 'SL', 'RL', 'EL', 'RS', 'S'].length, tot = await qty('wh_d') + await qty('ev_g');
    ck(T + 'nobody took back anyone else\u2019s change (200 entered, +1 by Logistics, every sale still there)', tot === 200 + 1 - sold, tot);
  }
  t.forEach(([n, ok]) => log((ok ? 'PASS ' : 'FAIL ') + n));
  const bad = t.filter(x => !x[1]).length; log(bad ? bad + ' FAILED' : 'b715 undo: all ' + t.length + ' passed'); process.exit(bad ? 1 : 0);
})();
