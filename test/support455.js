/* Notifications and requests (b382, Gita 8 Dec): "When something is on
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
  // ---- Receivers (b455) ----
  // Piotr (Poland) sends 3 to Italy; Elena (an Event Lead in Italy) is picked from the app's people.
  const dir = (await PL({ action: 'peopleDir' })).result || [];
  t.push(['the people list has everyone in the app', ['owner@example.com', 'el@example.com', 'rl@example.com', 'pl@example.com'].every(e => dir.some(d => d.email === e))
    && /Event Lead · Rome Festival/.test((dir.find(d => d.email === 'el@example.com') || {}).label || '')]);
  let r = await O({ action: 'sendShipment', season: SA, mode: 'devotee', fromRegion: 'rg_pl', toRegion: 'rg_it', shipId: 'sh_rcv001', items: [{ bookId: book, qty: 3, fromLoc: 'wh_pl' }],
    carrier: 'Madhava', receiver: 'Elena', receiverId: 'el@example.com', parts: [{ carrier: 'Madhava', items: { [book]: 2 } }, { carrier: 'Gopal', phone: '+48 1', items: { [book]: 1 } }] });
  t.push(['a batch is sent with a receiver and two couriers (' + (r.error || 'ok') + ')', r.ok]);
  const ship = ((await O({ action: 'getState' })).state.shipments || []).find(x => x.shipId === 'sh_rcv001') || {};
  t.push(['it keeps the receiver, the sender and the couriers', ship.receiverId === 'el@example.com' && ship.sentById === 'owner@example.com' && ship.sentBy === 'The Owner'
    && (ship.parts || []).length === 2 && ship.parts[1].carrier === 'Gopal' && ship.parts[1].items[book] === 1]);
  r = await O({ action: 'sendShipment', season: SA, mode: 'devotee', fromRegion: 'rg_pl', toRegion: 'rg_it', shipId: 'sh_rcv009', items: [{ bookId: book, qty: 1, fromLoc: 'wh_pl' }],
    parts: [{ carrier: 'A', items: { [book]: 1 } }, { carrier: 'B', items: { [book]: 1 } }] });
  t.push(['…couriers cannot carry more than is sent (' + (r.error || '') + ')', !r.ok && /couriers/.test(r.error)]);
  let n = (await notes(E)).find(x => x.key === 'rcv:sh_rcv001');
  t.push(['the receiver has it on their To Do: ' + (n && n.text), !!n && n.text === 'When 3 books arrive from Poland, count them, and then mark them as received.' && n.group === 'todo' && n.items[book] === 3]);
  t.push(['…the person who only sent it does not', !(await notes(PL)).some(x => x.key === 'rcv:sh_rcv001')]);
  // Typed in before they joined: found by name once they register.
  await O({ action: 'sendShipment', season: SA, mode: 'shipping', fromRegion: 'rg_pl', toRegion: 'rg_it', shipId: 'sh_rcv002', items: [{ bookId: book, qty: 1, fromLoc: 'wh_pl' }], receiver: 'Nanda Kishor' });
  await O({ action: 'peopleAdd', email: 'nk@example.com', name: 'Nanda Kishor', role: 'S', placeId: 'ev_rome' });
  const nk = await sessionOf('nk@example.com', 'Nanda Kishor'), NK = p => ask(Object.assign({ s: nk, season: SA }, p));
  n = (await notes(NK)).find(x => x.key === 'rcv:sh_rcv002');
  t.push(['someone typed in, who registers later, finds it on their To Do', !!n && /When 1 book arrives from Poland/.test(n.text)]);
  // The receiver marks it received, though their own role is a seller at an event.
  r = await NK({ action: 'receiveShipment', shipId: 'sh_rcv002', items: [{ bookId: book, qty: 1 }], toLoc: 'ev_rome' });
  t.push(['the receiver marks it received (' + (r.error || 'ok') + ')', r.ok]);
  const st2 = (await O({ action: 'getState' })).state;
  t.push(['…onto the shelf it was sent to (Italy warehouse)', (st2.inventory || []).some(i => i.location === 'wh_it' && i.bookId === book && i.qty === 1) && (st2.shipments.find(x => x.shipId === 'sh_rcv002') || {}).status === 'ARRIVED']);
  r = await NK({ action: 'receiveShipment', shipId: 'sh_rcv001', items: [{ bookId: book, qty: 3 }] });
  t.push(['…but not someone else’s batch (' + (r.error || '') + ')', !r.ok]);

  // ---- Support requests (b455) ----
  const info = (await E({ action: 'supportInfo', cat: 'ship', shipId: 'sh_rcv001', loc: 'ev_rome' })).result || {};
  t.push(['the kinds of request are listed', (info.cats || []).map(c => c.id).join() === 'app,ship,fin,stock,other']);
  t.push(['a shipment question goes first to its sender', ((info.suggest || [])[0] || {}).email === 'owner@example.com']);
  const app1 = (await E({ action: 'supportInfo', cat: 'app' })).result || {};
  t.push(['an app question goes to the owner', ((app1.suggest || [])[0] || {}).email === 'owner@example.com']);
  r = await E({ action: 'supportRequest', id: 'sp1', subject: 'Missing books', cat: 'ship', catName: 'A shipment', toPerson: 'pl@example.com', text: 'Two books are missing', where: 'Books in Transit', loc: 'ev_rome', shipId: 'sh_rcv001' });
  t.push(['an Event Lead asks for help (' + (r.error || 'ok') + ')', r.ok]);
  r = await E({ action: 'supportRequest', id: 'sp2', subject: 'x', toPerson: 'stranger@example.com', text: 'x' });
  t.push(['…only of someone in the app (' + (r.error || '') + ')', !r.ok]);
  n = (await notes(PL)).find(x => x.kind === 'support');
  t.push(['the sender sees it: ' + (n && n.text), !!n && n.group === 'req' && n.text === 'Elena has asked you for help: “Missing books”.' && n.lines[0] === '“Two books are missing”']);
  r = await E({ action: 'supportSet', id: 'sp1', status: 'done', answer: 'ok' });
  t.push(['…the asker cannot answer it (' + (r.error || '') + ')', !r.ok]);
  r = await PL({ action: 'supportSet', id: 'sp1', status: 'passed', toPerson: 'rl@example.com', answer: 'Rocco has them' });
  t.push(['the sender passes it on (' + (r.error || 'ok') + ')', r.ok && !(await notes(PL)).some(x => x.kind === 'support')]);
  n = (await notes(R)).find(x => x.kind === 'support');
  t.push(['…to the Regional Lead, who sees who passed it', !!n && n.lines.some(l => /Delegated by Piotr/.test(l))]);
  r = await R({ action: 'supportSet', id: 'sp1', status: 'done', answer: 'Found them in the car' });
  t.push(['the Regional Lead fulfills it (' + (r.error || 'ok') + ')', r.ok]);
  n = (await notes(E)).find(x => x.key === 'ans:sup:sp1:done');
  t.push(['the asker is told: ' + (n && n.text), !!n && n.text === 'Rocco has answered your call for help: “Missing books”.']);
  const mine = ((await E({ action: 'notices' })).result || {}).mine || [];
  t.push(['it is in their own requests, resolved, with the answer in the conversation', mine.some(m => m.id === 'sup:sp1' && m.status === 'done' && m.chat.some(c => c.text === 'Found them in the car'))]);
  const act = JSON.stringify((await O({ action: 'activity', season: SA })).result || '');
  t.push(['the Activity Log has both', /Asked Piotr for help \(A shipment\)/.test(act) && /Fulfilled a call for help from Elena/.test(act)]);
  // Universal changes who fields a kind.
  r = await E({ action: 'supportCatsSet', cats: [] });
  t.push(['only Universal changes the kinds (' + (r.error || '') + ')', !r.ok]);
  r = await O({ action: 'supportCatsSet', cats: [{ id: 'fin', name: 'Money', who: 'choose', people: ['rl@example.com', 'nobody@x.com'] }, { id: 'app', name: 'App', who: 'owner' }] });
  t.push(['Universal names the person for a kind (' + (r.error || 'ok') + ')', r.ok]);
  const fin = (await E({ action: 'supportInfo', cat: 'fin' })).result || {};
  t.push(['…and it is used', fin.cats.length === 2 && fin.cats[0].people.length === 1 && (fin.suggest[0] || {}).email === 'rl@example.com']);


  // ---- Installments (b455, b460: reminders go to the local contact in the app, not to the buyer) ----
  const day = n => new Date(Date.now() + n * 864e5).toISOString().slice(0, 10);
  await O({ action: 'qrSave', scope: 'rg_it', rows: [{ label: 'PayPal', caption: 'Italy', src: 'data:image/png;base64,AAAA' }], season: SA });
  r = await E({ action: 'sell', saleId: 'IN0', location: 'ev_rome', bookId: book, legs: [{ type: 'Cash', cur: 'EUR', amt: 10 }], dueamt: 30, duecur: 'EUR', name: 'No Phone' });
  r = await E({ action: 'instSet', id: 'IN0', location: 'ev_rome', contactId: 'rl@example.com', amt: 10, cur: 'EUR', dates: [day(-1), day(30), day(60)] });
  t.push(['installments need the buyer’s phone (' + (r.error || '') + ')', !r.ok && /phone/.test(r.error)]);
  r = await E({ action: 'sell', saleId: 'IN1', location: 'ev_rome', bookId: book, legs: [{ type: 'Cash', cur: 'EUR', amt: 10 }], dueamt: 30, duecur: 'EUR', name: 'Bhakta Tom', phone: '+39 111 222' });
  t.push(['a part-paid sale (' + (r.error || 'ok') + ')', r.ok]);
  r = await E({ action: 'instSet', id: 'IN1', location: 'ev_rome', contactId: 'stranger@example.com', amt: 10, cur: 'EUR', dates: [day(-1), day(30), day(60)] });
  t.push(['…and a local contact from the app’s people (' + (r.error || '') + ')', !r.ok]);
  r = await E({ action: 'instSet', id: 'IN1', location: 'ev_rome', contactId: 'rl@example.com', contactPhone: '+39 333', amt: 10, cur: 'EUR', dates: [day(-1), day(30), day(60)] });
  t.push(['the Event Lead sets 3 installments of 10 EUR, Rocco to collect (' + (r.error || 'ok') + ')', r.ok]);
  r = await E({ action: 'instSet', id: 'IN1', location: 'wh_it', amt: 10, cur: 'EUR', dates: [day(1)] });
  t.push(['…only at the sale’s own place (' + (r.error || '') + ')', !r.ok]);
  const plan = ((await E({ action: 'getState' })).state.instPlans || []).find(x => x.id === 'IN1') || {};
  t.push(['the plan is kept with the sale', plan.total === 30 && plan.dates.length === 3 && plan.token.length === 20 && plan.contactId === 'rl@example.com' && plan.contact === 'Rocco']);
  n = (await notes(R)).find(x => x.key === 'inst:IN1:1');
  t.push(['the contact has it on their To Do: ' + (n && n.text), !!n && n.group === 'todo' && n.text === 'Remind Bhakta Tom to pay installment 1 of 3: 10 EUR' && n.phone === '+39 111 222']);
  t.push(['…not the seller', !(await notes(E)).some(x => /^inst:/.test(x.key))]);
  const box = (await ask({ action: 'mailTake', secret: 'sh', max: 20 })).result || [];
  t.push(['the buyer is not emailed', !box.some(m => /Installment/.test(m.subject || ''))]);
  const pi = await ask({ action: 'payInfo', t: plan.token });
  t.push(['the payment page shows what is owed and the QR codes (' + (pi.error || 'ok') + ')', pi.ok && pi.result.owed === 30 && pi.result.due === 10 && pi.result.qr.length === 1 && pi.result.name === 'Bhakta Tom']);
  t.push(['…and nothing without the right link', !(await ask({ action: 'payInfo', t: 'nope' })).ok]);
  r = await E({ action: 'editSale', saleId: 'IN1', type: 'SALE', location: 'ev_rome', bookId: book, legs: [{ type: 'Cash', cur: 'EUR', amt: 20 }], dueamt: 20, duecur: 'EUR', name: 'Bhakta Tom', phone: '+39 111 222' });
  t.push(['paid the first installment: nothing due now, off the To Do', r.ok && (await ask({ action: 'payInfo', t: plan.token })).result.due === 0 && !(await notes(R)).some(x => x.key === 'inst:IN1:1')]);

  let fails = 0;
  t.forEach(([name, ok]) => { if (!ok) fails++; console.log((ok ? '  ✓ ' : '  ✗ ') + name); });
  console.log(fails ? fails + ' FAILED' : 'support455: all ' + t.length + ' passed');
  process.exit(fails ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
