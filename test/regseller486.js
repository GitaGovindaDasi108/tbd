/* b486 (Gita, 19 Dec 19:25 IST): "We need a 'regional seller' role. They are sellers who will have access to every
   event in a region." Built practice first, then made live (Gita, 19 Dec 19:36 IST: "push this role live"). */
const path = require('path');
const ROOT = path.join(__dirname, '..');
require('child_process').execFileSync(process.execPath, [path.join(ROOT, 'server', 'build.cjs')], { stdio: 'ignore' });
(async () => {
  const quiet = console.log; console.log = () => {};
  const { DatabaseSync } = require('node:sqlite');
  const sqlOf = db => (sql, ...p) => { const st = db.prepare(sql); return /^\s*select/i.test(sql) ? st.all(...p) : (st.run(...p), []); };
  const liveDb = new DatabaseSync(':memory:'), prDb = new DatabaseSync(':memory:');
  const { makeServer } = await import(path.join(ROOT, 'server', 'src', 'core.js'));
  const live = makeServer({ exec: sqlOf(liveDb), timeZone: 'UTC', fetchImpl: async () => { throw new Error('offline'); },
    googleClientId: 'c', adminEmails: 'owner@example.com' });
  const pr = makeServer({ exec: sqlOf(prDb), timeZone: 'UTC', fetchImpl: async () => { throw new Error('offline'); },
    googleClientId: 'c', adminEmails: 'owner@example.com', practice: true });
  console.log = quiet;
  const session = (db, tok, email) => sqlOf(db)('INSERT INTO session (token, email, exp, made) VALUES (?, ?, ?, ?)', tok, email, Date.now() + 864e5, Date.now());
  const ask = async (srv, p) => JSON.parse(await srv.request({ postData: { contents: JSON.stringify(p) } }));
  const t = [];
  const setUp = async (srv, db) => {
    session(db, 'own', 'owner@example.com');
    const O = p => ask(srv, Object.assign({ s: 'own' }, p));
    const SA = (await O({ action: 'getState' })).state.activeSeason;
    await O({ action: 'createRegion', season: SA, regionId: 'rg_it', whLoc: 'wh_it', name: 'Italy', currencies: 'EUR' });
    await O({ action: 'createRegion', season: SA, regionId: 'rg_fr', whLoc: 'wh_fr', name: 'France', currencies: 'EUR' });
    await O({ action: 'createEvent', season: SA, eventId: 'ev_r', name: 'Rome', regionId: 'rg_it' });
    await O({ action: 'createEvent', season: SA, eventId: 'ev_m', name: 'Milan', regionId: 'rg_it' });
    await O({ action: 'createEvent', season: SA, eventId: 'ev_p', name: 'Paris', regionId: 'rg_fr' });
    return { O, SA };
  };
  // Live: offered and given (b486 went live at once).
  const L = await setUp(live, liveDb);
  const lList = await L.O({ action: 'peopleList' });
  t.push(['live offers Regional Seller', lList.ok && (lList.result.choices || []).some(c => c.role === 'RS'), lList.error]);
  const lAdd = await L.O({ action: 'peopleAdd', email: 'rs@example.com', name: 'Radha', role: 'RS', placeId: 'rg_it' });
  t.push(['live gives Regional Seller', lAdd.ok, lAdd.error]);
  session(liveDb, 'lrs', 'rs@example.com');
  const lst = await ask(live, { s: 'lrs', season: L.SA, action: 'getState' });
  t.push(['…and on live they work as a seller at both Italy events', lst.ok && lst.state.role === 'seller' && lst.state.events.map(e => e.eventId).sort().join(',') === 'ev_m,ev_r', lst.error]);
  const lPerm = await L.O({ action: 'permGet' });
  t.push(['live Permissions has a Regional Seller column', lPerm.ok && (lPerm.result.roles || []).indexOf('RS') >= 0, lPerm.error]);
  // Practice.
  const P = await setUp(pr, prDb);
  const pList = await P.O({ action: 'peopleList' });
  const ch = (pList.result.choices || []).find(c => c.role === 'RS');
  t.push(['practice offers Regional Seller, at regions', !!ch && ch.name === 'Regional Seller' && ch.places.some(x => x.id === 'rg_it')]);
  const pAdd = await P.O({ action: 'peopleAdd', email: 'rs@example.com', name: 'Radha', role: 'RS', placeId: 'rg_it' });
  t.push(['practice gives Regional Seller for Italy', pAdd.ok, pAdd.error]);
  await P.O({ action: 'peopleAdd', email: 'el@example.com', name: 'Eli', role: 'EL', placeId: 'ev_m' });
  session(prDb, 'rs', 'rs@example.com');
  const R = p => ask(pr, Object.assign({ s: 'rs', season: P.SA }, p));
  const me = await R({ action: 'me' });
  const g = (me.result.grants || []).find(x => x.role === 'RS');
  t.push(['they see their role as "Regional Seller · Italy · …"', !!g && g.usable && /^Italy/.test(g.place), JSON.stringify(g)]);
  t.push(['…with the Event Lead of Milan to hand cash to, at Milan', !!g && (g.leads || []).some(l => l.email === 'el@example.com' && l.eventId === 'ev_m')]);
  const st = await R({ action: 'getState' });
  const evs = st.ok ? st.state.events.map(e => e.eventId).sort().join(',') : '';
  t.push(['they work as a seller', st.ok && st.state.role === 'seller', st.error]);
  t.push(['…at every event in Italy (Milan and Rome), not Paris', evs === 'ev_m,ev_r', evs]);
  t.push(['…with money totals hidden, as a Seller', st.ok && st.state.hideMoney === true && st.state.hideBank === true]);
  const p1 = await R({ action: 'setStockBulk', location: 'wh_it', items: [{ bookId: 'sr_en', qty: 5 }], override: true });
  t.push(['…and cannot set warehouse stock', !p1.ok]);
  // Selling: at any event in Italy, never in France.
  await P.O({ action: 'setStockBulk', location: 'ev_r', items: [{ bookId: 'sr_en', qty: 5 }], override: true });
  await P.O({ action: 'setStockBulk', location: 'ev_m', items: [{ bookId: 'sr_en', qty: 5 }], override: true });
  await P.O({ action: 'setStockBulk', location: 'ev_p', items: [{ bookId: 'sr_en', qty: 5 }], override: true });
  const s1 = await R({ action: 'sell', saleId: 'RS1', location: 'ev_r', bookId: 'sr_en', legs: [{ type: 'Cash', cur: 'EUR', amt: 20 }] });
  const s2 = await R({ action: 'sell', saleId: 'RS2', location: 'ev_m', bookId: 'sr_en', legs: [{ type: 'Cash', cur: 'EUR', amt: 20 }] });
  const s3 = await R({ action: 'sell', saleId: 'RS3', location: 'ev_p', bookId: 'sr_en', legs: [{ type: 'Cash', cur: 'EUR', amt: 20 }] });
  t.push(['they sell at Rome and at Milan', s1.ok && s2.ok, s1.error || s2.error]);
  t.push(['…but not at Paris (another region)', !s3.ok]);
  // A new event in the region joins by itself; a closed one drops off.
  await P.O({ action: 'createEvent', season: P.SA, eventId: 'ev_n', name: 'Naples', regionId: 'rg_it' });
  const st2 = await R({ action: 'getState' });
  t.push(['a new event in Italy joins by itself', st2.ok && st2.state.events.some(e => e.eventId === 'ev_n'), st2.error]);
  await P.O({ action: 'closeLocation', kind: 'event', id: 'ev_n', season: P.SA, counts: {} });
  const st3 = await R({ action: 'getState' });
  t.push(['a closed event drops off', st3.ok && !st3.state.events.some(e => e.eventId === 'ev_n'), st3.error]);
  // A Regional Lead may give it in their region only.
  await P.O({ action: 'peopleAdd', email: 'rl@example.com', name: 'Rita', role: 'RL', placeId: 'rg_it' });
  session(prDb, 'rl', 'rl@example.com');
  const rl = await ask(pr, { s: 'rl', action: 'peopleList' });
  const rch = (rl.result.choices || []).find(c => c.role === 'RS');
  t.push(['a Regional Lead may give Regional Seller in their own region only', !!rch && rch.places.length === 1 && rch.places[0].id === 'rg_it']);
  const elList = await ask(pr, { s: 'rs', action: 'peopleList' });
  t.push(['a Regional Seller gives no logins', !elList.ok || !(elList.result.choices || []).length]);
  const pPerm = await P.O({ action: 'permGet' });
  t.push(['practice Permissions has a Regional Seller column, starting as a Seller', pPerm.ok && pPerm.result.roles.indexOf('RS') === 1 &&
    pPerm.result.defaults.sell_books_take_pre_orders_r.RS === pPerm.result.defaults.sell_books_take_pre_orders_r.S, pPerm.error]);
  let bad = 0;
  t.forEach(([n, ok, why]) => { if (!ok) bad++; console.log((ok ? '  ok  ' : '  FAIL ') + n + (ok || !why ? '' : ' — ' + why)); });
  console.log(bad ? 'regseller486: ' + bad + ' FAILED' : 'regseller486: all ' + t.length + ' passed');
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
