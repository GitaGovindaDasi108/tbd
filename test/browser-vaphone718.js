/* Optional, needs Playwright + Chromium: node test/browser-vaphone718.js   (SHOT=dir keeps screenshots)
   b718 (Gita, practice Build Note #230, 30 Dec 2026: "When I'm on mobile, the options don't show." — View as, typing a name under
   A person on an iPhone, with the keyboard up). With the keyboard up (iPhone: it lies over the page; Android: the page gets shorter),
   each letter typed leaves the box where it is and the matching names show under it, inside the window and above the keyboard.
   Tapping a name views as them. */
const { chromium } = (()=>{ try{ return require('playwright'); }catch(e){ return require(require('child_process').execSync('npm root -g').toString().trim()+'/playwright'); } })();
const fs = require('fs'), path = require('path'), ROOT = path.join(__dirname, '..'), SHOT = process.env.SHOT || '';
require('child_process').execFileSync(process.execPath, [path.join(ROOT, 'server', 'build.cjs')], { stdio: 'ignore' });
const PHONES = [{ tag: 'iPhone 390', ios: 1, w: 390, h: 664, kb: 300 }, { tag: 'iPhone SE', ios: 1, w: 320, h: 454, kb: 230 }, { tag: 'Android 412', w: 412, h: 780, kb: 290 }, { tag: 'Android 360', w: 360, h: 640, kb: 250 }, { tag: 'desktop', w: 1400, h: 900, kb: 0 }];
const NAMES = ['Kavya Sundari', 'Lalita Devi', 'Madhu Krishna', 'Anshu Gupta', 'Rasika Siromani', 'Sri Kunda', 'Radha Caran', 'Narada Muni', 'Gopal Das', 'Tulasi Devi', 'Vrinda Devi', 'Shyama Dasi', 'Govinda Das', 'Bhakti Lata', 'Hari Priya', 'Indira Devi', 'Jaya Radhe', 'Kunja Bihari'];
(async () => {
  const { DatabaseSync } = require('node:sqlite'), { makeServer } = await import(path.join(ROOT, 'server', 'src', 'core.js'));
  const db = new DatabaseSync(':memory:'), exec = (sql, ...p) => { const st = db.prepare(sql); return /^\s*select/i.test(sql) ? st.all(...p) : (st.run(...p), []); };
  const srv = makeServer({ exec, timeZone: 'UTC', fetchImpl: async () => { throw new Error('offline'); }, googleClientId: 'c', adminEmails: 'owner@example.com', practice: true });
  exec('INSERT OR REPLACE INTO session (token, email, exp, made) VALUES (?, ?, ?, ?)', 'T-owner', 'owner@example.com', Date.now() + 864e5, Date.now());
  const O = async p => { const r = JSON.parse(await srv.request({ postData: { contents: JSON.stringify(Object.assign({ s: 'T-owner' }, p)) } })); if (!r.ok) throw new Error(p.action + ': ' + r.error); return r; };
  const SA = (await O({ action: 'getState' })).state.activeSeason;
  await O({ action: 'setMyName', name: 'Gita', season: SA });
  await O({ action: 'createRegion', regionId: 'rg_d', whLoc: 'wh_d', name: 'Delhi', currencies: 'INR', season: SA });
  await O({ action: 'createEvent', eventId: 'ev_n', name: 'Noida', regionId: 'rg_d', season: SA });
  for (const [i, n] of NAMES.entries()) await O({ action: 'peopleAdd', email: 'p' + i + '@example.com', name: n, role: i % 2 ? 'S' : 'RS', placeId: i % 2 ? 'ev_n' : 'rg_d', season: SA });
  const browser = await chromium.launch(), t = [], ck = (n, ok, why) => t.push([n + (ok || why === undefined ? '' : ' ' + JSON.stringify(why)), !!ok]);
  for (const z of PHONES) {
    const T = z.tag + ': ', touch = z.w < 900;
    const ctx = await browser.newContext({ viewport: { width: z.w, height: z.h }, hasTouch: touch, isMobile: touch, deviceScaleFactor: 1 }), page = await ctx.newPage(); const errs = []; page.on('pageerror', e => errs.push(e.message));
    if (z.ios) await page.addInitScript(() => { const v = new EventTarget(); Object.assign(v, { offsetTop: 0, offsetLeft: 0, scale: 1, kb: 0 });
      Object.defineProperty(v, 'height', { get: () => innerHeight - v.kb }); Object.defineProperty(v, 'width', { get: () => innerWidth }); Object.defineProperty(window, 'visualViewport', { value: v }); });
    await page.addInitScript(() => localStorage.setItem('practice:tbs_session', 'T-owner'));
    await page.route('**/*', async route => { const u = route.request().url();
      if (u.startsWith('http://api.test/')) return route.fulfill({ status: 200, contentType: 'application/json', body: await srv.request({ postData: { contents: route.request().postData() || '{}' } }) });
      if (u.startsWith('http://app.test/')) { const rel = new URL(u).pathname.replace(/^\/+/, '') || 'index.html';
        if (rel === 'config.js') return route.fulfill({ status: 200, contentType: 'text/javascript', body: `window.TBS_CONFIG = { APPS_SCRIPT_URL: 'http://api.test/', PRACTICE_URL: 'http://api.test/', GOOGLE_CLIENT_ID: 'c', POLL_SECONDS: 3600, LIVE_URL: '' };` });
        const f = path.join(ROOT, rel); if (fs.existsSync(f) && fs.statSync(f).isFile()) return route.fulfill({ status: 200, body: fs.readFileSync(f), contentType: f.endsWith('.html') ? 'text/html' : f.endsWith('.js') ? 'text/javascript' : undefined }); }
      return route.fulfill({ status: 204, body: '' }); });
    await page.goto('http://app.test/index.html?practice'); await page.waitForFunction(() => typeof ME !== 'undefined' && ME && STATE && STATE.events && !STATE.loading, null, { timeout: 20000 }); await page.waitForTimeout(1500);
    await page.evaluate(() => viewAsModal()); await page.waitForSelector('#vaQ'); await page.waitForTimeout(500);
    const box = page.locator('#vaQ'); await box.scrollIntoViewIfNeeded(); await (touch ? box.tap() : box.click());
    if (z.kb) { if (z.ios) await page.evaluate(n => { visualViewport.kb = n; visualViewport.dispatchEvent(new Event('resize')); }, z.kb); else await page.setViewportSize({ width: z.w, height: z.h - z.kb }); }
    await page.waitForTimeout(500);
    for (const [typed, who] of [['K', null], ['Ka', null], ['Kav', 'Kavya Sundari'], ['Kavya', 'Kavya Sundari']]) {
      await page.keyboard.press('End'); const now = await box.inputValue(); await page.keyboard.type(typed.slice(now.length)); await page.waitForTimeout(450);
      const r = await page.evaluate(() => { const q = document.querySelector('#vaQ'), b = q.closest('.m-body'), vh = (window.visualViewport ? visualViewport.height : innerHeight), br = b.getBoundingClientRect(), bottom = Math.min(vh, br.bottom), top = br.top;
        const seen = [...document.querySelectorAll('#modal .va-person')].filter(e => { const x = (e.querySelector('b') || e).getBoundingClientRect(); return x.height && x.top >= top - 1 && x.top + 12 <= bottom + 1; }).map(e => e.dataset.name);   // the name itself shows
        const qr = q.getBoundingClientRect(); return { seen, boxSeen: qr.top >= top - 1 && qr.bottom <= bottom + 1, focused: document.activeElement === q, value: q.value }; });
      if (process.env.DBG) console.log(z.tag, typed, JSON.stringify(await page.evaluate(() => { const q = document.querySelector('#vaQ'), b = q.closest('.m-body'), m = document.querySelector('#modal'), L = document.querySelector('#modal .va-list'), f = e => { const r = e.getBoundingClientRect(); return [Math.round(r.top), Math.round(r.bottom)]; };
        return { vh: visualViewport.height, ih: innerHeight, modal: f(m.querySelector('.modal') || m), body: f(b), st: b.scrollTop, sh: b.scrollHeight, ch: b.clientHeight, q: f(q), list: f(L), first: L.firstElementChild && f(L.firstElementChild), html: L.innerHTML.slice(0, 120) }; })));
      ck(T + `typed "${typed}": the box stays in sight, still being typed in`, r.boxSeen && r.focused && r.value === typed, r);
      ck(T + `typed "${typed}": matching names show under it, above the keyboard`, r.seen.length > 0 && (!who || r.seen.includes(who)), r.seen);
    }
    if (SHOT) await page.screenshot({ path: `${SHOT}/vaphone-${z.w}.png` });
    await page.evaluate(() => document.querySelector('#modal .va-person[data-name="Kavya Sundari"]').click()); await page.waitForTimeout(800);
    await page.waitForFunction(() => typeof VIEW_AS !== 'undefined' && VIEW_AS.get(), null, { timeout: 15000 }).catch(() => {});
    ck(T + 'tapping the name views as them', await page.evaluate(() => (VIEW_AS.get() || {}).label === 'Kavya Sundari'));
    ck(T + 'no page errors', !errs.length, errs);
    await ctx.close();
  }
  await browser.close();
  t.forEach(([n, ok]) => console.log((ok ? 'PASS ' : 'FAIL ') + n));
  const bad = t.filter(x => !x[1]).length; console.log(bad ? bad + ' FAILED' : 'browser-vaphone718: all ' + t.length + ' passed'); process.exit(bad ? 1 : 0);
})();
