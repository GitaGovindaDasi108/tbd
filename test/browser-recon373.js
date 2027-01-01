/* Optional, needs Playwright + Chromium: node test/browser-recon373.js
   b373 (Gita, 8 Dec: "I'd like to be able to reconcile regions too"; practice).
   The same Reconcile screen at a region, for its warehouse: the books are
   counted and stay there (or go on), the money taken at the warehouse is
   counted, notes and the Flag work, and the issues show at the top.
   --- the b360 notes it was copied from: ---
   b359/b360 (Gita, 6 Dec; practice): one Reconcile screen under Event Admin.
   Books on top (the inventory team counts and forwards them; they never see
   the money), money below (the sales team counts every payment method, and
   can save it without touching the books). Only what needs reconciling is
   shown (b360: the suggestions were taken out). Statement screenshots are read
   by Cloudflare's image reader on the server (b360), mocked here. Her own
   example: Seasons and Govardhana one short. */
const { chromium } = (()=>{ try{ return require('playwright'); }catch(e){
  return require(require('child_process').execSync('npm root -g').toString().trim()+'/playwright'); } })();
const fs = require('fs'), path = require('path'), os = require('os');
const ROOT = path.join(__dirname, '..');
require('child_process').execFileSync(process.execPath, [path.join(ROOT, 'server', 'build.cjs')], { stdio: 'ignore' });
const shot = n => path.join(os.tmpdir(), 'tbs-b373-' + n + '.png');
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
  // Cloudflare's image reader, mocked: the second screenshot repeats one payment of the first.
  let aiCalls = 0; const aiSeen = [];
  const aiRun = async (model, input) => {
    aiCalls++; aiSeen.push(model + ' ' + (input.messages[0].content[1].image_url.url.slice(0, 23)));
    // Rahul paid ₹2,500 twice at the same minute (Gita's case): both must be kept.
    const items = aiCalls % 2 ? [{ amount: 2500, dir: 'in', who: 'Rahul Sharma', when: '6 Dec, 11:42 am' }, { amount: 2500, dir: 'in', who: 'Rahul Sharma', when: '6 Dec, 11:42 am' },
      { amount: '120', dir: 'out', who: 'Chai Stall', when: '6 Dec, 12:05 pm' }, { amount: '13,000', dir: 'in', who: 'Govinda caran', when: '6 Dec, 1:10 pm' }]
      : [{ amount: 13000, dir: 'in', who: 'Govinda caran', when: '6 Dec, 1:10 pm' }];
    return { response: 'Here you are:\n```json\n' + JSON.stringify({ items }) + '\n```' };
  };
  const live = makeServer({ exec, timeZone: 'UTC', fetchImpl, googleClientId: 'client-123', adminEmails: 'owner@example.com', aiRun });
  await live.warm();
  console.log = quiet;
  const ask = async p => JSON.parse(await live.request({ postData: { contents: JSON.stringify(p) } }));
  const owner = (await ask({ action: 'signIn', idToken: await token('owner@example.com', 'The Owner') })).result.session;
  const O = p => ask(Object.assign({ s: owner }, p));
  await O({ action: 'saveSeason', name: 'Kartika' });
  const SA = (await O({ action: 'getState' })).state.activeSeason;
  const S = p => O(Object.assign({ season: SA }, p));
  const t = [], errors = [];

  await S({ action: 'createRegion', regionId: 'rg_md', whLoc: 'wh_md', name: 'Madurai', currencies: 'INR,USD' });
  const P = {}; ['sr_en', 'go_en'].forEach(b => { P[b] = { INR: 2500 }; });
  await S({ action: 'setPrices', regionId: 'rg_md', prices: P });
  await S({ action: 'setStockBulk', location: 'wh_md', items: [{ bookId: 'sr_en', qty: 10 }, { bookId: 'go_en', qty: 6 }], override: true });
  const sold = await S({ action: 'sell', saleId: 'W1', location: 'wh_md', bookId: 'sr_en', legs: [{ type: 'Cash', cur: 'INR', amt: 2500 }], by: 'Madhu Krishna' });
  // An event below it, already reconciled (Gita: its figures feed the region's): 1 Govardhana short, GPay matched.
  await S({ action: 'createEvent', eventId: 'ev_mb', name: 'Mantra Beats', regionId: 'rg_md' });
  await S({ action: 'transferMulti', moves: [{ from: 'wh_md', to: 'ev_mb', bookId: 'go_en', qty: 4 }] });
  await S({ action: 'sell', saleId: 'E1', location: 'ev_mb', bookId: 'go_en', legs: [{ type: 'GPay', cur: 'INR', amt: 2500 }], by: 'Madhu Krishna' });
  await S({ action: 'closeCount', location: 'ev_mb', dest: 'wh_md', counts: { go_en: 2 } });
  await S({ action: 'reconPay', location: 'ev_mb', items: [{ ptype: 'GPay', cur: 'INR', expected: 2500, counted: 2500 }] });
  let st = (await S({ action: 'getState' })).state;
  const q = (l, b) => { const r = (st.inventory || []).find(x => x.location === l && x.bookId === b); return r ? Number(r.qty) : 0; };
  t.push(['(set-up: a sale at the warehouse, 9 Sri Radha left: ' + (sold.error || q('wh_md', 'sr_en')) + ')', q('wh_md', 'sr_en') === 9]);
  const browser = await chromium.launch();
  async function open(email, name, width, q) {
    const ctx = await browser.newContext({ viewport: { width, height: 900 } });
    await ctx.addInitScript(require('./rcall.js')); await ctx.addInitScript(tok => { window.__TOKEN = tok; }, await token(email, name));
    const page = await ctx.newPage();
    page.on('pageerror', e => errors.push(email + ': ' + e.message));
    page.on('dialog', d => d.accept());
    await page.route('**/*', async route => {
      const req = route.request(), url = req.url();
      if (url.startsWith(API)) {
        const body = await live.request({ postData: { contents: req.postData() || '{}' } });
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
    && [...document.querySelectorAll('#modal .m-body, #modal .m-foot, #fpBody')].every(e => e.scrollWidth <= e.clientWidth + 1));
  const go = (pg, lvl, r, c) => pg.evaluate(([l, r, c]) => { CUR_LEVEL = l; CUR_REGION = r; CUR_LOC = c; renderAll(); }, [lvl, r, c]);
  try {
    for (const w of [390, 1150]) {
      let pg = await open('owner@example.com', 'The Owner', w, '?practice');
      await go(pg, 'region', 'rg_md', 'wh_md');
      t.push([w + 'px: the region menu has Reconcile under Region Admin', await pg.evaluate(() => {
        const r = document.querySelector('#sideNav [data-act="reconcile"]'); if (!r) return false;
        const head = r.closest('.sn-items') && r.closest('.sn-items').previousElementSibling; return !!head && /Region Admin/.test(head.textContent); })]);
      await pg.evaluate(() => reconModal('wh_md')); await pg.waitForTimeout(500);
      t.push([w + 'px: one screen: Whole region on top, then the warehouse\'s own books and money', await pg.evaluate(() => { const h = [...document.querySelectorAll('#modal .cash-sub')].map(e => e.textContent);
        return h[0] === 'Whole region' && h[1] === 'Warehouse books' && h[2] === 'Warehouse money' && !!document.querySelector('#modal #rcPay') && !!document.querySelector('#modal #ccGo')
          && /Reconcile Madurai(?! —)/.test(document.querySelector('#modal h3').textContent); })]);
      const reg = () => pg.evaluate(() => { const rows = {}; let part = '';
        document.querySelectorAll('#modal .m-body > .rc-row').forEach(r => { const c = [...r.children].map(x => x.textContent.trim()); if (r.classList.contains('rc-head')) { part = c[0]; return; } rows[part + ':' + c[0]] = c.slice(1).join('/'); });
        return { rows, places: [...document.querySelectorAll('#modal .rc-place')].map(p => p.textContent.replace(/\s+/g, ' ').trim()) }; });
      if (w === 390) {
        t.push([w + 'px: the books can stay at the warehouse (first choice), button "Save the count"', await pg.evaluate(() => /They stay here/.test(document.querySelector('#ccDest option').textContent)
          && document.querySelector('#ccDest').value === 'wh_md' && /Save the count/.test(document.querySelector('#ccGo').textContent))]);
        t.push([w + 'px: the money lists the warehouse\'s cash sale (₹2,500)', await pg.evaluate(() => { const i = document.querySelector('#modal .rc-pin[data-t="Cash"][data-c="INR"]'); return !!i && Number(i.dataset.exp) === 2500; })]);
        const r0 = await reg();
        t.push([w + 'px: the event\'s reconciled figures feed in: Mantra Beats 1 to reconcile; Govardhana records 5, counted 4; its GPay ₹2,500 counted (' + JSON.stringify(r0) + ')',
          r0.places.some(p => /Mantra Beats 1 to reconcile/.test(p)) && r0.places.some(p => /Warehouse.*Not counted yet/.test(p))
          && /^5\/4\/−1$/.test(r0.rows['Books:Govardhana (English)'] || '') && /^₹?2,500( ₹)?\/₹?2,500( ₹)?\/✓$/.test(r0.rows['Money:GPay INR'] || '')]);
        await pg.fill('#modal .rc-in[data-book="sr_en"]', '7'); await pg.fill('#modal .rc-in[data-book="go_en"]', '4');
        t.push([w + 'px: Reconcile at the region fits', await fits(pg)]);
        await pg.screenshot({ path: shot('region-count-' + w) });
        await pg.click('#ccGo'); await pg.waitForTimeout(2500);
        st = (await S({ action: 'getState' })).state;
        t.push([w + 'px: the counted books stay at the warehouse (records unchanged: 9 and 4)', q('wh_md', 'sr_en') === 9 && q('wh_md', 'go_en') === 4]);
        t.push([w + 'px: Sri Radha is 2 short to reconcile', !!st.recon.find(r => r.location === 'wh_md' && r.kind === 'book' && r.bookId === 'sr_en' && r.expected === 9 && r.counted === 7)]);
        await pg.fill('#modal .rc-pin[data-t="Cash"][data-c="INR"]', '2500');
        await pg.click('#rcPaySave'); await pg.waitForTimeout(2500);
        await pg.fill('#modal #rcNote', 'Two Sri Radha given to the temple');
        await pg.click('#rcNoteSave'); await pg.waitForTimeout(2500);
        st = (await S({ action: 'getState' })).state;
        t.push([w + 'px: the money count and notes are saved for the region', !!st.recon.find(r => r.location === 'wh_md' && r.kind === 'pay' && r.status === 'done')
          && (st.recon.find(r => r.location === 'wh_md' && r.kind === 'note') || {}).note === 'Two Sri Radha given to the temple']);
        const r1 = await reg();
        t.push([w + 'px: …the whole region adds the warehouse count in: Sri Radha 9 / 7 / −2, cash ₹2,500 counted (' + JSON.stringify(r1.rows) + ')',
          /^9\/7\/−2$/.test(r1.rows['Books:Sri Radha'] || r1.rows['Books:Seasons'] || Object.entries(r1.rows).find(([k]) => /Books:.*Radha/.test(k))?.[1] || '') && /✓$/.test(r1.rows['Money:Cash INR'] || '')]);
        t.push([w + 'px: the whole-region screen fits', await fits(pg)]);
        await pg.evaluate(() => { const b = document.querySelector('#modal .m-body'); b.scrollTop = 0; document.querySelector('#overlay').scrollTop = 0; }); await pg.waitForTimeout(200);
        await pg.screenshot({ path: shot('region-whole-' + w), fullPage: false });
        await pg.locator('#modal .m-body').screenshot({ path: shot('region-body-' + w) }).catch(() => {});
        await pg.click('#modal [data-rcplace="ev_mb"]'); await pg.waitForTimeout(400);
        t.push([w + 'px: tapping Mantra Beats opens its own Reconcile, with a way back', await pg.evaluate(() => /Mantra Beats/.test(document.querySelector('#modal h3').textContent) && !!document.querySelector('#modal .rc-back'))]);
        await pg.click('#modal .rc-back'); await pg.waitForTimeout(400);
        t.push([w + 'px: …‹ Whole region goes back', await pg.evaluate(() => /Madurai/.test(document.querySelector('#modal h3').textContent) && !!document.querySelector('#modal .rc-places'))]);
      }
      await pg.evaluate(async () => { closeModal(); await pull(); }); await pg.waitForTimeout(800);
      await go(pg, 'region', 'rg_md', 'wh_md');
      if (w === 390) t.push([w + 'px: the region page lists every issue at the top, each place named (Sri Radha 2 missing; Mantra Beats · Govardhana 1 missing)', await pg.evaluate(() => {
        const l = [...document.querySelectorAll('#reconBar .rb-issue')].map(e => e.textContent); return l.length === 2 && l.some(x => /2 missing/.test(x)) && l.some(x => /Mantra Beats · Govardhana.*: 1 missing/.test(x)); })]);
      else t.push([w + 'px: the region page shows Reconciled at the top', await pg.evaluate(() => /Reconciled/.test((document.getElementById('reconBar') || {}).textContent || ''))]);
      t.push([w + 'px: …and fits', await pg.evaluate(() => { const b = document.getElementById('reconBar'); return b.scrollWidth <= b.clientWidth + 1 && document.documentElement.scrollWidth <= innerWidth + 1; })]);
      await pg.screenshot({ path: shot('region-bar-' + w) });
      if (w === 390) {
        // Recording the two as gifts (well, taking them off the records) clears it.
        await S({ action: 'adjustStockBulk', location: 'wh_md', items: [{ bookId: 'sr_en', delta: -2 }], override: true });
        await S({ action: 'adjustStockBulk', location: 'ev_mb', items: [{ bookId: 'go_en', delta: -1 }], override: true });
        await pg.evaluate(async () => { await pull(); }); await pg.waitForTimeout(800);
        await go(pg, 'region', 'rg_md', 'wh_md');
        st = (await S({ action: 'getState' })).state;
        t.push([w + 'px: once the records match the count, the issue drops off: "Reconciled" (' + q('wh_md', 'sr_en') + ')', await pg.evaluate(() => /Reconciled/.test((document.getElementById('reconBar') || {}).textContent || '') && !document.querySelector('#reconBar .rb-issue'))]);
      }
      // Global Level sees everything (Gita's rule): its warehouse reconciles the same way.
      await pg.evaluate(() => closeModal()); await pg.click('[data-act="gohq"]'); await pg.waitForTimeout(1500);
      const hqAt = await pg.evaluate(() => ({ hq: isHQ(), lvl: CUR_LEVEL, loc: CUR_LOC, rec: !!document.querySelector('#sideNav [data-act="reconcile"]') }));
      t.push([w + 'px: Global Level has Reconcile too (' + JSON.stringify(hqAt) + ')', hqAt.hq && hqAt.rec]);
      await pg.evaluate(() => reconModal(CUR_LOC)); await pg.waitForTimeout(400);
      t.push([w + 'px: …it opens and fits', await pg.evaluate(() => /Reconcile/.test(document.querySelector('#modal h3').textContent)) && await fits(pg)]);
      if (w === 390) {
        await pg.fill('#modal #rcNote', 'HQ check'); await pg.click('#rcNoteSave'); await pg.waitForTimeout(2500);
        const hst = (await O({ action: 'getState', season: 'HQ' })).state;
        t.push([w + 'px: …and saves at Global Level', !!(hst.recon || []).find(r => r.kind === 'note' && r.note === 'HQ check')]);
        await pg.screenshot({ path: shot('hq-' + w) });
      }
      await pg.evaluate(() => closeModal());
      await pg.context().close();
    }
    let pg = await open('owner@example.com', 'The Owner', 390, '');
    await go(pg, 'region', 'rg_md', 'wh_md');
    t.push(['live app: no Reconcile at the region', await pg.evaluate(() => !document.querySelector('#sideNav [data-act="reconcile"]') && !document.getElementById('reconBar'))]);
    await pg.context().close();
  } catch (e) { errors.push('test: ' + e.message); }
  await browser.close();
  t.forEach(([n, ok]) => quiet((ok ? 'ok   ' : 'FAIL ') + n));
  errors.forEach(e => quiet('ERR  ' + e));
  const bad = t.filter(x => !x[1]).length + errors.length;
  quiet(bad ? bad + ' failed' : 'all passed');
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
