/* Optional, needs Playwright + Chromium: node test/browser-saleship633.js   (SHOT=dir keeps screenshots, ONLY=390 one size)
   b633 (Gita, 27 Dec 2026, 3:46 PM IST: "We have the need for a sell to shipment function ..."): a sale shipped to its buyer,
   from the sale window to Sale Complete, pressed in the practice app at phone and desktop sizes; Books in Transit at the place it
   was sold from, at the event, region, season and Global Level; To Do, the reports, the Inventory role, undo and redo. */
const { chromium } = (()=>{ try{ return require('playwright'); }catch(e){ return require(require('child_process').execSync('npm root -g').toString().trim()+'/playwright'); } })();
const fs = require('fs'), path = require('path'), ROOT = path.join(__dirname, '..'), SHOT = process.env.SHOT || '';
require('child_process').execFileSync(process.execPath, [path.join(ROOT, 'server', 'build.cjs')], { stdio: 'ignore' });
const SIZES = [{ tag: 'iPhone SE', w: 320, h: 568, touch: 1 }, { tag: 'Android', w: 360, h: 740, touch: 1 }, { tag: 'iPhone', w: 390, h: 844, touch: 1 }, { tag: 'desktop', w: 1280, h: 900 }].filter(z => !process.env.ONLY || z.w === Number(process.env.ONLY));
const MODE = process.env.MODE || 'live';   // live since b689
const BUYER = 'Mahalakshmi Venkataraghavan Subramaniam';
(async () => {
  const { DatabaseSync } = require('node:sqlite'), { makeServer } = await import(path.join(ROOT, 'server', 'src', 'core.js'));
  const browser = await chromium.launch(), t = [], ck = (n, ok, why) => t.push([n + (ok || why === undefined ? '' : ' ' + JSON.stringify(why)), !!ok]);
  for (const z of SIZES) { const T = z.tag + ': '; let page, step = '';
    try {
    const db = new DatabaseSync(':memory:'), exec = (s, ...p) => { const st = db.prepare(s); return /^\s*select/i.test(s) ? st.all(...p) : (st.run(...p), []); };
    const srv = makeServer({ exec, timeZone: 'UTC', fetchImpl: async () => { throw new Error('offline'); }, googleClientId: 'c', adminEmails: 'owner@example.com', practice: MODE === 'practice' });
    const as = async (w, p) => { exec('INSERT OR REPLACE INTO session (token, email, exp, made) VALUES (?, ?, ?, ?)', 'T-' + w, w + '@example.com', Date.now() + 864e5, Date.now());
      return JSON.parse(await srv.request({ postData: { contents: JSON.stringify(Object.assign({ s: 'T-' + w }, p)) } })); };
    const st0 = (await as('owner', { action: 'getState' })).state, SA = st0.activeSeason, B = st0.books[0].id, C = st0.books[1].id;
    const O = async (p, w) => { const r = await as(w || 'owner', Object.assign({ season: SA }, p)); if (!r.ok) throw new Error(p.action + ': ' + r.error); return r; };
    const state = async w => (await O({ action: 'getState' }, w)).state, ship = async f => ((await state()).saleShips || []).find(f || (() => true));
    await O({ action: 'setMyName', name: 'Gita Govinda Dasi' });
    await O({ action: 'createRegion', regionId: 'rg_d', whLoc: 'wh_d', name: 'Delhi', currencies: 'INR,VND,EUR' });
    await O({ action: 'createEvent', eventId: 'ev_n', name: 'Noida Ratha-yatra Festival Grounds', regionId: 'rg_d' });
    await O({ action: 'peopleAdd', email: 'inv@example.com', name: 'Inventory Dasa', role: 'IN', placeId: 'rg_d' });
    await O({ action: 'adjustStockBulk', location: 'wh_d', items: [{ bookId: B, delta: 40 }, { bookId: C, delta: 40 }], override: true, movePrefix: 'Ma' });
    await O({ action: 'transferMulti', moves: [{ from: 'wh_d', to: 'ev_n', bookId: B, qty: 10 }], movePrefix: 'Mb' });
    const open = async w => { step = 'open ' + w;
      const ctx = await browser.newContext({ viewport: { width: z.w, height: z.h }, hasTouch: !!z.touch, isMobile: !!z.touch, deviceScaleFactor: SHOT ? 2 : 1 }), p = await ctx.newPage(); p.setDefaultTimeout(8000); p.errs = []; await p.addInitScript(() => { const ex = document.execCommand.bind(document); document.execCommand = function (c) { if (c === 'copy') { const a = document.activeElement; window.__copied = a && a.value !== undefined ? a.value : String(getSelection()); } return ex.apply(null, arguments); }; });
      p.on('pageerror', e => p.errs.push(e.message)); p.said = []; p.on('dialog', d => { p.said.push(d.message()); d.accept(); }); await as(w, { action: 'me' });
      await p.addInitScript(s => { localStorage.setItem('tbs_session', s); localStorage.setItem('practice:tbs_session', s); }, 'T-' + w);
      await p.route('**/*', async route => { const u = route.request().url();
        if (u.startsWith('http://api.test/')) return route.fulfill({ status: 200, contentType: 'application/json', body: await srv.request({ postData: { contents: route.request().postData() || '{}' } }) });
        if (u.startsWith('http://app.test/')) { const rel = new URL(u).pathname.slice(1) || 'index.html';
          if (rel === 'config.js') return route.fulfill({ status: 200, contentType: 'text/javascript', body: `window.TBS_CONFIG = { APPS_SCRIPT_URL: 'http://api.test/', GOOGLE_CLIENT_ID: 'c', POLL_SECONDS: 3600, LIVE_URL: '', PRACTICE_URL: 'http://api.test/' };` });
          const f = path.join(ROOT, rel); if (fs.existsSync(f) && fs.statSync(f).isFile()) return route.fulfill({ status: 200, body: fs.readFileSync(f), contentType: f.endsWith('.html') ? 'text/html' : 'text/javascript' }); }
        return route.fulfill({ status: 204, body: '' }); });
      await p.goto('http://app.test/index.html' + (MODE === 'practice' ? '?practice' : '')); await p.waitForFunction(() => typeof ME !== 'undefined' && ME && STATE && STATE.events && !STATE.loading, null, { timeout: 20000 }); await p.waitForTimeout(500);
      return page = p; };
    const go = async (k, id) => { step = 'go ' + k; await page.evaluate(([k, i]) => { closeModal(); goTo(k, i); }, [k, id]); await page.waitForTimeout(500); };
    // A real tap: the button must show and nothing may cover it.
    const tap = async s => { step = 'tap ' + s; const l = typeof s === 'string' ? page.locator(s).locator('visible=true').first() : s; await l.scrollIntoViewIfNeeded().catch(() => page.waitForTimeout(400)); await (z.touch ? l.tap() : l.click()); await page.waitForTimeout(350); };
    // b715 (Gita's Build Note #225): the delivery confirmation person must be chosen; where a test does not care, To Be Assigned.
    const tba = async () => { if (await page.locator('#ssConfC .pp-in').isVisible().catch(() => false) && !(await page.locator('#ssConfC .pp-in').inputValue())) { await tap('#ssConfC .pp-in'); await page.waitForTimeout(150); await tap('#ssConfC .pp-row[data-v="-"]'); await page.waitForTimeout(120); } };
    const fill = async (s, v) => { step = 'fill ' + s; const l = page.locator(s).locator('visible=true').first(); await l.scrollIntoViewIfNeeded(); await l.fill(v); };
    const text = s => page.evaluate(s => ((document.querySelector(s) || {}).innerText || '').replace(/\s+/g, ' '), s);
    const shot = async n => { if (SHOT) await page.screenshot({ path: `${SHOT}/${n.replace(/\W+/g, '-')}-${z.w}.png` }); };
    const fits = async (n, root) => { const bad = await page.evaluate(root => [...document.querySelectorAll(root + ' *')].filter(e => { const r = e.getBoundingClientRect(); if (!r.width || !e.offsetParent) return false;
        let q = e.parentElement; while (q && q !== document.body) { if (/auto|scroll/.test(getComputedStyle(q).overflowX) && !q.matches('.m-body')) return false; q = q.parentElement; }
        return r.right > document.documentElement.clientWidth + 1 || r.left < -1; }).map(e => e.tagName + '.' + e.className + ':' + e.innerText.slice(0, 30)).slice(0, 4), root || '#modal');
      ck(T + n + ': nothing bleeds', !bad.length, bad); if (SHOT && root) await page.locator(root).first().scrollIntoViewIfNeeded().catch(() => {}); await shot(n); };
    const tick = v => tap(`#modal label:has([data-ctv="${v}"])`);
    const err = () => text('#modalErr');
    const saved = async () => { step = 'saving'; await page.waitForFunction(() => inflight === 0, null, { timeout: 8000 }); await page.waitForTimeout(250); };
    const rowOf = '#log .log-item:has(.badge.ship)', tag = s => page.evaluate(s => ((document.querySelector(s) || {}).textContent || '').trim(), s), badge = () => tag(rowOf + ' .badge.ship');

    await open('owner'); await go('event', 'ev_n');
    // An invoiced order, from the ordinary sale window: payment pending, a very large amount, shipped to the buyer.
    await page.evaluate(b => saleModal({ bookId: b, loc: 'ev_n' }), B); await page.waitForTimeout(400);
    ck(T + 'the sale window asks nothing about shipping until ticked', !(await page.locator('#ssBox').isVisible())); await fits('Sale window');
    await tap('#modal label:has(#ssOn)'); ck(T + 'one tick opens it, and the name', await page.locator('#ssBox').isVisible() && await page.locator('#cname').isVisible() && /\*/.test(await text('#nameLbl'))); await fits('Ship to the buyer opened');
    await tap('#modal [data-pay="none"]'); await fill('#pamt', '98750000.55');
    await tap('#saveSale'); ck(T + 'the buyer\u2019s name is asked for', /name/i.test(await err()), await err());
    await fill('#cname', BUYER); await fill('#cphone', '+919876543210');
    await tap('#saveSale'); ck(T + 'who pays must be said', /who pays/.test(await err()), await err());
    await tap('#ssPay [data-ssp="buyer"]'); await fill('#ssAddr', '1203, Sri Radha Govinda Apartments, Sector 62, Noida, Uttar Pradesh 201309'); await fits('Buyer pays');
    // b715 (Gita's Build Note #225): the devotee in charge of delivery confirmation must be chosen, or To Be Assigned.
    await tap('#saveSale'); ck(T + 'delivery confirmation must be said (b715)', /delivery confirmation/.test(await err()), await err());
    await tap('#ssConfC .pp-in'); await page.waitForTimeout(200); await tap('#ssConfC .pp-row[data-v="-"]'); await page.waitForTimeout(150);
    await tap('#saveSale'); await saved(); let r = await ship();
    ck(T + 'To Be Assigned is kept, chosen by me (b715)', r && r.confName === 'To Be Assigned' && !r.confId, r && [r.confName, r.confId]);
    ck(T + 'saved with the sale, no courier yet', r && r.payer === 'buyer' && !r.sentAt && r.name === BUYER, r);
    ck(T + 'Sales Log: Pending Payment', await badge() === 'Pending Payment', await badge()); await fits('Sales Log row', rowOf);
    // b737 (Gita's live Build Note: "the name of the buyer needs to be listed on the summary. You can remove the payment type"): the buyer, no payment type.
    ck(T + 'the row names the buyer (b737)', (await tag(rowOf + ' .li-buyer')) === BUYER, await tag(rowOf + ' .li-buyer'));
    ck(T + 'and shows no payment type (b737)', await page.locator(rowOf + ' .pt-type').count() === 0);
    // b739 (Gita's live Build Note: "Can we get all this on two lines?"): title line, then buyer, amount and buttons (buttons on their own line on phones).
    const lines = await page.evaluate(r => { const t = s => { const e = document.querySelector(r + ' ' + s); return e ? Math.round(e.getBoundingClientRect().top + e.getBoundingClientRect().height / 2) : null; }; return [t('.li-book'), t('.li-who'), t('.li-buyer'), t('.li-amt'), t('.li-btns')]; }, rowOf);
    const near = (a, b) => a !== null && b !== null && Math.abs(a - b) <= 6;
    ck(T + 'title and day on the first line, buyer and amount together under it (b739)', (z.w <= 560 || near(lines[0], lines[1])) && near(lines[2], lines[3]) && lines[2] > lines[1] + 10, lines);
    ck(T + 'nothing in transit yet', !(await page.locator('#transitPanel').isVisible()));
    ck(T + 'To Do lists it under Orders to Ship', /Orders to Ship/i.test(await text('#todoPanel')) && await page.locator('#shipList .log-item').count() === 1); await fits('To Do', '#todoPanel');
    // The courier.
    await tap(rowOf + ' [data-act="ssopen"]'); await fits('Ship to Buyer window'); await tick('devotee'); await tba(); await tap('#ssSave'); ck(T + 'a devotee needs a name', /devotee/.test(await err()), await err()); await fits('Devotee');
    await tick('shipping'); ck(T + 'the devotee\u2019s boxes go away', !(await page.locator('#ssName').isVisible())); await fill('#ssTrk', 'EE123456789IN-0099887766'); await fill('#ssUrl', 'https://www.indiapost.gov.in/track'); await fill('#ssEta', '2027-01-05'); await fits('Shipping company');
    await tba(); await tap('#ssSave'); await saved(); ck(T + 'Pending Delivery', await badge() === 'Pending Delivery', await badge());
    // b715 (Gita, live Build Note #38): the tracking number on the sale's own line; one tap copies it and opens the tracking website.
    { const tb = rowOf + ' .li-row .sh-trk'; ck(T + 'the tracking number is on the sale\u2019s line (b715)', /EE123456789IN-0099887766/.test(await text(tb)), await text(tb));
      ck(T + 'and fits on the line (b715)', await page.evaluate(s => { const b = document.querySelector(s), r = b.closest('.log-item').getBoundingClientRect(), q = b.getBoundingClientRect(); return q.right <= r.right + 0.5 && q.left >= r.left - 0.5 && q.right <= document.documentElement.clientWidth; }, tb));
      await page.context().route('https://www.indiapost.gov.in/**', r => r.fulfill({ status: 200, contentType: 'text/html', body: 'tracking' }));
      const pop = page.context().waitForEvent('page', { timeout: 5000 }).catch(() => null);
      await page.locator(tb).first().scrollIntoViewIfNeeded(); await (z.touch ? page.locator(tb).first().tap() : page.locator(tb).first().click()); const w = await pop; if (w) await w.waitForLoadState().catch(() => {});
      ck(T + 'one tap opens the tracking website in a new tab (b715)', !!w && /indiapost\.gov\.in\/track/.test(w.url()), w && w.url());
      if (w) await w.close();
      ck(T + 'and copies the number (b715)', await page.evaluate(() => window.__copied || '') === 'EE123456789IN-0099887766' || /copied/i.test(await page.evaluate(() => document.body.innerText)), await page.evaluate(() => window.__copied));
      ck(T + 'the tap did not open the sale (b715)', !(await page.locator(rowOf + '.open').count())); }
    const card = '#transitList .ss-card'; ck(T + 'Books in Transit at the event it was sold from, named by its courier', /India Post/.test(await text(card)) && (await text(card)).includes('Noida Ratha-yatra Festival Grounds \u2192 ' + BUYER), await text(card));
    await tap(card + ' summary .sh-nm'); await fits('Transit card', '#transitPanel');
    await page.evaluate(() => transitReportModal()); await page.waitForTimeout(300); let rep = await page.locator('#repText').inputValue(); ck(T + 'the report says the same', /\*India Post\*/.test(rep) && rep.includes(BUYER) && /Tracking EE123456789IN/.test(rep) && /Total - 1 book\b/.test(rep), rep); await fits('Transit report');
    for (const [k, id, n] of [['region', 'rg_d', 'region'], ['season', '', 'season']]) { await go(k, id); ck(T + 'and at the ' + n, await page.locator(card).count() === 1 && /Noida/.test(await text(card)), await text(card)); }
    await page.evaluate(() => switchSeason(HQ_ID)); await page.waitForTimeout(1500);
    ck(T + 'and at Global Level, in To Do too', await page.evaluate(() => isHQ()) && await page.locator(card).count() === 1 && /Books in Transit/i.test(await text('#hqTodoBody')), [await page.evaluate(() => [STATE.activeSeason, CUR_LEVEL]), await text(card)]); await fits('Global transit', '#transitPanel'); await fits('Global To Do', '#hqTodoPanel');
    await page.evaluate(s => switchSeason(s), SA); await page.waitForTimeout(1500); await go('event', 'ev_n');
    // Received, invoice, paid.
    await tap(rowOf + ' [data-act="ssstep"]'); await saved(); ck(T + 'Delivery Complete', await badge() === 'Delivery Complete', await badge());
    ck(T + 'off Books in Transit, on Invoices to Send', !(await page.locator('#transitPanel').isVisible()) && await page.locator('#invList .log-item').count() === 1 && !(await page.locator('#shipList .log-item').locator('visible=true').count()), await text('#todoPanel')); await fits('Invoice to send', '#todoPanel');
    await tap(rowOf + ' [data-step="invoiced"]'); await saved(); ck(T + 'Payment Incoming', await badge() === 'Payment Incoming', await badge());
    // Undo and redo one step.
    await page.evaluate(() => undoRedo(true)); await page.waitForTimeout(900); ck(T + '\u21b6 takes back the invoice only', await badge() === 'Delivery Complete', await badge());
    await page.evaluate(() => undoRedo(false)); await page.waitForTimeout(900); ck(T + '\u21b7 brings it back', await badge() === 'Payment Incoming', await badge());
    await tap(rowOf + ' [data-act="markpaid"]'); await page.waitForTimeout(300); const pt = page.locator('#modal [data-paytype], #modal [data-pt], .overlay.show select, #modal .btn-primary').first(); await shot('Pay type');
    await page.evaluate(async () => { closeModal(); }); await O({ action: 'markPaid', saleId: (await state()).sales[0].saleId, payType: 'Cash' }); await page.evaluate(() => pull()); await page.waitForTimeout(600);
    ck(T + 'Sale Complete', await badge() === 'Sale Complete', await badge());
    await tap(rowOf + ' .li-chev'); const d = await text(rowOf + ' .li-det'); ck(T + 'the drop-down tells every step and who', /✓ Order in \(Pending Payment\).*Gita Govinda Dasi.*✓ Courier assigned \(Pending Delivery\).*✓ Buyer received \(Delivery Complete\).*✓ Invoice sent \(Payment Incoming\).*✓ Invoice paid \(Sale Complete\)/.test(d) && /Shipping paid by The buyer/i.test(d) && /EE123456789IN/.test(d), d); await fits('Steps in the drop-down', rowOf);

    // From a sale already made, at the warehouse, by a devotee, and we pay.
    await go('region', 'rg_d'); await O({ action: 'sellBundle', keepBundleId: 'B77', location: 'wh_d', items: [{ bookId: B }, { bookId: C }], legs: [{ type: 'Cash', cur: 'INR', amt: 2000 }], name: 'Lila', phone: '+911111111111', override: true }); await page.evaluate(() => pull()); await page.waitForTimeout(600);
    const b77 = '#log .log-item[data-bundle="B77"]'; await tap(b77 + ' .li-chev'); await tap(b77 + ' [data-act="ssopen"]'); await tap('#ssPay [data-ssp="us"]'); ck(T + 'We Pay asks the cost', await page.locator('#syShipAmt').isVisible()); await tick('devotee'); await fill('#ssName', 'Narada Muni Das'); await fill('#ssPhone', '+11081728108');
    await tba(); await tap('#ssSave'); ck(T + 'no cost, no save', /shipping cost/.test(await err()), await err()); await fill('#syShipAmt', '1234567.89'); await fits('We pay, devotee'); await tba(); await tap('#ssSave'); await saved(); await page.waitForTimeout(500);
    const cost = async () => (await O({ action: 'expList', scope: 'all' })).result.filter(x => (x.bookLink || {}).k === 'post'); let e = await cost(); ck(T + 'our cost is an expense on that sale', e.length === 1 && e[0].amt === 1234567.89 && e[0].bookLink.sale === 'B77_0', e);
    ck(T + 'the warehouse\u2019s Books in Transit has it', /Narada Muni Das/.test(await text(card)) && /2 books/.test(await text(card)) && /Delhi.*\u2192 Lila \(buyer\)/.test(await text(card)), await text(card)); await fits('Transit at the warehouse', '#transitPanel');
    // Edited in full, through the sale window as well.
    await page.evaluate(() => { const b = document.createElement('button'); b.dataset.act = 'editbundle'; b.dataset.bundle = 'B77'; document.body.appendChild(b); b.click(); b.remove(); }); await page.waitForTimeout(900);
    ck(T + 'Edit on the sale has it all, with the cost', await page.locator('#ssOn').isChecked() && await page.locator('#ssName').inputValue() === 'Narada Muni Das' && await page.locator('#syShipAmt').inputValue() === '1234567.89', [await page.locator('#ssName').inputValue(), await page.locator('#syShipAmt').inputValue()]); await fits('Edit sale');
    await fill('#ssName', 'Narada Das'); await fill('#syShipAmt', '900'); await tap('#saveBundle'); await saved(); await page.waitForTimeout(500); r = await ship(x => x.id === 'B77'); e = await cost(); ck(T + 'the edit changed both, and doubled neither', r.carrier === 'Narada Das' && e.length === 1 && e[0].amt === 900, [r.carrier, e.map(x => x.amt)]);
    await tap(card + ' summary .sh-nm'); await tap(card + ' [data-act="ssstep"]'); await saved(); r = await ship(x => x.id === 'B77'); ck(T + 'paid already: received is Sale Complete', r.delAt && r.paid && await tag(b77 + ' .badge.ship') === 'Sale Complete', await tag(b77 + ' .badge.ship'));
    await page.evaluate(() => saleShipModal('B77')); await page.waitForTimeout(500); await tap('#modal label:has(#ssDel)'); await tba(); await tap('#ssSave'); await saved(); ck(T + 'Received can be un-ticked', !(await ship(x => x.id === 'B77')).delAt);
    // A new sale we pay for: the cost saved after it, not known yet, or to be paid back.
    const sell = async (n, pick) => { await page.evaluate(b => saleModal({ bookId: b, loc: 'wh_d' }), B); await page.waitForTimeout(400); await fill('#pamt', '500'); await tap('#modal label:has(#ssOn)'); await fill('#cname', n); await tap('#ssPay [data-ssp="us"]'); await pick(); await tba(); await tap('#saveSale'); await saved(); await page.waitForTimeout(700); return ship(x => x.name === n); };
    r = await sell('Known', () => fill('#syShipAmt', '150.25')); e = (await cost()).filter(x => x.bookLink.sale === (r || {}).id); ck(T + 'new sale: its cost is saved with it', e.length === 1 && e[0].amt === 150.25, e);
    r = await sell('Unknown', () => tap('#modal label:has(#syShipUnk)')); ck(T + 'cost not known yet: a Pending Expense on the To Do', r && await page.evaluate(id => pendExps().some(x => x.bookLink && x.bookLink.sale === id), r.id), r);
    r = await sell('Payback', async () => { await fill('#syShipAmt', '77'); await tap('#modal label:has(input[name="syShipRb"][value="1"])'); }); const rm = await text('#modal'); ck(T + 'to be paid back: the reimbursement form opens', r && /reimburse/i.test(rm) && await page.locator('#overlay.show').count() === 1, rm.slice(0, 200)); await fits('Reimbursement'); await page.evaluate(() => closeModal());
    await page.evaluate(id => saleShipModal(id), r.id); await page.waitForTimeout(500); await tap('#ssOff'); await tap('.sure-ov [data-sure="1"]'); await saved(); ck(T + 'Not Shipped takes it off, the sale stays', !(await ship(x => x.id === r.id)) && (await state()).sales.some(x => x.saleId === r.id));
    // Multiple Book Sale window.
    await page.evaluate(() => bundleModal()); await page.waitForTimeout(400); await tap('#modal label:has(#ssOn)'); await fits('Multiple Book Sale'); await page.evaluate(() => closeModal());
    ck(T + 'no page errors', !page.errs.length && !page.said.length, [page.errs, page.said]); await page.context().close();

    // The Inventory role: the parcels, never the money.
    await O({ action: 'sell', saleId: 's9', location: 'wh_d', bookId: B, legs: [{ type: 'Pending', cur: 'INR', amt: 555 }], pending: true, name: 'Uma', ship: { payer: 'buyer' } });
    await open('inv'); await go('region', 'rg_d'); const it = await text('#shipList') + await text('#transitList'); ck(T + 'Inventory: order to ship and the parcel, no payment words', /Uma/.test(it) && /Narada Das/.test(it) && !/Payment|paid by|555/i.test(it), it); await fits('Inventory To Do', '#bottomRow');
    await tap('#shipList .ss-card summary .sh-nm'); await tap('#shipList [data-act="ssopen"]'); ck(T + 'Inventory is not asked who pays', !(await page.locator('#ssPay').count())); await tick('shipping'); await tba(); await tap('#ssSave'); await saved(); ck(T + 'Inventory assigns the courier', !!(await ship(x => x.id === 's9')).sentAt);
    ck(T + 'no page errors (Inventory)', !page.errs.length, page.errs); await page.context().close();
    // The buyer's shipping is its own line, never a donation (b689), as a Regional Lead sees it.
    await O({ action: 'setPrices', regionId: 'rg_d', prices: { [B]: { INR: 2500 } } }); await O({ action: 'peopleAdd', email: 'rl@example.com', name: 'Rita Lead', role: 'RL', placeId: 'rg_d' });
    await open('rl'); await go('event', 'ev_n'); const dn = () => page.evaluate(() => scopedSales().filter(realDon).length + ' ' + document.querySelector('.don-card').innerText.replace(/\s+/g, ' ')), dn0 = await dn();
    await page.evaluate(b => saleModal({ bookId: b, loc: 'ev_n' }), B); await page.waitForTimeout(400); await tap('#modal label:has(#ssOn)'); await tap('#ssPay [data-ssp="buyer"]'); await fill('#pamt', '98752800.55'); await fill('#cname', 'Asha'); await tba(); await tap('#saveSale'); await saved(); await page.waitForTimeout(500);
    ck(T + 'a Regional Lead: the shipping is a row of its own', (await state()).sales.some(x => /_s$/.test(x.saleId) && x.p1amt === 98750300.55)); ck(T + 'and the Donation box does not count it', (await dn()) === dn0, [dn0, await dn()]);
    await page.evaluate(() => { closeModal(); STATE.rates.perUsd.INR = 85; renderAll(); }); await page.waitForTimeout(400); ck(T + 'the totals card: Shipping paid by buyers', /Shipping paid by buyers.*98,750,300\.55/i.test(await page.evaluate(() => (document.querySelector('.sub-ship') || {}).textContent || '')), await page.evaluate(() => (document.querySelector('.sub-ship') || {}).textContent || '')); await fits('Totals with shipping', '#totals');
    } catch (e) { ck(T + 'finished (at: ' + step + ')', false, String(e.message || e).slice(0, 1500)); try { if (SHOT) await page.screenshot({ path: `${SHOT}/ERR-${z.w}.png` }); await page.context().close(); } catch (x) {} }
  }
  await browser.close();
  const bad = t.filter(q => !q[1]); t.forEach(q => console.log((q[1] ? '  ok    ' : '  FAIL  ') + q[0]));
  console.log(bad.length ? bad.length + ' of ' + t.length + ' FAILED' : 'All ' + t.length + ' passed'); process.exit(bad.length ? 1 : 0);
})();
