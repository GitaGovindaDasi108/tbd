/* node test/reconkeep665.js   (real server code, live and practice)
   b665 (Gita, 28 Dec 2026, "Fix both, live and practice"): counting GPay apart from the cash keeps the cash that is short, and
   books sent away after a count do not settle the one that is missing. */
const path = require('path'), ROOT = path.join(__dirname, '..');
require('child_process').execFileSync(process.execPath, [path.join(ROOT, 'server', 'build.cjs')], { stdio: 'ignore' });
const t = [], ck = (n, ok, x) => t.push([n + (ok ? '' : ' ' + JSON.stringify(x === undefined ? '' : x)), !!ok]), nap = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  const { DatabaseSync } = require('node:sqlite'), { makeServer } = await import(path.join(ROOT, 'server', 'src', 'core.js'));
  for (const practice of [false, true]) {
    const db = new DatabaseSync(':memory:'), sql = (s, ...p) => { const st = db.prepare(s); return /^\s*select/i.test(s) ? st.all(...p) : (st.run(...p), []); }, L = practice ? 'practice: ' : 'live: ';
    const srv = makeServer({ exec: sql, timeZone: 'UTC', practice, fetchImpl: async () => { throw new Error('offline'); }, googleClientId: 'c', adminEmails: 'owner@example.com' });
    for (const w of ['owner', 'inv']) sql('INSERT INTO session (token, email, exp, made) VALUES (?, ?, ?, ?)', w, w + '@example.com', Date.now() + 864e5, Date.now());
    let SA; const O = async (p, w) => { await nap(3); const r = JSON.parse(await srv.request({ postData: { contents: JSON.stringify(Object.assign({ season: SA }, p, { s: w || 'owner' })) } })); if (!r.ok) throw new Error(p.action + ': ' + r.error); return r; };
    const st = (await O({ action: 'getState' })).state, B = st.books[0].id; SA = st.activeSeason;
    await O({ action: 'createRegion', regionId: 'rg', whLoc: 'wh', name: 'Delhi', currencies: 'INR' });
    await O({ action: 'createEvent', eventId: 'ev', name: 'Noida', regionId: 'rg' });
    await O({ action: 'peopleAdd', email: 'inv@example.com', name: 'Inv Mukunda', role: 'IN', placeId: 'rg' });
    const pays = async () => (await O({ action: 'getState' })).state.recon.filter(r => r.kind === 'pay' && r.status !== 'done').map(r => r.ptype + r.expected + '/' + r.counted).join();
    const pay = (id, ptype, expected, counted) => O({ action: 'reconPay', location: 'ev', items: [{ id: 'Rpay0000' + id, ptype, cur: 'INR', expected, counted }] });
    await pay(1, 'Cash', 500, 450); await pay(2, 'GPay', 900, 900); ck(L + 'GPay counted on its own: the cash is still 50 short', await pays() === 'Cash500/450', await pays());
    await pay(3, 'Cash', 500, 480); ck(L + 'the cash counted again replaces its own count', await pays() === 'Cash500/480', await pays());
    await pay(4, 'Cash', 500, 500); ck(L + 'and a match settles it', await pays() === '', await pays());

    await O({ action: 'adjustStockBulk', location: 'ev', items: [{ bookId: B, delta: 18 }], override: true });
    await O({ action: 'closeCount', location: 'ev', dest: 'ev', keep: true, minus: true, counts: { [B]: 17 }, ids: {} });
    for (let i = 0; i < 3; i++) await O({ action: 'sell', saleId: 's' + i, location: 'ev', bookId: B, legs: [{ type: 'Cash', cur: 'INR', amt: 10 }] });
    const row = async w => (await O({ action: 'getState' }, w)).state.recon.find(r => r.kind === 'book');
    ck(L + 'the inventory team is told how many were sold since, not by whom or for how much', (await row('inv')).soldAfter === 3, await row('inv'));
    await O({ action: 'transferMulti', moves: [{ from: 'ev', to: 'wh', bookId: B, qty: 14 }], movePrefix: 'Mx' });
    ck(L + 'the count stays open once the books have left', (await row()).status !== 'done' && (await row()).counted === 17, await row());
  }
  let bad = 0; t.forEach(([n, ok]) => { console.log((ok ? 'PASS ' : 'FAIL ') + n); if (!ok) bad++; });
  console.log(bad ? bad + ' FAILED' : 'reconkeep665: all ' + t.length + ' passed'); process.exit(bad ? 1 : 0);
})().catch(e => { console.error('STOPPED', e); process.exit(1); });
