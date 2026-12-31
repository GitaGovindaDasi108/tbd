/* Optional, needs Playwright + Chromium: node test/browser-b731.js
   b731 (Gita's Build Notes and points, 31 Dec 2026) in the real page, at phone and desktop sizes: "Show in" beside the CSV button
   (practice); the original dollars in brackets beside the rupees (live); a person once in App Access with their roles after commas
   (live); "Add fake stock" in training, a list of books and a number each, undoable. */
const { chromium } = (()=>{ try{ return require('playwright'); }catch(e){ return require(require('child_process').execSync('npm root -g').toString().trim()+'/playwright'); } })();
const fs = require('fs'), path = require('path'), ROOT = path.join(__dirname, '..'), SHOT = process.env.SHOT || '', mk = require('./years716.js');

const SIZES = [{ tag: 'iPhone SE', w: 320, h: 568, touch: 1 }, { tag: 'Android', w: 360, h: 740, touch: 1 }, { tag: 'iPhone', w: 390, h: 844, touch: 1 }, { tag: 'desktop', w: 1280, h: 850 }];
(async () => {
  const quiet = console.log, t = [], ck = (n, ok, why) => t.push([n + (ok || why === undefined ? '' : ' ' + JSON.stringify(why)), !!ok]);
  console.log = () => {};
  const browser = await chromium.launch();
  const open = async (z, X, q, who) => {
    const page = await (await browser.newContext({ viewport: { width: z.w, height: z.h }, hasTouch: !!z.touch, isMobile: !!z.touch, deviceScaleFactor: SHOT ? 2 : 1 })).newPage(); page.errs = [];
    page.on('pageerror', e => page.errs.push(e.message)); page.on('dialog', d => d.accept());
    await X.as(who, { action: 'me' });
    await page.addInitScript(s => { localStorage.setItem('tbs_session', s); localStorage.setItem('practice:tbs_session', s); }, 'T-' + who);
    await page.route('**/*', async route => { const u = route.request().url();
      if (u.startsWith('http://api.test/')) return route.fulfill({ status: 200, contentType: 'application/json', body: await X.srv.request({ postData: { contents: route.request().postData() || '{}' } }) });
      if (u.startsWith('http://app.test/')) { const rel = new URL(u).pathname.replace(/^\/+/, '') || 'index.html';
        if (rel === 'config.js') return route.fulfill({ status: 200, contentType: 'text/javascript', body: `window.TBS_CONFIG = { APPS_SCRIPT_URL: 'http://api.test/', PRACTICE_URL: 'http://api.test/', GOOGLE_CLIENT_ID: 'c', POLL_SECONDS: 3600, LIVE_URL: '' };` });
        const f = path.join(ROOT, rel); if (fs.existsSync(f) && fs.statSync(f).isFile()) return route.fulfill({ status: 200, body: fs.readFileSync(f), contentType: f.endsWith('.html') ? 'text/html' : 'text/javascript' }); }
      return route.fulfill({ status: 204, body: '' }); });
    await page.goto('http://app.test/index.html' + q); await page.waitForFunction(() => typeof ME !== 'undefined' && !!ME, null, { timeout: 30000 }); await page.waitForTimeout(1500);
    page.tap2 = async l => { l = typeof l === 'string' ? page.locator(l).first() : l; await l.evaluate(e => e.scrollIntoView({ block: 'center' })); await page.waitForTimeout(60); await (z.touch ? l.tap() : l.click()); await page.waitForTimeout(450); };
    return page; };

  const fits = (p, sel) => p.evaluate(s => { const vw = document.documentElement.clientWidth, bad = [];
    if (document.documentElement.scrollWidth > vw + 1) bad.push('page ' + document.documentElement.scrollWidth);
    document.querySelectorAll(s).forEach(e => { if (!e.offsetHeight || e.closest('.pp-list')) return; const r = e.getBoundingClientRect(); if (r.right > vw + 1 || r.left < -1) bad.push((e.className || e.id || e.tagName) + ' ' + Math.round(r.left) + '-' + Math.round(r.right)); });
    return bad.slice(0, 6); }, sel);
  await Promise.all(SIZES.map(async z => { let step = 'setup', p;
    for (const live of [0, 1]) { const T = z.tag + (live ? ', live: ' : ', practice: ');
    try {
      const X = await mk(!live), { O, S } = X, Q = live ? '' : '?practice';
      await X.cost(S.B, 'rg_p', 'Xb731a', 850, '2026-12-28');
      step = 'open'; p = await open(z, X, Q, 'owner');
      // Show in, beside the CSV button (practice): Expenses, Per-Book, Overview, Reimbursements.
      for (const sec of ['expenses', 'perbook', 'overview', 'reimb']) {
        await p.evaluate(s => finGo(s, ''), sec); await p.waitForTimeout(700);
        const h = await p.evaluate(() => { const h = document.querySelector('#fpBody .fp-h'), c = h && h.querySelector('.fin-curpick'), v = h && h.querySelector('[data-act^="fincsv"], .fin-csv, [data-act*="csv"]');
          return { inHead: !!c, afterCsv: !!(c && v && (v.compareDocumentPosition(c) & Node.DOCUMENT_POSITION_FOLLOWING)), inFilters: !!document.querySelector('.fin-filters .fin-curpick') }; });
        if (live) ck(T + sec + ': no Show in in the heading (practice only)', !h.inHead, h);
        else ck(T + sec + ': Show in in the heading, after the CSV button, not in the filters', h.inHead && h.afterCsv && !h.inFilters, h);
        const f = await fits(p, '#fpBody .fp-h, #fpBody .fp-h *'); ck(T + sec + ': heading inside the screen', !f.length, f);
      }
      // Original, with the dollars in brackets (live).
      await p.evaluate(() => finGo('expenses', '')); await p.waitForSelector('#finExS .fx-item', { timeout: 15000 });
      await p.tap2('#finExS .fx-item[data-xid="Xb731a"]'); await p.waitForTimeout(400);
      const og = await p.evaluate(() => (document.querySelector('#finExS .fx-item.open') || {}).innerText.replace(/\s+/g, ' '));
      ck(T + (z.touch ? 'Original shows ₹850 (≈$…)' : 'Original: ₹850 with its dollars beside it (desktop columns)'), z.touch ? /Original ₹\s?850(\.00)? \(≈\$\d/i.test(og) : /₹\s?850(\.00)? ≈\$\d/.test(og), og.slice(0, 300));
      const f2 = await fits(p, '#finExS .fx-item.open, #finExS .fx-item.open *'); ck(T + '…inside the screen', !f2.length, f2);
      // People once in App Access: a person with two roles at one place is one line.
      const one = await p.evaluate(() => { const h = pplByPlace([{ email: 'two@example.com', name: 'Two Roles', grants: [
        { id: 'g1', role: 'EL', roleName: 'Event Lead', place: 'Warsaw', placeId: 'ev_w', regionId: 'rg_p' }, { id: 'g2', role: 'S', roleName: 'Seller', place: 'Warsaw', placeId: 'ev_w', regionId: 'rg_p' }] }], (p, g) => '<i>' + p.name + ' — ' + g.roleName + '</i>');
        const d = document.createElement('div'); d.innerHTML = Array.isArray(h) ? h.join('') : String(h); return [(d.innerText.match(/Two Roles/g) || []).length, /Event Lead, Seller|Seller, Event Lead/.test(d.innerText)]; });
      ck(T + 'App Access: a person with two roles at one place is one line, "Event Lead, Seller"', JSON.stringify(one) === '[1,true]', one);
      if (!live) { const pe = await p.evaluate(() => [ppEvtParen('ev_w'), placeLabel({ kind: 'event', name: 'Warsaw', regionName: 'Poland', seasonName: "Book Tour '27" })]);
        ck(T + 'a chosen event reads "Warsaw (Poland - Book Tour \'27)"', pe[0] === "Warsaw (Poland - Book Tour '27)" && pe[1] === pe[0], pe); }
      const et = await p.evaluate(() => { const T = finExpTotals([{ id: 'a', kind: 'record', status: 'recorded', usd: 10 }, { id: 'b', kind: 'reimburse', status: 'pending', usd: 3, amt: 400, cur: 'INR' }]); return [T.current, T.expect, T.due]; });
      ck(T + 'Expenses box: paid counts only what isn\'t waiting to be paid back ($10), Expected adds the paybacks', et[0] === 10 && Math.abs(et[1] - 10 - et[2]) < 0.001, et);
      ck(T + 'no page errors', !p.errs.length, p.errs); await p.context().close();
      if (live) continue;
      // Training: Add fake stock, for a seller there.
      step = 'training'; await O({ action: 'peopleAdd', email: 'sel@example.com', name: 'Sel', role: 'S', placeId: 'ev_w', season: S.B });
      p = await open(z, X, '?practice&training', 'sel'); await p.waitForTimeout(800);
      const btn = await p.evaluate(() => { const b = document.querySelector('[data-act="fakestock"]'); return b ? b.offsetParent !== null : null; });
      ck(T + 'Training: "📦 Add fake stock" in the training banner', btn === true, btn);
      if (btn) {
        const before = await p.evaluate(() => (STATE.inventory || []).filter(x => x.location === CUR_LOC).reduce((a, x) => a + Number(x.qty || 0), 0));
        if (!z.touch) { await p.mouse.move(900, 600); await p.keyboard.press('Escape'); await p.waitForTimeout(500); }   // the menu opens when the pointer rests at the left edge
        const cover = await p.evaluate(() => { const b = document.querySelector('[data-act="fakestock"]'); b.scrollIntoView({ block: 'center' }); const r = b.getBoundingClientRect(), e = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); return e === b || b.contains(e) ? '' : (e && (e.id || e.className)) + ' ' + JSON.stringify([r.left, r.top, r.width]); });
        ck(T + '…nothing lies over the button', !cover, cover); if (process.env.PEEK) { await p.screenshot({ path: '/tmp/bn/fk-' + z.w + '.png' }); quiet(JSON.stringify(await p.evaluate(() => { const b = document.querySelector('#practiceBar, .practice-bar, [data-act="fakestock"]').closest('div'); return [b.id, b.className, b.getBoundingClientRect().left, getComputedStyle(b).position, document.querySelector('#sideNav').getBoundingClientRect().right]; }))); }
        await p.tap2('[data-act="fakestock"]'); await p.waitForTimeout(400);
        const f3 = await fits(p, '#modal, #modal *'); ck(T + '…a list of books with a number each, inside the screen', await p.evaluate(() => document.querySelectorAll('#modal .fk-tbl input[type="number"]').length) > 0 && !f3.length, f3);
        await p.evaluate(() => { const i = document.querySelector('#modal .fk-tbl input[type="number"]'); i.value = '3'; i.dispatchEvent(new Event('input', { bubbles: true })); });
        const save = p.locator('#modal button.btn-primary, #modal [data-act="fksave"]').first(); await save.evaluate(e => e.scrollIntoView({ block: 'center' })); await (z.touch ? save.tap() : save.click()); await p.waitForTimeout(1500);
        const after = await p.evaluate(() => (STATE.inventory || []).filter(x => x.location === CUR_LOC).reduce((a, x) => a + Number(x.qty || 0), 0));
        ck(T + '…saved: 3 more books here', after === before + 3, [before, after]);
        await p.evaluate(() => document.querySelector('#undoBtn').click()); await p.waitForTimeout(1500);
        const back = await p.evaluate(() => (STATE.inventory || []).filter(x => x.location === CUR_LOC).reduce((a, x) => a + Number(x.qty || 0), 0));
        ck(T + '…↶ takes them back', back === before, [before, back]);
      }
      ck(T + 'training: no page errors', !p.errs.length, p.errs); await p.context().close();
    } catch (e) { ck(T + 'STOPPED at ' + step, false, String(e.message || e).slice(0, 1500)); }
  } }));
  await browser.close(); console.log = quiet;
  t.forEach(([n, ok]) => console.log((ok ? 'ok   ' : 'FAIL ') + n));
  const bad = t.filter(x => !x[1]).length; console.log(bad ? bad + ' FAILED' : 'browser-b731: all ' + t.length + ' passed'); process.exit(bad ? 1 : 0);
})();
