/* Optional, needs Playwright + Chromium: node test/browser-globalseller712.js
   b712 (Gita, 30 Dec 2026): the Global Seller at Global Level, on iPhone, Android and desktop sizes: no sales buttons (b732), sees only their
   own sales, transfers, and nothing bleeds; Global Level is as it was for the owner. */
const { chromium } = (()=>{ try{ return require('playwright'); }catch(e){ return require(require('child_process').execSync('npm root -g').toString().trim()+'/playwright'); } })();
const fs = require('fs'), path = require('path'), os = require('os'), ROOT = path.join(__dirname, '..');
require('child_process').execFileSync(process.execPath, [path.join(ROOT, 'server', 'build.cjs')], { stdio: 'ignore' });
const SHOT = process.env.SHOT || os.tmpdir(), API = 'http://api.test/';
const SIZES = [{ tag: 'iPhone', w: 390, h: 844, touch: true }, { tag: 'Android', w: 360, h: 740, touch: true }, { tag: 'desktop', w: 1280, h: 900 }];
(async () => {
  const quiet = console.log; console.log = () => {};
  const { DatabaseSync } = require('node:sqlite'), db = new DatabaseSync(':memory:');
  const exec = (sql, ...p) => { const st = db.prepare(sql); return /^\s*select/i.test(sql) ? st.all(...p) : (st.run(...p), []); };
  const { makeServer } = await import(path.join(ROOT, 'server', 'src', 'core.js'));
  const srv = makeServer({ exec, timeZone: 'UTC', fetchImpl: async () => { throw new Error('offline'); }, googleClientId: 'client-123', adminEmails: 'owner@example.com', practice: process.env.PRACTICE === '1' });
  await srv.warm(); console.log = quiet;
  const ask = async p => JSON.parse(await srv.request({ postData: { contents: JSON.stringify(p) } }));
  const session = email => { const s = 't_' + email.split('@')[0]; exec('INSERT OR REPLACE INTO session (token, email, exp, made) VALUES (?, ?, ?, ?)', s, email, Date.now() + 864e5, Date.now()); return s; };
  const own = session('owner@example.com');
  let SA = (await ask({ s: own, action: 'getState' })).state.activeSeason;
  const O = async p => { const r = await ask(Object.assign({ s: own, season: SA }, p)); if (!r.ok) throw new Error(p.action + ': ' + r.error); return r; };
  await O({ action: 'createRegion', regionId: 'rg_it', whLoc: 'wh_it', name: 'Italy', currencies: 'VND,EUR' });
  await O({ action: 'createRegion', regionId: 'rg_fr', whLoc: 'wh_fr', name: 'France', currencies: 'EUR' });
  await O({ action: 'createEvent', eventId: 'ev_r', name: 'Rome Ratha-yatra Festival at the Colosseum', regionId: 'rg_it' });
  await O({ action: 'createEvent', eventId: 'ev_m', name: 'Milan', regionId: 'rg_it' });
  await O({ action: 'createEvent', eventId: 'ev_p', name: 'Paris', regionId: 'rg_fr' });
  await O({ action: 'setPrices', regionId: 'rg_it', prices: { sr_en: { VND: 1250000 } } });
  for (const l of ['wh_it', 'wh_fr', 'ev_r', 'ev_m', 'ev_p']) await O({ action: 'setStockBulk', location: l, items: [{ bookId: 'sr_en', qty: 60 }], override: true });
  let k = 0; for (const l of ['ev_r', 'ev_m', 'ev_p']) for (const pending of [false, true])
    await O({ action: 'sell', saleId: 'B' + (++k), location: l, bookId: 'sr_en', name: 'Buyer ' + k, pending, legs: [{ type: 'Cash', cur: 'VND', amt: 1250000 }] });
  await O({ action: 'setStockBulk', season: 'HQ', location: 'wh_hq', items: [{ bookId: 'sr_en', qty: 90 }], override: true });
  await O({ action: 'setPrices', season: 'HQ', regionId: 'rg_hq', prices: { sr_en: { VND: 1250000, INR: 2500 } } });
  await O({ action: 'sell', season: 'HQ', saleId: 'HO', location: 'wh_hq', bookId: 'sr_en', name: 'Secret Buyer', legs: [{ type: 'Cash', cur: 'VND', amt: 7770000 }] });
  const t = [], errors = [], ok = (n, v, why) => t.push([n, !!v, why]);
  const browser = await chromium.launch();
  async function open(tok, z) {
    const ctx = await browser.newContext({ viewport: { width: z.w, height: z.h }, hasTouch: !!z.touch, isMobile: !!z.touch });
    await ctx.addInitScript(s => { localStorage.setItem('tbs_session', s); }, tok);
    const page = await ctx.newPage(); page.sent = [];
    page.on('pageerror', e => errors.push(tok + ' ' + z.tag + ': ' + e.message)); page.on('dialog', d => d.accept());
    await page.route('**/*', async route => {
      const url = route.request().url();
      if (url.startsWith(API)) { const body = await srv.request({ postData: { contents: route.request().postData() || '{}' } });
        try { page.sent.push([JSON.parse(route.request().postData()).action, JSON.parse(body)]); } catch (e) {}
        return route.fulfill({ status: 200, contentType: 'application/json', body, headers: { 'Access-Control-Allow-Origin': '*' } }); }
      if (url.startsWith('http://app.test/')) { const rel = new URL(url).pathname.replace(/^\/+/, '') || 'index.html';
        if (rel === 'config.js') return route.fulfill({ status: 200, contentType: 'text/javascript', body: `window.TBS_CONFIG = { APPS_SCRIPT_URL: '${API}', GOOGLE_CLIENT_ID: 'client-123', POLL_SECONDS: 3600, LIVE_URL: '', PRACTICE_URL: '' };` });
        const f = path.join(ROOT, rel);
        if (fs.existsSync(f) && fs.statSync(f).isFile()) return route.fulfill({ status: 200, body: fs.readFileSync(f), contentType: f.endsWith('.html') ? 'text/html' : 'text/javascript' });
        return route.fulfill({ status: 404, body: '' }); }
      return route.fulfill({ status: 204, body: '' }); });
    await page.goto('http://app.test/index.html');
    await page.waitForFunction(() => typeof STATE !== 'undefined' && STATE && ME && !STATE.loading, null, { timeout: 15000 }); await page.waitForTimeout(500);
    return page;
  }
  const wide = pg => pg.evaluate(() => [...document.querySelectorAll('#modal .m-body, #modal .m-foot, .tcard, #locTabs, main section.panel')].filter(e => e.offsetParent && e.scrollWidth > e.clientWidth + 1).map(e => e.id || e.className)
    .concat(document.documentElement.scrollWidth > innerWidth + 1 ? ['page'] : []).join());
  const shown = pg => pg.evaluate(() => ({ boxes: [...document.querySelectorAll('main section.panel')].filter(p => p.offsetParent).map(p => p.dataset.fold),
    sell: [...document.querySelectorAll('main .bk-btns [data-act="sell"]')].filter(b => b.offsetParent && !b.disabled).length, sales: [...document.querySelectorAll('main .hq-inv button, main .hq-inv [data-act]')].filter(b => b.offsetParent && /^(sell|preorder|donation|multi|hiddenpre|uncat|qr)$/.test(b.dataset.act || '')).map(b => b.dataset.act).join(), text: document.querySelector('main').innerText }));
  for (const z of SIZES) {
    const email = 'gs' + z.tag.toLowerCase() + '@example.com', n = z.tag + ': ';
    await O({ action: 'peopleAdd', email, name: 'Aman ' + z.tag, role: 'GS', placeId: '' });
    const pg = await open(session(email), z), press = async sel => { await pg.locator(sel).filter({ visible: true }).first()[z.touch ? 'tap' : 'click'](); await pg.waitForTimeout(500); };
    await pg.evaluate(() => switchSeason('HQ')); await pg.waitForFunction(() => isHQ() && !STATE.loading); await pg.waitForTimeout(900); await pg.mouse.move(z.w - 5, 500);
    let v = await shown(pg);
    ok(n + 'no sales button at Global Level', !v.sell && !v.sales, v.sales);
    ok(n + 'the Sales Log is there, the money boxes are not', v.boxes.includes('log') && !v.boxes.some(b => /sumCollBy|sumPayments|sumSalesBy/.test(b)), v.boxes.join());
    ok(n + 'nobody else’s sale or amount shows', !/Secret|7[.,]?770/.test(v.text)); ok(n + 'the page fits', !(await wide(pg)), await wide(pg));
    await pg.evaluate(() => document.querySelector('main .hq-inv .book .top').click()); await pg.waitForTimeout(400);
    ok(n + 'tapping a title opens no sale', !(await pg.evaluate(() => document.querySelector('#modal .m-foot') && document.querySelector('#modal').offsetParent)));
    const before = await pg.evaluate(() => STATE.sales.length);
    await srv.request({ postData: { contents: JSON.stringify({ s: session(email), season: 'HQ', action: 'sell', saleId: 'E' + z.w, location: 'wh_hq', bookId: 'sr_en', name: 'Earlier', legs: [{ type: 'Cash', cur: 'VND', amt: 1250000 }] }) } });
    await pg.evaluate(() => pull()); await pg.waitForTimeout(1200);
    v = await shown(pg); const st = await pg.evaluate(() => ({ n: STATE.sales.length, err: (document.querySelector('#modalErr') || {}).textContent || '', log: document.querySelector('#log').innerText, tot: document.querySelector('#totals').innerText }));
    ok(n + 'a sale already made stays in their log with Edit and Delete', st.n === before + 1 && /Edit/.test(st.log) && /Delete/.test(st.log), JSON.stringify(st).slice(0, 300));
    ok(n + 'My sales and My cash, no totals', /My sales/i.test(st.tot) && /My cash/i.test(st.tot) && !/Collections/i.test(st.tot), st.tot);
    ok(n + 'still fits with a long amount', !(await wide(pg)), await wide(pg));
    if (await pg.locator('#totals [data-act="handover"]').count()) { await press('#totals [data-act="handover"]'); ok(n + 'Hand your cash opens and fits', await pg.locator('#hoGo').count() && !(await wide(pg)), await wide(pg)); await pg.evaluate(() => closeModal()); } else ok(n + 'Hand your cash shows', false, st.tot);
    const sid = await pg.evaluate(() => STATE.sales[STATE.sales.length - 1].saleId);
    await press('#log [data-act="editsale"]'); ok(n + 'Edit opens', await pg.locator('#modal .m-foot .btn-primary').count()); await pg.evaluate(() => closeModal());
    const pend = await srv.request({ postData: { contents: JSON.stringify({ s: session(email), season: 'HQ', action: 'sell', saleId: 'P' + z.w, location: 'wh_hq', bookId: 'sr_en', name: 'Later', pending: true, dueAmt: 5, dueCur: 'VND', legs: [] }) } });
    await pg.evaluate(() => pull()); await pg.waitForTimeout(900);
    ok(n + 'a payment still to come shows a way to mark it paid', /Later|Pending/i.test(await pg.evaluate(() => document.querySelector('#log').innerText)) && JSON.parse(pend).ok, pend.slice(0, 100) + await pg.evaluate(() => document.querySelector('#log').innerText));
    await press('main [data-act="xfer"]'); await pg.waitForTimeout(600); ok(n + 'Transfer Stock opens and fits', await pg.evaluate(() => !!document.querySelector('#modal .m-foot')) && !(await wide(pg)), await wide(pg)); await pg.evaluate(() => closeModal());
    if (process.env.SHOT) await pg.screenshot({ path: path.join(SHOT, 'gs-' + z.tag + '.png'), fullPage: !!z.touch });
    await pg.evaluate(s => switchSeason(s), SA); await pg.waitForFunction(() => !isHQ() && !STATE.loading); await pg.evaluate(() => goTo('event', 'ev_r')); await pg.waitForTimeout(500);
    v = await shown(pg); const PR = true;   // b735: sells at every event and region, live and practice
    ok(n + 'at an event: ' + (PR ? 'sells' : 'books only, no selling') + ', nobody else’s sale', !!v.sell === PR && !/Buyer 1/.test(v.text), v.sell);
    if (PR) {
      ok(n + 'the event fits', !(await wide(pg)) || z.tag === 'desktop', await wide(pg));
      await press('main .bk-btns [data-act="sell"]:not([disabled])'); ok(n + 'the sale window at an event fits', !(await wide(pg)).replace('locTabs', ''), await wide(pg));
      const b4 = await pg.evaluate(() => STATE.sales.length); await press('#modal .m-foot .btn-primary'); await pg.waitForTimeout(1200);
      const e = await pg.evaluate(() => ({ n: STATE.sales.length, log: document.querySelector('#log').innerText, tot: document.querySelector('#totals').innerText }));
      ok(n + 'Record sale at an event: in their log with Edit and Delete, My cash, no totals', e.n === b4 + 1 && /Edit/.test(e.log) && /Delete/.test(e.log) && !/Buyer/.test(e.log) && /My cash/i.test(e.tot) && !/Collections/i.test(e.tot), JSON.stringify(e).slice(0, 300));
      await pg.evaluate(() => goTo('event', 'ev_p')); await pg.waitForTimeout(500); v = await shown(pg); ok(n + 'and at an event in another region', v.sell && !/Buyer/.test(v.text));
      await pg.evaluate(() => goTo('region', 'rg_it')); await pg.waitForTimeout(500); v = await shown(pg); ok(n + 'sells at a region, nobody else’s sale, and it fits', v.sell && !/Buyer/.test(v.text) && !(await wide(pg)).replace('locTabs', ''), await wide(pg));
      await press('main .bk-btns [data-act="sell"]:not([disabled])'); await press('#modal .m-foot .btn-primary'); await pg.waitForTimeout(1200);
      ok(n + 'a sale at a region is recorded', await pg.evaluate(() => STATE.sales.some(x => x.location === 'wh_it')) && !(await wide(pg)).replace('locTabs', ''), await wide(pg));
    }
    await pg.context().close();
  }
  const pg = await open(own, SIZES[2]); await pg.evaluate(() => switchSeason('HQ')); await pg.waitForFunction(() => isHQ() && !STATE.loading); await pg.waitForTimeout(900);
  let v = await shown(pg); ok('the owner’s Global Level: no sales button or tap, no Sales Log, all its money boxes', !v.sell && !v.sales && !v.boxes.includes('log') && v.boxes.includes('sumPayments'), v.boxes.join());
  await pg.evaluate(s => switchSeason(s), SA); await pg.waitForFunction(() => !isHQ() && !STATE.loading); await pg.evaluate(() => goTo('event', 'ev_r')); await pg.waitForTimeout(500);
  v = await shown(pg); ok('…and an event still sells and has its Sales Log', v.sell && v.boxes.includes('log'), v.boxes.join());
  ok('no page errors', !errors.length, errors.join(' | '));
  await browser.close(); let bad = 0;
  t.forEach(([n, x, w]) => { if (!x) bad++; console.log((x ? 'ok   ' : 'FAIL ') + n + (x ? '' : '  [' + w + ']')); });
  console.log(`${t.length - bad}/${t.length}`); process.exit(bad ? 1 : 0);
})().catch(e => { console.error('STOPPED', e); process.exit(1); });
