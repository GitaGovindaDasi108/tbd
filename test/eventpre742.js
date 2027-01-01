/* node test/eventpre742.js   (real server code)
   b742 (Gita, 1 Jan 2027): an event's own choices among its region's Pre-Settings, made with the event or later; the region's stay. */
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
    ['owner', 'sel'].forEach(w => sql('INSERT INTO session (token, email, exp, made) VALUES (?, ?, ?, ?)', w, w + '@example.com', Date.now() + 864e5, Date.now()));
    const J = async (w, p) => JSON.parse(await srv.request({ postData: { contents: JSON.stringify(Object.assign({}, p, { s: w })) } }));
    await J('owner', { action: 'createRegion', regionId: 'rg_d', whLoc: 'wh_d', name: 'Delhi', currencies: 'INR' });
    const s = (await J('owner', { action: 'getState' })).state, SA = s.activeSeason;
    const O = p => J('owner', Object.assign({ season: SA }, p)), state = async () => (await O({ action: 'getState' })).state;
    return { J, writes, O, state, R: s.regions[0].regionId, WH: s.regions[0].whLoc, SA, AD: s.books.find(b => b.cat === 'aotm').id, BIG: s.books.find(b => b.cat === 'big').id };
  };
  const { J, writes, O, state, R, WH, SA, AD, BIG } = await make(true);
  const ev = async id => (await state()).events.find(e => e.eventId === id), team = async id => (await state()).recon.filter(r => r.location === id && r.kind === 'owner');
  await O({ action: 'setTransferPre', regionId: R, pre: { wh: WH, how: 'travel', carrier: 'Narada Muni', phone: '+91 9999900000', receiver: 'Uddhava', receiverPhone: '+91 8888800000' } });
  const reg0 = JSON.stringify((await state()).regions[0].xferPre);
  const mk = (id, own, more) => O(Object.assign({ action: 'createEvent', eventId: id, name: 'Event ' + id, regionId: R, pre: 'yes' }, own ? { own } : {}, more));
  writes.n = 0; let r = await mk('ev_plain'); const w0 = writes.n;
  ck('an event with nothing changed keeps nothing of its own', r.ok && !(await ev('ev_plain')).xferPre, r);
  writes.n = 0; r = await mk('ev_own', { xfer: { mode: 'devotee', carrier: 'Garuda', phone: '+91 7777700000', junk: 'x' }, freeAdv: AD, team: [{ part: '', email: 'OWNER@example.com', name: 'typed', id: 'Rabcdefgh' }] });
  const e = await ev('ev_own'); ck('made with its own courier, free Adventures and team', r.ok && e && e.xferPre.carrier === 'Garuda' && !('junk' in e.xferPre) && !('receiver' in e.xferPre) && e.freeAdv === AD, [r, e]);
  ck('one more row written for the team, none for the rest (' + w0 + ', ' + writes.n + ')', writes.n <= w0 + 2);
  const t = await team('ev_own'); ck('the team is the Reconcile one, named as in People', t.length === 1 && t[0].answer === 'owner@example.com' && t[0].answeredBy !== 'typed', t);
  ck('the region is as it was', JSON.stringify((await state()).regions[0].xferPre) === reg0 && !(await state()).regions[0].freeAdv && !(await team(WH)).length);
  r = await O({ action: 'undoLast' }); ck('one undo takes the event and its team', !(await ev('ev_own')) && !(await team('ev_own')).length, r);
  r = await O({ action: 'redoLast' }); ck('redo brings both back', !!(await ev('ev_own')) && (await ev('ev_own')).xferPre.carrier === 'Garuda' && (await team('ev_own')).length === 1, r);
  const A = (await O({ action: 'activity' })).result, a1 = A.find(x => /^Created event .Event ev_own/.test(x.text)); ck('the Activity Log says so', !!a1 && /Pre-Settings of its own/.test(a1.text), a1);
  if (a1) { r = await O({ action: 'undoActivity', id: a1.id }); ck('taken back from the Activity Log, the team goes too', r.ok && !(await ev('ev_own')) && !(await team('ev_own')).length, r); }
  for (const [n, own] of [['a warehouse elsewhere', { xfer: { wh: 'hd_no' } }], ['a website without https', { xfer: { mode: 'shipping', trackingUrl: 'dhl' } }], ['a Big Book as the free one', { freeAdv: BIG }], ['a stranger in the team', { team: [{ part: '', email: 'sel@example.com', name: 'S' }] }]]) {
    r = await mk('ev_bad', own); ck(n + ' is refused, and no event is made', !r.ok && !(await ev('ev_bad')), r); }
  r = await mk('ev_no', { xfer: { how: 'now' } }, { pre: 'no' }); ck('answered No: nothing of it is kept', r.ok && !(await ev('ev_no')).xferPre, r);
  // Later, at the event.
  writes.n = 0; r = await O({ action: 'setEventXfer', eventId: 'ev_plain', pre: { receiver: '', how: 'now' } });
  let p = (await ev('ev_plain')).xferPre; ck('changed later; a choice can be left empty', r.ok && p.receiver === '' && p.how === 'now' && !('mode' in p), [r, p]); ck('few rows written (' + writes.n + ')', writes.n <= 4);
  r = await O({ action: 'undoLast' }); ck('undone', !(await ev('ev_plain')).xferPre, r);
  await O({ action: 'setEventXfer', eventId: 'ev_plain', pre: { how: 'now' } }); await O({ action: 'setEventXfer', eventId: 'ev_plain', pre: {} }); ck('back to the region’s', !(await ev('ev_plain')).xferPre);
  r = await J('sel', { action: 'setEventXfer', season: SA, eventId: 'ev_plain', pre: { how: 'now' } }); ck('someone with no role cannot', !r.ok);
  const L = await make(false); r = await L.O({ action: 'createEvent', eventId: 'ev_l', name: 'Live', regionId: L.R, pre: 'yes', own: { xfer: { how: 'now' } } });
const L1 = async id => (await L.state()).events.find(e => e.eventId === id);
  ck('live since b744: made with its own', r.ok && (await L1('ev_l')).xferPre.how === 'now', r);
  await L.O({ action: 'createEvent', eventId: 'ev_old', name: 'Old', regionId: L.R }); r = await L.O({ action: 'setEventXfer', eventId: 'ev_old', pre: { how: 'now' } }); ck('live: an event made before the question', r.ok && (await L1('ev_old')).xferPre.how === 'now', r);
  await L.O({ action: 'setEventXfer', eventId: 'ev_old', pre: {} }); await L.O({ action: 'setEventPre', eventId: 'ev_old', use: 'no' }); await L.O({ action: 'setEventXfer', eventId: 'ev_old', pre: { how: 'now' } });
  ck('one that had said No uses its own once it has some', (await L1('ev_old')).pre === 'yes'); await L.O({ action: 'undoLast' }); ck('…and one undo puts both back', (await L1('ev_old')).pre === 'no' && !(await L1('ev_old')).xferPre);
  console.log(bad ? bad + ' failed' : 'ALL PASS'); process.exit(bad ? 1 : 0);
})().catch(e => { console.error('FAIL stopped', e); process.exit(1); });
