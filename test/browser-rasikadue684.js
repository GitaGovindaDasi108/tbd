/* Optional, needs Playwright + Chromium: node test/browser-rasikadue684.js   (SHOT=dir for pictures; LIVE=1: the live app, the same since b724)
   b684: a Regional Lead's region page shows what is to go to Rasika in place of the money totals.
   b686: cash person by person: My cash (to Rasika) and Cash owed by others; a transfer of mine never touches another's. */
const { chromium } = (()=>{ try{ return require('playwright'); }catch(e){ return require(require('child_process').execSync('npm root -g').toString().trim()+'/playwright'); } })();
const fs = require('fs'), path = require('path'), ROOT = path.join(__dirname, '..'), SHOT = process.env.SHOT || '', PRACTICE = !process.env.LIVE,
  DUE = PRACTICE ? 'cash you collected and still hold Give to Rasika' : 'due to Rasika Transfer', CASHBTN = PRACTICE ? '[data-act="cashto"]' : '[data-act="rasdue"][data-type="Cash"]';   // b745: who cash goes to next, practice first
require('child_process').execFileSync(process.execPath, [path.join(ROOT, 'server', 'build.cjs')], { stdio: 'ignore' });
(async () => {
  const { DatabaseSync } = require('node:sqlite'), t = [], ck = (n, ok) => t.push([n, !!ok]);
  const { makeServer } = await import(path.join(ROOT, 'server', 'src', 'core.js'));
  const browser = await chromium.launch();
  await Promise.all([{ tag: 'iPhone', w: 390, h: 844, touch: 1 }, { tag: 'Android', w: 360, h: 740, touch: 1 }, { tag: 'desktop', w: 1400, h: 900 }].map(async z => {
    const db = new DatabaseSync(':memory:'), sql = (s, ...p) => { const st = db.prepare(s); return /^\s*select/i.test(s) ? st.all(...p) : (st.run(...p), []); };
    const srv = makeServer({ exec: sql, timeZone: 'UTC', fetchImpl: async () => { throw new Error('offline'); }, googleClientId: 'c', adminEmails: 'owner@example.com', practice: PRACTICE });
    for (const w of ['owner', 'rl', 'sl']) sql('INSERT INTO session (token, email, exp, made) VALUES (?, ?, ?, ?)', w, w + '@example.com', Date.now() + 864e5, Date.now());
    const as = async (w, p) => srv.request({ postData: { contents: JSON.stringify(Object.assign({}, p, { s: w })) } });
    const O = async p => { const r = JSON.parse(await as('owner', p)); if (!r.ok) throw new Error(p.action + ': ' + r.error); return r; };
    const SA = (await O({ action: 'getState' })).state.activeSeason;
    await O({ action: 'saveSeason', name: "Book Tour '27" }); const SB = (await O({ action: 'getState', season: SA })).state.seasons.find(x => /Book Tour/.test(x.name)).seasonId;
    for (const [s, id, n] of [[SA, 'vr', 'Vrindavana'], [SA, 'ma', 'Mayapur'], [SB, 'de', 'Delhi'], [SB, 'mu', 'Mumbai']]) await O({ action: 'createRegion', season: s, regionId: 'rg_' + id, whLoc: 'wh_' + id, name: n, currencies: 'INR' });
    await O({ action: 'createEvent', season: SA, eventId: 'ev_v', name: 'Holi', regionId: 'rg_vr' });
    for (const l of ['wh_vr', 'ev_v']) await O({ action: 'setStockBulk', season: SA, location: l, items: [{ bookId: 'sr_en', qty: 90 }], override: true });
    const sell = (id, loc, type, amt) => O({ action: 'sell', season: SA, saleId: id, location: loc, bookId: 'sr_en', legs: [{ type, cur: 'INR', amt }], ts: Date.now() });
    await sell('s_a1', 'ev_v', 'Cash', 12000); await sell('s_a2', 'wh_vr', 'Cash', 3000.5); await sell('s_a3', 'ev_v', 'Kubera GPay', 900); await sell('s_a5', 'ev_v', 'Card', 650); await sell('s_a4', 'ev_v', 'Main GPay', 7777);
    await O({ action: 'peopleAdd', email: 'rl@example.com', name: 'Lead', role: 'RL', placeId: 'rg_vr' }); { const r = JSON.parse(await as('rl', { action: 'sell', season: SA, saleId: 's_r1', location: 'ev_v', bookId: 'sr_en', legs: [{ type: 'Cash', cur: 'INR', amt: 2500 }], ts: Date.now() })); if (!r.ok) throw new Error(r.error); }
    await O({ action: 'cashMove', season: SA, cashId: 'CMa1', fromAcct: 'ev_v', toAcct: 'BANK', cur: 'INR', amt: 5000, note: '', mine: true });
    await O({ action: 'cashMove', season: SA, cashId: 'CMa2', fromAcct: 'ev_v', toAcct: 'BANK_rg_vr', cur: 'INR', amt: 1000, note: '', mine: true });
    await O({ action: 'setPayAcct', type: 'Main GPay', inhouse: 1 }); await O({ action: 'setPayAcct', type: 'Kubera GPay', outside: 1 });
    await O({ action: 'reconPay', season: SA, location: 'ev_v', items: [{ id: 'rp1', ptype: 'Kubera GPay', cur: 'INR', expected: 900, counted: 900 }] });
    const stockOf = async (s, l) => ((await O({ action: 'getState', season: s })).state.inventory.find(i => i.location === l && i.bookId === 'sr_en') || {}).qty || 0;
    let W = 'rl'; await O({ action: 'peopleAdd', email: 'sl@example.com', name: 'Season Lead', role: 'SL', placeId: SA });
    const ctx = await browser.newContext({ viewport: { width: z.w, height: z.h }, hasTouch: !!z.touch, isMobile: !!z.touch }), page = await ctx.newPage(), errors = [], bodies = [];
    page.on('pageerror', e => errors.push(e.message)); page.on('dialog', d => d.accept());
    await page.addInitScript(k => { localStorage.setItem('practice:tbs_session', k); localStorage.setItem('tbs_session', k);
      const set = Storage.prototype.setItem; Storage.prototype.setItem = function (key, v) { if (/tbs_me$/.test(key)) { try { const o = JSON.parse(v); if (o) { delete o.trainee; v = JSON.stringify(o); } } catch (e) {} } return set.call(this, key, v); }; }, 'rl');
    await page.route('**/*', async route => { const url = route.request().url();
      if (url.endsWith('/config.js')) return route.fulfill({ status: 200, contentType: 'text/javascript', body: fs.readFileSync(path.join(__dirname, 'config.test.js'), 'utf8').replace('CLASSIC_ADMIN: true', 'CLASSIC_ADMIN: false, GOOGLE_CLIENT_ID: "c", PRACTICE_URL: "https://script.google.com/macros/s/TEST/exec"') });
      if (url.includes('script.google.com')) { let q = {}; try { q = JSON.parse(route.request().postData() || '{}'); } catch (e) {} const b = await as(W, q); bodies.push(b); return route.fulfill({ status: 200, contentType: 'application/json', headers: { 'Access-Control-Allow-Origin': '*' }, body: b }); }
      if (url.startsWith('http://app.test/')) { const f = path.join(ROOT, new URL(url).pathname.replace(/^\/+/, '') || 'index.html'); if (fs.existsSync(f) && fs.statSync(f).isFile()) return route.fulfill({ status: 200, body: fs.readFileSync(f), contentType: f.endsWith('.html') ? 'text/html' : f.endsWith('.js') ? 'text/javascript' : undefined }); return route.fulfill({ status: 404, body: '' }); }
      return route.fulfill({ status: 204, body: '' }); });
    await page.goto('http://app.test/index.html' + (PRACTICE ? '?practice' : '')); await page.waitForFunction(() => typeof STATE !== 'undefined' && STATE && STATE.events && ME, null, { timeout: 30000 }); await page.waitForTimeout(1200);
    const shot = async n => { if (SHOT) await page.screenshot({ path: `${SHOT}/b684-${z.tag}-${n}.png` }); };
    const top = () => page.evaluate(() => document.querySelector('#totals').innerText.replace(/\s+/g, ' '));
    const over = () => page.evaluate(() => [...document.querySelectorAll('#totals .tcard')].filter(c => c.scrollWidth > c.clientWidth + 1 || c.getBoundingClientRect().right > innerWidth + 1).map(c => c.textContent.slice(0, 40)));
    await page.evaluate(() => goTo('region', 'rg_vr')); await page.waitForTimeout(700); const T = await top(); await shot('region');
    const panel = await page.evaluate(() => !!document.querySelector('#payPanelRegion').offsetParent);
    const rep = await page.evaluate(() => buildReport('', {}));
    ck(`${z.tag}: My cash is only my own 2,500; the rest is owed by others, by name; a box for each other type (${T})`, new RegExp('MY CASH ₹2,500 ' + DUE, 'i').test(T) && /CASH OWED BY OTHERS ₹10,000\.50 /i.test(T) && /No one named yet ₹1,000/.test(T) && /₹9,000\.50/.test(T) && /KUBERA GPAY ₹900 due to Rasika Transfer/i.test(T) && /CARD ₹650 due to Rasika Transfer/i.test(T) && !/Main GPay|7,?777/i.test(T));
    ck(`${z.tag}: no money totals on the region's page or in its report`, !/Total Collections|Pending Payments|Expenses/i.test(T) && !panel && !/COLLECTIONS BY PAYMENT/i.test(rep) && !/7,?777/.test(rep));
    ck(`${z.tag}: books sold stay`, /6 ?sold/i.test(T));
    ck(`${z.tag}: nothing cut off or past the edge`, !(await over()).length && await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));
    await page.evaluate(() => goTo('event', 'ev_v')); await page.waitForTimeout(600); ck(`${z.tag}: the event's own page is as it was`, /Total Collections/i.test(await top()));
    await page.evaluate(() => goTo('region', 'rg_vr')); await page.waitForTimeout(500);
    const click = q => z.touch ? page.locator(q).first().tap() : page.locator(q).first().click();
    const fits = () => page.evaluate(() => { const m = document.querySelector('#modal'), b = m.querySelector('.m-body') || m, f = m.querySelector('.m-foot').getBoundingClientRect(); return [m, b].every(x => x.scrollWidth <= x.clientWidth + 1) && f.bottom <= innerHeight + 1; });
    const shown = () => page.evaluate(() => document.querySelector('#overlay').classList.contains('show'));
    await click('[data-act="rasdue"][data-type="Card"]'); await page.waitForTimeout(400); await shot('card'); ck(`${z.tag}: Card's button opens its list, which fits`, await fits() && /Holi/.test(await page.evaluate(() => document.querySelector('#modal').innerText)));
    await click('#rdGo'); await page.waitForTimeout(900); const T1 = await top(); ck(`${z.tag}: the Card box goes once transferred (${T1})`, !/CARD/i.test(T1) && !(await shown()));
    await page.evaluate(() => { const b = document.querySelector('#undoBtn') || [...document.querySelectorAll('button')].find(x => /undo/i.test(x.id + x.title + (x.getAttribute('aria-label') || ''))); b.click(); }); await page.waitForTimeout(500);
    await page.evaluate(() => { const b = [...document.querySelectorAll('.overlay.show .btn-primary')].filter(x => x.offsetParent).pop(); if (b) b.click(); }); await page.waitForTimeout(1800); ck(`${z.tag}: undo brings it back`, /CARD ₹650/i.test(await top()));
    await click(CASHBTN); await page.waitForTimeout(400); await shot('cash'); ck(`${z.tag}: Cash's button opens Transfer Cash to Rasika, which fits`, await fits() && /Rasika Siromani/.test(await page.evaluate(() => document.querySelector('#modal').innerText)));
    ck(`${z.tag}: only my own cash is offered (${(await page.evaluate(() => document.querySelector('#modal').innerText)).replace(/\s+/g, ' ')})`, /2,?500/.test(await page.evaluate(() => document.querySelector('#modal').innerText)) && !/12,?000|9,?000|1,?000/.test(await page.evaluate(() => document.querySelector('#modal').innerText)));
    await page.fill('#modal .ct-amt', '2000'); await click('#ctSome'); await page.waitForTimeout(1500); const T2 = await top(); await shot('after'); ck(`${z.tag}: 2,000 given: 500 of mine left, the others' as it was (${T2})`, new RegExp('MY CASH ₹500 ' + DUE, 'i').test(T2) && /OTHERS ₹10,000\.50 /i.test(T2) && !(await shown()));
    const H = await page.evaluate(() => { const keep = STATE, st = JSON.parse(JSON.stringify(STATE)), h = { id: 'Hz', location: 'ev_v', fromId: 'x@example.com', fromName: 'X', toId: 'ras@example.com', toName: 'Rasika Siromani', amounts: { INR: 500 }, status: 'waiting' };
      (st.handovers = st.handovers || []).push(h); rasikaTakes(st, h); rasikaTakes(st, h); const was = cashBalance('ev_v', 'INR'); STATE = st; const o = { st: h.status, left: was - cashBalance('ev_v', 'INR'), holds: cashPeopleAt('ev_v').lead.holds.INR || 0 }; STATE = keep; return o; });
    ck(`${z.tag}: on the page too, cash given to Rasika is with her at once, once ${JSON.stringify(H)}`, H.st === 'received' && H.left === 500);
    const sv = (await O({ action: 'getState', season: SA })).state; ck(`${z.tag}: saved`, sv.cash.filter(c => c.toAcct === 'BANK').reduce((n, c) => n + Number(c.amt), 0) === 7000);
    for (const w of ['sl', 'owner']) { W = w; await page.evaluate(() => { Object.keys(localStorage).filter(k => /me$|state|cache/i.test(k)).forEach(k => localStorage.removeItem(k)); }); await page.reload();
      await page.waitForFunction(e => typeof STATE !== 'undefined' && STATE && STATE.events && ME && ME.email === e, w + '@example.com', { timeout: 30000 }); await page.evaluate(() => goTo('region', 'rg_vr')); await page.waitForTimeout(900); const R = await top(); await shot(w);
      if (w === 'sl') { ck(`${z.tag}: a Season Lead sees Cash owed by others at a region, totals as before (${R})`, /Total Collections/i.test(R) && /OTHERS ₹10,500\.50/i.test(R) && /Lead ₹500/.test(R) && !/MY CASH/i.test(R));
        await page.evaluate(() => goTo('season')); await page.waitForTimeout(900); const Q = await top(); ck(`${z.tag}: and for the whole season (${Q})`, /OTHERS ₹10,500\.50/i.test(Q)); }
      else ck(`${z.tag}: whoever logged a sale sees it as My cash, due to Rasika (${R})`, new RegExp('MY CASH ₹9,000\\.50 ' + DUE, 'i').test(R) && !/OTHERS/i.test(R));
      ck(`${z.tag}: nothing past the edge for ${w}`, !(await over()).length && await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)); }
    ck(`${z.tag}: no page errors ${JSON.stringify(errors.slice(0, 2))}`, !errors.length); await ctx.close();
  }));
  await browser.close(); t.forEach(([n, ok]) => console.log((ok ? 'PASS ' : 'FAIL ') + n));
  const f = t.filter(x => !x[1]).length; console.log(f ? f + ' failed' : 'all ' + t.length + ' passed'); process.exitCode = f ? 1 : 0;
})().catch(e => { console.error('STOPPED', e); process.exit(1); });
