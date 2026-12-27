/* Optional, needs Playwright + Chromium: node test/browser-withrasika620.js   (SHOT=dir keeps screenshots)
   b620 (Gita, 27 Dec 2026): "Already with Rasika" shows only when Cash is chosen, below the payment status, in a sale,
   several books and a donation; the cash is then with Rasika, and Reconcile does not ask for it. */
const { chromium } = (()=>{ try{ return require('playwright'); }catch(e){ return require(require('child_process').execSync('npm root -g').toString().trim()+'/playwright'); } })();
const fs = require('fs'), path = require('path'), ROOT = path.join(__dirname, '..'), SHOT = process.env.SHOT || '';
require('child_process').execFileSync(process.execPath, [path.join(ROOT, 'server', 'build.cjs')], { stdio: 'ignore' });
const SIZES = [{ tag: 'iPhone SE', w: 320, h: 568, touch: 1 }, { tag: 'Android', w: 360, h: 740, touch: 1 }, { tag: 'iPhone', w: 390, h: 844, touch: 1 }, { tag: 'desktop', w: 1280, h: 900 }];
const SITA = 'Sita Vrindavaneshvari Devi Dasi', CASH = 'Cash Lila Manjari Dasi';
(async () => {
  const { DatabaseSync } = require('node:sqlite'), { makeServer } = await import(path.join(ROOT, 'server', 'src', 'core.js'));
  const mk = async () => {
    const db = new DatabaseSync(':memory:'), exec = (sql, ...p) => { const st = db.prepare(sql); return /^\s*select/i.test(sql) ? st.all(...p) : (st.run(...p), []); };
    const srv = makeServer({ exec, timeZone: 'UTC', fetchImpl: async () => { throw new Error('offline'); }, googleClientId: 'c', adminEmails: 'owner@example.com', practice: true });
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
      await page.goto('http://app.test/index.html?practice'); await page.waitForFunction(() => typeof ME !== 'undefined' && ME && ((STATE && STATE.events && !STATE.loading) || document.querySelector('#noAccess')), null, { timeout: 20000 }); await page.waitForTimeout(1200);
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
    const vis = pg => pg.evaluate(() => { const b = document.querySelector('#rkBox'); return !!b && !b.hidden && b.checkVisibility({ contentVisibilityAuto: true }) && (!b.closest('details') || b.closest('details').open); });
    const pick = async (pg, v) => { await pg.evaluate(v => { const s = document.querySelector('#ptype'); s.value = v; s.dispatchEvent(new Event('change', { bubbles: true })); }, v); await pg.waitForTimeout(150); };
    const rk = pg => pg.evaluate(() => (STATE.cash || []).filter(c => c.purpose === 'RASIKA').map(c => c.fromAcct + ' ' + c.amt + ' ' + c.cur));
    const cut = async (pg, what) => { const f = await fits(pg); ck(T + 'nothing cut off (' + what + ')', !f.length, f); };
    const R = 'Rasika Siromani', bk = await (async () => { const s = (await X.A('owner', { action: 'getState' })).state; await X.O({ action: 'adjustStockBulk', location: 'ev_q', items: s.books.slice(0, 3).map(b => ({ bookId: b.id, delta: 5 })) }); return s.books.slice(0, 2).map(b => b.id); })();
    let p = await open('lead'); await p.evaluate(() => goTo('event', 'ev_q')); await p.waitForTimeout(600);
    await p.evaluate(b => saleModal({ bookId: b }), bk[0]); await p.waitForTimeout(400);
    ck(T + 'a sale: hidden until Specialized Sales is opened', !(await vis(p)));
    await p.evaluate(() => { document.querySelector('#specBox').open = true; }); await p.waitForTimeout(150);
    ck(T + 'Cash: the option shows, not ticked', (await vis(p)) && !(await p.evaluate(() => document.querySelector('#rkOn').checked)));
    ck(T + 'below the payment status and the change, above the comments', await p.evaluate(() => { const y = q => document.querySelector(q).getBoundingClientRect().top; return y('#paySeg') < y('#rkBox') && y('#chgField') < y('#rkBox') && y('#rkBox') < y('#ccomments'); }));
    const other = await p.evaluate(() => [...document.querySelector('#ptype').options].map(o => o.value).find(v => v && !/^(Cash|Mixed|Gift)$/.test(v)));
    await pick(p, other); ck(T + other + ': it goes', !(await vis(p))); await pick(p, 'Gift'); ck(T + 'Gift: it goes', !(await vis(p)));
    await pick(p, 'Cash'); await tap(p, '#paySeg [data-pay="none"]'); ck(T + 'Payment Pending: it goes', !(await vis(p)));
    await tap(p, '#paySeg [data-pay="full"]'); ck(T + 'Paid in Full again: it is back', await vis(p));
    await p.evaluate(() => { const a = document.querySelector('#pamt'); a.value = 123456789.5; a.dispatchEvent(new Event('input', { bubbles: true })); });
    await tap(p, '#rkOn'); await p.evaluate(() => document.querySelector('#rkBox').scrollIntoView({ block: 'center' })); await cut(p, 'sale'); await shot(p, 'rk-sale');
    await tap(p, '#saveSale'); await p.waitForTimeout(1500);
    ck(T + 'the sale is saved, its cash with Rasika', (await rk(p)).join() === 'ev_q 123456789.5 VND', await rk(p));

    await p.evaluate(() => { const s = STATE.sales.find(x => x.location === 'ev_q'); saleModal({ bookId: s.bookId, edit: s }); }); await p.waitForTimeout(400);
    ck(T + 'Edit shows it ticked', (await vis(p)) && await p.evaluate(() => document.querySelector('#rkOn').checked)); await p.evaluate(() => closeModal());

    await p.evaluate(() => donationModal()); await p.waitForTimeout(400); await pick(p, 'Cash'); ck(T + 'a donation has it too', await vis(p));
    await pick(p, other); ck(T + 'a ' + other + ' donation does not', !(await vis(p))); await pick(p, 'Cash');
    await p.evaluate(() => { const a = document.querySelector('#pamt'); a.value = 1000; a.dispatchEvent(new Event('input', { bubbles: true })); }); await tap(p, '#rkOn'); await cut(p, 'donation'); await shot(p, 'rk-donation');
    await tap(p, '#saveDon'); await p.waitForTimeout(1200); ck(T + 'the donation’s cash is with Rasika', (await rk(p)).includes('ev_q 1000 VND'), await rk(p));

    await p.evaluate(() => bundleModal()); await p.waitForTimeout(500);
    await p.evaluate(b => b.forEach(id => { const q = document.querySelector('#modal .mbt-q[data-kind="buy"][data-book="' + id + '"]'); q.value = 1; q.dispatchEvent(new Event('input', { bubbles: true })); q.dispatchEvent(new Event('change', { bubbles: true })); }), bk);
    await p.evaluate(() => { document.querySelector('#specBox').open = true; const a = document.querySelector('#pamt'); a.value = 5000; a.dispatchEvent(new Event('input', { bubbles: true })); }); await pick(p, 'Cash'); await p.evaluate(() => { const a = document.querySelector('#pamt'); a.value = 5000; a.dispatchEvent(new Event('input', { bubbles: true })); });
    ck(T + 'several books have it too', await vis(p)); await tap(p, '#rkOn'); await cut(p, 'several books'); await shot(p, 'rk-multi'); await tap(p, '#saveBundle'); await p.waitForTimeout(1500);
    ck(T + 'one amount for all the books', (await rk(p)).includes('ev_q 5000 VND'), await rk(p));

    ck(T + 'Reconcile does not ask for that cash', await p.evaluate(() => !(reconExpected('ev_q')['Cash|VND']) && !(reconSplit('ev_q').before['Cash|VND'])), await p.evaluate(() => [reconExpected('ev_q'), reconSplit('ev_q').before]));
    await track(p); const v = await read(p); ck(T + 'Cash Tracker: with Rasika, from this event; nothing left at the event', /123462789.50/.test(v[R][1]) && /Quiet Event/.test(JSON.stringify(v[R][2])) && v['Quiet Event'].slice(0, 2).join() === '—,—', [v[R], v['Quiet Event']]);
    ck(T + 'no page errors', !p.errs.length, p.errs); await p.context().close();

    // Counted first, sold later: the later cash is with Rasika, the counted cash stays with the Cash person.
    await X.pay('lead', 'ev_z', 0.5); await X.count('ev_z', [['VND', 5000000.5, 5000000.5]]); await X.O({ action: 'donate', saleId: 'late1', location: 'ev_z', legs: [{ type: 'Cash', cur: 'VND', amt: 777 }], withRasika: true }, 'lead');
    p = await open('lead'); await p.evaluate(() => goTo('event', 'ev_z')); await p.waitForTimeout(600); await track(p); const w = await read(p);
    ck(T + 'after a count: nothing new to count, the counted cash stays put', w['Lotus Fair'].slice(0, 2).join() === '—,—' && /5000000.50/.test(w[CASH].join()) && await p.evaluate(() => !reconSplit('ev_z').late['Cash|VND']), [w['Lotus Fair'], w[CASH]]); await p.context().close();
    p = await open('tul'); await p.evaluate(() => goTo('event', 'ev_y')); await p.waitForTimeout(500); await p.evaluate(() => donationModal()); await p.waitForTimeout(300); ck(T + 'a Seller does not have it', !(await p.evaluate(() => !!document.querySelector('#rkBox')))); await p.context().close();
  }));
  await browser.close(); t.forEach(([n, ok]) => console.log((ok ? 'PASS ' : 'FAIL ') + n));
  const b = t.filter(x => !x[1]).length; console.log(b ? b + ' failed' : 'all ' + t.length + ' passed'); process.exitCode = b ? 1 : 0;
})().catch(e => { console.error('STOPPED', e); process.exit(1); });
