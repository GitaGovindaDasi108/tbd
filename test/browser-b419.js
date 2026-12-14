/* Optional, needs Playwright + Chromium: node test/browser-b419.js
   b419 (Gita, 14 Dec): after signing in again, the sign-in box came back and stayed. A request sent
   before the sign-in answered "not signed in" after it and wiped the new sign-in. Now it must not. */
const { chromium } = (()=>{ try{ return require('playwright'); }catch(e){
  return require(require('child_process').execSync('npm root -g').toString().trim()+'/playwright'); } })();
const http = require('http'), fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..');
let fails = 0; const ok = (c, m) => { console.log((c ? 'ok   ' : 'FAIL ') + m); if(!c) fails++; };
(async () => {
  const srv = http.createServer((q, r) => { const f = path.join(ROOT, decodeURIComponent(q.url.split('?')[0]).replace(/^\/$/, '/index.html'));
    if(!f.startsWith(ROOT) || !fs.existsSync(f) || fs.statSync(f).isDirectory()){ r.writeHead(404); return r.end(); }
    r.writeHead(200, { 'content-type': f.endsWith('.html') ? 'text/html' : f.endsWith('.js') ? 'text/javascript' : 'application/octet-stream' }); fs.createReadStream(f).pipe(r); });
  await new Promise(r => srv.listen(0, r)); const base = 'http://localhost:' + srv.address().port + '/';
  const browser = await chromium.launch(); const page = await browser.newPage();
  let hold = null;
  await page.route(u => !u.href.startsWith(base), async route => {
    const u = route.request().url();
    if(!/workers\.dev/.test(u)) return route.abort();
    const body = JSON.parse(route.request().postData() || '{}');
    if(body.action === 'staleCheck'){ await new Promise(res => { hold = res; }); }
    if(!body.s) return route.fulfill({ contentType: 'application/json', body: JSON.stringify({ ok: false, signIn: true, error: 'Please sign in.' }) });
    return route.fulfill({ contentType: 'application/json', body: JSON.stringify({ ok: false, error: 'test' }) });
  });
  await page.goto(base); await page.waitForSelector('#signIn', { timeout: 15000 });
  ok(true, 'signed out: the sign-in box shows');
  // A check goes out while signed out and is slow to answer...
  const stale = page.evaluate(() => post({ action: 'staleCheck' }).then(() => 'ok', e => e.message));
  await page.waitForTimeout(300);
  // ...meanwhile the person signs in (what signedIn() does once the server says yes).
  await page.evaluate(() => { SESSION.set('fresh-session'); const b = document.getElementById('signIn'); if(b) b.remove(); SIGNIN_SHOWN = false; });
  hold(); await stale; await page.waitForTimeout(300);
  ok(await page.evaluate(() => SESSION.get()) === 'fresh-session', 'the old answer keeps the new sign-in');
  ok(!(await page.$('#signIn')), 'the sign-in box does not come back');
  // A real "not signed in" for the current session still asks to sign in again.
  await page.evaluate(() => SESSION.set('expired'));
  await page.unroute(() => true); await page.route(u => /workers\.dev/.test(u.href), r => r.fulfill({ contentType: 'application/json', body: '{"ok":false,"signIn":true}' }));
  await page.evaluate(() => post({ action: 'x' }).catch(() => {})); await page.waitForTimeout(300);
  ok(!!(await page.$('#signIn')) && !(await page.evaluate(() => SESSION.get())), 'an expired sign-in still shows the box');
  await browser.close(); srv.close(); console.log(fails ? fails + ' FAILED' : 'all passed'); process.exit(fails ? 1 : 0);
})();
