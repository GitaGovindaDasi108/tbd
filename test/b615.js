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

  // b655 (Gita, 28 Dec: "Remove 2 and 3 from practice"): Recount is gone, on the server too.
  r = await A('owner', { action: 'reconRecount', location: 'ev_n', counts: {}, from: {} });
  ck('the server no longer knows Recount', !r.ok, r);
  let bad = 0; t.forEach(([n, ok]) => { console.log((ok ? 'PASS ' : 'FAIL ') + n); if (!ok) bad++; });
  console.log(bad ? bad + ' FAILED' : 'b615: all ' + t.length + ' passed'); process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
