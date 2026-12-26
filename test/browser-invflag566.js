/* Optional, needs Playwright + Chromium: node test/browser-invflag566.js
   b566 (Gita, 23 Dec 2026: "Inventory manager - shouldn't have the flag option. in reconciliation"): Reconcile for the
   inventory roles has no Flag button, and finishing it leaves someone else's flag as it is; everyone else keeps it. */
const { chromium } = (()=>{ try{ return require('playwright'); }catch(e){ return require(require('child_process').execSync('npm root -g').toString().trim()+'/playwright'); } })();
const fs = require('fs'), path = require('path'), ROOT = path.join(__dirname, '..');
const m = require(ROOT + '/test/mini.js'); m.init();
const st = m.call({ action: 'getState' }).state, SA = st.activeSeason, R = st.regions[0].regionId, B = st.books[0].id;
const A = p => { const r = m.call(Object.assign({ season: SA, by: 'Gita' }, p)); if (!r.ok) throw new Error(p.action + ': ' + r.error); return r; };
A({ action: 'createEvent', eventId: 'ev_k', name: 'Krakow', regionId: R });
A({ action: 'adjustStockBulk', location: 'ev_k', items: [{ bookId: B, delta: 5 }], override: true });
(async () => {
  const browser = await chromium.launch(), t = [];
  for (const z of [{ tag: 'iPhone', w: 390, h: 844 }, { tag: 'Android', w: 360, h: 740 }, { tag: 'desktop', w: 1280, h: 900 }]) for (const inv of [true, false]) for (const flagged of [false, true]) {
    A({ action: 'reconNote', location: 'ev_k', flag: flagged });
    const page = await browser.newPage({ viewport: { width: z.w, height: z.h } }), errors = [], posted = [];
    page.on('pageerror', e => errors.push(e.message)); page.on('dialog', d => d.accept());
    await page.route('**/*', async route => {
      const url = route.request().url(), J = b => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(b) });
      if (url.includes('script.google.com')) { let q = {}; try { q = JSON.parse(route.request().postData() || '{}'); } catch (e) {} posted.push(q);
        const r = m.call(q); if (r.state && inv) { r.state.inventoryOnly = true; r.state.hideMoney = true; r.state.role = 'coordinator'; } return J(r); }
      if (url.startsWith('http://app.test/')) { const rel = new URL(url).pathname.replace(/^\/+/, '') || 'index.html', f = path.join(ROOT, rel === 'config.js' ? 'test/config.test.js' : rel);
        if (fs.existsSync(f) && fs.statSync(f).isFile()) return route.fulfill({ status: 200, body: fs.readFileSync(f), contentType: f.endsWith('.html') ? 'text/html' : f.endsWith('.js') ? 'text/javascript' : undefined });
        return route.fulfill({ status: 404, body: '' }); }
      return route.fulfill({ status: 204, body: '' }); });
    const n = `${z.tag}, ${inv ? 'inventory' : 'others'}, ${flagged ? 'flagged' : 'not flagged'}: `;
    await page.goto('http://app.test/index.html'); await page.waitForTimeout(1500); await page.evaluate(() => { RCFLOW_ON = false; });   // b605: the older Reconcile screens
    await page.evaluate(() => { goTo('event', 'ev_k'); reconModal('ev_k'); document.querySelectorAll('#modal .rc-in').forEach(i => { i.value = '5'; i.dispatchEvent(new Event('input', { bubbles: true })); }); });
    await page.waitForTimeout(200);
    for (let i = 0; i < 5 && await page.locator('#rcNext').isVisible(); i++) { await page.click('#rcNext'); await page.waitForTimeout(120); }
    const v = await page.evaluate(() => ({ inv: invOnly(), last: !!document.querySelector('#rcSave').offsetParent, btn: !!document.querySelector('#rcFlag'), says: /Flagged/.test(document.querySelector('#modal').innerText),
      out: [...document.querySelectorAll('#modal *')].filter(e => { const r = e.getBoundingClientRect(); return r.width && r.right > innerWidth + 1; }).length }));
    t.push([n + 'last page, ' + (inv ? 'no Flag button' : 'Flag button there') + (flagged ? ', still says Flagged' : '') + ' ' + JSON.stringify(v), v.last && v.inv === inv && v.btn === !inv && v.says === flagged && !v.out]);
    const save = await page.locator('#rcSave').isVisible(); await page.click('#rcSave'); await page.waitForTimeout(900);
    const row = A({ action: 'getState' }).state.recon.find(r => r.location === 'ev_k' && r.kind === 'note');
    t.push([n + 'Save works and the flag is unchanged', save && posted.some(p => p.action === 'closeCount') && !posted.some(p => p.action === 'reconNote' && p.flag !== undefined) && (row.answer === 'flagged') === flagged && !errors.length]);
    if (errors.length) console.log(errors);
    await page.close();
  }
  await browser.close(); t.forEach(([n, ok]) => console.log((ok ? 'PASS ' : 'FAIL ') + n));
  const bad = t.filter(x => !x[1]).length; console.log(bad ? bad + ' failed' : 'all ' + t.length + ' passed'); process.exitCode = bad ? 1 : 0;
})().catch(e => { console.error('STOPPED', e); process.exit(1); });
