/* Optional, needs Playwright + Chromium: node test/browser-b436.js
   b436 (Gita, 17 Dec 12:08–12:11 IST): Net first in the Finance Overview, on a line of its own, everything in it on one line (practice); the ☰ closes the open menu (practice); month headings in Finance › Expenses (practice); the fade starts past the names; a moved share's Original is its own, not the whole bill. */
const { chromium } = (()=>{ try{ return require('playwright'); }catch(e){
  return require(require('child_process').execSync('npm root -g').toString().trim()+'/playwright'); } })();
const fs = require('fs'), path = require('path'), os = require('os');
const ROOT = path.join(__dirname, '..');
require('child_process').execFileSync(process.execPath, [path.join(ROOT, 'server', 'build.cjs')], { stdio: 'ignore' });
const shot = n => path.join(os.tmpdir(), 'tbs-b436-' + n + '.png');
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
  let first = true;
  await O({ action: 'adjustStockBulk', location: 'ev_k', items: [{ bookId: 'go_en', delta: 50 }], override: true, season: SA });
  for (let i = 0; i < 6; i++) await O({ action: 'sell', saleId: 'N' + i, location: 'ev_k', bookId: i % 2 ? 'sr_en' : 'go_en', legs: [{ type: 'Cash', cur: 'INR', amt: 2150000 }], season: SA });
  // A printing bill of ₹903,054 on 40 books, then 4 of them sent to the event.
  await O({ action: 'adjustStockBulk', location: 'wh_in', items: [{ bookId: 'sr_ru', delta: 40 }], override: true, season: SA, movePrefix: 'Mprint9' });
  const pr = await O({ action: 'expSave', id: 'Xprint9', kind: 'record', location: 'rg_in', date: '2026-11-01', desc: 'Printing', cur: 'INR', amt: 903054,
    category: 'Other', receipts: [], payTo: {}, forEmail: '*general', by: 'The Owner', bookLink: { k: 'print', src: 'm:Mprint9', shares: {} } });
  await O({ action: 'transferMulti', moves: [{ from: 'wh_in', to: 'ev_k', bookId: 'sr_ru', qty: 4 }], season: SA });
  t.push(['(the printing bill is saved: ' + (pr.ok ? 'ok' : pr.error) + ')', pr.ok]);
  await O({ action: 'expSave', id: 'Xtent9', kind: 'record', location: 'ev_k', date: '2026-12-05', desc: 'Tent', cur: 'INR', amt: 1200,
    category: 'Other', receipts: [], payTo: {}, forEmail: '*general', by: 'The Owner' });
  for (const w of [390, 1150]) {
    const tag = w + 'px';
    const pg = await open('owner@example.com', 'The Owner', w, '?practice');
    // The ☰ closes the open menu.
    await go(pg, 'event', 'rg_in', 'ev_k'); await pg.waitForTimeout(300);
    const isOpen = () => pg.evaluate(() => document.body.classList.contains('sn-open'));
    if (w === 390) {
      await pg.click('#snFab'); await pg.waitForTimeout(400);
      const o1 = await isOpen();
      await pg.click('#sideNav .sn-top'); await pg.waitForTimeout(400);
      t.push([tag + ': the menu opens from ☰, and its ☰ at the top closes it (open ' + o1 + ')', o1 && !(await isOpen())]);
      await pg.click('#snFab'); await pg.waitForTimeout(400);
      await pg.click('#snScrim', { position: { x: 370, y: 500 } }).catch(() => {}); await pg.waitForTimeout(400);
      t.push([tag + ': …and tapping outside still closes it', !(await isOpen())]);
    } else {
      await pg.hover('#sideNav'); await pg.waitForTimeout(400);
      const o1 = await isOpen();
      await pg.click('#sideNav .sn-top'); await pg.waitForTimeout(400);
      t.push([tag + ': the open menu closes from its ☰ (open ' + o1 + ')', o1 && !(await isOpen())]);
      await pg.evaluate(() => { SN.pinned = true; SN.open = true; renderAdmin(); }); await pg.waitForTimeout(300);
      await pg.click('#sideNav .sn-top'); await pg.waitForTimeout(400);
      t.push([tag + ': …a menu kept open closes from its ☰ too', !(await isOpen()) && await pg.evaluate(() => !SN.pinned)]);
      await pg.mouse.move(900, 500); await pg.waitForTimeout(300);
    }
    await pg.evaluate(() => finGo('overview', '')); await pg.waitForTimeout(2500);
    const tl = await pg.$$eval('#fpBody .fin-tiles > .fin-tile', ts => ts.map(x => x.querySelector('.fin-tl').textContent.trim()));
    t.push([tag + ': Net is the first figure (' + tl.join(', ') + ')', tl[0] === 'Net' && tl.filter(x => x === 'Net').length === 1]);
    const ln = await pg.evaluate(() => { const n = document.querySelector('#fpBody .fin-tiles > .fin-tile'), g = n.parentElement.getBoundingClientRect(), r = n.getBoundingClientRect();
      const kids = [...n.children].map(c => c.getBoundingClientRect());
      return { full: Math.abs(r.left - g.left) < 2, /* b451: from the left edge, as wide as the boxes below */ one: kids.every(k => Math.abs(k.bottom - kids[1].bottom) < 8), fits: n.scrollWidth <= n.clientWidth + 1, text: n.innerText.replace(/\s+/g, ' ') }; });
    t.push([tag + ': …on a line of its own, at the top (' + ln.text + ')', ln.full]);
    t.push([tag + ': …everything in it on one line', ln.one]);
    const cen = await pg.evaluate(() => { const n = document.querySelector('.fin-netline'), r = n.getBoundingClientRect(), k = [...n.children].map(c => c.getBoundingClientRect());
      const L = k[0].left - r.left, R = r.right - k[k.length - 1].right, tl = parseFloat(getComputedStyle(n.querySelector('.fin-tl')).fontSize);
      return { d: Math.abs(L - R), tl }; });
    t.push([tag + ': …b441: centred, with Net as a larger title (off by ' + Math.round(cen.d) + 'px, ' + cen.tl + 'px)', cen.d <= 4 && cen.tl >= 16]);
    const nw = await pg.evaluate(() => { const n = document.querySelector('.fin-netline'), sib = [...n.parentElement.children].filter(x => x !== n);
      return { r: Math.round(n.getBoundingClientRect().right), m: Math.round(Math.max(...sib.map(x => x.getBoundingClientRect().right))) }; });
    t.push([tag + ': …b451: the Net box ends where the boxes below it end (' + nw.r + ' / ' + nw.m + ')', Math.abs(nw.r - nw.m) <= 2]);
    await pg.locator('.fin-tiles, .fin-netline').first().screenshot({ path: shot('net-' + w) }).catch(()=>{});
    t.push([tag + ': …all of it shows, nothing cut off (' + ln.fits + ')', ln.fits]);
    t.push([tag + ': …the page fits', await pg.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1 && [...document.querySelectorAll('.fin-tile')].every(e => e.scrollWidth <= e.clientWidth + 1 || getComputedStyle(e).overflowX === 'auto'))]);
    if (w === 1150) {
      await pg.evaluate(() => finGo('expenses', '')); await pg.waitForTimeout(2500);
      const ro = await pg.evaluate(() => [...document.querySelectorAll('#fpBody .fx-item')].map(i => i.querySelector('.fx-w').textContent.trim() + ' = ' + i.querySelector('.fx-o').textContent.trim()).filter(x => /Printing/.test(x)));
      const bill = ro.find(x => /^(Original )?Printing/.test(x)) || ''   /* b443: in its own words */, share = ro.find(x => /transferred to/.test(x)) || '';
      t.push([tag + ': Finance › Expenses: the printing bill\'s Original is the whole bill (' + bill + ')', /903,?054/.test(bill)]);
      // b437: moved shares now live on the Per-Book tab (see browser-b437.js)
      const mo = await pg.evaluate(() => [...document.querySelectorAll('#fpBody .fx-month, #fpBody .fx-item')].map(e => e.classList.contains('fx-month') ? '#' + e.textContent.trim() : '.').join(''));
      t.push([tag + ': Expenses by date: a heading for each month (' + mo + ')', /^#December 2026\.+#November 2026\.+$/.test(mo)]);
      t.push([tag + ': …it fits', await pg.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)]);
      await pg.screenshot({ path: shot('exp-' + w) });
      await pg.evaluate(() => finGo('overview', '')); await pg.waitForTimeout(1500);
      const rep = await pg.evaluate(() => { const L = []; finWaFigs(finOverviewRows().total, L); return L; });
      t.push([tag + ': the WhatsApp report starts with Net too (' + rep[0] + ')', /^Net - /.test(rep[0])]);
    }
    // The fade starts past the names, not over them.
    if (w === 390) {
      const fx = await pg.evaluate(async () => { const el = document.querySelector('#fpBody .fin-ovw'); el.scrollLeft = 200; el.dispatchEvent(new Event('scroll')); await new Promise(r => setTimeout(r, 300));
        const th = el.querySelector('tbody th'); return { cls: el.className, st: el.style.getPropertyValue('--sx-st'), w: th.offsetWidth, mask: getComputedStyle(el).webkitMaskImage || getComputedStyle(el).maskImage }; });
      t.push([tag + ': scrolled sideways, the fade starts after the names column (' + fx.st + ' = ' + fx.w + 'px)', /sx-l/.test(fx.cls) && parseInt(fx.st) === fx.w && fx.w > 0]);
      await pg.evaluate(() => document.querySelector('#fpBody .fin-ovw').scrollIntoView());
      await pg.screenshot({ path: shot('finfade-' + w) });
    }
    await pg.screenshot({ path: shot('fin-' + w) });
    await pg.context().close();
  }
  const lv = await open('owner@example.com', 'The Owner', 1150, '');
  await lv.evaluate(() => finGo('overview', '')); await lv.waitForTimeout(2500);
  t.push(['live: the menu\'s ☰ does nothing new yet', await lv.evaluate(() => !document.querySelector('#sideNav .sn-top[data-act]'))]);
  await lv.evaluate(() => finGo('expenses', '')); await lv.waitForTimeout(2000);
  t.push(['live (b445): month headings too', await lv.evaluate(() => !!document.querySelector('.fx-month') && !!document.querySelector('.fx-item'))]);
  await lv.evaluate(() => finGo('overview', '')); await lv.waitForTimeout(1500);
  t.push(['live (b445): Net first, on its own line', await lv.$$eval('#fpBody .fin-tiles > .fin-tile .fin-tl', ts => ts[0].textContent.trim() === 'Net' && !!document.querySelector('.fin-netline'))]);
  await lv.context().close();
  await browser.close();
  t.push(['no page errors' + (errors.length ? ': ' + errors.join(' | ') : ''), !errors.length]);
  let bad = 0; t.forEach(([n, ok]) => { if (!ok) bad++; console.log((ok ? '  ok  ' : '  FAIL ') + n); });
  console.log('browser-b436: ' + (t.length - bad) + '/' + t.length + ' passed'); process.exit(bad ? 1 : 0);
})();
