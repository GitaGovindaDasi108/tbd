/* Optional, needs Playwright + Chromium: node test/browser-skel714.js (PRACTICE=1 for practice)
   b714: the blank page is painted from where the boxes were when the app was last left, before the app is even read; the real
   blank page takes its place without anything moving. Never with a name or a figure, and never for another place, width or version. */
const { chromium } = (()=>{ try{ return require('playwright'); }catch(e){
  return require(require('child_process').execSync('npm root -g').toString().trim()+'/playwright'); } })();
const fs = require('fs'), path = require('path'), http = require('http');
const ROOT = path.join(__dirname, '..');
require('child_process').execFileSync(process.execPath, [path.join(ROOT, 'server', 'build.cjs')], { stdio: 'ignore' });
const sleep = ms => new Promise(r => setTimeout(r, ms)); let answer = 0, slow = 0, srv; const Q = process.env.PRACTICE ? '?practice' : '', PK = Q ? 'practice:' : '';
const site = http.createServer(async (req, res) => {
  const rel = new URL(req.url, 'http://x').pathname.replace(/^\/+/, '') || 'index.html';
  if (rel === 'api') { let b = ''; for await (const c of req) b += c; if (answer) await sleep(answer); const out = await srv.request({ postData: { contents: b } }); res.writeHead(200, { 'Content-Type': 'application/json' }); return res.end(out); }
  if (rel === 'config.js') { if (slow) await sleep(slow); res.writeHead(200, { 'Content-Type': 'text/javascript' }); return res.end("window.TBS_CONFIG = { APPS_SCRIPT_URL: location.origin + '/api', GOOGLE_CLIENT_ID: 'client-123', POLL_SECONDS: 3600, LIVE_URL: '', PRACTICE_URL: location.origin + '/api' };"); }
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
    const ctx = await browser.newContext(Object.assign({ serviceWorkers: 'block' }, vp)), ck = (n, ok) => t.push([name + ': ' + n, !!ok]); await ctx.addInitScript(k => localStorage.setItem(k, 'T-owner'), 'tbs_session'); await ctx.addInitScript(k => Storage.prototype.setItem.call(localStorage, k, 'T-owner'), PK + 'tbs_session');
    const ready = p => p.waitForFunction(() => window.BOOT_READY && STATE && !STATE.loading && ME && !document.documentElement.classList.contains('app-boot'), null, { timeout: 30000 });
    const open = async wait => { const p = await ctx.newPage(); p.on('pageerror', e => errors.push(e.message)); await p.goto(U + Q, { waitUntil: 'commit' }); if (wait !== false) await ready(p); return p; };
    const skel = p => p.evaluate(() => { const d = document.getElementById('skel'); return d && getComputedStyle(d).display !== 'none' ? { n: d.children.length, text: d.textContent } : null; });
    const box = r => r.map(v => Math.round(v)).join();
    slow = answer = 0; let p = await open(); await p.evaluate(() => goTo('event', 'ev_k', 'rg_v')); await sleep(500); await p.evaluate(() => skelSave());
    ck('writing it down leaves the page as it was', await p.evaluate(() => !document.documentElement.classList.contains('shape') && !document.documentElement.classList.contains('skel-cap') && !/Checking/.test(document.getElementById('statusText').textContent))); await p.close();
    slow = 700; answer = 1200; p = await open(false); await p.waitForSelector('header.masthead', { state: 'attached' }); await sleep(350);
    const k = await skel(p); ck('the boxes are there before the app is read (' + (k && k.n) + ')', k && k.n > 15 && await p.evaluate(() => !window.BOOT_READY));
    ck('…no name, no figure', k && !/Mela|Festival|\d/.test(k.text)); ck('…with their headings', k && /Inventory/.test(k.text));
    const rects = sel => p.evaluate(sel => { const vh = innerHeight; return [...document.querySelectorAll(sel)].map(e => e.getBoundingClientRect()).filter(r => r.width > 0 && r.top < vh - 4).map(r => [r.left, r.top, r.width, r.height].map(Math.round).join()); }, sel);
    const a = new Set(await rects('#skel > *')); await p.waitForFunction(() => document.documentElement.classList.contains('shape'), null, { timeout: 8000 });
    ck('the real blank page takes over', !(await skel(p))); const b = await rects('main .panel, main .tcard, main .book'), off = b.filter(x => !a.has(x)); ck('…every box in the same place (' + b.length + ')', b.length > 3 && !off.length); if (off.length) console.log(off, [...a].slice(0, 20));
    await ready(p); await sleep(100); ck('gone once the figures are in', await p.evaluate(() => !document.getElementById('skel')));
    await p.close();
    const none = async (n, f) => { let q = await open(); await q.evaluate(f); await q.close(); slow = 600; q = await open(false); await q.waitForSelector('header.masthead', { state: 'attached' }); await sleep(250); ck(n, !(await skel(q))); await ready(q); slow = 0; await q.close(); };
    const edit = (key, v) => `(() => { skelSave(); const S = JSON.parse(localStorage.getItem('tbs_skel')); S[${JSON.stringify(key)}] = ${JSON.stringify(v)}; localStorage.setItem('tbs_skel', JSON.stringify(S)); window.skelSave = () => {}; })()`;
    await none('left at another place: not used', edit('pos', '{}')); await none('another width: not used', edit('w', 321)); await none('another version: not used', edit('b', 'b1'));
    p = await open(); await p.evaluate(() => { skelSave(); SESSION.clear(); }); ck('signed out: forgotten', await p.evaluate(() => !localStorage.getItem('tbs_skel'))); await ctx.close();
  }
  await browser.close(); site.close(); let bad = 0; if (errors.length) t.push(['errors ' + errors.slice(0, 3).join(' | '), false]);
  t.forEach(([n, ok]) => { if (!ok) bad++; console.log((ok ? 'PASS ' : 'FAIL ') + n); }); console.log(bad ? bad + ' failed' : 'All clear.'); process.exit(bad ? 1 : 0);
})().catch(e => { console.error('STOPPED', e); process.exit(1); });
