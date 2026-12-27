/* Optional, needs Playwright + Chromium: node test/browser-b625.js
   b625 (Gita, 27 Dec 2026 8:07 AM IST: "I need to give anyone this permission, even if they aren't on an admin level"):
   a Seller named as the Cash person sees Reconcile with only the cash, sends it for review; another Seller sees nothing. */
const { chromium } = (()=>{ try{ return require('playwright'); }catch(e){ return require(require('child_process').execSync('npm root -g').toString().trim()+'/playwright'); } })();
const fs = require('fs'), path = require('path'), ROOT = path.join(__dirname, '..'), SHOT = process.env.SHOT || '', PRACTICE = !!process.env.PRACTICE;   // live since b632; PRACTICE=1 tries the practice space
require('child_process').execFileSync(process.execPath, [path.join(ROOT, 'server', 'build.cjs')], { stdio: 'ignore' });
(async () => {
  const { DatabaseSync } = require('node:sqlite'), db = new DatabaseSync(':memory:');
  const sql = (s, ...p) => { const st = db.prepare(s); return /^\s*select/i.test(s) ? st.all(...p) : (st.run(...p), []); };
  const { makeServer } = await import(path.join(ROOT, 'server', 'src', 'core.js'));
  const srv = makeServer({ exec: sql, timeZone: 'UTC', fetchImpl: async () => { throw new Error('offline'); }, googleClientId: 'c', adminEmails: 'owner@example.com', practice: PRACTICE });
  for (const w of ['owner', 'two']) sql('INSERT INTO session (token, email, exp, made) VALUES (?, ?, ?, ?)', w, w + '@example.com', Date.now() + 864e5, Date.now());
  const as = async (w, p) => srv.request({ postData: { contents: JSON.stringify(Object.assign({}, p, { s: w })) } }), t = [], ck = (n, ok) => t.push([n, !!ok]);
  const O = async p => { const r = JSON.parse(await as('owner', p)); if (!r.ok) throw new Error(p.action + ': ' + r.error); return r; };
  const st = (await O({ action: 'getState' })).state, SA = st.activeSeason;
  await O({ action: 'createRegion', season: SA, regionId: 'rg_it', whLoc: 'wh_it', name: 'Italy', currencies: 'EUR' });
  await O({ action: 'createRegion', season: SA, regionId: 'rg_fr', whLoc: 'wh_fr', name: 'France', currencies: 'EUR' });
  await O({ action: 'createEvent', season: SA, eventId: 'ev_r', name: 'Rome', regionId: 'rg_it' });
  await O({ action: 'createEvent', season: SA, eventId: 'ev_p', name: 'Paris', regionId: 'rg_fr' });
  for (const l of ['wh_it', 'wh_fr', 'ev_r', 'ev_p']) await O({ action: 'setStockBulk', season: SA, location: l, items: [{ bookId: 'sr_en', qty: 20 }], override: true });
  await O({ action: 'peopleAdd', email: 'two@example.com', name: 'Two', role: 'S', placeId: 'ev_r' });
  await O({ action: 'peopleAdd', email: 'two@example.com', name: 'Two', role: 'IN', placeId: 'rg_fr' });
  const browser = await chromium.launch();
  for (const z of [{ tag: 'iPhone', w: 390, h: 844, touch: 1 }, { tag: 'Android', w: 360, h: 740, touch: 1 }, { tag: 'desktop', w: 1400, h: 900 }]) {
    const w = 'two';
    const ctx = await browser.newContext({ viewport: { width: z.w, height: z.h }, hasTouch: !!z.touch, isMobile: !!z.touch }), page = await ctx.newPage(), errors = [];
    page.on('pageerror', e => errors.push(e.message)); page.on('dialog', d => d.accept());
    await page.addInitScript(k => { localStorage.setItem('practice:tbs_session', k); localStorage.setItem('tbs_session', k);
      const set = Storage.prototype.setItem; Storage.prototype.setItem = function (key, v) { if (/tbs_me$/.test(key)) { try { const o = JSON.parse(v); if (o) { delete o.trainee; v = JSON.stringify(o); } } catch (e) {} } return set.call(this, key, v); }; }, w);
    await page.route('**/*', async route => { const url = route.request().url();
      if (url.endsWith('/config.js')) return route.fulfill({ status: 200, contentType: 'text/javascript',
        body: fs.readFileSync(path.join(__dirname, 'config.test.js'), 'utf8').replace('CLASSIC_ADMIN: true', 'CLASSIC_ADMIN: false, GOOGLE_CLIENT_ID: "c", PRACTICE_URL: "https://script.google.com/macros/s/TEST/exec"') });
      if (url.includes('script.google.com')) { let q = {}; try { q = JSON.parse(route.request().postData() || '{}'); } catch (e) {} return route.fulfill({ status: 200, contentType: 'application/json', headers: { 'Access-Control-Allow-Origin': '*' }, body: await as(w, q) }); }
      if (url.startsWith('http://app.test/')) { const rel = new URL(url).pathname.replace(/^\/+/, '') || 'index.html', f = path.join(ROOT, rel);
        if (fs.existsSync(f) && fs.statSync(f).isFile()) return route.fulfill({ status: 200, body: fs.readFileSync(f), contentType: f.endsWith('.html') ? 'text/html' : f.endsWith('.js') ? 'text/javascript' : undefined });
        return route.fulfill({ status: 404, body: '' }); }
      return route.fulfill({ status: 204, body: '' }); });
    await page.goto('http://app.test/index.html' + (PRACTICE ? '?practice' : '')); try { await page.waitForFunction(() => typeof STATE !== 'undefined' && STATE && STATE.events && typeof ME !== 'undefined' && ME, null, { timeout: 20000 }); } catch (e) { console.log('BOOT', JSON.stringify(errors), await page.evaluate(() => [typeof STATE, typeof ME, document.body.innerText.slice(0, 300)].join(' | '))); throw e; } await page.waitForTimeout(800);
    const prof = await page.evaluate(() => grantGroups().length);
    ck(`${z.tag}: one group of roles, nothing to switch (${prof})`, prof === 1);
    await page.evaluate(() => goTo('event', 'ev_r')); await page.waitForTimeout(700);
    const rome = await page.evaluate(() => ({ at: CUR_LOC, sell: !!document.querySelector('#invGrid [data-act="sell"], #invGrid .sell-btn, #invGrid button'), xfer: (() => { const b = document.querySelector('#invHeading [data-act="xfer"]'); return !!b && !b.hidden; })() }));
    ck(`${z.tag}: at Rome it sells ${JSON.stringify(rome)}`, rome.at === 'ev_r' && rome.sell);
    await page.evaluate(() => goTo('region', 'rg_fr')); await page.waitForTimeout(900);
    const fr = await page.evaluate(() => ({ at: CUR_LOC, level: CUR_LEVEL, xfer: (() => { const b = document.querySelector('#invHeading [data-act="xfer"]'); return !!b && !b.hidden; })() }));
    ck(`${z.tag}: in France, without switching, it can transfer stock ${JSON.stringify(fr)}`, fr.level === 'region' && fr.xfer);
    await page.evaluate(() => goTo('region', 'rg_it')); await page.waitForTimeout(900);
    const it = await page.evaluate(() => ({ at: CUR_LOC, level: CUR_LEVEL, xfer: (() => { const b = document.querySelector('#invHeading [data-act="xfer"]'); return !!b && !b.hidden; })() }));
    ck(`${z.tag}: in Italy no transfer (Seller only there) ${JSON.stringify(it)}`, !it.xfer);
    if (SHOT) await page.screenshot({ path: `${SHOT}/b625-${z.tag}.png` });
    ck(`${z.tag}: no page errors ${JSON.stringify(errors.slice(0, 2))}`, !errors.length);
    await ctx.close();
  }
  await browser.close(); t.forEach(([n, ok]) => console.log((ok ? 'PASS ' : 'FAIL ') + n));
  const f = t.filter(x => !x[1]).length; console.log(f ? f + ' failed' : 'all ' + t.length + ' passed'); process.exitCode = f ? 1 : 0;
})().catch(e => { console.error('STOPPED', e); process.exit(1); });
