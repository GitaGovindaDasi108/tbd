/* node test/b605.js   (real server code)
   b605 (Gita's live Build Notes, 26 Dec 2026):
   - "An event shouldn't be considered closed until the persons handling cash marks it as Given to the global coordinator."
   - "Please change Global Coordinator in the app to “Rasika”".
   - "Only admins should be able to set event leads. Regional people should not be able to do this." */
const path = require('path'), ROOT = path.join(__dirname, '..');
require('child_process').execFileSync(process.execPath, [path.join(ROOT, 'server', 'build.cjs')], { stdio: 'ignore' });
(async () => {
  const { DatabaseSync } = require('node:sqlite'), db = new DatabaseSync(':memory:');
  const sql = (s, ...p) => { const st = db.prepare(s); return /^\s*select/i.test(s) ? st.all(...p) : (st.run(...p), []); };
  const { makeServer } = await import(path.join(ROOT, 'server', 'src', 'core.js'));
  const srv = makeServer({ exec: sql, timeZone: 'UTC', fetchImpl: async () => { throw new Error('offline'); }, googleClientId: 'c', adminEmails: 'owner@example.com', practice: false });
  for (const w of ['owner', 'rl', 'sl']) sql('INSERT INTO session (token, email, exp, made) VALUES (?, ?, ?, ?)', w, w + '@example.com', Date.now() + 864e5, Date.now());
  const J = async (w, p) => JSON.parse(await srv.request({ postData: { contents: JSON.stringify(Object.assign({}, p, { s: w })) } }));
  const t = [], ck = (n, ok) => t.push([n, !!ok]);
  const st0 = (await J('owner', { action: 'getState' })).state, SA = st0.activeSeason;
  const A = async (w, p) => J(w, Object.assign({ season: SA }, p));
  const O = async p => { const r = await A('owner', p); if (!r.ok) throw new Error(p.action + ': ' + r.error); return r; };
  await O({ action: 'createRegion', regionId: 'rg_d', whLoc: 'wh_d', name: 'Delhi', currencies: 'INR' });
  await O({ action: 'createEvent', eventId: 'ev_n', name: 'Noida', regionId: 'rg_d' });
  await O({ action: 'createEvent', eventId: 'ev_e', name: 'Empty', regionId: 'rg_d' });
  await O({ action: 'peopleAdd', email: 'rl@example.com', name: 'RL', role: 'RL', placeId: 'rg_d' });
  await O({ action: 'peopleAdd', email: 'sl@example.com', name: 'SL', role: 'SL', placeId: SA });

  // ---- Only admins set Event Leads ----
  let r = await A('rl', { action: 'peopleAdd', email: 'x@example.com', role: 'EL', placeId: 'ev_n' });
  ck('a Regional Lead cannot make an Event Lead', !r.ok);
  r = await A('sl', { action: 'peopleAdd', email: 'x@example.com', role: 'EL', placeId: 'ev_n' });
  ck('a Season Lead cannot make an Event Lead', !r.ok);
  r = await A('rl', { action: 'peopleAdd', email: 'y@example.com', role: 'S', placeId: 'ev_n' });
  ck('…the Regional Lead still gives a Seller role', r.ok);
  r = await A('rl', { action: 'peopleList' });
  ck('…and Event Lead is not among the Regional Lead\'s choices', r.ok && !r.result.choices.some(c => c.role === 'EL'));
  r = await A('owner', { action: 'peopleAdd', email: 'x@example.com', role: 'EL', placeId: 'ev_n' });
  ck('the admin makes an Event Lead', r.ok);

  // ---- Not closed until the cash is given to Rasika ----
  const bk = st0.books[0].id;
  await O({ action: 'adjustStockBulk', location: 'ev_n', items: [{ bookId: bk, delta: 2 }], note: 'start', override: true, movePrefix: 'Ms' });
  await O({ action: 'sell', location: 'ev_n', bookId: bk, legs: [{ type: 'Cash', cur: 'INR', amt: 500 }] });
  await O({ action: 'sell', location: 'ev_n', bookId: bk, legs: [{ type: 'Cash', cur: 'INR', amt: 300 }] });
  const closed = async id => !!(((await O({ action: 'getState' })).state.events || []).find(e => e.eventId === id) || {}).closedAt;
  r = await A('owner', { action: 'closeLocation', kind: 'event', id: 'ev_n' });
  ck('closing an event with cash still there is refused, naming Rasika (' + r.error + ')', !r.ok && /Rasika/.test(r.error) && /INR 800/.test(r.error));
  ck('…and every book sold, it has not closed by itself', !(await closed('ev_n')));
  await O({ action: 'cashMove', cashId: 'CM1', fromAcct: 'ev_n', toAcct: 'wh_d', cur: 'INR', amt: 800, note: '' });
  r = await A('owner', { action: 'closeLocation', kind: 'event', id: 'ev_n' });
  ck('cash moved to the regional warehouse is not yet given to Rasika', !r.ok && /Rasika/.test(r.error));
  await O({ action: 'cashMove', cashId: 'CM2', fromAcct: 'wh_d', toAcct: 'BANK', cur: 'INR', amt: 800, note: '' });
  ck('once the warehouse gives it to Rasika, the event closes by itself (nothing else pending)', await closed('ev_n'));
  const st = (await O({ action: 'getState' })).state;
  const actTxt = JSON.stringify((await O({ action: 'activity' })).result); ck('the central account is called Rasika in the activity text', /→ Rasika/.test(actTxt) || console.log(actTxt.match(/Moved 800[^"]*/g)));
  r = await A('owner', { action: 'closeLocation', kind: 'event', id: 'ev_e' });
  ck('an event with no cash closes as before', r.ok);

  let bad = 0; t.forEach(([n, ok]) => { console.log((ok ? 'PASS ' : 'FAIL ') + n); if (!ok) bad++; });
  console.log(bad ? bad + ' FAILED' : 'all ' + t.length + ' passed'); process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
