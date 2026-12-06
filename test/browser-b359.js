/* Optional, needs Playwright + Chromium: node test/browser-b359.js
   b359 (Gita, 6 Dec): a Multiple Book Sale marked as a gift stays a gift when
   it is opened again and saved. */
const { chromium } = (()=>{ try{ return require('playwright'); }catch(e){
  return require(require('child_process').execSync('npm root -g').toString().trim()+'/playwright'); } })();
const fs = require('fs'), path = require('path'), os = require('os');
const ROOT = path.join(__dirname, '..');
require('child_process').execFileSync(process.execPath, [path.join(ROOT, 'server', 'build.cjs')], { stdio: 'ignore' });
const shot = n => path.join(os.tmpdir(), 'tbs-b359-' + n + '.png');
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
  await O({ action: 'createRegion', regionId: 'rg_b', whLoc: 'wh_b', name: 'Mayapur', currencies: 'INR,USD', season: SA });
  const st0 = (await O({ action: 'getState', season: SA })).state;
  const BIG = st0.books.filter(b => (b.cat || 'big') === 'big').map(b => b.id);
  await O({ action: 'setStockBulk', location: 'wh_in', items: [{ bookId: BIG[0], qty: 50 }, { bookId: BIG[1], qty: 50 }], override: true, season: SA });
  await O({ action: 'setPayTypes', kind: 'region', id: 'rg_in', types: ['Cash', 'UPI', 'Card', 'Gift'], top: ['Cash', 'Card', 'Gift'], season: SA });
  const s1 = await O({ action: 'sell', season: SA, saleId: 'S1', location: 'wh_in', bookId: BIG[0], legs: [{ type: 'UPI', cur: 'INR', amt: 300 }] });
  const t = [], errors = [];
  t.push(['(set-up: a sale paid by UPI: ' + (s1.ok ? 'ok' : s1.error) + ')', s1.ok]);
  const browser = await chromium.launch();
  async function open(email, name, width, q, phone) {
    const ctx = await browser.newContext(phone ? { viewport: { width, height: 667 }, isMobile: true, hasTouch: true } : { viewport: { width, height: 900 } });
    await ctx.addInitScript(tok => { window.__TOKEN = tok; }, await token(email, name));
    const page = await ctx.newPage();
    page.on('pageerror', e => errors.push(email + ': ' + e.message));
    page.on('dialog', d => d.accept());
    await page.route('**/*', async route => {
      const req = route.request(), url = req.url();
      if (url.startsWith(API)) {
        const body = await live.request({ postData: { contents: req.postData() || '{}' } });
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
    && [...document.querySelectorAll('#modal .m-body, #modal .m-foot, #fpBody')].every(e => e.scrollWidth <= e.clientWidth + 1));
  const go = (pg, lvl, r, c) => pg.evaluate(([l, r, c]) => { CUR_LEVEL = l; CUR_REGION = r; CUR_LOC = c; renderAll(); }, [lvl, r, c]);
  const fits2 = pg => pg.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1
    && [...document.querySelectorAll('#modal .m-body, #modal .m-foot, .sure-ov .m-body, .sure-ov .m-foot')].every(e => e.scrollWidth <= e.clientWidth + 1));
  const state = async () => (await O({ action: 'getState', season: SA })).state;
  let pg;
  try {
    for (const w of [390, 1150]) {
      pg = await open('owner@example.com', 'The Owner', w);
      await go(pg, 'region', 'rg_in', 'wh_in');
      // A two-book sale recorded as Cash, then edited to Gift.
      await pg.evaluate(() => bundleModal()); await pg.waitForTimeout(600);
      const setT = (i, v) => pg.evaluate(([i, v]) => { const s = document.querySelector(`#mbLines .mbl-t[data-i="${i}"]`); s.value = v; s.dispatchEvent(new Event('change', { bubbles: true })); }, [i, v]);
      const base = id => pg.evaluate(id => bookLang(bookById(id)).base, id);
      await setT(0, await base(BIG[0])); await pg.click('#mbAddLine'); await setT(1, await base(BIG[1])); await pg.waitForTimeout(200);
      await pg.click('#saveBundle'); await pg.waitForTimeout(2000);
      let st = await state();
      const bid = st.sales.filter(x => x.bundle).map(x => x.bundle).pop();
      const editIt = () => pg.evaluate(b => bundleModal({ bundle: b, members: STATE.sales.filter(x => x.bundle === b) }), bid);
      const setGift = () => pg.evaluate(() => { const s = $('#ptype'); s.value = 'Gift'; s.dispatchEvent(new Event('change', { bubbles: true })); });
      await editIt(); await pg.waitForTimeout(600); await setGift(); await pg.waitForTimeout(200);
      await pg.click('#saveBundle'); await pg.waitForTimeout(2000);
      st = await state();
      const gifted = st.sales.filter(x => x.bundle === bid);
      t.push([w + 'px: the two-book sale is saved as a gift', gifted.length === 2 && gifted.every(x => x.p1type === 'Gift')]);
      // Opened again: it shows Gift, and saving keeps it a gift.
      await editIt(); await pg.waitForTimeout(600);
      const shown = await pg.evaluate(() => ({ t: $('#ptype').value, a: $('#pamt').value, box: ($('.pt-search .pp-in')||{}).value }));
      t.push([w + 'px: opened again, it shows Gift (' + JSON.stringify(shown) + ')', shown.t === 'Gift' && Number(shown.a || 0) === 0 && /Gift/.test(shown.box || 'Gift')]);
      await pg.click('#saveBundle'); await pg.waitForTimeout(2000);
      st = await state();
      t.push([w + 'px: …and saving it again keeps it a gift (no cash)', st.sales.filter(x => x.bundle === bid).every(x => x.p1type === 'Gift' && !Number(x.p1amt))]);
      await pg.context().close();
    }
  } finally { await browser.close(); }
  t.forEach(([n, ok]) => console.log((ok ? 'PASS ' : 'FAIL ') + n));
  if (errors.length) console.log('PAGE ERRORS:\n' + errors.join('\n'));
  const bad = t.filter(x => !x[1]).length + errors.length;
  console.log(bad ? bad + ' problem(s).' : 'All clear.');
  process.exitCode = bad ? 1 : 0;
})().catch(e => { console.error(e); process.exit(1); });
