/* Optional, needs Playwright + Chromium: node test/browser-calendars746.js   (ONLY=390 for one size, SHOT=dir, LIVE=1, OLD=file: another index.html)
   b746 (Gita, 1 Jan 2027: "Make sure all the calendars work when you click them."): every 📅 is pressed, its calendar has to
   open, and a date chosen in it has to show in the box, also while the typed box still has the cursor (Safari). */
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
    const screens = [
      ['Show › Custom Dates', () => { closeModal(); goTo('event', 'ev_c'); sessionStorage.setItem(YR_KEY, 'd'); renderAll(); }, '#yrBar'],
      ['Sale', () => { sessionStorage.removeItem(YR_KEY); renderAll(); saleModal({}); }], ['Multiple Book Sale', () => bundleModal()], ['Donation', () => donationModal()], ['Uncategorized sales', () => uncatModal()],
      ['New event', () => { closeModal(); goTo('region', window.RID); eventModal(); }], ['Opening stock', () => openStockModal()],
      ['Add Stock', async () => { closeModal(); addStockModal(); await nap(600); const pi = document.querySelector('#spPlace .pp-in'); pi.focus(); pi.click(); await nap(200); const pr = document.querySelector(`#spPlace .pp-row[data-loc="${window.WHL}"]`); ['mousedown', 'click'].forEach(k => pr.dispatchEvent(new MouseEvent(k, { bubbles: true, cancelable: true }))); await nap(900); const q = document.querySelector('#spBody input.ss-q, #spBody .bulk input[type="number"]'); if (q) { q.value = '5'; q.dispatchEvent(new Event('input', { bubbles: true })); }
        const t = [...document.querySelectorAll('#modal label')].find(l => /Books Need to Travel/.test(l.textContent)); if (t) t.click(); await nap(500); }],
      ['Transfer', async () => { transferStockModal({ fromLoc: window.WHL, toLoc: 'ev_c' }); await nap(1200); const q = document.querySelector('#xfBody .xf-in'); q.value = '5'; q.dispatchEvent(new Event('input', { bubbles: true }));
        const t = document.querySelector('#xfBody [data-xft="travel"]'); if (t) t.click(); await nap(300); document.querySelector('#xfGo').click(); await nap(500); }],
      ['Expenses', async () => { await expensesModal(); await nap(600); const b = document.querySelector('#xAdd, [data-act="expadd"], #modal .exp-add'); if (b && !document.querySelector('#xDate')) { b.click(); await nap(300); } }],
      ['Dates & Repeats', `(async () => { await datesModal(); await nap(600); })()`],
      ...['expenses', 'perbook'].map(x => ['Finance › ' + x, `(async () => { closeModal(); await nap(700); await finGo('${x}'); await nap(900); })()`, '#finPage']),
    ];
    await page.evaluate(r => { window.RID = r[0]; window.WHL = r[1]; window.nap = k => new Promise(x => setTimeout(x, k)); window.calEl = (q, i) => [...document.querySelector(q).querySelectorAll('.dt-wrap, input[type="datetime-local"]')][i]; }, [R, WH]);
    for (const [name, open, root] of screens) {
      let err = ''; try { await page.evaluate(open); } catch (e) { err = e.message.split('\n')[0]; } await W(600);
      if (err) { ck(`${tag}: ${name} opens`, false, err); continue; }
      const q = root || '#modal';
      // Boxes on a later step of the same window are shown too, so that each is pressed.
      const list = await page.evaluate(q => { const r = document.querySelector(q); [...r.querySelectorAll('.dt-wrap, input[type="datetime-local"]')].forEach((e, i) => { e.dataset.cal = i;
        for (let p = e; p && p !== r; p = p.parentElement) { if (p.hidden) p.hidden = false; if (p.tagName === 'DETAILS') p.open = true; if (getComputedStyle(p).display === 'none') p.style.setProperty('display', 'block', 'important'); } });
        return [...r.querySelectorAll('[data-cal]')].map(e => ({ i: e.dataset.cal, dt: e.tagName === 'INPUT', see: !!e.offsetParent })); }, q);
      const res = [];
      for (const x of list.filter(x => x.see)) {
        const at = await page.evaluate(([q, x]) => { const e = calEl(q, x.i), c = x.dt ? e : e.querySelector('.dt-cal'); c.scrollIntoView({ block: 'center', inline: 'center' });
          const z = c.getBoundingClientRect(); return { x: x.dt ? z.right - 18 : z.left + z.width / 2, y: z.top + z.height / 2, in: z.right <= innerWidth + 1 && z.left >= 0 }; }, [q, x]);
        if (!x.dt) await page.evaluate(([q, x]) => calEl(q, x.i).querySelector('.dt-txt').focus({ preventScroll: true }), [q, x]);
        await page.mouse.click(at.x, at.y); await W(150);
        const r = await page.evaluate(([q, x]) => { const e = calEl(q, x.i), d = x.dt ? e : e.querySelector('input[type="date"]'), o = { open: d.matches(':open') }; if (x.dt) return o;
          const t = e.querySelector('.dt-txt'); t.focus();   // as Safari leaves it
          Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(d, '2026-12-15'); ['input', 'change'].forEach(k => d.dispatchEvent(new Event(k, { bubbles: true })));
          return o; }, [q, x]);
        if (!x.dt) { await W(150); Object.assign(r, await page.evaluate(([q, x]) => {   // (Custom Dates draws its boxes again)
          const e = calEl(q, x.i);
          const t = e.querySelector('.dt-txt'), o = { show: t.value }; t.focus(); t.blur(); o.kept = e.querySelector('input[type="date"]').value; return o; }, [q, x])); }
        await page.keyboard.press('Escape'); res.push(Object.assign({ i: x.i, in: at.in }, r));
        if (!(await page.evaluate(q => { const r = document.querySelector(q); return r && !!r.offsetParent; }, q))) { res.push('closed'); break; }
      }
      const ok = res.length && res.every(r => r.open && r.in && (r.show === undefined || name === 'Opening stock' ||   /* never before the first books came */
        (r.show === '12/15/2026' && r.kept === '2026-12-15')));
      ck(`${tag}: ${name}: ${res.length} calendar${res.length === 1 ? '' : 's'} open${res.length === 1 ? 's' : ''} when pressed, and the date chosen shows`, ok, res);
      if (SHOT) await page.screenshot({ path: `${SHOT}/cal-${name.replace(/\W+/g, '-')}-${width}.png` });
    }
    ck(tag + ': no page errors', !errors.length, errors); await page.close();
  }
  await browser.close(); console.log(bad ? bad + ' FAILED' : 'calendars746: all ' + n + ' passed'); process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
