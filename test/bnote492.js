/* b492 (Gita, 20 Dec 9:34 IST): Build Notes. App Developers only; one row per change; undoable;
   an App Improvement goes in once; practice only for now; the read-only key reads them. */
const path = require('path');
const ROOT = path.join(__dirname, '..');
require('child_process').execFileSync(process.execPath, [path.join(ROOT, 'server', 'build.cjs')], { stdio: 'ignore' });

(async () => {
  const quiet = console.log; console.log = () => {};
  const { DatabaseSync } = require('node:sqlite');
  const { makeServer } = await import(path.join(ROOT, 'server', 'src', 'core.js'));
  const pair = await crypto.subtle.generateKey({ name: 'RSASSA-PKCS1-v1_5', modulusLength: 2048,
    publicExponent: new Uint8Array([1, 0, 1]), hash: 'SHA-256' }, true, ['sign', 'verify']);
  const pub = Object.assign(await crypto.subtle.exportKey('jwk', pair.publicKey), { kid: 'k1', alg: 'RS256', use: 'sig' });
  const b64 = x => Buffer.from(typeof x === 'string' ? x : JSON.stringify(x)).toString('base64url');
  async function token(email, name) {
    const head = b64({ alg: 'RS256', kid: 'k1', typ: 'JWT' });
    const body = b64({ iss: 'https://accounts.google.com', aud: 'client-123', email, name, email_verified: true, exp: Math.floor(Date.now() / 1000) + 3600 });
    const sig = await crypto.subtle.sign('RSASSA-PKCS1-v1_5', pair.privateKey, new TextEncoder().encode(head + '.' + body));
    return head + '.' + body + '.' + Buffer.from(sig).toString('base64url');
  }
  const fetchImpl = async url => {
    if (/oauth2\/v3\/certs/.test(url)) return { ok: true, status: 200, json: async () => ({ keys: [pub] }) };
    if (/open\.er-api/.test(url)) return { ok: true, status: 200, text: async () => JSON.stringify({ rates: { USD: 1, INR: 80, PLN: 4 }, time_last_update_utc: 'today' }) };
    throw new Error('offline');
  };
  async function server(practice) {
    const db = new DatabaseSync(':memory:'); const box = { writes: 0 };
    const exec = (sql, ...p) => { const st = db.prepare(sql); if (/^\s*select/i.test(sql)) return st.all(...p); const r = st.run(...p); box.writes += Number(r.changes) || 0; return []; };
    const srv = makeServer({ exec, timeZone: 'UTC', fetchImpl, googleClientId: 'client-123', adminEmails: 'owner@example.com', reportSecret: 'sh', practice, readKey: 'r'.repeat(30) });
    await srv.warm();
    box.ask = async p => JSON.parse(await srv.request({ postData: { contents: JSON.stringify(p) } }));
    box.session = async (email, name) => (await box.ask({ action: 'signIn', idToken: await token(email, name) })).result.session;
    return box;
  }
  const t = [];
  const P = await server(true);
  const owner = await P.session('owner@example.com', 'Gita Govinda');
  const O = p => P.ask(Object.assign({ s: owner }, p));
  await O({ action: 'saveSeason', name: 'Europe Tour' });
  const SA = (await O({ action: 'getState' })).state.activeSeason;
  await O({ action: 'createRegion', regionId: 'rg_it', whLoc: 'wh_it', name: 'Italy', currencies: 'EUR,USD', season: SA });
  await O({ action: 'createEvent', eventId: 'ev_rome', name: 'Rome Festival', regionId: 'rg_it', season: SA });
  await O({ action: 'peopleAdd', email: 'dev@example.com', name: 'Dev', role: 'AD', placeId: '' });
  await O({ action: 'peopleAdd', email: 'uni@example.com', name: 'Uma', role: 'U', placeId: '' });
  await O({ action: 'peopleAdd', email: 'sam@example.com', name: 'Sam', role: 'S', placeId: 'ev_rome' });
  const dev = await P.session('dev@example.com', 'Dev'), uni = await P.session('uni@example.com', 'Uma'), sam = await P.session('sam@example.com', 'Sam');
  const D = p => P.ask(Object.assign({ s: dev, season: SA }, p));
  const U = p => P.ask(Object.assign({ s: uni, season: SA }, p));
  const S = p => P.ask(Object.assign({ s: sam, season: SA }, p));
  let r = await O({ action: 'buildNoteSave', isNew: true, id: 'bn1', text: 'Make the bell louder [📎n_abc12345]', season: SA });
  t.push(['the owner adds a note', r.ok && r.result === 'bn1']);
  r = await D({ action: 'buildNoteSave', isNew: true, id: 'bn2', text: 'Fix the Rome total' });
  t.push(['an App Developer adds a note', r.ok]);
  let list = (await D({ action: 'buildNotes' })).result || [];
  t.push(['App Developers see every App Developer’s notes', list.length === 2 && list.some(n => n.id === 'bn1' && n.by === 'Gita Govinda')]);
  t.push(['Universal (not an App Developer) cannot read them', !(await U({ action: 'buildNotes' })).ok]);
  t.push(['…nor add one', !(await U({ action: 'buildNoteSave', isNew: true, id: 'bnx', text: 'x' })).ok]);
  t.push(['a seller cannot read them', !(await S({ action: 'buildNotes' })).ok]);
  t.push(['…nor add one', !(await S({ action: 'buildNoteSave', isNew: true, id: 'bny', text: 'x' })).ok]);
  t.push(['an empty note is refused', !(await D({ action: 'buildNoteSave', isNew: true, id: 'bn3', text: '  ' })).ok]);
  // one row per change (plus the Activity Log line)
  let w = P.writes; r = await D({ action: 'buildNoteSave', id: 'bn2', text: 'Fix the Rome total in EUR' });
  const wEdit = P.writes - w;
  w = P.writes; await D({ action: 'buildNoteSave', id: 'bn2', text: 'Fix the Rome total in EUR' });
  const wSame = P.writes - w;
  // every save also notes its own id and the app's revision (2 rows); the note itself is 1 row, its log line 1
  t.push(['an edit writes its one row and its log line (' + wEdit + ' vs ' + wSame + ' for no change)', r.ok && wEdit <= 4 && wEdit > wSame]);
  t.push(['saving it unchanged writes no note row and no log line (' + wSame + ')', wSame <= 2]);
  r = await D({ action: 'buildNoteSave', id: 'bn2', status: 'built' });
  list = (await D({ action: 'buildNotes' })).result || [];
  t.push(['marked built', r.ok && list.find(n => n.id === 'bn2').status === 'built' && list.find(n => n.id === 'bn2').doneBy === 'Dev']);
  await D({ action: 'buildNoteSave', id: 'bn2', status: 'deleted' });
  list = (await D({ action: 'buildNotes' })).result || [];
  t.push(['deleted is kept, so it can be put back', list.find(n => n.id === 'bn2').status === 'deleted']);
  r = await D({ action: 'undoLast' });
  list = (await D({ action: 'buildNotes' })).result || [];
  t.push(['↶ takes the delete back (' + ((r.result || {}).text || r.error) + ')', r.ok && list.find(n => n.id === 'bn2').status === 'built']);
  r = await D({ action: 'redoLast' });
  list = (await D({ action: 'buildNotes' })).result || [];
  t.push(['↷ does it again', r.ok && list.find(n => n.id === 'bn2').status === 'deleted']);
  const act = ((await O({ action: 'activity' })).result || []);
  const acts = (Array.isArray(act) ? act : (act.list || act.items || [])).map(a => a.text || '').join('\n');
  t.push(['the Activity Log says what was done, not the note’s words', /Added a build note/.test(acts) && /Marked a build note built/.test(acts) && !/Rome total/.test(acts)]);
  // an App Improvement, straight in, once
  await S({ action: 'supportRequest', id: 'au1', cat: 'upg', subject: 'Bigger buttons', text: 'Hard to press', solution: 'Make them bigger' });
  r = await O({ action: 'buildNoteSave', isNew: true, id: 'bn4', text: 'App Improvement from Sam:\nBigger buttons', src: 'au1', srcBy: 'Sam' });
  t.push(['an App Improvement goes in', r.ok && r.result === 'bn4']);
  r = await O({ action: 'buildNoteSave', isNew: true, id: 'bn5', text: 'App Improvement from Sam:\nBigger buttons', src: 'au1', srcBy: 'Sam' });
  list = (await O({ action: 'buildNotes' })).result || [];
  t.push(['…only once', r.ok && r.result === 'bn4' && !list.some(n => n.id === 'bn5')]);
  t.push(['…saying whose it was', list.find(n => n.id === 'bn4').srcBy === 'Sam']);
  // the read-only key
  r = await P.ask({ action: 'readOnly', key: 'r'.repeat(30), what: 'buildnotes' });
  t.push(['the read-only key reads the notes', r.ok && r.result.length === 3]);
  await O({ action: 'noteFilePut', id: 'n_abc12345', name: 'shot.png', mime: 'image/png', data: 'iVBORw0KGgo=' });
  await O({ action: 'noteFilePut', id: 'n_zzz12345', name: 'other.png', mime: 'image/png', data: 'iVBORw0KGgo=' });
  r = await P.ask({ action: 'readOnly', key: 'r'.repeat(30), what: 'file', id: 'n_abc12345' });
  t.push(['…and a screenshot named in a note', r.ok && r.result.name === 'shot.png']);
  r = await P.ask({ action: 'readOnly', key: 'r'.repeat(30), what: 'file', id: 'n_zzz12345' });
  t.push(['…but no other file', !r.ok]);
  // live: not yet
  const L = await server(false);
  /* b515: a build's notes move to Built by themselves, once; one put back by hand stays put. */
  const P5 = await server(true), o5 = await P5.session('owner@example.com', 'Gita Govinda'), D5 = p => P5.ask(Object.assign({ s: o5 }, p));
  await D5({ action: 'buildNoteSave', isNew: true, id: 'bnmxw1jq2jhdpa', text: 'Plus To Do at every level' });
  await D5({ action: 'buildNoteSave', isNew: true, id: 'bnmxw254on0i37', text: 'Autosave' });
  let w0 = P5.writes;
  let l5 = (await D5({ action: 'buildNotes' })).result || [];
  const st5 = id => (l5.find(n => n.id === id) || {}).status;
  t.push(['b515: notes a merged build lists move to Built', st5('bnmxw1jq2jhdpa') === 'built' && st5('bnmxw254on0i37') === 'built' && /Claude \(b514\)/.test((l5.find(n => n.id === 'bnmxw1jq2jhdpa') || {}).doneBy || '')]);
  t.push(['b515: …a few rows only (' + (P5.writes - w0) + ')', P5.writes - w0 > 0 && P5.writes - w0 <= 6]);
  await D5({ action: 'buildNoteSave', id: 'bnmxw254on0i37', status: 'open' });
  w0 = P5.writes;
  l5 = (await D5({ action: 'buildNotes' })).result || [];
  t.push(['b515: one put back by hand stays on To Build, and nothing is written again', st5('bnmxw254on0i37') === 'open' && P5.writes === w0]);
  const lo = await L.session('owner@example.com', 'Gita Govinda');
  t.push(['live refuses for now', !(await L.ask({ s: lo, action: 'buildNoteSave', isNew: true, id: 'bn9', text: 'x' })).ok && !(await L.ask({ s: lo, action: 'buildNotes' })).ok]);
  console.log = quiet;
  let fails = 0;
  t.forEach(([name, ok]) => { if (!ok) fails++; console.log((ok ? '  ✓ ' : '  ✗ ') + name); });
  console.log(fails ? fails + ' FAILED' : 'bnote492: all ' + t.length + ' passed');
  process.exit(fails ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
