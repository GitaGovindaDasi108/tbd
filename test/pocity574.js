/* b574 (Gita, 24 Dec 2026): "if this happens again (a city that is not one of the 6 book tour regions, send me a
   notification. Just me.)" and "everyone with regional access and below should only see pre-orders from this engine
   from their region." On the real server, with every role. */
const path = require('path'), ROOT = path.join(__dirname, '..');
require('child_process').execFileSync(process.execPath, [path.join(ROOT, 'server', 'build.cjs')], { stdio: 'ignore' });
(async () => {
  const quiet = console.log; console.log = () => {};
  const { DatabaseSync } = require('node:sqlite'), db = new DatabaseSync(':memory:');
  const sql = (s, ...p) => { const st = db.prepare(s); return /^\s*select/i.test(s) ? st.all(...p) : (st.run(...p), []); };
  const { makeServer } = await import(path.join(ROOT, 'server', 'src', 'core.js'));
  const srv = makeServer({ exec: sql, timeZone: 'UTC', fetchImpl: async () => { throw new Error('offline'); }, googleClientId: 'c', adminEmails: 'owner@example.com', reportSecret: 'sh' });
  console.log = quiet;
  const t = [], ok = (n, v, why) => t.push([n, !!v, why]);
  const ask = async p => JSON.parse(await srv.request({ postData: { contents: JSON.stringify(p) } }));
  const as = email => { const tok = 't_' + email.split('@')[0];
    sql('INSERT OR REPLACE INTO session (token, email, exp, made) VALUES (?, ?, ?, ?)', tok, email, Date.now() + 864e5, Date.now());
    return p => ask(Object.assign({ s: tok }, p)); };
  const O = as('owner@example.com'), SA = (await O({ action: 'getState' })).state.activeSeason;
  const must = async p => { const r = await O(Object.assign({ season: SA }, p)); if (!r.ok) throw new Error(p.action + ': ' + r.error); return r; };
  for (const [r, n] of [['de', 'Delhi'], ['mu', 'Mumbai']]) await must({ action: 'createRegion', regionId: 'rg_' + r, whLoc: 'wh_' + r, name: n, currencies: 'INR' });
  for (const [e, n, r] of [['ev_n', 'Noida', 'rg_de'], ['ev_g', 'Gurgaon', 'rg_de'], ['ev_m', 'Bandra', 'rg_mu']]) await must({ action: 'createEvent', eventId: e, name: n, regionId: r });
  for (const l of ['wh_de', 'wh_mu', 'ev_n', 'ev_g', 'ev_m']) await must({ action: 'setStockBulk', location: l, items: [{ bookId: 'sr_en', qty: 50 }], override: true });
  await O({ action: 'setSeason', seasonId: 'HQ', season: 'HQ' }); await O({ action: 'getState', season: 'HQ' });   // Global Level is made when first opened
  const KEY = (await must({ action: 'poSheetSet', seasonId: SA, bookId: 'sr_en', url: 'https://docs.google.com/spreadsheets/d/127x05oEh2nvcPjD9mheAhlIbAjy5_Fu7HqP3OcBI2gg/edit', title: 'Pre-orders' })).result.key;
  const H = ['Timestamp', 'Your Legal Name', 'Your Email', 'Your Phone number', 'Number of books', 'I will pick up the book in this city', 'payment', 'Book Handed over'];
  const rows = [['12/3/2026 1:00:00', 'Dev', 'd@x.com', '1', '1', 'Delhi', 'No', 'No'], ['12/3/2026 2:00:00', 'Mira', 'm@x.com', '2', '2', 'Mumbai', 'No', 'No'],
    ['12/3/2026 3:00:00', 'Suraj', 's@x.com', '3', '2', 'Assam', 'No', 'No'], ['12/3/2026 4:00:00', 'Blank', 'b@x.com', '4', '1', '', 'No', 'No']];
  const sync = async () => { const r = await ask({ action: 'poSheetSync', key: KEY, header: H, rows }); if (!r.ok) throw new Error(r.error); return r; };
  await sync();
  const give = async (name, ...roles) => { const email = name + '@example.com';
    for (const [role, placeId] of roles) await must({ action: 'peopleAdd', email, name, role, placeId: placeId || '' });
    return as(email); };
  const sees = async who => { const r = await who({ action: 'getState', season: SA }); if (!r.ok) throw new Error(r.error);
    return ((r.state.poSheet || {}).items || []).map(x => x.name).sort().join(); };
  const ALL = 'Blank,Dev,Mira,Suraj', P = {};
  for (const [name, want, ...roles] of [['univ', ALL, ['U']], ['appdev', ALL, ['AD']], ['allsales', ALL, ['AS']], ['season', ALL, ['SL', SA]],
    ['lead', 'Dev', ['RL', 'rg_de']], ['invlead', 'Dev', ['RI', 'rg_de']], ['inv', 'Dev', ['IN', 'rg_de']], ['regsell', 'Dev', ['RS', 'rg_de']],
    ['evlead', 'Dev', ['EL', 'ev_n']], ['seller', 'Dev', ['S', 'ev_n']], ['mseller', 'Mira', ['S', 'ev_m']],
    ['leadinv', 'Dev', ['RL', 'rg_de'], ['RI', 'rg_de']], ['sellog', 'Dev', ['S', 'ev_n'], ['LL']], ['sellinv', 'Dev', ['RS', 'rg_de'], ['IN', 'rg_de']]]) {
    P[name] = await give(name, ...roles);
    const got = await sees(P[name]); ok(`${roles.map(r => r[0]).join(' + ')} sees ${want}`, got === want, got);
  }
  ok('the owner sees every one', await sees(O) === ALL);
  // Regional Sellers of two regions with no events: each their own region's (they shared one kept copy).
  for (const [r, n] of [['su', 'Surat'], ['pu', 'Pune']]) await must({ action: 'createRegion', regionId: 'rg_' + r, whLoc: 'wh_' + r, name: n, currencies: 'INR' });
  const rs1 = await give('rssurat', ['RS', 'rg_su']), rs2 = await give('rspune', ['RS', 'rg_pu']);
  const regOf = async w => (await w({ action: 'getState', season: SA })).state.regions.map(x => x.name).join();
  ok('Regional Sellers of two regions with no events are kept apart', await regOf(rs1) === 'Surat' && await regOf(rs2) === 'Pune' && await sees(rs1) === '' && await sees(rs2) === '');
  const items = (await O({ action: 'getState', season: SA })).state.poSheet.items, id = n => items.find(x => x.name === n).ids[0];
  let r = await P.seller({ action: 'markPaid', season: SA, saleId: id('Mira'), payType: 'Cash' }); ok('a Delhi seller cannot mark Mumbai’s paid', !r.ok);
  r = await P.seller({ action: 'markPaid', season: SA, saleId: id('Suraj'), payType: 'Cash' }); ok('…nor one of no region', !r.ok);
  r = await P.seller({ action: 'markPaid', season: SA, saleId: id('Dev'), payType: 'Cash' }); ok('…but Delhi’s they can', r.ok, r.error);
  r = await P.seller({ action: 'markDelivered', season: SA, saleId: id('Dev'), fromStock: true, fromLoc: 'ev_n' }); ok('…and deliver it from Noida’s shelf', r.ok, r.error);
  r = await P.season({ action: 'markPaid', season: SA, saleId: id('Mira'), payType: 'Cash' }); ok('a Season Lead can mark any region’s', r.ok, r.error);

  const city = async who => { const r = await who({ action: 'notices' }); if (!r.ok) throw new Error(r.error); return r.result.items.filter(n => n.kind === 'pocity'); };
  let n = await city(O);
  ok('the owner is told of the city with no region, and of the blank one', n.length === 2 && n.some(x => /“Assam”.*Suraj.*× 2/.test(x.text)) && n.some(x => /^No city was given: Blank/.test(x.text)), JSON.stringify(n.map(x => x.text)));
  let others = 0; for (const k of Object.keys(P)) others += (await city(P[k])).length;
  ok('nobody else is, App Developer and Universal included', others === 0, others);
  const w = () => sql('SELECT total_changes() AS n')[0].n;
  const w0 = w(); await sync(); ok('a visit that changes nothing writes nothing', w() === w0, w() - w0);
  const key1 = n.find(x => /Assam/.test(x.text)).key;
  rows[2][5] = 'Kerala'; await sync(); n = await city(O);
  ok('another city with no region is a new notification', n.some(x => /Kerala/.test(x.text) && x.key !== key1) && !n.some(x => /Assam/.test(x.text)));
  rows[2][5] = 'Mumbai'; await sync(); n = await city(O);
  ok('put right in the sheet: the notification goes, and Mumbai sees the pre-order', n.length === 1 && await sees(P.mseller) === 'Mira,Suraj', await sees(P.mseller));
  await must({ action: 'markDelivered', saleId: id('Blank'), fromStock: false }); ok('delivered: it goes too', !(await city(O)).length);

  // Email: hers alone, whichever of Requests, To Do and Help she turned on.
  for (const [who, v] of [[O, 'r'], [P.univ, 'rth'], [P.appdev, 'rth']]) await who({ action: 'setMyPref', key: 'mail', value: v });
  rows.push(['12/4/2026 1:00:00', 'Gopal', 'g@x.com', '5', '1', 'Nagpur', 'No', 'No']); await sync();
  const real = Date.now; Date.now = () => real() + 11 * 60e3;
  const mails = []; for (let i = 0; i < 3; i++) { await ask({ action: 'ping' }); await new Promise(z => setTimeout(z, 30));
    mails.push(...((await ask({ action: 'mailTake', secret: 'sh', max: 50 })).result || [])); }
  Date.now = real;
  const mine = mails.filter(m => /Nagpur/.test(m.subject));
  ok('one email about it, to the owner only', mine.length === 1 && mine[0].to === 'owner@example.com', JSON.stringify(mails.map(m => [m.to, m.subject])));

  t.forEach(([a, v, why]) => console.log((v ? 'PASS ' : 'FAIL ') + a + (v || why === undefined ? '' : ' — ' + why)));
  const bad = t.filter(x => !x[1]).length; console.log(bad ? bad + ' failed' : 'all ' + t.length + ' passed'); process.exitCode = bad ? 1 : 0;
})().catch(e => { console.error('STOPPED', e); process.exit(1); });
