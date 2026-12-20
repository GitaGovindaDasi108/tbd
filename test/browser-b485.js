/* Optional, needs Playwright + Chromium: node test/browser-b485.js
   b485 (Gita, 19 Dec 2026, 6:43 PM IST): practice round 2. */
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
  const T = vp.tag + ': ';
  // 1. Add Stock: a short language list keeps the new look
  await page.evaluate(() => addStockModal()); await page.waitForTimeout(600);
  await page.click('#spPlace .pp-in'); await page.waitForTimeout(300);
  await page.click(`#spPlace .pp-row[data-loc="${WH}"]`); await page.waitForTimeout(400);
  await page.selectOption('#spWhere', 'there'); await page.waitForTimeout(400);
  const look = await page.evaluate(()=>{
    const s=[...document.querySelectorAll('.ln-title')].pop();
    for(let i=1;i<s.options.length;i++){ s.selectedIndex=i; s.dispatchEvent(new Event('change',{bubbles:true}));
      const l=[...document.querySelectorAll('#spBody select.ln-lang')].find(e=>e.getBoundingClientRect().width);
      if(l){ const a=getComputedStyle(l);
        return {sel:a.fontFamily.split(',')[0]+' '+a.fontWeight+' '+a.fontSize, box:'Inter 600 13px'}; } }
    return null; });
  t.push([T+'a plain language drop-down has the new look (' + JSON.stringify(look) + ')', look && look.sel===look.box]);
  await page.evaluate(()=>{ const b=document.querySelector('#modal .m-body'); b.scrollTop = 520; });
  await page.screenshot({ path: SHOT + '/b485-add-' + vp.tag + '.png' });
  t.push([T+'Add Stock: nothing spills (' + (await over()).join(', ') + ')', !(await over()).length]);
  await page.evaluate(() => closeModal());
  // 2. pre-order warning: not when adding, yes when lowering (warehouse with pre-orders at its event)
  await page.evaluate(() => addStockModal()); await page.waitForTimeout(600);
  await page.click('#spPlace .pp-in'); await page.waitForTimeout(300);
  await page.click(`#spPlace .pp-row[data-loc="${WH}"]`); await page.waitForTimeout(400);
  await page.selectOption('#spWhere', 'there'); await page.waitForTimeout(400);
  const picked = await page.evaluate(PB=>{ const s=[...document.querySelectorAll('.ln-title')].pop(); const b=bookById(PB);
    const o=[...s.options].find(o=>o.value===stockTitleKey(b)); if(!o) return false; s.value=o.value; s.dispatchEvent(new Event('change',{bubbles:true}));
    const l=document.querySelector('#spBody select.ln-lang'); if(l && l.value!==PB){ l.value=PB; l.dispatchEvent(new Event('change',{bubbles:true})); } return true; }, PB);
  await page.waitForTimeout(300);
  await page.fill(`#spBody input.d-delta[data-book="${PB}"]`, '2'); await page.waitForTimeout(300);
  const wAdd = await page.evaluate(()=>($('#preWarn')||{}).innerHTML||'');
  t.push([T+'Add Stock: adding shows no pre-order warning (' + picked + ')', picked && !/pre-orders/.test(wAdd)]);
  await page.fill(`#spBody input.d-delta[data-book="${PB}"]`, ''); await page.fill(`#spBody input.d-set[data-set="${PB}"]`, '0'); await page.waitForTimeout(300);   // b490: lowering by Set
  const wSub = await page.evaluate(()=>($('#preWarn')||{}).innerHTML||'');
  t.push([T+'Add Stock: subtracting still warns', /pre-orders/.test(wSub)]);
  await page.evaluate(() => closeModal());
  await page.evaluate(() => subtractStockModal()); await page.waitForTimeout(700);
  await page.click('#ssPlace .pp-in').catch(()=>{}); await page.waitForTimeout(300);
  await page.click(`#ssPlace .pp-row[data-loc="${WH}"]`).catch(()=>{}); await page.waitForTimeout(500);
  await page.fill(`#ssBody input.ss-q[data-book="${PB}"]`, '1'); await page.waitForTimeout(300);
  const wSs = await page.evaluate(()=>($('#ssPreWarn')||{}).innerHTML||'');
  t.push([T+'Subtract Stock warns about the pre-orders', /pre-orders/.test(wSs)]);
  await page.screenshot({ path: SHOT + '/b485-sub-' + vp.tag + '.png' });
  t.push([T+'Subtract Stock: nothing spills (b488 shrank the headings) (' + (await over()).join(', ') + ')', !(await over()).length]);
  await page.evaluate(() => closeModal());
  // 3. Request stock for all pre-orders, from the event
  await page.evaluate(() => goTo('event', 'ev_k')); await page.waitForTimeout(700);
  await page.evaluate(() => stockReqModal()); await page.waitForTimeout(700);
  t.push([T+'Request More Stock shows "Request stock for all pre-orders"', !!(await page.$('#sqAllPo'))]);
  await page.click('#sqAllPo'); await page.waitForTimeout(300);
  const filled = await page.evaluate(()=>[...document.querySelectorAll('#sqList .sq-q')].filter(i=>i.value).map(i=>i.dataset.b+'='+i.value));
  t.push([T+'…fills in the books the pre-orders need (' + filled + ')', filled.length===1 && filled[0]===PB+'=3']);
  await page.screenshot({ path: SHOT + '/b485-req-' + vp.tag + '.png' });
  t.push([T+'Request: nothing spills (' + (await over()).join(', ') + ')', !(await over()).length]);
  await page.evaluate(() => closeModal());
  await page.evaluate(R => goTo('region', R), R); await page.waitForTimeout(600);
  // 5. Practice only tick in practice
  await page.evaluate(() => peopleModal()); await page.waitForTimeout(800);
  t.push([T+'People: the Practice only tick is offered in practice', !!(await page.$('#pplPO'))]);
  await page.screenshot({ path: SHOT + '/b485-people-' + vp.tag + '.png' });
  t.push([T+'People: nothing spills (' + (await over()).join(', ') + ')', !(await over()).length]);
  await page.evaluate(() => closeModal());
  if (process.env.LIVE) { t.push([T+'live: Re-open is live (b497)', await page.evaluate(()=>SUP_REOPEN_ON)]); return; }   // b497: Re-open live; View as stays in practice
  // 6. View as: ↕ Arrange the roles
  await page.evaluate(() => viewAsModal()); await page.waitForTimeout(700);
  await page.click('#vaArrOpen'); await page.waitForTimeout(200);
  // b497: roles move within their own section (the titles stay), so Event Lead goes to the top of Sales.
  await page.click('.va-arr-row[data-r="EL"] [data-vamv="-1"]'); await page.waitForTimeout(1200);
  const first = await page.evaluate(()=>document.querySelector('.va-arr-row[data-r="EL"]').closest('.va-arr-grp').querySelector('.va-arr-row').dataset.r);
  await page.screenshot({ path: SHOT + '/b485-viewas-' + vp.tag + '.png' });
  t.push([T+'View as: Arrange: nothing spills (' + (await over()).join(', ') + ')', !(await over()).length]);
  await page.click('#vaArrDone'); await page.waitForTimeout(300);
  await page.click('#vaRoleC .pp-in'); await page.waitForTimeout(300);
  const shown = await page.evaluate(()=>[...document.querySelectorAll('#vaRoleC .pp-row')].map(r=>r.textContent.trim()));
  t.push([T+'View as: the moved role is first in the list (' + first + ' · ' + shown.join(' | ') + ')', first==='EL' && shown[shown.indexOf('Sales')+1]==='Event Lead']);
  t.push([T+'View as: your order was saved once, as your own setting', SAVED.filter(x=>x.key==='vaOrder').length===1 && SAVED[0].value.indexOf('EL') < SAVED[0].value.indexOf('RL')]);
  await page.evaluate(() => closeModal());
  // 7. Re-open a solved request
  await page.evaluate(() => helpReqsOpen()); await page.waitForTimeout(700);
  await page.click('[data-hrtab="resolved"]'); await page.waitForTimeout(300);
  await page.evaluate(()=>document.querySelectorAll('details[data-hr]').forEach(d=>d.open=true)); await page.waitForTimeout(200);
  const btns = await page.evaluate(()=>[...document.querySelectorAll('details[data-hr]')].map(d=>d.dataset.hr+':'+!!d.querySelector('[data-act="hrreopen"]')));
  t.push([T+'Help Requests › Resolved: Re-open on solved ones, not on ones delegated away (' + btns + ')', btns.includes('sup:s0:true') && btns.includes('sup:d2:false')]);
  await page.screenshot({ path: SHOT + '/b485-reopen-' + vp.tag + '.png' });
  t.push([T+'Help Requests: nothing spills (' + (await over()).join(', ') + ')', !(await over()).length]);
  await page.click('details[data-hr="sup:s0"] [data-act="hrreopen"]'); await page.waitForTimeout(300);
  await page.screenshot({ path: SHOT + '/b485-reopenask-' + vp.tag + '.png' });
  await page.keyboard.type('Still blank');
  await page.getByRole('button', { name: 'OK', exact: true }).click(); await page.waitForTimeout(500);
  t.push([T+'Re-open sends status open with the reason (' + JSON.stringify(SETS) + ')', SETS.some(x=>x.status==='open' && x.id==='s0' && x.answer==='Still blank')]);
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
        if (p.action === 'peopleList') return J({ me: { email: 'gita@example.com', name: 'Gita Govinda', prefs: {}, universal: true, grants: [], seesPeople: true }, people: [{ email: 'tara@example.com', name: 'Tara', grants: [{ id: 'gP_1', roleName: 'Seller', place: 'Krakow Ratha-yatra', practiceOnly: true }] }], requests: [], choices: [{ role: 'S', name: 'Seller', kind: 'event', places: [{ id: 'ev_k', label: 'Krakow Ratha-yatra' }] }], seesPeople: true });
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
  console.log(bad ? 'browser-b485: ' + bad + ' FAILED' : 'browser-b485: all ' + t.length + ' passed');
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
