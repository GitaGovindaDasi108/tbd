/* Optional, needs Playwright + Chromium: node test/browser-mycash581.js
   b581 (Gita, 25 Dec 2026: "I want there to be the window in the totals bar that shows the cash total (like in the
   seller or regional seller function)", "each person's cash collected"): Permissions › By person › “My cash” window,
   set on the page itself, then looked at with View as, at every level, on iPhone, Android and desktop sizes, against the
   real server code. Live since b583: the live app is set and looked at too. */
const { chromium } = (()=>{ try{ return require('playwright'); }catch(e){ return require(require('child_process').execSync('npm root -g').toString().trim()+'/playwright'); } })();
const fs = require('fs'), path = require('path'), ROOT = path.join(__dirname, '..'), SHOT = process.env.SHOT || '';
require('child_process').execFileSync(process.execPath, [path.join(ROOT, 'server', 'build.cjs')], { stdio: 'ignore' });
const SIZES = [{ tag: 'iPhone SE', w: 320, h: 568 }, { tag: 'Android', w: 360, h: 740 }, { tag: 'iPhone', w: 390, h: 844 }, { tag: 'desktop', w: 1280, h: 900 }];
const SITA = 'Sita Vrindavaneshvari Devi Dasi', TUL = 'Tulasi Manjari Devi Dasi';
(async () => {
  const quiet = console.log; console.log = () => {};
  const { DatabaseSync } = require('node:sqlite'), { makeServer } = await import(path.join(ROOT, 'server', 'src', 'core.js'));
  const mk = async practice => {
    const db = new DatabaseSync(':memory:'), exec = (sql, ...p) => { const st = db.prepare(sql); return /^\s*select/i.test(sql) ? st.all(...p) : (st.run(...p), []); };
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
    return { srv, as, O, SA };
  };
  const LS = await Promise.all(SIZES.map(() => mk(false))), PS = await Promise.all(SIZES.map(() => mk(true))); console.log = quiet;
  const browser = await chromium.launch(), t = [], ck = (n, ok, why) => t.push([n, !!ok, why]);
  const open = async (X, z, who, q, va) => {
    const page = await browser.newPage({ viewport: { width: z.w, height: z.h }, hasTouch: z.w < 700, deviceScaleFactor: 2 }); page.errs = [];
    page.on('pageerror', e => page.errs.push(e.message)); page.on('dialog', d => d.accept());
    await X.as(who, { action: 'me' });
    await page.addInitScript(([s, v]) => { try { for (const k of ['tbs_session', 'practice:tbs_session']) localStorage.setItem(k, s); if (v) for (const k of ['tbs_viewas', 'practice:tbs_viewas']) sessionStorage.setItem(k, JSON.stringify({ email: v })); } catch (e) {} }, ['T-' + who, va ? va + '@example.com' : '']);
    await page.route('**/*', async route => {
      const u = route.request().url();
      if (u.startsWith('http://api.test/')) return route.fulfill({ status: 200, contentType: 'application/json', body: await X.srv.request({ postData: { contents: route.request().postData() || '{}' } }) });
      if (u.startsWith('http://app.test/')) { const rel = new URL(u).pathname.replace(/^\/+/, '') || 'index.html';
        if (rel === 'config.js') return route.fulfill({ status: 200, contentType: 'text/javascript', body: `window.TBS_CONFIG = { APPS_SCRIPT_URL: 'http://api.test/', PRACTICE_URL: 'http://api.test/', GOOGLE_CLIENT_ID: 'c', POLL_SECONDS: 3600, LIVE_URL: '', CLASSIC_ADMIN: false };` });
        const f = path.join(ROOT, rel); if (fs.existsSync(f) && fs.statSync(f).isFile()) return route.fulfill({ status: 200, body: fs.readFileSync(f), contentType: f.endsWith('.html') ? 'text/html' : f.endsWith('.js') ? 'text/javascript' : undefined }); }
      return route.fulfill({ status: 204, body: '' }); });
    await page.goto('http://app.test/index.html' + q); await page.waitForFunction(() => typeof STATE !== 'undefined' && STATE && !STATE.loading && ME); await page.waitForTimeout(1200);
    return page;
  };
  const go = async (page, kind, id) => { await page.evaluate(([k, i]) => k === 'hq' ? switchSeason(HQ_ID) : goTo(k, i), [kind, id]); await page.waitForTimeout(600);
    if (kind === 'hq') { await page.waitForFunction(() => isHQ() && !STATE.loading && STATE.everywhere, null, { timeout: 15000 }); await page.waitForTimeout(500); } };
  const tile = page => page.evaluate(() => { const e = document.querySelector('#totals .tc-mine'); return e && e.offsetHeight ? e.innerText.replace(/\s+/g, ' ') : ''; });
  // Nothing in the totals bar cut off or over its neighbour.
  const bar = page => page.evaluate(() => { const c = [...document.querySelectorAll('#totals > .tcard')], R = c.map(e => e.getBoundingClientRect()), vw = document.documentElement.clientWidth;
    return c.flatMap((e, i) => (R[i].right > vw + 1 || R[i].left < -1 || e.scrollWidth > e.clientWidth + 1 || R.some((r, k) => k > i && r.left < R[i].right - 1 && r.right > R[i].left + 1 && r.top < R[i].bottom - 1 && r.bottom > R[i].top + 1)) ? [e.innerText.slice(0, 30)] : []); });
  const spill = (page, sel) => page.evaluate(sel => { const vw = document.documentElement.clientWidth; return [...document.querySelectorAll(sel + ' *')].filter(e => { const r = e.getBoundingClientRect(); if (!r.width) return false;
    for (let q = e.parentElement; q; q = q.parentElement) if (/auto|scroll/.test(getComputedStyle(q).overflowX)) return false; return r.right > vw + 1 || r.left < -1; }).map(e => e.className || e.tagName).slice(0, 5); }, sel);
  const shot = async (page, n, z, sel) => { if (!SHOT) return; if (sel) await page.evaluate(s => document.querySelector(s).scrollIntoView({ block: 'center' }), sel); await page.waitForTimeout(150); await page.screenshot({ path: `${SHOT}/${n}-${z.w}.png` }); };
  // Each size with its own practice server, side by side.
  await Promise.all(SIZES.map(async (z, zi) => { const P = PS[zi];
  // Set it the way Gita does: Permissions › By person › the person › the row › Save.
  const set = async (z, who, v) => { const page = await open(P, z, 'owner', '?practice'); await page.evaluate(() => permissionsModal()); await page.waitForSelector('[data-pmtab="person"]');
    await page.click('[data-pmtab="person"]'); await page.waitForTimeout(300);
    // Drop-downs are searchable ones: type, then tap the match.
    const pick = async (sel, text) => { const box = page.locator('.ss-box:has(' + sel + '), :has(> ' + sel + ') > .ss-box').first(), i = box.locator('.pp-in'); await i.scrollIntoViewIfNeeded(); await i.click(); await i.fill(text); await page.waitForTimeout(250);
      await page.locator('.pp-row:visible', { hasText: text }).first().click(); await page.waitForTimeout(350); };
    await pick('#pmWho', { sita: SITA, gita: 'Gita Event Lead' }[who]); const row = page.locator('.pm-pv[data-cap="my_cash_window"]'); await row.scrollIntoViewIfNeeded(); await row.click();   // b582: a tick
    ck(z.tag + ': chosen on the page', await page.evaluate(() => document.querySelector('.pm-pv[data-cap="my_cash_window"]').checked) === (v === 'y'));
    ck(z.tag + ': the Permissions row and Save fit', !(await spill(page, '#modal')).length && await page.locator('#pmSave').isVisible(), JSON.stringify(await spill(page, '#modal')));
    await shot(page, 'perm-' + who, z, 'td:has(> .pm-pv[data-cap="my_cash_window"]), td:has(.pm-pv[data-cap="my_cash_window"])');
    await page.click('#pmSave'); await page.waitForTimeout(700); ck(z.tag + ': saved for ' + who, !(await page.locator('#pmSave').isVisible()) && !page.errs.length, page.errs.join('|')); await page.close(); };
  const look = async (z, who, places, tag) => { const p = await open(P, z, 'owner', '?practice', who === 'owner' ? '' : who), out = [];
    for (const [k, id] of places) { await go(p, k, id); out.push(await tile(p)); const o = await bar(p); ck(`${z.tag}: ${who} ${tag} at ${id || 'the season'}: the totals bar is clean`, !o.length, JSON.stringify(o)); await shot(p, `${who}-${tag}-${k}`, z, '#totals'); }
    ck(`${z.tag}: ${who} ${tag}: no errors`, !p.errs.length, p.errs.join('|')); out.page = p; return out; };
  const EV = ['event', 'ev_y'], RG = ['region', 'rg_v'], SN = ['season', ''];
    const N = n => z.tag + ': ' + n; let o, p;
    await P.O({ action: 'permSet', table: {}, people: {} });
    o = await look(z, 'sita', [EV], 'before'); ck(N('to begin with a Seller has My cash, with its button'), /12,500,000/.test(o[0]) && /Hand your cash to Gita/.test(o[0]), o[0]); await o.page.close();
    o = await look(z, 'gita', [EV], 'before'); ck(N('an Event Lead who sold: their own cash, due to Rasika (b686)'), /^my cash 33,250,000 VND due to Rasika/i.test(o[0]), o[0]); await o.page.close();
    await set(z, 'gita', 'y');
    o = await look(z, 'gita', [EV], 'on'); ck(N('turned on for the Event Lead: their own cash only, no hand-over button'), /my cash 33,250,000/i.test(o[0]) && !/Hand your/.test(o[0]), o[0]);
    ck(N('…with the event’s totals bar still there'), /Big Books/i.test(await o.page.innerText('#totals'))); await o.page.close();
    o = await look(z, 'rita', [RG], 'before'); ck(N('the Regional Lead who sold: their own cash only, due to Rasika (b686)'), /^my cash 3,500,000 VND due to Rasika/i.test(o[0]), o[0]); await o.page.close();
    await P.O({ action: 'permSet', table: { my_cash_window: { U: 'y' } }, people: { 'rita@example.com': { my_cash_window: 'y' }, 'sita@example.com': { my_cash_window: 'n' } } });
    o = await look(z, 'rita', [EV, ['event', 'ev_z'], RG], 'on'); ck(N('a Regional Lead: what they collected at each event, together at the region'), /1,000,000/.test(o[0]) && /2,500,000/.test(o[1]) && /3,500,000/.test(o[2]), JSON.stringify([...o])); await o.page.close();
    o = await look(z, 'sita', [EV], 'off'); ck(N('turned off for a Seller: it goes, My sales stays'), !o[0] && /my sales/i.test(await o.page.innerText('#totals')), o[0]); await o.page.close();
    o = await look(z, 'tulasi', [EV], 'before'); ck(N('…and the other Seller keeps theirs'), /98,750,000/.test(o[0]), o[0]); await o.page.close();
        o = await look(z, 'owner', [EV, ['event', 'ev_z'], RG, SN, ['hq', 'Global Level']], 'on'); ck(N('Universal: event, region, season and Global Level'), /—/.test(o[0]) && [1, 2, 3, 4].every(i => /700,000/.test(o[i])), JSON.stringify([...o])); await o.page.close();
    // Live (b583): the same, set on the live page itself, each person signed in as themselves.
    const LV = LS[zi]; p = await open(LV, z, 'owner', ''); ck(N('live: the page is not a practice one'), !(await p.evaluate(() => PRACTICE))); await p.close();
    const lv = async (who, k, i) => { const q = await open(LV, z, who, ''); await go(q, k, i); const w = await tile(q), o = await bar(q); ck(N(`live: ${who}: the totals bar is clean, no errors`), !o.length && !q.errs.length, JSON.stringify(o) + q.errs.join('|')); await shot(q, 'live-' + who, z, '#totals'); await q.close(); return w; };
    ck(N('live, nothing set: a Seller as before'), /12,500,000/.test(await lv('sita', 'event', 'ev_y'))); { const g0 = await lv('gita', 'event', 'ev_y'); ck(N('live, nothing set: an Event Lead who sold has their own cash, due to Rasika (b686, live since b724)'), /^my cash 33,250,000 VND due to Rasika/i.test(g0), g0); }
    p = await open(LV, z, 'owner', ''); await p.evaluate(() => permissionsModal()); await p.waitForSelector('[data-pmtab="person"]'); await p.click('[data-pmtab="person"]'); await p.waitForTimeout(300);
    const pick = async (box, text) => { const i = box.locator('.pp-in'); await i.scrollIntoViewIfNeeded(); await i.click(); await i.fill(text); await p.waitForTimeout(250); await p.locator('.pp-row:visible', { hasText: text }).first().click(); await p.waitForTimeout(350); };
    await pick(p.locator('#modal .ss-box').first(), 'Gita Event Lead'); { const x = p.locator('.pm-pv[data-cap="my_cash_window"]'); await x.scrollIntoViewIfNeeded(); await x.click(); }   // b585: ticks in live too
     await shot(p, 'live-perm', z);
    await p.click('#pmSave'); await p.waitForTimeout(700); ck(N('live: set to Can for the Event Lead on the page, and saved'), !(await p.locator('#pmSave').isVisible()) && !p.errs.length, p.errs.join('|')); await p.close();
    const lw = await lv('gita', 'event', 'ev_y'); ck(N('live: now they have it, their own cash only'), /33,250,000/.test(lw) && !/Hand your/.test(lw), lw);
    { const r0 = await lv('rita', 'region', 'rg_v'); ck(N('live: …and the Regional Lead who sold, theirs only (b686)'), /^my cash 3,500,000 VND due to Rasika/i.test(r0), r0); }
  }));
  const P = PS[2];
  await P.O({ action: 'cashMove', cashId: 'cm1', fromAcct: 'ev_z', toAcct: 'BANK', cur: 'VND', amt: 7700000, season: P.SA });
  const p1 = await open(P, SIZES[2], 'owner', '?practice'); await go(p1, 'season', ''); const s1 = await tile(p1); await go(p1, 'hq', ''); const s2 = await tile(p1);
  ck('once Track Cash shows it all moved on, nothing is with them, at the season and at Global Level', /—/.test(s1) && /—/.test(s2), s1 + ' | ' + s2); await p1.close();
  ck('Training (a Seller in the practice copy): the same as live', (await P.as('sita', { action: 'me' })).result.myCashWin.roles.S === 'y');
  await browser.close();
  t.forEach(([n, ok, why]) => console.log((ok ? 'PASS ' : 'FAIL ') + n + (ok || !why ? '' : ' — ' + why)));
  const bad = t.filter(x => !x[1]).length; console.log(bad ? bad + ' failed' : 'all ' + t.length + ' passed'); process.exitCode = bad ? 1 : 0;
})().catch(e => { console.error('STOPPED', e); process.exit(1); });
