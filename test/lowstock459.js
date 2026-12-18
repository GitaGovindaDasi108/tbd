/* Low stock alerts (b459, Gita 17 Dec): "Review stock alert when stock reduces <250 in the
   main storehouse. Alert goes to you and me. Critical low stock alert when stock reduces <150
   in the main storehouse. Alert goes to Rasika Mataji, you and me." Practice first. */
const path = require('path');
const ROOT = path.join(__dirname, '..');
require('child_process').execFileSync(process.execPath, [path.join(ROOT, 'server', 'build.cjs')], { stdio: 'ignore' });

(async () => {
  const quiet = console.log; console.log = () => {};
  const { DatabaseSync } = require('node:sqlite');
  const db = new DatabaseSync(':memory:');
  const exec = (sql, ...p) => { const st = db.prepare(sql); if (/^\s*select/i.test(sql)) return st.all(...p); st.run(...p); return []; };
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
  let mailed = [];   // the live server's outbox, read with mailTake
  const fetchImpl = async (url, opt) => {
    if (/oauth2\/v3\/certs/.test(url)) return { ok: true, status: 200, json: async () => ({ keys: [pub] }) };
    if (/open\.er-api/.test(url)) return { ok: true, status: 200, text: async () => JSON.stringify({ rates: { USD: 1, INR: 80 }, time_last_update_utc: 'today' }) };
    throw new Error('offline');
  };
  let clock = Date.parse('2026-12-17T10:00:00Z');
  const realNow = Date.now; Date.now = () => clock;
  const srv = makeServer({ exec, timeZone: 'UTC', fetchImpl, googleClientId: 'client-123', adminEmails: 'owner@example.com', reportSecret: 'sh',
    lowOn: true });
  await srv.warm();
  console.log = quiet;
  const ask = async p => JSON.parse(await srv.request({ postData: { contents: JSON.stringify(p) } }));
  const sessionOf = async (email, name) => (await ask({ action: 'signIn', idToken: await token(email, name) })).result.session;
  const owner = await sessionOf('owner@example.com', 'Gita');
  const O = p => ask(Object.assign({ s: owner }, p));
  await O({ action: 'saveSeason', name: 'Europe Tour' });
  const SA = (await O({ action: 'getState' })).state.activeSeason;
  await O({ action: 'createRegion', regionId: 'rg_it', whLoc: 'wh_it', name: 'Italy', currencies: 'EUR,USD', season: SA });
  await O({ action: 'peopleAdd', email: 'rasika@example.com', name: 'Rasika Mataji', role: 'U', placeId: '' });
  await O({ action: 'peopleAdd', email: 'rl@example.com', name: 'Rocco', role: 'RL', placeId: 'rg_it' });
  await O({ action: 'peopleAdd', email: 'madhu@example.com', name: 'Madhu Krishna', role: 'LL', placeId: '' });
  const st = (await O({ action: 'getState', season: 'HQ' })).state;
  const [a, b, c] = st.books.filter(x => !x.partnerId).map(x => x.id);
  const name = id => st.books.find(x => x.id === id).name;
  await O({ action: 'adjustStockBulk', location: 'wh_hq', items: [{ bookId: a, delta: 400 }, { bookId: b, delta: 200 }, { bookId: c, delta: 100 }], override: true, season: 'HQ' });
  await O({ action: 'adjustStockBulk', location: 'wh_it', items: [{ bookId: a, delta: 10 }], override: true, season: SA });
  const rs = await sessionOf('rasika@example.com', 'Rasika Mataji'), rl = await sessionOf('rl@example.com', 'Rocco');
  const notes = async s => ((await ask({ s, action: 'notices' })).result || {}).items || [];
  const t = [];
  const take = async () => { await ask({ action: 'ping' }); mailed.push(...((await ask({ action: 'mailTake', secret: 'sh', max: 50 })).result || [])); };

  let info = await O({ action: 'lowStockInfo' });
  t.push(['the window opens with 250 and 150 (' + (info.error || 'ok') + ')', info.ok && info.result.review === 250 && info.result.critical === 150 && info.result.where === 'Delhi Warehouse (Global)']);
  t.push(['…Review goes to Gita and Madhu (Logistics Lead), Critical to them and Rasika until it is saved', info.ok && info.result.reviewTo.sort().join() === 'madhu@example.com,owner@example.com'
    && info.result.critTo.sort().join() === 'madhu@example.com,owner@example.com,rasika@example.com']);
  const md = await sessionOf('madhu@example.com', 'Madhu Krishna');
  t.push(['b464: Logistics is no longer Universal (the window is Universal\'s)', !(await ask({ s: md, action: 'lowStockInfo' })).ok]);
  t.push(['b461: …and sees both alerts in the bell', (await notes(md)).filter(n => n.group === 'alert').length === 2]);
  t.push(['…it lists the titles at Delhi only, fewest first', info.ok && info.result.titles.map(x => x.id).join() === [c, b, a].join() && info.result.titles[0].level === 'crit' && info.result.titles[1].level === 'rev' && info.result.titles[2].level === '']);
  t.push(['only Universal may open it', !(await ask({ s: rl, action: 'lowStockInfo' })).ok]);

  let mine = await notes(owner), hers = await notes(rs), his = await notes(rl);
  t.push(['Gita sees both in her bell: ' + mine.filter(n => n.group === 'alert').map(n => n.text).join(' | '),
    mine.some(n => n.key === 'low:crit:' + c && n.text === name(c) + ': 100 left (under 150)') && mine.some(n => n.key === 'low:rev:' + b)]);
  t.push(['Rasika sees only the Critical one', hers.some(n => n.key === 'low:crit:' + c) && !hers.some(n => n.key === 'low:rev:' + b)]);
  t.push(['a Regional Lead sees neither', !his.some(n => n.group === 'alert')]);

  // The first check emails what is already low: one email per level to each of its people.
  clock += 6 * 60 * 1000; await take();
  const subj = m => m.to + ' | ' + m.subject;
  t.push(['emails: ' + mailed.map(subj).join(' ; '), mailed.length === 5 && mailed.filter(m => m.to === 'madhu@example.com').length === 2
    && mailed.some(m => m.to === 'owner@example.com' && m.subject === 'Critical low stock: ' + name(c) + ': 100 left at Delhi Warehouse (Global)')
    && mailed.some(m => m.to === 'rasika@example.com' && /Critical low stock/.test(m.subject))
    && mailed.some(m => m.to === 'owner@example.com' && m.subject === 'Review stock: ' + name(b) + ': 200 left at Delhi Warehouse (Global)')]);
  mailed = [];
  clock += 6 * 60 * 1000; await take();
  t.push(['nothing is emailed again while nothing changes', mailed.length === 0]);

  // b drops under 150: Critical to both; a drops under 250: Review to Gita.
  await O({ action: 'adjustStockBulk', location: 'wh_hq', items: [{ bookId: b, delta: -60 }, { bookId: a, delta: -160 }], override: true, season: 'HQ' });
  clock += 6 * 60 * 1000; await take();
  const crit = mailed.filter(m => /Critical/.test(m.subject));
  t.push(['a title falling to Critical is emailed to both: ' + mailed.map(subj).join(' ; '), crit.length === 3
    && crit.every(m => /: 140 left at Delhi/.test(m.subject) && /Already under 150:/.test(m.body)) && mailed.some(m => m.to === 'owner@example.com' && /Review stock: .*240 left/.test(m.subject)) && mailed.length === 5]);

  // Restocked, then low again: emailed again.
  mailed = [];
  await O({ action: 'adjustStockBulk', location: 'wh_hq', items: [{ bookId: c, delta: 300 }], override: true, season: 'HQ' });
  clock += 6 * 60 * 1000; await take();
  t.push(['a title back up sends nothing', mailed.length === 0 && !(await notes(owner)).some(n => n.key === 'low:crit:' + c)]);

  // Saving the window: new lines, Rasika off Critical, a title left off.
  let r = await O({ action: 'lowStockSet', review: 300, critical: 260, reviewTo: ['owner@example.com'], critTo: ['owner@example.com'], skip: [a] });
  t.push(['Critical must stay under Review', !(await O({ action: 'lowStockSet', review: 100, critical: 150, reviewTo: [], critTo: [] })).ok]);
  t.push(['the window saves (' + (r.error || 'ok') + ')', r.ok && r.result.review === 300 && r.result.critTo.join() === 'owner@example.com'
    && r.result.titles.find(x => x.id === a).watch === false]);
  mine = await notes(owner); hers = await notes(rs);
  t.push(['a title left off is not alerted; the new lines apply', !mine.some(n => n.id === a) && mine.some(n => n.key === 'low:crit:' + b) && !hers.some(n => n.group === 'alert')]);
  t.push(['someone not in the app cannot be added', !(await O({ action: 'lowStockSet', review: 300, critical: 260, reviewTo: ['x@nowhere.com'], critTo: [] })).result.reviewTo.length]);

  // b461: Gita dismisses one title for herself; Madhu still has it. Back on Critical, a dismissed Review alert returns.
  r = await O({ action: 'lowStockSet', review: 250, critical: 150, reviewTo: ['owner@example.com', 'madhu@example.com'], critTo: ['owner@example.com', 'madhu@example.com'], skip: [] });
  await O({ action: 'adjustStockBulk', location: 'wh_hq', items: [{ bookId: c, delta: -200 }], override: true, season: 'HQ' });   // c: 200, Review
  mine = await notes(owner);
  t.push(['b461: c is on Review for Gita', mine.some(n => n.key === 'low:rev:' + c)]);
  await O({ action: 'setMyPref', key: 'lowOff', value: { [c]: 'rev' } });
  let nb = await O({ action: 'notices' });
  t.push(['b461: dismissed, it leaves her bell and shows under Dismissed', !nb.result.items.some(n => n.id === c) && nb.result.lowOff.some(x => x.id === c)]);
  t.push(['b461: …Madhu still has it', (await notes(md)).some(n => n.key === 'low:rev:' + c)]);
  mailed = [];
  await O({ action: 'adjustStockBulk', location: 'wh_hq', items: [{ bookId: c, delta: -100 }], override: true, season: 'HQ' });   // c: 100, Critical
  clock += 6 * 60 * 1000; await take();
  t.push(['b461: falling to Critical brings it back for her, and emails her', (await notes(owner)).some(n => n.key === 'low:crit:' + c) && mailed.some(m => m.to === 'owner@example.com' && /Critical/.test(m.subject))]);
  await O({ action: 'setMyPref', key: 'lowOff', value: { [c]: 'crit' } });
  mailed = [];
  await O({ action: 'adjustStockBulk', location: 'wh_hq', items: [{ bookId: c, delta: 300 }, { bookId: c, delta: -320 }], override: true, season: 'HQ' });
  clock += 6 * 60 * 1000; await take();
  t.push(['b461: a Critical dismissal stays away', !(await notes(owner)).some(n => n.id === c)]);
  // b461: Logistics Lead first for stock asked of Global Level and for help with a shipment.
  const sp = (await O({ action: 'stockReqPeople', location: 'wh_it', season: SA })).result || [];
  t.push(['b461: stock asked of Global Level goes to Madhu first (' + sp.map(x => x.name).join(', ') + ')', sp.length && sp[0].email === 'madhu@example.com']);
  const si = (await O({ action: 'supportInfo', cat: 'ship' })).result || {};
  t.push(['b461: help with a shipment goes to Madhu first', (si.suggest || [])[0] && si.suggest[0].email === 'madhu@example.com']);
  Date.now = realNow;
  let bad = 0;
  t.forEach(([n, ok]) => { if (!ok) bad++; console.log((ok ? '  ok  ' : '  FAIL ') + n); });
  console.log(bad ? bad + ' failed' : 'all ' + t.length + ' passed');
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
