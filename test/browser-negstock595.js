/* Optional, needs Playwright + Chromium: node test/browser-negstock595.js
   b569 (Gita, 24 Dec 2026): from Reconcile, more books than "Current" can go; the person in charge is told of the extra
   sale. b595 (26 Dec): the extras show as negative stock, and the ordinary Delete of the wrong sale puts it right. Pressed through at iPhone, Android and desktop sizes, on the real server code. */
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
    const st0 = (await O({ action: 'getState' })).state, SA = st0.activeSeason, [B] = st0.books.map(b => b.id), nm = id => st0.books.find(b => b.id === id).name;
    await O({ action: 'createRegion', season: SA, regionId: 'rg_it', whLoc: 'wh_it', name: 'Italy', currencies: 'EUR,USD' });
    for (const [e, n] of [['ev_r', 'Rome'], ['ev_m', 'Milan'], ['ev_e', 'Turin']]) await O({ action: 'createEvent', season: SA, eventId: e, name: n, regionId: 'rg_it' });
    const sold = (id, e, name) => O({ action: 'sell', season: SA, saleId: id, location: e, bookId: B, name, legs: [{ type: 'Cash', cur: 'EUR', amt: 10 }], override: true });
    await O({ action: 'adjustStockBulk', season: SA, location: 'ev_r', items: [{ bookId: B, delta: 8 }], override: true }); await sold('ev_rb', 'ev_r', 'Asha'); await sold('ev_rb2', 'ev_r', 'Bala'); await sold('ev_rb3', 'ev_r', 'Chandra');
    await O({ action: 'adjustStockBulk', season: SA, location: 'ev_m', items: [{ bookId: B, delta: 6 }], override: true }); await sold('ev_mb', 'ev_m', 'Dhruva');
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
    const fill2 = async n => { await page.fill(`#modal .xf-in[data-book="${B}"]`, String(n)); await W(150); };
    const fill = (id, n) => page.fill(`#modal .rc-in[data-book="${id}"]`, String(n));
    await page.goto('http://app.test/index.html'); await W(1500); await page.evaluate(() => { RCFLOW_ON = false; });   // b605: the older Reconcile screens
    const press = sel => page.locator(sel).last().click(), fin = async () => { for (let i = 0; i < 4 && await page.locator('#rcNext').isVisible(); i++) { await page.click('#rcNext'); await W(120); } };
    const cell = b => page.evaluate(b => { const i = document.querySelector(`#modal .xf-in[data-book="${b}"]`), r = i.closest('.bulk-row'); const m = r.querySelector('.xf-more');
      return { cur: r.querySelector('.num').textContent, val: i.value, upd: r.querySelector('.num.next').textContent, more: m && !m.hidden ? m.textContent : '', go: !document.querySelector('#xfGo').disabled }; }, b);
    // Rome: 5 recorded, 7 counted, back to the warehouse.
    await page.evaluate(() => goTo('event', 'ev_r')); await W(400); await page.evaluate(() => reconModal('ev_r')); await W(200);
    ck('Reconcile’s count looks as before', !await page.locator('#ccAdd').count() && await page.locator('#modal .rc-in').count() === 1);
    await fill(B, 7); await W(400); await fin(); await page.click('#ccRet'); await W(700);
    await page.locator('#modal label:has-text("Books Are There Now")').first().click(); await W(200);
    let x = await cell(B); ck('Current 5, Transfer 7, Updated -2, “2 more than the app has” ' + JSON.stringify(x), x.cur === '5' && x.val === '7' && x.upd === '-2' && x.more === '2 more than the app has' && x.go);
    await page.locator(`#modal .xf-in[data-book="${B}"]`).scrollIntoViewIfNeeded(); ck('nothing runs off the screen', !await spill()); await shot('transfer');
    await fill2(5); x = await cell(B); ck('5 of them: no line, Updated 0 ' + JSON.stringify(x), !x.more && x.upd === '0' && x.go);
    await fill2(8); x = await cell(B); ck('more than was counted is still stopped ' + JSON.stringify(x), !x.go); await fill2(7);
    const send = async () => { for (let i = 0; i < 4 && await page.locator('#xfGo').count() && await page.locator('#xfGo').isVisible(); i++) { const no = page.locator('#modal label:visible:text-is("No"), #modal button:visible:text-is("No")').first(); if (await no.count()) await no.click(); await W(100); if (await page.locator('#xfGo').isEnabled()) await page.click('#xfGo'); await W(700); } };
    await send(); let s = await S(); ck('sent: 7 at the warehouse, -2 at the event, on the page at once ' + failed.join(' | '), qty(s, 'wh_it', B) === 7 && qty(s, 'ev_r', B) === -2 && await here('ev_r', B) === -2 && !failed.length);
    // The note, and the special delete from the bell.
    await page.evaluate(async () => { closeModal(); await pull(); const r = await post({ action: 'notices' }); NOTES.items = r.result.items; NOTES.at = Date.now(); bellModal(); bellBodyDraw(); document.querySelectorAll('.nt-grp').forEach(d => { d.open = true; }); }); await W(400);
    ck('the 🔔 says it, in her words', (await page.innerText('#ntBody')).includes(`Possible logging error for ${nm(B)}. Please investigate if 2 entries need to be deleted.`)); const btn = page.locator('#ntBody [data-act="rcextra"]');
    ck('no special button any more, nothing off the screen', !await btn.count() && !await spill()); await shot('bell');
    // The event's shelf, as cards and as a list; its report; the region's.
    const card = () => page.evaluate(b => { const c = document.querySelector(`#invGrid .book[data-id="${b}"]`); if (!c) return null; const q = c.querySelector('.qty-chip'), r = q.getBoundingClientRect(), k = c.getBoundingClientRect();
      return { q: q.textContent, red: q.classList.contains('zero'), sell: !c.querySelector('.sell-btn').disabled, fits: r.left >= k.left && r.right <= k.right + 1 && k.right <= innerWidth + 1 && q.scrollWidth <= q.clientWidth + 1 }; }, B);
    await page.evaluate(() => { closeModal(); goTo('event', 'ev_r'); }); await W(500); let c = await card(); ck('the event shows -2 in stock ' + JSON.stringify(c), c && c.q === '-2' && c.red && !c.sell && c.fits);
    await page.locator(`#invGrid .book[data-id="${B}"]`).scrollIntoViewIfNeeded(); await shot('shelf');
    await page.evaluate(() => document.body.classList.toggle('list-view')); await W(200); c = await card(); ck('the list view too ' + JSON.stringify(c), c && c.q === '-2' && c.fits); await shot('shelflist'); await page.evaluate(() => document.body.classList.toggle('list-view'));
    ck('Reconcile has the line, without the button', await page.evaluate(() => { reconModal('ev_r'); const m = document.querySelector('#modal'); return /2 extra/.test(m.innerText) && /2 entries need to be deleted/.test(m.innerText) && !m.querySelector('[data-act="rcextra"]'); }) && !await spill()); await shot('gap');
    await page.evaluate(() => { closeModal(); goTo('region', 'rg_it'); }); await W(500); ck('the region: 7 in its warehouse, 3 at events (Rome -2, Milan 5)', await page.evaluate(b => { const t = document.querySelector(`#invGrid .book[data-id="${b}"]`).innerText; return /At events: 3/.test(t); }, B)); await shot('region');
    // The ordinary Delete, pressed in the Sales Log.
    await page.evaluate(() => { goTo('event', 'ev_r'); }); await W(500);
    const del = async id => { await page.evaluate(id => { let b = document.querySelector(`[data-act="delsale"][data-id="${id}"]`); if (!b) { b = document.createElement('button'); b.dataset.act = 'delsale'; b.dataset.id = id; b.className = 'made'; document.querySelector('main').appendChild(b); } b.click(); }, id); const made = await page.locator('.made').count(); await W(60);
      const now = await page.evaluate(b => [invQty('ev_r', b), NOTES.items.filter(n => n.kind === 'extrasale').map(n => n.text).join()], B); await W(900); return { made, now }; };
    let d = await del('ev_rb'); s = await S(); ck('ordinary Delete: -1 at once, the note says one ' + JSON.stringify(d), !d.made && d.now[0] === -1 && /one entry needs/.test(d.now[1]) && qty(s, 'ev_r', B) === -1 && qty(s, 'wh_it', B) === 7 && !failed.length); c = await card(); ck('the shelf shows -1', c.q === '-1');
    d = await del('ev_rb2'); s = await S(); ck('the second: 0, the note gone at once, settled ' + JSON.stringify(d), d.now[0] === 0 && !d.now[1] && qty(s, 'ev_r', B) === 0 && !s.recon.some(r => r.kind === 'book' && r.status !== 'done') && !failed.length); c = await card(); ck('the shelf shows 0', c.q === '0');
    // Milan: Save without moving books keeps the count; nothing is added.
    await page.evaluate(() => { closeModal(); goTo('event', 'ev_m'); }); await W(400); await page.evaluate(() => reconModal('ev_m')); await W(200); await fill(B, 6); await W(400); await fin(); await page.click('#rcSave'); await W(900); s = await S();
    ck('Save without moving books is kept: still 5, 1 extra ' + failed.join(' | '), qty(s, 'ev_m', B) === 5 && await here('ev_m', B) === 5 && s.recon.some(r => r.location === 'ev_m' && r.kind === 'book' && r.counted - r.expected === 1) && s.recon.some(r => r.location === 'ev_m' && r.kind === 'count') && !failed.length);
    // The same through ＋ Multiple Destinations, and an ordinary transfer, which still stops at Current.
    await page.evaluate(() => closeModal()); await page.evaluate(() => reconModal('ev_m')); await W(200); await fill(B, 8); await W(400); await fin(); await page.click('#ccRet'); await W(600); await page.click('#xfMulti'); await W(600);
    await page.click('#modal [data-mdrm="1"]'); await W(500); await page.locator('#modal label:has-text("Books Are There Now")').first().click(); await W(200);
    x = await cell(B); ck('✕ on Destination 2 goes back to one, the count still filled in ' + JSON.stringify(x), x.cur === '5' && x.val === '8' && x.upd === '-3' && x.more === '3 more than the app has' && x.go);
    await page.click('#xfMulti'); await W(500); await page.locator('#modal .md-card .pp-in').nth(1).click(); await W(250); await page.locator('#modal .md-card .pp').nth(1).locator('.pp-row[data-loc="ev_e"]').click(); await W(500);
    const why = [], no = async () => { for (const n of await page.locator('#modal label:visible').filter({ hasText: /^\s*No\s*$/ }).all()) await n.click(); };
    for (const n of [5, 3, 0]) { await no(); await page.click('#mdNext'); await W(500); why.push(await page.evaluate(() => (document.querySelector('#modalErr') || {}).textContent)); if (!n) break;
      const now = page.locator('#modal label:visible:has-text("Books Are There Now")').first(); if (await now.count()) { await now.click(); await W(100); }
      const q = page.locator('#modal .md-tq:visible').first(); why.push(await q.getAttribute('max')); await q.fill(String(n)); await W(150); if (n === 5) { ck('＋ Multiple Destinations: nothing off the screen', !await spill()); await shot('multi'); } }
    await shot('multiend'); await page.click('#mdNext'); await W(1500);
    s = await S(); ck('＋ Multiple Destinations from Reconcile: all 8 go, 5 and 3, -3 left ' + JSON.stringify(why) + failed.join(' | '), qty(s, 'wh_it', B) === 12 && qty(s, 'ev_e', B) === 3 && qty(s, 'ev_m', B) === -3 && await here('ev_m', B) === -3 && !failed.length);
    await O({ action: 'adjustStockBulk', season: SA, location: 'ev_m', items: [{ bookId: B, delta: 9 }], override: true }); await page.evaluate(async () => { closeModal(); await pull(); });
    await page.evaluate(() => { closeModal(); RD = null; transferStockModal({ fromLoc: 'ev_m', toLoc: 'wh_it' }); }); await W(600); await page.locator('#modal label:has-text("Books Are There Now")').first().click(); await fill2(7); x = await cell(B);
    ck('an ordinary transfer still stops at Current ' + JSON.stringify(x), x.cur === '6' && !x.go && !x.more);
    await O({ action: 'closeCount', season: SA, location: 'ev_e', dest: 'ev_e', keep: true, counts: { [B]: 4 }, ids: {} }); await page.evaluate(async () => { closeModal(); await pull(); goTo('event', 'ev_e'); reconModal('ev_e'); }); await W(300);
    ck('an extra counted before b595 still has its button', await page.locator('#modal [data-act="rcextra"]').count() === 1);
    ck('no errors ' + errors.join(' | '), !errors.length); await page.close();
  }));
  await browser.close(); t.forEach(([n, ok]) => console.log((ok ? 'PASS ' : 'FAIL ') + n));
  const f = t.filter(x => !x[1]).length; console.log(f ? f + ' failed' : 'all ' + t.length + ' passed'); process.exitCode = f ? 1 : 0;
})().catch(e => { console.error('STOPPED', e); process.exit(1); });
