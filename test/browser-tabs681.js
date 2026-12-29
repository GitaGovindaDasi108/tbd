/* Needs Playwright + Chromium: node test/browser-tabs681.js [iPhone|Android|desktop] [training|practice]
   (each part on its own, so they can run side by side)
   b681: in Practice and Training every tab keeps its own view (View as, a recording), also after a refresh.
   PAGE=/path/to/another/index.html runs it on another build of the page. */
const { chromium, devices } = (()=>{ try{ return require('playwright'); }catch(e){
  return require(require('child_process').execSync('npm root -g').toString().trim()+'/playwright'); } })();
const fs = require('fs'), path = require('path'), os = require('os');
const ROOT = path.join(__dirname, '..');
require('child_process').execFileSync(process.execPath, [path.join(ROOT, 'server', 'build.cjs')], { stdio: 'ignore' });
const shot = n => path.join(os.tmpdir(), 'tbs-b681-' + n + '.png');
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
  const ask = async p => JSON.parse(await prac.request({ postData: { contents: JSON.stringify(p) } }));
  const owner = (await ask({ action: 'signIn', idToken: await token('owner@example.com', 'The Owner') })).result.session;
  const O = p => ask(Object.assign({ s: owner }, p));
  await O({ action: 'saveSeason', name: 'Kartika' });
  const SA = (await O({ action: 'getState' })).state.activeSeason;
  await O({ action: 'createRegion', regionId: 'rg_in', whLoc: 'wh_in', name: 'Vrindavana', currencies: 'INR,USD', season: SA });
  await O({ action: 'createEvent', eventId: 'ev_k', name: 'Kirtan Mela', regionId: 'rg_in', season: SA });
  await O({ action: 'createRegion', regionId: 'rg_eu', whLoc: 'wh_eu', name: 'Croatia', currencies: 'EUR,USD', season: SA });
  const t = [], errors = [], sent = [];
  const ck = (n, ok) => { t.push([n, !!ok]); console.log((ok ? 'PASS ' : 'FAIL ') + n); };
  const browser = await chromium.launch();
  const DEV = { iPhone: devices['iPhone 13'], Android: devices['Pixel 7'], desktop: { viewport: { width: 1400, height: 900 } } };
  let OFF = null;   // a page with no signal
  async function person(email, name, dev) {
    const o = Object.assign({}, dev); delete o.defaultBrowserType;
    const ctx = await browser.newContext(o);
    await ctx.addInitScript(tok => { try { ['', 'practice:'].forEach(k => ['', '_pr'].forEach(x => localStorage.setItem(k + 'tbs_a2hs' + x, 'later'))); } catch (e) {} window.__TOKEN = tok; }, await token(email, name));
    ctx.on('page', p => { p._loads = 0; p.on('load', () => { p._loads++; }); p.on('pageerror', e => errors.push(email + ': ' + e.message)); p.on('dialog', d => d.accept().catch(() => {})); });
    await ctx.route('**/*', async route => {
      const req = route.request(), url = req.url();
      const srv = url.startsWith(PRAC) ? prac : url.startsWith(API) ? live : null;
      if (srv) {
        if (OFF && req.frame().page() === OFF) return route.abort();
        try { sent.push(JSON.parse(req.postData() || '{}')); } catch (e) {}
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
          body: `window.TBS_CONFIG = { APPS_SCRIPT_URL: '${API}', GOOGLE_CLIENT_ID: 'client-123', POLL_SECONDS: 1, LIVE_URL: '', PRACTICE_URL: '${PRAC}' };` });
        const f = rel === 'index.html' && process.env.PAGE ? process.env.PAGE : path.join(ROOT, rel);
        if (fs.existsSync(f) && fs.statSync(f).isFile())
          return route.fulfill({ status: 200, body: fs.readFileSync(f), contentType: f.endsWith('.html') ? 'text/html' : 'text/javascript' });
        return route.fulfill({ status: 404, body: '' });
      }
      return route.fulfill({ status: 204, body: '' });
    });
    return ctx;
  }
  async function tab(ctx, q, signIn) {
    const page = await ctx.newPage();
    await page.goto('http://app.test/index.html' + q); await page.waitForTimeout(1500);
    if (signIn) { await page.click('#fakeGsi'); await page.waitForTimeout(2000); }
    return page;
  }
  // View as, through its own window: the role and place typed and picked, then View.
  async function viewAs(pg, role, place) {
    await pg.evaluate(() => viewAsModal()); await pg.waitForSelector('#vaRoleC .pp-in');
    const pick = async (box, name) => { await pg.click(box + ' .pp-in'); await pg.waitForTimeout(150);
      await pg.evaluate(([b, n]) => [...document.querySelectorAll(b + ' .pp-row')].find(r => r.textContent === n).click(), [box, name]); await pg.waitForTimeout(400); };
    await pick('#vaRoleC', role); await pick('#vaPlaceC', place);
    await Promise.all([pg.waitForNavigation(), pg.click('#vaGo')]); await pg.waitForTimeout(1800);
  }
  const seen = pg => pg.evaluate(() => ({ bar: ($('#viewAsBar') || {}).textContent || '', as: (VIEW_AS.get() || {}).label || '',
    role: ((ME && ME.grants) || []).map(g => g.role).join(), at: CUR_LEVEL + ':' + CUR_REGION, g: ((actingGrant() || {}).role) || '',
    menu: [...document.querySelectorAll('[data-act]')].map(b => b.dataset.act).filter(a => ['addstock', 'transfer', 'sale', 'sell'].includes(a)).join() }));
  const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  const fits = pg => pg.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1);
  for (const dn of process.argv[2] ? [process.argv[2]] : Object.keys(DEV)) for (const q of ['?practice&training', '?practice'].filter(x => !process.argv[3] || (process.argv[3] === 'training') === x.includes('training'))) {
    const T = dn + ' ' + (q.includes('training') ? 'Training' : 'Practice') + ': ';
    const ctx = await person('owner@example.com', 'The Owner', DEV[dn]);
    const inv = await tab(ctx, q, true); await viewAs(inv, 'Regional Inventory Lead', 'Vrindavana');
    const a0 = await seen(inv);
    ck(T + 'the first tab is Regional Inventory (' + a0.as + ', ' + a0.role + ')', a0.role === 'RI' && /Regional Inventory/.test(a0.bar));
    const n0 = inv._loads;
    const sel = await tab(ctx, q); await viewAs(sel, 'Regional Seller', 'Vrindavana'); await sel.waitForTimeout(2500);
    const b0 = await seen(sel);
    ck(T + 'the second is Regional Seller (' + b0.as + ', ' + b0.role + ')', b0.role === 'RS' && /Regional Seller/.test(b0.bar));
    ck(T + 'the first did not refresh, and is as it was', inv._loads === n0 && same(await seen(inv), a0));
    await inv.reload(); await inv.waitForTimeout(2500); ck(T + 'the first refreshed: still Regional Inventory', same(await seen(inv), a0));
    await sel.reload(); await sel.waitForTimeout(2500); ck(T + 'the second refreshed: still Regional Seller', same(await seen(sel), b0));
    ck(T + 'nothing too wide', await fits(inv) && await fits(sel));
    await inv.screenshot({ path: shot(dn + '-inv') }); await sel.screenshot({ path: shot(dn + '-sel') });
    // A save left waiting in the first tab is sent as Regional Inventory, whichever tab sends it.
    OFF = inv;
    await inv.evaluate(() => { commit({ action: 'opStatus', checkOp: 'x681' }, () => {}, ''); }); await inv.waitForTimeout(500);
    const kept = await inv.evaluate(() => outboxLoad().concat(PENDING.map(x => x.payload)).find(p => p.checkOp === 'x681') || null);
    ck(T + 'a waiting save keeps the view it was made in', kept && kept.va && kept.va.role === 'RI');
    await sel.evaluate(p => post(p).catch(() => {}), kept); await sel.waitForTimeout(300);
    const w = sent.filter(p => p.checkOp === 'x681').pop();
    ck(T + 'sent from the second tab it is still Regional Inventory\u2019s', w && w.va && w.va.role === 'RI');
    await inv.evaluate(() => { outboxSave([]); PENDING.length = 0; pendingSave(); }); OFF = null; await inv.waitForTimeout(1500);
    await inv.evaluate(() => { outboxSave([]); PENDING.length = 0; pendingSave(); });
    // A recording keeps its view when another tab changes its own; two recordings have a window each.
    const rec = async pg => { const pop = ctx.waitForEvent('page', { timeout: 4000 }).catch(() => null);
      await pg.click('#viewAsBar [data-act="recstart"]'); const p = await pop; await (p || pg).waitForTimeout(3000); return p || pg; };
    const r1 = await rec(inv), r1a = await seen(r1), l1 = r1._loads;
    ck(T + 'the recording is Regional Inventory', r1a.role === 'RI' && await r1.evaluate(() => RECORDING.get()));
    const other = await tab(ctx, q); await viewAs(other, 'Regional Seller', 'Croatia'); await other.waitForTimeout(2500);
    ck(T + 'another tab\u2019s View as leaves the recording alone', r1._loads === l1 && same(await seen(r1), r1a));
    if (r1 !== inv) {
      const r2 = await rec(other);
      ck(T + 'a second recording has its own window', r2 !== r1 && r2 !== other && !r1.isClosed() && (await seen(r2)).role === 'RS' && same(await seen(r1), r1a));
      await r2.evaluate(() => youModal()); await Promise.all([r2.waitForEvent('close'), r2.click('#modal [data-act="recstop"]').catch(() => {})]);
      ck(T + 'Stop recording closes that window only', r2.isClosed() && !r1.isClosed());
    }
    ck(T + 'and after a refresh', (await r1.reload(), await r1.waitForTimeout(2500), same(await seen(r1), r1a)));
    // Stop viewing ends it in that tab only.
    await Promise.all([other.waitForNavigation(), other.click('#viewAsBar [data-act="viewstop"]')]); await other.waitForTimeout(2000);
    ck(T + 'Stop viewing: that tab only', !(await seen(other)).as && same(await seen(r1), r1a) && same(await seen(sel), b0));
    await ctx.close();
  }
  await browser.close();
  let bad = 0; t.forEach(([n, ok]) => { if (!ok) bad++; });
  if (errors.length) { bad++; console.log('FAIL errors: ' + errors.slice(0, 3).join(' | ')); }
  console.log(bad ? bad + ' failed' : 'All clear.');
  process.exit(bad ? 1 : 0);
})().catch(e => { console.log('STOPPED ' + e.stack); process.exit(1); });
