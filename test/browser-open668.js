/* Optional, needs Playwright + Chromium: node test/browser-open668.js
   b668 (Gita, 28 Dec: "There was a flash of previous build old data when I loaded the app today. This should NEVER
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
  await O({ action: 'createRegion', regionId: 'rg_v', whLoc: 'wh_v', name: 'Vrindavana', currencies: 'INR,USD', season: SA });
  await O({ action: 'createEvent', eventId: 'ev_k', name: 'OLDNAME Mela', regionId: 'rg_v', season: SA });
  const rename = n => O({ action: 'renameEvent', eventId: 'ev_k', name: n, season: SA });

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

  // Not signed in: the sign-in box, straight away.
  await page.goto(URL0); await sleep(1500);
  ck('not signed in: the sign-in box shows without waiting 4 seconds', await page.evaluate(() => { const b = document.querySelector('#signIn .signin'); return b && getComputedStyle(b).visibility === 'visible'; }));
  await page.evaluate(() => localStorage.setItem('tbs_session', 'T-owner'));
  await reload(); await page.waitForFunction(() => typeof STATE !== 'undefined' && STATE);
  await page.evaluate(() => { CUR_LEVEL = 'event'; CUR_REGION = 'rg_v'; CUR_LOC = 'ev_k'; savePos(); renderAll(); }); await sleep(300);
  ck('the event is on screen, as it was', (await seen()).old > 0);
  ck('the sign-in itself is not in what is kept for the next opening', await page.evaluate(() => { const e = localStorage.getItem('tbs_early'); return !!e && !/T-owner/.test(e); }));

  // Changed since the last visit, and a server that takes 5.5 seconds (longer than the old 4-second limit).
  await rename('NEWNAME Mela'); lag = 5500; log = []; await reload(); await sleep(4900);
  await page.screenshot({ path: path.join(require('os').tmpdir(), 'tbs-b668-opening-' + vp.viewport.width + '.png') });
  let s = await seen();
  ck('a slow server: "Opening…" shows, not the old page (' + JSON.stringify(s) + ')', s.sign > 0 && !s.first);
  ck('…"Opening…" is centred and fits', await page.evaluate(() => { const r = document.querySelector('#bootMsg span').getBoundingClientRect(); return Math.abs((r.left + r.right) / 2 - innerWidth / 2) < 2 && r.left >= 0 && document.documentElement.scrollWidth <= innerWidth + 1; }));
  // b711: meanwhile the page's own boxes, blank: same places and sizes as when the figures come, no name and no figure.
  const boxes = () => page.evaluate(() => [...document.querySelectorAll('main .panel, main .tcard, main .book, main .qcard')].filter(e => e.offsetParent).map(e => { const r = e.getBoundingClientRect(); return [r.left, r.top + scrollY, r.width, r.height].map(Math.round).join(); }));
  const blank = await boxes();
  ck('…the boxes are there, blank (' + blank.length + ')', blank.length > 3 && await page.evaluate(() => { const b = [...document.querySelectorAll('main .panel')].find(e => e.offsetParent); const m = document.querySelector('main').innerText;
    return getComputedStyle(b).visibility === 'visible' && !/NAME|\d/.test(m) && getComputedStyle(document.body).pointerEvents === 'none'; }));
  await page.waitForFunction(() => __seen.now > 0, null, { timeout: 15000 }); lag = 0; await sleep(400); s = await seen();
  { const full = await boxes(); ck('…and none of them moves when the figures come', blank.join('|') === full.join('|')); }
  ck('…then the new page; the old name was never seen, on any frame (' + s.old + ')', s.old === 0 && s.now > 0);
  ck('…nothing for 5.5 seconds: asked again at 1.5 and 4, no more (b700, b730; me ' + n('me') + ', getState ' + n('getState') + ')', [n('me'), n('getState')].every(x => x === 2 || x === 3));   // (this test's server takes 6 requests at a time, the real one more)
  ck('…and both were the early requests', await page.evaluate(() => Array.isArray(window.TBS_EARLY) && !TBS_EARLY.some(x => /"action":"(me|getState)"/.test(x.body))));

  // The server cannot be reached: the saved copy, soon.
  await rename('OLDNAME Mela'); mode = 'down'; await reload(); await sleep(3000); s = await seen();
  ck('no signal: the saved copy opens within 3 seconds, and says Offline', s.now > 0 && /Offline/.test(await page.evaluate(() => $('#statusText').textContent)));
  mode = 'up'; await page.evaluate(() => poll()); await sleep(800);

  // The server says nothing at all: the button after 10 seconds, and it works.
  await rename('NEWNAME Mela'); mode = 'hang'; await reload(); await sleep(9000);
  ck('no answer: nothing old by itself', !(await seen()).first && !(await page.isVisible('#bootOld')));
  await page.waitForSelector('#bootOld', { state: 'visible', timeout: 6000 });
  await page.screenshot({ path: path.join(require('os').tmpdir(), 'tbs-b668-button-' + vp.viewport.width + '.png') });
  const box = await page.locator('#bootOld').boundingBox();
  ck('…"Open the copy saved on this phone" is inside the screen', box.x >= 0 && box.x + box.width <= vp.viewport.width && box.y + box.height <= vp.viewport.height);
  await (vp.hasTouch ? page.tap('#bootOld') : page.click('#bootOld')); await sleep(400); s = await seen();
  ck('…pressed: the saved copy opens', s.old > 0 && await shownNow());
  mode = 'up'; await page.waitForFunction(() => __seen.now > 0, null, { timeout: 10000 }); await sleep(300);
  ck('…and the latest comes in when the server answers', await page.evaluate(() => /NEWNAME/.test(document.querySelector('main').innerText)));

  // Put away and opened again.
  const away = async ms => page.evaluate(ms => { const set = h => { Object.defineProperty(document, 'hidden', { configurable: true, get: () => h }); document.dispatchEvent(new Event('visibilitychange')); };
    set(true); AWAY.at = Date.now() - ms; window.__seen.old = window.__seen.now = window.__seen.first = 0; set(false); }, ms);
  await rename('OLDNAME Mela'); await page.evaluate(() => pull()); await sleep(200); await rename('NEWNAME Mela'); lag = 700;
  await away(6 * 60000); await sleep(3500); s = await seen();
  ck('opened again after 6 minutes away: the old name is not seen (' + s.old + '), the new one is', s.old === 0 && s.now > 0 && await shownNow());
  await away(6 * 60000); await sleep(400); const hid = !(await shownNow()); await sleep(1500);
  ck('…nothing changed meanwhile: shows after the check', hid && await shownNow());
  await away(60000); ck('away for one minute: stays on screen', await shownNow()); await sleep(900);
  mode = 'down'; lag = 0; await away(6 * 60000); await sleep(700); ck('away, and no signal now: shows', await shownNow()); mode = 'up';
  await page.evaluate(() => openModal('<div class="m-body">x</div>')); lag = 700; await away(6 * 60000); await sleep(100);
  ck('a window open: it stays in sight', await shownNow()); await sleep(1500); await page.evaluate(() => closeModal()); lag = 0;

  // A save waiting for a signal goes first; the opening still ends on the server's records.
  await page.evaluate(() => { PENDING.push({ payload: { action: 'renameEvent', eventId: 'ev_k', name: 'NEWNAME Two', opId: 'op-b668-' + Date.now(), season: STATE.activeSeason } }); pendingSave(); });
  log = []; await reload(); await sleep(3500);
  ck('something waiting to be saved: it is sent, and the page opens with it', /NEWNAME Two/.test(await page.evaluate(() => document.querySelector('main').innerText)) && await shownNow() && await page.evaluate(() => !PENDING.length));

  // Finance at its own address, and signing out.
  await page.evaluate(() => { location.hash = '#finance/overview'; }); await sleep(500); await reload(); await sleep(3000);
  ck('Finance opens at its address', await page.evaluate(() => FINP.on && !!FIN.D) && await shownNow());
  await page.evaluate(() => SESSION.clear()); ck('signed out: nothing is kept for an early request', await page.evaluate(() => !localStorage.getItem('tbs_early')));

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
