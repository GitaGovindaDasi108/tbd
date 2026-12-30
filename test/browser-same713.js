/* Optional, needs Playwright + Chromium: node test/browser-same713.js
   b713: an opening with nothing new shows what was drawn out of sight; it must be exactly what a fresh drawing gives (the "Closed
   and settled" note went missing), and on a computer no box may lie over another after a redraw. */
const { chromium } = (()=>{ try{ return require('playwright'); }catch(e){
  return require(require('child_process').execSync('npm root -g').toString().trim()+'/playwright'); } })();
const fs = require('fs'), path = require('path'), http = require('http');
const ROOT = path.join(__dirname, '..');
require('child_process').execFileSync(process.execPath, [path.join(ROOT, 'server', 'build.cjs')], { stdio: 'ignore' });
const sleep = ms => new Promise(r => setTimeout(r, ms)); let answer = 0, srv;
const site = http.createServer(async (req, res) => {
  const rel = new URL(req.url, 'http://x').pathname.replace(/^\/+/, '') || 'index.html';
  if (rel === 'api') { let b = ''; for await (const c of req) b += c; if (answer) await sleep(answer); const out = await srv.request({ postData: { contents: b } }); res.writeHead(200, { 'Content-Type': 'application/json' }); return res.end(out); }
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
  const st = (await O({ action: 'getState' })).state, S = st.activeSeason, books = st.books.slice(0, 14).map(b => b.id);
  await O({ action: 'createRegion', regionId: 'rg_v', whLoc: 'wh_v', name: 'Mela', currencies: 'INR,USD', season: S });
  for (const e of ['ev_k', 'ev_l']) { await O({ action: 'createEvent', eventId: e, name: 'Festival ' + e, regionId: 'rg_v', season: S });
    await O({ action: 'adjustStockBulk', location: e, items: books.map(bookId => ({ bookId, delta: 10 })), override: true, season: S });
    for (const [i, bookId] of books.entries()) await O({ action: 'sell', saleId: 's' + e + i, location: e, bookId, legs: [{ type: 'Cash', cur: 'INR', amt: 300 + i }], override: true, season: S }); }
  await O({ action: 'createEvent', eventId: 'ev_m', name: 'Finished', regionId: 'rg_v', season: S }); await O({ action: 'closeLocation', kind: 'event', id: 'ev_m', season: S });
  await new Promise(r => site.listen(0, 'localhost', r));
  const U = 'http://localhost:' + site.address().port + '/', t = [], errors = [], browser = await chromium.launch({ args: ['--host-resolver-rules=MAP * ~NOTFOUND , EXCLUDE localhost'] });
  for (const [name, vp] of [['iPhone', { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true }], ['Android', { viewport: { width: 412, height: 915 }, isMobile: true, hasTouch: true }], ['Computer', { viewport: { width: 1280, height: 900 } }]]) {
    const ctx = await browser.newContext(Object.assign({ serviceWorkers: 'block' }, vp)), p = await ctx.newPage(), ck = (n, ok) => t.push([name + ': ' + n, !!ok]); p.on('pageerror', e => errors.push(e.message));
    const ready = () => p.waitForFunction(() => window.BOOT_READY && STATE && !STATE.loading && !document.documentElement.classList.contains('app-boot'), null, { timeout: 30000 });
    await ctx.addInitScript(() => localStorage.setItem('tbs_session', 'T-owner')); answer = 0; await p.goto(U); await ready();
    const ev = await p.evaluate(() => { goTo('event', 'ev_m', 'rg_v'); return closureOf('ev_m'); });
    await sleep(600); ck('an event is closed (' + ev + ')', ev && await p.locator('.closed-note').count() === 1);
    answer = 900; await p.reload(); await ready();
    ck('opened with nothing new: not drawn twice', await p.evaluate(() => BOOT_SHOW.pre && BOOT_SHOW.same && !BOOT_SHOW.dirty));
    ck('…and the closed note is there at once', await p.locator('.closed-note').count() === 1);
    ck('…nothing left waiting for the costs', await p.locator('.bc-wait').count() === 0);
    const snap = () => p.evaluate(() => [...document.querySelectorAll('main *')].filter(e => e.offsetParent && e.closest('.panel, .toolbar, .tcard')).map(e => { const r = e.getBoundingClientRect(); return e.tagName + '.' + e.className + [r.x, r.y + scrollY, r.width, r.height].map(Math.round); }).join('\n'));
    const over = () => p.evaluate(() => { const a = [...document.querySelectorAll('main .panel')].filter(e => e.offsetParent && !e.parentElement.closest('.panel')).map(e => e.getBoundingClientRect()); let n = 0;
      a.forEach((A, i) => a.slice(i + 1).forEach(B => { if (Math.min(A.right, B.right) - Math.max(A.left, B.left) > 4 && Math.min(A.bottom, B.bottom) - Math.max(A.top, B.top) > 4) n++; })); return n; });
    await sleep(500); const a = await snap(); await p.evaluate(() => renderAll()); await sleep(500);
    ck('drawn again: every box where it was', a === await snap()); ck('…none over another', await over() === 0);
    for (const l of ['season', 'region']) { await p.evaluate(l => l === 'season' ? goTo('season') : goTo('region', STATE.regions[0].regionId), l); await sleep(300); let n = 0; for (let i = 0; i < 2; i++) { await p.evaluate(() => renderAll()); await sleep(250); n += await over(); } ck(l + ': no box over another after redraws', n === 0); }
    await ctx.close();
  }
  await browser.close(); site.close(); let bad = 0; if (errors.length) t.push(['errors ' + errors.slice(0, 3).join(' | '), false]);
  t.forEach(([n, ok]) => { if (!ok) bad++; console.log((ok ? 'PASS ' : 'FAIL ') + n); }); console.log(bad ? bad + ' failed' : 'All clear.'); process.exit(bad ? 1 : 0);
})().catch(e => { console.error('STOPPED', e); process.exit(1); });
