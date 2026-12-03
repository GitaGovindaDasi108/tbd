/* Optional, needs Playwright + Chromium: node test/browser-b349.js
   b349 (Gita: "one of my users put gpay when there was a GPay"): a new name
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
const SHOT = process.env.SHOT || '';
(async () => {
  const browser = await chromium.launch();
  const t = [], errors = [];
  for (const W of [1150, 390]) {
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
    const sure = () => page.$('.sure-ov [data-dup]');
    const sureText = () => page.evaluate(() => { const o = document.querySelector('.sure-ov'); return o ? o.querySelector('.m-body').textContent : ''; });
    const overflow = () => page.evaluate(() => {
      const bad = [];
      document.querySelectorAll('.sure-ov .modal, .sure-ov .modal *').forEach(el => {
        const r = el.getBoundingClientRect(); if (!r.width) return;
        if (r.right > innerWidth + 1 || r.left < -1 || el.scrollWidth > el.clientWidth + 1 && getComputedStyle(el).overflowX !== 'visible') bad.push(String(el.className || el.tagName));
      });
      return bad.slice(0, 5);
    });
    const tap = sel => page.click('.sure-ov [data-dup="' + sel + '"]');
    await page.goto('http://app.test/index.html'); await page.waitForTimeout(2500);
    t.push([W + ': live page (no ?practice)', await page.evaluate(() => typeof DUP_ON !== 'undefined' && DUP_ON === true && !PRACTICE)]);
    t.push([W + ': gpay = GPay = G-Pay = g pay; Devanagari kept', await page.evaluate(() =>
      dupKey('gpay') === dupKey('GPay') && dupKey('G-Pay') === dupKey('g pay') && dupKey('Gīta') === dupKey('gita') && dupKey('राधा') === 'राधा' && dupKey('Venmo') !== dupKey('GPay'))]);

    // 1. Edit Payment Types at the event: GPay is the region's, not the event's.
    await page.evaluate(() => goTo('event', 'ev_fest')); await page.waitForTimeout(500);
    await page.evaluate(() => payTypesModal()); await page.waitForTimeout(300);
    await page.fill('#ptNew', 'gpay'); await page.click('#ptAdd'); await page.waitForTimeout(200);
    t.push([W + ': Edit Payment Types asks about gpay', !!(await sure()) && /“GPay” is already a payment type/.test(await sureText())]);
    t.push([W + ': the question fits the screen', (await overflow()).length === 0, await overflow()]);
    if (SHOT && W === 390) await page.screenshot({ path: SHOT + '/b349-paytype-390.png' });
    if (SHOT && W === 1150) await page.screenshot({ path: SHOT + '/b349-paytype-1150.png' });
    await tap('old'); await page.waitForTimeout(200);
    const rows = await page.evaluate(() => [...document.querySelectorAll('#modal .pt-box')].map(b => b.value));
    t.push([W + ': Use “GPay” adds GPay, not gpay', rows.includes('GPay') && !rows.includes('gpay'), rows.join(',')]);
    await page.fill('#ptNew', 'Card'); await page.click('#ptAdd'); await page.waitForTimeout(150);
    t.push([W + ': the same name exactly still says already listed', !(await sure()) && /already listed/.test(await page.textContent('#modalErr'))]);
    await page.fill('#ptNew', 'c.a.s.h'); await page.click('#ptAdd'); await page.waitForTimeout(150);
    await tap('new'); await page.waitForTimeout(150);
    t.push([W + ': Add anyway adds the new spelling', await page.evaluate(() => [...document.querySelectorAll('#modal .pt-box')].some(b => b.value === 'c.a.s.h'))]);
    await page.fill('#ptNew', 'G Pay'); await page.click('#ptAdd'); await page.waitForTimeout(150);
    await tap('x'); await page.waitForTimeout(150);
    t.push([W + ': Cancel adds nothing and keeps the window', await page.evaluate(() => !![...document.querySelectorAll('#modal .pt-box')].length && ![...document.querySelectorAll('#modal .pt-box')].some(b => b.value === 'G Pay'))]);
    await page.evaluate(() => closeModal());

    // 2. The sale form's searchable payment type, at the region where GPay is taken.
    await page.evaluate(() => goTo('region', STATE.regions[0].regionId)); await page.waitForTimeout(500);
    await page.evaluate(b => saleModal({ bookId: b }), BK); await page.waitForTimeout(400);
    const inp = await page.$('#modal .pt-search .pp-in');
    if (inp) { await inp.click(); await inp.fill('G-pay'); await page.waitForTimeout(150); await inp.press('Enter'); await page.waitForTimeout(250); }
    t.push([W + ': the sale form asks about G-pay', !!(await sure()) && /GPay/.test(await sureText())]);
    if (await sure()) { await tap('old'); await page.waitForTimeout(250); }
    t.push([W + ': and Use “GPay” chooses GPay', await page.evaluate(() => $('#ptype').value === 'GPay' && ![...$('#ptype').options].some(o => o.value === 'G-pay'))]);
    await page.evaluate(() => closeModal());

    // 3. A new event called like one already there.
    await page.evaluate(() => eventModal()); await page.waitForTimeout(300);
    await page.fill('#evname', 'madurai-fest'); await page.click('#saveEv'); await page.waitForTimeout(250);
    t.push([W + ': a new event "madurai-fest" asks about Madurai Fest', /“Madurai Fest” is already an event/.test(await sureText())]);
    await tap('old'); await page.waitForTimeout(400);
    t.push([W + ': Use takes you to Madurai Fest, nothing made', await page.evaluate(() => CUR_LOC === 'ev_fest' && STATE.events.filter(e => /madurai/i.test(e.name)).length === 1)]);

    // 4. A new region called like one already there.
    await page.evaluate(() => regionModal()); await page.waitForTimeout(400);
    await page.fill('#rgName', R0.name.toUpperCase()); await page.click('#rgSave'); await page.waitForTimeout(250);
    t.push([W + ': a new region "' + R0.name.toUpperCase() + '" asks first', new RegExp('“' + R0.name + '” is already a region').test(await sureText())]);
    await tap('x'); await page.waitForTimeout(150);
    t.push([W + ': Cancel leaves the form open, nothing made', await page.evaluate(n => !!document.querySelector('#rgName') && STATE.regions.filter(r => r.name.toLowerCase() === n.toLowerCase()).length === 1, R0.name)]);
    await page.evaluate(() => closeModal());

    // 5. A new season.
    await page.evaluate(() => newSeasonModal()); await page.waitForTimeout(300);
    const sName = await page.evaluate(() => STATE.seasons[0].name);
    await page.fill('#nsName', sName.toLowerCase().replace(/\s+/g, '')); await page.click('#nsGo'); await page.waitForTimeout(250);
    t.push([W + ': a new season written differently asks first', /is already a season/.test(await sureText())]);
    await tap('old'); await page.waitForTimeout(150);
    t.push([W + ': Use stops with a note', /There is already a season called/.test(await page.textContent('#modalErr'))]);
    await page.evaluate(() => closeModal());

    // 6. A new title in the region's settings.
    await page.evaluate(() => regionModal(STATE.regions[0])); await page.waitForTimeout(400);
    const has = await page.$('#rgNewBook');
    if (has) { await page.evaluate(() => { $('#rgNewBook').value = 'sri-radha (english)'; $('#rgAddBook').click(); }); await page.waitForTimeout(250); }
    t.push([W + ': a new title "sri-radha (english)" asks about Sri Radha (English)', /“Sri Radha \(English\)” is already a title/.test(await sureText())]);
    if (await sure()) { await tap('old'); await page.waitForTimeout(200); }
    t.push([W + ': no second copy made', await page.evaluate(() => STATE.books.filter(b => /sri.?radha/i.test(b.name) && /english/i.test(b.name)).length === 1)]);
    await page.evaluate(() => closeModal());
    await page.close();
  }
  await browser.close();
  t.push(['no page errors', errors.length === 0, errors.slice(0, 3)]);
  let bad = 0;
  t.forEach(([n, ok, x]) => { if (!ok) bad++; console.log((ok ? '  ok  ' : '  FAIL ') + n + (ok || x === undefined ? '' : '  → ' + JSON.stringify(x))); });
  console.log(bad ? 'browser-b349: ' + bad + ' of ' + t.length + ' failed' : 'browser-b349: all ' + t.length + ' passed');
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
