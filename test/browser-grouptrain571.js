/* Optional, needs Playwright + Chromium: node test/browser-grouptrain571.js
   b571 (Gita, 24 Dec 2026): Group Training. An App Developer in Training (Group) turns it on in the green banner; every
   summary line then names who did it, on that screen only. Off by default; never in the live app, in Practice, in Solo or
   for a trainee; nothing is written to the server; nothing bleeds (iPhone, Android, computer). */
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
  // A pending payment, a pre-order, a gift, a donation, an edit by someone else, two books at once, no name on record.
  const px = { cur: 'EUR', amt: 10 };
  await Se({ action: 'sell', saleId: 'Spend', location: 'ev_r', bookId: 'sr_en', name: 'Owing Buyer With A Long Name', phone: '+39 333 1234567', pending: true, legs: [{ type: '', cur: 'VND', amt: 125000000 }] });
  await Ld({ action: 'sell', saleId: 'Spre', location: 'ev_r', bookId: 'sr_en', name: 'Waiting', type: 'PREORDER', isPreorder: true, legs: [Object.assign({ type: 'Cash' }, px)] });
  await Se({ action: 'sell', saleId: 'Sdel', location: 'ev_r', bookId: 'sr_en', name: 'Served', type: 'PREORDER', isPreorder: true, legs: [Object.assign({ type: 'Cash' }, px)] });
  await O({ action: 'markDelivered', saleId: 'Sdel', source: 'Event stock' }).catch(() => {});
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
  const press = (z, loc) => z.touch ? loc.tap() : loc.click();
  const bleed = page => page.evaluate(() => [...document.querySelectorAll('#practiceBar, #practiceBar *, .gt-by, .gt-by *, #modal *')].filter(el => { const r = el.getBoundingClientRect(); return r.width && (r.right > innerWidth + 1 || r.left < -1 || (el.classList.contains('gt-by') && el.scrollWidth > el.clientWidth + 1)); }).map(el => el.className + '')
    .concat(document.documentElement.scrollWidth > innerWidth + 1 ? ['page is wider than the screen'] : []).slice(0, 5));
  const lines = (page, sel) => page.evaluate(s => [...document.querySelectorAll(s)].filter(x => x.getBoundingClientRect().width).map(x => { const b = x.querySelector('.gt-by'); return b && b.getBoundingClientRect().height ? b.innerText.trim() : ''; }), sel);
  const btn = page => page.locator('#practiceBar [data-act="grouptrain"]');
  await Promise.all(SIZES.map(async z => {
    const T = z.tag + ': ', page = await open(own, z, '?practice&training');
    await page.evaluate(() => goTo('event', 'ev_r')); await page.waitForTimeout(300);
    ok(T + 'off to begin with, and no names', /Off/.test(await btn(page).innerText()) && !(await page.locator('.gt-by').count()));
    const wrote = db.prepare('SELECT total_changes() n').get().n;
    await press(z, btn(page)); await page.waitForTimeout(400);
    ok(T + 'one press turns it on', /On/.test(await btn(page).innerText()));
    ok(T + 'turning it on writes nothing to the server', db.prepare('SELECT total_changes() n').get().n === wrote, db.prepare('SELECT total_changes() n').get().n - wrote);
    for (const [lvl, id] of [['event', 'ev_r'], ['region', 'rg_it'], ['season', null]]) {
      await page.evaluate(([l, i]) => goTo(l, i), [lvl, id]); await page.waitForTimeout(400);
      const L = await lines(page, '#log .log-item');
      ok(T + lvl + ' Sales Log: every line says who (' + L.length + ')', (lvl === 'season' || L.length >= 4) && L.every(x => /^Recorded by \S/.test(x)), L);
      if (lvl === 'event') { ok(T + 'the right people', L.filter(x => /Seller Dasi/.test(x)).length === 3 && L.some(x => x.includes(LONG.slice(0, 38))), L); ok(T + 'the delivery names who delivered', L.some(x => /Delivered by Gita Govinda Dasi/.test(x)), L); }
      const td = await lines(page, '#pendingList .log-item, #preList .log-item'); ok(T + lvl + ' To Do: every line says who (' + td.length + ')', td.length >= 2 && td.every(Boolean), td);
      if (lvl === 'region') { const sh = await lines(page, '#transitList .sh-sum'); ok(T + 'Books in Transit says who sent it, unopened', sh.length && sh.every(x => x === 'Sent by Gita Govinda Dasi'), sh); }
      const b = await bleed(page); ok(T + lvl + ': nothing bleeds', !b.length, b);
      await page.screenshot({ path: SHOT + '/gt-' + lvl + '-' + z.tag + '.png', fullPage: true });
    }
    await page.evaluate(() => { goTo('event', 'ev_r'); transferLogModal(); }); await page.waitForTimeout(200);
    ok(T + 'Transfer Log names people too', await page.evaluate(() => { const r = [...document.querySelectorAll('.tl-row')]; return r.length && r.every(x => x.querySelector('.tl-by')); }));
    await page.evaluate(() => activityModal()); await page.waitForFunction(() => document.querySelector('#alState').hidden, null, { timeout: 8000 });
    ok(T + 'so does the Activity Log', await page.evaluate(() => document.querySelectorAll('.al-meta .who-b').length > 0)); let b = await bleed(page); ok(T + 'windows: nothing bleeds', !b.length, b);
    await page.evaluate(() => closeModal());
    const nm = page.locator('#log .gt-by .who-b', { hasText: 'Seller Dasi' }).first(); await nm.scrollIntoViewIfNeeded(); await press(z, nm); await page.waitForTimeout(500);
    ok(T + 'a tap on the name opens everything they did', /Everything Seller Dasi Did/.test(await page.evaluate(() => document.querySelector('#modal').innerText)));
    await page.evaluate(() => closeModal());
    await page.evaluate(async () => { await switchSeason(HQ_ID); }); await page.waitForTimeout(900);
    await page.evaluate(() => document.querySelectorAll('.htd-grp').forEach(d => { d.open = true; })); await page.waitForTimeout(100);
    const hq = await lines(page, '.htd-sec:not(.k-req) .htd-it'); ok(T + 'Global Level To Do Summary: every line says who (' + hq.length + ')', hq.length && hq.every(Boolean), hq);
    b = await bleed(page); ok(T + 'Global Level: nothing bleeds', !b.length, b); await page.screenshot({ path: SHOT + '/gt-hq-' + z.tag + '.png', fullPage: true });
    await page.reload(); await page.waitForFunction(() => typeof STATE !== 'undefined' && STATE && ME && !STATE.loading); await page.waitForTimeout(500);
    ok(T + 'still on after a refresh', /On/.test(await btn(page).innerText()));
    await press(z, btn(page)); await page.waitForTimeout(300);
    ok(T + 'a press turns it off, every name gone', /Off/.test(await btn(page).innerText()) && !(await page.locator('.gt-by').count()));
    await page.context().close();
  }));
  for (const [who, tok, q] of [['live app', own, ''], ['Practice space', own, '?practice'], ['a trainee', lead, '?practice&training'], ['Solo', own, '?practice&training']]) {
    const page = await open(tok, SIZES[0], q);
    await page.evaluate(s => { localStorage.setItem('tbs_grouptrain', '1'); if (s) { localStorage.setItem('tbs_solo', '1'); localStorage.setItem('tbs_solo_who', JSON.stringify({ email: 'owner@example.com', s: 't_owner' })); } }, who === 'Solo');
    await page.reload(); await page.waitForFunction(() => typeof STATE !== 'undefined' && STATE && ME && !STATE.loading, null, { timeout: 20000 }).catch(() => {}); await page.waitForTimeout(600);
    const r = await page.evaluate(() => { try { goTo('event', 'ev_r'); } catch (e) {} return { b: document.querySelectorAll('[data-act="grouptrain"]').length, l: document.querySelectorAll('.gt-by').length, n: document.querySelectorAll('#log .log-item').length, solo: typeof SOLO_MODE !== 'undefined' && SOLO_MODE }; });
    ok(who + ': no button and no names, even if the setting was left on', !r.b && !r.l && r.n > 0 && r.solo === (who === 'Solo'), r);
    await page.context().close();
  }
  await browser.close();
  errors.forEach(e => ok('no page error', false, e));
  t.forEach(x => console.log((x[1] ? 'PASS ' : 'FAIL ') + x[0] + (x[1] ? '' : ' :: ' + JSON.stringify(x[2] || ''))));
  process.exit(t.every(x => x[1]) ? 0 : 1);
})().catch(e => { console.log('FAIL ' + e.stack); process.exit(1); });
