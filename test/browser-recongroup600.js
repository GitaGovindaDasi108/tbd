/* Optional, needs Playwright + Chromium: node test/browser-recongroup600.js
   b600 (Gita, 26 Dec 2026: "Push multiple account reconcilation live"): in the live app, Reconcile › Money › 🔗 Reconcile
   several together. Three QRs of one bank account become one line, one count and one statement, pressed at iPhone, Android
   and desktop sizes. The reading of a screenshot is stood in for (it needs Cloudflare). */
const { chromium } = (()=>{ try{ return require('playwright'); }catch(e){ return require(require('child_process').execSync('npm root -g').toString().trim()+'/playwright'); } })();
const fs = require('fs'), path = require('path'), ROOT = path.join(__dirname, '..'), API = 'https://script.google.com/x/exec', SHOT = process.env.SHOT || '';
require('child_process').execFileSync(process.execPath, [path.join(ROOT, 'server', 'build.cjs')], { stdio: 'ignore' });
const t = [], ck = (n, ok, x) => t.push([n + (ok ? '' : ' ' + JSON.stringify(x === undefined ? '' : x)), !!ok]);
const nap = ms => new Promise(r => setTimeout(r, ms));
async function setup(practice) {
  const { DatabaseSync } = require('node:sqlite'), db = new DatabaseSync(':memory:');
  const sql = (s, ...p) => { const st = db.prepare(s); return /^\s*select/i.test(s) ? st.all(...p) : (st.run(...p), []); };
  const { makeServer } = await import(path.join(ROOT, 'server', 'src', 'core.js'));
  const srv = makeServer({ exec: sql, timeZone: 'UTC', practice, fetchImpl: async () => { throw new Error('offline'); }, googleClientId: 'c', adminEmails: 'owner@example.com' });
  ['owner', 'sel'].forEach(w => sql('INSERT INTO session (token, email, exp, made) VALUES (?, ?, ?, ?)', w, w + '@example.com', Date.now() + 864e5, Date.now()));
  const as = (w, p) => srv.request({ postData: { contents: JSON.stringify(Object.assign({}, p, { s: w })) } });
  const O = async p => { await nap(3); const r = JSON.parse(await as('owner', Object.assign({ season: SA }, p))); if (!r.ok) throw new Error(p.action + ': ' + r.error); return r; };
  let SA; const st = (await O({ action: 'getState' })).state; SA = st.activeSeason; const B = st.books[0].id;
  await O({ action: 'createRegion', regionId: 'rg_it', whLoc: 'wh_it', name: 'Italy', currencies: 'EUR,USD' });
  const S = { as, O, SA, B, n: 0 };
  S.state = async w => JSON.parse(await as(w || 'owner', { action: 'getState', season: SA })).state;
  return S;
}
(async () => {
  const live = await setup(false), browser = await chromium.launch(), sizes = [{ tag: 'iPhone', w: 390, h: 844 }, { tag: 'Android', w: 360, h: 740 }, { tag: 'desktop', w: 1280, h: 900 }];
  const open = async (S, z, q) => {
    const page = await browser.newPage({ viewport: { width: z.w, height: z.h } }); page.errs = []; page.on('pageerror', e => page.errs.push(e.message));
    await page.addInitScript(() => { localStorage.setItem('tbs_session', 'owner'); localStorage.setItem('practice:tbs_session', 'owner'); });
    await page.route('**/*', async route => { const url = route.request().url();
      if (url.startsWith(API)) { let p = {}; try { p = JSON.parse(route.request().postData() || '{}'); } catch (e) {} const b = p.action === 'readShot' ? JSON.stringify({ ok: true, result: { items: [10, 20, 30].map(a => ({ amt: a, who: 'Buyer ' + a, when: '26 Dec', dir: 'in' })) } }) : await S.as('owner', p); if (/"ok":false/.test(b.slice(0, 40))) page.errs.push(p.action + ' ' + b.slice(0, 160)); return route.fulfill({ status: 200, contentType: 'application/json', body: b }); }
      if (url.startsWith('http://app.test/')) { const rel = new URL(url).pathname.replace(/^\/+/, '') || 'index.html', f = path.join(ROOT, rel);
        if (rel === 'config.js') return route.fulfill({ status: 200, contentType: 'text/javascript', body: `window.TBS_CONFIG = { APPS_SCRIPT_URL: '${API}', PRACTICE_URL: '${API}', GOOGLE_CLIENT_ID: 'c', POLL_SECONDS: 3600, LIVE_URL: '' };` });
        if (fs.existsSync(f) && fs.statSync(f).isFile()) return route.fulfill({ status: 200, body: fs.readFileSync(f), contentType: f.endsWith('.html') ? 'text/html' : f.endsWith('.js') ? 'text/javascript' : undefined });
        return route.fulfill({ status: 404, body: '' }); }
      return route.fulfill({ status: 204, body: '' }); });
    page.at = async id => { await page.goto('http://app.test/index.html' + q); await page.waitForFunction(() => typeof STATE !== 'undefined' && STATE && STATE.events && ME, null, { timeout: 15000 }); await page.evaluate(() => { RCFLOW_ON = false; });   // b605: this tests the older Reconcile screens
      await page.evaluate(e => { closeModal(); goTo('event', e); }, id); await page.waitForTimeout(500); return page.bar(); };
    page.bar = () => page.evaluate(() => { const b = document.getElementById('reconBar'); return b ? b.innerText.replace(/\s+/g, ' ') : ''; });
    page.fits = () => page.evaluate(() => { const m = document.querySelector('#overlay.show #modal'), box = m || document.getElementById('reconBar');
      return document.documentElement.scrollWidth <= innerWidth + 1 && [...box.querySelectorAll('*')].every(e => { const r = e.getBoundingClientRect(); return !r.width || (r.left >= -1 && r.right <= innerWidth + 1); }); });
    return page;
  };
  const N3 = ['Lakshmi Devi', 'Kubera', 'Ganesha'];
  await Promise.all(sizes.map(async z => {
    const S = z === sizes[0] ? live : await setup(false), p = await open(S, z, ''), n = z.tag + ': ', id = 'ev_Fair';
    await S.O({ action: 'createEvent', eventId: id, name: 'Fair', regionId: 'rg_it' }); await S.O({ action: 'adjustStockBulk', location: id, items: [{ bookId: S.B, delta: 10 }], override: true });
    const sell = (type, amt, i) => S.O({ action: 'sell', saleId: 's' + type[0] + i, location: id, bookId: S.B, legs: [{ type, cur: 'EUR', amt }], soldBy: 'owner' });
    await sell(N3[0], 10, 1); await sell(N3[1], 20, 1); await sell(N3[2], 30, 1); await sell('Cash', 5, 1); await p.at(id);
    const money = async () => { await p.evaluate(e => { reconModal(e, '', true); reconGoStep(1); }, id); await p.waitForTimeout(250); };
    const see = () => p.evaluate(() => { const g = document.querySelector('#modal .rc-grp'); return { grp: g ? g.innerText.replace(/\s+/g, ' ') : '', val: g ? g.querySelector('.rc-pin').value : '', diff: g ? g.querySelector('.cl-diff').textContent : '', rows: [...document.querySelectorAll('#rcPay .rc-pin')].map(i => i.dataset.t), tx: document.querySelector('#modal').textContent }; });
    const save = async () => { await p.evaluate(() => reconGoStep(2)); await p.click('#rcSave'); await p.waitForTimeout(600); };
    const pays = async () => { const m = {}; (await S.state()).recon.filter(r => r.kind === 'pay').sort((a, b) => a.ts < b.ts ? -1 : 1).forEach(r => { m[r.ptype] = [r.expected, r.counted, r.status]; }); return m; };
    await money(); let v = await see(); ck(n + 'three separate lines to start with', !v.grp && N3.every(x => v.rows.includes(x)), v.rows);
    ck(n + 'the 🔗 button shows', await p.isVisible('#rcGrpOpen')); await p.click('#rcGrpOpen'); await p.waitForTimeout(150);
    ck(n + 'Cash is not offered', await p.evaluate(() => document.querySelectorAll('#modal [data-rcgk]').length === 3)); ck(n + 'the ticks fit', await p.fits());
    await p.click('#rcGrpGo'); ck(n + 'none ticked: it says to tick two or more', /Tick two or more/.test(await p.textContent('#modalErr')));
    for (const x of N3) await p.click(`#modal [data-rcgk="${x}|EUR"]`); if (SHOT) await p.screenshot({ path: `${SHOT}/${z.tag}-pick.png` }); await p.click('#rcGrpGo'); await p.waitForTimeout(250);
    v = await see(); ck(n + 'one line, the three added up', N3.every(x => v.grp.includes(x)) && /60 €/.test(v.grp) && v.rows.length === 2, v);
    await p.fill('#modal .rc-grp .rc-pin', '55'); await p.waitForTimeout(500); v = await see(); ck(n + 'its difference shows', /5/.test(v.diff), v.diff); ck(n + 'the line fits', await p.fits()); if (SHOT) await p.screenshot({ path: `${SHOT}/${z.tag}-line.png` });
    await p.fill('#modal .rc-pin[data-t="Cash"]', '5'); await save(); let q = await pays();
    ck(n + 'saved as each of the three, the difference once', N3.reduce((a, x) => a + q[x][0], 0) === 60 && N3.reduce((a, x) => a + q[x][1], 0) === 55 && N3.filter(x => q[x][2] === 'open').length === 1 && q.Cash[2] === 'done', q);
    let b = await p.at(id); ck(n + 'the bar says 5 € short, once', (b.match(/5 € short/g) || []).length === 1, b);
    await money(); v = await see(); ck(n + 'remembered after a reload, with the last count in it', !!v.grp && v.val === '55', v.val);
    await p.setInputFiles('#modal .rc-grp input[type=file]', path.join(ROOT, 'Gurudeva.jpeg')); await p.waitForFunction(() => document.querySelector('#modal .rc-grp .rc-pin').value === '60', null, { timeout: 8000 }).catch(() => 0); v = await see();
    ck(n + 'one 📷 screenshot covers all three and fills in 60', v.val === '60' && /Every .*Lakshmi Devi.* payment in the app matches/.test(v.tx), v); ck(n + 'the statement fits', await p.fits()); if (SHOT) await p.screenshot({ path: `${SHOT}/${z.tag}-shot.png` });
    await save(); q = await pays(); b = await p.at(id); ck(n + 'counted again in full: matched', N3.every(x => q[x][2] === 'done' && q[x][0] === q[x][1]) && !/short/.test(b), [q, b]);
    await money(); v = await see(); ck(n + 'and the latest count is the one shown', v.val === '60', v.val);
    await p.click('[data-rcgrpoff]'); await p.waitForTimeout(250); v = await see(); ck(n + 'Separate them brings back three lines, each with its own money', !v.grp && N3.every(x => v.rows.includes(x)), v.rows);
    ck(n + 'no errors', !p.errs.length, p.errs); await p.close();
  }));
  await browser.close(); t.forEach(([n, ok]) => console.log((ok ? 'PASS ' : 'FAIL ') + n));
  const f = t.filter(x => !x[1]).length; console.log(f ? f + ' failed' : 'all ' + t.length + ' passed'); process.exitCode = f ? 1 : 0;
})().catch(e => { console.error('STOPPED', e); process.exit(1); });
