/* Optional, needs Playwright + Chromium: node test/browser-b493.js   (LIVE=1 for the live app)
   b493 (Gita, 20 Dec 2026): Search titles in Add Stock, Multiple Destinations (pages, Review and submit),
   "Page N of M" on protocols with several pages, Transfer Stock back in the Books menu. Practice only. */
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
c({ action: 'createEvent', eventId: 'ev_k', name: 'Krakow Ratha-yatra', regionId: R });
c({ action: 'adjustStockBulk', location: WH, items: books.slice(0, 8).map(b => ({ bookId: b.id, delta: 12345 })), override: true });
c({ action: 'adjustStockBulk', location: 'ev_k', items: books.slice(0, 3).map(b => ({ bookId: b.id, delta: 40 })), override: true });
// Three pre-orders at the region's event for one title, none on the event's shelf for it; one on the warehouse's.
const PB = books[5].id;
c({ action: 'adjustStockBulk', location: WH, items: [{ bookId: PB, delta: -12344 }], override: true });
for (let i = 0; i < 3; i++) c({ action: 'sell', saleId: 'po' + i, location: 'ev_k', bookId: PB, isPreorder: true, legs: [{ type: 'Cash', cur: 'USD', amt: 10 }], name: 'Buyer ' + i });
const SAVED = [], SETS = [];
const qty = (loc, id) => { const r = (m.call({ action: 'getState', season: SA }).state.inventory || []).find(i => i.location === loc && i.bookId === id); return r ? Number(r.qty) : 0; };
const SHOT = process.env.SHOT || '/tmp';
const PRACTICE = process.env.LIVE ? '' : '?practice';
const steps = async ({page, vp, t, over, SHOT, WH, R}) => {
  const T = vp.tag + (PRACTICE ? ' practice' : ' live') + ': ';
  const B0 = books[0], B1 = books[1];
  const shot = n => page.screenshot({ path: SHOT + '/b493-' + n + '-' + vp.tag + '.png' });
  // 1. Add Stock: Search titles above the table
  await page.evaluate(() => addStockModal()); await page.waitForTimeout(600);
  await page.click('#spPlace .pp-in'); await page.waitForTimeout(300);
  await page.click(`#spPlace .pp-row[data-loc="${WH}"]`); await page.waitForTimeout(400);
  await page.selectOption('#spWhere', 'there'); await page.waitForTimeout(400);
  const hasFind = !!(await page.$('#spFind'));
  t.push([T+'Search titles box shown (b515: live too)', hasFind]);
  t.push([T+'"＋ Multiple Destinations" under the destination ' + (PRACTICE ? 'shown' : 'not on live'), PRACTICE ? !!(await page.$('#spMulti')) : !(await page.$('#spMulti'))]);
  if(!PRACTICE){ await page.evaluate(() => closeModal());
    const menu = await page.evaluate(() => [...document.querySelectorAll('[data-act="xfer"]')].filter(b => b.id !== 'xfFirst' && !b.closest('main')).length);
    t.push([T+'no Transfer Stock in the Books menu on live', menu === 0]); return; }
  const lg = await page.evaluate(id => { const l = bookLang(bookById(id)); return l; }, B1.id);
  const q = (lg.base.split(' ').pop() + ' ' + (lg.lang || '')).trim().toLowerCase().slice(0, 40);
  await page.click('#spFind .pp-in'); await page.fill('#spFind .pp-in', q); await page.waitForTimeout(300);
  const rows = await page.evaluate(() => [...document.querySelectorAll('#spFind .pp-row:not(.pp-head)')].map(r => r.textContent));
  t.push([T+'typing "' + q + '" finds ' + B1.name + ' (' + rows.slice(0,3).join(' / ') + ')', rows.includes(B1.name)]);
  await shot('find');
  t.push([T+'Search list open: nothing spills (' + (await over()).join(', ') + ')', !(await over()).length]);
  await page.click(`#spFind .pp-row[data-v="${B1.id}"]`); await page.waitForTimeout(400);
  const onLine = await page.evaluate(id => [...document.querySelectorAll('#spBody .ln-row [data-now]')].map(c => c.dataset.now).includes(id), B1.id);
  t.push([T+'picking it puts ' + B1.name + ' on a line, language chosen', onLine]);
  await page.fill(`#spBody input.d-delta[data-book="${B1.id}"]`, '7');
  // 2. Multiple Destinations: what was typed comes along as Destination 1
  await page.click('#spMulti'); await page.waitForTimeout(700);
  const p1 = await page.evaluate(() => ({ pg: (document.querySelector('#modal h3 .h3-pg')||document.querySelector('#mdBody .pg-of')||{}).textContent, cards: document.querySelectorAll('#mdBody .md-card').length,
    q: [...document.querySelectorAll('#mdBody .md-q')].map(i => i.value) }));
  t.push([T+'page 1 says "Page 1 of 4" with 2 destinations (' + JSON.stringify(p1) + ')', p1.pg === 'Page 1 of 4' && p1.cards === 2]);
  // b518 (Gita): destinations first, all at once, no books yet
  t.push([T+'b518: page 1 has no books, only destinations', p1.q.length === 0]);
  await page.fill('#mdSource', 'The printer');
  const p2key = await page.evaluate(() => document.querySelectorAll('#mdBody .md-card')[1].querySelector('.pp').id);
  await page.click(`#${p2key} .pp-in`); await page.waitForTimeout(200);
  await page.click(`#${p2key} .pp-row[data-loc="ev_k"]`); await page.waitForTimeout(500);
  // a third destination, then taken off again
  await page.click('#mdAdd'); await page.waitForTimeout(300);
  const pg3 = await page.evaluate(() => (document.querySelector('#modal h3 .h3-pg')||document.querySelector('#mdBody .pg-of')).textContent);
  t.push([T+'＋ Add destination makes it "Page 1 of 5" (' + pg3 + ')', pg3 === 'Page 1 of 5']);
  await shot('page1');
  t.push([T+'page 1: nothing spills (' + (await over()).join(', ') + ')', !(await over()).length]);
  await page.click('#mdNext'); await page.waitForTimeout(200);
  const e3 = await page.evaluate(() => document.querySelector('#modalErr').textContent);
  t.push([T+'Next with an empty destination asks for it (' + e3 + ')', /Destination 3/.test(e3)]);
  await page.click('#mdBody [data-mdrm="2"]'); await page.waitForTimeout(300);
  // Page 2: Destination 1's books (carried over from Add Stock), already there
  await page.click('#mdNext'); await page.waitForTimeout(300);
  t.push([T+'page 2 says "Page 2 of 4"', (await page.evaluate(() => (document.querySelector('#modal h3 .h3-pg')||document.querySelector('#mdBody .pg-of')).textContent)) === 'Page 2 of 4']);
  t.push([T+'Destination 1 keeps the title and its 7 copies, on its own page', (await page.evaluate(() => [...document.querySelectorAll('#mdBody .md-q')].map(i => i.value)))[0] === '7']);
  await page.click('#mdNext'); await page.waitForTimeout(200);
  t.push([T+'Next without "where" asks', /already at/.test(await page.evaluate(() => document.querySelector('#modalErr').textContent))]);
  await page.evaluate(() => { const s = document.querySelector('#mdBody select[data-k="where"]'); s.value = 'there'; s.dispatchEvent(new Event('change', {bubbles:true})); }); await page.waitForTimeout(200);
  t.push([T+'b518: the destination page asks about shipping costs', !!(await page.$('#mdBody input[data-sk="on"]'))]);
  await shot('page2');
  t.push([T+'page 2: nothing spills (' + (await over()).join(', ') + ')', !(await over()).length]);
  await page.click('#mdNext'); await page.waitForTimeout(300);
  // Page 3: its books, then not there yet, devotee courier
  t.push([T+'page 3 says "Page 3 of 4"', (await page.evaluate(() => (document.querySelector('#modal h3 .h3-pg')||document.querySelector('#mdBody .pg-of')).textContent)) === 'Page 3 of 4']);
  await page.click('#mdNext'); await page.waitForTimeout(200);
  t.push([T+'b518: a destination without books asks for them', /copies of at least one title/.test(await page.evaluate(() => document.querySelector('#modalErr').textContent))]);
  const f2 = await page.evaluate(() => document.querySelector('#mdBody .t-find .pp').id);
  await page.click(`#${f2} .pp-in`); await page.fill(`#${f2} .pp-in`, B0.name.slice(0, 6)); await page.waitForTimeout(200);
  await page.click(`#${f2} .pp-row[data-v="${B0.id}"]`); await page.waitForTimeout(400);
  await page.evaluate(() => { const i = document.querySelector('#mdBody .md-q:not([disabled])'); i.value = '5'; i.dispatchEvent(new Event('input', {bubbles:true})); });
  await page.evaluate(() => { const s = document.querySelector('#mdBody select[data-k="where"]'); s.value = 'transit'; s.dispatchEvent(new Event('change', {bubbles:true})); }); await page.waitForTimeout(300);
  await page.click('#mdNext'); await page.waitForTimeout(200);
  t.push([T+'a devotee courier needs a name', /devotee’s name/.test(await page.evaluate(() => document.querySelector('#modalErr').textContent))]);
  await page.fill('#mdBody input[data-k="carrier"]', 'Narada Muni');
  await page.fill('#mdBody input[data-k="phone"]', '+48123456789');
  await page.keyboard.press('Escape').catch(()=>{});
  await page.waitForTimeout(200);
  t.push([T+'b518: ＋ Add another courier is on the destination page', !!(await page.$('#mdBody [data-mdcpadd]'))]);
  await shot('page3');
  t.push([T+'page 3: nothing spills (' + (await over()).join(', ') + ')', !(await over()).length]);
  await page.click('#mdNext'); await page.waitForTimeout(400);
  const rv = await page.evaluate(() => ({ pg: (document.querySelector('#modal h3 .h3-pg')||document.querySelector('#mdBody .pg-of')).textContent, txt: document.querySelector('#mdBody').textContent, btn: document.querySelector('#mdNext').textContent }));
  t.push([T+'last page: "Page 4 of 4", Review and submit, Submit button', rv.pg === 'Page 4 of 4' && /Review and submit/.test(rv.txt) && rv.btn === 'Submit']);
  t.push([T+'review lists both destinations, the courier and the copies', /Narada Muni/.test(rv.txt) && /Already [Tt]here|Already At The Destination/.test(rv.txt) && /The printer/.test(rv.txt) && /All destinations/.test(rv.txt)]);
  await shot('review');
  t.push([T+'review: nothing spills (' + (await over()).join(', ') + ')', !(await over()).length]);
  // Change goes back to that page, and Next returns
  await page.click('#mdBody [data-mdgo="2"]'); await page.waitForTimeout(200);
  t.push([T+'Change opens that destination’s page', (await page.evaluate(() => (document.querySelector('#modal h3 .h3-pg')||document.querySelector('#mdBody .pg-of')).textContent)) === 'Page 3 of 4']);
  await page.click('#mdNext'); await page.waitForTimeout(300);
  const whBefore = qty(WH, B1.id), shipsBefore = (m.call({ action: 'getState', season: SA }).state.shipments || []).length;
  await page.click('#mdNext'); await page.waitForTimeout(2500);
  const shipsAfter = (m.call({ action: 'getState', season: SA }).state.shipments || []);
  t.push([T+'Submit adds 7 to the warehouse shelf (' + whBefore + ' → ' + qty(WH, B1.id) + ')', qty(WH, B1.id) === whBefore + 7]);
  const sh = shipsAfter.slice(shipsBefore).find(s => s.toLoc === 'ev_k');
  t.push([T+'Submit sends 5 in transit to the event with Narada Muni', !!sh && sh.carrier === 'Narada Muni' && shipsAfter.length === shipsBefore + 1]);
  t.push([T+'window closed after Submit', !(await page.evaluate(() => document.getElementById('overlay').classList.contains('show')))]);
  // 3. Transfer Stock in the Books menu, and still on the section heading
  const menu = await page.evaluate(() => ({ menu: [...document.querySelectorAll('[data-act="xfer"]')].filter(b => b.id !== 'xfFirst' && !b.closest('main')).length, where: [...document.querySelectorAll('[data-act="xfer"]')].map(b => b.id + '<' + (b.parentElement && (b.parentElement.id || b.parentElement.className))).join(' '), head: !!document.querySelector('#xfFirst:not([hidden])') }));
  t.push([T+'Transfer Stock in the Books menu and still on the heading (' + JSON.stringify(menu) + ')', menu.menu >= 1 && menu.head]);
  // 4. Transfer Stock has a page counter for its two pages
  await page.evaluate(() => (document.querySelector('#adminPanel [data-act="xfer"]') || document.querySelector('#xfFirst')).click()); await page.waitForTimeout(700);
  t.push([T+'Transfer Stock has its page counter', !!(await page.$('#xfPgOf'))]);
  await page.evaluate(() => closeModal()); await page.waitForTimeout(300);
  // 5. Reconcile shows its page too
  await page.evaluate(() => reconModal('ev_k')); await page.waitForTimeout(900);
  const rc = await page.evaluate(() => { const p = document.getElementById('rcPgOf'); return p ? (p.hidden ? 'hidden' : p.textContent) : 'none'; });
  t.push([T+'Reconcile shows its page (' + rc + ')', /^Page 1 of \d+$/.test(rc)]);
  if(await page.$('#rcNext:not([hidden])')){ await page.click('#rcNext'); await page.waitForTimeout(300);
    const rc2 = await page.evaluate(() => document.getElementById('rcPgOf').textContent);
    t.push([T+'Reconcile Next: ' + rc2, /^Page 2 of \d+$/.test(rc2)]); }
  await shot('recon');
  t.push([T+'Reconcile: nothing spills (' + (await over()).join(', ') + ')', !(await over()).length]);
  await page.evaluate(() => closeModal());
};
const SETNAME = [];
(async () => {
  const browser = await chromium.launch();
  const t = [];
  for (const vp of [{ width: 1150, height: 900, tag: '1150' }, { width: 390, height: 844, tag: '390' }]) {
    const page = await browser.newPage({ viewport: { width: vp.width, height: vp.height } });
    const errors = [];
    page.on('pageerror', e => errors.push(e.message + ' @ ' + String(e.stack||'').split('\n').slice(1,3).join(' ')));
    await page.route('**/*', async route => {
      const url = route.request().url();
      if (url.includes('script.google.com')) {
        let p = {}; try { p = JSON.parse(route.request().postData() || '{}'); } catch (e) {}
        if (p.action === 'setMyPref') { SAVED.push({key: p.key, value: p.value}); return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ ok: true, result: null }) }); }
        if (p.action === 'supportSet') { SETS.push({id: p.id, status: p.status, answer: p.answer}); return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ ok: true, result: p.id }) }); }
        const J = r => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ ok: true, result: r }) });
        if (p.action === 'supportList') return J({ forMe: [{ id: 'sup:s0', status: 'solved', by: 'Madhava', subject: 'Receipt printer prints blank pages, a long subject that goes on and on to check nothing spills', at: Date.now() - 864e5, chat: [] }], mine: [], passed: [{ id: 'sup:d2', status: 'solved', by: 'Elena', to: 'Rocco', subject: 'Old one now solved', at: Date.now() - 9e5, answeredAt: Date.now(), chat: [] }] });
        if (p.action === 'viewAsList') return J({ roles: [['S','Seller','event'],['EL','Event Lead','event'],['RL','Regional Lead','region'],['U','Universal','all'],['LL','Logistics','all']].map(([role,name,kind])=>({role,name,kind})),
          places: { seasons: [{id:'s1',name:'Europe Tour'}], regions: [{id:'r1',name:'Poland',seasonId:'s1'}], events: [{id:'e1',name:'Krakow Ratha-yatra',regionId:'r1'}] }, people: [] });
        if (p.action === 'peopleSetName') SETNAME.push({email: p.email, name: p.name});
        if (p.action === 'peopleList' || p.action === 'peopleSetName') return J({ nameEdit: !process.env.LIVE, me: { email: 'gita@example.com', name: 'Gita Govinda', prefs: {}, universal: true, grants: [], seesPeople: true }, people: [{ email: 'tara@example.com', name: 'Tara', grants: [{ id: 'gP_1', roleName: 'Seller', place: 'Krakow Ratha-yatra', practiceOnly: true }] }], requests: [], choices: [{ role: 'S', name: 'Seller', kind: 'event', places: [{ id: 'ev_k', label: 'Krakow Ratha-yatra' }] }], seesPeople: true });
        if (p.action === 'pushKey') return J({ key: 'BElw' });
        if (p.action === 'pushSub') return J(true);
        if (/^(notices|expOptions|expList|peopleDir|supportInfo|stockReqPeople|stockReqPlaces|pushKey|permGet)$/.test(p.action))
          return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ ok: true, result: p.action==='notices' ? {items:[],mine:[]} : [] }) });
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
    const over = () => page.evaluate(() => [...document.querySelectorAll('#modal, #modal *, .sure-ov .modal, .sure-ov .modal *')]
      .filter(el => { const r = el.getBoundingClientRect(); if (!r.width) return false;
        return r.right > innerWidth + 1 || r.left < -1 || (el.id !== 'xfBody' && el.id !== 'xfWrap' && el.scrollWidth > el.clientWidth + 1 && getComputedStyle(el).overflowX !== 'auto' && getComputedStyle(el).overflowX !== 'scroll' && !/^(INPUT|SELECT|TEXTAREA)$/.test(el.tagName)); })
      .map(el => (el.id || el.tagName + '.' + String(el.className) + '[' + (el.textContent||'').slice(0,30) + ']' + (el.parentElement ? '<' + el.parentElement.className : '')).slice(0, 90)).slice(0, 6));
    page.on('dialog', d => d.accept());
    await page.goto('http://app.test/index.html' + PRACTICE); await page.waitForTimeout(2500);
    await page.evaluate(() => { ME = { email: 'gita@example.com', name: 'Gita Govinda', prefs: {}, universal: true, grants: [], seesPeople: true };
      CONFIG.GOOGLE_CLIENT_ID = CONFIG.GOOGLE_CLIENT_ID || 'test-client'; SESSION.set('test-session'); renderAll(); });
    await page.evaluate(R => goTo('region', R), R); await page.waitForTimeout(800);
    SAVED.length = 0; SETS.length = 0;
    const ctx = { page, vp, t, over, errors, R, WH, books, SHOT };
    await steps(ctx);
    t.push([vp.tag + ': no page errors (' + errors.join(' | ') + ')', !errors.length]);
    await page.close();
  }
  await browser.close();
  let bad = 0;
  t.forEach(([n, ok]) => { if (!ok) bad++; console.log((ok ? '  ok  ' : '  FAIL ') + n); });
  console.log(bad ? 'browser-b493: ' + bad + ' FAILED' : 'browser-b493: all ' + t.length + ' passed');
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
