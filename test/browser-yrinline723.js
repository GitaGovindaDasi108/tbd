/* Optional, needs Playwright + Chromium: node test/browser-yrinline723.js   (SHOT=dir keeps screenshots)
   b723 (Gita's practice Build Note, 30 Dec 2026, of the year "Show" box: "I don't like th eplacement on this. Can it be inline with
   the location navigation and the search field?"): Show sits in the toolbar row, beside the search, at every level; on a phone
   Show shares the search's line. Nothing overlaps or runs off the screen. Below: the b717 notes this harness came from.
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
    const look = p => p.evaluate(() => ({ newOn: PRACTICE_NEW, trainee: TRAINEE, show: !!document.querySelector('#yrBar:not([hidden]) #yrShow'), space: spaceName(),
      vaBar: !!document.querySelector('#viewAsBar'), ovrBtn: !!document.querySelector('#viewAsBar [data-act="vaovr"], #viewAsBar [data-act="vaovron"], #viewAsBar button[data-act^="vaovr"]'), solo: SOLO_ON }));
    const shot = async (p, n) => { if (SHOT) await p.screenshot({ path: `${SHOT}/${n}-${z.w}.png` }); };

    const gc = await ctxFor('owner'), g = await gc.newPage(); g.errs = []; g.on('pageerror', e => g.errs.push(e.message));
    await g.goto('http://app.test/index.html?practice'); await settle(g);
    for (const [lvl, id] of [['hq', ''], ['region', 'rg_v'], ['event', 'ev_y']]) {
      if (lvl !== 'hq') { await g.evaluate(([l, i]) => goTo(l, i), [lvl, id]); await g.waitForTimeout(900); }
      const r = await g.evaluate(() => { const b = document.getElementById('yrBar'), s = document.getElementById('gSearch'), tb = s.parentElement; try{ closeModal(); }catch(e){}
        const R = e => e && !e.hidden ? e.getBoundingClientRect() : null, rb = R(b), rs = R(s);
        const kids = [...tb.children].filter(e => !e.hidden && e.getBoundingClientRect().width).map(e => e.getBoundingClientRect());
        const tabs = document.getElementById('locTabs'), tr = tabs.getBoundingClientRect(), cut = tabs.scrollWidth > tabs.clientWidth + 1 || tr.right > innerWidth + 1;
        const hit = kids.some((a, i) => kids.some((c, j) => j > i && a.left < c.right - 1 && c.left < a.right - 1 && a.top < c.bottom - 1 && c.top < a.bottom - 1));
        return { inBar: !!b && b.parentElement === tb, shown: !!rb, same: rb && rs ? Math.abs((rb.top + rb.bottom) / 2 - (rs.top + rs.bottom) / 2) < 6 : null,
          off: rb ? rb.right > innerWidth + 1 || rb.left < -1 : false, hit, cut, w: rb ? Math.round(rb.width) : 0 }; });
      ck(T + lvl + ': Show is in the toolbar row, on the search\'s line, overlapping nothing ' + JSON.stringify(r), r.inBar && r.shown && r.same !== false && !r.off && !r.hit && !r.cut);
      await g.evaluate(() => { try{ closeModal(); }catch(e){} }); await shot(g, 'yr-' + lvl);
    }
    ck(T + 'no page errors ' + g.errs.join(' | '), !g.errs.length);
    await gc.close();
  }));
  await browser.close(); t.forEach(([n, ok]) => console.log((ok ? 'PASS ' : 'FAIL ') + n));
  const f = t.filter(x => !x[1]).length; console.log(f ? f + ' FAILED' : 'browser-yrinline723: all ' + t.length + ' passed'); process.exit(f ? 1 : 0);
})().catch(e => { console.error('STOPPED', e); process.exit(1); });
