/* node test/past727.js
   b727 (Gita, 30 Dec 2026, 10:55 PM IST: "From the book tour records from 2026 that you have in spreadsheets ... could you generate records
   here inside that app?"): a tour from before the app, sent whole with the read-only key: in practice only, few rows, undoable, kept by
   "Start practice over"; no sale of it among the app's own, so stock, cash and what is owed stay as they are. Made-up figures only. */
const path = require('path'), fs = require('fs'), ROOT = path.join(__dirname, '..'), KEY = 'k'.repeat(30);
require('child_process').execFileSync(process.execPath, [path.join(ROOT, 'server', 'build.cjs')], { stdio: 'ignore' });
const TOUR = { season: { name: 'Old Tour \'26' }, cur: 'INR', regions: [
  { name: 'Delhi', events: [
    { name: 'Fair', days: ['2025-12-28', '2025-12-29'], lines: [[3, 0, 'sr_en', [['Cash', 100]]], [2, 1, 'ea_en', [['Rasika Gpay', 60], ['Cash', 40]], 0, 'Buyer One', '', 'A note'], [5, 0, 'adv_en', [['Gift', 0]]], [1, 0, '', [['Donation', 30]]], [1, 1, 'sr_en', [['Pending', 0]], 0, '', '', 'Still pending']], cost: [['sr_en', 4, 10], ['ea_en', 2, 20.5], ['adv_en', 5, 2]] },
    { name: 'Hall', days: ['2026-01-10'], lines: [[1, 0, 'we_en', [['Cash', 80]], 20]], cost: [['we_en', 1, 15]] }] },
  { name: 'Pune', events: [{ name: 'Camp', days: ['2026-01-20'], lines: [[10, 0, 'sr_en', [['Cash', 100]]]], cost: [['sr_en', 10, 10]] }] }] };
const mk = module.exports = async function (practice, DATA, opt) {
  const { DatabaseSync } = require('node:sqlite'), { makeServer } = await import(path.join(ROOT, 'server', 'src', 'core.js')), db = new DatabaseSync(':memory:'), C = { wrote: 0, live: null };
  const exec = (sql, ...p) => { const st = db.prepare(sql); if (/^\s*select/i.test(sql)) return st.all(...p); C.wrote += Number(st.run(...p).changes) || 0; return []; };
  const fetchImpl = async (url, o) => { const j = x => ({ ok: true, status: 200, text: async () => JSON.stringify(x), json: async () => x });
    if (/live\.test/.test(url)) return { text: async () => JSON.stringify(C.live(JSON.parse(o.body))) };
    if (/frankfurter/.test(url)) return j({ date: /app\/([\d-]+)/.exec(url)[1], rates: { INR: 90 } });
    if (/open\.er-api/.test(url)) return j({ rates: { USD: 1, INR: 90, EUR: 0.9, GBP: 0.75, PLN: 3.8, MKD: 54, AUD: 1.5 }, time_last_update_utc: 'today' }); throw new Error('offline'); };
  const make = () => makeServer(Object.assign({ exec, timeZone: 'UTC', fetchImpl, googleClientId: 'c', adminEmails: 'owner@example.com', readKey: KEY, practice }, opt || {})); let srv = make();
  if (DATA) { const d = JSON.parse(fs.readFileSync(DATA, 'utf8')).result; (await import(path.join(ROOT, 'server', 'src', 'sqlstore.js'))).makeSqlStore(exec).importAll(d.tables, d.props); srv = make(); }
  await srv.warm();
  const raw = async p => JSON.parse(await srv.request({ postData: { contents: JSON.stringify(p) } }));
  const as = (who, p) => { exec('INSERT OR REPLACE INTO session (token, email, exp, made) VALUES (?, ?, ?, ?)', 'T-' + who, who + '@example.com', Date.now() + 864e6, Date.now()); return raw(Object.assign({ s: 'T-' + who }, p)); };
  const O = async (p, w) => { const r = await as(w || 'owner', p); if (!r.ok) throw new Error(p.action + ': ' + r.error); return r; };
  return { srv, C, exec, raw, as, O, again: async () => { srv = make(); await srv.warm(); }, past: tour => raw({ action: 'readOnly', key: KEY, what: 'past-tour', tour }), out: () => raw({ action: 'readOnly', key: KEY, what: 'export' }) };
};
mk.TOUR = TOUR;
if (require.main === module) (async () => {
  const quiet = console.log; console.log = () => {};
  const t = [], ck = (n, ok, why) => t.push([n + (ok || why === undefined ? '' : ' ' + JSON.stringify(why).slice(0, 600)), !!ok]);
  const X = await mk(true), { O, as, past, out, C } = X, S0 = (await O({ action: 'getState' })).state.seasons;
  await O({ action: 'saveSeason', name: 'Now \'27' }); const NOW = (await O({ action: 'getState' })).state.activeSeason;
  await O({ action: 'createRegion', season: NOW, regionId: 'rg_n', whLoc: 'wh_n', name: 'Delhi', currencies: 'INR,USD' });
  await O({ action: 'createEvent', season: NOW, eventId: 'ev_n', name: 'Fair', regionId: 'rg_n' });
  await O({ action: 'adjustStockBulk', season: NOW, location: 'ev_n', items: [{ bookId: 'sr_en', delta: 9 }], override: true });
  await O({ action: 'sell', season: NOW, saleId: 's1', location: 'ev_n', bookId: 'sr_en', qty: 1, legs: [{ type: 'Cash', cur: 'INR', amt: 500 }], name: 'A' });
  await O({ action: 'expSave', season: NOW, id: 'Xnow727a', kind: 'record', location: 'ev_n', desc: 'Boxes', cur: 'INR', amt: 7, date: '2026-12-27', category: 'Other', catOther: 'Boxes', forName: 'Gopal' });
  await O({ action: 'getState', season: 'HQ' });
  const before = (await out()).result, st0 = (await O({ action: 'getState', season: NOW })).state;
  let r = await past(TOUR); ck('the tour is taken in', r.ok && r.result.regions === 2 && r.result.events === 3 && r.result.books === 22, r);
  const SID = r.result && r.result.seasonId, tb = (await out()).result, n = k => (tb.tables[k] || { rows: [] }).rows.length - (before.tables[k] || { rows: [] }).rows.length;
  ck('…in a handful of rows, none of them a sale', n('_seasons') === 1 && n('_regions') === 2 && n('_events') === 3 && n('_past') === 3 && n('_sales') === 0 && n('_inventory') === 0 && n('_cash') === 0 && n('_activity') === 1, ['_seasons', '_regions', '_events', '_past', '_sales', '_activity'].map(n));
  C.wrote = 0; r = await past(TOUR); ck('sent again, nothing is written', r.ok && r.result.wrote === 0 && C.wrote <= 3, [r, C.wrote]);
  const st = (await O({ action: 'getState', season: SID })).state;
  ck('its season has its places, closed, with its sales packed', st.regions.length === 2 && st.events.length === 3 && st.events.every(e => e.closedAt) && st.past.length === 3 && st.sales.length === 0, [st.regions.length, st.events.length, (st.past || []).length]);
  ck('…closed as a season, in the year of most of its days', st.seasons.some(s => s.seasonId === SID && s.closedAt && s.yr === 2026), st.seasons);
  ck('…at the dollars of its own days', st.events.every(e => e.rates && e.rates.INR === 90), st.events.map(e => e.rates));
  ck('…and what its books cost, as one expense an event', st.costs.length === 3 && st.costs.reduce((a, c) => a + Number(c.amt), 0) === 40 + 41 + 10 + 15 + 100, st.costs);
  const st1 = (await O({ action: 'getState', season: NOW })).state, same = k => JSON.stringify(st0[k]) === JSON.stringify(st1[k]);
  ck('another season is sent nothing of it', !st1.past && ['sales', 'inventory', 'cash', 'costs', 'events', 'regions', 'stockMoves', 'poPays'].every(same), ['sales', 'inventory', 'cash', 'costs', 'events', 'regions', 'stockMoves'].filter(k => !same(k)));
  const hq = (await O({ action: 'getState', season: 'HQ' }).catch(() => O({ action: 'getState', season: S0[0].seasonId }))).state;
  const F = (await O({ action: 'finData' })).result, fs1 = F.sales.filter(x => x.s === SID), fe = F.expenses.filter(x => x.s === SID), sum = (a, f) => Math.round(a.reduce((q, x) => q + f(x), 0) * 100) / 100;
  ck('Finance has its sales, copies and rupees', sum(fs1, x => (x.cur || {}).INR || 0) === 300 + 200 + 30 + 80 + 1000 && sum(fs1, x => x.q) === 22 && fs1.filter(x => x.g).length === 1 && !fs1.some(x => x.pu), [sum(fs1, x => (x.cur || {}).INR || 0), sum(fs1, x => x.q)]);
  ck('…and its books’ cost', sum(fe, x => x.amt) === 206, sum(fe, x => x.amt));
  ck('nobody is told anything of it', !JSON.stringify((await as('owner', { action: 'notices' })).result || '').includes('Old Tour'));
  // Undo, redo.
  const act = async () => (await O({ action: 'activity', season: SID })).result.filter(a => a.action === 'pastTour')[0];
  let a = await act(); ck('the Activity Log says it, with a name', !!a && /Old Tour/.test(a.text) && !!a.who, a);
  if (a) { await O({ action: 'undoActivity', id: a.id, season: NOW }); const u = (await out()).result;
    ck('↶ takes all of it back', ['_seasons', '_regions', '_events', '_past', '_expenses', '_costs'].every(k => (u.tables[k] || { rows: [] }).rows.length === (before.tables[k] || { rows: [] }).rows.length), ['_seasons', '_regions', '_events', '_past', '_expenses', '_costs'].map(k => [(before.tables[k] || { rows: [] }).rows.length, (u.tables[k] || { rows: [] }).rows.length]));
    ck('…its dates too', !(u.props.placeDates || '').includes(SID), u.props.placeDates); }
  r = await past(TOUR); ck('sent once more, it is back', r.ok && r.result.wrote > 5, r);
  // Anything unreadable changes nothing.
  const bad = async (n, f) => { const T = JSON.parse(JSON.stringify(TOUR)); f(T); const was = JSON.stringify((await out()).result.tables), q = await past(T); ck('refused, nothing written: ' + n, !q.ok && JSON.stringify((await out()).result.tables) === was, q); };
  await bad('no such title', T => { T.regions[0].events[0].lines[0][2] = 'nope'; }); await bad('an amount that is not one', T => { T.regions[1].events[0].lines[0][3][0][1] = '5'; });
  await bad('an event twice', T => { T.regions[0].events[1].name = 'Fair'; }); await bad('a day missing', T => { T.regions[0].events[1].days = []; });
  // Who is not shown it yet, and who may not send it.
  await O({ action: 'peopleAdd', email: 'uni@example.com', name: 'Uni', role: 'U', placeId: '' });
  const tr = await as('uni', { action: 'getState', season: NOW });
  ck('a trainee is not shown the season', tr.ok && !tr.state.seasons.some(s => s.seasonId === SID) && !JSON.stringify(tr.state.allEvents || []).includes('_camp'), tr.ok ? tr.state.seasons : tr);
  ck('wrong key: refused', !(await X.raw({ action: 'readOnly', key: 'x'.repeat(30), what: 'past-tour', tour: TOUR })).ok);
  const L = await mk(false); r = await L.past(TOUR); ck('live refuses it for now', !r.ok && /practice/.test(r.error), r);
  // Delete an event, the season.
  await O({ action: 'deleteEvent', season: SID, eventId: st.events[0].eventId }); ck('an event deleted takes its records along', ((await out()).result.tables._past.rows.length) === 2);
  await O({ action: 'deleteSeason', seasonId: SID, confirmName: 'Old Tour \'26' }); ck('the season deleted, the rest too', ((await out()).result.tables._past.rows.length) === 0);
  // Start practice over keeps it.
  const Y = await mk(true, '', { liveUrl: 'http://live.test/', liveSecret: 'z'.repeat(30) }), Lx = await mk(false, '', { practiceSecret: 'z'.repeat(30) });
  Y.C.live = () => Y.C.copy; Y.C.copy = { ok: true, result: Object.assign({}, (await Lx.out()).result, { todoPrefs: [] }) };
  await Y.O({ action: 'getState' }); await Y.past(TOUR); const w0 = (await Y.out()).result; const rs = await Y.as('owner', { action: 'practiceReset' }); const w1 = (await Y.out()).result;
  ck('“Start practice over” keeps it', rs.ok && ['_past', '_events', '_regions'].every(k => (w1.tables[k] || { rows: [] }).rows.length >= 2) && (w1.props.placeDates || '').includes('oldtour26') && !!w0.tables._past, [rs, Object.keys(w1.tables)]);
  console.log = quiet; const f = t.filter(x => !x[1]); t.forEach(x => console.log((x[1] ? 'ok   ' : 'FAIL ') + x[0])); console.log(f.length ? f.length + ' failed' : 'All ' + t.length + ' passed'); process.exit(f.length ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
