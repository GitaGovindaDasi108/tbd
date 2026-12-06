/* Optional, needs Playwright + Chromium: node test/browser-b359.js
   b359 (Gita, 6 Dec; practice): Count at Close (inventory team counts and
   forwards the books) and Reconcile (sales team counts every payment method,
   the app suggests what explains each gap, one tap corrects the records). Her
   own example: Seasons and Govardhana one short, cash 700 short, of which 600
   is a split Western sale really paid by GPay and 100 change handed back on a
   6-book GPay sale. */
const { chromium } = (()=>{ try{ return require('playwright'); }catch(e){
  return require(require('child_process').execSync('npm root -g').toString().trim()+'/playwright'); } })();
const fs = require('fs'), path = require('path'), os = require('os');
const ROOT = path.join(__dirname, '..');
require('child_process').execFileSync(process.execPath, [path.join(ROOT, 'server', 'build.cjs')], { stdio: 'ignore' });
const shot = n => path.join(os.tmpdir(), 'tbs-b359-' + n + '.png');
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
  const live = makeServer({ exec, timeZone: 'UTC', fetchImpl, googleClientId: 'client-123', adminEmails: 'owner@example.com' });
  await live.warm();
  console.log = quiet;
  const ask = async p => JSON.parse(await live.request({ postData: { contents: JSON.stringify(p) } }));
  const owner = (await ask({ action: 'signIn', idToken: await token('owner@example.com', 'The Owner') })).result.session;
  const O = p => ask(Object.assign({ s: owner }, p));
  await O({ action: 'saveSeason', name: 'Kartika' });
  const SA = (await O({ action: 'getState' })).state.activeSeason;
  const S = p => O(Object.assign({ season: SA }, p));
  const t = [], errors = [];
  async function setup() {
    await S({ action: 'createRegion', regionId: 'rg_md', whLoc: 'wh_md', name: 'Madurai', currencies: 'INR,USD' });
    await S({ action: 'createEvent', eventId: 'ev_mb', name: 'Mantra Beats', regionId: 'rg_md' });
    const P = {}; ['sr_en', 'go_en', 'we_en', 'ea_en'].forEach(b => { P[b] = { INR: 2500 }; }); P.adv_en = { INR: 400 };
    await S({ action: 'setPrices', regionId: 'rg_md', prices: P });
    await S({ action: 'setStockBulk', location: 'wh_md', items: [{ bookId: 'sr_en', qty: 10 }, { bookId: 'go_en', qty: 7 }, { bookId: 'we_en', qty: 6 }, { bookId: 'ea_en', qty: 4 }, { bookId: 'adv_en', qty: 20 }], override: true });
    await S({ action: 'transferMulti', moves: ['sr_en', 'go_en', 'we_en', 'ea_en', 'adv_en'].map(b => ({ from: 'wh_md', to: 'ev_mb', bookId: b, qty: { sr_en: 10, go_en: 7, we_en: 6, ea_en: 4, adv_en: 20 }[b] })) });
    let i = 0; const sale = (b, legs, extra) => S(Object.assign({ action: 'sell', saleId: 'S' + (++i), location: 'ev_mb', bookId: b, legs, by: 'Madhu Krishna' }, extra || {}));
    for (let k = 0; k < 5; k++) await sale('sr_en', [{ type: 'Cash', cur: 'INR', amt: 2500 }]);
    await sale('go_en', [{ type: 'Cash', cur: 'INR', amt: 2500 }]);
    await sale('we_en', [{ type: 'Cash', cur: 'INR', amt: 600 }, { type: 'GPay', cur: 'INR', amt: 1900 }]);
    for (let k = 0; k < 7; k++) await sale('adv_en', [{ type: 'Cash', cur: 'INR', amt: 400 }]);
    await sale('adv_en', [{ type: 'Cash', cur: 'INR', amt: 400 }], { pending: true });
    // The 6-book GPay sale: 13,000 paid for 12,900 of books.
    await S({ action: 'sellBundle', location: 'ev_mb', bundle: 'Bsix', by: 'Madhu Krishna',
      items: ['sr_en', 'go_en', 'we_en', 'ea_en', 'adv_en', 'sr_en'].map(b => ({ bookId: b })), legs: [{ type: 'GPay', cur: 'INR', amt: 13000 }] });
  }
  await setup();
  let st = (await S({ action: 'getState' })).state;
  const q = (l, b) => { const r = (st.inventory || []).find(x => x.location === l && x.bookId === b); return r ? Number(r.qty) : 0; };
  t.push(['(set-up: the 6-book GPay sale is recorded: ' + st.sales.filter(x => x.bundle).length + ' books)', st.sales.filter(x => x.bundle).length === 6]);
  const browser = await chromium.launch();
  async function open(email, name, width, q) {
    const ctx = await browser.newContext({ viewport: { width, height: 900 } });
    await ctx.addInitScript(tok => { window.__TOKEN = tok; }, await token(email, name));
    const page = await ctx.newPage();
    page.on('pageerror', e => errors.push(email + ': ' + e.message));
    page.on('dialog', d => d.accept());
    await page.route('**/*', async route => {
      const req = route.request(), url = req.url();
      if (url.startsWith(API)) {
        const body = await live.request({ postData: { contents: req.postData() || '{}' } });
        return route.fulfill({ status: 200, contentType: 'application/json', body, headers: { 'Access-Control-Allow-Origin': '*' } });
      }
      if (/tesseract\.min\.js/.test(url)) return route.fulfill({ status: 200, contentType: 'text/javascript', body: `
        window.Tesseract = { recognize: async (f) => ({ data: { text: /two/.test(f.name)
          ? 'Govinda caran   +₹13,000\\nAvailable balance ₹45,210\\n'
          : 'Transactions\\nRahul Sharma   +₹2,500\\n6 Dec, 11:42 am\\nChai Stall  ₹120\\nPaid to Chai Stall\\nGovinda caran   +₹13,000\\n' } }) };` });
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
      if (w === 1150) {           // a fresh event for the computer pass
        await S({ action: 'reopenLocation', kind: 'event', id: 'ev_mb' }).catch(() => {});
      }
      let pg = await open('owner@example.com', 'The Owner', w, '?practice');
      await go(pg, 'event', 'rg_md', 'ev_mb');
      if (w === 390) {
        t.push([w + 'px: the menu has Count at Close and Reconcile at the event', await pg.evaluate(() => !!document.querySelector('#sideNav [data-act="closecount"]') && !!document.querySelector('#sideNav [data-act="reconcile"]'))]);
        await pg.evaluate(() => closeCountModal()); await pg.waitForTimeout(500);
        t.push([w + 'px: Count at Close lists every title here, with the records and an empty box', await pg.evaluate(() => document.querySelectorAll('#modal .rc-in').length === 5 && [...document.querySelectorAll('#modal .rc-in')].every(i => i.value === ''))]);
        const counted = await pg.evaluate(() => { const o = {}; document.querySelectorAll('#modal .rc-in').forEach(i => { o[i.dataset.book] = Number(i.dataset.exp); }); return o; });
        counted.go_en -= 1; counted.sr_en -= 1;          // two missing, as in Gita's example
        for (const b of Object.keys(counted)) await pg.fill('#modal .rc-in[data-book="' + b + '"]', String(counted[b]));
        await pg.waitForTimeout(200);
        t.push([w + 'px: the differences show as she types (−1 twice)', await pg.evaluate(() => [...document.querySelectorAll('#modal .cl-diff.bad')].map(c => c.textContent).join(',') === '-1,-1' || [...document.querySelectorAll('#modal .cl-diff.bad')].length === 2)]);
        t.push([w + 'px: Count at Close fits', await fits(pg)]);
        await pg.screenshot({ path: shot('count-' + w) });
        await pg.click('#ccGo'); await pg.waitForTimeout(2500);
        st = (await S({ action: 'getState' })).state;
        t.push([w + 'px: the counted books are at the warehouse at once', q('wh_md', 'go_en') === counted.go_en && q('wh_md', 'sr_en') === counted.sr_en]);
        t.push([w + 'px: one of each missing title stays at the event to reconcile', q('ev_mb', 'go_en') === 1 && q('ev_mb', 'sr_en') === 1 && q('ev_mb', 'adv_en') === 0]);
      }
      await pg.evaluate(async () => { await pull(); }); await pg.waitForTimeout(800);
      await go(pg, 'event', 'rg_md', 'ev_mb');
      t.push([w + 'px: the event shows a Reconcile line', await pg.evaluate(() => /to reconcile/.test((document.getElementById('reconBar') || {}).textContent || ''))]);
      if (w === 390) {
        await pg.evaluate(() => reconModal('ev_mb')); await pg.waitForTimeout(500);
        const recs = await pg.evaluate(() => [...document.querySelectorAll('#modal .rc-pin')].map(i => i.dataset.t + '|' + i.dataset.c + '=' + i.dataset.exp));
        t.push([w + 'px: Count the money lists cash and GPay with the records (' + recs.join(' ') + ')', recs.includes('Cash|INR=18400') && recs.includes('GPay|INR=14900') && recs.length === 2]);
        await pg.fill('#modal .rc-pin[data-t="Cash"][data-c="INR"]', '17700');
        // GPay from two statement screenshots, read by the app and added up.
        const img = path.join(os.tmpdir(), 'tbs-b359-shot.png');
        fs.writeFileSync(img, Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64'));
        const img2 = path.join(os.tmpdir(), 'tbs-b359-two.png'); fs.copyFileSync(img, img2);
        await pg.setInputFiles('#modal [data-upifile="GPay|INR"]', [img, img2]); await pg.waitForTimeout(2500);
        const upi = await pg.evaluate(() => ({ n: document.querySelectorAll('#modal .upi-a').length, on: document.querySelectorAll('#modal .upi-a input:checked').length,
          val: document.querySelector('#modal .rc-pin[data-t="GPay"]').value, cash: document.querySelector('#modal .rc-pin[data-t="Cash"]').value,
          chips: document.querySelectorAll('#modal .upi-head .nf-chip').length }));
        t.push([w + 'px: two GPay screenshots read: 4 amounts, the payment out and the repeated line left unticked (' + JSON.stringify(upi) + ')', upi.n === 4 && upi.on === 2 && upi.chips === 2]);
        t.push([w + 'px: …the ticked total ₹15,500 goes into Counted, and the typed cash count is kept', upi.val === '15500' && upi.cash === '17700']);
        t.push([w + 'px: …with the screenshots, the window fits', await fits(pg)]);
        await pg.screenshot({ path: shot('upi-' + w) });
        const parsed = await pg.evaluate(() => upiAmounts('PhonePe\nReceived from Asha  ₹ 400\nCredited to XXXX1234\nPaid to Auto  - ₹60\nRef 123456789012\n12/06/2026  10:15\nRs.1,250 received'));
        t.push([w + 'px: PhonePe and Paytm wording read too (' + parsed.map(a => (a.on ? '+' : '-') + a.amt).join(' ') + ')', parsed.map(a => (a.on ? '+' : '-') + a.amt).join(' ') === '+400 -60 +1250']);
        await pg.click('#rcPaySave'); await pg.waitForTimeout(2500);
      } else {
        await pg.evaluate(() => reconModal('ev_mb')); await pg.waitForTimeout(500);
      }
      const sug = await pg.evaluate(() => [...document.querySelectorAll('#modal .rc-sug .rc-st')].map(e => e.textContent));
      if (w === 390) {
        t.push([w + 'px: the first suggestion is the exact pair for the ₹700 (' + sug[0] + ')', /exactly the ₹700/.test(sug[0] || '')]);
        t.push([w + 'px: …made of the Western split (₹600 by GPay) and ₹100 change', await pg.evaluate(() => { const s = document.querySelector('#modal .rc-sug'); return /split payment was really paid by GPay: ₹600/.test(s.textContent) && /Change given back in cash: ₹100/.test(s.textContent); })]);
        t.push([w + 'px: the missing books get suggestions (gift)', sug.some(x => /Given away and not recorded: Govardhana/.test(x)) && sug.some(x => /Given away and not recorded: Sri Radha/.test(x))]);
        t.push([w + 'px: Reconcile fits', await fits(pg)]);
        await pg.screenshot({ path: shot('reconcile-' + w), fullPage: false });
        await pg.click('#modal .rc-sug [data-rc="apply"]'); await pg.waitForTimeout(3500);
        st = (await S({ action: 'getState' })).state;
        const wsale = st.sales.find(x => x.saleId === 'S7');
        if (process.env.DBG) quiet(JSON.stringify(wsale), JSON.stringify(st.recon.filter(r => r.kind === 'pay')), await pg.evaluate(() => ($('#toast')||{}).textContent + ' | ' + ($('#modalErr')||{}).textContent), JSON.stringify((st.activity||[]).slice(-3)));
        t.push([w + 'px: the screenshots are kept with the GPay count', (st.recon.find(r => r.kind === 'pay' && r.ptype === 'GPay') || {}).files.split(' ').length === 2]);
        t.push([w + 'px: one tap: the Western sale is now GPay ₹2,500', wsale && wsale.p1type === 'GPay' && Number(wsale.p1amt) === 2500 && !wsale.p2type]);
        t.push([w + 'px: …₹100 change is recorded from the cash box', (st.cash || []).some(c => c.toAcct === 'ev_mb' && Number(c.amt) === -100 && c.purpose === 'RECON')]);
        t.push([w + 'px: …and the cash and GPay gaps are closed', st.recon.filter(r => r.kind === 'pay' && r.status !== 'done').length === 0]);
      } else {
        // The computer: give one book as a gift, send the other to the Lead, the Lead accepts.
        const gi = await pg.evaluate(() => [...document.querySelectorAll('#modal .rc-sug')].findIndex(s => /Given away and not recorded: Govardhana/.test(s.textContent)));
        await pg.evaluate(i => document.querySelectorAll('#modal .rc-sug')[i].querySelector('[data-rc="apply"]').click(), gi); await pg.waitForTimeout(2500);
        st = (await S({ action: 'getState' })).state;
        t.push([w + 'px: one tap records the Govardhana as a gift', st.sales.some(x => x.bookId === 'go_en' && x.p1type === 'Gift') && q('ev_mb', 'go_en') === 0]);
        const srId = st.recon.find(r => r.bookId === 'sr_en').id;
        await pg.evaluate(id => document.querySelector('#modal [data-rc="lead"][data-id="' + id + '"]').click(), srId); await pg.waitForTimeout(2500);
        st = (await S({ action: 'getState' })).state;
        t.push([w + 'px: "I don\'t know" sends the Sri Radha to the Regional Lead', st.recon.find(r => r.id === srId).status === 'lead']);
        t.push([w + 'px: Reconcile fits', await fits(pg)]);
        await pg.screenshot({ path: shot('reconcile-' + w) });
        { const img = path.join(os.tmpdir(), 'tbs-b359-shot.png');
          await pg.setInputFiles('#modal [data-upifile="GPay|INR"]', [img]); await pg.waitForTimeout(2000);
          t.push([w + 'px: a statement screenshot read on the computer, the window fits', (await pg.evaluate(() => document.querySelectorAll('#modal .upi-a').length)) === 3 && await fits(pg)]);
          await pg.screenshot({ path: shot('upi-' + w) }); }
        await pg.evaluate(id => document.querySelector('#modal [data-rc="explain"][data-id="' + id + '"]').click(), srId);
        await pg.fill('#modal [data-say="' + srId + '"] input', 'not found after a second search');
        await pg.evaluate(id => document.querySelector('#modal [data-rc="accept"][data-id="' + id + '"]').click(), srId); await pg.waitForTimeout(2500);
        st = (await S({ action: 'getState' })).state;
        t.push([w + 'px: Universal (as Regional Lead) accepts the count', st.recon.find(r => r.id === srId).status === 'done' && q('ev_mb', 'sr_en') === 0]);
        await pg.evaluate(async () => { await pull(); }); await pg.waitForTimeout(800); await go(pg, 'event', 'rg_md', 'ev_mb');
        t.push([w + 'px: the event line now says Reconciled', await pg.evaluate(() => /Reconciled/.test((document.getElementById('reconBar') || {}).textContent || ''))]);
        // Close Event no longer asks to count again.
        await pg.evaluate(() => { closeModal(); closeModalFor('event'); }); await pg.waitForTimeout(400);
        t.push([w + 'px: Close Event knows the books were counted at close', await pg.evaluate(() => /counted at close/.test(document.querySelector('#modal .m-body').textContent) && !document.querySelector('#modal .cl-in'))]);
        await pg.screenshot({ path: shot('close-' + w) });
      }
      await pg.context().close();
    }
    // The reminder: a seller who sold there is asked when the app opens (live mode shows nothing).
    await S({ action: 'reconPay', location: 'ev_mb', items: [{ ptype: 'Cash', cur: 'INR', expected: 0, counted: 50 }] });
    let pg = await open('owner@example.com', 'The Owner', 390, '');
    t.push(['live app: no Count at Close, Reconcile or reminder', await pg.evaluate(() => { return !document.querySelector('[data-act="closecount"]') && !/Reconcile/.test(($('#modal h3')||{}).textContent||''); })]);
    await pg.context().close();
  } catch (e) { errors.push('test: ' + e.message); }
  await browser.close();
  t.forEach(([n, ok]) => quiet((ok ? 'ok   ' : 'FAIL ') + n));
  errors.forEach(e => quiet('ERR  ' + e));
  const bad = t.filter(x => !x[1]).length + errors.length;
  quiet(bad ? bad + ' failed' : 'all passed');
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
