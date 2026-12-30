/* Optional, needs Playwright + Chromium: node test/browser-bnote492.js
   b492 (practice): Build Notes. App Development › 📝 Build Notes for App Developers only; add a note with
   screenshots, edit it, mark it built, delete and put back; 📝 To Build Notes on an App Improvement in the 🔔
   and in Help Requests. Nothing overflows at 1150 and 390, with long words and ₹ / ₫ numbers. */
const { chromium } = (()=>{ try{ return require('playwright'); }catch(e){ return require(require('child_process').execSync('npm root -g').toString().trim()+'/playwright'); } })();
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..');
const m = require(ROOT + '/test/mini.js');
m.init();
global.Utilities.getUuid = () => Math.random().toString(36).slice(2, 10) + Math.random().toString(36).slice(2, 10) + '-0000-0000';
const st = m.call({ action: 'getState' }).state;
const WHO = { role: 'admin' };
const LONG = 'Krakow Ratha-yatra Festival in the Main Market Square: the Transfer Stock window cannot be found from the sales screen';
const FIRST = 'What isn’t working or could be improved?\n' + LONG + '\n\nThe issue in detail:\nOn my phone I have to open three menus. [📎n_shot0001]\n\nProposed solution:\nPut a ⇄ button beside 📚 Sell, worth ₹1,23,45,678.90 or 1.234.567.890 ₫ of time a month.';
const EXTRA = [
  { key: 'sup:u1', group: 'req', kind: 'support', loc: '', id: 'u1', at: Date.now(), by: 'Bhaktivinoda Thakura Dasa Brahmacari', place: 'App Improvement', upg: true, help: true,
    lines: ['About: App Upgrades', 'Asked from: App Improvement'], text: 'Bhaktivinoda Thakura Dasa Brahmacari sent an App Improvement: “' + LONG + '”.',
    byPhone: '+48 600 111 222', byEmail: 'bhaktivinoda.thakura.dasa@example.com', subject: LONG,
    chat: [{ by: 'Bhaktivinoda Thakura Dasa Brahmacari', at: Date.now() - 3600e3, text: FIRST, mine: false }] },
  { key: 'sup:s1', group: 'req', kind: 'support', loc: '', id: 's1', at: Date.now(), by: 'Elena', place: 'Books in Transit', help: true,
    lines: ['About: A shipment'], text: 'Elena has asked you for help: “Box missing”.', subject: 'Box missing',
    chat: [{ by: 'Elena', at: Date.now() - 3600e3, text: 'Two books are missing', mine: false }] }];
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64');
const SHOT = process.env.SHOT || '/tmp';
const NOTE = 'On the Rome Festival sales screen the total in ₹1,23,45,678.90 and 1.234.567.890 ₫ runs off the card; Krakow-Ratha-yatra-Festival-in-the-Main-Market-Square also wraps badly. Please make it fit.';
(async () => {
  const browser = await chromium.launch();
  const t = [];
  for (const vp of [{ width: 1150, height: 900, tag: '1150' }, { width: 390, height: 844, tag: '390' }]) {
    const posted = [];
    let NOTES_ = [{ id: 'bnA', at: Date.now() - 86400e3, by: 'Gita Govinda', byId: 'gita@example.com', text: 'App Improvement from Bhaktivinoda Thakura Dasa Brahmacari:\n' + FIRST, status: 'open', src: 'u0', srcBy: 'Bhaktivinoda Thakura Dasa Brahmacari', editedAt: 0, doneAt: 0, doneBy: '' },
      { id: 'bnB', at: Date.now() - 2 * 86400e3, by: 'Gita Govinda', byId: 'gita@example.com', text: 'Done one', status: 'built', src: '', srcBy: '', editedAt: 0, doneAt: Date.now() - 3600e3, doneBy: 'Gita Govinda' }];
    const page = await browser.newPage({ viewport: { width: vp.width, height: vp.height }, deviceScaleFactor: 2 });
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    await page.route('**/*', async route => {
      const url = route.request().url();
      const ok = r => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ ok: true, result: r }) });
      if (url.includes('script.google.com')) {
        let p = {}; try { p = JSON.parse(route.request().postData() || '{}'); } catch (e) {}
        if (p.action === 'notices') { m.ev('sheetMemoClear_()'); return ok({ items: EXTRA.concat(m.ev('noticesFor_(' + JSON.stringify(WHO) + ', "U", "")')), mail: '', mine: [] }); }
        if (p.action === 'supportList') return ok({ forMe: [Object.assign({}, EXTRA[0], { id: 'sup:u1', status: 'open' })], mine: [], passed: [] });
        if (p.action === 'noteFilePut') { posted.push({ action: p.action, id: p.id, name: p.name }); return ok(p.id); }
        if (p.action === 'noteFileGet') return ok({ name: 'screenshot.png', mime: 'image/png' });
        if (p.action === 'buildNotes') return ok(NOTES_);
        if (p.action === 'buildNoteSave') { posted.push(p);
          if (p.isNew) { const had = p.src && NOTES_.find(n => n.src === p.src); if (had) return ok(had.id);
            NOTES_ = [{ id: p.id, at: Date.now(), by: 'Gita Govinda', text: p.text, status: 'open', src: p.src || '', srcBy: p.srcBy || '' }].concat(NOTES_); return ok(p.id); }
          const n = NOTES_.find(x => x.id === p.id); if (p.text !== undefined) { n.text = p.text; n.editedAt = Date.now(); } if (p.status) n.status = p.status; return ok(p.id); }
        if (/^push|setMyPref|peopleDir/.test(p.action)) return ok(null);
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
    const over = () => page.evaluate(() => [...document.querySelectorAll('#modal, #modal *, .sure-ov .modal, .sure-ov .modal *, .sidenav, .sidenav *')]
      .filter(el => { const r = el.getBoundingClientRect(); if (!r.width) return false;
        return r.right > innerWidth + 1 || r.left < -1 || (el.scrollWidth > el.clientWidth + 1 && !/auto|scroll/.test(getComputedStyle(el).overflowX) && !/^(INPUT|SELECT|TEXTAREA)$/.test(el.tagName)); })
      .map(el => (el.id || el.tagName + '.' + String(el.className)).slice(0, 40)).slice(0, 6));
    await page.goto('http://app.test/index.html?practice'); await page.waitForTimeout(2500);
    // Universal but not an App Developer: nothing.
    await page.evaluate(() => { ME = { email: 'uma@example.com', name: 'Uma', prefs: {}, universal: true, appDev: false, grants: [] };
      CONFIG.GOOGLE_CLIENT_ID = CONFIG.GOOGLE_CLIENT_ID || 'test-client'; SESSION.set('test-session'); });
    await page.evaluate(() => goTo('region', STATE.regions[0].regionId)); await page.waitForTimeout(800);
    t.push([vp.tag + ': Universal (not an App Developer) has no Build Notes in the menu', !(await page.$('#sideNav [data-act="buildnotes"]'))]);
    // An App Developer.
    await page.evaluate(() => { ME = { email: 'gita@example.com', name: 'Gita Govinda', prefs: {}, universal: true, appDev: true, grants: [] }; bellDraw(); });
    await page.evaluate(() => goTo('region', STATE.regions[0].regionId)); await page.waitForTimeout(800);
    const menu = await page.evaluate(() => { const b = document.querySelector('#sideNav [data-act="buildnotes"]'); const g = b && b.closest('.sn-group');
      return { has: !!b, text: b ? b.textContent.trim() : '', sec: g ? g.dataset.sec : '' }; });
    t.push([vp.tag + ': App Development › 📝 Build Notes (' + menu.text + ', ' + menu.sec + ')', menu.has && /📝\s*Build Notes/.test(menu.text) && menu.sec === 'dev']);
    t.push([vp.tag + ': the menu row fits', await page.evaluate(() => { snShow(true); const b = document.querySelector('#sideNav [data-act="buildnotes"]');
      const ok = !!b && b.scrollWidth <= b.clientWidth + 1 && b.getBoundingClientRect().right <= innerWidth + 1; snShow(false); return ok; })]);
    await page.evaluate(() => buildNotesOpen()); await page.waitForTimeout(800);
    const tabs = await page.$$eval('.bn-body .nt-tab', bs => bs.map(b => b.textContent.trim()));
    t.push([vp.tag + ': To Build / Built / Deleted (' + tabs.join(' | ') + ')', /^To Build\s*1$/.test(tabs[0]) && tabs[1] === 'Built' && tabs[2] === 'Deleted']);
    t.push([vp.tag + ': an App Improvement already in shows whose it was', await page.evaluate(() => /from an App Improvement by Bhaktivinoda/.test(document.querySelector('[data-bn="bnA"] .nt-meta').textContent))]);
    t.push([vp.tag + ': …its screenshot as a chip', !!(await page.$('[data-bn="bnA"] .nf-chip'))]);
    // b514: no Add button: what is written saves itself.
    t.push([vp.tag + ': b514: no Add button, nothing saved while the box is empty', !(await page.$('[data-act="bnadd"]')) && !posted.some(p => p.action === 'buildNoteSave' && p.isNew)]);
    await page.setInputFiles('.bn-new input[type="file"]', [{ name: 'screen1.png', mimeType: 'image/png', buffer: PNG }, { name: 'screen2.png', mimeType: 'image/png', buffer: PNG }]);
    await page.waitForTimeout(1200);
    t.push([vp.tag + ': two screenshots added, shown as chips', await page.$$eval('.bn-new .nf-chips .nf-chip', c => c.length) === 2]);
    await page.fill('#bnNew', (await page.$eval('#bnNew', x => x.value)) + ' ' + NOTE);
    t.push([vp.tag + ': nothing overflows while writing (' + await over() + ')', !(await over()).length]);
    await page.screenshot({ path: SHOT + '/tbs-b492-write-' + vp.tag + '.png' });
    await page.waitForTimeout(2400);
    const add = posted.find(p => p.action === 'buildNoteSave' && p.isNew) || {};
    t.push([vp.tag + ': b514: saved by itself as a new note with the screenshots', /\[📎n_[a-z0-9]+\].*\[📎n_[a-z0-9]+\].*Please make it fit/.test(add.text || '') && /Saved/.test(await page.$eval('[data-bnst]', e => e.textContent))]);
    t.push([vp.tag + ': b514: the note is at the top of To Build', await page.evaluate(id => (document.querySelector('.bn-list .bn-item') || {}).dataset.bn === id, add.id)]);
    await page.type('#bnNew', ' Thanks.'); await page.waitForTimeout(2400);
    t.push([vp.tag + ': b514: more words change the same note, not a new one', posted.filter(p => p.action === 'buildNoteSave' && p.isNew).length === 1 && posted.some(p => p.id === add.id && !p.isNew && /Thanks\.( \[📎n_[a-z0-9]+\])*$/.test(p.text || '')   /* b718 (#231): the screenshot codes, hidden from the box, stay at its end */)]);
    await page.click('[data-act="bnnext"]'); await page.waitForTimeout(300);
    t.push([vp.tag + ': b514: ＋ New note empties the box', await page.$eval('#bnNew', x => x.value) === '']);
    t.push([vp.tag + ': nothing overflows in the list (' + await over() + ')', !(await over()).length]);
    await page.screenshot({ path: SHOT + '/tbs-b492-list-' + vp.tag + '.png' });
    // Edit, mark built, delete, put back.
    await page.click(`[data-bn="${add.id}"] [data-act="bnedit"]`); await page.waitForTimeout(200);
    await page.fill(`textarea[data-bnin="${add.id}"]`, 'Shorter: fit the Rome total');
    t.push([vp.tag + ': nothing overflows while editing (' + await over() + ')', !(await over()).length]);
    await page.click(`[data-bn="${add.id}"] [data-act="bndone"]`); await page.waitForTimeout(900);
    t.push([vp.tag + ': edited', posted.some(p => p.id === add.id && /^Shorter: fit the Rome total( \[📎n_[a-z0-9]+\])*$/.test(p.text || ''))   /* b718 (#231): an edit keeps the note's screenshots */ && /Shorter/.test(await page.$eval(`[data-bn="${add.id}"] .bn-tx`, e => e.textContent))]);
    await page.click(`[data-bn="${add.id}"] [data-act="bnset"][data-st="built"]`); await page.waitForTimeout(700);
    t.push([vp.tag + ': marked built: gone from To Build', posted.some(p => p.id === add.id && p.status === 'built') && !(await page.$(`[data-bn="${add.id}"]`))]);
    await page.click('[data-act="bntab"][data-tab="built"]'); await page.waitForTimeout(200);
    t.push([vp.tag + ': …and under Built, with Back to To Build', !!(await page.$(`[data-bn="${add.id}"] [data-st="open"]`))]);
    await page.click('[data-act="bntab"][data-tab="open"]'); await page.waitForTimeout(200);
    await page.click('[data-bn="bnA"] [data-act="bnset"][data-st="deleted"]'); await page.waitForTimeout(700);
    await page.click('[data-act="bntab"][data-tab="deleted"]'); await page.waitForTimeout(200);
    t.push([vp.tag + ': deleted is kept under Deleted, with Put back', !!(await page.$('[data-bn="bnA"] [data-st="open"]'))]);
    await page.evaluate(() => bnClose()); await page.waitForTimeout(300);
    // b514: 📝 beside ? in any window opens Build Notes over it, and the window stays.
    await page.evaluate(() => peopleModal ? openModal(mHead('Some window') + '<div class="m-body">x</div>') : 0); await page.waitForTimeout(300);
    const pen = await page.$('#modal h3 .bn-hlp');
    t.push([vp.tag + ': b514: 📝 in a window\'s heading', !!pen]);
    if (pen) { await pen.click(); await page.waitForTimeout(600); }
    t.push([vp.tag + ': b514: Build Notes over it, the window still open', await page.evaluate(() => !!document.getElementById('bnOv') && /Some window/.test(document.querySelector('#modal h3').textContent) && document.getElementById('overlay').classList.contains('show'))]);
    await page.evaluate(() => bnClose()); await page.waitForTimeout(300);
    t.push([vp.tag + ': b514: closing Build Notes leaves the window', await page.evaluate(() => !document.getElementById('bnOv') && /Some window/.test(document.querySelector('#modal h3').textContent))]);
    t.push([vp.tag + ': b514: 📝 at the top of the page too', await page.evaluate(() => { const b = document.getElementById('bnBtn'); return !!b && b.style.display !== 'none'; })]);
    await page.evaluate(() => closeModal());
    // 📝 To Build Notes from the 🔔 App Upgrades card.
    await page.evaluate(() => { NOTES.at = 0; bellModal(); }); await page.waitForTimeout(1500);
    await page.evaluate(() => { const d = document.querySelector('#ntBody details[data-key="sup:u1"]'); d.open = true; d.scrollIntoView({ block: 'start' }); });
    await page.waitForTimeout(400);
    const b = await page.$('#ntBody details[data-key="sup:u1"] [data-act="tobnote"]');
    t.push([vp.tag + ': the 🔔 App Improvement has 📝 To Build Notes', !!b]);
    t.push([vp.tag + ': nothing overflows in the 🔔 (' + await over() + ')', !(await over()).length]);
    await page.screenshot({ path: SHOT + '/tbs-b492-bell-' + vp.tag + '.png' });
    if (b) { await b.click(); await page.waitForTimeout(800); }
    const fb = posted.filter(p => p.action === 'buildNoteSave' && p.src === 'u1');
    t.push([vp.tag + ': it goes in with the three answers and screenshot, saying whose', fb.length === 1 && /^App Improvement from Bhaktivinoda Thakura Dasa Brahmacari:\nWhat isn’t working[\s\S]*\[📎n_shot0001\][\s\S]*Proposed solution:/.test(fb[0].text) && fb[0].srcBy === 'Bhaktivinoda Thakura Dasa Brahmacari']);
    t.push([vp.tag + ': the button then says it is in', await page.evaluate(() => /In Build Notes/.test((document.querySelector('#ntBody details[data-key="sup:u1"] [data-act="tobnote"]') || {}).textContent || ''))]);
    // …and from Support › Help Requests.
    await page.evaluate(() => { closeModal(); helpReqsOpen(); }); await page.waitForTimeout(900);
    t.push([vp.tag + ': Help Requests has it too', !!(await page.$('.hr-body [data-hr="sup:u1"] [data-act="tobnote"]'))]);
    t.push([vp.tag + ': no page errors (' + errors.join(' | ').slice(0, 200) + ')', !errors.length]);
    await page.close();
  }
  await browser.close();
  let fails = 0;
  t.forEach(([name, ok]) => { if (!ok) fails++; console.log((ok ? '  ✓ ' : '  ✗ ') + name); });
  console.log(fails ? fails + ' FAILED' : 'browser-bnote492: all ' + t.length + ' passed');
  process.exit(fails ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
