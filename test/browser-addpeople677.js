/* Optional, needs Playwright + Chromium: node test/browser-addpeople677.js   (SHOT=folder for pictures; live, PRACTICE=1 for practice)
   b677 (Gita, 28 Dec 2026): App Access: add someone with no role, several at once with "Did you mean?", phone numbers into
   their Profiles, and the welcome page. iPhone, Android and desktop sizes, against the real server code. Made-up people. */
const { chromium } = (()=>{ try{ return require('playwright'); }catch(e){ return require(require('child_process').execSync('npm root -g').toString().trim()+'/playwright'); } })();
const fs = require('fs'), path = require('path'), ROOT = path.join(__dirname, '..'), SHOT = process.env.SHOT || '', PRACTICE = !!process.env.PRACTICE;
require('child_process').execFileSync(process.execPath, [path.join(ROOT, 'server', 'build.cjs')], { stdio: 'ignore' });
const LIST = `Name, Email, Phone, Role, Place
1. Radha Dasi, radha.dasi@gmail.com, +91 98765 43210, Seller, Rome
Mohan Das <mohan@gmial.com> 9876500011
Krishna Priya; kpriya@yahoo.com; regionl selr; Itly
priya at gmail dot com - Priya Devi - Event lead - Krakow
Amy Smith, amy.smith@gmail.com
Vrinda Devi seller rome vrinda@gmail.com
Tarangini Vrindavaneshvari Devi Dasi\ttarangini.vrindavaneshvari.devidasi.longaddress@googlemail.com\t00393331234567
No Address Das, +44 7700 900123`;
(async () => {
  const { DatabaseSync } = require('node:sqlite'), { makeServer } = await import(path.join(ROOT, 'server', 'src', 'core.js'));
  const browser = await chromium.launch(), t = [];
  const run = async z => {
    const db = new DatabaseSync(':memory:'), sql = (s, ...p) => { const st = db.prepare(s); return /^\s*select/i.test(s) ? st.all(...p) : (st.run(...p), []); };
    const srv = makeServer({ exec: sql, timeZone: 'UTC', practice: PRACTICE, fetchImpl: async () => { throw new Error('offline'); }, googleClientId: 'c', adminEmails: 'owner@example.com' });
    for (const [s, e] of [['own', 'owner@example.com'], ['nila', 'nila@gmail.com']]) sql('INSERT INTO session (token, email, exp, made) VALUES (?, ?, ?, ?)', s, e, Date.now() + 864e5, Date.now());
    const ask = async p => JSON.parse(await srv.request({ postData: { contents: JSON.stringify(p) } })), O = p => ask(Object.assign({}, p, { s: 'own' }));
    const SA = (await O({ action: 'getState' })).state.activeSeason, ck = (s, ok, why) => t.push([z.tag + ': ' + s + (ok ? '' : ' ' + JSON.stringify(why)), !!ok]);
    for (const [r, n] of [['rg_it', 'Italy'], ['rg_pl', 'Poland']]) await O({ action: 'createRegion', season: SA, regionId: r, whLoc: 'wh' + r, name: n, currencies: 'EUR,USD' });
    await O({ action: 'createEvent', season: SA, eventId: 'ev_r', name: 'Rome', regionId: 'rg_it' });
    await O({ action: 'createEvent', season: SA, eventId: 'ev_k', name: 'Krakow Ratha-yatra Festival in the Main Market Square', regionId: 'rg_pl' });
    await O({ action: 'peopleSetDetails', email: 'owner@example.com', name: 'Gita Govinda', phone: '+91 9000000001' });
    await O({ action: 'peopleAdd', email: 'amy@example.com', name: 'Amy Smith', role: 'RL', placeId: 'rg_it' });
    const people = async () => (await O({ action: 'peopleList' })).result.people, who = async e => (await people()).find(p => p.email === e) || { grants: [] };
    let CID = '';
    const page = await browser.newPage({ viewport: { width: z.w, height: z.h }, deviceScaleFactor: 2, hasTouch: z.w < 700, isMobile: z.w < 700 }), errors = [];
    page.setDefaultTimeout(5000); page.on('pageerror', e => errors.push(e.message)); page.on('dialog', d => { errors.push('dialog ' + d.message()); d.accept(); });
    await page.route('**/*', async route => { const url = route.request().url();
      if (url.startsWith('http://app.test/')) { const rel = new URL(url).pathname.replace(/^\/+/, '') || 'index.html', f = path.join(ROOT, rel === 'config.js' ? 'test/config.test.js' : rel);
        return fs.existsSync(f) && fs.statSync(f).isFile() ? route.fulfill({ status: 200, body: fs.readFileSync(f), contentType: f.endsWith('.html') ? 'text/html' : f.endsWith('.js') ? 'text/javascript' : undefined }) : route.fulfill({ status: 404, body: '' }); }
      if (route.request().method() === 'POST') { let q = {}; try { q = JSON.parse(route.request().postData() || '{}'); } catch (e) {} return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(await ask(q)) }); }
      return route.fulfill({ status: 204, body: '' }); });
    await page.route('**/config.js', r => r.fulfill({ status: 200, contentType: 'text/javascript', body: "window.TBS_CONFIG = { APPS_SCRIPT_URL: 'http://api.test/', PRACTICE_URL: 'http://api.test/', GOOGLE_CLIENT_ID: '" + CID + "', PRABHUPADA_IMG: 'Srila_Prabhupada.jpeg', GURUDEVA_IMG: 'Gurudeva.jpeg', AUTO_REFRESH_SECONDS: 600, CLASSIC_ADMIN: true };" }));
    await page.goto('http://app.test/index.html' + (PRACTICE ? '?practice' : '')); await page.waitForTimeout(1200);
    await page.evaluate(async () => { CONFIG.GOOGLE_CLIENT_ID = 'c'; SESSION.set('own'); ME = (await post({ action: 'me' })).result; STATE = (await post({ action: 'getState' })).state;
      STATE.shipments = (STATE.shipments || []).concat([{ id: 'sx', receiver: 'Bina Dasi', receiverPhone: '+91 9811122233', carriers: [], items: [] }]);
      const was = contactsAll; contactsAll = () => was().concat([{ name: 'Bina Dasi', phone: '+91 9811122233', mail: '' }, { name: 'Vrinda Devi', phone: '+39 3331112223', mail: '' }]); await peopleModal(); });
    await page.waitForTimeout(500);
    const spill = () => page.evaluate(() => [...document.querySelectorAll('#modal *, .sure-ov .modal *, #noAccess *')].filter(e => { const r = e.getBoundingClientRect(); return r.width && (r.right > innerWidth + 1 || r.left < -1 || (e.matches('.pa-say,.lr-row,.btn,.hint,.lr-typed') && e.scrollWidth > e.clientWidth + 1)); }).map(e => e.className || e.tagName).slice(0, 5));
    const seen = sel => page.locator(sel).first().evaluate(e => { e.scrollIntoView({ block: 'nearest' }); const r = e.getBoundingClientRect(), h = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); return !!h && (h === e || e.contains(h)); });
    const shot = async s => { if (SHOT) await page.screenshot({ path: `${SHOT}/${s}-${z.w}.png` }); };
    const pick = async (id, q) => { await page.click(`#${id} .pp-in`); await page.fill(`#${id} .pp-in`, q); await page.waitForTimeout(80); await page.locator(`#${id} .pp-row:not(.pp-head)`, { hasText: q === 'Seller' ? /^Seller$/ : q }).first().click(); await page.waitForTimeout(250); };
    // One person, no role; the number comes from Saved Contacts.
    await page.fill('#pplEmail', 'bina@gmial.com'); await page.fill('#pplName', 'Bina Dasi');
    ck('a number in Saved Contacts fills in', /9811122233/.test(await page.evaluate(() => document.querySelector('#pplPhone').value)));
    await pick('pplRoleC', 'No role yet');
    let s = await spill(); await page.locator('#pplAdd').scrollIntoViewIfNeeded(); await shot('form');
    ck('no role: Where goes, the button says Add to the app', !s.length && await page.evaluate(() => !document.querySelector('#pplPlace').closest('.field').offsetParent && document.querySelector('#pplAdd').textContent === 'Add to the app') && await seen('#pplAdd'), s);
    await page.click('#pplAdd'); await page.waitForTimeout(400); await shot('one');
    ck('one person: Did you mean bina@gmail.com?', /Did you mean bina@gmail\.com/.test(await page.textContent('.pa-ov')));
    await page.click('.pa-ov [data-payes]'); await page.click('.pa-ov [data-pa-do="all"]'); await page.waitForTimeout(500);
    let p = await who('bina@gmail.com'); ck('added, with the number on their Profile', p.grants[0] && p.grants[0].noRole && /9811122233/.test(p.phone) && !(await page.$('.pa-ov')), p);
    s = await spill(); ck('listed first, under No role yet', !s.length && await page.evaluate(() => document.querySelector('#modal .ppl-loc').textContent === 'No role yet'), s);
    await page.click('#modal .cta-line[data-email="bina@gmail.com"]'); await page.waitForTimeout(80); await page.evaluate(() => document.querySelector('.ppl-c.open').scrollIntoView({ block: 'center' })); await shot('list'); s = await spill();
    ck('opened: Edit, Delete, Give a role', !s.length && await seen('.ppl-c.open [data-ppl="remove"]') && await seen('.ppl-c.open .ppl-acts [data-ppl="rename"]') && /Give a role/.test(await page.textContent('.ppl-c.open')), s);
    // The list
    await page.click('#pplBulkOpen'); await page.fill('#pplPaste', LIST); await page.locator('#pplBulkGo').scrollIntoViewIfNeeded(); s = await spill(); await shot('paste');
    ck('the batch box fits', !s.length && await seen('#pplBulkGo') && await seen('.sp-csv'), s);
    await page.click('#pplBulkGo'); await page.waitForTimeout(500);
    const rows = await page.evaluate(() => [...document.querySelectorAll('.pa-ov [data-pa]')].map(e => ({ n: e.querySelector('[data-paf="name"]').value, e: e.querySelector('[data-paf="email"]').value, p: e.querySelector('[data-paf="phone"]').value, r: e.querySelector('[id^="paR"] .pp-in').value, w: (e.querySelector('[id^="paW"] .pp-in') || {}).value || '', say: e.querySelector('.pa-say').innerText.replace(/\s+/g, ' ') })));
    if (z.w === 390) console.log(rows.map(r => JSON.stringify(r)).join('\n'));
    const R = (i, o) => Object.keys(o).every(k => o[k] instanceof RegExp ? o[k].test(rows[i][k]) : rows[i][k] === o[k]);
    ck('8 people read, the heading line left out', rows.length === 8, rows.length);
    ck('a tidy line needs no question', R(0, { n: 'Radha Dasi', e: 'radha.dasi@gmail.com', p: /98765 43210/, r: 'Seller', w: /^Rome/, say: '' }), rows[0]);
    ck('gmial: Did you mean, and +91 is said', R(1, { n: 'Mohan Das', p: /^\+91 9876500011/, r: 'No role yet', say: /Did you mean mohan@gmail\.com.*\+91/ }), rows[1]);
    ck('a misspelt role and place are worked out and asked about', R(2, { n: 'Krishna Priya', r: 'Regional Seller', w: /^Italy/, say: /Did you mean Regional Seller.*Did you mean Italy/ }), rows[2]);
    ck('"priya at gmail dot com" and part of a long place name', R(3, { n: 'Priya Devi', e: 'priya@gmail.com', r: 'Event Lead', w: /^Krakow/ }), rows[3]);
    ck('same name as someone in the app: Did you mean Amy Smith', R(4, { say: /Did you mean Amy Smith \(amy@example\.com\), already in the app/ }), rows[4]);
    ck('no commas at all; number from Saved Contacts', R(5, { n: 'Vrinda Devi', e: 'vrinda@gmail.com', r: 'Seller', w: /^Rome/, p: /3331112223/ }), rows[5]);
    ck('tabs, 00 for +', R(6, { e: /googlemail\.com$/, p: /^\+39 3331234567/, say: '' }), rows[6]);
    ck('no address: says so', R(7, { n: 'No Address Das', say: /Type their Google address/ }), rows[7]);
    s = await spill(); await shot('review'); if (SHOT) { await page.evaluate(() => document.querySelector('[data-pa="2"]').scrollIntoView({ block: 'center' })); await shot('review2'); await page.evaluate(() => document.querySelector('[data-pa="6"]').scrollIntoView({ block: 'center' })); await shot('review3'); }
    ck('nothing spills, every bottom button in sight', !s.length && await seen('[data-pa-do="no"]') && await seen('[data-pa-do="some"]') && await seen('[data-pa-do="all"]'), s);
    const n0 = (await people()).length;
    await page.click('[data-pa-do="all"]'); await page.waitForTimeout(200);
    ck('Approve all waits for the answers', /Mohan Das: Answer/.test(await page.textContent('.pa-ov .lr-err')) && (await people()).length === n0, await page.textContent('.pa-ov .lr-err'));
    await page.click('[data-pa="1"] [data-payes]'); await page.click('[data-pa="4"] [data-pano]'); await page.click('[data-pa="7"] .lr-tick');
    await page.click('[data-pa="6"] [data-paf="name"]'); await page.keyboard.type('X'); await page.keyboard.press('Backspace');
    ck('typing keeps its place', await page.evaluate(() => document.activeElement.dataset.paf === 'name'));
    if (z.w < 700) { await page.setViewportSize({ width: z.w, height: z.h - 260 }); await page.waitForTimeout(150); ck('keypad up: the buttons stay in sight', await seen('[data-pa-do="some"]') && await seen('[data-pa-do="all"]')); await page.setViewportSize({ width: z.w, height: z.h }); }
    ck('the count follows the ticks', /\(7\)/.test(await page.textContent('[data-pa-do="some"]')), await page.textContent('[data-pa-do="some"]'));
    await page.click('[data-pa-do="some"]'); await page.waitForTimeout(700);
    p = await who('mohan@gmail.com'); ck('seven added at once', (await people()).length === n0 + 7 && p.grants[0].noRole && /9876500011/.test(p.phone) && (await who('priya@gmail.com')).grants[0].role === 'EL', (await page.$('.pa-ov')) ? await page.textContent('.pa-ov .lr-err') : p);
    ck('the box is empty again, the list drawn', await page.evaluate(() => document.querySelector('#pplPaste').value === '' && /Mohan Das/.test(document.querySelector('#modal').innerText)));
    await O({ action: 'undoLast', season: SA }); ck('one \u21b6 takes the whole list back', (await people()).length === n0);
    // Give a role with the pencil
    await page.evaluate(() => peopleModal()); await page.waitForTimeout(400); await page.locator('.ppl-pen[data-email="bina@gmail.com"]').first().click(); await page.waitForTimeout(200); s = await spill(); await shot('edit');
    ck('\u270e opens with No role yet', !s.length && await page.evaluate(() => document.querySelector('#pdR0 .pp-in').value === 'No role yet'), s);
    await pick('pdR0', 'Seller'); await pick('pdW0', 'Rome'); await page.click('[data-pdgo="1"]'); await page.waitForTimeout(400);
    p = await who('bina@gmail.com'); ck('given a role there', p.grants.length === 1 && p.grants[0].role === 'S', p);
    // Welcome page
    await O({ action: 'peopleAdd', email: 'nila@gmail.com', name: 'Nila' });
    await page.evaluate(() => { SESSION.set('nila'); localStorage.setItem('x', '1'); }); await page.evaluate(async () => { closeModal(); try { await post({ action: 'getState' }); } catch (e) {} }); await page.waitForTimeout(300);
    const w = await page.evaluate(() => (document.querySelector('#noAccess') || {}).innerText || ''); s = await spill(); await shot('welcome');
    ck('the welcome page, in her words', /Haribol!\s+Thank you for service\. You are registered to use the app, but have not yet been assigned a role\.\s+If you know your role, please get in touch with Gita Govinda on WhatsApp: \+91 9000000001\.\s+They would be happy to add your role\./.test(w) && !s.length && await seen('#naOut') && await page.getAttribute('#noAccess a', 'href') === 'https://wa.me/919000000001', [w, s]);
    // The app really opened by someone with no role: only the welcome page, then the app once they have one.
    CID = 'c'; await page.reload(); await page.waitForTimeout(6000);
    const open = await page.evaluate(() => { const b = document.querySelector('#noAccess'), r = b && b.getBoundingClientRect(); return { t: b ? b.innerText.slice(0, 8) : '', boot: document.documentElement.classList.contains('app-boot'), full: !!r && r.width >= innerWidth && r.height >= innerHeight, top: !!b && b.contains(document.elementFromPoint(innerWidth / 2, innerHeight / 2)) }; }); await shot('opened');
    ck('opening the app with no role: the welcome page, over everything', open.t === 'Haribol!' && open.full && open.top && !open.boot, open);
    await O({ action: 'peopleAdd', email: 'nila@gmail.com', role: 'S', placeId: 'ev_r' }); await page.click('#noAccess .btn-primary'); await page.waitForTimeout(3000);
    ck('given a role, Try again opens the app', !(await page.$('#noAccess')) && await page.evaluate(() => !!STATE && ME.grants[0].role === 'S'));
    ck('no errors', !errors.length, errors); await page.close();
  };
  for (const z of [{ tag: 'iPhone SE', w: 320, h: 568 }, { tag: 'Android', w: 360, h: 740 }, { tag: 'iPhone', w: 390, h: 844 }, { tag: 'desktop', w: 1280, h: 900 }]) await run(z).catch(e => t.push([z.tag + ' STOPPED ' + e.message.slice(0, 600), false]));
  await browser.close(); t.forEach(([n, ok]) => console.log((ok ? 'PASS ' : 'FAIL ') + n));
  const bad = t.filter(x => !x[1]).length; console.log(bad ? bad + ' failed' : 'all ' + t.length + ' passed'); process.exitCode = bad ? 1 : 0;
})().catch(e => { console.error('STOPPED', e); process.exit(1); });
