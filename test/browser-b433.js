/* Optional, needs Playwright + Chromium: node test/browser-b433.js
   b433 (practice): Request More Stock asks a person; Global Level picks the place first;
   sending does not redraw the page (no "twitch"); ↻ only in the Home Screen app. */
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
  const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_2 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.2 Mobile/15E148 Safari/604.1';
  const posted = [];
  for (const vp of [{ width: 1150, height: 900, tag: '1150' }, { width: 390, height: 844, tag: '390' }]) {
    const page = await browser.newPage(Object.assign({ viewport: { width: vp.width, height: vp.height } }, vp.ua ? { userAgent: vp.ua } : {}));
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    await page.route('**/*', async route => {
      const url = route.request().url();
      if (url.includes('script.google.com')) {
        let p = {}; try { p = JSON.parse(route.request().postData() || '{}'); } catch (e) {}
        if (p.action === 'notices') { m.ev('sheetMemoClear_()'); return route.fulfill({ status: 200, contentType: 'application/json',
          body: JSON.stringify({ ok: true, result: { items: m.ev('noticesFor_(' + JSON.stringify(WHO) + ', "RL", "")'), mail: '' } }) }); }
        posted.push(p);
        const PEOPLE = [{ email: 'rocco@example.com', name: 'Rocco', role: 'Regional Lead', level: 1, toRegion: R },
          { email: 'isha@example.com', name: 'Isha Devi Dasi of the Inventory Team', role: 'Inventory', level: 1, toRegion: R },
          { email: 'gita@example.com', name: 'Gita Govinda', role: 'Universal', level: 3, toRegion: 'rg_hq' }];
        if (p.action === 'stockReqPeople') return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ ok: true, result: p.location ? PEOPLE : [] }) });
        if (p.action === 'stockReqPlaces') return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ ok: true,
          result: [{ loc: WH, name: 'Europe Tour › Poland' }, { loc: 'ev_k', name: 'Europe Tour › Poland › Krakow Ratha-yatra Festival in the Main Market Square' }] }) });
        if (p.action === 'pushKey') return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ ok: true, result: { key: 'BAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA' } }) });
        if (p.action === 'pushTest') return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ ok: true, result: { status: 201 } }) });
        if (/^push(Sub|Off)$/.test(p.action)) return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ ok: true }) });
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
      CONFIG.GOOGLE_CLIENT_ID = CONFIG.GOOGLE_CLIENT_ID || 'test-client'; SESSION.set('test-session'); });
    t.push([vp.tag + ': no ↻ in a browser tab (it has its own refresh)', await page.evaluate(() => document.getElementById('reloadBtn').style.display === 'none')]);
    // At an event: the people above it.
    await page.evaluate(() => goTo('event', 'ev_k')); await page.waitForTimeout(600);
    await page.evaluate(() => stockReqModal()); await page.waitForTimeout(700);
    const opts = await page.$$eval('#sqTo optgroup', gs => gs.map(g => g.label + ': ' + [...g.querySelectorAll('option')].map(o => o.textContent).join(' / ')));
    t.push([vp.tag + ': Ask lists people, by level (' + opts.join(' | ') + ')', opts.length === 2 && /^Region: Rocco \(you\) — Regional Lead/.test(opts[0]) && /^Global Level: Gita Govinda — Universal$/.test(opts[1])]);
    t.push([vp.tag + ': nothing overflows (' + await over() + ')', !(await over()).length]);
    await page.screenshot({ path: SHOT + '/tbs-b433-ask-' + vp.tag + '.png', fullPage: false });
    await page.selectOption('#sqTo', 'isha@example.com');
    await page.fill('#sqList .sq-q', '7');
    // The twitch: nothing on the page changes, so it must not be redrawn under the window.
    await page.evaluate(() => { window.__rc = 0; const o = renderAll; renderAll = function () { window.__rc++; return o.apply(this, arguments); }; window.__y = scrollY; });
    posted.length = 0;
    await page.click('#sqGo'); await page.waitForTimeout(1200);
    const sent = posted.find(p => p.action === 'stockRequest') || {};
    t.push([vp.tag + ': the request goes to Isha by name', sent.toPerson === 'isha@example.com' && sent.toRegion === R && sent.location === 'ev_k']);
    const tw = await page.evaluate(() => ({ rc: window.__rc, moved: scrollY !== window.__y, open: !!document.querySelector('#modal.open, #modal .m-body') }));
    t.push([vp.tag + ': sending does not redraw the page or move it (' + JSON.stringify(tw) + ')', tw.rc === 0 && !tw.moved]);
    const cl = await page.evaluate(() => ({ go: !!(document.getElementById('sqGo') && document.getElementById('sqGo').offsetParent), toast: document.getElementById('toast').textContent, err: (document.getElementById('modalErr') || {}).textContent }));
    t.push([vp.tag + ': the window closes with "Request sent to Isha…" (' + JSON.stringify(cl) + ')', !cl.go && /Request sent to Isha/.test(cl.toast)]);
    // Global Level: the place first, then the person.
    await page.evaluate(() => { ME = { email: 'gita@example.com', name: 'Gita Govinda', prefs: {}, universal: true, grants: [] }; });
    await page.click('[data-act="gohq"]').catch(() => {}); await page.waitForTimeout(1500);
    const hq = await page.evaluate(() => isHQ());
    t.push([vp.tag + ': at Global Level, Request More Stock is offered', hq && await page.evaluate(() => stockReqHere())]);
    await page.evaluate(() => stockReqModal()); await page.waitForTimeout(700);
    const forOpts = await page.$$eval('#sqFor option', os => os.map(o => o.value));
    const askOff = await page.evaluate(() => document.getElementById('sqTo').disabled);
    t.push([vp.tag + ': it asks for the place first (' + forOpts.join(', ') + ')', forOpts.includes('ev_k') && askOff]);
    await page.selectOption('#sqFor', 'ev_k'); await page.waitForTimeout(600);
    t.push([vp.tag + ': then the people above that place', await page.evaluate(() => !document.getElementById('sqTo').disabled && document.querySelectorAll('#sqTo option').length === 3)]);
    t.push([vp.tag + ': nothing overflows at Global Level (' + await over() + ')', !(await over()).length]);
    await page.screenshot({ path: SHOT + '/tbs-b433-hq-' + vp.tag + '.png', fullPage: false });
    await page.selectOption('#sqTo', 'gita@example.com'); await page.fill('#sqList .sq-q', '2');
    posted.length = 0; await page.click('#sqGo'); await page.waitForTimeout(1200);
    const s2 = posted.find(p => p.action === 'stockRequest') || {};
    t.push([vp.tag + ': sent for Krakow, to Gita', s2.location === 'ev_k' && s2.toPerson === 'gita@example.com']);
    t.push([vp.tag + ': no page errors (' + errors.slice(0, 2) + ')', !errors.length]);
    await page.close();
  }
  // The Home Screen app: ↻ shows, and reloads.
  const pg = await browser.newPage({ viewport: { width: 390, height: 844 } });
  await pg.addInitScript(() => { const mm = window.matchMedia.bind(window); window.matchMedia = q => /standalone/.test(q) ? { matches: true, addEventListener() {}, removeEventListener() {} } : mm(q); });
  await pg.route('**/*', route => route.request().url().startsWith('http://app.test/') ? (() => {
    const rel = new URL(route.request().url()).pathname.replace(/^\/+/, '') || 'index.html';
    if (rel === 'config.js') return route.fulfill({ status: 200, contentType: 'text/javascript', body: fs.readFileSync(path.join(__dirname, 'config.test.js'), 'utf8') });
    const f = path.join(ROOT, rel);
    return fs.existsSync(f) && fs.statSync(f).isFile() ? route.fulfill({ status: 200, body: fs.readFileSync(f), contentType: f.endsWith('.html') ? 'text/html' : undefined }) : route.fulfill({ status: 404, body: '' });
  })() : route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(m.call(JSON.parse(route.request().postData() || '{}'))) }));
  await pg.goto('http://app.test/index.html?practice'); await pg.waitForTimeout(2000);
  const shown = await pg.evaluate(() => { const b = document.getElementById('reloadBtn'); const r = b.getBoundingClientRect(); return b.style.display !== 'none' && r.width > 0 && r.right <= innerWidth; });
  t.push(['Home Screen app: ↻ is in the top bar', shown]);
  await pg.screenshot({ path: SHOT + '/tbs-b433-reload-390.png', clip: { x: 0, y: 0, width: 390, height: 160 } });
  await pg.evaluate(() => { window.__mark = 1; });
  await pg.click('#reloadBtn'); await pg.waitForTimeout(2000);
  t.push(['…and a tap reloads the app', await pg.evaluate(() => !window.__mark)]);
  await pg.goto('http://app.test/index.html'); await pg.waitForTimeout(1500);
  t.push(['b450: …and on live too, fitting the top bar (' + await pg.evaluate(() => [...document.querySelectorAll('.util-bar *')].filter(e => e.getBoundingClientRect().right > innerWidth + 1).map(e => e.id || e.className).slice(0, 4)) + ')', await pg.evaluate(() => { const b = document.getElementById('reloadBtn'), r = b.getBoundingClientRect(); return b.style.display !== 'none' && r.width > 0 && r.right <= innerWidth && ![...document.querySelectorAll('.util-bar *')].some(e => e.getBoundingClientRect().right > innerWidth + 1); })]);
  await pg.screenshot({ path: SHOT + '/tbs-b450-reload-live-390.png', clip: { x: 0, y: 0, width: 390, height: 160 } });
  await browser.close();
  let fails = 0;
  t.forEach(([name, ok]) => { if (!ok) fails++; console.log((ok ? '  ✓ ' : '  ✗ ') + name); });
  console.log(fails ? fails + ' FAILED' : 'browser-b433: all ' + t.length + ' passed');
  process.exit(fails ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
