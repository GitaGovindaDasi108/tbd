/* b460 (Gita 17 Dec night round): calls for help as a conversation, contact details from the app,
   notification settings, the Reconcile lead flowing down from the region, unmatched cash up the
   hierarchy, and App Developer kept out of everyone else's people list. (Was: Notifications and requests (b382, Gita 8 Dec): "When something is on
   someone's to-do list, they get notified. When a request is made of someone,
   they get notified. People can opt into getting notifications forwarded to
   their email." Requests for more stock go up the hierarchy only; asking
   another region to fulfill a pre-order is for Regional Leads and up. */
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
  await O({ action: 'peopleAdd', email: 'u2@example.com', name: 'Uma', role: 'U', placeId: '' });
  await O({ action: 'peopleAdd', email: 'ad@example.com', name: 'Adi', role: 'AD', placeId: '' });
  await O({ action: 'peopleAdd', email: 'sam@example.com', name: 'Sam', role: 'S', placeId: 'ev_rome' });
  await O({ action: 'peopleAdd', email: 'nk@example.com', name: 'Nanda', role: 'S', placeId: 'ev_rome' });
  const u2 = await sessionOf('u2@example.com', 'Uma'), U2 = p => ask(Object.assign({ s: u2, season: SA }, p));
  const sam = await sessionOf('sam@example.com', 'Sam'), SAM = p => ask(Object.assign({ s: sam, season: SA }, p));
  const nk = await sessionOf('nk@example.com', 'Nanda'), NK = p => ask(Object.assign({ s: nk, season: SA }, p));
  // ---- Contact details from the app (b460) ----
  await R({ action: 'setMyPref', key: 'contact', value: { whatsapp: '+39 333 444 5555', email: 'rocco.mail@example.com' } });
  const dir = (await E({ action: 'peopleDir' })).result || [];
  const ro = dir.find(d => d.email === 'rl@example.com') || {};
  t.push(['a person picked from the app comes with their phone and email', ro.phone === '+39 333 444 5555' && ro.mail === 'rocco.mail@example.com']);
  t.push(['…and which regions they lead', (ro.leads || []).join() === 'rg_it']);
  // ---- Calls for help as a conversation ----
  let r = await E({ action: 'supportRequest', id: 'hp1', subject: 'Empty bell', cat: 'app', catName: 'App', toPerson: 'rl@example.com', text: 'The bell is empty', byPhone: '+39 999 000 1111', byEmail: 'elena@example.com' });
  t.push(['Elena calls for help with her WhatsApp and email (' + (r.error || 'ok') + ')', r.ok]);
  let n = (await notes(R)).find(x => x.kind === 'support');
  t.push(['Rocco sees it with her number and email', !!n && n.byPhone === '+39 999 000 1111' && n.byEmail === 'elena@example.com' && n.chat.length === 1 && n.help === true]);
  const k1 = n && n.key;
  r = await R({ action: 'supportMsg', id: 'hp1', text: 'Which page?', mid: 'm1' });
  t.push(['Rocco writes back (' + (r.error || 'ok') + ')', r.ok]);
  r = await R({ action: 'supportMsg', id: 'hp1', text: 'Which page?', mid: 'm1' });
  const msgs = (await notes(R)).find(x => x.kind === 'support').chat;
  t.push(['…once, even if it is sent twice', msgs.length === 2 && msgs[1].mine && msgs[1].text === 'Which page?']);
  n = (await notes(E)).find(x => x.key === 'ans:sup:hp1:m1');
  t.push(['Elena is told: ' + (n && n.text), !!n && n.text === 'Rocco replied about “Empty bell”.' && n.lines[0] === '“Which page?”']);
  let mine = (((await E({ action: 'notices' })).result || {}).mine || []).find(m => m.id === 'sup:hp1') || {};
  t.push(['her own request has the conversation and knows it is new', mine.chat.length === 2 && mine.ansKey === 'ans:sup:hp1:m1']);
  r = await E({ action: 'supportMsg', id: 'hp1', text: 'The Rome page', mid: 'm2' });
  n = (await notes(R)).find(x => x.kind === 'support');
  t.push(['her reply comes back to Rocco as new (' + (r.error || 'ok') + ')', r.ok && n.key !== k1 && n.text === 'Elena wrote again about “Empty bell”.']);
  r = await NK({ action: 'supportMsg', id: 'hp1', text: 'me too', mid: 'm3' });
  t.push(['…nobody else can write in it (' + (r.error || '') + ')', !r.ok]);
  const before = writes; 
  await R({ action: 'supportMsg', id: 'hp1', text: 'Fixed now', mid: 'm4' });
  t.push(['a message writes one row of its own and its Activity Log line (b692), plus the usual two bookkeeping settings (' + (writes - before) + ')', writes - before <= 4]);
  r = await E({ action: 'supportSet', id: 'hp1', status: 'solved' });
  t.push(['the asker marks it solved (' + (r.error || 'ok') + ')', r.ok && !(await notes(R)).some(x => x.kind === 'support')]);
  r = await R({ action: 'supportMsg', id: 'hp1', text: 'late', mid: 'm5' });
  t.push(['…and it is closed (' + (r.error || '') + ')', !r.ok]);
  const act = JSON.stringify((await O({ action: 'activity', season: SA })).result || '');
  t.push(['a message is in the Activity Log without its words (b692)', !/Which page/.test(act) && /Wrote in a call for help/.test(act) && /Marked solved a call for help from Elena/.test(act)]);
  r = await E({ action: 'supportCatsSet', cats: [{ id: 'x', name: 'X', who: 'owner' }] });
  t.push(['only Universal and App Developers change the kinds of help (' + (r.error || '') + ')', !r.ok && /App Developers/.test(r.error)]);
  // ---- "Notify me about help requests" ----
  await R({ action: 'setMyPref', key: 'mail', value: 'req' });
  await E({ action: 'supportRequest', id: 'hp2', subject: 'Second', toPerson: 'rl@example.com', text: 'Second question' });
  let box = (await ask({ action: 'mailTake', secret: 'sh', max: 50 })).result || [];
  t.push(['with it on, a call for help is emailed', box.some(m => m.to === 'rocco.mail@example.com' && /asked you for help/.test(m.subject))]);
  r = await R({ action: 'setMyPref', key: 'help', value: 'off' });
  t.push(['Rocco turns it off (' + (r.error || 'ok') + ')', r.ok]);
  await E({ action: 'supportRequest', id: 'hp3', subject: 'Third', toPerson: 'rl@example.com', text: 'Third question' });
  box = (await ask({ action: 'mailTake', secret: 'sh', max: 50 })).result || [];
  t.push(['…then it is not emailed', !box.some(m => /asked you for help/.test(m.subject || ''))]);
  t.push(['…but it is still in the bell', (await notes(R)).some(x => x.id === 'hp3')]);
  // ---- Reconcile: the region's choice flows to its events ----
  r = await O({ action: 'reconOwner', location: 'wh_it', email: 'rl@example.com', name: 'Rocco', id: 'ro1' });
  t.push(['Rocco is put in charge of reconciling Italy (' + (r.error || 'ok') + ')', r.ok]);
  r = await SAM({ action: 'handoverCash', id: 'Hbad1', location: 'ev_rome', toId: 'el@example.com', toName: 'Elena', amounts: { EUR: 40 }, expected: { EUR: 50 } });
  t.push(['a seller hands over cash that does not match (' + (r.error || 'ok') + ')', r.ok]);
  t.push(['…it goes to Rocco, from the region', (await notes(R)).some(x => x.key === 'chf:Hbad1')]);
  t.push(['…and up the hierarchy to Universal', (await notes(U2)).some(x => x.key === 'chf:Hbad1')]);
  r = await O({ action: 'reconOwner', location: 'ev_rome', email: 'el@example.com', name: 'Elena', id: 'ro2' });
  t.push(['Rome chooses Elena for itself', r.ok && (await notes(E)).some(x => x.key === 'chf:Hbad1')]);
  const rec = ((await O({ action: 'getState' })).state.recon || []).filter(x => x.kind === 'owner');
  t.push(['…which does not change the region', rec.some(x => x.location === 'wh_it' && x.answer === 'rl@example.com') && rec.some(x => x.location === 'ev_rome' && x.answer === 'el@example.com')]);
  t.push(['…and Rocco, the lead above, still sees it', (await notes(R)).some(x => x.key === 'chf:Hbad1')]);
  // ---- People: their level and lower ----
  const pu = (await U2({ action: 'peopleList' })).result || {};
  const ems = (pu.people || []).map(p => p.email);
  t.push(['Universal does not see App Developers or the owner', ems.indexOf('ad@example.com') < 0 && ems.indexOf('owner@example.com') < 0 && ems.indexOf('el@example.com') >= 0]);
  const po = (await O({ action: 'peopleList' })).result || {};
  t.push(['the owner (an App Developer) sees them', /ad@example\.com/.test(JSON.stringify(po.people || [])) && (po.people || []).some(p => p.email === 'owner@example.com' && p.owner)]);
  const me = (await O({ action: 'me' })).result || {};
  t.push(['the owner’s own access is named App Developer', ((me.grants || [])[0] || {}).roleName === 'App Developer']);
  let fails = 0;
  t.forEach(([name, ok]) => { if (!ok) fails++; console.log((ok ? '  ✓ ' : '  ✗ ') + name); });
  console.log(fails ? fails + ' FAILED' : 'support460: all ' + t.length + ' passed');
  process.exit(fails ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
