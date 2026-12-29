/* Optional, needs Playwright + Chromium: node test/browser-entrybox685.js   (SHOT=dir for pictures, LIVE=1 live, ONLY=320 one size)
   b685 (Gita, 29 Dec 2026): Transfer's number boxes hold four digits, and every row lines up under its heading. */
const { chromium } = (()=>{ try{ return require('playwright'); }catch(e){ return require(require('child_process').execSync('npm root -g').toString().trim()+'/playwright'); } })();
const fs = require('fs'), path = require('path'), ROOT = path.join(__dirname, '..');
const m = require(ROOT + '/test/mini.js'); m.init(); m.ev('setXferPre_(true)');
global.Utilities.getUuid = () => Math.random().toString(36).slice(2, 10) + Math.random().toString(36).slice(2, 10) + '-0000-0000';
const LIVE = !!process.env.LIVE, SHOT = process.env.SHOT || '';
const st = m.call({ action: 'getState' }).state, SA = st.activeSeason;
const c = p => { const r = m.call(Object.assign({ season: SA, by: 'Gita' }, p)); if (!r.ok) throw new Error(p.action + ': ' + r.error); return r; };
const R = st.regions[0].regionId, WH = st.regions[0].whLoc, books = st.books.filter(b => !b.partnerId), B = books[0].id;
['ev_a', 'ev_b'].forEach((e, i) => c({ action: 'createEvent', eventId: e, name: ['Krakow Ratha-yatra', 'Warsaw Janmastami'][i], regionId: R }));
// Four digits on the shelf at both ends, so the widest number there can be is in every column.
c({ action: 'adjustStockBulk', location: WH, items: books.map(b => ({ bookId: b.id, delta: 9999 })), override: true });
c({ action: 'transferMulti', moves: books.map(b => ({ from: WH, to: 'ev_a', bookId: b.id, qty: 4000 })), movePrefix: 'M0' });
const SIZES = [['iPhone', 390, 664], ['iPhone SE', 320, 568], ['small Android', 360, 640], ['Android', 412, 780], ['desktop', 1300, 900]].filter(s => !process.env.ONLY || String(s[1]) === process.env.ONLY);
let bad = 0; const ck = (n, ok, more) => { if (!ok) bad++; console.log((ok ? '  ok  ' : '  FAIL ') + n + (ok || more === undefined ? '' : ' ' + JSON.stringify(more).slice(0, 700))); };
(async () => {
  const browser = await chromium.launch();
  for (const [tag, width, height] of SIZES) {
    const page = await browser.newPage({ viewport: { width, height }, hasTouch: width < 900, deviceScaleFactor: SHOT ? 2 : 1 });
    const errors = []; page.on('pageerror', e => errors.push(e.message)); page.on('dialog', d => d.accept());
    await page.route('**/*', async route => {
      const url = route.request().url(), J = b => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(b) });
      if (url.includes('script.google.com')) { let q = {}; try { q = JSON.parse(route.request().postData() || '{}'); } catch (e) {}
        if (/^(notices|expOptions|expList|peopleDir|supportInfo|supportList|stockReqPeople|stockReqPlaces|pushKey|pushSub|permGet|setMyPref|placeMeta)$/.test(q.action)) return J({ ok: true, result: q.action === 'notices' ? { items: [], mine: [] } : [] });
        return J(m.call(q)); }
      if (url.startsWith('http://app.test/')) { const rel = new URL(url).pathname.replace(/^\/+/, '') || 'index.html';
        if (rel === 'config.js') return route.fulfill({ status: 200, contentType: 'text/javascript', body: fs.readFileSync(path.join(__dirname, 'config.test.js'), 'utf8').replace('CLASSIC_ADMIN: true', 'CLASSIC_ADMIN: false, PRACTICE_URL: "https://script.google.com/macros/s/TEST/exec"') });
        const f = rel === 'index.html' && process.env.INDEX ? process.env.INDEX : path.join(ROOT, rel); if (fs.existsSync(f) && fs.statSync(f).isFile()) return route.fulfill({ status: 200, body: fs.readFileSync(f), contentType: f.endsWith('.js') ? 'text/javascript' : f.endsWith('.html') ? 'text/html' : undefined });
        return route.fulfill({ status: 404, body: '' }); }
      return route.fulfill({ status: 204, body: '' }); });
    await page.goto('http://app.test/index.html' + (LIVE ? '' : '?practice')); await page.waitForTimeout(1800);
    const go = async (k, id) => { await page.evaluate(([k, id]) => { closeModal(); goTo(k, id); }, [k, id]); await page.waitForTimeout(500); };
    await page.evaluate(() => { ME = { email: 'gita@example.com', name: 'Gita Govinda', prefs: {}, universal: true, grants: [], seesPeople: true, dev: true };
      CONFIG.GOOGLE_CLIENT_ID = CONFIG.GOOGLE_CLIENT_ID || 'test-client'; SESSION.set('test-session'); renderAll(); });
    const T = tag + ' ' + width + ': ';
    const look = async (n, sel) => {
      await page.evaluate(() => document.querySelectorAll('#modal .xf-shbody[hidden]').forEach(e => { e.hidden = false; }));
      const r = await page.evaluate(sel => { const M = document.querySelector('#modal'), tb = M.querySelector(sel); if (!tb) return null;
        tb.querySelectorAll('.bulk-row input').forEach(i => { i.value = '3888'; i.dispatchEvent(new Event('input', { bubbles: true })); });
        const box = e => e.getBoundingClientRect(), H = [...tb.querySelector('.bulk-head').children].map(box), rows = [...tb.querySelectorAll('.bulk-row')];
        const off = [], cut = []; rows.forEach(x => [...x.children].forEach((e, i) => { const q = box(e); if (Math.abs(q.left - H[i].left) > 1 || Math.abs(q.right - H[i].right) > 1) off.push(x.textContent.trim().slice(0, 24) + i); }));
        const c = document.createElement('canvas').getContext('2d');
        rows.forEach(x => { const i = x.querySelector('input'), z = getComputedStyle(i); c.font = z.font; if (c.measureText('8888').width > i.clientWidth - parseFloat(z.paddingLeft) - parseFloat(z.paddingRight)) cut.push(i.clientWidth); });
        const spill = [...tb.querySelectorAll('.bulk-head span, .bulk-row > div')].filter(e => e.scrollWidth > e.clientWidth + 1).map(e => e.textContent.trim().slice(0, 30));
        const B = M.querySelector('.m-body'); return { rows: rows.length, off: off.slice(0, 5), cut: cut.slice(0, 3), spill: [...new Set(spill)].slice(0, 6), over: B.scrollWidth - B.clientWidth, w: Math.round(box(rows[0].querySelector('input')).width) }; }, sel);
      ck(T + n + ': rows line up, 4 digits fit (box ' + (r && r.w) + ' px)', r && r.rows > 2 && !r.off.length && !r.cut.length && !r.spill.length && r.over <= 0, r);
      if (SHOT) { await page.evaluate(sel => { const M = document.querySelector('#modal'), x = [...M.querySelectorAll(sel + ' .bulk-row')].find(e => /Govardhana/.test(e.textContent)); if (x) x.scrollIntoView({ block: 'center' }); }, sel); await page.waitForTimeout(150); await page.screenshot({ path: `${SHOT}/${n.replace(/ /g, '-')}-${width}.png` }); } };
    await go('region', R); await page.evaluate(([a, b]) => transferStockModal({ fromLoc: a, toLoc: b }), [WH, 'ev_a']); await page.waitForTimeout(500); await look('Transfer', '#xfBody .xf-tbl');
    await go('event', 'ev_a'); await page.evaluate(() => transferStockModal({ rc: 'ev_a' })); await page.waitForTimeout(400); await page.click('#xfRcWh'); await page.waitForTimeout(400); await look('Reconcile', '#xfBody .xf-tbl');
    await go('region', R); await page.evaluate(WH => addStockMultiModal({ xf: true, fromLoc: WH, toLoc: 'ev_a' }), WH); await page.waitForTimeout(400);
    await page.evaluate(() => { const i = document.querySelectorAll('#mdBody .pp-in'); i[i.length - 1].focus(); }); await page.waitForTimeout(200);
    await page.evaluate(() => { const l = [...document.querySelectorAll('#mdBody .pp-list')].filter(x => !x.hidden).pop(), r = l.querySelector('[data-loc="ev_b"]'); ['mousedown', 'click'].forEach(k => r.dispatchEvent(new MouseEvent(k, { bubbles: true, cancelable: true }))); }); await page.waitForTimeout(400);
    await page.evaluate(() => { const n = document.querySelector('#mdBody [data-shall="on"][value=""]'); if (n) n.click(); }); await page.click('#mdNext'); await page.waitForTimeout(500); await look('Multiple Destinations', '#mdBody .xf-tbl');
    ck(T + 'no page errors', !errors.length, errors); await page.close();
  }
  await browser.close(); console.log(bad ? bad + ' FAILED' : 'ALL PASS'); process.exit(bad ? 1 : 0);
})();
