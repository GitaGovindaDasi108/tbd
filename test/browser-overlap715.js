/* Optional, needs Playwright + Chromium: node test/browser-overlap715.js
   b715 RULE (Gita, live Build Note #39, 29 Dec 2026: Books in Transit lay over the Distribution by Title cards; "Please fix this, and
   build a rule that something like this should never happen"): NO BOX MAY EVER LIE OVER ANOTHER. Swept at every computer width
   from a small laptop to a wide screen, and on phones, at every level (Global, season, region, event), on opening, after a redraw,
   after an update from the server, after each box is folded and opened again, and after a card in Books in Transit is opened.
   Any new box or layout change must keep this test passing. (The cause, fixed in b713: rows were packed before the cards had
   their final size, so a box below kept its old place.) */
const { chromium } = (()=>{ try{ return require('playwright'); }catch(e){
  return require(require('child_process').execSync('npm root -g').toString().trim()+'/playwright'); } })();
const fs = require('fs'), path = require('path'), http = require('http');
const ROOT = path.join(__dirname, '..');
require('child_process').execFileSync(process.execPath, [path.join(ROOT, 'server', 'build.cjs')], { stdio: 'ignore' });
const sleep = ms => new Promise(r => setTimeout(r, ms)); let srv;
const site = http.createServer(async (req, res) => {
  const rel = new URL(req.url, 'http://x').pathname.replace(/^\/+/, '') || 'index.html';
  if (rel === 'api') { let b = ''; for await (const c of req) b += c; const out = await srv.request({ postData: { contents: b } }); res.writeHead(200, { 'Content-Type': 'application/json' }); return res.end(out); }
  if (rel === 'config.js') { res.writeHead(200, { 'Content-Type': 'text/javascript' }); return res.end("window.TBS_CONFIG = { APPS_SCRIPT_URL: location.origin + '/api', GOOGLE_CLIENT_ID: 'client-123', POLL_SECONDS: 3600, LIVE_URL: '' };"); }
  const f = path.join(ROOT, rel); if (!f.startsWith(ROOT) || !fs.existsSync(f) || !fs.statSync(f).isFile()) { res.writeHead(404); return res.end(); }
  res.writeHead(200, { 'Content-Type': /html$/.test(rel) ? 'text/html; charset=utf-8' : /js$/.test(rel) ? 'text/javascript' : 'image/png' }); res.end(fs.readFileSync(f));
});
(async () => {
  const { DatabaseSync } = require('node:sqlite'), { makeServer } = await import(path.join(ROOT, 'server', 'src', 'core.js')), db = new DatabaseSync(':memory:');
  const exec = (sql, ...p) => { const st = db.prepare(sql); return /^\s*select/i.test(sql) ? st.all(...p) : (st.run(...p), []); };
  srv = makeServer({ exec, timeZone: 'UTC', fetchImpl: async () => { throw new Error('offline'); }, googleClientId: 'client-123', adminEmails: 'owner@example.com' }); await srv.warm();
  exec('INSERT OR REPLACE INTO session (token, email, exp, made) VALUES (?, ?, ?, ?)', 'T-owner', 'owner@example.com', Date.now() + 864e5, Date.now());
  const O = async p => { const r = JSON.parse(await srv.request({ postData: { contents: JSON.stringify(Object.assign({ s: 'T-owner' }, p)) } })); if (!r.ok) throw new Error(p.action + ': ' + r.error); return r; };
  const st = (await O({ action: 'getState' })).state, S = st.activeSeason, books = st.books.map(b => b.id);
  await O({ action: 'setMyName', name: 'Gita' });
  for (const [r, w, n] of [['rg_v', 'wh_v', 'Remote Sales'], ['rg_w', 'wh_w', 'Mela']]) await O({ action: 'createRegion', regionId: r, whLoc: w, name: n, currencies: 'INR,USD', season: S });
  await O({ action: 'adjustStockBulk', location: 'wh_v', items: books.map(bookId => ({ bookId, delta: 40 })), override: true, season: S });
  // Sales of most titles (a tall Distribution by Title), some with gifts, at the warehouse and an event.
  await O({ action: 'createEvent', eventId: 'ev_k', name: 'Kirtan Festival', regionId: 'rg_v', season: S });
  await O({ action: 'adjustStockBulk', location: 'ev_k', items: books.map(bookId => ({ bookId, delta: 20 })), override: true, season: S });
  let n = 0;
  for (const loc of ['wh_v', 'ev_k']) for (const [i, bookId] of books.entries()) {
    for (let k = 0; k < 1 + (i % 4); k++) await O({ action: 'sell', saleId: 's' + (++n), location: loc, bookId, legs: [{ type: 'Cash', cur: 'INR', amt: 300 + i }], override: true, season: S });
    if (i % 3 === 0) await O({ action: 'donate', saleId: 'g' + (++n), location: loc, bookId, legs: [], gift: true, override: true, season: S }).catch(() => {});
  }
  // Books in Transit: a sale shipped to its buyer, and a batch on its way to another region.
  await O({ action: 'sell', saleId: 'ship1', location: 'wh_v', bookId: books[1], legs: [{ type: 'Cash', cur: 'INR', amt: 450 }], name: 'Shyama Sundara', override: true, season: S,
    ship: { payer: 'buyer', address: '12 MG Road', mode: 'shipping', tracking: '7D143398331', trackingUrl: 'https://www.dtdc.in/track', confName: 'To Be Assigned' } }).catch(() => {});
  await O({ action: 'sendShipment', fromRegion: 'rg_v', toRegion: 'rg_w', toLoc: 'wh_w', fromLoc: 'wh_v', shipId: 'sh_1', mode: 'devotee', carrier: 'Gopal', items: [{ bookId: books[0], qty: 4, fromLoc: 'wh_v' }], season: S });
  await new Promise(r => site.listen(0, 'localhost', r));
  const U = 'http://localhost:' + site.address().port + '/', t = [], errors = [], browser = await chromium.launch({ args: ['--host-resolver-rules=MAP * ~NOTFOUND , EXCLUDE localhost'] });
  const SIZES = [['iPhone', { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true }], ['Android', { viewport: { width: 412, height: 915 }, isMobile: true, hasTouch: true }],
    ...[1024, 1180, 1260, 1366, 1440, 1600, 1920].map(w => ['Computer ' + w, { viewport: { width: w, height: 900 } }])];
  await Promise.all(SIZES.map(async ([name, vp]) => {
    const ctx = await browser.newContext(Object.assign({ serviceWorkers: 'block' }, vp)), p = await ctx.newPage(); p.on('pageerror', e => errors.push(name + ': ' + e.message));
    await ctx.addInitScript(() => localStorage.setItem('tbs_session', 'T-owner')); await p.goto(U);
    await p.waitForFunction(() => window.BOOT_READY && STATE && !STATE.loading && !document.documentElement.classList.contains('app-boot'), null, { timeout: 30000 });
    // Every box against every other box: none may lie over another by more than a hair.
    const over = () => p.evaluate(() => { const a = [...document.querySelectorAll('main .panel, main .portal.on')].filter(e => e.offsetParent && !e.parentElement.closest('.panel, .portal')).map(e => [e.id || e.className.split(' ').slice(0, 2).join('.'), e.getBoundingClientRect()]); const out = [];
      a.forEach(([na, A], i) => a.slice(i + 1).forEach(([nb, B]) => { const y = Math.min(A.bottom, B.bottom) - Math.max(A.top, B.top); if (Math.min(A.right, B.right) - Math.max(A.left, B.left) > 2 && y > 2) out.push(na + ' over ' + nb + ' by ' + Math.round(y) + 'px'); })); return out; });
    const check = async what => { await sleep(350); const o = await over(); t.push([name + ': ' + what + (o.length ? ' ' + JSON.stringify(o.slice(0, 3)) : ''), !o.length]); };
    for (const [lvl, go] of [['Global Level', () => switchSeason(HQ_ID)], ['season', () => switchSeason(STATE.activeSeason) || goTo('season')], ['region', () => goTo('region', 'rg_v')], ['event', () => goTo('event', 'ev_k', 'rg_v')], ['the other region', () => goTo('region', 'rg_w')]]) {
      await p.evaluate(go); await sleep(lvl === 'Global Level' ? 1500 : 700);
      if (lvl === 'season') await p.evaluate(() => goTo('season')).catch(() => {});
      await check(lvl + ': on arriving');
      await p.evaluate(() => renderAll()); await check(lvl + ': after a redraw');
      await p.evaluate(() => pull()); await sleep(600); await check(lvl + ': after an update from the server');
      // Fold each box and open it again.
      const heads = await p.evaluate(() => [...document.querySelectorAll('main .panel > h2, main .panel .panel-h, main .panel summary')].filter(e => e.offsetParent).length);
      for (let i = 0; i < Math.min(heads, 8); i++) {
        await p.evaluate(i => { const h = [...document.querySelectorAll('main .panel > h2, main .panel .panel-h, main .panel summary')].filter(e => e.offsetParent)[i]; if (h) h.click(); }, i); await sleep(150);
        await p.evaluate(i => { const h = [...document.querySelectorAll('main .panel > h2, main .panel .panel-h, main .panel summary')].filter(e => e.offsetParent)[i]; if (h) h.click(); }, i);
      }
      await check(lvl + ': after folding and opening boxes');
      if (await p.locator('#transitPanel .sh-card summary').count()) { await p.evaluate(() => document.querySelector('#transitPanel .sh-card summary .sh-car').click()); await check(lvl + ': after opening a card in Books in Transit');
        await p.evaluate(() => document.querySelector('#transitPanel .sh-card summary .sh-car').click()); }
    }
    await ctx.close();
  }));
  await browser.close(); site.close(); let bad = 0; if (errors.length) t.push(['page errors ' + errors.slice(0, 3).join(' | '), false]);
  t.forEach(([n, ok]) => { if (!ok) bad++; console.log((ok ? 'PASS ' : 'FAIL ') + n); }); console.log(bad ? bad + ' failed' : 'browser-overlap715: all ' + t.length + ' clear.'); process.exit(bad ? 1 : 0);
})().catch(e => { console.error('STOPPED', e); process.exit(1); });
