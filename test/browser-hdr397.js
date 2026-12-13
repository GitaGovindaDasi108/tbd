/* Optional, needs Playwright + Chromium: node test/browser-hdr397.js
   b397 (Gita, 13 Dec; practice): "Transcendental Book Sales" on the small top
   line; the headline is Season › Region › Event, each level in its own colour. */
const { chromium } = (()=>{ try{ return require('playwright'); }catch(e){
  return require(require('child_process').execSync('npm root -g').toString().trim()+'/playwright'); } })();
const fs = require('fs'), path = require('path'), os = require('os');
const ROOT = path.join(__dirname, '..');
require('child_process').execFileSync(process.execPath, [path.join(ROOT, 'server', 'build.cjs')], { stdio: 'ignore' });
const shot = n => path.join(os.tmpdir(), 'tbs-b397-' + n + '.png');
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

  await O({ action: 'createRegion', regionId: 'rg_long', whLoc: 'wh_long', name: 'Sri Vrindavana Dhama and the Twelve Forests of Braja Mandala', currencies: 'INR', season: SA });
  const look = pg => pg.evaluate(() => { const h = document.querySelector('.title-block h1');
    return { top: document.querySelector('#seasonLine').textContent, parts: [...h.querySelectorAll('.lv')].map(x => x.className.replace('lv lv-', '') + ':' + x.textContent),
      cols: [...h.querySelectorAll('.lv')].map(x => getComputedStyle(x).color), text: h.textContent,
      fit: document.documentElement.scrollWidth <= innerWidth + 1 && h.scrollWidth <= h.clientWidth + 1 }; });
  for (const w of [390, 1150]) {
    const pg = await open('owner@example.com', 'The Owner', w, '?practice');
    await go(pg, 'season', '', ''); await pg.waitForTimeout(400);
    const s = await look(pg); await pg.screenshot({ path: shot('season-' + w), clip: { x: 0, y: 0, width: w, height: 200 } });
    await go(pg, 'region', 'rg_in', 'wh_in'); await pg.waitForTimeout(400);
    const r = await look(pg); await pg.screenshot({ path: shot('region-' + w), clip: { x: 0, y: 0, width: w, height: 200 } });
    await go(pg, 'event', 'rg_in', 'ev_k'); await pg.waitForTimeout(400);
    const e = await look(pg); await pg.screenshot({ path: shot('event-' + w), clip: { x: 0, y: 0, width: w, height: 220 } });
    await go(pg, 'region', 'rg_long', 'wh_long'); await pg.waitForTimeout(400);
    const l = await look(pg); await pg.screenshot({ path: shot('long-' + w), clip: { x: 0, y: 0, width: w, height: 240 } });
    console.log(w, JSON.stringify([s, r, e, l]));
    t.push([w + 'px: the top line reads Transcendental Book Sales', [s, r, e, l].every(x => x.top === 'Transcendental Book Sales')]);
    t.push([w + 'px: season page: just the season', s.parts.join() === 'season:Kartika' && s.text === 'Kartika']);
    t.push([w + 'px: region page: Season › Region', r.parts.join() === 'season:Kartika,region:Vrindavana' && r.text === 'Kartika › Vrindavana']);
    t.push([w + 'px: event page: Season › Region › Event', e.parts.join() === 'season:Kartika,region:Vrindavana,event:Kirtan Mela']);
    t.push([w + 'px: three different colours', new Set(e.cols).size === 3]);
    t.push([w + 'px: nothing spills out, a long name included', s.fit && r.fit && e.fit && l.fit]);
    await pg.context().close();
  }
  // Live keeps its heading until Gita says.
  const lv = await open('owner@example.com', 'The Owner', 1150, '');
  await go(lv, 'event', 'rg_in', 'ev_k'); await lv.waitForTimeout(400);
  const L = await look(lv);
  t.push(['live is unchanged: "Transcendental Book Sales: Vrindavana — Kirtan Mela"', /^Transcendental Book Sales: Vrindavana — Kirtan Mela$/.test(L.text) && L.top === 'Kartika']);
  await lv.context().close();
  t.push(['no errors in the page (' + errors.join(' | ') + ')', !errors.length]);
  await browser.close();
  t.forEach(([n, ok]) => console.log((ok ? 'PASS ' : 'FAIL ') + n));
  const bad = t.filter(x => !x[1]).length;
  console.log(bad ? bad + ' failed' : 'All clear.');
  console.log('screenshots: ' + shot('*'));
  process.exitCode = bad ? 1 : 0;
})().catch(e => { console.error(e); process.exit(1); });
