/* Optional, needs Playwright + Chromium: node test/browser-season672.js
   b672: as b668, for switching season and going into Finance (Gita, 28 Dec: "There was a flash of previous build old data when I loaded the app today. This should NEVER
   happen." and "when opening on phones from the "Add to home screen bookmark" it is very slow"):
   what is on screen is read on every frame while the app opens, with the records changed since the last visit. */
const { chromium } = (()=>{ try{ return require('playwright'); }catch(e){
  return require(require('child_process').execSync('npm root -g').toString().trim()+'/playwright'); } })();
const fs = require('fs'), path = require('path'), http = require('http');
const ROOT = path.join(__dirname, '..');
require('child_process').execFileSync(process.execPath, [path.join(ROOT, 'server', 'build.cjs')], { stdio: 'ignore' });
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.png': 'image/png', '.jpeg': 'image/jpeg', '.ico': 'image/x-icon', '.webmanifest': 'application/json' };
const sleep = ms => new Promise(r => setTimeout(r, ms));

async function run(name, vp) {
  const t = [], errors = [], ck = (n, ok) => t.push([name + ': ' + n, !!ok]);
  const { DatabaseSync } = require('node:sqlite');
  const { makeServer } = await import(path.join(ROOT, 'server', 'src', 'core.js'));
  const db = new DatabaseSync(':memory:');
  const exec = (sql, ...p) => { const st = db.prepare(sql); return /^\s*select/i.test(sql) ? st.all(...p) : (st.run(...p), []); };
  const srv = makeServer({ exec, timeZone: 'UTC', fetchImpl: async () => { throw new Error('offline'); }, googleClientId: 'client-123', adminEmails: 'owner@example.com' });
  await srv.warm();
  exec('INSERT OR REPLACE INTO session (token, email, exp, made) VALUES (?, ?, ?, ?)', 'T-owner', 'owner@example.com', Date.now() + 864e5, Date.now());
  const O = async p => { const r = JSON.parse(await srv.request({ postData: { contents: JSON.stringify(Object.assign({ s: 'T-owner' }, p)) } })); if (!r.ok) throw new Error(p.action + ': ' + r.error); return r; };
  const SA = (await O({ action: 'getState' })).state.activeSeason;
  await O({ action: 'createRegion', regionId: 'rg_v', whLoc: 'wh_v', name: 'OLDNAME Mela', currencies: 'INR,USD', season: SA });
  await O({ action: 'createEvent', eventId: 'ev_k', name: 'Festival', regionId: 'rg_v', season: SA });
  await O({ action: 'saveSeason', name: 'Year-Round' });
  const SB = (await O({ action: 'getState' })).state.seasons.find(x => x.name === 'Year-Round').seasonId;
  await O({ action: 'adjustStockBulk', location: 'ev_k', items: [{ bookId: 'sr_en', delta: 10 }], override: true, season: SA });
  await O({ action: 'sell', saleId: 'so1', location: 'ev_k', bookId: 'sr_en', legs: [{ type: 'Cash', cur: 'INR', amt: 300 }], override: true, season: SA });
  const rename = n => O({ action: 'editRegion', regionId: 'rg_v', name: n, currencies: 'INR,USD', season: SA });

  let lag = 0, mode = 'up', log = [];
  const api = http.createServer(async (req, res) => {
    let b = ''; for await (const c of req) b += c;
    let p = {}; try { p = JSON.parse(b); } catch (e) {}
    log.push(p.action);
    if (mode === 'down') return req.socket.destroy();
    if (mode === 'hang') { while (mode === 'hang') await sleep(50); }
    if (lag) await sleep(lag);
    const out = await srv.request({ postData: { contents: b } });
    res.writeHead(200, { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*' }); res.end(out);
  });
  await new Promise(r => api.listen(0, 'localhost', r));
  const site = http.createServer((req, res) => {
    const rel = decodeURIComponent(new URL(req.url, 'http://x').pathname).replace(/^\/+/, '') || 'index.html', f = path.join(ROOT, rel);
    if (rel === 'config.js') { res.writeHead(200, { 'Content-Type': 'text/javascript' });
      return res.end(`window.TBS_CONFIG = { APPS_SCRIPT_URL: 'http://localhost:${api.address().port}/', GOOGLE_CLIENT_ID: 'client-123', POLL_SECONDS: 3600, LIVE_URL: '', PRACTICE_URL: 'http://localhost:${api.address().port}/' };`); }
    if (!f.startsWith(ROOT) || !fs.existsSync(f) || !fs.statSync(f).isFile()) { res.writeHead(404); return res.end(); }
    res.writeHead(200, { 'Content-Type': TYPES[path.extname(f)] || 'application/octet-stream', 'Cache-Control': 'no-cache' }); res.end(fs.readFileSync(f));
  });
  await new Promise(r => site.listen(0, 'localhost', r));
  const URL0 = 'http://localhost:' + site.address().port + '/' + (process.env.PRACTICE ? '?practice' : '');   // PRACTICE=1: the practice space

  const browser = await chromium.launch();
  const ctx = await browser.newContext(Object.assign({ serviceWorkers: 'allow' }, vp));
  await ctx.route(/^https:/, r => /gsi\/client/.test(r.request().url()) ? r.fulfill({ status: 200, contentType: 'text/javascript',
    body: 'window.google={accounts:{id:{initialize(){},renderButton(){},prompt(){}}}};' }) : r.fulfill({ status: 200, contentType: 'text/css', body: '' }));
  // Every frame: is an old or a new name really visible, and the "Opening…" sign?
  await ctx.addInitScript(() => {
    window.__seen = { old: 0, now: 0, sign: 0, first: 0, order: [] };
    const vis = el => el && getComputedStyle(el).visibility === 'visible' && el.getClientRects().length;
    const f = () => { try {
      const m = document.querySelector('main');
      if (m && vis(m)) { const x = document.body.innerText; if (!__seen.first) __seen.first = Math.round(performance.now());
        const o = /OLDNAME/.test(x), n = /NEWNAME/.test(x); if (o) __seen.old++; if (n) __seen.now++; }
      if (vis(document.getElementById('bootMsg'))) __seen.sign++;
    } catch (e) {} requestAnimationFrame(f); }; f();
  });
  const page = await ctx.newPage(); page.on('pageerror', e => errors.push(e.message)); page.on('dialog', d => d.accept());
  const seen = () => page.evaluate(() => __seen), n = a => log.filter(x => x === a).length;
  const shownNow = () => page.evaluate(() => !document.documentElement.classList.contains('app-boot'));
  const reload = () => page.reload({ waitUntil: 'commit' });

  await page.goto(URL0); await page.evaluate(() => localStorage.setItem('tbs_session', 'T-owner')); await reload();
  await page.waitForFunction(() => typeof STATE !== 'undefined' && STATE && !document.documentElement.classList.contains('app-boot'));
  const zero = () => page.evaluate(() => { __seen.old = __seen.now = __seen.first = __seen.sign = 0; }), main = () => page.evaluate(() => document.querySelector('main').innerText);
  const inA = () => page.evaluate(sa => { CUR_LEVEL = 'season'; CUR_REGION = ''; CUR_LOC = SEASON; renderAll(); }, SA);
  await page.evaluate(sa => switchSeason(sa), SA); await inA(); await sleep(300);
  ck('season A shows its region', /OLDNAME/.test(await main()));
  await page.evaluate(sb => switchSeason(sb), SB); await sleep(900);
  // Someone else changes season A meanwhile.
  await rename('NEWNAME Mela'); lag = 900; await zero(); await page.evaluate(sa => { switchSeason(sa); }, SA);
  await sleep(650); let s = await seen();
  ck('back to season A on a slow server: its boxes, blank (b711), no old figures, the top bar stays', !s.sign && !s.old && await page.evaluate(() => getComputedStyle(document.querySelector('header.masthead')).visibility === 'visible'
    && document.documentElement.classList.contains('shape') && [...document.querySelectorAll('main .panel')].some(p => p.offsetParent && getComputedStyle(p).visibility === 'visible') && !/OLDNAME|NEWNAME/.test(document.querySelector('main').innerText)));
  await page.screenshot({ path: path.join(require('os').tmpdir(), 'tbs-b672-season-' + vp.viewport.width + '.png') });
  await sleep(1500); s = await seen();
  ck('…then the new ones; the old name on no frame (' + s.old + ')', s.old === 0 && s.now > 0);
  // Two quick switches: the last one wins and nothing stays hidden.
  await page.evaluate(([a, b]) => { switchSeason(b); setTimeout(() => switchSeason(a), 100); }, [SA, SB]); await sleep(3200);
  ck('two quick switches: the last one shows, nothing stays hidden', await page.evaluate(sa => STATE.activeSeason === sa && !document.documentElement.className.includes('sea-'), SA));
  // Nothing saved since, and the live line open: at once.
  await page.evaluate(sb => switchSeason(sb), SB); await sleep(1800);
  await page.evaluate(sa => { LIVE.open = true; LIVE.heard = Date.now(); LIVE.due = false; const c = seasonCacheLoad(sa); seasonCacheSave(sa, c.state, REV); switchSeason(sa); }, SA);
  ck('nothing saved since, live line open: shows at once', await page.evaluate(() => !document.documentElement.classList.contains('sea-wait')));
  await sleep(1500); await page.evaluate(() => { LIVE.open = false; });
  // No signal: the saved copy.
  await page.evaluate(sb => switchSeason(sb), SB); await sleep(1800); mode = 'down'; await page.evaluate(sa => { switchSeason(sa); }, SA); await sleep(800);
  ck('no signal: the saved copy shows', /NEWNAME/.test(await main()) && await page.evaluate(() => !document.documentElement.classList.contains('sea-wait')));
  mode = 'up'; await page.evaluate(() => pull()); await sleep(1200);
  // Finance: figures from before never first.
  await page.evaluate(() => finGo('overview', '')); lag = 0; await page.waitForFunction(() => FIN.D); await sleep(300);
  await page.evaluate(() => finLeave()); await sleep(300);
  await page.evaluate(() => { FIN.D.stale = 1; window.__fin = []; const r = finRender; finRender = function () { __fin.push(FIN.D && FIN.D.stale ? 'old' : 'new'); return r.apply(this, arguments); }; });
  lag = 500; await page.evaluate(() => { finGo('overview', ''); }); await sleep(250);
  ck('into Finance again: "Adding everything up…" first', /Adding everything up/.test(await page.evaluate(() => $('#fpBody').innerText)));
  await sleep(3000); const f = await page.evaluate(() => __fin); ck('…then only the latest (' + f + ')', f.length > 0 && !f.includes('old'));
  await page.evaluate(() => finLeave()); lag = 0; mode = 'down'; await page.evaluate(() => { finGo('overview', ''); }); await sleep(900);
  ck('Finance with no signal: the figures it had', await page.evaluate(() => !!FIN.D && !/couldn|Adding/.test($('#fpBody').innerText))); mode = 'up';
  ck('nothing sticks out', await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));

  await browser.close(); api.close(); site.close();
  if (errors.length) t.push([name + ': errors ' + errors.slice(0, 3).join(' | '), false]);
  return t;
}
(async () => {
  const quiet = console.log; console.log = () => {};
  const all = (await Promise.all([
    run('iPhone', { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true }),
    run('Android', { viewport: { width: 412, height: 915 }, isMobile: true, hasTouch: true }),
    run('Computer', { viewport: { width: 1280, height: 900 } })])).flat();
  console.log = quiet; let bad = 0;
  all.forEach(([n, ok]) => { if (!ok) bad++; console.log((ok ? 'PASS ' : 'FAIL ') + n); });
  console.log(bad ? bad + ' failed' : 'All clear.'); process.exit(bad ? 1 : 0);
})().catch(e => { console.error('STOPPED', e); process.exit(1); });
