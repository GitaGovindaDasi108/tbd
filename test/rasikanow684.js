/* node test/rasikanow684.js   (real server code)
   b684 (Gita, 29 Dec 2026: "if rasika siromani is ever chosen a sthe person who recieves the cash, then everything in the cash
   tracker, etc, immediately updates."). Practice; live as before. */
const path = require('path'), ROOT = path.join(__dirname, '..');
require('child_process').execFileSync(process.execPath, [path.join(ROOT, 'server', 'build.cjs')], { stdio: 'ignore' });
(async () => {
  const t = [], ck = (n, ok) => t.push([n, !!ok]);
  for (const practice of [true, false]) {
    const P = practice ? 'practice' : 'live', { DatabaseSync } = require('node:sqlite'), db = new DatabaseSync(':memory:');
    const sql = (s, ...p) => { const st = db.prepare(s); return /^\s*select/i.test(s) ? st.all(...p) : (st.run(...p), []); };
    const { makeServer } = await import(path.join(ROOT, 'server', 'src', 'core.js') + '?p=' + practice);
    const srv = makeServer({ exec: sql, timeZone: 'UTC', fetchImpl: async () => { throw new Error('offline'); }, googleClientId: 'c', adminEmails: 'owner@example.com', practice });
    for (const w of ['owner', 'sel', 'ras', 'ann']) sql('INSERT INTO session (token, email, exp, made) VALUES (?, ?, ?, ?)', w, w + '@example.com', Date.now() + 864e5, Date.now());
    const J = async (w, p) => JSON.parse(await srv.request({ postData: { contents: JSON.stringify(Object.assign({}, p, { s: w })) } }));
    const SA = (await J('owner', { action: 'getState' })).state.activeSeason;
    const O = async p => { const r = await J('owner', Object.assign({ season: SA }, p)); if (!r.ok) throw new Error(p.action + ': ' + r.error); return r; };
    await O({ action: 'createRegion', regionId: 'rg_d', whLoc: 'wh_d', name: 'Delhi', currencies: 'INR' }); await O({ action: 'createEvent', eventId: 'ev_n', name: 'Noida', regionId: 'rg_d' });
    await O({ action: 'setStockBulk', location: 'ev_n', items: [{ bookId: 'sr_en', qty: 50 }], override: true });
    await O({ action: 'peopleAdd', email: 'sel@example.com', name: 'Sel', role: 'S', placeId: 'ev_n' });
    const sell = (w, id, amt) => J(w, { action: 'sell', season: SA, saleId: id, location: 'ev_n', bookId: 'sr_en', legs: [{ type: 'Cash', cur: 'INR', amt }] });
    const s1 = await sell('sel', 's1', 1000); ck(P + ': a seller sells for cash ' + (s1.error || ''), s1.ok);
    const bank = async () => (await O({ action: 'getState' })).state.cash.filter(c => c.toAcct === 'BANK').reduce((n, c) => n + Number(c.amt), 0);
    const hand = async id => (await O({ action: 'getState' })).state.handovers.find(h => h.id === id) || {};
    const give = (id, to, name, amt) => J('sel', { action: 'handoverCash', season: SA, id, location: 'ev_n', toId: to + '@example.com', toName: name, amounts: { INR: amt }, expected: { INR: amt } });
    await give('H1', 'ras', 'Rasika Siromani', 400);
    if (!practice) { ck(P + ': still waits to be confirmed', (await hand('H1')).status === 'waiting' && await bank() === 0); continue; }
    ck('given to Rasika: received at once, and 400 is with her', (await hand('H1')).status === 'received' && await bank() === 400);
    await give('H1', 'ras', 'Rasika Siromani', 400); ck('the same request sent twice counts once', await bank() === 400);
    const u = await J('sel', { action: 'undoLast', season: SA }); ck('one Undo takes both back (' + (u.error || 'ok') + ')', u.ok && await bank() === 0 && !(await hand('H1')).id);
    const d = await J('sel', { action: 'redoLast', season: SA }); ck('Redo puts both back (' + (d.error || 'ok') + ')', d.ok && await bank() === 400 && (await hand('H1')).status === 'received');
    await give('H2', 'ann', 'Ann', 100); ck('anyone else still confirms', (await hand('H2')).status === 'waiting' && await bank() === 400);
    await give('H4', 'ann', 'Rasikananda Das', 50); ck('a name that only starts alike is not hers', (await hand('H4')).status === 'waiting' && await bank() === 400);
    await give('H3', 'ras', 'Rasika Siromani', 5000); ck('never more than the records have there', await bank() === 1000);
    // Rasika is the Cash person of the region: cash its warehouse gives "to the person who holds the cash" is with her.
    await O({ action: 'peopleAdd', email: 'ras@example.com', name: 'Rasika Siromani', role: 'RL', placeId: 'rg_d' });
    await O({ action: 'reconOwner', location: 'wh_d', part: 'cash', email: 'ras@example.com', name: 'Rasika Siromani' });
    await O({ action: 'setStockBulk', location: 'wh_d', items: [{ bookId: 'sr_en', qty: 5 }], override: true }); await O({ action: 'sell', saleId: 's9', location: 'wh_d', bookId: 'sr_en', legs: [{ type: 'Cash', cur: 'INR', amt: 70 }] });
    await O({ action: 'cashPass', items: [{ id: 'CMz1', fromAcct: 'wh_d', toAcct: 'BANK_rg_d', cur: 'INR', amt: 70 }] }); ck('the warehouse’s cash goes straight to her when she is its Cash person', await bank() === 1070);
  }
  let bad = 0; t.forEach(([n, ok]) => { console.log((ok ? 'PASS ' : 'FAIL ') + n); if (!ok) bad++; });
  console.log(bad ? bad + ' FAILED' : 'rasikanow684: all ' + t.length + ' passed'); process.exit(bad ? 1 : 0);
})().catch(e => { console.error('STOPPED', e); process.exit(1); });
