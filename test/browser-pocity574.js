/* Optional, needs Playwright + Chromium: node test/browser-pocity574.js
   b574 (Gita, 24 Dec 2026): the owner's 🔔 tells of a pre-order city that is no book tour region, and Go › opens Global
   Level; an App Developer's does not. A Delhi seller, lead and inventory lead have only Delhi's pre-orders, nothing of
   another region's reaches the page. iPhone, Android and desktop sizes, the live app. */
const { chromium } = (()=>{ try{ return require('playwright'); }catch(e){ return require(require('child_process').execSync('npm root -g').toString().trim()+'/playwright'); } })();
const fs = require('fs'), path = require('path'), ROOT = path.join(__dirname, '..'), API = 'http://api.test/', SHOT = process.env.SHOT || '';
require('child_process').execFileSync(process.execPath, [path.join(ROOT, 'server', 'build.cjs')], { stdio: 'ignore' });
const SIZES = [{ tag: 'iPhone', w: 390, h: 844, touch: true }, { tag: 'Android', w: 360, h: 740, touch: true }, { tag: 'desktop', w: 1280, h: 900 }];
(async () => {
  const quiet = console.log; console.log = () => {};
  const { DatabaseSync } = require('node:sqlite'), db = new DatabaseSync(':memory:');
  const exec = (sql, ...p) => { const st = db.prepare(sql); return /^\s*select/i.test(sql) ? st.all(...p) : (st.run(...p), []); };
  const { makeServer } = await import(path.join(ROOT, 'server', 'src', 'core.js'));
  const srv = makeServer({ exec, timeZone: 'UTC', fetchImpl: async () => { throw new Error('offline'); }, googleClientId: 'client-123', adminEmails: 'owner@example.com' });
  await srv.warm(); console.log = quiet;
  const ask = async p => JSON.parse(await srv.request({ postData: { contents: JSON.stringify(p) } }));
  const session = email => { const s = 't_' + email.split('@')[0]; exec('INSERT OR REPLACE INTO session (token, email, exp, made) VALUES (?, ?, ?, ?)', s, email, Date.now() + 864e5, Date.now()); return s; };
  const own = session('owner@example.com'), SA = (await ask({ s: own, action: 'getState' })).state.activeSeason;
  const O = async p => { const r = await ask(Object.assign({ s: own, season: SA }, p)); if (!r.ok) throw new Error(p.action + ': ' + r.error); return r; };
  for (const [r, n] of [['de', 'Delhi'], ['mu', 'Mumbai']]) await O({ action: 'createRegion', regionId: 'rg_' + r, whLoc: 'wh_' + r, name: n, currencies: 'INR' });
  await O({ action: 'createEvent', eventId: 'ev_n', name: 'Noida', regionId: 'rg_de' });
  await O({ action: 'setStockBulk', location: 'ev_n', items: [{ bookId: 'sr_en', qty: 50 }], override: true });
  await O({ action: 'getState', season: 'HQ' });
  const KEY = (await O({ action: 'poSheetSet', seasonId: SA, bookId: 'sr_en', url: 'https://docs.google.com/spreadsheets/d/127x05oEh2nvcPjD9mheAhlIbAjy5_Fu7HqP3OcBI2gg/edit', title: 'Pre-orders' })).result.key;
  const H = ['Timestamp', 'Your Legal Name', 'Your Email', 'Your Phone number', 'Number of books', 'I will pick up the book in this city', 'payment', 'Book Handed over'];
  const y = await ask({ action: 'poSheetSync', key: KEY, header: H, rows: [['12/3/2026 1:00:00', 'Dev', 'd@x.com', '1', '1', 'Delhi', 'No', 'No'],
    ['12/3/2026 2:00:00', 'Mira', 'm@x.com', '2', '2', 'Mumbai', 'No', 'No'],
    ['12/3/2026 3:00:00', 'Tarangini Vrindavaneshvari Devi Dasi', 's@x.com', '3', '2', 'Thiruvananthapuram-Kazhakkoottam', 'No', 'No']] });
  if (!y.ok) throw new Error(y.error);
  const toks = { owner: own };
  for (const [n, role, placeId] of [['dev', 'AD', ''], ['seller', 'S', 'ev_n'], ['lead', 'RL', 'rg_de'], ['regsell', 'RS', 'rg_de'], ['invlead', 'RI', 'rg_de']]) {
    await O({ action: 'peopleAdd', email: n + '@example.com', name: n, role, placeId }); toks[n] = session(n + '@example.com'); }
  const t = [], errors = [], browser = await chromium.launch();
  for (const z of SIZES) for (const who of Object.keys(toks)) {
    const ok = (n, v, why) => t.push([`${z.tag}, ${who}: ${n}`, !!v, why]);
    const ctx = await browser.newContext({ viewport: { width: z.w, height: z.h }, hasTouch: !!z.touch, isMobile: !!z.touch, deviceScaleFactor: 2 });
    await ctx.addInitScript(s => { localStorage.setItem('tbs_session', s); }, toks[who]);
    const page = await ctx.newPage(); page.on('pageerror', e => errors.push(who + ' ' + z.tag + ': ' + e.message)); page.on('dialog', d => d.accept());
    await page.route('**/*', async route => { const url = route.request().url();
      if (url.startsWith(API)) return route.fulfill({ status: 200, contentType: 'application/json', body: await srv.request({ postData: { contents: route.request().postData() || '{}' } }), headers: { 'Access-Control-Allow-Origin': '*' } });
      if (url.startsWith('http://app.test/')) { const rel = new URL(url).pathname.replace(/^\/+/, '') || 'index.html';
        if (rel === 'config.js') return route.fulfill({ status: 200, contentType: 'text/javascript', body: `window.TBS_CONFIG = { APPS_SCRIPT_URL: '${API}', GOOGLE_CLIENT_ID: 'client-123', POLL_SECONDS: 3600, LIVE_URL: '', PRACTICE_URL: '' };` });
        const f = path.join(ROOT, rel);
        if (fs.existsSync(f) && fs.statSync(f).isFile()) return route.fulfill({ status: 200, body: fs.readFileSync(f), contentType: f.endsWith('.html') ? 'text/html' : 'text/javascript' });
        return route.fulfill({ status: 404, body: '' }); }
      return route.fulfill({ status: 204, body: '' }); });
    await page.goto('http://app.test/index.html');
    await page.waitForFunction(() => typeof STATE !== 'undefined' && STATE && ME && !STATE.loading, null, { timeout: 15000 }); await page.waitForTimeout(500);
    if (who === 'owner' || who === 'dev') {
      await page.evaluate(() => bellModal()); await page.waitForTimeout(700);
      const box = page.locator('#ntBody details', { hasText: 'Unmatched cities' });
      if (who === 'dev') { ok('no such notification', await box.count() === 0 && await page.locator('#ntBody .nt-sec').count() > 0); }
      else {
        ok('the 🔔 has it', await box.count() === 1); await box.locator('summary .nt-text').click(); await page.waitForTimeout(200);
        ok('it names the city, the buyer and the books', /Thiruvananthapuram-Kazhakkoottam.*Tarangini.*× 2/.test((await box.innerText()).replace(/\s+/g, ' ')), await box.innerText());
        const spill = await page.evaluate(() => { const vw = document.documentElement.clientWidth; return [...document.querySelectorAll('#ntBody *')].filter(e => { const r = e.getBoundingClientRect(); return r.width && (r.right > vw + 1 || r.left < -1 || (e.matches('.nt-li,.nt-text,summary') && e.scrollWidth > e.clientWidth + 1 && getComputedStyle(e).display !== 'inline')); }).map(e => e.className || e.tagName).slice(0, 5); });
        ok('nothing runs off the screen', !spill.length, JSON.stringify(spill));
        if (SHOT) { await box.scrollIntoViewIfNeeded(); await page.screenshot({ path: `${SHOT}/bell-${z.w}.png` }); }
        await box.locator('.nt-go').click(); await page.waitForTimeout(900);
        ok('Go › opens Global Level, with the pre-order in To Do', await page.evaluate(() => CUR_LEVEL === 'hq' || (STATE.activeSeason === 'HQ')) && await page.evaluate(() => /Tarangini/.test(document.querySelector('#todoPanel').innerText + (STATE.sales || []).map(s => s.name).join())));
      }
    } else {
      const all = await page.evaluate(() => JSON.stringify(STATE));
      ok('Delhi’s pre-order is there, no other region’s is', /"Dev"/.test(all) && !/Mira|Tarangini/.test(all));
      if (who !== 'invlead') { if (who !== 'seller') { await page.evaluate(() => goTo('event', 'ev_n')); await page.waitForTimeout(400); }
        const list = (await page.locator('#preList').innerText()).replace(/\s+/g, ' ');
        ok('Noida’s To Do lists it, with Paid and Deliver', /Dev/.test(list) && !/Mira|Tarangini/.test(list) && await page.locator('#preList [data-act="deliver"]').count() === 1, list); }
    }
    await ctx.close();
  }
  await browser.close();
  t.push(['no errors', !errors.length, errors.join(' | ')]);
  t.forEach(([n, ok, why]) => console.log((ok ? 'PASS ' : 'FAIL ') + n + (ok || why === undefined ? '' : ' — ' + why)));
  const bad = t.filter(x => !x[1]).length; console.log(bad ? bad + ' failed' : 'all ' + t.length + ' passed'); process.exitCode = bad ? 1 : 0;
})().catch(e => { console.error('STOPPED', e); process.exit(1); });
