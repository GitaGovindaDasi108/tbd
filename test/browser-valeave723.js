/* Optional, needs Playwright + Chromium: node test/browser-valeave723.js   (SHOT=dir keeps screenshots)
   b723 (Gita, practice Build Note: "View as -- if I start in practice, I should return to practice. - this is an app-developer
   only feature"). An App Developer in Practice views as someone: their Training space's "Leave training" stops viewing and goes
   back to Practice (not the live app), with nothing left of the View as. Outside View as the button still goes to the live app.
   Only an App Developer has View as. iPhone, Android, desktop. */
const { chromium } = (()=>{ try{ return require('playwright'); }catch(e){ return require(require('child_process').execSync('npm root -g').toString().trim()+'/playwright'); } })();
const fs = require('fs'), path = require('path'), ROOT = path.join(__dirname, '..'), SHOT = process.env.SHOT || '';
require('child_process').execFileSync(process.execPath, [path.join(ROOT, 'server', 'build.cjs')], { stdio: 'ignore' });
const SIZES = [{ tag: 'iPhone', w: 390, h: 844, touch: 1, ua: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1' },
  { tag: 'Android', w: 360, h: 740, touch: 1, ua: 'Mozilla/5.0 (Linux; Android 14; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0 Mobile Safari/537.36' }, { tag: 'desktop', w: 1400, h: 900 }];
(async () => {
  const { DatabaseSync } = require('node:sqlite'), { makeServer } = await import(path.join(ROOT, 'server', 'src', 'core.js'));
  const mk = async () => {
    const db = new DatabaseSync(':memory:'), exec = (sql, ...p) => { const st = db.prepare(sql); return /^\s*select/i.test(sql) ? st.all(...p) : (st.run(...p), []); };
    const srv = makeServer({ exec, timeZone: 'UTC', fetchImpl: async () => { throw new Error('offline'); }, googleClientId: 'c', adminEmails: 'owner@example.com', practice: true });
    const as = async (who, p) => { exec('INSERT OR REPLACE INTO session (token, email, exp, made) VALUES (?, ?, ?, ?)', 'T-' + who, who + '@example.com', Date.now() + 864e5, Date.now());
      return JSON.parse(await srv.request({ postData: { contents: JSON.stringify(Object.assign({ s: 'T-' + who }, p)) } })); };
    const st = (await as('owner', { action: 'getState' })).state, SA = st.activeSeason, A = (w, p) => as(w, Object.assign({ season: SA }, p));
    const O = async (p, w) => { const r = await A(w || 'owner', p); if (!r.ok) throw new Error(p.action + ': ' + r.error); return r; };
    await O({ action: 'setMyName', name: 'Gita' });
    await O({ action: 'createRegion', regionId: 'rg_v', whLoc: 'wh_v', name: 'Vrindavan', currencies: 'INR' });
    await O({ action: 'createEvent', eventId: 'ev_y', name: 'Yamuna Fair', regionId: 'rg_v' });
    await O({ action: 'peopleAdd', email: 'lead@example.com', name: 'Lalita Lead', role: 'RL', placeId: 'rg_v' });
    return { srv, as };
  };
  const browser = await chromium.launch(), t = [], ck = (n, ok, why) => t.push([n + (ok || why === undefined ? '' : ' ' + JSON.stringify(why)), !!ok]);
  await Promise.all(SIZES.map(async z => { const X = await mk(), T = z.tag + ': ';
    const ctxFor = async who => {
      const ctx = await browser.newContext({ viewport: { width: z.w, height: z.h }, hasTouch: !!z.touch, isMobile: !!z.touch, userAgent: z.ua, deviceScaleFactor: 1 });
      await X.as(who, { action: 'me' });
      // The practice sign-in only, as a phone that opened the practice link has.
      await ctx.addInitScript(s => { if (!localStorage.getItem('practice:tbs_session')) localStorage.setItem('practice:tbs_session', s); }, 'T-' + who);
      await ctx.route('**/*', async route => { const u = route.request().url();
        if (u.startsWith('http://api.test/')) return route.fulfill({ status: 200, contentType: 'application/json', body: await X.srv.request({ postData: { contents: route.request().postData() || '{}' } }) });
        if (u.startsWith('http://app.test/')) { const rel = new URL(u).pathname.replace(/^\/+/, '') || 'index.html';
          if (rel === 'config.js') return route.fulfill({ status: 200, contentType: 'text/javascript', body: `window.TBS_CONFIG = { APPS_SCRIPT_URL: 'http://api.test/', PRACTICE_URL: 'http://api.test/', GOOGLE_CLIENT_ID: 'c', POLL_SECONDS: 3600, LIVE_URL: '' };` });
          const f = path.join(ROOT, rel); if (fs.existsSync(f) && fs.statSync(f).isFile()) return route.fulfill({ status: 200, body: fs.readFileSync(f), contentType: f.endsWith('.html') ? 'text/html' : f.endsWith('.js') ? 'text/javascript' : undefined }); }
        return route.fulfill({ status: 204, body: '' }); });
      return ctx; };
    const settle = async p => { await p.waitForFunction(() => typeof ME !== 'undefined' && ME && STATE && STATE.events && !STATE.loading, null, { timeout: 20000 }); await p.waitForTimeout(2500);
      await p.waitForFunction(() => typeof ME !== 'undefined' && ME && STATE && !STATE.loading, null, { timeout: 20000 }); await p.waitForTimeout(500); };
    const look = p => p.evaluate(() => ({ newOn: PRACTICE_NEW, trainee: TRAINEE, show: !!document.querySelector('#yrBar:not([hidden]) #yrShow'), space: spaceName(),
      vaBar: !!document.querySelector('#viewAsBar'), ovrBtn: !!document.querySelector('#viewAsBar [data-act="vaovr"], #viewAsBar [data-act="vaovron"], #viewAsBar button[data-act^="vaovr"]'), solo: SOLO_ON }));
    const shot = async (p, n) => { if (SHOT) await p.screenshot({ path: `${SHOT}/${n}-${z.w}.png` }); };
    const gc = await ctxFor('owner'), g = await gc.newPage(); g.errs = []; g.on('pageerror', e => g.errs.push(e.message));
    await g.goto('http://app.test/index.html?practice'); await settle(g);
    let v = await g.evaluate(() => { const a = document.querySelector('#practiceBar .pb-btns a:last-child'); return { space: spaceName(), href: a && a.getAttribute('href') }; });
    ck(T + 'Practice, not viewing as: Leave practice still goes to the live app', v.space === 'Practice' && v.href && !/practice/.test(v.href), v);
    await g.evaluate(() => viewAsStart({ email: 'lead@example.com', label: 'Lalita Lead' })); await g.waitForTimeout(500); await settle(g); await shot(g, 'va');
    v = await g.evaluate(() => { const b = [...document.querySelectorAll('#practiceBar .pb-btns > *')].pop(), r = b && b.getBoundingClientRect();
      return { space: spaceName(), va: !!document.querySelector('#viewAsBar'), txt: b && b.textContent.trim(), act: b && b.dataset.act, href: b && b.getAttribute('href'),
        shows: !!r && r.width > 0 && r.height > 0 && r.left >= 0 && r.right <= innerWidth + 0.5 && getComputedStyle(b).visibility !== 'hidden' }; });
    ck(T + 'viewing as: the Training space shows "Leave training", and it stops viewing (no link to the live app)', v.space === 'Training' && v.va && v.txt === 'Leave training' && v.act === 'viewstop' && !v.href, v);
    ck(T + 'viewing as: Leave training shows whole on the screen', v.shows, v);
    await g.evaluate(() => document.querySelector('#practiceBar .pb-btns > [data-act="viewstop"]').scrollIntoView());
    await Promise.all([g.waitForNavigation(), g.locator('#practiceBar .pb-btns > [data-act="viewstop"]').click()]); await settle(g); await shot(g, 'back');
    v = await g.evaluate(() => ({ space: spaceName(), va: !!document.querySelector('#viewAsBar'), url: location.search, trainee: TRAINEE, newOn: PRACTICE_NEW, viewAs: !!VIEW_AS.get() }));
    ck(T + 'after Leave training: back in Practice as herself, nothing left of the View as', v.space === 'Practice' && /practice/.test(v.url) && !v.va && !v.viewAs && !v.trainee && v.newOn, v);
    ck(T + 'no page errors', !g.errs.length, g.errs);
    await gc.close();

    const lc = await ctxFor('lead'), l = await lc.newPage(); l.errs = []; l.on('pageerror', e => l.errs.push(e.message));
    await l.goto('http://app.test/index.html?practice'); await settle(l);
    v = await l.evaluate(() => ({ space: spaceName(), stop: !!document.querySelector('#practiceBar [data-act="viewstop"]'), mayView: !!(typeof isDev === 'function' && isDev()) }));
    ck(T + 'not an App Developer: their Training bar is as before (no View as)', v.space === 'Training' && !v.stop && !v.mayView, v);
    await lc.close();
  }));
  await browser.close();
  t.forEach(([n, ok]) => console.log((ok ? 'PASS ' : 'FAIL ') + n));
  const bad = t.filter(x => !x[1]).length; console.log(bad ? bad + ' FAILED' : 'browser-valeave723: all ' + t.length + ' passed'); process.exit(bad ? 1 : 0);
})();
