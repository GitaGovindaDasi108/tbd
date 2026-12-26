/* Optional, needs Playwright + Chromium: node test/browser-phones611.js
   b611 (Gita, 26 Dec 2026: "go through all phones and make sure you can see things … when you scroll you can't actually see
   anything because the titles are so wide"): on phone sizes the names that stay in view leave most of a payment table to its
   figures, and the windows that had names squeezed or covered show them whole. The real server code, in practice and live. */
const { chromium } = (()=>{ try{ return require('playwright'); }catch(e){ return require(require('child_process').execSync('npm root -g').toString().trim()+'/playwright'); } })();
const fs = require('fs'), path = require('path'), ROOT = path.join(__dirname, '..'), API = 'https://script.google.com/x/exec', SHOT = process.env.SHOT || '';
require('child_process').execFileSync(process.execPath, [path.join(ROOT, 'server', 'build.cjs')], { stdio: 'ignore' });
const t = [], ck = (n, ok, x) => t.push([n + (ok ? '' : ' ' + JSON.stringify(x === undefined ? '' : x)), !!ok]);
const LONG = 'MISSED GPAY (For Reconciliation Only)', TYPES = ['Cash', 'Lakshmi Devi Gpay', 'Barcelona Temple Books', LONG, 'Zelle'];
async function setup(practice) {
  const { DatabaseSync } = require('node:sqlite'), db = new DatabaseSync(':memory:');
  const sql = (s, ...p) => { const st = db.prepare(s); return /^\s*select/i.test(s) ? st.all(...p) : (st.run(...p), []); };
  const { makeServer } = await import(path.join(ROOT, 'server', 'src', 'core.js'));
  const srv = makeServer({ exec: sql, timeZone: 'UTC', practice, fetchImpl: async () => { throw new Error('offline'); }, googleClientId: 'c', adminEmails: 'owner@example.com' });
  sql('INSERT INTO session (token, email, exp, made) VALUES (?, ?, ?, ?)', 'owner', 'owner@example.com', Date.now() + 864e5, Date.now());
  const as = p => srv.request({ postData: { contents: JSON.stringify(Object.assign({}, p, { s: 'owner' })) } });
  const O = async p => { const r = JSON.parse(await as(Object.assign({ season: SA }, p))); if (!r.ok) throw new Error(p.action + ': ' + r.error); return r; };
  let SA; const st = (await O({ action: 'getState' })).state; SA = st.activeSeason; const B = st.books[0].id, CUR = ['INR', 'EUR', 'GBP', 'PLN', 'VND', 'USD'];
  await O({ action: 'createRegion', regionId: 'rg_it', whLoc: 'wh_it', name: 'Rishikesh Kirtan Festival', currencies: CUR.join(',') });
  await O({ action: 'createEvent', eventId: 'ev_k', name: 'Kirtan Mela - Saturday', regionId: 'rg_it' });
  for (const l of ['wh_it', 'ev_k']) await O({ action: 'adjustStockBulk', location: l, items: [{ bookId: B, delta: 500 }], override: true });
  let n = 0; for (const type of TYPES) for (const cur of CUR) await O({ action: 'sell', saleId: 'S' + (++n), location: 'ev_k', bookId: B, legs: [{ type, cur, amt: cur === 'VND' ? 12345678 : 1234567.5 }], soldBy: 'owner' });
  return { as };
}
(async () => {
  const browser = await chromium.launch(), S = { practice: await setup(true), live: await setup(false) };
  const run = async (which, z) => {
    const n = which + ' ' + z.tag + ': ', page = await browser.newPage({ viewport: { width: z.w, height: z.h }, hasTouch: z.w < 700, isMobile: z.w < 700 }), errs = []; page.on('pageerror', e => errs.push(e.message));
    await page.addInitScript(() => { localStorage.setItem('tbs_session', 'owner'); localStorage.setItem('practice:tbs_session', 'owner'); });
    await page.route('**/*', async route => { const url = route.request().url();
      if (url.startsWith(API)) { let p = {}; try { p = JSON.parse(route.request().postData() || '{}'); } catch (e) {} return route.fulfill({ status: 200, contentType: 'application/json', body: await S[which].as(p) }); }
      if (url.startsWith('http://app.test/')) { const rel = new URL(url).pathname.replace(/^\/+/, '') || 'index.html', f = path.join(ROOT, rel);
        if (rel === 'config.js') return route.fulfill({ status: 200, contentType: 'text/javascript', body: `window.TBS_CONFIG = { APPS_SCRIPT_URL: '${API}', PRACTICE_URL: '${API}', GOOGLE_CLIENT_ID: 'c', POLL_SECONDS: 3600, LIVE_URL: '' };` });
        if (fs.existsSync(f) && fs.statSync(f).isFile()) return route.fulfill({ status: 200, body: fs.readFileSync(f), contentType: f.endsWith('.html') ? 'text/html' : f.endsWith('.js') ? 'text/javascript' : undefined });
        return route.fulfill({ status: 404, body: '' }); }
      return route.fulfill({ status: 204, body: '' }); });
    await page.goto('http://app.test/index.html' + (which === 'practice' ? '?practice' : ''));
    await page.waitForFunction(() => typeof STATE !== 'undefined' && STATE && STATE.events && ME, null, { timeout: 20000 });
    for (const [lvl, id, box] of [['season', '', '#seasonPayBody'], ['region', 'rg_it', '#payBody'], ['event', 'ev_k', '#payBody']]) {
      await page.evaluate(([l, i]) => { closeModal(); goTo(l, i); document.querySelectorAll('.folded').forEach(e => e.classList.remove('folded')); }, [lvl, id]); await page.waitForTimeout(250);
      await page.evaluate(b => document.querySelectorAll(b + ' [data-act="paytoggle"].ptg-first').forEach(e => e.click()), box); await page.waitForTimeout(150);
      const r = await page.evaluate(b => { const s = document.querySelector(b + ' .ptg-scroll'); s.scrollLeft = 150; const nm = [...s.querySelectorAll('.ptg-first')].filter(e => e.offsetParent);
        return { box: s.clientWidth, all: s.scrollWidth, name: Math.max(...nm.map(e => e.offsetWidth)), left: Math.round(nm[0].getBoundingClientRect().left - s.getBoundingClientRect().left),
          cut: nm.filter(e => e.scrollWidth > e.clientWidth + 1 || [...e.querySelectorAll('.ptg-label')].some(l => l.scrollWidth > l.clientWidth + 1)).map(e => e.textContent.trim()) }; }, box);
      if (SHOT) await page.locator(box).screenshot({ path: `${SHOT}/${which}-${z.tag}-${lvl}.png` });
      ck(n + lvl + ' payments scroll with the names kept in view', r.all > r.box && r.left === 0, r);
      ck(n + lvl + ' the names take at most 40% of it', r.name <= Math.ceil(r.box * 0.4) + 1, r); ck(n + lvl + ' no name is cut off', !r.cut.length, r.cut);
    }
    await page.evaluate(() => goTo('region', 'rg_it')); await page.waitForTimeout(200);
    for (const [name, code, sel] of [['Payments taken', 'payTypesModal()', '.pt-row .pt-lbl > span'], ['Titles & Sections', 'titlesModal()', '.ts-name'], ['Payment Accounts', 'payAcctModal()', '.pa-name'], ['Transfer log', 'transferLogModal()', '.tl-w'], ['Arrange Boxes', 'boxArrangeModal()', '.ba-nm']]) {
      await page.evaluate(c => { (0, eval)(c); }, code); await page.waitForTimeout(350);
      const r = await page.evaluate(sel => { const m = document.querySelector('#modal'), b = m.querySelector('.m-body'), names = [...m.querySelectorAll(sel)].filter(e => e.offsetParent);
        const hit = (a, c) => Math.min(a.right, c.right) - Math.max(a.left, c.left) > 1 && Math.min(a.bottom, c.bottom) - Math.max(a.top, c.top) > 1;
        return { n: names.length, wide: b.scrollWidth - b.clientWidth, bad: names.filter(e => { const q = e.getBoundingClientRect(), row = e.closest('.pt-row,.ts-row,.pa-row,.tl-row,.ba-row');
          return q.width < 40 && e.textContent.trim().length > 5 || e.scrollWidth > e.clientWidth + 1 && getComputedStyle(e).display !== 'inline' || [...row.querySelectorAll('button,input')].some(x => x.offsetParent && !e.contains(x) && hit(q, x.getBoundingClientRect())); }).map(e => e.textContent.trim()) }; }, sel);
      if (SHOT) await page.screenshot({ path: `${SHOT}/${which}-${z.tag}-${name.replace(/\W+/g, '-')}.png` });
      ck(n + name + ': every name whole, nothing over it, nothing off the edge', (r.n || /log/.test(name)) && r.wide <= 1 && !r.bad.length, r);
      await page.evaluate(() => closeModal());
    }
    ck(n + 'the page is no wider than the screen', await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)); ck(n + 'no page errors', !errs.length, errs);
    await page.close();
  };
  await Promise.all([['practice', { tag: 'iPhone', w: 390, h: 844 }], ['practice', { tag: 'Android', w: 360, h: 740 }], ['practice', { tag: 'iPhone SE', w: 320, h: 568 }], ['live', { tag: 'Android', w: 360, h: 740 }]].map(a => run(...a)));
  await browser.close(); let f = 0; t.forEach(([x, ok]) => { if (!ok) f++; console.log((ok ? '  ok  ' : '  FAIL ') + x); });
  console.log(f ? f + ' FAILED' : 'ALL PASS'); process.exit(f ? 1 : 0);
})().catch(e => { console.error('STOPPED', e); process.exit(1); });
