/* Optional, needs Playwright + Chromium: node test/browser-todoreset572.js
   b572 (Gita, 24 Dec): "Start over from the live app" brings the To Dos and Pending Expenses of live, and Global
   Level's To Do Summary shows your Pending Expenses with their buttons, on live and in practice. */
const { chromium } = (()=>{ try{ return require('playwright'); }catch(e){
  return require(require('child_process').execSync('npm root -g').toString().trim()+'/playwright'); } })();
const fs = require('fs'), path = require('path'), os = require('os');
const ROOT = path.join(__dirname, '..');
require('child_process').execFileSync(process.execPath, [path.join(ROOT, 'server', 'build.cjs')], { stdio: 'ignore' });
const shot = n => path.join(os.tmpdir(), 'tbs-b572-' + n + '.png');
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
    const ctx = await browser.newContext({ viewport: { width, height: width < 600 ? 844 : 900 }, ...(width < 600 ? { isMobile: true, hasTouch: true } : {}) });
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
    && [...document.querySelectorAll('#modal .m-body, #modal .m-foot, #xdBox')].every(e => e.scrollWidth <= e.clientWidth + 1));
  const go = (pg, lvl, r, c) => pg.evaluate(([l, r, c]) => { CUR_LEVEL = l; CUR_REGION = r; CUR_LOC = c; renderAll(); }, [lvl, r, c]);


  const PEX = n => ({ id: 'pe' + n, ts: '2026-12-2' + n + 'T06:00:00Z', location: 'rg_in', category: n % 2 ? 'Shipping' : 'Printing', cur: 'INR', at: [{ loc: 'wh_hq', seasonId: 'HQ' }],
    desc: n % 2 ? 'Shipping: 1200 books from Delhi Warehouse to Mumbai (Book Tour \'27)' : 'Printing: Seasons (English), Sri Radha (English), Govardhana (English), Western (English), Eastern (English) (20829 copies)', notes: n === 2 ? 'The printer sends the bill in January' : '' });
  const setL = (key, value) => O({ action: 'setMyPref', key, value });
  await setL('pendExp', [PEX(1), PEX(2)]); await setL('myTodo', [{ id: 'lt', subj: 'Live to do', desc: '', ts: '' }]);
  const panel = pg => pg.evaluate(() => { const p = document.querySelector('#hqTodoPanel'), vis = e => !!e && e.getClientRects().length > 0;
    return { on: vis(p), lines: [...document.querySelectorAll('#hqPexp .pe-item')].map(e => e.querySelector('.li-book').textContent), head: vis(document.querySelector('#hqPexp .todo-h')),
      count: [...document.querySelectorAll('#hqTodoBody .tt-pexp:not([hidden]) .todo-n')].map(e => e.textContent).join(), mine: (document.querySelector('#hqMine') || {}).innerText || '', none: vis(document.querySelector('#hqTodoBody .htd-none')),
      fit: document.documentElement.scrollWidth <= innerWidth + 1 && [p, ...p.querySelectorAll('.pe-item, .pe-item *')].every(e => e.scrollWidth <= e.clientWidth + 1 || getComputedStyle(e).display === 'inline')
        && [...p.querySelectorAll('.pe-btns .btn')].every(e => { const r = e.getBoundingClientRect(), q = p.getBoundingClientRect(); return r.width > 0 && r.left >= q.left && r.right <= q.right; }) }; });
  const step = async (pg, sel) => { await pg.locator(sel).first().click(); await pg.waitForTimeout(500); };
  await Promise.all([390, 412, 1280].map(async w => {
    const pl = await open('owner@example.com', 'The Owner', w, '');
    await pl.evaluate(() => switchSeason(HQ_ID)); await pl.waitForTimeout(2500);
    let v = await panel(pl);
    t.push([w + 'px live: Pending Expenses at Global Level, newest first (' + v.count + ')', v.on && v.head && v.lines.length === 2 && /^Printing/.test(v.lines[0]) && v.count === '2' && !v.none]);
    t.push([w + 'px live: nothing spills out, every button inside', v.fit]);
    await pl.evaluate(() => document.querySelector('#hqTodoPanel').scrollIntoView()); await pl.screenshot({ path: shot('live-' + w) });
    await step(pl, '#hqPexp [data-act="pexadd"]');
    t.push([w + 'px live: Add cost opens its window', await pl.evaluate(() => !!document.querySelector('#modal #peGo'))]);
    await pl.evaluate(() => closeModal());
    await step(pl, '#hqPexp [data-act="pexedit"]');
    t.push([w + 'px live: Edit opens its window', await pl.evaluate(() => !!document.querySelector('#modal #pedSave'))]);
    await pl.evaluate(() => closeModal());
    const rep = await pl.evaluate(() => { let x = ''; const o = reportDialog; reportDialog = y => { x = y.make(); }; hqTodoReport(); reportDialog = o; return x; });
    t.push([w + 'px live: its WhatsApp report lists them', /\*PENDING EXPENSES\*\n2026-12-22 · Printing.*\n2026-12-21 · Shipping/.test(rep)]);
    await step(pl, '#hqTodoBody [data-act="tdshow"]'); await step(pl, '#hqTodoBody input[data-tdk="pexp"]'); v = await panel(pl);   // b584: the Show list is live
    t.push([w + 'px live: its Show button hides them, and shows them again', v.lines.length === 0 && (await step(pl, '#hqTodoBody input[data-tdk="pexp"]'), (await panel(pl)).lines.length === 2)]);
    await pl.context().close();
  }));
  // Practice, one width at a time (each starts the shared practice copy over).
  for (const w of [390, 412, 1280]) {
    const pg = await open('owner@example.com', 'The Owner', w, '?practice');
    await pg.evaluate(() => switchSeason(HQ_ID)); await pg.waitForTimeout(2000);
    await pg.evaluate(() => pendExpSet([{ id: 'peP', ts: '2026-12-23T00:00:00Z', location: 'rg_in', desc: 'Practice only cost', cur: 'INR' }])); await pg.waitForTimeout(500);
    await pg.evaluate(() => myTodoSet([{ id: 'pt', subj: 'Practice to do', desc: '', ts: '' }])); await pg.waitForTimeout(500);
    let v = await panel(pg);
    t.push([w + 'px practice: one just added is on the page at once', v.lines.join() === 'Practice only cost' && /Practice to do/.test(v.mine)]);
    await pg.evaluate(() => practiceReset()); await pg.waitForTimeout(2500);
    v = await panel(pg);
    t.push([w + 'px practice: after Start over, live\'s Pending Expenses and To Dos, without a reload', v.lines.length === 2 && !v.lines.includes('Practice only cost') && /Live to do/.test(v.mine) && !/Practice to do/.test(v.mine)]);
    t.push([w + 'px practice: nothing spills out', v.fit]);
    t.push([w + 'px practice: the bell has the same two', await pg.evaluate(() => NOTES.items.filter(n => n.kind === 'pexp').map(n => n.id).sort().join()) === 'pe1,pe2']);
    await pg.evaluate(() => document.querySelector('#hqTodoPanel').scrollIntoView()); await pg.screenshot({ path: shot('practice-' + w) });
    await step(pg, '#hqTodoBody [data-act="tdshow"]');
    await pg.locator('#hqTodoBody input[data-tdk="pexp"]').click(); await pg.waitForTimeout(400);
    t.push([w + 'px practice: unticking it under Show hides them', (await panel(pg)).lines.length === 0]);
    await pg.locator('#hqTodoBody input[data-tdk="pexp"]').click(); await pg.waitForTimeout(400); await pg.evaluate(() => { TD_POP = ''; });
    await step(pg, '#hqPexp [data-act="pexdrop"]'); v = await panel(pg);
    t.push([w + 'px practice: ✕ takes one off, page and count', v.lines.length === 1 && v.count === '1']);
    await pg.context().close();
  }
  t.push(['live keeps its own two through all of it', (await O({ action: 'me' })).result.prefs.pendExp.length === 2]);
  t.push(['no errors in the page (' + errors.join(' | ') + ')', !errors.length]);
  await browser.close();
  t.forEach(([n, ok]) => console.log((ok ? 'PASS ' : 'FAIL ') + n));
  const bad = t.filter(x => !x[1]).length;
  console.log(bad ? bad + ' failed' : 'All clear.');
  console.log('screenshots: ' + shot('*'));
  process.exitCode = bad ? 1 : 0;
})().catch(e => { console.error(e); process.exit(1); });
