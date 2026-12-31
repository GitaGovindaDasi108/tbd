/* Optional, needs Playwright + Chromium: node test/browser-backup736.js   (SHOT=dir keeps screenshots)
   b736: App Development > Backups in the practice space, on iPhone, Android and desktop sizes: every button shows and works,
   a copy is chosen, loaded and undone, going back asks first. Cloudflare's own rewind is a stand-in here (see backup736.js). */
const { chromium } = (()=>{ try{ return require('playwright'); }catch(e){ return require(require('child_process').execSync('npm root -g').toString().trim()+'/playwright'); } })();
const fs = require('fs'), path = require('path'), ROOT = path.join(__dirname, '..'), SHOT = process.env.SHOT || '';
require('child_process').execFileSync(process.execPath, [path.join(ROOT, 'server', 'build.cjs')], { stdio: 'ignore' });
const SIZES = [{ tag: 'iPhone', w: 390, h: 844, touch: 1, ua: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1' },
  { tag: 'Android', w: 360, h: 740, touch: 1, ua: 'Mozilla/5.0 (Linux; Android 14; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0 Mobile Safari/537.36' }, { tag: 'desktop', w: 1400, h: 900 }];
(async () => {
  const { DatabaseSync } = require('node:sqlite'), { makeServer } = await import(path.join(ROOT, 'server', 'src', 'core.js'));
  const mk = async liveApp => {
    const marks = [], g0 = { ok: false }; let fail = '';
    const pitr = { mark: async () => { if (fail) throw new Error(fail); marks.push(1); return 'bm' + marks.length; }, at: async () => 'bm0', restore: async () => 'bmU' };
    const db = new DatabaseSync(':memory:'), exec = (sql, ...p) => { const st = db.prepare(sql); return /^\s*select/i.test(sql) ? st.all(...p) : (st.run(...p), []); };
    const srv = makeServer({ exec, timeZone: 'UTC', fetchImpl: async u => { if (u !== 'https://g.test/' || !g0.ok) throw new Error('offline'); await new Promise(r => setTimeout(r, 400)); srv.bridge({ action: 'reportBackupDone', secret: 'sec', name: 'y', rows: 7480, size: 4823449, kept: 14, by: 'Gita', folder: 'https://drive.google.com/drive/folders/x' }); return { text: async () => '{"ok":true,"result":{"saved":true}}' }; }, googleClientId: 'c', adminEmails: 'owner@example.com', practice: !liveApp, pitr, reportUrl: liveApp ? 'https://g.test/' : '', reportSecret: liveApp ? 'sec' : '' });
    const as = async (who, p) => { exec('INSERT OR REPLACE INTO session (token, email, exp, made) VALUES (?, ?, ?, ?)', 'T-' + who, who + '@example.com', Date.now() + 864e5, Date.now());
      return JSON.parse(await srv.request({ postData: { contents: JSON.stringify(Object.assign({ s: 'T-' + who }, p)) } })); };
    const st = (await as('owner', { action: 'getState' })).state, SA = st.activeSeason, A = (w, p) => as(w, Object.assign({ season: SA }, p));
    const O = async (p, w) => { const r = await A(w || 'owner', p); if (!r.ok) throw new Error(p.action + ': ' + r.error); return r; };
    await O({ action: 'setMyName', name: 'Gita' });
    await O({ action: 'createRegion', regionId: 'rg_v', whLoc: 'wh_v', name: 'Vrindavan', currencies: 'INR' });
    await O({ action: 'createEvent', eventId: 'ev_y', name: 'Yamuna Fair', regionId: 'rg_v' });
    await O({ action: 'peopleAdd', email: 'lead@example.com', name: 'Lalita Lead', role: 'RL', placeId: 'rg_v' });
    return { srv, as, exec, g0, setFail: f => { fail = f; } };
  };
  const browser = await chromium.launch(), t = [], ck = (n, ok, why) => t.push([n + (ok || why === undefined ? '' : ' ' + JSON.stringify(why)), !!ok]);
  await Promise.all(SIZES.map(async z => { const X = await mk(), T = z.tag + ': ';
    const ctxFor = async (who, X0 = X) => { const X = X0;
      const ctx = await browser.newContext({ viewport: { width: z.w, height: z.h }, hasTouch: !!z.touch, isMobile: !!z.touch, userAgent: z.ua, deviceScaleFactor: 1 });
      await X.as(who, { action: 'me' });
      // The practice sign-in only, as a phone that opened the practice link has.
      await ctx.addInitScript(s => { if (!localStorage.getItem('practice:tbs_session')) localStorage.setItem('practice:tbs_session', s); if (!localStorage.getItem('tbs_session')) localStorage.setItem('tbs_session', s); }, 'T-' + who);
      await ctx.route('**/*', async route => { const u = route.request().url();
        if (u.startsWith('http://api.test/')) return route.fulfill({ status: 200, contentType: 'application/json', body: await X.srv.request({ postData: { contents: route.request().postData() || '{}' } }).then(b => { const d = X.srv.rewindTake(); if (d) { X.srv.rewindFinish(d); X.went = d; } return b; }) });
        if (u.startsWith('http://app.test/')) { const rel = new URL(u).pathname.replace(/^\/+/, '') || 'index.html';
          if (rel === 'config.js') return route.fulfill({ status: 200, contentType: 'text/javascript', body: `window.TBS_CONFIG = { APPS_SCRIPT_URL: 'http://api.test/', PRACTICE_URL: 'http://api.test/', GOOGLE_CLIENT_ID: 'c', POLL_SECONDS: 3600, LIVE_URL: '' };` });
          const f = path.join(ROOT, rel); if (fs.existsSync(f) && fs.statSync(f).isFile()) return route.fulfill({ status: 200, body: fs.readFileSync(f), contentType: f.endsWith('.html') ? 'text/html' : f.endsWith('.js') ? 'text/javascript' : undefined }); }
        return route.fulfill({ status: 204, body: '' }); });
      return ctx; };
    const settle = async p => { await p.waitForFunction(() => typeof ME !== 'undefined' && ME && STATE && STATE.events && !STATE.loading, null, { timeout: 20000 }); await p.waitForTimeout(2500);
      await p.waitForFunction(() => typeof ME !== 'undefined' && ME && STATE && !STATE.loading, null, { timeout: 20000 }); await p.waitForTimeout(500); };
    const look = p => p.evaluate(() => ({ newOn: PRACTICE_NEW, trainee: TRAINEE, show: !!document.querySelector('#yrBar:not([hidden]) #yrShow'), space: spaceName(),
      vaBar: !!document.querySelector('#viewAsBar'), ovrBtn: !!document.querySelector('#viewAsBar [data-act="vaovr"], #viewAsBar [data-act="vaovron"], #viewAsBar button[data-act^="vaovr"]'), solo: SOLO_ON }));
    const shot = async (p, n) => { if (SHOT) await p.screenshot({ path: `${SHOT}/${n}-${z.w}.png` }); };

    const gc = await ctxFor('owner'), g = await gc.newPage(); g.errs = []; g.on('pageerror', e => g.errs.push(e.message));
    await g.goto('http://app.test/index.html?practice'); await settle(g);

    const open = async () => { await g.evaluate(() => { try { closeModal(); } catch (e) {} const b = document.querySelector('#sideNav [data-act="backups"]') || document.querySelector('[data-act="backups"]'); b.click(); });
      await g.waitForFunction(() => document.querySelector('#modal .bk'), null, { timeout: 8000 }); await g.waitForTimeout(300); };
    const fit = () => g.evaluate(() => { const m = document.querySelector('#modal'), r = m.getBoundingClientRect(), body = m.querySelector('.m-body');
      const vis = [...m.querySelectorAll('.bk button, .bk label.btn, .bk a.btn, .bk input:not([hidden])')];
      return { in: r.left >= -1 && r.right <= innerWidth + 1, over: body.scrollWidth > body.clientWidth + 1,
        hidden: vis.filter(b => { b.scrollIntoView({ block: 'center' }); const q = b.getBoundingClientRect(), e = document.elementFromPoint(q.left + q.width / 2, q.top + q.height / 2); return !(q.width && q.right <= innerWidth && (e === b || b.contains(e) || b.disabled)); }).map(b => b.textContent || b.id), n: vis.length }; });
    const good = r => r.in && !r.over && !r.hidden.length;
    ck(T + 'Backups is in the menu, under App Development', await g.evaluate(() => { const b = document.querySelector('[data-act="backups"]'); return !!b && !!b.closest('[data-sec="dev"]'); }));
    await open(); let r = await fit(); ck(T + 'the window fits and every button can be pressed', good(r) && r.n >= 4, r); await shot(g, 'bk-open');
    // A wrong file, then the real copy (zipped as Drive gives it).
    await g.setInputFiles('#bkFile', { name: 'x.txt', mimeType: 'text/plain', buffer: Buffer.from('hello') }); await g.waitForTimeout(300);
    ck(T + 'a wrong file is refused in words', /not a full copy/.test(await g.textContent('#bkErr')) && await g.isDisabled('#bkLoad'));
    const live = await mk(); await live.as('owner', { action: 'peopleAdd', email: 'nw@example.com', name: 'New Person', role: 'RL', placeId: 'rg_v' });
    const ex = live.exec, copy = { kind: 'tbs-backup', v: 1, at: Date.now() - 36e5 * 5, tables: {}, props: {}, people: { person: ex('SELECT email, name, googleName, addedBy, addedAt FROM person'), grants: ex('SELECT id, email, role, placeId, addedBy, addedAt FROM grant_') }, owners: ['owner@example.com'], prefs: [] };
    ex('SELECT name, cols FROM tbl').forEach(x => { copy.tables[x.name] = { cols: JSON.parse(x.cols), rows: ex('SELECT v FROM row WHERE t = ? ORDER BY seq', x.name).map(q => JSON.parse(q.v)) }; });
    ex('SELECT k, v FROM prop').forEach(x => { copy.props[x.k] = x.v; });
    copy.tables._regions.rows.forEach(q => { const i = copy.tables._regions.cols.indexOf('name'); if (q[i] === 'Vrindavan') q[i] = 'From The Copy'; });
    await g.setInputFiles('#bkFile', { name: 'Book app copy.json.gz', mimeType: 'application/gzip', buffer: require('zlib').gzipSync(JSON.stringify(copy)) });
    await g.waitForFunction(() => !document.querySelector('#bkLoad').disabled, null, { timeout: 5000 });
    ck(T + 'the copy is read and described', /Saved .*sales, \d+ people/.test(await g.textContent('#bkHas'))); r = await fit(); ck(T + '…and still fits', good(r), r); await shot(g, 'bk-chosen');
    await g.click('#bkLoad'); await g.waitForSelector('.sure-ov'); await shot(g, 'bk-sure'); await g.click('.sure-ov [data-sure="0"]'); await g.waitForTimeout(200);
    ck(T + 'Cancel does nothing', X.exec("SELECT COUNT(*) AS n FROM person WHERE email = 'nw@example.com'")[0].n === 0);
    await g.click('#bkLoad'); await g.click('.sure-ov [data-sure="1"]'); await g.waitForFunction(() => document.querySelector('#modal .bk-row'), null, { timeout: 15000 }); await g.waitForTimeout(500);
    ck(T + 'loaded: the screen shows the copy at once, listed with Undo ' + await g.evaluate(() => JSON.stringify([STATE.regions.map(q => q.name), STATE.activeSeason, (STATE.seasons || []).length, REV])) + JSON.stringify([X.exec("SELECT v FROM row WHERE t = '_regions'").map(q => q.v.slice(0, 60)), X.exec("SELECT v FROM prop WHERE k = 'rev'")]), await g.evaluate(() => STATE.regions.some(q => q.name === 'From The Copy') && !STATE.regions.some(q => q.name === 'Vrindavan') && !!document.querySelector('[data-bkundo]')));
    ck(T + '…named', /Gita loaded the copy of/.test(await g.textContent('.bk-row'))); r = await fit(); ck(T + '…and fits', good(r), r); await shot(g, 'bk-done');
    await g.click('#bkBack'); await g.click('.sure-ov [data-sure="1"]'); await g.waitForFunction(() => document.querySelectorAll('#modal .bk-row').length === 2, null, { timeout: 15000 });
    ck(T + 'Go back sends the moment chosen (an hour ago)', X.went && Math.abs(X.went.to - (Date.now() - 36e5)) < 2 * 6e4 + 6e4, X.went && X.went.to);
    X.setFail('Not on this plan'); await open(); ck(T + 'when Cloudflare refuses, it says so and there is no button', await g.evaluate(() => /does not allow this here: Not on this plan/.test(document.querySelector('.bk').textContent) && !document.querySelector('#bkBack'))); X.setFail('');
    // The live app: the last nightly copy, nothing to load or rewind.
    const V = await mk(true), vc = await ctxFor('owner', V), v = await vc.newPage(); v.on('pageerror', e => g.errs.push('live: ' + e.message));
    await v.goto('http://app.test/index.html'); await settle(v);
    const vopen = async () => { await v.evaluate(() => { try { closeModal(); } catch (e) {} document.querySelector('[data-act="backups"]').click(); }); await v.waitForFunction(() => document.querySelector('#modal .bk'), null, { timeout: 8000 }); await v.waitForTimeout(300); return v.textContent('#modal .bk'); };
    ck(T + 'live: before the first copy it says so', /No copy has been saved yet/.test(await vopen()));
    V.srv.bridge({ action: 'reportBackupDone', secret: 'sec', name: 'x', rows: 7476, size: 4823449, kept: 14, folder: 'https://drive.google.com/drive/folders/x' });
    let w = await vopen(); ck(T + 'live: then when, how many records, how big, and the folder', /Last saved .*7,476 records, 4\.6 MB\. 14 nightly copies are kept/.test(w) && /Open the folder/.test(w) && !/Please check/.test(w), w);
    const vfit = () => v.evaluate(() => { const m = document.querySelector('#modal'), r = m.getBoundingClientRect(); return r.right <= innerWidth + 1 && [...m.querySelectorAll('.bk .btn')].every(b => { const q = b.getBoundingClientRect(), e = document.elementFromPoint(q.left + q.width / 2, q.top + q.height / 2); return q.width && q.right <= innerWidth && (e === b || b.contains(e)); }); });
    ck(T + 'live: Backup now and Open the folder show and can be pressed', await vfit()); await shot(v, 'bk-now');
    await v.click('#bkNow'); await v.waitForFunction(() => /could not be reached/.test(document.querySelector('#bkErr').textContent), null, { timeout: 8000 });
    ck(T + 'live: if Google does not answer it says so, and can be pressed again', !(await v.isDisabled('#bkNow')) && (await v.textContent('#bkNow')) === 'Backup now');
    V.g0.ok = true; await v.click('#bkNow'); ck(T + 'live: Saving… while it works', (await v.textContent('#bkNow')) === 'Saving…' && await v.isDisabled('#bkNow'));
    await v.waitForFunction(() => /by Gita: 7,480 records/.test((document.querySelector('#modal .bk') || {}).textContent || ''), null, { timeout: 8000 }); ck(T + 'live: then the new copy shows, by name', await vfit());
    ck(T + 'live: no loading, no rewind', await v.evaluate(() => !document.querySelector('#bkLoad,#bkBack'))); await shot(v, 'bk-live');
    V.exec('UPDATE prop SET v = ? WHERE k = ?', JSON.stringify(Object.assign(JSON.parse(V.srv.kv.getProp('lastBackup')), { at: Date.now() - 2 * 864e5, nightAt: Date.now() - 2 * 864e5 })), 'lastBackup'); V.srv.forget();
    w = await vopen(); ck(T + 'live: a missed night is flagged', /No nightly copy has been saved/.test(w), w); await vc.close();
    const lc = await ctxFor('lead'), lp = await lc.newPage(); await lp.goto('http://app.test/index.html?practice'); await settle(lp);
    ck(T + 'a Regional Lead has no Backups', await lp.evaluate(() => !document.querySelector('[data-act="backups"]'))); await lc.close();
    ck(T + 'no page errors ' + g.errs.join(' | '), !g.errs.length);
    await gc.close();
  }));
  await browser.close(); t.forEach(([n, ok]) => console.log((ok ? 'PASS ' : 'FAIL ') + n));
  const f = t.filter(x => !x[1]).length; console.log(f ? f + ' FAILED' : 'browser-backup736: all ' + t.length + ' passed'); process.exit(f ? 1 : 0);
})().catch(e => { console.error('STOPPED', e); process.exit(1); });
