/* Optional, needs Playwright + Chromium: node test/browser-b418.js
   b418 (Gita, 14 Dec): phones are asked once to add the app to the home screen (practice).
   iPhone: Gita's wording with the share icon. Android: our window, then Chrome's own install.
   Never again after an answer; never on a computer. Live since b420. */
const { chromium, devices } = (()=>{ try{ return require('playwright'); }catch(e){
  return require(require('child_process').execSync('npm root -g').toString().trim()+'/playwright'); } })();
const http = require('http'), fs = require('fs'), path = require('path'), os = require('os');
const ROOT = path.join(__dirname, '..');
const TYPES = { '.html':'text/html', '.js':'text/javascript', '.png':'image/png', '.ico':'image/x-icon', '.webmanifest':'application/manifest+json', '.jpeg':'image/jpeg' };
let fails = 0; const ok = (c, m) => { console.log((c ? 'ok   ' : 'FAIL ') + m); if(!c) fails++; };

(async () => {
  const srv = http.createServer((q, r) => { const f = path.join(ROOT, decodeURIComponent(q.url.split('?')[0]).replace(/^\/$/, '/index.html'));
    if(!f.startsWith(ROOT) || !fs.existsSync(f) || fs.statSync(f).isDirectory()){ r.writeHead(404); return r.end(); }
    r.writeHead(200, { 'content-type': TYPES[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(r); });
  await new Promise(r => srv.listen(0, r)); const base = 'http://localhost:' + srv.address().port + '/';
  const browser = await chromium.launch();
  const block = async ctx => { await ctx.route(u => !u.href.startsWith(base), r => r.abort()); };
  const fits = page => page.evaluate(() => { const m = document.querySelector('.a2hs .modal'); if(!m) return 'none';
    const bad = [...m.querySelectorAll('*')].filter(e => e.scrollWidth > e.clientWidth + 1 && getComputedStyle(e).overflowX !== 'visible' || e.getBoundingClientRect().right > m.getBoundingClientRect().right + 1);
    return m.getBoundingClientRect().right <= innerWidth && m.getBoundingClientRect().left >= 0 && !bad.length; });

  // iPhone, practice
  for (const dev of ['iPhone 13', 'iPad Mini']) {
    const ctx = await browser.newContext({ ...devices[dev] }); await block(ctx); const page = await ctx.newPage();
    await page.goto(base + '?practice'); await page.waitForSelector('.a2hs', { timeout: 15000 }).catch(() => {});
    const txt = await page.evaluate(() => (document.querySelector('.a2hs .m-body') || {}).textContent || '');
    ok(/To add app to your home screen:/.test(txt) && /Next to the URL, tap the share icon\s*, click "Add to Home Screen"/.test(txt), dev + ': Gita\'s wording shows');
    ok(await page.$('.a2hs .m-body svg.a2hs-share') !== null, dev + ': share icon sits in the line');
    ok(await fits(page) === true, dev + ': nothing overflows');
    await page.screenshot({ path: path.join(os.tmpdir(), 'tbs-b418-' + dev.replace(/\W/g, '') + '.png') });
    await page.click('.a2hs [data-a2="0"].btn'); ok(!(await page.$('.a2hs')), dev + ': OK closes it');
    await page.reload(); await page.waitForTimeout(6500); ok(!(await page.$('.a2hs')), dev + ': not asked again');
    await ctx.close();
  }
  // Manifest linked on practice only, with the practice favicon
  { const ctx = await browser.newContext(); await block(ctx); const page = await ctx.newPage();
    await page.goto(base + '?practice'); const mf = await page.getAttribute('link[rel=manifest]', 'href');
    ok(mf === 'manifest-practice.webmanifest', 'practice links its manifest');
    const m = JSON.parse(fs.readFileSync(path.join(ROOT, mf), 'utf8')); ok(m.icons.every(i => /favicon-practice/.test(i.src)) && /\?practice/.test(m.start_url), 'practice manifest: practice favicon + opens practice');
    await page.goto(base); const lm = await page.getAttribute('link[rel=manifest]', 'href');
    const L = JSON.parse(fs.readFileSync(path.join(ROOT, lm), 'utf8'));
    ok(lm === 'manifest.webmanifest' && L.icons.every(i => /^home-icon-/.test(i.src) && fs.existsSync(path.join(ROOT, i.src.split('?')[0]))) && L.start_url === './', 'live links its manifest with the home-screen photo');
    ok(/home-icon-180/.test(await page.getAttribute('link[rel=apple-touch-icon]', 'href')) && /favicon\.ico/.test(await page.getAttribute('link[rel=icon]', 'href')), 'live iPhone icon = photo, tab favicon unchanged');
    await page.waitForTimeout(5000); ok(!(await page.$('.a2hs')), 'computer: never asked'); await ctx.close(); }
  // iPhone on live: asked too (live since b420), remembered apart from practice
  { const ctx = await browser.newContext({ ...devices['iPhone 13'] }); await block(ctx); const page = await ctx.newPage();
    await page.goto(base); await page.waitForSelector('.a2hs', { timeout: 15000 }).catch(() => {});
    ok(!!(await page.$('.a2hs svg.a2hs-share')) && await fits(page) === true, 'live iPhone: asked, fits');
    await page.screenshot({ path: path.join(os.tmpdir(), 'tbs-b420-live-iphone.png') });
    await page.click('.a2hs [data-a2="0"].btn'); ok(await page.evaluate(() => localStorage.getItem('tbs_a2hs')) === 'no', 'live iPhone: remembered'); await ctx.close(); }
  // Android, practice: our window, then the browser's own install
  { const ctx = await browser.newContext({ ...devices['Pixel 7'] }); await block(ctx); const page = await ctx.newPage();
    await page.goto(base + '?practice'); await page.waitForTimeout(1500);
    await page.evaluate(() => { const e = new Event('beforeinstallprompt', { cancelable: true }); window.__p = 0;
      e.prompt = () => { window.__p++; }; e.userChoice = Promise.resolve({ outcome: 'accepted' }); window.dispatchEvent(e); });
    await page.waitForSelector('.a2hs', { timeout: 15000 }).catch(() => {});
    ok(/Add this app to your home screen\?/.test(await page.textContent('.a2hs .m-body').catch(() => '')), 'Android: asks');
    ok(await fits(page) === true, 'Android: nothing overflows');
    await page.screenshot({ path: path.join(os.tmpdir(), 'tbs-b418-android.png') });
    await page.click('.a2hs [data-a2="1"]'); await page.waitForTimeout(200);
    ok(await page.evaluate(() => window.__p) === 1, 'Android: Add opens the phone\'s install');
    ok(await page.evaluate(() => localStorage.getItem('tbs_a2hs_pr')) === 'installed', 'Android: remembered');
    await ctx.close(); }
  // Already opened from the home screen: never asked
  { const ctx = await browser.newContext({ ...devices['iPhone 13'] }); await block(ctx);
    await ctx.addInitScript(() => Object.defineProperty(navigator, 'standalone', { get: () => true }));
    const page = await ctx.newPage(); await page.goto(base + '?practice'); await page.waitForTimeout(6500);
    ok(!(await page.$('.a2hs')), 'opened from home screen: not asked'); await ctx.close(); }
  await browser.close(); srv.close();
  console.log(fails ? fails + ' FAILED' : 'all passed'); process.exit(fails ? 1 : 0);
})();
