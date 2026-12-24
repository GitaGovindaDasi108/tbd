/* The practice space (b231): a second server, the same code, with its own
   database, filled with a copy of the live records and people. Nothing done
   there reaches the live app; it never touches the spreadsheets; the live
   server only lets it READ, with its own phrase. Both servers run here, in
   one process, the practice one reaching the live one as it would on the web. */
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
  let liveCalls = 0; const liveActs = [];
  const toLive = async (url, init) => {
    if (url !== LIVE) throw new Error('offline');
    liveCalls++; liveActs.push(JSON.parse(init.body).action);
    const text = await live.request({ postData: { contents: init.body } });
    return { status: 200, text: async () => text };
  };
  const practice = makeServer({ exec: sqlOf(prDb), timeZone: 'UTC', fetchImpl: toLive, googleClientId: 'c', adminEmails: '',
    practice: true, liveUrl: LIVE, liveSecret: PHRASE });
  console.log = quiet;
  const session = (db, tok, email) => sqlOf(db)('INSERT INTO session (token, email, exp, made) VALUES (?, ?, ?, ?)', tok, email, Date.now() + 864e5, Date.now());
  const ask = async (srv, p) => JSON.parse(await srv.request({ postData: { contents: JSON.stringify(p) } }));
  session(liveDb, 'Lown', 'owner@example.com');
  const L = p => ask(live, Object.assign({ s: 'Lown' }, p));
  const t = [];

  // The live app: a season, a region, a sale; a Regional Lead.
  const SA = (await L({ action: 'getState' })).state.activeSeason;
  await L({ action: 'createRegion', season: SA, regionId: 'rg_it', whLoc: 'wh_it', name: 'Italy', currencies: 'EUR,USD' });
  await L({ action: 'setStockBulk', season: SA, location: 'wh_it', items: [{ bookId: 'sr_en', qty: 5 }], override: true });
  await L({ action: 'sell', season: SA, saleId: 'LIVE1', location: 'wh_it', bookId: 'sr_en', legs: [{ type: 'Cash', cur: 'EUR', amt: 35 }] });
  await L({ action: 'peopleAdd', email: 'rita@example.com', name: 'Rita', role: 'RL', placeId: 'rg_it' });

  // The first request to the practice server copies the live app.
  session(prDb, 'Pown', 'owner@example.com'); session(prDb, 'Prita', 'rita@example.com');
  const P = p => ask(practice, Object.assign({ s: 'Pown' }, p));
  let st = (await P({ action: 'getState', season: SA })).state;
  t.push(['the practice space starts as a copy of the live app (Italy, its sale)', !!st && st.regions.some(r => r.regionId === 'rg_it') && st.sales.some(x => x.saleId === 'LIVE1')]);
  t.push(['…with the live people and roles: the owner is Universal there too (from live)', !!st && st.role === 'admin']);
  /* b332: the practice space is for those the LIVE Permissions give it. */
  const rita0 = await ask(practice, { s: 'Prita', action: 'getState', season: SA });
  // b488 (Gita, 19 Dec 21:17 IST): "All permissions should have access to the practice space."
  t.push(['b488: a Regional Lead comes into practice with no tick needed', rita0.ok]);
  t.push(['b488: live shows Rita the Practice Space link', (await ask(live, { s: 'Lown', action: 'me' })).result.practiceOk === true
    && (session(liveDb, 'Lrita', 'rita@example.com'), (await ask(live, { s: 'Lrita', action: 'me' })).result.practiceOk === true)]);
  const pg = (await L({ action: 'permGet' })).result;
  t.push(['b332: Permissions has the row, Universal only as standard', pg.caps.some(c => c.key === 'use_the_practice_space' && c.def === 'nnnnnnnnnyn')]);
  await L({ action: 'permSet', table: { use_the_practice_space: { RL: 'y' } }, people: {} });
  const rita = await ask(practice, { s: 'Prita', action: 'me' });
  t.push(['b332: ticked for Regional Leads on live, Rita comes into practice at once', rita.ok]);
  // b488 (Gita, 19 Dec 21:19 IST): "App developer still needs the practice space where they are testing features. Everyone else's practice space should be like the trainee space."
  t.push(['b488: in practice a Regional Lead sees only what is live (trainee)', rita.ok && rita.result.trainee === true]);
  t.push(['b488: …the owner (an App Developer) keeps the testing space', (await P({ action: 'me' })).result.trainee === false]);
  t.push(['…and Rita is Regional Lead for Italy there too', rita.ok && (rita.result.grants || []).some(g => g.role === 'RL' && g.placeId === 'rg_it')]);
  t.push(['b332: …and live now shows her the Practice Space link', (await ask(live, { s: 'Lrita', action: 'me' })).result.practiceOk === true]);
  // Practice's own Permissions show live's answer for that row and cannot change it.
  const ppg = (await P({ action: 'permGet' })).result;
  t.push(['b332: practice Permissions show the live answer for the practice row', ppg.practice === true && ppg.table.use_the_practice_space && ppg.table.use_the_practice_space.RL === 'y']);
  await P({ action: 'permSet', table: { use_the_practice_space: { RL: 'n' } }, people: { 'rita@example.com': { use_the_practice_space: 'n' } } });
  t.push(['b332: changing that row in practice does nothing', (await ask(practice, { s: 'Prita', action: 'me' })).ok]);
  // A person's own "no" on live wins over their role.
  await L({ action: 'permSet', table: { use_the_practice_space: { RL: 'y' } }, people: { 'rita@example.com': { use_the_practice_space: 'n' } } });
  await P({ action: 'permGet' });     // a "no" reaches practice within a minute; this asks live at once
  t.push(['b488: a "no" by name on live no longer keeps a role out', (await ask(practice, { s: 'Prita', action: 'getState', season: SA })).ok]);
  await L({ action: 'permSet', table: { use_the_practice_space: { RL: 'y' } }, people: {} });
  t.push(['practiceInfo says it is practice, and when it was copied', (await ask(practice, { action: 'practiceInfo' })).result.copiedAt > 0
    && (await ask(live, { action: 'practiceInfo' })).result.practice === false]);

  // Practising changes nothing on live.
  await P({ action: 'sell', season: SA, saleId: 'PRAC1', location: 'wh_it', bookId: 'sr_en', legs: [{ type: 'Cash', cur: 'EUR', amt: 35 }] });
  await P({ action: 'createRegion', season: SA, regionId: 'rg_x', whLoc: 'wh_x', name: 'Pretendland', currencies: 'EUR,USD' });
  const lv = (await L({ action: 'getState', season: SA })).state;
  t.push(['a sale and a region made in practice are not on live', !lv.sales.some(x => x.saleId === 'PRAC1') && !lv.regions.some(r => r.regionId === 'rg_x')]);
  t.push(['…and are in practice', (await P({ action: 'getState', season: SA })).state.sales.some(x => x.saleId === 'PRAC1')]);
  const calls = liveCalls;
  await P({ action: 'getState', season: SA });
  t.push(['after the first copy, practice does not keep asking live', liveCalls === calls]);

  // Never the spreadsheets.
  const sh = await P({ action: 'syncSheets', season: SA });
  t.push(['the practice space refuses to build spreadsheets', !sh.ok && /does not build spreadsheets/.test(sh.error)]);

  // Starting over: Universal only, back to a fresh copy.
  t.push(['a Regional Lead cannot start practice over', !(await ask(practice, { s: 'Prita', action: 'practiceReset' })).ok]);
  await L({ action: 'sell', season: SA, saleId: 'LIVE2', location: 'wh_it', bookId: 'sr_en', legs: [{ type: 'Card', cur: 'EUR', amt: 35 }] });
  const bnw = await P({ action: 'buildNoteSave', isNew: true, id: 'bn_keep', text: 'Keep me through a start-over' });
  // b572 (Gita, 24 Dec): the To Do and the bell start over from live too.
  const pref = (f, key, value) => f({ action: 'setMyPref', key, value });
  await pref(L, 'myTodo', [{ id: 'lt', subj: 'Live to do', desc: '', ts: '' }]);
  await pref(L, 'pendExp', [{ id: 'lp', desc: 'Shipping: live batch', ts: '2026-12-20T00:00:00Z' }]);
  await pref(P, 'myTodo', [{ id: 'pt', subj: 'Practice to do', desc: '', ts: '' }]);
  await pref(P, 'pendExp', [{ id: 'pp', desc: 'Printing: practice only', ts: '2026-12-22T00:00:00Z' }]);
  await pref(P, 'lowOff', { sr_en: 'rev' });
  await pref(P, 'curShow', 2);
  await pref(P, 'mail', 'all');
  const rs = await P({ action: 'practiceReset' });
  const pp = (await P({ action: 'me' })).result.prefs, pn = (await P({ action: 'notices' })).result.items;
  t.push(['b572: after a start-over the own To Dos are live\'s', pp.myTodo.length === 1 && pp.myTodo[0].id === 'lt']);
  t.push(['b572: …the Pending Expenses too, in the bell as well', pp.pendExp.length === 1 && pp.pendExp[0].id === 'lp'
    && pn.filter(n => n.kind === 'pexp').map(n => n.id).join() === 'lp']);
  t.push(['b572: …a low stock alert dismissed only in practice is back', !pp.lowOff]);
  t.push(['b572: …other settings of theirs in practice stay', pp.curShow === 2 && pp.mail === 'all']);
  t.push(['b572: …and no one\'s "already told" list is brought from live', !sqlOf(prDb)("SELECT k FROM prop WHERE k LIKE 'mailSeen:%' OR k LIKE 'pushSeen:%'").length]);
  liveActs.length = 0; await P({ action: 'ping' });
  t.push(['b572: …so the start-over itself emails nothing', liveActs.indexOf('practiceMail') < 0]);
  const at0 = sqlOf(prDb)("SELECT at FROM pref WHERE key = 'pendExp'")[0].at; await new Promise(r => setTimeout(r, 5));
  await P({ action: 'practiceReset' });
  t.push(['b572: …starting over again writes none of them (nothing changed)', sqlOf(prDb)("SELECT at FROM pref WHERE key = 'pendExp'")[0].at === at0]);
  const solo = await P({ action: 'soloCopy' });
  t.push(['b572: …and the list of everyone\'s To Dos is not put in a Solo copy', solo.ok && !('todoPrefs' in solo.result) && !('todoPrefs' in solo.result.people)]);
  const bnl = (await P({ action: 'buildNotes' })).result || [];
  t.push(['b510: starting practice over keeps the Build Notes', bnw.ok && bnl.some(n => n.id === 'bn_keep' && /Keep me/.test(n.text))]);
  st = (await P({ action: 'getState', season: SA })).state;
  t.push(['Universal starts it over: practice\'s own sale and region are gone, live\'s new sale is there',
    rs.ok && !st.sales.some(x => x.saleId === 'PRAC1') && !st.regions.some(r => r.regionId === 'rg_x') && st.sales.some(x => x.saleId === 'LIVE2')]);
  t.push(['…and the owner is still signed in there', (await P({ action: 'me' })).ok]);
  t.push(['the live app has no "start over"', !(await L({ action: 'practiceReset' })).ok]);

  // The live server only lets the right phrase read a copy.
  t.push(['without the phrase, live refuses to hand over a copy', !(await ask(live, { action: 'practiceExport', secret: 'wrong' })).ok
    && !(await ask(live, { action: 'practiceExport' })).ok]);
  const noPhrase = makeServer({ exec: sqlOf(new DatabaseSync(':memory:')), timeZone: 'UTC', fetchImpl: toLive, googleClientId: 'c', adminEmails: 'o@x' });
  t.push(['a live server with no PRACTICE_SECRET hands a copy to no one', !(await ask(noPhrase, { action: 'practiceExport', secret: '' })).ok]);
  const ex = await ask(live, { action: 'practiceExport', secret: PHRASE });
  t.push(['the copy carries no spreadsheet bookkeeping (nothing to redraw, no claim)', ex.ok && !('dirtyLocs' in ex.result.props) && !('cfInFlight' in ex.result.props)]);

  /* Finance's launch (b274): Universal brings practice's wording and Finance
     settings to live; practice's expenses stay there. */
  await P({ action: 'saveLabel', key: 'Panel: Finance › Overview', text: 'Laksmi Overview' });
  await P({ action: 'expRulesSet', rules: {} }).catch(() => {});
  await P({ action: 'placeMetaSet', kind: 'regions', id: 'rg_it', from: '2026-10-08', to: '2026-11-08' });
  const out = await P({ action: 'finCarryOut' });
  t.push(['b274: practice hands Universal its wording and settings', out.ok && out.result.labels.some(l => l.text === 'Laksmi Overview') && !!out.result.props.placeDates]);
  t.push(['b274: …but not to a Regional Lead', !(await ask(practice, { s: 'Prita', action: 'finCarryOut' })).ok]);
  t.push(['b274: live does not hand out its own (that is practice\'s side)', !(await L({ action: 'finCarryOut' })).ok]);
  const inn = await L({ action: 'finCarryIn', labels: out.result.labels, props: out.result.props });
  const lst = (await L({ action: 'getState', season: SA })).state;
  t.push(['b274: live takes them: the wording is live\'s now', inn.ok && inn.result.words >= 1 && lst.labels['Panel: Finance › Overview'] === 'Laksmi Overview']);
  const lm = await L({ action: 'placeMetaGet' });
  t.push(['b274: …and Italy\'s dates', lm.ok && (lm.result.regions || []).some(r => r.id === 'rg_it' && r.from === '2026-10-08')]);
  t.push(['b274: practice cannot be written to this way', !(await P({ action: 'finCarryIn', labels: [], props: {} })).ok]);
  t.push(['b274: expenses work on the live app now', (await L({ action: 'expOptions' })).ok]);

  /* b288: wording changed in both places is hers to choose; one side alone wins. */
  await L({ action: 'saveLabel', key: 'Panel: X › Both', text: 'Live old' });
  await L({ action: 'saveLabel', key: 'Panel: X › LiveOnly', text: 'Same' });
  await L({ action: 'saveLabel', key: 'Panel: X › PracOnly', text: 'Same' });
  t.push(['b288: starting practice over remembers live\'s wording as it was', (await P({ action: 'practiceReset' })).ok && (await P({ action: 'finCarryOut' })).result.base['Panel: X › Both'] === 'Live old']);
  await P({ action: 'saveLabel', key: 'Panel: X › Both', text: 'Practice new' });
  await L({ action: 'saveLabel', key: 'Panel: X › Both', text: 'Live new' });
  await L({ action: 'saveLabel', key: 'Panel: X › LiveOnly', text: 'Live edit' });
  await P({ action: 'saveLabel', key: 'Panel: X › PracOnly', text: 'Practice edit' });
  const o2 = (await P({ action: 'finCarryOut' })).result;
  const plan = await L({ action: 'finCarryIn', labels: o2.labels, props: o2.props, base: o2.base, plan: true });
  t.push(['b288: the plan: one changed in both (both versions shown), practice-only comes over, live-only stays',
    plan.ok && plan.result.both.length === 1 && plan.result.both[0].practice === 'Practice new' && plan.result.both[0].live === 'Live new' && plan.result.take === 1 && plan.result.keep === 1]);
  t.push(['b288: …nothing written until she has chosen', !(await L({ action: 'finCarryIn', labels: o2.labels, props: o2.props, base: o2.base, choices: {} })).ok]);
  const go = await L({ action: 'finCarryIn', labels: o2.labels, props: o2.props, base: o2.base, choices: { 'Panel: X › Both': 'live' } });
  const lab = (await L({ action: 'getState', season: SA })).state.labels;
  t.push(['b288: her choice (live\'s) kept, practice-only brought over, live-only untouched',
    go.ok && lab['Panel: X › Both'] === 'Live new' && lab['Panel: X › PracOnly'] === 'Practice edit' && lab['Panel: X › LiveOnly'] === 'Live edit']);
  // Edit Finance-Only Locations (b288): practice only.
  const fpa = await P({ action: 'finPlaceAdd', name: 'Airport', parent: '' });
  t.push(['b288: a Finance-only place can be renamed in practice', fpa.ok && (await P({ action: 'finPlaceEdit', id: fpa.result.id, name: 'Airport store' })).ok]);
  t.push(['b288: …and removed when nothing is recorded there', (await P({ action: 'finPlaceEdit', id: fpa.result.id, remove: true })).ok]);
  // Live since b295: the live app answers it (an unknown place is refused for that reason, not for being live).
  const lfe = await L({ action: 'finPlaceEdit', id: 'fp_x', name: 'y' });
  t.push(['b295: on the live app too', !lfe.ok && /no Finance-only place/.test(lfe.error || '')]);

  let bad = 0;
  t.forEach(([n, okk]) => { if (!okk) bad++; console.log((okk ? 'PASS' : 'FAIL'), n); });
  if (bad) process.exitCode = 1;
})().catch(e => { console.error(e); process.exit(1); });
