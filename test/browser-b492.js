/* Optional, needs Playwright + Chromium: node test/browser-b492.js
   b492 (Gita, 20 Dec 9:36 AM IST, practice): "I should be able to add a to-do directly in notifications".
   A ＋ To Do button on the bell's "On your To Do" heading opens Add a To Do; Add or Cancel returns to the bell.
   (Set-up shared with browser-b468.) */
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
    await page.evaluate(() => bellModal()); await page.waitForTimeout(1400);
    const btn = await page.evaluate(() => { const b = document.querySelector('#ntBody .nt-todoadd'); if (!b) return null; const h = b.closest('.nt-h'); return { txt: b.textContent.trim(), head: [...h.childNodes].filter(c => c.nodeType === 3).map(c => c.textContent).join('').trim(), right: b.getBoundingClientRect().right, hr: h.getBoundingClientRect().right }; });
    t.push([vp.tag + ': ＋ To Do on the "On your To Do" heading (' + JSON.stringify(btn) + ')', !!btn && btn.txt === '＋ To Do' && /^On your To Do/.test(btn.head) && btn.right <= btn.hr + 1]);
    t.push([vp.tag + ': the jump links still read "On your To Do" only', await page.evaluate(() => [...document.querySelectorAll('#ntBody .nt-jump a')].some(a => /^On your To Do( \(\d+\))?$/.test(a.textContent.trim())))]);
    t.push([vp.tag + ': nothing overflows in the bell (' + await over() + ')', !(await over()).length]);
    await page.evaluate(() => document.querySelector('#ntBody .nt-todoadd').closest('.nt-sec').scrollIntoView({ block: 'start' })); await page.waitForTimeout(300);
    await page.screenshot({ path: SHOT + '/tbs-b492-bell-' + vp.tag + '.png' });
    await page.click('#ntBody .nt-todoadd'); await page.waitForTimeout(500);
    t.push([vp.tag + ': it opens Add a To Do', await page.evaluate(() => !!document.querySelector('#mtSubj') && /Add a To Do/.test(document.querySelector('#modal h3').textContent))]);
    await page.screenshot({ path: SHOT + '/tbs-b492-add-' + vp.tag + '.png' });
    await page.click('#mtCancel'); await page.waitForTimeout(800);
    t.push([vp.tag + ': Cancel goes back to the bell', await page.evaluate(() => !!document.querySelector('#ntBody .nt-todoadd'))]);
    await page.click('#ntBody .nt-todoadd'); await page.waitForTimeout(500);
    await page.fill('#mtSubj', 'Call Madhava about the Krakow boxes'); await page.fill('#mtDesc', 'Ask how many Big Books are left');
    await page.click('#mtSave'); await page.waitForTimeout(900);
    t.push([vp.tag + ': Add keeps it in My To Dos and comes back to the bell', await page.evaluate(() => myTodos().some(x => x.subj === 'Call Madhava about the Krakow boxes' && x.desc === 'Ask how many Big Books are left') && !!document.querySelector('#ntBody'))
      && posted.some(p => p.action === 'setMyPref' && p.key === 'myTodo')]);
    await page.evaluate(() => closeModal());
    t.push([vp.tag + ': it shows in To Do › My To Dos', await page.evaluate(() => /Call Madhava about the Krakow boxes/.test((document.querySelector('#mineList') || {}).textContent || ''))]);
    t.push([vp.tag + ': no page errors (' + errors.slice(0, 2).join(' | ') + ')', !errors.length]);
    await page.close();
  }
  // Live: no button.
  const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
  await page.route('**/*', async route => { const url = route.request().url();
    if (url.includes('script.google.com')) { let p = {}; try { p = JSON.parse(route.request().postData() || '{}'); } catch (e) {}
      if (p.action === 'notices') return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ ok: true, result: { items: [], mail: '', mine: [] } }) });
      return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(m.call(p)) }); }
    if (url.startsWith('http://app.test/')) { const rel = new URL(url).pathname.replace(/^\/+/, '') || 'index.html';
      if (rel === 'config.js') return route.fulfill({ status: 200, contentType: 'text/javascript', body: fs.readFileSync(path.join(__dirname, 'config.test.js'), 'utf8').replace('CLASSIC_ADMIN: true', 'CLASSIC_ADMIN: false') });
      const f = path.join(ROOT, rel); if (fs.existsSync(f) && fs.statSync(f).isFile()) return route.fulfill({ status: 200, body: fs.readFileSync(f), contentType: f.endsWith('.html') ? 'text/html' : f.endsWith('.js') ? 'text/javascript' : undefined });
      return route.fulfill({ status: 404, body: '' }); }
    return route.fulfill({ status: 204, body: '' }); });
  await page.goto('http://app.test/index.html'); await page.waitForTimeout(2500);
  await page.evaluate(() => { ME = { email: 'gita@example.com', name: 'Gita Govinda', prefs: {}, universal: true, grants: [] }; CONFIG.GOOGLE_CLIENT_ID = CONFIG.GOOGLE_CLIENT_ID || 'test-client'; SESSION.set('test-session'); renderAll(); bellModal(); });
  await page.waitForTimeout(1400);
  t.push(['b515 live: ＋ To Do in the bell too', await page.evaluate(() => !!document.querySelector('#ntBody .nt-todoadd'))]);
  await page.screenshot({ path: SHOT + '/b515-live-bell-390.png' }).catch(()=>{});
  await browser.close();
  let bad = 0; t.forEach(([n, ok]) => { console.log((ok ? 'PASS ' : 'FAIL ') + n); if (!ok) bad++; });
  console.log(bad ? bad + ' FAILED' : 'ALL PASS'); process.exitCode = bad ? 1 : 0;
})().catch(e => { console.error('STOPPED', e); process.exit(1); });
