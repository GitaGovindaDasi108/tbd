/* Optional, needs Playwright + Chromium: node test/browser-b368.js
   b368 (Gita, 7 Dec): "swap transfer books and transfer log… Transfer books
   should be where the transfer log currently lives, and transfer log should go
   into the side menu as it is not used as often." */
const { chromium } = (()=>{ try{ return require('playwright'); }catch(e){
  return require(require('child_process').execSync('npm root -g').toString().trim()+'/playwright'); } })();
const fs = require('fs'), path = require('path'), os = require('os');
const ROOT = path.join(__dirname, '..');
require('child_process').execFileSync(process.execPath, [path.join(ROOT, 'server', 'build.cjs')], { stdio: 'ignore' });
const shot = n => path.join(os.tmpdir(), 'tbs-b368-' + n + '.png');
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
  await O({ action: 'peopleAdd', email: 'rita@example.com', name: 'Rita', role: 'RL', placeId: 'rg_in' });
  await O({ action: 'peopleAdd', email: 'sam@example.com', name: 'Sam', role: 'S', placeId: 'ev_k' });
  await O({ action: 'adjustStockBulk', location: 'wh_in', items: [{ bookId: 'sr_en', delta: 10 }], override: true, season: SA });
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
          body: `window.TBS_CONFIG = { APPS_SCRIPT_URL: '${API}', GOOGLE_CLIENT_ID: 'client-123', POLL_SECONDS: 3600, LIVE_URL: '', PRACTICE_URL: '${PRAC}' };` });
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
    && [...document.querySelectorAll('#modal .m-body, #modal .m-foot')].every(e => e.scrollWidth <= e.clientWidth + 1));
  const go = (pg, lvl, r, c) => pg.evaluate(([l, r, c]) => { CUR_LEVEL = l; CUR_REGION = r; CUR_LOC = c; renderAll(); }, [lvl, r, c]);

  const head = pg => pg.evaluate(() => { const b = $('#invHeading .tl-btn'); return b && !b.hidden && getComputedStyle(b).display !== 'none' ? b.textContent.trim() : ''; });
  const menu = pg => pg.evaluate(() => [...document.querySelectorAll('#sideNav .sn-item[data-act]')].map(b => b.dataset.act));
  const headFits = pg => pg.evaluate(() => { const h = $('#invHeading'); return h.scrollWidth <= h.clientWidth + 1 && [...h.children].every(c => { const r = c.getBoundingClientRect(), q = h.getBoundingClientRect(); return r.right <= q.right + 1; }); });
  try {
    for (const w of [390, 1150]) {
      let pg = await open('owner@example.com', 'The Owner', w);
      for (const [lvl, r, c, nm] of [['region', 'rg_in', 'wh_in', 'region warehouse'], ['event', 'rg_in', 'ev_k', 'event']]) {
        await go(pg, lvl, r, c); await pg.waitForTimeout(300);
        t.push([w + 'px Universal at the ' + nm + ': "Transfer Existing Stock" sits on the Inventory heading', (await head(pg)) === '⇄ Transfer Existing Stock']);
        const m = await menu(pg);
        t.push([w + 'px …the menu has Transfer Log and no longer Transfer Existing Stock', m.includes('xferlog') && !m.includes('xfer')]);
        t.push([w + 'px …the heading fits, and the page does not spill sideways', (await headFits(pg)) && (await fits(pg))]);
        await pg.screenshot({ path: shot(nm.replace(/ /g, '-') + '-' + w) });
      }
      await pg.click('#invHeading .tl-btn'); await pg.waitForTimeout(400);
      t.push([w + 'px the heading button opens Transfer Existing Stock', await pg.evaluate(() => /Transfer Existing Stock/.test(($('#modal h3')||{}).textContent || ''))]);
      t.push([w + 'px …and it fits', await fits(pg)]);
      await pg.evaluate(() => closeModal());
      await pg.evaluate(() => { const b = document.querySelector('#sideNav .sn-item[data-act="xferlog"]'); b.click(); }); await pg.waitForTimeout(400);
      t.push([w + 'px the menu\'s Transfer Log opens the log', await pg.evaluate(() => /Transfer log/i.test(($('#modal h3')||{}).textContent || ''))]);
      t.push([w + 'px …and it fits', await fits(pg)]);
      await pg.screenshot({ path: shot('log-' + w) });
      await pg.evaluate(() => closeModal());
      // Search still finds both.
      const found = await pg.evaluate(() => gsItems().filter(x => x.kind === 'action').map(x => x.act));
      t.push([w + 'px search still finds Transfer Existing Stock and Transfer Log', found.includes('xfer') && found.includes('xferlog')]);
      // A season's page has no shelf: Transfer Existing Stock stays in its menu there.
      await go(pg, 'season', '', ''); await pg.waitForTimeout(400);
      t.push([w + 'px season page (no shelf): Transfer Existing Stock and Transfer Log both in the menu', (await menu(pg)).includes('xfer') && (await menu(pg)).includes('xferlog') && (await fits(pg))]);
      await pg.evaluate(() => { document.querySelector('#sideNav .sn-item[data-act="xfer"]').click(); }); await pg.waitForTimeout(400);
      t.push([w + 'px …and it opens from there', await pg.evaluate(() => /Transfer Existing Stock/.test(($('#modal h3')||{}).textContent || ''))]);
      await pg.evaluate(() => closeModal());
      // Global Level.
      await pg.evaluate(() => switchSeason(HQ_ID)); await pg.waitForTimeout(1500);
      t.push([w + 'px Global Level: the same heading button and menu line', (await head(pg)) === '⇄ Transfer Existing Stock' && (await menu(pg)).includes('xferlog') && (await fits(pg))]);
      await pg.screenshot({ path: shot('hq-' + w) });
      // Reorganize Menu lists Transfer Log, not Transfer Existing Stock.
      await pg.evaluate(() => menuOrderModal()); await pg.waitForTimeout(300);
      const mo = await pg.evaluate(() => $('#modal .m-body').textContent);
      t.push([w + 'px Reorganize Menu lists Transfer Log (and Transfer Existing Stock, which stays in the menu on a season page)', /Transfer Log/.test(mo) && /Transfer Existing Stock/.test(mo)]);
      await pg.evaluate(() => closeModal());
      await pg.context().close();

      // A Regional Lead: same as Universal.
      pg = await open('rita@example.com', 'Rita', w);
      await pg.waitForTimeout(500);
      await pg.evaluate(() => { const b = document.querySelector('#shAskNo'); if (b) b.click(); }); await pg.waitForTimeout(800);
      t.push([w + 'px Regional Lead: Transfer Existing Stock on the heading, Transfer Log in the menu', (await head(pg)) === '⇄ Transfer Existing Stock' && (await menu(pg)).includes('xferlog') && !(await menu(pg)).includes('xfer') && (await fits(pg))]);
      await pg.context().close();

      // A Seller: may not move books, so no heading button; the log is in the menu.
      pg = await open('sam@example.com', 'Sam', w);
      t.push([w + 'px Seller: no Transfer button on the heading, Transfer Log in the menu', (await head(pg)) === '' && (await menu(pg)).includes('xferlog') && (await fits(pg))]);
      await pg.screenshot({ path: shot('seller-' + w) });
      await pg.context().close();
    }
  } finally { await browser.close(); }
  t.forEach(([n, ok]) => console.log((ok ? 'PASS ' : 'FAIL ') + n));
  if (errors.length) console.log('PAGE ERRORS:\n' + errors.join('\n'));
  const bad = t.filter(x => !x[1]).length + errors.length;
  console.log(bad ? bad + ' problem(s).' : 'All clear.');
  process.exitCode = bad ? 1 : 0;
})().catch(e => { console.error(e); process.exit(1); });
