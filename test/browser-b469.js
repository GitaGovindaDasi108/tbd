/* Optional, needs Playwright + Chromium: node test/browser-b469.js
   b469 (Gita, 18 Dec 23:06 IST round, practice): Reconcile in steps with Back / Next, Cancel keeps nothing, its
   transfer's Back returns to Reconcile and only the transfer saves the count; transfer currencies start with the
   origin's, then the destination's, then USD; books in transit above the Sales Log at a region; a spreadsheet
   pre-order shows its city as a bubble and the sheet list is gone; the installment link names season and region. */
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
c({ action: 'adjustStockBulk', location: WH, items: [{ bookId: books[0].id, delta: 10 }, { bookId: books[1].id, delta: 10 }, { bookId: (books.find(b => b.cat === 'aotm') || books[2]).id, delta: 10 }], override: true });
c({ action: 'adjustStockBulk', location: 'ev_k', items: [{ bookId: books[0].id, delta: 5 }], override: true });
c({ action: 'createRegion', regionId: 'rg_it', whLoc: 'wh_it', name: 'Italy', currencies: 'EUR,USD' });
c({ action: 'stockRequest', id: 'qA', location: 'ev_k', toRegion: R, items: { [books[0].id]: 12, [books[1].id]: 4 }, note: 'We are running out before the big Sunday programme, please send with Madhava' });
['Ananta', 'Bhakti', 'Chaitanya'].forEach((n, i) => c({ action: 'sell', saleId: 'pp' + i, location: 'ev_k', bookId: books[0].id, pending: true, name: n + ' Dasa Brahmacari', legs: [{ type: 'Cash', cur: 'PLN', amt: 30 }], override: true }));
c({ action: 'sell', saleId: 'pre1', location: WH, bookId: books[1].id, isPreorder: true, name: 'Lalita', legs: [{ type: 'Cash', cur: 'PLN', amt: 30 }], override: true });
c({ action: 'sell', saleId: 'inst1', location: 'ev_k', bookId: books[0].id, name: 'Radha Kunda', phone: '+48 1', legs: [{ type: 'Cash', cur: 'PLN', amt: 30 }], dueamt: 90, duecur: 'PLN', override: true });
const dIso = n => { const d = new Date(Date.now() + n * 864e5); return d.toISOString().slice(0, 10); };
c({ action: 'instSet', id: 'inst1', location: 'ev_k', contact: 'Rocco', contactId: 'rocco@example.com', amt: 30, cur: 'PLN', dates: [dIso(-20), dIso(10), dIso(40)], total: 90 });
c({ action: 'transferMulti', moves: [{ from: 'ev_k', to: WH, bookId: books[0].id, qty: 1 }], movePrefix: 'Mrc1', note: 'back' });
c({ action: 'adjustStockBulk', location: 'wh_it', items: [{ bookId: books[0].id, delta: 4 }], override: true });
c({ action: 'sendShipment', fromRegion: 'rg_it', toRegion: R, toLoc: 'ev_k', fromLoc: 'wh_it', shipId: 'sh_t1', mode: 'devotee', items: [{ bookId: books[0].id, qty: 2, fromLoc: 'wh_it' }], carrier: 'Gopal',
  parts: [{ id: 'p1', carrier: 'Gopal', phone: '+39 1', items: { [books[0].id]: 1 } }, { id: 'p2', carrier: 'Madhava', phone: '+39 2', items: { [books[0].id]: 1 }, receiver: 'Rocco' }] });
c({ action: 'adjustStockBulk', location: 'ev_k', items: [{ bookId: books[0].id, delta: 5 }], override: true });
c({ action: 'saveHolder', regionId: R, newHolderId: 'hd_t1aa', name: 'Tulasi\'s Garage' });
['Spain', 'France', 'Greece'].forEach((n, i) => c({ action: 'createRegion', regionId: 'rg_x' + i, whLoc: 'wh_x' + i, name: n, currencies: 'EUR' }));
c({ action: 'stockRequest', id: 'qB', location: 'ev_k', toRegion: R, items: { [books[1].id]: 2 }, note: 'done one', toPerson: 'gita@example.com' }); c({ action: 'stockRequestSet', id: 'qB', status: 'sent' });
c({ action: 'createEvent', eventId: 'ev_r', name: 'Parikrama', regionId: R });
c({ action: 'adjustStockBulk', location: 'ev_r', items: [{ bookId: books[0].id, delta: 3 }], override: true });
c({ action: 'closeCount', location: 'ev_r', dest: 'ev_r', keep: true, counts: { [books[0].id]: 3 }, ids: { [books[0].id]: 'rcq1' }, note: '' });
c({ action: 'createEvent', eventId: 'ev_n', name: 'Gaura Purnima', regionId: R });
c({ action: 'adjustStockBulk', location: 'hd_t1aa', items: [{ bookId: books[1].id, delta: 2 }], override: true });
['1150', '390'].forEach(v => { c({ action: 'createEvent', eventId: 'ev_c' + v, name: 'Count ' + v, regionId: R }); c({ action: 'adjustStockBulk', location: 'ev_c' + v, items: [{ bookId: books[0].id, delta: 6 }], override: true }); });
const WHO = { role: 'admin' };
const DIR = [{ email: 'isha@example.com', name: 'Isha Devi Dasi', label: 'Inventory · Poland' }, { email: 'rocco@example.com', name: 'Rocco', label: 'Regional Lead · Poland', leads: [R], phone: '+48 600 111 222', mail: 'rocco@example.com' },
  { email: 'gita@example.com', name: 'Gita Govinda', label: 'Universal' }, { email: 'rasika@example.com', name: 'Rasika', label: 'Finance' }];
const EXTRA = [{ key: 'stk:qX', group: 'req', kind: 'stock', loc: WH, id: 'qX', at: Date.now(), by: 'Elena', items: { [books[0].id]: 2 }, forLoc: 'ev_k', place: 'Europe Tour › Poland', lines: ['Sri Radha × 2'], text: 'Elena has requested 2 Books from you.' }, { key: 'instmon:inst1', group: 'req', kind: 'instmon', loc: 'ev_k', id: 'inst1', at: Date.now(), place: 'Europe Tour › Poland', lines: ['For: a book'], text: 'You have been requested to monitor a payment plan for Radha Kunda' }, { key: 'low:crit:' + books[0].id, group: 'alert', kind: 'lowcrit', loc: '', region: 'rg_hq', place: 'Delhi Warehouse', at: 0, id: books[0].id, level: 'crit', text: books[0].name + ': 40 left (under 150)' },{ key: 'rcv:sh_x1', group: 'todo', kind: 'receive', loc: WH, id: 'sh_x1', at: Date.now(), place: 'Europe Tour › Poland', items: { [books[0].id]: 3 },
    lines: [books[0].name + ' × 3', 'To: Europe Tour › Poland', 'Sent by: Gita Govinda'], text: 'When 3 books arrive from Delhi Warehouse, count them, and then mark them as received.' },
  { key: 'sup:s1', group: 'req', kind: 'support', loc: '', id: 's1', at: Date.now(), by: 'Elena', place: 'Books in Transit', lines: ['“Two books are missing from the box that came from Delhi on Tuesday”', 'About: A shipment'], text: 'Elena has asked you for help (A shipment).',
    byPhone: '+39 333 444 5555', byEmail: 'elena.from.rome.festival@example.com', help: true,
    chat: [{ by: 'Elena', at: Date.now() - 3600e3, text: 'Two books are missing from the box that came from Delhi on Tuesday', mine: false },
      { by: 'Gita Govinda', at: Date.now() - 1800e3, text: 'Which box? The one with the green tape?', mine: true }] }];
c({ action: 'sell', saleId: 'poab12_k3j9x2_1', location: WH, bookId: books[0].id, isPreorder: true, name: 'Madhavi', comments: 'Pick up Sunday', legs: [{ type: 'Cash', cur: 'PLN', amt: 30 }], override: true });
const SHOT = process.env.SHOT || '/tmp';
(async () => {
  const browser = await chromium.launch();
  const t = [];
  const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_2 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.2 Mobile/15E148 Safari/604.1';
  const posted = [];
  m.call({ action: 'qrSave', scope: 'SEASON', season: SA, rows: [] });
  for (const vp of [{ width: 1150, height: 900, tag: '1150' }, { width: 390, height: 844, tag: '390' }]) {
    const page = await browser.newPage(Object.assign({ viewport: { width: vp.width, height: vp.height } }, vp.ua ? { userAgent: vp.ua } : {}));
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
          places: [{ id: R, name: 'Poland', label: 'Poland · Europe Tour', kind: 'region' }] } }) });
        if (p.action === 'expList') return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ ok: true, result: [] }) });
        if (p.action === 'peopleDir') return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ ok: true, result: DIR }) });
        if (p.action === 'supportInfo') { posted.push(p); return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ ok: true, result: {
          cats: [{ id: 'app', name: 'App problem or question', who: 'owner', people: [] }, { id: 'ship', name: 'A shipment', who: 'sender', people: [] }, { id: 'fin', name: 'Money, payments or reimbursements', who: 'finance', people: [] }],
          dir: DIR, suggest: p.cat === 'fin' ? [DIR[3]] : [DIR[2]], may: true } }) }); }
        if (p.action === 'supportList') return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ ok: true, result: { forMe: [{ id: 'sup:s1', status: 'open', by: 'Elena', subject: 'Two books missing from the Delhi box', at: Date.now(), byPhone: '+39 333 444 5555', byEmail: 'elena@example.com', lines: ['About: A shipment'], chat: EXTRA[1].chat }, { id: 'sup:s0', status: 'solved', by: 'Madhava', subject: 'Receipt printer prints blank pages', at: Date.now() - 864e5, chat: [] }], mine: [{ id: 'sup:m1', status: 'open', to: 'Rasika', subject: 'Italy shipping cost missing', at: Date.now(), chat: [] }, { id: 'sup:m2', status: 'open', to: 'Rocco', subject: 'Asked and then delegated', delegated: true, at: Date.now(), chat: [] }], passed: [{ id: 'sup:d1', status: 'open', by: 'Elena', to: 'Rasika', subject: 'Card machine broken', at: Date.now(), chat: [] }, { id: 'sup:d2', status: 'solved', by: 'Elena', to: 'Rocco', subject: 'Old one now solved', at: Date.now() - 9e5, answeredAt: Date.now(), chat: [] }] } }) });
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
      CONFIG.GOOGLE_CLIENT_ID = CONFIG.GOOGLE_CLIENT_ID || 'test-client'; SESSION.set('test-session'); bellDraw(); renderAll(); });
    await page.evaluate(() => goTo('region', STATE.regions[0].regionId)); await page.waitForTimeout(800);
    await page.evaluate(() => goTo('region', STATE.regions[0].regionId)); await page.waitForTimeout(800);
    const sent = () => posted.map(p => p.action);
    // A spreadsheet pre-order (b462 ids), at the region's warehouse.
    await page.evaluate(() => renderAll()); await page.waitForTimeout(300);
    await page.evaluate(R => goTo('region', R), R); await page.waitForTimeout(700);

    // ---- Pre-orders from the spreadsheet: ordinary pre-orders with a city bubble ----
    t.push([vp.tag + ': the special Pre-Order Sheet list is not shown', await page.evaluate(() => { const p = document.querySelector('#poSheetPanel'); return !p || p.style.display === 'none'; })]);
    const bub = await page.evaluate(() => [...document.querySelectorAll('#log .log-item')].filter(x => /Madhavi/.test(x.textContent)).map(x => (x.querySelector('.badge.po-loc') || {}).textContent || '')[0]);
    t.push([vp.tag + ': in the Sales Log with its city as a bubble ("' + bub + '")', !!bub]);

    // ---- Books in transit above the Sales Log at a region ----
    const order = await page.evaluate(() => { const tp = document.querySelector('#transitPanel'), lg = document.querySelector('#regionCols .log-col > section[data-fold="log"]');
      return { shown: tp && tp.style.display !== 'none', above: !!(tp && lg && (tp.compareDocumentPosition(lg) & Node.DOCUMENT_POSITION_FOLLOWING)) }; });
    t.push([vp.tag + ': region: Books in Transit sits above the Sales Log (' + JSON.stringify(order) + ')', !order.shown || order.above]);
    await page.evaluate(() => goTo('event', 'ev_k')); await page.waitForTimeout(600);
    const order2 = await page.evaluate(() => { const tp = document.querySelector('#transitPanel'), lg = document.querySelector('#regionCols .log-col > section[data-fold="log"]');
      return { shown: tp && tp.style.display !== 'none', below: !!(tp && lg && (lg.compareDocumentPosition(tp) & Node.DOCUMENT_POSITION_FOLLOWING)) }; });
    t.push([vp.tag + ': event: still under the Sales Log (' + JSON.stringify(order2) + ')', !order2.shown || order2.below]);

    // ---- Transfer currencies: origin, destination, USD ----
    await page.evaluate(R => goTo('region', R), R); await page.waitForTimeout(500);
    const curs = await page.evaluate(() => { const f = STATE.regions[0], it = (STATE.allRegions || STATE.regions).find(r => r.regionId === 'rg_it');
      transferStockModal({ fromLoc: f.whLoc, toLoc: 'wh_it' }); return { from: (f.currencies || [])[0], to: ((regionById('rg_it') || {}).currencies || [])[0] }; });
    await page.waitForTimeout(900);
    await page.evaluate(() => { const y = document.querySelector('input[name="xfShipQ"][value="1"]'); if (y) { y.checked = true; y.dispatchEvent(new Event('change', { bubbles: true })); } });
    const opts = await page.evaluate(() => [...(document.querySelector('#xfShipCur') || { options: [] }).options].map(o => o.value).slice(0, 4));
    t.push([vp.tag + ': shipping currency list starts ' + opts.join(', ') + ' (origin ' + curs.from + ', destination ' + curs.to + ', then USD)', opts.length > 2 && opts[0] === curs.from && opts[1] === (curs.to === curs.from ? 'USD' : curs.to) && opts.indexOf('USD') === (curs.to === curs.from || curs.to === 'USD' ? 1 : 2)]);
    await page.evaluate(() => closeModal());

    // ---- Reconcile in steps ----
    const EV = 'ev_c' + vp.tag;
    await page.evaluate(EV => goTo('event', EV), EV); await page.waitForTimeout(700);
    await page.click('#invHeading .tl-recon'); await page.waitForTimeout(700);
    const vis = () => page.evaluate(() => [...document.querySelectorAll('#modal .rc-step')].filter(s => !s.hidden).map(s => s.dataset.s).join());
    t.push([vp.tag + ': Reconcile opens on step 1, Books only (' + await vis() + ')', await vis() === 'books' && await page.evaluate(() => $('#rcBack').hidden && !$('#rcNext').hidden)]);
    const exp = await page.evaluate(() => Number(document.querySelector('#modal .rc-in').dataset.exp));
    await page.evaluate(() => document.querySelectorAll('#modal .rc-in').forEach((x, k) => { x.value = String(k ? x.dataset.exp : Number(x.dataset.exp) - 2); x.dispatchEvent(new Event('input', { bubbles: true })); }));
    await page.screenshot({ path: SHOT + '/tbs-b469-recon1-' + vp.tag + '.png' });
    await page.click('#rcNext'); await page.waitForTimeout(300);
    t.push([vp.tag + ': Next: Money (' + await vis() + ')', await vis() === 'money']);
    const pin = await page.$('#modal .rc-pin');
    if (pin) { await pin.fill('55'); }
    await page.click('#rcNext'); await page.waitForTimeout(300);
    t.push([vp.tag + ': Next: Notes and finish, with the two transfer buttons (' + await vis() + ')', await vis() === 'finish' && await page.evaluate(() => !!$('#ccGo').offsetParent && !!$('#ccRet').offsetParent && $('#rcNext').hidden)]);
    if (await page.$('#rcNote')) await page.fill('#rcNote', 'Counted with Tulasi');   // b569: the owner only
    await page.screenshot({ path: SHOT + '/tbs-b469-recon3-' + vp.tag + '.png' });
    await page.click('#rcBack'); await page.waitForTimeout(300);
    t.push([vp.tag + ': Back: Money again, the cash still typed', await vis() === 'money' && (!pin || await page.evaluate(() => document.querySelector('#modal .rc-pin').value === '55'))]);
    await page.click('#rcNext'); await page.waitForTimeout(300);
    const before = posted.length;
    await page.click('#ccRet'); await page.waitForTimeout(1500);
    t.push([vp.tag + ': Return to Warehouse opens Transfer Stock, nothing saved yet (' + sent().slice(before).join(',') + ')', await page.evaluate(() => !!document.querySelector('#xfBody')) && !sent().slice(before).some(a => /closeCount|reconPay|reconNote/.test(a))]);
    const row = await page.evaluate(() => { const i = document.querySelector('#xfBody .xf-in'); return { v: i.value, max: i.max }; });
    t.push([vp.tag + ': …only the counted books (' + row.v + ' of max ' + row.max + ')', Number(row.max) === exp - 2]);
    t.push([vp.tag + ': …with a Back button', await page.evaluate(() => !$('#xfBack').hidden)]);
    await page.click('#xfBack'); await page.waitForTimeout(800);
    const back = await page.evaluate(() => ({ step: [...document.querySelectorAll('#modal .rc-step')].filter(s => !s.hidden).map(s => s.dataset.s).join(), c0: (document.querySelector('#modal .rc-in') || {}).value, note: ($('#rcNote') || {}).value }));
    t.push([vp.tag + ': Back returns to Reconcile, everything still typed (' + JSON.stringify(back) + ')', back.step === 'finish' && Number(back.c0) === exp - 2 && back.note === 'Counted with Tulasi']);
    await page.click('#rcCancel'); await page.waitForTimeout(500);
    t.push([vp.tag + ': Cancel closes it and saves nothing', await page.evaluate(() => !document.querySelector('#overlay').classList.contains('show')) && !sent().slice(before).some(a => /closeCount|reconPay|reconNote/.test(a))]);
    await page.click('#invHeading .tl-recon'); await page.waitForTimeout(700);
    t.push([vp.tag + ': opened again it starts from scratch', await page.evaluate(() => [...document.querySelectorAll('#modal .rc-in')].every(i => i.value === '') && ($('#rcNote') || {}).value === '') && await vis() === 'books']);
    // Through to the end: the count is saved as the transfer goes.
    await page.evaluate(() => document.querySelectorAll('#modal .rc-in').forEach((x, k) => { x.value = String(k ? x.dataset.exp : Number(x.dataset.exp) - 2); x.dispatchEvent(new Event('input', { bubbles: true })); }));
    await page.click('#rcNext'); await page.waitForTimeout(200); if (await vis() === 'money') { await page.click('#rcNext'); await page.waitForTimeout(200); }
    const b2 = posted.length;
    await page.click('#ccRet'); await page.waitForTimeout(1500);
    await page.evaluate(() => { const x = document.querySelector('#xfBody [data-xft="now"]'); if (x && !x.checked) { x.checked = true; x.dispatchEvent(new Event('change', { bubbles: true })); } }); await page.waitForTimeout(500);
    await page.click('#xfGo'); await page.waitForTimeout(1500);
    const s2 = sent().slice(b2);
    const iC = s2.indexOf('closeCount'), iT = s2.findIndex(a => /transferMulti|sendShipment/.test(a));
    t.push([vp.tag + ': the transfer saves the count first, then moves the books (' + s2.join(',') + ')', iC >= 0 && iT > iC]);
    await page.evaluate(() => closeModal()); await page.waitForTimeout(300);
    // A warehouse: Save on the last step.
    await page.evaluate(R => goTo('region', R), R); await page.waitForTimeout(600);
    const b3 = posted.length;
    await page.evaluate(WH => reconModal(WH), WH); await page.waitForTimeout(700);
    await page.evaluate(() => document.querySelectorAll('#modal .rc-in').forEach(x => { x.value = x.dataset.exp; x.dispatchEvent(new Event('input', { bubbles: true })); }));
    await page.click('#rcNext'); await page.waitForTimeout(200); if (await vis() === 'money') { await page.click('#rcNext'); await page.waitForTimeout(200); }
    t.push([vp.tag + ': warehouse: Save on the last step, no transfer buttons', await page.evaluate(() => !!$('#rcSave').offsetParent && !$('#ccRet'))]);
    await page.click('#rcSave'); await page.waitForTimeout(1200);
    t.push([vp.tag + ': …saved, and the window is gone (' + sent().slice(b3).join(',') + ')', sent().slice(b3).includes('closeCount') && await page.evaluate(() => !document.querySelector('#overlay').classList.contains('show'))]);


    // ---- Every expense asks whether it is to be reimbursed ----
    await page.evaluate(R => goTo('region', R), R); await page.waitForTimeout(500);
    await page.evaluate(() => expensesModal()); await page.waitForTimeout(1500);
    if (!(await page.$('#xSave'))) console.log('EXPDBG', (await page.evaluate(() => (document.querySelector('#modal') || {}).innerText || 'none')).slice(0, 500));
    t.push([vp.tag + ': the expense form asks "Do you want this expense reimbursed?" with nothing chosen', await page.evaluate(() => /Do you want this expense reimbursed\?/.test(document.querySelector('#modal').textContent) && [...document.querySelectorAll('#modal input[name="xRbQ"]')].length === 2 && ![...document.querySelectorAll('#modal input[name="xRbQ"]')].some(r => r.checked))]);
    await page.evaluate(() => { const a = $('#xAmt'); if (a) { a.value = '120'; a.dispatchEvent(new Event('input', { bubbles: true })); } const d = $('#xDesc'); if (d) { d.value = 'Tape'; d.dispatchEvent(new Event('input', { bubbles: true })); } });
    const sel = await page.$('#xPayType'); if (sel) await page.evaluate(() => { const s = $('#xPayType'); const o = [...s.options].find(o => o.value); if (o) { s.value = o.value; s.dispatchEvent(new Event('change', { bubbles: true })); } });
    await page.evaluate(() => $('#xSave').click()); await page.waitForTimeout(400);
    const e1 = await page.evaluate(() => ($('#modalErr') || {}).textContent || '');
    t.push([vp.tag + ': not answered: it asks ("' + e1 + '")', /reimbursed/.test(e1) || /Say/.test(e1) || e1.length > 0]);
    await page.evaluate(() => { const r = document.querySelector('#modal input[name="xRbQ"][value="reimburse"]'); r.checked = true; r.dispatchEvent(new Event('change', { bubbles: true })); }); await page.waitForTimeout(400);
    t.push([vp.tag + ': Yes: the pay-back questions appear', await page.evaluate(() => !!$('#xMethod') || /Pay me back/.test(document.querySelector('#modal').textContent))]);
    await page.evaluate(() => { const q = document.querySelector('#modal .exp-rbq'); if (q) q.scrollIntoView({ block: 'start' }); }); await page.waitForTimeout(200);
    console.log('RBQ', vp.tag, await page.evaluate(() => [...document.querySelectorAll('#modal .exp-rbq .ch-tick')].map(l => l.scrollWidth + '/' + l.clientWidth + ' ' + getComputedStyle(l).display + ' ' + getComputedStyle(l).overflowX).join(' ; ')));
    await page.screenshot({ path: SHOT + '/tbs-b469-expense-' + vp.tag + '.png' });
    t.push([vp.tag + ': the expense window fits (' + JSON.stringify(await over()) + ')', (await over()).length === 0]);
    await page.evaluate(() => closeModal());

    // ---- The installment link opens the sale from anywhere ----
    await page.evaluate(() => goTo('season')); await page.waitForTimeout(500);
    await page.evaluate(([SA, R]) => { location.hash = '#inst=inst1@ev_k@' + SA + '@' + R; }, [SA, R]); await page.waitForTimeout(2000);
    t.push([vp.tag + ': the link #inst=id@place@season@region opens the sale at Krakow', await page.evaluate(() => CUR_LOC === 'ev_k' && [...document.querySelectorAll('.log-item.open')].some(x => /Radha Kunda/.test(x.textContent)))]);
    t.push([vp.tag + ': nothing on the page overflows', await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)]);
    if (errors.length) t.push([vp.tag + ': page errors: ' + errors.slice(0, 3).join(' | '), false]);
    await page.close();
  }
  await browser.close();
  const bad = t.filter(x => !x[1]);
  t.forEach(x => console.log((x[1] ? '  ✓ ' : '  ✗ ') + x[0]));
  console.log(bad.length ? bad.length + ' FAILED' : 'browser-b469: all ' + t.length + ' passed');
  process.exit(bad.length ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
