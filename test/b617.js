/* node test/b617.js   (real server code)
   b617 (Gita, 27 Dec 2026 8:07 AM IST): "I need to give anyone this permission, even if they aren't on an admin level."
   Anyone at the place or above can be the Cash or Digital payments person, and then sees and sends that part. */
const path = require('path'), ROOT = path.join(__dirname, '..');
require('child_process').execFileSync(process.execPath, [path.join(ROOT, 'server', 'build.cjs')], { stdio: 'ignore' });
(async () => {
  const { DatabaseSync } = require('node:sqlite'), db = new DatabaseSync(':memory:');
  const sql = (s, ...p) => { const st = db.prepare(s); return /^\s*select/i.test(s) ? st.all(...p) : (st.run(...p), []); };
  const { makeServer } = await import(path.join(ROOT, 'server', 'src', 'core.js'));
  const srv = makeServer({ exec: sql, timeZone: 'UTC', fetchImpl: async () => { throw new Error('offline'); }, googleClientId: 'c', adminEmails: 'owner@example.com', practice: true });
  for (const w of ['owner', 'sel', 'rs']) sql('INSERT INTO session (token, email, exp, made) VALUES (?, ?, ?, ?)', w, w + '@example.com', Date.now() + 864e5, Date.now());
  const J = async (w, p) => JSON.parse(await srv.request({ postData: { contents: JSON.stringify(Object.assign({}, p, { s: w })) } }));
  const t = [], ck = (n, ok) => t.push([n, !!ok]);
  const st0 = (await J('owner', { action: 'getState' })).state, SA = st0.activeSeason;
  const A = async (w, p) => J(w, Object.assign({ season: SA }, p));
  const O = async p => { const r = await A('owner', p); if (!r.ok) throw new Error(p.action + ': ' + r.error); return r; };
  await O({ action: 'createRegion', regionId: 'rg_d', whLoc: 'wh_d', name: 'Delhi', currencies: 'INR' });
  await O({ action: 'createEvent', eventId: 'ev_n', name: 'Noida', regionId: 'rg_d' });
  await O({ action: 'peopleAdd', email: 'sel@example.com', name: 'Sel', role: 'S', placeId: 'ev_n' });
  await O({ action: 'peopleAdd', email: 'rs@example.com', name: 'RegSel', role: 'RS', placeId: 'rg_d' });
  const names = async part => ((await A('owner', Object.assign({ action: 'reconPeople', location: 'ev_n' }, part ? { part } : {}))).result || []).map(x => x.email);
  const lead = await names(''), cash = await names('cash');
  ck('the person in charge is still picked from the leads (' + lead.join(',') + ')', lead.indexOf('sel@example.com') < 0);
  ck('Cash can be anyone here: the event Seller and the Regional Seller (' + cash.join(',') + ')', cash.indexOf('sel@example.com') >= 0 && cash.indexOf('rs@example.com') >= 0);
  let r = await A('owner', { action: 'reconOwner', location: 'ev_n', part: 'cash', email: 'sel@example.com', name: 'Sel' });
  ck('a Seller is made the Cash person (' + (r.error || 'ok') + ')', r.ok);
  r = await A('owner', { action: 'reconOwner', location: 'ev_n', email: 'sel@example.com', name: 'Sel' });
  ck('…but not the person in charge', !r.ok);
  r = await A('owner', { action: 'reconOwner', location: 'ev_n', part: 'digital', email: 'rs@example.com', name: 'RegSel' });
  ck('a Regional Seller is made the Digital person', r.ok);
  await O({ action: 'reconPay', location: 'ev_n', items: [{ id: 'p0', ptype: 'Cash', cur: 'INR', expected: 0, counted: 0, files: '' }] });
  const recOf = async w => ((await A(w, { action: 'getState' })).state.recon || []).filter(x => x.location === 'ev_n').map(x => x.kind);
  const sr = await recOf('sel');
  ck('the Cash Seller gets the money counts here (' + sr.join(',') + ')', sr.indexOf('pay') >= 0);
  const acts = [{ action: 'reconPay', location: 'ev_n', items: [{ id: 'p1', ptype: 'Cash', cur: 'INR', expected: 0, counted: 0, files: '' }] }];
  r = await A('sel', { action: 'rcHold', id: 'hs', location: 'ev_n', acts, sum: { part: 'cash' } });
  ck('the Cash Seller sends the cash for review (' + (r.error || 'ok') + ')', r.ok);
  await O({ action: 'reconOwner', location: 'ev_n', part: 'cash', email: '', name: '' });
  const sr2 = await recOf('sel');
  ck('once not the Cash person, the Seller sees no counts again (' + sr2.join(',') + ')', sr2.indexOf('pay') < 0);
  let bad = 0; t.forEach(([n, ok]) => { console.log((ok ? 'PASS ' : 'FAIL ') + n); if (!ok) bad++; });
  console.log(bad ? bad + ' FAILED' : 'b617: all ' + t.length + ' passed'); process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
