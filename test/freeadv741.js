/* node test/freeadv741.js   (real server code, practice and live)
   b741 (Gita, 1 Jan 2027: "we are giving away a free adventures for every big book we sell ... We need a pre-set that allows for the
   adventures to auto-couple with the sale without the adventures adding cost. We also need the ability to easily remove the
   adventures if the person declines it or if we forget to give it."). Practice first. */
const path = require('path'), ROOT = path.join(__dirname, '..');
require('child_process').execFileSync(process.execPath, [path.join(ROOT, 'server', 'build.cjs')], { stdio: 'ignore' });
(async () => {
  const { DatabaseSync } = require('node:sqlite'), fs = require('fs'), src = path.join(ROOT, 'server', 'src'), tmp = path.join(src, '_core741.tmp.js');
  /* In practice it is App Developers' only (trainees get the live rules), so the roles are tried with the switch on for everyone,
     as it will be once it is live. */
  const code = fs.readFileSync(path.join(src, 'core.js'), 'utf8'), all = code.replace('app.setFreeAdv_(on);', 'app.setFreeAdv_(true);'); if (all === code) throw new Error('switch not found');
  fs.writeFileSync(tmp, all); let on; try { on = await import(tmp); } finally { fs.unlinkSync(tmp); }
  const real = await import(path.join(src, 'core.js'));
  const t = [], ck = (n, ok, why) => t.push([n + (ok || why === undefined ? '' : ' ' + JSON.stringify(why)), !!ok]);
  for (const mode of ['on', 'practice', 'live']) {
    const practice = mode !== 'live', makeServer = (mode === 'on' ? on : real).makeServer, T = mode + ': ', db = new DatabaseSync(':memory:');
    const sql = (s, ...p) => { const st = db.prepare(s); if (/^\s*select/i.test(s)) return st.all(...p); st.run(...p); return []; };
    const srv = makeServer({ exec: sql, timeZone: 'UTC', fetchImpl: async () => { throw new Error('offline'); }, googleClientId: 'c', adminEmails: 'owner@example.com', practice, devEmails: 'owner@example.com' });
    const who = { sel: ['S', 'ev_g'], el: ['EL', 'ev_g'], rl: ['RL', 'rg_d'], far: ['EL', 'ev_b'], inv: ['IN', 'rg_d'] };
    for (const w of ['owner', ...Object.keys(who)]) sql('INSERT INTO session (token, email, exp, made) VALUES (?, ?, ?, ?)', w, w + '@example.com', Date.now() + 864e5, Date.now());
    const J = async (w, p) => JSON.parse(await srv.request({ postData: { contents: JSON.stringify(Object.assign({}, p, { s: w })) } }));
    const st0 = (await J('owner', { action: 'getState' })).state, SA = st0.activeSeason;
    const big = st0.books.filter(b => b.cat === 'big').map(b => b.id), adv = st0.books.filter(b => b.cat === 'aotm').map(b => b.id)[0];
    const A = (w, p) => J(w, Object.assign({ season: SA }, p)), O = async p => { const r = await A('owner', p); if (!r.ok) throw new Error(p.action + ': ' + r.error); return r; };
    for (const [r, w, n] of [['rg_d', 'wh_d', 'Delhi'], ['rg_m', 'wh_m', 'Mumbai']]) await O({ action: 'createRegion', regionId: r, whLoc: w, name: n, currencies: 'INR' });
    for (const [e, r] of [['ev_g', 'rg_d'], ['ev_b', 'rg_m'], ['ev_h', 'rg_d']]) await O({ action: 'createEvent', eventId: e, name: e, regionId: r });
    for (const w in who) { const r = await A('owner', { action: 'peopleAdd', email: w + '@example.com', name: w.toUpperCase(), role: who[w][0], placeId: who[w][1] }); if (!r.ok) throw new Error(w + ' ' + r.error); }
    await O({ action: 'adjustStockBulk', location: 'ev_g', items: [...big.slice(0, 3), adv].map(b => ({ bookId: b, delta: 30 })), override: true, movePrefix: 'Mg' });
    const S = async w => (await A(w || 'owner', { action: 'getState' })).state;
    const qty = async b => (((await S()).inventory.find(i => i.location === 'ev_g' && i.bookId === b)) || {}).qty || 0;
    const ev = async (id, w) => (await S(w)).events.find(e => e.eventId === id) || {}, reg = async id => (await S()).regions.find(e => e.regionId === id) || {};
    const rows = async id => (await S()).sales.filter(x => x.bundle === id).sort((a, b) => a.saleId > b.saleId ? 1 : -1);
    let r;
    if (!practice) { r = await A('owner', { action: 'setFreeAdv', location: 'ev_g', book: adv }); ck(T + 'not there yet', !r.ok && /practice app only/.test(r.error), r);
      r = await O({ action: 'sellBundle', keepBundleId: 'Bl', location: 'ev_g', items: [{ bookId: big[0] }, { bookId: adv }], legs: [{ type: 'Cash', cur: 'INR', amt: 900 }], override: true });
      const l = await rows('Bl'); ck(T + 'a sale of two books is shared over both, as before', l.length === 2 && l.every(x => x.p1type === 'Cash' && x.p1amt > 0), l); continue; }
    if (mode === 'practice') { await O({ action: 'setFreeAdv', location: 'ev_g', book: adv }); ck(T + 'an App Developer has it', (await ev('ev_g')).freeAdv === adv);
      ck(T + 'someone training does not see it', !(await ev('ev_g', 'el')).freeAdv); r = await A('el', { action: 'setFreeAdv', location: 'ev_g', book: 'no' }); ck(T + '…and cannot change it', !r.ok, r); continue; }
    // The pre-set.
    for (const w of ['sel', 'far', 'inv']) { r = await A(w, { action: 'setFreeAdv', location: 'ev_g', book: adv }); ck(T + w + ' may not set it here', !r.ok && !(await ev('ev_g')).freeAdv, r); }
    r = await A('el', { action: 'setFreeAdv', location: 'wh_d', book: adv }); ck(T + 'an Event Lead may not set it for the region', !r.ok, r);
    r = await A('owner', { action: 'setFreeAdv', location: 'ev_g', book: big[0] }); ck(T + 'only an Adventures can be the free one', !r.ok, r);
    r = await A('rl', { action: 'setFreeAdv', location: 'wh_d', book: adv }); ck(T + 'the Regional Lead sets it for the region', r.ok && (await reg('rg_d')).freeAdv === adv, r);
    r = await A('el', { action: 'setFreeAdv', location: 'ev_g', book: 'no' }); ck(T + 'the Event Lead stops it at the event', r.ok && (await ev('ev_g')).freeAdv === 'no', r);
    r = await A('el', { action: 'undoLast' }); ck(T + '↶ takes that back', r.ok && !(await ev('ev_g')).freeAdv, r);
    r = await A('el', { action: 'redoLast' }); ck(T + '↷ does it again', r.ok && (await ev('ev_g')).freeAdv === 'no', r);
    r = await A('el', { action: 'setFreeAdv', location: 'ev_g', book: adv }); ck(T + 'a seller sees it', r.ok && (await ev('ev_g', 'sel')).freeAdv === adv, r);
    // A sale with its free Adventures.
    const one = { bookId: big[0], pre: false }, free = { bookId: adv, pre: false, free: true };
    const sell = (w, id, items, x) => A(w, Object.assign({ action: 'sellBundle', keepBundleId: id, location: 'ev_g', items, legs: [{ type: 'Cash', cur: 'INR', amt: 500 }], override: true }, x));
    const edit = (w, id, items, x) => A(w, Object.assign({ action: 'editBundle', bundle: id, location: 'ev_g', items, legs: [{ type: 'Cash', cur: 'INR', amt: 500 }], override: true }, x));
    const gift = x => x.bookId === adv && x.p1type === 'Gift' && !Number(x.p1amt) && x.paid && !x.pending && !Number(x.dueamt) && !Number(x.disc);
    const q0 = await qty(adv), b0 = await qty(big[0]);
    r = await sell('sel', 'B1', [free, one]); let l = await rows('B1');
    ck(T + 'the Big Book keeps the whole price, the Adventures is a gift', r.ok && l.length === 2 && l[0].bookId === big[0] && l[0].p1amt === 500 && gift(l[1]), l);
    ck(T + 'both leave the shelf', await qty(adv) === q0 - 1 && await qty(big[0]) === b0 - 1);
    r = await sell('sel', 'B1', [one, free]); ck(T + 'sent twice, recorded once', r.ok && (await rows('B1')).length === 2 && await qty(adv) === q0 - 1);
    r = await edit('sel', 'B1', [one, free]); l = await rows('B1'); ck(T + 'an edit saved untouched changes nothing', r.ok && !l.some(x => x.editedBy) && l[0].p1amt === 500 && gift(l[1]), l);
    const keep = l[0].saleId; r = await edit('sel', 'B1', [one]); l = await rows('B1');
    ck(T + 'declined: taken off in Edit, back on the shelf, the money untouched', r.ok && l.length === 1 && l[0].saleId === keep && l[0].p1amt === 500 && l[0].p1type === 'Cash' && await qty(adv) === q0, l);
    r = await A('sel', { action: 'undoLast' }); ck(T + '↶ puts it back', r.ok && (await rows('B1')).length === 2 && await qty(adv) === q0 - 1, r);
    r = await A('sel', { action: 'redoLast' }); ck(T + '↷ takes it off again', r.ok && (await rows('B1')).length === 1 && await qty(adv) === q0, r);
    r = await edit('sel', 'B1', [one, free]); l = await rows('B1'); ck(T + 'ticked again in Edit', r.ok && l.length === 2 && l[0].p1amt === 500 && l.some(gift), l);
    r = await A('owner', { action: 'deleteBundle', bundle: 'B1' }); ck(T + 'deleted: both come back', r.ok && await qty(adv) === q0 && await qty(big[0]) === b0, r);
    // The same title bought and given in one sale.
    const adPaid = { bookId: adv, pre: false };
    r = await sell('sel', 'B2', [one, adPaid, free]); l = await rows('B2'); ck(T + 'an Adventures bought beside a free one keeps its price', r.ok && l.filter(gift).length === 1 && l.filter(x => x.bookId === adv && x.p1amt > 0).length === 1 && l.reduce((a, x) => a + Number(x.p1amt), 0) === 500, l);
    const freeId = l.find(gift).saleId; r = await edit('sel', 'B2', [one, adPaid]); l = await rows('B2'); ck(T + '…and the free one is the one taken off', r.ok && l.length === 2 && !l.some(x => x.saleId === freeId), l);
    // Pending, part paid, discount, donation.
    r = await sell('sel', 'B3', [one, free], { legs: [{ type: 'Pending', cur: 'INR', amt: 500 }], pending: true, name: 'Madhava' }); l = await rows('B3'); ck(T + 'payment pending: only the Big Book waits', r.ok && l[0].pending && gift(l[1]), l);
    r = await A('sel', { action: 'markPaidBundle', bundle: 'B3', payType: 'Cash' }); l = await rows('B3'); ck(T + '…marked paid, the free one stays a gift', r.ok && l[0].p1type === 'Cash' && l[0].paid && gift(l[1]), l);
    r = await sell('sel', 'B4', [one, free], { legs: [{ type: 'Cash', cur: 'INR', amt: 300 }], dueamt: 200, duecur: 'INR', name: 'Madhava' }); l = await rows('B4'); ck(T + 'part paid: the balance is on the Big Book', r.ok && l[0].dueamt === 200 && gift(l[1]), l);
    r = await A('sel', { action: 'instPay', bundle: 'B4', payType: 'Cash', amt: 200, cur: 'INR', location: 'ev_g' }); l = await rows('B4'); ck(T + '…and paid off', r.ok && l[0].paid && gift(l[1]), [r, l]);
    r = await sell('sel', 'B5', [one, { bookId: big[1] }, free, free], { disc: 70 }); l = await rows('B5'); ck(T + 'a discount is only on what was sold', r.ok && Math.round(l.reduce((a, x) => a + Number(x.disc || 0), 0)) === 70 && l.filter(gift).length === 2, l);
    r = await sell('sel', 'B6', [one, free], { extraDon: 50 }); l = await rows('B6'); ck(T + 'with a donation too', r.ok && l.length === 3 && l.find(x => x.bookId === big[0]).p1amt === 450 && l.some(gift) && l.find(x => x.type === 'DONATION').p1amt === 50, l);
    r = await sell('sel', 'B7', [free, free]); ck(T + 'never free books alone', !r.ok && !(await rows('B7')).length, r);
    r = await sell('sel', 'B8', [one].concat(Array(99).fill(free))); ck(T + 'never more than the shelf has', !r.ok && /Only/.test(r.error), r);
    r = await A('owner', { action: 'sell', saleId: 'Sg', location: 'ev_g', bookId: big[0], legs: [{ type: 'Gift', cur: 'INR', amt: 0 }], override: true }); ck(T + 'an ordinary gift is as before', r.ok, r);
  }
  t.forEach(([n, ok]) => console.log((ok ? 'PASS ' : 'FAIL ') + n));
  const bad = t.filter(x => !x[1]).length; console.log(bad ? bad + ' FAILED' : 'freeadv741: all ' + t.length + ' passed'); process.exit(bad ? 1 : 0);
})().catch(e => { console.log('FAIL ' + e.stack); process.exit(1); });
