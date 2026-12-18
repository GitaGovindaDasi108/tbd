/* b462 (Gita 18 Dec round): calls for help with subjects and their own list, notifications by kind
   (Requests / To Do / Help, each Push and Email), couriers with their own receivers whose batches land in
   sub-warehouses, and sub-warehouses deleted once all their books have arrived elsewhere. */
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
  const fetchImpl = async url => {
    if (/oauth2\/v3\/certs/.test(url)) return { ok: true, status: 200, json: async () => ({ keys: [pub] }) };
    if (/open\.er-api/.test(url)) return { ok: true, status: 200, text: async () => JSON.stringify({ rates: { USD: 1, INR: 80, PLN: 4 }, time_last_update_utc: 'today' }) };
    throw new Error('offline');
  };
  const srv = makeServer({ exec, timeZone: 'UTC', fetchImpl, googleClientId: 'client-123', adminEmails: 'owner@example.com', reportSecret: 'sh' });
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
  const notes = async who => ((await who({ action: 'notices' })).result || {}).items || [];
  const t = [];
  let r;
  // ---- Calls for help have a subject, and their own list (Support › Help Requests) ----
  r = await E({ action: 'supportRequest', id: 'h1', toPerson: 'rl@example.com', text: 'No subject' });
  t.push(['a call for help needs a subject (' + (r.error || '') + ')', !r.ok && /subject/.test(r.error)]);
  r = await E({ action: 'supportRequest', id: 'h2', subject: 'Books from Delhi not arrived', toPerson: 'rl@example.com', text: 'Two boxes are late' });
  t.push(['with a subject it goes (' + (r.error || 'ok') + ')', r.ok]);
  const n = (await notes(R)).find(x => x.id === 'h2');
  t.push(['the helper reads the subject: ' + (n && n.text), !!n && n.text === 'Elena has asked you for help: “Books from Delhi not arrived”.']);
  await E({ action: 'supportRequest', id: 'h3', subject: 'Receipt printer', toPerson: 'rl@example.com', text: 'It prints blank' });
  await R({ action: 'supportSet', id: 'h3', status: 'solved' });
  let L = (await R({ action: 'supportList' })).result || {};
  t.push(['Help Requests lists both calls made of Rocco, open and solved', (L.forMe || []).length === 2 && L.forMe.some(x => x.subject === 'Receipt printer' && x.status === 'solved') && L.forMe.some(x => x.status === 'open')]);
  L = (await E({ action: 'supportList' })).result || {};
  t.push(['…and Elena sees her own two, with their subjects', (L.mine || []).length === 2 && L.mine.every(x => x.subject) && /Receipt printer/.test(L.mine.map(x => x.text).join())]);
  // ---- Notifications: Requests / To Do / Help, each by Push and Email ----
  r = await R({ action: 'setMyPref', key: 'mail', value: 'thr' });
  t.push(['letters are kept in order (' + (r.error || 'ok') + ')', r.ok && (r.result.prefs || {}).mail === 'rth']);
  await R({ action: 'setMyPref', key: 'mail', value: 't' });
  await ask({ action: 'mailTake', secret: 'sh', max: 50 });
  await E({ action: 'supportRequest', id: 'h4', subject: 'Fourth', toPerson: 'rl@example.com', text: 'x' });
  let box = (await ask({ action: 'mailTake', secret: 'sh', max: 50 })).result || [];
  t.push(['To Do only: a call for help is not emailed', !box.some(m => /Fourth/.test(m.subject || ''))]);
  await R({ action: 'setMyPref', key: 'mail', value: 'h' });
  await E({ action: 'supportRequest', id: 'h5', subject: 'Fifth', toPerson: 'rl@example.com', text: 'x' });
  box = (await ask({ action: 'mailTake', secret: 'sh', max: 50 })).result || [];
  t.push(['Help only: it is emailed', box.some(m => /Fifth/.test(m.subject || ''))]);
  // ---- Couriers with their own receivers, into sub-warehouses on arrival ----
  await O({ action: 'adjustStockBulk', location: 'wh_pl', items: [{ bookId: book, delta: 20 }], override: true, season: SA });
  r = await O({ season: SA, action: 'sendShipment', fromRegion: 'rg_pl', toRegion: 'rg_it', toLoc: 'wh_it', fromLoc: 'wh_pl', shipId: 'sh_two1', mode: 'devotee',
    items: [{ bookId: book, qty: 10, fromLoc: 'wh_pl' }], carrier: 'Madhava', receiver: 'Mira', swb: true,
    parts: [{ carrier: 'Madhava', items: { [book]: 6 }, receiver: 'Mira' }, { carrier: 'Gopal', items: { [book]: 4 }, receiver: 'Nanda Kishor', receiverPhone: '+39 1' }] });
  t.push(['two couriers, each with a receiver, sent in transit (' + (r.error || 'ok') + ')', r.ok]);
  let S = (await O({ action: 'getState', season: SA })).state;
  const sh = (S.shipments || []).find(x => x.shipId === 'sh_two1') || {};
  t.push(['the batch is in transit and remembers the sub-warehouses choice', sh.status === 'IN_TRANSIT' && sh.swb === true && (sh.parts || []).length === 2 && sh.parts[1].receiver === 'Nanda Kishor']);
  const qty = (st, loc) => ((st.inventory || []).find(i => i.location === loc && i.bookId === book) || {}).qty || 0;
  for (const p of sh.parts) {
    r = await O({ season: SA, action: 'receiveShipment', shipId: 'sh_two1', toLoc: 'wh_it', partId: p.id, items: [{ bookId: book, qty: p.items[book] }], note: 'Arrived with ' + p.carrier });
    t.push([p.carrier + ' arrives (' + (r.error || 'ok') + ')', r.ok]);
  }
  S = (await O({ action: 'getState', season: SA })).state;
  const hs = (S.holders || []).filter(h => h.regionId === 'rg_it');
  const mira = hs.find(h => h.name === 'Mira'), nk2 = hs.find(h => h.name === 'Nanda Kishor');
  t.push(['each batch landed in its receiver’s own sub-warehouse', !!mira && !!nk2 && qty(S, mira.holderId) === 6 && qty(S, nk2.holderId) === 4 && qty(S, 'wh_it') === 0]);
  t.push(['…and the batch has arrived', ((S.shipments || []).find(x => x.shipId === 'sh_two1') || {}).status === 'ARRIVED']);
  // A second batch to Mira goes into the same sub-warehouse.
  await O({ season: SA, action: 'sendShipment', fromRegion: 'rg_pl', toRegion: 'rg_it', toLoc: 'wh_it', fromLoc: 'wh_pl', shipId: 'sh_two2', mode: 'devotee',
    items: [{ bookId: book, qty: 3, fromLoc: 'wh_pl' }], carrier: 'Madhava', receiver: 'Mira', swb: true,
    parts: [{ carrier: 'Madhava', items: { [book]: 2 }, receiver: 'Mira' }, { carrier: 'Hari', items: { [book]: 1 }, receiver: 'mira ' }] });
  S = (await O({ action: 'getState', season: SA })).state;
  for (const p of ((S.shipments || []).find(x => x.shipId === 'sh_two2') || {}).parts || [])
    await O({ season: SA, action: 'receiveShipment', shipId: 'sh_two2', toLoc: 'wh_it', partId: p.id, items: [{ bookId: book, qty: p.items[book] }] });
  S = (await O({ action: 'getState', season: SA })).state;
  t.push(['a receiver already keeping books gets the new ones in the same sub-warehouse', (S.holders || []).filter(h => h.regionId === 'rg_it' && /^mira$/i.test(h.name)).length === 1 && qty(S, mira.holderId) === 9]);
  // ---- Delete a sub-warehouse once all its books have arrived elsewhere ----
  await O({ season: SA, action: 'saveHolder', newHolderId: 'hd_keepr1', regionId: 'rg_pl', name: 'Radha', phone: '' });
  await O({ action: 'adjustStockBulk', location: 'hd_keepr1', items: [{ bookId: book, delta: 4 }], override: true, season: SA });
  r = await O({ season: SA, action: 'sendShipment', fromRegion: 'rg_pl', toRegion: 'rg_it', toLoc: 'ev_rome', fromLoc: 'wh_pl', shipId: 'sh_drop1', mode: 'devotee',
    items: [{ bookId: book, qty: 4, fromLoc: 'hd_keepr1' }], carrier: 'Madhava', dropHolders: ['hd_keepr1'] });
  S = (await O({ action: 'getState', season: SA })).state;
  t.push(['the emptied sub-warehouse stays while the books travel (' + (r.error || 'ok') + ')', (S.holders || []).some(h => h.holderId === 'hd_keepr1')]);
  await O({ season: SA, action: 'receiveShipment', shipId: 'sh_drop1', toLoc: 'ev_rome', items: [{ bookId: book, qty: 4 }] });
  S = (await O({ action: 'getState', season: SA })).state;
  t.push(['…and is gone once they have arrived', !(S.holders || []).some(h => h.holderId === 'hd_keepr1')]);
  await O({ season: SA, action: 'saveHolder', newHolderId: 'hd_keepr2', regionId: 'rg_pl', name: 'Govinda', phone: '' });
  await O({ action: 'adjustStockBulk', location: 'hd_keepr2', items: [{ bookId: book, delta: 4 }], override: true, season: SA });
  await O({ season: SA, action: 'sendShipment', fromRegion: 'rg_pl', toRegion: 'rg_it', toLoc: 'ev_rome', fromLoc: 'wh_pl', shipId: 'sh_drop2', mode: 'devotee',
    items: [{ bookId: book, qty: 2, fromLoc: 'hd_keepr2' }], carrier: 'Madhava', dropHolders: ['hd_keepr2'] });
  await O({ season: SA, action: 'receiveShipment', shipId: 'sh_drop2', toLoc: 'ev_rome', items: [{ bookId: book, qty: 2 }] });
  S = (await O({ action: 'getState', season: SA })).state;
  t.push(['a sub-warehouse that still holds books is never deleted', (S.holders || []).some(h => h.holderId === 'hd_keepr2') && qty(S, 'hd_keepr2') === 2]);
  const bad = t.filter(x => !x[1]);
  t.forEach(x => console.log((x[1] ? '  ✓ ' : '  ✗ ') + x[0]));
  console.log(bad.length ? bad.length + ' FAILED' : 'transfer463: all ' + t.length + ' passed');
  process.exit(bad.length ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
