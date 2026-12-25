/* b577 (Gita, 24 Dec 2026: "please make practice a lighter load, as I have it open quite often"): practice asks live
   for the pre-order sheet every 3 minutes, but goes through the pre-orders only when the sheet, or anything saved in
   practice, changed since the last look. The real server code on Node's own SQLite, woken from sleep before each look. */
const path = require('path');
const ROOT = path.join(__dirname, '..');
require('child_process').execFileSync(process.execPath, [path.join(ROOT, 'server', 'build.cjs')], { stdio: 'ignore' });

(async () => {
  const say = console.log; console.log = () => {};
  const { DatabaseSync } = require('node:sqlite');
  const db = new DatabaseSync(':memory:');
  let R = 0, W = 0;
  const exec = (sql, ...p) => { const st = db.prepare(sql);
    if (/^\s*select/i.test(sql)) { const r = st.all(...p); R += Math.max(1, r.length); return r; }
    W += Number(st.run(...p).changes) || 0; return []; };
  const { makeServer } = await import(path.join(ROOT, 'server', 'src', 'core.js'));
  let feed = {}, asked = 0;
  const fetchImpl = async (url, init) => {
    if (/live\.example/.test(url)) { const p = JSON.parse(init.body);
      if (p.action === 'poFeedGet') { asked++; return { ok: true, status: 200, text: async () => JSON.stringify({ ok: true, result: feed }) }; } }
    throw new Error('offline');
  };
  let srv;
  const wake = () => { srv = makeServer({ exec, timeZone: 'UTC', fetchImpl, googleClientId: 'c', adminEmails: 'owner@example.com',
    practice: true, liveUrl: 'https://live.example/', liveSecret: 'y'.repeat(40) }); };
  const cf = p => JSON.parse(srv.answer({ postData: { contents: JSON.stringify(p) } }));
  wake();
  srv.kv.setProp('practiceSeeded', '1');
  const F = srv.app.PO_FEEDS_[0];
  const SA = cf({ action: 'getState' }).state.activeSeason;
  const must = p => { const r = cf(Object.assign({ season: SA }, p)); if (!r.ok) throw new Error(p.action + ': ' + r.error); return r; };
  must({ action: 'createRegion', regionId: 'rg_d', whLoc: 'wh_d', name: 'Delhi', currencies: 'INR,USD' });
  must({ action: 'poSheetSet', seasonId: SA, bookId: 'sr_en', url: 'https://docs.google.com/spreadsheets/d/' + F.sheetId + '/edit', title: 'Pre-orders' });
  const header = ['Timestamp', 'Your Legal Name', 'Your Email', 'Your Phone number', 'Number of books', 'I will pick up the book in this city', 'payment', 'Book Handed over'];
  const line = (n, name, city) => ['12/' + n + '/2026 1:00:00', name, name.toLowerCase() + '@example.com', '10' + n, '1', city, 'No', 'No'];
  const sheet = (rows, at) => { feed = { [F.sheetId]: { at, header, rows, iso: rows.map(() => ''), rowNums: rows.map((r, i) => i + 2) } }; };
  const sales = () => { srv.forget(); srv.app.sheetMemoClear_(); return srv.app.objectsOf_('_sales').filter(s => s.soldBy === 'Pre-order sheet'); };
  // A look: 3 minutes on, the server asleep in between, every other hourly job already done.
  const look = async () => { wake();
    const was = JSON.parse(srv.kv.getProp('jobsAt') || '{}');
    srv.kv.setProp('jobsAt', JSON.stringify(Object.assign(was, { po: 0, mail: Date.now(), mailRev: srv.rev(), freeze: Date.now(), sweep: Date.now() })));
    wake(); R = 0; W = 0; asked = 0;
    await srv.request({ postData: { contents: JSON.stringify({ action: 'ping' }) } });
    return { r: R, w: W, asked }; };
  const t = [];
  sheet([line(1, 'Radha', 'Delhi'), line(2, 'Gopal', 'Delhi')], 1);
  const a = await look();
  t.push(['the first look brings in the sheet\'s pre-orders (' + sales().length + ')', a.asked === 1 && sales().length === 2]);
  const b = await look();
  t.push(['nothing changed: live is asked, and only a few rows are read (' + b.r + ' read, ' + b.w + ' written)', b.asked === 1 && b.r < 25 && b.w <= 1 && a.r > b.r]);
  sheet([line(1, 'Radha', 'Delhi'), line(2, 'Gopal', 'Delhi'), line(3, 'Lalita', 'Delhi')], 2);
  await look();
  t.push(['a new line in the sheet comes in on the next look', sales().length === 3]);
  const c = await look();
  t.push(['…and the look after that is light again (' + c.r + ' read)', c.r < 25]);
  must({ action: 'createRegion', regionId: 'rg_p', whLoc: 'wh_p', name: 'Pune', currencies: 'INR,USD' });
  const d = await look();
  t.push(['something saved in practice: the sheet is gone through again (' + d.r + ' read)', d.r > c.r]);
  t.push(['…once', (await look()).r < 25]);
  sheet([line(1, 'Radha', 'Pune'), line(2, 'Gopal', 'Delhi'), line(3, 'Lalita', 'Delhi')], 3);
  await look();
  t.push(['a city changed in the sheet moves its pre-order', sales().filter(s => s.location === 'wh_p').length === 1]);
  sheet([line(1, 'Radha', 'Pune'), line(3, 'Lalita', 'Delhi')], 4);
  await look();
  t.push(['a line taken out of the sheet takes its pre-order out', sales().length === 2]);
  console.log = say;
  let bad = 0;
  t.forEach(([n, ok]) => { if (!ok) bad++; console.log((ok ? 'ok   ' : 'FAIL ') + n); });
  console.log(bad ? bad + ' FAILED' : 'all clear');
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error('STOPPED ' + (e && e.stack || e)); process.exit(1); });
