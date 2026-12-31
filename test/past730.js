/* node test/past730.js   (the browser part needs Playwright + Chromium)
   b730 (Gita, 31 Dec 2026, 10:26 AM IST: "Just the regions with their total counts, and the seasons with it's final count ... "Tour Totals" is
   the absolute truth", 10:27: "corporate" and "temples" "like we did barcelona and madrid"): a past tour of totals: each region's
   Temples and Corporate as sub-regions, counts by title, money by payment type, the sheet's own dollar rate. Made-up figures only. */
const path = require('path'), fs = require('fs'), mk = require('./past727.js'), ROOT = path.join(__dirname, '..');
const T = { season: { name: "Old Tour '26" }, cur: 'INR', regions: [
  { name: 'Delhi', events: [
    { name: 'Temples', sub: true, fx: 80, days: ['2025-12-28', '2026-01-04'], lines: [[7, 1, 'sr_en', []], [1, 1, 'ea_en', []], [2, 1, 'adv_en', []], [9, 1, 'adv_en', [['Gift', 0]]], [1, 1, '*', [['Cash', 800]]], [1, 1, '*', [['Rasika Gpay', 1600]]], [1, 1, '', [['Donation', 80]]]], cost: [['sr_en', 7, 10], ['ea_en', 1, 10], ['adv_en', 11, 2]] },
    { name: 'Corporate', sub: true, fx: 100, days: ['2025-12-28', '2026-01-04'], lines: [[3, 1, 'sr_en', []], [1, 1, '*', [['Cash', 500]]]], cost: [['sr_en', 3, 10]] }] },
  { name: 'Pune', events: [{ name: 'Temples', sub: true, fx: 80, days: ['2026-01-20'], lines: [[4, 0, 'we_en', []], [1, 0, '*', [['Cash', 400]]]], cost: [['we_en', 4, 10]] }] }] };
(async () => {
  const quiet = console.log; console.log = () => {};
  const t = [], ck = (n, ok, why) => t.push([n + (ok || why === undefined ? '' : ' ' + JSON.stringify(why).slice(0, 600)), !!ok]);
  const X = await mk(true), { O, past, out } = X, sub = async () => { const r = (await out()).result.tables._meta.rows.find(x => x[0] === 'subRegions'); return r ? JSON.parse(r[1]) : {}; };
  const S0 = (await O({ action: 'getState' })).state.activeSeason;
  await O({ action: 'createRegion', season: S0, regionId: 'rg_s', whLoc: 'wh_s', name: 'Spain', currencies: 'EUR,USD' }); await O({ action: 'createEvent', season: S0, eventId: 'ev_s', name: 'Fair', regionId: 'rg_s' });
  await O({ action: 'setSubRegions', season: S0, regionId: 'rg_s', list: [{ id: 'sr_m', name: 'Madrid' }], events: { ev_s: 'sr_m' } }); const was = JSON.stringify(await sub());
  await past(mk.TOUR); const r = await past(T), SID = r.ok && r.result.seasonId; ck('the event-by-event tour is replaced by the totals', r.ok && r.result.regions === 2 && r.result.events === 3 && r.result.books === 26, r);
  const n = async k => ((await out()).result.tables[k] || { rows: [] }).rows.length; ck('nothing of the old one stays', (await n('_past')) === 3 && (await n('_costs')) === 3, [await n('_past'), await n('_costs')]);
  const v = await sub(); ck('Temples and Corporate are Delhi’s sub-regions; Madrid stays Spain’s', v.regions.rg_poldtour26_delhi.map(x => x.name).join() === 'Temples,Corporate' && v.events.wh_poldtour26_delhi_corporate === 'sr_poldtour26_delhi_corporate' && v.regions.rg_s[0].name === 'Madrid' && v.events.ev_s === 'sr_m', v);
  X.C.wrote = 0; const again = await past(T); ck('sent again, nothing is written', again.ok && again.result.wrote === 0 && X.C.wrote <= 3, [again, X.C.wrote]);
  const F = (await O({ action: 'finData' })).result, s = F.sales.filter(x => x.s === SID), sum = f => Math.round(s.reduce((a, x) => a + f(x), 0) * 100) / 100;
  ck('Finance: rupees, copies, the sheet’s dollars', sum(x => (x.cur || {}).INR || 0) === 3380 && sum(x => x.q) === 26 && sum(x => x.gu) === 41, [sum(x => (x.cur || {}).INR || 0), sum(x => x.q), sum(x => x.gu)]);
  const b = JSON.parse(JSON.stringify(T)); b.regions[0].events[0].lines[4][3] = []; ck('money with no amount is refused', !(await past(b)).ok);
  const a = (await O({ action: 'activity', season: SID })).result.filter(x => x.action === 'pastTour')[0]; await O({ action: 'undoActivity', id: a.id, season: S0 });
  ck('↶ brings the one before back, sub-regions too', (await n('_past')) === 3 && JSON.stringify(await sub()) === was, await sub()); await past(T);
  await O({ action: 'deleteSeason', seasonId: SID, confirmName: "Old Tour '26" }).catch(e => ck('delete', false, e.message)); ck('the season deleted, its records go', (await n('_past')) === 0);
  // "Start practice over" keeps its sub-regions beside live's.
  const Y = await mk(true, '', { liveUrl: 'http://live.test/', liveSecret: 'z'.repeat(30) }), L = await mk(false, '', { practiceSecret: 'z'.repeat(30) }); const l0 = (await L.O({ action: 'getState' })).state.activeSeason;
  await L.O({ action: 'createRegion', season: l0, regionId: 'rg_s', whLoc: 'wh_s', name: 'Spain', currencies: 'EUR,USD' }); await L.O({ action: 'setSubRegions', season: l0, regionId: 'rg_s', list: [{ id: 'sr_m', name: 'Madrid' }] });
  Y.C.copy = { ok: true, result: Object.assign({}, (await L.out()).result, { todoPrefs: [] }) }; Y.C.live = () => Y.C.copy; await Y.O({ action: 'getState' }); await Y.past(T); const rs = await Y.as('owner', { action: 'practiceReset' });
  const m = ((await Y.out()).result.tables._meta.rows.find(x => x[0] === 'subRegions') || [])[1] || ''; ck('“Start practice over” keeps Temples and Corporate, and Madrid', rs.ok && /Madrid/.test(m) && /Corporate/.test(m) && /wh_poldtour26_pune_temples/.test(m), [rs, m]);
  // On the page.
  let chromium = null; try { chromium = (() => { try { return require('playwright'); } catch (e) { return require(require('child_process').execSync('npm root -g', { stdio: ['ignore', 'pipe', 'ignore'] }).toString().trim() + '/playwright'); } })().chromium; } catch (e) {}
  if (chromium && process.env.PAGE !== '0') {
    await past(T); await X.as('owner', { action: 'me' }); const br = await chromium.launch();
    await Promise.all([[320, 568, 1], [360, 740, 1], [390, 844, 1], [1280, 900, 0]].map(async ([w, h, touch]) => { const G = w + ': ', ctx = await br.newContext({ viewport: { width: w, height: h }, hasTouch: !!touch, isMobile: !!touch }), p = await ctx.newPage(), errs = []; p.on('pageerror', e => errs.push(e.message));
      await p.addInitScript(() => { localStorage.setItem('tbs_session', 'T-owner'); localStorage.setItem('practice:tbs_session', 'T-owner'); });
      await p.route('**/*', async q => { const u = q.request().url(); if (u.startsWith('http://api.test/')) return q.fulfill({ status: 200, contentType: 'application/json', body: await X.srv.request({ postData: { contents: q.request().postData() || '{}' } }) });
        if (u.startsWith('http://app.test/')) { const rel = new URL(u).pathname.slice(1) || 'index.html'; if (rel === 'config.js') return q.fulfill({ status: 200, contentType: 'text/javascript', body: "window.TBS_CONFIG={APPS_SCRIPT_URL:'http://api.test/',PRACTICE_URL:'http://api.test/',GOOGLE_CLIENT_ID:'c',POLL_SECONDS:3600};" });
          const f = path.join(ROOT, rel); if (fs.existsSync(f) && fs.statSync(f).isFile()) return q.fulfill({ status: 200, body: fs.readFileSync(f), contentType: f.endsWith('.html') ? 'text/html' : f.endsWith('.js') ? 'text/javascript' : 'application/octet-stream' }); } return q.fulfill({ status: 204, body: '' }); });
      await p.goto('http://app.test/index.html?practice'); await p.waitForFunction(() => typeof ME !== 'undefined' && ME && STATE && STATE.events && !STATE.loading, null, { timeout: 30000 }); await p.waitForTimeout(500);
      const go = async (l, x) => { await p.evaluate(([l, x]) => goTo(l, x), [l, x]); await p.waitForTimeout(350); }, txt = q => p.evaluate(q => (document.querySelector(q) || { innerText: '' }).innerText.replace(/\s+/g, ' '), q);
      const fit = async n => { const o = await p.evaluate(() => { const vw = document.documentElement.clientWidth, b = document.documentElement.scrollWidth > vw + 1 ? ['page'] : []; document.querySelectorAll('.tcard,.stat-card,.log-item .li-row > *').forEach(e => { const r = e.getBoundingClientRect(); if (r.width && r.right > vw + 1) b.push(e.innerText.slice(0, 30)); }); return b; }); ck(G + n + ': nothing past the edge', !o.length, o); };
      await p.evaluate(i => switchSeason(i), SID); await p.waitForFunction(i => STATE && STATE.activeSeason === i && !STATE.loading, SID); await p.waitForTimeout(500);
      let x = await txt('#totals'); ck(G + 'the season’s final count', /BIG BOOKS 15 ?SOLD/.test(x) && /AOTM 2 ?SOLD \+9 gifts/.test(x) && /₹3,380/.test(x) && !/Estimated|Uncat/i.test(x), x); await fit('season');
      const body = await p.evaluate(() => document.body.innerText); ck(G + 'Temples and Corporate under Delhi in Collections by Region', /Delhi[\s\S]*Temples[\s\S]*Corporate/.test(body.slice(body.search(/Collections by Region/i))));
      await go('region', 'rg_poldtour26_delhi'); ck(G + 'the region adds both up', /BIG BOOKS 11 ?SOLD/.test(await txt('#totals')) && /₹2,980/.test(await txt('#totals')), await txt('#totals')); await fit('region');
      await go('event', 'wh_poldtour26_delhi_corporate'); ck(G + 'Corporate on its own', /BIG BOOKS 3 ?SOLD/.test(await txt('#totals')) && /₹500/.test(await txt('#totals')) && /Delhi.*Corporate/.test(await txt('#locTabs')), [await txt('#totals'), await txt('#locTabs')]);
      const log = await p.evaluate(() => { const o = [...document.querySelectorAll('.log-item')].map(e => e.innerText.replace(/\s+/g, ' ')); document.querySelectorAll('.log-item .li-book').forEach(e => e.click()); return o; }); await p.waitForTimeout(250);
      ck(G + 'the log: a line a title with its count, and the money', log.length === 2 && log.some(l => /Sri Radha \(English\) — 3/.test(l)) && log.some(l => /Money for books.*CASH 500/i.test(l)), log); await fit('Corporate, log opened');
      ck(G + 'to look at only', !(await p.evaluate(() => [...document.querySelectorAll('.log-item button')].filter(b => b.offsetParent && b.dataset.act !== 'expand' && b.innerText.trim()).map(b => b.innerText))).length); ck(G + 'no errors', !errs.length, errs); await ctx.close(); }));
    await br.close();
  }
  console.log = quiet; const f = t.filter(x => !x[1]); t.forEach(x => { if (!x[1] || process.env.ALL) console.log((x[1] ? 'ok   ' : 'FAIL ') + x[0]); }); console.log(f.length ? f.length + ' of ' + t.length + ' failed' : 'All ' + t.length + ' passed'); process.exit(f.length ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
