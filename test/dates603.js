/* b603 (Gita, 26 Dec 2026): the dates on her sheet go into the live app once, in one Activity Log line that ↶ takes
   back whole; dates changed in the app since the sheet was made are kept; practice and other tours are left alone. */
const path = require('path');
const ROOT = path.join(__dirname, '..');
require('child_process').execFileSync(process.execPath, [path.join(ROOT, 'server', 'build.cjs')], { stdio: 'ignore' });
(async () => {
  const quiet = console.log; console.log = () => {};
  const { DatabaseSync } = require('node:sqlite');
  const { makeServer } = await import(path.join(ROOT, 'server', 'src', 'core.js'));
  const { DATES603 } = await import(path.join(ROOT, 'server', 'src', 'dates603.js'));
  const pair = await crypto.subtle.generateKey({ name: 'RSASSA-PKCS1-v1_5', modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: 'SHA-256' }, true, ['sign', 'verify']);
  const pub = Object.assign(await crypto.subtle.exportKey('jwk', pair.publicKey), { kid: 'k1', alg: 'RS256', use: 'sig' });
  const b64 = x => Buffer.from(JSON.stringify(x)).toString('base64url');
  const token = async () => {
    const t = b64({ alg: 'RS256', kid: 'k1', typ: 'JWT' }) + '.' + b64({ iss: 'https://accounts.google.com', aud: 'client-123', email: 'gita@example.com', name: 'Gita Govinda', email_verified: true, exp: Math.floor(Date.now() / 1000) + 3600 });
    return t + '.' + Buffer.from(await crypto.subtle.sign('RSASSA-PKCS1-v1_5', pair.privateKey, new TextEncoder().encode(t))).toString('base64url');
  };
  const fetchImpl = async url => {
    if (/oauth2\/v3\/certs/.test(url)) return { ok: true, status: 200, json: async () => ({ keys: [pub] }) };
    throw new Error('offline');
  };
  const world = async practice => {
    const db = new DatabaseSync(':memory:'), c = { db };
    c.exec = (sql, ...p) => { const st = db.prepare(sql); if (/^\s*select/i.test(sql)) return st.all(...p); const n = Number(st.run(...p).changes) || 0; if (n) (c.log = c.log || []).push(sql.slice(0, 40) + ' ' + String(p[0])); return []; };
    c.make = () => makeServer({ exec: c.exec, timeZone: 'UTC', fetchImpl, googleClientId: 'client-123', adminEmails: 'gita@example.com', practice });
    c.start = async () => { c.srv = c.make(); await c.srv.warm(); };
    c.ask = async p => JSON.parse(await c.srv.request({ postData: { contents: JSON.stringify(p) } }));
    c.prop = k => { const r = db.prepare('SELECT v FROM prop WHERE k = ?').get(k); return r ? r.v : null; };
    await c.start();
    c.s = (await c.ask({ action: 'signIn', idToken: await token() })).result.session;
    c.O = p => c.ask(Object.assign({ s: c.s }, p));
    return c;
  };
  const t = [];
  const fill = async (c, dates) => {
    const app = c.srv.app;
    for (const [k, id] of DATES603) {
      if (k === 'seasons') app.dbInsert_('_seasons', { seasonId: id, name: id, sort: 1, createdAt: new Date() });
      if (k === 'regions') app.dbInsert_('_regions', { regionId: id, name: id, whLoc: 'wh_' + id, seasonId: 'sn_e6587a', createdAt: new Date() });
      if (k === 'events') app.dbInsert_('_events', { eventId: id, name: id, regionId: 'rg_675c6c', createdAt: new Date() });
    }
    c.exec('INSERT OR REPLACE INTO prop (k, v) VALUES (?, ?)', 'placeDates', JSON.stringify(dates));
  };
  const before = () => { const d = { seasons: {}, regions: {}, events: {} }; DATES603.forEach(([k, id, a, b]) => { if (a) d[k][id] = { from: a, to: b }; }); return d; };
  const right = (d, but) => DATES603.every(([k, id, , , f, u]) => id === but || (d[k][id] && d[k][id].from === f && d[k][id].to === u));

  const L = await world(false);
  t.push(['another tour: nothing is written', L.prop('datesFill603') === null && L.prop('placeDates') === null]);
  const d0 = before(); d0.regions.rg_675c6c = { from: '2026-08-29', to: '2026-09-15' }; d0.regions.rg_other = { from: '2026-01-02', to: '2026-01-03' };
  await fill(L, d0); await L.start();
  L.log = []; await L.ask({ action: 'ping' }); const w = L.log.filter(x => /placeDates|datesFill603|_activity/.test(x)).length;   // (the past events' day rates, b470, are apart)
  const d1 = JSON.parse(L.prop('placeDates'));
  t.push(['every place gets the dates on the sheet (' + (DATES603.length - 1) + ')', right(d1, 'rg_675c6c')]);
  t.push(['dates changed in the app since are kept', d1.regions.rg_675c6c.from === '2026-08-29' && d1.regions.rg_other.to === '2026-01-03']);
  t.push(['few rows written (' + w + ')', w <= 4]);
  const acts = () => L.srv.app.objectsOf_('_activity').filter(a => a.action === 'datesFill');
  t.push(['one Activity Log line, in her name', acts().length === 1 && /^Gita/.test(acts()[0].who) && /Filled in the dates of 45 /.test(acts()[0].text)]);
  const u = await L.O({ action: 'undoLast' });
  t.push(['↶ takes it back whole ' + (u.error || ''), u.ok && JSON.stringify(JSON.parse(L.prop('placeDates'))) === JSON.stringify(d0)]);
  await L.start(); await L.ask({ action: 'ping' });
  t.push(['and it does not come back by itself', JSON.stringify(JSON.parse(L.prop('placeDates'))) === JSON.stringify(d0)]);
  const r = await L.O({ action: 'redoLast' });
  t.push(['↷ puts it back ' + (r.error || ''), r.ok && right(JSON.parse(L.prop('placeDates')), 'rg_675c6c')]);
  const P = await world(true); await fill(P, before()); await P.start(); await P.ask({ action: 'ping' });
  t.push(['practice is left alone', P.prop('datesFill603') === null && JSON.stringify(JSON.parse(P.prop('placeDates'))) === JSON.stringify(before())]);
  console.log = quiet;
  let bad = 0; t.forEach(([n, ok]) => { if (!ok) bad++; console.log((ok ? '  ok  ' : '  FAIL ') + n); });
  console.log(bad ? 'dates603: ' + bad + ' FAILED' : 'dates603: all ' + t.length + ' passed'); process.exit(bad ? 1 : 0);
})().catch(e => { process.stderr.write(String(e.stack) + '\n'); process.exit(1); });
