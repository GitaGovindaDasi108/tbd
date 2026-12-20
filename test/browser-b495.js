/* Optional, needs Playwright + Chromium: node test/browser-b495.js   (LIVE=1 for the live app)
   b495 (Gita, 20 Dec 2026): View as ↕ Arrange keeps section titles and drags; Push buttons, only the pressed one
   changes; contacts Did you mean (app people) and capitals fixed silently; Training vs Practice wording; the update
   notice waits for the new page; Sending first, Receiving second, with titles. */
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
let FAKE_BLD = '';
const steps = async ({page, vp, t, over, SHOT, WH, R}) => {
  const T = vp.tag + (PRACTICE ? ' practice' : ' live') + ': ';
  const shot = n => page.screenshot({ path: SHOT + '/b495-' + n + '-' + vp.tag + '.png' });
  // 1. Wording: practice for App Developers, training for everyone else
  if(PRACTICE){
    const bar = await page.evaluate(() => (document.getElementById('practiceBar')||{}).textContent || '');
    t.push([T+'App Developer sees "🧪 Practice space" (' + bar.slice(0,40) + ')', /🧪 Practice space/.test(bar)]);
  } else {
    const lbl = await page.evaluate(() => { ME.practiceOk = true; ME.appDev = false; renderAll(); return [...document.querySelectorAll('a.btn, a.sn-item')].map(a=>a.textContent.trim()).filter(x=>/Space|Training|Practice/.test(x)); });
    t.push([T+'someone who is not an App Developer is offered the Training space (' + lbl.join(' / ') + ')', lbl.some(x=>/Training/.test(x)) && !lbl.some(x=>/Practice Space/.test(x))]);
    const lbl2 = await page.evaluate(() => { ME.appDev = true; renderAll(); return [...document.querySelectorAll('a.btn, a.sn-item')].map(a=>a.textContent.trim()).filter(x=>/Space|Training|Practice/.test(x)); });
    t.push([T+'an App Developer is offered the Practice space (' + lbl2.join(' / ') + ')', lbl2.some(x=>/Practice/.test(x)) && !lbl2.some(x=>/Training/.test(x))]);
  }
  // 2. Push: pressing one Push button changes only that one
  await page.evaluate(() => { window.__go = null; pushApply = v => new Promise(r=>{ window.__go = r; }); pushBlocked = () => ''; notifModal(); PUSH.here = true; notifRedraw(); });
  await page.waitForTimeout(400);
  const before = await page.evaluate(() => [...document.querySelectorAll('#nfBox .nf-opt')].map(b=>b.disabled));
  const first = await page.$('#nfBox .nf-opt[data-nf="push"]');
  if(first){
    await first.click(); await page.waitForTimeout(300);
    const st = await page.evaluate(() => { const bs = [...document.querySelectorAll('#nfBox .nf-opt')]; return { dis: bs.map(b=>b.disabled), on: bs.filter(b=>b.dataset.nf==='push' && b.classList.contains('on')).length, test: (document.getElementById('ntPushTest')||{}).disabled }; });
    t.push([T+'while the phone is set up, no button greys out (' + st.dis.filter(Boolean).length + ' disabled, before ' + before.filter(Boolean).length + ')', st.dis.filter(Boolean).length === before.filter(Boolean).length && !st.test]);
    t.push([T+'the pressed Push shows its new choice at once', st.on === 1]);
    await shot('push');
    t.push([T+'Notifications: nothing spills (' + (await over()).join(', ') + ')', !(await over()).length]);
    await page.evaluate(() => window.__go && window.__go()); await page.waitForTimeout(200);
  } else t.push([T+'Push buttons shown', false]);
  await page.evaluate(() => closeModal());
  // 3. Contacts
  const ct = await page.evaluate(() => { PDIR = [{ name:'Gita Govinda Dasi', phone:'+91 98765 43210', mail:'' }];
    const a = contactLike('gita govinda dasi', ''), b = contactLike('Gita Govnda Dasi', ''), c = contactLike('Gita Govinda Dasi', '');
    return { a: a && a.name, aCase: !!(a && a.caseOnly), b: b && b.name, bCase: !!(b && b.caseOnly), c: !!c }; });
  if(PRACTICE){
    t.push([T+'"gita govinda dasi" is put right to "Gita Govinda Dasi" without asking', ct.a === 'Gita Govinda Dasi' && ct.aCase]);
    t.push([T+'"Gita Govnda Dasi" asks "Did you mean Gita Govinda Dasi?"', ct.b === 'Gita Govinda Dasi' && !ct.bCase]);
    t.push([T+'the right name asks nothing', !ct.c]);
  } else t.push([T+'live: app people are not offered yet (practice first)', !ct.b && !ct.aCase]);
  // 4. Add Stock, not there yet: Sending, then Receiving
  await page.evaluate(() => addStockModal()); await page.waitForTimeout(600);
  await page.click('#spPlace .pp-in'); await page.waitForTimeout(300);
  await page.click(`#spPlace .pp-row[data-loc="${WH}"]`); await page.waitForTimeout(400);
  await page.selectOption('#spWhere', 'transit'); await page.waitForTimeout(500);
  for(const how of ['devotee', 'shipping']){
    await page.selectOption('#spCourier', how).catch(()=>{}); await page.waitForTimeout(300);
    const ord = await page.evaluate(() => { const els = [...document.querySelectorAll('#modal .sr-h, #modal #spCourier, #modal [data-k="carrier"], #modal [data-k="tracking"], #modal [data-k="receiver"]')].filter(e=>e.getClientRects().length);
      return els.map(e => e.classList.contains('sr-h') ? e.textContent : e.dataset.k || e.id); });
    const s = ord.indexOf('Sending'), r = ord.indexOf('Receiving'), rc = ord.indexOf('receiver'), cr = ord.indexOf(how==='devotee' ? 'carrier' : 'tracking');
    t.push([T+'Add Stock, ' + how + ': Sending, then Receiving (' + ord.join(' › ') + ')', s === 0 && s < cr && cr < r && r < rc]);
    await shot('addstock-' + how);
    t.push([T+'Add Stock ' + how + ': nothing spills (' + (await over()).join(', ') + ')', !(await over()).length]);
  }
  await page.evaluate(() => closeModal());
  // 5. View as ↕ Arrange (practice)
  if(PRACTICE){
    await page.evaluate(() => viewAsModal()); await page.waitForTimeout(800);
    await page.click('#vaArrOpen'); await page.waitForTimeout(300);
    const heads = await page.evaluate(() => [...document.querySelectorAll('#vaArr .va-arr-h')].map(h=>h.textContent));
    t.push([T+'Arrange shows the section titles (' + heads.join(', ') + ')', heads.includes('Sales') && heads.includes('App Development') && heads.includes('Logistics')]);
    const sales0 = await page.evaluate(() => [...document.querySelectorAll('#vaArr .va-arr-grp')].map(g=>[...g.querySelectorAll('.va-arr-row')].map(r=>r.dataset.r)));
    // drag the last Sales role to the top of Sales by its ⠿
    const gi = sales0.findIndex(g=>g.includes('S'));
    const grp = (await page.$$('#vaArr .va-arr-grp'))[gi];
    const rows = await grp.$$('.va-arr-row'), last = rows[rows.length-1], top = rows[0];
    const gb = await (await last.$('.ro-grip')).boundingBox(), tb = await top.boundingBox();
    await page.mouse.move(gb.x + gb.width/2, gb.y + gb.height/2); await page.mouse.down();
    for(let k=1;k<=8;k++){ await page.mouse.move(gb.x + gb.width/2, gb.y + gb.height/2 + (tb.y + 2 - gb.y - gb.height/2) * k/8); await page.waitForTimeout(40); }
    await page.mouse.up(); await page.waitForTimeout(400);
    const after = await page.evaluate(() => [...document.querySelectorAll('#vaArr .va-arr-grp')].map(g=>[...g.querySelectorAll('.va-arr-row')].map(r=>r.dataset.r)));
    t.push([T+'dragging moves a role within Sales (' + sales0[gi].join(',') + ' → ' + after[gi].join(',') + ')', after[gi][0] === sales0[gi][sales0[gi].length-1]]);
    const hAfter = await page.evaluate(() => [...document.querySelectorAll('#vaArr .va-arr-h')].length);
    t.push([T+'the titles stay after a move', hAfter === heads.length]);
    await shot('arrange');
    t.push([T+'Arrange: nothing spills (' + (await over()).join(', ') + ')', !(await over()).length]);
    await page.click('#vaArrDone'); await page.waitForTimeout(300);
    await page.click('#vaRoleC .pp-in').catch(()=>{}); await page.waitForTimeout(300);
    const list = await page.evaluate(() => [...document.querySelectorAll('#vaRoleC .pp-row')].map(r=>(r.classList.contains('pp-head')?'#':'') + r.textContent.trim()));
    t.push([T+'the View as list keeps its titles in your order (' + list.join(' | ') + ')', list.some(x=>x.startsWith('#')) ]);
    await page.waitForTimeout(1100);
    t.push([T+'one save after the moves (' + JSON.stringify(SAVED.filter(x=>x.key==='vaOrder').length) + ')', SAVED.filter(x=>x.key==='vaOrder').length === 1]);
    await page.evaluate(() => closeModal());
  }
  // 6. The update notice waits until the newer page is really there
  await page.evaluate(() => { LIVE_BUILD = 'b999'; PAGE_NEW = { n:0, at:0, t:0, tries:0 }; checkServerBuild(); }); await page.waitForTimeout(800);
  const w1 = await page.evaluate(() => !!document.getElementById('buildWarn'));
  t.push([T+'server newer, page not out yet: no "Refresh to get it"', !w1]);
  FAKE_BLD = 'b999';
  await page.evaluate(() => { PAGE_NEW.at = 0; PAGE_NEW.t = 0; checkServerBuild(); }); await page.waitForTimeout(1200);
  const w2 = await page.evaluate(() => (document.getElementById('buildWarn')||{}).textContent || '');
  t.push([T+'once the newer page can be fetched, the notice shows (' + w2.trim().slice(0,50) + ')', /Refresh to get it/.test(w2)]);
  FAKE_BLD = '';
  await page.evaluate(() => { LIVE_BUILD = ''; checkServerBuild(); });
};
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
        if (FAKE_BLD && rel === 'index.html') return route.fulfill({ status: 200, contentType: 'text/html', body: fs.readFileSync(f, 'utf8').replace(/(id="bld"[^>]*>)b\d+/, '$1' + FAKE_BLD) });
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
    await page.evaluate(() => { ME = { email: 'gita@example.com', name: 'Gita Govinda', prefs: {}, universal: true, appDev: true, grants: [], seesPeople: true };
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
  console.log(bad ? 'browser-b495: ' + bad + ' FAILED' : 'browser-b495: all ' + t.length + ' passed');
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
