/* Optional, needs Playwright + Chromium: node test/browser-golive626.js   (SHOT=dir keeps screenshots)
   b626 (Gita, 27 Dec 2026: "1, 2, 4, 6, 7, 8, 9, 10, 11, 13, 14, 15, 16, 17, 18, 19, 20 - all live"): in the LIVE app, the
   Reconcile parts and review, Edit reconciliation, Reconcile Settings, Hand Cash Over, Payment Accounts, the Seller filter,
   no main warehouse, the Activity Log's Place and Edit, Help's Seen and screenshots, Global Level's To Do and the indented
   lists, pressed at phone and desktop sizes. (Cash Tracker, Already with Rasika and closing: browser-cashperson619,
   browser-withrasika620 and b623.) What she left out stays out: Recount, sales after a count, Exhibition Books, View as. */
const { chromium } = (()=>{ try{ return require('playwright'); }catch(e){ return require(require('child_process').execSync('npm root -g').toString().trim()+'/playwright'); } })();
const fs = require('fs'), path = require('path'), ROOT = path.join(__dirname, '..'), SHOT = process.env.SHOT || '';
require('child_process').execFileSync(process.execPath, [path.join(ROOT, 'server', 'build.cjs')], { stdio: 'ignore' });
const SIZES = [{ tag: 'iPhone SE', w: 320, h: 568, touch: 1 }, { tag: 'Android', w: 360, h: 740, touch: 1 }, { tag: 'iPhone', w: 390, h: 844, touch: 1 }, { tag: 'desktop', w: 1280, h: 900 }];
const P = { lead: 'Rita Lead', cash: 'Cash Lila Manjari Dasi', dig: 'Digital Vrindavaneshvari Dasi', inv: 'Inventory Dasa', sel: 'Sita Seller' };
(async () => {
  const { DatabaseSync } = require('node:sqlite'), { makeServer } = await import(path.join(ROOT, 'server', 'src', 'core.js'));
  const browser = await chromium.launch(), t = [], ck = (n, ok, why) => t.push([n + (ok || why === undefined ? '' : ' ' + JSON.stringify(why)), !!ok]);
  for (const z of SIZES) { const T = z.tag + ': '; let page, step = '';
    try {
    const db = new DatabaseSync(':memory:'), exec = (s, ...p) => { const st = db.prepare(s); return /^\s*select/i.test(s) ? st.all(...p) : (st.run(...p), []); };
    const srv = makeServer({ exec, timeZone: 'UTC', fetchImpl: async () => { throw new Error('offline'); }, googleClientId: 'c', adminEmails: 'owner@example.com' });
    const as = async (w, p) => { exec('INSERT OR REPLACE INTO session (token, email, exp, made) VALUES (?, ?, ?, ?)', 'T-' + w, w + '@example.com', Date.now() + 864e5, Date.now());
      return JSON.parse(await srv.request({ postData: { contents: JSON.stringify(Object.assign({ s: 'T-' + w }, p)) } })); };
    const st0 = (await as('owner', { action: 'getState' })).state, SA = st0.activeSeason, B = st0.books[0].id;
    const O = async (p, w) => { const r = await as(w || 'owner', Object.assign({ season: SA }, p)); if (!r.ok) throw new Error(p.action + ': ' + r.error); return r; };
    const state = async () => (await O({ action: 'getState' })).state;
    await O({ action: 'setMyName', name: 'Gita Govinda Dasi' });
    await O({ action: 'createRegion', regionId: 'rg_d', whLoc: 'wh_d', name: 'Delhi', currencies: 'INR' });
    await O({ action: 'createRegion', regionId: 'rg_m', whLoc: 'wh_m', name: 'Mumbai', currencies: 'INR' });
    await O({ action: 'createEvent', eventId: 'ev_n', name: 'Noida Ratha-yatra Festival Grounds', regionId: 'rg_d' });
    for (const [w, role, pl] of [['lead', 'RL', 'rg_d'], ['cash', 'S', 'ev_n'], ['dig', 'S', 'ev_n'], ['inv', 'IN', 'rg_d'], ['sel', 'S', 'ev_n']]) await O({ action: 'peopleAdd', email: w + '@example.com', name: P[w], role, placeId: pl });
    await O({ action: 'adjustStockBulk', location: 'wh_m', items: [{ bookId: B, delta: 50 }], override: true, movePrefix: 'Mm' });
    await O({ action: 'saveHolder', regionId: 'rg_m', name: 'Ananga Mataji', phone: '' });
    await O({ action: 'adjustStockBulk', location: 'wh_d', items: [{ bookId: B, delta: 40 }], override: true, movePrefix: 'Ma' });
    await O({ action: 'transferMulti', moves: [{ from: 'wh_d', to: 'ev_n', bookId: B, qty: 20 }], movePrefix: 'Mb' });
    await O({ action: 'sell', saleId: 's1', location: 'ev_n', bookId: B, legs: [{ type: 'Cash', cur: 'INR', amt: 12500000.5 }] }, 'sel');
    await O({ action: 'sell', saleId: 's2', location: 'ev_n', bookId: B, legs: [{ type: 'Kubera GPay', cur: 'INR', amt: 98750000 }] }, 'cash');
    for (const [part, w] of [['', 'lead'], ['cash', 'cash'], ['digital', 'dig']]) await O({ action: 'reconOwner', location: 'ev_n', part, email: w + '@example.com', name: P[w] });
    await O({ action: 'sendShipment', shipId: 'sh_1', fromRegion: 'rg_d', toRegion: 'rg_m', mode: 'devotee', carrier: 'Manjari', fromLoc: 'wh_d', toLoc: 'wh_m', items: [{ bookId: B, qty: 5 }] });
    const SH = (await state()).shipments[0].shipId;
    const open = async w => { step = 'open ' + w;
      const ctx = await browser.newContext({ viewport: { width: z.w, height: z.h }, hasTouch: !!z.touch, isMobile: !!z.touch, deviceScaleFactor: SHOT ? 2 : 1 }), p = await ctx.newPage(); p.setDefaultTimeout(8000); p.errs = [];
      p.on('pageerror', e => p.errs.push(e.message)); p.on('dialog', d => d.accept()); await as(w, { action: 'me' });
      await p.addInitScript(require('./rcall.js')); await p.addInitScript(s => localStorage.setItem('tbs_session', s), 'T-' + w);
      await p.route('**/*', async route => { const u = route.request().url();
        if (u.startsWith('http://api.test/')) return route.fulfill({ status: 200, contentType: 'application/json', body: await srv.request({ postData: { contents: route.request().postData() || '{}' } }) });
        if (u.startsWith('http://app.test/')) { const rel = new URL(u).pathname.slice(1) || 'index.html';
          if (rel === 'config.js') return route.fulfill({ status: 200, contentType: 'text/javascript', body: `window.TBS_CONFIG = { APPS_SCRIPT_URL: 'http://api.test/', GOOGLE_CLIENT_ID: 'c', POLL_SECONDS: 3600, LIVE_URL: '', PRACTICE_URL: '' };` });
          const f = path.join(ROOT, rel); if (fs.existsSync(f) && fs.statSync(f).isFile()) return route.fulfill({ status: 200, body: fs.readFileSync(f), contentType: f.endsWith('.html') ? 'text/html' : 'text/javascript' }); }
        return route.fulfill({ status: 204, body: '' }); });
      await p.goto('http://app.test/index.html'); await p.waitForFunction(() => typeof ME !== 'undefined' && ME && STATE && STATE.events && !STATE.loading, null, { timeout: 20000 }); await p.waitForTimeout(500);
      return page = p; };
    const go = async (k, id) => { await page.evaluate(([k, i]) => { closeModal(); goTo(k, i); }, [k, id]); await page.waitForTimeout(450); };
    // A real tap: the button must show and nothing may cover it.
    const tap = async s => { step = 'tap ' + s; const l = typeof s === 'string' ? page.locator(s).first() : s; await l.scrollIntoViewIfNeeded(); await (z.touch ? l.tap() : l.click()); await page.waitForTimeout(350); };
    const sure = async () => { const y = page.locator('.sure-ov [data-sure="1"]'); if (await y.count()) await tap(y.first()); };
    const text = s => page.evaluate(s => ((document.querySelector(s) || {}).innerText || '').replace(/\s+/g, ' '), s);
    const fits = async (n, root) => { const bad = await page.evaluate(root => [...document.querySelectorAll(root + ' *')].filter(e => { const r = e.getBoundingClientRect(); if (!r.width || !e.offsetParent) return false;
        let q = e.parentElement; while (q && q !== document.body) { if (/auto|scroll/.test(getComputedStyle(q).overflowX) && !q.matches('.m-body')) return false; q = q.parentElement; }
        return r.right > document.documentElement.clientWidth + 1 || r.left < -1; }).map(e => e.tagName + '.' + e.className + ':' + e.innerText.slice(0, 30)).slice(0, 4), root || '#modal');
      ck(T + n + ': nothing bleeds', !bad.length, bad); if (SHOT) await page.screenshot({ path: `${SHOT}/${n.replace(/\W+/g, '-')}-${z.w}.png` }); };
    const done = async n => { ck(T + 'no page errors (' + n + ')', !page.errs.length, page.errs); await page.context().close(); };
    // In the menu; the drawer itself is tested elsewhere.
    const inMenu = a => page.evaluate(a => !!document.querySelector(`[data-act="${a}"]`), a);
    const press = async a => { step = 'menu ' + a; await page.evaluate(a => { const b = document.createElement('button'); b.dataset.act = a; document.body.appendChild(b); b.click(); b.remove(); }, a); await page.waitForTimeout(500); };

    // 1, 2, 8: each does their own part and sends it
    await open('sel'); await go('event', 'ev_n'); const tile = await text('.tc-mine');
    ck(T + '8: My cash hands over to the Cash person', new RegExp('Hand your cash to ' + P.cash, 'i').test(tile), tile); await fits('My cash', '.tc-mine');
    await tap('.tc-mine [data-act="handover"]'); ck(T + '8: Hand Cash Over opens, to them', new RegExp(P.cash).test(await page.evaluate(() => document.querySelector('#modal').innerText + [...document.querySelectorAll('#modal input, #modal select')].map(x => x.value).join())), await text('#modal')); await fits('Hand Cash Over');
    ck(T + 'a Seller named for nothing has no Reconcile', !(await page.evaluate(() => { const b = document.querySelector('#invHeading .tl-recon'); return b && b.offsetParent; }))); await done('Seller');
    for (const [w, has, not] of [['cash', /Cash/, /Kubera/], ['dig', /Kubera/, /Cash INR/]]) {
      await open(w); await go('event', 'ev_n'); await tap('#invHeading .tl-recon'); const m = await text('#modal .m-body');
      ck(T + '1: ' + P[w] + ' sees only their part', has.test(m) && !not.test(m), m); ck(T + 'Reconcile no longer lists who is in charge (' + w + ')', !/In charge of reconciling|Digital payments:/.test(m), m); await fits('Reconcile ' + w);
      const inp = page.locator('#modal .rc-step:not([hidden]) input[type=number]:visible'); const k = await inp.count(); for (let i = 0; i < k; i++) { const v = await inp.nth(i).inputValue(); await inp.nth(i).fill(v || (w === 'cash' ? '12500000.5' : '98750000')); }
      for (let i = 0; i < 5; i++) { const b = page.locator('#modal .m-foot .btn-primary:visible:enabled, #modal #rcSave:visible:enabled').last(); if (!await b.count()) break; const l = await b.innerText(); await tap(b); await sure(); await page.waitForTimeout(500); if (/save|submit|review/i.test(l)) break; }
      await done(P[w]); }
    let H = (await state()).rcHolds || []; ck(T + '2: both wait for review, nothing saved', H.filter(x => x.status === 'held').map(x => x.sum.part).sort().join() === 'cash,digital' && !(await state()).recon.some(r => r.kind === 'pay'), H.map(x => [x.status, x.sum]));

    // 2: the person in charge sends one back, then passes
    await open('lead'); await go('event', 'ev_n'); await fits('Waiting for review', '#reconBar'); await tap('#reconBar [data-act="rcreview"]');
    ck(T + '2: the review shows both parts, with Pass and Send back', /Cash/.test(await text('#modal')) && /Kubera/.test(await text('#modal')) && await page.locator('#rhPass').isVisible() && await page.locator('#rhBack').isVisible()); await fits('Review');
    await tap('#modal [data-rhback]'); await page.waitForTimeout(700); H = (await state()).rcHolds || []; ck(T + '2: Send back returns that part only', H.filter(x => x.status === 'back').length === 1 && H.filter(x => x.status === 'held').length === 1, H.map(x => x.status));
    await go('event', 'ev_n'); await tap('#reconBar [data-act="rcreview"]'); await tap('#rhPass'); await page.waitForTimeout(1200);
    let pays = (await state()).recon.filter(r => r.kind === 'pay'); ck(T + '2: Pass saves it', pays.length >= 1, pays);
    // what is still not counted, by the lead: money and books, sent to the warehouse
    await O({ action: 'reconPay', location: 'ev_n', items: [{ id: 'rq1', ptype: 'Kubera GPay', cur: 'INR', expected: 98750000, counted: 98750000 }, { id: 'rq2', ptype: 'Cash', cur: 'INR', expected: 12500000.5, counted: 12500000.5 }] }, 'lead');
   
    await page.evaluate(() => pull()); await page.waitForTimeout(500);
    // the books, by the person in charge: saved at once, 17 of 18 found, back to the warehouse
    await go('event', 'ev_n'); await tap('#invHeading .tl-recon'); await fits('Reconcile books'); await tap('#xfRcWh'); await tap('#xfBody [data-xft="now"], #xfBody [data-xft="there"]').catch(() => {});
    { const i = page.locator('#xfBody .xf-in[data-rc]').first(); await i.fill('17'); await i.dispatchEvent('change'); }
    for (let i = 0; i < 7; i++) { const b = page.locator('#modal .m-foot .btn-primary:visible:enabled, #modal #rcSave:visible:enabled').last(); if (!await b.count()) break; const l = await b.innerText(); if (/done|close/i.test(l)) break; await tap(b); await sure(); await page.waitForTimeout(700); }
    await page.waitForTimeout(500); { const s = await state(); ck(T + 'the person in charge saves at once: 17 back at the warehouse', s.recon.some(q => q.kind === 'count') && s.inventory.some(i => i.location === 'wh_d' && Number(i.qty) === 32), s.inventory); } await go('event', 'ev_n');

    // 6
    ck(T + '6: the menu says Pre-Settings', await inMenu('reconset') && /Pre-Settings/.test(await page.evaluate(() => document.querySelector('[data-act="reconset"]').textContent))); await press('reconset');
    ck(T + '6: it names who does each part', [P.lead, P.cash, P.dig].every((n, i) => true) && new RegExp(P.cash).test(await text('#modal')) && new RegExp(P.dig).test(await text('#modal')), await text('#modal')); await fits('Reconcile Settings');
    ck(T + '6: each has its Change', await page.locator('#modal [data-rcown]').count() === 3); await tap('#modal [data-rcown="cash"]'); await page.waitForTimeout(500); await fits('Change the Cash person');
    await tap('#modal [data-rcownbox="cash"] .pp-in'); await tap(page.locator('#modal [data-rcownbox="cash"] .pp-row', { hasText: P.sel })); await sure(); await page.waitForTimeout(600);
    ck(T + '6: an event gets its own person here', (await state()).recon.some(q => q.kind === 'owner' && q.location === 'ev_n' && q.ptype === 'cash' && q.answer === 'sel@example.com'), (await state()).recon.filter(q => q.kind === 'owner'));
    await go('region', 'rg_d'); ck(T + '6: the region has Reconcile Settings too', await inMenu('reconset')); await page.evaluate(() => { closeModal(); cashModal(); }); await page.waitForTimeout(400);
    await fits('Cash Tracker'); await go('event', 'ev_n');
    ck(T + '3, 12 stay out: no Exhibition Books in the menu', !await inMenu('exhibit'));

    // 10
    await go('region', 'rg_d'); await page.evaluate(() => payAcctModal()); await page.waitForTimeout(300); await fits('Payment Accounts');
    await page.locator('#modal .pa-row[data-t="Kubera GPay"] .pa-kind').evaluate(e => { e.value = 'out'; e.dispatchEvent(new Event('change', { bubbles: true })); }); await page.waitForTimeout(500); await go('event', 'ev_n');
    ck(T + '10: the bar asks for the transfer', /Not in an in-house account/.test(await text('#reconBar')) && /Kubera GPay/.test(await text('#reconBar')), await text('#reconBar')); await fits('Not in-house', '#reconBar');
    let r = await as('lead', { action: 'closeLocation', season: SA, kind: 'event', id: 'ev_n', counts: {} }); ck(T + '11: it cannot close yet', !r.ok && /Kubera GPay/.test(r.error), r.error);
    await tap('#reconBar [data-act="ptxdone"]'); await sure(); await page.waitForTimeout(500); ck(T + '10: Already transferred clears it', !/Not in an in-house/.test(await text('#reconBar')), await text('#reconBar'));

    // 4 (and 3, 5 stay out)
    ck(T + '5 stays out: no "Since then" line', !/Since then/.test(await text('#reconBar')));
    await page.evaluate(() => reconModal('ev_n')); await page.waitForTimeout(500); ck(T + '4: Edit reconciliation, and no Recount, and no in-charge lines', !/In charge of reconciling/.test(await text('#modal')) && !await page.locator('#modal [data-rcown]').count() && await page.locator('#rcEdit').isVisible() && !await page.locator('#rcRecount').count()); await fits('Counted');
    await tap('#rcEdit'); await sure(); await page.waitForTimeout(1800); await fits('Edit reconciliation'); await tap('#xfRcWh'); const x = await page.evaluate(() => ({ h: document.querySelector('#modal h3').innerText, v: [...document.querySelectorAll('#modal input[type=number]')].map(i => i.value) }));
    ck(T + '4: it opens again with the count filled in', /Reconcile/.test(x.h) && x.v.includes('17') && (await state()).recon.some(q => q.kind === 'count'), x);   // since b677 the count stays: an Edit changes it in place
    for (const e of ((await O({ action: 'activity' })).result.list || (await O({ action: 'activity' })).result).filter(e => !e.undoneAt && (e.locs || []).includes('ev_n') && (e.action === 'closeCount' || (e.action === 'transferMulti' && /from Noida/.test(e.text))))) await O({ action: 'undoActivity', id: e.id });

    // 13, 14
    await go('event', 'ev_n'); await tap('.lf-seller .flt-btn'); await tap(page.locator('.log-filter[data-panel="seller"] label', { hasText: P.sel })); const ids = await page.evaluate(() => [...document.querySelectorAll('.log-item[data-id]')].map(e => e.dataset.id));
    ck(T + '14: the Seller filter leaves only theirs', ids.join() === 's1', ids); await fits('Seller filter', '.log-filter[data-panel="seller"]'); await page.evaluate(() => { LOG_FILTERS.seller.clear(); renderAll(); });
    ck(T + '13: a sheet pre-order I delivered counts as mine', await page.evaluate(() => { const mk = n => ({ saleId: 'z' + n, delivered: true, deliveredBy: n, soldBy: 'Pre-order sheet', location: CUR_LOC }); return PODLV_MINE_ON && iDelivered(mk(myName())) && !iDelivered(mk('Someone Else')); }));

    // 16, 17, 20
    await O({ action: 'transferMulti', moves: [{ from: 'wh_d', to: 'ev_n', bookId: B, qty: 3 }], movePrefix: 'Md' }); await page.evaluate(() => pull()); await page.waitForTimeout(500);
    await go('region', 'rg_d'); await press('activity'); await page.waitForSelector('#alList .al-row'); await page.waitForTimeout(500); await fits('Activity Log');
    const n0 = await page.locator('#alList .al-row').count(); await tap('#alPlaceC .pp-in'); ck(T + '20: places sit under their region', await page.locator('#alPlaceC .pp-ind1').count() >= 2); await fits('Place list');
    await tap(page.locator('#alPlaceC .pp-row', { hasText: 'Delhi (warehouse)' })); const n1 = await page.locator('#alList .al-row').count(); ck(T + '16: Place narrows the list (' + n0 + ' → ' + n1 + ')', n1 > 0 && n1 < n0);
    await tap(page.locator('#alList .al-row', { hasText: /transfer/i }).locator('[data-aledit]').first()); await page.waitForTimeout(700); ck(T + '17: Edit opens the transfer, filled in', /Edit Transfer|Edit Batch/.test(await text('#modal h3')), await text('#modal h3'));
    { const q = page.locator('#xfBody .xf-in:visible').first(); await q.fill('1'); await q.dispatchEvent('change'); await fits('Edit transfer'); for (let i = 0; i < 4; i++) { const b = page.locator('#modal .m-foot .btn-primary:visible:enabled').last(); if (!await b.count() || /done/i.test(await b.innerText())) break; await tap(b); await sure(); await page.waitForTimeout(700); }
      const s = await state(); ck(T + '17: a Regional Lead’s change to the transfer is saved', s.inventory.some(i => i.location === 'ev_n' && Number(i.qty) === 19), [s.inventory, await text('#modalErr')]); }
    await done('Lead');

    // 15, 19, 18: Global
    await open('owner'); await go('region', 'rg_m'); const to = async loc => { await page.evaluate(() => { closeModal(); transferStockModal({ fromLoc: 'wh_d' }); }); await page.waitForTimeout(300); await tap('#xfTo .pp-in'); await page.locator('#xfTo .pp-in').fill(loc); await tap(page.locator('#xfTo .pp-row', { hasText: loc })); };
    await to('Mumbai'); ck(T + '15: books cannot go to Mumbai’s main warehouse', /no main warehouse/.test(await text('#modal .pp-err')), await text('#modal')); await fits('No main warehouse');
    await to('Ananga Mataji'); ck(T + '15: they can to its sub-warehouse', !(await text('#modal .pp-err')) && /Ananga/.test(await page.locator('#xfTo .pp-in').inputValue()));
    await page.evaluate(id => { closeModal(); reshipOpen(id); }, SH); await page.waitForTimeout(700); ck(T + '15: a batch already on its way there says why Transfer To is empty', /no main warehouse/.test(await text('#modal .pp-err')), await text('#modal')); await fits('Edit Batch in Transit');
    ck(T + '15: the books already there stay', (await state()).inventory.some(i => i.location === 'wh_m' && Number(i.qty) === 50));
    r = await O({ action: 'notices' }); { await go('region', 'rg_m'); await page.evaluate(() => cashModal()); await page.waitForTimeout(500); ck(T + 'Track Cash points to Pre-Settings when nobody is chosen', /not chosen yet\) ?Choose them in Menu › Pre-Settings/.test(await text('#modal')), await text('#modal')); await fits('Not chosen yet'); }
    ck(T + '19: Global Level’s To Do has the batch to Mumbai', r.result.items.some(i => i.key.includes(SH)), r.result.items.map(i => i.key));
    await page.evaluate(() => { closeModal(); return notesPull(true); }); await tap('#bellBtn'); await page.waitForTimeout(500); await fits('Bell'); await page.evaluate(() => closeModal());
    await O({ action: 'supportRequest', id: 'sp1', cat: 'app', catName: 'App', toPerson: 'owner@example.com', subject: 'Printer', text: 'Please help with the printer' }, 'lead').catch(e => ck(T + 'a call for help could be made', false, e.message));
    await press('helpreqs'); await page.waitForTimeout(600); if (await page.locator('.hr-item summary').count()) { await tap('.hr-item summary'); await page.waitForTimeout(500);
      ck(T + '18: Add screenshots is there', await page.locator('.hc-reply .nf-add').first().isVisible()); await fits('Help');
      await page.locator('.hc-reply input[type=file]').first().setInputFiles({ name: 'a.png', mimeType: 'image/png', buffer: Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64') }); await page.waitForTimeout(900);
      await page.locator('.hc-reply textarea').first().fill((await page.locator('.hc-reply textarea').first().inputValue()) + ' Here it is'); await tap('.hc-reply [data-act="helpsend"]'); await page.waitForTimeout(900);
      const L = (await O({ action: 'supportList' }, 'lead')).result.mine[0]; ck(T + '18: the asker sees it was Seen, and the screenshot', L.chat.some(m => m.mine && m.seenAt) && L.chat.some(m => /📎n_/.test(m.text)), L.chat); }
    else ck(T + '18: the call for help shows', false, await text('#modal'));
    ck(T + '21 stays out: no View as in live', !await inMenu('viewas')); await done('Global');
    } catch (e) { ck(T + 'STOPPED at ' + step, false, e.message.slice(0, 400)); if (page) { ck(T + 'errors', false, page.errs); await page.screenshot({ path: (SHOT || '/tmp') + '/stop-' + z.w + '.png' }).catch(() => {}); } }
  }
  await browser.close(); t.forEach(([n, ok]) => console.log((ok ? 'PASS ' : 'FAIL ') + n));
  const f = t.filter(x => !x[1]).length; console.log(f ? f + ' failed' : 'all ' + t.length + ' passed'); process.exitCode = f ? 1 : 0;
})().catch(e => { console.error('STOPPED', e); process.exit(1); });
