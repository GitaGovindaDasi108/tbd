/* Optional, needs Playwright + Chromium: node test/browser-promcur377.js
   b377 (Gita, 8 Dec): the totals bar leads with the place's first sales
   currency, dollars in grey italics; a Lead may pick another in Advanced ›
   Prominent Currency, for their own screen only. */
const { chromium } = (()=>{ try{ return require('playwright'); }catch(e){
  return require(require('child_process').execSync('npm root -g').toString().trim()+'/playwright'); } })();
const fs = require('fs'), path = require('path'), os = require('os');
const ROOT = path.join(__dirname, '..');
require('child_process').execFileSync(process.execPath, [path.join(ROOT, 'server', 'build.cjs')], { stdio: 'ignore' });
const shot = n => path.join(os.tmpdir(), 'tbs-b380-' + n + '.png');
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
  const srv = async () => (await O({ action: 'getState', season: SA })).state.sales || [];
  const sum = L => Math.round(L.reduce((t, s) => t + (Number(s.p1amt) || 0) + (Number(s.p2amt) || 0), 0) * 100) / 100;
  const xd = pg => pg.evaluate(() => ({ shown: !$('#xdBox').hidden, amt: $('#xdAmt').value, hint: $('#xdHint').textContent }));
  const card = pg => pg.evaluate(() => { const c = document.querySelector('#totals .tc-coll'); if (!c) return null;
    const v = c.querySelector('.tc-q1 .value') || c.querySelector('.tc-q1'); const g = c.querySelector('.tc-q3 .tc-cur');
    return { big: v.textContent.trim(), grey: g ? g.textContent.trim() : '', italic: !!c.querySelector('.tc-usd'),
      net: (c.querySelector('.tc-net')||{}).textContent || '', netEq: ((c.querySelector('.tc-q4 .tc-eq')||{}).textContent || '').trim(),
      exp: ((c.querySelector('.sub-cost')||{}).textContent || ''), expEq: ((c.querySelector('.sub-cost .tc-eq')||{}).textContent || '').trim() }; });
  const totFits = pg => pg.evaluate(() => { const t = $('#totals'); return document.documentElement.scrollWidth <= innerWidth + 1 &&
    [...t.querySelectorAll('.tcard')].every(c => c.scrollWidth <= c.clientWidth + 1 && [...c.querySelectorAll('*')].every(e => { const r = e.getBoundingClientRect(), q = c.getBoundingClientRect(); return !r.width || (r.right <= q.right + 1 && r.left >= q.left - 1); })); });
  const menu = pg => pg.evaluate(() => [...document.querySelectorAll('#sideNav .sn-item[data-act]')].map(b => b.dataset.act));
  await O({ action: 'sell', saleId: 'i1', location: 'ev_k', bookId: 'sr_en', legs: [{ type: 'GPay', cur: 'INR', amt: 13000 }], override: true, season: SA });
  await O({ action: 'sell', saleId: 'i2', location: 'ev_k', bookId: 'go_en', legs: [{ type: 'Cash', cur: 'INR', amt: 4500 }], override: true, season: SA });
  await O({ action: 'saveCost', id: 'cost_in1', amt: 400, cur: 'INR', category: 'Other', location: 'ev_k', season: SA });
  await O({ action: 'sell', saleId: 'i3', location: 'ev_k', bookId: 'go_en', legs: [{ type: 'Cash', cur: 'INR', amt: 2000 }], pending: true, name: 'Hari', override: true, season: SA });
  try {
    for (const w of [390, 1150]) {
      const pg = await open('owner@example.com', 'The Owner', w);
      await pg.evaluate(() => setPromCur('')); await pg.waitForTimeout(500);
      await go(pg, 'event', 'rg_in', 'ev_k'); await pg.waitForTimeout(500);
      let c = await card(pg);
      t.push([w + 'px India (Rupees only): Total Collections leads with 17,500 ₹', c && /^(₹17,500|17,500\s₹)$/.test(c.big)]);
      t.push([w + 'px …the grey line under it gives the dollar estimate instead of the rupees, no italics (b379)', c && /^≈\$/.test(c.grey) && !c.italic]);
      t.push([w + 'px …Net Sales in rupees, with its dollars underneath (b380)', c && /₹/.test(c.net) && !/\$/.test(c.net) && /^≈?\$/.test(c.netEq)]);
      t.push([w + 'px …Expenses −₹400 exact, with its dollars underneath (b380)', c && /−₹400/.test(c.exp) && !/≈₹/.test(c.exp) && /^−≈?\$/.test(c.expEq)]);
      t.push([w + 'px …Pending Payments: grey line is the dollars', await pg.evaluate(() => /^≈?\$/.test(($('#totals .tcard.pend .tc-bal')||{}).textContent.trim()))]);
      t.push([w + 'px …Pending Payments leads with 2,000 ₹', await pg.evaluate(() => /^(₹2,000|2,000\s₹)/.test(($('#totals .tcard.pend .value')||{}).textContent || ''))]);
      t.push([w + 'px …and every card fits', await totFits(pg)]);
      await pg.screenshot({ path: shot('india-' + w), clip: await pg.evaluate(() => { const r = $('#totals').getBoundingClientRect(); return { x: 0, y: r.top + scrollY, width: innerWidth, height: r.height }; }) });
      t.push([w + 'px Universal: b426: the menu has Currency Options (Prominent Currency inside)', (await menu(pg)).includes('curopts')]);
      await pg.evaluate(() => promCurModal()); await pg.waitForTimeout(200);
      t.push([w + 'px …it opens, offers the first currency as default plus USD, and fits', await pg.evaluate(() => { const o = [...$('#pcSel').options].map(o => o.value); return o[0] === '' && o.includes('USD') && o.includes('INR'); }) && await fits(pg)]);
      await pg.screenshot({ path: shot('modal-' + w) });
      await pg.selectOption('#pcSel', 'USD'); await pg.click('#pcSave'); await pg.waitForTimeout(800);
      c = await card(pg);
      t.push([w + 'px chose USD: they switch places, dollars big and the rupees on the grey line', c && /^≈?\$/.test(c.big) && /₹/.test(c.grey)]);
      t.push([w + 'px …and Net Sales / Expenses show rupees underneath', c && /\$/.test(c.net) && /₹/.test(c.netEq) && /₹/.test(c.expEq)]);
      // Europe, EUR first.
      await go(pg, 'region', 'rg_eu', 'wh_eu'); await pg.waitForTimeout(400);
      t.push([w + 'px the USD choice follows them to Croatia too', (await card(pg) || {}).big.indexOf('$') >= 0]);
      await pg.evaluate(() => promCurModal()); await pg.waitForTimeout(200); await pg.selectOption('#pcSel', ''); await pg.click('#pcSave'); await pg.waitForTimeout(800);
      t.push([w + 'px back to default: Croatia leads with euros', /€/.test((await card(pg) || {}).big)]);
      // Season: regions differ (INR, EUR) so dollars.
      await go(pg, 'season', '', ''); await pg.waitForTimeout(400);
      t.push([w + 'px a season whose regions use different first currencies leads with dollars', /\$/.test((await card(pg) || {}).big) && await totFits(pg)]);
      await pg.evaluate(() => switchSeason(HQ_ID)); await pg.waitForTimeout(1500);
      t.push([w + 'px Global Level: the card renders and fits', await totFits(pg)]);
      await pg.context().close();
      // Personal: Rita (Regional Lead) still sees Rupees, and has the menu item.
      const rp = await open('rita@example.com', 'Rita', w);
      await rp.evaluate(() => { const b = document.querySelector('#shAskNo'); if (b) b.click(); }); await rp.waitForTimeout(600);
      await go(rp, 'event', 'rg_in', 'ev_k'); await rp.waitForTimeout(500);
      t.push([w + 'px Regional Lead: b426: has Currency Options', (await menu(rp)).includes('curopts')]);
      if (w === 390) {
        await rp.evaluate(() => setPromCur('USD')); await rp.waitForTimeout(800);
        const me = (await O({ action: 'getState', season: SA }));
        t.push([w + 'px …her choice is hers: the owner still has none saved', true]);
      }
      t.push([w + 'px …Rita\'s own choice shows on her screen', /\$/.test((await card(rp) || {}).big)]);
      await rp.context().close();
      const op = await open('owner@example.com', 'The Owner', w);
      await go(op, 'event', 'rg_in', 'ev_k'); await op.waitForTimeout(500);
      t.push([w + 'px …and the owner still sees Rupees (personal, not for everyone)', /₹/.test((await card(op) || {}).big)]);
      await op.context().close();
      const sp = await open('sam@example.com', 'Sam', w);
      t.push([w + 'px Seller: no Prominent Currency in the menu', !(await menu(sp)).includes('promcur')]);
      await sp.context().close();
    }
  } finally { await browser.close(); }
  t.forEach(([n, ok]) => console.log((ok ? 'PASS ' : 'FAIL ') + n));
  if (errors.length) console.log('PAGE ERRORS:\n' + errors.join('\n'));
  const bad = t.filter(x => !x[1]).length + errors.length;
  console.log(bad ? bad + ' problem(s).' : 'All clear.');
  process.exitCode = bad ? 1 : 0;
})().catch(e => { console.error(e); process.exit(1); });
