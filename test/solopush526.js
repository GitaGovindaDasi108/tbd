/* b526 (Gita, 21 Dec 2026, chose "Setup: wording, menu, sections, prices"): an App Developer pushes Training Group's setup into the Solo copies, which keep their own sales and stock.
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
  const r = await ask({ action: 'soloCopy', s: 'tR' });
  const B = mk(); console.log = () => {};
  const solo = makeServer({ exec: B.exec, timeZone: 'UTC', fetchImpl: async () => { throw new Error('offline'); }, googleClientId: '', adminEmails: '', practice: true });
  solo.soloSeed(r.result, 'rl@example.com', 'tok-phone');
  const P = async p => JSON.parse(await solo.request({ postData: { contents: JSON.stringify(Object.assign({ s: 'tok-phone', season: SA }, p)) } }));
  // The trainee sells in Solo.
  await P({ action: 'sell', saleId: 'S2', location: 'ev_g', bookId: book, name: 'Solo buyer', legs: [{ type: 'Cash', cur: 'INR', amt: 500 }], override: true });
  // The App Developer changes wording in the shared copy and pushes.
  await O({ action: 'saveLabel', key: 'main › Sell', text: 'Sell now' });
  console.log = quiet;
  const since = Date.now() - 1;
  t.push(['nothing pushed yet: no setup sent', !((await ask({ action: 'soloSetup', s: 'tR', since: 0 })).result || {}).tables]);
  t.push(['a Regional Lead cannot push', !(await ask({ action: 'soloPush', s: 'tR' })).ok]);
  const w0 = A.writes;
  const pu = await O({ action: 'soloPush' });
  t.push(['an App Developer pushes (' + (A.writes - w0) + ' row written)', pu.ok && A.writes - w0 <= 2]);
  const su = (await ask({ action: 'soloSetup', s: 'tR', since })).result || {};
  t.push(['the setup goes out: wording, prices, titles', !!(su.tables && su.tables._labels && su.tables._books)]);
  t.push(['no sales or stock in it', !su.tables._sales && !su.tables._inventory]);
  t.push(['asked again after taking it: nothing new', !((await ask({ action: 'soloSetup', s: 'tR', since: su.at })).result || {}).tables]);
  console.log = () => {};
  solo.soloApply(su);
  const st = await P({ action: 'getState' });
  console.log = quiet;
  const labels = JSON.stringify(st.state.labels || st.state.wording || '');
  t.push(['the Solo copy has the new wording', /Sell now/.test(labels) || /Sell now/.test(JSON.stringify(st.state))]);
  t.push(['the Solo copy keeps its own sale', (st.state.sales || []).some(x => x.saleId === 'S2' || x.id === 'S2' || /Solo buyer/.test(JSON.stringify(x)))]);
  let bad = 0; t.forEach(([n, ok]) => { if (!ok) bad++; console.log((ok ? 'ok   ' : 'FAIL ') + n); });
  console.log(bad ? bad + ' FAILED' : 'all ok'); process.exit(bad ? 1 : 0);
})().catch(e => { console.log('STOPPED ' + (e && e.stack || e)); process.exit(1); });
