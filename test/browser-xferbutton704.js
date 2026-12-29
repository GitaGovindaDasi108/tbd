/* Optional, needs Playwright + Chromium: node test/browser-xferbutton704.js   (TBS_APP=file tries another index.html, SHOT=dir keeps screenshots)
   b704 (Gita, 29 Dec 2026, 11:22 PM IST: "I'm clicking "Transfer stock button and it isn't working at all"): the real ⇄ Transfer Stock
   button is pressed at every level (it is on the page, not in the menu: b472), live and practice, and one transfer goes all the way through.
   The other Transfer tests open the window with places given, which is why b702 breaking the button went unseen. */
const { chromium } = (()=>{ try{ return require('playwright'); }catch(e){ return require(require('child_process').execSync('npm root -g').toString().trim()+'/playwright'); } })();
const fs = require('fs'), path = require('path'), ROOT = path.join(__dirname, '..'), SHOT = process.env.SHOT || '', APP = process.env.TBS_APP || path.join(ROOT, 'index.html');
require('child_process').execFileSync(process.execPath, [path.join(ROOT, 'server', 'build.cjs')], { stdio: 'ignore' });
const SIZES = [{ tag: 'iPhone SE', w: 320, h: 568, touch: 1 }, { tag: 'Android', w: 360, h: 740, touch: 1 }, { tag: 'iPhone', w: 390, h: 844, touch: 1 }, { tag: 'desktop', w: 1280, h: 900 }];
(async () => {
  const { DatabaseSync } = require('node:sqlite'), { makeServer } = await import(path.join(ROOT, 'server', 'src', 'core.js'));
  const browser = await chromium.launch(), t = [], ck = (n, ok, why) => t.push([n + (ok || why === undefined ? '' : ' ' + JSON.stringify(why)), !!ok]);
  for (const practice of [false, true]) for (const z of SIZES) { const T = (practice ? 'practice ' : 'live ') + z.tag + ': '; let step = '', page; const errs = [];
    try {
      const db = new DatabaseSync(':memory:'), exec = (s, ...p) => { const st = db.prepare(s); return /^\s*select/i.test(s) ? st.all(...p) : (st.run(...p), []); };
      const srv = makeServer({ exec, timeZone: 'UTC', fetchImpl: async () => { throw new Error('offline'); }, googleClientId: 'c', adminEmails: 'owner@example.com', practice });
      exec('INSERT OR REPLACE INTO session (token, email, exp, made) VALUES (?, ?, ?, ?)', 'T', 'owner@example.com', Date.now() + 864e5, Date.now());
      const ask = async p => JSON.parse(await srv.request({ postData: { contents: JSON.stringify(Object.assign({ s: 'T' }, p)) } }));
      const st0 = (await ask({ action: 'getState' })).state, SA = st0.activeSeason, B = st0.books[0].id;
      const O = async p => { const r = await ask(Object.assign({ season: SA }, p)); if (!r.ok) throw new Error(p.action + ': ' + r.error); return r; };
      await O({ action: 'createRegion', regionId: 'rg_d', whLoc: 'wh_d', name: 'Mumbai', currencies: 'INR' });
      await O({ action: 'createEvent', eventId: 'ev_n', name: 'ISKCON Thane', regionId: 'rg_d' });
      await O({ action: 'adjustStockBulk', location: 'ev_n', items: [{ bookId: B, delta: 20 }], override: true, movePrefix: 'Ma' });
      const ctx = await browser.newContext({ viewport: { width: z.w, height: z.h }, hasTouch: !!z.touch, isMobile: !!z.touch, deviceScaleFactor: SHOT ? 2 : 1 });
      page = await ctx.newPage(); page.setDefaultTimeout(6000); page.on('pageerror', e => errs.push(e.message)); page.on('dialog', d => d.accept());
      await page.addInitScript(() => { localStorage.setItem('tbs_session', 'T'); localStorage.setItem('practice:tbs_session', 'T'); });
      await page.route('**/*', async route => { const u = route.request().url();
        if (u.startsWith('http://api.test/')) return route.fulfill({ status: 200, contentType: 'application/json', body: await srv.request({ postData: { contents: route.request().postData() || '{}' } }) });
        if (u.startsWith('http://app.test/')) { const rel = new URL(u).pathname.slice(1) || 'index.html';
          if (rel === 'config.js') return route.fulfill({ status: 200, contentType: 'text/javascript', body: `window.TBS_CONFIG = { APPS_SCRIPT_URL: 'http://api.test/', GOOGLE_CLIENT_ID: 'c', POLL_SECONDS: 3600, LIVE_URL: '', PRACTICE_URL: 'http://api.test/' };` });
          const f = rel === 'index.html' ? APP : path.join(ROOT, rel); if (fs.existsSync(f) && fs.statSync(f).isFile()) return route.fulfill({ status: 200, body: fs.readFileSync(f), contentType: f.endsWith('.html') ? 'text/html' : 'text/javascript' }); }
        return route.fulfill({ status: 204, body: '' }); });
      step = 'open'; await page.goto('http://app.test/index.html' + (practice ? '?practice' : ''));
      await page.waitForFunction(() => typeof ME !== 'undefined' && ME && STATE && STATE.events && !STATE.loading, null, { timeout: 20000 }); await page.waitForTimeout(500);
      const tap = async l => { await l.scrollIntoViewIfNeeded(); await (z.touch ? l.tap() : l.click()); await page.waitForTimeout(400); };
      const PLACES = [['region', () => goTo('region', 'rg_d')], ['season', () => goTo('season')], ['event', () => goTo('event', 'ev_n')], ['Global Level', () => switchSeason(HQ_ID)]];
      let pressed = 0;
      for (const [name, go] of PLACES) { step = name; await page.evaluate(() => closeModal()); await page.evaluate(go); await page.waitForTimeout(name === 'Global Level' ? 1500 : 500);
        if (name === 'Global Level') ck(T + 'really at Global Level', await page.evaluate(() => isHQ()));
        const all = page.locator('main [data-act="xfer"]:visible'); if (!(await all.count())) { ck(T + step + ': the button is shown', false); continue; }
        errs.length = 0; await tap(all.first()); pressed++;
        const r = await page.evaluate(() => { const g = document.querySelector('#xfGo'), m = document.querySelector('#modal'); if (!g || !g.offsetParent) return null; const q = g.getBoundingClientRect();
          return { seen: q.bottom <= innerHeight + 1 && q.right <= innerWidth + 1 && q.left >= 0, wide: m.scrollWidth <= m.clientWidth + 1 }; });
        ck(T + step + ': pressing Transfer Stock opens the window, its button in sight, nothing bleeds', r && r.seen && r.wide && !errs.length, [r, errs]);
        if (SHOT && name === 'event') await page.screenshot({ path: `${SHOT}/xfer-${practice ? 'practice' : 'live'}-${z.w}.png` }); }
      ck(T + 'the button was there to press (' + pressed + ')', pressed === PLACES.length);
      step = 'transfer'; await page.evaluate(() => closeModal()); await page.evaluate(s => switchSeason(s), SA); await page.waitForTimeout(1200); await page.evaluate(() => goTo('event', 'ev_n')); await page.waitForTimeout(500);
      await tap(page.locator('main [data-act="xfer"]:visible').first()); await tap(page.locator('#xfOut'));
      step = 'choose Transfer To';
      const box = page.locator('#xfToF input:visible').first(); await tap(box); await page.keyboard.type('Mumbai'); await page.waitForTimeout(400);
      step = 'pick Mumbai';
      await tap(page.locator('#xfToF [data-loc="wh_d"], #xfToF [data-v="wh_d"], #xfToF .pp-row:visible, #xfToF .pp-opt:visible').first());
      step = 'Immediately'; await tap(page.locator('#xfBody [data-xft="now"]')); step = 'type 3'; await page.locator(`#xfBody .xf-in[data-book="${B}"]`).fill('3'); await page.waitForTimeout(200);
      step = 'press Transfer'; await tap(page.locator('#xfGo')); await page.waitForTimeout(900);
      const inv = (await O({ action: 'getState' })).state.inventory, q = l => Number((inv.find(i => i.location === l && i.bookId === B) || {}).qty || 0);
      ck(T + 'a transfer goes all the way through: 17 left, 3 arrived', q('ev_n') === 17 && q('wh_d') === 3, [q('ev_n'), q('wh_d'), await page.evaluate(() => (document.querySelector('#modalErr') || {}).textContent)]);
      ck(T + 'no page errors', !errs.length, errs);
    } catch (e) { ck(T + 'STOPPED at ' + step, false, [String(e.message).slice(0, 400), errs]); }
    if (page) await page.context().close(); }
  await browser.close(); let bad = 0; t.forEach(([n, ok]) => { if (!ok) bad++; console.log((ok ? 'PASS ' : 'FAIL ') + n); });
  console.log(bad ? bad + ' failed' : 'all ' + t.length + ' passed'); process.exit(bad ? 1 : 0);
})();
