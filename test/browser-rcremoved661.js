/* Optional, needs Playwright + Chromium: node test/browser-rcremoved661.js   (SHOT=dir keeps screenshots)
   b661 (Gita, 28 Dec 2026: "Remove 2 and 3 from practice"): 🔁 Recount and the separate line for sales made after a count
   are gone from practice. The real server code, at iPhone, Android and desktop sizes: practice says what live says after a
   count, and the rows the old feature left in practice change nothing. */
const { chromium } = (()=>{ try{ return require('playwright'); }catch(e){ return require(require('child_process').execSync('npm root -g').toString().trim()+'/playwright'); } })();
const fs = require('fs'), path = require('path'), ROOT = path.join(__dirname, '..'), API = 'https://script.google.com/x/exec', SHOT = process.env.SHOT || '';
require('child_process').execFileSync(process.execPath, [path.join(ROOT, 'server', 'build.cjs')], { stdio: 'ignore' });
const t = [], ck = (n, ok, x) => t.push([n + (ok ? '' : ' ' + JSON.stringify(x === undefined ? '' : x)), !!ok]), nap = ms => new Promise(r => setTimeout(r, ms));
const MONEY = [['EUR', 10], ['INR', 12500000.5], ['VND', 987654321]], EV = 'ev_a';
async function setup(practice, leftovers) {
  const { DatabaseSync } = require('node:sqlite'), db = new DatabaseSync(':memory:');
  const sql = (s, ...p) => { const st = db.prepare(s); return /^\s*select/i.test(s) ? st.all(...p) : (st.run(...p), []); };
  const { makeServer } = await import(path.join(ROOT, 'server', 'src', 'core.js'));
  const make = () => makeServer({ exec: sql, timeZone: 'UTC', practice, fetchImpl: async () => { throw new Error('offline'); }, googleClientId: 'c', adminEmails: 'owner@example.com' });
  let srv = make(), SA;
  sql('INSERT INTO session (token, email, exp, made) VALUES (?, ?, ?, ?)', 'owner', 'owner@example.com', Date.now() + 864e5, Date.now());
  const as = p => srv.request({ postData: { contents: JSON.stringify(Object.assign({}, p, { s: 'owner' })) } });
  const O = async p => { await nap(3); const r = JSON.parse(await as(Object.assign({ season: SA }, p))); if (!r.ok) throw new Error(p.action + ': ' + r.error); return r; };
  const st = (await O({ action: 'getState' })).state, B = st.books[0].id; SA = st.activeSeason;
  await O({ action: 'createRegion', regionId: 'rg_it', whLoc: 'wh_it', name: 'Italy', currencies: 'EUR,INR,VND' });
  await O({ action: 'createEvent', eventId: EV, name: 'Rome Ratha-yatra Festival Grounds', regionId: 'rg_it' });
  await O({ action: 'adjustStockBulk', location: EV, items: [{ bookId: B, delta: 20 }], override: true });
  const sell = (saleId, type, cur, amt, x) => O(Object.assign({ action: 'sell', saleId, location: EV, bookId: B, legs: [{ type, cur, amt }], soldBy: 'owner' }, x));
  for (const [cur, amt] of MONEY) await sell('s_' + cur, 'Cash', cur, amt);
  await sell('s_pend', 'Pending', 'EUR', 10, { pending: true });
  await O({ action: 'closeCount', location: EV, dest: EV, keep: true, minus: true, counts: { [B]: 12 }, ids: {} });
  await O({ action: 'reconPay', location: EV, items: MONEY.map(([cur, amt]) => ({ id: 'Rcc' + cur + 'xxx', ptype: 'Cash', cur, expected: amt, counted: amt })) });
  await nap(20); for (const [cur, amt] of MONEY) await sell('late_' + cur, 'Cash', cur, amt);
  await O({ action: 'markPaid', saleId: 's_pend', payType: 'Cash' });
  if (leftovers) {   // what the old feature could have left behind in practice
    const cols = JSON.parse(sql("SELECT cols FROM tbl WHERE name = '_recon'")[0].cols); let seq = sql("SELECT MAX(seq) AS n FROM row WHERE t = '_recon'")[0].n;
    for (const [kind, answer, cur] of [['before', 'late_EUR', ''], ['after', 's_INR', ''], ['got', 's_pend', 'EUR'], ['out', 's_VND', '']]) {
      const o = { id: 'Rleft' + kind, ts: new Date().toISOString(), location: EV, kind, bookId: kind === 'out' ? B : '', ptype: cur ? 'Cash' : '', cur, expected: 0, counted: cur ? 10 : 1, status: 'done', answer };
      sql('INSERT INTO row (t, seq, v) VALUES (?, ?, ?)', '_recon', ++seq, JSON.stringify(cols.map(c => o[c] === undefined ? '' : o[c]))); }
    srv = make();
  }
  return { as, O, B, count: () => sql("SELECT COUNT(*) AS n FROM row WHERE t = '_recon'")[0].n, state: async () => (await O({ action: 'getState' })).state };
}
(async () => {
  const rows = async S => (await S.state()).recon.map(r => [r.kind, r.ptype, r.cur, r.expected, r.counted, r.status, r.gone ? 'gone' : ''].join('|')).sort().join('\n');
  const live = await setup(false), old = await setup(true, true), fresh = await setup(true);
  ck('leftover rows are really there', old.count() === live.count() + 4, [old.count(), live.count()]);
  ck('practice keeps the same rows as live', fresh.count() === live.count() && await rows(fresh) === await rows(live), await rows(fresh));
  ck('rows the old feature left are sent to nobody', await rows(old) === await rows(live), await rows(old));
  const rr = JSON.parse(await fresh.as({ action: 'reconRecount', location: EV, counts: { [fresh.B]: 9 }, from: { [fresh.B]: 12 } })); ck('the server refuses Recount', !rr.ok, rr);
  const browser = await chromium.launch();
  const open = async (S, z, q) => {
    const page = await browser.newPage({ viewport: { width: z.w, height: z.h }, isMobile: !!z.touch, hasTouch: !!z.touch, deviceScaleFactor: SHOT ? 2 : 1 }); page.errs = []; page.on('pageerror', e => page.errs.push(e.message));
    await page.addInitScript(require('./rcall.js')); await page.addInitScript(() => { localStorage.setItem('tbs_session', 'owner'); localStorage.setItem('practice:tbs_session', 'owner'); });
    await page.route('**/*', async route => { const url = route.request().url();
      if (url.startsWith(API)) { let p = {}; try { p = JSON.parse(route.request().postData() || '{}'); } catch (e) {} const b = await S.as(p); if (/"ok":false/.test(b.slice(0, 40))) page.errs.push(p.action + ' ' + b.slice(0, 160)); return route.fulfill({ status: 200, contentType: 'application/json', body: b }); }
      if (url.startsWith('http://app.test/')) { const rel = new URL(url).pathname.replace(/^\/+/, '') || 'index.html', f = path.join(ROOT, rel);
        if (rel === 'config.js') return route.fulfill({ status: 200, contentType: 'text/javascript', body: `window.TBS_CONFIG = { APPS_SCRIPT_URL: '${API}', PRACTICE_URL: '${API}', GOOGLE_CLIENT_ID: 'c', POLL_SECONDS: 3600, LIVE_URL: '' };` });
        if (fs.existsSync(f) && fs.statSync(f).isFile()) return route.fulfill({ status: 200, body: fs.readFileSync(f), contentType: f.endsWith('.html') ? 'text/html' : f.endsWith('.js') ? 'text/javascript' : undefined });
        return route.fulfill({ status: 404, body: '' }); }
      return route.fulfill({ status: 204, body: '' }); });
    await page.goto('http://app.test/index.html' + q); await page.waitForFunction(() => typeof STATE !== 'undefined' && STATE && STATE.events && ME, null, { timeout: 15000 });
    page.to = async (kind, id) => { await page.evaluate(([k, e]) => { closeModal(); goTo(k, e); }, [kind, id]); await page.waitForTimeout(500); };
    page.bar = () => page.evaluate(() => { const b = document.getElementById('reconBar'); return b ? b.innerText.replace(/\s+/g, ' ') : ''; });
    page.fits = () => page.evaluate(() => { const m = document.querySelector('#overlay.show #modal'), box = m || document.getElementById('reconBar');
      return document.documentElement.scrollWidth <= innerWidth + 1 && [...box.querySelectorAll('*')].every(e => { const r = e.getBoundingClientRect(); return !r.width || (r.left >= -1 && r.right <= innerWidth + 1); }); });
    return page;
  };
  for (const z of [{ tag: 'iPhone SE', w: 320, h: 568, touch: 1 }, { tag: 'Android', w: 360, h: 740, touch: 1 }, { tag: 'iPhone', w: 390, h: 844, touch: 1 }, { tag: 'desktop', w: 1280, h: 900 }]) {
    const n = z.tag + ': ', lp = await open(live, z, ''), said = {};
    for (const [k, id] of [['event', EV], ['region', 'rg_it']]) { await lp.to(k, id); said[k] = await lp.bar(); }
    ck(n + 'live: no line for later sales', /To reconcile/.test(said.event) && !/Since then/.test(said.event), said.event); await lp.close();
    for (const [S, name] of [[old, 'practice with leftovers'], [fresh, 'practice']]) {
      const p = await open(S, z, '?practice');
      for (const [k, id] of [['region', 'rg_it'], ['event', EV]]) { await p.to(k, id); const b = await p.bar(); ck(n + name + ', ' + k + ': the same bar as live', b === said[k], [b, said[k]]); ck(n + name + ', ' + k + ': the bar fits', !b || await p.fits()); }
      if (SHOT && S === old) await p.screenshot({ path: `${SHOT}/${z.tag}-bar.png` });
      ck(n + name + ': no Count the new money', !await p.locator('[data-act="recsince"]').count());
      await p.locator('#reconBar .btn[data-act="reconcile"]').click(); await p.waitForTimeout(600);
      const m = await p.locator('#modal').innerText(); ck(n + name + ': Edit reconciliation shows, Recount does not', await p.locator('#rcEdit').isVisible() && !/Recount/i.test(m), m.slice(0, 300)); ck(n + name + ': Reconcile fits', await p.fits());
      if (SHOT && S === old) await p.screenshot({ path: `${SHOT}/${z.tag}-reconcile.png` });
      ck(n + name + ': no errors', !p.errs.length, p.errs); await p.close();
    }
  }
  await browser.close(); t.forEach(([n, ok]) => console.log((ok ? 'PASS ' : 'FAIL ') + n));
  const f = t.filter(x => !x[1]).length; console.log(f ? f + ' failed' : 'all ' + t.length + ' passed'); process.exitCode = f ? 1 : 0;
})().catch(e => { console.error('STOPPED', e); process.exit(1); });
