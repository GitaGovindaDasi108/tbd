/* Optional, needs Playwright + Chromium: node test/browser-va717.js   (SHOT=dir keeps screenshots)
   b717 (Gita, practice Build Note #229, 30 Dec 2026: "When I view as, I should see only what the user sees. No one but the app
   developer should see anything that isn't pushed to live. So when I'm viewing as someone I shoudl only see what they actually
   see in the training space."). In the practice space: an App Developer sees what is still in practice (the 2027 "Show" list);
   viewing as someone shows only their Training space (no "Show" list), with View as's own tools still there; someone who is not
   an App Developer never sees what is still in practice, from the first opening on. iPhone, Android, desktop. */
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
    const look = p => p.evaluate(() => ({ newOn: PRACTICE_NEW, trainee: TRAINEE, show: OWN_FIRST_ON || yrCanPrev() || !!document.querySelector('#yrPrevBox'), space: spaceName(),
      vaBar: !!document.querySelector('#viewAsBar'), ovrBtn: !!document.querySelector('#viewAsBar [data-act="vaovr"], #viewAsBar [data-act="vaovron"], #viewAsBar button[data-act^="vaovr"]'), solo: SOLO_ON }));
    const shot = async (p, n) => { if (SHOT) await p.screenshot({ path: `${SHOT}/${n}-${z.w}.png` }); };

    // Gita, an App Developer, in the practice space: what is still in practice shows.
    const gc = await ctxFor('owner'), g = await gc.newPage(); g.errs = []; g.on('pageerror', e => g.errs.push(e.message));
    await g.goto('http://app.test/index.html?practice'); await settle(g); let v = await look(g);
    ck(T + 'App Developer: the practice space has what is still in practice (b724: "See it as 1 January 2027")', v.newOn && v.show && v.space === 'Practice', v);
    // Viewing as the Regional Lead.
    await g.evaluate(() => viewAsStart({ email: 'lead@example.com', label: 'Lalita Lead' })); await g.waitForTimeout(500); await settle(g); v = await look(g); await shot(g, 'viewas');
    ck(T + 'View as: their Training space, nothing still in practice (b724: no "See it as 1 January 2027")', !v.newOn && v.trainee && !v.show && v.space === 'Training', v);
    ck(T + 'View as: the View as bar and its own tools stay', v.vaBar && await g.evaluate(() => VA5_ON && VA_PPL_ON && VA_ARRANGE_ON), v);
    ck(T + 'View as: no Solo copy', !v.solo, v);
    // b721 (Gita, 30 Dec 12:22 PM IST: "waht happened to group versus solo training?"): their Group | Solo switch shows; Solo only says what it is.
    const sg = await g.evaluate(() => { const b = document.querySelector('[data-act="solo-solo"]'), gr = document.querySelector('[data-act="solo-group"]');
      const r = b && b.getBoundingClientRect(); if(b) b.click(); return { has: !!b && !!gr && r.width > 0 && r.right <= innerWidth + 1, groupOn: !!gr && gr.classList.contains('on'), toast: (document.getElementById('toast')||{}).textContent || '', solo: localStorage.getItem('tbs_solo') }; });
    ck(T + 'View as: their Group | Solo switch shows, Group on; Solo says it is their own copy and makes nothing ' + JSON.stringify(sg), sg.has && sg.groupOn && /their own copy/.test(sg.toast) && sg.solo !== '1');
    // b718 (live note #40): recording a training video while viewing as someone (its own window keeps this tab's View as).
    await g.evaluate(() => { sessionStorage.setItem('practice:tbs_recording', '1'); }); await g.reload(); await settle(g); v = await look(g);
    ck(T + 'View as, recording a video: still nothing from practice (b724: no "See it as 1 January 2027")', !v.newOn && !v.show, v);
    ck(T + 'View as: none of the practice-first switches are on', await g.evaluate(() => [OWN_FIRST_ON, EXHIBIT_ON, LYGROSS_ON, yrCanPrev()].every(x => !x)));
    await g.evaluate(() => { sessionStorage.removeItem('practice:tbs_recording'); }); await g.reload(); await settle(g);
    
    await g.evaluate(() => viewAsStart(null)); await g.waitForTimeout(500); await settle(g); v = await look(g);
    ck(T + 'stop viewing: back to the practice space with what is still in practice', v.newOn && v.show && v.space === 'Practice' && !v.vaBar, v);
    ck(T + 'no page errors (App Developer)', !g.errs.length, g.errs);
    await gc.close();

    // A Regional Lead (not an App Developer) opening the practice link for the first time, then again.
    const lc = await ctxFor('lead'), l = await lc.newPage(); l.errs = []; l.on('pageerror', e => l.errs.push(e.message));
    await l.goto('http://app.test/index.html?practice'); await settle(l); v = await look(l); await shot(l, 'lead');
    ck(T + 'not an App Developer, first opening: only what is live (b724: no "See it as 1 January 2027")', !v.newOn && v.trainee && !v.show && v.space === 'Training', v);
    await l.reload(); await settle(l); v = await look(l);
    ck(T + 'not an App Developer: none of the practice-first switches are on', await l.evaluate(() => [OWN_FIRST_ON, EXHIBIT_ON, LYGROSS_ON, yrCanPrev()].every(x => !x)));
    ck(T + 'not an App Developer, next opening: the same, at once', !v.newOn && v.trainee && !v.show, v);
    ck(T + 'no page errors (Regional Lead)', !l.errs.length, l.errs);
    await lc.close();
  }));
  await browser.close();
  t.forEach(([n, ok]) => console.log((ok ? 'PASS ' : 'FAIL ') + n));
  const bad = t.filter(x => !x[1]).length; console.log(bad ? bad + ' FAILED' : 'browser-va717: all ' + t.length + ' passed'); process.exit(bad ? 1 : 0);
})();
