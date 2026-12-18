/* Optional, needs Playwright + Chromium: node test/browser-b468.js
   b468 (Gita, 18 Dec 21:59 / 22:03 / 22:06 IST round, practice): boxes show the chosen title's stock only; notifications
   have plain-text links to each section, Active / Delegated / Resolved, Delegate on requests; Reconcile's uncounted
   books are not offered for the transfer; Reconcile on the inventory heading; no close checklist; sub-warehouses
   in Search; a new sub-warehouse's name shows at once; Request More Stock's search in the books box; the
   installment link opens the sale in the Sales Log. (Set-up shared with browser-b464/b466/b467.) */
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


    // ---- Notifications ----
    await page.evaluate(() => bellModal()); await page.waitForTimeout(1400);
    const jump = await page.$$eval('#ntBody .nt-jump a', as => as.map(a => a.textContent));
    t.push([vp.tag + ': plain-text links at the top: ' + jump.join(' · '), jump.length >= 3 && jump.some(x => /^Requests for you/.test(x)) && jump.some(x => /^Help/.test(x))
      && await page.evaluate(() => { const a = document.querySelector('#ntBody .nt-jump a'); const c = getComputedStyle(a); return !a.closest('button') && c.backgroundColor === 'rgba(0, 0, 0, 0)' && /underline/.test(c.textDecorationLine); })]);
    await page.evaluate(() => { const a = [...document.querySelectorAll('#ntBody .nt-jump a')].find(x => /^On your To Do/.test(x.textContent)); a.click(); }); await page.waitForTimeout(1200);
    t.push([vp.tag + ': a link takes you to its section', await page.evaluate(() => { const s = [...document.querySelectorAll('#ntBody > .nt-sec')].find(x => /^On your To Do/.test(x.querySelector('.nt-h').textContent)); const r = s.getBoundingClientRect(), b = document.querySelector('#ntBody').getBoundingClientRect(); return (r.top < b.top + 140 && r.top >= b.top - 2) || Math.abs(document.querySelector('#ntBody').scrollTop - (document.querySelector('#ntBody').scrollHeight - document.querySelector('#ntBody').clientHeight)) <= 2; })]);
    t.push([vp.tag + ': tabs read Active, Delegated, Resolved', await page.evaluate(() => ['req', 'help'].every(m => [...document.querySelectorAll('[data-rqm="' + m + '"]')].map(b => b.textContent.replace(/\s+\d+$/, '').trim()).join() === 'Active,Delegated,Resolved'))]);
    const dels = await page.evaluate(() => [...document.querySelectorAll('#ntBody details[data-key]')].filter(d => /^(stk:|instmon:)/.test(d.dataset.key)).map(d => d.dataset.key + ':' + !![...d.querySelectorAll('button')].find(b => b.textContent.trim() === 'Delegate')));
    t.push([vp.tag + ': every request has a Delegate button (' + dels.join(', ') + ')', dels.length >= 2 && dels.every(x => /:true$/.test(x))]);
    t.push([vp.tag + ': the payment plan to monitor is under Requests for you', await page.evaluate(() => { const s = [...document.querySelectorAll('#ntBody > .nt-sec')].find(x => /^Requests for you/.test(x.querySelector('.nt-h').textContent)); return /requested to monitor a payment plan for Radha Kunda/.test(s.textContent); })]);
    t.push([vp.tag + ': nothing overflows in the bell (' + await over() + ')', !(await over()).length]);
    await page.evaluate(() => document.querySelector('#ntBody').scrollTop = 0);
    await page.screenshot({ path: SHOT + '/tbs-b468-bell-' + vp.tag + '.png' });
    await page.evaluate(() => closeModal());

    // ---- Reconcile on the inventory heading; Reconcile's transfer offers only what was counted ----
    await page.evaluate(() => goTo('season')); await page.waitForTimeout(500);
    t.push([vp.tag + ': no Reconcile button at the season', await page.evaluate(() => { const b = document.querySelector('#invHeading .tl-recon'); return !b || b.hidden || !b.offsetParent; })]);
    await page.evaluate(R => goTo('region', R), R); await page.waitForTimeout(600);
    t.push([vp.tag + ': Reconcile on the region\'s inventory heading, right of Payment QRs', await page.evaluate(() => { const b = document.querySelector('#invHeading .tl-recon'), q = document.querySelector('#invHeading .qr-btn');
      return !!b && !b.hidden && !!b.offsetParent && (b.getBoundingClientRect().left >= q.getBoundingClientRect().right - 1 || b.getBoundingClientRect().top > q.getBoundingClientRect().top + 5); })]);
    await page.evaluate(v => goTo('event', 'ev_c' + v), vp.tag); await page.waitForTimeout(800);
    t.push([vp.tag + ': …and on the event\'s', await page.evaluate(() => { const b = document.querySelector('#invHeading .tl-recon'); return !!b && !b.hidden && !!b.offsetParent; })]);
    t.push([vp.tag + ': the heading still fits (' + await page.evaluate(() => { const h = document.querySelector('#invHeading'); return Math.round(h.scrollWidth) + '/' + Math.round(h.clientWidth); }) + ')', await page.evaluate(() => { const h = document.querySelector('#invHeading'); return h.scrollWidth <= h.clientWidth + 1 && [...h.querySelectorAll('button')].filter(b => b.offsetParent).every(b => b.getBoundingClientRect().right <= innerWidth); })]);
    await page.screenshot({ path: SHOT + '/tbs-b468-heading-' + vp.tag + '.png' });
    await page.click('#invHeading .tl-recon'); await page.waitForTimeout(700);
    if (!(await page.$('#modal .rc-in'))) console.log('RCDBG', (await page.evaluate(() => (document.querySelector('#modal')||{}).innerText || 'no modal')).slice(0, 600));
    const exp = await page.evaluate(() => Number(document.querySelector('#modal .rc-in').dataset.exp));
    await page.evaluate(() => { const i = document.querySelector('#modal .rc-in'); i.value = String(Number(i.dataset.exp) - 3); i.dispatchEvent(new Event('input', { bubbles: true })); document.querySelectorAll('#modal .rc-in').forEach((x, k) => { if (k) { x.value = x.dataset.exp; x.dispatchEvent(new Event('input', { bubbles: true })); } }); });
    await page.waitForTimeout(500);
    await page.evaluate(() => reconGoStep(9)); await page.click('#ccRet'); await page.waitForTimeout(2200);
    const row = await page.evaluate(() => { const i = document.querySelector('#xfBody .xf-in'); const r = i.closest('.xf-row, .xf-r, div'); return { v: i.value, max: i.max, txt: (i.closest('[class*="xf-"]') || i.parentNode).parentNode.innerText.replace(/\s+/g, ' ') }; });
    t.push([vp.tag + ': counted ' + (exp - 3) + ' of ' + exp + ': the transfer offers ' + row.max + ' and moves ' + row.v, Number(row.max) === exp - 3 && Number(row.v) === exp - 3]);
    await page.evaluate(() => closeModal());

    // ---- No close checklist ----
    await page.evaluate(() => { const b = document.querySelector('[data-act="closehere"]'); if (b) b.click(); else if (typeof closePlaceModal === 'function') closePlaceModal(); }); await page.waitForTimeout(700);
    const cl = await page.evaluate(() => ({ open: !!document.querySelector('#clGo'), checks: document.querySelectorAll('#modal .cl-q').length, before: /Before closing/.test((document.querySelector('#modal')||{}).textContent || ''), dis: (document.querySelector('#clGo')||{}).disabled }));
    t.push([vp.tag + ': closing an event: no checklist, the Close button is ready (' + JSON.stringify(cl) + ')', cl.open && !cl.checks && !cl.before && !cl.dis]);
    await page.evaluate(() => closeModal());

    // ---- Search finds sub-warehouses ----
    await page.evaluate(() => { const i = document.querySelector('#gsIn'); i.value = 'Tulasi'; i.dispatchEvent(new Event('input', { bubbles: true })); gsRender(); }); await page.waitForTimeout(300);
    t.push([vp.tag + ': Search "Tulasi" finds the sub-warehouse', /Tulasi's Garage/.test(await page.evaluate(() => (document.querySelector('#gsList')||{}).textContent || '')) && /Sub-warehouse/.test(await page.evaluate(() => (document.querySelector('#gsList')||{}).textContent || ''))]);
    await page.evaluate(() => gsClose());

    // ---- A new sub-warehouse's name shows at once ----
    await page.evaluate(R => goTo('region', R), R); await page.waitForTimeout(600);
    await page.evaluate(() => swAddAnywhere()); await page.waitForTimeout(1200);
    if (!(await page.$('#xfBody input[data-k^="swn:"]')) && await page.$('#xfAddSw')) { await page.click('#xfAddSw'); await page.waitForTimeout(400); }
    const nin = await page.$('#xfBody input[data-k^="swn:"]');
    if (nin) { await nin.click(); await page.keyboard.type('Radha Chandra'); await page.waitForTimeout(200);
      const shown = await page.evaluate(() => { const k = document.querySelector('#xfBody input[data-k^="swn:"]').dataset.k.slice(4);
        return [document.querySelector(`#xfBody [data-swc="${k}"]`), ...document.querySelectorAll(`#xfBody [data-swh="${k}"], #xfBody [data-swline="${k}"]`)].filter(Boolean).map(e => e.textContent).join(' | '); });
      t.push([vp.tag + ': typing the name shows it below at once (' + shown + ')', /Radha Chandra/.test(shown) && shown.split(' | ').length >= 2 && shown.split(' | ').every(x => /Radha/.test(x))]);
      t.push([vp.tag + ': nothing overflows in Sub-Warehouses (' + await over() + ')', !(await over()).length]);
      await page.screenshot({ path: SHOT + '/tbs-b468-subwh-' + vp.tag + '.png' });
    } else t.push([vp.tag + ': Sub-Warehouses window opened', false]);
    await page.evaluate(() => closeModal());

    // ---- Boxes: the chosen title's stock, no full list ----
    await page.evaluate(w => transferStockModal({ fromLoc: w, toLoc: 'ev_n' }), WH); await page.waitForTimeout(1300);
    if (await page.$('#xfBody [data-xft="travel"]')) await page.check('#xfBody [data-xft="travel"]'); await page.waitForTimeout(400);
    await page.selectOption('#xfPack', 'boxes'); await page.waitForTimeout(500);
    t.push([vp.tag + ': no full "Stock to ship" list', !(await page.$('#xfBoxes .bx-stock')) && !/Stock to ship/.test(await page.textContent('#xfBoxes'))]);
    await page.selectOption('#xfBoxes .bx-cat', 'mixed'); await page.waitForTimeout(300);
    await page.evaluate(id => { const sel = document.querySelector('#xfBoxes .bx-mb'); sel.value = id; sel.dispatchEvent(new Event('change', { bubbles: true })); }, books[0].id); await page.waitForTimeout(200);
    await page.fill('#xfBoxes .bx-mq', '4'); await page.fill('#xfBoxes .bx-n', '1'); await page.waitForTimeout(300);
    const hv = await page.evaluate(() => (document.querySelector('#xfBoxes .bx-have')||{}).textContent || '');
    const mm = /(\d+) here · (\d+) left/.exec(hv);
    t.push([vp.tag + ': the chosen title says how many are here: "' + hv + '"', !!mm && Number(mm[1]) - 4 === Number(mm[2])]);
    t.push([vp.tag + ': title and number still line up', await page.evaluate(() => { const l = document.querySelector('#xfBoxes .bx-mline'); const a = l.querySelector('select').getBoundingClientRect(), b = l.querySelector('input').getBoundingClientRect(); return Math.abs(a.top - b.top) <= 1 && Math.abs(a.bottom - b.bottom) <= 1; })]);
    t.push([vp.tag + ': nothing overflows in boxes (' + await over() + ')', !(await over()).length]);
    await page.evaluate(() => document.querySelector('#xfBoxes').scrollIntoView());
    await page.screenshot({ path: SHOT + '/tbs-b468-boxes-' + vp.tag + '.png' });
    await page.evaluate(() => closeModal());

    // ---- Request More Stock: search inside the books box ----
    await page.evaluate(() => goTo('event', 'ev_k')); await page.waitForTimeout(600);
    await page.evaluate(() => stockReqModal()); await page.waitForTimeout(1000);
    t.push([vp.tag + ': the search sits in the same box as the books', await page.evaluate(() => { const f = document.querySelector('#sqFind'), l = document.querySelector('#sqList'); return !!f && !!l && f.parentNode === l.parentNode && f.parentNode.classList.contains('sq-box')
      && Math.abs(f.getBoundingClientRect().bottom - l.getBoundingClientRect().top) <= 2 && Math.abs(f.getBoundingClientRect().left - l.getBoundingClientRect().left) <= 2; })]);
    t.push([vp.tag + ': nothing overflows in Request More Stock (' + await over() + ')', !(await over()).length]);
    await page.screenshot({ path: SHOT + '/tbs-b468-reqstock-' + vp.tag + '.png' });
    await page.evaluate(() => closeModal());

    // ---- The installment link opens the sale in the Sales Log ----
    await page.evaluate(R => goTo('region', R), R); await page.waitForTimeout(600);
    await page.evaluate(() => { location.hash = '#inst=inst1@ev_k'; }); await page.waitForTimeout(1600);
    t.push([vp.tag + ': the email link opens Krakow with Radha Kunda\'s sale open in the Sales Log', await page.evaluate(() => CUR_LOC === 'ev_k' && [...document.querySelectorAll('.log-item.open')].some(x => /Radha Kunda/.test(x.textContent)) && location.hash === '')]);
    await page.screenshot({ path: SHOT + '/tbs-b468-instlink-' + vp.tag + '.png' });

    t.push([vp.tag + ': nothing on the page overflows', await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)]);
    if (errors.length) t.push([vp.tag + ': page errors: ' + errors.slice(0, 3).join(' | '), false]);
    await page.close();
  }
  await browser.close();
  const bad = t.filter(x => !x[1]);
  t.forEach(x => console.log((x[1] ? '  ✓ ' : '  ✗ ') + x[0]));
  console.log(bad.length ? bad.length + ' FAILED' : 'browser-b468: all ' + t.length + ' passed');
  process.exit(bad.length ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
