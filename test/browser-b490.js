/* Optional, needs Playwright + Chromium: node test/browser-b490.js
   b490 (Gita, 20 Dec 2026): title list font, Add Stock only adds, App Developers edit display names. */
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
const SHOT = process.env.SHOT || '/tmp';
const PRACTICE = process.env.LIVE ? '' : '?practice';
const steps = async ({page, vp, t, over, SHOT, WH, R}) => {
  const T = vp.tag + (PRACTICE ? ' practice' : ' live') + ': ';
  // 1. Add Stock: the open "Choose a title…" list uses the low-profile font of its box
  await page.evaluate(() => addStockModal()); await page.waitForTimeout(600);
  await page.click('#spPlace .pp-in'); await page.waitForTimeout(300);
  await page.click(`#spPlace .pp-row[data-loc="${WH}"]`); await page.waitForTimeout(400);
  await page.selectOption('#spWhere', 'there'); await page.waitForTimeout(400);
  await page.click('#spBody .ln-pick .pp-in'); await page.waitForTimeout(300);
  const f = await page.evaluate(()=>{ const s=e=>{ const a=getComputedStyle(e); return a.fontFamily.split(',')[0].replace(/"/g,'')+' '+a.fontWeight+' '+a.fontSize; };
    const box=document.querySelector('#spBody .ln-pick .pp-in'); const rows=[...document.querySelectorAll('#spBody .ln-pick .pp-list .pp-row')].filter(e=>e.getBoundingClientRect().width);
    return {box:s(box), row:rows.find(r=>!r.classList.contains('pp-head')) ? s(rows.find(r=>!r.classList.contains('pp-head'))) : null,
      head:rows.find(r=>r.classList.contains('pp-head')) ? s(rows.find(r=>r.classList.contains('pp-head'))) : null}; });
  t.push([T+'title list rows match the box (' + JSON.stringify(f) + ')', f.row===f.box && f.box==='Inter 600 13px']);
  t.push([T+'section headings in the list are Inter too', /^Inter 700 12px$/.test(f.head||'')]);
  await page.screenshot({ path: SHOT + '/b490-font-' + vp.tag + '.png' });
  t.push([T+'open list: nothing spills (' + (await over()).join(', ') + ')', !(await over()).length]);
  // 2. Add Stock only adds: no ＋/− switch, no "To subtract stock" step, heading "Add"
  await page.keyboard.press('Escape').catch(()=>{});
  await page.evaluate(()=>{ const s=[...document.querySelectorAll('.ln-title')].pop(); s.selectedIndex=1; s.dispatchEvent(new Event('change',{bubbles:true})); });
  await page.waitForTimeout(400);
  const a = await page.evaluate(()=>({ btn: !!document.querySelector('#spBody button.sign-btn'), fix: !!document.querySelector('#spBody .sign-fix'),
    how: document.querySelector('#spBody .how-to').textContent, head: [...document.querySelectorAll('#spBody .bulk-head span')].map(x=>x.textContent) }));
  t.push([T+'no ＋/− switch in Add Stock', !a.btn && a.fix]);
  t.push([T+'no "To subtract stock" step', !/To subtract stock/.test(a.how) && /To add stock/.test(a.how)]);
  t.push([T+'column heading reads "Add" (' + a.head.join('|') + ')', a.head.includes('Add') && !a.head.includes('Add/Subtract')]);
  await page.evaluate(()=>{ const b=document.querySelector('#modal .m-body'); b.scrollTop = 520; });
  await page.screenshot({ path: SHOT + '/b490-add-' + vp.tag + '.png' });
  t.push([T+'Add Stock: nothing spills (' + (await over()).join(', ') + ')', !(await over()).length]);
  await page.evaluate(() => closeModal());
  // 3. Subtract Stock is still its own item under Advanced
  const sub = await page.evaluate(()=>!!document.querySelector('[data-act="substock"]'));
  t.push([T+'Advanced › Subtract Stock is still there', sub]);
  // 4. People: ✎ beside each name for an App Developer, in practice only
  await page.evaluate(() => peopleModal()); await page.waitForTimeout(700);
  const pen = await page.$('#modal [data-ppl="rename"]');
  t.push([T+'People: ✎ beside names ' + (PRACTICE ? 'shown' : 'not shown on live'), PRACTICE ? !!pen : !pen]);
  if(pen){
    await pen.click(); await page.waitForTimeout(300);
    // b513: ✎ opens the person's app details: name, WhatsApp number, email for messages.
    const d = await page.evaluate(()=>({ v: (document.querySelector('.sure-ov [data-pde="name"]')||{}).value, ph: (document.querySelector('.sure-ov [data-pde="phone"]')||{}).value, m: !!document.querySelector('.sure-ov [data-pde="mail"]') }));
    t.push([T+'b513: ✎ opens "App details" with the current name, WhatsApp and email (' + JSON.stringify(d) + ')', d.v === 'Tara' && d.ph === '+91 95555 44444' && d.m]);
    await page.fill('.sure-ov [data-pde="name"]', 'Tara Devi Dasi');
    await page.screenshot({ path: SHOT + '/b490-name-' + vp.tag + '.png' });
    t.push([T+'Display name window: nothing spills (' + (await over()).join(', ') + ')', !(await over()).length]);
    await page.click('.sure-ov [data-pdego="1"]'); await page.waitForTimeout(500);
    t.push([T+'after saving, ✎ still beside the name', !!(await page.$('#modal [data-ppl="rename"]'))]);
    t.push([T+'Save sends the details', SETNAME.some(x=>x.email==='tara@example.com' && x.name==='Tara Devi Dasi' && x.phone==='+91 95555 44444')]);
  }
  await page.screenshot({ path: SHOT + '/b490-people-' + vp.tag + '.png' });
  t.push([T+'People: nothing spills (' + (await over()).join(', ') + ')', !(await over()).length]);
  await page.evaluate(() => closeModal());
  // 5. Phone notifications turn on with one press, even if the phone refuses the first subscribe
  const push = await page.evaluate(async () => {
    let calls = 0; const sub = { endpoint:'https://push.example/x', options:{}, toJSON(){ return {endpoint:this.endpoint, keys:{}}; }, unsubscribe: async()=>true };
    const pm = { getSubscription: async()=>null, subscribe: async()=>{ calls++; if(calls===1) throw new Error('no active Service Worker'); return sub; } };
    const reg = { pushManager: pm };
    Object.defineProperty(navigator, 'serviceWorker', { configurable:true, value: { register: async()=>({ pushManager:{ getSubscription: async()=>null, subscribe: async()=>{ throw new Error('installing'); } } }), ready: Promise.resolve(reg), getRegistration: async()=>reg } });
    Notification.requestPermission = async()=>'granted';
    await pushSet('r');
    return { here: PUSH.here, calls };
  });
  t.push([T+'push: one press turns it on (' + JSON.stringify(push) + ')', push.here === true && push.calls === 2]);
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
        if (p.action === 'peopleSetName' || p.action === 'peopleSetDetails') SETNAME.push({email: p.email, name: p.name, phone: p.phone});
        if (p.action === 'peopleList' || p.action === 'peopleSetName' || p.action === 'peopleSetDetails') return J({ nameEdit: !process.env.LIVE, me: { email: 'gita@example.com', name: 'Gita Govinda', prefs: {}, universal: true, grants: [], seesPeople: true }, people: [{ email: 'tara@example.com', name: 'Tara', phone: '+91 95555 44444', mail: '', grants: [{ id: 'gP_1', roleName: 'Seller', place: 'Krakow Ratha-yatra', practiceOnly: true }] }], requests: [], choices: [{ role: 'S', name: 'Seller', kind: 'event', places: [{ id: 'ev_k', label: 'Krakow Ratha-yatra' }] }], seesPeople: true });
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
  console.log(bad ? 'browser-b490: ' + bad + ' FAILED' : 'browser-b490: all ' + t.length + ' passed');
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
