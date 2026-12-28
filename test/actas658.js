/* b658 (Gita, 28 Dec 2026): "I need an app developr override where I can actually operate as another user. (Fo rexmaple, I
   need ot be able to Do something only Sri Kunda can do, and I need the app to record it as if Sri Kunda did it.)"
   Real server code on Node's own SQLite, in practice and in live with the switch on. */
const path = require('path');
const ROOT = path.join(__dirname, '..');
require('child_process').execFileSync(process.execPath, [path.join(ROOT, 'server', 'build.cjs')], { stdio: 'ignore' });

(async () => {
  const quiet = console.log; console.log = () => {};
  const { DatabaseSync } = require('node:sqlite');
  let READ = 0, WROTE = 0;
  const mkExec = db => (sql, ...p) => { const st = db.prepare(sql); if (/^\s*select/i.test(sql)) { const r = st.all(...p); READ += r.length; return r; } const x = st.run(...p); WROTE += Number(x.changes) || 0; return []; };
  const { makeServer } = await import(path.join(ROOT, 'server', 'src', 'core.js'));
  const pair = await crypto.subtle.generateKey({ name: 'RSASSA-PKCS1-v1_5', modulusLength: 2048,
    publicExponent: new Uint8Array([1, 0, 1]), hash: 'SHA-256' }, true, ['sign', 'verify']);
  const pub = Object.assign(await crypto.subtle.exportKey('jwk', pair.publicKey), { kid: 'k1', alg: 'RS256', use: 'sig' });
  const b64 = x => Buffer.from(typeof x === 'string' ? x : JSON.stringify(x)).toString('base64url');
  async function token(email, name) {
    const head = b64({ alg: 'RS256', kid: 'k1', typ: 'JWT' });
    const body = b64({ iss: 'https://accounts.google.com', aud: 'client-123', email, name, email_verified: true,
      exp: Math.floor(Date.now() / 1000) + 3600 });
    const sig = await crypto.subtle.sign('RSASSA-PKCS1-v1_5', pair.privateKey, new TextEncoder().encode(head + '.' + body));
    return head + '.' + body + '.' + Buffer.from(sig).toString('base64url');
  }
  const fetchImpl = async url => {
    if (/oauth2\/v3\/certs/.test(url)) return { ok: true, status: 200, json: async () => ({ keys: [pub] }) };
    if (/open\.er-api/.test(url)) return { ok: true, status: 200, text: async () => JSON.stringify({ rates: { USD: 1, INR: 80 }, time_last_update_utc: 'today' }) };
    throw new Error('offline');
  };
  const t = [];
  for (const practice of [true, false]) {
    const where = practice ? 'practice: ' : 'live, switched on: ', ok = (n, v) => t.push([where + n, !!v]);
    const mk = o => makeServer(Object.assign({ exec: mkExec(new DatabaseSync(':memory:')), timeZone: 'UTC', fetchImpl,
      googleClientId: 'client-123', adminEmails: 'owner@example.com', practice }, o));
    const srv = mk(practice ? {} : { actAsOn: true });
    await srv.warm();
    const ask = async p => JSON.parse(await srv.request({ postData: { contents: JSON.stringify(p) } }));
    const sessionOf = async (email, name) => (await ask({ action: 'signIn', idToken: await token(email, name) })).result.session;
    const owner = await sessionOf('owner@example.com', 'The Owner');
    const O = p => ask(Object.assign({ s: owner }, p));
    await O({ action: 'saveSeason', name: 'Book Tour' });
    const SA = (await O({ action: 'getState' })).state.activeSeason;
    await O({ action: 'createRegion', regionId: 'rg_d', whLoc: 'wh_d', name: 'Delhi', currencies: 'INR', season: SA });
    await O({ action: 'createEvent', eventId: 'ev_g', name: 'Gita Jayanti', regionId: 'rg_d', season: SA });
    const add = (email, name, role, placeId) => O({ action: 'peopleAdd', email, name, role, placeId });
    await add('sam@example.com', 'Sam', 'S', 'ev_g'); await add('kunda@example.com', 'Kunda', 'EL', 'ev_g');
    await add('dev@example.com', 'Devi', 'AD', ''); await add('uni@example.com', 'Uni', 'U', '');
    const book = (await O({ action: 'getState', season: SA })).state.books.find(b => !b.partnerId).id;
    await O({ action: 'adjustStockBulk', location: 'ev_g', items: [{ bookId: book, delta: 20 }], override: true, season: SA });
    const S = {}; for (const [k, e, n] of [['sam', 'sam@example.com', 'Sam'], ['kunda', 'kunda@example.com', 'Kunda'], ['dev', 'dev@example.com', 'Devi'], ['uni', 'uni@example.com', 'Uni']]) S[k] = await sessionOf(e, n);
    const as = (k, p, who) => ask(Object.assign({ s: S[k], season: SA }, who ? { as: { email: who } } : {}, p));
    const K = 'kunda@example.com', rows = () => srv.app.objectsOf_('_activity');
    const sales = async () => (await O({ action: 'getState', season: SA })).state.sales || [];
    const sell = id => ({ action: 'sell', saleId: id, location: 'ev_g', bookId: book, legs: [{ type: 'Cash', cur: 'INR', amt: 100 }] });

    // Who may
    for (const k of ['sam', 'uni', 'kunda']) { const r = await as(k, sell('no_' + k), 'dev@example.com'); ok(k + ' (not an App Developer) is refused', !r.ok && /App Developer/.test(r.error)); }
    let r = await as('sam', sell('no2'), K); ok('...as an ordinary person too', !r.ok);
    r = await ask(Object.assign({ as: { email: K }, season: SA }, sell('no3'))); ok('nobody signed in: refused', !r.ok);
    r = await as('dev', sell('no4'), 'owner@example.com'); ok('nobody acts as the owner', !r.ok);
    r = await as('dev', sell('no5'), 'gone@example.com'); ok('someone without access: refused, not saved as yourself', !r.ok);
    ok('nothing was saved by any of these', !(await sales()).length);
    r = await as('uni', { action: 'actAsList' }); ok('the list is refused to Universal', !r.ok);
    r = await as('dev', { action: 'actAsList' }); ok('an App Developer gets the list, without the owner and themselves',
      r.ok && r.result.people.map(x => x.name).join() === 'Kunda,Sam,Uni');

    // As Kunda
    await as('kunda', sell('k0'));
    await as('dev', sell('d0'));
    r = await as('dev', { action: 'me' }, K); ok('the app answers as them', r.ok && r.result.email === K && !r.result.appDev);
    r = await as('dev', sell('a1'), K); ok('sells as Kunda (' + (r.error || 'ok') + ')', r.ok);
    const s = (await sales()).find(x => x.saleId === 'a1');
    ok('the sale is Kunda\u2019s', s && s.soldBy === 'Kunda' && String(srv.app.objectsOf_('_sales').find(x => x.saleId === 'a1').soldById) === K);
    let row = rows().filter(x => x.realBy).pop();
    ok('its log row is Kunda\u2019s, with who really entered it', row && row.who === 'Kunda' && row.whoKey === 'e:' + K && row.realBy === 'dev@example.com' && row.realName === 'Devi');
    r = await as('dev', { action: 'adjustStockBulk', location: 'ev_g', items: [{ bookId: book, delta: 200 }], override: true }, 'sam@example.com');
    ok('what they may not do is refused', !r.ok);

    // Handing cash over: Sam hands to Kunda, the App Developer confirms as Kunda (what only Kunda can do).
    await as('sam', sell('s1'));
    r = await as('sam', { action: 'handoverCash', id: 'h1', location: 'ev_g', toId: K, toName: 'Kunda', amounts: { INR: 100 } });
    ok('Sam hands cash to Kunda (' + (r.error || 'ok') + ')', r.ok);
    const h = srv.app.objectsOf_('_handovers')[0] || {};
    r = await as('dev', { action: 'handoverAnswer', id: h.id, ok: true, status: 'received' }, K);
    const h2 = srv.app.objectsOf_('_handovers')[0] || {};
    ok('confirmed as Kunda (' + (r.error || 'ok') + ')', r.ok && JSON.stringify(h) !== JSON.stringify(h2) && JSON.stringify(h2).indexOf('Devi') < 0);
    row = rows().filter(x => x.realBy).pop(); ok('...with its note', row && row.action === 'handoverAnswer' && row.who === 'Kunda');

    // A message in a call for help keeps no log row of its own
    r = await as('sam', { action: 'supportRequest', id: 'sp1', toPerson: K, subject: 'Help', text: 'Help', cat: 'x' });
    const sup = (srv.app.objectsOf_('_support')[0] || {}).id;
    r = await as('dev', { action: 'supportMsg', id: sup, text: 'On it' }, K); ok('writes back as Kunda (' + (r.error || 'ok') + ')', r.ok);
    row = rows().filter(x => x.realBy).pop(); ok('...with its note', row && row.action === 'supportMsg' && row.text === 'Wrote in a call for help');

    // Who sees the note
    const shape = { action: 'addBook', name: 'Test Title', lang: 'English' };
    r = await as('dev', { action: 'adjustStockBulk', location: 'ev_g', items: [{ bookId: book, delta: 2 }], override: true }, 'uni@example.com'); ok('adds stock as Uni (' + (r.error || 'ok') + ')', r.ok);
    const seen = async (k, who) => JSON.stringify((await as(k, { action: 'activity' }, who)).result || 'none');
    ok('the App Developer sees it in the Activity Log', (await seen('dev')).includes('"real":"Devi"'));
    ok('Universal does not', !/"real|Devi\b.*acting/.test(await seen('uni')) && (await seen('uni')).includes('Uni'));
    ok('nor Kunda, nor the App Developer while acting', !(await seen('kunda')).includes('"real') && !(await seen('dev', K)).includes('"real'));
    r = await as('dev', { action: 'actAsList' }); ok('the list of what was done as someone', r.result.log.length === 4 && r.result.log.every(x => x.real === 'Devi'));
    if (practice) { r = await as('sam', { action: 'soloCopy' }); ok('taken out of the copy others get', r.ok && !JSON.stringify(r.result.tables._activity).includes('dev@example.com","Devi')); }

    // Undo
    await as('dev', sell('a2'), K);
    r = await as('dev', { action: 'undoLast' }, K); ok('\u21b6 while acting takes back what was done as them', r.ok && !(await sales()).some(x => x.saleId === 'a2'));
    for (let i = 0; i < 6; i++) await as('dev', { action: 'undoLast' }, K);
    ok('...never what Kunda did themself, nor yours', (await sales()).some(x => x.saleId === 'k0') && (await sales()).some(x => x.saleId === 'd0'));
    await as('dev', sell('a3'), K);
    r = await as('kunda', { action: 'undoLast' }); ok('Kunda\u2019s own \u21b6 reaches it, as it is theirs', r.ok && !(await sales()).some(x => x.saleId === 'a3'));

    // Two requests at once: one waiting for a rate while another is answered
    const [x1, x2] = await Promise.all([
      as('dev', { action: 'expSave', id: 'Xac65801', kind: 'record', location: 'rg_d', desc: 'Tape', cur: 'INR', amt: 10, date: '2026-01-02' }, 'uni@example.com'),
      as('sam', sell('s2'))]);
    ok('an expense as Uni while Sam sells (' + (x1.error || 'ok') + ')', x1.ok && x2.ok);
    ok('...Sam\u2019s has no note, the expense has', rows().filter(x => x.who === 'Sam').every(x => !x.realBy) && rows().some(x => x.realBy && x.who === 'Uni' && /xp/.test(x.action)));
    ok('nothing of the App Developer\u2019s own carries a note', rows().filter(x => x.who === 'Devi').every(x => !x.realBy));

    // Cost, and the push refusal
    r = await as('dev', { action: 'pushSub', sub: { endpoint: 'x' } }, K); ok('this phone is not signed up for their notifications', !r.ok);
    let w = WROTE; await as('kunda', sell('c1')); const plain = WROTE - w; w = WROTE; await as('dev', sell('c2'), K); const acted = WROTE - w;
    ok('no extra rows written (' + plain + ' and ' + acted + ')', acted <= plain);
    if (!practice) { const off = mk({}); await off.warm(); const o2 = JSON.parse(await off.request({ postData: { contents: JSON.stringify({ action: 'signIn', idToken: await token('owner@example.com', 'The Owner') }) } })).result.session;
      r = JSON.parse(await off.request({ postData: { contents: JSON.stringify({ s: o2, action: 'getState', as: { email: 'x@example.com' } }) } })); t.push(['live as it is now: off', !r.ok && /practice app/.test(r.error)]); }
  }
  console.log = quiet;
  let bad = 0; t.forEach(([n, v]) => { if (!v) bad++; console.log((v ? 'ok   ' : 'FAIL ') + n); });
  console.log(bad ? bad + ' FAILED' : 'all ' + t.length + ' passed'); process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
