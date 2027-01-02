/* Optional, needs Playwright + Chromium: node test/browser-gone749.js   (SHOT=dir keeps screenshots, ONLY=390 one size)
   b749 (Gita, 2 Jan 2027: "Why are the events in surat no longer listed?"): an event open on the page that the records do not have after
   all (not accepted by the server, undone, deleted) never leaves "A place no longer listed": the page goes to its region. */
const { chromium } = (()=>{ try{ return require('playwright'); }catch(e){ return require(require('child_process').execSync('npm root -g').toString().trim()+'/playwright'); } })();
const fs = require('fs'), path = require('path'), ROOT = path.join(__dirname, '..'), SHOT = process.env.SHOT || '';
require('child_process').execFileSync(process.execPath, [path.join(ROOT, 'server', 'build.cjs')], { stdio: 'ignore' });
const SIZES = [{ tag: 'iPhone SE', w: 320, h: 568, touch: 1 }, { tag: 'Android', w: 360, h: 740, touch: 1 }, { tag: 'iPhone', w: 390, h: 844, touch: 1 }, { tag: 'desktop', w: 1280, h: 900 }].filter(z => !process.env.ONLY || z.w === Number(process.env.ONLY));
(async () => {
  const { DatabaseSync } = require('node:sqlite'), { makeServer } = await import(path.join(ROOT, 'server', 'src', 'core.js'));
  const browser = await chromium.launch(), t = [], ck = (n, ok, why) => t.push([n + (ok || why === undefined ? '' : ' ' + JSON.stringify(why)), !!ok]);
  for (const z of SIZES) { const T = z.tag + ': '; let page, step = '';
    try {
    const db = new DatabaseSync(':memory:'), exec = (s, ...p) => { const st = db.prepare(s); return /^\s*select/i.test(s) ? st.all(...p) : (st.run(...p), []); };
    const srv = makeServer({ exec, timeZone: 'UTC', fetchImpl: async () => { throw new Error('offline'); }, googleClientId: 'c', adminEmails: 'owner@example.com', practice: false });
    const as = async (w, p) => { exec('INSERT OR REPLACE INTO session (token, email, exp, made) VALUES (?, ?, ?, ?)', 'T-' + w, w + '@example.com', Date.now() + 864e5, Date.now());
      return JSON.parse(await srv.request({ postData: { contents: JSON.stringify(Object.assign({ s: 'T-' + w }, p)) } })); };
    const st0 = (await as('owner', { action: 'getState' })).state, SA = st0.activeSeason, B = st0.books[0].id, C = st0.books[1].id;
    const O = async (p, w) => { const r = await as(w || 'owner', Object.assign({ season: SA }, p)); if (!r.ok) throw new Error(p.action + ': ' + r.error); return r; };
    const S = async () => (await O({ action: 'getState' })).state;
    const holds = async loc => ((await S()).rcHolds || []).filter(r => r.status === 'held' && r.location === loc), pays = async loc => ((await S()).recon || []).filter(r => r.location === loc && r.kind === 'pay').map(r => [r.ptype, r.counted, r.status].join(' ')).sort();
    await O({ action: 'createRegion', regionId: 'rg_d', whLoc: 'wh_d', name: 'Surat', currencies: 'INR' });
    for (const [ev, n] of [['ev_a', 'Tex Story'], ['ev_b', 'Govardhana Mahotsav']]) await O({ action: 'createEvent', eventId: ev, name: n, regionId: 'rg_d' });
    await O({ action: 'peopleAdd', email: 'lead@example.com', name: 'A Lead', role: 'RL', placeId: 'rg_d' });
    let refuse = false;
    const open = async w => { step = 'open ' + w; if (page) await page.context().close();
      const ctx = await browser.newContext({ viewport: { width: z.w, height: z.h }, hasTouch: !!z.touch, isMobile: !!z.touch, deviceScaleFactor: SHOT ? 2 : 1 }), p = await ctx.newPage(); p.setDefaultTimeout(8000); p.errs = [];
      p.on('pageerror', e => p.errs.push(e.message)); p.on('dialog', d => d.accept()); await as(w, { action: 'me' });
      await p.addInitScript(s => localStorage.setItem('tbs_session', s), 'T-' + w);
      await p.route('**/*', async route => { const u = route.request().url();
        if (u.startsWith('http://api.test/')) { const q = JSON.parse(route.request().postData() || '{}');
          if (refuse && q.action === 'createEvent') return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ ok: false, error: 'Not accepted.' }) });
          return route.fulfill({ status: 200, contentType: 'application/json', body: await srv.request({ postData: { contents: route.request().postData() || '{}' } }) }); }
        if (u.startsWith('http://app.test/')) { const rel = new URL(u).pathname.slice(1) || 'index.html';
          if (rel === 'config.js') return route.fulfill({ status: 200, contentType: 'text/javascript', body: `window.TBS_CONFIG = { APPS_SCRIPT_URL: 'http://api.test/', GOOGLE_CLIENT_ID: 'c', POLL_SECONDS: 3600, LIVE_URL: '', PRACTICE_URL: '' };` });
          const f = path.join(ROOT, rel); if (fs.existsSync(f) && fs.statSync(f).isFile()) return route.fulfill({ status: 200, body: fs.readFileSync(f), contentType: f.endsWith('.html') ? 'text/html' : 'text/javascript' }); }
        return route.fulfill({ status: 204, body: '' }); });
      await p.goto('http://app.test/index.html'); await p.waitForFunction(() => typeof ME !== 'undefined' && ME && STATE && STATE.events && !STATE.loading && BOOT_SHOW.settled, null, { timeout: 20000 }); await p.waitForTimeout(500);
      page = p; };
    const at = () => page.evaluate(() => ({ l: CUR_LEVEL, c: CUR_LOC, crumb: document.querySelector('#locTabs').innerText.replace(/\s+/g, ' '), opts: [...document.querySelectorAll('#locTabs [data-act="pickloc"] option')].map(o => o.textContent), body: document.body.innerText.includes('A place no longer listed'), wide: document.documentElement.scrollWidth - document.documentElement.clientWidth, theme: document.body.classList.contains('lvl-' + CUR_LEVEL) }));
    const good = async n => { const a = await at(); ck(T + n + ': on Surat, both events listed, nothing "no longer listed"', a.l === 'region' && a.c === 'wh_d' && a.theme && !a.body && a.opts.includes('Tex Story') && a.opts.includes('Govardhana Mahotsav') && a.wide <= 0, a);
      if (SHOT) await page.screenshot({ path: `${SHOT}/gone-${n.replace(/\W+/g, '-')}-${z.w}.png` }); };
    const make = async n => { step = 'make ' + n; await page.evaluate(() => { closeModal(); goTo('region', 'rg_d'); eventModal(); }); await page.fill('#evname', n);
      await page.evaluate(() => { const y = document.querySelector('#modal [name=xpUse][value=no]'); if (y) y.click(); }); await (z.touch ? page.tap('#saveEv') : page.click('#saveEv')); await page.waitForTimeout(1500); };

    for (const w of ['owner', 'lead']) { await open(w);
      await make('Good ' + w); let a = await at(); ck(T + w + ': a new event opens and stays open', a.l === 'event' && a.crumb.includes('Good ' + w), a); await page.waitForTimeout(1500); a = await at(); ck(T + w + ': still open after the next read', a.l === 'event' && a.crumb.includes('Good ' + w), a);
      step = 'undo'; await page.evaluate(() => undoRedo(true)); await page.evaluate(() => undoRedo(true)); await page.waitForTimeout(600);
      const left = ((await S()).events || []).some(e => e.name === 'Good ' + w); if (!left) await good(w + ' undone'); else ck(T + w + ': undone', false, 'still in the records');
      refuse = true; await make('Refused ' + w); refuse = false; await good(w + ' not accepted');
      ck(T + w + ': the change is kept, and said so', /1 change not saved/.test(await page.evaluate(() => document.querySelector('#pendBadge').innerText))); await page.evaluate(() => localStorage.removeItem(NOTSAVED_KEY)); }
    await open('owner'); await make('To delete'); step = 'delete'; await page.evaluate(() => deleteEventModal()); await page.fill('#deName', 'To delete'); await page.click('#deGo'); await page.waitForTimeout(1200); await good('deleted');
    for (const ev of ['ev_a', 'ev_b']) { await page.evaluate(e => goTo('event', e), ev); await page.reload(); await page.waitForFunction(() => typeof ME !== 'undefined' && ME && STATE && BOOT_SHOW.settled, null, { timeout: 20000 }); await page.waitForTimeout(400); const a = await at(); ck(T + ev + ': a refresh stays at the event', a.l === 'event' && a.c === ev && !a.body, a); }
    await page.context().close();
    } catch (e) { ck(T + 'STOPPED at ' + step, false, e.message.slice(0, 300)); if (SHOT && page) await page.screenshot({ path: `${SHOT}/rp-stop-${z.w}.png` }).catch(() => {}); }
    if (page) await page.context().close(); }
  await browser.close();
  t.forEach(([n, ok]) => console.log((ok ? 'PASS ' : 'FAIL ') + n)); const bad = t.filter(x => !x[1]).length;
  console.log(bad ? `\n${bad} of ${t.length} failed` : `\nAll ${t.length} passed`); process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
