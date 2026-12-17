/* Optional, needs Playwright + Chromium: node test/browser-extradon371.js
   b371 (Gita, 7 Dec; practice): "someone paid 13000 for 6 books using UPI. The
   total should've been 12900. I want to keep the UPI entry as 13000, but I want
   the numbers to show 12900 for the books and then 100 as donation." */
const { chromium } = (()=>{ try{ return require('playwright'); }catch(e){
  return require(require('child_process').execSync('npm root -g').toString().trim()+'/playwright'); } })();
const fs = require('fs'), path = require('path'), os = require('os');
const ROOT = path.join(__dirname, '..');
require('child_process').execFileSync(process.execPath, [path.join(ROOT, 'server', 'build.cjs')], { stdio: 'ignore' });
const shot = n => path.join(os.tmpdir(), 'tbs-b371-' + n + '.png');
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
  try {
    let n = 0; const seen = new Set();
    for (const w of [390, 1150]) {
      n++;
      const pg = await open('owner@example.com', 'The Owner', w, '?practice');
      await go(pg, 'event', 'rg_in', 'ev_k'); await pg.waitForTimeout(400);
      // One book, paid 100 more than its price.
      await pg.evaluate(() => saleModal({ bookId: 'sr_en', loc: 'ev_k' })); await pg.waitForTimeout(300);
      const price = Number(await pg.inputValue('#pamt'));
      t.push([w + 'px one book: no donation box while the payment is the price', !(await xd(pg)).shown && price > 0]);
      await pg.fill('#pamt', String(price + 100)); await pg.waitForTimeout(200);
      let x = await xd(pg);
      t.push([w + 'px …paying 100 more shows "Count the extra as a donation", ticked, with 100', x.shown && x.amt === '100' && await pg.isChecked('#xdOn')]);
      t.push([w + 'px …the hint spells out books + donation = paid', /Books .*\+ donation .*= paid/.test(x.hint)]);
      t.push([w + 'px …and nothing spills sideways', await fits(pg)]);
      await pg.screenshot({ path: shot('one-' + w) });
      await pg.click('#saveSale'); await pg.waitForTimeout(1500);
      let S = await srv(); const one = S.filter(s => s.bundle && s.bundle === (S.find(z => z.type === 'DONATION' && z.bundle && !seen.has(z.bundle)) || {}).bundle);
      const oneBook = one.find(s => s.type === 'SALE'), oneDon = one.find(s => s.type === 'DONATION');
      t.push([w + 'px saved: the book carries its price and the donation the 100, in one transaction',
        !!oneBook && !!oneDon && sum([oneBook]) === price && sum([oneDon]) === 100 && sum(one) === price + 100]);
      await pg.evaluate(() => pull()); await pg.waitForTimeout(800);
      const title = await pg.evaluate(b => { const g = groupBundles(STATE.sales).find(x => x._bundle && x.bundle === b); return g ? bundleTitle(g) : ''; }, oneBook && oneBook.bundle);
      t.push([w + 'px the sales log calls it "<book> + Donation"', / \+ Donation$/.test(title) && !/Books/.test(title)]);

      // Multiple books with an extra.
      await pg.evaluate(() => bundleModal()); await pg.waitForTimeout(300);
      for (const [i, base] of [[0, 'Sri Radha'], [1, 'Govardhana']]) {
        if (i) { await pg.click('#mbAddLine'); await pg.waitForTimeout(100); }
        const v = await pg.evaluate(([i, base]) => [...document.querySelectorAll(`.mbl-t[data-i="${i}"] option`)].map(o => o.value).find(v => v && v.indexOf('__') !== 0 && (v.indexOf(base) === 0 || true) && ![...document.querySelectorAll('.mbl-t')].some((s, j) => j !== i && s.value === v)), [i, base]);
        await pg.selectOption(`.mbl-t[data-i="${i}"]`, v); await pg.waitForTimeout(150);
        const l = await pg.evaluate(i => { const s = document.querySelector(`.mbl-l[data-i="${i}"]`); return s && !s.value ? ([...s.options].find(o => o.value && !o.disabled) || {}).value : ''; }, i);
        if (l) { await pg.selectOption(`.mbl-l[data-i="${i}"]`, l); await pg.waitForTimeout(150); }
      }
      const tot = Number(await pg.inputValue('#pamt'));
      await pg.fill('#pamt', String(tot + 100)); await pg.waitForTimeout(200);
      x = await xd(pg);
      t.push([w + 'px multiple books: the extra 100 is offered as a donation', x.shown && x.amt === '100']);
      t.push([w + 'px …and it fits', await fits(pg)]);
      await pg.screenshot({ path: shot('multi-' + w) });
      await pg.click('#saveBundle'); await pg.waitForTimeout(1500);
      S = await srv();
      const dons = S.filter(s => s.type === 'DONATION' && s.bundle);
      const bid = dons.map(d => d.bundle).find(b => b !== (oneBook && oneBook.bundle) && !seen.has(b)); seen.add(bid); seen.add(oneBook && oneBook.bundle);
      const mem = S.filter(s => s.bundle === bid);
      t.push([w + 'px saved: books total the price, donation 100, transaction total = what was paid',
        mem.filter(s => s.type !== 'DONATION').length === 2 && sum(mem.filter(s => s.type !== 'DONATION')) === tot && sum(mem.filter(s => s.type === 'DONATION')) === 100 && sum(mem) === tot + 100]);

      // Edit it: the payment shows what was paid, the donation what was kept.
      await pg.evaluate(() => pull()); await pg.waitForTimeout(800);
      await pg.evaluate(b => { const g = groupBundles(STATE.sales).find(x => x._bundle && x.bundle === b); bundleModal({ bundle: b, members: g._members }); }, bid); await pg.waitForTimeout(400);
      x = await xd(pg);
      t.push([w + 'px edit: the amount is still the full payment and the donation reads 100', Number(await pg.inputValue('#pamt')) === tot + 100 && x.shown && x.amt === '100']);
      t.push([w + 'px …the edit shows the two books, not three', await pg.evaluate(() => document.querySelectorAll('.mbl-row').length) === 2]);
      await pg.fill('#xdAmt', '60'); await pg.waitForTimeout(150);
      await pg.click('#saveBundle'); await pg.waitForTimeout(1500);
      S = await srv(); let m2 = S.filter(s => s.bundle === bid);
      t.push([w + 'px …changed to 60: books get the other 40, the total is unchanged',
        sum(m2.filter(s => s.type === 'DONATION')) === 60 && sum(m2) === tot + 100]);
      await pg.evaluate(() => pull()); await pg.waitForTimeout(800);
      await pg.evaluate(b => { const g = groupBundles(STATE.sales).find(x => x._bundle && x.bundle === b); bundleModal({ bundle: b, members: g._members }); }, bid); await pg.waitForTimeout(400);
      await pg.uncheck('#xdOn'); await pg.waitForTimeout(150);
      await pg.click('#saveBundle'); await pg.waitForTimeout(1500);
      S = await srv(); m2 = S.filter(s => s.bundle === bid);
      t.push([w + 'px …unticked: the donation goes, the books carry the whole payment', !m2.some(s => s.type === 'DONATION') && sum(m2) === tot + 100]);

      // Global Level: the helper is the same, so just check it is there in practice.
      await pg.context().close();

      // Live: no box yet.
      const lv = await open('owner@example.com', 'The Owner', w);
      await go(lv, 'event', 'rg_in', 'ev_k'); await lv.waitForTimeout(300);
      await lv.evaluate(() => saleModal({ bookId: 'go_en', loc: 'ev_k' })); await lv.waitForTimeout(300);
      t.push([w + 'px live app (b454): the donation box is there', await lv.evaluate(() => !!$('#xdBox'))]);
      await lv.context().close();
    }
  } finally { await browser.close(); }
  t.forEach(([n, ok]) => console.log((ok ? 'PASS ' : 'FAIL ') + n));
  if (errors.length) console.log('PAGE ERRORS:\n' + errors.join('\n'));
  const bad = t.filter(x => !x[1]).length + errors.length;
  console.log(bad ? bad + ' problem(s).' : 'All clear.');
  process.exitCode = bad ? 1 : 0;
})().catch(e => { console.error(e); process.exit(1); });
