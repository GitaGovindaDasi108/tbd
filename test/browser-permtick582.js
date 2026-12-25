/* Optional, needs Playwright + Chromium: node test/browser-permtick582.js
   b582 (Gita, 25 Dec 2026: "Let's make it on/off check boxes instead of drop downs, for ease. ... if this update will in
   any compromise the read/write limits for cloudflare, please don't do it."): Permissions with ticks (practice), the
   table no longer cut off (live too), on iPhone, Android and desktop sizes; and what it costs the server. */
const { chromium } = (()=>{ try{ return require('playwright'); }catch(e){ return require(require('child_process').execSync('npm root -g').toString().trim()+'/playwright'); } })();
const fs = require('fs'), path = require('path'), ROOT = path.join(__dirname, '..'), SHOT = process.env.SHOT || '';
require('child_process').execFileSync(process.execPath, [path.join(ROOT, 'server', 'build.cjs')], { stdio: 'ignore' });
const SIZES = [{ tag: 'iPhone SE', w: 320, h: 568 }, { tag: 'Android', w: 360, h: 740 }, { tag: 'iPhone', w: 390, h: 844 }, { tag: 'desktop', w: 1280, h: 900 }];
const SITA = 'Sita Vrindavaneshvari Devi Dasi', TUL = 'Tulasi Manjari Devi Dasi';
(async () => {
  const quiet = console.log; console.log = () => {};
  const { DatabaseSync } = require('node:sqlite'), { makeServer } = await import(path.join(ROOT, 'server', 'src', 'core.js'));
  const mk = async practice => { const N = { r: 0, w: 0, n: 0 };
    const db = new DatabaseSync(':memory:'), exec = (sql, ...p) => { const st = db.prepare(sql); if (/^\s*select/i.test(sql)) { const r = st.all(...p); N.r += r.length; return r; } N.w += Number(st.run(...p).changes) || 0; return []; };
    const srv = makeServer({ exec, timeZone: 'UTC', fetchImpl: async () => { throw new Error('offline'); }, googleClientId: 'c', adminEmails: 'owner@example.com', practice });
    const as = async (who, p) => { exec('INSERT OR REPLACE INTO session (token, email, exp, made) VALUES (?, ?, ?, ?)', 'T-' + who, who + '@example.com', Date.now() + 864e5, Date.now());
      return JSON.parse(await srv.request({ postData: { contents: JSON.stringify(Object.assign({ s: 'T-' + who }, p)) } })); };
    const O = async p => { const r = await as('owner', p); if (!r.ok) throw new Error(p.action + ': ' + r.error); return r; };
    const st = (await O({ action: 'getState' })).state, SA = st.activeSeason, B = st.books.filter(b => !b.partnerId)[0].id;
    await O({ action: 'createRegion', regionId: 'rg_v', whLoc: 'wh_v', name: 'Vietnam', currencies: 'VND,USD', season: SA });
    for (const [id, n] of [['ev_y', 'Yoga Studio'], ['ev_z', 'Lotus Fair']]) { await O({ action: 'createEvent', eventId: id, name: n, regionId: 'rg_v', season: SA });
      await O({ action: 'adjustStockBulk', location: id, items: [{ bookId: B, delta: 40 }], override: true, season: SA }); }
    for (const [e, name, role, placeId] of [['gita', 'Gita Event Lead', 'EL', 'ev_y'], ['sita', SITA, 'S', 'ev_y'], ['tulasi', TUL, 'S', 'ev_y'], ['rasa', 'Rasa', 'RS', 'rg_v'], ['rita', 'Rita', 'RL', 'rg_v']])
      await O({ action: 'peopleAdd', email: e + '@example.com', name, role, placeId });
    const sell = async (who, id, loc, amt) => { const r = await as(who, { action: 'sell', saleId: id, location: loc, bookId: B, season: SA, legs: [{ type: 'Cash', cur: 'VND', amt }] }); if (!r.ok) throw new Error(id + r.error); };
    await sell('sita', 's1', 'ev_y', 12500000); await sell('tulasi', 't1', 'ev_y', 98750000); await sell('rasa', 'r1', 'ev_z', 4500000); await sell('gita', 'g1', 'ev_y', 33250000); await sell('rita', 'l1', 'ev_y', 1000000); await sell('rita', 'l2', 'ev_z', 2500000); await sell('owner', 'o1', 'ev_z', 700000);
    return { srv, as, O, SA, N };
  };
  const L = await mk(false), PS = await Promise.all(SIZES.map(() => mk(true))); console.log = quiet;
  const browser = await chromium.launch(), t = [], ck = (n, ok, why) => t.push([n, !!ok, why]);
  const open = async (X, z, who, q, va) => {
    const page = await browser.newPage({ viewport: { width: z.w, height: z.h }, hasTouch: z.w < 700, deviceScaleFactor: 2 }); page.errs = [];
    page.on('pageerror', e => page.errs.push(e.message)); page.on('dialog', d => d.accept());
    await X.as(who, { action: 'me' });
    await page.addInitScript(([s, v]) => { try { for (const k of ['tbs_session', 'practice:tbs_session']) localStorage.setItem(k, s); if (v) for (const k of ['tbs_viewas', 'practice:tbs_viewas']) sessionStorage.setItem(k, JSON.stringify({ email: v })); } catch (e) {} }, ['T-' + who, va ? va + '@example.com' : '']);
    await page.route('**/*', async route => {
      const u = route.request().url();
      if (u.startsWith('http://api.test/')) X.N.n++;
      if (u.startsWith('http://api.test/')) return route.fulfill({ status: 200, contentType: 'application/json', body: await X.srv.request({ postData: { contents: route.request().postData() || '{}' } }) });
      if (u.startsWith('http://app.test/')) { const rel = new URL(u).pathname.replace(/^\/+/, '') || 'index.html';
        if (rel === 'config.js') return route.fulfill({ status: 200, contentType: 'text/javascript', body: `window.TBS_CONFIG = { APPS_SCRIPT_URL: 'http://api.test/', PRACTICE_URL: 'http://api.test/', GOOGLE_CLIENT_ID: 'c', POLL_SECONDS: 3600, LIVE_URL: '', CLASSIC_ADMIN: false };` });
        const f = path.join(ROOT, rel); if (fs.existsSync(f) && fs.statSync(f).isFile()) return route.fulfill({ status: 200, body: fs.readFileSync(f), contentType: f.endsWith('.html') ? 'text/html' : f.endsWith('.js') ? 'text/javascript' : undefined }); }
      return route.fulfill({ status: 204, body: '' }); });
    await page.goto('http://app.test/index.html' + q); await page.waitForFunction(() => typeof STATE !== 'undefined' && STATE && !STATE.loading && ME); await page.waitForTimeout(1200);
    return page;
  };
  const fit = page => page.evaluate(() => { const w = document.querySelector('.pm-wrap'), b = w.closest('.m-body'), vw = document.documentElement.clientWidth;
    return { whole: w.scrollHeight <= w.clientHeight + 2, scrolls: b.scrollHeight > b.clientHeight, side: w.scrollWidth > w.clientWidth + 1,
      out: [...document.querySelectorAll('#modal *')].filter(e => { const r = e.getBoundingClientRect(); return r.width && (r.right > vw + 1 || r.left < -1); }).map(e => e.className || e.tagName).slice(0, 4) }; });
  const top = page => page.evaluate(() => document.querySelector('#modal .m-body').scrollTop);
  const row = (page, cls, k) => page.locator(`.${cls}[data-cap="${k}"]`);
  const is = (page, cls, k) => page.evaluate(([c, k]) => { const x = document.querySelector(`.${c}[data-cap="${k}"]`); return [x.checked, x.nextElementSibling.textContent, x.closest('td').classList.contains('pm-changed')].join(); }, [cls, k]);
  const costs = [];
  await Promise.all(SIZES.map(async (z, zi) => { const P = PS[zi], T = (n, ok, why) => ck(z.tag + ': ' + n, ok, why);
    let page = await open(P, z, 'owner', '?practice'); await page.evaluate(() => permissionsModal()); await page.waitForSelector('.pm-lv');
    let f = await fit(page); T('By level: the whole table, nothing cut off, nothing sideways', f.whole && f.scrolls && !f.side && !f.out.length, JSON.stringify(f));
    await page.click('[data-pmtab="person"]'); await page.waitForTimeout(300);
    const sel = page.locator('.ss-box').first(); await sel.locator('.pp-in').click(); await sel.locator('.pp-in').fill('Gita'); await page.waitForTimeout(250); await page.locator('.pp-row:visible', { hasText: 'Gita Event Lead' }).first().click(); await page.waitForTimeout(350);
    f = await fit(page); T('By person: the same', f.whole && f.scrolls && !f.side && !f.out.length, JSON.stringify(f));
    T('ticks, no drop-downs', await page.evaluate(() => !document.querySelector('.pm-wrap select') && document.querySelectorAll('.pm-pv').length > 30));
    const last = page.locator('.pm-pv').last(); await last.scrollIntoViewIfNeeded(); T('the last row can be reached', await last.isVisible());
    await page.waitForTimeout(300); const sent = P.N.n, r0 = P.N.r, k = 'my_cash_window';
    const c = row(page, 'pm-pv', k); await c.scrollIntoViewIfNeeded(); const y = await top(page);
    T('to begin with off for an Event Lead', await is(page, 'pm-pv', k) === 'false,,false', await is(page, 'pm-pv', k));
    await c.click(); T('one tap: on, marked', await is(page, 'pm-pv', k) === 'true,,true'); T('the list does not jump', Math.abs(await top(page) - y) < 2);
    if (SHOT) await page.screenshot({ path: `${SHOT}/tick-${z.w}.png` });
    await c.click(); T('again: off, as their roles', await is(page, 'pm-pv', k) === 'false,,false'); await c.click();
    const own = row(page, 'pm-pv', 'prices_and_currencies'); T('"Own only" is said beside its tick', await is(page, 'pm-pv', 'prices_and_currencies') === 'true,Own only,false');
    await own.click(); T('…off', await is(page, 'pm-pv', 'prices_and_currencies') === 'false,,true'); await own.click(); T('…and on again it is Own only, not more', await is(page, 'pm-pv', 'prices_and_currencies') === 'true,Own only,false');
    await row(page, 'pm-pv', 'record_a_cost').click();
    T('ticking asks the server nothing', P.N.n === sent && P.N.r === r0, `${P.N.n - sent} requests`);
    await page.click('[data-pmtab="level"]'); await row(page, 'pm-lv', k).click();
    const w0 = P.N.w, r1 = P.N.r; await page.click('#pmSave'); await page.waitForTimeout(900); costs.push([P.N.w - w0, P.N.r - r1]);
    const g = (await P.O({ action: 'permGet' })).result; T('Save keeps just those', JSON.stringify(g.people) === JSON.stringify({ 'gita@example.com': { my_cash_window: 'y', record_a_cost: 'n' } }) && Object.keys(g.table).join() === k, JSON.stringify([g.people, g.table]));
    await page.evaluate(() => permissionsModal()); await page.waitForSelector('.pm-lv'); T('opened again: as saved', (await page.evaluate(() => document.querySelectorAll('.pm-changed').length)) === 1);
    T('no errors', !page.errs.length, page.errs.join('|')); await page.close();
    page = await open(L, z, 'owner', ''); await page.evaluate(() => permissionsModal()); await page.waitForSelector('.pm-lv', { state: 'attached' }); await page.waitForTimeout(300);
    f = await fit(page); T('live: still drop-downs, and the table is no longer cut off', f.scrolls && await page.evaluate(() => { const w = document.querySelector('.pm-wrap'); return !!w.querySelector('select') && w.scrollHeight <= w.clientHeight + 2; }), JSON.stringify(f));
    await page.close();
  }));
  console.log('rows [written, read] by each Save and the refresh after it: ' + JSON.stringify(costs));
  await browser.close();
  t.forEach(([n, ok, why]) => console.log((ok ? 'PASS ' : 'FAIL ') + n + (ok || !why ? '' : ' — ' + why)));
  const bad = t.filter(x => !x[1]).length; console.log(bad ? bad + ' failed' : 'all ' + t.length + ' passed'); process.exitCode = bad ? 1 : 0;
})().catch(e => { console.error('STOPPED', e); process.exit(1); });
