/* Optional, needs Playwright + Chromium: node test/browser-cashto745.js   (ONLY=390 for one size, SHOT=dir for pictures)
   b745 (Gita, 1 Jan 2027): who cash is transferred to. A seller's goes to the event's Cash person, else the Regional Lead; the Cash
   person's goes to reconciliation and from there, with a reminder, to Rasika; a Regional Lead and above give to Rasika only where
   no Cash person is set. One button in each box. Real server code; the practice switch is on for every role here. */
const { chromium } = (()=>{ try{ return require('playwright'); }catch(e){ return require(require('child_process').execSync('npm root -g').toString().trim()+'/playwright'); } })();
const fs = require('fs'), path = require('path'), ROOT = path.join(__dirname, '..'), SHOT = process.env.SHOT || '';
require('child_process').execFileSync(process.execPath, [path.join(ROOT, 'server', 'build.cjs')], { stdio: 'ignore' });
const SIZES = [['iPhone', 390, 844], ['iPhone SE', 320, 568], ['Android', 412, 780], ['desktop', 1300, 900]].filter(s => !process.env.ONLY || String(s[1]) === process.env.ONLY);
let bad = 0, n = 0; const ck = (t, ok, why) => { n++; if (!ok) bad++; console.log((ok ? '  ok  ' : '  FAIL ') + t + (ok || why === undefined ? '' : ' ' + JSON.stringify(why).slice(0, 700))); };
(async () => {
  const src = path.join(ROOT, 'server', 'src'), code = fs.readFileSync(path.join(src, 'core.js'), 'utf8'), all = code.replace('const isTrainee = me => !!practice && !!me && (TRAIN || VA_TR || !auth.isDev(me));', 'const isTrainee = () => false;');
  if (all === code) throw new Error('switch not found');
  const tmp = path.join(src, '_core745.tmp.js'); fs.writeFileSync(tmp, all); let M; try { M = await import(tmp); } finally { fs.unlinkSync(tmp); }
  const { DatabaseSync } = require('node:sqlite'), browser = await chromium.launch();
  const WHO = { sel: ['Madhavi', 'S', 'ev_c'], sel2: ['Madhavi Two', 'S', 'ev_n'], cash: ['Sri Kunda Lata', 'RS', 'rg_a'], el: ['Event Lead Das', 'EL'], rl: ['Radha Caran', 'RL', 'rg_a'], sl: ['Season Lead Das', 'SL', ''], fin: ['Finance Das', 'F', '*'], owner: ['Gita'] };
  for (const [tag, w, h] of SIZES) {
    const db = new DatabaseSync(':memory:'); let wrote = 0; const sql = (s, ...p) => { const st = db.prepare(s); if (/^\s*select/i.test(s)) return st.all(...p); wrote += Number(st.run(...p).changes); return []; };
    const srv = M.makeServer({ exec: sql, timeZone: 'UTC', fetchImpl: async () => { throw new Error('offline'); }, googleClientId: 'c', adminEmails: 'owner@example.com', practice: true });
    for (const u in WHO) sql('INSERT INTO session (token, email, exp, made) VALUES (?, ?, ?, ?)', u, u + '@example.com', Date.now() + 864e5, Date.now());
    const raw = (u, p) => srv.request({ postData: { contents: JSON.stringify(Object.assign({}, p, { s: u })) } }), J = async (u, p) => JSON.parse(await raw(u, p));
    const SA = (await J('owner', { action: 'getState' })).state.activeSeason, A = (u, p) => J(u, Object.assign({ season: SA }, p));
    const O = async (p, u) => { const r = await A(u || 'owner', p); if (!r.ok) throw new Error(p.action + ' ' + (u || '') + ': ' + r.error); return r; };
    await O({ action: 'createRegion', regionId: 'rg_a', whLoc: 'wh_a', name: 'Vrindavana', currencies: 'INR' });
    for (const [e, nm] of [['ev_c', 'Holi'], ['ev_n', 'Juhu Fair']]) await O({ action: 'createEvent', eventId: e, name: nm, regionId: 'rg_a' });
    for (const u in WHO) { const [name, role, pl] = WHO[u]; if (!role) continue; for (const p of pl === undefined ? ['ev_c', 'ev_n'] : [pl === '*' ? '' : pl || SA]) await O({ action: 'peopleAdd', email: u + '@example.com', name, role, placeId: p }); }
    await O({ action: 'reconOwner', location: 'ev_c', part: 'cash', email: 'cash@example.com', name: 'Sri Kunda Lata', id: 'Ro1' });
    const give = (u, loc, amt, i) => O({ action: 'donate', saleId: 'd' + u + loc + (i || ''), location: loc, legs: [{ type: 'Cash', cur: 'INR', amt }] }, u);
    let k = 1; for (const u of ['sel', 'cash', 'el', 'rl', 'sl', 'owner']) for (const l of ['ev_c', 'ev_n']) await give(u === 'sel' && l === 'ev_n' ? 'sel2' : u, l, 1000 * k++);
    const errors = [], T = tag + ': ', W = (p, ms) => p.waitForTimeout(ms || 400);
    const open = async (u, kind, id) => {
      const page = await browser.newPage({ viewport: { width: w, height: h }, hasTouch: w < 900, deviceScaleFactor: SHOT ? 2 : 1 }); page.on('pageerror', e => errors.push(u + ' ' + e.message)); page.on('dialog', d => d.accept());
      await page.addInitScript(s => { for (const k of ['tbs_session', 'practice:tbs_session']) localStorage.setItem(k, s); }, u);
      await page.route('**/*', async route => { const url = route.request().url();
        if (url.startsWith('http://api.test/')) { let q = {}; try { q = JSON.parse(route.request().postData() || '{}'); } catch (e) {} return route.fulfill({ status: 200, contentType: 'application/json', body: await raw(u, q) }); }
        if (url.startsWith('http://app.test/')) { const rel = new URL(url).pathname.replace(/^\/+/, '') || 'index.html';
          if (rel === 'config.js') return route.fulfill({ status: 200, contentType: 'text/javascript', body: `window.TBS_CONFIG = { APPS_SCRIPT_URL: 'http://api.test/', PRACTICE_URL: 'http://api.test/', GOOGLE_CLIENT_ID: 'c', POLL_SECONDS: 3600, LIVE_URL: '', CLASSIC_ADMIN: false };` });
          const f = path.join(ROOT, rel); if (fs.existsSync(f) && fs.statSync(f).isFile()) return route.fulfill({ status: 200, body: fs.readFileSync(f), contentType: f.endsWith('.html') ? 'text/html' : f.endsWith('.js') ? 'text/javascript' : undefined }); }
        return route.fulfill({ status: 204, body: '' }); });
      await page.goto('http://app.test/index.html?practice'); await page.waitForFunction(() => typeof STATE !== 'undefined' && STATE && !STATE.loading && ME, null, { timeout: 30000 }); await W(page, 900); await go(page, kind || 'event', id || 'ev_c'); return page; };
    const go = async (page, kind, id) => {
      await page.evaluate(([k, i]) => goTo(k, i), [kind, id]); await W(page, 700); };
    const boxes = page => page.evaluate(() => [...document.querySelectorAll('#totals .tc-mine, #totals .tc-pile')].map(e => ({ t: e.innerText.replace(/\s+/g, ' ').trim(), b: [...e.querySelectorAll('button')].map(b => b.textContent), fit: e.scrollWidth <= e.clientWidth + 1 && e.getBoundingClientRect().right <= innerWidth + 1, see: [...e.querySelectorAll('button')].every(b => { b.scrollIntoView({ block: 'center' }); const r = b.getBoundingClientRect(), x = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); return x === b; }) })));
    const press = async (page, s) => { const e = page.locator(s).first(); await e.scrollIntoViewIfNeeded(); await e.click({ timeout: 5000 }); await W(page, 600); };
    const shot = async (page, name) => { if (SHOT) { await page.evaluate(() => { const t = document.querySelector('#toast'); if (t) t.className = ''; }); await page.screenshot({ path: `${SHOT}/${name}-${w}.png` }); } };
    const pull = async page => { await page.evaluate(() => pull()); await W(page, 900); };
    const fits = async (page, name) => { const r = await page.evaluate(() => { const m = [...document.querySelectorAll('.modal')].filter(x => x.offsetParent).pop(), f = m.querySelector('.m-foot').getBoundingClientRect(); return [m.scrollWidth <= m.clientWidth + 1, f.bottom <= innerHeight + 1, [...m.querySelectorAll('.m-foot button')].every(b => { const z = b.getBoundingClientRect(); return !z.width || (z.left >= 0 && z.right <= innerWidth); })]; }); ck(T + name + ': fits, its buttons in sight', r.every(Boolean), r); };
    const one = (name, b, re, btn) => ck(T + name, b.length === 1 && re.test(b[0].t) && b[0].b.length === 1 && b[0].b[0] === btn && b[0].fit && b[0].see && !/due to/i.test(b[0].t), b);
    // Who each role gives to, with a Cash person and without.
    const exp = { sel: [1, 2, 'Radha Caran'], el: [5, 6, 'Radha Caran'], rl: [7, 8], sl: [9, 10], owner: [11, 12] };
    for (const u in exp) { let p = await open(u); const [a, b, to] = exp[u];
      one(`${u}, a Cash person set: one button, with their name`, await boxes(p), new RegExp(`MY CASH ₹${a},000 `, 'i'), 'Transfer to Sri Kunda Lata'); if (u === 'sel' || u === 'rl') await shot(p, u + '-set');
      if (u === 'sel') { await p.close(); p = await open('sel2', 'event', 'ev_n'); } else await go(p, 'event', 'ev_n'); one(`${u}, nobody set: ${to || 'Rasika'}`, await boxes(p), new RegExp(`MY CASH ₹${b},000 `, 'i'), to ? 'Transfer to ' + to : 'Give to Rasika'); if (u === 'sel' || u === 'rl') await shot(p, u + '-none');
      if (u === 'rl') { await go(p, 'region', 'rg_a'); const r = await boxes(p); ck(T + 'rl, the region: one box for each, each with one button', r.length === 2 && r.every(x => x.b.length === 1 && x.fit && x.see) && r.some(x => /₹7,000/.test(x.t) && x.b[0] === 'Transfer to Sri Kunda Lata') && r.some(x => /₹8,000/.test(x.t) && x.b[0] === 'Give to Rasika'), r); await shot(p, 'rl-region'); }
      await p.close(); }
    // The seller transfers; the Cash person accepts, puts it all in reconciliation, is reminded, and gives it to Rasika.
    const s = await open('sel'); await press(s, '[data-act="cashto"]'); await fits(s, 'the seller’s window'); await shot(s, 'sel-window'); await s.fill('#modal .ho-amt', '1000'); await press(s, '#chGo'); await W(s, 600);
    ck(T + 'sent: it waits for the Cash person by name', /₹1,000 waiting for Sri Kunda Lata to confirm/.test((await boxes(s))[0].t), await boxes(s));
    const c = await open('cash'); one('the Cash person: their own cash goes to reconciliation', await boxes(c), /MY CASH ₹3,000 /i, 'Transfer to reconciliation');
    await c.evaluate(() => { const d = document.querySelector('#recvBar details'); d.open = true; }); await press(c, '#recvBar [data-act="hoyes"]'); await W(c, 700);
    one('with what they accepted', await boxes(c), /MY CASH ₹4,000 /i, 'Transfer to reconciliation'); await shot(c, 'cash-before');
    await press(c, '[data-act="cashto"]'); await fits(c, 'the question'); await shot(c, 'cash-ask'); const w0 = wrote; await press(c, '.sure-ov [data-sure="1"]'); await W(c, 800); const rows = wrote - w0;
    const rec = async () => (await boxes(c)).filter(x => /CASH IN RECONCILIATION/i.test(x.t)); let b = await boxes(c);
    ck(T + 'then it is in reconciliation, to Rasika', b.length === 1 && /CASH IN RECONCILIATION ₹4,000 /i.test(b[0].t) && b[0].b.join() === 'Transfer to Rasika' && b[0].fit && b[0].see, b); await shot(c, 'cash-after');
    ck(T + 'few rows written (' + rows + ')', rows < 12); await pull(c); ck(T + 'the same once the server answers', JSON.stringify((await boxes(c)).map(x => x.t)) === JSON.stringify(b.map(x => x.t)), await boxes(c));
    const note = async u => ((await A(u, { action: 'notices' })).result.items || []).filter(x => x.kind === 'cashpile').map(x => x.text);
    ck(T + 'the bell reminds them', (await note('cash')).join() === '4000 INR is in reconciliation at Holi. Transfer it to Rasika.', await note('cash')); ck(T + '…and nobody else', !(await note('rl')).length && !(await note('sel')).length);
    await c.evaluate(() => reconModal(CUR_LOC)); await W(c, 900); const rt = await c.evaluate(() => document.querySelector('#modal').innerText.replace(/\s+/g, ' ')); ck(T + 'Reconcile shows they confirmed it', /✓ You confirmed 4,?000(\.00)? INR|✓ You confirmed ₹4,?000/.test(rt) && /in the cash pile/.test(rt), rt.slice(0, 600)); await c.evaluate(() => { const e = document.querySelector('#modal .rc-piled'); if (e) e.scrollIntoView({ block: 'center' }); }); await shot(c, 'cash-reconcile');
    await c.evaluate(() => closeModal()); const log = (await A('owner', { action: 'activity' })).result, L = (log.items || log.rows || log.list || log).map(x => x.text); ck(T + 'the Activity Log says it', L.some(x => /^Transferred 4000 INR cash at .*Holi.* to reconciliation/.test(x)), L.slice(0, 6));
    let r = await A('cash', { action: 'undoLast' }); await pull(c); ck(T + '↶ takes it back out', r.ok && /MY CASH ₹4,000/i.test((await boxes(c))[0].t) && !(await rec()).length && !(await note('cash')).length, [r, await boxes(c), await note('cash'), (await A('cash',{action:'getState'})).state.handovers]);
    r = await A('cash', { action: 'redoLast' }); await pull(c); ck(T + '↷ puts it in again', r.ok && (await rec()).length === 1, r);
    await give('cash', 'ev_c', 500, 'x'); await pull(c); b = await boxes(c); ck(T + 'a later sale is My cash again, beside it', b.length === 2 && /MY CASH ₹500 /i.test(b[0].t) && /₹4,000/.test(b[1].t) && b.every(x => x.fit && x.see && x.b.length === 1), b); await shot(c, 'cash-two');
    await press(c, '.tc-pile [data-act="cashto"]'); await fits(c, 'Transfer Cash to Rasika'); { const m = await c.evaluate(() => document.querySelector('#modal').innerText + ' ' + [...document.querySelectorAll('#modal input')].map(i => i.value).join(' ')); ck(T + 'only the 4,000 is offered', /4,?000/.test(m) && !/4,?500/.test(m), m.slice(0, 500)); } await shot(c, 'cash-rasika'); await press(c, '#ctAll'); await press(c, '.sure-ov [data-sure="1"]'); await W(c, 900); await pull(c);
    b = await boxes(c); ck(T + 'given: the reminder goes, the 500 stays', b.length === 1 && /MY CASH ₹500 /i.test(b[0].t) && !(await note('cash')).length, [b, await note('cash')]);
    // Nobody set: the Regional Lead is handed it, and gives it to Rasika; a Cash person named meanwhile gets it instead, counted once.
    await O({ action: 'handoverCash', id: 'Hq', location: 'ev_n', toId: 'rl@example.com', toName: 'Radha Caran', amounts: { INR: 2000 }, expected: { INR: 2000 } }, 'sel2'); await O({ action: 'handoverAnswer', id: 'Hq', accept: true }, 'rl');
    const q = await open('rl', 'event', 'ev_n'); one('the Regional Lead holds what they accepted', await boxes(q), /MY CASH ₹10,000 /i, 'Give to Rasika');
    await O({ action: 'reconOwner', location: 'ev_n', part: 'cash', email: 'cash@example.com', name: 'Sri Kunda Lata', id: 'Ro2' }); await pull(q); one('a Cash person is named: theirs to give to', await boxes(q), /MY CASH ₹10,000 /i, 'Transfer to Sri Kunda Lata');
    await press(q, '[data-act="cashto"]'); await q.fill('#modal .ho-amt', '10000'); await press(q, '#chGo'); await O({ action: 'handoverAnswer', id: (await A('cash', { action: 'getState' })).state.handovers.find(x => x.status === 'waiting').id, accept: true }, 'cash'); await pull(q);
    ck(T + 'the Regional Lead holds none of it now', !(await boxes(q)).some(x => /₹/.test(x.t)), await boxes(q)); await go(c, 'event', 'ev_n'); await pull(c); one('the Cash person holds all of it, once', await boxes(c), /MY CASH ₹14,000 /i, 'Transfer to reconciliation');
    // Only the Cash person may.
    r = await A('sel', { action: 'cashPile', items: [{ id: 'Hz', location: 'ev_c', amounts: { INR: 5 } }] }); ck(T + 'nobody else can put cash into reconciliation', !r.ok && /Only the person set/.test(r.error), r);
    ck(T + 'no page errors', !errors.length, errors); await Promise.all([s, c, q].map(p => p.close()));
  }
  await browser.close(); console.log(bad ? bad + ' FAILED' : 'cashto745: all ' + n + ' passed'); process.exit(bad ? 1 : 0);
})().catch(e => { console.error('STOPPED', e); process.exit(1); });
