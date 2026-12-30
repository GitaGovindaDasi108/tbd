/* Optional, needs Playwright + Chromium: node test/browser-past727.js   (SHOT=dir keeps screenshots)
   b727 (Gita, 30 Dec 2026, 10:55 PM IST: "could you generate records here inside that app?"): a tour from before the app on every level:
   its totals, Net Sales, Sales Log to look at only, no cash or To Do of it, 2026 at Global Level and in Finance; nothing past the edge. */
const { chromium } = (()=>{ try{ return require('playwright'); }catch(e){ return require(require('child_process').execSync('npm root -g').toString().trim()+'/playwright'); } })();
const fs = require('fs'), path = require('path'), ROOT = path.join(__dirname, '..'), SHOT = process.env.SHOT || '', mk = require('./past727.js');
const SIZES = [{ tag: 'iPhone SE', w: 320, h: 568, touch: 1 }, { tag: 'Android', w: 360, h: 740, touch: 1 }, { tag: 'iPhone', w: 390, h: 844, touch: 1 }, { tag: 'desktop', w: 1280, h: 900 }];
(async () => {
  const quiet = console.log; console.log = () => {};
  const t = [], ck = (n, ok, why) => t.push([n + (ok || why === undefined ? '' : ' ' + JSON.stringify(why).slice(0, 600)), !!ok]);
  const X = await mk(true), { O } = X;
  const T = process.env.TOUR ? JSON.parse(fs.readFileSync(process.env.TOUR, 'utf8')) : mk.TOUR, S0 = (await O({ action: 'getState' })).state.activeSeason;
  await O({ action: 'saveSeason', seasonId: S0, name: 'Now \'27' });
  await O({ action: 'createRegion', season: S0, regionId: 'rg_n', whLoc: 'wh_n', name: 'Delhi', currencies: 'INR,USD' }); await O({ action: 'createEvent', season: S0, eventId: 'ev_n', name: 'Fair', regionId: 'rg_n' });
  await O({ action: 'placeMetaSet', kind: 'seasons', id: S0, from: '2026-12-20', to: '2027-02-10' });
  await O({ action: 'adjustStockBulk', season: S0, location: 'ev_n', items: [{ bookId: 'sr_en', delta: 9 }], override: true });
  await O({ action: 'sell', season: S0, saleId: 's1', location: 'ev_n', bookId: 'sr_en', qty: 1, legs: [{ type: 'Cash', cur: 'INR', amt: 500 }], name: 'A' });
  const r = await X.past(T); if (!r.ok) throw new Error(r.error); const SID = r.result.seasonId; console.log = quiet;
  const browser = await chromium.launch();
  const open = async z => { const ctx = await browser.newContext({ viewport: { width: z.w, height: z.h }, hasTouch: !!z.touch, isMobile: !!z.touch, deviceScaleFactor: SHOT ? 2 : 1 }), page = await ctx.newPage(); page.errs = [];
    await page.clock.install({ time: new Date('2026-12-30T23:30:00+05:30') });
    page.on('pageerror', e => page.errs.push(e.message)); page.on('dialog', d => d.accept()); await X.as('owner', { action: 'me' });
    await page.addInitScript(s => { localStorage.setItem('tbs_session', s); localStorage.setItem('practice:tbs_session', s); }, 'T-owner');
    await page.route('**/*', async route => { const u = route.request().url();
      if (u.startsWith('http://api.test/')) return route.fulfill({ status: 200, contentType: 'application/json', body: await X.srv.request({ postData: { contents: route.request().postData() || '{}' } }) });
      if (u.startsWith('http://app.test/')) { const rel = new URL(u).pathname.replace(/^\/+/, '') || 'index.html';
        if (rel === 'config.js') return route.fulfill({ status: 200, contentType: 'text/javascript', body: `window.TBS_CONFIG = { APPS_SCRIPT_URL: 'http://api.test/', PRACTICE_URL: 'http://api.test/', GOOGLE_CLIENT_ID: 'c', POLL_SECONDS: 3600 };` });
        const f = path.join(ROOT, rel); if (fs.existsSync(f) && fs.statSync(f).isFile()) return route.fulfill({ status: 200, body: fs.readFileSync(f), contentType: f.endsWith('.html') ? 'text/html' : f.endsWith('.js') ? 'text/javascript' : 'application/octet-stream' }); }
      return route.fulfill({ status: 204, body: '' }); });
    await page.goto('http://app.test/index.html?practice'); await page.waitForFunction(() => typeof ME !== 'undefined' && ME && STATE && STATE.events && !STATE.loading, null, { timeout: 30000 }); await page.waitForTimeout(600); return page; };
  const go = async (p, id, lvl, loc) => { await p.evaluate(i => switchSeason(i), id); await p.waitForFunction(i => STATE && STATE.activeSeason === i && !STATE.loading, id); await p.waitForTimeout(500);
    if (lvl) { await p.evaluate(([l, x]) => goTo(l, x), [lvl, loc]); await p.waitForTimeout(400); } };
  const txt = (p, sel) => p.evaluate(s => { const e = document.querySelector(s); return e && e.offsetParent !== null ? e.innerText.replace(/\s+/g, ' ').trim() : ''; }, sel);
  const fits = p => p.evaluate(() => { const vw = document.documentElement.clientWidth, bad = []; if (document.documentElement.scrollWidth > vw + 1) bad.push('page ' + document.documentElement.scrollWidth);
    document.querySelectorAll('.tcard, .stat-card, .log-item .li-row > *, .li-det, #yrBar, .fin-tile').forEach(e => { const r = e.getBoundingClientRect(); if (!r.width) return;
      let q = e.parentElement; while (q && q !== document.body) { if (/auto|scroll/.test(getComputedStyle(q).overflowX) && q.scrollWidth > q.clientWidth + 1) return; q = q.parentElement; }
      if (r.right > vw + 1 || r.left < -1 || (e.matches('.tcard,.fin-tile') && e.scrollWidth > e.clientWidth + 1)) bad.push(e.className + ' ' + Math.round(r.left) + '-' + Math.round(r.right) + ' ' + e.innerText.slice(0, 30)); }); return bad.slice(0, 6); });
  const shot = async (p, n, z) => { if (SHOT) await p.screenshot({ path: `${SHOT}/${n}-${z.w}.png`, fullPage: n !== 'log' }); }, own = T === mk.TOUR;
  for (const z of SIZES) { const G = z.tag + ': ', p = await open(z), fit = async n => { const f = await fits(p); ck(G + n + ': nothing cut or past the edge', !f.length, f); };
    if (own) { await go(p, S0); ck(G + 'this season has only its own', /^BIG BOOKS 1 ?SOLD/.test(await txt(p, '#totals')), await txt(p, '#totals')); }
    await go(p, SID); let x = await txt(p, '#totals'); await shot(p, 'season', z);
    if (own) ck(G + 'the season: books, collections, books’ cost, Net Sales', /^BIG BOOKS 17 ?SOLD/.test(x) && /₹1,610/.test(x) && /Expenses −₹206/.test(x) && /₹1,374/.test(x), x);
    await fit('season');
    await go(p, SID, 'region', await p.evaluate(() => STATE.regions[0].regionId)); await shot(p, 'region', z); await fit('region');
    ck(G + 'no cash of it anywhere', await p.evaluate(() => moneySales().length === 0 && STATE.events.every(e => cashBalance(e.eventId, 'INR') === 0) && !Object.keys(rasikaDue()).length && !document.querySelector('.tc-due')));
    ck(G + 'it says where it came from', /before the app/.test(await p.evaluate(() => document.body.innerText)));
    await go(p, SID, 'event', await p.evaluate(() => STATE.events.find(e => /Fair|Noida/.test(e.name)).eventId)); await fit('event');
    const rows = p.locator('#logList .log-item, .log-item'), n = await rows.count();
    if (own) ck(G + 'the Sales Log has a row for each sale, the gifts and a buyer’s two together', n === 7, n);
    const opened = await p.evaluate(() => { const o = []; [...new Set([...document.querySelectorAll('.log-item')].map(e => e.dataset.id))].slice(0, 80).forEach(id => { const e = document.querySelector('.log-item[data-id="' + id + '"] .li-row .li-book'); if (e) e.click(); }); return document.querySelectorAll('.log-item.open').length; });
    await p.waitForTimeout(300); if (SHOT) { await p.evaluate(() => { const e = document.querySelector('.log-item'); if (e) e.scrollIntoView({ block: 'start' }); }); await shot(p, 'log', z); } await fit('Sales Log opened');
    const btn = await p.evaluate(() => [...document.querySelectorAll('.log-item button')].filter(b => b.offsetParent && !/^\s*$/.test(b.innerText) && b.dataset.act !== 'expand').map(b => b.innerText));
    ck(G + 'opened, nothing to edit, delete, ship or issue', opened > 0 && !btn.length, [opened, btn]);
    if (own) ck(G + '…with the note, the buyer, the day only', await p.evaluate(() => { const s = [...document.querySelectorAll('.log-item')].map(e => e.innerText).join(' '); return /A note/.test(s) && /Buyer One/.test(s) && /28 Dec|Dec 28/.test(s) && !/\d\d:\d\d/.test(s); }));
    await go(p, await p.evaluate(() => HQ_ID)); const y = await p.evaluate(() => { let o = {}; withRollup(() => { o.all = tourSales().length; o.past = tourSales().filter(x => x.past).length; }); return o; });
    ck(G + 'Global Level counts it', y.past > 0 && y.all > y.past, y);
    ck(G + '…2026 can be chosen, not in 2027', await p.evaluate(() => [...document.querySelector('#yrShow').options].some(o => o.textContent === '2026')) && (!own || /BIG BOOKS 1 ?SOLD/.test(await txt(p, '#totals'))), await txt(p, '#totals'));
    await p.evaluate(() => { const s = document.querySelector('#yrShow'); s.value = 'y:2026'; s.dispatchEvent(new Event('change', { bubbles: true })); }); await p.waitForTimeout(500); await shot(p, 'global2026', z);
    if (own) ck(G + '…and 2026 has it', /BIG BOOKS 17 ?SOLD/.test(await txt(p, '#totals')), await txt(p, '#totals')); await fit('Global Level 2026');
    ck(G + '…no To Do from it', !/Old Tour|Book Tour '26/.test(await txt(p, '#hqTodoPanel')));
    await p.evaluate(() => finGo('overview', '')); await p.waitForSelector('#fpBody .fin-tiles'); await p.waitForTimeout(500);
    await p.evaluate(() => { const s = document.querySelector('#finShow'); s.value = [...s.options].find(o => o.textContent === '2026').value; s.dispatchEvent(new Event('change', { bubbles: true })); }); await p.waitForTimeout(600); await shot(p, 'finance2026', z);
    const c = await p.evaluate(() => { const a = finOverviewRows().total; return [a.cur.coll.INR || 0, a.cur.exp.INR || 0]; }); if (own) ck(G + 'Finance 2026: collections and expenses', JSON.stringify(c) === '[1610,206]', c); await fit('Finance');
    await p.evaluate(() => finGo('expenses', '')); await p.waitForTimeout(500); await shot(p, 'finexp', z); await fit('Finance expenses');
    ck(G + 'no errors', !p.errs.length, p.errs); await p.context().close(); }
  await browser.close(); const f = t.filter(x => !x[1]); t.forEach(x => { if (!x[1] || process.env.ALL) console.log((x[1] ? 'ok   ' : 'FAIL ') + x[0]); }); console.log(f.length ? f.length + ' of ' + t.length + ' failed' : 'All ' + t.length + ' passed'); process.exit(f.length ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
