/* Optional, needs Playwright + Chromium: node test/browser-b430.js
   b430 (practice): "Notify me on this phone" in the bell window, and nothing overflows. */
const { chromium } = (()=>{ try{ return require('playwright'); }catch(e){ return require(require('child_process').execSync('npm root -g').toString().trim()+'/playwright'); } })();
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..');
const m = require(ROOT + '/test/mini.js');
m.init();
global.Utilities.getUuid = () => Math.random().toString(36).slice(2, 10) + Math.random().toString(36).slice(2, 10) + '-0000-0000';
const st = m.call({ action: 'getState' }).state, SA = st.activeSeason;
const c = (p) => { const r = m.call(Object.assign({ season: SA, by: 'Gita' }, p)); if (!r.ok) throw new Error(p.action + ': ' + r.error); return r; };
const R = st.regions[0].regionId, WH = st.regions[0].whLoc;
const books = st.books.filter(b => !b.partnerId);
c({ action: 'createEvent', eventId: 'ev_k', name: 'Krakow Ratha-yatra Festival in the Main Market Square', regionId: R });
c({ action: 'adjustStockBulk', location: WH, items: [{ bookId: books[0].id, delta: 10 }, { bookId: books[1].id, delta: 10 }, { bookId: (books.find(b => b.cat === 'aotm') || books[2]).id, delta: 10 }], override: true });
c({ action: 'adjustStockBulk', location: 'ev_k', items: [{ bookId: books[0].id, delta: 5 }], override: true });
c({ action: 'stockRequest', id: 'qA', location: 'ev_k', toRegion: R, items: { [books[0].id]: 12, [books[1].id]: 4 }, note: 'We are running out before the big Sunday programme, please send with Madhava' });
['Ananta', 'Bhakti', 'Chaitanya'].forEach((n, i) => c({ action: 'sell', saleId: 'pp' + i, location: 'ev_k', bookId: books[0].id, pending: true, name: n + ' Dasa Brahmacari', legs: [{ type: 'Cash', cur: 'PLN', amt: 30 }], override: true }));
c({ action: 'sell', saleId: 'pre1', location: WH, bookId: books[1].id, isPreorder: true, name: 'Lalita', legs: [{ type: 'Cash', cur: 'PLN', amt: 30 }], override: true });
const WHO = { role: 'coordinator', regionId: R };
const SHOT = process.env.SHOT || '/tmp';
(async () => {
  const browser = await chromium.launch();
  const t = [];
  const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_2 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.2 Mobile/15E148 Safari/604.1';
  const posted = [];
  for (const vp of [{ width: 1150, height: 900, tag: '1150' }, { width: 390, height: 844, tag: '390' }, { width: 390, height: 844, tag: 'iPhone', ua: IPHONE }]) {
    const page = await browser.newPage(Object.assign({ viewport: { width: vp.width, height: vp.height } }, vp.ua ? { userAgent: vp.ua } : {}));
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    await page.route('**/*', async route => {
      const url = route.request().url();
      if (url.includes('script.google.com')) {
        let p = {}; try { p = JSON.parse(route.request().postData() || '{}'); } catch (e) {}
        if (p.action === 'notices') { m.ev('sheetMemoClear_()'); return route.fulfill({ status: 200, contentType: 'application/json',
          body: JSON.stringify({ ok: true, result: { items: m.ev('noticesFor_(' + JSON.stringify(WHO) + ', "RL", "")'), mail: '' } }) }); }
        if (/^push|setMyPref/.test(p.action)) posted.push(p);
        if (p.action === 'pushKey') return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ ok: true, result: { key: 'BAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA' } }) });
        if (p.action === 'pushTest') return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ ok: true, result: { status: 201 } }) });
        if (/^push(Sub|Off)$/.test(p.action)) return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ ok: true }) });
        if (p.action === 'setMyPref') return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ ok: true, result: null }) });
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
    const over = () => page.evaluate(() => [...document.querySelectorAll('#modal, #modal *, .util-bar, .util-bar *')]
      .filter(el => { const r = el.getBoundingClientRect(); if (!r.width) return false;
        return r.right > innerWidth + 1 || r.left < -1 || (el.id !== 'bellBtn' && el.scrollWidth > el.clientWidth + 1 && getComputedStyle(el).overflowX !== 'auto' && getComputedStyle(el).overflowX !== 'scroll' && !/^(INPUT|SELECT|TEXTAREA)$/.test(el.tagName)); })
      .map(el => (el.id || el.tagName + '.' + String(el.className)).slice(0, 40)).slice(0, 6));
    await page.goto('http://app.test/index.html?practice'); await page.waitForTimeout(2500);
    // A pretend push service: Chromium without a phone maker's service cannot subscribe for real.
    await page.evaluate(() => {
      let sub = null;
      const pm = { getSubscription: async () => sub,
        subscribe: async o => (sub = { endpoint: 'https://push.example/x', options: { applicationServerKey: o.applicationServerKey.buffer },
          toJSON: () => ({ endpoint: 'https://push.example/x', keys: { p256dh: 'p', auth: 'a' } }), unsubscribe: async () => { sub = null; return true; } }) };
      const reg = { pushManager: pm };
      if (!/iPhone/.test(navigator.userAgent)) {
        Object.defineProperty(navigator, 'serviceWorker', { configurable: true, value: { getRegistration: async () => reg, register: async () => reg, ready: Promise.resolve(reg) } });
        window.PushManager = window.PushManager || function () {};
        window.Notification = { permission: 'default', requestPermission: async () => 'granted' };
      }
      ME = { email: 'rocco@example.com', name: 'Rocco', prefs: {}, universal: false, grants: [] };
      CONFIG.GOOGLE_CLIENT_ID = CONFIG.GOOGLE_CLIENT_ID || 'test-client'; SESSION.set('test-session'); notesPull(true); });
    await page.waitForTimeout(800);
    await page.click('#bellBtn'); await page.waitForTimeout(700);
    const txt = await page.textContent('#ntBody');
    // b460 (Gita 17 Dec): "Move notification settings to profile": the bell points there.
    t.push([vp.tag + ': the bell points to the Profile for notification settings', await page.evaluate(() => !!document.querySelector('#ntBody [data-act="whoami"]'))]);
    // b432: a request is one line, opening to its books one per line.
    const req = await page.evaluate(() => { const d = document.querySelector('.nt-req'); if (!d) return null;
      const one = d.querySelector('summary .nt-text').textContent; d.open = true;
      return { one, lines: [...d.querySelectorAll('.nt-li')].map(x => x.textContent) }; });
    t.push([vp.tag + ': a request is one line (' + (req && req.one) + ')', req && /^New Gita has requested 16 Books from you\.$/.test(req.one.trim())]);
    t.push([vp.tag + ': opened, its books are one per line (' + (req && req.lines.join(' / ')) + ')', req && req.lines.filter(l => / × \d+$/.test(l)).length === 2]);
    t.push([vp.tag + ': opened request does not overflow (' + await over() + ')', !(await over()).length]);
    await page.screenshot({ path: SHOT + '/tbs-b432-request-' + vp.tag + '.png', fullPage: false });
    await page.evaluate(() => youModal()); await page.waitForTimeout(800);
    const ptxt = await page.textContent('#nfBox');
    t.push([vp.tag + ': the Profile has "Notify me on this phone"', /Notify me on this phone/.test(ptxt)]);
    if (vp.tag === 'iPhone') {
      t.push([vp.tag + ': outside the Home Screen it says to add the app there first', /add the app to your Home Screen/.test(ptxt) && !(await page.$('input[name="ntPush"]'))]);
    } else {
      const radios = await page.$$eval('input[name="ntPush"]', is => is.map(i => i.value + (i.checked ? '*' : '') + (i.disabled ? '-' : '')));
      t.push([vp.tag + ': Off / Requests only / Requests and To Do, Off chosen (' + radios + ')', radios.join() === '*,req,all']);
      if (vp.tag === '390') {
        posted.length = 0;
        await page.click('input[name="ntPush"][value="req"]'); await page.waitForTimeout(800);
        const acts = posted.map(p => p.action + (p.key ? ':' + p.key + '=' + p.value : ''));
        t.push([vp.tag + ': Requests only asks for the key, keeps this phone, saves the choice (' + acts + ')', acts.join() === 'pushKey,pushSub,setMyPref:push=req']);
        const now = await page.$$eval('input[name="ntPush"]', is => is.filter(i => i.checked).map(i => i.value).join());
        t.push([vp.tag + ': it then shows Requests only', now === 'req']);
        posted.length = 0;
        await page.click('#ntPushTest'); await page.waitForTimeout(800);
        t.push([vp.tag + ': Send a test to this phone asks the server (' + posted.map(p => p.action) + ')', posted.map(p => p.action).join() === 'pushTest']);
        await page.evaluate(() => { const s = document.querySelector('.nt-push'); if (s) s.scrollIntoView(); });
        t.push([vp.tag + ': with the test button, nothing overflows (' + await over() + ')', !(await over()).length]);
        await page.screenshot({ path: SHOT + '/tbs-b432-push-on-' + vp.tag + '.png', fullPage: false });
        posted.length = 0;
        await page.click('input[name="ntPush"][value=""]'); await page.waitForTimeout(800);
        t.push([vp.tag + ': Off forgets this phone only (' + posted.map(p => p.action) + ')', posted.map(p => p.action).join() === 'pushOff']);
      }
    }
    await page.evaluate(() => { const s = document.querySelector('.nt-push'); if (s) s.scrollIntoView(); });
    t.push([vp.tag + ': nothing in the window overflows (' + await over() + ')', !(await over()).length]);
    await page.screenshot({ path: SHOT + '/tbs-b430-bell-' + vp.tag + '.png', fullPage: false });
    // A tap on a notification opens the app at #bell: the bell opens.
    await page.evaluate(() => closeModal());
    await page.evaluate(() => { location.hash = 'bell'; }); await page.waitForTimeout(500);
    t.push([vp.tag + ': opening the app at #bell opens the bell', await page.evaluate(() => bellOpen() && location.hash === '')]);
    t.push([vp.tag + ': no page errors (' + errors.slice(0, 2) + ')', !errors.length]);
    await page.close();
  }
  await browser.close();
  let fails = 0;
  t.forEach(([name, ok]) => { if (!ok) fails++; console.log((ok ? '  ✓ ' : '  ✗ ') + name); });
  console.log(fails ? fails + ' FAILED' : 'browser-b430: all ' + t.length + ' passed');
  process.exit(fails ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
