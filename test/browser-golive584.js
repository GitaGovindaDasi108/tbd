/* Optional, needs Playwright + Chromium: node test/browser-golive584.js
   b584 (Gita, 25 Dec 2026: "Push all this live"): in the LIVE app, for each role: the To Do "Show ▾" list, your own To Dos
   and the costs to enter in the 🔔, "Label Boxes", names in the logs, and for a Regional Inventory Lead only their own
   batches in the 🔔 and no Add New Stock. iPhone, Android and desktop sizes; every button pressed; nothing bleeds. */
const { chromium } = (()=>{ try{ return require('playwright'); }catch(e){ return require(require('child_process').execSync('npm root -g').toString().trim()+'/playwright'); } })();
const fs = require('fs'), path = require('path'), ROOT = path.join(__dirname, '..');
require('child_process').execFileSync(process.execPath, [path.join(ROOT, 'server', 'build.cjs')], { stdio: 'ignore' });
const SHOT = process.env.SHOT || '', API = 'http://api.test/';
const SIZES = [{ tag: 'iPhone SE', w: 320, h: 568, touch: true }, { tag: 'Android', w: 360, h: 740, touch: true }, { tag: 'iPhone', w: 390, h: 844, touch: true }, { tag: 'desktop', w: 1280, h: 900 }];
const LONG = 'Bhakta-vatsala Narasimhadeva Dasanudasa Prabhu';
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
  const SA = (await ask({ s: own, action: 'getState' })).state.activeSeason;
  const as = s => async p => { const r = await ask(Object.assign({ s, season: SA }, p)); if (!r.ok) throw new Error(p.action + ': ' + r.error); return r; };
  const O = as(own);
  await O({ action: 'setMyName', name: 'Gita Govinda Dasi' });
  await O({ action: 'createRegion', regionId: 'rg_it', whLoc: 'wh_it', name: 'Italy', currencies: 'VND,EUR' });
  await O({ action: 'createRegion', regionId: 'rg_fr', whLoc: 'wh_fr', name: 'France', currencies: 'EUR' });
  await O({ action: 'createEvent', eventId: 'ev_r', name: 'Rome Ratha-yatra Festival at the Colosseum', regionId: 'rg_it' });
  await O({ action: 'adjustStockBulk', location: 'wh_it', items: [{ bookId: 'sr_en', delta: 1000 }], override: true, movePrefix: 'Ma' });
  await O({ action: 'adjustStockBulk', location: 'wh_fr', items: [{ bookId: 'sr_en', delta: 500 }], override: true, movePrefix: 'Mf' });
  await O({ action: 'transferMulti', moves: [{ from: 'wh_it', to: 'ev_r', bookId: 'sr_en', qty: 60 }], movePrefix: 'Mc' });
  const ROLES = { RL: ['Regional Lead', 'rg_it'], RI: ['Regional Inventory Lead', 'rg_it'], IN: ['Inventory', 'rg_it'], EL: ['Event Lead', 'ev_r'], RS: ['Regional Seller', 'rg_it'], S: ['Seller', 'ev_r'] };
  const tok = { U: own }, name = r => r === 'RL' ? LONG : ROLES[r][0] + ' Devi Dasi';
  const COST = { id: 'pe1', ts: '2026-12-24T06:00:00Z', location: 'rg_it', category: 'Shipping', cur: 'EUR', at: [{ loc: 'wh_it', seasonId: SA }], desc: 'Shipping: 1200 books from Delhi Warehouse (Global) to the Rome Ratha-yatra Festival at the Colosseum', notes: '' };
  const MINE = [{ id: 'm1', subj: 'Call the printer about the reprint of Govardhana and Seasons', desc: 'Before Monday', ts: '2026-12-24T06:00:00Z' }];
  for (const r of Object.keys(ROLES)) { const email = r.toLowerCase() + '@example.com'; await O({ action: 'peopleAdd', email, name: name(r), role: r, placeId: ROLES[r][1] }); tok[r] = session(email); }
  for (const r of Object.keys(tok)) { await as(tok[r])({ action: 'setMyPref', key: 'myTodo', value: MINE }); if (!/^R?S$/.test(r)) await as(tok[r])({ action: 'setMyPref', key: 'pendExp', value: [COST] }); }
  await as(tok.S)({ action: 'sell', saleId: 'Sx', location: 'ev_r', bookId: 'sr_en', name: 'Buyer', pending: true, legs: [{ type: 'Pending', cur: 'VND', amt: 125000000 }] });
  await as(tok.S)({ action: 'sell', saleId: 'Sy', location: 'ev_r', bookId: 'sr_en', name: 'Buyer 2', legs: [{ type: 'Cash', cur: 'VND', amt: 125000000 }] });
  await O({ action: 'cashMove', cashId: 'CMy', fromAcct: 'ev_r', toAcct: 'wh_it', cur: 'VND', amt: 12500000 });
  const ship = (s, id, from, to, more) => as(s)(Object.assign({ action: 'sendShipment', shipId: id, fromRegion: 'rg_' + from, toRegion: 'rg_' + to, mode: 'devotee', carrier: 'Manjari', fromLoc: 'wh_' + from, items: [{ bookId: 'sr_en', qty: 16 }] }, more));
  await ship(own, 'sh_other', 'fr', 'it');                                    // on its way to Italy, not theirs
  await ship(own, 'sh_named', 'fr', 'it', { receiver: name('RI') });         // named to receive it
  const t = [], errors = [], ok = (n, v, why) => t.push([n, !!v, why]);
  const kinds = async r => (await as(tok[r])({ action: 'notices' })).result.items;
  let k = await kinds('RI');
  ok('server: Regional Inventory Lead is not told of a batch that is not theirs', !k.some(x => x.key === 'shp:sh_other'), k.map(x => x.key));
  ok('server: ... and is told of the one they are named to receive', k.some(x => /sh_named/.test(x.key)), k.map(x => x.key));
  k = await kinds('RL'); ok('server: a Regional Lead still hears of both', ['sh_other', 'sh_named'].every(i => k.some(x => x.key === 'shp:' + i)), k.map(x => x.key));
  k = await kinds('IN'); ok('server: Inventory still hears of both', ['sh_other', 'sh_named'].every(i => k.some(x => x.key === 'shp:' + i)), k.map(x => x.key));
  k = await kinds('U'); ok('server: Global Level is still not told of every region (stays in practice)', !k.some(x => x.key === 'shp:sh_other'), k.map(x => x.key));
  const browser = await chromium.launch();
  async function open(s, z) {
    const ctx = await browser.newContext({ viewport: { width: z.w, height: z.h }, hasTouch: !!z.touch, isMobile: !!z.touch, deviceScaleFactor: SHOT ? 2 : 1 });
    await ctx.addInitScript(s => { localStorage.setItem('tbs_session', s); }, s);
    const page = await ctx.newPage(); page.setDefaultTimeout(6000);
    page.on('pageerror', e => errors.push(s + ' ' + z.tag + ': ' + e.message)); page.on('dialog', d => d.accept());
    await page.route('**/*', async route => {
      const url = route.request().url();
      if (url.startsWith(API)) return route.fulfill({ status: 200, contentType: 'application/json', body: await srv.request({ postData: { contents: route.request().postData() || '{}' } }), headers: { 'Access-Control-Allow-Origin': '*' } });
      if (url.startsWith('http://app.test/')) { const rel = new URL(url).pathname.replace(/^\/+/, '') || 'index.html';
        if (rel === 'config.js') return route.fulfill({ status: 200, contentType: 'text/javascript', body: `window.TBS_CONFIG = { APPS_SCRIPT_URL: '${API}', GOOGLE_CLIENT_ID: 'client-123', POLL_SECONDS: 3600, LIVE_URL: '', PRACTICE_URL: '' };` });
        const f = path.join(ROOT, rel);
        if (fs.existsSync(f) && fs.statSync(f).isFile()) return route.fulfill({ status: 200, body: fs.readFileSync(f), contentType: f.endsWith('.html') ? 'text/html' : 'text/javascript' });
        return route.fulfill({ status: 404, body: '' }); }
      return route.fulfill({ status: 204, body: '' }); });
    await page.goto('http://app.test/index.html');
    await page.waitForFunction(() => typeof STATE !== 'undefined' && STATE && ME && !STATE.loading, null, { timeout: 20000 }); await page.waitForTimeout(400);
    return page;
  }
  const bleed = (page, root) => page.evaluate(root => [...document.querySelectorAll(root + ', ' + root + ' *')].filter(el => { const r = el.getBoundingClientRect(); if (!r.width) return false;
    const c = getComputedStyle(el); return r.right > innerWidth + 1 || r.left < -1 || (el.scrollWidth > el.clientWidth + 1 && c.display !== 'inline' && !/^(INPUT|SELECT)$/.test(el.tagName) && c.textOverflow !== 'ellipsis' && !el.classList.contains('who-b') && !el.classList.contains('td-show')); })
    .map(e => e.tagName + '.' + e.className + ':' + (e.innerText || '').slice(0, 40)).slice(0, 4), root);
  const hit = loc => loc.evaluate(b => { b.scrollIntoView({ block: 'center' }); const q = b.getBoundingClientRect(), x = document.elementFromPoint(q.left + q.width / 2, q.top + q.height / 2); return !!x && (x === b || b.contains(x)) && q.left >= 0 && q.right <= innerWidth + 1; });
  for (const r of ['U', ...Object.keys(ROLES)]) for (const z of SIZES) {
    const T = z.tag + ' ' + (r === 'U' ? 'Universal' : ROLES[r][0]) + ': '; let page;
    try {
      page = await open(tok[r], z);
      const press = l => z.touch ? l.tap() : l.click();
      const ev = /^(EL|S|RS)$/.test(r);
      await page.evaluate(ev => ev ? goTo('event', 'ev_r') : goTo('region', 'rg_it'), ev); await page.waitForTimeout(400);
      // To Do: one Show button, opening to the ticks
      const show = page.locator('#todoTabs [data-act="tdshow"]');
      ok(T + 'To Do has one "Show" button and no old tabs', await show.count() === 1 && !await page.locator('#todoTabs .todo-tab').count());
      ok(T + '"Show" can be pressed', await hit(show)); await press(show); await page.waitForTimeout(150);
      const pop = await page.evaluate(() => [...document.querySelectorAll('[data-tdpop="todo"]:not([hidden]) .td-row')].map(x => x.innerText.replace(/\s+/g, ' ').trim()));
      ok(T + 'its list opens, A to Z (' + pop.join(', ') + ')', pop.length >= 1 && pop.join() === pop.slice().sort((a, b) => a.localeCompare(b)).join());
      let b = await bleed(page, '#todoPanel'); ok(T + 'To Do: nothing bleeds', !b.length, b);
      if (SHOT && r === 'RL') await page.screenshot({ path: `${SHOT}/todo-${z.tag.replace(' ', '')}.png` });
      const box = page.locator('[data-tdpop="todo"] input[data-tdk="mine"]'); await press(box); await page.waitForTimeout(150);
      ok(T + 'unticking My To Dos hides them', !await page.locator('#mineList').isVisible()); await press(page.locator('[data-tdpop="todo"] input[data-tdk="mine"]')); await page.waitForTimeout(150);
      ok(T + 'ticking brings them back', await page.locator('#mineList').isVisible());
      await page.evaluate(() => document.body.click());
      // The bell: own To Dos, costs
      await page.evaluate(() => { scrollTo(0, 0); return notesPull(true); });
      const n = Number(await page.locator('#bellN').innerText()), want = await page.evaluate(() => NOTES.items.length + myTodos().length);
      ok(T + 'the bell counts own To Dos (' + n + ')', n === want && n >= 1);
      ok(T + 'the bell can be pressed', await hit(page.locator('#bellBtn'))); await press(page.locator('#bellBtn')); await page.waitForSelector('#ntBody .nt-mine'); await page.waitForTimeout(200);
      const mine = page.locator('#ntBody .nt-mine').first(); await press(mine.locator('summary')); await page.waitForTimeout(150);
      ok(T + 'an own To Do opens, with Edit and Done in reach', await hit(mine.locator('[data-act="mytodoedit"]')) && await hit(mine.locator('[data-act="mytododone"]')));
      const cost = page.locator('#ntBody details', { hasText: 'Costs to enter' });
      if (/^R?S$/.test(r)) ok(T + 'no costs for sellers', !await cost.count());
      else { await press(cost.locator('summary').first()); await page.waitForTimeout(150); ok(T + 'Costs to enter has Add cost in reach', await hit(cost.locator('[data-act="pexadd"]'))); }
      b = await bleed(page, '#modal'); ok(T + '🔔: nothing bleeds', !b.length, b);
      if (SHOT && r === 'RI') await page.screenshot({ path: `${SHOT}/bell-${z.tag.replace(' ', '')}.png` });
      if (!/^R?S$/.test(r)) { await press(cost.locator('[data-act="pexadd"]')); await page.waitForTimeout(500);
        ok(T + 'Add cost opens the expense', await page.evaluate(() => /expense|shipping/i.test(document.querySelector('#modal h3').innerText) && document.querySelector('#overlay').classList.contains('show')), await page.evaluate(() => document.querySelector('#modal h3').innerText)); }
      await page.evaluate(() => closeModal());
      // Add New Stock
      const add = await page.evaluate(() => { addStockModal(); const o = /Add Stock|Add New Stock/i.test((document.querySelector('#overlay.show #modal h3') || {}).innerText || ''); closeModal(); return { o, btn: document.querySelectorAll('[data-act="addstock"]').length, xf: document.querySelectorAll('[data-act="transferstock"]').length }; });
      if (r === 'RI') ok(T + 'no Add New Stock anywhere', !add.o && !add.btn, add);
      if (r === 'RI') ok(T + 'Transfer opens', await page.evaluate(() => { transferStockModal({ fromLoc: 'wh_it' }); const x = /Transfer/.test(document.querySelector('#modal h3').innerText); closeModal(); return x; }));
      if (/^(U|RL|IN)$/.test(r)) ok(T + 'Add Stock still opens', add.o, add);
      // Names in the logs
      if (!ev) {
        await page.evaluate(() => transferLogModal()); await page.waitForTimeout(250);
        const by = await page.evaluate(() => [...document.querySelectorAll('.tl-row')].map(x => (x.querySelector('.tl-by') || {}).innerText || ''));
        ok(T + 'Transfer Log: every line has a name (' + by.length + ')', by.length && by.every(x => x.trim()), by);
        b = await bleed(page, '#modal'); ok(T + 'Transfer Log: nothing bleeds', !b.length, b);
        await press(page.locator('.tl-by .who-b').first()); await page.waitForFunction(() => document.querySelector('#plState') && document.querySelector('#plState').hidden);
        ok(T + 'a tap on a name opens what they did', /^Everything .* Did/i.test(await page.locator('#modal h3').innerText())); b = await bleed(page, '#modal'); ok(T + 'their page: nothing bleeds', !b.length, b);
        if (SHOT && r === 'RL') await page.screenshot({ path: `${SHOT}/person-${z.tag.replace(' ', '')}.png` });
        ok(T + '‹ Back can be pressed', await hit(page.locator('#plBack'))); await press(page.locator('#plBack')); await page.waitForTimeout(150); ok(T + '‹ Back returns', /^Transfer log/i.test(await page.locator('#modal h3').innerText()));
        await page.evaluate(() => closeModal());
      } else {   // an event's people have no Transfer Log of their own: the name is on the sale
        const row = page.locator('.log-item[data-id="Sy"]').first(); await row.evaluate(x => x.scrollIntoView({ block: 'center' })); await press(row.locator('.li-book')); await page.waitForTimeout(200);
        const x = await row.innerText(); ok(T + 'Sales Log: a sale says who recorded it', /Recorded by[\s\S]*Seller Devi Dasi/i.test(x), x);
        b = await bleed(page, '.log-item[data-id="Sy"]'); ok(T + 'Sales Log: nothing bleeds', !b.length, b);
        ok(T + 'the name is plain, not a button', !await row.locator('.who-b').count());
      }
      // Label Boxes: a batch really sent in boxes, France from Italy, through the Transfer window
      if (r === 'U' || r === 'RL' || r === 'RI') {
        const before = (await kinds(r)).length, had = await page.evaluate(() => myTodos().length);
        await page.evaluate(() => transferStockModal({ fromLoc: 'wh_it', toLoc: 'ev_r' })); await page.waitForTimeout(300);
        await page.evaluate(() => document.querySelector('#xfBody [data-xft="travel"]').click()); await page.waitForTimeout(200);
        await page.evaluate(() => document.querySelector('#xfBody [data-xfpk="boxes"]').click()); await page.waitForTimeout(200);
        const std = page.locator('#xfBody .p23-std').first(); await std.evaluate(x => x.scrollIntoView({ block: 'center' })); await std.fill('2'); await std.dispatchEvent('change'); await page.waitForTimeout(200);
        for (let i = 0; i < 4; i++) {
          const c = page.locator('#xfStep2 [data-k="carrier"]'); if (await c.count() && await c.isVisible() && !await c.inputValue()) { await c.fill('Narada Muni'); await page.evaluate(() => document.activeElement.blur()); await page.waitForTimeout(400); }
          const go = await page.evaluate(() => { document.querySelectorAll('[data-t584]').forEach(x => x.removeAttribute('data-t584')); if (/Label Your Boxes/.test((document.querySelector('#modal h3') || {}).innerText || '')) return false;
            const g = [...document.querySelectorAll('#overlay.show .m-foot .btn-primary, .sure-ov .btn-primary')].filter(x => x.offsetParent && !x.disabled).pop(); if (g) g.setAttribute('data-t584', '1'); return !!g; });
          if (!go) break; await press(page.locator('[data-t584]')); await page.waitForTimeout(700); }
        const lb = await page.evaluate(() => myTodos().filter(x => x.subj === 'Label Boxes').slice(-1)[0]);
        ok(T + 'a batch sent in boxes leaves one "Label Boxes" To Do', !!lb && await page.evaluate(() => myTodos().length) === had + 1, { lb, h: await page.evaluate(() => (document.querySelector('#modal') || {}).innerText) });
        ok(T + '... with a line for each box', !!lb && lb.desc.split('\n').filter(x => /\d/.test(x)).length === 2, lb);
        if (r === 'RI') ok(T + 'the 🔔 has the batch they sent', (await kinds('RI')).some(x => /^shp:/.test(x.key) && !/sh_other|sh_named/.test(x.key)) && before >= 0);
        await page.evaluate(() => { closeModal(); return notesPull(true); }); await press(page.locator('#bellBtn')); await page.waitForTimeout(300);
        const L = page.locator('#ntBody .nt-mine', { hasText: 'Label Boxes' }).last(); await press(L.locator('summary')); await page.waitForTimeout(150); b = await bleed(page, '#modal'); ok(T + 'Label Boxes in the 🔔: nothing bleeds', !b.length, b);
        const m = await page.evaluate(() => myTodos().length); await press(L.locator('[data-act="mytododone"]')); await page.waitForTimeout(200);
        const sure = page.locator('.sure-ov [data-sure="1"]'); if (await sure.count()) await press(sure); await page.waitForTimeout(500);
        ok(T + '✓ Done takes it off the 🔔 and the To Do box', await page.evaluate(() => myTodos().length) === m - 1);
      }
    } catch (e) { ok(T + 'ran to the end', false, e.message.slice(0, 300)); }
    if (page) await page.context().close();
  }
  await browser.close();
  errors.forEach(e => ok('no page error', false, e));
  t.forEach(x => console.log((x[1] ? 'PASS ' : 'FAIL ') + x[0] + (x[1] ? '' : ' :: ' + JSON.stringify(x[2] === undefined ? '' : x[2]))));
  console.log(t.filter(x => x[1]).length + ' of ' + t.length);
  process.exit(t.every(x => x[1]) ? 0 : 1);
})().catch(e => { console.log('FAIL ' + e.stack); process.exit(1); });
