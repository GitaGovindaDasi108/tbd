/* Optional, needs Playwright + Chromium: node test/browser-rupees602.js
   b602 (Gita, 26 Dec 2026: "undo that rule, and have everything show exactly as it is calculated, to the second decimal
   point"): rupees show their paise. East of Kailash's own figures: Total Collections − Expenses − Donations = Net Sales,
   on the totals card, in Collections by Payment and in the WhatsApp report, on iPhone, Android and desktop, nothing spilling. */
const { chromium } = (()=>{ try{ return require('playwright'); }catch(e){ return require(require('child_process').execSync('npm root -g').toString().trim()+'/playwright'); } })();
const fs = require('fs'), path = require('path'), ROOT = path.join(__dirname, '..'), API = 'https://script.google.com/x/exec', SHOT = process.env.SHOT || '';
require('child_process').execFileSync(process.execPath, [path.join(ROOT, 'server', 'build.cjs')], { stdio: 'ignore' });
const t = [], ck = (n, ok) => t.push([n, !!ok]);
(async () => {
  const { DatabaseSync } = require('node:sqlite'), db = new DatabaseSync(':memory:');
  const sql = (s, ...p) => { const st = db.prepare(s); return /^\s*select/i.test(s) ? st.all(...p) : (st.run(...p), []); };
  const { makeServer } = await import(path.join(ROOT, 'server', 'src', 'core.js'));
  const srv = makeServer({ exec: sql, timeZone: 'UTC', practice: false, googleClientId: 'c', adminEmails: 'owner@example.com', fetchImpl: async u => {
    if (/open\.er-api/.test(u)) return { ok: true, status: 200, text: async () => JSON.stringify({ rates: { USD: 1, INR: 92.946475, EUR: 0.9 }, time_last_update_utc: 'today' }) }; throw new Error('offline'); } });
  await srv.warm();
  sql('INSERT INTO session (token, email, exp, made) VALUES (?, ?, ?, ?)', 'owner', 'owner@example.com', Date.now() + 864e5, Date.now());
  const as = async p => srv.request({ postData: { contents: JSON.stringify(Object.assign({}, p, { s: 'owner' })) } });
  const O = async p => { const r = JSON.parse(await as(p)); if (!r.ok) throw new Error(p.action + ': ' + r.error); return r; };
  const SA = (await O({ action: 'getState' })).state.activeSeason;
  await O({ action: 'addBook', season: SA, id: 'bk_seasons', name: 'Seasons (English)', cat: 'big' });
  await O({ action: 'createRegion', season: SA, regionId: 'rg_d', whLoc: 'wh_d', name: 'Delhi', currencies: 'INR,USD' });
  await O({ action: 'createEvent', season: SA, eventId: 'ev_k', name: 'East of Kailash', regionId: 'rg_d' });
  await O({ action: 'createEvent', season: SA, eventId: 'ev_big', name: 'Big', regionId: 'rg_d' });
  await O({ action: 'adjustStockBulk', season: SA, location: 'ev_k', items: [{ bookId: 'bk_seasons', delta: 100 }], override: true, movePrefix: 'Mprint1' });
  // 24 copies cost 5,959.7535: what East of Kailash's books cost.
  await O({ action: 'expSave', id: 'Xprint01', kind: 'record', location: 'rg_d', date: '2026-12-01', desc: 'Printing', cur: 'INR', amt: 24832.31, forEmail: '*general', bookLink: { k: 'print', src: 'm:Mprint1' } });
  await new Promise(r => setTimeout(r, 20));
  await O({ action: 'sell', season: SA, saleId: 's1', location: 'ev_k', bookId: 'bk_seasons', qty: 1, legs: [{ type: 'Cash', cur: 'INR', amt: 57100 }], soldBy: 'O' });
  for (let i = 0; i < 23; i++) await O({ action: 'sell', season: SA, saleId: 'g' + i, location: 'ev_k', bookId: 'bk_seasons', qty: 1, legs: [{ type: 'Cash', cur: 'INR', amt: 100 }], soldBy: 'O' });
  await O({ action: 'donate', season: SA, saleId: 'd1', location: 'ev_k', legs: [{ type: 'Cash', cur: 'INR', amt: 100 }], soldBy: 'O' }).catch(e => { throw e; });
  await O({ action: 'adjustStockBulk', season: SA, location: 'ev_big', items: [{ bookId: 'bk_seasons', delta: 5 }], override: true });
  await O({ action: 'sell', season: SA, saleId: 'b1', location: 'ev_big', bookId: 'bk_seasons', qty: 1, override: true, legs: [{ type: 'Cash', cur: 'INR', amt: 12345678.45 }], soldBy: 'O' });
  const num = s => Number(String(s).replace(/[^\d.]/g, '')), browser = await chromium.launch();
  for (const z of [{ tag: 'iPhone', w: 390, h: 844 }, { tag: 'Android', w: 360, h: 740 }, { tag: 'desktop', w: 1280, h: 900 }]) {
    const page = await browser.newPage({ viewport: { width: z.w, height: z.h }, deviceScaleFactor: 2 }), errors = []; page.on('pageerror', e => errors.push(e.message));
    await page.addInitScript(() => Storage.prototype.setItem.call(localStorage, 'tbs_session', 'owner'));
    await page.route('**/*', async route => { const url = route.request().url();
      if (url.startsWith(API)) { let p = {}; try { p = JSON.parse(route.request().postData() || '{}'); } catch (e) {} return route.fulfill({ status: 200, contentType: 'application/json', body: await as(p) }); }
      if (url.startsWith('http://app.test/')) { const rel = new URL(url).pathname.replace(/^\/+/, '') || 'index.html', f = path.join(ROOT, rel);
        if (rel === 'config.js') return route.fulfill({ status: 200, contentType: 'text/javascript', body: `window.TBS_CONFIG = { APPS_SCRIPT_URL: '${API}', PRACTICE_URL: '${API}', GOOGLE_CLIENT_ID: 'c', POLL_SECONDS: 3600, LIVE_URL: '' };` });
        if (fs.existsSync(f) && fs.statSync(f).isFile()) return route.fulfill({ status: 200, body: fs.readFileSync(f), contentType: f.endsWith('.html') ? 'text/html' : f.endsWith('.js') ? 'text/javascript' : undefined }); }
      return route.fulfill({ status: 204, body: '' }); });
    await page.goto('http://app.test/index.html'); await page.waitForFunction(() => typeof STATE !== 'undefined' && STATE && STATE.events && ME, null, { timeout: 15000 });
    const see = async (level, id) => { await page.evaluate(([l, i]) => { closeModal(); goTo(l, i); }, [level, id]); await page.waitForTimeout(900);
      return page.evaluate(() => { const box = document.querySelector('#totals'), T = q => { const e = box.querySelector(q); return e ? e.textContent.trim() : ''; };
        const out = [...box.querySelectorAll('.tcard')].some(c => { const r = c.getBoundingClientRect(); return r.right > innerWidth + 1 || [...c.querySelectorAll('*')].some(e => { const q = e.getBoundingClientRect(); return q.width && (q.right > r.right + 1 || q.left < r.left - 1); }); });
        return { tot: T('.tc-q1 .value'), exp: T('.sub-cost').replace(/−?≈?\$.*/, ''), don: T('.sub-don'), net: T('.tc-net'), out, spill: document.documentElement.scrollWidth > innerWidth + 1 }; }); };
    const k = await see('event', 'ev_k'), rep = await page.evaluate(() => String(buildReport('cash')));
    if (SHOT) await page.locator('#totals').screenshot({ path: `${SHOT}/rupees-${z.tag}.png` });
    ck(`${z.tag}: the card shows paise and adds up ${JSON.stringify(k)}`, /5,959\.75/.test(k.exp) && Math.abs(num(k.tot) - num(k.exp) - num(k.don) - num(k.net)) < 0.001 && /\.\d\d$/.test(k.net));
    ck(`${z.tag}: nothing spills`, !k.out && !k.spill);
    const L = w => num((((rep.match(new RegExp(w + '[^\\n]*')) || [''])[0]).match(/₹([\d,.]+)/) || [])[1]);
    ck(`${z.tag}: the WhatsApp report says the same ${L('Net Sales')}`, L('Net Sales') === num(k.net) && L('Expenses') === num(k.exp) && L('Total Collections') === num(k.tot));
    const b = await see('event', 'ev_big'); ck(`${z.tag}: ₹12,345,678.45 in full, inside its card ${JSON.stringify(b)}`, /12,345,678\.45/.test(b.tot) && !b.out && !b.spill);
    if (SHOT) await page.locator('#totals').screenshot({ path: `${SHOT}/rupees-big-${z.tag}.png` });
    for (const [l, i] of [['region', 'rg_d'], ['season', '']]) { const r = await see(l, i); ck(`${z.tag}, ${l}: nothing spills ${JSON.stringify(r)}`, !r.out && !r.spill); }
    ck(`${z.tag}: no page errors ${errors}`, !errors.length); await page.close();
  }
  await browser.close(); t.forEach(([n, ok]) => console.log((ok ? 'PASS ' : 'FAIL ') + n));
  const f = t.filter(x => !x[1]).length; console.log(f ? f + ' failed' : 'all ' + t.length + ' passed'); process.exitCode = f ? 1 : 0;
})().catch(e => { console.error('STOPPED', e); process.exit(1); });
