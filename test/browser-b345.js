/* Optional, needs Playwright + Chromium: node test/browser-b345.js
   b345 (practice): carriers with tick boxes on a shipment, their lists
   editable while the books travel, checked at phone and desktop widths. */
const { chromium } = (()=>{ try{ return require('playwright'); }catch(e){ return require(require('child_process').execSync('npm root -g').toString().trim()+'/playwright'); } })();
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..');
const m = require(ROOT + '/test/mini.js');
m.init();
const st = m.call({ action: 'getState' }).state, SA = st.activeSeason;
const c = (p, season) => { const r = m.call(Object.assign({ season: season || SA }, p)); if (!r.ok) throw new Error(p.action + ': ' + r.error); return r; };
const R0 = st.regions[0];
const BK = st.books.filter(b => !b.partnerId).slice(0, 3).map(b => b.id);
c({ action: 'adjustStockBulk', location: R0.whLoc, items: BK.map(b => ({ bookId: b, delta: 30 })), override: true });
c({ action: 'createRegion', regionId: 'rg_mad', whLoc: 'wh_mad', name: 'Madurai', currencies: 'INR' });
c({ action: 'sendShipment', shipId: 'sh_b345', mode: 'devotee', fromRegion: R0.regionId, toRegion: 'rg_mad', toLoc: 'wh_mad', carrier: 'Several devotees',
    items: [{ bookId: BK[0], qty: 19 }, { bookId: BK[1], qty: 23 }, { bookId: BK[2], qty: 2 }] });
const ship = () => m.call({ action: 'getState', season: SA }).state.shipments.find(s => s.shipId === 'sh_b345') || {};
const SHOT = process.env.SHOT || '/tmp';
(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1150, height: 900 } });
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('dialog', d => d.accept());
  const ROUTE = async route => {
    const url = route.request().url();
    if (url.includes('script.google.com')) {
      let p = {}; try { p = JSON.parse(route.request().postData() || '{}'); } catch (e) {}
      return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(m.call(p)) });
    }
    if (url.startsWith('http://app.test/')) {
      const rel = new URL(url).pathname.replace(/^\/+/, '') || 'index.html';
      if (rel === 'config.js') return route.fulfill({ status: 200, contentType: 'text/javascript',
        body: fs.readFileSync(path.join(__dirname, 'config.test.js'), 'utf8').replace('CLASSIC_ADMIN: true', 'CLASSIC_ADMIN: false, PRACTICE_URL: "https://script.google.com/macros/s/TEST/exec"') });
      const f = path.join(ROOT, rel);
      if (fs.existsSync(f) && fs.statSync(f).isFile())
        return route.fulfill({ status: 200, body: fs.readFileSync(f),
          contentType: f.endsWith('.html') ? 'text/html' : f.endsWith('.js') ? 'text/javascript' : undefined });
      return route.fulfill({ status: 404, body: '' });
    }
    return route.fulfill({ status: 204, body: '' });
  };
  await page.route('**/*', ROUTE);
  const t = [];
  const overflow = () => page.evaluate(() => {
    const bad = [];
    document.querySelectorAll('#modal *, .sh-card *').forEach(el => {
      const r = el.getBoundingClientRect(); if (!r.width) return;
      if (r.right > innerWidth + 1) bad.push(String(el.className || el.tagName));
    });
    return bad.slice(0, 5);
  });
  const openCard = () => page.evaluate(() => { const d = document.querySelector('#modal details[data-sh="sh_b345"]'); if (d) d.open = true; });
  try {
    await page.goto('http://app.test/index.html?practice'); await page.waitForTimeout(2500);
    await page.evaluate(() => goTo('region', 'rg_mad')); await page.waitForTimeout(600);
    await page.evaluate(() => shipmentsModal()); await page.waitForTimeout(400);
    await openCard();
    t.push(['the shipment card has a Carriers button (practice)', !!(await page.$('#modal [data-act="shparts"]'))]);
    await page.click('#modal [data-act="shparts"]'); await page.waitForTimeout(300);
    const fill = async (i, name, phone, qs) => {
      const box = (await page.$$('#modal .cp-box'))[i];
      await (await box.$('.cp-nm')).fill(name); await (await box.$('.cp-ph')).fill(phone);
      const ins = await box.$$('.cp-q'); for (let k = 0; k < qs.length; k++) await ins[k].fill(qs[k] ? String(qs[k]) : '');
    };
    await fill(0, 'Radha Devi', '+91 98765 43210', [5, 0, 0]);
    await page.click('#cpAdd'); await page.waitForTimeout(100);
    await fill(1, 'Madhava Das', '', [0, 10, 2]);
    const left = await page.textContent('#cpLeft');
    t.push(['the editor shows what is not given to a carrier yet (' + left.trim() + ')', /14/.test(left) && /13/.test(left)]);
    await page.setViewportSize({ width: 390, height: 844 }); await page.waitForTimeout(200);
    const o1 = await overflow();
    t.push(['Carriers editor fits on a phone (' + o1.join(', ') + ')', !o1.length]);
    await page.screenshot({ path: SHOT + '/b345-editor-phone.png' });
    await page.setViewportSize({ width: 1150, height: 900 }); await page.waitForTimeout(200);
    const o1d = await overflow();
    t.push(['Carriers editor fits on desktop (' + o1d.join(', ') + ')', !o1d.length]);
    await page.screenshot({ path: SHOT + '/b345-editor-desktop.png' });
    await page.click('#cpSave'); await page.waitForTimeout(1200);
    const s1 = ship();
    t.push(['the carriers are saved with their books', (s1.parts || []).length === 2 && s1.parts[1].items[BK[1]] === 10]);
    await openCard(); await page.waitForTimeout(200);
    const boxes = await page.$$eval('#modal .sh-pt input[type=checkbox]', a => a.length);
    t.push(['each carrier has a tick box on the shipment (' + boxes + ')', boxes === 2]);
    const un = await page.$eval('#modal .sh-pt-un', e => e.textContent).catch(() => '');
    t.push(['the card says what no carrier has yet (' + un.trim() + ')', /14/.test(un)]);
    // Promised 5, took 4: edit again.
    await page.click('#modal [data-act="shparts"]'); await page.waitForTimeout(300);
    const first = (await page.$$('#modal .cp-box'))[0];
    await (await first.$$('.cp-q'))[0].fill('4');
    await page.click('#cpSave'); await page.waitForTimeout(1200);
    t.push(["a carrier's list can be changed while in transit", ship().parts[0].items[BK[0]] === 4]);
    // Radha arrives: tick her box.
    await openCard();
    await page.click('#modal .sh-pt input[data-part]'); await page.waitForTimeout(300);
    await page.click('.sure-ov [data-sure="1"]'); await page.waitForTimeout(1500);
    const s2 = ship();
    const inv = m.call({ action: 'getState', season: SA }).state.inventory.find(i => i.location === 'wh_mad' && i.bookId === BK[0]);
    t.push(['ticking Radha brings her 4 books in', !!s2.parts[0].at && !!inv && inv.qty === 4]);
    t.push(['…and the shipment stays in transit (' + s2.status + ')', s2.status === 'PARTIAL']);
    await page.evaluate(() => { closeModal(); shipmentsModal(); }); await page.waitForTimeout(400);
    await openCard();
    const ticked = await page.$$eval('#modal .sh-pt input', a => a.map(i => i.checked + '/' + i.disabled));
    t.push(['Radha shows ticked, Madhava not yet (' + ticked.join(' ') + ')', ticked[0] === 'true/true' && ticked[1] === 'false/false']);
    const o2 = await overflow();
    t.push(['shipment card fits on desktop (' + o2.join(', ') + ')', !o2.length]);
    await page.screenshot({ path: SHOT + '/b345-card-desktop.png' });
    await page.setViewportSize({ width: 390, height: 844 }); await page.waitForTimeout(200);
    const o3 = await overflow();
    t.push(['shipment card fits on a phone (' + o3.join(', ') + ')', !o3.length]);
    await page.screenshot({ path: SHOT + '/b345-card-phone.png' });
  } catch (e) { t.push(['STOPPED: ' + e.message, false]); }
  try {
    const p2 = await browser.newPage({ viewport: { width: 1150, height: 900 } });
    await p2.route('**/*', ROUTE);
    await p2.goto('http://app.test/index.html'); await p2.waitForTimeout(2500);
    await p2.evaluate(() => { goTo('region', 'rg_mad'); }); await p2.waitForTimeout(500);
    await p2.evaluate(() => shipmentsModal()); await p2.waitForTimeout(300);
    await p2.evaluate(() => { const d = document.querySelector('#modal details[data-sh="sh_b345"]'); if (d) d.open = true; });
    // b346: live too (Gita, 3 Dec: "Push it live").
    t.push(['live: the Carriers button and tick boxes are there (b346)', !!(await p2.$('#modal [data-act="shparts"]')) && (await p2.$$('#modal .sh-pt')).length === 2]);
    const o4 = await p2.evaluate(() => [...document.querySelectorAll('#modal *')].filter(el => el.getBoundingClientRect().right > innerWidth + 1).length);
    t.push(['live: the card fits on desktop', o4 === 0]);
    await p2.setViewportSize({ width: 390, height: 844 }); await p2.waitForTimeout(200);
    const o5 = await p2.evaluate(() => [...document.querySelectorAll('#modal *')].filter(el => el.getBoundingClientRect().right > innerWidth + 1).length);
    t.push(['live: the card fits on a phone', o5 === 0]);
  } catch (e) { t.push(['STOPPED (live): ' + e.message, false]); }

  t.push(['no page errors' + (errors.length ? ' — ' + errors.slice(0, 2).join(' | ') : ''), !errors.length]);
  let bad = 0;
  t.forEach(([n, ok]) => { console.log((ok ? 'PASS ' : 'FAIL ') + n); if (!ok) bad++; });
  console.log(bad ? bad + ' failed' : 'all ' + t.length + ' passed');
  await browser.close();
  process.exit(bad ? 1 : 0);
})().catch(e => { console.log('STOPPED ' + e.stack); process.exit(1); });
