/* Request More Stock goes to people (b433, Gita 17 Dec: "the requests should go to
   people, not locations"; Global Level picks the place, then the person). */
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
  await O({ action: 'getState', season: 'HQ' });                     // Global Level exists, as in the real app
  await O({ action: 'createRegion', regionId: 'rg_it', whLoc: 'wh_it', name: 'Italy', currencies: 'EUR,USD', season: SA });
  await O({ action: 'createRegion', regionId: 'rg_pl', whLoc: 'wh_pl', name: 'Poland', currencies: 'PLN,USD', season: SA });
  await O({ action: 'createEvent', eventId: 'ev_rome', name: 'Rome Festival', regionId: 'rg_it', season: SA });
  await O({ action: 'peopleAdd', email: 'el@example.com', name: 'Elena', role: 'EL', placeId: 'ev_rome' });
  await O({ action: 'peopleAdd', email: 'rl@example.com', name: 'Rocco', role: 'RL', placeId: 'rg_it' });
  await O({ action: 'peopleAdd', email: 'pl@example.com', name: 'Piotr', role: 'RL', placeId: 'rg_pl' });
  await O({ action: 'peopleAdd', email: 'ra@example.com', name: 'Rasa', role: 'IN', placeId: 'rg_it' });
  const st = (await O({ action: 'getState' })).state;
  const book = st.books.find(b => !b.partnerId).id;
  await O({ action: 'adjustStockBulk', location: 'wh_pl', items: [{ bookId: book, delta: 5 }], override: true, season: SA });
  await O({ action: 'adjustStockBulk', location: 'ev_rome', items: [{ bookId: book, delta: 5 }], override: true, season: SA });
  const el = await sessionOf('el@example.com', 'Elena'), rl = await sessionOf('rl@example.com', 'Rocco'), pl = await sessionOf('pl@example.com', 'Piotr');
  const E = p => ask(Object.assign({ s: el, season: SA }, p)), R = p => ask(Object.assign({ s: rl, season: SA }, p)), PL = p => ask(Object.assign({ s: pl, season: SA }, p));
  const notes = async who => ((await who({ action: 'notices' })).result || {}).items || [];
  const ra = await sessionOf('ra@example.com', 'Rasa');
  const RA = p => ask(Object.assign({ s: ra, season: SA }, p));
  const t = [];
  let r = await E({ action: 'stockReqPeople', location: 'ev_rome' });
  const pp = (r.result || []).map(x => x.name + ':' + x.level + ':' + x.role);
  t.push(['an event can ask the people above it, nearest first (' + pp.join(', ') + ')', r.ok &&
    pp[0] === 'Rocco:1:Regional Lead' && pp.includes('Rasa:1:Inventory') && pp.some(x => /:3:Universal$/.test(x)) && !pp.some(x => /^Piotr/.test(x)) && !pp.some(x => /^Elena/.test(x))]);
  r = await R({ action: 'stockReqPeople', location: 'wh_it' });
  t.push(['a region\'s warehouse asks only those above the region (' + (r.result || []).map(x => x.name).join(', ') + ')', r.ok && r.result.length && !r.result.some(x => x.level === 1)]);
  r = await E({ action: 'stockRequest', id: 'w1', location: 'ev_rome', toRegion: 'rg_it', toPerson: 'pl@example.com', items: { [book]: 2 } });
  t.push(['asking someone not above the place is refused (' + (r.error || 'ok') + ')', !r.ok]);
  r = await E({ action: 'stockRequest', id: 'w2', location: 'ev_rome', toRegion: 'rg_pl', toPerson: 'rl@example.com', items: { [book]: 2, [st.books.filter(b => !b.partnerId)[1].id]: 3 } });
  t.push(['Elena asks Rocco by name (' + (r.error || 'ok') + ')', r.ok]);
  const g = (await E({ action: 'getState' })).state; const w2 = (g.stockReqs || []).find(x => x.id === 'w2') || {};
  t.push(['it is kept as asked of Rocco, at his region (whatever the page sent)', w2.toPerson === 'rl@example.com' && w2.toName === 'Rocco' && w2.toRegion === 'rg_it']);
  t.push(['Rocco is notified: "Elena has requested 5 Books from you."', (await notes(R)).some(n => n.key === 'stk:w2' && n.text === 'Elena has requested 5 Books from you.')]);
  t.push(['Rasa (Inventory, same region) is not', !(await notes(RA)).some(n => n.key === 'stk:w2')]);
  t.push(['Universal is not', !(await notes(O)).some(n => n.key === 'stk:w2')]);
  r = await RA({ action: 'stockRequestSet', id: 'w2', status: 'sent' });
  t.push(['Rasa cannot answer it (' + (r.error || 'ok') + ')', !r.ok && /Rocco/.test(r.error)]);
  r = await R({ action: 'stockRequestSet', id: 'w2', status: 'sent' });
  t.push(['Rocco can', r.ok]);
  const act = JSON.stringify((await O({ action: 'activity', season: SA })).result || '');
  t.push(['the Activity Log names him', /Asked Rocco for more stock for Rome Festival/.test(act)]);
  // Global Level: the place first, then the person.
  r = await O({ action: 'stockReqPlaces' });
  const places2 = (r.result || []).map(x => x.loc);
  t.push(['Global Level lists the places that can ask (' + places2.join(', ') + ')', r.ok && places2.includes('wh_it') && places2.includes('ev_rome') && places2.includes('wh_pl')]);
  const me = (await O({ action: 'stockReqPeople', location: 'ev_rome' })).result.find(x => x.level === 3);
  r = await O({ action: 'stockRequest', id: 'w3', location: 'ev_rome', toRegion: 'rg_hq', toPerson: me.email, items: { [book]: 1 } });
  t.push(['Universal asks for Rome Festival, of a Global Level person (' + (r.error || 'ok') + ')', r.ok]);
  t.push(['…who is notified', (await notes(O)).some(n => n.key === 'stk:w3')]);
  t.push(['…and Rocco is not', !(await notes(R)).some(n => n.key === 'stk:w3')]);
  const om = ((await O({ action: 'notices' })).result || {}).mine || [];
  t.push(['Universal sees their own request in Your requests (' + om.map(x => x.id) + ')', om.some(x => x.id === 'w3')]);
  // Old way (a page from before b433): still to the region.
  r = await E({ action: 'stockRequest', id: 'w4', location: 'ev_rome', toRegion: 'rg_it', items: { [book]: 1 } });
  t.push(['a request with no person still goes to the region\'s leads', r.ok && (await notes(R)).some(n => n.key === 'stk:w4')]);

  // b435: the asker hears back, and sees their own requests by state.
  const en = await notes(E);
  t.push(['Elena is told Rocco sent it', en.some(n => n.key === 'ans:w2:sent' && n.group === 'ans' && n.text === 'Rocco has sent the 5 Books you requested.')]);
  let mine = ((await E({ action: 'notices' })).result || {}).mine || [];
  const m2 = mine.find(x => x.id === 'w2') || {};
  t.push(['her own requests, one line each (' + m2.text + ')', m2.text === 'You requested 5 Books from Rocco.' && m2.status === 'sent' && m2.lines.length >= 3]);
  await E({ action: 'setMyPref', key: 'mail', value: 'req' });
  await E({ action: 'stockRequest', id: 'w5', location: 'ev_rome', toRegion: 'rg_it', toPerson: 'rl@example.com', items: { [book]: 1 } });
  await ask({ action: 'mailTake', secret: 'sh', max: 10 });
  await R({ action: 'stockRequestSet', id: 'w5', status: 'declined', answer: 'None left' });
  const box = (await ask({ action: 'mailTake', secret: 'sh', max: 10 })).result || [];
  const em = box.find(x => x.to === 'el@example.com') || {};
  t.push(['a declined request is emailed to her (' + em.subject + ')', em.subject === 'Rocco has declined your request for 1 Book.' && /Their answer: “None left”/.test(em.body)]);
  t.push(['…with a link straight to it', /#req=ans%3Aw5%3Adeclined/.test(em.body || '')]);
  await E({ action: 'stockRequest', id: 'w6', location: 'ev_rome', toRegion: 'rg_it', toPerson: 'rl@example.com', items: { [book]: 1 } });
  await E({ action: 'stockRequestSet', id: 'w6', status: 'withdrawn' });
  mine = ((await E({ action: 'notices' })).result || {}).mine || [];
  t.push(['withdrawn, active and resolved are told apart', (mine.find(x => x.id === 'w6') || {}).status === 'withdrawn' && (mine.find(x => x.id === 'w5') || {}).status === 'declined' && (mine.find(x => x.id === 'w4') || {}).status === 'open']);

  let fails = 0;
  t.forEach(([name, ok]) => { if (!ok) fails++; console.log((ok ? '  ✓ ' : '  ✗ ') + name); });
  console.log(fails ? fails + ' FAILED' : 'stockpeople433: all ' + t.length + ' passed');
  process.exit(fails ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
