/* node test/shipedit643.js   (real server code)
   b643 (Gita, 27 Dec 2026: "Yes please fix this"): editing a batch in transit puts its books back on the shelf and
   sends them again. Its shipping was counted on every trip, so Mumbai's books showed twice their share and Surat's
   carried some of Mumbai's. Only the books that arrive carry a batch's shipping. */
const path = require('path');
const ROOT = path.join(__dirname, '..');
require('child_process').execFileSync(process.execPath, [path.join(ROOT, 'server', 'build.cjs')], { stdio: 'ignore' });

(async () => {
  const quiet = console.log; console.log = () => {};
  const { DatabaseSync } = require('node:sqlite');
  const mkExec = db => (sql, ...p) => { const st = db.prepare(sql); return /^\s*select/i.test(sql) ? st.all(...p) : (st.run(...p), []); };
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
    if (/open\.er-api/.test(url)) return { ok: true, status: 200, text: async () => JSON.stringify({ rates: { USD: 1, INR: 80, PLN: 4, EUR: 0.9 }, time_last_update_utc: 'today' }) };
    throw new Error('offline');
  };
  const mk = practice => makeServer({ exec: mkExec(new DatabaseSync(':memory:')), timeZone: 'UTC', fetchImpl,
    googleClientId: 'client-123', adminEmails: 'owner@example.com', practice });
  const srv = mk(false);
  await srv.warm();
  console.log = quiet;
  const asker = s => async p => JSON.parse(await s.request({ postData: { contents: JSON.stringify(p) } }));
  const ask = asker(srv);
  const owner = (await ask({ action: 'signIn', idToken: await token('owner@example.com', 'The Owner') })).result.session;
  const O = p => ask(Object.assign({ s: owner }, p));
  await O({ action: 'saveSeason', name: 'Europe Tour' });
  const SA = (await O({ action: 'getState' })).state.activeSeason;
  await O({ action: 'createRegion', regionId: 'rg_in', whLoc: 'wh_in', name: 'Delhi', currencies: 'INR,USD', season: SA });
  await O({ action: 'createRegion', regionId: 'rg_pl', whLoc: 'wh_pl', name: 'Poland', currencies: 'PLN,EUR,USD', season: SA });
  await O({ action: 'addBook', id: 'bk_seasons', name: 'Seasons (English)', cat: 'big', season: SA });
  const B = 'bk_seasons', t = [];
  const wait = () => new Promise(r => setTimeout(r, 5));
  const near = (a, b, e) => Math.abs(a - b) < (e || 0.02);
  await O({ action: 'createRegion', regionId: 'rg_su', whLoc: 'wh_su', name: 'Surat', currencies: 'INR,USD', season: SA });
  await O({ action: 'adjustStockBulk', location: 'wh_in', items: [{ bookId: B, delta: 1000 }], override: true, movePrefix: 'Mprint1', season: SA });
  await wait();
  const X = (id, amt, link) => O({ action: 'expSave', id, kind: 'record', location: 'rg_in', date: '2026-12-27',
    desc: 'Book costs', cur: 'INR', amt, forEmail: '*general', bookLink: link });
  await X('Xprint01', 100000, { k: 'print', src: 'm:Mprint1' });          // 100 a copy
  const batch = (id, to, qty) => ({ mode: 'shipping', fromRegion: 'rg_in', toRegion: to, shipId: id, items: [{ bookId: B, qty }], season: SA });
  const held = async loc => { const h = (((await O({ action: 'bookCostSales' })).result.held || {})[loc] || {})[B] || [0, 0, {}]; return { n: h[0], per: h[0] ? h[2].INR / h[0] : 0 }; };
  const spread = async id => (await O({ action: 'finData' })).result.expenses.filter(x => x.id === id || x.of === id);
  const say = h => h.n + ' at ' + h.per.toFixed(2);

  // Mumbai's story: 100 sent, edited twice, then arrived; Surat's sent and arrived with no shipping recorded.
  await O(Object.assign({ action: 'sendShipment' }, batch('sh_mum001', 'rg_pl', 100))); await wait();
  let r = null;
  for (let i = 0; i < 2; i++) { r = await O({ action: 'reshipShipment', shipId: 'sh_mum001', send: batch('sh_mum001', 'rg_pl', 100), season: SA }); await wait(); }
  t.push(['the batch is edited twice' + (r.ok ? '' : ': ' + r.error), r.ok]);
  await X('Xship001', 1000, { k: 'ship', sh: 'sh_mum001' });              // 10 a copy
  let h = await held('wh_in');
  t.push(['on the road: the copies at the sender carry none of its shipping (' + say(h) + ')', h.n === 900 && near(h.per, 100)]);
  await O({ action: 'receiveShipment', shipId: 'sh_mum001', toLoc: 'wh_pl', items: [{ bookId: B, qty: 100 }], season: SA }); await wait();
  h = await held('wh_pl');
  t.push(['arrived: 100 + 10 a copy, counted once (' + say(h) + ')', h.n === 100 && near(h.per, 110)]);
  await O(Object.assign({ action: 'sendShipment' }, batch('sh_sur001', 'rg_su', 900))); await wait();
  await O({ action: 'receiveShipment', shipId: 'sh_sur001', toLoc: 'wh_su', items: [{ bookId: B, qty: 900 }], season: SA }); await wait();
  h = await held('wh_su');
  t.push(['another region\'s books carry none of it (' + say(h) + ')', h.n === 900 && near(h.per, 100)]);
  let S = await spread('Xship001');
  t.push(['the bill is all the destination\'s, once (' + S.map(x => (x.r || x.s) + ' ' + Math.round(x.amt)).join(', ') + ')',
    near(S.reduce((n, x) => n + x.amt, 0), 1000, 0.05) && near((S.find(x => x.r === 'rg_pl') || {}).amt, 1000, 0.05)]);

  // Contents corrected: 50 sent from Surat, 10 put back; the bill is shared by the 40 that travelled.
  await O(Object.assign({ action: 'sendShipment' }, batch('sh_cor001', 'rg_pl', 50), { fromRegion: 'rg_su' })); await wait();
  r = await O({ action: 'adjustShipment', shipId: 'sh_cor001', counts: { [B]: 40 }, season: SA }); await wait();
  await X('Xship002', 800, { k: 'ship', sh: 'sh_cor001' });               // 20 a copy
  await O({ action: 'receiveShipment', shipId: 'sh_cor001', toLoc: 'wh_pl', items: [{ bookId: B, qty: 40 }], season: SA }); await wait();
  h = await held('wh_su');
  t.push(['a correction: the 10 put back carry no shipping (' + say(h) + ')', r.ok && h.n === 860 && near(h.per, 100)]);
  h = await held('wh_pl');
  t.push(['…and the 40 that travelled carry it all (' + say(h) + ')', h.n === 140 && near(h.per * 140, 100 * 110 + 40 * 120, 0.5)]);

  // Arrived in two parts: each copy its share, once.
  await O(Object.assign({ action: 'sendShipment' }, batch('sh_par001', 'rg_in', 60), { fromRegion: 'rg_su' })); await wait();
  await X('Xship003', 600, { k: 'ship', sh: 'sh_par001' });
  for (const q of [20, 40]) { await O({ action: 'receiveShipment', shipId: 'sh_par001', toLoc: 'wh_in', items: [{ bookId: B, qty: q }], season: SA }); await wait(); }
  h = await held('wh_in');
  t.push(['a batch that arrives in two parts still shares its bill over all of it (' + say(h) + ')', h.n === 60 && near(h.per, 110)]);

  let bad = 0;
  t.forEach(([n, ok]) => { if (!ok) bad++; console.log((ok ? '  ok  ' : '  FAIL ') + n); });
  console.log(bad ? bad + ' of ' + t.length + ' failed' : 'shipedit643: all ' + t.length + ' passed');
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
