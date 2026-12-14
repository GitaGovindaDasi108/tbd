/* Optional, needs Playwright + Chromium: node test/browser-sig403.js
   b403 (Gita, 13 Dec; practice): an electronic signature for receipts, drawn and switched on in the person's own Profile. */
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
    await page.goto('http://app.test/index.html?practice'); await page.waitForTimeout(2500);
    await page.evaluate(() => { ME = { email: 'gita@example.com', name: 'Gita', prefs: {}, universal: true, grants: [] };
      CONFIG.GOOGLE_CLIENT_ID = CONFIG.GOOGLE_CLIENT_ID || 'test-client'; SESSION.set('test-session'); });
    for (let i = 0; i < 20 && !(await page.evaluate(() => !!STATE)); i++) await page.waitForTimeout(300);
    await page.evaluate(() => goTo('event', 'ev_k')); await page.waitForTimeout(700);
    // Before any signature: the receipt has just the line.
    await page.evaluate(() => receiptModal('Sone')); await page.waitForTimeout(300);
    t.push([vp.tag + ': no signature yet: the receipt has none', await page.evaluate(() => !document.querySelector('#srxCard .srx-signame'))]);
    await page.evaluate(() => closeModal());
    // Profile: draw, tick, save.
    await page.evaluate(() => youModal()); await page.waitForTimeout(300);
    t.push([vp.tag + ': Profile has "Digital signature for receipts" with a box to type the name', await page.evaluate(() => /Digital signature for receipts/i.test(document.querySelector('#modal').innerText) && !!document.querySelector('#sigName') && !document.querySelector('canvas#sigPad'))]);
    await page.click('#sigSave'); await page.waitForTimeout(150);
    t.push([vp.tag + ': saving with no name asks for one', /Type the name you sign with/.test(await page.$eval('#modalErr', e => e.textContent))]);
    await page.fill('#sigName', 'Gita Govinda Dasi');
    t.push([vp.tag + ': the name shows as a signature while typing', await page.evaluate(() => !$('#sigPrev').hidden && $('#sigPrev').textContent === 'Gita Govinda Dasi')]);
    await page.check('#sigOn'); await page.waitForTimeout(100);
    await page.click('#sigSave'); await page.waitForTimeout(300);
    const last = saved[saved.length - 1] || {};
    t.push([vp.tag + ': saved as their own setting: on, the typed name', last.key === 'sig' && last.value.on === true && last.value.name === 'Gita Govinda Dasi' && !last.value.img]);
    t.push([vp.tag + ': nothing spills out of the Profile (' + (await over()).join(', ') + ')', !(await over()).length]);
    await page.screenshot({ path: SHOT + '/sig403-profile-' + vp.tag + '.png' });
    await page.evaluate(() => closeModal());
    await page.evaluate(() => receiptModal('Sone')); await page.waitForTimeout(300);
    t.push([vp.tag + ': the receipt now carries the signature above Authorised Signatory', await page.evaluate(() => !!document.querySelector('#srxCard .srx-signame') && /Digitally signed by Gita Govinda Dasi/.test(document.querySelector('#srxCard').innerText))]);
    t.push([vp.tag + ': …and its WhatsApp/Email text says it was signed', /Digitally signed by Gita Govinda Dasi/.test(await page.evaluate(() => rcptText()))]);
    t.push([vp.tag + ': nothing spills out of the receipt (' + (await over()).join(', ') + ')', !(await over()).length]);
    await page.screenshot({ path: SHOT + '/sig403-receipt-' + vp.tag + '.png' });
    await page.evaluate(() => closeModal());
    // Switched off: the receipt goes back to the plain line.
    await page.evaluate(() => { ME.prefs.sig.on = false; receiptModal('Sone'); }); await page.waitForTimeout(300);
    t.push([vp.tag + ': switched off in Profile: no signature', await page.evaluate(() => !document.querySelector('#srxCard .srx-signame'))]);
    await page.evaluate(() => { closeModal(); ME.prefs = {}; });
    t.push([vp.tag + ': no page errors (' + errors.slice(0, 2) + ')', !errors.length]);
    await page.close();
  }
  await browser.close();
  let fails = 0;
  t.forEach(([n, ok]) => { if (!ok) fails++; console.log((ok ? '  ✓ ' : '  ✗ ') + n); });
  console.log(fails ? fails + ' FAILED' : 'browser-sig403: all ' + t.length + ' passed');
  process.exit(fails ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
