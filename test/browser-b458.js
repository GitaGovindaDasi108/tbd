/* Optional, needs Playwright + Chromium: node test/browser-b443.js
   b458 (Gita, 17 Dec 21:09 IST): App Developer role, Hide in Reorganize Menu, book order for Universal only, Practice its own menu row. */
const { chromium } = (()=>{ try{ return require('playwright'); }catch(e){
  return require(require('child_process').execSync('npm root -g').toString().trim()+'/playwright'); } })();
const fs = require('fs'), path = require('path'), os = require('os');
const ROOT = path.join(__dirname, '..');
require('child_process').execFileSync(process.execPath, [path.join(ROOT, 'server', 'build.cjs')], { stdio: 'ignore' });
const shot = n => path.join(os.tmpdir(), 'tbs-b458-' + n + '.png');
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
  await O({ action: 'peopleAdd', email: 'uma@example.com', name: 'Uma', role: 'U' });
  await O({ action: 'setPrices', regionId: 'rg_in', prices: { sr_en: { INR: 2150 }, go_en: { INR: 2150 } }, season: SA });
  await O({ action: 'adjustStockBulk', location: 'ev_k', items: [{ bookId: 'sr_en', delta: 13 }, { bookId: 'go_en', delta: 10 }], override: true, season: SA });
  await O({ action: 'createEvent', eventId: 'ev_z', name: 'Zagreb Kirtan', regionId: 'rg_eu', season: SA });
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
    && [...document.querySelectorAll('#modal .m-body, #modal .m-foot, #modal .pp-list, #paySeg button')].every(e => e.scrollWidth <= e.clientWidth + 1));
  const go = (pg, lvl, r, c) => pg.evaluate(([l, r, c]) => { CUR_LEVEL = l; CUR_REGION = r; CUR_LOC = c; renderAll(); }, [lvl, r, c]);
  const st = async () => (await O({ action: 'getState', season: SA })).state;
  const setAmt = (pg, v) => pg.evaluate(v => { const a = $('#pamt'); a.value = v; a.dispatchEvent(new Event('input', { bubbles: true })); }, v);

  const login = async (email, name) => { const s = (await ask({ action: 'signIn', idToken: await token(email, name) })).result.session; return p => ask(Object.assign({ s }, p)); };
  const U = await login('uma@example.com', 'Uma'), R = await login('rita@example.com', 'Rita');
  // The server.
  t.push(['owner is App Developer', (await O({ action: 'me' })).result.appDev === true]);
  t.push(['a Universal is not', (await U({ action: 'me' })).result.appDev === false && (await U({ action: 'me' })).result.universal === true]);
  t.push(['Universal cannot rearrange the menu', !(await U({ action: 'setMenuOrder', order: { sections: ['books'], items: {} } })).ok]);
  t.push(['Universal cannot change wording', !(await U({ action: 'saveLabel', key: 'x', text: 'y' })).ok]);
  t.push(['Universal cannot change Permissions', !(await U({ action: 'permSet', table: {}, people: {} })).ok]);
  t.push(['…but still reads them', (await U({ action: 'permGet' })).ok]);
  t.push(['Universal cannot give App Developer', !(await U({ action: 'peopleAdd', email: 'x@example.com', role: 'AD' })).ok]);
  const uc = (await U({ action: 'peopleList' })).result.choices.map(c => c.role);
  t.push(['…nor is offered it (' + uc.join(',') + ')', !uc.includes('AD') && uc.includes('U')]);
  t.push(['Universal still orders the books', (await U({ action: 'reorderBooks', regionId: 'rg_in', ids: ['go_en', 'sr_en'], season: SA })).ok]);
  t.push(['a Regional Lead cannot', !(await R({ action: 'reorderBooks', regionId: 'rg_in', ids: ['sr_en', 'go_en'], season: SA })).ok]);
  const oc = (await O({ action: 'peopleList' })).result.choices.map(c => c.role);
  t.push(['the owner is offered App Developer', oc[0] === 'AD']);
  t.push(['the owner gives Dev App Developer', (await O({ action: 'peopleAdd', email: 'dev@example.com', name: 'Dev', role: 'AD' })).ok]);
  const D = await login('dev@example.com', 'Dev');
  const dm = (await D({ action: 'me' })).result;
  t.push(['…who is App Developer and Universal', dm.appDev === true && dm.universal === true]);
  t.push(['…and may rearrange the menu, hiding Sub-regions', (await D({ action: 'setMenuOrder', order: { sections: [], items: {}, hidden: ['subregions', 'menuorder'] } })).ok]);
  const mo = (await st()).menuOrder || {};
  t.push(['…kept as hidden (Reorganize Menu itself never hides) (' + JSON.stringify(mo.hidden) + ')', JSON.stringify(mo.hidden) === '["subregions"]']);
  t.push(['Universal cannot remove the App Developer', !(await U({ action: 'peopleRemove', id: (await O({ action: 'peopleList' })).result.people.find(p => p.email === 'dev@example.com').grants[0].id })).ok]);

  // The page.
  const rows = pg => pg.evaluate(() => [...document.querySelectorAll('#sideNav .sn-item')].map(b => snKey(b.outerHTML)));
  for (const w of [390, 1150]) {
    const tag = w + 'px';
    // The owner (App Developer).
    let pg = await open('owner@example.com', 'The Owner', w, '');
    await go(pg, 'region', 'rg_in', 'wh_in'); await pg.waitForTimeout(500);
    let r = await rows(pg);
    t.push([tag + ' owner: App Development is there (Edit Wording, Reorganize Menu, Permissions)', ['editwording', 'menuorder', 'permissions'].every(k => r.includes(k))]);
    t.push([tag + ' owner: Sub-regions is hidden', !r.includes('subregions')]);
    t.push([tag + ' owner: Practice stays in App Development', await pg.evaluate(() => !!document.querySelector('#sideNav .sn-group[data-sec="dev"] .sn-item[href*="practice"], #sideNav .sn-group[data-sec="dev"] a.sn-item'))]);
    t.push([tag + ' owner: the ⇅ to arrange the books', await pg.evaluate(() => !!document.querySelector('.arr-tg'))]);
    await pg.evaluate(() => menuOrderModal()); await pg.waitForTimeout(300);
    const hid = await pg.evaluate(() => [...document.querySelectorAll('#moList .mo-hidsec .mo-row')].map(r => r.dataset.a));
    t.push([tag + ' Reorganize Menu: Hidden for now holds Sub-regions (' + hid.join(',') + ')', hid.join(',') === 'subregions']);
    t.push([tag + ' …Reorganize Menu has no Hide button of its own', await pg.evaluate(() => !document.querySelector('#moList .mo-row[data-a="menuorder"] .mo-hb'))]);
    t.push([tag + ' …the window fits', await fits(pg)]);
    t.push([tag + ' …every row fits, with its button', await pg.evaluate(() => [...document.querySelectorAll('#moList .mo-row')].every(r => r.scrollWidth <= r.clientWidth + 1 && r.querySelector('.mo-hb') ? r.querySelector('.mo-hb').getBoundingClientRect().right <= r.getBoundingClientRect().right + 1 : true))]);
    await pg.screenshot({ path: shot('mo-' + w) });
    // Hide Transfer Log by its button, show Sub-regions again, save.
    await pg.evaluate(() => { document.querySelector('#moList .mo-row[data-a="xferlog"] .mo-hb').click(); document.querySelector('#moList .mo-hidsec .mo-row[data-a="subregions"] .mo-hb').click(); });
    const lab = await pg.evaluate(() => ({ x: document.querySelector('#moList .mo-row[data-a="xferlog"] .mo-hb').textContent, inHid: !!document.querySelector('#moList .mo-hidsec .mo-row[data-a="xferlog"]'),
      sub: document.querySelector('#moList .mo-row[data-a="subregions"]').closest('.mo-sec').dataset.sec }));
    t.push([tag + ' Hide moves Transfer Log under Hidden (button now Show); Show puts Sub-regions back in ' + lab.sub, lab.inHid && lab.x === 'Show' && lab.sub === 'level']);
    await pg.evaluate(() => { const b = document.querySelector('#modal .m-body'); b.scrollTop = b.scrollHeight; });
    await pg.screenshot({ path: shot('mo2-' + w) });
    await pg.evaluate(() => document.getElementById('moSave').click()); await pg.waitForTimeout(1500);
    r = await rows(pg);
    t.push([tag + ' saved: Transfer Log gone from the menu, Sub-regions back', !r.includes('xferlog') && r.includes('subregions')]);
    // Back to the original order keeps what is hidden.
    await pg.evaluate(() => { menuOrderModal(); window.confirm = () => true; document.getElementById('moReset').click(); }); await pg.waitForTimeout(1500);
    t.push([tag + ' original order: Transfer Log still hidden', !(await rows(pg)).includes('xferlog') && JSON.stringify(((await st()).menuOrder || {}).hidden) === '["xferlog"]']);
    // Put things back for the next round.
    await O({ action: 'setMenuOrder', order: { sections: [], items: {}, hidden: ['subregions'] } });
    if (w === 390) { await pg.evaluate(() => snShow(true)); await pg.waitForTimeout(400); await pg.screenshot({ path: shot('menu-owner-' + w) }); }
    await pg.context().close();

    // A Universal (not App Developer).
    pg = await open('uma@example.com', 'Uma', w, '');
    await go(pg, 'region', 'rg_in', 'wh_in'); await pg.waitForTimeout(500);
    r = await rows(pg);
    t.push([tag + ' Universal: no App Development items (' + r.filter(k => ['editwording', 'menuorder', 'permissions', 'fincarry', 'placedates', 'viewas'].includes(k)).join(',') + ')', !['editwording', 'menuorder', 'permissions', 'fincarry', 'placedates', 'viewas'].some(k => r.includes(k))]);
    t.push([tag + ' Universal: no App Development heading', await pg.evaluate(() => !document.querySelector('#sideNav .sn-group[data-sec="dev"]'))]);
    t.push([tag + ' Universal: Practice is its own row', await pg.evaluate(() => { const a = document.querySelector('#sideNav .sn-solo a.sn-item'); return !!a && /Practice/.test(a.textContent) && !a.closest('.sn-group'); })]);
    t.push([tag + ' Universal: People, Book order ⇅ still there', r.includes('people') && await pg.evaluate(() => !!document.querySelector('.arr-tg'))]);
    if (w === 390) { await pg.evaluate(() => snShow(true)); await pg.waitForTimeout(400); }
    t.push([tag + ' Universal: the menu fits', await pg.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1 && [...document.querySelectorAll('#sideNav .sn-item')].every(e => e.scrollWidth <= e.clientWidth + 1))]);
    await pg.screenshot({ path: shot('menu-univ-' + w) });
    await pg.context().close();

    // A Regional Lead: no ordering of the books; their old saved order is not used.
    pg = await open('rita@example.com', 'Rita', w, '');
    await go(pg, 'region', 'rg_in', 'wh_in'); await pg.waitForTimeout(500);
    r = await rows(pg);
    t.push([tag + ' Regional Lead: no ⇅ arrange, no Stock Title Order / Titles & Sections, no Book Order', await pg.evaluate(() => !document.querySelector('.arr-tg')) && !r.includes('stockorder') && !r.includes('bookorder')]);
    t.push([tag + ' Regional Lead: an own order saved earlier is not used', await pg.evaluate(() => { ME.prefs = Object.assign({}, ME.prefs, { bookOrder: ['go_en'], bookOrderPhone: ['go_en'], stockOrder: ['x'] }); return MY_ORDER.get().length === 0 && STOCK_ORDER.get().length === 0; })]);
    t.push([tag + ' Regional Lead: no App Development', !r.some(k => ['editwording', 'menuorder', 'permissions'].includes(k)) && await pg.evaluate(() => !document.querySelector('#sideNav .sn-group[data-sec="dev"]'))]);
    await pg.context().close();
  }
  t.push(['no page errors' + (errors.length ? ': ' + errors.slice(0, 3).join(' | ') : ''), !errors.length]);
  await browser.close();
  let bad = 0; t.forEach(([n, ok]) => { if (!ok) bad++; quiet((ok ? '  ok  ' : '  FAIL ') + n); });
  quiet('browser-b458: ' + (t.length - bad) + '/' + t.length + ' passed'); process.exit(bad ? 1 : 0);
})();
