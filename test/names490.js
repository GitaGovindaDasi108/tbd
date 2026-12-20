/* b490 (Gita, 20 Dec 2026): "I need the ability as an app developer to edit people's display names in the App."
   Practice first: App Developers change the name everyone sees; one row; undoable; live refuses. */
const path = require('path');
const ROOT = path.join(__dirname, '..');
require('child_process').execFileSync(process.execPath, [path.join(ROOT, 'server', 'build.cjs')], { stdio: 'ignore' });
(async () => {
  const quiet = console.log; console.log = () => {};
  const { DatabaseSync } = require('node:sqlite');
  const sqlOf = db => (sql, ...p) => { const st = db.prepare(sql); return /^\s*select/i.test(sql) ? st.all(...p) : (st.run(...p), []); };
  const liveDb = new DatabaseSync(':memory:'), prDb = new DatabaseSync(':memory:');
  const { makeServer } = await import(path.join(ROOT, 'server', 'src', 'core.js'));
  const off = async () => { throw new Error('offline'); };
  const live = makeServer({ exec: sqlOf(liveDb), timeZone: 'UTC', fetchImpl: off, googleClientId: 'c', adminEmails: 'owner@example.com' });
  const practice = makeServer({ exec: sqlOf(prDb), timeZone: 'UTC', fetchImpl: off, googleClientId: 'c', adminEmails: 'owner@example.com', practice: true });
  console.log = quiet;
  const session = (db, tok, email) => sqlOf(db)('INSERT INTO session (token, email, exp, made) VALUES (?, ?, ?, ?)', tok, email, Date.now() + 864e5, Date.now());
  const ask = async (srv, p) => JSON.parse(await srv.request({ postData: { contents: JSON.stringify(p) } }));
  const t = [];
  for (const [srv, db] of [[live, liveDb], [practice, prDb]]) {
    session(db, 'own', 'owner@example.com');
    const SA = (await ask(srv, { s: 'own', action: 'getState' })).state.activeSeason;
    await ask(srv, { s: 'own', action: 'createRegion', season: SA, regionId: 'rg_it', whLoc: 'wh_it', name: 'Italy', currencies: 'EUR,USD' });
    await ask(srv, { s: 'own', action: 'createEvent', season: SA, eventId: 'ev_r', name: 'Rome', regionId: 'rg_it' });
    await ask(srv, { s: 'own', action: 'peopleAdd', email: 'tara@example.com', name: 'Tara', role: 'S', placeId: 'ev_r' });
    await ask(srv, { s: 'own', action: 'peopleAdd', email: 'dev@example.com', name: 'Dev', role: 'AD', placeId: '' });
    await ask(srv, { s: 'own', action: 'peopleAdd', email: 'uni@example.com', name: 'Uma', role: 'U', placeId: '' });
    session(db, 'dev', 'dev@example.com'); session(db, 'uni', 'uni@example.com');
    srv.SA = SA;
  }
  let r = await ask(live, { s: 'own', action: 'peopleList' });
  t.push(['live: People does not offer ✎', r.ok && !r.result.nameEdit]);
  r = await ask(live, { s: 'own', action: 'peopleSetName', email: 'tara@example.com', name: 'Tara Devi' });
  t.push(['live: the server refuses (practice first)', !r.ok]);
  r = await ask(practice, { s: 'dev', action: 'peopleList' });
  t.push(['practice: an App Developer is offered ✎', r.ok && r.result.nameEdit === true, r.error]);
  r = await ask(practice, { s: 'uni', action: 'peopleList' });
  t.push(['practice: Universal (not App Developer) is not', r.ok && !r.result.nameEdit, r.error]);
  r = await ask(practice, { s: 'uni', action: 'peopleSetName', email: 'tara@example.com', name: 'X' });
  t.push(['practice: Universal cannot change a name', !r.ok && /App Developers/.test(r.error)]);
  const before = sqlOf(prDb)('SELECT name FROM person WHERE email = ?', 'tara@example.com')[0].name;
  r = await ask(practice, { s: 'dev', action: 'peopleSetName', email: 'tara@example.com', name: '  Tara   Devi ' });
  const row = r.ok && r.result.people.find(p => p.email === 'tara@example.com');
  t.push(['practice: App Developer renames Tara → "Tara Devi"', row && row.name === 'Tara Devi', r.error]);
  r = await ask(practice, { s: 'dev', action: 'peopleSetName', email: 'nobody@example.com', name: 'Who' });
  t.push(['someone not listed: refused', !r.ok && /no longer listed/.test(r.error)]);
  r = await ask(practice, { s: 'dev', action: 'peopleSetName', email: 'tara@example.com', name: '   ' });
  t.push(['an empty name: refused', !r.ok]);
  const log = await ask(practice, { s: 'dev', action: 'undoLast', season: practice.SA });
  const after = sqlOf(prDb)('SELECT name FROM person WHERE email = ?', 'tara@example.com')[0].name;
  t.push(['↶ puts the old name back ("' + before + '" → "' + after + '")', log.ok && after === before, log.error]);
  let bad = 0;
  t.forEach(([n, ok, why]) => { if (!ok) bad++; console.log((ok ? '  ok  ' : '  FAIL ') + n + (ok || !why ? '' : ' — ' + why)); });
  console.log(bad ? 'names490: ' + bad + ' FAILED' : 'names490: all ' + t.length + ' passed');
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
