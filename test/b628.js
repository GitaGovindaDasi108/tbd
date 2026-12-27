/* node test/b628.js   (real server code, live)
   b628 (Gita, live Build Note 27 Dec 2026 11:39 AM IST: "Why does nistha still say "to event lead" ... No more titles, just
   people."): cash handed to nobody by name goes to the person in charge of the cash there, and they can confirm it. */
const path = require('path'), ROOT = path.join(__dirname, '..');
require('child_process').execFileSync(process.execPath, [path.join(ROOT, 'server', 'build.cjs')], { stdio: 'ignore' });
(async () => {
  const { DatabaseSync } = require('node:sqlite'), db = new DatabaseSync(':memory:');
  const sql = (s, ...p) => { const st = db.prepare(s); return /^\s*select/i.test(s) ? st.all(...p) : (st.run(...p), []); };
  const { makeServer } = await import(path.join(ROOT, 'server', 'src', 'core.js'));
  const srv = makeServer({ exec: sql, timeZone: 'UTC', fetchImpl: async () => { throw new Error('offline'); }, googleClientId: 'c', adminEmails: 'owner@example.com', practice: false });
  for (const w of ['owner', 'sel', 'kl', 'rs']) sql('INSERT INTO session (token, email, exp, made) VALUES (?, ?, ?, ?)', w, w + '@example.com', Date.now() + 864e5, Date.now());
  const J = async (w, p) => JSON.parse(await srv.request({ postData: { contents: JSON.stringify(Object.assign({}, p, { s: w })) } }));
  const t = [], ck = (n, ok) => t.push([n, !!ok]);
  const SA = (await J('owner', { action: 'getState' })).state.activeSeason;
  const A = (w, p) => J(w, Object.assign({ season: SA }, p));
  const O = async p => { const r = await A('owner', p); if (!r.ok) throw new Error(p.action + ': ' + r.error); return r; };
  await O({ action: 'createRegion', regionId: 'rg_d', whLoc: 'wh_d', name: 'Delhi', currencies: 'INR' });
  await O({ action: 'createEvent', eventId: 'ev_g', name: 'Gurugram', regionId: 'rg_d' });
  await O({ action: 'peopleAdd', email: 'sel@example.com', name: 'Nish', role: 'S', placeId: 'ev_g' });
  await O({ action: 'peopleAdd', email: 'kl@example.com', name: 'Kunda', role: 'RL', placeId: 'rg_d' });
  await O({ action: 'peopleAdd', email: 'rs@example.com', name: 'RegSel', role: 'RS', placeId: 'rg_d' });
  const hs = async () => (await J('owner', { action: 'getState', season: SA })).state.handovers || [];
  // Nobody named yet: stays unnamed (as before), and RegSel (no lead there) cannot confirm it.
  let r = await A('sel', { action: 'handoverCash', id: 'H1', location: 'ev_g', toId: '', toName: '', amounts: { INR: 5000 } });
  ck('handover with nobody named is saved (' + (r.error || 'ok') + ')', r.ok);
  // The cash person is named at the region: the old unnamed one can be confirmed by them.
  await O({ action: 'reconOwner', location: 'ev_g', part: 'cash', email: 'kl@example.com', name: 'Kunda' });
  r = await A('rs', { action: 'handoverAnswer', id: 'H1', accept: true });
  ck('someone else cannot confirm it (' + (r.error || 'ok') + ')', !r.ok);
  r = await A('kl', { action: 'handoverAnswer', id: 'H1', accept: true });
  ck('the cash person confirms the unnamed one (' + (r.error || 'ok') + ')', r.ok && (await hs()).find(h => h.id === 'H1').status === 'received');
  // A new one with no name goes to the cash person by name.
  r = await A('sel', { action: 'handoverCash', id: 'H2', location: 'ev_g', toId: '', toName: '', amounts: { INR: 400 } });
  const h2 = (await hs()).find(h => h.id === 'H2') || {};
  ck('a new one is named for Kunda (' + h2.toName + ')', r.ok && h2.toName === 'Kunda' && h2.toId === 'kl@example.com');
  // The cash person handing their own cash never names themselves; the person in charge is next.
  await O({ action: 'reconOwner', location: 'ev_g', email: 'owner@example.com', name: 'Gita' });
  r = await A('kl', { action: 'handoverCash', id: 'H3', location: 'ev_g', toId: '', toName: '', amounts: { INR: 100 } });
  const h3 = (await hs()).find(h => h.id === 'H3') || {};
  ck('Kunda handing over goes to the person in charge (' + h3.toName + ')', r.ok && h3.toId === 'owner@example.com');
  // A name given stays.
  r = await A('sel', { action: 'handoverCash', id: 'H4', location: 'ev_g', toId: 'rs@example.com', toName: 'RegSel', amounts: { INR: 50 } });
  ck('a named one keeps its name', r.ok && ((await hs()).find(h => h.id === 'H4') || {}).toName === 'RegSel');
  let bad = 0; t.forEach(([n, ok]) => { console.log((ok ? 'PASS ' : 'FAIL ') + n); if (!ok) bad++; });
  console.log(bad ? bad + ' FAILED' : 'b628: all ' + t.length + ' passed'); process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
