/* Optional, needs Playwright + Chromium: node test/browser-season386.js
   b386 (Gita, 11 Dec): book order and prices for a whole season, trickling
   down to the regions ticked; a region's titles can be edited after it is made. */
const { chromium } = (()=>{ try{ return require('playwright'); }catch(e){
  return require(require('child_process').execSync('npm root -g').toString().trim()+'/playwright'); } })();
const fs = require('fs'), path = require('path'), os = require('os');
const ROOT = path.join(__dirname, '..');
require('child_process').execFileSync(process.execPath, [path.join(ROOT, 'server', 'build.cjs')], { stdio: 'ignore' });
const shot = n => path.join(os.tmpdir(), 'tbs-b386-' + n + '.png');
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
  for (const w of [390, 1150]) {
    // Reset between widths.
    await O({ action: 'setPrices', regionId: 'rg_in', prices: { sr_en: { INR: 2150 } }, season: SA });
    await O({ action: 'setPrices', regionId: 'rg_eu', prices: { sr_en: { EUR: 25 } }, season: SA });
    const pg = await open('owner@example.com', 'The Owner', w, '?practice');
    await go(pg, 'season', '', '');
    // Change Prices › Whole season.
    await pg.evaluate(() => pricesModal()); await pg.waitForTimeout(500);
    const pick = await pg.evaluate(() => ({ reg: ($('#ppReg')||{}).value, ticks: [...document.querySelectorAll('#modal .ss-cb')].map(c => c.value + ':' + c.checked), curs: [...document.querySelectorAll('#modal .rp-head .rp-cur')].map(x => x.textContent.trim()) }));
    t.push([w + 'px Change Prices on a season opens on "Whole season", every open region ticked (' + JSON.stringify(pick) + ')', pick.reg === '__season' && pick.ticks.join() === 'rg_eu:true,rg_in:true' || pick.ticks.sort().join() === 'rg_eu:true,rg_in:true']);
    t.push([w + 'px …a column for every currency of the season', ['INR', 'USD', 'EUR'].every(c => pick.curs.some(x => x.endsWith(c)))]);
    t.push([w + 'px …it fits', await fits(pg)]);
    await pg.screenshot({ path: shot('prices-' + w) });
    await pg.evaluate(() => { document.querySelector('#modal .ss-cb[value="rg_eu"]').checked = false;
      const set = (c, v) => { const i = document.querySelector(`#modal .sp[data-book="sr_en"][data-cur="${c}"]`); i.value = v; i.dispatchEvent(new Event('input', { bubbles: true })); };
      set('INR', '2500'); set('EUR', '30'); $('#ppSave').click(); });
    await pg.waitForTimeout(1500);
    let s1 = await st();
    t.push([w + 'px Saved: India takes ₹2,500, Croatia (unticked) keeps €25', s1.prices.rg_in.sr_en.INR === 2500 && s1.prices.rg_eu.sr_en.EUR === 25]);
    // Book Order › Whole season.
    const inMenu = await pg.evaluate(() => !!document.querySelector('[data-act="bookorder"]'));
    t.push([w + 'px Book Order left the side menu (b412, practice)', !inMenu]);
    await pg.evaluate(() => bookOrderModal()); await pg.waitForTimeout(500);
    const first = await pg.evaluate(() => [...document.querySelectorAll('#boList .ro-row')].map(r => r.dataset.id));
    t.push([w + 'px Book Order opens on the whole season with the titles listed (' + first.length + ')', first.length > 3]);
    t.push([w + 'px …it fits', await fits(pg)]);
    await pg.screenshot({ path: shot('order-' + w) });
    await pg.evaluate(n => { document.querySelector('#modal .ss-cb[value="rg_eu"]').checked = false; document.querySelector(`#modal [data-bo-up="${n}"]`).click(); $('#ppSave').click(); }, first[first.length - 2]);   // b412: titles move within their section (the last, Adventures, is alone)
    await pg.waitForTimeout(1500);
    s1 = await st();
    const ord = r => { const v = (s1.regions.find(x => x.regionId === r) || {}).bookOrder; return Array.isArray(v) ? v : String(v || '').split(',').filter(Boolean); };
    const want = first.slice(0, -3).concat([first[first.length - 2], first[first.length - 3], first[first.length - 1]]);
    t.push([w + 'px Saved: India has the new order, Croatia (unticked) does not', ord('rg_in').join() === want.join() && ord('rg_eu').join() !== want.join()]);
    // Edit Location › a region's titles.
    await go(pg, 'region', 'rg_in', 'wh_in');
    await pg.evaluate(() => placeEditModal()); await pg.waitForTimeout(500);
    const rt = await pg.evaluate(() => ({ n: document.querySelectorAll('#modal .rt-cb').length, on: [...document.querySelectorAll('#modal .rt-cb:checked')].length }));
    t.push([w + 'px Edit Location on a region lists its titles with tick boxes (' + rt.on + '/' + rt.n + ')', rt.n > 3 && rt.on === rt.n]);
    t.push([w + 'px …it fits', await fits(pg)]);
    await pg.screenshot({ path: shot('titles-' + w) });
    await pg.evaluate(() => { document.querySelector('#modal .rt-cb[value="sr_ru"]').checked = false; $('#ppSave').click(); });
    await pg.waitForTimeout(1500);
    s1 = await st();
    const bk = (s1.regions.find(x => x.regionId === 'rg_in') || {}).books || [];
    t.push([w + 'px Saved: Sri Radha (Russian) is off in Vrindavana, the rest stay', !bk.includes('sr_ru') && bk.includes('sr_en') && bk.length === rt.n - 1]);
    await O({ action: 'editRegion', regionId: 'rg_in', name: 'Vrindavana', currencies: 'INR,USD', books: '', season: SA });
    await pg.context().close();
  }
  // Live: none of it shows.
  const lv = await open('owner@example.com', 'The Owner', 1150, '');
  await go(lv, 'season', '', '');
  t.push(['live (b454): Book Order is inside Titles & Sections, not its own menu row', await lv.evaluate(() => !document.querySelector('#sideNav [data-act="bookorder"]'))]);
  await lv.evaluate(() => pricesModal()); await lv.waitForTimeout(500);
  t.push(['live (b454): "Whole season" in Change Prices', await lv.evaluate(() => !!document.querySelector('#ppReg option[value="__season"]'))]);
  t.push(['no errors in the page (' + errors.join(' | ') + ')', !errors.length]);
  await browser.close();
  t.forEach(([n, ok]) => console.log((ok ? 'PASS ' : 'FAIL ') + n));
  const bad = t.filter(x => !x[1]).length;
  console.log(bad ? bad + ' failed' : 'All clear.');
  console.log('screenshots: ' + shot('*'));
  process.exitCode = bad ? 1 : 0;
})().catch(e => { console.error(e); process.exit(1); });
