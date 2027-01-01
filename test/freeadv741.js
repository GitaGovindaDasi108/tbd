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
      const l = await rows('Bl'); ck(T + 'a sale of two books is shared over both, as before', l.length === 2 && l.every(x => x.p1type === 'Cash' && x.p1amt > 0), l);
      await O({ action: 'sell', saleId: 'Sl', location: 'ev_g', bookId: big[0], legs: [{ type: 'Cash', cur: 'INR', amt: 500 }], override: true }); await O({ action: 'editSale', saleId: 'Sl', type: 'SALE', location: 'ev_g', bookId: big[0], legs: [{ type: 'Cash', cur: 'INR', amt: 500 }], free: { bookId: adv, n: 1 }, freeLoc: 'ev_g' });
      ck(T + 'an edit there adds nothing', !(await S()).sales.find(x => x.saleId === 'Sl').bundle); continue; }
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
    // Left out, then wanted after all: added in Edit of the sale, as a gift.
    const sale = (w, id, x) => A(w, Object.assign({ action: 'sell', saleId: id, location: 'ev_g', bookId: big[0], legs: [{ type: 'Cash', cur: 'INR', amt: 500 }], override: true }, x));
    const esale = (w, id, x) => A(w, Object.assign({ action: 'editSale', saleId: id, type: 'SALE', location: 'ev_g', bookId: big[0], legs: [{ type: 'Cash', cur: 'INR', amt: 500 }] }, x));
    const F = (n, x) => Object.assign({ free: { bookId: adv, n }, freeLoc: 'ev_g' }, x);
    const one1 = async id => (await S()).sales.filter(x => x.saleId === id)[0], lines = async id => { const o = await one1(id); return o && o.bundle ? rows(o.bundle) : o ? [o] : []; };
    let q1 = await qty(adv); await sale('sel', 'S1'); const s1 = await one1('S1'); r = await esale('sel', 'S1', F(1)); l = await lines('S1');
    ck(T + 'left out by mistake: added in Edit as a gift, the sale itself untouched', r.ok && l.length === 2 && l[0].saleId === 'S1' && l[0].p1amt === 500 && l[0].ts === s1.ts && gift(l[1]) && l[1].soldBy === s1.soldBy && l[1].location === 'ev_g' && await qty(adv) === q1 - 1, [r.error, l]);
    r = await esale('sel', 'S1', F(1)); ck(T + 'sent twice, added once', r.ok && (await lines('S1')).length === 2 && await qty(adv) === q1 - 1, r);
    r = await A('sel', { action: 'undoLast' }); l = await lines('S1'); ck(T + '↶ takes it back, one sale again', r.ok && l.length === 1 && !l[0].bundle && await qty(adv) === q1, [r, l, await qty(adv)]);
    r = await A('sel', { action: 'redoLast' }); ck(T + '↷ gives it again', r.ok && (await lines('S1')).length === 2 && await qty(adv) === q1 - 1, r);
    r = await edit('sel', 'S1', [one]); ck(T + 'and it can be taken off again', r.ok && (await lines('S1')).length === 1 && await qty(adv) === q1, r);
    await sale('sel', 'S2'); r = await esale('sel', 'S2', F(99)); ck(T + 'never more than the shelf has, and nothing changes', !r.ok && /Only/.test(r.error) && (await lines('S2')).length === 1 && !(await one1('S2')).bundle && await qty(adv) === q1, r);
    r = await esale('sel', 'S2', { free: { bookId: big[1], n: 1 } }); ck(T + 'only an Adventures', !r.ok && !(await one1('S2')).bundle, r);
    r = await esale('sel', 'S2', F(1, { freeLoc: 'wh_m' })); ck(T + 'a seller cannot take it off another region’s shelf', !r.ok && /does not cover/.test(r.error), r);
    await sale('owner', 'S3'); r = await esale('owner', 'S3', F(1)); r = await A('owner', { action: 'deleteBundle', bundle: 'S3' }); ck(T + 'deleted: the free one goes back too', r.ok && await qty(adv) === q1 && !(await one1('S3')), r);
    // Pre-orders: the free one waits with the book, and is given with it.
    const P = { bookId: big[0], pre: true }, pf = { bookId: adv, pre: true, free: true }, N = { name: 'Madhava' }, open = x => x.type === 'PREORDER' && !x.delivered;
    const bw = await qty(big[0]); r = await sell('sel', 'P1', [P, pf], N); l = await rows('P1'); ck(T + 'pre-order: both wait, no stock leaves, the price is the Big Book’s', r.ok && l.every(open) && l[0].p1amt === 500 && gift(l[1]) && await qty(adv) === q1 && await qty(big[0]) === bw, [r.error, l]);
    r = await edit('sel', 'P1', [P, pf], N); ck(T + '…an untouched edit changes nothing', r.ok && !(await rows('P1')).some(x => x.editedBy), await rows('P1'));
    const give = (w, id, x) => A(w, Object.assign({ action: 'markDeliveredBundle', bundle: id, fromStock: true, fromLoc: 'ev_g' }, x));
    r = await give('sel', 'P1', F(1)); l = await rows('P1'); ck(T + 'handed over: both given, off the event’s shelf', r.ok && l.length === 2 && l.every(x => x.type === 'SALE' && x.dsource) && await qty(adv) === q1 - 1 && await qty(big[0]) === bw - 1, [r.error, l]);
    r = await give('sel', 'P1', F(1)); ck(T + '…sent twice, given once', (await rows('P1')).length === 2 && await qty(adv) === q1 - 1, r);
    await A('sel', { action: 'undoLast' }); l = await rows('P1'); ck(T + '↶ both wait again', l.length === 2 && l.every(open) && await qty(adv) === q1 && await qty(big[0]) === bw, l);
    r = await give('sel', 'P1', F(0)); l = await rows('P1'); ck(T + 'declined at hand-over: only the Big Book is given', r.ok && l.length === 1 && l[0].type === 'SALE' && await qty(adv) === q1 && await qty(big[0]) === bw - 1, l);
    await sell('sel', 'P2', [P, pf], N); r = await give('sel', 'P2'); ck(T + 'an older app gives both, as any pre-order', r.ok && (await rows('P2')).every(x => x.type === 'SALE') && await qty(adv) === q1 - 1, r); q1 = await qty(adv);
    await sell('sel', 'P3', [P, pf], Object.assign({ pending: true, legs: [{ type: 'Pending', cur: 'INR', amt: 500 }] }, N)); r = await give('sel', 'P3', F(1, { payType: 'Cash' })); l = await rows('P3'); ck(T + 'paid while handing over: the free one stays a gift', r.ok && l[0].p1type === 'Cash' && l[0].paid && gift(l[1]) && l[1].type === 'SALE', l); q1--;
    await sell('sel', 'P4', [P, pf], N); r = await give('sel', 'P4', F(99)); l = await rows('P4'); ck(T + 'too few Adventures: refused, and nothing is handed over', !r.ok && l.length === 2 && l.every(open) && await qty(adv) === q1, [r, l]);
    r = await give('sel', 'P4', F(1, { freeLoc: 'wh_m' })); ck(T + '…nor off another region’s shelf', !r.ok && (await rows('P4')).every(open), r);
    await sale('sel', 'P5', Object.assign({ isPreorder: true }, N)); r = await A('sel', F(1, { action: 'markDelivered', saleId: 'P5', fromStock: true, fromLoc: 'ev_g' })); l = await lines('P5'); ck(T + 'a pre-order taken without one: given at hand-over', r.ok && l.length === 2 && gift(l[1]) && l[1].dsource && l.every(x => x.type === 'SALE') && await qty(adv) === q1 - 1, [r.error, l]); q1--;
    const txt = JSON.stringify(await A('owner', { action: 'activity' })); ck(T + 'the Activity Log says so', /Delivered a pre-order: [^"]*, with [^"]* free for Madhava/.test(txt), txt.slice(0, 900));
    r = await A('owner', { action: 'deleteBundle', bundle: 'P5' }); ck(T + '…deleted: back on the event’s shelf', r.ok && await qty(adv) === q1 + 1, r); q1++;
    await sale('sel', 'P6', Object.assign({ isPreorder: true }, N)); r = await esale('sel', 'P6', F(1, Object.assign({ type: 'PREORDER' }, N))); l = await lines('P6'); ck(T + 'added in Edit of a waiting pre-order: it waits too', r.ok && l.length === 2 && l.every(open) && await qty(adv) === q1, [r.error, l]);
    r = await sell('sel', 'P7', [one, P, free, pf], N); l = await rows('P7'); ck(T + 'one bought and one pre-ordered: one free now, one later', r.ok && l.filter(gift).length === 2 && l.filter(x => gift(x) && open(x)).length === 1 && await qty(adv) === q1 - 1, l);
    r = await give('sel', 'P7', F(1)); l = await rows('P7'); ck(T + '…and the other with its book', r.ok && l.length === 4 && !l.some(open) && await qty(adv) === q1 - 2, l); q1 -= 2;
    // Handed over from the warehouse, the person is now at the event: Edit takes it off the event's shelf.
    await sell('owner', 'P8', [P, P], N); await O({ action: 'adjustStockBulk', location: 'wh_d', items: [{ bookId: big[0], delta: 5 }], override: true, movePrefix: 'Mw' }); await give('owner', 'P8', { fromLoc: 'wh_d' });
    r = await edit('owner', 'P8', [{ bookId: big[0] }, { bookId: big[0] }, free], Object.assign({ location: 'ev_g', freeLoc: 'ev_g' }, N)); l = await rows('P8'); ck(T + 'came back later for a pre-order already given', r.ok && l.some(gift) && l.filter(x => x.dsource).length === 2 && await qty(adv) === q1 - 1, [r.error, l]); q1--;
    // A pre-order of the spreadsheet: one line, and its next visit leaves the gift alone.
    const K = (await O({ action: 'poSheetSet', seasonId: SA, bookId: big[0], title: 'Pre-orders', url: 'https://docs.google.com/spreadsheets/d/127x05oEh2nvcPjD9mheAhlIbAjy5_Fu7HqP3OcBI2gg/edit' })).result.key;
    const sync = (header, rw) => srv.request({ postData: { contents: JSON.stringify({ action: 'poSheetSync', key: K, header, rows: rw }) } }).then(JSON.parse);
    const H = ['Timestamp', 'Your Legal Name', 'Your Email', 'Your Phone number', 'Number of books', 'I will pick up the book in this city', 'payment', 'Book Handed over', 'Remarks'], RW = [['12/20/2026 10:00:00', 'Radha', 'r@example.com', '1', '1', 'Delhi', 'yes', 'No', '']];
    r = await sync(H, RW); const po = (await S()).sales.find(x => /^po/.test(x.saleId));
    ck(T + 'sheet pre-order there', !!po, r);
    if (po) { r = await A('sel', F(1, { action: 'markDelivered', saleId: po.saleId, fromStock: true, fromLoc: 'ev_g' })); l = await lines(po.saleId); ck(T + 'sheet pre-order handed over at the event with a free one', r.ok && l.length === 2 && gift(l[1]) && po.saleId.indexOf(l[0].bundle + '_') === 0 && await qty(adv) === q1 - 1, [r.error, l]);
      r = await sync(H, RW); l = await lines(po.saleId); ck(T + 'the sheet’s next visit leaves both', l.length === 2 && l.every(x => x.type === 'SALE') && (await S()).sales.filter(x => /^po/.test(x.saleId)).length === 2, [r, l]);
      r = await A('owner', { action: 'deleteBundle', bundle: l[0].bundle, poBack: true }); l = (await S()).sales.filter(x => /^po/.test(x.saleId)); ck(T + 'taken back to the To Do: the free one is back on the shelf', r.ok && l.length === 1 && open(l[0]) && await qty(adv) === q1, [r, l]); }
    r = await A('owner', { action: 'sell', saleId: 'Sg', location: 'ev_g', bookId: big[0], legs: [{ type: 'Gift', cur: 'INR', amt: 0 }], override: true }); ck(T + 'an ordinary gift is as before', r.ok, r);
  }
  t.forEach(([n, ok]) => console.log((ok ? 'PASS ' : 'FAIL ') + n));
  const bad = t.filter(x => !x[1]).length; console.log(bad ? bad + ' FAILED' : 'freeadv741: all ' + t.length + ' passed'); process.exit(bad ? 1 : 0);
})().catch(e => { console.log('FAIL ' + e.stack); process.exit(1); });
