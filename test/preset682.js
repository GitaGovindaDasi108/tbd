/* node test/preset682.js   (real server code)
   b682 (Gita, 29 Dec 2026): a region's Pre-Settings (warehouse, courier, receiver) and an event's Yes / No to using them. */
const path = require('path'), ROOT = path.join(__dirname, '..');
require('child_process').execFileSync(process.execPath, [path.join(ROOT, 'server', 'build.cjs')], { stdio: 'ignore' });
(async () => {
  const { DatabaseSync } = require('node:sqlite');
  const { makeServer } = await import(path.join(ROOT, 'server', 'src', 'core.js'));
  let bad = 0; const ck = (n, ok, more) => { if (!ok) bad++; console.log((ok ? 'PASS ' : 'FAIL ') + n + (ok || more === undefined ? '' : ' ' + JSON.stringify(more).slice(0, 600))); };
  const make = async practice => {
    const db = new DatabaseSync(':memory:'), writes = { n: 0 };
    const sql = (s, ...p) => { const st = db.prepare(s); if (/^\s*select/i.test(s)) return st.all(...p); if (/\brow\b/.test(s)) writes.n++; st.run(...p); return []; };
    const srv = makeServer({ exec: sql, timeZone: 'UTC', fetchImpl: async () => { throw new Error('offline'); }, googleClientId: 'c', adminEmails: 'owner@example.com', practice });
    ['owner', 'rl', 'sel'].forEach(w => sql('INSERT INTO session (token, email, exp, made) VALUES (?, ?, ?, ?)', w, w + '@example.com', Date.now() + 864e5, Date.now()));
    const J = async (w, p) => JSON.parse(await srv.request({ postData: { contents: JSON.stringify(Object.assign({}, p, { s: w })) } }));
    return { J, writes };
  };
  const { J, writes } = await make(true);
  await J('owner', { action: 'createRegion', regionId: 'rg_d', whLoc: 'wh_d', name: 'Delhi', currencies: 'INR' });
  const st0 = (await J('owner', { action: 'getState' })).state, SA = st0.activeSeason, R = st0.regions[0].regionId, WH = st0.regions[0].whLoc;
  const O = p => J('owner', Object.assign({ season: SA }, p)), state = async w => (await J(w || 'owner', { action: 'getState', season: SA })).state;
  const reg = async w => (await state(w)).regions.find(r => r.regionId === R), ev = async id => (await state()).events.find(e => e.eventId === id);
  await O({ action: 'createEvent', eventId: 'ev_old', name: 'Old Event', regionId: R });
  await O({ action: 'createEvent', eventId: 'ev_no', name: 'No Event', regionId: R, pre: 'no' });
  await O({ action: 'createEvent', eventId: 'ev_yes', name: 'Yes Event', regionId: R, pre: 'yes' });
  ck('the answer is kept with the event', !(await ev('ev_old')).pre && (await ev('ev_no')).pre === 'no' && (await ev('ev_yes')).pre === 'yes');
  const pre = { wh: WH, how: 'travel', carrier: 'Narada Muni', phone: '+91 9999900000', receiver: 'Uddhava', receiverPhone: '+91 8888800000', junk: 'x' };
  writes.n = 0; let r = await O({ action: 'setTransferPre', regionId: R, pre });
  ck('an admin saves them', r.ok, r); ck('few rows written (' + writes.n + ')', writes.n <= 4);
  const rr = await reg(), x = rr.xferPre; ck('kept as typed, nothing else', x && x.carrier === 'Narada Muni' && x.receiver === 'Uddhava' && x.wh === WH && x.how === 'travel' && !('junk' in x), rr);
  r = await O({ action: 'setTransferPre', regionId: R, pre: { wh: 'hd_nowhere' } }); ck('another place is not taken as the warehouse', !r.ok);
  r = await O({ action: 'setTransferPre', regionId: 'rg_hq', pre }); ck('never Global Level', !r.ok);
  // The team: the region's people, unless the event answered No.
  r = await O({ action: 'reconOwner', location: WH, email: 'owner@example.com', name: 'Boss' }); ck('the team is the Reconcile one', r.ok, r);
  const log = (await O({ action: 'activity' })), L = log.result || [], find = t => (Array.isArray(L) ? L : []).find(e => e.text.includes(t));
  const e1 = find('Pre-Settings'); ck('in the Activity Log', !!e1, L.slice && L.slice(0, 3));
  r = await O({ action: 'setEventPre', eventId: 'ev_yes', use: 'no' }); ck('an event changes its answer', r.ok && (await ev('ev_yes')).pre === 'no', r);
  r = await O({ action: 'undoLast' }); ck('undo gives the answer back', (await ev('ev_yes')).pre === 'yes', r);
  if (e1) { r = await O({ action: 'undoActivity', id: e1.id }); ck('undo takes the Pre-Settings off', !(await reg()).xferPre, r); }
  r = await J('sel', { action: 'setTransferPre', season: SA, regionId: R, pre }); ck('someone with no role cannot', !r.ok);
  const live = await make(false); await live.J('owner', { action: 'createRegion', regionId: 'rg_d', whLoc: 'wh_d', name: 'Delhi', currencies: 'INR' }); const s1 = (await live.J('owner', { action: 'getState' })).state;
  r = await live.J('owner', { action: 'setTransferPre', season: s1.activeSeason, regionId: s1.regions[0].regionId, pre: { carrier: 'X' } }); ck('live saves it too (b691)', r.ok && ((((await live.J('owner', { action: 'getState' })).state.regions || [])[0] || {}).xferPre || {}).carrier === 'X', r);
  console.log(bad ? bad + ' failed' : 'ALL PASS'); process.exit(bad ? 1 : 0);
})().catch(e => { console.error('FAIL stopped', e); process.exit(1); });
