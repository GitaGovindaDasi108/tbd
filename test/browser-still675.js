/* Optional, needs Playwright + Chromium: node test/browser-still675.js   (TBS_APP=/path/to/index.html for another build)
   b675 (Gita, 28 Dec 2026: "I've seen twitchy screens on mobile ... When users are entering data, they shouldn't ever have to
   find where they left off"): the screen stays where it is when the page is drawn again, and typing goes on in its box.
   iPhones before iOS 27 do not hold the view by themselves as Chrome does (scroll anchoring), so for the iPhone sizes that is
   switched off here, and the keypad lies over the page (only visualViewport gets shorter), as in browser-xfandroid557.js. */
const { chromium } = (()=>{ try{ return require('playwright'); }catch(e){ return require(require('child_process').execSync('npm root -g').toString().trim()+'/playwright'); } })();
const fs = require('fs'), path = require('path'), ROOT = path.join(__dirname, '..');
const m = require(ROOT + '/test/mini.js'); m.init();
global.Utilities.getUuid = () => Math.random().toString(36).slice(2, 10) + Math.random().toString(36).slice(2, 10) + '-0000-0000';
const st = m.call({ action: 'getState' }).state, SA = st.activeSeason;
const c = p => { const r = m.call(Object.assign({ season: SA, by: 'Gita' }, p)); if (!r.ok) throw new Error(p.action + ': ' + r.error); return r; };
const R = st.regions[0].regionId, WH = st.regions[0].whLoc, books = st.books.filter(b => !b.partnerId);
c({ action: 'createEvent', eventId: 'ev_k', name: 'Krakow Ratha-yatra', regionId: R });
for (const loc of [WH, 'ev_k']) c({ action: 'adjustStockBulk', location: loc, items: books.map(b => ({ bookId: b.id, delta: 40 })), override: true });
let n = 0;
const sell = () => { n++; c({ action: 'sell', saleId: 's' + n + 'x' + Date.now().toString(36), location: 'ev_k', bookId: books[n % books.length].id, name: 'Buyer ' + n, sellerName: n % 2 ? 'Radha' : 'Gita Govinda', legs: [{ type: 'Cash', cur: 'EUR', amt: 20 }] }); };
for (let i = 0; i < 30; i++) sell();
const SIZES = [{ tag: 'iPhone 390', ios: 1, width: 390, height: 664, kb: 300 }, { tag: 'iPhone SE live', ios: 1, live: 1, width: 320, height: 454, kb: 200 },
  { tag: 'Android 412', width: 412, height: 780, kb: 290 }, { tag: 'desktop live', live: 1, width: 1280, height: 850 }];
const run = async (browser, p) => {
  const t = [], phone = p.width < 700, ctx = await browser.newContext({ viewport: { width: p.width, height: p.height }, hasTouch: phone, isMobile: phone });
  const page = await ctx.newPage(), errors = []; page.on('pageerror', e => errors.push(e.message)); page.on('dialog', d => d.accept());
  if (p.ios) await page.addInitScript(() => { const v = new EventTarget(); Object.assign(v, { offsetTop: 0, offsetLeft: 0, scale: 1, kb: 0 });
    Object.defineProperty(v, 'height', { get: () => innerHeight - v.kb }); Object.defineProperty(v, 'width', { get: () => innerWidth }); Object.defineProperty(window, 'visualViewport', { value: v }); });
  let html = fs.readFileSync(process.env.TBS_APP || path.join(ROOT, 'index.html'), 'utf8'); if (p.ios) html = html.replace('</head>', '<style>*{overflow-anchor:none !important}</style></head>');
  await page.route('**/*', async route => {
    const url = route.request().url(), J = b => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(b) });
    if (url.includes('script.google.com')) { let q = {}; try { q = JSON.parse(route.request().postData() || '{}'); } catch (e) {}
      if (/^(notices|exp|people|support|stockReqP|push|perm|setMyPref|bn|fin|lowStock)/.test(q.action)) return J({ ok: true, result: q.action === 'notices' ? { items: [], mine: [] } : [] });
      return J(m.call(q)); }
    if (url.startsWith('http://app.test/')) { const rel = new URL(url).pathname.replace(/^\/+/, '') || 'index.html';
      if (rel === 'index.html') return route.fulfill({ status: 200, contentType: 'text/html', body: html });
      if (rel === 'config.js') return route.fulfill({ status: 200, contentType: 'text/javascript', body: fs.readFileSync(path.join(__dirname, 'config.test.js'), 'utf8').replace('CLASSIC_ADMIN: true', 'CLASSIC_ADMIN: false, PRACTICE_URL: "https://script.google.com/macros/s/TEST/exec"') });
      const f = path.join(ROOT, rel); if (fs.existsSync(f) && fs.statSync(f).isFile()) return route.fulfill({ status: 200, body: fs.readFileSync(f), contentType: f.endsWith('.js') ? 'text/javascript' : undefined });
      return route.fulfill({ status: 404, body: '' }); }
    return route.fulfill({ status: 204, body: '' });
  });
  await page.goto('http://app.test/index.html' + (p.live ? '' : '?practice')); await page.waitForTimeout(1500);
  await page.evaluate(() => { ME = { email: 'gita@example.com', name: 'Gita Govinda', prefs: {}, universal: true, grants: [], seesPeople: true };
    CONFIG.GOOGLE_CLIENT_ID = CONFIG.GOOGLE_CLIENT_ID || 'test-client'; SESSION.set('test-session'); renderAll(); });
  const T = p.tag + ': ', wait = ms => page.waitForTimeout(ms), ev = (f, a) => page.evaluate(f, a);
  /* What is seen, frame by frame, while something happens: how far the line in the middle of the screen ever strays. */
  const strays = async (go, ms) => { await ev(() => { const main = document.querySelector('main');
      const el = document.elementsFromPoint(innerWidth / 3, innerHeight * .4).map(e => main.contains(e) && e.closest('[data-id],[data-act],[data-fold],[id]')).find(e => e && e !== main), sel = el.id ? '#' + el.id : '[' + ['data-id', 'data-act', 'data-fold'].filter(a => el.hasAttribute(a)).map(a => a + '="' + CSS.escape(el.getAttribute(a)) + '"').join('][') + ']';
      const at = () => { const x = el.isConnected ? el : document.querySelectorAll(sel)[N]; return x ? x.getBoundingClientRect().top : null; }, N = [...document.querySelectorAll(sel)].indexOf(el), t0 = at(); window.__m = 0; window.__on = 1;
      const lp = () => setTimeout(() => { const y = at(); if (y !== null) __m = Math.max(__m, Math.abs(y - t0)); if (__on) requestAnimationFrame(lp); }, 0); requestAnimationFrame(lp); });
    await go(); await wait(ms || 500); return ev(() => { __on = 0; return Math.round(__m); }); };
  const bottom = async f => { await ev(f => scrollTo(0, (document.documentElement.scrollHeight - innerHeight) * f), f); await wait(150); };
  for (const [nm, go] of [['event', "goTo('event','ev_k')"], ['region', `goTo('region','${R}')`], ['season', "goTo('season')"]]) {
    await ev(go); await wait(700);
    for (const f of [.5, 1]) { await bottom(f); const d = await strays(() => ev(() => pull())); t.push([T + nm + (f === 1 ? ', at the bottom' : ', half way') + ': a check for changes moves nothing (' + d + 'px)', d <= 2]); }
  }
  await ev("goTo('event','ev_k')"); await wait(500);
  for (const [nm, js] of [['deleting a sale', `(()=>{const s=STATE.sales.filter(x=>x.location==='ev_k'&&x.bookId).pop();commit({action:'deleteSale',saleId:s.saleId},st=>{st.sales=st.sales.filter(x=>x.saleId!==s.saleId)},'gone')})()`], ['undo', 'undoRedo(true)'],
    ['a transfer', `commitSync({action:'transferMulti',moves:[{from:'${WH}',to:'ev_k',bookId:'${books[0].id}',qty:1}],movePrefix:'M'+Math.random()},'moved')`]]) {
    await bottom(1); const d = await strays(() => ev(js), 1400); t.push([T + nm + ' at the bottom of the page: the view stays (' + d + 'px)', d <= 2]); }
  // Typing on the page while someone else sells.
  await ev(() => { const i = document.querySelector('#gsIn') || {}; const q = document.querySelector('#invFq'); q.scrollIntoView({ block: 'center' }); q.focus({ preventScroll: true }); });
  await page.keyboard.type('ea'); sell(); await ev(() => pull()); await wait(300); await page.keyboard.type('s'); await wait(200);
  t.push([T + 'typing in a search goes on through a refresh', await ev(() => document.activeElement.id === 'invFq' && document.activeElement.value === 'eas')]);
  await ev(() => { const q = document.querySelector('#invFq'); q.value = ''; q.dispatchEvent(new Event('input', { bubbles: true })); q.blur(); }); await wait(300);
  // Going from the currencies to a price: the price rows are made anew under the finger.
  await ev(() => regionModal()); await wait(500);
  await ev(() => { document.querySelector('#modal .rp-all').scrollIntoView({ block: 'center' }); document.querySelector('#rgCur').focus({ preventScroll: true }); });
  await page.keyboard.press('End'); await page.keyboard.type(', EUR'); await wait(350);
  const q = await ev(() => { const r = document.querySelector('#modal .rp-all').getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2, r.y]; });
  if (phone) await page.touchscreen.tap(q[0], q[1]); else await page.mouse.click(q[0], q[1]);
  await wait(400); await page.keyboard.type('7');
  const g = await ev(() => { const a = document.activeElement; return [a.classList.contains('rp-all'), a.value, a.getBoundingClientRect().top]; });
  t.push([T + 'tapping the next box after the form redraws: the cursor is in it, in the same spot ' + JSON.stringify(g), g[0] && /7/.test(g[1]) && Math.abs(g[2] - q[2]) <= 3]);
  await ev(() => closeModal());
  // A search in a window: the list gets short, the box stays under the finger.
  await ev(() => titlesModal()); await wait(400);
  if (await ev(() => !!document.querySelector('#tsFind'))) {
    const d = await ev(async () => { const i = document.querySelector('#tsFind'), b = i.closest('.m-body'); b.scrollTop = 200; i.focus({ preventScroll: true }); await new Promise(r => setTimeout(r, 100)); const y = i.getBoundingClientRect().top; i.value = 'zzzz'; i.dispatchEvent(new Event('input', { bubbles: true })); await new Promise(r => setTimeout(r, 300)); return Math.round(i.getBoundingClientRect().top - y); });
    t.push([T + 'searching a list in a window: the search box stays put (' + d + 'px)', Math.abs(d) <= 2]); }
  await ev(() => closeModal());
  // The page under a window, and the keypad.
  await bottom(.5); const y0 = await ev(() => scrollY);
  await ev(() => saleModal(STATE.books[0].id)); await wait(300);
  if (p.kb) {
    const keypad = async k => { if (p.ios) await ev(k => { visualViewport.kb = k; visualViewport.dispatchEvent(new Event('resize')); }, k); else await page.setViewportSize({ width: p.width, height: p.height - k }); await wait(300); };
    await ev(() => { const L = [...document.querySelectorAll('#modal .m-body input')].filter(e => e.checkVisibility() && /number|text/.test(e.type) && !e.classList.contains('pp-in')); const a = L[L.length - 1]; a.focus(); });
    for (let i = 0; i < 2; i++) { await keypad(p.kb);
      const s = await ev(k => { const r = document.activeElement.getBoundingClientRect(); return [/INPUT/.test(document.activeElement.tagName), Math.round(r.top), Math.round(r.bottom), k]; }, p.ios ? p.height - p.kb : p.height - p.kb);
      t.push([T + 'keypad up ' + (i + 1) + ': the box being typed in is in sight ' + JSON.stringify(s), s[0] && s[1] >= 0 && s[2] <= s[3]]); await keypad(0); }
  }
  if (p.ios) await ev(() => scrollBy(0, 160));      // an iPhone's keypad pushes the page behind
  await ev(() => closeModal()); await wait(250);
  const y1 = await ev(() => scrollY); t.push([T + 'closing the window leaves the page where it was (' + Math.round(y0) + ' → ' + Math.round(y1) + ')', Math.abs(y1 - y0) <= 2]);
  // b676 (Gita, 28 Dec 2026, "Keep the buttons still"): Payment Pending hides the payment type; nothing above or below the buttons moves.
  for (const [nm, open] of [['Sell', `saleModal({bookId:'${books[0].id}',loc:'ev_k'})`], ['Multiple Book Sale', "goTo('event','ev_k');bundleModal()"]]) for (const type of ['Cash', 'Mixed', 'too much']) {
    await ev(open); await wait(300);
    await ev(ty => { document.querySelector('#specBox').open = true; const s = document.querySelector('#ptype'); s.value = ty === 'Mixed' ? ty : 'Cash'; s.dispatchEvent(new Event('change', { bubbles: true }));
      if (ty === 'too much') { const a = document.querySelector('#pamt'); a.value = 5000; a.dispatchEvent(new Event('input', { bubbles: true })); } }, type); await wait(300);
    await ev(() => document.querySelector('#paySeg').scrollIntoView({ block: 'center' })); await wait(200);
    const at = () => ev(() => [...document.querySelectorAll('#paySeg button[data-pay]')].slice(0, 3).map(b => { const r = b.getBoundingClientRect(); return [Math.round(r.x + r.width / 2), Math.round(r.y + r.height / 2)]; }));
    const seen = () => ev(() => document.querySelector('#ptype').closest('.field').checkVisibility({ visibilityProperty: true }));
    const press = async i => { const [x, y] = (await at())[i]; if (phone) await page.touchscreen.tap(x, y); else await page.mouse.click(x, y); await wait(300); };
    const p0 = await at(), s0 = await seen(); await press(2); const p1 = await at(), s1 = await seen(); const on = await ev(() => document.querySelector('#paySeg .on').dataset.pay); await press(0); const p2 = await at(), s2 = await seen();
    t.push([T + nm + ', ' + type + ': Payment Pending and back, the buttons stay ' + [p0, p1, p2].map(q => q[2][1]).join(' '), on === 'none' && [p1, p2].every(q => q.every((c, i) => Math.abs(c[1] - p0[i][1]) <= 1))]);
    t.push([T + nm + ', ' + type + ': the payment type goes and comes back', s0 && !s1 && s2]);
    if (process.env.SHOT && type === 'Cash') { await press(2); await page.screenshot({ path: process.env.SHOT + '/' + (p.tag + nm).replace(/ /g, '') + '.png' }); }
    await ev(() => closeModal()); await wait(200);
  }
  // The status light's words change width: the arrows beside it don't move.
  const x = await ev(async () => { const o = [], b = document.querySelector('#undoBtn'); for (const [k, w] of [['load', 'Saving…'], ['ok', 'Saved · 11:14:18'], ['ok', 'Up to date · 11:14:18']]) { setStatus(k, w); o.push(Math.round(b.getBoundingClientRect().left)); } return o; });
  t.push([T + 'the ↶ arrow stays put while the status changes ' + JSON.stringify(x), Math.max(...x) - Math.min(...x) <= 1]);
  const wide = await ev(() => document.documentElement.scrollWidth <= innerWidth + 1); t.push([T + 'nothing sticks out sideways', wide]);
  t.push([T + 'no page errors ' + errors.slice(0, 2).join(' | '), !errors.length]);
  await ctx.close(); return t;
};
(async () => {
  const browser = await chromium.launch(), t = (await Promise.all(SIZES.map(p => run(browser, p).catch(e => [[p.tag + ' stopped: ' + e.message, false]])))).flat(); await browser.close();
  let bad = 0; t.forEach(([x, ok]) => { if (!ok) bad++; console.log((ok ? '  ok  ' : '  FAIL ') + x); });
  console.log(bad ? bad + ' FAILED' : 'ALL PASS'); process.exit(bad ? 1 : 0);
})().catch(e => { console.error('STOPPED', e); process.exit(1); });
