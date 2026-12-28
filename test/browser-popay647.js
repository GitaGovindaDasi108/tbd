/* Optional, needs Playwright + Chromium: node test/browser-popay647.js   (SHOT=dir keeps screenshots, ONLY=390 one size)
   b647 (Gita, 28 Dec 2026, 12:21 PM IST, practice): a spreadsheet pre-order paid for at an event is not sold there; its money is in
   the taker's "My cash", in Reconcile, and in the small gray "Total Collections (Pre-Order)" under the big Total Collections. */
const { chromium } = (()=>{ try{ return require('playwright'); }catch(e){ return require(require('child_process').execSync('npm root -g').toString().trim()+'/playwright'); } })();
const fs = require('fs'), path = require('path'), ROOT = path.join(__dirname, '..'), SHOT = process.env.SHOT || '';
require('child_process').execFileSync(process.execPath, [path.join(ROOT, 'server', 'build.cjs')], { stdio: 'ignore' });
const SIZES = [{ tag: 'iPhone SE', w: 320, h: 568, touch: 1 }, { tag: 'Android', w: 360, h: 740, touch: 1 }, { tag: 'iPhone', w: 390, h: 844, touch: 1 }, { tag: 'desktop', w: 1280, h: 900 }].filter(z => !process.env.ONLY || z.w === Number(process.env.ONLY));
(async () => {
  const { DatabaseSync } = require('node:sqlite'), { makeServer } = await import(path.join(ROOT, 'server', 'src', 'core.js'));
  const browser = await chromium.launch(), t = [], ck = (n, ok, why) => t.push([n + (ok || why === undefined ? '' : ' ' + JSON.stringify(why)), !!ok]);
  for (const z of SIZES) { const T = z.tag + ': '; let page, step = '';
    try {
    const db = new DatabaseSync(':memory:'), exec = (s, ...p) => { const st = db.prepare(s); return /^\s*select/i.test(s) ? st.all(...p) : (st.run(...p), []); };
    const srv = makeServer({ exec, timeZone: 'UTC', fetchImpl: async () => { throw new Error('offline'); }, googleClientId: 'c', adminEmails: 'owner@example.com', practice: true });
    const as = async (w, p) => { exec('INSERT OR REPLACE INTO session (token, email, exp, made) VALUES (?, ?, ?, ?)', 'T-' + w, w + '@example.com', Date.now() + 864e5, Date.now());
      return JSON.parse(await srv.request({ postData: { contents: JSON.stringify(Object.assign({ s: 'T-' + w }, p)) } })); };
    const st0 = (await as('owner', { action: 'getState' })).state, SA = st0.activeSeason, B = st0.books[0].id;
    const O = async (p, w) => { const r = await as(w || 'owner', Object.assign({ season: SA }, p)); if (!r.ok) throw new Error(p.action + ': ' + r.error); return r; };
    const state = async w => (await O({ action: 'getState' }, w)).state;
    await O({ action: 'setMyName', name: 'Gita Govinda Dasi' });
    await O({ action: 'createRegion', regionId: 'rg_d', whLoc: 'wh_d', name: 'Delhi', currencies: 'INR' });
    await O({ action: 'setPrices', regionId: 'rg_d', prices: { [B]: { INR: 2500000.5 } } });
    await O({ action: 'createEvent', eventId: 'ev_r', name: 'Rohini Festival Grounds', regionId: 'rg_d' });
    await O({ action: 'peopleAdd', email: 'sel@example.com', name: 'Sita Seller', role: 'S', placeId: 'ev_r' });
    await O({ action: 'adjustStockBulk', location: 'ev_r', items: [{ bookId: B, delta: 20 }], override: true, movePrefix: 'Ma' });
    const KEY = (await O({ action: 'poSheetSet', seasonId: SA, bookId: B, url: 'https://docs.google.com/spreadsheets/d/127x05oEh2nvcPjD9mheAhlIbAjy5_Fu7HqP3OcBI2gg/edit', title: 'Pre-orders' })).result.key;
    const header = ['Timestamp', 'Your Legal Name', 'Your Email', 'Your Phone number', 'Number of books', 'I will pick up the book in this city', 'payment', 'Book Handed over', 'Remarks'];
    const rows = [['Gopi', 'No', '1'], ['Hari', 'No', '3'], ['Prepaid', 'yes', '1']].map((r, i) => [`12/${i + 1}/2026 10:00:00`, r[0], r[0] + '@x.com', '1', r[2], 'Delhi', r[1], 'No', '']);
    const sy = JSON.parse(await srv.request({ postData: { contents: JSON.stringify({ action: 'poSheetSync', key: KEY, header, rows }) } })); if (!sy.ok) throw new Error(sy.error);
    await O({ action: 'sell', saleId: 's1', location: 'ev_r', bookId: B, legs: [{ type: 'Cash', cur: 'INR', amt: 1000 }] }, 'sel');
    const open = async w => { step = 'open ' + w;
      const ctx = await browser.newContext({ viewport: { width: z.w, height: z.h }, hasTouch: !!z.touch, isMobile: !!z.touch, deviceScaleFactor: SHOT ? 2 : 1 }), p = await ctx.newPage(); p.setDefaultTimeout(8000); p.errs = [];
      p.on('pageerror', e => p.errs.push(e.message)); p.on('dialog', d => d.accept()); await as(w, { action: 'me' });
      await p.addInitScript(s => { localStorage.setItem('tbs_session', s); localStorage.setItem('practice:tbs_session', s); }, 'T-' + w);
      await p.route('**/*', async route => { const u = route.request().url();
        if (u.startsWith('http://api.test/')) return route.fulfill({ status: 200, contentType: 'application/json', body: await srv.request({ postData: { contents: route.request().postData() || '{}' } }) });
        if (u.startsWith('http://app.test/')) { const rel = new URL(u).pathname.slice(1) || 'index.html';
          if (rel === 'config.js') return route.fulfill({ status: 200, contentType: 'text/javascript', body: `window.TBS_CONFIG = { APPS_SCRIPT_URL: 'http://api.test/', GOOGLE_CLIENT_ID: 'c', POLL_SECONDS: 3600, LIVE_URL: '', PRACTICE_URL: 'http://api.test/' };` });
          const f = path.join(ROOT, rel); if (fs.existsSync(f) && fs.statSync(f).isFile()) return route.fulfill({ status: 200, body: fs.readFileSync(f), contentType: f.endsWith('.html') ? 'text/html' : 'text/javascript' }); }
        return route.fulfill({ status: 204, body: '' }); });
      await p.goto('http://app.test/index.html?practice'); await p.waitForFunction(() => typeof ME !== 'undefined' && ME && STATE && STATE.events && !STATE.loading, null, { timeout: 20000 }); await p.waitForTimeout(500);
      page = p; await p.evaluate(() => { closeModal(); goTo('event', 'ev_r'); }); await p.waitForTimeout(600); };
    // A real tap: the button must show and nothing may cover it.
    const tap = async s => { step = 'tap ' + s; const l = typeof s === 'string' ? page.locator(s).first() : s; await l.scrollIntoViewIfNeeded(); await (z.touch ? l.tap() : l.click()); await page.waitForTimeout(450); };
    const text = s => page.evaluate(s => ((document.querySelector(s) || {}).innerText || '').replace(/\s+/g, ' '), s);
    const fits = async (n, root) => { const bad = await page.evaluate(([root, z320]) => [...document.querySelectorAll(root + ' *')].filter(e => { const r = e.getBoundingClientRect(); if (!r.width || !e.offsetParent || e.closest('[class*="sn-"], .sidenav, #sidenav') || (z320 && e.closest('.sortbar'))) return false;
        let q = e.parentElement; while (q && q !== document.body) { if (/auto|scroll/.test(getComputedStyle(q).overflowX) && !q.matches('.m-body')) return false; q = q.parentElement; }
        return r.right > document.documentElement.clientWidth + 1 || r.left < -1; }).map(e => e.tagName + '.' + e.className + ':' + e.innerText.slice(0, 30)).slice(0, 4), [root, z.w === 320]);   // the Sales Log's filters at 320 px already do on main (browser-rsdeliver578)
      ck(T + n + ': nothing bleeds', !bad.length, bad); if (SHOT) await page.screenshot({ path: `${SHOT}/pp-${n.replace(/\W+/g, '-')}-${z.w}.png` }); };
    const my = () => page.evaluate(() => { const m = myCashHere() || {}; return JSON.stringify(m.withThem || m); });
    const cash = () => page.evaluate(() => { const p = cashPeopleAt('ev_r', []).people || cashPeopleAt('ev_r', []); return Object.values(p).filter(x => x.name).map(x => x.name + ' ' + (x.taken.INR || 0)); });
    const card = () => page.evaluate(() => { const c = document.querySelector('.tc-coll:not(.tc-hq)') || document.querySelector('.tc-coll'); return c ? c.innerText.replace(/\s+/g, ' ') : ''; });

    // ---- the Seller: delivers and takes cash
    await open('sel');
    const row = n => page.locator('#preList .log-item', { hasText: n });
    await page.evaluate(() => document.querySelector('#preList .log-item').click()); await page.waitForTimeout(150);
    const pay = async (n, act, type) => { await tap(row(n).locator(`[data-act="${act}"]`)); await page.evaluate(ty => { const s = document.querySelector('#mpType'); s.value = [...s.options].find(o => o.value === ty).value; }, type); await fits(act + ' window', '#modal'); await tap('#mpSave'); await page.waitForTimeout(700); };
    await pay('Gopi', 'deliver', 'Cash');
    let s = await state(), g = s.sales.find(x => x.name === 'Gopi');
    ck(T + 'Deliver with cash: still Delhi\'s sale, the cash Rohini\'s by the Seller', g.location === 'wh_d' && g.type === 'SALE' && g.payAt && g.payAt.l === 'ev_r' && g.payAt.b === 'Sita Seller', g);
    ck(T + 'the Seller\'s cash has it', (await cash()).includes('Sita Seller 2501000.5'), await cash());
    ck(T + 'My cash on screen has it', /25,?01,?000|2,?501,?000/.test(await page.evaluate(() => document.body.innerText)), await my().catch(e => e.message));
    ck(T + 'not one of the Seller\'s or the event\'s sales', await page.evaluate(() => scopedSales().length === 1)); await fits('Seller page', 'main, body');
    await tap('#undoBtn'); await page.waitForTimeout(900); ck(T + '↶ takes the cash back out', (await cash()).includes('Sita Seller 1000'), await cash());
    await tap('#redoBtn'); await page.waitForTimeout(900); ck(T + '↷ puts it back', (await cash()).includes('Sita Seller 2501000.5'), await cash());
    await pay('Hari', 'markpaid', 'Card').catch(e => ck(T + 'Mark paid', false, e.message.slice(0, 200)));
    ck(T + 'Mark paid, three copies by card: Rohini\'s money', (await state()).sales.filter(x => x.name === 'Hari' && x.payAt && x.payAt.l === 'ev_r').length === 3);
    await tap(row('Prepaid').locator('[data-act="deliver"]')); await page.waitForTimeout(700);
    ck(T + 'paid before the event, delivered here: no money here', !(await state()).sales.find(x => x.name === 'Prepaid').payAt);
    ck(T + 'no page errors (Seller)', !page.errs.length, page.errs); await page.context().close();

    // ---- Gita at the event
    await open('owner'); const c = await card(), flat = c.replace(/,/g, '');
    ck(T + 'the big Total Collections leaves pre-orders out, the small line has only what was taken here', /Total Collections/i.test(c) && /Total Collections \(Pre-Order\) ₹?\s?10000002/i.test(flat) && !/1000100/.test(flat.split(/\(Pre-Order\)/i)[0]), c);
    const st = await page.evaluate(() => { const a = document.querySelector('.tc-coll .tc-q3 .tc-cur') || document.querySelector('.tc-coll .value'), b = document.querySelector('.tc-po'), A = getComputedStyle(a), P = getComputedStyle(b); return [parseFloat(getComputedStyle(document.querySelector('.tc-coll .value')).fontSize) > 1.4 * parseFloat(P.fontSize), P.color, b.getBoundingClientRect().top >= a.getBoundingClientRect().bottom - 2, b.scrollWidth <= b.clientWidth + 1]; });
    ck(T + 'it is small, gray and underneath', st[0] && st[1] === 'rgb(122, 110, 99)' && st[2] && st[3], st);
    await page.locator('.tc-po').scrollIntoViewIfNeeded(); await fits('Totals', 'main, body');
    const rep = await page.evaluate(() => buildReport('cash')), L = rep.replace(/,/g, '').split('\n').filter(x => /Total Collections/.test(x));
    ck(T + 'the WhatsApp report says the same', L.length === 2 && /1000\b/.test(L[0]) && !/10000002/.test(L[0]) && /Pre-Order\).*10000002/.test(L[1]), L);
    const ex = await page.evaluate(() => JSON.stringify(reconExpected('ev_r')));
    ck(T + 'Reconcile expects the event\'s cash and card with the pre-orders', /2501000\.5/.test(ex) && /7500001\.5/.test(ex), ex);
    const wh = await page.evaluate(() => JSON.stringify(reconExpected('wh_d')));
    ck(T + 'the warehouse expects only what was paid before', !/7500001\.5/.test(wh) && /2500000\.5/.test(wh) && !/5000001/.test(wh), wh);
    ck(T + 'Sales by Seller has the Seller\'s money', /25,?01,?000|2,?501,?000|1,?00,?01,?002|10,?001,?002/.test(await text('#sellerList')), await text('#sellerList'));
    // The Seller hands all of it over, and Gita receives it.
    const before = await page.evaluate(() => JSON.stringify([[...((ctLots(ctScope()).L['ev_r']||{}).INR || new Map()).values()].reduce((a, b) => a + b, 0), ctHolders('ev_r', { INR: 2501000.5 }, {}).map(h => [h.name, h.m])], (k, v) => v instanceof Map ? [...v] : v));
    ck(T + 'Track Cash has the cash at Rohini', /^\[2501000\.5,.*Sita Seller/.test(before), before.slice(0, 400));
    await O({ action: 'handoverCash', id: 'ho1', location: 'ev_r', toId: 'owner@example.com', toName: 'Gita Govinda Dasi', amounts: { INR: 2501000.5 } }, 'sel'); await O({ action: 'handoverAnswer', id: 'ho1', accept: true });
    await page.reload(); await page.waitForFunction(() => typeof ME !== 'undefined' && ME && STATE && STATE.events && !STATE.loading, null, { timeout: 20000 }); await page.waitForTimeout(700); await page.evaluate(() => { closeModal(); goTo('event', 'ev_r'); }); await page.waitForTimeout(500);
    const held = await page.evaluate(() => JSON.stringify([ctHolders('ev_r', { INR: 2501000.5 }, {}).map(h => [h.name, h.mine]), Object.values(cashPeopleAt('ev_r', handoversHere()).people).map(x => [x.name, x.withThem.INR || 0])]));
    ck(T + 'handed over in full: with Gita, nothing left with the Seller', held === '[[["Gita Govinda Dasi",true]],[["Sita Seller",0]]]', held);
    await tap('#invHeading .tl-recon'); await page.waitForTimeout(400); await fits('Reconcile', '#modal'); await page.evaluate(() => closeModal());
    await page.evaluate(() => { goTo('region', 'rg_d'); }); await page.waitForTimeout(500); ck(T + 'the region has no second line', !(await page.locator('.tc-po').count()));
    ck(T + 'no page errors (Gita)', !page.errs.length, page.errs); await page.context().close();
    } catch (e) { ck(T + 'STOPPED at ' + step, false, String(e.message).slice(0, 500)); }
  }
  await browser.close(); let bad = 0; t.forEach(([n, ok]) => { if (!ok) bad++; console.log((ok ? 'PASS ' : 'FAIL ') + n); });
  console.log(bad ? bad + ' failed' : 'all ' + t.length + ' passed'); process.exit(bad ? 1 : 0);
})();
