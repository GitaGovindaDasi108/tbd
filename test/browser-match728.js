/* Optional, needs Playwright + Chromium: node test/browser-match728.js   (SHOT=dir keeps screenshots)
   b728 (Gita's live Build Notes, 30 Dec 2026): "Anywhere where ther are two search fields on the same horizontal plane, make them
   match, choose the smaller of the two heights"; "Make these round to match one another" (search and Show); Finance's search
   "round to match the round search box in the sales portal"; "Edit Multiple" over the expenses shows the ticks, only Payment
   Account for now. Practice note: Expenses get "Show in", Overview's and Expenses' boxes one rounded height near From/To's.
   Sweeps every level, every menu item's window, a sale and a pre-order, and each Finance section for boxes side by side whose
   heights differ. iPhone SE, Android, iPhone, computer.
   ---- (harness from browser-expfor723.js:)
   b723 (Gita's practice Build Note, 30 Dec 2026: "When I filter expenses, there should be information about the total expenses within that
   filter that come up in the top bar. So now, two boxes up there, Total Expenses (showig what it shows now), and then "Expenses For" and then
   have a title based on the filter. (Date Range, Payment Type, Type of Expense, etc.)"). Harness from browser-expfrom722.js. */
const { chromium } = (()=>{ try{ return require('playwright'); }catch(e){ return require(require('child_process').execSync('npm root -g').toString().trim()+'/playwright'); } })();
const fs = require('fs'), path = require('path'), ROOT = path.join(__dirname, '..'), SHOT = process.env.SHOT || '', mk = require('./years716.js');
const SIZES = [{ tag: 'iPhone SE', w: 320, h: 568, touch: 1 }, { tag: 'Android', w: 360, h: 740, touch: 1 }, { tag: 'iPhone', w: 390, h: 844, touch: 1 }, { tag: 'desktop', w: 1280, h: 850 }];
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

  // Boxes you type in or pick from, side by side on one line, with different heights.
  const pairs = (p, where) => p.evaluate(where => { const ov = document.getElementById('overlay'), root = ov && ov.offsetHeight && getComputedStyle(ov).display !== 'none' && document.getElementById('modal').children.length ? document.getElementById('modal') : document; const els = [...root.querySelectorAll('input:not([type=checkbox]):not([type=radio]):not([type=hidden]):not([type=file]):not([type=range]):not([type=color]):not(.dt-real), select, textarea')]
      .map(e => e.closest('.ss-box') && e.tagName === 'SELECT' ? null : e).filter(e => e && e.offsetHeight && !e.closest('.pp-list,.log-filter,[hidden]') && getComputedStyle(e).visibility !== 'hidden')
      .map(e => { const r = e.getBoundingClientRect(); return { e, r }; }).filter(x => x.r.width > 30 && x.r.height > 12 && x.r.height < 70);
    const nm = e => (e.id ? '#' + e.id : '') + (e.placeholder ? ' «' + e.placeholder.slice(0, 22) + '»' : '') + (e.tagName === 'SELECT' ? ' select' : e.closest('.ss-box') ? ' ss' : ' ' + e.type) + (e.closest('label,.field') ? ' [' + (e.closest('label,.field').innerText || '').trim().split('\n')[0].slice(0, 20) + ']' : '');
    const out = [];
    for (let i = 0; i < els.length; i++) for (let j = i + 1; j < els.length; j++) { const a = els[i].r, b = els[j].r;
      const cy = Math.abs((a.top + a.bottom) / 2 - (b.top + b.bottom) / 2), side = a.right <= b.left + 1 || b.right <= a.left + 1;
      if (!side || cy > Math.max(a.height, b.height) * 0.5) continue;
      if (Math.abs(a.height - b.height) > 1.01) out.push(where + ': ' + nm(els[i].e) + ' ' + Math.round(a.height) + ' | ' + nm(els[j].e) + ' ' + Math.round(b.height)); }
    return out; }, where);
  const all = [];
  await Promise.all(SIZES.map(async z => { let p;
      const X = await mk(true), { O, S } = X;
      await X.cost(S.B, 'rg_p', 'Xs723z', 850, '2026-12-28');
      p = await open(z, X, process.env.Q || '?practice', 'owner'); await p.evaluate(() => { SN.pinned = false; snShow(false); });
      const sweep = async w => { (await pairs(p, z.tag + ' ' + w)).forEach(x => all.push(x)); };
      for (const [lvl, go] of [['global', () => switchSeason(HQ_ID)], ['season', () => { switchSeason(STATE.activeSeason); goTo('season'); }], ['region', () => goTo('region', 'rg_p')]]) {
        await p.evaluate(go); await p.waitForTimeout(1200); await sweep(lvl);
        if (lvl !== 'region') continue;
        const acts = await p.evaluate(() => [...new Set([...document.querySelectorAll('#sideNav [data-act]')].map(b => b.dataset.act).filter(a => !/^(sn|signout|snpin|snmenu|whoami|recstart|viewstop|practicereset|solo|fin)/.test(a)))]);
        for (const a of acts) { try { await p.evaluate(a => { if (typeof closeModal === 'function') closeModal(); const b = document.querySelector('#sideNav [data-act="' + a + '"]'); SN.open = true; b && b.click(); }, a); await p.waitForTimeout(700); await sweep('menu ' + a); } catch (e) {} }
        for (const [n, f] of [['sale', () => saleModal({ bookId: (STATE.books.find(b => invQty(CUR_LOC, b.id) > 0) || STATE.books[0]).id, isPreorder: false, loc: CUR_LOC })], ['preorder', () => saleModal({ bookId: STATE.books[0].id, isPreorder: true, loc: CUR_LOC })]]) {
          try { await p.evaluate(() => closeModal()); await p.evaluate(f); await p.waitForTimeout(700); await sweep(n); if (process.env.SHOTS) await p.screenshot({ path: '/tmp/pr/sw-' + n + '-' + z.w + '.png' }); } catch (e) { all.push('ERR ' + n + ' ' + e.message.slice(0, 100)); } }
        await p.evaluate(() => closeModal()); }
      for (const sec of ['overview', 'expenses', 'perbook', 'reimb']) { await p.evaluate(s => { finGo(s, ''); }, sec); await p.waitForTimeout(1800); await p.evaluate(() => { SN.pinned = false; snShow(false); }); await sweep('finance ' + sec); }
      const T = z.tag + ': ';
      // The round boxes.
      await p.evaluate(() => { finGo('overview', ''); }); await p.waitForTimeout(1500);
      let v = await p.evaluate(() => { const r = e => e && { h: Math.round(e.getBoundingClientRect().height), rad: parseFloat(getComputedStyle(e).borderTopLeftRadius) };
        return { fs: r(document.querySelector('#fpNav .fin-search .pp-in')), boxes: [...document.querySelectorAll('.fin-filters')].filter(f => f.offsetHeight).flatMap(f => [...f.querySelectorAll('select, input:not(.dt-real), .ss-box > .pp-in')]).filter(e => e.offsetHeight && !e.closest('.ss-box') || e.matches('.pp-in')).map(r) }; });
      ck(T + "Finance's search is the sales portal's round box, 31 high " + JSON.stringify(v.fs), v.fs && v.fs.h === 31 && v.fs.rad >= 15);
      ck(T + "Overview's boxes: one height (30), rounded " + JSON.stringify(v.boxes), v.boxes.length >= 4 && v.boxes.every(b => b.h === 30 && b.rad === 10));
      await p.evaluate(() => { finExit && finExit(); }).catch(() => {}); await p.evaluate(() => { if (FINP.on) finGo(''); }).catch(() => {});
      await p.goto('http://app.test/index.html?practice'); await p.waitForFunction(() => typeof ME !== 'undefined' && !!ME); await p.waitForTimeout(1500);
      await p.evaluate(() => { switchSeason(STATE.activeSeason); goTo('region', 'rg_p'); }); await p.waitForTimeout(1500);
      v = await p.evaluate(() => { const r = e => e && e.offsetHeight ? { h: Math.round(e.getBoundingClientRect().height), rad: parseFloat(getComputedStyle(e).borderTopLeftRadius), top: Math.round(e.getBoundingClientRect().top) } : null;
        return { gs: r(document.querySelector('#gsIn')), show: r(document.querySelector('.toolbar #yrBar .pp-in, .toolbar #yrBar > select')), n: r(document.querySelector('#invFq')), l: r(document.querySelector('#invFl')) }; });
      ck(T + 'the search and Show: both round, the same height (31) ' + JSON.stringify(v), v.gs && v.show && v.gs.h === 31 && v.show.h === 31 && v.gs.rad >= 15 && v.show.rad >= 15);
      ck(T + 'Name and Language: the same height (41, the smaller) ' + JSON.stringify(v), v.n && v.l && v.n.h === 41 && v.l.h === 41);
      // Edit Multiple.
      await p.evaluate(() => finGo('expenses', '')); await p.waitForSelector('#finExS .fx-item', { timeout: 15000 }); await p.waitForTimeout(600);
      const st = () => p.evaluate(() => ({ btn: (document.querySelector('[data-act="expmulti"]') || {}).textContent, ticks: document.querySelectorAll('#finExS [data-srck]').length, bar: !!document.querySelector('#srcBar:not([hidden])'),
        above: (() => { const b = document.querySelector('.fx-multi'), m = document.querySelector('.fx-month'); return !!b && !!m && b.getBoundingClientRect().bottom <= m.getBoundingClientRect().top + 1 && b.nextElementSibling === m; })(),
        curpick: !!document.querySelector('#finExS .fin-curpick select, .fin-filters .fin-curpick select, .fp-h .fin-curpick select'), head: (document.querySelector('#finExS .fx-head .fx-a') || {}).textContent }));
      let e = await st(); ck(T + 'Expenses: "Edit Multiple" just above the month, no ticks yet ' + JSON.stringify(e), e.btn === 'Edit Multiple' && !e.ticks && !e.bar && e.above);
      await p.tap2('[data-act="expmulti"]'); e = await st(); ck(T + 'Edit Multiple: the ticks show ' + JSON.stringify(e), e.ticks >= 1 && /Done/.test(e.btn));
      await p.tap2('#finExS .fx-ck'); e = await st(); const bar = await p.evaluate(() => (document.querySelector('#srcBar') || {}).innerText || '');
      ck(T + 'a tick: the Payment Account bar, nothing else to change ' + JSON.stringify(bar), e.bar && /Payment Account/.test(bar) && /SSF/.test(bar));
      await p.evaluate(() => document.querySelector('#srcBar [data-act="srcset"][data-v="SSF"]').click()); await p.waitForTimeout(1200);
      const got = await p.evaluate(() => (EXP.all || []).filter(x => x.paidFrom === 'SSF').length); ck(T + 'marked SSF: saved', got >= 1, got);
      await p.tap2('[data-act="expmulti"]'); e = await st(); ck(T + 'Done: the ticks and the bar go ' + JSON.stringify(e), e.btn === 'Edit Multiple' && !e.ticks && !e.bar);
      ck(T + 'Expenses (practice): a "Show in" box (b731: beside the CSV button)', e.curpick && (await p.evaluate(() => EXP_CUR_ON === PRACTICE_NEW)));
      await p.evaluate(() => { const s = document.querySelector('.fp-h .fin-curpick select, .fin-filters .fin-curpick select'); s.value = 'INR'; s.dispatchEvent(new Event('change', { bubbles: true })); }); await p.waitForTimeout(1500);
      e = await st(); const amt = await p.evaluate(() => (document.querySelector('#finExS .fx-item .fx-a') || {}).textContent || '');
      ck(T + 'Show in INR: the column and the figures are in rupees ' + JSON.stringify([e.head, amt]), /INR/.test(e.head) && /₹/.test(amt));
      await p.evaluate(() => { const s = document.querySelector('.fp-h .fin-curpick select, .fin-filters .fin-curpick select'); s.value = 'USD'; s.dispatchEvent(new Event('change', { bubbles: true })); }); await p.waitForTimeout(1200);
      if (SHOT) await p.screenshot({ path: `${SHOT}/exp-${z.w}.png` });
      ck(T + 'no page errors', !p.errs.length, p.errs);
      await p.context().close(); }));
  await browser.close(); console.log = quiet;
  const mm = [...new Set(all)]; ck('no boxes side by side with different heights' + (mm.length ? ' ' + JSON.stringify(mm.slice(0, 12)) : ''), !mm.length);
  let bad = 0; t.forEach(([n, ok]) => { if (!ok) bad++; console.log((ok ? 'ok   ' : 'FAIL ') + n); });
  console.log(bad ? bad + ' failed' : 'browser-match728: all ' + t.length + ' passed'); process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
