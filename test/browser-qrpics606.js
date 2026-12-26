/* Optional, needs Playwright + Chromium: node test/browser-qrpics606.js
   b606 (Gita, 26 Dec, "Yes to both"): the payment QR pictures are downloaded once and kept on the phone, not sent with
   every refresh; big ones are made smaller when they are saved. */
const { chromium } = (()=>{ try{ return require('playwright'); }catch(e){
  return require(require('child_process').execSync('npm root -g').toString().trim()+'/playwright'); } })();
const fs = require('fs'), path = require('path'), os = require('os');
const ROOT = path.join(__dirname, '..');
require('child_process').execFileSync(process.execPath, [path.join(ROOT, 'server', 'build.cjs')], { stdio: 'ignore' });
const shot = n => path.join(os.tmpdir(), 'tbs-b606-' + n + '.png');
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
  const live = makeServer({ exec, timeZone: 'UTC', fetchImpl, googleClientId: 'client-123', adminEmails: 'owner@example.com', practiceSecret: 'phrase' });
  const PRAC = 'http://prac.test/', LIVEURL = 'https://live.test/';
  const pdb = new DatabaseSync(':memory:');
  const pexec = (sql, ...p) => { const st = pdb.prepare(sql); return /^\s*select/i.test(sql) ? st.all(...p) : (st.run(...p), []); };
  const toLive = async (url, init) => url === LIVEURL ? { status: 200, ok: true, text: async () => await live.request({ postData: { contents: init.body } }) } : fetchImpl(url, init);
  const prac = makeServer({ exec: pexec, timeZone: 'UTC', fetchImpl: toLive, googleClientId: 'client-123', adminEmails: 'owner@example.com',
    practice: true, liveUrl: LIVEURL, liveSecret: 'phrase' });
  await live.warm();
  console.log = quiet;
  const ask = async p => JSON.parse(await live.request({ postData: { contents: JSON.stringify(p) } }));
  const owner = (await ask({ action: 'signIn', idToken: await token('owner@example.com', 'The Owner') })).result.session;
  const O = p => ask(Object.assign({ s: owner }, p));
  await O({ action: 'saveSeason', name: 'Kartika' });
  const SA = (await O({ action: 'getState' })).state.activeSeason;
  await O({ action: 'createRegion', regionId: 'rg_in', whLoc: 'wh_in', name: 'Vrindavana', currencies: 'INR,USD', season: SA });
  await O({ action: 'createEvent', eventId: 'ev_k', name: 'Kirtan Mela', regionId: 'rg_in', season: SA });
  const img = 'data:image/svg+xml;base64,' + Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="40" height="40"><rect width="40" height="40" fill="#000"/></svg>').toString('base64');
  await O({ action: 'qrSave', season: SA, scope: 'SEASON', rows: [{ label: 'Wise', caption: 'wise@example.com', src: img }, { label: 'Zelle', caption: '', src: img }] });
  await O({ action: 'qrSave', season: SA, scope: 'rg_in', rows: [{ label: 'UPI with a rather long name for the phone', caption: '', src: img }] });
  await O({ action: 'peopleAdd', email: 'elle@example.com', name: 'Elle', role: 'EL', placeId: 'ev_k' });
  await O({ action: 'peopleAdd', email: 'sam@example.com', name: 'Sam', role: 'S', placeId: 'ev_k' });
  // From here on, people given access are asked about the spreadsheets.
  live.kv.setProp('sheetsAskFrom', String(Date.now()));
  await new Promise(r => setTimeout(r, 5));
  await O({ action: 'peopleAdd', email: 'rita@example.com', name: 'Rita', role: 'RL', placeId: 'rg_in' });
  const t = [], errors = [], asked = [], sizes = [];
  const browser = await chromium.launch();
  async function open(email, name, width, q) {
    const ctx = await browser.newContext({ viewport: { width, height: 900 } });
    await ctx.addInitScript(tok => { window.__TOKEN = tok; }, await token(email, name));
    const page = await ctx.newPage();
    page.on('pageerror', e => errors.push(email + ': ' + e.message));
    page.on('dialog', d => d.accept());
    await page.route('**/*', async route => {
      const req = route.request(), url = req.url();
      const srv = url.startsWith(PRAC) ? prac : url.startsWith(API) ? live : null;
      if (srv) {
        const body = await srv.request({ postData: { contents: req.postData() || '{}' } });
        const act = JSON.parse(req.postData() || '{}').action; if (act === 'qrPics') asked.push(1); else if (act === 'getState') sizes.push(body.length);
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
          body: `window.TBS_CONFIG = { APPS_SCRIPT_URL: '${API}', GOOGLE_CLIENT_ID: 'client-123', POLL_SECONDS: 3600, LIVE_URL: '', PRACTICE_URL: '${PRAC}' };` });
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
    && [...document.querySelectorAll('#modal .m-body, #modal .m-foot')].every(e => e.scrollWidth <= e.clientWidth + 1));
  const go = (pg, lvl, r, c) => pg.evaluate(([l, r, c]) => { CUR_LEVEL = l; CUR_REGION = r; CUR_LOC = c; renderAll(); }, [lvl, r, c]);
  /* A payment poster as people upload them: 1080 x 1350, a photo-like background, a code in the middle. */
  const maker = await (await browser.newContext()).newPage();
  const poster = seed => maker.evaluate(seed => { const c = document.createElement('canvas'); c.width = 1080; c.height = 1350; const x = c.getContext('2d');
    const d = x.createImageData(1080, 1350); let r = seed * 7919 + 1;
    for (let i = 0; i < d.data.length; i += 4) { r = (r * 1103515245 + 12345) & 0x7fffffff; const p = i / 4, k = 120 + 60 * Math.sin((p % 1080) / 200 + seed) + 50 * Math.cos(p / 1080 / 260) + ((r >> 16) % 16 ? 0 : 3);
      d.data[i] = k; d.data[i + 1] = k * 0.8; d.data[i + 2] = 200 - k / 2; d.data[i + 3] = 255; }
    x.putImageData(d, 0, 0); x.fillStyle = '#fff'; x.fillRect(240, 375, 600, 600); x.fillStyle = '#000';
    for (let a = 0; a < 25; a++) for (let b = 0; b < 25; b++) { r = (r * 1103515245 + 12345) & 0x7fffffff; if ((r >> 16) & 1) x.fillRect(290 + a * 20, 425 + b * 20, 20, 20); }
    return c.toDataURL('image/png'); }, seed);
  const stored = l => live.app.objectsOf_('_qr').filter(q => q.label === l).map(q => String(q.src));
  const pics = pg => pg.evaluate(() => [...document.querySelectorAll('#modal .qr-img, #modal .qr-thumb')].map(i => i.naturalWidth > 0 && !i.dataset.qrp && getComputedStyle(i).display !== 'none' && getComputedStyle(i).visibility === 'visible'));
  try {
    let k = 0;
    for (const w of [390, 412, 1150]) {
      const A = await poster(++k), B = await poster(++k);
      await O({ action: 'qrSave', season: SA, scope: 'rg_in', rows: [{ label: 'UPI', caption: 'pay@upi', src: A }, { label: 'Bank', caption: '', src: B }] });
      await O({ action: 'qrSave', season: SA, scope: 'SEASON', rows: [{ label: 'UPI', caption: 'pay@upi', src: A }] });
      asked.length = 0; sizes.length = 0;
      let pg = await open('owner@example.com', 'The Owner', w);
      await go(pg, 'region', 'rg_in', 'wh_in'); await pg.waitForTimeout(1500);
      t.push([w + 'px: a refresh no longer carries the pictures (largest ' + Math.max(...sizes) + ' letters, the pictures ' + (A.length + B.length) + ')', Math.max(...sizes) < 100000]);
      t.push([w + 'px: each picture is asked for once (' + asked.length + ')', asked.length === 2]);
      await pg.evaluate(async () => { await pull(); await pull(); }); await pg.waitForTimeout(1500);
      t.push([w + 'px: …and not again on later refreshes', asked.length === 2]);
      await pg.click('#invHeading .qr-btn'); await pg.waitForTimeout(400);
      for (const [n, l] of [[0, 'Bank'], [1, 'UPI']]) {
        await pg.locator('#modal .qr-one', { hasText: l }).locator('summary').click(); await pg.waitForTimeout(250);
        t.push([w + 'px: tapping ' + l + ' shows its picture, and fits', (await pg.evaluate(() => { const i = document.querySelector('#modal .qr-one[open] .qr-img'); return !!i && i.naturalWidth === 1080 && i.clientWidth > 150; })) && await fits(pg)]);
      }
      await pg.screenshot({ path: shot('codes-' + w) });
      // The phone is opened again with no signal: the pictures are already on it.
      const off = await pg.evaluate(async () => { closeModal(); QRP.mem = {}; const real = window.fetch; window.fetch = () => Promise.reject(new Error('offline')); qrModal();
        await new Promise(r => setTimeout(r, 700)); window.fetch = real; return [...document.querySelectorAll('#modal .qr-img')].map(i => !!i.src && !i.dataset.qrp); });
      t.push([w + 'px: with no signal the pictures still show', off.length === 2 && off.every(Boolean)]);
      const none = await pg.evaluate(async () => { closeModal(); QRP.mem = {}; const g = qrStore; qrStore = () => Promise.reject(new Error('none')); const real = window.fetch; window.fetch = () => Promise.reject(new Error('offline')); qrModal();
        await new Promise(r => setTimeout(r, 700)); const x = [...document.querySelectorAll('#modal .qr-wait')].map(e => e.textContent); window.fetch = real; qrStore = g; return x; });
      t.push([w + 'px: a picture this phone never had says why it is missing (' + none[0] + ')', none.length === 2 && /signal/.test(none[0])]);
      await pg.evaluate(() => { closeModal(); qrModal(); }); await pg.waitForTimeout(700);
      t.push([w + 'px: …and comes when the signal is back', (await pics(pg)).length === 2 && await pg.evaluate(() => [...document.querySelectorAll('#modal .qr-img')].every(i => i.src && !i.dataset.qrp))]);
      // Manage codes: a label changed and saved. The pictures get smaller, everywhere they are used.
      await pg.click('#modal [data-act="qredit"]'); await pg.waitForTimeout(600);
      t.push([w + 'px: Manage codes shows the small pictures, and fits', (await pics(pg)).join() === 'true,true' && await fits(pg)]);
      await pg.fill('#modal .qr-cap[data-i="1"]', 'A/C 123'); 
      await pg.click('#qrSave'); await pg.waitForTimeout(2500);
      const a2 = stored('UPI'), b2 = stored('Bank');
      t.push([w + 'px: saved smaller (' + A.length + ' to ' + a2[0].length + ')', a2.length === 2 && /^data:image\/jpeg/.test(a2[0]) && a2[0].length < A.length / 2 && b2[0].length < B.length / 2]);
      t.push([w + 'px: …and the whole season\'s copy of the same picture too, so it shows once', a2[0] === a2[1] && (await pg.evaluate(() => { closeModal(); qrModal(); return document.querySelectorAll('#modal .qr-name').length; })) === 2]);
      const n0 = asked.length; await pg.evaluate(async () => { closeModal(); await pull(); qrModal(); }); await pg.waitForTimeout(900);
      t.push([w + 'px: …the new ones show without being downloaded', asked.length === n0 && await pg.evaluate(() => [...document.querySelectorAll('#modal .qr-img')].every(i => i.src && !i.dataset.qrp))]);
      await pg.click('#modal [data-act="qredit"]'); await pg.waitForTimeout(500); await pg.click('#qrSave'); await pg.waitForTimeout(1500);
      t.push([w + 'px: saved again, the picture stays exactly as it is', stored('UPI')[0] === a2[0]]);
      for (let i = 0; i < 4; i++) await O({ action: 'undoLast', season: SA });
      t.push([w + 'px: ↶ brings the first pictures back', stored('Bank')[0] === B && stored('UPI').every(x => x === A)]);
      await pg.context().close();
      // A Seller sees them too; a page from before this build is still sent the pictures.
      pg = await open('sam@example.com', 'Sam', w); await pg.waitForFunction(() => !!STATE, null, { timeout: 15000 }).catch(async () => { await pg.screenshot({ path: shot('sam-stuck') }); }); await pg.waitForTimeout(1200);
      await pg.evaluate(() => qrModal()); await pg.waitForTimeout(700);
      t.push([w + 'px: a Seller sees the pictures', await pg.evaluate(() => { const i = [...document.querySelectorAll('#modal .qr-img')]; return i.length === 2 && i.every(x => x.src && !x.dataset.qrp); })]);
      await pg.context().close();
    }
    const old = (await O({ action: 'getState', season: SA })).state.qr;
    t.push(['a page not yet refreshed is sent the pictures as before', old.length === 3 && old.every(q => /^data:/.test(q.src))]);
    await O({ action: 'createRegion', regionId: 'rg_x', whLoc: 'wh_x', name: 'Elsewhere', currencies: 'INR', season: SA });
    const C = await poster(99); await O({ action: 'qrSave', season: SA, scope: 'rg_x', rows: [{ label: 'X', caption: '', src: C }] });
    const ref = (await O({ action: 'getState', season: SA, qp: 1 })).state.qr.find(q => q.label === 'X').src;
    const sam = (await ask({ action: 'signIn', idToken: await token('sam@example.com', 'Sam') })).result.session;
    const no = await ask({ s: sam, action: 'qrPics', season: SA, refs: [ref] }), yes = await O({ action: 'qrPics', season: SA, refs: [ref] });
    t.push(['another region\'s picture is not given to a Seller, as before', no.ok && !no.result[ref] && yes.result[ref] === C]);
    const lost = await O({ action: 'qrSave', season: SA, scope: 'rg_x', rows: [{ label: 'X', caption: '', src: 'qr:a.b.3' }] });
    t.push(['a picture no longer saved is refused in plain words (' + lost.error + ')', !lost.ok && stored('X')[0] === C]);
  } catch (e) { errors.push(String(e && e.stack || e)); } finally { await browser.close(); }
  t.forEach(([n, ok]) => console.log((ok ? 'PASS ' : 'FAIL ') + n));
  if (errors.length) console.log('PAGE ERRORS:\n' + errors.join('\n'));
  const bad = t.filter(x => !x[1]).length + errors.length;
  console.log(bad ? bad + ' problem(s).' : 'All clear.');
  process.exitCode = bad ? 1 : 0;
})().catch(e => { console.error(e); process.exit(1); });
