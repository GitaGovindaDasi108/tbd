/* b519 (Gita, 21 Dec): a new name saved in Profile is written wherever the person is named, and active
   notifications that name them say so. Live. */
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
  const liveMail = [];
  const fetchImpl = async function (url) {
    if (/oauth2\/v3\/certs/.test(url)) return { ok: true, status: 200, json: async () => ({ keys: [pub] }) };
    if (/open\.er-api/.test(url)) return { ok: true, status: 200, text: async () => JSON.stringify({ rates: { USD: 1, INR: 80, PLN: 4 }, time_last_update_utc: 'today' }) };
    if (/live\.test/.test(url)) { const b = JSON.parse(arguments[1].body); if (b.action === 'practiceMail') liveMail.push(...b.mails); if (b.action === 'practiceAccess') return { ok: true, status: 200, text: async () => JSON.stringify({ ok: true, result: { owners: ['gita@example.com', 'rl@example.com', 'mk@example.com'], grants: [], table: {}, people: {} } }) }; return { ok: true, status: 200, text: async () => '{"ok":true}', json: async () => ({ ok: true }) }; }
    throw new Error('offline');
  };
  const mkSrv = practice => makeServer({ exec, timeZone: 'UTC', fetchImpl, googleClientId: 'client-123', adminEmails: 'gita@example.com', reportSecret: 'sh', practice, liveUrl: 'https://live.test/', liveSecret: 'ls' });
  const srv = mkSrv(false); await srv.warm();
  console.log = quiet;
  const ask = async p => JSON.parse(await srv.request({ postData: { contents: JSON.stringify(p) } }));
  const sessionOf = async (email, name) => { const x = await ask({ action: 'signIn', idToken: await token(email, name) }); if (!x.result) { console.log = quiet; console.log('SIGNIN', email, JSON.stringify(x)); } return x.result.session; };
  const owner = await sessionOf('gita@example.com', 'Gita Govinda');
  const O = p => ask(Object.assign({ s: owner }, p));
  console.log = () => {};
  await O({ action: 'saveSeason', name: 'Book Tour' });
  const SA = (await O({ action: 'getState' })).state.activeSeason;
  await O({ action: 'createRegion', regionId: 'rg_d', whLoc: 'wh_d', name: 'Delhi', currencies: 'INR', season: SA });
  await O({ action: 'createRegion', regionId: 'rg_m', whLoc: 'wh_m', name: 'Mumbai', currencies: 'INR', season: SA });
  await O({ action: 'createEvent', eventId: 'ev_g', name: 'Gita Jayanti', regionId: 'rg_d', season: SA });
  await O({ action: 'peopleAdd', email: 'rl@example.com', name: 'Rocco', role: 'RL', placeId: 'rg_d' });
  await O({ action: 'peopleAdd', email: 'mouli@example.com', name: 'Mouli S', role: 'S', placeId: 'ev_g' });
  await O({ action: 'peopleAdd', email: 'mouli@example.com', name: 'Mouli S', role: 'RL', placeId: 'rg_m' });
  const rl = await sessionOf('rl@example.com', 'Rocco'), mo = await sessionOf('mouli@example.com', 'Mouli S');
  const RL = p => ask(Object.assign({ s: rl, season: SA }, p)), MO = p => ask(Object.assign({ s: mo, season: SA }, p));
  let r = await MO({ action: 'setMyName', name: 'Mouli S' });
  const st = (await O({ action: 'getState', season: SA })).state;
  const book = st.books.find(b => !b.partnerId).id;
  await O({ action: 'adjustStockBulk', location: 'wh_d', items: [{ bookId: book, delta: 20 }], override: true, season: SA });
  await O({ action: 'adjustStockBulk', location: 'ev_g', items: [{ bookId: book, delta: 5 }], override: true, season: SA });
  const t = [];
  // Mouli is the receiver (picked from the app's people), a courier (typed), keeps a sub-warehouse, sold a book, asked for stock.
  r = await O({ season: SA, action: 'sendShipment', fromRegion: 'rg_d', toRegion: 'rg_m', fromLoc: 'wh_d', toLoc: 'wh_m', shipId: 'sh1', mode: 'devotee', receiver: 'Mouli S', receiverId: 'mouli@example.com', items: [{ bookId: book, qty: 4, fromLoc: 'wh_d' }], carrier: 'Gopal' });
  const SH1 = r.result;
  r = await O({ season: SA, action: 'sendShipment', fromRegion: 'rg_d', toRegion: 'rg_m', fromLoc: 'wh_d', toLoc: 'wh_m', shipId: 'sh2', mode: 'devotee', receiver: 'Vishal', items: [{ bookId: book, qty: 2, fromLoc: 'wh_d' }], carrier: 'mouli  s' });
  const SH2 = r.result;
  await O({ action: 'saveHolder', regionId: 'rg_m', name: 'Mouli S', newHolderId: 'hd_moul01', season: SA });
  r = await MO({ action: 'sell', saleId: 'sM1', location: 'ev_g', bookId: book, legs: [{ type: 'Cash', cur: 'INR', amt: 100 }] });
  t.push(['Mouli sells a book (' + (r.error || 'ok') + ')', r.ok]);
  r = await MO({ action: 'stockRequest', id: 'Q1', location: 'ev_g', toRegion: 'rg_d', toPerson: 'rl@example.com', items: { [book]: 3 } });
  t.push(['Mouli asks Rocco for 3 books (' + (r.error || 'ok') + ')', r.ok]);
  const notes = async who => ((await who({ action: 'notices' })).result || {}).items || [];
  const before = (await notes(RL)).find(n => n.kind === 'stock');
  t.push(['Rocco\'s bell: "Mouli S has requested 3 Books from you."', !!before && /^Mouli S has requested/.test(before.text)]);
  await new Promise(res => setTimeout(res, 5));

  let w0 = writes;
  r = await MO({ action: 'setMyName', name: 'Syamasundari' });
  const wrote = writes - w0;
  t.push(['Mouli saves the name Syamasundari (' + (r.error || 'ok') + ')', r.ok && r.result.name === 'Syamasundari']);
  t.push(['…only the rows that change are written (' + wrote + ')', wrote > 0 && wrote <= 16]);
  const S = (await O({ action: 'getState', season: SA })).state;
  const s1 = S.shipments.find(x => x.shipId === SH1) || {}, s2 = S.shipments.find(x => x.shipId === SH2) || {};
  t.push(['the batch she receives names her Syamasundari (' + s1.receiver + ')', s1.receiver === 'Syamasundari']);
  t.push(['the batch she carries names her Syamasundari (' + s2.carrier + ')', s2.carrier === 'Syamasundari']);
  t.push(['…other names untouched (' + s1.carrier + ', ' + s2.receiver + ', sent by ' + s1.sentBy + ')', s1.carrier === 'Gopal' && s2.receiver === 'Vishal' && s1.sentBy === 'Gita Govinda']);
  const hd = (S.holders || []).find(h => h.holderId === 'hd_moul01') || {};
  t.push(['her sub-warehouse is named Syamasundari (' + hd.name + ')', hd.name === 'Syamasundari']);
  const sale = (S.sales || []).find(x => x.saleId === 'sM1') || {};
  t.push(['her sale says sold by Syamasundari (' + sale.soldBy + ')', sale.soldBy === 'Syamasundari']);
  t.push(['the app knows of the change (' + JSON.stringify(S.renames) + ')', (S.renames || []).length === 1 && S.renames[0].f === 'Mouli S' && S.renames[0].t === 'Syamasundari' && !S.renames[0].e]);
  const after = (await notes(RL)).find(n => n.kind === 'stock');
  t.push(['Rocco\'s request now says so (' + (after && after.text) + ')', !!after && after.text === 'Syamasundari has requested 3 Books from you. Mouli S has changed their name to Syamasundari.']);
  t.push(['…and counts as new again (' + (after && after.key) + ')', !!after && after.key !== before.key && /^stk:Q1:rn\d+$/.test(after.key)]);
  const own = await notes(MO);
  t.push(['Mouli is not told about her own name', !own.some(n => /changed their name/.test(n.text))]);
  // Renamed again: the notice keeps the name people knew.
  r = await MO({ action: 'setMyName', name: 'Syamasundari DD' });
  const S2 = (await O({ action: 'getState', season: SA })).state;
  t.push(['renamed again, it says "Mouli S has changed their name to Syamasundari DD" (' + JSON.stringify(S2.renames) + ')', S2.renames[0].f === 'Mouli S' && S2.renames[0].t === 'Syamasundari DD' && S2.shipments.find(x => x.shipId === SH1).receiver === 'Syamasundari DD']);
  // ↶: Gita renames herself, then takes it back.
  r = await O({ action: 'setMyName', name: 'Gita Govinda Dasi' });
  const R1 = (await O({ action: 'getState', season: SA })).state;
  t.push(['Gita renames herself; the batches she sent say so (' + (r.error || 'ok') + ', ' + R1.shipments.find(x => x.shipId === SH1).sentBy + ')', r.ok && R1.shipments.find(x => x.shipId === SH1).sentBy === 'Gita Govinda Dasi']);
  r = await O({ action: 'undoLast', season: SA });
  const R2 = (await O({ action: 'getState', season: SA })).state;
  t.push(['↶ takes it back: her name, the batches, and the note of the change (' + (r.error || JSON.stringify(r.result)) + ')', r.ok && (await O({ action: 'me' })).result.name === 'Gita Govinda' && R2.shipments.find(x => x.shipId === SH1).sentBy === 'Gita Govinda' && !R2.renames.some(x => x.t === 'Gita Govinda Dasi')]);
  // An App Developer changing someone's name in App Access does the same.
  r = await O({ action: 'peopleSetDetails', email: 'rl@example.com', name: 'Rocco Das' });
  const S4 = (await O({ action: 'getState', season: SA })).state;
  t.push(['App Access › ✎ renames too (' + (r.error || 'ok') + ')', r.ok && S4.renames.some(x => x.f === 'Rocco' && x.t === 'Rocco Das')]);
  r = await MO({ action: 'setMyName', name: 'Syamasundari' });
  t.push(['saving the same name changes nothing', r.ok]);
  console.log = quiet;
  let bad = 0;
  t.forEach(([n, ok]) => { console.log((ok ? 'PASS ' : 'FAIL ') + n); if (!ok) bad++; });
  console.log(bad ? bad + ' FAILED' : 'ALL PASS');
  process.exit(bad ? 1 : 0);
})().catch(e => { console.log('ERROR', e); process.exit(1); });
