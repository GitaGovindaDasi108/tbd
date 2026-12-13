/* Optional, needs Playwright + Chromium: node test/browser-season386.js
   b417 (Gita, 13 Dec): View as picks its role and place from searchable drop-downs with the season › region › event hierarchy. */
const { chromium } = (()=>{ try{ return require('playwright'); }catch(e){
  return require(require('child_process').execSync('npm root -g').toString().trim()+'/playwright'); } })();
const fs = require('fs'), path = require('path'), os = require('os');
const ROOT = path.join(__dirname, '..');
require('child_process').execFileSync(process.execPath, [path.join(ROOT, 'server', 'build.cjs')], { stdio: 'ignore' });
const shot = n => path.join(os.tmpdir(), 'tbs-b417-' + n + '.png');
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
  await O({ action: 'peopleAdd', email: 'rita@example.com', name: 'Rita', role: 'RL', placeId: 'rg_in' });
  await O({ action: 'peopleAdd', email: 'sam@example.com', name: 'Sam', role: 'S', placeId: 'ev_k' });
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
  await O({ action: 'saveSeason', name: 'Gaura Purnima' });
  const st0 = (await O({ action: 'getState' })).state;
  const fits = pg => pg.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1
    && [...document.querySelectorAll('#modal .m-body, #modal .m-foot, #modal .pp-list')].every(e => e.scrollWidth <= e.clientWidth + 1));
  for (const w of [390, 1150]) {
    const tag = w + 'px';
    const pg = await open('owner@example.com', 'The Owner', w, '?practice');
    await pg.evaluate(() => viewAsModal()); await pg.waitForTimeout(1500);
    t.push([tag + ': no plain <select> left', await pg.evaluate(() => !$('#vaRole') && !$('#vaPlace') && !!$('#vaRoleC .pp-in'))]);
    // Pick the Event Lead / Seller role by typing.
    const roles = await pg.evaluate(() => VA.D.roles.map(r => r.name + ':' + r.kind));
    const evRole = await pg.evaluate(() => (VA.D.roles.find(r => r.kind === 'event') || {}).name);
    await pg.click('#vaRoleC .pp-in'); await pg.keyboard.type(evRole.slice(0, 5)); await pg.waitForTimeout(200);
    const rr = await pg.evaluate(() => [...document.querySelectorAll('#vaRoleC .pp-row')].map(r => r.textContent));
    t.push([tag + ': typing narrows the roles (' + rr.join(', ') + ')', rr.length >= 1 && rr.length < roles.length]);
    await pg.evaluate(n => { [...document.querySelectorAll('#vaRoleC .pp-row')].find(r => r.textContent === n).click(); }, evRole); await pg.waitForTimeout(400);
    await pg.click('#vaPlaceC .pp-in'); await pg.waitForTimeout(200);
    const rows = await pg.evaluate(() => [...document.querySelectorAll('#vaPlaceC .pp-row')].map(r => r.className.replace('pp-row', '').trim() + '|' + r.textContent));
    t.push([tag + ': place list is season › region › event (' + rows.join(' / ') + ')',
      rows.some(r => /pp-season pp-off\|Kartika/.test(r)) && rows.some(r => /pp-region pp-off\|Vrindavana/.test(r)) && rows.some(r => /^pp-event( on)?\|Kirtan Mela/.test(r))]);
    t.push([tag + ': a region with no events is left out for an event role', !rows.some(r => /Croatia/.test(r))]);
    t.push([tag + ': the list fits', await fits(pg)]);
    await pg.screenshot({ path: shot('open-' + w) });
    // Tapping a heading does nothing; typing a region keeps its events.
    await pg.evaluate(() => [...document.querySelectorAll('#vaPlaceC .pp-row')].find(r => r.textContent === 'Vrindavana').click());
    t.push([tag + ': a heading cannot be picked', await pg.evaluate(() => VA.placeId === 'ev_k' && !$('#vaPlaceC .pp-list').hidden)]);
    await pg.fill('#vaPlaceC .pp-in', 'vrind'); await pg.waitForTimeout(200);
    const r2 = await pg.evaluate(() => [...document.querySelectorAll('#vaPlaceC .pp-row')].map(r => r.textContent));
    t.push([tag + ': typing "vrind" keeps its events (' + r2.join(', ') + ')', r2.includes('Kirtan Mela') && r2.includes('Kartika')]);
    await pg.keyboard.press('Enter'); await pg.waitForTimeout(200);
    t.push([tag + ': Enter picks the event, shown with its path', await pg.evaluate(() => VA.placeId === 'ev_k' && /Kirtan Mela · Vrindavana · Kartika/.test($('#vaPlaceC .pp-in').value))]);
    // A region role lists regions under seasons, in both seasons.
    const regRole = await pg.evaluate(() => (VA.D.roles.find(r => r.kind === 'region') || {}).name);
    await pg.click('#vaRoleC .pp-in'); await pg.evaluate(n => { [...document.querySelectorAll('#vaRoleC .pp-row')].find(r => r.textContent === n).click(); }, regRole); await pg.waitForTimeout(400);
    await pg.click('#vaPlaceC .pp-in'); await pg.waitForTimeout(200);
    const r3 = await pg.evaluate(() => [...document.querySelectorAll('#vaPlaceC .pp-row')].map(r => r.className.replace('pp-row', '').trim() + '|' + r.textContent));
    t.push([tag + ': region role: regions under their season (' + r3.join(' / ') + ')', r3.some(r => /^pp-region\|Croatia/.test(r)) && r3.some(r => /pp-season pp-off\|Kartika/.test(r)) && !r3.some(r => /Kirtan/.test(r))]);
    t.push([tag + ': …it fits', await fits(pg)]);
    await pg.screenshot({ path: shot('region-' + w) });
    await pg.context().close();
  }
  await browser.close();
  let bad = 0; t.forEach(([n, ok]) => { if (!ok) bad++; console.log((ok ? 'PASS ' : 'FAIL ') + n); });
  if (errors.length) { bad++; console.log('FAIL errors: ' + errors.slice(0, 3).join(' | ')); }
  console.log(bad ? bad + ' failed' : 'All clear.');
  process.exit(bad ? 1 : 0);
})();
