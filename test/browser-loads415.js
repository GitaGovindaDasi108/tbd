/* Optional, needs Playwright + Chromium: node test/browser-season386.js
   b415 (Gita, 13 Dec): Reconcile › Save and Return to Warehouse, straight into the return journey,
   in loads: one car or several, to one place or several, each load traced (practice). */
const { chromium } = (()=>{ try{ return require('playwright'); }catch(e){
  return require(require('child_process').execSync('npm root -g').toString().trim()+'/playwright'); } })();
const fs = require('fs'), path = require('path'), os = require('os');
const ROOT = path.join(__dirname, '..');
require('child_process').execFileSync(process.execPath, [path.join(ROOT, 'server', 'build.cjs')], { stdio: 'ignore' });
const shot = n => path.join(os.tmpdir(), 'tbs-b415-' + n + '.png');
const API = 'http://api.test/';

(async () => {
  const quiet = console.log; console.log = () => {};
  const { DatabaseSync } = require('node:sqlite');
  const db = new DatabaseSync(':memory:');
  const exec = (sql, ...p) => { const st = db.prepare(sql); return /^\s*select/i.test(sql) ? st.all(...p) : (st.run(...p), []); };
  const { makeServer } = await import(path.join(ROOT, 'server', 'src', 'core.js'));
  const pair = await crypto.subtle.generateKey({ name: 'RSASSA-PKCS1-v1_5', modulusLength: 2048,
    publicExponent: new Uint8Array([1, 0, 1]), hash: 'SHA-256' }, true, ['sign', 'verify']);
  const pub = Object.assign(await crypto.subtle.exportKey('jwk', pair.publicKey), { kid: 'k1', alg: 'RS256', use: 'sig' });
  const b64 = x => Buffer.from(typeof x === 'string' ? x : JSON.stringify(x)).toString('base64url');
  async function token(email, name) {
    const head = b64({ alg: 'RS256', kid: 'k1', typ: 'JWT' });
    const body = b64({ iss: 'https://accounts.google.com', aud: 'client-123', email, name, email_verified: true,
      exp: Math.floor(Date.now() / 1000) + 3600 });
    const sig = await crypto.subtle.sign('RSASSA-PKCS1-v1_5', pair.privateKey, new TextEncoder().encode(head + '.' + body));
    return head + '.' + body + '.' + Buffer.from(sig).toString('base64url');
  }
  const fetchImpl = async url => {
    if (/oauth2\/v3\/certs/.test(url)) return { ok: true, status: 200, json: async () => ({ keys: [pub] }) };
    if (/open\.er-api/.test(url)) return { ok: true, status: 200, text: async () => JSON.stringify({ rates: { USD: 1, INR: 80, EUR: 0.9 }, time_last_update_utc: 'today' }) };
    throw new Error('offline');
  };
  const live = makeServer({ exec, timeZone: 'UTC', fetchImpl, googleClientId: 'client-123', adminEmails: 'owner@example.com', practiceSecret: 'phrase' });
  const PRAC = 'http://prac.test/', LIVEURL = 'https://live.test/';
  const pdb = new DatabaseSync(':memory:');
  const pexec = (sql, ...p) => { const st = pdb.prepare(sql); return /^\s*select/i.test(sql) ? st.all(...p) : (st.run(...p), []); };
  const toLive = async (url, init) => url === LIVEURL ? { status: 200, ok: true, text: async () => await live.request({ postData: { contents: init.body } }) } : fetchImpl(url, init);
  const prac = makeServer({ exec: pexec, timeZone: 'UTC', fetchImpl: toLive, googleClientId: 'client-123', adminEmails: 'owner@example.com',
    practice: true, liveUrl: LIVEURL, liveSecret: 'phrase' });
  await live.warm();
  console.log = quiet;
  const ask = async p => JSON.parse(await live.request({ postData: { contents: JSON.stringify(p) } }));
  const owner = (await ask({ action: 'signIn', idToken: await token('owner@example.com', 'The Owner') })).result.session;
  const O = p => ask(Object.assign({ s: owner }, p));
  await O({ action: 'saveSeason', name: 'Kartika' });
  const SA = (await O({ action: 'getState' })).state.activeSeason;
  await O({ action: 'createRegion', regionId: 'rg_in', whLoc: 'wh_in', name: 'Vrindavana', currencies: 'INR,USD', season: SA });
  await O({ action: 'createEvent', eventId: 'ev_k', name: 'Kirtan Mela', regionId: 'rg_in', season: SA });
  await O({ action: 'createRegion', regionId: 'rg_eu', whLoc: 'wh_eu', name: 'Croatia', currencies: 'EUR,USD', season: SA });
  await O({ action: 'peopleAdd', email: 'rita@example.com', name: 'Rita', role: 'RL', placeId: 'rg_in' });
  await O({ action: 'peopleAdd', email: 'sam@example.com', name: 'Sam', role: 'S', placeId: 'ev_k' });
  await O({ action: 'setPrices', regionId: 'rg_in', prices: { sr_en: { INR: 2150 }, go_en: { INR: 2150 } }, season: SA });
  await O({ action: 'adjustStockBulk', location: 'ev_k', items: [{ bookId: 'sr_en', delta: 10 }, { bookId: 'go_en', delta: 10 }], override: true, season: SA });
  const t = [], errors = [];
  const browser = await chromium.launch();
  async function open(email, name, width, q) {
    const ctx = await browser.newContext({ viewport: { width, height: 900 } });
    await ctx.addInitScript(tok => { window.__TOKEN = tok; }, await token(email, name));
    const page = await ctx.newPage();
    page.on('pageerror', e => errors.push(email + ': ' + e.message));
    page.on('dialog', d => d.accept());
    await page.route('**/*', async route => {
      const req = route.request(), url = req.url();
      const srv = url.startsWith(PRAC) ? prac : url.startsWith(API) ? live : null;
      if (srv) {
        const body = await srv.request({ postData: { contents: req.postData() || '{}' } });
        return route.fulfill({ status: 200, contentType: 'application/json', body, headers: { 'Access-Control-Allow-Origin': '*' } });
      }
      if (/accounts\.google\.com\/gsi\/client/.test(url)) return route.fulfill({ status: 200, contentType: 'text/javascript', body: `
        window.google = { accounts: { id: { initialize(o){ window.__gsi = o; },
          renderButton(el){ el.innerHTML = '<button id="fakeGsi">Sign in with Google</button>';
            el.querySelector('button').onclick = () => window.__gsi.callback({ credential: window.__TOKEN }); },
          prompt(){} } } };` });
      if (url.startsWith('http://app.test/')) {
        const rel = new URL(url).pathname.replace(/^\/+/, '') || 'index.html';
        if (rel === 'config.js') return route.fulfill({ status: 200, contentType: 'text/javascript',
          body: `window.TBS_CONFIG = { APPS_SCRIPT_URL: '${API}', GOOGLE_CLIENT_ID: 'client-123', POLL_SECONDS: 3600, LIVE_URL: '', PRACTICE_URL: '${API}' };` });
        const f = path.join(ROOT, rel);
        if (fs.existsSync(f) && fs.statSync(f).isFile())
          return route.fulfill({ status: 200, body: fs.readFileSync(f), contentType: f.endsWith('.html') ? 'text/html' : 'text/javascript' });
        return route.fulfill({ status: 404, body: '' });
      }
      return route.fulfill({ status: 204, body: '' });
    });
    await page.goto('http://app.test/index.html' + (q || '')); await page.waitForTimeout(1500);
    await page.click('#fakeGsi'); await page.waitForTimeout(2500);
    return page;
  }
  const fits = pg => pg.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1
    && [...document.querySelectorAll('#modal .m-body, #modal .m-foot, #xdBox')].every(e => e.scrollWidth <= e.clientWidth + 1));
  const go = (pg, lvl, r, c) => pg.evaluate(([l, r, c]) => { CUR_LEVEL = l; CUR_REGION = r; CUR_LOC = c; renderAll(); }, [lvl, r, c]);
  const st = async () => (await O({ action: 'getState', season: SA })).state;
  const hd = (await O({ action: 'saveHolder', regionId: 'rg_in', name: 'Radha Chandra das', phone: '+91 98765 43210', season: SA })).result;
  const q = (s1, l, b) => { const r = (s1.inventory || []).find(x => x.location === l && x.bookId === b); return r ? Number(r.qty) : 0; };
  for (const w of [390, 1150]) {
    const EV = w === 390 ? 'ev_k' : 'ev_k2';
    if (w !== 390) await O({ action: 'createEvent', eventId: 'ev_k2', name: 'Kirtan Mela Two', regionId: 'rg_in', season: SA });
    await O({ action: 'setStockBulk', location: EV, items: [{ bookId: 'sr_en', qty: 10 }, { bookId: 'go_en', qty: 10 }], override: true, season: SA });
    await O({ action: 'setStockBulk', location: 'wh_in', items: [{ bookId: 'sr_en', qty: 0 }, { bookId: 'go_en', qty: 0 }], override: true, season: SA });
    await O({ action: 'setStockBulk', location: hd, items: [{ bookId: 'sr_en', qty: 0 }, { bookId: 'go_en', qty: 0 }], override: true, season: SA });
    const pg = await open('owner@example.com', 'The Owner', w, '?practice');
    await go(pg, 'event', 'rg_in', EV);
    await pg.evaluate(ev => reconModal(ev), EV); await pg.waitForTimeout(600);
    t.push([w + 'px Reconcile at an event has "Transfer the Books" and "Return to Warehouse" (b423)', await pg.evaluate(() => !!$('#ccRet') && /^🚚 Return to Warehouse$/.test($('#ccRet').textContent.trim()) && $('#ccGo').textContent.trim() === 'Transfer the Books')]);
    t.push([w + 'px …it fits', await fits(pg)]);
    await pg.evaluate(() => { document.querySelectorAll('#modal .rc-in').forEach(i => { i.value = i.dataset.book === 'sr_en' ? '9' : '10'; i.dispatchEvent(new Event('input', { bubbles: true })); }); $('#ccRet').click(); });
    await pg.waitForTimeout(2000);
    let s1 = await st();
    t.push([w + 'px the count is saved, the books still at the event (' + q(s1, EV, 'sr_en') + ', ' + q(s1, EV, 'go_en') + ')', q(s1, EV, 'sr_en') === 10 && q(s1, EV, 'go_en') === 10 && (s1.recon || []).some(r => r.location === EV && r.kind === 'book' && r.bookId === 'sr_en' && Number(r.counted) === 9)]);
    const L1 = await pg.evaluate(() => ({ title: $('#modal h3').textContent, cards: document.querySelectorAll('#ldList .ld-card').length,
      dest: document.querySelector('#ldList [data-lf="dest"]').value, sr: document.querySelector('#ldList [data-lf="q"][data-b="sr_en"]').value, go: document.querySelector('#ldList [data-lf="q"][data-b="go_en"]').value }));
    t.push([w + 'px straight into the return journey: one load to the warehouse with the counted books (' + JSON.stringify(L1) + ')', /Return Journey/.test(L1.title) && L1.cards === 1 && L1.dest === 'wh_in' && L1.sr === '9' && L1.go === '10']);
    // b425: a title not in the count is never offered (Gita: "pulling books that I reported as sold").
    // Two cars: car 1 to the warehouse (6 Sri Radha, 10 Govardhana); batch 2 is filled with the rest (3 Sri Radha) and goes to a NEW sub-warehouse.
    await pg.evaluate(() => { const el = document.querySelector('#ldList [data-li="0"][data-lf="q"][data-b="sr_en"]'); el.value = '6'; el.dispatchEvent(new Event('input', { bubbles: true })); });
    await pg.click('#ldAdd'); await pg.waitForTimeout(150);
    t.push([w + 'px "Total books to transfer: 19" at the top', await pg.evaluate(() => /Total books to transfer: 19/.test($('#ldTot').textContent))]);
    const b2 = await pg.evaluate(() => ({ sr: document.querySelector('#ldList [data-li="1"][data-lf="q"][data-b="sr_en"]').value, go: document.querySelector('#ldList [data-li="1"][data-lf="q"][data-b="go_en"]').value,
      toGo: document.querySelector('[data-ldavail="1:sr_en"]').textContent, left: document.querySelector('[data-ldleft="1:sr_en"]').textContent }));
    t.push([w + 'px b425: batch 2 is filled in with 9 − 6 = 3 Sri Radha, 0 Govardhana (' + JSON.stringify(b2) + ')', b2.sr === '3' && b2.go === '' && b2.toGo === '3' && b2.left === '0']);
    t.push([w + 'px two batches carry everything counted (19 of 19)', await pg.evaluate(() => document.querySelectorAll('#ldList .ld-card').length === 2
      && /Every book to transfer is in a batch/.test($('#ldSum').textContent) && /19 of 19/.test($('#ldSum').textContent))]);
    // Destinations: warehouse first, then sub-warehouses, then ＋ New sub-warehouse.
    const opts = await pg.evaluate(() => [...document.querySelectorAll('#ldList [data-li="1"][data-lf="dest"] option')].map(o => o.value));
    t.push([w + 'px b425: "Transfer To" = warehouse (default), sub-warehouses, ＋ New sub-warehouse (' + opts.join(', ') + ')', opts[0] === 'wh_in' && opts.includes(hd) && opts.includes('__newsw')]);
    await pg.evaluate(() => { const set = (i, f, v) => { const el = document.querySelector(`#ldList [data-li="${i}"][data-lf="${f}"]`); el.value = v; el.dispatchEvent(new Event(el.tagName === 'SELECT' ? 'change' : 'input', { bubbles: true })); };
      set(0, 'carrier', 'White Innova, Madhava'); set(0, 'phone', '+91 90000 11111'); set(1, 'carrier', 'Radha'); set(1, 'dest', '__newsw'); });
    await pg.waitForTimeout(150);
    t.push([w + 'px b425: a new sub-warehouse asks who keeps the books (the carrier\'s name filled in)', await pg.evaluate(() => !document.querySelector('[data-ldnew="1"]').hidden && document.querySelector('[data-li="1"][data-lf="swName"]').value === 'Radha')]);
    await pg.evaluate(() => { const el = document.querySelector('[data-li="1"][data-lf="swPhone"]'); el.value = '+91 91111 22222'; el.dispatchEvent(new Event('input', { bubbles: true })); });
    t.push([w + 'px …it fits', await fits(pg)]);
    await pg.screenshot({ path: shot('loads-' + w) });
    await pg.evaluate(() => $('#ldGo').click()); await pg.waitForTimeout(3000);
    s1 = await st();
    const ships = (s1.shipments || []).filter(x => /^Batch \d of 2/.test(x.note || '') && x.status === 'IN_TRANSIT');
    const b2s = ships.find(x => /Batch 2/.test(x.note)) || {};
    const radha = (s1.holders || []).find(h => h.holderId === b2s.toLoc && h.name === 'Radha' && h.regionId === 'rg_in' && h.phone === '+91 91111 22222');
    t.push([w + 'px b425: Radha is a new sub-warehouse', !!radha]);
    t.push([w + 'px b425: both batches are IN TRANSIT; 1 Sri Radha stays at the event, nothing has landed yet', ships.length === 2 && ships.every(x => x.status === 'IN_TRANSIT')
      && q(s1, EV, 'sr_en') === 1 && q(s1, EV, 'go_en') === 0 && q(s1, 'wh_in', 'sr_en') === 0 && q(s1, radha ? radha.holderId : '', 'sr_en') === 0]);
    t.push([w + 'px …each batch is traced to its car and place (' + ships.map(x => x.note).join(' | ') + ')', ships.some(x => /Batch 1 of 2 — White Innova, Madhava \(\+91 90000 11111\) → Vrindavana/.test(x.note) && x.toLoc === 'wh_in')
      && ships.some(x => /Batch 2 of 2 — Radha( \(\+91 91111 22222\))? → Radha/.test(x.note) && radha && x.toLoc === radha.holderId)]);
    await pg.evaluate(() => pull()); await pg.waitForTimeout(800);
    await go(pg, 'region', 'rg_in', 'wh_in');
    t.push([w + 'px b425: the warehouse shows them as in transit, once (' + await pg.evaluate(() => inTransitQty('sr_en') + '/' + outTransitQty('sr_en')) + ')', await pg.evaluate(() => inTransitQty('sr_en') === 9 && outTransitQty('sr_en') === 0)]);
    t.push([w + 'px b425: marked received, batch 2 lands at Radha\'s', await pg.evaluate(id => shipLandsAt((STATE.shipments || []).find(x => x.shipId === id)), (ships.find(x => /Batch 2/.test(x.note)) || {}).shipId) === (radha || {}).holderId]);
    for (const x of ships) await O({ action: 'receiveShipment', shipId: x.shipId, toLoc: x.toLoc, items: Object.entries(JSON.parse(typeof x.manifest === 'string' ? x.manifest : JSON.stringify(x.manifest || {}))).map(([bookId, qty]) => ({ bookId, qty })), season: SA });
    s1 = await st();
    t.push([w + 'px received: warehouse 6 + 10, Radha 3', q(s1, 'wh_in', 'sr_en') === 6 && q(s1, 'wh_in', 'go_en') === 10 && q(s1, radha.holderId, 'sr_en') === 3]);
    await go(pg, 'event', 'rg_in', EV);
    // From the Transfer window too.
    await pg.evaluate(() => transferStockModal()); await pg.waitForTimeout(400);
    t.push([w + 'px Transfer Existing Stock at an event offers "Several loads"', await pg.evaluate(() => !!$('#xfLoads'))]);
    await pg.evaluate(() => $('#xfLoads').click()); await pg.waitForTimeout(300);
    t.push([w + 'px …which opens the return journey for what is here', await pg.evaluate(() => /Return Journey/.test($('#modal h3').textContent) && document.querySelector('#ldList [data-lf="q"][data-b="sr_en"]').value === '1')]);
    await pg.evaluate(() => closeModal());
    await pg.context().close();
    // Live: not there.
    const lv = await open('owner@example.com', 'The Owner', w, '');
    await go(lv, 'event', 'rg_in', EV);
    await lv.evaluate(ev => { try { reconModal(ev); } catch (e) {} }, EV); await lv.waitForTimeout(500);
    t.push([w + 'px live: no Save and Return yet', await lv.evaluate(() => !$('#ccRet'))]);
    await lv.context().close();
  }
  await browser.close();
  let bad = 0; t.forEach(([n, ok]) => { if (!ok) bad++; console.log((ok ? 'PASS ' : 'FAIL ') + n); });
  if (errors.length) { bad++; console.log('FAIL errors: ' + errors.slice(0, 3).join(' | ')); }
  console.log(bad ? bad + ' failed' : 'All clear.');
  process.exit(bad ? 1 : 0);
})();
