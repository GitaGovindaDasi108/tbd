/* Optional, needs Playwright + Chromium: node test/browser-b426.js
   b426 (Gita, 16 Dec): required-name asterisk, Currency Options, section headings, Stock Markers not overwritten, a region to another season, receipt PDF. */
const { chromium } = (()=>{ try{ return require('playwright'); }catch(e){
  return require(require('child_process').execSync('npm root -g').toString().trim()+'/playwright'); } })();
const fs = require('fs'), path = require('path'), os = require('os');
const ROOT = path.join(__dirname, '..');
require('child_process').execFileSync(process.execPath, [path.join(ROOT, 'server', 'build.cjs')], { stdio: 'ignore' });
const shot = n => path.join(os.tmpdir(), 'tbs-b426-' + n + '.png');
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
  await O({ action: 'saveSeason', name: "India '26" });
  await O({ action: 'setSeason', seasonId: SA });
  await O({ action: 'sell', saleId: 'S426', location: 'ev_k', bookId: 'sr_en', legs: [{ type: 'Cash', cur: 'INR', amt: 2150 }], name: 'Govinda', season: SA });
  for (const w of [390, 1150]) {
    const tag = w + 'px';
    const pg = await open('owner@example.com', 'The Owner', w, '?practice');
    await go(pg, 'event', 'rg_in', 'ev_k');
    // 1. Name gets a red asterisk only when it is required.
    await pg.evaluate(() => saleModal({ bookId: 'sr_en', loc: 'ev_k' })); await pg.waitForTimeout(400);
    await pg.evaluate(() => { const c = $('#pcur'); c.value = 'INR'; c.dispatchEvent(new Event('change', { bubbles: true })); });
    const star0 = await pg.evaluate(() => !!$('#nameLbl .req-star'));
    await pg.evaluate(() => { $('#specBox').open = true; }); await pg.click('#paySeg [data-pay="none"]'); await pg.waitForTimeout(150);
    const star1 = await pg.evaluate(() => { const s = $('#nameLbl .req-star'); return !!s && getComputedStyle(s).color; });
    t.push([tag + ': paid in full: no asterisk; pending: a red asterisk by Name (' + star1 + ')', !star0 && /rgb\(2\d\d, \d{1,2}, \d{1,2}\)/.test(star1 || '')]);
    await pg.evaluate(() => closeModal());
    // 2. Currency Options in Laksmi, both settings in one window.
    const menu = await pg.evaluate(() => ({ lak: !!document.querySelector('#sideNav [data-sec="money"] [data-act="curopts"]'),
      old: !!document.querySelector('#sideNav [data-act="promcur"], #sideNav [data-act="curshow"]') }));
    t.push([tag + ': Currency Options is in Laksmi; Prominent Currency and Currencies Shown are not listed on their own', menu.lak && !menu.old]);
    await pg.evaluate(() => curOptsModal()); await pg.waitForTimeout(300);
    t.push([tag + ': it has both settings (b428: tick boxes)', await pg.evaluate(() => !!$('#pcSel') && document.querySelectorAll('#modal .co-tick input').length > 0)]);
    t.push([tag + ': …it fits', await fits(pg)]);
    await pg.screenshot({ path: shot('curopts-' + w) });
    await pg.evaluate(() => { $('#pcSel').value = 'USD'; document.querySelector('#modal .co-tick input[value="USD"]').checked = false; $('#coSave').click(); }); await pg.waitForTimeout(900);
    t.push([tag + ': saving keeps both as your own settings', await pg.evaluate(() => ME.prefs.promCur === 'USD' && JSON.stringify(ME.prefs.curHide) === '["USD"]')]);
    await pg.evaluate(() => curOptsModal()); await pg.waitForTimeout(200);
    await pg.evaluate(() => { $('#pcSel').value = ''; document.querySelectorAll('#modal .co-tick input').forEach(i => { i.checked = true; }); $('#coSave').click(); }); await pg.waitForTimeout(900);
    // 3. Section headings in practice, without Edit Sections ever saved.
    await pg.evaluate(() => { STATE.books.find(b => b.id === 'go_en').cat = 'aotm'; renderAll(); }); await pg.waitForTimeout(300);
    t.push([tag + ': section headings show over the book cards (not saved in Edit Sections)', await pg.evaluate(() => !STATE.sectionsSet && document.querySelectorAll('.sec-h').length >= 2)]);
    // 4. Stock markers cannot be overwritten.
    await go(pg, 'event', 'rg_in', 'ev_k');
    await pg.evaluate(() => { Object.keys(SREP_MARK).forEach(k => delete SREP_MARK[k]); stockReportModal(); }); await pg.waitForTimeout(300);
    const m0 = await pg.evaluate(() => ({ set: !!$('#srepSet'), del: !!$('#srepDel'), combo: !!$('#srepMark .pp-in') }));
    if (w === 390) {
      t.push([tag + ': opening stock not saved yet: "Set Opening Stock", no Take away, a searchable marker list', m0.set && !m0.del && m0.combo]);
      await pg.click('#srepSet'); await pg.waitForTimeout(300);
      t.push([tag + ': the form uses the app\'s fields', await pg.evaluate(() => !document.querySelector('#modal .fld') && !!document.querySelector('#modal .field input[type="date"], #modal .field .dt-wrap'))]);
      t.push([tag + ': …it fits', await fits(pg)]);
      await pg.screenshot({ path: shot('marker-' + w) });
      await pg.click('#osSave'); await pg.waitForTimeout(1200);
    }
    const m1 = await pg.evaluate(() => ({ set: !!$('#srepSet'), del: !!$('#srepDel') }));
    t.push([tag + ': once saved: no Set button (no overwriting), Take away offered', !m1.set && m1.del]);
    t.push([tag + ': …the report fits', await fits(pg)]);
    await pg.screenshot({ path: shot('report-' + w) });
    await pg.click('#srepNew'); await pg.waitForTimeout(300);
    await pg.evaluate(() => { const n = $('#osName'); n.value = 'Opening Stock'; n.dispatchEvent(new Event('input', { bubbles: true })); $('#osSave').click(); }); await pg.waitForTimeout(300);
    t.push([tag + ': a new marker cannot take a saved marker\'s name', await pg.evaluate(() => /already a marker/.test($('#modalErr').textContent))]);
    await pg.evaluate(() => closeModal());
    // 5. Receipt as a PDF.
    if (w === 1150) {
      const id = 'S426';
      await pg.evaluate(id => receiptModal(id), id); await pg.waitForTimeout(400);
      const pdf = await pg.evaluate(async () => { const f = await rcptPdfFile(); const b = new Uint8Array(await f.arrayBuffer());
        let bin=''; b.forEach(x=>bin+=String.fromCharCode(x)); return { b64: btoa(bin), name: f.name, type: f.type, size: f.size, head: String.fromCharCode(...b.slice(0, 8)), tail: String.fromCharCode(...b.slice(-6)) }; });
      fs.writeFileSync(path.join(os.tmpdir(), 'tbs-b426-receipt.pdf'), Buffer.from(pdf.b64, 'base64'));
      t.push([tag + ': the receipt becomes a PDF (' + pdf.name + ', ' + pdf.size + ' bytes)', pdf.type === 'application/pdf' && pdf.head === '%PDF-1.4' && /%%EOF/.test(pdf.tail) && pdf.size > 5000 && /^Receipt-.+\.pdf$/.test(pdf.name)]);
      t.push([tag + ': b429: one Share Receipt button', await pg.evaluate(() => /Share Receipt/.test($('[data-srx="share"]').textContent) && !$('[data-srx="wa"]'))]);
      await pg.evaluate(() => closeModal());
      // 6. A whole region into another season, from Transfer Sales.
      await go(pg, 'region', 'rg_eu', 'wh_eu'); await pg.waitForTimeout(300);
      await pg.evaluate(() => whMoveAnyModal()); await pg.waitForTimeout(500);
      const hasBtn = await pg.evaluate(() => !!$('#wmRegion'));
      t.push([tag + ': Transfer Sales offers "Move all of … to another season" for a region', hasBtn]);
      await pg.evaluate(() => regionSeasonModal('rg_eu')); await pg.waitForTimeout(300);
      t.push([tag + ': …its window fits', await fits(pg)]);
      await pg.screenshot({ path: shot('rgmove-' + w) });
      await pg.click('#rgmvTo .pp-in'); await pg.waitForTimeout(200);
      await pg.evaluate(() => [...document.querySelectorAll('#rgmvTo .pp-row')].find(r => /India/.test(r.textContent)).click()); await pg.waitForTimeout(200);
      await pg.click('#rgmvGo'); await pg.waitForTimeout(2500);
      const after = await pg.evaluate(() => ({ season: (STATE.seasons.find(x => x.seasonId === STATE.activeSeason) || {}).name, here: STATE.regions.some(r => r.regionId === 'rg_eu'), lvl: CUR_LEVEL, reg: CUR_REGION }));
      t.push([tag + ': Croatia moved to India \'26 and the app went there (' + JSON.stringify(after) + ')', after.season === "India '26" && after.here && after.reg === 'rg_eu']);
      const s1 = (await O({ action: 'getState', season: SA })).state;
      t.push([tag + ': …and it is no longer in Kartika', !(s1.regions || []).some(r => r.regionId === 'rg_eu')]);
    }
    t.push([tag + ': nothing spills sideways', await pg.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)]);
    await pg.context().close();
  }
  await browser.close();
  t.push(['no page errors' + (errors.length ? ': ' + errors.join(' | ') : ''), !errors.length]);
  let bad = 0; t.forEach(([n, ok]) => { if (!ok) bad++; console.log((ok ? '  ok  ' : '  FAIL ') + n); });
  console.log('browser-b426: ' + (t.length - bad) + '/' + t.length + ' passed'); process.exit(bad ? 1 : 0);
})();
