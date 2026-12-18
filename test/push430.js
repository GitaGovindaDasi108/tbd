/* Phone notifications (b430, Gita 16 Dec: "Build in the phone notifications as well").
   Web Push: the server signs (VAPID) and encrypts (RFC 8291) a short message for
   each phone that turned it on; the phone maker's push service delivers it. */
const path = require('path');
const ROOT = path.join(__dirname, '..');
require('child_process').execFileSync(process.execPath, [path.join(ROOT, 'server', 'build.cjs')], { stdio: 'ignore' });

(async () => {
  const quiet = console.log; console.log = () => {};
  const { DatabaseSync } = require('node:sqlite');
  const db = new DatabaseSync(':memory:');
  let writes = 0;
  const exec = (sql, ...p) => { const st = db.prepare(sql); if (/^\s*select/i.test(sql)) return st.all(...p); const r = st.run(...p); writes += Number(r.changes) || 0; return []; };
  const { makeServer } = await import(path.join(ROOT, 'server', 'src', 'core.js'));
  const pair = await crypto.subtle.generateKey({ name: 'RSASSA-PKCS1-v1_5', modulusLength: 2048,
    publicExponent: new Uint8Array([1, 0, 1]), hash: 'SHA-256' }, true, ['sign', 'verify']);
  const pub = Object.assign(await crypto.subtle.exportKey('jwk', pair.publicKey), { kid: 'k1', alg: 'RS256', use: 'sig' });
  const b64 = x => Buffer.from(typeof x === 'string' ? x : JSON.stringify(x)).toString('base64url');
  async function token(email, name) {
    const head = b64({ alg: 'RS256', kid: 'k1', typ: 'JWT' });
    const body = b64({ iss: 'https://accounts.google.com', aud: 'client-123', email, name, email_verified: true, exp: Math.floor(Date.now() / 1000) + 3600 });
    const sig = await crypto.subtle.sign('RSASSA-PKCS1-v1_5', pair.privateKey, new TextEncoder().encode(head + '.' + body));
    return head + '.' + body + '.' + Buffer.from(sig).toString('base64url');
  }
  const te = new TextEncoder(), td = new TextDecoder();
  const sent = []; let pushStatus = 201;
  const fetchImpl = async (url, init) => {
    if (/oauth2\/v3\/certs/.test(url)) return { ok: true, status: 200, json: async () => ({ keys: [pub] }) };
    if (/open\.er-api/.test(url)) return { ok: true, status: 200, text: async () => JSON.stringify({ rates: { USD: 1, INR: 80, PLN: 4 }, time_last_update_utc: 'today' }) };
    if (/^https:\/\/push\.example\//.test(url)) { sent.push({ url, init }); return { ok: pushStatus < 300, status: pushStatus }; }
    throw new Error('offline');
  };
  const srv = makeServer({ exec, timeZone: 'UTC', fetchImpl, googleClientId: 'client-123', adminEmails: 'owner@example.com', reportSecret: 'sh', readKey: 'x'.repeat(30) });
  await srv.warm();
  console.log = quiet;
  const ask = async p => JSON.parse(await srv.request({ postData: { contents: JSON.stringify(p) } }));
  const sessionOf = async (email, name) => (await ask({ action: 'signIn', idToken: await token(email, name) })).result.session;
  const owner = await sessionOf('owner@example.com', 'The Owner');
  const O = p => ask(Object.assign({ s: owner }, p));
  await O({ action: 'saveSeason', name: 'Europe Tour' });
  const SA = (await O({ action: 'getState' })).state.activeSeason;
  await O({ action: 'createRegion', regionId: 'rg_it', whLoc: 'wh_it', name: 'Italy', currencies: 'EUR,USD', season: SA });
  await O({ action: 'createRegion', regionId: 'rg_pl', whLoc: 'wh_pl', name: 'Poland', currencies: 'PLN,USD', season: SA });
  await O({ action: 'createEvent', eventId: 'ev_rome', name: 'Rome Festival', regionId: 'rg_it', season: SA });
  await O({ action: 'peopleAdd', email: 'el@example.com', name: 'Elena', role: 'EL', placeId: 'ev_rome' });
  await O({ action: 'peopleAdd', email: 'rl@example.com', name: 'Rocco', role: 'RL', placeId: 'rg_it' });
  await O({ action: 'peopleAdd', email: 'pl@example.com', name: 'Piotr', role: 'RL', placeId: 'rg_pl' });
  const st = (await O({ action: 'getState' })).state;
  const book = st.books.find(b => !b.partnerId).id;
  await O({ action: 'adjustStockBulk', location: 'wh_pl', items: [{ bookId: book, delta: 5 }], override: true, season: SA });
  await O({ action: 'adjustStockBulk', location: 'ev_rome', items: [{ bookId: book, delta: 5 }], override: true, season: SA });
  const el = await sessionOf('el@example.com', 'Elena'), rl = await sessionOf('rl@example.com', 'Rocco'), pl = await sessionOf('pl@example.com', 'Piotr');
  const E = p => ask(Object.assign({ s: el, season: SA }, p)), R = p => ask(Object.assign({ s: rl, season: SA }, p)), PL = p => ask(Object.assign({ s: pl, season: SA }, p));
  const t = [];
  const { b64u, unb64u } = await import(path.join(ROOT, 'server', 'src', 'webpush.js'));
  // A pretend phone: its own key pair and secret, as a browser makes them.
  async function phone(id) {
    const kp = await crypto.subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveBits']);
    const pubRaw = new Uint8Array(await crypto.subtle.exportKey('raw', kp.publicKey));
    const authS = crypto.getRandomValues(new Uint8Array(16));
    return { kp, pubRaw, authS, sub: { endpoint: 'https://push.example/' + id, keys: { p256dh: b64u(pubRaw), auth: b64u(authS) } } };
  }
  const hmac = async (k, d) => new Uint8Array(await crypto.subtle.sign('HMAC', await crypto.subtle.importKey('raw', k, { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']), d));
  const cat = (...a) => { const o = new Uint8Array(a.reduce((n, x) => n + x.length, 0)); let i = 0; a.forEach(x => { o.set(x, i); i += x.length; }); return o; };
  // What the phone does with what arrives (RFC 8291), to check it can be read.
  async function open(ph, body) {
    body = new Uint8Array(body);
    const salt = body.slice(0, 16), idlen = body[20], asPub = body.slice(21, 21 + idlen), ct = body.slice(21 + idlen);
    const asKey = await crypto.subtle.importKey('raw', asPub, { name: 'ECDH', namedCurve: 'P-256' }, false, []);
    const shared = new Uint8Array(await crypto.subtle.deriveBits({ name: 'ECDH', public: asKey }, ph.kp.privateKey, 256));
    const ikm = await hmac(await hmac(ph.authS, shared), cat(te.encode('WebPush: info\0'), ph.pubRaw, asPub, new Uint8Array([1])));
    const prk = await hmac(salt, ikm);
    const cek = (await hmac(prk, cat(te.encode('Content-Encoding: aes128gcm\0'), new Uint8Array([1])))).slice(0, 16);
    const nonce = (await hmac(prk, cat(te.encode('Content-Encoding: nonce\0'), new Uint8Array([1])))).slice(0, 12);
    const plain = new Uint8Array(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: nonce }, await crypto.subtle.importKey('raw', cek, { name: 'AES-GCM' }, false, ['decrypt']), ct));
    if (plain[plain.length - 1] !== 2) throw new Error('bad padding');
    return JSON.parse(td.decode(plain.slice(0, -1)));
  }
  async function vapidOk(header, key, endpoint) {
    const m = /^vapid t=([^,]+), k=(.+)$/.exec(header || ''); if (!m || m[2] !== key) return false;
    const [h, b, s] = m[1].split('.'), claims = JSON.parse(td.decode(unb64u(b)));
    const raw = unb64u(key), jwk = { kty: 'EC', crv: 'P-256', x: b64u(raw.slice(1, 33)), y: b64u(raw.slice(33)) };
    const v = await crypto.subtle.importKey('jwk', jwk, { name: 'ECDSA', namedCurve: 'P-256' }, false, ['verify']);
    return await crypto.subtle.verify({ name: 'ECDSA', hash: 'SHA-256' }, v, unb64u(s), te.encode(h + '.' + b))
      && claims.aud === new URL(endpoint).origin && claims.exp > Date.now() / 1000 && /^https:\/\//.test(claims.sub);
  }

  let r = await ask({ action: 'pushKey' });
  t.push(['the key needs a sign-in', !r.ok]);
  r = await PL({ action: 'pushKey' });
  const key = r.result && r.result.key;
  t.push(['a signed-in person gets the server\'s public key', r.ok && unb64u(key).length === 65 && unb64u(key)[0] === 4]);
  t.push(['…the same each time', (await R({ action: 'pushKey' })).result.key === key]);
  const ph1 = await phone('a1'), ph2 = await phone('a2');
  r = await PL({ action: 'pushSub', sub: { endpoint: 'http://push.example/x', keys: ph1.sub.keys } });
  t.push(['a phone address that is not https is refused', !r.ok]);
  r = await PL({ action: 'pushSub', sub: ph1.sub });
  t.push(['Piotr turns it on for one phone (' + (r.error || 'ok') + ')', r.ok]);
  const w0 = writes; await PL({ action: 'pushSub', sub: ph1.sub });
  t.push(['turning it on again for the same phone writes nothing', writes === w0]);
  await PL({ action: 'pushSub', sub: ph2.sub });
  r = await PL({ action: 'setMyPref', key: 'push', value: 'req' });
  t.push(['…and chooses requests only', r.ok && (await PL({ action: 'notices' })).result.push === 'req']);
  // A Polish pre-order request, as in b382.
  await O({ action: 'adjustStockBulk', location: 'wh_it', items: [{ bookId: book, delta: 3 }], override: true, season: SA });
  await ask({ action: 'mailTake', secret: 'sh', max: 10 });
  t.push(['nothing is sent for what was already waiting', sent.length === 0]);
  await R({ action: 'sell', saleId: 'p9', location: 'wh_it', bookId: book, isPreorder: true, name: 'Marco', fulfilBy: 'rg_pl', legs: [{ type: 'Cash', cur: 'EUR', amt: 10 }], override: true });
  await ask({ action: 'mailTake', secret: 'sh', max: 10 });
  t.push(['a new request goes to both his phones (' + sent.length + ')', sent.length === 2 && sent.map(s => s.url).sort().join() === 'https://push.example/a1,https://push.example/a2']);
  const s1 = sent.find(s => s.url.endsWith('a1')) || { init: { headers: {} } };
  t.push(['it is signed with the server\'s key', await vapidOk(s1.init.headers.Authorization, key, s1.url)]);
  t.push(['it is sent encrypted (aes128gcm), kept a day', s1.init.headers['Content-Encoding'] === 'aes128gcm' && s1.init.headers.TTL === '86400']);
  let msg = null; try { msg = await open(ph1, s1.init.body); } catch (e) { msg = { err: String(e) }; }
  t.push(['the phone can read it: ' + JSON.stringify(msg), msg && msg.title === 'Request (Pre-order)'  /* b470: Gita, "Request (Stock, Help, etc.)" */ && msg.body === ''  /* b468: one human line */ && /#req=ful%3Ap9$/.test(msg.url)]);
  let msg2 = null; try { msg2 = await open(ph2, (sent.find(s => s.url.endsWith('a2')) || {}).init.body); } catch (e) {}
  t.push(['…and so can his other phone', msg2 && msg2.title === 'Request (Pre-order)']);
  sent.length = 0; await ask({ action: 'mailTake', secret: 'sh', max: 10 });
  t.push(['…once', sent.length === 0]);
  // A phone that is gone is forgotten.
  pushStatus = 410;
  await R({ action: 'sell', saleId: 'p10', location: 'wh_it', bookId: book, isPreorder: true, name: 'Gina', fulfilBy: 'rg_pl', legs: [{ type: 'Cash', cur: 'EUR', amt: 10 }], override: true });
  await ask({ action: 'mailTake', secret: 'sh', max: 10 });
  pushStatus = 201; sent.length = 0;
  await R({ action: 'sell', saleId: 'p11', location: 'wh_it', bookId: book, isPreorder: true, name: 'Nino', fulfilBy: 'rg_pl', legs: [{ type: 'Cash', cur: 'EUR', amt: 10 }], override: true });
  await ask({ action: 'mailTake', secret: 'sh', max: 10 });
  t.push(['phones the push service says are gone are not tried again (' + sent.length + ')', sent.length === 0]);
  // Off on one phone.
  await PL({ action: 'pushSub', sub: ph1.sub });
  r = await R({ action: 'pushOff', endpoint: ph1.sub.endpoint });
  sent.length = 0;
  await R({ action: 'sell', saleId: 'p12', location: 'wh_it', bookId: book, isPreorder: true, name: 'Ravi', fulfilBy: 'rg_pl', legs: [{ type: 'Cash', cur: 'EUR', amt: 10 }], override: true });
  await ask({ action: 'mailTake', secret: 'sh', max: 10 });
  t.push(['someone else cannot turn off Piotr\'s phone', sent.length === 1]);
  await PL({ action: 'pushOff', endpoint: ph1.sub.endpoint }); sent.length = 0;
  await R({ action: 'sell', saleId: 'p13', location: 'wh_it', bookId: book, isPreorder: true, name: 'Sita', fulfilBy: 'rg_pl', legs: [{ type: 'Cash', cur: 'EUR', amt: 10 }], override: true });
  await ask({ action: 'mailTake', secret: 'sh', max: 10 });
  t.push(['Off on his phone stops it there', sent.length === 0]);
  await PL({ action: 'pushSub', sub: ph1.sub }); sent.length = 0;
  r = await PL({ action: 'pushTest', endpoint: ph1.sub.endpoint });
  let tmsg = null; try { tmsg = await open(ph1, sent[0].init.body); } catch (e) {}
  t.push(['"Send a test" reaches this phone at once (' + JSON.stringify(r.result) + ')', r.ok && r.result.status === 201 && sent.length === 1 && tmsg && /test/.test(tmsg.body)]);
  r = await R({ action: 'pushTest', endpoint: ph1.sub.endpoint });
  t.push(['…only for one\'s own phone', r.ok && r.result.missing]);
  // b463 (Gita 18 Dec): a To Do item is its own phone message, saying what it is, and opens at it.
  await PL({ action: 'setMyPref', key: 'push', value: 'rt' });
  await ask({ action: 'mailTake', secret: 'sh', max: 10 }); sent.length = 0;
  await O({ action: 'adjustStockBulk', location: 'wh_pl', items: [{ bookId: book, delta: 2 }], override: true, season: SA });
  await PL({ action: 'sell', saleId: 'pz1', location: 'wh_pl', bookId: book, pending: true, name: 'Bhakta Jan', legs: [{ type: 'Cash', cur: 'PLN', amt: 30 }], override: true, season: SA });
  await ask({ action: 'mailTake', secret: 'sh', max: 10 });
  const tds = []; for (const x of sent.filter(s => s.url.endsWith('a1'))) { try { tds.push(await open(ph1, x.init.body)); } catch (e) {} }
  const tdm = tds.find(m => m && /#req=/.test(m.url) && !/new items? (is|are) on your To Do/.test(m.title));
  t.push(['a new To Do item is its own phone message, opening at it: ' + JSON.stringify(tdm || tds), !!tdm && tdm.title.length > 5]);
  const exp = await ask({ action: 'readOnly', what: 'export', key: 'x'.repeat(30) });
  t.push(['the server\'s private key never leaves in an export', exp.ok && !JSON.stringify(exp).includes('vapidJwk')]);

  let fails = 0;
  t.forEach(([name, ok]) => { if (!ok) fails++; console.log((ok ? '  ✓ ' : '  ✗ ') + name); });
  console.log(fails ? fails + ' FAILED' : 'push430: all ' + t.length + ' passed');
  process.exit(fails ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
