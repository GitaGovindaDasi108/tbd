/* Optional, needs Playwright + Chromium: node test/browser-freeadv741.js   (ONLY=390 for one size, SHOT=dir for pictures, LIVE=1 for the live app)
   b741 (Gita, 1 Jan 2027): a free Adventures with every Big Book sold, pressed through on phones and desktop. Practice first. */
const { chromium } = (()=>{ try{ return require('playwright'); }catch(e){ return require(require('child_process').execSync('npm root -g').toString().trim()+'/playwright'); } })();
const fs = require('fs'), path = require('path'), ROOT = path.join(__dirname, '..');
const LIVE = !!process.env.LIVE, SHOT = process.env.SHOT || '', m = require(ROOT + '/test/mini.js'); m.init(); m.ev('setXferPre_(true)'); m.ev('setFreeAdv_(' + !LIVE + ')');
global.Utilities.getUuid = () => Math.random().toString(36).slice(2, 10) + Math.random().toString(36).slice(2, 10) + '-0000-0000';
const st = m.call({ action: 'getState' }).state, SA = st.activeSeason;
const c = p => { const r = m.call(Object.assign({ season: SA, by: 'Gita' }, p)); if (!r.ok) throw new Error(p.action + ': ' + r.error); return r; };
const R = st.regions[0].regionId, WH = st.regions[0].whLoc, big = st.books.filter(b => b.cat === 'big'), B = big[0].id, AD = st.books.find(b => b.cat === 'aotm').id;
c({ action: 'createEvent', eventId: 'ev_a', name: 'Krakow Ratha-yatra at the Old Market Square', regionId: R });
c({ action: 'adjustStockBulk', location: 'ev_a', items: [...big.slice(0, 4).map(b => b.id), AD].map(b => ({ bookId: b, delta: 40 })), override: true, movePrefix: 'M0' });
c({ action: 'adjustStockBulk', location: WH, items: [B, AD].map(b => ({ bookId: b, delta: 10 })), override: true, movePrefix: 'M1' });
const S = () => m.call({ action: 'getState', season: SA }).state, qty = (b, l) => ((S().inventory.find(i => i.location === (l || 'ev_a') && i.bookId === b)) || {}).qty || 0;
const sales = () => S().sales.filter(x => x.location === 'ev_a');
const SIZES = [['iPhone', 390, 664], ['iPhone SE', 320, 568], ['Android', 360, 740], ['desktop', 1300, 900]].filter(s => !process.env.ONLY || String(s[1]) === process.env.ONLY);
let KEY = ''; const SHEET = [], HEAD = ['Timestamp', 'Your Legal Name', 'Your Email', 'Your Phone number', 'Number of books', 'I will pick up the book in this city', 'payment', 'Book Handed over', 'Remarks'];
let bad = 0; const ck = (n, ok, more) => { if (!ok) bad++; console.log((ok ? '  ok  ' : '  FAIL ') + n + (ok || more === undefined ? '' : ' ' + JSON.stringify(more).slice(0, 900))); };
(async () => {
  const browser = await chromium.launch();
  for (const [tag, width, height] of SIZES) {
    const page = await browser.newPage({ viewport: { width, height }, hasTouch: width < 900, deviceScaleFactor: SHOT ? 2 : 1 });
    const errors = []; page.on('pageerror', e => errors.push(e.message)); page.on('dialog', d => d.accept());
    await page.route('**/*', async route => {
      const url = route.request().url(), J = b => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(b) });
      if (url.includes('script.google.com')) { let q = {}; try { q = JSON.parse(route.request().postData() || '{}'); } catch (e) {}
        if (/^(notices|expOptions|expList|peopleDir|supportInfo|supportList|stockReqPeople|stockReqPlaces|pushKey|pushSub|permGet|setMyPref|placeMeta)$/.test(q.action)) return J({ ok: true, result: q.action === 'notices' ? { items: [], mine: [] } : [] });
        return J(m.call(q)); }
      if (url.startsWith('http://app.test/')) { const rel = new URL(url).pathname.replace(/^\/+/, '') || 'index.html';
        if (rel === 'config.js') return route.fulfill({ status: 200, contentType: 'text/javascript', body: fs.readFileSync(path.join(__dirname, 'config.test.js'), 'utf8').replace('CLASSIC_ADMIN: true', 'CLASSIC_ADMIN: false, PRACTICE_URL: "https://script.google.com/macros/s/TEST/exec"') });
        const f = path.join(ROOT, rel); if (fs.existsSync(f) && fs.statSync(f).isFile()) return route.fulfill({ status: 200, body: fs.readFileSync(f), contentType: f.endsWith('.js') ? 'text/javascript' : f.endsWith('.html') ? 'text/html' : undefined });
        return route.fulfill({ status: 404, body: '' }); }
      return route.fulfill({ status: 204, body: '' }); });
    await page.goto('http://app.test/index.html' + (LIVE ? '' : '?practice')); await page.waitForTimeout(1500);
    const W = n => page.waitForTimeout(n || 350), T = tag + ': ';
    const go = async (k, id) => { await page.evaluate(([k, id]) => { closeModal(); goTo(k, id); }, [k, id]); await W(400); };
    const act = (a, sel) => page.evaluate(([a, sel]) => { const e = document.querySelector(`${sel || ''}[data-act="${a}"]`); if (!e) throw new Error('no ' + a); e.click(); }, [a, sel]);
    await page.evaluate(() => { ME = { email: 'gita@example.com', name: 'Gita Govinda', prefs: {}, universal: true, grants: [], seesPeople: true, dev: true };
      CONFIG.GOOGLE_CLIENT_ID = CONFIG.GOOGLE_CLIENT_ID || 'test-client'; SESSION.set('test-session'); renderAll(); });
    const shot = n => SHOT ? page.screenshot({ path: `${SHOT}/${n}-${width}.png` }) : null;
    const fits = async (n, btn) => { await page.evaluate(() => { const t = document.querySelector('#toast'); if (t) { t.className = ''; t.style.display = 'none'; setTimeout(() => { t.style.display = ''; }, 900); } }); await W(350); const r = await page.evaluate(btn => { const M = document.querySelector('#modal'), b = M.querySelector('.m-foot .btn-primary'), q = b.getBoundingClientRect(), f = document.elementFromPoint(q.left + q.width / 2, q.top + q.height / 2), mb = M.querySelector('.m-body');
        const wide = [...M.querySelectorAll('*')].filter(e => { const z = e.getBoundingClientRect(); return z.width && (z.right > innerWidth + 1 || z.left < -1); }).map(e => e.className || e.tagName);
        const clip = [...M.querySelectorAll('#faBox *, #faSetBox *')].filter(e => !/^(SELECT|INPUT|OPTION)$/.test(e.tagName) && e.scrollWidth > e.clientWidth + 1 && getComputedStyle(e).display !== 'inline').map(e => e.className || e.id || e.tagName);
        return { over: M.scrollWidth > M.clientWidth + 1 || mb.scrollWidth > mb.clientWidth + 1, wide: wide.slice(0, 4), clip, at: f && (f.id || f.className), btn: q.bottom <= innerHeight + 1 && (b.disabled || f === b || b.contains(f)) }; }, btn);
      ck(T + n + ': nothing overflows, the button is in sight', !r.over && !r.wide.length && !r.clip.length && r.btn, r); };
    const box = () => page.evaluate(() => { const b = document.querySelector('#faBox'); return !b ? null : { show: !b.hidden, on: document.querySelector('#faOn').checked, n: document.querySelector('#faN').hidden ? 0 : Number(document.querySelector('#faN').value), hint: document.querySelector('#faHint').hidden ? '' : document.querySelector('#faHint').textContent, label: document.querySelector('#faLbl').textContent, bare: document.querySelector('#faRow').hidden && document.querySelector('#faHint').hidden && b.getBoundingClientRect().height < 60 }; });
    const openSell = async b => { await page.evaluate(b => saleModal({ bookId: b, isPreorder: false, loc: CUR_LOC }), b); await W(); };
    const save = async id => { await page.evaluate(() => { const t = document.querySelector('#toast'); if (t) t.className = ''; }); await page.click(id, { timeout: 5000 }); await W(600); await page.evaluate(() => closeModal()); await W(200); };
    const last = () => { const s = sales().filter(x => x.bundle), b = s.length ? s[s.length - 1].bundle : ''; return s.filter(x => x.bundle === b); };
    const gift = x => x.bookId === AD && x.p1type === 'Gift' && !Number(x.p1amt);
    await go('event', 'ev_a');
    if (LIVE) { await openSell(B); ck(T + 'live: no free Adventures box', await box() === null); await page.evaluate(() => { closeModal(); reconSetModal(CUR_LOC); }); await W();
      ck(T + 'live: nothing in Pre-Settings', !(await page.$('#faSetBox'))); ck(T + 'no errors', !errors.length, errors); await page.close(); continue; }
    c({ action: 'setFreeAdv', location: 'ev_a', book: '' }); c({ action: 'setFreeAdv', location: WH, book: '' }); await page.evaluate(() => pull()); await W(500);
    await openSell(B); ck(T + 'without the pre-set there is no box', !(await box()).show); await page.evaluate(() => closeModal());
    // The pre-set, at the region; the event follows, and may choose for itself.
    await go('region', R); await page.evaluate(() => reconSetModal(CUR_LOC)); await W();
    await page.evaluate(() => document.querySelector('#faSetBox').scrollIntoView({ block: 'center' })); await page.click('#faSetOn'); await W(600);
    ck(T + 'region: ticked, and saved at once', (S().regions.find(r => r.regionId === R) || {}).freeAdv === AD && await page.evaluate(() => document.querySelector('#faSetOn').checked && !document.querySelector('#faSetPick').hidden));
    await page.evaluate(() => document.querySelector('#faSetBox').scrollIntoView({ block: 'center' })); await fits('region Pre-Settings'); await shot('region-preset');
    await go('event', 'ev_a'); await page.evaluate(() => reconSetModal(CUR_LOC)); await W(); await page.evaluate(() => document.querySelector('#faSetBox').scrollIntoView({ block: 'center' }));
    ck(T + 'the event follows its region', await page.evaluate(() => document.querySelector('#faSetOn').checked && /Set for the whole region/.test(document.querySelector('#faSetBox').textContent)));
    await fits('event Pre-Settings'); await shot('event-preset');
    await page.click('#faSetOn'); await W(600); ck(T + 'the event gives none', S().events.find(e => e.eventId === 'ev_a').freeAdv === 'no' && !(await page.evaluate(() => faSet(CUR_LOC))));
    await page.click('#faSetOn'); await W(600); ck(T + 'and follows the region again', !S().events.find(e => e.eventId === 'ev_a').freeAdv && await page.evaluate(() => faSet(CUR_LOC)) === AD); await page.evaluate(() => closeModal());
    // One Big Book.
    let q0 = qty(AD), b0 = qty(B); await openSell(B); let x = await box(); const price = await page.evaluate(() => Number(document.querySelector('#pamt').value));
    ck(T + 'a Big Book opens with it ticked', x.show && x.on && x.label === 'Free Adventures' && !x.hint && !x.n && x.bare, x); await page.evaluate(() => document.querySelector('#faBox').scrollIntoView({ block: 'center' })); await fits('Record sale'); await shot('sale');
    await save('#saveSale'); let l = last(); ck(T + 'saved: the price is the Big Book’s, the Adventures is a gift', l.length === 2 && l.filter(gift).length === 1 && l.find(s => s.bookId === B).p1amt === price && qty(AD) === q0 - 1 && qty(B) === b0 - 1, l);
    const row = await page.evaluate(() => { const e = document.querySelector('#log .li, #log [data-sale], #log > *'); return e ? e.innerText : ''; }); ck(T + 'the Sales Log says so', /\+ Free Adventures/.test(row) && !/gift/i.test(row), row);
    await page.evaluate(() => document.querySelector('#log').scrollIntoView({ block: 'center' })); await W(200);
    ck(T + 'the page does not overflow', await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)); await shot('log');
    // Taken off in Edit.
    const id = l[0].bundle, openEdit = async id => { await page.evaluate(id => bundleModal({ bundle: id, members: STATE.sales.filter(x => x.bundle === id) }), id); await W(); };
    await openEdit(id); x = await box(); ck(T + 'Edit opens with it ticked, and not as a line of the table', x.show && x.on && await page.evaluate(a => !document.querySelector(`.mbt-q[data-book="${a}"][data-kind="buy"]`).value, AD), x);
    await page.evaluate(() => document.querySelector('#faBox').scrollIntoView({ block: 'center' })); await fits('Edit'); await shot('edit'); await page.click('#faOn'); await W(150); await shot('edit-off');
    await save('#saveBundle'); l = S().sales.filter(s => s.bundle === id); ck(T + 'unticked: taken off, back on the shelf, the money the same', l.length === 1 && l[0].bookId === B && l[0].p1amt === price && qty(AD) === q0, l);
    ck(T + 'the screen shows the same at once', await page.evaluate(([id, a]) => { const r = STATE.sales.filter(x => x.bundle === id); return r.length === 1 && invQty(CUR_LOC, a); }, [id, AD]) === q0);
    await page.evaluate(() => { document.body.focus(); }); await openEdit(id); x = await box(); ck(T + 'Edit again: there, not ticked', x.show && !x.on, x); await page.click('#faOn'); await save('#saveBundle'); l = S().sales.filter(s => s.bundle === id);
    ck(T + 'ticked again: given', l.length === 2 && l.some(gift) && qty(AD) === q0 - 1, l);
    // Declined at the table.
    await openSell(B); await page.click('#faOn'); await W(150); const n0 = sales().length; await save('#saveSale'); ck(T + 'unticked while selling: only the Big Book is recorded', sales().length === n0 + 1 && qty(AD) === q0 - 1 && !sales()[n0].bundle, sales().slice(n0));
    // …and then wanted after all: the same box in Edit of that sale.
    const see = () => page.evaluate(() => { const b = document.querySelector('#faBox'); if (b) b.scrollIntoView({ block: 'center' }); }), lines = id => { const o = S().sales.find(s => s.saleId === id); return !o ? [] : o.bundle ? S().sales.filter(s => s.bundle === o.bundle) : [o]; };
    const onPage = id => page.evaluate(id => { const o = STATE.sales.find(s => s.saleId === id); return { n: STATE.sales.filter(s => s === o || (o.bundle && s.bundle === o.bundle)).length }; }, id);
    const sid = sales()[n0].saleId, press = (a, id) => page.evaluate(([a, id]) => { const e = [...document.querySelectorAll(`[data-act="${a}"]`)].find(b => b.dataset.id === id || b.dataset.bundle === id); if (!e) throw new Error('no ' + a + ' ' + id); e.click(); }, [a, id]);
    await press('editsale', sid); await W(); x = await box(); ck(T + 'Edit of that sale: the box is there, not ticked', x.show && !x.on && !x.hint, x); await see(); await fits('Edit sale'); await shot('edit-single'); await save('#saveSale');
    ck(T + 'saved unticked: still one book', lines(sid).length === 1 && qty(AD) === q0 - 1); await press('editsale', sid); await W(); await page.click('#faOn'); await W(150); x = await box(); ck(T + 'ticked', x.on && !x.hint, x); await see(); await shot('edit-single-on');
    await page.click('#saveSale'); await W(60); const pg = await onPage(sid); await W(700); await page.evaluate(() => closeModal()); l = lines(sid); ck(T + 'given as a gift, on the page at once, the price the same', pg.n === 2 && l.length === 2 && l.filter(gift).length === 1 && l.find(s => s.bookId === B).p1amt === price && qty(AD) === q0 - 2, [pg, l]);
    ck(T + 'the page agrees about the stock', await page.evaluate(a => invQty(CUR_LOC, a), AD) === q0 - 2);
    // Gift, pre-order, an Adventures, part paid.
    await openSell(B); await page.evaluate(() => { const p = document.querySelector('#ptype'); p.value = 'Gift'; p.dispatchEvent(new Event('change', { bubbles: true })); }); await W(150); ck(T + 'not with a Big Book that is itself a gift', !(await box()).show); await page.evaluate(() => closeModal());
    await openSell(AD); ck(T + 'not with an Adventures sold', !(await box()).show); await page.evaluate(() => closeModal());
    await page.evaluate(b => saleModal({ bookId: b, isPreorder: true, loc: CUR_LOC }), B); await W(); x = await box(); ck(T + 'a pre-order: ticked, and it waits', x.show && x.on && !x.hint, x); await see(); await fits('Pre-order'); await shot('preorder');
    const preN = async (off, pend) => { await page.fill('#cname', 'Madhava Dasa'); if (off) await page.click('#faOn'); if (pend) await page.evaluate(() => document.querySelector('[data-pay="none"]').click()); await W(150); const had = new Set(sales().map(s => s.saleId)); await save('#saveSale'); return sales().filter(s => !had.has(s.saleId)); };
    const pre = async (off, pend) => { await page.evaluate(b => saleModal({ bookId: b, isPreorder: true, loc: CUR_LOC }), B); await W(); return preN(off, pend); }, deliver = async l => { await page.evaluate(([i, b]) => { deliverModal(i, b); }, [l[0].saleId, l[0].bundle || '']); await W(400); };
    q0 = qty(AD); b0 = qty(B); l = await preN(); ck(T + 'both wait, no stock leaves', l.length === 2 && l.every(s => s.type === 'PREORDER') && l.filter(gift).length === 1 && qty(AD) === q0 && qty(B) === b0, l);
    const pt = await page.evaluate(() => document.querySelector('#log').innerText + document.body.innerText); ck(T + 'the log names it', /\+ Free Adventures/.test(pt));
    await deliver(l); x = await box(); ck(T + 'Deliver asks, ticked', x && x.show && x.on, x); await see(); await fits('Deliver', '#faGo'); await shot('deliver'); await page.click('#faGo'); await W(60); let pl = await onPage(l[0].saleId); await W(700); l = lines(l[0].saleId);
    ck(T + 'both handed over off this shelf', pl.n === 2 && l.length === 2 && l.every(s => s.type === 'SALE') && qty(AD) === q0 - 1 && qty(B) === b0 - 1, l); ck(T + '…the page agrees', await page.evaluate(a => invQty(CUR_LOC, a), AD) === q0 - 1);
    l = await pre(); await deliver(l); await page.click('#faOn'); await save('#faGo'); l = lines(l[0].saleId); ck(T + 'declined at hand-over: only the Big Book', l.length === 1 && l[0].type === 'SALE' && qty(AD) === q0 - 1, l);
    l = await pre(true, true); ck(T + 'a pre-order without it', l.length === 1 && !l[0].bundle, l); await deliver(l); x = await box(); ck(T + 'not paid yet: the box is in the payment window', x && x.show && await page.evaluate(() => !!document.querySelector('#mpType')), x); await see(); await fits('Deliver and pay', '#mpSave'); await shot('deliver-pay');
    await page.evaluate(() => { const p = document.querySelector('#mpType'); p.value = 'Cash'; p.dispatchEvent(new Event('change', { bubbles: true })); }); await save('#mpSave'); l = lines(l[0].saleId); ck(T + 'paid and given together', l.length === 2 && l.every(s => s.type === 'SALE' && s.paid) && l.filter(gift).length === 1 && qty(AD) === q0 - 2, l);
    l = await pre(true); await press('editsale', l[0].saleId); await W(); x = await box(); ck(T + 'Edit of a waiting pre-order has the box', x.show && !x.on, x); await page.click('#faOn'); await save('#saveSale'); l = lines(l[0].saleId); ck(T + '…and the free one waits', l.length === 2 && l.every(s => s.type === 'PREORDER') && qty(AD) === q0 - 2, l);
    // Handed over where no shelf is taken for granted: the region page.
    await go('region', R); await page.evaluate(() => pull()); await W(400); const w0 = qty(AD, WH), ba = qty(B); c({ action: 'adjustStockBulk', location: 'ev_a', items: [{ bookId: B, delta: -ba }], override: true }); await page.evaluate(() => pull()); await W(400); await deliver(l); x = await box(); ck(T + 'from the region’s page: its warehouse gives it', x.show && x.on, x); await page.click('#faGo'); await W(700); ck(T + '…then where the Big Book comes from', !!(await page.$('#dvGo')) && await page.evaluate(() => !/2 books/.test(document.querySelector('#modal').innerText))); await fits('Fulfilled from', '#dvGo');
    await save('#dvGo'); l = lines(l[0].saleId); ck(T + 'both given', l.every(s => s.type === 'SALE') && qty(AD, WH) === w0 - 1, l); c({ action: 'adjustStockBulk', location: WH, items: [B, AD].map(b => ({ bookId: b, delta: 1 })), override: true }); c({ action: 'adjustStockBulk', location: 'ev_a', items: [{ bookId: B, delta: ba }], override: true }); await go('event', 'ev_a'); await page.evaluate(() => pull()); await W(400);
    await openSell(B); await page.evaluate(() => { document.querySelector('#specBox').open = true; document.querySelector('[data-pay="none"]').click(); const n = document.querySelector('#cname'); n.value = 'Madhava'; }); await W(150); await save('#saveSale'); l = last();
    ck(T + 'payment pending: the free one owes nothing', l.length === 2 && l.find(s => s.bookId === B).pending && !l.find(gift).pending, l);
    // Several books.
    q0 = qty(AD); await page.evaluate(() => bundleModal()); await W(); ck(T + 'several books: no box until a Big Book is chosen', !(await box()).show);
    await page.evaluate(ids => ids.forEach(b => { const q = document.querySelector(`.mbt-q[data-book="${b}"][data-kind="buy"]`); q.value = '2'; q.dispatchEvent(new Event('input', { bubbles: true })); }), [B, big[1].id]); await W(150); x = await box();
    ck(T + 'one for each Big Book', x.show && x.on && x.n === 4, x); const tot = await page.evaluate(() => Number(document.querySelector('#pamt').value));
    await page.evaluate(() => document.querySelector('#faBox').scrollIntoView({ block: 'center' })); await fits('Multiple books'); await shot('multi'); await page.fill('#faN', '3'); await W(150); await save('#saveBundle'); l = last();
    ck(T + 'three given of four, the total unchanged', l.length === 7 && l.filter(gift).length === 3 && Math.abs(l.reduce((a, s) => a + Number(s.p1amt), 0) - tot) < 0.01 && qty(AD) === q0 - 3, l.map(s => [s.bookId, s.p1type, s.p1amt]));
    await page.evaluate(() => bundleModal()); await W(); await page.evaluate(b => { const q = document.querySelector(`.mbt-q[data-book="${b}"][data-kind="buy"]`); q.value = '1'; q.dispatchEvent(new Event('input', { bubbles: true })); }, B); await W(150); await page.fill('#pamt', String(1)); await W(100); await save('#saveBundle');
    // Bought and pre-ordered together.
    q0 = qty(AD); await page.evaluate(() => bundleModal()); await W(); await page.evaluate(b => ['buy', 'pre'].forEach(k => { const q = document.querySelector(`.mbt-q[data-book="${b}"][data-kind="${k}"]`); q.value = '1'; q.dispatchEvent(new Event('input', { bubbles: true })); }), B); await page.fill('#cname', 'Madhava Dasa'); await W(150); x = await box();
    ck(T + 'one bought, one pre-ordered: two free, one waits', x.show && x.on && x.n === 2 && /1 waits with the pre-order/.test(x.hint), x); await see(); await fits('Bought and pre-ordered'); await shot('multi-pre'); await save('#saveBundle'); l = last(); ck(T + '…saved so', l.length === 4 && l.filter(s => gift(s) && s.type === 'PREORDER').length === 1 && qty(AD) === q0 - 1, l);
    await openEdit(l[0].bundle); await save('#saveBundle'); l = S().sales.filter(s => s.bundle === l[0].bundle); ck(T + '…an untouched edit keeps it', l.length === 4 && l.filter(s => gift(s) && s.type === 'PREORDER').length === 1 && qty(AD) === q0 - 1 && !l.some(s => s.editedBy), l);
    await deliver(l); x = await box(); ck(T + '…Deliver asks for the one waiting', x.show && x.on && x.n === 0, x); await save('#faGo'); l = lines(l[0].saleId); ck(T + '…given', l.length === 4 && l.every(s => s.type === 'SALE') && qty(AD) === q0 - 2, l);
    // A pre-order from the spreadsheet, handed over here.
    KEY = KEY || c({ action: 'poSheetSet', seasonId: SA, bookId: B, title: 'Pre-orders', url: 'https://docs.google.com/spreadsheets/d/127x05oEh2nvcPjD9mheAhlIbAjy5_Fu7HqP3OcBI2gg/edit' }).result.key; q0 = qty(AD);
    SHEET.push(['12/20/2026 10:00:' + (10 + SHEET.length), 'Radha ' + tag, 'r@x.com', '1', '1', st.regions[0].name, 'yes', 'No', '']); m.call({ action: 'poSheetSync', key: KEY, header: HEAD, rows: SHEET });
    await page.evaluate(() => pull()); await W(500); const pid = await page.evaluate(n => { const x = poItems().find(x => x.name === n); if (x) poHandOver(x.id); return x && x.ids[0]; }, 'Radha ' + tag); await W(400); x = await box(); ck(T + 'spreadsheet pre-order: the box, ticked', pid && x && x.show && x.on, [pid, x]);
    await fits('Spreadsheet pre-order', '#faGo'); await save('#faGo'); l = lines(pid); ck(T + '…both given off this event’s shelf', l.length === 2 && l.every(s => s.type === 'SALE') && l.filter(gift).length === 1 && qty(AD) === q0 - 1, l);
    // None left.
    const left = qty(AD); c({ action: 'adjustStockBulk', location: 'ev_a', items: [{ bookId: AD, delta: -left }], override: true }); await page.evaluate(() => pull()); await W(500);
    await openSell(B); x = await box(); ck(T + 'none left: not ticked, and it says why', x.show && !x.on && /No copies/.test(x.hint), x); await page.evaluate(() => document.querySelector('#faBox').scrollIntoView({ block: 'center' })); await shot('none-left'); await fits('None left');
    const n1 = sales().length; await save('#saveSale'); ck(T + 'and the Big Book still sells', sales().length === n1 + 1); c({ action: 'adjustStockBulk', location: 'ev_a', items: [{ bookId: AD, delta: 40 }], override: true });
    // The warehouse follows the region too.
    await go('region', R); await page.evaluate(() => pull()); await W(400); await openSell(B); x = await box(); ck(T + 'at the region’s warehouse too', x.show && x.on, x); await page.evaluate(() => closeModal());
    ck(T + 'no errors', !errors.length, errors); await page.close();
  }
  await browser.close(); console.log(bad ? bad + ' FAILED' : 'browser-freeadv741: all passed'); process.exit(bad ? 1 : 0);
})().catch(e => { console.log('FAIL ' + e.stack); process.exit(1); });
