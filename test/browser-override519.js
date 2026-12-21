/* Optional, needs Playwright + Chromium: node test/browser-override519.js
   b519 (Gita, 20-21 Dec): 🛠 Developer Override in View as. Viewing as a seller with nothing on their event's shelf,
   Override gives the App Developer their own powers at the same place: Add Stock works there; switching it off is the
   seller's exact view again, now with the stock. Nothing lingers from the other identity; the bar fits at 390 px. */
const { chromium } = (()=>{ try{ return require('playwright'); }catch(e){ return require(require('child_process').execSync('npm root -g').toString().trim()+'/playwright'); } })();
const fs = require('fs'), path = require('path'), http = require('http');
const ROOT = path.join(__dirname, '..');
require('child_process').execFileSync(process.execPath, [path.join(ROOT, 'server', 'build.cjs')], { stdio: 'ignore' });
const SHOT = process.env.SHOT || '/tmp';

(async () => {
  const quiet = console.log; console.log = () => {};
  const { DatabaseSync } = require('node:sqlite');
  const db = new DatabaseSync(':memory:');
  let writes = 0;
  const exec = (sql, ...p) => { const st = db.prepare(sql); if (/^\s*select/i.test(sql)) return st.all(...p); const r = st.run(...p); writes += Number(r.changes) || 0; return []; };
  const { makeServer } = await import(path.join(ROOT, 'server', 'src', 'core.js'));
  const srv = makeServer({ exec, timeZone: 'UTC', fetchImpl: async () => { throw new Error('offline'); }, googleClientId: 'x',
    adminEmails: 'gita@example.com', practice: true, liveUrl: '', liveSecret: '' });
  await srv.warm();
  const ask = async p => JSON.parse(await srv.request({ postData: { contents: JSON.stringify(p) } }));
  exec('INSERT INTO session (token, email, exp, made) VALUES (?, ?, ?, ?)', 'tokG', 'gita@example.com', Date.now() + 864e5, Date.now());
  const O = p => ask(Object.assign({ s: 'tokG' }, p));
  await O({ action: 'saveSeason', name: 'Book Tour' });
  const SA = (await O({ action: 'getState' })).state.activeSeason;
  await O({ action: 'createRegion', regionId: 'rg_d', whLoc: 'wh_d', name: 'Delhi', currencies: 'INR', season: SA });
  await O({ action: 'createEvent', eventId: 'ev_g', name: 'Gita Jayanti', regionId: 'rg_d', season: SA });
  await O({ action: 'peopleAdd', email: 'sv@example.com', name: 'Vishal Seller', role: 'S', placeId: 'ev_g' });
  const book = (await O({ action: 'getState', season: SA })).state.books.find(b => !b.partnerId).id;
  console.log = quiet;
  console.log = quiet;
  const t = [];
  const asked = [];
  const http1 = http.createServer((req, res) => {
    const u = new URL(req.url, 'http://x'); let f = path.join(ROOT, decodeURIComponent(u.pathname));
    if (f.endsWith('/')) f += 'index.html';
    if (!f.startsWith(ROOT) || !fs.existsSync(f)) { res.writeHead(404); res.end(); return; }
    const type = /\.html$/.test(f) ? 'text/html' : /\.(js|gs)$/.test(f) ? 'text/javascript' : /\.wasm$/.test(f) ? 'application/wasm' : 'application/octet-stream';
    res.writeHead(200, { 'Content-Type': type }); fs.createReadStream(f).pipe(res);
  }).listen(0);
  const PORT = http1.address().port;
  const browser = await chromium.launch();
  for (const vp of [{ tag: '390', width: 390, height: 844 }, { tag: 'desk', width: 1280, height: 900 }]) {
    const T = vp.tag + ': ';
    const ctx = await browser.newContext({ viewport: { width: vp.width, height: vp.height }, serviceWorkers: 'block' });
    await ctx.addInitScript(() => { try { localStorage.setItem('practice:tbs_session', 'tokG'); } catch (e) {} });
    await ctx.route(/tbs-practice/, async route => {
      const body = route.request().postData() || '{}';
      let p = {}; try { p = JSON.parse(body); } catch (e) {}
      asked.push(p);
      const text = route.request().method() === 'POST' ? await srv.request({ postData: { contents: body } }) : '{"ok":true}';
      route.fulfill({ status: 200, contentType: 'application/json', headers: { 'Access-Control-Allow-Origin': '*' }, body: text });
    });
    await ctx.route(/accounts\.google\.com|fonts\.(googleapis|gstatic)/, r => r.fulfill({ status: 200, body: '' }));
    const page = await ctx.newPage();
    const errs = []; page.on('pageerror', e => errs.push(String(e)));
    const ready = () => page.waitForFunction(() => typeof ME !== 'undefined' && ME && ME.email && typeof STATE !== 'undefined' && STATE && !STATE.loading, null, { timeout: 30000 }).then(() => page.waitForTimeout(1200));
    const shelf = () => page.evaluate(b => invQty('ev_g', b), book);
    const spill = () => page.evaluate(() => { const b = document.getElementById('viewAsBar'); return b ? [...b.querySelectorAll('*')].concat([b]).filter(e => e.getBoundingClientRect().right > innerWidth + 1 || e.scrollWidth > e.clientWidth + 1).map(e => e.className || e.tagName) : ['no bar']; });
    await page.goto('http://127.0.0.1:' + PORT + '/index.html?practice');
    await ready();
    await page.evaluate(() => viewAsStart({ email: 'sv@example.com', label: 'Vishal Seller' }));
    await ready();
    const v1 = await page.evaluate(() => ({ me: ME.email, loc: CUR_LOC, bar: document.getElementById('viewAsBar').textContent.replace(/\s+/g, ' ') }));
    t.push([T + 'viewing as the seller, at their event (' + v1.me + ', ' + v1.loc + ')', v1.me === 'sv@example.com' && v1.loc === 'ev_g' && /Developer Override/.test(v1.bar)]);
    const s0 = await shelf();
    t.push([T + 'their shelf has what the server says (' + s0 + ')', s0 === (vp.tag === '390' ? 0 : 7)]);
    const denied = await page.evaluate(async b => { try { const d = await post({ action: 'adjustStockBulk', location: 'ev_g', items: [{ bookId: b, delta: 7 }], override: true, opId: newOpId() }); return d.ok ? 'allowed' : d.error; } catch (e) { return 'refused: ' + e.message; } }, book);
    t.push([T + 'as the seller, adding stock is refused (' + String(denied).slice(0, 60) + ')', denied !== 'allowed']);
    await page.screenshot({ path: SHOT + '/override519-viewing-' + vp.tag + '.png' });
    t.push([T + 'View as bar: nothing spills (' + (await spill()).join(',') + ')', !(await spill()).length]);
    // Override on.
    asked.length = 0;
    await page.$eval('#viewAsBar [data-act="vaovron"]', b => b.click());
    await ready();
    const v2 = await page.evaluate(() => ({ me: ME.email, loc: CUR_LOC, bar: document.getElementById('viewAsBar').textContent.replace(/\s+/g, ' '), cls: document.getElementById('viewAsBar').className }));
    t.push([T + 'Override: I am myself again, at the same event (' + v2.me + ', ' + v2.loc + ')', v2.me === 'gita@example.com' && v2.loc === 'ev_g' && /Developer Override/.test(v2.bar) && /Back to Vishal Seller/.test(v2.bar)]);
    t.push([T + 'Override: no request goes as the seller', asked.length > 0 && !asked.some(p => p.va)]);
    const added = await page.evaluate(async b => { try { const d = await post({ action: 'adjustStockBulk', location: 'ev_g', items: [{ bookId: b, delta: 7 }], override: true, opId: newOpId() }); return d.ok ? 'ok' : d.error; } catch (e) { return e.message; } }, book);
    t.push([T + 'Override: Add Stock at the seller\'s event works (' + added + ')', added === 'ok']);
    await page.screenshot({ path: SHOT + '/override519-on-' + vp.tag + '.png' });
    t.push([T + 'Override bar: nothing spills (' + (await spill()).join(',') + ')', !(await spill()).length]);
    // Override off: the seller's view, now with stock.
    await page.$eval('#viewAsBar [data-act="vaovroff"]', b => b.click());
    await ready();
    const v3 = await page.evaluate(() => ({ me: ME.email, loc: CUR_LOC }));
    t.push([T + 'Back to the seller\'s exact view (' + v3.me + ', ' + v3.loc + ') with the new stock (' + (await shelf()) + ')', v3.me === 'sv@example.com' && v3.loc === 'ev_g' && (await shelf()) === s0 + 7]);
    // b522: Recording Training Videos: live look, no practice banner, no View as bar; App Development › Stop recording.
    await page.goto('http://127.0.0.1:' + PORT + '/index.html?practice#sales'); await ready();
    const r0 = await page.evaluate(() => ({ cls: document.documentElement.classList.contains('practice'), bg: getComputedStyle(document.querySelector('header.masthead')).backgroundImage }));
    await page.$eval('#viewAsBar [data-act="recstart"]', b => b.click());
    await ready();
    const vis = sel => { const e = document.querySelector(sel); return !!e && e.getClientRects().length > 0; };
    const r1 = await page.evaluate(vis => { vis = eval(vis); return { me: ME.email, cls: document.documentElement.classList.contains('practice'),
      bg: getComputedStyle(document.querySelector('header.masthead')).backgroundImage, pb: vis('#practiceBar'), va: vis('#viewAsBar'),
      pad: getComputedStyle(document.body).paddingTop, title: document.title, stop: !!document.querySelector('#sideNav [data-act="recstop"]'),
      stopTxt: (document.querySelector('#sideNav [data-act="recstop"]') || {}).textContent || '' }; }, vis.toString());
    t.push([T + 'b522: recording: live colours, no practice banner, no View as bar (' + JSON.stringify(r1).slice(0, 160) + ')',
      r0.cls && !r1.cls && r0.bg !== r1.bg && !r1.pb && !r1.va && r1.pad === '0px' && r1.title === 'Transcendental Book Sales' && r1.me === 'sv@example.com']);
    t.push([T + 'b522: App Development › Stop recording is in the menu while viewing as the seller', r1.stop && /Stop recording/.test(r1.stopTxt)]);
    await page.evaluate(() => scrollTo(0, 0)); await page.waitForTimeout(200);
    await page.screenshot({ path: SHOT + '/override519-recording-' + vp.tag + '.png' });
    await page.reload(); await ready();
    t.push([T + 'b522: still recording after a reload (this tab)', await page.evaluate(() => !document.documentElement.classList.contains('practice') && !document.getElementById('practiceBar').getClientRects().length)]);
    // Open the menu and tap Stop recording.
    await page.evaluate(() => { const b = document.querySelector('#snFab'); if (b && b.getClientRects().length) b.click(); });
    await page.waitForTimeout(300);
    await page.evaluate(() => { const g = document.querySelector('#sideNav .sn-group[data-sec="dev"]'); if (g && g.classList.contains('shut')) g.querySelector('.sn-gh').click(); });
    await page.waitForTimeout(300);
    await page.screenshot({ path: SHOT + '/override519-stopmenu-' + vp.tag + '.png' });
    await page.$eval('#sideNav [data-act="recstop"]', b => b.click());
    await page.waitForLoadState('load'); await ready();
    const r2 = await page.evaluate(() => ({ cls: document.documentElement.classList.contains('practice'), pb: !!document.getElementById('practiceBar') && document.getElementById('practiceBar').getClientRects().length > 0,
      va: !!document.getElementById('viewAsBar') && document.getElementById('viewAsBar').getClientRects().length > 0, hash: location.hash, stop: !!document.querySelector('#sideNav [data-act="recstop"]') }));
    t.push([T + 'b522: Stop recording: back to the main screen with the practice look and bars (' + JSON.stringify(r2) + ')', r2.cls && r2.pb && r2.va && r2.hash === '' && !r2.stop]);
    t.push([T + 'b522: Stop recording is not offered in Reorganize Menu', await page.evaluate(() => { menuOrderModal(); const ok = !/Stop recording/.test(document.body.innerText.slice(-20000)); document.querySelectorAll('.overlay').forEach(o => o.remove()); return ok; })]);
    // Stopping clears the override.
    await page.$eval('#viewAsBar [data-act="viewstop"]', b => b.click());
    await ready();
    t.push([T + 'b522: Stop viewing brings the practice colours back', await page.evaluate(() => document.documentElement.classList.contains('practice'))]);
    t.push([T + 'Stop viewing: myself, no bar, no override left', await page.evaluate(() => ME.email === 'gita@example.com' && !document.getElementById('viewAsBar') && !VA_OVR.get())]);
    t.push([T + 'no page errors (' + errs.slice(0, 2).join(' | ') + ')', !errs.length]);
    await ctx.close();
  }
  await browser.close(); http1.close();
  let bad = 0;
  t.forEach(([n, ok]) => { if (!ok) bad++; console.log((ok ? 'ok   ' : 'FAIL ') + n); });
  console.log(bad ? bad + ' FAILED' : 'all ok'); process.exit(bad ? 1 : 0);
})().catch(e => { console.log('STOPPED ' + (e && e.stack || e)); process.exit(1); });
