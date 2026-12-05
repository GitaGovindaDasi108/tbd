/* Optional, needs Playwright + Chromium: node test/browser-b347.js
   b347 (practice): ↶ undo and ↷ redo arrows at the top of every page. */
const { chromium } = (()=>{ try{ return require('playwright'); }catch(e){ return require(require('child_process').execSync('npm root -g').toString().trim()+'/playwright'); } })();
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..');
const m = require(ROOT + '/test/mini.js');
m.init();
// The harness's ids repeat every 26; real ones never do, and undo/redo finds rows by id.
global.Utilities.getUuid = () => Math.random().toString(36).slice(2, 10) + Math.random().toString(36).slice(2, 10) + '-0000-0000';
const st = m.call({ action: 'getState' }).state, SA = st.activeSeason;
const c = (p, season) => { const r = m.call(Object.assign({ season: season || SA, by: 'main app' }, p)); if (!r.ok) throw new Error(p.action + ': ' + r.error); return r; };
const WH = st.regions[0].whLoc;
const B = st.books.find(b => !b.partnerId).id;
c({ action: 'adjustStockBulk', location: WH, items: [{ bookId: B, delta: 10 }], override: true });
const SHOT = process.env.SHOT || '/tmp';
(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1150, height: 900 } });
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('dialog', d => d.accept());
  const ROUTE = async route => {
    const url = route.request().url();
    if (url.includes('script.google.com')) {
      let p = {}; try { p = JSON.parse(route.request().postData() || '{}'); } catch (e) {}
      return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(m.call(p)) });
    }
    if (url.startsWith('http://app.test/')) {
      const rel = new URL(url).pathname.replace(/^\/+/, '') || 'index.html';
      if (rel === 'config.js') return route.fulfill({ status: 200, contentType: 'text/javascript',
        body: fs.readFileSync(path.join(__dirname, 'config.test.js'), 'utf8').replace('CLASSIC_ADMIN: true', 'CLASSIC_ADMIN: false, PRACTICE_URL: "https://script.google.com/macros/s/TEST/exec"') });
      const f = path.join(ROOT, rel);
      if (fs.existsSync(f) && fs.statSync(f).isFile())
        return route.fulfill({ status: 200, body: fs.readFileSync(f),
          contentType: f.endsWith('.html') ? 'text/html' : f.endsWith('.js') ? 'text/javascript' : undefined });
      return route.fulfill({ status: 404, body: '' });
    }
    return route.fulfill({ status: 204, body: '' });
  };
  await page.route('**/*', ROUTE);
  const t = [];
  const overflow = (pg) => pg.evaluate(() => [...document.querySelectorAll('.util-bar, .util-bar *')]
    .filter(el => { const r = el.getBoundingClientRect(); return r.width && (r.right > innerWidth + 1 || r.left < -1); })
    .map(el => el.id || String(el.className)).slice(0, 5));
  const qty = (loc, b) => ((m.call({ action: 'getState', season: SA }).state.inventory || []).find(i => i.location === loc && i.bookId === b) || {}).qty || 0;
  try {
    await page.goto('http://app.test/index.html?practice'); await page.waitForTimeout(2500);
    const vis = await page.evaluate(() => ['undoBtn', 'redoBtn'].map(id => { const b = document.getElementById(id); return b && getComputedStyle(b).display !== 'none' && b.getBoundingClientRect().width > 0; }));
    t.push(['practice: ↶ and ↷ are in the top bar (' + vis + ')', vis[0] && vis[1]]);
    // A sale recorded on the page, then taken back with ↶.
    const before = qty(WH, B);
    await page.evaluate(([wh, b]) => { goTo('region', STATE.regions[0].regionId); }, [WH, B]); await page.waitForTimeout(500);
    c({ action: 'sell', saleId: 'ur1', location: WH, bookId: B, legs: [{ type: 'Cash', cur: 'PLN', amt: 40 }], name: 'Lalita' });
    await page.evaluate(() => pull()); await page.waitForTimeout(600);
    t.push(['the sale is there', qty(WH, B) === before - 1 && await page.evaluate(() => STATE.sales.some(s => s.saleId === 'ur1'))]);
    await page.click('#undoBtn'); await page.waitForTimeout(1500);
    const toast1 = await page.textContent('#toast');
    t.push(['↶ takes the sale back (' + toast1.trim() + ')', /Undone: Recorded a sale/.test(toast1) && qty(WH, B) === before
      && !(await page.evaluate(() => STATE.sales.some(s => s.saleId === 'ur1')))]);
    await page.click('#redoBtn'); await page.waitForTimeout(1500);
    const toast2 = await page.textContent('#toast');
    t.push(['↷ brings it back (' + toast2.trim() + ')', /Redone: Recorded a sale/.test(toast2) && qty(WH, B) === before - 1
      && await page.evaluate(() => STATE.sales.some(s => s.saleId === 'ur1'))]);
    await page.waitForTimeout(3500);
    await page.click('#redoBtn'); await page.waitForTimeout(1200);
    const toast3 = await page.textContent('#toast');
    t.push(['↷ again: nothing to redo (' + toast3.trim() + ')', /Nothing to redo/.test(toast3)]);
    // Gita's own example: an edited sale.
    c({ action: 'editSale', saleId: 'ur1', type: 'SALE', location: WH, bookId: B, legs: [{ type: 'Cash', cur: 'PLN', amt: 55 }], name: 'Lalita' });
    await page.waitForTimeout(3500);
    await page.click('#undoBtn'); await page.waitForTimeout(1500);
    const amt = await page.evaluate(() => Number((STATE.sales.find(s => s.saleId === 'ur1') || {}).p1amt));
    t.push(['↶ undoes an edited sale (' + amt + ')', amt === 40]);
    const o1 = await overflow(page);
    t.push(['top bar fits on desktop (' + o1.join(', ') + ')', !o1.length]);
    await page.screenshot({ path: SHOT + '/b347-desktop.png', clip: { x: 0, y: 0, width: 1150, height: 260 } });
    await page.setViewportSize({ width: 390, height: 844 }); await page.waitForTimeout(300);
    const o2 = await overflow(page);
    const vis2 = await page.evaluate(() => { const b = document.getElementById('undoBtn').getBoundingClientRect(); return b.width > 20 && b.top >= 0; });
    t.push(['top bar fits on a phone with both arrows (' + o2.join(', ') + ')', !o2.length && vis2]);
    await page.screenshot({ path: SHOT + '/b347-phone.png', clip: { x: 0, y: 0, width: 390, height: 260 } });
    await page.setViewportSize({ width: 1150, height: 900 }); await page.waitForTimeout(200);
    // Finance pages have them too (same top bar).
    await page.evaluate(() => { try { finGo('overview', STATE.activeSeason); } catch (e) {} }); await page.waitForTimeout(1200);
    const finVis = await page.evaluate(() => getComputedStyle(document.getElementById('undoBtn')).display !== 'none');
    t.push(['the arrows stay on Finance pages too', finVis]);
    // The Activity Log says what was undone and redone.
    const log = JSON.stringify(m.call({ action: 'activity', season: SA }).result || '');
    t.push(['the Activity Log lists Undid / Redid', /Undid: Recorded a sale/.test(log) && /Redid: Recorded a sale/.test(log)]);
  } catch (e) { t.push(['STOPPED: ' + e.message, false]); }
  try {
    const p2 = await browser.newPage({ viewport: { width: 1150, height: 900 } });
    await p2.route('**/*', ROUTE);
    await p2.goto('http://app.test/index.html'); await p2.waitForTimeout(2500);
    // b348: live too (Gita, 3 Dec: "Push it live").
    const shown = await p2.evaluate(() => ['undoBtn', 'redoBtn'].every(id => getComputedStyle(document.getElementById(id)).display !== 'none'));
    t.push(['live: ↶ and ↷ are in the top bar (b348)', shown]);
    // b351: the drawn round icons (Gita: "I liked the big circular undo and redo icons better"), not text arrows.
    const drawn = await p2.evaluate(() => ['undoBtn', 'redoBtn'].every(id => { const b = document.getElementById(id), s = b.querySelector('svg');
      return s && s.getBoundingClientRect().width >= 16 && b.getBoundingClientRect().width >= 28 && !/[↶↷]/.test(b.textContent); }));
    t.push(['live: both are the drawn round icons, not text arrows (b351)', drawn]);
    for (const w of [1150, 390]) {
      await p2.setViewportSize({ width: w, height: 844 }); await p2.waitForTimeout(200);
      const o = await overflow(p2);
      t.push(['live: top bar fits at ' + w + 'px (' + o.join(', ') + ')', !o.length]);
    }
  } catch (e) { t.push(['STOPPED (live): ' + e.message, false]); }

  t.push(['no page errors' + (errors.length ? ' — ' + errors.slice(0, 2).join(' | ') : ''), !errors.length]);
  let bad = 0;
  t.forEach(([n, ok]) => { console.log((ok ? 'PASS ' : 'FAIL ') + n); if (!ok) bad++; });
  console.log(bad ? bad + ' failed' : 'all ' + t.length + ' passed');
  await browser.close();
  process.exit(bad ? 1 : 0);
})().catch(e => { console.log('STOPPED ' + e.stack); process.exit(1); });
