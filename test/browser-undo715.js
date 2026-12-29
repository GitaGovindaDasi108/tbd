/* Optional, needs Playwright + Chromium: node test/browser-undo715.js   (SHOT=dir keeps screenshots)
   b715 (Gita, practice Build Note #226: "If I do something from my permission level whatever it is, the undo button should just
   work"): someone whose only role is Finance sees ↶ ↷ in Finance and they take back their own change; an Inventory person's
   ↶ ↷ take back their transfer. iPhone, Android and desktop; live and practice. */
const { chromium } = (()=>{ try{ return require('playwright'); }catch(e){ return require(require('child_process').execSync('npm root -g').toString().trim()+'/playwright'); } })();
const fs = require('fs'), path = require('path'), ROOT = path.join(__dirname, '..'), SHOT = process.env.SHOT || '';
require('child_process').execFileSync(process.execPath, [path.join(ROOT, 'server', 'build.cjs')], { stdio: 'ignore' });
const SIZES = [{ tag: 'iPhone', w: 390, h: 844, touch: 1, ua: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1' },
  { tag: 'Android', w: 360, h: 740, touch: 1, ua: 'Mozilla/5.0 (Linux; Android 14; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0 Mobile Safari/537.36' }, { tag: 'desktop', w: 1400, h: 900 }];
(async () => {
  const { DatabaseSync } = require('node:sqlite'), { makeServer } = await import(path.join(ROOT, 'server', 'src', 'core.js'));
  const mk = async practice => {
    const db = new DatabaseSync(':memory:'), exec = (sql, ...p) => { const st = db.prepare(sql); return /^\s*select/i.test(sql) ? st.all(...p) : (st.run(...p), []); };
    const srv = makeServer({ exec, timeZone: 'UTC', fetchImpl: async () => { throw new Error('offline'); }, googleClientId: 'c', adminEmails: 'owner@example.com', practice });
    const as = async (who, p) => { exec('INSERT OR REPLACE INTO session (token, email, exp, made) VALUES (?, ?, ?, ?)', 'T-' + who, who + '@example.com', Date.now() + 864e5, Date.now());
      return JSON.parse(await srv.request({ postData: { contents: JSON.stringify(Object.assign({ s: 'T-' + who }, p)) } })); };
    const st = (await as('owner', { action: 'getState' })).state, SA = st.activeSeason, B = st.books[0].id, A = (w, p) => as(w, Object.assign({ season: SA }, p));
    const O = async (p, w) => { const r = await A(w || 'owner', p); if (!r.ok) throw new Error(p.action + ': ' + r.error); return r; };
    await O({ action: 'createRegion', regionId: 'rg_v', whLoc: 'wh_v', name: 'Vrindavan', currencies: 'INR' });
    await O({ action: 'createEvent', eventId: 'ev_y', name: 'Yamuna Fair', regionId: 'rg_v' });
    for (const [e, name, role, placeId] of [['fin', 'Fina Nce', 'F', ''], ['inv', 'Indu Inventory', 'IN', 'rg_v']]) await O({ action: 'peopleAdd', email: e + '@example.com', name, role, placeId });
    await O({ action: 'adjustStockBulk', location: 'wh_v', items: [{ bookId: B, delta: 50 }], override: true });
    return { srv, as, A, O, SA, B };
  };
  const browser = await chromium.launch(), t = [], ck = (n, ok, why) => t.push([n + (ok || why === undefined ? '' : ' ' + JSON.stringify(why)), !!ok]);
  await Promise.all(SIZES.flatMap(z => [[z, true], [z, false]]).map(async ([z, practice]) => { const X = await mk(practice), T = z.tag + (practice ? ' practice: ' : ' live: ');
    const open = async (who, hash) => {
      const ctx = await browser.newContext({ viewport: { width: z.w, height: z.h }, hasTouch: !!z.touch, isMobile: !!z.touch, userAgent: z.ua, deviceScaleFactor: 1 }), page = await ctx.newPage(); page.errs = [];
      page.on('pageerror', e => page.errs.push(e.message)); page.on('dialog', d => d.accept());
      await X.as(who, { action: 'me' });
      await page.addInitScript(s => { localStorage.setItem('tbs_session', s); localStorage.setItem('practice:tbs_session', s);
        const set = Storage.prototype.setItem; Storage.prototype.setItem = function (key, v) { if (/tbs_me$/.test(key)) { try { const o = JSON.parse(v); if (o) { delete o.trainee; v = JSON.stringify(o); } } catch (e) {} } return set.call(this, key, v); }; }, 'T-' + who);
      await page.route('**/*', async route => { const u = route.request().url();
        if (u.startsWith('http://api.test/')) return route.fulfill({ status: 200, contentType: 'application/json', body: await X.srv.request({ postData: { contents: route.request().postData() || '{}' } }) });
        if (u.startsWith('http://app.test/')) { const rel = new URL(u).pathname.replace(/^\/+/, '') || 'index.html';
          if (rel === 'config.js') return route.fulfill({ status: 200, contentType: 'text/javascript', body: `window.TBS_CONFIG = { APPS_SCRIPT_URL: 'http://api.test/', PRACTICE_URL: 'http://api.test/', GOOGLE_CLIENT_ID: 'c', POLL_SECONDS: 3600, LIVE_URL: '' };` });
          const f = path.join(ROOT, rel); if (fs.existsSync(f) && fs.statSync(f).isFile()) return route.fulfill({ status: 200, body: fs.readFileSync(f), contentType: f.endsWith('.html') ? 'text/html' : f.endsWith('.js') ? 'text/javascript' : undefined }); }
        return route.fulfill({ status: 204, body: '' }); });
      await page.goto('http://app.test/index.html' + (practice ? '?practice' : '') + (hash || '')); await page.waitForFunction(() => typeof ME !== 'undefined' && ME && ((STATE && STATE.events && !STATE.loading) || document.querySelector('#noAccess') || (typeof FINP !== 'undefined' && FINP.on)), null, { timeout: 20000 }); await page.waitForTimeout(1500);
      return page; };
    const tap = async (page, sel) => { const e = page.locator(sel).first(); await e.scrollIntoViewIfNeeded(); await (z.touch ? e.tap() : e.click()); await page.waitForTimeout(900); };
    const seen = (page, sel) => page.evaluate(s => { const b = document.querySelector(s); if (!b) return false; const r = b.getBoundingClientRect(); if (!r.width || !r.height) return false;
      const e = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); return !!e && (e === b || b.contains(e)) && r.right <= document.documentElement.clientWidth + 1; }, sel);
    const toast = page => page.evaluate(() => [...document.querySelectorAll('.toast, #toast')].map(e => e.innerText).join(' '));
    const shot = async (page, n) => { if (SHOT) await page.screenshot({ path: `${SHOT}/${n}-${practice ? 'p' : 'l'}-${z.w}.png` }); };

    // Finance only.
    const p = await open('fin', '#finance/expenses');
    await p.waitForFunction(() => FINP.on && FIN.D, null, { timeout: 20000 }).catch(() => {});
    ck(T + 'Finance: ↶ and ↷ show and are not covered', await seen(p, '#undoBtn') && await seen(p, '#redoBtn'));
    await shot(p, 'fin');
    const cats = async () => JSON.stringify((await X.A('owner', { action: 'expRulesGet' })).result || {});
    const was = await cats(); const add = await X.A('fin', { action: 'expCatAdd', name: 'Tolls on the way' }); const now = await cats();
    ck(T + 'Finance makes a change', add.ok && now !== was && /Tolls on the way/.test(now), add.error);
    await tap(p, '#undoBtn');
    ck(T + 'Finance: ↶ takes it back', await cats() === was && /Undone/.test(await toast(p)), await toast(p));
    await tap(p, '#redoBtn');
    ck(T + 'Finance: ↷ brings it again', await cats() === now && /Redone/.test(await toast(p)), await toast(p));
    ck(T + 'Finance: still in Finance, no "none of your roles" page', await p.evaluate(() => FINP.on && !document.querySelector('#noAccess:not([hidden])') || (document.querySelector('#noAccess') && getComputedStyle(document.querySelector('#noAccess')).display === 'none')));
    ck(T + 'Finance: no page errors', !p.errs.length, p.errs);
    await p.context().close();

    // Inventory.
    const q = await open('inv');
    const qty = async loc => { const s = (await X.A('owner', { action: 'getState' })).state; return Number(((s.inventory || []).find(x => x.location === loc && x.bookId === X.B) || {}).qty) || 0; };
    ck(T + 'Inventory: ↶ and ↷ show and are not covered', await seen(q, '#undoBtn') && await seen(q, '#redoBtn'));
    const tr = await X.A('inv', { action: 'transferBulk', from: 'wh_v', to: 'ev_y', items: [{ bookId: X.B, qty: 3 }] });
    ck(T + 'Inventory moves 3 books', tr.ok && await qty('ev_y') === 3, tr.error);
    await tap(q, '#undoBtn');
    ck(T + 'Inventory: ↶ takes the transfer back', await qty('ev_y') === 0 && await qty('wh_v') === 50 && /Undone/.test(await toast(q)), [await qty('ev_y'), await toast(q)]);
    await tap(q, '#redoBtn');
    ck(T + 'Inventory: ↷ brings it again', await qty('ev_y') === 3 && /Redone/.test(await toast(q)), await toast(q));
    await shot(q, 'inv');
    ck(T + 'Inventory: no page errors', !q.errs.length, q.errs);
    await q.context().close();
  }));
  await browser.close();
  t.forEach(([n, ok]) => console.log((ok ? 'PASS ' : 'FAIL ') + n));
  const bad = t.filter(x => !x[1]).length; console.log(bad ? bad + ' FAILED' : 'browser-undo715: all ' + t.length + ' passed'); process.exit(bad ? 1 : 0);
})();
