/* Optional, needs Playwright + Chromium: node test/browser-b354.js
   b356 (Gita, 6 Dec): photos and files on every note (live); the devotee
   receiving a shipping company's books (live); itemized boxes on transfers
   and Add Stock (practice); reimbursements fixed, Due and Fulfilled side by
   side (practice). */
const { chromium } = (()=>{ try{ return require('playwright'); }catch(e){
  return require(require('child_process').execSync('npm root -g').toString().trim()+'/playwright'); } })();
const fs = require('fs'), path = require('path'), os = require('os');
const ROOT = path.join(__dirname, '..');
require('child_process').execFileSync(process.execPath, [path.join(ROOT, 'server', 'build.cjs')], { stdio: 'ignore' });
const shot = n => path.join(os.tmpdir(), 'tbs-b356-' + n + '.png');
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
  await O({ action: 'createRegion', regionId: 'rg_b', whLoc: 'wh_b', name: 'Mayapur', currencies: 'INR,USD', season: SA });
  const st0 = (await O({ action: 'getState', season: SA })).state;
  const BIG = st0.books.filter(b => (b.cat || 'big') === 'big').map(b => b.id), AOTM = st0.books.filter(b => b.cat === 'aotm').map(b => b.id);
  await O({ action: 'setStockBulk', location: 'wh_in', items: [{ bookId: BIG[1], qty: 30 }, { bookId: AOTM[0], qty: 200 }], override: true, season: SA });
  // A printing on the first title, so its costs follow the books (b321).
  await O({ action: 'adjustStockBulk', location: 'wh_in', items: [{ bookId: BIG[0], delta: 100 }], override: true, season: SA, movePrefix: 'Mprint1' });
  await O({ action: 'expSave', id: 'Xprint1', kind: 'record', location: 'rg_in', date: '2026-11-01', desc: 'Printing', cur: 'INR', amt: 10000,
    category: 'Other', receipts: [], payTo: {}, forEmail: '*general', by: 'The Owner', bookLink: { k: 'print', src: 'm:Mprint1', shares: {} } });
  // A reimbursement put on 10 books, half of which then move on (b356: it stays 400 for the person).
  await O({ action: 'transferMulti', moves: [{ from: 'wh_in', to: 'wh_b', bookId: BIG[0], qty: 10 }], movePrefix: 'Mrb01', season: SA });
  const rx = await O({ action: 'expSave', id: 'Xrick1', kind: 'reimburse', location: 'rg_b', date: '2026-12-01', desc: 'Rickshaws', cur: 'INR', amt: 400,
    category: 'Shipping', receipts: [], payTo: { phone: '+91 1' }, method: 'Cash', reimbCur: 'INR', by: 'The Owner', bookLink: { k: 'tx', src: 'm:Mrb01' } });
  await O({ action: 'transferMulti', moves: [{ from: 'wh_b', to: 'wh_in', bookId: BIG[0], qty: 5 }], movePrefix: 'Mrb02', season: SA });
  await O({ action: 'expSave', id: 'Xtaxi1', kind: 'reimburse', location: 'rg_in', date: '2026-12-02', desc: 'Taxi to the hall', cur: 'INR', amt: 250,
    category: 'Other', receipts: [], payTo: { phone: '+91 1' }, method: 'Cash', reimbCur: 'INR', by: 'The Owner' });
  await O({ action: 'expMark', id: 'Xtaxi1', status: 'paid', note: '', paidOn: '2026-12-03' });
  const t = [], errors = [];
  t.push(['(set-up: a reimbursement on moving books is saved: ' + (rx.ok ? 'ok' : rx.error) + ')', rx.ok]);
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
  const png = path.join(os.tmpdir(), 'tbs-b356-photo.png');
  fs.writeFileSync(png, Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64'));
  let n = 0;
  try {
    for (const w of [390, 1150]) {
      n++;
      // ---- LIVE: transfer with a shipping company: receiver + a photo on the note ----
      let pg = await open('owner@example.com', 'The Owner', w);
      await go(pg, 'region', 'rg_in', 'wh_in');
      await pg.evaluate(() => transferStockModal({ fromLoc: 'wh_in', toLoc: 'wh_b' })); await pg.waitForTimeout(1500);
      await pg.selectOption('#xfTravel', 'travel'); await pg.waitForTimeout(400);
      t.push([w + 'px live (b357): the box question is on the live app too', !!(await pg.$('#xfPack'))]);
      await pg.selectOption('#xfCourier', 'shipping'); await pg.waitForTimeout(200);
      t.push([w + 'px live: Shipping Company asks for the receiving devotee and their phone', await pg.evaluate(() => !!document.querySelector('#xfShipping [data-k="receiver"]') && !!document.querySelector('#xfShipping [data-k="receiverPhone"]'))]);
      await pg.fill('#xfShipping [data-k="receiver"]', 'Radha Dasi');
      await pg.fill('#xfShipping [data-k="receiverPhone"]', '+919876543210');
      const noteIn = '#xfBody input[data-k="note"]';
      t.push([w + 'px live: the transfer note has "📎 Add photo or file"', await pg.evaluate(s => { const i = document.querySelector(s); return !!i && !!i.parentNode.querySelector('.nf-add'); }, noteIn)]);
      await pg.fill(noteIn, 'Two cartons');
      await pg.setInputFiles('#xfBody .nf-add input[type="file"]', png); await pg.waitForTimeout(1500);
      const nv = await pg.evaluate(s => document.querySelector(s).value, noteIn);
      t.push([w + 'px live: …the photo is kept and named in the note (' + nv + ')', /^Two cartons \[📎n_[a-z0-9]+\]$/.test(nv)]);
      t.push([w + 'px live: …and shows as a chip under the note', await pg.evaluate(() => document.querySelectorAll('#xfBody .nf-box .nf-chip').length === 1)]);
      t.push([w + 'px live: …the transfer window fits', await fits(pg)]);
      await pg.screenshot({ path: shot('xfer-live-' + w) });
      await pg.fill('#xfBody .xf-in[data-book="' + BIG[1] + '"]', '3');
      await pg.click('#xfGo'); await pg.waitForFunction(() => /Label Your Boxes/.test(($('#modal h3')||{}).textContent||''), null, { timeout: 10000 }).catch(() => {}); await pg.waitForTimeout(300);
      let st = (await O({ action: 'getState', season: SA })).state;
      const sh = st.shipments.filter(x => x.toRegion === 'rg_b' && x.receiver === 'Radha Dasi').pop();
      t.push([w + 'px live: the shipment keeps the receiver and phone', !!sh && sh.receiverPhone === '+919876543210' && /\[📎n_/.test(sh.note)]);
      // The card and the transit report.
      await go(pg, 'region', 'rg_b', 'wh_b'); await pg.evaluate(async () => { await pull(); }); await pg.waitForTimeout(800);
      await pg.evaluate(() => shipmentsModal()); await pg.waitForTimeout(500);
      await pg.evaluate(id => { const d = document.querySelector('#modal details[data-sh="' + id + '"]'); if (d) d.open = true; }, sh && sh.shipId);
      await pg.waitForTimeout(300);
      const card = await pg.evaluate(id => { const d = document.querySelector('#modal [data-sh="' + id + '"]'); return d ? { t: d.textContent, chip: !!d.querySelector('.nf-chip') } : null; }, sh && sh.shipId);
      t.push([w + 'px live: the shipment card shows "Receiving: Radha Dasi" and the note\'s photo as a chip', !!card && /Receiving: Radha Dasi/.test(card.t) && card.chip && !/\[📎/.test(card.t)]);
      t.push([w + 'px live: …the list fits', await fits(pg)]);
      await pg.screenshot({ path: shot('card-live-' + w) });
      await pg.evaluate(() => document.querySelector('#modal .nf-chip').click()); await pg.waitForTimeout(1200);
      t.push([w + 'px live: tapping the chip opens the photo', await pg.evaluate(() => !!document.querySelector('.nf-ov img.nf-img'))]);
      await pg.screenshot({ path: shot('photo-live-' + w) });
      await pg.evaluate(() => document.querySelector('.nf-ov').remove());
      const rep = await pg.evaluate(id => transitReport((STATE.shipments||[]).filter(x=>x.shipId===id), new Set([id]), {}), sh && sh.shipId);
      t.push([w + 'px live: the transit report has the receiver', /Receiving: Radha Dasi \+919876543210/.test(rep)]);
      // A sale's comments carry a photo too.
      await pg.evaluate(() => closeModal());
      await go(pg, 'region', 'rg_in', 'wh_in');
      await pg.evaluate(id => saleModal({bookId:id}), BIG[0]).catch(() => {}); await pg.waitForTimeout(500);
      t.push([w + 'px live: a sale\'s Comments has "📎 Add photo or file"', await pg.evaluate(() => { const i = document.querySelector('#ccomments'); return !!i && !!i.parentNode.querySelector('.nf-add'); })]);
      t.push([w + 'px live: …the sale window fits', await fits(pg)]);
      await pg.context().close();

      // ---- PRACTICE: itemized boxes on a transfer ----
      pg = await open('owner@example.com', 'The Owner', w, '?practice');
      await go(pg, 'region', 'rg_in', 'wh_in');
      await pg.evaluate(() => transferStockModal({ fromLoc: 'wh_in', toLoc: 'wh_b' })); await pg.waitForTimeout(1500);
      await pg.selectOption('#xfTravel', 'travel'); await pg.waitForTimeout(400);
      t.push([w + 'px practice: "How are the books being shipped?" Individual Books / Itemized Boxes', await pg.evaluate(() => !!$('#xfPack') && [...$('#xfPack').options].map(o => o.textContent).join('|') === 'Individual Books|Itemized Boxes')]);
      await pg.selectOption('#xfCourier', 'shipping'); await pg.waitForTimeout(200);
      await pg.selectOption('#xfPack', 'boxes'); await pg.waitForTimeout(400);
      const row0 = await pg.evaluate(() => { const p = document.querySelector('#xfBoxes .bx-per'); return { v: p.value, dis: p.disabled, kind: document.querySelector('#xfBoxes .bx-kind').value, cat: document.querySelector('#xfBoxes .bx-cat').value }; });
      t.push([w + 'px practice: a single-type box of Big Books starts at 12, not editable', row0.cat === 'single' && row0.kind === 'big' && row0.v === '12' && row0.dis]);
      await pg.selectOption('#xfBoxes .bx-book', BIG[0]); await pg.fill('#xfBoxes .bx-n', '3'); await pg.waitForTimeout(200);
      t.push([w + 'px practice: 3 boxes of 12 = 36 books', await pg.evaluate(() => /3 boxes · 36 books/.test($('#xfBoxes .bx-res').textContent))]);
      await pg.check('#xfBoxes .bx-nsb'); await pg.waitForTimeout(200);
      t.push([w + 'px practice: "Non-standard box" makes the 12 editable', await pg.evaluate(() => !$('#xfBoxes .bx-per').disabled)]);
      await pg.fill('#xfBoxes .bx-per', '10'); await pg.waitForTimeout(150);
      // An Adventures single box (40) and a mixed box.
      await pg.click('#xfBoxes .bx-add[data-cat="single"]'); await pg.waitForTimeout(200);
      await pg.selectOption('#xfBoxes .bx-row[data-i="1"] .bx-kind', 'aotm'); await pg.waitForTimeout(200);
      t.push([w + 'px practice: Adventures boxes are 40', await pg.evaluate(() => $('#xfBoxes .bx-row[data-i="1"] .bx-per').value === '40')]);
      await pg.selectOption('#xfBoxes .bx-row[data-i="1"] .bx-book', AOTM[0]); await pg.fill('#xfBoxes .bx-row[data-i="1"] .bx-n', '2');
      await pg.click('#xfBoxes .bx-add[data-cat="mixed"]'); await pg.waitForTimeout(200);
      await pg.selectOption('#xfBoxes .bx-row[data-i="2"] .bx-mb', BIG[1]); await pg.fill('#xfBoxes .bx-row[data-i="2"] .bx-mq', '4');
      await pg.click('#xfBoxes .bx-row[data-i="2"] .bx-madd'); await pg.waitForTimeout(200);
      await pg.selectOption('#xfBoxes .bx-row[data-i="2"] .bx-mb[data-j="1"]', AOTM[0]); await pg.fill('#xfBoxes .bx-row[data-i="2"] .bx-mq[data-j="1"]', '6'); await pg.waitForTimeout(200);
      const sum = await pg.evaluate(() => ({ s: $('#xfBoxes .bx-sum').textContent, labs: [...document.querySelectorAll('#xfBoxes .bx-lab')].map(e => e.textContent), moved: $('#footValue').textContent }));
      t.push([w + 'px practice: totals: 6 boxes, 30 + 80 + 10 = 120 books (' + sum.s.replace(/\s+/g, ' ').trim() + ')', /6 boxes · 120 books will arrive/.test(sum.s) && sum.moved === '120']);
      t.push([w + 'px practice: box numbers: Big Books 1–3, Adventures 4–5, mixed 6 (' + sum.labs.join(' / ') + ')', sum.labs.length === 3 && /^Boxes 1–3: .* · 10 each$/.test(sum.labs[0]) && /^Boxes 4–5: .* · 40 each$/.test(sum.labs[1]) && /^Box 6 \(mixed\): .* 4, .* 6$/.test(sum.labs[2])]);
      t.push([w + 'px practice: …the reminder to label each box is shown', await pg.evaluate(() => /Please visibly label each box with the number shown/.test($('#xfBoxes').textContent))]);
      t.push([w + 'px practice: …the box window fits', await fits(pg)]);
      await pg.screenshot({ path: shot('boxes-' + w), fullPage: true });
      await pg.click('#xfGo'); await pg.waitForFunction(() => /Label Your Boxes/.test(($('#modal h3')||{}).textContent||''), null, { timeout: 10000 }).catch(() => {}); await pg.waitForTimeout(300);
      t.push([w + 'px practice: after sending, "Label Your Boxes" lists the numbers', await pg.evaluate(() => /Label Your Boxes/.test(($('#modal h3')||{}).textContent||'') && document.querySelectorAll('#modal .bx-lab').length === 3)]);
      t.push([w + 'px practice: …and fits', await fits(pg)]);
      await pg.screenshot({ path: shot('labels-' + w) });
      st = (await O({ action: 'getState', season: SA })).state;
      const bx = st.shipments.filter(x => x.boxes && x.boxes.length).pop();
      t.push([w + 'px practice: the shipment carries 30 + 4, 80 + 6 books and its 6 boxes', !!bx && bx.manifest[BIG[0]] === 30 && bx.manifest[BIG[1]] === 4 && bx.manifest[AOTM[0]] === 86 && bx.boxes[bx.boxes.length - 1].to === 6]);
      await pg.evaluate(() => closeModal());

      // ---- PRACTICE: Add Stock, not there yet, itemized boxes ----
      await pg.evaluate(() => addStockModal({ loc: 'wh_in' })); await pg.waitForTimeout(800);
      await pg.selectOption('#spWhere', 'transit'); await pg.waitForTimeout(400);
      await pg.selectOption('#spPack', 'boxes'); await pg.waitForTimeout(400);
      await pg.selectOption('#spBoxes .bx-book', BIG[0]); await pg.fill('#spBoxes .bx-n', '2'); await pg.waitForTimeout(200);
      t.push([w + 'px practice: Add Stock with boxes: 2 × 12 = 24 coming', await pg.evaluate(() => $('#footValue').textContent === '24')]);
      t.push([w + 'px practice: …fits', await fits(pg)]);
      await pg.screenshot({ path: shot('addstock-' + w) });
      await pg.fill('#spSource', 'BBT');
      await pg.selectOption('#spCourier', 'shipping'); await pg.waitForTimeout(200);
      await pg.click('#spSave'); await pg.waitForTimeout(2000);
      st = (await O({ action: 'getState', season: SA })).state;
      t.push([w + 'px practice: …saved as 24 books in 2 boxes', st.shipments.some(x => x.origin === 'BBT' && x.manifest[BIG[0]] === 24 && x.boxes.length === 1 && x.boxes[0].to === 2)]);
      await pg.evaluate(() => closeModal());

      // ---- PRACTICE: reimbursements ----
      await pg.evaluate(() => finGo('reimb', '')); await pg.waitForTimeout(2500);
      const rb = await pg.evaluate(() => {
        const L = finExpList(), x = L.find(y => y.id === 'Xrick1');
        return { exp: x && x.amt, fix: x && rbFix(x).amt, body: ($('#fpBody')||{}).textContent || '', cols: document.querySelectorAll('#fpBody .rb-two .rb-col').length,
                 tab: [...document.querySelectorAll('#fpBody .fin-tab')].map(b => b.textContent.trim()) };
      });
      t.push([w + 'px practice: the expense side moves with the books (' + rb.exp + ' INR left here), the reimbursement stays 400', rb.exp < 400 && rb.fix === 400]);
      t.push([w + 'px practice: …the half that moved is a cost there, not a second thing to pay back', await pg.evaluate(() => finExpList().filter(y => y.kind === 'reimburse' && /^Xrick1/.test(y.id)).length === 1 && finExpTotals(finExpList()).dueN === 1)]);
      t.push([w + 'px practice: …the "Waiting to be paid back" chart counts the original too ($5.00)', await pg.evaluate(() => /\$5\.00/.test([...document.querySelectorAll('#fpBody .fin-chart, #fpBody [class*="chart"]')].map(e=>e.textContent).join(' ')))]);
      t.push([w + 'px practice: Reimbursements Due and Reimbursements Fulfilled side by side', rb.cols === 2 && /Reimbursements Due/.test(rb.body) && /Reimbursements Fulfilled/.test(rb.body) && /Taxi to the hall/.test(rb.body)]);
      t.push([w + 'px practice: …Due shows the original 400', /To pay back: ₹?\s?400|400/.test(rb.body.split('Reimbursements Fulfilled')[0])]);
      t.push([w + 'px practice: …tabs read "Due & Fulfilled"', rb.tab.some(x => /^Due & Fulfilled/.test(x)) && !rb.tab.some(x => /^Paid back/.test(x))]);
      t.push([w + 'px practice: …the page fits', await fits(pg)]);
      if (w === 1150) t.push(['1150px practice: the two columns are half the width each', await pg.evaluate(() => { const c = document.querySelectorAll('#fpBody .rb-col'); return c.length === 2 && Math.abs(c[0].getBoundingClientRect().width - c[1].getBoundingClientRect().width) < 2 && Math.abs(c[0].getBoundingClientRect().top - c[1].getBoundingClientRect().top) < 2; })]);
      await pg.screenshot({ path: shot('reimb-' + w), fullPage: true });
      const wa = await pg.evaluate(() => { const L = []; finWaReimb(L, true); return L.join('\n'); });
      t.push([w + 'px practice: the WhatsApp report has Due (400) and Fulfilled', /\*Reimbursements Due\*/.test(wa) && /Rickshaws - .*400/.test(wa) && /\*Reimbursements Fulfilled\*/.test(wa) && /Taxi to the hall/.test(wa)]);
      await pg.context().close();

      // ---- LIVE (b357): reimbursements fixed there too ----
      pg = await open('owner@example.com', 'The Owner', w);
      await pg.evaluate(() => finGo('reimb', '')); await pg.waitForTimeout(2500);
      t.push([w + 'px live (b357): Due and Fulfilled side by side, the reimbursement stays 400', await pg.evaluate(() => document.querySelectorAll('#fpBody .rb-two .rb-col').length === 2 && rbFix(finExpList().find(y => y.id === 'Xrick1')).amt === 400 && /400/.test(document.querySelector('#fpBody .rb-col').textContent))]);
      t.push([w + 'px live (b357): …the page fits', await fits(pg)]);
      await pg.screenshot({ path: shot('reimb-live-' + w), fullPage: true });
      await pg.context().close();
    }
  } finally { await browser.close(); }
  t.forEach(([n, ok]) => console.log((ok ? 'PASS ' : 'FAIL ') + n));
  if (errors.length) console.log('PAGE ERRORS:\n' + errors.join('\n'));
  const bad = t.filter(x => !x[1]).length + errors.length;
  console.log(bad ? bad + ' problem(s).' : 'All clear.');
  process.exitCode = bad ? 1 : 0;
})().catch(e => { console.error(e); process.exit(1); });
