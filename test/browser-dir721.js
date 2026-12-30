/* Optional, needs Playwright + Chromium: node test/browser-dir721.js   (SHOT=dir keeps screenshots)
   b721 (Gita's live Build Notes, 30 Dec 2026):
   #41 "Please organize this by region. When I am in a region, please put the regional devotees at the top of the list."
   #42 "People in training mode should also be put in the list in live mode"
   #43 "People given app access are not listed here. Were is Ramlilia?"
   #44 "I need to be able to select with checkboxes multiple people to take out of training mode in the App Access prtocol"
   Live server code (not practice), signed in as an App Developer. */
const { chromium } = (()=>{ try{ return require('playwright'); }catch(e){ return require(require('child_process').execSync('npm root -g').toString().trim()+'/playwright'); } })();
const fs = require('fs'), path = require('path'), ROOT = path.join(__dirname, '..'), SHOT = process.env.SHOT || '';
require('child_process').execFileSync(process.execPath, [path.join(ROOT, 'server', 'build.cjs')], { stdio: 'ignore' });
(async () => {
  const { DatabaseSync } = require('node:sqlite'), db = new DatabaseSync(':memory:');
  const sql = (s, ...p) => { const st = db.prepare(s); return /^\s*select/i.test(s) ? st.all(...p) : (st.run(...p), []); };
  const { makeServer } = await import(path.join(ROOT, 'server', 'src', 'core.js'));
  const srv = makeServer({ exec: sql, timeZone: 'UTC', fetchImpl: async () => { throw new Error('offline'); }, googleClientId: 'c', adminEmails: 'owner@example.com' });
  sql('INSERT INTO session (token, email, exp, made) VALUES (?, ?, ?, ?)', 'owner', 'owner@example.com', Date.now() + 864e5, Date.now());
  const as = async (w, p) => srv.request({ postData: { contents: JSON.stringify(Object.assign({}, p, { s: w })) } }), t = [], ck = (n, ok) => t.push([n, !!ok]);
  const O = async p => { const r = JSON.parse(await as('owner', p)); if (!r.ok) throw new Error(p.action + ': ' + r.error); return r; };
  const st = (await O({ action: 'getState' })).state, SA = st.activeSeason;
  await O({ action: 'createRegion', season: SA, regionId: 'rg_it', whLoc: 'wh_it', name: 'Italy', currencies: 'EUR' });
  await O({ action: 'createRegion', season: SA, regionId: 'rg_es', whLoc: 'wh_es', name: 'Spain', currencies: 'EUR' });
  await O({ action: 'createEvent', season: SA, eventId: 'ev_r', name: 'Rome', regionId: 'rg_it' });
  await O({ action: 'createEvent', season: SA, eventId: 'ev_m', name: 'Madrid', regionId: 'rg_es' });
  await O({ action: 'peopleAdd', email: 'lead.it@example.com', name: 'Aditi Italy Lead', role: 'RL', placeId: 'rg_it' });
  await O({ action: 'peopleAdd', email: 'sel.es@example.com', name: 'Bhima Spain Seller', role: 'S', placeId: 'ev_m' });
  await O({ action: 'peopleAdd', email: 'trn.it@example.com', name: 'Ramlila Prabhu', role: 'EL', placeId: 'ev_r', practiceOnly: true });
  await O({ action: 'peopleAdd', email: 'trn.it@example.com', name: 'Ramlila Prabhu', role: 'IN', placeId: 'rg_it', practiceOnly: true });
  await O({ action: 'peopleAdd', email: 'trn2@example.com', name: 'Chaitanya Trainee', role: 'S', placeId: 'ev_m', practiceOnly: true });
  await O({ action: 'peopleAdd', email: 'sl@example.com', name: 'Ekadasi Season Lead', role: 'SL', placeId: SA });
  await O({ action: 'peopleAddMany', people: [{ email: 'norole@example.com', name: 'Damodara No Role', phone: '+919876543210' }] });

  // Server: the plain list is as before; more: 1 adds Training only and no-role people, marked, with their regions.
  const plain = (await O({ action: 'peopleDir' })).result, more = (await O({ action: 'peopleDir', more: 1 })).result;
  const by = n => more.find(p => p.name === n) || {};
  ck('peopleDir without more is as before: no Training only, no no-role people', !plain.some(p => /Ramlila|Chaitanya|Damodara/.test(p.name)) && plain.some(p => p.name === 'Aditi Italy Lead'));
  ck('more: Training only people are in, marked (#42) ' + JSON.stringify(by('Ramlila Prabhu')), by('Ramlila Prabhu').x === 1 && by('Chaitanya Trainee').x === 1);
  ck('more: people with no role yet are in, marked, with their number (#43)', by('Damodara No Role').x === 1 && /98765/.test(by('Damodara No Role').phone || ''));
  ck('a Season Lead is in every region of the season (Gita: "Anyone with a role in a region counts as being there.") ' + JSON.stringify(by('Ekadasi Season Lead').rg), ['rg_it', 'rg_es'].every(r => (by('Ekadasi Season Lead').rg || []).includes(r)));
  ck('more: each person carries their regions (#41)', JSON.stringify(by('Ramlila Prabhu').rg) === '["rg_it"]' && JSON.stringify(by('Bhima Spain Seller').rg) === '["rg_es"]' && !by('Aditi Italy Lead').x);

  const browser = await chromium.launch();
  const open = async z => {
    const page = await browser.newPage({ viewport: { width: z.w, height: z.h } }), errors = []; page.on('pageerror', e => errors.push(e.message));
    await page.addInitScript(() => { localStorage.setItem('tbs_session', 'owner'); });
    await page.route('**/*', async route => { const url = route.request().url();
      if (url.includes('script.google.com')) { let q = {}; try { q = JSON.parse(route.request().postData() || '{}'); } catch (e) {} return route.fulfill({ status: 200, contentType: 'application/json', body: await as('owner', q) }); }
      if (url.startsWith('http://app.test/')) { const rel = new URL(url).pathname.replace(/^\/+/, '') || 'index.html', f = path.join(ROOT, rel === 'config.js' ? 'test/config.test.js' : rel);
        if (fs.existsSync(f) && fs.statSync(f).isFile()) return route.fulfill({ status: 200, body: fs.readFileSync(f), contentType: f.endsWith('.html') ? 'text/html' : f.endsWith('.js') ? 'text/javascript' : undefined });
        return route.fulfill({ status: 404, body: '' }); }
      return route.fulfill({ status: 204, body: '' }); });
    page.on('dialog', d => d.accept());
    await page.goto('http://app.test/index.html'); await page.waitForFunction(() => typeof STATE !== 'undefined' && STATE && STATE.regions, null, { timeout: 20000 }); await page.waitForTimeout(500);
    await page.evaluate(() => { ME = { email: 'owner@example.com', name: 'Owner', prefs: {}, universal: true, grants: [] }; });   // as loadMe() would (no Google here)
    return { page, errors };
  };
  const spill = page => page.evaluate(() => [...document.querySelectorAll('#modal *, .sure-ov *')].filter(el => { const r = el.getBoundingClientRect(); return r.width && (r.right > innerWidth + 1 || r.left < -1); })
    .map(el => (el.id || el.className || el.tagName) + '').slice(0, 4));
  for (const z of [{ tag: 'iPhone', w: 390, h: 844 }, { tag: 'Android', w: 360, h: 740 }, { tag: 'desktop', w: 1280, h: 900 }]) {
    const { page, errors } = await open(z);
    // #41-#43: the Pre-Settings courier box for Italy.
    await page.evaluate(() => { goTo('region', 'rg_it'); }); await page.waitForTimeout(400);
    await page.evaluate(() => { PDIR = null; xferPreModal('rg_it'); }); await page.waitForTimeout(400);
    await page.evaluate(() => { const i = document.querySelector('#xpDev [data-k="carrier"]'); i.focus(); }); await page.waitForTimeout(900);
    const L = await page.evaluate(() => { const l = document.querySelector('#xpDev .pp-list');
      return l && !l.hidden ? [...l.children].map(e => (e.classList.contains('pl-grp') ? '# ' : '') + e.textContent.trim()) : null; });
    const ix = n => (L || []).indexOf(n);
    ck(`${z.tag}: the courier list opens with Italy's people under "Italy" (#41) ${JSON.stringify(L)}`, L && L[0] === '# Italy' && ix('Aditi Italy Lead') > 0 && ix('Ramlila Prabhu') > 0 && ix('# Everyone else') > ix('Ramlila Prabhu') && ix('Bhima Spain Seller') > ix('# Everyone else') && ix('Ekadasi Season Lead') > 0 && ix('Ekadasi Season Lead') < ix('# Everyone else'));
    ck(`${z.tag}: Training only (#42) and no-role people (#43) are offered`, ix('Chaitanya Trainee') > 0 && ix('Damodara No Role') > 0);
    if (SHOT && z.w === 390) await page.screenshot({ path: SHOT + '/dir721-list.png' });
    ck(`${z.tag}: the list fits the screen (${await spill(page)})`, !(await spill(page)).length);
    // Typing narrows, headings stay right; picking a no-role person fills their number.
    await page.evaluate(() => { const i = document.querySelector('#xpDev [data-k="carrier"]'); i.value = 'a'; i.dispatchEvent(new Event('input', { bubbles: true })); });
    await page.keyboard.type('m'); await page.waitForTimeout(200);
    const L2 = await page.evaluate(() => [...document.querySelectorAll('#xpDev .pp-list > *')].map(e => (e.classList.contains('pl-grp') ? '# ' : '') + e.textContent.trim()));
    ck(`${z.tag}: typing narrows and keeps Italy first ${JSON.stringify(L2)}`, L2[0] === '# Italy' && L2.includes('Ramlila Prabhu') && L2.includes('Damodara No Role') && !L2.includes('Bhima Spain Seller'));
    await page.evaluate(() => { const r = [...document.querySelectorAll('#xpDev .pp-row')].find(e => e.dataset.pln === 'Damodara No Role'); r.click(); }); await page.waitForTimeout(200);
    ck(`${z.tag}: choosing a no-role person fills their number`, /98765/.test(await page.evaluate(() => document.querySelector('#xpDev [data-k="phone"]').value)));
    await page.evaluate(() => closeModal());
    // #44: People, ticks.
    await page.evaluate(() => peopleModal()); await page.waitForTimeout(900);
    const cks = await page.evaluate(() => [...document.querySelectorAll('[data-pplck]')].map(c => c.dataset.pplck));
    ck(`${z.tag}: a tick beside each person with a Training only role, and only them (#44) ${JSON.stringify([...new Set(cks)])}`, new Set(cks).size === 2 && cks.every(e => /trn/.test(e)));
    ck(`${z.tag}: no "take out" button before anything is ticked`, await page.evaluate(() => document.getElementById('pplTicked').hidden));
    await page.evaluate(() => { const c = document.querySelector('[data-pplck="trn.it@example.com"]'); c.click(); }); await page.waitForTimeout(100);
    const btn = await page.evaluate(() => { const b = document.getElementById('pplTicked'); return b.hidden ? '' : b.textContent; });
    ck(`${z.tag}: ticking shows "${btn}"`, /Take the ticked person out of training/.test(btn));
    await page.evaluate(() => { const c = document.querySelector('[data-pplck="trn2@example.com"]'); c.click(); }); await page.waitForTimeout(100);
    ck(`${z.tag}: two ticked`, /Take 2 ticked people out of training/.test(await page.evaluate(() => document.getElementById('pplTicked').textContent)));
    if (SHOT && z.w === 390) await page.screenshot({ path: SHOT + '/dir721-people.png' });
    ck(`${z.tag}: People fits the screen (${await spill(page)})`, !(await spill(page)).length);
    await page.evaluate(() => document.getElementById('pplTicked').click()); await page.waitForTimeout(300);
    ck(`${z.tag}: it asks first (${await spill(page)})`, await page.evaluate(() => /Take 2 people out of training/.test(document.body.textContent)) && !(await spill(page)).length);
    if (SHOT && z.w === 390) await page.screenshot({ path: SHOT + '/dir721-ask.png' });
    await page.getByRole('button', { name: 'Take out of training', exact: true }).click(); await page.waitForTimeout(800);
    const d1 = (await O({ action: 'peopleDir' })).result;
    ck(`${z.tag}: both are real now, every role of theirs`, ['Ramlila Prabhu', 'Chaitanya Trainee'].every(n => d1.some(p => p.name === n)) && !(await page.evaluate(() => document.querySelectorAll('[data-pplck]').length)));
    const u = JSON.parse(await as('owner', { action: 'undoLast', season: SA }));
    const d2 = (await O({ action: 'peopleDir' })).result;
    ck(`${z.tag}: one ↶ puts both back in training (${(u.result || {}).text || u.error})`, u.ok && !d2.some(p => /Ramlila|Chaitanya/.test(p.name)));
    ck(`${z.tag}: no page errors ${errors.join(' | ')}`, !errors.length);
    await page.close();
  }
  await browser.close(); t.forEach(([n, ok]) => console.log((ok ? 'PASS ' : 'FAIL ') + n));
  const f = t.filter(x => !x[1]).length; console.log(f ? f + ' failed' : 'browser-dir721: all ' + t.length + ' passed'); process.exitCode = f ? 1 : 0;
})().catch(e => { console.error('STOPPED', e); process.exit(1); });
