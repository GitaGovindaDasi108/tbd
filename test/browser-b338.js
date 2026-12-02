/* Optional, needs Playwright + Chromium: node test/browser-b338.js
   b338 (Gita, 2026-12-02): at a closed event anything still pending (payment
   owed, change owed, pre-order not delivered) opens its full Edit window, on
   the live app and in practice. A settled sale there stays locked. */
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
c({ action: 'sell', saleId: 'b_owed', location: 'ev_shut', bookId: B, isPreorder: true, legs: cash(20), dueamt: 30, duecur: 'PLN',
    name: 'Syamasundara Dasa from a very long village name', override: true });
c({ action: 'donate', saleId: 'b_chg', location: 'ev_shut', legs: cash(100), changeamt: 20, changecur: 'PLN', name: 'Hari' });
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
    t.push(['the closed note says pending items can still be edited', /still pending .* can still be edited/.test(await page.textContent('.closed-note'))]);
    t.push(['the closed note does not overflow', !(await over()).length]);
    await page.screenshot({ path: path.join(require('os').tmpdir(), 'tbs-b338-event-' + mode + '-' + W + '.png') });
    // Pre-order not yet delivered: the full window, money boxes and all.
    await openEdit('b_pre');
    t.push(['an undelivered pre-order opens the full Edit window', !!(await page.$('#modal #saveSale')) && !(await page.$('#snCom'))]);
    t.push(['…nothing overflows (' + (await over()).join() + ')', !(await over()).length]);
    await page.screenshot({ path: path.join(require('os').tmpdir(), 'tbs-b338-edit-' + mode + '-' + W + '.png') });
    await page.fill('#cname', 'Lalita ' + tag); await page.click('#saveSale'); await page.waitForTimeout(1500);
    t.push(['…and saving changes it on the server', sale('b_pre').name === 'Lalita ' + tag]);
    // Payment still owed: change the amount outstanding.
    await openEdit('b_owed');
    const hasDue = !!(await page.$('#dueamt'));
    t.push(['a payment still owed opens the full Edit window', hasDue]);
    if (hasDue) { await page.fill('#dueamt', '25'); await page.click('#saveSale'); await page.waitForTimeout(1500); }
    t.push(['…and the amount owed is saved', Number(sale('b_owed').dueamt) === 25]);
    // Change owed (a donation).
    await openEdit('b_chg');
    const hasChg = !!(await page.$('#chgamt'));
    t.push(['change owed opens the full Edit window', hasChg]);
    if (hasChg) { await page.fill('#chgamt', '15'); await page.click('#saveDon'); await page.waitForTimeout(1500); }
    t.push(['…and the change owed is saved', Number(sale('b_chg').changeamt) === 15]);
    // A settled sale: live says closed; practice opens the notes-only window.
    await page.evaluate(() => { try{ closeModal(); }catch(e){} }); await page.waitForTimeout(200);
    await openEdit('b_done');
    t.push(['a settled sale does not open the full Edit window', !(await page.isVisible('#modal #saveDon'))]);
    await page.evaluate(() => { try{ closeModal(); }catch(e){} });
    await page.evaluate(() => document.querySelector('[data-act="delsale"][data-id="b_pre"]').click()); await page.waitForTimeout(400);
    t.push(['Delete is still refused', !!sale('b_pre').saleId]);
  } catch (e) { t.push(['ran without error: ' + e.message, false]); }
  t.push(['no page errors (' + errors.join(' | ') + ')', !errors.length]);
  t.forEach(([w, ok]) => { if (!ok) bad++; console.log((ok ? 'PASS ' : 'FAIL ') + tag + 'px ' + w); });
  await page.close();
  }
  await browser.close();
  console.log(bad ? bad + ' failed' : 'all passed');
  process.exit(bad ? 1 : 0);
})();
