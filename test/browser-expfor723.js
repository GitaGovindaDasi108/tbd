/* Optional, needs Playwright + Chromium: node test/browser-expfor723.js   (SHOT=dir keeps screenshots)
   b723 (Gita's practice Build Note, 30 Dec 2026: "When I filter expenses, there should be information about the total expenses within that
   filter that come up in the top bar. So now, two boxes up there, Total Expenses (showig what it shows now), and then "Expenses For" and then
   have a title based on the filter. (Date Range, Payment Type, Type of Expense, etc.)"). Harness from browser-expfrom722.js. */
const { chromium } = (()=>{ try{ return require('playwright'); }catch(e){ return require(require('child_process').execSync('npm root -g').toString().trim()+'/playwright'); } })();
const fs = require('fs'), path = require('path'), ROOT = path.join(__dirname, '..'), SHOT = process.env.SHOT || '', mk = require('./years716.js');
const SIZES = [{ tag: 'iPhone SE', w: 320, h: 568, touch: 1 }, { tag: 'Android', w: 360, h: 740, touch: 1 }, { tag: 'iPhone', w: 390, h: 844, touch: 1 }, { tag: 'desktop', w: 1280, h: 850 }];
const D = [['Bangalore', 10659], ['Hyderabad', 11407], ['Pune', 5808], ['Surat', 7040], ['Mumbai', 9504], ['Ahmedabad', 4928]];
(async () => {
  const quiet = console.log, t = [], ck = (n, ok, why) => t.push([n + (ok || why === undefined ? '' : ' ' + JSON.stringify(why)), !!ok]);
  console.log = () => {};
  const browser = await chromium.launch();
  const open = async (z, X, q, who) => {
    const page = await (await browser.newContext({ viewport: { width: z.w, height: z.h }, hasTouch: !!z.touch, isMobile: !!z.touch, deviceScaleFactor: SHOT ? 2 : 1 })).newPage(); page.errs = [];
    page.on('pageerror', e => page.errs.push(e.message)); page.on('dialog', d => d.accept());
    await X.as(who, { action: 'me' });
    await page.addInitScript(s => { localStorage.setItem('tbs_session', s); localStorage.setItem('practice:tbs_session', s); }, 'T-' + who);
    await page.route('**/*', async route => { const u = route.request().url();
      if (u.startsWith('http://api.test/')) return route.fulfill({ status: 200, contentType: 'application/json', body: await X.srv.request({ postData: { contents: route.request().postData() || '{}' } }) });
      if (u.startsWith('http://app.test/')) { const rel = new URL(u).pathname.replace(/^\/+/, '') || 'index.html';
        if (rel === 'config.js') return route.fulfill({ status: 200, contentType: 'text/javascript', body: `window.TBS_CONFIG = { APPS_SCRIPT_URL: 'http://api.test/', PRACTICE_URL: 'http://api.test/', GOOGLE_CLIENT_ID: 'c', POLL_SECONDS: 3600, LIVE_URL: '' };` });
        const f = path.join(ROOT, rel); if (fs.existsSync(f) && fs.statSync(f).isFile()) return route.fulfill({ status: 200, body: fs.readFileSync(f), contentType: f.endsWith('.html') ? 'text/html' : 'text/javascript' }); }
      return route.fulfill({ status: 204, body: '' }); });
    await page.goto('http://app.test/index.html' + q); await page.waitForFunction(() => typeof ME !== 'undefined' && !!ME, null, { timeout: 30000 }); await page.waitForTimeout(1500);
    page.tap2 = async l => { l = typeof l === 'string' ? page.locator(l).first() : l; await l.evaluate(e => e.scrollIntoView({ block: 'center' })); await page.waitForTimeout(60); await (z.touch ? l.tap() : l.click()); await page.waitForTimeout(450); };
    return page; };
  const fits = p => p.evaluate(() => { const vw = document.documentElement.clientWidth, bad = [];
    if (document.documentElement.scrollWidth > vw + 1) bad.push('page ' + document.documentElement.scrollWidth);
    document.querySelectorAll('#finExS .fin-tile, #finExS .fx-item, #finExS .fx-item *, .src-bar, .src-bar *, .fin-flt *, #modal .exp-form *, #xfShip *').forEach(e => { if (!e.offsetHeight || e.closest('.pp-list,.log-filter') || e.hidden) return; const r = e.getBoundingClientRect();
      if (r.right > vw + 1 || r.left < -1) bad.push((e.className || e.id || e.tagName) + ' ' + Math.round(r.left) + '-' + Math.round(r.right)); });
    document.querySelectorAll('#finExS .fx-item').forEach(e => { const k = e.querySelector('.fx-ck input'), g = e.querySelector('.src-tag'), b = e.getBoundingClientRect(); [k, g].forEach(q => { if (!q) return; const r = q.getBoundingClientRect(), h = e.querySelector('.fx-w').getBoundingClientRect(); if (r.top < b.top || r.bottom > b.bottom || r.right > h.right + 1 || r.width < 16) bad.push('tick or tag cut'); }); });
    document.querySelectorAll('#finExS .fin-tile, .src-bar, .src-bar .btn, .src-tag').forEach(e => { if (e.offsetHeight && e.scrollWidth > e.clientWidth + 1) bad.push('cut ' + e.innerText.slice(0, 40)); });
    return bad.slice(0, 6); });
  await Promise.all(SIZES.map(async z => { const T = z.tag + ': '; let step = 'setup', p;
    try {
      const X = await mk(true), { O, S } = X, shot = async n => { if (SHOT) await p.screenshot({ path: `${SHOT}/${n}-${z.w}.png` }); };
      let i = 0; for (const [n, a] of D) { const id = 'Xs723' + 'abcdef'[i++]; await X.cost(S.B, 'rg_p', id, a, i < 4 ? '2026-12-20' : '2026-12-27', undefined); }
      await X.cost(S.B, 'rg_p', 'Xs723z', 850, '2026-12-28'); await X.cost(S.B, 'rg_p', 'Xs723y', 700, '2026-12-28', 'reimburse');
      step = 'open'; p = await open(z, X, '?practice', 'owner'); await p.evaluate(() => finGo('expenses', '')); await p.waitForSelector('#finExS .fx-item', { timeout: 15000 }); await p.waitForTimeout(800);
      const tiles = () => p.evaluate(() => [...document.querySelectorAll('#finExS .fin-tile')].map(e => e.innerText.replace(/\s+/g, ' ').trim()));
      const listed = () => p.evaluate(() => { const T = finExpTotals(finExpShown()); return T.current; });
      let tl = await tiles(); ck(T + 'no filter: Total Expenses alone, as before', tl.length === 1 && !/Expenses For/i.test(tl[0]), tl);
      const total = await p.evaluate(() => document.querySelector('#finExS .fin-exp .fin-tv').textContent);
      step = 'date'; await p.evaluate(() => { const e = document.querySelector('[data-ff="from"]'); e.value = '2026-12-25'; e.dispatchEvent(new Event('change', { bubbles: true })); }); await p.waitForTimeout(500);
      tl = await tiles(); const want = await p.evaluate(n => finUsd(n), await listed());
      ck(T + 'a date filter: a second box "Expenses For" From 25 Dec 2026, adding up the expenses listed ' + JSON.stringify([tl, want]), tl.length === 2 && /^Expenses for/i.test(tl[1]) && tl[1].includes(want) && /From 25 Dec 2026/.test(tl[1]) && tl[0].includes(total));
      step = 'to'; await p.evaluate(() => { const e = document.querySelector('[data-ff="to"]'); e.value = '2026-12-27'; e.dispatchEvent(new Event('change', { bubbles: true })); }); await p.waitForTimeout(500);
      tl = await tiles(); ck(T + 'a date range reads "25 Dec 2026 – 27 Dec 2026" ' + JSON.stringify(tl[1]), /25 Dec 2026 – 27 Dec 2026/.test(tl[1] || '') && (tl[1] || '').includes(await p.evaluate(n => finUsd(n), await listed())));
      step = 'type'; const ty = await p.evaluate(() => { document.querySelector('[data-act="finexflt"][data-f="type"]').click(); const c = document.querySelector('[data-xf="type"]'); c.click(); return c.value; }); await p.waitForTimeout(400);
      await p.evaluate(() => { const o = document.querySelector('[data-xpanel="type"]'); if (o && !o.hidden) document.querySelector('[data-act="finexflt"][data-f="type"]').click(); }); await p.waitForTimeout(200);
      tl = await tiles(); ck(T + 'a type too: the title adds it (' + ty + ') ' + JSON.stringify(tl[1]), (tl[1] || '').includes(ty) && / · /.test(tl[1] || ''));
      await shot('expfor'); const f = await fits(p); ck(T + 'nothing cut or past the edge', !f.length, f);
      const side = await p.evaluate(() => { const t = [...document.querySelectorAll('#finExS .fin-tile')].map(e => e.getBoundingClientRect()); return t.length === 2 && !(t[0].left < t[1].right - 1 && t[1].left < t[0].right - 1 && t[0].top < t[1].bottom - 1 && t[1].top < t[0].bottom - 1); });
      ck(T + 'the two boxes do not lie over each other', side);
      step = 'clear'; await p.evaluate(() => { FIN.f.from = ''; FIN.f.to = ''; FIN.ex.types.clear(); finExpensesRender(); }); await p.waitForTimeout(300);
      tl = await tiles(); ck(T + 'filters cleared: the second box goes', tl.length === 1, tl);
      ck(T + 'no page errors', !p.errs.length, p.errs); await p.context().close();
    } catch (e) { ck(T + 'STOPPED at ' + step, false, [String(e.message).slice(0, 500), p && p.errs]); } }));
  await browser.close(); console.log = quiet; let bad = 0; t.forEach(([n, ok]) => { if (!ok) bad++; console.log((ok ? 'ok   ' : 'FAIL ') + n); });
  console.log(bad ? bad + ' failed' : 'browser-expfor723: all ' + t.length + ' passed'); process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
