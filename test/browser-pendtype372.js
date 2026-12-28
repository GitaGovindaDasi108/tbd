/* Optional, needs Playwright + Chromium: node test/browser-pendtype372.js
   b372 (Gita, 7 Dec; practice): "When you mark a payment as "pending" it should
   omit the payment type. When you mark the sale as "paid" the app should ask you
   for the type of payment." */
const { chromium } = (()=>{ try{ return require('playwright'); }catch(e){
  return require(require('child_process').execSync('npm root -g').toString().trim()+'/playwright'); } })();
const fs = require('fs'), path = require('path'), os = require('os');
const ROOT = path.join(__dirname, '..');
require('child_process').execFileSync(process.execPath, [path.join(ROOT, 'server', 'build.cjs')], { stdio: 'ignore' });
const shot = n => path.join(os.tmpdir(), 'tbs-b372-' + n + '.png');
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
  const srv = async () => (await O({ action: 'getState', season: SA })).state.sales || [];
  const sum = L => Math.round(L.reduce((t, s) => t + (Number(s.p1amt) || 0) + (Number(s.p2amt) || 0), 0) * 100) / 100;
  const xd = pg => pg.evaluate(() => ({ shown: !$('#xdBox').hidden, amt: $('#xdAmt').value, hint: $('#xdHint').textContent }));
  const typeShown = pg => pg.evaluate(() => { const f = $('#ptype').closest('.field'); return f.checkVisibility({ visibilityProperty: true }); });
  const markPaid = (pg, d) => pg.evaluate(d => { const b = document.createElement('button'); Object.assign(b.dataset, { act: 'markpaid' }, d); document.body.appendChild(b); b.click(); b.remove(); }, d);
  const pickType = async pg => { const v = await pg.evaluate(() => [...$('#mpType').options].map(o => o.value).find(v => v && v !== 'Cash') || 'Cash'); await pg.selectOption('#mpType', v); return v; };
  try {
    const seen = new Set();
    for (const w of [390, 1150]) {
      const pg = await open('owner@example.com', 'The Owner', w, '?practice');
      await go(pg, 'event', 'rg_in', 'ev_k'); await pg.waitForTimeout(400);
      await pg.evaluate(() => saleModal({ bookId: 'sr_en', loc: 'ev_k' })); await pg.waitForTimeout(300);
      t.push([w + 'px a new sale shows the payment type', await typeShown(pg)]);
      await pg.evaluate(() => { $('#specBox').open = true; }); await pg.click('#paySeg [data-pay="none"]'); await pg.waitForTimeout(200);
      t.push([w + 'px "Payment Pending": the payment type is hidden, the amount expected shows the price', !(await typeShown(pg)) && Number(await pg.inputValue('#pamt')) === 2150]);
      t.push([w + 'px …the hint says the type is asked when it is marked paid, and it fits', /asked when it is marked paid/.test(await pg.textContent('#payHint')) && await fits(pg)]);
      await pg.screenshot({ path: shot('pending-' + w) });
      await pg.fill('#cname', 'Hari'); await pg.click('#saveSale'); await pg.waitForTimeout(1500);
      let S = await srv(); const p = S.find(s => s.name === 'Hari' && s.p1type === 'Pending' && !seen.has(s.saleId));
      t.push([w + 'px saved as pending with no payment type', !!p && p.pending && Number(p.p1amt) === 2150]);
      if (p) seen.add(p.saleId);
      await pg.evaluate(() => pull()); await pg.waitForTimeout(800);
      // Edit it: still pending, no type; switch to Paid in Full: the type must be chosen.
      await pg.evaluate(id => saleModal({ bookId: 'sr_en', loc: 'ev_k', edit: STATE.sales.find(s => s.saleId === id) }), p && p.saleId); await pg.waitForTimeout(300);
      t.push([w + 'px edit of the pending sale: type still hidden', !(await typeShown(pg))]);
      await pg.click('#paySeg [data-pay="full"]'); await pg.waitForTimeout(150);
      t.push([w + 'px …switched to Paid in Full: the type shows "Choose how it was paid…"', (await typeShown(pg)) && (await pg.inputValue('#ptype')) === '']);
      await pg.click('#saveSale'); await pg.waitForTimeout(300);
      t.push([w + 'px …saving without a type is stopped', /Choose how it was paid/.test(await pg.textContent('#modalErr'))]);
      await pg.evaluate(() => closeModal());
      // Mark paid asks how.
      await markPaid(pg, { id: p.saleId }); await pg.waitForTimeout(300);
      t.push([w + 'px "Paid" asks how it was paid', await pg.evaluate(() => !!$('#mpType') && /Choose Payment Type/.test($("#modal h3").textContent) && /Payment Types/.test($("#modal label").textContent))]);
      await pg.click('#mpSave'); await pg.waitForTimeout(150);
      t.push([w + 'px …it will not go on without a type, and it fits', /Choose a payment type/.test(await pg.textContent('#modalErr')) && await fits(pg)]);
      await pg.screenshot({ path: shot('ask-' + w) });
      const ty = await pickType(pg); await pg.click('#mpSave'); await pg.waitForTimeout(1500);
      S = await srv(); const q = S.find(s => s.saleId === p.saleId);
      t.push([w + 'px …marked paid as ' + ty + ', amount kept', q && !q.pending && q.p1type === ty && Number(q.p1amt) === 2150]);
      // A pending multi-book sale.
      await pg.evaluate(() => bundleModal()); await pg.waitForTimeout(300);
      for (const i of [0, 1]) {
        if (i) { await pg.click('#mbAddLine'); await pg.waitForTimeout(100); }
        const v = await pg.evaluate(i => [...document.querySelectorAll(`.mbl-t[data-i="${i}"] option`)].map(o => o.value).find(v => v && v.indexOf('__') !== 0 && ![...document.querySelectorAll('.mbl-t')].some((s, j) => j !== i && s.value === v)), i);
        await pg.selectOption(`.mbl-t[data-i="${i}"]`, v); await pg.waitForTimeout(150);
        const l = await pg.evaluate(i => { const s = document.querySelector(`.mbl-l[data-i="${i}"]`); return s && !s.value ? ([...s.options].find(o => o.value && !o.disabled) || {}).value : ''; }, i);
        if (l) { await pg.selectOption(`.mbl-l[data-i="${i}"]`, l); await pg.waitForTimeout(150); }
      }
      await pg.evaluate(() => { $('#specBox').open = true; }); await pg.click('#paySeg [data-pay="none"]'); await pg.waitForTimeout(200);
      t.push([w + 'px multiple books, pending: type hidden, amount expected 4300, fits', !(await typeShown(pg)) && Number(await pg.inputValue('#pamt')) === 4300 && await fits(pg)]);
      await pg.fill('#cname', 'Group' + w); await pg.click('#saveBundle'); await pg.waitForTimeout(1500);
      S = await srv(); const g = S.filter(s => s.name === 'Group' + w);
      t.push([w + 'px …saved pending, no type', g.length === 2 && g.every(s => s.p1type === 'Pending' && s.pending)]);
      await pg.evaluate(() => pull()); await pg.waitForTimeout(800);
      await markPaid(pg, { id: g[0].saleId, bundle: g[0].bundle }); await pg.waitForTimeout(300);
      const ty2 = await pickType(pg); await pg.click('#mpSave'); await pg.waitForTimeout(1500);
      S = await srv(); const g2 = S.filter(s => s.name === 'Group' + w);
      t.push([w + 'px …marked paid as ' + ty2 + ' on every book, total 4300', g2.every(s => !s.pending && s.p1type === ty2) && g2.reduce((x, s) => x + Number(s.p1amt), 0) === 4300]);
      await pg.context().close();
      const lv = await open('owner@example.com', 'The Owner', w);
      await go(lv, 'event', 'rg_in', 'ev_k'); await lv.waitForTimeout(300);
      await lv.evaluate(() => saleModal({ bookId: 'go_en', loc: 'ev_k' })); await lv.waitForTimeout(300);
      await lv.evaluate(() => { $('#specBox').open = true; }); await lv.click('#paySeg [data-pay="none"]'); await lv.waitForTimeout(200);
      t.push([w + 'px live app: unchanged (type still shown when pending)', await typeShown(lv)]);
      await lv.context().close();
    }
  } finally { await browser.close(); }
  t.forEach(([n, ok]) => console.log((ok ? 'PASS ' : 'FAIL ') + n));
  if (errors.length) console.log('PAGE ERRORS:\n' + errors.join('\n'));
  const bad = t.filter(x => !x[1]).length + errors.length;
  console.log(bad ? bad + ' problem(s).' : 'All clear.');
  process.exitCode = bad ? 1 : 0;
})().catch(e => { console.error(e); process.exit(1); });
