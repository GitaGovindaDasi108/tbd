/* Optional, needs Playwright + Chromium: node test/browser-pplroles567.js
   b567 (Gita, 23 Dec 2026): App Access: edit every role and location, and delete roles, on iPhone, Android and desktop
   sizes. The page talks to the real server code (live). */
const { chromium } = (()=>{ try{ return require('playwright'); }catch(e){ return require(require('child_process').execSync('npm root -g').toString().trim()+'/playwright'); } })();
const fs = require('fs'), path = require('path'), ROOT = path.join(__dirname, '..'), SHOT = process.env.SHOT || '';
require('child_process').execFileSync(process.execPath, [path.join(ROOT, 'server', 'build.cjs')], { stdio: 'ignore' });
(async () => {
  const { DatabaseSync } = require('node:sqlite'), db = new DatabaseSync(':memory:');
  const sql = (s, ...p) => { const st = db.prepare(s); return /^\s*select/i.test(s) ? st.all(...p) : (st.run(...p), []); };
  const { makeServer } = await import(path.join(ROOT, 'server', 'src', 'core.js'));
  const srv = makeServer({ exec: sql, timeZone: 'UTC', fetchImpl: async () => { throw new Error('offline'); }, googleClientId: 'c', adminEmails: 'owner@example.com' });
  sql('INSERT INTO session (token, email, exp, made) VALUES (?, ?, ?, ?)', 'own', 'owner@example.com', Date.now() + 864e5, Date.now());
  const O = async p => JSON.parse(await srv.request({ postData: { contents: JSON.stringify(Object.assign({}, p, { s: 'own' })) } }));
  const SA = (await O({ action: 'getState' })).state.activeSeason;
  for (const [r, n] of [['rg_it', 'Italy'], ['rg_pl', 'Poland']]) await O({ action: 'createRegion', season: SA, regionId: r, whLoc: 'wh' + r, name: n, currencies: 'EUR,USD' });
  await O({ action: 'createEvent', season: SA, eventId: 'ev_r', name: 'Rome', regionId: 'rg_it' });
  await O({ action: 'createEvent', season: SA, eventId: 'ev_k', name: 'Krakow Ratha-yatra Festival in the Main Market Square', regionId: 'rg_pl' });
  for (const [e, role, placeId] of [['amy', 'IN', 'rg_it'], ['zed', 'RL', 'rg_it'], ['multi', 'RA', 'rg_it'], ['multi', 'RL', 'rg_pl'], ['uni', 'U', '']]) await O({ action: 'peopleAdd', email: e + '@example.com', name: e, role, placeId });
  const browser = await chromium.launch(), t = [];
  for (const [n, z] of [{ tag: 'iPhone SE', w: 320, h: 568 }, { tag: 'Android', w: 360, h: 740 }, { tag: 'iPhone', w: 390, h: 844 }, { tag: 'desktop', w: 1280, h: 900 }].entries()) {
    const email = `tara${n}@example.com`, ck = (s, ok) => t.push([z.tag + ': ' + s, !!ok]);
    await O({ action: 'peopleAdd', email, name: 'Tarangini Vrindavaneshvari Devi Dasi', role: 'S', placeId: 'ev_k' });
    await O({ action: 'peopleSetDetails', email, phone: '+91 9555544444', mail: 't@x.com' });
    const P = async () => (await O({ action: 'peopleList' })).result.people.find(x => x.email === email) || { grants: [] };
    const page = await browser.newPage({ viewport: { width: z.w, height: z.h }, deviceScaleFactor: 2, hasTouch: z.w < 700 }), errors = [];
    page.on('pageerror', e => errors.push(e.message)); page.on('dialog', d => { errors.push('browser dialog: ' + d.message()); d.accept(); });
    await page.route('**/*', async route => {
      const url = route.request().url();
      if (url.includes('script.google.com')) { let q = {}; try { q = JSON.parse(route.request().postData() || '{}'); } catch (e) {} return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(await O(q)) }); }
      if (url.startsWith('http://app.test/')) { const rel = new URL(url).pathname.replace(/^\/+/, '') || 'index.html', f = path.join(ROOT, rel === 'config.js' ? 'test/config.test.js' : rel);
        if (fs.existsSync(f) && fs.statSync(f).isFile()) return route.fulfill({ status: 200, body: fs.readFileSync(f), contentType: f.endsWith('.html') ? 'text/html' : f.endsWith('.js') ? 'text/javascript' : undefined });
        return route.fulfill({ status: 404, body: '' }); }
      return route.fulfill({ status: 204, body: '' }); });
    await page.goto('http://app.test/index.html'); await page.waitForTimeout(1500);
    await page.evaluate(async () => { CONFIG.GOOGLE_CLIENT_ID = 'c'; SESSION.set('own'); ME = (await post({ action: 'me' })).result; peopleModal(); }); await page.waitForTimeout(600);
    const spill = () => page.evaluate(() => [...document.querySelectorAll('#modal *, .sure-ov .modal *')].filter(e => { const r = e.getBoundingClientRect(); return r.width && (r.right > innerWidth + 1 || r.left < -1); }).map(e => e.className || e.tagName).slice(0, 5));
    const shot = async s => { if (SHOT) await page.screenshot({ path: `${SHOT}/ppl-${s}-${z.w}.png` }); };
    const seen = async sel => page.locator(sel).evaluate(e => { e.scrollIntoView({ block: 'nearest' }); const r = e.getBoundingClientRect(), h = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); return !!h && (h === e || e.contains(h)); });
    const pick = async (id, q) => { await page.click(`#${id} .pp-in`); await page.fill(`#${id} .pp-in`, q); await page.waitForTimeout(80); await shot('pick'); await page.locator(`#${id} .pp-row:not(.pp-head)`, { hasText: q }).last().click(); await page.waitForTimeout(250); };
    const order = await page.evaluate(() => [...document.querySelectorAll('#modal .ppl-loc, #modal .ppl-c .cta-line')].map(e => e.className === 'ppl-loc' ? '# ' + e.textContent : e.querySelector('.ppl-rl').textContent + ' ' + e.dataset.email.split('@')[0]));
    const at = h => order.indexOf('# ' + h), pl = 'First Season › Poland', kr = pl + ' › Krakow Ratha-yatra Festival in the Main Market Square';
    ck('by location, then by role ' + JSON.stringify(order), at('Everywhere') === 0 && at('Everywhere') < at('First Season › Italy') && at('First Season › Italy') < at(pl) && at(pl) < at(kr)
      && order.slice(at('First Season › Italy') + 1, at('First Season › Italy') + 4).join() === 'Regional Lead zed,Regional Assistant multi,Inventory amy' && order.filter(x => / multi$/.test(x)).length === 2);
    await page.click(`#modal .cta-line[data-email="${email}"]`); await page.waitForTimeout(100);
    let s = await spill(); await shot('list');
    ck('each role has Edit and Delete, nothing spills ' + JSON.stringify(s), !s.length && await seen('.ppl-c.open .ppl-acts [data-ppl="rename"]') && await seen('.ppl-c.open [data-ppl="remove"]'));
    await page.click('.ppl-c.open .ppl-acts [data-ppl="rename"]'); await page.waitForTimeout(200);
    const v = await page.evaluate(() => ({ ph: document.querySelector('[data-pde="phone"]').value, m: document.querySelector('[data-pde="mail"]').value, r: document.querySelector('#pdR0 .pp-in').value, w: document.querySelector('#pdW0 .pp-in').value }));
    s = await spill(); await shot('edit');
    ck('the window holds everything, filled in ' + JSON.stringify([v, s]), !s.length && /9555544444/.test(v.ph) && v.m === 't@x.com' && v.r === 'Seller' && /^Krakow/.test(v.w));
    await pick('pdR0', 'Regional Inventory Lead');
    ck('a region role asks for a region', await page.evaluate(() => document.querySelector('#pdW0 .pp-in').value === ''));
    await page.click('[data-pdgo="1"]'); ck('Save without a place says so', /Choose where/.test(await page.textContent('[data-pdeerr]')));
    await pick('pdW0', 'Italy');
    await page.click('[data-pdgo="add"]'); await pick('pdR1', 'Event Lead'); await pick('pdW1', 'Rome');
    s = await spill(); await shot('two'); const btns = await seen('[data-pdgo="1"]') && await seen('.m-foot [data-pdgo="0"]') && await seen('[data-pdgo="add"]') && await seen('[data-pdgo="del"][data-i="1"]');
    ck('two roles: every button in sight and reachable ' + JSON.stringify(s), !s.length && btns);
    ck('the role name is whole in its box', await page.evaluate(() => { const i = document.querySelector('#pdR0 .pp-in'); return i.scrollWidth <= i.clientWidth + 1; }));
    await page.click('[data-pdgo="1"]'); await page.waitForTimeout(500);
    let p = await P(); ck('saved: both roles, details untouched', p.grants.map(g => g.role + g.placeId).sort().join() === 'ELev_r,RIrg_it' && p.phone.replace(/\D/g, '') === '919555544444' && p.mail === 't@x.com' && !(await page.$('.sure-ov')));
    ck('the list shows it at once', /Regional Inventory Lead/.test(await page.textContent('.ppl-c.open')) && /Italy/.test(await page.textContent('.ppl-c.open')));
    // Delete from the window, keep, delete
    await page.locator('.ppl-c.open .ppl-pen').first().click(); await page.waitForTimeout(150);
    await page.click('[data-pdgo="del"][data-i="0"]'); await shot('gone'); await page.click('[data-pdgo="keep"]'); await page.click('[data-pdgo="del"][data-i="1"]'); await page.click('[data-pdgo="1"]'); await page.waitForTimeout(500);
    p = await P(); ck('Delete in the window deletes that one only', p.grants.length === 1);
    // Delete from the list
    await page.click('.ppl-c.open [data-ppl="remove"]'); await page.waitForTimeout(150); s = await spill(); await shot('sure');
    await page.click('.sure-ov [data-sure="1"]'); await page.waitForTimeout(500);
    ck('Delete on the list asks, then deletes ' + JSON.stringify(s), !s.length && !(await P()).email && !(await page.$(`#modal .cta-line[data-email="${email}"]`)));
    ck('no errors ' + errors.join(' | '), !errors.length);
    await page.close();
  }
  await browser.close(); t.forEach(([n, ok]) => console.log((ok ? 'PASS ' : 'FAIL ') + n));
  const bad = t.filter(x => !x[1]).length; console.log(bad ? bad + ' failed' : 'all ' + t.length + ' passed'); process.exitCode = bad ? 1 : 0;
})().catch(e => { console.error('STOPPED', e); process.exit(1); });
