/* Optional, needs Playwright + Chromium: node test/browser-b354.js
   b354 (Gita, 6 Dec): the "All Sales" role sees every sales level, Global Level
   to events, but has no Finance portal and none of Universal's own setup. */
const { chromium } = (()=>{ try{ return require('playwright'); }catch(e){
  return require(require('child_process').execSync('npm root -g').toString().trim()+'/playwright'); } })();
const fs = require('fs'), path = require('path'), os = require('os');
const ROOT = path.join(__dirname, '..');
require('child_process').execFileSync(process.execPath, [path.join(ROOT, 'server', 'build.cjs')], { stdio: 'ignore' });
const shot = n => path.join(os.tmpdir(), 'tbs-b354-' + n + '.png');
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
  await O({ action: 'peopleAdd', email: 'rita@example.com', name: 'Rita', role: 'RL', placeId: 'rg_in' });
  await O({ action: 'peopleAdd', email: 'ana@example.com', name: 'Ana', role: 'AS', placeId: '' });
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
    && [...document.querySelectorAll('#modal .m-body')].every(e => e.scrollWidth <= e.clientWidth + 1));
  const menu = pg => pg.evaluate(() => [...document.querySelectorAll('#sideNav [data-act]')].map(b => b.dataset.act));
  try {
    for (const w of [390, 1150]) {
      let pg = await open('ana@example.com', 'Ana', w);
      const st = await pg.evaluate(() => ({ ok: !!STATE, all: !!(STATE && STATE.allSales), admin: isAdmin(), univ: isUniv(), fin: financeMe() }));
      t.push([w + 'px: Ana (All Sales) gets the whole sales app, not Universal, no Finance', st.ok && st.all && st.admin && !st.univ && st.fin === '']);
      const acts = await menu(pg);
      t.push([w + 'px: …menu has stock, transfer, Track Cash, Add an Expense', ['addstock', 'xfer', 'cash', 'expenses'].every(a => acts.includes(a))]);
      const banned = ['finoverview', 'finexpenses', 'finreimb', 'editwording', 'permissions', 'menuorder', 'sections', 'sharelinks', 'people', 'fincarry', 'placedates'].filter(a => acts.includes(a));
      t.push([w + 'px: …but no Finance, Edit Wording, Permissions, Reorganize Menu, Sales Links, People (' + banned.join(',') + ')', !banned.length]);
      t.push([w + 'px: …no Finance Portal button on the top bar', await pg.evaluate(() => { const b = document.getElementById('portalBtn'); return !b || b.style.display === 'none'; })]);
      t.push([w + 'px: …the page fits', await fits(pg)]);
      await pg.screenshot({ path: shot('ana-region-' + w) });
      // Global Level
      await pg.evaluate(() => goSeason ? goSeason('HQ') : null).catch(() => {});
      await pg.evaluate(async () => { const r = await post({ action: 'setSeason', seasonId: 'HQ' }); window.__hq = !!(r && r.state); });
      t.push([w + 'px: …Global Level opens for her', await pg.evaluate(() => window.__hq)]);
      await pg.context().close();
      // Universal: the Permissions column and the People choice.
      pg = await open('owner@example.com', 'The Owner', w);
      await pg.evaluate(() => permissionsModal()); await pg.waitForTimeout(1200);
      t.push([w + 'px: Permissions has an AS (All Sales) column', await pg.evaluate(() => [...document.querySelectorAll('#modal .pm-table th')].some(th => th.textContent === 'AS' && th.title === 'All Sales'))]);
      t.push([w + 'px: …the Permissions window fits', await fits(pg)]);
      await pg.screenshot({ path: shot('perm-' + w) });
      await pg.evaluate(() => closeModal());
      await pg.evaluate(() => peopleModal()); await pg.waitForTimeout(1200);
      t.push([w + 'px: People lists Ana as All Sales, and offers the role', await pg.evaluate(() => /All Sales/.test($('#modal .m-body').textContent) && [...document.querySelectorAll('#modal option')].some(o => /All Sales/.test(o.textContent)))]);
      t.push([w + 'px: …the People window fits', await fits(pg)]);
      await pg.screenshot({ path: shot('people-' + w) });
      await pg.context().close();
    }
  } finally { await browser.close(); }
  t.forEach(([n, ok]) => console.log((ok ? 'PASS ' : 'FAIL ') + n));
  if (errors.length) console.log('PAGE ERRORS:\n' + errors.join('\n'));
  const bad = t.filter(x => !x[1]).length + errors.length;
  console.log(bad ? bad + ' problem(s).' : 'All clear.');
  process.exitCode = bad ? 1 : 0;
})().catch(e => { console.error(e); process.exit(1); });
