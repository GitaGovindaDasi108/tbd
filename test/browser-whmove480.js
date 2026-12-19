/* Optional, needs Playwright + Chromium: node test/browser-swadd480.js
   b480 (Gita, 19 Dec 14:42 IST): "Let me add a sub-warehouse directly from add stock".
   b470 (Gita, 19 Dec): receipts on a computer have Print and Email (sent by the app), no HSN; Reconcile is only the
   place clicked, and a plain seller sees the money then Notes and finish. */
const { chromium } = (()=>{ try{ return require('playwright'); }catch(e){ return require(require('child_process').execSync('npm root -g').toString().trim()+'/playwright'); } })();
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..');
const m = require(ROOT + '/test/mini.js');
m.init();
global.Utilities.getUuid = () => Math.random().toString(36).slice(2, 10) + Math.random().toString(36).slice(2, 10) + '-0000-0000';
const st = m.call({ action: 'getState' }).state, SA = st.activeSeason;
const c = (p, sn) => { const r = m.call(Object.assign({ season: sn || SA, by: 'Gita' }, p)); if (!r.ok) throw new Error(p.action + ': ' + r.error); return r; };
const R = st.regions[0].regionId, WH = st.regions[0].whLoc;
const books = st.books.filter(b => !b.partnerId);
c({ action: 'createEvent', eventId: 'ev_k', name: 'Krakow Ratha-yatra Festival in the Main Market Square', regionId: R });
c({ action: 'adjustStockBulk', location: WH, items: [{ bookId: books[0].id, delta: 10 }], override: true });
c({ action: 'adjustStockBulk', location: 'ev_k', items: [{ bookId: books[0].id, delta: 5 }], override: true });
c({ action: 'sell', saleId: 'so1', location: 'ev_k', bookId: books[0].id, name: 'Radha', phone: '+48 1', email: 'radha@example.com', legs: [{ type: 'Cash', cur: 'PLN', amt: 30 }], override: true });
const S2 = c({ action: 'saveSeason', name: 'India 27' }).result; const SID = (S2 && (S2.seasonId || S2)) || '';
c({ action: 'createRegion', regionId: 'rg_dl', whLoc: 'wh_dl', name: 'Delhi', currencies: 'INR,USD' }, SID);
c({ action: 'createEvent', eventId: 'ev_d', name: 'Delhi Sunday', regionId: 'rg_dl' }, SID);
c({ action: 'createEvent', eventId: 'ev_old', name: 'Wroclaw Old Market', regionId: R }, 'x');
c({ action: 'closeLocation', kind: 'event', id: 'ev_old', counts: {} }, 'x');
const SA2 = m.call({ action: 'getState', season: SID }).state.seasons.map(x => x.seasonId).find(id => id !== SID && id !== 'HQ' && m.call({ action: 'getState', season: id }).state.sales.length);
m.ev('setMeta_("activeSeason", ' + JSON.stringify(SA2) + '); cacheClear_(); markDirtyAll_()');
const WHO = { role: 'admin' }, EXTRA = [], DIR = [];
const SHOT = process.env.SHOT || '/tmp';
(async () => {
  const browser = await chromium.launch();
c({ action: 'sell', saleId: 'po1', location: 'ev_k', bookId: books[1].id, isPreorder: true, legs: [{ type: 'Cash', cur: 'PLN', amt: 30 }], name: 'Govinda', phone: '+48 2', override: true });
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
        if (p.action === 'supportList') return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ ok: true, result: { forMe: [{ id: 'sup:s1', status: 'open', by: 'Elena', subject: 'Two books missing from the Delhi box', at: Date.now(), byPhone: '+39 333 444 5555', byEmail: 'elena@example.com', lines: ['About: A shipment'], chat: EXTRA[1].chat }, { id: 'sup:s0', status: 'solved', by: 'Madhava', subject: 'Receipt printer prints blank pages', at: Date.now() - 864e5, chat: [] }], mine: [{ id: 'sup:m1', status: 'open', to: 'Rasika', subject: 'Italy shipping cost missing', at: Date.now(), chat: [] }, { id: 'sup:m2', status: 'open', to: 'Rocco', subject: 'Asked and then delegated', delegated: true, at: Date.now(), chat: [] }], passed: [{ id: 'sup:d1', status: 'open', by: 'Elena', to: 'Rasika', subject: 'Card machine broken', at: Date.now(), chat: [] }, { id: 'sup:d2', status: 'solved', by: 'Elena', to: 'Rocco', subject: 'Old one now solved', at: Date.now() - 9e5, answeredAt: Date.now(), chat: [] }] } }) });
        if (p.action === 'receiptMail') { posted.push(p); return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ ok: true, result: { to: p.to } }) }); }
        if (/^(supportRequest|supportSet|supportMsg|receiveShipment|supportCatsSet|instPay)$/.test(p.action)) { posted.push(p); return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ ok: true, result: 'x' }) }); }
        posted.push(p);
        const PEOPLE = [{ email: 'rocco@example.com', name: 'Rocco', role: 'Regional Lead', level: 1, toRegion: R },
          { email: 'isha@example.com', name: 'Isha Devi Dasi of the Inventory Team', role: 'Inventory', level: 1, toRegion: R },
          { email: 'gita@example.com', name: 'Gita Govinda', role: 'Universal', level: 3, toRegion: 'rg_hq' }, { email: 'madhu@example.com', name: 'Madhu Krishna', role: 'Logistics', level: 3, toRegion: 'rg_hq' }];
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
    page.on('dialog', d => d.accept());
    await page.goto('http://app.test/index.html'); await page.waitForTimeout(2500);
    await page.evaluate(() => { ME = { email: 'gita@example.com', name: 'Gita Govinda', prefs: {}, universal: true, grants: [] };
      CONFIG.GOOGLE_CLIENT_ID = CONFIG.GOOGLE_CLIENT_ID || 'test-client'; SESSION.set('test-session'); renderAll(); });
    await page.evaluate(() => goTo('event', 'ev_k')); await page.waitForTimeout(800);
    await page.evaluate(() => { SN.pinned = false; SN.open = false; renderAll(); }); await page.waitForTimeout(300);
    await page.evaluate(() => whMoveAnyModal()); await page.waitForTimeout(900);
    await page.click('#wmToC .pp-in'); await page.waitForTimeout(300);
    const rows = await page.evaluate(() => [...document.querySelectorAll('#wmToC .pp-row')].map(r => r.textContent.trim()));
    t.push([vp.tag + ': destinations list Global Level, the other season and closed events (' + rows.slice(0, 12).join(' | ') + ')',
      rows.some(x => /Delhi Warehouse \(Global\)/.test(x)) && rows.some(x => /Delhi Sunday/.test(x)) && rows.some(x => /Wroclaw Old Market ✓/.test(x)) && rows.some(x => /India 27/.test(x))]);
    t.push([vp.tag + ': nothing spills with the list open (' + (await over()).join(', ') + ')', !(await over()).length]);
    await page.screenshot({ path: SHOT + '/b480-whmove-' + vp.tag + '.png' });
    if (vp.tag === '390') {
      const row = await page.$('#wmToC .pp-row:has-text("Delhi Sunday")');
      if (row) await row.click(); await page.waitForTimeout(300);
      await page.click('#ppSave'); await page.waitForTimeout(1500);
      const where = m.call({ action: 'getState', season: SID }).state.sales.find(s => s.saleId === 'so1');
      t.push([vp.tag + ': the sale moved to Delhi Sunday in India 27 (' + (where ? where.location : 'not there') + ' ' + await page.evaluate(() => ($('#modalErr')||{}).textContent || '') + ')', !!where && where.location === 'ev_d']);
    }
    t.push([vp.tag + ': no page errors (' + errors.join(' | ') + ')', !errors.length]);
    await page.close();
  }
  await browser.close();
  let bad = 0;
  t.forEach(([n, ok]) => { if (!ok) bad++; console.log((ok ? '  ok  ' : '  FAIL ') + n); });
  console.log(bad ? 'browser-whmove480: ' + bad + ' FAILED' : 'browser-whmove480: all ' + t.length + ' passed');
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
