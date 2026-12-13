// b407: practice page writes its own icon links before any are read; live keeps its own.
const { chromium } = require('playwright'); const fs = require('fs'); const path = require('path');
const ROOT = path.join(__dirname, '..'); let fails = 0, n = 0;
const ok = (c, m) => { n++; if (c) console.log('  ok  ' + m); else { fails++; console.log('  FAIL ' + m); } };
(async () => {
  const b = await chromium.launch(); const got = [];
  for (const [q, want] of [['', 'favicon'], ['?practice', 'favicon-practice']]) {
    const page = await b.newPage(); const reqs = [];
    await page.route('**/*', r => { const u = new URL(r.request().url());
      if (u.host !== 'app.test') return r.fulfill({ status: 200, body: '{}' });
      const f = path.join(ROOT, u.pathname.replace(/^\/+/, '') || 'index.html'); reqs.push(u.pathname + u.search);
      if (!fs.existsSync(f)) return r.fulfill({ status: 404, body: '' });
      r.fulfill({ status: 200, body: fs.readFileSync(f), contentType: /\.html$/.test(f) ? 'text/html' : /\.png$/.test(f) ? 'image/png' : /\.ico$/.test(f) ? 'image/x-icon' : 'application/javascript' }); });
    await page.goto('http://app.test/index.html' + q, { waitUntil: 'domcontentloaded' });
    const hrefs = await page.$$eval('link[rel~="icon"], link[rel="apple-touch-icon"]', ls => ls.map(l => l.getAttribute('href')));
    ok(hrefs.length === 4, (q || 'live') + ': 4 icon links (' + hrefs.join(', ') + ')');
    ok(hrefs.every(h => (q ? /-practice/.test(h) : !/practice/.test(h))), (q || 'live') + ': every link is ' + (q ? 'the practice icon' : 'the live icon'));
    for (const h of hrefs) ok(fs.existsSync(path.join(ROOT, h.split('?')[0])), (q || 'live') + ': file exists ' + h);
    await page.close();
  }
  await b.close(); console.log('browser-fav407: ' + (fails ? fails + ' of ' + n + ' FAILED' : 'all ' + n + ' passed')); process.exit(fails ? 1 : 0);
})();
