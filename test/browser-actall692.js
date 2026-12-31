/* Optional, needs Playwright + Chromium: node test/browser-actall692.js   (SHOT=dir for pictures; LIVE=1 for the live page)
   b692 (Gita, 29 Dec 2026, 1:42 PM IST: "I Should be able to search anywhere from anywhere in the app"): the Activity Log's
   search and its Place list reach every season, region and event from any page; a Regional Lead's only their own; hidden
   actions (sales, deletions, roles) show; nothing spills and the buttons work on iPhone, Android and desktop sizes. */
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
    const s0 = (await O({ action: 'getState' })).state, SA = s0.activeSeason, bk = s0.books[0].id, b2 = s0.books[1].id;
    await O({ action: 'saveSeason', name: "Book Tour '27" }); const SB = (await O({ action: 'getState', season: SA })).state.seasons.find(x => /Book Tour/.test(x.name)).seasonId;
    for (const [s, id, n] of [[SA, 'ma', 'Mayapur'], [SA, 'vr', 'Vrindavana'], [SB, 'de', 'Delhi'], [SB, 'm2', 'Mayapur']]) await O({ action: 'createRegion', season: s, regionId: 'rg_' + id, whLoc: 'wh_' + id, name: n, currencies: 'INR,VND,EUR' });
    for (const [s, id, n, r] of [[SA, 'v1', 'Holi Fair', 'vr'], [SB, 'd1', 'Rohini', 'de'], [SB, 'd2', 'Punjabi Bagh and the Very Long Named Winter Exhibition', 'de']]) await O({ action: 'createEvent', season: s, eventId: 'ev_' + id, name: n, regionId: 'rg_' + r });
    await O({ action: 'saveHolder', season: SB, newHolderId: 'hd_delh1', regionId: 'rg_de', name: 'Keeper One' });
    await O({ action: 'peopleAdd', email: 'rl@example.com', name: 'Lead of Delhi', role: 'RL', placeId: 'rg_de' });
    for (const [s, l] of [[SA, 'ev_v1'], [SB, 'wh_de'], [SB, 'ev_d1'], [SB, 'ev_d2'], [SB, 'hd_delh1'], [SB, 'wh_m2']]) await O({ action: 'adjustStockBulk', season: s, location: l, items: [{ bookId: bk, delta: 30 }, { bookId: b2, delta: 30 }], override: true, movePrefix: 'M' + l });
    for (const [i, cur, amt] of [[1, 'INR', 2500], [2, 'VND', 125000000], [3, 'EUR', 12500.55]]) await O({ action: 'sell', season: SB, location: 'ev_d1', bookId: bk, qty: 1, legs: [{ type: 'Cash', cur, amt }], name: 'Buyer Number ' + i + ' With A Rather Long Name (Smriti Devi Dasi)', saleId: 'S' + i, isPreorder: i === 1 });
    await O({ action: 'deleteSale', season: SB, saleId: 'S1' });
    await O({ action: 'sendShipment', season: SB, fromRegion: 'rg_m2', toRegion: 'rg_de', toLoc: 'ev_d2', mode: 'devotee', carrier: 'Carrier', items: [{ bookId: bk, qty: 4 }] });
    for (const W of ['owner', 'rl']) {
      const say = (n, ok) => ck(`${z.tag} ${W}: ${n}`, ok);
      const ctx = await browser.newContext({ viewport: { width: z.w, height: z.h }, hasTouch: !!z.touch, isMobile: !!z.touch, deviceScaleFactor: SHOT ? 2 : 1 }), page = await ctx.newPage(), errors = [];
      page.on('pageerror', e => errors.push(e.message)); page.on('dialog', d => d.accept());
      await page.addInitScript(k => { localStorage.setItem('practice:tbs_session', k); localStorage.setItem('tbs_session', k);
        const set = Storage.prototype.setItem; Storage.prototype.setItem = function (key, v) { if (/tbs_me$/.test(key)) { try { const o = JSON.parse(v); if (o) { delete o.trainee; v = JSON.stringify(o); } } catch (e) {} } return set.call(this, key, v); }; }, W);
      await page.route('**/*', async route => { const url = route.request().url();
        if (url.endsWith('/config.js')) return route.fulfill({ status: 200, contentType: 'text/javascript', body: fs.readFileSync(path.join(__dirname, 'config.test.js'), 'utf8').replace('CLASSIC_ADMIN: true', 'CLASSIC_ADMIN: false, GOOGLE_CLIENT_ID: "c", PRACTICE_URL: "https://script.google.com/macros/s/TEST/exec"') });
        if (url.includes('script.google.com')) { let q = {}; try { q = JSON.parse(route.request().postData() || '{}'); } catch (e) {} return route.fulfill({ status: 200, contentType: 'application/json', headers: { 'Access-Control-Allow-Origin': '*' }, body: await as(W, q) }); }
        if (url.startsWith('http://app.test/')) { const f = path.join(ROOT, new URL(url).pathname.replace(/^\/+/, '') || 'index.html'); if (fs.existsSync(f) && fs.statSync(f).isFile()) return route.fulfill({ status: 200, body: fs.readFileSync(f), contentType: f.endsWith('.html') ? 'text/html' : f.endsWith('.js') ? 'text/javascript' : undefined }); return route.fulfill({ status: 404, body: '' }); }
        return route.fulfill({ status: 204, body: '' }); });
      await page.goto('http://app.test/index.html' + (PRACTICE ? '?practice' : '')); await page.waitForFunction(() => typeof STATE !== 'undefined' && STATE && STATE.events && ME, null, { timeout: 30000 }); await page.waitForTimeout(1500);
      const click = q => z.touch ? page.locator(q).first().tap() : page.locator(q).first().click();
      const fits = () => page.evaluate(() => { const m = document.querySelector('#modal'), b = m.querySelector('.m-body') || m, over = [...m.querySelectorAll('.al-row, .al-main, .al-text, .al-part, .al-act')].filter(x => x.scrollWidth > x.clientWidth + 1 && getComputedStyle(x).display !== 'inline'); return [m, b].every(x => x.scrollWidth <= x.clientWidth + 1) && !over.length && document.documentElement.scrollWidth <= innerWidth + 1; });
      const texts = () => page.evaluate(() => [...document.querySelectorAll('#alList .al-text')].map(x => x.textContent));
      const open = async () => { await page.evaluate(() => activityModal()); await page.waitForFunction(() => { const s = document.querySelector('#alState'); return s && s.hidden; }, null, { timeout: 15000 }); await page.waitForTimeout(150); };
      const list = async q => { await page.evaluate(() => { if (document.activeElement) document.activeElement.blur(); }); await page.waitForTimeout(250); await click('#alPlaceC .pp-in'); await page.waitForTimeout(150); if (q) { await page.fill('#alPlaceC .pp-in', q); await page.waitForTimeout(120); }
        return page.evaluate(() => [...document.querySelectorAll('#alPlaceC .pp-list > *')].map(x => x.textContent.trim())); };
      const levels = W === 'owner' ? [['season A', async () => { await page.evaluate(s => switchSeason(s), SA); }], ['region in season A', async () => { await page.evaluate(() => goTo('region', 'rg_vr')); }], ['event in season A', async () => { await page.evaluate(() => goTo('event', 'rg_vr', 'ev_v1')); }], ['Global Level', async () => { await page.evaluate(() => switchSeason(HQ_ID)); }]]
        : [['region', async () => { await page.evaluate(() => goTo('region', 'rg_de')); }]];
      for (const [name, go] of levels) {
        await go(); await page.waitForTimeout(900); await page.evaluate(() => { AL_PLACE = ''; }); await open();
        const all = await list('');
        if (W === 'owner') {
          say(`at ${name}: every place is offered (${all.length})`, ['Everywhere', 'Mayapur (warehouse)', 'Holi Fair', 'Rohini', 'Keeper One (sub-warehouse)', PRACTICE ? "Book Tour '27" : "Delhi · Book Tour '27"].every(x => all.includes(x)) && all.filter(x => x === 'Mayapur (warehouse)').length === 2);
        } else say(`at ${name}: only their own places (${all})`, all.includes('Rohini') && !all.some(x => /Mayapur|Holi|Vrindavana/.test(x)));
        const l = await list('rohini'); say(`at ${name}: Rohini found by typing (${l})`, l.includes('Rohini'));
        await click('#alPlaceC .pp-row[data-v="ev_d1"]'); await page.waitForTimeout(150);
        let T = await texts(); say(`at ${name}: Rohini's own entries show`, T.some(x => /Deleted a pre-order/.test(x)) && T.some(x => /30|60/.test(x)) && !T.some(x => /Holi/.test(x)));
        const shown = await page.inputValue('#alPlaceC .pp-in'); say(`at ${name}: the box says the place chosen (${shown})`, /^Rohini/.test(shown));
        say(`at ${name}: fits`, await fits());
        // Closed and opened again: the box still says what it filters by.
        await page.evaluate(() => closeModal()); await open(); say(`at ${name}: opened again, the box and the list agree`, /^Rohini/.test(await page.inputValue('#alPlaceC .pp-in')) && !(await texts()).some(x => /Holi/.test(x)));
        await list(''); await click('#alPlaceC .pp-row[data-v=""]'); await page.waitForTimeout(100);
        // Words: a buyer, a place and a season from elsewhere.
        for (const [q, re] of [['buyer number 1', /Deleted a pre-order/], ['rohini', /Buyer Number 2/], ["book tour '27", /Keeper One/]]) { await page.fill('#alSearch', q); await page.waitForTimeout(120); T = await texts(); say(`at ${name}: "${q}" finds it`, T.some(x => re.test(x)) || (await page.evaluate(() => document.querySelector('#alList').textContent)).match(re)); }
        await page.fill('#alSearch', 'zzzz'); await page.waitForTimeout(100); say(`at ${name}: a word nowhere finds nothing`, !(await texts()).length);
        await page.fill('#alSearch', ''); await page.waitForTimeout(400); await page.evaluate(() => closeModal());
      }
      // A batch on the road is under the place it goes to.
      await open(); await list('punjabi'); await click('#alPlaceC .pp-row[data-v="ev_d2"]'); await page.waitForTimeout(150); say('a batch on its way to a place shows under it', (await texts()).some(x => /in transit/i.test(x)));
      say('a long place name fits', await fits()); if (SHOT) { await list(''); await page.waitForTimeout(150); await page.screenshot({ path: `${SHOT}/b692-${z.tag}-${W}-places.png` }); say('the list of places fits', await fits() && await page.evaluate(() => { const b = document.querySelector('#alPlaceC .pp-list'); return b.scrollWidth <= b.clientWidth + 1; })); }
      await list(''); await click('#alPlaceC .pp-row[data-v=""]'); await page.waitForTimeout(500); say(`back to Everywhere (${await page.inputValue('#alPlaceC .pp-in')}, ${(await texts()).length} lines)`, (await page.inputValue('#alPlaceC .pp-in')) === 'Everywhere');
      const more = page.locator('#alList .al-row', { hasText: 'Deleted a pre-order' }).first(); await more.locator('.al-tog').click({ timeout: 5000 }).catch(async e => { console.log(z.tag, W, 'LINES', JSON.stringify(await page.evaluate(() => [AL_PLACE, document.querySelector('#alSearch').value, document.querySelector('#alPlaceC .pp-in').value, document.querySelector('#alList').textContent.slice(0, 200), document.querySelector('#alState').textContent, CUR_LEVEL, (activityCacheLoad(ACT_ALL) || []).length]))); throw e; }); await page.waitForTimeout(120);
      say('the drop-down says the payment', /Payment: 2500 INR/.test(await more.textContent()) || /2500 INR/.test(await more.textContent())); say('opened, it fits', await fits());
      if (SHOT) { await more.scrollIntoViewIfNeeded(); await page.screenshot({ path: `${SHOT}/b692-${z.tag}-${W}-log.png` }); }
      // Delete on the deletion puts the pre-order back (Global Level's roles); a lead is not offered it.
      const del = more.locator('[data-alundo]');
      if (W === 'rl') say('a lead is not offered Delete on a sale', !(await del.count()));
      else if (z.tag !== 'x') { say('Delete can be pressed', await del.isVisible()); z.touch ? await del.tap() : await del.click(); await page.waitForTimeout(400); const y = page.locator('button:visible', { hasText: /^Delete$/ }); const n = await y.count(); await y.nth(n - 1).click(); await page.waitForTimeout(1500);
        const st = JSON.parse(await as('owner', { action: 'getState', season: SB })).state; say('and the pre-order is back', st.sales.some(x => x.saleId === 'S1'));
        await O({ action: 'deleteSale', season: SB, saleId: 'S1' }); }
      say(`no page errors ${JSON.stringify(errors.slice(0, 2))}`, !errors.length); await ctx.close();
    }
  }));
  await browser.close(); t.forEach(([n, ok]) => console.log((ok ? 'PASS ' : 'FAIL ') + n));
  const f = t.filter(x => !x[1]).length; console.log(f ? f + ' failed' : 'all ' + t.length + ' passed'); process.exitCode = f ? 1 : 0;
})().catch(e => { console.error('STOPPED', e.message); process.exit(1); });
