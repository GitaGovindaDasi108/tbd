/* b500 (Gita, 20 Dec 2026): Solo training's copy. soloCopy is read only (no rows written), hides people's names,
   phones and emails (but keeps the asker's own), and a copy seeded with soloSeed answers as the asker. */
const path = require('path');
const ROOT = path.join(__dirname, '..');
require('child_process').execFileSync(process.execPath, [path.join(ROOT, 'server', 'build.cjs')], { stdio: 'ignore' });
(async () => {
  const quiet = console.log; console.log = () => {};
  const { DatabaseSync } = require('node:sqlite');
  const mk = () => { const db = new DatabaseSync(':memory:'); const o = { writes: 0 };
    o.exec = (sql, ...p) => { const st = db.prepare(sql); if (/^\s*select/i.test(sql)) return st.all(...p); const r = st.run(...p); o.writes += Number(r.changes) || 0; return []; }; return o; };
  const { makeServer } = await import(path.join(ROOT, 'server', 'src', 'core.js'));
  const A = mk();
  const srv = makeServer({ exec: A.exec, timeZone: 'UTC', fetchImpl: async () => { throw new Error('offline'); }, googleClientId: 'x', adminEmails: 'gita@example.com', practice: true });
  const ask = async p => JSON.parse(await srv.request({ postData: { contents: JSON.stringify(p) } }));
  A.exec('INSERT INTO session (token, email, exp, made) VALUES (?, ?, ?, ?)', 'tG', 'gita@example.com', Date.now() + 864e5, Date.now());
  const O = p => ask(Object.assign({ s: 'tG' }, p));
  await O({ action: 'saveSeason', name: 'Book Tour' });
  const SA = (await O({ action: 'getState' })).state.activeSeason;
  await O({ action: 'createRegion', regionId: 'rg_d', whLoc: 'wh_d', name: 'Delhi', currencies: 'INR', season: SA });
  await O({ action: 'createEvent', eventId: 'ev_g', name: 'Gita Jayanti', regionId: 'rg_d', season: SA });
  await O({ action: 'peopleAdd', email: 'rl@example.com', name: 'Rocco Brewer', role: 'RL', placeId: 'rg_d' });
  A.exec('INSERT INTO session (token, email, exp, made) VALUES (?, ?, ?, ?)', 'tR', 'rl@example.com', Date.now() + 864e5, Date.now());
  const book = (await O({ action: 'getState', season: SA })).state.books.find(b => !b.partnerId).id;
  await O({ action: 'adjustStockBulk', location: 'ev_g', items: [{ bookId: book, delta: 9 }], override: true, season: SA });
  await O({ action: 'sell', season: SA, saleId: 'S1', location: 'ev_g', bookId: book, name: 'Radhika Sharma', phone: '+91 98765 43210', comments: 'call radhika@mail.com', legs: [{ type: 'Cash', cur: 'INR', amt: 500 }], override: true });
  console.log = quiet;
  const t = [];
  const w0 = A.writes;
  const r = await ask({ action: 'soloCopy', s: 'tR' });
  t.push(['soloCopy answers a signed-in person', r.ok]);
  t.push(['soloCopy writes no rows beyond the usual sign-in refresh (' + (A.writes - w0) + ')', A.writes - w0 <= 1]);
  const s = JSON.stringify(r.result);
  // b510 (Gita, 20 Dec 8:29 PM IST): "the solo app should operate exactly like the app": nothing is swapped for stand-ins.
  t.push(['b510: the customer\'s real name, phone and email are in the copy', /Radhika/.test(s) && /98765/.test(s) && /radhika@mail/.test(s) && !/Customer 1/.test(s)]);
  t.push(['b510: team members as they are (owner email)', /gita@example\.com/.test(s)]);
  t.push(['the asker keeps their own email and name', /rl@example\.com/.test(s) && /Rocco Brewer/.test(s)]);
  t.push(['places and books kept', /Gita Jayanti/.test(s) && /Delhi/.test(s)]);
  t.push(['not signed in: refused', !(await ask({ action: 'soloCopy' })).ok]);
  // A phone's copy: seeded, then answers as the asker.
  const B = mk(); console.log = () => {};
  const solo = makeServer({ exec: B.exec, timeZone: 'UTC', fetchImpl: async () => { throw new Error('offline'); }, googleClientId: '', adminEmails: '', practice: true });
  solo.soloSeed(r.result, 'rl@example.com', 'tok-phone');
  const st = JSON.parse(await solo.request({ postData: { contents: JSON.stringify({ action: 'getState', s: 'tok-phone', season: SA }) } }));
  console.log = quiet;
  const q = ((st.state || {}).inventory || []).find(i => i.location === 'ev_g' && i.bookId === book);
  t.push(['the phone copy answers as the asker with the same stock (' + (q && q.qty) + ')', st.ok && q && Number(q.qty) === 8]);
  let bad = 0; t.forEach(([n, ok]) => { if (!ok) bad++; console.log((ok ? 'ok   ' : 'FAIL ') + n); });
  console.log(bad ? bad + ' FAILED' : 'all ok'); process.exit(bad ? 1 : 0);
})().catch(e => { console.log('STOPPED ' + (e && e.stack || e)); process.exit(1); });
