/* b468 (Gita, 18 Dec 21:59 / 22:06 IST): installment emails show what was really paid, in her layout; the plan is in the
   contact's Requests and a day-before To Do; test emails go to Gita once; stock requests and payment plans can be
   delegated (and show who delegated them). Runs as the practice server, whose emails go to the live outbox. */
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
  const srv = makeServer({ exec, timeZone: 'UTC', fetchImpl, googleClientId: 'client-123', adminEmails: 'gita@example.com', reportSecret: 'sh', practice: true, liveUrl: 'https://live.test/', liveSecret: 'ls' });
  await srv.warm();
  console.log = quiet;
  const ask = async p => JSON.parse(await srv.request({ postData: { contents: JSON.stringify(p) } }));
  const sessionOf = async (email, name) => { const x = await ask({ action: 'signIn', idToken: await token(email, name) }); if (!x.result) { console.log = quiet; console.log('SIGNIN', email, JSON.stringify(x)); } return x.result.session; };
  const owner = await sessionOf('gita@example.com', 'Gita Govinda');
  const O = p => ask(Object.assign({ s: owner }, p));
  console.log = () => {};
  await O({ action: 'saveSeason', name: 'Book Tour' });
  const SA = (await O({ action: 'getState' })).state.activeSeason;
  await O({ action: 'createRegion', regionId: 'rg_d', whLoc: 'wh_d', name: 'Delhi', currencies: 'INR', season: SA });
  await O({ action: 'createEvent', eventId: 'ev_g', name: 'Gita Jayanti', regionId: 'rg_d', season: SA });
  await O({ action: 'peopleAdd', email: 'rl@example.com', name: 'Rocco', role: 'RL', placeId: 'rg_d' });
  await O({ action: 'peopleAdd', email: 'mk@example.com', name: 'Madhu Krishna', role: 'RL', placeId: 'rg_d' });
  const rl = await sessionOf('rl@example.com', 'Rocco'), mk = await sessionOf('mk@example.com', 'Madhu Krishna');
  const RL = p => ask(Object.assign({ s: rl, season: SA }, p)), MK = p => ask(Object.assign({ s: mk, season: SA }, p));
  const st = (await O({ action: 'getState', season: SA })).state;
  const book = st.books.find(b => !b.partnerId).id;
  await O({ action: 'adjustStockBulk', location: 'ev_g', items: [{ bookId: book, delta: 9 }], override: true, season: SA });
  const t = [];
  const ist = n => new Date(Date.now() + 5.5 * 3600e3 + n * 864e5).toISOString().slice(0, 10);
  // Partly paid at the sale: 500 in hand, 2000 still owed in 4 installments.
  await O({ action: 'sell', season: SA, saleId: 'P1', location: 'ev_g', bookId: book, name: 'Buyer', phone: '+1234567', legs: [{ type: 'Cash', cur: 'INR', amt: 500 }], dueamt: 2000, duecur: 'INR', override: true });
  // Nothing paid: marked pending.
  await O({ action: 'sell', season: SA, saleId: 'P0', location: 'ev_g', bookId: book, name: 'Second Buyer', phone: '+91 2', pending: true, legs: [{ type: 'Cash', cur: 'INR', amt: 2500 }], override: true });
  console.log = quiet; await srv.housekeeping && 0;
  // b469: Rocco has every email on, so a plan's own Requests item would be emailed too if it were not left out.
  await RL({ action: 'setMyPref', key: 'mail', value: 'rth' });
  liveMail.length = 0;
  let r = await O({ season: SA, action: 'instSet', id: 'P1', location: 'ev_g', contact: 'Rocco', contactId: 'rl@example.com', amt: 500, cur: 'INR', dates: [ist(1), ist(31), ist(61), ist(91)], total: 2000 });
  t.push(['a plan for the part-paid sale (' + (r.error || 'ok') + ')', r.ok]);
  r = await O({ season: SA, action: 'instSet', id: 'P0', location: 'ev_g', contact: 'Rocco', contactId: 'rl@example.com', amt: 830, cur: 'INR', dates: [ist(30), ist(60), ist(90)], total: 2500 });
  await new Promise(res => setTimeout(res, 50));
  liveMail.push(...((await ask({ action: 'mailTake', secret: 'sh', max: 50 })).result || [])); await new Promise(res => setTimeout(res, 50));
  const toRl = liveMail.filter(m => m.to === 'rl@example.com' && !/\[Test\]/.test(m.subject));
  t.push(['b469: Rocco gets one sign-up email per plan and nothing about monitoring (' + toRl.map(m => m.subject).join(' | ') + ')',
    toRl.filter(m => /has signed up/.test(m.subject)).length === 2 && !toRl.some(m => /monitor/i.test(m.subject + m.body))]);
  const up = liveMail.filter(m => /has signed up/.test(m.subject) && m.to === 'rl@example.com');
  const a1 = up.find(m => /^(\[Practice\] )?Buyer has/.test(m.subject)) || { body: '' }, a0 = up.find(m => /Second Buyer/.test(m.subject)) || { body: '' };
  t.push(['500 paid at the sale shows "They have already paid ₹500."', /They have already paid ₹500\./.test(a1.body)]);
  t.push(['a pending sale shows ₹0', /They have already paid ₹0\./.test(a0.body)]);
  const want = ['Hare Krishna, Rocco!', '', 'A devotee in your region has signed up to pay for X in 3 installments over 3 months.', '', 'They have already paid ₹0.', '',
    'Here is their contact information.', 'Second Buyer', '+91 2', '', 'Their next payment is due on D.', '',
    'You will receive an email 24 hours before this date so that you can remind them of the payment due.', '', 'The transaction can be found at the following url:', 'U', '',
    'Thank you for your service!!', '', 'Your aspiring servants,', 'IDS Book Tour Team'];
  const got = a0.body.split('\n').map((l, i) => i === 2 ? l.replace(/pay for .+ in 3/, 'pay for X in 3') : /^Their next payment/.test(l) ? 'Their next payment is due on D.' : /^https:/.test(l) ? 'U' : l);
  t.push(['sign-up email exactly in Gita\'s layout' + (got.join('|') === want.join('|') ? '' : ' (got: ' + got.join(' ¶ ') + ')'), got.join('|') === want.join('|')]);
  t.push(['…link to the transaction', /\?practice#inst=P0@ev_g(@[^@\s]*@[^@\s]+)?$/m.test(a0.body)]);
  // Gita gets the two test emails, once.
  liveMail.push(...((await ask({ action: 'mailTake', secret: 'sh', max: 50 })).result || [])); await new Promise(res => setTimeout(res, 50));
  const tests = liveMail.filter(m => /\[Test\]/.test(m.subject));
  t.push(['two [Test] emails to Gita (' + tests.map(m => m.to + ': ' + m.subject).join(' | ') + ')', tests.length === 2 && tests.every(m => m.to === 'gita@example.com') && tests.some(m => /signed up/.test(m.subject)) && tests.some(m => /^\[Practice\] \[Test\] Please follow-up on payment \d+ of \d+\.$/.test(m.subject))]);
  t.push(['…the follow-up is Gita\'s drafted email with the link', tests.every(m => /The transaction can be found at the following url:/.test(m.body) && !/This payment, they owe/.test(m.body))]);
  liveMail.push(...((await ask({ action: 'mailTake', secret: 'sh', max: 50 })).result || [])); await new Promise(res => setTimeout(res, 50));
  t.push(['…only once', liveMail.filter(m => /\[Test\]/.test(m.subject)).length === 2]);
  // The contact's bell: the plan to monitor (Requests) and the day-before To Do.
  const nb = (await RL({ action: 'notices' })).result || {};
  const items = nb.items || [];
  const mon = items.filter(n => n.kind === 'instmon');
  t.push(['Requests: "You have been requested to monitor a payment plan for Buyer"', mon.some(n => n.group === 'req' && n.text === 'You have been requested to monitor a payment plan for Buyer')]);
  t.push(['…and for Second Buyer', mon.some(n => /for Second Buyer$/.test(n.text))]);
  t.push(['the day before payment 1 of 4: a To Do to check in', items.some(n => n.group === 'todo' && /^instpre:P1:1$/.test(n.key) && /^Tomorrow: check in with Buyer about payment 1 of 4/.test(n.text))]);
  // Delegate the plan: only the contact may; then Madhu has it and Rocco's Delegated knows.
  r = await MK({ action: 'instDelegate', id: 'P1', contactId: 'gita@example.com' });
  t.push(['someone else cannot delegate Rocco\'s plan (' + r.error + ')', !r.ok]);
  r = await RL({ action: 'instDelegate', id: 'P1', contactId: 'mk@example.com' });
  t.push(['Rocco delegates the plan to Madhu (' + (r.error || 'ok') + ')', r.ok]);
  const mk1 = ((await MK({ action: 'notices' })).result || {}).items || [];
  t.push(['…it is in Madhu\'s Requests now', mk1.some(n => n.kind === 'instmon' && /for Buyer$/.test(n.text))]);
  const pl = ((await RL({ action: 'getState' })).state.instPlans || []).find(p => p.id === 'P1') || {};
  t.push(['…Rocco is kept as who delegated it (' + pl.passedBy + ')', pl.passedBy === 'rl@example.com' && pl.contactId === 'mk@example.com']);
  // Delegate a stock request.
  await O({ action: 'stockRequest', season: SA, id: 'Q1', location: 'ev_g', toRegion: 'rg_d', toPerson: 'rl@example.com', items: { [book]: 3 }, note: 'for Sunday' });
  r = await RL({ action: 'stockRequestSet', id: 'Q1', status: 'delegated', toPerson: 'mk@example.com', by: 'Rocco' });
  t.push(['Rocco delegates a stock request to Madhu (' + (r.error || 'ok') + ')', r.ok]);
  const mk2 = ((await MK({ action: 'notices' })).result || {}).items || [];
  const q = mk2.find(n => n.key === 'stk:Q1');
  t.push(['…Madhu has it, saying who delegated it', !!q && q.lines.includes('Delegated by Rocco')]);
  t.push(['…not on Rocco\'s list any more', !(((await RL({ action: 'notices' })).result || {}).items || []).some(n => n.key === 'stk:Q1')]);
  const sq = ((await RL({ action: 'getState' })).state.stockReqs || []).find(x => x.id === 'Q1') || {};
  t.push(['…Rocco is kept as who delegated it', sq.passedBy === 'rl@example.com' && sq.toPerson === 'mk@example.com']);
  r = await RL({ action: 'stockRequestSet', id: 'Q1', status: 'delegated', toPerson: 'gita@example.com', by: 'Rocco' });
  t.push(['…and he cannot delegate it again (' + r.error + ')', !r.ok]);
  // Phone notifications are one short human line (Gita 18 Dec 22:24 IST).
  { const src = require('fs').readFileSync(__dirname + '/../server/src/notify.js', 'utf8');
    const f = src.slice(src.indexOf('function pushLine(n)'), src.indexOf('/* One message per request'));
    const pushLine = new Function(f + '; return pushLine;')();
    const cases = [
      [{ kind: 'stock', by: 'Madhu Krishna', text: 'Madhu Krishna has requested 8 Books from you.' }, 'Madhu Krishna requested 8 books'],
      [{ kind: 'support', by: 'Anshu', text: 'Anshu has asked you for help: Two books missing.' }, 'Anshu asked for your help!'],
      [{ kind: 'support', by: 'Anshu', text: 'Anshu wrote again about Two books missing.' }, 'Anshu wrote to you again'],
      [{ kind: 'answer', text: 'Madhu has answered your call for help: \u201cBoxes\u201d.' }, 'Madhu has answered your call for help'],
      [{ kind: 'inst', text: 'Tomorrow: check in with Buyer about payment 2 of 3 (₹840)' }, 'Check in with Buyer about a payment due tomorrow'],
      [{ kind: 'inst', text: 'Remind Buyer to pay installment 2 of 3: ₹840' }, 'Remind Buyer to pay today'],
      [{ kind: 'receive', text: 'When 12 books arrive from Delhi, count them, and then mark them as received.' }, '12 books coming from Delhi for you to receive'],
      [{ kind: 'pay', text: 'Payment still owed: Seasons (English) (Marco)' }, 'Payment still owed'],
      [{ kind: 'cash', text: 'Rocco handed you 500 INR \u2014 Received?' }, 'Rocco handed you 500 INR'],
      [{ kind: 'instmon', text: 'You have been requested to monitor a payment plan for Buyer' }, 'You have been requested to monitor a payment plan for Buyer']];
    cases.forEach(([n, want]) => { const got = pushLine(n); t.push(['phone line: "' + got + '"', got === want]); }); }
  console.log = quiet;
  let bad = 0;
  t.forEach(([n, ok]) => { if (!ok) bad++; console.log((ok ? '  ✓ ' : '  ✗ ') + n); });
  console.log(bad ? bad + ' FAILED' : 'all ' + t.length + ' passed');
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
