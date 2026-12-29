/* Optional, needs Playwright + Chromium: node test/browser-instant710.js
   b710 (Gita, 29 Dec 2026: "the opening is still slow. It needs to be instant."): the version on the phone opens without
   waiting to hear of a newer one; a newer one that comes in time is still what opens, with the old one never seen; the program
   is kept as a file of its own, and its loss mends itself; the page is drawn while the server answers. */
const { chromium } = (()=>{ try{ return require('playwright'); }catch(e){
  return require(require('child_process').execSync('npm root -g').toString().trim()+'/playwright'); } })();
const fs = require('fs'), path = require('path'), http = require('http'), zlib = require('zlib'), crypto = require('crypto');
const ROOT = path.join(__dirname, '..'), m = require(ROOT + '/test/mini.js');
m.init();
const sleep = ms => new Promise(r => setTimeout(r, ms));
const src = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
let check = 0, answer = 0; let build = 'b9001', secs = 0, down = false; const gz = {}, asked = [];
const page0 = b => gz[b] = gz[b] || zlib.gzipSync(src.replace(/(id="bld"[^>]*>\s*)b\d+/, '$1' + b));
const site = http.createServer(async (req, res) => {
  if (down) return req.socket.destroy();
  const rel = new URL(req.url, 'http://x').pathname.replace(/^\/+/, '') || 'index.html';
  if (rel === 'index.html') { if (check) await sleep(check); const z = page0(build), et = 'W/"' + build + '"'; asked.push(req.headers['if-none-match'] === et ? 304 : 200);
    if (req.headers.range) { res.writeHead(206); return res.end(zlib.gunzipSync(z).subarray(0, 330000)); }
    if (req.headers['if-none-match'] === et) { res.writeHead(304, { ETag: et }); return res.end(); }
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Content-Encoding': 'gzip', ETag: et, 'Cache-Control': 'max-age=600' });
    const n = 40; for (let i = 0; i < n; i++) { res.write(z.subarray(Math.floor(i * z.length / n), Math.floor((i + 1) * z.length / n))); if (secs) await sleep(secs * 1000 / n); }
    return res.end(); }
  if (rel === 'api') { let b = ''; for await (const c of req) b += c; let p = {}; try { p = JSON.parse(b); } catch (e) {} if (answer) await sleep(answer); res.writeHead(200, { 'Content-Type': 'application/json' }); return res.end(JSON.stringify(m.call(p))); }
  if (rel === 'config.js') { res.writeHead(200, { 'Content-Type': 'text/javascript' }); return res.end("window.TBS_CONFIG = { APPS_SCRIPT_URL: location.origin + '/api', LIVE_URL: '' };"); }
  const f = path.join(ROOT, rel);
  if (!f.startsWith(ROOT) || !fs.existsSync(f) || !fs.statSync(f).isFile()) { res.writeHead(404); return res.end(); }
  res.writeHead(200, { 'Content-Type': /js$/.test(rel) ? 'text/javascript' : 'image/png' }); res.end(fs.readFileSync(f));
});
(async () => {
  await new Promise(r => site.listen(0, 'localhost', r));
  const U = 'http://localhost:' + site.address().port + '/', t = [], errors = [], browser = await chromium.launch({ args: ['--host-resolver-rules=MAP * ~NOTFOUND , EXCLUDE localhost'] });
  for (const [name, vp] of [['iPhone', { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true }], ['Android', { viewport: { width: 412, height: 915 }, isMobile: true, hasTouch: true }], ['Computer', { viewport: { width: 1280, height: 900 } }]]) {
    build = 'b9001'; check = answer = secs = 0; down = false;
    const ctx = await browser.newContext(Object.assign({ serviceWorkers: 'allow' }, vp)), ck = (n, ok) => t.push([name + ': ' + n, !!ok]);
    // Which build is in sight, on every frame.
    await ctx.addInitScript(() => { window.__b = []; const f = () => { try { const x = document.querySelector('main'), b = (document.getElementById('bld') || {}).textContent; if (x && getComputedStyle(x).visibility === 'visible' && !__b.includes(b)) __b.push(b); } catch (e) {} requestAnimationFrame(f); }; f(); });
    const shown = p => p.waitForFunction(() => window.BOOT_READY && !document.documentElement.classList.contains('app-boot') && window.__b.length, null, { timeout: 30000, polling: 30 });
    const open = async () => { const p = await ctx.newPage(); p.on('pageerror', e => errors.push(e.message)); const t0 = Date.now(); await p.goto(U, { waitUntil: 'commit' }); await shown(p); return { p, ms: Date.now() - t0, b: await p.textContent('#bld') }; };
    const app = p => p.evaluate(() => (document.querySelector('script[src^="app-"]') || { getAttribute() {} }).getAttribute('src'));
    let o = await open(); await o.p.evaluate(() => navigator.serviceWorker.ready); await sleep(900); await o.p.close();
    o = await open(); await sleep(700); await o.p.close();
    o = await open(); const js = await app(o.p); ck('the program is a file of its own (' + js + ')', /^app-[0-9a-f]{16}\.js$/.test(js || '')); await o.p.close();
    check = 4000; o = await open(); ck('the version check takes 4 s: the app is open in ' + o.ms + ' ms', o.ms < 2500 && o.b === 'b9001'); await o.p.close(); check = 0; await sleep(4200);
    answer = 900; o = await open(); ck('the server takes a while: drawn out of sight meanwhile, and not drawn again', await o.p.evaluate(() => BOOT_SHOW.pre && BOOT_SHOW.same && !BOOT_SHOW.dirty)); await o.p.close();
    build = 'b9002'; o = await open(); ck('a new version that comes in time opens (' + o.ms + ' ms)', o.b === 'b9002'); ck('…the old one on no frame', await o.p.evaluate(() => __b.join()) === 'b9002');
    ck('…its program too', /^app-/.test(await app(o.p) || ''));
    await o.p.evaluate(async () => { const c = await caches.open('tbs-shell-v2'); for (const k of await c.keys()) if (/\/app-/.test(k.url)) await c.delete(k); }); await o.p.close();
    answer = 0; o = await open().catch(e => null); ck('the program lost: the app mends itself and opens', o && o.b === 'b9002'); if (o) { await sleep(900); await o.p.close(); }
    o = await open(); ck('…and is kept again', /^app-/.test(await app(o.p) || '')); await o.p.close();
    down = true; o = await open(); ck('no signal: opens', o.b === 'b9002'); await o.p.close(); await ctx.close();
  }
  await browser.close(); site.close();
  let bad = 0; if (errors.length) t.push(['errors ' + errors.slice(0, 3).join(' | '), false]);
  t.forEach(([n, ok]) => { if (!ok) bad++; console.log((ok ? 'PASS ' : 'FAIL ') + n); }); console.log(bad ? bad + ' failed' : 'All clear.'); process.exit(bad ? 1 : 0);
})().catch(e => { console.error('STOPPED', e); process.exit(1); });
