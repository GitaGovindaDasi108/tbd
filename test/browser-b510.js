/* Optional, needs Playwright + Chromium: node test/browser-b510.js
   b510 (Gita, 20 Dec 2026): My To Dos fit the To Do panel's look; App Development › 📇 Saved Contacts (see, edit,
   remove a typed-in contact); two registries (delegating = the app's people only; couriers, receivers, sub-warehouse
   keepers = the app's people and the typed-in devotees); 🎓 Training as its own App Development item, no toggle. */

const { chromium } = (()=>{ try{ return require('playwright'); }catch(e){ return require(require('child_process').execSync('npm root -g').toString().trim()+'/playwright'); } })();
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..');
const m = require(ROOT + '/test/mini.js');
m.init();
global.Utilities.getUuid = () => Math.random().toString(36).slice(2, 10) + Math.random().toString(36).slice(2, 10) + '-0000-0000';
const st = m.call({ action: 'getState' }).state, SA = st.activeSeason;
const c = (p) => { const r = m.call(Object.assign({ season: SA, by: 'Gita' }, p)); if (!r.ok) throw new Error(p.action + ': ' + r.error); return r; };
const R = st.regions[0].regionId;
const books = st.books.filter(b => !b.partnerId);
c({ action: 'createRegion', regionId: 'rg_it', whLoc: 'wh_it', name: 'Italy', currencies: 'EUR,USD' });
c({ action: 'adjustStockBulk', location: 'wh_it', items: [{ bookId: books[0].id, delta: 6 }], override: true });
c({ action: 'sendShipment', fromRegion: 'rg_it', toRegion: R, fromLoc: 'wh_it', shipId: 'sh_t1', mode: 'devotee', items: [{ bookId: books[0].id, qty: 1, fromLoc: 'wh_it' }],
  carrier: 'Madhava Prabhu', phone: '+91 98111 22233', receiver: 'Anmol Store', receiverPhone: '+91 90000 11168' });
c({ action: 'sendShipment', fromRegion: 'rg_it', toRegion: R, fromLoc: 'wh_it', shipId: 'sh_t2', mode: 'devotee', items: [{ bookId: books[0].id, qty: 1, fromLoc: 'wh_it' }],
  carrier: 'Madhava Prabhu', phone: '+91 98111 22233', receiver: 'Tara Devi', receiverPhone: '+91 95555 44444' });
c({ action: 'saveHolder', regionId: R, newHolderId: 'hd_t1aa', name: 'Radha Chandra Dasa Brahmacari of the Vrindavana Tulasi Garden', phone: '+91 97777 12345' });
const DIR = [{ email: 'tara@example.com', name: 'Tara Devi', phone: '+91 95555 44444', mail: 'tara@example.com' },
  { email: 'rocco@example.com', name: 'Rocco', phone: '+48 600 111 222', mail: 'rocco@example.com' }];
const SHOT = process.env.SHOT || '/tmp';

(async () => {
  const browser = await chromium.launch();
  const t = [];
  for (const vp of [{ width: 1150, height: 900, tag: '1150' }, { width: 390, height: 844, tag: '390' }]) {
    const T = vp.tag + ': ';
    const page = await browser.newPage({ viewport: { width: vp.width, height: vp.height } });
    const errors = [];
    page.on('pageerror', e => errors.push(e.message + ' @ ' + String(e.stack||'').split('\n').slice(1,3).join(' ')));
    await page.route('**/*', async route => {
      const url = route.request().url();
      if (url.includes('script.google.com')) {
        let p = {}; try { p = JSON.parse(route.request().postData() || '{}'); } catch (e) {}
        if (p.action === 'peopleDir') return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ ok: true, result: DIR }) });
        if (/^(notices|expOptions|expList|supportInfo|stockReqPeople|stockReqPlaces|pushKey|permGet)$/.test(p.action))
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
    const over = () => page.evaluate(() => [...document.querySelectorAll('#modal, #modal *, #todoPanel, #todoPanel *, #practiceBar, #practiceBar *')]
      .filter(el => { const r = el.getBoundingClientRect(); if (!r.width) return false;
        return r.right > innerWidth + 1 || r.left < -1 || (el.scrollWidth > el.clientWidth + 1 && !/auto|scroll|hidden/.test(getComputedStyle(el).overflowX) && !/^(INPUT|SELECT|TEXTAREA)$/.test(el.tagName)); })
      .map(el => (el.id || el.tagName + '.' + String(el.className) + '[' + (el.textContent||'').slice(0,30) + ']').slice(0, 90)).slice(0, 6));
    page.on('dialog', d => d.accept());
    const boot = async q => {
      await page.goto('http://app.test/index.html' + q); await page.waitForTimeout(2500);
      await page.evaluate(() => { ME = { email: 'gita@example.com', name: 'Gita Govinda', prefs: { myTodo: [{ id: 'td1', subj: 'Fix the Croatia prices before the Sunday programme', desc: 'Sri Radha should be €30.\nCheck with Rita first.' }] },
        universal: true, appDev: true, grants: [], seesPeople: true };
        CONFIG.GOOGLE_CLIENT_ID = CONFIG.GOOGLE_CLIENT_ID || 'test-client'; SESSION.set('test-session'); renderAll(); });
      await page.evaluate(R => goTo('region', R), R); await page.waitForTimeout(800);
    };
    await boot('?practice');

    // 1. My To Dos look like the rows around them
    await page.evaluate(() => { MYTODO_OPEN.add('td1'); renderBottom(); $('#todoPanel').scrollIntoView(); });
    await page.waitForTimeout(300);
    const css = await page.evaluate(() => { const g = (sel, ...k) => { const e = document.querySelector(sel); if(!e) return null; const s = getComputedStyle(e); return k.map(x=>s[x]).join(' '); };
      return { subj: g('#mineList .mt-subj', 'fontFamily', 'fontSize', 'fontWeight'), desc: g('#mineList .mt-desc', 'fontSize'), add: g('#todoAdd', 'fontFamily'), h2: g('#todoPanel h2', 'fontFamily') }; });
    t.push([T + 'own To Do subject in Inter 13px bold like the other rows (' + css.subj + ')', /Inter/.test(css.subj) && / 13px 700$/.test(css.subj)]);
    t.push([T + 'its description 12.5px like a row note (' + css.desc + ')', css.desc === '12.5px']);
    t.push([T + '＋ To Do in Inter, not the heading serif (' + css.add + ' / heading ' + css.h2 + ')', /^"?Inter/.test(css.add)]);
    await page.screenshot({ path: SHOT + '/b510-todo-' + vp.tag + '.png' });
    t.push([T + 'To Do panel: nothing spills (' + (await over()).join(', ') + ')', !(await over()).length]);

    // 4. No toggle; Training is its own App Development item
    const bar = await page.evaluate(() => ({ seg: !!document.querySelector('#practiceBar [data-act="dev-training"], #practiceBar [data-act="dev-practice"]'), text: ($('#practiceBar')||{}).textContent || '' }));
    t.push([T + 'practice banner has no Practice | Training toggle', !bar.seg && /Practice space/.test(bar.text)]);
    const menu = await page.evaluate(() => { const g = document.querySelector('#sideNav [data-sec="dev"]'); return g ? [...g.querySelectorAll('.sn-item')].map(b=>b.dataset.act + '=' + b.textContent.trim()) : []; });
    t.push([T + 'App Development lists 🎓 Training and 📇 Saved Contacts (' + menu.join(', ') + ')', menu.includes('dev-training=🎓Training') && menu.includes('ctadmin=📇Saved Contacts') && menu.includes('spacehere=🧪Practice')]);

    // 3. Two registries
    await page.evaluate(() => peopleDirLoad()); await page.waitForTimeout(300);
    const reg = await page.evaluate(() => ({ pp: plSource('ppList'), ct: plSource('ctList') }));
    t.push([T + 'delegating offers only the app\'s people (' + reg.pp.join(', ') + ')', reg.pp.join('|') === 'Rocco|Tara Devi']);
    t.push([T + 'couriers and receivers offer the app\'s people and typed-in devotees (' + reg.ct.join(', ') + ')',
      ['Anmol Store', 'Madhava Prabhu', 'Rocco', 'Tara Devi'].every(n => reg.ct.includes(n)) && reg.ct.some(n=>/^Radha Chandra/.test(n))]);
    const rcv = await page.evaluate(() => { const d = document.createElement('div'); d.innerHTML = rcvHTML('zz'); return d.querySelector('[data-k="receiver"]').dataset.pl; });
    t.push([T + 'receiver box uses the both-registries list (' + rcv + ')', rcv === 'ctList']);
    // the Delegate window
    await page.evaluate(() => { supportPass({ title: 'Delegate this request', text: 'Test' }, async ()=>{}); });
    await page.waitForTimeout(400);
    await page.click('.sure-ov [data-pso]'); await page.waitForTimeout(300);
    const dl = await page.evaluate(() => [...document.querySelectorAll('.pp-list:not([hidden]) .pp-row')].map(e=>e.textContent.trim()).filter(Boolean));
    t.push([T + 'Delegate to shows app people only (' + dl.join(', ') + ')', dl.length > 0 && dl.every(n => /Rocco|Tara Devi/.test(n))]);
    await page.evaluate(() => document.querySelectorAll('.sure-ov').forEach(o=>o.remove()));

    // 2. Saved Contacts
    await page.evaluate(() => { snShow(true); const g = document.querySelector('#sideNav [data-sec="dev"]'); if(g) g.classList.remove('shut'); document.querySelector('#sideNav [data-act="ctadmin"]').click(); });
    await page.waitForTimeout(800);
    const names = () => page.evaluate(() => [...document.querySelectorAll('.cta-list .cta-item')].map(e=>e.querySelector('.cta-nm').textContent + '=' + e.querySelector('.cta-ph').textContent));
    let L = await names();
    t.push([T + 'Saved Contacts lists the typed-in devotees, not app people (' + L.join(' | ') + ')',
      L.some(x=>x==='Madhava Prabhu=+91 98111 22233') && L.some(x=>x==='Anmol Store=+91 90000 11168') && L.some(x=>/^Radha Chandra/.test(x)) && !L.some(x=>/Tara Devi|Rocco/.test(x))]);
    const meta = await page.evaluate(() => [...document.querySelectorAll('.cta-item .cta-sum')].map(e=>e.textContent).join(' | '));
    t.push([T + 'b513: one line each, with what they are (' + meta + ')', /Courier ×2/.test(meta) && /Receiver ×1/.test(meta) && /Sub-warehouse/.test(meta)
      && await page.evaluate(() => [...document.querySelectorAll('.cta-line')].every(b => b.getBoundingClientRect().height < 60) && !document.querySelector('.cta-det'))]);
    const az = await page.evaluate(() => [...document.querySelectorAll('.cta-nm')].map(e=>e.textContent));
    t.push([T + 'b513: A–Z (' + az.join(', ') + ')', az.join('|') === az.slice().sort((a,b)=>a.localeCompare(b)).join('|')]);
    // open one: where they are, each with Go to ›
    await page.evaluate(() => [...document.querySelectorAll('.cta-line')].find(b=>/Madhava/.test(b.textContent)).click()); await page.waitForTimeout(200);
    const det = await page.evaluate(() => [...document.querySelectorAll('.cta-det .cta-use')].map(u=>u.querySelector('.cta-ut').textContent + ' [' + ((u.querySelector('[data-act="gotoship"]')||{}).textContent||'') + ']'));
    t.push([T + 'b513: tapping a name opens where they are, each with Go to › (' + det.join(' | ') + ')', det.length === 2 && det.every(x=>/^Courier: .*\[Go to .+ ›\]$/.test(x))]);
    await page.screenshot({ path: SHOT + '/b513-contact-open-' + vp.tag + '.png' });
    t.push([T + 'open row: nothing spills (' + (await over()).join(', ') + ')', !(await over()).length]);
    await page.evaluate(() => document.querySelector('.cta-line[aria-expanded="true"]').click()); await page.waitForTimeout(150);
    await page.screenshot({ path: SHOT + '/b510-contacts-' + vp.tag + '.png' });
    t.push([T + 'Saved Contacts: nothing spills (' + (await over()).join(', ') + ')', !(await over()).length]);
    await page.fill('#ctaQ', 'madh'); await page.waitForTimeout(200);
    L = await names();
    t.push([T + 'search narrows the list (' + L.join(' | ') + ')', L.length === 1 && /^Madhava/.test(L[0])]);
    await page.click('.cta-item .cta-line'); await page.waitForTimeout(150);
    await page.click('.cta-item [data-act="ctaedit"]'); await page.waitForTimeout(200);
    await page.screenshot({ path: SHOT + '/b510-contact-edit-' + vp.tag + '.png' });
    t.push([T + 'edit form: nothing spills (' + (await over()).join(', ') + ')', !(await over()).length]);
    // a number that is someone else's is refused
    await page.fill('.cta-item [data-ctain="phone"]', '+91 95555 44444'); await page.click('.cta-item [data-act="ctasave"]'); await page.waitForTimeout(200);
    const er = await page.evaluate(() => (document.querySelector('[data-ctaerr]')||{}).textContent || '');
    t.push([T + 'a number that is another person\'s is refused (' + er + ')', /Tara Devi/.test(er)]);
    await page.fill('.cta-item [data-ctain="name"]', 'Madhava Dasa'); await page.fill('.cta-item [data-ctain="phone"]', '+91 98111 99999');
    await page.click('.cta-item [data-act="ctasave"]'); await page.waitForTimeout(1500);
    await page.fill('#ctaQ', ''); await page.waitForTimeout(200);
    L = await names();
    t.push([T + 'the edit shows in the list (' + L.join(' | ') + ')', L.includes('Madhava Dasa=+91 98111 99999') && !L.some(x=>/Madhava Prabhu/.test(x))]);
    const srv = m.call({ action: 'getState', season: SA }).state.ctFixes || [];
    t.push([T + 'saved as one correction (' + JSON.stringify(srv) + ')', srv.length === (vp.tag === '1150' ? 1 : 1) && srv.some(f=>f.fn==='Madhava Prabhu' && f.n==='Madhava Dasa')]);
    const fill = await page.evaluate(() => { const ct = plSource('ctList'); return ct.includes('Madhava Dasa') && !ct.includes('Madhava Prabhu'); });
    t.push([T + 'the courier box now offers the corrected name', fill]);
    // remove, then ↶
    await page.evaluate(() => { const it = [...document.querySelectorAll('.cta-item')].find(e=>/Anmol/.test(e.textContent)); it.querySelector('.cta-line').click(); });
    await page.waitForTimeout(150);
    await page.evaluate(() => document.querySelector('.cta-item.open [data-act="ctadrop"]').click());
    await page.waitForTimeout(1500);
    L = await names();
    t.push([T + 'Remove takes it off the list (' + L.join(' | ') + ')', !L.some(x=>/Anmol/.test(x))]);
    const act = m.call({ action: 'activity', season: SA });
    const actText = JSON.stringify(act).slice(0, 4000);
    t.push([T + 'both are in the Activity Log', /Changed the saved contact Madhava Prabhu to Madhava Dasa/.test(actText) && /Removed the saved contact Anmol Store/.test(actText)]);
    await page.evaluate(() => undoRedo(true)); await page.waitForTimeout(1800);
    await page.evaluate(() => ctAdminDraw()); L = await names();
    t.push([T + '↶ brings it back (' + L.join(' | ') + ')', L.some(x=>/Anmol Store/.test(x))]);
    await page.evaluate(() => undoRedo(true)); await page.waitForTimeout(1800);
    await page.evaluate(() => ctAdminDraw()); L = await names();
    t.push([T + '↶ again undoes the edit (' + L.join(' | ') + ')', L.some(x=>/Madhava Prabhu/.test(x)) && !L.some(x=>/Madhava Dasa/.test(x))]);
    // b513: Merge with app profile
    await page.evaluate(() => { [...document.querySelectorAll('.cta-line')].find(b=>/Radha Chandra/.test(b.textContent)).click(); });
    await page.waitForTimeout(150);
    await page.evaluate(() => document.querySelector('.cta-item.open [data-act="ctamerge"]').click()); await page.waitForTimeout(200);
    await page.screenshot({ path: SHOT + '/b513-contact-merge-' + vp.tag + '.png' });
    t.push([T + 'merge form: nothing spills (' + (await over()).join(', ') + ')', !(await over()).length]);
    await page.click('.cta-item.open [data-act="ctamergego"]'); await page.waitForTimeout(200);
    const me1 = await page.evaluate(() => (document.querySelector('.cta-item.open [data-ctaerr]')||{}).textContent || '');
    t.push([T + 'b513: merging needs someone in the app (' + me1 + ')', /uses the app/.test(me1)]);
    await page.evaluate(() => { const i = document.querySelector('.cta-item.open [data-ctain="person"]'); i.value = 'Rocco'; });
    await page.click('.cta-item.open [data-act="ctamergego"]'); await page.waitForTimeout(1500);
    L = await names();
    const mg = await page.evaluate(() => ({ ct: contactsAll().map(c=>c.name + '=' + c.phone).join(' | '), pp: plSource('ctList').join(', ') }));
    t.push([T + 'b513: merged: gone from Saved Contacts, now only the app person (' + L.join(' | ') + ' / ' + mg.ct + ')',
      !L.some(x=>/Radha Chandra/.test(x)) && !/Radha Chandra/.test(mg.ct) && /Rocco=\+48 600 111 222/.test(mg.ct) && !/Radha Chandra/.test(mg.pp)]);
    const act2 = JSON.stringify(m.call({ action: 'activity', season: SA })).slice(0, 6000);
    t.push([T + 'b513: the merge is in the Activity Log', /Merged the saved contact Radha Chandra[^"]* with the app profile of Rocco/.test(act2)]);
    await page.evaluate(() => undoRedo(true)); await page.waitForTimeout(1800);
    await page.evaluate(() => ctAdminDraw()); L = await names();
    t.push([T + 'b513: ↶ takes the merge back (' + L.join(' | ') + ')', L.some(x=>/Radha Chandra/.test(x))]);
    // Go to › takes you there
    await page.evaluate(() => { [...document.querySelectorAll('.cta-line')].find(b=>/Madhava/.test(b.textContent)).click(); });
    await page.waitForTimeout(150);
    await page.evaluate(() => document.querySelector('.cta-item.open [data-act="gotoship"]').click()); await page.waitForTimeout(800);
    const went = await page.evaluate(() => ({ modal: !!document.querySelector('#modal.show, .overlay.show #modal'), lvl: CUR_LEVEL, reg: CUR_REGION }));
    t.push([T + 'b513: Go to › closes and goes to that place (' + JSON.stringify(went) + ')', went.reg === R || went.lvl === 'event']);
    await page.evaluate(R => goTo('region', R), R); await page.waitForTimeout(400);
    await page.evaluate(() => closeModal());

    // 4b. In Training: 🧪 Practice takes you back, Leave Training to live
    await page.evaluate(() => { localStorage.removeItem(CACHE_KEY); });
    await boot('?practice&training');
    const tr = await page.evaluate(() => ({ dev: DEV_TRAINING, bar: !!document.querySelector('#practiceBar [data-act^="dev-"]'), title: (($('#practiceBar b'))||{}).textContent || '',
      menu: [...document.querySelectorAll('#sideNav [data-sec="dev"] .sn-item')].map(b=>b.dataset.act + '=' + b.textContent.trim()),
      contacts: !!document.querySelector('#sideNav [data-act="ctadmin"]') }));
    t.push([T + 'Training: no toggle, banner says Training (' + tr.title + ')', tr.dev && !tr.bar && /Training/.test(tr.title)]);
    t.push([T + 'Training: App Development has 🧪 Practice and Leave Training (' + tr.menu.join(', ') + ')', tr.menu.includes('dev-practice=🧪Practice') && tr.menu.includes('spacehere=🎓Training')]);
    t.push([T + 'b512: Saved Contacts is live, so Training has it too', tr.contacts]);
    const trSeg = await page.evaluate(() => [...document.querySelectorAll('#practiceBar .pb-seg button')].map(b=>b.textContent.trim()));
    t.push([T + 'b512: Training has Group | Solo (' + trSeg.join(' | ') + ')', trSeg.length === 2 && /Group/.test(trSeg[0]) && /Solo/.test(trSeg[1])]);
    await page.screenshot({ path: SHOT + '/b510-training-' + vp.tag + '.png' });
    t.push([T + 'Training: nothing spills (' + (await over()).join(', ') + ')', !(await over()).length]);
    await page.evaluate(() => { localStorage.removeItem('tbs_dev_training'); });

    // live: no Training item yet (practice first), registries as before
    await boot('');
    const lv = await page.evaluate(() => ({ menu: [...document.querySelectorAll('#sideNav [data-sec="dev"] .sn-item')].map(b=>b.textContent.trim() + '=' + (b.getAttribute('href')||b.dataset.act)),
      pp: (peopleDirLoad(), 0) }));
    t.push([T + 'b512 live: App Development has 🧪 Practice, 🎓 Training and 📇 Saved Contacts (' + lv.menu.join(', ') + ')',
      lv.menu.some(x=>/^🧪Practice=.*\?practice(?!.*training)/.test(x)) && lv.menu.some(x=>/^🎓Training=.*\?practice.*training/.test(x)) && lv.menu.includes('📇Saved Contacts=ctadmin')]);
    await page.waitForTimeout(400);
    const lreg = await page.evaluate(() => plSource('ppList'));
    t.push([T + 'b512 live: delegating offers only people with app access (' + lreg.join(', ') + ')', lreg.join('|') === 'Rocco|Tara Devi']);
    const lsolo = await page.evaluate(() => !!document.querySelector('.pb-seg'));
    t.push([T + 'live: no Solo/Group', !lsolo]);
    t.push([T + 'no page errors (' + errors.join(' | ') + ')', !errors.length]);
    await page.close();
  }
  await browser.close();
  let bad = 0;
  t.forEach(([n, ok]) => { if (!ok) bad++; console.log((ok ? '  ok  ' : '  FAIL ') + n); });
  console.log(bad ? 'browser-b510: ' + bad + ' FAILED' : 'browser-b510: all ' + t.length + ' passed');
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
