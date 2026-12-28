/* node test/b590.js   (real server code)
   b590 (Madhu Krishna's App Improvement, live Build Note, 26 Dec 2026; Gita: "have the edit button take the user to the
   protocol"): a transfer in the Activity Log is edited by sending Transfer Stock again with replaces = the entry. The old
   entry is undone and the new transfer made in one step; if the new one is refused, nothing changes. */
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
  await A('ri', { action: 'transferMulti', moves: [{ from: 'wh_d', to: 'ev_n', bookId: bk, qty: 12 }, { from: 'wh_d', to: 'ev_n', bookId: bk2, qty: 4 }], note: 'for Noida', movePrefix: 'Mfirst' });
  let L = await log(); const first = (Array.isArray(L) ? L : L.list || []).find(e => e.action === 'transferMulti');
  ck('the transfer is in the log', !!first);
  // Edit: 10 instead of 12, to Kailash instead of Noida, the second title left out.
  await A('ri', { action: 'transferMulti', moves: [{ from: 'wh_d', to: 'ev_k', bookId: bk, qty: 10 }], note: 'corrected', movePrefix: 'Medit', replaces: first.id });
  let st = await S();
  ck('the old transfer is taken back (Noida has none)', q(st, 'ev_n', bk) === 0 && q(st, 'ev_n', bk2) === 0);
  ck('the edited transfer is made (Kailash has 10)', q(st, 'ev_k', bk) === 10);
  ck('the warehouse has the rest', q(st, 'wh_d', bk) === 40 && q(st, 'wh_d', bk2) === 20);
  L = await log(); const list = Array.isArray(L) ? L : L.list || [];
  const was = list.find(e => e.id === first.id);
  // Since 28 Dec 2026 an Edit changes the entry itself (test/editrule676.js).
  ck('the entry stays, as it is now, not undone', was && !was.undoneAt && /10/.test(was.text));
  ck('no second transfer; a line says what was edited', list.filter(e => e.action === 'transferMulti').length === 1 && list.some(e => e.action === 'stockEdit' && /^Edited a transfer/.test(e.text)));
  // A refused edit changes nothing.
  const now = list.find(e => e.action === 'transferMulti' && !e.undoneAt);
  const r = await J('ri', { action: 'transferMulti', moves: [{ from: 'wh_d', to: 'ev_n', bookId: bk, qty: 999 }], note: 'too many', movePrefix: 'Mbad', replaces: now.id, season: SA });
  st = await S();
  ck('asking for more than there is is refused', !r.ok);
  ck('and nothing changed: Kailash still has 10, the entry is not undone', q(st, 'ev_k', bk) === 10 && !((Array.isArray(await log()) ? await log() : []).find(e => e.id === now.id) || {}).undoneAt);
  ck('a seller cannot edit it', !(await J('sel', { action: 'transferMulti', moves: [{ from: 'wh_d', to: 'ev_n', bookId: bk, qty: 1 }], replaces: now.id, season: SA })).ok);
  await A('owner', { action: 'undoActivity', id: first.id });
  ck('an entry already undone cannot be edited', !(await J('ri', { action: 'transferMulti', moves: [{ from: 'wh_d', to: 'ev_n', bookId: bk, qty: 1 }], replaces: first.id, season: SA })).ok);

  t.forEach(([nm, ok]) => console.log((ok ? 'PASS ' : 'FAIL ') + nm));
  console.log(t.every(x => x[1]) ? 'b590: all ' + t.length + ' passed' : 'b590: ' + t.filter(x => !x[1]).length + ' FAILED');
  process.exit(t.every(x => x[1]) ? 0 : 1);
})().catch(e => { console.error('FAIL', e); process.exit(1); });
