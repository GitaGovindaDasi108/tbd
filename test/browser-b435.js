/* Optional, needs Playwright + Chromium: node test/browser-b435.js
   b435 (practice): your requests one line each in Active / Resolved / Withdrawn tabs; answers
   notify; #req=KEY opens the bell at that request; a redraw keeps what was open. */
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
  { key: 'stk:qA', group: 'req', kind: 'stock', id: 'qA', place: 'Europe Tour › Poland', at: Date.now() - 3600e3, text: 'Elena Devi Dasi has requested 16 Books from you.',
    lines: ['Sri Radha (English) × 12', 'Western (English) × 4', 'For: Europe Tour › Poland › Krakow Ratha-yatra Festival in the Main Market Square'] },
  { key: 'stk:qF', group: 'req', kind: 'stock', id: 'qF', place: 'Europe Tour › Poland', at: Date.now() - 1800e3, text: 'Elena has requested 18 Books from you.',
    loc: WH, forLoc: 'ev_k', items: { [books[0].id]: 3, [books[1].id]: 15 }, lines: ['x'] },
  { key: 'ans:w2:sent', group: 'ans', kind: 'answer', id: 'w2', at: Date.now() - 600e3, text: 'Rocco has sent the 5 Books you requested.', lines: [] }],
  mine: [
  { id: 'w4', at: Date.now() - 7200e3, status: 'open', location: 'ev_k', to: 'Rocco', what: '1 Book', text: 'You requested 1 Book from Rocco.', lines: ['Sri Radha (English) × 1', 'For: Europe Tour › Poland › Krakow'] },
  { id: 'w2', at: Date.now() - 9000e3, status: 'sent', answeredBy: 'Rocco', answeredAt: Date.now() - 600e3, location: 'ev_k', to: 'Rocco', what: '5 Books', text: 'You requested 5 Books from Rocco.', lines: ['Sri Radha (English) × 2', 'Western (English) × 3', 'For: Europe Tour › Poland › Krakow'] },
  { id: 'w6', at: Date.now() - 9900e3, status: 'withdrawn', location: 'ev_k', to: 'Rocco', what: '1 Book', text: 'You requested 1 Book from Rocco.', lines: ['Sri Radha (English) × 1'] }] };
(async () => {
  const browser = await chromium.launch();
  const t = [];
  const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_2 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.2 Mobile/15E148 Safari/604.1';
  const posted = [];
  for (const vp of [{ width: 1150, height: 900, tag: '1150' }, { width: 390, height: 844, tag: '390' }]) {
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
        if (p.action === 'notices') return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ ok: true, result: NOTICES }) });
        if (p.action === 'stockRequestSet') NOTICES.mine.forEach(r => { if (r.id === p.id) r.status = p.status; });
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
    await page.evaluate(() => { ME = { email: 'elena@example.com', name: 'Elena', prefs: {}, universal: false, grants: [] };
      localStorage.removeItem('tbs_note_seen_elena@example.com');
      CONFIG.GOOGLE_CLIENT_ID = CONFIG.GOOGLE_CLIENT_ID || 'test-client'; SESSION.set('test-session'); notesPull(true); });
    await page.waitForTimeout(800);
    const n = await page.evaluate(() => document.getElementById('bellN').textContent);
    t.push([vp.tag + ': an answer to your request counts on the bell (' + n + ')', n === '3']);
    await page.click('#bellBtn'); await page.waitForTimeout(700);
    const tabs = await page.$$eval('[data-ntab]', bs => bs.map(b => b.textContent.replace(/\s+/g, ' ').trim()));
    t.push([vp.tag + ': Your requests has Active / Resolved / Withdrawn (' + tabs.join(' | ') + ')', tabs.length === 3 && /^Active 1$/.test(tabs[0]) && /^Resolved 1$/.test(tabs[1]) && await page.$eval('[data-ntab="done"] .nt-n', x => x.classList.contains('on')) && /^Withdrawn 1$/.test(tabs[2])]);
    const act = await page.evaluate(() => [...document.querySelectorAll('.nt-mine details')].map(d => ({ one: d.querySelector('summary .nt-text').textContent.trim(), open: d.open })));
    t.push([vp.tag + ': Active shows each request as one closed line (' + JSON.stringify(act) + ')', act.length === 1 && act[0].one === 'You requested 1 Book from Rocco.' && !act[0].open]);
    await page.click('[data-ntab="done"]'); await page.waitForTimeout(200);
    const done = await page.evaluate(() => [...document.querySelectorAll('.nt-mine details summary .nt-text')].map(x => x.textContent.trim()));
    t.push([vp.tag + ': Resolved shows the answer (' + done + ')', done.length === 1 && done[0] === 'New Rocco has sent the 5 Books you requested.']);
    // A redraw (every 20 s) keeps what was open, and the place on the list.
    await page.evaluate(() => { document.querySelector('.nt-req[data-key="stk:qA"]').open = true; });
    await page.evaluate(() => notesPull(true)); await page.waitForTimeout(600);
    t.push([vp.tag + ': a redraw keeps an opened request open', await page.evaluate(() => document.querySelector('.nt-req[data-key="stk:qA"]').open)]);
    t.push([vp.tag + ': nothing overflows (' + await over() + ')', !(await over()).length]);
    await page.evaluate(() => { document.querySelector('.nt-mine').scrollIntoView(); document.querySelector('.nt-mine details').open = true; });
    await page.screenshot({ path: SHOT + '/tbs-b438-mine-' + vp.tag + '.png', fullPage: false });
    // Withdraw moves it to Withdrawn at once.
    await page.click('[data-ntab="open"]'); await page.waitForTimeout(200);
    await page.evaluate(() => { document.querySelector('.nt-mine details').open = true; });
    await page.click('.nt-mine [data-st="withdrawn"]'); await page.waitForTimeout(1000);
    const tabs2 = await page.$$eval('[data-ntab]', bs => bs.map(b => b.textContent.replace(/\s+/g, ' ').trim()));
    t.push([vp.tag + ': a withdrawn request moves to Withdrawn (' + tabs2.join(' | ') + ')', /^Active$/.test(tabs2[0]) && /^Withdrawn 2$/.test(tabs2[2])]);
    t.push([vp.tag + ': the bell stays open', await page.evaluate(() => bellOpen())]);
    await page.evaluate(() => closeModal());
    // Links straight to a request.
    await page.evaluate(() => { location.hash = 'req=' + encodeURIComponent('ans:w2:sent'); }); await page.waitForTimeout(800);
    const deep = await page.evaluate(() => { const d = document.querySelector('.nt-mine details[open]'); return { tab: NOTES.tab, key: d && d.dataset.key, here: !!(d && d.classList.contains('nt-here')) }; });
    t.push([vp.tag + ': a link to an answer opens the bell at it, in Resolved (' + JSON.stringify(deep) + ')', deep.tab === 'done' && deep.key === 'mine:w2' && deep.here]);
    await page.evaluate(() => closeModal());
    await page.evaluate(() => { location.hash = 'req=' + encodeURIComponent('stk:qA'); }); await page.waitForTimeout(800);
    t.push([vp.tag + ': a link to a request opens it', await page.evaluate(() => { const d = document.querySelector('.nt-req[data-key="stk:qA"]'); return !!d && d.open && d.classList.contains('nt-here') && location.hash === ''; })]);
    await page.waitForTimeout(1500);
    t.push([vp.tag + ': …and it stays open', await page.evaluate(() => bellOpen())]);
    await page.screenshot({ path: SHOT + '/tbs-b438-link-' + vp.tag + '.png', fullPage: false });
    // b438: a notification tapped while the app is open: the worker tells the page where to go.
    await page.evaluate(() => closeModal());
    await page.evaluate(() => swGo({ type: 'tbs-go', url: 'https://x.test/tbd/?practice#req=' + encodeURIComponent('stk:qA') }));
    await page.waitForTimeout(800);
    t.push([vp.tag + ': a tap with the app open goes to that request', await page.evaluate(() => { const d = document.querySelector('.nt-req[data-key="stk:qA"]'); return bellOpen() && !!d && d.open; })]);
    // b438: Fulfill opens Transfer Stock with the books, numbers and destination filled in.
    await page.evaluate(() => closeModal());
    await page.click('#bellBtn'); await page.waitForTimeout(500);
    await page.evaluate(() => { document.querySelector('.nt-req[data-key="stk:qF"]').open = true; });
    await page.click('.nt-req[data-key="stk:qF"] [data-act="streqfill"]'); await page.waitForTimeout(1500);
    const xf = await page.evaluate(() => ({ from: (document.querySelector('#xfFrom .pp-in') || {}).value, to: (document.querySelector('#xfTo .pp-in') || {}).value }));
    t.push([vp.tag + ': Fulfill opens Transfer with From and To filled (' + JSON.stringify(xf) + ')', /Poland/.test(xf.from || '') && /Krakow/.test(xf.to || '')]);
    const tv = await page.$('#xfTravel'); if (tv) { await page.selectOption('#xfTravel', 'now'); await page.waitForTimeout(300); }
    const q = await page.evaluate(ids => ids.map(id => { const i = document.querySelector('#xfBody [data-k$=":' + id + '"]'); return i ? i.value : null; }), [books[0].id, books[1].id]);
    t.push([vp.tag + ': …and the requested numbers (' + q + ')', q[0] === '3' && q[1] === '15']);
    t.push([vp.tag + ': …and says where there are too few', await page.evaluate(() => /More than there is/.test((document.getElementById('xfFillMsg') || {}).textContent || ''))]);
    const ovf = await page.evaluate(() => { const b = document.getElementById('xfBody'); return [b.scrollWidth, b.clientWidth, [...b.querySelectorAll('*')].filter(e => e.getBoundingClientRect().right > b.getBoundingClientRect().right + 1).map(e => e.tagName + '.' + e.className).slice(0, 5)]; });
    // The transfer table's own 2px bleed (.xf-scroll margin:0 -2px) was there before; anything else counts.
    const xo = (await over()).filter(x => x !== 'xfBody');
    t.push([vp.tag + ': nothing overflows in the transfer (' + xo + ')', !xo.length && ovf[0] - ovf[1] <= 2]);
    await page.screenshot({ path: SHOT + '/tbs-b438-fulfill-' + vp.tag + '.png', fullPage: false });
    // b439: the transfer marks the request sent.
    await page.evaluate(id => { const i = document.querySelector('#xfBody [data-k$=":' + id + '"]'); i.value = '5'; i.dispatchEvent(new Event('input', { bubbles: true })); }, books[1].id);
    await page.waitForTimeout(200);
    posted.length = 0;
    await page.click('#xfGo'); await page.waitForTimeout(2500);
    const acts = posted.map(p => p.action + (p.action === 'stockRequestSet' ? ':' + p.id + ':' + p.status : ''));
    t.push([vp.tag + ': the transfer, then the request marked sent (' + acts.join(', ') + ')', acts.indexOf('transferMulti') >= 0 && acts.indexOf('stockRequestSet:qF:sent') > acts.indexOf('transferMulti')]);
    t.push([vp.tag + ': no page errors (' + errors.slice(0, 2) + ')', !errors.length]);
    NOTICES.mine.forEach(r => { if (r.id === 'w4') r.status = 'open'; });
    await page.close();
  }
  await browser.close();
  let fails = 0;
  t.forEach(([name, ok]) => { if (!ok) fails++; console.log((ok ? '  ✓ ' : '  ✗ ') + name); });
  console.log(fails ? fails + ' FAILED' : 'browser-b435: all ' + t.length + ' passed');
  process.exit(fails ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
