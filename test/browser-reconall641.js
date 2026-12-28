/* Optional, needs Playwright + Chromium: node test/browser-reconall641.js   (SHOT=dir keeps screenshots, ONLY=390 one size)
   b641 (Gita, 27 Dec 2026: "The new transfer books style protocol should be everywhere, even when there are no managers
   assigned. Cash and Digital Payment can be on the same page when there are no managers."): in practice a region's
   warehouse, a place already counted, a closed event and someone who only sees the books get the newer Reconcile pages;
   live is unchanged. */
const { chromium } = (()=>{ try{ return require('playwright'); }catch(e){ return require(require('child_process').execSync('npm root -g').toString().trim()+'/playwright'); } })();
const fs = require('fs'), path = require('path'), ROOT = path.join(__dirname, '..'), SHOT = process.env.SHOT || '', PRACTICE = !process.env.LIVE;   // LIVE=1: the older screens are still there in live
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

    const old = () => page.evaluate(() => !!document.querySelector('#modal #ccRows, #modal #ccGo, #modal #ccRet') || /Save without moving books|Notes and finish/.test((document.querySelector('#modal')||{}).innerText || ''));
    const shut = async () => { await page.evaluate(() => closeModal()); await page.waitForTimeout(150); };
    const pin = k => page.locator(`#modal .rc-pin[data-t="${k}"]`), rows = async loc => ((await state()).recon || []).filter(r => r.location === loc);
    const pg = () => page.evaluate(() => (document.querySelector('#modal h3') || {}).innerText.replace(/\s+/g, ' ') + ' ' + ((document.querySelector('#rcPgOf') || {}).innerText || ''));
    await O({ action: 'peopleAdd', email: 'inv@example.com', name: 'Inv Mukunda', role: 'IN', placeId: 'rg_d' }).catch(e => ck('inventory role', false, e.message));
    await O({ action: 'sell', saleId: 'w1', location: 'wh_d', bookId: B, legs: [{ type: 'Cash', cur: 'INR', amt: 700 }] });
    await O({ action: 'sell', saleId: 'w2', location: 'wh_d', bookId: B, legs: [{ type: 'GPay', cur: 'INR', amt: 12345678.5 }] });
    await open('owner');
    if (!PRACTICE) { await go('region', 'rg_d'); await recon(); ck(T + 'live: a warehouse keeps its older screen', await old() && await page.locator('#modal .rc-in').first().isVisible()); await page.context().close(); continue; }

    // ---- a warehouse, nobody in charge ----
    await go('region', 'rg_d'); await recon();
    ck(T + 'warehouse: the transfer table, not the older screen', !(await old()) && await xin(B).isVisible() && /Records Counted Diff/i.test(await text('#xfBody')), await text('#modal'));
    ck(T + 'warehouse: nothing asks where the books go or what shipping costs', !(await page.locator('#xfRcNext, #xfRcWh, #xfShip, #xfBody [data-xft]').count()) && !(await vis('#xfToF')));
    ck(T + 'warehouse: page 1 of 3', /1 of 3/i.test(await pg()), await pg()); await fits('Warehouse books');
    await xin(B).fill('17'); await tap('#xfGo'); ck(T + 'warehouse: every title needs a count', /Enter a count for every title/.test(await text('#modalErr')));
    await xin(C).fill('33'); await page.waitForTimeout(200); ck(T + 'warehouse: the difference shows', /−1|-1/.test(await text('#xfBody')) && /COUNT AGAIN/.test(await text('#xfRcWarn')), await text('#xfBody'));
    await tap('#xfGo'); ck(T + 'warehouse: cash and digital on one page', await pin('Cash').isVisible() && await pin('GPay').isVisible());
    ck(T + 'warehouse: page 2 of 3', /2 of 3/i.test(await pg()), await pg()); await fits('Warehouse money');
    await tap('#rcBack'); ck(T + 'warehouse: Back keeps the counts', await xin(B).inputValue() === '17'); await tap('#xfGo');
    await pin('Cash').fill('700'); await pin('GPay').fill('12345678.5'); await tap('#rcSaveExit'); await page.waitForTimeout(500);
    ck(T + 'warehouse: Save and Exit saves no count', !(await rows('wh_d')).length); await recon(); await page.waitForTimeout(500);
    ck(T + 'warehouse: it opens where it was left', await pin('Cash').isVisible() && await pin('Cash').inputValue() === '700'); await tap('#rcNext');
    ck(T + 'warehouse: Check and Confirm, no shipping', /Check and Confirm/.test(await text('#modal')) && /Total Book Count: 50/.test(await text('#modal')) && !/Shipping Costs/.test(await text('#modal')), await text('#modal')); await fits('Warehouse confirm');
    await tap('#rcSave'); await page.waitForTimeout(900); let s = await state(), R = await rows('wh_d');
    ck(T + 'warehouse: the count and the money are saved', R.filter(r => r.kind === 'count').length === 1 && R.filter(r => r.kind === 'pay').length === 2 && R.some(r => r.kind === 'book' && r.bookId === B && r.counted === 17 && r.expected === 18), R);
    ck(T + 'warehouse: no book moved', s.inventory.find(x => x.location === 'wh_d' && x.bookId === B).qty === 18 && !(s.shipments || []).length); ck(T + 'warehouse: thank you', /Thank you/.test(await text('#modal'))); await shut();

    // ---- the warehouse again, now counted ----
    await recon(); ck(T + 'counted warehouse: its Books page', !(await old()) && /Books counted by/.test(await text('#modal')) && /1 missing/.test(await text('#modal')) && /1 of 3/i.test(await pg()), [await text('#modal'), await pg()]); await fits('Counted warehouse');
    await tap('#rcNext'); await pin('Cash').fill('650'); await tap('#rcBack'); await tap('#rcAgain');
    ck(T + 'counted warehouse: counted again on the table', await xin(B).isVisible() && await xin(C).isVisible()); await xin(B).fill('18'); await xin(C).fill('33'); await tap('#xfGo');
    ck(T + 'counted warehouse: the money typed before is kept', await pin('Cash').inputValue() === '650', await pin('Cash').inputValue()); await tap('#rcNext'); await tap('#rcSave'); await page.waitForTimeout(900); R = await rows('wh_d');
    ck(T + 'counted warehouse: the missing book is settled, the cash 50 short', !R.some(r => r.kind === 'book' && r.status !== 'done') && R.some(r => r.kind === 'pay' && r.ptype === 'Cash' && r.counted === 650 && r.status !== 'done'), R); await shut();
    if (await vis('#modal #rcEdit')) ck(T + 'closed', false);
    await recon(); await tap('#rcEdit'); await tap('.sure-ov [data-sure="1"]'); await page.waitForTimeout(1200);
    ck(T + 'Edit reconciliation opens the table, filled in', await xin(B).isVisible() && await xin(B).inputValue() === '18' && await xin(C).inputValue() === '33'); await shut();

    // ---- an event: counted on the transfer pages, then opened again ----
    await go('event', 'ev_n'); await recon(); await tap('#xfRcWh'); ck(T + 'event: page 1 of 4', /1 of 4/i.test(await pg()), await pg()); await xin(B).fill('17'); await xin(C).fill('7');
    await tap('#xfBody [data-xft="now"]'); await tap('#xfGo'); ck(T + 'event, arriving immediately: Money is page 2 of 3', /2 of 3/i.test(await pg()), await pg());
    await pin('Cash').fill('12500000.5'); await pin('GPay').fill('98750000'); await tap('#rcNext'); await tap('#rcSave'); await page.waitForTimeout(900); await shut();
    // b655: once the counted books have left, the missing one reads "resolved" here, as in live (only b599, now removed, said "1 missing"). Told to Gita.
    await recon(); ck(T + 'counted event: Books, with where they went and what is missing', !(await old()) && /sent to|Transferred from here/i.test(await text('#modal')) && /records 18, counted 17/.test(await text('#modal')), await text('#modal')); await fits('Counted event');
    ck(T + 'counted event: Edit is there, Recount is not (b655)', await vis('#rcEdit') && !/Recount/.test(await text('#modal')));
    await tap('#rcNext'); ck(T + 'counted event: cash and digital on one page', await pin('Cash').isVisible() && await pin('GPay').isVisible()); await fits('Counted event money'); await tap('#rcNext'); await fits('Counted event confirm');
    ck(T + 'counted event: Confirm says who counted', /Check and Confirm/.test(await text('#modal')) && /Books counted by/.test(await text('#modal .rc-step[data-s="finish"]'))); await tap('#rcSave'); await page.waitForTimeout(700); await shut();
    // ---- no books, and nobody in charge ----
    await go('event', 'ev_e'); await recon(); ck(T + 'no books: Money and Confirm', !(await old()) && await page.locator('#modal .rc-pin').first().isVisible()); await shut();
    ck(T + 'no page errors (owner)', !page.errs.length, page.errs); await page.context().close();

    // ---- the inventory team: books only, no money ----
    await open('inv'); await go('region', 'rg_d'); await recon();
    ck(T + 'inventory, counted warehouse: Done, and no Cancel', await vis('#rcSave') && !(await vis('#rcCancel'))); await tap('#rcAgain');
    ck(T + 'inventory, warehouse: the table, page 1 of 2', await xin(B).isVisible() && /1 of 2/i.test(await pg()), await pg()); await xin(B).fill('18'); await xin(C).fill('28'); await tap('#xfGo');
    ck(T + 'inventory, warehouse: Check and Confirm, no shipping, no money', /Check and Confirm/.test(await text('#modal')) && !/Shipping Costs|Cash/.test(await text('#modal')), await text('#modal')); await fits('Inventory confirm'); await tap('#frGo'); await page.waitForTimeout(900);
    const held = ((await state()).rcHolds || []).filter(h => h.location === 'wh_d'); R = await rows('wh_d');
    ck(T + 'inventory, warehouse: held for review or saved', held.length === 1 || R.some(r => r.kind === 'count'), [held, R]); await shut();
    await go('event', 'ev_n'); await recon(); ck(T + 'inventory, counted event: one Books page, no money', !(await old()) && /Books counted by/.test(await text('#modal')) && !(await page.locator('#modal .rc-pin').count()) && !(await vis('#rcNext')), await text('#modal')); await fits('Inventory counted');
    await tap('#rcSave'); ck(T + 'inventory: Done closes it', !(await page.evaluate(() => document.querySelector('#overlay').classList.contains('show'))));
    await go('event', 'ev_e'); await recon(); ck(T + 'inventory, no books: says so', /No books are recorded/.test(await text('#modal')) && await vis('#rcSave'), await text('#modal')); await fits('Inventory empty'); await tap('#rcSave');
    ck(T + 'no page errors (inventory)', !page.errs.length, page.errs); await page.context().close();
    if (held.length) { await open('owner'); await go('region', 'rg_d'); await tap('#reconBar [data-act="rcreview"]'); await fits('Warehouse review'); await tap('#rhPass'); await page.waitForTimeout(1500); R = await rows('wh_d');
      ck(T + 'the warehouse count passes', R.some(r => r.kind === 'count') && !((await state()).rcHolds || []).some(h => h.status === 'held'), R); await page.context().close(); }

    // ---- people in charge: the person in charge who is not a lead; cash and digital named apart ----
    await O({ action: 'reconOwner', location: 'ev_n', part: '', email: 'cash@example.com', name: 'Cash Lila' }).catch(() => {});
    await O({ action: 'reconOwner', location: 'ev_n', part: 'cash', email: 'other@example.com', name: 'Rita Lead' });
    await open('other'); await go('event', 'ev_n'); await recon(); ck(T + 'named for cash: still one page, cash only', await pin('Cash').isVisible() && !(await pin('GPay').count()) && await vis('#rcSave') && !(await vis('#rcNext'))); await fits('Cash only'); await shut();
    ck(T + 'no page errors (cash)', !page.errs.length, page.errs); await page.context().close();
    } catch (e) { ck(T + 'STOPPED at ' + step, false, String(e.message).slice(0, 500)); if (page) ck(T + 'errors', false, [page.errs, await page.evaluate(() => (document.querySelector('#modal') || {}).innerText).catch(() => '')]); } }
  await browser.close(); let bad = 0; t.forEach(([n, ok]) => { if (!ok) bad++; console.log((ok ? 'PASS ' : 'FAIL ') + n); });
  console.log(bad ? bad + ' failed' : 'all ' + t.length + ' passed'); process.exit(bad ? 1 : 0);
})();
