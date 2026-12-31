/* Optional, needs Playwright + Chromium: node test/browser-years716.js   (SHOT=dir keeps screenshots, ONLY=390 runs one size)
   b716 (Gita, 29 Dec 2026, 11:01 PM IST: "New Year - New Financial Year"): 2027 shown fresh on the sales pages, in the Sales Log and in
   Finance, 2026 under Show; what is pending from 2026 still shown; "See it as 1 January 2027" in practice until the day. */
const { chromium } = (()=>{ try{ return require('playwright'); }catch(e){ return require(require('child_process').execSync('npm root -g').toString().trim()+'/playwright'); } })();
const fs = require('fs'), path = require('path'), ROOT = path.join(__dirname, '..'), SHOT = process.env.SHOT || '', ONLY = Number(process.env.ONLY) || 0;
const mk = require('./years716.js');
const SIZES = [{ tag: 'iPhone SE', w: 320, h: 568, touch: 1 }, { tag: 'Android', w: 360, h: 740, touch: 1 }, { tag: 'iPhone', w: 390, h: 844, touch: 1 }, { tag: 'tablet', w: 820, h: 1180, touch: 1 }, { tag: 'desktop', w: 1280, h: 900 }].filter(z => !ONLY || z.w === ONLY);
(async () => {
  const quiet = console.log; console.log = () => {};
  const fill = async practice => {
    const X = await mk(practice), { O, S } = X;
    await O({ action: 'peopleAdd', email: 'dev@example.com', name: 'Deva Dasa', role: 'AD', placeId: '' });
    // Kartika '26: 1,000 in, 200 pending. Year-Round: 300 in 2026 with 50 pending, 70 on 30 December (2027 in the preview). Book Tour '27: 500 in December.
    await X.sell(S.K, 'ev_m', 1000, '2026-10-20T10:00:00Z'); await X.owe(S.K, 'ev_m', 200, '2026-10-21T10:00:00Z');
    await X.sell(S.Y, 'wh_d', 300, '2026-08-10T10:00:00Z'); await X.owe(S.Y, 'wh_d', 50, '2026-11-10T10:00:00Z'); await X.sell(S.Y, 'wh_d', 70, '2026-12-30T06:00:00Z');
    await X.sell(S.B, 'ev_w', 500, '2026-12-26T10:00:00Z');
    await X.cost(S.K, 'rg_v', 'Xk716aa', 40, '2026-10-22'); await X.cost(S.K, 'rg_v', 'Xk716bb', 400, '2026-10-23', 'reimburse');
    await X.cost(S.Y, 'rg_d', 'Xy716aa', 30, '2026-06-01'); await X.cost(S.B, 'rg_p', 'Xb716aa', 60, '2026-12-27');
    return X; };
  const X = await fill(true), { O, S } = X, X2 = await fill(false);
  console.log = quiet;
  const browser = await chromium.launch(), PREV = [], t = [], ck = (n, ok, why) => t.push([n + (ok || why === undefined ? '' : ' ' + JSON.stringify(why)), !!ok]);
  const open = async (z, srv, q, when) => {
    const ctx = await browser.newContext({ viewport: { width: z.w, height: z.h }, hasTouch: !!z.touch, isMobile: !!z.touch, deviceScaleFactor: SHOT ? 2 : 1 }), page = await ctx.newPage(); page.errs = [];
    await page.clock.install({ time: new Date(when || '2026-12-30T10:00:00+05:30') });
    page.on('pageerror', e => page.errs.push(e.message)); page.on('dialog', d => d.accept());
    await srv.as('owner', { action: 'me' });
    await page.addInitScript(s => { localStorage.setItem('tbs_session', s); localStorage.setItem('practice:tbs_session', s); }, 'T-owner');
    await page.route('**/*', async route => { const u = route.request().url();
      if (u.startsWith('http://api.test/')) return route.fulfill({ status: 200, contentType: 'application/json', body: await srv.srv.request({ postData: { contents: route.request().postData() || '{}' } }) });
      if (u.startsWith('http://app.test/')) { const rel = new URL(u).pathname.replace(/^\/+/, '') || 'index.html';
        if (rel === 'config.js') return route.fulfill({ status: 200, contentType: 'text/javascript', body: `window.TBS_CONFIG = { APPS_SCRIPT_URL: 'http://api.test/', PRACTICE_URL: 'http://api.test/', GOOGLE_CLIENT_ID: 'c' };` });
        const f = path.join(ROOT, rel); if (fs.existsSync(f) && fs.statSync(f).isFile()) return route.fulfill({ status: 200, body: fs.readFileSync(f), contentType: f.endsWith('.html') ? 'text/html' : f.endsWith('.js') ? 'text/javascript' : 'application/octet-stream' }); }
      return route.fulfill({ status: 204, body: '' }); });
    await page.goto('http://app.test/index.html' + (q || '')); await page.waitForFunction(() => typeof ME !== 'undefined' && ME && STATE && STATE.events && !STATE.loading, null, { timeout: 30000 });
    await page.waitForTimeout(600); return page; };
  const go = async (p, id, lvl, loc) => { await p.evaluate(i => switchSeason(i), id); await p.waitForFunction(i => STATE && STATE.activeSeason === i && !STATE.loading, id); await p.waitForTimeout(500);
    if (lvl) { await p.evaluate(([l, x]) => goTo(l, x), [lvl, loc]); await p.waitForTimeout(400); } };
  // Chosen as a person does: open the searchable box, tap the line.
  const show = async (p, sel, label) => { const bx = p.locator(sel).locator('xpath=preceding-sibling::*[contains(@class,"ss-box")][1]'); await bx.locator('.pp-in').click(); await p.waitForTimeout(150);
    await bx.locator('.pp-row', { hasText: label }).first().click(); await p.waitForTimeout(500); };
  const opts = (p, sel) => p.evaluate(s => { const e = document.querySelector(s); return e ? [...e.options].map(o => o.textContent + (o.selected ? '*' : '')) : null; }, sel);
  const txt = (p, sel) => p.evaluate(s => { const e = document.querySelector(s); return e && e.offsetParent !== null ? e.innerText.replace(/\s+/g, ' ').trim() : ''; }, sel);
  const fits = p => p.evaluate(() => { const vw = document.documentElement.clientWidth, bad = [];
    if (document.documentElement.scrollWidth > vw + 1) bad.push('page ' + document.documentElement.scrollWidth + '>' + vw);
    document.querySelectorAll('#yrBar, #yrBar *, .pb-yr, .fp-h, .fp-h *, .fin-filters > *, .log-tools *, .tc-yr, .tc-yr *, .fin-old, .yr-h').forEach(e => { if (!e.offsetHeight || e.closest('.pp-list')) return; const r = e.getBoundingClientRect();
      if (r.right > vw + 1 || r.left < -1) bad.push((e.id || e.className) + ' ' + Math.round(r.left) + '-' + Math.round(r.right)); });
    document.querySelectorAll('.tcard, .fin-tile').forEach(e => { if (e.offsetHeight && e.scrollWidth > e.clientWidth + 1) bad.push('cut ' + e.innerText.slice(0, 40)); });
    return bad.slice(0, 6); });
  const shot = async (p, n, z) => { if (SHOT) await p.screenshot({ path: `${SHOT}/${n}-${z.w}.png` }); };
  await Promise.all(SIZES.map(async z => { const T = z.tag + ': ', p = await open(z, X, '?practice');
    const HQ = await p.evaluate(() => HQ_ID);
    await go(p, HQ); await shot(p, 'global', z);
    const o = await opts(p, '#yrShow');
    // b731 (Gita's live note, 31 Dec): Current Season, Previous Season, the years, Custom Dates; the months and All time are gone.
    ck(T + 'Global Level opens on 2027, with every choice', o && o[0] === 'Current Season (Book Tour \'27)' && /^Previous Season \(/.test(o[1]) && JSON.stringify(o.slice(2)) === JSON.stringify(['2027*', '2026', 'Custom Dates']), o);
    ck(T + '…books sold: Book Tour\'s and 30 December\'s', /^2/.test((await txt(p, '#totals .tc-book .value'))), await txt(p, '#totals'));
    ck(T + '…pending from 2026 on its own line', /From 2026: ?₹250/.test(await txt(p, '#totals .pend')), await txt(p, '#totals .pend'));
    let f = await fits(p); ck(T + '…nothing cut or past the edge', !f.length, f);
    const seen = async k => { await show(p, '#yrShow', k); return p.evaluate(() => [Number(document.querySelector('#totals .tc-book .value').textContent.match(/\d+/)[0]), withR()]); function withR() {} };
    await p.evaluate(() => { window.withR = () => { let v; withRollup(() => { v = yrRun(() => tourSales().filter(received).reduce((n, x) => n + Number(x.p1amt || 0), 0)); }); return v; }; });
    ck(T + 'Show: 2026', JSON.stringify(await seen('2026')) === '[4,1300]', await p.evaluate(() => withR())); await shot(p, 'global-2026', z);
    // b738 (Gita, 31 Dec: "Anything in the Book Tour 2027 season shouldn't show in 2026"): no Book Tour '27 row, To Do line or parcel under 2026.
    const rowsOf = () => p.evaluate(() => [[...document.querySelectorAll('#hqCollBy tbody th')].map(e => e.textContent.trim()), [...document.querySelectorAll('#hqSalesBy .sbr-region')].map(e => e.textContent.trim().split('\n')[0].trim()), document.querySelector('#hqTodoBody').textContent + document.querySelector('#transitList').textContent]);
    let rw = await rowsOf(); ck(T + 'under 2026 no Book Tour \'27 in the season tables, To Do or Books in Transit (b738)', !rw[0].some(t => /Book Tour/.test(t)) && rw[0].some(t => /Kartika/.test(t)) && !rw[1].some(t => /Book Tour/.test(t)) && !/Book Tour/.test(rw[2]), rw);
    ck(T + 'Show: Current Season', JSON.stringify(await seen('Current Season')) === '[1,500]', await p.evaluate(() => withR()));
    PREV.push(JSON.stringify(await seen('Previous Season')));
    await show(p, '#yrShow', 'Custom Dates'); f = await fits(p); ck(T + 'Custom Dates: From and To show, nothing past the edge', await p.evaluate(() => !!document.querySelector('#yrBar #yrFrom') && !!document.querySelector('#yrBar #yrTo')) && !f.length, f);
    await p.evaluate(() => { const a = document.querySelector('#yrFrom'), b = document.querySelector('#yrTo'); a.value = '2026-12-01'; a.dispatchEvent(new Event('change', { bubbles: true })); b.value = '2026-12-31'; b.dispatchEvent(new Event('change', { bubbles: true })); }); await p.waitForTimeout(500);
    const cd = await p.evaluate(() => [Number(document.querySelector('#totals .tc-book .value').textContent.match(/\d+/)[0]), withR()]);
    ck(T + 'Custom Dates 1 to 31 December (as Last month was)', JSON.stringify(cd) === '[2,570]', cd); await shot(p, 'global-dates', z);
    await show(p, '#yrShow', '2027');
    const rep = await p.evaluate(() => { let r; withRollup(() => { r = buildReport(''); }); return r; });
    ck(T + 'the WhatsApp report says 2027 and has 2027\'s money', /Totals - 2027\*/.test(rep) && /570/.test(rep) && !/1,?870/.test(rep), rep.slice(0, 400));
    // b734 (Gita's live note and card, 31 Dec): at Global Level the To Do follows Show; under 2027 what is open from 2026 stays, under "2026".
    const td = () => p.evaluate(() => [TODO_LISTS.pending.length, [...document.querySelectorAll('#pendingList .yr-h')].map(e => e.textContent).join()]);
    let tq = await td(); ck(T + 'Global To Do under 2027: 2026\'s pending payment stays, under "2026"', tq[0] >= 1 && tq[1] === '2026', tq);
    const far = await p.evaluate(() => { const e = document.querySelector('#pendingList .td-far'); return e ? [e.innerText.replace(/\s+/g, ' '), !!e.querySelector('[data-act="ntgo"]')] : null; });
    ck(T + '…a line with the title, buyer, place (Region - Season), what is owed and Go', far && /\(Year-Round '26\)|\(Delhi - Year-Round '26\)/.test(far[0]) && /₹\s?\d/.test(far[0]) && far[1], far);
    f = await fits(p); const ff = await p.evaluate(() => [...document.querySelectorAll('#pendingList .td-far, #pendingList .td-far *')].filter(e => { const r = e.getBoundingClientRect(); return e.offsetHeight && (r.right > document.documentElement.clientWidth + 1 || r.left < -1); }).length);
    ck(T + '…inside the screen', !ff, ff);
    await p.evaluate(() => document.querySelector('#pendingList .td-far [data-act="ntgo"]').click()); await p.waitForFunction(i => STATE && STATE.activeSeason === i && !STATE.loading, S.Y, { timeout: 15000 }).catch(() => {});
    ck(T + '…Go opens the place where it was sold', await p.evaluate(() => STATE.activeSeason) === S.Y, await p.evaluate(() => [STATE.activeSeason, CUR_LEVEL]));
    await go(p, HQ);
    await show(p, '#yrShow', 'Current Season'); tq = await td(); ck(T + '…under Book Tour \'27 (Current Season) it is not there', tq[0] === 0, tq);
    await show(p, '#yrShow', '2026'); tq = await td(); ck(T + '…under 2026 it is, with no heading', tq[0] >= 1 && tq[1] === '', tq);
    await show(p, '#yrShow', '2027');
    await go(p, S.K); ck(T + 'Kartika \'26 opens on 2026', (await opts(p, '#yrShow'))[0] === '2026*' && /^2/.test(await txt(p, '#totals .tc-book .value')), await opts(p, '#yrShow'));
    await go(p, S.B); ck(T + 'Book Tour \'27: December counts as 2027', (await opts(p, '#yrShow'))[0] === '2027*' && /^1/.test(await txt(p, '#totals .tc-book .value')), await txt(p, '#totals'));
    await go(p, S.Y, 'region', 'rg_d');
    const yr = await p.evaluate(() => [...document.querySelectorAll('#log > *')].map(e => e.classList.contains('yr-h') ? '#' + e.textContent : 'x').join(' '));
    ck(T + 'Year-Round\'s Sales Log is under 2027 and 2026', yr === '#2027 x #2026 x x', yr);
    ck(T + '…its totals are 2027\'s', /^1/.test(await txt(p, '#totals .tc-book .value')), await txt(p, '#totals'));
    await p.locator('#log').scrollIntoViewIfNeeded(); await shot(p, 'log', z); f = await fits(p); ck(T + '…nothing cut or past the edge', !f.length, f);
    await p.locator('.flt-btn[data-facet="year"]').click(); await p.waitForTimeout(200);
    const pan = await p.evaluate(() => { const e = document.querySelector('.log-filter[data-panel="year"]'), r = e.getBoundingClientRect(); return [e.hidden, [...e.querySelectorAll('.lf-row')].map(x => x.innerText.trim()).join(), r.left >= 0 && r.right <= document.documentElement.clientWidth]; });
    ck(T + '…a Year filter with 2027 and 2026, on the screen', JSON.stringify(pan) === '[false,"2027,2026",true]', pan);
    await p.locator('.log-filter[data-panel="year"] .lf-row', { hasText: '2026' }).click(); await p.waitForTimeout(200);
    ck(T + '…which leaves 2026\'s two', (await p.evaluate(() => document.querySelector('#logCount').textContent)) === '(2 of 3)' && await p.evaluate(() => document.querySelectorAll('#log .log-item').length) === 2, await txt(p, '#logCount'));
    await p.evaluate(() => { clearLogFilters(); renderLog(); });
    ck(T + '…the To Do still has 2026\'s pending payment', await p.evaluate(() => TODO_LISTS.pending.length) === 1);
    // Finance
    await p.evaluate(() => finGo('overview', '')); await p.waitForSelector('#fpBody .fin-tiles'); await p.waitForTimeout(400); await shot(p, 'overview', z);
    const T0 = async () => (await txt(p, '#fpBody .fp-h')).replace(/[^\w\s-]/g, ' ').replace(/\s+/g, ' ').trim();
    const cur = () => p.evaluate(() => { const a = finOverviewRows().total; return [a.cur.coll.INR || 0, a.cur.exp.INR || 0]; });
    ck(T + 'Finance: "Overview - 2027"', /^Overview - 2027/.test(await T0()), await T0());
    ck(T + '…with 2027\'s gross and expenses only', JSON.stringify(await cur()) === '[570,60]', await cur());
    const ot = await txt(p, '#fpBody .fin-tiles'); ck(T + '…pending from 2026 still shown', /From 2026: [^A-Z]*\$/.test(ot) && /From 2026, still to pay back/.test(ot), ot);
    f = await fits(p); ck(T + '…nothing cut or past the edge', !f.length, f);
    await show(p, '#finShow', '2026'); ck(T + 'Finance Show: 2026', /^Overview - 2026/.test(await T0()) && JSON.stringify(await cur()) === '[1300,470]', [await T0(), await cur()]);
    await show(p, '#finShow', 'Custom Dates'); ck(T + 'Finance Show: Custom Dates asks for From and To', /Choose the dates in From and To/.test(await p.evaluate(() => (document.querySelector('#toast') || document.body).innerText)), '');
    await p.evaluate(() => { const e = document.querySelector('#fpBody [data-ff="from"]'); e.value = '2026-12-01'; e.dispatchEvent(new Event('change', { bubbles: true })); }); await p.waitForTimeout(300);
    ck(T + 'typed dates take over and are named', /^Overview - 2026-12-01 to today/.test(await T0()) && JSON.stringify(await cur()) === '[570,60]' && (await opts(p, '#finShow')).includes('Custom Dates*'), [await T0(), await cur()]);
    f = await fits(p); ck(T + '…nothing cut or past the edge', !f.length, f);
    await show(p, '#finShow', '2027'); ck(T + '…and choosing 2027 clears them', await p.evaluate(() => !FIN.f.from) && /^Overview - 2027/.test(await T0()));
    await p.evaluate(() => finGo('expenses', '')); await p.waitForTimeout(500); await shot(p, 'expenses', z);
    ck(T + 'Finance: "Expenses - 2027", only Book Tour\'s', /^Expenses - 2027/.test(await T0()) && await p.evaluate(() => document.querySelectorAll('#finExS .fx-item').length) === 1, await T0());
    ck(T + '…2026\'s reimbursement still named', /From 2026, still to pay back: ₹400/.test(await txt(p, '#finExS .fin-tiles')), await txt(p, '#finExS .fin-tiles'));
    f = await fits(p); ck(T + '…nothing cut or past the edge', !f.length, f);
    await p.evaluate(() => finGo('reimb', '')); await p.waitForTimeout(500);
    ck(T + 'Reimbursements still lists it', /Xk716bb/.test(await txt(p, '#fpBody')), (await txt(p, '#fpBody')).slice(0, 200));
    ck(T + '…and has no year on it', !/ - 2027/.test(await T0()), await T0());
    // The switch
    await p.evaluate(() => finGo('overview', '')); await p.waitForTimeout(400);
    await p.locator('#yrPrevBox').click(); await p.waitForTimeout(500);
    ck(T + 'switch off: Finance shows everything, as live does until the day (b724)', /^Overview - All time/.test(await T0()) && JSON.stringify(await cur()) === '[1870,530]', [await T0(), await cur()]);
    await p.locator('#yrPrevBox').click(); await p.waitForTimeout(400); ck(T + 'switch on: 2027', /^Overview - 2027/.test(await T0()));
    ck(T + 'no page errors', !p.errs.length, p.errs); await p.context().close();
  }));
  // b724: live. Until 1 January its pages say what they said before; from midnight in India they open on 2027.
  await Promise.all(SIZES.map(async z => { const T = 'live, ' + z.tag + ': ', p = await open(z, X2, '', '2026-12-31T23:30:00+05:30');
    const T0 = async () => (await txt(p, '#fpBody .fp-h')).replace(/[^\w\s-]/g, ' ').replace(/\s+/g, ' ').trim(), num = () => txt(p, '#totals .tc-book .value');
    await go(p, await p.evaluate(() => HQ_ID)); let o = await opts(p, '#yrShow');
    ck(T + '31 December: Global Level shows everything, 2027 and 2026 to choose', o.includes('All time*') && o.includes('2027') && o.includes('2026') && o[o.length - 1] === 'Custom Dates' && /^6/.test(await num()), [o, await num()]);
    ck(T + '…no practice switch', await p.evaluate(() => !document.querySelector('#yrPrevBox')));
    await show(p, '#yrShow', '2027'); ck(T + '…choosing 2027 stays on 2027', (await opts(p, '#yrShow')).includes('2027*') && /^1/.test(await num()), [await opts(p, '#yrShow'), await num()]);
    await p.evaluate(() => sessionStorage.removeItem('tbs_show'));
    await p.clock.setSystemTime(new Date('2027-01-01T00:05:00+05:30')); await p.evaluate(() => renderAll()); await p.waitForTimeout(500);
    ck(T + '1 January, 12:05 AM in India: it opens on 2027 by itself', (await opts(p, '#yrShow')).includes('2027*') && !(await opts(p, '#yrShow')).includes('All time') && /^1/.test(await num()) && /From 2026: ?₹250/.test(await txt(p, '#totals .pend')), [await opts(p, '#yrShow'), await txt(p, '#totals')]);
    let f = await fits(p); ck(T + '…nothing cut or past the edge', !f.length, f); await shot(p, 'live-global', z);
    await go(p, X2.S.Y, 'region', 'rg_d'); await shot(p, 'live-yr', z); f = await fits(p); ck(T + 'Year-Round: nothing cut or past the edge', !f.length, f);
    await p.evaluate(() => finGo('overview', '')); await p.waitForSelector('#fpBody .fin-tiles'); await p.waitForTimeout(400); await shot(p, 'live-overview', z);
    ck(T + 'Finance: "Overview - 2027", the fiscal year from 1 January', /^Overview - 2027/.test(await T0()) && await p.evaluate(() => FY_START === '01-01'), await T0());
    // b726 (Gita: "Book tour's 2026 sales will count in 2027 fiscal year, yes?"): Finance's years, and the report builder's (off the page since b259).
    const fy = await p.evaluate(() => { const d = qbDefault(), sum = r => r.sales.reduce((n, x) => n + ((x.cur || {}).INR || 0), 0), of = (during, cmp) => { const st = Object.assign({}, d, { at: [], during, split: '', only: '', cmp: cmp || '' }), r = qbRows(st), o = cmp && qbOther(st, r); return [sum(r)].concat(o ? [sum(o.rows)] : []); };
      const g = qbGroups(Object.assign({}, d, { at: [], during: '', split: 'year', only: '', cmp: '' }), qbRows(Object.assign({}, d, { at: [], during: '', only: '' }))).map(x => [x.label, sum(x)]);
      return { over: finOverviewRows().total.cur.coll.INR, now: of('thisYear'), last: of('lastYear'), prev: of('thisYear', 'prev'), ly: of('thisYear', 'lastyear'), g }; });
    ck(T + 'Book Tour \'27\'s December 2026 sale is in fiscal 2027, in Overview and in a report', JSON.stringify(fy) === JSON.stringify({ over: 500, now: [500], last: [1370], prev: [500, 1370], ly: [500, 1370], g: [['Fiscal year 2026', 1370], ['Fiscal year 2027', 500]] }), fy);
    f = await fits(p); ck(T + '…nothing cut or past the edge', !f.length, f); ck(T + 'no page errors', !p.errs.length, p.errs); await p.context().close(); }));
  await browser.close(); let bad = 0; t.forEach(([n, ok]) => { if (!ok) bad++; console.log((ok ? 'ok   ' : 'FAIL ') + n); });
  console.log(bad ? bad + ' failed' : 'all ' + t.length + ' passed'); process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
