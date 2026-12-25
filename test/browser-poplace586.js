/* Optional, needs Playwright + Chromium: node test/browser-poplace586.js
   b586 (Gita, 25 Dec 2026: "When I am anywhere in Delhi, I should only see Delhi Pre-Orders from the pre-order
   spreadsheet"): the place decides, whoever is looking. The owner, an App Developer, a Season Lead, a Regional Lead and
   sellers, at Delhi, its warehouse and its event, and at a Mumbai event; the season and Global Level keep them all.
   iPhone, Android and desktop sizes, the live app. */
const { chromium } = (()=>{ try{ return require('playwright'); }catch(e){ return require(require('child_process').execSync('npm root -g').toString().trim()+'/playwright'); } })();
const fs = require('fs'), path = require('path'), ROOT = path.join(__dirname, '..'), API = 'http://api.test/', SHOT = process.env.SHOT || '';
require('child_process').execFileSync(process.execPath, [path.join(ROOT, 'server', 'build.cjs')], { stdio: 'ignore' });
const SIZES = [{ tag: 'iPhone', w: 390, h: 844, touch: true }, { tag: 'Android', w: 360, h: 740, touch: true }, { tag: 'desktop', w: 1280, h: 900 }];
(async () => {
  const quiet = console.log; console.log = () => {};
  const { DatabaseSync } = require('node:sqlite'), db = new DatabaseSync(':memory:');
  const exec = (sql, ...p) => { const st = db.prepare(sql); return /^\s*select/i.test(sql) ? st.all(...p) : (st.run(...p), []); };
  const { makeServer } = await import(path.join(ROOT, 'server', 'src', 'core.js'));
  const srv = makeServer({ exec, timeZone: 'UTC', fetchImpl: async () => { throw new Error('offline'); }, googleClientId: 'client-123', adminEmails: 'owner@example.com' });
  await srv.warm(); console.log = quiet;
  const ask = async p => JSON.parse(await srv.request({ postData: { contents: JSON.stringify(p) } }));
  const session = email => { const s = 't_' + email.split('@')[0]; exec('INSERT OR REPLACE INTO session (token, email, exp, made) VALUES (?, ?, ?, ?)', s, email, Date.now() + 864e5, Date.now()); return s; };
  const own = session('owner@example.com'), SA = (await ask({ s: own, action: 'getState' })).state.activeSeason;
  const O = async p => { const r = await ask(Object.assign({ s: own, season: SA }, p)); if (!r.ok) throw new Error(p.action + ': ' + r.error); return r; };
  for (const [r, n] of [['de', 'Delhi'], ['mu', 'Mumbai']]) await O({ action: 'createRegion', regionId: 'rg_' + r, whLoc: 'wh_' + r, name: n, currencies: 'INR' });
  await O({ action: 'createEvent', eventId: 'ev_n', name: 'Noida', regionId: 'rg_de' });
  await O({ action: 'createEvent', eventId: 'ev_b', name: 'Bandra', regionId: 'rg_mu' });
  await O({ action: 'setStockBulk', location: 'ev_n', items: [{ bookId: 'sr_en', qty: 50 }], override: true });
  await O({ action: 'getState', season: 'HQ' });
  const KEY = (await O({ action: 'poSheetSet', seasonId: SA, bookId: 'sr_en', url: 'https://docs.google.com/spreadsheets/d/127x05oEh2nvcPjD9mheAhlIbAjy5_Fu7HqP3OcBI2gg/edit', title: 'Pre-orders' })).result.key;
  const H = ['Timestamp', 'Your Legal Name', 'Your Email', 'Your Phone number', 'Number of books', 'I will pick up the book in this city', 'payment', 'Book Handed over'];
  const rows = []; for (let i = 0; i < 24; i++) rows.push([`12/3/2026 1:${10 + i}:00`, 'Dev' + i, `d${i}@x.com`, '+91 8377849423', '1', 'Delhi', 'yes', 'No']);
  rows.push(['12/3/2026 2:00:00', 'Mira Vrindavaneshvari Devi Dasi', 'm@x.com', '2', '2', 'Mumbai', 'No', 'No'], ['12/3/2026 3:00:00', 'Tarangini', 's@x.com', '3', '1', 'Assam', 'No', 'No']);
  const y = await ask({ action: 'poSheetSync', key: KEY, header: H, rows }); if (!y.ok) throw new Error(y.error);
  const toks = { owner: own };
  for (const [n, role, placeId] of [['dev', 'AD', ''], ['season', 'SL', SA], ['lead', 'RL', 'rg_de'], ['seller', 'S', 'ev_n'], ['regsell', 'RS', 'rg_de']]) {
    await O({ action: 'peopleAdd', email: n + '@example.com', name: n, role, placeId }); toks[n] = session(n + '@example.com'); }
  const t = [], errors = [], browser = await chromium.launch();
  let next = 0;
  for (const z of SIZES.filter(z => !process.env.SIZE || z.tag === process.env.SIZE)) for (const who of Object.keys(toks)) {
    const ok = (n, v, why) => t.push([`${z.tag}, ${who}: ${n}`, !!v, why]);
    const ctx = await browser.newContext({ viewport: { width: z.w, height: z.h }, hasTouch: !!z.touch, isMobile: !!z.touch, deviceScaleFactor: 2 });
    await ctx.addInitScript(s => { localStorage.setItem('tbs_session', s); }, toks[who]);
    const page = await ctx.newPage(); page.on('pageerror', e => errors.push(who + ' ' + z.tag + ': ' + e.message)); page.on('dialog', d => d.accept());
    await page.route('**/*', async route => { const url = route.request().url();
      if (url.startsWith(API)) return route.fulfill({ status: 200, contentType: 'application/json', body: await srv.request({ postData: { contents: route.request().postData() || '{}' } }), headers: { 'Access-Control-Allow-Origin': '*' } });
      if (url.startsWith('http://app.test/')) { const rel = new URL(url).pathname.replace(/^\/+/, '') || 'index.html';
        if (rel === 'config.js') return route.fulfill({ status: 200, contentType: 'text/javascript', body: `window.TBS_CONFIG = { APPS_SCRIPT_URL: '${API}', GOOGLE_CLIENT_ID: 'client-123', POLL_SECONDS: 3600, LIVE_URL: '', PRACTICE_URL: '' };` });
        const f = path.join(ROOT, rel);
        if (fs.existsSync(f) && fs.statSync(f).isFile()) return route.fulfill({ status: 200, body: fs.readFileSync(f), contentType: f.endsWith('.html') ? 'text/html' : 'text/javascript' });
        return route.fulfill({ status: 404, body: '' }); }
      return route.fulfill({ status: 204, body: '' }); });
    await page.goto('http://app.test/index.html');
    await page.waitForFunction(() => typeof STATE !== 'undefined' && STATE && ME && !STATE.loading, null, { timeout: 15000 }); await page.waitForTimeout(500);
    const wide = who === 'owner' || who === 'dev' || who === 'season';
    const at = async (kind, id) => { await page.evaluate(([k, i]) => goTo(k, i), [kind, id]); await page.waitForTimeout(400);
      return page.evaluate(() => ({ lvl: CUR_LEVEL, n: [...document.querySelectorAll('#preList .log-item, #pendingList .log-item')].filter(x => x.offsetParent).map(x => x.innerText.replace(/\s+/g, ' ')), rep: buildReport('prepeople', { sheetPo: true }) + buildReport('pending', { sheetPo: true }) })); };
    const bad = (r, no) => JSON.stringify(r.n.filter(x => no.test(x)).concat(r.rep.split('\n').filter(x => no.test(x))));
    const only = (r, yes, no) => r.n.some(x => yes.test(x)) && !r.n.some(x => no.test(x)) && yes.test(r.rep) && !no.test(r.rep);
    const DE = /Dev\d/, OTHER = /Mira|Tarangini/;
    const noi = await at('event', 'ev_n');
    ok('Noida lists only Delhi’s, its 📋 too', noi.lvl === 'event' && only(noi, DE, OTHER), bad(noi, OTHER));
    const spill = await page.evaluate(() => { const vw = document.documentElement.clientWidth; return [...document.querySelectorAll('#todoPanel *')].filter(e => { const r = e.getBoundingClientRect(); return r.width && (r.right > vw + 1 || r.left < -1); }).map(e => e.className || e.tagName).slice(0, 5); });
    ok('nothing in To Do runs off the screen', !spill.length, JSON.stringify(spill));
    if (SHOT && who === 'owner') { await page.locator('#todoPanel').scrollIntoViewIfNeeded(); await page.screenshot({ path: `${SHOT}/noida-${z.w}.png` }); }
    const name = 'Dev' + next++, card = page.locator('#preList .log-item').filter({ hasText: new RegExp(name + '(?!\\d)') });
    await card.locator('[data-act="deliver"]').click(); await page.waitForTimeout(700);
    ok('Deliver works there and it leaves the list', await card.count() === 0 && (await ask({ s: own, season: SA, action: 'getState' })).state.poSheet.items.find(x => x.name === name).handed === 1);
    if (who !== 'seller' && who !== 'regsell') {
      const reg = await at('region', 'rg_de'); ok('the Delhi region page lists only Delhi’s', reg.lvl === 'region' && only(reg, DE, OTHER), bad(reg, OTHER));
      const wh = await at('event', 'wh_de'); ok('Delhi’s warehouse page too', only(wh, DE, OTHER), bad(wh, OTHER));
    }
    if (wide) {
      const mu = await at('event', 'ev_b'); ok('Bandra lists only Mumbai’s', only(mu, /Mira/, /Dev\d|Tarangini/), bad(mu, /Dev\d|Tarangini/));
      const se = await at('season', ''); ok('the season page still has Delhi’s and Mumbai’s', se.n.some(x => DE.test(x)) && se.n.some(x => /Mira/.test(x)), se.lvl + JSON.stringify(se.n.slice(-4)));
    }
    await ctx.close();
  }
  await browser.close();
  t.push(['no errors', !errors.length, errors.join(' | ')]);
  t.forEach(([n, ok, why]) => console.log((ok ? 'PASS ' : 'FAIL ') + n + (ok || why === undefined ? '' : ' — ' + why)));
  const bad = t.filter(x => !x[1]).length; console.log(bad ? bad + ' failed' : 'all ' + t.length + ' passed'); process.exitCode = bad ? 1 : 0;
})().catch(e => { console.error('STOPPED', e); process.exit(1); });
