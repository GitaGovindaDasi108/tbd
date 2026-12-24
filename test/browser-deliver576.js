/* Optional, needs Playwright + Chromium: node test/browser-deliver576.js
   b576 (Gita, 24 Dec 2026: "When I click "deliver" on an unpaid pre-order, it should automatically ask me for payment type
   ... if there is stock at an event for a pre-order, when I click deliver, it should just deliver from that stock."):
   ordinary and spreadsheet pre-orders, one book and several, with and without stock there, on iPhone, Android and desktop
   sizes, the live app. */
const { chromium } = (()=>{ try{ return require('playwright'); }catch(e){ return require(require('child_process').execSync('npm root -g').toString().trim()+'/playwright'); } })();
const fs = require('fs'), path = require('path'), ROOT = path.join(__dirname, '..'), SHOT = process.env.SHOT || '';
const m = require(ROOT + '/test/mini.js'); m.init();
global.Utilities.getUuid = () => Math.random().toString(36).slice(2, 10) + Math.random().toString(36).slice(2, 10) + '-0000-0000';
const st = m.call({ action: 'getState' }).state, SA = st.activeSeason, [B, C] = st.books.map(b => b.id);
const A = p => { const r = m.call(Object.assign({ season: SA, by: 'Gita' }, p)); if (!r.ok) throw new Error(p.action + ': ' + r.error); return r; };
A({ action: 'createRegion', name: 'Delhi', currencies: 'VND,INR', regionId: 'rg_d', whLoc: 'wh_d' });
A({ action: 'createEvent', name: 'Noida', regionId: 'rg_d', eventId: 'ev_n' });
A({ action: 'regionAddBooks', regionId: 'rg_d', books: [B, C] });
A({ action: 'adjustStockBulk', location: 'ev_n', items: [{ bookId: B, delta: 40 }], override: true });
A({ action: 'adjustStockBulk', location: 'wh_d', items: [{ bookId: B, delta: 40 }, { bookId: C, delta: 40 }], override: true });
const KEY = A({ action: 'poSheetSet', seasonId: SA, bookId: C, url: 'https://docs.google.com/spreadsheets/d/127x05oEh2nvcPjD9mheAhlIbAjy5_Fu7HqP3OcBI2gg/edit', title: 'Pre-orders' }).result.key;
const SIZES = [{ tag: 'iPhone SE', w: 320, h: 568 }, { tag: 'Android', w: 360, h: 740 }, { tag: 'iPhone', w: 390, h: 844 }, { tag: 'desktop', w: 1280, h: 900 }];
const NAME = 'Tarangini Vrindavaneshvari Devi Dasi ';
const pend = [{ type: 'Pending', cur: 'VND', amt: 12500000 }], cash = [{ type: 'Cash', cur: 'VND', amt: 12500000 }];
const pre = (id, book, legs) => A({ action: 'sell', saleId: id, location: 'ev_n', bookId: book, isPreorder: true, name: NAME + id, pending: legs === pend, legs });
SIZES.forEach((z, i) => { for (const k of ['Un', 'Later', 'Undo', 'Reg']) pre(k + i, B, pend); pre('Paid' + i, B, cash); pre('None' + i, C, pend); pre('Sell' + i, B, pend); pre('Sout' + i, C, pend); pre('Lead' + i, C, pend);
  A({ action: 'sellBundle', bundle: 'bun' + i, location: 'ev_n', name: NAME + 'Two' + i, pending: true, items: [{ bookId: B, pre: true, legs: pend }, { bookId: B, pre: true, legs: pend }], legs: pend }); });
const sy = m.call({ action: 'poSheetSync', key: KEY, header: ['Timestamp', 'Your Legal Name', 'Your Phone number', 'Number of books', 'I will pick up the book in this city', 'payment', 'Book Handed over'],
  rows: SIZES.map((z, i) => [`12/3/2026 0${i}:01:35`, 'Sheet' + i, '+91 8377849423', '2', 'Delhi', 'No', 'No']) }); if (!sy.ok) throw new Error(sy.error);
const LINK = A({ action: 'setKey', kind: 'event', id: 'ev_n' }).result;
const RLINK = A({ action: 'setKey', kind: 'region', id: 'rg_d' }).result;
const S = () => A({ action: 'getState' }).state, raw = () => { m.ev('sheetMemoClear_()'); return m.ev("objectsOf_('_sales')"); }, sale = id => raw().find(x => x.saleId === id), qty = (l, b) => (S().inventory.find(i => i.location === l && i.bookId === b) || {}).qty || 0;
(async () => {
  const browser = await chromium.launch(), t = [];
  const open = async (z, url) => {
    const page = await browser.newPage({ viewport: { width: z.w, height: z.h }, hasTouch: z.w < 700, deviceScaleFactor: 2 }); page.errs = [];
    page.on('pageerror', e => page.errs.push(e.message)); page.on('dialog', d => d.accept());
    await page.addInitScript(() => { try { localStorage.setItem('tbs_name', 'Gita'); localStorage.setItem('tbs_who', 'Gita'); } catch (e) {} });
    await page.route('**/*', async route => {
      const u = route.request().url(), J = b => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(b) });
      if (u.includes('script.google.com')) { let q = {}; try { q = JSON.parse(route.request().postData() || '{}'); } catch (e) {}
        if (/^(notices|people|support|push|bn|lowStock)/.test(q.action)) return J({ ok: true, result: q.action === 'notices' ? { items: [], mine: [] } : [] });
        return J(m.call(q)); }
      if (u.startsWith('http://app.test/')) { const rel = new URL(u).pathname.replace(/^\/+/, '') || 'index.html', f = path.join(ROOT, rel === 'config.js' ? 'test/config.test.js' : rel);
        if (fs.existsSync(f) && fs.statSync(f).isFile()) return route.fulfill({ status: 200, body: fs.readFileSync(f), contentType: f.endsWith('.html') ? 'text/html' : f.endsWith('.js') ? 'text/javascript' : undefined });
        return route.fulfill({ status: 404, body: '' }); }
      return route.fulfill({ status: 204, body: '' }); });
    await page.goto('http://app.test/index.html' + url); await page.waitForFunction(() => typeof STATE !== 'undefined' && STATE && !STATE.loading); await page.waitForTimeout(900);
    if (await page.$('#whoName')) { await page.fill('#whoName', 'Gita'); await page.press('#whoName', 'Enter'); await page.waitForTimeout(400); }
    return page;
  };
  await Promise.all(SIZES.map(async (z, i) => {
    const page = await open(z, ''), ck = (n, ok, why) => t.push([z.tag + ': ' + n, !!ok, why]), W = n => page.waitForTimeout(n || 450);
    await page.evaluate(() => goTo('event', 'ev_n')); await W();
    const modal = () => page.evaluate(() => { const b = document.querySelector('#modal .m-body'); return b && b.offsetParent ? document.querySelector('#modal').innerText.replace(/\s+/g, ' ') : ''; });
    const go = n => page.locator('#preList .log-item', { hasText: n + i }).locator('[data-act="deliver"]').click();
    const type = () => page.evaluate(() => { const s = document.querySelector('#mpType'); s.value = [...s.options].find(o => /cash/i.test(o.value)).value; });
    const fits = () => page.evaluate(() => { const vw = document.documentElement.clientWidth, vh = innerHeight; return [...document.querySelectorAll('#modal *')].filter(e => { const r = e.getBoundingClientRect(); return r.width && (r.right > vw + 1 || r.left < -1 || (e.matches('.m-foot .btn') && (r.bottom > vh || e.scrollWidth > e.clientWidth + 1))); }).map(e => e.className || e.tagName); });
    await go('Un'); await W(250); let w = await modal(), f = await fits();
    ck('Deliver on an unpaid one asks the payment type at once', /Choose Payment Type/.test(w) && /Not paid yet/.test(w) && /Deliver/.test(w), w);
    ck('it fits, buttons and all', !f.length, JSON.stringify(f)); if (SHOT) await page.screenshot({ path: `${SHOT}/pay-${z.w}.png` });
    await page.click('#mpSave'); ck('no type chosen: it says so', /Choose a payment type/.test(await modal()));
    await type(); await page.click('#mpSave'); await W(700); let x = sale('Un' + i);
    ck('then it is delivered from Noida and paid, no other window', !(await modal()) && x.type === 'SALE' && !x.pending && x.p1type === 'Cash' && x.dfrom === 'ev_n', JSON.stringify(x));
    ck('and shown so at once', await page.evaluate(id => { const s = STATE.sales.find(v => v.saleId === id); return s.type === 'SALE' && !pendingFlag(s) && s.p1type === 'Cash'; }, 'Un' + i));
    await go('Later'); await W(250); await page.click('#mpLater'); await W(700); x = sale('Later' + i);
    ck('"Not paid yet": delivered, still pending', x.type === 'SALE' && !!x.pending && x.dfrom === 'ev_n');
    await go('Undo'); await W(250); await page.locator('#modal .m-foot .btn', { hasText: 'Cancel' }).click(); await W(300);
    ck('Cancel changes nothing', sale('Undo' + i).type === 'PREORDER' && !(await modal()));
    await go('Paid'); await W(700); x = sale('Paid' + i);
    ck('Deliver on a paid one: delivered from Noida, no window', x.type === 'SALE' && x.dfrom === 'ev_n' && !(await modal()));
    await go('Two'); await W(250); await type(); await page.click('#mpSave'); await W(700); const two = raw().filter(v => v.name === NAME + 'Two' + i);
    ck('several books: all delivered and paid', two.length === 2 && two.every(v => v.type === 'SALE' && !v.pending && v.p1type === 'Cash' && v.dfrom === 'ev_n'), JSON.stringify(two));
    // None at the event: the place is still asked, after the type.
    await go('None'); await W(250); ck('none at Noida: the button reads Next', /Next/.test(await modal())); await type(); await page.click('#mpSave'); await W(900);
    w = await modal(); f = await fits(); ck('…then where it comes from, as before', /Fulfilled from/i.test(w) && sale('None' + i).type === 'PREORDER' && !f.length, w + JSON.stringify(f));
    await page.click('#dvGo'); await W(700); x = sale('None' + i); ck('…and it is delivered from the warehouse and paid', x.type === 'SALE' && !x.pending && x.dfrom === 'wh_d', JSON.stringify(x));
    // From the region's page, a pre-order of Noida's comes off Noida's shelf.
    await page.evaluate(() => goTo('region', 'rg_d')); await W(); await page.evaluate(id => deliverModal(id, ''), 'Reg' + i); await W(250); await type(); await page.click('#mpSave'); await W(700);
    ck('from the region’s page: off the event’s own shelf', sale('Reg' + i).dfrom === 'ev_n');
    ck('no errors', !page.errs.length, page.errs.join(' | ')); await page.close();
    // A seller, a spreadsheet pre-order of a title Noida has none of, then has.
    const sl = await open(z, '?k=' + LINK), it = () => S().poSheet.items.find(v => v.name === 'Sheet' + i);
    const sgo = () => sl.locator('#preList .log-item', { hasText: 'Sheet' + i }).locator('[data-act="deliver"]').click();
    await sgo(); await sl.waitForTimeout(250); await sl.evaluate(() => { const s = document.querySelector('#mpType'); s.value = [...s.options].find(o => /cash/i.test(o.value)).value; }); await sl.click('#mpSave'); await sl.waitForTimeout(400);
    const hw = await sl.evaluate(() => document.querySelector('#modal').innerText.replace(/\s+/g, ' '));
    ck('spreadsheet, none there: Hand Over opens with the payment kept', /Hand Over/.test(hw) && /paid: Cash/.test(hw) && !/Still to be paid/.test(hw), hw);
    await sl.locator('#modal .opt[data-src="outside"]').click(); await sl.waitForTimeout(700); ck('…both copies handed over and paid', it().handed === 2 && it().paid === 2, JSON.stringify(it()));
    // b576 ("Yes, at their own places"): the seller, and the region's lead, on ordinary pre-orders.
    const smodal = () => sl.evaluate(() => { const b = document.querySelector('#modal .m-body'); return b && b.offsetParent ? document.querySelector('#modal').innerText.replace(/\s+/g, ' ') : ''; });
    const pick = async (pg, n) => { await pg.locator('#preList .log-item', { hasText: n + i }).locator('[data-act="deliver"]').click(); await pg.waitForTimeout(250);
      await pg.evaluate(() => { const s = document.querySelector('#mpType'); s.value = [...s.options].find(o => /cash/i.test(o.value)).value; }); await pg.click('#mpSave'); await pg.waitForTimeout(800); };
    await pick(sl, 'Sell'); let y = sale('Sell' + i); ck('a seller delivers an ordinary one from Noida, paid', y.type === 'SALE' && !y.pending && y.dfrom === 'ev_n' && !(await smodal()), JSON.stringify(y));
    await pick(sl, 'Sout'); const sw = await smodal(); ck('none at Noida: a seller is offered no other shelf, only outside', /No place has enough copies/.test(sw) && !/D · |Global Level/.test(sw), sw);
    if (SHOT) await sl.screenshot({ path: `${SHOT}/sout-${z.w}.png` });
    await sl.locator('#modal [data-out]').click(); await sl.waitForTimeout(700); y = sale('Sout' + i); ck('…and that works', y.type === 'SALE' && !y.pending, JSON.stringify(y));
    const rl = await open(z, '?k=' + RLINK); await rl.evaluate(() => goTo('event', 'ev_n')); await rl.waitForTimeout(450);
    await pick(rl, 'Lead'); const rw = await rl.evaluate(() => document.querySelector('#modal').innerText); ck('a lead is offered the region’s warehouse', await rl.evaluate(() => /Delhi/.test(document.querySelector('#dvFrom .pp-in').value)), rw);
    await rl.click('#dvGo'); await rl.waitForTimeout(700); y = sale('Lead' + i); ck('…and delivers from it, paid', y.type === 'SALE' && !y.pending && y.dfrom === 'wh_d', JSON.stringify(y));
    ck('no errors for the lead', !rl.errs.length, rl.errs.join(' | ')); await rl.close();
    ck('no errors for the seller', !sl.errs.length, sl.errs.join(' | ')); await sl.close();
  }));
  await browser.close();
  t.forEach(([n, ok, why]) => console.log((ok ? 'PASS ' : 'FAIL ') + n + (ok || !why ? '' : ' — ' + why)));
  const bad = t.filter(x => !x[1]).length; console.log(bad ? bad + ' failed' : 'all ' + t.length + ' passed'); process.exitCode = bad ? 1 : 0;
})().catch(e => { console.error('STOPPED', e); process.exit(1); });
