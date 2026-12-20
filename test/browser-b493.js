/* Optional, needs Playwright + Chromium: node test/browser-b493.js
   b493 (Gita, 20 Dec 2026): Advanced › Not Arrived Yet. */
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
c({ action: 'adjustStockBulk', location: WH, items: [{ bookId: books[0].id, delta: 500 }, { bookId: books[1].id, delta: 1234567 }], override: true,
    movePrefix: 'Mhcpub1', note: 'From Publisher - Harper Collins — a long note to check that nothing spills out of the drop-down' });
const SAVED = [], SETS = [];
const SHOT = process.env.SHOT || '/tmp';
const PRACTICE = process.env.LIVE ? '' : '?practice';
const steps = async ({page, vp, t, over, SHOT, WH, R}) => {
  const T = vp.tag + (PRACTICE ? ' practice' : ' live') + ': ';
  const item = await page.evaluate(()=>!!document.querySelector('[data-act="notarrived"]'));
  t.push([T+'Advanced › Not Arrived Yet ' + (PRACTICE ? 'shown' : 'not shown on live'), PRACTICE ? item : !item]);
  t.push([T+'Subtract Stock still there', await page.evaluate(()=>!!document.querySelector('[data-act="substock"]'))]);
  await page.evaluate(() => subtractStockModal()); await page.waitForTimeout(600);
  const subOver = await over();
  t.push([T+'(for comparison) Subtract Stock with a 7-digit count: ' + (subOver.length ? 'spills too: ' + subOver.join(', ') : 'fits'), true]);
  await page.evaluate(() => closeModal());
  if(!PRACTICE) return;
  await page.evaluate(() => notArrivedModal()); await page.waitForTimeout(600);
  const pre = await page.evaluate(()=>({ title: document.querySelector('#modal h3')?.textContent || '', entry: !!document.querySelector('#naEntry') }));
  t.push([T+'window opens with the entry list (' + JSON.stringify(pre) + ')', /Not Arrived Yet/.test(pre.title) && pre.entry]);
  await page.click('#naEntry .pp-in'); await page.waitForTimeout(300);
  await page.screenshot({ path: SHOT + '/b493-list-' + vp.tag + '.png' });
  t.push([T+'entry list open: nothing spills (' + (await over()).join(', ') + ')', !(await over()).length]);
  const rows = await page.evaluate(()=>[...document.querySelectorAll('#naEntry .pp-row')].map(r=>r.textContent));
  t.push([T+'the Harper Collins entry is listed (' + rows.length + ')', rows.some(r=>/Harper Collins/.test(r) && /1234 ?567|1,234,567|1234567|copies/.test(r))]);
  await page.click('#naEntry .pp-row[data-v="Mhcpub1"]'); await page.waitForTimeout(300);
  const B0 = await page.evaluate(()=>document.querySelector('#naBody input[data-book]').dataset.book);
  await page.fill(`#naBody input[data-book="${B0}"]`, '501'); await page.waitForTimeout(200);
  const e1 = await page.evaluate(()=>({ err: document.querySelector('#modalErr').textContent, dis: document.querySelector('#naSave').disabled }));
  t.push([T+'more than the entry added is refused (' + e1.err + ')', e1.dis && /At most (500|450)/.test(e1.err)]);
  await page.fill(`#naBody input[data-book="${B0}"]`, '50'); await page.waitForTimeout(200);
  await page.selectOption('#naCourier', 'shipping'); await page.waitForTimeout(200);
  await page.fill('#naBody input[data-k="receiver"]', 'Sashi');
  await page.fill('#naBody input[data-k="tracking"]', 'DTDC 123456789012');
  const next = await page.evaluate(B=>document.querySelector(`#naBody [data-next="${B}"]`).textContent, B0);
  t.push([T+'On shelf shows what stays (' + next + ')', Number(next) > 0]);
  await page.evaluate(()=>{ const b=document.querySelector('#modal .m-body'); b.scrollTop = 0; });
  await page.screenshot({ path: SHOT + '/b493-top-' + vp.tag + '.png' });
  await page.evaluate(()=>{ const b=document.querySelector('#modal .m-body'); b.scrollTop = 99999; });
  await page.screenshot({ path: SHOT + '/b493-bottom-' + vp.tag + '.png' });
  t.push([T+'filled window: nothing spills (' + (await over()).join(', ') + ')', !(await over()).length]);
  t.push([T+'Mark in transit is ready', !(await page.evaluate(()=>document.querySelector('#naSave').disabled))]);
  await page.click('#naSave'); await page.waitForTimeout(1200);
  const st = m.call({ action: 'getState', season: SA }).state;
  const sh = (st.shipments||[]).filter(x=>x.fromAdd==='Mhcpub1').pop();
  t.push([T+'a batch in transit to the same warehouse, tied to the entry', !!sh && sh.toLoc===WH && sh.manifest[B0]===50 && sh.origin==='Publisher - Harper Collins' && sh.mode==='shipping']);
  const lab = await page.evaluate(id=>shipLabel(STATE.shipments.find(x=>x.shipId===id)), sh && sh.shipId);
  t.push([T+'Books in transit names it from Harper Collins (' + lab + ')', /^Publisher - Harper Collins → /.test(lab)]);
  await page.evaluate(() => shipmentsModal()); await page.waitForTimeout(600);
  await page.screenshot({ path: SHOT + '/b493-transit-' + vp.tag + '.png' });
  t.push([T+'Books in transit window: nothing spills (' + (await over()).join(', ') + ')', !(await over()).length]);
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
