/* Optional, needs Playwright + Chromium: node test/browser-b456.js
   b456 (Gita, 17 Dec 21:02 IST): the location order is inside Edit Location. */
const { chromium } = (()=>{ try{ return require('playwright'); }catch(e){
  return require(require('child_process').execSync('npm root -g').toString().trim()+'/playwright'); } })();
const fs = require('fs'), path = require('path'), os = require('os');
const ROOT = path.join(__dirname, '..');
require('child_process').execFileSync(process.execPath, [path.join(ROOT, 'server', 'build.cjs')], { stdio: 'ignore' });
const shot = n => path.join(os.tmpdir(), 'tbs-b456-' + n + '.png');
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
  const shots = [];
  const go = (pg, lvl, r, c) => pg.evaluate(([l, r, c]) => { CUR_LEVEL = l; CUR_REGION = r; CUR_LOC = c; renderAll(); }, [lvl, r, c]);
  const st = async () => (await O({ action: 'getState', season: SA })).state;
  const snap = async (pg, n) => { fs.mkdirSync('/tmp/b456', { recursive: true }); const p = path.join('/tmp/b456', n + '.png'); await pg.screenshot({ path: p, fullPage: false }); shots.push(p); };
  const bleed = pg => pg.evaluate(() => { const bad = [];
    if (document.documentElement.scrollWidth > innerWidth + 1) bad.push('page ' + document.documentElement.scrollWidth);
    document.querySelectorAll('#modal .m-body, #modal .m-foot, #modal .ro-row, #modal .ro-name, #modal .pp-ord, .sn-item').forEach(e => {
      if (e.getClientRects().length && e.scrollWidth > e.clientWidth + 1 && !/auto|scroll/.test(getComputedStyle(e).overflowX)) bad.push((e.id || e.className) + ' ' + e.scrollWidth + '>' + e.clientWidth); });
    return bad; });
  await O({ action: 'createEvent', eventId: 'ev_a', name: 'Annual Rathayatra Festival with a very long name to check wrapping', regionId: 'rg_in', season: SA });
  await O({ action: 'createEvent', eventId: 'ev_b', name: 'Bhakti Fest', regionId: 'rg_in', season: SA });
  const evOrder = async () => (await st()).events.filter(e => e.regionId === 'rg_in').map(e => e.eventId).join(',');
  for (const w of [390, 1150]) {
    const tag = w + 'px';
    const pg = await open('owner@example.com', 'The Owner', w, '');
    await go(pg, 'event', 'rg_in', 'ev_k'); await pg.waitForTimeout(500);
    const menu = await pg.evaluate(() => ({ reorder: !!document.querySelector('[data-act="reorder"]'), edit: !!document.querySelector('[data-act="placeedit"]') }));
    t.push([tag + ': menu has Edit Location and no Change Location Order', menu.edit && !menu.reorder]);
    await pg.evaluate(() => document.querySelector('[data-act="placeedit"]').click()); await pg.waitForTimeout(700);
    const rows = await pg.evaluate(() => [...document.querySelectorAll('#ppOrd .ro-row')].map(r => r.dataset.id + (r.classList.contains('ro-me') ? '*' : '')));
    t.push([tag + ': event order inside Edit Location, this event marked (' + rows.join(',') + ')', rows.length === 3 && rows.includes('ev_k*')]);
    const b1 = await bleed(pg); t.push([tag + ': Edit Location (event) nothing bleeds ' + b1.join(','), !b1.length]);
    await snap(pg, 'event-' + w);
    const before = await evOrder();
    // move Kirtan Mela to the bottom
    await pg.evaluate(() => { for (let k = 0; k < 3; k++) { const i = [...document.querySelectorAll('#ppOrd .ro-row')].findIndex(r => r.classList.contains('ro-me')); const b = document.querySelector(`[data-po-dn="${i}"]`); if (b && !b.disabled) b.click(); } });
    const nameKept = await pg.evaluate(() => !!document.getElementById('ppName'));
    await pg.evaluate(() => $('#ppSave').click()); await pg.waitForTimeout(1500);
    const after = await evOrder();
    t.push([tag + ': saved, Kirtan Mela last (' + before + ' -> ' + after + ')', nameKept && after.split(',').pop() === 'ev_k']);
    // region order from a region
    await go(pg, 'region', 'rg_in', 'wh_in'); await pg.waitForTimeout(400);
    await pg.evaluate(() => placeEditModal()); await pg.waitForTimeout(700);
    const rr = await pg.evaluate(() => [...document.querySelectorAll('#ppOrd .ro-row')].map(r => r.dataset.id));
    t.push([tag + ': region order inside Edit Location (' + rr.join(',') + ')', rr.length === 2]);
    const b2 = await bleed(pg); t.push([tag + ': Edit Location (region) nothing bleeds ' + b2.join(','), !b2.length]);
    await snap(pg, 'region-' + w);
    await pg.evaluate(() => closeModal());
    // HQ: Global Level has no order list; season tab does
    await pg.evaluate(() => { const b = document.querySelector('[data-act="reorder"]'); return !b; });
    await pg.context().close();
    // Regional Lead: events only
    const rl = await open('rita@example.com', 'Rita', w, '');
    await go(rl, 'region', 'rg_in', 'wh_in'); await rl.waitForTimeout(400);
    await rl.evaluate(() => placeEditModal()); await rl.waitForTimeout(700);
    const rlr = await rl.evaluate(() => ({ n: document.querySelectorAll('#ppOrd .ro-row').length, k: ($('#ppEv') ? 'event' : '?') }));
    t.push([tag + ': Regional Lead sees the event order (' + JSON.stringify(rlr) + ')', rlr.n === 3]);
    await snap(rl, 'rl-' + w);
    await rl.context().close();
  }
  await browser.close();
  let bad = 0; t.forEach(([n, ok]) => { if (!ok) bad++; console.log((ok ? 'ok   ' : 'FAIL ') + n); });
  if (errors.length) { bad++; console.log('FAIL page errors: ' + errors.join(' | ')); }
  console.log(shots.join('\n'));
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
