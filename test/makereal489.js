/* b489 (Gita, 19 Dec 2026, 9:34 PM IST): "I need a way to transform practice-only permissions to real permissions.
   Now that a batch has gone through the training, they are ready to be let into the real app." */
const path = require('path');
const ROOT = path.join(__dirname, '..');
require('child_process').execFileSync(process.execPath, [path.join(ROOT, 'server', 'build.cjs')], { stdio: 'ignore' });
(async () => {
  const quiet = console.log; console.log = () => {};
  const { DatabaseSync } = require('node:sqlite');
  const sqlOf = db => (sql, ...p) => { const st = db.prepare(sql); return /^\s*select/i.test(sql) ? st.all(...p) : (st.run(...p), []); };
  const liveDb = new DatabaseSync(':memory:'), prDb = new DatabaseSync(':memory:');
  const { makeServer } = await import(path.join(ROOT, 'server', 'src', 'core.js'));
  const LIVE = 'https://tbs-server.example.workers.dev/', PHRASE = 'read-only-copy-phrase';
  const live = makeServer({ exec: sqlOf(liveDb), timeZone: 'UTC', fetchImpl: async () => { throw new Error('offline'); },
    googleClientId: 'c', adminEmails: 'owner@example.com', practiceSecret: PHRASE });
  const toLive = async (url, init) => { if (url !== LIVE) throw new Error('offline');
    return { status: 200, text: async () => await live.request({ postData: { contents: init.body } }) }; };
  const practice = makeServer({ exec: sqlOf(prDb), timeZone: 'UTC', fetchImpl: toLive, googleClientId: 'c', adminEmails: '',
    practice: true, liveUrl: LIVE, liveSecret: PHRASE });
  console.log = quiet;
  const session = (db, tok, email) => sqlOf(db)('INSERT INTO session (token, email, exp, made) VALUES (?, ?, ?, ?)', tok, email, Date.now() + 864e5, Date.now());
  const ask = async (srv, p) => JSON.parse(await srv.request({ postData: { contents: JSON.stringify(p) } }));
  session(liveDb, 'Lown', 'owner@example.com');
  const L = p => ask(live, Object.assign({ s: 'Lown' }, p));
  const t = [];
  const SA = (await L({ action: 'getState' })).state.activeSeason;
  await L({ action: 'createRegion', season: SA, regionId: 'rg_it', whLoc: 'wh_it', name: 'Italy', currencies: 'EUR,USD' });
  await L({ action: 'createEvent', season: SA, eventId: 'ev_r', name: 'Rome', regionId: 'rg_it' });
  for (const [e, n] of [['t1@example.com', 'Tara'], ['t2@example.com', 'Tulsi'], ['t3@example.com', 'Tamal']])
    await L({ action: 'peopleAdd', email: e, name: n, role: 'S', placeId: 'ev_r', practiceOnly: true });
  await L({ action: 'peopleAdd', email: 't3@example.com', name: 'Tamal', role: 'S', placeId: 'ev_r' });   // already real too
  let list = (await L({ action: 'peopleList' })).result.people;
  const po = list.flatMap(p => p.grants.filter(g => g.practiceOnly).map(g => Object.assign({ email: p.email }, g)));
  t.push(['People offers "Let into the real app" on each Practice only role (owner)', po.length === 3 && po.every(g => g.realable)]);
  session(liveDb, 'Lt1', 't1@example.com');
  t.push(['before: the trainee is kept out of the real app', !(await ask(live, { s: 'Lt1', action: 'getState', season: SA })).ok]);
  const g1 = po.find(g => g.email === 't1@example.com');
  let r = await L({ action: 'peopleMakeReal', id: g1.id });
  t.push(['one role made real', r.ok, r.error]);
  const t1 = r.result.people.find(p => p.email === 't1@example.com');
  t.push(['…same role and place, no longer Practice only', t1 && t1.grants.length === 1 && t1.grants[0].role === 'S' && t1.grants[0].placeId === 'ev_r' && !t1.grants[0].practiceOnly]);
  t.push(['…and they can use the real app now', (await ask(live, { s: 'Lt1', action: 'getState', season: SA })).ok]);
  r = await L({ action: 'undoLast', season: SA });
  list = (await L({ action: 'peopleList' })).result.people;
  t.push(['↶ makes it Practice only again (' + (r.error || 'ok') + ')', r.ok && list.find(p => p.email === 't1@example.com').grants.every(g => g.practiceOnly)]);
  r = await L({ action: 'peopleMakeReal', all: true });
  t.push(['the whole batch at once', r.ok && !r.result.people.some(p => p.grants.some(g => g.practiceOnly)), r.error]);
  const t3 = r.result.people.find(p => p.email === 't3@example.com');
  t.push(['someone who already had the same real role keeps just one', t3 && t3.grants.length === 1]);
  r = await L({ action: 'peopleMakeReal', all: true });
  t.push(['nothing left to let in: says so', !r.ok && /no Practice only/.test(r.error)]);
  // Who may: an Event Lead at another event cannot
  await L({ action: 'createEvent', season: SA, eventId: 'ev_m', name: 'Milan', regionId: 'rg_it' });
  await L({ action: 'peopleAdd', email: 'el@example.com', name: 'Ela', role: 'EL', placeId: 'ev_m' });
  await L({ action: 'peopleAdd', email: 't9@example.com', name: 'Tim', role: 'S', placeId: 'ev_r', practiceOnly: true });
  session(liveDb, 'Lel', 'el@example.com');
  const id9 = (await L({ action: 'peopleList' })).result.people.find(p => p.email === 't9@example.com').grants[0].id;
  r = await ask(live, { s: 'Lel', action: 'peopleMakeReal', id: id9 });
  t.push(['an Event Lead elsewhere cannot let a Rome trainee in', !r.ok]);
  let bad = 0;
  t.forEach(([n, ok, why]) => { if (!ok) bad++; console.log((ok ? '  ok  ' : '  FAIL ') + n + (ok || !why ? '' : ' — ' + why)); });
  console.log(bad ? 'makereal489: ' + bad + ' FAILED' : 'makereal489: all ' + t.length + ' passed');
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
