/* Optional, needs Playwright + Chromium: node test/browser-b676.js   (ONLY=390 one size, MODE=live or practice, SHOT=dir keeps screenshots)
   b676 (Gita, 28 Dec 2026: "When you do payment pending, you lose the buyer pays shipping option where it shows up as the sale +
   shipping. Also. These kinds of functions. Donations, Discount, Sales + Shipping - these should always fire when it is their time
   to fire, even when something is being edited."): the three boxes with every payment status, in Sell, Multiple Book Sale and
   their Edit, pressed in practice and live at iPhone, Android and desktop sizes. Made-up names. */
const { chromium } = (()=>{ try{ return require('playwright'); }catch(e){ return require(require('child_process').execSync('npm root -g').toString().trim()+'/playwright'); } })();
const fs = require('fs'), path = require('path'), ROOT = path.join(__dirname, '..'), SHOT = process.env.SHOT || '';
require('child_process').execFileSync(process.execPath, [path.join(ROOT, 'server', 'build.cjs')], { stdio: 'ignore' });
const SIZES = [{ tag: 'Android', w: 360, h: 740, touch: 1 }, { tag: 'iPhone', w: 390, h: 844, touch: 1 }, { tag: 'desktop', w: 1280, h: 900 }].filter(z => !process.env.ONLY || z.w === Number(process.env.ONLY));
(async () => {
  const { DatabaseSync } = require('node:sqlite'), { makeServer } = await import(path.join(ROOT, 'server', 'src', 'core.js'));
  const browser = await chromium.launch(), t = [], errs = [];
  for (const z of SIZES) for (const live of [false, true].filter(l => !process.env.MODE || l === (process.env.MODE === 'live'))) { const T = z.tag + (live ? ' live: ' : ': '), ck = (n, ok, why) => t.push([T + n + (ok || why === undefined ? '' : ' ' + JSON.stringify(why)), !!ok]); let page, step = '';
    try {
    const db = new DatabaseSync(':memory:'), exec = (s, ...p) => { const st = db.prepare(s); return /^\s*select/i.test(s) ? st.all(...p) : (st.run(...p), []); };
    const srv = makeServer({ exec, timeZone: 'UTC', fetchImpl: async () => { throw new Error('offline'); }, googleClientId: 'c', adminEmails: 'owner@example.com', practice: !live });
    exec('INSERT OR REPLACE INTO session (token, email, exp, made) VALUES (?, ?, ?, ?)', 'T-o', 'owner@example.com', Date.now() + 864e5, Date.now());
    const ask = async p => JSON.parse(await srv.request({ postData: { contents: JSON.stringify(Object.assign({ s: 'T-o' }, p)) } }));
    const st0 = (await ask({ action: 'getState' })).state, SA = st0.activeSeason, B = st0.books[0].id, C = st0.books[1].id;
    const O = async p => { const r = await ask(Object.assign({ season: SA }, p)); if (!r.ok) throw new Error(p.action + ': ' + r.error); return r; };
    const sales = async () => (await O({ action: 'getState' })).state.sales || [];
    await O({ action: 'createRegion', regionId: 'rg_d', whLoc: 'wh_d', name: 'Delhi', currencies: 'INR,VND' });
    await O({ action: 'createEvent', eventId: 'ev_n', name: 'Noida', regionId: 'rg_d' });
    await O({ action: 'setPrices', regionId: 'rg_d', prices: { [B]: { INR: 2500, VND: 1250000 }, [C]: { INR: 2500, VND: 1250000 } } });
    await O({ action: 'adjustStockBulk', location: 'ev_n', items: [{ bookId: B, delta: 40 }, { bookId: C, delta: 40 }], override: true, movePrefix: 'Ma' });
    const ctx = await browser.newContext({ viewport: { width: z.w, height: z.h }, hasTouch: !!z.touch, isMobile: !!z.touch, deviceScaleFactor: SHOT ? 2 : 1 });
    page = await ctx.newPage(); page.setDefaultTimeout(8000); page.on('pageerror', e => errs.push(T + step + ' ' + e.message)); page.on('dialog', d => d.accept());
    await page.addInitScript(() => { for (const k of ['tbs_session', 'practice:tbs_session']) localStorage.setItem(k, 'T-o'); });
    await page.route('**/*', async route => { const u = route.request().url();
      if (u.startsWith('http://api.test/')) return route.fulfill({ status: 200, contentType: 'application/json', body: await srv.request({ postData: { contents: route.request().postData() || '{}' } }) });
      if (u.startsWith('http://app.test/')) { const rel = new URL(u).pathname.slice(1) || 'index.html';
        if (rel === 'config.js') return route.fulfill({ status: 200, contentType: 'text/javascript', body: `window.TBS_CONFIG = { APPS_SCRIPT_URL: 'http://api.test/', GOOGLE_CLIENT_ID: 'c', POLL_SECONDS: 3600, LIVE_URL: '', PRACTICE_URL: 'http://api.test/' };` });
        const f = path.join(ROOT, rel); if (fs.existsSync(f) && fs.statSync(f).isFile()) return route.fulfill({ status: 200, body: fs.readFileSync(f), contentType: f.endsWith('.html') ? 'text/html' : 'text/javascript' }); }
      return route.fulfill({ status: 204, body: '' }); });
    await page.goto('http://app.test/index.html' + (live ? '' : '?practice')); await page.waitForFunction(() => typeof ME !== 'undefined' && ME && STATE && STATE.events && !STATE.loading, null, { timeout: 20000 });
    await page.evaluate(() => goTo('event', 'ev_n')); await page.waitForTimeout(400);
    const tap = async s => { step = 'tap ' + s; const l = page.locator(s).locator('visible=true').first(); await l.scrollIntoViewIfNeeded().catch(() => {}); await (z.touch ? l.tap() : l.click()); await page.waitForTimeout(150); };
    const fill = async (s, v) => { step = 'fill ' + s; const l = page.locator('#modal ' + s).locator('visible=true').first(); await l.scrollIntoViewIfNeeded(); await l.fill(String(v)); await l.dispatchEvent('change'); await page.waitForTimeout(80); };
    const pick = (s, v) => page.evaluate(([s, v]) => { const e = document.querySelector('#modal ' + s); setSel(e, v); e.dispatchEvent(new Event('change', { bubbles: true })); }, [s, v]).then(() => page.waitForTimeout(100));
    const open = async f => { step = 'open'; await page.evaluate(() => closeModal()); await page.evaluate(f); await page.waitForTimeout(300); await page.evaluate(() => { if ($('#specBox')) $('#specBox').open = true; }); };
    const sell = () => open(`saleModal({ bookId: '${B}', loc: 'ev_n' })`), multi = () => open('bundleModal()');
    const v = () => page.evaluate(() => { const see = s => { const e = document.querySelector(s); return !!e && !!e.offsetParent; }, x = s => (document.querySelector(s) || {});
      return { xd: see('#xdBox'), xOn: !!x('#xdOn').checked, xAmt: x('#xdAmt').value, xHint: x('#xdHint').textContent, xLbl: (x('#xdBox .xd-chk span').textContent || ''), dc: see('#dcBox'), dOn: !!x('#dcOn').checked, dAmt: x('#dcAmt').value, dHint: x('#dcHint').textContent, tab: see('#payDisc'), pay: x('#paySeg .on').textContent, amt: x('#pamt').value }; });
    const fits = async n => { const bad = await page.evaluate(() => [...document.querySelectorAll('#modal *')].filter(e => { const r = e.getBoundingClientRect(); return r.width && e.offsetParent && (r.right > innerWidth + 1 || r.left < -1); }).map(e => e.tagName + '.' + e.className).slice(0, 4)); ck(n + ': nothing bleeds', !bad.length, bad);
      if (SHOT) { await page.evaluate(() => { const e = [...document.querySelectorAll('#xdBox,#dcBox')].find(e => e.offsetParent); if (e) e.scrollIntoView({ block: 'center' }); }); await page.screenshot({ path: `${SHOT}/${(live ? 'live-' : '') + n.replace(/\W+/g, '-')}-${z.w}.png` }); } };
    const save = async s => { const old = new Set((await sales()).map(x => x.saleId)); await tap(s || '#saveSale'); const e = await page.evaluate(() => (document.querySelector('.overlay.show #modalErr') || {}).textContent || ''); if (e) { ck('saved', false, e); return []; }
      step = 'saving'; await page.waitForFunction(() => inflight === 0); await page.waitForTimeout(150); return (await sales()).filter(x => !old.has(x.saleId)).sort((a, b) => a.saleId < b.saleId ? -1 : 1); };
    const of = async b => (await sales()).filter(x => x.bundle === b), sum = (L, k) => Math.round(L.reduce((n, x) => n + (Number(x[k]) || 0), 0) * 100) / 100, don = L => L.find(x => x.type === 'DONATION') || {};
    const same = async (n, b) => { const scr = await page.evaluate(b => STATE.sales.filter(x => x.bundle === b).map(x => [x.saleId, x.p1amt || 0, x.dueamt || 0, !!x.pending, x.disc || 0].join()).sort().join(' '), b), sv = (await of(b)).map(x => [x.saleId, x.p1amt || 0, x.dueamt || 0, !!x.pending, x.disc || 0].join()).sort().join(' '); ck(n + ': the screen already shows what was saved', scr === sv, [scr, sv]); };
    const ship = async () => { await tap('#modal label:has(#ssOn)'); await tap('#ssPay [data-ssp="buyer"]'); };
    let L, x;

    // Donation with Payment Pending.
    await sell(); await fill('#pamt', 2700); x = await v(); ck('Paid in Full, 2,700: 200 as a donation', x.xd && x.xOn && x.xAmt === '200', x);
    const y0 = await page.evaluate(() => document.querySelector('#paySeg').getBoundingClientRect().top);
    await page.evaluate(() => document.querySelector('[data-pay="none"]').click()); await page.waitForTimeout(150); x = await v();
    ck('Payment Pending keeps the donation', x.xd && x.xOn && x.xAmt === '200' && /expected 2,700/.test(x.xHint), x);
    const y1 = await page.evaluate(() => document.querySelector('#paySeg').getBoundingClientRect().top); ck('…and the buttons stay still', Math.abs(y1 - y0) < 2, [y0, y1]); await fits('Pending with a donation');
    await fill('#cname', 'Asha'); L = await save(); ck('saved: 2,500 and 200, both waiting', L.length === 2 && sum(L, 'p1amt') === 2700 && don(L).p1amt === 200 && L.every(s => s.pending), L); await same('Pending donation', (L[0] || {}).bundle);
    // Discount with Payment Pending.
    await sell(); await tap('[data-pay="none"]'); await fill('#pamt', 2000); x = await v(); ck('Payment Pending, 2,000: 500 as a discount', x.dc && x.dOn && x.dAmt === '500' && !x.tab && /expected 2,000/.test(x.dHint), x); await fits('Pending with a discount');
    await fill('#cname', 'Asha'); L = await save(); ck('saved with the discount', L.length === 1 && Number(L[0].disc) === 500 && L[0].pending, L);
    await open(`saleModal({ bookId: '${B}', loc: 'ev_n', edit: STATE.sales.find(s => s.saleId === '${(L[0] || {}).saleId}') })`); x = await v(); ck('Edit opens with it', x.dc && x.dOn && x.dAmt === '500' && x.pay === 'Payment Pending', x);
    await fill('#pamt', 1900); x = await v(); ck('Edit: typed discount stays as typed, the box is there', x.dc && x.dOn, x);
    await fill('#pamt', 2500); x = await v(); ck('Edit: at full price there is no discount', !x.dc, x); await save(); L = (await sales()).filter(s => s.saleId === L[0].saleId); ck('…and none is saved', !Number(L[0].disc) && L[0].p1amt === 2500, L);
    // Partial payment, a discount: offered, not ticked.
    await sell(); await tap('[data-pay="part"]'); await fill('#pamt', 1000); await fill('#dueamt', 1200); x = await v(); ck('Partial Payment, 1,000 + 1,200: the discount is offered', x.dc && !x.dOn && /Total 2,200/.test(x.dHint), x);
    await tap('#modal label:has(#dcOn)'); x = await v(); ck('…ticked: 300', x.dOn && x.dAmt === '300', x); await fits('Partial with a discount');
    await fill('#cname', 'Asha'); L = await save(); ck('saved: 1,000 paid, 1,200 owed, 300 discount', L.length === 1 && L[0].p1amt === 1000 && Number(L[0].dueamt) === 1200 && Number(L[0].disc) === 300, L);
    // Paid in full keeps its Discount tab.
    await sell(); await fill('#pamt', 2000); x = await v(); ck('Paid in Full, 2,000: the Discount tab as before', x.tab && !x.dc, x); await tap('#payDisc'); x = await v(); ck('…pressed: 500', x.dc && x.dAmt === '500' && x.pay === 'Discount', x);
    await tap('[data-pay="none"]'); x = await v(); ck('then Payment Pending: still 500', x.dc && x.dOn && x.dAmt === '500', x);
    // Several payments, then pending.
    await sell(); await pick('#ptype', 'Mixed'); await page.evaluate(() => { ['1500', '1300'].forEach((a, i) => { const e = document.querySelector(`#modal [data-mix="amt"][data-i="${i}"]`); e.value = a; e.dispatchEvent(new Event('input', { bubbles: true })); }); }); await page.waitForTimeout(150); x = await v(); ck('Mixed, 1,500 + 1,300: 300 extra', x.xd && x.xAmt === '300', x);
    await tap('[data-pay="none"]'); x = await v(); ck('Mixed, then Payment Pending: 2,800 expected, 300 extra', x.amt === '2800' && x.xd && x.xAmt === '300', x);
    // Multiple Book Sale, pending, dong.
    await multi(); await pick('#pcur', 'VND'); await fill(`.mbt-q[data-book="${B}"][data-kind="buy"]`, 9); await fill(`.mbt-q[data-book="${C}"][data-kind="buy"]`, 1); await tap('[data-pay="none"]'); x = await v(); ck('Multiple Book Sale, pending: the full price', x.amt === '12500000', x);
    await fill('#pamt', 13750000); x = await v(); ck('…more: a donation', x.xd && x.xOn && x.xAmt === '1250000', x); await fits('Multiple pending in dong');
    await fill('#pamt', 11111111); x = await v(); ck('…less: a discount', x.dc && x.dOn && x.dAmt === '1388889', x); await fits('Multiple pending discount in dong');
    await fill('#cname', 'Asha'); L = await save('#saveBundle'); ck('saved: 10 books, the discount shared', L.length === 10 && sum(L, 'disc') === 1388889 && L.every(s => s.pending), [L.length, sum(L, 'disc')]); await same('Multiple discount', (L[0] || {}).bundle);

    // Edit of a single sale: the extra as a donation, live too (Gita, 28 Dec 2026, 7:02 PM IST).
    await sell(); L = await save(); { const id = L[0].saleId; await open(`saleModal({ bookId: '${B}', loc: 'ev_n', edit: STATE.sales.find(s => s.saleId === '${id}') })`);
      x = await v(); ck('Edit sale at the price: no box', !x.xd && !x.dc, x); await fill('#pamt', 2700); x = await v(); ck('Edit sale, 2,700: 200 as a donation', x.xd && x.xOn && x.xAmt === '200' && /donation/.test(x.xLbl), x); await fits('Edit sale with a donation');
      await save(); L = await of(id); ck('…saved: 2,500 and a 200 donation, one sale', L.length === 2 && don(L).p1amt === 200 && /_d$/.test(don(L).saleId) && sum(L, 'p1amt') === 2700 && L.every(s => !s.pending), L); await same('Edited with a donation', id);
      const n = await page.evaluate(b => { renderAll(); const e = [...document.querySelectorAll('#log .log-item')].filter(e => e.dataset.bundle === b); return e.map(x => x.innerText.replace(/\s+/g, ' ')); }, id); ck('one box in the Sales Log', n.length === 1 && /Donation/.test(n[0]), n);
      await page.evaluate(() => undoRedo(true)); await page.waitForTimeout(700); L = (await sales()).filter(s => s.saleId === id || s.bundle === id); ck('one ↶ brings back the sale as it was', L.length === 1 && L[0].p1amt === 2500 && !L[0].bundle, L); }
    {   // live too since b689
      // Her case: the buyer pays shipping, then Payment Pending.
      await sell(); await ship(); await fill('#pamt', 2800); x = await v(); ck('Ship to the buyer, 2,800: 300 shipping', x.xd && x.xOn && x.xAmt === '300' && /shipping/.test(x.xLbl), x);
      await tap('[data-pay="none"]'); x = await v(); ck('Payment Pending keeps sale + shipping', x.xd && x.xOn && x.xAmt === '300' && /shipping/.test(x.xLbl) && /Books 2,500.*shipping 300.*expected 2,800/.test(x.xHint), x); await fits('Pending with shipping');
      await fill('#cname', 'Asha'); L = await save(); const b = (L[0] || {}).bundle; ck('saved: 2,500 + 300 shipping, both waiting', L.length === 2 && /_s$/.test(don(L).saleId) && don(L).p1amt === 300 && L.every(s => s.pending), L); await same('Pending shipping', b);
      const row = await page.evaluate(b => { renderAll(); const e = document.querySelector(`.log-item[data-bundle="${b}"]`); return e && e.innerText.replace(/\s+/g, ' '); }, b); ck('one line in the Sales Log: 2,500 + 300 shipping', /2,500 ₹ \+ 300 ₹ shipping/.test(row || ''), row);
      if (SHOT) { await page.evaluate(b => document.querySelector(`.log-item[data-bundle="${b}"]`).scrollIntoView({ block: 'center' }), b); await page.screenshot({ path: `${SHOT}/log-${z.w}.png` }); }
      const edit = b => open(`bundleModal({ bundle: '${b}', members: STATE.sales.filter(s => s.bundle === '${b}') })`), before = JSON.stringify(await of(b));
      await edit(b); await page.waitForTimeout(150); x = await v(); ck('Edit opens as it was filled in', x.pay === 'Payment Pending' && x.amt === '2800' && x.xOn && x.xAmt === '300' && /shipping/.test(x.xLbl), x);
      await save('#saveBundle'); ck('saved untouched: nothing changed', JSON.stringify(await of(b)) === before, [JSON.parse(before), await of(b)]);
      await edit(b); await fill('#pamt', 2950); x = await v(); ck('Edit, 2,950: 450 shipping', x.xAmt === '450' && x.xOn, x); await save('#saveBundle'); L = await of(b); ck('…saved on the same rows', L.length === 2 && don(L).p1amt === 450 && sum(L, 'p1amt') === 2950, L); await same('Edited shipping', b);
      await edit(b); await fill(`.mbt-q[data-book="${C}"][data-kind="buy"]`, 1); x = await v(); ck('Edit, a book added: the shipping stays on top', x.amt === '5450' && x.xAmt === '450' && x.xOn, x); await pick('#ptype', 'Cash'); await save('#saveBundle'); L = await of(b); ck('…saved', L.length === 3 && don(L).p1amt === 450 && sum(L, 'p1amt') === 5450, L); await same('Book added', b);
      await edit(b); await tap('[data-pay="full"]'); await pick('#ptype', 'Cash'); x = await v(); ck('Edit to Paid in Full: the shipping stays', x.xOn && x.xAmt === '450', x); await save('#saveBundle'); L = await of(b); ck('…paid, 450 shipping', L.every(s => !s.pending && s.p1type === 'Cash') && don(L).p1amt === 450, L);
      // Partial payment with shipping.
      await sell(); await ship(); await tap('[data-pay="part"]'); await fill('#pamt', 1000); await fill('#dueamt', 1800); x = await v(); ck('Partial Payment keeps sale + shipping', x.xOn && x.xAmt === '300' && /total 2,800/.test(x.xHint), x); await fits('Partial with shipping');
      await fill('#cname', 'Asha'); L = await save(); ck('saved: the 300 is owed', L.length === 2 && Number(don(L).dueamt) === 300 && sum(L, 'dueamt') === 1800 && sum(L, 'p1amt') === 1000, L); await same('Partial shipping', (L[0] || {}).bundle);
      const pr = await page.evaluate(b => { renderAll(); const e = document.querySelector(`.log-item[data-bundle="${b}"]`); return e && e.innerText.replace(/\s+/g, ' '); }, (L[0] || {}).bundle); ck('its line in the Sales Log', /Shipping.*2,500 ₹ \+ 300 ₹ shipping/.test(pr || ''), pr);
      await edit((L[0] || {}).bundle); x = await v(); const owed = await page.evaluate(() => $('#dueamt').value); ck('Edit opens with 1,000 paid and 1,800 owed', x.pay === 'Partial Payment' && x.amt === '1000' && owed === '1800' && x.xAmt === '300' && x.xOn, [x, owed]);
      // Editing an ordinary sale.
      await sell(); L = await save(); let id = L[0].saleId; const ed = i => open(`saleModal({ bookId: '${B}', loc: 'ev_n', edit: STATE.sales.find(s => s.saleId === '${i}') })`);
      await ed(id); await ship(); await fill('#pamt', 2800); await tap('[data-pay="none"]'); x = await v(); ck('Edit sale: shipping with Payment Pending', x.xOn && x.xAmt === '300' && /shipping/.test(x.xLbl), x); await fits('Edit sale pending with shipping');
      await fill('#cname', 'Asha'); await save(); L = await of(id); ck('…saved as one sale, both waiting', L.length === 2 && don(L).p1amt === 300 && L.every(s => s.pending), L); await same('Edited sale', id);
      // A sale kept above the price on purpose: offered, never taken without being asked.
      await sell(); await fill('#pamt', 2600); await tap('#modal label:has(#xdOn)'); L = await save(); id = L[0].saleId; const ts = L[0].ts; await ed(id); x = await v(); ck('Edit of a sale over the price: offered, not ticked', x.xd && !x.xOn, x);
      await fill('#ccomments', 'signed copy'); await save(); L = (await sales()).filter(s => s.saleId === id); ck('…a note changes the note only', L[0].p1amt === 2600 && !L[0].bundle && L[0].comments === 'signed copy' && L[0].ts === ts, [L, ts]);
      await ed(id); await ship(); x = await v(); ck('…shipped to the buyer: the 100 is the shipping', x.xOn && x.xAmt === '100' && /shipping/.test(x.xLbl), x);
      // Multiple Book Sale with shipping.
      await multi(); await ship(); await fill(`.mbt-q[data-book="${B}"][data-kind="buy"]`, 1); await fill(`.mbt-q[data-book="${C}"][data-kind="buy"]`, 1); await fill('#pamt', 5300); await tap('[data-pay="none"]'); await fill(`.mbt-q[data-book="${C}"][data-kind="buy"]`, 2); x = await v(); ck('Multiple Book Sale: a book added keeps 300 shipping', x.amt === '7800' && x.xAmt === '300' && x.xOn, x); await fits('Multiple pending with shipping');
    }
    } catch (e) { ck('STOPPED at ' + step, false, e.message.slice(0, 200)); if (SHOT && page) await page.screenshot({ path: `${SHOT}/stopped-${live}-${z.w}.png` }).catch(() => {}); }
    if (page) await page.context().close();
  }
  await browser.close(); t.push(['no page errors ' + errs.join(' | '), !errs.length]);
  let bad = 0; t.forEach(([n, ok]) => { if (!ok) bad++; console.log((ok ? '  ok  ' : '  FAIL ') + n); });
  console.log('browser-b676: ' + (bad ? bad + ' failed' : 'all ' + t.length + ' passed')); process.exit(bad ? 1 : 0);
})().catch(e => { console.error('STOPPED', e); process.exit(1); });
