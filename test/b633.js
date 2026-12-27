/* node test/b633.js   (real server code, practice; live refuses)
   b633 (Gita, 27 Dec 2026, 3:46 PM IST): sell to shipment. A sale, or a whole Multiple Book Sale, is shipped to its buyer:
   who pays, the courier or the devotee, the buyer received it, the invoice sent, and paid. One row, only what changed. */
const path = require('path'), ROOT = path.join(__dirname, '..');
require('child_process').execFileSync(process.execPath, [path.join(ROOT, 'server', 'build.cjs')], { stdio: 'ignore' });
(async () => {
  const { DatabaseSync } = require('node:sqlite'), { makeServer } = await import(path.join(ROOT, 'server', 'src', 'core.js'));
  const t = [], ck = (n, ok, why) => t.push([n + (ok || why === undefined ? '' : ' ' + JSON.stringify(why)), !!ok]);
  const make = async practice => {
    const db = new DatabaseSync(':memory:'); let wrote = 0;
    const sql = (s, ...p) => { const st = db.prepare(s); if (/^\s*select/i.test(s)) return st.all(...p); if (/_saleships/.test(s + p.join(' '))) wrote++; st.run(...p); return []; };
    const srv = makeServer({ exec: sql, timeZone: 'UTC', fetchImpl: async () => { throw new Error('offline'); }, googleClientId: 'c', adminEmails: 'owner@example.com', practice });
    for (const w of ['owner', 'sel', 'sel2', 'rl', 'rl2', 'inv', 'log']) sql('INSERT INTO session (token, email, exp, made) VALUES (?, ?, ?, ?)', w, w + '@example.com', Date.now() + 864e5, Date.now());
    const J = async (w, p) => JSON.parse(await srv.request({ postData: { contents: JSON.stringify(Object.assign({}, p, { s: w })) } }));
    const st0 = (await J('owner', { action: 'getState' })).state, SA = st0.activeSeason, B = st0.books.map(b => b.id);
    const A = (w, p) => J(w, Object.assign({ season: SA }, p)), O = async p => { const r = await A('owner', p); if (!r.ok) throw new Error(p.action + ': ' + r.error); return r; };
    const S = async (w, x) => (await A(w || 'owner', Object.assign({ action: 'getState' }, x))).state;
    await O({ action: 'setMyName', name: 'Gita' });
    for (const [r, w, n] of [['rg_d', 'wh_d', 'Delhi'], ['rg_m', 'wh_m', 'Mumbai']]) await O({ action: 'createRegion', regionId: r, whLoc: w, name: n, currencies: 'INR' });
    await O({ action: 'createEvent', eventId: 'ev_g', name: 'Gurugram', regionId: 'rg_d' });
    await O({ action: 'createEvent', eventId: 'ev_h', name: 'Hauz Khas', regionId: 'rg_d' });
    for (const [w, role, pl] of [['sel', 'S', 'ev_g'], ['sel2', 'S', 'ev_h'], ['rl', 'RL', 'rg_d'], ['rl2', 'RL', 'rg_m'], ['inv', 'IN', 'rg_d'], ['log', 'LG', '']]) await A('owner', { action: 'peopleAdd', email: w + '@example.com', name: w.toUpperCase(), role, placeId: pl });
    for (const l of ['wh_d', 'ev_g']) await O({ action: 'adjustStockBulk', location: l, items: B.slice(0, 2).map(b => ({ bookId: b, delta: 20 })), override: true, movePrefix: 'M' + l });
    return { A, O, S, B, SA, wrote: () => wrote, sql };
  };
  const inr = (amt, type) => [{ type: type || 'Cash', cur: 'INR', amt }];
  { const { A, S, B } = await make(false);
    await A('owner', { action: 'sell', saleId: 's1', location: 'wh_d', bookId: B[0], legs: inr(500) });
    const r = await A('owner', { action: 'saleShipSet', id: 's1', location: 'wh_d', ship: { payer: 'us' } });
    ck('live refuses it, and has no table', !r.ok && !(await S()).saleShips, r); }

  const { A, O, S, B, wrote } = await make(true), ship = async (w, id) => ((await S(w)).saleShips || []).find(x => x.id === id);
  const qty = async (l, b) => ((await S()).inventory.find(i => i.location === l && i.bookId === b) || {}).qty;
  // An invoiced order at an event, made by its seller, shipping in the same save.
  let r = await A('sel', { action: 'sell', saleId: 's1', location: 'ev_g', bookId: B[0], legs: inr(1250.5, 'Pending'), pending: true, name: 'Madhava', phone: '+919999900000', ship: { payer: 'buyer', address: '12 MG Road' } });
  let x = await ship('sel', 's1');
  ck('sold with its shipping: order in, not paid, no courier', r.ok && x && x.payer === 'buyer' && !x.paid && !x.sentAt && x.by === 'SEL' && x.items[B[0]] === 1 && x.location === 'ev_g', [r, x]);
  ck('its book is off the shelf once', await qty('ev_g', B[0]) === 19);
  ck('another event\u2019s seller and another region\u2019s lead do not see it', !(await ship('sel2', 's1')) && !(await ship('rl2', 's1')) && !!(await ship('rl', 's1')));
  r = await A('sel2', { action: 'saleShipSet', id: 's1', location: 'ev_h', ship: { delivered: true } }); ck('nor can they change it', !r.ok, r);
  r = await A('sel', { action: 'saleShipSet', id: 's1', location: 'ev_g', ship: { delivered: true } }); ck('not received before a courier', !r.ok && /takes it/.test(r.error), r);
  r = await A('sel', { action: 'saleShipSet', id: 's1', location: 'ev_g', ship: { mode: 'devotee' } }); ck('a devotee needs a name', !r.ok, r);
  // The inventory role assigns the courier.
  const iv = await ship('inv', 's1'); ck('the inventory role sees the order, nothing of its payment', iv && iv.name === 'Madhava' && iv.paid === undefined && iv.payer === undefined && iv.invAt === undefined, iv);
  let w0 = wrote(); r = await A('inv', { action: 'saleShipSet', id: 's1', location: 'ev_g', ship: { mode: 'shipping', tracking: 'EE123', trackingUrl: 'indiapost.gov.in', eta: '2027-01-05' } }); x = await ship('rl', 's1');
  ck('courier assigned, by whom', r.ok && x.sentAt && x.sentBy === 'INV' && x.trackingUrl === 'https://indiapost.gov.in' && x.payer === 'buyer', [r, x]);
  ck('one row written', wrote() - w0 <= 4, wrote() - w0);
  r = await A('inv', { action: 'saleShipSet', id: 's1', location: 'ev_g', ship: { invoiced: true } }); ck('the inventory role does not send invoices', !r.ok);
  r = await A('rl', { action: 'saleShipSet', id: 's1', location: 'ev_g', ship: { invoiced: true } }); ck('no invoice before delivery', !r.ok && /received/.test(r.error), r);
  r = await A('rl', { action: 'saleShipSet', id: 's1', location: 'ev_g', ship: { delivered: true } }); x = await ship('rl', 's1'); ck('received', r.ok && x.delAt && x.delBy === 'RL' && !x.invAt, x);
  const nt = async w => ((await A(w, { action: 'notices' })).result || {}); const nl = JSON.stringify(await nt('owner')); ck('the bell says an invoice is to be sent', /Invoice to send: /.test(nl), nl.slice(0, 400)); ck('not for those who are only sent what is live', !/Invoice to send/.test(JSON.stringify(await nt('rl'))));
  await A('rl', { action: 'saleShipSet', id: 's1', location: 'ev_g', ship: { invoiced: true } }); x = await ship('rl', 's1'); ck('invoice sent', x.invAt && x.invBy === 'RL' && !x.paid);
  r = await A('sel', { action: 'markPaid', saleId: 's1', payType: 'Cash' }); x = await ship('rl', 's1'); ck('paid: sale complete, invoice kept', r.ok && x.paid && x.invAt, x);
  // Undo, redo, each step its own.
  r = await A('sel', { action: 'undoLast' }); x = await ship('rl', 's1'); ck('\u21b6 paid', r.ok && !x.paid && x.invAt, r);
  r = await A('rl', { action: 'undoLast' }); x = await ship('rl', 's1'); ck('\u21b6 invoice only', r.ok && !x.invAt && x.delAt, [r, x]);
  r = await A('rl', { action: 'undoLast' }); x = await ship('rl', 's1'); ck('\u21b6 received', !x.delAt && x.sentAt, x);
  r = await A('rl', { action: 'redoLast' }); x = await ship('rl', 's1'); ck('\u21b7 received', !!x.delAt, r);
  const log = JSON.stringify((await A('owner', { action: 'activity' })).result || {}); ck('the Activity Log says each step in words', /Courier assigned \(EE123\): .* for Madhava, sold at/.test(log) && /Buyer received the books: /.test(log), log.slice(0, 900));
  // A whole Multiple Book Sale, one record; edited, moved, deleted, brought back.
  r = await A('rl', { action: 'sellBundle', keepBundleId: 'B1', location: 'wh_d', items: [{ bookId: B[0] }, { bookId: B[1] }, { bookId: B[1] }], legs: inr(3000), name: 'Lila', ship: { payer: 'us', mode: 'devotee', carrier: 'Narada', phone: '+911' } });
  x = await ship('rl', 'B1'); ck('a multiple book sale ships as one', r.ok && x && x.paid && x.items[B[1]] === 2 && x.sentAt && (await S('rl')).saleShips.length === 2, [r, x]);
  r = await A('rl', { action: 'editBundle', bundle: 'B1', location: 'wh_d', items: [{ bookId: B[0] }, { bookId: B[1] }], legs: inr(2000), name: 'Lila', override: true }); x = await ship('rl', 'B1'); ck('an edit keeps its shipping', r.ok && x && x.carrier === 'Narada' && x.items[B[1]] === 1, [r, x]);
  r = await A('rl', { action: 'editBundle', bundle: 'B1', location: 'wh_d', items: [{ bookId: B[0] }, { bookId: B[1] }], legs: inr(2000), name: 'Lila', override: true, ship: { payer: 'buyer', mode: '', carrier: '', phone: '' } }); x = await ship('rl', 'B1'); ck('an edit can take the courier off', r.ok && !x.sentAt && x.payer === 'buyer', [r, x]);
  await A('rl', { action: 'undoLast' }); x = await ship('rl', 'B1'); ck('\u21b6 brings it back with the edit', x && x.carrier === 'Narada' && x.sentAt, x);
  r = await A('rl', { action: 'deleteBundle', bundle: 'B1' }); ck('deleting the sale takes its shipping', r.ok && !(await ship('rl', 'B1')) && await qty('wh_d', B[1]) === 20);
  await A('rl', { action: 'undoLast' }); ck('\u21b6 brings both back', !!(await ship('rl', 'B1')) && await qty('wh_d', B[1]) === 19);
  // Pre-orders first arrive.
  await A('rl', { action: 'sell', saleId: 'p1', location: 'wh_d', bookId: B[0], isPreorder: true, legs: inr(500), name: 'Uma', override: true });
  r = await A('rl', { action: 'saleShipSet', id: 'p1', location: 'wh_d', ship: { payer: 'us' } }); ck('a pre-order is delivered first', !r.ok && /Deliver/.test(r.error), r);
  await A('rl', { action: 'markDelivered', saleId: 'p1', fromStock: true, fromLoc: 'wh_d' }); r = await A('rl', { action: 'saleShipSet', id: 'p1', location: 'wh_d', ship: { payer: 'us', mode: 'shipping' } }); ck('then it is shipped', r.ok, r);
  r = await A('rl', { action: 'saleShipSet', id: 'p1', location: 'wh_d', ship: null }); ck('and taken off again', r.ok && !(await ship('rl', 'p1')), r);
  // Global Level and Logistics.
  const hq = await S('owner', { season: 'HQ' }), all = (hq.everywhere || {}).saleShips || []; ck('Global Level sees every one', ['s1', 'B1'].every(id => all.some(y => y.id === id)), all.map(y => y.id));
  // The postage, found again by its sale.
  await O({ action: 'expSave', id: 'Xpost1', kind: 'record', location: 'rg_d', date: '2026-12-27', cur: 'INR', amt: 80, category: 'Shipping', desc: 'Shipping: 2 books', receipts: [], payTo: {}, bookLink: { k: 'post', sale: 'B1_0' } });
  const ex = (await A('owner', { action: 'expList', scope: 'all', link: { sale: ['B1_0', 'B1_1'] } })).result; ck('its cost is read by its sale', ex.length === 1 && ex[0].id === 'Xpost1', ex);
  const bad = t.filter(q => !q[1]); t.forEach(q => console.log((q[1] ? '  ok    ' : '  FAIL  ') + q[0]));
  console.log(bad.length ? bad.length + ' of ' + t.length + ' FAILED' : 'All ' + t.length + ' passed'); process.exit(bad.length ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
