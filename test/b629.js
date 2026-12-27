/* node test/b629.js   (real server code)
   b629 (Gita's Build Notes, 27 Dec 2026): live, "Cash needs to be able to be transferred between people in the cash
   tracker"; practice, "the "Flag it" button needs to be connected to something" and "confirm my cash". */
const path = require('path'), ROOT = path.join(__dirname, '..');
require('child_process').execFileSync(process.execPath, [path.join(ROOT, 'server', 'build.cjs')], { stdio: 'ignore' });
(async () => {
  const t = [], ck = (n, ok) => t.push([n, !!ok]);
  for (const practice of [false, true]) {
    const P = practice ? 'practice: ' : 'live: ';
    const { DatabaseSync } = require('node:sqlite'), db = new DatabaseSync(':memory:');
    const sql = (s, ...p) => { const st = db.prepare(s); return /^\s*select/i.test(s) ? st.all(...p) : (st.run(...p), []); };
    const { makeServer } = await import(path.join(ROOT, 'server', 'src', 'core.js') + '?p=' + practice);
    const srv = makeServer({ exec: sql, timeZone: 'UTC', fetchImpl: async () => { throw new Error('offline'); }, googleClientId: 'c', adminEmails: 'owner@example.com', practice });
    for (const w of ['owner', 'kl', 'sel', 'rl']) sql('INSERT INTO session (token, email, exp, made) VALUES (?, ?, ?, ?)', w, w + '@example.com', Date.now() + 864e5, Date.now());
    const J = async (w, p) => JSON.parse(await srv.request({ postData: { contents: JSON.stringify(Object.assign({}, p, { s: w })) } }));
    const SA = (await J('owner', { action: 'getState' })).state.activeSeason;
    const A = (w, p) => J(w, Object.assign({ season: SA }, p));
    const O = async p => { const r = await A('owner', p); if (!r.ok) throw new Error(p.action + ': ' + r.error); return r; };
    await O({ action: 'createRegion', regionId: 'rg_d', whLoc: 'wh_d', name: 'Delhi', currencies: 'INR' });
    await O({ action: 'createEvent', eventId: 'ev_p', name: 'Punjabi Bagh', regionId: 'rg_d' });
    await O({ action: 'peopleAdd', email: 'kl@example.com', name: 'Kunda', role: 'S', placeId: 'ev_p' });
    await O({ action: 'peopleAdd', email: 'sel@example.com', name: 'Sel', role: 'S', placeId: 'ev_p' });
    await O({ action: 'peopleAdd', email: 'rl@example.com', name: 'RegL', role: 'RL', placeId: 'rg_d' });
    await O({ action: 'setStockBulk', location: 'ev_p', items: [{ bookId: 'sr_en', qty: 20 }], override: true });
    await O({ action: 'sell', location: 'ev_p', saleId: 's1', bookId: 'sr_en', legs: [{ type: 'Cash', cur: 'INR', amt: 1000 }], override: true });
    const hs = async () => (await J('owner', { action: 'getState', season: SA })).state.handovers || [];
    // Cash Tracker: Transfer to a person.
    let r = await A('owner', { action: 'handoverCash', id: 'HP1', location: 'ev_p', toId: '', toName: '', amounts: { INR: 600 }, pass: true });
    ck(P + 'a transfer to a person needs the person (' + (r.error || 'ok') + ')', !r.ok);
    r = await A('owner', { action: 'handoverCash', id: 'HP1', location: 'ev_p', toId: 'kl@example.com', toName: 'Kunda', amounts: { INR: 600 }, pass: true });
    const h = (await hs()).find(x => x.id === 'HP1') || {};
    ck(P + 'it is saved as a pass to Kunda, waiting (' + (r.error || h.flag + '/' + h.status) + ')', r.ok && h.flag === 'pass' && h.status === 'waiting' && h.toId === 'kl@example.com');
    r = await A('kl', { action: 'cashPass', items: [{ id: 'CM1', fromAcct: 'ev_p', toAcct: 'BANK', cur: 'INR', amt: 600 }] });
    ck(P + 'Kunda cannot send it on before she confirms (' + (r.error || 'ok') + ')', !r.ok);
    r = await A('kl', { action: 'handoverAnswer', id: 'HP1', accept: true });
    ck(P + 'Kunda confirms it', r.ok);
    r = await A('kl', { action: 'cashPass', items: [{ id: 'CM1', fromAcct: 'ev_p', toAcct: 'BANK', cur: 'INR', amt: 600 }] });
    ck(P + 'then she can transfer it to Rasika (' + (r.error || 'ok') + ')', r.ok);
    r = await A('sel', { action: 'cashPass', items: [{ id: 'CM2', fromAcct: 'ev_p', toAcct: 'BANK', cur: 'INR', amt: 100 }] });
    ck(P + 'a seller who was handed nothing still cannot (' + (r.error || 'ok') + ')', !r.ok);
    // Confirm my cash: the Cash person adds their own cash.
    r = await A('sel', { action: 'handoverCash', id: 'HS1', location: 'ev_p', amounts: { INR: 50 }, self: true });
    ck(P + 'a seller who is not the Cash person cannot add own cash (' + (r.error || 'ok') + ')', !r.ok);
    await O({ action: 'reconOwner', location: 'ev_p', part: 'cash', email: 'sel@example.com', name: 'Sel' });
    r = await A('sel', { action: 'handoverCash', id: 'HS1', location: 'ev_p', amounts: { INR: 50 }, self: true });
    ck(P + 'the Cash person can (' + (r.error || 'ok') + ')', r.ok && ((await hs()).find(x => x.id === 'HS1') || {}).status === 'received');
    // Flag → To Do of the person in charge (practice only).
    await O({ action: 'reconOwner', location: 'ev_p', email: 'rl@example.com', name: 'RegL' });
    r = await A('sel', { action: 'reconNote', location: 'ev_p', flag: true });
    const todo = async w => JSON.stringify((await A(w, { action: 'notices' })).result || '');
    const has = /rcf:/.test(await todo('rl'));
    ck(P + (practice ? 'the flag is on the To Do of the person in charge' : 'no flag To Do in live yet') + ' (' + (r.error || 'ok') + ')', r.ok && has === practice);
    ck(P + 'never on the To Do of the one who flagged it', !/rcf:/.test(await todo('sel')));
    await A('sel', { action: 'reconNote', location: 'ev_p', flag: false });
    ck(P + 'taking the flag off clears it', !/rcf:/.test(await todo('rl')));
  }
  let bad = 0; t.forEach(([n, ok]) => { console.log((ok ? 'PASS ' : 'FAIL ') + n); if (!ok) bad++; });
  console.log(bad ? bad + ' FAILED' : 'b629: all ' + t.length + ' passed'); process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
