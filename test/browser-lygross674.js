/* Optional, needs Playwright + Chromium: node test/browser-lygross674.js
   b674 (Gita, 28 Dec 2026: "I want to also be able to generate a last years gross sales comparison"; practice first): a box in
   Advanced › WhatsApp Reports. Made-up places and numbers: this repository is public. */
const { chromium } = (()=>{ try{ return require('playwright'); }catch(e){ return require(require('child_process').execSync('npm root -g').toString().trim()+'/playwright'); } })();
const fs = require('fs'), path = require('path'), ROOT = path.join(__dirname, '..'), API = 'https://script.google.com/x/exec', SHOT = process.env.SHOT || '';
require('child_process').execFileSync(process.execPath, [path.join(ROOT, 'server', 'build.cjs')], { stdio: 'ignore' });
const KEY = 'a-long-read-only-key-0123456789', t = [], ck = (n, ok, x) => t.push([n + (ok ? '' : ' ' + JSON.stringify(x === undefined ? '' : x)), !!ok]);
async function setup(practice) {
  const { DatabaseSync } = require('node:sqlite'), db = new DatabaseSync(':memory:'), S = { writes: [] };
  const sql = (s, ...p) => { const st = db.prepare(s); if (/^\s*select/i.test(s)) return st.all(...p); const n = Number(st.run(...p).changes) || 0; if (n) S.writes.push(s.slice(0, 40) + ' ' + p[0]); return []; };
  const { makeServer } = await import(path.join(ROOT, 'server', 'src', 'core.js'));
  const srv = makeServer({ exec: sql, timeZone: 'UTC', practice, readKey: KEY, googleClientId: 'c', adminEmails: 'owner@example.com', fetchImpl: async u => {
    if (/open\.er-api/.test(u)) return { ok: true, status: 200, text: async () => JSON.stringify({ rates: { USD: 1, INR: 92.946475, EUR: 0.9 }, time_last_update_utc: 'today' }) }; throw new Error('offline'); } });
  await srv.warm();
  sql('INSERT INTO session (token, email, exp, made) VALUES (?, ?, ?, ?)', 'owner', 'owner@example.com', Date.now() + 864e5, Date.now());
  S.sql = sql; S.who = 'owner'; S.as = p => srv.request({ postData: { contents: JSON.stringify(Object.assign({}, p, { s: S.who })) } });
  const O = S.O = async p => { const r = JSON.parse(await S.as(p)); if (!r.ok) throw new Error(p.action + ': ' + r.error); return r; };
  const SA = S.SA = (await O({ action: 'getState' })).state.activeSeason;
  await O({ action: 'addBook', season: SA, id: 'bk_seasons', name: 'Seasons (English)', cat: 'big' });
  await O({ action: 'createRegion', season: SA, regionId: 'rg_d', whLoc: 'wh_d', name: 'Delhi', currencies: 'INR,USD' });
  for (const [id, name] of [['ev_k', 'Riverside'], ['ev_p', 'Hilltop']]) await O({ action: 'createEvent', season: SA, eventId: id, name, regionId: 'rg_d' });
  await O({ action: 'adjustStockBulk', season: SA, location: 'ev_k', items: [{ bookId: 'bk_seasons', delta: 100 }], override: true });
  for (let i = 0; i < 22; i++) await O({ action: 'sell', season: SA, saleId: 'g' + i, location: 'ev_k', bookId: 'bk_seasons', qty: 1, legs: [{ type: 'Cash', cur: 'INR', amt: 2500 }], soldBy: 'O' });
  return S;
}
(async () => {
  const browser = await chromium.launch();
  const open = async (S, z, q) => {
    const page = await browser.newPage({ viewport: { width: z.w, height: z.h }, deviceScaleFactor: 2, isMobile: z.w < 600, hasTouch: z.w < 600 }); page.errs = []; page.on('pageerror', e => page.errs.push(e.message));
    await page.addInitScript(() => { localStorage.setItem('tbs_session', 'owner'); localStorage.setItem('practice:tbs_session', 'owner'); });
    await page.route('**/*', async route => { const url = route.request().url();
      if (url.startsWith(API)) { let p = {}; try { p = JSON.parse(route.request().postData() || '{}'); } catch (e) {} return route.fulfill({ status: 200, contentType: 'application/json', body: await S.as(p) }); }
      if (url.startsWith('http://app.test/')) { const rel = new URL(url).pathname.replace(/^\/+/, '') || 'index.html', f = path.join(ROOT, rel);
        if (rel === 'config.js') return route.fulfill({ status: 200, contentType: 'text/javascript', body: `window.TBS_CONFIG = { APPS_SCRIPT_URL: '${API}', PRACTICE_URL: '${API}', GOOGLE_CLIENT_ID: 'c', POLL_SECONDS: 3600, LIVE_URL: '' };` });
        if (fs.existsSync(f) && fs.statSync(f).isFile()) return route.fulfill({ status: 200, body: fs.readFileSync(f), contentType: f.endsWith('.html') ? 'text/html' : f.endsWith('.js') ? 'text/javascript' : undefined }); }
      return route.fulfill({ status: 204, body: '' }); });
    await page.goto('http://app.test/index.html' + q); await page.waitForFunction(() => typeof STATE !== 'undefined' && STATE && STATE.events && ME, null, { timeout: 15000 });
    return page;
  };
  const list = [{ region: 'Delhi', event: 'Riverside', sold: 20, gross: 50000 }, { region: 'Delhi', event: 'Hilltop', sold: 3, gross: 7500.5 }, { region: 'Delhi', event: 'Later', sold: 4, gross: 9000 }, { region: 'Delhi', event: 'Not Held', sold: 1, gross: 77777 }];
  const send = async (S, l) => JSON.parse(await S.as({ action: 'readOnly', key: KEY, what: 'lastyear-list', season: S.SA, list: l }));
  const more = async S => {
    for (const [id, name] of [['ev_l', 'Later'], ['ev_n', 'Brand New']]) await S.O({ action: 'createEvent', season: S.SA, eventId: id, name, regionId: 'rg_d' });
    for (const l of ['ev_p', 'ev_n']) await S.O({ action: 'adjustStockBulk', season: S.SA, location: l, items: [{ bookId: 'bk_seasons', delta: 9 }], override: true });
    const sell = (id, location, x) => S.O(Object.assign({ action: 'sell', season: S.SA, saleId: id, location, bookId: 'bk_seasons', qty: 1, soldBy: 'O' }, x));
    await sell('h1', 'ev_p', { legs: [{ type: 'Cash', cur: 'INR', amt: 2500.25 }] });
    await sell('h2', 'ev_p', { legs: [{ type: 'Cash', cur: 'INR', amt: 2500 }], pending: true });     // still owed: not counted
    await sell('n1', 'ev_n', { legs: [{ type: 'Cash', cur: 'INR', amt: 2500 }] });
  };
  const P = await setup(true); await more(P);
  for (const [n, gross] of [['words', 'x'], ['a minus', -5], ['three decimals', 1.234]]) ck('refused: ' + n, !(await send(P, [{ region: 'Delhi', event: 'Riverside', sold: 1, gross }])).ok);
  P.writes.length = 0; const r = await send(P, list); ck('the list is taken, few rows: ' + P.writes.length, r.ok && P.writes.length <= 4, [r, P.writes]);
  P.writes.length = 0; await send(P, list); ck('the same list again writes nothing', !P.writes.length, P.writes);
  const state = async S => (await S.O({ action: 'getState', season: S.SA })).state;
  let st = await state(P); ck('each event has its own; one not held is left out', JSON.stringify(st.lyGross) === '{"ev_k":50000,"ev_p":7500.5,"ev_l":9000}' && st.events.find(e => e.eventId === 'ev_k').lastYear === 20, st.lyGross);
  for (const [role, at] of [['S', 'ev_k'], ['RS', 'rg_d'], ['EL', 'ev_k'], ['RL', 'rg_d'], ['SL', P.SA], ['IN', 'rg_d'], ['LL', ''], ['RI', 'rg_d']]) {
    const add = JSON.parse(await P.as({ action: 'peopleAdd', email: role + '@example.com', name: role, role, placeId: at })); if (!add.ok) { ck(role + ' added ' + add.error, false); continue; }
    P.sql('INSERT INTO session (token, email, exp, made) VALUES (?, ?, ?, ?)', role, role + '@example.com', Date.now() + 864e5, Date.now());
    P.who = role; const x = JSON.parse(await P.as({ action: 'getState', season: P.SA })); P.who = 'owner';
    ck(role + ' is never sent last year\'s money', x.ok && !/lyGross|50000|7500\.5/.test(JSON.stringify(x).replace(/"rates":\{[^}]*\}/g, '')), x.error || x.state.lyGross);
  }
  const run = async (p, l, i, boxes) => {
    await p.evaluate(([a, b]) => { closeModal(); goTo(a, b); document.querySelector('#overlay').scrollTop = 0; return waReportsModal(); }, [l, i]); await p.waitForSelector('#waGo');
    const empty = await p.evaluate(() => { const c = document.querySelector('[data-wr="lygross"]'); return !!c && !c.checked; });
    for (const b of boxes) await p.locator(`[data-wr="${b}"]`).click();
    await p.locator('#waGo').click();
    const fit = await p.evaluate(() => { const m = document.querySelector('#modal'), T = document.querySelector('#repText'), hit = id => { const g = document.querySelector(id); g.scrollIntoView({ block: 'center' }); const r = g.getBoundingClientRect(), f = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); return !!f && f.id === id.slice(1); };
      return m.scrollWidth <= m.clientWidth + 1 && T.scrollWidth <= T.clientWidth + 1 && [...document.querySelectorAll('.rep-pick')].every(k => k.scrollWidth <= k.clientWidth + 1) && hit('#waGo') && hit('#repCopy'); });
    return { empty, fit, txt: await p.inputValue('#repText') };
  };
  const EV = '*Riverside*\nLast year - ₹50000\nThis year - ₹55000\nDifference - +₹5000 (+10%)';
  for (const z of [{ tag: 'iPhone', w: 390, h: 844 }, { tag: 'Android', w: 360, h: 740 }, { tag: 'desktop', w: 1280, h: 900 }]) {
    const p = await open(P, z, '?practice'), n = z.tag + ': ';
    let k = await run(p, 'event', 'ev_k', ['lygross']);
    ck(n + 'one event: last year, this year, the difference; the box starts empty', k.empty && k.txt.trim() === '*Riverside Totals*\n\n*GROSS SALES COMPARED WITH LAST YEAR*\n\n' + EV, k.txt); ck(n + 'one event: nothing spills, buttons show', k.fit);
    if (SHOT) { await p.evaluate(() => document.querySelector('[data-wr="lygross"]').scrollIntoView({ block: 'start' })); await p.screenshot({ path: `${SHOT}/lygross-event-${z.tag}.png` }); }
    const REG = [EV, '*Hilltop*\nLast year - ₹7500.50\nThis year - ₹2500.25\nDifference - −₹5000.25 (−67%)', '*Later*\nLast year - ₹9000\nThis year - no sales yet',
      '*Total of the 2 events with sales in both years*\nLast year - ₹57500.50\nThis year - ₹57500.25\nDifference - −₹0.25 (0%)', 'No figure for last year - Brand New'];
    for (const [l, i] of [['region', 'rg_d'], ['season', '']]) { k = await run(p, l, i, ['lygross']); ck(n + l + ': every event, a total of those with both, the new one named', REG.every(x => k.txt.includes(x)) && k.fit, k.txt);
      if (SHOT) await p.locator('#repText').evaluate((e, h) => { e.style.height = e.scrollHeight + 'px'; }).then(() => p.screenshot({ path: `${SHOT}/lygross-${l}-${z.tag}.png` })); }
    k = await run(p, 'event', 'ev_k', ['cash', 'lygross']); ck(n + 'this year is the report\'s own Total Collections, and it comes after it', /Total Collections - ₹55000[\s\S]*GROSS SALES COMPARED[\s\S]*This year - ₹55000/.test(k.txt), k.txt);
    k = await run(p, 'event', 'ev_k', ['books', 'cash']); ck(n + 'never added by itself', !/last year/i.test(k.txt), k.txt);
    k = await run(p, 'event', 'ev_n', ['lygross']); ck(n + 'an event new this year has nothing to compare', /nothing to report/.test(k.txt), k.txt);
    ck(n + 'on no other screen', await p.evaluate(() => { closeModal(); goTo('event', 'ev_k'); return !/50000/.test(document.body.innerText); }));
    ck(n + 'no page errors', !p.errs.length, p.errs); await p.close();
  }
  // Dollars beside rupees: counted in rupees at the event's rate, marked ≈.
  await P.O({ action: 'sell', season: P.SA, saleId: 'u1', location: 'ev_k', bookId: 'bk_seasons', qty: 1, soldBy: 'O', legs: [{ type: 'Cash', cur: 'USD', amt: 10 }] });
  { const p = await open(P, { w: 390, h: 844 }, '?practice'), k = await run(p, 'event', 'ev_k', ['lygross']); ck('dollars too', /This year - ₹55000 \+ \$10 \(≈ ₹55929\.46\)\nDifference - ≈ \+₹5929\.46 \(\+12%\)/.test(k.txt), k.txt); await p.close(); }
  await send(P, list.map(({ gross, ...x }) => x)); ck('a list without money takes the money away, books stay', !(st = await state(P)).lyGross && st.events.find(e => e.eventId === 'ev_k').lastYear === 20, st.lyGross);
  const L = await setup(false); await send(L, list); st = await state(L);
  ck('live: books as before, no money kept or sent', !st.lyGross && st.events.find(e => e.eventId === 'ev_k').lastYear === 20 && !/50000/.test(JSON.stringify(L.sql('SELECT * FROM prop'))), st.lyGross);
  { const p = await open(L, { w: 390, h: 844 }, ''); await p.evaluate(() => waReportsModal()); await p.waitForSelector('#waGo'); ck('live: no box', await p.evaluate(() => !document.querySelector('[data-wr="lygross"]') && !!document.querySelector('[data-wr="lastyear"]'))); await p.close(); }
  await browser.close(); t.forEach(([n, ok]) => console.log((ok ? 'PASS ' : 'FAIL ') + n));
  const f = t.filter(x => !x[1]).length; console.log(f ? f + ' failed' : 'all ' + t.length + ' passed'); process.exitCode = f ? 1 : 0;
})().catch(e => { console.error('STOPPED', e); process.exit(1); });
