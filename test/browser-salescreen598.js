/* Optional, needs Playwright + Chromium: node test/browser-salescreen598.js
   b598 (Gita, 26 Dec 2026: "Yes, make it live"): the 🛒 Sales Screen in the live app. Who has its button, what it hides
   (cost, profit, reconciling, book work), that Sell opens from it, that it is still
   there after a reload, and ↩ Full Screen back. */
const { chromium } = (()=>{ try{ return require('playwright'); }catch(e){ return require(require('child_process').execSync('npm root -g').toString().trim()+'/playwright'); } })();
const fs = require('fs'), path = require('path'), ROOT = path.join(__dirname, '..'), API = 'https://script.google.com/x/exec', SHOT = process.env.SHOT || '';
require('child_process').execFileSync(process.execPath, [path.join(ROOT, 'server', 'build.cjs')], { stdio: 'ignore' });
const t = [], ck = (n, ok) => t.push([n, !!ok]);
const who = { owner: '', sel: 'S', regsel: 'RS', evl: 'EL', lead: 'RL', inv: 'IN' }, has = { owner: 1, evl: 1, lead: 1 };
async function setup(practice) {
  const { DatabaseSync } = require('node:sqlite'), db = new DatabaseSync(':memory:');
  const sql = (s, ...p) => { const st = db.prepare(s); return /^\s*select/i.test(s) ? st.all(...p) : (st.run(...p), []); };
  const { makeServer } = await import(path.join(ROOT, 'server', 'src', 'core.js'));
  const srv = makeServer({ exec: sql, timeZone: 'UTC', practice, fetchImpl: async () => { throw new Error('offline'); }, googleClientId: 'c', adminEmails: 'owner@example.com' });
  Object.keys(who).forEach(w => sql('INSERT INTO session (token, email, exp, made) VALUES (?, ?, ?, ?)', w, w + '@example.com', Date.now() + 864e5, Date.now()));
  const as = async (w, p) => srv.request({ postData: { contents: JSON.stringify(Object.assign({}, p, { s: w })) } });
  const O = async p => { const r = JSON.parse(await as('owner', p)); if (!r.ok) throw new Error(p.action + ': ' + r.error); return r; };
  const st = (await O({ action: 'getState' })).state, SA = st.activeSeason, B = st.books[0].id;
  await O({ action: 'createRegion', season: SA, regionId: 'rg_it', whLoc: 'wh_it', name: 'Italy', currencies: 'EUR,USD' });
  await O({ action: 'createEvent', season: SA, eventId: 'ev_r', name: 'Rome', regionId: 'rg_it' });
  for (const [e, role] of Object.entries(who)) if (role) await O({ action: 'peopleAdd', email: e + '@example.com', name: e, role, placeId: role === 'S' || role === 'EL' ? 'ev_r' : 'rg_it' });
  await O({ action: 'adjustStockBulk', season: SA, location: 'ev_r', items: [{ bookId: B, delta: 20 }], override: true, movePrefix: 'Mprint1' });
  await O({ action: 'expSave', id: 'Xprint01', kind: 'record', location: 'rg_it', date: '2026-10-29', desc: 'Printing', cur: 'USD', amt: 74.6, forEmail: '*general', bookLink: { k: 'print', src: 'm:Mprint1' } });
  for (const w of Object.keys(who)) if (w !== 'inv') { const r = JSON.parse(await as(w, { action: 'sell', season: SA, saleId: 's_' + w, location: 'ev_r', bookId: B, legs: [{ type: 'Cash', cur: 'USD', amt: 10 }], soldBy: w })); if (!r.ok) throw new Error(w + ' sell: ' + r.error); }
  return { as, SA };
}
(async () => {
  const live = await setup(false), browser = await chromium.launch();
  const open = async (S, w, z, q) => {
    const page = await browser.newPage({ viewport: { width: z.w, height: z.h } }), errors = []; page.on('pageerror', e => errors.push(e.message));
    await page.addInitScript(k => { Storage.prototype.setItem.call(localStorage, 'tbs_session', k); Storage.prototype.setItem.call(localStorage, 'practice:tbs_session', k); }, w);
    await page.route('**/*', async route => { const url = route.request().url();
      if (url.startsWith(API)) { let p = {}; try { p = JSON.parse(route.request().postData() || '{}'); } catch (e) {} return route.fulfill({ status: 200, contentType: 'application/json', body: await S.as(w, p) }); }
      if (url.startsWith('http://app.test/')) { const rel = new URL(url).pathname.replace(/^\/+/, '') || 'index.html', f = path.join(ROOT, rel);
        if (rel === 'config.js') return route.fulfill({ status: 200, contentType: 'text/javascript', body: `window.TBS_CONFIG = { APPS_SCRIPT_URL: '${API}', PRACTICE_URL: '${API}', GOOGLE_CLIENT_ID: 'c', POLL_SECONDS: 3600, LIVE_URL: '' };` });
        if (fs.existsSync(f) && fs.statSync(f).isFile()) return route.fulfill({ status: 200, body: fs.readFileSync(f), contentType: f.endsWith('.html') ? 'text/html' : f.endsWith('.js') ? 'text/javascript' : undefined });
        return route.fulfill({ status: 404, body: '' }); }
      return route.fulfill({ status: 204, body: '' }); });
    await page.goto('http://app.test/index.html' + q); await page.waitForFunction(() => typeof STATE !== 'undefined' && STATE && STATE.events && ME, null, { timeout: 12000 }).catch(async e => { throw new Error(w + ' ' + z.tag + q + ': ' + errors.join(' ') + JSON.stringify(await page.evaluate(() => ({ st: !!STATE, ev: !!(STATE && STATE.events), me: !!ME, tx: document.body.innerText.slice(0, 200) })))); });
    await page.evaluate(() => { closeModal(); goTo('event', 'ev_r'); }); await page.waitForTimeout(800); return { page, errors };
  };
  const look = page => page.evaluate(() => { closeModal(); document.querySelectorAll('main details').forEach(d => { d.open = true; });
    const v = e => !!e && !e.hidden && e.getBoundingClientRect().height > 0, x = document.querySelector('main').innerText, b = document.querySelector('[data-act="salescreen"]'), r = b && b.getBoundingClientRect();
    return { simple: saleSimple(), btn: v(b) ? b.textContent.trim() : '', fits: !b || (r.left >= 0 && r.right <= innerWidth), money: /Profit|Loss|Cost of book/.test(document.querySelector('main').textContent), recon: v(document.getElementById('reconBar')) || v(document.querySelector('#invHeading .tl-recon')),
      addstock: [...document.querySelectorAll('#invHeading .tl-btn')].some(v), sell: [...document.querySelectorAll('main [data-act="sell"]')].some(v), cash: /My cash/i.test(x), spill: document.documentElement.scrollWidth > innerWidth + 1 }; });
  const press = async page => { await page.click('[data-act="salescreen"]'); await page.waitForTimeout(400); };
  for (const z of [{ tag: 'iPhone', w: 390, h: 844 }, { tag: 'Android', w: 360, h: 740 }, { tag: 'desktop', w: 1280, h: 900 }]) await Promise.all(Object.keys(who).map(async w => {
    const { page, errors } = await open(live, w, z, ''), full = await look(page), n = `${z.tag}, ${w}`;
    if (!has[w]) { ck(`${n}: no Sales Screen button`, !full.btn && !full.simple && !errors.length); return page.close(); }
    ck(`${n}: has the 🛒 Sales Screen button ${JSON.stringify(full)}`, /Sales Screen/.test(full.btn) && full.money === (w === 'owner') && full.fits && !full.spill);
    await press(page); const ss = await look(page);
    ck(`${n}: the Sales Screen shows selling and My cash, and no cost, profit, reconciling or book work ${JSON.stringify(ss)}`, ss.simple && ss.fits && ss.sell && ss.cash && !ss.money && !ss.recon && !ss.addstock && !ss.spill);
    if (SHOT) await page.screenshot({ path: `${SHOT}/ss-${z.tag}-${w}.png` });
    await page.locator('main [data-act="sell"]:visible').first().click(); await page.waitForTimeout(500);
    ck(`${n}: Sell opens`, await page.evaluate(() => !!document.querySelector('#modal') && document.querySelector('#modal').getBoundingClientRect().height > 0));
    await page.evaluate(() => closeModal());
    await page.reload(); await page.waitForFunction(() => typeof STATE !== 'undefined' && STATE && STATE.events && ME); await page.evaluate(() => { closeModal(); goTo('event', 'ev_r'); }); await page.waitForTimeout(700);
    ck(`${n}: still on it after a reload`, (await look(page)).simple);
    await press(page); const back = await look(page);
    ck(`${n}: ↩ Full Screen goes back as it was`, !back.simple && back.money === full.money && back.addstock === full.addstock && !errors.length); await page.close();
  }));
  await browser.close(); t.forEach(([n, ok]) => console.log((ok ? 'PASS ' : 'FAIL ') + n));
  const f = t.filter(x => !x[1]).length; console.log(f ? f + ' failed' : 'all ' + t.length + ' passed'); process.exitCode = f ? 1 : 0;
})().catch(e => { console.error('STOPPED', e); process.exit(1); });
