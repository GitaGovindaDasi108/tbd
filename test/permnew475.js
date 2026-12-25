/* b475 (Gita, 19 Dec 12:46 IST): "everytime a new feature is added a notification is sent to the App Developer (me!)
   to set permissions for that feature." A permission row with added: shows the App Developer a To Do until
   Permissions is saved; practice first. */
const path = require('path');
const ROOT = path.join(__dirname, '..');
require('child_process').execFileSync(process.execPath, [path.join(ROOT, 'server', 'build.cjs')], { stdio: 'ignore' });
(async () => {
  const quiet = console.log; console.log = () => {};
  const { DatabaseSync } = require('node:sqlite');
  const sqlOf = db => (sql, ...p) => { const st = db.prepare(sql); return /^\s*select/i.test(sql) ? st.all(...p) : (st.run(...p), []); };
  const { makeServer } = await import(path.join(ROOT, 'server', 'src', 'core.js'));
  const mk = practice => { const db = new DatabaseSync(':memory:');
    return { db, srv: makeServer({ exec: sqlOf(db), timeZone: 'UTC', fetchImpl: async () => { throw new Error('offline'); }, googleClientId: 'c', adminEmails: 'owner@example.com', practice }) }; };
  const P = mk(true), L = mk(false);
  console.log = quiet;
  const ask = async (x, p) => { sqlOf(x.db)('INSERT OR REPLACE INTO session (token, email, exp, made) VALUES (?, ?, ?, ?)', 'T', 'owner@example.com', Date.now() + 864e5, Date.now());
    return JSON.parse(await x.srv.request({ postData: { contents: JSON.stringify(Object.assign({ s: 'T' }, p)) } })); };
  const t = [];
  const SA = (await ask(P, { action: 'getState' })).state.activeSeason;
  const perm = async x => (((await ask(x, { action: 'notices', season: SA })).result || {}).items || []).filter(n => n.kind === 'permnew');
  const a = await perm(P);
  t.push(['practice: the App Developer has a To Do to set permissions (' + (a[0] || {}).text + ')', a.length === 1 && a[0].group === 'todo' && a[0].lines.some(l => /Request Stock from a pre-order/.test(l)) && a[0].lines.some(l => /cash each seller/.test(l))]);
  t.push(['live: not yet (practice first)', (await perm(L)).length === 0]);
  const g = await ask(P, { action: 'permGet' });
  const s = await ask(P, { action: 'permSet', table: (g.result || {}).table || {}, people: (g.result || {}).people || {} });
  t.push(['saving Permissions works', s.ok, s.error]);
  t.push(['…and the To Do is gone', (await perm(P)).length === 0]);
  let bad = 0;
  t.forEach(([n, ok, why]) => { if (!ok) bad++; console.log((ok ? '  ok  ' : '  FAIL ') + n + (ok || !why ? '' : ' — ' + why)); });
  console.log(bad ? 'permnew475: ' + bad + ' FAILED' : 'permnew475: all ' + t.length + ' passed');
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
