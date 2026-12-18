/* Optional, needs Playwright + Chromium: node test/browser-b431.js
   b431 (Gita, 16 Dec 23:51 IST): sold books deleted by hand before a transfer is undone, language subheadings everywhere, the receipt PDF as the app shows it, Share on a computer, Transfer Stock / Payment QRs, the olive + Sub-Warehouse and one height for the heading buttons. */
const { chromium } = (()=>{ try{ return require('playwright'); }catch(e){
  return require(require('child_process').execSync('npm root -g').toString().trim()+'/playwright'); } })();
const fs = require('fs'), path = require('path'), os = require('os');
const ROOT = path.join(__dirname, '..');
require('child_process').execFileSync(process.execPath, [path.join(ROOT, 'server', 'build.cjs')], { stdio: 'ignore' });
const shot = n => path.join(os.tmpdir(), 'tbs-b431-' + n + '.png');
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
  await O({ action: 'adjustStockBulk', location: 'ev_k', items: [{ bookId: 'sr_ru', delta: 5 }, { bookId: 'adv_en', delta: 4 }], override: true, season: SA });
  await O({ action: 'sell', saleId: 'SO1', location: 'ev_k', bookId: 'sr_en', name: 'Radha Devi', legs: [{ type: 'Cash', cur: 'INR', amt: 2150 }], season: SA });
  const qty = async (loc, b) => (((await st()).inventory || []).find(x => x.location === loc && x.bookId === b) || {}).qty || 0;
  const order = (pg, sel) => pg.evaluate(sel => [...document.querySelectorAll(sel)].filter(e => !e.hidden).map(e => (e.classList.contains('sec-h') ? '#' : '>') + e.textContent.trim()).join(' '), sel);
  for (const w of [390, 1150]) {
    const tag = w + 'px';
    const pg = await open('owner@example.com', 'The Owner', w, '?practice');
    await go(pg, 'event', 'rg_in', 'ev_k'); await pg.waitForTimeout(400);
    // Language subheadings on the shelf.
    const sh = await order(pg, '#invGrid > .sec-h, #invGrid > .lang-g');
    t.push([tag + ': the shelf: each type, then each language under it (' + sh + ')', /#Big Books >English >Russian #.*Adventures >English/.test(sh)]);
    t.push([tag + ': …the page fits', await pg.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)]);
    await pg.screenshot({ path: shot('shelf-' + w), fullPage: false });
    // The receipt: Share waits for the picture of the receipt, so the PDF looks like the app's.
    await pg.evaluate(() => { window.__sh = []; navigator.canShare = o => !!(o && o.files); navigator.share = o => { window.__sh.push(o); return Promise.resolve(); }; receiptModal('SO1'); });
    await pg.waitForTimeout(450);
    const prep = await pg.evaluate(() => { const b = document.querySelector('[data-srx="share"]'); return b.disabled + ' ' + b.textContent.trim(); });
    let ready = false; for (let i = 0; i < 40 && !ready; i++) { await pg.waitForTimeout(250); ready = await pg.evaluate(() => !!($('#srxCard') || {})._file); }
    const after = await pg.evaluate(() => { const b = document.querySelector('[data-srx="share"]'); return b.disabled + ' ' + b.textContent.trim(); });
    t.push([tag + ': Share Receipt says Preparing… until the picture is ready (' + prep + ' → ' + after + ')', /^true .*Preparing/.test(prep) && ready && /^false .*Share Receipt/.test(after)]);
    const img = await pg.evaluate(async () => { const f = $('#srxCard')._file, u = new Uint8Array(await f.arrayBuffer());
      let s = ''; for (let i = 0; i < u.length; i++) s += String.fromCharCode(u[i]);
      const a = s.indexOf('\xFF\xD8'), z = s.lastIndexOf('\xFF\xD9'), m = s.match(/\/Width (\d+) \/Height (\d+)/);
      return { b64: btoa(s.slice(a, z + 2)), w: +m[1], h: +m[2] }; });
    fs.writeFileSync(shot('pdfimg-' + w).replace('.png', '.jpg'), Buffer.from(img.b64, 'base64'));
    t.push([tag + ': …the PDF is the receipt\'s picture, full width (' + img.w + '×' + img.h + ')', img.w >= 1200 && img.h > img.w * 0.8]);
    await pg.evaluate(() => document.querySelector('[data-srx="share"]').click()); await pg.waitForTimeout(300);
    t.push([tag + ': …on a phone the share sheet opens with that PDF', await pg.evaluate(() => window.__sh.length === 1 && window.__sh[0].files[0] === $('#srxCard')._file)]);
    // A computer with no share menu for files: WhatsApp / Email / Save.
    await pg.evaluate(() => { navigator.canShare = () => false; window.__open = []; window.open = (u) => { window.__open.push(u); return null; }; document.querySelector('[data-srx="share"]').click(); });
    await pg.waitForTimeout(300);
    const ch = await pg.evaluate(() => [...document.querySelectorAll('.sure-ov [data-rc]')].map(b => b.textContent.trim()).join(' | '));
    t.push([tag + ': on a computer Share offers WhatsApp, Email, Save (' + ch + ')', /WhatsApp/.test(ch) && /Email/.test(ch) && /Save PDF/.test(ch)]);
    t.push([tag + ': …the choice fits', await pg.evaluate(() => [...document.querySelectorAll('.sure-ov .m-body, .sure-ov .modal')].every(e => e.scrollWidth <= e.clientWidth + 1))]);
    await pg.screenshot({ path: shot('choose-' + w) });
    const dl = pg.waitForEvent('download', { timeout: 4000 }).catch(() => null);
    await pg.evaluate(() => document.querySelector('.sure-ov [data-rc="wa"]').click());
    const d = await dl;
    t.push([tag + ': …WhatsApp saves the PDF and opens WhatsApp (' + (d ? d.suggestedFilename() : 'no download') + ')', !!d && /\.pdf$/.test(d.suggestedFilename()) && await pg.evaluate(() => /^https:\/\/wa\.me\//.test(window.__open[0] || ''))]);
    await pg.evaluate(() => closeModal());
    // Stock Report and Change Prices.
    await go(pg, 'region', 'rg_in', 'wh_in'); await pg.waitForTimeout(400);
    // The heading buttons: new names, olive + Sub-Warehouse, one height.
    const hb = await pg.evaluate(() => ['.tl-btn[data-act="xfer"]', '.tl-split', '.qr-btn'].map(s => { const b = $('#invHeading ' + s); const r = b.getBoundingClientRect();
      return { t: b.textContent.trim(), h: Math.round(r.height), bg: getComputedStyle(b).backgroundColor }; }));
    t.push([tag + ': heading buttons say "' + hb.map(b => b.t).join('", "') + '"', hb[0].t === '⇄ Transfer Stock' && hb[1].t === '+ Sub-Warehouse' && hb[2].t === '📱 Payment QRs']);
    t.push([tag + ': …+ Sub-Warehouse is olive green (' + hb[1].bg + ')', hb[1].bg === 'rgb(94, 122, 58)']);
    t.push([tag + ': …all three the same height (' + hb.map(b => b.h).join('/') + ')', hb.every(b => b.h === hb[0].h)]);
    t.push([tag + ': …nothing spills out of the heading', await pg.evaluate(() => { const h = $('#invHeading'), r = h.getBoundingClientRect(); return [...h.children].every(c => c.hidden || (c.getBoundingClientRect().right <= r.right + 1 && c.scrollWidth <= c.clientWidth + 1)); })]);
    await pg.evaluate(() => $('#invHeading').scrollIntoView()); await pg.screenshot({ path: shot('heading-' + w) });
    await pg.evaluate(() => stockReportModal()); await pg.waitForTimeout(500);
    const sr = await pg.evaluate(() => [...document.querySelectorAll('#modal .srep-kind')].map(d => d.querySelector('summary').textContent.split(' by')[0].trim() + ':' + [...d.querySelectorAll('.lang-tr')].map(r => r.textContent.trim()).join('/')).join(' '));
    t.push([tag + ': Stock Report: languages under each type (' + sr + ')', /Big Books\s*:English\/Russian/.test(sr)]);
    t.push([tag + ': …it fits', await fits(pg)]);
    await pg.screenshot({ path: shot('srep-' + w) });
    await pg.evaluate(() => closeModal());
    await pg.evaluate(() => regionModal(STATE.regions.find(r => r.regionId === 'rg_in'))).catch(() => {});
    await pg.waitForTimeout(400);
    const cp = await pg.evaluate(() => [...document.querySelectorAll('#modal .rp-fill .rp-name, #modal .lang-sub')].map(e => (e.classList.contains('lang-sub') ? '>' : '#') + e.textContent.trim().split('\n')[0].trim()).join(' '));
    t.push([tag + ': Change Prices: languages under each type (' + cp.slice(0, 80) + ')', !cp || /#Big Books.*>English >Russian/.test(cp)]);
    await pg.evaluate(() => closeModal());
    // Undo a transfer whose books were sold: the sales are deleted by hand first.
    if (w === 1150) {
      await O({ action: 'transferMulti', moves: [{ from: 'wh_in', to: 'ev_k', bookId: 'go_ru', qty: 4 }], movePrefix: 'MQ', season: SA });
      for (let i = 1; i <= 3; i++) await O({ action: 'sell', saleId: 'SQ' + i, location: 'ev_k', bookId: 'go_ru', name: 'Buyer ' + i, legs: [{ type: 'Cash', cur: 'INR', amt: 2150 }], season: SA });
      await pg.evaluate(() => { ME.prefs = Object.assign({}, ME.prefs, { pendExp: [{ id: 'peX', ts: new Date().toISOString(), location: 'ev_k', category: 'Shipping', desc: 'Shipping', cur: 'INR', bookLink: { k: 'tx', src: 'm:MQ' } }, { id: 'peY', ts: new Date().toISOString(), location: 'ev_k', category: 'Shipping', desc: 'Other', cur: 'INR', bookLink: { k: 'tx', src: 'm:OTHER' } }] }); });
      await pg.evaluate(() => pull()); await pg.waitForTimeout(800);
      await pg.evaluate(() => { window.__sent = []; const orig = sendInOrder; sendInOrder = p => { window.__sent.push(p); return orig(p); }; activityModal(); }); await pg.waitForTimeout(1500);
      const ok = await pg.evaluate(() => { const row = [...document.querySelectorAll('#modal [data-alundo]')].find(b => /Govardhana/.test(b.closest('.al-item, .log-item, div').parentElement.textContent)); if (!row) return false; row.click(); return true; });
      await pg.waitForTimeout(700);
      const sb = await pg.evaluate(() => ({ h: (document.querySelector('.sure-ov h3') || {}).textContent || '', rows: document.querySelectorAll('.sure-ov [data-sbh]').length,
        go: !!(document.querySelector('.sure-ov [data-sbx="1"]') || {}).disabled, head: (document.querySelector('.sure-ov .sbh-h') || {}).textContent || '' }));
      t.push([tag + ': undoing a sold-out transfer opens "Sold Since the Transfer" (' + sb.head + ', ' + sb.rows + ' sales)', ok && /Sold Since/.test(sb.h) && sb.rows === 3 && /delete 3 sales/.test(sb.head)]);
      t.push([tag + ': …"Delete the Transfer" waits until they are deleted', sb.go]);
      t.push([tag + ': …it fits', await pg.evaluate(() => [...document.querySelectorAll('.sure-ov .m-body, .sure-ov .m-foot')].every(e => e.scrollWidth <= e.clientWidth + 1))]);
      await pg.screenshot({ path: shot('soldbyhand-' + w) });
      for (let i = 0; i < 3; i++) {
        await pg.evaluate(() => document.querySelector('.sure-ov [data-sbh]').click()); await pg.waitForTimeout(300);
        await pg.evaluate(() => [...document.querySelectorAll('.sure-ov [data-sure="1"]')].pop().click()); await pg.waitForTimeout(1500);
      }
      const go2 = await pg.evaluate(() => ({ dis: document.querySelector('.sure-ov [data-sbx="1"]').disabled, rows: document.querySelectorAll('.sure-ov [data-sbh]').length }));
      t.push([tag + ': …after the 3 sales are deleted by hand, it can go (' + go2.rows + ' left)', !go2.dis && go2.rows === 0]);
      await pg.evaluate(() => document.querySelector('.sure-ov [data-sbx="1"]').click()); await pg.waitForTimeout(3500);
      const s3 = await st();
      t.push([tag + ': …the transfer is undone, no sale was deleted by the app (go_ru at the event ' + await qty('ev_k', 'go_ru') + ', warehouse ' + await qty('wh_in', 'go_ru') + ')', await qty('ev_k', 'go_ru') === 0 && await qty('wh_in', 'go_ru') === 20 && !(s3.sales || []).some(x => /^SQ/.test(x.saleId))]);
      t.push([tag + ': …its Pending Expense went with it, the other stayed', await pg.evaluate(() => pendExps().map(x => x.id).join(',')) === 'peY']);
    }
    await pg.context().close();
  }
  const lv = await open('owner@example.com', 'The Owner', 1150, '');
  await go(lv, 'region', 'rg_in', 'wh_in'); await lv.waitForTimeout(300);
  t.push(['live (b454): the heading buttons have the new names', await lv.evaluate(() => /Transfer Stock/.test($('#invHeading .tl-btn').textContent) && /Payment QRs/.test($('#invHeading .qr-btn').textContent))]);
  t.push(['live (b454): language headings on the shelf', await lv.evaluate(() => !!document.querySelector('#invGrid .lang-g'))]);
  await lv.context().close();
  await browser.close();
  t.push(['no page errors' + (errors.length ? ': ' + errors.join(' | ') : ''), !errors.length]);
  let bad = 0; t.forEach(([n, ok]) => { if (!ok) bad++; console.log((ok ? '  ok  ' : '  FAIL ') + n); });
  console.log('browser-b431: ' + (t.length - bad) + '/' + t.length + ' passed'); process.exit(bad ? 1 : 0);
})();
