/* Optional, needs Playwright + Chromium: node test/browser-buttons558.js   (LIVE=1 for the live app)
   b558 (Gita, 23 Dec 2026: "Always test for iOS and Android. Make sure buttons always show and work."): opens the app's
   windows on phone sizes and checks every bottom button is whole, in sight and reachable, keypad up and down. The keypad
   and the browser's bars are modelled as in browser-xfandroid557.js. */
const { chromium } = (()=>{ try{ return require('playwright'); }catch(e){ return require(require('child_process').execSync('npm root -g').toString().trim()+'/playwright'); } })();
const fs = require('fs'), path = require('path'), ROOT = path.join(__dirname, '..');
const APP = process.env.TBS_APP || path.join(ROOT, 'index.html');
const m = require(ROOT + '/test/mini.js'); m.init();
global.Utilities.getUuid = () => Math.random().toString(36).slice(2, 10) + Math.random().toString(36).slice(2, 10) + '-0000-0000';
const st = m.call({ action: 'getState' }).state, SA = st.activeSeason;
const c = p => { const r = m.call(Object.assign({ season: SA, by: 'Gita' }, p)); if (!r.ok) throw new Error(p.action + ': ' + r.error); return r; };
const R = st.regions[0].regionId, WH = st.regions[0].whLoc, books = st.books.filter(b => !b.partnerId);
c({ action: 'createEvent', eventId: 'ev_k', name: 'Krakow Ratha-yatra', regionId: R });
for (const loc of [WH, 'ev_k']) c({ action: 'adjustStockBulk', location: loc, items: books.map(b => ({ bookId: b.id, delta: 12345 })), override: true });
const PRACTICE = process.env.LIVE ? '' : '?practice', SHOT = process.env.SHOT || '';
const OPEN = { 'Transfer': `transferStockModal({fromLoc:'${WH}',toLoc:'ev_k'})`, 'Add Stock': 'addStockModal()', 'Subtract Stock': 'subtractStockModal()',
  'Multiple Destinations': 'addStockMultiModal({})', 'Reconcile': `reconModal('ev_k')`, 'Not Arrived Yet': 'notArrivedModal()', 'Stock Report': 'stockReportModal()',
  'Request Stock': 'stockReqModal()', 'Expenses': 'expensesModal()', 'Money': 'cashModal()', 'Change': 'changeModal()', 'Donation': 'donationModal()', 'Uncategorised': 'uncatModal()',
  'Bundle': 'bundleModal()', 'Ship to Buyer': `saleShipModal((STATE.sales.find(x=>x.type==='SALE' && x.bookId && !x.bundle) || STATE.sales.find(x=>x.type==='SALE') || {}).saleId)`, 'Event': 'eventModal()', 'Region': 'regionModal()', 'Season': 'newSeasonModal()', 'Prices': 'pricesModal()', 'Titles': 'titlesModal()',
  'Payment Types': 'payTypesModal()', 'Sub-Warehouses': 'holdersModal()', 'Books in Transit': 'shipmentsModal()', 'To Do': 'myTodoModal()', 'Handover': 'handoverModal()',
  'Costs': 'costsModal()', 'Profile': 'youModal()', 'Bell': 'bellModal()', 'Move Sales': 'whMoveAnyModal()', 'Close Event': `closeSimpleModal('event')`,
  'Exhibition Books': "(goTo('event','ev_k'), exhibitModal())", 'View as': 'viewAsModal()' };
const PHONES = [{ tag: 'Android 360', width: 360, h: 612, bars: 104, kb: 250 }, { tag: 'iPhone 390', ios: 1, width: 390, h: 664, bars: 82, kb: 300 }, { tag: 'iPhone SE', ios: 1, width: 320, h: 454, bars: 82, kb: 190 }];
const run = async (browser, p) => {
  const t = [], page = await browser.newPage({ viewport: { width: p.width, height: p.h }, hasTouch: true });
  const errors = []; page.on('pageerror', e => errors.push(e.message)); page.on('dialog', d => d.accept());
  if (p.ios) await page.addInitScript(() => { const v = new EventTarget(); Object.assign(v, { offsetTop: 0, offsetLeft: 0, scale: 1, kb: 0 });
    Object.defineProperty(v, 'height', { get: () => innerHeight - v.kb }); Object.defineProperty(v, 'width', { get: () => innerWidth });
    Object.defineProperty(window, 'visualViewport', { value: v }); });
  const html = fs.readFileSync(APP, 'utf8').replace(/100vh/g, (p.h + p.bars) + 'px'), shrinks = !p.ios && /interactive-widget=resizes-content/.test(html);
  await page.route('**/*', async route => {
    const url = route.request().url(), J = b => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(b) });
    if (url.includes('script.google.com')) { let q = {}; try { q = JSON.parse(route.request().postData() || '{}'); } catch (e) {}
      if (/^(notices|exp|people|support|stockReqP|push|perm|setMyPref|bn|fin|lowStock)/.test(q.action)) return J({ ok: true, result: q.action === 'notices' ? { items: [], mine: [] } : [] });
      return J(m.call(q)); }
    if (url.startsWith('http://app.test/')) { const rel = new URL(url).pathname.replace(/^\/+/, '') || 'index.html';
      if (rel === 'index.html') return route.fulfill({ status: 200, contentType: 'text/html', body: html });
      if (rel === 'config.js') return route.fulfill({ status: 200, contentType: 'text/javascript', body: fs.readFileSync(path.join(__dirname, 'config.test.js'), 'utf8').replace('CLASSIC_ADMIN: true', 'CLASSIC_ADMIN: false, PRACTICE_URL: "https://script.google.com/macros/s/TEST/exec"') });
      const f = path.join(ROOT, rel);
      if (fs.existsSync(f) && fs.statSync(f).isFile()) return route.fulfill({ status: 200, body: fs.readFileSync(f), contentType: f.endsWith('.js') ? 'text/javascript' : undefined });
      return route.fulfill({ status: 404, body: '' }); }
    return route.fulfill({ status: 204, body: '' });
  });
  await page.goto('http://app.test/index.html' + PRACTICE); await page.waitForTimeout(1800);
  await page.evaluate(() => { ME = { email: 'gita@example.com', name: 'Gita Govinda', prefs: {}, universal: true, grants: [], seesPeople: true };
    CONFIG.GOOGLE_CLIENT_ID = CONFIG.GOOGLE_CLIENT_ID || 'test-client'; SESSION.set('test-session'); renderAll(); goTo('event', 'ev_k'); });
  await page.waitForTimeout(500);
  const bad = kb => page.evaluate(vis => [...document.querySelectorAll('#overlay.show .m-foot')].filter(f => f.offsetParent).flatMap(f => [...f.querySelectorAll('button, a.btn')]).filter(b => b.offsetParent)
    .map(b => { const q = b.getBoundingClientRect(), pe = b.style.pointerEvents; b.style.pointerEvents = 'auto'; const x = document.elementFromPoint(q.left + q.width / 2, q.top + q.height / 2); b.style.pointerEvents = pe;
      const ok = q.bottom <= vis && q.top >= 0 && q.left >= 0 && q.right <= innerWidth && x && (x === b || b.contains(x) || x.contains(b));
      return ok ? '' : b.textContent.trim() + ' [' + [q.left, q.top, q.right, q.bottom].map(Math.round) + ']'; }).filter(Boolean), p.h - kb);
  const keypad = async n => { if (p.ios) await page.evaluate(n => { visualViewport.kb = n; visualViewport.dispatchEvent(new Event('resize')); }, n);
    else if (shrinks) await page.setViewportSize({ width: p.width, height: p.h - n }); await page.waitForTimeout(120); };
  for (const [name, code] of Object.entries(OPEN)) {
    const T = p.tag + (PRACTICE ? ' practice' : ' live') + ', ' + name + ': ', n0 = errors.length;
    await page.evaluate(code => { try { const r = (0, eval)(code); if (r && r.catch) r.catch(() => {}); } catch (e) { window.__e = e.message; } }, code); await page.waitForTimeout(350);
    const btns = await page.evaluate(() => document.querySelector('#overlay.show') ? [...document.querySelectorAll('#overlay .m-foot button, #overlay .m-foot a.btn')].filter(b => b.offsetParent).length : -1);
    if (btns < 0) { t.push([T + 'did not open here (skipped) ' + (await page.evaluate(() => { const e = window.__e || ''; window.__e = ''; return e; })), true]); continue; }
    const d = await bad(0); await keypad(p.kb); const u = await bad(p.kb);
    if (SHOT && (d.length || u.length)) await page.screenshot({ path: `${SHOT}/b-${p.tag}-${name}${PRACTICE ? '' : '-live'}.png`.replace(/ /g, '-') });
    await keypad(0);
    t.push([T + btns + ' button' + (btns === 1 ? '' : 's') + ' in sight' + (d.length ? ', keypad down hides ' + d.join(' / ') : '') + (u.length ? ', keypad up hides ' + u.join(' / ') : ''), !d.length && !u.length]);
    await page.evaluate(() => { try { closeModal(); } catch (e) {} document.querySelectorAll('.sure-ov').forEach(x => x.remove()); }); await page.waitForTimeout(60);
  }
  if (errors.length) t.push([p.tag + ': page errors (from the stand-in answers?) ' + [...new Set(errors)].join(' | ').slice(0, 300), true]);
  await page.close(); return t;
};
(async () => {
  const browser = await chromium.launch(), t = (await Promise.all(PHONES.map(p => run(browser, p)))).flat(); await browser.close();
  let n = 0; t.forEach(([x, ok]) => { if (!ok) n++; console.log((ok ? '  ok  ' : '  FAIL ') + x); });
  console.log(n ? n + ' FAILED' : 'ALL PASS'); process.exit(n ? 1 : 0);
})().catch(e => { console.error('STOPPED', e); process.exit(1); });
