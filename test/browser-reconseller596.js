/* Optional, needs Playwright + Chromium: node test/browser-reconseller596.js
   b596 (Gita, 26 Dec 2026: "Regional sellers and below should not see reconciliation information."): each role signs in
   to the real server code at an event that was counted, with gaps and a flag. */
const { chromium } = (()=>{ try{ return require('playwright'); }catch(e){ return require(require('child_process').execSync('npm root -g').toString().trim()+'/playwright'); } })();
const fs = require('fs'), path = require('path'), ROOT = path.join(__dirname, '..'), SHOT = process.env.SHOT || '';
require('child_process').execFileSync(process.execPath, [path.join(ROOT, 'server', 'build.cjs')], { stdio: 'ignore' });
(async () => {
  const { DatabaseSync } = require('node:sqlite'), db = new DatabaseSync(':memory:');
  const sql = (s, ...p) => { const st = db.prepare(s); return /^\s*select/i.test(s) ? st.all(...p) : (st.run(...p), []); };
  const { makeServer } = await import(path.join(ROOT, 'server', 'src', 'core.js'));
  const srv = makeServer({ exec: sql, timeZone: 'UTC', fetchImpl: async () => { throw new Error('offline'); }, googleClientId: 'c', adminEmails: 'owner@example.com' });
  const who = { owner: '', lead: 'RL', evl: 'EL', inv: 'IN', regsel: 'RS', sel: 'S', both: 'S+IN' }, sees = { owner: 1, lead: 1, evl: 1, inv: 1, both: 1 };
  Object.keys(who).forEach(w => sql('INSERT INTO session (token, email, exp, made) VALUES (?, ?, ?, ?)', w, w + '@example.com', Date.now() + 864e5, Date.now()));
  const as = async (w, p) => srv.request({ postData: { contents: JSON.stringify(Object.assign({}, p, { s: w })) } }), t = [], ck = (n, ok) => t.push([n, !!ok]);
  const O = async p => { const r = JSON.parse(await as('owner', p)); if (!r.ok) throw new Error(p.action + ': ' + r.error); return r; };
  const st = (await O({ action: 'getState' })).state, SA = st.activeSeason, B = st.books[0].id;
  await O({ action: 'createRegion', season: SA, regionId: 'rg_it', whLoc: 'wh_it', name: 'Italy', currencies: 'EUR,USD' });
  await O({ action: 'createEvent', season: SA, eventId: 'ev_r', name: 'Rome', regionId: 'rg_it' });
  for (const [e, r] of Object.entries(who)) for (const role of r.split('+').filter(Boolean)) await O({ action: 'peopleAdd', email: e + '@example.com', name: e, role, placeId: role === 'EL' || role === 'S' ? 'ev_r' : 'rg_it' });
  await O({ action: 'adjustStockBulk', season: SA, location: 'ev_r', items: [{ bookId: B, delta: 6 }], override: true });
  await O({ action: 'sell', season: SA, saleId: 's1', location: 'ev_r', bookId: B, legs: [{ type: 'Cash', cur: 'EUR', amt: 10 }], override: true });
  await O({ action: 'closeCount', season: SA, location: 'ev_r', dest: 'ev_r', keep: true, minus: true, counts: { [B]: 7 }, ids: {} });
  await O({ action: 'reconPay', season: SA, location: 'ev_r', items: [{ id: 'rcaaaaaa', ptype: 'Cash', cur: 'EUR', expected: 10, counted: 4 }] });
  await O({ action: 'reconNote', season: SA, location: 'ev_r', flag: true });
  await O({ action: 'reconOwner', season: SA, location: 'ev_r', email: 'evl@example.com', name: 'evl' });
  const browser = await chromium.launch();
  await Promise.all(Object.keys(who).map(async w => {
    const s = JSON.parse(await as(w, { action: 'getState', season: SA })).state, got = (s.recon || []).filter(r => r.kind !== 'owner').length;
    ck(`${w}: the server ${sees[w] ? 'sends the counts' : 'sends no counts, gaps or flag'} (${got})`, !!got === !!sees[w]);
    const n = JSON.parse(await as(w, { action: 'notices' })), l = (n.result || {}).items || []; if (!sees[w]) ck(`${w}: nothing about it in the 🔔`, !l.some(x => /extrasale|cashflag/.test(x.kind)));
  }));
  for (const z of [{ tag: 'iPhone', w: 390, h: 844 }, { tag: 'Android', w: 360, h: 740 }, { tag: 'desktop', w: 1280, h: 900 }]) await Promise.all(Object.keys(who).map(async w => {
    const page = await browser.newPage({ viewport: { width: z.w, height: z.h } }), errors = []; page.on('pageerror', e => errors.push(e.message));
    await page.addInitScript(require('./rcall.js')); await page.addInitScript(k => { localStorage.setItem('tbs_session', k); }, w);
    await page.route('**/*', async route => { const url = route.request().url();
      if (url.includes('script.google.com')) { let q = {}; try { q = JSON.parse(route.request().postData() || '{}'); } catch (e) {} return route.fulfill({ status: 200, contentType: 'application/json', body: await as(w, q) }); }
      if (url.startsWith('http://app.test/')) { const rel = new URL(url).pathname.replace(/^\/+/, '') || 'index.html', f = path.join(ROOT, rel === 'config.js' ? 'test/config.test.js' : rel);
        if (fs.existsSync(f) && fs.statSync(f).isFile()) return route.fulfill({ status: 200, body: fs.readFileSync(f), contentType: f.endsWith('.html') ? 'text/html' : f.endsWith('.js') ? 'text/javascript' : undefined });
        return route.fulfill({ status: 404, body: '' }); }
      return route.fulfill({ status: 204, body: '' }); });
    await page.goto('http://app.test/index.html'); await page.waitForFunction(() => typeof STATE !== 'undefined' && STATE && STATE.events, null, { timeout: 20000 }); await page.waitForTimeout(600);
    await page.evaluate(w => { ME = { email: w + '@example.com', name: w }; }, w);   // b718: who this is, as loadMe() would (no Google sign-in here)
    await page.evaluate(() => goTo('event', 'ev_r')); await page.waitForTimeout(600);
    const r = await page.evaluate(() => { const v = e => !!e && !e.hidden && e.getBoundingClientRect().height > 0; closeModal();
      const o = { at: CUR_LOC, bar: v(document.getElementById('reconBar')), btn: v(document.querySelector('#invHeading .tl-recon')), menu: !!document.querySelector('#sideNav [data-act="reconcile"], nav [data-act="reconcile"]'), word: /reconcil/i.test(document.querySelector('main').innerText), spill: document.documentElement.scrollWidth > innerWidth + 1 };
      const b = document.createElement('button'); b.dataset.act = 'reconcile'; document.querySelector('main').appendChild(b); b.click(); b.remove(); o.opens = !!document.querySelector('#modal .rc-steps'); closeModal(); return o; });
    const on = (r.bar || w !== 'evl') && r.btn && r.opens,   // b718: the bar's differences are for the person picked to reconcile (evl) only
    off = !r.bar && !r.btn && !r.menu && !r.word && !r.opens;
    ck(`${z.tag}, ${w}: ${sees[w] ? 'has the Reconcile bar and button' : 'sees nothing about reconciling'} ${JSON.stringify(r)}`, r.at === 'ev_r' && (sees[w] ? on : off) && !r.spill && !errors.length);
    if (SHOT && z.w === 390) await page.screenshot({ path: `${SHOT}/rs-${w}.png` }); await page.close();
  }));
  await browser.close(); t.forEach(([n, ok]) => console.log((ok ? 'PASS ' : 'FAIL ') + n));
  const f = t.filter(x => !x[1]).length; console.log(f ? f + ' failed' : 'all ' + t.length + ' passed'); process.exitCode = f ? 1 : 0;
})().catch(e => { console.error('STOPPED', e); process.exit(1); });
