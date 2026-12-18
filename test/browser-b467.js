/* Optional, needs Playwright + Chromium: node test/browser-b467.js
   b467 (Gita, 18 Dec 17:52 IST round, practice): boxes show the stock to ship; Help and Requests for you as two
   boxed sections each with Active / Resolved / Delegated; "Delegate" wording; sub-warehouses under their
   warehouse in place lists; no transfer into an event being reconciled; Reconcile without the drop-down, and
   steady when it opens Transfer; Location Admin with + Sub-Warehouse; one sub-warehouse is not asked about;
   "I don't know the cost" clears the cost; drop-downs with room to breathe; nothing overflows.
   (Set-up shared with browser-b464/b466.) */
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
const WHO = { role: 'admin' };
const DIR = [{ email: 'isha@example.com', name: 'Isha Devi Dasi', label: 'Inventory · Poland' }, { email: 'rocco@example.com', name: 'Rocco', label: 'Regional Lead · Poland', leads: [R], phone: '+48 600 111 222', mail: 'rocco@example.com' },
  { email: 'gita@example.com', name: 'Gita Govinda', label: 'Universal' }, { email: 'rasika@example.com', name: 'Rasika', label: 'Finance' }];
const EXTRA = [{ key: 'low:crit:' + books[0].id, group: 'alert', kind: 'lowcrit', loc: '', region: 'rg_hq', place: 'Delhi Warehouse', at: 0, id: books[0].id, level: 'crit', text: books[0].name + ': 40 left (under 150)' },{ key: 'rcv:sh_x1', group: 'todo', kind: 'receive', loc: WH, id: 'sh_x1', at: Date.now(), place: 'Europe Tour › Poland', items: { [books[0].id]: 3 },
    lines: [books[0].name + ' × 3', 'To: Europe Tour › Poland', 'Sent by: Gita Govinda'], text: 'When 3 books arrive from Delhi Warehouse, count them, and then mark them as received.' },
  { key: 'sup:s1', group: 'req', kind: 'support', loc: '', id: 's1', at: Date.now(), by: 'Elena', place: 'Books in Transit', lines: ['“Two books are missing from the box that came from Delhi on Tuesday”', 'About: A shipment'], text: 'Elena has asked you for help (A shipment).',
    byPhone: '+39 333 444 5555', byEmail: 'elena.from.rome.festival@example.com', help: true,
    chat: [{ by: 'Elena', at: Date.now() - 3600e3, text: 'Two books are missing from the box that came from Delhi on Tuesday', mine: false },
      { by: 'Gita Govinda', at: Date.now() - 1800e3, text: 'Which box? The one with the green tape?', mine: true }] }];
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
    page.on('pageerror', e => errors.push(e.message));
    await page.route('**/*', async route => {
      const url = route.request().url();
      if (url.includes('script.google.com')) {
        let p = {}; try { p = JSON.parse(route.request().postData() || '{}'); } catch (e) {}
        if (p.action === 'notices') { m.ev('sheetMemoClear_()'); return route.fulfill({ status: 200, contentType: 'application/json',
          body: JSON.stringify({ ok: true, result: { items: EXTRA.concat(m.ev('noticesFor_(' + JSON.stringify(WHO) + ', "U", "")')), mail: '', mine: [], lowOff: [{ id: books[1].id, name: books[1].name, qty: 90, level: 'crit' }] } }) }); }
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


    // ---- Location Admin, with + Sub-Warehouse, at every level ----
    for (const lv of ['region', 'event', 'season']) {
      await page.evaluate(([lv, R]) => lv === 'region' ? goTo('region', R) : lv === 'event' ? goTo('event', 'ev_k') : goTo('season'), [lv, R]); await page.waitForTimeout(700);
      t.push([vp.tag + ': ' + lv + ': menu section is "Location Admin" with + Sub-Warehouse', await page.evaluate(() => { const g = [...document.querySelectorAll('#sideNav .sn-group')].find(x => /Location Admin/.test((x.querySelector('.sn-gh')||{}).textContent||''));
        return !!g && !!g.querySelector('[data-act="splitwh"]') && ![...document.querySelectorAll('#sideNav .sn-gh')].some(h => /(Region|Event|Season) Admin/.test(h.textContent)); })]);
    }
    await page.evaluate(() => goTo('season')); await page.waitForTimeout(500);
    await page.evaluate(() => swAddAnywhere()); await page.waitForTimeout(400);
    t.push([vp.tag + ': at the season, + Sub-Warehouse asks which warehouse (searchable)', !!(await page.$('#swAddC .pp-in'))]);
    await page.evaluate(() => closeModal());
    await page.evaluate(R => goTo('region', R), R); await page.waitForTimeout(700);
    t.push([vp.tag + ': no + Sub-Warehouse button in the Inventory heading', await page.evaluate(() => { const b = document.querySelector('#invHeading .tl-split'); return !b || b.hidden || !b.offsetParent; })]);

    // ---- Selling: one sub-warehouse holding the book is not asked about ----
    await page.evaluate(id => sellFromWarehouse(id), books[1].id); await page.waitForTimeout(500);
    t.push([vp.tag + ': one sub-warehouse has it: no "Selling from where?"', !/Selling from where\?/.test(await page.evaluate(() => (document.querySelector('#modal')||{}).textContent || ''))]);
    await page.evaluate(() => closeModal());

    // ---- Notifications: Help and Requests for you, two boxes ----
    await page.evaluate(() => bellModal()); await page.waitForTimeout(1400);
    const secs = await page.$$eval('#ntBody > .nt-sec', ss => ss.map(s => ({ h: (s.querySelector('.nt-h')||{}).textContent || '', b: getComputedStyle(s).borderTopWidth, r: getComputedStyle(s).borderTopLeftRadius })));
    t.push([vp.tag + ': sections ' + secs.map(x => x.h.replace(/\s*\d+$/, '')).join(' | '), secs.some(x => /^Requests for you/.test(x.h)) && secs.some(x => /^Help/.test(x.h))]);
    t.push([vp.tag + ': each section is in a container box', secs.length > 1 && secs.every(x => parseFloat(x.b) >= 1 && parseFloat(x.r) >= 8)]);
    t.push([vp.tag + ': both have Active, Resolved and Delegated', await page.evaluate(() => ['req', 'help'].every(m => [...document.querySelectorAll('[data-rqm="' + m + '"]')].map(b => b.textContent.replace(/\s+\d+$/, '').trim()).join() === 'Active,Resolved,Delegated'))]);
    t.push([vp.tag + ': the call for help is under Help, not Requests', await page.evaluate(() => { const s = [...document.querySelectorAll('#ntBody > .nt-sec')]; const h = s.find(x => /^Help/.test(x.querySelector('.nt-h').textContent)), r = s.find(x => /^Requests for you/.test(x.querySelector('.nt-h').textContent));
      return /Elena has asked you for help/.test(h.textContent) && !/Elena has asked you for help/.test(r.textContent); })]);
    t.push([vp.tag + ': its button says Delegate', await page.evaluate(() => [...document.querySelectorAll('#ntBody [data-act="ntpass"]')].every(b => b.textContent.trim() === 'Delegate') && document.querySelectorAll('#ntBody [data-act="ntpass"]').length > 0)]);
    await page.click('[data-rqm="help"][data-rqtab="delegated"]'); await page.waitForTimeout(500);
    const dl = await page.textContent('#ntBody');
    t.push([vp.tag + ': Help › Delegated: one you asked and then delegated is there', /Asked and then delegated/.test(dl) && /Card machine broken/.test(dl)]);
    t.push([vp.tag + ': …"delegated to", never "passed"', /delegated to/.test(dl) && !/passed/i.test(dl)]);
    t.push([vp.tag + ': nothing overflows in the bell (' + await over() + ')', !(await over()).length]);
    await page.screenshot({ path: SHOT + '/tbs-b467-bell-' + vp.tag + '.png' });
    await page.evaluate(() => { HELPR.data = null; helpReqsOpen && helpReqsOpen(); }); await page.waitForTimeout(900);
    await page.evaluate(() => { const b = document.querySelector('[data-hrtab="delegated"]'); if (b) b.click(); }); await page.waitForTimeout(300);
    t.push([vp.tag + ': Help Requests › Delegated has it too; not under Active', /Asked and then delegated/.test(await page.evaluate(() => (document.querySelector('.hr-body')||{}).textContent||''))
      && await page.evaluate(() => !helpReqsAll().some(r => r.id === 'sup:m2' && hrTabOf(r) === 'active'))]);
    await page.evaluate(() => { try{ closeModal(); }catch(e){} });

    // ---- Transfer: boxes show the stock to ship; sub-warehouses under their warehouse; reconciling event refused ----
    await page.evaluate(w => transferStockModal({ fromLoc: w }), WH); await page.waitForTimeout(1200);
    await page.click('#xfTo .pp-in'); await page.waitForTimeout(300);
    const order = await page.$$eval('#xfTo .pp-list .pp-row', rs => rs.map(r => r.className.match(/pp-(region|event|holder)/)[1] + ':' + r.textContent.replace(/(warehouse|sub-warehouse)$/, '').trim()));
    const iR = order.findIndex(x => /^region:Poland/.test(x)), iH = order.findIndex(x => /^holder:/.test(x));
    t.push([vp.tag + ': the sub-warehouse sits right under its warehouse (' + order.slice(Math.max(0, iR - 1), iR + 3).join(' / ') + ')', iR >= 0 && iH === iR + 1]);
    await page.click('#xfTo .pp-row[data-loc="ev_r"]'); await page.waitForTimeout(300);
    t.push([vp.tag + ': picking Parikrama (being reconciled) says Gita\'s words', (await page.evaluate(() => (document.querySelector('#xfTo + .pp-err')||{}).textContent || '')) === 'This event is currently being reconciled, which means that it is over. Please select an active event.']);
    t.push([vp.tag + ': …and it is not picked', await page.evaluate(() => !/Parikrama/.test(document.querySelector('#xfTo .pp-in').value))]);
    await page.click('#xfTo .pp-in'); await page.waitForTimeout(200); await page.click('#xfTo .pp-row[data-loc="ev_n"]'); await page.waitForTimeout(700);
    t.push([vp.tag + ': an active event is taken, the message goes', await page.evaluate(() => /Gaura Purnima/.test(document.querySelector('#xfTo .pp-in').value) && !document.querySelector('#xfTo + .pp-err'))]);
    if (await page.$('#xfBody [data-xft="travel"]')) await page.check('#xfBody [data-xft="travel"]'); else await page.selectOption('#xfTravel', 'travel');
    await page.waitForTimeout(400);
    await page.selectOption('#xfPack', 'boxes'); await page.waitForTimeout(500);
    t.push([vp.tag + ': Itemized Boxes still shows the stock to ship', await page.evaluate(() => { const s = document.querySelector('#xfBoxes .bx-stock'); return !!s && /Stock to ship/.test(s.textContent) && s.querySelectorAll('.bx-sl').length >= 2 && /10 in stock · 0 in boxes · 10 left/.test(s.textContent); })]);
    // A mixed box with 4 of the first title: the stock line follows.
    await page.selectOption('#xfBoxes .bx-cat', 'mixed'); await page.waitForTimeout(300);
    await page.evaluate(id => { const sel = document.querySelector('#xfBoxes .bx-mb'); sel.value = id; sel.dispatchEvent(new Event('change', { bubbles: true })); }, books[0].id); await page.waitForTimeout(200);
    await page.fill('#xfBoxes .bx-mq', '4'); await page.fill('#xfBoxes .bx-n', '1'); await page.waitForTimeout(300);
    const line = await page.evaluate(n => [...document.querySelectorAll('#xfBoxes .bx-sl')].map(x => x.textContent).find(x => x.includes(n)) || '', books[0].name);
    const mm = /(\d+) in stock · 4 in boxes · (\d+) left/.exec(line);
    t.push([vp.tag + ': …4 in a box: "' + line.replace(/\s+/g, ' ').trim() + '"', !!mm && Number(mm[1]) - 4 === Number(mm[2])]);
    t.push([vp.tag + ': a mixed-box line: title and number line up ' + await page.evaluate(() => [...document.querySelectorAll('#xfBoxes .bx-mline > *')].map(e => { const r = e.getBoundingClientRect(), c = getComputedStyle(e); return e.tagName + ' ' + Math.round(r.top) + '/' + Math.round(r.height) + ' ' + c.padding + ' ' + c.minHeight; }).join(', ')), await page.evaluate(() => { const l = document.querySelector('#xfBoxes .bx-mline'); const a = l.querySelector('select').getBoundingClientRect(), b = l.querySelector('input').getBoundingClientRect(); return Math.abs(a.top - b.top) <= 1 && Math.abs(a.bottom - b.bottom) <= 1; })]);
    t.push([vp.tag + ': nothing overflows in Transfer boxes (' + await over() + ')', !(await over()).length]);
    await page.evaluate(() => document.querySelector('#xfBoxes').scrollIntoView());
    await page.screenshot({ path: SHOT + '/tbs-b467-boxes-' + vp.tag + '.png' });
    // ---- "I don't know the cost" clears a typed cost ----
    const amt = await page.$('#xfShipAmt');
    if (amt) {
      await page.evaluate(() => { const y = document.querySelector('input[name="xfShip"][value="yes"], [data-k="xfShip"][value="yes"]'); if (y) { y.checked = true; y.dispatchEvent(new Event('change', { bubbles: true })); } });
      await page.waitForTimeout(200);
      await page.evaluate(() => { const a = document.querySelector('#xfShipAmt'); a.value = '450'; a.dispatchEvent(new Event('input', { bubbles: true })); const u = document.querySelector('#xfShipUnk'); u.checked = true; u.dispatchEvent(new Event('change', { bubbles: true })); });
      await page.waitForTimeout(200);
      t.push([vp.tag + ': ticking "I don\'t know the cost" erases the 450 typed', await page.evaluate(() => document.querySelector('#xfShipAmt').value === '')]);
    } else t.push([vp.tag + ': shipping cost box present', false]);
    // ---- Drop-downs breathe ----
    t.push([vp.tag + ': drop-downs have room (padding ≥ 6px, height ≥ 34px)', await page.evaluate(() => [...document.querySelectorAll('#modal select, #modal .pp > .pp-in')].filter(e => e.offsetParent).every(e => { const c = getComputedStyle(e); return parseFloat(c.paddingTop) >= 6 && e.getBoundingClientRect().height >= 33.5; }))]);
    await page.evaluate(() => { const s = document.querySelector('#xfBoxes .bx-cat'); if (s) s.scrollIntoView({ block: 'center' }); });
    await page.screenshot({ path: SHOT + '/tbs-b467-dropdowns-' + vp.tag + '.png' });
    await page.evaluate(() => closeModal());

    // ---- Reconcile: no drop-down; count, then two buttons; Transfer opens steadily ----
    await page.evaluate(() => goTo('event', 'ev_k')); await page.waitForTimeout(800);
    await page.evaluate(() => reconModal('ev_k')); await page.waitForTimeout(700);
    t.push([vp.tag + ': no "Where are the books going?"', !(await page.$('#ccDest')) && !/Where are the books going/.test(await page.textContent('#modal'))]);
    t.push([vp.tag + ': the two buttons: Transfer to Next Event, Return to Warehouse', /Transfer to Next Event/.test(await page.textContent('#ccGo')) && /Return to Warehouse/.test(await page.textContent('#ccRet'))]);
    // Typing a count: nothing is judged until typing stops.
    const inp = await page.$('#modal .rc-in');
    await inp.click(); await page.keyboard.type('1');
    const mid = await page.evaluate(() => (document.querySelector('#modal .cl-diff')||{}).textContent || '');
    await page.keyboard.type('0'); await page.waitForTimeout(600);
    const end = await page.evaluate(() => (document.querySelector('#modal .cl-diff')||{}).textContent || '');
    t.push([vp.tag + ': book count shows nothing mid-typing ("' + mid + '"), then the real difference ("' + end + '")', mid === '' && end !== '']);
    await page.screenshot({ path: SHOT + '/tbs-b467-reconcile-' + vp.tag + '.png' });
    await page.evaluate(() => document.querySelectorAll('#modal .rc-in').forEach(i => { i.value = i.dataset.exp; i.dispatchEvent(new Event('input', { bubbles: true })); }));
    // Watch the window for 2.5 s after the tap: it should change once (Reconcile → Transfer Stock) and stay.
    await page.evaluate(() => { window.__tw = []; const t0 = performance.now(); let last = '';
      const tick = () => { const h = (document.querySelector('#modal .m-head h3, #modal h3, #modal .m-title')||{}).textContent || ''; const s = document.querySelector('#overlay') && document.querySelector('#overlay').classList.contains('show') ? 'open' : 'shut';
        const mb = document.querySelector('#modal'), r = mb ? mb.getBoundingClientRect() : {top:0,height:0};
        const k = s + '|' + h + '|top' + Math.round(r.top) + '|y' + Math.round(scrollY); if (k !== last) { window.__tw.push(Math.round(performance.now() - t0) + 'ms ' + k); last = k; } if (performance.now() - t0 < 2500) requestAnimationFrame(tick); };
      requestAnimationFrame(tick); });
    await page.click('#ccRet'); await page.waitForTimeout(2700);
    const tw = await page.evaluate(() => window.__tw);
    t.push([vp.tag + ': Return to Warehouse opens Transfer once, steady (' + tw.join(' → ') + ')', tw.length <= 3 && /Transfer/.test(tw[tw.length - 1])]);
    t.push([vp.tag + ': …with the warehouse filled in', await page.evaluate(() => /Warehouse|Poland/.test((document.querySelector('#xfTo .pp-in')||{}).value || ''))]);
    await page.screenshot({ path: SHOT + '/tbs-b467-recon-transfer-' + vp.tag + '.png' });
    await page.evaluate(() => closeModal());

    // ---- The installment emails' link opens the sale's Next Payment window at its place ----
    await page.evaluate(R => goTo('region', R), R); await page.waitForTimeout(600);
    await page.evaluate(() => { location.hash = '#inst=inst1@ev_k'; }); await page.waitForTimeout(1500);
    t.push([vp.tag + ': email link #inst=… opens Next Payment for Radha Kunda at Krakow', await page.evaluate(() => CUR_LOC === 'ev_k' && /Next Payment/.test((document.querySelector('#modal')||{}).textContent || '') && location.hash === '')]);
    await page.evaluate(() => closeModal());
    t.push([vp.tag + ': nothing on the page overflows', await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)]);
    if (errors.length) t.push([vp.tag + ': page errors: ' + errors.slice(0, 3).join(' | '), false]);
    await page.close();
  }
  await browser.close();
  const bad = t.filter(x => !x[1]);
  t.forEach(x => console.log((x[1] ? '  ✓ ' : '  ✗ ') + x[0]));
  console.log(bad.length ? bad.length + ' FAILED' : 'browser-b467: all ' + t.length + ' passed');
  process.exit(bad.length ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
