/* Optional, needs Playwright + Chromium: node test/browser-newversion693.js
   b693 (Gita, 29 Dec 2026: "The app is still really slow to load on the phone"): a new version on a weak signal opens behind
   the one on the phone; on a good signal it opens at once; a refresh always gets it; the page is drawn once. */
const { chromium } = (()=>{ try{ return require('playwright'); }catch(e){
  return require(require('child_process').execSync('npm root -g').toString().trim()+'/playwright'); } })();
const fs = require('fs'), path = require('path'), http = require('http'), zlib = require('zlib'), crypto = require('crypto');
const ROOT = path.join(__dirname, '..'), m = require(ROOT + '/test/mini.js');
m.init();
const sleep = ms => new Promise(r => setTimeout(r, ms));
const src = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
let build = 'b9001', secs = 0, down = false; const gz = {}, asked = [];
const page0 = b => gz[b] = gz[b] || zlib.gzipSync(src.replace(/(id="bld"[^>]*>\s*)b\d+/, '$1' + b));
const site = http.createServer(async (req, res) => {
  if (down) return req.socket.destroy();
  const rel = new URL(req.url, 'http://x').pathname.replace(/^\/+/, '') || 'index.html';
  if (rel === 'index.html') { const z = page0(build), et = 'W/"' + build + '"'; asked.push(req.headers['if-none-match'] === et ? 304 : 200);
    if (req.headers.range) { res.writeHead(206); return res.end(zlib.gunzipSync(z).subarray(0, 330000)); }
    if (req.headers['if-none-match'] === et) { res.writeHead(304, { ETag: et }); return res.end(); }
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Content-Encoding': 'gzip', ETag: et, 'Cache-Control': 'max-age=600' });
    if (req.method === 'HEAD') return res.end();   // b730: only asked whether there is a newer one
    const n = 40; for (let i = 0; i < n; i++) { res.write(z.subarray(Math.floor(i * z.length / n), Math.floor((i + 1) * z.length / n))); if (secs) await sleep(secs * 1000 / n); }
    return res.end(); }
  if (rel === 'api') { let b = ''; for await (const c of req) b += c; let p = {}; try { p = JSON.parse(b); } catch (e) {} res.writeHead(200, { 'Content-Type': 'application/json' }); return res.end(JSON.stringify(m.call(p))); }
  if (rel === 'config.js') { res.writeHead(200, { 'Content-Type': 'text/javascript' }); return res.end("window.TBS_CONFIG = { APPS_SCRIPT_URL: location.origin + '/api', LIVE_URL: '' };"); }
  const f = path.join(ROOT, rel);
  if (!f.startsWith(ROOT) || !fs.existsSync(f) || !fs.statSync(f).isFile()) { res.writeHead(404); return res.end(); }
  res.writeHead(200, { 'Content-Type': /js$/.test(rel) ? 'text/javascript' : 'image/png' }); res.end(fs.readFileSync(f));
});
(async () => {
  await new Promise(r => site.listen(0, 'localhost', r));
  const U = 'http://localhost:' + site.address().port + '/', t = [], errors = [], browser = await chromium.launch({ args: ['--host-resolver-rules=MAP * ~NOTFOUND , EXCLUDE localhost'] });
  const ctx = await browser.newContext({ serviceWorkers: 'allow', viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  // (No Playwright routing: it switches off the browser's own cache, which is part of what is tried here.)
  await ctx.addInitScript(() => { window.__draws = 0; addEventListener('DOMContentLoaded', () => { const f = window.renderAll0; if (f) window.renderAll0 = function () { if (STATE) __draws++; return f.apply(this, arguments); }; }); });
  // Each opening is a new tab, as from the home screen.
  const open = async () => { const p = await ctx.newPage(); p.on('pageerror', e => errors.push(e.message)); const t0 = Date.now(); await p.goto(U, { waitUntil: 'commit' });
    await p.waitForFunction(() => window.BOOT_READY && !document.documentElement.classList.contains('app-boot'), null, { timeout: 30000, polling: 30 });
    return { p, ms: Date.now() - t0, b: await p.textContent('#bld') }; };
  const keptB = p => p.evaluate(async () => (/id="bld"[^>]*>\s*(b\d+)/.exec(await (await (await caches.open('tbs-shell-v2')).match('index.html')).text()) || [])[1]);
  let o = await open(); await o.p.evaluate(() => navigator.serviceWorker.ready); await sleep(600); await o.p.close();
  o = await open(); await o.p.close(); asked.length = 0;
  o = await open(); t.push(['same version: opens from the phone, only checked (' + asked + ')', o.b === 'b9001' && !asked.includes(200)]);
  t.push(['the page is drawn once before it shows (' + await o.p.evaluate(() => __draws) + ')', await o.p.evaluate(() => __draws) <= 1]); await o.p.close();
  build = 'b9002'; secs = 0.4; o = await open(); t.push(['new version, good signal: opens at once', o.b === 'b9002']);
  t.push(['…and is kept', await keptB(o.p) === 'b9002']); await o.p.close();
  build = 'b9003'; secs = 8; o = await open(); t.push(['new version, weak signal (8 s to fetch): the app opens in ' + o.ms + ' ms with the version on the phone', o.b === 'b9002' && o.ms < 5000]);
  await sleep(9000); t.push(['…the new one was fetched behind', await keptB(o.p) === 'b9003']); await o.p.close();
  o = await open(); t.push(['…and is there at the next opening', o.b === 'b9003' && o.ms < 4000]);
  build = 'b9004'; secs = 5; await o.p.evaluate(() => { document.querySelector('[data-act="reloadapp"]').click(); }); await sleep(1500);
  await o.p.waitForFunction(() => window.BOOT_READY && !document.documentElement.classList.contains('app-boot'), null, { timeout: 30000 });
  t.push(['↻ Refresh on a weak signal waits for the newest', await o.p.textContent('#bld') === 'b9004']);
  build = 'b9005'; await o.p.reload({ waitUntil: 'commit' }); await o.p.waitForFunction(() => window.BOOT_READY && !document.documentElement.classList.contains('app-boot'), null, { timeout: 30000 });
  t.push(['the browser\'s own refresh too', await o.p.textContent('#bld') === 'b9005']); await o.p.close();
  await sleep(300); secs = 0; down = true; o = await open(); t.push(['no signal: opens the kept version', o.b === 'b9005']); await o.p.close();
  await browser.close(); site.close();
  let bad = 0; if (errors.length) t.push(['errors ' + errors.slice(0, 3).join(' | '), false]);
  t.forEach(([n, ok]) => { if (!ok) bad++; console.log((ok ? 'PASS ' : 'FAIL ') + n); }); console.log(bad ? bad + ' failed' : 'All clear.'); process.exit(bad ? 1 : 0);
})().catch(e => { console.error('STOPPED', e); process.exit(1); });
