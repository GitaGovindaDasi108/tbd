/* Optional, needs Playwright + Chromium: node test/browser-reconnotes569.js
   b569 (Gita, 23 Dec 2026: "right now, no one needs to see the reconcile notes other than me."): the notes reach the
   app's owner only. Nobody else's copy of the data has the words, their Reconcile has no Notes box, and finishing it
   leaves the owner's notes and the flag as they are. The page talks to the real server code (live). */
const { chromium } = (()=>{ try{ return require('playwright'); }catch(e){ return require(require('child_process').execSync('npm root -g').toString().trim()+'/playwright'); } })();
const fs = require('fs'), path = require('path'), ROOT = path.join(__dirname, '..'), SHOT = process.env.SHOT || '', WORDS = 'Two boxes were wet';
require('child_process').execFileSync(process.execPath, [path.join(ROOT, 'server', 'build.cjs')], { stdio: 'ignore' });
(async () => {
  const { DatabaseSync } = require('node:sqlite'), db = new DatabaseSync(':memory:');
  const sql = (s, ...p) => { const st = db.prepare(s); return /^\s*select/i.test(s) ? st.all(...p) : (st.run(...p), []); };
  const { makeServer } = await import(path.join(ROOT, 'server', 'src', 'core.js'));
  const srv = makeServer({ exec: sql, timeZone: 'UTC', fetchImpl: async () => { throw new Error('offline'); }, googleClientId: 'c', adminEmails: 'owner@example.com' });
  const who = { owner: '', uni: 'U', lead: 'RL', inv: 'IN', evl: 'EL', both: 'S+IN' };
  Object.keys(who).forEach(w => sql('INSERT INTO session (token, email, exp, made) VALUES (?, ?, ?, ?)', w, w + '@example.com', Date.now() + 864e5, Date.now()));
  const as = async (w, p) => srv.request({ postData: { contents: JSON.stringify(Object.assign({}, p, { s: w })) } }), J = async (w, p) => JSON.parse(await as(w, p));
  const t = [], ck = (n, ok) => t.push([n, !!ok]), O = async p => { const r = await J('owner', p); if (!r.ok) throw new Error(p.action + ': ' + r.error); return r; };
  const st = (await O({ action: 'getState' })).state, SA = st.activeSeason, B = st.books.slice(0, 2).map(b => b.id);
  await O({ action: 'createRegion', season: SA, regionId: 'rg_it', whLoc: 'wh_it', name: 'Italy', currencies: 'EUR,USD' });
  await O({ action: 'createEvent', season: SA, eventId: 'ev_r', name: 'Rome', regionId: 'rg_it' });
  for (const [e, r] of Object.entries(who)) for (const role of r.split('+').filter(Boolean)) await O({ action: 'peopleAdd', email: e + '@example.com', name: e, role, placeId: role === 'U' ? '' : role === 'EL' || role === 'S' ? 'ev_r' : 'rg_it' });
  await O({ action: 'adjustStockBulk', season: SA, location: 'ev_r', items: B.map(b => ({ bookId: b, delta: 5 })), override: true });
  await O({ action: 'reconNote', season: SA, location: 'ev_r', text: WORDS, flag: true });
  const row = s => ((s || {}).recon || []).find(r => r.kind === 'note' && r.location === 'ev_r') || {};
  for (const w of Object.keys(who)) {
    const raw = await as(w, { action: 'getState', season: SA }), s = JSON.parse(raw).state;
    ck(`${w}: ${w === 'owner' ? 'gets the notes' : 'never gets the words'}, and sees the flag`, raw.includes(WORDS) === (w === 'owner') && row(s).answer === 'flagged');
    if (w === 'owner') continue;
    const r = await as(w, { action: 'reconNote', season: SA, location: 'ev_r', text: 'overwritten', wantState: true });
    ck(`${w}: cannot write over them`, JSON.parse(r).ok === false && !r.includes(WORDS));
    const c = await as(w, { action: 'closeCount', season: SA, location: 'ev_r', dest: 'ev_r', keep: true, counts: { [B[0]]: 5 }, wantState: true });
    ck(`${w}: a save sent back carries no words`, !c.includes(WORDS));
  }
  const log = await as('uni', { action: 'activity', season: SA }); ck('Activity Log says it changed, without the words', !log.includes(WORDS));
  const browser = await chromium.launch();
  for (const z of [{ tag: 'iPhone', w: 390, h: 844 }, { tag: 'Android', w: 360, h: 740 }, { tag: 'desktop', w: 1280, h: 900 }]) for (const w of ['owner', 'uni', 'lead', 'inv', 'both']) {
    const page = await browser.newPage({ viewport: { width: z.w, height: z.h } }), errors = []; let me = null;
    page.on('pageerror', e => errors.push(e.message)); page.on('dialog', d => d.accept());
    await page.addInitScript(require('./rcall.js')); await page.addInitScript(k => { localStorage.setItem('tbs_session', k); }, w);
    await page.route('**/*', async route => {
      const url = route.request().url();
      if (url.includes('script.google.com')) { let q = {}; try { q = JSON.parse(route.request().postData() || '{}'); } catch (e) {} const r = await J(w, q); return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(r) }); }
      if (url.startsWith('http://app.test/')) { const rel = new URL(url).pathname.replace(/^\/+/, '') || 'index.html', f = path.join(ROOT, rel === 'config.js' ? 'test/config.test.js' : rel);
        if (fs.existsSync(f) && fs.statSync(f).isFile()) return route.fulfill({ status: 200, body: fs.readFileSync(f), contentType: f.endsWith('.html') ? 'text/html' : f.endsWith('.js') ? 'text/javascript' : undefined });
        return route.fulfill({ status: 404, body: '' }); }
      return route.fulfill({ status: 204, body: '' }); });
    const n = `${z.tag}, ${w}: `;
    await page.goto('http://app.test/index.html'); await page.waitForTimeout(1300);
    me = (await J(w, { action: 'me' })).result; await page.evaluate(m => { if (m) ME = m; }, me);
    await page.evaluate(() => { goTo('event', 'ev_r'); reconModal('ev_r'); document.querySelectorAll('#modal .rc-in').forEach(i => { i.value = i.dataset.exp; i.dispatchEvent(new Event('input', { bubbles: true })); }); });
    await page.waitForTimeout(150);
    // b659, live since b724: the Notes box is at the foot of the Books and Money pages, the owner's only.
    const nb = await page.evaluate(() => [...document.querySelectorAll('#modal textarea')].filter(e => e.offsetParent).map(e => e.value));
    for (let i = 0; i < 5 && await page.locator('#rcNext').isVisible(); i++) { await page.click('#rcNext'); await page.waitForTimeout(80); }
    const v = await page.evaluate(() => { const m = document.querySelector('#modal'), b = document.querySelector('#rcSave'), r = b.getBoundingClientRect(); return { owner: !!(ME && ME.owner), me: !!ME, box: !!m.querySelector('#rcNote'), val: (m.querySelector('#rcNote') || {}).value || '', step: [...m.querySelectorAll('.rc-dot')].pop().textContent, says: /Notes/.test(m.innerText),
      save: !!b.offsetParent && r.right <= innerWidth && r.bottom <= innerHeight, out: [...m.querySelectorAll('*')].filter(e => { const q = e.getBoundingClientRect(); return q.width && q.right > innerWidth + 1; }).length }; });
    const own = w === 'owner';
    ck(n + (own ? 'Notes box with the words on Books' : 'no Notes box') + ', Save shows, nothing overflows ' + JSON.stringify([nb, v]), v.me && v.owner === own && (own ? nb.length === 1 && nb[0] === WORDS : !nb.length) && !v.box && !v.says && v.save && !v.out);
    if (SHOT) await page.screenshot({ path: `${SHOT}/notes-${w}-${z.w}.png` });
    await page.click('#rcSave'); await page.waitForTimeout(500);
    const now = row((await O({ action: 'getState', season: SA })).state);
    ck(n + 'Save works, the notes and the flag stay', now.note === WORDS && now.answer === 'flagged' && !errors.length && await page.evaluate(() => !document.querySelector('#overlay').classList.contains('show') || /^Saved/.test(document.querySelector('#modal').innerText))); if (errors.length) console.log(errors);
    await page.close();
  }
  await browser.close(); t.forEach(([n, ok]) => console.log((ok ? 'PASS ' : 'FAIL ') + n));
  const bad = t.filter(x => !x[1]).length; console.log(bad ? bad + ' failed' : 'all ' + t.length + ' passed'); process.exitCode = bad ? 1 : 0;
})().catch(e => { console.error('STOPPED', e); process.exit(1); });
