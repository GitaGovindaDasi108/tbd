/* Optional, needs Playwright + Chromium: node test/browser-reconparts748.js   (SHOT=dir keeps screenshots, ONLY=390 one size)
   b748 (Gita, 1 Jan 2027, 9:50 PM IST): the cash, the digital payments and the books are each reconciled on their own, in any order; a
   Global Seller named for Cash gets the cash page (it was empty), before the books are counted and while they wait for review. */
const { chromium } = (()=>{ try{ return require('playwright'); }catch(e){ return require(require('child_process').execSync('npm root -g').toString().trim()+'/playwright'); } })();
const fs = require('fs'), path = require('path'), ROOT = path.join(__dirname, '..'), SHOT = process.env.SHOT || '';
require('child_process').execFileSync(process.execPath, [path.join(ROOT, 'server', 'build.cjs')], { stdio: 'ignore' });
const SIZES = [{ tag: 'iPhone SE', w: 320, h: 568, touch: 1 }, { tag: 'Android', w: 360, h: 740, touch: 1 }, { tag: 'iPhone', w: 390, h: 844, touch: 1 }, { tag: 'desktop', w: 1280, h: 900 }].filter(z => !process.env.ONLY || z.w === Number(process.env.ONLY));
(async () => {
  const { DatabaseSync } = require('node:sqlite'), { makeServer } = await import(path.join(ROOT, 'server', 'src', 'core.js'));
  const browser = await chromium.launch(), t = [], ck = (n, ok, why) => t.push([n + (ok || why === undefined ? '' : ' ' + JSON.stringify(why)), !!ok]);
  for (const z of SIZES) { const T = z.tag + ': '; let page, step = '';
    try {
    const db = new DatabaseSync(':memory:'), exec = (s, ...p) => { const st = db.prepare(s); return /^\s*select/i.test(s) ? st.all(...p) : (st.run(...p), []); };
    const srv = makeServer({ exec, timeZone: 'UTC', fetchImpl: async () => { throw new Error('offline'); }, googleClientId: 'c', adminEmails: 'owner@example.com', practice: false });
    const as = async (w, p) => { exec('INSERT OR REPLACE INTO session (token, email, exp, made) VALUES (?, ?, ?, ?)', 'T-' + w, w + '@example.com', Date.now() + 864e5, Date.now());
      return JSON.parse(await srv.request({ postData: { contents: JSON.stringify(Object.assign({ s: 'T-' + w }, p)) } })); };
    const st0 = (await as('owner', { action: 'getState' })).state, SA = st0.activeSeason, B = st0.books[0].id, C = st0.books[1].id;
    const O = async (p, w) => { const r = await as(w || 'owner', Object.assign({ season: SA }, p)); if (!r.ok) throw new Error(p.action + ': ' + r.error); return r; };
    const S = async () => (await O({ action: 'getState' })).state;
    const holds = async loc => ((await S()).rcHolds || []).filter(r => r.status === 'held' && r.location === loc), pays = async loc => ((await S()).recon || []).filter(r => r.location === loc && r.kind === 'pay').map(r => [r.ptype, r.counted, r.status].join(' ')).sort();
    await O({ action: 'createRegion', regionId: 'rg_d', whLoc: 'wh_d', name: 'Surat', currencies: 'INR' });
    await O({ action: 'peopleAdd', email: 'inv@example.com', name: 'Shashi Prabhu', role: 'RI', placeId: 'rg_d' });
    await O({ action: 'peopleAdd', email: 'cash@example.com', name: 'Sri Kunda Lata', role: 'GS', placeId: '' });
    for (const [ev, n] of [['ev_a', 'Tex Story'], ['ev_b', 'Govardhana Mahotsav With A Long Name'], ['ev_c', 'Third']]) {
      await O({ action: 'createEvent', eventId: ev, name: n, regionId: 'rg_d' });
      await O({ action: 'adjustStockBulk', location: ev, items: [{ bookId: B, delta: 20 }, { bookId: C, delta: 7 }], override: true, movePrefix: 'M' + ev });
      await O({ action: 'sell', saleId: ev + '1', location: ev, bookId: B, legs: [{ type: 'Cash', cur: 'INR', amt: 12500000.5 }] });
      await O({ action: 'sell', saleId: ev + '2', location: ev, bookId: B, legs: [{ type: 'GPay', cur: 'INR', amt: 98750000 }] }); }
    // The region's Pre-Settings, as in Surat: Gita in charge and for digital payments, Sri Kunda for cash.
    await O({ action: 'reconOwner', location: 'wh_d', email: 'owner@example.com', name: 'Gita Govinda Dasi' });
    await O({ action: 'reconOwner', location: 'wh_d', part: 'cash', email: 'cash@example.com', name: 'Sri Kunda Lata' });
    await O({ action: 'reconOwner', location: 'wh_d', part: 'digital', email: 'owner@example.com', name: 'Gita Govinda Dasi' });
    const open = async (w, ev) => { step = 'open ' + w; if (page) { ck(T + 'no page errors', !page.errs.length, page.errs); await page.context().close(); }
      const ctx = await browser.newContext({ viewport: { width: z.w, height: z.h }, hasTouch: !!z.touch, isMobile: !!z.touch, deviceScaleFactor: SHOT ? 2 : 1 }), p = await ctx.newPage(); p.setDefaultTimeout(8000); p.errs = [];
      p.on('pageerror', e => p.errs.push(e.message)); p.on('dialog', d => d.accept()); await as(w, { action: 'me' });
      await p.addInitScript(s => localStorage.setItem('tbs_session', s), 'T-' + w);
      await p.route('**/*', async route => { const u = route.request().url();
        if (u.startsWith('http://api.test/')) return route.fulfill({ status: 200, contentType: 'application/json', body: await srv.request({ postData: { contents: route.request().postData() || '{}' } }) });
        if (u.startsWith('http://app.test/')) { const rel = new URL(u).pathname.slice(1) || 'index.html';
          if (rel === 'config.js') return route.fulfill({ status: 200, contentType: 'text/javascript', body: `window.TBS_CONFIG = { APPS_SCRIPT_URL: 'http://api.test/', GOOGLE_CLIENT_ID: 'c', POLL_SECONDS: 3600, LIVE_URL: '', PRACTICE_URL: '' };` });
          const f = path.join(ROOT, rel); if (fs.existsSync(f) && fs.statSync(f).isFile()) return route.fulfill({ status: 200, body: fs.readFileSync(f), contentType: f.endsWith('.html') ? 'text/html' : 'text/javascript' }); }
        return route.fulfill({ status: 204, body: '' }); });
      await p.goto('http://app.test/index.html'); await p.waitForFunction(() => typeof ME !== 'undefined' && ME && STATE && STATE.events && !STATE.loading, null, { timeout: 20000 }); await p.waitForTimeout(500);
      page = p; await p.evaluate(ev => { closeModal(); goTo('event', ev); }, ev); await p.waitForTimeout(500); };
    const tap = async s => { step = 'tap ' + s; const l = typeof s === 'string' ? page.locator(s).first() : s; await l.scrollIntoViewIfNeeded(); await (z.touch ? l.tap() : l.click()); await page.waitForTimeout(450); };
    const text = s => page.evaluate(s => ((document.querySelector(s) || {}).innerText || '').replace(/\s+/g, ' '), s), vis = s => page.locator(s).first().isVisible(), shut = () => page.evaluate(() => closeModal());
    const fits = async n => { const bad = await page.evaluate(() => [...document.querySelectorAll('#modal *, #reconBar *')].filter(e => { const r = e.getBoundingClientRect(); if (!r.width || !e.offsetParent) return false;
        let q = e.parentElement; while (q && q !== document.body) { if (/auto|scroll/.test(getComputedStyle(q).overflowX) && !q.matches('.m-body')) return false; q = q.parentElement; }
        return r.right > document.documentElement.clientWidth + 1 || r.left < -1; }).map(e => e.tagName + '.' + e.className + ':' + e.innerText.slice(0, 30)).slice(0, 4));
      ck(T + n + ': nothing bleeds', !bad.length, bad); if (SHOT) await page.screenshot({ path: `${SHOT}/rp-${n.replace(/\W+/g, '-')}-${z.w}.png` }); };
    const HEAD = '#invHeading .tl-recon', BAR = '#reconBar', part = p => `#modal [data-rcpart="${p}"]`, pin = k => page.locator(`#modal .rc-pin[data-t="${k}"]`), xin = id => page.locator(`#xfBody .xf-in[data-book="${id}"]`);
    const holdBooks = ev => O({ action: 'rcHold', id: 'rh' + ev, location: ev, acts: [{ action: 'closeCount', location: ev, dest: ev, counts: { [B]: 18, [C]: 7 }, ids: {}, keep: true }], sum: { books: [['Eastern', 18, 18], ['Govardhana', 7, 7]], money: [], part: 'books' } }, 'inv');

    // 1. Sri Kunda (Global Seller, named for Cash) before any book is counted
    await open('cash', 'ev_a'); await tap(HEAD); let m = await text('#modal');
    ck(T + 'cash person: the cash page opens, with nothing of the books or GPay', await pin('Cash').isVisible() && !(await pin('GPay').count()) && !(await page.locator('#modal .xf-in').count()), m); await fits('cash person');
    ck(T + 'cash person: Records has all the cash taken here, by anyone', /12,500,000\.50?/.test(m), m);
    { const s = (await as('cash', { action: 'getState', season: SA })).state, x = JSON.stringify(s.rcRec || {}); ck(T + 'cash person: is sent no one else\u2019s sales, and no digital amounts', !(s.sales || []).length && !/GPay|98750000/.test(x) && Object.keys(s.rcRec).length === 4, x.slice(0, 200)); }
    await pin('Cash').fill('12500000.5'); await tap('#rcSave'); await page.waitForTimeout(600); let H = await holds('ev_a');
    ck(T + 'cash person: the cash is sent to Gita with the books not counted', H.length === 1 && H[0].sum.part === 'cash' && H[0].sum.money[0][3] === 12500000.5 && H[0].sum.money[0][2] === 12500000.5, H.map(h => h.sum));
    ck(T + 'cash person: then View and Edit only, no Reconcile', !(await vis(HEAD)) && await vis(BAR + ' [data-act="rcreview"]') && await vis(BAR + ' [data-act="rcholdedit"]') && !(await vis(BAR + ' [data-act="reconcile"]')), await text(BAR));

    // 2. Gita, with the cash and then the books waiting: her digital payments, without passing either
    await holdBooks('ev_a'); await open('owner', 'ev_a');
    ck(T + 'Gita: Reconcile is there while the books and cash wait', await vis(HEAD) && await vis(BAR + ' [data-act="reconcile"]'), await text(BAR)); await fits('bar with two waiting'); await tap(HEAD); m = await text('#modal');
    ck(T + 'Gita: books and cash say waiting, digital can be done', (m.match(/Waiting for review/g) || []).length === 2 && await vis(part('digital')) && !(await page.locator(part('books') + ',' + part('cash') + ',' + part('all')).count()), m); await fits('parts with two waiting');
    await tap(part('digital')); ck(T + 'Gita: the digital page has GPay and no cash', await pin('GPay').isVisible() && !(await pin('Cash').count())); await fits('digital page');
    await pin('GPay').fill('98750000'); await tap('#rcSave'); await page.waitForTimeout(600);
    ck(T + 'Gita: digital payments saved, both others still waiting', (await pays('ev_a')).join() === 'GPay 98750000 done' && (await holds('ev_a')).length === 2, await pays('ev_a'));
    ck(T + 'Gita: nothing left of hers, so only Review', !(await vis(HEAD)) && await vis(BAR + ' [data-act="rcreview"]') && !(await vis(BAR + ' [data-act="reconcile"]')), await text(BAR));
    await tap(BAR + ' [data-act="rcreview"]'); m = await text('#modal'); ck(T + 'Gita: the review has both and no "Not sent yet"', /Cash · sent by/.test(m) && /Books · sent by/.test(m) && !/Not sent yet/.test(m), m);
    await tap('#rhPass'); await page.waitForTimeout(1200); ck(T + 'Gita: passed, every part counted', (await pays('ev_a')).length === 2 && !(await holds('ev_a')).length && /Reconciled/.test(await text(BAR)), [await pays('ev_a'), await text(BAR)]);

    // 3. Gita at an event where nothing is done: digital, then cash, then the books, each alone
    await open('owner', 'ev_b'); await tap(HEAD); m = await text('#modal');
    ck(T + 'parts: Books, Cash, Digital Payments and All Together', await vis(part('books')) && await vis(part('cash')) && await vis(part('digital')) && await vis(part('all')) && /Sri Kunda Lata is in charge/.test(m), m); await fits('parts');
    await tap(part('digital')); await pin('GPay').fill('98740000'); await tap('#rcSave'); await page.waitForTimeout(500);
    ck(T + 'digital first: saved alone, the difference shown, still to do', (await pays('ev_b')).join() === 'GPay 98740000 open' && await vis(BAR + ' [data-act="reconcile"]'), [await pays('ev_b'), await text(BAR)]);
    await tap(HEAD); ck(T + 'digital shows as counted', /Digital Payments View ✓ Counted/.test(await text('#modal')), await text('#modal')); await fits('parts after digital');
    await tap(part('cash')); await pin('Cash').fill('12500000.5'); await tap('#rcSave'); await page.waitForTimeout(500);
    ck(T + 'cash second: the digital count is untouched', (await pays('ev_b')).join() === 'Cash 12500000.5 done,GPay 98740000 open', await pays('ev_b'));
    await tap(HEAD); await tap(part('books')); await tap('#xfRcWh'); await xin(B).fill('18'); await xin(C).fill('7'); await tap('#xfGo'); await page.evaluate(() => { const i = document.querySelector('#xfWrap [data-k="carrier"]'); if (i) { i.value = 'Narada Muni'; i.dispatchEvent(new Event('input', { bubbles: true })); } });
    await tap('#xfGo'); m = await text('#modal'); ck(T + 'books: the last page says Submit, no money page', /Submit/.test(m) && !/for Review/.test(m) && !(await page.locator('#modal .rc-pin').count()), m); await fits('books confirm');
    await tap(page.locator('#modal button:visible', { hasText: /^Submit$/ }).first()); await page.waitForTimeout(900); await shut();
    let st = await S(); ck(T + 'books last: counted and sent, the money untouched', st.recon.some(r => r.location === 'ev_b' && r.kind === 'count') && (st.inventory || []).filter(x => x.location === 'ev_b').every(x => !x.qty) && (await pays('ev_b')).length === 2, await pays('ev_b'));

    // 4. Save and Exit of All Together outlives one part done alone; closing a part forgets it
    await open('owner', 'ev_c'); await tap(HEAD); await tap(part('all')); await tap('#xfRcWh'); await xin(B).fill('18'); await tap(page.locator('#modal button:visible', { hasText: 'Save and Exit' }).first()); await page.waitForTimeout(500);
    await tap(HEAD); ck(T + 'All Together says it is saved', /not submitted yet/.test(await text('#modal')) && /Continue/.test(await text('#modal')), await text('#modal'));
    await tap(part('digital')); await pin('GPay').fill('98750000'); await tap('#rcSave'); await page.waitForTimeout(600); st = await S();
    ck(T + 'the saved one is still there, here and on the server', (st.rcDrafts || []).some(d => d.location === 'ev_c') && /saved, not finished/.test(await text(BAR)), await text(BAR));
    await tap(HEAD); await tap(part('all')); ck(T + 'Continue opens it as it was', await xin(B).inputValue() === '18'); await shut();
    ck(T + 'nothing stays chosen after closing', await page.evaluate(() => RC_ONLY === null));

    // 5. The inventory person goes straight to the books, as before
    await open('inv', 'ev_c'); await tap(HEAD); ck(T + 'inventory: straight to the books, no money', !(await page.locator('#modal [data-rcpart], #modal .rc-pin').count()) && await page.locator('#xfRcWh').count() > 0, await text('#modal'));
    ck(T + 'no page errors', !page.errs.length, page.errs);
    } catch (e) { ck(T + 'STOPPED at ' + step, false, e.message.slice(0, 300)); if (SHOT && page) await page.screenshot({ path: `${SHOT}/rp-stop-${z.w}.png` }).catch(() => {}); }
    if (page) await page.context().close(); }
  await browser.close();
  t.forEach(([n, ok]) => console.log((ok ? 'PASS ' : 'FAIL ') + n)); const bad = t.filter(x => !x[1]).length;
  console.log(bad ? `\n${bad} of ${t.length} failed` : `\nAll ${t.length} passed`); process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
