/* Optional, needs Playwright + Chromium: node test/browser-b516.js
   b516 (Gita, 20 Dec, practice): "low memory" on the phone while adding a photo.
   1. A photo is opened already at the smaller size (createImageBitmap), the same
      size and the right way up as before, camera turn (EXIF) included.
   2. An expense, a note and an App Improvement being typed are kept on the phone when
      the page goes to the background, thrown away when it comes back by itself, and
      filled back in when the page had to load again. Live keeps none of it. */
const { chromium } = (()=>{ try{ return require('playwright'); }catch(e){
  return require(require('child_process').execSync('npm root -g').toString().trim()+'/playwright'); } })();
const fs = require('fs'), path = require('path'), os = require('os');
const ROOT = path.join(__dirname, '..');
require('child_process').execFileSync(process.execPath, [path.join(ROOT, 'server', 'build.cjs')], { stdio: 'ignore' });
const shot = n => path.join(os.tmpdir(), 'tbs-b516-' + n + '.png');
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
    if (/open\.er-api/.test(url)) return { ok: true, status: 200, text: async () => JSON.stringify({ rates: { USD: 1, INR: 80 }, time_last_update_utc: 'today' }) };
    throw new Error('offline');
  };
  const srv = makeServer({ exec, timeZone: 'UTC', fetchImpl, googleClientId: 'client-123', adminEmails: 'owner@example.com', practice: true });
  await srv.warm();
  console.log = quiet;
  const ask = async p => JSON.parse(await srv.request({ postData: { contents: JSON.stringify(p) } }));
  const owner = (await ask({ action: 'signIn', idToken: await token('owner@example.com', 'The Owner') })).result.session;
  const O = p => ask(Object.assign({ s: owner }, p));
  await O({ action: 'saveSeason', name: 'Kartika' });
  const SA = (await O({ action: 'getState' })).state.activeSeason;
  await O({ action: 'createRegion', regionId: 'rg_in', whLoc: 'wh_in', name: 'Delhi', currencies: 'INR,USD', season: SA });
  await O({ action: 'createEvent', eventId: 'ev_cp', name: 'Chowpatty Program', regionId: 'rg_in', season: SA });

  const browser = await chromium.launch();
  const t = [], errors = [];
  async function open(width, live) {
    const ctx = await browser.newContext({ viewport: { width: width || 1150, height: 900 } });
    await ctx.addInitScript(tok => { window.__TOKEN = tok; }, await token('owner@example.com', 'The Owner'));
    // The page can be sent to the background and back, as when the camera opens.
    await ctx.addInitScript(() => { window.__hide = h => { Object.defineProperty(document, 'hidden', { configurable: true, get: () => h });
      Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => h ? 'hidden' : 'visible' });
      document.dispatchEvent(new Event('visibilitychange')); }; });
    const page = await ctx.newPage();
    page.on('pageerror', e => errors.push(e.message));
    await page.route('**/*', async route => {
      const req = route.request(), url = req.url();
      if (url.startsWith(API)) {
        const body = await srv.request({ postData: { contents: req.postData() || '{}' } });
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
    page.go = async () => {
      await page.goto('http://app.test/index.html' + (live ? '?menu' : '?practice')); await page.waitForTimeout(1500);
      if (await page.$('#fakeGsi')) { await page.click('#fakeGsi'); await page.waitForTimeout(2500); }
    };
    await page.go();
    return page;
  }
  const overflow = page => page.evaluate(() => { const m = document.querySelector('#modal .modal') || document.querySelector('#modal');
    const bad = []; document.querySelectorAll('#modal *').forEach(e => { if (e.scrollWidth > e.clientWidth + 1 && getComputedStyle(e).overflowX === 'visible' && e.clientWidth) bad.push(e.className || e.tagName); });
    return { doc: document.documentElement.scrollWidth > document.documentElement.clientWidth + 1, bad: bad.slice(0, 5) }; });
  try {
    const pg = await open(1150);

    // ---- 1. The smaller photo ----
    const pics = await pg.evaluate(async () => {
      const make = async (exif) => {
        const c = document.createElement('canvas'); c.width = 4000; c.height = 3000;
        const x = c.getContext('2d'); x.fillStyle = '#00f'; x.fillRect(0, 0, 4000, 3000); x.fillStyle = '#f00'; x.fillRect(0, 0, 2000, 1500);
        let b = new Uint8Array(await (await new Promise(r => c.toBlob(r, 'image/jpeg', 0.85))).arrayBuffer());
        if (exif) {   // Orientation 6: shown turned a quarter clockwise, as a phone held upright writes it
          const app1 = [0xFF, 0xE1, 0x00, 0x22, 0x45, 0x78, 0x69, 0x66, 0, 0, 0x4D, 0x4D, 0, 0x2A, 0, 0, 0, 8, 0, 1, 0x01, 0x12, 0, 3, 0, 0, 0, 1, 0, 6, 0, 0, 0, 0, 0, 0];
          const o = new Uint8Array(b.length + app1.length); o.set(b.slice(0, 2)); o.set(app1, 2); o.set(b.slice(2), 2 + app1.length); b = o;
        }
        return new File([b], exif ? 'turned.jpg' : 'plain.jpg', { type: 'image/jpeg' });
      };
      const look = url => new Promise(res => { const i = new Image(); i.onload = () => {
        const c = document.createElement('canvas'); c.width = i.naturalWidth; c.height = i.naturalHeight; const x = c.getContext('2d'); x.drawImage(i, 0, 0);
        const px = (a, b) => { const d = x.getImageData(Math.floor(a * c.width), Math.floor(b * c.height), 1, 1).data; return d[0] > 150 && d[2] < 100 ? 'red' : d[2] > 150 && d[0] < 100 ? 'blue' : '?'; };
        res({ w: c.width, h: c.height, tl: px(.1, .1), tr: px(.9, .1), bl: px(.1, .9) }); }; i.src = url; });
      let leanUsed = 0; const cib = window.createImageBitmap;
      window.createImageBitmap = function (src, o) { if (o && o.resizeWidth) leanUsed++; return cib.apply(this, arguments); };
      const plain = await look(await expShrink(await make(false)));
      const turned = await look(await expShrink(await make(true)));
      window.createImageBitmap = cib;
      return { plain, turned, leanUsed, on: LOWMEM_ON };
    });
    t.push(['practice: the photo is opened already at the smaller size (createImageBitmap with a size)', pics.on && pics.leanUsed === 2]);
    t.push(['a 4000×3000 photo still comes out 1800×1350, red top-left', pics.plain.w === 1800 && pics.plain.h === 1350 && pics.plain.tl === 'red' && pics.plain.tr === 'blue']);
    t.push(['a photo the camera marked as turned comes out upright: 1350×1800, red top-right', pics.turned.w === 1350 && pics.turned.h === 1800 && pics.turned.tr === 'red' && pics.turned.tl === 'blue' && pics.turned.bl === 'blue']);

    // ---- 2. An expense being typed ----
    await pg.evaluate(() => expensesModal()); await pg.waitForTimeout(1200);
    await pg.fill('#xAmt', '1234567'); await pg.fill('#xDesc', 'Courier for the Delhi boxes');
    await pg.evaluate(() => { const n = document.getElementById('xNotes'); if (n) n.value = 'Paid at the counter'; });
    await pg.evaluate(() => __hide(true));
    let kept = await pg.evaluate(() => JSON.parse(localStorage.getItem('tbs_expdraft') || 'null'));
    t.push(['the moment the page goes to the background, the expense is kept on the phone', !!kept && kept.form.desc === 'Courier for the Delhi boxes' && String(kept.form.amt) === '1234567']);
    await pg.evaluate(() => __hide(false));
    t.push(['…and thrown away when the page comes back by itself', await pg.evaluate(() => localStorage.getItem('tbs_expdraft')) === null]);
    t.push(['…the form is untouched', await pg.$eval('#xDesc', i => i.value) === 'Courier for the Delhi boxes']);
    // The phone closes the page while the camera is open: it loads again.
    await pg.evaluate(() => __hide(true));
    await pg.go();
    t.push(['after the page loads again, nothing is open yet', !(await pg.$('#xDesc'))]);
    await pg.evaluate(() => expensesModal()); await pg.waitForTimeout(1200);
    t.push(['opening Expenses brings the unfinished expense back', await pg.$eval('#xDesc', i => i.value) === 'Courier for the Delhi boxes' && await pg.$eval('#xAmt', i => i.value) === '1234567']);
    t.push(['…its notes too', await pg.$eval('#xNotes', i => i.value) === 'Paid at the counter']);
    t.push(['…with a message saying so', /unfinished expense was brought back/.test(await pg.$eval('#toast', e => e.textContent))]);
    t.push(['…and only once: the kept copy is gone', await pg.evaluate(() => localStorage.getItem('tbs_expdraft')) === null]);
    await pg.evaluate(() => closeModal()); await pg.waitForTimeout(300);
    await pg.evaluate(() => expensesModal()); await pg.waitForTimeout(1200);
    t.push(['the next Expenses form starts empty', await pg.$eval('#xDesc', i => i.value) === '']);
    // Changing an expense already saved is never kept (it is safe on the server).
    await pg.evaluate(() => { EXP.form.editing = true; __hide(true); });
    t.push(['an expense being changed is not kept', await pg.evaluate(() => localStorage.getItem('tbs_expdraft')) === null]);
    await pg.evaluate(() => { __hide(false); closeModal(); });

    // ---- 3. A note anywhere, and App Improvement ----
    const noteWin = () => pg.evaluate(() => { openModal(`${mHead('Count note')}<div class="m-body"><div class="field"><label>Notes</label><textarea id="tNote" rows="3"></textarea></div></div>`); nfUpgrade(document.getElementById('modal')); });
    await noteWin(); await pg.fill('#tNote', 'Two boxes were wet');
    await pg.evaluate(() => { appImproveModal(); }); await pg.waitForTimeout(300);
    await pg.fill('#auWhat', 'Photo upload'); await pg.fill('#auHow', 'It said low memory'); 
    await pg.evaluate(() => __hide(true));
    kept = await pg.evaluate(() => JSON.parse(localStorage.getItem('tbs_nfdraft') || 'null'));
    t.push(['notes and an App Improvement being typed are kept too', !!kept && kept.items['Count note|Notes'] === 'Two boxes were wet' && kept.items['App Improvement|how'] === 'It said low memory']);
    await pg.go();
    await pg.evaluate(() => { appImproveModal(); }); await pg.waitForTimeout(300);
    t.push(['App Improvement opens again with what was typed', await pg.$eval('#auWhat', i => i.value) === 'Photo upload' && await pg.$eval('#auHow', i => i.value) === 'It said low memory'
      && await pg.$eval('#auFix', i => i.value) === '']);
    await pg.evaluate(() => document.querySelector('.sup-ov').remove());
    await noteWin();
    t.push(['the same note window opens again with the note', await pg.$eval('#tNote', i => i.value) === 'Two boxes were wet']);
    await pg.evaluate(() => closeModal());
    await pg.evaluate(() => { openModal(`${mHead('Other window')}<div class="m-body"><div class="field"><label>Notes</label><textarea id="tNote2"></textarea></div></div>`); nfUpgrade(document.getElementById('modal')); });
    t.push(['another window\'s notes are left alone', await pg.$eval('#tNote2', i => i.value) === '']);
    await pg.evaluate(() => closeModal());

    // ---- Phone: the brought-back form fits ----
    const ph = await open(390);
    await ph.evaluate(() => expensesModal()); await ph.waitForTimeout(1200);
    await ph.fill('#xAmt', '98765432.10'); await ph.fill('#xDesc', 'Printing: Adventures (English) (500 copies) and shipping to every region');
    await ph.evaluate(() => __hide(true)); await ph.go();
    await ph.evaluate(() => expensesModal()); await ph.waitForTimeout(1200);
    const ov = await overflow(ph);
    await ph.screenshot({ path: shot('phone') });
    t.push(['phone 390 px: the brought-back expense fits, nothing bleeds', await ph.$eval('#xAmt', i => i.value) === '98765432.10' && !ov.doc]);

    // ---- Live: as before ----
    const lv = await open(1150, true);
    const lvOn = await lv.evaluate(() => LOWMEM_ON);
    await lv.evaluate(() => expensesModal()); await lv.waitForTimeout(1200);
    if (await lv.$('#xDesc')) await lv.fill('#xDesc', 'Live typing');
    await lv.evaluate(() => __hide(true));
    // b520 (Gita, 21 Dec: "8 ... live"): live keeps unfinished work too.
    t.push(['b520 live: unfinished work is kept on live too', lvOn === true && await lv.evaluate(() => localStorage.getItem('tbs_expdraft') !== null)]);
  } catch (e) { errors.push('STOPPED: ' + (e && e.stack || e)); }
  await browser.close();
  let fail = 0;
  t.forEach(([n, ok]) => { if (!ok) fail++; console.log((ok ? 'ok   ' : 'FAIL ') + n); });
  errors.forEach(e => console.log('ERR  ' + e));
  console.log(fail || errors.length ? `\n${fail} failed, ${errors.length} errors` : `\nall ${t.length} passed`);
  process.exit(fail || errors.length ? 1 : 0);
})();
