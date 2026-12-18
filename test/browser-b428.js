/* Optional, needs Playwright + Chromium: node test/browser-b428.js
   b428 (Gita, 16 Dec evening): Transfer Sales for a region with no events, Request More Stock with every title, Currency Options tick boxes, receipt PDF from the tap, Stock Report WhatsApp, Add Multiple Warehouses, the travel question on every transfer, the region's events first, saved contacts, the practice menu colour, Finance figures that fit. */
const { chromium } = (()=>{ try{ return require('playwright'); }catch(e){
  return require(require('child_process').execSync('npm root -g').toString().trim()+'/playwright'); } })();
const fs = require('fs'), path = require('path'), os = require('os');
const ROOT = path.join(__dirname, '..');
require('child_process').execFileSync(process.execPath, [path.join(ROOT, 'server', 'build.cjs')], { stdio: 'ignore' });
const shot = n => path.join(os.tmpdir(), 'tbs-b428-' + n + '.png');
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
    const page = await ctx.newPage(); await page.addInitScript(() => { window.__rcptPhone = 1; });   // b470: these check the phone share; a computer has only Print and Email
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
  await O({ action: 'saveHolder', newHolderId: 'hd_isv', regionId: 'rg_in', name: 'Isvara', phone: '', season: SA });
  await O({ action: 'createRegion', regionId: 'rg_ri', whLoc: 'wh_ri', name: 'Rishikesh', currencies: 'INR', season: SA });
  await O({ action: 'sell', saleId: 'SO1', location: 'ev_k', bookId: 'sr_en', legs: [{ type: 'Cash', cur: 'INR', amt: 2150 }], season: SA });
  const qty = async (loc, b) => (((await st()).inventory || []).find(x => x.location === loc && x.bookId === b) || {}).qty || 0;
  for (const w of [390, 1150]) {
    const tag = w + 'px';
    const pg = await open('owner@example.com', 'The Owner', w, '?practice');
    await go(pg, 'event', 'rg_in', 'ev_k');
    // Practice side menu: soft sage green.
    t.push([tag + ': the practice side menu is soft sage green', await pg.evaluate(() => getComputedStyle($('#sideNav')).backgroundColor) === 'rgb(232, 240, 210)']);
    // 5. Transfer Sales: a region with no events still lets something happen.
    await pg.evaluate(() => whMoveAnyModal()); await pg.waitForTimeout(400);
    await pg.selectOption('#ppReg', 'rg_ri'); await pg.waitForTimeout(400);
    const ts = await pg.evaluate(() => ({ body: $('#ppBody').innerText, mv: !!$('#wmRegion'), ev: ($('#ppEv') || {}).value }));
    t.push([tag + ': Transfer Sales › a region with no events shows its warehouse and the season move (' + ts.body.slice(0, 60).replace(/\n/g, ' ') + ')', !/No events here yet/.test(ts.body) && ts.mv && ts.ev === '']);
    t.push([tag + ': …it fits', await fits(pg)]);
    await pg.evaluate(() => closeModal());
    // 2. Request More Stock: every title.
    await pg.evaluate(() => stockReqModal()); await pg.waitForTimeout(300);
    const rq = await pg.evaluate(() => ({ rows: document.querySelectorAll('#sqList .sq-row').length, all: (STATE.books || []).filter(b => !b.partnerId).length }));
    t.push([tag + ': Request More Stock lists every title (' + rq.rows + ' of ' + rq.all + ')', rq.rows === rq.all && rq.all > 6]);
    t.push([tag + ': …it fits', await fits(pg)]);
    await pg.evaluate(() => closeModal());
    // 3. Currency Options.
    await pg.evaluate(() => curOptsModal()); await pg.waitForTimeout(300);
    const co = await pg.evaluate(() => ({ opts: [...document.querySelectorAll('#pcSel option')].map(o => (o.disabled ? '—' : '') + o.textContent.trim()), ticks: [...document.querySelectorAll('#modal .co-tick input')].map(i => i.value + (i.checked ? '+' : '-')) }));
    const flat = co.opts.join('|');
    t.push([tag + ': Currency Options: local first, a divider, no repeats (' + flat + ')', /^[^|]*(INR|₹|Rupee)[^|]*\|—─+\|/.test(flat) && co.opts.filter(o => /INR|Rupee/.test(o)).length === 1]);
    t.push([tag + ': …tick boxes for the currencies here (' + co.ticks.join(',') + ')', co.ticks.join(',') === 'INR+,USD+']);
    t.push([tag + ': …it fits', await fits(pg)]);
    await pg.screenshot({ path: shot('curopts-' + w) });
    if (w === 390) {
      await pg.evaluate(() => { document.querySelector('#modal .co-tick input[value="USD"]').checked = false; $('#coSave').click(); }); await pg.waitForTimeout(800);
      t.push([tag + ': …untick USD and only INR shows', JSON.stringify(await pg.evaluate(() => [ME.prefs.curHide, shownCurs('card'), shownCurs('pop')])) === JSON.stringify([['USD'], ['INR'], ['INR']])]);
      await pg.evaluate(() => curOptsModal()); await pg.waitForTimeout(200);
      await pg.evaluate(() => { document.querySelectorAll('#modal .co-tick input').forEach(i => { i.checked = false; }); $('#coSave').click(); }); await pg.waitForTimeout(300);
      t.push([tag + ': …unticking every one is refused', /Tick at least one/.test(await pg.evaluate(() => $('#modalErr').textContent))]);
      await pg.evaluate(() => { document.querySelectorAll('#modal .co-tick input').forEach(i => { i.checked = true; }); $('#coSave').click(); }); await pg.waitForTimeout(600);
    } else await pg.evaluate(() => closeModal());
    // 4. Receipt PDF (b429: one Share Receipt button; with no share menu the PDF is saved in the same tap).
    await pg.evaluate(() => { navigator.canShare = () => false; receiptModal('SO1'); });
    await pg.waitForFunction(() => ($('#srxCard') || {})._file, null, { timeout: 10000 }).catch(() => {});   // b431: Share waits for the picture
    const dl = pg.waitForEvent('download', { timeout: 5000 }).catch(() => null);
    await pg.evaluate(() => { document.querySelector('[data-srx="share"]').click(); const s = document.querySelector('.sure-ov [data-rc="save"]'); if (s) s.click(); });   // b431: a computer chooses
    const d = await dl;
    t.push([tag + ': Share Receipt saves the PDF in the same tap where there is no share menu (' + (d && d.suggestedFilename()) + ')', !!d && /\.pdf$/.test(d.suggestedFilename())]);
    await pg.evaluate(() => closeModal());
    // 6. Stock Report Send = a WhatsApp link.
    await pg.evaluate(() => stockReportModal()); await pg.waitForTimeout(300);
    t.push([tag + ': Stock Report "Send on WhatsApp" is a link with the report', await pg.evaluate(() => { const a = $('#srepShare'); return !!a && a.tagName === 'A' && /^https:\/\/wa\.me\/\?text=.*Stock%20Report/.test(a.href); })]);
    t.push([tag + ': …it fits', await fits(pg)]);
    await pg.evaluate(() => closeModal());
    // 8. Add Multiple Warehouses on the region's warehouse.
    await go(pg, 'region', 'rg_in', 'wh_in'); await pg.waitForTimeout(300);
    t.push([tag + ': "Add Multiple Warehouses" is on the region warehouse', await pg.evaluate(() => { const b = $('#invHeading .tl-split'); return !!b && !b.hidden && b.getClientRects().length > 0; })]);
    t.push([tag + ': …the Inventory heading fits', await pg.evaluate(() => { const h = $('#invHeading'); return h.scrollWidth <= h.clientWidth + 1 && document.documentElement.scrollWidth <= innerWidth + 1; })]);
    await pg.evaluate(() => $('#invHeading .tl-split').click()); await pg.waitForTimeout(1200);
    t.push([tag + ': …it opens the split, with Isvara and room for more', await pg.evaluate(() => /Sub-Warehouses/.test($('#modal h3').textContent) && /Isvara/.test($('#xfBody').innerText) && !!$('#xfAddSw') && !$('#xfStorage'))]);
    t.push([tag + ': …it fits', await fits(pg)]);
    await pg.screenshot({ path: shot('split-' + w) });
    if (w === 1150) {
      await pg.evaluate(() => $('#xfAddSw').click()); await pg.waitForTimeout(300);
      await pg.evaluate(() => { const n = [...document.querySelectorAll('#xfBody [data-k^="swn:"]')].pop(); n.value = 'Govinda'; n.dispatchEvent(new Event('input', { bubbles: true }));
        const ins = [...document.querySelectorAll('#xfBody .xf-in[data-book="go_ru"]')]; ins[0].value = '2'; ins[1].value = '5'; ins.forEach(i => i.dispatchEvent(new Event('input', { bubbles: true }))); });
      const before = await qty('wh_in', 'go_ru');
      await pg.evaluate(() => $('#xfGo').click()); await pg.waitForTimeout(2500);
      const s2 = await st(), gv = (s2.holders || []).find(h => h.name === 'Govinda'), isv = (s2.holders || []).find(h => h.name === 'Isvara');
      t.push([tag + ': …splitting moves the books into Isvara and the new Govinda', !!gv && await qty(isv.holderId, 'go_ru') === 2 && await qty(gv.holderId, 'go_ru') === 5 && await qty('wh_in', 'go_ru') === before - 7]);
    } else await pg.evaluate(() => closeModal());
    // No "＋ New sub-warehouse" rows in the place lists any more; sub-warehouses still are.
    // 9 + 10. From the warehouse: the region's events first, and the travel question.
    await pg.evaluate(() => transferStockModal()); await pg.waitForTimeout(500);
    await pg.evaluate(() => $('#xfOut').click()); await pg.waitForTimeout(1200);
    await pg.click('#xfTo .pp-in'); await pg.waitForTimeout(200);
    const rows = await pg.evaluate(() => [...document.querySelectorAll('#xfTo .pp-row')].map(r => r.dataset.loc));
    t.push([tag + ': Transfer Out from Vrindavana: its event comes first (' + rows.slice(0, 3).join(',') + ')', rows[0] === 'ev_k']);
    t.push([tag + ': …no "New sub-warehouse" rows, Isvara still listed', await pg.evaluate(() => !document.querySelector('#xfTo .pp-newsw') && [...document.querySelectorAll('#xfTo .pp-holder')].some(r => /Isvara/.test(r.textContent)))]);
    await pg.evaluate(() => [...document.querySelectorAll('#xfTo .pp-row')].find(r => r.dataset.loc === 'ev_k').click()); await pg.waitForTimeout(500);
    t.push([tag + ': …to an event it asks whether the books travel', await pg.evaluate(() => !!$('#xfTravel'))]);
    if (w === 390) {
      await pg.selectOption('#xfTravel', 'travel'); await pg.waitForTimeout(300);
      await pg.evaluate(() => { const c = document.querySelector('#xfBody [data-k="carrier"]'); c.value = 'Madhava'; c.dispatchEvent(new Event('input', { bubbles: true }));
        const p = document.querySelector('#xfBody [data-k="phone"]'); p.value = '+91 98765 43210';
        const i = document.querySelector('#xfBody .xf-in[data-book="we_ru"]'); i.value = '3'; i.dispatchEvent(new Event('input', { bubbles: true })); });
      t.push([tag + ': …it fits', await fits(pg)]);
      await pg.evaluate(() => $('#xfGo').click()); await pg.waitForTimeout(2500);
      const sh = ((await st()).shipments || []).find(x => x.toLoc === 'ev_k');
      t.push([tag + ': …the books are in transit to the event', !!sh && sh.status === 'IN_TRANSIT' && sh.carrier === 'Madhava' && await qty('ev_k', 'we_ru') === 0]);
      // 11. Saved contacts.
      await pg.waitForTimeout(500);
      await pg.evaluate(() => transferStockModal()); await pg.waitForTimeout(500);
      await pg.evaluate(() => $('#xfOut').click()); await pg.waitForTimeout(1200);
      await pg.click('#xfTo .pp-in'); await pg.waitForTimeout(200);
      await pg.evaluate(() => [...document.querySelectorAll('#xfTo .pp-row')].find(r => r.dataset.loc === 'ev_k').click()); await pg.waitForTimeout(500);
      await pg.selectOption('#xfTravel', 'travel'); await pg.waitForTimeout(300);
      await pg.evaluate(() => { const c = document.querySelector('#xfBody [data-k="carrier"]'); c.value = 'Madhava'; c.dispatchEvent(new Event('input', { bubbles: true })); });
      t.push([tag + ': a saved courier\'s name fills in their phone', await pg.evaluate(() => document.querySelector('#xfBody [data-k="phone"]').value) === '+91 98765 43210']);
      await pg.focus('#xfBody [data-k="carrier"]');
      t.push([tag + ': …the name box offers saved names', await pg.evaluate(() => [...document.querySelectorAll('#ctList option')].some(o => o.value === 'Madhava'))]);
      await pg.evaluate(() => { const c = document.querySelector('#xfBody [data-k="carrier"]'); c.value = 'Madhav'; c.dispatchEvent(new Event('input', { bubbles: true }));
        document.querySelector('#xfBody [data-k="phone"]').value = '';
        const i = document.querySelector('#xfBody .xf-in[data-book="we_ru"]'); i.value = '1'; i.dispatchEvent(new Event('input', { bubbles: true })); });
      await pg.evaluate(() => $('#xfGo').click()); await pg.waitForTimeout(400);
      const q = await pg.evaluate(() => (document.querySelector('.sure-ov .m-body') || {}).textContent || '');
      t.push([tag + ': a name that looks saved asks "' + q + '"', q === 'Did you mean Madhava and +91 98765 43210?']);
      await pg.screenshot({ path: shot('didyoumean-' + w) });
      await pg.evaluate(() => document.querySelector('.sure-ov [data-sure="1"]').click()); await pg.waitForTimeout(2500);
      const sh2 = ((await st()).shipments || []).filter(x => x.toLoc === 'ev_k');
      t.push([tag + ': …"Yes" saves it as Madhava with the saved number', sh2.length === 2 && sh2.every(x => x.carrier === 'Madhava' && x.phone === '+91 98765 43210')]);
    }
    // 7. Finance figures: full while they fit, short when they do not.
    const ff = await pg.evaluate(() => {
      const box = document.createElement('div'); box.style.cssText = 'width:60px;white-space:nowrap'; document.body.appendChild(box);
      const wide = document.createElement('div'); wide.style.cssText = 'width:400px;white-space:nowrap'; document.body.appendChild(wide);
      box.innerHTML = '<b>' + finShort('≈951,982.80 YER', 951982.8) + '</b>'; wide.innerHTML = '<b>' + finShort('≈951,982.80 YER', 951982.8) + '</b>';
      finShortMark(box); finShortMark(wide);
      const r = [box.innerText, wide.innerText, box.scrollWidth <= box.clientWidth + 1]; box.remove(); wide.remove(); return r; });
    t.push([tag + ': Finance › Expenses "Original" is the amount first logged, not the share left after books moved', await pg.evaluate(() => finExpOrig({ amt0: 10000, amt: 4000, cur: 'INR' }) === cashFmt(10000, 'INR') && finExpOrig({ amt: 500, cur: 'INR' }) === cashFmt(500, 'INR') && finExpOrig({ amt0: 900, amt: 300, cur: 'USD' }) === cashFmt(900, 'USD'))]);
    t.push([tag + ': a Finance figure shortens only when it does not fit (' + ff.slice(0, 2).join(' / ') + ')', ff[0] === '≈952.0K YER' && ff[1] === '≈951,982.80 YER']);
    await pg.context().close();
  }
  // Live: none of the practice parts.
  const lv = await open('owner@example.com', 'The Owner', 1150, '');
  await go(lv, 'region', 'rg_in', 'wh_in'); await lv.waitForTimeout(300);
  t.push(['live: no Add Multiple Warehouses, side menu its usual colour', await lv.evaluate(() => $('#invHeading .tl-split').hidden && getComputedStyle($('#sideNav')).backgroundColor !== 'rgb(232, 240, 210)')]);
  await lv.context().close();
  await browser.close();
  t.push(['no page errors' + (errors.length ? ': ' + errors.join(' | ') : ''), !errors.length]);
  let bad = 0; t.forEach(([n, ok]) => { if (!ok) bad++; console.log((ok ? '  ok  ' : '  FAIL ') + n); });
  console.log('browser-b428: ' + (t.length - bad) + '/' + t.length + ' passed'); process.exit(bad ? 1 : 0);
})();
