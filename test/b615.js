/* node test/b615.js   (real server code)
   b615 (Gita, 27 Dec 2026 7:33 AM IST): "one person takes care of logging the cash, one digital sales, inventory takes care
   of the inventory, and then I take care of accepting it." Owners per part; each part waits for the person in charge apart. */
const path = require('path'), ROOT = path.join(__dirname, '..');
require('child_process').execFileSync(process.execPath, [path.join(ROOT, 'server', 'build.cjs')], { stdio: 'ignore' });
(async () => {
  const { DatabaseSync } = require('node:sqlite'), db = new DatabaseSync(':memory:');
  const sql = (s, ...p) => { const st = db.prepare(s); return /^\s*select/i.test(s) ? st.all(...p) : (st.run(...p), []); };
  const { makeServer } = await import(path.join(ROOT, 'server', 'src', 'core.js'));
  const srv = makeServer({ exec: sql, timeZone: 'UTC', fetchImpl: async () => { throw new Error('offline'); }, googleClientId: 'c', adminEmails: 'owner@example.com', practice: true });
  for (const w of ['owner', 'rl', 'ra']) sql('INSERT INTO session (token, email, exp, made) VALUES (?, ?, ?, ?)', w, w + '@example.com', Date.now() + 864e5, Date.now());
  const J = async (w, p) => JSON.parse(await srv.request({ postData: { contents: JSON.stringify(Object.assign({}, p, { s: w })) } }));
  const t = [], ck = (n, ok) => t.push([n, !!ok]);
  const st0 = (await J('owner', { action: 'getState' })).state, SA = st0.activeSeason;
  const A = async (w, p) => J(w, Object.assign({ season: SA }, p));
  const O = async p => { const r = await A('owner', p); if (!r.ok) throw new Error(p.action + ': ' + r.error); return r; };
  await O({ action: 'createRegion', regionId: 'rg_d', whLoc: 'wh_d', name: 'Delhi', currencies: 'INR' });
  await O({ action: 'createEvent', eventId: 'ev_n', name: 'Noida', regionId: 'rg_d' });
  await O({ action: 'peopleAdd', email: 'rl@example.com', name: 'RL', role: 'RL', placeId: 'rg_d' });
  await O({ action: 'peopleAdd', email: 'ra@example.com', name: 'RA', role: 'RL', placeId: 'rg_d' });
  await O({ action: 'reconOwner', location: 'wh_d', email: 'owner@example.com', name: 'Owner' });
  let r = await A('owner', { action: 'reconOwner', location: 'wh_d', part: 'cash', email: 'rl@example.com', name: 'RL' });
  ck('a Cash person is set for the region (' + (r.error || 'ok') + ')', r.ok);
  r = await A('owner', { action: 'reconOwner', location: 'wh_d', part: 'digital', email: 'ra@example.com', name: 'RA' });
  ck('…and a Digital payments person', r.ok);
  r = await A('owner', { action: 'reconOwner', location: 'wh_d', part: 'books', email: 'ra@example.com', name: 'RA' });
  ck('…but no other kind of part', !r.ok);
  const st = (await O({ action: 'getState' })).state, own = (st.recon || []).filter(x => x.kind === 'owner' && x.location === 'wh_d').map(x => (x.ptype || 'main') + '=' + x.answer).sort().join();
  ck('three owner rows, one per part (' + own + ')', own === 'cash=rl@example.com,digital=ra@example.com,main=owner@example.com');
  const todoOf = async w => JSON.stringify((await A(w, { action: 'notices' })).result || '');
  const acts = [{ action: 'reconPay', location: 'ev_n', items: [{ id: 'p1', ptype: 'Cash', cur: 'INR', expected: 0, counted: 0, files: '' }] }];
  r = await A('rl', { action: 'rcHold', id: 'hc', location: 'ev_n', acts, sum: { part: 'cash' } });
  const r2 = await A('ra', { action: 'rcHold', id: 'hd', location: 'ev_n', acts, sum: { part: 'digital' } });
  let holds = ((await O({ action: 'getState' })).state.rcHolds || []).map(x => x.id + ':' + x.status).sort().join();
  ck('cash and digital wait side by side (' + holds + ')', r.ok && r2.ok && holds === 'hc:held,hd:held');
  ck('…both on the person in charge\'s To Do (the region\'s)', /rch:hc/.test(await todoOf('owner')) && /rch:hd/.test(await todoOf('owner')));
  await A('rl', { action: 'rcHold', id: 'hc2', location: 'ev_n', acts, sum: { part: 'cash' } });
  holds = ((await O({ action: 'getState' })).state.rcHolds || []).map(x => x.id + ':' + x.status).sort().join();
  ck('a second cash one replaces only the cash one (' + holds + ')', holds === 'hc2:held,hd:held');
  r = await A('rl', { action: 'rcHoldSet', id: 'hd', status: 'passed', location: 'ev_n' });
  ck('the Cash person cannot pass', !r.ok);
  r = await A('owner', { action: 'rcHoldSet', id: 'hd', status: 'passed', location: 'ev_n' });
  ck('the person in charge passes', r.ok);

  // ---- b616: Recount applies only the difference ----
  const bk = st0.books[0].id;
  await O({ action: 'adjustStockBulk', location: 'ev_n', items: [{ bookId: bk, delta: 5 }], note: 'start', override: true, movePrefix: 'Ms' });
  await O({ action: 'closeCount', location: 'ev_n', dest: 'ev_n', counts: { [bk]: 3 }, ids: { [bk]: 'rcq1' }, note: '', minus: true, keep: true });
  await O({ action: 'transferMulti', moves: [{ from: 'ev_n', to: 'wh_d', bookId: bk, qty: 3 }], note: '', movePrefix: 'Mq' });
  const q = async () => { const s = (await O({ action: 'getState' })).state; const at = l => ((s.inventory || []).find(x => x.location === l && x.bookId === bk) || {}).qty || 0;
    return { ev: at('ev_n'), wh: at('wh_d'), gap: ((s.recon || []).find(x => x.location === 'ev_n' && x.kind === 'book' && x.bookId === bk) || {}) }; };
  let a = await q();
  ck('the count: 3 of 5 sent, 2 left as missing (' + a.ev + '/' + a.wh + ')', a.ev === 2 && a.wh === 3 && a.gap.counted === 3);
  r = await A('owner', { action: 'reconRecount', location: 'ev_n', counts: { [bk]: 4 }, from: { [bk]: 3 } });
  a = await q();
  ck('recount 3 → 4: one more went to the warehouse, the gap is 1 (' + a.ev + '/' + a.wh + '/' + a.gap.counted + ')', r.ok && a.ev === 1 && a.wh === 4 && a.gap.counted === 4 && a.gap.status === 'open');
  r = await A('owner', { action: 'reconRecount', location: 'ev_n', counts: { [bk]: 5 }, from: { [bk]: 4 } });
  a = await q();
  ck('recount 4 → 5: matched, nothing missing (' + a.ev + '/' + a.wh + '/' + a.gap.status + ')', r.ok && a.ev === 0 && a.wh === 5 && a.gap.status === 'done');
  let bad = 0; t.forEach(([n, ok]) => { console.log((ok ? 'PASS ' : 'FAIL ') + n); if (!ok) bad++; });
  console.log(bad ? bad + ' FAILED' : 'b615/b616: all ' + t.length + ' passed'); process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
