/* Optional, needs Playwright + Chromium: node test/browser-b358.js
   b358 (Gita, 6 Dec): payment type names can be changed; "Change we owe"
   goes away for a pending payment; a mixed payment's parts all start in the
   place's own currency. */
const { chromium } = (()=>{ try{ return require('playwright'); }catch(e){
  return require(require('child_process').execSync('npm root -g').toString().trim()+'/playwright'); } })();
const fs = require('fs'), path = require('path'), os = require('os');
const ROOT = path.join(__dirname, '..');
require('child_process').execFileSync(process.execPath, [path.join(ROOT, 'server', 'build.cjs')], { stdio: 'ignore' });
const shot = n => path.join(os.tmpdir(), 'tbs-b358-' + n + '.png');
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
  await O({ action: 'createRegion', regionId: 'rg_b', whLoc: 'wh_b', name: 'Mayapur', currencies: 'INR,USD', season: SA });
  const st0 = (await O({ action: 'getState', season: SA })).state;
  const BIG = st0.books.filter(b => (b.cat || 'big') === 'big').map(b => b.id);
  await O({ action: 'setStockBulk', location: 'wh_in', items: [{ bookId: BIG[0], qty: 50 }, { bookId: BIG[1], qty: 50 }], override: true, season: SA });
  await O({ action: 'setPayTypes', kind: 'region', id: 'rg_in', types: ['Cash', 'UPI', 'Card'], top: ['Cash', 'Card'], season: SA });
  const s1 = await O({ action: 'sell', season: SA, saleId: 'S1', location: 'wh_in', bookId: BIG[0], legs: [{ type: 'UPI', cur: 'INR', amt: 300 }] });
  const t = [], errors = [];
  t.push(['(set-up: a sale paid by UPI: ' + (s1.ok ? 'ok' : s1.error) + ')', s1.ok]);
  const browser = await chromium.launch();
  async function open(email, name, width, q, phone) {
    const ctx = await browser.newContext(phone ? { viewport: { width, height: 667 }, isMobile: true, hasTouch: true } : { viewport: { width, height: 900 } });
    await ctx.addInitScript(tok => { window.__TOKEN = tok; }, await token(email, name));
    const page = await ctx.newPage();
    page.on('pageerror', e => errors.push(email + ': ' + e.message));
    page.on('dialog', d => d.accept());
    await page.route('**/*', async route => {
      const req = route.request(), url = req.url();
      if (url.startsWith(API)) {
        const body = await live.request({ postData: { contents: req.postData() || '{}' } });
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
    && [...document.querySelectorAll('#modal .m-body, #modal .m-foot, #fpBody')].every(e => e.scrollWidth <= e.clientWidth + 1));
  const go = (pg, lvl, r, c) => pg.evaluate(([l, r, c]) => { CUR_LEVEL = l; CUR_REGION = r; CUR_LOC = c; renderAll(); }, [lvl, r, c]);
  const fits2 = pg => pg.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1
    && [...document.querySelectorAll('#modal .m-body, #modal .m-foot, .sure-ov .m-body, .sure-ov .m-foot')].every(e => e.scrollWidth <= e.clientWidth + 1));
  const state = async () => (await O({ action: 'getState', season: SA })).state;
  let pg;
  try {
    for (const w of [390, 1150]) {
      pg = await open('owner@example.com', 'The Owner', w);
      await go(pg, 'region', 'rg_in', 'wh_in');
      // ---- Change a payment type's name ----
      await pg.evaluate(() => payTypesModal()); await pg.waitForTimeout(500);
      const nm = w === 390 ? 'PhonePe' : 'UPI';
      const from = w === 390 ? 'UPI' : 'PhonePe';
      t.push([w + 'px: Edit Payment Types has ✎ beside each type', await pg.evaluate(() => document.querySelectorAll('#ptList .pt-ren').length >= 3)]);
      await pg.screenshot({ path: shot('paytypes-' + w) });
      await pg.evaluate(f => document.querySelector(`#ptList .pt-row[data-t="${f}"] .pt-ren`).click(), from); await pg.waitForTimeout(300);
      t.push([w + 'px: ✎ asks for the new name, filled with the old one', await pg.evaluate(f => { const i = document.querySelector('.sure-ov .ask-in'); return !!i && i.value === f; }, from)]);
      t.push([w + 'px: …the window fits', await fits2(pg)]);
      await pg.screenshot({ path: shot('rename-' + w) });
      await pg.fill('.sure-ov .ask-in', nm); await pg.click('.sure-ov [data-ask="1"]'); await pg.waitForTimeout(300);
      t.push([w + 'px: …then asks to change it everywhere', await pg.evaluate(() => /everywhere in the app/.test((document.querySelector('.sure-ov .m-body')||{}).textContent||''))]);
      await pg.click('.sure-ov [data-sure="1"]'); await pg.waitForTimeout(2500);
      let st = await state();
      const sale = st.sales.find(x => x.saleId === 'S1'), reg = st.regions.find(r => r.regionId === 'rg_in');
      t.push([w + 'px: the sale paid by ' + from + ' now says ' + nm, !!sale && JSON.stringify(sale).includes('"' + nm + '"') && !JSON.stringify(sale).includes('"' + from + '"')]);
      t.push([w + 'px: Vrindavana\'s list has ' + nm + ' in the same place', String(reg.payTypes).split(',')[1] === nm]);
      t.push([w + 'px: the window opens again with the new name', await pg.evaluate(n => !!document.querySelector(`#ptList .pt-row[data-t="${n}"]`), nm)]);
      await pg.evaluate(() => closeModal());
      // A built-in type at a region that follows the tour's list.
      if (w === 390) {
        await go(pg, 'region', 'rg_b', 'wh_b');
        await pg.evaluate(() => payTypesModal()); await pg.waitForTimeout(500);
        await pg.evaluate(() => document.querySelector('#ptList .pt-row[data-t="Wise"] .pt-ren').click()); await pg.waitForTimeout(300);
        await pg.fill('.sure-ov .ask-in', 'Wise Transfer'); await pg.click('.sure-ov [data-ask="1"]'); await pg.waitForTimeout(300);
        await pg.click('.sure-ov [data-sure="1"]'); await pg.waitForTimeout(2500);
        st = await state();
        t.push(['390px: a built-in type (Wise) renamed: the tour\'s list says "Wise Transfer"', st.payTypes.includes('Wise Transfer') && !st.payTypes.includes('Wise')]);
        await pg.evaluate(() => closeModal());
        const log = await O({ action: 'activity', season: SA });
        t.push(['390px: the Activity Log says "Renamed the payment type"', JSON.stringify(log).includes('Renamed the payment type')]);
        await go(pg, 'region', 'rg_in', 'wh_in');
      }
      // ---- "Change we owe" goes away for a pending payment ----
      await pg.evaluate(id => saleModal({ bookId: id }), BIG[0]); await pg.waitForTimeout(500);
      await pg.evaluate(() => { $('#specBox').open = true; }); await pg.waitForTimeout(150);
      const vis = () => pg.evaluate(() => { const f = $('#chgField'); return !!f && f.offsetParent !== null; });
      const v0 = await vis();
      await pg.click('#paySeg [data-pay="none"]'); await pg.waitForTimeout(200);
      const v1 = await vis();
      await pg.click('#paySeg [data-pay="part"]'); await pg.waitForTimeout(200);
      const v2 = await vis();
      t.push([w + 'px: one book: "Change we owe" shows for Paid in Full, not for Payment Pending, back for Partial', v0 && !v1 && v2]);
      // ---- Mixed payment: both parts in rupees ----
      await pg.evaluate(() => { const s = $('#ptype'); s.value = 'Mixed'; s.dispatchEvent(new Event('change', { bubbles: true })); }); await pg.waitForTimeout(300);
      const curs = await pg.evaluate(() => [...document.querySelectorAll('#mixLegs [data-mix="cur"]')].map(s => s.value));
      t.push([w + 'px: Mixed payment: both parts start in INR (' + curs.join(', ') + ')', curs.length === 2 && curs.every(c => c === 'INR')]);
      await pg.click('#mixAdd'); await pg.waitForTimeout(200);
      t.push([w + 'px: …and a third part too', await pg.evaluate(() => [...document.querySelectorAll('#mixLegs [data-mix="cur"]')].every(s => s.value === 'INR'))]);
      t.push([w + 'px: …the sale window fits', await fits2(pg)]);
      await pg.screenshot({ path: shot('mixed-' + w), fullPage: true });
      await pg.evaluate(() => closeModal());
      // Multiple Book Sale.
      await pg.evaluate(() => bundleModal()); await pg.waitForTimeout(600);
      await pg.evaluate(() => { const s = $('#specBox'); if (s) s.open = true; }); await pg.waitForTimeout(150);
      const b0 = await vis();
      await pg.click('#paySeg [data-pay="none"]'); await pg.waitForTimeout(200);
      const b1 = await vis();
      t.push([w + 'px: Multiple Book Sale: "Change we owe" goes away for Payment Pending', b0 && !b1]);
      await pg.evaluate(() => { const s = $('#ptype'); s.value = 'Mixed'; s.dispatchEvent(new Event('change', { bubbles: true })); }); await pg.waitForTimeout(300);
      const bc = await pg.evaluate(() => [...document.querySelectorAll('#mixLegs [data-mix="cur"]')].map(s => s.value));
      t.push([w + 'px: Multiple Book Sale: Mixed parts start in INR (' + bc.join(', ') + ')', bc.length >= 2 && bc.every(c => c === 'INR')]);
      t.push([w + 'px: …fits', await fits2(pg)]);
      await pg.evaluate(() => closeModal());
      // ---- Multiple Book Sale: a title starts at 1; "Full Set" ----
      await pg.evaluate(() => bundleModal()); await pg.waitForTimeout(600);
      const setT = (i, v) => pg.evaluate(([i, v]) => { const s = document.querySelector(`#mbLines .mbl-t[data-i="${i}"]`); s.value = v; s.dispatchEvent(new Event('change', { bubbles: true })); }, [i, v]);
      const lines = () => pg.evaluate(() => [...document.querySelectorAll('#mbLines .mbl-row')].map(r => ({ t: r.querySelector('.mbl-t').value, b: r.querySelector('.mbl-l').value, buy: r.querySelector('.mbl-buy').value, pre: r.querySelector('.mbl-pre').value })));
      const t0 = await pg.evaluate(id => { const b = bookById(id); return bookLang(b).base; }, BIG[0]);
      await setT(0, t0); await pg.waitForTimeout(200);
      let L = await lines();
      t.push([w + 'px: Multiple Book Sale: choosing a title puts 1 in Buy (' + JSON.stringify(L[0]) + ')', L[0].buy === '1' && L[0].pre === '']);
      t.push([w + 'px: …"Full Set (one of each Big Book)" is offered', await pg.evaluate(() => [...document.querySelectorAll('#mbLines .mbl-t option')].some(o => /^Full Set/.test(o.textContent)))]);
      await pg.click('#mbAddLine'); await pg.waitForTimeout(150);
      await setT(1, '__fullset'); await pg.waitForTimeout(300);
      L = await lines();
      const bigTitles = await pg.evaluate(() => [...new Set(shelfBooks().filter(b => catOfBook(b) === 'big').map(b => bookLang(b).base))]);
      t.push([w + 'px: …Full Set adds one line per Big Book, 1 each, no title twice (' + L.length + ' lines, ' + bigTitles.length + ' Big Books)',
        L.length === bigTitles.length && new Set(L.map(x => x.b)).size === L.length && L.every(x => x.b && (x.buy === '1' || x.pre === '1'))]);
      t.push([w + 'px: …a title with no copies here is pre-ordered instead', L.filter(x => x.pre === '1').every(x => x.buy === '')]);
      t.push([w + 'px: …the count reads ' + await pg.evaluate(() => $('#mbCount').textContent.trim()), await pg.evaluate(n => new RegExp('\\b' + n + '\\b').test($('#mbCount').textContent), L.length)]);
      t.push([w + 'px: …fits', await fits2(pg)]);
      await pg.screenshot({ path: shot('fullset-' + w), fullPage: true });
      await pg.context().close();
    }
    // ---- Phone: the payment-type search opens full screen ----
    pg = await open('owner@example.com', 'The Owner', 375, '', true);
    await go(pg, 'region', 'rg_in', 'wh_in');
    await pg.evaluate(id => saleModal({ bookId: id }), BIG[0]); await pg.waitForTimeout(600);
    await pg.tap('.pt-search .pp-in'); await pg.waitForTimeout(300);
    const full = await pg.evaluate(() => { const p = document.querySelector('.pt-search'), r = p.getBoundingClientRect(), l = p.querySelector('.pp-list').getBoundingClientRect();
      return { on: p.classList.contains('pp-full'), top: Math.round(r.top), w: Math.round(r.width), h: Math.round(r.height), vw: innerWidth, vh: innerHeight, listTop: Math.round(l.top), listH: Math.round(l.height), head: (p.querySelector('.ppf-t')||{}).textContent }; });
    t.push(['phone: tapping the payment type opens it full screen (' + JSON.stringify(full) + ')', full.on && full.top === 0 && full.w === full.vw && Math.abs(full.h - full.vh) <= 1 && full.listH > 300]);
    t.push(['phone: …titled with the field\'s name', /payment type/i.test(full.head || '')]);
    await pg.screenshot({ path: shot('phone-picker') });
    // A keyboard taking half the screen: the list fits what is left.
    await pg.evaluate(() => { document.documentElement.style.setProperty('--ppf-h', '330px'); });
    t.push(['phone: with the keyboard up (330px left), box and list both fit above it', await pg.evaluate(() => { const p = document.querySelector('.pt-search'), l = p.querySelector('.pp-list').getBoundingClientRect(), i = p.querySelector('.pp-in').getBoundingClientRect();
      return i.bottom < 330 && l.top < 330 && l.bottom <= 331 && l.height > 150; })]);
    await pg.screenshot({ path: shot('phone-keyboard') });
    await pg.fill('.pt-search .pp-in', 'cas'); await pg.waitForTimeout(150);
    await pg.tap('.pt-search .pp-row[data-v="Cash"]'); await pg.waitForTimeout(400);
    t.push(['phone: picking Cash closes it, back in the form, Cash chosen', await pg.evaluate(() => !document.querySelector('.pp-full') && !document.querySelector('.ppf-keep') && $('#ptype').value === 'Cash')]);
    await pg.tap('.pt-search .pp-in'); await pg.waitForTimeout(300);
    await pg.tap('.pt-search .ppf-x'); await pg.waitForTimeout(400);
    t.push(['phone: ✕ closes it too', await pg.evaluate(() => !document.querySelector('.pp-full'))]);
    t.push(['phone: …the sale window fits', await fits2(pg)]);
    await pg.context().close();
    // A computer keeps the list under the box.
    pg = await open('owner@example.com', 'The Owner', 1150);
    await go(pg, 'region', 'rg_in', 'wh_in');
    await pg.evaluate(id => saleModal({ bookId: id }), BIG[0]); await pg.waitForTimeout(600);
    await pg.click('.pt-search .pp-in'); await pg.waitForTimeout(300);
    t.push(['computer: the list still hangs under the box', await pg.evaluate(() => !document.querySelector('.pp-full') && !document.querySelector('.pt-search .pp-list').hidden)]);
    await pg.context().close();
  } finally { await browser.close(); }
  t.forEach(([n, ok]) => console.log((ok ? 'PASS ' : 'FAIL ') + n));
  if (errors.length) console.log('PAGE ERRORS:\n' + errors.join('\n'));
  const bad = t.filter(x => !x[1]).length + errors.length;
  console.log(bad ? bad + ' problem(s).' : 'All clear.');
  process.exitCode = bad ? 1 : 0;
})().catch(e => { console.error(e); process.exit(1); });
