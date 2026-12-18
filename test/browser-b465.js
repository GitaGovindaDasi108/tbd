/* Optional, needs Playwright + Chromium: node test/browser-b465.js
   b465 (Gita, 18 Dec evening): Logistics is a limited everywhere role. Every season, region, event and
   Global Level (Delhi) open; no money, no sales, nothing to sell. */
const { chromium } = (()=>{ try{ return require('playwright'); }catch(e){ return require(require('child_process').execSync('npm root -g').toString().trim()+'/playwright'); } })();
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..');
const m = require(ROOT + '/test/mini.js');
m.init();
const st = m.call({ action: 'getState' }).state, R = st.regions[0].regionId, WH = st.regions[0].whLoc;
const books = st.books.filter(b => !b.partnerId);
m.call({ action: 'createEvent', eventId: 'ev_k', name: 'Krakow', regionId: R, by: 'Gita' });
m.call({ action: 'adjustStockBulk', location: 'ev_k', items: [{ bookId: books[0].id, delta: 5 }], override: true });
m.call({ action: 'sell', saleId: 'x1', location: 'ev_k', bookId: books[0].id, legs: [{ type: 'Cash', cur: 'PLN', amt: 30 }], override: true });
const LG = p => { m.ev('setTrustedWho_({role:"admin",inventory:true,logistics:true,name:"Madhu",email:"lg@example.com",grant:"LL"})'); return m.call(p); };
const SHOT = process.env.SHOT || '/tmp';
(async () => {
  const browser = await chromium.launch();
  const t = [];
  for (const vp of [{ width: 1150, height: 900, tag: '1150' }, { width: 390, height: 844, tag: '390' }]) {
    const page = await browser.newPage({ viewport: { width: vp.width, height: vp.height } });
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    await page.route('**/*', async route => {
      const url = route.request().url();
      if (url.includes('script.google.com')) { let p = {}; try { p = JSON.parse(route.request().postData() || '{}'); } catch (e) {}
        if (p.action === 'notices') return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ ok: true, result: { items: [], mine: [], lowOff: [] } }) });
        return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(LG(p)) }); }
      if (url.startsWith('http://app.test/')) { const rel = new URL(url).pathname.replace(/^\/+/, '') || 'index.html';
        if (rel === 'config.js') return route.fulfill({ status: 200, contentType: 'text/javascript', body: fs.readFileSync(path.join(__dirname, 'config.test.js'), 'utf8').replace('CLASSIC_ADMIN: true', 'CLASSIC_ADMIN: false, PRACTICE_URL: "https://script.google.com/macros/s/TEST/exec"') });
        const f = path.join(ROOT, rel); if (fs.existsSync(f) && fs.statSync(f).isFile()) return route.fulfill({ status: 200, body: fs.readFileSync(f), contentType: f.endsWith('.html') ? 'text/html' : f.endsWith('.js') ? 'text/javascript' : undefined });
        return route.fulfill({ status: 404, body: '' }); }
      return route.fulfill({ status: 204, body: '' });
    });
    await page.goto('http://app.test/index.html?practice'); await page.waitForTimeout(2500);
    await page.evaluate(() => { ME = { email: 'lg@example.com', name: 'Madhu', prefs: {}, universal: false, grants: [{ id: 'g1', role: 'LL', placeId: '' }] };
      SESSION.set('test-session'); renderAll(); try{ closeSideNav && closeSideNav(); }catch(e){} });
    await page.waitForTimeout(1200);
    if (await page.evaluate(() => STATE.activeSeason === HQ_ID)) { await page.evaluate(s => switchSeason(s), st.activeSeason); await page.waitForTimeout(1500); }
    const vis = () => page.evaluate(() => [...document.querySelectorAll('section.panel, #totals')].filter(e => e.offsetParent && e.getBoundingClientRect().height > 0).map(e => (e.querySelector('h2') || e).innerText.replace(/\s+/g, ' ').trim()));
    const money = /Collections|Sales Log|Sales by|Payment|Distribution by Title|Net Sales|Cash Handed|sold/i;
    const over = () => page.evaluate(() => [...document.querySelectorAll('main *, .wrap *')].filter(el => { const r = el.getBoundingClientRect(); return r.width && r.right > innerWidth + 1 && getComputedStyle(el).position !== 'fixed'; }).length);
    const check = async (name, want) => { const v = await vis();
      t.push([vp.tag + ': ' + name + ' shows no money or sales (' + v.filter(x => money.test(x)).join(' / ') + ')', !v.some(x => money.test(x))]);
      t.push([vp.tag + ': ' + name + ' shows ' + want, v.some(x => new RegExp(want).test(x))]);
      t.push([vp.tag + ': ' + name + ' nothing overflows', (await over()) === 0]); };
    await check('season', 'Warehouse Overview');
    await page.screenshot({ path: SHOT + '/tbs-b465-season-' + vp.tag + '.png' });
    await page.evaluate(r => goTo('region', r), R); await page.waitForTimeout(800);
    await check('region', 'Inventory');
    await page.screenshot({ path: SHOT + '/tbs-b465-region-' + vp.tag + '.png' });
    await page.evaluate(() => goTo('event', 'ev_k')); await page.waitForTimeout(800);
    await check('event', 'Inventory');
    await page.screenshot({ path: SHOT + '/tbs-b465-event-' + vp.tag + '.png' });
    t.push([vp.tag + ': no Sell or Pre-order buttons', await page.evaluate(() => document.querySelectorAll('.book').length > 0 && ![...document.querySelectorAll('[data-act="sell"],[data-act="preorder"],.qr-btn,.don-card,.multi-btn')].some(b => b.offsetParent && b.getBoundingClientRect().height))]);
    await page.evaluate(() => switchSeason(HQ_ID)); await page.waitForFunction(() => STATE.activeSeason === HQ_ID, null, { timeout: 8000 }).catch(() => {}); await page.waitForTimeout(800);
    t.push([vp.tag + ': Global Level opens (' + await page.evaluate(() => STATE.activeSeason + ' ' + CUR_LEVEL) + ')', await page.evaluate(() => STATE.activeSeason === HQ_ID)]);
    await check('Global Level', 'Delhi Warehouse|Warehouse Overview');
    await page.screenshot({ path: SHOT + '/tbs-b465-hq-' + vp.tag + '.png' });
    t.push([vp.tag + ': no page errors (' + errors.slice(0, 2).join(' | ') + ')', !errors.length]);
    await page.close();
  }
  await browser.close();
  const bad = t.filter(x => !x[1]);
  t.forEach(x => console.log((x[1] ? '  ✓ ' : '  ✗ ') + x[0]));
  console.log(bad.length ? bad.length + ' FAILED' : 'browser-b465: all ' + t.length + ' passed');
  process.exit(bad.length ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
