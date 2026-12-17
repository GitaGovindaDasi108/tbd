/* Optional, needs Playwright + Chromium: node test/browser-b457.js
   b457 (Gita, 17 Dec, practice): a seller types the cash they hand over; a
   mismatch is flagged into Reconcile and onto the To Do of whoever is in charge
   of reconciling the event (chosen per event; else the lead it was handed to);
   handed-over cash fills the Cash count in Reconcile; the lead adds their own
   cash by hand. Live keeps the old filled-in handover. */
const { chromium } = (()=>{ try{ return require('playwright'); }catch(e){
  return require(require('child_process').execSync('npm root -g').toString().trim()+'/playwright'); } })();
const fs = require('fs'), path = require('path'), os = require('os');
const ROOT = path.join(__dirname, '..');
require('child_process').execFileSync(process.execPath, [path.join(ROOT, 'server', 'build.cjs')], { stdio: 'ignore' });
const shot = n => path.join(os.tmpdir(), 'tbs-b457-' + n + '.png');
const API = 'http://api.test/';

(async () => {
  const quiet = console.log; console.log = () => {};
  const { DatabaseSync } = require('node:sqlite');
  const db = new DatabaseSync(':memory:');
  const exec = (sql, ...p) => { const st = db.prepare(sql); return /^\s*select/i.test(sql) ? st.all(...p) : (st.run(...p), []); };
  const { makeServer } = await import(path.join(ROOT, 'server', 'src', 'core.js'));
  const pair = await crypto.subtle.generateKey({ name: 'RSASSA-PKCS1-v1_5', modulusLength: 2048,
    publicExponent: new Uint8Array([1, 0, 1]), hash: 'SHA-256' }, true, ['sign', 'verify']);
  const pub = Object.assign(await crypto.subtle.exportKey('jwk', pair.publicKey), { kid: 'k1', alg: 'RS256', use: 'sig' });
  const b64 = x => Buffer.from(typeof x === 'string' ? x : JSON.stringify(x)).toString('base64url');
  async function token(email, name) {
    const head = b64({ alg: 'RS256', kid: 'k1', typ: 'JWT' });
    const body = b64({ iss: 'https://accounts.google.com', aud: 'client-123', email, name, email_verified: true,
      exp: Math.floor(Date.now() / 1000) + 3600 });
    const sig = await crypto.subtle.sign('RSASSA-PKCS1-v1_5', pair.privateKey, new TextEncoder().encode(head + '.' + body));
    return head + '.' + body + '.' + Buffer.from(sig).toString('base64url');
  }
  const fetchImpl = async url => {
    if (/oauth2\/v3\/certs/.test(url)) return { ok: true, status: 200, json: async () => ({ keys: [pub] }) };
    if (/open\.er-api/.test(url)) return { ok: true, status: 200, text: async () => JSON.stringify({ rates: { USD: 1, INR: 80, EUR: 0.9 }, time_last_update_utc: 'today' }) };
    throw new Error('offline');
  };
  const live = makeServer({ exec, timeZone: 'UTC', fetchImpl, googleClientId: 'client-123', adminEmails: 'owner@example.com' });
  await live.warm();
  console.log = quiet;
  const ask = async p => JSON.parse(await live.request({ postData: { contents: JSON.stringify(p) } }));
  const sess = async (e, n) => (await ask({ action: 'signIn', idToken: await token(e, n) })).result.session;
  const owner = await sess('owner@example.com', 'The Owner');
  const O = p => ask(Object.assign({ s: owner }, p));
  await O({ action: 'saveSeason', name: 'Kartika' });
  const SA = (await O({ action: 'getState' })).state.activeSeason;
  const S = p => O(Object.assign({ season: SA }, p));
  const t = [], errors = [];
  await S({ action: 'createRegion', regionId: 'rg_md', whLoc: 'wh_md', name: 'Madurai', currencies: 'INR,USD' });
  await S({ action: 'createEvent', eventId: 'ev_mb', name: 'Mantra Beats', regionId: 'rg_md' });
  await S({ action: 'setPrices', regionId: 'rg_md', prices: { sr_en: { INR: 2500 }, go_en: { INR: 2500 } } });
  await S({ action: 'adjustStockBulk', location: 'ev_mb', items: [{ bookId: 'sr_en', delta: 20 }, { bookId: 'go_en', delta: 20 }], override: true });
  await O({ action: 'peopleAdd', email: 'sam@example.com', name: 'Sam', role: 'S', placeId: 'ev_mb' });
  await O({ action: 'peopleAdd', email: 'ela@example.com', name: 'Ela', role: 'EL', placeId: 'ev_mb' });
  await O({ action: 'peopleAdd', email: 'rita@example.com', name: 'Rita', role: 'RL', placeId: 'rg_md' });
  const as = async (e, n) => { const s = await sess(e, n); return p => ask(Object.assign({ s, season: SA }, p)); };
  const SAM = await as('sam@example.com', 'Sam'), ELA = await as('ela@example.com', 'Ela'), RITA = await as('rita@example.com', 'Rita');
  for (const id of ['A1', 'A2']) await SAM({ action: 'sell', saleId: id, location: 'ev_mb', bookId: 'sr_en', legs: [{ type: 'Cash', cur: 'INR', amt: 2500 }], by: 'Sam' });
  await ELA({ action: 'sell', saleId: 'E1', location: 'ev_mb', bookId: 'go_en', legs: [{ type: 'Cash', cur: 'INR', amt: 2500 }], by: 'Ela' });
  const st = async () => (await S({ action: 'getState' })).state;
  const notes = async who => (((await who({ action: 'notices' })).result || {}).items || []);
  const browser = await chromium.launch();
  async function open(email, name, width, q) {
    const ctx = await browser.newContext({ viewport: { width, height: 900 } });
    await ctx.addInitScript(tok => { window.__TOKEN = tok; }, await token(email, name));
    const page = await ctx.newPage();
    page.on('pageerror', e => errors.push(email + ': ' + e.message));
    page.on('dialog', d => d.accept());
    await page.route('**/*', async route => {
      const req = route.request(), url = req.url();
      if (url.startsWith(API)) {
        const body = await live.request({ postData: { contents: req.postData() || '{}' } });
        return route.fulfill({ status: 200, contentType: 'application/json', body, headers: { 'Access-Control-Allow-Origin': '*' } });
      }
      if (/accounts\.google\.com\/gsi\/client/.test(url)) return route.fulfill({ status: 200, contentType: 'text/javascript', body: `
        window.google = { accounts: { id: { initialize(o){ window.__gsi = o; },
          renderButton(el){ el.innerHTML = '<button id="fakeGsi">Sign in with Google</button>';
            el.querySelector('button').onclick = () => window.__gsi.callback({ credential: window.__TOKEN }); },
          prompt(){} } } };` });
      if (url.startsWith('http://app.test/')) {
        const rel = new URL(url).pathname.replace(/^\/+/, '') || 'index.html';
        if (rel === 'config.js') return route.fulfill({ status: 200, contentType: 'text/javascript',
          body: `window.TBS_CONFIG = { APPS_SCRIPT_URL: '${API}', GOOGLE_CLIENT_ID: 'client-123', POLL_SECONDS: 3600, LIVE_URL: '', PRACTICE_URL: '${API}' };` });
        const f = path.join(ROOT, rel);
        if (fs.existsSync(f) && fs.statSync(f).isFile())
          return route.fulfill({ status: 200, body: fs.readFileSync(f), contentType: f.endsWith('.html') ? 'text/html' : 'text/javascript' });
        return route.fulfill({ status: 404, body: '' });
      }
      return route.fulfill({ status: 204, body: '' });
    });
    await page.goto('http://app.test/index.html' + (q || '')); await page.waitForTimeout(1500);
    await page.click('#fakeGsi'); await page.waitForTimeout(2500);
    return page;
  }
  const fits = pg => pg.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1
    && [...document.querySelectorAll('#modal .m-body, #modal .m-foot, #modal .rc-hand, #modal .rc-owner, #modal .rc-row, #reconBar')].every(e => e.scrollWidth <= e.clientWidth + 1));
  const go = (pg, lvl, r, c) => pg.evaluate(([l, r, c]) => { CUR_LEVEL = l; CUR_REGION = r; CUR_LOC = c; renderAll(); }, [lvl, r, c]);
  try {
    // ---- The seller types what they hand over ----
    for (const w of [390, 1150]) {
      const sp = await open('sam@example.com', 'Sam', w, '?practice');
      await go(sp, 'event', 'rg_md', 'ev_mb');
      await sp.evaluate(() => handoverModal()); await sp.waitForTimeout(400);
      const box = await sp.evaluate(() => [...document.querySelectorAll('#modal .ho-amt')].map(i => i.dataset.cur + '=' + i.value + '|' + i.closest('.field').textContent.replace(/\s+/g, ' ').trim()));
      t.push([w + 'px: the seller\'s box starts empty and does not say what they hold (' + box.join(' / ') + ')', box.length && box.every(b => /=\|/.test(b)) && !box.some(b => /hold/.test(b))]);
      t.push([w + 'px: the handover window fits', await fits(sp)]);
      await sp.screenshot({ path: shot('seller-' + w) });
      if (w === 390) {
        await sp.fill('#modal .ho-amt[data-cur="INR"]', '4500');
        await sp.click('#hoGo'); await sp.waitForTimeout(2500);
        const toast = await sp.evaluate(() => (document.querySelector('#toast') || {}).textContent || '');
        t.push(['the seller is told it went for sorting, and is not stopped (' + toast + ')', /does not match/.test(toast) && /Ela/.test(toast)]);
      }
      await sp.context().close();
    }
    let s1 = await st();
    const h = (s1.handovers || []).find(x => x.fromName === 'Sam');
    t.push(['the handover is saved as typed, with what the records said, flagged (' + JSON.stringify(h && [h.amounts, h.expected, h.flag]) + ')',
      h && h.amounts.INR === 4500 && h.expected && h.expected.INR === 5000 && h.flag === 'mismatch' && h.status === 'waiting']);
    let n = await notes(ELA);
    t.push(['the mismatch is on the Event Lead\'s To Do (' + (n.find(x => x.kind === 'cashflag') || {}).text + ')', n.some(x => x.kind === 'cashflag' && /Sam handed over 4500 INR, the records say 5000 INR/.test(x.text))]);
    // A matching handover is not flagged.
    const ok = await SAM({ action: 'handoverCash', id: 'Hmatch1', location: 'ev_mb', toId: 'ela@example.com', toName: 'Ela', amounts: { INR: 500 }, expected: { INR: 500 } });
    s1 = await st();
    t.push(['a matching handover is not flagged', ok.ok && (s1.handovers.find(x => x.id === 'Hmatch1') || {}).flag === '']);
    // ---- Who reconciles: chosen per event ----
    const ppl = (await ELA({ action: 'reconPeople', location: 'ev_mb' })).result || [];
    t.push(['the people who can reconcile Mantra Beats: Ela, Rita, the owner (' + ppl.map(p => p.name + ':' + p.role).join(', ') + ')', ppl[0].email === 'ela@example.com' && ppl.some(p => p.email === 'rita@example.com') && !ppl.some(p => p.email === 'sam@example.com')]);
    const bad = await ELA({ action: 'reconOwner', location: 'ev_mb', email: 'sam@example.com', name: 'Sam' });
    t.push(['a seller cannot be put in charge (' + bad.error + ')', !bad.ok]);
    const nope = await SAM({ action: 'reconOwner', location: 'ev_mb', email: 'rita@example.com', name: 'Rita' });
    t.push(['a seller cannot choose who reconciles (' + nope.error + ')', !nope.ok]);
    // ---- The lead's Reconcile screen ----
    for (const w of [390, 1150]) {
      const lp = await open('ela@example.com', 'Ela', w, '?practice');
      await go(lp, 'event', 'rg_md', 'ev_mb');
      await lp.evaluate(() => reconModal('ev_mb')); await lp.waitForTimeout(500);
      const v = await lp.evaluate(() => ({ owner: $('#modal .rc-owner').textContent.replace(/\s+/g, ' '), hands: [...document.querySelectorAll('#modal .rc-hand')].map(e => e.textContent.replace(/\s+/g, ' ').trim()),
        cash: ($('#modal .rc-pin[data-t="Cash"][data-c="INR"]') || {}).value, exp: ($('#modal .rc-pin[data-t="Cash"][data-c="INR"]') || {}).dataset.exp }));
      if (w === 390) {
        t.push([w + 'px: Reconcile lists Sam\'s handover flagged ₹500 short (' + v.hands.join(' / ') + ')', v.hands.some(x => /Sam/.test(x) && /500 short/.test(x) && /records say/.test(x))]);
        t.push([w + 'px: the handed-over cash fills the Cash count: 5,000 of 7,500 (' + v.cash + ' / ' + v.exp + ')', v.cash === '5000' && v.exp === '7500']);
        await lp.fill('#modal .rc-pin[data-t="Cash"][data-c="INR"]', ''); await lp.click('#modal #rcNote'); await lp.waitForTimeout(150);
        t.push([w + 'px: emptied, the Cash count fills itself back in', await lp.evaluate(() => $('#modal .rc-pin[data-t="Cash"][data-c="INR"]').value) === '5000']);
        await lp.click('#rcOwnOpen'); await lp.waitForTimeout(200);
        await lp.fill('#modal .rc-ownin[data-c="INR"]', '2500');
        const dl = await lp.evaluate(() => { const c = document.querySelector('#modal .cl-diff[data-pd="Cash|INR"]'); return { t: c.textContent, line: c.classList.contains('rc-dline') }; });
        t.push([w + 'px: a big Diff goes on its own line, spelled out (' + dl.t + ')', dl.line && /2,?500 short/.test(dl.t)]);
        t.push([w + 'px: adding own cash fits' + await lp.evaluate(() => [...document.querySelectorAll('#modal *')].filter(e => e.scrollWidth > e.clientWidth + 1 && e.clientWidth).slice(0, 4).map(e => ' ' + e.className + ':' + e.scrollWidth + '/' + e.clientWidth).join('')), await fits(lp)]);
        await lp.screenshot({ path: shot('own-' + w), fullPage: true });
        await lp.click('#rcOwnSave'); await lp.waitForTimeout(2500);
        const v2 = await lp.evaluate(() => ({ cash: $('#modal .rc-pin[data-t="Cash"][data-c="INR"]').value, hands: [...document.querySelectorAll('#modal .rc-hand')].map(e => e.textContent.replace(/\s+/g, ' ').trim()) }));
        t.push([w + 'px: Ela\'s own ₹2,500 is added, matched, and the Cash count is now 7,500 (' + v2.cash + ')', v2.cash === '7500' && v2.hands.some(x => /Ela/.test(x) && /own cash/.test(x) && /matched/.test(x))]);
        // Put Rita in charge.
        await lp.click('#rcOwnerChange'); await lp.waitForTimeout(1200);
        await lp.click('#rcOwnerC .pp-in'); await lp.waitForTimeout(200);
        t.push([w + 'px: the person picker is searchable and fits', await lp.evaluate(() => !!document.querySelector('#rcOwnerC .pp-list:not([hidden])') && !document.querySelector('#modal .rc-owner select')) && await fits(lp)]);
        await lp.screenshot({ path: shot('owner-pick-' + w) });
        await lp.evaluate(() => [...document.querySelectorAll('#rcOwnerC .pp-row')].find(r => /Rita/.test(r.textContent)).click()); await lp.waitForTimeout(2500);
        t.push([w + 'px: Rita is now in charge of reconciling', await lp.evaluate(() => /In charge of reconciling: Rita/.test($('#modal .rc-owner').textContent))]);
      } else {
        t.push([w + 'px: shows Rita in charge, and the flag', /Rita/.test(v.owner) && v.hands.some(x => /500 short/.test(x))]);
      }
      t.push([w + 'px: Reconcile fits', await fits(lp)]);
      await lp.screenshot({ path: shot('recon-' + w), fullPage: true });
      await lp.evaluate(async () => { closeModal(); await pull(); }); await lp.waitForTimeout(600);
      await go(lp, 'event', 'rg_md', 'ev_mb');
      const bar = await lp.evaluate(() => [...document.querySelectorAll('#reconBar .rb-issue')].map(e => e.textContent));
      t.push([w + 'px: the top of the event lists it: Cash from Sam ₹500 short (' + bar.join(' / ') + ')', bar.some(x => /Cash from Sam/.test(x) && /500 short/.test(x))]);
      t.push([w + 'px: …and fits', await fits(lp)]);
      await lp.screenshot({ path: shot('bar-' + w) });
      await lp.context().close();
    }
    n = await notes(RITA);
    const ne = await notes(ELA);
    t.push(['now the flag is on Rita\'s To Do, not Ela\'s', n.some(x => x.kind === 'cashflag') && !ne.some(x => x.kind === 'cashflag')]);
    // Rita marks it sorted.
    const rp = await open('rita@example.com', 'Rita', 390, '?practice');
    await go(rp, 'event', 'rg_md', 'ev_mb');
    await rp.evaluate(() => reconModal('ev_mb')); await rp.waitForTimeout(500);
    await rp.click('#modal [data-hsort]'); await rp.waitForTimeout(2500);
    t.push(['Rita marks it sorted: it shows sorted, still listed', await rp.evaluate(() => [...document.querySelectorAll('#modal .rc-hand')].some(e => /Sam/.test(e.textContent) && /sorted by Rita/.test(e.textContent)))]);
    await rp.context().close();
    n = await notes(RITA);
    t.push(['…and it is off her To Do', !n.some(x => x.kind === 'cashflag')]);
    // Live: unchanged (filled in, no flag).
    await SAM({ action: 'sell', saleId: 'A3', location: 'ev_mb', bookId: 'sr_en', legs: [{ type: 'Cash', cur: 'INR', amt: 2500 }], by: 'Sam' });
    const lv = await open('sam@example.com', 'Sam', 390, '');
    await go(lv, 'event', 'rg_md', 'ev_mb');
    await lv.evaluate(() => handoverModal()); await lv.waitForTimeout(400);
    const lb = await lv.evaluate(() => [...document.querySelectorAll('#modal .ho-amt')].map(i => i.value));
    t.push(['live app: the handover box is still filled in (' + lb.join(',') + ')', lb.length && lb.every(x => x !== '')]);
    await lv.context().close();
  } catch (e) { errors.push('test: ' + e.message); }
  await browser.close();
  t.push(['no page errors' + (errors.length ? ': ' + errors.join(' | ') : ''), !errors.length]);
  let badN = 0; t.forEach(([n, ok]) => { if (!ok) badN++; console.log((ok ? '  ok  ' : '  FAIL ') + n); });
  console.log('browser-b457: ' + (t.length - badN) + '/' + t.length + ' passed'); process.exit(badN ? 1 : 0);
})();
