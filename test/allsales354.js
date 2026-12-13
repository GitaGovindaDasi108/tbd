/* b354 All Sales (Gita): every sales level, Global Level to events, like
   Universal on the sales side, but no Finance portal and none of Universal's
   own setup (wording, menus, Permissions, People, links). */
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
  session('own', 'owner@example.com'); session('asa', 'ana@example.com');
  const O = p => ask(Object.assign({ s: 'own' }, p)), A = p => ask(Object.assign({ s: 'asa' }, p));
  const t = [];

  const SA = (await O({ action: 'getState' })).state.activeSeason;
  await O({ action: 'createRegion', season: SA, regionId: 'rg_it', whLoc: 'wh_it', name: 'Italy', currencies: 'EUR,USD' });
  await O({ action: 'setStockBulk', season: SA, location: 'wh_it', items: [{ bookId: 'sr_en', qty: 5 }], override: true });
  const choices = (await O({ action: 'peopleList' })).result.choices || [];
  t.push(['Universal can give "All Sales", everywhere', choices.some(c => c.role === 'AS' && c.name === 'All Sales' && c.places.length === 1 && c.places[0].id === '')]);
  const add = await O({ action: 'peopleAdd', email: 'ana@example.com', name: 'Ana', role: 'AS', placeId: '' });
  t.push(['…and it is given', add.ok]);

  const me = (await A({ action: 'me' })).result;
  t.push(['All Sales is not Universal', me.universal === false && me.grants.some(g => g.role === 'AS' && g.usable)]);
  t.push(['…sees no Net Sales (money after costs) by standard', me.netSales === false]);
  t.push(['…does not give logins or see People', me.seesPeople === false && me.givesLogins === false]);
  const st = await A({ action: 'getState', season: SA });
  t.push(['sees the whole sales app, marked All Sales', st.ok && st.state.allSales === true && st.state.regions.some(r => r.regionId === 'rg_it')]);
  const hq = await A({ action: 'setSeason', seasonId: 'HQ' });
  t.push(['…Global Level too', hq.ok && !!hq.state]);
  const sale = await A({ action: 'sell', season: SA, saleId: 'AS1', location: 'wh_it', bookId: 'sr_en', legs: [{ type: 'Cash', cur: 'EUR', amt: 35 }] });
  t.push(['…and can sell in any region', sale.ok]);
  const ev = await A({ action: 'createEvent', season: SA, regionId: 'rg_it', eventId: 'ev_x', name: 'Rome' });
  t.push(['…and set up events', ev.ok]);
  const fin = await A({ action: 'finData' });
  t.push(['no Finance portal: Finance figures are refused', !fin.ok && /Finance/.test(fin.error)]);
  const es = await O({ action: 'expSave', id: 'Xo1aaaaa', kind: 'record', location: 'rg_it', desc: 'Tape', cur: 'EUR', amt: 10 });
  const exp = await A({ action: 'expList', scope: 'all' });
  t.push(['(Finance does see that expense)', ((await O({ action: 'expList', scope: 'all' })).result || []).length === 1]);
  t.push(['…nor the Finance expense lists', exp.ok && Array.isArray(exp.result) && exp.result.length === 0]);
  const opts = await A({ action: 'expOptions' });
  t.push(['may still Add an Expense, at any place (Global Level included)', opts.ok && (opts.result.places || []).some(p => p.id === 'rg_hq')]);
  for (const [a, p] of [['permGet', {}], ['saveLabel', { key: 'x', text: 'y' }], ['setMenuOrder', { order: [] }], ['adminsList', {}]]) {
    const r = await A(Object.assign({ action: a, season: SA }, p));
    t.push([`Universal's own "${a}" is refused`, !r.ok]);
  }
  const pg = (await O({ action: 'permGet' })).result;
  t.push(['Permissions has an All Sales column', pg.roles.indexOf('AS') >= 0 && pg.names.AS === 'All Sales']);
  t.push(['…standard: sells, no money after costs, no Edit Wording, no practice space',
    pg.defaults.sell_books_take_pre_orders_r.AS === 'y' && pg.defaults.see_cost_totals_and_money_af.AS === 'n' &&
    pg.defaults.edit_wording.AS === 'n' && pg.defaults.use_the_practice_space.AS === 'n']);

  let bad = 0;
  t.forEach(([n, ok]) => { console.log((ok ? 'PASS ' : 'FAIL ') + n); if (!ok) bad++; });
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
