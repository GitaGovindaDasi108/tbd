/* node test/b592.js   (real server code)
   b592 (Gita, 26 Dec 2026: "Edit should be for everythign in acitivy log"): each log entry names the record it changed
   (tgt), so ✏️ Edit can open that record's screen. A record the change deleted is not named. */
const path = require('path'), ROOT = path.join(__dirname, '..');
require('child_process').execFileSync(process.execPath, [path.join(ROOT, 'server', 'build.cjs')], { stdio: 'ignore' });
(async () => {
  const { DatabaseSync } = require('node:sqlite'), db = new DatabaseSync(':memory:');
  const sql = (s, ...p) => { const st = db.prepare(s); return /^\s*select/i.test(s) ? st.all(...p) : (st.run(...p), []); };
  const { makeServer } = await import(path.join(ROOT, 'server', 'src', 'core.js'));
  const srv = makeServer({ exec: sql, timeZone: 'UTC', fetchImpl: async () => { throw new Error('offline'); }, googleClientId: 'c', adminEmails: 'owner@example.com', practice: true });
  const who = { owner: '', ri: 'RI', sel: 'S' };
  Object.keys(who).forEach(w => sql('INSERT INTO session (token, email, exp, made) VALUES (?, ?, ?, ?)', w, w + '@example.com', Date.now() + 864e5, Date.now()));
  const J = async (w, p) => JSON.parse(await srv.request({ postData: { contents: JSON.stringify(Object.assign({}, p, { s: w })) } }));
  const t = [], ck = (n, ok) => t.push([n, !!ok]);
  const st0 = (await J('owner', { action: 'getState' })).state, SA = st0.activeSeason;
  const A = async (w, p) => { const r = await J(w, Object.assign({ season: SA }, p)); if (!r.ok) throw new Error(w + ' ' + p.action + ': ' + r.error); return r; }, O = p => A('owner', p);
  await O({ action: 'createRegion', regionId: 'rg_d', whLoc: 'wh_d', name: 'Delhi', currencies: 'INR' });
  await O({ action: 'createEvent', eventId: 'ev_n', name: 'Noida', regionId: 'rg_d' });
  await O({ action: 'createEvent', eventId: 'ev_k', name: 'Kailash', regionId: 'rg_d' });
  for (const [e, role] of Object.entries(who)) if (role) await O({ action: 'peopleAdd', email: e + '@example.com', name: e, role, placeId: role === 'RI' ? 'rg_d' : 'ev_n' });
  const bk = st0.books[0].id, bk2 = st0.books[1].id;
  await O({ action: 'adjustStockBulk', location: 'wh_d', items: [{ bookId: bk, delta: 50 }, { bookId: bk2, delta: 20 }], note: 'start', override: true, movePrefix: 'Mstart' });
  const S = async w => (await A(w || 'owner', { action: 'getState' })).state;
  const q = (st, loc, id) => ((st.inventory || []).find(x => x.location === loc && x.bookId === id) || {}).qty || 0;
  const log = async () => (await A('owner', { action: 'activity' })).result || [];
  const lst = async () => { const L = (await A('owner', { action: 'activity' })).result || []; return Array.isArray(L) ? L : L.list || []; };
  const by = async act => (await lst()).find(e => e.action === act && !e.undoneAt);
  await O({ action: 'adjustStockBulk', location: 'ev_n', items: [{ bookId: bk, delta: 3 }], note: 'x', override: true, movePrefix: 'Mb592' });
  await O({ action: 'sell', saleId: 'Sb592a', location: 'ev_n', bookId: bk, isPreorder: false, legs: [{ type: 'Cash', cur: 'INR', amt: 500 }], pending: false, override: true });
  await O({ action: 'expSave', id: 'Xb592e1', kind: 'record', location: 'rg_d', date: '2026-12-26', desc: 'Tape', cur: 'INR', amt: 50, forEmail: '*general', receipts: [], payTo: {} });
  await O({ action: 'saveHolder', newHolderId: 'hd_b592', regionId: 'rg_d', name: 'Ramai', phone: '' });
  await O({ action: 'renameEvent', eventId: 'ev_k', name: 'Kailash East' });
  await O({ action: 'deleteEvent', eventId: 'ev_k' });
  const L = await lst();
  const tg = a => { const e = L.find(x => x.action === a); return e && e.tgt ? e.tgt.t + ':' + e.tgt.k : String(e && e.tgt); };
  // (A sale's own line is kept quiet here, so the browser test checks sales against practice data.)
  ck('an expense names its expense', tg('expSave') === '_expenses:Xb592e1');
  ck('a new sub-warehouse names it', tg('saveHolder') === '_holders:hd_b592');
  ck('a new event names it', L.some(e => e.action === 'createEvent' && e.tgt && e.tgt.k === 'ev_n'));
  ck('an Add Stock names no record (its own Edit is the form)', tg('adjustStockBulk') === 'null');
  ck('a deleted event is not offered for editing', tg('deleteEvent') === 'null');
  ck('a new region names it', tg('createRegion') === '_regions:rg_d');

  t.forEach(([nm, ok]) => console.log((ok ? 'PASS ' : 'FAIL ') + nm));
  console.log(t.every(x => x[1]) ? 'b592: all ' + t.length + ' passed' : 'b592: ' + t.filter(x => !x[1]).length + ' FAILED');
  process.exit(t.every(x => x[1]) ? 0 : 1);
})().catch(e => { console.error('FAIL', e); process.exit(1); });
