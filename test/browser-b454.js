/* Optional, needs Playwright + Chromium: node test/browser-b434.js
   b454 (Gita, 17 Dec 18:34 IST): 18 practice features go live; the live app shows them and nothing bleeds. */
const { chromium } = (()=>{ try{ return require('playwright'); }catch(e){
  return require(require('child_process').execSync('npm root -g').toString().trim()+'/playwright'); } })();
const fs = require('fs'), path = require('path'), os = require('os');
const ROOT = path.join(__dirname, '..');
require('child_process').execFileSync(process.execPath, [path.join(ROOT, 'server', 'build.cjs')], { stdio: 'ignore' });
const shot = n => path.join(os.tmpdir(), 'tbs-b454-' + n + '.png');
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
  await O({ action: 'adjustStockBulk', location: 'ev_k', items: [{ bookId: 'sr_en', delta: 13 }, { bookId: 'go_en', delta: 10 }], override: true, season: SA });
  await O({ action: 'createEvent', eventId: 'ev_z', name: 'Zagreb Kirtan', regionId: 'rg_eu', season: SA });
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
    && [...document.querySelectorAll('#modal .m-body, #modal .m-foot, #modal .pp-list, #paySeg button')].every(e => e.scrollWidth <= e.clientWidth + 1));
  const go = (pg, lvl, r, c) => pg.evaluate(([l, r, c]) => { CUR_LEVEL = l; CUR_REGION = r; CUR_LOC = c; renderAll(); }, [lvl, r, c]);
  const st = async () => (await O({ action: 'getState', season: SA })).state;
  const setAmt = (pg, v) => pg.evaluate(v => { const a = $('#pamt'); a.value = v; a.dispatchEvent(new Event('input', { bubbles: true })); }, v);

  const shots = [];
  const snap = async (pg, n) => { const p = path.join('/tmp/b454', n + '.png'); await pg.screenshot({ path: p, fullPage: false }); shots.push(p); };
  const bleed = pg => pg.evaluate(() => { const bad = [];
    if (document.documentElement.scrollWidth > innerWidth + 1) bad.push('page ' + document.documentElement.scrollWidth);
    document.querySelectorAll('#modal .m-body, #modal .m-foot, .tcard, .tl-btn, #invHeading button, h1, #whTitle, .sn-item').forEach(e => {
      if (e.getClientRects().length && e.scrollWidth > e.clientWidth + 1 && getComputedStyle(e).overflowX !== 'auto' && getComputedStyle(e).overflowX !== 'scroll') bad.push((e.id || e.className) + ' ' + e.scrollWidth + '>' + e.clientWidth); });
    return bad; });
  const modalT = pg => pg.evaluate(() => ((document.querySelector('#modal h3') || {}).textContent || '').trim());
  const closeM = pg => pg.evaluate(() => { const x = document.querySelector('#modal .m-x, #modal [data-close], #modal .x'); if (x) x.click(); else if (window.closeModal) closeModal(); });
  for (const w of [390, 1150]) {
    const tag = w + 'px live';
    const pg = await open('owner@example.com', 'The Owner', w, '');
    await go(pg, 'event', 'rg_in', 'ev_k'); await pg.waitForTimeout(500);
    const head = await pg.evaluate(() => ({ lv: document.querySelectorAll('#whTitle .lv').length, t: (document.getElementById('whTitle') || {}).textContent }));
    t.push([tag + ': 25 headline Season › Region › Event (' + JSON.stringify(head) + ')', head.lv >= 2]);
    { const sp = await open('sam@example.com', 'Sam', w, ''); await go(sp, 'event', 'rg_in', 'ev_k'); await sp.waitForTimeout(500);
      t.push([tag + ': 8 a seller sees the Whole event card', await sp.evaluate(() => [...document.querySelectorAll('.tcard .label')].some(e => /Whole event/.test(e.textContent)))]);
      const bw = await bleed(sp); t.push([tag + ': seller page nothing bleeds ' + bw.join(','), !bw.length]);
      await snap(sp, 'seller-' + w); await sp.context().close(); }
    const bl = await bleed(pg); t.push([tag + ': event page nothing bleeds ' + bl.join(','), !bl.length]);
    await snap(pg, 'event-' + w);
    t.push([tag + ': 27 Activity Log row in side menu', await pg.evaluate(() => !![...document.querySelectorAll('#sideNav [data-act="activity"]')].some(r => !r.closest('.sn-group')))]);
    if (w === 390) await pg.evaluate(() => snShow(true)); else await pg.hover('#sideNav');
    await pg.waitForTimeout(500); await snap(pg, 'menu-' + w);
    const bm = await bleed(pg); t.push([tag + ': menu nothing bleeds ' + bm.join(','), !bm.length]);
    await pg.evaluate(() => { snShow(false); }); await pg.mouse.move(w - 5, 800); await pg.waitForTimeout(300);
    // 7 discount tab in the Sell window
    await pg.evaluate(() => document.querySelector('.sell-btn[data-act="sell"]').click()); await pg.waitForTimeout(700);
    await setAmt(pg, '1500'); await pg.waitForTimeout(400);
    t.push([tag + ': 7 Discount tab shows when paid less', await pg.evaluate(() => { const d = document.getElementById('payDisc'); return !!d && !d.hidden && d.getClientRects().length > 0; })]);
    const bs = await bleed(pg); t.push([tag + ': sell window nothing bleeds ' + bs.join(','), !bs.length && await fits(pg)]);
    await snap(pg, 'sell-' + w); await closeM(pg); await pg.waitForTimeout(300);
    // 20 Titles & Sections
    await go(pg, 'region', 'rg_in', 'wh_in'); await pg.waitForTimeout(400);
    await pg.evaluate(() => titlesModal()); await pg.waitForTimeout(700);
    t.push([tag + ': 20 Titles & Sections opens (' + await modalT(pg) + ')', /Title|Section/.test(await modalT(pg))]);
    const bt = await bleed(pg); t.push([tag + ': titles window nothing bleeds ' + bt.join(','), !bt.length]);
    await snap(pg, 'titles-' + w); await closeM(pg); await pg.waitForTimeout(300);
    // 13 Stock Report
    await pg.evaluate(() => stockReportModal()); await pg.waitForTimeout(900);
    t.push([tag + ': 13 Stock Report opens (' + await modalT(pg) + ')', /Stock/.test(await modalT(pg))]);
    const br = await bleed(pg); t.push([tag + ': stock report nothing bleeds ' + br.join(','), !br.length]);
    await snap(pg, 'stockreport-' + w); await closeM(pg); await pg.waitForTimeout(300);
    // 24 payment types at a season, 23 whole season prices
    await go(pg, 'season', '', ''); await pg.waitForTimeout(500);
    await snap(pg, 'season-' + w);
    await pg.evaluate(() => payTypesModal()); await pg.waitForTimeout(700);
    t.push([tag + ': 24 Edit Payment Types at a season lists regions', await pg.evaluate(() => /Vrindavana/.test((document.querySelector('#modal') || {}).textContent || ''))]);
    const bp = await bleed(pg); t.push([tag + ': payment types nothing bleeds ' + bp.join(','), !bp.length]);
    await snap(pg, 'paytypes-' + w); await closeM(pg); await pg.waitForTimeout(300);
    await pg.evaluate(() => pricesModal()); await pg.waitForTimeout(800);
    t.push([tag + ': 23 Change Prices offers Whole season', await pg.evaluate(() => /Whole season/i.test((document.querySelector('#modal') || {}).textContent || ''))]);
    const bc = await bleed(pg); t.push([tag + ': prices nothing bleeds ' + bc.join(','), !bc.length]);
    await snap(pg, 'prices-' + w);
    await pg.context().close();
  }
  await browser.close();
  t.push(['no page errors' + (errors.length ? ': ' + errors.join(' | ') : ''), !errors.length]);
  let bad = 0; t.forEach(([n, ok]) => { if (!ok) bad++; console.log((ok ? '  ok  ' : '  FAIL ') + n); });
  console.log('browser-b454: ' + (t.length - bad) + '/' + t.length + ' passed'); process.exit(bad ? 1 : 0);
})();
