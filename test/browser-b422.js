/* Optional, needs Playwright + Chromium: node test/browser-season386.js
   b422 (Gita, 14 Dec; practice): Discount as a 4th Payment status tab, Opening Stock kept, Transfer Sales any place to any place, Return Journey batches. */
const { chromium } = (()=>{ try{ return require('playwright'); }catch(e){
  return require(require('child_process').execSync('npm root -g').toString().trim()+'/playwright'); } })();
const fs = require('fs'), path = require('path'), os = require('os');
const ROOT = path.join(__dirname, '..');
require('child_process').execFileSync(process.execPath, [path.join(ROOT, 'server', 'build.cjs')], { stdio: 'ignore' });
const shot = n => path.join(os.tmpdir(), 'tbs-b422-' + n + '.png');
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
  for (const w of [390, 1150]) {
    const tag = w + 'px';
    const pg = await open('owner@example.com', 'The Owner', w, '?practice');
    await go(pg, 'event', 'rg_in', 'ev_k');
    // 1. Discount: a fourth tab under Specialized Sales, only while less than the price is entered.
    await pg.evaluate(() => saleModal({ bookId: 'sr_en', loc: 'ev_k' })); await pg.waitForTimeout(400);
    await pg.evaluate(() => { const c = $('#pcur'); c.value = 'INR'; c.dispatchEvent(new Event('change', { bubbles: true })); $('#specBox').open = true; });
    await pg.waitForTimeout(200);
    t.push([tag + ': at full price there is no Discount tab and no discount box', await pg.evaluate(() => $('#payDisc').hidden && $('#dcBox').hidden && !!$('#paySeg #payDisc') && $('#specBox').contains($('#dcBox')))]);
    await setAmt(pg, '2000'); await pg.waitForTimeout(200);
    t.push([tag + ': paying ₹2,000 for ₹2,150 shows a 4th tab "Discount"', await pg.evaluate(() => !$('#payDisc').hidden && $('#paySeg').querySelectorAll('button:not([hidden])').length === 4 && $('#dcBox').hidden)]);
    t.push([tag + ': …the four tabs fit', await fits(pg)]);
    await pg.click('#payDisc'); await pg.waitForTimeout(200);
    t.push([tag + ': Discount chosen: ₹150 suggested', await pg.evaluate(() => !$('#dcBox').hidden && $('#dcAmt').value === '150' && /discount/.test($('#dcHint').textContent))]);
    t.push([tag + ': …it fits', await fits(pg)]);
    await pg.screenshot({ path: shot('disc-' + w) });
    await setAmt(pg, '2150'); await pg.waitForTimeout(200);
    t.push([tag + ': paying the full price again takes the tab away and goes back to Paid in Full', await pg.evaluate(() => $('#payDisc').hidden && $('#dcBox').hidden && $('#paySeg [data-pay="full"]').classList.contains('on'))]);
    await setAmt(pg, '2000'); await pg.waitForTimeout(150); await pg.click('#payDisc'); await pg.waitForTimeout(150);
    await pg.evaluate(() => $('#saveSale').click()); await pg.waitForTimeout(2000);
    const s1 = await st();
    t.push([tag + ': saved as paid in full with a ₹150 discount', (s1.sales || []).some(s => s.location === 'ev_k' && s.disc === 150 && s.p1amt === 2000 && !s.pending)]);
    // 2. Return Journey in batches.
    await pg.evaluate(() => loadsModal('ev_k', null)); await pg.waitForTimeout(400);
    const b1 = await pg.evaluate(() => ({ head: $('#ldList .ld-h').textContent, here: /\bhere\b/.test([...document.querySelectorAll('#ldList .ld-row')].map(r => r.textContent).join(' ')), title: $('#modal').textContent }));
    t.push([tag + ': batch 1 says how many books it is taking (' + b1.head.trim() + '), not what is at the event', /Batch 1/.test(b1.head) && /in this batch/.test(b1.head) && !b1.here && !/\bload/i.test(b1.title)]);
    await pg.evaluate(() => { const el = document.querySelector('#ldList [data-li="0"][data-lf="q"][data-b="sr_en"]'); el.value = '9'; el.dispatchEvent(new Event('input', { bubbles: true })); });
    await pg.waitForTimeout(100);
    const n1 = await pg.evaluate(() => $('[data-ldn="0"]').textContent);
    await pg.click('#ldAdd'); await pg.waitForTimeout(150);
    const b2 = await pg.evaluate(() => { const el = document.querySelector('#ldList [data-li="1"][data-lf="q"][data-b="sr_en"]'); return { v: el.value, ph: el.placeholder, left: String(invQty('ev_k', 'sr_en') - 9) }; });
    t.push([tag + ': batch 1 count follows what is typed (' + n1 + ')', /^1[89] books in this batch$/.test(n1)]);
    t.push([tag + ': b425: "Add another batch" fills in what is left of Sri Radha (' + JSON.stringify(b2) + ')', b2.v === b2.left && Number(b2.left) > 0]);
    t.push([tag + ': …it fits', await fits(pg)]);
    await pg.screenshot({ path: shot('batches-' + w) });
    await pg.evaluate(() => closeModal());
    // b425 (Gita): only what was counted can be transferred; a title left out of the count is not offered.
    await pg.evaluate(() => loadsModal('ev_k', { sr_en: 5 })); await pg.waitForTimeout(300);
    t.push([tag + ': b425: counted 5 Sri Radha only: total 5, Govardhana not offered', await pg.evaluate(() => /Total books to transfer: 5/.test($('#ldTot').textContent)
      && !document.querySelector('#ldList [data-b="go_en"]') && document.querySelector('#ldList [data-b="sr_en"]').value === '5')]);
    await pg.evaluate(() => closeModal());
    // 3. Opening Stock always stays in the markers list, under that name.
    const mk = await pg.evaluate(() => { STATE.stockMarks = { ev_k: [{ id: 'open', n: 'Day one', d: '', o: {}, l: {} }, { id: 'm1', n: 'Day 2', d: '2026-12-10', o: {}, l: {} }] };
      return stockMarks('ev_k').map(x => x.n); });
    t.push([tag + ': stock markers list keeps "Opening Stock" first (' + mk.join(', ') + ')', mk[0] === 'Opening Stock' && mk[1] === 'Day 2']);
    await pg.evaluate(() => { STATE.stockMarks = {}; });
    // 4. Transfer Sales: any place to any place (here an event's sales to its region's warehouse).
    if (first) {
      first = false;
      t.push([tag + ': the menu item is "Transfer Sales"', await pg.evaluate(() => SN_ITEMS.whmove[1] === 'Transfer Sales')]);
      await pg.evaluate(() => whMoveAnyModal()); await pg.waitForTimeout(600);
      const from = await pg.evaluate(() => ({ reg: ($('#ppReg') || {}).value, ev: ($('#ppEv') || {}).value }));
      t.push([tag + ': it opens on this event (' + JSON.stringify(from) + ')', from.ev === 'ev_k']);
      await pg.click('#wmToC .pp-in'); await pg.waitForTimeout(200);
      const rows = await pg.evaluate(() => [...document.querySelectorAll('#wmToC .pp-row')].map(r => r.className.replace('pp-row', '').trim() + '|' + r.textContent));
      t.push([tag + ': "Transfer them to" lists warehouses and events by region (' + rows.join(' / ') + ')',
        rows.some(r => /pp-region.*\|Vrindavana \(warehouse\)/.test(r)) && rows.some(r => /pp-region.*\|Croatia \(warehouse\)/.test(r)) && rows.some(r => /pp-event.*\|Zagreb Kirtan/.test(r)) && !rows.some(r => /Kirtan Mela/.test(r))]);
      t.push([tag + ': …it fits', await fits(pg)]);
      await pg.screenshot({ path: shot('xsales-' + w) });
      await pg.evaluate(() => [...document.querySelectorAll('#wmToC .pp-row')].find(r => r.textContent === 'Vrindavana (warehouse)').click()); await pg.waitForTimeout(150);
      await pg.evaluate(() => $('#ppSave').click()); await pg.waitForTimeout(2500);
      const s2 = await st();
      t.push([tag + ': the event\'s sales are now the region warehouse\'s', !(s2.sales || []).some(s => s.location === 'ev_k') && (s2.sales || []).some(s => s.location === 'wh_in' && s.disc === 150)]);
      // …and back again: a region's sales to an event in another region.
      await go(pg, 'region', 'rg_in', 'wh_in');
      await pg.evaluate(() => whMoveAnyModal()); await pg.waitForTimeout(600);
      await pg.click('#wmToC .pp-in'); await pg.fill('#wmToC .pp-in', 'zagreb'); await pg.waitForTimeout(150);
      await pg.evaluate(() => [...document.querySelectorAll('#wmToC .pp-row')].find(r => r.textContent === 'Zagreb Kirtan').click()); await pg.waitForTimeout(150);
      await pg.evaluate(() => $('#ppSave').click()); await pg.waitForTimeout(2500);
      const s3 = await st();
      t.push([tag + ': a region\'s sales can go to another region\'s event', !(s3.sales || []).some(s => s.location === 'wh_in') && (s3.sales || []).some(s => s.location === 'ev_z')]);
    }
    await pg.context().close();
  }
  await browser.close();
  let bad = 0; t.forEach(([n, ok]) => { if (!ok) bad++; console.log((ok ? 'PASS ' : 'FAIL ') + n); });
  if (errors.length) { bad++; console.log('FAIL errors: ' + errors.slice(0, 3).join(' | ')); }
  console.log(bad ? bad + ' failed' : 'All clear.');
  process.exit(bad ? 1 : 0);
})();
