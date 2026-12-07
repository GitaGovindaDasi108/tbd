/* b359 Count at Close and reconciling (Gita, 6 Dec; practice). The inventory
   team counts the books and forwards them at once; the shortfall stays at the
   event to reconcile. The sales team counts the money and answers each gap;
   what nobody can explain goes to the Regional Lead. */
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
  session('own', 'owner@example.com');
  const O = p => ask(Object.assign({ s: 'own' }, p));
  const t = [];
  const SA = (await O({ action: 'getState' })).state.activeSeason;
  const S = p => O(Object.assign({ season: SA }, p));
  await S({ action: 'createRegion', regionId: 'rg_md', whLoc: 'wh_md', name: 'Madurai', currencies: 'INR,USD' });
  await S({ action: 'createEvent', eventId: 'ev_mb', name: 'Mantra Beats', regionId: 'rg_md' });
  await S({ action: 'setStockBulk', location: 'ev_mb', items: [{ bookId: 'sr_en', qty: 5 }, { bookId: 'go_en', qty: 5 }, { bookId: 'we_en', qty: 3 }], override: true });
  await S({ action: 'sell', saleId: 'W1', location: 'ev_mb', bookId: 'we_en', legs: [{ type: 'Cash', cur: 'INR', amt: 600 }, { type: 'GPay', cur: 'INR', amt: 1900 }] });
  await S({ action: 'sell', saleId: 'P1', location: 'ev_mb', bookId: 'sr_en', legs: [{ type: 'Cash', cur: 'INR', amt: 2500 }], pending: true });

  // Inventory team: counted 5 Sri Radha (4 recorded -> +1), 4 Govardhana (5 -> -1), 2 Western (matches).
  const cc = await S({ action: 'closeCount', location: 'ev_mb', dest: 'wh_md', counts: { sr_en: 5, go_en: 4, we_en: 2 } });
  t.push(['Count at Close saves (' + (cc.error || 'ok') + ')', cc.ok]);
  let st = (await S({ action: 'getState' })).state;
  const q = (l, b) => { const r = (st.inventory || []).find(x => x.location === l && x.bookId === b); return r ? Number(r.qty) : 0; };
  t.push(['the counted books are forwarded at once', q('wh_md', 'sr_en') === 5 && q('wh_md', 'go_en') === 4 && q('wh_md', 'we_en') === 2]);
  t.push(['the missing Govardhana stays at the event to reconcile', q('ev_mb', 'go_en') === 1 && q('ev_mb', 'sr_en') === 0]);
  const rec = st.recon || [];
  t.push(['two gaps listed (Govardhana short, Sri Radha extra), and the count itself', rec.filter(r => r.kind === 'book').length === 2 && rec.some(r => r.kind === 'count' && r.dest === 'wh_md') && rec.some(r => r.bookId === 'go_en' && r.expected === 5 && r.counted === 4)
    && rec.some(r => r.bookId === 'sr_en' && r.expected === 4 && r.counted === 5)]);
  // b367: Reconcile is informational: only books still short at the event (and a Flag) keep it pending.
  t.push(['the event is pending closure while a book is still short there', ((st.outstanding || {}).ev_mb || {}).recon === 1]);
  await S({ action: 'reconNote', location: 'ev_mb', flag: true });
  st = (await S({ action: 'getState' })).state;
  t.push(['b367: a Flag is one note row, marked flagged, and counts as outstanding', (st.recon || []).filter(r => r.kind === 'note').length === 1
    && (st.recon || []).some(r => r.kind === 'note' && r.answer === 'flagged') && ((st.outstanding || {}).ev_mb || {}).recon === 2]);
  await S({ action: 'reconNote', location: 'ev_mb', text: 'box was wet' });
  await S({ action: 'reconNote', location: 'ev_mb', flag: false });
  st = (await S({ action: 'getState' })).state;
  t.push(['b367: …notes and flag share the row; removing the flag keeps the notes', (st.recon || []).filter(r => r.kind === 'note').length === 1
    && (st.recon || []).some(r => r.kind === 'note' && r.answer === '' && r.note === 'box was wet') && ((st.outstanding || {}).ev_mb || {}).recon === 1]);
  const bad = await S({ action: 'closeCount', location: 'ev_mb', dest: 'ev_mb', counts: {} });
  t.push(['books must go somewhere else', !bad.ok]);

  // Sales team counts money: cash 600 short, GPay 600 over.
  const rp = await S({ action: 'reconPay', location: 'ev_mb', items: [{ ptype: 'Cash', cur: 'INR', expected: 600, counted: 0 }, { ptype: 'GPay', cur: 'INR', expected: 1900, counted: 2500 }] });
  t.push(['the money count saves (' + (rp.error || 'ok') + ')', rp.ok]);
  st = (await S({ action: 'getState' })).state;
  const cash = st.recon.find(r => r.kind === 'pay' && r.ptype === 'Cash');
  const gpay = st.recon.find(r => r.kind === 'pay' && r.ptype === 'GPay');
  const fix = await S({ action: 'reconFix', location: 'ev_mb', id: cash.id, fix: { type: 'paytype', saleId: 'W1', legs: [{ type: 'GPay', cur: 'INR', amt: 2500 }], alsoIds: [gpay.id] } });
  t.push(['one tap corrects the Western payment (' + (fix.error || 'ok') + ')', fix.ok]);
  st = (await S({ action: 'getState' })).state;
  const w = st.sales.find(x => x.saleId === 'W1');
  t.push(['…the sale is now GPay 2,500', w.p1type === 'GPay' && Number(w.p1amt) === 2500 && !w.p2type]);
  t.push(['…and the cash and GPay gaps close together', st.recon.find(r => r.id === cash.id).status === 'done' && st.recon.find(r => r.id === gpay.id).status === 'done']);

  const gov = st.recon.find(r => r.bookId === 'go_en');
  const g = await S({ action: 'reconFix', location: 'ev_mb', id: gov.id, fix: { type: 'gift', cur: 'INR', text: 'given to the pujari' } });
  t.push(['the missing book recorded as a gift (' + (g.error || 'ok') + ')', g.ok]);
  st = (await S({ action: 'getState' })).state;
  t.push(['…a gift sale exists and the shortfall is gone', st.sales.some(x => x.bookId === 'go_en' && x.p1type === 'Gift') && q('ev_mb', 'go_en') === 0
    && st.recon.find(r => r.id === gov.id).status === 'done']);

  const sr = st.recon.find(r => r.bookId === 'sr_en');
  const ld = await S({ action: 'reconFix', location: 'ev_mb', id: sr.id, fix: { type: 'lead', text: '' } });
  st = (await S({ action: 'getState' })).state;
  t.push(['"I don\'t know" sends it to the Regional Lead', ld.ok && st.recon.find(r => r.id === sr.id).status === 'lead']);
  const ac = await S({ action: 'reconFix', location: 'ev_mb', id: sr.id, fix: { type: 'accept', text: 'an old copy found in a box' } });
  st = (await S({ action: 'getState' })).state;
  t.push(['the Regional Lead (or above) accepts it', ac.ok && st.recon.find(r => r.id === sr.id).status === 'done']);
  t.push(['nothing left to reconcile', !((st.outstanding || {}).ev_mb || {}).recon]);

  // Closed event: answers still allowed.
  await S({ action: 'closeCount', location: 'ev_mb', dest: 'wh_md', counts: {} });
  await S({ action: 'closeLocation', kind: 'event', id: 'ev_mb', counts: {} });
  await S({ action: 'reconPay', location: 'ev_mb', items: [{ ptype: 'Cash', cur: 'INR', expected: 0, counted: -100 }] });
  st = (await S({ action: 'getState' })).state;
  const c2 = st.recon.find(r => r.kind === 'pay' && r.status === 'open');
  const ch = await S({ action: 'reconFix', location: 'ev_mb', id: c2.id, fix: { type: 'change', amt: 100, cur: 'INR', text: 'change for a GPay overpayment' } });
  t.push(['gaps can be answered after the event is closed (' + (ch.error || 'ok') + ')', ch.ok]);
  st = (await S({ action: 'getState' })).state;
  t.push(['…change given is a cash entry at the event', (st.cash || []).some(c => c.toAcct === 'ev_mb' && Number(c.amt) === -100 && c.purpose === 'RECON')]);

  // b370: a screenshot comes off a saved count; one row changes, and ↶ brings it back.
  await S({ action: 'reconPay', location: 'ev_mb', items: [{ id: 'pz', ptype: 'PhonePe', cur: 'INR', expected: 0, counted: 300, files: 'n_aaaa1111 n_bbbb2222' }] });
  st = (await S({ action: 'getState' })).state;
  const pz = st.recon.find(r => r.kind === 'pay' && r.ptype === 'PhonePe');
  const fd = await S({ action: 'reconFileDel', location: 'ev_mb', id: pz.id, file: 'n_aaaa1111' });
  st = (await S({ action: 'getState' })).state;
  t.push(['b370: a screenshot is deleted from a saved count (' + (fd.error || 'ok') + ')', fd.ok && st.recon.find(r => r.id === pz.id).files === 'n_bbbb2222' && Number(st.recon.find(r => r.id === pz.id).counted) === 300]);
  const wrong = await S({ action: 'reconFileDel', location: 'ev_other', id: pz.id, file: 'n_bbbb2222' });
  t.push(['b370: …only from a count at the event named', !wrong.ok]);
  const un = await S({ action: 'undoLast' });
  st = (await S({ action: 'getState' })).state;
  t.push(['b370: …and ↶ puts it back (' + (un.error || 'ok') + ')', un.ok && st.recon.find(r => r.id === pz.id).files === 'n_aaaa1111 n_bbbb2222']);

  let bad2 = 0;
  t.forEach(([n, ok]) => { console.log((ok ? 'ok   ' : 'FAIL ') + n); if (!ok) bad2++; });
  console.log(bad2 ? bad2 + ' failed' : 'all passed');
  process.exit(bad2 ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
