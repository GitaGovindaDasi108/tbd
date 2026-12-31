/* Optional, needs Playwright + Chromium: node test/browser-stuck700.js
   b700 (Gita, 29 Dec 2026: "On the desktop app too. It says ... opening for long time"): a request that is never answered
   (a computer waking up) no longer holds "Opening…" for 25 seconds, and a tab whose live line just spoke shows at once.
   The first `stuck` requests of an action are never answered. The live line is a real WebSocket, with a small server here. */
const { chromium } = (()=>{ try{ return require('playwright'); }catch(e){
  return require(require('child_process').execSync('npm root -g').toString().trim()+'/playwright'); } })();
const fs = require('fs'), path = require('path'), http = require('http'), crypto = require('crypto');
const ROOT = path.join(__dirname, '..');
if (!process.env.PAGE) require('child_process').execFileSync(process.execPath, [path.join(ROOT, 'server', 'build.cjs')], { stdio: 'ignore' });
const PAGE = process.env.PAGE || path.join(ROOT, 'index.html');   // PAGE=an older index.html: to compare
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
  const O = async p => { const r = JSON.parse(await srv.request({ postData: { contents: JSON.stringify(Object.assign({ s: 'T-owner' }, p)) } })); if (!r.ok) throw new Error(p.action + ': ' + r.error); tell(); return r; };
  // The live line: says the records' number when opened, when asked, and after a save. mute: it stays open and says nothing.
  const lines = new Set(); let mute = false, lineLag = 0;
  const say = (s, x) => { const b = Buffer.from(x); if (!mute && !s.dead) s.write(Buffer.concat([Buffer.from([0x81, b.length]), b])); };
  let told; const tell = () => told !== srv.rev() && (told = srv.rev(), 1) && lines.forEach(s => say(s, JSON.stringify({ rev: srv.rev() })));
  const SA = (await O({ action: 'getState' })).state.activeSeason;
  await O({ action: 'saveSeason', name: 'Year-Round' }); const SB = (await O({ action: 'getState' })).state.seasons.find(x => x.name === 'Year-Round').seasonId;
  await O({ action: 'setSeason', seasonId: SA });
  await O({ action: 'createRegion', regionId: 'rg_v', whLoc: 'wh_v', name: 'Vrindavana', currencies: 'INR,USD', season: SA });
  await O({ action: 'createEvent', eventId: 'ev_k', name: 'OLDNAME Mela', regionId: 'rg_v', season: SA });
  const rename = n => O({ action: 'renameEvent', eventId: 'ev_k', name: n, season: SA });

  let stuck = {}, log = [], down = false, lag = 0;
  const api = http.createServer(async (req, res) => {
    let b = ''; for await (const c of req) b += c;
    let p = {}; try { p = JSON.parse(b); } catch (e) {}
    log.push(p.action);
    if (down) return req.socket.destroy();
    if (stuck[p.action] > 0) { stuck[p.action]--; return; }
    if (lag) await sleep(lag);
    const out = await srv.request({ postData: { contents: b } }); tell();
    res.writeHead(200, { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*' }); res.end(out);
  });
  api.on('upgrade', (req, s) => {
    s.on('error', () => {}); s.on('close', () => lines.delete(s));
    s.write('HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: ' +
      crypto.createHash('sha1').update(req.headers['sec-websocket-key'] + '258EAFA5-E914-47DA-95CA-C5AB0DC85B11').digest('base64') + '\r\n\r\n');
    lines.add(s); say(s, JSON.stringify({ rev: srv.rev() }));
    s.on('data', d => { const n = d[1] & 127; if ((d[0] & 15) !== 1) return; const m = d.subarray(2, 6), x = Buffer.from(d.subarray(6, 6 + n)).map((c, i) => c ^ m[i % 4]).toString();
      if (x === 'ping') say(s, 'pong'); if (x === 'rev') setTimeout(() => say(s, JSON.stringify({ rev: srv.rev() })), lineLag); });
  });
  await new Promise(r => api.listen(0, 'localhost', r));
  const A = 'localhost:' + api.address().port + '/';
  const site = http.createServer((req, res) => {
    const rel = decodeURIComponent(new URL(req.url, 'http://x').pathname).replace(/^\/+/, '') || 'index.html', f = rel === 'index.html' ? PAGE : path.join(ROOT, rel);
    if (rel === 'config.js') { res.writeHead(200, { 'Content-Type': 'text/javascript' });
      return res.end(`window.TBS_CONFIG = { APPS_SCRIPT_URL: 'http://${A}', GOOGLE_CLIENT_ID: 'client-123', POLL_SECONDS: 3600, LIVE_URL: 'ws://${A}live', PRACTICE_URL: 'http://${A}' };`); }
    if (!fs.existsSync(f) || !fs.statSync(f).isFile()) { res.writeHead(404); return res.end(); }
    res.writeHead(200, { 'Content-Type': TYPES[path.extname(f)] || 'application/octet-stream', 'Cache-Control': 'no-cache' }); res.end(fs.readFileSync(f));
  });
  await new Promise(r => site.listen(0, 'localhost', r));
  const browser = await chromium.launch(), ctx = await browser.newContext(Object.assign({ serviceWorkers: 'block' }, vp));
  await ctx.route(/^https:/, r => /gsi\/client/.test(r.request().url()) ? r.fulfill({ status: 200, contentType: 'text/javascript',
    body: 'window.google={accounts:{id:{initialize(){},renderButton(){},prompt(){}}}};' }) : r.fulfill({ status: 200, contentType: 'text/css', body: '' }));
  // Every frame: when the page is first in sight, and whether an old name ever is.
  await ctx.addInitScript(() => { window.__seen = { t0: 0, first: 0, old: 0, hid: 0 };
    const f = () => { try { const m = document.querySelector('main'), on = m && getComputedStyle(m).visibility === 'visible';
      if (on) { if (!__seen.first) __seen.first = performance.now() - __seen.t0; if (/OLDNAME/.test(document.body.innerText)) __seen.old++; } else __seen.hid++; } catch (e) {} requestAnimationFrame(f); }; f(); });
  const page = await ctx.newPage(); page.on('pageerror', e => errors.push(e.message)); page.on('dialog', d => d.accept());
  const n = a => log.filter(x => x === a).length, seen = () => page.evaluate(() => __seen), main = () => page.evaluate(() => document.querySelector('main').innerText);
  const shows = async () => { await page.waitForFunction(() => __seen.first > 0, null, { timeout: 40000 }); return (await seen()).first / 1000; };
  const ready = () => page.waitForFunction(() => typeof STATE !== 'undefined' && STATE && !document.documentElement.classList.contains('app-boot') && LIVE.open, null, { timeout: 40000 });
  const s1 = x => x.toFixed(1) + ' s';

  await page.goto('http://localhost:' + site.address().port + '/'); await page.evaluate(() => localStorage.setItem('tbs_session', 'T-owner')); await page.reload(); await ready();
  await page.evaluate(() => { CUR_LEVEL = 'event'; CUR_REGION = 'rg_v'; CUR_LOC = 'ev_k'; savePos(); renderAll(); }); await sleep(3500);

  // Opening: the records' request is never answered.
  await rename('NEWNAME Mela'); await sleep(600); await rename('OLDNAME Mela'); await sleep(600); await rename('NEWNAME Mela'); await sleep(400);
  for (const a of ['getState']) {
    stuck = { [a]: 1 }; log = []; await page.reload({ waitUntil: 'commit' }); const x = await shows(); await sleep(300);
    ck(`opening, "${a}" never answered: shows after ${s1(x)} (was 25), with the latest`, x < 3.5 && (await seen()).old === 0 && /NEWNAME/.test(await main()));
    ck('…asked twice, no more (' + n(a) + ')', n(a) === 2);
  }
  await ready(); await sleep(3500); log = []; stuck = {};
  await page.reload({ waitUntil: 'commit' }); await shows(); await sleep(5000);
  ck('an ordinary opening asks once each (me ' + n('me') + ', getState ' + n('getState') + ')', n('me') === 1 && n('getState') === 1);
  await ready();

  // Away and back. gone: how long ago the live line last spoke.
  const hide = () => page.evaluate(() => { window.__h = h => { Object.defineProperty(document, 'hidden', { configurable: true, get: () => h }); document.dispatchEvent(new Event('visibilitychange')); }; __h(true); });
  const back = (gone) => page.evaluate(g => { AWAY.at = Date.now() - 6 * 60000; if (g) LIVE.heard = Date.now() - g; __seen.t0 = performance.now(); __seen.first = __seen.old = __seen.hid = 0; __h(false); }, gone || 0);
  await hide(); log = []; await back(); await sleep(500); let s = await seen();
  ck('back to the tab, line just spoke, nothing saved: at once, never hidden (' + s.hid + ')', s.hid === 0); ck('…still checked once', n('ping') === 1 && n('getState') === 0);
  await hide(); await rename('OLDNAME Mela'); await sleep(100); await page.evaluate(() => pull()); await sleep(400); await rename('NEWNAME Mela'); await sleep(200);
  lag = 500; await back(); let x = await shows(); await sleep(300); s = await seen(); lag = 0;
  ck('…something saved meanwhile: waits (' + s1(x) + '), the old name on no frame (' + s.old + ')', s.hid > 0 && s.old === 0 && /NEWNAME/.test(await main()));
  await sleep(1500);
  await hide(); stuck = { ping: 1 }; lineLag = 400; await back(300000); x = await shows(); s = await seen(); lineLag = 0;
  ck('back after a sleep, the check never answered: the line says so, shows after ' + s1(x), s.hid > 0 && x < 2);
  await sleep(4500); await hide(); stuck = { ping: 1 }; mute = true; log = []; await back(300000); x = await shows();
  ck('…and the line silent too: asked again, shows after ' + s1(x) + ' (was 25)', x < 3 && n('ping') === 2);
  mute = false; await sleep(3500); ck('…the dead line is replaced', await page.evaluate(() => LIVE.open && Date.now() - LIVE.heard < 3000));
  await hide(); down = true; await back(300000); x = await shows(); ck('no signal: shows soon (' + s1(x) + ')', x < 1.5); down = false;
  await sleep(500); await page.evaluate(() => poll()); await sleep(500);

  // Another season, and its request never answered.
  stuck = { setSeason: 1 }; log = []; await page.evaluate(b => { switchSeason(b); }, SB); const t0 = Date.now();
  await page.waitForFunction(() => !document.documentElement.classList.contains('sea-wait') && $('#statusText').textContent.indexOf('Saved') === 0, null, { timeout: 27000 }).catch(() => {});
  ck('switching season, never answered: ' + s1((Date.now() - t0) / 1000), Date.now() - t0 < 4000 && n('setSeason') === 2);
  stuck = { setSeason: 1 }; log = []; await page.evaluate(([a, b]) => { switchSeason(a); setTimeout(() => switchSeason(b), 300); }, [SA, SB]); await sleep(5500);
  ck('switched on meanwhile: the first is not asked again (' + n('setSeason') + ')', n('setSeason') === 2 && await page.evaluate(b => STATE.activeSeason === b, SB));
  ck('nothing sticks out', await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));

  await browser.close(); lines.forEach(s => s.destroy()); api.closeAllConnections(); api.close(); site.close();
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
