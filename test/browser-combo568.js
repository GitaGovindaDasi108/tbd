/* Optional, needs Playwright + Chromium: node test/browser-combo568.js
   b568 (Gita, 23 Dec 2026): two roles at a place give everything both allow, with nothing to switch. Every pair is
   opened beside each of its roles alone: at every place, whatever either role's page and menu offers, theirs does too. */
const { chromium } = (()=>{ try{ return require('playwright'); }catch(e){ return require(require('child_process').execSync('npm root -g').toString().trim()+'/playwright'); } })();
const fs = require('fs'), path = require('path'), os = require('os'), ROOT = path.join(__dirname, '..');
require('child_process').execFileSync(process.execPath, [path.join(ROOT, 'server', 'build.cjs')], { stdio: 'ignore' });
const SHOT = process.env.SHOT || os.tmpdir(), API = 'http://api.test/';
const SIZES = [{ tag: 'iPhone', w: 390, h: 844, touch: true }, { tag: 'Android', w: 360, h: 740, touch: true }, { tag: 'desktop', w: 1280, h: 900 }];
(async () => {
  const quiet = console.log; console.log = () => {};
  const { DatabaseSync } = require('node:sqlite'), db = new DatabaseSync(':memory:');
  const exec = (sql, ...p) => { const st = db.prepare(sql); return /^\s*select/i.test(sql) ? st.all(...p) : (st.run(...p), []); };
  const { makeServer } = await import(path.join(ROOT, 'server', 'src', 'core.js'));
  const srv = makeServer({ exec, timeZone: 'UTC', fetchImpl: async () => { throw new Error('offline'); }, googleClientId: 'client-123', adminEmails: 'owner@example.com' });
  await srv.warm(); console.log = quiet;
  const ask = async p => JSON.parse(await srv.request({ postData: { contents: JSON.stringify(p) } }));
  const session = email => { const s = 't_' + email.split('@')[0]; exec('INSERT OR REPLACE INTO session (token, email, exp, made) VALUES (?, ?, ?, ?)', s, email, Date.now() + 864e5, Date.now()); return s; };
  const own = session('owner@example.com');
  let SA = (await ask({ s: own, action: 'getState' })).state.activeSeason;
  const O = async p => { const r = await ask(Object.assign({ s: own, season: SA }, p)); if (!r.ok) throw new Error(p.action + ': ' + r.error); return r; };
  await O({ action: 'createRegion', regionId: 'rg_it', whLoc: 'wh_it', name: 'Italy', currencies: 'VND,EUR' });
  await O({ action: 'createRegion', regionId: 'rg_fr', whLoc: 'wh_fr', name: 'France', currencies: 'EUR' });
  await O({ action: 'createEvent', eventId: 'ev_r', name: 'Rome Ratha-yatra Festival at the Colosseum', regionId: 'rg_it' });
  await O({ action: 'createEvent', eventId: 'ev_m', name: 'Milan', regionId: 'rg_it' });
  await O({ action: 'createEvent', eventId: 'ev_p', name: 'Paris', regionId: 'rg_fr' });
  await O({ action: 'setPrices', regionId: 'rg_it', prices: { sr_en: { VND: 1250000 } } });
  for (const l of ['wh_it', 'wh_fr', 'ev_r', 'ev_m', 'ev_p']) await O({ action: 'setStockBulk', location: l, items: [{ bookId: 'sr_en', qty: 60 }], override: true });
  let k = 0; for (const l of ['ev_r', 'ev_m', 'ev_p']) for (const pending of [false, true])
    await O({ action: 'sell', saleId: 'B' + (++k), location: l, bookId: 'sr_en', name: 'Buyer ' + k, pending, legs: [{ type: 'Cash', cur: 'VND', amt: 1250000 }] });
  const ROLES = { S: 'ev_r', EL: 'ev_r', RS: 'rg_it', RL: 'rg_it', IN: 'rg_it', RI: 'rg_it', LL: '' };
  const PAIRS = [['S', 'IN'], ['EL', 'IN'], ['RS', 'IN'], ['S', 'RI'], ['EL', 'RI'], ['S', 'LL'], ['EL', 'LL'], ['EL', 'RS'], ['RL', 'RI'], ['RL', 'LL'], ['S', 'RL'], ['RL', 'IN'], ['IN', 'LL']];
  const give = async roles => { const email = roles.join('').toLowerCase() + '@example.com';
    for (const r of roles) await O({ action: 'peopleAdd', email, name: roles.join(' ') + ' Devi Dasi', role: r, placeId: ROLES[r] }); return session(email); };
  const t = [], errors = [], ok = (n, v, why) => t.push([n, !!v, why]);
  const browser = await chromium.launch();
  async function open(tok, z) {
    const ctx = await browser.newContext({ viewport: { width: z.w, height: z.h }, hasTouch: !!z.touch, isMobile: !!z.touch });
    await ctx.addInitScript(s => { localStorage.setItem('tbs_session', s); }, tok);
    const page = await ctx.newPage(); page.sent = [];
    page.on('pageerror', e => errors.push(tok + ' ' + z.tag + ': ' + e.message)); page.on('dialog', d => d.accept());
    await page.route('**/*', async route => {
      const url = route.request().url();
      if (url.startsWith(API)) { const body = await srv.request({ postData: { contents: route.request().postData() || '{}' } });
        try { page.sent.push([JSON.parse(route.request().postData()).action, JSON.parse(body)]); } catch (e) {}
        return route.fulfill({ status: 200, contentType: 'application/json', body, headers: { 'Access-Control-Allow-Origin': '*' } }); }
      if (url.startsWith('http://app.test/')) { const rel = new URL(url).pathname.replace(/^\/+/, '') || 'index.html';
        if (rel === 'config.js') return route.fulfill({ status: 200, contentType: 'text/javascript', body: `window.TBS_CONFIG = { APPS_SCRIPT_URL: '${API}', GOOGLE_CLIENT_ID: 'client-123', POLL_SECONDS: 3600, LIVE_URL: '', PRACTICE_URL: '' };` });
        const f = path.join(ROOT, rel);
        if (fs.existsSync(f) && fs.statSync(f).isFile()) return route.fulfill({ status: 200, body: fs.readFileSync(f), contentType: f.endsWith('.html') ? 'text/html' : 'text/javascript' });
        return route.fulfill({ status: 404, body: '' }); }
      return route.fulfill({ status: 204, body: '' }); });
    await page.goto('http://app.test/index.html');
    await page.waitForFunction(() => typeof STATE !== 'undefined' && STATE && ME && !STATE.loading, null, { timeout: 15000 }); await page.waitForTimeout(500);
    return page;
  }
  const PLACES = [['event', 'ev_r'], ['event', 'ev_m'], ['region', 'rg_it'], ['region', 'rg_fr'], ['event', 'ev_p']];
  /* What a place offers: the menu's rows and the page's own buttons (one of each kind), or null where they cannot go. */
  const offer = (page, place) => page.evaluate(async ([lvl, id]) => {
    const can = lvl === 'event' ? (STATE.events || []).some(e => e.eventId === id) : (STATE.regions || []).some(r => r.regionId === id) && !((STATE._nav || STATE).sellerEvents || []).length;
    if (!can) return null;
    goTo(lvl, id); await new Promise(r => setTimeout(r, 60));
    const out = new Set();
    document.querySelectorAll('#sideNav .sn-item[data-act]').forEach(b => out.add('menu ' + b.textContent.trim()));
    document.querySelectorAll('main section.panel').forEach(p => { if (p.offsetParent) out.add('box ' + (p.id || p.dataset.fold)); });
    document.querySelectorAll('main [data-act]').forEach(b => { if ((b.offsetParent || b.tagName === 'SELECT') && !b.hidden) out.add('button ' + b.dataset.act + (b.closest('.sale-row,.tx,.log') ? ' in the log' : '')); });
    out.add('money ' + (hideMoney() ? 'hidden' : 'seen'));
    return [...out];
  }, place);
  const alone = {};
  for (const r of Object.keys(ROLES)) { const pg = await open(await give([r]), SIZES[2]); alone[r] = {};
    for (const pl of PLACES) alone[r][pl[1]] = await offer(pg, pl); await pg.context().close(); }
  /* The Inventory page shows the selling boxes and buttons too, but Sell answers "looks after the books only" and the
     log is empty: not something the role has. */
  const DEAD = /^(box (log|titlePanel)|button (qr|sell|preorder|donation|multi|hiddenpre|sortlog|logfilter))$/;
  for (const pl of PLACES) if (alone.IN[pl[1]]) alone.IN[pl[1]] = alone.IN[pl[1]].filter(x => !DEAD.test(x));
  const toks = {};
  for (const pair of PAIRS) { const tok = toks[pair.join('+')] = await give(pair), pg = await open(tok, SIZES[2]);
    for (const pl of PLACES) {
      const want = new Set(pair.flatMap(r => alone[r][pl[1]] || [])), got = await offer(pg, pl);
      if (!pair.some(r => alone[r][pl[1]])) { ok(`${pair.join(' + ')} at ${pl[1]}: neither goes there, nor do both`, !got); continue; }
      if (want.has('money seen')) want.delete('money hidden');
      const miss = [...want].filter(x => !(got || []).includes(x));
      ok(`${pair.join(' + ')} at ${pl[1]}: everything either role has (${want.size})`, got && !miss.length, got ? 'missing: ' + miss.join(', ') : 'cannot open it');
    }
    await pg.context().close(); }
  // On each size: the page and the windows fit, and the buttons work to the end, one after another with no switching.
  for (const z of SIZES) for (const pair of ['S+IN', 'EL+LL']) {
    const pg = await open(toks[pair], z), n = `${z.tag}, ${pair}: `;
    const wide = () => pg.evaluate(() => [...document.querySelectorAll('#modal .m-body, #modal .m-foot, .tcard, #locTabs')].filter(e => e.offsetParent && e.scrollWidth > e.clientWidth + 1).map(e => e.id || e.className)
      .concat(document.documentElement.scrollWidth > innerWidth + 1 ? ['page'] : []).join());
    await pg.mouse.move(z.w - 5, 500); // off the menu, which opens under the mouse
    await pg.evaluate(() => goTo('event', 'ev_m')); await pg.evaluate(() => goTo('event', 'ev_r')); await pg.waitForTimeout(400);
    ok(n + 'Rome fits', !(await wide()), await wide());
    await pg.screenshot({ path: path.join(SHOT, `b568-${pair}-${z.tag}.png`) });
    // Sell, from the shelf.
    pg.sent.length = 0;
    await pg.locator('#invGrid [data-act="sell"]').first().click(); await pg.waitForTimeout(400);
    ok(n + 'Sell opens and fits', await pg.evaluate(() => $('#overlay').classList.contains('show')) && !(await wide()), await wide());
    await pg.evaluate(() => closeModal());
    // Transfer, from the button on the page.
    await pg.locator('#xfFirst').click(); await pg.waitForTimeout(500);
    ok(n + 'Transfer Stock opens and fits', await pg.evaluate(() => $('#overlay').classList.contains('show') && /Transfer/.test($('#modal').innerText)) && !(await wide()), await wide());
    await pg.screenshot({ path: path.join(SHOT, `b568-${pair}-${z.tag}-transfer.png`) });
    await pg.evaluate(() => closeModal());
    await pg.evaluate(() => reconModal('ev_r')); await pg.waitForTimeout(300);
    ok(n + 'Reconcile: books' + (pair[0] === 'S' ? ' only' : ' and money'), await pg.evaluate(() => reconSeesBooks('ev_r') && mayCloseCount()) && (await pg.evaluate(() => reconSeesMoney())) === (pair[0] !== 'S') && !(await wide()), await wide());
    await pg.evaluate(() => closeModal());
    await pg.evaluate(() => youModal()); await pg.waitForTimeout(200);
    ok(n + 'Profile lists both roles, nothing to pick', await pg.evaluate(() => document.querySelectorAll('#modal .ppl-role').length === 2 && !document.querySelector('#modal [name=actAs]')) && !(await wide()), await wide());
    await pg.screenshot({ path: path.join(SHOT, `b568-${pair}-${z.tag}-profile.png`) });
    await pg.evaluate(() => closeModal());
    // Two saves in a row, one from each role.
    await pg.evaluate(() => { commit({ action: 'sell', saleId: newSaleId(), location: 'ev_r', bookId: 'sr_en', legs: [{ type: 'Cash', cur: 'VND', amt: 1250000 }] }, () => {}, 'Sold');
      commit({ action: 'transferMulti', moves: [{ from: 'wh_it', to: 'ev_r', bookId: 'sr_en', qty: 1 }] }, () => {}, 'Moved'); });
    await pg.waitForTimeout(1500);
    const sent = pg.sent.filter(x => /^(sell|transferMulti)$/.test(x[0]));
    ok(n + 'a sale and a transfer both save', sent.length === 2 && sent.every(x => x[1].ok), JSON.stringify(sent.map(x => [x[0], x[1].error])));
    await pg.context().close();
  }
  await browser.close();
  ok('no errors on any page', !errors.length, errors.slice(0, 5).join(' | '));
  t.forEach(([nm, v, why]) => console.log((v ? 'PASS ' : 'FAIL ') + nm + (v || !why ? '' : ' — ' + why)));
  const bad = t.filter(x => !x[1]).length; console.log(bad ? bad + ' of ' + t.length + ' failed' : 'all ' + t.length + ' passed'); process.exitCode = bad ? 1 : 0;
})().catch(e => { console.error('STOPPED', e); process.exit(1); });
