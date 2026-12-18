/* Optional, needs Playwright + Chromium: node test/browser-b429.js
   b429 (Gita, 16 Dec late): undoing a transfer takes back its shipping cost and what followed it, payment types for a whole season, language subheadings, one Share Receipt button, "+ Sub-Warehouse", the practice heading colour. */
const { chromium } = (()=>{ try{ return require('playwright'); }catch(e){
  return require(require('child_process').execSync('npm root -g').toString().trim()+'/playwright'); } })();
const fs = require('fs'), path = require('path'), os = require('os');
const ROOT = path.join(__dirname, '..');
require('child_process').execFileSync(process.execPath, [path.join(ROOT, 'server', 'build.cjs')], { stdio: 'ignore' });
const shot = n => path.join(os.tmpdir(), 'tbs-b429-' + n + '.png');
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
  await O({ action: 'sell', saleId: 'SO1', location: 'ev_k', bookId: 'sr_en', legs: [{ type: 'Cash', cur: 'INR', amt: 2150 }], season: SA });
  const qty = async (loc, b) => (((await st()).inventory || []).find(x => x.location === loc && x.bookId === b) || {}).qty || 0;
  for (const w of [390, 1150]) {
    const tag = w + 'px';
    const pg = await open('owner@example.com', 'The Owner', w, '?practice');
    await go(pg, 'event', 'rg_in', 'ev_k');
    t.push([tag + ': the practice heading is olive green, not orange', /115, 143, 74|94, 122, 58/.test(await pg.evaluate(() => getComputedStyle(document.querySelector('header.masthead')).backgroundImage))]);
    // One Share Receipt button; the share sheet opens straight from the tap with a PDF.
    await pg.evaluate(() => { window.__sh = []; navigator.canShare = o => !!(o && o.files); navigator.share = o => { window.__sh.push(o); return Promise.resolve(); }; receiptModal('SO1'); });
    const btns = await pg.evaluate(() => [...document.querySelectorAll('#modal [data-srx]')].map(b => b.textContent.trim()));
    t.push([tag + ': the receipt has one "Share Receipt" button (' + btns.join(' | ') + ')', btns.includes('📤 Share Receipt') && !btns.some(b => /WhatsApp PDF|Email PDF/.test(b))]);
    await pg.waitForFunction(() => ($('#srxCard') || {})._file, null, { timeout: 10000 }).catch(() => {});   // b431: Share waits for the picture
    await pg.evaluate(() => document.querySelector('[data-srx="share"]').click());
    const sh = await pg.evaluate(() => window.__sh.map(o => (o.files || []).map(f => f.name + ':' + f.type + ':' + f.size).join(',')));
    t.push([tag + ': …tapped at once, the share sheet opens with the PDF (' + sh.join(' ') + ')', sh.length === 1 && /Receipt-.*\.pdf:application\/pdf:\d{4,}/.test(sh[0])]);
    await pg.waitForTimeout(3000);
    await pg.evaluate(() => document.querySelector('[data-srx="share"]').click());
    t.push([tag + ': …and again a moment later', await pg.evaluate(() => window.__sh.length === 2 && /\.pdf$/.test(window.__sh[1].files[0].name))]);
    if (w === 390) {
      await pg.evaluate(() => { navigator.canShare = () => false; });
      const dl = pg.waitForEvent('download', { timeout: 5000 }).catch(() => null);
      await pg.evaluate(() => { document.querySelector('[data-srx="share"]').click(); const s = document.querySelector('.sure-ov [data-rc="save"]'); if (s) s.click(); });   // b431: a computer chooses
      const d = await dl;
      t.push([tag + ': …with no share menu, the PDF is saved', !!d && /\.pdf$/.test(d.suggestedFilename())]);
    }
    t.push([tag + ': …the receipt fits', await fits(pg)]);
    await pg.screenshot({ path: shot('receipt-' + w) });
    await pg.evaluate(() => closeModal());
    // Language subheadings under each type.
    await pg.evaluate(() => stockReqModal()); await pg.waitForTimeout(300);
    const sq = await pg.evaluate(() => [...document.querySelectorAll('#sqList > *')].map(e => e.classList.contains('sq-sec') ? '#' + e.textContent : e.classList.contains('sq-lang') ? '>' + e.textContent : '').filter(Boolean).join(' '));
    t.push([tag + ': Request More Stock: each type, then each language under it (' + sq + ')', /#Big Books >English >Russian/.test(sq.replace(/\s+/g, ' ')) || /#Big Books >English .*>Russian/.test(sq)]);
    await pg.fill('#sqFind', 'russian'); await pg.waitForTimeout(200);
    t.push([tag + ': …searching hides the languages with nothing showing', await pg.evaluate(() => [...document.querySelectorAll('#sqList .sq-lang')].filter(h => !h.hidden).map(h => h.textContent).join(',')) === 'Russian']);
    t.push([tag + ': …it fits', await fits(pg)]);
    await pg.screenshot({ path: shot('sq-' + w) });
    await pg.evaluate(() => closeModal());
    await go(pg, 'region', 'rg_in', 'wh_in'); await pg.waitForTimeout(300);
    await pg.evaluate(() => transferStockModal()); await pg.waitForTimeout(500);
    await pg.evaluate(() => $('#xfOut').click()); await pg.waitForTimeout(1200);
    await pg.click('#xfTo .pp-in'); await pg.waitForTimeout(200);
    await pg.evaluate(() => [...document.querySelectorAll('#xfTo .pp-row')].find(r => r.dataset.loc === 'ev_k').click()); await pg.waitForTimeout(500);
    await pg.selectOption('#xfTravel', 'now'); await pg.waitForTimeout(400);
    const xl = await pg.evaluate(() => [...document.querySelectorAll('#xfBody .bulk-sec, #xfBody .lang-sub')].map(e => (e.classList.contains('lang-sub') ? '>' : '#') + e.textContent.trim()).join(' '));
    t.push([tag + ': Transfer: each type, then each language under it (' + xl + ')', /^#Big Books >English >Russian #(AoTM — Adventures|Adventures) >English$/.test(xl)]);
    t.push([tag + ': …it fits', await fits(pg)]);
    await pg.screenshot({ path: shot('xf-' + w) });
    await pg.evaluate(() => closeModal());
    // "+ Sub-Warehouse".
    t.push([tag + ': the warehouse button says "+ Sub-Warehouse"', await pg.evaluate(() => { const b = $('#invHeading .tl-split'); return !!b && !b.hidden && b.textContent.trim() === '+ Sub-Warehouse'; })]);
    // Payment types for every region, from the season.
    await go(pg, 'season', '', ''); await pg.waitForTimeout(300);
    t.push([tag + ': at the season, Edit Payment Types is offered', await pg.evaluate(() => !!document.querySelector('[data-act="paytypes"]'))]);
    await pg.evaluate(() => payTypesModal()); await pg.waitForTimeout(300);
    const regs = await pg.evaluate(() => [...document.querySelectorAll('#ptRegs input')].map(i => i.value + (i.checked ? '+' : '-')).join(','));
    t.push([tag + ': …with the season\'s regions as tick boxes (' + regs + ')', /rg_in\+/.test(regs) && /rg_eu\+/.test(regs)]);
    t.push([tag + ': …it fits', await fits(pg)]);
    await pg.screenshot({ path: shot('pt-' + w) });
    if (w === 390) {
      await pg.evaluate(() => { const b = [...document.querySelectorAll('#modal .pt-box')].find(x => x.value === 'Wise'); b.checked = false; b.dispatchEvent(new Event('change', { bubbles: true })); $('#ptSave').click(); });
      await pg.waitForTimeout(2500);
      const s2 = await st();
      const pts = ['rg_in', 'rg_eu'].map(id => (s2.regions.find(r => r.regionId === id) || {}).payTypes || []);
      t.push([tag + ': …Save sets both regions, without Wise (' + pts.map(x => x.join('/')).join(' ; ') + ')', pts.every(x => x.length > 2 && !x.includes('Wise') && x.includes('Cash'))]);
    } else await pg.evaluate(() => closeModal());
    // Undoing a transfer whose books were sold since: asks, then takes back what followed.
    if (w === 1150) {
      await O({ action: 'transferMulti', moves: [{ from: 'wh_in', to: 'ev_k', bookId: 'go_ru', qty: 4 }], movePrefix: 'MQ', season: SA });
      for (let i = 1; i <= 3; i++) await O({ action: 'sell', saleId: 'SQ' + i, location: 'ev_k', bookId: 'go_ru', legs: [{ type: 'Cash', cur: 'INR', amt: 2150 }], season: SA });
      await pg.evaluate(() => pull()); await pg.waitForTimeout(800);
      await pg.evaluate(() => { window.__sent = []; const orig = sendInOrder; sendInOrder = p => { window.__sent.push(p); return orig(p); }; activityModal(); }); await pg.waitForTimeout(1500);
      const ok = await pg.evaluate(() => { const row = [...document.querySelectorAll('#modal [data-alundo]')].find(b => /4 Books? Transferred|Govardhana/.test(b.closest('.al-item, .log-item, div').parentElement.textContent)); if (!row) return false; row.click(); return true; });
      await pg.waitForTimeout(600);
      const ask = await pg.evaluate(() => (document.querySelector('.sure-ov .m-body') || {}).textContent || '');
      // b431 (Gita): sales are no longer taken back by the undo; the sold books are deleted by hand (test/browser-b431.js).
      t.push([tag + ': undoing a transfer whose books were sold asks first (' + ask.slice(0, 70).replace(/\n/g, ' ') + ')', ok && /sold since/.test(ask) && /Govardhana/.test(ask)]);
      await pg.evaluate(() => document.querySelector('.sure-ov [data-sbx="0"]').click()); await pg.waitForTimeout(500);
    }
    await pg.context().close();
  }
  const lv = await open('owner@example.com', 'The Owner', 1150, '');
  t.push(['live: the heading stays orange', !/115, 143, 74/.test(await lv.evaluate(() => getComputedStyle(document.querySelector('header.masthead')).backgroundImage))]);
  await lv.context().close();
  await browser.close();
  t.push(['no page errors' + (errors.length ? ': ' + errors.join(' | ') : ''), !errors.length]);
  let bad = 0; t.forEach(([n, ok]) => { if (!ok) bad++; console.log((ok ? '  ok  ' : '  FAIL ') + n); });
  console.log('browser-b429: ' + (t.length - bad) + '/' + t.length + ' passed'); process.exit(bad ? 1 : 0);
})();
