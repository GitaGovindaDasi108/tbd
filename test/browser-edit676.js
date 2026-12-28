/* Optional, needs Playwright + Chromium: node test/browser-edit676.js   (SHOT=dir keeps screenshots, ONLY=390 one size)
   Gita, 28 Dec 2026: "'Edit' means I am taken to the protocol where I filled out the information. The information that I
   originally filled out appears in the protocol as I filled it out. When I change information, only the information I changed is
   updated. Nothing else is duplicated, recreated, or deleted. Just what changes, changes."
   Each Edit is opened in the app from the record, saved untouched (nothing may change), then saved with one thing changed. */
const { chromium } = (()=>{ try{ return require('playwright'); }catch(e){ return require(require('child_process').execSync('npm root -g').toString().trim()+'/playwright'); } })();
const fs = require('fs'), path = require('path'), ROOT = path.join(__dirname, '..'), SHOT = process.env.SHOT || '';
require('child_process').execFileSync(process.execPath, [path.join(ROOT, 'server', 'build.cjs')], { stdio: 'ignore' });
const SIZES = [{ tag: 'iPhone SE', w: 320, h: 568, touch: 1, ios: 1 }, { tag: 'iPhone', w: 390, h: 844, touch: 1, ios: 1 }, { tag: 'Android', w: 412, h: 780, touch: 1 }, { tag: 'desktop', w: 1280, h: 900 }].filter(z => !process.env.ONLY || z.w === Number(process.env.ONLY));
(async () => {
  const { DatabaseSync } = require('node:sqlite'), { makeServer } = await import(path.join(ROOT, 'server', 'src', 'core.js'));
  const browser = await chromium.launch(), t = [], ck = (n, ok, why) => t.push([n + (ok || why === undefined ? '' : ' ' + JSON.stringify(why).slice(0, 900)), !!ok]);
  for (const z of SIZES) { const T = z.tag + ': '; let page, step = '';
    try {
    const db = new DatabaseSync(':memory:'), exec = (s, ...p) => { const st = db.prepare(s); return /^\s*select/i.test(s) ? st.all(...p) : (st.run(...p), []); };
    const srv = makeServer({ exec, timeZone: 'UTC', fetchImpl: async () => { throw new Error('offline'); }, googleClientId: 'c', adminEmails: 'owner@example.com', practice: true });
    exec('INSERT OR REPLACE INTO session (token, email, exp, made) VALUES (?, ?, ?, ?)', 'T-owner', 'owner@example.com', Date.now() + 864e5, Date.now());
    const as = async p => JSON.parse(await srv.request({ postData: { contents: JSON.stringify(Object.assign({ s: 'T-owner' }, p)) } }));
    const st0 = (await as({ action: 'getState' })).state, SA = st0.activeSeason, B = st0.books[0].id, C = st0.books[1].id;
    const O = async p => { const r = await as(Object.assign({ season: SA }, p)); if (!r.ok) throw new Error(p.action + ': ' + r.error); return r; };
    const state = async () => (await O({ action: 'getState' })).state, exps = async () => (await O({ action: 'expList', scope: 'all' })).result;
    const log = async () => { const L = (await O({ action: 'activity' })).result || []; return Array.isArray(L) ? L : L.list || []; };
    await O({ action: 'setMyName', name: 'Gita Govinda Dasi' });
    await O({ action: 'createRegion', regionId: 'rg_d', whLoc: 'wh_d', name: 'Delhi', currencies: 'INR,EUR' });
    await O({ action: 'createRegion', regionId: 'rg_p', whLoc: 'wh_p', name: 'Poland', currencies: 'PLN' });
    await O({ action: 'createEvent', eventId: 'ev_n', name: 'Noida Ratha-yatra Festival Grounds', regionId: 'rg_d' });
    await O({ action: 'adjustStockBulk', location: 'wh_d', items: [{ bookId: B, delta: 90 }, { bookId: C, delta: 90 }], note: 'start', override: true, movePrefix: 'Ma' });
    /* Everything the app keeps, but not the log, the undo journal and versions. */
    const all = () => { const o = {}; exec("SELECT name FROM sqlite_master WHERE type='table'").map(x => x.name).filter(n => !/^sqlite_|session/.test(n)).forEach(n => { o[n] = exec('SELECT * FROM "' + n + '"').map(r => JSON.stringify(r)); }); return o; };
    const rows = () => { const o = all(), out = {}; (o.row || []).forEach(r => { const x = JSON.parse(r); if (!/^_(activity|journal|undo|meta|idem|versions?)/.test(x.t)) out[x.t + '#' + x.seq] = x.v; }); Object.keys(o).filter(n => /exp/i.test(n)).forEach(n => o[n].forEach((r, i) => { out[n + '#' + i] = r; })); return out; };
    const diff = (a, b) => [...new Set(Object.keys(a).concat(Object.keys(b)))].filter(k => a[k] !== b[k]).map(k => (a[k] ? b[k] ? 'changed ' : 'gone ' : 'new ') + k);
    const ctx = await browser.newContext({ viewport: { width: z.w, height: z.h }, hasTouch: !!z.touch, isMobile: !!z.touch, deviceScaleFactor: SHOT ? 2 : 1 }); page = await ctx.newPage(); page.setDefaultTimeout(8000);
    const errs = [], sent = []; page.on('console', m => { if (process.env.LOG) console.log('  [' + m.type() + ']', m.text().slice(0, 300)); }); if (process.env.LOG) page.on('pageerror', e => console.log('PAGEERR', e.stack.slice(0, 500))); page.on('pageerror', e => errs.push(e.message)); page.on('dialog', d => d.accept());
    await page.addInitScript(s => { localStorage.setItem('tbs_session', s); localStorage.setItem('practice:tbs_session', s); }, 'T-owner');
    let html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8'); if (z.ios) html = html.replace('</head>', '<style>*{overflow-anchor:none !important}</style></head>');
    await page.route('**/*', async route => { const u = route.request().url();
      if (u.startsWith('http://api.test/')) { const d = route.request().postData() || '{}', q = JSON.parse(d), body = await srv.request({ postData: { contents: d } }); sent.push([q.action, (JSON.parse(body) || {}).error || '', q]); return route.fulfill({ status: 200, contentType: 'application/json', body }); }
      if (u.startsWith('http://app.test/')) { const rel = new URL(u).pathname.slice(1) || 'index.html';
        if (rel === 'index.html') return route.fulfill({ status: 200, contentType: 'text/html', body: html });
        if (rel === 'config.js') return route.fulfill({ status: 200, contentType: 'text/javascript', body: `window.TBS_CONFIG = { APPS_SCRIPT_URL: 'http://api.test/', GOOGLE_CLIENT_ID: 'c', POLL_SECONDS: 3600, LIVE_URL: '', PRACTICE_URL: 'http://api.test/' };` });
        const f = path.join(ROOT, rel); if (fs.existsSync(f) && fs.statSync(f).isFile()) return route.fulfill({ status: 200, body: fs.readFileSync(f), contentType: 'text/javascript' }); }
      return route.fulfill({ status: 204, body: '' }); });
    const ev = (f, a) => page.evaluate(f, a), wait = ms => page.waitForTimeout(ms);
    const shot = async n => { if (SHOT) await page.screenshot({ path: `${SHOT}/${n.replace(/\W+/g, '-')}-${z.w}.png` }); };
    const fits = async n => { const bad = await ev(() => [...document.querySelectorAll('#modal *')].filter(e => { const r = e.getBoundingClientRect(); if (!r.width || !e.offsetParent) return false;
        let q = e.parentElement; while (q && q !== document.body) { if (/auto|scroll/.test(getComputedStyle(q).overflowX) && !q.matches('.m-body')) return false; q = q.parentElement; }
        return r.right > document.documentElement.clientWidth + 1 || r.left < -1; }).map(e => e.tagName + '.' + e.className + ':' + e.innerText.slice(0, 30)).slice(0, 4));
      ck(T + n + ': nothing bleeds', !bad.length, bad); await shot(n); };
    const err = () => ev(() => (document.querySelector('#modalErr') || {}).innerText || '');
    // A real tap: the button must show, inside the screen, with nothing over it.
    const tap = async s => { step = 'tap ' + s; const l = typeof s === 'string' ? page.locator(s).locator('visible=true').first() : s; await l.scrollIntoViewIfNeeded(); await (z.touch ? l.tap() : l.click()); await wait(250); };
    const fill = async (s, v) => { step = 'fill ' + s; const l = page.locator(s).locator('visible=true').first(); await l.scrollIntoViewIfNeeded(); await l.fill(v); };
    const saved = async () => { step += ' > saving'; await wait(200); await page.waitForFunction(() => inflight === 0, null, { timeout: 8000 }); await wait(400); };
    const val = s => ev(s => { const e = document.querySelector(s); return e ? e.type === 'checkbox' || e.type === 'radio' ? e.checked : e.value : null; }, s);
    /* On through the pages of a form to its last button. */
    const through = async n => { for (let i = 0; i < 6 && await ev(() => document.querySelector('#overlay').classList.contains('show')); i++) { let b = page.locator('#modal .m-foot .btn:not(.btn-ghost)').locator('visible=true').last(); if (!i && !await b.count()) b = page.locator('#modal .m-body .btn-primary').locator('visible=true').last(); if (!await b.count()) break; const was = await ev(() => document.querySelector('#modal').innerText);
        await tap(b); await saved(); const e = await err(); if (e) { ck(T + n + ': saves', false, e); break; } if (await ev(() => document.querySelector('#overlay').classList.contains('show') && document.querySelector('#modal').innerText) === was) break; }
      if (process.env.LOG) console.log(n, sent.map(x => x[0] + (x[1] ? '!' + x[1] : '')).join(' ')); if (await ev(() => document.querySelector('#overlay').classList.contains('show') && !!document.querySelector('#modal .m-foot .btn:not(.btn-ghost)'))) { ck(T + n + ': the form closes once saved', false, [await err(), await ev(() => document.querySelector('#modal .m-foot').innerText)]); await shot('STUCK ' + n); } };
    const edit = async id => { step = 'open ' + id; await ev(async id => { const L = await post({ action: 'activity', season: STATE.activeSeason }); const list = Array.isArray(L.result) ? L.result : L.result.list; const e = list.find(x => x.id === id); if (!e || !alCanEdit(e)) throw new Error('no Edit on ' + (e && e.text)); await alEditAny(e); }, id); await wait(700); };
    /* Open, save untouched: nothing may change. */
    const noop = async (n, open) => { const a = rows(), l = (await log()).length; await open(); await fits(n); sent.length = 0; await through(n + ' untouched'); const d = diff(a, rows());
      ck(T + n + ', saved untouched: nothing changed', !d.length && (await log()).length === l, [d, sent.filter(x => !/^(getState|expList|notices|activity)/.test(x[0])).map(x => [x[0], x[1]])]); await ev(() => closeModal()); };
    const change = async (n, open, go) => { const a = rows(); await open(); await go(); sent.length = 0; await through(n); const d = diff(a, rows()); await ev(() => closeModal()); return d; };
    const start = async () => { await page.goto('http://app.test/index.html' + (process.env.LIVE ? '' : '?practice')); await page.waitForFunction(() => typeof ME !== 'undefined' && ME && STATE && STATE.events && !STATE.loading, null, { timeout: 20000 }); await wait(500); await ev(() => goTo('region', 'rg_d')); await wait(500); };
    const X = { O, B, C, T, ck, ev, tap, fill, saved, val, edit, noop, change, start, log, exps, state, rows, diff, wait, fits, sent, page: () => page, shot, SA, z, err };
    for (const f of (process.env.PART || 'transfer,addstock,batch,recon,misc,more,cash').split(',')) await require('./edit676/' + f + '.js')(X);
    ck(T + 'no page errors', !errs.length, errs); await ctx.close();
    } catch (e) { ck(T + 'finished (at: ' + step + ')', false, String(e.message || e).slice(0, 700)); if (SHOT && page) await page.screenshot({ path: `${SHOT}/ERR-${z.w}.png` }).catch(() => {}); }
  }
  await browser.close();
  const bad = t.filter(q => !q[1]); t.forEach(q => { if (!q[1] || process.env.ALL) console.log((q[1] ? '  ok    ' : '  FAIL  ') + q[0]); });
  console.log(bad.length ? bad.length + ' of ' + t.length + ' FAILED' : 'All ' + t.length + ' passed'); process.exit(bad.length ? 1 : 0);
})();
