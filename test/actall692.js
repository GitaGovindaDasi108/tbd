/* node test/actall692.js   (real server code)
   b692 (Gita, 29 Dec 2026, 1:43 PM IST: "the activity log shoudl record EVERYTHING"): sales, deletions, cash handed over, roles,
   own settings, messages in a call for help and saved reconciliations are in the Activity Log, in words that say what they
   were; each role sees only what it looks after; and a deletion can be taken back from there. */
const path = require('path'), ROOT = path.join(__dirname, '..');
require('child_process').execFileSync(process.execPath, [path.join(ROOT, 'server', 'build.cjs')], { stdio: 'ignore' });
(async () => {
  const { DatabaseSync } = require('node:sqlite'), db = new DatabaseSync(':memory:');
  const sql = (s, ...p) => { const st = db.prepare(s); return /^\s*select/i.test(s) ? st.all(...p) : (st.run(...p), []); };
  const { makeServer } = await import(path.join(ROOT, 'server', 'src', 'core.js'));
  const srv = makeServer({ exec: sql, timeZone: 'UTC', fetchImpl: async () => { throw new Error('offline'); }, googleClientId: 'c', adminEmails: 'owner@example.com', practice: false });
  const who = { owner: null, u: ['U', ''], as: ['AS', ''], ll: ['LL', ''], rl: ['RL', 'rg_d'], rx: ['RL', 'rg_m'], ri: ['RI', 'rg_d'], el: ['EL', 'ev_n'], s: ['S', 'ev_n'] };
  for (const w of Object.keys(who)) sql('INSERT INTO session (token, email, exp, made) VALUES (?, ?, ?, ?)', w, w + '@example.com', Date.now() + 864e5, Date.now());
  const J = async (w, p) => JSON.parse(await srv.request({ postData: { contents: JSON.stringify(Object.assign({}, p, { s: w })) } }));
  const t = [], ck = (n, ok) => t.push([n, !!ok]);
  const st0 = (await J('owner', { action: 'getState' })).state, SA = st0.activeSeason, bk = st0.books[0], b2 = st0.books[1];
  const A = async (w, p) => { const r = await J(w, Object.assign({ season: SA }, p)); if (!r.ok) throw new Error(w + ' ' + p.action + ': ' + r.error); return r; }, O = p => A('owner', p);
  await O({ action: 'saveSeason', name: 'Tour Two' }); const SB = (await O({ action: 'getState' })).state.seasons.find(x => x.name === 'Tour Two').seasonId;
  await O({ action: 'createRegion', regionId: 'rg_d', whLoc: 'wh_d', name: 'Delhi', currencies: 'INR' });
  await O({ action: 'createRegion', season: SB, regionId: 'rg_m', whLoc: 'wh_m', name: 'Mumbai', currencies: 'INR' });
  await O({ action: 'createEvent', eventId: 'ev_n', name: 'Noida', regionId: 'rg_d' });
  for (const [w, r] of Object.entries(who)) if (r) await O({ action: 'peopleAdd', email: w + '@example.com', name: 'P ' + w, role: r[0], placeId: r[1] });
  for (const [s, l] of [[SA, 'ev_n'], [SB, 'wh_m'], [SA, 'wh_d']]) await O({ action: 'adjustStockBulk', season: s, location: l, items: [{ bookId: bk.id, delta: 20 }, { bookId: b2.id, delta: 20 }], override: true, movePrefix: 'M' + l });
  const log = async w => { const r = await J(w, { action: 'activity' }); return r.ok ? r.result : null; }, has = (L, re) => (L || []).filter(e => re.test(e.text));
  const cash = [{ type: 'Cash', cur: 'INR', amt: 2500 }];
  await O({ action: 'sell', location: 'ev_n', bookId: bk.id, qty: 1, legs: cash, name: 'Buyer One', saleId: 'S1' });
  await O({ action: 'sell', location: 'ev_n', bookId: bk.id, qty: 1, legs: cash, name: 'Buyer Two', saleId: 'S2', isPreorder: true, type: 'PREORDER' });
  let L = await log('owner');
  ck('a sale is in the log, with the title, the buyer and the place', has(L, new RegExp('^Recorded a sale: .* for Buyer One at Noida')).length === 1);
  const kind = (await O({ action: 'getState' })).state.sales.find(x => x.saleId === 'S2').type;
  await O({ action: 'deleteSale', saleId: 'S2' }); L = await log('owner');
  const del = has(L, /^Deleted a .* for Buyer Two at Noida/)[0];
  ck('its deletion says what, for whom and where (' + (del || {}).text + ')', del && (kind === 'PREORDER' ? /pre-order/ : /sale/).test(del.text) && del.locs.includes('ev_n') && del.regions.includes('rg_d') && del.who);
  ck('with the payment beneath', del && del.facts.all.some(x => x[0] === 'Payment' && /2500 INR/.test(x[1])));
  // Cash, roles, own settings, a call for help, a reconciliation kept part-way, and the alerts.
  await A('s', { action: 'handoverCash', id: 'H1', location: 'ev_n', toId: 'el@example.com', toName: 'P el', amounts: { INR: 2500 } });
  await A('el', { action: 'handoverAnswer', id: 'H1', accept: true });
  await A('s', { action: 'setMyPref', key: 'promCur', value: 'INR' });
  await A('s', { action: 'supportRequest', id: 'Q1', toPerson: 'owner@example.com', toName: 'Owner', subject: 'Help', text: 'SECRETWORDS one' });
  await A('s', { action: 'supportMsg', id: 'Q1', mid: 'm1', text: 'SECRETWORDS two' });
  await A('rl', { action: 'rcDraft', location: 'ev_n', draft: { page: 'x' } });
  await O({ action: 'lowStockSet', review: 9, critical: 3, reviewTo: [], critTo: [] });
  const g = (await O({ action: 'peopleList' })).result, gid = [0, (function f(o) { if (!o || typeof o !== 'object') return ''; if (/^g/.test(o.id || '') && o.role === 'RL' && o.placeId === 'rg_m') return o.id; for (const k of Object.keys(o)) { const x = f(o[k]); if (x) return x; } return ''; })(g)];
  if (gid[1]) await O({ action: 'peopleRemove', id: gid[1] });
  L = await log('owner');
  for (const [n, re] of [['cash handed over', /^Handed over 2500 INR cash to P el at Noida/], ['cash answered', /^Marked 2500 INR cash from .* as received at Noida/], ['own settings', /^Changed their prominent currency/],
    ['a message in a call for help', /^Wrote in a call for help/], ['a reconciliation kept part-way', /^Saved an unfinished reconciliation of Noida/], ['the low stock alerts', /^Changed the low stock alerts/], ['a role given', /^Gave P rl a role \(Regional Lead\)/]])
    ck('in the log: ' + n, has(L, re).length === 1 && !!has(L, re)[0].who);
  ck('a role taken away says whose and where', has(L, /^Took away Regional Lead \(Mumbai\) from P rx/).length === 1);
  ck('a message there never shows its words', !has(L, /SECRETWORDS two/).length);
  if (process.env.SHOW) L.forEach(e => console.log(e.action, '|', e.text));
  // Who sees what.
  const V = {}; for (const w of ['u', 'as', 'll', 'rl', 'ri', 's', 'el']) V[w] = await log(w);
  const sale = /Buyer One/, access = /a role|prominent currency|Wrote in a call/;
  ck('Universal sees everything', has(V.u, sale).length && has(V.u, access).length);
  ck('All Sales: the sales, not the roles', has(V.as, sale).length && !has(V.as, access).length);
  ck('Logistics and Inventory: neither (books only)', !has(V.ll, sale).length && !has(V.ll, access).length && !has(V.ri, sale).length && !has(V.ri, access).length);
  ck('the Regional Lead: the sales of the region, nothing of another', has(V.rl, sale).length && !has(V.rl, access).length && V.rl.every(e => e.regions.includes('rg_d')));
  ck('sellers and Event Leads have no log, as before', V.s === null && V.el === null);
  ck('Universal, who cannot open Permissions, is not offered Delete on someone\'s settings', has(V.u, /prominent currency/).every(e => !e.canUndo) && has(L, /prominent currency/).every(e => !e.canUndo));
  ck('and the server refuses it', !(await J('u', { action: 'undoActivity', season: SA, id: has(L, /prominent currency/)[0].id })).ok);
  // Entries written before b692 (short words, no place) read the same; nothing is written to show them.
  const raw = db.prepare("SELECT t, seq, v FROM row WHERE t = '_activity'").all().find(r => JSON.parse(r.v).includes(del.id));
  const cols = JSON.parse(db.prepare("SELECT cols FROM tbl WHERE name = '_activity'").get().cols), v = JSON.parse(raw.v);
  v[cols.indexOf('text')] = 'Deleted a sale'; v[cols.indexOf('locs')] = ''; v[cols.indexOf('regions')] = '';
  db.prepare("UPDATE row SET v = ? WHERE t = '_activity' AND seq = ?").run(JSON.stringify(v), raw.seq);
  let writes = 0; const srv2 = makeServer({ exec: (s, ...p) => { if (/^\s*(insert|update|delete|replace)/i.test(s)) writes++; return sql(s, ...p); }, timeZone: 'UTC', fetchImpl: async () => { throw new Error('offline'); }, googleClientId: 'c', adminEmails: 'owner@example.com', practice: false });
  const J2 = async (w, p) => JSON.parse(await srv2.request({ postData: { contents: JSON.stringify(Object.assign({}, p, { s: w })) } }));
  await J2('owner', { action: 'activity' }); writes = 0;
  const old = (await J2('owner', { action: 'activity' })).result.find(e => e.id === del.id), oldRl = (await J2('rl', { action: 'activity' })).result.find(e => e.id === del.id);
  ck('an old "Deleted a sale" says what it was too', old && old.text === del.text && old.regions.includes('rg_d') && !!oldRl);
  ck('opening the log writes nothing (' + writes + ')', writes === 0);
  // Taken back from the log: the pre-order is there again, and the line says what was undone.
  const un = await J2('owner', { action: 'undoActivity', id: del.id, season: SA }), S3 = (await J2('owner', { action: 'getState', season: SA })).state;
  ck('Delete on it puts the pre-order back', un.ok && S3.sales.some(x => x.saleId === 'S2' && x.name === 'Buyer Two'));
  ck('and the log says which', (await J2('owner', { action: 'activity' })).result.some(e => /^Undid: Deleted a .*Buyer Two at Noida/.test(e.text) && e.regions.includes('rg_d')));
  const B = async p => { const r = await J2('owner', Object.assign({ season: SA }, p)); if (!r.ok) throw new Error(p.action + ': ' + r.error); return r; }, log2 = async () => (await B({ action: 'activity' })).result;
  // A spreadsheet pre-order deleted here, and since back through the sheet under a new id: never put back twice.
  const mk = id => B({ action: 'sell', location: 'ev_n', bookId: bk.id, qty: 1, legs: cash, name: 'Sheet  Buyer', saleId: id, isPreorder: true });
  await mk('poabcd_one_1'); await B({ action: 'deleteSale', saleId: 'poabcd_one_1' });
  const sh = has(await log2(), /^Deleted a pre-order: .*Sheet/)[0]; ck('a spreadsheet pre-order that is gone can be put back', sh && sh.canUndo);
  await mk('poabcd_two_1'); const sh2 = (await log2()).find(e => e.id === sh.id), no = await J2('owner', { action: 'undoActivity', season: SA, id: sh.id });
  ck('once back through the sheet, not a second time (' + no.error + ')', !sh2.canUndo && !no.ok && /already back/.test(no.error));
  // Everything the log holds from another season is sent, wherever the person is.
  ck('another season\'s entries are there from this one', has(await log('owner'), /Mumbai/).length > 0);
  const P = (await O({ action: 'activity', person: { name: '', id: 's@example.com' } })).result;
  ck('"Everything a person did" lists a handover once', has(P, /Handed over/).length === 1);
  t.forEach(([nm, ok]) => console.log((ok ? 'PASS ' : 'FAIL ') + nm));
  const f = t.filter(x => !x[1]).length; console.log(f ? 'actall692: ' + f + ' FAILED' : 'actall692: all ' + t.length + ' passed'); process.exit(f ? 1 : 0);
})().catch(e => { console.error('FAIL', e); process.exit(1); });
