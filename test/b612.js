/* node test/b612.js   (real server code)
   b612 (Gita, 26 Dec 2026 6:22 PM IST: "Then one brain needs to look at it all and pass it through." She chose
   "Everything waits for Pass"): a reconciliation sent for review is kept, not saved, until the person in charge passes it. */
const path = require('path'), ROOT = path.join(__dirname, '..');
require('child_process').execFileSync(process.execPath, [path.join(ROOT, 'server', 'build.cjs')], { stdio: 'ignore' });
(async () => {
  const { DatabaseSync } = require('node:sqlite'), db = new DatabaseSync(':memory:');
  const sql = (s, ...p) => { const st = db.prepare(s); return /^\s*select/i.test(s) ? st.all(...p) : (st.run(...p), []); };
  const { makeServer } = await import(path.join(ROOT, 'server', 'src', 'core.js'));
  const srv = makeServer({ exec: sql, timeZone: 'UTC', fetchImpl: async () => { throw new Error('offline'); }, googleClientId: 'c', adminEmails: 'owner@example.com', practice: true });
  for (const w of ['owner', 'rl', 's', 'inv']) sql('INSERT INTO session (token, email, exp, made) VALUES (?, ?, ?, ?)', w, w + '@example.com', Date.now() + 864e5, Date.now());
  const J = async (w, p) => JSON.parse(await srv.request({ postData: { contents: JSON.stringify(Object.assign({}, p, { s: w })) } }));
  const t = [], ck = (n, ok) => t.push([n, !!ok]);
  const st0 = (await J('owner', { action: 'getState' })).state, SA = st0.activeSeason;
  const A = async (w, p) => J(w, Object.assign({ season: SA }, p));
  const O = async p => { const r = await A('owner', p); if (!r.ok) throw new Error(p.action + ': ' + r.error); return r; };
  await O({ action: 'createRegion', regionId: 'rg_d', whLoc: 'wh_d', name: 'Delhi', currencies: 'INR' });
  await O({ action: 'createEvent', eventId: 'ev_n', name: 'Noida', regionId: 'rg_d' });
  await O({ action: 'peopleAdd', email: 'rl@example.com', name: 'RL', role: 'RL', placeId: 'rg_d' });
  await O({ action: 'peopleAdd', email: 's@example.com', name: 'Sita', role: 'S', placeId: 'ev_n' });
  const bk = st0.books[0].id;
  await O({ action: 'adjustStockBulk', location: 'wh_d', items: [{ bookId: bk, delta: 5 }], note: 'start', override: true, movePrefix: 'Ms' });
  await O({ action: 'transferMulti', moves: [{ from: 'wh_d', to: 'ev_n', bookId: bk, qty: 5 }], note: '', movePrefix: 'Mt' });
  await O({ action: 'reconOwner', location: 'ev_n', email: 'rl@example.com', name: 'RL' });
  const acts = [{ action: 'closeCount', location: 'ev_n', dest: 'ev_n', counts: { [bk]: 4 }, ids: { [bk]: 'rcx1' }, note: '', minus: true, keep: true, season: SA },
                { action: 'transferMulti', moves: [{ from: 'ev_n', to: 'wh_d', bookId: bk, qty: 4 }], note: '', movePrefix: 'Mr', season: SA }];
  let r = await A('s', { action: 'rcHold', id: 'rh1', location: 'ev_n', acts, sum: { books: [['B', 5, 4]] }, ownerName: 'RL' });
  ck('a seller sends the reconciliation for review (' + (r.error || 'ok') + ')', r.ok);
  const inv = async () => (((await O({ action: 'getState' })).state.inventory || []).find(x => x.location === 'ev_n' && x.bookId === bk) || {}).qty;
  let st = (await O({ action: 'getState' })).state;
  ck('…nothing is saved yet: no count, and the 5 books are still at the event', !(st.recon || []).some(x => x.location === 'ev_n' && x.kind === 'count') && (await inv()) === 5);
  ck('…and it is waiting', (st.rcHolds || []).some(x => x.id === 'rh1' && x.status === 'held'));
  const todo = async w => JSON.stringify((await A(w, { action: 'notices' })).result || '');
  ck('the person in charge has it on their To Do', /rch:rh1/.test(await todo('rl')));
  r = await A('s', { action: 'rcHoldSet', id: 'rh1', status: 'passed', location: 'ev_n' });
  ck('the seller cannot pass it', !r.ok);
  r = await A('rl', { action: 'rcHoldSet', id: 'rh1', status: 'back', location: 'ev_n', note: 'again' });
  ck('the person in charge sends it back', r.ok);
  ck('…and the seller has it on their To Do', /rcb:rh1/.test(await todo('s')));
  r = await A('s', { action: 'rcHold', id: 'rh2', location: 'ev_n', acts, sum: {}, ownerName: 'RL' });
  st = (await O({ action: 'getState' })).state;
  ck('a new one replaces the one sent back', r.ok && (st.rcHolds || []).map(x => x.id + ':' + x.status).join() === 'rh2:held');
  for (const a of acts) { const x = await A('rl', Object.assign({}, a, { rcHold: 'rh2' })); if (!x.ok) console.log(a.action, x.error); }
  r = await A('rl', { action: 'rcHoldSet', id: 'rh2', status: 'passed', location: 'ev_n' });
  st = (await O({ action: 'getState' })).state;
  ck('passed: the count is saved and the 4 counted books went to the warehouse', r.ok && (st.recon || []).some(x => x.location === 'ev_n' && x.kind === 'count') && (await inv()) === 1 && !(st.rcHolds || []).length);
  const cnt = (st.recon || []).find(x => x.location === 'ev_n' && x.kind === 'count') || {};
  ck('…named as counted by Sita and passed by RL (' + cnt.by + ')', /Sita, passed by RL/.test(cnt.by));
  r = await A('rl', { action: 'rcHoldSet', id: 'rh2', status: 'passed', location: 'ev_n' });
  ck('passing again is harmless', r.ok);
  let bad = 0; t.forEach(([n, ok]) => { console.log((ok ? 'PASS ' : 'FAIL ') + n); if (!ok) bad++; });
  console.log(bad ? bad + ' FAILED' : 'b612: all ' + t.length + ' passed'); process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
