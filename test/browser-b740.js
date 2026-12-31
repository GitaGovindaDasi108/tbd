/* Optional, needs Playwright + Chromium: node test/browser-b740.js   (SHOT=dir keeps screenshots, MODE=practice runs practice)
   b740 (Gita, 31 Dec 2026, 4:30 PM IST): a Global Seller marks their own shipped sale (a book and its shipping) paid: refused once, as
   on Gita's phone, then "Try again" sends it; a second one is marked paid at once. iPhone, Android and desktop sizes. */
const { chromium } = (()=>{ try{ return require('playwright'); }catch(e){ return require(require('child_process').execSync('npm root -g').toString().trim()+'/playwright'); } })();
const fs = require('fs'), path = require('path'), ROOT = path.join(__dirname, '..'), SHOT = process.env.SHOT || '', MODE = process.env.MODE || 'live';
require('child_process').execFileSync(process.execPath, [path.join(ROOT, 'server', 'build.cjs')], { stdio: 'ignore' });
const SIZES = [{ tag: 'iPhone', w: 390, h: 844, touch: 1 }, { tag: 'Android', w: 360, h: 740, touch: 1 }, { tag: 'desktop', w: 1280, h: 900 }];
(async () => {
  const { DatabaseSync } = require('node:sqlite'), { makeServer } = await import(path.join(ROOT, 'server', 'src', 'core.js'));
  const browser = await chromium.launch(), t = [], ck = (n, ok, why) => t.push([n + (ok || why === undefined ? '' : ' ' + JSON.stringify(why)), !!ok]);
  for (const z of SIZES) { const T = z.tag + ': '; let step = 'set up', page;
    try {
      const db = new DatabaseSync(':memory:'), exec = (s, ...p) => { const st = db.prepare(s); return /^\s*select/i.test(s) ? st.all(...p) : (st.run(...p), []); };
      const srv = makeServer({ exec, timeZone: 'UTC', fetchImpl: async () => { throw new Error('offline'); }, googleClientId: 'c', adminEmails: 'owner@example.com', practice: MODE === 'practice' });
      const as = async (w, p) => { exec('INSERT OR REPLACE INTO session (token, email, exp, made) VALUES (?, ?, ?, ?)', 'T-' + w, w + '@example.com', Date.now() + 864e5, Date.now());
        const r = JSON.parse(await srv.request({ postData: { contents: JSON.stringify(Object.assign({ s: 'T-' + w }, p)) } })); if (!r.ok) throw new Error(p.action + ': ' + r.error); return r; };
      const st0 = (await as('owner', { action: 'getState' })).state, SA = st0.activeSeason, B = st0.books[0].id, O = p => as('owner', Object.assign({ season: SA }, p));
      await O({ action: 'createRegion', regionId: 'rg_d', whLoc: 'wh_d', name: 'Remote Sales', currencies: 'INR' });
      await O({ action: 'createEvent', eventId: 'ev_n', name: 'Noida', regionId: 'rg_d' });
      await O({ action: 'adjustStockBulk', location: 'wh_d', items: [{ bookId: B, delta: 40 }], override: true, movePrefix: 'Ma' });
      await O({ action: 'peopleAdd', email: 'aman@example.com', name: 'Aman', role: 'GS', placeId: '' });
      for (const id of ['Bone', 'Btwo']) await as('aman', { season: SA, action: 'sellBundle', keepBundleId: id, location: 'wh_d', items: [{ bookId: B, pre: false }], legs: [{ type: 'Pending', cur: 'INR', amt: 98750150 }], shipFee: 150, extraDon: 150, pending: true,
        name: 'Mahalakshmi Venkataraghavan ' + id, override: true, ship: { payer: 'buyer', address: '12 MG Road', confName: 'To Be Assigned' } });
      const rows = async id => (await O({ action: 'getState' })).state.sales.filter(x => x.bundle === id), paid = async id => { const r = await rows(id); return r.length === 2 && r.every(x => x.paid && !x.pending && x.p1type && x.p1type !== 'Pending'); };
      ck(T + 'a book and its shipping are one sale of two lines', (await rows('Bone')).length === 2);
      const ctx = await browser.newContext({ viewport: { width: z.w, height: z.h }, hasTouch: !!z.touch, isMobile: !!z.touch, deviceScaleFactor: SHOT ? 2 : 1 }), errs = []; page = await ctx.newPage(); page.setDefaultTimeout(8000);
      page.on('pageerror', e => errs.push(e.message)); page.on('dialog', d => d.accept());
      await page.addInitScript(s => { localStorage.setItem('tbs_session', s); localStorage.setItem('practice:tbs_session', s); }, 'T-aman');
      let refuse = true;   // the server as it was, once
      await page.route('**/*', async route => { const u = route.request().url();
        if (u.startsWith('http://api.test/')) { const body = route.request().postData() || '{}';
          if (refuse && JSON.parse(body).action === 'markPaidBundle') { refuse = false; return route.fulfill({ status: 200, contentType: 'application/json', body: '{"ok":false,"error":"That action is not available on this link."}' }); }
          return route.fulfill({ status: 200, contentType: 'application/json', body: await srv.request({ postData: { contents: body } }) }); }
        if (u.startsWith('http://app.test/')) { const rel = new URL(u).pathname.slice(1) || 'index.html';
          if (rel === 'config.js') return route.fulfill({ status: 200, contentType: 'text/javascript', body: `window.TBS_CONFIG = { APPS_SCRIPT_URL: 'http://api.test/', GOOGLE_CLIENT_ID: 'c', POLL_SECONDS: 3600, LIVE_URL: '', PRACTICE_URL: 'http://api.test/' };` });
          const f = path.join(ROOT, rel); if (fs.existsSync(f) && fs.statSync(f).isFile()) return route.fulfill({ status: 200, body: fs.readFileSync(f), contentType: f.endsWith('.html') ? 'text/html' : 'text/javascript' }); }
        return route.fulfill({ status: 204, body: '' }); });
      await page.goto('http://app.test/index.html' + (MODE === 'practice' ? '?practice' : '')); await page.waitForFunction(() => typeof ME !== 'undefined' && ME && STATE && STATE.events && !STATE.loading, null, { timeout: 20000 });
      await page.evaluate(s => { if (STATE.activeSeason !== s) switchSeason(s); }, SA); await page.waitForFunction(s => STATE.activeSeason === s && !STATE.loading, SA); await page.evaluate(() => goTo('region', 'rg_d')); await page.waitForTimeout(800);
      const tap = async s => { step = 'tap ' + s; const l = page.locator(s).locator('visible=true').first(); await l.scrollIntoViewIfNeeded(); await (z.touch ? l.tap() : l.click()); await page.waitForTimeout(500); };
      const wide = () => page.evaluate(() => [...document.querySelectorAll('#modal .m-body, #modal .m-foot, #log')].filter(e => e.offsetParent && e.scrollWidth > e.clientWidth + 1).map(e => e.id || e.className).concat(document.documentElement.scrollWidth > innerWidth + 1 ? ['page'] : []).join());
      const shot = async n => { if (SHOT) await page.screenshot({ path: `${SHOT}/${n}-${z.w}.png` }); };
      const mark = async id => { await tap(`#log [data-act="markpaid"][data-bundle="${id}"]`); step = 'choose the payment type'; ck(T + 'how it was paid is asked, and fits', !(await wide()), await wide()); await shot('ask-' + id);
        await page.selectOption('#mpType', await page.evaluate(() => [...document.querySelector('#mpType').options].map(o => o.value).filter(Boolean).find(v => v !== 'Cash')), { force: true }); await tap('#mpSave'); await page.waitForTimeout(900); };
      await mark('Bone');
      ck(T + 'refused: kept on the phone, not marked paid', !(await paid('Bone')) && await page.evaluate(() => notSavedLoad().length) === 1);
      await tap('#pendBadge'); ck(T + 'Changes not saved opens and fits', await page.locator('#modal [data-ns-retry]').isVisible() && !(await wide()), await wide()); await shot('notsaved');
      await tap('#modal [data-ns-retry]'); await page.waitForTimeout(1200);
      ck(T + 'Try again saves it', await paid('Bone'), await rows('Bone')); ck(T + 'nothing is left waiting', await page.evaluate(() => notSavedLoad().length + PENDING.length) === 0);
      await page.evaluate(() => closeModal()); await page.waitForTimeout(500);
      ck(T + 'the notice is gone, and so is its Mark paid button', !(await page.locator('#pendBadge').isVisible()) && !(await page.locator('#log [data-act="markpaid"][data-bundle="Bone"]').count()));
      await mark('Btwo'); ck(T + 'the next one is marked paid at once', await paid('Btwo') && await page.evaluate(() => notSavedLoad().length) === 0, await rows('Btwo'));
      await page.evaluate(() => closeModal()); ck(T + 'the page fits', !(await wide()), await wide()); await page.locator('#log').scrollIntoViewIfNeeded(); await shot('paid');
      ck(T + 'no page errors', !errs.length, errs); await ctx.close();
    } catch (e) { ck(T + 'STOPPED at ' + step + ': ' + e.message.split('\n')[0], false); if (page) await page.screenshot({ path: `/tmp/stop-${z.w}.png` }).catch(() => {}); }
  }
  await browser.close(); t.forEach(([n, ok]) => console.log((ok ? 'PASS ' : 'FAIL ') + n));
  const bad = t.filter(x => !x[1]).length; console.log(bad ? bad + ' FAILED' : 'browser-b740: all ' + t.length + ' passed'); process.exit(bad ? 1 : 0);
})();
