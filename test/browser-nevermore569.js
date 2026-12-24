/* Optional, needs Playwright + Chromium: node test/browser-nevermore569.js
   b569 (Gita, 24 Dec 2026): a title entered with a printing cost never has more copies than were entered. The Deliver windows
   offer it no "outside the system", another title keeps it; delivering, editing a sale to a place with none, and undoing a
   handed-over copy, pressed through at iPhone, Android and desktop sizes on the real server code. */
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
    const st0 = (await J({ action: 'getState' })).state, season = st0.activeSeason, [P, N] = st0.books.map(b => b.id);
    const O = async p => { const r = await J(Object.assign({ season }, p)); if (!r.ok) throw new Error(p.action + ': ' + r.error); return r; }, ck = (n, ok) => t.push([z.tag + ': ' + n, !!ok]);
    await O({ action: 'createRegion', regionId: 'rg_it', whLoc: 'wh_it', name: 'Italy', currencies: 'EUR,USD' });
    for (const [e, n] of [['ev_r', 'Rome'], ['ev_m', 'Milan'], ['ev_t', 'Turin']]) await O({ action: 'createEvent', eventId: e, name: n, regionId: 'rg_it' });
    await O({ action: 'expSave', id: 'Xprint01', kind: 'record', location: 'rg_it', date: '2026-10-29', desc: 'Printing', cur: 'USD', amt: 900, forEmail: '*general', bookLink: { k: 'print', src: 'm:Mprint1' } });
    await O({ action: 'adjustStockBulk', location: 'wh_it', items: [{ bookId: P, delta: 10 }], override: true, movePrefix: 'Mprint1' });
    await O({ action: 'adjustStockBulk', location: 'wh_it', items: [{ bookId: N, delta: 10 }], override: true });
    await O({ action: 'transferMulti', moves: [{ from: 'wh_it', to: 'ev_r', bookId: P, qty: 2 }] });
    const sell = (saleId, location, bookId, name, isPreorder) => O({ action: 'sell', saleId, location, bookId, name, isPreorder, legs: [{ type: 'Cash', cur: 'EUR', amt: 10 }], override: true });
    await sell('s_1', 'ev_r', P, 'Asha'); await sell('p_1', 'wh_it', P, 'Bala', true); await sell('p_2', 'wh_it', N, 'Chandra', true); await sell('s_2', 'wh_it', N, 'Devaki');
    const page = await browser.newPage({ viewport: { width: z.w, height: z.h }, hasTouch: z.w < 700, isMobile: z.w < 700 }), errors = [], refused = [];
    page.on('pageerror', e => errors.push(e.message)); page.on('dialog', d => d.accept());
    await page.addInitScript(() => localStorage.setItem('tbs_session', 'own'));
    await page.route('**/*', async route => {
      const url = route.request().url();
      if (url.includes('script.google.com')) { let q = {}; try { q = JSON.parse(route.request().postData() || '{}'); } catch (e) {} const r = await J(q); if (!r.ok) refused.push(q.action + ': ' + r.error); return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(r) }); }
      if (url.startsWith('http://app.test/')) { const rel = new URL(url).pathname.replace(/^\/+/, '') || 'index.html', f = path.join(ROOT, rel === 'config.js' ? 'test/config.test.js' : rel);
        if (fs.existsSync(f) && fs.statSync(f).isFile()) return route.fulfill({ status: 200, body: fs.readFileSync(f), contentType: f.endsWith('.html') ? 'text/html' : f.endsWith('.js') ? 'text/javascript' : undefined });
        return route.fulfill({ status: 404, body: '' }); }
      return route.fulfill({ status: 204, body: '' }); });
    const W = ms => page.waitForTimeout(ms), S = async () => (await O({ action: 'getState' })).state;
    const all = async b => { const s = await S(); return (s.inventory || []).filter(i => i.bookId === b).reduce((a, i) => a + i.qty, 0) + (s.sales || []).filter(x => x.bookId === b && x.type === 'SALE').length; };
    const spill = () => page.evaluate(() => [...document.querySelectorAll('#modal *')].filter(e => { const r = e.getBoundingClientRect(); return r.width && r.height && !e.closest('[hidden]') && (r.right > innerWidth + 1 || r.left < -1); }).length);
    const reach = sel => page.evaluate(sel => { const b = document.querySelector(sel), r = b.getBoundingClientRect(), e = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); return !b.disabled && r.bottom <= innerHeight && !!e && (e === b || b.contains(e)); }, sel);
    await page.goto('http://app.test/index.html'); await W(1500); await page.evaluate(() => goTo('region', 'rg_it')); await W(400);
    const text = () => page.innerText('#modal');
    // The other title: as before.
    await page.evaluate(() => deliverPickModal('p_2')); await W(300);
    ck('another title still has “from outside the system”', /outside the system/.test(await text()) && !await spill());
    if (SHOT) await page.screenshot({ path: `${SHOT}/never-other-${z.w}.png` });
    await page.evaluate(() => closeModal());
    // Gita, 24 Dec 1:06 PM: without a printing cost, nothing is held back.
    const move = (id, l) => page.evaluate(([id, l]) => commit({ action: 'editSale', saleId: id, location: l, legs: [{ type: 'Cash', cur: 'EUR', amt: 10 }] }, st => { st.sales.find(x => x.saleId === id).location = l; }, 'Saved'), [id, l]);
    await move('s_2', 'ev_t'); await W(1000);
    ck('another title: a sale can move to a place with none ' + refused.join(' | '), !refused.length && (await S()).sales.find(x => x.saleId === 's_2').location === 'ev_t');
    await page.evaluate(() => deliverPickModal('p_2')); await W(300); ck('its “outside the system” button can be pressed', await reach('#modal [data-out]')); await page.click('#modal [data-out]'); await W(900);
    ck('and it is delivered from outside ' + refused.join(' | '), !refused.length && (await S()).sales.find(x => x.saleId === 'p_2').type === 'SALE');
    // The printed one.
    await page.evaluate(() => deliverPickModal('p_1')); await W(300);
    ck('the printed title has no “from outside the system”, nothing off the screen', !/outside the system/i.test(await text()) && !await spill());
    ck('Deliver shows and can be pressed', await reach('#dvGo')); if (SHOT) await page.screenshot({ path: `${SHOT}/never-printed-${z.w}.png` });
    await page.click('#dvGo'); await W(900); let s = await S();
    ck('delivered: one copy off the warehouse, 10 in all ' + refused.join(' | '), s.inventory.find(i => i.location === 'wh_it' && i.bookId === P).qty === 7 && await all(P) === 10 && !refused.length);
    // A change the server refuses: said plainly, and the page shows the true counts again.
    const inv = () => page.evaluate(P => STATE.inventory.filter(i => i.bookId === P && i.qty).map(i => i.location + i.qty).sort().join(), P), before = await inv();
    await move('s_1', 'ev_m'); await W(1200);
    const said = await page.evaluate(() => document.body.innerText.includes('Nothing was changed.'));
    ck('a sale moved to a place with none is refused, and it says so: ' + refused.join(' | '), refused.length === 1 && /No copies of .* left at Milan/.test(refused[0]) && said); if (SHOT) await page.screenshot({ path: `${SHOT}/never-refused-${z.w}.png` });
    ck('the page is back to the true counts', await inv() === before && await page.evaluate(() => STATE.sales.find(x => x.saleId === 's_1').location) === 'ev_r' && await all(P) === 10);
    ck('no error in the page ' + errors.join(' | '), !errors.length); await page.close();
  }));
  await browser.close();
  t.forEach(([m, ok]) => console.log((ok ? 'PASS ' : 'FAIL ') + m)); const f = t.filter(x => !x[1]).length; console.log(f ? f + ' failed' : 'all ' + t.length + ' passed'); process.exitCode = f ? 1 : 0;
})().catch(e => { console.error('STOPPED', e); process.exit(1); });
