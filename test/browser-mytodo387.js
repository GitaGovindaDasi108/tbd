/* Optional, needs Playwright + Chromium: node test/browser-mytodo387.js
   b387 (Gita, 11 Dec): her own To Dos on the To Do list: a subject line that
   opens to its description. */
const { chromium } = (()=>{ try{ return require('playwright'); }catch(e){
  return require(require('child_process').execSync('npm root -g').toString().trim()+'/playwright'); } })();
const fs = require('fs'), path = require('path'), os = require('os');
const ROOT = path.join(__dirname, '..');
require('child_process').execFileSync(process.execPath, [path.join(ROOT, 'server', 'build.cjs')], { stdio: 'ignore' });
const shot = n => path.join(os.tmpdir(), 'tbs-b387-' + n + '.png');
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
  const mine = async () => { const r = await O({ action: 'getState', season: SA }); return r; };
  for (const w of [390, 1150]) {
    const pg = await open('owner@example.com', 'The Owner', w, '?practice');
    await go(pg, 'event', 'rg_in', 'ev_k'); await pg.waitForTimeout(400);
    const btn = await pg.evaluate(() => { const b = $('#todoAdd'); return !!b && !b.hidden && $('#todoPanel').style.display !== 'none'; });
    t.push([w + 'px the To Do panel offers ＋ To Do even with nothing waiting', btn]);
    t.push([w + 'px "Add a To Do" is in the menu', await pg.evaluate(() => !!document.querySelector('[data-act="mytodoadd"]'))]);
    await pg.evaluate(() => $('#todoAdd').click()); await pg.waitForTimeout(300);
    t.push([w + 'px the Add a To Do pop-up fits', await fits(pg)]);
    await pg.screenshot({ path: shot('add-' + w) });
    await pg.evaluate(() => { $('#mtSubj').value = 'Fix the Croatia prices'; $('#mtDesc').value = 'Sri Radha should be €30.\nCheck with Rita first.'; $('#mtSave').click(); });
    await pg.waitForTimeout(1200);
    const row = await pg.evaluate(() => ({ subj: ($('#mineList .mt-subj')||{}).textContent || '', desc: !!$('#mineList .mt-desc') }));
    t.push([w + 'px the subject line shows on the To Do, description closed (' + row.subj.trim() + ')', /Fix the Croatia prices/.test(row.subj) && !row.desc]);
    await pg.evaluate(() => $('#mineList .mt-subj').click()); await pg.waitForTimeout(300);
    const d = await pg.evaluate(() => ($('#mineList .mt-desc')||{}).textContent || '');
    t.push([w + 'px ▸ opens it to the description', /€30\.\nCheck with Rita/.test(d)]);
    const ok = await pg.evaluate(() => { const p = $('#todoPanel'); return p.scrollWidth <= p.clientWidth + 1 && document.documentElement.scrollWidth <= innerWidth + 1; });
    t.push([w + 'px nothing overflows', ok]);
    await pg.screenshot({ path: shot('list-' + w), fullPage: false });
    await pg.evaluate(() => $('#todoPanel').scrollIntoView()); await pg.screenshot({ path: shot('panel-' + w) });
    // Kept with the login: another page and a fresh load still show it.
    await go(pg, 'season', '', ''); await pg.waitForTimeout(400);
    t.push([w + 'px it shows on the season page too', await pg.evaluate(() => /Fix the Croatia/.test(($('#mineList')||{}).textContent || ''))]);
    // Edit.
    await pg.evaluate(() => document.querySelector('#mineList [data-act="mytodoedit"]').click()); await pg.waitForTimeout(300);
    await pg.evaluate(() => { $('#mtSubj').value = 'Fix the Croatia and Italy prices'; $('#mtSave').click(); }); await pg.waitForTimeout(1200);
    t.push([w + 'px Edit changes the subject line', await pg.evaluate(() => /Croatia and Italy/.test(($('#mineList')||{}).textContent || ''))]);
    // Report.
    const rep = await pg.evaluate(() => { let out = ''; const rd = window.reportDialog; window.reportDialog = o => { out = o.make(); }; todoReport(); window.reportDialog = rd; return out; });
    t.push([w + 'px the To Do 📋 report lists it with its description', /MY TO DOS/.test(rep) && /Croatia and Italy prices/.test(rep) && /€30/.test(rep)]);
    // Another device: a fresh page.
    const pg2 = await open('owner@example.com', 'The Owner', w, '?practice');
    await go(pg2, 'event', 'rg_in', 'ev_k'); await pg2.waitForTimeout(400);
    t.push([w + 'px kept with the login: a fresh page shows it', await pg2.evaluate(() => /Croatia and Italy/.test(($('#mineList')||{}).textContent || ''))]);
    await pg2.context().close();
    // Rita does not see the owner's.
    const rita = await open('rita@example.com', 'Rita', w, '?practice');
    await go(rita, 'region', 'rg_in', 'wh_in'); await rita.waitForTimeout(400);
    t.push([w + 'px only you see your own: Rita does not', !(await rita.evaluate(() => /Croatia/.test(($('#mineList')||{}).textContent || '')))]);
    await rita.context().close();
    // Done.
    await go(pg, 'event', 'rg_in', 'ev_k');
    await pg.evaluate(() => document.querySelector('#mineList [data-act="mytododone"]').click()); await pg.waitForTimeout(400);
    await pg.evaluate(() => document.querySelector('.sure-ov [data-sure="1"]').click());
    await pg.waitForTimeout(1200);
    t.push([w + 'px ✓ Done takes it off', await pg.evaluate(() => $('#minePanel').style.display === 'none' && !(ME.prefs.myTodo || []).length)]);
    await pg.context().close();
  }
  const lv = await open('owner@example.com', 'The Owner', 1150, '');
  await go(lv, 'event', 'rg_in', 'ev_k'); await lv.waitForTimeout(400);
  const lvx = await lv.evaluate(() => ({ add: !!$('#todoAdd') && !$('#todoAdd').hidden, menu: [...document.querySelectorAll('[data-act="mytodoadd"]:not(#todoAdd)')].map(e => e.id || e.outerHTML.slice(0, 80)) }));
  // b484 (Gita, 19 Dec): My To Dos is live now, so the live app offers it too.
  t.push(['live: ＋ To Do and its menu item are there (b484) (' + JSON.stringify(lvx) + ')', lvx.add && lvx.menu.length > 0]);
  t.push(['no errors in the page (' + errors.join(' | ') + ')', !errors.length]);
  await browser.close();
  t.forEach(([n, ok]) => console.log((ok ? 'PASS ' : 'FAIL ') + n));
  const bad = t.filter(x => !x[1]).length;
  console.log(bad ? bad + ' failed' : 'All clear.');
  console.log('screenshots: ' + shot('*'));
  process.exitCode = bad ? 1 : 0;
})().catch(e => { console.error(e); process.exit(1); });
