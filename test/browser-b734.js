/* Optional, needs Playwright + Chromium: node test/browser-b734.js
   b734 (Gita's live Build Notes, 31 Dec 2026): App Access tidied (each role one row, its buttons together; bigger ▸ ▾); Current with its
   dollars; "Expenses for 'Waiting to be paid back'" on one line. iPhone SE, Android, iPhone and desktop, in the real page. */
const { chromium } = (()=>{ try{ return require('playwright'); }catch(e){ return require(require('child_process').execSync('npm root -g').toString().trim()+'/playwright'); } })();
const fs = require('fs'), path = require('path'), ROOT = path.join(__dirname, '..'), SHOT = process.env.SHOT || '', mk = require('./years716.js');

const SIZES = [{ tag: 'iPhone SE', w: 320, h: 568, touch: 1 }, { tag: 'Android', w: 360, h: 740, touch: 1 }, { tag: 'iPhone', w: 390, h: 844, touch: 1 }, { tag: 'desktop', w: 1280, h: 850 }];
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

  const fits = (p, sel) => p.evaluate(s => { const vw = document.documentElement.clientWidth, bad = [];
    if (document.documentElement.scrollWidth > vw + 1) bad.push('page ' + document.documentElement.scrollWidth);
    document.querySelectorAll(s).forEach(e => { if (!e.offsetHeight || e.closest('.pp-list')) return; const r = e.getBoundingClientRect(); if (r.right > vw + 1 || r.left < -1) bad.push((e.className || e.id || e.tagName) + ' ' + Math.round(r.left) + '-' + Math.round(r.right)); });
    return bad.slice(0, 6); }, sel);
  await Promise.all(SIZES.map(async z => { const T = z.tag + ': '; let step = 'setup', p;
    try {
      const X = await mk(false), { O, S } = X;
      await O({ action: 'peopleAdd', email: 'two@example.com', name: 'Mukunda Two Roles', role: 'RS', placeId: 'rg_p', season: S.B, practiceOnly: true });
      await O({ action: 'peopleAdd', email: 'two@example.com', name: 'Mukunda Two Roles', role: 'RI', placeId: 'rg_p', season: S.B, practiceOnly: true });
      await X.cost(S.B, 'rg_p', 'Xb733r', 700, '2026-12-28', 'reimburse');
      step = 'open'; p = await open(z, X, '', 'owner');
      // App Access
      await p.evaluate(() => peopleModal()); await p.waitForTimeout(1500);
      const line = p.locator('.ppl-c .cta-line', { hasText: 'Mukunda Two Roles' }).first(); await line.evaluate(e => e.scrollIntoView({ block: 'center' })); await (z.touch ? line.tap() : line.click()); await p.waitForTimeout(500);
      const r = await p.evaluate(() => { const c = [...document.querySelectorAll('.ppl-c')].find(e => /Mukunda Two Roles/.test(e.innerText)); const rows = [...c.querySelectorAll('.ppl-rt')];
        const tw = c.querySelector('.cta-tw'), fs = parseFloat(getComputedStyle(tw).fontSize);
        return { n: rows.length, fs, oneLine: rows.map(x => { const b = [...x.querySelectorAll('.ppl-rt-b .btn')].map(e => Math.round(e.getBoundingClientRect().top)); return new Set(b).size <= 1 && b.length >= 2; }),
          side: rows.map(x => { const l = x.querySelector('.ppl-rt-l').getBoundingClientRect(), b = x.querySelector('.ppl-rt-b').getBoundingClientRect(); return b.left >= l.right - 1 || b.top >= l.bottom - 1; }) }; });
      ck(T + 'App Access: one row for each role, its buttons together on one line', r.n === 2 && r.oneLine.every(Boolean) && r.side.every(Boolean), r);
      ck(T + '…the ▸ ▾ is bigger (15px)', r.fs >= 15, r.fs);
      let f = await fits(p, '.ppl-c, .ppl-c *'); ck(T + '…nothing past the edge', !f.length, f);
      if (process.env.SHOT) await p.screenshot({ path: process.env.SHOT + '/ppl-' + z.w + '.png' });
      await p.keyboard.press('Escape'); await p.evaluate(() => { try { closeModal(); } catch (e) {} });
      // Current with its dollars
      const cu = await p.evaluate(() => finCurUsd({ cur: 'INR', usd: 2497.44, amt: 199755.54 }));
      ck(T + 'Current: "(≈$2,497.44)" after the rupees', /\(≈\$2,497\.44\)/.test(cu), cu);
      // Expenses for 'Waiting to be paid back'
      await p.evaluate(() => finGo('expenses', '')); await p.waitForSelector('#finExS .fx-item', { timeout: 15000 });
      await p.evaluate(() => { const b = document.querySelector('.flt-btn[data-facet="status"], [data-facet="status"]'); if (b) b.click(); }); await p.waitForTimeout(300);
      await p.evaluate(() => { const r = [...document.querySelectorAll('.lf-row, .log-filter label, .log-filter button')].find(e => /Waiting to be paid back/i.test(e.innerText)); if (r) r.click(); }); await p.waitForTimeout(800);
      const tl = await p.evaluate(() => { const e = document.querySelector('.fin-exfor .fin-tl'); return e ? [e.innerText, e.getBoundingClientRect().height] : null; });
      ck(T + 'the box says "Expenses for ‘Waiting to be paid back’"', tl && /^Expenses for ‘Waiting to be paid back’$/i.test(tl[0]), tl);
      f = await fits(p, '.fin-exfor, .fin-exfor *'); ck(T + '…inside the screen', !f.length, f);
      ck(T + 'no page errors', !p.errs.length, p.errs); await p.context().close();
    } catch (e) { ck(T + 'STOPPED at ' + step, false, String(e.message || e).slice(0, 800)); }
  }));
  await browser.close(); console.log = quiet;
  t.forEach(([n, ok]) => console.log((ok ? 'ok   ' : 'FAIL ') + n));
  const bad = t.filter(x => !x[1]).length; console.log(bad ? bad + ' FAILED' : 'browser-b734: all ' + t.length + ' passed'); process.exit(bad ? 1 : 0);
})();
