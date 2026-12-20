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
  t.push(['b515 live: People offers ✎ to an App Developer', r.ok && r.result.nameEdit === true, r.error]);
  r = await ask(live, { s: 'own', action: 'peopleSetName', email: 'tara@example.com', name: 'Tara Devi' });
  t.push(['b515 live: an App Developer can rename', r.ok, r.error]);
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
  // b513 (Gita, 20 Dec 9:24 PM IST): name, WhatsApp number and email together, in People › ✎ (practice, App Developers).
  r = await ask(live, { s: 'own', action: 'peopleSetDetails', email: 'tara@example.com', name: 'Tara', phone: '+91 95555 44444', mail: '' });
  t.push(['b515 live: an App Developer can edit details', r.ok, r.error]);
  r = await ask(practice, { s: 'uni', action: 'peopleSetDetails', email: 'tara@example.com', name: 'Tara', phone: '+91 95555 44444', mail: '' });
  t.push(['b513: Universal (not App Developer) cannot', !r.ok && /App Developers/.test(r.error)]);
  const cOf = () => { const x = sqlOf(prDb)("SELECT value FROM pref WHERE email = ? AND key = 'contact'", 'tara@example.com')[0]; return x ? JSON.parse(x.value) : null; };
  const c0 = cOf();
  r = await ask(practice, { s: 'dev', action: 'peopleSetDetails', email: 'tara@example.com', name: 'Tara Devi Dasi', phone: '+91 95555 44444', mail: 'tara.devi@example.com' });
  const row2 = r.ok && r.result.people.find(p => p.email === 'tara@example.com');
  t.push(['b513: an App Developer changes name, WhatsApp and email (' + JSON.stringify(row2 && { n: row2.name, p: row2.phone, m: row2.mail }) + ')',
    row2 && row2.name === 'Tara Devi Dasi' && row2.phone === '+91 95555 44444' && row2.mail === 'tara.devi@example.com', r.error]);
  const dir = await ask(practice, { s: 'dev', action: 'peopleDir' });
  t.push(['b513: the app people list carries the new number', dir.ok && dir.result.some(d => d.name === 'Tara Devi Dasi' && d.phone === '+91 95555 44444')]);
  r = await ask(practice, { s: 'dev', action: 'peopleSetDetails', email: 'tara@example.com', name: 'Tara Devi Dasi', phone: '12', mail: '' });
  t.push(['b513: a too-short number is refused', !r.ok]);
  const u2 = await ask(practice, { s: 'dev', action: 'undoLast', season: practice.SA });
  const nm2 = sqlOf(prDb)('SELECT name FROM person WHERE email = ?', 'tara@example.com')[0].name;
  t.push(['b513: ↶ takes back the name and the contact details together ("' + nm2 + '", ' + JSON.stringify(cOf()) + ')', u2.ok && nm2 === before && JSON.stringify(cOf()) === JSON.stringify(c0), u2.error]);
  let bad = 0;
  t.forEach(([n, ok, why]) => { if (!ok) bad++; console.log((ok ? '  ok  ' : '  FAIL ') + n + (ok || !why ? '' : ' — ' + why)); });
  console.log(bad ? 'names490: ' + bad + ' FAILED' : 'names490: all ' + t.length + ' passed');
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
