/* b570 (Gita, 24 Dec 2026: "Ever action that is deisplayed in the app needs to be connected ot the person who did it ...
   We also need to be able to track the action back to the person."): who did it is kept on every stock movement, cost,
   hand-over and delivery with no row more written; older rows get the name their Activity Log line holds, once, and
   never a guess; one person's actions are found by sign-in, within what the asker may see; ↶ still works after. */
const path = require('path');
const ROOT = path.join(__dirname, '..');
require('child_process').execFileSync(process.execPath, [path.join(ROOT, 'server', 'build.cjs')], { stdio: 'ignore' });
(async () => {
  const { DatabaseSync } = require('node:sqlite');
  const db = new DatabaseSync(':memory:');
  let W = 0;
  const exec = (sql, ...p) => { const st = db.prepare(sql); if (/^\s*select/i.test(sql)) return st.all(...p); W += Number(st.run(...p).changes) || 0; return []; };
  const { makeServer } = await import(path.join(ROOT, 'server', 'src', 'core.js'));
  const mk = () => makeServer({ exec, timeZone: 'UTC', fetchImpl: async () => { throw new Error('offline'); }, googleClientId: 'c', adminEmails: 'owner@example.com' });
  let srv = mk();
  const login = (tok, mail) => exec('INSERT INTO session (token, email, exp, made) VALUES (?, ?, ?, ?)', tok, mail, Date.now() + 864e5, Date.now());
  const ask = async p => JSON.parse(await srv.request({ postData: { contents: JSON.stringify(p) } }));
  await ask({ action: 'ping' }); login('own', 'owner@example.com'); login('lead', 'lead@example.com');
  const t = [], A = p => ask(Object.assign({ s: 'own' }, p));
  const must = async p => { const r = await A(p); if (!r.ok) throw new Error(p.action + ': ' + r.error); return r; };
  const SA = (await must({ action: 'getState' })).state.activeSeason, S = { season: SA };
  await must({ action: 'setMyName', name: 'Gita One' });
  await must({ ...S, action: 'createRegion', regionId: 'rg_a', whLoc: 'wh_a', name: 'Alpha', currencies: 'INR,USD' });
  await must({ ...S, action: 'createRegion', regionId: 'rg_b', whLoc: 'wh_b', name: 'Beta', currencies: 'INR,USD' });
  const st = async s => (await ask({ s: s || 'own', ...S, action: 'getState' })).state;
  const B = (await st()).books[0].id;
  const g = await A({ action: 'peopleAdd', email: 'lead@example.com', name: 'Lead Two', role: 'RL', placeId: 'rg_a' });
  await A({ action: 'peopleAdd', email: 'inv@example.com', name: 'Books Three', role: 'IN', placeId: 'rg_b' }); login('inv', 'inv@example.com');
  if (!g.ok) throw new Error('peopleAdd: ' + g.error);
  const rows = n => { const c = JSON.parse(db.prepare('SELECT cols FROM tbl WHERE name = ?').get(n).cols); return db.prepare('SELECT seq, v FROM row WHERE t = ?').all(n).map(x => { const v = JSON.parse(x.v); return Object.assign({ _seq: x.seq }, Object.fromEntries(c.map((k, i) => [k, v[i]]))); }); };

  await must({ ...S, action: 'adjustStockBulk', location: 'wh_a', items: [{ bookId: B, delta: 20 }], override: true, movePrefix: 'Mone' });
  await must({ ...S, action: 'adjustStockBulk', location: 'wh_b', items: [{ bookId: B, delta: 9 }], override: true, movePrefix: 'Mtwo' });
  let r = await ask({ s: 'lead', ...S, action: 'adjustStockBulk', location: 'wh_a', items: [{ bookId: B, delta: 3 }], override: true, movePrefix: 'Mlead' });
  if (!r.ok) throw new Error('lead: ' + r.error);
  let mv = (await st()).stockMoves; const by = id => mv.find(m => m.id.startsWith(id)) || {};
  t.push(['a movement keeps who did it', by('Mone').by === 'Gita One' && by('Mone').byId === 'owner@example.com' && by('Mlead').byId === 'lead@example.com']);

  await must({ ...S, action: 'sell', saleId: 'sPre', location: 'wh_a', bookId: B, isPreorder: true, name: 'Buyer', legs: [{ type: 'Cash', cur: 'INR', amt: 100 }] });
  r = await ask({ s: 'own', ...S, action: 'markDelivered', saleId: 'sPre', fromStock: true, fromLoc: 'wh_a' });
  t.push(['a delivery keeps who handed it over', r.ok && (await st()).sales.find(x => x.saleId === 'sPre').deliveredBy === 'Gita One']);
  await must({ ...S, action: 'saveCost', id: 'Cone', location: 'wh_a', category: 'Other', cur: 'INR', amt: 5 });
  r = await ask({ s: 'lead', ...S, action: 'saveCost', id: 'Cone', location: 'wh_a', category: 'Other', cur: 'INR', amt: 6 });
  t.push(['a cost keeps who recorded it, also after someone else edits it', (await st()).costs.find(c => c.id === 'Cone').by === 'Gita One']);
  await must({ ...S, action: 'sell', saleId: 'sOne', location: 'wh_b', bookId: B, name: 'Secret Buyer', legs: [{ type: 'Cash', cur: 'INR', amt: 777 }] });

  // One person's actions
  const log = async (s, person) => (await ask({ s, ...S, action: 'activity', person })).result || [];
  const G = await log('own', { name: 'Gita One' }), L = await log('own', { id: 'lead@example.com', name: by('Mlead').by });
  t.push(['her own actions, sales included, and nobody else\u2019s', G.some(e => /Sold/.test(e.text)) && G.some(e => /20 Books Added/.test(e.text)) && !G.some(e => /3 Books Added/.test(e.text))]);
  t.push(['the lead\u2019s, and only theirs', L.some(e => /3 Books Added/.test(e.text)) && !L.some(e => /20 Books Added/.test(e.text))]);
  t.push(['no amounts or buyers on the sales lines', G.filter(e => e.own).length > 0 && !G.filter(e => e.own).some(e => /777|Secret/.test(e.text))]);
  const GL = await log('lead', { id: 'owner@example.com', name: 'Gita One' });
  t.push(['a lead sees only what was done in their own region (' + GL.length + ')', GL.some(e => /20 Books Added/.test(e.text)) && !GL.some(e => /Beta|9 Books/.test(e.text))]);
  const IL = await log('inv', { id: 'owner@example.com', name: 'Gita One' });
  t.push(['an inventory role sees no sales there', IL.some(e => /9 Books Added/.test(e.text)) && !IL.some(e => /Sold/.test(e.text))]);
  await must({ ...S, action: 'cashMove', cashId: 'CMx', fromAcct: 'wh_b', toAcct: 'BANK', cur: 'INR', amt: 7 });
  t.push(['a cash move names both places', (await log('own', { name: 'Gita One' })).some(e => /Moved 7 INR cash from Beta/.test(e.text) && !/undefined/.test(e.text))]);
  await must({ action: 'setMyName', name: 'Gita Renamed' });
  const G2 = await log('own', { id: 'owner@example.com', name: 'Gita Renamed' });
  t.push(['after a new name, everything is still found', G2.length >= G.length && G2.some(e => /20 Books Added/.test(e.text))]);

  // Older rows: names wiped as they were before b570, then filled from the Activity Log, once
  const cols = JSON.parse(db.prepare('SELECT cols FROM tbl WHERE name = ?').get('_stockmoves').cols);
  const wipe = () => rows('_stockmoves').forEach(m => { const v = cols.map(c => c === 'by' || c === 'byId' ? '' : m[c]); db.prepare('UPDATE row SET v = ? WHERE t = ? AND seq = ?').run(JSON.stringify(v), '_stockmoves', m._seq); });
  wipe();
  const v0 = cols.map(c => ({ id: 'Mold', ts: '2026-08-10T00:00:00Z', kind: 'ADJUST', toLoc: 'wh_a', bookId: B, qty: 1 })[c] ?? '');
  db.prepare('INSERT INTO row (t, seq, v) VALUES (?, ?, ?)').run('_stockmoves', 99999, JSON.stringify(v0));
  db.prepare("DELETE FROM prop WHERE k = 'whoFill570'").run();
  srv = mk(); W = 0; await A({ action: 'ping' }); const w1 = W;
  mv = (await st()).stockMoves;
  t.push(['older movements get their name back (' + w1 + ' rows written)', by('Mone').by === 'Gita One' && by('Mlead').byId === 'lead@example.com' && w1 <= mv.length + 12]);
  t.push(['one with no record of who is left blank', mv.find(m => m.id === 'Mold').by === '']);
  wipe(); srv = mk(); await A({ action: 'ping' });
  t.push(['it runs only once', (await st()).stockMoves.every(m => !m.by)]);

  // ↶ of a change noted before its name was filled in
  await must({ ...S, action: 'adjustStockBulk', location: 'wh_a', items: [{ bookId: B, delta: 2 }], override: true, movePrefix: 'Mundo' });
  const act = rows('_activity').filter(a => String(a.moves).includes('Mundo'))[0], ac = JSON.parse(db.prepare('SELECT cols FROM tbl WHERE name = ?').get('_activity').cols);
  const J = JSON.parse(act.jrn).map(c => { if (c.t === '_stockmoves') { delete c.a.by; delete c.a.byId; } return c; });
  act.jrn = JSON.stringify(J); db.prepare('UPDATE row SET v = ? WHERE t = ? AND seq = ?').run(JSON.stringify(ac.map(c => act[c])), '_activity', act._seq);
  srv = mk(); r = await A({ ...S, action: 'undoLast' });
  t.push(['\u21b6 still takes it back ' + (r.error || ''), r.ok && !(await st()).stockMoves.some(m => m.id.startsWith('Mundo'))]);
  r = await A({ ...S, action: 'redoLast' });
  t.push(['\u21b7 brings it again ' + (r.error || ''), r.ok && (await st()).stockMoves.some(m => m.id.startsWith('Mundo'))]);
  t.forEach(x => console.log((x[1] ? 'PASS ' : 'FAIL ') + x[0]));
  process.exit(t.every(x => x[1]) ? 0 : 1);
})().catch(e => { console.log('FAIL ' + e.stack); process.exit(1); });
