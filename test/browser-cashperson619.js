/* Optional, needs Playwright + Chromium: node test/browser-cashperson619.js   (SHOT=dir keeps screenshots)
   b619 (Gita, 27 Dec 2026): the Cash Tracker by person, against the real server code, on iPhone, Android and desktop
   sizes: My cash / Cash with others, Locations and Events, People, the drop-downs, Transfer All and a typed amount. */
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
    await O({ action: 'reconOwner', location: 'wh_v', part: 'cash', email: 'cash@example.com', name: CASH });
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

    let p = await open('lead'); await track(p, 'region', 'rg_v'); let v = await read(p);
    ck(T + 'two columns only, My cash and Cash with others', v['#head'].filter(Boolean).join('|').toLowerCase() === 'my cash|cash with others', v['#head']);
    ck(T + 'Locations and Events, then People', v['#LOCATIONS AND EVENTS'] < v['#PEOPLE'], v);
    ck(T + 'before the count: my own at the event, the rest with others', v[Y] && v[Y][0] === '$300' && /1250.75 €/.test(v[Y][1]) && /111250000.50/.test(v[Y][1]) , v[Y]);
    ck(T + 'the drop-down names each person, a line for each currency', v[Y][2] && v[Y][2].length === 2 && v[Y][2].some(x => x.startsWith(SITA) && /€/.test(x) && /98750000.50/.test(x)) && v[Y][2].some(x => /^Tulasi/.test(x)), v[Y][2]);
    ck(T + 'an event with no cash is still listed', v['Quiet Event'] && v['Quiet Event'].slice(0, 2).join() === '—,—', v['Quiet Event']);
    ck(T + 'two people: the Cash person and Rasika Siromani', !!v[CASH] && !!v[R] && Object.keys(v).slice(-3).filter(k => k[0] !== '#').length === 2, Object.keys(v));
    ck(T + 'only the warehouse can be transferred yet', (v['#go'] || []).join() === WH, v['#go']);
    await openAll(p); let f = await fits(p); ck(T + 'nothing cut off or over the edge (region)', !f.length, f); await shot(p, 'before-count');
    // Counted: 100,000,000 of 111250000.50; the euros and dollars in full.
    await X.count('ev_y', [['VND', 111250000.5, 100000000], ['EUR', 1250.75, 1250.75], ['USD', 300, 300]]); await X.count('ev_z', [['VND', 5000000, 5000000]]);
    await new Promise(r => setTimeout(r, 20)); await X.pay('sita', 'ev_z', 250000);   // a sale after the count
    await p.evaluate(() => pull()); await p.waitForTimeout(700); await track(p); v = await read(p);
    ck(T + 'counted cash is with the Cash person, by event', v[CASH] && /105000000/.test(v[CASH][1]) && v[CASH][2].length === 2 && /^Lotus Fair/.test(v[CASH][2][1]), v[CASH]);
    ck(T + 'what the count did not find stays at the event and says so', /11250000.50/.test(v[Y][1]) && /^Not found when it was counted/.test(v[Y][2][0]) && v[Y][0] === '—', v[Y]);
    ck(T + 'a sale after the count is at the event again', /250000/.test(v['Lotus Fair'][1]) && v['Lotus Fair'][2][0].startsWith(SITA), v['Lotus Fair']);
    await openAll(p); f = await fits(p); ck(T + 'nothing cut off (after the count)', !f.length, f); await shot(p, 'after-count');
    // The warehouse, by hand, to the Cash person.
    await tap(p, `[data-ctgo="l:wh_v"]`); ck(T + 'the transfer window names both', (await p.locator('#modal .hint').first().innerText()).includes(CASH));
    f = await fits(p); ck(T + 'nothing cut off (Transfer)', !f.length, f); await shot(p, 'transfer');
    await p.fill('.ct-amt', '9999999999'); await tap(p, '#ctSome'); ck(T + 'too much is refused at once', /No more than/.test(await p.locator('#modalErr').innerText()));
    await p.fill('.ct-amt', '1500000'); await tap(p, '#ctSome'); await p.waitForSelector('.ct-tbl'); await p.waitForTimeout(700); v = await read(p);
    ck(T + 'a typed amount goes to the Cash person', /106500000/.test(v[CASH][1]) && /1000000/.test(v[WH][0]) && v[CASH][2].some(x => x.startsWith(WH)), [v[CASH], v[WH]]);
    ck(T + 'no page errors (lead)', !p.errs.length, p.errs); await p.context().close();

    // The Cash person, a Regional Seller: the button is in the menu, and it is My cash.
    p = await open('cash'); await p.evaluate(() => goTo('event', 'ev_y')); await p.waitForTimeout(500);
    ck(T + 'the Cash person has Track Cash in the menu', await p.evaluate(() => !!document.querySelector('[data-act="cash"]')));
    await track(p); v = await read(p);
    ck(T + 'for the Cash person it is My cash', /106500000/.test(v[CASH][0]) && v[CASH][1] === '—' && v['#go'].includes(CASH), v[CASH]);
    await openAll(p); f = await fits(p); ck(T + 'nothing cut off (Cash person)', !f.length, f); await shot(p, 'cash-person');
    await tap(p, `.ct-go[data-ctgo^="p:"]`); await tap(p, '#ctAll'); await p.waitForTimeout(300);
    { const yes = p.getByRole('button', { name: 'Transfer', exact: true }).last(); await (z.touch ? yes.tap() : yes.click()); } await p.waitForTimeout(1500); v = await read(p);
    ck(T + 'Transfer All: all of it is with Rasika, event by event, under My cash (b670: the Cash person handed it over)', v[CASH][0] === '—' && /106500000/.test(v[R][0]) && /1250.75/.test(v[R][0]) && v[R][1] === '—' && v[R][2].length === 3, [v[CASH], v[R]]);
    ck(T + 'no page errors (Cash person)', !p.errs.length, p.errs); await p.context().close();

    p = await open('tul'); ck(T + 'another Seller has no Cash Tracker', !(await p.evaluate(() => !!document.querySelector('[data-act="cash"]')))); await p.context().close();
    p = await open('rasika'); await track(p, 'region', 'rg_v'); v = await read(p); ck(T + 'for Rasika it is My cash', /106500000/.test(v[R][0]) && v[R][1] === '—', v[R]);
    await track(p, 'hq'); v = await read(p); await openAll(p); f = await fits(p);
    ck(T + 'Global Level sees it all too', v[R] && /106500000/.test(v[R][0]) && !!v[CASH] && Object.keys(v).some(k => k.startsWith(Y)) && !f.length, [v, f]); await shot(p, 'global'); ck(T + 'no page errors (Global)', !p.errs.length, p.errs); await p.context().close();

    p = await open('fin'); await p.waitForFunction(() => [...document.querySelectorAll('#fpSecs [data-act="cash"]')].some(x => x.getBoundingClientRect().height > 0), null, { timeout: 15000 }).catch(() => {}); await p.waitForTimeout(1500); await shot(p, 'finance-page'); ck(T + 'Finance has the button', await p.evaluate(() => { const b = [...document.querySelectorAll('[data-act="cash"]')]; return b.some(x => x.getBoundingClientRect().height > 0); }));
    await track(p); v = await read(p); await openAll(p); f = await fits(p); ck(T + 'Finance sees who has the cash', v[R] && /106500000/.test(v[R][1]) && !f.length, [v, f]); await shot(p, 'finance');
    ck(T + 'no page errors (Finance)', !p.errs.length, p.errs); await p.context().close();
  }));
  await browser.close(); t.forEach(([n, ok]) => console.log((ok ? 'PASS ' : 'FAIL ') + n));
  const b = t.filter(x => !x[1]).length; console.log(b ? b + ' failed' : 'all ' + t.length + ' passed'); process.exitCode = b ? 1 : 0;
})().catch(e => { console.error('STOPPED', e); process.exit(1); });
