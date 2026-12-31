/* b736: the nightly full copy in Google Drive, loading one back, and going back in time.
     1. Code.gs (on the stand-in sheets) saves a gzipped copy once a day, keeps the newest 14, writes nothing but one row.
     2. The copy loaded into practice gives back every record, person, role and To Do.
     3. server/src/worker.js itself, on a stand-in for Cloudflare's object whose storage can go back: rewind, restart, undo.
   Cloudflare's real rewind cannot run here (its docs: not in local development). */
const path = require('path'), zlib = require('zlib'), fs = require('fs'), os = require('os');
const ROOT = path.join(__dirname, '..');
require('child_process').execFileSync(process.execPath, [path.join(ROOT, 'server', 'build.cjs')], { stdio: 'ignore' });
const { DatabaseSync } = require('node:sqlite');

(async () => {
  const quiet = console.log; console.log = () => {};
  const t = [], day = 864e5;
  const { makeServer } = await import(path.join(ROOT, 'server', 'src', 'core.js'));
  let writes = 0, googleNow = null;
  const sqlOf = db => (sql, ...p) => { const st = db.prepare(sql); if (/^\s*select/i.test(sql)) return st.all(...p); const r = st.run(...p); if (/^\s*(insert|update|delete)/i.test(sql)) writes += Number(r.changes); return []; };
  const liveDb = new DatabaseSync(':memory:'), CF = 'https://cf.example/', SECRET = 'bridge-secret-123', PHRASE = 'read-only-copy-phrase';
  const live = makeServer({ exec: sqlOf(liveDb), timeZone: 'UTC', fetchImpl: async (u, init) => { if (u !== 'https://g.example/' || !googleNow) throw new Error('offline'); const x = await googleNow(JSON.parse(init.body)); return { status: 200, text: async () => x }; }, googleClientId: 'c',
    adminEmails: 'owner@example.com', reportUrl: 'https://g.example/', reportSecret: SECRET, practiceSecret: PHRASE });
  const sess = (db, tok, email) => sqlOf(db)('INSERT INTO session (token, email, exp, made) VALUES (?, ?, ?, ?)', tok, email, Date.now() + day, Date.now());
  const ask = async (srv, p) => JSON.parse(await srv.request({ postData: { contents: JSON.stringify(p) } }));
  sess(liveDb, 'Lown', 'owner@example.com');
  const L = p => ask(live, Object.assign({ s: 'Lown' }, p));
  const SA = (await L({ action: 'getState' })).state.activeSeason;
  await L({ action: 'createRegion', season: SA, regionId: 'rg_it', whLoc: 'wh_it', name: 'Italy', currencies: 'EUR,USD' });
  await L({ action: 'setStockBulk', season: SA, location: 'wh_it', items: [{ bookId: 'sr_en', qty: 9 }], override: true });
  await L({ action: 'sell', season: SA, saleId: 'S1', location: 'wh_it', bookId: 'sr_en', legs: [{ type: 'Cash', cur: 'EUR', amt: 35 }] });
  await L({ action: 'peopleAdd', email: 'rita@example.com', name: 'Rita', role: 'RL', placeId: 'rg_it' });
  sqlOf(liveDb)("INSERT OR REPLACE INTO pref (email, key, value, at) VALUES ('rita@example.com', 'myTodo', '[{\"id\":\"t1\",\"subj\":\"Call\"}]', 1)");

  // ---- 1. Google's side
  const m = require('./mini.js');
  const folder = { files: [], id: 'FOLD', trashed: false, getId: () => 'FOLD', isTrashed: () => folder.trashed, getUrl: () => 'https://drive.google.com/drive/folders/FOLD',
    createFile: b => { const f = { n: b.name, b, trash: false, getName: () => f.n, getSize: () => b.bytes.length, setTrashed: v => { f.trash = v; } }; folder.files.push(f); return f; },
    getFiles: () => { const l = folder.files.filter(f => !f.trash); let i = 0; return { hasNext: () => i < l.length, next: () => l[i++] }; } };
  let made = [];
  const realDrive = global.DriveApp;
  global.DriveApp = Object.assign({}, realDrive, { createFolder: n => { made.push(n); return folder; }, getFolderById: id => { if (id !== 'FOLD') throw new Error('none'); return folder; } });
  let clock = Date.now();
  global.Utilities = Object.assign({}, global.Utilities, { newBlob: (s, type) => ({ s }), gzip: (b, name) => ({ name, bytes: zlib.gzipSync(b.s) }),
    formatDate: () => new Date(clock + 19800000).toISOString().slice(0, 16).replace('T', ' ').replace(':', '.') });
  const calls = []; let down = false;
  global.UrlFetchApp = { fetch: (u, o) => { const b = JSON.parse(o.payload); calls.push(b.action); return { getContentText: () => down ? '{"ok":false,"error":"down"}' : JSON.stringify(live.bridge(b)) }; } };
  m.init();
  m.run("propSet_('CF_URL', '" + CF + "'); propSet_('CF_SECRET', '" + SECRET + "'); propSet_('CF_LIVE', 'yes')");
  const RealDate = Date, atTime = ms => { clock = ms; global.Date = class extends RealDate { constructor(...a) { a.length ? super(...a) : super(clock); } static now() { return clock; } }; };
  const tick = () => { m.run("tempDel_('backup_try')"); m.run('backupTick_(cfConfig_())'); };
  const base = RealDate.UTC(2027, 0, 5, 0, 6);               // 5:36 AM IST
  atTime(base);
  live.bridge({ action: 'reportState', secret: SECRET, season: SA });
  writes = 0; live.bridge({ action: 'reportBackup', secret: SECRET });
  t.push(['making the copy writes nothing on the server', writes === 0]);
  t.push(['it needs the secret', !live.bridge({ action: 'reportBackup', secret: 'no' }).ok && !live.bridge({ action: 'reportBackupDone' }).ok]);
  tick();
  t.push(['a private folder is made, not inside the shared one', made.filter(n => /nightly/.test(n)).join() === 'Book app nightly copies (private)']);
  t.push(['one copy, named by the day in IST', folder.files.length === 1 && folder.files[0].n === 'Book app copy 2027-01-05 05.36.json.gz']);
  t.push(['saving it writes one row on the server', writes === 1]);
  calls.length = 0; atTime(base + 5 * 3600e3); tick(); atTime(RealDate.UTC(2027, 0, 6, 0, 3)); tick();
  t.push(['no second copy that day, nor before 5:35 AM the next', calls.length === 0]);
  down = true; atTime(base + day); let threw = false; try { tick(); } catch (e) { threw = true; } down = false;
  t.push(['a failed copy leaves no file and is not marked done', threw && folder.files.length === 1]);
  calls.length = 0; m.run('backupTick_(cfConfig_())');
  t.push(['…and is not asked for again straight away', calls.length === 0]);
  tick(); t.push(['…but is made later the same day', folder.files.length === 2]);
  folder.files.push({ n: 'My own file.txt', trash: false, getName() { return this.n; }, setTrashed(v) { this.trash = v; } });
  for (let i = 2; i < 17; i++) { atTime(base + i * day); tick(); }
  const mine = folder.files.filter(f => /^Book app copy/.test(f.n));
  t.push(['17 nights: the newest 14 are kept, the 3 oldest are in the trash', mine.length === 17 && mine.filter(f => !f.trash).length === 14 && mine.slice(0, 3).every(f => f.trash)]);
  t.push(['another file in the folder is never touched', !folder.files.find(f => f.n === 'My own file.txt').trash]);
  let last = JSON.parse(live.kv.getProp('lastBackup'));
  t.push(['the server knows the last copy', last.kept === 14 && last.rows > 20 && last.size > 100 && !last.small && /drive\.google\.com/.test(last.folder)]);
  m.run("propSet_('BACKUP_ROWS', '999999')"); atTime(base + 17 * day); tick();
  last = JSON.parse(live.kv.getProp('lastBackup'));
  t.push(['a copy with far fewer records removes no older one, and says so', folder.files.filter(f => /^Book app copy/.test(f.n) && !f.trash).length === 15 && last.small === true]);
  // b737: Backup now, asked for in the app and made by Google.
  m.run("propSet_('BACKUP_ROWS', '1')");
  const nights = () => folder.files.filter(f => /^Book app copy \d/.test(f.n) && !f.trash).length, asks = () => folder.files.filter(f => /asked for/.test(f.n) && !f.trash).length;
  const n1 = nights(), nightAt = JSON.parse(live.kv.getProp('lastBackup')).nightAt;
  let reach = 'new', got = []; googleNow = async body => { got.push(body); if (reach === 'off') throw new Error('x'); if (reach === 'old') return '{"ok":false,"error":"Unknown action: backupNow"}'; return JSON.stringify(m.call(body)); };
  for (let i = 0; i < 16; i++) { atTime(base + 17 * day + (i + 1) * 60000); const r = await L({ action: 'backupNow', by: 'Someone Else' }); if (!r.ok) t.push(['Backup now: ' + r.error, false]); }
  last = JSON.parse(live.kv.getProp('lastBackup'));
  t.push(['Backup now: 16 presses keep the newest 14 of their own, and every nightly copy stays', asks() === 14 && nights() === Math.min(n1, 14) && last.kept === nights()]);
  t.push(['…named for who really pressed it, and the last nightly time is kept', !!last.by && last.by !== 'Someone Else' && last.nightAt === nightAt]);
  await L({ action: 'peopleAdd', email: 'ravi@example.com', name: 'Ravi', role: 'RL', placeId: 'rg_it' }); sess(liveDb, 'Lravi', 'ravi@example.com');
  t.push(['…App Developers only', !(await ask(live, { s: 'Lravi', action: 'backupNow' })).ok && !(await ask(live, { action: 'backupNow' })).ok]);
  reach = 'old'; t.push(['…with the old Code.gs in Google, it says to paste the new one', /Paste it into Apps Script/.test((await L({ action: 'backupNow' })).error)]);
  reach = 'off'; t.push(['…and when Google cannot be reached', /could not be reached/.test((await L({ action: 'backupNow' })).error)]);
  global.Date = RealDate;
  // The minute job itself reaches it; a "Sync sheet" someone waits for does not.
  m.run("propDel_('BACKUP_DAY'); tempDel_('backup_try')"); calls.length = 0; m.sync(false);
  t.push(['the minute job makes it', calls.includes('reportBackup') && calls.includes('reportBackupDone')]);
  const file = folder.files[folder.files.length - 1].b.bytes, copy = JSON.parse(zlib.gunzipSync(file).toString());
  t.push(['no secrets in it (sign-ins, notification key)', !/"session"|vapidJwk|CF_SECRET|bridge-secret|Lown/.test(JSON.stringify(copy))]);

  // ---- 3's stand-in for Cloudflare: storage that can go back, and an object that restarts
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'tbs736-'));
  const cf = path.join(dir, 'cf.mjs'); fs.writeFileSync(cf, 'export class DurableObject { constructor(ctx, env) { this.ctx = ctx; this.env = env; } }');
  const src = path.join(dir, 'worker.mjs');
  fs.writeFileSync(src, fs.readFileSync(path.join(ROOT, 'server', 'src', 'worker.js'), 'utf8').replace("'cloudflare:workers'", JSON.stringify('file://' + cf)).replace("'./core.js'", JSON.stringify('file://' + path.join(ROOT, 'server', 'src', 'core.js'))));
  global.WebSocketRequestResponsePair = class {};
  global.fetch = async (u, init) => { if (String(u) !== CF) throw new Error('offline'); const text = await live.request({ postData: { contents: init.body } }); return { status: 200, text: async () => text }; };
  const W = await import('file://' + src);
  const dump = db => db.prepare("SELECT name, sql FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite%'").all().map(x => ({ sql: x.sql, name: x.name, rows: db.prepare('SELECT * FROM ' + x.name).all() }));
  const put = snap => { const db = new DatabaseSync(':memory:'); snap.forEach(x => { db.exec(x.sql); x.rows.forEach(r => { const k = Object.keys(r); db.prepare(`INSERT INTO ${x.name} (${k.join()}) VALUES (${k.map(() => '?').join()})`).run(...Object.values(r)); }); }); return db; };
  const disk = { db: new DatabaseSync(':memory:'), marks: {}, n: 0, next: null, noRewind: false, restarts: 0 };
  let obj = null;
  const snap = () => { const b = 'bm' + (++disk.n); disk.marks[b] = { at: Date.now(), snap: dump(disk.db) }; return b; };
  const env = { PRACTICE: '1', LIVE_URL: CF, LIVE_SECRET: PHRASE, GOOGLE_CLIENT_ID: 'c' };
  const boot = () => {
    if (disk.next) { disk.db = put(disk.marks[disk.next].snap); disk.next = null; }
    const o = { dead: false };
    const ctx = { setWebSocketAutoResponse() {}, waitUntil() {}, getWebSockets: () => [], abort: why => { o.dead = true; disk.restarts++; obj = null; throw new Error(why); },
      storage: { sql: { exec: (q, ...p) => ({ toArray: () => [], ...(r => ({ toArray: () => r }))(sqlOf(disk.db)(q, ...p)) }) }, getAlarm: async () => 1, setAlarm: async () => {},
        getCurrentBookmark: async () => { if (disk.noRewind) throw new Error('not on this plan'); return snap(); },
        getBookmarkForTime: async at => Object.keys(disk.marks).filter(b => disk.marks[b].at <= at).pop() || 'bm1',
        onNextSessionRestoreBookmark: async b => { const u = snap(); disk.next = b; return u; } } };
    o.it = new W.TbsServer(ctx, env); return o;
  };
  env.TBS = { idFromName: n => n, get: () => new Proxy({}, { get: (_, k) => async (...a) => { obj = obj || boot(); const o = obj; const r = await o.it[k](...a); return r; } }) };
  const web = async p => { const r = await W.default.fetch(new Request('https://p.example/', { method: 'POST', body: JSON.stringify(p) }), env); return Object.assign(JSON.parse(await r.text()), { _h: [...r.headers.keys()] }); };
  const wait = ms => new Promise(r => setTimeout(r, ms));
  await web({ action: 'practiceInfo' });
  const addS = (tok, email) => sess(disk.db, tok, email);
  addS('Pown', 'owner@example.com'); addS('Prita', 'rita@example.com');
  const P = p => web(Object.assign({ s: 'Pown' }, p));
  const sales = async () => (await P({ action: 'getState', season: SA })).state.sales.map(x => x.saleId).sort().join();
  const sell = id => P({ action: 'sell', season: SA, saleId: id, location: 'wh_it', bookId: 'sr_en', legs: [{ type: 'Cash', cur: 'EUR', amt: 35 }] });

  t.push(['practice has no Backup now', !(await P({ action: 'backupNow' })).ok]);
  // ---- 2. loading a copy back
  let info = (await P({ action: 'backupInfo' })).result;
  t.push(['an App Developer sees it can go back, with nothing done yet', info.can === true && info.practice && info.log.length === 0]);
  t.push(['a Regional Lead cannot open, load or rewind', !(await web({ s: 'Prita', action: 'backupInfo' })).ok && !(await web({ s: 'Prita', action: 'backupLoad', copy })).ok && !(await web({ s: 'Prita', action: 'rewindTo', at: Date.now() - 1000 })).ok]);
  t.push(['nor anyone not signed in', !(await web({ action: 'rewindTo', at: Date.now() - 1000 })).ok]);
  t.push(['live refuses both for now', !(await L({ action: 'backupLoad', copy })).ok && !(await L({ action: 'rewindTo', at: Date.now() - 1000 })).ok && (await L({ action: 'backupInfo' })).result.last.rows > 20]);
  await sell('P1'); sqlOf(disk.db)("DELETE FROM person WHERE email = 'rita@example.com'"); sqlOf(disk.db)("DELETE FROM pref WHERE email = 'rita@example.com'");
  t.push(['a wrong file is refused and changes nothing', !(await P({ action: 'backupLoad', copy: { tables: {} } })).ok && await sales() === 'P1,S1']);
  const ld = await P({ action: 'backupLoad', copy });
  t.push(['the copy loads', ld.ok && ld.result.rows > 20]);
  const tbl = n => JSON.stringify(sqlOf(disk.db)('SELECT v FROM row WHERE t = ? ORDER BY seq', n).map(r => JSON.parse(r.v)));
  const off = Object.keys(copy.tables).filter(n => n !== '_buildnotes' && tbl(n) !== JSON.stringify(copy.tables[n].rows));
  t.push(['every record is as the copy has it' + (off.length ? ' (' + off + ')' : ''), !off.length && await sales() === 'S1']);
  const pp = q => JSON.stringify(sqlOf(disk.db)(q));
  t.push(['people, roles and To Dos too', pp('SELECT email, name, googleName, addedBy, addedAt FROM person') === JSON.stringify(copy.people.person)
    && pp('SELECT id, email, role, placeId, addedBy, addedAt FROM grant_') === JSON.stringify(copy.people.grants) && /Call/.test(pp("SELECT value FROM pref WHERE email = 'rita@example.com'"))]);
  info = (await P({ action: 'backupInfo' })).result;
  t.push(['it names who loaded it, and gives no bookmark away', info.log[0].kind === 'load' && !!info.log[0].who && info.log[0].can && !/"undo"|bm\d/.test(JSON.stringify(info))]);
  const u1 = await P({ action: 'rewindTo', undo: info.log[0].id });
  t.push(['Undo brings back what was there before the copy', u1.ok && await sales() === 'P1,S1']);

  // ---- 3. going back in time
  await wait(20); snap(); const then = Date.now(); await wait(20);
  await sell('P2'); await P({ action: 'createRegion', season: SA, regionId: 'rg_x', whLoc: 'wh_x', name: 'Laterland', currencies: 'EUR,USD' });
  addS('Pnew', 'owner@example.com');                            // signed in after that moment
  const before = await web({ s: 'Pnew', action: 'getState', season: SA }), n0 = disk.restarts;
  t.push(['outside the last 30 days, or in the future, is refused', !(await P({ action: 'rewindTo', at: Date.now() - 31 * day })).ok && !(await P({ action: 'rewindTo', at: Date.now() + 1e6 })).ok && disk.restarts === n0]);
  const rw = await web({ s: 'Pnew', action: 'rewindTo', at: then });
  const after = await web({ s: 'Pnew', action: 'getState', season: SA });
  t.push(['it restarts once, and answers the phone that asked', rw.ok && disk.restarts === n0 + 1 && !rw._h.includes('x-tbs-rewind')]);
  t.push(['the later sale and region are gone', after.ok && !after.state.sales.some(x => x.saleId === 'P2') && !after.state.regions.some(r => r.regionId === 'rg_x') && after.state.sales.some(x => x.saleId === 'P1')]);
  t.push(['who did it stays signed in', after.ok === true]);
  t.push(['every phone sees something new (a higher revision)', after.rev > before.rev]);
  info = (await P({ action: 'backupInfo' })).result;
  t.push(['it is listed, by name, with what was done before it', info.log[0].kind === 'rewind' && info.log[0].to === then && !!info.log[0].who && info.log.length === 3]);
  t.push(['and in the Activity Log', /Took everything back to/.test(tbl('_activity'))]);
  const u2 = await P({ action: 'rewindTo', undo: info.log[0].id });
  const back = (await P({ action: 'getState', season: SA }));
  t.push(['Undo brings the later sale and region back', u2.ok && back.state.sales.some(x => x.saleId === 'P2') && back.state.regions.some(r => r.regionId === 'rg_x') && back.rev > after.rev]);
  disk.noRewind = true;
  info = (await P({ action: 'backupInfo' })).result;
  t.push(['where Cloudflare does not allow it, it says so', info.can === false && /not on this plan/.test(info.why)]);
  t.push(['…and a copy still loads', (await P({ action: 'backupLoad', copy })).ok && (await P({ action: 'backupInfo' })).result.log[0].can === false]);

  console.log = quiet;
  t.forEach(([n, ok]) => console.log((ok ? 'PASS  ' : 'FAIL  ') + n));
  console.log(t.filter(x => x[1]).length + ' of ' + t.length + ' passed');
  process.exit(t.every(x => x[1]) ? 0 : 1);
})().catch(e => { console.error('STOPPED', e); process.exit(1); });
