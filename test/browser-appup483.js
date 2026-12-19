/* Optional, needs Playwright + Chromium: node test/browser-appup483.js
   b483 (practice): App Improvement. Support › App Improvement opens three questions; Send stays off
   until all three are answered; screenshots go with the details; it shows in the owner's 🔔 under
   App Upgrades, not under Help. Nothing overflows at 1150 and 390. */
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
(async () => {
  const browser = await chromium.launch();
  const t = [];
  const posted = [];
  for (const vp of [{ width: 1150, height: 900, tag: '1150' }, { width: 390, height: 844, tag: '390' }]) {
    const page = await browser.newPage({ viewport: { width: vp.width, height: vp.height }, deviceScaleFactor: 2 });
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    await page.route('**/*', async route => {
      const url = route.request().url();
      const ok = r => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ ok: true, result: r }) });
      if (url.includes('script.google.com')) {
        let p = {}; try { p = JSON.parse(route.request().postData() || '{}'); } catch (e) {}
        if (p.action === 'notices') { m.ev('sheetMemoClear_()'); return ok({ items: EXTRA.concat(m.ev('noticesFor_(' + JSON.stringify(WHO) + ', "U", "")')), mail: '', mine: [] }); }
        if (p.action === 'supportList') return ok({ forMe: [], mine: [], passed: [] });
        if (p.action === 'noteFilePut') { posted.push({ action: p.action, id: p.id, name: p.name }); return ok(p.id); }
        if (p.action === 'noteFileGet') return ok({ name: 'screenshot.png', mime: 'image/png' });
        if (/^(supportRequest|supportSet|supportMsg)$/.test(p.action)) { posted.push(p); return ok('x'); }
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
    await page.evaluate(() => { ME = { email: 'gita@example.com', name: 'Gita Govinda', prefs: { contact: { whatsapp: '+91 98765 43210' } }, universal: true, grants: [] };
      CONFIG.GOOGLE_CLIENT_ID = CONFIG.GOOGLE_CLIENT_ID || 'test-client'; SESSION.set('test-session'); bellDraw(); });
    await page.evaluate(() => goTo('region', STATE.regions[0].regionId)); await page.waitForTimeout(800);
    // The menu: Support › App Improvement, under Help Requests.
    const menu = await page.evaluate(() => { const h = document.querySelector('.sn-helpreq[data-act="helpreqs"]'), a = document.querySelector('[data-act="appimprove"]');
      return { has: !!a, after: !!h && !!a && h.nextElementSibling === a, text: a ? a.textContent.trim() : '' }; });
    t.push([vp.tag + ': Support › App Improvement is in the menu, under Help Requests (' + menu.text + ')', menu.has && menu.after && /App Improvement/.test(menu.text)]);
    await page.evaluate(() => appImproveModal()); await page.waitForTimeout(400);
    const labels = await page.$$eval('.au-m label[for]', ls => ls.map(l => l.textContent.trim()));
    t.push([vp.tag + ': the three questions, in Gita’s words', labels.join('|') === 'What isn’t working or could be improved?|Please describe the issue in as much detail as you can.|Please propose a solution.']);
    const off = () => page.$eval('.au-m [data-au-go="1"]', b => b.disabled);
    t.push([vp.tag + ': Send is off when nothing is filled', await off()]);
    await page.fill('.au-m [data-au="what"]', LONG);
    t.push([vp.tag + ': …still off with one', await off()]);
    await page.setInputFiles('.au-m input[type="file"]', [{ name: 'screen1.png', mimeType: 'image/png', buffer: PNG }, { name: 'screen2.png', mimeType: 'image/png', buffer: PNG }]);
    await page.waitForTimeout(1200);
    t.push([vp.tag + ': two screenshots added, shown as chips', await page.$$eval('.au-m .nf-chips .nf-chip', c => c.length) === 2]);
    t.push([vp.tag + ': …screenshots alone are not a description: still off', await off()]);
    await page.fill('.au-m [data-au="how"]', (await page.$eval('.au-m [data-au="how"]', x => x.value)) + ' On my phone I have to open three menus.');
    t.push([vp.tag + ': …still off with two', await off()]);
    await page.fill('.au-m [data-au="fix"]', 'Put a ⇄ button beside 📚 Sell.');
    t.push([vp.tag + ': all three filled: Send is on', !(await off())]);
    t.push([vp.tag + ': nothing overflows in App Improvement (' + await over() + ')', !(await over()).length]);
    await page.screenshot({ path: SHOT + '/tbs-b483-form-' + vp.tag + '.png' });
    posted.length = 0;
    await page.click('.au-m [data-au-go="1"]'); await page.waitForTimeout(800);
    const sr = posted.find(p => p.action === 'supportRequest') || {};
    t.push([vp.tag + ': sent as App Upgrades with all three answers and the screenshots', sr.cat === 'upg' && sr.subject === LONG && /\[📎n_[a-z0-9]+\].*\[📎n_[a-z0-9]+\].*three menus/.test(sr.text) && /⇄/.test(sr.solution) && sr.byPhone === '+91 98765 43210']);
    t.push([vp.tag + ': the window closes after sending', !(await page.$('.au-m'))]);
    // The bell: App Upgrades, its own section.
    await page.evaluate(() => { NOTES.at = 0; bellModal(); }); await page.waitForTimeout(1500);
    const secs = await page.evaluate(() => [...document.querySelectorAll('#ntBody > .nt-sec > .nt-h')].map(h => h.textContent.trim()));
    t.push([vp.tag + ': the 🔔 has an App Upgrades section (' + secs.join(' / ') + ')', secs.some(s => /^App Upgrades\s*1$/.test(s))]);
    const where = await page.evaluate(() => { const up = [...document.querySelectorAll('#ntBody > .nt-sec')].find(s => /^App Upgrades/.test(s.querySelector('.nt-h').textContent.trim()));
      const hp = [...document.querySelectorAll('#ntBody > .nt-sec')].find(s => /^Help/.test(s.querySelector('.nt-h').textContent.trim()));
      return { up: up && !!up.querySelector('[data-key="sup:u1"]') && !up.querySelector('[data-key="sup:s1"]'), help: hp && !!hp.querySelector('[data-key="sup:s1"]') && !hp.querySelector('[data-key="sup:u1"]'),
        icon: up && up.querySelector('[data-key="sup:u1"] .nt-ic').textContent }; });
    t.push([vp.tag + ': the App Improvement is under App Upgrades, the call for help under Help', where.up && where.help && where.icon === '💡']);
    t.push([vp.tag + ': the jump links name App Upgrades', await page.evaluate(() => /App Upgrades \(1\)/.test((document.querySelector('.nt-jump')||{}).textContent || ''))]);
    await page.evaluate(() => { const d = document.querySelector('#ntBody details[data-key="sup:u1"]'); d.open = true; d.scrollIntoView({ block: 'start' }); });
    await page.waitForTimeout(500);
    const acts = await page.$$eval('#ntBody details[data-key="sup:u1"] .nt-acts button', bs => bs.map(b => b.textContent.trim()));
    t.push([vp.tag + ': it can be answered, solved and delegated like a call for help (' + acts + ')', /Mark Solved/.test(acts.join()) && /Delegate/.test(acts.join()) && !!(await page.$('#ntBody [data-hcin="u1"]'))]);
    t.push([vp.tag + ': the three answers show, with the screenshot as a chip', await page.evaluate(() => { const m = document.querySelector('#ntBody details[data-key="sup:u1"] .hc-tx');
      return /Proposed solution:/.test(m.textContent) && !!m.querySelector('.nf-chip'); })]);
    t.push([vp.tag + ': nothing overflows in the 🔔 (' + await over() + ')', !(await over()).length]);
    await page.screenshot({ path: SHOT + '/tbs-b483-bell-' + vp.tag + '.png' });
    t.push([vp.tag + ': no page errors (' + errors.join(' | ').slice(0, 200) + ')', !errors.length]);
    await page.close();
  }
  await browser.close();
  let fails = 0;
  t.forEach(([name, ok]) => { if (!ok) fails++; console.log((ok ? '  ✓ ' : '  ✗ ') + name); });
  console.log(fails ? fails + ' FAILED' : 'browser-appup483: all ' + t.length + ' passed');
  process.exit(fails ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
