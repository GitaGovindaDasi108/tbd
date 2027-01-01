/* Optional, needs Playwright + Chromium: node test/browser-reconkeep665.js   (SHOT=dir keeps screenshots)
   b665 (Gita, 28 Dec 2026, "Fix both, live and practice"): a missing book stays listed once the counted books have left, until
   the missed sale is logged; a cash shortage stays when GPay is counted apart from it. Live and practice, iPhone, Android, desktop. */
const { chromium } = (()=>{ try{ return require('playwright'); }catch(e){ return require(require('child_process').execSync('npm root -g').toString().trim()+'/playwright'); } })();
const fs = require('fs'), path = require('path'), ROOT = path.join(__dirname, '..'), API = 'https://script.google.com/x/exec', SHOT = process.env.SHOT || '';
require('child_process').execFileSync(process.execPath, [path.join(ROOT, 'server', 'build.cjs')], { stdio: 'ignore' });
const t = [], ck = (n, ok, x) => t.push([n + (ok ? '' : ' ' + JSON.stringify(x === undefined ? '' : x)), !!ok]), nap = ms => new Promise(r => setTimeout(r, ms));
async function setup(practice) {
  const { DatabaseSync } = require('node:sqlite'), db = new DatabaseSync(':memory:'), { makeServer } = await import(path.join(ROOT, 'server', 'src', 'core.js'));
  const sql = (s, ...p) => { const st = db.prepare(s); return /^\s*select/i.test(s) ? st.all(...p) : (st.run(...p), []); };
  const srv = makeServer({ exec: sql, timeZone: 'UTC', practice, fetchImpl: async () => { throw new Error('offline'); }, googleClientId: 'c', adminEmails: 'owner@example.com' });
  for (const w of ['owner', 'inv']) sql('INSERT INTO session (token, email, exp, made) VALUES (?, ?, ?, ?)', w, w + '@example.com', Date.now() + 864e5, Date.now());
  let SA; const as = (p, w) => srv.request({ postData: { contents: JSON.stringify(Object.assign({}, p, { s: w || 'owner' })) } });
  const O = async p => { await nap(3); const r = JSON.parse(await as(Object.assign({ season: SA }, p))); if (!r.ok) throw new Error(p.action + ': ' + r.error); return r; };
  const st = (await O({ action: 'getState' })).state, B = st.books[0].id; SA = st.activeSeason;
  await O({ action: 'createRegion', regionId: 'rg', whLoc: 'wh', name: 'Delhi', currencies: 'INR' });
  await O({ action: 'peopleAdd', email: 'inv@example.com', name: 'Inv Mukunda', role: 'IN', placeId: 'rg' });
  const S = { as, O, B };
  S.sell = (ev, id, amt) => O({ action: 'sell', saleId: ev + id, location: ev, bookId: B, legs: [{ type: 'Cash', cur: 'INR', amt }] });
  // 21 copies and 3 sales before the count; the count finds 17 of 18, and the cash 1,00,000.50 short.
  S.event = async (ev, name) => { await O({ action: 'createEvent', eventId: ev, name, regionId: 'rg' }); await O({ action: 'adjustStockBulk', location: ev, items: [{ bookId: B, delta: 21 }], override: true });
    for (const i of [0, 1, 2]) await S.sell(ev, 'a' + i, 12500000.5);
    await O({ action: 'closeCount', location: ev, dest: ev, keep: true, minus: true, counts: { [B]: 17 }, ids: {} }); };
  S.pay = (ev, id, ptype, expected, counted) => O({ action: 'reconPay', location: ev, items: [{ id: 'Rp' + ev.replace(/\W/g, '') + id + 'xxxx', ptype, cur: 'INR', expected, counted }] });
  return S;
}
(async () => {
  const browser = await chromium.launch();
  const open = async (S, z, q, w) => {
    const page = await browser.newPage({ viewport: { width: z.w, height: z.h }, isMobile: !!z.touch, hasTouch: !!z.touch, deviceScaleFactor: SHOT ? 2 : 1 }); page.errs = []; page.on('pageerror', e => page.errs.push(e.message));
    await page.addInitScript(require('./rcall.js')); await page.addInitScript(() => { localStorage.setItem('tbs_session', 'owner'); localStorage.setItem('practice:tbs_session', 'owner'); });
    await page.route('**/*', async route => { const url = route.request().url();
      if (url.startsWith(API)) { let p = {}; try { p = JSON.parse(route.request().postData() || '{}'); } catch (e) {} const b = await S.as(p, w); if (/"ok":false/.test(b.slice(0, 40))) page.errs.push(p.action + ' ' + b.slice(0, 160)); return route.fulfill({ status: 200, contentType: 'application/json', body: b }); }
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
  const sizes = [{ tag: 'iPhone SE', w: 320, h: 568, touch: 1 }, { tag: 'Android', w: 360, h: 740, touch: 1 }, { tag: 'iPhone', w: 390, h: 844, touch: 1 }, { tag: 'desktop', w: 1280, h: 900 }];
  for (const practice of [false, true]) for (const z of sizes) {
    const n = (practice ? 'practice ' : 'live ') + z.tag + ': ', S = await setup(practice), p = await open(S, z, practice ? '?practice' : ''), B = S.B;
    const at = async ev => { await p.evaluate(() => pull()); await p.waitForTimeout(400); await p.to('event', ev); return p.bar(); };
    // Books: 3 more sold after the count, then the other 14 go back.
    await S.event('ev_a', 'Noida Ratha-yatra Festival Grounds'); await S.pay('ev_a', 1, 'Cash', 37500001.5, 37500001.5);
    let b = await at('ev_a'); ck(n + 'right after the count: 1 missing', /: 1 missing/.test(b), b);
    await S.O({ action: 'transferMulti', moves: [{ from: 'ev_a', to: 'wh', bookId: B, qty: 10 }], movePrefix: 'Mp' }); b = await at('ev_a'); ck(n + 'some of the books gone: still 1 missing', /: 1 missing/.test(b), b);
    for (const i of [0, 1, 2]) await S.sell('ev_a', 'b' + i, 100);
    await S.O({ action: 'transferMulti', moves: [{ from: 'ev_a', to: 'wh', bookId: B, qty: 4 }], movePrefix: 'Mq' }); b = await at('ev_a'); ck(n + 'all of them sold or gone: still 1 missing, not Reconciled', /: 1 missing/.test(b) && !/Reconciled/.test(b), b);
    if (SHOT) await p.screenshot({ path: `${SHOT}/${n.replace(/\W+/g, '-')}missing.png` }); ck(n + 'the bar fits', await p.fits());
    await p.locator('#reconBar .btn[data-act="reconcile"]').click(); await p.waitForTimeout(500); const m = await p.locator('#modal').innerText(); ck(n + 'Reconcile lists it too', /1\s+missing/.test(m) && !/resolved/.test(m), m); ck(n + 'Reconcile fits', await p.fits());
    const q = await open(S, z, practice ? '?practice' : '', 'inv'); await q.to('event', 'ev_a'); b = await q.bar(); ck(n + (practice ? 'the inventory team sees nothing once it is accepted (b702)' : 'the inventory team, not picked to reconcile, does not see it (b718)'), b === '' || !/missing|To reconcile/.test(b), b); await q.close();
    await S.sell('ev_a', 'found', 100); b = await at('ev_a'); ck(n + 'the missed sale logged: nothing missing', !/missing/.test(b), b);
    await S.O({ action: 'deleteSale', saleId: 'ev_afound' }); b = await at('ev_a'); ck(n + 'that sale deleted: missing again', /: 1 missing/.test(b), b);
    // The missed sale logged before the books leave settles it at once, and it stays settled.
    await S.event('ev_c', 'Gurugram'); await S.sell('ev_c', 'found', 100); b = await at('ev_c'); ck(n + 'a missed sale logged first settles it, as before', !/missing/.test(b), b);
    await S.O({ action: 'transferMulti', moves: [{ from: 'ev_c', to: 'wh', bookId: B, qty: 17 }], movePrefix: 'Mr' }); b = await at('ev_c'); ck(n + 'and it stays settled once the books leave', !/missing/.test(b), b);
    // Money: the cash counted, then GPay on its own.
    await S.event('ev_b', 'Rohini'); await S.O({ action: 'sell', saleId: 'g1', location: 'ev_b', bookId: B, legs: [{ type: 'GPay', cur: 'INR', amt: 98750000 }] }); await S.pay('ev_b', 1, 'Cash', 37500001.5, 37400001);
    b = await at('ev_b'); ck(n + 'the cash is short', /Cash INR: .*1,00,000\.50? short|Cash INR: .*100,?000\.50? short/.test(b), b);
    const before = b;
    // On the page: only GPay typed, the cash box left empty, then Save.
    await p.locator('#reconBar .btn[data-act="reconcile"]').click(); await p.waitForTimeout(400); await p.locator('#rcNext').click(); await p.waitForTimeout(300);
    await p.locator('#modal .rc-pin[data-t="Cash"]').fill(''); await p.locator('#modal .rc-pin[data-t="GPay"]').fill('98750000'); await p.locator('#rcNext').click(); await p.waitForTimeout(300); await p.locator('#rcSave').click(); await p.waitForTimeout(700);
    b = await p.bar(); ck(n + 'saved on the page: the cash is still short', /Cash INR: .* short/.test(b), b);
    const pr = (await S.O({ action: 'getState' })).state.recon.filter(r => r.kind === 'pay' && r.location === 'ev_b'); ck(n + 'both counts are kept', pr.some(r => r.ptype === 'Cash' && r.status === 'open') && pr.some(r => r.ptype === 'GPay' && r.status === 'done'), pr);
    b = await at('ev_b'); ck(n + 'GPay counted on its own: the cash is still short', /Cash INR: .* short/.test(b), [before, b]); ck(n + 'the money bar fits', await p.fits());
    ck(n + 'no errors', !p.errs.length, p.errs); await p.close();
  }
  await browser.close(); t.forEach(([n, ok]) => console.log((ok ? 'PASS ' : 'FAIL ') + n));
  const f = t.filter(x => !x[1]).length; console.log(f ? f + ' failed' : 'all ' + t.length + ' passed'); process.exitCode = f ? 1 : 0;
})().catch(e => { console.error('STOPPED', e); process.exit(1); });
