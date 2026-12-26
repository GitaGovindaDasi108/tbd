/* b606 (Gita, 26 Dec 2026, "Yes to both"): live goes through the pre-order sheet Google hands in every 5 minutes only
   when the sheet, or anything saved in the app, changed since the last look; what was marked in the app still goes back
   to the sheet until the sheet has it. The real server code on Node's own SQLite, woken from sleep before each look. */
const path = require('path');
const ROOT = path.join(__dirname, '..');
require('child_process').execFileSync(process.execPath, [path.join(ROOT, 'server', 'build.cjs')], { stdio: 'ignore' });
(async () => {
  const say = console.log; console.log = () => {};
  const { DatabaseSync } = require('node:sqlite');
  const db = new DatabaseSync(':memory:');
  let R = 0;
  const exec = (sql, ...p) => { const st = db.prepare(sql);
    if (/^\s*select/i.test(sql)) { const r = st.all(...p); R += Math.max(1, r.length); return r; }
    st.run(...p); return []; };
  const { makeServer } = await import(path.join(ROOT, 'server', 'src', 'core.js'));
  let srv;
  const wake = () => { srv = makeServer({ exec, timeZone: 'UTC', fetchImpl: async () => { throw new Error('offline'); },
    googleClientId: 'c', adminEmails: 'owner@example.com', reportSecret: 'sh' }); };
  wake();
  const cf = p => JSON.parse(srv.answer({ postData: { contents: JSON.stringify(p) } }));
  const F = srv.app.PO_FEEDS_[0], SA = cf({ action: 'getState' }).state.activeSeason;
  const must = p => { const r = cf(Object.assign({ season: SA }, p)); if (!r.ok) throw new Error(p.action + ': ' + r.error); return r; };
  must({ action: 'createRegion', regionId: 'rg_d', whLoc: 'wh_d', name: 'Delhi', currencies: 'INR,USD' });
  must({ action: 'poSheetSet', seasonId: SA, bookId: 'sr_en', url: 'https://docs.google.com/spreadsheets/d/' + F.sheetId + '/edit', title: 'Pre-orders' });
  const header = ['Timestamp', 'Your Legal Name', 'Your Email', 'Your Phone number', 'Number of books', 'I will pick up the book in this city', 'payment', 'Book Handed over'];
  const line = (n, name, pay) => ['12/' + n + '/2026 1:00:00', name, name.toLowerCase() + '@example.com', '10' + n, '1', 'Delhi', pay || 'No', 'No'];
  const look = async rows => { wake(); R = 0;
    const r = JSON.parse(await srv.request({ postData: { contents: JSON.stringify({ action: 'poSheetFeed', secret: 'sh', sheetId: F.sheetId,
      header, rows, iso: rows.map(() => ''), rowNums: rows.map((x, i) => i + 2) }) } }));
    return Object.assign({ r: R, ok: r.ok }, r.result); };
  const sales = () => { srv.forget(); srv.app.sheetMemoClear_(); return srv.app.objectsOf_('_sales').filter(s => s.soldBy === 'Pre-order sheet'); };
  const t = [];
  const two = [line(1, 'Radha'), line(2, 'Gopal')];
  const a = await look(two);
  t.push(['the sheet\'s pre-orders come in (' + sales().length + ')', a.ok && a.changed === 2 && sales().length === 2]);
  const b = await look(two);
  t.push(['nothing changed: only a few rows are read (' + a.r + ', then ' + b.r + ')', b.ok && b.r < 25 && !b.back.length]);
  const three = two.concat([line(3, 'Lalita')]);
  const c = await look(three);
  t.push(['a new line comes in on the next look', c.changed === 1 && sales().length === 3]);
  must({ action: 'markPaid', saleId: sales().find(s => s.name === 'Radha').saleId, payType: 'Cash' });
  const d = await look(three), e = await look(three);
  t.push(['marked paid in the app: the sheet is told', d.back.length === 1 && d.back[0].pay === 'yes']);
  t.push(['…and told again until it has it', e.back.length === 1]);
  const paid = [line(1, 'Radha', 'yes')].concat(three.slice(1));
  const f = await look(paid), g = await look(paid);
  t.push(['…then the looks are light again (' + g.r + ')', !f.back.length && g.r < 25]);
  const h = await look(paid.slice(0, 2));
  t.push(['a line taken out of the sheet takes its pre-order out', h.changed === 1 && sales().length === 2]);
  console.log = say;
  let bad = 0;
  t.forEach(([n, ok]) => { if (!ok) bad++; console.log((ok ? 'PASS ' : 'FAIL ') + n); });
  console.log(bad ? bad + ' FAILED' : 'All clear.');
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error('STOPPED ' + (e && e.stack || e)); process.exit(1); });
