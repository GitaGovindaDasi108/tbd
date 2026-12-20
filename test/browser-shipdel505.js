/* Optional, needs Playwright + Chromium: node test/browser-shipdel505.js
   b505: delegating the "You sent stock to …" item (keep it too, or not). Built on browser-b472's page set-up.
   b470 (Gita, 19 Dec): receipts on a computer have Print and Email (sent by the app), no HSN; Reconcile is only the
   place clicked, and a plain seller sees the money then Notes and finish. */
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
c({ action: 'adjustStockBulk', location: WH, items: [{ bookId: books[0].id, delta: 10 }], override: true });
c({ action: 'adjustStockBulk', location: 'ev_k', items: [{ bookId: books[0].id, delta: 5 }], override: true });
c({ action: 'sell', saleId: 'so1', location: 'ev_k', bookId: books[0].id, name: 'Radha', phone: '+48 1', email: 'radha@example.com', legs: [{ type: 'Cash', cur: 'PLN', amt: 30 }], override: true });
const WHO = { role: 'admin' }, EXTRA = [], DIR = [{ email: 'rocco@example.com', name: 'Rocco' }, { email: 'gita@example.com', name: 'Gita Govinda' }];
const SHOT = process.env.SHOT || '/tmp';
(async () => {
  const browser = await chromium.launch();
  const t = [];
  const posted = [];
  for (const vp of [{ width: 1150, height: 900, tag: '1150' }, { width: 390, height: 844, tag: '390' }]) {
    const page = await browser.newPage({ viewport: { width: vp.width, height: vp.height } });
    const errors = [];
    page.on('pageerror', e => errors.push(e.message + ' @ ' + String(e.stack||'').split('\n').slice(1,3).join(' ')));
    await page.route('**/*', async route => {
      const url = route.request().url();
      if (url.includes('script.google.com')) {
        let p = {}; try { p = JSON.parse(route.request().postData() || '{}'); } catch (e) {}
        if (p.action === 'notices') { m.ev('sheetMemoClear_()'); return route.fulfill({ status: 200, contentType: 'application/json',
          body: JSON.stringify({ ok: true, result: { items: EXTRA.concat(m.ev('noticesFor_(' + JSON.stringify(WHO) + ', "U", "")')), mail: '', mine: [], lowOff: [{ id: books[1].id, name: books[1].name, qty: 90, level: 'crit' }] } }) }); }
        if (p.action === 'expOptions') return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ ok: true, result: { location: R, defaultCur: 'PLN', curs: ['PLN', 'EUR', 'USD'], spendCurs: ['PLN', 'EUR', 'USD'],
          methods: [{ name: 'Bank transfer', fields: [{ k: 'iban', label: 'IBAN', req: false }] }], categories: ['Shipping', 'Other'], payTypes: ['Cash', 'Card'], people: [], partners: [], fin: true, me: { email: 'gita@example.com', name: 'Gita Govinda' },
          places: [{ id: R, name: 'Poland', label: 'Poland · Europe Tour', kind: 'region' }], drOff: !!global.DROFF } }) });
        if (p.action === 'permGet') { const pp = await import(ROOT + '/server/src/people.js');
          return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ ok: true, result: { caps: pp.PERM_CAPS, roles: pp.PERM_ROLES,
            names: Object.fromEntries(pp.PERM_ROLES.map(r => [r, pp.ROLES[r].name])), defaults: pp.permDefaults(), table: {}, people: {}, persons: [{ email: 'a@x.com', name: 'Asha', roles: ['RI'] }], practice: true } }) }); }
        if (p.action === 'expList') return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ ok: true, result: [] }) });
        if (p.action === 'peopleDir') return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ ok: true, result: DIR }) });
        if (p.action === 'supportInfo') { posted.push(p); return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ ok: true, result: {
          cats: [{ id: 'app', name: 'App problem or question', who: 'owner', people: [] }, { id: 'ship', name: 'A shipment', who: 'sender', people: [] }, { id: 'fin', name: 'Money, payments or reimbursements', who: 'finance', people: [] }],
          dir: DIR, suggest: p.cat === 'fin' ? [DIR[3]] : [DIR[2]], may: true } }) }); }
        if (p.action === 'supportList') return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ ok: true, result: { forMe: [{ id: 'sup:s1', status: 'open', by: 'Elena', subject: 'Two books missing from the Delhi box', at: Date.now(), byPhone: '+39 333 444 5555', byEmail: 'elena@example.com', lines: ['About: A shipment'], chat: [] }, { id: 'sup:s0', status: 'solved', by: 'Madhava', subject: 'Receipt printer prints blank pages', at: Date.now() - 864e5, chat: [] }], mine: [{ id: 'sup:m1', status: 'open', to: 'Rasika', subject: 'Italy shipping cost missing', at: Date.now(), chat: [] }, { id: 'sup:m2', status: 'open', to: 'Rocco', subject: 'Asked and then delegated', delegated: true, at: Date.now(), chat: [] }], passed: [{ id: 'sup:d1', status: 'open', by: 'Elena', to: 'Rasika', subject: 'Card machine broken', at: Date.now(), chat: [] }, { id: 'sup:d2', status: 'solved', by: 'Elena', to: 'Rocco', subject: 'Old one now solved', at: Date.now() - 9e5, answeredAt: Date.now(), chat: [] }] } }) });
        if (p.action === 'receiptMail') { posted.push(p); return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ ok: true, result: { to: p.to } }) }); }
        if (/^(supportRequest|supportSet|supportMsg|receiveShipment|supportCatsSet|instPay|shipDelegate)$/.test(p.action)) { posted.push(p); return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ ok: true, result: 'x' }) }); }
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
        if (p.action === 'getState' && global.RIL) { const out = m.call(p); Object.assign(out.state, global.RIL, { homeRegion: out.state.regions[0].regionId, lockedSeason: out.state.activeSeason });
          return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(out) }); }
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
    const overBell = () => page.evaluate(() => [...document.querySelectorAll('#ntBody, #ntBody *')]
      .filter(el => { const r = el.getBoundingClientRect(); if (!r.width) return false;
        return r.right > innerWidth + 1 || r.left < -1 || (el.scrollWidth > el.clientWidth + 1 && !/auto|scroll/.test(getComputedStyle(el).overflowX) && !/^(INPUT|SELECT|TEXTAREA)$/.test(el.tagName)); })
      .map(el => (el.id || el.tagName + '.' + String(el.className)).slice(0, 40)).slice(0, 6));
    page.on('dialog', d => d.accept());
    await page.goto('http://app.test/index.html?practice'); await page.waitForTimeout(2500);
    await page.evaluate(() => { ME = { email: 'gita@example.com', name: 'Gita Govinda', prefs: {}, universal: true, grants: [] };
      CONFIG.GOOGLE_CLIENT_ID = CONFIG.GOOGLE_CLIENT_ID || 'test-client'; SESSION.set('test-session'); renderAll(); });
    await page.evaluate(() => goTo('event', 'ev_k')); await page.waitForTimeout(800);
    const LONG = 'Vishal Prabhu of the Krakow Ratha-yatra Festival Book Distribution Team';
    // Gita sent books to Vishal; nobody has delegated it yet.
    await page.evaluate(L => { STATE.shipments = (STATE.shipments || []).concat([
      { shipId: 'shV', status: 'IN_TRANSIT', toRegion: STATE.regions[0].regionId, toLoc: 'ev_k', receiver: L, sentById: 'gita@example.com', sentBy: 'Gita Govinda', manifest: { sr_en: 5 }, createdAt: new Date().toISOString(), monitor: null }]);
      NOTES.rqTab = 'active'; }, LONG);
    await page.evaluate(() => document.querySelector('#bellBtn').click()); await page.waitForTimeout(900);
    const st1 = await page.evaluate(() => { const d = document.querySelector('#ntBody details[data-key="shipmon:shV"]'); if (d) d.open = true;
      return { has: !!d, btn: !!(d && d.querySelector('[data-act="shipdel"]')), text: d ? d.textContent.replace(/\s+/g, ' ') : '' }; });
    t.push([vp.tag + ': Active has "You sent stock to …" with Delegate (' + st1.text.slice(0, 90) + ')', st1.has && st1.btn && /You sent stock to Vishal/.test(st1.text) && /Sri Radha|× 5/.test(st1.text)]);
    t.push([vp.tag + ': the bell fits (' + await overBell() + ')', !(await overBell()).length]);
    await page.screenshot({ path: SHOT + '/b505-bell-' + vp.tag + '.png' });
    await page.evaluate(() => document.querySelector('#ntBody [data-act="shipdel"]').click()); await page.waitForTimeout(700);
    const dlg = await page.evaluate(() => { const o = document.querySelector('.sure-ov .modal'); return o ? o.textContent.replace(/\s+/g, ' ') : ''; });
    t.push([vp.tag + ': Delegate asks who, a note, and "Keep it in my Active too" (' + dlg.slice(0, 120) + ')', /Delegate to/.test(dlg) && /Keep it in my Active too/.test(dlg)]);
    t.push([vp.tag + ': the Delegate window fits (' + await over() + ')', !(await over()).length]);
    await page.screenshot({ path: SHOT + '/b505-delegate-' + vp.tag + '.png' });
    await page.evaluate(() => { const i = document.querySelector('.sure-ov [data-pso]'); i.value = 'Rocco'; document.querySelector('.sure-ov [data-pskeep]').checked = true; });
    await page.evaluate(() => document.querySelector('.sure-ov [data-ps="1"]').click()); await page.waitForTimeout(900);
    const sent = posted.filter(p => p.action === 'shipDelegate').slice(-1)[0] || {};
    t.push([vp.tag + ': sends shipDelegate to Rocco, keep ticked (' + JSON.stringify(sent).slice(0, 140) + ')', sent.shipId === 'shV' && sent.toPerson === 'rocco@example.com' && sent.keep === true]);
    await page.evaluate(() => document.querySelectorAll('.sure-ov').forEach(o => o.remove()));
    // Kept: both watch it. Gita still has it in Active, with "Also watching: Rocco".
    await page.evaluate(L => { let x = STATE.shipments.find(s => s.shipId === 'shV');
      if (!x) { x = { shipId: 'shV', status: 'IN_TRANSIT', toRegion: STATE.regions[0].regionId, toLoc: 'ev_k', receiver: L, sentById: 'gita@example.com', sentBy: 'Gita Govinda', manifest: { sr_en: 5 }, createdAt: new Date().toISOString() }; STATE.shipments.push(x); }   // the reload after the save comes from the stand-in server
      x.monitor = { ids: ['gita@example.com', 'rocco@example.com'], names: { 'gita@example.com': 'Gita Govinda', 'rocco@example.com': 'Rocco' }, passed: [], notes: [{ by: 'Gita Govinda', to: 'Rocco', toId: 'rocco@example.com', note: 'please follow up', keep: true }] }; NOTES.rqTab = 'active'; bellBodyDraw(); }, LONG);
    const st2 = await page.evaluate(() => reqTabsHTML([], new Set(), 'req'));
    t.push([vp.tag + ': kept: still in Gita\'s Active, "Also watching: Rocco"', /You sent stock to Vishal/.test(st2) && /Also watching: Rocco/.test(st2)]);
    // Rocco's own view: "Gita Govinda sent stock to …", Delegated by Gita with her note.
    const st3 = await page.evaluate(() => { const was = ME; ME = Object.assign({}, ME, { email: 'rocco@example.com', name: 'Rocco' }); NOTES.rqTab = 'active'; const h = reqTabsHTML([], new Set(), 'req'); ME = was; return h; });
    t.push([vp.tag + ': Rocco sees it in Active, who sent it and Gita\'s note', /Gita Govinda sent stock to Vishal/.test(st3) && /Delegated by Gita Govinda: “please follow up”/.test(st3) && /data-act="shipdel"/.test(st3)]);
    // Not kept: under Gita's Delegated, "Delegated to Rocco"; not in Active.
    await page.evaluate(() => { const x = STATE.shipments.find(s => s.shipId === 'shV'); x.monitor.ids = ['rocco@example.com']; x.monitor.passed = ['gita@example.com']; });
    const st4 = await page.evaluate(() => { NOTES.rqTab = 'active'; const a = reqTabsHTML([], new Set(), 'req'); NOTES.rqTab = 'delegated'; const d = reqTabsHTML([], new Set(), 'req'); NOTES.rqTab = 'active'; return { a, d }; });
    t.push([vp.tag + ': not kept: off Gita\'s Active, under Delegated "Delegated to Rocco"', !/Vishal/.test(st4.a) && /You sent stock to Vishal/.test(st4.d) && /Delegated to Rocco/.test(st4.d)]);
    await page.evaluate(() => { NOTES.rqTab = 'delegated'; bellBodyDraw(); }); await page.waitForTimeout(300);
    t.push([vp.tag + ': the Delegated tab fits (' + await overBell() + ')', !(await overBell()).length]);
    await page.screenshot({ path: SHOT + '/b505-delegated-' + vp.tag + '.png' });
    // Received: Resolved for both.
    const st5 = await page.evaluate(() => { const x = STATE.shipments.find(s => s.shipId === 'shV'); x.status = 'ARRIVED'; x.arrivedAt = new Date().toISOString(); NOTES.rqTab = 'resolved'; const h = reqTabsHTML([], new Set(), 'req'); NOTES.rqTab = 'active'; return h; });
    t.push([vp.tag + ': once received it is Resolved', /You sent stock to Vishal/.test(st5) && /Received/.test(st5)]);
    t.push([vp.tag + ': no page errors (' + errors.join(' | ') + ')', !errors.length]);
    await page.close();
  }
  await browser.close();
  let bad = 0;
  t.forEach(([n, ok]) => { if (!ok) bad++; console.log((ok ? '  ok  ' : '  FAIL ') + n); });
  console.log(bad ? 'browser-shipdel505: ' + bad + ' FAILED' : 'browser-shipdel505: all ' + t.length + ' passed');
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
