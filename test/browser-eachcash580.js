/* Optional, needs Playwright + Chromium: node test/browser-eachcash580.js
   b580 (Gita, 25 Dec 2026: "Is there a way to have the individual cash totals collected be a permission that I can
   activate on a person-by-person basis?"): Permissions › By person › “See the cash each seller has collected”, set on
   the page itself, then looked at with View as, on iPhone, Android and desktop sizes, against the real server code.
   Practice first: the live app has neither the row nor any change. */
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
    await sell('sita', 's1', 'ev_y', 12500000); await sell('tulasi', 't1', 'ev_y', 98750000); await sell('rasa', 'r1', 'ev_z', 4500000);
    return { srv, as, O, SA };
  };
  const P = await mk(true), L = await mk(false); console.log = quiet;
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
  const go = async (page, kind, id) => { await page.evaluate(([k, i]) => goTo(k, i), [kind, id]); await page.waitForTimeout(600); };
  const panel = page => page.evaluate(() => { const p = document.querySelector('#sellerPanel'); return p.offsetHeight ? p.innerText.replace(/\s+/g, ' ') : ''; });
  const spill = (page, sel) => page.evaluate(sel => { const vw = document.documentElement.clientWidth; return [...document.querySelectorAll(sel + ' *')].filter(e => { const r = e.getBoundingClientRect(); if (!r.width) return false;
    for (let q = e.parentElement; q; q = q.parentElement) if (/auto|scroll/.test(getComputedStyle(q).overflowX)) return false; return r.right > vw + 1 || r.left < -1; }).map(e => e.className || e.tagName).slice(0, 5); }, sel);
  const shot = async (page, n, z, sel) => { if (!SHOT) return; if (sel) await page.evaluate(s => document.querySelector(s).scrollIntoView({ block: 'center' }), sel); await page.waitForTimeout(150); await page.screenshot({ path: `${SHOT}/${n}-${z.w}.png` }); };
  // Set it the way Gita does: Permissions › By person › the person › the row › Save.
  const set = async (z, who, v) => { const page = await open(P, z, 'owner', '?practice'); await page.evaluate(() => permissionsModal()); await page.waitForSelector('[data-pmtab="person"]');
    await page.click('[data-pmtab="person"]'); await page.waitForTimeout(300);
    // Drop-downs are searchable ones: type, then tap the match.
    const pick = async (sel, text) => { const box = page.locator('.ss-box:has(' + sel + '), :has(> ' + sel + ') > .ss-box').first(), i = box.locator('.pp-in'); await i.scrollIntoViewIfNeeded(); await i.click(); await i.fill(text); await page.waitForTimeout(250);
      await page.locator('.pp-row:visible', { hasText: text }).first().click(); await page.waitForTimeout(350); };
    await pick('#pmWho', { sita: SITA, gita: 'Gita Event Lead' }[who]); await pick('.pm-pv[data-cap="see_cash_each_seller"]', { y: 'Can', n: 'No' }[v]);
    ck(z.tag + ': chosen on the page', await page.evaluate(() => document.querySelector('.pm-pv[data-cap="see_cash_each_seller"]').value) === v);
    ck(z.tag + ': the Permissions row and Save fit', !(await spill(page, '#modal')).length && await page.locator('#pmSave').isVisible(), JSON.stringify(await spill(page, '#modal')));
    await shot(page, 'perm-' + who, z, 'td:has(> .pm-pv[data-cap="see_cash_each_seller"]), td:has(.pm-pv[data-cap="see_cash_each_seller"])');
    await page.click('#pmSave'); await page.waitForTimeout(700); ck(z.tag + ': saved for ' + who, !(await page.locator('#pmSave').isVisible()) && !page.errs.length, page.errs.join('|')); await page.close(); };
  const tc = async page => { await page.evaluate(() => cashModal()); await page.waitForTimeout(400); const w = await page.evaluate(() => document.querySelector('#modal').innerText.replace(/\s+/g, ' ')); await page.evaluate(() => closeModal()); return w; };
  for (const z of SIZES) {
    const N = n => z.tag + ': ' + n; let p, w;
    await P.O({ action: 'permSet', table: {}, people: {} });
    p = await open(P, z, 'owner', '?practice', 'sita'); await go(p, 'event', 'ev_y');
    ck(N('to begin with a Seller sees only their own cash'), !(await panel(p)) && /my cash/i.test(await p.innerText('#totals'))); await p.close();
    p = await open(P, z, 'owner', '?practice', 'gita'); await go(p, 'event', 'ev_y'); w = await panel(p);
    ck(N('…and an Event Lead everyone’s, as before'), /12500000/.test(w) && /98750000/.test(w), w); await p.close();
    await set(z, 'sita', 'y');
    p = await open(P, z, 'owner', '?practice', 'sita'); await go(p, 'event', 'ev_y'); w = await panel(p);
    ck(N('turned on for Sita: each seller’s cash, theirs still in My cash'), /12500000/.test(w) && /98750000/.test(w) && !/To manage/.test(w) && /my cash/i.test(await p.innerText('#totals')), w);
    if (w) { await p.locator('#sellerList .sb-line', { hasText: 'Tulasi' }).click(); await p.waitForTimeout(200); }
    ck(N('…the arrow opens Received, Pending submission, Submitted, no confirm buttons'), /Pending submission/i.test(await panel(p)) && !(await p.$('#sellerList [data-act="hoyes"]')));
    // Known on main too: at 320 px a lead's own cash table (three long VND figures) is wider than its box; Gita is asked how to fix it.
    if (z.w > 320) ck(N('…nothing spills'), !(await spill(p, '#sellerPanel')).length, JSON.stringify(await spill(p, '#sellerPanel'))); await shot(p, 'seller-on', z, '#sellerPanel');
    ck(N('…no errors'), !p.errs.length, p.errs.join('|')); await p.close();
    p = await open(P, z, 'owner', '?practice', 'tulasi'); await go(p, 'event', 'ev_y'); ck(N('…and not for Tulasi'), !(await panel(p))); await p.close();
    await set(z, 'gita', 'n'); await P.as('tulasi', { action: 'handoverCash', id: 'H' + z.w, location: 'ev_y', toId: 'gita@example.com', toName: 'Gita', amounts: { VND: 1000 }, season: P.SA });
    p = await open(P, z, 'owner', '?practice', 'gita'); await go(p, 'event', 'ev_y'); w = await panel(p);
    ck(N('turned off for the Event Lead: the books stay, the cash goes'), /Sita/.test(w) && /Big Books/.test(w) && !/12500000|9875/.test(w), w);
    if (w) await p.locator('#sellerList .sb-line', { hasText: 'Tulasi' }).click(); await p.waitForTimeout(200);
    ck(N('…a handover to them can still be confirmed'), !!(await p.$('#sellerList [data-act="hoyes"]')) && !/Pending submission/i.test(await panel(p)));
    ck(N('…a seller with nothing behind the arrow has none'), await p.locator('#sellerList .sb-line', { hasText: 'Sita' }).isDisabled());
    ck(N('…nothing spills'), !(await spill(p, '#sellerPanel')).length); await shot(p, 'lead-off', z, '#sellerPanel');
    ck(N('…and Track Cash names nobody'), !/held by/.test(await tc(p))); ck(N('…no errors'), !p.errs.length, p.errs.join('|')); await p.close();
    await P.O({ action: 'permSet', table: {}, people: { 'rasa@example.com': { see_cash_each_seller: 'y' }, 'rita@example.com': { see_cash_each_seller: 'o' } } });
    p = await open(P, z, 'owner', '?practice', 'rasa'); await go(p, 'event', 'ev_y'); w = await panel(p); ck(N('a Regional Seller given it: at every event of the region'), /9875/.test(w), w);
    await go(p, 'region', 'rg_v'); w = await panel(p); ck(N('…and at the region'), /9875/.test(w) && /4500000/.test(w), w); await p.close();
    p = await open(P, z, 'owner', '?practice', 'rita'); await go(p, 'region', 'rg_v'); w = await panel(p); ck(N('Own only, for a lead: none of the others’'), /Sita/.test(w) && !/12500000|9875/.test(w), w); await p.close();
    p = await open(P, z, 'owner', '?practice'); await go(p, 'region', 'rg_v'); w = await panel(p); ck(N('Universal sees everything'), /9875/.test(w) && /To manage/.test(w) === true, w); ck(N('…and in Track Cash'), /held by/.test(await tc(p))); await p.close();
    // Live: as it was.
    p = await open(L, z, 'sita', ''); await go(p, 'event', 'ev_y'); ck(N('live: a Seller as before'), !(await panel(p)) && !(await p.evaluate(() => ME.eachCash))); await p.close();
    p = await open(L, z, 'gita', ''); await go(p, 'event', 'ev_y'); w = await panel(p); ck(N('live: an Event Lead as before'), /9875/.test(w), w); await p.close();
  }
  ck('live: Permissions does not have the row yet', !(await L.O({ action: 'permGet' })).result.caps.some(c => c.key === 'see_cash_each_seller'));
  ck('someone signed in to Training themselves works as live does', (await P.as('sita', { action: 'me' })).result.eachCash === undefined);
  await browser.close();
  t.forEach(([n, ok, why]) => console.log((ok ? 'PASS ' : 'FAIL ') + n + (ok || !why ? '' : ' — ' + why)));
  const bad = t.filter(x => !x[1]).length; console.log(bad ? bad + ' failed' : 'all ' + t.length + ' passed'); process.exitCode = bad ? 1 : 0;
})().catch(e => { console.error('STOPPED', e); process.exit(1); });
