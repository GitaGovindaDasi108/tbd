/* Optional, needs Playwright + Chromium: node test/browser-curshow391.js
   b391 (Gita, 12 Dec): a personal choice of how many currencies the book
   cards and the Sell pop-up show. */
const { chromium } = (()=>{ try{ return require('playwright'); }catch(e){
  return require(require('child_process').execSync('npm root -g').toString().trim()+'/playwright'); } })();
const fs = require('fs'), path = require('path'), os = require('os');
const ROOT = path.join(__dirname, '..');
require('child_process').execFileSync(process.execPath, [path.join(ROOT, 'server', 'build.cjs')], { stdio: 'ignore' });
const shot = n => path.join(os.tmpdir(), 'tbs-b391-' + n + '.png');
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
  const live = makeServer({ exec, timeZone: 'UTC', fetchImpl, googleClientId: 'client-123', adminEmails: 'owner@example.com', practiceSecret: 'phrase' });
  const PRAC = 'http://prac.test/', LIVEURL = 'https://live.test/';
  const pdb = new DatabaseSync(':memory:');
  const pexec = (sql, ...p) => { const st = pdb.prepare(sql); return /^\s*select/i.test(sql) ? st.all(...p) : (st.run(...p), []); };
  const toLive = async (url, init) => url === LIVEURL ? { status: 200, ok: true, text: async () => await live.request({ postData: { contents: init.body } }) } : fetchImpl(url, init);
  const prac = makeServer({ exec: pexec, timeZone: 'UTC', fetchImpl: toLive, googleClientId: 'client-123', adminEmails: 'owner@example.com',
    practice: true, liveUrl: LIVEURL, liveSecret: 'phrase' });
  await live.warm();
  console.log = quiet;
  const ask = async p => JSON.parse(await live.request({ postData: { contents: JSON.stringify(p) } }));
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
  async function open(email, name, width, q) {
    const ctx = await browser.newContext({ viewport: { width, height: 900 } });
    await ctx.addInitScript(tok => { window.__TOKEN = tok; }, await token(email, name));
    const page = await ctx.newPage();
    page.on('pageerror', e => errors.push(email + ': ' + e.message));
    page.on('dialog', d => d.accept());
    await page.route('**/*', async route => {
      const req = route.request(), url = req.url();
      const srv = url.startsWith(PRAC) ? prac : url.startsWith(API) ? live : null;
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
          body: `window.TBS_CONFIG = { APPS_SCRIPT_URL: '${API}', GOOGLE_CLIENT_ID: 'client-123', POLL_SECONDS: 3600, LIVE_URL: '', PRACTICE_URL: '${API}' };` });
        const f = path.join(ROOT, rel);
        if (fs.existsSync(f) && fs.statSync(f).isFile())
          return route.fulfill({ status: 200, body: fs.readFileSync(f), contentType: f.endsWith('.html') ? 'text/html' : 'text/javascript' });
        return route.fulfill({ status: 404, body: '' });
      }
      return route.fulfill({ status: 204, body: '' });
    });
    await page.goto('http://app.test/index.html' + (q || '')); await page.waitForTimeout(1500);
    await page.click('#fakeGsi'); await page.waitForTimeout(2500);
    return page;
  }
  const fits = pg => pg.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1
    && [...document.querySelectorAll('#modal .m-body, #modal .m-foot, #xdBox')].every(e => e.scrollWidth <= e.clientWidth + 1));
  const go = (pg, lvl, r, c) => pg.evaluate(([l, r, c]) => { CUR_LEVEL = l; CUR_REGION = r; CUR_LOC = c; renderAll(); }, [lvl, r, c]);
  const st = async () => (await O({ action: 'getState', season: SA })).state;
  await O({ action: 'createRegion', regionId: 'rg_3', whLoc: 'wh_3', name: 'Three', currencies: 'INR,USD,EUR', season: SA });
  await O({ action: 'createEvent', eventId: 'ev_3', name: 'Fair', regionId: 'rg_3', season: SA });
  await O({ action: 'setPrices', regionId: 'rg_3', prices: { sr_en: { INR: 2150, USD: 30, EUR: 28 } }, season: SA });
  await O({ action: 'adjustStockBulk', location: 'ev_3', items: [{ bookId: 'sr_en', delta: 5 }], override: true, season: SA });
  const card = pg => pg.evaluate(() => { const c = [...document.querySelectorAll('.price')].find(p => /2,?150/.test(p.textContent)); return c ? c.querySelectorAll('.bk-pr').length : -1; });
  const pop = async pg => { await pg.evaluate(() => saleModal({ bookId: 'sr_en' })); await pg.waitForTimeout(300);
    const n = await pg.evaluate(() => { const p = document.querySelector('#modal .sale-prices'); return p ? p.textContent.split('·').length : 0; }); await pg.evaluate(() => closeModal()); return n; };
  for (const w of [390, 1150]) {
    const pg = await open('owner@example.com', 'The Owner', w, '?practice');
    await pg.evaluate(() => setCurShow(null)); await pg.waitForTimeout(500);
    await go(pg, 'event', 'rg_3', 'ev_3'); await pg.waitForTimeout(400);
    const c0 = await card(pg), p0 = await pop(pg), m0 = await pg.evaluate(() => JSON.stringify([curShowMine(), ME.prefs.curShow]));
    t.push([w + 'px unset: cards show 2, the Sell pop-up all 3 (' + c0 + '/' + p0 + ' ' + m0 + ')', c0 === 2 && p0 === 3]);
    t.push([w + 'px b426: Currencies Shown is in Currency Options in the menu', await pg.evaluate(() => !!document.querySelector('[data-act="curopts"]'))]);
    await pg.evaluate(() => curShowModal()); await pg.waitForTimeout(300);
    t.push([w + 'px its pop-up fits', await fits(pg)]);
    await pg.screenshot({ path: shot('modal-' + w) });
    await pg.evaluate(() => { $('#csSel').value = '1'; $('#csSave').click(); }); await pg.waitForTimeout(1200);
    t.push([w + 'px 1: cards and the pop-up show one price', await card(pg) === 1 && await pop(pg) === 1]);
    await pg.evaluate(() => setCurShow(0)); await pg.waitForTimeout(800);
    t.push([w + 'px all: cards and the pop-up show all 3', await card(pg) === 3 && await pop(pg) === 3]);
    t.push([w + 'px nothing overflows with 3 on the cards', await pg.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1 && [...document.querySelectorAll('.price')].every(p => p.scrollWidth <= p.clientWidth + 1 || p.parentElement.scrollWidth <= p.parentElement.clientWidth + 1))]);
    await pg.screenshot({ path: shot('cards-' + w) });
    const sv = (await O({ action: 'getState', season: SA }));
    await pg.context().close();
    const pg2 = await open('owner@example.com', 'The Owner', w, '?practice');
    await go(pg2, 'event', 'rg_3', 'ev_3'); await pg2.waitForTimeout(400);
    t.push([w + 'px kept with the login (a fresh page shows all 3)', await card(pg2) === 3]);
    await pg2.evaluate(() => setCurShow(null)); await pg2.waitForTimeout(800);
    await pg2.context().close();
  }
  const lv = await open('owner@example.com', 'The Owner', 1150, '');
  await go(lv, 'event', 'rg_3', 'ev_3'); await lv.waitForTimeout(400);
  t.push(['live (b426): Currency Options is there, cards show 2 by default', (await lv.evaluate(() => !!document.querySelector('[data-act="curopts"]'))) && await card(lv) === 2]);
  t.push(['no errors in the page (' + errors.join(' | ') + ')', !errors.length]);
  await browser.close();
  t.forEach(([n, ok]) => console.log((ok ? 'PASS ' : 'FAIL ') + n));
  const bad = t.filter(x => !x[1]).length;
  console.log(bad ? bad + ' failed' : 'All clear.');
  console.log('screenshots: ' + shot('*'));
  process.exitCode = bad ? 1 : 0;
})().catch(e => { console.error(e); process.exit(1); });
