/* Optional, needs Playwright + Chromium: node test/browser-season386.js
   b412 (Gita, 13 Dec): Titles & Sections (one window: sections, your title order,
   section and name of each title); Book Order in the arranging bar; headings while arranging. */
const { chromium } = (()=>{ try{ return require('playwright'); }catch(e){
  return require(require('child_process').execSync('npm root -g').toString().trim()+'/playwright'); } })();
const fs = require('fs'), path = require('path'), os = require('os');
const ROOT = path.join(__dirname, '..');
require('child_process').execFileSync(process.execPath, [path.join(ROOT, 'server', 'build.cjs')], { stdio: 'ignore' });
const shot = n => path.join(os.tmpdir(), 'tbs-b412-' + n + '.png');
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
  for (const w of [390, 1150]) {
    const pg = await open('owner@example.com', 'The Owner', w, '?practice');
    await go(pg, 'event', 'rg_in', 'ev_k');
    const menu = await pg.evaluate(() => ({ ts: !!document.querySelector('#sideNav [data-act="stockorder"], .sn-item[data-act="stockorder"], [data-act="stockorder"]'),
      label: ([...document.querySelectorAll('[data-act="stockorder"]')].map(b => b.textContent.trim())[0] || ''),
      sec: !!document.querySelector('[data-act="sections"]'), bo: !!document.querySelector('[data-act="bookorder"]') }));
    t.push([w + 'px menu: one "Titles & Sections", no Edit Sections, no Book Order (' + JSON.stringify(menu) + ')', menu.ts && /Titles & Sections/.test(menu.label) && !menu.sec && !menu.bo]);
    await pg.evaluate(() => titlesModal()); await pg.waitForTimeout(500);
    const m1 = await pg.evaluate(() => ({ secs: document.querySelectorAll('#secList .sec-row').length,
      heads: [...document.querySelectorAll('#soList .ts-sec')].map(h => h.textContent.trim()),
      rows: [...document.querySelectorAll('#soList .ts-row')].map(r => r.dataset.id) }));
    t.push([w + 'px window: sections, then titles under their headings (' + m1.heads + ')', m1.secs >= 3 && m1.heads.length >= 2 && m1.rows.length >= 4]);
    t.push([w + 'px …it fits', await fits(pg)]);
    // Rename Sri Radha (English), move Western to Other, put Govardhana first.
    await pg.evaluate(() => { document.querySelector('#soList [data-te="sri radha|"]').click(); });
    await pg.waitForTimeout(150);
    t.push([w + 'px ✎ shows each language\'s name', await pg.evaluate(() => document.querySelectorAll('#soList .ts-edit input').length >= 2)]);
    t.push([w + 'px …it fits with the names open', await fits(pg)]);
    await pg.screenshot({ path: shot('titles-' + w) });
    await pg.evaluate(() => { const i = document.querySelector('#soList [data-tn="sr_en"]'); i.value = 'Sri Radha (English) 2026';
      const s = document.querySelector('#soList [data-tc="western|"]'); s.value = 'other'; s.dispatchEvent(new Event('change', { bubbles: true })); });
    await pg.waitForTimeout(150);
    const otherHas = await pg.evaluate(() => !!document.querySelector('#soList .so-grp[data-cat="other"] [data-id="western|"]'));
    t.push([w + 'px moving Western to Other shows it under Other at once', otherHas]);
    await pg.evaluate(() => $('#soSave').click()); await pg.waitForTimeout(2500);
    const s1 = await st();
    const bk = id => s1.books.find(b => b.id === id) || {};
    t.push([w + 'px saved: Sri Radha (English) renamed, every Western in Other (' + bk('sr_en').name + ', ' + bk('we_en').cat + '/' + bk('we_ru').cat + ')', bk('sr_en').name === 'Sri Radha (English) 2026' && bk('we_en').cat === 'other' && bk('we_ru').cat === 'other']);
    t.push([w + 'px the page shows the new name', await pg.evaluate(() => (bookById('sr_en') || {}).name === 'Sri Radha (English) 2026')]);
    // Put things back for the next width.
    await O({ action: 'renameBook', bookId: 'sr_en', name: 'Sri Radha (English)', season: SA });
    for (const id of ['we_en', 'we_ru']) await O({ action: 'renameBook', bookId: id, name: bk(id).name, cat: 'big', season: SA });
    // Shelf: Book Order in the arranging bar; headings stay while arranging.
    await pg.evaluate(() => pull()); await pg.waitForTimeout(800);
    await pg.evaluate(() => { const b = document.querySelector('.arr-tg'); if (b) b.click(); }); await pg.waitForTimeout(500);
    const arr = await pg.evaluate(() => ({ on: !!ARRANGE, bo: !!document.querySelector('#arrDock [data-act="bookorder"]') }));
    t.push([w + 'px while arranging, Book Order is in the bar at the foot (' + JSON.stringify(arr) + ')', arr.on && arr.bo]);
    t.push([w + 'px …it fits', await fits(pg)]);
    await pg.evaluate(() => { const b = document.querySelector('#arrDock [data-act="arrange"]'); if (b) b.click(); });
    await pg.context().close();
  }
  // Section headings while arranging (sections set), and the space under them.
  {
    await O({ action: 'setSections', sections: [{ id: 'big', name: 'Big Books' }, { id: 'aotm', name: 'Adventures' }, { id: 'other', name: 'Other' }], season: SA });
    await O({ action: 'adjustStockBulk', location: 'ev_k', items: [{ bookId: 'adv_en', delta: 5 }], override: true, season: SA });
    const pg = await open('owner@example.com', 'The Owner', 1150, '?practice');
    await go(pg, 'event', 'rg_in', 'ev_k');
    const h0 = await pg.evaluate(() => document.querySelectorAll('#invGrid > .sec-h').length);
    await pg.evaluate(() => { const b = document.querySelector('.arr-tg'); if (b) b.click(); }); await pg.waitForTimeout(500);
    const h1 = await pg.evaluate(() => document.querySelectorAll('#invGrid > .sec-h').length);
    t.push(['section headings show on the shelf, and still while arranging (' + h0 + ', ' + h1 + ')', h0 >= 2 && h1 === h0]);
    const gap = await pg.evaluate(() => { const h = [...document.querySelectorAll('#invGrid > .sec-h')][1]; const c = h && h.nextElementSibling;
      return h && c ? Math.round(c.getBoundingClientRect().top - h.getBoundingClientRect().bottom) : -1; });
    t.push(['space between a heading and its cards (' + gap + 'px)', gap >= 8]);
    await pg.screenshot({ path: shot('arrange') });
    await pg.context().close();
  }
  await browser.close();
  let bad = 0; t.forEach(([n, ok]) => { if (!ok) bad++; console.log((ok ? 'PASS ' : 'FAIL ') + n); });
  if (errors.length) { bad++; console.log('FAIL errors: ' + errors.slice(0, 3).join(' | ')); }
  console.log(bad ? bad + ' failed' : 'All clear.');
  process.exit(bad ? 1 : 0);
})();
