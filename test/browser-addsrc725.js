/* Optional, needs Playwright + Chromium: node test/browser-addsrc725.js   (SHOT=dir keeps screenshots)
   b725 (Gita, 30 Dec 2026, 10:18 PM IST): Payment Account in Add Stock's shipping cost, one or several destinations, and in Transfer's
   Multiple Destinations; live. Each cost is saved with its account, edited, kept while not known yet, and passed to a reimbursement. */
const { chromium } = (()=>{ try{ return require('playwright'); }catch(e){ return require(require('child_process').execSync('npm root -g').toString().trim()+'/playwright'); } })();
const fs = require('fs'), path = require('path'), ROOT = path.join(__dirname, '..'), SHOT = process.env.SHOT || '', mk = require('./years716.js');
const SIZES = [{ tag: 'iPhone SE', w: 320, h: 568, touch: 1 }, { tag: 'Android', w: 360, h: 740, touch: 1 }, { tag: 'iPhone', w: 390, h: 844, touch: 1 }, { tag: 'desktop', w: 1280, h: 850 }];
(async () => {
  const quiet = console.log, t = [], ck = (n, ok, why) => t.push([n + (ok || why === undefined ? '' : ' ' + JSON.stringify(why)), !!ok]);
  console.log = () => {};
  const browser = await chromium.launch();
  await Promise.all(SIZES.map(async z => { const T = z.tag + ': '; let step = 'setup', p, errs = [];
    try {
      const X = await mk(false), { O, S } = X; await O({ action: 'me' });
      p = await (await browser.newContext({ viewport: { width: z.w, height: z.h }, hasTouch: !!z.touch, isMobile: !!z.touch, deviceScaleFactor: SHOT ? 2 : 1 })).newPage();
      p.on('pageerror', e => errs.push(e.message)); p.on('dialog', d => d.accept());
      await p.addInitScript(() => localStorage.setItem('tbs_session', 'T-owner'));
      await p.route('**/*', async route => { const u = route.request().url();
        if (u.startsWith('http://api.test/')) return route.fulfill({ status: 200, contentType: 'application/json', body: await X.srv.request({ postData: { contents: route.request().postData() || '{}' } }) });
        if (u.startsWith('http://app.test/')) { const rel = new URL(u).pathname.replace(/^\/+/, '') || 'index.html';
          if (rel === 'config.js') return route.fulfill({ status: 200, contentType: 'text/javascript', body: `window.TBS_CONFIG = { APPS_SCRIPT_URL: 'http://api.test/', PRACTICE_URL: 'http://api.test/', GOOGLE_CLIENT_ID: 'c', POLL_SECONDS: 3600, LIVE_URL: '' };` });
          const f = path.join(ROOT, rel); if (fs.existsSync(f) && fs.statSync(f).isFile()) return route.fulfill({ status: 200, body: fs.readFileSync(f), contentType: f.endsWith('.html') ? 'text/html' : 'text/javascript' }); }
        return route.fulfill({ status: 204, body: '' }); });
      await p.goto('http://app.test/index.html'); await p.waitForFunction(() => typeof ME !== 'undefined' && ME && STATE && STATE.events && !STATE.loading, null, { timeout: 30000 }); await p.waitForTimeout(1000);
      await p.evaluate(s => switchSeason(s), S.B); await p.waitForFunction(s => STATE.activeSeason === s && !STATE.loading, S.B); await p.waitForTimeout(800);
      const W = n => p.waitForTimeout(n), shot = async n => { if (SHOT) await p.screenshot({ path: `${SHOT}/add-${n}-${z.w}.png` }); };
      const tap = async q => { const l = typeof q === 'string' ? p.locator(q).first() : q; await l.evaluate(e => e.scrollIntoView({ block: 'center' })); await W(60); await (z.touch ? l.tap() : l.click()); await W(300); };
      const exps = async () => (await O({ action: 'expList', scope: 'all' })).result, by = async a => (await exps()).find(x => Number(x.amt) === a) || null;
      const fits = () => p.evaluate(() => { const vw = document.documentElement.clientWidth, bad = []; if (document.documentElement.scrollWidth > vw + 1) bad.push('page');
        document.querySelectorAll('#modal .ship-ask, #modal .ship-ask *').forEach(e => { if (!e.offsetHeight || e.closest('.pp-list')) return; const r = e.getBoundingClientRect(); if (r.right > vw + 1 || r.left < -1) bad.push(e.id || e.className || e.tagName); }); return bad.slice(0, 5); });
      const open1 = async loc => { await p.evaluate(() => addStockModal()); await W(500); await tap('#spPlace .pp-in'); await tap(`#spPlace .pp-row[data-loc="${loc}"]`); await p.waitForSelector('#spShip', { state: 'attached', timeout: 5000 }); };
      const there = async n => { await tap('#spWhereWrap [data-spw="there"]');
        await p.locator('#spBody input[data-k="a:sr_en"], #spBody input.d-delta[data-book="sr_en"]').first().fill(String(n), { timeout: 5000 }); };
      const pend = () => p.evaluate(() => pendExps().map(x => [x.desc, x.paidFrom || '']));
      step = 'one place'; await open1('wh_p'); await there(4);
      ck(T + 'waits until there is a cost', !(await p.locator('#spShipSrcF').isVisible()));
      await tap('input[name="spShipQ"][value="1"]'); await p.fill('#spShipAmt', '111');
      ck(T + 'Add Stock asks for the Payment Account, on Rasika', await p.inputValue('#spShipSrc') === 'Rasika');
      await p.selectOption('#spShipSrc', 'SSF'); await p.locator('#spShipSrcF').scrollIntoViewIfNeeded(); await shot('one');
      let f = await fits(); ck(T + 'nothing past the edge', !f.length, f);
      await tap('#spSave'); await W(1500); let x = await by(111);
      ck(T + 'the shipping cost is SSF\'s, on those copies', x && x.paidFrom === 'SSF' && x.kind === 'record' && /ship/.test(JSON.stringify(x.bookLink)), x || await p.evaluate(() => (document.querySelector('#modalErr') || {}).textContent));
      step = 'Rasika'; await p.evaluate(() => closeModal()); await open1('wh_p'); await there(2); await tap('input[name="spShipQ"][value="1"]'); await p.fill('#spShipAmt', '112'); await tap('#spSave'); await W(1500);
      x = await by(112); ck(T + 'left alone, it is Rasika\'s', x && !x.paidFrom, x);
      step = 'unknown'; await p.evaluate(() => closeModal()); await open1('wh_p'); await there(2); await tap('input[name="spShipQ"][value="1"]'); await p.selectOption('#spShipSrc', 'SSF'); await tap('#spShipUnk'); await tap('#spSave'); await W(1200);
      ck(T + 'a cost not known yet keeps SSF on the To Do', (await pend()).some(a => a[1] === 'SSF'), await pend());
      step = 'reimbursed'; await p.evaluate(() => closeModal()); await open1('wh_p'); await there(3); await tap('input[name="spShipQ"][value="1"]'); await p.fill('#spShipAmt', '113'); await p.selectOption('#spShipSrc', 'SSF'); await tap('input[name="spShipRb"][value="1"]'); await tap('#spSave'); await p.waitForSelector('#xSrcC .pp-in', { timeout: 5000 });
      ck(T + 'the reimbursement page opens on SSF', await p.inputValue('#xSrcC .pp-in') === 'SSF');
      await p.evaluate(() => { document.querySelector('#modal').innerHTML; closeModal(); }); await W(300);
      // Several destinations: one cost for all of them, then a cost each.
      const multi = async (xf, mode) => { await p.evaluate(v => addStockMultiModal(v ? { xf: true } : {}), xf); await W(500);
        const pick = async (i, loc) => { const c = p.locator('#mdBody .pp:not(.cb)').nth(i); await tap(c.locator('.pp-in')); await tap(c.locator(`.pp-row[data-loc="${loc}"]`)); await W(300); };
        if (xf) { await pick(0, 'wh_p'); await pick(1, 'ev_w'); await pick(2, 'wh_d'); } else { await p.fill('#mdSource', 'The printer'); await pick(0, 'wh_p'); await pick(1, 'ev_w'); }
        await tap('[data-shall="on"][value="1"]'); await tap(`[data-shall="mode"][value="${mode}"]`); };
      const dest = async n => { const inp = p.locator('#mdBody .md-find .pp-in, #mdBody .t-find .pp-in').first();
        if (!(await p.locator('#mdBody .md-q:not([disabled]), #mdBody .md-tq').count())) { await tap(inp); await tap('#mdBody .pp-row[data-v="sr_en"]'); }
        await p.locator('#mdBody .md-tq:visible, #mdBody .md-q:not([disabled]):visible').first().fill(String(n));
        const s = p.locator('#mdBody select[data-k="where"]'); if (await s.count()) await s.selectOption('there'); else await tap('#mdBody [data-mdw="there"]'); await W(300); };
      step = 'multi single'; await multi(false, 'single'); await p.fill('[data-shall="amt"]', '300'); await p.selectOption('[data-shall="from"]', 'SSF'); await p.locator('#mdAllSrcF').scrollIntoViewIfNeeded(); await shot('all');
      f = await fits(); ck(T + 'several places, one cost: nothing past the edge', !f.length, f);
      await tap('#mdNext'); await dest(2); await tap('#mdNext'); await dest(1); await tap('#mdNext'); await tap('#mdNext'); await W(1800);
      ck(T + 'one cost for all: each share is SSF\'s', ((await by(200)) || {}).paidFrom === 'SSF' && ((await by(100)) || {}).paidFrom === 'SSF', [(await exps()).map(e => [e.amt, e.paidFrom]), await p.evaluate(() => (document.querySelector('#modalErr') || {}).textContent)]);
      step = 'multi each'; await p.evaluate(() => closeModal()); await multi(false, 'multi'); await tap('#mdNext'); await dest(2); await p.fill('[data-sk="amt"]', '121'); await p.selectOption('[data-sk="from"]', 'SSF'); await p.locator('#mdOneSrcF').scrollIntoViewIfNeeded(); await shot('each');
      f = await fits(); ck(T + 'a cost each: nothing past the edge', !f.length, f);
      await tap('#mdNext'); await dest(1); await p.fill('[data-sk="amt"]', '122'); await tap('#mdNext'); await tap('#mdNext'); await W(1800);
      ck(T + 'a cost each: SSF for one, Rasika for the other', ((await by(121)) || {}).paidFrom === 'SSF' && (await by(122)) && !(await by(122)).paidFrom, (await exps()).map(e => [e.amt, e.paidFrom]));
      step = 'transfer multi'; await p.evaluate(() => closeModal()); await multi(true, 'single'); await p.fill('[data-shall="amt"]', '400'); await p.selectOption('[data-shall="from"]', 'SSF'); await tap('#mdNext'); await dest(3); await tap('#mdNext'); await dest(1); await tap('#mdNext'); await tap('#mdNext'); await W(1800);
      const m = (await exps()).filter(e => /300|100/.test(e.amt) && e.paidFrom === 'SSF');
      ck(T + 'Transfer to several places: each share is SSF\'s', m.some(e => Number(e.amt) === 300) && m.length >= 3, [m.map(e => [e.amt, e.desc]), await p.evaluate(() => (document.querySelector('#modalErr') || {}).textContent)]);
      step = 'reimbursed, several'; await p.evaluate(() => closeModal()); await multi(false, 'single'); await p.fill('[data-shall="amt"]', '90'); await p.selectOption('[data-shall="from"]', 'SSF'); await tap('[data-shall="rb"][value="1"]'); await tap('#mdNext'); await dest(2); await tap('#mdNext'); await dest(1); await tap('#mdNext'); await p.waitForSelector('#xSrcC .pp-in', { timeout: 5000 });
      ck(T + 'several places: the reimbursement page opens on SSF', await p.inputValue('#xSrcC .pp-in') === 'SSF'); await p.evaluate(() => closeModal());
      step = 'four accounts'; await O({ action: 'expSrcAdd', name: 'Temple Fund' }); await O({ action: 'expSrcAdd', name: 'Hyderabad Temple Construction Trust' }); await p.reload(); await p.waitForFunction(() => typeof ME !== 'undefined' && ME && STATE && STATE.events && !STATE.loading && STATE.expSrcs); await W(800);
      await p.evaluate(s => switchSeason(s), S.B); await p.waitForFunction(s => STATE.activeSeason === s && !STATE.loading, S.B); await W(800);
      await multi(false, 'single'); await tap('#mdAllSrcC .pp-in'); await p.fill('#mdAllSrcC .pp-in', 'hyder'); await W(200); await tap('#mdAllSrcC .pp-row[data-v^="Hyder"]');
      ck(T + 'with more accounts it is searched by typing', await p.evaluate(() => document.querySelector('[data-shall="from"]').value) === 'Hyderabad Temple Construction Trust'); ck(T + '…in one box, not two', !(await p.locator('[data-shall="from"]').isVisible())); f = await fits(); ck(T + '…and fits', !f.length, f); await shot('search');
      ck(T + 'no page errors', !errs.length, errs); await p.context().close();
    } catch (e) { ck(T + 'STOPPED at ' + step, false, [String(e.message).slice(0, 500), errs, p && await p.evaluate(() => (document.querySelector('#modalErr') || {}).textContent).catch(() => '')]); if (SHOT && p) await p.screenshot({ path: `${SHOT}/stop-${z.w}.png` }).catch(() => {}); } }));
  await browser.close(); console.log = quiet; let bad = 0; t.forEach(([n, ok]) => { if (!ok) bad++; console.log((ok ? 'ok   ' : 'FAIL ') + n); });
  console.log(bad ? bad + ' failed' : 'all ' + t.length + ' passed'); process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
