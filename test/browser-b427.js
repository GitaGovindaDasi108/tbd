/* Optional, needs Playwright + Chromium: node test/browser-b427.js
   b427 (Gita, 16 Dec, practice): book lists by type then language, sub-warehouses from any place list, sellers edit only their own sales, the whole event's books on a seller's totals. */
const { chromium } = (()=>{ try{ return require('playwright'); }catch(e){
  return require(require('child_process').execSync('npm root -g').toString().trim()+'/playwright'); } })();
const fs = require('fs'), path = require('path'), os = require('os');
const ROOT = path.join(__dirname, '..');
require('child_process').execFileSync(process.execPath, [path.join(ROOT, 'server', 'build.cjs')], { stdio: 'ignore' });
const shot = n => path.join(os.tmpdir(), 'tbs-b427-' + n + '.png');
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
  await O({ action: 'adjustStockBulk', location: 'ev_k', items: [{ bookId: 'sr_en', delta: 13 }, { bookId: 'go_en', delta: 10 }], override: true, season: SA });
  await O({ action: 'createEvent', eventId: 'ev_z', name: 'Zagreb Kirtan', regionId: 'rg_eu', season: SA });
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
    && [...document.querySelectorAll('#modal .m-body, #modal .m-foot, #modal .pp-list, #paySeg button')].every(e => e.scrollWidth <= e.clientWidth + 1));
  const go = (pg, lvl, r, c) => pg.evaluate(([l, r, c]) => { CUR_LEVEL = l; CUR_REGION = r; CUR_LOC = c; renderAll(); }, [lvl, r, c]);
  const st = async () => (await O({ action: 'getState', season: SA })).state;
  const setAmt = (pg, v) => pg.evaluate(v => { const a = $('#pamt'); a.value = v; a.dispatchEvent(new Event('input', { bubbles: true })); }, v);
  let first = true;
  await O({ action: 'adjustStockBulk', location: 'wh_in', items: ['sr_en','sr_ru','go_en','go_ru','we_ru','adv_en'].map(b=>({ bookId: b, delta: 20 })), override: true, season: SA });
  await O({ action: 'adjustStockBulk', location: 'ev_k', items: [{ bookId: 'sr_ru', delta: 3 }, { bookId: 'adv_en', delta: 3 }], override: true, season: SA });
  await O({ action: 'saveHolder', newHolderId: 'hd_isv', regionId: 'rg_in', name: 'Isvara', phone: '', season: SA });
  await O({ action: 'sell', saleId: 'SO1', location: 'ev_k', bookId: 'sr_en', legs: [{ type: 'Cash', cur: 'INR', amt: 2150 }], season: SA });
  const qty = async (loc, b) => (((await st()).inventory || []).find(x => x.location === loc && x.bookId === b) || {}).qty || 0;
  for (const w of [390, 1150]) {
    const tag = w + 'px';
    const pg = await open('owner@example.com', 'The Owner', w, '?practice');
    await go(pg, 'event', 'rg_in', 'ev_k');
    // 1. Lists of books: by type, then language (English first).
    await pg.evaluate(() => loadsModal('ev_k', null)); await pg.waitForTimeout(400);
    const order = await pg.evaluate(() => [...document.querySelectorAll('#ldList [data-li="0"][data-lf="q"]')].map(e => e.dataset.b));
    t.push([tag + ': the batch list goes by type, then language (' + order.join(',') + ')', JSON.stringify(order) === JSON.stringify(['sr_en', 'go_en', 'sr_ru', 'adv_en'].filter(b => order.includes(b))) && order.indexOf('sr_ru') > order.indexOf('go_en')]);
    await pg.evaluate(() => closeModal());
    t.push([tag + ': byKindLang puts English first within each type', await pg.evaluate(() => byKindLang(['sr_ru','adv_en','go_en','sr_en','we_ru'].map(bookById)).map(b => b.id).join(',')) === 'go_en,sr_en,sr_ru,we_ru,adv_en']);
    // 2. Sub-warehouses in the place lists, and a new one from the list.
    await go(pg, 'region', 'rg_in', 'wh_in');
    await pg.evaluate(() => transferStockModal()); await pg.waitForTimeout(500);
    await pg.click('#xfTo .pp-in'); await pg.waitForTimeout(200);
    const rows = await pg.evaluate(() => [...document.querySelectorAll('#xfTo .pp-row')].map(r => r.className.replace('pp-row', '').trim() + '|' + r.textContent));
    t.push([tag + ': Transfer To lists Isvara as a sub-warehouse and offers a new one (' + rows.filter(r => /holder|newsw/.test(r)).join(' / ') + ')', rows.some(r => /pp-holder\|Isvara/.test(r)) && rows.some(r => /pp-newsw\|＋ New sub-warehouse in Vrindavana/.test(r))]);
    t.push([tag + ': …it fits', await fits(pg)]);
    await pg.screenshot({ path: shot('xfto-' + w) });
    if (w === 390) {
      await pg.evaluate(() => [...document.querySelectorAll('#xfTo .pp-row')].find(r => /New sub-warehouse in Vrindavana/.test(r.textContent)).click()); await pg.waitForTimeout(300);
      await pg.fill('.sure-ov .ask-in', 'Syama'); await pg.click('.sure-ov [data-ask="1"]'); await pg.waitForTimeout(1500);
      const made = await pg.evaluate(() => ({ to: ($('#xfTo .pp-in') || {}).value, h: (STATE.holders || []).find(h => h.name === 'Syama') }));
      t.push([tag + ': a new sub-warehouse is made from the list and chosen (' + made.to + ')', !!made.h && /Syama \(sub-warehouse\)/.test(made.to)]);
      // From the warehouse into it, at any time.
      await pg.click('#xfFrom .pp-in'); await pg.waitForTimeout(150);
      await pg.evaluate(() => [...document.querySelectorAll('#xfFrom .pp-row')].find(r => r.dataset.loc === 'wh_in').click()); await pg.waitForTimeout(1200);
      await pg.evaluate(() => { const i = document.querySelector('#xfBody .xf-in[data-book="go_en"]') || document.querySelector('#xfBody .xf-in'); i.value = '4'; i.dispatchEvent(new Event('input', { bubbles: true })); });
      const before = await qty('wh_in', 'go_en');
      await pg.evaluate(() => $('#xfGo').click()); await pg.waitForTimeout(2500);
      const hid = (await st()).holders.find(h => h.name === 'Syama').holderId;
      t.push([tag + ': books move from the warehouse into the new sub-warehouse', await qty(hid, 'go_en') === 4 && await qty('wh_in', 'go_en') === before - 4]);
      // Add Stock can bring books straight into a sub-warehouse.
      await pg.evaluate(() => addStockModal()); await pg.waitForTimeout(500);
      await pg.click('#spPlace .pp-in'); await pg.waitForTimeout(200);
      t.push([tag + ': Add New Stock lists the sub-warehouses too', await pg.evaluate(() => [...document.querySelectorAll('#spPlace .pp-row')].some(r => /Isvara/.test(r.textContent)) && [...document.querySelectorAll('#spPlace .pp-row')].some(r => /New sub-warehouse/.test(r.textContent)))]);
      await pg.evaluate(() => closeModal());
    }
    await pg.context().close();
    // 3. A seller edits only their own sales; sees the whole event's books.
    const sp = await open('sam@example.com', 'Sam', w, '?practice');
    await sp.waitForTimeout(800);
    const tiles = await sp.evaluate(() => $('#totals').innerText.replace(/\s+/g, ' '));
    t.push([tag + ': a seller\'s totals show their own and the whole event\'s books (' + tiles.slice(0, 80) + ')', /MY SALES \d+\s*SOLD/i.test(tiles) && /WHOLE EVENT [1-9]\d*\s*SOLD/i.test(tiles)]);
    t.push([tag + ': …they fit', await sp.evaluate(() => [...document.querySelectorAll('#totals .tcard')].every(c => c.scrollWidth <= c.clientWidth + 1) && document.documentElement.scrollWidth <= innerWidth + 1)]);
    await sp.screenshot({ path: shot('seller-' + w) });
    if (w === 390) {
      const btns = await sp.evaluate(() => { const r = document.querySelector('.log-item[data-id="SO1"]'); return r ? !!r.querySelector('[data-act="editsale"], [data-act="delsale"]') : 'none'; });
      t.push([tag + ': no Edit or Delete on someone else\'s sale (' + btns + ')', btns === false]);
      const r2 = await sp.evaluate(async () => { try { await post({ action: 'sell', saleId: 'SAM1', location: 'ev_k', bookId: 'sr_ru', legs: [{ type: 'Cash', cur: 'INR', amt: 2150 }], by: 'Sam' }); await post({ action: 'editSaleNotes', saleId: 'SAM1', comments: 'mine' }); return 'ok'; } catch (e) { return e.message; } });
      t.push([tag + ': their own sale they can still change (' + r2 + ')', r2 === 'ok']);
    }
    await sp.context().close();
  }
  // (The server's own check is in test/sellerown427.js: this harness sends practice pages to one server.)
  await browser.close();
  t.push(['no page errors' + (errors.length ? ': ' + errors.join(' | ') : ''), !errors.length]);
  let bad = 0; t.forEach(([n, ok]) => { if (!ok) bad++; console.log((ok ? '  ok  ' : '  FAIL ') + n); });
  console.log('browser-b427: ' + (t.length - bad) + '/' + t.length + ' passed'); process.exit(bad ? 1 : 0);
})();
