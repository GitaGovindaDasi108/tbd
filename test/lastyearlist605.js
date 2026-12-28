/* b605 (Gita, 26 Dec 2026: "I want you to fill it out. I don't want to enter things by hand."; live since b610): the list of
   last year's Big Books, sent with the read-only key. Made-up places and numbers: this repository is public. */
const path = require('path'), ROOT = path.join(__dirname, '..');
require('child_process').execFileSync(process.execPath, [path.join(ROOT, 'server', 'build.cjs')], { stdio: 'ignore' });
(async () => {
  const quiet = console.log; console.log = () => {};
  const { DatabaseSync } = require('node:sqlite'), { makeServer } = await import(path.join(ROOT, 'server', 'src', 'core.js'));
  const KEY = 'a-long-read-only-key-0123456789', LIVE = 'https://live.example/', PHRASE = 'read-only-copy-phrase', t = [];
  const db = () => { const d = new DatabaseSync(':memory:'), S = { n: 0, log: [] };
    S.sql = (s, ...p) => { const st = d.prepare(s); if (/^\s*select/i.test(s)) return st.all(...p); const n = Number(st.run(...p).changes) || 0; S.n += n; if (n) S.log.push(s.slice(0, 30) + p[0]); return []; }; return S; };
  const Ld = db(), Pd = db(), offline = async () => { throw new Error('offline'); };
  const live = makeServer({ exec: Ld.sql, timeZone: 'UTC', fetchImpl: offline, googleClientId: 'c', adminEmails: 'owner@example.com', practiceSecret: PHRASE, readKey: KEY });
  const prac = makeServer({ exec: Pd.sql, timeZone: 'UTC', googleClientId: 'c', adminEmails: '', practice: true, liveUrl: LIVE, liveSecret: PHRASE, readKey: KEY,
    fetchImpl: async (u, i) => { if (u !== LIVE) throw new Error('offline'); const x = await live.request({ postData: { contents: i.body } }); return { status: 200, text: async () => x }; } });
  console.log = quiet;
  for (const d of [Ld, Pd]) d.sql('INSERT INTO session (token, email, exp, made) VALUES (?, ?, ?, ?)', 'own', 'owner@example.com', Date.now() + 864e5, Date.now());
  const ask = async (srv, p) => JSON.parse(await srv.request({ postData: { contents: JSON.stringify(p) } }));
  const L = p => ask(live, Object.assign({ s: 'own' }, p)), P = p => ask(prac, Object.assign({ s: 'own' }, p)), K = (srv, p) => ask(srv, Object.assign({ action: 'readOnly', key: KEY, what: 'lastyear-list' }, p));
  const SA = (await L({ action: 'getState' })).state.activeSeason;
  await L({ action: 'createRegion', season: SA, regionId: 'rg_a', whLoc: 'wh_a', name: 'Northtown', currencies: 'INR,USD' });
  await L({ action: 'createEvent', season: SA, eventId: 'ev_r', name: 'River Side', regionId: 'rg_a' });
  await L({ action: 'createEvent', season: SA, eventId: 'ev_o', name: 'Other', regionId: 'rg_a' });
  const ly = async (id, f = P) => { const e = (await f({ action: 'getState', season: SA })).state.events.find(x => x.eventId === id); return e && e.lastYear; };
  await P({ action: 'getState', season: SA });
  const list = [{ region: 'northtown', event: 'Riverside', sold: 41 }, { region: 'Northtown', event: 'Lake End', sold: 12 }];
  t.push(['a wrong key changes nothing', !(await K(prac, { key: 'x'.repeat(30), season: SA, list })).ok && await ly('ev_r') === undefined]);
  t.push(['live: a wrong key changes nothing', !(await K(live, { key: 'x'.repeat(30), season: SA, list })).ok && await ly('ev_r', L) === undefined]);
  for (const [n, x] of [['a season that is not there', { season: 'sn_no', list }], ['a number that is not whole', { season: SA, list: [{ region: 'a', event: 'b', sold: '3x' }] }], ['no event name', { season: SA, list: [{ region: 'a', event: ' ', sold: 3 }] }], ['the same event twice', { season: SA, list: list.concat(list[0]) }], ['no list', { season: SA }]])
    t.push(['refused: ' + n, !(await K(prac, x)).ok]);
  Pd.n = 0; Pd.log = []; const r = await K(prac, { season: SA, list });
  t.push(['the list is taken, and says which events show a number', r.ok && r.result.listed === 2 && r.result.shown.map(x => x.eventId + x.lastYear).join() === 'ev_r41', r]);
  t.push(['few rows written: ' + Pd.n, Pd.n <= 4, Pd.log]);
  t.push(['the event shows it, spelling and spaces aside; others show none', await ly('ev_r') === 41 && await ly('ev_o') === undefined]);
  Pd.n = 0; const again = await K(prac, { season: SA, list }); t.push(['the same list again writes nothing', again.ok && !again.result.changed && Pd.n === 0, Pd.n]);
  await P({ action: 'createEvent', season: SA, eventId: 'ev_l', name: 'Lake End', regionId: 'rg_a' });
  t.push(['an event made later has its number at once', await ly('ev_l') === 12]);
  const set = (id, v) => P({ action: 'placeMetaSet', kind: 'events', id, lastYear: v });
  await set('ev_r', '50'); t.push(['a typed number wins', await ly('ev_r') === 50]);
  await P({ action: 'undoLast', season: SA }); t.push(['↶ brings the listed one back', await ly('ev_r') === 41]);
  await set('ev_r', ''); t.push(['emptied by hand, it stays empty', await ly('ev_r') === undefined]);
  await P({ action: 'undoLast', season: SA }); t.push(['…and ↶ brings it back', await ly('ev_r') === 41]);
  await set('ev_o', '7');
  const rs = await P({ action: 'practiceReset' });
  t.push(['"Start over from the live app": practice has what live has, none yet', rs.ok && await ly('ev_r') === undefined && await ly('ev_o') === undefined, rs]);
  const before = JSON.stringify((await ask(live, { action: 'readOnly', key: KEY, what: 'export' })).result.tables);
  const lv = await K(live, { season: SA, list }); t.push(['live takes the list and shows it', lv.ok && await ly('ev_r', L) === 41, lv]);
  t.push(['…and nothing else on live changed', JSON.stringify((await ask(live, { action: 'readOnly', key: KEY, what: 'export' })).result.tables) === before]);
  await P({ action: 'practiceReset' }); t.push(['…and a start-over brings it to practice', await ly('ev_r') === 41]);
  await set('ev_o', '7');
  const no = await K(prac, { season: SA, list: [] }); t.push(['an empty list takes it away; what was typed stays', no.ok && await ly('ev_r') === undefined && await ly('ev_o') === 7]);
  /* b674: last year's gross sales, practice only so far: live keeps no money, and a start-over leaves practice's. */
  const money = list.map(x => Object.assign({ gross: 1234.5 }, x)), lg = async f => (await f({ action: 'getState', season: SA })).state.lyGross;
  await K(live, { season: SA, list: money }); await K(prac, { season: SA, list: money });
  t.push(['b674: practice has the money, live does not', JSON.stringify(await lg(P)) === '{"ev_r":1234.5,"ev_l":1234.5}' || JSON.stringify(await lg(P)) === '{"ev_r":1234.5}', await lg(P)], ['b674: …live', !(await lg(L))]);
  await P({ action: 'practiceReset' }); t.push(['b674: a start-over keeps it, books from live', (await lg(P) || {}).ev_r === 1234.5 && await ly('ev_r') === 41, await lg(P)]);
  let bad = 0; t.forEach(([n, ok, x]) => { if (!ok) bad++; console.log((ok ? 'PASS ' : 'FAIL ') + n + (ok || x === undefined ? '' : ' ' + JSON.stringify(x))); });
  console.log(bad ? bad + ' failed' : 'all ' + t.length + ' passed'); process.exitCode = bad ? 1 : 0;
})().catch(e => { console.error('STOPPED', e); process.exit(1); });
