/* Optional, needs Playwright + Chromium: node test/browser-fintwo624.js   (SHOT=dir keeps screenshots)
   b624 (Gita, 27 Dec 2026: "Fix those two things"): Finance opens, whole, for someone whose only role is Finance; the
   Change we owe box stays inside its frame on the narrowest phones. Live and practice. */
const { chromium } = (()=>{ try{ return require('playwright'); }catch(e){ return require(require('child_process').execSync('npm root -g').toString().trim()+'/playwright'); } })();
const fs = require('fs'), path = require('path'), ROOT = path.join(__dirname, '..'), SHOT = process.env.SHOT || '';
require('child_process').execFileSync(process.execPath, [path.join(ROOT, 'server', 'build.cjs')], { stdio: 'ignore' });
const SIZES = [{ tag: 'iPhone SE', w: 320, h: 568, touch: 1 }, { tag: 'Android', w: 360, h: 740, touch: 1 }, { tag: 'iPhone', w: 390, h: 844, touch: 1 }, { tag: 'desktop', w: 1280, h: 900 }];
const SITA = 'Sita Vrindavaneshvari Devi Dasi', CASH = 'Cash Lila Manjari Dasi';
(async () => {
  const { DatabaseSync } = require('node:sqlite'), { makeServer } = await import(path.join(ROOT, 'server', 'src', 'core.js'));
  const mk = async practice => {
    const db = new DatabaseSync(':memory:'), exec = (sql, ...p) => { const st = db.prepare(sql); return /^\s*select/i.test(sql) ? st.all(...p) : (st.run(...p), []); };
    const srv = makeServer({ exec, timeZone: 'UTC', fetchImpl: async () => { throw new Error('offline'); }, googleClientId: 'c', adminEmails: 'owner@example.com', practice });
    const as = async (who, p) => { exec('INSERT OR REPLACE INTO session (token, email, exp, made) VALUES (?, ?, ?, ?)', 'T-' + who, who + '@example.com', Date.now() + 864e5, Date.now());
      return JSON.parse(await srv.request({ postData: { contents: JSON.stringify(Object.assign({ s: 'T-' + who }, p)) } })); };
    const st = (await as('owner', { action: 'getState' })).state, SA = st.activeSeason, A = (w, p) => as(w, Object.assign({ season: SA }, p));
    const O = async (p, w) => { const r = await A(w || 'owner', p); if (!r.ok) throw new Error(p.action + ': ' + r.error); return r; };
    await O({ action: 'createRegion', regionId: 'rg_v', whLoc: 'wh_v', name: 'Vietnam', currencies: 'VND,USD,EUR' });
    for (const [id, n] of [['ev_y', 'Yoga Studio at the Lotus Garden Festival'], ['ev_z', 'Lotus Fair'], ['ev_q', 'Quiet Event']]) await O({ action: 'createEvent', eventId: id, name: n, regionId: 'rg_v' });
    for (const [e, name, role, placeId] of [['sita', SITA, 'RS', 'rg_v'], ['tul', 'Tulasi', 'S', 'ev_y'], ['cash', CASH, 'RS', 'rg_v'], ['lead', 'Rita Lead', 'RL', 'rg_v'], ['fin', 'Fina Nce', 'F', ''], ['fina', 'Fina Assist', 'FA', ''], ['rasika', 'Rasika', 'U', '']])
      await O({ action: 'peopleAdd', email: e + '@example.com', name, role, placeId });
    await O({ action: 'reconOwner', location: 'wh_v', part: 'cash', email: 'cash@example.com', name: CASH });
    let n = 0; const pay = (w, location, amt, cur) => O({ action: 'donate', saleId: 'd' + (++n), location, legs: [{ type: 'Cash', cur: cur || 'VND', amt }] }, w);
    await pay('sita', 'ev_y', 98750000.5); await pay('sita', 'ev_y', 1250.75, 'EUR'); await pay('tul', 'ev_y', 12500000); await pay('lead', 'ev_y', 300, 'USD');
    await pay('sita', 'ev_z', 4000000); await pay('lead', 'ev_z', 1000000); await pay('lead', 'wh_v', 2500000);
    const count = (location, items) => O({ action: 'reconPay', location, items: items.map(([cur, expected, counted], i) => ({ id: 'Rcount' + (++n) + i, ptype: 'Cash', cur, expected, counted, files: '' })) });
    return { srv, as, A, O, SA, pay, count };
  };
  const browser = await chromium.launch(), t = [], ck = (n, ok, why) => t.push([n + (ok || why === undefined ? '' : ' ' + JSON.stringify(why)), !!ok]);
  await Promise.all(SIZES.flatMap(z => [[z, true], [z, false]]).map(async ([z, practice]) => { const X = await mk(practice), T = z.tag + (practice ? ' practice: ' : ' live: ');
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
      await page.goto('http://app.test/index.html' + (practice ? '?practice' : '')); await page.waitForFunction(() => typeof ME !== 'undefined' && ME && ((STATE && STATE.events && !STATE.loading) || document.querySelector('#noAccess')), null, { timeout: 20000 }); await page.waitForTimeout(1200);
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
    const shot = async (page, n) => { if (SHOT) await page.screenshot({ path: `${SHOT}/${n}-${practice ? 'p' : 'l'}-${z.w}.png` }); };
    // A real tap on a button, which must show and not be covered.
    const tap = async (page, sel) => { const e = page.locator(sel).first(); await e.scrollIntoViewIfNeeded(); await (z.touch ? e.tap() : e.click()); await page.waitForTimeout(400); };
    const fin = async who => { const p = await open(who), out = {}; if (who === 'owner') await p.evaluate(() => finGo('overview', '')); await p.waitForFunction(() => FINP.on && FIN.D && !/Opening/.test(document.querySelector('#fpBody').innerText), null, { timeout: 20000 }).catch(() => {}); const late = await p.evaluate(() => document.documentElement.classList.contains('app-boot')); await p.waitForTimeout(400);
      if (who !== 'owner') ck(T + who + ': the page shows as soon as Finance is drawn', !late || await p.evaluate(() => !document.documentElement.classList.contains('app-boot')));
      if (who !== 'owner') { const say = await p.evaluate(() => document.body.innerText); ck(T + who + ': no message that their role cannot be used', !/roles can be used in the app yet/.test(say)); }
      for (const scope of ['', 'rg_v', 'ev_y']) for (const sec of ['overview', 'expenses', 'perbook', 'reimb']) { await p.evaluate(([s, c]) => finGo(s, c), [sec, scope]); await p.waitForTimeout(350); out[sec + '|' + scope] = await p.evaluate(() => document.querySelector('#fpBody').innerText.trim()); if (who === 'fin' && !scope && sec === 'overview') await shot(p, 'fin-overview'); }
      const wide = await p.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth); return { p, out, wide }; };
    const O = await fin('owner'); await O.p.context().close();
    for (const who of ['fin', 'fina']) { const F = await fin(who), bad = Object.keys(F.out).filter(k => !F.out[k] || /couldn.t open|Cannot read|undefined|NaN/.test(F.out[k]));
      ck(T + who + ': every Finance section opens, at every level', !bad.length, bad.map(k => [k, F.out[k].slice(0, 90)])); ck(T + who + ': nothing past the edge', F.wide <= 1, F.wide);
      const figs = t => (t.match(/[\d,.]*\d/g) || []).join(' ');
      ck(T + who + ': the Overview shows the same figures as Universal sees', figs(F.out['overview|']) === figs(O.out['overview|']), [F.out['overview|'].slice(0, 400), O.out['overview|'].slice(0, 400)]); ck(T + who + ': no page errors', !F.p.errs.length, F.p.errs); await F.p.context().close(); }

    const bk = (await X.A('owner', { action: 'getState' })).state.books[0].id;
    const p = await open('lead'); await p.evaluate(() => goTo('event', 'ev_y')); await p.waitForTimeout(400);
    for (const [n, go] of [['sale', b => saleModal({ bookId: b })], ['several books', () => bundleModal()], ['donation', () => donationModal(Object.assign({}, STATE.sales.find(s => s.type === 'DONATION' && s.location === 'ev_y'), { changeamt: 123456789.5, changecur: 'VND' }))]]) {
      await p.evaluate(go, bk); await p.evaluate(() => { const d = document.querySelector('#specBox'); if (d) d.open = true; }); await p.waitForTimeout(350);
      const m = await p.evaluate(() => { const i = document.querySelector('#chgamt'), c = document.querySelector('#chgcur'), f = i.closest('.field').getBoundingClientRect(), a = i.getBoundingClientRect(), b = c.getBoundingClientRect(); i.scrollIntoView({ block: 'center' }); i.value = '123456789.5'; return { inside: a.right <= f.right + 1 && b.right <= f.right + 1, line: Math.abs((a.top + a.bottom) - (b.top + b.bottom)) < 6, room: a.width, need: i.scrollWidth - i.clientWidth, sel: c.scrollWidth - c.clientWidth }; });
      ck(T + n + ': Change we owe is inside its frame, on one line, with a long amount', m.inside && m.line && m.need <= 1, m); if (n === 'sale') await shot(p, 'chg'); }
    ck(T + 'no page errors (forms)', !p.errs.length, p.errs); await p.context().close();
  }));
  await browser.close(); t.forEach(([n, ok]) => console.log((ok ? 'PASS ' : 'FAIL ') + n));
  const b = t.filter(x => !x[1]).length; console.log(b ? b + ' failed' : 'all ' + t.length + ' passed'); process.exitCode = b ? 1 : 0;
})().catch(e => { console.error('STOPPED', e); process.exit(1); });
