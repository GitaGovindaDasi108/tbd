/* Optional, needs Playwright + Chromium: node test/browser-b349.js
   b350 (Gita: "a one-time merge of the duplicates"): a new name
   written differently from one already in the app (capitals, spaces,
   punctuation, accents) asks first: use the one there, or add anyway.
   Checked on the LIVE page at phone and desktop widths. */
const { chromium } = (()=>{ try{ return require('playwright'); }catch(e){ return require(require('child_process').execSync('npm root -g').toString().trim()+'/playwright'); } })();
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..');
const m = require(ROOT + '/test/mini.js');
m.init();
const st = m.call({ action: 'getState' }).state, SA = st.activeSeason;
const c = (p, season) => { const r = m.call(Object.assign({ season: season || SA }, p)); if (!r.ok) throw new Error(p.action + ': ' + r.error); return r; };
const R0 = st.regions[0];
c({ action: 'setPayTypes', kind: 'region', id: R0.regionId, types: ['Cash', 'Card', 'GPay', 'Other', 'Gift'] });
c({ action: 'createEvent', eventId: 'ev_fest', name: 'Madurai Fest', regionId: R0.regionId });
c({ action: 'setPayTypes', kind: 'event', id: 'ev_fest', types: ['Cash', 'Card'] });
const BK = st.books.filter(b => !b.partnerId)[0].id;
c({ action: 'adjustStockBulk', location: R0.whLoc, items: [{ bookId: BK, delta: 5 }], override: true });
c({ action: 'setPayTypeCurrency', type: 'Gpay', cur: 'PLN' });
c({ action: 'setPayTypes', kind: 'event', id: 'ev_fest', types: ['Cash', 'Gpay'] });
c({ action: 'sell', saleId: 'g1', location: R0.whLoc, bookId: BK, legs: [{ type: 'Gpay', cur: 'PLN', amt: 20 }], override: true });
const SHOT = process.env.SHOT || '';
(async () => {
  const browser = await chromium.launch();
  const t = [], errors = [];
  for (const W of [390, 1150]) {
    const page = await browser.newPage({ viewport: { width: W, height: 900 } });
    page.on('pageerror', e => errors.push(W + ': ' + e.message));
    page.on('dialog', d => d.accept());
    await page.route('**/*', async route => {
      const url = route.request().url();
      if (url.includes('script.google.com')) {
        let p = {}; try { p = JSON.parse(route.request().postData() || '{}'); } catch (e) {}
        return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(m.call(p)) });
      }
      if (url.startsWith('http://app.test/')) {
        const rel = new URL(url).pathname.replace(/^\/+/, '') || 'index.html';
        if (rel === 'config.js') return route.fulfill({ status: 200, contentType: 'text/javascript', body: fs.readFileSync(path.join(__dirname, 'config.test.js'), 'utf8') });
        const f = path.join(ROOT, rel);
        if (fs.existsSync(f) && fs.statSync(f).isFile())
          return route.fulfill({ status: 200, body: fs.readFileSync(f), contentType: f.endsWith('.html') ? 'text/html' : f.endsWith('.js') ? 'text/javascript' : undefined });
        return route.fulfill({ status: 404, body: '' });
      }
      return route.fulfill({ status: 204, body: '' });
    });
        await page.goto('http://app.test/index.html'); await page.waitForTimeout(3500);
    const txt = await page.evaluate(() => { const o = document.querySelector('.sure-ov'); return o ? o.querySelector('.m-body').textContent : ''; });
    if (W === 390) {
      t.push(['the owner is asked to merge Gpay into GPay', /Merge the payment type “Gpay” into “GPay”/.test(txt)]);
      const bad = await page.evaluate(() => [...document.querySelectorAll('.sure-ov .modal, .sure-ov .modal *')].filter(el => el.getBoundingClientRect().right > innerWidth + 1).length);
      t.push(['the question fits a phone', bad === 0]);
      if (SHOT) await page.screenshot({ path: SHOT + '/b350-merge-390.png' });
      await page.click('.sure-ov [data-sure="1"]'); await page.waitForTimeout(1500);
      const st = m.call({ action: 'getState', season: SA }).state;
      t.push(['Merge: the sale says GPay, Gpay gone from the event and the currencies', st.sales.find(x => x.saleId === 'g1').p1type === 'GPay'
        && st.events.find(e => e.eventId === 'ev_fest').payTypes.join(',') === 'Cash,GPay' && !('Gpay' in (st.payTypeCur || {}))]);
    } else t.push(['once merged it is never asked again', txt === '']);
    await page.close();
  }
  await browser.close();
  t.push(['no page errors', errors.length === 0, errors.slice(0, 3)]);
  let bad = 0;
  t.forEach(([n, ok, x]) => { if (!ok) bad++; console.log((ok ? '  ok  ' : '  FAIL ') + n + (ok || x === undefined ? '' : '  → ' + JSON.stringify(x))); });
  console.log(bad ? 'browser-b350: ' + bad + ' of ' + t.length + ' failed' : 'browser-b350: all ' + t.length + ' passed');
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
