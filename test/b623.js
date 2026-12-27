/* node test/b623.js   (real server code)
   b623 (Gita, 27 Dec 2026 9:23 AM IST: "Also event shouldn't close until out-of-house GPAys are transferred to Rasika"). */
const path = require('path'), ROOT = path.join(__dirname, '..');
require('child_process').execFileSync(process.execPath, [path.join(ROOT, 'server', 'build.cjs')], { stdio: 'ignore' });
(async () => {
  const t = [], ck = (n, ok) => t.push([n, !!ok]);
  for (const practice of [true, false]) {
    const { DatabaseSync } = require('node:sqlite'), db = new DatabaseSync(':memory:');
    const sql = (s, ...p) => { const st = db.prepare(s); return /^\s*select/i.test(s) ? st.all(...p) : (st.run(...p), []); };
    const { makeServer } = await import(path.join(ROOT, 'server', 'src', 'core.js') + '?p=' + practice);
    const srv = makeServer({ exec: sql, timeZone: 'UTC', fetchImpl: async () => { throw new Error('offline'); }, googleClientId: 'c', adminEmails: 'owner@example.com', practice });
    sql('INSERT INTO session (token, email, exp, made) VALUES (?, ?, ?, ?)', 'owner', 'owner@example.com', Date.now() + 864e5, Date.now());
    const J = async p => JSON.parse(await srv.request({ postData: { contents: JSON.stringify(Object.assign({}, p, { s: 'owner' })) } }));
    const SA = (await J({ action: 'getState' })).state.activeSeason;
    const O = async p => { const r = await J(Object.assign({ season: SA }, p)); if (!r.ok) throw new Error(p.action + ': ' + r.error); return r; };
    const A = p => J(Object.assign({ season: SA }, p));
    await O({ action: 'createRegion', regionId: 'rg_d', whLoc: 'wh_d', name: 'Delhi', currencies: 'INR' });
    await O({ action: 'createEvent', eventId: 'ev_n', name: 'Noida', regionId: 'rg_d' });
    await O({ action: 'setPayAcct', type: 'Kubera GPay', outside: 1 });
    await O({ action: 'reconPay', location: 'ev_n', items: [{ id: 'rp1', ptype: 'Kubera GPay', cur: 'INR', expected: 900, counted: 900 }] });
    const P = practice ? 'practice' : 'live';
    let r = await A({ action: 'closeLocation', kind: 'event', id: 'ev_n', counts: {} });
    if (practice) {
      ck(P + ': Noida does not close while ₹900 sits in Kubera GPay (' + (r.error || 'closed') + ')', !r.ok && /Kubera GPay INR 900/.test(r.error || ''));
      await O({ action: 'payTxAsk', id: 'pt1', location: 'ev_n', fromType: 'Kubera GPay', cur: 'INR', amt: 400, toType: '', done: true });
      r = await A({ action: 'closeLocation', kind: 'event', id: 'ev_n', counts: {} });
      ck(P + ': part transferred, still not (' + (r.error || 'closed') + ')', !r.ok && /Kubera GPay INR 500/.test(r.error || ''));
      await O({ action: 'payTxAsk', id: 'pt2', location: 'ev_n', fromType: 'Kubera GPay', cur: 'INR', amt: 500, toType: '', done: true });
      r = await A({ action: 'closeLocation', kind: 'event', id: 'ev_n', counts: {} });
      ck(P + ': all transferred, it closes (' + (r.error || 'closed') + ')', r.ok);
    } else ck(P + ': unchanged on live, it closes (' + (r.error || 'closed') + ')', r.ok);
  }
  let bad = 0; t.forEach(([n, ok]) => { console.log((ok ? 'PASS ' : 'FAIL ') + n); if (!ok) bad++; });
  console.log(bad ? bad + ' FAILED' : 'b623: all ' + t.length + ' passed'); process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
