/* Optional, needs Playwright + Chromium: node test/browser-teamkinds635.js   (SHOT=dir keeps screenshots)
   b635 (Gita, 27 Dec 2026: "Team sales - should show different books as different counts ... In the order that they always
   are."): the Whole event / Everyone here card counts each section on its own, in section order. Live since b639. */
const { chromium } = (()=>{ try{ return require('playwright'); }catch(e){ return require(require('child_process').execSync('npm root -g').toString().trim()+'/playwright'); } })();
const fs = require('fs'), path = require('path'), ROOT = path.join(__dirname, '..'), SHOT = process.env.SHOT || '';
require('child_process').execFileSync(process.execPath, [path.join(ROOT, 'server', 'build.cjs')], { stdio: 'ignore' });
const SIZES = [{ tag: 'iPhone SE', w: 320, h: 568 }, { tag: 'Android', w: 360, h: 740 }, { tag: 'iPhone', w: 390, h: 844 }, { tag: 'desktop', w: 1280, h: 900 }];
const t = [], ck = (n, ok, x) => t.push([n + (ok ? '' : ' ' + JSON.stringify(x)), !!ok]);
async function setup(practice) {
  const { DatabaseSync } = require('node:sqlite'), { makeServer } = await import(path.join(ROOT, 'server', 'src', 'core.js'));
  const db = new DatabaseSync(':memory:'), exec = (s, ...p) => { const st = db.prepare(s); return /^\s*select/i.test(s) ? st.all(...p) : (st.run(...p), []); };
  const srv = makeServer({ exec, timeZone: 'UTC', practice, fetchImpl: async () => { throw new Error('offline'); }, googleClientId: 'c', adminEmails: 'owner@example.com' });
  await srv.warm();
  const as = async (who, p) => { exec('INSERT OR REPLACE INTO session (token, email, exp, made) VALUES (?, ?, ?, ?)', 'T-' + who, who + '@example.com', Date.now() + 864e5, Date.now());
    return JSON.parse(await srv.request({ postData: { contents: JSON.stringify(Object.assign({ s: 'T-' + who }, p)) } })); };
  const SA = (await as('owner', { action: 'getState' })).state.activeSeason;
  const O = async (p, w) => { const r = await as(w || 'owner', Object.assign({ season: SA }, p)); if (!r.ok) throw new Error(p.action + ': ' + r.error); return r; };
  const secs = (await O({ action: 'setSections', sections: [{ id: 'big', name: 'Big Books' }, { id: 'aotm', name: 'Adventures' }, { id: 'new', name: 'Diaries', color: '#8E5BA8' }, { id: 'other', name: 'Other' }] })).result;
  const dia = secs.find(x => x.name === 'Diaries').id;
  for (const [id, name, cat] of [['bk_testb1', 'Seasons (English)', 'big'], ['bk_testa1', 'Adventure One', 'aotm'], ['bk_testd1', 'Diary One', dia], ['bk_testo1', 'Bead Bag', 'other']]) await O({ action: 'addBook', id, name, cat });
  await O({ action: 'createRegion', regionId: 'rg', whLoc: 'wh', name: 'India', currencies: 'INR,USD' });
  for (const [id, name] of [['ev', 'Kirtan Mela'], ['ev0', 'Quiet Event']]) await O({ action: 'createEvent', eventId: id, name, regionId: 'rg' });
  for (const [e, role, placeId] of [['sam', 'S', 'ev'], ['rasa', 'RS', 'rg']]) await O({ action: 'peopleAdd', email: e + '@example.com', name: e, role, placeId });
  await O({ action: 'adjustStockBulk', location: 'ev', items: ['bk_testb1', 'bk_testa1', 'bk_testd1', 'bk_testo1'].map(bookId => ({ bookId, delta: 200 })), override: true });
  let n = 0; const sell = (w, bookId, qty, ptype) => O({ action: 'sell', saleId: 's' + (++n), location: 'ev', bookId, qty, legs: [{ type: ptype || 'Cash', cur: 'INR', amt: ptype ? 0 : 100 * qty }], soldBy: w }, w);
  for (let i = 0; i < 6; i++) await sell('owner', 'bk_testb1', 1);
  for (let i = 0; i < 4; i++) await sell('sam', 'bk_testb1', 1);
  for (let i = 0; i < 50; i++) await sell(i % 2 ? 'sam' : 'owner', 'bk_testa1', 1);
  for (let i = 0; i < 3; i++) await sell('owner', 'bk_testd1', 1);
  await sell('owner', 'bk_testb1', 1, 'Gift');
  await as('rasa', { action: 'me' });   // signed in
  return { srv, O, SA, as };
}
(async () => {
  const browser = await chromium.launch();
  const open = async (X, z, who, q) => {
    const page = await browser.newPage({ viewport: { width: z.w, height: z.h }, deviceScaleFactor: 2, isMobile: z.w < 600, hasTouch: z.w < 600 }); page.errs = []; page.on('pageerror', e => page.errs.push(e.message));
    await page.addInitScript(s => { localStorage.setItem('tbs_session', s); localStorage.setItem('practice:tbs_session', s); }, 'T-' + who);
    await page.route('**/*', async route => { const u = route.request().url();
      if (u.startsWith('http://api.test/')) return route.fulfill({ status: 200, contentType: 'application/json', body: String(await X.srv.request({ postData: { contents: route.request().postData() || '{}' } })).replace(/"trainee":(true|1)/g, '"trainee":false') });   // practice shows new features to App Developers only; the others are let through here
      if (u.startsWith('http://app.test/')) { const rel = new URL(u).pathname.replace(/^\/+/, '') || 'index.html';
        if (rel === 'config.js') return route.fulfill({ status: 200, contentType: 'text/javascript', body: `window.TBS_CONFIG = { APPS_SCRIPT_URL: 'http://api.test/', PRACTICE_URL: 'http://api.test/', GOOGLE_CLIENT_ID: 'c', POLL_SECONDS: 3600, LIVE_URL: '' };` });
        const f = path.join(ROOT, rel); if (fs.existsSync(f) && fs.statSync(f).isFile()) return route.fulfill({ status: 200, body: fs.readFileSync(f), contentType: f.endsWith('.html') ? 'text/html' : f.endsWith('.js') ? 'text/javascript' : undefined }); }
      return route.fulfill({ status: 204, body: '' }); });
    await page.goto('http://app.test/index.html' + q); await page.waitForFunction(() => typeof STATE !== 'undefined' && STATE && STATE.events && !STATE.loading && ME, null, { timeout: 20000 });
    page.at = async (k, i) => { await page.evaluate(([a, b]) => { closeModal(); goTo(a, b); }, [k, i]); await page.waitForTimeout(400); };
    page.see = () => page.evaluate(() => { const box = document.querySelector('#totals'), W = e => e.innerText.replace(/\s+/g, ' ').trim();
      const card = [...box.querySelectorAll('.tcard')].find(c => /^(whole event|everyone here)/i.test(c.innerText));
      const cut = [...box.querySelectorAll('.tcard')].some(k => { const r = k.getBoundingClientRect(); return r.right > innerWidth + 1 || [...k.querySelectorAll('*')].some(e => { const q = e.getBoundingClientRect(); return q.width && (q.right > r.right + 1 || q.left < r.left - 1 || q.bottom > r.bottom + 1); }); });
      return { all: W(box), card: card ? W(card) : '', rows: card ? new Set([...card.querySelectorAll('.tm-kind')].map(e => Math.round(e.getBoundingClientRect().top))).size : 0, kinds: card ? [...card.querySelectorAll('.tm-kind')].map(W) : [], clean: !cut && document.documentElement.scrollWidth <= innerWidth + 1 }; });
    return page;
  };
  const WANT = ['10BIG BOOKS', '50ADVENTURES', '3DIARIES'], up = a => a.map(x => x.toUpperCase());
  const same = (k, w) => JSON.stringify(up(k.kinds)) === JSON.stringify(w) && k.clean;
  const P = await setup(true), L = await setup(false);
  await Promise.all(SIZES.map(async z => {
    for (const [X, q, tag] of [[L, '', 'live'], [P, '?practice', 'practice']]) for (const who of ['owner', 'sam', 'rasa']) {
      const p = await open(X, z, who, q), n = `${tag}, ${who}, ${z.tag}: `;
      // The owner's Sales Screen is at events only; a Regional Seller has the card at every level.
      const places = who !== 'rasa' ? [['event', 'ev']] : [['event', 'ev'], ['region', 'rg'], ['season', '']];
      await p.at('event', 'ev'); if (who === 'owner') { await p.click('[data-act="salescreen"]'); await p.waitForTimeout(400); }
      for (const [k, i] of places) { await p.at(k, i); const s = await p.see(); ck(n + k + ' counts each type, in order', same(s, WANT) && (z.w < 390 || s.rows < 3), s); if (z.w > 600 && k === 'event') ck(n + 'side by side', s.rows === 1, s);
        if (SHOT && k === 'event') await p.screenshot({ path: `${SHOT}/team-${tag}-${who}-${z.w}.png` }); }
      if (who !== 'sam') { await p.at('event', 'ev0'); const s = await p.see(); ck(n + 'no sales yet: Big Books and Adventures at 0', same(s, ['0BIG BOOKS', '0ADVENTURES']), s); }
      if (who === 'owner') { await p.at('event', 'ev'); await p.click('[data-act="salescreen"]'); await p.waitForTimeout(400); const s = await p.see(); ck(n + 'Full Screen is as it was', !s.card && s.clean, s); }
      ck(n + 'no page errors', !p.errs.length, p.errs); await p.close();
    }
  }));
  // Last year's Big Books and pre-orders sit under the type they belong to, and long numbers fit.
  await P.O({ action: 'placeMetaSet', kind: 'events', id: 'ev', lastYear: 41 });
  await P.O({ action: 'sell', saleId: 'pre1', location: 'ev', bookId: 'bk_testa1', type: 'PREORDER', qty: 1, legs: [{ type: 'Cash', cur: 'INR', amt: 100 }], soldBy: 'owner' });
  for (const z of SIZES) { const p = await open(P, z, 'sam', '?practice'); await p.at('event', 'ev'); const s = await p.see();
    if (SHOT) await p.screenshot({ path: `${SHOT}/lastyear-${z.w}.png` });
    ck(`${z.tag}: last year under Big Books`, /Big Books Last Year: 41/.test(s.kinds[0] || '') && !/41/.test(s.kinds.slice(1).join()) && s.clean, s);
    const long = await p.evaluate(() => { document.querySelectorAll('.tm-kind').forEach(e => { e.firstChild.textContent = '123456'; }); return 1; }) && await p.see(); ck(`${z.tag}: long counts fit`, long.clean, long);
    await p.close(); }
  // The small line keeps the words Gita hid in Edit Labels ("by everyone selling at this event"), so it stays hidden (b639).
  { const p = await open(L, SIZES[2], 'sam', ''); await p.at('event', 'ev'); const sub = () => p.evaluate(() => { const c = [...document.querySelectorAll('#totals .tcard')].find(x => x.querySelector('.tm-kind')); const e = c.querySelector('.sub'); return [c.querySelector('.label').innerText, e.offsetHeight ? e.innerText.trim() : '']; });
    const was = await sub(); await L.O({ action: 'saveLabel', key: 'Page \u203a Whole event', text: 'TEAM SALES' }); await L.O({ action: 'saveLabel', key: 'Page \u203a by everyone selling at this event', text: '\u0000hide' }); await p.evaluate(() => pull()); await p.waitForTimeout(800);
    const now = await sub(); ck('words changed and hidden in Edit Labels stay so', was[1] === 'by everyone selling at this event' && now[0] === 'TEAM SALES' && now[1] === '', [was, now]); await p.close(); }
  await browser.close(); t.forEach(([n, ok]) => console.log((ok ? 'PASS ' : 'FAIL ') + n));
  const f = t.filter(x => !x[1]).length; console.log(f ? f + ' failed' : 'all ' + t.length + ' passed'); process.exitCode = f ? 1 : 0;
})().catch(e => { console.error('STOPPED', e); process.exit(1); });
