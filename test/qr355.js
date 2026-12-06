/* b355 (Gita, 6 Dec): the order of the payment QR codes can be changed at any
   time by Event Leads and up (their own region's pages), never by a Seller. */
const path = require('path');
const ROOT = path.join(__dirname, '..');
require('child_process').execFileSync(process.execPath, [path.join(ROOT, 'server', 'build.cjs')], { stdio: 'ignore' });

(async () => {
  const quiet = console.log; console.log = () => {};
  const { DatabaseSync } = require('node:sqlite');
  const db = new DatabaseSync(':memory:');
  const sql = (s, ...p) => { const st = db.prepare(s); return /^\s*select/i.test(s) ? st.all(...p) : (st.run(...p), []); };
  const { makeServer } = await import(path.join(ROOT, 'server', 'src', 'core.js'));
  const srv = makeServer({ exec: sql, timeZone: 'UTC', fetchImpl: async () => { throw new Error('offline'); },
    googleClientId: 'c', adminEmails: 'owner@example.com' });
  console.log = quiet;
  const session = (tok, email) => sql('INSERT INTO session (token, email, exp, made) VALUES (?, ?, ?, ?)', tok, email, Date.now() + 864e5, Date.now());
  const ask = async p => JSON.parse(await srv.request({ postData: { contents: JSON.stringify(p) } }));
  const as = tok => p => ask(Object.assign({ s: tok }, p));
  session('own', 'owner@example.com'); session('rl', 'rl@example.com'); session('el', 'el@example.com'); session('sel', 'sel@example.com');
  const O = as('own'), R = as('rl'), E = as('el'), S = as('sel');
  const t = [];

  const SA = (await O({ action: 'getState' })).state.activeSeason;
  await O({ action: 'createRegion', season: SA, regionId: 'rg_it', whLoc: 'wh_it', name: 'Italy', currencies: 'EUR,USD' });
  await O({ action: 'createRegion', season: SA, regionId: 'rg_pl', whLoc: 'wh_pl', name: 'Poland', currencies: 'PLN,USD' });
  await O({ action: 'createEvent', season: SA, eventId: 'ev_r', name: 'Rome Fest', regionId: 'rg_it' });
  const img = 'data:image/png;base64,iVBORw0KGgo=';
  await O({ action: 'qrSave', season: SA, scope: 'SEASON', rows: [{ label: 'Wise', caption: '', src: img }, { label: 'Zelle', caption: '', src: img }] });
  await O({ action: 'qrSave', season: SA, scope: 'rg_it', rows: [{ label: 'Satispay', caption: '', src: img }] });
  for (const [email, role, placeId] of [['rl@example.com', 'RL', 'rg_it'], ['el@example.com', 'EL', 'ev_r'], ['sel@example.com', 'S', 'ev_r']])
    await O({ action: 'peopleAdd', email, name: email.split('@')[0], role, placeId });
  let st = (await O({ action: 'getState', season: SA })).state;
  const id = l => st.qr.find(q => q.label === l).id;
  const want = [id('Satispay'), id('Zelle'), id('Wise')];

  const r1 = await R({ action: 'qrOrder', season: SA, scope: 'rg_it', ids: want });
  t.push(['a Regional Lead puts their region\'s codes in a new order', r1.ok]);
  st = (await O({ action: 'getState', season: SA })).state;
  t.push(['…kept for that region: Satispay, Zelle, Wise', JSON.stringify(st.qrOrder.rg_it) === JSON.stringify(want)]);
  t.push(['…and the tour-wide order is untouched', !st.qrOrder.SEASON && st.qr.filter(q => q.scope === 'SEASON').map(q => q.label).join() === 'Wise,Zelle']);
  const r2 = await R({ action: 'qrOrder', season: SA, scope: 'rg_pl', ids: want });
  t.push(['…but not another region\'s', !r2.ok]);
  const e1 = await E({ action: 'qrOrder', season: SA, scope: 'rg_it', ids: want.slice().reverse() });
  t.push(['an Event Lead changes the order on their region\'s pages', e1.ok]);
  const es = (await E({ action: 'getState', season: SA })).state;
  t.push(['…and sees it', es && JSON.stringify(es.qrOrder.rg_it) === JSON.stringify(want.slice().reverse())]);
  const s1 = await S({ action: 'qrOrder', season: SA, scope: 'rg_it', ids: want });
  t.push(['a Seller cannot change the order', !s1.ok]);
  const e2 = await E({ action: 'qrSave', season: SA, scope: 'rg_it', rows: [] });
  t.push(['…and an Event Lead still cannot add or remove codes', !e2.ok]);
  const cl = await O({ action: 'closeLocation', season: SA, kind: 'region', id: 'rg_it', counts: [] });
  // (A Regional Lead's role ends when their region closes; Universal can still change it.)
  const r3 = await O({ action: 'qrOrder', season: SA, scope: 'rg_it', ids: want });
  t.push(['"at any time": the order can be changed at a closed region too', cl.ok && r3.ok]);
  const o1 = await O({ action: 'qrOrder', season: SA, scope: 'SEASON', ids: [id('Zelle'), id('Wise')] });
  st = (await O({ action: 'getState', season: SA })).state;
  t.push(['Universal sets the tour-wide page\'s order', o1.ok && JSON.stringify(st.qrOrder.SEASON) === JSON.stringify([id('Zelle'), id('Wise')])]);

  let bad = 0;
  t.forEach(([n, ok]) => { if (!ok) bad++; console.log((ok ? 'PASS' : 'FAIL'), n); });
  if (bad) process.exitCode = 1;
})().catch(e => { console.error(e); process.exit(1); });
