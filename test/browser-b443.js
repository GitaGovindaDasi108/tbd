/* Optional, needs Playwright + Chromium: node test/browser-b443.js
   b441–b443 (Gita, 17 Dec 12:45–12:51 IST, practice): Finance lines read as the expense was logged; the app-made "Shipping: N books from A to B" follows renamed places; every menu row is in Reorganize Menu. */
const { chromium } = (()=>{ try{ return require('playwright'); }catch(e){
  return require(require('child_process').execSync('npm root -g').toString().trim()+'/playwright'); } })();
const fs = require('fs'), path = require('path'), os = require('os');
const ROOT = path.join(__dirname, '..');
require('child_process').execFileSync(process.execPath, [path.join(ROOT, 'server', 'build.cjs')], { stdio: 'ignore' });
const shot = n => path.join(os.tmpdir(), 'tbs-b443-' + n + '.png');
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
  // A printing bill on 40 books, 4 of them sent on; and a transfer's shipping cost, named by the app.
  await O({ action: 'adjustStockBulk', location: 'wh_in', items: [{ bookId: 'sr_ru', delta: 40 }], override: true, season: SA, movePrefix: 'Mprint9' });
  await O({ action: 'expSave', id: 'Xprint9', kind: 'record', location: 'rg_in', date: '2026-11-01', desc: 'Printing: Seasons (English) (40 copies)', cur: 'INR', amt: 903054,
    category: 'Other', receipts: [], payTo: {}, forEmail: '*general', by: 'The Owner', bookLink: { k: 'print', src: 'm:Mprint9', shares: {} } });
  await O({ action: 'transferMulti', moves: [{ from: 'wh_in', to: 'ev_k', bookId: 'sr_ru', qty: 4 }], movePrefix: 'Mtx9', season: SA });
  await O({ action: 'transferMulti', moves: [{ from: 'wh_in', to: 'ev_k', bookId: 'sr_ru', qty: 3 }], movePrefix: 'Mtx10', season: SA });   // 7 there now, in two batches
  await O({ action: 'expSave', id: 'Xship9', kind: 'record', location: 'ev_k', date: '2026-12-02', desc: 'Shipping: 4 books from Vrindavana to Kirtan Mela — Vrindavana', cur: 'INR', amt: 500,
    category: 'Shipping', receipts: [], payTo: {}, forEmail: '*general', by: 'The Owner', bookLink: { k: 'tx', src: 'm:Mtx9' } });
  await O({ action: 'editRegion', regionId: 'rg_in', name: 'Vraja', currencies: 'INR,USD' });

  // The server: the practice one names the places as they are now; live keeps the words as logged.
  {
    const qdb = new DatabaseSync(':memory:');
    const qexec = (sql, ...p) => { const st = qdb.prepare(sql); return /^\s*select/i.test(sql) ? st.all(...p) : (st.run(...p), []); };
    console.log = () => {};
    const ps = makeServer({ exec: qexec, timeZone: 'UTC', fetchImpl, googleClientId: 'client-123', adminEmails: 'owner@example.com', practice: true });
    await ps.warm(); console.log = quiet;
    const A = async p => JSON.parse(await ps.request({ postData: { contents: JSON.stringify(p) } }));
    const s = (await A({ action: 'signIn', idToken: await token('owner@example.com', 'The Owner') })).result.session;
    const Q = p => A(Object.assign({ s }, p));
    await Q({ action: 'saveSeason', name: 'Kartika' });
    const sa = (await Q({ action: 'getState' })).state.activeSeason;
    await Q({ action: 'createRegion', regionId: 'rg_in', whLoc: 'wh_in', name: 'Vrindavana', currencies: 'INR,USD', season: sa });
    await Q({ action: 'createEvent', eventId: 'ev_k', name: 'Kirtan Mela', regionId: 'rg_in', season: sa });
    await Q({ action: 'adjustStockBulk', location: 'wh_in', items: [{ bookId: 'sr_ru', delta: 40 }], override: true, season: sa });
    await Q({ action: 'transferMulti', moves: [{ from: 'wh_in', to: 'ev_k', bookId: 'sr_ru', qty: 4 }], movePrefix: 'Mtx9', season: sa });
    await Q({ action: 'expSave', id: 'Xship9', kind: 'record', location: 'ev_k', date: '2026-12-02', desc: 'Shipping: 4 books from Vrindavana to Kirtan Mela — Vrindavana', cur: 'INR', amt: 500,
      category: 'Shipping', receipts: [], payTo: {}, forEmail: '*general', by: 'The Owner', bookLink: { k: 'tx', src: 'm:Mtx9' } });
    await Q({ action: 'editRegion', regionId: 'rg_in', name: 'Vraja', currencies: 'INR,USD' });
    await Q({ action: 'renameEvent', eventId: 'ev_k', name: 'Mela' });
    const pl = ((await Q({ action: 'expList', scope: 'all' })).result || []).find(x => x.id === 'Xship9') || {};
    t.push(['practice server: the shipping cost names the places as they are now (' + pl.desc + ')', /^Shipping: 4 books from Vraja( \(Kartika\))? to Mela — Vraja( \(Kartika\))?$/.test(pl.desc || '')]);
    const ll = ((await O({ action: 'expList', scope: 'all' })).result || []).find(x => x.id === 'Xship9') || {};
    t.push(['live server (b445): the same (' + ll.desc + ')', /^Shipping: 4 books from Vraja( \(Kartika\))? to Kirtan Mela — Vraja/.test(ll.desc || '')]);
  }

  for (const w of [390, 1150]) {
    const tag = w + 'px';
    const pg = await open('owner@example.com', 'The Owner', w, '?practice');
    await go(pg, 'event', 'rg_in', 'ev_k'); await pg.waitForTimeout(500);
    // Every row of the menu is in Reorganize Menu.
    const miss = await pg.evaluate(() => {
      const menu = [...document.querySelectorAll('#sideNav .sn-item')].map(b => snKey(b.outerHTML) || (/Practice/.test(b.textContent) ? 'practice' : '?'));
      menuOrderModal();
      const mo = [...document.querySelectorAll('#moList .mo-row')].map(r => r.dataset.a);
      return { miss: menu.filter(k => !mo.includes(k)), n: menu.length, mo };
    });
    t.push([tag + ': every menu row is in Reorganize Menu (' + miss.n + ' rows; missing: ' + (miss.miss.join(', ') || 'none') + ')', !miss.miss.length && miss.n > 10]);
    t.push([tag + ': …Activity Log, Support, Profile, Sign Out and Keep the menu open among them', ['activity', 'org', 'whoami', 'myexpenses', 'signout', 'snpin'].every(k => miss.mo.includes(k))]);
    t.push([tag + ': …the window fits', await fits(pg)]);
    await pg.screenshot({ path: shot('mo-' + w) });
    // Move Activity Log into Books and Sign Out to the top: the menu follows.
    await pg.evaluate(() => {
      const box = k => document.querySelector('#moList .mo-sec[data-sec="' + k + '"] .mo-items');
      box('books').appendChild(document.querySelector('#moList .mo-row[data-a="activity"]'));
      box('top').appendChild(document.querySelector('#moList .mo-row[data-a="signout"]'));
      document.getElementById('moSave').click();
    });
    await pg.waitForTimeout(1500);
    const where = await pg.evaluate(() => { const k = s => [...document.querySelectorAll(s)].map(b => snKey(b.outerHTML));
      return { books: k('#sideNav .sn-group[data-sec="books"] .sn-item'), first: k('#sideNav .sn-scroll .sn-solo .sn-item'), foot: k('#sideNav .sn-foot .sn-item') }; });
    t.push([tag + ': after saving, Activity Log is in Books (' + where.books.join(', ') + ')', where.books.includes('activity')]);
    t.push([tag + ': …and Sign Out at the top, no longer at the foot', where.first.includes('signout') && !where.foot.includes('signout')]);
    await pg.evaluate(() => { menuOrderModal(); }); await pg.waitForTimeout(300);
    await pg.evaluate(() => { window.confirm = () => true; document.getElementById('moReset').click(); }); await pg.waitForTimeout(1500);
    const back = await pg.evaluate(() => ({ top: snKey(document.querySelector('#sideNav .sn-scroll .sn-solo .sn-item').outerHTML), foot: [...document.querySelectorAll('#sideNav .sn-foot .sn-item')].map(b => snKey(b.outerHTML)) }));
    t.push([tag + ': back to the original order: Activity Log on top, Sign Out at the foot', back.top === 'activity' && back.foot.includes('signout')]);
    // An order saved before b443 (no Top section): Activity Log stays first.
    await pg.evaluate(() => { STATE.menuOrder = { sections: ['money', 'books', 'finance', 'level', 'advanced', 'dev', 'settings'], items: {} }; renderAll(); }); await pg.waitForTimeout(500);
    const old = await pg.evaluate(() => [...document.querySelectorAll('#sideNav .sn-scroll > div')].map(d => d.dataset.sec || d.className).slice(0, 3));
    t.push([tag + ': an order saved earlier keeps Activity Log at the top (' + old.join(' | ') + ')', /sn-solo/.test(old[1]) && old[2] === 'money']);
    await pg.evaluate(() => { STATE.menuOrder = null; renderAll(); });
    if (w === 390) { await pg.evaluate(() => snShow(true)); await pg.waitForTimeout(400); await pg.screenshot({ path: shot('menu-' + w) }); await pg.evaluate(() => snShow(false)); }
    // Finance: each line in the expense's own words.
    await pg.evaluate(() => finGo('expenses', '')); await pg.waitForTimeout(2500);
    const ex = await pg.evaluate(() => [...document.querySelectorAll('#fpBody .fx-item .fx-w')].map(e => e.innerText.trim()));
    t.push([tag + ': Finance › Expenses: the printing bill reads as logged (' + ex.filter(x => /Print/.test(x)).join(' / ') + ')', ex.includes('Printing: Seasons (English) (40 copies)') && !ex.some(x => /^Original Printing/.test(x))]);
    t.push([tag + ': …lines fit', await pg.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)]);
    await pg.evaluate(() => finGo('perbook', '')); await pg.waitForTimeout(2500);
    const sh = await pg.evaluate(() => [...document.querySelectorAll('#fpBody .fx-item')].map(i => i.querySelector('.fx-w').innerText.trim() + ' = ' + i.querySelector('.fx-o').textContent.trim()).find(x => /transferred to/.test(x)) || '');   // b446: transfer first
    t.push([tag + ': b444: 7 books that came in two batches: Original is 7 books\' worth, ₹903054 × 7 / 40 (' + sh + ')', /\(7 Books\).* = ₹158,?03[45]/.test(sh)]);
    const pb = await pg.evaluate(() => [...document.querySelectorAll('#fpBody .fx-item .fx-w')].map(e => e.innerText.trim()));
    t.push([tag + ': Per-Book: the bill in its own words, then which share; a transferred share first, then the bill (b446) (' + pb.join(' / ') + ')', pb.some(x => /^Printing: Seasons \(English\) \(40 copies\) · Original Printing/.test(x)) && pb.some(x => /^Printing Costs transferred to Kirtan Mela \(7 Books\) · Printing: Seasons \(English\) \(40 copies\)/.test(x))]);
    t.push([tag + ': …lines fit', await pg.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1 && [...document.querySelectorAll('#fpBody .fx-row')].every(r => r.scrollWidth <= r.clientWidth + 1))]);
    await pg.screenshot({ path: shot('perbook-' + w) });
    await pg.context().close();
  }
  // Live: unchanged for now.
  {
    const pg = await open('owner@example.com', 'The Owner', 1150, '');
    await go(pg, 'event', 'rg_in', 'ev_k'); await pg.waitForTimeout(500);
    const mo = await pg.evaluate(() => { menuOrderModal(); return [...document.querySelectorAll('#moList .mo-row')].map(r => r.dataset.a); });
    t.push(['live: Reorganize Menu as before (no Sign Out in it yet)', !mo.includes('signout') && mo.includes('menuorder')]);
    await pg.context().close();
  }
  t.push(['no page errors' + (errors.length ? ': ' + errors.slice(0, 3).join(' | ') : ''), !errors.length]);
  await browser.close();
  let bad = 0; t.forEach(([n, ok]) => { if (!ok) bad++; quiet((ok ? '  ok  ' : '  FAIL ') + n); });
  quiet('browser-b443: ' + (t.length - bad) + '/' + t.length + ' passed'); process.exit(bad ? 1 : 0);
})();
