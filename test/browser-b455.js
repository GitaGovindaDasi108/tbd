/* Optional, needs Playwright + Chromium: node test/browser-b455.js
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
      CONFIG.GOOGLE_CLIENT_ID = CONFIG.GOOGLE_CLIENT_ID || 'test-client'; SESSION.set('test-session'); bellDraw(); });
    await page.evaluate(() => goTo('region', STATE.regions[0].regionId)); await page.waitForTimeout(800);
    t.push([vp.tag + ': 🛟 is in the top bar', await page.evaluate(() => { const b = document.getElementById('supBtn'), r = b.getBoundingClientRect(); return b.style.display !== 'none' && r.width > 0 && r.right <= innerWidth; })]);

    // Transfer: Poland → Italy, travelling, with a receiver from the app's people and a second courier.
    await page.evaluate(wh => transferStockModal({ fromLoc: wh, toLoc: 'wh_it' }), WH); await page.waitForTimeout(1500);
    await page.check('#xfBody [data-xft="travel"]'); await page.waitForTimeout(400);
    t.push([vp.tag + ': the ? is beside the ✕ of the window', await page.evaluate(() => { const h = document.querySelector('#modal h3'), q = h.querySelector('.hlp'), x = h.querySelector('.x'); return !!q && q.nextElementSibling === x; })]);
    const ins = await page.$$('#xfBody .xf-in');
    await ins[0].fill('3');
    // b462: Save and Continue opens the couriers and receivers.
    await page.click('#xfGo'); await page.waitForTimeout(400);
    await page.fill('#xfStep2 [data-k="carrier"]', 'Madhava');
    await page.click('#xfStep2 [data-k="receiver"]'); await page.waitForTimeout(500);
    await page.fill('#xfStep2 [data-k="receiver"]', 'Isha Devi Dasi'); await page.waitForTimeout(200);
    t.push([vp.tag + ': a person in the app is recognised (' + await page.textContent('#xfStep2 [data-rcvst]') + ')', /In the app/.test(await page.textContent('#xfStep2 [data-rcvst]'))]);
    // b510: in practice the receiver box uses the both-registries list (ctList): the app's people and typed-in devotees.
    const dl = await page.evaluate(() => { const i = document.querySelector('#xfStep2 [data-k="receiver"]'); return [...document.querySelectorAll('#' + i.dataset.pl + ' option')].map(o => o.value); });
    t.push([vp.tag + ': the receiver list offers the app’s people', dl.includes('Rasika') && dl.includes('Isha Devi Dasi')]);
    await page.click('#xfCpAdd'); await page.waitForTimeout(200);
    await page.fill('#xfCps .cp-nm', 'Gopal Krishna Prabhu from the Krakow temple');
    await page.fill('#xfCps .sq-q', '1'); await page.waitForTimeout(200);
    // b464: Courier 1 gets its own number boxes (the rest, until typed), and no grey line.
    const c1 = await page.$$eval('#xfC1Q .sq-q', is => is.map(i => i.value));
    t.push([vp.tag + ': b464: the first courier has its own numbers, starting with the rest (' + c1.join() + ')', c1.join() === '2' && !(await page.textContent('#xfCpRest')).trim()]);
    t.push([vp.tag + ': nothing overflows in Transfer (' + await over() + ')', !(await over()).length]);
    await page.evaluate(() => document.querySelector('#xfCps').scrollIntoView({ block: 'center' }));
    await page.screenshot({ path: SHOT + '/tbs-b455-transfer-' + vp.tag + '.png' });
    posted.length = 0;
    const gd = await page.evaluate(() => ({ dis: document.getElementById('xfGo').disabled, err: document.getElementById('modalErr').textContent, ins: [...document.querySelectorAll('#xfBody .xf-in')].map(i => i.value + '/' + i.dataset.src) }));
    if (gd.dis) console.log('GO DISABLED', JSON.stringify(gd));
    await page.click('#xfGo', { timeout: 5000 }); await page.waitForTimeout(1500);
    const sh = posted.find(p => p.action === 'sendShipment') || {};
    t.push([vp.tag + ': sent with the receiver’s sign-in and two couriers', sh.receiver === 'Isha Devi Dasi' && sh.receiverId === 'isha@example.com' && (sh.parts || []).length === 2
      && sh.parts[1].carrier.startsWith('Gopal') && Object.values(sh.parts[1].items)[0] === 1 && Object.values(sh.parts[0].items)[0] === 2]);
    // A typed name not in the app.
    await page.evaluate(wh => transferStockModal({ fromLoc: wh, toLoc: 'wh_it' }), WH); await page.waitForTimeout(1500);
    await page.check('#xfBody [data-xft="travel"]'); await page.waitForTimeout(300);
    await (await page.$$('#xfBody .xf-in'))[0].fill('1'); await page.click('#xfGo'); await page.waitForTimeout(400);
    await page.click('#xfStep2 [data-k="receiver"]'); await page.fill('#xfStep2 [data-k="receiver"]', 'Nanda Kishor'); await page.waitForTimeout(300);
    t.push([vp.tag + ': a new name is accepted, to be matched when they join', /join the app with this name/.test(await page.textContent('#xfStep2 [data-rcvst]'))]);
    await page.evaluate(() => closeModal());

    // The bell: Mark received, and a call for help as a conversation (b460: no Fulfill / Deny).
    await page.evaluate(() => bellModal()); await page.waitForTimeout(1200);
    const acts = await page.$$eval('#ntBody details[data-key="sup:s1"] .nt-acts button', bs => bs.map(b => b.textContent));
    t.push([vp.tag + ': a call for help has Mark Solved and Pass on (' + acts + ')', acts.join() === 'Mark Solved,Pass on']);
    await page.evaluate(() => document.querySelectorAll('#ntBody details').forEach(d => { d.open = true; }));
    t.push([vp.tag + ': …the conversation, and the asker’s WhatsApp and email', await page.evaluate(() => { const d = document.querySelector('#ntBody details[data-key="sup:s1"]');
      return d.querySelectorAll('.hc-msg').length === 2 && d.querySelector('.hc-msg.me') && /wa\.me\/393334445555/.test(d.querySelector('.hc-contact a').href) && /mailto:elena/.test(d.querySelectorAll('.hc-contact a')[1].href); })]);
    t.push([vp.tag + ': the bell sends you to Notifications for the settings', await page.evaluate(() => !document.querySelector('#ntBody input[name="ntMail"]') && !!document.querySelector('#ntBody [data-act="notifset"]'))]);
    posted.length = 0;
    await page.fill('#ntBody [data-hcin="s1"]', 'Found them, thank you'); await page.click('#ntBody [data-act="helpsend"][data-id="s1"]'); await page.waitForTimeout(600);
    const hm = posted.find(p => p.action === 'supportMsg') || {};
    t.push([vp.tag + ': writing back sends a message', hm.id === 's1' && hm.text === 'Found them, thank you']);
    await page.evaluate(() => document.querySelectorAll('#ntBody details').forEach(d => { d.open = true; }));
    t.push([vp.tag + ': nothing overflows in the bell (' + await over() + ')', !(await over()).length]);
    await page.screenshot({ path: SHOT + '/tbs-b455-bell-' + vp.tag + '.png' });
    posted.length = 0;
    await page.click('[data-act="ntrecv"]'); await page.waitForTimeout(400);
    t.push([vp.tag + ': Mark Received opens over the bell, the count filled in', await page.evaluate(() => document.querySelector('.sure-ov [data-rcb]').value === '3' && !!document.getElementById('ntBody'))]);
    t.push([vp.tag + ': nothing overflows in Mark Received (' + await over() + ')', !(await over()).length]);
    await page.fill('.sure-ov [data-rcb]', '2'); await page.click('.sure-ov [data-rc="1"]'); await page.waitForTimeout(800);
    const rv = posted.find(p => p.action === 'receiveShipment') || {};
    t.push([vp.tag + ': it marks 2 received on that batch', rv.shipId === 'sh_x1' && rv.items[0].qty === 2]);
    await page.click('[data-act="ntpass"][data-key="sup:s1"]'); await page.waitForTimeout(500);
    await page.fill('.sure-ov [data-pso]', 'Rasika'); await page.click('.sure-ov [data-ps="1"]'); await page.waitForTimeout(800);
    const ps = posted.find(p => p.action === 'supportSet') || {};
    t.push([vp.tag + ': Pass on sends it to Rasika', ps.status === 'passed' && ps.toPerson === 'rasika@example.com']);
    await page.evaluate(() => closeModal());

    // Ask for Help from a window: the form opens above it, and keeps it.
    await page.evaluate(wh => transferStockModal({ fromLoc: wh, toLoc: 'wh_it' }), WH); await page.waitForTimeout(1200);
    await page.click('#modal h3 .hlp'); await page.waitForTimeout(800);
    t.push([vp.tag + ': Ask for Help says where it was asked from', /Transfer Existing Stock/.test(await page.textContent('.sup-ov .hint:last-of-type').catch(() => '')) || /Transfer Existing Stock/.test(await page.textContent('.sup-ov'))]);
    t.push([vp.tag + ': an app question goes to Gita first', await page.evaluate(() => document.querySelector('.sup-ov [data-spo]').value === 'Gita Govinda')]);
    await page.selectOption('.sup-ov [data-spc]', 'fin'); await page.waitForTimeout(600);
    t.push([vp.tag + ': a money question goes to Rasika', await page.evaluate(() => document.querySelector('.sup-ov [data-spo]').value === 'Rasika')]);
    await page.fill('.sup-ov [data-sps]', 'Italy shipping cost missing');
    await page.fill('.sup-ov [data-spt]', 'The shipping cost for the Italy batch is not showing in Finance.');
    t.push([vp.tag + ': nothing overflows in Ask for Help (' + await over() + ')', !(await over()).length]);
    await page.screenshot({ path: SHOT + '/tbs-b455-help-' + vp.tag + '.png' });
    posted.length = 0;
    await page.click('.sup-ov [data-sp="1"]'); await page.waitForTimeout(800);
    const sr = posted.find(p => p.action === 'supportRequest') || {};
    t.push([vp.tag + ': sent to Rasika, from the Transfer window, which is still open', sr.toPerson === 'rasika@example.com' && sr.cat === 'fin' && sr.subject === 'Italy shipping cost missing' && /Transfer Existing Stock/.test(sr.where)
      && await page.evaluate(() => !!document.getElementById('xfFrom') || !!document.querySelector('#modal h3'))]);
    await page.evaluate(() => closeModal());
    await page.evaluate(() => supportCatsModal()); await page.waitForTimeout(700);
    t.push([vp.tag + ': Universal edits the kinds of request (' + await over() + ')', await page.evaluate(() => document.querySelectorAll('.sc-row').length === 3) && !(await over()).length]);
    await page.screenshot({ path: SHOT + '/tbs-b455-kinds-' + vp.tag + '.png' });
    await page.click('.sure-ov [data-sc="0"]');

    // b462: notifications have their own window: Requests / To Do / Help, each Off, Push, Email.
    await page.evaluate(() => { NOTES.at = Date.now(); notifModal(); }); await page.waitForTimeout(800);
    t.push([vp.tag + ': Notifications has three rows of Off / Push / Email', await page.evaluate(() => [...document.querySelectorAll('#nfBox .nf-row')].map(r => r.querySelector('b').textContent + ':' + [...r.querySelectorAll('[data-nf]')].map(b => b.textContent).join('/')).join() === 'Requests:Off/Push/Email,To Do:Off/Push/Email,Help:Off/Push/Email')]);
    t.push([vp.tag + ': nothing overflows in Notifications (' + await over() + ')', !(await over()).length]);
    await page.screenshot({ path: SHOT + '/tbs-b463-notifications-' + vp.tag + '.png', fullPage: false });
    posted.length = 0;
    await page.click('#nfBox [data-nf="mail"][data-nfc="h"]'); await page.waitForTimeout(500);
    const hp = posted.find(p => p.action === 'setMyPref') || {};
    t.push([vp.tag + ': Email for Help saves mail = h', hp.key === 'mail' && hp.value === 'h']);
    await page.evaluate(() => closeModal());

    // Installments on a part-paid sale.
    await page.evaluate(() => goTo('event', 'ev_k')); await page.waitForTimeout(600);
    await page.evaluate(b => saleModal({ bookId: b, loc: 'ev_k' }), books[0].id); await page.waitForTimeout(600);
    await page.evaluate(() => { const s = document.getElementById('specBox'); if (s) s.open = true; });
    await page.selectOption('#ptype', { index: 1 }).catch(() => {});
    await page.fill('#pamt', '10');
    await page.click('#paySeg [data-pay="part"]'); await page.waitForTimeout(200);
    await page.fill('#dueamt', '30');
    t.push([vp.tag + ': Pay in Installments shows for Partial Payment, not ticked', await page.evaluate(() => document.getElementById('instBox').style.display === 'block' && !document.getElementById('instOn').checked && document.querySelector('#instBox .inst-many').hidden)]);
    await page.check('#instOn'); await page.waitForTimeout(500);
    t.push([vp.tag + ': ticked, the buyer’s name and phone are required (red *)', await page.evaluate(() => ['cname', 'cphone'].every(id => document.getElementById(id).closest('.field').querySelector('label .req-star')))]);
    t.push([vp.tag + ': the local contact starts as the Regional Lead, with their phone', await page.evaluate(() => document.getElementById('instCt').value === 'Rocco' && document.getElementById('instCtPh').value === '+48 600 111 222')]);
    await page.fill('#instDur', '3');
    const pv = await page.textContent('#instPlanTxt');
    t.push([vp.tag + ': each payment is worked out (' + pv + ')', /in 3 payments of 10/.test(pv) && await page.evaluate(() => document.getElementById('instAmt').value === '10')]);
    await page.fill('#cname', 'Bhakta Tom');
    await page.evaluate(() => document.getElementById('instBox').scrollIntoView({ block: 'center' }));
    await page.click('#saveSale'); await page.waitForTimeout(500);
    t.push([vp.tag + ': …not saved without the buyer’s phone', /name and phone number/.test(await page.textContent('#modalErr'))]);
    await page.fill('#cphone', '+48 700 800 900');
    t.push([vp.tag + ': buyer names are not remembered by the browser', await page.evaluate(() => document.getElementById('cname').getAttribute('autocomplete') === 'off' && document.getElementById('cphone').getAttribute('autocomplete') === 'off')]);
    await page.evaluate(() => document.getElementById('instBox').scrollIntoView({ block: 'center' }));
    t.push([vp.tag + ': nothing overflows in the sale form (' + await over() + ')', !(await over()).length]);
    await page.screenshot({ path: SHOT + '/tbs-b455-installments-' + vp.tag + '.png' });
    posted.length = 0;
    await page.click('#saveSale'); await page.waitForTimeout(1500);
    const sale = posted.find(p => p.action === 'sell') || {}, ip = posted.find(p => p.action === 'instSet') || {};
    t.push([vp.tag + ': the plan is saved with the sale (' + JSON.stringify(ip.dates) + ')', ip.id === sale.saleId && ip.dates && ip.dates.length === 3 && ip.amt === 10 && !ip.email && ip.contactId === 'rocco@example.com' && ip.contactPhone === '+48 600 111 222']);
    await page.click('#paySeg [data-pay="none"]').catch(() => {});
    // Pending: the box shows too.
    await page.evaluate(b => saleModal({ bookId: b, loc: 'ev_k' }), books[0].id); await page.waitForTimeout(500);
    await page.evaluate(() => { const s = document.getElementById('specBox'); if (s) s.open = true; });
    await page.click('#paySeg [data-pay="none"]');
    t.push([vp.tag + ': …and for Payment Pending', await page.evaluate(() => document.getElementById('instBox').style.display === 'block')]);
    await page.evaluate(() => closeModal());
    // Sub-warehouses: the message.
    await page.evaluate(wh => transferStockModal({ fromLoc: wh, toLoc: wh, split: true }), WH); await page.waitForTimeout(1000);
    t.push([vp.tag + ': + Sub-Warehouse says books must be in stock first', /There must be books in stock before you can transfer them into sub-warehouses\. If you have books in transit, please wait until you accept the original inventory\./.test(await page.textContent('#modal'))]);
    t.push([vp.tag + ': nothing overflows in Sub-Warehouses (' + await over() + ')', !(await over()).length]);
    await page.evaluate(() => closeModal());
    t.push([vp.tag + ': no page errors (' + errors.slice(0, 2) + ')', !errors.length]);
    await page.close();
  }
  // The payment page.
  const chk = r => { if (!r.ok) console.log('SETUP', r.error); return r; };
  chk(m.call({ action: 'sell', saleId: 'IP1', season: SA, location: WH, bookId: books[0].id, legs: [{ type: 'Cash', cur: 'PLN', amt: 10 }], dueamt: 30, duecur: 'PLN', name: 'Bhakta Tom', phone: '+48 700', override: true }));
  chk(m.call({ action: 'qrSave', scope: 'SEASON', season: SA, rows: [{ label: 'PayPal', caption: 'Poland', src: 'data:image/svg+xml,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="200" height="200"><rect width="200" height="200" fill="#000"/></svg>') }] }));
  const day = n => new Date(Date.now() + n * 864e5).toISOString().slice(0, 10);
  chk(m.call({ action: 'instSet', id: 'IP1', season: SA, location: WH, contactId: 'rocco@example.com', contact: 'Rocco', contactPhone: '+48 600', amt: 10, cur: 'PLN', dates: [day(-1), day(30), day(60)] }));
  const tok = (m.call({ action: 'getState' }).state.instPlans || []).find(x => x.id === 'IP1').token;
  for (const vp of [{ width: 1150, height: 900, tag: '1150' }, { width: 390, height: 844, tag: '390' }]) {
    const pg = await browser.newPage({ viewport: { width: vp.width, height: vp.height } });
    await pg.route('**/*', route => {
      const url = route.request().url();
      if (url.startsWith('http://app.test/')) {
        const rel = new URL(url).pathname.replace(/^\/+/, '');
        if (rel === 'config.js') return route.fulfill({ status: 200, contentType: 'text/javascript', body: fs.readFileSync(path.join(__dirname, 'config.test.js'), 'utf8').replace('CLASSIC_ADMIN: true', 'CLASSIC_ADMIN: false, PRACTICE_URL: "https://script.google.com/macros/s/TEST/exec"') });
        return route.fulfill({ status: 200, body: fs.readFileSync(path.join(ROOT, rel)), contentType: 'text/html' });
      }
      const p = JSON.parse(route.request().postData() || '{}');
      const r = p.action === 'payInfo' ? m.ev('payInfo_(' + JSON.stringify(p.t) + ', ' + JSON.stringify(day(0)) + ')') : null;
      return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(r ? { ok: true, result: r } : { ok: false, error: 'This payment link is no longer in use.' }) });
    });
    await pg.goto('http://app.test/pay.html?practice&t=' + tok); await pg.waitForTimeout(1200);
    const txt = await pg.textContent('#pay');
    t.push([vp.tag + ': the payment page shows what is owed, the installment due, cash contact and the QR', /Still owed: 30 PLN/.test(txt) && /Installment 1 of 3 is due now: 10 PLN/.test(txt) && /Rocco, \+48 600/.test(txt) && await pg.$$eval('.qr img', i => i.length) === 1]);
    t.push([vp.tag + ': nothing overflows on the payment page', await pg.evaluate(() => ![...document.querySelectorAll('body *')].some(e => e.getBoundingClientRect().right > innerWidth + 1))]);
    await pg.screenshot({ path: SHOT + '/tbs-b455-paypage-' + vp.tag + '.png', fullPage: true });
    await pg.goto('http://app.test/pay.html?practice&t=nope'); await pg.waitForTimeout(800);
    t.push([vp.tag + ': a wrong link says so', /no longer in use/.test(await pg.textContent('#pay'))]);
    await pg.close();
  }
  await browser.close();
  let fails = 0;
  t.forEach(([name, ok]) => { if (!ok) fails++; console.log((ok ? '  ✓ ' : '  ✗ ') + name); });
  console.log(fails ? fails + ' FAILED' : 'browser-b455: all ' + t.length + ' passed');
  process.exit(fails ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
