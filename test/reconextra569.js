/* node test/reconextra569.js   (real server code)
   b569 (Gita, 24 Dec 2026): more books counted in Reconcile than recorded: the note to the person in charge, and the
   special delete that puts no book back on the shelf. */
const path = require('path'), ROOT = path.join(__dirname, '..');
require('child_process').execFileSync(process.execPath, [path.join(ROOT, 'server', 'build.cjs')], { stdio: 'ignore' });
(async () => {
  const { DatabaseSync } = require('node:sqlite'), db = new DatabaseSync(':memory:');
  const sql = (s, ...p) => { const st = db.prepare(s); return /^\s*select/i.test(s) ? st.all(...p) : (st.run(...p), []); };
  const { makeServer } = await import(path.join(ROOT, 'server', 'src', 'core.js'));
  const srv = makeServer({ exec: sql, timeZone: 'UTC', fetchImpl: async () => { throw new Error('offline'); }, googleClientId: 'c', adminEmails: 'owner@example.com' });
  const who = { owner: '', lead: 'RL', inv: 'IN', evl: 'EL', sel: 'S', other: 'EL' };
  Object.keys(who).forEach(w => sql('INSERT INTO session (token, email, exp, made) VALUES (?, ?, ?, ?)', w, w + '@example.com', Date.now() + 864e5, Date.now()));
  const J = async (w, p) => JSON.parse(await srv.request({ postData: { contents: JSON.stringify(Object.assign({}, p, { s: w })) } }));
  const t = [], ck = (n, ok) => t.push([n, !!ok]);
  const st0 = (await J('owner', { action: 'getState' })).state, SA = st0.activeSeason, [B, C, C2] = st0.books.map(b => b.id);
  const A = async (w, p) => { const r = await J(w, Object.assign({ season: SA }, p)); if (!r.ok) throw new Error(w + ' ' + p.action + ': ' + r.error); return r; }, O = p => A('owner', p);
  await O({ action: 'createRegion', regionId: 'rg_it', whLoc: 'wh_it', name: 'Italy', currencies: 'EUR,USD' });
  for (const e of ['ev_r', 'ev_m']) await O({ action: 'createEvent', eventId: e, name: e === 'ev_r' ? 'Rome' : 'Milan', regionId: 'rg_it' });
  for (const [e, role] of Object.entries(who)) if (role) await O({ action: 'peopleAdd', email: e + '@example.com', name: e, role, placeId: role === 'EL' || role === 'S' ? 'ev_r' : 'rg_it' });
  await O({ action: 'adjustStockBulk', location: 'ev_r', items: [{ bookId: B, delta: 6 }, { bookId: C, delta: 1 }, { bookId: C2, delta: 3 }], override: true });
  const sell = (id, b, ev) => A('sel', { action: 'sell', saleId: id, location: ev || 'ev_r', bookId: b, legs: [{ type: 'Cash', cur: 'EUR', amt: 10 }], override: true });
  for (const i of [1, 2, 3]) await sell('s' + i, B);
  await sell('c1', C);                                              // the app now has none of this title
  const S = async () => (await O({ action: 'getState' })).state;
  const qty = async (b, l) => (((await S()).inventory || []).find(i => i.location === (l || 'ev_r') && i.bookId === b) || {}).qty || 0;
  const gap = async b => ((await S()).recon || []).filter(r => r.kind === 'book' && r.bookId === b && r.status !== 'done').map(r => r.counted - r.expected).join();
  const notes = async w => { const r = await J(w, { action: 'notices' }), l = r.result && (r.result.items || r.result) || r.items || []; return (Array.isArray(l) ? l : []).filter(n => n.kind === 'extrasale'); };
  const c0 = await qty(C);
  const count = (w, counts) => A(w, { action: 'closeCount', location: 'ev_r', dest: 'ev_r', keep: true, counts, ids: {} });
  await count('inv', { [B]: 5 });
  ck('the extras are on the shelf: 5, and listed: 2', await qty(B) === 5 && await gap(B) === '2');
  const nm = st0.books.find(b => b.id === B).name, row = async () => (await S()).recon.find(r => r.kind === 'book' && r.bookId === B && r.status !== 'done') || {};
  for (const [w, on] of [['lead', 1], ['evl', 1], ['inv', 0], ['sel', 0]]) { const n = await notes(w); ck(`nobody chosen: ${w} ${on ? 'gets' : 'does not get'} the note`, n.length === on); }
  await O({ action: 'reconOwner', location: 'ev_r', email: 'other@example.com', name: 'other' });
  const n1 = await notes('other'); ck('the person in charge gets it: ' + (n1[0] || {}).text, n1.length === 1 && n1[0].text === `Possible logging error for ${nm}. Please investigate if 2 entries need to be deleted.`);
  ck('then only they do', !(await notes('lead')).length && !(await notes('evl')).length && !(await notes('inv')).length);
  await count('inv', { [B]: 5 }); ck('counted again the same: still 5 there, still 2 extra', await qty(B) === 5 && await gap(B) === '2');
  await count('inv', { [B]: 4 }); ck('one fewer: 4 there, 1 extra, and her words', await qty(B) === 4 && await gap(B) === '1' && (await notes('other'))[0].text === `Possible logging error for ${nm}. Please investigate if one entry needs to be deleted.`);
  await count('inv', { [B]: 2 }); ck('short: the records stay at 3, 1 missing, no note', await qty(B) === 3 && await gap(B) === '-1' && !(await notes('other')).length);
  await count('inv', { [B]: 5 }); ck('back to 5: 2 extra', await qty(B) === 5 && await gap(B) === '2');
  const del = async (w, saleId) => J(w, { action: 'reconExtraDel', season: SA, location: 'ev_r', id: (await row()).id, saleId });
  for (const w of ['inv', 'sel', 'evl']) { const r = await del(w, 's1'); ck(`${w} cannot use the special delete (${r.error})`, !r.ok); }
  const wrong = await del('other', 'c1'); ck('nor can it take another title’s sale (' + wrong.error + ')', !wrong.ok && await qty(C) === c0);
  let r = await del('other', 's1'); ck('person in charge: the sale goes, still 5 on the shelf, 1 left', r.ok && await qty(B) === 5 && await gap(B) === '1' && !(await S()).sales.some(s => s.saleId === 's1'));
  const u = await J('other', { action: 'undoLast', season: SA }); ck('↶: the sale is back, still 5, 2 extra ' + (u.error || ''), u.ok && await qty(B) === 5 && await gap(B) === '2' && (await S()).sales.some(s => s.saleId === 's1'));
  await del('other', 's1');
  await A('sel', { action: 'deleteSale', saleId: 's3' }); ck('the ordinary Delete is as it was: the book goes back, 6, the note stays', await qty(B) === 6 && await gap(B) === '1' && (await notes('other')).length === 1);
  // A book of a multi-book sale: its share goes, what the sale still owes stays with the others.
  await A('sel', { action: 'sellBundle', location: 'ev_r', bundleId: 'Bx1', keepBundleId: 'Bx1', items: [{ bookId: B }, { bookId: C2 }], legs: [{ type: 'Cash', cur: 'EUR', amt: 30 }], dueamt: 5, duecur: 'EUR', name: 'Asha', override: true });
  const mem = (await S()).sales.filter(s => s.bundle === 'Bx1'), mb = mem.find(s => s.bookId === B); ck('a multi-book sale to try', mem.length === 2 && !!mb);
  const q0 = await qty(B); r = await del('lead', (mb || {}).saleId); const rest = (await S()).sales.filter(s => s.bundle === 'Bx1');
  ck('a lead above, one book of it: the other book and the 5 € owed stay, nothing on the shelf ' + (r.error || ''), r.ok && rest.length === 1 && Number(rest[0].dueamt) === 5 && await qty(B) === q0);
  ck('all settled: the note is gone', await gap(B) === '' && !(await notes('other')).length);
  await count('inv', { [B]: q0 + 1 }); r = await del('other', ''); ck('None of these: the note goes, the books and sales stay', r.ok && await gap(B) === '' && await qty(B) === q0 + 1 && !(await notes('other')).length);
  t.forEach(([n, ok]) => console.log((ok ? 'PASS ' : 'FAIL ') + n));
  const f = t.filter(x => !x[1]).length; console.log(f ? f + ' failed' : 'all ' + t.length + ' passed'); process.exitCode = f ? 1 : 0;
})().catch(e => { console.error('STOPPED', e); process.exit(1); });
