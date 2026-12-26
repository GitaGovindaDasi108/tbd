/* Optional, needs Playwright + Chromium: node test/browser-b613.js [iPhone|Android|desktop]
   b613 (Gita, 26 Dec: "We need discount function in multiple book sale. Live now."): the single sale's Discount, in Multiple Book Sale. */
const { chromium } = (()=>{ try{ return require('playwright'); }catch(e){
  return require(require('child_process').execSync('npm root -g').toString().trim()+'/playwright'); } })();
const fs = require('fs'), path = require('path'), os = require('os');
const ROOT = path.join(__dirname, '..');
require('child_process').execFileSync(process.execPath, [path.join(ROOT, 'server', 'build.cjs')], { stdio: 'ignore' });
const shot = n => path.join(os.tmpdir(), 'tbs-b613-' + n + '.png');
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
  // Dong runs to long numbers: the widest a sale gets.
  await O({ action: 'createRegion', regionId: 'rg_vn', whLoc: 'wh_vn', name: 'Vietnam', currencies: 'VND,USD', season: SA });
  await O({ action: 'createEvent', eventId: 'ev_v', name: 'Hanoi', regionId: 'rg_vn', season: SA });
  await O({ action: 'setPrices', regionId: 'rg_vn', prices: { sr_en: { VND: 1250000 }, go_en: { VND: 1250000 } }, season: SA });
  await O({ action: 'adjustStockBulk', location: 'ev_v', items: [{ bookId: 'sr_en', delta: 40 }, { bookId: 'go_en', delta: 40 }], override: true, season: SA });
  await O({ action: 'createEvent', eventId: 'ev_z', name: 'Zagreb Kirtan', regionId: 'rg_eu', season: SA });
  const t = [], errors = [];
  const browser = await chromium.launch();
  async function open(email, name, dev, q) {
    const ctx = await browser.newContext(dev);
    await ctx.addInitScript(tok => { window.__TOKEN = tok; try { localStorage.setItem('tbs_a2hs', 'no'); } catch (e) {} }, await token(email, name));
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
  const put = (pg, sel, v) => pg.evaluate(([s, v]) => { const a = document.querySelector('#modal ' + s); a.value = v; a.dispatchEvent(new Event('input', { bubbles: true })); a.dispatchEvent(new Event('change', { bubbles: true })); }, [sel, v]);
  const buy = (pg, id, n) => put(pg, `.mbt-q[data-book="${id}"][data-kind="buy"]`, String(n));
  // The Discount tab is on the page, not hidden, and a tap on its middle lands on it.
  const tappable = (pg, sel) => pg.evaluate(s => { const b = document.querySelector(s); if (!b || b.hidden) return false; b.scrollIntoView({ block: 'center' });
    const r = b.getBoundingClientRect(), at = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
    return r.left >= 0 && r.right <= innerWidth + 1 && r.bottom <= innerHeight + 1 && !!at && (at === b || b.contains(at)); }, sel);
  const view = pg => pg.evaluate(() => ({ tab: !$('#payDisc').hidden, box: !$('#dcBox').hidden, amt: $('#dcAmt').value, hint: $('#dcHint').textContent, on: ($('#paySeg .on') || {}).textContent, paid: $('#pamt').value }));
  const { devices } = require(require.resolve('playwright', { paths: [__dirname, require('child_process').execSync('npm root -g').toString().trim()] }));
  const DEV = [['iPhone', devices['iPhone 13']], ['Android', devices['Galaxy S9+']], ['desktop', { viewport: { width: 1150, height: 900 } }]];
  for (const [tag, dev] of DEV.filter(x => !process.argv[2] || x[0] === process.argv[2])) {
    const { defaultBrowserType, ...d } = dev, tap = dev.hasTouch ? 'tap' : 'click';
    const pg = await open('owner@example.com', 'The Owner', d, '');   // live, not practice
    await go(pg, 'event', 'rg_in', 'ev_k');
    const before = new Set(((await st()).sales || []).map(s => s.bundle).filter(Boolean));
    await pg.evaluate(() => bundleModal()); await pg.waitForTimeout(400);
    await put(pg, '#pcur', 'INR'); await buy(pg, 'sr_en', 2); await buy(pg, 'go_en', 1);
    await pg.evaluate(() => { $('#specBox').open = true; }); await pg.waitForTimeout(150);
    let v = await view(pg);
    t.push([tag + ': 3 books at full price (' + v.paid + '): no Discount', v.paid === '6450' && !v.tab && !v.box]);
    await put(pg, '#pamt', '6000'); await pg.waitForTimeout(150); v = await view(pg);
    t.push([tag + ': 6,000 paid: the Discount tab shows and can be pressed', v.tab && !v.box && await tappable(pg, '#payDisc')]);
    await pg[tap]('#payDisc'); await pg.waitForTimeout(200); v = await view(pg);
    t.push([tag + ': pressed: 450 filled in (' + v.hint + ')', v.box && v.amt === '450' && v.on === 'Discount' && v.paid === '6000']);
    t.push([tag + ': it fits', await fits(pg)]);
    await pg.evaluate(() => $('#paySeg').scrollIntoView({ block: 'center' })); await pg.screenshot({ path: shot('form-' + tag) });
    await buy(pg, 'go_en', 2); await pg.waitForTimeout(150); v = await view(pg);
    t.push([tag + ': another book puts the full price back and the discount away (' + v.paid + ')', v.paid === '8600' && !v.tab && !v.box && v.on === 'Paid in Full']);
    await put(pg, '#pamt', '8000'); await pg.waitForTimeout(150); await pg[tap]('#payDisc'); await pg.waitForTimeout(150); v = await view(pg);
    t.push([tag + ': …the new difference is offered (' + v.amt + ')', v.amt === '600']);
    t.push([tag + ': Record can be pressed', await tappable(pg, '#saveBundle')]);
    await pg[tap]('#saveBundle'); await pg.waitForTimeout(300);
    const opt = await pg.evaluate(() => { const r = groupBundles(STATE.sales).filter(x => x._bundle).pop(); return r && r.disc; });
    t.push([tag + ': on screen at once (' + opt + ')', opt === 600]);
    await pg.waitForTimeout(1500);
    const mine = ((await st()).sales || []).filter(s => s.bundle && !before.has(s.bundle)), B = (mine[0] || {}).bundle;
    const sum = k => Math.round(mine.reduce((a, s) => a + s[k], 0) * 100) / 100;
    t.push([tag + ': saved: 4 books, 8,000 paid, 600 discount, nothing owed', mine.length === 4 && sum('p1amt') === 8000 && sum('disc') === 600 && mine.every(s => !s.pending && !s.dueamt)]);
    await pg.evaluate(() => pull()); await pg.waitForTimeout(500);
    const row = await pg.evaluate(b => { renderAll(); const e = document.querySelector(`.log-item[data-bundle="${b}"]`); if (!e) return null; e.scrollIntoView({ block: 'center' }); return { d: (e.querySelector('.badge.disc') || {}).textContent, fit: e.scrollWidth <= e.clientWidth + 1 }; }, B);
    t.push([tag + ': the Sales Log says so (' + JSON.stringify(row) + ')', !!row && /600.*discount/.test(row.d || '') && row.fit]);
    await pg.screenshot({ path: shot('log-' + tag) });
    // Edit: the discount is there, follows the payment, and can be taken off.
    const edit = () => pg.evaluate(b => bundleModal({ bundle: b, members: STATE.sales.filter(s => s.bundle === b) }), B);
    await edit(); await pg.waitForTimeout(400); v = await view(pg);
    t.push([tag + ': Edit opens on Discount, 600', v.on === 'Discount' && v.box && v.amt === '600' && v.paid === '8000']);
    await put(pg, '#pamt', '7500'); await pg.waitForTimeout(150); v = await view(pg);
    t.push([tag + ': 7,500 instead: the discount follows (' + v.amt + ')', v.amt === '1100']);
    await pg[tap]('#saveBundle'); await pg.waitForTimeout(1800);
    const now = async () => { const m = ((await st()).sales || []).filter(s => s.bundle === B); return [m.length, Math.round(m.reduce((a, s) => a + s.disc, 0) * 100) / 100, Math.round(m.reduce((a, s) => a + s.p1amt, 0) * 100) / 100].join(); };
    let n = await now(); t.push([tag + ': saved (' + n + ')', n === '4,1100,7500']);
    await pg.evaluate(() => pull()); await pg.waitForTimeout(400); await edit(); await pg.waitForTimeout(400);
    await put(pg, '#pamt', '8600'); await pg.waitForTimeout(150); await pg[tap]('#saveBundle'); await pg.waitForTimeout(1800);
    n = await now(); t.push([tag + ': full price again: no discount left (' + n + ')', n === '4,0,8600']);
    await pg.evaluate(() => pull()); await pg.waitForTimeout(400);
    // Mixed payments, one currency.
    await pg.evaluate(() => bundleModal()); await pg.waitForTimeout(300);
    await buy(pg, 'sr_en', 1); await buy(pg, 'go_en', 1); await put(pg, '#ptype', 'Mixed'); await pg.waitForTimeout(150);
    for (const i of [0, 1]) await put(pg, `[data-mix="cur"][data-i="${i}"]`, 'INR');
    await put(pg, '[data-mix="amt"][data-i="0"]', '2000'); await put(pg, '[data-mix="amt"][data-i="1"]', '2100'); await pg.evaluate(() => { $('#specBox').open = true; }); await pg.waitForTimeout(200);
    v = await view(pg); if (v.tab) { await pg[tap]('#payDisc'); await pg.waitForTimeout(200); v = await view(pg); }
    t.push([tag + ': two payments, 4,100 of 4,300: discount ' + v.amt, v.box && v.amt === '200' && await fits(pg)]);
    await put(pg, '#ptype', 'Gift'); await pg.waitForTimeout(200); v = await view(pg);
    t.push([tag + ': a gift has no discount', !v.tab && !v.box]);
    await pg.evaluate(() => closeModal());
    // Long numbers.
    await go(pg, 'event', 'rg_vn', 'ev_v'); await pg.evaluate(() => bundleModal()); await pg.waitForTimeout(300);
    await put(pg, '#pcur', 'VND'); await buy(pg, 'sr_en', 5); await buy(pg, 'go_en', 5); await put(pg, '#pamt', '11111111'); await pg.evaluate(() => { $('#specBox').open = true; }); await pg.waitForTimeout(200);
    await pg[tap]('#payDisc'); await pg.waitForTimeout(200); v = await view(pg);
    t.push([tag + ': dong fits (' + v.hint + ')', v.amt === '1388889' && await fits(pg)]);
    await pg.evaluate(() => $('#paySeg').scrollIntoView({ block: 'center' })); await pg.screenshot({ path: shot('dong-' + tag) });
    await pg[tap]('#saveBundle'); await pg.waitForTimeout(1800); await pg.evaluate(() => pull()); await pg.waitForTimeout(400);
    t.push([tag + ': …and in the Sales Log', await pg.evaluate(() => { renderAll(); const e = [...document.querySelectorAll('.log-item.bundle')].find(x => x.querySelector('.badge.disc')); return !!e && e.scrollWidth <= e.clientWidth + 1 && document.documentElement.scrollWidth <= innerWidth + 1; })]);
    await pg.evaluate(() => { const e = document.querySelector('.log-item.bundle'); if (e) e.scrollIntoView({ block: 'center' }); }); await pg.screenshot({ path: shot('donglog-' + tag) });
    await pg.context().close();
  }
  await browser.close();
  t.push(['no page errors ' + errors.join(' | '), !errors.length]);
  let bad = 0; t.forEach(([n, ok]) => { if (!ok) bad++; console.log((ok ? '  ok  ' : '  FAIL ') + n); });
  console.log('browser-b613: ' + (bad ? bad + ' failed' : 'all ' + t.length + ' passed')); process.exit(bad ? 1 : 0);
})().catch(e => { console.error('STOPPED', e); process.exit(1); });
