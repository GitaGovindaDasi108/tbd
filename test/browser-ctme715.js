/* Optional, needs Playwright + Chromium: node test/browser-ctme715.js   (SHOT=dir keeps screenshots)
   b715 (Gita, practice Build Note #223, 28 Dec 2026: "If there is no one chosen to reconcile cash, then this should just say, "Me" - as in
   the person who has the cash."): with nobody chosen at the warehouse, the People row is "Me", in the My cash column, with no hint. */
const { chromium } = (()=>{ try{ return require('playwright'); }catch(e){ return require(require('child_process').execSync('npm root -g').toString().trim()+'/playwright'); } })();
const fs = require('fs'), path = require('path'), ROOT = path.join(__dirname, '..'), SHOT = process.env.SHOT || '';
require('child_process').execFileSync(process.execPath, [path.join(ROOT, 'server', 'build.cjs')], { stdio: 'ignore' });
const SIZES = [{ tag: 'iPhone SE', w: 320, h: 568, touch: 1 }, { tag: 'Android', w: 360, h: 740, touch: 1 }, { tag: 'iPhone', w: 390, h: 844, touch: 1 }, { tag: 'desktop', w: 1280, h: 900 }];
const SITA = 'Sita Vrindavaneshvari Devi Dasi', CASH = 'Cash Lila Manjari Dasi';
(async () => {
  const { DatabaseSync } = require('node:sqlite'), { makeServer } = await import(path.join(ROOT, 'server', 'src', 'core.js'));
  const mk = async () => {
    const db = new DatabaseSync(':memory:'), exec = (sql, ...p) => { const st = db.prepare(sql); return /^\s*select/i.test(sql) ? st.all(...p) : (st.run(...p), []); };
    const srv = makeServer({ exec, timeZone: 'UTC', fetchImpl: async () => { throw new Error('offline'); }, googleClientId: 'c', adminEmails: 'owner@example.com', practice: false });
    const as = async (who, p) => { exec('INSERT OR REPLACE INTO session (token, email, exp, made) VALUES (?, ?, ?, ?)', 'T-' + who, who + '@example.com', Date.now() + 864e5, Date.now());
      return JSON.parse(await srv.request({ postData: { contents: JSON.stringify(Object.assign({ s: 'T-' + who }, p)) } })); };
    const st = (await as('owner', { action: 'getState' })).state, SA = st.activeSeason, A = (w, p) => as(w, Object.assign({ season: SA }, p));
    const O = async (p, w) => { const r = await A(w || 'owner', p); if (!r.ok) throw new Error(p.action + ': ' + r.error); return r; };
    await O({ action: 'createRegion', regionId: 'rg_v', whLoc: 'wh_v', name: 'Vietnam', currencies: 'VND,USD,EUR' });
    for (const [id, n] of [['ev_y', 'Yoga Studio at the Lotus Garden Festival'], ['ev_z', 'Lotus Fair'], ['ev_q', 'Quiet Event']]) await O({ action: 'createEvent', eventId: id, name: n, regionId: 'rg_v' });
    for (const [e, name, role, placeId] of [['sita', SITA, 'RS', 'rg_v'], ['tul', 'Tulasi', 'S', 'ev_y'], ['cash', CASH, 'RS', 'rg_v'], ['lead', 'Rita Lead', 'RL', 'rg_v'], ['fin', 'Fina Nce', 'F', ''], ['rasika', 'Rasika', 'U', '']])
      await O({ action: 'peopleAdd', email: e + '@example.com', name, role, placeId });
    let n = 0; const pay = (w, location, amt, cur) => O({ action: 'donate', saleId: 'd' + (++n), location, legs: [{ type: 'Cash', cur: cur || 'VND', amt }] }, w);
    await pay('sita', 'ev_y', 98750000.5); await pay('sita', 'ev_y', 1250.75, 'EUR'); await pay('tul', 'ev_y', 12500000); await pay('lead', 'ev_y', 300, 'USD');
    await pay('sita', 'ev_z', 4000000); await pay('lead', 'ev_z', 1000000); await pay('lead', 'wh_v', 2500000);
    const count = (location, items) => O({ action: 'reconPay', location, items: items.map(([cur, expected, counted], i) => ({ id: 'Rcount' + (++n) + i, ptype: 'Cash', cur, expected, counted, files: '' })) });
    return { srv, as, A, O, SA, pay, count };
  };
  const browser = await chromium.launch(), t = [], ck = (n, ok, why) => t.push([n + (ok || why === undefined ? '' : ' ' + JSON.stringify(why)), !!ok]);
  await Promise.all(SIZES.map(async z => { const X = await mk(), T = z.tag + ': ';
    const open = async who => {
      const ctx = await browser.newContext({ viewport: { width: z.w, height: z.h }, hasTouch: !!z.touch, isMobile: !!z.touch, deviceScaleFactor: 2 }), page = await ctx.newPage(); page.errs = [];
      page.on('pageerror', e => page.errs.push(e.message)); page.on('dialog', d => d.accept());
      await X.as(who, { action: 'me' });
      await page.addInitScript(s => { localStorage.setItem('tbs_session', s); localStorage.setItem('practice:tbs_session', s);
        // Practice shows new features to App Developers only; the others are let through here, to test the feature itself.
        const set = Storage.prototype.setItem; Storage.prototype.setItem = function (key, v) { if (/tbs_me$/.test(key)) { try { const o = JSON.parse(v); if (o) { delete o.trainee; v = JSON.stringify(o); } } catch (e) {} } return set.call(this, key, v); }; }, 'T-' + who);
      await page.route('**/*', async route => { const u = route.request().url();
        if (u.startsWith('http://api.test/')) return route.fulfill({ status: 200, contentType: 'application/json', body: await X.srv.request({ postData: { contents: route.request().postData() || '{}' } }) });
        if (u.startsWith('http://app.test/')) { const rel = new URL(u).pathname.replace(/^\/+/, '') || 'index.html';
          if (rel === 'config.js') return route.fulfill({ status: 200, contentType: 'text/javascript', body: `window.TBS_CONFIG = { APPS_SCRIPT_URL: 'http://api.test/', PRACTICE_URL: 'http://api.test/', GOOGLE_CLIENT_ID: 'c', POLL_SECONDS: 3600, LIVE_URL: '' };` });
          const f = path.join(ROOT, rel); if (fs.existsSync(f) && fs.statSync(f).isFile()) return route.fulfill({ status: 200, body: fs.readFileSync(f), contentType: f.endsWith('.html') ? 'text/html' : f.endsWith('.js') ? 'text/javascript' : undefined }); }
        return route.fulfill({ status: 204, body: '' }); });
      await page.goto('http://app.test/index.html'); await page.waitForFunction(() => typeof ME !== 'undefined' && ME && ((STATE && STATE.events && !STATE.loading) || document.querySelector('#noAccess')), null, { timeout: 20000 }); await page.waitForTimeout(1200);
      return page; };
    const track = async (page, kind, id) => { if (kind) { await page.evaluate(([k, i]) => k === 'hq' ? switchSeason(HQ_ID) : goTo(k, i), [kind, id]); await page.waitForTimeout(500); if (kind === 'hq') await page.waitForFunction(() => isHQ() && !STATE.loading, null, { timeout: 15000 }); }
      await page.evaluate(() => { CT.open.clear(); closeModal(); cashModal(); }); await page.waitForSelector('#modal .ct-tbl'); };
    // The table as read: {row title: [my cash, with others]}, and what each drop-down holds.
    const read = page => page.evaluate(() => { const o = {}, W = e => e.innerText.replace(/[▸▾]/g, '').replace(/\s+/g, ' ').trim(); let last = '';
      o['#head'] = [...document.querySelectorAll('.ct-tbl thead th')].map(W);
      document.querySelectorAll('.ct-tbl tbody tr').forEach(r => { if (r.classList.contains('ct-h')) { o['#' + W(r)] = Object.keys(o).length; return; }
        if (r.classList.contains('ct-more')) { const h = r.hidden; r.hidden = false; o[last].push([...r.querySelectorAll('.ct-li')].map(W)); r.hidden = h; return; }
        const th = r.querySelector('th'); if (!th) return; const c = th.cloneNode(true); c.querySelectorAll('button').forEach(b => b.remove()); last = c.textContent.trim(); o[last] = [...r.querySelectorAll('td')].map(W); if (th.querySelector('.ct-go')) o[last].go = 1; if (th.querySelector('.ct-go')) (o['#go'] = o['#go'] || []).push(last); });
      return o; });
    const fits = page => page.evaluate(() => { const vw = document.documentElement.clientWidth, b = document.querySelector('#modal .m-body'); const bad = [...document.querySelectorAll('#modal *')].filter(e => { const r = e.getBoundingClientRect(); return r.width && (r.right > vw + 1 || r.left < -1); }).map(e => e.className || e.tagName);
      document.querySelectorAll('.ct-tbl td, .ct-tbl th, .ct-li, .ct-tbl .cur-line, .ct-li b').forEach(e => { if (e.offsetHeight && e.scrollWidth > e.clientWidth + 1) bad.push('cut ' + e.innerText); });
      if (b.scrollWidth > b.clientWidth + 1) bad.push('body ' + b.scrollWidth + '>' + b.clientWidth); return bad.slice(0, 5); });
    const openAll = page => page.evaluate(() => document.querySelectorAll('#modal [data-ctopen]').forEach(b => { if (b.getAttribute('aria-expanded') !== 'true') b.click(); }));
    const shot = async (page, n) => { if (SHOT) await page.screenshot({ path: `${SHOT}/${n}-${z.w}.png` }); };
    // A real tap on a button, which must show and not be covered.
    const tap = async (page, sel) => { const e = page.locator(sel).first(); await e.scrollIntoViewIfNeeded(); await (z.touch ? e.tap() : e.click()); await page.waitForTimeout(400); };
    const Y = 'Yoga Studio at the Lotus Garden Festival', R = 'Rasika Siromani', WH = 'Vietnam — Warehouse';

    await X.count('ev_y', [['VND', 111250000.5, 111250000.5], ['EUR', 1250.75, 1250.75], ['USD', 300, 300]]);
    const p = await open('lead'); await track(p, 'region', 'rg_v'); await openAll(p); const v = await read(p); await shot(p, 'ctme');
    const me = v['Me'];
    ck(T + 'nobody chosen: the People row is "Me" (b715)', !!me, Object.keys(v));
    ck(T + '…its cash in the My cash column, nothing with others', me && me[0] !== '\u2014' && /111250000/.test(me[0]) && me[1] === '\u2014', me);
    ck(T + '…no "not chosen yet" hint', !/not chosen/i.test(await p.evaluate(() => document.querySelector('#modal').innerText)));
    ck(T + 'nothing cut or past the edge', !(await fits(p)).length, await fits(p));
    ck(T + 'no page errors', !p.errs.length, p.errs);
    await p.context().close();
  }));
  await browser.close(); t.forEach(([n, ok]) => console.log((ok ? 'PASS ' : 'FAIL ') + n));
  const b = t.filter(x => !x[1]).length; console.log(b ? b + ' failed' : 'all ' + t.length + ' passed'); process.exitCode = b ? 1 : 0;
})().catch(e => { console.error('STOPPED', e); process.exit(1); });
