/* Optional, needs Playwright + Chromium: node test/browser-b338.js
   b339 (Gita, 2026-12-02): a pre-order that has been delivered still opens its
   full Edit window at a closed event (live and practice), and the delivery
   shows in the Activity Log. A settled donation there stays locked. */
const { chromium } = (()=>{ try{ return require('playwright'); }catch(e){ return require(require('child_process').execSync('npm root -g').toString().trim()+'/playwright'); } })();
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..');
const m = require(ROOT + '/test/mini.js');
m.init();
const st = m.call({ action: 'getState' }).state, SA = st.activeSeason;
const c = (p) => { const r = m.call(Object.assign({ season: SA }, p)); if (!r.ok) throw new Error(p.action + ': ' + r.error); return r; };
const R0 = st.regions[0];
const B = st.books.find(b => !b.partnerId).id;
const cash = n => [{ type: 'Cash', cur: 'PLN', amt: n }];
c({ action: 'createEvent', eventId: 'ev_shut', name: 'Closed Festival', regionId: R0.regionId });
c({ action: 'sell', saleId: 'b_pre', location: 'ev_shut', bookId: B, isPreorder: true, legs: cash(50), name: 'Lalita', override: true });
c({ action: 'sell', saleId: 'b_walk', location: 'ev_shut', bookId: B, isPreorder: true, legs: cash(10), name: 'Dev', override: true });
c({ action: 'markDelivered', saleId: 'b_pre', fromStock: false });
c({ action: 'markDelivered', saleId: 'b_walk', fromStock: false });
// A walk-up sale: a plain SALE with no delivery stamp (the test harness has no stock at the event).
c({ action: 'donate', saleId: 'b_done', location: 'ev_shut', legs: cash(10), name: 'Dev' });
c({ action: 'closeLocation', kind: 'event', id: 'ev_shut', counts: {} });
let bad = 0;
(async () => {
  const browser = await chromium.launch();
  for (const mode of ['live', 'practice']) for (const W of [390, 1150]) {
  const page = await browser.newPage({ viewport: { width: W, height: 900 } });
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('dialog', d => d.accept());
  await page.route('**/*', async route => {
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
  });
  const t = [];
  const sale = id => m.call({ action: 'getState', season: SA }).state.sales.find(s => s.saleId === id) || {};
  const tag = mode + ' ' + W;
  const openEdit = async id => { await page.evaluate(i => document.querySelector('[data-act="editsale"][data-id="' + i + '"]').click(), id); await page.waitForTimeout(500); };
  const over = () => page.evaluate(() => { const m = document.querySelector('#modal');
    const o = m ? [...m.querySelectorAll('*')].filter(e => e.offsetParent && e.scrollWidth > e.clientWidth + 1 && !/auto|scroll/.test(getComputedStyle(e).overflowX) && e.tagName !== 'TEXTAREA' && e.tagName !== 'INPUT' && e.tagName !== 'SELECT').map(e => e.className || e.tagName) : [];
    return o.concat(document.documentElement.scrollWidth > document.documentElement.clientWidth ? ['page'] : []); });
  try {
    await page.goto('http://app.test/index.html' + (mode === 'practice' ? '?practice' : '')); await page.waitForTimeout(2500);
    await page.evaluate(() => goTo('event', 'ev_shut')); await page.waitForTimeout(700);
    t.push(['the closed note says delivered pre-orders can still be edited', /Pre-orders, delivered or not, can still be edited/.test(await page.textContent('.closed-note'))]);
    t.push(['the closed note does not overflow', !(await over()).length]);
    await page.screenshot({ path: path.join(require('os').tmpdir(), 'tbs-b339-event-' + mode + '-' + W + '.png') });
    await openEdit('b_pre');
    t.push(['a delivered pre-order opens the full Edit window', await page.isVisible('#modal #saveSale') && !(await page.isVisible('#snCom'))]);
    t.push(['…nothing overflows (' + (await over()).join() + ')', !(await over()).length]);
    await page.screenshot({ path: path.join(require('os').tmpdir(), 'tbs-b339-edit-' + mode + '-' + W + '.png') });
    await page.fill('#cname', 'Lalita ' + tag); await page.click('#saveSale'); await page.waitForTimeout(1500);
    t.push(['…and saving changes it on the server', sale('b_pre').name === 'Lalita ' + tag]);
    t.push(['…and it is still a delivered pre-order', !!sale('b_pre').dsource]);
    await page.evaluate(() => { try{ closeModal(); }catch(e){} });
    await openEdit('b_done');
    t.push(['a settled donation does not open the full Edit window', !(await page.isVisible('#modal #saveDon'))]);
    await page.evaluate(() => { try{ closeModal(); }catch(e){} });
    const log = m.call({ action: 'activity', season: SA }).result || [];
    await page.evaluate(() => activityModal()); await page.waitForTimeout(1500);
    const shown = await page.evaluate(() => (document.querySelector('#modal').textContent.match(/Delivered a pre-order/g) || []).length);
    t.push(['the Activity Log window shows the deliveries (' + shown + ')', shown >= 2]);
    t.push(['…and nothing overflows (' + (await over()).join() + ')', !(await over()).length]);
    await page.screenshot({ path: path.join(require('os').tmpdir(), 'tbs-b339-log-' + mode + '-' + W + '.png') });
    await page.evaluate(() => { try{ closeModal(); }catch(e){} });
    t.push(['the Activity Log has the deliveries', log.filter(r => /^Delivered a pre-order/.test(r.text)).length === 2]);
  } catch (e) { t.push(['ran without error: ' + e.message, false]); }
  t.push(['no page errors (' + errors.join(' | ') + ')', !errors.length]);
  t.forEach(([w, ok]) => { if (!ok) bad++; console.log((ok ? 'PASS ' : 'FAIL ') + tag + 'px ' + w); });
  await page.close();
  }
  await browser.close();
  console.log(bad ? bad + ' failed' : 'all passed');
  process.exit(bad ? 1 : 0);
})();
