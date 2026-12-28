/* Optional, needs Playwright + Chromium: node test/browser-invleft569.js   (TBS_APP=file for another index.html)
   b569 (Gita, 23 Dec 2026: "Yes inventory always top left."): on desktop, whatever the boxes' heights, the inventory is
   the top left box at a region and an event, with no more gap than before; phones keep one column with it first.
   b671 (Gita, 28 Dec 2026: "Inventory is always the top left box everywhere"): at Global Level too, and at a season its
   Warehouse Overview. An order someone arranged for themselves is kept. */
const { chromium } = (()=>{ try{ return require('playwright'); }catch(e){ return require(require('child_process').execSync('npm root -g').toString().trim()+'/playwright'); } })();
const fs = require('fs'), path = require('path'), ROOT = path.join(__dirname, '..'), APP = process.env.TBS_APP || path.join(ROOT, 'index.html');
const m = require(ROOT + '/test/mini.js'); m.init();
const st = m.call({ action: 'getState' }).state, SA = st.activeSeason, R = st.regions[0].regionId, WH = st.regions[0].whLoc, B = st.books;
const c = p => { const r = m.call(Object.assign({ season: SA, by: 'Gita' }, p)); if (!r.ok) throw new Error(p.action + ': ' + r.error); return r; };
c({ action: 'createEvent', eventId: 'ev_k', name: 'Krakow', regionId: R });
for (const loc of [WH, 'ev_k', 'wh_hq']) c({ action: 'adjustStockBulk', location: loc, items: B.slice(0, 5).map(b => ({ bookId: b.id, delta: 40 })), override: true });
for (let i = 0; i < 6; i++) c({ action: 'sell', saleId: 's' + i, location: 'ev_k', bookId: B[i % 3].id, pending: i < 3, name: 'P' + i, phone: '+48 1234567', legs: [{ type: 'Cash', cur: 'PLN', amt: 30 }], override: true });
(async () => {
  const browser = await chromium.launch();
  const run = async z => {
    const t = [], page = await browser.newPage({ viewport: { width: z.w, height: z.h } }), errors = [];
    page.on('pageerror', e => errors.push(e.message)); page.on('dialog', d => d.accept());
    await page.route('**/*', async route => {
      const url = route.request().url();
      if (url.includes('script.google.com')) { let q = {}; try { q = JSON.parse(route.request().postData() || '{}'); } catch (e) {} return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(m.call(q)) }); }
      if (process.env.PRACTICE && url === 'http://app.test/config.js') return route.fulfill({ status: 200, contentType: 'text/javascript',   // PRACTICE=1: the practice space
        body: fs.readFileSync(path.join(__dirname, 'config.test.js'), 'utf8').replace('CLASSIC_ADMIN: true', 'CLASSIC_ADMIN: true, PRACTICE_URL: "https://script.google.com/macros/s/TEST/exec"') });
      if (url.startsWith('http://app.test/')) { const rel = new URL(url).pathname.replace(/^\/+/, '') || 'index.html', f = rel === 'index.html' ? APP : path.join(ROOT, rel === 'config.js' ? 'test/config.test.js' : rel);
        if (fs.existsSync(f) && fs.statSync(f).isFile()) return route.fulfill({ status: 200, body: fs.readFileSync(f), contentType: f.endsWith('.html') ? 'text/html' : f.endsWith('.js') ? 'text/javascript' : undefined });
        return route.fulfill({ status: 404, body: '' }); }
      return route.fulfill({ status: 204, body: '' }); });
    await page.goto('http://app.test/index.html' + (process.env.PRACTICE ? '?practice' : '')); await page.waitForTimeout(1500);
    for (const [lv, id] of [['region', R], ['event', 'ev_k'], ['season', null], ['Global Level', null]]) {
      await page.evaluate(([lv, id]) => lv === 'Global Level' ? switchSeason(HQ_ID) : goTo(lv, id || undefined), [lv, id]); await page.waitForTimeout(lv === 'Global Level' ? 1500 : 700);
      const r = await page.evaluate(box => {
        let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
        const boxes = () => [...document.querySelectorAll('.flow')].filter(f => f.offsetParent).flatMap(f => flowItems(f));
        const inv = () => boxes().find(k => boxKey(k) === box), out = { n: 0, right: 0, notTop: 0, spill: 0, gap: 0, first: '' };
        const look = () => { const k = inv(); if (!k) { out.none = 1; return; } out.n++; const r = k.getBoundingClientRect(), all = boxes().map(x => x.getBoundingClientRect());
          if (r.left > Math.min(...all.map(x => x.left)) + 2) out.right++;
          if (r.top > Math.min(...all.map(x => x.top)) + 2) out.notTop++;
          if (document.documentElement.scrollWidth > innerWidth + 1) out.spill++;
          const bottom = s => Math.max(0, ...all.filter(x => (x.left > innerWidth / 2) === s).map(x => x.bottom)); if (innerWidth > 900) out.gap = Math.max(out.gap, Math.round(Math.abs(bottom(true) - bottom(false)))); };
        look();
        for (let i = 0; i < 60; i++) {
          boxes().forEach(k => { const b = k.matches('.panel') ? k : k.querySelector('.panel') || k; let f = b.querySelector(':scope > .t-fill'); if (!f) { f = document.createElement('div'); f.className = 't-fill'; b.appendChild(f); } f.style.height = Math.round(rnd() * 600) + 'px'; });
          document.querySelectorAll('.flow').forEach(f => MAS_KEEP.delete(f)); foldRows(); look();
        }
        document.querySelectorAll('.t-fill').forEach(x => x.remove()); document.querySelectorAll('.flow').forEach(f => MAS_KEEP.delete(f)); foldRows();
        const hole = k => { const b = k.matches('.panel') ? k : k.querySelector('.panel') || k, l = [...b.children].filter(x => x.offsetParent).pop(); return Math.round(b.getBoundingClientRect().bottom - l.getBoundingClientRect().bottom); }; out.blank = Math.max(...boxes().map(hole)); out.boxes = boxes().map(boxKey).join(); return out;
      }, lv === 'season' ? 'warehouses' : 'inventory');
      t.push([`${z.tag}, ${lv}: inventory top ${z.w > 900 ? 'left' : ''} in ${r.n} layouts ` + JSON.stringify(r), r.n === 61 && !r.right && !r.notTop && !r.spill]);
      if (process.env.SHOT) await page.screenshot({ path: `${process.env.SHOT}/inv-${lv}-${z.w}.png`, fullPage: true });
    }
    const own = await page.evaluate(() => { const f = document.querySelector('#summaryFlow'), keep = ME;
      ME = Object.assign({}, ME, { prefs: { boxOrder: { summaryFlow: ['sumPayments', 'inventory', 'sumTodo'] } } }); foldRows();
      const o = flowItems(f).sort((a, b) => a.style.order - b.style.order).map(boxKey).slice(0, 3).join(); ME = keep; foldRows(); return o; });
    t.push([z.tag + ': an order someone arranged is kept (' + own + ')', own === 'sumPayments,inventory,sumTodo']);
    t.push([z.tag + ': no errors ' + errors.join(' | '), !errors.length]); await page.close(); return t;
  };
  const t = [].concat(...await Promise.all([{ tag: 'desktop', w: 1280, h: 900 }, { tag: 'wide desktop', w: 1680, h: 1000 }, { tag: 'iPhone', w: 390, h: 844 }, { tag: 'Android', w: 360, h: 740 }].map(run)));
  await browser.close(); t.forEach(([n, ok]) => console.log((ok ? 'PASS ' : 'FAIL ') + n));
  const bad = t.filter(x => !x[1]).length; console.log(bad ? bad + ' failed' : 'all ' + t.length + ' passed'); process.exitCode = bad ? 1 : 0;
})().catch(e => { console.error('STOPPED', e); process.exit(1); });
