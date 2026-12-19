/* Optional, needs Playwright + Chromium: node test/browser-b486.js
   b486 (Gita, 19 Dec 19:25 IST, practice): the Regional Seller role, a Seller at every event of a region. */
const { chromium } = (()=>{ try{ return require('playwright'); }catch(e){
  return require(require('child_process').execSync('npm root -g').toString().trim()+'/playwright'); } })();
const fs = require('fs'), path = require('path'), os = require('os');
const ROOT = path.join(__dirname, '..');
require('child_process').execFileSync(process.execPath, [path.join(ROOT, 'server', 'build.cjs')], { stdio: 'ignore' });
const SHOT = process.env.SHOT || os.tmpdir();
const shot = n => path.join(SHOT, 'b486-' + n + '.png');
const API = 'http://api.test/';
(async () => {
  const quiet = console.log; console.log = () => {};
  const { DatabaseSync } = require('node:sqlite');
  const db = new DatabaseSync(':memory:');
  const exec = (sql, ...p) => { const st = db.prepare(sql); return /^\s*select/i.test(sql) ? st.all(...p) : (st.run(...p), []); };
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
    if (/open\.er-api/.test(url)) return { ok: true, status: 200, text: async () => JSON.stringify({ rates: { USD: 1, INR: 80, EUR: 0.9, VND: 25000 }, time_last_update_utc: 'today' }) };
    throw new Error('offline');
  };
  const prac = makeServer({ exec, timeZone: 'UTC', fetchImpl, googleClientId: 'client-123', adminEmails: 'owner@example.com', practice: true });
  await prac.warm();
  console.log = quiet;
  const ask = async p => JSON.parse(await prac.request({ postData: { contents: JSON.stringify(p) } }));
  const owner = (await ask({ action: 'signIn', idToken: await token('owner@example.com', 'The Owner') })).result.session;
  const O = p => ask(Object.assign({ s: owner }, p));
  await O({ action: 'saveSeason', name: 'Kartika' });
  const SA = (await O({ action: 'getState' })).state.activeSeason;
  await O({ action: 'createRegion', regionId: 'rg_vn', whLoc: 'wh_vn', name: 'Vietnam', currencies: 'VND,USD', season: SA });
  await O({ action: 'createEvent', eventId: 'ev_h', name: 'Hanoi Ratha-yatra Festival at Hoan Kiem Lake', regionId: 'rg_vn', season: SA });
  await O({ action: 'createEvent', eventId: 'ev_s', name: 'Saigon Book Fair', regionId: 'rg_vn', season: SA });
  await O({ action: 'createRegion', regionId: 'rg_th', whLoc: 'wh_th', name: 'Thailand', currencies: 'USD', season: SA });
  await O({ action: 'createEvent', eventId: 'ev_b', name: 'Bangkok', regionId: 'rg_th', season: SA });
  await O({ action: 'setPrices', regionId: 'rg_vn', prices: { sr_en: { VND: 1250000 } }, season: SA });
  for (const ev of ['ev_h', 'ev_s']) await O({ action: 'adjustStockBulk', location: ev, items: [{ bookId: 'sr_en', delta: 10 }], override: true, season: SA });
  await O({ action: 'peopleAdd', email: 'hari@example.com', name: 'Hari', role: 'EL', placeId: 'ev_h' });
  await O({ action: 'peopleAdd', email: 'sita@example.com', name: 'Sita', role: 'EL', placeId: 'ev_s' });
  const t = [], errors = [];
  const browser = await chromium.launch();
  async function open(email, name, width) {
    const ctx = await browser.newContext({ viewport: { width, height: 900 } });
    await ctx.addInitScript(tok => { window.__TOKEN = tok; }, await token(email, name));
    const page = await ctx.newPage();
    page.on('pageerror', e => errors.push(email + ' ' + width + ': ' + e.message));
    page.on('dialog', d => d.accept());
    await page.route('**/*', async route => {
      const req = route.request(), url = req.url();
      if (url.startsWith(API)) return route.fulfill({ status: 200, contentType: 'application/json',
        body: await prac.request({ postData: { contents: req.postData() || '{}' } }), headers: { 'Access-Control-Allow-Origin': '*' } });
      if (/accounts\.google\.com\/gsi\/client/.test(url)) return route.fulfill({ status: 200, contentType: 'text/javascript', body: `
        window.google = { accounts: { id: { initialize(o){ window.__gsi = o; },
          renderButton(el){ el.innerHTML = '<button id="fakeGsi">Sign in with Google</button>';
            el.querySelector('button').onclick = () => window.__gsi.callback({ credential: window.__TOKEN }); }, prompt(){} } } };` });
      if (url.startsWith('http://app.test/')) {
        const rel = new URL(url).pathname.replace(/^\/+/, '') || 'index.html';
        if (rel === 'config.js') return route.fulfill({ status: 200, contentType: 'text/javascript',
          body: `window.TBS_CONFIG = { APPS_SCRIPT_URL: '${API}', GOOGLE_CLIENT_ID: 'client-123', POLL_SECONDS: 3600, LIVE_URL: '', PRACTICE_URL: '${API}' };` });
        const f = path.join(ROOT, rel);
        if (fs.existsSync(f) && fs.statSync(f).isFile())
          return route.fulfill({ status: 200, body: fs.readFileSync(f), contentType: f.endsWith('.html') ? 'text/html' : 'text/javascript' });
        return route.fulfill({ status: 404, body: '' });
      }
      return route.fulfill({ status: 204, body: '' });
    });
    await page.goto('http://app.test/index.html?practice'); await page.waitForTimeout(1500);
    await page.click('#fakeGsi'); await page.waitForTimeout(2500);
    return page;
  }
  /* Measured: the page, the windows' own parts this build touches, the tiles. Two long-name overflows that are
     older than b486 (the Emergency sales link drop-down in People, the event name in the place bar at 390 px)
     are reported as notes, not counted. */
  const fits = pg => pg.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1
    && [...document.querySelectorAll('#modal .m-foot, #modal .ppl-form, #modal .ppl-person, #modal .field, .tcard, .pp-list')].every(e => e.scrollWidth <= e.clientWidth + 1)
    && (!$('#modal .m-body') || $('#pplLinkEv') || $('#modal .m-body').scrollWidth <= $('#modal .m-body').clientWidth + 1));
  const why = pg => pg.evaluate(() => [...document.querySelectorAll('#modal .m-body, #modal .m-foot, .tcard, #locTabs, .ppl-form, .pp-list')]
    .filter(e => e.scrollWidth > e.clientWidth + 1).map(e => (e.id || e.className) + ' ' + e.scrollWidth + '>' + e.clientWidth).concat(
      document.documentElement.scrollWidth > innerWidth + 1 ? ['page ' + document.documentElement.scrollWidth] : []).join('; '));
  const NOTES = [];
  let given = false;
  for (const w of [390, 1150]) {
    const tag = w + 'px';
    // 1. Universal gives the role from People, under Sales.
    const pg = await open('owner@example.com', 'The Owner', w);
    await pg.evaluate(() => peopleModal()); await pg.waitForTimeout(1200);
    await pg.click('#pplRoleC .pp-in'); await pg.waitForTimeout(250);
    const items = await pg.evaluate(() => [...document.querySelectorAll('#pplRoleC .pp-row')].map(r => r.textContent.trim()));
    const iRS = items.indexOf('Regional Seller'), iEL = items.indexOf('Event Lead'), iS = items.indexOf('Seller');
    t.push([tag + ': People › Role lists Regional Seller under Sales, between Event Lead and Seller', iRS > iEL && iRS < iS && iEL > items.indexOf('Sales'), items.join(' | ')]);
    await pg.evaluate(() => [...document.querySelectorAll('#pplRoleC .pp-row')].find(r => r.textContent.trim() === 'Regional Seller').click()); await pg.waitForTimeout(250);
    const places = await pg.evaluate(() => [...document.querySelectorAll('#pplPlace option')].map(o => o.textContent));
    t.push([tag + ': …its Where lists regions (' + places.join(' / ') + ')', places.length === 2 && places.some(p => /^Vietnam/.test(p))]);
    t.push([tag + ': …the People window fits', await fits(pg), await why(pg)]);
    await pg.screenshot({ path: shot('people-' + w) });
    if (!given) {
      await pg.fill('#pplEmail', 'radha@example.com'); await pg.fill('#pplName', 'Radha');
      await pg.selectOption('#pplPlace', 'rg_vn');
      await pg.click('#pplAdd'); await pg.waitForTimeout(1500);
      const row = await pg.evaluate(() => [...document.querySelectorAll('.ppl-person')].map(r => r.textContent).find(x => /Radha/.test(x)) || '');
      t.push([tag + ': given, People shows "Regional Seller · Vietnam · Kartika"', /Regional Seller · Vietnam · Kartika/.test(row), row.slice(0, 120)]);
      given = true;
    }
    await pg.context().close();
    // 2. The Regional Seller: both Vietnam events, never Thailand; sells; hands cash to that event's lead.
    const rs = await open('radha@example.com', 'Radha', w);
    const where = await rs.evaluate(() => ({ evs: (STATE.events || []).map(e => e.eventId).sort().join(','), lvl: CUR_LEVEL, loc: CUR_LOC, seller: isSeller(), plain: plainSeller() }));
    t.push([tag + ': Radha works as a Seller at Hanoi and Saigon only (' + where.evs + ')', where.evs === 'ev_h,ev_s' && where.seller && where.plain && where.lvl === 'event']);
    const opts = await rs.evaluate(() => [...document.querySelectorAll('#locTabs option')].map(o => o.textContent));
    t.push([tag + ': …the event picker offers both events', opts.some(o => /Hanoi/.test(o)) && opts.some(o => /Saigon/.test(o)), opts.join(' | ')]);
    await rs.evaluate(() => { CUR_LEVEL = 'event'; CUR_LOC = 'ev_h'; renderAll(); }); await rs.waitForTimeout(400);
    await rs.evaluate(sa => post({ action: 'sell', season: sa, saleId: 'RS' + Date.now(), location: 'ev_h', bookId: 'sr_en', legs: [{ type: 'Cash', cur: 'VND', amt: 1250000 }] }), SA);
    await rs.reload(); await rs.waitForTimeout(2500);
    await rs.evaluate(() => { CUR_LEVEL = 'event'; CUR_LOC = 'ev_h'; renderAll(); }); await rs.waitForTimeout(400);
    const tiles = await rs.evaluate(() => [...document.querySelectorAll('.tcard .label')].map(x => x.textContent).join(','));
    t.push([tag + ': …Hanoi shows the seller tiles (' + tiles + ')', /My sales/.test(tiles) && /My cash/.test(tiles)]);
    const hand = await rs.evaluate(() => (document.querySelector('[data-act="handover"]') || {}).textContent || '');
    t.push([tag + ': …"Hand your cash to Hari" at Hanoi (its Event Lead, not Saigon\'s)', /Hari/.test(hand), hand]);
    t.push([tag + ': …the page fits, with VND 1,250,000', await fits(rs), await why(rs)]);
    await rs.screenshot({ path: shot('hanoi-' + w) });
    await rs.evaluate(() => handoverModal()); await rs.waitForTimeout(300);
    const to = await rs.evaluate(() => $('#modal .m-body').textContent);
    t.push([tag + ': …the hand-over window names Hari only', /To Hari/.test(to) && !/Sita/.test(to), to.slice(0, 80)]);
    t.push([tag + ': …and fits', await fits(rs), await why(rs)]);
    NOTES.push(tag + ' ' + (await why(rs) || 'nothing overflows'));
    await rs.screenshot({ path: shot('handover-' + w) });
    await rs.evaluate(() => closeModal());
    await rs.evaluate(() => { CUR_LEVEL = 'event'; CUR_LOC = 'ev_s'; renderAll(); }); await rs.waitForTimeout(300);
    const toS = await rs.evaluate(() => { handoverModal(); return $('#modal .m-body').textContent; });
    t.push([tag + ': …at Saigon it names Sita', /To Sita/.test(toS), toS.slice(0, 80)]);
    await rs.context().close();
  }
  console.log('  note (older than b486): ' + NOTES.join('; '));
  t.push(['no page errors', !errors.length, errors.join(' / ')]);
  await browser.close();
  let bad = 0;
  t.forEach(([n, ok, why]) => { if (!ok) bad++; console.log((ok ? '  ok  ' : '  FAIL ') + n + (ok || !why ? '' : ' — ' + why)); });
  console.log(bad ? 'browser-b486: ' + bad + ' FAILED' : 'browser-b486: all ' + t.length + ' passed');
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
