/* Optional, needs Playwright + Chromium: node test/browser-b462.js
   b462 (practice): the pre-order spreadsheet list at an event, Mark paid, Hand over,
   and the setup window (Books › Pre-Order Spreadsheet) with its script. */
const { chromium } = (()=>{ try{ return require('playwright'); }catch(e){ return require(require('child_process').execSync('npm root -g').toString().trim()+'/playwright'); } })();
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..');
const m = require(ROOT + '/test/mini.js');
m.init();
const st = m.call({ action: 'getState' }).state, SA = st.activeSeason, B1 = st.books[0].id;
const A = p => m.call(Object.assign({ season: SA, by: 'Gita' }, p));
A({ action: 'createRegion', name: 'Delhi', currencies: 'INR,USD', regionId: 'rg_delhi', whLoc: 'wh_delhi' });
A({ action: 'createRegion', name: 'Mumbai', currencies: 'INR,USD', regionId: 'rg_mum', whLoc: 'wh_mum' });
A({ action: 'setPrices', regionId: 'rg_delhi', prices: { [B1]: { INR: 2500 } } });
A({ action: 'setPrices', regionId: 'rg_mum', prices: { [B1]: { INR: 2500 } } });
A({ action: 'createEvent', name: 'Mumbai Talk', regionId: 'rg_mum', eventId: 'ev_mt' });
A({ action: 'adjustStockBulk', location: 'ev_mt', items: [{ bookId: B1, delta: 5 }], override: true });
const KEY = A({ action: 'poSheetSet', seasonId: SA, bookId: B1, url: 'https://docs.google.com/spreadsheets/d/127x05oEh2nvcPjD9mheAhlIbAjy5_Fu7HqP3OcBI2gg/edit?gid=1576440545#gid=1576440545', title: 'Book Tour Pre-Orders' }).result.key;
const H = ['Timestamp', 'Your Legal Name', 'Your Spiritual Name (if initiated)', 'Your Email', 'Your Phone number', 'Number of books', 'I will pick up the book in this city', 'payment', 'Book Handed over', 'Remarks'];
const rows = [
  ['12/3/2026 23:01:35', 'Ritika Garg', 'Gopi mandala dasi', 'ritika.garg.longaddress.example@gmail.com', '8377849423', '1', 'Delhi', 'No', 'No', 'Will pay cash in Delhi'],
  ['12/5/2026 18:28:13', 'Deeksha Sharma', '', 'd@x.com', '7303072641', '2', 'Delhi', 'yes', 'No'],
  ['12/15/2026 21:58:12', 'Madhav Joshi', 'Madhav Carana Dasa', 'm@x.com', '9920434542', '1', 'Mumbai', 'No', 'No', 'Will pay in cash in Mumbai itself'],
  ['12/18/2026 0:09:42', 'Saanya Vasdev (paid via Pritesh Anand)', '', 'leena@example.com', '+44 7437499437 (paid via +91 8306581004)', '1', 'Surat']
];
const r0 = m.call({ action: 'poSheetSync', key: KEY, header: H, rows });
if (!r0.ok) throw new Error(r0.error);
const SHOT = process.env.SHOT || '/tmp';
(async () => {
  const browser = await chromium.launch();
  const t = [];
  for (const vp of [{ width: 1150, height: 900, tag: '1150' }, { width: 390, height: 844, tag: '390' }]) {
    const page = await browser.newPage({ viewport: { width: vp.width, height: vp.height }, deviceScaleFactor: 2 });
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    await page.route('**/*', async route => {
      const url = route.request().url();
      const J = o => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(o) });
      if (url.includes('script.google.com')) {
        let p = {}; try { p = JSON.parse(route.request().postData() || '{}'); } catch (e) {}
        return J(m.call(p));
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
    const overIn = sel => page.evaluate(sel => [...document.querySelectorAll(sel + ', ' + sel + ' *')]
      .filter(el => { const r = el.getBoundingClientRect(); if (!r.width) return false;
        return r.right > innerWidth + 1 || r.left < -1 || (el.scrollWidth > el.clientWidth + 1 && !/auto|scroll/.test(getComputedStyle(el).overflowX) && !/^(INPUT|SELECT|TEXTAREA)$/.test(el.tagName)); })
      .map(el => (el.id || el.tagName + '.' + String(el.className)).slice(0, 40)).slice(0, 6), sel);
    await page.goto('http://app.test/index.html?practice'); await page.waitForTimeout(2500);
    await page.evaluate(() => { ME = { email: 'gita@example.com', name: 'Gita Govinda', prefs: {}, universal: true, grants: [] };
      CONFIG.GOOGLE_CLIENT_ID = CONFIG.GOOGLE_CLIENT_ID || 'test-client'; SESSION.set('test-session'); renderAdmin(); });
    await page.evaluate(() => goTo('event', 'ev_mt')); await page.waitForTimeout(800);
    const shown = await page.evaluate(() => getComputedStyle(document.querySelector('#poSheetPanel')).display !== 'none');
    const lines = await page.$$eval('#poList .po-item', els => els.map(e => e.querySelector('.po-name').textContent));
    t.push([vp.tag + ': the list shows at a Mumbai event with every open pre-order (' + lines.join(' | ') + ')', shown && (vp.tag === '1150' ? lines.length === 4 && /Madhav/.test(lines[0]) : lines.length === 3)]);
    await page.evaluate(() => document.querySelector('#poSheetPanel').scrollIntoView());
    await page.waitForTimeout(200);
    t.push([vp.tag + ': nothing overflows in the list (' + await overIn('#poSheetPanel') + ')', !(await overIn('#poSheetPanel')).length]);
    await page.locator('#poSheetPanel').screenshot({ path: SHOT + '/tbs-b462-list-' + vp.tag + '.png' });
    await page.fill('#poSearch', 'ritika'); await page.waitForTimeout(150);
    t.push([vp.tag + ': search finds by name', (await page.$$('#poList .po-item')).length === 1]);
    await page.fill('#poSearch', ''); await page.waitForTimeout(150);
    if (vp.tag === '1150') {
      await page.click('#poList .po-item:first-child [data-act="popaid"]'); await page.waitForTimeout(300);
      await page.selectOption('#mpType', { index: 1 }); await page.click('#mpSave'); await page.waitForTimeout(1200);
      await page.click('#poList .po-item:first-child [data-act="pohand"]'); await page.waitForTimeout(300);
      t.push([vp.tag + ': nothing overflows in Hand over (' + await overIn('#modal') + ')', !(await overIn('#modal')).length]);
      await page.screenshot({ path: SHOT + '/tbs-b462-handover-' + vp.tag + '.png' });
      await page.click('#modal .opt[data-src="ev_mt"]'); await page.waitForTimeout(1200);
      const mj = await page.evaluate(() => poItems().find(x => /Madhav/.test(x.name)));
      t.push([vp.tag + ': Madhav marked paid and handed over from the event', !!mj && mj.paid === 1 && mj.handed === 1]);
    }
    await page.evaluate(() => poSheetModal()); await page.waitForTimeout(500);
    t.push([vp.tag + ': nothing overflows in the setup window (' + await overIn('#modal') + ')', !(await overIn('#modal')).length]);
    await page.screenshot({ path: SHOT + '/tbs-b462-setup-' + vp.tag + '.png' });
    await page.click('#modal [data-po-script]'); await page.waitForTimeout(800);
    const scr = await page.$eval('#poScriptBox', b => b.value);
    t.push([vp.tag + ': the script carries the key, the server and the tab', scr.includes(KEY) && scr.includes("SHEET_GID = '1576440545'") && /APP_URL = 'https:/.test(scr)]);
    t.push([vp.tag + ': nothing overflows in the script window (' + await overIn('#modal') + ')', !(await overIn('#modal')).length]);
    await page.screenshot({ path: SHOT + '/tbs-b462-script-' + vp.tag + '.png' });
    t.push([vp.tag + ': no page errors (' + errors.join(' | ').slice(0, 200) + ')', !errors.length]);
    await page.close();
  }
  await browser.close();
  let bad = 0;
  t.forEach(([n, ok]) => { if (!ok) bad++; console.log((ok ? '  ok  ' : '  FAIL ') + n); });
  console.log(bad ? bad + ' failed' : 'all ' + t.length + ' passed');
  process.exitCode = bad ? 1 : 0;
})();
