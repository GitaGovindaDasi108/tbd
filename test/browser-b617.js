/* Optional, needs Playwright + Chromium: node test/browser-b617.js
   b617 (Gita, 27 Dec 2026 8:07 AM IST: "I need to give anyone this permission, even if they aren't on an admin level"):
   a Seller named as the Cash person sees Reconcile with only the cash, sends it for review; another Seller sees nothing. */
const { chromium } = (()=>{ try{ return require('playwright'); }catch(e){ return require(require('child_process').execSync('npm root -g').toString().trim()+'/playwright'); } })();
const fs = require('fs'), path = require('path'), ROOT = path.join(__dirname, '..'), SHOT = process.env.SHOT || '';
require('child_process').execFileSync(process.execPath, [path.join(ROOT, 'server', 'build.cjs')], { stdio: 'ignore' });
(async () => {
  const { DatabaseSync } = require('node:sqlite'), db = new DatabaseSync(':memory:');
  const sql = (s, ...p) => { const st = db.prepare(s); return /^\s*select/i.test(s) ? st.all(...p) : (st.run(...p), []); };
  const { makeServer } = await import(path.join(ROOT, 'server', 'src', 'core.js'));
  const srv = makeServer({ exec: sql, timeZone: 'UTC', fetchImpl: async () => { throw new Error('offline'); }, googleClientId: 'c', adminEmails: 'owner@example.com', practice: true });
  for (const w of ['owner', 'cash', 'sel', 'as']) sql('INSERT INTO session (token, email, exp, made) VALUES (?, ?, ?, ?)', w, w + '@example.com', Date.now() + 864e5, Date.now());
  const as = async (w, p) => srv.request({ postData: { contents: JSON.stringify(Object.assign({}, p, { s: w })) } }), t = [], ck = (n, ok) => t.push([n, !!ok]);
  const O = async p => { const r = JSON.parse(await as('owner', p)); if (!r.ok) throw new Error(p.action + ': ' + r.error); return r; };
  const st = (await O({ action: 'getState' })).state, SA = st.activeSeason, B = st.books[0].id;
  await O({ action: 'createRegion', season: SA, regionId: 'rg_d', whLoc: 'wh_d', name: 'Delhi', currencies: 'INR' });
  await O({ action: 'createEvent', season: SA, eventId: 'ev_r', name: 'Noida', regionId: 'rg_d' });
  for (const w of ['cash', 'sel']) await O({ action: 'peopleAdd', email: w + '@example.com', name: w === 'cash' ? 'Cash Dasi' : 'Other Dasi', role: 'S', placeId: 'ev_r' });
  await O({ action: 'peopleAdd', email: 'as@example.com', name: 'All Sales Dasi', role: 'AS', placeId: '' });
  await O({ action: 'adjustStockBulk', season: SA, location: 'ev_r', items: [{ bookId: B, delta: 6 }], override: true });
  await O({ action: 'sell', season: SA, saleId: 's1', location: 'ev_r', bookId: B, legs: [{ type: 'Cash', cur: 'INR', amt: 250 }], override: true });
  await O({ action: 'sell', season: SA, saleId: 's2', location: 'ev_r', bookId: B, legs: [{ type: 'GPay', cur: 'INR', amt: 250 }], override: true });
  await O({ action: 'reconOwner', season: SA, location: 'ev_r', email: 'owner@example.com', name: 'Owner' });
  const ppl = JSON.parse(await as('owner', { action: 'reconPeople', season: SA, location: 'ev_r', part: 'cash' })).result.map(x => x.name);
  ck('the Cash list has the Sellers (' + ppl.join(', ') + ')', ppl.indexOf('Cash Dasi') >= 0 && ppl.indexOf('Other Dasi') >= 0);
  await O({ action: 'reconOwner', season: SA, location: 'ev_r', part: 'cash', email: 'cash@example.com', name: 'Cash Dasi' });
  await O({ action: 'reconOwner', season: SA, location: 'ev_r', part: 'digital', email: 'as@example.com', name: 'All Sales Dasi' });
  const browser = await chromium.launch();
  for (const z of [{ tag: 'iPhone', w: 390, h: 844, touch: 1 }, { tag: 'Android', w: 360, h: 740, touch: 1 }, { tag: 'desktop', w: 1400, h: 900 }]) for (const w of ['cash', 'sel', 'as']) {
    const ctx = await browser.newContext({ viewport: { width: z.w, height: z.h }, hasTouch: !!z.touch, isMobile: !!z.touch }), page = await ctx.newPage(), errors = [];
    page.on('pageerror', e => errors.push(e.message)); page.on('dialog', d => d.accept());
    await page.addInitScript(k => { localStorage.setItem('practice:tbs_session', k); localStorage.setItem('tbs_session', k);
      // Practice shows new features to App Developers only (others are trainees there; Gita sees it through View as). Here the Seller is let through, to test the feature itself.
      const set = Storage.prototype.setItem; Storage.prototype.setItem = function (key, v) { if (/tbs_me$/.test(key)) { try { const o = JSON.parse(v); if (o) { delete o.trainee; v = JSON.stringify(o); } } catch (e) {} } return set.call(this, key, v); }; }, w);
    await page.route('**/*', async route => { const url = route.request().url();
      if (url.includes('script.google.com') || /workers\.dev/.test(url)) { let q = {}; try { q = JSON.parse(route.request().postData() || '{}'); } catch (e) {} return route.fulfill({ status: 200, contentType: 'application/json', headers: { 'Access-Control-Allow-Origin': '*' }, body: await as(w, q) }); }
      if (url.endsWith('/config.js')) return route.fulfill({ status: 200, contentType: 'text/javascript',
        body: fs.readFileSync(path.join(__dirname, 'config.test.js'), 'utf8').replace('CLASSIC_ADMIN: true', 'CLASSIC_ADMIN: false, GOOGLE_CLIENT_ID: "c", PRACTICE_URL: "https://script.google.com/macros/s/TEST/exec"') });
      if (url.startsWith('http://app.test/')) { const rel = new URL(url).pathname.replace(/^\/+/, '') || 'index.html', f = path.join(ROOT, rel === 'config.js' ? 'test/config.test.js' : rel);
        if (fs.existsSync(f) && fs.statSync(f).isFile()) return route.fulfill({ status: 200, body: fs.readFileSync(f), contentType: f.endsWith('.html') ? 'text/html' : f.endsWith('.js') ? 'text/javascript' : undefined });
        return route.fulfill({ status: 404, body: '' }); }
      return route.fulfill({ status: 204, body: '' }); });
    await page.goto('http://app.test/index.html?practice'); await page.waitForFunction(() => typeof STATE !== 'undefined' && STATE && STATE.events, null, { timeout: 20000 }); await page.waitForTimeout(600);
    await page.evaluate(() => goTo('event', 'ev_r')); await page.waitForTimeout(700);
    const r = await page.evaluate(() => { const v = e => !!e && !e.hidden && e.getBoundingClientRect().height > 0; closeModal();
      const o = { dbg: [PRACTICE_NEW, TRAINEE, typeof rcPartMine==='function' && (STATE.recon||[]).length, CUR_LEVEL, isHQ(), maySeeRecon('ev_r')].join('|'), btn: v(document.querySelector('#invHeading .tl-recon')) };
      if (o.btn) { document.querySelector('#invHeading .tl-recon').click(); }
      const m = document.querySelector('#modal .m-body'); o.text = m ? m.innerText.replace(/\s+/g, ' ').slice(0, 300) : '';
      o.cash = /Cash/.test(o.text); o.gpay = /GPay/.test(o.text);
      o.spill = [...document.querySelectorAll('#modal *')].some(e => e.scrollWidth > e.clientWidth + 1 && !['auto', 'scroll', 'hidden'].includes(getComputedStyle(e).overflowX) && e.clientWidth > 0);
      return o; });
    if (SHOT) await page.screenshot({ path: `${SHOT}/b617-${z.tag}-${w}.png` });
    if (w === 'cash') {
      ck(`${z.tag}, Cash Seller: Reconcile shows only the cash ${JSON.stringify({ dbg: r.dbg, btn: r.btn, cash: r.cash, gpay: r.gpay, spill: r.spill })}`, r.btn && r.cash && !r.gpay && !r.spill && !errors.length);
      if (z.tag === 'desktop') {
        const sent = await page.evaluate(async () => { const w = ms => new Promise(r => setTimeout(r, ms));
          const i = [...document.querySelectorAll('#modal input[type=number]')].find(x => x.offsetParent); if (i) { i.value = '250'; i.dispatchEvent(new Event('input', { bubbles: true })); }
          const nx = [...document.querySelectorAll('#modal button')].find(x => /Next/.test(x.textContent) && x.offsetParent); if (nx) { nx.click(); await w(1200); }
          const b = [...document.querySelectorAll('#modal button')].find(x => (/review|submit/i.test(x.textContent) || x.id === "rcSave") && !x.disabled && x.offsetParent);
          if (!b) return 'no button: ' + [...document.querySelectorAll('#modal button')].map(x => x.textContent.trim()).join('|'); const tx = b.textContent.trim(); b.click(); await w(2500); return 'clicked ' + tx; });
        await page.screenshot({ path: (SHOT || '/tmp') + '/b617-sent.png' });
        const holds = (JSON.parse(await as('owner', { action: 'getState', season: SA })).state.rcHolds || []).map(x => x.status + ':' + (x.sum || {}).part);
        ck('desktop, Cash Seller sends the cash for review (' + sent + ' → ' + holds.join(',') + ')', holds.indexOf('held:cash') >= 0);
      }
    } else if (w === 'as') ck(`${z.tag}, All Sales as the Digital person: only GPay ${JSON.stringify({ btn: r.btn, cash: r.cash, gpay: r.gpay, spill: r.spill })}`, r.btn && r.gpay && !/Cash INR/.test(r.text) && !r.spill && !errors.length);
    else ck(`${z.tag}, another Seller: sees nothing about reconciling ${JSON.stringify({ btn: r.btn })}`, !r.btn && !errors.length);
    await ctx.close();
  }
  await browser.close(); t.forEach(([n, ok]) => console.log((ok ? 'PASS ' : 'FAIL ') + n));
  const f = t.filter(x => !x[1]).length; console.log(f ? f + ' failed' : 'all ' + t.length + ' passed'); process.exitCode = f ? 1 : 0;
})().catch(e => { console.error('STOPPED', e); process.exit(1); });
