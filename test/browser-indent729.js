/* Optional, needs Playwright + Chromium: node test/browser-indent729.js   (SHOT=dir for pictures; LIVE=1 for the live page)
   b729 (Gita, 31 Dec 2026, 9:45 AM IST): every searchable list of places goes season, region, event, each a step further in,
   with "Event" above the events. Every list in every window below is opened and read as it stands on screen, on iPhone,
   Android and a computer. LIVE=1: the lists keep their order, and on a phone what was indented on a computer is indented too. */
const { chromium } = (()=>{ try{ return require('playwright'); }catch(e){ return require(require('child_process').execSync('npm root -g').toString().trim()+'/playwright'); } })();
const fs = require('fs'), path = require('path'), ROOT = path.join(__dirname, '..'), SHOT = process.env.SHOT || '', PRACTICE = !process.env.LIVE;
require('child_process').execFileSync(process.execPath, [path.join(ROOT, 'server', 'build.cjs')], { stdio: 'ignore' });
(async () => {
  const { DatabaseSync } = require('node:sqlite'), t = [], ck = (n, ok) => t.push([n, !!ok]);
  const { makeServer } = await import(path.join(ROOT, 'server', 'src', 'core.js'));
  const browser = await chromium.launch();
  await Promise.all([{ tag: 'iPhone', w: 390, h: 844, touch: 1 }, { tag: 'Android', w: 360, h: 740, touch: 1 }, { tag: 'desktop', w: 1400, h: 900 }].flatMap(z => ['owner', 'el', 'rl'].map(W => ({ z, W }))).filter(x => !process.env.ONLY || (x.z.tag + ' ' + x.W).includes(process.env.ONLY)).map(async ({ z, W }) => {
    const db = new DatabaseSync(':memory:'), sql = (s, ...p) => { const st = db.prepare(s); return /^\s*select/i.test(s) ? st.all(...p) : (st.run(...p), []); };
    const srv = makeServer({ exec: sql, timeZone: 'UTC', fetchImpl: async () => { throw new Error('offline'); }, googleClientId: 'c', adminEmails: 'owner@example.com', practice: PRACTICE });
    for (const w of ['owner', 'el', 'rl']) sql('INSERT INTO session (token, email, exp, made) VALUES (?, ?, ?, ?)', w, w + '@example.com', Date.now() + 864e5, Date.now());
    const as = async (w, p) => srv.request({ postData: { contents: JSON.stringify(Object.assign({}, p, { s: w })) } });
    const O = async p => { const r = JSON.parse(await as('owner', p)); if (!r.ok) throw new Error(p.action + ': ' + r.error); return r; };
    const SA = (await O({ action: 'getState' })).state.activeSeason;
    await O({ action: 'saveSeason', name: "Book Tour '27" }); const SB = (await O({ action: 'getState', season: SA })).state.seasons.find(x => /Book Tour/.test(x.name)).seasonId;
    for (const [s, id, n] of [[SA, 'ag', 'Agra'], [SA, 'ma', 'Mayapur'], [SA, 'vr', 'Vrindavana'], [SB, 'de', 'Delhi'], [SB, 'mu', 'Mumbai']]) await O({ action: 'createRegion', season: s, regionId: 'rg_' + id, whLoc: 'wh_' + id, name: n, currencies: 'INR' });
    for (const [s, id, n, r] of [[SA, 'a1', 'Agra Fair', 'ag'], [SA, 'm1', 'Mayapur Fair', 'ma'], [SA, 'm2', 'Mayapur Mela', 'ma'], [SA, 'v1', 'Holi Fair', 'vr'], [SA, 'v2', 'Radhastami Fair', 'vr'], [SB, 'd1', 'Delhi Fair', 'de'], [SB, 'u1', 'Mumbai Fair', 'mu']]) await O({ action: 'createEvent', season: s, eventId: 'ev_' + id, name: n, regionId: 'rg_' + r });
    await O({ action: 'saveHolder', season: SA, newHolderId: 'hd_vrin1', regionId: 'rg_vr', name: 'Keeper One' }); await O({ action: 'setStockBulk', season: SA, location: 'hd_vrin1', items: [{ bookId: 'sr_en', qty: 4 }], override: true });
    await O({ action: 'setSubRegions', season: SA, regionId: 'rg_ma', list: [{ id: 'su_nv', name: 'Navadvip' }], events: { ev_m2: 'su_nv' } }).catch(e => console.log('sub', e.message));
    const people = { owner: [], el: [['LL', ''], ['EL', 'ev_m2']], rl: [['RL', 'rg_vr'], ['RL', 'rg_ma']] };
    for (const [w, l] of Object.entries(people)) { for (const [role, placeId] of l) await O({ action: 'peopleAdd', email: w + '@example.com', name: w, role, placeId }); }
    {
      const say = (n, ok) => ck(`${z.tag} ${W}: ${n}`, ok);
    const ctx = await browser.newContext({ deviceScaleFactor: Number(process.env.DSF) || 1, viewport: { width: z.w, height: z.h }, hasTouch: !!z.touch, isMobile: !!z.touch }), page = await ctx.newPage(), errors = [], bodies = [];
    page.on('pageerror', e => errors.push(e.message)); page.on('dialog', d => d.accept());
    await page.addInitScript(k => { localStorage.setItem('practice:tbs_session', k); localStorage.setItem('tbs_session', k);
      const set = Storage.prototype.setItem; Storage.prototype.setItem = function (key, v) { if (/tbs_me$/.test(key)) { try { const o = JSON.parse(v); if (o) { delete o.trainee; v = JSON.stringify(o); } } catch (e) {} } return set.call(this, key, v); }; }, W);
    await page.route('**/*', async route => { const url = route.request().url();
      if (url.endsWith('/config.js')) return route.fulfill({ status: 200, contentType: 'text/javascript', body: fs.readFileSync(path.join(__dirname, 'config.test.js'), 'utf8').replace('CLASSIC_ADMIN: true', 'CLASSIC_ADMIN: false, GOOGLE_CLIENT_ID: "c", PRACTICE_URL: "https://script.google.com/macros/s/TEST/exec"') });
      if (url.includes('script.google.com')) { let q = {}; try { q = JSON.parse(route.request().postData() || '{}'); } catch (e) {} const b = await as(W, q); bodies.push(b); return route.fulfill({ status: 200, contentType: 'application/json', headers: { 'Access-Control-Allow-Origin': '*' }, body: b }); }
      if (url.startsWith('http://app.test/')) { const f = path.join(ROOT, new URL(url).pathname.replace(/^\/+/, '') || 'index.html'); if (fs.existsSync(f) && fs.statSync(f).isFile()) return route.fulfill({ status: 200, body: fs.readFileSync(f), contentType: f.endsWith('.html') ? 'text/html' : f.endsWith('.js') ? 'text/javascript' : undefined }); return route.fulfill({ status: 404, body: '' }); }
      return route.fulfill({ status: 204, body: '' }); });
    await page.goto('http://app.test/index.html' + (PRACTICE ? '?practice' : '')); await page.waitForFunction(() => typeof STATE !== 'undefined' && STATE && STATE.events && ME, null, { timeout: 30000 }); await page.waitForTimeout(1200);
      await page.waitForFunction(() => typeof STATE !== 'undefined' && STATE && STATE.events && ME, null, { timeout: 30000 }); await page.waitForTimeout(900);
      const click = q => z.touch ? page.locator(q).first().tap() : page.locator(q).first().click();
      const shot = async n => { if (SHOT) await page.screenshot({ path: `${SHOT}/b729-${PRACTICE ? '' : 'live-'}${z.tag}-${W}-${n}.png` }); };
      const ev = f => page.evaluate(f), wait = n => page.waitForTimeout(n); let seen = 0;
      // Every list of the window (or of the page), opened, as it stands: how far in each row's words begin.
      const lists = async (name, scope, q) => {
        const n = await page.evaluate(s => { const l = [...document.querySelectorAll(s + ' .pp')].filter(p => p.querySelector('.pp-list') && p.querySelector('.pp-in') && p.offsetParent && !p.querySelector('.pp-in').disabled); l.forEach((p, i) => p.dataset.t729 = i); return l.length; }, scope);
        for (let i = 0; i < n; i++) { const b = `${scope} [data-t729="${i}"]`; if (!await page.locator(b).count()) continue;
          await ev(() => document.activeElement && document.activeElement.blur()); await wait(260);
          await page.evaluate(b => document.querySelector(b + ' .pp-in').focus(), b); await wait(120); if (q) { await page.fill(b + ' .pp-in', q); await wait(120); }
          const r = await page.evaluate(b => { const p = document.querySelector(b), L = p.querySelector('.pp-list'), ids = ppIndex(), kinds = [];
            const rows = [...L.children].filter(x => x.offsetParent).map(x => { const c = getComputedStyle(x), v = x.dataset.v ?? x.dataset.loc ?? x.dataset.id, w = v != null && ppPlace(ids, v);
              return { t: x.firstChild ? x.firstChild.textContent.trim() : '', in: parseFloat(c.paddingLeft), k: x.classList.contains('pp-newsw') ? 'holder' : x.classList.contains('pp-evt') ? 'title' : x.classList.contains('pp-season') && v == null ? 'season' : x.classList.contains('pp-region') && v == null ? 'region' : w ? w.k : x.classList.contains('pp-head') ? 'head' : '?', pk: w ? w : 0, wide: x.scrollWidth > x.clientWidth + 1 }; });
            const flat = !!p.closest('.crumb-pick, .crumb-more, #sftBody'), r = L.getBoundingClientRect();
            return { rows, flat, id: p.id || p.dataset.for || '', over: L.scrollWidth > L.clientWidth + 1 || r.right > innerWidth + 1 || r.left < -1, full: p.classList.contains('pp-full') }; }, b);
          const R = r.rows, places = R.filter(x => x.pk), id = `${name} ${r.id && !/^ss/.test(r.id) ? r.id : '#' + i}${q ? ' "' + q + '"' : ''}`;
          if (!places.length) continue;
          say(`${id}: nothing runs over`, !r.over && !R.some(x => x.wide));
          const evs = R.filter(x => x.k === 'event');
          if (PRACTICE && evs.length) { seen++; let s = null, g = null, tt = null, bad = [];
            R.forEach(x => { if (x.k === 'season') { s = x; g = tt = null; } else if (x.k === 'region') { g = x; tt = null; if (x.t !== 'Global Level' && !r.flat && (!s || x.in <= s.in)) bad.push('region ' + x.t); }
              else if (x.k === 'title') { tt = x; if (!r.flat && (!g || x.in <= g.in)) bad.push('title'); }
              else if (x.k === 'event' && (!tt || x.in <= tt.in || (!r.flat && (!g || !s)))) bad.push('event ' + x.t); });
            const sn = R.filter(x => x.k === 'season').map(x => x.t), rg = R.filter(x => x.k === 'region').map(x => x.t);
            say(`${id}: season, region, "Event", event ${bad.slice(0, 3)} ${bad.length ? JSON.stringify(R.map(x => [x.k, x.in, x.t])) : ''}`, !bad.length);
            say(`${id}: each season and region once ${sn} | ${rg}`, new Set(sn).size === sn.length && (new Set(rg).size === rg.length || /cash/i.test(name)));
            if (SHOT && (z.tag !== 'Android') && !q) await shot(name.replace(/\W+/g, '-') + '-' + (/^ss/.test(r.id) ? i : r.id || i)); }
          if (!PRACTICE && r.full && r.id === 'alPlaceC' && !q) { const hd = R.find(x => x.k === 'region' || x.k === 'head'), e = evs[0]; say(`${id}: indented on a phone ${hd && hd.in} ${e && e.in}`, hd && e && e.in > hd.in); await shot('activity'); }
          if (process.env.DUMP === name) console.log(z.tag, W, id, '\n' + R.map(x => ' '.repeat(x.in / 4) + x.t + '  [' + x.k + ']').join('\n'));
        }
        await ev(() => document.activeElement && document.activeElement.blur()); await wait(260); };
      const win = async (name, open, q) => { try { await ev(open); } catch (e) { say(name + ' opens ' + e.message.slice(0, 90), false); return; } await wait(900); await lists(name, '#modal', q); await ev(() => { closeModal(); document.querySelectorAll('.sure-ov').forEach(x => x.remove()); }); await wait(100); };
      if (W !== 'rl') { await page.evaluate(sa => STATE.activeSeason === sa ? 0 : switchSeason(sa), SA); await wait(900); }
      await ev(() => goTo('region', 'rg_ma')); await wait(400);
      await lists('path', '.toolbar');
      await win('activity', () => activityModal()); await win('activity', () => activityModal(), 'fair');
      await win('transfer', () => transferStockModal({})); await win('transfer', () => transferStockModal({}), 'fair'); await win('transfer out', () => transferStockModal({ fromLoc: 'wh_ma' }));
      await win('people', () => peopleModal()); await win('sales edit', () => cashModal());
      await win('expenses', () => expensesModal()); await win('stock movements', () => document.querySelector('[data-act="stockmoves"],[data-act="moves"]')?.click());
      if (W === 'owner') {
        await win('whatsapp', () => waReportsModal()); await win('whatsapp', () => waReportsModal(), 'mela'); await win('sales from to', () => salesFromToModal()); await win('sub-warehouse', () => { goTo('season'); swAddAnywhere(); });
        await win('codes', () => qrEditModal({ season: STATE.activeSeason, scope: SEASON }));
        await win('view as', () => viewAsModal());
        await ev(() => { closeModal(); finGo('overview', ''); }); await wait(1500); await lists('finance', '#fpNav'); await lists('finance', '#fpNav', 'fair');
        await ev(() => finGo('overview', 'rg_ma')); await wait(600); await lists('finance region', '#fpNav');
        await ev(() => finConvModal()); await wait(400); await lists('dollars', '#modal'); await ev(() => { closeModal(); finSendLinkModal(); }); await wait(400); await lists('link', '#modal'); await ev(() => closeModal());
      }
      if (PRACTICE) { say(`lists of events read: ${seen}`, seen > (W === 'owner' ? 14 : 4));
        // A tap on a found event picks it; Enter takes what was found, never the heading over it.
        await ev(() => { if (FINP.on) document.querySelector('[data-act="finclose"],[data-act="finexit"]')?.click(); closeModal(); activityModal(); }); await wait(700);
        await click('#alPlaceC .pp-in'); await page.fill('#alPlaceC .pp-in', 'mayapur mela'); await wait(120); await page.keyboard.press('Enter'); await wait(300); say('Enter takes the event found ' + await ev(() => AL_PLACE), await ev(() => AL_PLACE === 'ev_m2'));
        await click('#alPlaceC .pp-in'); await wait(200); await page.evaluate(() => document.querySelector('#alPlaceC .pp-evt').click()); say('"Event" is not a choice', await ev(() => AL_PLACE === 'ev_m2'));
        await click('#alPlaceC .pp-row[data-v="ev_m1"]'); await wait(300); say('a tap takes an event', await ev(() => AL_PLACE === 'ev_m1' && document.querySelector('#alPlaceC .pp-in').value.startsWith('Mayapur Fair')));
        await ev(() => { AL_PLACE = ''; closeModal(); transferStockModal({}); }); await wait(500); await click('#xfFrom .pp-in'); await page.fill('#xfFrom .pp-in', 'mayapur fair'); await wait(120); await click('#xfFrom .pp-row[data-loc="ev_m1"]'); await wait(300);
        say('Transfer takes it', await ev(() => /^Mayapur Fair/.test(document.querySelector('#xfFrom .pp-in').value))); }
      if (PRACTICE && W === 'owner') { const ms = await ev(() => { const keep = [STATE.allRegions, STATE.allEvents, STATE.seasons], r = [], e = [], sn = [];
          for (let i = 0; i < 12; i++) { sn.push({ seasonId: 'zs' + i, name: 'Season ' + i }); for (let j = 0; j < 10; j++) { r.push({ regionId: `zr${i}_${j}`, seasonId: 'zs' + i, name: `Region ${i} ${j}`, whLoc: `zw${i}_${j}` }); for (let k = 0; k < 10; k++) e.push({ eventId: `ze${i}_${j}_${k}`, regionId: `zr${i}_${j}`, name: `Event ${k}` }); } }
          STATE.allRegions = r; STATE.allEvents = e; STATE.seasons = sn; const all = r.map(x => ({ v: x.whLoc, l: x.name })).concat(e.map(x => ({ v: x.eventId, l: x.name }))), t0 = performance.now(), IX = ppIndex(), on = ppIsTree(IX, all, x => x.v);
          const h = ppTreeHTML(IX, all, all, { val: x => x.v, row: (x, o) => `<div class="${o.cls}">${o.l}</div>` }), ms = performance.now() - t0; [STATE.allRegions, STATE.allEvents, STATE.seasons] = keep; return on && h.length > 1000 ? Math.round(ms) : 9999; }); say(`1,332 places are laid out in ${ms} ms`, ms < 150); }
      say(`no page errors ${JSON.stringify(errors.slice(0, 2))}`, !errors.length); await ctx.close();
    }
  }));
  await browser.close(); t.forEach(([n, ok]) => console.log((ok ? 'PASS ' : 'FAIL ') + n));
  const f = t.filter(x => !x[1]).length; console.log(f ? f + ' failed' : 'all ' + t.length + ' passed'); process.exitCode = f ? 1 : 0;
})().catch(e => { console.error('STOPPED', e.message); process.exit(1); });
