/* Optional, needs Playwright + Chromium: node test/browser-b470.js
   b470 (Gita, 19 Dec): receipts on a computer have Print and Email (sent by the app), no HSN; Reconcile is only the
   place clicked, and a plain seller sees the money then Notes and finish. */
const { chromium } = (()=>{ try{ return require('playwright'); }catch(e){ return require(require('child_process').execSync('npm root -g').toString().trim()+'/playwright'); } })();
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..');
const m = require(ROOT + '/test/mini.js');
m.init();
global.Utilities.getUuid = () => Math.random().toString(36).slice(2, 10) + Math.random().toString(36).slice(2, 10) + '-0000-0000';
const st = m.call({ action: 'getState' }).state, SA = st.activeSeason;
const c = (p) => { const r = m.call(Object.assign({ season: SA, by: 'Gita' }, p)); if (!r.ok) throw new Error(p.action + ': ' + r.error); return r; };
const R = st.regions[0].regionId, WH = st.regions[0].whLoc;
const books = st.books.filter(b => !b.partnerId);
c({ action: 'createEvent', eventId: 'ev_k', name: 'Krakow Ratha-yatra Festival in the Main Market Square', regionId: R });
c({ action: 'adjustStockBulk', location: WH, items: [{ bookId: books[0].id, delta: 10 }], override: true });
c({ action: 'adjustStockBulk', location: 'ev_k', items: [{ bookId: books[0].id, delta: 5 }], override: true });
c({ action: 'sell', saleId: 'so1', location: 'ev_k', bookId: books[0].id, name: 'Radha', phone: '+48 1', email: 'radha@example.com', legs: [{ type: 'Cash', cur: 'PLN', amt: 30 }], override: true });
const WHO = { role: 'admin' }, EXTRA = [], DIR = [];
const SHOT = process.env.SHOT || '/tmp';
(async () => {
  const browser = await chromium.launch();
  const t = [];
  const posted = [];
  for (const vp of [{ width: 1150, height: 900, tag: '1150' }, { width: 390, height: 844, tag: '390' }]) {
    const page = await browser.newPage({ viewport: { width: vp.width, height: vp.height } });
    const errors = [];
    page.on('pageerror', e => errors.push(e.message + ' @ ' + String(e.stack||'').split('\n').slice(1,3).join(' ')));
    await page.route('**/*', async route => {
      const url = route.request().url();
      if (url.includes('script.google.com')) {
        let p = {}; try { p = JSON.parse(route.request().postData() || '{}'); } catch (e) {}
        if (p.action === 'notices') { m.ev('sheetMemoClear_()'); return route.fulfill({ status: 200, contentType: 'application/json',
          body: JSON.stringify({ ok: true, result: { items: EXTRA.concat(m.ev('noticesFor_(' + JSON.stringify(WHO) + ', "U", "")')), mail: '', mine: [], lowOff: [{ id: books[1].id, name: books[1].name, qty: 90, level: 'crit' }] } }) }); }
        if (p.action === 'expOptions') return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ ok: true, result: { location: R, defaultCur: 'PLN', curs: ['PLN', 'EUR', 'USD'], spendCurs: ['PLN', 'EUR', 'USD'],
          methods: [{ name: 'Bank transfer', fields: [{ k: 'iban', label: 'IBAN', req: false }] }], categories: ['Shipping', 'Other'], payTypes: ['Cash', 'Card'], people: [], partners: [], fin: true, me: { email: 'gita@example.com', name: 'Gita Govinda' },
          places: [{ id: R, name: 'Poland', label: 'Poland · Europe Tour', kind: 'region' }], drOff: !!global.DROFF } }) });
        if (p.action === 'expList') return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ ok: true, result: [] }) });
        if (p.action === 'peopleDir') return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ ok: true, result: DIR }) });
        if (p.action === 'supportInfo') { posted.push(p); return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ ok: true, result: {
          cats: [{ id: 'app', name: 'App problem or question', who: 'owner', people: [] }, { id: 'ship', name: 'A shipment', who: 'sender', people: [] }, { id: 'fin', name: 'Money, payments or reimbursements', who: 'finance', people: [] }],
          dir: DIR, suggest: p.cat === 'fin' ? [DIR[3]] : [DIR[2]], may: true } }) }); }
        if (p.action === 'supportList') return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ ok: true, result: { forMe: [{ id: 'sup:s1', status: 'open', by: 'Elena', subject: 'Two books missing from the Delhi box', at: Date.now(), byPhone: '+39 333 444 5555', byEmail: 'elena@example.com', lines: ['About: A shipment'], chat: EXTRA[1].chat }, { id: 'sup:s0', status: 'solved', by: 'Madhava', subject: 'Receipt printer prints blank pages', at: Date.now() - 864e5, chat: [] }], mine: [{ id: 'sup:m1', status: 'open', to: 'Rasika', subject: 'Italy shipping cost missing', at: Date.now(), chat: [] }, { id: 'sup:m2', status: 'open', to: 'Rocco', subject: 'Asked and then delegated', delegated: true, at: Date.now(), chat: [] }], passed: [{ id: 'sup:d1', status: 'open', by: 'Elena', to: 'Rasika', subject: 'Card machine broken', at: Date.now(), chat: [] }, { id: 'sup:d2', status: 'solved', by: 'Elena', to: 'Rocco', subject: 'Old one now solved', at: Date.now() - 9e5, answeredAt: Date.now(), chat: [] }] } }) });
        if (p.action === 'receiptMail') { posted.push(p); return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ ok: true, result: { to: p.to } }) }); }
        if (/^(supportRequest|supportSet|supportMsg|receiveShipment|supportCatsSet|instPay)$/.test(p.action)) { posted.push(p); return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ ok: true, result: 'x' }) }); }
        posted.push(p);
        const PEOPLE = [{ email: 'rocco@example.com', name: 'Rocco', role: 'Regional Lead', level: 1, toRegion: R },
          { email: 'isha@example.com', name: 'Isha Devi Dasi of the Inventory Team', role: 'Inventory', level: 1, toRegion: R },
          { email: 'gita@example.com', name: 'Gita Govinda', role: 'Universal', level: 3, toRegion: 'rg_hq' }];
        if (p.action === 'stockReqPeople') return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ ok: true, result: p.location ? PEOPLE : [] }) });
        if (p.action === 'stockReqPlaces') return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ ok: true,
          result: [{ loc: WH, name: 'Europe Tour › Poland' }, { loc: 'ev_k', name: 'Europe Tour › Poland › Krakow Ratha-yatra Festival in the Main Market Square' }] }) });
        if (p.action === 'pushKey') return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ ok: true, result: { key: 'BAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA' } }) });
        if (p.action === 'pushTest') return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ ok: true, result: { status: 201 } }) });
        if (/^push(Sub|Off)$/.test(p.action)) return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ ok: true }) });
        if (p.action === 'setMyPref') return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ ok: true, result: null }) });
        if (p.action === 'getState' && global.RIL) { const out = m.call(p); Object.assign(out.state, global.RIL, { homeRegion: out.state.regions[0].regionId, lockedSeason: out.state.activeSeason });
          return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(out) }); }
        return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(m.call(p)) });
      }
      if (url.startsWith('http://app.test/')) {
        const rel = new URL(url).pathname.replace(/^\/+/, '') || 'index.html';
        if (rel === 'config.js') return route.fulfill({ status: 200, contentType: 'text/javascript',
          body: fs.readFileSync(path.join(__dirname, 'config.test.js'), 'utf8').replace('CLASSIC_ADMIN: true', 'CLASSIC_ADMIN: false, PRACTICE_URL: "https://script.google.com/macros/s/TEST/exec"') });
        const f = path.join(ROOT, rel);
        if (fs.existsSync(f) && fs.statSync(f).isFile()) return route.fulfill({ status: 200, body: fs.readFileSync(f),
          contentType: f.endsWith('.html') ? 'text/html' : f.endsWith('.js') ? 'text/javascript' : undefined });
        return route.fulfill({ status: 404, body: '' });
      }
      return route.fulfill({ status: 204, body: '' });
    });
    const over = () => page.evaluate(() => [...document.querySelectorAll('#modal, #modal *, .util-bar, .util-bar *, .sure-ov .modal, .sure-ov .modal *')]
      .filter(el => { const r = el.getBoundingClientRect(); if (!r.width) return false;
        return r.right > innerWidth + 1 || r.left < -1 || (el.id !== 'bellBtn' && el.id !== 'xfBody' && el.id !== 'xfWrap' && el.scrollWidth > el.clientWidth + 1 && getComputedStyle(el).overflowX !== 'auto' && getComputedStyle(el).overflowX !== 'scroll' && !/^(INPUT|SELECT|TEXTAREA)$/.test(el.tagName)); })
      .map(el => (el.id || el.tagName + '.' + String(el.className)).slice(0, 40)).slice(0, 6));
    page.on('dialog', d => d.accept());
    await page.goto('http://app.test/index.html?practice'); await page.waitForTimeout(2500);
    await page.evaluate(() => { ME = { email: 'gita@example.com', name: 'Gita Govinda', prefs: {}, universal: true, grants: [] };
      CONFIG.GOOGLE_CLIENT_ID = CONFIG.GOOGLE_CLIENT_ID || 'test-client'; SESSION.set('test-session'); renderAll(); });
    await page.evaluate(() => goTo('event', 'ev_k')); await page.waitForTimeout(800);

    // ---- Receipts on a computer: Print and Email only, no HSN ----
    await page.evaluate(() => { const x = STATE.sales.find(y => y.saleId === 'so1'); if (x) x.email = 'radha@example.com'; receiptModal('so1'); }); await page.waitForTimeout(500);
    const foot = await page.evaluate(() => [...document.querySelectorAll('#modal .srx-foot button')].map(b => b.textContent.trim()));
    t.push([vp.tag + ': receipt buttons on a computer: ' + foot.join(' | '), (foot.length === 2 || (foot.length === 3 && /WhatsApp/.test(foot[0]))) && /Email/.test(foot[foot.length - 2]) && /Print/.test(foot[foot.length - 1])]);   // b475: WhatsApp joins (practice)
    const hsn = await page.evaluate(() => /HSN/.test(document.querySelector('#srxCard').textContent) || /HSN/.test(rcptText()));
    t.push([vp.tag + ': no HSN on the receipt', !hsn]);
    t.push([vp.tag + ': the receipt fits (' + await over() + ')', !(await over()).length]);
    await page.screenshot({ path: SHOT + '/b470-receipt-' + vp.tag + '.png' });
    await page.click('#modal [data-srx="email"]'); await page.waitForTimeout(300);
    const pre = await page.evaluate(() => (document.querySelector('#rcMailTo') || {}).value);
    t.push([vp.tag + ': Email opens with the buyer\'s email filled in (' + pre + ')', pre === 'radha@example.com']);
    t.push([vp.tag + ': the Email window fits (' + await over() + ')', !(await over()).length]);
    await page.screenshot({ path: SHOT + '/b470-receipt-email-' + vp.tag + '.png' });
    posted.length = 0;
    await page.click('.sure-ov [data-rm="send"]'); await page.waitForTimeout(500);
    const rm = posted.find(p => p.action === 'receiptMail');
    t.push([vp.tag + ': Send asks the app to email it (' + (rm ? rm.to + ' / ' + rm.subject : 'none') + ')', !!rm && rm.to === 'radha@example.com' && /Receipt/.test(rm.subject) && /Total/.test(rm.body)]);
    t.push([vp.tag + ': the Email window closes after sending', !(await page.evaluate(() => !!document.querySelector('.sure-ov #rcMailTo')))]);
    await page.evaluate(() => closeModal());
    // A phone still has Share.
    await page.evaluate(() => { window.__rcptPhone = 1; receiptModal('so1'); }); await page.waitForTimeout(300);
    t.push([vp.tag + ': a phone still shares', await page.evaluate(() => !!document.querySelector('#modal [data-srx="share"]'))]);
    await page.evaluate(() => { window.__rcptPhone = 0; closeModal(); });

    // ---- Reconcile: only the place clicked; a plain seller sees the money only ----
    await page.evaluate(R => goTo('region', R), R); await page.waitForTimeout(600);
    await page.evaluate(() => reconModal(CUR_LOC)); await page.waitForTimeout(400);
    const rw = await page.evaluate(() => ({ title: document.querySelector('#modal h3').textContent, whole: /Whole region/.test(document.querySelector('#modal').textContent) }));
    t.push([vp.tag + ': Reconcile at a region is the warehouse only (' + rw.title + ')', !rw.whole]);
    await page.evaluate(() => { document.querySelector('#rcCancel').click(); });
    await page.evaluate(() => goTo('event', 'ev_k')); await page.waitForTimeout(500);
    const dots = await page.evaluate(() => { const was = STATE.role; STATE.role = 'seller'; STATE.eventLead = false;
      reconModal('ev_k'); const d = [...document.querySelectorAll('#modal .rc-dot')].map(x => x.textContent.trim());
      const vis = [...document.querySelectorAll('#modal .rc-step')].filter(x => !x.hidden).map(x => x.dataset.s); STATE.role = was; return { d, vis }; });
    t.push([vp.tag + ': a seller: ' + dots.d.join(' / ') + ' (showing ' + dots.vis.join() + ')', dots.d.length === 2 && /Money/.test(dots.d[0]) && dots.vis.join() === 'money']);
    await page.evaluate(() => { document.querySelector('#rcNext').click(); });
    const vis2 = await page.evaluate(() => [...document.querySelectorAll('#modal .rc-step')].filter(x => !x.hidden).map(x => x.dataset.s).join());
    t.push([vp.tag + ': …Next goes straight to Notes and finish (' + vis2 + ')', vis2 === 'finish']);
    t.push([vp.tag + ': …it fits (' + await over() + ')', !(await over()).length]);
    await page.evaluate(() => { document.querySelector('#rcCancel').click(); });

    // ---- Set Reimbursement window fits ----
    await page.evaluate(() => { EXP.all = [{ id: 'Xsp1', kind: 'reimburse', status: 'pending', desc: 'Rickshaws from the station to the festival grounds', amt: 123456.78, cur: 'INR', reimbCur: 'USD', forName: 'Madhavi Devi Dasi', byName: 'Gita', payAmt: null }];
      EXP.todo = EXP.todo || {}; EXP.todo.reimb = EXP.all.slice(); expSetPayModal('Xsp1'); });
    await page.waitForTimeout(300);
    t.push([vp.tag + ': Set Reimbursement window fits (' + await over() + ')', !(await over()).length && await page.evaluate(() => !!document.querySelector('#spAmt') && /Decline the exchange/.test(document.querySelector('.sure-ov').textContent))]);
    await page.screenshot({ path: SHOT + '/b470-setreimb-' + vp.tag + '.png' });
    await page.evaluate(() => { document.querySelector('.sure-ov [data-sp="x"]').click(); });
    // ---- Dollars Received off: no exact dollars on the expense form ----
    for (const off of [false, true]) {
      global.DROFF = off;
      await page.evaluate(() => expensesModal()); await page.waitForTimeout(700);
      const has = await page.evaluate(() => !!document.querySelector('#xUsd'));
      t.push([vp.tag + ': Dollars Received ' + (off ? 'off' : 'on') + ': exact dollars on the expense form ' + (has ? 'shown' : 'hidden'), has === !off]);
      await page.evaluate(() => closeModal()); await page.waitForTimeout(200);
    }
    global.DROFF = false;
    // ---- Links: the page fades while it travels and comes back once, in place ----
    await page.evaluate(R => goTo('region', R), R); await page.waitForTimeout(400);
    const vj = await page.evaluate(async () => { const p = gsGoPlace({ season: STATE.activeSeason, region: STATE.regions[0].regionId, event: 'ev_k' }); const during = document.documentElement.classList.contains('nav-jump'); await p; return during; });
    await page.waitForTimeout(200);
    t.push([vp.tag + ': a place link fades the page while it moves (' + vj + '), then shows it', vj && !(await page.evaluate(() => document.documentElement.classList.contains('nav-jump'))) && await page.evaluate(() => CUR_LOC === 'ev_k')]);
    await page.evaluate(R => goTo('region', R), R); await page.waitForTimeout(300);
    await page.evaluate(() => { location.hash = '#inst=so1@ev_k'; }); await page.waitForTimeout(1500);
    const ij = await page.evaluate(() => ({ veil: document.documentElement.classList.contains('nav-jump'), at: CUR_LOC, open: !!document.querySelector('#log .log-item.open') }));
    t.push([vp.tag + ': a transaction link lands on it, opened, page shown (' + JSON.stringify(ij) + ')', !ij.veil && ij.at === 'ev_k' && ij.open]);
    // ---- Regional Inventory Lead: its season's regions, nothing above ----
    global.RIL = { role: 'coordinator', invLead: true, logistics: true, inventoryOnly: true, hideMoney: true, lockedRegion: '' };
    await page.evaluate(() => { CUR_LEVEL = 'season'; return pull(); }); await page.waitForTimeout(600);
    const ril = await page.evaluate(() => { const sel = document.querySelector('#locTabs [data-act="pickregion"]');   // b475: the path is drawn the Universal way
      return { level: CUR_LEVEL, season: !!document.querySelector('#locTabs [data-act="goseason"]'), opts: sel ? [...sel.options].map(o => o.value) : null, logi: document.documentElement.classList.contains('logi') }; });
    t.push([vp.tag + ': Regional Inventory Lead lands on a region, no season page, no New region (' + JSON.stringify(ril) + ')', ril.level === 'region' && !ril.season && ril.opts && ril.opts.length >= 1 && !ril.opts.includes('__new') && !ril.opts.includes('') && ril.logi]);
    await page.screenshot({ path: SHOT + '/b470-ril-' + vp.tag + '.png' });
    global.RIL = null;
    t.push([vp.tag + ': no page errors (' + errors.join(' | ') + ')', !errors.length]);
    await page.close();
  }
  await browser.close();
  let bad = 0;
  t.forEach(([n, ok]) => { if (!ok) bad++; console.log((ok ? '  ok  ' : '  FAIL ') + n); });
  console.log(bad ? 'browser-b470: ' + bad + ' FAILED' : 'browser-b470: all ' + t.length + ' passed');
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
