/* Optional, needs Playwright + Chromium: node test/browser-actlog573.js
   b573 (Gita, 24 Dec 2026): the Activity Log is one plain sentence per entry with a drop-down below. Pressed on iPhone,
   Android and computer sizes, live and practice: the drop-down opens and closes by its button and by the sentence, the
   buttons show and work, search finds what is inside, Delete still undoes, and nothing bleeds. */
const { chromium } = (()=>{ try{ return require('playwright'); }catch(e){ return require(require('child_process').execSync('npm root -g').toString().trim()+'/playwright'); } })();
const fs = require('fs'), path = require('path'), os = require('os'), ROOT = path.join(__dirname, '..');
require('child_process').execFileSync(process.execPath, [path.join(ROOT, 'server', 'build.cjs')], { stdio: 'ignore' });
const SHOT = process.env.SHOT || os.tmpdir(), API = 'http://api.test/';
const SIZES = [{ tag: 'iPhone', w: 390, h: 844, touch: true }, { tag: 'Android', w: 360, h: 740, touch: true }, { tag: 'computer', w: 1280, h: 900 }];
const LONG = 'Bhakta-vatsala Narasimhadeva Dasanudasa Prabhu';
(async () => {
  const quiet = console.log; console.log = () => {};
  const { DatabaseSync } = require('node:sqlite'), db = new DatabaseSync(':memory:');
  const exec = (sql, ...p) => { const st = db.prepare(sql); return /^\s*select/i.test(sql) ? st.all(...p) : (st.run(...p), []); };
  const { makeServer } = await import(path.join(ROOT, 'server', 'src', 'core.js'));
  const srv = makeServer({ exec, timeZone: 'UTC', fetchImpl: async () => { throw new Error('offline'); }, googleClientId: 'client-123', adminEmails: 'owner@example.com', practice: true });
  await srv.warm(); console.log = quiet;
  const ask = async p => JSON.parse(await srv.request({ postData: { contents: JSON.stringify(p) } }));
  const session = email => { const s = 't_' + email.split('@')[0]; exec('INSERT OR REPLACE INTO session (token, email, exp, made) VALUES (?, ?, ?, ?)', s, email, Date.now() + 864e5, Date.now()); return s; };
  const own = session('owner@example.com');
  const SA = (await ask({ s: own, action: 'getState' })).state.activeSeason;
  const as = s => async p => { const r = await ask(Object.assign({ s, season: SA }, p)); if (!r.ok) throw new Error(p.action + ': ' + r.error); return r; };
  const O = as(own);
  await O({ action: 'setMyName', name: 'Gita Govinda Dasi' });
  await O({ action: 'createRegion', regionId: 'rg_it', whLoc: 'wh_it', name: 'Italy', currencies: 'VND,EUR' });
  await O({ action: 'createRegion', regionId: 'rg_fr', whLoc: 'wh_fr', name: 'France', currencies: 'EUR' });
  await O({ action: 'createEvent', eventId: 'ev_r', name: 'Rome Ratha-yatra Festival at the Colosseum', regionId: 'rg_it' });
  await O({ action: 'peopleAdd', email: 'lead@example.com', name: LONG, role: 'RL', placeId: 'rg_it' });
  await O({ action: 'peopleAdd', email: 'sell@example.com', name: 'Seller Dasi', role: 'S', placeId: 'ev_r' });
  const lead = session('lead@example.com'), sell = session('sell@example.com'), Ld = as(lead), Se = as(sell);
  await O({ action: 'adjustStockBulk', location: 'wh_it', items: [{ bookId: 'sr_en', delta: 1000 }], override: true, movePrefix: 'Ma' });
  await O({ action: 'adjustStockBulk', location: 'wh_hq', items: [{ bookId: 'sr_en', delta: 500 }], override: true, movePrefix: 'Mh' });
  await Ld({ action: 'transferMulti', moves: [{ from: 'wh_it', to: 'ev_r', bookId: 'sr_en', qty: 60 }], movePrefix: 'Mb' });
  await O({ action: 'transferMulti', moves: [{ from: 'wh_it', to: 'ev_r', bookId: 'sr_en', qty: 7 }], movePrefix: 'Mc' });
  const sh1 = await O({ action: 'sendShipment', fromRegion: 'rg_it', toRegion: 'rg_fr', mode: 'devotee', carrier: 'Manjari', fromLoc: 'wh_it', items: [{ bookId: 'sr_en', qty: 16 }] });
  await Se({ action: 'sell', saleId: 'Sx', location: 'ev_r', bookId: 'sr_en', name: 'Buyer', legs: [{ type: 'Cash', cur: 'VND', amt: 125000000 }] });
  await O({ action: 'cashMove', cashId: 'CMy', fromAcct: 'ev_r', toAcct: 'wh_it', cur: 'VND', amt: 12500000 });
  await O({ action: 'receiveShipment', shipId: sh1.result, items: [{ bookId: 'sr_en', qty: 16 }], note: 'All of it came' });
  await O({ action: 'transferMulti', moves: [{ from: 'wh_it', to: 'ev_r', bookId: 'sr_en', qty: 3 }], movePrefix: 'Md' });
  await O({ action: 'saveCost', id: 'cost_1', amt: 125000000.55, cur: 'VND', category: 'Shipping', location: 'wh_it', note: 'A long note about shipping books to Rome and back again with everyone' });
  await O({ action: 'editRegion', regionId: 'rg_fr', name: 'France and the Low Countries of the North', currencies: 'EUR,USD' });
  const t = [], errors = [], ok = (n, v, why) => t.push([n, !!v, why]);
  const browser = await chromium.launch();
  async function open(tok, z, q) {
    const ctx = await browser.newContext({ viewport: { width: z.w, height: z.h }, hasTouch: !!z.touch, isMobile: !!z.touch });
    await ctx.addInitScript(s => { localStorage.setItem('tbs_session', s); localStorage.setItem('practice:tbs_session', s); }, tok);
    const page = await ctx.newPage();
    page.on('pageerror', e => errors.push(tok + ' ' + z.tag + ': ' + e.message)); page.on('dialog', d => d.accept());
    await page.route('**/*', async route => {
      const url = route.request().url();
      if (url.startsWith(API)) return route.fulfill({ status: 200, contentType: 'application/json', body: await srv.request({ postData: { contents: route.request().postData() || '{}' } }), headers: { 'Access-Control-Allow-Origin': '*' } });
      if (url.startsWith('http://app.test/')) { const rel = new URL(url).pathname.replace(/^\/+/, '') || 'index.html';
        if (rel === 'config.js') return route.fulfill({ status: 200, contentType: 'text/javascript', body: `window.TBS_CONFIG = { APPS_SCRIPT_URL: '${API}', GOOGLE_CLIENT_ID: 'client-123', POLL_SECONDS: 3600, LIVE_URL: '${API}', PRACTICE_URL: '${API}' };` });
        const f = path.join(ROOT, rel);
        if (fs.existsSync(f) && fs.statSync(f).isFile()) return route.fulfill({ status: 200, body: fs.readFileSync(f), contentType: f.endsWith('.html') ? 'text/html' : 'text/javascript' });
        return route.fulfill({ status: 404, body: '' }); }
      return route.fulfill({ status: 204, body: '' }); });
    await page.goto('http://app.test/index.html' + (q || ''));
    await page.waitForFunction(() => typeof STATE !== 'undefined' && STATE && ME && !STATE.loading, null, { timeout: 15000 }); await page.waitForTimeout(500);
    return page;
  }
  const bleed = page => page.evaluate(() => [...document.querySelectorAll('#modal, #modal *')].filter(el => { const r = el.getBoundingClientRect(); if (!r.width) return false;
    const c = getComputedStyle(el); return r.right > innerWidth + 1 || r.left < -1 || (el.scrollWidth > el.clientWidth + 1 && c.display !== 'inline' && !/^(INPUT|SELECT)$/.test(el.tagName) && c.textOverflow !== 'ellipsis' && !el.classList.contains('who-b')); }).map(el => (el.className || el.id || el.tagName) + '').slice(0, 5));
  const row = (page, words) => page.locator('#alList .al-row').filter({ hasText: words }).first();
  try { for (const z of SIZES) for (const q of ['', '?practice']) {
    const w = z.tag + (q ? ' practice' : ' live') + ': ', page = await open(own, z, q), hit = l => z.touch ? l.tap() : l.click();
    await page.evaluate(() => activityModal()); await page.waitForFunction(() => document.querySelector('#alState').hidden, null, { timeout: 10000 });
    const r = row(page, '16 books in transit from Italy to France marked arrived'), box = r.locator('.al-parts');
    ok(w + 'a batch that arrived is one plain sentence', await r.count());
    ok(w + 'the drop-down starts closed', !(await box.isVisible()));
    await hit(r.locator('.al-tog')); ok(w + 'its button opens it: who carried it, the note, the titles', /Carried by: Manjari[\s\S]*Note: All of it came[\s\S]*×16/.test(await box.innerText()));
    await hit(r.locator('.al-text')); ok(w + 'a tap on the sentence closes it again', !(await box.isVisible()));
    const tog = await r.locator('.al-tog').boundingBox(); ok(w + 'its button is big enough to press', tog.height >= 28 && tog.x >= 0 && tog.x + tog.width <= z.w);
    for (const b of await page.locator('#alList .al-tog').all()) if ((await b.getAttribute('aria-expanded')) === 'false') await hit(b);
    const out = await bleed(page); ok(w + 'every drop-down open, nothing bleeds', !out.length, out.join(' '));
    ok(w + 'every Delete is on screen', await page.evaluate(() => [...document.querySelectorAll('#alList .al-act .btn')].every(b => { const x = b.getBoundingClientRect(); return x.width > 0 && x.left >= 0 && x.right <= innerWidth; })));
    await page.screenshot({ path: path.join(SHOT, 'actlog573-' + z.tag + (q ? '-practice' : '') + '.png') });
    await page.fill('#alSearch', 'all of it came'); await page.waitForTimeout(100);
    ok(w + 'search finds what is inside a drop-down', (await page.locator('#alList .al-row').count()) === 1);
    await page.fill('#alSearch', '');
    if (z.tag !== 'computer' && !q) {   // Delete, on each phone
      const id = z.tag === 'iPhone' ? '7 books transferred' : '3 books transferred', d = row(page, id);
      await hit(d.locator('[data-alundo]')); await page.waitForTimeout(1500);
      const all = await page.locator('#alList .al-row').evaluateAll(x => x.map(e => [e.querySelector('.al-text').textContent, e.classList.contains('undone')]));
      ok(w + 'Delete undoes it, and says so in one sentence', all.some(x => x[0].startsWith('Undid: ' + id)) && all.some(x => x[0].startsWith(id) && x[1]), JSON.stringify(all.slice(0, 4)));
    }
    await page.evaluate(() => personLogModal('Gita Govinda Dasi', 'owner@example.com')); await page.waitForTimeout(700);
    const p = page.locator('#plList .al-row').filter({ hasText: 'marked arrived' }).first();
    if (await p.count()) { await hit(p.locator('.al-tog')); ok(w + 'Everything a person did: the same sentence and drop-down', await p.locator('.al-parts').isVisible()); const o2 = await bleed(page); ok(w + '…and nothing bleeds', !o2.length, o2.join(' ')); }
    else ok(w + 'Everything a person did: the same sentence and drop-down', false);
    await page.context().close();
  } } catch (e) { t.push(['ran to the end: ' + e.message.split('\n')[0], false]); }
  ok('no errors in the page', !errors.length, errors.join(' | '));
  t.forEach(([n, v, why]) => console.log(v ? 'PASS' : 'FAIL', n, v ? '' : why || ''));
  await browser.close(); process.exit(t.every(x => x[1]) ? 0 : 1);
})();
