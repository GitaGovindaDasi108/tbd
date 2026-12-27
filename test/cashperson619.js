/* node test/cashperson619.js   (real server code)
   b619 (Gita, 27 Dec 2026): the Cash Tracker by person. The person who reconciles a place's cash transfers it to Rasika
   whatever their role; leads and Finance too; nobody else. An event closes once all of its own cash is with Rasika. */
const path = require('path'), ROOT = path.join(__dirname, '..');
require('child_process').execFileSync(process.execPath, [path.join(ROOT, 'server', 'build.cjs')], { stdio: 'ignore' });
(async () => {
  const { DatabaseSync } = require('node:sqlite'), { makeServer } = await import(path.join(ROOT, 'server', 'src', 'core.js'));
  const mk = practice => { const db = new DatabaseSync(':memory:'); let wrote = 0;
    const sql = (s, ...p) => { const st = db.prepare(s); if (/^\s*select/i.test(s)) return st.all(...p); wrote += Number(st.run(...p).changes); return []; };
    const srv = makeServer({ exec: sql, timeZone: 'UTC', fetchImpl: async () => { throw new Error('offline'); }, googleClientId: 'c', adminEmails: 'owner@example.com', practice });
    for (const w of ['owner', 'cash', 'sel', 'rl', 'el', 'fin', 'fa', 'inv']) sql('INSERT INTO session (token, email, exp, made) VALUES (?, ?, ?, ?)', w, w + '@example.com', Date.now() + 864e5, Date.now());
    return { J: async (w, p) => JSON.parse(await srv.request({ postData: { contents: JSON.stringify(Object.assign({}, p, { s: w })) } })), wrote: () => wrote }; };
  const t = [], ck = (n, ok, why) => t.push([n + (ok ? '' : ' ' + JSON.stringify(why)), !!ok]);
  const X = mk(true), SA = (await X.J('owner', { action: 'getState' })).state.activeSeason, A = (w, p) => X.J(w, Object.assign({ season: SA }, p));
  const O = async p => { const r = await A('owner', p); if (!r.ok) throw new Error(p.action + ': ' + r.error); return r; };
  await O({ action: 'createRegion', regionId: 'rg_d', whLoc: 'wh_d', name: 'Delhi', currencies: 'INR,USD' });
  await O({ action: 'createRegion', regionId: 'rg_m', whLoc: 'wh_m', name: 'Mumbai', currencies: 'INR' });
  for (const [e, n, r] of [['ev_a', 'Noida', 'rg_d'], ['ev_b', 'Rohini', 'rg_d'], ['ev_m', 'Juhu', 'rg_m']]) await O({ action: 'createEvent', eventId: e, name: n, regionId: r });
  for (const [e, name, role, placeId] of [['cash', 'Cash Dasi', 'RS', 'rg_d'], ['sel', 'Sel', 'S', 'ev_a'], ['rl', 'Lead', 'RL', 'rg_d'], ['el', 'EvLead', 'EL', 'ev_a'], ['fin', 'Fin', 'F', ''], ['fa', 'FinA', 'FA', ''], ['inv', 'Inv', 'IN', 'rg_d']])
    await O({ action: 'peopleAdd', email: e + '@example.com', name, role, placeId });
  await O({ action: 'reconOwner', location: 'wh_d', part: 'cash', email: 'cash@example.com', name: 'Cash Dasi' });   // the whole region's
  const pay = (id, location, amt, cur) => O({ action: 'donate', saleId: id, location, legs: [{ type: 'Cash', cur: cur || 'INR', amt }] });
  await pay('d1', 'ev_a', 1000); await pay('d2', 'ev_a', 50, 'USD'); await pay('d3', 'ev_b', 700); await pay('d4', 'ev_m', 900); await pay('d5', 'wh_d', 300);
  const st = (await A('cash', { action: 'getState' })).state;
  ck('a Seller named for the region is told so at its events', (st.recon || []).some(r => r.location === 'wh_d' && r.kind === 'owner' && r.ptype === 'cash'), st.recon);
  let r = await A('cash', { action: 'cashState' }), R = r.result || {};
  ck('the Cash person reads the cash of their own region only', r.ok && R.sales.map(x => x.saleId).sort().join() === 'd1,d2,d3,d5' && !R.sales.some(x => 'name' in x || 'phone' in x), r.error || R.sales);
  r = await A('sel', { action: 'cashState' }); ck('another Seller reads nothing', r.ok && !r.result.sales.length && !r.result.cash.length && !r.result.events.length, r.result);
  for (const w of ['fin', 'fa', 'owner']) { r = await A(w, { action: 'cashState' }); ck(w + ' reads every season', r.ok && r.result.sales.length === 5, r.error); }
  const give = (w, items) => A(w, { action: 'cashPass', items });
  const it = (id, fromAcct, amt, toAcct, cur) => ({ id, fromAcct, toAcct: toAcct || 'BANK', cur: cur || 'INR', amt });
  for (const w of ['sel', 'inv', 'fa']) { r = await give(w, [it('x' + w, 'ev_a', 10)]); ck(w + ' cannot transfer', !r.ok); }
  r = await give('el', [it('xe', 'ev_b', 10)]); ck('an Event Lead cannot transfer another event’s cash', !r.ok);
  r = await give('rl', [it('xr', 'ev_m', 10)]); ck('a Regional Lead cannot transfer another region’s cash', !r.ok);
  r = await give('cash', [it('x1', 'ev_m', 10)]); ck('nor can the Cash person', !r.ok);
  r = await give('cash', [it('x2', 'ev_a', 400), it('x3', 'ev_b', 701)]); ck('more than is there is refused…', !r.ok, r);
  r = await give('cash', [it('x4', 'ev_a', 600), it('x5', 'ev_a', 600)]); ck('…also in two halves', !r.ok, r);
  r = await give('cash', [it('x6', 'BANK', 5, 'BANK_rg_d')]); ck('nothing comes out of Rasika’s', !r.ok);
  r = await give('owner', [it('x7', 'ev_a', 5, 'BANK_rg_m')]); ck('nor goes to another region', !r.ok);
  const cash = async () => (await A('owner', { action: 'getState' })).state.cash;
  ck('nothing of the refused ones was kept', !(await cash()).length);
  const w0 = X.wrote(); r = await give('cash', [it('c1', 'ev_a', 1000), it('c2', 'ev_a', 50, 'BANK', 'USD'), it('c3', 'ev_b', 200)]); const wrote = X.wrote() - w0;
  ck('the Cash person transfers it all in one go', r.ok && (await cash()).length === 3 && (await cash()).every(c => c.by === 'Cash Dasi'), r.error);
  ck('few rows written (' + wrote + ')', wrote < 25);
  r = await give('cash', [it('c1', 'ev_a', 1000)]); ck('sent twice, it counts once', (await cash()).length === 3, r);
  r = await give('cash', [it('c4', 'wh_d', 300, 'BANK_rg_d')]); ck('a warehouse’s cash goes to the Cash person', r.ok, r.error);
  r = await give('cash', [it('c5', 'BANK_rg_d', 100)]); ck('and from them to Rasika', r.ok, r.error);
  r = await give('rl', [it('c6', 'BANK_rg_d', 50)]); ck('a Regional Lead can too', r.ok, r.error);
  r = await X.J('fin', { action: 'cashPass', items: [it('c7', 'ev_m', 100)] }); ck('Finance can, anywhere', r.ok, r.error);
  const log = (await A('owner', { action: 'activity' })); const L = ((log.result || {}).items || log.result || []);
  const line = (Array.isArray(L) ? L : L.rows || []).find(x => /^Transferred 1200 INR and 50 USD/.test(x.text || ''));
  ck('the Activity Log says it in words (' + ((line || {}).text || '') + ')', line && /to Rasika \(from Noida, Rohini\)/.test(line.text));
  if (line) { r = await A('owner', { action: 'undoActivity', id: line.id }); ck('one Undo takes the whole transfer back', r.ok && !(await cash()).some(c => /^c[123]$/.test(c.id)), r.error); }
  const Y = mk(false); r = await Y.J('owner', { action: 'cashState' }); ck('live has it too (b626)', r.ok, r.error);
  r = await Y.J('owner', { action: 'cashPass', items: [it('z', 'ev_a', 1)] }); ck('live: the transfer answers, and an unknown place is refused', !r.ok && /Choose whose cash/.test(r.error || ''), r);
  let bad = 0; t.forEach(([n, ok]) => { console.log((ok ? 'PASS ' : 'FAIL ') + n); if (!ok) bad++; });
  console.log(bad ? bad + ' FAILED' : 'cashperson619: all ' + t.length + ' passed'); process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
