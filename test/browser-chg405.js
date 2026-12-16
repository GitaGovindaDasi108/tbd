/* Optional, needs Playwright + Chromium: node test/browser-chg405.js (also b406)
   b405 (Gita, 13 Dec, live): "Change we owe" only with Paid in Full, gone for Partial Payment and Payment Pending. */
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
c({ action: 'adjustStockBulk', location: WH, items: [{ bookId: books[0].id, delta: 10 }, { bookId: books[1].id, delta: 10 }], override: true });
c({ action: 'adjustStockBulk', location: 'ev_k', items: [{ bookId: books[0].id, delta: 10 }], override: true });
c({ action: 'sell', saleId: 'Sone', location: 'ev_k', bookId: books[0].id, name: 'Govinda Dasa from the Sunday programme', phone: '+48 600 100 200', legs: [{ type: 'Cash', cur: 'PLN', amt: 30 }], override: true });
c({ action: 'sellBundle', keepBundleId: 'Btwo', location: 'ev_k', items: [{ bookId: books[0].id }, { bookId: books[0].id }, { bookId: books[1].id, pre: true }], extraDon: 10,
  legs: [{ type: 'Card', cur: 'PLN', amt: 100 }], override: true, name: 'Radha' });
c({ action: 'sellBundle', keepBundleId: 'Binr', location: 'ev_k', items: [{ bookId: books[0].id }, { bookId: books[0].id }, { bookId: books[0].id }],
  legs: [{ type: 'UPI', cur: 'INR', amt: 123450.5 }], override: true, name: 'Madhava Dasa' });
c({ action: 'sell', saleId: 'Spend', location: 'ev_k', bookId: books[0].id, pending: true, name: 'Ananta', legs: [{ type: 'Cash', cur: 'PLN', amt: 30 }], override: true });

const SHOT = process.env.SHOT || '/tmp';
(async () => {
  const browser = await chromium.launch();
  const t = [], saved = [];
  for (const vp of [{ width: 1150, height: 900, tag: '1150' }, { width: 390, height: 844, tag: '390' }]) {
    const page = await browser.newPage({ viewport: { width: vp.width, height: vp.height } });
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    await page.route('**/*', async route => {
      const url = route.request().url();
      if (url.includes('script.google.com')) {
        let p = {}; try { p = JSON.parse(route.request().postData() || '{}'); } catch (e) {}
        if (p.action === 'notices') return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ ok: true, result: { items: [], mail: '' } }) });
        if (p.action === 'setMyPref') { saved.push(p); return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ ok: true, result: { email: 'gita@example.com', name: 'Gita', prefs: { [p.key]: p.value }, universal: true, grants: [] } }) }); }
        return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(m.call(p)) });
      }
      if (url.startsWith('http://app.test/')) {
        const rel = new URL(url).pathname.replace(/^\/+/, '') || 'index.html';
        if (rel === 'config.js') return route.fulfill({ status: 200, contentType: 'text/javascript', body: fs.readFileSync(path.join(__dirname, 'config.test.js'), 'utf8').replace('CLASSIC_ADMIN: true', 'CLASSIC_ADMIN: true, PRACTICE_URL: "https://script.google.com/macros/s/TEST/exec"') });
        const f = path.join(ROOT, rel);
        if (fs.existsSync(f) && fs.statSync(f).isFile()) return route.fulfill({ status: 200, body: fs.readFileSync(f),
          contentType: f.endsWith('.html') ? 'text/html' : f.endsWith('.js') ? 'text/javascript' : undefined });
        return route.fulfill({ status: 404, body: '' });
      }
      return route.fulfill({ status: 204, body: '' });
    });
    const over = () => page.evaluate(() => [...document.querySelectorAll('#modal, #modal *, #toast, #toast *')]
      .filter(el => { const r = el.getBoundingClientRect(); if (!r.width) return false;
        return r.right > innerWidth + 1 || r.left < -1 || (el.scrollWidth > el.clientWidth + 1 && !/^(INPUT|SELECT|TEXTAREA)$/.test(el.tagName)); })
      .map(el => (el.id || el.tagName + '.' + String(el.className)).slice(0, 40)).slice(0, 6));
    await page.goto('http://app.test/index.html'); await page.waitForTimeout(2500);
    await page.evaluate(() => { ME = { email: 'gita@example.com', name: 'Gita', prefs: {}, universal: true, grants: [] };
      CONFIG.GOOGLE_CLIENT_ID = CONFIG.GOOGLE_CLIENT_ID || 'test-client'; SESSION.set('test-session'); });
    for (let i = 0; i < 20 && !(await page.evaluate(() => !!STATE)); i++) await page.waitForTimeout(300);
    await page.evaluate(() => goTo('event', 'ev_k')); await page.waitForTimeout(700);
    for (const kind of ['one', 'several']) {
      await page.evaluate(k => { const b = STATE.books.find(x => invQty('ev_k', x.id) > 0);
        if (k === 'one') saleModal({ bookId: b.id, loc: 'ev_k' }); else bundleModal(); }, kind).catch(() => {});
      await page.waitForTimeout(400);
      if (!(await page.$('#chgField'))) { t.push([vp.tag + ' ' + kind + ': window has Change We Owe', false]); await page.evaluate(() => closeModal()); continue; }
      const shown = () => page.$eval('#chgField', e => getComputedStyle(e).display !== 'none');
      const a = await shown();
      await page.$eval('#modal [data-pay="part"]', b => b.click()); await page.waitForTimeout(100); const b = await shown();
      await page.$eval('#modal [data-pay="none"]', b => b.click()); await page.waitForTimeout(100); const c = await shown();
      await page.$eval('#modal [data-pay="full"]', b => b.click()); await page.waitForTimeout(100); const d = await shown();
      const lbl = () => page.$eval('#nameLbl', e => e.textContent.trim());
      const n0 = await lbl();
      await page.$eval('#modal [data-pay="part"]', b => b.click()); await page.waitForTimeout(100); const n1 = await lbl();
      await page.$eval('#modal [data-pay="none"]', b => b.click()); await page.waitForTimeout(100); const n2 = await lbl();
      await page.$eval('#modal [data-pay="full"]', b => b.click()); await page.waitForTimeout(100);
      let n3 = 'Name *';   // b426: a red asterisk when required
      if (kind === 'one') { await page.$eval('#chgamt', e => { e.value = '5'; e.dispatchEvent(new Event('input', { bubbles: true })); }); await page.waitForTimeout(100); n3 = await lbl();
        await page.$eval('#chgamt', e => { e.value = ''; e.dispatchEvent(new Event('input', { bubbles: true })); }); }
      t.push([vp.tag + ' ' + kind + ' book(s): b406 "(optional)" only when the name is optional (' + [n0, n1, n2, n3] + ')', n0 === 'Name (optional)' && n1 === 'Name *' && n2 === 'Name *' && n3 === 'Name *']);
      t.push([vp.tag + ' ' + kind + ' book(s): Change We Owe shows for Paid in Full only (' + [a, b, c, d] + ')', a && !b && !c && d]);
      t.push([vp.tag + ' ' + kind + ': nothing spills out (' + (await over()).join(', ') + ')', !(await over()).length]);
      await page.evaluate(() => closeModal()); await page.waitForTimeout(200);
    }
    // b410: the Donation window has no Change We Owe (an older donation with some keeps it to clear it).
    await page.evaluate(() => donationModal()); await page.waitForTimeout(300);
    const dNew = await page.$('#chgamt');
    t.push([vp.tag + ' donation: b410 nothing spills out (' + (await over()).join(', ') + ')', !(await over()).length]);
    await page.evaluate(() => closeModal()); await page.waitForTimeout(150);
    await page.evaluate(() => donationModal({ saleId: 'x', location: 'ev_k', type: 'DONATION', legs: [], changeamt: 3, changecur: 'USD', ts: new Date().toISOString() })); await page.waitForTimeout(300);
    const dOld = await page.$('#chgamt');
    t.push([vp.tag + ' donation: b410 no Change We Owe on a new one, kept on one that has some (' + [!!dNew, !!dOld] + ')', !dNew && !!dOld]);
    await page.evaluate(() => closeModal()); await page.waitForTimeout(150);
    t.push([vp.tag + ': no page errors (' + errors.slice(0, 2) + ')', !errors.length]);
    await page.close();
  }
  await browser.close();
  let fails = 0;
  t.forEach(([n, ok]) => { if (!ok) fails++; console.log((ok ? '  ✓ ' : '  ✗ ') + n); });
  console.log(fails ? fails + ' FAILED' : 'browser-chg405: all ' + t.length + ' passed');
  process.exit(fails ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
