/* Optional, needs Playwright + Chromium: node test/browser-rsdeliver578.js
   b578 (Gita, 25 Dec 2026: for Regional Sellers, no "Payment Pending" view and no "Paid" button for the pre-order
   spreadsheet, only Deliver). Their ordinary sales keep both, and so does every other role, or a Regional Seller who
   also has one there. On iPhone, Android and desktop sizes, the live app. */
const { chromium } = (()=>{ try{ return require('playwright'); }catch(e){ return require(require('child_process').execSync('npm root -g').toString().trim()+'/playwright'); } })();
const fs = require('fs'), path = require('path'), ROOT = path.join(__dirname, '..');
require('child_process').execFileSync(process.execPath, [path.join(ROOT, 'server', 'build.cjs')], { stdio: 'ignore' });
const SHOT = process.env.SHOT || '', API = 'http://api.test/';
const SIZES = [{ tag: 'iPhone SE', w: 320, h: 568, touch: true }, { tag: 'Android', w: 360, h: 740, touch: true }, { tag: 'iPhone', w: 390, h: 844, touch: true }, { tag: 'desktop', w: 1280, h: 900 }];
(async () => {
  const quiet = console.log; console.log = () => {};
  const { DatabaseSync } = require('node:sqlite'), db = new DatabaseSync(':memory:');
  const exec = (sql, ...p) => { const st = db.prepare(sql); return /^\s*select/i.test(sql) ? st.all(...p) : (st.run(...p), []); };
  const { makeServer } = await import(path.join(ROOT, 'server', 'src', 'core.js'));
  const srv = makeServer({ exec, timeZone: 'UTC', fetchImpl: async () => { throw new Error('offline'); }, googleClientId: 'client-123', adminEmails: 'owner@example.com' });
  await srv.warm(); console.log = quiet;
  const ask = async p => JSON.parse(await srv.request({ postData: { contents: JSON.stringify(p) } }));
  const session = email => { const s = 't_' + email.split('@')[0]; exec('INSERT OR REPLACE INTO session (token, email, exp, made) VALUES (?, ?, ?, ?)', s, email, Date.now() + 864e5, Date.now()); return s; };
  const own = session('owner@example.com');
  const SA = (await ask({ s: own, action: 'getState' })).state.activeSeason;
  const O = async p => { const r = await ask(Object.assign({ s: own, season: SA }, p)); if (!r.ok) throw new Error(p.action + ': ' + r.error); return r; };
  await O({ action: 'createRegion', regionId: 'rg_d', whLoc: 'wh_d', name: 'Delhi', currencies: 'VND,INR' });
  await O({ action: 'createEvent', eventId: 'ev_n', name: 'Noida', regionId: 'rg_d' });
  await O({ action: 'setPrices', regionId: 'rg_d', prices: { sr_en: { VND: 12500000 } } });
  await O({ action: 'setStockBulk', location: 'ev_n', items: [{ bookId: 'sr_en', qty: 60 }], override: true });
  const NAME = 'Tarangini Vrindavaneshvari Devi Dasi ';
  await O({ action: 'sell', saleId: 'Own1', location: 'ev_n', bookId: 'sr_en', name: 'Ordinary buyer', pending: true, legs: [{ type: 'Pending', cur: 'VND', amt: 12500000 }] });
  const key = (await O({ action: 'poSheetSet', seasonId: SA, bookId: 'sr_en', url: 'https://docs.google.com/spreadsheets/d/127x05oEh2nvcPjD9mheAhlIbAjy5_Fu7HqP3OcBI2gg/edit', title: 'Pre-orders' })).result.key;
  const rows = SIZES.flatMap((z, i) => [['One', '1'], ['Three', '3'], ['Later', '1'], ['Out', '70']].map(([n, q], j) => [`12/${j + 1}/2026 0${i}:01:35`, NAME + n + i, '+91 8377849423', q, 'Delhi', 'No', 'No']));
  const sy = await ask({ action: 'poSheetSync', key, header: ['Timestamp', 'Your Legal Name', 'Your Phone number', 'Number of books', 'I will pick up the book in this city', 'payment', 'Book Handed over'], rows }); if (!sy.ok) throw new Error(sy.error);
  const item = async n => (await O({ action: 'getState' })).state.poSheet.items.find(x => x.name === NAME + n);
  const ROLES = { S: 'ev_n', EL: 'ev_n', RS: 'rg_d', RL: 'rg_d', IN: 'rg_d' };
  const given = {};
  const give = async roles => { const email = roles.join('').toLowerCase() + '@example.com'; if (given[email]) return given[email];
    for (const r of roles) await O({ action: 'peopleAdd', email, name: roles.join(' ') + ' Devi Dasi', role: r, placeId: ROLES[r] }); return given[email] = session(email); };
  const t = [], ok = (n, v, why) => t.push([n, !!v, why]), errors = [];
  const browser = await chromium.launch();
  async function open(tok, z) {
    const ctx = await browser.newContext({ viewport: { width: z.w, height: z.h }, hasTouch: !!z.touch, isMobile: !!z.touch, deviceScaleFactor: 2 });
    await ctx.addInitScript(s => { localStorage.setItem('tbs_session', s); }, tok);
    const page = await ctx.newPage();
    page.on('pageerror', e => errors.push(tok + ' ' + z.tag + ': ' + e.message)); page.on('dialog', d => d.accept());
    await page.route('**/*', async route => {
      const url = route.request().url();
      if (url.startsWith(API)) return route.fulfill({ status: 200, contentType: 'application/json', body: await srv.request({ postData: { contents: route.request().postData() || '{}' } }), headers: { 'Access-Control-Allow-Origin': '*' } });
      if (url.startsWith('http://app.test/')) { const rel = new URL(url).pathname.replace(/^\/+/, '') || 'index.html';
        if (rel === 'config.js') return route.fulfill({ status: 200, contentType: 'text/javascript', body: `window.TBS_CONFIG = { APPS_SCRIPT_URL: '${API}', GOOGLE_CLIENT_ID: 'client-123', POLL_SECONDS: 3600, LIVE_URL: '', PRACTICE_URL: '' };` });
        const f = path.join(ROOT, rel);
        if (fs.existsSync(f) && fs.statSync(f).isFile()) return route.fulfill({ status: 200, body: fs.readFileSync(f), contentType: f.endsWith('.html') ? 'text/html' : 'text/javascript' });
        return route.fulfill({ status: 404, body: '' }); }
      return route.fulfill({ status: 204, body: '' }); });
    await page.goto('http://app.test/index.html');
    await page.waitForFunction(() => typeof STATE !== 'undefined' && STATE && ME && !STATE.loading, null, { timeout: 15000 });
    await page.evaluate(() => goTo('event', 'ev_n')); await page.waitForTimeout(500);
    return page;
  }
  /* What the event shows of the sheet's pre-orders and of an ordinary unpaid sale. */
  const see = page => page.evaluate(() => { const rows = q => [...document.querySelectorAll(q + ' .log-item')].filter(x => x.offsetParent), sheet = x => /Tarangini/.test(x.innerText);
    const btn = (l, a) => l.filter(x => x.querySelector(`[data-act="${a}"]`)).length, pend = rows('#pendingList'), pre = rows('#preList').filter(sheet), log = rows('#log').filter(sheet);
    return { role: actingRole(), pendSheet: pend.filter(sheet).length, pendOwn: btn(pend.filter(x => !sheet(x)), 'markpaid'), pre: pre.length, prePaid: btn(pre, 'markpaid'), preDeliver: btn(pre, 'deliver'), log: log.length, logPaid: btn(log, 'markpaid'),
      rep: (buildReport('pending', { sheetPo: true }).match(/Total - (\d+)/) || [])[1] || '0' }; });
  const spill = page => page.evaluate(() => { const vw = document.documentElement.clientWidth; return [...document.querySelectorAll('#todoPanel *, #modal *, section[data-fold="log"] *')].filter(e => { const r = e.getBoundingClientRect(); return r.width && e.offsetParent && (r.right > vw + 1 || r.left < -1); }).map(e => e.className || e.tagName).slice(0, 5); });
  const J = JSON.stringify, rs = await give(['RS']);
  for (const [i, z] of SIZES.entries()) {
    const page = await open(rs, z), n = z.tag + ', Regional Seller: ', W = ms => page.waitForTimeout(ms || 500); let v = await see(page);
    ok(n + 'every spreadsheet pre-order has Deliver and none has Paid', v.role === 'RS' && v.pre >= 4 && v.preDeliver === v.pre && !v.prePaid, J(v));
    ok(n + 'none in Pending Payments, nor in its 📋; an ordinary unpaid sale stays, with Paid', !v.pendSheet && v.pendOwn === 1 && v.rep === '1', J(v));
    ok(n + 'nothing off the screen', !(await spill(page)).length, J(await spill(page)));
    if (SHOT) await page.locator('#todoPanel').screenshot({ path: `${SHOT}/rs-todo-${z.w}.png` });
    const go = async who => { await page.locator('#preList .log-item', { hasText: who + i }).locator('[data-act="deliver"]').click(); await W(300); };
    const cash = async () => { await page.evaluate(() => { const s = document.querySelector('#mpType'); s.value = [...s.options].find(o => /cash/i.test(o.value)).value; }); await page.click('#mpSave'); await W(700); };
    for (const [who, q] of [['One', 1], ['Three', 3]]) { await go(who); ok(n + 'Deliver asks the payment type and fits', !(await spill(page)).length && await page.isVisible('#mpSave'), J(await spill(page)));
      await cash(); const x = await item(who + i); ok(n + `${q} delivered and paid in one go`, x.handed === q && x.paid === q, J(x)); }
    await go('Later'); await page.click('#mpLater'); await W(700); const x = await item('Later' + i); v = await see(page);
    ok(n + '"Not paid yet": delivered, still owed, and out of their To Do', x.handed === 1 && x.paid === 0 && !v.pendSheet && !v.prePaid, J([x, v]));
    ok(n + '…it is in the Sales Log, with no Paid button', v.log === i + 1 && !v.logPaid, J(v));
    await go('Out'); await page.click('#mpLater'); await W(500); const m = await page.evaluate(() => document.querySelector('#modal').innerText);
    ok(n + 'too few there: Hand Over says not paid yet, and names no Mark paid', /Hand Over/.test(m) && /not paid yet/.test(m) && !/Mark paid/.test(m), m); await page.evaluate(() => closeModal());
    await page.context().close();
  }
  // Everyone else, and a Regional Seller with another role there, as before (each kept with b568's rule).
  const open0 = SIZES.length;   // one "Out" left of each size, and one "Later" delivered and unpaid
  for (const roles of [['S'], ['EL'], ['EL', 'RS'], ['S', 'RS'], ['RL', 'RS'], ['RL']]) {
    const page = await open(await give(roles), SIZES[2]), v = await see(page);
    ok(roles.join(' + ') + ': Paid, Pending Payments and Deliver all still there', v.pendSheet === 2 * open0 && v.pre === open0 && v.prePaid === open0 && v.preDeliver === open0 && v.logPaid === open0, J(v)); await page.context().close();
  }
  { const page = await open(await give(['RS', 'IN']), SIZES[2]), v = await see(page);
    ok('RS + Inventory: only Deliver, as Regional Seller alone', !v.pendSheet && !v.prePaid && v.preDeliver === open0 && !v.logPaid, J(v)); await page.context().close(); }
  { const page = await open(await give(['RL']), SIZES[2]); await page.evaluate(() => goTo('region', 'rg_d')); await page.waitForTimeout(400);
    const b = page.locator('#pendingList .log-item', { hasText: 'Later0' }).locator('[data-act="markpaid"]'); ok('the Regional Lead has the one delivered unpaid, at the region', await b.count() === 1);
    await b.click(); await page.waitForTimeout(300); await page.evaluate(() => { const s = document.querySelector('#mpType'); s.value = [...s.options].find(o => /cash/i.test(o.value)).value; }); await page.click('#mpSave'); await page.waitForTimeout(700);
    ok('…and marks it paid', (await item('Later0')).paid === 1); await page.context().close(); }
  await browser.close();
  ok('no errors on any page', !errors.length, errors.slice(0, 5).join(' | '));
  t.forEach(([nm, v, why]) => console.log((v ? 'PASS ' : 'FAIL ') + nm + (v || !why ? '' : ' — ' + why)));
  const bad = t.filter(x => !x[1]).length; console.log(bad ? bad + ' of ' + t.length + ' failed' : 'all ' + t.length + ' passed'); process.exitCode = bad ? 1 : 0;
})().catch(e => { console.error('STOPPED', e); process.exit(1); });
