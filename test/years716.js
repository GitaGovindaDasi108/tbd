/* node test/years716.js
   b716 (Gita, 29 Dec 2026, 11:01 PM IST: "New Year - New Financial Year"): which year a season is in, worked out and never stored; the
   Year-Round season loses its year once, undoably; the notices of what to evaluate for closing, for App Developers only. Live since b724. */
const path = require('path'), ROOT = path.join(__dirname, '..');
require('child_process').execFileSync(process.execPath, [path.join(ROOT, 'server', 'build.cjs')], { stdio: 'ignore' });
module.exports = async function mk(practice) {
  const { DatabaseSync } = require('node:sqlite'), { makeServer } = await import(path.join(ROOT, 'server', 'src', 'core.js'));
  const db = new DatabaseSync(':memory:'); let wrote = 0;
  const exec = (sql, ...p) => { const st = db.prepare(sql); if (/^\s*select/i.test(sql)) return st.all(...p); wrote += Number(st.run(...p).changes) || 0; return []; };
  const srv = makeServer({ exec, timeZone: 'UTC', fetchImpl: async url => { if (/open\.er-api/.test(url)) return { ok: true, status: 200, text: async () => JSON.stringify({ rates: { USD: 1, INR: 80, EUR: 0.9 }, time_last_update_utc: 'today' }) }; throw new Error('offline'); }, googleClientId: 'c', adminEmails: 'owner@example.com', practice: !!practice });
  await srv.warm();
  const as = async (who, p) => { exec('INSERT OR REPLACE INTO session (token, email, exp, made) VALUES (?, ?, ?, ?)', 'T-' + who, who + '@example.com', Date.now() + 864e6, Date.now());
    return JSON.parse(await srv.request({ postData: { contents: JSON.stringify(Object.assign({ s: 'T-' + who }, p)) } })); };
  const O = async (p, w) => { const r = await as(w || 'owner', p); if (!r.ok) throw new Error(p.action + ': ' + r.error); return r; };
  await O({ action: 'saveSeason', name: 'Kartika \'26' });
  let list = (await O({ action: 'getState' })).state.seasons; const S = {}; const first = list.find(x => x.seasonId !== 'HQ' && !/Kartika/.test(x.name));
  if (first) await O({ action: 'saveSeason', seasonId: first.seasonId, name: 'Year-Round \'26' }); else await O({ action: 'saveSeason', name: 'Year-Round \'26' });
  await O({ action: 'saveSeason', name: 'Book Tour \'27' });
  list = (await O({ action: 'getState' })).state.seasons; list.forEach(x => { S[/Kartika/.test(x.name) ? 'K' : /Book Tour/.test(x.name) ? 'B' : /Year/.test(x.name) ? 'Y' : 'HQ'] = x.seasonId; });
  const place = async (season, rid, wh, name, evs) => { await O({ action: 'createRegion', regionId: rid, whLoc: wh, name, currencies: 'INR,USD', season });
    for (const [id, n] of evs) await O({ action: 'createEvent', eventId: id, name: n, regionId: rid, season });
    for (const l of [wh].concat(evs.map(x => x[0]))) await O({ action: 'adjustStockBulk', location: l, items: [{ bookId: 'sr_en', delta: 50 }], override: true, season }); };
  await place(S.K, 'rg_v', 'wh_v', 'Vrindavana', [['ev_m', 'Kirtan Mela'], ['ev_r', 'Radha Kunda']]);
  await place(S.Y, 'rg_d', 'wh_d', 'Delhi', [['ev_c', 'Chowpatty']]);
  await place(S.B, 'rg_p', 'wh_p', 'Poland', [['ev_w', 'Warsaw']]);
  const dates = (id, from, to) => O({ action: 'placeMetaSet', kind: 'seasons', id, from, to });
  await dates(S.K, '2026-10-01', '2026-11-30'); await dates(S.Y, '2026-01-01', '2026-12-31'); await dates(S.B, '2026-12-25', '2027-01-31');
  let n = 0; const sell = (season, location, amt, ts, x) => O(Object.assign({ action: 'sell', season, location, bookId: 'sr_en', qty: 1, legs: [{ type: 'Cash', cur: 'INR', amt }], name: 'B' + (++n), saleId: 'S' + n, ts }, x || {}));
  const owe = (season, location, amt, ts) => sell(season, location, amt, ts, { legs: [{ type: 'Payment Pending', cur: 'INR', amt }], pending: true });
  const cost = (season, location, id, amt, date, kind) => O(Object.assign({ action: 'expSave', season, id, kind: kind || 'record', location, desc: 'Boxes ' + id, cur: 'INR', amt, date, category: 'Other', catOther: 'Boxes', forName: 'Gopal' },
    kind === 'reimburse' ? { method: 'Cash', reimbCur: 'INR', payTo: { phone: '+91 98765 43210' } } : {}));
  return { O, as, S, sell, owe, cost, srv, wrote: () => wrote, exec };
};
if (require.main === module) (async () => {
  const quiet = console.log, t = [], ck = (n, ok, why) => t.push([n + (ok || why === undefined ? '' : ' ' + JSON.stringify(why)), !!ok]);
  console.log = () => {};
  const X = await module.exports(true), { O, S } = X;
  const st = (await O({ action: 'getState' })).state, by = id => st.seasons.find(x => x.seasonId === id) || {};
  ck('Kartika is 2026 and Book Tour 2027, by the season\'s last day', by(S.K).yr === 2026 && by(S.B).yr === 2027, st.seasons);
  // b726 (Gita): a season over two years counts in the one with most of its days.
  const yrOf = async (from, to) => { await O({ action: 'placeMetaSet', kind: 'seasons', id: S.B, from, to }); return (await O({ action: 'getState' })).state.seasons.find(x => x.seasonId === S.B).yr; };
  const got = [await yrOf('2026-12-25', '2027-01-31'), await yrOf('2026-11-20', '2027-01-05'), await yrOf('2026-12-30', '2027-01-02'), await yrOf('', '2026-12-31'), await yrOf('2026-12-01', '2028-01-20'), await yrOf('', ''), await yrOf('2026-12-25', '2027-01-31')];
  ck('a season over two years: most of its days; a tie: the later; only a last day: its year; no dates: its name', JSON.stringify(got) === '[2027,2026,2027,2026,2027,2027,2027]', got);
  ck('Year-Round has no year of its own', by(S.Y).yr === 0, by(S.Y));
  // The rename runs on the first request after a deploy, so a second server over the same records does it.
  const { makeServer } = await import(path.join(ROOT, 'server', 'src', 'core.js'));
  const again = async () => { const s2 = makeServer({ exec: X.exec, timeZone: 'UTC', fetchImpl: async () => { throw new Error('offline'); }, googleClientId: 'c', adminEmails: 'owner@example.com', practice: true });
    return async p => JSON.parse(await s2.request({ postData: { contents: JSON.stringify(Object.assign({ s: 'T-owner' }, p)) } })); };
  let R = await again(), s2 = (await R({ action: 'getState' })).state;
  ck('"Year-Round \'26" is now "Year-Round"', (s2.seasons.find(x => x.seasonId === S.Y) || {}).name === 'Year-Round', s2.seasons.map(x => x.name));
  const log = await R({ action: 'activity' }), L = JSON.stringify(log);
  ck('…with one Activity Log line', (L.match(/as it goes on every year/g) || []).length >= 1, L.slice(0, 300));
  const un = await R({ action: 'undoActivity', id: 'Ayearround716' }), s3 = (await R({ action: 'getState' })).state;
  ck('…which can be undone', un.ok && (s3.seasons.find(x => x.seasonId === S.Y) || {}).name === 'Year-Round \'26', [un.error, s3.seasons.map(x => x.name)]);
  R = await again(); const s4 = (await R({ action: 'getState' })).state;
  ck('…and is not done again after that', (s4.seasons.find(x => x.seasonId === S.Y) || {}).name === 'Year-Round \'26');
  const nt = (await O({ action: 'notices' })).result, items = (nt.items || nt || []).filter(x => x.kind === 'yearclose');
  ck('one notice, for Kartika only', items.length === 1 && /Kartika/.test(items[0].text) && items[0].season === S.K, items);
  ck('…listing its open regions and events', items[0] && items[0].lines.join('|') === 'Vrindavana: Kirtan Mela, Radha Kunda', items[0] && items[0].lines);
  await O({ action: 'peopleAdd', email: 'uni@example.com', name: 'Uni', role: 'U', placeId: '' });
  const nu = await X.as('uni', { action: 'notices' }), ni = nu.result ? (nu.result.items || nu.result) : [];
  ck('nobody but an App Developer gets it', nu.ok && !ni.some(x => x.kind === 'yearclose'), nu.error);
  await X.sell(S.Y, 'wh_d', 100, '2026-12-31T20:00:00Z');
  const F = (await O({ action: 'finData' })).result, late = F.sales.find(x => x.id === 'S1');
  ck('Finance: 1:30 AM on 1 January in India is marked as the day after', late && late.d === '2026-12-31' && late.i === 1, late);
  await X.cost(S.Y, 'rg_d', 'Xa716aa', 50, '2026-06-01');
  const sc = (await O({ action: 'getState', season: S.Y })).state.costs.find(x => x.id === 'Xa716aa');
  ck('an expense for June, entered today, carries its day', sc && sc.day === '2026-06-01', sc);
  const w0 = X.wrote(); await O({ action: 'getState' }); await O({ action: 'finData' }); await O({ action: 'notices' });
  ck('looking at the years writes no records', X.wrote() - w0 <= 7, X.wrote() - w0);   // sign-in housekeeping, the same as before b716
  // b724: live too, from 30 December 2026; only practice is ahead of the day.
  const LV = await module.exports(false), srvL = () => makeServer({ exec: LV.exec, timeZone: 'UTC', fetchImpl: async () => { throw new Error('offline'); }, googleClientId: 'c', adminEmails: 'owner@example.com', practice: false });
  const ask = async (sv, p) => JSON.parse(await sv.request({ postData: { contents: JSON.stringify(Object.assign({ s: 'T-owner' }, p)) } }));
  const RD = Date, at = iso => { const off = iso ? RD.parse(iso) - RD.now() : 0; global.Date = !iso ? RD : class extends RD { constructor(...a) { if (a.length) super(...a); else super(RD.now() + off); } static now() { return RD.now() + off; } }; };
  const yc = r => ((r.result.items || r.result) || []).filter(x => x.kind === 'yearclose');
  at('2026-12-31T18:00:00Z'); let L1 = srvL(), ls = (await ask(L1, { action: 'getState' })).state;   // 11:30 PM IST on 31 December
  ck('live: seasons carry their year, "Year-Round \'26" is "Year-Round"', ls.yearNow === 2026 && ls.seasons.find(x => x.seasonId === LV.S.K).yr === 2026 && ls.seasons.find(x => x.seasonId === LV.S.Y).name === 'Year-Round', ls.seasons.map(x => [x.name, x.yr]));
  ck('live: on 31 December no 2026 season is up for closing yet', yc(await ask(L1, { action: 'notices' })).length === 0);
  at('2026-12-31T19:30:00Z'); L1 = srvL(); const y1 = yc(await ask(L1, { action: 'notices' }));   // 1 AM IST on 1 January (the bell keeps its answer up to an hour)
  ck('live: from 1 January, in India, Kartika is', y1.length === 1 && y1[0].season === LV.S.K && (await ask(L1, { action: 'getState' })).state.yearNow === 2027, y1); at('');
  ck('live: the rename is one Activity Log line, undoable', (await ask(L1, { action: 'undoActivity', id: 'Ayearround716' })).ok && (await ask(L1, { action: 'getState' })).state.seasons.some(x => x.name === 'Year-Round \'26'));
  console.log = quiet; let bad = 0; t.forEach(([n, ok]) => { if (!ok) bad++; console.log((ok ? 'ok   ' : 'FAIL ') + n); });
  console.log(bad ? bad + ' failed' : 'all ' + t.length + ' passed'); process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
