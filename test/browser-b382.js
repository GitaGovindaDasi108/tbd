/* Optional, needs Playwright + Chromium: node test/browser-b382.js
   b382 (practice): 🔔 notifications, Request More Stock, and nothing overflows. */
const { chromium } = (()=>{ try{ return require('playwright'); }catch(e){ return require(require('child_process').execSync('npm root -g').toString().trim()+'/playwright'); } })();
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..');
const m = require(ROOT + '/test/mini.js');
m.init();
global.Utilities.getUuid = () => Math.random().toString(36).slice(2, 10) + Math.random().toString(36).slice(2, 10) + '-0000-0000';
const st = m.call({ action: 'getState' }).state, SA = st.activeSeason;
const c = (p) => { const r = m.call(Object.assign({ season: SA, by: 'Gita' }, p)); if (!r.ok) throw new Error(p.action + ': ' + r.error); return r; };
const R = st.regions[0].regionId, WH = st.regions[0].whLoc;
const books = st.books.filter(b => !b.partnerId);
c({ action: 'createEvent', eventId: 'ev_k', name: 'Krakow Ratha-yatra Festival in the Main Market Square', regionId: R });
c({ action: 'adjustStockBulk', location: WH, items: [{ bookId: books[0].id, delta: 10 }, { bookId: books[1].id, delta: 10 }, { bookId: (books.find(b => b.cat === 'aotm') || books[2]).id, delta: 10 }], override: true });
c({ action: 'adjustStockBulk', location: 'ev_k', items: [{ bookId: books[0].id, delta: 5 }], override: true });
c({ action: 'stockRequest', id: 'qA', location: 'ev_k', toRegion: R, items: { [books[0].id]: 12, [books[1].id]: 4 }, note: 'We are running out before the big Sunday programme, please send with Madhava' });
['Ananta', 'Bhakti', 'Chaitanya'].forEach((n, i) => c({ action: 'sell', saleId: 'pp' + i, location: 'ev_k', bookId: books[0].id, pending: true, name: n + ' Dasa Brahmacari', legs: [{ type: 'Cash', cur: 'PLN', amt: 30 }], override: true }));
c({ action: 'sell', saleId: 'pre1', location: WH, bookId: books[1].id, isPreorder: true, name: 'Lalita', legs: [{ type: 'Cash', cur: 'PLN', amt: 30 }], override: true });
const WHO = { role: 'coordinator', regionId: R };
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
      if (url.includes('script.google.com')) {
        let p = {}; try { p = JSON.parse(route.request().postData() || '{}'); } catch (e) {}
        if (p.action === 'notices') { m.ev('sheetMemoClear_()'); return route.fulfill({ status: 200, contentType: 'application/json',
          body: JSON.stringify({ ok: true, result: { items: m.ev('noticesFor_(' + JSON.stringify(WHO) + ', "RL", "")'), mail: '' } }) }); }
        if (p.action === 'setMyPref') return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ ok: true, result: null }) });
        return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(m.call(p)) });
      }
      if (url.startsWith('http://app.test/')) {
        const rel = new URL(url).pathname.replace(/^\/+/, '') || 'index.html';
        if (rel === 'config.js') return route.fulfill({ status: 200, contentType: 'text/javascript',
          body: fs.readFileSync(path.join(__dirname, 'config.test.js'), 'utf8').replace('CLASSIC_ADMIN: true', 'CLASSIC_ADMIN: false, PRACTICE_URL: "https://script.google.com/macros/s/TEST/exec"') });
        const f = path.join(ROOT, rel);
        if (fs.existsSync(f) && fs.statSync(f).isFile()) return route.fulfill({ status: 200, body: fs.readFileSync(f),
          contentType: f.endsWith('.html') ? 'text/html' : f.endsWith('.js') ? 'text/javascript' : undefined });
        return route.fulfill({ status: 404, body: '' });
      }
      return route.fulfill({ status: 204, body: '' });
    });
    const over = () => page.evaluate(() => [...document.querySelectorAll('#modal, #modal *, .util-bar, .util-bar *')]
      .filter(el => { const r = el.getBoundingClientRect(); if (!r.width) return false;
        return r.right > innerWidth + 1 || r.left < -1 || (el.id !== 'bellBtn' && el.scrollWidth > el.clientWidth + 1 && getComputedStyle(el).overflowX !== 'auto' && getComputedStyle(el).overflowX !== 'scroll' && !/^(INPUT|SELECT|TEXTAREA)$/.test(el.tagName)); })
      .map(el => (el.id || el.tagName + '.' + String(el.className)).slice(0, 40)).slice(0, 6));
    await page.goto('http://app.test/index.html?practice'); await page.waitForTimeout(2500);
    await page.evaluate(() => { ME = { email: 'rocco@example.com', name: 'Rocco', prefs: {}, universal: false, grants: [] };
      CONFIG.GOOGLE_CLIENT_ID = CONFIG.GOOGLE_CLIENT_ID || 'test-client'; SESSION.set('test-session'); localStorage.removeItem('tbs_note_seen_rocco@example.com'); notesPull(true); });
    await page.waitForTimeout(800);
    const badge = await page.evaluate(() => { const b = document.getElementById('bellBtn'); return { shown: getComputedStyle(b).display !== 'none', n: document.getElementById('bellN').hidden ? '' : document.getElementById('bellN').textContent }; });
    t.push([vp.tag + ': 🔔 in the top bar with a red count (' + JSON.stringify(badge) + ')', badge.shown && badge.n === (vp.tag === '1150' ? '5' : '4')]);
    t.push([vp.tag + ': top bar does not overflow (' + await over() + ')', !(await over()).length]);
    await page.screenshot({ path: SHOT + '/tbs-b382-topbar-' + vp.tag + '.png', clip: { x: 0, y: 0, width: vp.width, height: 200 } });
    await page.click('#bellBtn'); await page.waitForTimeout(600);
    t.push([vp.tag + ': what is new is marked New', await page.evaluate(() => document.querySelectorAll('#ntBody .nt-dot').length > 0)]);
    const txt = await page.textContent('#ntBody');
    t.push([vp.tag + ': the window lists the request and the To Do', /Requests for you/.test(txt) && (vp.tag === '390' || /has requested 16 Books from you/.test(txt)) && /Payments owed: 3/.test(txt) && /Pre-orders to deliver: 1/.test(txt) && /Email me/.test(txt)]);
    await page.evaluate(() => { const d = document.querySelector('.nt-grp'); if (d) d.open = true; });
    t.push([vp.tag + ': nothing in the window overflows (' + await over() + ')', !(await over()).length]);
    await page.screenshot({ path: SHOT + '/tbs-b382-bell-' + vp.tag + '.png', fullPage: false });
    t.push([vp.tag + ': opening it turns the count from blue to grey (b440)', await page.evaluate(() => !document.getElementById('bellN').classList.contains('on'))]);
    if (vp.tag === '1150') {
      await page.evaluate(() => { const d = document.querySelector('.nt-req[data-key="stk:qA"]'); if (d) d.open = true; });
      const btns = await page.$$eval('.nt-req[data-key="stk:qA"] .nt-acts button', bs => bs.map(b => b.textContent.trim()));
      t.push(['b440: a stock request offers only Fulfill, Deny, Modify (' + btns + ')', btns.join() === 'Fulfill,Deny,Modify']);
      await page.click('.nt-req[data-key="stk:qA"] [data-act="ntdeny"]'); await page.waitForSelector('.ask-ov'); await page.fill('.ask-in', 'none left');
      await page.click('.ask-ov [data-r="1"]'); await page.waitForTimeout(1200);
      const q = (m.call({ action: 'getState', season: SA }).state.stockReqs || []).find(x => x.id === 'qA');
      t.push(['Deny declines the request', q && q.status === 'declined']);
      await page.evaluate(() => closeModal());
    } else await page.evaluate(() => closeModal());
    // Request More Stock, at the event.
    await page.evaluate(() => goTo('event', 'ev_k')); await page.waitForTimeout(500);
    const inMenu = await page.evaluate(() => !!document.querySelector('[data-act="stockreq"]'));
    t.push([vp.tag + ': Request More Stock is in the menu at an event', inMenu]);
    await page.evaluate(() => stockReqModal()); await page.waitForTimeout(400);
    const opts = await page.$$eval('#sqTo option', os => os.map(o => o.textContent));
    t.push([vp.tag + ': it can ask its region or Global Level only (' + opts + ')', opts.length >= 1 && /Poland warehouse/.test(opts[0]) && !opts.some(o => /Krakow/.test(o))]);
    t.push([vp.tag + ': nothing in Request More Stock overflows (' + await over() + ')', !(await over()).length]);
    await page.screenshot({ path: SHOT + '/tbs-b382-request-' + vp.tag + '.png' });
    // b411: titles grouped under section headings, in the sections' order; search hides empty headings.
    const secs = await page.evaluate(() => {
      const heads = [...document.querySelectorAll('#sqList .sq-sec')], out = { heads: heads.map(h => h.textContent.trim()), ok: true };
      heads.forEach(h => { let n = h.nextElementSibling; while (n && !n.classList.contains('sq-sec')) { if (catOfBook(bookById(n.querySelector('.sq-q').dataset.b)) !== h.dataset.sec) out.ok = false; n = n.nextElementSibling; } });
      out.order = heads.map(h => CATS.indexOf(h.dataset.sec)).every((v, i, a) => !i || a[i - 1] < v);
      return out; });
    t.push([vp.tag + ': b411 titles sit under their section headings (' + secs.heads + ')', secs.heads.length >= 2 && secs.ok && secs.order]);
    if (secs.heads.length) { const big = await page.$eval('#sqList .sq-sec', h => { let n = h.nextElementSibling; return n.querySelector('.sq-name').textContent; });
    await page.fill('#sqFind', big); await page.waitForTimeout(150);
    const vis = await page.$$eval('#sqList .sq-sec', hs => hs.filter(h => !h.hidden).length);
    t.push([vp.tag + ': b411 search hides headings with no matching titles (' + vis + ' shown)', vis === 1]);
    await page.fill('#sqFind', ''); await page.waitForTimeout(100); }
    t.push([vp.tag + ': b411 nothing overflows with headings (' + await over() + ')', !(await over()).length]);
    if (vp.tag === '390') {
      await page.fill('#sqList .sq-q >> nth=0', '7'); await page.fill('#sqNote', 'for Sunday');
      await page.click('#sqGo'); await page.waitForTimeout(1200);
      const mine = (m.call({ action: 'getState', season: SA }).state.stockReqs || []).filter(x => x.location === 'ev_k' && x.status === 'open');
      t.push(['the request is sent', mine.length === 1 && mine[0].note === 'for Sunday' && Object.values(mine[0].items)[0] === 7]);
    }
    t.push([vp.tag + ': no page errors (' + errors.slice(0, 2) + ')', !errors.length]);
    await page.close();
  }
  await browser.close();
  let fails = 0;
  t.forEach(([n, ok]) => { if (!ok) fails++; console.log((ok ? '  ✓ ' : '  ✗ ') + n); });
  console.log(fails ? fails + ' FAILED' : 'browser-b382: all ' + t.length + ' passed');
  process.exit(fails ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
