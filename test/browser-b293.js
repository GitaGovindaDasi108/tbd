/* Optional, needs Playwright + Chromium: node test/browser-b293.js
   b293 (Live app changes): the path at the top as links with a ▾ of the others
   at each level, closed places last A to Z, Finance's path the same as Sales',
   Uncategorized Sales (practice), Reimbursement Settings as squares, the short
   phone date, Spanish not green, Reorganize Menu without old items, and no
   overflow on a phone or a computer. Finance's path and the Settings squares
   are in browser-finance.js. */
const { chromium } = (()=>{ try{ return require('playwright'); }catch(e){ return require(require('child_process').execSync('npm root -g').toString().trim()+'/playwright'); } })();
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..');
const m = require(ROOT + '/test/mini.js');
m.init();
const st = m.call({ action: 'getState' }).state, SA = st.activeSeason;
const c = p => { const r = m.call(Object.assign({ season: SA }, p)); if (!r.ok) throw new Error(p.action + ': ' + r.error); return r; };
const R0 = st.regions[0];
// A second and third region (Zagreb closed, so it sorts last), and three events in Poland (Alpha closed).
c({ action: 'createRegion', regionId: 'rg_cro', whLoc: 'wh_cro', name: 'Croatia', currencies: 'EUR,USD' });
c({ action: 'createRegion', regionId: 'rg_ams', whLoc: 'wh_ams', name: 'Amsterdam', currencies: 'EUR,USD' });
c({ action: 'createEvent', eventId: 'ev_a', name: 'Alpha Fair', regionId: R0.regionId });
c({ action: 'createEvent', eventId: 'ev_z', name: 'Zeta Fest', regionId: R0.regionId });
c({ action: 'createEvent', eventId: 'ev_m', name: 'Mela', regionId: R0.regionId });
c({ action: 'closeLocation', kind: 'event', id: 'ev_a', counts: {} });
c({ action: 'closeLocation', kind: 'region', id: 'rg_ams' });

(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1100, height: 900 } });
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.route('**/*', async route => {
    const url = route.request().url();
    if (url.includes('script.google.com')) {
      let p = {}; try { p = JSON.parse(route.request().postData() || '{}'); } catch (e) {}
      return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(m.call(p)) });
    }
    if (url.startsWith('http://app.test/')) {
      const rel = new URL(url).pathname.replace(/^\/+/, '') || 'index.html';
      if (rel === 'config.js') return route.fulfill({ status: 200, contentType: 'text/javascript',
        body: fs.readFileSync(path.join(__dirname, 'config.test.js'), 'utf8').replace('CLASSIC_ADMIN: true', 'CLASSIC_ADMIN: false, PRACTICE_URL: "https://script.google.com/macros/s/TEST/exec"') });
      const f = path.join(ROOT, rel);
      if (fs.existsSync(f) && fs.statSync(f).isFile())
        return route.fulfill({ status: 200, body: fs.readFileSync(f),
          contentType: f.endsWith('.html') ? 'text/html' : f.endsWith('.js') ? 'text/javascript' : undefined });
      return route.fulfill({ status: 404, body: '' });
    }
    return route.fulfill({ status: 204, body: '' });
  });
  await page.goto('http://app.test/index.html?practice');
  await page.waitForTimeout(2500);
  const t = [];
  const links = () => page.$$eval('#locTabs .crumb-link', l => l.map(x => x.textContent));
  const opts = sel => page.$$eval(sel + ' option', o => o.map(x => x.textContent.trim()));
  const spill = () => page.evaluate(() => { const W = document.documentElement.clientWidth;
    return [...document.querySelectorAll('#locTabs *, #fpNav *, #fpBody *, #totals *, #modal *')].filter(e => e.offsetParent && e.getBoundingClientRect().right > W + 1)
      .map(e => (e.className && e.className.baseVal === undefined ? e.className : e.tagName) + '').slice(0, 4); });

  /* 1. The path as links. */
  await page.evaluate(r => goTo('region', r), R0.regionId); await page.waitForTimeout(400);
  t.push(['region: the path reads Global Level › Europe Tour › Poland, each a link', JSON.stringify(await links()) === JSON.stringify(['🌍 Global Level', 'Europe Tour', 'Poland'])]);
  t.push(['…then an Events… drop-down', (await opts('#locTabs select.crumb-sel[data-act="pickloc"]'))[0] === 'Events…']);
  t.push(['…the ▾ beside Poland lists the other regions, closed Amsterdam last', JSON.stringify(await opts('#locTabs .crumb-more [data-act="pickregion"]')) === JSON.stringify(['Poland', 'Croatia', 'Amsterdam ✓', '＋ New region…'])]);
  t.push(['closed places last, then A to Z: Mela, Zeta Fest, then Alpha Fair', JSON.stringify(await opts('#locTabs select.crumb-sel[data-act="pickloc"]')) === JSON.stringify(['Events…', 'Zeta Fest', 'Mela', 'Alpha Fair ✓', '＋ New event…'])]);
  await page.selectOption('#locTabs select.crumb-sel[data-act="pickloc"]', 'ev_m'); await page.waitForTimeout(400);
  t.push(['an event: Mela is the last link, its ▾ listing the other events', (await links()).join(' › ') === '🌍 Global Level › Europe Tour › Poland › Mela'
    && await page.$eval('#locTabs .crumb-more [data-act="pickloc"]', s => s.value) === 'ev_m']);
  await page.click('#locTabs .crumb-link[data-act="goregion"]'); await page.waitForTimeout(400);
  t.push(['Poland\'s link goes up to the region', await page.evaluate(() => CUR_LEVEL === 'region' && CUR_REGION === 'rg_poland')]);
  await page.click('#locTabs .crumb-link[data-act="goseason"]'); await page.waitForTimeout(400);
  t.push(['Europe Tour\'s link goes up to the season, even with it already chosen', await page.evaluate(() => CUR_LEVEL === 'season')]);
  t.push(['…where the path ends in a Regions… drop-down', (await opts('#locTabs select.crumb-sel[data-act="pickregion"]'))[0] === 'Regions…']);
  await page.selectOption('#locTabs select.crumb-sel[data-act="pickregion"]', 'rg_cro'); await page.waitForTimeout(400);
  t.push(['choosing Croatia there opens it', await page.evaluate(() => CUR_LEVEL === 'region' && CUR_REGION === 'rg_cro')]);
  for (const w of [390, 1100]) { await page.setViewportSize({ width: w, height: 900 }); await page.waitForTimeout(250);
    const s = await spill(); t.push(['no overflow in the path at ' + w + 'px' + (s.length ? ' — ' + s.join(' | ') : ''), !s.length]); }
  await page.setViewportSize({ width: 390, height: 900 }); await page.mouse.move(380, 890);
  await page.evaluate(() => { document.body.classList.remove('sn-open'); goTo('event', 'ev_m'); }); await page.waitForTimeout(300);
  await page.screenshot({ path: path.join(require('os').tmpdir(), 'tbs-b293-path-phone.png') });
  await page.setViewportSize({ width: 1100, height: 900 });

  /* 2. Uncategorized Sales (practice). */
  await page.evaluate(r => goTo('region', r), R0.regionId); await page.waitForTimeout(400);
  const tileN = k => page.evaluate(k => Number([...document.querySelectorAll('#totals .tcard')].find(c => c.querySelector('.label').textContent.trim() === k).querySelector('.value').firstChild.textContent), k);
  const big0 = await tileN('Big Books'), av0 = await tileN('AoTM');
  t.push(['b295: no "+ Uncategorized Sales" for someone without Universal or Finance', !(await page.isVisible('[data-act="uncat"]'))
    && await page.$eval('#invMulti', d => d.dataset.n) === String(await page.$$eval('#invMulti .multi-btn', b => b.length))]);
  await page.evaluate(() => { ME = { universal: true, grants: [] }; renderAll(); }); await page.waitForTimeout(200);
  t.push(['practice: "+ Uncategorized Sales" under the shelf for Universal', await page.isVisible('[data-act="uncat"]')]);
  const rowsOf = () => page.$$eval('#invMulti .multi-btn', bs => { const tops = new Set(bs.map(b => Math.round(b.getBoundingClientRect().top))); return { n: bs.length, rows: tops.size, w: Math.min(...bs.map(b => b.getBoundingClientRect().width)), all: document.querySelector('#invMulti').getBoundingClientRect().width }; });
  { const r = await rowsOf(); t.push(['b295: computer: the ' + r.n + ' buttons share one row, each a third or more', r.rows === 1 && r.w >= r.all / 3 - 8]); }
  await page.setViewportSize({ width: 390, height: 900 }); await page.waitForTimeout(250);
  { const r = await rowsOf(); t.push(['b295: phone: two to a line (' + r.n + ' buttons, ' + r.rows + ' lines)', r.rows === Math.ceil(r.n / 2)]);
    const s = await spill(); t.push(['no overflow under the shelf at 390px' + (s.length ? ' — ' + s.join(' | ') : ''), !s.length]); }
  await page.setViewportSize({ width: 1100, height: 900 }); await page.waitForTimeout(250);
  await page.click('[data-act="uncat"]'); await page.waitForTimeout(300);
  await page.selectOption('#ucCur', 'USD'); await page.fill('#ucAmt', '1111'); await page.waitForTimeout(100);
  t.push(['1111 at $40 a Big Book fills in 27 Big Books, both "Estimated" chosen', await page.$eval('#ucN', i => i.value) === '27'
    && await page.$eval('input[name="ucEstB"][value="1"]', i => i.checked) && await page.$eval('input[name="ucEstA"][value="1"]', i => i.checked)]);
  t.push(['b301: …with no sum spelled out', (await page.textContent('#ucHow')) === '']);
  t.push(['…the worked-out number is coloured like the currency adder\'s', await page.$eval('#ucN', i => i.classList.contains('rp-auto'))]);
  // b299 (Gita): Confirmed or Estimated for each kind, before its number.
  t.push(['b299: Confirmed/Estimated Big Books and Confirmed/Estimated Adventures, each before its number', await page.evaluate(() => {
    const txt = [...document.querySelectorAll('#modal .uc-est')].map(x => x.textContent.replace(/\s+/g, ' ').trim());
    const before = (r, f) => !!(document.querySelector(r).compareDocumentPosition(document.querySelector(f)) & Node.DOCUMENT_POSITION_FOLLOWING);
    return txt.length === 2 && /Confirmed Big Books.*Estimated Big Books/.test(txt[0]) && /Confirmed Adventures.*Estimated Adventures/.test(txt[1])
      && before('input[name="ucEstB"]', '#ucN') && before('input[name="ucEstA"]', '#ucA'); })]);
  const ma = await page.evaluate(() => uncatMsrp('USD', 'aotm'));
  { const k0 = Math.floor((1111 - 27 * 40) / ma);
    t.push(['b306: …and the money left after them makes ' + k0 + ' estimated Adventures', await page.$eval('#ucA', i => i.value) === (k0 > 0 ? String(k0) : '')]); }
  // Big Books confirmed and typed: the Adventures are worked out from what is left.
  await page.check('input[name="ucEstB"][value="0"]'); await page.fill('#ucN', '20'); await page.waitForTimeout(100);
  const ka = Math.floor((1111 - 20 * 40) / ma);
  t.push(['b299: 20 Big Books confirmed: the money left makes ' + ka + ' Adventures, coloured, with the note',
    await page.$eval('#ucA', i => i.value) === String(ka) && await page.$eval('#ucA', i => i.classList.contains('rp-auto'))
    && (await page.textContent('#ucHow')) === 'Based on 20 Big Books, ' + ka + ' is the estimated number of Adventures sold.']);
  // The phone bug: clearing a number to type it again no longer fills it straight back in.
  await page.fill('#ucN', ''); await page.waitForTimeout(100);
  t.push(['b299: clearing the Big Books to retype leaves it empty', await page.$eval('#ucN', i => i.value) === '']);
  await page.fill('#ucN', '25'); await page.waitForTimeout(100);
  t.push(['…and the new number stays', await page.$eval('#ucN', i => i.value) === '25']);
  // Both confirmed: nothing is worked out.
  await page.check('input[name="ucEstA"][value="0"]'); await page.fill('#ucA', '1'); await page.waitForTimeout(100);
  t.push(['b299: both confirmed: no calculator', await page.$eval('#ucN', i => i.value) === '25' && (await page.textContent('#ucHow')) === '']);
  // Back to estimates, Adventures typed first: the Big Books are worked out.
  await page.evaluate(() => closeModal()); await page.click('[data-act="uncat"]'); await page.waitForTimeout(300);
  await page.selectOption('#ucCur', 'USD'); await page.fill('#ucAmt', '1111'); await page.fill('#ucA', '3'); await page.waitForTimeout(100);
  const nb = Number(await page.$eval('#ucN', i => i.value));
  t.push(['b295: 3 Adventures take their price off first (' + nb + ' Big Books left)', nb === Math.floor((1111 - 3 * ma) / 40)]);
  t.push(['b299: …with the note', (await page.textContent('#ucHow')) === 'Based on 3 Adventures, ' + nb + ' is the estimated number of Big Books Sold.']);
  for (const w of [390, 1100]) { await page.setViewportSize({ width: w, height: 900 }); await page.waitForTimeout(200);
    const s = await spill(); t.push(['no overflow in the window at ' + w + 'px' + (s.length ? ' — ' + s.join(' | ') : ''), !s.length]); }
  await page.setViewportSize({ width: 1100, height: 900 });
  await page.click('#ucSave'); await page.waitForTimeout(1500);
  const row = (m.call({ action: 'getState', season: SA }).state.sales || []).find(x => x.type === 'UNCAT');
  t.push(['saved on the server: ' + nb + ' Big Books + 3 Adventures, $1111, an estimate, nothing off a shelf', row && row.qty === nb && row.aqty === 3 && row.p1amt === 1111 && row.est === true && row.aest === true && row.bookId === '']);
  t.push(['Big Books sold goes up by ' + nb + ', AoTM by 3', await tileN('Big Books') === big0 + nb && await tileN('AoTM') === av0 + 3]);
  t.push(['b295: no Uncategorized Sales card in the totals', !(await page.evaluate(() => [...document.querySelectorAll('#totals .tcard')].some(x => /Uncategorized/.test(x.textContent))))]);
  t.push(['the sales log names it', new RegExp('Uncategorized sales · ' + nb + ' Big Books \\+ 3 Adventures \\(estimate\\)').test(await page.textContent('#log'))]);
  const rep = await page.evaluate(() => buildReport(''));
  t.push(['the WhatsApp report counts it among the Big Books and the Adventures', new RegExp('Uncategorized sales \\(estimate\\) - ' + nb).test(rep) && /Uncategorized sales \(estimate\) - 3/.test(rep)]);
  await page.setViewportSize({ width: 390, height: 900 }); await page.waitForTimeout(250);
  { const s = await spill(); t.push(['no overflow in the totals at 390px' + (s.length ? ' — ' + s.join(' | ') : ''), !s.length]); }
  await page.mouse.move(380, 890); await page.evaluate(() => { document.body.classList.remove('sn-open'); document.querySelector('#totals').scrollIntoView(); });
  await page.screenshot({ path: path.join(require('os').tmpdir(), 'tbs-b293-uncat-phone.png'), fullPage: false });
  await page.setViewportSize({ width: 1100, height: 900 });

  /* 3. Finance's path and Reimbursement Settings are checked in browser-finance.js (they need sign-in). */
  t.push(['Dollars received is no longer practice-only', await page.evaluate(() => !/PRACTICE/.test(finEstMark.toString()))]);
  await page.setViewportSize({ width: 390, height: 900 }); await page.waitForTimeout(200);
  t.push(['phone: an expense date reads MM/DD/YY', await page.evaluate(() => { const d = document.createElement('div');
    d.innerHTML = '<span class="fx-d"><span class="fx-dl">2026-10-22</span><span class="fx-ds">' + finShortDate('2026-10-22') + '</span></span>'; document.body.appendChild(d);
    const ok = getComputedStyle(d.querySelector('.fx-dl')).display === 'none' && d.querySelector('.fx-ds').textContent === '10/22/26' && getComputedStyle(d.querySelector('.fx-ds')).display !== 'none'; d.remove(); return ok; })]);
  await page.setViewportSize({ width: 1100, height: 900 });

  /* 5. Small ones. */
  t.push(['Spanish is not green and not near Russian (b409: its own colour by name)', await page.evaluate(() => {
    const sp = langColor('Spanish').c, ru = langColor('Russian').c, en = langColor('English').c;
    return sp === 'rgb(79,93,107)' && sp !== ru && sp !== en && LANG_HUES.indexOf(SPANISH_HUE) < 0; })]);
  await page.evaluate(() => { closeModal(); menuOrderModal(); }); await page.waitForTimeout(400);
  const listed = await page.evaluate(() => [...document.querySelectorAll('#moList .mo-row')].map(r => r.dataset.a));
  t.push(['Reorganize Menu lists no items that are gone (Finance To do, Edit Book Display, Record Costs)', listed.length > 5 && !listed.some(a => ['fintodo', 'bookdisplay', 'costs'].includes(a))]);

  t.push(['no page errors' + (errors.length ? ' — ' + errors.slice(0, 2).join(' | ') : ''), !errors.length]);
  let bad = 0;
  t.forEach(([n, ok]) => { console.log((ok ? 'PASS ' : 'FAIL ') + n); if (!ok) bad++; });
  console.log(bad ? bad + ' failed' : 'all ' + t.length + ' passed');
  await browser.close();
  process.exit(bad ? 1 : 0);
})().catch(e => { console.log('STOPPED ' + e.stack); process.exit(1); });
