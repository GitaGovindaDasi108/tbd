/* node test/b607.js   (real server code)
   b607 (Gita, 26 Dec 2026, of the Activity Log ✏ Edit: "very slow"): Edit asks the server only for the costs tied to the
   entry it opens (expList with link), not the whole list. */
const path = require('path'), ROOT = path.join(__dirname, '..');
require('child_process').execFileSync(process.execPath, [path.join(ROOT, 'server', 'build.cjs')], { stdio: 'ignore' });
(async () => {
  const { DatabaseSync } = require('node:sqlite'), db = new DatabaseSync(':memory:');
  const sql = (s, ...p) => { const st = db.prepare(s); return /^\s*select/i.test(s) ? st.all(...p) : (st.run(...p), []); };
  const { makeServer } = await import(path.join(ROOT, 'server', 'src', 'core.js'));
  const srv = makeServer({ exec: sql, timeZone: 'UTC', fetchImpl: async () => { throw new Error('offline'); }, googleClientId: 'c', adminEmails: 'owner@example.com', practice: true });
  sql('INSERT INTO session (token, email, exp, made) VALUES (?, ?, ?, ?)', 'owner', 'owner@example.com', Date.now() + 864e5, Date.now());
  const J = async p => JSON.parse(await srv.request({ postData: { contents: JSON.stringify(Object.assign({ s: 'owner' }, p)) } }));
  const t = [], ck = (n, ok) => t.push([n, !!ok]);
  const SA = (await J({ action: 'getState' })).state.activeSeason;
  const O = async p => { const r = await J(Object.assign({ season: SA }, p)); if (!r.ok) throw new Error(p.action + ': ' + r.error); return r; };
  await O({ action: 'createRegion', regionId: 'rg_d', whLoc: 'wh_d', name: 'Delhi', currencies: 'INR' });
  const ex = (id, desc, link) => O({ action: 'expSave', id, kind: 'record', location: 'rg_d', date: '2026-12-26', desc, cur: 'INR', amt: 100,
    category: 'Shipping', forEmail: '*general', receipts: [], payTo: {}, bookLink: link });
  await ex('Xa6071', 'Shipping: 3 books', { k: 'tx', src: 'm:Mone' });
  await ex('Xb6072', 'Printing: 30 copies', { k: 'print', src: 'm:Mtwo', shares: {} });
  await ex('Xc6073', 'Shipping batch', { k: 'ship', sh: 'sh_abc' });
  await ex('Xd6074', 'Plain expense', null);
  const all = (await O({ action: 'expList', scope: 'all' })).result || [];
  ck('the whole list is as before (' + all.length + ')', all.length === 4);
  let r = (await O({ action: 'expList', scope: 'all', link: { src: 'm:Mone' } })).result || [];
  ck('a transfer\'s Edit gets only its own shipping cost', r.length === 1 && r[0].id === 'Xa6071');
  r = (await O({ action: 'expList', scope: 'all', link: { sh: 'sh_abc', src: 'sh:sh_abc' } })).result || [];
  ck('a batch\'s Edit gets only its own cost', r.length === 1 && r[0].id === 'Xc6073');
  r = (await O({ action: 'expList', scope: 'all', link: { src: 'm:none' } })).result || [];
  ck('nothing tied: nothing sent', r.length === 0);
  let bad = 0; t.forEach(([n, ok]) => { console.log((ok ? 'PASS ' : 'FAIL ') + n); if (!ok) bad++; });
  console.log(bad ? bad + ' FAILED' : 'all ' + t.length + ' passed'); process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
