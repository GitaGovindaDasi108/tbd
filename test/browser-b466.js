/* Optional, needs Playwright + Chromium: node test/browser-b466.js
   b466 (Gita, 18 Dec 16:43 IST round): rounded searchable drop-downs and the path's ▾; Requests for you with
   Active / Resolved / Delegated; the last untouched courier takes the rest; boxes said in boxes; one card per
   courier in Books in Transit; sub-warehouses distinct in place lists; one transfer flow to a warehouse too;
   no Send payment QRs.
   (Set-up shared with browser-b464.)
   b464 (Gita 18 Dec afternoon round, practice): stock alerts Active / Dismissed, Help Requests Delegated,
   searchable drop-downs, fields that line up, auto-fill that clears, courier numbers, choice tick boxes,
   Reconcile's record of books sent, Books in Transit under the Sales Log, installments' Next payment. */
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
        if (p.action === 'supportList') return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ ok: true, result: { forMe: [{ id: 'sup:s1', status: 'open', by: 'Elena', subject: 'Two books missing from the Delhi box', at: Date.now(), byPhone: '+39 333 444 5555', byEmail: 'elena@example.com', lines: ['About: A shipment'], chat: EXTRA[1].chat }, { id: 'sup:s0', status: 'solved', by: 'Madhava', subject: 'Receipt printer prints blank pages', at: Date.now() - 864e5, chat: [] }], mine: [{ id: 'sup:m1', status: 'open', to: 'Rasika', subject: 'Italy shipping cost missing', at: Date.now(), chat: [] }], passed: [{ id: 'sup:d1', status: 'open', by: 'Elena', to: 'Rasika', subject: 'Card machine broken', at: Date.now(), chat: [] }, { id: 'sup:d2', status: 'solved', by: 'Elena', to: 'Rocco', subject: 'Old one now solved', at: Date.now() - 9e5, answeredAt: Date.now(), chat: [] }] } }) });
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


    // ---- Drop-downs: rounded, and the path's ▾ stays a ▾ that opens a full search box ----
    t.push([vp.tag + ': every searchable box and list is rounded', await page.evaluate(() => [...document.querySelectorAll('.pp > .pp-in, select')].filter(e => e.offsetParent).every(e => parseFloat(getComputedStyle(e).borderTopLeftRadius) >= 8))]);
    t.push([vp.tag + ': no browser ✕ in search boxes', await page.evaluate(() => { const i = document.querySelector('.pp > .pp-in'); return !i || [...document.styleSheets].some(sh => { try { return [...sh.cssRules].some(r => /pp-in::-webkit-search-cancel-button/.test(r.selectorText||'') && r.style.display === 'none'); } catch(e) { return false; } }); })]);
    const more = await page.$('.crumb-more .ss-box .pp-in');
    t.push([vp.tag + ': the ▾ beside a step is still small', !!more && await page.evaluate(() => document.querySelector('.crumb-more').getBoundingClientRect().width <= 26)]);
    if (more) { await more.click({ force: true }); await page.waitForTimeout(300);
      t.push([vp.tag + ': tapped, it opens a full-width search with the places', await page.evaluate(() => { const i = document.querySelector('.crumb-more .ss-box .pp-in'), l = document.querySelector('.crumb-more .pp-list:not([hidden])') || document.querySelector('.pp-full .pp-list');
        return (i.getBoundingClientRect().width >= 200 || !!document.querySelector('.pp-full')) && !!l && l.querySelectorAll('.pp-row').length >= 1; })]);
      t.push([vp.tag + ': …and it stays on the screen', await page.evaluate(() => [...document.querySelectorAll('.crumb-more .ss-box .pp-in, .crumb-more .pp-list:not([hidden])')].every(e => e.getBoundingClientRect().right <= innerWidth + 1))]);
      await page.screenshot({ path: SHOT + '/tbs-b466-crumb-' + vp.tag + '.png' });
      await page.keyboard.press('Escape'); await page.evaluate(() => { document.activeElement && document.activeElement.blur(); document.querySelectorAll('.pp-full .pp-x, .pp-full [data-ppx]').forEach(b => b.click()); }); await page.waitForTimeout(200); }

    // ---- Requests for you: Active / Resolved / Delegated ----
    await page.evaluate(() => bellModal()); await page.waitForTimeout(1200);
    t.push([vp.tag + ': Requests for you has Active, Resolved and Delegated', await page.evaluate(() => [...document.querySelectorAll('[data-rqm="req"][data-rqtab]')].map(b => b.textContent.replace(/\s+\d+$/, '').trim()).join() === 'Active,Delegated,Resolved'   /* b468 order */)]);
    await page.click('[data-rqm="req"][data-rqtab="resolved"]'); await page.waitForTimeout(600);
    t.push([vp.tag + ': Resolved lists a stock request already sent', /Sent/.test(await page.textContent('#ntBody')) && /requested 2 Books/.test(await page.textContent('#ntBody'))]);
    await page.click('[data-rqm="help"][data-rqtab="delegated"]'); await page.waitForTimeout(400);
    t.push([vp.tag + ': Delegated lists calls passed on', /Card machine broken/.test(await page.textContent('#ntBody'))]);
    await page.click('[data-rqm="req"][data-rqtab="active"]'); await page.waitForTimeout(200);
    await page.screenshot({ path: SHOT + '/tbs-b466-requests-' + vp.tag + '.png' });
    await page.evaluate(() => { try{ closeModal(); }catch(e){} document.querySelectorAll('.overlay.show').forEach(o => { if(o.id !== 'modal') o.remove(); }); });

    // ---- One card per courier in Books in Transit ----
    await page.evaluate(() => goTo('event', 'ev_k')); await page.waitForTimeout(900);
    const cards = await page.$$eval('#transitList .sh-card', cs => cs.map(c => c.querySelector('.sh-nm').textContent));
    t.push([vp.tag + ': two couriers, two cards (' + cards.join() + ')', cards.join() === 'Gopal,Madhava']);
    t.push([vp.tag + ': each with its own Arrived', (await page.$$('#transitList [data-act="shpartarrive"]')).length === 2]);

    // ---- One transfer flow: to the warehouse too, Immediately / Travel, no Book Storage ----
    await page.evaluate(w => transferStockModal({ fromLoc: 'ev_k', toLoc: w, fill: { [STATE.books.find(b => !b.partnerId).id]: 2 }, fillWhy: 'recon' }), WH); await page.waitForTimeout(1500);
    t.push([vp.tag + ': to the warehouse: no Book Storage question', !(await page.$('#xfStorage'))]);
    t.push([vp.tag + ': …the same Immediately / Travel choice', !!(await page.$('#xfBody [data-xft="travel"]'))]);
    await page.check('#xfBody [data-xft="travel"]'); await page.waitForTimeout(400);
    await page.click('#xfGo'); await page.waitForTimeout(500);
    t.push([vp.tag + ': …and couriers can be added', !!(await page.$('#xfCpAdd'))]);
    await page.fill('#xfStep2 [data-k="carrier"]', 'Madhava');
    await page.click('#xfCpAdd'); await page.waitForTimeout(250);
    const c1v = await page.$$eval('#xfC1Q .sq-q', is => is.map(i => i.value).join()), c2v = await page.$$eval('#xfCps .sq-q', is => is.map(i => i.value).join());
    t.push([vp.tag + ': a new courier: Courier 1 has everything (' + c1v + '), Courier 2 nothing (' + c2v + ')', c1v === '2' && (c2v === '' || c2v === '0')]);
    await page.fill('#xfC1Q .sq-q', '1'); await page.waitForTimeout(250);
    t.push([vp.tag + ': Courier 1 down to 1: Courier 2 takes the rest', (await page.$$eval('#xfCps .sq-q', is => is.map(i => i.value).join())) === '1' && !(await page.textContent('#xfCpRest')).trim()]);
    t.push([vp.tag + ': nothing overflows in Transfer (' + await over() + ')', !(await over()).length]);
    await page.screenshot({ path: SHOT + '/tbs-b466-couriers-' + vp.tag + '.png' });
    await page.evaluate(() => closeModal());

    // ---- Sub-warehouses stand apart from events in place lists ----
    await page.evaluate(w => transferStockModal({ fromLoc: w }), WH); await page.waitForTimeout(1200);
    await page.click('#xfTo .pp-in'); await page.waitForTimeout(300);
    const styl = await page.evaluate(() => { const h = document.querySelector('.pp-row.pp-holder'), e = document.querySelector('.pp-row.pp-event'); if(!h || !e) return null;
      const a = getComputedStyle(h), b = getComputedStyle(e); return { h: a.color + a.fontStyle, e: b.color + b.fontStyle }; });
    t.push([vp.tag + ': a sub-warehouse looks different from an event (' + JSON.stringify(styl) + ')', !!styl && styl.h !== styl.e]);
    await page.screenshot({ path: SHOT + '/tbs-b466-places-' + vp.tag + '.png' });
    await page.evaluate(() => closeModal());

    // ---- Installments: no Send payment QRs ----
    t.push([vp.tag + ': no "Send the payment QR codes" anywhere', await page.evaluate(() => !document.documentElement.innerHTML.includes('Send the payment QR codes'))]);
    t.push([vp.tag + ': nothing on the page overflows', await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)]);
    if (errors.length) t.push([vp.tag + ': page errors: ' + errors.slice(0, 3).join(' | '), false]);
    await page.close();
  }
  await browser.close();
  const bad = t.filter(x => !x[1]);
  t.forEach(x => console.log((x[1] ? '  ✓ ' : '  ✗ ') + x[0]));
  console.log(bad.length ? bad.length + ' FAILED' : 'browser-b466: all ' + t.length + ' passed');
  process.exit(bad.length ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
