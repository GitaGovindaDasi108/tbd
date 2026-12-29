/* Optional, needs Playwright + Chromium: node test/browser-farsend683.js   (SHOT=dir for pictures; LIVE=1: the live app has none of it)
   b683: in Transfer Stock a Regional Lead picks any region or event of any season, by name only. */
const { chromium } = (()=>{ try{ return require('playwright'); }catch(e){ return require(require('child_process').execSync('npm root -g').toString().trim()+'/playwright'); } })();
const fs = require('fs'), path = require('path'), ROOT = path.join(__dirname, '..'), SHOT = process.env.SHOT || '', PRACTICE = !process.env.LIVE;
require('child_process').execFileSync(process.execPath, [path.join(ROOT, 'server', 'build.cjs')], { stdio: 'ignore' });
(async () => {
  const { DatabaseSync } = require('node:sqlite'), t = [], ck = (n, ok) => t.push([n, !!ok]);
  const { makeServer } = await import(path.join(ROOT, 'server', 'src', 'core.js'));
  const browser = await chromium.launch();
  await Promise.all([{ tag: 'iPhone', w: 390, h: 844, touch: 1 }, { tag: 'Android', w: 360, h: 740, touch: 1 }, { tag: 'desktop', w: 1400, h: 900 }].map(async z => {
    const db = new DatabaseSync(':memory:'), sql = (s, ...p) => { const st = db.prepare(s); return /^\s*select/i.test(s) ? st.all(...p) : (st.run(...p), []); };
    const srv = makeServer({ exec: sql, timeZone: 'UTC', fetchImpl: async () => { throw new Error('offline'); }, googleClientId: 'c', adminEmails: 'owner@example.com', practice: PRACTICE });
    for (const w of ['owner', 'rl']) sql('INSERT INTO session (token, email, exp, made) VALUES (?, ?, ?, ?)', w, w + '@example.com', Date.now() + 864e5, Date.now());
    const as = async (w, p) => srv.request({ postData: { contents: JSON.stringify(Object.assign({}, p, { s: w })) } });
    const O = async p => { const r = JSON.parse(await as('owner', p)); if (!r.ok) throw new Error(p.action + ': ' + r.error); return r; };
    const SA = (await O({ action: 'getState' })).state.activeSeason;
    await O({ action: 'saveSeason', name: "Book Tour '27" }); const SB = (await O({ action: 'getState', season: SA })).state.seasons.find(x => /Book Tour/.test(x.name)).seasonId;
    for (const [s, id, n] of [[SA, 'vr', 'Vrindavana'], [SA, 'ma', 'Mayapur'], [SB, 'de', 'Delhi'], [SB, 'mu', 'Mumbai']]) await O({ action: 'createRegion', season: s, regionId: 'rg_' + id, whLoc: 'wh_' + id, name: n, currencies: 'INR' });
    await O({ action: 'createEvent', season: SA, eventId: 'ev_v', name: 'Holi', regionId: 'rg_vr' });
    await O({ action: 'createEvent', season: SB, eventId: 'ev_d', name: 'International Trade Fair and Book Exhibition Pragati Maidan', regionId: 'rg_de' });
    await O({ action: 'saveHolder', season: SB, newHolderId: 'hd_mumb1', regionId: 'rg_mu', name: 'Narottam Prabhu' });
    for (const [s, l, q] of [[SA, 'wh_vr', 50], [SB, 'wh_de', 777], [SA, 'wh_ma', 778]]) await O({ action: 'setStockBulk', season: s, location: l, items: [{ bookId: 'sr_en', qty: q }], override: true });
    await O({ action: 'peopleAdd', email: 'rl@example.com', name: 'Lead', role: 'RL', placeId: 'rg_vr' });
    const stockOf = async (s, l) => ((await O({ action: 'getState', season: s })).state.inventory.find(i => i.location === l && i.bookId === 'sr_en') || {}).qty || 0;
    const ctx = await browser.newContext({ viewport: { width: z.w, height: z.h }, hasTouch: !!z.touch, isMobile: !!z.touch }), page = await ctx.newPage(), errors = [], bodies = [];
    page.on('pageerror', e => errors.push(e.message)); page.on('dialog', d => d.accept());
    await page.addInitScript(k => { localStorage.setItem('practice:tbs_session', k); localStorage.setItem('tbs_session', k);
      const set = Storage.prototype.setItem; Storage.prototype.setItem = function (key, v) { if (/tbs_me$/.test(key)) { try { const o = JSON.parse(v); if (o) { delete o.trainee; v = JSON.stringify(o); } } catch (e) {} } return set.call(this, key, v); }; }, 'rl');
    await page.route('**/*', async route => { const url = route.request().url();
      if (url.endsWith('/config.js')) return route.fulfill({ status: 200, contentType: 'text/javascript', body: fs.readFileSync(path.join(__dirname, 'config.test.js'), 'utf8').replace('CLASSIC_ADMIN: true', 'CLASSIC_ADMIN: false, GOOGLE_CLIENT_ID: "c", PRACTICE_URL: "https://script.google.com/macros/s/TEST/exec"') });
      if (url.includes('script.google.com')) { let q = {}; try { q = JSON.parse(route.request().postData() || '{}'); } catch (e) {} const b = await as('rl', q); bodies.push(b); return route.fulfill({ status: 200, contentType: 'application/json', headers: { 'Access-Control-Allow-Origin': '*' }, body: b }); }
      if (url.startsWith('http://app.test/')) { const f = path.join(ROOT, new URL(url).pathname.replace(/^\/+/, '') || 'index.html'); if (fs.existsSync(f) && fs.statSync(f).isFile()) return route.fulfill({ status: 200, body: fs.readFileSync(f), contentType: f.endsWith('.html') ? 'text/html' : f.endsWith('.js') ? 'text/javascript' : undefined }); return route.fulfill({ status: 404, body: '' }); }
      return route.fulfill({ status: 204, body: '' }); });
    await page.goto('http://app.test/index.html' + (PRACTICE ? '?practice' : '')); await page.waitForFunction(() => typeof STATE !== 'undefined' && STATE && STATE.events && ME, null, { timeout: 30000 }); await page.waitForTimeout(1200);
    const shot = async n => { if (SHOT) await page.screenshot({ path: `${SHOT}/b683-${z.tag}-${n}.png` }); };
    const fits = () => page.evaluate(() => { const m = document.querySelector('#modal'), b = m.querySelector('.m-body') || m; return [m, b].every(x => x.scrollWidth <= x.clientWidth + 1) && document.documentElement.scrollWidth <= innerWidth + 1; });
    const click = q => z.touch ? page.locator(q).first().tap() : page.locator(q).first().click();
    const open = async () => { await page.evaluate(() => { goTo('region', 'rg_vr'); transferStockModal({ fromLoc: 'wh_vr' }); }); await page.waitForTimeout(500); };
    const pick = async (q, loc) => { await click('#xfTo .pp-in'); await page.fill('#xfTo .pp-in', q); await page.waitForTimeout(150); await click(`#xfTo .pp-row[data-loc="${loc}"]`); await page.waitForTimeout(300); };
    await open(); await click('#xfTo .pp-in'); await page.waitForTimeout(200);
    const list = await page.evaluate(() => [...document.querySelectorAll('#xfTo .pp-list > *')].map(x => x.textContent.trim()));
    if (!PRACTICE) { ck(`${z.tag}: live lists only their own region ${JSON.stringify(list)}`, !/Delhi|Mayapur|Mumbai/.test(list.join())); await ctx.close(); return; }
    ck(`${z.tag}: own places first, then the other regions and seasons ${JSON.stringify(list)}`, /Holi/.test(list[1]) && /Mayapur/.test(list.join()) && /Book Tour/.test(list.join()) && /Delhi/.test(list.join()) && /Trade Fair/.test(list.join()) && !/Global/.test(list.join()));
    ck(`${z.tag}: the list fits`, await fits()); await shot('list');
    ck(`${z.tag}: Transfer From has only their own`, await page.evaluate(() => { document.querySelector('#xfFrom .pp-in').focus(); const ok = !/Delhi|Mayapur|Mumbai/.test(document.querySelector('#xfFrom .pp-list').textContent); document.querySelector('#xfFrom .pp-in').blur(); return ok; })); await page.waitForTimeout(400);
    await pick('Mumbai', 'wh_mu'); ck(`${z.tag}: a region that keeps its books in sub-warehouses says so`, await page.evaluate(() => /sub-warehouses/.test((document.querySelector('.pp-err') || {}).textContent || '')));
    // At once, to an event of another season.
    await pick('Trade', 'ev_d'); await shot('form');
    const go = async travel => {
      const L = await page.evaluate(tr => { const r = document.querySelector(`#xfBody [data-xft="${tr ? 'travel' : 'now'}"]`); if (r) r.click(); return r ? (r.closest('label') || r).textContent : 'none'; }, travel);
      await page.waitForTimeout(250); await page.evaluate(() => { const i = document.querySelector('#xfBody .xf-in[data-book="sr_en"]'); i.value = '3'; i.dispatchEvent(new Event('input', { bubbles: true })); const n = document.querySelector('input[name="xfShipQ"][value="0"]'); if (n) n.click(); }); await page.waitForTimeout(250); return L; };
    const how = await go(false); ck(`${z.tag}: the form fits and shows nothing of the other place (${how})`, await fits() && !/77[78]/.test(await page.evaluate(() => document.querySelector('#modal').innerText))); await shot('filled');
    for (let i = 0; i < 3 && await page.evaluate(() => document.querySelector('#overlay').classList.contains('show')); i++) { if (i) { await shot('confirm'); ck(`${z.tag}: Check and Confirm fits`, await fits()); } await page.evaluate(() => { const b = [...document.querySelectorAll('.overlay.show .m-foot .btn-primary, #modal .m-foot .btn-primary')].filter(x => x.offsetParent && !x.disabled).pop(); if (b) b.click(); }); await page.waitForTimeout(700); }
    await page.waitForTimeout(1500); ck(`${z.tag}: the books are at the event, ${await stockOf(SB, 'ev_d')} there and ${await stockOf(SA, 'wh_vr')} left`, await stockOf(SB, 'ev_d') === 3 && await stockOf(SA, 'wh_vr') === 47);
    // In transit, to another region of this season.
    await page.evaluate(() => closeModal()); await open(); await pick('Mayapur', 'wh_ma'); await go(true); await click('#xfGo'); await page.waitForTimeout(500);
    await page.evaluate(() => { for (const [k, v] of [['carrier', 'Narada Muni'], ['phone', '+911234567890'], ['receiver', 'Gaura Das'], ['receiverPhone', '+919876543210']]) { const i = document.querySelector(`#xfStep2 [data-k="${k}"]`); if (i) { i.value = v; i.dispatchEvent(new Event('input', { bubbles: true })); } } }); await shot('courier'); ck(`${z.tag}: the courier page fits`, await fits());
    for (let i = 0; i < 4 && await page.evaluate(() => document.querySelector('#overlay').classList.contains('show')); i++) { await page.evaluate(() => { const b = [...document.querySelectorAll('.overlay.show .m-foot .btn-primary, #modal .m-foot .btn-primary')].filter(x => x.offsetParent && !x.disabled).pop(); if (b) b.click(); }); await page.waitForTimeout(700); }
    await page.waitForTimeout(1500); const sh = await page.evaluate(() => (STATE.shipments || []).map(x => x.toRegion + x.status).join()); ck(`${z.tag}: in transit to Mayapur (${sh}), its shelf untouched`, /rg_maIN_TRANSIT/.test(sh) && await stockOf(SA, 'wh_ma') === 778 && await stockOf(SA, 'wh_vr') === 44);
    ck(`${z.tag}: nothing the server sent holds the other places' counts (${bodies.length} answers)`, bodies.length > 3 && !bodies.some(b => /[^0-9a-z]77[78][^0-9a-z]/.test(b)));
    await page.evaluate(() => { try { closeModal(); } catch (e) {} }); await page.waitForTimeout(300); await shot('page');
    ck(`${z.tag}: no page errors ${JSON.stringify(errors.slice(0, 2))}`, !errors.length); await ctx.close();
  }));
  await browser.close(); t.forEach(([n, ok]) => console.log((ok ? 'PASS ' : 'FAIL ') + n));
  const f = t.filter(x => !x[1]).length; console.log(f ? f + ' failed' : 'all ' + t.length + ' passed'); process.exitCode = f ? 1 : 0;
})().catch(e => { console.error('STOPPED', e); process.exit(1); });
