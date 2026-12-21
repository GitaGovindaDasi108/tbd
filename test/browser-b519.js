/* Optional, needs Playwright + Chromium: node test/browser-b519.js
   b519: a name saved in Profile (any Save, or Done) is kept, and the "You sent stock to …" item says so.
   b223: sales remember who made them; a Seller sees "My sales" and "My cash"
   instead of the event's totals, and hands cash to their Event Lead by name;
   the Event Lead confirms it; leads see Sales by Seller.

   The real page talks to the real server code (server/src/core.js, the same
   that runs on Cloudflare), in this process, with a stand-in Google sign-in. */
const { chromium } = (()=>{ try{ return require('playwright'); }catch(e){
  return require(require('child_process').execSync('npm root -g').toString().trim()+'/playwright'); } })();
const fs = require('fs'), path = require('path'), os = require('os');
const ROOT = path.join(__dirname, '..');
require('child_process').execFileSync(process.execPath, [path.join(ROOT, 'server', 'build.cjs')], { stdio: 'ignore' });
const shot = n => path.join(os.tmpdir(), 'tbs-b519-' + n + '.png');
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
  // Google's spreadsheet side, standing in: the folder map, and a rebuild (b226).
  const GOOGLE = 'https://script.google.com/macros/s/TEST/exec', forwarded = [];
  const fakeMap = sid => ({ driveOk: true, root: { name: 'Transcendental Book Sales', url: 'https://drive.google.com/drive/folders/ROOT' },
    seasons: [{ seasonId: sid, name: 'Europe Tour', folder: { name: 'Europe Tour', url: 'https://drive.google.com/drive/folders/EU' },
      consign: null, folderChosen: false, consignChosen: false,
      files: [{ name: '1 — Europe Tour — Season Summary', url: 'https://docs.google.com/spreadsheets/d/SUM' },
              { name: 'Italy — Europe Tour — Book Sales', url: 'https://docs.google.com/spreadsheets/d/ITA', regionId: 'rg_it' },
              { name: 'Spain — Europe Tour — Book Sales', url: 'https://docs.google.com/spreadsheets/d/ESP', regionId: 'rg_es' }],
      consignFiles: [] }] });
  let SID = '';
  const fetchImpl = async (url, init) => {
    if (/oauth2\/v3\/certs/.test(url)) return { ok: true, status: 200, json: async () => ({ keys: [pub] }) };
    if (url === GOOGLE) {
      const a = JSON.parse(init.body).params.action; forwarded.push(a);
      return { status: 200, text: async () => JSON.stringify(a === 'driveMap' ? { ok: true, result: fakeMap(SID) } : { ok: true }) };
    }
    throw new Error('offline');
  };
  const srv = makeServer({ exec, timeZone: 'UTC', fetchImpl, googleClientId: 'client-123', adminEmails: 'owner@example.com',
                           reportUrl: GOOGLE, reportSecret: 'sec', practiceSecret: 'prac' });
  // b231: the practice space, a second server reading its copy from the one above.
  const PRAC = 'http://practice.test/', LIVE_IN = 'http://live.internal/';
  const prDb = new DatabaseSync(':memory:');
  const prExec = (sql, ...p) => { const st = prDb.prepare(sql); return /^\s*select/i.test(sql) ? st.all(...p) : (st.run(...p), []); };
  const prSrv = makeServer({ exec: prExec, timeZone: 'UTC', googleClientId: 'client-123', adminEmails: '',
    practice: true, liveUrl: LIVE_IN, liveSecret: 'prac',
    fetchImpl: async (url, init) => url === LIVE_IN
      ? { status: 200, text: async () => srv.request({ postData: { contents: init.body } }) } : fetchImpl(url, init) });
  console.log = quiet;
  const ask = async p => JSON.parse(await srv.request({ postData: { contents: JSON.stringify(p) } }));
  const sessionOf = async (email, name) => (await ask({ action: 'signIn', idToken: await token(email, name) })).result.session;

  const owner = await sessionOf('owner@example.com', 'The Owner');
  const O = p => ask(Object.assign({ s: owner }, p));
  await O({ action: 'saveSeason', name: 'Europe Tour' });
  const st0 = (await O({ action: 'getState' })).state, SA = st0.activeSeason; SID = SA;
  const B = st0.books.filter(b => !b.partnerId).map(b => b.id);
  await O({ action: 'createRegion', regionId: 'rg_it', whLoc: 'wh_it', name: 'Italy', currencies: 'EUR,USD', season: SA });
  await O({ action: 'createRegion', regionId: 'rg_es', whLoc: 'wh_es', name: 'Spain', currencies: 'EUR', season: SA });
  await O({ action: 'createEvent', eventId: 'ev_yoga', name: 'Yoga Studio', regionId: 'rg_it', season: SA });
  await O({ action: 'adjustStockBulk', location: 'wh_it', items: B.slice(0, 2).map(b => ({ bookId: b, delta: 20 })), override: true, season: SA });
  await O({ action: 'peopleAdd', email: 'mouli@example.com', name: 'Mouli S', role: 'RL', placeId: 'rg_es' });
  await sessionOf('mouli@example.com', 'Mouli S');
  await O({ season: SA, action: 'sendShipment', fromRegion: 'rg_it', toRegion: 'rg_es', fromLoc: 'wh_it', toLoc: 'wh_es', shipId: 'sh1', mode: 'devotee', receiver: 'Mouli S', receiverId: 'mouli@example.com', items: [{ bookId: B[0], qty: 4, fromLoc: 'wh_it' }], carrier: 'Gopal' });
  const browser = await chromium.launch();
  const t = [], errors = [];
  async function open(email, name, width, query) {
    const ctx = await browser.newContext({ viewport: { width: width || 1150, height: 1000 } });
    await ctx.addInitScript(tok => { window.__TOKEN = tok; }, await token(email, name));
    const page = await ctx.newPage();
    page.on('pageerror', e => errors.push(email + ': ' + e.message));
    page.on('dialog', d => d.accept());
    await page.route('**/*', async route => {
      const req = route.request(), url = req.url();
      if (url.startsWith(PRAC)) {
        const body = await prSrv.request({ postData: { contents: req.postData() || '{}' } });
        return route.fulfill({ status: 200, contentType: 'application/json', body, headers: { 'Access-Control-Allow-Origin': '*' } });
      }
      if (url.startsWith(API)) {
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
          body: `window.TBS_CONFIG = { APPS_SCRIPT_URL: '${API}', GOOGLE_CLIENT_ID: 'client-123', POLL_SECONDS: 3600, LIVE_URL: '', PRACTICE_URL: '${PRAC}', CLASSIC_ADMIN: !/[?&](practice|menu)/.test(location.search) };` });
        const f = path.join(ROOT, rel);
        if (fs.existsSync(f) && fs.statSync(f).isFile())
          return route.fulfill({ status: 200, body: fs.readFileSync(f), contentType: f.endsWith('.html') ? 'text/html' : 'text/javascript' });
        return route.fulfill({ status: 404, body: '' });
      }
      return route.fulfill({ status: 204, body: '' });
    });
    await page.goto('http://app.test/index.html' + (query || '')); await page.waitForTimeout(1500);
    await page.click('#fakeGsi'); await page.waitForTimeout(2500);
    return page;
  }
  const over = page => page.evaluate(() => [...document.querySelectorAll('#modal *, #overlay *')].filter(e => e.offsetParent && e.scrollWidth > e.clientWidth + 1 && getComputedStyle(e).overflowX !== 'auto' && getComputedStyle(e).overflowX !== 'scroll').map(e => (e.className || e.tagName) + ':' + e.scrollWidth + '>' + e.clientWidth).slice(0, 5));
  try {
    /* ---- Mouli changes her name in Profile, pressing the Save under WhatsApp and email ---- */
    const mo = await open('mouli@example.com', 'Mouli S', 390);
    const own = await open('owner@example.com', 'The Owner', 390);
    // The owner has seen the bell before the change.
    await own.evaluate(async () => { await notesPull(true); bellModal(); }); await own.waitForTimeout(600);
    t.push(['before: "You sent stock to Mouli S."', /You sent stock to Mouli S\./.test(await own.evaluate(() => document.querySelector('#ntBody').innerText))]);
    await own.evaluate(() => closeModal());
    await mo.evaluate(() => youModal()); await mo.waitForTimeout(400);
    await mo.fill('#myName', 'Syamasundari');
    await mo.click('#myContactSave'); await mo.waitForTimeout(1200);
    t.push(['the bottom Save saves the name (' + await mo.evaluate(() => ME.name) + ')', await mo.evaluate(() => ME.name) === 'Syamasundari']);
    t.push(['…no error shown', !(await mo.evaluate(() => (document.querySelector('#modalErr') || {}).textContent))]);
    await mo.screenshot({ path: shot('profile-390') });
    t.push(['Profile has nothing spilling at 390 px (' + (await over(mo)).join(' ') + ')', !(await over(mo)).length]);
    await mo.reload(); await mo.waitForTimeout(2500);
    t.push(['after a reload it is still Syamasundari', await mo.evaluate(() => ME && ME.name) === 'Syamasundari']);
    // Done saves too.
    await mo.evaluate(() => youModal()); await mo.waitForTimeout(400);
    await mo.fill('#myName', 'Syamasundari DD'); await mo.click('#myDone'); await mo.waitForTimeout(1200);
    t.push(['Done saves a changed name and closes (' + await mo.evaluate(() => ME.name) + ')', await mo.evaluate(() => ME.name) === 'Syamasundari DD' && !(await mo.evaluate(() => !!document.querySelector('#myName') && document.querySelector('#overlay').classList.contains('show')))]);
    await mo.evaluate(() => youModal()); await mo.waitForTimeout(300);
    await mo.fill('#myName', 'Syamasundari'); await mo.press('#myName', 'Enter'); await mo.waitForTimeout(1200);
    t.push(['Enter in the name box saves (' + await mo.evaluate(() => ME.name) + ')', await mo.evaluate(() => ME.name) === 'Syamasundari']);

    /* ---- The owner's bell ---- */
    for (const w of [390, 1150]) {
      await own.setViewportSize({ width: w, height: 900 });
      await own.evaluate(async () => { await pull(); await notesPull(true); }); await own.waitForTimeout(500);
      if (w === 390) t.push(['…the bell counts it as new', await own.evaluate(() => document.querySelector('#bellN').classList.contains('on'))]);
      await own.evaluate(() => bellModal()); await own.waitForTimeout(600);
      const txt = await own.evaluate(() => document.querySelector('#ntBody').innerText);
      if (w === 390) {
        t.push(['the bell: "You sent stock to Syamasundari. Mouli S has changed their name to Syamasundari."', /You sent stock to Syamasundari\. Mouli S has changed their name to Syamasundari\./.test(txt)]);
        t.push(['…marked New', await own.evaluate(() => !!document.querySelector('.nt-sent.nt-new .nt-dot'))]);
      }
      await own.evaluate(() => { const d = document.querySelector('.nt-sent'); if (d) d.open = true; }); await own.waitForTimeout(200);
      await own.screenshot({ path: shot('bell-' + w) });
      t.push(['bell has nothing spilling at ' + w + ' px (' + (await over(own)).join(' ') + ')', !(await over(own)).length]);
      await own.evaluate(() => closeModal()); await own.waitForTimeout(300);
    }
    await own.evaluate(() => bellModal()); await own.waitForTimeout(500);
    t.push(['opened once, it is no longer New', !(await own.evaluate(() => !!document.querySelector('.nt-sent .nt-dot')))]);
    const card = await own.evaluate(() => JSON.stringify((STATE.shipments || []).map(x => [x.shipId, x.receiver])));
    t.push(['the batch card data names Syamasundari (' + card + ')', /"Syamasundari"/.test(card) && !/Mouli/.test(card)]);
  } catch (e) { t.push(['ERROR ' + e.message, false]); }
  t.push(['no page errors (' + errors.join(' | ') + ')', !errors.length]);
  await browser.close();
  let bad = 0;
  t.forEach(([n, ok]) => { console.log((ok ? 'PASS ' : 'FAIL ') + n); if (!ok) bad++; });
  console.log(bad ? bad + ' FAILED' : 'ALL PASS');
  process.exit(bad ? 1 : 0);
})();
