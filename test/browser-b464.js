/* Optional, needs Playwright + Chromium: node test/browser-b464.js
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
c({ action: 'sendShipment', fromRegion: 'rg_it', toRegion: R, toLoc: 'ev_k', fromLoc: 'wh_it', shipId: 'sh_t1', mode: 'devotee', items: [{ bookId: books[0].id, qty: 2, fromLoc: 'wh_it' }], carrier: 'Gopal' });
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

    // ---- Stock alerts: Active and Dismissed tabs ----
    await page.evaluate(() => bellModal()); await page.waitForTimeout(1200);
    t.push([vp.tag + ': stock alerts have Active and Dismissed tabs', await page.evaluate(() => [...document.querySelectorAll('[data-lowtab]')].map(b => b.textContent.replace(/\s+\d+$/, '').trim()).join() === 'Active,Dismissed')]);
    t.push([vp.tag + ': Active shows the alert', await page.evaluate(() => /40 left/.test(document.querySelector('#ntBody').textContent))]);
    await page.click('[data-lowtab="off"]'); await page.waitForTimeout(200);
    t.push([vp.tag + ': Dismissed shows the dismissed title with Bring back', await page.evaluate(() => !!document.querySelector('#ntBody [data-lowon]') && !/40 left/.test(document.querySelector('#ntBody').textContent))]);
    await page.screenshot({ path: SHOT + '/tbs-b464-alerts-' + vp.tag + '.png' });
    await page.evaluate(() => { try{ closeModal(); }catch(e){} document.querySelectorAll('.overlay.show').forEach(o => { if(o.id !== 'modal') o.remove(); }); });

    // ---- Help Requests: Delegated ----
    await page.evaluate(() => helpReqsOpen()); await page.waitForTimeout(800);
    await page.click('[data-hrtab="delegated"]'); await page.waitForTimeout(200);
    t.push([vp.tag + ': Delegated lists the open call passed on, with who has it', await page.evaluate(() => { const x = document.querySelector('.hr-body').textContent; return /Card machine broken/.test(x) && /delegated to Rasika/.test(x) && !/Old one now solved/.test(x); })]);
    await page.click('[data-hrtab="resolved"]'); await page.waitForTimeout(200);
    t.push([vp.tag + ': …and once solved it is under Resolved', /Old one now solved/.test(await page.textContent('.hr-body'))]);
    t.push([vp.tag + ': nothing overflows in Help Requests (' + await over() + ')', !(await over()).length]);
    await page.evaluate(() => closeModal());

    // ---- Every drop-down of more than three is searchable; fields line up ----
    await page.evaluate(() => openModal(`${mHead('Test')}<div class="m-body"><div class="row2"><div class="field"><label>A label long enough to wrap onto a second line on a phone</label><input id="tA"></div>
      <div class="field"><label>Short</label><select id="tS"><option value="" disabled selected>Choose…</option><option value="a">Apple</option><option value="b">Banana</option><option value="c">Cherry</option><option value="d">Date</option></select></div></div>
      <div class="field"><label>Three</label><select id="tT"><option>One</option><option>Two</option><option>Three</option></select></div></div>`)); await page.waitForTimeout(400);
    t.push([vp.tag + ': a list of four becomes a search box; three stays a list', await page.evaluate(() => !!document.querySelector('.ss-box[data-for="tS"]') && document.querySelector('#tS').style.display === 'none' && !document.querySelector('.ss-box[data-for="tT"]'))]);
    await page.evaluate(() => { window._chg = 0; document.querySelector('#tS').addEventListener('change', () => window._chg++); });
    await page.click('.ss-box[data-for="tS"] .pp-in'); await page.fill('.ss-box[data-for="tS"] .pp-in', 'ban'); await page.waitForTimeout(200);
    const rows = await page.$$eval('.ss-box[data-for="tS"] .pp-row', r => r.map(x => x.textContent));
    t.push([vp.tag + ': typing narrows it (' + rows.join() + ')', rows.join() === 'Banana']);
    await page.click('.ss-box[data-for="tS"] .pp-row'); await page.waitForTimeout(200);
    t.push([vp.tag + ': picking sets the list and tells the window', await page.evaluate(() => document.querySelector('#tS').value === 'b' && window._chg === 1)]);
    await page.evaluate(() => { document.querySelector('#tS').value = 'd'; }); await page.waitForTimeout(100);
    t.push([vp.tag + ': set by the app, the box follows', await page.evaluate(() => document.querySelector('.ss-box[data-for="tS"] .pp-in').value === 'Date')]);
    await page.waitForTimeout(300);
    t.push([vp.tag + ': fields side by side line up, whatever their labels', await page.evaluate(() => Math.abs(document.querySelector('#tA').getBoundingClientRect().top - document.querySelector('.ss-box[data-for="tS"] .pp-in').getBoundingClientRect().top) < 1.5)]);
    await page.screenshot({ path: SHOT + '/tbs-b464-search-' + vp.tag + '.png' });
    await page.evaluate(() => closeModal());

    // ---- Transfer: choice tick boxes, auto-fill that clears, courier numbers ----
    await page.evaluate(() => transferStockModal({ fromLoc: STATE.regions[0].whLoc, toLoc: 'wh_it' })); await page.waitForTimeout(1500);
    t.push([vp.tag + ': the transfer kind is a coloured choice', await page.evaluate(() => { const l = document.querySelector('#xfBody .ch-tick'); return !!l && getComputedStyle(l).color === 'rgb(31, 95, 139)' && getComputedStyle(l).fontWeight >= 700; })]);
    await page.check('#xfBody [data-xft="travel"]'); await page.waitForTimeout(400);
    t.push([vp.tag + ': ticked, it fills blue', await page.evaluate(() => getComputedStyle(document.querySelector('#xfBody [data-xft="travel"]').closest('.ch-tick')).backgroundColor === 'rgb(31, 95, 139)')]);
    const ins = await page.$$('#xfBody .xf-in'); await ins[0].fill('3'); await page.waitForTimeout(200);
    await page.click('#xfGo'); await page.waitForTimeout(400);
    await page.click('#xfStep2 [data-k="receiver"]'); await page.waitForTimeout(400);
    await page.fill('#xfStep2 [data-k="receiver"]', 'Rocco'); await page.waitForTimeout(200);
    await page.evaluate(() => { const r = [...document.querySelectorAll('#xfStep2 .pl-pp .pp-row')].find(x => x.textContent === 'Rocco'); if (r) r.click(); else { const i = document.querySelector('#xfStep2 [data-k="receiver"]'); i.dispatchEvent(new Event('input', { bubbles: true })); } });
    await page.waitForTimeout(200);
    const ph1 = await page.inputValue('#xfStep2 [data-k="receiverPhone"]');
    await page.click('#xfStep2 [data-k="receiver"]'); await page.fill('#xfStep2 [data-k="receiver"]', 'Isha Devi Dasi'); await page.waitForTimeout(200);
    await page.evaluate(() => { const r = [...document.querySelectorAll('#xfStep2 .pl-pp .pp-row')].find(x => x.textContent === 'Isha Devi Dasi'); if (r) r.click(); });
    await page.waitForTimeout(200);
    const ph2 = await page.inputValue('#xfStep2 [data-k="receiverPhone"]');
    t.push([vp.tag + ': picking someone fills their phone (' + ph1 + '); picking someone with none leaves it blank (' + ph2 + ')', ph1 === '+48 600 111 222' && ph2 === '']);
    await page.fill('#xfStep2 [data-k="carrier"]', 'Madhava');
    await page.click('#xfCpAdd'); await page.waitForTimeout(200);
    t.push([vp.tag + ': with a second courier, Courier 1 gets its own numbers (all 3 to start)', (await page.$$eval('#xfC1Q .sq-q', is => is.map(i => i.value))).join() === '3']);
    await page.fill('#xfCps .cp-nm', 'Gopal'); await page.fill('#xfCps .sq-q', '1'); await page.waitForTimeout(200);
    t.push([vp.tag + ': …which follow what the others carry until typed (2)', (await page.$$eval('#xfC1Q .sq-q', is => is.map(i => i.value))).join() === '2' && !(await page.textContent('#xfCpRest')).trim()]);
    await page.fill('#xfC1Q .sq-q', '1'); await page.waitForTimeout(200);
    t.push([vp.tag + ': a short count is said in red (' + (await page.textContent('#xfCpRest')).trim() + ')', /Books not yet given to a courier/.test(await page.textContent('#xfCpRest'))]);
    t.push([vp.tag + ': nothing overflows in Transfer (' + await over() + ')', !(await over()).length]);
    await page.screenshot({ path: SHOT + '/tbs-b464-couriers-' + vp.tag + '.png' });
    await page.evaluate(() => closeModal());

    // ---- Reconcile's record of books sent ----
    t.push([vp.tag + ': Reconcile lists what was transferred from here', await page.evaluate(() => { const h = reconSentHTML('ev_k'); return /Transferred from here/.test(h) && /1 book/.test(h); })]);

    // ---- Installments: their own colour, and Next payment ----
    await page.evaluate(() => goTo('event', 'ev_k')); await page.waitForTimeout(900);
    t.push([vp.tag + ': the sale says Installments, in its own colour, with Next payment', await page.evaluate(() => { const b = document.querySelector('#log .badge.inst'), n = document.querySelector('#log [data-act="instnext"]');
      return !!b && b.textContent === 'Installments' && !!n && n.textContent === 'Next payment' && getComputedStyle(b).color !== getComputedStyle(document.body).color; })]);
    t.push([vp.tag + ': Books in Transit sits right under the Sales Log', await page.evaluate(() => { const tp = document.querySelector('#transitPanel'); return tp.previousElementSibling && tp.previousElementSibling.dataset.fold === 'log'; })]);
    await page.click('#log [data-act="instnext"]'); await page.waitForTimeout(500);
    t.push([vp.tag + ': Next Payment starts with the plan\'s payment', await page.inputValue('#inAmt') === '30']);
    await page.fill('#inAmt', '40'); await page.waitForTimeout(200);
    const aft = await page.textContent('#inAfter');
    t.push([vp.tag + ': …and works out what is left and the next one (' + aft + ')', /Left after this payment: 50/.test(aft) && /Next payment due/.test(aft) && /2 payments left/.test(aft)]);
    t.push([vp.tag + ': nothing overflows in Next Payment (' + await over() + ')', !(await over()).length]);
    await page.screenshot({ path: SHOT + '/tbs-b464-instnext-' + vp.tag + '.png' });
    await page.evaluate(() => { const s = document.querySelector('#inType'); s.value = 'Cash'; s.dispatchEvent(new Event('change', { bubbles: true })); });
    posted.length = 0;
    await page.click('#inSave'); await page.waitForTimeout(500);
    const ip = posted.find(p => p.action === 'instPay') || {};
    t.push([vp.tag + ': recorded as one payment of 40 PLN', ip.amt === 40 && ip.cur === 'PLN' && ip.saleId === 'inst1']);
    t.push([vp.tag + ': nothing on the page overflows', await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)]);
    if (errors.length) t.push([vp.tag + ': page errors: ' + errors.slice(0, 3).join(' | '), false]);
    await page.close();
  }
  await browser.close();
  const bad = t.filter(x => !x[1]);
  t.forEach(x => console.log((x[1] ? '  ✓ ' : '  ✗ ') + x[0]));
  console.log(bad.length ? bad.length + ' FAILED' : 'browser-b464: all ' + t.length + ' passed');
  process.exit(bad.length ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
