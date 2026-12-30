/* Optional, needs Playwright + Chromium: node test/browser-ownfirst688.js   (SHOT=dir for pictures; LIVE=1: live is as it was)
   b688: a person's own region, season or events come first in every search; only Global Level roles and Season Leads see Delete on sub-warehouses. */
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
    for (const w of ['owner', 'ri', 'sl', 'el', 'rl', 's2']) sql('INSERT INTO session (token, email, exp, made) VALUES (?, ?, ?, ?)', w, w + '@example.com', Date.now() + 864e5, Date.now());
    const as = async (w, p) => srv.request({ postData: { contents: JSON.stringify(Object.assign({}, p, { s: w })) } });
    const O = async p => { const r = JSON.parse(await as('owner', p)); if (!r.ok) throw new Error(p.action + ': ' + r.error); return r; };
    const SA = (await O({ action: 'getState' })).state.activeSeason;
    await O({ action: 'saveSeason', name: "Book Tour '27" }); const SB = (await O({ action: 'getState', season: SA })).state.seasons.find(x => /Book Tour/.test(x.name)).seasonId;
    for (const [s, id, n] of [[SA, 'ag', 'Agra'], [SA, 'ma', 'Mayapur'], [SA, 'vr', 'Vrindavana'], [SB, 'de', 'Delhi'], [SB, 'mu', 'Mumbai']]) await O({ action: 'createRegion', season: s, regionId: 'rg_' + id, whLoc: 'wh_' + id, name: n, currencies: 'INR' });
    for (const [s, id, n, r] of [[SA, 'a1', 'Agra Fair', 'ag'], [SA, 'm1', 'Mayapur Fair', 'ma'], [SA, 'm2', 'Mayapur Mela', 'ma'], [SA, 'v1', 'Holi Fair', 'vr'], [SA, 'v2', 'Radhastami Fair', 'vr'], [SB, 'd1', 'Delhi Fair', 'de'], [SB, 'u1', 'Mumbai Fair', 'mu']]) await O({ action: 'createEvent', season: s, eventId: 'ev_' + id, name: n, regionId: 'rg_' + r });
    await O({ action: 'saveHolder', season: SA, newHolderId: 'hd_vrin1', regionId: 'rg_vr', name: 'Keeper One' }); await O({ action: 'setStockBulk', season: SA, location: 'hd_vrin1', items: [{ bookId: 'sr_en', qty: 4 }], override: true });
    const people = { owner: [], ri: [['RI', 'rg_vr']], sl: [['AS', ''], ['SL', SB]], el: [['LL', ''], ['EL', 'ev_m2']], rl: [['RL', 'rg_vr'], ['RL', 'rg_ma']], s2: [['SL', SA]] };
    for (const [w, l] of Object.entries(people)) { for (const [role, placeId] of l) await O({ action: 'peopleAdd', email: w + '@example.com', name: w, role, placeId }); }
    for (const W of Object.keys(people)) {
      const say = (n, ok) => ck(`${z.tag} ${W}: ${n}`, ok);
    const ctx = await browser.newContext({ viewport: { width: z.w, height: z.h }, hasTouch: !!z.touch, isMobile: !!z.touch }), page = await ctx.newPage(), errors = [], bodies = [];
    page.on('pageerror', e => errors.push(e.message)); page.on('dialog', d => d.accept());
    await page.addInitScript(k => { localStorage.setItem('practice:tbs_session', k); localStorage.setItem('tbs_session', k);
      const set = Storage.prototype.setItem; Storage.prototype.setItem = function (key, v) { if (/tbs_me$/.test(key)) { try { const o = JSON.parse(v); if (o) { delete o.trainee; v = JSON.stringify(o); } } catch (e) {} } return set.call(this, key, v); }; }, W);
    await page.route('**/*', async route => { const url = route.request().url();
      if (url.endsWith('/config.js')) return route.fulfill({ status: 200, contentType: 'text/javascript', body: fs.readFileSync(path.join(__dirname, 'config.test.js'), 'utf8').replace('CLASSIC_ADMIN: true', 'CLASSIC_ADMIN: false, GOOGLE_CLIENT_ID: "c", PRACTICE_URL: "https://script.google.com/macros/s/TEST/exec"') });
      if (url.includes('script.google.com')) { let q = {}; try { q = JSON.parse(route.request().postData() || '{}'); } catch (e) {} const b = await as(W, q); bodies.push(b); return route.fulfill({ status: 200, contentType: 'application/json', headers: { 'Access-Control-Allow-Origin': '*' }, body: b }); }
      if (url.startsWith('http://app.test/')) { const f = path.join(ROOT, new URL(url).pathname.replace(/^\/+/, '') || 'index.html'); if (fs.existsSync(f) && fs.statSync(f).isFile()) return route.fulfill({ status: 200, body: fs.readFileSync(f), contentType: f.endsWith('.html') ? 'text/html' : f.endsWith('.js') ? 'text/javascript' : undefined }); return route.fulfill({ status: 404, body: '' }); }
      return route.fulfill({ status: 204, body: '' }); });
    await page.goto('http://app.test/index.html' + (PRACTICE ? '?practice' : '')); await page.waitForFunction(() => typeof STATE !== 'undefined' && STATE && STATE.events && ME, null, { timeout: 30000 }); await page.waitForTimeout(1200);
      await page.waitForFunction(() => typeof STATE !== 'undefined' && STATE && STATE.events && ME, null, { timeout: 30000 }); await page.waitForTimeout(900);
      const click = q => z.touch ? page.locator(q).first().tap() : page.locator(q).first().click();
      const shot = async n => { if (SHOT) await page.screenshot({ path: `${SHOT}/b688-${z.tag}-${W}-${n}.png` }); };
      const fits = () => page.evaluate(() => { const m = document.querySelector('#modal'), b = m.querySelector('.m-body') || m; return [m, b].every(x => x.scrollWidth <= x.clientWidth + 1) && document.documentElement.scrollWidth <= innerWidth + 1; });
      const list = async (box, q) => { await page.evaluate(() => { if (document.activeElement) document.activeElement.blur(); }); await page.waitForTimeout(250); await click(box + ' .pp-in'); await page.waitForTimeout(150); if (q) { await page.fill(box + ' .pp-in', q); await page.waitForTimeout(150); } return page.evaluate(b => [...document.querySelectorAll(b + ' .pp-list > *')].map(x => x.firstChild.textContent.trim()), box); };
      if (['owner', 'sl', 'el'].includes(W)) { await page.evaluate(sa => STATE.activeSeason === sa ? 0 : switchSeason(sa), SA); await page.waitForTimeout(900); }
      const at = (l, x) => l.findIndex(y => y === x), before = (l, a, b) => at(l, a) >= 0 && (at(l, b) < 0 || at(l, a) < at(l, b));
      const first = { ri: ['Vrindavana', 'Agra'], sl: ['Delhi', 'Agra'], el: ['Mayapur', 'Agra'], rl: ['Mayapur', 'Agra'] }[W], old = !PRACTICE || !first;
      // Transfer Stock, both boxes.
      await page.evaluate(() => { transferStockModal({}); }); await page.waitForTimeout(600);
      for (const b of ['#xfFrom', '#xfTo']) for (const q of ['', 'fair']) { const l = await list(b, q); if (b === '#xfFrom' && !q) await shot('transfer');
        const own = { ri: 'Holi Fair', sl: 'Delhi Fair', rl: 'Holi Fair' }[W];
        if (!first) say(`${b} "${q}" in the usual order ${l}`, before(l, 'Agra', 'Mayapur') && before(l, 'Mayapur', 'Vrindavana') && (W === 's2' || before(l, 'Agra', 'Delhi')));
        else if (PRACTICE) say(`${b} "${q}" their own first ${l}`, (W === 'el' && q || before(l, first[0], first[1])) && (!own || !q || l.filter(x => / Fair$/.test(x))[0] === own) && (W !== 'el' || q || before(l, 'Mayapur Mela', 'Mayapur Fair')));
        else if (W === 'sl') say(`${b} "${q}" as before ${l}`, before(l, 'Agra', 'Delhi')); }
      say('the window fits', await fits()); await page.evaluate(() => closeModal());
      // WhatsApp Reports: a searchable drop-down of every place.
      if (W !== 'el' && W !== 'ri') { await page.evaluate(() => { const b = document.querySelector('[data-act="wareport"],[data-act="wareports"]'); if (b) b.click(); }); await page.waitForTimeout(1500);
        if (await page.locator('#waLoc').count()) { const l = await list('#waLoc', 'fair'), i = l.filter(x => / Fair$/.test(x)); if (first && PRACTICE) say(`WhatsApp Reports "fair" ${l}`, i[0] === { sl: 'Delhi Fair', rl: 'Mayapur Fair' }[W]); else say(`WhatsApp Reports "fair" as before ${l}`, i[0] === 'Agra Fair' || W === 'rl'); await shot('reports'); say('Reports fits', await fits()); }
        await page.evaluate(() => closeModal()); }
      // The search at the top.
      if (await page.evaluate(() => { const g = document.querySelector('#gSearch'); return !!g && !g.hidden; })) { const r = await page.evaluate(() => { const f = x => { const r = gsResults(x); return { p: r.places.map(i => i.name), top: !!r.top, a: r.actions.length }; }; return { fair: f('fair'), agra: f('agra'), stock: f('stock') }; });
        if (first && PRACTICE) { const own = { ri: 'Holi Fair', sl: 'Delhi Fair', el: 'Mayapur Fair', rl: 'Mayapur Fair' }[W]; if (W !== 'el') say(`top search "fair" ${JSON.stringify(r.fair)}`, r.fair.p[0] === own || (W === 'rl' && /Holi|Mayapur/.test(r.fair.p[0]))); if (W !== 'rl') say(`top search still finds Agra by name ${JSON.stringify(r.agra)}`, r.agra.p.includes('Agra')); }
        else if (W !== 'ri' && W !== 'rl' && W !== 's2') say(`top search as before ${JSON.stringify(r.fair)}`, r.fair.p[0] === 'Agra Fair' && !r.fair.top);
        say(`actions still found ${JSON.stringify(r.stock)}`, r.stock.a > 0);
        await page.evaluate(() => { const i = document.querySelector('#gsIn'); i.value = 'fair'; i.dispatchEvent(new Event('input', { bubbles: true })); }); await page.waitForTimeout(200); await shot('top');
        say('the top search fits', await page.evaluate(() => { const b = document.querySelector('#gsList'); return document.documentElement.scrollWidth <= innerWidth + 1 && b.scrollWidth <= b.clientWidth + 1; })); await page.evaluate(() => gsClose()); }
      // Sub-warehouses: who sees Delete and Remove.
      await page.evaluate(() => { goTo('region', 'rg_vr'); holdersModal(); }); await page.waitForTimeout(300); const top = ['owner', 'sl', 'el', 's2'].includes(W);   // live too since b724
      const btn = await page.evaluate(() => [!!document.querySelector('[data-act="holderdel"]'), !!document.querySelector('[data-act="holderedit"]')]); say(`Delete ${top ? 'shows' : 'is gone'}, Edit stays ${btn}`, btn[0] === top && btn[1]); await shot('storage');
      await page.evaluate(() => holderEditModal('hd_vrin1')); await page.waitForTimeout(200); say(`Remove ${top ? 'shows' : 'is gone'}`, (await page.locator('#heDel').count() > 0) === top && await fits()); await shot('edit');
      await page.fill('#heName', 'Keeper ' + W); await click('#heSave'); await page.waitForTimeout(700); say('Save still works', await page.evaluate(w => holderById('hd_vrin1').name === 'Keeper ' + w, W));
      await page.evaluate(() => { closeModal(); transferStockModal({ fromLoc: 'wh_vr', toLoc: 'ev_v1' }); }); await page.waitForTimeout(700);
      const drop = await page.evaluate(() => { const i = document.querySelector('#xfBody .xf-in[data-src="hd_vrin1"][data-book="sr_en"]') || document.querySelector('#xfBody .xf-in[data-book="sr_en"]'); if (!i) return 'no box'; i.value = '4'; i.dispatchEvent(new Event('input', { bubbles: true })); return !!document.querySelector('[data-xfdrop]'); });
      say(`"Delete it once the books have arrived" ${top ? 'shows' : 'is gone'} (${drop})`, drop === top); await shot('drop');
      say(`no page errors ${JSON.stringify(errors.slice(0, 2))}`, !errors.length); await ctx.close();
    }
  }));
  await browser.close(); t.forEach(([n, ok]) => console.log((ok ? 'PASS ' : 'FAIL ') + n));
  const f = t.filter(x => !x[1]).length; console.log(f ? f + ' failed' : 'all ' + t.length + ' passed'); process.exitCode = f ? 1 : 0;
})().catch(e => { console.error('STOPPED', e.message); process.exit(1); });
