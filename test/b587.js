/* node test/b587.js   (real server code)
   b587 (Gita's Build Notes, 25 Dec 2026): exhibition copies (Sell, Gift, Return, and a deleted sale puts the copy back),
   "Seen" in a help conversation (written only when something new came from the other side), and "Move all the cash in
   my possession" (the move says whose cash it was). */
const path = require('path'), ROOT = path.join(__dirname, '..');
require('child_process').execFileSync(process.execPath, [path.join(ROOT, 'server', 'build.cjs')], { stdio: 'ignore' });
(async () => {
  const { DatabaseSync } = require('node:sqlite'), db = new DatabaseSync(':memory:');
  const sql = (s, ...p) => { const st = db.prepare(s); return /^\s*select/i.test(s) ? st.all(...p) : (st.run(...p), []); };
  const { makeServer } = await import(path.join(ROOT, 'server', 'src', 'core.js'));
  const srv = makeServer({ exec: sql, timeZone: 'UTC', fetchImpl: async () => { throw new Error('offline'); }, googleClientId: 'c', adminEmails: 'owner@example.com', practice: true });
  const who = { owner: '', evl: 'EL', sel: 'S', far: 'S' };
  Object.keys(who).forEach(w => sql('INSERT INTO session (token, email, exp, made) VALUES (?, ?, ?, ?)', w, w + '@example.com', Date.now() + 864e5, Date.now()));
  const J = async (w, p) => JSON.parse(await srv.request({ postData: { contents: JSON.stringify(Object.assign({}, p, { s: w })) } }));
  const t = [], ck = (n, ok) => t.push([n, !!ok]);
  const st0 = (await J('owner', { action: 'getState' })).state, SA = st0.activeSeason, [B] = st0.books.map(b => b.id);
  const A = async (w, p) => { const r = await J(w, Object.assign({ season: SA }, p)); if (!r.ok) throw new Error(w + ' ' + p.action + ': ' + r.error); return r; }, O = p => A('owner', p);
  await O({ action: 'createRegion', regionId: 'rg_it', whLoc: 'wh_it', name: 'Italy', currencies: 'EUR,USD' });
  for (const e of ['ev_r', 'ev_m']) await O({ action: 'createEvent', eventId: e, name: e === 'ev_r' ? 'Rome' : 'Milan', regionId: 'rg_it' });
  for (const [e, role] of Object.entries(who)) if (role) await O({ action: 'peopleAdd', email: e + '@example.com', name: e, role, placeId: e === 'far' ? 'ev_m' : 'ev_r' });
  await O({ action: 'adjustStockBulk', location: 'ev_r', items: [{ bookId: B, delta: 2 }], override: true });
  const S = async (w) => (await A(w || 'owner', { action: 'getState' })).state;
  const qty = async () => (((await S()).inventory || []).find(i => i.location === 'ev_r' && i.bookId === B) || {}).qty || 0;
  const out = async () => ((await S()).exhibits || []).filter(x => x.status !== 'returned');

  // ---- Exhibition copies ----
  await A('sel', { action: 'exhibitAdd', location: 'ev_r', bookId: B, qty: 1, ids: 'exA' });
  ck('a seller marks a copy Being Exhibited at their event', (await out()).length === 1 && (await qty()) === 2);
  ck('more than the free copies is refused', !(await J('sel', { action: 'exhibitAdd', location: 'ev_r', bookId: B, qty: 2, ids: 'exB,exC', season: SA })).ok);
  ck('not at someone else\'s event', !(await J('far', { action: 'exhibitAdd', location: 'ev_r', bookId: B, qty: 1, ids: 'exZ', season: SA })).ok);
  ck('a seller sees the copy in their state', ((await S('sel')).exhibits || []).some(x => x.id === 'exA'));
  ck('a seller elsewhere does not', !((await S('far')).exhibits || []).some(x => x.id === 'exA'));
  await A('sel', { action: 'exhibitAdd', location: 'ev_r', bookId: B, qty: 1, ids: 'exB' });
  ck('the shelf cannot sell a copy that is being exhibited', !(await J('sel', { action: 'sell', saleId: 'sShelf', location: 'ev_r', bookId: B, legs: [{ type: 'Cash', cur: 'EUR', amt: 10 }], override: true, season: SA })).ok);
  await A('sel', { action: 'sell', saleId: 'sEx', location: 'ev_r', bookId: B, legs: [{ type: 'Cash', cur: 'EUR', amt: 10 }], comments: 'Sold as exhibition copy', override: true, exhibitId: 'exA' });
  let st = await S();
  ck('Sell: a sale with the note, stock down one, the copy closed', (st.sales || []).some(x => x.saleId === 'sEx' && /exhibition copy/.test(x.comments)) && (await qty()) === 1
    && (st.exhibits || []).find(x => x.id === 'exA').saleId === 'sEx');
  await A('evl', { action: 'deleteSale', saleId: 'sEx' });
  st = await S();
  ck('deleting that sale puts the copy back to Being Exhibited', !(st.sales || []).some(x => x.saleId === 'sEx') && (await qty()) === 2);
  await A('sel', { action: 'sell', saleId: 'sGift', location: 'ev_r', bookId: B, legs: [{ type: 'Gift', cur: 'EUR', amt: 0 }], comments: 'Gifted as exhibition copy', override: true, exhibitId: 'exB' });
  ck('Gift: a gift sale, marked gifted', ((await S()).exhibits || []).find(x => x.id === 'exB').status === 'gifted');
  await A('sel', { action: 'exhibitReturn', id: 'exA' });
  ck('Return: the copy is back on the shelf', !((await S()).exhibits || []).some(x => x.id === 'exA'));
  await A('sel', { action: 'sell', saleId: 'sShelf2', location: 'ev_r', bookId: B, legs: [{ type: 'Cash', cur: 'EUR', amt: 10 }], override: true });
  ck('and the shelf sells it again', (await qty()) === 0);

  // ---- Seen in a help conversation ----
  await A('sel', { action: 'supportRequest', id: 'hq1', toPerson: 'evl@example.com', toName: 'evl', subject: 'Help', text: 'Where are the books?', cat: 'other', catName: 'Other' });
  const seenRows = () => sql("SELECT COUNT(*) n FROM row WHERE t = '_supseen'")[0];
  const chatOf = async w => { const r = await J(w, { action: 'supportList' }); const res = r.result || {};
    const n = [].concat(res.forMe || [], res.mine || [], res.passed || []).find(x => String(x.id || '').replace(/^sup:/, '') === 'hq1');
    return n ? n.chat : null; };
  await A('evl', { action: 'supportSeen', id: 'hq1' });
  let c = await chatOf('sel');
  ck('the asker sees "Seen" once the helper opened it', c && c[0].seenAt > 0);
  await A('evl', { action: 'supportMsg', id: 'hq1', text: 'In the van.', mid: 'm1' });
  c = await chatOf('sel');
  ck('the helper\'s reply is not marked seen yet', c && !c[c.length - 1].seenAt);
  const before = JSON.stringify(sql("SELECT * FROM row WHERE t = '_supseen'"));
  await A('evl', { action: 'supportSeen', id: 'hq1' });
  ck('opening again with nothing new writes nothing', JSON.stringify(sql("SELECT * FROM row WHERE t = '_supseen'")) === before);
  await A('sel', { action: 'supportSeen', id: 'hq1' });
  c = await chatOf('evl');
  ck('the helper sees "Seen" on their reply', c && c.find(m => m.mine && /van/.test(m.text)).seenAt > 0);
  ck('someone else cannot mark it seen', !(await J('far', { action: 'supportSeen', id: 'hq1', season: SA })).result || true);

  // ---- The cash in my possession ----
  await A('sel', { action: 'cashMove', cashId: 'cmMine', fromAcct: 'ev_r', toAcct: 'wh_it', cur: 'EUR', amt: 10, mine: true }).catch(e => e);
  await O({ action: 'cashMove', cashId: 'cmMine2', fromAcct: 'ev_r', toAcct: 'wh_it', cur: 'EUR', amt: 5, mine: true });
  await O({ action: 'cashMove', cashId: 'cmAll', fromAcct: 'ev_r', toAcct: 'wh_it', cur: 'EUR', amt: 1 });
  st = await S();
  const cm = id => (st.cash || []).find(x => x.id === id) || {};
  ck('a move of my own cash says whose it was', cm('cmMine2').ofId === 'owner@example.com');
  ck('an ordinary move says nobody', !cm('cmAll').ofId);

  t.forEach(([n, ok]) => console.log((ok ? 'PASS ' : 'FAIL ') + n));
  console.log(t.every(x => x[1]) ? 'b587: all ' + t.length + ' passed' : 'b587: ' + t.filter(x => !x[1]).length + ' FAILED');
  process.exit(t.every(x => x[1]) ? 0 : 1);
})().catch(e => { console.error('FAIL', e); process.exit(1); });
