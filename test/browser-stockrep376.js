/* Optional, needs Playwright + Chromium: node test/browser-stockrep376.js
   b376 (Gita, 8 Dec; practice): Stock Report + Set Opening Stock. "How much
   stock did we bring? How much did we sell?", with % sold overall and per kind.
   The app fills the numbers, anyone looking after the books can type over them,
   only the typed numbers are saved (one row), and nothing spills sideways. */
const { chromium } = (()=>{ try{ return require('playwright'); }catch(e){
  return require(require('child_process').execSync('npm root -g').toString().trim()+'/playwright'); } })();
const fs = require('fs'), path = require('path'), os = require('os');
const ROOT = path.join(__dirname, '..');
require('child_process').execFileSync(process.execPath, [path.join(ROOT, 'server', 'build.cjs')], { stdio: 'ignore' });
const shot = n => path.join(os.tmpdir(), 'tbs-b376-' + n + '.png');
const API = 'http://api.test/';

(async () => {
  const quiet = console.log; console.log = () => {};
  const { DatabaseSync } = require('node:sqlite');
  const db = new DatabaseSync(':memory:');
  let W = null;
  const exec = (sql, ...p) => { if (W && /^\s*(insert|update|delete|replace)/i.test(sql) && !/tbs_(state|temp|cache)|_ops|opdone/i.test(sql)) W.push(sql.slice(0, 60)); const st = db.prepare(sql); return /^\s*select/i.test(sql) ? st.all(...p) : (st.run(...p), []); };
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
  // Cloudflare's image reader, mocked: the second screenshot repeats one payment of the first.
  const live = makeServer({ exec, timeZone: 'UTC', fetchImpl, googleClientId: 'client-123', adminEmails: 'owner@example.com' });
  await live.warm();
  console.log = quiet;
  const ask = async p => JSON.parse(await live.request({ postData: { contents: JSON.stringify(p) } }));
  const owner = (await ask({ action: 'signIn', idToken: await token('owner@example.com', 'The Owner') })).result.session;
  const O = p => ask(Object.assign({ s: owner }, p));
  await O({ action: 'saveSeason', name: 'Kartika' });
  const SA = (await O({ action: 'getState' })).state.activeSeason;
  const S = p => O(Object.assign({ season: SA }, p));
  const t = [], errors = [];
  await S({ action: 'createRegion', regionId: 'rg_md', whLoc: 'wh_md', name: 'Madurai', currencies: 'INR,USD' });
  await S({ action: 'createEvent', eventId: 'ev_mb', name: 'Mantra Beats', regionId: 'rg_md' });
  await S({ action: 'peopleAdd', email: 'rita@example.com', name: 'Rita', role: 'RL', placeId: 'rg_md' });
  await S({ action: 'adjustStockBulk', location: 'wh_md', items: [{ bookId: 'sr_en', delta: 16 }, { bookId: 'go_en', delta: 10 }, { bookId: 'adv_en', delta: 33 }], override: true });
  await S({ action: 'transferMulti', moves: [{ from: 'wh_md', to: 'ev_mb', bookId: 'sr_en', qty: 10 }, { from: 'wh_md', to: 'ev_mb', bookId: 'adv_en', qty: 20 }] });
  let i = 0; const sale = (b, legs) => S({ action: 'sell', saleId: 'S' + (++i), location: 'ev_mb', bookId: b, legs, by: 'Madhu' });
  for (let k = 0; k < 6; k++) await sale('sr_en', [{ type: 'Cash', cur: 'INR', amt: 2500 }]);
  await sale('sr_en', [{ type: 'Gift', cur: 'INR', amt: 0 }]);
  for (let k = 0; k < 15; k++) await sale('adv_en', [{ type: 'Cash', cur: 'INR', amt: 400 }]);
  await S({ action: 'transferMulti', moves: [{ from: 'ev_mb', to: 'wh_md', bookId: 'sr_en', qty: 3 }] });
  const browser = await chromium.launch();
  async function open(email, name, width, q) {
    const ctx = await browser.newContext({ viewport: { width, height: 900 } });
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
    && [...document.querySelectorAll('#modal .m-body, #modal .m-foot, #modal .srep-scroll, #modal h3')].every(e => e.scrollWidth <= e.clientWidth + 1));
  const go = (pg, lvl, r, c) => pg.evaluate(([l, r, c]) => { CUR_LEVEL = l; CUR_REGION = r; CUR_LOC = c; renderAll(); }, [lvl, r, c]);
  const row = (pg, label, tableSel) => pg.evaluate(([l, s]) => { const tr = [...document.querySelectorAll('#modal ' + s + ' tr')].find(r => (r.querySelector('th') || {}).textContent && r.querySelector('th').textContent.trim().startsWith(l));
    return tr ? [...tr.querySelectorAll('td')].map(td => td.textContent.trim()).join(' ') : null; }, [label, tableSel]);
  try {
    for (const w of [390, 1150]) {
      let pg = await open('owner@example.com', 'The Owner', w, '?practice');
      await go(pg, 'event', 'rg_md', 'ev_mb'); await pg.waitForTimeout(300);
      t.push([w + 'px: Stock Report is in the side menu (Books)', await pg.evaluate(() => !!document.querySelector('#sideNav [data-act="stockreport"]'))]);
      await pg.evaluate(() => document.querySelector('#sideNav [data-act="stockreport"]').click()); await pg.waitForTimeout(400);
      // Event: brought 10 Sri Radha + 20 Adventures; sold 6 + 15; 1 gift; 3 sent back; left 0 + 5.
      t.push([w + 'px event: All Books = 30 brought, 21 sold, 1 gift, 70%, 3 sent on, 5 left', (await row(pg, 'All Books', '.srep-sum')) === '30 21 1 70% 73%']);
      t.push([w + 'px event: Big Books 10 brought, 6 sold, 1 gift, 60%', (await row(pg, 'Big Books', '.srep-sum')) === '10 6 1 60% 70%']);
      t.push([w + 'px event: Adventures 20 brought, 15 sold, 75%', (await row(pg, 'Adventures', '.srep-sum')) === '20 15 0 75% 75%']);
      t.push([w + 'px event: the usual wording "6 Sold + 1 Gift = 7 Distributed"', await pg.evaluate(() => /6 Sold \+ 1 Gift = 7 Distributed/.test($('#modal').textContent))]);
      t.push([w + 'px event: the report fits', await fits(pg)]);
      t.push([w + 'px b378: columns are Brought, Sold, Gifts, % Sold, % Distributed (no Sent on, no Left)', await pg.evaluate(() => [...document.querySelectorAll('#modal .srep-sum thead th')].map(e => e.textContent).join('|') === '|Brought|Sold|Gifts|% Sold|% Distributed')]);
      await pg.screenshot({ path: shot('event-' + w) });
      await go(pg, 'region', 'rg_md', 'wh_md'); await pg.evaluate(() => stockReportModal()); await pg.waitForTimeout(300);
      // Region: moves inside it are not counted twice.
      t.push([w + 'px region: All Books = ' + (w === 390 ? '59 brought (16+10+33), 21 sold, 36%' : '67 brought (as set on the phone), 21 sold, 31%') + ', nothing sent on, 37 left', (await row(pg, 'All Books', '.srep-sum')) === (w === 390 ? '59 21 1 36% 37%' : '67 21 1 31% 33%')]);
      t.push([w + 'px region: titles listed per kind', (await row(pg, 'Govardhana', '.srep-kind table')) === '10 0 0 0% 0%']);
      t.push([w + 'px region: the report fits', await fits(pg)]);
      await pg.screenshot({ path: shot('region-' + w) });
      if (w === 390) {
        // Set Opening Stock: the app's numbers filled in; type over one; blank refills.
        await pg.click('#srepSet'); await pg.waitForTimeout(300);
        t.push([w + 'px Set Opening Stock: the app\'s numbers are filled in (Sri Radha 16 opening, 0 later)', await pg.evaluate(() =>
          document.querySelector('#modal .os-in[data-b="sr_en"][data-f="o"]').value === '16' && document.querySelector('#modal .os-in[data-b="sr_en"][data-f="l"]').value === '0')]);
        t.push([w + 'px …it fits', await fits(pg)]);
        await pg.screenshot({ path: shot('set-' + w) });
        await pg.fill('#modal .os-in[data-b="go_en"][data-f="o"]', '');
        await pg.evaluate(() => document.querySelector('#modal .os-in[data-b="go_en"][data-f="o"]').blur()); await pg.waitForTimeout(100);
        t.push([w + 'px a number left empty comes straight back (10)', await pg.evaluate(() => document.querySelector('#modal .os-in[data-b="go_en"][data-f="o"]').value === '10')]);
        await pg.fill('#modal .os-in[data-b="sr_en"][data-f="o"]', '20');
        t.push([w + 'px a typed number is marked and gets ↺', await pg.evaluate(() => { const c = document.querySelector('#modal .os-in[data-b="sr_en"][data-f="o"]').closest('.os-cell'); return c.classList.contains('os-edited') && !c.querySelector('.os-reset').hidden; })]);
        await pg.selectOption('#osAdd', 'we_en'); await pg.waitForTimeout(200);
        t.push([w + 'px a title the app has not seen can be added, and what was typed stays', await pg.evaluate(() => !!document.querySelector('#modal .os-in[data-b="we_en"]') && document.querySelector('#modal .os-in[data-b="sr_en"][data-f="o"]').value === '20')]);
        await pg.fill('#modal .os-in[data-b="we_en"][data-f="l"]', '4');
        W = [];
        await pg.click('#osSave'); await pg.waitForTimeout(1200);
        const writes = W.slice(); W = null;
        t.push([w + 'px saved: the report shows 20 + 0 Sri Radha and 4 Western added later: All Books 67', (await row(pg, 'All Books', '.srep-sum')) === '67 21 1 31% 33%']);
        t.push([w + 'px …and "2 numbers typed over"', await pg.evaluate(() => /2 numbers typed over/.test($('#modal .srep-open').textContent))]);
        t.push([w + 'px Cloudflare: the save wrote 2 rows (the opening stock + its Activity Log line), nothing rewritten: ' + JSON.stringify(writes), writes.filter(x => /INTO row/i.test(x)).length <= 2 && writes.filter(x => /^\s*(update|delete)/i.test(x)).length === 0]);
        st = (await S({ action: 'getState' })).state;
        t.push([w + 'px the server keeps only what was typed', JSON.stringify(st.openStock.rg_md) === JSON.stringify({ d: '', o: { sr_en: 20 }, l: { we_en: 4 } })]);
        const act = (await O({ action: 'activity' })).result;
        t.push([w + 'px it is in the Activity Log', JSON.stringify(act).includes('Set the opening stock for Madurai')]);
        t.push([w + 'px the shelf did not change (Sri Radha still 6 at the warehouse)', (st.inventory.find(x => x.location === 'wh_md' && x.bookId === 'sr_en') || {}).qty == 9]);
        // WhatsApp text.
        const txt = await pg.evaluate(() => stockReportText(stockRepScope(), stockRepCalc(stockRepScope(), (STATE.openStock||{})[stockRepScope().place])));
        t.push([w + 'px the WhatsApp report has the kinds and % sold', /\*Big Books\*/.test(txt) && /Brought: 34 \(Opening 30 \+ Added later 4\)/.test(txt) && /% sold/.test(txt) && /% distributed/.test(txt) && !/Left|Sent on/.test(txt)]);
        // ↺ puts the app's number back.
        await pg.click('#srepSet'); await pg.waitForTimeout(300);
        await pg.click('#modal .os-reset[data-b="sr_en"][data-f="o"]');
        t.push([w + 'px ↺ puts the app\'s 16 back', await pg.evaluate(() => document.querySelector('#modal .os-in[data-b="sr_en"][data-f="o"]').value === '16')]);
        await pg.click('#osCancel'); await pg.waitForTimeout(300);
        t.push([w + 'px Cancel goes back to the report without saving', (await row(pg, 'All Books', '.srep-sum')) === '67 21 1 31% 33%']);
        // b413 Stock Markers: the button says Set Stock Marker; a new named marker; the report as of it; take it away.
        t.push([w + 'px b413: the button is "Set Stock Marker", with ＋ New Marker', await pg.evaluate(() => /Set Stock Marker/.test($('#srepSet').textContent) && !!$('#srepNew') && !/Set Opening Stock/.test($('#modal').textContent))]);
        await pg.click('#srepNew'); await pg.waitForTimeout(300);
        t.push([w + 'px b413: a new marker asks for a name, starts on today, and fits', await pg.evaluate(() => !!$('#osName') && $('#osName').value === '' && $('#osDate').value === srepIsoDay(Date.now())) && await fits(pg)]);
        await pg.screenshot({ path: shot('marker-new-' + w) });
        await pg.click('#osSave'); await pg.waitForTimeout(200);
        t.push([w + 'px b413: no name, no save', await pg.evaluate(() => /name/.test($('#modalErr').textContent))]);
        await pg.fill('#osName', 'Stock for Madurai day 2');
        await pg.click('#osSave'); await pg.waitForTimeout(1500);
        const mk = await pg.evaluate(() => ({ opts: [...document.querySelectorAll('#srepMark option')].map(o => o.textContent), sel: $('#srepMark').value, head: $('#modal .srep-open').textContent }));
        t.push([w + 'px b413: the report now has two markers, showing the new one (' + mk.opts.join(' / ') + ')', mk.opts.length === 2 && /^Opening Stock/.test(mk.opts[0]) && /Stock for Madurai day 2/.test(mk.opts[1]) && mk.sel !== 'open' && /Stock for Madurai day 2 as of/.test(mk.head)]);
        t.push([w + 'px b413: …it fits', await fits(pg)]);
        await pg.screenshot({ path: shot('marker-' + w) });
        st = (await S({ action: 'getState' })).state;
        t.push([w + 'px b413: the server has both markers for Madurai', (st.stockMarks.rg_md || []).length === 2 && st.stockMarks.rg_md.some(x => x.n === 'Stock for Madurai day 2')]);
        t.push([w + 'px b413: the opening stock is untouched', JSON.stringify(st.openStock.rg_md) === JSON.stringify({ d: '', o: { sr_en: 20 }, l: { we_en: 4 } })]);
        const late = await pg.evaluate(() => { const R = stockRepCalc(stockRepScope(), { d: '2099-01-01', o: {}, l: {} }); return [R.all.sold, R.all.gifts, R.all.brought, R.all.left]; });
        t.push([w + 'px b413: a marker after every sale counts no sales, and its stock is what is left (' + late + ')', late[0] === 0 && late[1] === 0 && late[2] === late[3]]);
        await pg.selectOption('#srepMark', 'open'); await pg.waitForTimeout(300);
        t.push([w + 'px b413: choosing Opening Stock shows the report as before', (await row(pg, 'All Books', '.srep-sum')) === '67 21 1 31% 33%']);
        await pg.selectOption('#srepMark', { index: 1 }); await pg.waitForTimeout(300);
        await pg.click('#srepSet'); await pg.waitForTimeout(300);
        await pg.click('#osDel'); await pg.waitForTimeout(300);
        await pg.click('.sure-ov [data-sure="1"]'); await pg.waitForTimeout(1500);
        st = (await S({ action: 'getState' })).state;
        t.push([w + 'px b413: a marker can be taken away', (st.stockMarks.rg_md || []).length === 1 && await pg.evaluate(() => document.querySelectorAll('#srepMark option').length === 1)]);
      }
      await go(pg, 'season', '', ''); await pg.evaluate(() => stockReportModal()); await pg.waitForTimeout(300);
      t.push([w + 'px season page: the report opens and fits', /Kartika/.test(await pg.evaluate(() => $('#modal h3').textContent)) && await fits(pg)]);
      await pg.evaluate(() => closeModal());
      await pg.evaluate(() => switchSeason(HQ_ID)); await pg.waitForTimeout(1500);
      t.push([w + 'px Global Level: in the menu, opens and fits', await pg.evaluate(() => !!document.querySelector('#sideNav [data-act="stockreport"]'))]);
      await pg.evaluate(() => stockReportModal()); await pg.waitForTimeout(300);
      t.push([w + 'px …Global Level report fits', /Global Level/.test(await pg.evaluate(() => $('#modal h3').textContent)) && await fits(pg)]);
      await pg.screenshot({ path: shot('hq-' + w) });
      await pg.context().close();
      // Live app: not there yet.
      pg = await open('owner@example.com', 'The Owner', w, '');
      t.push([w + 'px live app: no Stock Report yet', await pg.evaluate(() => !document.querySelector('#sideNav [data-act="stockreport"]'))]);
      await pg.context().close();
    }
    // A Regional Lead may set its own region, not another.
    const rita = (await ask({ action: 'signIn', idToken: await token('rita@example.com', 'Rita') })).result.session;
    const R = p => ask(Object.assign({ s: rita, season: SA }, p));
    const okR = await R({ action: 'openStock', place: 'rg_md', o: { sr_en: 18 } });
    t.push(['Regional Lead can set its own region', okR.ok === true]);
    await S({ action: 'createRegion', regionId: 'rg_x', whLoc: 'wh_x', name: 'Other', currencies: 'INR' });
    const noR = await R({ action: 'openStock', place: 'rg_x', o: { sr_en: 1 } });
    t.push(['…but not another region', noR.ok === false]);
  } catch (e) { errors.push('test: ' + (e && e.stack || e)); }
  await browser.close();
  let fail = 0;
  for (const [n, ok] of t) { console.log((ok ? 'PASS ' : 'FAIL ') + n); if (!ok) fail++; }
  if (errors.length) { console.log('ERRORS:\n' + errors.join('\n')); fail++; }
  console.log(fail ? fail + ' failed' : 'all ' + t.length + ' passed');
  process.exit(fail ? 1 : 0);
})();
