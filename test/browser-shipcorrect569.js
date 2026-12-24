/* Optional, needs Playwright + Chromium: node test/browser-shipcorrect569.js
   b569: Correct Contents of a batch in transit, pressed to the end on a computer, an iPhone and an Android size:
   it names the shelf the copies leave, says so in the window when that shelf has too few (nothing moves), and saves. */
const { chromium } = (()=>{ try{ return require('playwright'); }catch(e){ return require(require('child_process').execSync('npm root -g').toString().trim()+'/playwright'); } })();
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..');
const m = require(ROOT + '/test/mini.js');
m.init();
global.Utilities.getUuid = () => Math.random().toString(36).slice(2, 10) + Math.random().toString(36).slice(2, 10) + '-0000-0000';
const st = m.call({ action: 'getState' }).state, SA = st.activeSeason;
const c = (p) => { const r = m.call(Object.assign({ season: SA, by: 'Gita' }, p)); if (!r.ok) throw new Error(p.action + ': ' + r.error); return r; };
const R = st.regions[0].regionId, B = st.books.filter(b => !b.partnerId)[0].id;
const EV = 'Krakow Ratha-yatra Festival in the Main Market Square';
c({ action: 'createEvent', eventId: 'ev_k', name: EV, regionId: R });
c({ action: 'createRegion', regionId: 'rg_md', whLoc: 'wh_md', name: 'Madurai', currencies: 'INR,USD' });
c({ action: 'adjustStockBulk', location: 'ev_k', items: [{ bookId: B, delta: 300 }], override: true });
m.patch('printedBooks_', () => ({ [B]: 1 }));   // this title has a printing cost
const qty = l => { const i = m.call({ action: 'getState', season: SA }).state.inventory.find(x => x.location === l && x.bookId === B); return i ? i.qty : 0; };
(async () => {
  const browser = await chromium.launch(), t = []; let n = 0;
  for (const vp of [{ width: 1150, height: 900, tag: 'computer' }, { width: 390, height: 844, tag: 'iPhone', kb: 340, touch: 1 }, { width: 360, height: 740, tag: 'Android', kb: 300, touch: 1 }]) {
    const id = 'sh_test' + (++n), T = vp.tag + ': ';
    c({ action: 'sendShipment', shipId: id, fromRegion: R, toRegion: 'rg_md', mode: 'devotee', carrier: 'Manjari Mataji', fromLoc: 'ev_k', items: [{ bookId: B, qty: 16 }] });
    const e0 = qty('ev_k');
    const page = await browser.newPage({ viewport: { width: vp.width, height: vp.height }, hasTouch: !!vp.touch, isMobile: !!vp.touch });
    const errors = []; page.on('pageerror', e => errors.push(e.message)); page.on('dialog', d => d.accept());
    await page.route('**/*', async route => {
      const url = route.request().url();
      if (url.includes('script.google.com')) { let p = {}; try { p = JSON.parse(route.request().postData() || '{}'); } catch (e) {}
        return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(m.call(p)) }); }
      if (url.startsWith('http://app.test/')) {
        const rel = new URL(url).pathname.replace(/^\/+/, '') || 'index.html';
        if (rel === 'config.js') return route.fulfill({ status: 200, contentType: 'text/javascript', body: fs.readFileSync(path.join(__dirname, 'config.test.js'), 'utf8') });
        const f = path.join(ROOT, rel);
        if (fs.existsSync(f) && fs.statSync(f).isFile()) return route.fulfill({ status: 200, body: fs.readFileSync(f), contentType: f.endsWith('.html') ? 'text/html' : f.endsWith('.js') ? 'text/javascript' : undefined });
        return route.fulfill({ status: 404, body: '' }); }
      return route.fulfill({ status: 204, body: '' });
    });
    await page.goto('http://app.test/index.html'); await page.waitForTimeout(2000);
    await page.evaluate(i => shipCountModal(i), id); await page.waitForTimeout(400);
    const box = page.locator(`#modal .sc-q[data-book="${B}"]`);
    const over = () => page.evaluate(() => [...document.querySelectorAll('#modal, #modal *')].filter(el => { const r = el.getBoundingClientRect(); return r.width && (r.right > innerWidth + 1 || r.left < -1 || (el.scrollWidth > el.clientWidth + 1 && !/^(INPUT|SELECT)$/.test(el.tagName) && getComputedStyle(el).display !== 'inline')); }).map(el => (el.id || el.className || el.tagName) + '').slice(0, 5));
    const press = async () => { if (vp.kb) await page.setViewportSize({ width: vp.width, height: vp.height }); await (vp.touch ? page.locator('#scGo').tap() : page.locator('#scGo').click()); await page.waitForTimeout(900); };
    await box.fill('1000');
    const sum = await page.locator('#scSummary').innerText();
    t.push([T + 'names the shelf: ' + sum, sum.includes('Added copies leave ' + EV)]);
    if (vp.kb) { await page.setViewportSize({ width: vp.width, height: vp.height - vp.kb }); await page.waitForTimeout(200);
      const vis = await page.evaluate(() => { const r = document.querySelector('#scGo').getBoundingClientRect(); return r.top >= 0 && r.bottom <= innerHeight + 1; });
      t.push([T + 'Save contents shows with the keypad up', vis]); }
    await press();
    const err = await page.locator('#modalErr').innerText().catch(() => '');
    t.push([T + 'too many is refused in the window: ' + err, /^Only \d+ × /.test(err) && /Nothing was changed/.test(err) && qty('ev_k') === e0 && qty(id) === 16]);
    let o = await over(); t.push([T + 'nothing bleeds ' + JSON.stringify(o), !o.length]);
    const enabled = await page.locator('#scGo').isEnabled(); t.push([T + 'the button works again after the refusal', enabled]);
    await page.locator('#modalErr').scrollIntoViewIfNeeded(); await page.screenshot({ path: (process.env.SHOT || '/tmp') + '/shipcorrect-' + vp.tag + '.png' });
    await box.fill('18'); await press();
    t.push([T + '2 more saved: they leave the event (event ' + qty('ev_k') + ' of ' + e0 + ', batch ' + qty(id) + ')', qty('ev_k') === e0 - 2 && qty(id) === 18]);
    await page.evaluate(i => shipCountModal(i), id); await page.waitForTimeout(300); await box.fill('10');
    const sum2 = await page.locator('#scSummary').innerText();
    await press();
    t.push([T + 'taken out, they return: ' + sum2, /return to Krakow/.test(sum2) && qty('ev_k') === e0 + 6 && qty(id) === 10]);
    // A title not in the catalogue yet is found in the batch, so no shelf is asked for it.
    await page.evaluate(i => shipCountModal(i), id); await page.waitForTimeout(300);
    await page.locator('#scNew').click(); await page.locator('#scNname').fill('Test Title ' + n); await page.locator('#scNlang').fill('Spanish'); await page.locator('#scNadd').click(); await page.waitForTimeout(300);
    await page.locator('#scNewRows .sc-q').fill('3'); await press();
    const nb = m.call({ action: 'getState', season: SA }).state, bk = nb.books.find(b => b.name === 'Test Title ' + n + ' (Spanish)');
    t.push([T + 'a new title goes in with its 3 copies', !!bk && (nb.inventory.find(x => x.location === id && x.bookId === bk.id) || {}).qty === 3 && qty(id) === 10]);
    o = await over(); t.push([T + 'the list after saving does not bleed ' + JSON.stringify(o), !o.length]);
    t.push([T + 'no page errors ' + errors.join(' | '), !errors.length]);
    await page.close();
  }
  await browser.close();
  let bad = 0; t.forEach(([a, ok]) => { console.log((ok ? 'PASS ' : 'FAIL ') + a); if (!ok) bad++; });
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error('STOPPED', e); process.exit(1); });
