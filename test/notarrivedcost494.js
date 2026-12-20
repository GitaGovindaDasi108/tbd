/* b494: Not Arrived Yet on the real server: practice only for now, and a printing's cost per copy stays the same. */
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
  const srv = mk(true), live = mk(false);
  await srv.warm();
  console.log = quiet;
  const asker = s => async p => JSON.parse(await s.request({ postData: { contents: JSON.stringify(p) } }));
  const ask = asker(srv), askLive = asker(live);
  const owner = (await ask({ action: 'signIn', idToken: await token('owner@example.com', 'The Owner') })).result.session;
  const O = p => ask(Object.assign({ s: owner }, p));
  await O({ action: 'saveSeason', name: 'Europe Tour' });
  const SA = (await O({ action: 'getState' })).state.activeSeason;
  await O({ action: 'createRegion', regionId: 'rg_in', whLoc: 'wh_in', name: 'Delhi', currencies: 'INR,USD', season: SA });
  await O({ action: 'createRegion', regionId: 'rg_pl', whLoc: 'wh_pl', name: 'Poland', currencies: 'PLN,EUR,USD', season: SA });
  await O({ action: 'addBook', id: 'bk_seasons', name: 'Seasons (English)', cat: 'big', season: SA });
  const st = (await O({ action: 'getState' })).state;
  const old = st.books.find(b => !b.partnerId && b.id !== 'bk_seasons').id;
  const t = [];
  const wait = () => new Promise(r => setTimeout(r, 5));
  const near = (a, b, e) => Math.abs(a - b) < (e || 0.02);
  const X = (id, amt, link) => O({ action: 'expSave', id, kind: 'record', location: 'rg_in', date: '2026-12-20',
    desc: 'Printing', cur: 'INR', amt, forEmail: '*general', bookLink: link });
  // 500 copies added as already there, 50,000 rupees printing (100 a copy).
  await O({ action: 'adjustStockBulk', location: 'wh_in', items: [{ bookId: 'bk_seasons', delta: 500 }], override: true, movePrefix: 'Mhcpub1', note: 'From Publisher - Harper Collins', season: SA });
  await wait();
  await X('Xprnt001', 50000, { k: 'print', src: 'm:Mhcpub1' });
  const na = { action: 'sendShipment', local: true, mode: 'devotee', carrier: 'Hari', fromRegion: 'rg_in', toRegion: 'rg_in', fromLoc: 'wh_in', toLoc: 'wh_in',
    fromAdd: 'Mhcpub1', origin: 'Publisher - Harper Collins', items: [{ bookId: 'bk_seasons', qty: 50 }], season: SA };
  const lo = (await askLive({ action: 'signIn', idToken: await token('owner@example.com', 'The Owner') })).result.session;
  let r = await askLive(Object.assign({ s: lo, shipId: 'sh_naliv1' }, na));
  t.push(['b496: the live app no longer refuses Not Arrived Yet as practice only (' + (r.error || 'ok') + ')', !/practice app/.test(r.error || '')]);
  r = await O(Object.assign({ shipId: 'sh_naprc1' }, na));
  t.push(['the practice app marks 50 not arrived yet', r.ok]);
  await wait();
  r = await O({ action: 'bookCostOpts' });
  t.push(['the printing still counts all 500 copies', r.ok && r.result.printings.some(x => x.id === 'm:Mhcpub1' && x.books[0].q === 500)]);
  await O({ action: 'sell', saleId: 'sNA1', location: 'wh_in', bookId: 'bk_seasons', legs: [{ type: 'Cash', cur: 'INR', amt: 500 }], season: SA });
  await O({ action: 'receiveShipment', shipId: 'sh_naprc1', toLoc: 'wh_in', items: [{ bookId: 'bk_seasons', qty: 50 }], season: SA });
  await wait();
  await O({ action: 'sell', saleId: 'sNA2', location: 'wh_in', bookId: 'bk_seasons', legs: [{ type: 'Cash', cur: 'INR', amt: 500 }], season: SA });
  await wait();
  r = await O({ action: 'bookCostSales' });
  const C = r.ok ? r.result.sales : {};
  t.push(['a copy sold while 50 were in transit still cost 100 rupees', C.sNA1 && near(C.sNA1.o.INR, 100)]);
  t.push(['a copy sold after they arrived still cost 100 rupees', C.sNA2 && near(C.sNA2.o.INR, 100)]);
  t.forEach(([n, ok]) => console.log((ok ? 'PASS' : 'FAIL'), n));
  process.exit(0);
})().catch(e => { console.log('FAIL', e && e.stack || e); process.exit(1); });
