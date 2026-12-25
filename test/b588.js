/* node test/b588.js   (real server code)
   b588 (Gita's live Build Note #10, 25 Dec 2026, practice first): in-house payment accounts. A lead says which accounts
   are in-house and whose the others are; the person reconciling asks the account holder (or, with no app login, the
   Regional Lead) to transfer to an in-house account; they send a screenshot and mark it transferred; it is marked received. */
const path = require('path'), ROOT = path.join(__dirname, '..');
require('child_process').execFileSync(process.execPath, [path.join(ROOT, 'server', 'build.cjs')], { stdio: 'ignore' });
(async () => {
  const { DatabaseSync } = require('node:sqlite'), db = new DatabaseSync(':memory:');
  const sql = (s, ...p) => { const st = db.prepare(s); return /^\s*select/i.test(s) ? st.all(...p) : (st.run(...p), []); };
  const { makeServer } = await import(path.join(ROOT, 'server', 'src', 'core.js'));
  const srv = makeServer({ exec: sql, timeZone: 'UTC', fetchImpl: async () => { throw new Error('offline'); }, googleClientId: 'c', adminEmails: 'owner@example.com', practice: true });
  const who = { owner: '', lead: 'RL', anshu: 'S', sel: 'S' };
  Object.keys(who).forEach(w => sql('INSERT INTO session (token, email, exp, made) VALUES (?, ?, ?, ?)', w, w + '@example.com', Date.now() + 864e5, Date.now()));
  const J = async (w, p) => JSON.parse(await srv.request({ postData: { contents: JSON.stringify(Object.assign({}, p, { s: w })) } }));
  const t = [], ck = (n, ok) => t.push([n, !!ok]);
  const st0 = (await J('owner', { action: 'getState' })).state, SA = st0.activeSeason;
  const A = async (w, p) => { const r = await J(w, Object.assign({ season: SA }, p)); if (!r.ok) throw new Error(w + ' ' + p.action + ': ' + r.error); return r; }, O = p => A('owner', p);
  await O({ action: 'createRegion', regionId: 'rg_d', whLoc: 'wh_d', name: 'Delhi', currencies: 'INR' });
  await O({ action: 'createEvent', eventId: 'ev_n', name: 'Noida', regionId: 'rg_d' });
  for (const [e, role] of Object.entries(who)) if (role) await O({ action: 'peopleAdd', email: e + '@example.com', name: e, role, placeId: role === 'RL' ? 'rg_d' : 'ev_n' });
  const S = async w => (await A(w || 'owner', { action: 'getState' })).state;
  const notes = async w => { const r = await J(w, { action: 'notices' }); const l = (r.result && (r.result.items || r.result)) || []; return (Array.isArray(l) ? l : []).filter(n => n.kind === 'paytx'); };

  ck('a seller cannot say whose accounts are whose', !(await J('sel', { action: 'setPayAcct', type: 'Kubera Gpay', inhouse: 1, season: SA })).ok);
  await A('lead', { action: 'setPayAcct', type: 'Kubera Gpay', inhouse: 1 });
  await A('lead', { action: 'setPayAcct', type: 'Anshu Gpay', owner: 'anshu@example.com', ownerName: 'Anshu' });
  await A('lead', { action: 'setPayAcct', type: 'Street Gpay', outside: 1 });
  const acct = (await S()).payAcct || {};
  ck('the accounts are kept: in-house, an app user\'s, someone without the app', acct['kubera gpay'].inhouse && acct['anshu gpay'].owner === 'anshu@example.com' && acct['street gpay'].outside);
  ck('a seller cannot ask for a transfer', !(await J('sel', { action: 'payTxAsk', id: 'pX', location: 'ev_n', fromType: 'Anshu Gpay', cur: 'INR', amt: 2500, toType: 'Kubera Gpay', season: SA })).ok);
  ck('only to an in-house account', !(await J('lead', { action: 'payTxAsk', id: 'pY', location: 'ev_n', fromType: 'Anshu Gpay', cur: 'INR', amt: 2500, toType: 'Street Gpay', season: SA })).ok);
  await A('lead', { action: 'payTxAsk', id: 'p1', location: 'ev_n', fromType: 'Anshu Gpay', cur: 'INR', amt: 2500, toType: 'Kubera Gpay' });
  await A('lead', { action: 'payTxAsk', id: 'p2', location: 'ev_n', fromType: 'Street Gpay', cur: 'INR', amt: 700, toType: 'Kubera Gpay' });
  let n = await notes('anshu');
  ck('Anshu is asked in the bell', n.some(x => x.id === 'p1' && x.step === 'send' && /transfer/.test(x.text)));
  ck('Anshu is not asked about an account that is not theirs', !n.some(x => x.id === 'p2'));
  n = await notes('lead');
  ck('the Regional Lead is asked for the account of someone without the app', n.some(x => x.id === 'p2' && x.step === 'send'));
  ck('someone else cannot mark it transferred', !(await J('sel', { action: 'payTxSent', id: 'p1', shot: 'n_abcdefgh12', season: SA })).ok);
  ck('a screenshot is needed', !(await J('anshu', { action: 'payTxSent', id: 'p1', shot: '', season: SA })).ok);
  await A('anshu', { action: 'payTxSent', id: 'p1', shot: 'n_abcdefgh12' });
  n = await notes('lead');
  ck('the person who asked sees it transferred, with the screenshot', n.some(x => x.id === 'p1' && x.step === 'recv' && /n_abcdefgh12/.test((x.lines || []).join(' '))));
  ck('and it has left Anshu\'s bell', !(await notes('anshu')).some(x => x.id === 'p1'));
  await A('lead', { action: 'payTxRecv', id: 'p1' });
  ck('Mark Received closes it', ((await S()).payTx || []).find(x => x.id === 'p1').status === 'received' && !(await notes('lead')).some(x => x.id === 'p1'));
  ck('Anshu sees their own request in their state', ((await S('anshu')).payTx || []).some(x => x.id === 'p1'));

  t.forEach(([nm, ok]) => console.log((ok ? 'PASS ' : 'FAIL ') + nm));
  console.log(t.every(x => x[1]) ? 'b588: all ' + t.length + ' passed' : 'b588: ' + t.filter(x => !x[1]).length + ' FAILED');
  process.exit(t.every(x => x[1]) ? 0 : 1);
})().catch(e => { console.error('FAIL', e); process.exit(1); });
