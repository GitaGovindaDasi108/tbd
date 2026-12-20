/* Optional, needs Playwright + Chromium: node test/browser-b506.js   (LIVE=1 for the live app)
   b506 (Gita, 20 Dec 2026, after "Danvir Nitai Prabhu's number identified as anmol store"): one name, one number.
   Saved contacts give each number one name and each name one number (newest wins, a Profile always wins), and
   saving a name with someone else's number, or a known name with a new number, asks in plain words. */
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
  const shot = n => page.screenshot({ path: SHOT + '/b506-' + n + '-' + vp.tag + '.png' });
  const r = await page.evaluate(([A, D]) => {
    PDIR = [];
    STATE.shipments = [
      { shipId:'s1', createdAt:'2026-12-20T04:00:18Z', carrier:'', phone:'', receiver:'Anmol Store', receiverPhone:A, manifest:{} },
      { shipId:'s2', createdAt:'2026-12-20T04:54:37Z', carrier:'', phone:'', receiver:'Anmol Store', receiverPhone:D, manifest:{} }];
    STATE.holders = [{ holderId:'hd_d', regionId:STATE.regions[0].regionId, name:'Danvir Nitai Prabhu', phone:D, createdAt:'2026-12-20T07:01:39Z' }];
    const all = contactsAll().map(c=>c.name + '=' + c.phone);
    const dan = contactLike('Danvir Nitai Prabhu', D), anm = contactLike('Anmol Store', D), anmOk = contactLike('Anmol Store', A), nw = contactLike('Rupa Manjari', D);
    return { all, dan: dan && (dan.ask||'') + ':' + dan.name, anm: anm && (anm.ask||'') + ':' + anm.name, anmOk: !!anmOk, nw: nw && (nw.ask||'') + ':' + nw.name };
  }, [ANMOL, DANVIR]);
  if(ONE){
    t.push([T+'each number has one name and each name one number (' + r.all.join(' | ') + ')',
      r.all.length === 2 && r.all.includes('Danvir Nitai Prabhu=' + DANVIR) && r.all.includes('Anmol Store=' + ANMOL)]);
    t.push([T+'Danvir with his own number asks nothing (' + r.dan + ')', !r.dan]);
    t.push([T+'Anmol Store with its own number asks nothing', !r.anmOk]);
    t.push([T+'"Anmol Store" with Danvir\'s number asks about Anmol Store\'s saved number first (' + r.anm + ')', r.anm === 'phone:Anmol Store']);
    t.push([T+'a new name with Danvir\'s number asks "saved as Danvir\'s number" (' + r.nw + ')', r.nw === 'name:Danvir Nitai Prabhu']);
  } else {
    t.push([T+'live: unchanged until Gita says (' + r.all.join(' | ') + ')', r.all.length === 3]);
  }
  // b507: in practice the Keep/Use questions became "Which is the correct pairing?" (test/browser-b507.js).
  if(await page.evaluate(() => CT_PICK_ON)){ t.push([T+'questions on Save: replaced by b507 in practice (see browser-b507.js)', true]); return; }
  // In a real window: the receiver boxes of Not Arrived Yet's shape
  await page.evaluate(() => { openModal(`${mHead('Test')}<div class="m-body sp">${rcvHTML('nr')}</div><div class="m-foot"><button class="btn" id="tGo">Save</button></div>`, true); });
  await page.waitForTimeout(300);
  const fill = (n, p) => page.evaluate(([n, p]) => { const a = document.querySelector('#modal [data-k="receiver"]'), b = document.querySelector('#modal [data-k="receiverPhone"]');
    a.value = n; b.value = p; delete b.dataset.ctAuto; window.__done = false; contactCheck(document.querySelector('#modal .m-body')).then(()=>{ window.__done = true; }); }, [n, p]);
  const dlg = () => page.evaluate(() => { const o = [...document.querySelectorAll('.sure-ov')].pop(); return o ? { msg: o.querySelector('.m-body').textContent, yes: o.querySelector('[data-sure="1"]').textContent, no: o.querySelector('.m-foot [data-sure="0"]').textContent } : null; });
  const press = async which => { await page.click('.sure-ov .m-foot [data-sure="' + which + '"]'); await page.waitForTimeout(250); };
  const vals = () => page.evaluate(() => [document.querySelector('#modal [data-k="receiver"]').value, document.querySelector('#modal [data-k="receiverPhone"]').value]);
  // a) the new name with Danvir's number
  await fill('Rupa Manjari', DANVIR); await page.waitForTimeout(300);
  let d = await dlg();
  if(ONE){
    t.push([T+'new name + taken number: "' + (d && d.msg) + '" [' + (d && d.no) + '] [' + (d && d.yes) + ']', !!d && /is saved as Danvir Nitai Prabhu’s number/.test(d.msg) && d.yes === 'Use Danvir Nitai Prabhu' && d.no === 'Keep Rupa Manjari']);
    await shot('name');
    t.push([T+'that question: nothing spills (' + (await over()).join(', ') + ')', !(await over()).length]);
    await press(1); let v = await vals();
    t.push([T+'"Use Danvir Nitai Prabhu" puts his name in (' + v.join(' / ') + ')', v[0] === 'Danvir Nitai Prabhu' && v[1] === DANVIR]);
    // b) "Anmol Store" with Danvir's number: first its own number, then (kept) Danvir's name
    await fill('Anmol Store', DANVIR); await page.waitForTimeout(300);
    d = await dlg();
    t.push([T+'known name + other number: "' + (d && d.msg) + '" [' + (d && d.no) + '] [' + (d && d.yes) + ']', !!d && /Anmol Store’s saved number is/.test(d.msg) && d.yes === 'Use ' + ANMOL]);
    await shot('phone');
    t.push([T+'that question: nothing spills (' + (await over()).join(', ') + ')', !(await over()).length]);
    await press(0); d = await dlg();
    t.push([T+'kept the number: then asked whose number it is (' + (d && d.msg) + ')', !!d && /saved as Danvir Nitai Prabhu’s number/.test(d.msg)]);
    await press(1); v = await vals();
    t.push([T+'"Use Danvir Nitai Prabhu" gives one name with that number (' + v.join(' / ') + ')', v[0] === 'Danvir Nitai Prabhu' && v[1] === DANVIR]);
    await fill('Anmol Store', DANVIR); await page.waitForTimeout(300); await press(1); v = await vals();
    t.push([T+'or "Use ' + ANMOL + '" gives Anmol Store its own number (' + v.join(' / ') + ')', v[0] === 'Anmol Store' && v[1] === ANMOL && !(await dlg())]);
  } else {
    t.push([T+'live: the old "Did you mean" still asks (' + (d && d.msg) + ')', !!d && /^Did you mean/.test(d.msg)]);
    await press(0);
  }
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
  console.log(bad ? 'browser-b506: ' + bad + ' FAILED' : 'browser-b506: all ' + t.length + ' passed');
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
