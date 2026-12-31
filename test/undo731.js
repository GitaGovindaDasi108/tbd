/* node test/undo731.js   (real server code)
   b731 (Gita, 31 Dec 2026): one ↶ takes back a whole reconciliation ("When you click undo on a reconciliation submission, it should undo
   everything, not pieces one at a time") and ↷ brings it all back; "Add fake stock" works only in the training space, for anyone with a
   role there; Solo's "Revert to live app" copies the live records; the Reconcile notes reach App Developers, not only the owner. */
const path = require('path'), ROOT = path.join(__dirname, '..');
require('child_process').execFileSync(process.execPath, [path.join(ROOT, 'server', 'build.cjs')], { stdio: 'ignore' });
(async () => {
  const { DatabaseSync } = require('node:sqlite'), { makeServer } = await import(path.join(ROOT, 'server', 'src', 'core.js'));
  const t = [], ck = (n, ok, why) => t.push([n + (ok || why === undefined ? '' : ' ' + JSON.stringify(why)), !!ok]);
  const mk = async (practice, extra) => {
    const db = new DatabaseSync(':memory:'), sql = (s, ...p) => { const st = db.prepare(s); return /^\s*select/i.test(s) ? st.all(...p) : (st.run(...p), []); };
    const srv = makeServer(Object.assign({ exec: sql, timeZone: 'UTC', fetchImpl: async () => { throw new Error('offline'); }, googleClientId: 'c', adminEmails: 'owner@example.com', practice }, extra || {}));
    const who = { owner: null, dev: ['AD', ''], el: ['EL', 'ev_n'], s: ['S', 'ev_n'] };
    for (const w of Object.keys(who)) sql('INSERT INTO session (token, email, exp, made) VALUES (?, ?, ?, ?)', w, w + '@example.com', Date.now() + 864e5, Date.now());
    const J = async (w, p) => JSON.parse(await srv.request({ postData: { contents: JSON.stringify(Object.assign({}, p, { s: w })) } }));
    const st0 = (await J('owner', { action: 'getState' })).state, SA = st0.activeSeason, bk = st0.books[0], b2 = st0.books[1];
    const A = async (w, p) => J(w, Object.assign({ season: SA }, p)), O = async p => { const r = await A('owner', p); if (!r.ok) throw new Error(p.action + ': ' + r.error); return r; };
    const O1 = async p => { const r = await A('owner', p); if (!r.ok && !/already/.test(r.error)) throw new Error(p.action + ': ' + r.error); return r; };   // a practice space may already hold live's copy
    await O1({ action: 'createRegion', regionId: 'rg_d', whLoc: 'wh_d', name: 'Delhi', currencies: 'INR' });
    await O1({ action: 'createEvent', eventId: 'ev_n', name: 'Noida', regionId: 'rg_d' });
    for (const [w, r] of Object.entries(who)) if (r) await O1({ action: 'peopleAdd', email: w + '@example.com', name: 'P ' + w, role: r[0], placeId: r[1] });
    await O({ action: 'adjustStockBulk', location: 'ev_n', items: [{ bookId: bk.id, delta: 20 }, { bookId: b2.id, delta: 20 }], override: true, movePrefix: 'Mn' });
    const qty = async (loc, b) => { const s = (await O({ action: 'getState' })).state; return (s.inventory || []).filter(x => x.location === loc && x.bookId === b).reduce((a, x) => a + Number(x.qty || 0), 0); };
    return { srv, J, A, O, SA, bk, b2, qty, sql };
  };

  // ↶ for a group: two changes sent as one reconciliation go back together, and ↷ brings both back.
  { const X = await mk(false), { A, O, bk, b2, qty } = X;
    const cash = [{ type: 'Cash', cur: 'INR', amt: 100 }];
    await A('el', { action: 'sell', location: 'ev_n', bookId: bk.id, qty: 1, legs: cash, name: 'Solo sale', saleId: 'S0' });
    const r1 = await A('el', { action: 'sell', location: 'ev_n', bookId: bk.id, qty: 2, legs: cash, name: 'A', saleId: 'S1', grp: 'rgTEST' });
    const r2 = await A('el', { action: 'sell', location: 'ev_n', bookId: b2.id, qty: 3, legs: cash, name: 'B', saleId: 'S2', grp: 'rgTEST' });
    ck('two changes of one reconciliation saved', r1.ok && r2.ok, [r1.error, r2.error]);
    ck('…stock after them 18 and 19', await qty('ev_n', bk.id) === 18 && await qty('ev_n', b2.id) === 19, [await qty('ev_n', bk.id), await qty('ev_n', b2.id)]);
    let u = await A('el', { action: 'undoLast' });
    ck('one ↶ takes both back (19 and 20), not the sale before them', u.ok && await qty('ev_n', bk.id) === 19 && await qty('ev_n', b2.id) === 20, [u.error, await qty('ev_n', bk.id), await qty('ev_n', b2.id)]);
    u = await A('el', { action: 'redoLast' });
    ck('one ↷ brings both back', u.ok && await qty('ev_n', bk.id) === 18 && await qty('ev_n', b2.id) === 19, [u.error, await qty('ev_n', bk.id), await qty('ev_n', b2.id)]);
    u = await A('el', { action: 'undoLast' }); u = await A('el', { action: 'undoLast' });
    ck('the next ↶ after the group takes back only the sale before it', u.ok && await qty('ev_n', bk.id) === 20 && await qty('ev_n', b2.id) === 20, [u.error, await qty('ev_n', bk.id)]);
    // What a person in charge passes is one group with its passing (rcHold), set by the server.
    const r3 = await A('el', { action: 'sell', location: 'ev_n', bookId: bk.id, qty: 1, legs: cash, name: 'C', saleId: 'S3', rcHold: 'rhX' });
    const r4 = await A('el', { action: 'sell', location: 'ev_n', bookId: b2.id, qty: 1, legs: cash, name: 'D', saleId: 'S4', rcHold: 'rhX' });
    u = await A('el', { action: 'undoLast' });
    ck('passed changes (same review) go back with one ↶ too', r3.ok && r4.ok && u.ok && await qty('ev_n', bk.id) === 20 && await qty('ev_n', b2.id) === 20, [r3.error, u.error, await qty('ev_n', bk.id), await qty('ev_n', b2.id)]);
    // Reconcile notes: App Developers now, not only the owner.
    const n = await A('dev', { action: 'reconNote', location: 'ev_n', text: 'checked by the developer' });
    ck('an App Developer may write a Reconcile note', n.ok, n.error);
    const sd = (await A('dev', { action: 'getState' })).state, se = (await A('el', { action: 'getState' })).state;
    const txt = s => JSON.stringify((s.recon || []).filter(r => r.kind === 'note'));
    ck('…an App Developer sees it; an Event Lead does not', /checked by the developer/.test(txt(sd)) && !/checked by the developer/.test(txt(se)), [txt(sd).slice(0, 200), txt(se).slice(0, 200)]);
    const fk = await A('s', { action: 'fakeStock', location: 'ev_n', items: [{ bookId: bk.id, delta: 5 }] });
    ck('live: fake stock is refused', !fk.ok && /training/.test(fk.error), fk.error);
  }
  // The training space: fake stock by a seller there; Revert to live app.
  { const LIVE = await mk(false, { practiceSecret: 'sec' }), live = LIVE.srv;
    await LIVE.O({ action: 'adjustStockBulk', location: 'wh_d', items: [{ bookId: LIVE.bk.id, delta: 7 }], override: true, movePrefix: 'Mlive' });
    const fetchImpl = async (url, o) => { const p = JSON.parse(o.body); if (url !== 'http://live.test/') throw new Error('offline');
      if (p.action === 'practiceExport' && p.secret !== 'sec') return { text: async () => JSON.stringify({ ok: false, error: 'Not allowed.' }) };
      const txt = await live.request({ postData: { contents: JSON.stringify(p) } }); return { text: async () => txt }; };
    const X = await mk(true, { fetchImpl, liveUrl: 'http://live.test/', liveSecret: 'sec' }), { A, bk, qty } = X;
    const fk = await A('s', { action: 'fakeStock', location: 'ev_n', items: [{ bookId: bk.id, delta: 5 }, { bookId: bk.id, delta: -3 }], movePrefix: 'Ftest' });
    ck('training: a seller adds fake stock where they are', fk.ok && await qty('ev_n', bk.id) === 25, [fk.error, await qty('ev_n', bk.id)]);
    const fk2 = await A('s', { action: 'fakeStock', location: 'wh_d', items: [{ bookId: bk.id, delta: 5 }] });
    ck('…but not where their role is not', !fk2.ok, fk2.error);
    const u = await A('s', { action: 'undoLast' });
    ck('…and ↶ takes it back', u.ok && await qty('ev_n', bk.id) === 20, [u.error, await qty('ev_n', bk.id)]);
    const c = await A('s', { action: 'soloCopyLive' });
    const inv = c.ok && ((c.result.tables._inventory || {}).rows || []), cols = c.ok && (c.result.tables._inventory || {}).cols;
    const at = inv && inv.map(r => Object.fromEntries(cols.map((k, i) => [k, r[i]]))).find(r => r.location === 'wh_d' && r.bookId === bk.id);
    ck('Revert to live app: the copy is the live records (7 at Delhi)', c.ok && at && Number(at.qty) === 7, [c.error, at]);
  }
  t.forEach(([n, ok]) => console.log((ok ? 'PASS ' : 'FAIL ') + n));
  const bad = t.filter(x => !x[1]).length; console.log(bad ? bad + ' FAILED' : 'undo731: all ' + t.length + ' passed'); process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
