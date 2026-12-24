/* Optional, needs Playwright + Chromium: node test/browser-reconextra569.js
   b569 (Gita, 24 Dec 2026: "Add missing titles only" and the note about an extra sale): Reconcile at an event, pressed
   through on iPhone, Android and desktop sizes: ＋ Add a title, count, Save or transfer, the note in the 🔔, the sale
   deleted. The page talks to the real server code (live). */
const { chromium } = (()=>{ try{ return require('playwright'); }catch(e){ return require(require('child_process').execSync('npm root -g').toString().trim()+'/playwright'); } })();
const fs = require('fs'), path = require('path'), ROOT = path.join(__dirname, '..'), SHOT = process.env.SHOT || '';
require('child_process').execFileSync(process.execPath, [path.join(ROOT, 'server', 'build.cjs')], { stdio: 'ignore' });
(async () => {
  const { DatabaseSync } = require('node:sqlite'), { makeServer } = await import(path.join(ROOT, 'server', 'src', 'core.js'));
  const browser = await chromium.launch(), t = [];
  await Promise.all([{ tag: 'iPhone', w: 390, h: 844 }, { tag: 'Android', w: 360, h: 740 }, { tag: 'desktop', w: 1280, h: 900 }].map(async z => {
    const db = new DatabaseSync(':memory:'), sql = (s, ...p) => { const st = db.prepare(s); return /^\s*select/i.test(s) ? st.all(...p) : (st.run(...p), []); };
    const srv = makeServer({ exec: sql, timeZone: 'UTC', fetchImpl: async () => { throw new Error('offline'); }, googleClientId: 'c', adminEmails: 'owner@example.com' });
    sql('INSERT INTO session (token, email, exp, made) VALUES (?, ?, ?, ?)', 'own', 'owner@example.com', Date.now() + 864e5, Date.now());
    const J = async p => JSON.parse(await srv.request({ postData: { contents: JSON.stringify(Object.assign({}, p, { s: 'own' })) } }));
    const O = async p => { const r = await J(p); if (!r.ok) throw new Error(p.action + ': ' + r.error); return r; }, ck = (n, ok) => t.push([z.tag + ': ' + n, !!ok]);
    const st0 = (await O({ action: 'getState' })).state, SA = st0.activeSeason, [B, C, D] = st0.books.map(b => b.id), nm = id => st0.books.find(b => b.id === id).name;
    await O({ action: 'createRegion', season: SA, regionId: 'rg_it', whLoc: 'wh_it', name: 'Italy', currencies: 'EUR,USD' });
    for (const [e, n] of [['ev_r', 'Rome'], ['ev_m', 'Milan'], ['ev_e', 'Turin']]) await O({ action: 'createEvent', season: SA, eventId: e, name: n, regionId: 'rg_it' });
    for (const e of ['ev_r', 'ev_m']) { await O({ action: 'adjustStockBulk', season: SA, location: e, items: [{ bookId: B, delta: 6 }, { bookId: C, delta: 1 }], override: true });
      await O({ action: 'sell', season: SA, saleId: e + 'b', location: e, bookId: B, legs: [{ type: 'Cash', cur: 'EUR', amt: 10 }], override: true }); await O({ action: 'sell', season: SA, saleId: e + 'c', location: e, bookId: C, legs: [{ type: 'Cash', cur: 'EUR', amt: 10 }], override: true }); }
    await O({ action: 'reconOwner', season: SA, location: 'wh_it', email: 'owner@example.com', name: 'Gita' });
    const page = await browser.newPage({ viewport: { width: z.w, height: z.h }, hasTouch: z.w < 700, isMobile: z.w < 700 }), errors = [], failed = [], asked = [];
    page.on('pageerror', e => errors.push(e.message)); page.on('dialog', d => { asked.push(d.message()); d.accept(); });
    await page.addInitScript(() => localStorage.setItem('tbs_session', 'own'));
    await page.route('**/*', async route => {
      const url = route.request().url();
      if (url.includes('script.google.com')) { let q = {}; try { q = JSON.parse(route.request().postData() || '{}'); } catch (e) {} const r = await J(q); if (!r.ok && /closeCount|transfer|deleteSale|recon|sendShip/i.test(q.action)) failed.push(q.action + ': ' + r.error); return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(r) }); }
      if (url.startsWith('http://app.test/')) { const rel = new URL(url).pathname.replace(/^\/+/, '') || 'index.html', f = path.join(ROOT, rel === 'config.js' ? 'test/config.test.js' : rel);
        if (fs.existsSync(f) && fs.statSync(f).isFile()) return route.fulfill({ status: 200, body: fs.readFileSync(f), contentType: f.endsWith('.html') ? 'text/html' : f.endsWith('.js') ? 'text/javascript' : undefined });
        return route.fulfill({ status: 404, body: '' }); }
      return route.fulfill({ status: 204, body: '' }); });
    const S = async () => (await O({ action: 'getState', season: SA })).state, qty = (s, l, b) => ((s.inventory || []).find(i => i.location === l && i.bookId === b) || {}).qty || 0;
    const here = (l, b) => page.evaluate(([l, b]) => invQty(l, b), [l, b]), W = ms => page.waitForTimeout(ms);
    const spill = () => page.evaluate(() => [...document.querySelectorAll('#modal *')].filter(e => { const r = e.getBoundingClientRect(); return r.width && r.height && !e.closest('[hidden]') && (r.right > innerWidth + 1 || r.left < -1); }).length);
    const shot = async n => { if (SHOT) await page.screenshot({ path: `${SHOT}/extra-${n}-${z.w}.png` }); };
    const add = async (q, id) => { await page.click('#ccAdd .pp-in'); await W(150); await page.fill('.pp-in:focus', q); await W(150); await page.locator(`.pp-list [data-v="${id}"]:visible`).click(); await W(250); };
    const fill = (id, n) => page.fill(`#modal .rc-in[data-book="${id}"]`, String(n));
    await page.goto('http://app.test/index.html'); await W(1500);
    await page.evaluate(() => goTo('event', 'ev_r')); await W(400); await page.evaluate(() => reconModal('ev_r')); await W(200);
    ck('only the title the app has is listed, with ＋ Add a title', await page.locator('#modal .rc-in').count() === 1 && await page.locator('#ccAdd').isVisible());
    await fill(B, 7); await add(nm(C), C);
    ck('the added title is on the count, records 0, what was typed is kept', await page.locator(`#modal .rc-in[data-book="${C}"]`).isVisible() && await page.inputValue(`#modal .rc-in[data-book="${B}"]`) === '7' && await page.getAttribute(`#modal .rc-in[data-book="${C}"]`, 'data-exp') === '0');
    await add(nm(D), D); ck('a second one too', await page.locator('#modal .rc-in').count() === 3);
    await page.click(`[data-rcoff="${D}"]`); await W(250); ck('✕ takes it off again', await page.locator('#modal .rc-in').count() === 2 && await page.inputValue(`#modal .rc-in[data-book="${B}"]`) === '7');
    await page.evaluate(() => document.querySelector('#ccAdd').scrollIntoView({ block: 'center' })); ck('nothing runs off the screen', !await spill()); await fill(C, 2); await W(500); await shot('count');
    for (let i = 0; i < 4 && await page.locator('#rcNext').isVisible(); i++) { await page.click('#rcNext'); await W(120); }
    await page.click('#rcSave'); await W(1200);
    let s = await S(); ck('Save: 7 and 2 on the shelf, on the page and the server ' + failed.join(' | '), qty(s, 'ev_r', B) === 7 && qty(s, 'ev_r', C) === 2 && await here('ev_r', B) === 7 && await here('ev_r', C) === 2 && !failed.length);
    ck('the event says 2 extra on top', /2 extra/.test(await page.evaluate(() => (document.querySelector('#reconBar') || {}).innerText || '')));
    await page.evaluate(() => reconModal('ev_r')); await W(250); ck('Reconcile says a sale needs deleting, with Mark sorted', /extra sales? w(as|ere) logged/.test(await page.innerText('#modal')) && await page.locator('[data-rcsort]').count() === 2 && !await spill());
    await page.locator('[data-rcsort]').first().scrollIntoViewIfNeeded(); await shot('gap'); await page.click('#rcCancel'); await W(150);
    await page.evaluate(async () => { const r = await post({ action: 'notices' }); NOTES.items = r.result.items; NOTES.at = Date.now(); bellModal(); bellBodyDraw(); }); await W(400);
    const bell = await page.evaluate(() => document.body.innerText + [...document.querySelectorAll('.nt-li')].map(x => x.textContent).join()); ck('the 🔔 has the note', /extra sales? of/.test(bell) && /Extra sales? (of|to delete)/i.test(bell));
    await page.evaluate(() => { document.querySelectorAll('.nt-grp').forEach(d => { if (/Extra sale/.test(d.textContent)) { d.open = true; d.scrollIntoView({ block: 'center' }); } }); }); await W(150); await shot('bell');
    await page.evaluate(() => { closeModal(); goTo('event', 'ev_r'); }); await W(500); asked.length = 0;
    await page.evaluate(() => { const b = document.createElement('button'); b.dataset.act = 'delsale'; b.dataset.id = 'ev_rb'; b.id = 'tdel'; document.querySelector('main').appendChild(b); b.click(); b.remove(); }); await W(100);
    const now = await here('ev_r', B); await W(1000); s = await S();
    ck('deleting the extra sale: still 7 at once and after, never 8 (“' + asked.join() + '”)', now === 7 && qty(s, 'ev_r', B) === 7 && await here('ev_r', B) === 7 && !s.sales.some(x => x.saleId === 'ev_rb') && /already counted/.test(asked.join()));
    // Through a transfer: the extras go too.
    await page.evaluate(() => goTo('event', 'ev_m')); await W(400); await page.evaluate(() => reconModal('ev_m')); await W(200);
    await add(nm(C), C); await fill(B, 7); await fill(C, 1);
    for (let i = 0; i < 4 && await page.locator('#rcNext').isVisible(); i++) { await page.click('#rcNext'); await W(120); }
    await page.click('#ccRet'); await W(700);
    const x = await page.evaluate(() => ({ v: [...document.querySelectorAll('#modal .xf-in')].map(i => i.dataset.book + '=' + i.value).filter(v => !/=$/.test(v)), warn: /More than there is/.test(document.querySelector('#modal').innerText), err: document.querySelector('#modalErr').textContent }));
    ck('Return to Warehouse: all counted books filled in, extras too ' + JSON.stringify(x), x.v.includes(B + '=7') && x.v.includes(C + '=1') && !x.warn); await shot('transfer');
    const im = page.locator('#modal label:has-text("Books Are There Now")').first(); if (await im.count()) await im.click(); await W(200);
    for (let i = 0; i < 4 && await page.locator('#xfGo').count() && await page.locator('#xfGo').isVisible(); i++) { const no = page.locator('#modal label:visible:text-is("No"), #modal button:visible:text-is("No")').first(); if (await no.count()) await no.click(); await W(100); if (await page.locator('#xfGo').isEnabled()) await page.click('#xfGo'); await W(700); }
    s = await S(); ck('sent: 7 and 1 at the warehouse, none left behind ' + failed.join(' | ') + await page.evaluate(() => (document.querySelector('#overlay.show #modalErr') || {}).textContent || ''), qty(s, 'wh_it', B) === 7 && qty(s, 'wh_it', C) === 1 && !qty(s, 'ev_m', B) && !qty(s, 'ev_m', C) && !failed.length);
    // An event the app has no books at.
    await page.evaluate(() => { closeModal(); goTo('event', 'ev_e'); }); await W(400); await page.evaluate(() => reconModal('ev_e')); await W(200);
    ck('an event with no books at all can still add a title', await page.locator('#ccAdd').isVisible()); await add(nm(D), D); await fill(D, 3);
    for (let i = 0; i < 4 && await page.locator('#rcNext').isVisible(); i++) { await page.click('#rcNext'); await W(120); }
    await page.click('#rcSave'); await W(1000); s = await S(); ck('and save it: 3', qty(s, 'ev_e', D) === 3 && !failed.length);
    ck('no errors ' + errors.join(' | '), !errors.length); await page.close();
  }));
  await browser.close(); t.forEach(([n, ok]) => console.log((ok ? 'PASS ' : 'FAIL ') + n));
  const f = t.filter(x => !x[1]).length; console.log(f ? f + ' failed' : 'all ' + t.length + ' passed'); process.exitCode = f ? 1 : 0;
})().catch(e => { console.error('STOPPED', e); process.exit(1); });
