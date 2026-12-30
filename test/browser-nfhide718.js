/* Optional, needs Playwright + Chromium: node test/browser-nfhide718.js
   b718 (Gita, practice Build Note #231, 30 Dec 2026: "please stop putting screenshot description in note fields. All across the
   app."): adding a screenshot never writes its code ([📎n_…]) into the words of the box; it shows as a chip under the box, and is
   still saved with the note (so the note opens it wherever it is shown). Build Notes, and an ordinary Notes box. iPhone, Android,
   desktop; practice and live. */
const { chromium } = (()=>{ try{ return require('playwright'); }catch(e){ return require(require('child_process').execSync('npm root -g').toString().trim()+'/playwright'); } })();
const fs = require('fs'), path = require('path'), ROOT = path.join(__dirname, '..');
require('child_process').execFileSync(process.execPath, [path.join(ROOT, 'server', 'build.cjs')], { stdio: 'ignore' });
const SIZES = [{ tag: 'iPhone', w: 390, h: 844, touch: 1, ua: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1' },
  { tag: 'Android', w: 360, h: 740, touch: 1, ua: 'Mozilla/5.0 (Linux; Android 14; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0 Mobile Safari/537.36' }, { tag: 'desktop', w: 1400, h: 900 }];
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64');
(async () => {
  const { DatabaseSync } = require('node:sqlite'), { makeServer } = await import(path.join(ROOT, 'server', 'src', 'core.js'));
  const browser = await chromium.launch(), t = [], ck = (n, ok, why) => t.push([n + (ok || why === undefined ? '' : ' ' + JSON.stringify(why)), !!ok]);
  await Promise.all(SIZES.flatMap(z => [[z, true], [z, false]]).map(async ([z, practice]) => { const T = z.tag + (practice ? ' practice: ' : ' live: ');
    const db = new DatabaseSync(':memory:'), exec = (sql, ...p) => { const st = db.prepare(sql); return /^\s*select/i.test(sql) ? st.all(...p) : (st.run(...p), []); };
    const srv = makeServer({ exec, timeZone: 'UTC', fetchImpl: async () => { throw new Error('offline'); }, googleClientId: 'c', adminEmails: 'owner@example.com', practice });
    exec('INSERT OR REPLACE INTO session (token, email, exp, made) VALUES (?, ?, ?, ?)', 'T-owner', 'owner@example.com', Date.now() + 864e5, Date.now());
    const O = async p => JSON.parse(await srv.request({ postData: { contents: JSON.stringify(Object.assign({ s: 'T-owner' }, p)) } }));
    await O({ action: 'setMyName', name: 'Gita' });
    const ctx = await browser.newContext({ viewport: { width: z.w, height: z.h }, hasTouch: !!z.touch, isMobile: !!z.touch, userAgent: z.ua, deviceScaleFactor: 1 }), page = await ctx.newPage(); const errs = []; page.on('pageerror', e => errs.push(e.message));
    await page.addInitScript(() => { localStorage.setItem('tbs_session', 'T-owner'); localStorage.setItem('practice:tbs_session', 'T-owner'); });
    await page.route('**/*', async route => { const u = route.request().url();
      if (u.startsWith('http://api.test/')) return route.fulfill({ status: 200, contentType: 'application/json', body: await srv.request({ postData: { contents: route.request().postData() || '{}' } }) });
      if (u.startsWith('http://app.test/')) { const rel = new URL(u).pathname.replace(/^\/+/, '') || 'index.html';
        if (rel === 'config.js') return route.fulfill({ status: 200, contentType: 'text/javascript', body: `window.TBS_CONFIG = { APPS_SCRIPT_URL: 'http://api.test/', PRACTICE_URL: 'http://api.test/', GOOGLE_CLIENT_ID: 'c', POLL_SECONDS: 3600, LIVE_URL: '' };` });
        const f = path.join(ROOT, rel); if (fs.existsSync(f) && fs.statSync(f).isFile()) return route.fulfill({ status: 200, body: fs.readFileSync(f), contentType: f.endsWith('.html') ? 'text/html' : f.endsWith('.js') ? 'text/javascript' : undefined }); }
      return route.fulfill({ status: 204, body: '' }); });
    await page.goto('http://app.test/index.html' + (practice ? '?practice' : '')); await page.waitForFunction(() => typeof ME !== 'undefined' && ME && STATE && STATE.events && !STATE.loading, null, { timeout: 20000 }); await page.waitForTimeout(1200);
    const shown = sel => page.evaluate(s => { const e = document.querySelector(s); return Object.getOwnPropertyDescriptor(Object.getPrototypeOf(e), 'value').get.call(e); }, sel);
    // Build Notes.
    await page.evaluate(() => buildNotesOpen()); await page.waitForSelector('#bnNew'); await page.waitForTimeout(400);
    const bn = page.locator('#bnNew'); await (z.touch ? bn.tap() : bn.click()); await page.keyboard.type("When I'm on mobile,");
    await page.locator('#bnNew').locator('xpath=..').locator('.nf-add input[type="file"]').setInputFiles({ name: 'IMG_5441.jpg', mimeType: 'image/png', buffer: PNG }).catch(async () => {
      await page.locator('.bn-body .nf-add input[type="file"]').first().setInputFiles({ name: 'IMG_5441.jpg', mimeType: 'image/png', buffer: PNG }); });
    await page.waitForFunction(() => document.querySelectorAll('.nf-chips .nf-chip').length > 0, null, { timeout: 8000 }).catch(() => {}); await page.waitForTimeout(400);
    let w = await shown('#bnNew');
    ck(T + 'Build Notes: the words show without the screenshot\u2019s code', w === "When I'm on mobile," && !/📎|n_[a-z0-9]/.test(w), w);
    ck(T + 'Build Notes: the screenshot shows as a chip under the box', await page.locator('#bnNew ~ .nf-box .nf-chip, .bn-body .nf-chip').count() >= 1);
    await page.keyboard.type(' the options don\u2019t show.'); await page.waitForTimeout(200);
    w = await shown('#bnNew'); const full = await page.evaluate(() => document.querySelector('#bnNew').value);
    ck(T + 'Build Notes: typing after it goes on the words, still no code', w === "When I'm on mobile, the options don\u2019t show." , w);
    ck(T + 'Build Notes: the code is still kept with the note', /^When I'm on mobile, the options don\u2019t show\. \[📎n_[a-z0-9]+\]$/.test(full), full);
    await page.waitForTimeout(2500);   // saved by itself
    const notes = ((await O({ action: 'buildNotes' })).result || []); const saved = notes.find(n => /options don/.test(n.text));
    ck(T + 'Build Notes: saved with its screenshot', saved && /\[📎n_[a-z0-9]+\]/.test(saved.text), notes.map(n => n.text));
    // Removing the chip removes the screenshot, the words stay.
    await page.evaluate(() => document.querySelector('.nf-chips .nf-del').click()); await page.waitForTimeout(300);
    ck(T + 'Build Notes: × on the chip takes the screenshot off, the words stay', await page.evaluate(() => document.querySelector('#bnNew').value) === "When I'm on mobile, the options don\u2019t show." && !(await page.locator('#bnNew ~ .nf-box .nf-chip').count()));
    await page.evaluate(() => closeModal()).catch(() => {}); await page.evaluate(() => document.querySelectorAll('.overlay.show').forEach(o => o.classList.remove('show'))).catch(() => {});
    // An ordinary Notes box, opened with a note that already has a screenshot.
    await page.evaluate(() => { openModal(`${mHead('Test')}<div class="m-body"><div class="field"><label>Notes</label><textarea id="tNote">Left at the gate [📎n_abcdefgh12]</textarea></div></div>`); });
    await page.waitForSelector('#tNote ~ .nf-box'); await page.waitForTimeout(300);
    ck(T + 'a Notes box opened with a saved screenshot: words only, chip under it', await shown('#tNote') === 'Left at the gate' && await page.locator('#tNote ~ .nf-box .nf-chip').count() === 1, await shown('#tNote'));
    ck(T + 'a Notes box: what is saved still has the screenshot', await page.evaluate(() => document.querySelector('#tNote').value) === 'Left at the gate [📎n_abcdefgh12]');
    ck(T + 'no page errors', !errs.length, errs);
    await ctx.close();
  }));
  await browser.close();
  t.forEach(([n, ok]) => console.log((ok ? 'PASS ' : 'FAIL ') + n));
  const bad = t.filter(x => !x[1]).length; console.log(bad ? bad + ' FAILED' : 'browser-nfhide718: all ' + t.length + ' passed'); process.exit(bad ? 1 : 0);
})();
