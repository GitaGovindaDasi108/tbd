/* Optional, needs Playwright + Chromium: node test/browser-reconowner718.js
   b718 (Gita, 30 Dec 2026, 11:32 AM IST, of "To reconcile (1) · Seasons (English): 1 missing": "The person selected to reconcile is
   the ONLY PERSON who sees this."): each role signs in at an event counted with a book missing and cash short, evl picked to reconcile;
   then nobody picked, and the lead who passes it sees it. */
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
  const look = async (w, z) => {
    const page = await browser.newPage({ viewport: { width: z.w, height: z.h } }), errors = []; page.on('pageerror', e => errors.push(e.message));
    await page.addInitScript(k => { localStorage.setItem('tbs_session', k); }, w);
    await page.route('**/*', async route => { const url = route.request().url();
      if (url.includes('script.google.com')) { let q = {}; try { q = JSON.parse(route.request().postData() || '{}'); } catch (e) {} return route.fulfill({ status: 200, contentType: 'application/json', body: await as(w, q) }); }
      if (url.startsWith('http://app.test/')) { const rel = new URL(url).pathname.replace(/^\/+/, '') || 'index.html', f = path.join(ROOT, rel === 'config.js' ? 'test/config.test.js' : rel);
        if (fs.existsSync(f) && fs.statSync(f).isFile()) return route.fulfill({ status: 200, body: fs.readFileSync(f), contentType: f.endsWith('.html') ? 'text/html' : f.endsWith('.js') ? 'text/javascript' : undefined });
        return route.fulfill({ status: 404, body: '' }); }
      return route.fulfill({ status: 204, body: '' }); });
    await page.goto('http://app.test/index.html'); await page.waitForFunction(() => typeof STATE !== 'undefined' && STATE && STATE.events, null, { timeout: 20000 }); await page.waitForTimeout(600);
    // The test server has no Google sign-in, so who this is is set as loadMe() would.
    await page.evaluate(w => { ME = { email: w + '@example.com', name: w }; }, w);
    await page.evaluate(() => goTo('event', 'ev_r')); await page.waitForTimeout(600);
    const r = await page.evaluate(() => { closeModal(); const b = document.getElementById('reconBar'), tx = b ? b.textContent.replace(/\s+/g, ' ').trim() : '';
      const sp = b ? b.scrollWidth > b.clientWidth + 1 || b.getBoundingClientRect().right > innerWidth + 1 : false;
      return { at: CUR_LOC, list: /To reconcile|missing|short/.test(tx), done: /Reconciled\./.test(tx), tx: tx.slice(0, 90), spill: sp }; });
    if (SHOT && z.w === 390) await page.screenshot({ path: `${SHOT}/ro-${w}.png` }); await page.close();
    return Object.assign(r, { errors });
  };
  const Z = [{ tag: 'iPhone', w: 390, h: 844 }, { tag: 'Android', w: 360, h: 740 }, { tag: 'desktop', w: 1280, h: 900 }];
  for (const z of Z) await Promise.all(Object.keys(who).map(async w => { const r = await look(w, z), mine = w === 'evl';
    ck(`${z.tag}, ${w}: ${mine ? 'picked to reconcile, sees what is missing and short' : 'not picked, sees no differences and no "Reconciled."'} ${JSON.stringify(r)}`, r.at === 'ev_r' && (mine ? r.list : !r.list && !r.done) && !r.spill && !r.errors.length); }));
  // Nobody picked: the people who pass it (the Regional Lead, an admin) see it, as before; sellers still don't.
  await O({ action: 'reconOwner', season: SA, location: 'ev_r', email: '', name: '' });
  for (const z of Z.slice(0, 1)) await Promise.all(['owner', 'lead', 'sel', 'regsel'].map(async w => { const r = await look(w, z), sees = w === 'owner' || w === 'lead';
    ck(`${z.tag}, nobody picked, ${w}: ${sees ? 'sees it' : 'sees nothing'} ${JSON.stringify(r)}`, r.at === 'ev_r' && r.list === sees && !r.errors.length); }));
  await browser.close(); t.forEach(([n, ok]) => console.log((ok ? 'PASS ' : 'FAIL ') + n));
  const f = t.filter(x => !x[1]).length; console.log(f ? f + ' failed' : 'all ' + t.length + ' passed'); process.exitCode = f ? 1 : 0;
})().catch(e => { console.error('STOPPED', e); process.exit(1); });
