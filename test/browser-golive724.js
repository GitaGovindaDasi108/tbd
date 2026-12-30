/* Optional, needs Playwright + Chromium: node test/browser-golive724.js   (SHOT=dir for pictures; DATA=live export file + BASE=folder of the
   build before: the same records on both, their totals compared)
   b724 (Gita, 30 Dec 2026, 10:01 PM IST: "Make 1, 2-4, 7, 8, 9, 10, 11, 12, 13, 16, 18, 19, 20 live. Make the arrows in the navigation menu
   bigger"): in the LIVE app, the switches, the arrows, the badges, the buttons; nothing past the edge. */
const { chromium } = (()=>{ try{ return require('playwright'); }catch(e){ return require(require('child_process').execSync('npm root -g').toString().trim()+'/playwright'); } })();
const fs = require('fs'), path = require('path'), HERE = path.join(__dirname, '..'), SHOT = process.env.SHOT || '', DATA = process.env.DATA || '', BASE = process.env.BASE || '';
const SIZES = [{ tag: 'iPhone SE', w: 320, h: 568, touch: 1 }, { tag: 'Android', w: 360, h: 740, touch: 1 }, { tag: 'iPhone', w: 390, h: 844, touch: 1 }, { tag: 'desktop', w: 1280, h: 900 }];
(async () => {
  const quiet = console.log; console.log = () => {};
  const t = [], ck = (n, ok, why) => t.push([n + (ok || why === undefined ? '' : ' ' + JSON.stringify(why).slice(0, 700)), !!ok]);
  const mk = async root => { require('child_process').execFileSync(process.execPath, [path.join(root, 'server', 'build.cjs')], { stdio: 'ignore' });
    const { DatabaseSync } = require('node:sqlite'), { makeServer } = await import(path.join(root, 'server', 'src', 'core.js')), db = new DatabaseSync(':memory:');
    const exec = (sql, ...p) => { const st = db.prepare(sql); return /^\s*select/i.test(sql) ? st.all(...p) : (st.run(...p), []); };
    const make = () => makeServer({ exec, timeZone: 'UTC', fetchImpl: async () => { throw new Error('offline'); }, googleClientId: 'c', adminEmails: 'owner@example.com', practice: false }); let srv = make();
    exec('INSERT OR REPLACE INTO session (token, email, exp, made) VALUES (?, ?, ?, ?)', 'T', 'owner@example.com', Date.now() + 864e6, Date.now());
    const J = async p => JSON.parse(await srv.request({ postData: { contents: JSON.stringify(Object.assign({ s: 'T' }, p)) } })), O = async p => { const r = await J(p); if (!r.ok) throw new Error(p.action + ': ' + r.error); return r; };
    if (DATA) { const d = JSON.parse(fs.readFileSync(DATA, 'utf8')).result; (await import(path.join(root, 'server', 'src', 'sqlstore.js'))).makeSqlStore(exec).importAll(d.tables, d.props); srv = make(); }
    else { const SA = (await O({ action: 'getState' })).state.activeSeason; await O({ action: 'saveSeason', seasonId: SA, name: 'Book Tour \'27' });
      await O({ action: 'createRegion', season: SA, regionId: 'rg_d', whLoc: 'wh_d', name: 'Delhi', currencies: 'INR,VND' });
      for (const [i, n] of [['ev_o', 'Noida Fair'], ['ev_c', 'Closed Fair']]) await O({ action: 'createEvent', season: SA, eventId: i, name: n, regionId: 'rg_d' });
      for (const l of ['wh_d', 'ev_o']) await O({ action: 'adjustStockBulk', season: SA, location: l, items: [{ bookId: 'sr_en', delta: 50 }], override: true });
      await O({ action: 'sell', season: SA, saleId: 's1', location: 'ev_o', bookId: 'sr_en', legs: [{ type: 'Cash', cur: 'VND', amt: 1250000000 }], name: 'A', soldById: 'owner@example.com' });
      await O({ action: 'closeLocation', season: SA, kind: 'event', location: 'ev_c', eventId: 'ev_c', id: 'ev_c' }).catch(e => ck('close ' + e.message, false)); }
    return { srv: { request: e => srv.request(e) }, O, root }; };
  const NEW = await mk(HERE), OLD = BASE ? await mk(BASE) : null; console.log = quiet;
  const browser = await chromium.launch();
  const open = async (X, z) => { const ctx = await browser.newContext({ viewport: { width: z.w, height: z.h }, hasTouch: !!z.touch, isMobile: !!z.touch, deviceScaleFactor: SHOT ? 2 : 1 }), page = await ctx.newPage(); page.errs = [];
    page.on('pageerror', e => page.errs.push(e.message)); page.on('dialog', d => d.accept());
    await page.addInitScript(() => { localStorage.setItem('tbs_session', 'T'); });
    await page.route('**/*', async route => { const u = route.request().url();
      if (u.startsWith('http://api.test/')) return route.fulfill({ status: 200, contentType: 'application/json', body: await X.srv.request({ postData: { contents: route.request().postData() || '{}' } }) });
      if (u.startsWith('http://app.test/')) { const rel = new URL(u).pathname.replace(/^\/+/, '') || 'index.html';
        if (rel === 'config.js') return route.fulfill({ status: 200, contentType: 'text/javascript', body: `window.TBS_CONFIG = { APPS_SCRIPT_URL: 'http://api.test/', GOOGLE_CLIENT_ID: 'c', POLL_SECONDS: 3600 };` });
        const f = path.join(X.root, rel); if (fs.existsSync(f) && fs.statSync(f).isFile()) return route.fulfill({ status: 200, body: fs.readFileSync(f), contentType: f.endsWith('.html') ? 'text/html' : f.endsWith('.js') ? 'text/javascript' : 'application/octet-stream' }); }
      return route.fulfill({ status: 204, body: '' }); });
    await page.goto('http://app.test/index.html'); await page.waitForFunction(() => typeof ME !== 'undefined' && ME && STATE && STATE.events && !STATE.loading, null, { timeout: 30000 }); await page.waitForTimeout(700); return page; };
  const past = p => p.evaluate(() => { const vw = document.documentElement.clientWidth, bad = []; if (document.documentElement.scrollWidth > vw + 1) bad.push('page ' + document.documentElement.scrollWidth);
    document.querySelectorAll('#totals .tcard, #invHeading *, #yrBar, #yrBar *, .sn-gh, .sn-chev, .sn-gh .sn-t, .badge').forEach(e => { const r = e.getBoundingClientRect(); if (!r.width || e.closest('.pp-list') || (e.closest('.side-nav') && !document.body.classList.contains('sn-open'))) return;
      let q = e.parentElement; while (q && q !== document.body) { if (/auto|scroll/.test(getComputedStyle(q).overflowX) && !q.closest('.side-nav')) return; q = q.parentElement; }
      if (r.right > vw + 1 || r.left < -1 || (e.matches('.tcard') && e.scrollWidth > e.clientWidth + 1)) bad.push((e.id || e.className) + ' ' + Math.round(r.left) + '-' + Math.round(r.right) + ' ' + e.innerText.slice(0, 30)); }); return bad.slice(0, 6); });
  const shot = (p, n, z) => SHOT ? p.screenshot({ path: `${SHOT}/${n}-${z.w}.png` }) : null;
  await Promise.all(SIZES.map(async z => { const T = z.tag + ': ', p = await open(NEW, z);
    ck(T + 'the 17 are on, what stays in practice is off', await p.evaluate(() => !PRACTICE && [YEARS_ON, RL_DUE_ON, OWED_ON, RAS_NOW_ON, CASH_MINE_ON, MINE_WIDE_ON, MC_SUM_ON, RC_PG_ON, RC_ALL_ON, RC_SENT_ON, FAR_SEND_ON, SW_DROP_TOP_ON, GS_CLOSED_ON].every(x => x === true) && ![EXHIBIT_ON, OWN_FIRST_ON, LYGROSS_ON].some(x => x) && !document.querySelector('#yrPrevBox')));
    // The menu's arrows: 20 px, showing, inside the menu, and they open and close.
    await p.evaluate(() => { document.body.classList.add('sn-open'); }); await p.waitForTimeout(300); await shot(p, 'menu', z);
    const ar = await p.evaluate(() => [...document.querySelectorAll('.side-nav .sn-chev')].map(e => { const r = e.getBoundingClientRect(), n = e.closest('.side-nav').getBoundingClientRect(), g = e.closest('.sn-gh'); return [parseFloat(getComputedStyle(e).fontSize), getComputedStyle(e).opacity, r.right <= n.right + 1 && r.width > 0, g.scrollWidth <= g.clientWidth + 1, Math.round(g.getBoundingClientRect().height)]; }));
    ck(T + 'the menu\'s arrows are 20 px, whole, and the rows no taller', ar.length > 2 && ar.every(a => a[0] === 20 && a[1] === '1' && a[2] && a[3] && a[4] <= 40), ar);
    const gh = p.locator('.side-nav .sn-gh').nth(1), was = await gh.locator('.sn-chev').textContent(); await (z.touch ? gh.tap() : gh.click()); await p.waitForTimeout(300);
    ck(T + 'and they open and close', (await p.locator('.side-nav .sn-gh').nth(1).locator('.sn-chev').textContent()) !== was); await p.evaluate(() => document.body.classList.remove('sn-open')); await p.waitForTimeout(250);
    // 18: bigger arrows on phones; 19: badges; 20: the button
    const css = await p.evaluate(() => { const mk = c => { const e = document.createElement('span'); e.className = c; document.body.appendChild(e); const s = getComputedStyle(e), o = [s.backgroundColor, s.fontSize]; e.remove(); return o; }; return { chg: mk('badge chg')[0], filled: mk('badge filled')[0], dec: mk('badge declined')[0], rq: mk('badge rq')[0], tw: mk('tw')[1] }; });
    ck(T + 'the four badge colours', css.chg === 'rgb(221, 242, 240)' && css.filled === 'rgb(230, 233, 238)' && css.dec === 'rgb(243, 224, 224)' && css.rq === 'rgb(247, 228, 240)', css);
    ck(T + (z.w < 700 ? 'bigger arrows on the page' : 'arrows on the page as they were'), (css.tw === '15px') === (z.w < 700), css.tw);
    const rid = await p.evaluate(() => { const r = (STATE.regions || []).find(x => x.regionId !== 'rg_hq'); if (r) goTo('region', r.regionId); return r && r.regionId; });
    if (rid) { await p.waitForTimeout(600); const b = await p.evaluate(() => [...document.querySelectorAll('#invHeading .tl-btn, #invHeading .qr-btn')].filter(e => e.offsetParent).map(e => [e.textContent.trim(), Math.round(e.getBoundingClientRect().height), getComputedStyle(e).backgroundColor]));
      ck(T + 'the buttons beside Warehouse Inventory are the same height (＋ Sub-Warehouse itself is in Location Admin since b467)', b.length > 1 && b.every(x => x[1] === b[0][1]), b); await shot(p, 'region', z); const o = await past(p); ck(T + 'region: nothing cut or past the edge', !o.length, o); }
    if (!DATA) { const g = p.locator('#gSearch input').first(); if (await g.isVisible()) { await g.fill('Closed Fair'); await p.waitForTimeout(500); const h = await p.evaluate(() => document.querySelector('#gSearch').innerText); ck(T + 'a closed event is in the top search, marked closed', /Closed Fair/.test(h) && /closed/i.test(h.replace(/Closed Fair/g, '')), h); await shot(p, 'search', z); await g.fill(''); }
      else ck(T + 'the search box shows', false); }
    if (DATA) for (const s of await p.evaluate(() => [HQ_ID].concat((STATE.seasons || []).map(x => x.seasonId)))) { await p.evaluate(i => switchSeason(i), s); await p.waitForFunction(i => STATE && STATE.activeSeason === i && !STATE.loading, s); await p.waitForTimeout(900); const o = await past(p); ck(T + 'season ' + s + ': nothing cut or past the edge', !o.length, o); await shot(p, 's-' + s, z);
      for (const r of await p.evaluate(() => (STATE.regions || []).map(x => x.regionId))) { await p.evaluate(i => goTo('region', i), r); await p.waitForTimeout(250); const o = await past(p); ck(T + s + ' region ' + r, !o.length, o); } }
    ck(T + 'no page errors', !p.errs.length, p.errs); await p.context().close(); }));
  if (OLD) { const z = SIZES[3], a = await open(OLD, z), b = await open(NEW, z), read = async (p, s) => { await p.evaluate(i => switchSeason(i), s); await p.waitForFunction(i => STATE && STATE.activeSeason === i && !STATE.loading, s); await p.waitForTimeout(1500);
      const out = { top: await p.evaluate(() => [...document.querySelectorAll('#totals .tcard')].filter(c => !c.matches('.tc-due, .tc-mine, .tc-owed')).map(c => c.innerText.replace(/\s+/g, ' ').trim())) };
      for (const r of await p.evaluate(() => (STATE.regions || []).map(x => x.regionId))) { await p.evaluate(i => goTo('region', i), r); await p.waitForTimeout(150); out[r] = await p.evaluate(() => [...document.querySelectorAll('#totals .tcard')].filter(c => !c.matches('.tc-due, .tc-mine, .tc-owed')).map(c => c.innerText.replace(/\s+/g, ' ').trim())); } return out; };
    for (const s of await a.evaluate(() => [HQ_ID].concat(STATE.seasons.map(x => x.seasonId)))) { const x = await read(a, s), y = await read(b, s), d = Object.keys(x).filter(k => JSON.stringify(x[k]) !== JSON.stringify(y[k])); ck(`the same totals as before b724: ${s} (${Object.keys(x).length} pages)`, !d.length, d.slice(0, 2).map(k => [k, x[k], y[k]])); } }
  await browser.close(); t.forEach(([n, ok]) => console.log((ok ? 'PASS ' : 'FAIL ') + n)); const f = t.filter(x => !x[1]).length; console.log(f ? f + ' failed' : 'all ' + t.length + ' passed'); process.exit(f ? 1 : 0);
})().catch(e => { console.error('STOPPED', e); process.exit(1); });
