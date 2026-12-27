/* Optional, needs Playwright + Chromium: node test/browser-posell566.js
   b566 (Gita, 23 Dec 2026: "Sales people in book tour need to be able to see the spreadsheet pre-orders so that they can
   deliver them"; b574, 24 Dec: only their own region's): a seller at an event sees every open spreadsheet pre-order of its region in To Do, with its
   city, and marks it Paid and Delivers it from their own event's books, on iPhone, Android and desktop sizes, live. */
const { chromium } = (()=>{ try{ return require('playwright'); }catch(e){ return require(require('child_process').execSync('npm root -g').toString().trim()+'/playwright'); } })();
const fs = require('fs'), path = require('path'), ROOT = path.join(__dirname, '..');
const m = require(ROOT + '/test/mini.js'); m.init();
global.Utilities.getUuid = () => Math.random().toString(36).slice(2, 10) + Math.random().toString(36).slice(2, 10) + '-0000-0000';
const st = m.call({ action: 'getState' }).state, SA = st.activeSeason, B = st.books[0].id;
const A = p => { const r = m.call(Object.assign({ season: SA, by: 'Gita' }, p)); if (!r.ok) throw new Error(p.action + ': ' + r.error); return r; };
A({ action: 'createRegion', name: 'Delhi', currencies: 'INR,USD', regionId: 'rg_delhi', whLoc: 'wh_delhi' });
A({ action: 'createRegion', name: 'Hyderabad', currencies: 'VND,USD', regionId: 'rg_hyd', whLoc: 'wh_hyd' });
A({ action: 'setPrices', regionId: 'rg_delhi', prices: { [B]: { INR: 125000 } } });
A({ action: 'setPrices', regionId: 'rg_hyd', prices: { [B]: { VND: 12500000 } } });
A({ action: 'createEvent', name: 'Noida', regionId: 'rg_delhi', eventId: 'ev_noi' });
A({ action: 'adjustStockBulk', location: 'ev_noi', items: [{ bookId: B, delta: 50 }], override: true });
const KEY = A({ action: 'poSheetSet', seasonId: SA, bookId: B, url: 'https://docs.google.com/spreadsheets/d/127x05oEh2nvcPjD9mheAhlIbAjy5_Fu7HqP3OcBI2gg/edit', title: 'Pre-orders' }).result.key;
const H = ['Timestamp', 'Your Legal Name', 'Your Spiritual Name (if initiated)', 'Your Email', 'Your Phone number', 'Number of books', 'I will pick up the book in this city', 'payment', 'Book Handed over', 'Remarks'];
const SIZES = [{ tag: 'iPhone SE', w: 320, h: 568 }, { tag: 'Android', w: 360, h: 740 }, { tag: 'iPhone', w: 390, h: 844 }, { tag: 'desktop', w: 1280, h: 900 }];
const rows = [];
SIZES.forEach((z, i) => rows.push(
  [`12/3/2026 0${i}:01:35`, 'Tara' + i, 'Tarangini Vrindavaneshvari Devi Dasi', 't@x.com', '+91 8377849423', '1', 'Delhi', 'No', 'No', 'Will pay cash at the Noida programme'],
  [`12/4/2026 0${i}:01:35`, 'Hari' + i, '', 'h@x.com', '+91 7303072641', '3', 'Delhi', 'No', 'No', ''],
  [`12/5/2026 0${i}:01:35`, 'Prepaid' + i, '', 'p@x.com', '+91 7303072642', '1', 'Delhi', 'yes', 'No', '']));
rows.push(['12/7/2026 1:00:00', 'Elsewhere', '', 'e@x.com', '1', '1', 'Hyderabad', 'No', 'No', ''], ['12/8/2026 1:00:00', 'Nowhere', '', 'n@x.com', '1', '1', 'Assam', 'No', 'No', '']);
rows.push(['12/6/2026 1:00:00', 'Finished', '', 'f@x.com', '1', '1', 'Delhi', 'yes', 'No', '']);
const sy = m.call({ action: 'poSheetSync', key: KEY, header: H, rows }); if (!sy.ok) throw new Error(sy.error);
const items = () => A({ action: 'getState' }).state.poSheet.items, item = n => items().find(x => x.name.indexOf(n) === 0);
A({ action: 'markDelivered', saleId: item('Finished').ids[0], fromStock: false });
const LINK = A({ action: 'setKey', kind: 'event', id: 'ev_noi' }).result;
const qty = () => (A({ action: 'getState' }).state.inventory.find(i => i.location === 'ev_noi' && i.bookId === B) || {}).qty;
const SHOT = process.env.SHOT || '';
(async () => {
  const browser = await chromium.launch(), t = [];
  for (const [i, z] of SIZES.entries()) {
    const page = await browser.newPage({ viewport: { width: z.w, height: z.h }, hasTouch: z.w < 700, deviceScaleFactor: 2 }), errors = [];
    page.on('pageerror', e => errors.push(e.message)); page.on('dialog', d => d.accept());
    await page.addInitScript(() => { try { localStorage.setItem('tbs_name', 'Seller'); localStorage.setItem('tbs_who', 'Seller'); } catch (e) {} });
    await page.route('**/*', async route => {
      const url = route.request().url(), J = b => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(b) });
      if (url.includes('script.google.com')) { let q = {}; try { q = JSON.parse(route.request().postData() || '{}'); } catch (e) {}
        if (/^(notices|people|support|push|bn|lowStock)/.test(q.action)) return J({ ok: true, result: q.action === 'notices' ? { items: [], mine: [] } : [] });
        if (q.action === 'stockReqPeople') return J({ ok: true, result: [{ email: 'l@x.com', name: 'Lead', role: 'Regional Lead', level: 1, toRegion: 'rg_delhi' }] });
        return J(m.call(q)); }
      if (url.startsWith('http://app.test/')) { const rel = new URL(url).pathname.replace(/^\/+/, '') || 'index.html';
        const f = path.join(ROOT, rel === 'config.js' ? 'test/config.test.js' : rel);
        if (fs.existsSync(f) && fs.statSync(f).isFile()) return route.fulfill({ status: 200, body: fs.readFileSync(f), contentType: f.endsWith('.html') ? 'text/html' : f.endsWith('.js') ? 'text/javascript' : undefined });
        return route.fulfill({ status: 404, body: '' }); }
      return route.fulfill({ status: 204, body: '' }); });
    await page.goto('http://app.test/index.html?k=' + LINK); await page.waitForTimeout(2000);
    if (await page.$('#whoName')) { await page.fill('#whoName', 'Seller'); await page.press('#whoName', 'Enter'); await page.waitForTimeout(600); }
    const ck = (n, ok) => t.push([z.tag + ': ' + n, !!ok]);
    const list = q => page.evaluate(q => [...document.querySelectorAll(q + ' .log-item')].filter(x => x.offsetParent).map(x => x.innerText.replace(/\s+/g, ' ')), q);
    const spill = q => page.evaluate(q => { const vw = document.documentElement.clientWidth; return [...document.querySelectorAll(q)].filter(e => { const r = e.getBoundingClientRect(); return r.width && (r.right > vw + 1 || r.left < -1); }).map(e => e.className || e.tagName).slice(0, 5); }, q);
    const open = items().filter(x => x.handed < x.qty && x.city === 'Delhi').length, pre = await list('#preList');
    ck(`a seller is at Noida, and sees every open pre-order of Delhi's on the sheet (${pre.length} of ${open})`, pre.length === open && await page.evaluate(() => isSeller() && CUR_LOC === 'ev_noi'));
    ck('each with its city, name and number', pre.some(x => /Delhi/i.test(x) && /Hari/.test(x) && /7303072641/.test(x)) && pre.some(x => /Delhi/i.test(x) && /Tara/.test(x)));
    ck('none of another region\'s, nor of a city with no region (b574)', !pre.some(x => /Elsewhere|Nowhere|Hyderabad|Assam/.test(x)) && !/Elsewhere|Nowhere/.test(await page.evaluate(() => JSON.stringify(STATE))));
    ck('a pre-order already paid and handed over is not listed', !pre.some(x => /Finished/.test(x)));
    ck('no Edit or Delete on them', await page.evaluate(() => !document.querySelector('#preList [data-act="editsale"], #preList [data-act="editbundle"], #preList [data-act="delsale"]')));
    ck('the waiting ones are not counted as this event\'s sales', await page.evaluate(() => !scopedSales().some(x => isSheetPo(x) && !x.delivered)));
    ck('one still to deliver is not in the Sales Log', !(await list('#log')).some(x => x.includes('Tara' + i)));
    await page.evaluate(() => document.querySelector('#preList .log-item').click()); await page.waitForTimeout(150);
    const sp = await spill('#todoPanel *'); ck('nothing in To Do runs off the screen ' + JSON.stringify(sp), !sp.length);
    const btn = (n, act) => page.locator('#preList .log-item', { hasText: n + i }).locator(`[data-act="${act}"]`);
    if (SHOT) await page.locator('#todoPanel').screenshot({ path: `${SHOT}/todo-${z.w}.png` });
    // Paid
    await btn('Tara', 'markpaid').click(); await page.waitForTimeout(250);
    const s1 = await spill('#modal *'); if (SHOT) await page.screenshot({ path: `${SHOT}/paid-${z.w}.png` });
    await page.selectOption('#mpType', 'Cash').catch(async () => page.evaluate(() => { const s = document.querySelector('#mpType'); s.value = [...s.options].find(o => /cash/i.test(o.value)).value; }));
    await page.click('#mpSave'); await page.waitForTimeout(500);
    ck('Paid works, and leaves it to deliver ' + JSON.stringify(s1), !s1.length && item('Tara' + i).paid === 1 && (await list('#preList')).some(x => x.includes('Tara' + i)));
    // Deliver, one (paid) and three copies (not paid yet): straight off Noida's shelf (b576)
    for (const [n, k] of [['Tara', 1], ['Hari', 3]]) {
      const was = qty(); await btn(n, 'deliver').click(); await page.waitForTimeout(250);
      const s2 = await spill('#modal *');
      if (n === 'Tara') ck('a paid one opens no window', !(await page.evaluate(() => document.querySelector('#overlay, .overlay.show') && document.querySelector('#modal').offsetParent && document.querySelector('#modal .m-body'))));
      if (SHOT) await page.screenshot({ path: `${SHOT}/deliver-${n}-${z.w}.png` });
      if (n === 'Hari') await page.click('#mpLater'); await page.waitForTimeout(600);
      ck(`Deliver takes ${k} off Noida's own shelf ` + JSON.stringify(s2), !s2.length && item(n + i).handed === k && qty() === was - k && !(await list('#preList')).some(x => x.includes(n + i)));
    }
    ck('handed over but not paid stays in Pending Payments', (await list('#pendingList')).some(x => x.includes('Hari' + i)));
    await page.locator('#pendingList .log-item', { hasText: 'Hari' + i }).locator('[data-act="markpaid"]').click(); await page.waitForTimeout(250);
    await page.evaluate(() => { const s = document.querySelector('#mpType'); s.value = [...s.options].find(o => /cash/i.test(o.value)).value; }); await page.click('#mpSave'); await page.waitForTimeout(500);
    ck('…and can be marked paid there, then goes', item('Hari' + i).paid === 3 && !(await list('#pendingList')).some(x => x.includes('Hari' + i)));
    /* b575 (Gita, 24 Dec: "Delivered pre-orders should show up in the sales log", the sheet's) */
    const log = await list('#log');
    ck(`the Sales Log lists what Noida handed over (${log.length})`, log.length === 2 * (i + 1) && log.every(x => /Pre-order filled/i.test(x) && /Delhi/i.test(x) && /Cash/i.test(x)) && log.some(x => /3 Books/.test(x)) && !log.some(x => /Paid|Deliver$/.test(x)));
    ck('…not one delivered from elsewhere; the rest are the event\'s own sales (b647)', await page.evaluate(n => !logSales().some(x => x.name === 'Finished') && scopedSales().filter(isSheetPo).length === n && !sheetSoldHere().length, 4 * (i + 1)));
    ck('…the deliverer\'s: My sales, My cash, dated today (b647)', await page.evaluate(n => { const m = scopedSales().filter(isMine), T = document.querySelector('#totals').innerText.replace(/[\s,]/g, '');
      return m.length === n && m.every(x => new Date(x.ts).toDateString() === new Date().toDateString()) && T.includes(String(n * 125000)) && new RegExp('mysales' + n + 'sold', 'i').test(T); }, 4 * (i + 1)));
    const s4 = await spill('#totals *'); ck('nothing in the totals runs off the screen ' + JSON.stringify(s4), !s4.length); if (SHOT) await page.locator('#totals').screenshot({ path: `${SHOT}/totals-${z.w}.png` });
    await page.evaluate(() => document.querySelectorAll('#log .log-item').forEach(x => { if (!x.classList.contains('open')) x.click(); })); await page.waitForTimeout(200);
    const s3 = await spill('#log *'), lt = await page.evaluate(() => document.querySelector('#log').innerText);
    if (SHOT) { await page.locator('section[data-fold="log"]').scrollIntoViewIfNeeded(); await page.locator('section[data-fold="log"]').screenshot({ path: `${SHOT}/log-${z.w}.png` }); }
    ck('its drop-down gives the buyer and number, nothing off the screen ' + JSON.stringify(s3), !s3.length && lt.includes('Tara' + i) && lt.includes('7303072641'));
    ck('it says the copy came from Noida, not the warehouse (b647)', /copy came from Noida/.test(lt) && !/copy came from Delhi/.test(lt));
    ck('Edit and Delete there, as on any sale of theirs (b647)', await page.evaluate(() => !!document.querySelector('#log [data-act="editsale"], #log [data-act="editbundle"], #log [data-act="delsale"]')));
    await page.click('.flt-btn[data-facet="pay"]'); await page.locator('.log-filter[data-panel="pay"] input[data-lf="Cash"]').click(); await page.waitForTimeout(150);
    ck('the Payment filter finds them', (await list('#log')).length === log.length); await page.evaluate(() => { clearLogFilters(); renderLog(); });
    ck('the 📋 of the Sales Log has their money', new RegExp(String(4 * (i + 1) * 125000)).test((await page.evaluate(() => buildReport('log'))).replace(/[^\d\n]/g, '')));
    // Request Stock
    if (await btn('Prepaid', 'poreqstock').count()) { await btn('Prepaid', 'poreqstock').click(); await page.waitForTimeout(400);
      ck('Request Stock opens for Noida', await page.evaluate(() => /Noida/.test(document.querySelector('#modal').innerText))); await page.evaluate(() => closeModal()); }
    const rep = await page.evaluate(() => buildReport('prepeople', { sheetPo: true })), left = (await list('#preList')).length;
    ck(`the 📋 list matches the screen, with cities (${left})`, (rep.match(/^\d+\. /gm) || []).length === left && /\(Delhi\)/.test(rep));
    ck('no errors ' + errors.join(' | '), !errors.length);
    await page.close();
  }
  // The leads are sent the sale itself: once in the event's log, once in the region's, never twice.
  const S0 = A({ action: 'getState' }).state, n0 = 4 * SIZES.length;
  t.push(['every copy off Noida\'s shelf is in the list once, with its shelf', S0.poSheet.items.flatMap(x => x.given || []).filter(g => g.from === 'ev_noi').length === n0]);
  await browser.close();
  t.forEach(([n, ok]) => console.log((ok ? 'PASS ' : 'FAIL ') + n));
  const bad = t.filter(x => !x[1]).length; console.log(bad ? bad + ' failed' : 'all ' + t.length + ' passed'); process.exitCode = bad ? 1 : 0;
})().catch(e => { console.error('STOPPED', e); process.exit(1); });
