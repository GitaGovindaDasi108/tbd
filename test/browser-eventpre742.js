/* Optional, needs Playwright + Chromium: node test/browser-eventpre742.js   (ONLY=390 for one size, SHOT=dir for pictures, LIVE=1 for the live app)
   b742 (Gita, 1 Jan 2027): the pre-formatted choices changed for one event while it is made, pressed through on phones and desktop. */
const { chromium } = (()=>{ try{ return require('playwright'); }catch(e){ return require(require('child_process').execSync('npm root -g').toString().trim()+'/playwright'); } })();
const fs = require('fs'), path = require('path'), ROOT = path.join(__dirname, '..');
const LIVE = !!process.env.LIVE, SHOT = process.env.SHOT || '', m = require(ROOT + '/test/mini.js'); m.init(); m.ev('setXferPre_(true)'); m.ev('setFreeAdv_(true)'); m.ev('setEvPre_(true)');
global.Utilities.getUuid = () => Math.random().toString(36).slice(2, 10) + Math.random().toString(36).slice(2, 10) + '-0000-0000';
const st = m.call({ action: 'getState' }).state, SA = st.activeSeason;
const c = p => { const r = m.call(Object.assign({ season: SA, by: 'Gita' }, p)); if (!r.ok) throw new Error(p.action + ': ' + r.error); return r; };
const R = st.regions[0].regionId, WH = st.regions[0].whLoc, B = st.books.find(b => b.cat === 'big').id, AD = st.books.filter(b => b.cat === 'aotm').map(b => b.id);
const TEAM = [['uddhava@example.com', 'Uddhava Prabhu'], ['lalita@example.com', 'Lalita Sakhi Devi Dasi'], ['vidura@example.com', 'Vidura Prabhu'], ['akrura@example.com', 'Akrura Prabhu']].map(x => ({ email: x[0], name: x[1], role: 'Regional Lead' }));
c({ action: 'adjustStockBulk', location: WH, items: [B].concat(AD.slice(0, 2)).map(b => ({ bookId: b, delta: 500 })), override: true, movePrefix: 'M0' });
c({ action: 'setTransferPre', regionId: R, pre: { wh: WH, how: 'travel', carrier: 'Narada Muni', phone: '+91 9999900000', receiver: 'Uddhava Prabhu', receiverPhone: '+91 8888800000' } });
[['', 0], ['cash', 2], ['digital', 3]].forEach(([part, k]) => c({ action: 'reconOwner', location: WH, part, email: TEAM[k].email, name: TEAM[k].name, id: 'Rowner' + k }));
c({ action: 'setFreeAdv', location: WH, book: AD[0] });
const S = () => m.call({ action: 'getState', season: SA }).state, REG0 = JSON.stringify(S().regions[0].xferPre), OWN0 = JSON.stringify(S().recon.filter(r => r.location === WH));
const SIZES = [['iPhone', 390, 664], ['iPhone SE', 320, 568], ['Android', 412, 780], ['desktop', 1300, 900]].filter(s => !process.env.ONLY || String(s[1]) === process.env.ONLY);
let bad = 0; const ck = (n, ok, more) => { if (!ok) bad++; console.log((ok ? '  ok  ' : '  FAIL ') + n + (ok || more === undefined ? '' : ' ' + JSON.stringify(more).slice(0, 900))); };
(async () => {
  const browser = await chromium.launch();
  for (const [tag, width, height] of SIZES) {
    const page = await browser.newPage({ viewport: { width, height }, hasTouch: width < 900, deviceScaleFactor: SHOT ? 2 : 1 });
    const errors = []; page.on('pageerror', e => errors.push(e.message)); page.on('dialog', d => d.accept());
    await page.route('**/*', async route => {
      const url = route.request().url(), J = b => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(b) });
      if (url.includes('script.google.com')) { let q = {}; try { q = JSON.parse(route.request().postData() || '{}'); } catch (e) {}
        if (/^(notices|expOptions|expList|peopleDir|supportInfo|supportList|stockReqPeople|reconPeople|stockReqPlaces|pushKey|pushSub|permGet|setMyPref|placeMeta)$/.test(q.action)) return J({ ok: true, result: q.action === 'notices' ? { items: [], mine: [] } : q.action === 'reconPeople' ? TEAM : [] });
        return J(m.call(q)); }
      if (url.startsWith('http://app.test/')) { const rel = new URL(url).pathname.replace(/^\/+/, '') || 'index.html';
        if (rel === 'config.js') return route.fulfill({ status: 200, contentType: 'text/javascript', body: fs.readFileSync(path.join(__dirname, 'config.test.js'), 'utf8').replace('CLASSIC_ADMIN: true', 'CLASSIC_ADMIN: false, PRACTICE_URL: "https://script.google.com/macros/s/TEST/exec"') });
        const f = path.join(ROOT, rel); if (fs.existsSync(f) && fs.statSync(f).isFile()) return route.fulfill({ status: 200, body: fs.readFileSync(f), contentType: f.endsWith('.js') ? 'text/javascript' : f.endsWith('.html') ? 'text/html' : undefined });
        return route.fulfill({ status: 404, body: '' }); }
      return route.fulfill({ status: 204, body: '' }); });
    await page.goto('http://app.test/index.html' + (LIVE ? '' : '?practice')); await page.waitForTimeout(1500);
    const W = n => page.waitForTimeout(n || 350), T = tag + ': ', shot = n => SHOT ? page.screenshot({ path: `${SHOT}/${n}-${width}.png` }) : null;
    const go = async (k, id) => { await page.evaluate(([k, id]) => { closeModal(); goTo(k, id); }, [k, id]); await W(400); };
    await page.evaluate(() => { ME = { email: 'gita@example.com', name: 'Gita Govinda', prefs: {}, universal: true, grants: [], seesPeople: true, dev: true };
      CONFIG.GOOGLE_CLIENT_ID = CONFIG.GOOGLE_CLIENT_ID || 'test-client'; SESSION.set('test-session'); renderAll(); });
    const fits = async n => { await page.evaluate(() => { const t = document.querySelector('#toast'); if (t) t.className = ''; }); const r = await page.evaluate(() => { const M = document.querySelector('#modal'), b = M.querySelector('.m-foot .btn-primary'), q = b.getBoundingClientRect(), f = document.elementFromPoint(q.left + q.width / 2, q.top + q.height / 2), mb = M.querySelector('.m-body');
        const wide = [...M.querySelectorAll('*')].filter(e => { const z = e.getBoundingClientRect(); return z.width && (z.right > innerWidth + 1 || z.left < -1); }).map(e => e.className || e.tagName);
        const clip = [...M.querySelectorAll('.xp-vals *, .xp-edit *, .xp-own label, .xp-own .sx-h')].filter(e => e.scrollWidth > e.clientWidth + 1 && getComputedStyle(e).display !== 'inline').map(e => e.textContent);
        return { over: M.scrollWidth > M.clientWidth + 1 || mb.scrollWidth > mb.clientWidth + 1, wide: wide.slice(0, 4), clip, btn: q.bottom <= innerHeight + 1 && (b.disabled || f === b || b.contains(f)) }; });
      ck(T + n + ': nothing overflows, the button is in sight', !r.over && !r.wide.length && !r.clip.length && r.btn, r); };
    const vals = () => page.evaluate(() => Object.fromEntries([...document.querySelectorAll('#modal .xp-vals > div')].map(e => [e.children[0].textContent, e.children[1].textContent])));
    const put = (k, x) => phone(k, x), press = async s => { await page.evaluate(s => document.querySelector(s).scrollIntoView({ block: 'center' }), s); await page.click(s, { timeout: 4000 }); await W(); };
    const phone = async (k, x) => { await page.evaluate(([k, x]) => { const i = document.querySelector(`#modal [data-k="${k}"]`); i.value = x; i.dispatchEvent(new Event('input', { bubbles: true })); }, [k, x]); };
    await go('region', R); await page.evaluate(() => eventModal()); await W(500);
    const name = 'Juhu Ratha-yatra ' + tag; await page.fill('#evname', name);
    await fits('New event'); await page.evaluate(() => document.querySelector('.xp-ask').scrollIntoView({ block: 'start' })); await shot('1-new');
    await press('#xpEditGo'); await W(500);
    ck(T + 'Edit opens the form filled in, Yes ticked, the name kept', await page.evaluate(n => document.querySelector('#modal [data-k="carrier"]').value === 'Narada Muni' && document.querySelector('[name="xpUse"][value="yes"]').checked && document.querySelector('#evname').value === n && document.querySelector('#xpT .pp-in').value === 'Uddhava Prabhu', name));
    await fits('Form'); await page.evaluate(() => document.querySelector('#xpOwnBox').scrollIntoView({ block: 'start' })); await shot('2-form');
    await press('#xpOwnDone'); ck(T + 'Done with nothing changed marks nothing', !/this event only/.test(JSON.stringify(await vals())), await vals());
    await press('#xpEditGo'); await W(400); await put('carrier', 'Garuda Das'); await phone('phone', '+91 7777700000');
    await page.evaluate(() => document.querySelector('#xpT .pp-in').scrollIntoView({ block: 'center' })); await page.click('#xpT .pp-in'); await W(); await page.fill('#xpT .pp-in', 'lalita'); await W(300); await shot('3-search');
    await page.evaluate(() => { const r = [...document.querySelectorAll('#xpT .pp-list .pp-row')].find(x => /Lalita/.test(x.textContent)); ['mousedown', 'click'].forEach(k => r.dispatchEvent(new MouseEvent(k, { bubbles: true, cancelable: true }))); }); await W();
    await press('#faSetOn'); await page.evaluate(() => document.querySelector('#faSetBox').scrollIntoView({ block: 'center' })); await shot('4-form-end'); await fits('Form, changed');
    await press('#xpOwnDone'); let v = await vals();
    ck(T + 'the list shows the changes, marked', /^Garuda Das \(this event only\)$/.test(v.Courier) && v.Receiver === 'Uddhava Prabhu' && /^Lalita.*only\)$/.test(v['In Charge of Reconciling']) && /^None \(this/.test(v['Free Adventures']) && v.Cash === 'Vidura Prabhu', v);
    await fits('List, changed'); await page.evaluate(() => document.querySelector('.xp-ask').scrollIntoView({ block: 'start' })); await shot('5-changed');
    await press('[name="xpUse"][value="no"]'); ck(T + 'No hides Edit', await page.evaluate(() => document.querySelector('#xpEdit').hidden)); await press('[name="xpUse"][value="yes"]');
    ck(T + 'Yes brings it back', await page.evaluate(() => document.querySelector('#xpEditGo').offsetParent !== null));
    await press('#xpEditGo'); await put('receiver', 'Vidura Prabhu'); await phone('receiverPhone', '+91 6666600000');   // made with the form still open
    await page.click('#saveEv'); await W(900);
    const e = S().events.find(x => x.name === name) || {}, id = e.eventId, tm = S().recon.filter(r => r.location === id);
    ck(T + 'made with its own courier, receiver, team and free Adventures, and only those', e.pre === 'yes' && (e.xferPre || {}).carrier === 'Garuda Das' && e.xferPre.receiver === 'Vidura Prabhu' && !('wh' in e.xferPre) && !('how' in e.xferPre) && e.freeAdv === 'no' && tm.length === 1 && tm[0].answer === 'lalita@example.com', [e, tm]);
    ck(T + 'the region is as it was', JSON.stringify(S().regions[0].xferPre) === REG0 && S().regions[0].freeAdv === AD[0] && JSON.stringify(S().recon.filter(r => r.location === WH)) === OWN0);
    ck(T + 'the page is at the new event', await page.evaluate(id => CUR_LOC === id, id));
    // A transfer to it takes its own courier; the region's other events theirs.
    await page.evaluate(() => transferStockModal()); await W(600); await page.fill(`#xfBody .xf-in[data-src="${WH}"][data-book="${B}"]`, '3'); await page.click('#xfGo'); await W(700);
    let tx = await page.evaluate(() => document.querySelector('#modal').innerText); ck(T + 'Transfer goes straight to Confirm with the event’s own names', /Check and Confirm/i.test(tx) && /Garuda Das/.test(tx) && /Vidura Prabhu/.test(tx) && !/Narada/.test(tx), tx.slice(0, 500));
    await page.evaluate(() => closeModal());
    // Later, in its Pre-Settings.
    await page.evaluate(() => document.querySelector('[data-act="reconset"]').click()); await W(500); v = await vals();
    ck(T + 'its Pre-Settings show them', /^Garuda Das \(this/.test(v.Courier) && /^Lalita/.test(v['In Charge of Reconciling']) && /^None/.test(v['Free Adventures']), v); await fits('Event Pre-Settings'); await shot('6-event');
    await press('#xpEditGo'); await fits('Event, transfer details'); await shot('7-event-edit'); await put('carrier', 'Narada Muni'); await phone('phone', '+91 9999900000'); await page.click('#xpSave'); await W(700);
    v = await vals(); ck(T + 'put back to the region’s courier: following it again', v.Courier === 'Narada Muni' && !('carrier' in S().events.find(x => x.eventId === id).xferPre), [v, S().events.find(x => x.eventId === id).xferPre]);
    await press('#faSetOn'); v = await vals(); ck(T + 'free Adventures back on: the list follows at once', v['Free Adventures'] && !/None|only/.test(v['Free Adventures']), v);
    // b744: a region with nothing set, and an event that is already there.
    c({ action: 'createRegion', regionId: 'rg_z' + width, whLoc: 'wh_z' + width, name: 'Mayapur' + width, currencies: 'INR' }); c({ action: 'createEvent', eventId: 'ev_z' + width, name: 'Old Fair', regionId: 'rg_z' + width });
    await page.evaluate(() => pull()); await W(900); await go('event', 'ev_z' + width); await page.evaluate(() => document.querySelector('[data-act="reconset"]').click()); await W(500);
    ck(T + 'an event already there, nothing set in its region: Edit is offered', await page.evaluate(() => document.querySelector('#xpEditGo').offsetParent !== null)); await fits('Old event'); await shot('8-old-event');
    await press('#xpEditGo'); await put('carrier', 'Sudama Das'); await phone('phone', '+91 5555500000'); await put('receiver', 'Uddhava Prabhu'); await phone('receiverPhone', '+91 8888800000'); await page.click('#xpSave'); await W(700); v = await vals();
    ck(T + '…and saved for it alone', /^Sudama Das \(this/.test(v.Courier) && (S().events.find(x => x.eventId === 'ev_z' + width).xferPre || {}).carrier === 'Sudama Das' && !S().regions.find(x => x.regionId === 'rg_z' + width).xferPre, v); await shot('9-old-event-saved');
    await press('[name="xpUse"][value="no"]'); await W(600); const noPre = S().events.find(x => x.eventId === 'ev_z' + width).pre; await press('#xpEditGo'); await put('receiver', 'Vidura Prabhu'); await phone('receiverPhone', '+91 6666600000'); await page.click('#xpSave'); await W(700); v = await vals();
    ck(T + 'answered No, then edited: it uses its own again', noPre === 'no' && /^Vidura/.test(v.Receiver) && S().events.find(x => x.eventId === 'ev_z' + width).pre === 'yes' && await page.evaluate(() => document.querySelector('[name="xpUse"][value="yes"]').checked), [noPre, v]);
    await go('region', 'rg_z' + width); await page.evaluate(() => eventModal()); await W(500); ck(T + 'New event there: Edit too, Yes already chosen', await page.evaluate(() => document.querySelector('#xpEditGo').offsetParent !== null && document.querySelector('[name="xpUse"][value="yes"]').checked)); await fits('New event, nothing set'); await shot('10-new-none');
    await page.fill('#evname', 'Plain ' + tag); await page.click('#saveEv'); await W(900); ck(T + 'it is made without choosing anything', S().events.some(x => x.name === 'Plain ' + tag && !x.xferPre));
    ck(T + 'no page errors', !errors.length, errors); await page.close();
  }
  await browser.close(); console.log(bad ? bad + ' FAILED' : 'ALL PASS'); process.exit(bad ? 1 : 0);
})().catch(e => { console.error('STOPPED', e); process.exit(1); });
