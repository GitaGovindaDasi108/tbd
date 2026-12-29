/* Optional, needs Playwright + Chromium: node test/browser-rcsent702.js   (SHOT=dir keeps screenshots)
   b702 (Gita, 29 Dec 2026, 10:34 PM IST): once a part of Reconcile is sent for review there is no more Reconcile button, only View, and
   Edit until the person in charge accepts it; the inventory, cash and digital payments people see only their own part, and
   once it is passed the whole thing is gone. Practice first. */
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
    const st0 = (await as('owner', { action: 'getState' })).state, SA = st0.activeSeason, B = st0.books[0].id, C = st0.books[1].id;
    const O = async (p, w) => { const r = await as(w || 'owner', Object.assign({ season: SA }, p)); if (!r.ok) throw new Error(p.action + ': ' + r.error); return r; };
    const holds = async () => ((await O({ action: 'getState' })).state.rcHolds || []).filter(r => r.status === 'held');
    await O({ action: 'createRegion', regionId: 'rg_d', whLoc: 'wh_d', name: 'Mumbai', currencies: 'INR' });
    await O({ action: 'createEvent', eventId: 'ev_n', name: 'ISKCON Thane', regionId: 'rg_d' });
    await O({ action: 'peopleAdd', email: 'inv@example.com', name: 'Kavya Dharra', role: 'RI', placeId: 'rg_d' });
    await O({ action: 'peopleAdd', email: 'cash@example.com', name: 'Cash Lila', role: 'S', placeId: 'ev_n' });
    await O({ action: 'peopleAdd', email: 'digi@example.com', name: 'Digital Sakhi', role: 'S', placeId: 'ev_n' });
    await O({ action: 'adjustStockBulk', location: 'ev_n', items: [{ bookId: B, delta: 20 }, { bookId: C, delta: 7 }], override: true, movePrefix: 'Ma' });
    await O({ action: 'sell', saleId: 's1', location: 'ev_n', bookId: B, legs: [{ type: 'Cash', cur: 'INR', amt: 12500000.5 }] });
    await O({ action: 'sell', saleId: 's2', location: 'ev_n', bookId: B, legs: [{ type: 'GPay', cur: 'INR', amt: 98750000 }] });
    await O({ action: 'reconOwner', location: 'ev_n', email: 'owner@example.com', name: 'Gita Govinda Dasi' });
    await O({ action: 'reconOwner', location: 'ev_n', part: 'cash', email: 'cash@example.com', name: 'Cash Lila' });
    await O({ action: 'reconOwner', location: 'ev_n', part: 'digital', email: 'digi@example.com', name: 'Digital Sakhi' });
    const open = async w => { step = 'open ' + w; if (page) { ck(T + 'no page errors', !page.errs.length, page.errs); await page.context().close(); }
      const ctx = await browser.newContext({ viewport: { width: z.w, height: z.h }, hasTouch: !!z.touch, isMobile: !!z.touch, deviceScaleFactor: SHOT ? 2 : 1 }), p = await ctx.newPage(); p.setDefaultTimeout(8000); p.errs = [];
      p.on('pageerror', e => p.errs.push(e.message)); p.on('dialog', d => d.accept()); await as(w, { action: 'me' });
      // Practice shows new features to App Developers only; everyone here is let through, to test the feature itself.
      await p.addInitScript(s => { localStorage.setItem('tbs_session', s); localStorage.setItem('practice:tbs_session', s);
        const set = Storage.prototype.setItem; Storage.prototype.setItem = function (k, v) { if (/tbs_me$/.test(k)) { try { const o = JSON.parse(v); if (o) { delete o.trainee; v = JSON.stringify(o); } } catch (e) {} } return set.call(this, k, v); }; }, 'T-' + w);
      await p.route('**/*', async route => { const u = route.request().url();
        if (u.startsWith('http://api.test/')) { let body = await srv.request({ postData: { contents: route.request().postData() || '{}' } });
          return route.fulfill({ status: 200, contentType: 'application/json', body: body.replace(/"trainee":true/g, '"trainee":false') }); }
        if (u.startsWith('http://app.test/')) { const rel = new URL(u).pathname.slice(1) || 'index.html';
          if (rel === 'config.js') return route.fulfill({ status: 200, contentType: 'text/javascript', body: `window.TBS_CONFIG = { APPS_SCRIPT_URL: 'http://api.test/', GOOGLE_CLIENT_ID: 'c', POLL_SECONDS: 3600, LIVE_URL: '', PRACTICE_URL: 'http://api.test/' };` });
          const f = path.join(ROOT, rel); if (fs.existsSync(f) && fs.statSync(f).isFile()) return route.fulfill({ status: 200, body: fs.readFileSync(f), contentType: f.endsWith('.html') ? 'text/html' : 'text/javascript' }); }
        return route.fulfill({ status: 204, body: '' }); });
      await p.goto('http://app.test/index.html?practice'); await p.waitForFunction(() => typeof ME !== 'undefined' && ME && STATE && STATE.events && !STATE.loading, null, { timeout: 20000 }); await p.waitForTimeout(500);
      page = p; if (!(await p.evaluate(() => RC_SENT_ON))) throw new Error('the feature is off for ' + w);
      await p.evaluate(() => { closeModal(); goTo('event', 'ev_n'); }); await p.waitForTimeout(500); };
    const tap = async s => { step = 'tap ' + s; const l = typeof s === 'string' ? page.locator(s).first() : s; await l.scrollIntoViewIfNeeded(); await (z.touch ? l.tap() : l.click()); await page.waitForTimeout(450); };
    const text = s => page.evaluate(s => ((document.querySelector(s) || {}).innerText || '').replace(/\s+/g, ' '), s), vis = s => page.locator(s).first().isVisible();
    const fits = async (n, root) => { const bad = await page.evaluate(root => [...document.querySelectorAll(root + ' *')].filter(e => { const r = e.getBoundingClientRect(); if (!r.width || !e.offsetParent) return false;
        let q = e.parentElement; while (q && q !== document.body) { if (/auto|scroll/.test(getComputedStyle(q).overflowX) && !q.matches('.m-body')) return false; q = q.parentElement; }
        return r.right > document.documentElement.clientWidth + 1 || r.left < -1; }).map(e => e.tagName + '.' + e.className + ':' + e.innerText.slice(0, 30)).slice(0, 4), root);
      ck(T + n + ': nothing bleeds', !bad.length, bad); if (SHOT) await page.screenshot({ path: `${SHOT}/rc-${n.replace(/\W+/g, '-')}-${z.w}.png` }); };
    const BAR = '#reconBar', HEAD = '#invHeading .tl-recon', V = BAR + ' [data-act="rcreview"]', E = BAR + ' [data-act="rcholdedit"]', R = BAR + ' [data-act="reconcile"]';
    const xin = id => page.locator(`#xfBody .xf-in[data-book="${id}"]`), pin = k => page.locator(`#modal .rc-pin[data-t="${k}"]`);
    const sentBar = async (who, not) => { await page.waitForTimeout(500);
      ck(T + who + ': the bar has View and Edit, and no Reconcile anywhere', await vis(V) && await vis(E) && !(await vis(R)) && !(await vis(HEAD)), await text(BAR));
      ck(T + who + ': the bar says nothing of the other parts', !not.test(await text(BAR)) && (await page.locator(V).count()) === 1, await text(BAR)); await fits(who + ' bar', BAR);
      await tap(V); const m = await text('#modal'); ck(T + who + ': View shows only their part, no "Not sent yet", nothing to change', !/Not sent yet/.test(m) && !not.test(m) && !(await page.locator('#modal .rh-in, #rhPass, #rhBack').count()), m); await fits(who + ' view', '#modal'); await page.evaluate(() => closeModal()); };

    // Inventory
    await open('inv'); ck(T + 'inventory: Reconcile is there before anything is sent', await vis(HEAD)); await tap(HEAD);
    await tap('#xfRcWh'); await xin(B).fill('18'); await xin(C).fill('6'); await page.evaluate(() => { document.querySelector('#xfShip input[name="xfShipQ"][value="1"]').click(); }); await page.locator('#xfShipAmt').fill('350');
    await tap('#xfGo'); await page.evaluate(() => { const i = document.querySelector('#xfWrap [data-k="carrier"]'); i.value = 'Narada Muni'; i.dispatchEvent(new Event('input', { bubbles: true })); });
    await tap('#xfGo'); step = 'submit inventory'; if (await vis('#fcGo')) await tap('#fcGo'); else { const b = page.locator('#modal button:visible', { hasText: 'Submit for Review' }).first(); if (await b.count()) await tap(b); }
    await page.waitForTimeout(700); await page.evaluate(() => closeModal()); let H = await holds();
    ck(T + 'inventory: sent, one waiting', H.length === 1 && H[0].sum.part === 'books' && !('xf' in H[0].sum), H.map(h => h.sum)); const id0 = (H[0] || {}).id;
    await sentBar('Inventory', /Cash|Digital|GPay|money/i);
    await tap(E); await page.waitForTimeout(500);
    ck(T + 'inventory: Edit opens the pages as filled out', await xin(B).inputValue() === '18' && await xin(C).inputValue() === '6' && await page.locator('#xfShipAmt').inputValue() === '350', [await xin(B).inputValue(), await xin(C).inputValue()]); await fits('Inventory edit', '#modal');
    await xin(C).fill('5'); await tap('#xfGo'); ck(T + 'inventory: the courier is still there', await page.locator('#xfWrap [data-k="carrier"]').inputValue() === 'Narada Muni');
    await tap('#xfGo'); { const b = page.locator('#modal button:visible', { hasText: 'Submit for Review' }).first(); if (await b.count()) await tap(b); } await page.waitForTimeout(700); await page.evaluate(() => closeModal());
    H = await holds(); const ship = (H[0].acts || []).find(a => a.action === 'sendShipment');
    ck(T + 'inventory: the shipping cost waits too, once', (H[0].acts || []).filter(a => a.action === 'expSave').length === 1 && !((await O({ action: 'getState' })).state.costs || []).length, H[0].acts.map(a => a.action));
    ck(T + 'inventory: Edit changed the same submission', H.length === 1 && H[0].id === id0 && ((H[0].acts || []).find(a => a.action === 'closeCount') || { counts: {} }).counts[C] === 5 && ship && ship.items.find(x => x.bookId === C).qty === 5 && ship.items.find(x => x.bookId === B).qty === 18, H[0].acts);

    // a cost not known yet goes on the To Do once, however often it is edited; made known, it waits with the books
    const resend = async (cost, qty) => { await tap(E); await page.waitForTimeout(700); if (qty) await xin(C).fill(qty); await page.evaluate(c => { const u = document.querySelector('#xfShipUnk'), a = document.querySelector('#xfShipAmt'); if (c === null) return; if (u.checked !== (c === '?')) u.click(); if (c !== '?') { a.value = c; a.dispatchEvent(new Event('change', { bubbles: true })); } }, cost);
      await tap('#xfGo'); await tap('#xfGo'); const b = page.locator('#modal button:visible', { hasText: 'Submit for Review' }).first(); if (await b.count()) await tap(b); await page.waitForTimeout(800); await page.evaluate(() => closeModal()); H = await holds();
      return { pend: await page.evaluate(() => pendExps().length), cost: H[0].acts.filter(a => a.action === 'expSave').map(a => Number(a.amt)).join(), ship: H[0].acts.find(a => a.action === 'sendShipment').shipId, n: H.length }; };
    const sid = ship.shipId; let x = await resend('?'); ck(T + 'cost not known: one on the To Do, none waiting', x.pend === 1 && !x.cost && x.ship === sid && x.n === 1, x);
    x = await resend(null, '6'); ck(T + 'edited again: still one', x.pend === 1 && !x.cost && x.ship === sid, x);
    x = await resend('400', '5'); ck(T + 'made known: it waits with the books, and the To Do one goes', x.pend === 0 && x.cost === '400' && x.ship === sid, x);
    // a cost already recorded outside the submission: the same one changes
    await O({ action: 'expSave', id: 'Xrbtest12345', kind: 'record', payTo: {}, date: '2026-12-29', receipts: [], location: 'ev_n', category: 'Shipping', desc: 'Shipping', cur: 'INR', amt: 300, bookLink: { k: 'ship', sh: sid } }, 'inv');
    await page.evaluate(() => { const r = STATE.rcHolds[0]; r.draft.ids.out = true; r.draft.xf.ship.amt = '300'; });
    x = await resend('450'); await page.evaluate(() => closeModal()); { const e = H[0].acts.filter(a => a.action === 'expSave'); ck(T + 'a cost already recorded: the same one changes, no second', e.length === 1 && e[0].id === 'Xrbtest12345' && Number(e[0].amt) === 450, e); }
    // Cash, then Digital payments: each still has Reconcile, for their own part
    for (const [w, who, k, amt, amt2, not] of [['cash', 'Cash', 'Cash', '12500000', '12500000.5', /GPay|Digital|book/i], ['digi', 'Digital', 'GPay', '98750000', '98749000', /Cash|book/i]]) {
      await open(w); ck(T + who + ': no line about the others, and Reconcile is there', !(await vis(V)) && await vis(HEAD), await text(BAR)); await tap(HEAD);
      await pin(k).fill(amt); await tap('#rcSave'); await page.waitForTimeout(700); await page.evaluate(() => closeModal()); await sentBar(who, not);
      await tap(E); await page.waitForTimeout(400); ck(T + who + ': Edit has the amount typed', await pin(k).inputValue() === amt, await pin(k).inputValue()); await fits(who + ' edit', '#modal');
      await pin(k).fill(amt2); await tap('#rcSave'); await page.waitForTimeout(700); await page.evaluate(() => closeModal());
      H = await holds(); const h = H.filter(x => x.sum.part === w.replace('digi', 'digital'));
      ck(T + who + ': one submission, with the new amount', h.length === 1 && h[0].sum.money.some(m => m[0] === k && m[3] === Number(amt2)), h.map(x => x.sum)); }
    ck(T + 'three parts wait side by side', (await holds()).length === 3);
    // one sent before b702 has nothing filled out to go back to: its numbers are changed in place
    await page.evaluate(() => { STATE.rcHolds.forEach(r => { delete r.draft; }); }); await tap(E);
    ck(T + 'an older submission: Edit has its numbers to change', (await page.locator('#modal .rh-in').count()) === 1 && await vis('#rhSave') && !(await vis('#rhPass'))); await fits('Older edit', '#modal');
    await page.locator('#modal .rh-in').first().fill('98749500'); await tap('#rhSave'); await page.waitForTimeout(500); H = await holds();
    { const h = H.find(x => x.sum.part === 'digital'); ck(T + '…and Save changes that one', H.length === 3 && h.sum.money.some(m => m[3] === 98749500) && h.acts.find(a => a.action === 'reconPay').items.some(i => i.counted === 98749500), h); }
    // someone else cannot edit it
    ck(T + 'nobody else can edit a submission', !(await as('cash', { season: SA, action: 'rcHold', edit: true, id: id0, location: 'ev_n', acts: H[0].acts, sum: {} })).ok);

    // the person in charge
    await open('owner'); await page.waitForTimeout(400);
    ck(T + 'in charge: Review for each part, no Reconcile, no Edit', (await page.locator(V).count()) === 3 && !(await vis(R)) && !(await vis(HEAD)) && !(await page.locator(E).count()), await text(BAR)); await fits('In charge bar', BAR);
    await tap(V); ck(T + 'in charge: every part to accept', (await page.locator('#modal .fr-sec').count()) >= 3 && await vis('#rhPass')); await fits('In charge review', '#modal');
    // the sender changes it while Review is open
    const cashH = (await holds()).find(h => h.sum.part === 'cash'), acts = JSON.parse(JSON.stringify(cashH.acts)); acts.find(a => a.action === 'reconPay').items[0].counted = 12499999;
    await O({ action: 'rcHold', edit: true, id: cashH.id, location: 'ev_n', acts, sum: cashH.sum, draft: cashH.draft }, 'cash');
    await tap('#rhPass'); await page.waitForTimeout(900); ck(T + 'in charge: changed while open, so nothing is passed unseen', (await holds()).length === 3 && await vis('#rhPass'));
    await tap('#rhPass'); await page.waitForTimeout(2500); ck(T + 'in charge: passed', (await holds()).length === 0 && !(await vis(V)), await text('#modalErr'));
    const s = (await O({ action: 'getState' })).state; ck(T + 'the edited numbers are what was saved', (s.recon || []).some(r => r.kind === 'pay' && r.ptype === 'Cash' && r.counted === 12499999) && (s.shipments || []).some(x => x.carrier === 'Narada Muni' && x.manifest[C] === 5), s.shipments);
    ck(T + 'once accepted it cannot be edited', !(await as('inv', { season: SA, action: 'rcHold', edit: true, id: id0, location: 'ev_n', acts, sum: {} })).ok);
    for (const w of ['inv', 'cash', 'digi']) { await open(w); ck(T + w + ': accepted, and the whole bar is gone', !(await page.locator(BAR).count()), await text(BAR)); }
    // sent back, counted again, and passed while their own page stays open: the bar goes by itself, though counts do not match
    { await O({ action: 'createEvent', eventId: 'ev_b', name: 'Sent Back Event', regionId: 'rg_d' }); await O({ action: 'adjustStockBulk', location: 'ev_b', items: [{ bookId: B, delta: 9 }], override: true, movePrefix: 'Mz' });
      await O({ action: 'reconOwner', location: 'ev_b', email: 'owner@example.com', name: 'Gita Govinda Dasi' }); await open('inv');
      const at = async () => { await page.evaluate(async () => { closeModal(); await pull(); goTo('event', 'ev_b'); }); await page.waitForTimeout(500); };
      const send = async n => { await tap('#xfRcWh'); await xin(B).fill(n); await tap('#xfGo'); await page.evaluate(() => { const i = document.querySelector('#xfWrap [data-k="carrier"]'); i.value = 'Narada Muni'; i.dispatchEvent(new Event('input', { bubbles: true })); });
        await tap('#xfGo'); const b = page.locator('#modal button:visible', { hasText: 'Submit for Review' }).first(); if (await b.count()) await tap(b); await page.waitForTimeout(700); };
      await at(); await tap(HEAD); await send('8'); let h = (await holds()).find(r => r.location === 'ev_b');
      await O({ action: 'rcHoldSet', id: h.id, status: 'back', location: 'ev_b', note: 'Again please' }); await at(); ck(T + 'sent back: it says so, with Reconcile', /Sent back/.test(await text(BAR)) && await vis(R), await text(BAR));
      await tap(R); await send('7'); h = (await holds()).find(r => r.location === 'ev_b'); ck(T + 'counted again: waiting, with what was filled out kept for Edit', !!h && !!h.draft); await at(); ck(T + 'no Reconcile again', await vis(V) && !(await vis(R)) && !(await vis(HEAD)));
      for (const a of h.acts) await O(Object.assign({}, a, { rcHold: h.id })); await O({ action: 'rcHoldSet', id: h.id, status: 'passed', location: 'ev_b' });
      await page.evaluate(() => pull()); await page.waitForTimeout(600); const gaps = await page.evaluate(() => reconOpen('ev_b').length);
      ck(T + 'passed with a count that does not match: the bar goes on the open page', gaps > 0 && !(await page.locator(BAR).count()), [gaps, await text(BAR)]);
      await page.evaluate(() => goTo('region', 'rg_d')); await page.waitForTimeout(500); ck(T + '…and not at the region either', !(await page.locator(BAR).count()), await text(BAR)); }
    ck(T + 'no page errors', !page.errs.length, page.errs); await page.context().close();
    } catch (e) { ck(T + 'STOPPED at ' + step, false, String(e.message).slice(0, 500)); if (page) ck(T + 'errors', false, [page.errs, await page.evaluate(() => (document.querySelector('#modal') || {}).innerText).catch(() => '')]); } }
  await browser.close(); let bad = 0; t.forEach(([n, ok]) => { if (!ok) bad++; console.log((ok ? 'PASS ' : 'FAIL ') + n); });
  console.log(bad ? bad + ' failed' : 'all ' + t.length + ' passed'); process.exit(bad ? 1 : 0);
})();
