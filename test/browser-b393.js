/* Optional, needs Playwright + Chromium: node test/browser-b393.js
   b393 (practice): an India-standard receipt for each sale, from the Sales Log and right after a sale, nothing overflows. */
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
  const t = [];
  for (const vp of [{ width: 1150, height: 900, tag: '1150' }, { width: 390, height: 844, tag: '390' }]) {
    const page = await browser.newPage({ viewport: { width: vp.width, height: vp.height } });
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    await page.route('**/*', async route => {
      const url = route.request().url();
      if (url.includes('script.google.com')) {
        let p = {}; try { p = JSON.parse(route.request().postData() || '{}'); } catch (e) {}
        if (p.action === 'notices') return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ ok: true, result: { items: [], mail: '' } }) });
        if (p.action === 'setMyPref') return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ ok: true, result: null }) });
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
    await page.goto('http://app.test/index.html?practice'); await page.waitForTimeout(2500);
    await page.evaluate(() => { ME = { email: 'gita@example.com', name: 'Gita', prefs: {}, universal: true, grants: [] };
      CONFIG.GOOGLE_CLIENT_ID = CONFIG.GOOGLE_CLIENT_ID || 'test-client'; SESSION.set('test-session'); });
    for (let i = 0; i < 20 && !(await page.evaluate(() => !!STATE)); i++) await page.waitForTimeout(300);
    await page.evaluate(() => goTo('event', 'ev_k')); await page.waitForTimeout(700);
    // One book: open its drop-down in the Sales Log, then the receipt.
    await page.evaluate(() => { OPEN.add('Sone'); renderAll(); });
    await page.waitForTimeout(300);
    const btn = await page.$('#log [data-act="receipt"][data-id="Sone"], [data-act="receipt"][data-id="Sone"]');
    t.push([vp.tag + ': the sale\'s drop-down has 🧾 Issue Receipt', !!btn]);
    if (btn) await btn.click(); else await page.evaluate(() => receiptModal('Sone'));
    await page.waitForTimeout(400);
    let txt = await page.evaluate(() => rcptText());
    t.push([vp.tag + ': one-book receipt has number, place, buyer, book, total, paid with (' + JSON.stringify(txt) + ')',
      /Receipt No\.: SONE/.test(txt) && /Date: \d\d\/\d\d\/2026/.test(txt) && /Place of Sale: Krakow/.test(txt) && /Received from: Govinda/.test(txt) && /Phone: \+48 600 100 200/.test(txt)
      && /1\. Sri Radha \(English\) · 1 × 30 zł = 30 zł/.test(txt) && /Total: 30 zł/.test(txt) && /Payment Mode: Cash/.test(txt) && /Thank you!/.test(txt)]);
    t.push([vp.tag + ': WhatsApp goes to the buyer\'s number', await page.evaluate(() => document.getElementById('modal').dataset.srxPhone === '48600100200')]);
    t.push([vp.tag + ': nothing in the one-book receipt overflows (' + await over() + ')', !(await over()).length]);
    await page.screenshot({ path: SHOT + '/tbs-b393-one-' + vp.tag + '.png' });
    await page.evaluate(() => closeModal());
    // Several books with a pre-order and an extra donation.
    await page.evaluate(() => receiptModal('', 'Btwo')); await page.waitForTimeout(400);
    txt = await page.evaluate(() => rcptText());
    t.push([vp.tag + ': multi-book receipt lists each title with ×, the pre-order and the donation (' + JSON.stringify(txt) + ')',
      /Sri Radha \(English\) · 2 × 30 zł = 60 zł/.test(txt) && /\(pre-order\)/.test(txt) && /3\. Donation · 10 zł/.test(txt) && /Total: 100 zł/.test(txt)]);
    t.push([vp.tag + ': nothing in the multi-book receipt overflows (' + await over() + ')', !(await over()).length]);
    await page.screenshot({ path: SHOT + '/tbs-b393-multi-' + vp.tag + '.png' });
    await page.evaluate(() => closeModal());
    await page.evaluate(() => receiptModal('', 'Binr')); await page.waitForTimeout(300);
    txt = await page.evaluate(() => rcptText());
    t.push([vp.tag + ': rupees grouped the Indian way with the total in words (' + JSON.stringify(txt) + ')',
      /Total: ₹1,23,450\.50/.test(txt) && /Rupees One Lakh Twenty Three Thousand Four Hundred Fifty and Fifty Paise Only/.test(txt) && /Payment Mode: UPI/.test(txt)]);
    t.push([vp.tag + ': nothing in the rupee receipt overflows (' + await over() + ')', !(await over()).length]);
    await page.screenshot({ path: SHOT + '/tbs-b393-inr-' + vp.tag + '.png' });
    await page.evaluate(() => closeModal());
    await page.evaluate(() => receiptModal('Spend')); await page.waitForTimeout(300);
    txt = await page.evaluate(() => rcptText());
    t.push([vp.tag + ': a pending sale says what is still to pay (' + JSON.stringify(txt) + ')', /Balance Due: 30/.test(txt) && !/Payment Mode/.test(txt)]);
    await page.evaluate(() => closeModal());
    // Right after a sale: the note carries a Receipt button that opens it.
    await page.evaluate(() => toastReceipt('Sale recorded', 'Sone', '')); await page.waitForTimeout(400);
    t.push([vp.tag + ': "Sale recorded" note does not overflow (' + await over() + ')', !(await over()).length]);
    await page.screenshot({ path: SHOT + '/tbs-b393-toast-' + vp.tag + '.png' });
    await page.click('#toast [data-act="receipt"]'); await page.waitForTimeout(400);
    t.push([vp.tag + ': its 🧾 Receipt button opens the receipt', await page.evaluate(() => !!document.getElementById('srxCard'))]);
    await page.evaluate(() => closeModal());
    // A real sale through the Sell window shows the button.
    const sold = await page.evaluate(async () => { const b = STATE.books.find(x => invQty('ev_k', x.id) > 0); if (!b) return 'no stock';
      saleModal({ bookId: b.id, loc: 'ev_k' }); await new Promise(r => setTimeout(r, 400));
      const amt = document.querySelector('#modal input[type="number"], #modal input[inputmode="decimal"]'); if (amt) { amt.value = '30'; amt.dispatchEvent(new Event('input', { bubbles: true })); }
      const go = [...document.querySelectorAll('#modal .m-foot .btn-primary')].pop(); go && go.click();
      await new Promise(r => setTimeout(r, 400));
      return document.getElementById('modalErr') && document.getElementById('modalErr').textContent || document.getElementById('toast').innerHTML; });
    t.push([vp.tag + ': recording a sale in the Sell window shows 🧾 Receipt (' + String(sold).slice(0, 120) + ')', /data-act="receipt"/.test(sold)]);
    t.push([vp.tag + ': no page errors (' + errors.slice(0, 2) + ')', !errors.length]);
    await page.close();
  }
  await browser.close();
  let fails = 0;
  t.forEach(([n, ok]) => { if (!ok) fails++; console.log((ok ? '  ✓ ' : '  ✗ ') + n); });
  console.log(fails ? fails + ' FAILED' : 'browser-b393: all ' + t.length + ' passed');
  process.exit(fails ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
