/* Optional, needs Playwright + Chromium: node test/browser-qrseason579.js
   b579 (Gita, 25 Dec): a payment QR saved for one region can be reused for the whole season; it then shows once
   everywhere, the region's own pages included. */
const { chromium } = (()=>{ try{ return require('playwright'); }catch(e){
  return require(require('child_process').execSync('npm root -g').toString().trim()+'/playwright'); } })();
const fs = require('fs'), path = require('path'), os = require('os');
const ROOT = path.join(__dirname, '..');
require('child_process').execFileSync(process.execPath, [path.join(ROOT, 'server', 'build.cjs')], { stdio: 'ignore' });
const shot = n => path.join(os.tmpdir(), 'tbs-b579-' + n + '.png');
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
    await O({ action: 'createRegion', regionId: 'rg_new', whLoc: 'wh_new', name: 'Navadvipa', currencies: 'INR', season: SA });
    for (const w of [390, 412, 1150]) {
      const label = 'UPI ' + w, src = img + '#' + w;
      await O({ action: 'qrSave', season: SA, scope: 'rg_in', rows: [{ label, caption: 'pay@upi', src }] });
      let pg = await open('owner@example.com', 'The Owner', w);
      const names = p => p.evaluate(() => [...document.querySelectorAll('#modal .qr-name')].map(e => e.textContent));
      await go(pg, 'region', 'rg_in', 'wh_in');
      await pg.click('#invHeading .qr-btn'); await pg.waitForTimeout(300);
      await pg.click('#modal [data-act="qredit"]'); await pg.waitForTimeout(400);
      await pg.click('#qrPlaceC .pp-in'); await pg.fill('#qrPlaceC .pp-in', 'Kartika'); await pg.waitForTimeout(300);
      await pg.locator('#qrPlaceC .pp-row', { hasText: 'whole season' }).first().click(); await pg.waitForTimeout(500);
      await pg.click('#qrPick .pp-in'); await pg.waitForTimeout(300);
      const opts = await pg.evaluate(() => [...document.querySelectorAll('#qrPick .pp-row')].map(e => e.textContent));
      t.push([w + 'px: the whole season offers the code saved for one region (' + opts.join(' | ') + ')', opts.includes(label + ' · Vrindavana')]);
      await pg.screenshot({ path: shot('season-list-' + w) });
      await pg.locator('#qrPick .pp-row', { hasText: label }).click(); await pg.waitForTimeout(400);
      const a = await pg.evaluate(() => ({ n: document.querySelectorAll('#modal .qr-edit').length, last: [...document.querySelectorAll('#modal .qr-label')].pop().value, cap: [...document.querySelectorAll('#modal .qr-cap')].pop().value, box: document.querySelector('#qrPick .pp-in').value, off: document.querySelector('#qrPickF').hidden }));
      t.push([w + 'px: picked, it joins the list with its label and caption, and is no longer offered (' + JSON.stringify(a) + ')', a.last === label && a.cap === 'pay@upi' && a.box === '' && a.off]);
      t.push([w + 'px: Manage payment codes fits', await fits(pg)]);
      const hit = await pg.evaluate(() => { const b = $('#qrSave').getBoundingClientRect(), e = document.elementFromPoint(b.x + b.width / 2, b.y + b.height / 2); return !!e && e.id === 'qrSave'; });
      t.push([w + 'px: Save shows and can be pressed', hit]);
      await pg.screenshot({ path: shot('season-picked-' + w) });
      await pg.click('#qrSave'); await pg.waitForTimeout(1500);
      for (const [l, r, c] of [['region', 'rg_in', 'wh_in'], ['event', 'rg_in', 'ev_k'], ['region', 'rg_new', 'wh_new']]) {
        await pg.evaluate(async () => { closeModal(); await pull(); }); await go(pg, l, r, c);
        await pg.click('#invHeading .qr-btn'); await pg.waitForTimeout(300);
        const got = await names(pg);
        t.push([w + 'px: ' + l + ' ' + c + ' shows it once (' + got.join(' | ') + ')', got.filter(x => x === label).length === 1 && await fits(pg)]);
      }
      const kept = (await O({ action: 'qrList', season: SA })).result.filter(q => q.label === label);
      t.push([w + 'px: the region keeps its own copy', kept.length === 2 && kept[0].id !== kept[1].id]);
    }
  } finally { await browser.close(); }
  t.forEach(([n, ok]) => console.log((ok ? 'PASS ' : 'FAIL ') + n));
  if (errors.length) console.log('PAGE ERRORS:\n' + errors.join('\n'));
  const bad = t.filter(x => !x[1]).length + errors.length;
  console.log(bad ? bad + ' problem(s).' : 'All clear.');
  process.exitCode = bad ? 1 : 0;
})().catch(e => { console.error(e); process.exit(1); });
