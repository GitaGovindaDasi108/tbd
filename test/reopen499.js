/* b499 (Gita, 20 Dec 12:50 PM IST): re-opening an event fully re-opens it (its closed region and season too, so it
   is in searches again); the app's auto-close (practice) waits for NOTHING pending, and leaves reopened places alone. */
const m = require(__dirname + '/mini.js');
m.init();
const st = m.call({ action: 'getState' }).state, SA = st.activeSeason;
const c = (p) => { const r = m.call(Object.assign({ season: SA }, p)); if (!r.ok) throw new Error(p.action + ': ' + r.error); return r; };
const R = st.regions[0].regionId, WH = st.regions[0].whLoc;
const B = st.books.filter(b => !b.partnerId)[0].id;
c({ action: 'createEvent', eventId: 'ev_m', name: 'The Manor', regionId: R });
c({ action: 'createEvent', eventId: 'ev_s', name: 'Studio', regionId: R });
c({ action: 'createEvent', eventId: 'ev_o', name: 'Other open', regionId: st.regions[1] ? st.regions[1].regionId : R });
const t = [];
const row = (tbl, col, id) => m.ev('objectsOf_(' + JSON.stringify(tbl) + ').filter(function(x){return String(x.' + col + ')===' + JSON.stringify(id) + '})[0]');
// Close both events, the region, then the season (as Europe Tour '26 was).
c({ action: 'closeLocation', kind: 'event', id: 'ev_m', counts: {} });
c({ action: 'closeLocation', kind: 'event', id: 'ev_s', counts: {} });
c({ action: 'closeLocation', kind: 'region', id: R, counts: {} });
m.run("dbUpdate_('_seasons', { seasonId: " + JSON.stringify(SA) + " }, { closedAt: new Date() }); cacheClear_();");
t.push(['set up: event, region and season closed', !!row('_events', 'eventId', 'ev_m').closedAt && !!row('_regions', 'regionId', R).closedAt && !!row('_seasons', 'seasonId', SA).closedAt]);
c({ action: 'reopenLocation', kind: 'event', id: 'ev_m' });
t.push(['reopening The Manor opens it', !row('_events', 'eventId', 'ev_m').closedAt]);
t.push(['its region opens too', !row('_regions', 'regionId', R).closedAt]);
t.push(['its season opens too', !row('_seasons', 'seasonId', SA).closedAt]);
t.push(['the other event in the region stays closed', !!row('_events', 'eventId', 'ev_s').closedAt]);
// It is a transfer destination again.
const s2 = m.call({ action: 'getState', season: SA }).state;
t.push(['getState shows the season, region and event open', !(s2.seasons.find(x => x.seasonId === SA) || {}).closedAt
  && !(s2.regions.find(r => r.regionId === R) || {}).closedAt && !(s2.events.find(e => e.eventId === 'ev_m') || {}).closedAt]);
// Undo puts all three back.
const act = m.ev("objectsOf_('_activity').filter(function(a){return a.action==='reopenLocation'}).pop()");
const u = m.call({ action: 'undoActivity', season: SA, id: act.id });
t.push(['undo closes all three again (' + (u.error || 'ok') + ')', u.ok && !!row('_events', 'eventId', 'ev_m').closedAt && !!row('_regions', 'regionId', R).closedAt && !!row('_seasons', 'seasonId', SA).closedAt]);
c({ action: 'reopenLocation', kind: 'event', id: 'ev_m' });
// A plain reopen where nothing above is closed writes only the event row (and the one prop).
c({ action: 'closeLocation', kind: 'event', id: 'ev_o', counts: {} });
const before = m.ev("JSON.stringify(objectsOf_('_seasons'))");
c({ action: 'reopenLocation', kind: 'event', id: 'ev_o' });
t.push(['reopening an event under an open region changes no season', before === m.ev("JSON.stringify(objectsOf_('_seasons'))")]);

// Auto-close rules (server side, practice): the hourly look leaves a reopened event alone.
const sw = m.ev('autoCloseSweep_()');
t.push(['the hourly look does not close the reopened Manor', sw.events.indexOf('ev_m') < 0]);
t.push(['nor the reopened region', m.ev('autoCloseRegions_(' + JSON.stringify([R]) + ')').indexOf(R) < 0]);
// A finished event with cash still sitting there is not closed; once the cash leaves, it is.
c({ action: 'createEvent', eventId: 'ev_f', name: 'Finished', regionId: R });
c({ action: 'adjustStockBulk', location: WH, items: [{ bookId: B, delta: 5 }], override: true });
c({ action: 'transferMulti', moves: [{ from: WH, to: 'ev_f', bookId: B, qty: 1 }], movePrefix: 'Mt499' });
t.push(['books on the shelf: not finished', m.ev('autoCloseFind_(["ev_f"])').length === 0]);
c({ action: 'sell', saleId: 's_f1', location: 'ev_f', bookId: B, legs: [{ type: 'Cash', cur: st.regions[0].currencies ? String(st.regions[0].currencies[0] || 'USD') : 'USD', amt: 10 }] });
t.push(['sold out and paid, but its cash not yet given to Rasika: not finished (b605)', m.ev('autoCloseFind_(["ev_f"])').length === 0]);
c({ action: 'cashMoveAll', fromAcct: 'ev_f', toAcct: 'BANK' });
t.push(['…once given to Rasika, with nothing owed: finished', m.ev('autoCloseFind_(["ev_f"])').join() === 'ev_f']);
// Change still out at the event stops it.
m.run("changeRows_(); dbInsert_('_change', [{ id: 'chg1', ts: new Date(), amt: 5, cur: 'USD', source: 'BANK', sourceName: '', loc: 'ev_f', returnedAt: '', by: '' }]);");
t.push(['change still out at the event: not finished', m.ev('autoCloseFind_(["ev_f"])').length === 0]);

// Notifications (practice): an automatic close tells the leads; they approve or re-open.
c({ action: 'createEvent', eventId: 'ev_n', name: 'Notice Fair', regionId: R });
c({ action: 'closeLocation', kind: 'event', id: 'ev_n', counts: {}, auto: true });
const nt = who => m.ev('noticesFor_(' + JSON.stringify(who) + ', "", "")').filter(n => n.kind === 'autoclosed');
const EL = { role: 'seller', eventLead: true, eventIds: ['ev_n'], eventId: 'ev_n' }, SEL = { role: 'seller', eventIds: ['ev_n'], eventId: 'ev_n' };
const RL = { role: 'coordinator', regionId: R, regionIds: [R] }, INV = { role: 'coordinator', regionId: R, regionIds: [R], inventory: true };
t.push(['the Event Lead is told (' + ((nt(EL)[0] || {}).text || '') + ')', nt(EL).length === 1]);
t.push(['the Regional Lead and Universal are told', nt(RL).length === 1 && nt({ role: 'admin' }).length === 1]);
t.push(['a plain seller and the inventory team are not', nt(SEL).length === 0 && nt(INV).length === 0]);
let r = m.call({ action: 'autoCloseAnswer', season: SA, id: 'ev_n', answer: 'ok' });
t.push(['Approve: the close stands and the notice goes (' + (r.error || 'ok') + ')', r.ok && !!row('_events', 'eventId', 'ev_n').closedAt && nt(RL).length === 0]);
c({ action: 'reopenLocation', kind: 'event', id: 'ev_n' });
m.run("propSet_('acReopened', '{}')");
c({ action: 'closeLocation', kind: 'event', id: 'ev_n', counts: {}, auto: true });
r = m.call({ action: 'autoCloseAnswer', season: SA, id: 'ev_n', answer: 'reopen' });
t.push(['Re-open: the event opens fully (' + (r.error || 'ok') + ')', r.ok && !row('_events', 'eventId', 'ev_n').closedAt && nt(RL).length === 0]);
t.push(['…and the app never closes it again (closed by hand only)', m.ev('autoCloseFind_(["ev_n"])').length === 0]);
// A region closing by itself: its Regional Lead hears, an Event Lead does not.
c({ action: 'closeLocation', kind: 'region', id: R, counts: {}, auto: true });
t.push(['region closes by itself: the Regional Lead is told, not an Event Lead', nt(RL).some(n => n.id === R) && !nt(EL).some(n => n.id === R)]);
const u2 = m.call({ action: 'autoCloseAnswer', season: SA, id: R, answer: 'ok', by: 'x' });
t.push(['the Regional Lead may approve it', u2.ok]);

// Seasons (practice): close by themselves once every region is closed; the Season Lead and higher hear.
const SL = { role: 'coordinator', seasonLead: true, seasonId: SA, regionIds: st.regions.map(x => x.regionId) };
c({ action: 'createRegion', regionId: 'rg_z', whLoc: 'wh_z', name: 'Zagreb', currencies: 'EUR' });
t.push(['a season with a region still open does not close', m.ev('autoCloseSeasons_(' + JSON.stringify([SA]) + ')').length === 0]);
m.run("objectsOf_('_inventory').forEach(function(i){ if (Number(i.qty)) dbUpdate_('_inventory', { location: i.location, bookId: i.bookId }, { qty: 0 }); }); cacheClear_();");
m.run("objectsOf_('_regions').forEach(function(r){ if (String(r.seasonId)===" + JSON.stringify(SA) + " && !r.closedAt) dbUpdate_('_regions', { regionId: r.regionId }, { closedAt: new Date() }); }); cacheClear_();");
const sc = m.ev('autoCloseSeasons_(' + JSON.stringify([SA]) + ')');
t.push(['every region closed: the season is finished (' + sc + ')', sc.join() === SA]);
r = m.call({ action: 'closeSeason', season: SA, seasonId: SA, auto: true });
t.push(['it closes automatically (' + (r.error || 'ok') + ')', r.ok && !!row('_seasons', 'seasonId', SA).closedAt]);
t.push(['the Season Lead and Universal are told; a Regional Lead is not', nt(SL).some(n => n.id === SA) && nt({ role: 'admin' }).some(n => n.id === SA) && !nt(RL).some(n => n.id === SA)]);
r = m.call({ action: 'autoCloseAnswer', season: SA, id: SA, answer: 'reopen' });
t.push(['Re-open opens the season (' + (r.error || 'ok') + ')', r.ok && !row('_seasons', 'seasonId', SA).closedAt]);
t.push(['…and the app never closes it again', m.ev('autoCloseSeasons_(' + JSON.stringify([SA]) + ')').length === 0]);
t.push(['Global Level never closes by itself', m.ev('autoCloseSeasons_(["HQ"])').length === 0]);

let bad = 0;
t.forEach(([n, ok, why]) => { if (!ok) bad++; console.log((ok ? '  ok  ' : '  FAIL ') + n + (ok || !why ? '' : ' — ' + why)); });
console.log(bad ? 'reopen499: ' + bad + ' FAILED' : 'reopen499: all ' + t.length + ' passed');
process.exit(bad ? 1 : 0);
