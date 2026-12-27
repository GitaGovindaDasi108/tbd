/* Optional, needs Playwright + Chromium: node test/browser-rcsave627.js   (SHOT=dir keeps screenshots)
   b627 (Gita, 27 Dec 2026 11:50 AM IST: "We need a save option for reconcilation from a lead/admin screen (where we get all
   three options of inventory, cash and GPAY.) Save and exit option."): Save and Exit on every page of Reconcile, picked up
   again on the page it was left, on another device too; nothing is counted or moved by it; only that person gets it back; it is gone once
   submitted or started over; someone who does one part only does not have it. */
const { chromium } = (()=>{ try{ return require('playwright'); }catch(e){ return require(require('child_process').execSync('npm root -g').toString().trim()+'/playwright'); } })();
const fs = require('fs'), path = require('path'), ROOT = path.join(__dirname, '..'), SHOT = process.env.SHOT || '', PRACTICE = !!process.env.PRACTICE;   // live since b632; PRACTICE=1 tries the practice space
require('child_process').execFileSync(process.execPath, [path.join(ROOT, 'server', 'build.cjs')], { stdio: 'ignore' });
const SIZES = [{ tag: 'iPhone SE', w: 320, h: 568, touch: 1 }, { tag: 'Android', w: 360, h: 740, touch: 1 }, { tag: 'iPhone', w: 390, h: 844, touch: 1 }, { tag: 'desktop', w: 1280, h: 900 }].filter(z => !process.env.ONLY || z.w === Number(process.env.ONLY));
(async () => {
  const { DatabaseSync } = require('node:sqlite'), { makeServer } = await import(path.join(ROOT, 'server', 'src', 'core.js'));
  const browser = await chromium.launch(), t = [], ck = (n, ok, why) => t.push([n + (ok || why === undefined ? '' : ' ' + JSON.stringify(why)), !!ok]);
  for (const z of SIZES) { const T = z.tag + ': '; let page, step = '';
    try {
    const db = new DatabaseSync(':memory:'), exec = (s, ...p) => { const st = db.prepare(s); return /^\s*select/i.test(s) ? st.all(...p) : (st.run(...p), []); };
    const srv = makeServer({ exec, timeZone: 'UTC', fetchImpl: async () => { throw new Error('offline'); }, googleClientId: 'c', adminEmails: 'owner@example.com', practice: PRACTICE });
    const as = async (w, p) => { exec('INSERT OR REPLACE INTO session (token, email, exp, made) VALUES (?, ?, ?, ?)', 'T-' + w, w + '@example.com', Date.now() + 864e5, Date.now());
      return JSON.parse(await srv.request({ postData: { contents: JSON.stringify(Object.assign({ s: 'T-' + w }, p)) } })); };
    const st0 = (await as('owner', { action: 'getState' })).state, SA = st0.activeSeason, B = st0.books[0].id, C = st0.books[1].id;
    const O = async (p, w) => { const r = await as(w || 'owner', Object.assign({ season: SA }, p)); if (!r.ok) throw new Error(p.action + ': ' + r.error); return r; };
    const state = async w => (await O({ action: 'getState' }, w)).state;
    await O({ action: 'setMyName', name: 'Gita Govinda Dasi' });
    await O({ action: 'createRegion', regionId: 'rg_d', whLoc: 'wh_d', name: 'Delhi', currencies: 'INR' });
    for (const [id, n] of [['ev_n', 'Noida Ratha-yatra Festival Grounds'], ['ev_g', 'Gurugram'], ['ev_e', 'Empty Event']]) await O({ action: 'createEvent', eventId: id, name: n, regionId: 'rg_d' });
    await O({ action: 'peopleAdd', email: 'other@example.com', name: 'Rita Lead', role: 'RL', placeId: 'rg_d' });
    await O({ action: 'peopleAdd', email: 'boss@example.com', name: 'Boss Lead', role: 'RL', placeId: 'rg_d' });
    await O({ action: 'peopleAdd', email: 'cash@example.com', name: 'Cash Lila', role: 'S', placeId: 'ev_g' });
    await O({ action: 'adjustStockBulk', location: 'wh_d', items: [{ bookId: B, delta: 40 }, { bookId: C, delta: 40 }], override: true, movePrefix: 'Ma' });
    await O({ action: 'transferMulti', moves: [{ from: 'wh_d', to: 'ev_n', bookId: B, qty: 20 }, { from: 'wh_d', to: 'ev_n', bookId: C, qty: 7 }], movePrefix: 'Mb' });
    await O({ action: 'sell', saleId: 's1', location: 'ev_n', bookId: B, legs: [{ type: 'Cash', cur: 'INR', amt: 12500000.5 }] });
    await O({ action: 'sell', saleId: 's2', location: 'ev_n', bookId: B, legs: [{ type: 'GPay', cur: 'INR', amt: 98750000 }] });
    await O({ action: 'sell', saleId: 's3', location: 'ev_e', custom: '', bookId: B, legs: [{ type: 'Cash', cur: 'INR', amt: 500 }] }).catch(() => {});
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
      await p.goto('http://app.test/index.html' + (PRACTICE ? '?practice' : '')); await p.waitForFunction(() => typeof ME !== 'undefined' && ME && STATE && STATE.events && !STATE.loading, null, { timeout: 20000 }); await p.waitForTimeout(500);
      return page = p; };
    const go = async (k, id) => { await page.evaluate(([k, i]) => { closeModal(); goTo(k, i); }, [k, id]); await page.waitForTimeout(450); };
    // A real tap: the button must show and nothing may cover it.
    const tap = async s => { step = 'tap ' + s; const l = typeof s === 'string' ? page.locator(s).first() : s; await l.scrollIntoViewIfNeeded(); await (z.touch ? l.tap() : l.click()); await page.waitForTimeout(400); };
    const text = s => page.evaluate(s => ((document.querySelector(s) || {}).innerText || '').replace(/\s+/g, ' '), s);
    const fits = async (n, root) => { const bad = await page.evaluate(root => [...document.querySelectorAll(root + ' *')].filter(e => { const r = e.getBoundingClientRect(); if (!r.width || !e.offsetParent) return false;
        let q = e.parentElement; while (q && q !== document.body) { if (/auto|scroll/.test(getComputedStyle(q).overflowX) && !q.matches('.m-body')) return false; q = q.parentElement; }
        return r.right > document.documentElement.clientWidth + 1 || r.left < -1; }).map(e => e.tagName + '.' + e.className + ':' + e.innerText.slice(0, 30)).slice(0, 4), root || '#modal');
      ck(T + n + ': nothing bleeds', !bad.length, bad); if (SHOT) await page.screenshot({ path: `${SHOT}/rs-${n.replace(/\W+/g, '-')}-${z.w}.png` }); };
    const recon = () => tap('#invHeading .tl-recon');
    const xin = id => page.locator(`#xfBody .xf-in[data-book="${id}"]`), vis = s => page.locator(s).isVisible();
    const again = async w => { await page.waitForTimeout(500); const e = page.errs; ck(T + 'no page errors', !e.length, e); await page.context().close(); await open(w || 'owner'); await go('event', 'ev_n'); };

    await open('owner'); await go('event', 'ev_n'); await recon();
    ck(T + 'Save and Exit is there on the first page', await vis('#xfSaveExit')); await tap('#xfSaveExit');
    ck(T + 'with nothing entered it says so', /Nothing has been entered yet/.test(await text('#modalErr')), await text('#modalErr'));
    await tap('#xfRcWh'); await xin(B).fill('17'); await fits('Books page'); await tap('#xfSaveExit');
    ck(T + 'it closes', !(await page.evaluate(() => document.querySelector('#overlay').classList.contains('show')))); await page.waitForTimeout(400);
    ck(T + 'the bar says it is saved, not finished', /Reconcile saved, not finished/.test(await text('#reconBar')), await text('#reconBar')); await fits('Bar', '#reconBar');
    let s = await state();
    ck(T + 'nothing is counted or moved', !(s.recon || []).some(r => r.location === 'ev_n') && s.inventory.find(x => x.location === 'ev_n' && x.bookId === B).qty === 18 && !(s.rcHolds || []).length);
    ck(T + 'nobody else gets it', !(await state('other')).rcDrafts && (s.rcDrafts || []).length === 1);

    // another device: the books as typed, one title still empty
    await again(); await recon();
    ck(T + 'another device has the count, and the empty one stays empty', await xin(B).inputValue() === '17' && await xin(C).inputValue() === '', [await xin(B).inputValue(), await xin(C).inputValue()]);
    ck(T + 'the warehouse is still chosen', /Delhi/.test(await page.locator('#xfTo .pp-in').inputValue())); ck(T + 'it says when it was saved', /Saved .* Start over/.test(await text('#modal .rc-saved')), await text('#modal .rc-saved')); await fits('Books again');
    await xin(C).fill('7'); await page.evaluate(() => { const r = document.querySelector('#xfShip input[name="xfShipQ"][value="1"]'); r.click(); }); await page.locator('#xfShipAmt').fill('350');
    await tap('#xfGo'); ck(T + 'page 2 has it', await vis('#xfStep2') && await vis('#xfSaveExit'));
    await page.evaluate(() => { const i = document.querySelector('#xfWrap [data-k="carrier"]'); i.value = 'Narada Muni'; i.dispatchEvent(new Event('input', { bubbles: true })); }); await fits('Courier page'); await tap('#xfSaveExit'); await again(); await recon(); await page.waitForTimeout(300);
    ck(T + 'it opens on the couriers page, filled in', await vis('#xfStep2') && await page.locator('#xfWrap [data-k="carrier"]').inputValue() === 'Narada Muni');
    await tap('#xfBack'); ck(T + 'the shipping cost is kept', await page.locator('#xfShipAmt').inputValue() === '350', await page.locator('#xfShipAmt').inputValue()); await tap('#xfGo');
    await tap('#xfGo'); ck(T + 'Money page', await page.locator('#modal .rc-pin').first().isVisible());
    const pin = k => page.locator(`#modal .rc-pin[data-t="${k}"]`); await pin('Cash').fill('12500000'); ck(T + 'Money has it', await vis('#rcSaveExit')); await fits('Money page'); await tap('#rcSaveExit');
    await O({ action: 'sell', saleId: 's9', location: 'ev_n', bookId: C, legs: [{ type: 'GPay', cur: 'INR', amt: 700 }] });
    await again(); await recon(); await page.waitForTimeout(500);
    ck(T + 'it opens on Money, the cash filled in', await pin('Cash').isVisible() && await pin('Cash').inputValue() === '12500000' && await pin('GPay').inputValue() === '');
    ck(T + 'a sale made since is pointed out', /1 sale was made here since you saved/.test(await text('#modal .m-body')), await text('#modal .m-body')); await fits('Money again');
    await pin('GPay').fill('98750700'); await tap('#rcNext'); ck(T + 'the Confirm page has it', await vis('#rcSaveExit')); await fits('Confirm page'); await tap('#rcSaveExit');
    await again(); await recon(); await page.waitForTimeout(500); ck(T + 'it opens on Confirm', await vis('#rcSave'));
    await tap('#rcBack'); await tap('#rcBack'); await tap('#xfBack'); await xin(C).fill('6'); await tap('#xfGo'); await tap('#xfGo'); ck(T + 'back to the books and forward keeps the money', await pin('GPay').inputValue() === '98750700');
    await tap('#rcNext'); await tap('#rcSave'); await page.waitForTimeout(900); s = await state(); const pays = (s.recon || []).filter(r => r.kind === 'pay' && r.location === 'ev_n');
    ck(T + 'Submit saves the count, the money and the books going', (s.recon || []).some(r => r.kind === 'count' && r.location === 'ev_n') && pays.length === 2 && (s.shipments || []).some(x => x.carrier === 'Narada Muni') && s.inventory.find(x => x.location === 'ev_n' && x.bookId === B).qty === 1, [pays, s.shipments]);
    ck(T + 'and the saved one is gone', !(s.rcDrafts || []).length && !/not finished/.test(await text('#reconBar')), await text('#reconBar'));

    // no books here: Money and Confirm only; Start over
    await go('event', 'ev_e'); await recon(); if (await page.locator('#modal .rc-pin').count()) { await page.locator('#modal .rc-pin').first().fill('480'); await tap('#rcSaveExit'); await page.waitForTimeout(500); await recon();
      ck(T + 'an event with no books keeps its money too', await page.locator('#modal .rc-pin').first().inputValue() === '480'); await tap('#modal [data-rcover]'); await tap('.sure-ov [data-sure="1"]'); await page.waitForTimeout(500);
      ck(T + 'Start over clears it', await page.locator('#modal .rc-pin').first().inputValue() !== '480' && !(await page.locator('#modal .rc-saved').count()) && !((await state()).rcDrafts || []).length); }
    else { await page.evaluate(() => closeModal()); }
    // a region's warehouse, on the older screen in live, on the transfer's table in practice (b641)
    const WS = PRACTICE ? '#xfSaveExit' : '#rcSaveExit', WI = PRACTICE ? `#xfBody .xf-in[data-book="${B}"]` : `#modal .rc-in[data-book="${B}"]`;
    await go('region', 'rg_d'); await page.evaluate(() => reconModal(CUR_LOC)); await page.waitForTimeout(400);
    ck(T + 'a warehouse has it', await vis(WS)); await page.locator(WI).fill('20'); await fits('Warehouse'); await tap(WS); await page.waitForTimeout(400); await page.evaluate(() => reconModal(CUR_LOC)); await page.waitForTimeout(400);
    ck(T + 'and keeps its count', await page.locator(WI).inputValue() === '20'); await tap('#modal [data-rcover]'); await tap('.sure-ov [data-sure="1"]');
    // itemized boxes come back as packed
    await O({ action: 'transferMulti', moves: [{ from: 'wh_d', to: 'ev_g', bookId: B, qty: 3 }], movePrefix: 'Mg' }); await page.evaluate(() => pull()); await go('event', 'ev_g'); await recon(); await tap('#xfRcWh');
    await tap(page.locator('#xfBody label', { hasText: 'Itemized Boxes' })); const lb = () => page.locator('#xfBoxes input[type=number]:visible').last(); await lb().fill('3'); await page.waitForTimeout(300);
    const seen = () => page.evaluate(() => [...document.querySelectorAll('#xfBoxes input')].map(i => i.value).join('|') + (document.querySelector('#xfBoxes') || {}).innerText.replace(/\s+/g, ' ')); const was = await seen(); await tap('#xfSaveExit'); await page.waitForTimeout(400); await recon();
    ck(T + 'itemized boxes come back as they were', /3/.test(was) && await seen() === was, [was, await seen()]); await fits('Boxes'); await tap('#modal [data-rcover]'); await tap('.sure-ov [data-sure="1"]');
    ck(T + 'no page errors (owner)', !page.errs.length, page.errs); await page.context().close();
    // someone named for one part has no Save and Exit
    await O({ action: 'reconOwner', location: 'ev_g', part: 'cash', email: 'cash@example.com', name: 'Cash Lila' }); await O({ action: 'reconOwner', location: 'ev_g', part: '', email: 'boss@example.com', name: 'Boss Lead' });
    await open('other'); await go('event', 'ev_g'); await recon(); ck(T + 'someone doing only a part does not have it', !(await page.locator('#xfSaveExit, #rcSaveExit').count())); await page.context().close();
    } catch (e) { ck(T + 'STOPPED at ' + step, false, String(e.message).slice(0, 500)); if (page) ck(T + 'errors', false, [page.errs, await page.evaluate(() => (document.querySelector('#modal') || {}).innerText).catch(() => '')]); } }
  await browser.close(); let bad = 0; t.forEach(([n, ok]) => { if (!ok) bad++; console.log((ok ? 'PASS ' : 'FAIL ') + n); });
  console.log(bad ? bad + ' failed' : 'all ' + t.length + ' passed'); process.exit(bad ? 1 : 0);
})();
