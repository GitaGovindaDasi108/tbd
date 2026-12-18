/* Optional, needs Playwright + Chromium: node test/browser-b459.js
   b459 (practice): Low Stock Alerts window (Books menu, Universal) and the bell's Stock alerts. */
const { chromium } = (()=>{ try{ return require('playwright'); }catch(e){ return require(require('child_process').execSync('npm root -g').toString().trim()+'/playwright'); } })();
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..');
const m = require(ROOT + '/test/mini.js');
m.init();
const st = m.call({ action: 'getState' }).state, SA = st.activeSeason;
const DIR = [{ email: 'gita@example.com', name: 'Gita Govinda', label: 'Universal' }, { email: 'rasika@example.com', name: 'Rasika Siromani Renuka Radhakrishnan', label: 'Universal' },
  { email: 'rocco@example.com', name: 'Rocco', label: 'Regional Lead · Poland' }];
const TITLES = [{ id: 'v2', name: 'Volume 2 (English)', qty: 0, watch: true, level: 'crit' }, { id: 'sr_es', name: 'Sri Radha (Spanish)', qty: 3, watch: true, level: 'crit' },
  { id: 'ea_ru', name: 'Eastern (Russian)', qty: 135, watch: true, level: 'crit' }, { id: 'we_en', name: 'Western (English)', qty: 172, watch: true, level: 'rev' },
  { id: 'adv_ru', name: 'Adventures (Russian)', qty: 219, watch: true, level: 'rev' }, { id: 'sea', name: 'Seasons (English)', qty: 2343, watch: true, level: '' }];
const ALERTS = [{ key: 'low:crit:ea_ru', group: 'alert', kind: 'lowcrit', level: 'crit', region: 'rg_hq', place: 'Delhi Warehouse', at: 0, id: 'ea_ru', text: 'Eastern (Russian): 135 left (under 150)' },
  { key: 'low:crit:sr_es', group: 'alert', kind: 'lowcrit', region: 'rg_hq', place: 'Delhi Warehouse', at: 0, id: 'sr_es', text: 'Sri Radha (Spanish): 3 left (under 150)' },
  { key: 'low:rev:we_en', group: 'alert', kind: 'lowrev', region: 'rg_hq', place: 'Delhi Warehouse', at: 0, id: 'we_en', text: 'Western (English): 172 left (under 250)' }];
const SHOT = process.env.SHOT || '/tmp';
(async () => {
  const browser = await chromium.launch();
  const t = [], posted = [];
  for (const vp of [{ width: 1150, height: 900, tag: '1150' }, { width: 390, height: 844, tag: '390' }]) {
    const page = await browser.newPage({ viewport: { width: vp.width, height: vp.height }, deviceScaleFactor: 2 });
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    await page.route('**/*', async route => {
      const url = route.request().url();
      const J = o => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(o) });
      if (url.includes('script.google.com')) {
        let p = {}; try { p = JSON.parse(route.request().postData() || '{}'); } catch (e) {}
        if (p.action === 'notices') return J({ ok: true, result: { items: ALERTS, mail: '', mine: [], lowOff: [{ id: 'dia', name: 'Diary Set (English)', qty: 40, level: 'crit' }] } });
        if (p.action === 'lowStockInfo' || p.action === 'lowStockSet') { posted.push(p); return J({ ok: true, result: { review: 250, critical: 150,
          reviewTo: ['gita@example.com'], critTo: ['gita@example.com', 'rasika@example.com'], where: 'Delhi Warehouse', titles: TITLES, dir: DIR } }); }
        if (p.action === 'setMyPref') { posted.push(p); return J({ ok: true, result: null }); }
        return J(m.call(p));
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
        return r.right > innerWidth + 1 || r.left < -1 || (el.scrollWidth > el.clientWidth + 1 && !/auto|scroll/.test(getComputedStyle(el).overflowX) && !/^(INPUT|SELECT|TEXTAREA)$/.test(el.tagName)); })
      .map(el => (el.id || el.tagName + '.' + String(el.className)).slice(0, 40)).slice(0, 6));
    await page.goto('http://app.test/index.html?practice'); await page.waitForTimeout(2500);
    await page.evaluate(() => { ME = { email: 'gita@example.com', name: 'Gita Govinda', prefs: {}, universal: true, grants: [] };
      CONFIG.GOOGLE_CLIENT_ID = CONFIG.GOOGLE_CLIENT_ID || 'test-client'; SESSION.set('test-session'); bellDraw(); renderAdmin(); });
    t.push([vp.tag + ': Books has Low Stock Alerts', await page.evaluate(() => !!document.querySelector('#sideNav [data-act="lowstock"]'))]);
    await page.evaluate(() => lowStockModal()); await page.waitForTimeout(800);
    const ticks = await page.evaluate(() => [...document.querySelectorAll('.sure-ov [data-lsp]')].map(i => i.dataset.lsp + ':' + i.value + ':' + i.checked).join());
    t.push([vp.tag + ': Gita on both, Rasika on Critical (' + ticks + ')', /rev:gita@example.com:true/.test(ticks) && /crit:rasika@example.com:true/.test(ticks) && /rev:rasika@example.com:false/.test(ticks)]);
    t.push([vp.tag + ': nothing overflows in the window (' + await over() + ')', !(await over()).length]);
    await page.screenshot({ path: SHOT + '/tbs-b459-window-' + vp.tag + '.png' });
    await page.evaluate(() => { const b = document.querySelector('.sure-ov .modal'); b.querySelector('.m-body').scrollTop = 9999; });
    await page.screenshot({ path: SHOT + '/tbs-b459-window-bottom-' + vp.tag + '.png' });
    await page.click('.sure-ov [data-lst][value="v2"]'); await page.waitForTimeout(200);
    await page.click('.sure-ov [data-lsp="crit"][value="rocco@example.com"]');
    posted.length = 0;
    await page.click('.sure-ov [data-ls="1"]'); await page.waitForTimeout(600);
    const sv = posted.find(p => p.action === 'lowStockSet') || {};
    t.push([vp.tag + ': Save sends the lines, people and the title left off', sv.review === 250 && sv.critical === 150 && (sv.skip || []).join() === 'v2'
      && (sv.critTo || []).includes('rocco@example.com') && (sv.reviewTo || []).join() === 'gita@example.com']);
    await page.evaluate(() => bellModal()); await page.waitForTimeout(1200);
    await page.evaluate(() => document.querySelectorAll('#ntBody details').forEach(d => { d.open = true; }));
    const heads = await page.$$eval('#ntBody .nt-h', hs => hs.map(h => h.textContent.trim()));
    t.push([vp.tag + ': the bell starts with Stock alerts (' + heads.slice(0, 2) + ')', /^Stock alerts/.test(heads[0])]);
    t.push([vp.tag + ': nothing overflows in the bell (' + await over() + ')', !(await over()).length]);
    t.push([vp.tag + ': every alert has Dismiss, and Dismissed lists Bring back', (await page.$$('#ntBody [data-lowoff]')).length === 3 && await page.evaluate(() => (NOTES.lowOff||[]).length === 1 && (lowOffHTML().match(/data-lowon/g)||[]).length === 1)]);   // b464: Dismissed is its own tab
    await page.screenshot({ path: SHOT + '/tbs-b459-bell-' + vp.tag + '.png' });
    posted.length = 0;
    await page.click('#ntBody [data-lowoff="ea_ru"]'); await page.waitForTimeout(600);
    const lo = posted.find(p => p.action === 'setMyPref') || {};
    t.push([vp.tag + ': Dismiss keeps it in your own setting', lo.key === 'lowOff' && lo.value && lo.value.ea_ru === 'crit']);
    t.push([vp.tag + ': no page errors (' + errors.join(' | ').slice(0, 200) + ')', !errors.length]);
    await page.close();
  }
  await browser.close();
  let bad = 0;
  t.forEach(([n, ok]) => { if (!ok) bad++; console.log((ok ? '  ok  ' : '  FAIL ') + n); });
  console.log(bad ? bad + ' failed' : 'all ' + t.length + ' passed');
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
