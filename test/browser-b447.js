/* Optional, needs Playwright + Chromium: node test/browser-b447.js
   b447 (Gita, 17 Dec 13:27 IST): Per-Book Calculations shows the price per book where you are, beside the Expenses total, with a drop-down for the place (live). */
const { chromium } = (()=>{ try{ return require('playwright'); }catch(e){
  return require(require('child_process').execSync('npm root -g').toString().trim()+'/playwright'); } })();
const fs = require('fs'), path = require('path'), os = require('os');
const ROOT = path.join(__dirname, '..');
require('child_process').execFileSync(process.execPath, [path.join(ROOT, 'server', 'build.cjs')], { stdio: 'ignore' });
const shot = n => path.join(os.tmpdir(), 'tbs-b447-' + n + '.png');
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
  let first = true;
  await O({ action: 'adjustStockBulk', location: 'wh_in', items: [{ bookId: 'sr_ru', delta: 40 }], override: true, season: SA, movePrefix: 'Mprint9' });
  await O({ action: 'expSave', id: 'Xprint9', kind: 'record', location: 'rg_in', date: '2026-11-01', desc: 'Printing: Seasons (Russian) (40 copies)', cur: 'INR', amt: 903054,
    category: 'Other', receipts: [], payTo: {}, forEmail: '*general', by: 'The Owner', bookLink: { k: 'print', src: 'm:Mprint9', shares: {} } });
  await O({ action: 'transferMulti', moves: [{ from: 'wh_in', to: 'ev_k', bookId: 'sr_ru', qty: 4 }], movePrefix: 'Mtx9', season: SA });
  // b449: the place is picked by searching, as every drop-down is.
  const pick = async (pg, txt) => { await pg.click('#finPbAt .pp-in'); await pg.fill('#finPbAt .pp-in', txt); await pg.waitForTimeout(200);
    await pg.locator('#finPbAt .pp-list .pp-row', { hasText: new RegExp('^' + txt) }).first().click(); await pg.waitForTimeout(400); };
  for (const [w, q] of [[390, ''], [1150, ''], [1150, '?practice']]) {
    const tag = w + 'px' + (q ? ' practice' : ' live');
    const pg = await open('owner@example.com', 'The Owner', w, q);
    await pg.evaluate(() => finGo('perbook', '')); await pg.waitForTimeout(3000);
    const tile = k => pg.evaluate(k => { const e = document.querySelector('.fin-pb-' + k); return e ? e.innerText.replace(/\s+/g, ' ') : ''; }, k);
    const g = await pg.evaluate(() => { const b = document.querySelector('.fin-pb-bar'); if (!b) return null;
      return { n: b.querySelectorAll('.fin-tile').length, exp: !!b.querySelector('.fin-exp'), sel: b.querySelector('#finPbAt .pp-in').value }; });
    const h0 = await tile('here'), l0 = await tile('look');
    t.push([tag + ': b451: no Expenses box, two boxes: Price per Book where you are, then Look up (' + h0 + ' | ' + l0 + ')', !!g && g.n === 2 && !g.exp && /^Price per Book · Global Level/.test(h0) && /^Look up/.test(l0)]);
    t.push([tag + ': …one copy costs ₹903054 ÷ 40 everywhere (' + h0 + ')', /₹22,?57[67]/.test(h0) && /40 copies/.test(h0)]);
    t.push([tag + ': …the look-up starts at Global Level, with every place to search (' + g.sel + ')', /Global Level/.test(g.sel) && await pg.evaluate(() => ['Kartika', 'Vrindavana', 'Kirtan Mela', 'Delhi Warehouse'].every(n => finPbPlaces().some(x => x.l === n)))]);
    await pick(pg, 'Kirtan Mela');
    const e = await tile('look'), h1 = await tile('here');
    t.push([tag + ': …looking up Kirtan Mela: its 4 copies (' + e + ')', /₹22,?57[67]/.test(e) && /4 copies/.test(e)]);
    t.push([tag + ': …and the first box is not changed (' + h1 + ')', /Global Level/.test(h1) && /40 copies/.test(h1)]);
    await pick(pg, 'Croatia');
    const z = await tile('look');
    t.push([tag + ': …at Croatia: none (' + z + ')', /No copies/.test(z)]);
    await pg.evaluate(() => finGo('perbook', 'ev_k')); await pg.waitForTimeout(2500);
    const h2 = await tile('here'), l2 = await tile('look');
    t.push([tag + ': …go to Kirtan Mela in Finance: the first box follows (' + h2 + '), the look-up stays (' + l2.slice(0, 40) + ')', /Kirtan Mela/.test(h2) && /4 copies/.test(h2) && /Croatia/.test(await pg.evaluate(() => document.querySelector('#finPbAt .pp-in').value))]);
    await pg.evaluate(() => finGo('perbook', '')); await pg.waitForTimeout(2000);
    await pick(pg, 'Vrindavana'); await pg.waitForTimeout(500);
    t.push([tag + ': …nothing spills over', await pg.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1 && [...document.querySelectorAll('.fin-pb-bar .fin-tile, .fin-pb-bar .fin-pb-h')].every(e => e.scrollWidth <= e.clientWidth + 1))]);
    // b448: Expenses: Original stays the whole bill, the dollars go down as its books move, the History shows.
    await pg.evaluate(() => finGo('expenses', '')); await pg.waitForTimeout(2500);
    const bx = await pg.evaluate(() => { const i = [...document.querySelectorAll('#fpBody .fx-item')].find(i => /Printing/.test(i.querySelector('.fx-w').textContent));
      i.querySelector('.fx-row').click();
      const x = [...document.querySelectorAll('#fpBody .fx-item')].find(i => /Printing/.test(i.querySelector('.fx-w').textContent));
      const tot = document.querySelector('#fpBody .fin-exp .fin-tv').textContent;
      return { now: (x.querySelector('.fx-o .fx-now') || {}).textContent || '', red: !!x.querySelector('.fx-o .fx-now.exp-red'), o: x.querySelector('.fx-o').firstChild.textContent.trim(), a: x.querySelector('.fx-a').textContent.trim(), detRed: !!x.querySelector('.fx-det .exp-red'), det: x.querySelector('.fx-det').innerText.replace(/\s+/g, ' '), tot }; });
    const num = v => Number(String(v).replace(/[^0-9.]/g, ''));
    t.push([tag + ': b448 Expenses: Original ₹903054, the dollars 36/40 of it (' + bx.o + ', ' + bx.a + ', total ' + bx.tot + ')', /903,?054/.test(bx.o) && Math.abs(num(bx.a) / num(bx.tot) - 0.9) < 0.01]);
    if (w > 560) t.push([tag + ': …and on its line, under the Original, what is left in red (' + bx.now + ')', /812,?749/.test(bx.now) && bx.red]);
    t.push([tag + ': …its drop-down shows Current and the History (' + bx.det.slice(0, 160) + ')', /Current ₹812,?749/i.test(bx.det) && bx.detRed && /History/i.test(bx.det)]);
    await pg.screenshot({ path: shot('exp-' + w + (q ? 'p' : '')) });
    await pg.evaluate(() => finGo('perbook', '')); await pg.waitForTimeout(2000);
    await pg.click('#finPbAt .pp-in'); await pg.fill('#finPbAt .pp-in', 'kirt'); await pg.waitForTimeout(300);
    const hits = await pg.evaluate(() => [...document.querySelectorAll('#finPbAt .pp-list .pp-row')].map(r => r.textContent.trim()));
    t.push([tag + ': b449: the place box is searchable ("kirt" → ' + hits.join(', ') + ')', hits.includes('Kirtan Mela') && hits.includes('Zagreb Kirtan') && !hits.some(h => /Global|Delhi/.test(h))]);
    t.push([tag + ': …the list fits', await pg.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)]);
    await pg.screenshot({ path: shot('search-' + w + (q ? 'p' : '')) });
    await pg.keyboard.press('Escape');
    await pg.locator('.fin-pb-bar').screenshot({ path: shot('bar-' + w + (q ? 'p' : '')) });
    await pg.context().close();
  }
  t.push(['no page errors' + (errors.length ? ': ' + errors.slice(0, 3).join(' | ') : ''), !errors.length]);
  await browser.close();
  let bad = 0; t.forEach(([n, ok]) => { if (!ok) bad++; quiet((ok ? '  ok  ' : '  FAIL ') + n); });
  quiet('browser-b447: ' + (t.length - bad) + '/' + t.length + ' passed'); process.exit(bad ? 1 : 0);
})();
