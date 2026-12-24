/* Optional, needs Playwright + Chromium: node test/browser-solo500.js
   b500 (Gita, 20 Dec 2026): Solo training. The practice server runs here on Node (the real core.js and Code.gs);
   the page is served from this folder. Checks: the copy is fetched once, with people's details hidden; in Solo every
   save stays on the phone (the server sees no write and its row count does not move); Group shows the shared copy
   again; the copy survives a reload; "Start my Solo copy over"; nothing spills at 390 px and desktop. */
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
  await O({ action: 'peopleAdd', email: 'rl@example.com', name: 'Rocco Brewer', role: 'RL', placeId: 'rg_d' });
  const book = (await O({ action: 'getState', season: SA })).state.books.find(b => !b.partnerId).id;
  await O({ action: 'adjustStockBulk', location: 'ev_g', items: [{ bookId: book, delta: 9 }], override: true, season: SA });
  await O({ action: 'sell', season: SA, saleId: 'S1', location: 'ev_g', bookId: book, name: 'Radhika Sharma', phone: '+91 98765 43210', legs: [{ type: 'Cash', cur: 'INR', amt: 500 }], override: true });
  console.log = quiet;
  const qty = async () => { const r = ((await O({ action: 'getState', season: SA })).state.inventory || []).find(i => i.location === 'ev_g' && i.bookId === book); return r ? Number(r.qty) : 0; };
  const t = [];
  const startQty = await qty();

  const asked = [];
  const http1 = http.createServer((req, res) => {
    const u = new URL(req.url, 'http://x'); let f = path.join(ROOT, decodeURIComponent(u.pathname));
    if (f.endsWith('/')) f += 'index.html';
    if (!f.startsWith(ROOT) || !fs.existsSync(f)) { res.writeHead(404); res.end(); return; }
    const type = /\.html$/.test(f) ? 'text/html' : /\.(js|gs)$/.test(f) ? 'text/javascript' : /\.wasm$/.test(f) ? 'application/wasm' : /\.png$/.test(f) ? 'image/png' : 'application/octet-stream';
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
      let a = ''; try { a = JSON.parse(body).action || ''; } catch (e) {}
      asked.push(a);
      const text = route.request().method() === 'POST' ? await srv.request({ postData: { contents: body } }) : '{"ok":true}';
      route.fulfill({ status: 200, contentType: 'application/json', headers: { 'Access-Control-Allow-Origin': '*' }, body: text });
    });
    await ctx.route(/accounts\.google\.com|fonts\.(googleapis|gstatic)/, r => r.fulfill({ status: 200, body: '' }));
    const page = await ctx.newPage();
    const errs = []; page.on('pageerror', e => errs.push(String(e)));
    const over = () => page.evaluate(() => [...document.querySelectorAll('#practiceBar, #practiceBar *')]
      .filter(el => el.offsetParent && (el.scrollWidth > el.clientWidth + 1 || el.getBoundingClientRect().right > innerWidth + 1)).map(el => el.className || el.tagName));
    await page.goto('http://127.0.0.1:' + PORT + '/index.html?practice');
    await page.waitForFunction(() => typeof ME !== 'undefined' && ME && ME.email && document.getElementById('practiceBar'), null, { timeout: 30000 });
    await page.waitForTimeout(800);
    // b505: Practice has Practice | Training for an App Developer, and no Group / Solo.
    const seg0 = await page.$$eval('#practiceBar .pb-seg[role=group] button', bs => bs.map(b => b.textContent.trim() + (b.classList.contains('on') ? '*' : '')));
    // b510 (Gita): no Practice | Training toggle; 🎓 Training is its own item in App Development.
    t.push([T + 'b510: 🧪 Practice banner has no toggle and no Solo (' + seg0.join(' | ') + ')', seg0.length === 0]);
    await page.$eval('#sideNav [data-act="dev-training"]', b => b.click());
    await page.waitForFunction(() => typeof DEV_TRAINING !== 'undefined' && DEV_TRAINING && typeof ME !== 'undefined' && ME && ME.email && document.getElementById('practiceBar'), null, { timeout: 30000 });
    await page.waitForTimeout(800);
    const tr = await page.evaluate(() => ({ bar: document.getElementById('practiceBar').textContent.replace(/\s+/g, ' '), trainee: !!ME.trainee, pn: PRACTICE_NEW, reload: !!sessionStorage.getItem('practice:tbs_trainee_reload') }));
    t.push([T + 'b505: switched to 🎓 Training: banner says Training, the server treats me as a trainee, practice-only features off (' + JSON.stringify({ trainee: tr.trainee, pn: tr.pn }) + ')', /🎓 Training space/.test(tr.bar) && tr.trainee && tr.pn === false]);
    const seg = await page.$$eval('#practiceBar .pb-seg[role=group] button', bs => bs.map(b => b.textContent.trim() + (b.classList.contains('on') ? '*' : '')));
    t.push([T + 'Group / Solo switch on the 🎓 Training banner (' + seg.join(' | ') + ')', seg.length === 2 && /Group\*/.test(seg[0]) && /Solo/.test(seg[1])]);
    await page.screenshot({ path: SHOT + '/solo500-group-' + vp.tag + '.png' });
    t.push([T + 'Training banner: nothing spills (' + (await over()).join(', ') + ')', !(await over()).length]);

    // Into Solo: the copy is fetched once, then the page reloads on it.
    asked.length = 0;
    await page.$eval('#practiceBar [data-act="solo-solo"]', b => b.click());
    await page.waitForFunction(() => typeof SOLO_MODE !== 'undefined' && SOLO_MODE && typeof ME !== 'undefined' && ME && document.getElementById('practiceBar'), null, { timeout: 60000 });
    await page.waitForTimeout(1500);
    const bar = await page.$eval('#practiceBar', b => b.textContent.replace(/\s+/g, ' '));
    t.push([T + 'Solo banner says it is your own copy on this phone', /Solo/.test(bar) && /this phone only/.test(bar) && /Start my Solo copy over/.test(bar)]);
    t.push([T + 'the copy was fetched once from the server (' + asked.filter(a => a === 'soloCopy').length + ')', asked.filter(a => a === 'soloCopy').length === 1]);
    await page.screenshot({ path: SHOT + '/solo500-solo-' + vp.tag + '.png' });
    t.push([T + 'Solo banner: nothing spills (' + (await over()).join(', ') + ')', !(await over()).length]);
    // b510 (Gita): the Solo copy works exactly like the app: real names and numbers, nothing swapped.
    const hid = await page.evaluate(async () => { const d = await post({ action: 'getState', season: BASE && BASE.activeSeason });
      const s = JSON.stringify(d.state || {}); return { radhika: /Radhika/.test(s), phone: /98765/.test(s), cust: /Customer \d/.test(s), rocco: /rl@example\.com/.test(s) }; });
    t.push([T + 'b510: the customer\'s real name and phone are in the copy, no stand-ins (' + JSON.stringify(hid) + ')', hid.radhika && hid.phone && !hid.cust]);

    // A save in Solo: nothing reaches the server.
    asked.length = 0; const w0 = writes;
    const r = await page.evaluate(async (a) => { try { const d = await post({ action: 'adjustStockBulk', location: 'ev_g', items: [{ bookId: a.book, delta: 5 }], override: true, opId: newOpId() }); return d.ok; } catch (e) { return String(e.message); } }, { book });
    const soloQ = await page.evaluate(async (a) => { const d = await post({ action: 'getState' }); const x = (d.state.inventory || []).find(i => i.location === 'ev_g' && i.bookId === a.book); return x ? Number(x.qty) : 0; }, { book });
    t.push([T + 'Add Stock in Solo changes the Solo copy (' + r + ', ' + soloQ + ')', r === true && soloQ === startQty + 5]);
    t.push([T + 'the server heard nothing (' + asked.join(',') + ') and wrote no rows (' + (writes - w0) + ')', !asked.filter(a => a !== 'soloCopy').length && writes === w0]);
    t.push([T + 'the shared copy is unchanged (' + (await qty()) + ')', (await qty()) === startQty]);

    // Kept across a reload.
    await page.reload();
    await page.waitForFunction(() => typeof ME !== 'undefined' && ME && document.getElementById('practiceBar'), null, { timeout: 60000 });
    const keptQ = await page.evaluate(async (a) => { const d = await post({ action: 'getState' }); const x = (d.state.inventory || []).find(i => i.location === 'ev_g' && i.bookId === a.book); return x ? Number(x.qty) : 0; }, { book });
    t.push([T + 'the Solo copy is kept after a reload (' + keptQ + ')', keptQ === startQty + 5]);

    // Start over.
    page.once('dialog', d => d.accept());
    asked.length = 0;
    await page.$eval('#practiceBar [data-act="solo-reset"]', b => b.click());
    await page.waitForFunction(() => typeof ME !== 'undefined' && ME && document.getElementById('practiceBar'), null, { timeout: 60000 });
    await page.waitForTimeout(1000);
    const resetQ = await page.evaluate(async (a) => { const d = await post({ action: 'getState' }); const x = (d.state.inventory || []).find(i => i.location === 'ev_g' && i.bookId === a.book); return x ? Number(x.qty) : 0; }, { book });
    t.push([T + 'Start my Solo copy over brings a fresh copy (' + resetQ + ', fetched ' + asked.filter(a => a === 'soloCopy').length + ')', resetQ === startQty]);

    // Back to Group.
    await page.$eval('#practiceBar [data-act="solo-group"]', b => b.click());
    await page.waitForFunction(() => typeof SOLO_MODE !== 'undefined' && !SOLO_MODE && typeof ME !== 'undefined' && ME && document.getElementById('practiceBar'), null, { timeout: 30000 });
    asked.length = 0;
    await page.evaluate(() => post({ action: 'getState' }));
    t.push([T + 'Group asks the shared server again', asked.includes('getState')]);
    await page.$eval('#sideNav [data-act="dev-practice"]', b => b.click());   // b510: App Development › 🧪 Practice
    await page.waitForFunction(() => typeof DEV_TRAINING !== 'undefined' && !DEV_TRAINING && typeof ME !== 'undefined' && ME && document.getElementById('practiceBar'), null, { timeout: 30000 });
    await page.waitForTimeout(600);
    const back = await page.evaluate(() => ({ bar: document.getElementById('practiceBar').textContent, trainee: !!ME.trainee, pn: PRACTICE_NEW }));
    t.push([T + 'b505: back to 🧪 Practice at will (' + JSON.stringify({ trainee: back.trainee, pn: back.pn }) + ')', /🧪 Practice space/.test(back.bar) && !back.trainee && back.pn === true]);
    await page.screenshot({ path: SHOT + '/solo500-practice-' + vp.tag + '.png' });
    t.push([T + 'no page errors (' + errs.slice(0, 2).join(' | ') + ')', !errs.length]);
    await ctx.close();
  }
  await browser.close(); http1.close();
  let bad = 0;
  t.forEach(([n, ok]) => { if (!ok) bad++; console.log((ok ? 'ok   ' : 'FAIL ') + n); });
  console.log(bad ? bad + ' FAILED' : 'all ok'); process.exit(bad ? 1 : 0);
})().catch(e => { console.log('STOPPED ' + (e && e.stack || e)); process.exit(1); });
