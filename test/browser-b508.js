/* Optional, needs Playwright + Chromium: node test/browser-b508.js   (LIVE=1 for the live app)
   b508 (Gita, 20 Dec 2026 2:21 PM IST): "This phone number is already listed as being associated with NAME. Which is
   the correct pairing? Give options. the newest pairing should not always win. What does always win is whatever the
   user puts in as their phone number and name in they are in the app itself." */

const { chromium } = (()=>{ try{ return require('playwright'); }catch(e){ return require(require('child_process').execSync('npm root -g').toString().trim()+'/playwright'); } })();
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..');
const m = require(ROOT + '/test/mini.js');
m.init();
global.Utilities.getUuid = () => Math.random().toString(36).slice(2, 10) + Math.random().toString(36).slice(2, 10) + '-0000-0000';
const st = m.call({ action: 'getState' }).state, R = st.regions[0].regionId;
const SHOT = process.env.SHOT || '/tmp';
const PRACTICE = process.env.LIVE ? '' : '?practice';
const ONE = true;   // b506: live too since Gita's "Push live now" (20 Dec 2:19 PM IST), so live expects the same
// The real case, with made-up numbers: Anmol Store's own number at 9:30, then a batch saved as "Anmol Store"
// with Danvir's number at 10:24, then Danvir's sub-warehouse with his number at 12:31.
const ANMOL = '+91 90000 11168', DANVIR = '+91 92000 22233';
const steps = async ({page, vp, t, over}) => {
  const T = vp.tag + (PRACTICE ? ' practice' : ' live') + ': ';
  const shot = n => page.screenshot({ path: SHOT + '/b508-' + n + '-' + vp.tag + '.png' });
  const SAVED = { get length(){ return this.a.length; }, a: [] };
  await page.evaluate(([A, D]) => {
    // the save itself is checked by test/ctpair507.js; here only what it sends, and STATE as it puts it
    window.__saved = []; commit = (payload, fn) => { window.__saved.push({ name: payload.name, phone: payload.phone }); if(fn) fn(STATE); };
    PDIR = [{ name:'Tara Devi', phone:'+91 95555 44444', mail:'tara@example.com' }]; PDIR_AT = Date.now();
    STATE.ctPairs = [];
    STATE.shipments = [
      { shipId:'s1', createdAt:'2026-12-20T04:00:18Z', carrier:'', phone:'', receiver:'Anmol Store', receiverPhone:A, manifest:{} },
      { shipId:'s2', createdAt:'2026-12-20T04:54:37Z', carrier:'', phone:'', receiver:'Anmol Store', receiverPhone:D, manifest:{} }];
    STATE.holders = [{ holderId:'hd_d', regionId:STATE.regions[0].regionId, name:'Danvir Nitai Prabhu', phone:D, createdAt:'2026-12-20T07:01:39Z' }];
    openModal(`${mHead('Test')}<div class="m-body sp">${rcvHTML('nr')}</div><div class="m-foot"><button class="btn" id="tGo">Save</button></div>`, true);
  }, [ANMOL, DANVIR]);
  await page.waitForTimeout(300);
  const fill = (n, p) => page.evaluate(([n, p]) => { const a = document.querySelector('#modal [data-k="receiver"]'), b = document.querySelector('#modal [data-k="receiverPhone"]');
    a.value = n; b.value = p; delete b.dataset.ctAuto; window.__res = 'waiting'; contactCheck(document.querySelector('#modal .m-body')).then(r=>{ window.__res = r; }); }, [n, p]);
  const dlg = () => page.evaluate(() => { const o = [...document.querySelectorAll('.sure-ov')].pop(); return o ? { title: (o.querySelector('h3')||{}).textContent || '', note: (o.querySelector('.m-body .hint')||{}).textContent || o.querySelector('.m-body').textContent, picks: [...o.querySelectorAll('.ask-pick')].map(b=>b.textContent) } : null; });
  const pick = async i => { await page.click('.sure-ov [data-pick="' + i + '"]', { timeout: 3000 }).catch(()=>t.push([T+'(no window to answer)', false])); await page.waitForTimeout(300); };
  const vals = async () => { SAVED.a = await page.evaluate(() => window.__saved); return page.evaluate(() => [document.querySelector('#modal [data-k="receiver"]').value, document.querySelector('#modal [data-k="receiverPhone"]').value, String(window.__res)]); };
  const names = () => page.evaluate(() => contactsAll().map(c=>c.name + '=' + c.phone).sort().join(' | '));
  await fill('Rupa Manjari', DANVIR); await page.waitForTimeout(400);
  let d = await dlg();
  if(!PRACTICE){
    t.push([T+'live: still b506 (' + (d && d.note) + ')', !!d && !d.picks.length]);
    await page.evaluate(() => document.querySelectorAll('.sure-ov').forEach(o=>o.remove()));
    return;
  }
  t.push([T+'new name + taken number: "' + (d && d.title) + '" / "' + (d && d.note) + '" / ' + (d && d.picks.join(' ; ')),
    !!d && /Which is the correct pairing\?/.test(d.title) && d.note === 'This phone number (' + DANVIR + ') is already listed as being associated with Danvir Nitai Prabhu.'
    && d.picks[0] === 'Danvir Nitai Prabhu · ' + DANVIR && d.picks[1] === 'Rupa Manjari · ' + DANVIR]);
  await shot('name');
  t.push([T+'that window: nothing spills (' + (await over()).join(', ') + ')', !(await over()).length]);
  await pick(-1); let v = await vals();
  t.push([T+'Cancel goes back to the form, nothing changed (' + v.join(' / ') + ')', v[0] === 'Rupa Manjari' && v[2] === 'false' && !SAVED.length]);
  await fill('Rupa Manjari', DANVIR); await page.waitForTimeout(400); await pick(1); v = await vals();
  t.push([T+'choosing "Rupa Manjari · number" keeps it and goes on (' + v.join(' / ') + ')', v[0] === 'Rupa Manjari' && v[1] === DANVIR && v[2] === 'true']);
  t.push([T+'the choice is saved once, for everyone (' + JSON.stringify(SAVED.a) + ')', SAVED.length === 1 && SAVED.a[0].name === 'Rupa Manjari' && SAVED.a[0].phone === DANVIR]);
  let n = await names();
  t.push([T+'from now on the number is Rupa Manjari\'s, though Danvir\'s record is newer (' + n + ')', n.includes('Rupa Manjari=' + DANVIR) && !n.includes('Danvir Nitai Prabhu=' + DANVIR) && n.includes('Anmol Store=' + ANMOL)]);
  await fill('Rupa Manjari', DANVIR); await page.waitForTimeout(400);
  t.push([T+'the same pairing again asks nothing', !(await dlg()) && (await vals())[2] === 'true' && SAVED.length === 1]);
  // Known name with another number: first its number, then whose number it is
  await fill('Anmol Store', DANVIR); await page.waitForTimeout(400);
  d = await dlg();
  t.push([T+'known name + other number: "' + (d && d.note) + '" / ' + (d && d.picks.join(' ; ')),
    !!d && d.note === 'Anmol Store is already listed with the phone number ' + ANMOL + '.' && d.picks[0] === 'Anmol Store · ' + ANMOL && d.picks[1] === 'Anmol Store · ' + DANVIR]);
  await shot('phone');
  t.push([T+'that window: nothing spills (' + (await over()).join(', ') + ')', !(await over()).length]);
  await pick(1); d = await dlg();
  t.push([T+'keeping the new number asks whose number it is (' + (d && d.note) + ')', !!d && /associated with Rupa Manjari\./.test(d.note)]);
  await pick(0); v = await vals();
  t.push([T+'"Rupa Manjari · number" puts her name in (' + v.join(' / ') + ')', v[0] === 'Rupa Manjari' && v[1] === DANVIR && SAVED.length === 1]);
  await fill('Anmol Store', DANVIR); await page.waitForTimeout(400); await pick(0); v = await vals();
  t.push([T+'or "Anmol Store · its number" (' + v.join(' / ') + ', saved ' + SAVED.length + ')', v[0] === 'Anmol Store' && v[1] === ANMOL && SAVED.length === 2]);
  // Profile always wins
  await fill('Tara', '+91 95555 44444'); await page.waitForTimeout(400); v = await vals();
  t.push([T+'a Profile\'s number always wins: the app name goes in, no question (' + v.join(' / ') + ')', !(await dlg()) && v[0] === 'Tara Devi' && SAVED.length === 2]);
  await fill('Tara Devi', '+91 90000 00001'); await page.waitForTimeout(400); v = await vals();
  t.push([T+'a Profile\'s name always wins: their number goes in (' + v.join(' / ') + ')', !(await dlg()) && v[1] === '+91 95555 44444']);
  await page.evaluate(() => { document.querySelectorAll('.sure-ov').forEach(o=>o.remove()); closeModal(); });
};
(async () => {
  const browser = await chromium.launch();
  const t = [];
  for (const vp of [{ width: 1150, height: 900, tag: '1150' }, { width: 390, height: 844, tag: '390' }]) {
    const page = await browser.newPage({ viewport: { width: vp.width, height: vp.height } });
    const errors = [];
    page.on('pageerror', e => errors.push(e.message + ' @ ' + String(e.stack||'').split('\n').slice(1,3).join(' ')));
    await page.route('**/*', async route => {
      const url = route.request().url();
      if (url.includes('script.google.com')) {
        let p = {}; try { p = JSON.parse(route.request().postData() || '{}'); } catch (e) {}
        if (/^(notices|expOptions|expList|peopleDir|supportInfo|stockReqPeople|stockReqPlaces|pushKey|permGet)$/.test(p.action))
          return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ ok: true, result: p.action==='notices' ? {items:[],mine:[]} : [] }) });
        return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(m.call(p)) });
      }
      if (url.startsWith('http://app.test/')) {
        const rel = new URL(url).pathname.replace(/^\/+/, '') || 'index.html';
        if (rel === 'config.js') return route.fulfill({ status: 200, contentType: 'text/javascript',
          body: fs.readFileSync(path.join(__dirname, 'config.test.js'), 'utf8').replace('CLASSIC_ADMIN: true', 'CLASSIC_ADMIN: false, PRACTICE_URL: "https://script.google.com/macros/s/TEST/exec"') });
        const f = path.join(ROOT, rel);
        if (fs.existsSync(f) && fs.statSync(f).isFile()) return route.fulfill({ status: 200, body: fs.readFileSync(f),
          contentType: f.endsWith('.html') ? 'text/html' : f.endsWith('.js') ? 'text/javascript' : undefined });
        return route.fulfill({ status: 404, body: '' });
      }
      return route.fulfill({ status: 204, body: '' });
    });
    const over = () => page.evaluate(() => [...document.querySelectorAll('#modal, #modal *, .sure-ov .modal, .sure-ov .modal *')]
      .filter(el => { const r = el.getBoundingClientRect(); if (!r.width) return false;
        return r.right > innerWidth + 1 || r.left < -1 || (el.scrollWidth > el.clientWidth + 1 && getComputedStyle(el).overflowX !== 'auto' && getComputedStyle(el).overflowX !== 'scroll' && !/^(INPUT|SELECT|TEXTAREA)$/.test(el.tagName)); })
      .map(el => (el.id || el.tagName + '.' + String(el.className) + '[' + (el.textContent||'').slice(0,30) + ']').slice(0, 90)).slice(0, 6));
    page.on('dialog', d => d.accept());
    await page.goto('http://app.test/index.html' + PRACTICE); await page.waitForTimeout(2500);
    await page.evaluate(() => { ME = { email: 'gita@example.com', name: 'Gita Govinda', prefs: {}, universal: true, appDev: true, grants: [], seesPeople: true };
      CONFIG.GOOGLE_CLIENT_ID = CONFIG.GOOGLE_CLIENT_ID || 'test-client'; SESSION.set('test-session'); renderAll(); });
    await page.evaluate(R => goTo('region', R), R); await page.waitForTimeout(800);
    await steps({ page, vp, t, over });
    t.push([vp.tag + ': no page errors (' + errors.join(' | ') + ')', !errors.length]);
    await page.close();
  }
  await browser.close();
  let bad = 0;
  t.forEach(([n, ok]) => { if (!ok) bad++; console.log((ok ? '  ok  ' : '  FAIL ') + n); });
  console.log(bad ? 'browser-b508: ' + bad + ' FAILED' : 'browser-b508: all ' + t.length + ' passed');
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
