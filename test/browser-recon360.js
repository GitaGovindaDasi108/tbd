/* Optional, needs Playwright + Chromium: node test/browser-recon360.js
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
const shot = n => path.join(os.tmpdir(), 'tbs-b360-' + n + '.png');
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
    await page.goto('http://app.test/index.html' + (q || '')); await page.waitForTimeout(1500); await page.evaluate(() => { RCFLOW_ON = false; });   // b605: the older Reconcile screens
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
        t.push([w + 'px: the menu has Reconcile under Event Admin, and no separate Count at Close', await pg.evaluate(() => {
          const r = document.querySelector('#sideNav [data-act="reconcile"]'); if (!r || document.querySelector('#sideNav [data-act="closecount"]')) return false;
          const head = r.closest('.sn-items') && r.closest('.sn-items').previousElementSibling; return !!head && /Event Admin/.test(head.textContent); })]);
        await pg.evaluate(() => reconModal('ev_mb')); await pg.waitForTimeout(500);
        t.push([w + 'px: one screen: Books and Money sections together', await pg.evaluate(() => { const h = [...document.querySelectorAll('#modal .cash-sub')].map(e => e.textContent); return h[0] === 'Books' && h[1] === 'Money' && !!document.querySelector('#modal #rcPay') && !!document.querySelector('#modal #ccGo'); })]);
        t.push([w + 'px: the books part lists every title here, with the records and an empty box', await pg.evaluate(() => document.querySelectorAll('#modal .rc-in').length === 5 && [...document.querySelectorAll('#modal .rc-in')].every(i => i.value === ''))]);
        const counted = await pg.evaluate(() => { const o = {}; document.querySelectorAll('#modal .rc-in').forEach(i => { o[i.dataset.book] = Number(i.dataset.exp); }); return o; });
        counted.go_en -= 1; counted.sr_en -= 1;          // two missing, as in Gita's example
        for (const b of Object.keys(counted)) await pg.fill('#modal .rc-in[data-book="' + b + '"]', String(counted[b]));
        await pg.waitForTimeout(200);
        t.push([w + 'px: the differences show as she types (−1 twice)', await pg.evaluate(() => [...document.querySelectorAll('#modal .cl-diff.bad')].map(c => c.textContent).join(',') === '-1,-1' || [...document.querySelectorAll('#modal .cl-diff.bad')].length === 2)]);
        t.push([w + 'px: Reconcile with the book count fits', await fits(pg)]);
        await pg.screenshot({ path: shot('count-' + w) });
        await pg.click('#ccGo'); await pg.waitForTimeout(2500);
        st = (await S({ action: 'getState' })).state;
        t.push([w + 'px: the counted books are at the warehouse at once', q('wh_md', 'go_en') === counted.go_en && q('wh_md', 'sr_en') === counted.sr_en]);
        t.push([w + 'px: one of each missing title stays at the event to reconcile', q('ev_mb', 'go_en') === 1 && q('ev_mb', 'sr_en') === 1 && q('ev_mb', 'adv_en') === 0]);
      }
      await pg.evaluate(async () => { await pull(); }); await pg.waitForTimeout(800);
      await go(pg, 'event', 'rg_md', 'ev_mb');
      t.push([w + 'px: the event shows a Reconcile line', await pg.evaluate(() => /to reconcile/i.test((document.getElementById('reconBar') || {}).textContent || ''))]);
      t.push([w + 'px: b362: the line lists each issue on the page', await pg.evaluate(() => { const l = [...document.querySelectorAll('#reconBar .rb-issue')].map(e => e.textContent);
        return l.some(x => /Govardhana.*1 missing/.test(x)) && l.some(x => /Sri Radha|Seasons/.test(x) && /1 missing/.test(x)); })]);
      t.push([w + 'px: …and fits', await pg.evaluate(() => { const b = document.getElementById('reconBar'); return b.scrollWidth <= b.clientWidth + 1 && document.documentElement.scrollWidth <= innerWidth + 1; })]);
      await pg.screenshot({ path: shot('bar-' + w) });
      if (w === 390) {
        await pg.evaluate(() => reconModal('ev_mb')); await pg.waitForTimeout(500);
        const recs = await pg.evaluate(() => [...document.querySelectorAll('#modal .rc-pin')].map(i => i.dataset.t + '|' + i.dataset.c + '=' + i.dataset.exp));
        t.push([w + 'px: after forwarding, the books part shows only what needs reconciling (2 titles)', await pg.evaluate(() => !document.querySelector('#modal #ccGo') && document.querySelectorAll('#modal .rc-gap[data-id]').length === 2)]);
        t.push([w + 'px: the money lists cash and GPay with the records (' + recs.join(' ') + ')', recs.includes('Cash|INR=18400') && recs.includes('GPay|INR=14900') && recs.length === 2]);
        await pg.fill('#modal .rc-pin[data-t="Cash"][data-c="INR"]', '17700');
        // GPay from two statement screenshots, read by the app and added up.
        const img = path.join(os.tmpdir(), 'tbs-b359-shot.png');
        fs.writeFileSync(img, Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64'));
        const img2 = path.join(os.tmpdir(), 'tbs-b359-two.png'); fs.copyFileSync(img, img2);
        await pg.setInputFiles('#modal [data-upifile="GPay|INR"]', [img, img2]); await pg.waitForTimeout(2500);
        const upi = await pg.evaluate(() => ({ n: document.querySelectorAll('#modal .upi-a').length, on: document.querySelectorAll('#modal .upi-a input:checked').length,
          val: document.querySelector('#modal .rc-pin[data-t="GPay"]').value, cash: document.querySelector('#modal .rc-pin[data-t="Cash"]').value,
          chips: document.querySelectorAll('#modal .upi-head .nf-chip').length }));
        t.push([w + 'px: two GPay screenshots read by the server: 5 amounts (Rahul\'s two look-alike payments both kept, ticked), the payment out and the repeated one left unticked (' + JSON.stringify(upi) + ')', upi.n === 5 && upi.on === 3 && upi.chips === 2]);
        t.push([w + 'px: …sent to Cloudflare\'s reader as JPEG pictures (' + aiSeen[0] + ')', aiCalls === 2 && /^@cf\/mistralai\/mistral-small-3\.1-24b-instruct data:image\/jpeg;base64/.test(aiSeen[0])]);
        t.push([w + 'px: …the ticked total ₹18,000 goes into Counted, and the typed cash count is kept', upi.val === '18000' && upi.cash === '17700']);
        t.push([w + 'px: …with the screenshots, the window fits', await fits(pg)]);
        t.push([w + 'px: b366: amounts matched one for one: ₹2,500 ×2 missing in the app, ₹1,900 fewer in the screenshots, ₹13,000 matched', await pg.evaluate(() => {
          const f = [...document.querySelectorAll('#modal .upi-flag')].map(e => e.textContent.replace(/\s+/g, ' '));
          return f.length === 2 && f.some(x => /₹2,500: 0 in the app, 2 in the screenshots · 2 missing in the app/.test(x))
            && f.some(x => /₹1,900: 1 in the app, 0 in the screenshots · 1 fewer in the screenshots/.test(x))
            && /1 payment matched/.test(document.querySelector('#modal .upi-sub').textContent); })]);
        await pg.locator('#modal .upi-box').first().screenshot({ path: shot('upicheck-' + w) });
        const dupT = await pg.evaluate(() => {
          // b365 fix: two real look-alike payments in one picture are both kept; only the overlap strip between pieces is dropped.
          const a = { amt: 400, who: 'Asha', when: '6 Dec, 10:05 am' }, b = { amt: 250, who: 'Ravi', when: '' };
          const one = upiOverlap([], [a, a, b], 2);
          const seam = upiOverlap([b, a, a], [a, a, { amt: 90, who: 'X', when: '' }], 2);
          return { one, seam };
        });
        t.push([w + 'px: b365 fix: the same person paying the same amount twice in one picture is kept twice; only a 2-row seam is dropped (' + JSON.stringify(dupT) + ')', dupT.one === 0 && dupT.seam === 2]);
        const wn = await pg.evaluate(() => {
          const keep = STATE.sales;
          // Gita's example: five ₹2,500 sales in the app, only three ₹2,500 payments in the screenshots.
          STATE.sales = [2500, 2500, 400, 2500, 2500, 2500].map((a, i) => ({ saleId: 'x' + i, location: 'ev_x', bookId: 'sr_en', ts: '2026-12-06T10:0' + i + ':00Z', p1type: 'GPay', p1cur: 'INR', p1amt: a }));
          const mk = l => ({ amts: l.map(a => ({ amt: a, on: true, sign: '+', shot: 1, line: '' })) });
          const short = upiWinnow('ev_x', 'GPay', 'INR', mk([2500, 400, 2500, 2500]));
          const all = upiWinnow('ev_x', 'GPay', 'INR', mk([400, 2500, 2500, 2500, 2500, 2500]));
          STATE.sales = keep;
          return { off: short.off.map(r => r.amt + ':' + r.app + '/' + r.shot), m: short.matched, allOff: all.off.length };
        });
        t.push([w + 'px: b366: two fewer ₹2,500 payments are flagged; when all match, nothing is (' + JSON.stringify(wn) + ')', wn.off.length === 1 && wn.off[0] === '2500:5/3' && wn.m === 4 && wn.allOff === 0]);
        const seam = await pg.evaluate(() => ({
          // b369: the copy cut by the edge is read with half the name and no time: still the same payment.
          cut: upiOverlap([{ amt: 250, who: 'Asha', when: '' }, { amt: 500, who: 'Ravi Kumar', when: '6 Dec, 10:05 am' }], [{ amt: 500, who: 'Ravi', when: '' }, { amt: 90, who: 'X', when: '' }], 3),
          other: upiOverlap([{ amt: 500, who: 'Ravi Kumar', when: '6 Dec, 10:05 am' }], [{ amt: 500, who: 'Asha Devi', when: '6 Dec, 10:05 am' }], 3),
          clock: upiOverlap([{ amt: 500, who: 'Ravi', when: '10:05' }], [{ amt: 500, who: 'Ravi', when: '10:15' }], 3) }));
        t.push([w + 'px: b369: a seam copy read with half the name and no time is caught; a different name or time is not (' + JSON.stringify(seam) + ')', seam.cut === 1 && seam.other === 0 && seam.clock === 0]);
        await pg.fill('#modal [data-upiname]', 'Madhavi Dasi'); await pg.fill('#modal [data-upinew]', '750');
        await pg.click('#modal [data-upiadd]'); await pg.waitForTimeout(300);
        t.push([w + 'px: b369: a payment added by hand carries its name', await pg.evaluate(() => [...document.querySelectorAll('#modal .upi-a')].some(e => /₹750/.test(e.textContent) && /Madhavi Dasi/.test(e.textContent))
          && document.querySelector('#modal .rc-pin[data-t="GPay"]').value === '18750')]);
        t.push([w + 'px: b369: the name and amount boxes fit', await fits(pg)]);
        await pg.locator('#modal .upi-box').first().screenshot({ path: shot('upiadd-' + w) });
        { const box = '#modal .upi-a:has-text("Madhavi Dasi") input'; await pg.click(box); await pg.waitForTimeout(300); }
        // b370: 🗑 on a screenshot not saved yet takes it and its amounts away (the repeated ₹13,000 of screenshot 2).
        t.push([w + 'px: b370: each screenshot has a 🗑', await pg.evaluate(() => document.querySelectorAll('#modal .upi-head .f-del').length === 2)]);
        await pg.click('#modal .upi-head [data-upidel="1"]'); await pg.waitForTimeout(300);
        t.push([w + 'px: b370: …it asks first', await pg.evaluate(() => /Delete the screenshot/.test((document.querySelector('.sure-ov') || {}).textContent || ''))]);
        await pg.click('.sure-ov [data-sure="1"]'); await pg.waitForTimeout(400);
        const afterDel = await pg.evaluate(() => ({ chips: document.querySelectorAll('#modal .upi-head .nf-chip').length, n: document.querySelectorAll('#modal .upi-a').length,
          val: document.querySelector('#modal .rc-pin[data-t="GPay"]').value, cash: document.querySelector('#modal .rc-pin[data-t="Cash"]').value }));
        t.push([w + 'px: b370: …then screenshot 2 and its one amount are gone, the total and the typed cash stay (' + JSON.stringify(afterDel) + ')', afterDel.chips === 1 && afterDel.n === 5 && afterDel.val === '18000' && afterDel.cash === '17700']);
        t.push([w + 'px: b370: with the 🗑 buttons, the window fits', await fits(pg)]);
        await pg.locator('#modal .upi-box').first().screenshot({ path: shot('upidel-' + w) });
        await pg.screenshot({ path: shot('upi-' + w) });
        await pg.click('#rcPaySave'); await pg.waitForTimeout(2500);
      } else {
        await pg.evaluate(() => reconModal('ev_mb')); await pg.waitForTimeout(500);
      }
      if (w === 390) {
        st = (await S({ action: 'getState' })).state;
        t.push([w + 'px: no suggestions any more, only what needs reconciling', await pg.evaluate(() => !document.querySelector('#modal .rc-sug') && !/might explain/.test(document.querySelector('#modal .m-body').textContent)
          && [...document.querySelectorAll('#modal .rc-sub')].filter(e => !/Cash handed over/.test(e.textContent)).length === 2)]);
        t.push([w + 'px: the cash gap (₹700 short) is listed to reconcile', await pg.evaluate(() => [...document.querySelectorAll('#modal .rc-gap')].some(g => /Cash/.test(g.textContent) && /700 short/.test(g.textContent)))]);
        t.push([w + 'px: the screenshot left is kept with the GPay count', (st.recon.find(r => r.kind === 'pay' && r.ptype === 'GPay') || {}).files.split(' ').length === 1]);
        // b370: 🗑 on a screenshot kept with the saved count.
        await pg.click('#modal .rc-gap [data-rcfdel]'); await pg.waitForTimeout(300);
        await pg.click('.sure-ov [data-sure="1"]'); await pg.waitForTimeout(2500);
        st = (await S({ action: 'getState' })).state;
        { const g = st.recon.find(r => r.kind === 'pay' && r.ptype === 'GPay') || {};
          t.push([w + 'px: b370: 🗑 deletes a saved screenshot; the counted amount stays (' + JSON.stringify({ files: g.files, counted: g.counted }) + ')', g.files === '' && g.counted === 18000
            && await pg.evaluate(() => !document.querySelector('#modal .rc-gap [data-rcfdel]'))]); }
        t.push([w + 'px: Reconcile fits', await fits(pg)]);
        await pg.screenshot({ path: shot('reconcile-' + w), fullPage: false });
        const cashId = st.recon.find(r => r.kind === 'pay' && r.ptype === 'Cash').id;
        t.push([w + 'px: b363: no "Explain in words" on any gap', await pg.evaluate(() => !document.querySelector('#modal [data-rc="explain"]') && !document.querySelector('#modal .rc-say'))]);
        t.push([w + 'px: b363: one general Notes box, with photos', await pg.evaluate(() => !!document.querySelector('#modal #rcNote') && !!document.querySelector('#modal #rcNote + .nf-box'))]);
        await pg.fill('#modal #rcNote', 'Western sale was GPay; ₹100 change given back');
        await pg.click('#rcNoteSave'); await pg.waitForTimeout(2500);
        st = (await S({ action: 'getState' })).state;
        t.push([w + 'px: b363: the notes are saved with the event', (st.recon.find(r => r.location === 'ev_mb' && r.kind === 'note') || {}).note === 'Western sale was GPay; ₹100 change given back']);
        await pg.evaluate(() => reconModal('ev_mb')); await pg.waitForTimeout(400);
        t.push([w + 'px: b363: …and shown again when Reconcile opens', await pg.evaluate(() => /₹100 change/.test(document.querySelector('#modal #rcNote').value))]);
        t.push([w + 'px: b363: Reconcile with notes fits', await fits(pg)]);
        t.push([w + 'px: b367: no buttons on the issues (informational only)', await pg.evaluate(() => !document.querySelector('#modal .rc-gap button:not(.f-del)') && !document.querySelector('#modal [data-rc]'))]);
        await pg.click('#rcFlag'); await pg.waitForTimeout(2500);
        st = (await S({ action: 'getState' })).state;
        t.push([w + 'px: b367: 🚩 Flag marks the event flagged, with who flagged it', (st.recon.find(r => r.location === 'ev_mb' && r.kind === 'note') || {}).answer === 'flagged'
          && await pg.evaluate(() => /Flagged/.test(document.querySelector('#modal .rc-flag').textContent) && /Remove flag/.test(document.querySelector('#rcFlag').textContent))]);
        t.push([w + 'px: b367: …the line at the top says Flagged', await pg.evaluate(() => /Flagged/.test((document.getElementById('reconBar') || {}).textContent || ''))]);
        t.push([w + 'px: b367: …and the notes are kept on the same row', (st.recon.find(r => r.location === 'ev_mb' && r.kind === 'note') || {}).note === 'Western sale was GPay; ₹100 change given back']);
        t.push([w + 'px: b367: Reconcile with the flag fits', await fits(pg)]);
        await pg.locator('#modal .rc-flag').screenshot({ path: shot('flag-' + w) });
        await pg.click('#rcFlag'); await pg.waitForTimeout(2500);
        st = (await S({ action: 'getState' })).state;
        t.push([w + 'px: b367: Remove flag takes it off', (st.recon.find(r => r.location === 'ev_mb' && r.kind === 'note') || {}).answer === '']);
        // The inventory team sees the books only.
        await pg.evaluate(() => { STATE.inventoryOnly = true; reconModal('ev_mb'); }); await pg.waitForTimeout(400);
        t.push([w + 'px: the inventory team sees the books and never the money', await pg.evaluate(() => !document.querySelector('#modal #rcPay') && !/Money/.test([...document.querySelectorAll('#modal .cash-sub')].map(e => e.textContent).join()) && document.querySelectorAll('#modal .rc-gap').length === 2)]);
        await pg.evaluate(() => { STATE.inventoryOnly = false; });
      } else {
        // The computer: a second event, money saved without counting any books.
        await S({ action: 'createEvent', eventId: 'ev_two', name: 'Harinam Night', regionId: 'rg_md' });
        await S({ action: 'transferMulti', moves: [{ from: 'wh_md', to: 'ev_two', bookId: 'adv_en', qty: 3 }] });
        await S({ action: 'sell', saleId: 'T1', location: 'ev_two', bookId: 'adv_en', legs: [{ type: 'Cash', cur: 'INR', amt: 400 }], by: 'Madhu Krishna' });
        await pg.evaluate(async () => { await pull(); }); await pg.waitForTimeout(800); await go(pg, 'event', 'rg_md', 'ev_two');
        await pg.evaluate(() => reconModal('ev_two')); await pg.waitForTimeout(500);
        await pg.fill('#modal .rc-pin[data-t="Cash"][data-c="INR"]', '400');
        await pg.click('#rcPaySave'); await pg.waitForTimeout(2500);
        st = (await S({ action: 'getState' })).state;
        t.push([w + 'px: the money is saved without typing any book counts', st.recon.some(r => r.location === 'ev_two' && r.kind === 'pay' && r.status === 'done') && !st.recon.some(r => r.location === 'ev_two' && r.kind === 'count') && q('ev_two', 'adv_en') === 2]);
        await pg.evaluate(() => closeModal()); await go(pg, 'event', 'rg_md', 'ev_mb');
        await pg.evaluate(() => reconModal('ev_mb')); await pg.waitForTimeout(500);
        // b367: an issue resolves when the records cover it: the missing Govardhana was a gift nobody recorded.
        await S({ action: 'sell', saleId: 'G1', location: 'ev_mb', bookId: 'go_en', legs: [{ type: 'Gift', cur: 'INR', amt: 0 }], by: 'Madhu Krishna' });
        await pg.evaluate(async () => { closeModal(); await pull(); }); await pg.waitForTimeout(800); await go(pg, 'event', 'rg_md', 'ev_mb');
        await pg.evaluate(() => reconModal('ev_mb')); await pg.waitForTimeout(500);
        t.push([w + 'px: b367: once the gift is recorded, the Govardhana shows as resolved', await pg.evaluate(() => [...document.querySelectorAll('#modal .rc-gap')].some(g => /Govardhana/.test(g.textContent) && /resolved/.test(g.textContent)))]);
        t.push([w + 'px: b362: …and drops off the list at the top at once', await pg.evaluate(() => { const l = [...document.querySelectorAll('#reconBar .rb-issue')].map(e => e.textContent);
          return l.length > 0 && !l.some(x => /Govardhana/.test(x)); })]);
        t.push([w + 'px: Reconcile fits', await fits(pg)]);
        await pg.screenshot({ path: shot('reconcile-' + w) });
        { const img = path.join(os.tmpdir(), 'tbs-b359-shot.png');
          await pg.setInputFiles('#modal [data-upifile="GPay|INR"]', [img]); await pg.waitForTimeout(2000);
          t.push([w + 'px: a statement screenshot read on the computer, the window fits', (await pg.evaluate(() => document.querySelectorAll('#modal .upi-a').length)) === 4 && await fits(pg)]);
          await pg.screenshot({ path: shot('upi-' + w) }); }
        await S({ action: 'sell', saleId: 'G2', location: 'ev_mb', bookId: 'sr_en', legs: [{ type: 'Gift', cur: 'INR', amt: 0 }], by: 'Madhu Krishna' });
        // A fresh money count that matches the records.
        await pg.evaluate(async () => { closeModal(); await pull(); }); await pg.waitForTimeout(800); await go(pg, 'event', 'rg_md', 'ev_mb');
        await pg.evaluate(() => reconModal('ev_mb')); await pg.waitForTimeout(500);
        await pg.evaluate(() => document.querySelectorAll('#modal .rc-pin').forEach(i => { i.value = i.dataset.exp; }));
        await pg.click('#rcPaySave'); await pg.waitForTimeout(2500);
        await pg.evaluate(async () => { closeModal(); await pull(); }); await pg.waitForTimeout(800); await go(pg, 'event', 'rg_md', 'ev_mb');
        t.push([w + 'px: the event line now says Reconciled', await pg.evaluate(() => /Reconciled/.test((document.getElementById('reconBar') || {}).textContent || ''))]);
        // Close Event no longer asks to count again.
        await pg.evaluate(() => { closeModal(); closeModalFor('event'); }); await pg.waitForTimeout(400);
        t.push([w + 'px: Close Event knows the books were counted at close', await pg.evaluate(() => /counted at close/.test(document.querySelector('#modal .m-body').textContent) && !document.querySelector('#modal .cl-in'))]);
        await pg.screenshot({ path: shot('close-' + w) });
      }
      await pg.context().close();
    }
    // The Inventory role (b360): books only, at phone width.
    await O({ action: 'peopleAdd', email: 'ivan@example.com', name: 'Ivan', role: 'IN', placeId: 'rg_md' });
    await S({ action: 'createEvent', eventId: 'ev_inv', name: 'Gita Jayanti', regionId: 'rg_md' });
    await S({ action: 'transferMulti', moves: [{ from: 'wh_md', to: 'ev_inv', bookId: 'adv_en', qty: 2 }] });
    {
      const ip = await open('ivan@example.com', 'Ivan', 390, '?practice');
      await go(ip, 'event', 'rg_md', 'ev_inv');
      const v = await ip.evaluate(() => ({ inv: invOnly(), rec: !!document.querySelector('#sideNav [data-act="reconcile"]'),
        cash: !!document.querySelector('#sideNav [data-act="cash"]'), sell: [...document.querySelectorAll('.sell-btn')].filter(b => !b.disabled).length }));
      t.push(['Inventory (phone): Reconcile in the menu, no Track Cash, no Sell (' + JSON.stringify(v) + ')', v.inv && v.rec && !v.cash && v.sell === 0]);
      await ip.evaluate(() => reconModal('ev_inv')); await ip.waitForTimeout(500);
      t.push(['Inventory: Reconcile shows the books to count and forward, and no money', await ip.evaluate(() => !!document.querySelector('#modal #ccGo') && !document.querySelector('#modal #rcPay'))]);
      t.push(['Inventory: the window fits', await fits(ip)]);
      await ip.screenshot({ path: shot('inventory-390') });
      await ip.fill('#modal .rc-in[data-book="adv_en"]', '2'); await ip.click('#ccGo'); await ip.waitForTimeout(2500);
      st = (await S({ action: 'getState' })).state;
      t.push(['Inventory: forwards the books to the warehouse', q('ev_inv', 'adv_en') === 0]);
      await ip.context().close();
    }
    // The reminder: a seller who sold there is asked when the app opens (live mode shows nothing).
    await S({ action: 'reconPay', location: 'ev_mb', items: [{ ptype: 'Cash', cur: 'INR', expected: 0, counted: 50 }] });
    let pg = await open('owner@example.com', 'The Owner', 390, '');
    t.push(['live app: no Reconcile or reminder', await pg.evaluate(() => { return !document.querySelector('[data-act="closecount"]') && !/Reconcile/.test(($('#modal h3')||{}).textContent||''); })]);
    await pg.context().close();
  } catch (e) { errors.push('test: ' + e.message); }
  await browser.close();
  t.forEach(([n, ok]) => quiet((ok ? 'ok   ' : 'FAIL ') + n));
  errors.forEach(e => quiet('ERR  ' + e));
  const bad = t.filter(x => !x[1]).length + errors.length;
  quiet(bad ? bad + ' failed' : 'all passed');
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
