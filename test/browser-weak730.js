/* Optional, needs Playwright + Chromium: node test/browser-weak730.js
   b730 (Gita, 31 Dec 2026, on opening with a weak signal: "It's still sluggish. Please test and fix."): the server sends only the
   records that changed since this phone last had them, and the page is the same as with all of them; config.js, and a new
   version on a weak signal, do not hold the opening up; the activity log is not fetched again when nothing was saved. */
const { chromium } = (()=>{ try{ return require('playwright'); }catch(e){
  return require(require('child_process').execSync('npm root -g').toString().trim()+'/playwright'); } })();
const fs = require('fs'), path = require('path'), http = require('http');
const ROOT = path.join(__dirname, '..');
require('child_process').execFileSync(process.execPath, [path.join(ROOT, 'server', 'build.cjs')], { stdio: 'ignore' });
const src = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8'), sleep = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  const t = [], errors = [], ck = (n, ok) => t.push([n, !!ok]);
  const { DatabaseSync } = require('node:sqlite'), { makeServer } = await import(path.join(ROOT, 'server', 'src', 'core.js'));
  const db = new DatabaseSync(':memory:'), exec = (q, ...p) => { const st = db.prepare(q); return /^\s*select/i.test(q) ? st.all(...p) : (st.run(...p), []); };
  const srv = makeServer({ exec, timeZone: 'UTC', fetchImpl: async () => { throw new Error('offline'); }, googleClientId: 'client-123', adminEmails: 'owner@example.com' });
  await srv.warm();
  exec('INSERT OR REPLACE INTO session (token, email, exp, made) VALUES (?, ?, ?, ?)', 'T-owner', 'owner@example.com', Date.now() + 864e5, Date.now());
  const ask = async p => srv.request({ postData: { contents: JSON.stringify(Object.assign({ s: 'T-owner' }, p)) } });
  const O = async p => { const r = JSON.parse(await ask(p)); if (!r.ok) throw new Error(p.action + ': ' + r.error); return r; };
  const SA = (await O({ action: 'getState' })).state.activeSeason;
  await O({ action: 'createRegion', regionId: 'rg_v', whLoc: 'wh_v', name: 'Vrindavana', currencies: 'INR,USD', season: SA });
  await O({ action: 'createEvent', eventId: 'ev_0', name: 'OLDNAME Mela', regionId: 'rg_v', season: SA });
  const books = (await O({ action: 'getState' })).state.books;
  const stock = i => O({ action: 'adjustStockBulk', location: 'wh_v', items: [{ bookId: books[i % books.length].id, delta: 1, qty: 1 }], note: 'n' + i, override: true, movePrefix: 'mv' + i, season: SA });
  for (let i = 0; i < 130; i++) await stock(i);

  // site and server together; what each may do is set per opening.
  let log = [], cfgLag = 0, headLag = 0, build = 'b9001';
  const site = http.createServer(async (req, res) => {
    const rel = new URL(req.url, 'http://x').pathname.slice(1) || 'index.html';
    if (rel === 'api') { let b = ''; for await (const c of req) b += c; const p = JSON.parse(b), out = await srv.request({ postData: { contents: b } }); log.push({ a: p.action, have: !!p.have, size: out.length, at: Date.now(), kept: /"kept":/.test(out) });
      res.writeHead(200, { 'Content-Type': 'application/json' }); return res.end(out); }
    if (rel === 'config.js') { if (cfgLag) await sleep(cfgLag); res.writeHead(200, { 'Content-Type': 'text/javascript', 'Cache-Control': 'no-cache' }); return res.end("window.TBS_CONFIG = { APPS_SCRIPT_URL: location.origin + '/api', GOOGLE_CLIENT_ID: 'client-123', LIVE_URL: '', POLL_SECONDS: 3600 };"); }
    if (rel === 'index.html') { const et = '"' + build + '"'; log.push({ a: req.method + ' page', at: Date.now() }); if (req.method === 'HEAD' && headLag) await sleep(headLag);
      if (req.headers['if-none-match'] === et) { res.writeHead(304, { ETag: et }); return res.end(); }
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', ETag: et, 'Cache-Control': 'no-cache' }); return res.end(req.method === 'HEAD' ? '' : src.replace(/(id="bld"[^>]*>\s*)b\d+/, '$1' + build)); }
    const f = path.join(ROOT, rel); if (!fs.existsSync(f) || !fs.statSync(f).isFile()) { res.writeHead(404); return res.end(); }
    res.writeHead(200, { 'Content-Type': /js$/.test(rel) ? 'text/javascript' : 'image/png' }); res.end(fs.readFileSync(f));
  });
  await new Promise(r => site.listen(0, 'localhost', r)); const U = 'http://localhost:' + site.address().port + '/';
  const browser = await chromium.launch({ args: ['--host-resolver-rules=MAP * ~NOTFOUND , EXCLUDE localhost'] });
  const ctx = await browser.newContext({ serviceWorkers: 'allow', viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  await ctx.addInitScript(() => { localStorage.getItem('tbs_session') || localStorage.setItem('tbs_session', 'T-owner'); window.__old = 0;
    const f = () => { try { const m = document.querySelector('main'); if (m && getComputedStyle(m).visibility === 'visible' && !document.documentElement.classList.contains('shape') && /OLDNAME/.test(m.innerText)) __old++; } catch (e) {} requestAnimationFrame(f); }; f(); });
  const open = async (rest) => { log = []; const p = await ctx.newPage(); p.on('pageerror', e => errors.push(e.message)); const t0 = Date.now(); await p.goto(U, { waitUntil: 'commit' });
    await p.waitForFunction(() => window.BOOT_READY && !document.documentElement.classList.contains('app-boot'), null, { timeout: 30000, polling: 30 }); const ms = Date.now() - t0; await sleep(rest || 0); return { p, ms, g: log.filter(x => x.a === 'getState') }; };
  const same = async p => JSON.stringify(Object.assign(await p.evaluate(() => BASE), { serverTime: 0 })) === JSON.stringify(Object.assign((await O({ action: 'getState', season: SA, qp: 1 })).state, { serverTime: 0 }));

  let o = await open(5500); await o.p.evaluate(() => { CUR_LEVEL = 'event'; CUR_REGION = 'rg_v'; CUR_LOC = 'ev_0'; savePos(); renderAll(); }); await sleep(300); const whole = o.g[0].size; await o.p.close();
  o = await open(4000);
  ck('nothing saved since: one request, only the marks answered (' + o.g[0].size + ' of ' + whole + ')', o.g.length === 1 && o.g[0].have && o.g[0].kept && o.g[0].size < whole / 2);
  ck('…the records are exactly the server\'s', await same(o.p));
  ck('…and the activity log is not fetched again', !log.some(x => x.a === 'activity')); await o.p.close();

  await O({ action: 'renameEvent', eventId: 'ev_0', name: 'NEWNAME Mela', season: SA }); await stock(131);
  o = await open(4500);
  ck('something saved: only the news is sent (' + o.g[0].size + ')', o.g.length === 1 && o.g[0].kept && o.g[0].size < whole * .7);
  ck('…exactly the server\'s records', await same(o.p));
  ck('…the new name shows, the old one on no frame', await o.p.evaluate(() => /NEWNAME/.test(document.querySelector('main').innerText) && !__old));
  ck('…the activity log is fetched', log.some(x => x.a === 'activity'));

  // What is kept here is not what the marks say: all of it is asked for.
  await o.p.evaluate(() => { const c = JSON.parse(localStorage.getItem(CACHE_KEY)); c.state.stockMoves[3].qty = 777; localStorage.setItem(CACHE_KEY, JSON.stringify(c)); try { localStorage.removeItem(SEASON_CACHE + c.state.activeSeason); } catch (e) {} }); await o.p.close();
  o = await open(3000); ck('a kept copy that is not as said: all of it asked for, and right', o.g.length === 2 && !o.g[1].have && await same(o.p)); await o.p.close();

  cfgLag = 5000; o = await open(300); ck('config.js slow (5 s): opens in ' + o.ms + ' ms', o.ms < 2500); await o.p.close(); cfgLag = 0; await sleep(5000);

  build = 'b9002'; headLag = 1500; o = await open(3500); const get = log.find(x => x.a === 'GET page');
  ck('a new version on a weak signal: opens in ' + o.ms + ' ms, it is fetched after the records', o.ms < 2500 && await o.p.textContent('#bld') === 'b9001' && get && get.at > o.g[0].at + 500); await o.p.close();
  headLag = 0; o = await open(300); ck('…and is there at the next opening', await o.p.textContent('#bld') === 'b9002');
  ck('nothing sticks out', await o.p.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));

  // Someone else's marks, or nonsense, never bring wrong records.
  const w = JSON.parse(await ask({ action: 'getState', season: SA })), n = JSON.parse(await ask({ action: 'getState', season: SA, have: { stockMoves: 'x', constructor: 'y' } }));
  ck('marks that fit nothing: the whole answer', !n.kept && JSON.stringify(Object.assign(n.state, { serverTime: 0 })) === JSON.stringify(Object.assign(w.state, { serverTime: 0 })));
  await browser.close(); site.closeAllConnections(); site.close(); if (errors.length) ck('errors ' + errors.slice(0, 3).join(' | '), false);
  let bad = 0; t.forEach(([n, ok]) => { if (!ok) bad++; console.log((ok ? 'PASS ' : 'FAIL ') + n); }); console.log(bad ? bad + ' failed' : 'All clear.'); process.exit(bad ? 1 : 0);
})().catch(e => { console.error('STOPPED', e); process.exit(1); });
