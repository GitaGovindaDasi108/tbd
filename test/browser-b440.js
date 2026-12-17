/* Optional, needs Playwright + Chromium: node test/browser-b440.js
   b440 (practice): Fulfill / Deny / Modify on every request; count circles (grey, blue when new);
   nothing bleeds at 375px (iPhone 13 mini). Server: Modify changes a stock request and tells the asker. */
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
c({ action: 'stockRequest', id: 'qA', location: 'ev_k', toRegion: R, items: { [books[0].id]: 12, [books[1].id]: 4 }, note: 'We are running out before the big Sunday programme, please send with Madhava' });
['Ananta', 'Bhakti', 'Chaitanya'].forEach((n, i) => c({ action: 'sell', saleId: 'pp' + i, location: 'ev_k', bookId: books[0].id, pending: true, name: n + ' Dasa Brahmacari', legs: [{ type: 'Cash', cur: 'PLN', amt: 30 }], override: true }));
c({ action: 'sell', saleId: 'pre1', location: WH, bookId: books[1].id, isPreorder: true, name: 'Lalita', legs: [{ type: 'Cash', cur: 'PLN', amt: 30 }], override: true });
const WHO = { role: 'coordinator', regionId: R };
const SHOT = process.env.SHOT || '/tmp';
const NOTICES = { mail: '', push: '', items: [
  { key: 'stk:qA', group: 'req', kind: 'stock', id: 'qA', loc: WH, forLoc: 'ev_k', items: { [books[0].id]: 12, [books[1].id]: 4 }, by: 'Elena Devi Dasi',
    place: 'Europe Tour › Poland', at: Date.now() - 3600e3, text: 'Elena Devi Dasi has requested 16 Books from you.', lines: ['Sri Radha (English) × 12', 'Western (English) × 4'] },
  { key: 'clm:X1', group: 'req', kind: 'claim', id: 'X1', by: 'Madhava', place: 'Europe Tour › Poland', at: Date.now() - 3000e3, text: 'Madhava has requested 1,250,000.50 VND in reimbursement from you.', lines: ['For: Taxi to the venue'] },
  { key: 'ful:pre1', group: 'req', kind: 'fulfil', id: 'pre1', by: 'Rocco', season: SA, region: R, place: 'Europe Tour › Poland', at: Date.now() - 2000e3, text: 'Rocco has requested 1 Book from you.', lines: ['Western × 1'] },
  { key: 'sgn:new@example.com', group: 'req', kind: 'signin', by: 'Nanda', place: 'People', at: Date.now() - 1000e3, text: 'Nanda has requested to use the app.', lines: ['new@example.com'] },
  { key: 'ans:x:X9:123', group: 'ans', kind: 'answer', id: 'X9', place: 'Finance', at: Date.now() - 500e3, text: 'Gita has changed your reimbursement request to €40.', lines: ['For: Flowers', 'You asked for: €45'] },
  { key: 'ans:w2:sent', group: 'ans', kind: 'answer', id: 'w2', at: Date.now() - 600e3, text: 'Rocco has sent the 5 Books you requested.', lines: [] }],
  mine: [
  { id: 'w4', at: Date.now() - 7200e3, status: 'open', location: 'ev_k', to: 'Rocco', what: '1 Book', text: 'You requested 1 Book from Rocco.', lines: [] },
  { id: 'w2', at: Date.now() - 9000e3, status: 'sent', answeredBy: 'Rocco', answeredAt: Date.now() - 600e3, location: 'ev_k', to: 'Rocco', what: '5 Books', text: 'You requested 5 Books from Rocco.', lines: [] },
  { id: 'w6', at: Date.now() - 9900e3, status: 'withdrawn', location: 'ev_k', to: 'Rocco', what: '1 Book', text: 'You requested 1 Book from Rocco.', lines: [] }] };
// Server: Modify changes the books, keeps it open, and the asker's own list says what changed.
c({ action: 'stockRequest', id: 'qM', location: 'ev_k', toRegion: R, items: { [books[0].id]: 12 }, note: '' });
c({ action: 'stockRequestSet', id: 'qM', status: 'changed', items: { [books[0].id]: 5 }, answer: 'only 5 left', by: 'Rocco' });
const qM = (m.call({ action: 'getState', season: SA }).state.stockReqs || []).find(x => x.id === 'qM');
const T0 = [['server: Modify keeps it open with the new numbers', qM && qM.status === 'open' && qM.items[books[0].id] === 5 && qM.changedBy === 'Rocco' && /×12/.test(qM.changedFrom)]];
let refused = ''; try { c({ action: 'stockRequestSet', id: 'qM', status: 'changed', items: {} }); } catch (e) { refused = e.message; }
T0.push(['server: Modify refuses taking off every book (' + refused + ')', /at least one book/.test(refused)]);
(async () => {
  const browser = await chromium.launch();
  const t = T0.slice();
  const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_2 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.2 Mobile/15E148 Safari/604.1';
  const posted = [];
  for (const vp of [{ width: 1150, height: 900, tag: '1150' }, { width: 375, height: 812, tag: '375' }]) {
    const page = await browser.newPage(Object.assign({ viewport: { width: vp.width, height: vp.height } }, vp.ua ? { userAgent: vp.ua } : {}));
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    page.on('dialog', d => d.accept());           // "Are you 108% sure…" before a transfer
    await page.route('**/*', async route => {
      const url = route.request().url();
      if (url.includes('script.google.com')) {
        let p = {}; try { p = JSON.parse(route.request().postData() || '{}'); } catch (e) {}
        posted.push(p);
        const PEOPLE = [{ email: 'rocco@example.com', name: 'Rocco', role: 'Regional Lead', level: 1, toRegion: R },
          { email: 'isha@example.com', name: 'Isha Devi Dasi of the Inventory Team', role: 'Inventory', level: 1, toRegion: R },
          { email: 'gita@example.com', name: 'Gita Govinda', role: 'Universal', level: 3, toRegion: 'rg_hq' }];
        if (p.action === 'peopleList') return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ ok: true, result: { me: null, people: [], requests: [{ email: 'new@example.com', name: 'Nanda' }], choices: [{ role: 'S', label: 'Seller', places: [{ id: 'ev_k', name: 'Krakow' }] }] } }) });
        if (p.action === 'expMark' || p.action === 'peopleDecline') return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ ok: true, result: {} }) });
        if (p.action === 'notices') return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ ok: true, result: NOTICES }) });
        if (p.action === 'stockRequestSet' && p.status !== 'changed') NOTICES.mine.forEach(r => { if (r.id === p.id) r.status = p.status; });
        if (p.action === 'stockRequestSet') return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(Object.assign(m.call({ action: 'getState', season: SA }), { ok: true, result: p.id })) });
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
    const over = () => page.evaluate(() => [...document.querySelectorAll('#modal, #modal *, .util-bar, .util-bar *')]
      .filter(el => { const r = el.getBoundingClientRect(); if (!r.width) return false;
        return r.right > innerWidth + 1 || r.left < -1 || (el.id !== 'bellBtn' && el.scrollWidth > el.clientWidth + 1 && getComputedStyle(el).overflowX !== 'auto' && getComputedStyle(el).overflowX !== 'scroll' && !/^(INPUT|SELECT|TEXTAREA)$/.test(el.tagName)); })
      .map(el => (el.id || el.tagName + '.' + String(el.className)).slice(0, 40)).slice(0, 6));
    await page.goto('http://app.test/index.html?practice'); await page.waitForTimeout(2500);
    await page.evaluate(() => { ME = { email: 'gita@example.com', name: 'Gita', prefs: {}, universal: true, grants: [] };
      localStorage.removeItem('tbs_note_seen_gita@example.com');
      CONFIG.GOOGLE_CLIENT_ID = CONFIG.GOOGLE_CLIENT_ID || 'test-client'; SESSION.set('test-session'); notesPull(true); });
    await page.waitForTimeout(900);
    const bell = await page.evaluate(() => { const b = document.getElementById('bellN'); return { n: b.textContent, on: b.classList.contains('on'), bg: getComputedStyle(b).backgroundColor }; });
    t.push([vp.tag + ': the bell shows how many there are, in a blue circle while some are new (' + JSON.stringify(bell) + ')', bell.n === '6' && bell.on && bell.bg === 'rgb(31, 95, 139)']);
    await page.click('#bellBtn'); await page.waitForTimeout(700);
    const tabs = await page.$$eval('[data-ntab]', bs => bs.map(b => b.textContent.replace(/\s+/g, ' ').trim()));
    t.push([vp.tag + ': tabs carry a number, no "New" word (' + tabs.join(' | ') + ')', tabs.join('|') === 'Active 1|Resolved 1|Withdrawn 1']);
    const circ = await page.$$eval('.nt-h .nt-n, .nt-tab .nt-n', xs => xs.map(x => x.classList.contains('on') ? 'blue' : 'grey'));
    t.push([vp.tag + ': circles are blue where something is new, grey otherwise (' + circ + ')', circ.join() === 'blue,grey,blue,grey']);
    t.push([vp.tag + ': the bell count turns grey once seen', await page.evaluate(() => !document.getElementById('bellN').classList.contains('on'))]);
    const tabFit = await page.evaluate(() => { const w = document.querySelector('.nt-tabs'); return [...w.querySelectorAll('.nt-tab')].every(x => x.getBoundingClientRect().right <= w.getBoundingClientRect().right + 1); });
    t.push([vp.tag + ': the tabs fit their line', tabFit]);
    const acts = await page.evaluate(() => [...document.querySelectorAll('.nt-req[data-key]')].filter(d => !d.dataset.key.startsWith('mine:') && !d.dataset.key.startsWith('ans:')).map(d => d.dataset.key.split(':')[0] + '=' + [...d.querySelectorAll('.nt-acts button')].map(b => b.textContent.trim()).join('/')));
    t.push([vp.tag + ': Fulfill / Deny / Modify on each request (' + acts + ')', acts.join() === 'stk=Fulfill/Deny/Modify,clm=Fulfill/Deny/Modify,ful=Fulfill/Deny,sgn=Fulfill/Deny']);
    const other = await page.evaluate(() => [...document.querySelectorAll('.nt-mine > details summary .nt-text')].map(x => x.textContent.trim()));
    t.push([vp.tag + ': a reimbursement Finance changed shows under Your requests (' + other + ')', other.some(x => /changed your reimbursement request to €40/.test(x))]);
    await page.evaluate(() => document.querySelectorAll('#ntBody details').forEach(d => d.open = true));
    t.push([vp.tag + ': nothing in the bell overflows (' + await over() + ')', !(await over()).length]);
    await page.screenshot({ path: SHOT + '/tbs-b440-bell-' + vp.tag + '.png', fullPage: false });
    await page.evaluate(() => document.querySelector('.nt-mine').scrollIntoView());
    await page.screenshot({ path: SHOT + '/tbs-b440-tabs-' + vp.tag + '.png', fullPage: false });
    // Modify a stock request.
    await page.click('.nt-req[data-key="stk:qA"] [data-act="streqmod"]'); await page.waitForTimeout(400);
    t.push([vp.tag + ': nothing in Modify overflows (' + await over() + ')', !(await over()).length]);
    await page.screenshot({ path: SHOT + '/tbs-b440-modify-' + vp.tag + '.png', fullPage: false });
    await page.fill('#modal [data-smb="' + books[0].id + '"]', '7'); await page.fill('#smNote', 'only 7 here');
    posted.length = 0; await page.click('#smGo'); await page.waitForTimeout(900);
    const ch = posted.find(p => p.action === 'stockRequestSet');
    t.push([vp.tag + ': Modify sends the change (' + JSON.stringify(ch && ch.items) + ')', ch && ch.status === 'changed' && ch.items[books[0].id] === 7 && ch.items[books[1].id] === 4 && ch.answer === 'only 7 here']);
    await page.evaluate(() => closeModal());
    // Deny a reimbursement, with a reason.
    await page.click('#bellBtn'); await page.waitForTimeout(500);
    await page.evaluate(() => document.querySelector('.nt-req[data-key="clm:X1"]').open = true);
    posted.length = 0; await page.click('.nt-req[data-key="clm:X1"] [data-act="ntdeny"]'); await page.waitForSelector('.ask-ov');
    await page.fill('.ask-in', 'no receipt'); await page.click('.ask-ov [data-r="1"]'); await page.waitForTimeout(600);
    const em = posted.find(p => p.action === 'expMark');
    t.push([vp.tag + ': Deny on a reimbursement declines it with the reason', em && em.id === 'X1' && em.status === 'declined' && em.note === 'no receipt']);
    // Deny a sign-in.
    await page.evaluate(() => document.querySelector('.nt-req[data-key="sgn:new@example.com"]').open = true);
    posted.length = 0; await page.click('.nt-req[data-key="sgn:new@example.com"] [data-act="ntdeny"]'); await page.waitForSelector('.sure-ov');
    await page.click('.sure-ov [data-sure="1"]'); await page.waitForTimeout(600);
    t.push([vp.tag + ': Deny on a sign-in declines it', posted.some(p => p.action === 'peopleDecline' && p.email === 'new@example.com')]);
    // Fulfill a sign-in: People, at Give a role, with their address in.
    await page.evaluate(() => noteFill({ kind: 'signin', key: 'sgn:new@example.com' })); await page.waitForTimeout(900);
    t.push([vp.tag + ': Fulfill on a sign-in opens People with their address ready', await page.evaluate(() => ($('#pplEmail') || {}).value === 'new@example.com')]);
    await page.evaluate(() => closeModal());
    // Deny a pre-order to fulfill.
    await page.click('#bellBtn'); await page.waitForTimeout(500);
    await page.evaluate(() => document.querySelector('.nt-req[data-key="ful:pre1"]').open = true);
    posted.length = 0; await page.click('.nt-req[data-key="ful:pre1"] [data-act="ntdeny"]'); await page.waitForSelector('.sure-ov');
    await page.click('.sure-ov [data-sure="1"]'); await page.waitForTimeout(900);
    t.push([vp.tag + ': Deny on a pre-order hands it back', posted.some(p => p.action === 'setFulfilBy' && p.remoteSaleId === 'pre1' && p.declined)]);
    await page.evaluate(() => closeModal());
    t.push([vp.tag + ': no page errors (' + errors + ')', !errors.length]);
    await page.close();
  }
  await browser.close();
  let fails = 0;
  t.forEach(([n, ok]) => { if (!ok) fails++; console.log((ok ? '  ✓ ' : '  ✗ ') + n); });
  console.log(fails ? fails + ' FAILED' : 'browser-b440: all ' + t.length + ' passed');
  process.exit(fails ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
