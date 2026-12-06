/* Optional, needs Playwright + Chromium: node test/browser-b354.js
   b355 (Gita, 6 Dec): QR codes reordered by Event Leads and up; the
   spreadsheet question on first sign-in and Activate Access to Spreadsheets;
   "Have You Counted?" before a full delivery is marked arrived. */
const { chromium } = (()=>{ try{ return require('playwright'); }catch(e){
  return require(require('child_process').execSync('npm root -g').toString().trim()+'/playwright'); } })();
const fs = require('fs'), path = require('path'), os = require('os');
const ROOT = path.join(__dirname, '..');
require('child_process').execFileSync(process.execPath, [path.join(ROOT, 'server', 'build.cjs')], { stdio: 'ignore' });
const shot = n => path.join(os.tmpdir(), 'tbs-b355-' + n + '.png');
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
  const img = 'data:image/svg+xml;base64,' + Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="40" height="40"><rect width="40" height="40" fill="#000"/></svg>').toString('base64');
  await O({ action: 'qrSave', season: SA, scope: 'SEASON', rows: [{ label: 'Wise', caption: 'wise@example.com', src: img }, { label: 'Zelle', caption: '', src: img }] });
  await O({ action: 'qrSave', season: SA, scope: 'rg_in', rows: [{ label: 'UPI with a rather long name for the phone', caption: '', src: img }] });
  await O({ action: 'peopleAdd', email: 'elle@example.com', name: 'Elle', role: 'EL', placeId: 'ev_k' });
  await O({ action: 'peopleAdd', email: 'sam@example.com', name: 'Sam', role: 'S', placeId: 'ev_k' });
  // From here on, people given access are asked about the spreadsheets.
  live.kv.setProp('sheetsAskFrom', String(Date.now()));
  await new Promise(r => setTimeout(r, 5));
  await O({ action: 'peopleAdd', email: 'rita@example.com', name: 'Rita', role: 'RL', placeId: 'rg_in' });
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
          body: `window.TBS_CONFIG = { APPS_SCRIPT_URL: '${API}', GOOGLE_CLIENT_ID: 'client-123', POLL_SECONDS: 3600, LIVE_URL: '', PRACTICE_URL: '${PRAC}' };` });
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
    && [...document.querySelectorAll('#modal .m-body, #modal .m-foot')].every(e => e.scrollWidth <= e.clientWidth + 1));
  const go = (pg, lvl, r, c) => pg.evaluate(([l, r, c]) => { CUR_LEVEL = l; CUR_REGION = r; CUR_LOC = c; renderAll(); }, [lvl, r, c]);
  let n = 0;
  try {
    for (const w of [390, 1150]) {
      n++;
      // Universal: change the order at the region.
      let pg = await open('owner@example.com', 'The Owner', w);
      await go(pg, 'region', 'rg_in', '');
      await pg.evaluate(() => qrModal()); await pg.waitForTimeout(300);
      t.push([w + 'px: Universal sees "Change Order" and "Manage codes"', await pg.evaluate(() => !!$('#modal [data-act="qrorder"]') && !!$('#modal [data-act="qredit"]'))]);
      await pg.click('#modal [data-act="qrorder"]'); await pg.waitForTimeout(300);
      t.push([w + 'px: the Change Order window lists the three codes, and fits', (await pg.locator('#modal .qro-row').count()) === 3 && await fits(pg)]);
      await pg.screenshot({ path: shot('order-' + w) });
      const names = () => pg.evaluate(() => [...document.querySelectorAll('#modal .qro-name')].map(e => e.textContent));
      const was = await names();
      await pg.click('#modal .qro-row:nth-child(1) [data-mv="1"]'); await pg.waitForTimeout(150);
      const after = await names();
      t.push([w + 'px: ↓ moves the first code down one (' + after.join(' | ') + ')', after[0] === was[1] && after[1] === was[0] && after[2] === was[2]]);
      await pg.click('#qroSave'); await pg.waitForTimeout(1500);
      const shown = await pg.evaluate(() => [...document.querySelectorAll('#modal .qr-name')].map(e => e.textContent));
      t.push([w + 'px: …saved, the codes show in the new order', shown.join('|') === after.join('|')]);
      t.push([w + 'px: …the QR window fits', await fits(pg)]);
      await pg.screenshot({ path: shot('qr-' + w) });
      await pg.evaluate(() => closeModal());
      // Full delivery: Have You Counted?
      await O({ action: 'sendShipment', mode: 'shipping', fromRegion: 'OUTSIDE', toRegion: 'rg_in', shipId: 'sh_full' + n, items: [{ bookId: 'sr_en', qty: 12 }], season: SA });
      await pg.evaluate(async () => { await pull(); }); await pg.waitForTimeout(800);
      await pg.evaluate(() => shipmentsModal()); await pg.waitForTimeout(400);
      // (Inside a folded line on the list: tapped the way the page's own handler hears it.)
      await pg.evaluate(id => document.querySelector('#modal [data-act="sharriveall"][data-id="' + id + '"]').click(), 'sh_full' + n); await pg.waitForTimeout(300);
      const pop = await pg.evaluate(() => ({ h: $('#modal h3').textContent, b: $('#modal .m-body').textContent, go: !!$('#fdcGo') }));
      t.push([w + 'px: Full Delivery Arrived asks "Have You Counted?" with Gita\'s words', /Have You Counted/.test(pop.h) && pop.go
        && /Unless the box is a sealed, labeled box from the printer, please make sure you've opened the box and counted individual books\./.test(pop.b)
        && /Be 108% sure this count is correct before you click submit\./.test(pop.b) && /12 books arriving/.test(pop.b)]);
      t.push([w + 'px: …the pop-up fits', await fits(pg)]);
      await pg.screenshot({ path: shot('counted-' + w) });
      const before = await pg.evaluate(() => invQty('wh_in', 'sr_en'));
      await pg.click('#fdcGo'); await pg.waitForTimeout(1500);
      t.push([w + 'px: …Submit adds the 12 books', (await pg.evaluate(() => invQty('wh_in', 'sr_en'))) === before + 12]);
      await pg.context().close();

      // Event Lead: may change the order, cannot manage codes. Seller: neither.
      pg = await open('elle@example.com', 'Elle', w);
      await pg.evaluate(() => qrModal()); await pg.waitForTimeout(300);
      t.push([w + 'px: an Event Lead sees "Change Order", not "Manage codes"', await pg.evaluate(() => !!$('#modal [data-act="qrorder"]') && !$('#modal [data-act="qredit"]'))]);
      await pg.click('#modal [data-act="qrorder"]'); await pg.waitForTimeout(300);
      await pg.click('#modal .qro-row:nth-child(3) [data-mv="-1"]'); await pg.waitForTimeout(150);
      await pg.click('#qroSave'); await pg.waitForTimeout(1500);
      const st = (await O({ action: 'getState', season: SA })).state;
      t.push([w + 'px: …and the Event Lead\'s order is saved for the region', (st.qrOrder.rg_in || []).length === 3]);
      t.push([w + 'px: …an Event Lead is never asked about spreadsheets', await pg.evaluate(() => !/Spreadsheet Backup/.test(($('#modal h3')||{}).textContent || ''))]);
      await pg.context().close();
      pg = await open('sam@example.com', 'Sam', w);
      await pg.evaluate(() => qrModal()); await pg.waitForTimeout(300);
      t.push([w + 'px: a Seller sees neither button', await pg.evaluate(() => !$('#modal [data-act="qrorder"]') && !$('#modal [data-act="qredit"]'))]);
      await pg.context().close();

      // A new Regional Lead: the spreadsheet question on first sign-in.
      if (w === 390) {
        pg = await open('rita@example.com', 'Rita', w);
        await pg.waitForTimeout(800);
        const q = await pg.evaluate(() => ({ h: ($('#modal h3')||{}).textContent || '', b: ($('#modal .m-body')||{}).textContent || '' }));
        t.push([w + 'px: a new Regional Lead is asked about the Google Sheets backup, in Gita\'s words', /Spreadsheet Backup/.test(q.h)
          && /Our database is backed up on Google Sheets\. Would you like access to the google sheets backup\?/.test(q.b)
          && /If you click “no” now, you can change your mind later by using the “Spreadsheets” option in the “Advanced Menu\.”/.test(q.b)]);
        t.push([w + 'px: …the question fits', await fits(pg)]);
        await pg.screenshot({ path: shot('ask-' + w) });
        await pg.click('#shAskNo'); await pg.waitForTimeout(1200);
        t.push([w + 'px: …"No" is kept', await pg.evaluate(() => ME.sheetsOpt === 'none' && !ME.sheetsAsk)]);
        // Spreadsheet Links, after "no": the activation page (a map drawn as the server would send it).
        await pg.evaluate(() => {
          openModal(`${mHead(sheetsNone() ? 'Activate Access to Spreadsheets' : 'Spreadsheet Links')}<div class="m-body"></div>`, true);
          renderDriveMap({ viewOnly: true, seasons: [{ seasonId: 's', name: 'Kartika', files: [
            { name: 'Vrindavana — Kartika — Book Sales', url: 'https://docs.google.com/spreadsheets/d/AAAAAAAAAAAA1/edit', off: true },
            { name: 'Vrindavana Friends with a very long consignment group name — Kartika — Consignment Sales', url: 'https://docs.google.com/spreadsheets/d/BBBBBBBBBBBB2/edit', off: true }], consignFiles: [] }] });
        });
        await pg.waitForTimeout(200);
        const a = await pg.evaluate(() => ({ h: $('#modal h3').textContent, all: !!$('#shActAll'), boxes: document.querySelectorAll('#modal [data-shpick]').length }));
        t.push([w + 'px: Spreadsheets opens on "Activate Access to Spreadsheets" with Activate All and a tick box per file', /Activate Access to Spreadsheets/.test(a.h) && a.all && a.boxes === 2]);
        t.push([w + 'px: …and fits', await fits(pg)]);
        await pg.screenshot({ path: shot('activate-' + w) });
        await pg.click('#modal [data-shpick="AAAAAAAAAAAA1"]');
        await pg.click('#shActSome'); await pg.waitForTimeout(1200);
        t.push([w + 'px: Activate Selected keeps just that one', await pg.evaluate(() => Array.isArray(ME.sheetsOpt) && ME.sheetsOpt.join() === 'AAAAAAAAAAAA1')]);
        await pg.context().close();
        pg = await open('rita@example.com', 'Rita', 1150);
        t.push(['1150px: …and Rita is not asked again', await pg.evaluate(() => !/Spreadsheet Backup/.test(($('#modal h3')||{}).textContent || ''))]);
        await pg.evaluate(() => {
          openModal(`${mHead('Spreadsheet Links')}<div class="m-body"></div>`, true);
          renderDriveMap({ viewOnly: true, seasons: [{ seasonId: 's', name: 'Kartika', files: [
            { name: 'Vrindavana — Kartika — Book Sales', url: 'https://docs.google.com/spreadsheets/d/AAAAAAAAAAAA1/edit' },
            { name: 'Vrindavana Friends — Kartika — Consignment Sales', url: 'https://docs.google.com/spreadsheets/d/BBBBBBBBBBBB2/edit', off: true }], consignFiles: [] }] });
        });
        const b = await pg.evaluate(() => ({ links: document.querySelectorAll('#modal .df-file').length, act: /Activate Access to Spreadsheets/.test($('#modal .m-body').textContent), boxes: document.querySelectorAll('#modal [data-shpick]').length }));
        t.push(['1150px: with some chosen: their file to open, and the rest to activate below', b.links === 1 && b.act && b.boxes === 1]);
        t.push(['1150px: …and fits', await fits(pg)]);
        await pg.screenshot({ path: shot('some-1150') });
        await pg.context().close();
      }
    }
  } finally { await browser.close(); }
  t.forEach(([n, ok]) => console.log((ok ? 'PASS ' : 'FAIL ') + n));
  if (errors.length) console.log('PAGE ERRORS:\n' + errors.join('\n'));
  const bad = t.filter(x => !x[1]).length + errors.length;
  console.log(bad ? bad + ' problem(s).' : 'All clear.');
  process.exitCode = bad ? 1 : 0;
})().catch(e => { console.error(e); process.exit(1); });
