/* node test/reconextra569.js   (real server code)
   b569 (Gita, 24 Dec 2026: "Add the extra title, send a note to the person in charge of reconcilation that someone
   logged an extra sale that needs to be deleted."): more books counted than recorded, the note, and the sale deleted. */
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
  const st0 = (await J('owner', { action: 'getState' })).state, SA = st0.activeSeason, [B, C, D] = st0.books.map(b => b.id);
  const A = async (w, p) => { const r = await J(w, Object.assign({ season: SA }, p)); if (!r.ok) throw new Error(w + ' ' + p.action + ': ' + r.error); return r; }, O = p => A('owner', p);
  await O({ action: 'createRegion', regionId: 'rg_it', whLoc: 'wh_it', name: 'Italy', currencies: 'EUR,USD' });
  for (const e of ['ev_r', 'ev_m']) await O({ action: 'createEvent', eventId: e, name: e === 'ev_r' ? 'Rome' : 'Milan', regionId: 'rg_it' });
  for (const [e, role] of Object.entries(who)) if (role) await O({ action: 'peopleAdd', email: e + '@example.com', name: e, role, placeId: role === 'EL' || role === 'S' ? 'ev_r' : 'rg_it' });
  await O({ action: 'adjustStockBulk', location: 'ev_r', items: [{ bookId: B, delta: 6 }, { bookId: C, delta: 1 }], override: true });
  const sell = (id, b, ev) => A('sel', { action: 'sell', saleId: id, location: ev || 'ev_r', bookId: b, legs: [{ type: 'Cash', cur: 'EUR', amt: 10 }], override: true });
  for (const i of [1, 2, 3]) await sell('s' + i, B);
  await sell('c1', C);                                              // the app now has none of this title
  const S = async () => (await O({ action: 'getState' })).state;
  const qty = async (b, l) => (((await S()).inventory || []).find(i => i.location === (l || 'ev_r') && i.bookId === b) || {}).qty || 0;
  const gap = async b => ((await S()).recon || []).filter(r => r.kind === 'book' && r.bookId === b && r.status !== 'done').map(r => r.counted - r.expected).join();
  const notes = async w => { const r = await J(w, { action: 'notices' }), l = r.result && (r.result.items || r.result) || r.items || []; return (Array.isArray(l) ? l : []).filter(n => n.kind === 'extrasale'); };
  const c0 = await qty(C);
  // b569: Save at an event, the books staying there.
  const count = (w, counts) => A(w, { action: 'closeCount', location: 'ev_r', dest: 'ev_r', keep: true, counts, ids: {} });
  await count('inv', { [B]: 5, [C]: c0 + 1, [D]: 2 });
  ck('extras go onto the shelf: 5, ' + (c0 + 1) + ' and 2 of a title that was not listed', await qty(B) === 5 && await qty(C) === c0 + 1 && await qty(D) === 2);
  ck('each extra is listed (' + [await gap(B), await gap(C), await gap(D)] + ')', await gap(B) === '2' && await gap(C) === '1' && await gap(D) === '2');
  const nm = st0.books.find(b => b.id === B).name;
  for (const [w, on] of [['lead', 1], ['evl', 1], ['inv', 0], ['sel', 0]]) { const n = await notes(w); ck(`nobody chosen: ${w} ${on ? 'gets' : 'does not get'} the note`, (n.length === 3) === !!on && (on || !n.length)); }
  await O({ action: 'reconOwner', location: 'ev_r', email: 'other@example.com', name: 'other' });
  const n1 = await notes('other'); ck('the person in charge gets it: ' + (n1.find(n => n.text.includes(nm)) || {}).text, n1.length === 3 && n1.some(n => n.text === `Someone logged 2 extra sales of ${nm} that need to be deleted.`));
  ck('then only they do', !(await notes('lead')).length && !(await notes('evl')).length && !(await notes('inv')).length);
  // Counting again the same: nothing lost, nothing doubled.
  await count('inv', { [B]: 5 }); ck('counted again the same: still 5 there, still 2 extra, the others kept', await qty(B) === 5 && await gap(B) === '2' && await gap(C) === '1' && await gap(D) === '2');
  await count('inv', { [B]: 4 }); ck('counted again, one fewer: 4 there, 1 extra', await qty(B) === 4 && await gap(B) === '1');
  await count('inv', { [B]: 2 }); ck('counted again, short: the records stay at 3, 1 missing, no note for it', await qty(B) === 3 && await gap(B) === '-1' && !(await notes('other')).some(n => n.text.includes(nm)));
  await count('inv', { [B]: 5 }); ck('and back to 5: 2 extra', await qty(B) === 5 && await gap(B) === '2');
  // Deleting the extra sales: the copy is not put on the shelf twice.
  await O({ action: 'deleteSale', saleId: 's1' }); ck('first extra sale deleted: still 5 on the shelf, 1 extra left', await qty(B) === 5 && await gap(B) === '1' && (await notes('other')).some(n => /an extra sale of/.test(n.text) && n.text.includes(nm)));

  const u = await J('owner', { action: 'undoLast', season: SA }); ck('↶ on it: the sale is back, still 5, 2 extra ' + (u.error || ''), u.ok && await qty(B) === 5 && await gap(B) === '2' && (await S()).sales.some(s => s.saleId === 's1'));
  await O({ action: 'deleteSale', saleId: 's1' });
  await O({ action: 'deleteSale', saleId: 's2' }); ck('second one: still 5, settled, its note gone', await qty(B) === 5 && await gap(B) === '' && !(await notes('other')).some(n => n.text.includes(nm)));
  await O({ action: 'deleteSale', saleId: 's3' }); ck('a sale deleted after that goes back on the shelf as usual: 6', await qty(B) === 6);
  await sell('c2', C); await O({ action: 'deleteSale', saleId: 'c2' }); ck('a sale made after the count is an ordinary one', await qty(C) === c0 + 1 && await gap(C) === '1');
  // Editing a sale is not deleting it.
  const D1 = (await S()).recon.find(r => r.bookId === D && r.status !== 'done');
  const bad = await J('sel', { action: 'reconFix', season: SA, location: 'ev_r', id: D1.id, fix: { type: 'accept' } }); ck('a seller cannot accept the count', !bad.ok);
  await A('other', { action: 'reconFix', location: 'ev_r', id: D1.id, fix: { type: 'done', text: 'Sorted' } }); ck('Mark sorted: the note goes, the 2 books stay', await gap(D) === '' && await qty(D) === 2 && (await notes('other')).length === 1);
  t.forEach(([n, ok]) => console.log((ok ? 'PASS ' : 'FAIL ') + n));
  const f = t.filter(x => !x[1]).length; console.log(f ? f + ' failed' : 'all ' + t.length + ' passed'); process.exitCode = f ? 1 : 0;
})().catch(e => { console.error('STOPPED', e); process.exit(1); });
