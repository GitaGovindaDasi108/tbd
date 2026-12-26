/* Optional, needs Playwright + Chromium: node test/browser-pendcur392.js
   b392 (Gita, 12 Dec): Finance's Pending Payments shows what is owed in every currency. */
const { chromium } = (()=>{ try{ return require('playwright'); }catch(e){
  return require(require('child_process').execSync('npm root -g').toString().trim()+'/playwright'); } })();
const fs = require('fs'), path = require('path'), os = require('os');
const ROOT = path.join(__dirname, '..');
require('child_process').execFileSync(process.execPath, [path.join(ROOT, 'server', 'build.cjs')], { stdio: 'ignore' });
const shot = n => path.join(os.tmpdir(), 'tbs-finance-' + n + '.png');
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
  const fxAsked = [];
  const fetchImpl = async url => {
    if (/oauth2\/v3\/certs/.test(url)) return { ok: true, status: 200, json: async () => ({ keys: [pub] }) };
    if (/api\.frankfurter\.app\/\d{4}-\d\d-\d\d\?from=EUR&to=USD/.test(url)) { fxAsked.push(url); return { ok: true, status: 200, text: async () => JSON.stringify({ amount: 1, base: 'EUR', date: url.match(/app\/([\d-]+)/)[1], rates: { USD: 1.1 } }) }; }
    if (/frankfurter\.app\/[\d-]+\?from=GBP/.test(url)) return new Promise(() => {});   // b267: a source that never answers
    if (/open\.er-api/.test(url)) return { ok: true, status: 200, text: async () => JSON.stringify({ rates: { USD: 1, INR: 80, PLN: 4 }, time_last_update_utc: 'today' }) };
    throw new Error('offline');
  };
  const srv = makeServer({ exec, timeZone: 'UTC', fetchImpl, googleClientId: 'client-123', adminEmails: 'owner@example.com', practice: true });
  await srv.warm();
  console.log = quiet;
  const ask = async p => JSON.parse(await srv.request({ postData: { contents: JSON.stringify(p) } }));
  const sessionOf = async (email, name) => (await ask({ action: 'signIn', idToken: await token(email, name) })).result.session;


  const owner = await sessionOf('owner@example.com', 'The Owner');
  const O = p => ask(Object.assign({ s: owner }, p));
  await O({ action: 'saveSeason', name: 'Kartika' });
  const SA = (await O({ action: 'getState' })).state.activeSeason;
  await O({ action: 'createRegion', regionId: 'rg_in', whLoc: 'wh_in', name: 'Pune', currencies: 'INR,USD', season: SA });
  await O({ action: 'createEvent', eventId: 'ev_i1', name: 'Pune Fair', regionId: 'rg_in', season: SA });
  await O({ action: 'adjustStockBulk', location: 'ev_i1', items: [{ bookId: 'sr_en', delta: 20 }], override: true, season: SA });
  const sell = (id, loc, book, p) => O(Object.assign({ action: 'sell', saleId: id, location: loc, bookId: book, season: SA }, p));
  await sell('p1', 'ev_i1', 'sr_en', { legs: [{ type: 'Cash', cur: 'INR', amt: 800 }] });
  await sell('p2', 'ev_i1', 'sr_en', { pending: true, name: 'Arjuna', legs: [{ type: 'Cash', cur: 'INR', amt: 800.4 }] });
  await sell('p3', 'ev_i1', 'sr_en', { pending: true, name: 'Bhima', legs: [{ type: 'Cash', cur: 'INR', amt: 400 }] });
  await sell('p4', 'ev_i1', 'sr_en', { pending: true, name: 'Nakula', legs: [{ type: 'Cash', cur: 'USD', amt: 10 }] });
  const fd = (await O({ action: 'finData' })).result.sales;
  const tt = [], errors = [];
  tt.push(['server: a pending sale carries what is owed by currency', JSON.stringify(fd.find(x => x.id === 'p2').pc) === '{"INR":800.4}' && JSON.stringify(fd.find(x => x.id === 'p4').pc) === '{"USD":10}']);
  tt.push(['…a paid sale carries none', !fd.find(x => x.id === 'p1').pc]);
  const browser = await chromium.launch();
  
  async function open(email, name, width, live) {
    const ctx = await browser.newContext({ viewport: { width: width || 1150, height: 1000 } });
    await ctx.addInitScript(tok => { window.__TOKEN = tok; }, await token(email, name));
    const page = await ctx.newPage();
    page.on('pageerror', e => errors.push(email + ': ' + e.message));
    page.on('dialog', d => d.accept(d.type() === 'prompt' ? 'UPI ref 4471' : undefined));
    await page.route('**/*', async route => {
      const req = route.request(), url = req.url();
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
          body: `window.TBS_CONFIG = { APPS_SCRIPT_URL: '${API}', GOOGLE_CLIENT_ID: 'client-123', POLL_SECONDS: 3600, LIVE_URL: '', PRACTICE_URL: '${API}' };` });
        const f = path.join(ROOT, rel);
        if (fs.existsSync(f) && fs.statSync(f).isFile())
          return route.fulfill({ status: 200, body: fs.readFileSync(f), contentType: f.endsWith('.html') ? 'text/html' : 'text/javascript' });
        return route.fulfill({ status: 404, body: '' });
      }
      return route.fulfill({ status: 204, body: '' });
    });
    await page.goto('http://app.test/index.html' + (live ? '?menu' : '?practice')); await page.waitForTimeout(1500);
    await page.click('#fakeGsi'); await page.waitForTimeout(2500);
    return page;
  }

  try {
    for (const w of [1150, 390]) {
      const own = await open('owner@example.com', 'The Owner', w);
      await own.evaluate(() => finGo('overview', '')); await own.waitForTimeout(1500);
      const tile = await own.evaluate(() => { const el = [...document.querySelectorAll('.fin-tile')].find(x => /^Pending Payments/.test(x.querySelector('.fin-tl').textContent)); return el ? el.innerText.replace(/\s+/g, ' ') : ''; });
      tt.push([w + 'px: the Pending Payments tile shows each currency, rupees with their paise (b602) (' + tile + ')', /₹\s?1,200\.40/.test(tile) && /\$10/.test(tile.split('₹')[1] || '')]);
      const over = await own.evaluate(() => [...document.querySelectorAll('.fin-tile, .fin-tiles')].filter(e => e.scrollWidth > e.clientWidth + 1).length);
      tt.push([w + 'px: nothing spills out of the tiles', over === 0]);
      if (w === 1150) {
        const wa = await own.evaluate(() => finReportText('figures'));
        tt.push(['the WhatsApp report says the same under Pending Payments', /Pending Payments - [^\n]+\n\s+₹\s?1,200\.40 · \$10/.test(wa)]);
      }
      await own.context().close();
    }
  } catch (e) { tt.push(['ran without error: ' + e.message, false]); }
  await browser.close();
  tt.push(['no page errors' + (errors.length ? ': ' + errors.join(' | ') : ''), !errors.length]);
  let bad = 0; tt.forEach(([n, ok]) => { if (!ok) bad++; console.log((ok ? '  ok  ' : '  FAIL ') + n); });
  console.log('browser-pendcur392: ' + (tt.length - bad) + '/' + tt.length + ' passed'); process.exit(bad ? 1 : 0);
})();
