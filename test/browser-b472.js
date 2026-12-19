/* Optional, needs Playwright + Chromium: node test/browser-b472.js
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
const WHO = { role: 'admin' }, EXTRA = [], DIR = [];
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
        if (p.action === 'supportList') return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ ok: true, result: { forMe: [{ id: 'sup:s1', status: 'open', by: 'Elena', subject: 'Two books missing from the Delhi box', at: Date.now(), byPhone: '+39 333 444 5555', byEmail: 'elena@example.com', lines: ['About: A shipment'], chat: EXTRA[1].chat }, { id: 'sup:s0', status: 'solved', by: 'Madhava', subject: 'Receipt printer prints blank pages', at: Date.now() - 864e5, chat: [] }], mine: [{ id: 'sup:m1', status: 'open', to: 'Rasika', subject: 'Italy shipping cost missing', at: Date.now(), chat: [] }, { id: 'sup:m2', status: 'open', to: 'Rocco', subject: 'Asked and then delegated', delegated: true, at: Date.now(), chat: [] }], passed: [{ id: 'sup:d1', status: 'open', by: 'Elena', to: 'Rasika', subject: 'Card machine broken', at: Date.now(), chat: [] }, { id: 'sup:d2', status: 'solved', by: 'Elena', to: 'Rocco', subject: 'Old one now solved', at: Date.now() - 9e5, answeredAt: Date.now(), chat: [] }] } }) });
        if (p.action === 'receiptMail') { posted.push(p); return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ ok: true, result: { to: p.to } }) }); }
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
    await page.goto('http://app.test/index.html?practice'); await page.waitForTimeout(2500);
    await page.evaluate(() => { ME = { email: 'gita@example.com', name: 'Gita Govinda', prefs: {}, universal: true, grants: [] };
      CONFIG.GOOGLE_CLIENT_ID = CONFIG.GOOGLE_CLIENT_ID || 'test-client'; SESSION.set('test-session'); renderAll(); });
    await page.evaluate(() => goTo('event', 'ev_k')); await page.waitForTimeout(800);
    await page.evaluate(() => { SN.pinned = false; SN.open = false; renderAll(); }); await page.waitForTimeout(300);
    for (const lv of ['hq', 'season', 'region', 'event']) {
      if (lv === 'hq') await page.evaluate(() => switchSeason(HQ_ID));
      else { if (lv === 'season') await page.evaluate(SA => switchSeason(SA), SA); }
      if (lv === 'region') await page.evaluate(R => goTo('region', R), R);
      if (lv === 'event') await page.evaluate(() => goTo('event', 'ev_k'));
      if (lv === 'season') await page.evaluate(() => { CUR_LEVEL = 'season'; renderAll(); });
      await page.waitForTimeout(900);
      const xf = await page.evaluate(() => { const first = [...document.querySelectorAll('main section.panel')].find(x => !x.hidden && x.offsetParent && x.querySelector('h2'));
        const vis = [...document.querySelectorAll('[data-act="xfer"]')].filter(b => b.offsetParent && !b.closest('#sideNav'));
        const menu = [...document.querySelectorAll('#sideNav [data-act="xfer"]')].length;
        const b = document.getElementById('xfFirst'), r = b && b.getBoundingClientRect(), h = b && b.closest('h2').getBoundingClientRect();
        return { inFirst: !!(b && first && first.contains(b)), shown: vis.length, menu, first: first && first.querySelector('h2').textContent.trim().slice(0, 30), fits: !!(r && r.right <= h.right + 1 && r.right <= innerWidth) }; });
      t.push([vp.tag + ' ' + lv + ': one Transfer Stock, in the first section, not in the menu (' + JSON.stringify(xf) + ')', xf.inFirst && xf.shown === 1 && !xf.menu && xf.fits]);
      await page.screenshot({ path: SHOT + '/b472-' + lv + '-' + vp.tag + '.png' });
    }
    // ---- Delhi Warehouse in search ----
    const gs = await page.evaluate(() => gsResults('delhi').places.map(x => x.name));
    t.push([vp.tag + ': searching "delhi" finds Delhi Warehouse (Global) (' + gs.join(', ') + ')', gs.includes('Delhi Warehouse (Global)')]);
    // ---- SOS in the folded menu: same column as the other icons ----
    if (vp.width >= 900) {
      await page.evaluate(() => { SN.pinned = false; SN.open = false; snShow && snShow(false); }); await page.waitForTimeout(300);
      const ic = await page.evaluate(() => [...document.querySelectorAll('#sideNav .sn-solo .sn-item .sn-ic, #sideNav .sn-helpreq .sn-ic')].filter(x => x.offsetParent).map(x => Math.round(x.getBoundingClientRect().left + x.getBoundingClientRect().width / 2)));
      const sos = await page.evaluate(() => { const x = document.querySelector('#sideNav .sn-helpreq .sn-ic'); if (!x) return null; const r = x.getBoundingClientRect(); return Math.round(r.left + r.width / 2); });
      t.push([vp.tag + ': folded menu: 🆘 sits in the icon column (' + sos + ' vs ' + ic.join(',') + ')', sos !== null && ic.every(c => Math.abs(c - sos) <= 2)]);
      await page.screenshot({ path: SHOT + '/b472-sos-' + vp.tag + '.png', clip: { x: 0, y: 0, width: 120, height: 900 } });
    }
    // ---- Permissions: role titles, wider ----
    await page.evaluate(() => permissionsModal()); await page.waitForTimeout(800);
    // b475 (Gita): Permissions = choose one role (grouped, searchable) and edit only that one.
    await page.focus('#pmRoleC .pp-in'); await page.waitForTimeout(300);
    const pm = await page.evaluate(() => ({ th: [...document.querySelectorAll('#pmRoleC .pp-row')].map(x => x.textContent.trim()).filter(Boolean),
      cols: document.querySelectorAll('#modal .pm-one thead th').length, w: document.querySelector('#modal').getBoundingClientRect().width }));
    t.push([vp.tag + ': Permissions role list has titles incl. Regional Inventory Lead and Logistics, grouped (' + pm.th.slice(0, 16).join(' | ') + ')', pm.th.includes('Regional Inventory Lead') && pm.th.includes('Logistics') && pm.th.includes('Sales') && !pm.th.includes('RI')]);
    t.push([vp.tag + ': Permissions shows one role at a time (' + pm.cols + ' columns, ' + Math.round(pm.w) + 'px)', pm.cols === 2 && pm.w <= 780]);
    const pmo = await page.evaluate(() => { const m = document.querySelector('#modal').getBoundingClientRect(), nav = document.querySelector('#sideNav');
      const sel = [...document.querySelectorAll('#modal .pm-level td .pp-in, #modal .pm-level td select')].filter(x => x.offsetParent).some(x => x.scrollWidth > x.clientWidth + 1);
      return { left: Math.round(m.left), right: Math.round(m.right), navR: nav && getComputedStyle(nav).display !== 'none' && innerWidth >= 900 ? Math.round(nav.getBoundingClientRect().right) : 0, clip: sel }; });
    t.push([vp.tag + ': Permissions window clear of the menu and on screen, choices not cut off (' + JSON.stringify(pmo) + ')', pmo.left >= pmo.navR && pmo.right <= vp.width && !pmo.clip]);
    await page.screenshot({ path: SHOT + '/b472-perms-' + vp.tag + '.png' });
    await page.evaluate(() => closeModal());
    // ---- Packing scheme ----
    const pk = await page.evaluate(() => { const r = boxSuggest({ sr_en: 30, adv_en: 50 }); return { t: boxTotals(r), n: boxNumbered(r).slice(-1)[0].to, rows: r }; });
    t.push([vp.tag + ': suggested packing: 30 Big Books + 50 Adventures → 5 boxes, every book packed (' + JSON.stringify(pk.t) + ', ' + pk.n + ')', pk.t.sr_en === 30 && pk.t.adv_en === 50 && pk.n === 5]);
    await page.evaluate(() => { openModal(`${mHead('Boxes test')}<div class="m-body"><div id="bxT"></div></div>`, true);
      window.__bxRows = []; boxEditor(document.querySelector('#bxT'), window.__bxRows, STATE.books.filter(b => !b.partnerId).slice(0, 12), () => {}, id => 100); });
    await page.waitForTimeout(200);
    const modes = await page.evaluate(() => [...document.querySelectorAll('#modal .bx-mode label')].map(l => l.textContent.trim()));
    t.push([vp.tag + ': Boxes offers both choices (' + modes.join(' | ') + ')', modes.join('|') === 'I have my own packing scheme|Please suggest a packing scheme']);
    await page.click('#modal input[name="bxMode"][value="suggest"]'); await page.waitForTimeout(200);
    await page.fill('#modal .bx-sq[data-b="sr_en"]', '25'); await page.fill('#modal .bx-sq[data-b="adv_en"]', '45'); await page.waitForTimeout(200);
    const sug = await page.evaluate(() => ({ t: boxTotals(window.__bxRows), labels: [...document.querySelectorAll('#modal .bx-lab')].map(x => x.textContent) }));
    t.push([vp.tag + ': typing the numbers makes the scheme (' + sug.labels.join(' / ') + ')', sug.t.sr_en === 25 && sug.t.adv_en === 45 && sug.labels.length >= 3]);
    t.push([vp.tag + ': the packing scheme fits (' + await over() + ')', !(await over()).length]);
    await page.screenshot({ path: SHOT + '/b472-boxes-' + vp.tag + '.png' });
    await page.click('#modal input[name="bxMode"][value="own"]'); await page.waitForTimeout(200);
    t.push([vp.tag + ': switching to own scheme keeps the suggested boxes to edit', await page.evaluate(() => document.querySelectorAll('#modal .bx-row').length >= 3)]);
    await page.evaluate(() => closeModal());
    // ---- You sent stock to RECEIVER ----
    await page.evaluate(() => { STATE.shipments = (STATE.shipments || []).concat([
      { shipId: 'shX', status: 'IN_TRANSIT', toRegion: STATE.regions[0].regionId, toLoc: 'ev_k', receiver: 'Madhava', sentById: 'gita@example.com', manifest: { sr_en: 6 }, createdAt: new Date().toISOString() },
      { shipId: 'shY', status: 'ARRIVED', toRegion: STATE.regions[0].regionId, toLoc: 'ev_k', receiver: 'Lalita', sentById: 'gita@example.com', manifest: { sr_en: 2 }, createdAt: new Date().toISOString(), arrivedAt: new Date().toISOString() }]); NOTES.rqTab = 'active'; });
    const act = await page.evaluate(() => reqTabsHTML([], new Set(), 'req'));
    t.push([vp.tag + ': Active has "You sent stock to Madhava."', /You sent stock to Madhava\./.test(act) && !/Lalita/.test(act)]);
    const res = await page.evaluate(() => { NOTES.rqTab = 'resolved'; return reqTabsHTML([], new Set(), 'req'); });
    t.push([vp.tag + ': Resolved has the one received ("You sent stock to Lalita." · Received)', /You sent stock to Lalita\./.test(res) && /Received/.test(res) && !/Madhava/.test(res)]);
    await page.evaluate(() => { NOTES.rqTab = 'active'; STATE.shipments = STATE.shipments.filter(x => !/^sh[XY]$/.test(x.shipId)); });
    t.push([vp.tag + ': no page errors (' + errors.join(' | ') + ')', !errors.length]);
    await page.close();
  }
  await browser.close();
  let bad = 0;
  t.forEach(([n, ok]) => { if (!ok) bad++; console.log((ok ? '  ok  ' : '  FAIL ') + n); });
  console.log(bad ? 'browser-b472: ' + bad + ' FAILED' : 'browser-b472: all ' + t.length + ' passed');
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
