/* Optional, needs Playwright + Chromium: node test/browser-payrename747.js   (ONLY=390 for one size, SHOT=dir, LIVE=1, OLD=file: another index.html)
   b747 (Gita, 1 Jan 2027: "When I try to edit new payment types - and click save, everything that I've entered disappears."):
   Edit Payment Types at a region, an event and a season: types added but not saved yet, ticks and order stay when ✎ renames one. */
const { chromium } = (()=>{ try{ return require('playwright'); }catch(e){ return require(require('child_process').execSync('npm root -g').toString().trim()+'/playwright'); } })();
const fs = require('fs'), path = require('path'), ROOT = path.join(__dirname, '..');
const LIVE = !!process.env.LIVE, SHOT = process.env.SHOT || '';
require('child_process').execFileSync(process.execPath, [path.join(ROOT, 'server', 'build.cjs')], { stdio: 'ignore' });
const SIZES = [['iPhone', 390, 664], ['iPhone SE', 320, 568], ['Android', 412, 780], ['desktop', 1300, 900]].filter(s => !process.env.ONLY || String(s[1]) === process.env.ONLY);
let bad = 0, n = 0; const ck = (t, ok, more) => { n++; if (!ok) bad++; console.log((ok ? '  ok  ' : '  FAIL ') + t + (ok || more === undefined ? '' : ' ' + JSON.stringify(more).slice(0, 500))); };
(async () => {
  const { DatabaseSync } = require('node:sqlite'), { makeServer } = await import(path.join(ROOT, 'server', 'src', 'core.js')), db = new DatabaseSync(':memory:');
  const sql = (s, ...p) => { const q = db.prepare(s); return /^\s*select/i.test(s) ? q.all(...p) : (q.run(...p), []); };
  const srv = makeServer({ exec: sql, timeZone: 'UTC', fetchImpl: async () => { throw new Error('offline'); }, googleClientId: 'c', adminEmails: 'owner@example.com', practice: !LIVE });
  sql('INSERT INTO session (token, email, exp, made) VALUES (?, ?, ?, ?)', 'T', 'owner@example.com', Date.now() + 864e5, Date.now());
  const ask = async q => JSON.parse(await srv.request({ postData: { contents: JSON.stringify(Object.assign({}, q, { s: 'T' })) } }));
  const st = (await ask({ action: 'getState' })).state, SA = st.activeSeason, R = 'rg_c', WH = 'wh_c', B = st.books.find(b => b.cat === 'big').id;
  const c = async p => { const r = await ask(Object.assign({ season: SA }, p)); if (!r.ok) throw new Error(p.action + ': ' + r.error); return r; };
  await c({ action: 'createRegion', regionId: R, whLoc: WH, name: 'Mumbai', currencies: 'INR' }); await c({ action: 'createEvent', eventId: 'ev_c', name: 'Juhu Fair', regionId: R });
  await c({ action: 'createRegion', regionId: 'rg_d', whLoc: 'wh_d', name: 'Pune', currencies: 'INR' });
  for (const l of [WH, 'ev_c']) await c({ action: 'adjustStockBulk', location: l, items: [{ bookId: B, delta: 50 }], override: true, movePrefix: 'M' + l });
  const browser = await chromium.launch();
  for (const [tag, width, height] of SIZES) {
    const page = await browser.newPage({ viewport: { width, height }, hasTouch: width < 900, deviceScaleFactor: SHOT ? 2 : 1 });
    const errors = []; page.on('pageerror', e => errors.push(e.message)); page.on('dialog', d => d.accept());
    await page.route('**/*', async route => {
      const url = route.request().url(), J = b => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(b) });
      if (url.startsWith('http://api.test/')) { let q = {}; try { q = JSON.parse(route.request().postData() || '{}'); } catch (e) {} return J(await ask(q)); }
      if (url.startsWith('http://app.test/')) { const rel = new URL(url).pathname.replace(/^\/+/, '') || 'index.html';
        if (rel === 'config.js') return route.fulfill({ status: 200, contentType: 'text/javascript', body: `window.TBS_CONFIG = { APPS_SCRIPT_URL: 'http://api.test/', PRACTICE_URL: 'http://api.test/', GOOGLE_CLIENT_ID: 'c', POLL_SECONDS: 3600, LIVE_URL: '', CLASSIC_ADMIN: false };` });
        const f = rel === 'index.html' && process.env.OLD ? process.env.OLD : path.join(ROOT, rel);
        if (fs.existsSync(f) && fs.statSync(f).isFile()) return route.fulfill({ status: 200, body: fs.readFileSync(f), contentType: f.endsWith('.js') ? 'text/javascript' : f.endsWith('.html') ? 'text/html' : undefined });
        return route.fulfill({ status: 404, body: '' }); }
      return route.fulfill({ status: 204, body: '' }); });
    await page.addInitScript(() => { for (const k of ['tbs_session', 'practice:tbs_session']) localStorage.setItem(k, 'T'); });
    await page.goto('http://app.test/index.html' + (LIVE ? '' : '?practice')); await page.waitForTimeout(1500);
    const W = k => page.waitForTimeout(k || 300);
    await page.waitForFunction(() => typeof STATE !== 'undefined' && STATE && !STATE.loading && ME, null, { timeout: 30000 }); await W(900);
    await page.evaluate(r => { window.RID = r; }, R); page.setDefaultTimeout(5000);
    const S = async () => (await ask({ action: 'getState', season: SA })).state;
    const names = () => page.evaluate(() => [...document.querySelectorAll('#ptList .pt-box')].map(b => b.value));
    const ticked = () => page.evaluate(() => [...document.querySelectorAll('#ptList .pt-box:checked')].map(b => b.value));
    const add = async t => { await page.fill('#ptNew', t); await page.click('#ptAdd'); await W(150); };
    // Pressed for real: the ✎ beside the type, the name, the small box's Save, then Change or Merge when asked.
    const ren = async (from, to, no) => { await page.click(`#ptList .pt-row[data-t="${from}"] .pt-ren`); await W(150); await page.fill('.ask-in', to);
      await page.click(no ? '.sure-ov [data-ask="0"]' : '.sure-ov [data-ask="1"]'); await W(300);
      const q = await page.evaluate(() => { const o = document.querySelector('.sure-ov'); return o ? o.textContent : ''; });
      if (q) { await page.locator('.sure-ov .m-foot .btn').filter({ hasText: /^(Change|Merge)$/ }).click(); await W(900); } return q; };
    const clean = async t => { const o = await page.evaluate(() => { const m = document.querySelector('#modal'), r = m.getBoundingClientRect().right; const b = m.querySelector('#ptSave').getBoundingClientRect();
        return { over: [...m.querySelectorAll('*')].filter(e => e.offsetParent && e.getBoundingClientRect().right > r + 1).map(e => e.className || e.tagName).slice(0, 3), save: b.bottom <= innerHeight + 1 && !m.querySelector('#ptSave').disabled }; });
      ck(`${tag}: ${t}: nothing sticks out, Save shows and can be pressed`, !o.over.length && o.save, o); };
    const places = [['region', () => goTo('region', window.RID), s => s.regions.find(r => r.regionId === R).payTypes], ['event', () => goTo('event', 'ev_c'), s => s.events.find(e => e.eventId === 'ev_c').payTypes],
      ['season', () => goTo('season', ''), s => s.regions.find(r => r.regionId === 'rg_d').payTypes]];
    for (const [lv, go, saved] of places) {
      const OFF = { region: 'PayPal', event: 'Wise', season: 'Zelle' }[lv], T = (x) => `${x} ${lv[0].toUpperCase()}${width}`, A = T('Rohit'), B2 = T('Prema'), C = T('Pooja');
      await page.evaluate(() => closeModal()); await page.evaluate(go); await W(600); await page.evaluate(() => payTypesModal()); await W(300);
      await add(A); await add(B2); await add(C);
      await page.click('#ptList .pt-box[value="' + OFF + '"]'); const off = !(await ticked()).includes(OFF);
      await page.fill('#ptNew', 'Half typ'); const before = await names();
      const q1 = await ren(A, A + ' GPay');
      const want = before.map(x => x === A ? A + ' GPay' : x), got = await names();
      ck(`${tag}, ${lv}: a new type renamed before saving: every entry stays, in its order`, JSON.stringify(got) === JSON.stringify(want), { got, want });
      if (!got.includes(B2)) { await page.evaluate(() => closeModal()); continue; }
      ck(`${tag}, ${lv}: …with its ticks and the half-typed name, and nothing to confirm`, off && !(await ticked()).includes(OFF) && (await ticked()).includes(A + ' GPay') && await page.inputValue('#ptNew') === 'Half typ' && !q1, q1);
      await page.fill('#ptNew', '');
      await page.evaluate(t => { const s = document.querySelector(`.pt-cur[data-type="${t}"]`); s.value = 'INR'; s.dispatchEvent(new Event('change', { bubbles: true })); }, B2); await W(700);
      await ren(B2, B2 + ' GPay'); const g2 = await names();
      ck(`${tag}, ${lv}: one whose currency was chosen keeps it under the new name, and the rest stays`, g2.includes(B2 + ' GPay') && !g2.includes(B2) && g2.includes(C) && g2.includes(A + ' GPay') && await page.inputValue(`.pt-cur[data-type="${B2} GPay"]`) === 'INR' && (await S()).payTypeCur[B2 + ' GPay'] === 'INR', g2);
      await ren(C, 'Never', true); ck(`${tag}, ${lv}: Cancel changes nothing`, JSON.stringify(await names()) === JSON.stringify(g2));
      await ren(C, (A + ' gpay').replace('Rohit', 'rohit')); const g3 = await names();
      ck(`${tag}, ${lv}: into one already listed, the two become one`, g3.length === g2.length - 1 && g3.filter(x => x === A + ' GPay').length === 1 && !g3.includes(C), g3);
      await clean(lv); if (SHOT && lv === 'region') await page.screenshot({ path: `${SHOT}/b747-${width}.png` });
      await page.click('#ptSave'); await W(1200); const sv = saved(await S());
      ck(`${tag}, ${lv}: the big Save keeps them all`, [A + ' GPay', B2 + ' GPay'].every(x => sv.includes(x)) && ![A, B2, C, OFF].some(x => sv.includes(x)), sv);
      // One already saved, with a new one beside it.
      await page.evaluate(() => payTypesModal()); await W(300); await add(T('New')); const q2 = await ren(A + ' GPay', A + ' UPI'); const g4 = await names();
      ck(`${tag}, ${lv}: a saved type renamed (asked first): saved everywhere, the unsaved one stays`, /everywhere/.test(q2) && g4.includes(A + ' UPI') && g4.includes(T('New')) && saved(await S()).includes(A + ' UPI') && !saved(await S()).includes(A + ' GPay'), g4);
      await page.evaluate(() => closeModal()); await W(200);
    }
    ck(`${tag}: no errors on the page`, !errors.length, errors);
    await page.close();
  }
  await browser.close(); console.log(bad ? `\n${bad} of ${n} failed` : `\nall ${n} passed`); process.exit(bad ? 1 : 0);
})();
