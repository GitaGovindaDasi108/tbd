/* Optional, needs Playwright + Chromium: node test/browser-expfrom722.js   (SHOT=dir keeps screenshots)
   b722 (Gita, 30 Dec 2026): Payment Account on expenses in the real page: ticks, SSF tag, "SSF paid ... of this", sort, filter, report,
   CSV, Edit, Transfer's shipping question; and Add an Expense for someone whose only role is Finance (live too).
   b725: Payment Account is live, so the iPhone and desktop sizes run the live page. */
const { chromium } = (()=>{ try{ return require('playwright'); }catch(e){ return require(require('child_process').execSync('npm root -g').toString().trim()+'/playwright'); } })();
const fs = require('fs'), path = require('path'), ROOT = path.join(__dirname, '..'), SHOT = process.env.SHOT || '', mk = require('./years716.js');
const SIZES = [{ tag: 'iPhone SE', w: 320, h: 568, touch: 1 }, { tag: 'Android', w: 360, h: 740, touch: 1 }, { tag: 'iPhone, live', w: 390, h: 844, touch: 1, live: 1 }, { tag: 'desktop, live', w: 1280, h: 850, live: 1 }];
const D = [['Bangalore', 10659], ['Hyderabad', 11407], ['Pune', 5808], ['Surat', 7040], ['Mumbai', 9504], ['Ahmedabad', 4928]];
(async () => {
  const quiet = console.log, t = [], ck = (n, ok, why) => t.push([n + (ok || why === undefined ? '' : ' ' + JSON.stringify(why)), !!ok]);
  console.log = () => {};
  const browser = await chromium.launch();
  const open = async (z, X, q, who) => {
    const page = await (await browser.newContext({ viewport: { width: z.w, height: z.h }, hasTouch: !!z.touch, isMobile: !!z.touch, deviceScaleFactor: SHOT ? 2 : 1 })).newPage(); page.errs = [];
    page.on('pageerror', e => page.errs.push(e.message)); page.on('dialog', d => d.accept());
    await X.as(who, { action: 'me' });
    await page.addInitScript(s => { localStorage.setItem('tbs_session', s); localStorage.setItem('practice:tbs_session', s); }, 'T-' + who);
    await page.route('**/*', async route => { const u = route.request().url();
      if (u.startsWith('http://api.test/')) return route.fulfill({ status: 200, contentType: 'application/json', body: await X.srv.request({ postData: { contents: route.request().postData() || '{}' } }) });
      if (u.startsWith('http://app.test/')) { const rel = new URL(u).pathname.replace(/^\/+/, '') || 'index.html';
        if (rel === 'config.js') return route.fulfill({ status: 200, contentType: 'text/javascript', body: `window.TBS_CONFIG = { APPS_SCRIPT_URL: 'http://api.test/', PRACTICE_URL: 'http://api.test/', GOOGLE_CLIENT_ID: 'c', POLL_SECONDS: 3600, LIVE_URL: '' };` });
        const f = path.join(ROOT, rel); if (fs.existsSync(f) && fs.statSync(f).isFile()) return route.fulfill({ status: 200, body: fs.readFileSync(f), contentType: f.endsWith('.html') ? 'text/html' : 'text/javascript' }); }
      return route.fulfill({ status: 204, body: '' }); });
    await page.goto('http://app.test/index.html' + q); await page.waitForFunction(() => typeof ME !== 'undefined' && !!ME, null, { timeout: 30000 }); await page.waitForTimeout(1500);
    page.tap2 = async l => { l = typeof l === 'string' ? page.locator(l).first() : l; await l.evaluate(e => e.scrollIntoView({ block: 'center' })); await page.waitForTimeout(60); await (z.touch ? l.tap() : l.click()); await page.waitForTimeout(450); };
    return page; };
  const fits = p => p.evaluate(() => { const vw = document.documentElement.clientWidth, bad = [];
    if (document.documentElement.scrollWidth > vw + 1) bad.push('page ' + document.documentElement.scrollWidth);
    document.querySelectorAll('#finExS .fin-tile, #finExS .fx-item, #finExS .fx-item *, .src-bar, .src-bar *, .fin-flt *, #modal .exp-form *, #xfShip *').forEach(e => { if (!e.offsetHeight || e.closest('.pp-list,.log-filter') || e.hidden) return; const r = e.getBoundingClientRect();
      if (r.right > vw + 1 || r.left < -1) bad.push((e.className || e.id || e.tagName) + ' ' + Math.round(r.left) + '-' + Math.round(r.right)); });
    document.querySelectorAll('#finExS .fx-item').forEach(e => { const k = e.querySelector('.fx-ck input'), g = e.querySelector('.src-tag'), b = e.getBoundingClientRect(); [k, g].forEach(q => { if (!q) return; const r = q.getBoundingClientRect(), h = e.querySelector('.fx-w').getBoundingClientRect(); if (r.top < b.top || r.bottom > b.bottom || r.right > h.right + 1 || r.width < 16) bad.push('tick or tag cut'); }); });
    document.querySelectorAll('#finExS .fin-tile, .src-bar, .src-bar .btn, .src-tag').forEach(e => { if (e.offsetHeight && e.scrollWidth > e.clientWidth + 1) bad.push('cut ' + e.innerText.slice(0, 40)); });
    return bad.slice(0, 6); });
  await Promise.all(SIZES.map(async z => { const T = z.tag + ': '; let step = 'setup', p;
    try {
      const Q = z.live ? '' : '?practice', X = await mk(!z.live), { O, S } = X, shot = async n => { if (SHOT) await p.screenshot({ path: `${SHOT}/${n}-${z.w}.png` }); };
      let i = 0; for (const [n, a] of D) { const id = 'Xs722' + 'abcdef'[i++]; await X.cost(S.B, 'rg_p', id, a, '2026-12-27', undefined); await O({ action: 'expSave', id, kind: 'record', location: 'rg_p', desc: 'Shipping 646 Books to ' + n + " (Book Tour '27)" + (n === 'Pune' ? ', by road with three changes of truck and a night in the warehouse on the way, as the devotees there asked us to do it' : ''), cur: 'INR', amt: a, date: '2026-12-27', category: 'Shipping', forEmail: '*general' }); }
      await X.cost(S.B, 'rg_p', 'Xs722z', 850, '2026-12-28'); await X.cost(S.B, 'rg_p', 'Xs722y', 700, '2026-12-28', 'reimburse');
      step = 'open'; p = await open(z, X, Q, 'owner'); await p.evaluate(() => finGo('expenses', '')); await p.waitForSelector('#finExS .fx-item', { timeout: 15000 }); await p.waitForTimeout(800);
      const tags = () => p.evaluate(() => document.querySelectorAll('#finExS .src-tag').length), bar = () => p.evaluate(() => { const b = document.querySelector('#srcBar'); return b && !b.hidden ? b.innerText.replace(/\s+/g, ' ') : ''; });
      ck(T + 'nothing marked yet, no bar', await tags() === 0 && await bar() === '');
      if (!z.touch) { await p.mouse.move(700, 500); await p.waitForTimeout(500); } step = 'tick'; const total = await p.evaluate(() => document.querySelector('#finExS .fin-exp .fin-tv').textContent);
      await p.tap2('[data-act="expmulti"]');   // b728: the ticks show after Edit Multiple
      for (const c of 'abcdef') await p.tap2(`#finExS .fx-item[data-xid="Xs722${c}"] .fx-ck`);
      ck(T + 'six ticked, rows stay closed', /^6 ticked · ₹49,?346 · Payment Account Rasika SSF/.test(await bar()) && !(await p.evaluate(() => document.querySelector('#finExS .fx-item.open'))), await bar());
      const vis = await p.evaluate(() => { const r = document.querySelector('#srcBar').getBoundingClientRect(); return r.top >= 0 && r.bottom <= innerHeight + 1; }); ck(T + 'the bar is in sight', vis); await shot('ticked');
      let f = await fits(p); ck(T + 'ticked: nothing cut or past the edge', !f.length, f);
      step = 'SSF'; await p.tap2('#srcBar [data-v="SSF"]'); await p.waitForTimeout(700);
      ck(T + 'six tags, the bar is gone', await tags() === 6 && await bar() === '', [await tags(), await bar()]);
      const tile = await p.evaluate(() => document.querySelector('#finExS .fin-exp').innerText);
      ck(T + '"SSF paid ₹49,346 of this", the total unchanged', /SSF paid ₹49,?346 of this/.test(tile) && tile.includes(total), [tile, total]);
      await p.evaluate(() => { document.querySelector('.fin-tile.fin-exp').scrollIntoView(); scrollBy(0, -60); }); await shot('marked');
      f = await fits(p); ck(T + 'marked: nothing cut or past the edge', !f.length, f);
      step = 'sort'; const sort = async v => { await p.evaluate(x => { const e = document.querySelector('#finExSort'); e.value = x; e.dispatchEvent(new Event('change', { bubbles: true })); }, v); await p.waitForTimeout(300); };
      const seq = () => p.evaluate(() => [...document.querySelectorAll('#finExS .fx-item')].map(e => e.querySelector('.src-tag') ? 'S' : 'R').join(''));
      await sort('acct'); ck(T + 'Sort by Payment Account: Rasika first', /^R+S{6}$/.test(await seq()), await seq()); await shot('sorted');
      await p.evaluate(() => { const e = document.querySelector('#finExDir'); e.value = '-1'; e.dispatchEvent(new Event('change', { bubbles: true })); }); await p.waitForTimeout(300);
      ck(T + '…or SSF first', /^S{6}R+$/.test(await seq()), await seq()); await sort('date');
      step = 'filter'; await p.tap2('[data-act="finexflt"][data-f="src"]'); f = await fits(p); await p.tap2('[data-xf="src"][value="SSF"]');
      ck(T + 'filter Payment Account: only SSF\'s', await seq() === 'SSSSSS' && !f.length, [await seq(), f]);
      const wa = await p.evaluate(() => { const L = []; finWaExpenses(L); return L.join('\n'); });
      ck(T + 'the 📋 report says the same', /SSF paid ₹49,?346 of this/.test(wa) && (wa.match(/paid from SSF/g) || []).length === 6, wa);
      const csv = await p.evaluate(() => { finCsvDownload('expenses'); return FIN.lastCsv.rows; }); ck(T + 'the CSV has the column', csv[0].slice(-1)[0] === 'Payment Account' && csv.slice(1).every(r => r.length === csv[0].length && r.slice(-1)[0] === 'SSF'), csv[0]);
      if (!(await p.locator('[data-act="finexclr"][data-f="src"]').isVisible())) await p.tap2('[data-act="finexflt"][data-f="src"]'); await p.tap2('[data-act="finexclr"][data-f="src"]'); ck(T + 'Clear shows them all again', (await seq()).length === 8, await seq());
      step = 'edit'; await p.evaluate(() => expensesModal('Xs722a')); await p.waitForSelector('#xSrcC .pp-in'); 
      ck(T + 'Edit shows SSF', await p.inputValue('#xSrcC .pp-in') === 'SSF'); await p.locator('#xSrcC').scrollIntoViewIfNeeded(); await shot('edit'); f = await fits(p); ck(T + 'Edit: nothing past the edge', !f.length, f);
      await p.tap2('#xSrcC .pp-in'); await p.tap2('#xSrcC .pp-row[data-v="Rasika"]'); await p.tap2('#xSave'); await p.waitForTimeout(1800);
      const pf = async id => ((await O({ action: 'expList', scope: 'all' })).result.find(x => x.id === id) || {}).paidFrom || '';
      ck(T + '…and changes an expense already logged back to Rasika', await pf('Xs722a') === '' && await pf('Xs722b') === 'SSF', [await pf('Xs722a')]);
      step = 'add account'; await p.evaluate(() => expensesModal()); await p.waitForSelector('#xSrcC .pp-in'); ck(T + 'a new expense starts on Rasika', await p.inputValue('#xSrcC .pp-in') === 'Rasika');
      await p.tap2('#xSrcC .pp-in'); await p.fill('#xSrcC .pp-in', 'Temple Fund'); await p.waitForTimeout(200); await p.tap2('#xSrcC .pp-add'); await p.waitForTimeout(600);
      ck(T + 'Finance adds an account by typing it', await p.inputValue('#xSrcC .pp-in') === 'Temple Fund'); await p.evaluate(() => closeModal());
      step = 'transfer'; await p.evaluate(() => { finLeave && 0; }).catch(() => {}); await p.goto('http://app.test/index.html' + Q); await p.waitForFunction(() => typeof ME !== 'undefined' && ME && STATE && STATE.events && !STATE.loading); await p.waitForTimeout(800);
      await p.evaluate(s => switchSeason(s), S.B); await p.waitForFunction(s => STATE.activeSeason === s && !STATE.loading, S.B); await p.waitForTimeout(800); await p.evaluate(() => goTo('region', 'rg_p')); await p.waitForTimeout(600);
      await p.locator('main [data-act="xfer"]:visible').first().scrollIntoViewIfNeeded(); await p.tap2(p.locator('main [data-act="xfer"]:visible').first()); await p.tap2('#xfOut');
      await p.tap2(p.locator('#xfToF input:visible').first()); await p.keyboard.type('Warsaw'); await p.waitForTimeout(400); await p.tap2(p.locator('#xfToF [data-loc="ev_w"]:visible, #xfToF [data-v="ev_w"]:visible, #xfToF .pp-row:visible').filter({ hasText: 'Warsaw' }).first());
      step = 'transfer: now ' + (await p.evaluate(() => document.querySelector('#xfToF').innerHTML.slice(0, 900))); await p.locator('#xfBody [data-xft="now"]').waitFor({ timeout: 4000 }); await p.tap2('#xfBody [data-xft="now"]'); step = 'transfer: cost'; await p.locator('#xfBody .xf-in[data-book="sr_en"]').first().fill('3');
      ck(T + 'Transfer: Payment Account waits until there is a cost', !(await p.locator('#xfShipSrcF').isVisible()));
      await p.locator('input[name="xfShipQ"][value="1"]').check(); await p.fill('#xfShipAmt', '120'); await p.selectOption('#xfShipSrc', 'SSF'); await p.locator('#xfShipSrc').scrollIntoViewIfNeeded(); await shot('transfer');
      f = await fits(p); ck(T + 'Transfer: nothing past the edge', !f.length, f);
      await p.tap2('#xfGo'); await p.waitForTimeout(1800);
      const nx = (await O({ action: 'expList', scope: 'all' })).result.find(x => Number(x.amt) === 120);
      ck(T + 'Transfer: the shipping cost is SSF\'s', nx && nx.paidFrom === 'SSF' && nx.kind === 'record', nx || await p.evaluate(() => (document.querySelector('#modal') || {}).innerText));
      ck(T + 'no page errors', !p.errs.length, p.errs); await p.context().close();
    } catch (e) { ck(T + 'STOPPED at ' + step, false, [String(e.message).slice(0, 500), p && p.errs]); } }));
  // Someone whose only role is Finance: Add an Expense opens and saves, in live and practice; with Payment Account in both since b725.
  for (const pr of [false, true]) { const T = (pr ? 'practice' : 'live') + ', Finance only: ', X = await mk(pr); await X.O({ action: 'peopleAdd', email: 'fin@example.com', name: 'Madhava', role: 'F', placeId: '' });
    try { const p = await open(SIZES[2], X, pr ? '?practice' : '', 'fin'); await p.waitForSelector('#fpSecs [data-act="expenses"]', { timeout: 15000 }); await p.tap2('#fpSecs [data-act="expenses"]'); await p.waitForTimeout(1500);
      ck(T + 'Add an Expense opens', await p.locator('#xSave').count() === 1 && !p.errs.length, p.errs);
      ck(T + 'Payment Account is there, on Rasika', await p.inputValue('#xSrcC .pp-in') === 'Rasika');
      await p.locator('input[name="xRbQ"][value="record"]').check(); await p.waitForTimeout(200); await p.tap2('#xLocC .pp-in'); await p.fill('#xLocC .pp-in', 'Poland'); await p.waitForTimeout(200); await p.tap2('#xLocC .pp-row[data-v="rg_p"]'); await p.waitForTimeout(600);
      await p.fill('#xAmt', '77'); await p.fill('#xDesc', 'Tape'); await p.tap2('#xSave'); await p.waitForTimeout(500); await p.tap2('#xrGo'); await p.waitForTimeout(1200);
      ck(T + '…and saves', (await X.O({ action: 'expList', scope: 'all' })).result.some(x => x.desc === 'Tape'), p.errs);
      await p.evaluate(() => finGo('expenses', '')); await p.waitForTimeout(800); await p.evaluate(() => { if (!EXP_MULTI.on) document.querySelector('[data-act="expmulti"]').click(); }); await p.waitForTimeout(400); ck(T + 'Finance › Expenses has the ticks, sort and filter', await p.evaluate(() => ['.fx-ck', '[data-f="src"]', '#finExSort option[value="acct"]'].every(q => document.querySelector(q)) && !!document.querySelector('#finExS .fx-item')));
      await p.context().close();
    } catch (e) { ck(T + 'STOPPED', false, String(e.message).slice(0, 400)); } }
  await browser.close(); console.log = quiet; let bad = 0; t.forEach(([n, ok]) => { if (!ok) bad++; console.log((ok ? 'ok   ' : 'FAIL ') + n); });
  console.log(bad ? bad + ' failed' : 'all ' + t.length + ' passed'); process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
