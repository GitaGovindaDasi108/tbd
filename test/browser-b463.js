/* Optional, needs Playwright + Chromium: node test/browser-b463.js
   b462 (Gita 18 Dec round, practice): calls for help with a subject and one 'who' box, Support › Help
   Requests, people lists A–Z inside the drop-down, the two-step transfer with couriers and receivers, keep or
   delete an emptied sub-warehouse, Notifications and Digital Signature windows, Buyer Name, installments to
   the nearest 10, language names over the cards. Was:
   b455 (practice): receivers picked from the app's people (or typed), more couriers in the first
   Transfer window, Mark Received from the To Do, support requests from any window (? and 🛟),
   installments and reminders on a part-paid or pending sale, the sub-warehouse message. */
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
c({ action: 'createRegion', regionId: 'rg_it', whLoc: 'wh_it', name: 'Italy', currencies: 'EUR,USD' });
c({ action: 'stockRequest', id: 'qA', location: 'ev_k', toRegion: R, items: { [books[0].id]: 12, [books[1].id]: 4 }, note: 'We are running out before the big Sunday programme, please send with Madhava' });
['Ananta', 'Bhakti', 'Chaitanya'].forEach((n, i) => c({ action: 'sell', saleId: 'pp' + i, location: 'ev_k', bookId: books[0].id, pending: true, name: n + ' Dasa Brahmacari', legs: [{ type: 'Cash', cur: 'PLN', amt: 30 }], override: true }));
c({ action: 'sell', saleId: 'pre1', location: WH, bookId: books[1].id, isPreorder: true, name: 'Lalita', legs: [{ type: 'Cash', cur: 'PLN', amt: 30 }], override: true });
const WHO = { role: 'admin' };
const DIR = [{ email: 'isha@example.com', name: 'Isha Devi Dasi', label: 'Inventory · Poland' }, { email: 'rocco@example.com', name: 'Rocco', label: 'Regional Lead · Poland', leads: [R], phone: '+48 600 111 222', mail: 'rocco@example.com' },
  { email: 'gita@example.com', name: 'Gita Govinda', label: 'Universal' }, { email: 'rasika@example.com', name: 'Rasika', label: 'Finance' }];
const EXTRA = [{ key: 'rcv:sh_x1', group: 'todo', kind: 'receive', loc: WH, id: 'sh_x1', at: Date.now(), place: 'Europe Tour › Poland', items: { [books[0].id]: 3 },
    lines: [books[0].name + ' × 3', 'To: Europe Tour › Poland', 'Sent by: Gita Govinda'], text: 'When 3 books arrive from Delhi Warehouse, count them, and then mark them as received.' },
  { key: 'sup:s1', group: 'req', kind: 'support', loc: '', id: 's1', at: Date.now(), by: 'Elena', place: 'Books in Transit', lines: ['“Two books are missing from the box that came from Delhi on Tuesday”', 'About: A shipment'], text: 'Elena has asked you for help (A shipment).',
    byPhone: '+39 333 444 5555', byEmail: 'elena.from.rome.festival@example.com', help: true,
    chat: [{ by: 'Elena', at: Date.now() - 3600e3, text: 'Two books are missing from the box that came from Delhi on Tuesday', mine: false },
      { by: 'Gita Govinda', at: Date.now() - 1800e3, text: 'Which box? The one with the green tape?', mine: true }] }];
const SHOT = process.env.SHOT || '/tmp';
(async () => {
  const browser = await chromium.launch();
  const t = [];
  const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_2 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.2 Mobile/15E148 Safari/604.1';
  const posted = [];
  m.call({ action: 'qrSave', scope: 'SEASON', season: SA, rows: [] });
  for (const vp of [{ width: 1150, height: 900, tag: '1150' }, { width: 390, height: 844, tag: '390' }]) {
    const page = await browser.newPage(Object.assign({ viewport: { width: vp.width, height: vp.height } }, vp.ua ? { userAgent: vp.ua } : {}));
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    await page.route('**/*', async route => {
      const url = route.request().url();
      if (url.includes('script.google.com')) {
        let p = {}; try { p = JSON.parse(route.request().postData() || '{}'); } catch (e) {}
        if (p.action === 'notices') { m.ev('sheetMemoClear_()'); return route.fulfill({ status: 200, contentType: 'application/json',
          body: JSON.stringify({ ok: true, result: { items: EXTRA.concat(m.ev('noticesFor_(' + JSON.stringify(WHO) + ', "U", "")')), mail: '', mine: [] } }) }); }
        if (p.action === 'peopleDir') return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ ok: true, result: DIR }) });
        if (p.action === 'supportInfo') { posted.push(p); return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ ok: true, result: {
          cats: [{ id: 'app', name: 'App problem or question', who: 'owner', people: [] }, { id: 'ship', name: 'A shipment', who: 'sender', people: [] }, { id: 'fin', name: 'Money, payments or reimbursements', who: 'finance', people: [] }],
          dir: DIR, suggest: p.cat === 'fin' ? [DIR[3]] : [DIR[2]], may: true } }) }); }
        if (p.action === 'supportList') return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ ok: true, result: { forMe: [{ id: 'sup:s1', status: 'open', by: 'Elena', subject: 'Two books missing from the Delhi box', at: Date.now(), byPhone: '+39 333 444 5555', byEmail: 'elena@example.com', lines: ['About: A shipment'], chat: EXTRA[1].chat }, { id: 'sup:s0', status: 'solved', by: 'Madhava', subject: 'Receipt printer prints blank pages', at: Date.now() - 864e5, chat: [] }], mine: [{ id: 'sup:m1', status: 'open', to: 'Rasika', subject: 'Italy shipping cost missing', at: Date.now(), chat: [] }] } }) });
        if (/^(supportRequest|supportSet|supportMsg|receiveShipment|supportCatsSet)$/.test(p.action)) { posted.push(p); return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ ok: true, result: 'x' }) }); }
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
      CONFIG.GOOGLE_CLIENT_ID = CONFIG.GOOGLE_CLIENT_ID || 'test-client'; SESSION.set('test-session'); bellDraw(); renderAll(); });
    await page.evaluate(() => goTo('region', STATE.regions[0].regionId)); await page.waitForTimeout(800);

    // ---- Ask for Help: subject, one box for who, fields lined up, as wide as other windows ----
    await page.evaluate(() => supportModal({ where: 'Books in Transit' })); await page.waitForTimeout(900);
    t.push([vp.tag + ': Ask for Help has a Subject and one “who” box, filled in', await page.evaluate(() => !!document.querySelector('.sup-ov [data-sps]') && !document.querySelector('.sup-ov [data-spp]') && document.querySelector('.sup-ov [data-spo]').value === 'Gita Govinda')]);
    t.push([vp.tag + ': WhatsApp and email boxes line up', await page.evaluate(() => { const a = document.querySelector('[data-spwa]').getBoundingClientRect(), b = document.querySelector('[data-spmail]').getBoundingClientRect(); return innerWidth < 600 || Math.abs(a.top - b.top) < 1; })]);
    t.push([vp.tag + ': as wide as the other windows', await page.evaluate(() => innerWidth < 600 || document.querySelector('.sup-ov .modal').getBoundingClientRect().width >= 479)]);
    await page.click('.sup-ov [data-spo]'); await page.waitForTimeout(400);
    const names = await page.$$eval('.sup-ov .pl-pp .pp-row', rs => rs.map(r => r.textContent));
    t.push([vp.tag + ': the people list opens inside the drop-down, A–Z (' + names.join(', ') + ')', ['Gita Govinda','Rasika','Rocco','Isha Devi Dasi'].every(n => names.includes(n)) && names.join() === names.slice().sort((a, b) => a.localeCompare(b)).join()]);
    await page.fill('.sup-ov [data-spo]', 'ras'); await page.waitForTimeout(200);
    t.push([vp.tag + ': typing narrows it', (await page.$$eval('.sup-ov .pl-pp .pp-row', rs => rs.map(r => r.textContent))).join() === 'Rasika']);
    await page.click('.sup-ov .pl-pp .pp-row'); await page.waitForTimeout(200);
    await page.fill('.sup-ov [data-sps]', 'Two books missing'); await page.fill('.sup-ov [data-spt]', 'From the Delhi box.');
    t.push([vp.tag + ': nothing overflows in Ask for Help (' + await over() + ')', !(await over()).length]);
    await page.screenshot({ path: SHOT + '/tbs-b463-help-' + vp.tag + '.png' });
    posted.length = 0;
    await page.click('.sup-ov [data-sp="1"]'); await page.waitForTimeout(700);
    const sr = posted.find(p => p.action === 'supportRequest') || {};
    t.push([vp.tag + ': sent to the person picked, with the subject', sr.toPerson === 'rasika@example.com' && sr.subject === 'Two books missing']);

    // ---- Support › Help Requests ----
    t.push([vp.tag + ': Help Requests is under Support in the menu', await page.evaluate(() => { const s = document.querySelector('#sideNav [data-act="org"]'), h = document.querySelector('#sideNav [data-act="helpreqs"]'); return !!s && !!h && s.nextElementSibling === h; })]);
    await page.evaluate(() => helpReqsOpen()); await page.waitForTimeout(800);
    // b464: three tabs, Active / Resolved / Delegated.
    t.push([vp.tag + ': b464: Help Requests has Active, Resolved and Delegated tabs', await page.evaluate(() => [...document.querySelectorAll('[data-hrtab]')].map(b => b.dataset.hrtab).join() === 'active,delegated,resolved')]);
    t.push([vp.tag + ': Active lists the open calls by subject, asked of you and your own', await page.evaluate(() => { const s = [...document.querySelectorAll('.hr-item .nt-text')].map(x => x.textContent);
      return s.length === 2 && s.includes('Two books missing from the Delhi box') && s.includes('Italy shipping cost missing'); })]);
    await page.evaluate(() => document.querySelector('.hr-item[data-hr="sup:s1"]').open = true); await page.waitForTimeout(200);
    t.push([vp.tag + ': …each opens to its conversation, a reply box and Mark Solved / Delegate', await page.evaluate(() => { const d = document.querySelector('.hr-item[data-hr="sup:s1"]'); return d.querySelectorAll('.hc-msg').length === 2 && !!d.querySelector('[data-hcin]') && [...d.querySelectorAll('.nt-acts button')].map(b => b.textContent).join() === 'Mark Solved,Delegate'; })]);
    t.push([vp.tag + ': nothing overflows in Help Requests (' + await over() + ')', !(await over()).length]);
    await page.screenshot({ path: SHOT + '/tbs-b463-helpreqs-' + vp.tag + '.png' });
    await page.click('[data-hrtab="resolved"]'); await page.waitForTimeout(200);
    t.push([vp.tag + ': b464: …solved ones under Resolved', /Receipt printer prints blank pages/.test(await page.textContent('.hr-body')) && !/Italy shipping/.test(await page.textContent('.hr-body'))]);
    await page.evaluate(() => closeModal());

    // ---- Transfer: step 1, then couriers and receivers ----
    await page.evaluate(wh => transferStockModal({ fromLoc: wh, toLoc: 'wh_it' }), WH); await page.waitForTimeout(1500);
    t.push([vp.tag + ': step 1 asks Immediately / Travel with tick boxes, no courier boxes yet', await page.evaluate(() => document.querySelectorAll('#xfBody [data-xft]').length === 2 && !document.querySelector('#xfWrap [data-k="carrier"]'))]);
    await (await page.$$('#xfBody .xf-in'))[0].fill('5');
    await page.check('#xfBody [data-xft="now"]'); await page.waitForTimeout(200);
    t.push([vp.tag + ': Immediately: the button says Transfer', (await page.textContent('#xfGo')).trim() === 'Transfer']);
    await page.check('#xfBody [data-xft="travel"]'); await page.waitForTimeout(200);
    t.push([vp.tag + ': Travel: Save and Continue (one tick at a time)', (await page.textContent('#xfGo')).trim() === 'Save and Continue' && !(await page.isChecked('#xfBody [data-xft="now"]'))]);
    await page.click('#xfGo'); await page.waitForTimeout(400);
    t.push([vp.tag + ': the second screen shows only couriers and receivers, with Back', await page.evaluate(() => !document.getElementById('xfStep2').hidden && !document.getElementById('xfBack').hidden && getComputedStyle(document.getElementById('xfBody')).display === 'none' && /5 books/.test(document.querySelector('.xf-s2sum').textContent))]);
    await page.fill('#xfStep2 [data-k="carrier"]', 'Madhava');
    await page.fill('#xfStep2 [data-k="receiver"]', 'Rocco'); await page.waitForTimeout(200);
    t.push([vp.tag + ': picking an app person fills their phone', await page.inputValue('#xfStep2 [data-k="receiverPhone"]') === '+48 600 111 222']);
    await page.click('#xfCpAdd'); await page.waitForTimeout(200);
    t.push([vp.tag + ': an added courier has Same receiver ticked, and no sub-warehouse question yet', await page.isChecked('#xfCps [data-cpsame="0"]') && !(await page.$('#xfStep2 [name="xfSwb"]'))]);
    await page.fill('#xfCps .cp-nm', 'Gopal'); await page.fill('#xfCps .sq-q', '2');
    await page.uncheck('#xfCps [data-cpsame="0"]'); await page.waitForTimeout(200);
    t.push([vp.tag + ': unticked, a second receiver box and Create Sub-Warehouses appear', !!(await page.$('#xfCps [data-cpf="receiver"]')) && (await page.$$('#xfStep2 [name="xfSwb"]')).length === 2]);
    await page.fill('#xfCps [data-cpf="receiver"]', 'Isha Devi Dasi'); await page.waitForTimeout(150);
    await page.check('#xfStep2 [name="xfSwb"][value="yes"]');
    await page.evaluate(() => document.getElementById('xfSwb').scrollIntoView({ block: 'center' }));
    t.push([vp.tag + ': nothing overflows on the second screen (' + await over() + ')', !(await over()).length]);
    await page.screenshot({ path: SHOT + '/tbs-b463-transfer2-' + vp.tag + '.png' });
    await page.click('#xfBack'); await page.waitForTimeout(300);
    t.push([vp.tag + ': Back keeps what was typed', await page.inputValue('#xfBody .xf-in') === '5' && await page.evaluate(() => getComputedStyle(document.getElementById('xfBody')).display !== 'none')]);
    await page.click('#xfGo'); await page.waitForTimeout(300);
    t.push([vp.tag + ': …and forward again too', await page.inputValue('#xfStep2 [data-k="carrier"]') === 'Madhava' && await page.inputValue('#xfCps [data-cpf="receiver"]') === 'Isha Devi Dasi']);
    posted.length = 0;
    await page.click('#xfGo'); await page.waitForTimeout(1500);
    const sh = posted.find(p => p.action === 'sendShipment') || {};
    t.push([vp.tag + ': sent in transit with each courier’s receiver and sub-warehouses on', sh.swb === true && (sh.parts || []).length === 2 && sh.parts[0].receiver === 'Rocco' && sh.parts[1].receiver === 'Isha Devi Dasi' && sh.parts[1].receiverId === 'isha@example.com']);

    // ---- An emptied sub-warehouse: keep or delete ----
    if (vp.tag === '1150') m.call({ action: 'saveHolder', season: SA, newHolderId: 'hd_radha1', regionId: R, name: 'Radha Chandra', phone: '' });
    if (vp.tag === '1150') m.call({ action: 'adjustStockBulk', season: SA, location: 'hd_radha1', items: [{ bookId: books[1].id, delta: 3 }], override: true });
    await page.evaluate(() => { closeModal(); return pull(); }).catch(() => {}); await page.waitForTimeout(1500);
    await page.evaluate(wh => transferStockModal({ fromLoc: wh, toLoc: 'ev_k' }), WH); await page.waitForTimeout(1500);
    await page.check('#xfBody [data-xft="now"]').catch(() => {});
    const swIn = await page.$('#xfBody .xf-in[data-src="hd_radha1"]');
    if (swIn) { await swIn.fill('3'); await page.waitForTimeout(300); }
    t.push([vp.tag + ': moving all of a sub-warehouse’s books offers Keep / Delete', !!swIn && (await page.$$('#xfDrop [data-xfdrop]')).length === 2]);
    if (swIn) { await swIn.fill('2'); await page.waitForTimeout(300); }
    t.push([vp.tag + ': …only when all of them move', (await page.$$('#xfDrop [data-xfdrop]')).length === 0]);
    t.push([vp.tag + ': sub-warehouses are one on top of the other (cards)', await page.evaluate(() => !!document.querySelector('#xfBody .xf-cards'))]);
    t.push([vp.tag + ': nothing overflows (' + await over() + ')', !(await over()).length]);
    await page.screenshot({ path: SHOT + '/tbs-b463-subwh-' + vp.tag + '.png' });
    await page.evaluate(() => closeModal());

    // ---- Digital Signature: a name, no on/off ----
    await page.evaluate(() => sigModal()); await page.waitForTimeout(400);
    t.push([vp.tag + ': Digital Signature asks only the Name for Digital Signatures', await page.evaluate(() => !document.getElementById('sigOn') && /Name for Digital Signatures/.test(document.querySelector('#modal label').textContent) && document.getElementById('sigName').value === 'Gita Govinda')]);
    await page.evaluate(() => closeModal());
    t.push([vp.tag + ': receipts are always signed', await page.evaluate(() => !!mySig() && mySig().name === 'Gita Govinda')]);
    await page.evaluate(() => youModal()); await page.waitForTimeout(400);
    t.push([vp.tag + ': the Profile no longer holds notifications or the signature', await page.evaluate(() => !document.getElementById('nfBox') && !document.getElementById('sigName'))]);
    await page.evaluate(() => closeModal());
    t.push([vp.tag + ': the menu has Profile, Notifications and Digital Signature', await page.evaluate(() => ['whoami', 'notifset', 'sigset'].every(a => document.querySelector('#sideNav [data-act="' + a + '"]')))]);

    // ---- Sale: Buyer Name; installments to the nearest 10 ----
    await page.evaluate(() => goTo('event', 'ev_k')); await page.waitForTimeout(600);
    await page.evaluate(b => saleModal({ bookId: b, loc: 'ev_k' }), books[0].id); await page.waitForTimeout(600);
    t.push([vp.tag + ': the sale form says Buyer Name', /^Buyer Name/.test((await page.textContent('#nameLbl')).trim())]);
    await page.evaluate(() => { const s = document.getElementById('specBox'); if (s) s.open = true; });
    await page.selectOption('#ptype', { index: 1 }).catch(() => {});
    await page.fill('#pamt', '10');
    await page.click('#paySeg [data-pay="part"]'); await page.waitForTimeout(200);
    await page.check('#instOn'); await page.waitForTimeout(400);
    await page.fill('#instDur', '3'); await page.waitForTimeout(200);
    await page.fill('#dueamt', '1000'); await page.waitForTimeout(900);
    const pv = await page.textContent('#instPlanTxt');
    t.push([vp.tag + ': 1000 over 3: payments of 330, the last one 340, worked out after the amount changed (' + pv + ')', /3 payments of 330/.test(pv) && /last payment, which is 340/.test(pv)]);
    await page.evaluate(() => closeModal());

    // ---- Book cards: languages run on in one grid, their names over the first card ----
    t.push([vp.tag + ': no language heading takes a row of its own', await page.evaluate(() => !document.querySelector('#invGrid > .lang-g'))]);
    t.push([vp.tag + ': nothing on the page overflows', await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)]);
    await page.screenshot({ path: SHOT + '/tbs-b463-cards-' + vp.tag + '.png' });
    if (errors.length) t.push([vp.tag + ': page errors: ' + errors.slice(0, 3).join(' | '), false]);
    await page.close();
  }
  await browser.close();
  const bad = t.filter(x => !x[1]);
  t.forEach(x => console.log((x[1] ? '  ✓ ' : '  ✗ ') + x[0]));
  console.log(bad.length ? bad.length + ' FAILED' : 'browser-b463: all ' + t.length + ' passed');
  process.exit(bad.length ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
