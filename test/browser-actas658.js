/* Needs Playwright + Chromium: node test/browser-actas658.js [practice|live] [iPhone|Android|desktop]
   b658: 🎭 Act as Someone, pressed through on an iPhone, an Android phone and a computer. */
const { chromium, devices } = (()=>{ try{ return require('playwright'); }catch(e){
  return require(require('child_process').execSync('npm root -g').toString().trim()+'/playwright'); } })();
const fs = require('fs'), path = require('path'), os = require('os');
const ROOT = path.join(__dirname, '..');
require('child_process').execFileSync(process.execPath, [path.join(ROOT, 'server', 'build.cjs')], { stdio: 'ignore' });
const shot = n => path.join(os.tmpdir(), 'tbs-b658-' + n + '.png');
const API = 'http://api.test/';

/* Second round: the live app with the switch on (ACT_AS_ON = true), as it will be when it goes live. */
let LIVE_ON = process.argv[2] === 'live';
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
    const body = b64({ iss: 'https://accounts.google.com', aud: 'client-123', email, name, email_verified: true,
      exp: Math.floor(Date.now() / 1000) + 3600 });
    const sig = await crypto.subtle.sign('RSASSA-PKCS1-v1_5', pair.privateKey, new TextEncoder().encode(head + '.' + body));
    return head + '.' + body + '.' + Buffer.from(sig).toString('base64url');
  }
  const fetchImpl = async url => {
    if (/oauth2\/v3\/certs/.test(url)) return { ok: true, status: 200, json: async () => ({ keys: [pub] }) };
    if (/open\.er-api/.test(url)) return { ok: true, status: 200, text: async () => JSON.stringify({ rates: { USD: 1, INR: 80, EUR: 0.9 }, time_last_update_utc: 'today' }) };
    throw new Error('offline');
  };
  const live = makeServer({ exec, timeZone: 'UTC', fetchImpl, googleClientId: 'client-123', adminEmails: 'owner@example.com', practiceSecret: 'phrase', actAsOn: LIVE_ON });
  const PRAC = 'http://prac.test/', LIVEURL = 'https://live.test/';
  const pdb = new DatabaseSync(':memory:');
  const pexec = (sql, ...p) => { const st = pdb.prepare(sql); return /^\s*select/i.test(sql) ? st.all(...p) : (st.run(...p), []); };
  const toLive = async (url, init) => url === LIVEURL ? { status: 200, ok: true, text: async () => await live.request({ postData: { contents: init.body } }) } : fetchImpl(url, init);
  const prac = makeServer({ exec: pexec, timeZone: 'UTC', fetchImpl: toLive, googleClientId: 'client-123', adminEmails: 'owner@example.com',
    practice: true, liveUrl: LIVEURL, liveSecret: 'phrase' });
  await live.warm();
  console.log = quiet;
  const ask = async p => JSON.parse(await (LIVE_ON ? live : prac).request({ postData: { contents: JSON.stringify(p) } }));
  const owner = (await ask({ action: 'signIn', idToken: await token('owner@example.com', 'The Owner') })).result.session;
  const O = p => ask(Object.assign({ s: owner }, p));
  await O({ action: 'saveSeason', name: 'Kartika' });
  const SA = (await O({ action: 'getState' })).state.activeSeason;
  await O({ action: 'createRegion', regionId: 'rg_in', whLoc: 'wh_in', name: 'Vrindavana', currencies: 'INR,USD', season: SA });
  await O({ action: 'createEvent', eventId: 'ev_k', name: 'Kirtan Mela', regionId: 'rg_in', season: SA });
  await O({ action: 'createRegion', regionId: 'rg_eu', whLoc: 'wh_eu', name: 'Croatia', currencies: 'EUR,USD', season: SA });
  await O({ action: 'peopleAdd', email: 'rita@example.com', name: 'Rita', role: 'RL', placeId: 'rg_in' });
  await O({ action: 'peopleAdd', email: 'sam@example.com', name: 'Sam', role: 'S', placeId: 'ev_k' });
  await O({ action: 'setPrices', regionId: 'rg_in', prices: { sr_en: { INR: 2150 }, go_en: { INR: 2150 } }, season: SA });
  await O({ action: 'adjustStockBulk', location: 'ev_k', items: [{ bookId: 'sr_en', delta: 10 }, { bookId: 'go_en', delta: 10 }], override: true, season: SA });
  const t = [], errors = [];
  const browser = await chromium.launch();
  let OFF = false;
  async function open(email, name, dev, q) {
    const ctx = await browser.newContext(dev);
    await ctx.addInitScript(tok => { try { ['', 'practice:'].forEach(k => ['', '_pr'].forEach(x => localStorage.setItem(k + 'tbs_a2hs' + x, 'later'))); } catch (e) {} window.__TOKEN = tok; }, await token(email, name));
    const page = await ctx.newPage();
    page.on('pageerror', e => errors.push(email + ': ' + e.message));
    page.on('dialog', d => d.accept());
    await page.route('**/*', async route => {
      const req = route.request(), url = req.url();
      if (OFF) return route.abort(); const srv = url.startsWith(PRAC) ? prac : url.startsWith(API) ? live : null;
      if (srv) {
        const body = await srv.request({ postData: { contents: req.postData() || '{}' } });
        return route.fulfill({ status: 200, contentType: 'application/json', body, headers: { 'Access-Control-Allow-Origin': '*' } });
      }
      if (/accounts\.google\.com\/gsi\/client/.test(url)) return route.fulfill({ status: 200, contentType: 'text/javascript', body: `
        window.google = { accounts: { id: { initialize(o){ window.__gsi = o; },
          renderButton(el){ el.innerHTML = '<button id="fakeGsi">Sign in with Google</button>';
            el.querySelector('button').onclick = () => window.__gsi.callback({ credential: window.__TOKEN }); },
          prompt(){} } } };` });
      if (url.startsWith('http://app.test/')) {
        const rel = new URL(url).pathname.replace(/^\/+/, '') || 'index.html';
        if (rel === 'config.js') return route.fulfill({ status: 200, contentType: 'text/javascript',
          body: `window.TBS_CONFIG = { APPS_SCRIPT_URL: '${API}', GOOGLE_CLIENT_ID: 'client-123', POLL_SECONDS: 3600, LIVE_URL: '', PRACTICE_URL: '${PRAC}' };` });
        const f = path.join(ROOT, rel);
        if (fs.existsSync(f) && fs.statSync(f).isFile())
          return route.fulfill({ status: 200, body: LIVE_ON && rel === 'index.html' ? fs.readFileSync(f, 'utf8').replace('const ACT_AS_ON = PRACTICE,', 'const ACT_AS_ON = true,') : fs.readFileSync(f), contentType: f.endsWith('.html') ? 'text/html' : 'text/javascript' });
        return route.fulfill({ status: 404, body: '' });
      }
      return route.fulfill({ status: 204, body: '' });
    });
    await page.goto('http://app.test/index.html' + (q || '')); await page.waitForTimeout(1500);
    await page.click('#fakeGsi'); await page.waitForTimeout(2500);
    return page;
  }
  await O({ action: 'peopleAdd', email: 'kunda@example.com', name: 'Sri Kunda Lata Devi Dasi of Vrindavana', role: 'RL', placeId: 'rg_in' });
  await O({ action: 'peopleAdd', email: 'dev@example.com', name: 'Devi', role: 'AD', placeId: '' });
  await O({ action: 'peopleAdd', email: 'uni@example.com', name: 'Uni', role: 'U', placeId: '' });
  const srv = LIVE_ON ? live : prac, acts = () => srv.app.objectsOf_('_activity').filter(x => x.realBy);
  const wide = p => p.evaluate(() => { const D = document.documentElement; return D.scrollWidth - D.clientWidth; });
  const q = LIVE_ON ? '' : '?practice';
  const ONLY = process.argv[3], DEVS = { iPhone: devices['iPhone 13'], Android: devices['Pixel 5'], desktop: { viewport: { width: 1280, height: 850 } } };
  for (const [nm, d] of Object.entries(DEVS).filter(x => !ONLY || x[0] === ONLY)) {
    const { defaultBrowserType, ...o } = d, ok = (n, v) => t.push([(LIVE_ON ? 'live, on, ' : 'practice, ') + nm + ': ' + n, !!v]);
    const page = await open('dev@example.com', 'Devi', o, q);
    const seen = sel => page.evaluate(s => { const e = document.querySelector(s); if (!e) return false; const r = e.getBoundingClientRect();
      const x = r.left + r.width / 2, y = r.top + r.height / 2; return r.width > 0 && r.left >= 0 && r.right <= innerWidth + 1 && y > 0 && y < innerHeight && e.contains(document.elementFromPoint(x, y)); }, sel);
    // The menu item, pressed where it is
    ok('App Development has it', await page.evaluate(() => snOrdered().find(x => x.sec.key === 'dev').acts.includes('actas') && ACT_MENU_ON && isDev()));
    page.setDefaultTimeout(8000);
    const fab = page.locator('#snFab:visible'); if (await fab.count()) await fab.click(); else await page.hover('.sidenav, #sideNav, nav.sn');
    await page.waitForTimeout(400);
    await page.click('.sn-gh[data-sec="dev"]'); await page.waitForTimeout(400);
    const item = page.locator('[data-act="actas"]:visible').first();
    ok('the menu item shows', await item.count());
    await item.click(); await page.waitForSelector('#aaList .va-person');
    ok('everyone but the owner and yourself', await page.evaluate(() => { const x = [...document.querySelectorAll('#aaList .va-person')].map(b => b.dataset.email); return x.includes('kunda@example.com') && !x.includes('owner@example.com') && !x.includes('dev@example.com'); }));
    await page.fill('#aaQ', 'kunda'); await page.waitForTimeout(150);
    ok('search keeps the one', await page.locator('#aaList .va-person').count() === 1);
    ok('window: nothing spills', await page.evaluate(() => { const m = document.querySelector('#modal'); return m.scrollWidth <= m.clientWidth + 1 && ![...m.querySelectorAll('*')].some(e => { const r = e.getBoundingClientRect(); return r.width && r.right > innerWidth + 1; }); }) && await wide(page) <= 0);
    ok('Close shows', await seen('#modal h3 .x'));
    await page.screenshot({ path: shot((LIVE_ON ? 'live-' : '') + nm + '-pick') });
    await page.click('#aaList .va-person'); await page.waitForTimeout(3500);
    ok('the bar names her', /Acting as Sri Kunda/.test(await page.evaluate(() => (document.querySelector('#viewAsBar') || {}).textContent || '')));
    ok('the app is hers', await page.evaluate(() => ME.email === 'kunda@example.com' && !isDev() && STATE.role === 'coordinator'));
    ok('no sideways scroll, the page starts below the bar', await wide(page) <= 0 && await page.evaluate(() => { const b = document.querySelector('#viewAsBar'); return b.scrollWidth <= b.clientWidth + 1 && parseFloat(document.body.style.paddingTop) >= b.offsetHeight; }));
    ok('Stop acting shows', await seen('#viewAsBar [data-act="viewstop"]'));
    await page.screenshot({ path: shot((LIVE_ON ? 'live-' : '') + nm + '-acting') });
    // A save, first with no signal: kept on the phone, still hers after acting stops
    const n0 = acts().length;
    OFF = true;
    await page.evaluate(b => commit({ action: 'adjustStockBulk', location: 'wh_in', items: [{ bookId: b, delta: 3 }], override: true }, () => {}, ''), 'sr_en');
    await page.waitForTimeout(1200); OFF = false;
    ok('no signal: kept as hers', await page.evaluate(() => PENDING.length === 1 && PENDING[0].payload.as && PENDING[0].payload.as.email === 'kunda@example.com'));
    await page.click('#viewAsBar [data-act="viewstop"]'); await page.waitForTimeout(5000);
    ok('Stop acting: yourself again, no bar', await page.evaluate(() => !document.querySelector('#viewAsBar') && ME.email === 'dev@example.com' && isDev()));
    await page.evaluate(() => flushPending()); await page.waitForTimeout(1500);
    const a = acts().pop() || {};
    ok('the save went out as hers, once, with who entered it', acts().length === n0 + 1 && /^Sri Kunda/.test(a.who) && a.realName === 'Devi');
    await page.evaluate(b => commit({ action: 'adjustStockBulk', location: 'wh_in', items: [{ bookId: b, delta: 1 }], override: true }, () => {}, ''), 'sr_en'); await page.waitForTimeout(1200);
    ok('your own save is yours', acts().length === n0 + 1);
    // The note, for App Developers
    await page.evaluate(() => actAsModal()); await page.waitForSelector('.aa-log summary'); await page.click('.aa-log summary'); await page.waitForTimeout(200);
    ok('the list says who entered it', /as Sri Kunda.*entered by Devi/.test(await page.evaluate(() => document.querySelector('.aa-log').textContent)));
    ok('...and nothing spills', await page.evaluate(() => { const m = document.querySelector('#modal'); return ![...m.querySelectorAll('*')].some(e => { const r = e.getBoundingClientRect(); return r.width && r.right > innerWidth + 1; }); }));
    await page.locator('.aa-log').scrollIntoViewIfNeeded(); await page.screenshot({ path: shot((LIVE_ON ? 'live-' : '') + nm + '-log') });
    await page.evaluate(() => { closeModal(); activityModal(); }); await page.waitForTimeout(1500);
    const tog = page.locator('#alList .al-tog').first(); if (await tog.count()) await page.evaluate(() => document.querySelectorAll('#alList .al-tog').forEach(x => x.getAttribute('aria-expanded') === 'false' && x.click()));
    ok('Activity Log drop-down says it too', /Entered by: Devi, acting as Sri Kunda/.test(await page.evaluate(() => document.querySelector('#alList').textContent)));
    await page.context().close();
  }
  const up = await open('uni@example.com', 'Uni', { viewport: { width: 1280, height: 850 } }, q);
  t.push(['Universal, not an App Developer: no menu item', await up.evaluate(() => !isDev() && !document.querySelector('[data-act="actas"]'))]);
  await up.evaluate(() => { sessionStorage.setItem('tbs_viewas', JSON.stringify({ act: 1, email: 'kunda@example.com', label: 'x' })); location.reload(); }); await up.waitForTimeout(3000);
  t.push(['...and forcing it shows nothing of hers', await up.evaluate(() => !(ME && ME.email === 'kunda@example.com'))]);
  t.push(['no page errors ' + errors.join(' | '), !errors.length]);
  await browser.close();
  let bad = 0; t.forEach(([n, v]) => { if (!v) bad++; console.log((v ? 'ok   ' : 'FAIL ') + n); });
  console.log(bad ? bad + ' FAILED' : 'all ' + t.length + ' passed'); process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
