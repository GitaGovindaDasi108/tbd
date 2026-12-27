/* Optional, needs Playwright + Chromium: node test/browser-lastyear604.js
   b604 (Gita, 26 Dec 2026: "have the app show how many books were sold at that location the previous year"; live since b610):
   last year's Big Books are typed in Edit Location, shown on the event's Big Books card and in its WhatsApp report, undone with
   ↶, and seen by every role. The real server code, at iPhone, Android and desktop sizes. */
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
    page.at = async (l, i) => { await page.evaluate(([a, b]) => { closeModal(); goTo(a, b); }, [l, i]); await page.waitForTimeout(500); return page.see(); };
    page.see = () => page.evaluate(() => { const box = document.querySelector('#totals'), c = box.querySelector('.tc-book');
      const out = [...box.querySelectorAll('.tcard')].some(k => { const r = k.getBoundingClientRect(); return r.right > innerWidth + 1 || [...k.querySelectorAll('*')].some(e => { const q = e.getBoundingClientRect(); return q.width && (q.right > r.right + 1 || q.left < r.left - 1); }); });
      return { card: c.innerText.replace(/\s+/g, ' '), rep: String(buildReport('books')), out, spill: document.documentElement.scrollWidth > innerWidth + 1 }; });
    // Through the menu, as she does it: Location Admin, Edit Location, at the event itself.
    page.set = async (id, v) => { await page.at('event', id); await page.evaluate(() => document.querySelector('[data-act="placeedit"]').click()); await page.waitForSelector('#evLast'); await page.waitForTimeout(300); await page.fill('#evLast', v); };
    return page;
  };
  for (const z of [{ tag: 'iPhone', w: 390, h: 844 }, { tag: 'Android', w: 360, h: 740 }, { tag: 'desktop', w: 1280, h: 900 }]) {
    const S = await setup(true), p = await open(S, z, '?practice'), n = z.tag + ': ';
    let k = await p.at('event', 'ev_k'); ck(n + 'nothing typed yet: the card is as it was', !/Last year/.test(k.card + k.rep), k.card);
    await p.set('ev_k', '3x'); await p.click('#ppSave'); ck(n + 'only whole numbers', /whole number/.test(await p.textContent('#modalErr')));
    await p.fill('#evLast', '41');
    if (SHOT) await p.screenshot({ path: `${SHOT}/lastyear-edit-${z.tag}.png` });
    // The number keypad up: a phone that shrinks the page (Android) still shows Save.
    if (z.w < 600) await p.setViewportSize({ width: z.w, height: z.h - 300 });
    const b = await p.evaluate(() => { const r = document.querySelector('#ppSave').getBoundingClientRect(), f = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2), m = document.querySelector('#modal'); const g = document.querySelector('#ppTabs'); return { tabs: g.clientHeight > 20 && g.scrollHeight <= g.clientHeight + 1, hit: f && f.id === 'ppSave', w: m.scrollWidth <= m.clientWidth + 1 }; });
    ck(n + 'Save shows and nothing spills in Edit Location, keypad up', b.hit && b.w && b.tabs, b);
    S.writes.length = 0; await p.click('#ppSave'); await p.waitForFunction(() => !document.querySelector('#overlay.show'), null, { timeout: 8000 }); await p.setViewportSize({ width: z.w, height: z.h }); await p.waitForTimeout(400);
    ck(n + 'few rows written ' + S.writes.length, S.writes.length <= 8, S.writes);
    k = await p.see(); ck(n + 'the card says it at once', /22 ?sold.*Last year: 41/i.test(k.card), k.card);
    ck(n + 'the 📋 report no longer adds it by itself', /Seasons/.test(k.rep) && !/last year/i.test(k.rep), k.rep);
    ck(n + 'nothing spills', !k.out && !k.spill);
    if (SHOT) await p.screenshot({ path: `${SHOT}/lastyear-event-${z.tag}.png` });
    await p.set('ev_p', '57'); await p.click('#ppSave'); await p.waitForFunction(() => !document.querySelector('#overlay.show'), null, { timeout: 8000 }); k = await p.at('event', 'ev_p');
    ck(n + 'an event with no sales yet shows it too', /0 ?sold.*Last year: 57/i.test(k.card) && !k.out && !k.spill, k.card);
    k = await p.at('event', 'ev_k'); ck(n + 'each event keeps its own', /Last year: 41/.test(k.card), k.card);
    for (const [l, i] of [['region', 'rg_d'], ['season', '']]) { k = await p.at(l, i); ck(n + l + ': not shown, nothing spills', !/Last year/.test(k.card + k.rep) && !k.out && !k.spill, k.card); }
    await p.at('event', 'ev_k'); await p.set('ev_k', '999999'); await p.click('#ppSave'); await p.waitForFunction(() => !document.querySelector('#overlay.show'), null, { timeout: 8000 }); k = await p.see();
    ck(n + 'the longest number fits', /999999/.test(k.card) && !k.out && !k.spill, k.card);
    const ev = async () => (await S.O({ action: 'getState', season: S.SA })).state.events.find(e => e.eventId === 'ev_k').lastYear;
    await S.O({ action: 'undoLast', season: S.SA }); const u = await ev(); ck(n + '↶ takes it back', u === 41, u);
    await S.O({ action: 'redoLast', season: S.SA }).catch(e => ck(n + 'redo ' + e.message, false)); const r = await ev(); ck(n + '↷ puts it back', r === 999999, r);
    await p.set('ev_k', ''); await p.click('#ppSave'); await p.waitForFunction(() => !document.querySelector('#overlay.show'), null, { timeout: 8000 }); k = await p.see();
    ck(n + 'emptied: gone from the card', !/Last year/.test(k.card), k.card);
    // An event already closed, and one just being made.
    await S.O({ action: 'closeLocation', season: S.SA, kind: 'event', id: 'ev_p', override: true }); await p.evaluate(() => pull());
    await p.set('ev_p', '63'); await p.click('#ppSave'); await p.waitForFunction(() => /Last year: 63/.test(document.querySelector('#totals').innerText), null, { timeout: 8000 }).catch(() => {});
    k = await p.see(); ck(n + 'a closed event takes it too', /Last year: 63/.test(k.card), k.card);
    // b622 (Gita, 27 Dec: "make this a checkbox option"): Advanced › WhatsApp Reports.
    await S.O({ action: 'placeMetaSet', kind: 'events', id: 'ev_k', lastYear: 41 }); await p.evaluate(() => pull());
    for (const [l, i, want] of [['event', 'ev_k', /\*BIG BOOKS SOLD LAST YEAR\*\s+Riverside - 41$/], ['region', 'rg_d', /Riverside - 41\s+Hilltop - 63\s+Total - 104$|Hilltop - 63\s+Riverside - 41\s+Total - 104$/]]) {
      await p.at(l, i); await p.evaluate(() => { document.querySelector('#overlay').scrollTop = 0; return waReportsModal(); }); await p.waitForSelector('#waGo');
      const off = await p.evaluate(() => { const c = document.querySelector('[data-wr="lastyear"]'); return !!c && !c.checked; });
      await p.check('[data-wr="books"]'); await p.click('#waGo'); const without = await p.inputValue('#repText');
      await p.check('[data-wr="lastyear"]'); await p.click('#waGo'); const withIt = await p.inputValue('#repText');
      await p.uncheck('[data-wr="books"]'); await p.click('#waGo'); const alone = await p.inputValue('#repText');
      ck(n + l + ' report: the box starts empty; no line without it, a line with it, alone too', off && !/last year/i.test(without) && want.test(withIt.trim()) && want.test(alone.trim()) && !/BY TITLE/.test(alone), [off, without, withIt, alone]);
      const fit = await p.evaluate(() => { const m = document.querySelector('#modal'), g = document.querySelector('#repCopy'); g.scrollIntoView({ block: 'center' }); const r = g.getBoundingClientRect(), f = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); return m.scrollWidth <= m.clientWidth + 1 && !!f && f.id === 'repCopy'; });
      ck(n + l + ' report: nothing spills, Copy shows', fit);
      if (SHOT) { await p.evaluate(() => document.querySelector('[data-wr="lastyear"]').scrollIntoView({ block: 'center' })); await p.screenshot({ path: `${SHOT}/wa-${l}-${z.tag}.png` }); }
    }
    // b622 (Gita, 27 Dec): New event has no box; the number comes from the list Claude sends.
    const sent = JSON.parse(await S.as({ action: 'readOnly', key: KEY, what: 'lastyear-list', season: S.SA, list: [{ region: 'Delhi', event: 'Lakeside', sold: 12 }] }));
    await p.at('region', 'rg_d'); await p.evaluate(() => eventModal()); await p.waitForTimeout(300);
    if (SHOT) await p.screenshot({ path: `${SHOT}/lastyear-new-${z.tag}.png` });
    const nw = await p.evaluate(() => { const r = document.querySelector('#saveEv').getBoundingClientRect(), f = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2), m = document.querySelector('#modal'); return { box: !!document.querySelector('#evLast') || /last year/i.test(m.innerText), hit: f && f.id === 'saveEv', w: m.scrollWidth <= m.clientWidth + 1 }; });
    ck(n + 'New event has no last-year box; Create event shows', !nw.box && nw.hit && nw.w, nw);
    await p.fill('#evname', 'Lakeside'); await p.click('#saveEv');
    await p.waitForFunction(() => /Last year: 12/.test(document.querySelector('#totals').innerText), null, { timeout: 8000 }).catch(() => {});
    k = await p.see(); ck(n + 'the new event shows its number by itself', sent.ok && /Last year: 12/.test(k.card), [sent, k.card]);
    ck(n + 'no page errors', !p.errs.length, p.errs); await p.close();
  }
  /* Live (b610, Gita: "All sellers at all levels should be able to see this", "Make this live"): every role, its own page. */
  const L = await setup(false);
  await L.O({ action: 'placeMetaSet', kind: 'events', id: 'ev_k', lastYear: 41 });
  const roles = [['owner'], ['S', 'ev_k'], ['RS', 'rg_d'], ['EL', 'ev_k'], ['RL', 'rg_d'], ['SL', L.SA], ['IN', 'rg_d']];
  for (const [r, at] of roles) if (at) { await L.O({ action: 'peopleAdd', email: r + '@example.com', name: r, role: r, placeId: at }); L.sql('INSERT INTO session (token, email, exp, made) VALUES (?, ?, ?, ?)', r, r + '@example.com', Date.now() + 864e5, Date.now()); }
  for (const [r] of roles) for (const z of [{ tag: 'iPhone', w: 390, h: 844 }, { tag: 'Android', w: 360, h: 740 }, { tag: 'desktop', w: 1280, h: 900 }]) {
    L.who = r; const p = await open(L, z, ''), n = 'live, ' + r + ', ' + z.tag + ': ';
    const see = async () => p.evaluate(() => { const box = document.querySelector('#totals'), cut = [...box.querySelectorAll('.tcard')].some(k => { const q = k.getBoundingClientRect(); return q.right > innerWidth + 1 || [...k.querySelectorAll('*')].some(e => { const x = e.getBoundingClientRect(); return x.width && (x.right > q.right + 1 || x.left < q.left - 1); }); });
      return { txt: box.innerText.replace(/\s+/g, ' '), clean: !cut && document.documentElement.scrollWidth <= innerWidth + 1, sw: !!document.querySelector('[data-act="salescreen"]') }; });
    await p.evaluate(() => { closeModal(); goTo('event', 'ev_k'); }); await p.waitForTimeout(400);
    let k = await see(); ck(n + 'sees last year', /Last year: 41/i.test(k.txt) && k.clean, k);
    if (SHOT) await p.screenshot({ path: `${SHOT}/live-${r}-${z.tag}.png` });
    if (k.sw) { await p.evaluate(() => document.querySelector('[data-act="salescreen"]').click()); await p.waitForTimeout(400); k = await see(); ck(n + 'on the Sales Screen too', /Whole event.*Big Books Last Year: 41/i.test(k.txt) && k.clean, k);
      if (SHOT) await p.screenshot({ path: `${SHOT}/live-${r}-sales-${z.tag}.png` }); }
    ck(n + 'no page errors', !p.errs.length, p.errs); await p.close();
  }
  await browser.close(); t.forEach(([n, ok]) => console.log((ok ? 'PASS ' : 'FAIL ') + n));
  const f = t.filter(x => !x[1]).length; console.log(f ? f + ' failed' : 'all ' + t.length + ' passed'); process.exitCode = f ? 1 : 0;
})().catch(e => { console.error('STOPPED', e); process.exit(1); });
