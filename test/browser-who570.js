/* Optional, needs Playwright + Chromium: node test/browser-who570.js
   b570 (Gita, 24 Dec 2026): every line in the logs names who did it, at Global Level, season, region and event; a tap on
   the name opens everything that person did, and ‹ Back returns to the log; nothing bleeds (iPhone, Android, computer);
   and in the live app too (b584). */
const { chromium } = (()=>{ try{ return require('playwright'); }catch(e){ return require(require('child_process').execSync('npm root -g').toString().trim()+'/playwright'); } })();
const fs = require('fs'), path = require('path'), os = require('os'), ROOT = path.join(__dirname, '..');
require('child_process').execFileSync(process.execPath, [path.join(ROOT, 'server', 'build.cjs')], { stdio: 'ignore' });
const SHOT = process.env.SHOT || os.tmpdir(), API = 'http://api.test/';
const SIZES = [{ tag: 'iPhone', w: 390, h: 844, touch: true }, { tag: 'Android', w: 360, h: 740, touch: true }, { tag: 'computer', w: 1280, h: 900 }];
const LONG = 'Bhakta-vatsala Narasimhadeva Dasanudasa Prabhu';
(async () => {
  const quiet = console.log; console.log = () => {};
  const { DatabaseSync } = require('node:sqlite'), db = new DatabaseSync(':memory:');
  const exec = (sql, ...p) => { const st = db.prepare(sql); return /^\s*select/i.test(sql) ? st.all(...p) : (st.run(...p), []); };
  const { makeServer } = await import(path.join(ROOT, 'server', 'src', 'core.js'));
  const srv = makeServer({ exec, timeZone: 'UTC', fetchImpl: async () => { throw new Error('offline'); }, googleClientId: 'client-123', adminEmails: 'owner@example.com', practice: true });
  await srv.warm(); console.log = quiet;
  const ask = async p => JSON.parse(await srv.request({ postData: { contents: JSON.stringify(p) } }));
  const session = email => { const s = 't_' + email.split('@')[0]; exec('INSERT OR REPLACE INTO session (token, email, exp, made) VALUES (?, ?, ?, ?)', s, email, Date.now() + 864e5, Date.now()); return s; };
  const own = session('owner@example.com');
  const SA = (await ask({ s: own, action: 'getState' })).state.activeSeason;
  const as = s => async p => { const r = await ask(Object.assign({ s, season: SA }, p)); if (!r.ok) throw new Error(p.action + ': ' + r.error); return r; };
  const O = as(own);
  await O({ action: 'setMyName', name: 'Gita Govinda Dasi' });
  await O({ action: 'createRegion', regionId: 'rg_it', whLoc: 'wh_it', name: 'Italy', currencies: 'VND,EUR' });
  await O({ action: 'createRegion', regionId: 'rg_fr', whLoc: 'wh_fr', name: 'France', currencies: 'EUR' });
  await O({ action: 'createEvent', eventId: 'ev_r', name: 'Rome Ratha-yatra Festival at the Colosseum', regionId: 'rg_it' });
  await O({ action: 'peopleAdd', email: 'lead@example.com', name: LONG, role: 'RL', placeId: 'rg_it' });
  await O({ action: 'peopleAdd', email: 'sell@example.com', name: 'Seller Dasi', role: 'S', placeId: 'ev_r' });
  const lead = session('lead@example.com'), sell = session('sell@example.com'), Ld = as(lead), Se = as(sell);
  await O({ action: 'adjustStockBulk', location: 'wh_it', items: [{ bookId: 'sr_en', delta: 1000 }], override: true, movePrefix: 'Ma' });
  await O({ action: 'adjustStockBulk', location: 'wh_hq', items: [{ bookId: 'sr_en', delta: 500 }], override: true, movePrefix: 'Mh' });
  await Ld({ action: 'transferMulti', moves: [{ from: 'wh_it', to: 'ev_r', bookId: 'sr_en', qty: 60 }], movePrefix: 'Mb' });
  await O({ action: 'transferMulti', moves: [{ from: 'wh_it', to: 'ev_r', bookId: 'sr_en', qty: 7 }], movePrefix: 'Mc' });
  await O({ action: 'sendShipment', shipId: 'sh_1', fromRegion: 'rg_it', toRegion: 'rg_fr', mode: 'devotee', carrier: 'Manjari', fromLoc: 'wh_it', items: [{ bookId: 'sr_en', qty: 16 }] });
  await Se({ action: 'sell', saleId: 'Sx', location: 'ev_r', bookId: 'sr_en', name: 'Buyer', legs: [{ type: 'Cash', cur: 'VND', amt: 125000000 }] });
  await O({ action: 'cashMove', cashId: 'CMy', fromAcct: 'ev_r', toAcct: 'wh_it', cur: 'VND', amt: 12500000 });
  // One from before sign-in
  const sm = JSON.parse(db.prepare("SELECT cols FROM tbl WHERE name = '_stockmoves'").get().cols);
  for (const [id, loc] of [['Mold1', 'ev_r'], ['Mold2', 'wh_hq']]) db.prepare('INSERT INTO row (t, seq, v) VALUES (?, ?, ?)').run('_stockmoves', 9e5 + (id === 'Mold1' ? 1 : 2), JSON.stringify(sm.map(c => ({ id, ts: '2026-08-10T09:00:00Z', kind: 'ADJUST', toLoc: loc, bookId: 'sr_en', qty: 1 })[c] ?? '')));
  const srv2 = makeServer({ exec, timeZone: 'UTC', fetchImpl: async () => { throw new Error('offline'); }, googleClientId: 'client-123', adminEmails: 'owner@example.com', practice: true });
  const t = [], errors = [], ok = (n, v, why) => t.push([n, !!v, why]);
  const browser = await chromium.launch();
  async function open(tok, z, q) {
    const ctx = await browser.newContext({ viewport: { width: z.w, height: z.h }, hasTouch: !!z.touch, isMobile: !!z.touch });
    await ctx.addInitScript(s => { localStorage.setItem('tbs_session', s); localStorage.setItem('practice:tbs_session', s); }, tok);
    const page = await ctx.newPage();
    page.on('pageerror', e => errors.push(tok + ' ' + z.tag + ': ' + e.message)); page.on('dialog', d => d.accept());
    await page.route('**/*', async route => {
      const url = route.request().url();
      if (url.startsWith(API)) return route.fulfill({ status: 200, contentType: 'application/json', body: await srv2.request({ postData: { contents: route.request().postData() || '{}' } }), headers: { 'Access-Control-Allow-Origin': '*' } });
      if (url.startsWith('http://app.test/')) { const rel = new URL(url).pathname.replace(/^\/+/, '') || 'index.html';
        if (rel === 'config.js') return route.fulfill({ status: 200, contentType: 'text/javascript', body: `window.TBS_CONFIG = { APPS_SCRIPT_URL: '${API}', GOOGLE_CLIENT_ID: 'client-123', POLL_SECONDS: 3600, LIVE_URL: '${API}', PRACTICE_URL: '${API}' };` });
        const f = path.join(ROOT, rel);
        if (fs.existsSync(f) && fs.statSync(f).isFile()) return route.fulfill({ status: 200, body: fs.readFileSync(f), contentType: f.endsWith('.html') ? 'text/html' : 'text/javascript' });
        return route.fulfill({ status: 404, body: '' }); }
      return route.fulfill({ status: 204, body: '' }); });
    await page.goto('http://app.test/index.html' + (q || ''));
    await page.waitForFunction(() => typeof STATE !== 'undefined' && STATE && ME && !STATE.loading, null, { timeout: 15000 }); await page.waitForTimeout(500);
    return page;
  }
  const cash = {};
  const bleed = page => page.evaluate(() => [...document.querySelectorAll('#modal, #modal *')].filter(el => { const r = el.getBoundingClientRect(); if (!r.width) return false;
    const c = getComputedStyle(el); return r.right > innerWidth + 1 || r.left < -1 || (el.scrollWidth > el.clientWidth + 1 && c.display !== 'inline' && !/^(INPUT|SELECT)$/.test(el.tagName) && c.textOverflow !== 'ellipsis' && !el.classList.contains('who-b')); }).map(el => (el.className || el.id || el.tagName) + '').slice(0, 5));
  const text = page => page.evaluate(() => document.querySelector('#modal').innerText);
  const press = (page, z, loc) => z.touch ? loc.tap() : loc.click();
  await Promise.all(SIZES.map(async z => {
    const page = await open(own, z, '?practice'), T = z.tag + ': ';
    for (const [lvl, id, nm] of [['event', 'ev_r', 'event'], ['region', 'rg_it', 'region'], ['season', null, 'season'], ['hq', null, 'Global Level']]) {
      if (lvl === 'hq') { await page.evaluate(async () => { const b = document.createElement('i'); await switchSeason(HQ_ID); }).catch(e => errors.push('hq ' + e.message)); await page.waitForTimeout(700); }
      else await page.evaluate(([l, i]) => goTo(l, i), [lvl, id]);
      await page.waitForTimeout(200);
      await page.evaluate(() => transferLogModal()); await page.waitForTimeout(150);
      const rows = await page.evaluate(() => [...document.querySelectorAll('.tl-row')].map(r => { const b = r.querySelector('.tl-by'), q = b && b.getBoundingClientRect(); return { by: b ? b.innerText : '', seen: !!q && q.width > 0 && q.height > 0 }; }));
      if (lvl !== 'season') { ok(T + nm + ' Transfer Log: every line has a name or says it was not recorded (' + rows.length + ')', rows.length && rows.every(r => r.seen && r.by.trim()));
        ok(T + nm + ' the old line guesses nobody', lvl === 'region' || rows.some(r => r.by === 'Name not recorded')); }
      let b = await bleed(page); ok(T + nm + ' Transfer Log: nothing bleeds', !b.length, b);
      if (lvl === 'event') await page.screenshot({ path: SHOT + '/who-transfer-' + z.tag + '.png' });
      await page.evaluate(() => activityModal()); await page.waitForFunction(() => document.querySelector('#alState').hidden, null, { timeout: 8000 });
      const al = await page.evaluate(() => [...document.querySelectorAll('.al-row')].map(r => (r.querySelector('.al-meta .who-b, .al-meta .who-no') || {}).innerText || (/The app|Pre-order sheet/.test(r.innerText) ? 'app' : '')));
      ok(T + nm + ' Activity Log: every line has a name (' + al.length + ')', al.length && al.every(Boolean));
      b = await bleed(page); ok(T + nm + ' Activity Log: nothing bleeds', !b.length, b);
      if (lvl === 'hq') continue;
    }
    await page.evaluate(async s => { await switchSeason(s); }, SA).catch(e => errors.push('back ' + e.message)); await page.waitForTimeout(500);
    await page.evaluate(() => { goTo('event', 'ev_r'); transferLogModal(); }); await page.waitForTimeout(200);
    await press(page, z, page.locator('.tl-by .who-b', { hasText: 'Bhakta-vatsala' }).first()); await page.waitForFunction(() => document.querySelector('#plState') && document.querySelector('#plState').hidden, null, { timeout: 8000 });
    let x = await text(page); ok(T + 'a tap on the name opens what they did, and only that', /Everything Bhakta-vatsala/.test(x) && /60 Books? Transferred/i.test(x) && !/1000|7 Books/i.test(x), x.slice(0, 300));
    let b = await bleed(page); ok(T + 'their page: nothing bleeds', !b.length, b); await page.screenshot({ path: SHOT + '/who-person-' + z.tag + '.png' });
    await press(page, z, page.locator('#plBack')); await page.waitForTimeout(200); ok(T + '\u2039 Back returns to the Transfer Log', /^Transfer log/.test(await text(page)));
    await press(page, z, page.locator('.tl-row summary .tl-w').first()); await page.waitForTimeout(150); ok(T + 'a tap on the line still opens its titles', await page.evaluate(() => document.querySelectorAll('.tl-row[open]').length === 1));
    await page.evaluate(() => { goTo('region', 'rg_it'); cashModal(); }); await page.waitForTimeout(200);
    x = await text(page); b = await bleed(page); ok(T + 'Track Cash names who moved it', /· Gita Govinda Dasi/.test(x), x.slice(-300)); cash[z.tag] = b;
    await page.evaluate(() => closeModal());
    const sh = await page.evaluate(() => { const d = document.createElement('div'); d.innerHTML = shipCardHTML(STATE.shipments[0], false, true); return d.innerText; });
    ok(T + 'a batch says who sent it', /Sent by Gita Govinda Dasi/.test(sh), sh);
    await page.evaluate(() => goTo('event', 'ev_r')); await page.waitForTimeout(200);
    const row = page.locator('.log-item[data-id="Sx"]').first(); await row.scrollIntoViewIfNeeded(); await press(page, z, row.locator('.li-book')); await page.waitForTimeout(200);
    const nb = page.locator('.log-item[data-id="Sx"] .who-b').first(); await nb.scrollIntoViewIfNeeded(); await press(page, z, nb); await page.waitForTimeout(500);
    x = await text(page); ok(T + 'from a sale to its seller', /Everything Seller Dasi Did/.test(x) && /Sold Sri Radha/.test(x), x.slice(0, 200));
    await page.context().close();
  }));
  // The live app names them too (b584).
  const lv = await open(own, SIZES[0], ''); await lv.evaluate(() => { goTo('event', 'ev_r'); transferLogModal(); }); await lv.waitForTimeout(200);
  ok('the live Transfer Log names who did it', await lv.evaluate(() => { const l = [...document.querySelectorAll('.tl-row')]; return l.length > 0 && l.every(r => r.querySelector('.tl-by')) && !!document.querySelector('.who-b'); })); await lv.context().close();
  // Track Cash's balance table is wide with long VND figures in the live app too: the names must add nothing to that.
  for (const z of SIZES) { const p = await open(own, z, ''); await p.evaluate(() => { goTo('region', 'rg_it'); cashModal(); }); await p.waitForTimeout(200); const was = await bleed(p);
    ok(z.tag + ': Track Cash is no wider than before', JSON.stringify(cash[z.tag]) === JSON.stringify(was), [was, cash[z.tag]]); await p.context().close(); }
  await browser.close();
  errors.forEach(e => ok('no page error', false, e));
  t.forEach(x => console.log((x[1] ? 'PASS ' : 'FAIL ') + x[0] + (x[1] ? '' : ' :: ' + JSON.stringify(x[2] || ''))));
  process.exit(t.every(x => x[1]) ? 0 : 1);
})().catch(e => { console.log('FAIL ' + e.stack); process.exit(1); });
