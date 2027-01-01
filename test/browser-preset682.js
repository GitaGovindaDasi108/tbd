/* Optional, needs Playwright + Chromium: node test/browser-preset682.js   (SHOT=dir for pictures, LIVE=1 for the live app)
   b682 (Gita, 29 Dec 2026): a region's Pre-Settings, pressed through on phones and desktop. Live since b691. */
const { chromium } = (()=>{ try{ return require('playwright'); }catch(e){ return require(require('child_process').execSync('npm root -g').toString().trim()+'/playwright'); } })();
const fs = require('fs'), path = require('path'), ROOT = path.join(__dirname, '..');
const m = require(ROOT + '/test/mini.js'); m.init(); m.ev('setXferPre_(true)');
global.Utilities.getUuid = () => Math.random().toString(36).slice(2, 10) + Math.random().toString(36).slice(2, 10) + '-0000-0000';
const LIVE = !!process.env.LIVE, SHOT = process.env.SHOT || '';
const st = m.call({ action: 'getState' }).state, SA = st.activeSeason;
const c = p => { const r = m.call(Object.assign({ season: SA, by: 'Gita' }, p)); if (!r.ok) throw new Error(p.action + ': ' + r.error); return r; };
const R = st.regions[0].regionId, WH = st.regions[0].whLoc, books = st.books.filter(b => !b.partnerId), B = books[0].id;
c({ action: 'createEvent', eventId: 'ev_a', name: 'Krakow Ratha-yatra', regionId: R });
c({ action: 'createEvent', eventId: 'ev_b', name: 'Warsaw Janmastami', regionId: R });
c({ action: 'createEvent', eventId: 'ev_n', name: 'Own Settings', regionId: R, pre: 'no' });
c({ action: 'adjustStockBulk', location: WH, items: books.slice(0, 5).map(b => ({ bookId: b.id, delta: 500 })), override: true });
c({ action: 'transferMulti', moves: [{ from: WH, to: 'ev_a', bookId: B, qty: 50 }], movePrefix: 'M0' });
[['', 'Uddhava Prabhu'], ['cash', 'Vidura Prabhu'], ['digital', 'Akrura Prabhu']].forEach(([part, name], i) => c({ action: 'reconOwner', location: WH, part, email: 'team' + i + '@example.com', name, id: 'ro' + i }));
const S = () => m.call({ action: 'getState', season: SA }).state;
const SIZES = [['iPhone', 390, 664], ['iPhone SE', 320, 568], ['Android', 412, 780], ['desktop', 1300, 900]].filter(s => !process.env.ONLY || String(s[1]) === process.env.ONLY);
let bad = 0; const ck = (n, ok, more) => { if (!ok) bad++; console.log((ok ? '  ok  ' : '  FAIL ') + n + (ok || more === undefined ? '' : ' ' + JSON.stringify(more).slice(0, 700))); };
(async () => {
  const browser = await chromium.launch();
  for (const [tag, width, height] of SIZES) {
    c({ action: 'setTransferPre', regionId: R, pre: {} });
    const page = await browser.newPage({ viewport: { width, height }, hasTouch: width < 900, deviceScaleFactor: SHOT ? 2 : 1 });
    await page.addInitScript(require('./rcall.js'));
    const errors = []; page.on('pageerror', e => errors.push(e.message)); page.on('dialog', d => d.accept());
    await page.route('**/*', async route => {
      const url = route.request().url(), J = b => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(b) });
      if (url.includes('script.google.com')) { let q = {}; try { q = JSON.parse(route.request().postData() || '{}'); } catch (e) {}
        if (/^(notices|expOptions|expList|peopleDir|supportInfo|supportList|stockReqPeople|stockReqPlaces|pushKey|pushSub|permGet|setMyPref|placeMeta)$/.test(q.action)) return J({ ok: true, result: q.action === 'notices' ? { items: [], mine: [] } : [] });
        return J(m.call(q)); }
      if (url.startsWith('http://app.test/')) { const rel = new URL(url).pathname.replace(/^\/+/, '') || 'index.html';
        if (rel === 'config.js') return route.fulfill({ status: 200, contentType: 'text/javascript', body: fs.readFileSync(path.join(__dirname, 'config.test.js'), 'utf8').replace('CLASSIC_ADMIN: true', 'CLASSIC_ADMIN: false, PRACTICE_URL: "https://script.google.com/macros/s/TEST/exec"') });
        const f = path.join(ROOT, rel); if (fs.existsSync(f) && fs.statSync(f).isFile()) return route.fulfill({ status: 200, body: fs.readFileSync(f), contentType: f.endsWith('.js') ? 'text/javascript' : f.endsWith('.html') ? 'text/html' : undefined });
        return route.fulfill({ status: 404, body: '' }); }
      return route.fulfill({ status: 204, body: '' }); });
    await page.goto('http://app.test/index.html' + (LIVE ? '' : '?practice')); await page.waitForTimeout(1800);
    const go = async (k, id) => { await page.evaluate(([k, id]) => { closeModal(); goTo(k, id); }, [k, id]); await page.waitForTimeout(500); };
    await page.evaluate(() => { ME = { email: 'gita@example.com', name: 'Gita Govinda', prefs: {}, universal: true, grants: [], seesPeople: true, dev: true };
      CONFIG.GOOGLE_CLIENT_ID = CONFIG.GOOGLE_CLIENT_ID || 'test-client'; SESSION.set('test-session'); renderAll(); });
    await go('region', R);
    const T = tag + ': ', shot = n => SHOT ? page.screenshot({ path: `${SHOT}/${n}-${width}.png` }) : null;
    const text = () => page.evaluate(() => document.querySelector('#modal').innerText), head = () => page.evaluate(() => (document.querySelector('#modal .h3-pg') || {}).textContent || '');
    const fits = async n => { const r = await page.evaluate(() => { const M = document.querySelector('#modal'), b = M.querySelector('.m-foot .btn-primary, .m-foot .btn-plum'), q = b.getBoundingClientRect(), f = document.elementFromPoint(q.left + q.width / 2, q.top + q.height / 2);
        const wide = [...M.querySelectorAll('*')].filter(e => { const z = e.getBoundingClientRect(); return z.width && (z.right > innerWidth + 1 || z.left < -1); }).map(e => e.className || e.tagName);
        return { over: M.scrollWidth > M.clientWidth + 1 || M.querySelector('.m-body').scrollWidth > M.querySelector('.m-body').clientWidth + 1, wide: wide.slice(0, 4), btn: q.bottom <= innerHeight && (b.disabled || f === b || b.contains(f)) }; });
      ck(T + n + ': nothing overflows, the button is in sight', !r.over && !r.wide.length && r.btn, r); };
    const menu = await page.evaluate(() => [...document.querySelectorAll('#sideNav .sn-t')].map(e => e.textContent).filter(x => /Pre-Settings|Reconcile Settings/.test(x)));
    ck(T + 'one place in the menu', menu.join() === 'Pre-Settings', menu);
    // Set them.
    await page.evaluate(() => document.querySelector('[data-act="reconset"]').click()); await page.waitForTimeout(500);
    ck(T + 'the window has the transfer details and the team', /Pre-Settings/.test(await text()) && /Reconciliation Team/i.test(await text()) && /In charge of reconciling/.test(await text()), await text());
    await fits('Pre-Settings'); await shot('presettings-empty');
    await page.evaluate(() => { document.querySelector('[data-xph="travel"]').click(); const v = (k, x) => { const i = document.querySelector(`#modal [data-k="${k}"]`); i.value = x; i.dispatchEvent(new Event('input', { bubbles: true })); };
      v('carrier', 'Narada Muni'); v('phone', '+91 9999900000'); v('receiver', 'Uddhava Prabhu'); v('receiverPhone', '+91 8888800000'); });
    await shot('presettings'); await page.evaluate(() => { document.querySelector('#modal .m-body').scrollTop = 9999; }); await shot('presettings-end');
    await page.click('#xpSave'); await page.waitForTimeout(700);
    const pre = (S().regions.find(r => r.regionId === R) || {}).xferPre || {}; ck(T + 'saved', pre.carrier === 'Narada Muni' && pre.receiver === 'Uddhava Prabhu' && pre.how === 'travel' && pre.wh === WH && /99999/.test(pre.phone), pre);
    await page.evaluate(() => document.querySelector('[data-act="reconset"]').click()); await page.waitForTimeout(400);
    ck(T + 'opened again, filled in as saved', await page.evaluate(() => document.querySelector('#modal [data-k="receiver"]').value === 'Uddhava Prabhu' && /88888/.test(document.querySelector('#modal [data-k="receiverPhone"]').value)));
    await page.evaluate(() => closeModal());
    // Warehouse to event: straight to Check and Confirm.
    const start = async (to, from) => { await page.evaluate(([to, from]) => transferStockModal(from ? { fromLoc: from, toLoc: to } : undefined), [to, from]); await page.waitForTimeout(400);
      if (!from) { ck(T + 'Transfer opens with the warehouse filled in', await page.evaluate(() => !!document.querySelector('#xfFrom .pp-in').value));
        await page.evaluate(() => { const i = document.querySelector('#xfTo .pp-in'); i.focus(); }); await page.waitForTimeout(200);
        await page.evaluate(to => { const r = document.querySelector(`#xfTo [data-loc="${to}"]`); ['mousedown', 'click'].forEach(k => r.dispatchEvent(new MouseEvent(k, { bubbles: true, cancelable: true }))); }, to); await page.waitForTimeout(400); } };
    const fill = async (loc, n) => { await page.fill(`#xfBody .xf-in[data-src="${loc}"][data-book="${B}"]`, String(n)); await page.waitForTimeout(100); };
    await start('ev_a'); ck(T + 'Books Need to Travel is ticked', await page.evaluate(() => document.querySelector('#xfBody [data-xft="travel"]').checked)); ck(T + 'two pages in all', await head() === 'Page 1 of 2', await head());
    await fits('Transfer'); await fill(WH, 3); const n0 = S().shipments.length; await page.click('#xfGo'); await page.waitForTimeout(500);
    let tx = await text(); ck(T + 'straight to Check and Confirm, names and numbers shown', /Check and Confirm/i.test(tx) && /Narada Muni · \+91 9999900000/.test(tx) && /Received by Uddhava Prabhu · \+91 8888800000/.test(tx) && await head() === 'Page 2 of 2', [await head(), tx]);
    await fits('Check and Confirm'); await shot('confirm');
    await page.click('#frBack'); await page.waitForTimeout(300); ck(T + 'Back goes to the books, still typed', await page.evaluate(B => !document.querySelector('#xfStep2').innerHTML && document.querySelector(`#xfBody .xf-in[data-book="${B}"]`).value === '3', B));
    await page.click('#xfGo'); await page.waitForTimeout(400); await page.click('[data-fredit="send"]'); await page.waitForTimeout(300);
    ck(T + 'Edit opens the couriers page, filled in', await page.evaluate(() => document.querySelector('#xfStep2 [data-k="carrier"]').value === 'Narada Muni' && document.querySelector('#xfStep2 [data-k="receiver"]').value === 'Uddhava Prabhu') && await head() === 'Page 2 of 3', await head());
    await fits('Couriers after Edit'); await shot('edit');
    await page.evaluate(() => { const v = (k, x) => { const i = document.querySelector(`#xfStep2 [data-k="${k}"]`); i.value = x; i.dispatchEvent(new Event('input', { bubbles: true })); }; v('carrier', 'Garuda'); v('phone', '+91 7777700000'); });
    await page.click('#xfGo'); await page.waitForTimeout(400); ck(T + 'the change shows on Confirm', /Garuda/.test(await text()) && !/Narada/.test(await text()));
    await page.click('#frGo'); await page.waitForTimeout(800); let sh = S().shipments; const last = sh.find(x => x.carrier === 'Garuda' && x.toLoc === 'ev_a' && x.receiver === 'Uddhava Prabhu');
    ck(T + 'sent once, with that courier', sh.length === n0 + 1 && !!last, sh.length - n0); ck(T + 'the Pre-Settings stay as they are', S().regions.find(r => r.regionId === R).xferPre.carrier === 'Narada Muni');
    // Next one: untouched, from an event back to the warehouse.
    await page.evaluate(() => closeModal()); await start(WH, 'ev_a'); await fill('ev_a', 1); await page.click('#xfGo'); await page.waitForTimeout(500);
    tx = await text(); ck(T + 'event back to the warehouse: the same', /Check and Confirm/i.test(tx) && /Narada Muni/.test(tx), tx); await page.click('#frGo'); await page.waitForTimeout(700); ck(T + 'and it is sent', S().shipments.length === n0 + 2 && S().shipments.some(x => x.carrier === 'Narada Muni' && x.receiver === 'Uddhava Prabhu'));
    // Event to event, and an event with its own settings: asked as before.
    for (const [to, from, nm] of [['ev_b', 'ev_a', 'event to event'], ['ev_n', WH, 'an event that answered No']]) {
      await page.evaluate(() => closeModal()); await start(to, from); ck(T + nm + ': no kind ticked for them', await page.evaluate(() => !document.querySelector('#xfBody [data-xft]:checked')));
      await page.evaluate(() => document.querySelector('#xfBody [data-xft="travel"]').click()); await fill(from, 1); await page.click('#xfGo'); await page.waitForTimeout(400);
      ck(T + nm + ': the couriers page is asked, empty', await page.evaluate(() => { const i = document.querySelector('#xfStep2 [data-k="carrier"]'); return !!i && !i.value; })); }
    // Multiple destinations: each page starts filled in, the one that answered No does not.
    await page.evaluate(() => closeModal()); await page.evaluate(WH => addStockMultiModal({ xf: true, fromLoc: WH, toLoc: 'ev_a' }), WH); await page.waitForTimeout(400);
    await page.evaluate(() => { const i = document.querySelectorAll('#mdBody .pp-in'); i[i.length - 1].focus(); }); await page.waitForTimeout(200);
    await page.evaluate(() => { const l = [...document.querySelectorAll('#mdBody .pp-list')].filter(x => !x.hidden).pop(), r = l.querySelector('[data-loc="ev_n"]'); ['mousedown', 'click'].forEach(k => r.dispatchEvent(new MouseEvent(k, { bubbles: true, cancelable: true }))); }); await page.waitForTimeout(400);
    await page.evaluate(() => { const n = document.querySelector('#mdBody [data-shall="on"][value=""]'); if (n) n.click(); }); await page.click('#mdNext'); await page.waitForTimeout(400);
    const md = () => page.evaluate(() => ({ t: !!document.querySelector('[data-mdw="transit"]:checked'), c: (document.querySelector('#mdBody [data-k="carrier"]') || {}).value || '', r: (document.querySelector('#mdBody [data-k="receiver"]') || {}).value || '', err: document.querySelector('#modalErr').textContent }));
    let d = await md(); ck(T + 'Multiple Destinations: filled in', d.t && d.c === 'Narada Muni' && d.r === 'Uddhava Prabhu', d); await fits('Multiple Destinations');
    // Reconcile's Return to Warehouse, with and without the money.
    for (const money of [false, true]) {
      await go('event', 'ev_a'); await page.evaluate(money => transferStockModal({ rc: 'ev_a', rcMoney: money }), money); await page.waitForTimeout(700);
      if (!money) { const at = () => page.evaluate(() => document.querySelector('#xfTo .pp-in').value + '|' + document.querySelectorAll('#xfBody .xf-in[data-rc]').length);   // b690: chosen without a press
        const a0 = await at(); ck(T + 'Reconcile opens with the Pre-Settings warehouse chosen, ready to count', !/^\|/.test(a0) && !/\|0$/.test(a0), a0); await fits('Reconcile opened'); await shot('rc-open');
        await page.click('#xfRcNext'); await page.waitForTimeout(400); const nx = await page.evaluate(() => [...document.querySelectorAll('#xfTo .pp-list .pp-row')].map(x => x.textContent).join() + document.querySelector('#xfTo .pp-in').value); ck(T + 'Transfer to Next Event still there', /Warsaw/.test(nx), nx); await page.evaluate(() => document.activeElement.blur()); await page.waitForTimeout(250); await page.click('#xfRcWh'); await page.waitForTimeout(400); }
      await page.evaluate(() => document.querySelectorAll('#xfBody .xf-in[data-rc]').forEach(i => { i.value = i.dataset.src ? '2' : '0'; i.dispatchEvent(new Event('input', { bubbles: true })); }));
      await page.click('#xfGo'); await page.waitForTimeout(700); tx = await text(); const nm = T + 'Reconcile' + (money ? ' with money' : '') + ': ';
      if (money) { ck(nm + 'the money page comes next, no couriers page', await page.evaluate(() => !!document.querySelector('#modal .rc-steps[data-rcf="1"]')), tx.slice(0, 300)); await shot('rc-money');
        await page.evaluate(() => [...document.querySelectorAll('#modal .m-foot button')].find(b => /Next/.test(b.textContent)).click()); await page.waitForTimeout(400); tx = await text();
        ck(nm + 'Confirm names them, with Edit', /Narada Muni/.test(tx) && await page.evaluate(() => !!document.querySelector('#rcSendEdit') && document.querySelector('#rcSendEdit').offsetParent !== null), tx.slice(0, 500)); await shot('rc-confirm');
        await page.evaluate(() => document.querySelector('#rcSendEdit').click()); await page.waitForTimeout(400); }
      else { ck(nm + 'straight to Check and Confirm', /Check and Confirm/i.test(tx) && /Narada Muni/.test(tx), tx.slice(0, 300)); await page.click('[data-fredit="send"]'); await page.waitForTimeout(300); }
      ck(nm + 'Edit opens the couriers page', await page.evaluate(() => (document.querySelector('#xfStep2 [data-k="carrier"]') || {}).value === 'Narada Muni')); }
    // b690: a region of sub-warehouses, one of them chosen in the Pre-Settings; and an event with settings of its own.
    { const keep = (S().regions.find(r => r.regionId === R) || {}).xferPre; c({ action: 'saveHolder', newHolderId: 'hd_pre01', regionId: R, name: 'Sub One' }); c({ action: 'saveHolder', newHolderId: 'hd_pre02', regionId: R, name: 'Sub Two' });
      c({ action: 'setTransferPre', regionId: R, pre: Object.assign({}, keep, { wh: 'hd_pre02' }) }); if (!S().inventory.some(i => i.location === 'ev_n' && i.qty > 0)) c({ action: 'setStockBulk', location: 'ev_n', items: [{ bookId: B, qty: 9 }], override: true });
      await page.evaluate(() => { closeModal(); return pull(); }); await page.waitForTimeout(600); await go('event', 'ev_a'); await page.evaluate(() => reconModal('ev_a')); await page.waitForTimeout(800);
      const v = await page.evaluate(() => (document.querySelector('#xfTo .pp-in') || {}).value || ''); ck(T + 'Reconcile button: the sub-warehouse of the Pre-Settings is chosen', /Sub Two/.test(v), v); await shot('rc-sub');
      await page.evaluate(() => document.querySelectorAll('#xfBody .xf-in[data-rc]').forEach(i => { i.value = '2'; i.dispatchEvent(new Event('input', { bubbles: true })); })); await page.click('#xfGo'); await page.waitForTimeout(700); const g = await text(); ck(T + 'then no couriers page', !(await page.evaluate(() => { const e = document.querySelector('#xfStep2'); return !!e && !e.hidden && e.offsetParent !== null; })), g.slice(0, 200));
      await go('event', 'ev_n'); await page.evaluate(() => reconModal('ev_n')); await page.waitForTimeout(700); ck(T + 'an event with its own settings: nothing chosen for them', await page.evaluate(() => !!document.querySelector('#xfRcWh') && !document.querySelector('#xfTo .pp-in').value)); await page.evaluate(() => closeModal());
      c({ action: 'deleteHolder', holderId: 'hd_pre01' }); c({ action: 'deleteHolder', holderId: 'hd_pre02' }); c({ action: 'setTransferPre', regionId: R, pre: keep }); await page.evaluate(() => pull()); await page.waitForTimeout(500); }
    // The event's own window and a new event's question.
    await go('event', 'ev_a'); await page.evaluate(() => document.querySelector('[data-act="reconset"]').click()); await page.waitForTimeout(400);
    ck(T + 'an event made before the question uses them', await page.evaluate(() => document.querySelector('[name="xpUse"][value="yes"]').checked)); await fits('Event Pre-Settings'); await shot('event');
    await page.click('[name="xpUse"][value="no"]'); await page.waitForTimeout(500); ck(T + 'No is saved', S().events.find(e => e.eventId === 'ev_a').pre === 'no'); await page.click('[name="xpUse"][value="yes"]'); await page.waitForTimeout(500);
    ck(T + 'Yes again', S().events.find(e => e.eventId === 'ev_a').pre === 'yes');
    await go('region', R); await page.evaluate(() => eventModal()); await page.waitForTimeout(400); await fits('New event'); await shot('new-event');
    // b691: every setting is a bold title with its value.
    const vals = await page.evaluate(() => [...document.querySelectorAll('#modal .xp-vals > div')].map(e => { const t = e.children[0], v = e.children[1]; return [t.textContent, v.textContent, Number(getComputedStyle(t).fontWeight) >= 700, t.scrollWidth <= t.clientWidth + 1 && v.scrollWidth <= v.clientWidth + 1]; }));
    ck(T + 'the question shows each setting, title in bold', ['Warehouse', 'Transfer Type', 'Courier', 'Receiver', 'In Charge of Reconciling', 'Cash', 'Digital Payments'].join() === vals.map(x => x[0]).join() && vals.every(x => x[1] && x[2] && x[3]) && vals[2][1] === 'Narada Muni', vals);
    await page.evaluate(() => document.querySelector('#modal .xp-ask').scrollIntoView({ block: 'center' })); if (SHOT) await page.waitForTimeout(4500); await shot('new-event-question');
    const name = 'New ' + tag; await page.fill('#evname', name); await page.click('#saveEv'); await page.waitForTimeout(300);
    ck(T + 'a new event must answer', /Choose Yes or No/.test(await text()));
    await page.click('[name="xpUse"][value="no"]'); await page.click('#saveEv'); await page.waitForTimeout(800); ck(T + 'and its answer is kept', (S().events.find(e => e.name === name) || {}).pre === 'no');
    ck(T + 'no page errors', !errors.length, errors); await page.close();
  }
  await browser.close(); console.log(bad ? bad + ' FAILED' : 'ALL PASS'); process.exit(bad ? 1 : 0);
})().catch(e => { console.error('STOPPED', e); process.exit(1); });
