/* Optional, needs Playwright + Chromium: node test/browser-b352.js
   b352 (Gita chose soft yellow (picked Lavender on a card, then changed to yellow)): the practice space has its own
   yellow page background on every level and in Finance; live is unchanged. */
const { chromium } = (()=>{ try{ return require('playwright'); }catch(e){ return require(require('child_process').execSync('npm root -g').toString().trim()+'/playwright'); } })();
const fs = require('fs'), path = require('path'), os = require('os');
const ROOT = path.join(__dirname, '..');
const m = require(ROOT + '/test/mini.js');
m.init();
const st = m.call({ action: 'getState' }).state, SA = st.activeSeason;
const c = p => { const r = m.call(Object.assign({ season: SA }, p)); if (!r.ok) throw new Error(p.action + ': ' + r.error); return r; };
const R0 = st.regions[0];
c({ action: 'createEvent', eventId: 'ev_one', name: 'First Fair', regionId: R0.regionId });
const YEL = 'rgb(255, 243, 196)';
(async () => {
  const browser = await chromium.launch();
  const t = [], errors = [];
  for (const q of ['', '?practice']) for (const w of [390, 1150]) {
    const page = await browser.newPage({ viewport: { width: w, height: 900 } });
    page.on('pageerror', e => errors.push(e.message));
    page.on('dialog', d => d.accept());
    await page.route('**/*', async route => {
      const url = route.request().url();
      if (url.includes('script.google.com')) { let p = {}; try { p = JSON.parse(route.request().postData() || '{}'); } catch (e) {}
        return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(m.call(p)) }); }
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
    await page.goto('http://app.test/index.html' + q); await page.waitForTimeout(2500);
    const tag = (q ? 'practice ' : 'live ') + w + 'px';
    const look = async () => page.evaluate(() => ({ bg: getComputedStyle(document.body).backgroundColor, wide: document.documentElement.scrollWidth > innerWidth }));
    for (const [lvl, go] of [['season', () => goTo('season')], ['region', r => goTo('region', r)], ['event', () => goTo('event', 'ev_one')]]) {
      await page.evaluate(go, R0.regionId); await page.waitForTimeout(500);
      const l = await look();
      t.push([tag + ' ' + lvl + ': background ' + l.bg, q ? l.bg === YEL : l.bg !== YEL]);
      t.push([tag + ' ' + lvl + ': nothing sticks out sideways', !l.wide]);
      await page.screenshot({ path: path.join(os.tmpdir(), 'tbs-b352-' + (q ? 'p' : 'l') + '-' + lvl + '-' + w + '.png') });
    }
    await page.evaluate(() => { try { finOpen ? finOpen() : null; } catch (e) {} });
    await page.evaluate(() => document.body.classList.add('fin-mode')); await page.waitForTimeout(200);
    const f = await look();
    t.push([tag + ' Finance: background ' + f.bg, q ? f.bg === YEL : f.bg === 'rgb(238, 243, 250)']);
    await page.close();
  }
  t.push(['no errors in the page', errors.length === 0]);
  if (errors.length) console.log(errors);
  t.forEach(([n, ok]) => console.log(ok ? 'PASS' : 'FAIL', n));
  await browser.close();
  if (t.some(x => !x[1])) process.exitCode = 1;
})();
