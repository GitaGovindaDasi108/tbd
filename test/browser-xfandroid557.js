/* Optional, needs Playwright + Chromium: node test/browser-xfandroid557.js   (LIVE=1 for the live app)
   b557 (Gita, 23 Dec 2026: "When one of my users goes to transfer, they don't get a transfer button after entry", Android):
   the bottom buttons of a window stay in sight with Android's address bar and number keypad showing.
   b558: iPhone too, where the keypad lies over the page and only visualViewport gets shorter (a stand-in for it here).
   A test browser has neither, so both are modelled as Chrome on Android documents them:
   - address bar: 100vh is the screen WITHOUT the bar, taller than what shows, so 100vh is served as that taller number;
   - keypad: covers the bottom of the page, unless the viewport tag asks for interactive-widget=resizes-content,
     which makes the page as short as what shows. */
const { chromium } = (()=>{ try{ return require('playwright'); }catch(e){ return require(require('child_process').execSync('npm root -g').toString().trim()+'/playwright'); } })();
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..');
const APP = process.env.TBS_APP || path.join(ROOT, 'index.html');
const m = require(ROOT + '/test/mini.js');
m.init();
global.Utilities.getUuid = () => Math.random().toString(36).slice(2, 10) + Math.random().toString(36).slice(2, 10) + '-0000-0000';
const st = m.call({ action: 'getState' }).state, SA = st.activeSeason;
const c = p => { const r = m.call(Object.assign({ season: SA, by: 'Gita' }, p)); if (!r.ok) throw new Error(p.action + ': ' + r.error); return r; };
const R = st.regions[0].regionId, WH = st.regions[0].whLoc, books = st.books.filter(b => !b.partnerId);
c({ action: 'createEvent', eventId: 'ev_k', name: 'Krakow Ratha-yatra', regionId: R });
c({ action: 'adjustStockBulk', location: WH, items: books.slice(0, 9).map(b => ({ bookId: b.id, delta: 12345 })), override: true });
const ships = () => (m.call({ action: 'getState', season: SA }).state.shipments || []).length;
const evQty = id => { const r = (m.call({ action: 'getState', season: SA }).state.inventory || []).find(i => i.location === 'ev_k' && i.bookId === id); return r ? Number(r.qty) : 0; };
const SHOT = process.env.SHOT || '';
const PRACTICE = process.env.LIVE ? '' : '?practice';
// h: what shows with the browser's bars; bars: how much taller 100vh is; kb: the keypad.
const PHONES = [{ tag: 'Chrome 412', width: 412, h: 780, bars: 56, kb: 290 }, { tag: 'Samsung Internet 360', width: 360, h: 612, bars: 104, kb: 250 },
  { tag: 'small 320', width: 320, h: 480, bars: 56, kb: 220 }, { tag: 'sideways', width: 740, h: 300, bars: 56, kb: 170 }, { tag: 'iPhone 390', ios: 1, width: 390, h: 664, bars: 82, kb: 300 }, { tag: 'iPhone SE', ios: 1, width: 320, h: 454, bars: 82, kb: 230 },
  { tag: 'desktop', width: 1150, h: 900, bars: 0, kb: 0 }];
(async () => {
  const browser = await chromium.launch(), t = [];
  for (const p of PHONES) {
    const page = await browser.newPage({ viewport: { width: p.width, height: p.h }, hasTouch: !!p.bars });
    if (p.ios) await page.addInitScript(() => { const v = new EventTarget(); Object.assign(v, { offsetTop: 0, offsetLeft: 0, scale: 1, kb: 0 });
      Object.defineProperty(v, 'height', { get: () => innerHeight - v.kb }); Object.defineProperty(v, 'width', { get: () => innerWidth });
      Object.defineProperty(window, 'visualViewport', { value: v }); });
    const keypad = async n => { if (p.ios) await page.evaluate(n => { visualViewport.kb = n; visualViewport.dispatchEvent(new Event('resize')); }, n);
      else if (shrinks) await page.setViewportSize({ width: p.width, height: p.h - n }); await page.waitForTimeout(200); };
    const errors = []; page.on('pageerror', e => errors.push(e.message)); page.on('dialog', d => d.accept());
    const html = fs.readFileSync(APP, 'utf8').replace(/100vh/g, (p.h + p.bars) + 'px');
    const shrinks = !p.ios && /<meta name="viewport"[^>]*interactive-widget=resizes-content/.test(html);
    await page.route('**/*', async route => {
      const url = route.request().url(), J = b => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(b) });
      if (url.includes('script.google.com')) {
        let q = {}; try { q = JSON.parse(route.request().postData() || '{}'); } catch (e) {}
        if (/^(notices|expOptions|expList|peopleDir|supportInfo|supportList|stockReqPeople|stockReqPlaces|pushKey|pushSub|permGet|setMyPref)$/.test(q.action))
          return J({ ok: true, result: q.action === 'notices' ? { items: [], mine: [] } : [] });
        return J(m.call(q));
      }
      if (url.startsWith('http://app.test/')) {
        const rel = new URL(url).pathname.replace(/^\/+/, '') || 'index.html';
        if (rel === 'index.html') return route.fulfill({ status: 200, contentType: 'text/html', body: html });
        if (rel === 'config.js') return route.fulfill({ status: 200, contentType: 'text/javascript',
          body: fs.readFileSync(path.join(__dirname, 'config.test.js'), 'utf8').replace('CLASSIC_ADMIN: true', 'CLASSIC_ADMIN: false, PRACTICE_URL: "https://script.google.com/macros/s/TEST/exec"') });
        const f = path.join(ROOT, rel);
        if (fs.existsSync(f) && fs.statSync(f).isFile()) return route.fulfill({ status: 200, body: fs.readFileSync(f), contentType: f.endsWith('.js') ? 'text/javascript' : undefined });
        return route.fulfill({ status: 404, body: '' });
      }
      return route.fulfill({ status: 204, body: '' });
    });
    await page.goto('http://app.test/index.html' + PRACTICE); await page.waitForTimeout(1800);
    await page.evaluate(R => { ME = { email: 'gita@example.com', name: 'Gita Govinda', prefs: {}, universal: true, grants: [], seesPeople: true };
      CONFIG.GOOGLE_CLIENT_ID = CONFIG.GOOGLE_CLIENT_ID || 'test-client'; SESSION.set('test-session'); renderAll(); goTo('region', R); }, R);
    await page.waitForTimeout(500);
    const T = p.tag + (PRACTICE ? ' practice' : ' live') + ': ';
    // Can the main button be seen whole, in what shows of the page?
    const seen = async (sel, name, kb) => {
      if (kb) await keypad(kb);
      const r = await page.evaluate(({ sel, vis }) => { const b = document.querySelector(sel), q = b.getBoundingClientRect();
        const top = document.elementFromPoint(q.left + q.width / 2, Math.min(q.bottom - 3, innerHeight - 1));
        return { text: b.textContent.trim(), on: !b.disabled, bottom: Math.round(q.bottom), vis: vis || innerHeight, hit: !!top && (top === b || b.contains(top)),
          wide: document.querySelector('#modal').scrollWidth <= document.querySelector('#modal').clientWidth + 1 && q.right <= innerWidth && q.left >= 0,
          room: Math.round(document.querySelector('#modal .m-body').clientHeight) }; }, { sel, vis: kb && (p.ios || !shrinks) ? p.h - kb : 0 });
      if (SHOT) await page.screenshot({ path: `${SHOT}/${p.tag.replace(/ /g, '-')}-${name.replace(/ /g, '-')}${PRACTICE ? '' : '-live'}.png` });
      // Sideways with the keypad up only a strip shows: the window scrolls there instead.
      const strip = p.h - (kb || 0) < 200;
      if (strip) t.push([T + name + ': the entry area is not squeezed away (' + r.room + ')', r.room > 60]);
      else t.push([T + name + ': button in sight, ' + JSON.stringify(r), r.on && r.hit && r.wide && r.bottom <= r.vis]);
      if (kb) await keypad(0);
    };
    for (const how of ['now', 'travel']) {
      await page.evaluate(({ WH }) => transferStockModal({ fromLoc: WH, toLoc: 'ev_k' }), { WH }); await page.waitForTimeout(500);
      await page.evaluate(how => document.querySelector(`#xfBody [data-xft="${how}"]`).click(), how); await page.waitForTimeout(200);
      const inp = `#xfBody .xf-in[data-book="${books[7].id}"]`;
      await page.locator(inp).scrollIntoViewIfNeeded(); await page.fill(inp, '3');
      if (p.kb) await seen('#xfGo', how + ' keypad up', p.kb);
      await seen('#xfGo', how + ' keypad down');
      if (how === 'now') {
        const q = evQty(books[7].id), up = p.kb && p.h - p.kb >= 200;
        if (up) await keypad(p.kb);   // pressed with the keypad still up
        await page.click('#xfGo'); await page.waitForTimeout(700); if (up) await keypad(0);
        t.push([T + 'Transfer moves the 3 books', evQty(books[7].id) === q + 3]);
      } else {
        await page.click('#xfGo'); await page.waitForTimeout(300);
        await page.fill('#xfStep2 [data-k="carrier"]', 'Narada Muni');
        await page.evaluate(() => document.activeElement.blur()); await page.waitForTimeout(400);   // on a phone the name box opens full screen until left
        if (p.kb) await seen('#xfGo', 'couriers keypad up', p.kb);
        await seen('#xfGo', 'couriers keypad down');
        const n = ships(); await page.click('#xfGo'); await page.waitForTimeout(700);
        for (let i = 0; i < 2 && ships() === n; i++) {   // practice: Check and Confirm comes last
          const b = await page.evaluate(() => { const b = [...document.querySelectorAll('#overlay.show .m-foot .btn-primary, .sure-ov .btn-primary')].filter(b => b.offsetParent && !b.disabled).pop(); if (b) b.setAttribute('data-t557', '1'); return !!b; });
          if (!b) break; await page.click('[data-t557]'); await page.waitForTimeout(700); }
        t.push([T + 'the last button sends the batch', ships() === n + 1]);
      }
      await page.evaluate(() => closeModal());
    }
    if (p.tag === 'desktop') { await page.evaluate(({ WH }) => transferStockModal({ fromLoc: WH, toLoc: 'ev_k' }), { WH }); await page.waitForTimeout(400);
      const h = await page.evaluate(() => getComputedStyle(document.querySelector('#modal')).maxHeight + ' ' + Math.round(document.querySelector('#modal').getBoundingClientRect().height));
      t.push([T + 'the window is as tall as before, screen less 40 (' + h + ')', / 860$/.test(h)]); }
    if (p.width >= 412 && p.h >= 700) {   // a window moved down by its title bar keeps its button in sight
      await page.evaluate(({ WH }) => transferStockModal({ fromLoc: WH, toLoc: 'ev_k' }), { WH }); await page.waitForTimeout(400);
      await page.evaluate(() => document.querySelector('#xfBody [data-xft="now"]').click()); await page.fill(`#xfBody .xf-in[data-book="${books[7].id}"]`, '3');
      const h = await page.evaluate(() => { const r = document.querySelector('#modal h3').getBoundingClientRect(); return { x: r.left + 30, y: r.top + r.height / 2 }; });
      await page.mouse.move(h.x, h.y); await page.mouse.down(); await page.mouse.move(h.x, h.y + 150, { steps: 5 }); await page.mouse.up(); await page.waitForTimeout(150);
      await seen('#xfGo', 'window moved down'); await page.evaluate(() => closeModal());
    }
    t.push([T + 'no page errors (' + errors.join(' | ') + ')', !errors.length]);
    await page.close();
  }
  await browser.close();
  let bad = 0; t.forEach(([n, ok]) => { if (!ok) bad++; console.log((ok ? '  ok  ' : '  FAIL ') + n); });
  console.log(bad ? bad + ' FAILED' : 'ALL PASS'); process.exit(bad ? 1 : 0);
})().catch(e => { console.error('STOPPED', e); process.exit(1); });
