/* Optional, needs Playwright + Chromium: node test/browser-golive632.js   (SHOT=dir keeps screenshots, ONLY=390 one size)
   b632 (Gita, 27 Dec 2026: "Make 3, 4, 5, 6, 8 live"): in the LIVE app, one page with its own Submit for whoever does only the
   cash or only the digital payments, "Your cash here" with Confirm my cash, and a flag on the To Do of the person in charge,
   pressed at phone and desktop sizes. (Save and Exit: browser-rcsave627; roles at places apart: browser-b625.)
   Recount, sales after a count and Exhibition Books stay out of live. */
const { chromium } = (()=>{ try{ return require('playwright'); }catch(e){ return require(require('child_process').execSync('npm root -g').toString().trim()+'/playwright'); } })();
const fs = require('fs'), path = require('path'), ROOT = path.join(__dirname, '..'), SHOT = process.env.SHOT || '';
require('child_process').execFileSync(process.execPath, [path.join(ROOT, 'server', 'build.cjs')], { stdio: 'ignore' });
const SIZES = [{ tag: 'iPhone SE', w: 320, h: 568, touch: 1 }, { tag: 'Android', w: 360, h: 740, touch: 1 }, { tag: 'iPhone', w: 390, h: 844, touch: 1 }, { tag: 'desktop', w: 1280, h: 900 }].filter(z => !process.env.ONLY || z.w === Number(process.env.ONLY));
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
    await O({ action: 'sell', saleId: 's3', location: 'ev_n', bookId: B, legs: [{ type: 'Cash', cur: 'INR', amt: 10250000.75 }] }, 'cash');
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

    const onePage = async (w, sub) => { const v = await page.evaluate(() => { const on = q => { const e = document.querySelector('#modal ' + q); return !!e && !!e.offsetParent; };
        return { next: on('#rcNext'), dots: on('.rc-dots'), save: on('#rcSave'), pin: on('.rc-pin'), flag: on('#rcFlag'), exit: on('#rcSaveExit'), label: (document.querySelector('#rcSave') || {}).innerText }; });
      ck(T + P[w] + ' has one page: the amounts, the flag and ' + sub, !v.next && !v.dots && v.save && v.pin && v.flag && !v.exit && v.label === sub, v); };

    // b636: a Records amount shows in full on every size, in every currency.
    const whole = async (n, want) => { const L = await page.evaluate(() => [...document.querySelectorAll('#modal .rc-row:not(.rc-head) > .rc-n:not(.cl-diff)')].filter(e => e.offsetParent).map(e => [e.textContent, e.scrollWidth <= e.clientWidth, parseFloat(getComputedStyle(e).fontSize)]));
      ck(T + 'Records shows whole: ' + n, L.length && L.every(x => x[1] && x[2] >= 9) && L.some(x => x[0] === want), L); };
    // 4 and 6: the Cash person: one page, Your cash here, Confirm my cash
    await open('cash'); await go('event', 'ev_n'); await tap('#invHeading .tl-recon'); await onePage('cash', 'Submit for Review');
    let m = await text('#modal .m-body'); ck(T + '6: Your cash here, with what they hold', /Your cash here/.test(m) && /10250000\.75|10,250,000\.75/.test(m), m); ck(T + '4: cash only', !/Kubera/.test(m), m); await fits('Cash one page'); await whole('cash', '₹22,750,001.25');
    const cur = await page.evaluate(() => { const e = document.querySelector('#modal .rc-row:not(.rc-head) > .rc-n:not(.cl-diff)'), was = e.textContent; const r = ['₹5,800', '₹122,750.50', '₹1,250,000.75', '₫1,250,000,000', '€98,750.25', '$1,234,567.89', '₹22,750,001.25'].map(v => { e.textContent = v; rcNumFit(e); return [v, e.textContent === v && e.scrollWidth <= e.clientWidth, e.style.fontSize || 'as before', e.innerHTML.includes('<wbr>') ? 'two lines' : '']; }); e.textContent = was; rcNumFit(e); return r; });
    ck(T + 'Records fits in every currency', cur.every(x => x[1]) && cur[0][2] === 'as before', cur); if (process.env.SEE) console.log(z.w, JSON.stringify(cur));
    await tap('#rcMineOk'); await page.waitForTimeout(800); let hs = ((await state()).handovers || []).filter(h => h.location === 'ev_n');
    ck(T + '6: Confirm my cash records it as counted here, by them', hs.length === 1 && hs[0].fromId === 'cash@example.com' && hs[0].toId === 'cash@example.com' && hs[0].status === 'received' && hs[0].amounts.INR === 10250000.75 && hs[0].flag !== 'mismatch', hs);
    ck(T + '6: and the button is gone, the cash listed', !await page.locator('#rcMineOk').count() && /own cash/.test(await text('#modal .m-body')), await text('#modal .m-body')); await onePage('cash', 'Submit for Review'); await fits('Cash confirmed');
    // 5: the flag
    ck(T + '5: it says whose To Do it goes on', new RegExp('goes on the To Do of ' + P.lead).test(await text('#rcFlagTxt')), await text('#rcFlagTxt'));
    await tap('#rcFlag'); await fits('Flagged'); await page.locator('#modal .rc-pin').first().fill('22750001.25'); await tap('#rcSave'); await sure(); await page.waitForTimeout(1000);
    let S = await state(); ck(T + '4: Submit sends the cash for review', (S.rcHolds || []).some(x => x.status === 'held' && x.sum.part === 'cash'), [S.rcHolds, await text('#modalErr')]); await done(P.cash);
    ck(T + '5: the flag went at once, not kept back with the review', S.recon.some(r => r.kind === 'note' && r.answer === 'flagged') && !JSON.stringify(S.rcHolds).includes('reconNote'), S.recon);
    // 4: Digital payments
    await open('dig'); await go('event', 'ev_n'); await tap('#invHeading .tl-recon'); await onePage('dig', 'Submit for Review'); m = await text('#modal .m-body');
    ck(T + '4: digital only, no cash', /Kubera/.test(m) && !/Your cash here|Cash handed over/.test(m), m); await fits('Digital one page'); await whole('digital', '₹98,750,000');
    await page.locator('#modal .rc-pin[data-t="Kubera GPay"]').fill('98750000'); await tap('#rcSave'); await sure(); await page.waitForTimeout(1000);
    S = await state(); ck(T + '4: Submit sends the digital payments for review', (S.rcHolds || []).some(x => x.status === 'held' && x.sum.part === 'digital'), [S.rcHolds, await text('#modalErr')]); await done(P.dig);
    // 5: on the To Do of the person in charge, nobody else's
    const todo = async w => (await O({ action: 'notices' }, w)).result.items.filter(i => i.kind === 'rcflag').length;
    ck(T + '5: the flag is on the To Do of the person in charge only', await todo('lead') === 1 && !await todo('cash') && !await todo('dig') && !await todo('inv'), [await todo('lead'), await todo('cash'), await todo('dig')]);
    await open('lead'); await go('event', 'ev_n'); await page.evaluate(() => notesPull(true)); await page.waitForTimeout(500); await tap('#bellBtn'); await page.waitForTimeout(600);
    const bell = (await page.locator('details.nt-grp', { hasText: 'Flagged reconciliations' }).textContent()).replace(/\s+/g, ' '); ck(T + '5: the bell shows it, with who flagged it', /Flagged reconciliations/i.test(bell) && new RegExp(P.cash + ' flagged the reconciliation of').test(bell), bell.slice(0, 600)); ck(T + '5: Go is there and takes them to the event', await page.locator('details.nt-grp', { hasText: 'Flagged reconciliations' }).locator('.nt-go').isVisible()); await fits('Bell with the flag'); await tap(page.locator('details.nt-grp', { hasText: 'Flagged reconciliations' }).locator('.nt-go')); await page.waitForTimeout(500); ck(T + '5: Go opened it', await page.evaluate(() => CUR_LOC) === 'ev_n');
    // the lead does every part: Save and Exit on the usual pages, no one page; taking the flag off clears the To Do
    // b748: with the cash and digital payments sent for review, the books not counted yet can still be done.
    await go('event', 'ev_n'); ck(T + 'parts wait for review, and the lead can still do the books', await page.locator('#invHeading .tl-recon').isVisible());
    await O({ action: 'createEvent', eventId: 'ev_632', name: 'Agra Fair', regionId: 'rg_d', season: S.activeSeason }); await O({ action: 'adjustStockBulk', location: 'ev_632', items: [{ bookId: 'sr_en', delta: 3 }], override: true, season: S.activeSeason });
    await page.evaluate(() => pull()); await page.waitForTimeout(600); await go('event', 'ev_632'); await tap('#invHeading .tl-recon'); ck(T + '3: a lead who does all three has Save and Exit in live', await page.locator('#xfSaveExit').isVisible(), await text('#modal .m-foot')); await fits('Lead Reconcile');
    ck(T + 'Recount, "since then" and Exhibition Books stay out', !await page.locator('#rcRecount').count() && !await inMenu('exhibit') && await page.evaluate(() => !EXHIBIT_ON && CASH_MINE_ON));
    await O({ action: 'reconNote', location: 'ev_n', flag: false }, 'lead'); ck(T + '5: taking the flag off clears it', !await todo('lead')); await done('Lead');
    } catch (e) { ck(T + 'STOPPED at ' + step, false, e.message.slice(0, 400)); if (page) { ck(T + 'errors', false, page.errs); await page.screenshot({ path: (SHOT || '/tmp') + '/stop632-' + z.w + '.png' }).catch(() => {}); } }
  }
  await browser.close(); t.forEach(([n, ok]) => console.log((ok ? 'PASS ' : 'FAIL ') + n));
  const f = t.filter(x => !x[1]).length; console.log(f ? f + ' failed' : 'all ' + t.length + ' passed'); process.exitCode = f ? 1 : 0;
})().catch(e => { console.error('STOPPED', e); process.exit(1); });
