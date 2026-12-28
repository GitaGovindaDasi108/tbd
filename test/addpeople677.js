/* node test/addpeople677.js   (real server code)
   b677 (Gita, 28 Dec 2026): "Please allow me to add people to the app without roles, also please allow me to batch add people
   to app"; "if I have phone numbers, please auto-fill that in their profiles"; the welcome page. Made-up people. */
const path = require('path'), ROOT = path.join(__dirname, '..');
require('child_process').execFileSync(process.execPath, [path.join(ROOT, 'server', 'build.cjs')], { stdio: 'ignore' });
(async () => {
  const quiet = console.log; console.log = () => {};
  const { DatabaseSync } = require('node:sqlite'), { makeServer } = await import(path.join(ROOT, 'server', 'src', 'core.js'));
  let writes = 0;
  const boot = practice => { const db = new DatabaseSync(':memory:');
    const sql = (s, ...p) => { const st = db.prepare(s); if (/^\s*select/i.test(s)) return st.all(...p); writes += Number(st.run(...p).changes) || 0; return []; };
    const srv = makeServer({ exec: sql, timeZone: 'UTC', practice, fetchImpl: async () => { throw new Error('offline'); }, googleClientId: 'c', adminEmails: 'owner@example.com' });
    const session = (tok, email) => sql('INSERT INTO session (token, email, exp, made) VALUES (?, ?, ?, ?)', tok, email, Date.now() + 864e5, Date.now());
    session('own', 'owner@example.com');
    return { sql, session, srv, ask: async (s, p) => JSON.parse(await srv.request({ postData: { contents: JSON.stringify(Object.assign({ s }, p)) } })) }; };
  const { sql, session, srv, ask } = boot(true), O = p => ask('own', p), t = [], ck = (n, ok, why) => t.push([n + (ok ? '' : ' ' + JSON.stringify(why)), !!ok]);
  console.log = quiet;
  const SA = (await O({ action: 'getState' })).state.activeSeason, U = a => O({ action: a, season: SA });
  await O({ action: 'createRegion', season: SA, regionId: 'rg_it', whLoc: 'wh_it', name: 'Italy', currencies: 'EUR,USD' });
  await O({ action: 'createEvent', season: SA, eventId: 'ev_r', name: 'Rome', regionId: 'rg_it' });
  const L = async (s = 'own') => (await ask(s, { action: 'peopleList' })).result.people, one = async (e, s) => (await L(s)).find(p => p.email === e + '@x.com');
  const add = (people, s = 'own') => ask(s, { action: 'peopleAddMany', season: SA, people });

  await O({ action: 'peopleSetDetails', email: 'owner@example.com', name: 'Gita', phone: '+91 9000000001' });
  let r = await O({ action: 'peopleAdd', season: SA, email: 'Nila@x.com', name: 'Nila', phone: '+91 9555500001' }), p = await one('nila');
  ck('added with no role, the phone on their Profile', r.ok && p && p.grants.length === 1 && p.grants[0].noRole && p.grants[0].removable && p.phone === '+91 9555500001', [r.error, p]);
  session('nila', 'nila@x.com');
  r = await ask('nila', { action: 'me' });
  ck('they can sign in: who they are, no roles, and the App Developer to ask', r.ok && r.result.noRole && !r.result.grants.length && r.result.devContact.name === 'Gita' && r.result.devContact.whatsapp === '+91 9000000001', r);
  const src = require('fs').readFileSync(path.join(ROOT, 'server/src/core.js'), 'utf8') + require('fs').readFileSync(path.join(ROOT, 'Code.gs'), 'utf8');
  const acts = [...new Set([...src.matchAll(/action\s*===?\s*'([A-Za-z]+)'|case '([A-Za-z]+)'/g)].map(m => m[1] || m[2]).concat(['expOptions', 'expMine', 'finOverview', 'getState', 'noteFileGet', 'peopleDir', 'cashState', 'fxOn']))]
    .filter(a => !/^(me|setMyName|ping|signIn|signOut|practiceInfo|payInfo|relay|report.*|mailTake|poSheetFeed|poFeedGet|poSheetSync|practice.*|readOnly|read|mailFromPractice)$/.test(a));
  const open = []; for (const a of acts) { const q = await ask('nila', { action: a, season: SA }); if (q.ok) open.push(a); }
  ck(`every other request (${acts.length} tried) is refused`, acts.length > 100 && !open.length, open);
  r = await ask('nila', { action: 'getState' }); ck('…with the welcome page, not a sign-in', !r.ok && r.noAccess && r.me.noRole && !r.state, r);
  const dir = (await O({ action: 'peopleDir' })).result;
  ck('not offered for delegating (they cannot see it), nor in View as', !dir.some(x => x.email === 'nila@x.com') && !(await O({ action: 'viewAsList' })).result.people.some(x => x.email === 'nila@x.com'));
  ck('no spreadsheet access', !JSON.stringify((srv.bridge({ action: 'reportState' }) || {})).includes('nila'));

  r = await U('undoLast'); ck('\u21b6 takes them out, phone and all', r.ok && !(await one('nila')) && !sql("SELECT * FROM pref WHERE email = 'nila@x.com'").length, r);
  r = await U('redoLast'); p = await one('nila'); ck('\u21b7 puts them back', r.ok && p && p.phone === '+91 9555500001', r);
  r = await O({ action: 'peopleEdit', season: SA, email: 'nila@x.com', roles: [{ id: 'gN_nila@x.com', role: 'S', placeId: 'ev_r' }] }); p = await one('nila');
  ck('\u270e gives a role: No role yet goes', r.ok && p.grants.length === 1 && p.grants[0].role === 'S', [r.error, p]);
  r = await ask('nila', { action: 'getState' }); ck('\u2026and the app opens for them, still signed in', r.ok && r.state, r.error);
  await U('undoLast'); p = await one('nila'); ck('\u21b6: no role yet again', p.grants[0].noRole && p.grants.length === 1, p);

  r = await add([{ email: 'a1@x.com', name: 'Asha', role: 'S', placeId: 'ev_r', phone: '+91 9555500002' }, { email: 'a2@x.com', name: 'Bina' }, { email: 'a3@x.com', name: 'Chitra', role: 'RL', placeId: 'rg_it' }]);
  ck('three at once: a role, none, a role', r.ok && (await one('a1')).grants[0].role === 'S' && (await one('a1')).phone && (await one('a2')).grants[0].noRole && (await one('a3')).grants[0].role === 'RL', r.error);
  await U('undoLast'); ck('one \u21b6 takes back all three', !(await one('a1')) && !(await one('a2')) && !(await one('a3')));
  await U('redoLast');
  const n = (await L()).length;
  for (const [why, x] of [['a bad address', { email: 'zed' }], ['no country code', { email: 'z@x.com', phone: '9555500009' }], ['no place', { email: 'z@x.com', role: 'S' }], ['already in', { email: 'a2@x.com' }], ['the same role there', { email: 'a1@x.com', role: 'S', placeId: 'ev_r' }], ['twice', { email: 'ok1@x.com' }]]) {
    r = await add([{ email: 'ok1@x.com' }, x]); ck('one line wrong (' + why + '): nobody is added, and it says who', !r.ok && /: /.test(r.error) && (await L()).length === n, r); }
  r = await add([{ email: 'a2@x.com', name: 'Other', phone: '+91 9555500007' }]); p = await one('a2'); ck('a number for someone already in goes on their Profile; the name stays', r.ok && p.phone === '+91 9555500007' && p.name === 'Bina', [r.error, p]);
  r = await add([{ email: 'a2@x.com', role: 'S', placeId: 'ev_r', phone: '+91 9999999999' }]); p = await one('a2'); ck('their own number is never changed', r.ok && p.phone === '+91 9555500007' && p.grants[0].role === 'S', [r.error, p]);

  session('lead', 'a3@x.com');
  r = await add([{ email: 'b1@x.com', name: 'Devi' }], 'lead'); ck('a Regional Lead can add someone too, and sees them', r.ok && !!(await one('b1', 'lead')), r.error);
  ck('\u2026but not those others added', !(await one('nila', 'lead')));
  r = await add([{ email: 'b2@x.com' }, { email: 'b3@x.com', role: 'U' }], 'lead'); ck('\u2026nor give what they may not', !r.ok && !(await one('b2')), r);
  r = await ask('lead', { action: 'peopleRemove', id: 'gN_nila@x.com' }); ck('\u2026nor remove them', !r.ok && !!(await one('nila')));
  session('sel', 'a1@x.com'); r = await add([{ email: 'c1@x.com' }], 'sel'); ck('a Seller cannot add people', !r.ok);
  r = await O({ action: 'peopleRemove', id: 'gN_nila@x.com' }); ck('removed: signed out at once', r.ok && !(await one('nila')) && (await ask('nila', { action: 'me' })).signIn);
  writes = 0; await add(Array.from({ length: 20 }, (_, i) => ({ email: `w${i}@x.com`, name: 'W' + i, phone: '+91 95666000' + (10 + i) })));
  ck('20 people with phones: ' + writes + ' rows written', writes <= 80);

  const live = boot(false); r = await live.ask('own', { action: 'peopleAddMany', people: [{ email: 'q@x.com' }] }); const r2 = await live.ask('own', { action: 'peopleAdd', email: 'q@x.com' });
  ck('live is as before for now', !r.ok && !r2.ok && !(await live.ask('own', { action: 'peopleList' })).result.addFree, [r, r2]);
  t.forEach(([a, ok]) => console.log((ok ? 'PASS ' : 'FAIL ') + a)); const bad = t.filter(x => !x[1]).length;
  console.log(bad ? bad + ' failed' : 'all ' + t.length + ' passed'); process.exit(bad ? 1 : 0);
})().catch(e => { console.error('STOPPED', e); process.exit(1); });
