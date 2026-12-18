/* b472 (Gita, 19 Dec 03:53 IST): "I need a Practice Only Access for a group of trainees ... practice only access
   should conform to their role and permissions." A role given on live with "Practice only" works in the
   practice space only: live never lets it in nor counts it; practice brings it over as an ordinary role. */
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
  const add = await L({ action: 'peopleAdd', email: 'trainee@example.com', name: 'Tara', role: 'S', placeId: 'ev_r', practiceOnly: true });
  t.push(['a Seller role can be given as Practice only on live', add.ok, add.error]);
  const row = (add.result.people || []).find(p => p.email === 'trainee@example.com');
  t.push(['…and People shows it, marked Practice only', !!row && row.grants.some(g => g.practiceOnly && g.role === 'S')]);
  session(liveDb, 'Ltr', 'trainee@example.com');
  const lv = await ask(live, { s: 'Ltr', action: 'getState', season: SA });
  t.push(['the live app does not let the trainee in', !lv.ok]);
  const lme = await L({ action: 'me' });
  t.push(['live does not count the trainee anywhere (no Seller at Rome for the Event Lead list)', !JSON.stringify((await L({ action: 'stockReqPeople', location: 'ev_r' })).result || []).includes('trainee')]);
  // Practice: the copy brings the role over as an ordinary one; the trainee comes in as a Seller at Rome.
  session(prDb, 'Pown', 'owner@example.com'); session(prDb, 'Ptr', 'trainee@example.com');
  await ask(practice, { s: 'Pown', action: 'getState', season: SA });
  const pme = await ask(practice, { s: 'Ptr', action: 'me' });
  t.push(['in practice the trainee comes in', pme.ok, pme.error]);
  t.push(['…as a Seller at Rome, the role they were given', pme.ok && (pme.result.grants || []).some(g => g.role === 'S' && g.placeId === 'ev_r')]);
  const pst = await ask(practice, { s: 'Ptr', action: 'getState', season: SA });
  t.push(['…and works as a seller (role and permissions of a Seller)', pst.ok && pst.state.role === 'seller', pst.error]);
  const sell = await ask(practice, { s: 'Ptr', action: 'setStockBulk', season: SA, location: 'wh_it', items: [{ bookId: 'sr_en', qty: 5 }], override: true });
  t.push(['…a Seller cannot set warehouse stock in practice either', !sell.ok]);
  // A normal role on live is unchanged.
  await L({ action: 'peopleAdd', email: 'rita@example.com', name: 'Rita', role: 'RL', placeId: 'rg_it' });
  session(liveDb, 'Lrita', 'rita@example.com');
  t.push(['an ordinary role still works on live', (await ask(live, { s: 'Lrita', action: 'getState', season: SA })).ok]);
  // Removing the practice-only role on live works.
  const gid = row.grants.find(g => g.practiceOnly).id;
  const rm = await L({ action: 'peopleRemove', id: gid });
  t.push(['the practice-only role can be removed on live', rm.ok && !(rm.result.people || []).some(p => p.email === 'trainee@example.com'), rm.error]);
  let bad = 0;
  t.forEach(([n, ok, why]) => { if (!ok) bad++; console.log((ok ? '  ok  ' : '  FAIL ') + n + (ok || !why ? '' : ' — ' + why)); });
  console.log(bad ? 'practiceonly472: ' + bad + ' FAILED' : 'practiceonly472: all ' + t.length + ' passed');
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
