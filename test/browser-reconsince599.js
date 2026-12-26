/* Optional, needs Playwright + Chromium: node test/browser-reconsince599.js
   b599 (Gita, 26 Dec 2026: "We need to make sales done after reconcilkiation a seamless experience."; practice first): what a
   count found stays put, later sales get a line of their own, only the new money is counted, and the books follow. The real
   server code in practice, pressed at iPhone, Android and desktop sizes; the live app as it was. */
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
  // An event with 10 copies, one cash sale of 10 €, then counted.
  S.event = async (id, count, cash, pend) => {
    await O({ action: 'createEvent', eventId: id, name: id.slice(3), regionId: 'rg_it' });
    await O({ action: 'adjustStockBulk', location: id, items: [{ bookId: B, delta: 10 }], override: true });
    await S.sell(id, 'Cash'); if (pend) await S.sell(id, 'Pending', { pending: true, saleId: id + '_pend' });
    await O({ action: 'closeCount', location: id, dest: id, keep: true, minus: true, counts: { [B]: count }, ids: {} });
    await O({ action: 'reconPay', location: id, items: [{ id: 'Rcc' + id.replace(/\W/g, '') + 'x', ptype: 'Cash', cur: 'EUR', expected: 10, counted: cash }] });
  };
  S.sell = async (id, type, x) => { const saleId = (x && x.saleId) || id + '_' + (++S.n); await O(Object.assign({ action: 'sell', saleId, location: id, bookId: B, legs: [{ type, cur: 'EUR', amt: 10 }], soldBy: 'owner' }, x)); return saleId; };
  S.state = async w => JSON.parse(await as(w || 'owner', { action: 'getState', season: SA })).state;
  return S;
}
(async () => {
  const live = await setup(false), browser = await chromium.launch(), sizes = [{ tag: 'iPhone', w: 390, h: 844 }, { tag: 'Android', w: 360, h: 740 }, { tag: 'desktop', w: 1280, h: 900 }];
  const open = async (S, z, q) => {
    const page = await browser.newPage({ viewport: { width: z.w, height: z.h } }); page.errs = []; page.on('pageerror', e => page.errs.push(e.message));
    await page.addInitScript(() => { localStorage.setItem('tbs_session', 'owner'); localStorage.setItem('practice:tbs_session', 'owner'); });
    await page.route('**/*', async route => { const url = route.request().url();
      if (url.startsWith(API)) { let p = {}; try { p = JSON.parse(route.request().postData() || '{}'); } catch (e) {} const b = await S.as('owner', p); if (/"ok":false/.test(b.slice(0, 40))) page.errs.push(p.action + ' ' + b.slice(0, 160)); return route.fulfill({ status: 200, contentType: 'application/json', body: b }); }
      if (url.startsWith('http://app.test/')) { const rel = new URL(url).pathname.replace(/^\/+/, '') || 'index.html', f = path.join(ROOT, rel);
        if (rel === 'config.js') return route.fulfill({ status: 200, contentType: 'text/javascript', body: `window.TBS_CONFIG = { APPS_SCRIPT_URL: '${API}', PRACTICE_URL: '${API}', GOOGLE_CLIENT_ID: 'c', POLL_SECONDS: 3600, LIVE_URL: '' };` });
        if (fs.existsSync(f) && fs.statSync(f).isFile()) return route.fulfill({ status: 200, body: fs.readFileSync(f), contentType: f.endsWith('.html') ? 'text/html' : f.endsWith('.js') ? 'text/javascript' : undefined });
        return route.fulfill({ status: 404, body: '' }); }
      return route.fulfill({ status: 204, body: '' }); });
    page.at = async id => { await page.goto('http://app.test/index.html' + q); await page.waitForFunction(() => typeof STATE !== 'undefined' && STATE && STATE.events && ME, null, { timeout: 15000 });
      await page.evaluate(e => { closeModal(); goTo('event', e); }, id); await page.waitForTimeout(500); return page.bar(); };
    page.bar = () => page.evaluate(() => { const b = document.getElementById('reconBar'); return b ? b.innerText.replace(/\s+/g, ' ') : ''; });
    page.fits = () => page.evaluate(() => { const m = document.querySelector('#overlay.show #modal'), box = m || document.getElementById('reconBar');
      return document.documentElement.scrollWidth <= innerWidth + 1 && [...box.querySelectorAll('*')].every(e => { const r = e.getBoundingClientRect(); return !r.width || (r.left >= -1 && r.right <= innerWidth + 1); }); });
    return page;
  };
  await Promise.all(sizes.map(async z => {
    const S = await setup(true), p = await open(S, z, '?practice'), n = z.tag + ': ', shot = async f => { if (SHOT) await p.screenshot({ path: `${SHOT}/${z.tag}-${f}.png` }); };
    // 1. Everything matched, then two cash sales and a GPay one.
    await S.event('ev_Match', 9, 10); let b = await p.at('ev_Match');
    ck(n + 'right after the count: Reconciled, nothing since', /^Reconciled\. Books/.test(b) && !/Since/.test(b), b);
    await S.sell('ev_Match', 'Cash'); await S.sell('ev_Match', 'Cash'); await S.sell('ev_Match', 'GPay'); b = await p.at('ev_Match');
    ck(n + 'later sales get their own line', /Reconciled \d.*Since then: 3 sales, .*20.* cash, .*10.* GPay\./.test(b) && !/Not counted yet|short/.test(b), b);
    ck(n + 'the line fits', await p.fits()); await shot('line');
    await p.click('[data-act="recsince"]'); await p.waitForTimeout(250); let m = await p.evaluate(() => document.querySelector('#modal').innerText.replace(/\s+/g, ' '));
    ck(n + 'the window asks for the new money only, and says how many books should be left', /Cash EUR/i.test(m) && /GPay EUR/i.test(m) && /3 sold since the count, 6 should be here now/.test(m), m);
    ck(n + 'the window fits', await p.fits()); await shot('window');
    await p.click('#rsGo'); await p.waitForTimeout(500); b = await p.bar();
    ck(n + 'one tap on Yes, all here: Reconciled again', /^Reconciled\. Books/.test(b) && !/Since/.test(b), b);
    b = await p.at('ev_Match'); ck(n + 'and still so after a reload', /^Reconciled\. Books/.test(b) && !/Since/.test(b), b);
    await S.sell('ev_Match', 'Cash'); await p.at('ev_Match'); await p.click('[data-act="recsince"]'); await p.fill('[data-rsk="Cash|EUR"]', '4');
    ck(n + 'the button says Save once an amount is typed', (await p.textContent('#rsGo')) === 'Save'); await p.click('#rsGo'); await p.waitForTimeout(500); b = await p.at('ev_Match');
    ck(n + 'less than came in: only that difference is listed', /To reconcile \(1\).*Cash EUR: .*6.* short/.test(b), b);
    // 2. A missing book and short cash stay as found.
    await S.event('ev_Short', 8, 4); await S.sell('ev_Short', 'Cash'); await S.sell('ev_Short', 'GPay'); b = await p.at('ev_Short');
    ck(n + '1 missing stays 1 missing, 6 € short stays 6 € short', /1 missing/.test(b) && /Cash EUR: 6 € short/.test(b) && /Since then: 2 sales/.test(b) && !/Not counted yet/.test(b), b);
    ck(n + 'the full line fits', await p.fits()); await shot('short');
    await p.evaluate(() => reconModal('ev_Short')); await p.waitForTimeout(250); m = await p.evaluate(() => { const i = document.querySelector('#modal .rc-pin[data-t="Cash"]'); return { v: i.value, tx: document.querySelector('#modal').textContent }; });
    ck(n + 'the full Reconcile does not offer the old amount as today’s', m.v === '' && /came in since\. Type everything you have now/.test(m.tx) && /1 missing/.test(m.tx), m.v); await p.evaluate(() => closeModal());
    await p.click('[data-act="recsince"]'); await p.click('#rsGo'); await p.waitForTimeout(500); b = await p.at('ev_Short');
    ck(n + 'counting the new money keeps what was found', /1 missing/.test(b) && /Cash EUR: 6 € short/.test(b) && !/Since/.test(b), b);
    await S.O({ action: 'transferMulti', moves: [{ from: 'ev_Short', to: 'wh_it', bookId: S.B, qty: 6 }] }); b = await p.at('ev_Short');
    ck(n + 'the counted books sent back: the missing one is still listed', /1 missing/.test(b), b);
    // 3. A forgotten sale logged late explains the missing book.
    await S.event('ev_Late', 8, 20); await S.sell('ev_Late', 'Cash'); b = await p.at('ev_Late');
    ck(n + 'a late entry first counts as new', /1 missing/.test(b) && /10 € over/.test(b) && /1 sale/.test(b), b);
    await p.click('[data-act="recsince"]'); await p.click('.rs-det summary'); await p.click('[data-rsb]'); await p.waitForTimeout(400); ck(n + 'the list of sales fits', await p.fits()); await shot('late'); b = await p.at('ev_Late');
    ck(n + 'ticked as made before the count: book and money both explained', /^Reconciled\. Books/.test(b), b);
    await S.O({ action: 'reconNote', location: 'ev_Late', before: (await S.state()).recon.find(r => r.kind === 'before').answer.split(','), on: false });
    b = await p.at('ev_Late'); ck(n + 'unticked: as it was', /1 missing/.test(b) && /1 sale/.test(b), b);
    // 4. Extra book: a later sale deleted settles nothing, the wrong earlier one does.
    await S.event('ev_Extra', 10, 10); let id = await S.sell('ev_Extra', 'Cash'); b = await p.at('ev_Extra'); ck(n + '1 extra stays 1 extra', /1 extra/.test(b), b);
    await S.O({ action: 'deleteSale', saleId: id }); b = await p.at('ev_Extra'); ck(n + 'a later sale deleted: still 1 extra, nothing since', /1 extra/.test(b) && !/Since/.test(b), b);
    id = (await S.state()).sales.find(s => s.location === 'ev_Extra').saleId; await S.O({ action: 'deleteSale', saleId: id }); b = await p.at('ev_Extra'); ck(n + 'the wrong sale deleted: no extra left', !/extra/.test(b), b);
    // 5. A payment collected after the count, on a sale from before it.
    await S.event('ev_Paid', 8, 10, true); b = await p.at('ev_Paid'); ck(n + 'a pending sale does not upset the count', /^Reconciled\. Books/.test(b), b);
    await S.O({ action: 'markPaid', saleId: 'ev_Paid_pend', payType: 'Cash' }); b = await p.at('ev_Paid');
    ck(n + 'its payment is new money, not a shortfall', /Since then: 1 payment collected, .*10.* cash/.test(b) && !/short/.test(b), b);
    await p.click('[data-act="recsince"]'); await p.click('#rsGo'); await p.waitForTimeout(500); b = await p.at('ev_Paid'); ck(n + 'and counts with one tap', /^Reconciled\. Books/.test(b), b);
    // 6. A sale made by someone else while the window is open is not swallowed.
    await S.event('ev_Race', 9, 10); await S.sell('ev_Race', 'Cash'); await p.at('ev_Race'); await p.click('[data-act="recsince"]'); await S.sell('ev_Race', 'Cash');
    await p.click('#rsGo'); await p.waitForTimeout(500); b = await p.at('ev_Race'); ck(n + 'a sale made meanwhile stays new', /Since then: 1 sale, .*10.* cash/.test(b) && !/short/.test(b), b);
    // 7. Undo.
    await p.click('[data-act="recsince"]'); await p.click('#rsGo'); await p.waitForTimeout(500); b = await p.at('ev_Race'); ck(n + 'counted', /^Reconciled\. Books/.test(b), b);
    await p.click('#undoBtn'); await p.waitForTimeout(500); await p.evaluate(() => { const y = document.querySelector('.sure-ov [data-sure="1"]'); if (y) y.click(); }); await p.waitForTimeout(900); b = await p.at('ev_Race'); ck(n + '↶ takes the count back', /Since then: 1 sale/.test(b), b);
    b = await p.evaluate(() => { goTo('region', 'rg_it'); }).then(() => p.waitForTimeout(500)).then(p.bar); ck(n + 'the region names each place with new money', /Race: Money counted .*Since then: 1 sale/.test(b) && await p.fits(), b); await shot('region');
    ck(n + 'no errors', !p.errs.length, p.errs); await p.close();
    if (z.w === 390) { await S.O({ action: 'peopleAdd', email: 'sel@example.com', name: 'sel', role: 'S', placeId: 'ev_Race' }); const r = (await S.state('sel')).recon || []; ck('a seller is sent none of it', !r.some(x => x.kind !== 'owner'), r); }
  }));
  // The live app is as it was.
  const lp = await open(live, sizes[0], ''); await live.event('ev_Live', 8, 4, true); await live.sell('ev_Live', 'Cash'); await live.O({ action: 'markPaid', saleId: 'ev_Live_pend', payType: 'Cash' }); const lb = await lp.at('ev_Live');
  ck('live: unchanged (no new line, no new rows)', !/Since then/.test(lb) && /26 € short/.test(lb) && !(await live.state()).recon.some(r => r.gone || /got|out|before|after/.test(r.kind)), lb);
  await browser.close(); t.forEach(([n, ok]) => console.log((ok ? 'PASS ' : 'FAIL ') + n));
  const f = t.filter(x => !x[1]).length; console.log(f ? f + ' failed' : 'all ' + t.length + ' passed'); process.exitCode = f ? 1 : 0;
})().catch(e => { console.error('STOPPED', e); process.exit(1); });
