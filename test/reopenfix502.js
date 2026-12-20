/* b502 (Gita, 20 Dec 1:40 PM IST): "if a lower-level location re-opens, it has to ... re-open all the levels above.
   If italy re-opens, then europe tour has to re-open." Places re-opened before b499 are put right once. */
const m = require(__dirname + '/mini.js');
m.init();
const st = m.call({ action: 'getState' }).state, SA = st.activeSeason;
const c = (p) => { const r = m.call(Object.assign({ season: SA }, p)); if (!r.ok) throw new Error(p.action + ': ' + r.error); return r; };
const R = st.regions[0].regionId, RN = st.regions[0].name;
c({ action: 'createRegion', regionId: 'rg_uk', whLoc: 'wh_uk', name: 'UK', currencies: 'GBP' });
c({ action: 'createEvent', eventId: 'ev_m', name: 'The Manor', regionId: 'rg_uk' });
c({ action: 'createEvent', eventId: 'ev_s', name: 'Soho', regionId: 'rg_uk' });
const row = (tbl, col, id) => m.ev('objectsOf_(' + JSON.stringify(tbl) + ').filter(function(x){return String(x.' + col + ')===' + JSON.stringify(id) + '})[0]');
const t = [];
// The state Gita found: Italy (R) and The Manor reopened the old way, their region/season left closed.
m.run("objectsOf_('_regions').forEach(function(r){ dbUpdate_('_regions', { regionId: r.regionId }, { closedAt: new Date() }); });" +
  "dbUpdate_('_events', {}, { closedAt: new Date() }); dbUpdate_('_seasons', { seasonId: " + JSON.stringify(SA) + " }, { closedAt: new Date() });" +
  "dbUpdate_('_regions', { regionId: " + JSON.stringify(R) + " }, { closedAt: '' }); dbUpdate_('_events', { eventId: 'ev_m' }, { closedAt: '' });" +
  "activitySheet_(); dbInsert_('_activity', [{ id: 'Ax1', ts: new Date(), season: " + JSON.stringify(SA) + ", who: 'Gita', action: 'reopenLocation', text: 'Reopened " + RN + "' }," +
  " { id: 'Ax2', ts: new Date(), season: " + JSON.stringify(SA) + ", who: 'Madhu', action: 'reopenLocation', text: 'Reopened The Manor' }]); cacheClear_();");
t.push(['set up: Italy and The Manor open, UK and the season closed', !row('_regions', 'regionId', R).closedAt && !!row('_regions', 'regionId', 'rg_uk').closedAt && !!row('_seasons', 'seasonId', SA).closedAt]);
const n = m.ev('reopenParentsFix_()');
t.push(['the repair re-opens the season and UK (' + n + ' rows)', n === 2 && !row('_seasons', 'seasonId', SA).closedAt && !row('_regions', 'regionId', 'rg_uk').closedAt]);
t.push(['UK\'s other event stays closed', !!row('_events', 'eventId', 'ev_s').closedAt]);
const lines = m.ev("objectsOf_('_activity').filter(function(a){return a.who==='The app'}).map(function(a){return a.text})");
t.push(['the Activity Log says why (' + lines.join(' | ') + ')', lines.some(x => /Reopened season .* was re-opened\)/.test(x)) && lines.some(x => /Reopened UK \(The Manor was re-opened\)/.test(x))]);
t.push(['it runs only once', m.ev('reopenParentsFix_()') === 0]);
// From now on (b499): re-opening a region re-opens its season.
m.run("dbUpdate_('_seasons', { seasonId: " + JSON.stringify(SA) + " }, { closedAt: new Date() }); dbUpdate_('_regions', { regionId: 'rg_uk' }, { closedAt: new Date() }); cacheClear_();");
c({ action: 'reopenLocation', kind: 'region', id: 'rg_uk' });
t.push(['re-opening a region re-opens its season', !row('_seasons', 'seasonId', SA).closedAt && !row('_regions', 'regionId', 'rg_uk').closedAt]);
let bad = 0;
t.forEach(([nm, ok]) => { if (!ok) bad++; console.log((ok ? '  ok  ' : '  FAIL ') + nm); });
console.log(bad ? 'reopenfix502: ' + bad + ' FAILED' : 'reopenfix502: all ' + t.length + ' passed');
process.exit(bad ? 1 : 0);
