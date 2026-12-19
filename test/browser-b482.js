/* Optional, needs Playwright + Chromium: node test/browser-b482.js
   b482 (Gita, 19 Dec 17:37 IST): stock add/transfer upgrades. */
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
c({ action: 'createEvent', eventId: 'ev_k', name: 'Krakow Ratha-yatra', regionId: R });
c({ action: 'adjustStockBulk', location: WH, items: books.slice(0, 8).map(b => ({ bookId: b.id, delta: 12345 })), override: true });
c({ action: 'adjustStockBulk', location: 'ev_k', items: books.slice(0, 3).map(b => ({ bookId: b.id, delta: 40 })), override: true });
c({ action: 'saveHolder', regionId: R, name: 'Radha Chandra', phone: '' });
c({ action: 'saveHolder', regionId: R, name: 'Lalita Sakhi', phone: '' });
const SHOT = process.env.SHOT || '/tmp';
const MODE = process.argv[2] || 'test';
const PRACTICE = process.env.LIVE ? '' : '?practice';
const stepsA = async ({page, vp, t, over, SHOT, WH, books}) => {
  const T = vp.tag + ': ';
  const setSel = (q, i) => page.evaluate(([q,i])=>{ const s=[...document.querySelectorAll(q)].pop(); s.selectedIndex=i; s.dispatchEvent(new Event('change',{bubbles:true})); }, [q,i]);
  await page.evaluate(() => addStockModal()); await page.waitForTimeout(600);
  await page.click('#spPlace .pp-in'); await page.waitForTimeout(300);
  await page.click(`#spPlace .pp-row[data-loc="${WH}"]`); await page.waitForTimeout(400);
  await page.selectOption('#spWhere', 'there'); await page.waitForTimeout(400);
  // English chosen by itself
  await setSel('.ln-title', 1); await page.waitForTimeout(300);
  const lang = await page.evaluate(()=>{ const s=document.querySelector('.ln-lang'); return s && s.options[s.selectedIndex].textContent; });
  t.push([T+'a title chosen starts in English (' + lang + ')', lang==='English']);
  await setSel('.ln-title', 2); await page.waitForTimeout(300);
  await page.evaluate(()=>{ const b=document.querySelector('#modal .m-body'); b.scrollTop = 400; });
  await page.screenshot({ path: SHOT + '/b482-add-' + vp.tag + '.png' });
  t.push([T+'Add Stock: nothing spills (' + (await over()).join(', ') + ')', !(await over()).length]);
  // loose list
  await page.click('[data-bulkopen]'); await page.waitForTimeout(300);
  await page.fill('#spPaste', '- Westren - russian - 12\n• Sri Radh x5\nEastrn Eng 7\nrandom thing 4');
  await page.click('[data-bulkuse]'); await page.waitForTimeout(500);
  const rv = await page.evaluate(()=>[...document.querySelectorAll('.lr-row')].map(r=>r.querySelector('.lr-book').selectedOptions[0].textContent + '=' + r.querySelector('.lr-qty').value + (r.querySelector('.lr-tick').checked?'✓':'')));
  t.push([T+'review shows each line read (' + rv.join(' · ') + ')', rv.join('|')==='Western (Russian)=12✓|Sri Radha (English)=5✓|Eastern (English)=7✓|Choose the title…=4']);
  await page.screenshot({ path: SHOT + '/b482-review-' + vp.tag + '.png' });
  t.push([T+'review: nothing spills (' + (await over()).join(', ') + ')', !(await over()).length]);
  await page.click('[data-lr-do="some"]'); await page.waitForTimeout(500);
  const got = await page.evaluate(()=>[...document.querySelectorAll('#spBody .d-delta')].map(i=>i.dataset.book+':'+i.value).join(','));
  t.push([T+'approved lines go in the table (' + got + ')', (got.match(/:12|:5|:7/g)||[]).length===3]);
  await page.evaluate(() => closeModal());
  // Transfer: New sub-warehouse in To, Transfer everything asks
  await page.evaluate(() => transferStockModal()); await page.waitForTimeout(600);
  await page.click('#xfFrom .pp-in'); await page.click('#xfFrom .pp-row[data-loc="ev_k"]').catch(async()=>{}); await page.waitForTimeout(300);
  await page.click('#xfFrom .pp-in'); await page.waitForTimeout(200);
  await page.evaluate(()=>document.activeElement.blur()); await page.waitForTimeout(200);
  await page.click('#xfTo .pp-in'); await page.waitForTimeout(300);
  t.push([T+'Transfer To lists ＋ New sub-warehouse', !!(await page.$('#xfTo .pp-row.pp-newsw'))]);
  await page.screenshot({ path: SHOT + '/b482-xfpick-' + vp.tag + '.png' });
  await page.click(`#xfTo .pp-row[data-loc="${WH}"]`).catch(()=>{}); await page.waitForTimeout(500);
  await page.screenshot({ path: SHOT + '/b482-xf-' + vp.tag + '.png' });
};
const steps = async (ctx) => {
  await stepsA(ctx);
  const {page, vp, t, over, SHOT, WH} = ctx, T = vp.tag + ': ';
  await page.click('#xfAll'); await page.waitForTimeout(400);
  const ch = await page.evaluate(()=>[...document.querySelectorAll('.sure-ov .ask-pick')].map(b=>b.textContent));
  t.push([T+'Transfer everything asks Which Sub-Warehouse? (' + ch.join(' · ') + ')', ch.length>=4 && ch[2]==='Lalita Sakhi']);
  await page.screenshot({ path: SHOT + '/b482-xfask-' + vp.tag + '.png' });
  t.push([T+'ask: nothing spills (' + (await over()).join(', ') + ')', !(await over()).length]);
  await page.click('.sure-ov .ask-pick:nth-child(3)'); await page.waitForTimeout(700);
  const r = await page.evaluate(()=>({to:document.querySelector('#xfTo .pp-in').value, vals:[...document.querySelectorAll('#xfBody .xf-in')].map(i=>i.value).join(',')}));
  t.push([T+'the chosen sub-warehouse becomes Transfer To, everything filled (' + JSON.stringify(r) + ')', /Lalita/.test(r.to) && r.vals==='40,40,40']);
  await page.screenshot({ path: SHOT + '/b482-xf2-' + vp.tag + '.png' });
  t.push([T+'Transfer: nothing spills (' + (await over()).join(', ') + ')', !(await over()).length]);
  // new sub-warehouse from Transfer To
  await page.click('#xfTo .pp-in'); await page.waitForTimeout(300);
  await page.click('#xfTo .pp-row.pp-newsw'); await page.waitForTimeout(400);
  await page.fill('.sure-ov .ask-in', 'Vishakha ' + vp.tag); await page.keyboard.press('Enter'); await page.waitForTimeout(800);
  const to = await page.evaluate(()=>document.querySelector('#xfTo .pp-in').value);
  t.push([T+'a new sub-warehouse made from Transfer To is chosen (' + to + ')', /Vishakha/.test(to)]);
  // split modal: several sub-warehouses → ask among them
  await page.evaluate(() => closeModal()); await page.waitForTimeout(300);
  await page.evaluate(WH => transferStockModal({split:true, fromLoc:WH, toLoc:WH}), WH); await page.waitForTimeout(900);
  if (await page.$('#xfAll')) {
    await page.click('#xfAll'); await page.waitForTimeout(400);
    const ch2 = await page.evaluate(()=>[...document.querySelectorAll('.sure-ov .ask-pick')].map(b=>b.textContent));
    t.push([T+'splitting: Transfer everything asks which sub-warehouse (' + ch2.join(' · ') + ')', ch2.length>=2]);
    await page.click('.sure-ov .ask-pick:nth-child(2)'); await page.waitForTimeout(400);
    const v2 = await page.evaluate(()=>[...document.querySelectorAll('#xfBody .xf-card')].slice(0,1).map(c=>[...c.querySelectorAll('.xf-in')].map(i=>i.value).join('/')).join(''));
    t.push([T+'…and fills only that one (' + v2 + ')', /^\/12345/.test(v2)]);
  } else t.push([T+'split modal opened', false]);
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
        if (/^(notices|expOptions|expList|peopleDir|supportInfo|supportList|stockReqPeople|stockReqPlaces|pushKey|setMyPref|permGet)$/.test(p.action))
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
        return r.right > innerWidth + 1 || r.left < -1 || (el.id !== 'xfBody' && el.id !== 'xfWrap' && el.scrollWidth > el.clientWidth + 1 && getComputedStyle(el).overflowX !== 'auto' && getComputedStyle(el).overflowX !== 'scroll' && !/^(INPUT|SELECT|TEXTAREA)$/.test(el.tagName)); })
      .map(el => (el.id || el.tagName + '.' + String(el.className)).slice(0, 40)).slice(0, 6));
    page.on('dialog', d => d.accept());
    await page.goto('http://app.test/index.html' + PRACTICE); await page.waitForTimeout(2500);
    await page.evaluate(() => { ME = { email: 'gita@example.com', name: 'Gita Govinda', prefs: {}, universal: true, grants: [] };
      CONFIG.GOOGLE_CLIENT_ID = CONFIG.GOOGLE_CLIENT_ID || 'test-client'; SESSION.set('test-session'); renderAll(); });
    await page.evaluate(R => goTo('region', R), R); await page.waitForTimeout(800);
    const ctx = { page, vp, t, over, errors, R, WH, books, SHOT };
    await steps(ctx);
    t.push([vp.tag + ': no page errors (' + errors.join(' | ') + ')', !errors.length]);
    await page.close();
  }
  await browser.close();
  let bad = 0;
  t.forEach(([n, ok]) => { if (!ok) bad++; console.log((ok ? '  ok  ' : '  FAIL ') + n); });
  console.log(bad ? 'browser-b482: ' + bad + ' FAILED' : 'browser-b482: all ' + t.length + ' passed');
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
