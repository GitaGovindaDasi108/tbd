/**
 * TRANSCENDENTAL BOOK SALES — Google Apps Script backend
 * ------------------------------------------------------
 * The Sheet is the database. The HTML page is the only UI.
 *
 * SETUP (once):
 *   1. Create a Google Sheet.
 *   2. Extensions -> Apps Script. Delete any code, paste ALL of this file.
 *   3. Run `initialize` once (pick it in the toolbar, Run, approve the prompt).
 *      This builds the hidden data sheets AND installs the 1-minute sheet-sync
 *      trigger. You only ever need to run it once per Sheet.
 *   4. Deploy -> New deployment -> "Web app".
 *        Execute as: Me          Who has access: Anyone
 *      Copy the /exec URL into config.js (NOT index.html).
 *   5. After changing this code: Deploy -> Manage deployments -> pencil icon ->
 *      Version: New version -> Deploy. This KEEPS the same URL and keeps all data.
 *      Never use "New deployment" for an update — that makes a second URL.
 *
 * A second warehouse = a new Sheet + a new deployment + its own config.js.
 *
 * SPEED NOTES (why this version is much faster than the first):
 *   - Reads are served from CacheService, so the 15-second poll from 7 devices
 *     no longer re-reads the whole Sheet 28 times a minute.
 *   - Writes only touch the tiny hidden data sheets. They no longer rebuild the
 *     human-readable tabs, which is what made every sale take several seconds.
 *   - The readable tabs are rebuilt by a background trigger once a minute, and
 *     only for the locations that actually changed.
 */

/* ============================ CONFIG ============================ */

var WAREHOUSE = 'WAREHOUSE';            // the id of the FIRST region's warehouse, kept as a
                                        // literal so its old data stays valid. Only an id:
                                        // there is no default warehouse (see homeWarehouse_).
/* Global Level: the level above every season. It keeps its own warehouse (books
   straight from the printer, in India) and sells like a region, so it IS a
   region record — one that lives in a "season" of its own, HQ_ID, and so is
   never counted inside any tour. Opening it shows every season's totals. */
var HQ_ID     = 'HQ';
var HQ_REGION = 'rg_hq';
var HQ_WH     = 'wh_hq';
/* b394 (Gita, 13 Dec): the top level is "Global Level", its warehouse "Delhi Warehouse". */
var HQ_NAME = 'Global Level', HQ_WH_NAME = 'Delhi Warehouse (Global)';   // b470
var HQ_OLD_NAMES_ = { 'Earthly HQ': 1, 'Global HQ (Delhi)': 1 };
var SEASON    = 'SEASON';               // the whole tour: every region rolled up together
var SUMMARY   = 'SUMMARY';              // synthetic key: the cross-everything aggregator tab
var RATE_PLN_PER_USD = 3.79;            // fallback: 3.79 PLN = 1 USD (used only if the live fetch fails)
var RATE_EUR_PER_USD = 0.87;            // fallback: 0.87 EUR = 1 USD

// Live exchange rates, resolved once per execution. Fetched from Frankfurter
// (free, no key, European Central Bank data), cached for six hours so we are not
// hitting the network on every request, and falling back to the constants above
// if anything goes wrong — the app must never break because a rate lookup did.
var _fxMemo = null;
// Try several free rate providers in turn; return the first that answers with
// sensible PLN and EUR figures. Each returns { plnPerUsd, eurPerUsd, asOf }.
/* Live FX, base USD, for whatever currencies the season actually uses — the set
   grows as regions are added (MKD, GBP, INR ...), so we ask for them by name
   rather than assuming PLN/EUR. Returns { RATES:{CUR: perUsd}, live, asOf }. */
function fxProviders_(wanted) {
  var list = (wanted || []).filter(function (c) { return c !== 'USD'; });
  var q = list.join(',');
  // The widest source first: one request returns about 160 currencies, so a
  // region can be priced in any of them before it has made a sale.
  return [
    // open.er-api.com — free, no key, very wide currency coverage (MKD, INR ...).
    function () {
      var d = fxGet_('https://open.er-api.com/v6/latest/USD');
      if (d && d.rates) return { rates: d.rates, asOf: String(d.time_last_update_utc || '').slice(0, 16) };
      return null;
    },
    // Frankfurter — ECB data. Major currencies only; the fallback.
    function () {
      if (!q) return { rates: {}, asOf: '' };
      var d = fxGet_('https://api.frankfurter.app/latest?from=USD&to=' + encodeURIComponent(q));
      if (d && d.rates) return { rates: d.rates, asOf: String(d.date || '') };
      return null;
    }
  ];
}
function fxGet_(url) {
  var resp = UrlFetchApp.fetch(url, { muteHttpExceptions: true, validateHttpsCertificates: true });
  if (resp.getResponseCode() !== 200) return null;
  return JSON.parse(resp.getContentText());
}

function getRates_() {
  /* A closed season keeps the rates of the day it closed, so its dollar
     figures stop moving — on screen and in its spreadsheets alike. */
  try {
    var ss = seasonById_(activeSeasonId_());
    if (ss && ss.closedAt && ss.frozenRates) {
      var fr = JSON.parse(ss.frozenRates);
      if (fr && fr.RATES) { fr.frozen = true; fr.live = false; return fr; }
    }
  } catch (e) {}
  if (_fxMemo) return _fxMemo;
  var wanted = allCurrencies_();
  var key = 'fx_v4_' + wanted.join('-');
  try {
    var hit = tempGet_(key);
    if (hit) { var c = JSON.parse(hit); if (c && c.live) { _fxMemo = c; return _fxMemo; } }
  } catch (e) {}

  var need = wanted.filter(function (c) { return c !== 'USD'; });
  var live = null;
  var providers = fxProviders_(wanted);
  for (var i = 0; i < providers.length && !live; i++) {
    try {
      var got = providers[i]();
      if (!got || !got.rates) continue;
      // Only accept a provider that covers EVERY currency in use — a partial
      // answer would silently value some collections at zero.
      var rates = { USD: 1 }, ok = true;
      need.forEach(function (c) { if (!(Number(got.rates[c]) > 0)) ok = false; });
      /* Keep every rate it returned, not only those in use. Keeping just the
         in-use ones meant a NEW region's currency had no rate at all, so the
         price calculator in the region dialog came out blank — it worked in
         Europe Tour only because those currencies happened to be in use. */
      Object.keys(got.rates).forEach(function (c) {
        var v = Number(got.rates[c]);
        if (v > 0) rates[String(c).toUpperCase()] = v;
      });
      if (ok) live = { RATES: rates, live: true, asOf: got.asOf || '' };
    } catch (e) { /* try the next provider */ }
  }

  if (live) {
    tempPut_(key, JSON.stringify(live), 6 * 3600);
    _fxMemo = live;
    return _fxMemo;
  }
  // Offline: fall back to the built-in figures for the currencies we know, and
  // 0 for any we don't (better an obvious zero than a silently wrong number).
  var fb = { USD: 1, PLN: RATE_PLN_PER_USD, EUR: RATE_EUR_PER_USD };
  var out = { USD: 1 };
  need.forEach(function (c) { out[c] = fb[c] || 0; });
  _fxMemo = { RATES: out, live: false, asOf: '' };
  return _fxMemo;
}
/** How many units of `cur` equal one USD. */
function perUsd_(cur) {
  var r = getRates_().RATES || {};
  var v = Number(r[String(cur || '').toUpperCase()]);
  return v > 0 ? v : 0;
}

function plnPerUsd_() { return perUsd_('PLN') || RATE_PLN_PER_USD; }
function eurPerUsd_() { return perUsd_('EUR') || RATE_EUR_PER_USD; }

// cat: 'big'  = the large-format titles (150 PLN / 35 EUR / 40 USD)
//      'aotm' = Adventures
var BOOKS = [
  { id: 'sr_en',  name: 'Sri Radha (English)',    cat: 'big',  usd: 40, pln: 150, eur: 35 },
  { id: 'we_en',  name: 'Western (English)',      cat: 'big',  usd: 40, pln: 150, eur: 35 },
  { id: 'ea_en',  name: 'Eastern (English)',      cat: 'big',  usd: 40, pln: 150, eur: 35 },
  { id: 'go_en',  name: 'Govardhana (English)',   cat: 'big',  usd: 40, pln: 150, eur: 35 },
  { id: 'sr_ru',  name: 'Sri Radha (Russian)',    cat: 'big',  usd: 40, pln: 150, eur: 35 },
  { id: 'we_ru',  name: 'Western (Russian)',      cat: 'big',  usd: 40, pln: 150, eur: 35 },
  { id: 'ea_ru',  name: 'Eastern (Russian)',      cat: 'big',  usd: 40, pln: 150, eur: 35 },
  { id: 'go_ru',  name: 'Govardhana (Russian)',   cat: 'big',  usd: 40, pln: 150, eur: 35 },
  { id: 'adv_en', name: 'Adventures (English)',   cat: 'aotm', usd: 15, pln: 55,  eur: 13 }
];

/* Gift stays last: it is not really a way of paying, it is the absence of one,
   and it reads oddly in the middle of a list of methods. */
var PAY_TYPES = ['Cash', 'Card', 'Zelle', 'PayPal', 'Wise', 'Other', 'Gift'];
/* The tour's own payment types as they are called now: a built-in one can be
   renamed (b358, Gita: "I need to be able to edit payment type names"),
   kept in _meta payRename { built-in name: name now }. */
function tourPayTypes_() {
  var ren = {};
  try { ren = JSON.parse(String(getMeta_('payRename', '') || '{}')) || {}; } catch (e) { ren = {}; }
  var out = [];
  PAY_TYPES.forEach(function (t) { var n = String(ren[t] || t); if (out.indexOf(n) < 0) out.push(n); });
  return out;
}

var SALES_HEADERS = ['saleId','ts','location','type','bookId','qty',
  'p1type','p1cur','p1amt','p2type','p2cur','p2amt',
  'pending','paid','name','phone','comments','delivered','dsource','dueamt','duecur','bundle',
  'soldBy','changeamt','changecur',
  /* What actually landed in the account, in USD, for a digital payment.
     A transfer arrives already converted and skimmed of fees, so the app uses
     this figure instead of estimating one from an exchange rate. */
  'usdActual',
  /* A pre-order another region delivers: which region is asked (any season),
     the shelf the copy came off, and when — and which region declined it. */
  'fulfilBy','fulfilLoc','fulfilAt','fulfilDeclined',
  /* A third payment and beyond (rare), as JSON: [{type,cur,amt}, …]. The first
     two keep their own columns so the sheets read as before. */
  'pmore',
  /* The shelf a delivered pre-order's copy came off, so deleting the sale puts
     it back there rather than on some default warehouse. */
  'dfrom',
  /* Who made the sale, by sign-in (b223): their Google address. soldBy is the
     name shown; this one stays the same when they rename themselves, so "My
     sales" and Sales by seller still add up. Empty on a link (self-declared). */
  'soldById',
  /* Who last changed it, when that was not the seller (b258): the sale stays
     the seller's; this is only the note that someone else edited it. */
  'editedBy',
  /* Uncategorized sales (b293): the number of books is an estimate. */
  'est',
  /* Uncategorized sales (b295): how many of the books were Adventures; qty
     holds the Big Books. */
  'aqty',
  /* Uncategorized sales (b299): the Adventures' own estimate tick; est is the
     Big Books'. Empty on older records, where est covered both. */
  'aest',
  /* A discount (b416, Gita): how much below the price the book was sold, in the
     sale's own currency (p1cur), so a lower price is not taken for a donation
     or an unexplained gap. Empty = none. */
  'disc',
  /* The buyer's email (b462), from a pre-order spreadsheet. */
  'email',
  /* Who handed a pre-order's copy over (b570). */
  'deliveredBy'];

// Sheet theme — mirrors the colors used in index.html.
var TH = {
  plum:   '#3B2A46',
  gold:   '#E9CE86',
  goldD:  '#B8862F',
  cream:  '#FBF6EC',
  paper:  '#FFFDF8',
  paper2: '#FFF8EC',
  line:   '#EBDFC8',
  ink:    '#2A2230',
  muted:  '#7A6E63',
  green:  '#2E7D4F',
  clay:   '#C0392B',
  saffron:'#C4661A'
};

/* ============================ ROUTING ============================ */

/* A revision number changes on every write. Devices poll this instead of
   pulling the whole state, so "nothing has changed" costs one property read. */
function getRev_() {
  var v = propGet_('rev');
  return v ? Number(v) : 0;
}
function bumpRev_() {
  var n = getRev_() + 1;
  propSet_('rev', String(n));
  return n;
}

function doGet(e)  { return handle(e); }
/* Which build of this script is actually running.

   Pasting Code.gs is not enough: the web app keeps serving the last deployed
   version until you make a NEW VERSION. The app shows this next to its own
   build number, so a half-finished deployment is visible at a glance instead
   of looking like a bug. */
var SERVER_BUILD = 'b683';

/* Are the readable spreadsheets made HERE? Yes on Google. On the Cloudflare
   server (server/, Phase 2) the records live in its database and the
   spreadsheets are still made by Google, so it sets this false: nothing that
   builds or tidies a spreadsheet runs there. */
var REPORTS_HERE_ = true;

function doPost(e) { return handle(e); }

/* Requests carry a one-off id so a repeat cannot be applied twice.

   Apps Script occasionally answers a perfectly good write with something the
   app cannot read — a redirect or an error page rather than JSON. The write has
   happened; the app just cannot tell. Pressing the button again then did the
   work a second time. Now the second attempt is recognized and given the
   original answer back, so a retry is always safe. */
function opSeen_(opId) {
  if (!opId) return null;
  return tempGet_('op_' + opId);
}
function rememberOp_(opId, reply) {
  if (!opId) return;
  // Ten minutes is far longer than anyone keeps pressing a button.
  // Six hours — the most the cache allows — so a save re-sent long after a
  // closed page is still recognized rather than applied a second time.
  tempPut_('op_' + opId, reply, 21600);
}

/* Who is asking, when the Cloudflare server already knows (b222: people
   signed in with a role). The server sets it just before handing over one
   request, and it is used up by that request — so nothing a request carries
   can claim it, and it never outlives its request. On Google nobody sets it. */
var _trustedWho = null;
function setTrustedWho_(w) {
  _trustedWho = w || null;
  // The app's own work (auto-close, the pre-order sheet) is nobody's to ↶ (b539).
  if (w && !w.email && /^(The app|Pre-order sheet|Read only)$/.test(String(w.name || ''))) { _undoKey = ''; _realBy = null; }
}
/* b658 (Gita, 28 Dec: "I need an app developr override where I can actually operate as another user ... I need the app
   to record it as if Sri Kunda did it"; and "yes" to keeping a note of who really entered it, for App Developers only):
   while an App Developer acts as someone, the Cloudflare server names the App Developer here. Every record is the other
   person's; each Activity Log row written also keeps, in columns of its own, who really entered it (the row is written
   anyway, so nothing extra is). Only App Developers are ever sent it. */
var _realBy = null, _realRows = 0;
function setRealBy_(email, name) { _realBy = email ? { email: String(email).toLowerCase(), name: String(name || '').slice(0, 60) } : null; _realRows = 0; }
function realStamp_(rows) {
  dbAddCols_('_activity', ['realBy', 'realName']);
  rows.forEach(function (r) { if (r) { r.realBy = _realBy.email; r.realName = _realBy.name; } });
  _realRows += rows.length;
}
/* A change that leaves no Activity Log row of its own (a message in a call for help) still gets one, hidden from the
   log, so nothing done as someone else is without its note. */
function realNote_(action, season) {
  if (!_realBy || _realRows || /^(rcDraft|saveCloseDraft|supportSeen)$/.test(action)) return;   // drafts are not changes yet
  activitySheet_(); dbAddCols_('_activity', ACTIVITY_HEADERS);
  dbInsert_('_activity', { id: 'A' + Utilities.getUuid().replace(/-/g, '').slice(0, 10), ts: new Date(),
    season: String(season || ''), who: _cashBy || '', action: String(action || ''),
    text: { supportMsg: 'Wrote in a call for help', supportCatsSet: 'Changed who helps with what', lowStockSet: 'Changed the low stock alerts' }[action] || 'A change (' + action + ')',
    locs: '', regions: '', moves: '', undo: '', undoneAt: '', undoneBy: '', parts: '', undoneParts: '',
    jrn: '', quiet: '1', redo: '', whoKey: _undoKey });
}
/* What App Developers did while acting as someone, newest first (App Developers only; the server checks). */
function realList_() {
  if (!dbHas_('_activity')) return [];
  return objectsOf_('_activity').filter(function (r) { return r && r.id && String(r.realBy || ''); }).reverse().slice(0, 200)
    .map(function (r) { return { id: String(r.id), ts: r.ts, who: String(r.who || ''), real: String(r.realName || r.realBy),
      text: hqWhText_(stockEntryText_(r)), undone: !!r.undoneAt }; });
}
/* b539 (Gita, 22 Dec: everyone, every permission level, has ↶ ↷, and they
   ONLY undo/redo what that one person did, App Developers included): the
   signed-in person's own address, set by the Cloudflare server before
   "View as" changes who the request acts as. Each Activity Log line keeps
   it (whoKey), and ↶ ↷ match on it, never on a display name. */
var _undoKey = '';
function setUndoKey_(k) { _undoKey = String(k || ''); }
function undoMine_(r) {
  if (!_undoKey || !r) return false;
  // b658: acting as someone, ↶ ↷ reach only what this App Developer did as them, never what they did themselves.
  if (_realBy && String(r.realBy || '') !== _realBy.email) return false;
  var k = String(r.whoKey || '');
  if (k) return k === _undoKey;
  // Lines written before b539 carry only a name: a signed-in person's own name still matches.
  var me = String(_cashBy || '');
  // (b547: only in the plain app; Training and View as start with nothing before b547 to reach.)
  return _undoKey.indexOf('e:') === 0 && _undoKey.indexOf('|') < 0 && !!me && String(r.who || '') === me &&
    !/^(main app|coordinator link|seller link|The app|Pre-order sheet|Read only|Expenses|reimbursement link)$/.test(me);
}

/* Every place, for the server's people-and-roles rules (b222): which season a
   region is in, which region an event is in, and whether each is closed —
   a role ends when its place closes. Global Level is left out: only Universal
   reaches it. Event keys are included for emergency links; the server hands
   one out only to someone allowed to make it. */
function placesForAuth_() {
  var seasons = seasonsAll_().map(function (x) {
    return { id: String(x.seasonId), name: String(x.name || ''), closed: !!x.closedAt };
  });
  var regions = objectsOf_('_regions').filter(function (r) {
    return r && r.regionId && String(r.regionId) !== HQ_REGION && String(r.seasonId || '') !== HQ_ID;
  }).map(function (r) {
    return { id: String(r.regionId), name: String(r.name || ''), seasonId: String(r.seasonId || ''), closed: !!r.closedAt };
  });
  var events = objectsOf_('_events').filter(function (e) { return e && e.eventId; }).map(function (e) {
    return { id: String(e.eventId), name: String(e.name || ''), regionId: String(e.regionId || ''),
             closed: !!e.closedAt, key: String(e.key || '') };
  });
  return { seasons: seasons, regions: regions, events: events };
}

/* What the expenses need to know about the tour (b238, server/src/expenses.js):
   each region's currencies, every payment type the tour takes and the currency
   each arrives in, and every payment still owed, in every season — for the
   Finance To do. Read-only. */
function financeFacts_() {
  var seasonName = {}, regs = {}, evs = {}, whOf = {}, types = {};
  seasonsAll_().forEach(function (s) { seasonName[s.seasonId] = s.name; });
  tourPayTypes_().forEach(function (t) { types[t] = 1; });
  objectsOf_('_regions').forEach(function (r) {
    if (!r || !r.regionId) return;
    regs[String(r.regionId)] = { id: String(r.regionId), name: String(r.name || ''), seasonId: String(r.seasonId || ''),
      currencies: parseCurList_(r.currencies), whLoc: String(r.whLoc || '') };
    if (r.whLoc) whOf[String(r.whLoc)] = String(r.regionId);
    parsePayList_(r.payTypes).forEach(function (t) { types[t] = 1; });
  });
  objectsOf_('_events').forEach(function (e) {
    if (!e || !e.eventId) return;
    evs[String(e.eventId)] = { id: String(e.eventId), name: String(e.name || ''), regionId: String(e.regionId || '') };
    parsePayList_(e.payTypes).forEach(function (t) { types[t] = 1; });
  });
  var pending = [];
  objectsOf_('_sales').forEach(function (s) {
    if (!s || !s.saleId || isPaid_(s)) return;
    var loc = String(s.location || ''), ev = evs[loc];
    var reg = regs[ev ? ev.regionId : (whOf[loc] || '')];
    if (!reg) return;                                // a place since deleted
    var b = bookById_(String(s.bookId || ''));
    pending.push({ saleId: String(s.saleId), ts: s.ts instanceof Date ? s.ts.toISOString() : String(s.ts || ''),
      seasonId: reg.seasonId, season: seasonName[reg.seasonId] || '', regionId: reg.id, region: reg.name, eventId: ev ? String(ev.id) : '',
      place: ev ? ev.name : reg.name + ' (Warehouse)', name: String(s.name || ''), phone: String(s.phone || ''),
      book: b ? String(b.name || '') : String(s.type || ''), qty: Number(s.qty) || 1,
      soldBy: String(s.soldBy || ''), owed: outstanding_(s) });
  });
  // Consignment groups, for "Belongs to" on an expense (a group's cost comes off what it is owed).
  var partners = partnersAll_().map(function (p) { return { id: p.partnerId, name: p.name, regionId: p.regionId, eventId: p.eventId || '' }; });
  return { regions: regs, events: evs, payTypes: Object.keys(types), payTypeCur: payTypeCurrencies_(), pending: pending,
           partners: partners, categories: COST_CATEGORIES.slice() };
}

/* An expense in dollars (b265, Gita 2026-10-20): the exact dollars when they
   were given, else at the rate on the day of the expense (looked up when it
   was saved), else, for one saved before b265 or with no rate found, at the
   place's own rates as before. */
function expUsd_(x, loc) {
  var cur = String(x.cur || '').toUpperCase(), amt = Number(x.amt) || 0;
  if (cur === 'USD') return amt;
  if (Number(x.usdAmt) > 0) return Number(x.usdAmt);
  var day = null; try { day = x.usdDay ? JSON.parse(String(x.usdDay)) : null; } catch (e) { day = null; }
  if (day && Number(day.rate) > 0) return amt * Number(day.rate);
  return loc ? toUsdAt_(x.amt, x.cur, loc) : toUSD_(amt, cur);
}

/* The finance section's figures (b238): every sale and every expense, in every
   season, as plain rows the page adds up any way it is asked — by season,
   region, event, title, language, seller, payment type, month... Dollars at
   each place's own rates (a closed season's frozen ones), dollars received
   where entered, exactly as the totals elsewhere. Read-only. */
function financeData_() {
  var seasons = seasonsOrdered_().map(function (s) { return { id: s.seasonId, name: s.name, closed: !!s.closedAt }; });
  var regs = {}, evs = {}, whOf = {}, partners = {};
  /* In the app's own order (b254): each season's regions as regionsOrdered_
     puts them (their sort, then as created, closed ones last A to Z), and the
     events as eventsOrdered_ does, so Finance never lists them differently. */
  seasons.forEach(function (se) {
    if (se.id === HQ_ID) return;
    regionsOrdered_(se.id).forEach(function (r) {
      if (!r || !r.regionId || String(r.regionId) === HQ_REGION) return;
      regs[String(r.regionId)] = { id: String(r.regionId), name: String(r.name || ''), seasonId: se.id,
        whLoc: String(r.whLoc || ''), closed: !!r.closedAt };
      if (r.whLoc) whOf[String(r.whLoc)] = String(r.regionId);
    });
  });
  eventsOrdered_().forEach(function (e) {
    if (!e || !e.eventId || !regs[String(e.regionId || '')]) return;
    evs[String(e.eventId)] = { id: String(e.eventId), name: String(e.name || ''), regionId: String(e.regionId || ''), closed: !!e.closedAt };
  });
  partnersAll_().forEach(function (p) { partners[p.partnerId] = p.name; });
  var day = function (v) {
    var d = v instanceof Date ? v : new Date(v);
    return isNaN(d.getTime()) ? '' : Utilities.formatDate(d, Session.getScriptTimeZone(), 'yyyy-MM-dd');
  };
  var where = function (loc) {
    loc = String(loc || '');
    var ev = evs[loc], rid = ev ? ev.regionId : (whOf[loc] || (regs[loc] ? loc : ''));
    return rid ? { r: rid, e: ev ? ev.id : '', s: regs[rid].seasonId } : null;
  };
  var r2 = function (n) { return Math.round(n * 100) / 100; };
  var BC = bookCostCalc_();                           // b320: what each book sold cost (practice)
  var sales = [], subTag = subRegionsGet_().sales;   // b289: warehouse sales' sub-regions
  objectsOf_('_sales').forEach(function (s) {
    if (!s || !s.saleId) return;
    var w = where(s.location);
    if (!w) return;                                   // a place since deleted
    var b = s.bookId ? bookById_(String(s.bookId)) : null;
    var type = String(s.type || 'SALE'), got = received_(s);
    // Uncategorized sales (b293): their books are Big Books, under one title of their own.
    if (type === 'UNCAT') b = { id: 'uncat', name: 'Uncategorized sales', cat: 'big' };
    var f = saleFactor_(s), gross = 0, cur = {}, cu = {}, pays = {}, legN = 0, giftN = 0, other = 0;
    eachLeg_(s, function (l) {
      legN++; if (l.type === 'Gift') giftN++;
      if (!l.amt || l.type === 'Gift') return;
      if (String(l.cur).toUpperCase() !== 'USD') other = 1;
      var u = legTruthUsd_(s, l, f);
      gross += u;
      pays[l.type] = 1;
      if (got) { cur[l.cur] = r2((cur[l.cur] || 0) + l.amt); cu[l.cur] = (cu[l.cur] || 0) + u; }
    });
    var pend = dueUsd_(s);
    sales.push({ id: String(s.saleId), d: day(s.ts), s: w.s, r: w.r, e: w.e, k: isShipFee_(s) ? 'SHIP' : type,
      b: b ? String(b.id) : '', t: b ? String(b.name || '') : '', c: b ? String(b.cat || '') : '',
      q: type === 'UNCAT' ? (Number(s.qty) || 0) : (type === 'SALE' || type === 'PREORDER') && s.bookId ? (Number(s.qty) || 1) : 0,
      g: legN > 0 && giftN === legN ? 1 : 0,          // a gift: every leg of it is Gift (as the app's isGift)
      by: String(s.soldBy || ''), pay: Object.keys(pays), con: isPartnerSale_(s) ? (partners[partnerOfBook_(String(s.bookId))] || 'Consignment') : '',
      gu: r2(got ? gross : 0), pu: r2(pend), cur: cur,
      // b267: the dollars each currency counted for, so "dollars received" can replace them; and hand-entered dollars, which stay.
      cu: cu, ua: usdActualIn_(s.usdActual) !== '' ? 1 : 0,
      // b269: its dollars are worked out from a rate (shown with ~), not money counted in dollars.
      ue: other && usdActualIn_(s.usdActual) === '' ? 1 : 0,
      u: w.e ? '' : String(subTag[String(s.bundle || '')] || subTag[String(s.saleId)] || '') });
    // b295: the Adventures among uncategorized sales' books.
    if (type === 'UNCAT' && Number(s.aqty) > 0) sales[sales.length - 1].qa = Number(s.aqty);
    // b392 (Gita): what is still owed, in the currencies it is owed in.
    if (pend > 0.004) {
      var pc = {};
      outstanding_(s).forEach(function (o) { var c = String(o.cur || '').toUpperCase(); if (c) pc[c] = r2((pc[c] || 0) + o.amt); });
      sales[sales.length - 1].pc = pc;
    }
  });
  var expenses = [];
  objectsOf_('_expenses').forEach(function (x) {
    if (!x || !x.id) return;
    var w = where(x.location), s = w ? w.s : String(x.seasonId || '');
    var loc = w ? (w.e || regs[w.r].whLoc) : '';
    expenses.push({ id: String(x.id), d: String(x.date || day(x.ts)), s: s, r: w ? w.r : '', e: w ? w.e : '',
      cat: String(x.category || 'Other') + (String(x.category || 'Other') === 'Other' && x.catOther ? ': ' + String(x.catOther) : ''),
      kind: String(x.kind || 'record'), st: String(x.status || ''),
      who: String(x.forName || x.byName || ''), con: x.partnerId ? (partners[String(x.partnerId)] || 'Consignment') : '',
      cur: String(x.cur || ''), amt: Number(x.amt) || 0, usd: r2(expUsd_(x, loc)), usdExact: Number(x.usdAmt) > 0 || String(x.cur || '').toUpperCase() === 'USD' ? 1 : 0 });
    if (BC.al[String(x.id)]) bcSplit_(expenses, BC.al[String(x.id)], where, regs, evs, seasons);
  });
  var list = function (o) { return Object.keys(o).map(function (k) { return o[k]; }); };
  return { seasons: seasons, regions: list(regs), events: list(evs), sales: sales, expenses: expenses };
}

/* A book cost's expense, shared out over the places holding its copies (b321):
   its own row keeps the share where it was logged, and each other place gets
   a row of its own (id "<expense>@<place>", `of` the expense) with its share.
   Every row carries its History, signed for that place: `bw` the whole bill
   on the expense's own row, `bh` [{d, k, n, w, u, a}], w the other place. */
function bcSplit_(expenses, A, where, regs, evs, seasons) {
  var row = expenses[expenses.length - 1], r2 = function (n) { return Math.round(n * 100) / 100; };
  var fu = A.u0 > 0 ? row.usd / A.u0 : 0, fa = A.a0 > 0 ? row.amt / A.a0 : 0;
  var sName = {}; seasons.forEach(function (x) { sName[x.id] = x.name; });
  var name = function (p) {
    if (p === HQ_WH) return HQ_WH_NAME;
    if (evs[p]) return evs[p].name;
    var w = where(p);
    return w && regs[w.r] ? regs[w.r].name : p;
  };
  var day = function (t) { return t ? Utilities.formatDate(new Date(t), Session.getScriptTimeZone(), 'yyyy-MM-dd') : row.d; };
  var hist = function (p) {
    var h = p === A.own ? [{ d: row.d, k: 'orig', n: A.n0 || 0, w: '', u: r2(A.u0 * fu), a: r2(A.a0 * fa) }] : [];
    A.h.forEach(function (e) {
      var sg = e.from === p ? -1 : e.to === p ? 1 : 0;
      if (!sg) return;
      h.push({ d: day(e.t), k: e.k, n: e.n, w: e.k === 'ref' ? '' : name(sg < 0 ? e.to : e.from), u: r2(sg * e.u * fu), a: r2(sg * e.a * fa) });
    });
    return h;
  };
  var own = A.at[A.own] || { u: 0, a: 0 };
  row.bw = { u: row.usd, a: row.amt };
  row.usd = r2(own.u * fu); row.amt = r2(own.a * fa); row.bh = hist(A.own);
  // b329: the copies each card's share is for (bn), of the bn0 printed, and the place's own name (pn).
  row.bn = Math.max(0, Math.round(own.n || 0)); row.bn0 = A.n0 || 0; row.pn = name(A.own);
  Object.keys(A.at).forEach(function (p) {
    if (p === A.own) return;
    var c = A.at[p];
    if (!(Math.abs(c.u) > 0.004 || Math.abs(c.a) > 0.004)) return;
    var w = p === HQ_WH ? null : where(p), h = hist(p);
    var r = {}; Object.keys(row).forEach(function (k) { r[k] = row[k]; });
    delete r.bw;
    r.id = row.id + '@' + p; r.of = row.id;
    if (r.kind === 'reimburse') { r.kind = 'record'; r.st = 'recorded'; }   // a cost here, paid back once, on the bill itself
    r.usd = r2(c.u * fu); r.amt = r2(c.a * fa); r.bh = h; r.bn = Math.max(0, Math.round(c.n || 0)); r.pn = name(p);
    r.d = h.length ? h[0].d : row.d;
    if (w) { r.s = w.s; r.r = w.r; r.e = w.e; } else { r.s = HQ_ID; r.r = ''; r.e = ''; }
    // Where it sits, as the expenses list names places.
    r.loc = w ? (w.e || w.r) : HQ_REGION; r.rg = w ? w.r : HQ_REGION;
    r.pl = p === HQ_WH ? 'Global Level' : [w && w.e ? evs[w.e].name : '', w ? regs[w.r].name : '', w ? sName[w.s] : ''].filter(String).join(' · ');
    expenses.push(r);
  });
}

/* ---- What each book cost (b320, practice first; Gita, 2026-10-29) ----
   A printing's cost is shared over the copies it made, and every shipment's
   cost over the copies that travelled on it, by each title's weight. The cost
   rides on the copies wherever they go, so a sale knows what its book cost
   and Net counts the books sold, not the bills.

   The app counts copies per shelf, not single books, so the cost is kept as
   batches per shelf ("142 at 1,097.92 ₹", "10 at 361.22 ₹"), the oldest used
   first. Nothing is stored: the batches are worked out afresh from the stock
   movement record and the sales, so an undo or a deleted sale puts the cost
   back by itself.

   The costs are ordinary expenses with a `bookLink` (expenses.js):
     {k:'print', src:'m:<move id or prefix>' | 'sh:<shipId>', shares:{bookId: amount}}
     {k:'ship', sh:<shipId>}          the shipment's copies, by weight
     {k:'post', sale:<saleId>}        postage for one sale's books
   The expense stays whole in Expenses. What was put onto books (`cap`) comes
   off it in Net, and the books' cost counts instead when they are sold.
   Copies with no printing cost (the books from before) stay "cost not known":
   left out of profit, and a shipment's share on them stays an expense. A
   returned shipment's share is never put on its books (they go back at the
   cost they had), so it stays an expense, less the refund (`ref`). */
var BOOKCOST_ON_ = true;  // b320 practice; live since b335 (Gita, 24 Nov)
var WHMOVE_ON_ = true;    // b324 practice; live since b327 (Gita, 3 Nov)
function setBookCostOn_(v) { BOOKCOST_ON_ = !!v; }
/* b427 (Gita, 16 Dec, practice first): "If I only have seller permissions, I should not be able to
   edit any sales other than my own." Switched on by the practice server (core.js). */
var SELLER_OWN_ON_ = true;   // b454: live too (Gita, 17 Dec)
function setSellerOwnOn_(v) { SELLER_OWN_ON_ = !!v; }
var SELLER_OWN_ = { editSale: 1, editBundle: 1, deleteSale: 1, deleteBundle: 1, editSaleNotes: 1 };
function assertSellerOwns_(who, p) {
  var id = String(p.saleId || ''), bundle = String(p.bundle || '');
  if (!id && !bundle) return;
  var email = String(who.email || _meEmail || '').toLowerCase(), name = String(who.name || p.by || '');
  objectsOf_('_sales').forEach(function (r) {
    if (!((id && String(r.saleId) === id) || (bundle && String(r.bundle || '') === bundle))) return;
    var mine = r.soldById ? String(r.soldById).toLowerCase() === email : (!!name && String(r.soldBy || '') === name);
    if (!mine) throw new Error('You can change only the sales you made yourself.');
  });
}
function bcList_(raw) {
  if (!raw) return [];
  try { var o = JSON.parse(String(raw)); return Array.isArray(o) ? o : []; } catch (e) { return []; }
}
function bcJson_(raw) {
  if (!raw) return null;
  if (typeof raw === 'object') return raw;
  try { var o = JSON.parse(String(raw)); return o && typeof o === 'object' ? o : null; } catch (e) { return null; }
}
var KIND_GRAMS_ = { big: 1000, aotm: 250 };   // b343: grams per copy unless a title says otherwise
function bookWeights_() {
  var o = bcJson_(propGet_('bookWeights')) || {}, out = {};
  Object.keys(o).forEach(function (k) { var g = Number(o[k]); if (g > 0) out[k] = g; });
  return out;
}
/* b509 (Gita, 20 Dec, live: "When Sales get transferred, the name in all transactions needs to
   transfer with it"): a place whose sales were moved somewhere else and which was then deleted
   (Vrindavana, an event turned into its own region) now goes by where they went. Read from the
   sales moves' own undo notes, so nothing is written. {gone place: where its sales went} */
function goneTo_() {
  var live = {}, out = {};
  live[HQ_WH] = 1;
  objectsOf_('_events').forEach(function (e) { if (e && e.eventId) live[String(e.eventId)] = 1; });
  objectsOf_('_regions').forEach(function (r) { if (r && r.whLoc) live[String(r.whLoc)] = 1; });
  objectsOf_('_meta').forEach(function (m) {
    if (!m || String(m.key || '').indexOf('whMoveUndo:') !== 0 || !m.value) return;
    var U = null; try { U = JSON.parse(String(m.value)); } catch (e) {}
    if (U && U.wh && U.ev && !live[String(U.wh)] && String(U.wh) !== String(U.ev)) out[String(U.wh)] = String(U.ev);
  });
  // A place moved on again later: follow it to where it is now.
  Object.keys(out).forEach(function (k) { var to = out[k], n = 0; while (out[to] && n++ < 10) to = out[to]; out[k] = to; });
  return out;
}
function bcTime_(v) { var t = (v instanceof Date ? v : new Date(v)).getTime(); return isNaN(t) ? 0 : t; }
/* Does this stock movement belong to a printing's source? */
function bcSrcHas_(src, m) {
  src = String(src || '');
  if (src.indexOf('sh:') === 0) return String(m.toLoc) === src.slice(3);
  if (src.indexOf('m:') === 0) { var id = String(m.id), k = src.slice(2); return !!k && (id === k || id.indexOf(k + '_') === 0); }
  return false;
}
/* Copies put back on the shelf they left, by a batch being edited, corrected or deleted (b643): not an arrival. */
function bcPutBack_(m) {
  var n = String(m.note || '');
  return /^sh_/.test(String(m.fromLoc)) && (n.indexOf(SHIP_BACK_NOTE_) === 0 || n.indexOf(SHIP_FIX_NOTE_) === 0);
}
function bookCostCalc_() {
  var out = { sale: {}, cap: {}, ref: {}, al: {}, on: false };
  if (!BOOKCOST_ON_ || !dbHas_('_expenses')) return out;
  var exps = objectsOf_('_expenses').filter(function (x) {
    return x && x.id && x.bookLink && String(x.status || '') !== 'declined' && !x.partnerId;
  }).map(function (x) {
    var L = bcJson_(x.bookLink);
    var loc = String(x.location || '');
    return L ? { id: String(x.id), L: L, location: loc, cur: String(x.cur || '').toUpperCase(), amt: Number(x.amt) || 0,
                 usd: expUsd_(x, loc === HQ_REGION ? '' : loc), exact: Number(x.usdAmt) > 0 || String(x.cur || '').toUpperCase() === 'USD' } : null;
  }).filter(function (x) { return x && x.amt > 0; });
  if (!exps.length) return out;
  var prints = exps.filter(function (x) { return x.L.k === 'print' && x.L.src; });
  if (!prints.length) return out;
  out.on = true;
  var moves = dbHas_('_stockmoves') ? objectsOf_('_stockmoves') : [];
  // A printing's copies of each title, from its own movements.
  prints.forEach(function (x) {
    x.q = {};
    moves.forEach(function (m) {
      if (String(m.kind) === 'ADJUST' && Number(m.qty) > 0 && bcSrcHas_(x.L.src, m))
        x.q[String(m.bookId)] = (x.q[String(m.bookId)] || 0) + Math.round(Number(m.qty));
    });
    var books = Object.keys(x.q), copies = 0, sh = x.L.shares || {}, given = 0;
    books.forEach(function (b) { copies += x.q[b]; if (Number(sh[b]) > 0) given += Number(sh[b]); });
    x.per = {};
    books.forEach(function (b) {
      // Each title's share as typed; with none typed, by copies (Gita's question 2).
      var part = given > 0 ? (Number(sh[b]) || 0) / given : x.q[b] / copies;
      x.per[b] = { usd: x.usd * part / x.q[b], amt: x.amt * part / x.q[b] };
    });
  });
  var tracked = {};
  prints.forEach(function (x) { Object.keys(x.q).forEach(function (b) { tracked[b] = 1; }); });
  // Each shipment's cost per copy, title by title, by weight.
  var W = bookWeights_(), wl = Object.keys(W).map(function (k) { return W[k]; });
  var wAvg = wl.length ? wl.reduce(function (t, g) { return t + g; }, 0) / wl.length : 1;
  /* A title with no weight of its own weighs what its kind does (b343, Gita:
     "adventures weigh 250g, and the bg books weight 1 kilo"). */
  var wOf = function (b) { return W[b] || KIND_GRAMS_[String((bookById_(String(b)) || {}).cat || '')] || wAvg; };
  var ships = {};
  shipmentsAll_().forEach(function (s) { ships[s.shipId] = s; });
  /* b321 (Gita, 2026-10-30): the cost is an expense of whichever place holds
     the copies. It starts whole where it was logged (Global Level), and the
     share of every copy sent on goes with it: 300 to Delhi takes 300 copies'
     cost off HQ and onto Delhi; 20 on to Surat moves theirs from Delhi to
     Surat. Copies on their way count at the place they are going to. A sold
     or lost copy's cost stays where it was. `al` keeps each expense's share
     per place and the journey, for its card's History. */
  var gone = goneTo_();
  var hold = {};
  if (dbHas_('_holders')) objectsOf_('_holders').forEach(function (h) { if (h && h.holderId) hold[String(h.holderId)] = String(h.regionId || ''); });
  var placeOf = function (loc) {
    loc = String(loc || '');
    if (ships[loc]) loc = String(shipLandsAtSrv_(ships[loc]) || '');
    if (gone[loc]) loc = gone[loc];   // b509: a deleted place's share is where its sales went
    if (!loc || loc === HQ_REGION || loc === HQ_WH) return HQ_WH;
    /* b505 (Gita, 20 Dec, live: "Why does printing seasons say $0"): a devotee
       storing books holds them for their region, so the cost stays with that
       region (Global Level for Delhi Warehouse (Global)'s). 2,320 Seasons put
       with a Global Level devotee took the whole printing off Global Level. */
    if (hold[loc] !== undefined) {
      if (hold[loc] === HQ_REGION) return HQ_WH;
      var hr = regionById_(hold[loc]);
      if (hr) return String(hr.whLoc || hr.regionId);
    }
    var r = regionById_(loc);
    if (r) return String(r.regionId) === HQ_REGION ? HQ_WH : String(r.whLoc || loc);
    return loc;
  };
  var byId = {};
  exps.forEach(function (x) { byId[x.id] = x; x.own = placeOf(x.location); });
  var alOf = function (id) {
    var A = out.al[id];
    if (!A) { var x = byId[id], n0 = 0;
      // b329: a printing's copies, so each card can say how many books its share is for.
      if (x.q) Object.keys(x.q).forEach(function (b) { n0 += x.q[b]; });
      // b344: a shipping cost's copies too, so its card can say "96 books".
      if (x.n0) n0 = x.n0;
      A = out.al[id] = { own: x.own, u0: x.usd, a0: x.amt, n0: n0, at: {}, h: [] }; A.at[x.own] = { u: x.usd, a: x.amt, n: n0 }; }
    return A;
  };
  var mv = function (id, from, to, n, u, a, k, t, key) {
    if (from === to || !byId[id] || !(u > 0 || a > 0)) return;
    var A = alOf(id);
    [[from, -1], [to, 1]].forEach(function (pq) {
      var c = A.at[pq[0]] || (A.at[pq[0]] = { u: 0, a: 0, n: 0 });
      c.u += pq[1] * u; c.a += pq[1] * a; c.n = (c.n || 0) + pq[1] * n;
    });
    var last = A.h[A.h.length - 1];
    if (last && last.key === key && last.from === from && last.to === to && last.k === k) { last.n += n; last.u += u; last.a += a; return; }
    A.h.push({ t: t, k: k, n: n, from: from, to: to, u: u, a: a, key: key });
  };
  var moveKey = function (m) { return String(m.id).replace(/_\d+$/, ''); };
  // b344: how many copies a shipping cost travelled with.
  exps.forEach(function (x) {
    if (x.L.k === 'ship' && ships[x.L.sh]) { var mf = ships[x.L.sh].manifest || {};
      x.n0 = Object.keys(mf).reduce(function (t, b) { return t + (Number(mf[b]) || 0); }, 0); }
    if (x.L.k === 'tx') x.n0 = moves.reduce(function (t, m) {
      return t + (String(m.kind) === 'TRANSFER' && Number(m.qty) > 0 && bcSrcHas_(x.L.src, m) ? Number(m.qty) : 0); }, 0);
  });
  exps.forEach(function (x) { if (x.L.k === 'print' || x.L.k === 'ship' || x.L.k === 'tx') alOf(x.id); });
  var shipLoad = {};
  exps.forEach(function (x) {
    if (x.L.k !== 'ship' || !ships[x.L.sh]) return;
    var man = ships[x.L.sh].manifest || {}, den = 0;
    Object.keys(man).forEach(function (b) { den += (Number(man[b]) || 0) * wOf(b); });
    if (!(den > 0)) return;
    var per = shipLoad[x.L.sh] || (shipLoad[x.L.sh] = {});
    Object.keys(man).forEach(function (b) {
      var w = wOf(b) / den;
      (per[b] = per[b] || []).push({ id: x.id, usd: x.usd * w, amt: x.amt * w, cur: x.cur });
    });
  });
  /* Shipping on a transfer whose books arrive at once (b330, Gita: "Shipping
     costs should raise the per-book price for that shipment"): shared over
     that transfer's copies by weight, as a shipment's is. {move id: [per copy]} */
  var txLoad = {};
  exps.forEach(function (x) {
    if (x.L.k !== 'tx') return;
    var ms = moves.filter(function (m) { return String(m.kind) === 'TRANSFER' && Number(m.qty) > 0 && bcSrcHas_(x.L.src, m); });
    var den = 0;
    ms.forEach(function (m) { den += Number(m.qty) * wOf(String(m.bookId)); });
    if (!(den > 0)) return;
    ms.forEach(function (m) {
      var w = wOf(String(m.bookId)) / den;
      (txLoad[String(m.id)] = txLoad[String(m.id)] || []).push({ id: x.id, usd: x.usd * w, amt: x.amt * w, cur: x.cur });
    });
  });
  var posts = {};
  exps.forEach(function (x) { if (x.L.k === 'post' && x.L.sale) (posts[String(x.L.sale)] = posts[String(x.L.sale)] || []).push(x); });

  // Every movement and sale of a title that has a printing cost, in time order.
  var ev = [];
  moves.forEach(function (m, i) {
    if (!tracked[String(m.bookId)]) return;
    ev.push({ t: bcTime_(m.ts), i: i, m: m });
  });
  var sales = objectsOf_('_sales');
  sales.forEach(function (s, i) {
    if (!s || !s.saleId || String(s.type) !== 'SALE' || !tracked[String(s.bookId)]) return;
    ev.push({ t: bcTime_(s.ts), i: moves.length + i, s: s });
  });
  ev.sort(function (a, b) { return a.t - b.t || a.i - b.i; });

  var shelf = {}, loaded = {}, lost = {};
  var key = function (loc, b) { return loc + '||' + b; };
  var take = function (loc, b, n) {
    var st = shelf[key(loc, b)] || [], got = [];
    while (n > 0 && st.length) {
      var top = st[0], k = Math.min(n, top.n);
      got.push({ n: k, known: top.known, c: top.c, o: top.o, a: top.a || {} });
      top.n -= k; n -= k;
      if (!top.n) st.shift();
    }
    if (n > 0) got.push({ n: n, known: false, c: {}, o: {}, a: {} });   // copies the record never saw arrive
    return got;
  };
  var put = function (loc, b, pieces) {
    var st = shelf[key(loc, b)] || (shelf[key(loc, b)] = []);
    pieces.forEach(function (p) { if (p.n > 0) st.push(p); });
  };
  var add = function (o, k, v) { o[k] = (o[k] || 0) + v; };
  var drop = function (p) { if (p.known) Object.keys(p.c).forEach(function (id) { add(lost, id, p.c[id] * p.n); }); };
  var copyOf = function (p, n) {
    var c = {}, o = {}, a = {};
    Object.keys(p.c).forEach(function (k) { c[k] = p.c[k]; });
    Object.keys(p.o).forEach(function (k) { o[k] = p.o[k]; });
    Object.keys(p.a || {}).forEach(function (k) { a[k] = p.a[k]; });
    return { n: n, known: p.known, c: c, o: o, a: a };
  };
  ev.forEach(function (e) {
    if (e.s) {
      var s = e.s, b = String(s.bookId), n = Math.max(1, Math.round(Number(s.qty) || 1)), from = restoreLocOf_(s);
      if (!from) return;
      var got = take(from, b, n);
      if (!got.every(function (p) { return p.known; })) { got.forEach(drop); return; }
      var usd = 0, o = {};
      got.forEach(function (p) {
        Object.keys(p.c).forEach(function (id) { usd += p.c[id] * p.n; });
        Object.keys(p.o).forEach(function (c) { add(o, c, p.o[c] * p.n); });
      });
      (posts[String(s.saleId)] || []).forEach(function (x) { usd += x.usd; add(o, x.cur, x.amt); add(loaded, x.id, x.usd); });
      out.sale[String(s.saleId)] = { u: usd, o: o };
      return;
    }
    var m = e.m, b2 = String(m.bookId), q = Math.round(Number(m.qty) || 0), kind = String(m.kind);
    if (kind === 'ADJUST') {
      var to = String(m.toLoc);
      if (q < 0) { take(to, b2, -q).forEach(drop); return; }
      var c = {}, o2 = {}, a2 = {}, known = false;
      prints.forEach(function (x) {
        if (!x.per[b2] || !bcSrcHas_(x.L.src, m)) return;
        known = true; c[x.id] = (c[x.id] || 0) + x.per[b2].usd; add(o2, x.cur, x.per[b2].amt); add(a2, x.id, x.per[b2].amt);
        add(loaded, x.id, x.per[b2].usd * q);
        // Books brought in somewhere other than where the bill was logged: their share goes there.
        mv(x.id, x.own, placeOf(to), q, x.per[b2].usd * q, x.per[b2].amt * q, 'move', e.t, moveKey(m));
      });
      put(to, b2, [{ n: q, known: known, c: c, o: o2, a: a2 }]);
      return;
    }
    if (q <= 0) return;
    var fromL = String(m.fromLoc), toL = String(m.toLoc);
    var pieces = take(fromL, b2, q).map(function (p) { return copyOf(p, p.n); });
    var isRet = String(m.id).indexOf('RT_') === 0, pf = placeOf(fromL), pt = placeOf(toL);
    /* b509: books put in transit and taken back when that shipment was deleted never left;
       the cost stays put (it showed as a code, e.g. "sh_3569uo78", in Vrindavana's History). */
    var shGone = function (l) { return /^sh_/.test(l) && !ships[l]; };
    if (shGone(toL)) pt = pf; else if (shGone(fromL)) pf = pt;
    // The copies' costs go with them (b321).
    /* Shipping costs too (b344, Gita changed her mind on b342: "If a book gets
       sent to another region to be sold, the shipping cost should travel with
       it"). The share moved is labelled by the copies moved (bn), not the
       original batch. */
    pieces.forEach(function (p) {
      if (!p.known) return;
      Object.keys(p.c).forEach(function (id) {
        mv(id, pf, pt, p.n, p.c[id] * p.n, (p.a[id] || 0) * p.n, isRet ? 'ret' : 'move', e.t, moveKey(m));
      });
    });
    /* b643 (Gita, 27 Dec: "Yes please fix this"): editing a batch puts its books back on their shelf and sends them again.
       Those copies never travelled, so they carry none of its shipping; only the ones that arrive do. */
    var load = isRet || bcPutBack_(m) ? null : (shipLoad[fromL] || {})[b2];
    if (load) pieces.forEach(function (p) {
      if (!p.known) return;
      load.forEach(function (l) {
        add(p.c, l.id, l.usd); add(p.o, l.cur, l.amt); add(p.a, l.id, l.amt); add(loaded, l.id, l.usd * p.n);
        mv(l.id, byId[l.id].own, pt, p.n, l.usd * p.n, l.amt * p.n, 'ship', e.t, moveKey(m));
      });
    });
    var tl = isRet ? null : txLoad[String(m.id)];
    if (tl) pieces.forEach(function (p) {
      if (!p.known) return;
      tl.forEach(function (l) {
        add(p.c, l.id, l.usd); add(p.o, l.cur, l.amt); add(p.a, l.id, l.amt); add(loaded, l.id, l.usd * p.n);
        mv(l.id, byId[l.id].own, pt, p.n, l.usd * p.n, l.amt * p.n, 'ship', e.t, moveKey(m));
      });
    });
    // Sent back: what those copies' shipping cost goes to Global Level (Gita, 2026-10-30), the region is not hurt.
    if (isRet) ((shipLoad[fromL] || {})[b2] || []).forEach(function (l) {
      mv(l.id, byId[l.id].own, HQ_WH, q, l.usd * q, l.amt * q, 'retship', e.t, moveKey(m));
    });
    put(toL, b2, pieces);
  });
  Object.keys(loaded).forEach(function (id) { out.cap[id] = Math.max(0, loaded[id] - (lost[id] || 0)); });
  /* The copies still on each shelf whose cost is known (b328, Gita: "a simple
     way for finances to see the cost per book at any level"): {loc: {book:
     [copies, dollars]}}. Copies on their way sit at the shipment's id. */
  out.held = {};
  Object.keys(shelf).forEach(function (k) {
    var bits = k.split('||'), n = 0, u = 0, o = {};
    shelf[k].forEach(function (p) { if (!p.known || !(p.n > 0)) return; n += p.n; Object.keys(p.c).forEach(function (id) { u += p.c[id] * p.n; });
      Object.keys(p.o).forEach(function (c) { add(o, c, p.o[c] * p.n); }); });
    if (!n) return;
    var at = out.held[bits[0]] || (out.held[bits[0]] = {});
    // b329: and what they cost in the currencies the bills were paid in, for the local price.
    Object.keys(o).forEach(function (c) { o[c] = Math.round(o[c] * 100) / 100; });
    at[bits[1]] = [n, Math.round(u * 100) / 100, o];
  });
  // Refunds for books sent back: against the shipment's (first) cost.
  var firstShipExp = {};
  exps.forEach(function (x) { if (x.L.k === 'ship' && !firstShipExp[x.L.sh]) firstShipExp[x.L.sh] = x; });
  var moveIds = {};
  moves.forEach(function (m) { moveIds[String(m.id)] = 1; });
  Object.keys(ships).forEach(function (sid) {
    var x = firstShipExp[sid];
    if (!x) return;
    (ships[sid].returns || []).forEach(function (r) {
      // An undone return (its movements gone) refunds nothing.
      if (!r || !r.mp || !Object.keys(moveIds).some(function (id) { return id.indexOf(r.mp) === 0; })) return;
      var f = r.refund || {}, a = Number(f.amt) || 0, cur = String(f.cur || '').toUpperCase();
      if (!(a > 0)) return;
      var usd = cur === x.cur && x.amt > 0 ? x.usd * a / x.amt : toUSD_(a, cur);
      add(out.ref, x.id, usd);
      // The refund comes off Global Level's share, where the returned books' shipping went.
      var A = alOf(x.id), c = A.at[HQ_WH] || (A.at[HQ_WH] = { u: 0, a: 0 });
      var am = cur === x.cur ? a : (x.usd > 0 ? x.amt * usd / x.usd : 0);
      c.u -= usd; c.a -= am;
      A.h.push({ t: bcTime_(r.at), k: 'ref', n: 0, from: HQ_WH, to: '', u: usd, a: am, key: 'ref' });
    });
  });
  return out;
}
/* For Finance in the Sales Log: each sale's book cost, and what it made. */
function bookCostSales_() {
  var C = bookCostCalc_(), res = {};
  if (!C.on) return { on: false, sales: res };
  objectsOf_('_sales').forEach(function (s) {
    var c = C.sale[String(s.saleId)];
    if (!c) return;
    var got = legsUsd_(s) + dueUsd_(s);
    res[String(s.saleId)] = { u: Math.round(c.u * 100) / 100, o: c.o, g: Math.round(got * 100) / 100, b: String(s.bookId || ''), n: Math.max(1, Math.round(Number(s.qty) || 1)) };
  });
  /* The printing and shipping bills themselves (b328): the sales side counts
     what the books sold cost instead of these, so it does not count them twice. */
  /* Postage on a sale whose book has no known cost is not on any book, so it
     stays an ordinary expense of the place that made the sale. */
  var ex = dbHas_('_expenses') ? objectsOf_('_expenses').filter(function (x) {
    if (!x || !x.id || !x.bookLink) return false;
    var L = bcJson_(x.bookLink);
    return !(L && L.k === 'post' && !res[String(L.sale || '')]);
  }).map(function (x) { return String(x.id); }) : [];
  /* b447 (Gita, 17 Dec 13:27 IST: "the price per book in the region where someone is … global level, and
     then down through the regions"): where each place holding copies sits, {loc: {s, r, e}}; a sub-warehouse
     with its region, copies on their way with where they are going, Delhi Warehouse as {hq: 1}. */
  var held = C.held || {}, at = {}, regs = {}, evs = {}, whOf = {}, hold = {}, ships = {};
  objectsOf_('_regions').forEach(function (r) { if (r && r.regionId) { regs[String(r.regionId)] = String(r.seasonId || ''); if (r.whLoc) whOf[String(r.whLoc)] = String(r.regionId); } });
  objectsOf_('_events').forEach(function (e) { if (e && e.eventId) evs[String(e.eventId)] = String(e.regionId || ''); });
  if (dbHas_('_holders')) objectsOf_('_holders').forEach(function (h) { if (h && h.holderId) hold[String(h.holderId)] = String(h.regionId || ''); });
  shipmentsAll_().forEach(function (x) { ships[String(x.shipId)] = x; });
  var put = function (loc) {
    loc = String(loc || '');
    if (loc === HQ_WH || loc === HQ_REGION) return { hq: 1 };
    var e = evs[loc] !== undefined ? loc : '', r = e ? evs[loc] : whOf[loc] || hold[loc] || (regs[loc] !== undefined ? loc : '');
    if (!r && ships[loc]) { var x = ships[loc], t = String(x.toLoc || ''); return t ? put(t) : put(x.toRegion); }
    if (r === HQ_REGION) return { hq: 1 };
    return r ? { s: regs[r] || '', r: r, e: e } : null;
  };
  Object.keys(held).forEach(function (loc) { var w = put(loc); if (w) at[loc] = w; });
  return { on: true, sales: res, ex: ex, held: held, at: at };
}
/* What a printing or shipping cost can be put on, for the expense form:
   books brought into the app (from Add Stock), and shipments. Newest first. */
function bookCostOptions_() {
  var ins = {}, order = [];
  var name = function (b) { var x = bookById_(b); return x ? String(x.name || b) : b; };
  var day = function (v) { var d = v instanceof Date ? v : new Date(v); return isNaN(d.getTime()) ? '' : Utilities.formatDate(d, Session.getScriptTimeZone(), 'yyyy-MM-dd'); };
  var ships = {};
  shipmentsAll_().forEach(function (s) { ships[s.shipId] = s; });
  (dbHas_('_stockmoves') ? objectsOf_('_stockmoves') : []).forEach(function (m) {
    if (String(m.kind) !== 'ADJUST' || !(Number(m.qty) > 0)) return;
    var to = String(m.toLoc), id = String(m.id), src;
    if (ships[to]) src = 'sh:' + to;
    else src = 'm:' + (/^M[a-z0-9]+_/.test(id) ? id.split('_')[0] : id);
    var x = ins[src];
    if (!x) { x = ins[src] = { id: src, d: day(m.ts), t: bcTime_(m.ts), at: ships[to] ? locLabel_(shipLandsAtSrv_(ships[to])) : locLabel_(to),
      note: String(m.note || ''), books: {} }; order.push(src); }
    x.books[String(m.bookId)] = (x.books[String(m.bookId)] || 0) + Math.round(Number(m.qty));
  });
  var bl = function (o) { return Object.keys(o).map(function (b) { return { id: b, name: name(b), q: o[b] }; }); };
  var printings = order.map(function (k) { var x = ins[k]; return { id: x.id, d: x.d, t: x.t, at: x.at, note: x.note, books: bl(x.books) }; })
    .sort(function (a, b) { return b.t - a.t; }).slice(0, 300);
  var shipList = Object.keys(ships).map(function (k) {
    var s = ships[k], from = shipFromName_(s);
    return { id: s.shipId, d: day(s.createdAt), t: bcTime_(s.createdAt), from: from, to: locLabel_(shipLandsAtSrv_(s)),
      status: s.status, books: bl(s.manifest || {}) };
  }).sort(function (a, b) { return b.t - a.t; }).slice(0, 300);
  return { printings: printings, shipments: shipList, weights: bookWeights_(), kindGrams: KIND_GRAMS_ };
}
function shipLandsAtSrv_(s) {
  var r = regionById_(s.toRegion);
  return s.toLoc || (r ? r.whLoc : s.shipId);
}

/* Every spreadsheet the app keeps, and whose it is (b226): for the server, which
   decides who may open each one (people.js sheetsWanted). Only files made already. */
function sheetFilesForAuth_() {
  var meta = {};
  objectsOf_('_meta').forEach(function (r) { meta[String(r.key)] = String(r.value || ''); });
  var out = [], regSeason = {};
  objectsOf_('_regions').forEach(function (r) { regSeason[String(r.regionId)] = String(r.seasonId || ''); });
  seasonsAll_().forEach(function (se) {
    var id = meta['seasonSheetId:' + se.seasonId];
    if (id) out.push({ id: id, kind: 'season', seasonId: String(se.seasonId) });
  });
  Object.keys(regSeason).forEach(function (rid) {
    var id = meta['regionSheetId:' + rid];
    if (!id) return;
    out.push(rid === HQ_REGION ? { id: id, kind: 'hq' } : { id: id, kind: 'region', regionId: rid, seasonId: regSeason[rid] });
  });
  objectsOf_('_partners').forEach(function (pt) {
    var id = meta['partnerSheetId:' + pt.partnerId];
    if (!id || truthyCell_(pt.archived)) return;
    out.push({ id: id, kind: 'partner', regionId: String(pt.regionId || ''), seasonId: regSeason[String(pt.regionId || '')] || '' });
  });
  if (meta.descSheetId) out.push({ id: meta.descSheetId, kind: 'desc' });
  return out;
}

/* ---- Sharing each spreadsheet with its people (b226) ----
   The server sends who should have each file ({ fileId: { e: editors, v: viewers } });
   this makes Drive match. Only people the app itself added are ever taken off:
   anyone you shared a file with by hand stays. What the app added is kept in
   _meta ("sheetShare:<fileId>"), and the whole wish in "sheetShareSig", so an
   unchanged wish costs no Drive calls at all. Viewers can open the file and use
   File › Make a copy; they cannot change it. */
var _shareAgain = false;
function shareSpreadsheets_(wanted) {
  _shareAgain = false;
  if (!wanted) return;
  var sig = JSON.stringify(wanted);
  if (String(getMeta_('sheetShareSig', '')) === sig) return;
  var me = '';
  try { me = String(Session.getEffectiveUser().getEmail() || '').toLowerCase(); } catch (e) {}
  var had = {};
  objectsOf_('_meta').forEach(function (r) {
    var k = String(r.key);
    if (k.indexOf('sheetShare:') === 0) { try { had[k.slice(11)] = JSON.parse(String(r.value || '')); } catch (e) {} }
  });
  var ids = {};
  Object.keys(wanted).concat(Object.keys(had)).forEach(function (id) { ids[id] = 1; });
  var started = Date.now(), errors = [], unfinished = false;
  Object.keys(ids).forEach(function (fid) {
    if (Date.now() - started > 120000) { unfinished = true; return; }       // the rest next time
    var w = wanted[fid] || { e: [], v: [] }, h = had[fid] || { e: [], v: [] };
    var now = { e: h.e.slice(), v: h.v.slice() };
    var file = null;
    var drive = function () { return file || (file = DriveApp.getFileById(fid)); };
    var step = function (fn, email, list, add) {
      try {
        fn(email);
        if (add) { if (list.indexOf(email) < 0) list.push(email); }
        else { var i = list.indexOf(email); if (i >= 0) list.splice(i, 1); }
      } catch (err) { errors.push(email + ': ' + (err && err.message || err)); }
    };
    // Taken off first, so someone moving from editor to viewer ends up a viewer.
    h.e.filter(function (m) { return w.e.indexOf(m) < 0; }).forEach(function (m) {
      step(function (x) { drive().removeEditor(x); }, m, now.e, false); });
    h.v.filter(function (m) { return w.v.indexOf(m) < 0; }).forEach(function (m) {
      step(function (x) { drive().removeViewer(x); }, m, now.v, false); });
    w.e.filter(function (m) { return m !== me && now.e.indexOf(m) < 0; }).forEach(function (m) {
      step(function (x) { drive().addEditor(x); }, m, now.e, true); });
    w.v.filter(function (m) { return m !== me && now.v.indexOf(m) < 0; }).forEach(function (m) {
      step(function (x) { drive().addViewer(x); }, m, now.v, true); });
    var val = (now.e.length || now.v.length) ? JSON.stringify({ e: now.e.sort(), v: now.v.sort() }) : '';
    if (val !== (had[fid] ? JSON.stringify(had[fid]) : '')) setMeta_('sheetShare:' + fid, val);
  });
  if (errors.length) setMeta_('sheetShareError', errors.slice(0, 5).join(' · ').slice(0, 900));
  else if (getMeta_('sheetShareError', '')) setMeta_('sheetShareError', '');
  if (unfinished) _shareAgain = true;
  else setMeta_('sheetShareSig', sig);       // a failure (say, not a Google address) is not retried every minute
}

function handle(e) {
  // Used up at once, whatever happens next (see setTrustedWho_).
  var trustedWho = _trustedWho; _trustedWho = null;
  try {
    var params = {};
    if (e && e.postData && e.postData.contents) {
      params = JSON.parse(e.postData.contents);
    } else if (e && e.parameter) {
      params = e.parameter;
    }
    var action = params.action || 'getState';

    // The Cloudflare server passing on a spreadsheet request (Phase 2).
    if (params.cfForward && !MIRROR_) return raw(cfForwarded_(params));
    // Switched to Cloudflare (Phase 3): a phone still pointed here is passed on.
    if (!MIRROR_ && !params.cfForward && cfLive_()) return raw(cfRelay_(params));

    /* Already done? Hand back the same answer instead of repeating the work. */
    var prior = opSeen_(params.opId);
    if (prior) return raw(prior);
    sheetMemoClear_();                   // never serve rows read before this request
    _moveBuffer = [];                    // nothing carried over from a previous call
    _cashIds = [];                       // nor cash rows
    _movesById = null; _actSent = null;
    setSeasonContext_('');               // no season carried over from a previous call
    _cashBy = '';                        // nor who was asking
    _meEmail = trustedWho ? String(trustedWho.email || '') : '';
    _meGrant = trustedWho ? String(trustedWho.grant || '') : '';
    _qrShort = !!params.qp;              // b606: the page knows the QR pictures by their short names
    _meNotes = trustedWho ? !!trustedWho.owner : !params.k;
    _meElEvents = (trustedWho && trustedWho.elEvents) || [];

    // ---- Cheapest possible call: one property read, no sheet access. ----
    if (action === 'ping') {
      return raw('{"ok":true,"rev":' + getRev_() + '}');
    }

    // Who is asking? No key = the full admin app, exactly as before.
    var who = trustedWho || roleFor_(params.k);
    if (who.role === 'invalid') {
      return raw('{"ok":false,"error":"That link is no longer valid. Ask for a new one."}');
    }

    /* Switching season is really a read: nothing accumulates, and the app needs
       the other season's data straight away. Answering with it here turns two
       round trips into one, which is what made switching feel slow next to
       moving between regions. */
    if (action === 'setSeason') {
      if (String(params.seasonId || '') === HQ_ID) {
        if (who.role !== 'admin') throw new Error('That action is not available on this link.');
        ensureHQ_();
        setSeasonContext_(HQ_ID);        // looked at, never stored as the default
        return raw(consistentStateReply_(who));
      }
      doSetSeason(params);
      // Revision and data read together — the same fix as for refreshes, which
      // this path had been missing.
      return raw(consistentStateReply_(who));
    }

    /* Each device says which season it is looking at.

       The season on view used to be ONE value on the server, shared by every
       device. Anything that changed it — another tab, a phone, opening the app
       elsewhere — changed it for everyone, so a Sync or a refresh answered with
       whichever season was set last and the app fell back into Europe Tour.
       Now the device's own season answers its own requests. The stored value is
       only the starting point for a device that has not chosen one yet. */
    // Who is making this change, for the cash record.
    _cashBy = String(params.by || '').trim().slice(0, 40) ||
      (who.role === 'admin' ? 'main app' : (who.role === 'coordinator' ? 'coordinator link' : 'seller link'));
    // A signed-in person's own display name, set by the server (b222), outranks what the page sent.
    if (trustedWho && trustedWho.name) _cashBy = String(trustedWho.name).slice(0, 40);
    /* b612: what a person in charge passes was counted by someone else: both names go on it. */
    if (params.rcHold && action !== 'rcHold' && action !== 'rcHoldSet') {
      var rch = rcHoldAll_().filter(function (r) { return r.id === String(params.rcHold); })[0];
      if (rch && rch.status === 'held' && rch.by && rch.by !== _cashBy) _cashBy = (rch.by + ', passed by ' + _cashBy).slice(0, 90);
    }

    if (who.role === 'admin' && params.season && seasonById_(String(params.season))) {
      setSeasonContext_(String(params.season));
    }
    if (who.role === 'admin' && String(params.season || '') === HQ_ID) {
      ensureHQ_();
      setSeasonContext_(HQ_ID);
    }

    // ---- Reads: no lock, cache-backed. ----
    if (action === 'getState') {
      return raw(consistentStateReply_(who));
    }
    /* b475 (Gita, 19 Dec 12:46 IST): "Manage Payment QRs should give me access to all locations within my
       permission-set. Even if I'm in Madurai, I should be able to edit Book Tour's QRs." One season's codes, read only. */
    if (action === 'qrList') {
      if (who.role !== 'admin') throw new Error('Managing payment codes is for Universal.');
      return raw(JSON.stringify({ ok: true, result: objectsOf_('_qr').filter(function (q) { return q && q.id && q.src; }).map(function (q) {
        return { id: String(q.id), scope: String(q.scope || ''), label: String(q.label || ''), caption: String(q.caption || ''), src: String(q.src || ''), sort: Number(q.sort) || 0 }; }) }));
    }
    /* b606: the QR pictures named in this person's own copy of the page, asked for once and then kept on the phone. */
    if (action === 'qrPics') {
      var qrMine = {}, qrAsk = (params.refs || []).map(String), qrOut = {};
      (JSON.parse(whoStateJson_(who)).qr || []).forEach(function (q) { qrMine[q.src] = 1; });
      objectsOf_('_qr').forEach(function (q) {
        var ref = q && q.src ? qrRef_(q.src) : '';
        if (qrMine[ref] && qrAsk.indexOf(ref) >= 0) qrOut[ref] = String(q.src);
      });
      return raw(JSON.stringify({ ok: true, result: qrOut }));
    }
    // Every pre-order still waiting, in any season — to take one on for another region.
    if (action === 'openPreorders') {
      if (who.role === 'seller') throw new Error('That action is not available on this link.');
      return raw(JSON.stringify({ ok: true, result: openPreorders_() }));
    }
    /* Every place in the whole system holding the titles a pre-order needs,
       in any season and Global Level (b298, Gita: "anywhere in the system that
       shows a book of that kind"). */
    if (action === 'stockWhere') {
      if (who.role === 'seller') throw new Error('That action is not available on this link.');
      // b576: a lead is offered their own places, the only ones they may deliver from.
      var swAll = stockWhere_(params.bookIds), swBy = (who.combo || [who]).filter(function (w) { return !w.inventory; });
      if (who.role !== 'admin') swAll = swAll.filter(function (x) { return swBy.some(function (w) { return whoCovers_(w, x.loc); }); });
      return raw(JSON.stringify({ ok: true, result: swAll }));
    }
    // The activity log, fetched when it is opened rather than with every refresh.
    if (action === 'activity') {
      if (who.role === 'seller') throw new Error('That action is not available on this link.');
      /* Universal gets the whole log, every season and Global Level (b284: Gita
         found it incomplete — wording, Finance and menu changes are app-wide but
         were filed under whichever season the device was on, so most of them
         never showed). The app sorts out what belongs where you are standing. */
      var sid = (who.role === 'admin') ? '' : (whoSeason_(who) || activeSeasonId_());
      if (params.person) return raw(JSON.stringify({ ok: true, result: personLog_(who, sid, params.person) }));   // b570
      return raw(JSON.stringify({ ok: true, result: activityList_(who, sid) }));
    }

    /* Did this save land? A read, so no lock.

       The app asks before it ever reports a failure or holds a change as
       "waiting". Every applied save is remembered here by its own id, so the
       answer is authoritative — which stops a slow reply being mistaken for a
       save that never happened. */
    if (action === 'opStatus') {
      /* Asked about under its OWN parameter name: passing it as opId made the
         request look like a repeat of that very save, so the early "already
         done this" check answered with the save's old reply instead of running
         this check at all. */
      var oid = String(params.checkOp || '');
      var done = false;
      if (oid) done = !!tempGet_('op_' + oid);
      return raw('{"ok":true,"done":' + (done ? 'true' : 'false') + '}');
    }

    // Spreadsheet work is Google's (see REPORTS_HERE_).
    if (!REPORTS_HERE_ && /^(driveMap|syncSheets|setDriveFolder|setSeasonFolder|descriptionsSheet)$/.test(action)) {
      throw new Error('The spreadsheets are looked after by Google — this is not available here yet.');
    }

    // ---- Where every spreadsheet is filed (read-only; owner only). ----
    if (action === 'driveMap') {
      if (who.role !== 'admin' || who.allSales) throw new Error('That action is not available on this link.');
      return raw(JSON.stringify({ ok: true, result: driveMap_() }));
    }

    // ---- Rebuild the readable tabs on demand (no lock; not a data write). ----
    if (action === 'syncSheets') {
      if (who.role !== 'admin' || who.allSales) throw new Error('That action is not available on this link.');
      syncSheets(true);          // manual press: rebuild every file
      return raw(consistentStateReply_(who));
    }

    // A link's writes belong to its own season, not whichever one the owner
    // happens to be looking at.
    if (who.role !== 'admin') {
      var lsid = whoSeason_(who);
      if (lsid) setSeasonContext_(lsid);
    }

    /* b462: the pre-order spreadsheet calling in. Its own key is the pass; a
       visit that changes nothing writes nothing (Cloudflare's daily limit). */
    if (action === 'poSheetSync') {
      var poc = poSheetByKey_(params.key);
      if (!poc) throw new Error('This spreadsheet is not connected to the app (or its key was changed).');
      var pplan = poSheetPlan_(poc, params);
      if (!pplan.ops.length && pplan.warn === String(poc.warn || '')) return raw(JSON.stringify({ ok: true, result: { back: pplan.back, warn: pplan.warn, changed: 0 } }));
      who = { role: 'admin' };
      _cashBy = 'Pre-order sheet';
    }

    // Everything below writes. Refuse anything this link isn't entitled to,
    // and anything aimed at a place that has been closed off.
    var whoAll = who;                    // b568: several roles at one place; the one that allows this does it
    if (who.combo) who = comboPick_(who, action, params);
    else assertAllowed_(who, action, params);
    if (params.withRasika && who.role === 'seller' && !who.eventLead) throw new Error('Hand the cash to your Event Lead. Only a lead can record it as already with Rasika.');   // b620
    assertNotClosed_(action, params);

    // ---- Writes: serialized so 7 devices can't corrupt the data. ----
    var result;
    var lock = LockService.getScriptLock();
    lock.waitLock(25000);
    try {
      ensureReady();
      retireBuiltInLabels_();
      // Leftovers of deleted seasons and regions, cleared on the next save too.
      if (!MIRROR_ && !tempGet_('orphan_sweep')) { tempPut_('orphan_sweep', '1', 3600); try { purgeOrphans_(); } catch (e) {} }
      unaliasBooks_(params);
      activityBefore_(action, params);
      if (STORE_.mark) STORE_.mark();   // b569: a refused change leaves nothing behind
      switch (action) {
        case 'undoActivity':     result = doUndoActivity(params, who); break;
        case 'undoLast':         result = doUndoLast(params, who); break;
        case 'redoLast':         result = doRedoLast(params, who); break;
        case 'undoActivityPart': result = doUndoActivityPart(params, who); break;
        case 'setStockBulk':     doSetStockBulk(params);     break;
        case 'adjustStockBulk':  doAdjustStockBulk(params, who);  break;
        case 'sell':             doSell(params, who);           break;
        case 'sellBundle':       doSellBundle(params);       break;
        case 'deleteBundle':     doDeleteBundle(params);     break;
        case 'markPaidBundle':   doMarkPaidBundle(params);   break;
        case 'markDeliveredBundle': doMarkDeliveredBundle(params); payOnDeliver_(params); break;
        case 'editBundle':       doEditBundle(params);       break;
        case 'donate':           doDonate(params);           break;
        case 'uncatSale':        doUncatSale(params);        break;
        case 'importSales':      result = doImportSales(params); break;
        case 'poSheetSync':      result = doPoSheetSync(params); break;
        case 'poSheetSet':       result = doPoSheetSet(params); break;
        case 'poSheetRemove':    doPoSheetRemove(params);       break;
        case 'setPayTypes':      doSetPayTypes(params);      break;
        case 'addPayType':       result = doAddPayType(params); break;
        case 'mergePayType':     result = doMergePayType(params, who); break;
        case 'setMenuOrder':     result = doSetMenuOrder(params); break;
        case 'setSections':      result = doSetSections(params); break;
        case 'setPayTypeCurrency': result = doSetPayTypeCurrency(params); break;
        case 'createEvent':      result = doCreateEvent(params);  break;
        case 'setEventHidden':   result = doSetEventHidden(params); break;
        case 'setRegionHidden':  result = doSetRegionHidden(params); break;
        case 'setSeasonHidden':  result = doSetSeasonHidden(params); break;
        case 'setSubRegions':    result = doSetSubRegions(params); break;
        case 'mergeRegion':      result = doMergeRegion(params); break;
        case 'moveWhSales':      result = doMoveWhSales(params); break;
        case 'renameEvent':      doRenameEvent(params);      break;
        case 'deleteEvent':      doDeleteEvent(params);      break;
        case 'transferBulk':     doTransferBulk(params);     break;
        case 'transferMulti':    doTransferMulti(params, who); break;
        case 'setFulfilBy':      result = doSetFulfilBy(params, who); break;
        case 'stockRequest':     result = doStockRequest(params, who); break;
        case 'stockRequestSet':  result = doStockRequestSet(params, who); break;
        case 'instDelegate':     result = doInstDelegate(params, who); break;
        case 'shipDelegate':     result = doShipDelegate(params, who); break;
        case 'supportRequest':   result = doSupportRequest(params, who); break;
        case 'supportSet':       result = doSupportSet(params, who); break;
        case 'supportMsg':       result = doSupportMsg(params, who); break;
        case 'supportSeen':      result = doSupportSeen(params, who); break;
        case 'exhibitAdd':       result = doExhibitAdd(params, who); break;
        case 'exhibitReturn':    result = doExhibitReturn(params, who); break;
        case 'setPayAcct':       result = doSetPayAcct(params, who); break;
        case 'payTxAsk':         result = doPayTxAsk(params, who); break;
        case 'rcHold':           result = doRcHold(params, who); rcDraftDone_(params); break;
        case 'rcDraft':          result = doRcDraft(params, who); break;   // b627
        case 'rcHoldSet':        result = doRcHoldSet(params, who); break;
        case 'payTxSent':        result = doPayTxSent(params, who); break;
        case 'payTxRecv':        result = doPayTxRecv(params, who); break;
        case 'buildNoteSave':    result = doBuildNoteSave(params, who); break;
        case 'ctPair':           result = doCtPair(params); break;
        case 'ctFix':            result = doCtFix(params); break;
        case 'instSet':          result = doInstSet(params, who); break;
        case 'saleShipSet':      result = doSaleShipSet(params, who); break;   // b633
        case 'fulfilRemote':     result = doFulfilRemote(params, who); break;
        case 'transferExternal':  doTransferExternal(params);  break;
        case 'editSale':         doEditSale(params);         break;
        case 'editSaleNotes':    doEditSaleNotes(params);    break;
        case 'deleteSale':       doDeleteSale(params);       break;
        case 'markPaid':         doMarkPaid(params);         break;
        case 'instPay':          result = doInstPay(params); break;
        case 'giveChange':       doGiveChange(params);       break;
        case 'handoverCash':     doHandoverCash(params, who); break;
        case 'handoverAnswer':   doHandoverAnswer(params, who); break;
        case 'handoverSort':     result = doHandoverSort(params, who); break;
        case 'reconOwner':       doReconOwner(params, who); break;
        case 'salesReady':       result = doSalesReady(params, who); break;
        case 'mismatchAnswer':   result = doMismatchAnswer(params, who); break;
        case 'closeCount':       result = doCloseCount(params, who); rcDraftDone_(params); break;
        case 'reconPay':         doReconPay(params); rcDraftDone_(params); break;
        case 'reconNote':        doReconNote(params);        break;
        case 'reconFileDel':     doReconFileDel(params);     break;
        case 'reconFix':         result = doReconFix(params, who); break;
        case 'reconExtraDel':    result = doReconExtraDel(params, who); break;   // b569
        case 'markDelivered':    doMarkDelivered(params); payOnDeliver_(params); break;
        case 'setWarehouseName': doSetWarehouseName(params); break;
        case 'cashMove':         doCashMove(params);         break;
        case 'cashPass':         doCashPass(params);         break;   // b619
        case 'cashFloat':        doFloat(params);            break;
        case 'cashAdjust':       doCashAdjust(params);       break;
        case 'cashSet':          doCashSet(params);          break;
        case 'cashDelete':       doCashDelete(params);       break;
        case 'cashResetBank':    doCashResetBank(params);    break;
        case 'cashEdit':         doCashEdit(params);         break;
        case 'cashResetAcct':    doCashResetAcct(params);    break;
        case 'cashMoveAll':      doCashMoveAll(params);      break;
        case 'cashResetAll':     doCashResetAll(params);     break;
        case 'undoStockMove':    doUndoStockMove(params);    break;
        case 'orgSave':          doOrgSave(params);          break;
        case 'addBook':          result = doAddBook(params); break;
        case 'renameBook':       doRenameBook(params);      break;
        case 'deleteBook':       result = doDeleteBook(params); break;
        case 'qrSave':           doQrSave(params);           break;
        case 'qrOrder':          doQrOrder(params);          break;
        case 'openStock':        doOpenStock(params);        break;
        case 'createRegion':     result = doCreateRegion(params); break;
        case 'editRegion':       doEditRegion(params);       break;
        case 'moveRegionSeason': result = doMoveRegionSeason(params); break;
        case 'deleteRegion':     doDeleteRegion(params);     break;
        case 'saveSeason':       result = doSaveSeason(params); break;
        case 'deleteSeason':     doDeleteSeason(params);      break;
        case 'closeSeason':      result = doCloseSeason(params); break;
        case 'reopenSeason':     doReopenSeason(params);      break;
        case 'setKey':           result = doSetKey(params);  break;
        case 'setUsdActual':     result = doSetUsdActual(params); break;
        case 'saveLabel':        result = doSaveLabel(params); break;
        case 'changeWithdraw':   result = doChangeWithdraw(params); break;
        case 'changeReturn':     result = doChangeReturn(params);   break;
        case 'changeDelete':     result = doChangeDelete(params);   break;
        case 'changeMove':       doChangeMove(params);              break;
        case 'setDriveFolder':   result = doSetDriveFolder(params); break;
        case 'descriptionsSheet': result = doDescriptionsSheet(params); break;
        case 'setSeasonFolder':  result = doSetSeasonFolder(params); break;
        case 'saveCost':         result = doSaveCost(params); break;
        case 'deleteCost':       doDeleteCost(params);        break;
        case 'sellerLink':       result = doSellerLink(params); break;
        case 'closeLocation':    result = doCloseLocation(params); break;
        case 'reorder':          doReorder(params);              break;
        case 'reorderBooks':     doReorderBooks(params);         break;
        case 'setPrices':        doSetPrices(params);             break;
        case 'setSeasonPrices':  result = doSetSeasonPrices(params); break;
        case 'setEventPrices':   result = doSetEventPrices(params, who); break;
        case 'saveConsignBook':  result = doSaveConsignBook(params); break;
        case 'savePartner':      result = doSavePartner(params);  break;
        case 'partnerPayout':    doPartnerPayout(params);         break;
        case 'saveHolder':       result = doSaveHolder(params);   break;
        case 'regionAddBooks':   doRegionAddBooks(params);        break;
        case 'sendShipment':     result = params.replaces ? sendAsBatch_(params, who) : doSendShipment(params); break;
        case 'seasonTransfer':   result = doSeasonTransfer(params); break;
        case 'editShipment':     doEditShipment(params);          break;
        case 'setShipParts':     doSetShipParts(params);          break;
        case 'deleteShipment':   result = doDeleteShipment(params); break;
        case 'reshipShipment':   result = doReshipShipment(params, who); break;   // b528
        case 'deletePayout':     doDeletePayout(params);          break;
        case 'deleteHolder':     result = doDeleteHolder(params);  break;
        case 'adjustShipment':   result = doAdjustShipment(params); break;
        case 'receiveShipment':  result = doReceiveShipment(params); break;
        case 'returnShipment':   result = doReturnShipment(params); break;
        case 'reopenLocation':   doReopenLocation(params);   break;
        case 'autoCloseAnswer':  result = doAutoCloseAnswer(params, who); break;   // b499
        case 'saveCloseDraft':   doSaveCloseDraft(params);   break;
        default: throw new Error('Unknown action: ' + action);
      }
      if (params.subRegion !== undefined && SALE_SUB_KEY_[action]) tagSaleSub_(action, params);
      if (params.ship !== undefined && SALE_SHIP_KEY_[action]) saleShipWith_(action, params, who);   // b633: part of the sale, so one ↶
      cacheClear_();                       // data changed; drop the stale copy
      reconSettle_(action);                // b595: a corrected sale settles its extra
      capCheck_(action, params);           // b569: never more copies than were entered
      activityRecord_(action, params, result, who);   // before the movements are flushed
      // Deliberately NOT returning the state. The page already applied this
      // change locally the moment the button was pressed; rebuilding and
      // shipping the whole state here would only make the write slower.
      flushStockMoves_();          // one write for however many rows this action made
      // Tells the background render to hold off while a burst of work is going on.
      propSet_('lastWriteAt', String(Date.now()));
      /* If the caller says it needs the new state, send it with the reply.

         Structural changes used to save, then fetch the state in a second
         request. Each round trip to Apps Script costs a second or more, so
         every such action cost two — which is why adding a link or moving stock
         felt slow when the work itself takes milliseconds. */
      try { realNote_(action, params.season); } catch (e) {}   // b658
      var rev = bumpRev_();
      var body = '';
      if (params.wantState) {
        body = ',"state":' + qrFull_(reconForMe_(whoStateJson_(whoAll)));
      }
      var reply = '{"ok":true,"rev":' + rev +
                  (result === undefined ? '' : ',"result":' + JSON.stringify(result)) +
                  body + '}';
      // Remember this reply so a repeat of the same request returns it rather
      // than doing the work twice.
      rememberOp_(params.opId, reply);
      return raw(reply);
    } catch (failed) {
      undoHalf_();
      throw failed;
    } finally {
      if (STORE_.settle) STORE_.settle();
      lock.releaseLock();
    }
  } catch (err) {
    return raw(JSON.stringify({ ok: false, error: englishError_(err) }));
  }
}

function raw(str) {
  return ContentService.createTextOutput(str).setMimeType(ContentService.MimeType.JSON);
}

/* ============================ CACHE ============================ */
/* CacheService caps a value at 100 KB, so long sales logs are chunked. */

var CACHE_KEY = 'tbs_state';
var CHUNK = 90000;
var MAX_CHUNKS = 12;

function cachePut_(str, rev) {
  try {
    var KEY = CACHE_KEY + '_r' + rev;
    var n = Math.ceil(str.length / CHUNK);
    if (n > MAX_CHUNKS) return;            // too big to cache; reads stay direct
    var payload = {};
    for (var i = 0; i < n; i++) payload[KEY + '_' + i] = str.substr(i * CHUNK, CHUNK);
    payload[KEY + '_n'] = String(n);
    KV_.putTempAll(payload, 3600);               // an hour is plenty; the key changes on every write
  } catch (err) { /* cache is an optimisation, never a requirement */ }
}

function cacheGet_(rev) {
  try {
    var KEY = CACHE_KEY + '_r' + rev;
    var n = KV_.getTemp(KEY + '_n');
    if (!n) return null;
    n = Number(n);
    var keys = [];
    for (var i = 0; i < n; i++) keys.push(KEY + '_' + i);
    var got = KV_.getTempAll(keys);
    var out = '';
    for (var j = 0; j < n; j++) {
      var part = got[KEY + '_' + j];
      if (part === undefined || part === null) return null;   // partial expiry
      out += part;
    }
    return out;
  } catch (err) { return null; }
}

/* Bumping the revision already retires the old snapshot, so this only needs to
   clear the entry for the revision we are on. */
function cacheClear_() {
  sheetMemoClear_();                     // data just changed; re-read on demand
  try {
    var rev = getRev_();
    var KEY = CACHE_KEY + '_r' + rev;
    var keys = [KEY + '_n'];
    for (var i = 0; i < MAX_CHUNKS; i++) keys.push(KEY + '_' + i);
    KV_.delTempAll(keys);
  } catch (err) { /* ignore */ }
}

/* What a share link's holder actually receives. Trimmed rather than filtered in
   the page: money and other regions never leave the server, so there is nothing
   to uncover by poking at the browser. */
function scopedState_(who) {
  /* Pin to the link's own season before anything is read. */
  setSeasonContext_(whoSeason_(who));
  try { return reconForSeller_(who, scopedStateFor_(who)); }
  finally { setSeasonContext_(''); }
}

/* b596 (Gita, 26 Dec 8:31 AM IST: "Regional sellers and below should not see reconciliation information."): the counts,
   gaps and flags never leave the server for a Seller or Regional Seller. (Only leads can be put in charge of
   reconciling.) Who is in charge is kept, as handing over cash names them. */
function reconForSeller_(who, st) {
  if (who.role !== 'seller' || who.eventLead) return st;
  st.mismatches = [];
  // b617: a seller named for the Cash or Digital part still gets that place's money counts, to do their part.
  var mine = {};
  if (_meEmail) (who.eventIds || [who.eventId]).concat([who.regionId]).forEach(function (l) {
    if (l && ['cash', 'digital'].some(function (pt) { var o = reconOwnerOf_(l, pt); return o && o.email === String(_meEmail).toLowerCase(); })) mine[l] = 1; });
  if (st.recon) st.recon = st.recon.filter(function (r) { return r.kind === 'owner' || (mine[r.location] && r.kind === 'pay'); });
  return st;
}
function scopedStateFor_(who) {
  // Cached against the revision and the link, exactly like the admin copy —
  // otherwise every poll on a share link rebuilt the whole thing, which is what
  // made selling from a link feel sluggish.
  var rev = getRev_();
  // An Event Lead sees its event's cash and a Seller does not, so they keep apart (b319).
  // Its region too (b574): Regional Sellers of two regions with no events yet were given the same copy.
  var tag = 'sc_' + (who.inventory ? 'in_' : '') + (who.role === 'seller' ? (who.eventLead ? 'el_' : '') + String(who.regionId || '') + '_' + (who.eventIds || [who.eventId]).join('.') : (who.seasonLead ? 'sl_' + who.seasonId : who.invLead ? 'ri_' + who.seasonId + '_' + who.regionId : who.regionId));
  var hit = cacheGet_(rev + '_' + tag);
  if (hit) { try { return JSON.parse(hit); } catch (e) { /* rebuild */ } }
  var out = scopedStateBuild_(who);
  try { cachePut_(JSON.stringify(out), rev + '_' + tag); } catch (e) {}
  return out;
}

function scopedStateBuild_(who) {
  var full = JSON.parse(stateJson_());
  var isSeller = (who.role === 'seller');
  var regionId = who.regionId;
  // Every region this person holds: one for a Regional Lead, the season's for a Season Lead (b317).
  var myRegs = {}; whoRegions_(who).forEach(function (r) { myRegs[r] = 1; });
  var myEvents = isSeller ? (who.eventIds || [who.eventId]).filter(Boolean) : [];
  var locs = isSeller ? myEvents : whoLocs_(who);
  var mine = {}; locs.forEach(function (l) { mine[l] = 1; });
  /* A regional link sees the batches coming to or leaving its region — and
     what is in them, since a batch's books are held under its own id. A sales
     link sees none. */
  full.shipments = isSeller ? [] : (full.shipments || []).filter(function (x) {
    return myRegs[String(x.toRegion)] || myRegs[String(x.fromRegion)];
  });
  var shipLocs = {}; full.shipments.forEach(function (x) { shipLocs[x.shipId] = 1; });

  full.role = who.role;
  delete full.lyGross;   // b674: for the WhatsApp Reports of those who see the whole season
  // A Season Lead moves around its season like Universal does inside one season.
  full.lockedRegion = (who.seasonLead || who.invLead) ? '' : regionId;
  full.seasonLead = !!who.seasonLead;
  if (who.seasonLead || who.invLead) full.lockedSeason = String(who.seasonId);   // b470: a Regional Inventory Lead moves between its season's regions
  if (who.invLead) { full.invLead = true; full.homeRegion = String(regionId || ''); }
  // One event means the app can lock onto it; several means a chooser.
  full.lockedEvent = (isSeller && myEvents.length === 1) ? myEvents[0] : '';
  full.eventLead = !!who.eventLead;
  full.sellerEvents = myEvents;

  full.regions = (full.regions || []).filter(function (r) { return isSeller ? r.regionId === regionId : !!myRegs[r.regionId]; });
  full.events  = (full.events  || []).filter(function (e) {
    return isSeller ? myEvents.indexOf(e.eventId) >= 0 : !!myRegs[String(e.regionId || '')];
  });
  full.inventory = (full.inventory || []).filter(function (i) { return mine[i.location] || shipLocs[i.location]; });
  full.remote = isSeller ? [] : (full.remote || []).filter(function (x) { return !!myRegs[String(x.fulfilBy)]; });
  full.sales     = (full.sales     || []).filter(function (x) { return mine[x.location]; });
  if (full.poPays) full.poPays = full.poPays.filter(function (x) { return mine[String(x.location)]; });   // b647
  if (full.handovers) full.handovers = full.handovers.filter(function (h) { return mine[String(h.location)]; });
  if (full.exhibits) full.exhibits = full.exhibits.filter(function (x) { return mine[String(x.location)]; });   // b587
  if (full.payTx) full.payTx = full.payTx.filter(function (x) { return mine[String(x.location)] || (_meEmail && x.ownerId === String(_meEmail).toLowerCase()); });   // b588
  if (full.rcHolds) full.rcHolds = full.rcHolds.filter(function (x) { return mine[String(x.location)] || (_meEmail && x.ownerId === String(_meEmail).toLowerCase()); });   // b612
  if (full.mismatches) full.mismatches = full.mismatches.filter(function (m) { return mine[String(m.location)]; });
  if (full.stockReqs) full.stockReqs = full.stockReqs.filter(function (r) { return mine[String(r.location)] || (!isSeller && !!myRegs[r.toRegion]); });
  if (full.instPlans) full.instPlans = full.instPlans.filter(function (r) { return mine[String(r.location)]; });
  if (full.saleShips) full.saleShips = full.saleShips.filter(function (r) { return mine[r.location]; });   // b633
  if (full.eventPrices) Object.keys(full.eventPrices).forEach(function (e) { if (!mine[e]) delete full.eventPrices[e]; });
  var drafts = {};
  Object.keys(full.closeDrafts || {}).forEach(function (k) {
    var id = k.split(':').slice(1).join(':');
    if (!isSeller && (mine[id] || myRegs[id])) drafts[k] = full.closeDrafts[k];
  });
  full.closeDrafts = drafts;
  full.poSheet = poSheetForRoles_(full.poSheet, [who]);   // b574
  full.costs     = isSeller ? [] : (full.costs || []).filter(function (c) { return mine[c.location]; });
  full.change    = (isSeller && !who.eventLead) ? [] : (full.change || []).filter(function (c) {
    // A link sees change at its own places or with its own coordinator.
    return mine[String(c.loc)] || (String(c.loc).indexOf('BANK_') === 0 && !!myRegs[String(c.loc).slice(5)]);
  });
  delete full.driveFolder;     // an owner's setting, not for link holders
  delete full.everywhere;      // every season's figures are for the owner at HQ only
  full.stockMoves = isSeller ? [] : (full.stockMoves || []).filter(function (m) {
    return mine[m.fromLoc] || mine[m.toLoc];
  });
  if (farSends_(who)) full.stockMoves = farMoves_(full.stockMoves, Object.assign({}, mine, shipLocs));   // b683: never how many the other place has
  full.org = (full.org || []).filter(function (r) {
    var sc = String(r.scope || '');
    return myRegs[sc] || mine[sc];
  });
  full.qr  = (full.qr  || []).filter(function (q) {
    return q.scope === SEASON || !!myRegs[q.scope];
  });
  // Money handling never travels down a share link.
  /* Cash: only movements that touch this link's own places. A transfer from
     their warehouse to the bank is theirs to see — the bank's balance is not,
     since it belongs to the whole tour. Entries between two other places never
     leave the server, so the balance cannot be pieced together here either. */
  /* A Season or Regional Lead also tracks its regions' coordinator accounts
     (b319); the bank rows then show only what its own places sent them. */
  var cashMine = function (a) {
    a = String(a);
    return mine[a] || (!isSeller && a.indexOf('BANK_') === 0 && !!myRegs[a.slice(5)]);
  };
  full.cash = (full.cash || []).filter(function (c) {
    return c && (cashMine(c.fromAcct) || cashMine(c.toAcct));
  });
  full.hideBank = isSeller && !who.eventLead;   // the leads track cash (b319); a seller sees no bank
  full.sheetLinks = { season: '', regions: {} };
  if (isSeller) full.hideMoney = true;   // sellers record payments but see no totals
  // Reconcile (b359): only this link's own places.
  /* b619: who reconciles the cash for the whole region is set at its warehouse; a seller's events take it from there. */
  var ownWh = {}; if (CASH_PEOPLE_ON_ && isSeller) full.regions.forEach(function (r) { ownWh[String(r.whLoc)] = 1; });
  if (full.recon) full.recon = full.recon.filter(function (r) { return mine[String(r.location)] || (r.kind === 'owner' && ownWh[String(r.location)]); });
  /* The Inventory role (b360) sees the books, never the money: no sales,
     cash, change, costs or money counts. */
  if (who.inventory) {
    full.inventoryOnly = true; full.hideMoney = true; full.hideBank = true;
    if (who.logistics) full.logistics = true;   // b470: a Regional Inventory Lead, Logistics' view in its season
    full.soldCounts = soldCounts_(full.sales);
    if (full.saleShips) full.saleShips = full.saleShips.map(saleShipNoMoney_);   // b633
    full.sales = []; full.cash = []; full.change = []; full.costs = []; full.handovers = []; delete full.poPays;
    if (full.recon) full.recon = full.recon.filter(function (r) { return r.kind !== 'pay'; });
    if (full.rcHolds) full.rcHolds = full.rcHolds.map(rcHoldNoMoney_);   // b612
  }
  return full;
}

/* Trim a built state to the season being shown.

   Regions are filtered at source, and every other record hangs off a location
   that belongs to a region — so one pass over the season's locations scopes
   sales, stock, cash, movements, events, devotees, shipments and partners
   together. Without it, last year's sales would show up under this year. */
function scopeToSeason_(st) {
  var sid = activeSeasonId_();
  var mine = {};
  (st.regions || []).forEach(function (r) {
    locsInRegion_(r.regionId).forEach(function (l) { mine[String(l)] = 1; });
  });
  var regionOk = {};
  (st.regions || []).forEach(function (r) { regionOk[r.regionId] = 1; });

  // A shipment belongs to the season if either end does.
  (st.shipments || []).forEach(function (x) {
    if (regionOk[x.fromRegion] || regionOk[x.toRegion]) mine[x.shipId] = 1;
  });

  st.events     = (st.events     || []).filter(function (e) { return regionOk[String(e.regionId || '')]; });
  var allHolders = (st.holders || []).slice();
  st.holders    = (st.holders    || []).filter(function (h) { return regionOk[String(h.regionId)]; });
  st.partners   = (st.partners   || []).filter(function (x) { return regionOk[String(x.regionId)]; });
  /* b524 (Gita, 21 Dec Build Note: "I sent stock to Gita Govinda, but I also sent stock to another person as well. Why
     isn't it showing up here?"): a batch whose ends are both outside this season (one sent to Global Level, say) still
     belongs in its sender's and watchers' 🔔 "You sent stock to …". The state is shared by everyone in the season, so it
     carries every such batch that is on the way or arrived in the last 30 days; the app keeps only the person's own. */
  var shipCut = Date.now() - 30 * 864e5;
  st.sentShips = (st.shipments || []).filter(function (x) {
    if (regionOk[x.fromRegion] || regionOk[x.toRegion]) return false;
    if (!x.sentById && !(x.monitor && x.monitor.ids && x.monitor.ids.length)) return false;
    return x.status !== 'ARRIVED' || bcTime_(x.arrivedAt) >= shipCut;
  }).map(function (x) {
    return { shipId: x.shipId, toLoc: x.toLoc, toRegion: x.toRegion, receiver: x.receiver, receiverPhone: x.receiverPhone,
             carrier: x.carrier, sentBy: x.sentBy, sentById: x.sentById, monitor: x.monitor, manifest: x.manifest,
             status: x.status, createdAt: x.createdAt, arrivedAt: x.arrivedAt, sentShip: true };
  });
  st.shipments  = (st.shipments  || []).filter(function (x) { return regionOk[x.fromRegion] || regionOk[x.toRegion]; });
  st.inventory  = (st.inventory  || []).filter(function (i) { return mine[String(i.location)]; });
  st.sales      = (st.sales      || []).filter(function (x) { return mine[String(x.location)]; });
  st.stockMoves = (st.stockMoves || []).filter(function (m) {
    return mine[String(m.fromLoc)] || mine[String(m.toLoc)];
  });
  st.cash       = (st.cash       || []).filter(function (c) {
    return mine[String(c.fromAcct)] || mine[String(c.toAcct)]
        || String(c.fromAcct) === 'BANK' || String(c.toAcct) === 'BANK';
  });
  st.costs = (st.costs || []).filter(function (c) { return mine[String(c.location)]; });
  if (st.poPays) st.poPays = st.poPays.filter(function (x) { return mine[String(x.location)]; });   // b647
  if (st.handovers) st.handovers = st.handovers.filter(function (h) { return mine[String(h.location)]; });
  if (st.exhibits) st.exhibits = st.exhibits.filter(function (x) { return mine[String(x.location)]; });   // b587
  if (st.payTx) st.payTx = st.payTx.filter(function (x) { return mine[String(x.location)] || (_meEmail && x.ownerId === String(_meEmail).toLowerCase()); });   // b588
  if (st.rcHolds) st.rcHolds = st.rcHolds.filter(function (x) { return mine[String(x.location)] || (_meEmail && x.ownerId === String(_meEmail).toLowerCase()); });   // b612
  if (st.mismatches) st.mismatches = st.mismatches.filter(function (m) { return mine[String(m.location)]; });
  if (st.stockReqs) st.stockReqs = st.stockReqs.filter(function (r) { return mine[String(r.location)] || regionOk[r.toRegion]; });
  if (st.instPlans) st.instPlans = st.instPlans.filter(function (r) { return mine[String(r.location)]; });
  if (st.saleShips) st.saleShips = st.saleShips.filter(function (r) { return mine[r.location]; });   // b633
  // Requests this season's regions were asked to fulfill, wherever they came from.
  st.remote = (st.remote || []).filter(function (x) { return regionOk[String(x.fulfilBy)]; });
  /* Change follows the money, so it can be sitting with a coordinator rather
     than at a place. Keeping only the places made it disappear from the app
     the moment it was banked — while still being owed to whoever lent it. */
  st.change = (st.change || []).filter(function (c) {
    var l = String(c.loc);
    return mine[l] || l === 'BANK' || l.indexOf('BANK_') === 0;
  });
  var payoutOk = {};
  st.partners.forEach(function (x) { payoutOk[x.partnerId] = 1; });
  st.payouts = (st.payouts || []).filter(function (x) { return payoutOk[String(x.partnerId)]; });
  st.locNames = locNames_(st, allHolders);
  /* b524 (Gita, 21 Dec Build Note: "Sub ware-houses should be showing here."): every season's sub-warehouses, so the
     places lists can offer Global Level's (and another season's) under their warehouse. */
  st.allHolders = allHolders.map(function (h) { return { holderId: h.holderId, regionId: h.regionId, name: h.name }; });
  return st;
}
/* b524 (Gita, 21 Dec Build Note: "This should show the location's former name. If this ever happens, then it should say
   the locations former name. Sent from LOCATION NAME (No Longer in System)"): the names of the places in this season's
   stock moves that the season's own lists do not hold. A sub-warehouse of another season or of Global Level keeps its
   name; a place since deleted goes by the name it had (a _meta "gone:<id>" row written when it was deleted).
   {id: {n: name, gone: true}} */
function locNames_(st, allHolders) {
  var known = {}, out = {}, need = {};
  known[HQ_WH] = 1;
  (st.regions || []).forEach(function (r) { known[String(r.whLoc)] = 1; });
  (st.allRegions || []).forEach(function (r) { known[String(r.whLoc)] = 1; });
  (st.events || []).concat(st.allEvents || []).forEach(function (e) { known[String(e.eventId)] = 1; });
  (st.holders || []).forEach(function (h) { known[String(h.holderId)] = 1; });
  (st.shipments || []).forEach(function (x) { known[String(x.shipId)] = 1; });
  (st.stockMoves || []).forEach(function (m) {
    [m.fromLoc, m.toLoc].forEach(function (l) {
      l = String(l || '');
      if (l && !known[l] && !/^(BANK|OUTSIDE|WAREHOUSE)/.test(l) && !(st.goneTo || {})[l]) need[l] = 1;
    });
  });
  var ids = Object.keys(need); if (!ids.length) return out;
  var hs = {};
  (allHolders || []).forEach(function (h) { hs[String(h.holderId)] = h; });
  ids.forEach(function (l) { if (hs[l]) out[l] = { n: String(hs[l].name || '') + ' (storing books)' }; });
  if (ids.some(function (l) { return !out[l]; })) {
    objectsOf_('_meta').forEach(function (m) {
      var k = String((m && m.key) || '');
      if (k.indexOf('gone:') === 0 && need[k.slice(5)] && !out[k.slice(5)] && m.value) out[k.slice(5)] = { n: String(m.value), gone: true };
    });
  }
  return out;
}

/* The state and its revision number, read as ONE moment.

   The reply used to build the data and then read the revision number a second
   time. A save landing in between produced a reply stamped with the NEW
   revision but carrying the OLD data. The app trusts that stamp to decide which
   of its own pending changes the server already has — so it discarded a change
   the server had not yet sent back, and the transaction vanished until the next
   refresh brought it home. That was the "disappears, then reappears".

   Writes already take the script lock; reading under the same lock means no
   save can land between the two, so the stamp always matches the data. If the
   lock is momentarily unavailable, the revision is read BEFORE the data: the
   stamp can then only be older than the data, never newer, and an older stamp
   merely makes the app keep its copy a moment longer — it can never make a
   transaction disappear. */
/* The data a request's answer carries. All Sales (b354) gets Universal's copy,
   marked, so the page leaves out what is Universal's alone. */
function whoStateJson_(who) {
  if (who.combo) return comboStateJson_(who);
  // b568: someone who is also an Event Lead under a wider role still confirms cash handed to "the Event Lead".
  if (who.elEvents && !who.eventLead) {
    var one = Object.assign({}, who); delete one.elEvents;
    return '{"elEvents":' + JSON.stringify(who.elEvents) + ',' + whoStateJson_(one).replace(/^\s*\{/, '');
  }
  if (who.role !== 'admin') return JSON.stringify(scopedState_(who));
  if (who.inventory) return logisticsStateJson_();
  var s = stateJson_();
  return who.allSales ? '{"allSales":true,' + s.replace(/^\s*\{/, '') : s;
}

/* ---- Several roles at one place (b568) ----
   Gita, 23 Dec 2026: "If I give someone two roles at a place, it needs to give them effortless and seamless access
   to all the permissions in the combined roles." The server (people.js acting) hands over every role that adds
   something, in who.combo, selling and money first. Each is still held to its own rules and its own places:
   what they may do is what any one of them allows, and what they see is what any one of them sees. */
function comboPick_(who, action, params) {
  var seen = activeSeasonId_(), first = null, plain = /not available on this link|looks after the books only/;
  var there = function (w) { return w.role === 'admin' || whoSeason_(w) === seen; };
  // A role in another season than the one on screen is asked last (Logistics moves between seasons).
  var parts = who.combo.filter(there).concat(who.combo.filter(function (w) { return !there(w); }));
  for (var i = 0; i < parts.length; i++) {
    var p = JSON.parse(JSON.stringify(params));
    setSeasonContext_(parts[i].role === 'admin' ? seen : whoSeason_(parts[i]));
    try {
      assertAllowed_(parts[i], action, p);
      // A new event goes to the region it was asked for, never quietly to this role's own.
      if (action === 'createEvent' && params.regionId && p.regionId !== params.regionId) throw new Error('That region is outside what this role covers.');
      comboCheck_(parts[i], action, p);
    } catch (e) {
      // The reason that says most: a role that does this kind of thing but not here, before one that never does.
      if (!first || (plain.test(String(first.message)) && !plain.test(String(e.message)))) first = e;
      continue;
    }
    Object.keys(p).forEach(function (k) { params[k] = p[k]; });
    return parts[i];
  }
  setSeasonContext_(seen);
  throw first;
}
/* What some actions check only once they are under way: asked here first, so the next role gets its turn. */
function comboCheck_(w, action, p) {
  if (w.role === 'admin' && !w.inventory) return;
  var no = function () { throw new Error('That is outside what this role covers.'); };
  var find = function (list, id) { return list.filter(function (x) { return x.id === String(id || ''); })[0]; };
  var hit, regs;
  if (action === 'stockRequestSet') {
    hit = find(stockReqsAll_(), p.id);
    if (!hit) return;
    var st = String(p.status || ''), asked = stockReqAnswerer_(w, hit.toRegion, hit.toPerson), from = whoCovers_(w, hit.location);
    if (!(st === 'withdrawn' ? from : st === 'open' ? from || asked : asked)) no();
  } else if (action === 'handoverSort') {
    hit = find(handoversAll_(), p.id);
    if (!hit) return;
    var o = reconOwnerOf_(hit.location);
    if (w.inventory || !(mayLeadRecon_(w, hit.location) || (o && _meEmail && o.email === _meEmail))) no();
  } else if (action === 'reconOwner') {
    if (w.inventory || !mayLeadRecon_(w, String(p.location || ''))) no();
  } else if (action === 'handoverCash') {
    if (p.self && !(w.role === 'coordinator' || w.eventLead)) no();
  } else if (action === 'mismatchAnswer') {
    hit = find(mismatchesAll_(), p.id);
    if (hit && !(whoCovers_(w, hit.location) && (hit.kind === 'event' || w.seasonLead))) no();
  } else if (action === 'autoCloseAnswer') {
    hit = autoClosedAll_()[String(p.id || '')];
    if (hit && !autoCloseMine_(w, String(p.id || ''), hit)) no();
  } else if (action === 'setFulfilBy') {
    hit = saleRowById_(p.remoteSaleId);
    if (hit && !(whoHasRegion_(w, regionOfAnyLoc_(hit.o.location)) || (!String(p.fulfilBy || '') && whoHasRegion_(w, hit.o.fulfilBy)))) no();
  } else if (action === 'setEventPrices') {
    hit = eventById_(String(p.eventId || ''));
    if (hit && !whoHasRegion_(w, hit.regionId)) no();
  } else if (action === 'reconFix' && w.role === 'seller') {
    if (String((p.fix || {}).type || '') === 'accept') no();
  } else if ((action === 'undoActivity' || action === 'undoActivityPart') && w.role !== 'admin') {
    hit = dbHas_('_activity') ? objectsOf_('_activity').filter(function (r) { return String(r.id) === String(p.id || ''); })[0] : null;
    regs = String((hit && hit.regions) || '').split(',').filter(Boolean);
    if (hit && !farMine_(hit, w) && (!regs.length || regs.some(function (r) { return !whoHasRegion_(w, r); }))) no();
  }
  // A sale of several lines: one of this role's own places (the pre-order sheet's are anyone's to hand over, b462).
  if (p.bundle && w.role !== 'admin' && !(PO_SHEET_ACTS_[action] && poSheetSaleFor_(p, w))) {
    objectsOf_('_sales').forEach(function (r) {
      if (String(r.bundle || '') === String(p.bundle) && !whoCovers_(w, r.location)) throw new Error('That sale belongs to another location.');
    });
  }
}
/* What someone with several roles at one place is sent: every record any of the roles sees, once, in the usual
   order. `combo` tells the app what each role covers, so each place shows what the roles there allow. */
function comboStateJson_(who) {
  if (who.role !== 'admin') setSeasonContext_(whoSeason_(who));
  var sid = activeSeasonId_();
  var parts = who.combo.filter(function (w) { return w.role === 'admin' || whoSeason_(w) === sid; });
  var tag = getRev_() + '_' + sid + '_' + SERVER_BUILD + '_cb_' + JSON.stringify([who.elEvents || [], who.combo.map(function (w) {
    return [w.as, whoSeason_(w), w.regionId || '', w.role === 'seller' ? w.eventIds : 0]; })]);
  var hit = cacheGet_(tag);
  if (hit) return hit;
  var src = JSON.parse(stateJson_());
  var each = parts.map(function (w) {
    setSeasonContext_(sid);
    return w.role === 'admin' ? JSON.parse(logisticsStateJson_()) : scopedStateBuild_(w);
  });
  setSeasonContext_(sid);
  var ti = 0;
  parts.forEach(function (w, i) { if (w.role === who.role && whoRegions_(w).join() === whoRegions_(who).join() && !!w.inventory === !!who.inventory) ti = i; });
  var out = each[ti];
  each.forEach(function (st, i) {
    if (i === ti) return;
    ['eventPrices', 'closeDrafts'].forEach(function (k) { if (st[k]) out[k] = Object.assign({}, st[k], out[k]); });
    if (st.soldCounts) out.soldCounts = Object.assign({}, st.soldCounts, out.soldCounts);
  });
  var farMv = null;
  if (parts.some(farSends_)) {   // b683: each movement as the role that may see most of it has it
    var mvBy = {};
    each.forEach(function (st) { (st.stockMoves || []).forEach(function (r) { var k = String(r.id), s = JSON.stringify(r); if (!mvBy[k] || s.length > mvBy[k].length) mvBy[k] = s; }); });
    farMv = (src.stockMoves || []).filter(function (r) { return mvBy[String(r.id)]; }).map(function (r) { return JSON.parse(mvBy[String(r.id)]); });
  }
  Object.keys(src).forEach(function (k) {
    if (!Array.isArray(src[k]) || each.every(function (st) { return Array.isArray(st[k]) && st[k].length === src[k].length; })) return;
    var have = {};
    each.forEach(function (st) { (Array.isArray(st[k]) ? st[k] : []).forEach(function (r) { have[JSON.stringify(r)] = 1; }); });
    out[k] = src[k].filter(function (r) { return have[JSON.stringify(r)]; });
  });
  if (farMv) out.stockMoves = farMv;
  out.poSheet = poSheetForRoles_(src.poSheet, parts);   // b574: what any of the roles may see
  out.elEvents = who.elEvents || [];
  out.combo = parts.map(function (w) {
    return { as: w.as, role: w.role, regions: w.role === 'coordinator' ? whoRegions_(w) : [], events: w.role === 'seller' ? (w.eventIds || []) : [],
      season: w.seasonLead ? String(w.seasonId) : '', regionId: String(w.regionId || ''), eventLead: !!w.eventLead, seasonLead: !!w.seasonLead,
      inventory: !!w.inventory, logistics: !!w.logistics, invLead: !!w.invLead };
  });
  var s = JSON.stringify(out);
  try { cachePut_(s, tag); } catch (e) {}
  return s;
}

/* b470 (Gita 19 Dec: "I think everyone should be able to see number of books sold though. This is a commonly
   asked about number."): how many of each title were sold at each place, for those who see no sales. */
function soldCounts_(sales) {
  var out = {};
  (sales || []).forEach(function (x) {
    if (!x || String(x.type) !== 'SALE' || !x.bookId) return;
    var l = String(x.location || ''), b = String(x.bookId);
    (out[l] = out[l] || {})[b] = (out[l][b] || 0) + 1;
  });
  return out;
}

/* Logistics (b464, Gita: "Doesn't need to see any of the money. Doesn't need to see sales."):
   Universal's copy with the books and batches only, as the Inventory role sees its region. */
function logisticsStateJson_() {
  // Per season and build too, as stateJson_ is (b465: switching to Global Level showed the season before).
  var rev = getRev_() + '_' + activeSeasonId_() + '_' + SERVER_BUILD, hit = cacheGet_(rev + '_logistics');
  if (hit) return hit;
  var full = JSON.parse(stateJson_());
  full.inventoryOnly = true; full.logistics = true; full.hideMoney = true; full.hideBank = true;
  full.soldCounts = soldCounts_(full.sales);
  full.sales = []; full.cash = []; full.change = []; full.costs = []; full.handovers = []; full.instPlans = []; delete full.poPays; delete full.lyGross;
  if (full.recon) full.recon = full.recon.filter(function (r) { return r.kind !== 'pay'; });
  if (full.rcHolds) full.rcHolds = full.rcHolds.map(rcHoldNoMoney_);   // b612
  if (full.everywhere) { full.everywhere.sales = []; full.everywhere.costs = []; }
  if (full.saleShips) full.saleShips = full.saleShips.map(saleShipNoMoney_);   // b633
  if (full.everywhere && full.everywhere.saleShips) full.everywhere.saleShips = full.everywhere.saleShips.map(saleShipNoMoney_);
  var out = JSON.stringify(full);
  try { cachePut_(out, rev + '_logistics'); } catch (e) {}
  return out;
}

function consistentStateReply_(who) {
  var lock = LockService.getScriptLock();
  var held = false;
  try { lock.waitLock(20000); held = true; } catch (e) { /* fall through, safely */ }
  try {
    var rev = getRev_();
    var body = qrFull_(reconForMe_(whoStateJson_(who)));
    // The running version, stamped on the reply itself — never read from a saved copy.
    return '{"ok":true,"rev":' + rev + ',"build":"' + SERVER_BUILD + '","state":' + body + '}';
  } finally {
    if (held) lock.releaseLock();
  }
}

/* Every message the app shows is in English.

   The app's own errors are written in English. But errors raised by Google's
   services — a lock that timed out, a spreadsheet that could not be reached —
   arrive in the language of the Google account, which is how a Dutch message
   turned up in an English app. Those are recognized and replaced with an
   English explanation; the original is kept in the log for diagnosis. */
function englishError_(err) {
  var msg = String(err && err.message ? err.message : err || '');
  var name = String(err && err.name || '');
  /* Our own messages are thrown as plain Error, and the JavaScript engine's
     own errors are English too — both pass through untouched. Only Google's
     service exceptions, which follow the account's language, are replaced.
     (Guessing "foreign" from the words would misfire on a place like Kraków.) */
  var ours = { 'Error':1, 'TypeError':1, 'RangeError':1, 'ReferenceError':1, 'SyntaxError':1, '':1 };
  if (ours[name]) return msg;
  try { console.error('Service error (shown in English):', name, msg); } catch (e) {}
  var m = msg.toLowerCase();
  if (/lock|vergrendel|verrou|sperre|bloqueo/.test(m))
    return 'The system was busy with another save. Please try again in a moment.';
  if (/timed? ?out|time-out|tijdslimiet|zeitüberschreitung|délai/.test(m))
    return 'That took too long to finish. Please try again.';
  if (/quota|limit|limiet/.test(m))
    return 'Google limited how much can be done right now. Please try again shortly.';
  if (/permission|toestemming|autoris|berechtigung|access|toegang/.test(m))
    return 'The app does not have permission to do that. Check the deployment settings.';
  if (/spreadsheet|sheet|range|bereik/.test(m))
    return 'The spreadsheet could not be read or written just then. Please try again.';
  return 'Something went wrong on the server. Please try again.';
}

function stateJson_() {
  // Read the revision first: whatever we return is a snapshot OF that revision,
  // and it gets stored under that revision's key. A concurrent write moves the
  // revision on, so this snapshot can never be served as if it were newer.
  // Cached per season as well as per revision: two seasons at the same revision
  // are different states.
  var rev = getRev_() + '_' + activeSeasonId_();   // includes any link's pinned season
  /* And per version of this code: a copy made by an older deployment must never
     be served by a newer one — it carried the old version number, so the app
     warned "not updated" straight after a successful deploy. */
  rev += '_' + SERVER_BUILD;
  var hit = cacheGet_(rev);
  if (hit) return hit;
  var st = readState();
  // The currency each payment type arrives in, once any has been set (b210).
  var ptc = payTypeCurrencies_();
  if (Object.keys(ptc).length) st.payTypeCur = ptc;
  // The left-hand menu as Universal arranged it (b283, Reorganize Menu).
  var mo = menuOrder_();
  if (mo) st.menuOrder = mo;
  st.sections = sections_();   // b331
  if (propGet_('sections')) st.sectionsSet = true;   // once Edit Sections has been saved
  st.payTop = payTop_();
  if (LYGROSS_ON_) { var lg = lastYearGross_(st.events || []); if (Object.keys(lg).length) st.lyGross = lg; }   // b674
  st.payAcct = payAcct_();                                  // b588: which payment accounts are in-house, and whose the others are
  if (dbHas_('_paytx')) st.payTx = payTxAll_();
  if (SALESHIP_ON_ && dbHas_('_saleships')) st.saleShips = saleShipsAll_();   // b633: sales shipped to their buyer
  if (dbHas_('_rchold')) st.rcHolds = rcHoldAll_().filter(function (r) { return r.status === 'held' || r.status === 'back'; });   // b612
  /* Who made each sale, by sign-in, and the cash handed to Event Leads (b223) —
     sent only once there are any, so nothing changes for a tour without them. */
  if (dbCols_('_sales').indexOf('soldById') >= 0) {
    var byId = {};
    objectsOf_('_sales').forEach(function (r) { if (r.soldById) byId[String(r.saleId)] = String(r.soldById); });
    (st.sales || []).forEach(function (x) { if (byId[x.saleId]) x.soldById = byId[x.saleId]; });
  }
  if (PO_PAY_ON_ && dbCols_('_sales').indexOf('payPlace') >= 0) {   // b647
    var payAt = {};
    objectsOf_('_sales').forEach(function (r) { var o = payPlace_(r); if (o) payAt[String(r.saleId)] = o; });
    (st.sales || []).forEach(function (x) { if (payAt[x.saleId]) x.payAt = payAt[x.saleId]; });
  }
  if (dbHas_('_handovers')) st.handovers = handoversAll_();
  if (dbHas_('_exhibit')) st.exhibits = exhibitsOpen_();   // b587: copies being exhibited
  if (dbHas_('_mismatches')) st.mismatches = mismatchesAll_();
  var printed = Object.keys(printedBooks_());   // b569: titles whose every copy was entered with a printing cost
  if (printed.length) st.printed = printed;
  if (dbHas_('_recon')) { st.recon = reconAll_(); var still = reconStillHere_(st.recon); st.recon.forEach(function (r) { if (still[r.id] && still[r.id].sold) r.soldAfter = still[r.id].sold; }); if (st.recon.some(function (r) { return r.note; })) st.reconNotes = true; }
  // Events' own prices (b225), only once any is set.
  var evp = eventPricesForState_();
  if (evp) st.eventPrices = evp;
  // At HQ, every season's records ride along, taken before HQ's own trim.
  if (isHQ_()) st.everywhere = everywhere_(st.sales, st.inventory);
  if (st.everywhere && st.saleShips) st.everywhere.saleShips = st.saleShips;   // b633
  // Each person's own cash over every season (b581): already read above, trimmed to the season below.
  if (st.everywhere) { st.everywhere.cash = st.cash || []; st.everywhere.handovers = st.handovers || []; st.everywhere.change = st.change || []; }
  // b462: the season's pre-order spreadsheet list, for every seller at every event (Gita's exception).
  var pol = poSheetList_(activeSeasonId_());
  if (pol) st.poSheet = pol;
  var sst = scopeToSeason_(st), poPays = poPaysFor_(sst.sales);
  if (poPays.length) sst.poPays = poPays;   // b647: an event's sellers are not sent the city's sale itself
  var str = JSON.stringify(sst);
  cachePut_(str, rev);
  return str;
}

/* ============================ SETUP ============================ */

function initialize() {
  ensureReady(true);
  // Repairs above can change how existing rows read, so the cached state must
  // not survive them.
  cacheClear_();
  hideDataSheets_();
  removeStaleTabs_();
  flushStockMoves_();
  installTrigger_();
  markDirtyAll_();
  checkDriveAccess();              // says in the log whether filing will work
  // Deliberately NOT rendering the sheets here. Setting up the data takes a
  // moment; rebuilding every regional and season file can take minutes, and
  // Apps Script stops a script after six — which made initialize look like it
  // had failed when the data part had in fact finished. The minute trigger
  // picks the rendering up, or press "Sync sheet" in the app.
}

/** Set up the data AND rebuild every sheet. Only for a small tour, or when you
    are happy to wait — initialize() alone is the safe one. */
function initializeAndRebuild() {
  initialize();
  syncSheets(true);
}

/* Run this from the editor to find out whether the app can file spreadsheets
   in Google Drive. It reports in the Execution log, in plain English.

   Selecting it and pressing Run is also the surest way to make Google ask for
   the Drive permission if it has not been granted: this function uses Drive
   directly, so Google cannot run it without asking first. */
function checkDriveAccess() {
  var msg;
  try {
    DriveApp.getRootFolder().getName();          // needs the Drive permission
    var f = driveRoot_();
    msg = 'OK — Drive access is working. Spreadsheets will be filed in the folder "' +
          f.getName() + '". Press "Rebuild spreadsheets now" (in Spreadsheet Links) to file them now.';
  } catch (e) {
    msg = 'NOT YET — the app cannot use Google Drive. ' +
          'Google said: ' + String(e && e.message || e) + '. ' +
          'See the setup note: the project may be limited to a fixed list of permissions.';
  }
  console.log(msg);
  return msg;
}

/* The master tab was renamed from "<name> — Warehouse" to "Summary" plus a
   separate "<name> — Warehouse Sales". Delete the old one so it does not linger
   as an out-of-date duplicate. */
function removeStaleTabs_() {
  var ss = SpreadsheetApp.getActive();
  var stale = ss.getSheetByName(getWarehouseName_() + ' \u2014 Warehouse');
  if (stale) {
    try { ss.deleteSheet(stale); } catch (err) { /* leave it if it is the only sheet */ }
  }
}

/* The 1-minute sheet-refresh trigger is a convenience, not a requirement: the app
   works fully without it (the ⇪ Sync sheet button does the same job on demand).
   So a missing trigger permission must never stop initialize from finishing. */
function installTrigger_() {
  try {
    var have = ScriptApp.getProjectTriggers().some(function (t) {
      return t.getHandlerFunction() === 'syncSheets';
    });
    if (!have) ScriptApp.newTrigger('syncSheets').timeBased().everyMinutes(1).create();
  } catch (err) {
    Logger.log('Could not install the auto-sync trigger (' + err + '). ' +
      'The app still works — use "Rebuild spreadsheets now" in Spreadsheet Links, or add the ' +
      'script.scriptapp scope to appsscript.json to enable auto-refresh.');
  }
}

function ensureReady(force) {
  // Checking five sheets on every single request was measurable overhead, so
  // the all-clear is remembered for an hour.
  if (!force) {
    if (tempGet_('tbs_ready_v4')) return;
  }

  dbCreate_('_meta',      ['key','value']);
  dbCreate_('_books',     ['id','name','cat','usd','pln','eur','sort']);
  dbCreate_('_custombooks',['id','name','cat','createdAt','partnerId','sort']);
  dbCreate_('_partners',  ['partnerId','regionId','name','note','createdAt','archived']);
  dbCreate_('_payouts',   ['id','partnerId','ts','cur','amt','note','method']);
  dbCreate_('_costs',     ['id','ts','location','category','payType','cur','amt','note','partnerId']);
  dbCreate_('_change',    ['id','ts','amt','cur','source','sourceName','loc','returnedAt','by']);
  dbCreate_('_labels',    ['key','text']);
  dbCreate_('_qr',        ['id','scope','label','caption','src','sort']);
  dbCreate_('_holders',   ['holderId','regionId','name','phone','note','createdAt','archived']);
  dbCreate_('_shipments', ['shipId','fromRegion','toRegion','mode','carrier','phone',
                        'tracking','trackingUrl','eta','note','status','createdAt','arrivedAt',
                        'manifest','origin']);
  dbCreate_('_regions',   ['regionId','name','whLoc','sort','createdAt','currencies','books','key','closedAt','seasonId']);
  dbCreate_('_seasons',   ['seasonId','name','sort','createdAt','closedAt']);
  dbCreate_('_prices',    ['regionId','bookId','cur','price']);
  dbCreate_('_events',    ['eventId','name','createdAt','regionId','key','closedAt','sort','payTypes']);
  dbCreate_('_inventory', ['location','bookId','qty']);
  dbCreate_('_sales',     SALES_HEADERS);
  dbCreate_('_cash',      ['id','ts','kind','fromAcct','toAcct','cur','amt','note','purpose','by','changeAmt','changeIds','changeRef']);
  dbCreate_('_org',       ['id','scope','category','sort','name','phone']);
  dbCreate_('_stockmoves',['id','ts','kind','fromLoc','toLoc','bookId','qty','note','fromBefore','fromAfter','toBefore','toAfter']);

  sheetsPrepare_();                      // phone columns as text, before anything is written

  /* A new spreadsheet starts with the book catalogue and nothing else: no
     region, no contacts, no payment codes. (It used to create a region named
     "Poland" with Polish prices, the original contact list and three personal
     payment codes — from when the app was Poland's alone.) Seasons, regions and
     everything in them are made in the app. */
  /* The built-in titles, written by position over whatever the first rows
     hold; anything else on those rows (a hand-placed sort) is kept. */
  var oldBooks = objectsOf_('_books');
  if (!oldBooks.length || force) {
    var seeded = BOOKS.map(function (b, i) {
      return Object.assign({}, oldBooks[i] || {}, { id: b.id, name: b.name, cat: b.cat, usd: b.usd, pln: b.pln, eur: b.eur });
    }).concat(oldBooks.slice(BOOKS.length).map(function (o) {
      return Object.assign({}, o, { id: '', name: '', cat: '', usd: '', pln: '', eur: '' });
    }));
    dbSave_('_books', seeded, ['id','name','cat','usd','pln','eur']);
  }

  migrateSeason_();
  dbAddCols_('_sales', ['soldBy']);
  dbAddCols_('_sales', ['changeamt']);
  dbAddCols_('_sales', ['changecur']);
  migrateSales_();
  tempPut_('tbs_ready_v4', '1', 3600);
}

/* One-time upgrade to the season/region/event hierarchy.

   Deliberately non-destructive: Poland's warehouse keeps the literal location id
   'WAREHOUSE', so every existing sale, inventory row, cash entry and stock move
   still points at exactly the right place. We only add the region record around
   them, stamp existing events with it, and scope existing org rows to it.      */
function migrateSeason_() {
  dbAddCols_('_events', ['regionId']);
  dbAddCols_('_org', ['scope']);
  dbAddCols_('_regions', ['currencies']);
  dbAddCols_('_regions', ['books']);
  dbAddCols_('_regions', ['key']);
  dbAddCols_('_events', ['key']);
  dbAddCols_('_events', ['closedAt']);
  dbAddCols_('_events', ['sort']);
  dbAddCols_('_events', ['hidden']);
  dbAddCols_('_shipments', ['manifest']);
  dbAddCols_('_custombooks', ['partnerId']);
  dbAddCols_('_payouts', ['method']);
  dbAddCols_('_shipments', ['origin']);
  dbAddCols_('_cash', ['purpose']);
  dbAddCols_('_cash', ['by']);
  dbAddCols_('_cash', ['changeAmt']);
  dbAddCols_('_cash', ['changeIds']);
  dbAddCols_('_cash', ['changeRef']);
  dbAddCols_('_regions', ['seasonId']);
  dbAddCols_('_events', ['payTypes']);
  dbAddCols_('_custombooks', ['sort']);
  dbAddCols_('_regions', ['bankName']);
  dbAddCols_('_regions', ['bookOrder']);
  dbAddCols_('_costs', ['partnerId']);
  dbAddCols_('_regions', ['sellerKey']);
  dbAddCols_('_regions', ['sellerScope']);
  dbAddCols_('_regions', ['payTypes']);
  dbAddCols_('_regions', ['closedAt']);

  var firstRegionId = '';

  /* Data from before regions existed (sales, stock, events at the literal
     WAREHOUSE) is adopted by a first region. A new spreadsheet has nothing to
     adopt, so it gets no region at all. */
  var legacy = !objectsOf_('_regions').length &&
    (objectsOf_('_sales').length || objectsOf_('_inventory').length || objectsOf_('_events').length);
  if (legacy) {
    // Named after whatever the warehouse was already called.
    var whName = String(getWarehouseName_() || 'Warehouse').trim() || 'Warehouse';
    firstRegionId = 'rg_' + Utilities.getUuid().slice(0, 6);
    // Poland's original three currencies, in the order the app has always shown them.
    dbInsert_('_regions', { regionId: firstRegionId, name: whName, whLoc: WAREHOUSE, sort: 0,
                            createdAt: new Date(), currencies: 'PLN,EUR,USD' });
  } else {
    var existing = regionsOrdered_();
    firstRegionId = existing.length ? existing[0].regionId : '';
  }

  // Stamp any event that predates regions onto the first region.
  if (firstRegionId) {
    dbUpdate_('_events', function (e) { return !String(e.regionId || '').trim(); }, { regionId: firstRegionId });
  }

  // Seed that region's prices from the built-in figures, so nothing changes for
  // Poland while later regions get their own pricing.
  if (dbHas_('_prices') && !objectsOf_('_prices').length && firstRegionId) {
    var rows = [];
    allBooks_().forEach(function (b) {
      rows.push({ regionId: firstRegionId, bookId: b.id, cur: 'PLN', price: Number(b.pln) || 0 });
      rows.push({ regionId: firstRegionId, bookId: b.id, cur: 'EUR', price: Number(b.eur) || 0 });
      rows.push({ regionId: firstRegionId, bookId: b.id, cur: 'USD', price: Number(b.usd) || 0 });
    });
    dbInsert_('_prices', rows);
  }

  repairOrgColumns_();

  // Existing org entries belong to that first region (they were written when the
  // warehouse WAS the whole world).
  if (firstRegionId) {
    dbUpdate_('_org', function (o) { return !String(o.scope || '').trim(); }, { scope: firstRegionId });
  }
}

/* Put the org chart back together after the column-order bug.

   When 'scope' was introduced it was appended to the END of the sheet, while
   the code wrote it SECOND. Rows saved in between landed one column out: the
   scope sat under "category", the category under "sort", and so on down the
   line — which is why contacts turned into phone numbers and event ids showed
   up as job titles. Detected by a category that is really a scope, so a healthy
   sheet is left completely alone. */
function looksLikeScope_(v) {
  v = String(v || '').trim();
  if (!v) return false;
  if (v === SEASON) return true;
  return /^(rg_|ev_|wh_)/i.test(v);
}

function repairOrgColumns_() {
  var rows = objectsOf_('_org');
  if (!rows.length) return;

  var shifted = rows.filter(function (r) { return looksLikeScope_(r.category); });
  if (!shifted.length) return;                 // nothing to do

  var fixed = rows.map(function (r) {
    if (!looksLikeScope_(r.category)) {
      return { id: String(r.id || ''), scope: String(r.scope || ''),
               category: String(r.category || ''), sort: Number(r.sort) || 0,
               name: String(r.name || ''), phone: String(r.phone || '') };
    }
    // Shift every field back one place to where it belongs.
    return {
      id: String(r.id || ''),
      scope: String(r.category || ''),
      category: String(r.sort || ''),
      sort: Number(r.name) || 0,
      name: String(r.phone || ''),
      phone: String(r.scope || '')
    };
  }).filter(function (r) { return r.category && (r.name || r.phone); });

  dbSave_('_org', fixed, ['id','scope','category','sort','name','phone']);
  console.log('Repaired ' + shifted.length + ' org row(s) shifted by the scope-column change.');
}

/* ---- Closing a place ------------------------------------------------------
   A closed event or region is finished with: nothing can be sold, moved or
   edited there again. The records stay fully visible — closing is about
   settling the books, not hiding them. Outstanding payments and undelivered
   pre-orders don't block closing, they just leave it marked as still having
   work attached. */
function closedAtOf_(loc) {
  loc = String(loc);
  var regs = regionsOrdered_();
  for (var i = 0; i < regs.length; i++) {
    if (regs[i].whLoc === loc) return regs[i].closedAt || '';
  }
  var evs = objectsOf_('_events');
  for (var j = 0; j < evs.length; j++) {
    if (String(evs[j].eventId) === loc) {
      if (evs[j].closedAt) return evs[j].closedAt;
      // An event inside a closed region is closed with it.
      var r = regionById_(String(evs[j].regionId || ''));
      return (r && r.closedAt) ? r.closedAt : '';
    }
  }
  return '';
}
function isClosedLoc_(loc) { return !!closedAtOf_(loc); }

/* Actions that change what happened somewhere. Reading is always allowed. */
var MUTATING_ACTIONS = {
  sell:1, sellBundle:1, donate:1, importSales:1, uncatSale:1, editSale:1, editBundle:1, deleteSale:1,
  settle:1, deliver:1, markPaid:1, instPay:1,
  transferBulk:1, transferExternal:1, adjustStockBulk:1, setStockBulk:1,
  undoStockMove:1, transferMulti:1, fulfilRemote:1, closeCount:1
};

/* Except these. Closing a place means no NEW business — but the promises it
   already made still have to be kept: a pre-order handed over, a debt paid.
   Allowing exactly these lets a partly-closed region finish settling itself,
   and it flips to fully closed the moment nothing is outstanding. */
var SETTLING_ACTIONS = {
  markPaid:1, giveChange:1, markDelivered:1, markDeliveredBundle:1, settle:1, deliver:1, instPay:1,
  // Reconciling a Count at Close (b359): explaining what is already there.
  reconPay:1, reconFix:1, reconNote:1, reconFileDel:1, handoverSort:1, reconOwner:1, reconExtraDel:1, rcHold:1, rcHoldSet:1, rcDraft:1
};

/* Still open business on one sale (b338, Gita: "The event is closed, but
   because the items are still pending, they are not closed"): money still
   owed or pending, change still owed, or a pre-order not yet handed over. */
function salePending_(r) {
  return pendingFlag_(r) || (Number(r.dueamt) || 0) > 0 || (Number(r.changeamt) || 0) > 0 ||
         (String(r.type) === 'PREORDER' && !isDelivered_(r));
}
/* A pre-order stays editable at a closed place after it is delivered too
   (b339, Gita: "the ability to edit pre-orders even after they're fulfilled
   in a closed event"). A delivered pre-order is filed as a SALE and only a
   delivery stamps dsource, so that is how it is known. */
function closedEditable_(r) {
  return salePending_(r) || (String(r.type) === 'SALE' && !!String(r.dsource || ''));
}
/* An edit of a sale (or multi-book sale) that is still pending may change it
   at its own closed place. Returns the places it may touch; moving it into
   ANOTHER closed place is still refused. */
var PENDING_EDITS_ = { editSale: 1, editBundle: 1 };
function pendingEditLocs_(action, params) {
  var ok = {};
  if (!PENDING_EDITS_[action]) return ok;
  var id = action === 'editBundle' ? String(params.bundle || '') : String(params.saleId || '');
  if (!id) return ok;
  var rows = objectsOf_('_sales').filter(function (r) {
    return action === 'editBundle' ? String(r.bundle) === id : String(r.saleId) === id;
  });
  if (rows.some(closedEditable_)) rows.forEach(function (r) { ok[String(r.location)] = 1; });
  return ok;
}

function assertNotClosed_(action, params) {
  if (SETTLING_ACTIONS[action]) return;      // finishing what was already promised
  if (!MUTATING_ACTIONS[action]) return;
  var stillOpen = pendingEditLocs_(action, params);
  var touched = [];
  ['location', 'from', 'to', 'fromLoc'].forEach(function (f) {
    if (params[f]) touched.push(String(params[f]));
  });
  (params.moves || []).forEach(function (m) {
    if (m && m.from) touched.push(String(m.from));
    if (m && m.to) touched.push(String(m.to));
  });
  if (params.saleId) {
    objectsOf_('_sales').forEach(function (r) {
      if (String(r.saleId) === String(params.saleId)) touched.push(String(r.location));
    });
  }
  for (var i = 0; i < touched.length; i++) {
    if (stillOpen[touched[i]]) continue;     // a pending item, at its own place
    if (isClosedLoc_(touched[i])) {
      throw new Error(locLabel_(touched[i]) + ' is closed. Reopen it first if something needs changing.');
    }
  }
}

/** Is there still work attached to these locations? */
function outstandingAt_(locs) {
  var mine = {}; locs.forEach(function (l) { mine[String(l)] = 1; });
  var owed = 0, undelivered = 0;
  tourSales_().forEach(function (r) {
    if (!mine[String(r.location)]) return;
    if (pendingFlag_(r) || (Number(r.dueamt) || 0) > 0) owed++;
    if (String(r.type) === 'PREORDER' && !isDelivered_(r)) undelivered++;
  });
  var out = { owed: owed, undelivered: undelivered };
  // A count still to look into is work left too (b224).
  var counts = mismatchesAll_().filter(function (m) { return m.status === 'open' && mine[m.location]; }).length;
  if (counts) out.counts = counts;
  // Gaps from a Count at Close still to explain (b359).
  var rec = reconAll_().filter(function (r) { return r.status !== 'done' && mine[r.location]; }).length;
  if (rec) out.recon = rec;
  return out;
}

function setClosed_(kind, id, when) {
  // Seasons too (b304, Change Location Order).
  var sheetName = kind === 'event' ? '_events' : kind === 'season' ? '_seasons' : '_regions';
  var idCol = kind === 'event' ? 'eventId' : kind === 'season' ? 'seasonId' : 'regionId';
  if (dbCols_(sheetName).indexOf('closedAt') < 0) throw new Error('That sheet has not been upgraded — run initialize.');
  var match = {}; match[idCol] = String(id);
  if (!dbUpdate_(sheetName, match, { closedAt: when })) throw new Error('That no longer exists.');
}

/* Close an event or a region, reconciling the shelves on the way out.

   `counts` is what was physically there at the end. Anything that differs from
   what the system expected is recorded as an adjustment with a note, so the
   discrepancy is visible in the transfer log rather than silently absorbed. */
/* Closing takes a while — a count, a checklist — so it can be saved part-way
   and picked up again, on any device. Kept until the place is closed. */
var CLOSE_DRAFT_PREFIX = 'cldraft:';
function doSaveCloseDraft(p) {
  var kind = String(p.kind || 'event'), id = String(p.id || '');
  if (!id) throw new Error('Nothing to save.');
  var key = CLOSE_DRAFT_PREFIX + kind + ':' + id;
  if (p.clear) { propDel_(key); return; }
  var d = p.draft || {};
  var draft = { checks: (d.checks || []).map(Number), counts: d.counts || {}, note: String(d.note || '').slice(0, 500),
                at: new Date().toISOString(), by: _cashBy || '' };
  propSet_(key, JSON.stringify(draft).slice(0, 8500));
}
function closeDrafts_() {
  var all = propAll_(), out = {};
  Object.keys(all).forEach(function (k) {
    if (k.indexOf(CLOSE_DRAFT_PREFIX) !== 0) return;
    try { out[k.slice(CLOSE_DRAFT_PREFIX.length)] = JSON.parse(all[k]); } catch (e) {}
  });
  return out;
}

/* b605 (Gita, live Build Note, 26 Dec: "An event shouldn't be considered closed until the persons handling cash marks it
   as Given to the global coordinator."): an event's cash counts as given once none is left at the event, and whatever
   left it went to Rasika (the BANK account), or was passed on in full by the place it went to first (one step: an event
   that sent its cash to the regional warehouse closes once the warehouse has nothing left in that currency).
   Returns the cash not yet given, per currency ({} when all of it is). Reads only the cash and sales already loaded. */
function eventCashNotGiven_(id) {
  id = String(id || ''); var cash = objectsOf_('_cash'), via = {}, bal = {};
  cash.forEach(function (c) {
    if (c && String(c.kind) === 'MOVE' && String(c.fromAcct) === id && String(c.toAcct) !== 'BANK' && String(c.toAcct) !== id) via[String(c.toAcct)] = 1;
  });
  var mine = function (a) { return a === id || via[a]; };
  var add = function (a, cur, n) { if (!mine(a) || !cur) return; (bal[a] = bal[a] || {})[cur] = (bal[a][cur] || 0) + n; };
  // One pass each over sales and cash: the same sums as cashBalance_, for the event and where its cash went.
  objectsOf_('_sales').forEach(function (x) {
    x = moneyAt_(x);   // b647
    var a = String(x.location || '');
    if (a === 'BANK' || !mine(a) || !received_(x)) return;
    eachLeg_(x, function (leg) { if (leg.type === 'Cash') add(a, leg.cur, Number(leg.amt) || 0); });
  });
  cash.forEach(function (c) {
    if (!c) return; var amt = Number(c.amt) || 0, cur = String(c.cur || '');
    if (String(c.kind) === 'MOVE') { add(String(c.fromAcct), cur, -amt); add(String(c.toAcct), cur, amt); }
    else add(String(c.toAcct), cur, amt);
  });
  var out = {};
  Object.keys(bal).forEach(function (a) {
    Object.keys(bal[a]).forEach(function (cur) { var b = round2_(bal[a][cur]); if (b > 0.005) out[cur] = round2_((out[cur] || 0) + b); });
  });
  return out;
}
function eventCashNotGivenText_(id) {
  var o = eventCashNotGiven_(id), ks = Object.keys(o);
  var t = ks.length ? ks.map(function (c) { return c + ' ' + o[c]; }).join(', ') : '';
  var g = GPAY_CLOSE_ON_ ? eventGpayNotGivenText_(id) : '';
  return t && g ? t + '; ' + g : t || g;
}
/* b623 (Gita, 27 Dec 9:23 AM IST: "Also event shouldn't close until out-of-house GPAys are transferred to Rasika"): practice.
   Money counted in Reconcile into an account that is not in-house (🏦 Payment Accounts) must have been transferred: marked
   Received, or Already transferred. Accounts not set either way are left out. */
var GPAY_CLOSE_ON_ = false;
function setGpayClose_(v) { GPAY_CLOSE_ON_ = !!v; }
function eventGpayNotGiven_(id) {
  id = String(id || ''); var acct = payAcct_(), last = {}, out = [];
  reconAll_().forEach(function (r) {
    if (r.location !== id || r.kind !== 'pay' || String(r.ptype) === 'Cash') return;
    var a = acct[String(r.ptype || '').toLowerCase()]; if (!a || a.inhouse) return;
    var k = String(r.ptype) + '|' + String(r.cur || ''), t = new Date(r.ts).getTime() || 0;
    if (!last[k] || t >= last[k].t) last[k] = { t: t, r: r };
  });
  var tx = dbHas_('_paytx') ? payTxAll_() : [];
  Object.keys(last).forEach(function (k) {
    var r = last[k].r, done = tx.filter(function (x) { return x.location === id && x.status === 'received' && String(x.fromType).toLowerCase() === String(r.ptype).toLowerCase() && String(x.cur) === String(r.cur); })
      .reduce(function (s2, x) { return s2 + (Number(x.amt) || 0); }, 0);
    var left = round2_((Number(r.counted) || 0) - done);
    if (left > 0.005) out.push(String(r.ptype) + ' ' + String(r.cur || '') + ' ' + left);
  });
  return out;
}
function eventGpayNotGivenText_(id) { var o = eventGpayNotGiven_(id); return o.length ? 'not yet transferred in-house: ' + o.join(', ') : ''; }
function doCloseLocation(p) {
  var kind = String(p.kind || 'event');
  var id = String(p.id || '');
  if (kind === 'region' && id === HQ_REGION) throw new Error('Global Level is never closed.');
  var locs = (kind === 'event') ? [id] : locsInRegion_(id);
  if (!locs.length) throw new Error('Nothing to close.');
  if (kind === 'event') {   // b605: not closed until its cash is given to Rasika
    var ng = eventCashNotGivenText_(id);
    if (ng) {
      var ngo = eventCashNotGiven_(id), ngc = Object.keys(ngo), ngg = GPAY_CLOSE_ON_ ? eventGpayNotGiven_(id) : [];
      var why = [];
      if (ngc.length) why.push('its cash has not been given to Rasika yet (' + ngc.map(function (c) { return c + ' ' + ngo[c]; }).join(', ') + '). In Track Cash, move it to Rasika');
      if (ngg.length) why.push('money in accounts that are not in-house has not been transferred yet (' + ngg.join(', ') + '). In Reconcile, use Ask to transfer, or Already transferred');
      throw new Error('This event can\'t close yet: ' + why.join('; and ') + '.');
    }
  }
  propDel_(CLOSE_DRAFT_PREFIX + kind + ':' + id);   // done with it

  var counts = p.counts || {};
  var map = loadInvMap_();
  var diffs = [];
  Object.keys(counts).forEach(function (compound) {
    // keys arrive as "location|bookId" so a region can count several places
    var bits = compound.split('|');
    var loc = bits.length > 1 ? bits[0] : locs[0];
    var bookId = bits.length > 1 ? bits[1] : bits[0];
    if (locs.indexOf(loc) < 0) return;
    var counted = Math.max(0, Math.round(Number(counts[compound])));
    if (isNaN(counted)) return;
    var expected = getQty_(map, loc, bookId);
    if (counted === expected) return;
    /* A count that does not match is not written over the records (b224): it is
       a cause for investigation. It is flagged to the next person up, who
       accepts the count or finds the error (see doMismatchAnswer). */
    diffs.push({ loc: loc, bookId: bookId, expected: expected, counted: counted });
  });
  if (diffs.length) {
    if (!dbHas_('_mismatches')) dbCreate_('_mismatches', MISMATCH_HEADERS);
    dbInsert_('_mismatches', diffs.map(function (d) {
      return { id: 'M' + Utilities.getUuid().replace(/-/g, '').slice(0, 10), ts: new Date(), kind: kind, placeId: id,
               location: d.loc, bookId: d.bookId, expected: d.expected, counted: d.counted,
               note: String(p.note || '').slice(0, 300), by: _cashBy, byId: _meEmail,
               status: 'open', answeredAt: '', answeredBy: '', answer: '' };
    }));
  }

  var closedNow = new Date();
  setClosed_(kind, id, closedNow);
  /* b499 (Gita, 20 Dec 1:03 PM IST, practice): "a notification should be sent to the leads of that place when it
     auto-closes ... leads at any level can approve or re-open." Kept in one prop row until a lead answers. */
  autoClosedNote_(kind, id, !!p.auto, String(p.season || activeSeasonId_() || ''));
  // Closing a region closes everything under it (b291, Gita): its open events close with it, at the same moment.
  if (kind === 'region') regionEventsSet_(id, '', closedNow);
  // A region's dollars stop moving the day it closes.
  if (kind === 'region') freezeRegionRates_(id, null);
  /* b470: an event that closed by itself, with no dates given, freezes its rates now. */
  if (kind === 'event' && p.auto) {
    var pd = {}; try { pd = ((JSON.parse(propGet_('placeDates') || '{}') || {}).events || {})[id] || {}; } catch (e) { pd = {}; }
    if (!pd.to) try { freezeEventRates_(id, null); } catch (e) {}
  }
  /* Only redraw the spreadsheets if the closing actually changed a number.

     A clean close — counts matching what the app expected — alters nothing but
     a status flag, so rebuilding the region's file (and re-running every
     currency conversion in it) is work for no result. When a count differs the
     stock really has moved, and then it is redrawn as usual. */
  if (diffs && diffs.length) {
    markDirtyRegions_([kind === 'event' ? regionOfLoc_(id) : id]);
  }
  return { diffs: diffs, outstanding: outstandingAt_(locs) };
}

/* ---- Count mismatches (b224) ----
   A closing count that differs from the records. The records stay as they were
   until the next person up looks into it: an event's goes to its Regional Lead,
   a region's to its Seasonal Lead (Universal stands in until Stage 2). They
   either ACCEPT the count — the difference is applied, with their name and
   reason — or mark it RESOLVED with what they found (a sale never recorded,
   books miscounted), and the records stay. */
var MISMATCH_HEADERS = ['id','ts','kind','placeId','location','bookId','expected','counted','note','by','byId',
                        'status','answeredAt','answeredBy','answer'];
function mismatchesAll_() {
  if (!dbHas_('_mismatches')) return [];
  return objectsOf_('_mismatches').filter(function (m) { return m && m.id; }).map(function (m) {
    return { id: String(m.id), ts: m.ts, kind: String(m.kind || 'event'), placeId: String(m.placeId || ''),
             location: String(m.location || ''), bookId: String(m.bookId || ''),
             expected: Number(m.expected) || 0, counted: Number(m.counted) || 0, note: String(m.note || ''),
             by: String(m.by || ''), status: String(m.status || 'open'),
             answeredAt: m.answeredAt ? dateText_(m.answeredAt) : '', answeredBy: String(m.answeredBy || ''),
             answer: String(m.answer || '') };
  });
}
function doMismatchAnswer(p, who) {
  var m = mismatchesAll_().filter(function (x) { return x.id === String(p.id || ''); })[0];
  if (!m) throw new Error('That count is no longer listed.');
  if (m.status !== 'open') return m.status;                      // already answered (a resend)
  var mayAnswer = who.role === 'admin' ||
    (who.role === 'coordinator' && (m.kind === 'event' || who.seasonLead) && whoLocs_(who).indexOf(m.location) >= 0);
  if (!mayAnswer) throw new Error(m.kind === 'event'
    ? 'Only the Regional Lead (or someone above) can settle this count.'
    : 'Only the Seasonal Lead (or someone above) can settle this count.');
  var why = String(p.answer || '').trim().slice(0, 300);
  if (!why) throw new Error('Say what you found, or why the count is accepted.');
  var accept = p.accept === true || String(p.accept) === 'true';
  if (accept) {
    var map = loadInvMap_();
    var before = getQty_(map, m.location, m.bookId);
    var after = Math.max(0, before + (m.counted - m.expected));
    if (after !== before) {
      setQty_(map, m.location, m.bookId, after);
      stockMoveAppend_({ kind: 'ADJUST', toLoc: m.location, bookId: m.bookId, qty: after - before,
        note: 'Closing count accepted — ' + why, toBefore: before, toAfter: after });
      saveInvMap_(map);
    }
  }
  dbUpdate_('_mismatches', { id: m.id }, { status: accept ? 'accepted' : 'resolved', answeredAt: new Date(),
    answeredBy: _cashBy, answer: why });
  markDirtyRegions_([regionOfLoc_(m.location)]);
  return accept ? 'accepted' : 'resolved';
}

/* ---- Count at Close and reconciling (b359, practice; Gita, 6 Dec) ----
   The inventory team counts the books left at an event and forwards them at
   once: the counted books move, and any shortfall stays behind at the event
   as "To reconcile" (the records still say they are there). The sales team
   counts the money (every payment method and currency) and answers each gap,
   helped by the app's suggestions. A fix is a real record (a gift, a sale, a
   payment changed, change given, a pre-order handed over), so the shortfall
   left at the event drains away as it is explained. Whatever nobody can
   explain goes to the Regional Lead, who accepts it.

   One row per gap: kind 'book' (bookId, expected, counted) or 'pay' (ptype,
   cur, expected, counted). status: open | lead | done. */
var RECON_HEADERS = ['id','ts','location','kind','bookId','ptype','cur','expected','counted','status','by','byId',
                     'answer','answeredBy','answeredAt','note','dest','files'];
function reconAll_() {
  if (!dbHas_('_recon')) return [];
  // Practice may still hold rows of a feature that was taken out (b599, b661): they are read by nothing.
  return objectsOf_('_recon').filter(function (r) { return r && r.id && !/^(before|after|got|out)$/.test(String(r.kind)); }).map(function (r) {
    return { id: String(r.id), ts: r.ts ? dateText_(r.ts) : '', location: String(r.location || ''), kind: String(r.kind || 'book'),
             bookId: String(r.bookId || ''), ptype: String(r.ptype || ''), cur: String(r.cur || ''),
             expected: Number(r.expected) || 0, counted: Number(r.counted) || 0, status: String(r.status || 'open'),
             by: String(r.by || ''), answer: String(r.answer || ''), answeredBy: String(r.answeredBy || ''),
             answeredAt: r.answeredAt ? dateText_(r.answeredAt) : '', note: String(r.note || ''), dest: String(r.dest || ''),
             files: String(r.files || '') };
  });
}
/* b569 (Gita, 23 Dec 10:52 PM IST: "right now, no one needs to see the reconcile notes other than me. This may
   change."): the notes leave the server for the app's owner only. Everyone else's copy has the same rows without
   the words. The copy is opened only when there is a note in it. To let more people see them, widen _meNotes. */
function reconForMe_(json) {
  json = rcDraftsIn_(json);   // b627
  if (_meNotes || json.indexOf('"reconNotes":true') < 0) return json;
  var st = JSON.parse(json);
  delete st.reconNotes;
  (st.recon || []).forEach(function (r) { r.note = ''; });
  return JSON.stringify(st);
}
function reconEnsure_() {
  if (!dbHas_('_recon')) dbCreate_('_recon', RECON_HEADERS);
  dbAddCols_('_recon', RECON_HEADERS);
}
function reconId_(want) {
  // The app may name the row itself, so a gap can be answered before its save comes back.
  want = String(want || '');
  if (/^R[A-Za-z0-9]{6,24}$/.test(want) && !reconAll_().some(function (r) { return r.id === want; })) return want;
  return 'R' + Utilities.getUuid().replace(/-/g, '').slice(0, 10);
}

/* The inventory team's count. counts = { bookId: n }, to = where the books go. */
/* Reconcile works at an event, and at a region's warehouse (b373, Gita: "I'd
   like to be able to reconcile regions too"). */
function reconPlaceOk_(loc) {
  if (eventById_(loc)) return true;
  return regionsOrdered_().some(function (r) { return r.whLoc === loc; });
}
function doCloseCount(p, who) {
  var loc = String(p.location || '');
  if (!reconPlaceOk_(loc)) throw new Error('Count at Close is for an event or a region.');
  // At a warehouse the counted books can simply stay where they are.
  /* b415: at an event too, when the count is saved first and the books then go back in loads
     (Reconcile's Save and Return to Warehouse). */
  var stay = String(p.dest || '') === loc && (!eventById_(loc) || !!p.keep);
  if (isClosedLoc_(loc)) throw new Error(locLabel_(loc) + ' is closed. Reopen it first.');
  var to = String(p.dest || '');
  if (!to || (to === loc && !stay)) throw new Error('Choose where the books are going.');
  if (who && who.role !== 'admin' && regionOfAnyLoc_(to) !== regionOfLoc_(loc)) {
    throw new Error('The books can go anywhere in this region. Ask Universal to send them further.');
  }
  if (isClosedLoc_(to)) throw new Error(locLabel_(to) + ' is closed.');
  if (p.edit) return reconCountEdit_(p, loc);
  var counts = p.counts || {};
  var map = loadInvMap_();
  var moves = [], gaps = [], extra = [];
  /* b569: extras of an earlier count are on the shelf already, their extra sale not yet deleted. A new count is
     weighed against the records without them, so counting again neither loses the note nor doubles it. */
  var was = {}, seen = {};
  /* b595 (Gita, 26 Dec 8:15 AM IST: "when there is an extra book logged in the system, it needs to appear as a negative
     number in the stock (so that when we fix the transaction we don't have to do anything extra"): the extras are not
     put on the shelf (p.minus, sent by the page). The shelf keeps what the records say and goes below zero once more
     leaves than that; deleting the wrong sale brings it back up (reconSettle_). Such a row says MINUS_ in ptype, and in
     cur what the records said at the count. */
  var minus = !!p.minus && stay;
  if (dbHas_('_recon')) reconAll_().forEach(function (r) {
    if (r.location === loc && r.kind === 'book' && r.status !== 'done' && r.counted > r.expected && r.ptype !== MINUS_) was[r.bookId] = (was[r.bookId] || 0) + r.counted - r.expected; });
  Object.keys(counts).forEach(function (bookId) {
    if (!bookById_(bookId)) return;
    var counted = Math.max(0, Math.round(Number(counts[bookId])));
    if (isNaN(counted)) return;
    seen[bookId] = 1;
    var here = getQty_(map, loc, bookId), base = here - (was[bookId] || 0);
    if (counted !== base) gaps.push({ bookId: bookId, expected: Math.max(0, base), counted: counted + Math.max(0, -base) });
    var put = minus ? base - here : counted > base ? counted - here : Math.max(0, base) - here;   // short: the records stay, as before
    if (put) extra.push({ bookId: bookId, qty: put, before: here });
    if (counted > 0) moves.push({ from: loc, to: to, bookId: bookId, qty: counted });
  });
  /* More counted than recorded: the extra copies are really here, so they are
     put on the event's shelf first (with a note) and travel with the rest. The
     gap is still listed, to be explained. */
  if (extra.length) {
    extra.forEach(function (x) {
      if (minus) map[invKey_(loc, x.bookId)] = x.before + x.qty; else addQty_(map, loc, x.bookId, x.qty);
      stockMoveAppend_({ kind: 'ADJUST', toLoc: loc, bookId: x.bookId, qty: x.qty,
        note: 'Count at Close: ' + Math.abs(x.qty) + (x.qty > 0 ? ' more than the records (to reconcile)' : ' fewer than counted before'), toBefore: x.before, toAfter: x.before + x.qty });
    });
    saveInvMap_(map);
  }
  if (moves.length && !stay) doTransferMulti({ moves: moves, note: 'Count at Close' + (p.note ? ' — ' + String(p.note).slice(0, 200) : '') });
  reconEnsure_();
  // A recount replaces the open book gaps of an earlier count here.
  objectsOf_('_recon').forEach(function (r) {
    if (String(r.location) === loc && String(r.kind) === 'book' && String(r.status) !== 'done' &&
        (seen[String(r.bookId)] || !(Number(r.counted) > Number(r.expected)))) dbDelete_('_recon', { id: String(r.id) });
  });
  // The count itself is kept (a match leaves no gap, but it was done).
  dbInsert_('_recon', [{ id: reconId_(), ts: new Date(), location: loc, kind: 'count', bookId: '', ptype: '', cur: '',
    expected: 0, counted: moves.reduce(function (t, m) { return t + m.qty; }, 0), status: 'done', by: _cashBy, byId: _meEmail,
    answer: '', answeredBy: '', answeredAt: '', note: String(p.note || '').slice(0, 300), dest: to }]);
  if (gaps.length) {
    dbInsert_('_recon', gaps.map(function (g) {
      var m = minus && g.counted > g.expected;
      return { id: reconId_((p.ids || {})[g.bookId]), ts: new Date(), location: loc, kind: 'book', bookId: g.bookId, ptype: m ? MINUS_ : '', cur: m ? String(g.expected) : '',
               expected: g.expected, counted: g.counted, status: 'open', by: _cashBy, byId: _meEmail,
               answer: '', answeredBy: '', answeredAt: '', note: String(p.note || '').slice(0, 300), dest: to };
    }));
  }
  markDirtyRegions_([regionOfLoc_(loc)]);
  return { gaps: gaps.length };
}

/* ✏️ Edit reconciliation (Gita, 28 Dec 2026: "Just what changes, changes."): the count that is there, with the counts that
   changed (p.counts holds only those). Its line and its differences keep who counted and when; p.entry = the books sent with
   it, still out, which count as here. */
function reconCountEdit_(p, loc) {
  var rows = reconAll_().filter(function (r) { return r.location === loc; }), t = function (r) { return new Date(r.ts).getTime(); };
  var c = rows.filter(function (r) { return r.kind === 'count'; }).sort(function (a, b) { return t(b) - t(a); })[0];
  if (!c) throw new Error('This count is no longer in the record. Refresh to see the latest.');
  var c0 = objectsOf_('_recon').filter(function (r) { return String(r.id) === c.id; })[0] || {};
  var out = {}, e = p.entry ? objectsOf_('_activity').filter(function (r) { return String(r.id) === String(p.entry); })[0] : null, map = loadInvMap_(), said = [];
  if (e) entryMoves_(e).forEach(function (r) { var m = moveShape_(r); if (m.from === loc) out[m.bookId] = (out[m.bookId] || 0) + m.qty; else if (m.to === loc) out[m.bookId] = (out[m.bookId] || 0) - m.qty; });
  Object.keys(p.counts || {}).forEach(function (b) {
    var got = Math.max(0, Math.round(Number(p.counts[b]))); if (!bookById_(b) || isNaN(got)) return;
    var r = rows.filter(function (x) { return x.kind === 'book' && x.bookId === b && Math.abs(t(x) - t(c)) < 5000; })[0], have = getQty_(map, loc, b);
    // Extras of a count from before b595 were put on the shelf: they come off it, as a new count does.
    var old = r && r.status !== 'done' && r.counted > r.expected && r.ptype !== MINUS_ ? r.counted - r.expected : 0;
    if (old) { addQty_(map, loc, b, -old); saveInvMap_(map);
      stockMoveAppend_({ kind: 'ADJUST', toLoc: loc, bookId: b, qty: -old, note: 'Count at Close: ' + old + ' fewer than counted before', toBefore: have, toAfter: have - old }); }
    var exp = r ? r.expected : Math.max(0, have + (out[b] || 0)), was = r ? r.counted : exp;
    if (got === was) return;
    said.push(bookName_(b) + ' ' + was + ' → ' + got);
    if (got === exp) { if (r) dbDelete_('_recon', { id: r.id }); return; }
    var set = { counted: got, status: 'open', answer: '', answeredBy: '', answeredAt: '', ptype: got > exp ? MINUS_ : '', cur: got > exp ? String(exp) : '' };
    if (r) dbUpdate_('_recon', { id: r.id }, set);
    else dbInsert_('_recon', [Object.assign({ id: reconId_((p.ids || {})[b]), ts: new Date(c.ts), location: loc, kind: 'book', bookId: b, expected: exp, by: c.by, byId: c0.byId, note: String(c.note || ''), dest: c.dest }, set)]);
  });
  var cSet = {};
  if (said.length && p.total !== undefined) cSet.counted = Math.max(0, Math.round(Number(p.total) || 0));
  if (p.note !== undefined && String(p.note).slice(0, 300) !== String(c.note || '')) { cSet.note = String(p.note).slice(0, 300); said.push('note changed'); }
  if (Object.keys(cSet).length) dbUpdate_('_recon', { id: c.id }, cSet);
  if (said.length) markDirtyRegions_([regionOfLoc_(loc)]);
  return { edit: said };
}

/* b569 (Gita, 24 Dec 9:36 AM IST): "When, in the reconcilation function, I have 1 more book than the count, then this
   goes to person in charge of reconciling to say, "Someone logged an extra sale for Sri Radha that needs to be
   deleted." When this particular deletion of Sri Radha occurs, it DOESN'T put books back on the shelf. So someone who
   has reconciliation permissions needs a special delete function." The count has put the book on the shelf already.
   p.id = the extra (a _recon row), p.saleId = the extra sale; none = no sale there is wrong, the note just goes. */
/* ---- Extra books as negative stock (b595) ----
   While an extra is open, what is really at the place = its stock + the extra, so its stock may go that far below 0. */
var MINUS_ = 'minus';
function reconMinus_(loc, book) {
  if (!dbHas_('_recon')) return [];
  return reconAll_().filter(function (r) { return r.kind === 'book' && r.ptype === MINUS_ && r.location === String(loc) && r.bookId === String(book); });
}
function reconSpare_(loc, book) {
  return reconMinus_(loc, book).reduce(function (n, r) { return n + (r.status === 'done' ? 0 : Math.max(0, r.counted - r.expected)); }, 0);
}
/* After any change: a sale of the title that is gone from there (deleted, moved, given another title, undone) settles
   that much of its extra, and so does stock put in at an event that is over. One row is written, and only then. A
   change that wrote _recon itself (an undo of one of these) has put it right already. */
function reconSettle_(action) {
  if (!STORE_.before || !STORE_.before('_inventory') || STORE_.before('_recon')) return;
  if (/^(sell|donate|transfer|sendShipment|receive|season)/.test(action) || !dbHas_('_recon')) return;
  var again = /^(undo|redo)/.test(action), byAdd = action === 'adjustStockBulk' || action === 'setStockBulk';
  var rows = reconAll_().filter(function (r) { return r.kind === 'book' && r.ptype === MINUS_ && (r.status !== 'done' || again); });
  if (!rows.length) return;
  var was = function (t) {
    var b = STORE_.before(t); if (!b) return null;
    return b.rows.map(function (a) { var o = {}; b.cols.forEach(function (h, i) { o[h] = a[i]; }); return o; });
  };
  var invWas = was('_inventory'), invNow = objectsOf_('_inventory'), soldWas = was('_sales'), soldNow = soldWas ? objectsOf_('_sales') : null, seen = {};
  rows.reverse().forEach(function (r) {   // the newest count of a title first, and only that one
    var k = invKey_(r.location, r.bookId); if (seen[k]) return; seen[k] = 1;
    var at = function (list) { return list.reduce(function (n, i) { return String(i.location) === r.location && String(i.bookId) === r.bookId ? n + (Number(i.qty) || 0) : n; }, 0); };
    var out = function (list) { return list.filter(function (s) { return String(s.bookId) === r.bookId && restoreLocOf_(s) === r.location; }).length; };
    var q0 = at(invWas), up = at(invNow) - q0, back = soldWas ? out(soldWas) - out(soldNow) : 0, n = 0;
    if (back > 0) n = Math.min(back, up);
    else if (back < 0) n = again ? Math.max(back, up, Number(r.cur) - r.expected) : 0;   // ↷: the sale is there again
    else if (byAdd) n = eventById_(r.location) ? up : Math.min(up, Math.max(0, -q0));
    n = Math.min(n, r.counted - r.expected);
    if (!n || (n < 0 && !(up < 0)) || (byAdd && n < 0)) return;
    var done = r.expected + n >= r.counted;
    dbUpdate_('_recon', { id: r.id }, { expected: r.expected + n, status: done ? 'done' : 'open', answer: done ? 'Corrected' : '',
      answeredBy: done ? _cashBy : '', answeredAt: done ? new Date() : '' });
  });
}
/* b665: how many of the counted copies are still there, for each open short count kept where it was: {row id: {here, sold}}.
   Books transferred away after the count are not the missing one being found. A sale logged after it may be, unless with it every
   counted copy has left. The same rule is in index.html (reconStillHere). */
function reconStillHere_(rows) {
  var open = rows.filter(function (r) { return r.kind === 'book' && r.status !== 'done' && r.counted < r.expected && r.dest === r.location; }), out = {};
  if (!open.length) return out;
  var sales = objectsOf_('_sales'), moves = dbHas_('_stockmoves') ? objectsOf_('_stockmoves') : [];
  open.forEach(function (r) {
    var t = bcTime_(r.ts), moved = 0, sold = 0;
    moves.forEach(function (m) {
      if (String(m.bookId) !== r.bookId || !String(m.fromLoc || '') || !(bcTime_(m.ts) >= t)) return;
      if (String(m.fromLoc) === r.location) moved += Number(m.qty) || 0;
      else if (String(m.toLoc) === r.location) moved -= Number(m.qty) || 0;
    });
    sales.forEach(function (s) { if (String(s.bookId) === r.bookId && restoreLocOf_(s) === r.location && bcTime_(s.ts) >= t) sold++; });
    var here = r.counted - moved;
    out[r.id] = { here: moved > 0 && here <= sold ? 0 : Math.max(0, here), sold: sold };
  });
  return out;
}
function reconExtraMay_(who, loc) {
  if (!who || who.inventory) return false;
  var o = reconOwnerOf_(loc);
  if (o && _meEmail && o.email === _meEmail) return true;
  return who.role === 'admin' || (whoCovers_(who, loc) && (who.role === 'coordinator' || (!!who.eventLead && !o)));
}
function doReconExtraDel(p, who) {
  var row = reconAll_().filter(function (r) { return r.id === String(p.id || '') && r.kind === 'book'; })[0];
  if (!row || row.location !== String(p.location || '')) throw new Error('That extra is no longer listed.');
  if (!reconExtraMay_(who, row.location)) throw new Error('Only the person in charge of reconciling here, or a lead above, can delete an extra sale.');
  if (row.status === 'done') return 'done';                       // already settled (a resend)
  if (!(row.counted > row.expected)) throw new Error('That title has no extra books.');
  if (row.ptype === MINUS_) throw new Error('Delete the wrong sale in the Sales Log. The stock then comes right by itself.');   // b595
  var id = String(p.saleId || ''), set = { status: 'done', answer: id ? 'Extra sale deleted' : 'No extra sale found', answeredBy: _cashBy, answeredAt: new Date() };
  if (id) {
    var all = objectsOf_('_sales'), s = all.filter(function (x) { return String(x.saleId) === id; })[0];
    if (!s) throw new Error('That sale is no longer in the log.');
    if (restoreLocOf_(s) !== row.location || String(s.bookId) !== row.bookId) throw new Error('That sale is not of this title here.');
    // What a multi-book sale still owes, or is owed, sits on its first line: it passes to the next one.
    if (String(s.bundle || '') && ((Number(s.dueamt) || 0) > 0 || (Number(s.changeamt) || 0) > 0)) {
      var next = all.filter(function (x) { return String(x.bundle || '') === String(s.bundle) && String(x.saleId) !== id && String(x.type) !== 'DONATION'; })[0];
      if (next) dbUpdate_('_sales', { saleId: String(next.saleId) }, { dueamt: s.dueamt, duecur: s.duecur, changeamt: s.changeamt, changecur: s.changecur });
    }
    doDeleteSale({ saleId: id }, true);
    if (row.counted - row.expected > 1) set = {};
    set.expected = row.expected + 1;
  }
  dbUpdate_('_recon', { id: row.id }, set);
  markDirtyRegions_([regionOfLoc_(row.location)]);
  return set.status ? 'done' : 'more';
}

/* The sales team's count of the money: [{ ptype, cur, expected, counted }].
   Every method counts, a match too, so the record shows it was checked. */
function doReconPay(p) {
  var loc = String(p.location || '');
  if (!reconPlaceOk_(loc)) throw new Error('Counting the money is for an event or a region.');
  var items = (p.items || []).map(function (it) {
    return { id: it.id, files: String(it.files || '').split(/\s+/).filter(function (f) { return /^n_[a-z0-9]{4,20}$/.test(f); }).join(' ').slice(0, 600),
             ptype: String(it.ptype || '').slice(0, 60), cur: String(it.cur || '').toUpperCase().slice(0, 6),
             expected: Math.round((Number(it.expected) || 0) * 100) / 100,
             counted: Math.round((Number(it.counted) || 0) * 100) / 100 };
  }).filter(function (it) { return it.ptype && it.cur; });
  if (!items.length) throw new Error('Enter at least one amount.');
  reconEnsure_();
  // b665: only the methods counted now are replaced; an open difference in another stays (GPay counted apart from the cash).
  var mine = {}, now = new Date(); items.forEach(function (it) { mine[it.ptype + '|' + it.cur] = 1; });
  objectsOf_('_recon').forEach(function (r) {
    if (String(r.location) === loc && String(r.kind) === 'pay' && String(r.status) !== 'done' && mine[r.ptype + '|' + r.cur]) dbDelete_('_recon', { id: String(r.id) });
  });
  dbInsert_('_recon', items.map(function (it) {
    var same = Math.abs(it.counted - it.expected) < 0.005;
    return { id: reconId_(it.id), ts: now, location: loc, kind: 'pay', bookId: '', ptype: it.ptype, cur: it.cur,
             expected: it.expected, counted: it.counted, status: same ? 'done' : 'open', by: _cashBy, byId: _meEmail,
             answer: same ? 'Matched' : '', answeredBy: same ? _cashBy : '', answeredAt: same ? new Date() : '', note: '', dest: '', files: it.files };
  }));
  markDirtyRegions_([regionOfLoc_(loc)]);
}

/* Take one screenshot off a saved money count (b370, Gita: "I need a way to
   delete uploaded screenshots or files anywhere you can upload screenshots or
   files"). One row changes; the count itself stays as it is. */
function doReconFileDel(p) {
  reconEnsure_();
  var id = String(p.id || ''), file = String(p.file || '');
  var row = reconAll_().filter(function (r) { return r.id === id && r.kind === 'pay' && r.location === String(p.location || ''); })[0];
  if (!row) throw new Error('That count is no longer there.');
  var left = String(row.files || '').split(/\s+/).filter(function (f) { return f && f !== file; }).join(' ');
  if (left === String(row.files || '')) return;
  dbUpdate_('_recon', { id: id }, { files: left });
  markDirtyRegions_([regionOfLoc_(row.location)]);
}

/* Reconcile's one general Notes box per event (b363, Gita: "Explanations
   aren't needed for the reconcile app, just have a general notes section").
   Kept as a single 'note' row; saving again replaces the text. */
function doReconNote(p) {
  var loc = String(p.location || '');
  if (!reconPlaceOk_(loc)) throw new Error('Reconcile notes are for an event or a region.');
  /* The event's one Flag (b367, Gita: "When something can't be resolved, there
     should be a flag button, and that flag will (when we create the comms
     system) be sent to someone specific"): kept on this same row, so a flag
     is one write. p.flag true / false; p.text when the notes change. */
  var hasText = p.text !== undefined, hasFlag = p.flag !== undefined;
  if (hasText && !_meNotes) throw new Error('The Reconcile notes are only for the app’s owner right now.');
  var text = String(p.text || '').slice(0, 4000);
  var flag = hasFlag ? { answer: p.flag ? 'flagged' : '', answeredBy: p.flag ? _cashBy : '', answeredAt: p.flag ? new Date() : '' } : {};
  reconEnsure_();
  var row = reconAll_().filter(function (r) { return r.location === loc && r.kind === 'note'; })[0];
  if (row) dbUpdate_('_recon', { id: row.id }, Object.assign(hasText ? { note: text, by: _cashBy, byId: _meEmail, ts: new Date() } : {}, flag));
  else dbInsert_('_recon', [Object.assign({ id: reconId_(p.id), ts: new Date(), location: loc, kind: 'note', bookId: '', ptype: '', cur: '',
    expected: 0, counted: 0, status: 'done', by: _cashBy, byId: _meEmail, answer: '', answeredBy: '', answeredAt: '', note: text, dest: '', files: '' }, flag)]);
  markDirtyRegions_([regionOfLoc_(loc)]);
}

/* One answer to a gap. fix.type:
   gift | sale       a book given away / sold and never recorded (sale: legs)
   delivered        an undelivered pre-order handed over (saleId)
   paytype          a recorded sale paid another way (saleId, legs)
   change | expense money paid out of the box (amt, cur, text)
   paid             a pending payment that was in fact paid (saleId)
   note             explained, records unchanged
   lead             nobody knows: to the Regional Lead
   accept           Regional Lead (or above): the count stands
   done             close the row (its gap is explained) */
function doReconFix(p, who) {
  reconEnsure_();
  var row = reconAll_().filter(function (r) { return r.id === String(p.id || ''); })[0];
  if (!row) throw new Error('That gap is no longer listed.');
  if (who.role !== 'admin' && String(p.location || '') !== row.location) throw new Error('That gap is at another place.');
  if (row.status === 'done') return 'done';             // already answered (a resend)
  // The Inventory role (b360): book gaps only, and only in words or to the Regional Lead.
  if (who.inventory && (row.kind !== 'book' || ['note', 'lead'].indexOf(String((p.fix || {}).type || '')) < 0))
    throw new Error('The Inventory role can explain book gaps or pass them to the Regional Lead.');
  var loc = row.location, f = p.fix || {}, t = String(f.type || '');
  var by = String(p.by || _cashBy || '');
  var why = String(f.text || '').trim().slice(0, 300);
  var stamp = function (status, answer) {
    dbUpdate_('_recon', { id: row.id }, { status: status, answer: String(answer || '').slice(0, 300),
      answeredBy: _cashBy || by, answeredAt: new Date() });
  };
  var saleRow = function (id) {
    var s = objectsOf_('_sales').filter(function (r) { return String(r.saleId) === String(id || ''); })[0];
    if (!s || String(s.location) !== loc) throw new Error('That sale is not at ' + locLabel_(loc) + '.');
    return s;
  };
  var note = 'Found when reconciling' + (why ? ': ' + why : '');
  if (t === 'gift' || t === 'sale') {
    var bookId = String(f.bookId || row.bookId);
    var legs = t === 'gift' ? [{ type: 'Gift', cur: String(f.cur || row.cur || ''), amt: 0 }] : (f.legs || []);
    if (t === 'sale' && !legs.length) throw new Error('Say how it was paid.');
    doSell({ location: loc, bookId: bookId, legs: legs, by: by, comments: note, override: true });
  } else if (t === 'delivered') {
    doMarkDelivered({ saleId: String(f.saleId || ''), fromLoc: loc, fromStock: true });
  } else if (t === 'paytype') {
    var s = saleRow(f.saleId);
    var L = normalizeLegs_(f.legs || []);
    if (!L.length) throw new Error('Say how it was paid.');
    doEditSale({ saleId: String(s.saleId), legs: L, pending: truthyCell_(s.pending), dueamt: Number(s.dueamt) || 0,
                 duecur: String(s.duecur || ''), by: by,
                 comments: (String(s.comments || '') ? String(s.comments) + ' · ' : '') + 'Payment corrected when reconciling' });
  } else if (t === 'paid') {
    doMarkPaid({ saleId: String(saleRow(f.saleId).saleId) });
  } else if (t === 'change' || t === 'expense') {
    var amt = Math.round((Number(f.amt) || 0) * 100) / 100;
    var cur = String(f.cur || row.cur || '').toUpperCase();
    if (!(amt > 0) || !cur) throw new Error('Enter the amount.');
    cashAppend_({ kind: 'ADJUST', toAcct: loc, cur: cur, amt: -amt, purpose: 'RECON',
      note: (t === 'change' ? 'Change given back from the cash box' : 'Paid from the cash box') + (why ? ': ' + why : '') + ' (found when reconciling)' });
    markDirtyRegions_([regionOfLoc_(loc)]);
  } else if (t === 'note') {
    if (!why) throw new Error('Say what happened.');
  } else if (t === 'lead') {
    stamp('lead', why || 'Not known');
    return 'lead';
  } else if (t === 'accept') {
    var mayAccept = who.role === 'admin' || (who.role === 'coordinator' && whoLocs_(who).indexOf(loc) >= 0);
    if (!mayAccept) throw new Error('Only the Regional Lead (or someone above) can accept a count.');
    // b363 (Gita: "Explanations aren't needed"): accepting asks for no reason; a general note goes in Notes.
    if (row.kind === 'book') {
      var map = loadInvMap_(), before = getQty_(map, loc, row.bookId);
      if (before > 0) {
        setQty_(map, loc, row.bookId, 0);
        stockMoveAppend_({ kind: 'ADJUST', toLoc: loc, bookId: row.bookId, qty: -before,
          note: 'Count at Close accepted' + (why ? ' — ' + why : ''), toBefore: before, toAfter: 0 });
        saveInvMap_(map);
      }
    }
    stamp('done', 'Count accepted' + (why ? ' — ' + why : ''));
    markDirtyRegions_([regionOfLoc_(loc)]);
    return 'done';
  } else if (t !== 'done') {
    throw new Error('Unknown answer.');
  }
  /* Answered: the row stays open while some of its gap is left (a book row
     drains as its shortfall is recorded); "done" or a full answer closes it. */
  var left = reconLeft_(row);
  var label = ({ gift: 'Recorded as a gift', sale: 'Recorded the sale', delivered: 'Pre-order handed over',
    paytype: 'Payment corrected', paid: 'Marked paid', change: 'Change given back', expense: 'Paid from the box' })[t];
  var said = label ? label + (why ? ' (' + why + ')' : '') : (why || 'Explained');
  if (t === 'change' || t === 'expense') said = label + ': ' + f.amt + ' ' + String(f.cur || row.cur || '').toUpperCase() + (why ? ' (' + why + ')' : '');
  var all = (row.answer ? row.answer + ' · ' : '') + said;
  if (t === 'note' || t === 'done' || left === 0 || (row.kind === 'pay' && !f.keepOpen)) stamp('done', all);
  else dbUpdate_('_recon', { id: row.id }, { answer: all.slice(0, 300) });
  /* One fix can explain more than one gap (cash short and GPay over by the
     same sale): the app names the others, and they close with it. */
  (f.alsoIds || []).forEach(function (oid) {
    var o = reconAll_().filter(function (r) { return r.id === String(oid) && r.location === loc && r.status !== 'done'; })[0];
    if (o) dbUpdate_('_recon', { id: o.id }, { status: 'done', answer: 'Explained with the ' + (row.kind === 'pay' ? row.ptype + ' ' + row.cur : 'book') + ' gap',
      answeredBy: _cashBy || by, answeredAt: new Date() });
  });
  return 'ok';
}
/* How much of a book gap is still unexplained: the shortfall still sitting at
   the event (surplus rows wait for an answer). Money rows are worked out by
   the app from the records, so they close when answered. */
function reconLeft_(row) {
  if (row.kind !== 'book') return null;
  if (row.counted > row.expected) return null;
  return getQty_(loadInvMap_(), row.location, row.bookId);
}

/* The currencies a region's money is in: its own list, and any its sales, debts
   and costs actually used. */
function regionCurrencies_(regionId) {
  var locs = {}, out = {};
  locsInRegion_(regionId).forEach(function (l) { locs[l] = 1; });
  objectsOf_('_holders').forEach(function (h) { if (String(h.regionId || '') === String(regionId)) locs[String(h.holderId)] = 1; });
  var r = objectsOf_('_regions').filter(function (x) { return String(x.regionId) === String(regionId); })[0];
  if (r) parseCurList_(r.currencies).forEach(function (c) { out[c] = 1; });
  objectsOf_('_sales').forEach(function (s) {
    if (!locs[String(s.location)]) return;
    eachLeg_(s, function (l) { if (l.cur) out[String(l.cur).toUpperCase()] = 1; });
    if (s.duecur) out[String(s.duecur).toUpperCase()] = 1;
  });
  objectsOf_('_costs').forEach(function (c) { if (locs[String(c.location)] && c.cur) out[String(c.cur).toUpperCase()] = 1; });
  delete out.USD;
  return Object.keys(out).sort();
}

/* Store the rates a closed region's dollars are counted at.

   `rates` is given when filling in a region that closed before this existed
   (the rates of its closing day); otherwise today's — or, in a closed season,
   the season's frozen ones. Nothing is stored unless every currency the region
   used has a rate, so a region is never frozen with a currency worth zero. */
function freezeRegionRates_(regionId, given, asOf) {
  var curs = regionCurrencies_(regionId);
  var src = given, when = asOf || '';
  if (!src) {
    var fx = getRates_();
    if (!fx || !(fx.live || fx.frozen)) return false;   // offline: filled in later
    src = fx.RATES || {};
    when = fx.asOf || '';
  }
  var out = { USD: 1 };
  for (var i = 0; i < curs.length; i++) {
    var v = Number(src[curs[i]]);
    if (!(v > 0)) return false;
    out[curs[i]] = v;
  }
  dbAddCols_('_regions', ['frozenRates']);
  dbUpdate_('_regions', { regionId: String(regionId) },
            { frozenRates: JSON.stringify({ RATES: out, asOf: String(when), frozenAt: new Date().toISOString() }) });
  return true;
}

/* Regions closed before rates were frozen with them: look up the rates of the
   day each one closed (Frankfurter keeps the ECB's history) and store them.
   Currencies the ECB does not publish take today's rate, so the figures stop
   moving from here on. Runs in the background, a few regions at a time. */
function backfillRegionRates_() {
  if (!dbHas_('_regions')) return 0;
  var todo = objectsOf_('_regions').filter(function (r) {
    return r && r.regionId && r.closedAt && !r.frozenRates && String(r.regionId) !== HQ_REGION;
  }).slice(0, 5);
  var done = 0;
  todo.forEach(function (r) {
    try {
      var d = new Date(r.closedAt);
      if (isNaN(d)) return;
      var day = d.toISOString().slice(0, 10);
      var curs = regionCurrencies_(r.regionId);
      var rates = {};
      if (curs.length) {
        var h = fxGet_('https://api.frankfurter.app/' + day + '?from=USD&to=' + encodeURIComponent(curs.join(',')));
        if (h && h.rates) Object.keys(h.rates).forEach(function (c) { rates[String(c).toUpperCase()] = Number(h.rates[c]); });
        var ctx = _seasonOverride;
        setSeasonContext_('');
        try {
          var today = getRates_();
          if (today && today.live) curs.forEach(function (c) { if (!(rates[c] > 0)) rates[c] = Number((today.RATES || {})[c]); });
        } finally { setSeasonContext_(ctx); }
      }
      if (freezeRegionRates_(r.regionId, rates, day)) { done++; markDirtyRegions_([String(r.regionId)]); }
    } catch (e) { /* try again next time */ }
  });
  if (done) { cacheClear_(); bumpRev_(); }
  return done;
}

/* A region's events closed (or reopened) with it: only those whose closing
   matches `from` ('' = still open), so an event closed on its own day stays
   closed when the region reopens. */
function regionEventsSet_(regionId, from, to) {
  var t = function (v) { if (!v) return 0; var d = new Date(v).getTime(); return isNaN(d) ? -1 : d; };
  var want = t(from);
  objectsOf_('_events').forEach(function (e) {
    if (String(e.regionId || '') !== String(regionId)) return;
    if (t(e.closedAt) !== want) return;
    dbUpdate_('_events', { eventId: String(e.eventId) }, { closedAt: to });
  });
}
function doReopenLocation(p) {
  var kind = String(p.kind || 'event'), id = String(p.id || '');
  // Reopening a region reopens the events that closed with it (b291).
  if (kind === 'region') { var was = regionById_(id); if (was && was.closedAt) regionEventsSet_(id, was.closedAt, ''); }
  setClosed_(kind, id, '');
  // Open again: its dollars follow the rates again until it closes once more.
  if (kind === 'region' && dbCols_('_regions').indexOf('frozenRates') >= 0) {
    dbUpdate_('_regions', { regionId: id }, { frozenRates: '' });
  }
  /* b499 (Gita, 20 Dec 12:50 PM IST: "when we click "re-open" the event needs to fully re-open. It needs to be
     available in searches again, and all the interactivity needs to be restored. ... I re-opened two events, but
     they did not reappear in transfer searches."): The Manor reopened inside the still-closed UK region and the
     closed Europe Tour '26 season, which hide everything under them. So the places above open too: the region
     (only its own row; its other events stay closed) and the season. Only rows that were closed are written. */
  var rid = kind === 'event' ? String((eventById_(id) || {}).regionId || regionOfLoc_(id) || '') : id, seasonOpened = false;
  var reg = rid ? regionById_(rid) : null;
  if (kind === 'event' && reg && reg.closedAt) {
    setClosed_('region', rid, '');
    if (dbCols_('_regions').indexOf('frozenRates') >= 0) dbUpdate_('_regions', { regionId: rid }, { frozenRates: '' });
  }
  var sid = reg ? String(reg.seasonId || '') : '';
  if (sid) objectsOf_('_seasons').forEach(function (x) {
    if (String(x.seasonId) !== sid || !x.closedAt) return;
    var ch = { closedAt: '' }; if (dbCols_('_seasons').indexOf('frozenRates') >= 0) ch.frozenRates = '';
    dbUpdate_('_seasons', { seasonId: sid }, ch); seasonOpened = true;
  });
  /* b499: a place a person reopened is not closed again by the app's hourly look (practice) until something
     happens there; one prop row, written only here. b499 (Gita, 20 Dec 1:03 PM IST: "If a lead re-opens, the
     location must be manually closed after that."): never closed by the app again. */
  autoReopenedNote_([id].concat(kind === 'event' && reg && reg.closedAt ? [rid] : []).concat(seasonOpened ? [sid] : []));
  if (seasonOpened) { cacheClear_(); markDirtyAll_(); }
  else markDirtyRegions_([rid || (kind === 'event' ? regionOfLoc_(id) : id)]);
}
/* b502 (Gita, 20 Dec 1:40 PM IST: "if a lower-level location re-opens, it has to by nature of the request, re-open
   all the levels above. If italy re-opens, then europe tour has to re-open."): b499 does this for every re-open
   from now on. Places re-opened before b499 went live (Italy, The Manor on 20 Dec) still sit under a closed
   region or season, so once, the levels above every place re-opened since 19 Dec and still open are re-opened.
   Writes only the closed rows above them, one Activity Log line each, and one prop row so it never runs again. */
var REOPEN_FIX_KEY = 'reopenFix502';
function reopenParentsFix_() {
  if (propGet_(REOPEN_FIX_KEY) || !dbHas_('_activity')) return 0;
  propSet_(REOPEN_FIX_KEY, new Date().toISOString());
  var since = new Date('2026-12-19T00:00:00Z').getTime(), done = 0;
  var evs = objectsOf_('_events'), regs = objectsOf_('_regions'), sns = objectsOf_('_seasons');
  var log = function (sid, text) {
    try { dbInsert_('_activity', { id: 'A' + Utilities.getUuid().replace(/-/g, '').slice(0, 10), ts: new Date(), season: sid, who: 'The app',
      action: 'reopenLocation', text: text, locs: '', regions: '', moves: '', undo: '', undoneAt: '', undoneBy: '', parts: '', undoneParts: '', jrn: '' }); } catch (e) {}
  };
  var openSeason = function (sid, why) {
    var sn = sns.filter(function (x) { return String(x.seasonId) === sid && x.closedAt; })[0]; if (!sn) return;
    var ch = { closedAt: '' }; if (dbCols_('_seasons').indexOf('frozenRates') >= 0) ch.frozenRates = '';
    dbUpdate_('_seasons', { seasonId: sid }, ch); sn.closedAt = ''; done++;
    log(sid, 'Reopened season ' + sn.name + ' (' + why + ' was re-opened)');
  };
  var openRegion = function (r, why) {
    if (r.closedAt) {
      var ch = { closedAt: '' }; if (dbCols_('_regions').indexOf('frozenRates') >= 0) ch.frozenRates = '';
      dbUpdate_('_regions', { regionId: String(r.regionId) }, ch); r.closedAt = ''; done++;
      log(String(r.seasonId || ''), 'Reopened ' + r.name + ' (' + why + ' was re-opened)');
    }
    openSeason(String(r.seasonId || ''), why);
  };
  objectsOf_('_activity').forEach(function (a) {
    if (String(a.action) !== 'reopenLocation' || String(a.who) === 'The app') return;
    var t = new Date(a.ts).getTime(); if (!(t >= since)) return;
    var name = String(a.text || '').replace(/^Reopened /, ''), sid = String(a.season || '');
    var inSn = function (r) { return !sid || String(r.seasonId) === sid; };
    var r = regs.filter(function (x) { return inSn(x) && String(x.name) === name && !x.closedAt; })[0];
    if (r) { openRegion(r, r.name); return; }
    var e = evs.filter(function (x) {
      if (x.closedAt) return false;
      var rr = regs.filter(function (y) { return String(y.regionId) === String(x.regionId); })[0];
      return rr && inSn(rr) && (String(x.name) === name || locLabel_(String(x.eventId)) === name); })[0];
    if (e) { var er = regs.filter(function (y) { return String(y.regionId) === String(e.regionId); })[0]; if (er) openRegion(er, e.name); }
  });
  if (done) { cacheClear_(); markDirtyAll_(); }
  return done;
}
var AUTO_REOPENED_KEY = 'acReopened', AUTO_CLOSED_KEY = 'acClosed';
function autoReopened_() { try { return JSON.parse(propGet_(AUTO_REOPENED_KEY) || '{}') || {}; } catch (e) { return {}; } }
function autoClosedAll_() { try { return JSON.parse(propGet_(AUTO_CLOSED_KEY) || '{}') || {}; } catch (e) { return {}; } }
/* An automatic close is noted for the leads (one prop row); a close by hand clears any note for that place. */
function autoClosedNote_(kind, id, auto, season) {
  try {
    var acl = autoClosedAll_();
    if (auto) { acl[id] = { kind: kind, at: Date.now(), season: String(season || (kind === 'season' ? id : '')) }; propSet_(AUTO_CLOSED_KEY, JSON.stringify(acl)); }
    else if (acl[id]) { delete acl[id]; propSet_(AUTO_CLOSED_KEY, JSON.stringify(acl)); }
  } catch (e) {}
}
/* Places a person reopened: never closed by the app again, and their notes go. One prop row (two if a note goes). */
function autoReopenedNote_(ids) {
  try {
    var ro = autoReopened_(), acl = autoClosedAll_(), had = false;
    ids.forEach(function (k) { if (!k) return; ro[k] = Date.now(); if (acl[k]) { delete acl[k]; had = true; } });
    Object.keys(ro).sort(function (a, b) { return ro[b] - ro[a]; }).slice(400).forEach(function (k) { delete ro[k]; });
    propSet_(AUTO_REOPENED_KEY, JSON.stringify(ro));
    if (had) propSet_(AUTO_CLOSED_KEY, JSON.stringify(acl));
  } catch (e) {}
}
/* b503 (Gita, 20 Dec 1:31 PM IST: "Seasons should auto close as well, in practice."): of the seasons given, the
   open ones whose every region is closed and that hold no books (Close Season's own two rules), never Global
   Level, never one a person reopened, and only one that has regions. */
function autoCloseSeasons_(ids) {
  var ro = autoReopened_(), out = [];
  (ids || []).forEach(function (id) {
    id = String(id || ''); if (!id || id === HQ_ID || ro[id] || out.indexOf(id) >= 0) return;
    var sn = seasonById_(id); if (!sn || sn.closedAt) return;
    var regs = allRegionsEverywhere_().filter(function (r) { return r.seasonId === id && String(r.regionId) !== HQ_REGION; });
    if (!regs.length || regs.some(function (r) { return !r.closedAt; })) return;
    if (seasonBooksLeft_(regs)) return;
    out.push(id);
  });
  return out;
}
/* b499 (Gita, 20 Dec 1:03 PM IST): who hears of an automatic close, and may approve or re-open it.
   "Event auto-closes - event lead and higher. Region auto-closes - regional lead and higher." */
function autoCloseMine_(who, id, a) {
  who = who || {}; if (!a) return false;
  if (who.role === 'admin') return true;
  if (who.inventory) return false;
  if (a.kind === 'season') return who.role === 'coordinator' && !!who.seasonLead && String(who.seasonId || '') === String(id);
  if (a.kind === 'region') return who.role === 'coordinator' && whoHasRegion_(who, id);
  if (who.role === 'coordinator') return whoCovers_(who, id);
  return who.role === 'seller' && !!who.eventLead && (who.eventIds || [who.eventId]).indexOf(String(id)) >= 0;
}
/* Approve (the close stands, the notice goes) or Re-open (fully, and never closed by the app again). */
function doAutoCloseAnswer(p, who) {
  var id = String(p.id || ''), acl = autoClosedAll_(), a = acl[id];
  if (!a) throw new Error('That automatic closing has already been answered.');
  if (!autoCloseMine_(who, id, a)) throw new Error('Only the leads of that place can answer this.');
  if (String(p.answer) === 'reopen') { if (a.kind === 'season') doReopenSeason({ seasonId: id }); else doReopenLocation({ kind: a.kind, id: id }); return 'reopened'; }
  delete acl[id]; propSet_(AUTO_CLOSED_KEY, JSON.stringify(acl));
  return 'approved';
}

/* ---- Devotee storage ---- */
/* Save a hand-picked order for regions or a region's events.

   Deliberately manual: which places matter most, and which are winding down,
   is a judgement about the tour rather than something a rule can infer. */
function doReorder(p) {
  var kind = String(p.kind || 'region');
  var ids = (p.ids || []).map(String);
  if (!ids.length) return;
  // Seasons too (b304, Change Location Order).
  var sheetName = kind === 'event' ? '_events' : kind === 'season' ? '_seasons' : '_regions';
  var idCol = kind === 'event' ? 'eventId' : kind === 'season' ? 'seasonId' : 'regionId';
  if (dbCols_(sheetName).indexOf('sort') < 0) throw new Error('That sheet has not been upgraded — run initialize.');
  dbUpdate_(sheetName, function (o) { return ids.indexOf(String(o[idCol])) >= 0; },
    function (o) { return { sort: ids.indexOf(String(o[idCol])) }; });
  markDirtyAll_();
}

/* One transfer, however many legs: from several shelves at once (a warehouse
   and its sub-warehouses), into several at once (an event's books split
   between devotees' homes), or simply one place to another — in this season or
   into another. Everything is checked before anything moves, so a transfer
   either happens whole or not at all. */
/* Edit (Gita, 28 Dec 2026, 6:31 PM IST: "'Edit' means I am taken to the protocol where I filled out the information. The
   information that I originally filled out appears in the protocol as I filled it out. When I change information, only the
   information I changed is updated. Nothing else is duplicated, recreated, or deleted. Just what changes, changes."):
   an edited transfer, Add Stock or batch in transit changes its own movements and its own Activity Log line. The books
   that did not change are not touched, each movement keeps its id, its time and who made it, shelves move by the
   difference only, and its costs stay tied to it. One more line in the log says who changed what. */
var _editOf = '';             // the entry a changed batch belongs to
var _editDid = null;          // what this edit's own log line says: {text, undo, locs, regions}; text '' = nothing changed
/* The entry an Edit was opened from. */
function editEntry_(p, who, actions, what) {
  var e = objectsOf_('_activity').filter(function (r) { return String(r.id) === String(p.replaces); })[0];
  if (!e) throw new Error('That entry is no longer in the log, so it cannot be edited.');
  if (e.undoneAt) throw new Error('That entry was already deleted, so it cannot be edited.');
  if (actions.indexOf(String(e.action)) < 0) throw new Error('Only ' + what + ' can be edited this way.');
  editMayTouch_(e, who);
  return e;
}
function editMayTouch_(e, who) {
  if (!who || who.role === 'admin' || farMine_(e, who)) return;
  var regs = String(e.regions || '').split(',').filter(Boolean);
  if (!regs.length || regs.some(function (r) { return !whoHasRegion_(who, r); })) throw new Error('This link can only edit stock changes in its own region.');
}
/* An entry's movements that are still in place. */
function entryMoves_(e) {
  var gone = String(e.undoneParts || '').split(',').filter(Boolean), want = {};
  String(e.moves || '').split(',').forEach(function (i) { if (i && gone.indexOf(i) < 0) want[i] = 1; });
  return objectsOf_('_stockmoves').filter(function (m) { return want[String(m.id)]; });
}
function moveShape_(m) {
  return { id: String(m.id), kind: String(m.kind), from: String(m.fromLoc || ''), to: String(m.toLoc || ''), bookId: String(m.bookId), qty: Math.round(Number(m.qty) || 0) };
}
/* Make these movements read as `want` ([{kind, from, to, bookId, qty}]), changing only what differs.
   o: ts, by, byId and note for a title that was not there before; pre = how its movements are named; used = ids never to
   be used again; noteWas = the note the entry had (its movements take the new one); ship = the batch the books are in
   (a correction that put copies back counts against what was sent); rename = name every movement after `pre` (a batch
   put straight on a shelf: its cost is tied to the name).
   Returns { was, now, changed }: the movements before and after, as the log reads them. */
function movesFit_(rows, want, o) {
  var ship = String(o.ship || ''), G = {}, W = {}, out = {}, plan = {};
  var keyOf = function (k, f, t, b) { return [k, f, t, b].join('\u0001'); };
  rows.forEach(function (r) {
    var m = moveShape_(r), back = !!ship && m.kind === 'TRANSFER' && m.from === ship;
    var k = back ? keyOf(m.kind, m.to, ship, m.bookId) : keyOf(m.kind, m.from, m.to, m.bookId);
    (G[k] = G[k] || { kind: m.kind, from: back ? m.to : m.from, to: back ? ship : m.to, bookId: m.bookId, list: [], sum: 0 });
    G[k].list.push({ r: r, q: back ? -m.qty : m.qty }); G[k].sum += back ? -m.qty : m.qty;
  });
  want.forEach(function (w) {
    var k = keyOf(w.kind, w.from, w.to, w.bookId);
    if (W[k]) W[k].qty += w.qty; else W[k] = { kind: w.kind, from: w.from, to: w.to, bookId: w.bookId, qty: w.qty };
  });
  var set = function (r, f) { var id = String(r.id); plan[id] = Object.assign(plan[id] || {}, f); }, drop = {}, add = [];
  var fit = function (g, w) {     // these movements now stand for w
    var moved = !(g.from === w.from && g.to === w.to);
    if (moved && g.kind === 'TRANSFER') g.list.forEach(function (x) { if (x.q < 0) { drop[String(x.r.id)] = 1; x.gone = 1; g.sum -= x.q; } });   // put back earlier: only the number that went counts
    var diff = w.qty - g.sum;
    if (diff) for (var i = g.list.length - 1; i >= 0 && diff; i--) {
      var x = g.list[i]; if (x.q * w.qty <= 0) continue;                 // a correction the other way stays
      var to = x.q + diff;
      if (to * w.qty > 0) { x.q = to; diff = 0; set(x.r, { qty: to }); } else { drop[String(x.r.id)] = 1; x.gone = 1; diff = to; }
    }
    if (diff) add.push({ kind: w.kind, from: w.from, to: w.to, bookId: w.bookId, qty: diff });
    if (moved) g.list.forEach(function (x) { if (!x.gone) set(x.r, { fromLoc: w.from, toLoc: w.to }); });
  };
  /* A title first found in a batch was never on a shelf. Once its number, or where it goes, changes it is taken as having
     been on the shelf it now leaves. */
  if (ship) Object.keys(G).forEach(function (k) {
    var g = G[k]; if (g.kind !== 'ADJUST' || g.to !== ship || !o.backTo || (want.length && want[0].kind !== 'TRANSFER')) return;
    delete G[k];
    var kin = Object.keys(W).filter(function (x) { return W[x].bookId === g.bookId; }), tk = kin[0];
    var has = kin.length === 1 && W[tk].to === ship ? (G[tk] ? G[tk].sum : 0) : NaN;
    if (tk && has + g.sum === W[tk].qty) { W[tk].qty -= g.sum; if (!W[tk].qty) delete W[tk]; return; }
    g.list.forEach(function (x) { set(x.r, { toLoc: tk ? W[tk].from : o.backTo }); });
  });
  Object.keys(W).forEach(function (k) { if (G[k]) { fit(G[k], W[k]); delete G[k]; delete W[k]; } });
  // A title still here that goes somewhere else, or leaves another shelf: the same movement, with its new place.
  [function (g, w) { return g.from === w.from; }, function (g, w) { return g.to === w.to; }, function () { return true; }].forEach(function (near) {
    Object.keys(W).forEach(function (k) {
      var w = W[k], hit = Object.keys(G).filter(function (x) { var g = G[x]; return g.bookId === w.bookId && g.kind === w.kind && g.sum * w.qty > 0 && near(g, w); })[0];
      if (hit) { fit(G[hit], w); delete G[hit]; delete W[k]; }
    });
  });
  // What is left was taken out, or is new. (A title corrected out of a batch earlier keeps its record.)
  Object.keys(G).forEach(function (k) { if (ship && !G[k].sum && want.length && want[0].to === ship) return; G[k].list.forEach(function (x) { drop[String(x.r.id)] = 1; }); });
  Object.keys(W).forEach(function (k) { if (W[k].qty) add.push(W[k]); });

  // Every row as it will read.
  var used = {}, was = rows.map(moveShape_), now = [], pre = String(o.pre || '').replace(/[^A-Za-z0-9\-]/g, '').slice(0, 24);
  (o.used || []).forEach(function (i) { used[String(i)] = 1; }); rows.forEach(function (r) { used[String(r.id)] = 1; });
  var n = rows.length, name = function (b, adj) {
    var id = pre + '_' + (adj ? b : n);
    while (used[id]) id = pre + '_' + (adj ? b + '_' + (n++) : ++n);
    used[id] = 1; return id;
  };
  var map = loadInvMap_(), start = {}, net = {};
  var shift = function (l, b, q) { if (l) { var k = l + '||' + b; net[k] = (net[k] || 0) + q; } };
  var effect = function (m, s) { if (m.kind === 'TRANSFER') shift(m.from, m.bookId, -s * m.qty); shift(m.to, m.bookId, s * m.qty); };
  was.forEach(function (m) { effect(m, -1); });
  var edits = [], gone = [], fresh = [];
  rows.forEach(function (r) {
    var id = String(r.id), f = plan[id] || {};
    if (drop[id]) { gone.push(r); return; }
    if (o.note !== undefined && String(r.note || '') === String(o.noteWas || '') && String(o.note) !== String(o.noteWas || '')) f.note = String(o.note);
    ['qty', 'fromLoc', 'toLoc'].forEach(function (h) { if (f[h] !== undefined && String(f[h]) === String(r[h] === null || r[h] === undefined ? '' : r[h])) delete f[h]; });
    if (o.rename) f.id = name(String(r.bookId), String(r.kind) === 'ADJUST');
    var m = moveShape_(Object.assign({}, r, f)); effect(m, 1); now.push(m);
    if (Object.keys(f).length) edits.push({ r: r, f: f, m: m });
  });
  add.forEach(function (w) {
    var m = { id: name(w.bookId, w.kind === 'ADJUST'), kind: w.kind, from: w.from, to: w.to, bookId: w.bookId, qty: w.qty };
    if (m.kind === 'TRANSFER' && m.qty < 0) { m.from = w.to; m.to = w.from; m.qty = -m.qty; }
    effect(m, 1); now.push(m); fresh.push(m);
  });
  if (!edits.length && !gone.length && !fresh.length) return { was: was, now: was, changed: false };

  // Checked whole before anything changes.
  Object.keys(net).forEach(function (k) {
    if (net[k] >= 0) return;
    var b = k.split('||'), have = getQty_(map, b[0], b[1]);
    if (have + net[k] < 0 && have + reconSpare_(b[0], b[1]) + net[k] < 0)
      throw new Error('Only ' + Math.max(0, have) + ' × ' + bookName_(b[1]) + ' at ' + locLabel_(b[0]) + ' now, and this change takes ' + (-net[k]) + ' from there. Nothing was changed.');
  });
  Object.keys(net).forEach(function (k) { var b = k.split('||'); start[k] = getQty_(map, b[0], b[1]); if (net[k]) { addQty_(map, b[0], b[1], net[k]); markDirty_(b[0]); } });
  if (Object.keys(net).some(function (k) { return net[k]; })) saveInvMap_(map);

  var num = function (v) { return v === '' || v === null || v === undefined || isNaN(Number(v)) ? '' : Number(v); };
  var at = function (l, b) { var v = start[l + '||' + b]; return v === undefined ? getQty_(map, l, b) : v; };
  var note = function (k, b, a) { if (_jrnSnap) _jrnEdit.push({ t: '_stockmoves', k: k, b: b, a: a }); };
  dbAddCols_('_stockmoves', ['by', 'byId']);
  edits.forEach(function (x) {
    var r = x.r, f = x.f, m = x.m;
    if (f.qty !== undefined || f.fromLoc !== undefined || f.toLoc !== undefined) {     // the counts either side read on
      if (m.kind === 'TRANSFER') { f.fromBefore = f.fromLoc !== undefined ? at(m.from, m.bookId) : num(r.fromBefore); f.fromAfter = f.fromBefore === '' ? '' : f.fromBefore - m.qty; }
      f.toBefore = f.toLoc !== undefined ? at(m.to, m.bookId) : num(r.toBefore); f.toAfter = f.toBefore === '' ? '' : f.toBefore + m.qty;
    }
    var id = String(r.id), before = jrnPlain_(r), after = jrnPlain_(Object.assign({}, r, f));
    if (f.id && f.id !== id) { note(id, before, null); note(f.id, null, after); } else note(id, before, after);
    dbUpdate_('_stockmoves', firstOnly_({ id: id }), f);
  });
  gone.forEach(function (r) { note(String(r.id), jrnPlain_(r), null); });
  if (gone.length) { var g = {}; gone.forEach(function (r) { g[String(r.id)] = 1; }); dbDelete_('_stockmoves', function (m) { return !!g[String(m.id)]; }); }
  if (fresh.length) dbInsert_('_stockmoves', fresh.map(function (m) {
    var fB = m.kind === 'TRANSFER' ? at(m.from, m.bookId) : '', tB = at(m.to, m.bookId);
    var r = { id: m.id, ts: o.ts ? new Date(o.ts) : new Date(), kind: m.kind, fromLoc: m.from, toLoc: m.to, bookId: m.bookId, qty: m.qty, note: String(o.note || ''),
      fromBefore: fB, fromAfter: fB === '' ? '' : fB - m.qty, toBefore: tB, toAfter: tB + m.qty, by: String(o.by || ''), byId: String(o.byId || '') };
    note(m.id, null, jrnPlain_(r));
    return r;
  }));
  _movesById = null;
  if (edits.concat(gone.map(function (r) { return { r: r }; })).some(function (x) { return String(x.r.kind) === 'ADJUST'; }) || fresh.some(function (m) { return m.kind === 'ADJUST'; })) printedForget_();
  return { was: was, now: now, changed: true };
}
/* Fields of an Activity Log line, changed in place; ↶ puts back only these. */
function entryPatch_(e, f) {
  var id = String(e.id), b = {}, a = {}, n = 0;
  Object.keys(f).forEach(function (k) {
    var x = jrnVal_(e[k]), y = jrnVal_(f[k]); x = x === null || x === undefined ? '' : x; y = y === null || y === undefined ? '' : y;
    if (String(x) !== String(y)) { b[k] = x; a[k] = y; n++; }
  });
  if (!n) return;
  if (_jrnSnap) _jrnEdit.push({ t: '_activity', k: id, p: 1, b: b, a: a });
  dbAddCols_('_activity', Object.keys(a));
  var set = {}; Object.keys(a).forEach(function (k) { set[k] = f[k]; });
  dbUpdate_('_activity', lastOnly_('_activity', { id: id }), set);
}
/* The entry reads as it would had it been entered this way: action and p are what would have made it. */
function entryRewrite_(e, action, p, result, now, who) {
  var d = describe_(action, p, result, now, who), gone = String(e.undoneParts || '').split(',').filter(Boolean), old = [], part = {};
  try { old = JSON.parse(String(e.parts || '[]')) || []; } catch (x) { old = []; }
  now.forEach(function (m) { part['b:' + m.bookId] = 1; });
  var kept = old.filter(function (x) { return gone.indexOf(String(x.id)) >= 0 && !part[String(x.id)]; });     // a line deleted earlier still shows
  gone = gone.filter(function (i) { return !part[i]; });
  var lines = d.undo && d.undo.type === 'moves' ? (JSON.parse(partsJson_(now) || '[]')).concat(kept) : [];
  entryPatch_(e, { action: action, text: String(d.text).slice(0, 900), locs: d.locs.join(','), regions: d.regions.join(','),
    moves: now.map(function (m) { return m.id; }).concat(gone.filter(function (i) { return i.indexOf('b:') !== 0; })).join(','),
    undo: d.undo ? JSON.stringify(d.undo) : String(e.undo || ''), parts: lines.length ? JSON.stringify(lines) : '', undoneParts: gone.join(',') });
  return d;
}
/* What an edit changed, in words. */
function movesDiffText_(was, now) {
  var sum = function (l) { var o = {}; l.forEach(function (m) { o[m.bookId] = (o[m.bookId] || 0) + m.qty; }); return o; };
  var set = function (l, f) { return l.map(function (m) { return m[f]; }).filter(function (x, i, a) { return x && a.indexOf(x) === i; }).sort(); };
  var a = sum(was), b = sum(now), out = [];
  Object.keys(a).forEach(function (k) { if (b[k] === undefined) out.push(bookName_(k) + ' ×' + Math.abs(a[k]) + ' taken out'); else if (a[k] !== b[k]) out.push(bookName_(k) + ' ' + a[k] + ' → ' + b[k]); });
  Object.keys(b).forEach(function (k) { if (a[k] === undefined) out.push(bookName_(k) + ' ×' + Math.abs(b[k]) + ' put in'); });
  [['from', 'from'], ['to', 'to']].forEach(function (f) {
    var x = set(was, f[0]), y = set(now, f[0]);
    if (x.join() !== y.join() && y.length) out.push('now ' + (was[0] && was[0].kind === 'ADJUST' ? 'at ' : f[1] + ' ') + namesList_(y.map(locLabel_)) + (x.length ? ' (was ' + namesList_(x.map(locLabel_)) + ')' : ''));
  });
  return out;
}
/* The line an edit leaves in the log. Nothing changed: no line. */
function editSay_(e, what, fit, more, was) {
  var said = (fit.changed ? movesDiffText_(fit.was, fit.now) : []).concat(more || []);
  if (!said.length && fit.changed) said.push('how many went to each place');
  var locs = {}, regions = {};
  fit.was.concat(fit.now).forEach(function (m) { if (m.from) locs[m.from] = 1; if (m.to) locs[m.to] = 1; });
  Object.keys(locs).forEach(function (l) { var r = regionOfAnyLoc_(l); if (r) regions[r] = 1; });
  _editDid = { text: said.length ? 'Edited ' + what + (was ? ' (' + was + ')' : '') + ': ' + said.join(', ') : '',
    undo: { type: 'jrn', of: String(e.id) }, locs: Object.keys(locs), regions: Object.keys(regions) };
}
/* Where a transfer may go: real places, none being reconciled. */
function movesMayGo_(moves) {
  /* Both ends must be real places — a warehouse, an event or a sub-warehouse in
     any season. Books sent to a name the app does not know would simply vanish. */
  var known = {};
  allRegionsEverywhere_().forEach(function (r) { if (r.whLoc) known[r.whLoc] = 1; });
  objectsOf_('_events').forEach(function (e) { if (e.eventId) known[String(e.eventId)] = 1; });
  objectsOf_('_holders').forEach(function (h) { if (h.holderId && !truthyCell_(h.archived)) known[String(h.holderId)] = 1; });
  moves.forEach(function (m) {
    [m.from, m.to].forEach(function (l) {
      if (!known[l]) throw new Error('One of those places is no longer listed. Nothing was moved.');
    });
  });
  var busy = {};
  moves.forEach(function (m) { if (busy[m.to] === undefined) busy[m.to] = reconBusy_(m.to); if (busy[m.to]) throw new Error(RECON_BUSY_MSG); });
}
/* What an edit adds, which is all that has to be allowed again: [{from, to, bookId}] that were not there, or are more now. */
function movesNew_(rows, want) {
  var had = {};
  rows.forEach(function (r) { var m = moveShape_(r), k = m.from + '||' + m.to + '||' + m.bookId; had[k] = (had[k] || 0) + m.qty; });
  return want.filter(function (w) { return !(w.qty <= (had[w.from + '||' + w.to + '||' + w.bookId] || 0)); });
}
function offerMoved_(moves) {
  var byTo = {};
  moves.forEach(function (m) { (byTo[m.to] = byTo[m.to] || []).push(m.bookId); });
  Object.keys(byTo).forEach(function (l) { offerTitlesAt_(l, byTo[l]); });
}
function entryIds_(e) { return String(e.moves || '').split(',').concat(String(e.undoneParts || '').split(',')).filter(Boolean); }
function entryPre_(rows, p) { return (rows[0] ? String(rows[0].id).split('_')[0] : '') || String(p.movePrefix || '') || ('M' + Utilities.getUuid().slice(0, 7)); }

/* b590 (Madhu Krishna's App Improvement, live Build Note, 26 Dec; Gita: "have the edit button take the user to the
   protocol, don't just edit it in the activity log"): Edit on a transfer opens Transfer Stock filled in. */
function editTransfer_(p, who, moves) {
  var e = editEntry_(p, who, ['transferMulti'], 'a transfer'), rows = entryMoves_(e);
  if (!rows.length) throw new Error('Those movements are no longer in the record, so this cannot be edited.');
  var more = movesNew_(rows, moves); movesMayGo_(more);
  var noteWas = String(rows[0].note || ''), note = String(p.note || '');
  var fit = movesFit_(rows, moves.map(function (m) { return { kind: 'TRANSFER', from: m.from, to: m.to, bookId: m.bookId, qty: m.qty }; }),
    { ts: rows[0].ts || e.ts, by: rows[0].by, byId: rows[0].byId, note: note, noteWas: noteWas, pre: entryPre_(rows, p), used: entryIds_(e) });
  if (fit.changed) { offerMoved_(more); entryRewrite_(e, 'transferMulti', { note: note }, null, fit.now, who); }
  editSay_(e, 'a transfer', fit, fit.changed && note !== noteWas ? ['note changed'] : [], movesText_(fit.was));
}
/* b591 (Gita, 26 Dec: "Please make this for add stock as well"): the same for an Add Stock entry. */
function editAddStock_(p, who) {
  var e = editEntry_(p, who, ['adjustStockBulk'], 'an Add Stock entry'), rows = entryMoves_(e), loc = placeOf_(p.location);
  if (!rows.length) throw new Error('Those movements are no longer in the record, so this cannot be edited.');
  var want = (p.items || []).map(function (it) { return { kind: 'ADJUST', from: '', to: loc, bookId: String(it.bookId), qty: Math.round(Number(it.delta) || 0) }; })
    .filter(function (w) { return w.qty && bookById_(w.bookId); });
  if (!want.length) throw new Error('Enter at least one amount. To take the whole entry back, use Delete.');
  var less = {}, map = loadInvMap_();
  rows.forEach(function (r) { var m = moveShape_(r); if (m.to === loc) less[m.bookId] = (less[m.bookId] || 0) - m.qty; });
  want.forEach(function (w) { less[w.bookId] = (less[w.bookId] || 0) + w.qty; });
  warnPreorders_(p, loc, Object.keys(less).filter(function (b) { return less[b] < 0; }).map(function (b) { return { bookId: b }; }),
    function (it) { return Math.max(0, getQty_(map, loc, it.bookId) + less[it.bookId]); }, ['remove it', 'remove them']);
  var noteWas = String(rows[0].note || ''), note = String(p.note || '');
  var fit = movesFit_(rows, want, { ts: rows[0].ts || e.ts, by: rows[0].by, byId: rows[0].byId, note: note, noteWas: noteWas, pre: entryPre_(rows, p), used: entryIds_(e) });
  if (fit.changed) {
    offerTitlesAt_(loc, movesNew_(rows, want).filter(function (w) { return w.qty > 0; }).map(function (w) { return w.bookId; }));
    entryRewrite_(e, 'adjustStockBulk', { note: note, location: loc }, null, fit.now, who);
  }
  editSay_(e, 'an Add Stock entry', fit, fit.changed && note !== noteWas ? ['note changed'] : [], movesText_(fit.was));
}
function doTransferMulti(p, who) {
  var moves = (p.moves || []).map(function (m) {
    return { from: String(m.from || ''), to: String(m.to || ''), bookId: String(m.bookId || ''),
             qty: Math.max(0, Math.round(Number(m.qty) || 0)) };
  }).filter(function (m) { return m.qty > 0 && m.from && m.to && m.from !== m.to && bookById_(m.bookId); });
  if (!moves.length) throw new Error('Enter a quantity for at least one title.');
  if (p.replaces) return editTransfer_(p, who, moves);
  movesMayGo_(moves);

  var map = loadInvMap_();
  var need = {};
  moves.forEach(function (m) { var k = m.from + '||' + m.bookId; need[k] = (need[k] || 0) + m.qty; });
  Object.keys(need).forEach(function (k) {
    var bits = k.split('||'), have = getQty_(map, bits[0], bits[1]);
    if (have < need[k] && have + reconSpare_(bits[0], bits[1]) < need[k]) {   // b595: extras counted in Reconcile can go too
      throw new Error('Only ' + have + ' × ' + bookById_(bits[1]).name + ' at ' + locLabel_(bits[0]) +
        ' — you asked to move ' + need[k] + '. Nothing was moved.');
    }
  });
  var touched = {};
  moves.forEach(function (m, i) {
    var fB = getQty_(map, m.from, m.bookId), tB = getQty_(map, m.to, m.bookId);
    addQty_(map, m.from, m.bookId, -m.qty);
    addQty_(map, m.to, m.bookId, m.qty);
    stockMoveAppend_({ id: p.movePrefix ? (p.movePrefix + '_' + i) : '',
      kind: 'TRANSFER', fromLoc: m.from, toLoc: m.to, bookId: m.bookId, qty: m.qty,
      note: String(p.note || ''),
      fromBefore: fB, fromAfter: fB - m.qty, toBefore: tB, toAfter: tB + m.qty });
    touched[m.from] = 1; touched[m.to] = 1;
  });
  saveInvMap_(map);
  Object.keys(touched).forEach(function (l) { markDirty_(l); });
  offerMoved_(moves);
}

function doSaveHolder(p) {
  var name = String(p.name || '').trim();
  if (!name) throw new Error('Give the devotee a name.');
  var regionId = String(p.regionId || '');
  if (!regionById_(regionId)) throw new Error('Pick a region.');
  var id = String(p.holderId || '');
  if (id) {
    var hSet = { name: name, phone: String(p.phone || '').trim(), note: String(p.note || '').trim() };
    if (p.archived !== undefined) hSet.archived = !!p.archived;
    dbUpdate_('_holders', { holderId: id }, hSet);
  } else {
    /* Named by the app when it is made alongside a transfer, so the transfer
       sent right after it can already point at it; a resend is ignored. */
    id = /^hd_[a-z0-9]{4,16}$/.test(String(p.newHolderId || '')) ? String(p.newHolderId)
       : 'hd_' + Utilities.getUuid().slice(0, 6);
    var exists = objectsOf_('_holders').some(function (h) { return String(h.holderId) === id; });
    if (!exists) {
      dbInsert_('_holders', { holderId: id, regionId: regionId, name: name, phone: String(p.phone || '').trim(),
        note: String(p.note || '').trim(), createdAt: new Date(), archived: false });
    }
  }
  markDirtyRegions_([regionId]);
  return id;
}

/* ---- Sending stock between regions ----

   Three ways books travel, and the difference matters for the counts:
     direct   — they arrive at once, exactly as before.
     devotee  — a porter carries them; we hold a name and a number.
     shipping — a courier; we hold tracking details.
   For the latter two the books sit in a shipment of their own until someone
   confirms they landed, so neither region counts them as on the shelf.        */
/* Move stock from a region in one season to a region in another.

   Books outlive a tour: what is left in Macedonia at the end of the Europe Tour
   is the same stock that starts the year-round selling there. This hands it
   over directly — no transit, because nothing is traveling; the books are
   already where they are, they just belong to a different tour now. */
function doSeasonTransfer(p) {
  var from = regionById_(String(p.fromRegion || ''));
  var to   = regionById_(String(p.toRegion || ''));
  if (!from) throw new Error('Pick where the books are coming from.');
  if (!to)   throw new Error('Pick where the books are going.');
  if (from.regionId === to.regionId) throw new Error('That is the same region.');

  var fromLoc = String(p.fromLoc || from.whLoc);
  var toLoc   = String(p.toLoc   || to.whLoc);
  var items = (p.items || []).map(function (it) {
    return { bookId: String(it.bookId), qty: Math.max(0, Math.round(Number(it.qty) || 0)) };
  }).filter(function (it) { return it.qty > 0 && bookById_(it.bookId); });
  if (!items.length) throw new Error('Enter a quantity for at least one title.');

  var map = loadInvMap_();
  items.forEach(function (it) {
    var have = getQty_(map, fromLoc, it.bookId);
    if (have < it.qty) {
      throw new Error('Only ' + have + ' × ' + bookById_(it.bookId).name + ' at ' +
        locLabel_(fromLoc) + ' — you asked to move ' + it.qty + '. Nothing was moved.');
    }
  });

  var fromSeason = (seasonById_(from.seasonId) || {}).name || 'another season';
  var toSeason   = (seasonById_(to.seasonId)   || {}).name || 'another season';
  items.forEach(function (it) {
    var fB = getQty_(map, fromLoc, it.bookId), tB = getQty_(map, toLoc, it.bookId);
    addQty_(map, fromLoc, it.bookId, -it.qty);
    addQty_(map, toLoc, it.bookId, it.qty);
    stockMoveAppend_({ kind: 'TRANSFER', fromLoc: fromLoc, toLoc: toLoc,
      bookId: it.bookId, qty: it.qty,
      note: 'Handed over from ' + fromSeason + ' to ' + toSeason + (p.note ? ' — ' + p.note : ''),
      fromBefore: fB, fromAfter: fB - it.qty, toBefore: tB, toAfter: tB + it.qty });
  });
  saveInvMap_(map);
  markDirty_(fromLoc); markDirty_(toLoc);
  markDirtyRegions_([from.regionId, to.regionId]);
  return { moved: items.reduce(function (t, it) { return t + it.qty; }, 0) };
}

/* Every region across every season, for the pickers that reach beyond the tour
   you are standing in. */
/* A date as text, the same wherever the server runs: String(date) writes it in
   the server's own time zone (Google: the script's; Cloudflare: UTC), so the
   same moment read differently on the two. Anything else is left as it is. */
function dateText_(v) {
  if (v instanceof Date) return isNaN(v) ? '' : v.toISOString();
  return String(v);
}

function stockWhere_(ids) {
  var want = {}; (Array.isArray(ids) ? ids : []).slice(0, 50).forEach(function (b) { want[String(b)] = 1; });
  var regs = {}; allRegionsEverywhere_().forEach(function (r) { regs[r.regionId] = r; });
  var where = {};
  Object.keys(regs).forEach(function (k) { var r = regs[k]; if (r.whLoc) where[r.whLoc] = { kind: 'warehouse', name: k === HQ_REGION ? HQ_WH_NAME : r.name + ' — Warehouse', r: r }; });
  objectsOf_('_events').forEach(function (e) { var r = regs[String(e.regionId || '')]; if (e && e.eventId && r) where[String(e.eventId)] = { kind: 'event', name: String(e.name), r: r }; });
  objectsOf_('_holders').forEach(function (h) { var r = regs[String(h.regionId || '')]; if (h && h.holderId && r) where[String(h.holderId)] = { kind: 'holder', name: String(h.name) + ' (storing books)', r: r }; });
  var out = {};
  objectsOf_('_inventory').forEach(function (row) {
    var loc = String(row.location), b = String(row.bookId), q = Number(row.qty) || 0, w = where[loc];
    if (!want[b] || q <= 0 || !w) return;
    var o = out[loc] || (out[loc] = { loc: loc, kind: w.kind, name: w.name, region: w.r.name, regionId: w.r.regionId,
      whLoc: w.r.whLoc, season: w.r.seasonName, seasonId: w.r.seasonId, qty: {} });
    o.qty[b] = (o.qty[b] || 0) + q;
  });
  return Object.keys(out).map(function (k) { return out[k]; });
}

function allRegionsEverywhere_() {
  var seasons = {};
  seasonsAll_().forEach(function (x) { seasons[x.seasonId] = x.name; });
  return objectsOf_('_regions').filter(function (r) { return r && r.regionId; })
    .map(function (r) {
      return { regionId: String(r.regionId), name: String(r.name),
               whLoc: String(r.whLoc || ''), seasonId: String(r.seasonId || ''),
               seasonName: seasons[String(r.seasonId || '')] ||
                           (String(r.seasonId || '') === HQ_ID ? 'Global Level' : ''),
               closedAt: r.closedAt ? dateText_(r.closedAt) : '' };
    });
}

/* ed = a batch being edited, or books already recorded that turn out to be travelling (see doReshipShipment and
   sendAsBatch_): { ship: the batch's row, or null; rows: the movements it already has; e: its log entry }. */
function doSendShipment(p, ed) {
  var fromRegion = String(p.fromRegion || '');
  var toRegion = String(p.toRegion || '');
  var mode = String(p.mode || 'devotee');
  /* Books can also arrive from beyond the tour entirely — shipped from India,
     say, when there is no Indian region. Nothing leaves a shelf then; the batch
     simply exists on its way in, and becomes stock when it lands. */
  var fromOutside = (fromRegion === OUTSIDE_ORIGIN);
  var from = fromOutside ? null : regionById_(fromRegion);
  var to = regionById_(toRegion);
  if (!fromOutside && !from) throw new Error('Pick where the books are leaving from.');
  if (!to) throw new Error('Pick where the books are going.');
  /* b425 (Gita, 14 Dec: "the books need to be marked as in transit until they are marked received"):
     a Return Journey batch travels inside its own region, event → warehouse or sub-warehouse (local). */
  var local = !!p.local && !fromOutside;
  if (!fromOutside && fromRegion === toRegion && !local) throw new Error('That is the same region — pick another.');

  var items = (p.items || []).map(function (it) {
    return { bookId: String(it.bookId), qty: Math.max(0, Math.round(Number(it.qty) || 0)),
             fromLoc: String(it.fromLoc || '') };
  }).filter(function (it) { return it.qty > 0 && bookById_(it.bookId); });
  if (!items.length) throw new Error('Enter a quantity for at least one title.');

  var srcLoc = fromOutside ? '' : String(p.fromLoc || from.whLoc);
  /* Each title may leave from its own shelf — the warehouse or one of its
     sub-warehouses — as long as that shelf belongs to the sending region. */
  var srcLocs = fromOutside ? [] : locsInRegion_(fromRegion);
  items.forEach(function (it) {
    it.from = (it.fromLoc && srcLocs.indexOf(it.fromLoc) >= 0) ? it.fromLoc : srcLoc;
  });
  var map = loadInvMap_();
  if (!fromOutside && !ed) {
    var needS = {};
    items.forEach(function (it) { var k = it.from + '||' + it.bookId; needS[k] = (needS[k] || 0) + it.qty; });
    Object.keys(needS).forEach(function (k) {
      var bits = k.split('||'), have = getQty_(map, bits[0], bits[1]);
      if (have < needS[k] && have + reconSpare_(bits[0], bits[1]) < needS[k]) {   // b595
        throw new Error('Only ' + have + ' × ' + bookById_(bits[1]).name + ' at ' +
          locLabel_(bits[0]) + ' — you asked to send ' + needS[k] + '. Nothing was sent.');
      }
    });
  }
  offerTitlesAt_(toRegion, items.map(function (it) { return it.bookId; }));

  if (fromOutside && mode === 'direct') {
    // Straight onto the destination shelf: this is new stock entering the tour.
    items.forEach(function (it) {
      var tB = getQty_(map, to.whLoc, it.bookId);
      addQty_(map, to.whLoc, it.bookId, it.qty);
      stockMoveAppend_({ kind: 'ADJUST', toLoc: to.whLoc, bookId: it.bookId, qty: it.qty,
        note: 'Arrived from ' + (p.origin || 'outside the system') + (p.note ? ' — ' + p.note : ''),
        toBefore: tB, toAfter: tB + it.qty });
    });
    saveInvMap_(map);
    markDirtyRegions_([toRegion]);
    return '';
  }

  if (mode === 'direct') {
    items.forEach(function (it) {
      var fB = getQty_(map, it.from, it.bookId), tB = getQty_(map, to.whLoc, it.bookId);
      addQty_(map, it.from, it.bookId, -it.qty);
      addQty_(map, to.whLoc, it.bookId, it.qty);
      stockMoveAppend_({ kind: 'TRANSFER', fromLoc: it.from, toLoc: to.whLoc,
        bookId: it.bookId, qty: it.qty, note: p.note,
        fromBefore: fB, fromAfter: getQty_(map, it.from, it.bookId),
        toBefore: tB, toAfter: getQty_(map, to.whLoc, it.bookId) });
      markDirty_(it.from);
    });
    saveInvMap_(map);
    markDirty_(to.whLoc);
    return '';
  }

  /* In transit: the books live in the shipment until it is received.
     The app names the batch, as it does everything else, so it shows as on its
     way the moment it is sent and a resend is recognized rather than doubled. */
  var shipId = /^sh_[a-z0-9]{4,16}$/.test(String(p.shipId || '')) ? String(p.shipId)
             : 'sh_' + Utilities.getUuid().slice(0, 6);
  if (!ed && isDeleted_(shipId)) return shipId;
  if (!ed && shipmentById_(shipId)) return shipId;
  var manifest = {};
  items.forEach(function (it) { manifest[it.bookId] = (manifest[it.bookId] || 0) + it.qty; });
  /* Where in the region they are meant to land — an event as well as the
     warehouse. Written by header name, so the column can be added here the
     first time without anyone having to re-run initialize. */
  var toLoc = String(p.toLoc || '');
  if (toLoc && locsInRegion_(toRegion).indexOf(toLoc) < 0) toLoc = '';
  /* b494 (Gita, 20 Dec): "Not Arrived Yet" - copies that an Add Stock entry put straight on the shelf but that are
     really still travelling. The Add Stock entry and its costs stay as they are; these copies leave the shelf into a
     batch heading back to the same shelf. No more than that entry added, less what was already marked. */
  var fromAdd = String(p.fromAdd || '');
  if (fromAdd) fromAddCheck_(fromAdd, local, fromRegion, toRegion, toLoc, items, ed ? shipId : '');
  dbAddCols_('_shipments', ['toLoc']);
  // b356 (Gita): who receives a shipping company's books, and the boxes they travel in.
  dbAddCols_('_shipments', ['receiver', 'receiverPhone', 'boxes']);
  /* b455 (Gita 17 Dec): a receiver for every batch that travels, picked from the people in the app
     (receiverId = their sign-in) or typed in; and who sent it, so a support request about it goes to them. */
  var rcvId = String(p.receiverId || '').trim().toLowerCase().slice(0, 200);
  if (rcvId && !/^[^@\s]+@[^@\s]+$/.test(rcvId)) rcvId = '';
  if (rcvId || _meEmail) dbAddCols_('_shipments', ['receiverId', 'sentBy', 'sentById']);
  var rowS = { shipId: shipId, fromRegion: fromRegion, toRegion: toRegion, mode: mode,
    receiver: String(p.receiver || '').trim().slice(0, 80), receiverPhone: String(p.receiverPhone || '').trim().slice(0, 40),
    boxes: shipBoxesClean_(p.boxes),
    carrier: String(p.carrier || '').trim(), phone: String(p.phone || '').trim(),
    tracking: String(p.tracking || '').trim(), trackingUrl: String(p.trackingUrl || '').trim(),
    eta: p.eta ? new Date(p.eta) : '', note: String(p.note || '').trim(),
    status: 'IN_TRANSIT', createdAt: new Date(), arrivedAt: '', manifest: JSON.stringify(manifest),
    origin: String(p.origin || '').trim(), toLoc: toLoc };
  if (rcvId) rowS.receiverId = rcvId;
  if (_meEmail) { rowS.sentById = String(_meEmail).toLowerCase(); rowS.sentBy = String(_cashBy || '').slice(0, 60); }
  /* Several couriers named in the first window (b455, Gita: "add couriers from the first protocol"):
     the same list the Carriers window keeps, each with the books they carry. */
  var cps = ed && ed.ship ? shipPartsKept_(p.parts, manifest, ed.ship.parts) : shipPartsClean_(p.parts, manifest);
  if (cps.length) { dbAddCols_('_shipments', ['parts']); rowS.parts = JSON.stringify(cps); }
  /* b462 (Gita 18 Dec): "Create Sub-Warehouses for these batches": on arrival each courier's books go into a
     sub-warehouse kept by their receiver (swb). Sub-warehouses this batch emptied and that were marked to go
     are deleted once it has all arrived (dropHd). */
  if (p.swb && cps.length) { dbAddCols_('_shipments', ['swb']); rowS.swb = true; }
  if (fromAdd) { dbAddCols_('_shipments', ['fromAdd']); rowS.fromAdd = fromAdd; }
  var dropHd = (Array.isArray(p.dropHolders) ? p.dropHolders : []).map(function (h) { return String(h || ''); })
    .filter(function (h) { return /^hd_[A-Za-z0-9_\-]{2,20}$/.test(h) && srcLocs.indexOf(h) >= 0; }).slice(0, 20);
  if (dropHd.length) { dbAddCols_('_shipments', ['dropHd']); rowS.dropHd = JSON.stringify(dropHd); }
  if (ed) return shipFit_(p, ed, rowS, items, { fromOutside: fromOutside, srcLoc: srcLoc, to: to, local: local });
  dbInsert_('_shipments', rowS);

  items.forEach(function (it) {
    addQty_(map, shipId, it.bookId, it.qty);
    if (fromOutside) {
      stockMoveAppend_({ kind: 'ADJUST', toLoc: shipId, bookId: it.bookId, qty: it.qty,
        note: 'On its way from ' + (p.origin || 'outside the system'),
        toBefore: 0, toAfter: it.qty });
      return;
    }
    var fB = getQty_(map, it.from, it.bookId);
    addQty_(map, it.from, it.bookId, -it.qty);
    stockMoveAppend_({ kind: 'TRANSFER', fromLoc: it.from, toLoc: shipId,
      bookId: it.bookId, qty: it.qty,
      note: local && p.note ? String(p.note) : 'Sent in transit to ' + to.name + (p.carrier ? ' with ' + p.carrier : ''),
      fromBefore: fB, fromAfter: getQty_(map, it.from, it.bookId),
      toBefore: 0, toAfter: it.qty });
  });
  saveInvMap_(map);
  if (srcLoc) markDirty_(srcLoc);
  markDirtyRegions_(fromOutside ? [toRegion] : [fromRegion, toRegion]);
  return shipId;
}

/* What a batch's movements say, besides what was typed. */
function shipMoveNote_(s, toName, fromOutside, local) {
  return fromOutside ? 'On its way from ' + (s.origin || 'outside the system')
    : local && s.note ? String(s.note) : 'Sent in transit to ' + toName + (s.carrier ? ' with ' + s.carrier : '');
}
/* A batch edited: only the details that differ are written, on its own row, and its movements change by the difference. */
function shipFit_(p, ed, row, items, o) {
  var id = row.shipId, was = ed.ship, first = ed.rows[0] || {}, said = [];
  var want = items.map(function (it) { return { kind: o.fromOutside ? 'ADJUST' : 'TRANSFER', from: o.fromOutside ? '' : it.from, to: id, bookId: it.bookId, qty: it.qty }; });
  var note = shipMoveNote_(row, o.to.name, o.fromOutside, o.local), noteWas = String(first.note || '');
  if (was) {
    var toWas = regionById_(String(was.toRegion)) || {};
    noteWas = shipMoveNote_(was, toWas.name, String(was.fromRegion) === OUTSIDE_ORIGIN, String(was.fromRegion) === String(was.toRegion));
    // Left out by the form that was used: it stays as it was.
    [['parts', p.parts], ['boxes', p.boxes], ['swb', p.swb], ['dropHd', p.dropHolders]].forEach(function (x) { if (x[1] === undefined && x[0] !== 'parts') delete row[x[0]]; });
    if (p.boxes !== undefined && !row.boxes) row.boxes = '';
    if (p.swb !== undefined && row.swb === undefined) row.swb = '';
    if (p.dropHolders !== undefined && row.dropHd === undefined) row.dropHd = '';
    ['origin', 'receiver', 'receiverPhone', 'carrier', 'phone', 'tracking', 'trackingUrl', 'note', 'eta'].forEach(function (k) { if (p[k] === undefined) delete row[k]; });
    if (row.parts === undefined) row.parts = '';
    if (p.receiverId !== undefined && row.receiverId === undefined) row.receiverId = '';
    ['status', 'createdAt', 'arrivedAt', 'sentBy', 'sentById', 'fromAdd'].forEach(function (k) { delete row[k]; });   // when, and who sent it
    var set = {}, same = function (k) {
      var a = was[k], b = row[k]; a = a === null || a === undefined || a === false ? '' : a; b = b === null || b === undefined || b === false ? '' : b;
      if (k === 'toLoc' && String(was.toRegion) === String(row.toRegion)) return String(a || o.to.whLoc) === String(b || o.to.whLoc);   // its warehouse, named or not
      if (k === 'eta') return (a ? dateText_(new Date(a)).slice(0, 10) : '') === (b ? dateText_(b).slice(0, 10) : '');
      if (k === 'manifest') { var x = parseManifest_(a), y = parseManifest_(b), ks = Object.keys(x).filter(function (h) { return Number(x[h]); });
        return ks.length === Object.keys(y).length && ks.every(function (h) { return Number(x[h]) === Number(y[h]); }); }
      if (k === 'boxes' || k === 'parts' || k === 'dropHd') return JSON.stringify(bcList_(a)) === JSON.stringify(bcList_(b));
      return String(a) === String(b);
    };
    Object.keys(row).forEach(function (k) { if (!same(k)) set[k] = row[k]; });
    if (Object.keys(set).length) { dbAddCols_('_shipments', Object.keys(set)); dbUpdate_('_shipments', firstOnly_({ shipId: id }), set); said = Object.keys(set); }
  } else {
    // Books already recorded, now on their way: the batch is as old as that record, and the same person's.
    if (first.ts) row.createdAt = new Date(first.ts);
    if (first.by) { dbAddCols_('_shipments', ['sentBy', 'sentById']); row.sentBy = String(first.by); row.sentById = String(first.byId || ''); }
    dbInsert_('_shipments', row); said = ['shipId'];
  }
  var fit = movesFit_(ed.rows, want, { ts: first.ts || (was && was.createdAt) || new Date(), by: first.by, byId: first.byId, note: note, noteWas: noteWas, ship: was ? id : '',
    backTo: o.srcLoc, pre: was ? 'M' + Utilities.getUuid().slice(0, 7) : entryPre_(ed.rows, p), used: ed.e ? entryIds_(ed.e) : [] });
  if (!said.length && !fit.changed) { _editDid = { text: '', undo: null, locs: [], regions: [] }; return id; }
  if (ed.e) entryRewrite_(ed.e, 'sendShipment', Object.assign({}, p, { mode: row.mode }), id, fit.now, ed.who);
  markDirtyRegions_([row.fromRegion, row.toRegion].concat(was ? [String(was.fromRegion), String(was.toRegion)] : []).filter(function (r) { return r && r !== OUTSIDE_ORIGIN; }));
  if (!was) editSay_(ed.e, String(ed.e.action) === 'adjustStockBulk' ? 'an Add Stock entry' : 'a transfer', { was: fit.was, now: fit.was, changed: false },
    ['now in transit to ' + (row.toLoc ? locLabel_(row.toLoc) : o.to.name) + ', ' + plural_(items.reduce(function (n, it) { return n + it.qty; }, 0), 'book')], movesText_(fit.was));
  return id;
}
/* The couriers of an edited batch: one still there keeps its id. Not sent by the form (Add Stock) = as they were, never
   holding more than the batch now has. */
function shipPartsKept_(list, manifest, old) {
  var was = bcList_(old);
  if (list === undefined) {
    var left = Object.assign({}, manifest);
    return was.map(function (x) {
      var items = {}; Object.keys(x.items || {}).forEach(function (b) { var q = Math.min(Number(x.items[b]) || 0, left[b] || 0); if (q > 0) { items[b] = q; left[b] -= q; } });
      return Object.assign({}, x, { items: items });
    });
  }
  var out = shipPartsClean_(list, manifest), used = {};
  return out.map(function (x, i) {
    var hit = was.filter(function (w) { return !used[w.id] && String(w.carrier) === x.carrier; })[0] || (was[i] && !used[was[i].id] && !out.some(function (y) { return y.carrier === String(was[i].carrier); }) ? was[i] : null);
    if (!hit) return x;
    used[hit.id] = 1;
    var n = {}; Object.keys(hit).forEach(function (k) { if (['eta', 'receiver', 'receiverPhone', 'receiverId'].indexOf(k) < 0 || x[k] !== undefined) n[k] = x[k] !== undefined && k !== 'id' && k !== 'at' && k !== 'by' ? x[k] : hit[k]; });
    Object.keys(x).forEach(function (k) { if (n[k] === undefined) n[k] = x[k]; });
    if (hit.receiverId && !n.receiverId && String(n.receiver || '') === String(hit.receiver || '')) n.receiverId = hit.receiverId;   // the same person
    var it = {}; Object.keys(hit.items || {}).concat(Object.keys(x.items)).forEach(function (b) { if (x.items[b]) it[b] = x.items[b]; });   // in the order they were
    n.items = it;
    return n;
  });
}
/* Edit on a transfer or an Add Stock entry whose books turn out to be on their way: that entry becomes the batch. */
function sendAsBatch_(p, who) {
  var e = editEntry_(p, who, ['transferMulti', 'adjustStockBulk'], 'a transfer or an Add Stock entry'), rows = entryMoves_(e);
  if (!rows.length) throw new Error('Those movements are no longer in the record, so this cannot be edited.');
  if (!/^sh_[a-z0-9]{4,16}$/.test(String(p.shipId || ''))) p.shipId = 'sh_' + Utilities.getUuid().slice(0, 6);
  return doSendShipment(p, { ship: null, rows: rows, e: e, who: who });
}

/* b494: the checks for "Not Arrived Yet" (see doSendShipment). */
function fromAddCheck_(fromAdd, local, fromRegion, toRegion, toLoc, items, but) {
  if (!/^M[A-Za-z0-9]{3,40}$/.test(fromAdd)) throw new Error('That Add Stock entry could not be found.');
  if (!local || fromRegion !== toRegion || !toLoc) throw new Error('Books not arrived yet stay headed for the place they were added to.');
  var added = {}, done = {};
  objectsOf_('_stockmoves').forEach(function (m) {
    if (String(m.kind) === 'ADJUST' && Number(m.qty) > 0 && String(m.toLoc) === toLoc && bcSrcHas_('m:' + fromAdd, m))
      added[String(m.bookId)] = (added[String(m.bookId)] || 0) + Math.round(Number(m.qty));
  });
  if (!Object.keys(added).length) throw new Error('That Add Stock entry is no longer in the record.');
  shipmentRows_().forEach(function (x) {
    if (String(x.fromAdd || '') !== fromAdd || (but && String(x.shipId) === but)) return;
    var mf = parseManifest_(x.manifest);
    Object.keys(mf).forEach(function (b) { done[b] = (done[b] || 0) + (Number(mf[b]) || 0); });
  });
  items.forEach(function (it) {
    if (it.from !== toLoc) throw new Error('Books not arrived yet leave the shelf they were added to.');
    var room = (added[it.bookId] || 0) - (done[it.bookId] || 0);
    if (it.qty > room) throw new Error('That entry added ' + (added[it.bookId] || 0) + ' × ' + bookName_(it.bookId) +
      ((done[it.bookId] || 0) ? ', and ' + done[it.bookId] + ' are already marked not arrived' : '') +
      ', so at most ' + Math.max(0, room) + ' can be marked now. Nothing was changed.');
  });
}
/* A batch's starting point in words: where it came from outside the tour, or (b494) the source of the stock
   that turned out not to have arrived. */
function shipFromName_(s) {
  if (s.fromRegion === OUTSIDE_ORIGIN) return s.origin || 'Outside the system';
  if (s.fromAdd && s.origin) return s.origin;
  return (regionById_(s.fromRegion) || {}).name || '';
}

/* Correct what is actually in a shipment.

   Batches break up in real life — at an airport a bag gets redistributed, a
   couple of copies never make it in, someone adds a few more. Rather than
   pretend the manifest was right, this sets the true contents and records the
   difference against the sending region, so nothing simply evaporates. */
/* Where a batch's copies of one title came from, so copies that never travel
   go back to the very shelf they left — a sub-warehouse included — rather than
   all landing on the warehouse shelf. Read from the movement record: every
   send into the batch was logged with its source. Most recent sends are
   unwound first; anything not traceable, or whose shelf is gone, goes to
   `fallback`. Returns [{loc, qty}]. */
function shipReturnPlan_(shipId, fromRegion, bookId, qty, fallback) {
  var sent = shipSent_(shipId, fromRegion).filter(function (m) { return m.bookId === String(bookId); });
  var plan = [], left = qty;
  for (var i = 0; i < sent.length && left > 0; i++) {
    var take = Math.min(left, sent[i].qty);
    if (!take) continue;
    var loc = sent[i].loc;
    var hit = plan.filter(function (x) { return x.loc === loc; })[0];
    if (hit) hit.qty += take; else plan.push({ loc: loc, qty: take });
    left -= take;
  }
  if (left > 0 && fallback) {
    var fb = plan.filter(function (x) { return x.loc === fallback; })[0];
    if (fb) fb.qty += left; else plan.push({ loc: fallback, qty: left });
  }
  return plan;
}
/* b569: what each shelf sent into a batch, newest first, less what a correction has already put back there. */
var SHIP_FIX_NOTE_ = 'Shipment contents corrected';
var SHIP_BACK_NOTE_ = 'Shipment deleted — books returned';   // b643: how an edited or deleted batch puts its books back
function shipSent_(shipId, fromRegion) {
  var live = {}, back = {}, out = [];
  if (fromRegion) locsInRegion_(fromRegion).forEach(function (l) { live[l] = 1; });
  objectsOf_('_stockmoves').forEach(function (m) {
    if (String(m.kind) !== 'TRANSFER') return;
    var q = Math.max(0, Math.round(Number(m.qty) || 0)), b = String(m.bookId);
    if (String(m.toLoc) === String(shipId) && m.fromLoc && live[String(m.fromLoc)]) out.unshift({ loc: String(m.fromLoc), bookId: b, qty: q });
    else if (String(m.fromLoc) === String(shipId) && String(m.note || '').indexOf(SHIP_FIX_NOTE_) === 0) back[m.toLoc + '||' + b] = (back[m.toLoc + '||' + b] || 0) + q;
  });
  out.forEach(function (x) {
    var k = x.loc + '||' + x.bookId, less = Math.min(x.qty, back[k] || 0);
    if (less) { x.qty -= less; back[k] -= less; }
  });
  return out;
}
/* b569 (Gita, 24 Dec: "This can't happen again. Seasons has to be very precisely transferred."): copies added to a
   batch leave the shelf the batch was sent from (this title's own shelf first), and a printed title's must be there. It used to
   be the region's warehouse whatever it held, which made 2 Seasons that never existed. */
function shipTakePlan_(shipId, fromRegion, bookId, qty, fallback, map) {
  var sent = shipSent_(shipId, fromRegion), locs = [];
  sent.filter(function (m) { return m.bookId === String(bookId); }).concat(sent).forEach(function (m) { if (locs.indexOf(m.loc) < 0) locs.push(m.loc); });
  if (!locs.length) locs.push(fallback);
  var plan = [], left = qty;
  locs.forEach(function (l) {
    var take = Math.min(left, getQty_(map, l, bookId));
    if (take > 0) { plan.push({ loc: l, qty: take }); left -= take; }
  });
  // Without a printing cost the rest may not have been in the app yet: it joins the batch all the same.
  if (left > 0 && !printedBooks_()[String(bookId)]) {
    var first = plan.filter(function (x) { return x.loc === locs[0]; })[0];
    if (first) first.qty += left; else plan.push({ loc: locs[0], qty: left });
    left = 0;
  }
  if (left > 0) throw new Error('Only ' + (qty - left) + ' × ' + bookName_(bookId) + ' at ' + locs.map(locLabel_).join(' and ') +
    ', where this batch was sent from — you asked to add ' + qty + '. Nothing was changed.');
  return plan;
}

function doAdjustShipment(p) {
  var id = String(p.shipId || '');
  var ship = shipmentById_(id);
  if (!ship) throw new Error('That shipment is no longer listed.');
  var from = regionById_(ship.fromRegion);
  // A batch that began outside the tour has no shelf to return copies to, so a
  // correction there is simply an adjustment.
  var backTo = String(p.backTo || (from ? from.whLoc : ''));

  var map = loadInvMap_();
  var counts = p.counts || {};
  // Titles first added to the catalogue with this correction (b305): found in
  // the batch, so nothing is taken from the sender for them.
  var fresh = (p.fresh || []).map(String);
  var changes = [];
  // b569: every title is checked before any is changed.
  var takes = {};
  Object.keys(counts).forEach(function (bookId) {
    var more = Math.round(Number(counts[bookId])) - getQty_(map, id, bookId);
    if (backTo && bookById_(bookId) && more > 0 && fresh.indexOf(bookId) < 0) takes[bookId] = shipTakePlan_(id, ship.fromRegion, bookId, more, backTo, map);
  });
  Object.keys(counts).forEach(function (bookId) {
    if (!bookById_(bookId)) return;
    var want = Math.max(0, Math.round(Number(counts[bookId])));
    if (isNaN(want)) return;
    var have = getQty_(map, id, bookId);
    if (want === have) return;
    var delta = want - have;
    setQty_(map, id, bookId, want);
    if (fresh.indexOf(bookId) >= 0) {
      stockMoveAppend_({ kind: 'ADJUST', toLoc: id, bookId: bookId, qty: delta,
        note: 'Shipment contents corrected — a new title' + (p.note ? ' — ' + p.note : ''),
        toBefore: have, toAfter: want });
      changes.push({ bookId: bookId, was: have, now: want });
      return;
    }
    // Copies that never traveled go back where they came from; extras that
    // turned up are taken from there, so the sending region stays truthful.
    if (backTo && delta < 0) {
      shipReturnPlan_(id, ship.fromRegion, bookId, -delta, backTo).forEach(function (r) {
        var rB = getQty_(map, r.loc, bookId);
        addQty_(map, r.loc, bookId, r.qty);
        stockMoveAppend_({ kind: 'TRANSFER', fromLoc: id, toLoc: r.loc, bookId: bookId, qty: r.qty,
          note: SHIP_FIX_NOTE_ + (p.note ? ' — ' + p.note : ''),
          toBefore: rB, toAfter: rB + r.qty });
        markDirty_(r.loc);
      });
    } else if (backTo) {
      var inB = have;
      takes[bookId].forEach(function (r) {
        var fB = getQty_(map, r.loc, bookId);
        addQty_(map, r.loc, bookId, -r.qty);
        stockMoveAppend_({ kind: 'TRANSFER', fromLoc: r.loc, toLoc: id, bookId: bookId, qty: r.qty,
          note: SHIP_FIX_NOTE_ + (p.note ? ' — ' + p.note : ''),
          fromBefore: fB, fromAfter: Math.max(0, fB - r.qty), toBefore: inB, toAfter: inB + r.qty });
        inB += r.qty;
        markDirty_(r.loc);
      });
    } else {
      stockMoveAppend_({ kind: 'ADJUST', toLoc: id, bookId: bookId, qty: delta,
        note: 'Shipment contents corrected' + (p.note ? ' — ' + p.note : ''),
        toBefore: have, toAfter: want });
    }
    changes.push({ bookId: bookId, was: have, now: want });
  });
  saveInvMap_(map);

  // The manifest is what SHOULD arrive in total, so a correction shifts it by
  // the same amount — otherwise "4 of 5" would keep quoting a number that was
  // never really in the bag.
  if (changes.length) {
    dbUpdate_('_shipments', { shipId: id }, function (o) {
      var man = parseManifest_(o.manifest);
      changes.forEach(function (c) {
        man[c.bookId] = Math.max(0, (Number(man[c.bookId]) || 0) + (c.now - c.was));
        if (!man[c.bookId]) delete man[c.bookId];
      });
      return { manifest: JSON.stringify(man) };
    });
  }
  if (backTo) markDirty_(backTo);
  markDirtyRegions_([ship.fromRegion, ship.toRegion]);
  return { changes: changes };
}

/* Delete a shipment outright.

   A batch created by mistake had no way out — you could correct its contents but
   not remove it. Anything still traveling in it goes back where it came from,
   so the books are never lost along with the record. */
function doDeleteShipment(p) {
  var id = String(p.shipId || '');
  var ship = shipmentById_(id);
  if (!ship) return;                                  // already gone
  var from = regionById_(ship.fromRegion);
  var backTo = from ? from.whLoc : '';

  var map = loadInvMap_();
  var returned = 0;
  allBooks_().forEach(function (b) {
    var q = getQty_(map, id, b.id);
    if (!q) return;
    returned += q;
    setQty_(map, id, b.id, 0);
    if (backTo) {
      var was = q;
      shipReturnPlan_(id, ship.fromRegion, b.id, q, backTo).forEach(function (r) {
        var tB = getQty_(map, r.loc, b.id);
        addQty_(map, r.loc, b.id, r.qty);
        stockMoveAppend_({ kind: 'TRANSFER', fromLoc: id, toLoc: r.loc, bookId: b.id, qty: r.qty,
          note: SHIP_BACK_NOTE_, fromBefore: was, fromAfter: was - r.qty,
          toBefore: tB, toAfter: tB + r.qty });
        was -= r.qty;
        markDirty_(r.loc);
      });
    } else {
      stockMoveAppend_({ kind: 'ADJUST', toLoc: id, bookId: b.id, qty: -q,
        note: 'Shipment deleted', toBefore: q, toAfter: 0 });
    }
  });
  saveInvMap_(map);

  dbDelete_('_shipments', { shipId: id });
  if (backTo) markDirty_(backTo);
  markDirtyRegions_([ship.fromRegion, ship.toRegion]);
  return { returned: returned };
}

/* b528 (Gita, 21 Dec 9:50 PM IST: "When I edit a shipment in transit, just take me back to the full transfer protocol
   instead of giving me a limited scope of what to edit. Let me edit every aspect, have everything already filled in."):
   the form it was sent with, filled in. What was changed there is changed here, on the batch itself: its details, how many
   of each title, where from and where to, or its books put straight on a shelf (28 Dec: "Just what changes, changes").
   Everything is checked first, so nothing changes unless all of it can. One ↶ puts it back. */
function doReshipShipment(p, who) {
  var id = String(p.shipId || '');
  var ship = shipmentById_(id);
  if (!ship) throw new Error('That batch is no longer listed.');
  if (String(ship.status) !== 'IN_TRANSIT') throw new Error('Some of this batch has already arrived, so it can only be corrected (Correct Contents), not sent again.');
  /* b529 (Gita, 21 Dec 10:02 PM IST: "why would batches from outside the system be excluded? Include them"):
     a batch from outside (Add Stock "Not there yet") or a Not Arrived Yet batch is sent again the same way, or
     its books put straight on the shelf (adjust: Add Stock "Already at the destination"; arrive: Not Arrived Yet
     books that are on their shelf after all). */
  var send = p.send && typeof p.send === 'object' ? p.send : null, move = p.move && typeof p.move === 'object' ? p.move : null;
  var adjust = p.adjust && typeof p.adjust === 'object' ? p.adjust : null, arrive = !!p.arrive && !!ship.fromAdd;
  if (!send && !move && !adjust && !arrive) throw new Error('Nothing to send.');
  if (send && String(send.fromRegion) === OUTSIDE_ORIGIN && ship.fromRegion !== OUTSIDE_ORIGIN) throw new Error('This batch left a shelf in the tour, so it cannot be sent from outside.');
  if (adjust && ship.fromRegion !== OUTSIDE_ORIGIN) throw new Error('Only books from outside the system can be added straight to a shelf.');
  if (ship.fromAdd && send && String(send.fromAdd || '') !== String(ship.fromAdd)) throw new Error('Books not arrived yet stay with the Add Stock entry they came from.');
  // What each shelf will have once the batch's books are back on it.
  var from = regionById_(ship.fromRegion), backTo = from ? from.whLoc : '';
  var map = loadInvMap_(), back = {};
  allBooks_().forEach(function (b) {
    var q = getQty_(map, id, b.id); if (!q || !backTo) return;
    shipReturnPlan_(id, ship.fromRegion, b.id, q, backTo).forEach(function (r) { var k = r.loc + '||' + b.id; back[k] = (back[k] || 0) + r.qty; });
  });
  var need = {};
  if (send && String(send.fromRegion) === OUTSIDE_ORIGIN) {
    // Nothing leaves a shelf: the books are on their way in from outside.
  } else if (adjust || arrive) {
    // Added straight to the shelf (outside), or simply back on it (not arrived yet).
  } else if (send) {
    var sFrom = regionById_(String(send.fromRegion || '')), srcLocs = sFrom ? locsInRegion_(sFrom.regionId) : [];
    var srcLoc = String(send.fromLoc || (sFrom ? sFrom.whLoc : ''));
    (send.items || []).forEach(function (it) {
      var q = Math.max(0, Math.round(Number(it.qty) || 0)); if (!q) return;
      var l = (it.fromLoc && srcLocs.indexOf(String(it.fromLoc)) >= 0) ? String(it.fromLoc) : srcLoc;
      var k = l + '||' + String(it.bookId); need[k] = (need[k] || 0) + q;
    });
  } else {
    (move.moves || []).forEach(function (m) {
      var q = Math.max(0, Math.round(Number(m.qty) || 0)); if (!q) return;
      var k = String(m.from) + '||' + String(m.bookId); need[k] = (need[k] || 0) + q;
    });
  }
  Object.keys(need).forEach(function (k) {
    var bits = k.split('||'), have = getQty_(map, bits[0], bits[1]) + (back[k] || 0);
    if (have < need[k] && have + reconSpare_(bits[0], bits[1]) < need[k]) throw new Error('Only ' + have + ' × ' + ((bookById_(bits[1]) || {}).name || 'that title') + ' at ' + locLabel_(bits[0]) +
      ' with this batch back on the shelf — you asked for ' + need[k] + '. Nothing was changed.');
  });
  var row = objectsOf_('_shipments').filter(function (r) { return String(r.shipId) === id; })[0];
  var rows = objectsOf_('_stockmoves').filter(function (m) { return String(m.toLoc) === id || String(m.fromLoc) === id; });
  // A batch from before movements were kept, or whose record does not add up to what it holds, is sent again whole.
  var held = {};
  rows.forEach(function (r) { var m = moveShape_(r); held[m.bookId] = (held[m.bookId] || 0) + (m.to === id ? m.qty : -m.qty); });
  if (allBooks_().some(function (b) { return getQty_(map, id, b.id) !== (held[b.id] || 0); })) return reshipWhole_(p, ship, row, send, move, adjust, arrive);
  var e = objectsOf_('_activity').filter(function (r) {
    if (r.undoneAt || String(r.action) === 'reshipShipment') return false;
    var u = null; try { u = JSON.parse(String(r.undo || '')); } catch (x) { u = null; }
    return !!u && u.type === 'ship' && String(u.shipId) === id;
  }).pop();
  _editOf = e ? String(e.id) : '';
  if (send) { send.shipId = id; return doSendShipment(send, { ship: row, rows: rows, e: e, who: who }); }
  var first = rows[0] || {}, want, note, act, ap;
  if (arrive) want = [];
  else if (adjust) {
    var loc = placeOf_(adjust.location); act = 'adjustStockBulk'; note = String(adjust.note || ''); ap = { note: note, location: loc };
    want = (adjust.items || []).map(function (it) { return { kind: 'ADJUST', from: '', to: loc, bookId: String(it.bookId), qty: Math.round(Number(it.delta) || 0) }; });
  } else {
    act = 'transferMulti'; note = String(move.note || ''); ap = { note: note };
    want = (move.moves || []).map(function (m) { return { kind: 'TRANSFER', from: String(m.from || ''), to: String(m.to || ''), bookId: String(m.bookId || ''), qty: Math.max(0, Math.round(Number(m.qty) || 0)) }; })
      .filter(function (w) { return w.from && w.to && w.from !== w.to; });
    movesMayGo_(want);
  }
  want = want.filter(function (w) { return w.qty > 0 && bookById_(w.bookId); });
  if (!arrive && !want.length) throw new Error('Enter a quantity for at least one title.');
  var fit = movesFit_(rows, want, { ts: first.ts || row.createdAt, by: first.by, byId: first.byId, note: note, noteWas: first.note, ship: id, backTo: backTo,
    pre: arrive ? 'M' : String((move || adjust).movePrefix || '') || 'M' + Utilities.getUuid().slice(0, 7), rename: !arrive });   // its cost is tied to this name
  dbDelete_('_shipments', { shipId: id });
  if (adjust) offerTitlesAt_(want[0].to, want.map(function (w) { return w.bookId; })); else if (move) offerMoved_(want);
  if (e && arrive) entryPatch_(e, { undoneAt: new Date(), undoneBy: _cashBy || '' });
  else if (e) entryRewrite_(e, act, ap, null, fit.now, who);
  markDirtyRegions_([ship.fromRegion, ship.toRegion].filter(function (r) { return r && r !== OUTSIDE_ORIGIN; }));
  return '';
}
function reshipWhole_(p, ship, row, send, move, adjust, arrive) {
  var id = String(ship.shipId), keep = { sentBy: ship.sentBy, sentById: ship.sentById, createdAt: ship.createdAt ? new Date(ship.createdAt) : '' };
  if (row && row.monitor) keep.monitor = row.monitor;
  doDeleteShipment({ shipId: id });
  if (arrive) return '';
  if (adjust) { adjust.override = true; doAdjustStockBulk(adjust); return ''; }
  if (move) { doTransferMulti(move); return ''; }
  send.shipId = id;
  var r = doSendShipment(send);
  var set = {}; Object.keys(keep).forEach(function (k) { if (keep[k] !== undefined && keep[k] !== null && keep[k] !== '') set[k] = keep[k]; });
  if (Object.keys(set).length) dbUpdate_('_shipments', { shipId: id }, set);
  return r;
}

/* Remove a hand-over recorded against a partner — a mistyped amount, say. */
function doDeletePayout(p) {
  var id = String(p.id || '');
  dbDelete_('_payouts', { id: id });
  markDirtyAll_();
}

/* Remove a devotee-storage place outright. Any books still shown there go back
   to the region's warehouse rather than disappearing with the record. */
function doDeleteHolder(p) {
  var id = String(p.holderId || '');
  var rows = objectsOf_('_holders');
  var mine = null;
  rows.forEach(function (h) { if (String(h.holderId) === id) mine = h; });
  if (!mine) return;
  var reg = regionById_(String(mine.regionId));
  var backTo = reg ? reg.whLoc : '';
  var map = loadInvMap_();
  var moved = 0;
  allBooks_().forEach(function (b) {
    var q = getQty_(map, id, b.id);
    if (!q) return;
    moved += q;
    setQty_(map, id, b.id, 0);
    if (backTo) {
      var tB = getQty_(map, backTo, b.id);
      addQty_(map, backTo, b.id, q);
      stockMoveAppend_({ kind: 'TRANSFER', fromLoc: id, toLoc: backTo, bookId: b.id, qty: q,
        note: 'Devotee storage removed — books returned', fromBefore: q, fromAfter: 0,
        toBefore: tB, toAfter: tB + q });
    }
  });
  saveInvMap_(map);
  dbDelete_('_holders', { holderId: id });
  setMeta_('gone:' + id, String(mine.name || '') + ' (storing books)');   // b524: its former name
  markDirtyRegions_([String(mine.regionId)]);
  return { returned: moved };
}

/* Itemized boxes (b356, Gita, practice): [{from, to, kind:'single'|'mixed',
   items:{bookId:qty per box}}], numbered by the page. Kept as written, for the
   shipment's card and its report; the books still travel as books. */
function shipBoxesClean_(b) {
  if (!b || !b.length) return '';
  var out = [];
  (b || []).slice(0, 500).forEach(function (x) {
    var from = Math.max(1, Math.round(Number(x && x.from) || 0)), to = Math.max(from, Math.round(Number(x && x.to) || 0));
    var items = {};
    Object.keys((x && x.items) || {}).forEach(function (k) { var q = Math.round(Number(x.items[k]) || 0); if (q > 0 && bookById_(k)) items[k] = q; });
    if (!Object.keys(items).length) return;
    var o = { from: from, to: to, kind: x.kind === 'mixed' ? 'mixed' : 'single', items: items };
    // b533: the numbers the person put on these boxes themselves (own packing scheme), kept as typed.
    var lab = String((x && x.lab) || '').replace(/\s+/g, ' ').trim().slice(0, 80);
    if (lab) o.lab = lab;
    out.push(o);
  });
  return out.length ? JSON.stringify(out) : '';
}
function doEditShipment(p) {
  var id = String(p.shipId || '');
  var oldTo = '';
  if (p.receiver !== undefined || p.receiverPhone !== undefined) dbAddCols_('_shipments', ['receiver', 'receiverPhone']);
  if (p.receiverId !== undefined) dbAddCols_('_shipments', ['receiverId']);
  var found = dbUpdate_('_shipments', { shipId: id }, function (o) {
    var set = {};
    // Where outside books came from is typed in, so a typo can be put right.
    ['carrier','phone','tracking','trackingUrl','note','origin','receiver','receiverPhone'].forEach(function (f) {
      if (p[f] !== undefined) set[f] = String(p[f]).trim();
    });
    if (p.receiverId !== undefined) { var ri = String(p.receiverId || '').trim().toLowerCase(); set.receiverId = /^[^@\s]+@[^@\s]+$/.test(ri) ? ri : ''; }
    if (p.eta !== undefined) set.eta = p.eta ? new Date(p.eta) : '';
    // Plans change on the road — a batch bound for Croatia may end up meeting
    // the tour in London instead. The books are already in the shipment, so
    // redirecting is just a matter of where they are expected to land.
    if (p.toRegion !== undefined && String(p.toRegion) !== String(o.toRegion)) {
      var dest = regionById_(String(p.toRegion));
      if (!dest) throw new Error('Pick a region for them to go to.');
      if (String(p.toRegion) === String(o.fromRegion)) {
        throw new Error('That is where they came from — pick somewhere else, or receive them back.');
      }
      oldTo = String(o.toRegion);
      set.toRegion = String(p.toRegion);
    }
    return set;
  });
  if (!found) throw new Error('That shipment is no longer listed.');
  if (oldTo) {
    // Both the old and the new destination change what they are expecting.
    markDirtyRegions_([oldTo, String(p.toRegion)]);
  }
  // Otherwise details only — no stock moved, so nothing needs rebuilding.
}

/* Who carries which books of one shipment (b345, Gita: 44 books going to
   Madurai with about 6 different people, one 400 ₹ bill; "Check boxes
   please"; "I'd like to be able to put which books from the shipment they
   are carrying"). The shipment, its books and its one shipping cost stay as
   they are; this only lists the carriers, so each can be ticked off as they
   arrive. A part already ticked keeps its tick. */
function doSetShipParts(p) {
  var id = String(p.shipId || '');
  var ship = shipmentById_(id);
  if (!ship) throw new Error('That shipment is no longer listed.');
  var man = ship.manifest || {}, old = {}, sum = {};
  bcList_((objectsOf_('_shipments').filter(function (r) { return String(r.shipId) === id; })[0] || {}).parts)
    .forEach(function (x) { if (x && x.id) old[x.id] = x; });
  /* Lists stay editable while the books travel (Gita: "Someone promises to
     take 5, but they only take 4"). A carrier already ticked as arrived keeps
     their list as it was; the others may hold, between them, no more copies
     than are still on the road. */
  var map = loadInvMap_();
  var parts = (Array.isArray(p.parts) ? p.parts : []).slice(0, 50).map(function (x, i) {
    var pid = String((x && x.id) || '').replace(/[^A-Za-z0-9_\-]/g, '').slice(0, 20) || ('cp' + i + '_' + Utilities.getUuid().slice(0, 6));
    var o = old[pid] || {};
    var items = {};
    if (o.at) items = o.items || {};
    else Object.keys((x && x.items) || {}).forEach(function (b) {
      var q = Math.max(0, Math.round(Number(x.items[b]) || 0));
      b = String(b).slice(0, 60);
      if (q > 0) { items[b] = q; sum[b] = (sum[b] || 0) + q; }
    });
    var r = { id: pid, carrier: String((x && x.carrier) || o.carrier || '').trim().slice(0, 80), phone: String((x && x.phone) || '').trim().slice(0, 40),
             items: items, at: o.at || '', by: o.by || '' };
    ['receiver', 'receiverPhone', 'receiverId'].forEach(function (k) { if (o[k]) r[k] = o[k]; });   // this window doesn't show them: they stay
    var eta = String((x && x.eta !== undefined ? x.eta : o.eta) || '').trim();   // b545: each courier's own date stays
    if (/^\d{4}-\d{2}-\d{2}$/.test(eta)) r.eta = eta;
    return r;
  }).filter(function (x) { return x.at || x.carrier || Object.keys(x.items).length; });
  parts.forEach(function (x) { if (!x.carrier) throw new Error('Give each carrier a name.'); });
  Object.keys(sum).forEach(function (b) {
    var road = getQty_(map, id, b);
    if (sum[b] > road) throw new Error('More copies of ' + bookName_(b) + ' are given to carriers (' + sum[b] + ') than are still on the way (' + road + ').');
  });
  dbAddCols_('_shipments', ['parts']);
  dbUpdate_('_shipments', { shipId: id }, { parts: parts.length ? JSON.stringify(parts) : '' });
  markDirtyRegions_([ship.fromRegion, ship.toRegion]);
}

/* Couriers given in the transfer window itself (b455): [{carrier, phone, items}], each title's
   copies no more than the batch holds. Fewer than two couriers is no list (the one courier is the batch's own). */
function shipPartsClean_(list, manifest) {
  if (!Array.isArray(list) || list.length < 2) return [];
  var sum = {};
  var out = list.slice(0, 20).map(function (x, i) {
    var items = {};
    Object.keys((x && x.items) || {}).forEach(function (b) {
      var q = Math.max(0, Math.round(Number(x.items[b]) || 0)); b = String(b).slice(0, 60);
      if (q > 0 && manifest[b]) { items[b] = q; sum[b] = (sum[b] || 0) + q; }
    });
    var o = { id: 'cp' + i + '_' + Utilities.getUuid().slice(0, 6), carrier: String((x && x.carrier) || '').trim().slice(0, 80),
             phone: String((x && x.phone) || '').trim().slice(0, 40), items: items, at: '', by: '' };
    /* b545 (Gita, 22 Dec Build Note: "Each subsequent courier needs their own date."): each courier's expected arrival. */
    var eta = String((x && x.eta) || '').trim();
    if (/^\d{4}-\d{2}-\d{2}$/.test(eta)) o.eta = eta;
    /* b462 (Gita 18 Dec): each courier's receiver, when it is not the batch's own. */
    var rv = String((x && x.receiver) || '').trim().slice(0, 80);
    if (rv) {
      o.receiver = rv; o.receiverPhone = String((x && x.receiverPhone) || '').trim().slice(0, 40);
      var rid = String((x && x.receiverId) || '').trim().toLowerCase().slice(0, 200);
      if (/^[^@\s]+@[^@\s]+$/.test(rid)) o.receiverId = rid;
    }
    return o;
  }).filter(function (x) { return x.carrier; });
  Object.keys(sum).forEach(function (b) {
    if (sum[b] > manifest[b]) throw new Error('More copies of ' + bookName_(b) + ' are given to couriers (' + sum[b] + ') than are being sent (' + manifest[b] + ').');
  });
  return out.length >= 2 ? out : [];
}

/* The person a batch was given to receive (b455): by their sign-in, or (typed in before they joined
   the app) by their name, so someone who registers later still finds it on their To Do. */
function isShipReceiver_(x, email, name) {
  if (!x) return false;
  email = String(email || '').toLowerCase();
  if (x.receiverId) return !!email && x.receiverId === email;
  var f = function (t) { return String(t || '').toLowerCase().replace(/\s+/g, ' ').trim(); };
  return !!x.receiver && !!f(name) && f(x.receiver) === f(name);
}
/* What a person has been given to receive (b455, Gita: "When XXX books arrive from Delhi, count them,
   and then mark them as received."). Read only. */
function receiverNotices_(email, name) {
  var onShip = {}, left = {};
  objectsOf_('_inventory').forEach(function (i) {
    var l = String(i.location), q = Number(i.qty) || 0;
    onShip[l] = (onShip[l] || 0) + q;
    if (q > 0) (left[l] = left[l] || {})[String(i.bookId)] = q;
  });
  var out = [];
  shipmentsAll_().forEach(function (x) {
    if (x.status === 'ARRIVED' || !(onShip[x.shipId] > 0) || !isShipReceiver_(x, email, name)) return;
    var to = regionById_(x.toRegion); if (!to) return;
    var loc = x.toLoc || to.whLoc, n = onShip[x.shipId];
    var from = x.fromRegion === OUTSIDE_ORIGIN ? (x.origin || '') : shipFromName_(x);
    var t = x.createdAt ? new Date(x.createdAt).getTime() : 0;
    var items = left[x.shipId] || {};
    var lines = Object.keys(items).map(function (b) { return bookName_(b) + ' × ' + items[b]; });
    lines.push('To: ' + placePath_(loc));
    if (x.carrier) lines.push('Courier: ' + x.carrier + (x.phone ? ' ' + x.phone : ''));
    if (x.sentBy) lines.push('Sent by: ' + x.sentBy);
    out.push({ key: 'rcv:' + x.shipId, group: 'todo', kind: 'receive', loc: loc, at: isNaN(t) ? 0 : t, id: x.shipId, items: items,
      season: to.seasonId || '', region: x.toRegion, event: loc !== to.whLoc ? loc : '', place: placePath_(loc), lines: lines,
      text: 'When ' + n + (n === 1 ? ' book arrives' : ' books arrive') + (from ? ' from ' + from : '') + ', count them, and then mark them as received.' });
  });
  return out;
}

/* The sub-warehouse kept by a receiver in a region (b462): the one already named for them, or a new one. */
function holderFor_(regionId, name, phone) {
  var k = function (t) { return String(t || '').toLowerCase().replace(/\s+/g, ' ').trim(); };
  var h = objectsOf_('_holders').filter(function (r) { return String(r.regionId) === String(regionId) && !truthyCell_(r.archived) && k(r.name) === k(name); })[0];
  if (h) return String(h.holderId);
  var id = 'hd_' + Utilities.getUuid().replace(/-/g, '').slice(0, 8);
  dbInsert_('_holders', { holderId: id, regionId: String(regionId), name: String(name).trim().slice(0, 80), phone: String(phone || '').trim().slice(0, 40),
    note: '', createdAt: new Date(), archived: false });
  markDirtyRegions_([String(regionId)]);
  return id;
}
/* Receive some or all of a shipment. Anything not received stays in transit,
   so a porter who hands over half their bag is recorded honestly. */
function doReceiveShipment(p) {
  var id = String(p.shipId || '');
  var ship = shipmentById_(id);
  if (!ship) throw new Error('That shipment is no longer listed.');
  var to = regionById_(ship.toRegion);
  if (!to) throw new Error('That shipment has nowhere to arrive.');
  var destLoc = String(p.toLoc || to.whLoc);
  /* b464 (Gita, 18 Dec: "When I asked the transfer protocol to create sub-warehouses, it didn't work."): the whole
     batch marked arrived at once (no courier ticked) went to the warehouse. Now each courier still on the road
     has their own books put in their receiver's sub-warehouse first; anything left over goes as before. */
  if (ship.swb && !p.partId) {
    var open = (ship.parts || []).filter(function (x) { return x && !x.at && (x.receiver || ship.receiver); });
    if (open.length) {
      var want = {};
      (p.items || []).forEach(function (it) { var b = String(it.bookId); want[b] = (want[b] || 0) + Math.max(0, Math.round(Number(it.qty) || 0)); });
      var res = null;
      open.forEach(function (pt) {
        var its = [];
        Object.keys(pt.items || {}).forEach(function (b) { var q = Math.min(want[b] || 0, Number(pt.items[b]) || 0); if (q > 0) { its.push({ bookId: b, qty: q }); want[b] -= q; } });
        if (its.length) res = doReceiveShipment({ shipId: id, partId: pt.id, items: its, note: p.note, by: p.by });
      });
      var rest = Object.keys(want).filter(function (b) { return want[b] > 0; }).map(function (b) { return { bookId: b, qty: want[b] }; });
      if (!rest.length && res) return res;
      p = Object.assign({}, p, { items: rest }); ship = shipmentById_(id);
    }
  }
  /* b462: batches into sub-warehouses: a courier's books land in the sub-warehouse of their receiver. */
  var swHere = null;
  if (ship.swb && p.partId) {
    var pt = (ship.parts || []).filter(function (x) { return x && String(x.id) === String(p.partId); })[0];
    var rv = pt && (pt.receiver || ship.receiver);
    if (rv) { swHere = holderFor_(ship.toRegion, rv, pt.receiver ? pt.receiverPhone : ship.receiverPhone); destLoc = swHere; }
  }

  var map = loadInvMap_();
  var items = (p.items || []).map(function (it) {
    return { bookId: String(it.bookId), qty: Math.max(0, Math.round(Number(it.qty) || 0)) };
  }).filter(function (it) { return it.qty > 0; });

  items.forEach(function (it) {
    var have = getQty_(map, id, it.bookId);
    var qty = Math.min(have, it.qty);
    if (qty <= 0) return;
    var tB = getQty_(map, destLoc, it.bookId);
    addQty_(map, id, it.bookId, -qty);
    addQty_(map, destLoc, it.bookId, qty);
    stockMoveAppend_({ kind: 'TRANSFER', fromLoc: id, toLoc: destLoc,
      bookId: it.bookId, qty: qty, note: 'Arrived' + (p.note ? ' — ' + p.note : ''),
      fromBefore: have, fromAfter: have - qty,
      toBefore: tB, toAfter: tB + qty });
  });
  saveInvMap_(map);

  // One carrier's books ticked off (b345): that carrier is marked as arrived.
  if (p.partId) {
    dbAddCols_('_shipments', ['parts']);
    var row = objectsOf_('_shipments').filter(function (r) { return String(r.shipId) === id; })[0] || {};
    var pl = bcList_(row.parts);
    pl.forEach(function (x) { if (x && String(x.id) === String(p.partId) && !x.at) { x.at = new Date().toISOString(); x.by = String(p.by || ''); } });
    dbUpdate_('_shipments', { shipId: id }, { parts: JSON.stringify(pl) });
  }

  // Anything left over means it is still partly on the road.
  var left = 0;
  allBooks_().forEach(function (b) { left += getQty_(map, id, b.id); });
  var status = left > 0 ? 'PARTIAL' : 'ARRIVED';
  dbUpdate_('_shipments', { shipId: id },
    status === 'ARRIVED' ? { status: status, arrivedAt: new Date() } : { status: status });
  /* b462: "If they mark for deletion, then once the shipment has arrived at the event, the subwarehouse
     disappears" — only one that is still empty. */
  if (status === 'ARRIVED' && (ship.dropHd || []).length) {
    var inv = loadInvMap_();
    ship.dropHd.forEach(function (h) {
      h = String(h);
      var has = allBooks_().some(function (b) { return getQty_(inv, h, b.id) > 0; });
      if (!has && objectsOf_('_holders').some(function (r) { return String(r.holderId) === h; })) dbDelete_('_holders', { holderId: h });
    });
  }
  markDirty_(destLoc);
  markDirtyRegions_([ship.fromRegion, ship.toRegion]);
  return { status: status, remaining: left };
}

/* A shipment sent back (b320, practice first; Gita, 2026-10-29): copies leave
   the batch for the shelf they are returned to, by movements named RT_…, so
   the shipment's cost is never put on them and they keep the cost they had.
   What came back, where to, and any refund are kept with the shipment. */
function doReturnShipment(p) {
  if (!BOOKCOST_ON_) throw new Error('Returning a shipment is in the practice space only, for now.');
  var id = String(p.shipId || '');
  var ship = shipmentById_(id);
  if (!ship) throw new Error('That shipment is no longer listed.');
  var destLoc = String(p.toLoc || '');
  var known = {};
  allRegionsEverywhere_().forEach(function (r) { if (r.whLoc) known[r.whLoc] = 1; });
  objectsOf_('_events').forEach(function (e) { if (e.eventId) known[String(e.eventId)] = 1; });
  objectsOf_('_holders').forEach(function (h) { if (h.holderId && !truthyCell_(h.archived)) known[String(h.holderId)] = 1; });
  if (!known[destLoc]) throw new Error('Choose where the books came back to.');
  var map = loadInvMap_();
  var items = (p.items || []).map(function (it) {
    return { bookId: String(it.bookId), qty: Math.max(0, Math.round(Number(it.qty) || 0)) };
  }).filter(function (it) { return it.qty > 0; });
  var mp = 'RT_' + Utilities.getUuid().replace(/-/g, '').slice(0, 6) + '_';
  var n = 0;
  items.forEach(function (it, i) {
    var have = getQty_(map, id, it.bookId), qty = Math.min(have, it.qty);
    if (qty <= 0) return;
    var tB = getQty_(map, destLoc, it.bookId);
    addQty_(map, id, it.bookId, -qty);
    addQty_(map, destLoc, it.bookId, qty);
    stockMoveAppend_({ id: mp + i, kind: 'TRANSFER', fromLoc: id, toLoc: destLoc, bookId: it.bookId, qty: qty,
      note: 'Shipment returned' + (p.note ? ' — ' + p.note : ''),
      fromBefore: have, fromAfter: have - qty, toBefore: tB, toAfter: tB + qty });
    n += qty;
  });
  if (!n) throw new Error('Enter how many books came back.');
  saveInvMap_(map);
  var refund = null, ra = Math.round((Number(p.refundAmt) || 0) * 100) / 100, rc = String(p.refundCur || '').toUpperCase();
  if (ra > 0) {
    if (!/^[A-Z]{3}$/.test(rc)) throw new Error('Choose the currency the refund came in.');
    refund = { cur: rc, amt: ra };
  }
  var left = 0;
  allBooks_().forEach(function (b) { left += getQty_(map, id, b.id); });
  var status = left > 0 ? 'PARTIAL' : 'ARRIVED';
  var rows = shipmentRows_().filter(function (x) { return String(x.shipId) === id; });
  var list = bcList_(rows[0] && rows[0].returns);
  list.push({ at: /^\d{4}-\d{2}-\d{2}$/.test(String(p.date || '')) ? String(p.date) : Utilities.formatDate(new Date(), Session.getScriptTimeZone(), 'yyyy-MM-dd'),
              n: n, toLoc: destLoc, mp: mp, refund: refund, how: String(p.how || '') });
  dbAddCols_('_shipments', ['returns']);
  dbUpdate_('_shipments', { shipId: id },
    status === 'ARRIVED' ? { status: status, arrivedAt: new Date(), returns: JSON.stringify(list) } : { status: status, returns: JSON.stringify(list) });
  markDirty_(destLoc);
  markDirtyRegions_([ship.fromRegion, ship.toRegion]);
  return { status: status, remaining: left };
}

/* ---- Access without accounts ----------------------------------------------
   A share link carries a random key. No key means the full admin app, exactly
   as before. A key resolves to one event (a seller) or one region (a local
   coordinator), and the SERVER decides what that role may do — hiding buttons
   in the page would only be decoration, since anyone can edit a URL. */
var OUTSIDE_ORIGIN = 'OUTSIDE';

var SELLER_ACTIONS = {
  getState:1, ping:1, orgSave:1, giveChange:1,
  // b539: ↶ ↷ for everyone; each person reaches only their own changes (undoMine_).
  undoLast:1, redoLast:1,
  // Cash handed from a seller to their Event Lead; who may confirm is checked inside (b223).
  handoverCash:1, handoverAnswer:1,
  // b499: approve or re-open an automatic closing (the leads of that place; checked inside).
  autoCloseAnswer:1,
  // b457: a flagged handover marked sorted, and who reconciles a place (checked inside).
  handoverSort:1, reconOwner:1,
  sell:1, sellBundle:1, donate:1,
  exhibitAdd:1, exhibitReturn:1,   // b587: exhibition copies, at their own places (checked inside)
  setPayAcct:1, payTxAsk:1, payTxSent:1, payTxRecv:1,   // b588: in-house payment accounts (checked inside)
  rcHold:1, rcHoldSet:1, rcDraft:1,   // b612: a reconciliation held for the person in charge (checked inside)
  editSale:1, editBundle:1, deleteSale:1,
  /* b549 (Gita, 22 Dec 4:17 PM IST: deleting a sale with a donation said "Not saved (deleteBundle) — That action is not
     available on this link."): a sale of several lines (a book with a donation, or several books) is deleted as one,
     by whoever may delete a single sale; sellers only their own (SELLER_OWN_). */
  deleteBundle:1,
  /* b576 (Gita, 24 Dec 2026, "Yes, at their own places"): a pre-order delivered by the sellers of its event and the leads
     of its region, off their own shelves (checked in assertAllowed_). The Deliver button was there, but was refused. */
  markDelivered:1, markDeliveredBundle:1,
  // The name, phone and notes on a sale, even at a closed place (b322).
  editSaleNotes:1,
  settle:1, deliver:1, markPaid:1, instPay:1,
  // The sales team counts the money and answers the gaps (b359, checked inside).
  reconPay:1, reconFix:1, reconFileDel:1,
  // b569: an extra sale deleted, for the person in charge of reconciling (checked inside).
  reconExtraDel:1,
  // b472: the notes and finish, for the person in charge of reconciling (checked in assertAllowed_).
  reconNote:1,
  // Requests for more stock, up the hierarchy only (b382, checked inside).
  stockRequest:1, stockRequestSet:1,
  // Installments and payment reminders on a sale still owed (b455, checked inside).
  instSet:1,
  // b633: shipping a sale to its buyer, at their own places (checked inside).
  saleShipSet:1,
  // b508: choosing the right contact pairing when a name and number clash (anyone who meets the question).
  ctPair:1
};
var COORD_EXTRA = {
  // Set Opening Stock (b376), at their own places; checked in assertAllowed_.
  openStock:1,
  transferBulk:1, createEvent:1, adjustStockBulk:1, setStockBulk:1, closeLocation:1, saveCloseDraft:1,
  // Add Stock: books on their way in, and switching on an existing title here.
  sendShipment:1, regionAddBooks:1,
  salesReady:1,   // b472
  // A payment type typed into the sale form (b283), at their own region's places.
  addPayType:1,
  // Uncategorized sales (b293): money for books whose titles aren't known.
  uncatSale:1,
  // Books in transit: marking their own region's deliveries as arrived.
  receiveShipment:1,
  // Transfer Existing Stock: moves within the region, and its sub-warehouses.
  transferMulti:1, saveHolder:1,
  // Activity log: undo, limited inside to this link's own region.
  undoActivity:1, undoActivityPart:1,
  // Pre-orders fulfilled by another region (checked inside).
  setFulfilBy:1, fulfilRemote:1,
  // An event's own prices, at one of its events (checked inside, b225).
  setEventPrices:1,
  // A closing count that differs, at one of its events (checked inside, b224).
  mismatchAnswer:1,
  // Count at Close (b359): the inventory team's count, forwarding the books.
  closeCount:1
};

/* Who is holding this link, and what they can see.

   A seller link belongs to the REGION, not to one event. Which event it opens
   on is a setting the owner changes — so the same link follows a person from
   Monday's festival to Tuesday's, and can be widened to the whole region at
   reconciliation time without reissuing anything.

   Per-event keys are still honored, so links already handed out keep working. */
function sellerScopeFor_(reg) {
  var scope = String(reg.sellerScope || '').trim();
  var events = objectsOf_('_events').filter(function (e) {
    return String(e.regionId || '') === String(reg.regionId);
  }).map(function (e) { return String(e.eventId); });
  if (!scope || scope === 'ALL') return events;              // every event here
  var wanted = scope.split(',').map(function (x) { return x.trim(); }).filter(Boolean);
  var live = wanted.filter(function (id) { return events.indexOf(id) >= 0; });
  // A scope pointing at an event that has since gone falls back to all of them,
  // so a seller is never left staring at nothing.
  return live.length ? live : events;
}

function roleFor_(key) {
  key = String(key || '').trim();
  if (!key) return { role: 'admin' };

  var regs = objectsOf_('_regions');
  for (var j = 0; j < regs.length; j++) {
    if (String(regs[j].sellerKey || '') && String(regs[j].sellerKey) === key) {
      var reg = regionById_(String(regs[j].regionId));
      var ids = sellerScopeFor_(regs[j]);
      return { role: 'seller', regionId: String(regs[j].regionId),
               eventIds: ids, eventId: ids[0] || '' };
    }
    if (String(regs[j].key || '') && String(regs[j].key) === key) {
      return { role: 'coordinator', regionId: String(regs[j].regionId) };
    }
  }

  // An older per-event link: still valid, scoped to that one event.
  var evs = objectsOf_('_events');
  for (var i = 0; i < evs.length; i++) {
    if (String(evs[i].key || '') && String(evs[i].key) === key) {
      return { role: 'seller', eventId: String(evs[i].eventId),
               eventIds: [String(evs[i].eventId)],
               regionId: String(evs[i].regionId || '') };
    }
  }
  return { role: 'invalid' };
}

/** Set (or clear) the region's seller link, and what it shows. */
function doSellerLink(p) {
  var regionId = String(p.regionId || '');
  if (!regionById_(regionId)) throw new Error('That region is no longer listed.');
  dbAddCols_('_regions', REGION_HEADERS);
  var made = '';
  dbUpdate_('_regions', { regionId: regionId }, function (o) {
    var set = {};
    var key = o.sellerKey;
    if (p.revoke) { key = ''; set.sellerKey = key; }
    else if (!String(key || '') || p.regenerate) {
      key = suppliedKey_(p.key, 's') || ('s' + Utilities.getUuid().replace(/-/g, '').slice(0, 14));
      set.sellerKey = key;
    }
    if (p.scope !== undefined) set.sellerScope = String(p.scope || '');
    made = String(key || '');
    return set;
  });
  cacheClear_();
  return made;
}

/* A coordinator holds one region; a Season Lead (b317) holds every region of
   its season, so the region checks below ask about the whole set. */
function whoRegions_(who) {
  if (who && who.regionIds && who.regionIds.length) return who.regionIds.map(String);
  return (who && who.regionId) ? [String(who.regionId)] : [];
}
function whoHasRegion_(who, regionId) { return whoRegions_(who).indexOf(String(regionId || '')) >= 0; }
function whoLocs_(who) {
  var out = [];
  whoRegions_(who).forEach(function (r) { out = out.concat(locsInRegion_(r)); });
  return out;
}
function whoSeason_(who) {
  if (who && who.seasonId) return String(who.seasonId);
  return ((regionById_(String(who && who.regionId || '')) || {}).seasonId) || '';
}

/* Track Cash for the leads (b319, Gita): a Season Lead's season, a Regional
   Lead's region, an Event Lead's event. Each may also hand money to its
   regions' coordinator accounts and to the global bank (where takings go, and
   where change comes from). An entry or a piece of change removed must
   already sit with their own places. */
var LEAD_CASH = { cashMove:1, cashMoveAll:1, cashFloat:1, cashDelete:1,
                  changeWithdraw:1, changeReturn:1, changeDelete:1, changeMove:1 };
function assertCashAllowed_(who, action, params, allowed) {
  var acct = {}, banks = {};
  Object.keys(allowed).forEach(function (l) { acct[l] = 1; });
  whoRegions_(who).forEach(function (r) { banks['BANK_' + r] = 1; if (who.role === 'coordinator') acct['BANK_' + r] = 1; });
  var own = function (a) { return !!acct[String(a)]; };            // theirs alone
  var mayUse = function (a) { return own(a) || !!banks[String(a)] || String(a) === 'BANK'; };
  var no = function () { throw new Error('Track Cash here covers only your own places.'); };
  if (action === 'cashMove' || action === 'cashMoveAll') {
    if (!mayUse(params.fromAcct) || !mayUse(params.toAcct)) no();
    if (!own(params.fromAcct) && !own(params.toAcct)) no();
  }
  if (action === 'cashFloat' && !own(params.loc)) no();
  if (action === 'cashDelete') {
    var row = null;
    objectsOf_('_cash').forEach(function (c) { if (String(c.id) === String(params.id)) row = c; });
    if (row && !own(row.fromAcct) && !own(row.toAcct)) no();
  }
  if (action === 'changeWithdraw') {
    if (!own(params.loc)) no();
    if (String(params.source || '') !== 'OTHER' && !mayUse(params.source)) no();
  }
  if (action === 'changeReturn' || action === 'changeDelete' || action === 'changeMove') {
    var ids = action === 'changeMove' ? (params.ids || []).map(String) : [String(params.id || '')];
    objectsOf_('_change').forEach(function (r) { if (ids.indexOf(String(r.id)) >= 0 && !own(r.loc)) no(); });
    if (action === 'changeMove' && !mayUse(params.toLoc)) no();
  }
}

/* What All Sales may not do (b354, Gita: "shows all sales levels, but no
   Finance"): wording, menus, sections, links' keys, spreadsheets, merging
   payment types. Everything else on the sales side works as for Universal. */
var ALL_SALES_NOT = { saveLabel: 1, setMenuOrder: 1, setSections: 1, setKey: 1, mergePayType: 1,
  syncSheets: 1, setDriveFolder: 1, descriptionsSheet: 1, setSeasonFolder: 1, driveMap: 1,
  // b458 (Gita): the order of the books is Universal's.
  reorderBooks: 1,
  // b462: connecting a pre-order spreadsheet is Universal's.
  poSheetSet: 1, poSheetRemove: 1 };
/* App Development (b458, Gita: "App Developer will have access to the app developer menu"):
   Edit Wording and Reorganize Menu, for App Developers. The Cloudflare server says who is one
   (appDev on the trusted who); Google and the tests, which never say, are left as they were. */
var APP_DEV_ONLY = { saveLabel: 1, setMenuOrder: 1,
  // b492: Build Notes, the App Developers' own list of what to build next.
  buildNoteSave: 1,
  // b510: App Development › Saved Contacts (edit or remove a typed-in contact).
  ctFix: 1 };

/* The Inventory role (b360, Gita: "Inventory team can enter the books to be
   transferred back to the warehouse. In fact, they won't be able to see the
   money"): its region's books only. No selling, no money. */
var INVENTORY_ACTIONS = { getState:1, ping:1, transferBulk:1, transferMulti:1, receiveShipment:1, saveHolder:1, ctPair:1,
  closeCount:1, reconFix:1, reconNote:1, rcHold:1, rcHoldSet:1,   // b612
  // Set Opening Stock (b376): the numbers on the Stock Report, never the shelf.
  openStock:1,
  // Requests for more stock (b382): books only.
  stockRequest:1, stockRequestSet:1,
  // b633: the courier of a sale shipped to its buyer, and that it arrived (never the invoice; checked inside).
  saleShipSet:1,
  // b472: "Ready for Sales Team" after stocking an event.
  salesReady:1 };

/* Logistics (b464, Gita: "Able to add and subtract stock, able to transfer books (with all requisite
   adding of shipping, etc.)"): the Inventory role's actions, and these, everywhere. */
var LOGISTICS_ACTIONS = { sendShipment: 1, regionAddBooks: 1, addBook: 1, adjustStockBulk: 1, setStockBulk: 1,
  deleteHolder: 1, undoActivity: 1, undoActivityPart: 1 };

/* ---- A Regional Lead sends books anywhere (b683, practice) ----
   Gita, 29 Dec 2026, 10:35 AM IST: "as regional lead, he needs to be able to move books to other regions and other seasons. He
   shouldn't be able to see the information there, just have the option to transfer books from his palce there." and
   "For everyone." (every Regional Lead). Books leave their own region's shelves only, for an open region or event of any
   season. What is kept there never reaches them: not its stock, nor its counts in a movement or in a refusal. */
var FAR_SEND_ON_ = false;
function setFarSend_(v) { FAR_SEND_ON_ = !!v; }
function farSends_(who) {
  return FAR_SEND_ON_ && !!_meEmail && !!who && who.role === 'coordinator' && !who.inventory && !who.seasonLead && !who.invLead;
}
function farDestOk_(regionId, loc) {
  var r = regionById_(String(regionId || ''));
  if (!r || String(r.regionId) === HQ_REGION || String(r.seasonId || '') === HQ_ID) throw new Error('Pick a region or event to send the books to.');
  if (loc && locsInRegion_(r.regionId).indexOf(String(loc)) < 0) throw new Error('One of those places is no longer listed. Nothing was moved.');
  var s = seasonById_(String(r.seasonId || '')), ev = loc ? objectsOf_('_events').filter(function (e) { return String(e.eventId) === String(loc); })[0] : null;
  if (r.closedAt || (s && s.closedAt) || (ev && ev.closedAt)) throw new Error((ev && ev.closedAt ? ev.name : r.closedAt ? r.name : s.name) + ' is closed, so books cannot be sent there.');
}
/* An entry of their own that sent books out of their region: theirs to edit or take back, though it names another region. */
function farMine_(e, who) {
  if (!farSends_(who) || !e || !undoMine_(e) || ['transferMulti', 'sendShipment'].indexOf(String(e.action)) < 0) return false;
  var u = null; try { u = JSON.parse(String(e.undo || '')); } catch (x) { u = null; }
  if (u && u.type === 'ship') { var s = shipmentById_(String(u.shipId || '')); return !!s && whoHasRegion_(who, s.fromRegion); }
  var rows = entryMoves_(e);
  return rows.length > 0 && rows.every(function (m) { return whoCovers_(who, String(m.fromLoc)); });
}
function farQuiet_(who, fn) {
  try { return fn(); } catch (e) {
    if ((who.combo || [who]).some(farSends_) && /^Only -?\d+ × /.test(String(e && e.message))) throw new Error('Some of these books have already moved on from there, so this cannot be done. Nothing was changed.');
    throw e;
  }
}
function farMoves_(moves, mine) {
  return moves.map(function (m) {
    var f = mine[m.fromLoc] || !m.fromLoc, t = mine[m.toLoc] || !m.toLoc;
    if (f && t) return m;
    m = Object.assign({}, m);
    if (!f) { m.fromBefore = ''; m.fromAfter = ''; }
    if (!t) { m.toBefore = ''; m.toAfter = ''; }
    return m;
  });
}

/** Throws unless this role may run this action against this location. */
function assertAllowed_(who, action, params) {
  /* b455: the person a batch was given to receive marks it received, wherever their own roles are.
     Only onto the place it was sent to. */
  if (action === 'receiveShipment' && _meEmail) {
    var rsh = shipmentById_(String(params.shipId || ''));
    if (rsh && isShipReceiver_(rsh, _meEmail, _cashBy)) {
      var rto = regionById_(rsh.toRegion);
      params.toLoc = rsh.toLoc || (rto ? rto.whLoc : '');
      return;
    }
  }
  // b455: anyone signed in may ask for support, and answer what was asked of them (checked inside).
  if ((action === 'supportRequest' || action === 'supportSet' || action === 'supportMsg' || action === 'supportSeen') && _meEmail) return;
  if (action === 'instDelegate' && _meEmail) return;   // b468: the contact hands the plan on (checked inside)
  if (action === 'cashPass') return assertCashPass_(who, params);   // b619: the Cash person, whatever their role
  if (action === 'shipDelegate' && _meEmail) return;   // b505: whoever watches a batch hands it on (checked inside)
  if (who.inventory && !INVENTORY_ACTIONS[action] && !(who.logistics && LOGISTICS_ACTIONS[action]))
    throw new Error(who.invLead ? 'The Regional Inventory Lead role looks after the books only.' : who.logistics ? 'The Logistics role looks after the books only.' : 'The Inventory role looks after the books only.');
  // b566 (Gita, 23 Dec): the inventory roles count and write notes in Reconcile, but do not flag it.
  if (who.inventory && action === 'reconNote' && params.flag !== undefined) throw new Error('The inventory roles do not flag a reconciliation.');
  if (who.role === 'admin') {
    // All Sales (b354): every sales level, but not Universal's own setup.
    if (who.allSales && ALL_SALES_NOT[action]) throw new Error('That is for Universal only.');
    if (who.appDev === false && APP_DEV_ONLY[action]) throw new Error('That is for App Developers only.');
    return;
  }
  if (who.role === 'invalid') {
    throw new Error('That link is no longer valid. Ask for a new one.');
  }
  /* b462 (Gita: "we want all sales people to be able to see this list in the
     app at every event ... any sales person is able to mark the sale as paid
     and delivered"): a pre-order from the season's spreadsheet may be marked
     paid or delivered by anyone selling in that season, wherever it was
     ordered. Its copy still comes off one of their own shelves. */
  if (PO_SHEET_ACTS_[action] && poSheetSaleFor_(params, who)) {   // b574: of their own region only
    if (params.fromLoc && params.fromStock !== false) {
      var poAllowed = {};
      if (who.role === 'seller') (who.eventIds || [who.eventId]).forEach(function (id) { if (id) poAllowed[id] = 1; });
      else whoLocs_(who).forEach(function (l) { poAllowed[l] = 1; });
      if (!poAllowed[String(params.fromLoc)]) throw new Error('This link does not cover ' + locLabel_(String(params.fromLoc)) + '.');
    }
    // b647: nor may the money be put at an event that is not theirs.
    if (params.payLoc && !whoCovers_(who, String(params.payLoc))) throw new Error('This link does not cover ' + locLabel_(String(params.payLoc)) + '.');
    return;
  }
  var ok = SELLER_ACTIONS[action] ||
           (who.role === 'coordinator' && COORD_EXTRA[action]) ||
           // A Season Lead may also add regions to its own season (b317).
           (who.seasonLead && action === 'createRegion') ||
           // Track Cash for every lead: season, region, event (b319, Gita).
           ((who.role === 'coordinator' || who.eventLead) && LEAD_CASH[action]) ||
           // The order of the payment QRs: Event Leads and up, their own region's page (b355).
           ((who.role === 'coordinator' || who.eventLead) && action === 'qrOrder') ||
           // Count at Close (b359): Event Leads too, at their own events.
           (who.eventLead && action === 'closeCount') ||
           (who.inventory && INVENTORY_ACTIONS[action]);
  if (!ok) throw new Error('That action is not available on this link.');
  if (SELLER_OWN_ON_ && who.role === 'seller' && !who.eventLead && SELLER_OWN_[action]) assertSellerOwns_(who, params);
  if (action === 'reconNote' && who.role === 'seller' && !who.eventLead) {
    var rnLoc = String(params.location || ''), rnOwner = reconOwnerOf_(rnLoc);
    // b629: whoever does the Cash or Digital part may flag it (only the flag), so it reaches the person in charge.
    var rnPart = params.flag !== undefined && params.text === undefined && !params.before && ['cash', 'digital'].some(function (pt) { var o = reconOwnerOf_(rnLoc, pt); return !!(o && _meEmail && o.email === _meEmail); });
    if (!rnPart && !(rnOwner && _meEmail && rnOwner.email === _meEmail)) throw new Error('Only the person in charge of reconciling here can finish it.');
  }
  /* Set Opening Stock (b376): a region of their own, one of their events, or
     a Season Lead's own season. Never the whole tour or Global Level. */
  if (action === 'openStock') {
    var osp = String(params.place || '');
    var osOk = regionById_(osp) ? whoHasRegion_(who, osp)
      : eventById_(osp) ? whoHasRegion_(who, (eventById_(osp) || {}).regionId)
      : (who.seasonLead && osp && osp === String(who.seasonId || ''));
    if (!osOk) throw new Error('You can set the opening stock only for your own places.');
  }
  if (action === 'qrOrder' && !whoHasRegion_(who, params.scope)) {
    throw new Error('You can change the order of the codes only on your own region\'s pages.');
  }

  // Confine writes to the places this link covers.
  var allowed = {};
  if (who.role === 'seller') (who.eventIds || [who.eventId]).forEach(function (id) { if (id) allowed[id] = 1; });
  else whoLocs_(who).forEach(function (l) { allowed[l] = 1; });

  if (LEAD_CASH[action]) assertCashAllowed_(who, action, params, allowed);

  if (action === 'createRegion') {
    params.season = who.seasonId;               // never another season's
    params.seasonId = who.seasonId;
  }

  var ssConf = action === 'saleShipSet' && saleShipConfOnly_(params);   // b642: the devotee in charge of delivery confirmation
  ['location', 'from', 'to', 'fromLoc'].forEach(function (f) {
    var v = params[f];
    if (v && !allowed[String(v)] && !ssConf) {
      throw new Error('This link does not cover ' + locLabel_(String(v)) + '.');
    }
  });
  // Closing (and its saved progress): only this link's own region or its events.
  if ((action === 'closeLocation' || action === 'saveCloseDraft') &&
      (params.kind === 'region' ? !whoHasRegion_(who, params.id) : !allowed[String(params.id)])) {
    throw new Error('This link can only close places in its own region.');
  }
  if (action === 'createEvent' && who.role === 'coordinator') {
    // Never another region's; a Season Lead names one of its own.
    if (!whoHasRegion_(who, params.regionId)) params.regionId = who.regionId;
  }
  /* A regional link may bring books in from outside, into its own region only.
     Sending its stock to another region is the owner's call. */
  /* b470: a Regional Inventory Lead also ships between the regions of its own season. */
  var farGo = action === 'sendShipment' && farSends_(who) && whoHasRegion_(who, params.fromRegion);   // b683
  if (farGo && !whoHasRegion_(who, params.toRegion)) farDestOk_(params.toRegion, params.toLoc);
  else if (farGo && params.toLoc && !allowed[String(params.toLoc)]) throw new Error('This link does not cover ' + locLabel_(String(params.toLoc)) + '.');
  if (action === 'sendShipment' && !farGo &&
      ((String(params.fromRegion) !== OUTSIDE_ORIGIN && !(who.invLead && whoHasRegion_(who, params.fromRegion)) &&
        !(params.fromAdd && params.local && String(params.fromRegion) === String(params.toRegion))) || !whoHasRegion_(who, params.toRegion) ||
       (params.toLoc && !allowed[String(params.toLoc)]))) {
    throw new Error('This link can only bring books into its own region.');
  }
  /* Receiving: only a batch heading for this link's region, onto one of its own shelves. */
  if (action === 'receiveShipment') {
    var sh = shipmentById_(String(params.shipId || ''));
    if (!sh || !whoHasRegion_(who, sh.toRegion) ||
        (params.toLoc && !allowed[String(params.toLoc)])) {
      throw new Error('This link can only receive books arriving in its own region.');
    }
  }
  /* Every leg of a transfer must start and end inside the link's region. */
  if (action === 'transferMulti') {
    (params.moves || []).forEach(function (m) {
      [m.from, m.to].forEach(function (l, i) {
        if (i === 1 && l && !allowed[String(l)] && farSends_(who)) { farDestOk_(regionOfAnyLoc_(l), l); return; }   // b683
        if (l && !allowed[String(l)]) throw new Error('This link does not cover ' + locLabel_(String(l)) + '.');
      });
    });
  }
  /* A sub-warehouse (devotee storage) may be added or edited in its own region only. */
  if (action === 'saveHolder') {
    var hOk = whoHasRegion_(who, params.regionId);
    if (hOk && params.holderId) {
      hOk = holdersOfRegion_(String(params.regionId)).some(function (h) { return h.holderId === String(params.holderId); });
    }
    if (!hOk) throw new Error('This link can only change storage in its own region.');
  }
  if (action === 'regionAddBooks' && !whoHasRegion_(who, params.regionId)) {
    throw new Error('This link can only change its own region.');
  }
  if (action === 'orgSave') {
    // They may keep their own page's contacts, not another level's.
    var sc = String(params.scope || '');
    // A seller link may cover several events, so check the whole set.
    var mayEdit = (who.role === 'seller')
      ? ((who.eventIds || [who.eventId]).indexOf(sc) >= 0)
      : (whoHasRegion_(who, sc) || allowed[sc]);
    if (!mayEdit) throw new Error('This link can only change its own contacts.');
  }
  // b576: with no shelf named, the copy would come off the region's warehouse: only for those who hold it.
  if ((action === 'markDelivered' || action === 'markDeliveredBundle') && params.fromStock !== false && !params.fromLoc) {
    var dFor = objectsOf_('_sales').filter(function (r) { return params.bundle ? String(r.bundle || '') === String(params.bundle) : String(r.saleId) === String(params.saleId); })[0];
    var dWh = dFor ? homeWarehouse_(String(dFor.location)) : '';
    if (dWh && !allowed[dWh]) throw new Error('This link does not cover ' + locLabel_(dWh) + '.');
  }
  // A multi-book transaction's notes (b322) or delivery (b576): only one of this link's own.
  if ((action === 'editSaleNotes' || action === 'markDeliveredBundle') && params.bundle) {
    objectsOf_('_sales').forEach(function (r) {
      if (String(r.bundle) === String(params.bundle) && !allowed[String(r.location)]) {
        throw new Error('That sale belongs to another location.');
      }
    });
  }
  // Editing or deleting someone else's sale is out of scope too.
  if (params.saleId) {
    var target = null;
    objectsOf_('_sales').forEach(function (r) {
      if (String(r.saleId) === String(params.saleId)) target = r;
    });
    if (target && !allowed[String(target.location)]) {
      throw new Error('That sale belongs to another location.');
    }
  }
}

/** Create or rotate the share key for an event or a region. */
/* A link code the app chose itself, accepted only if it is the right shape.

   The app now picks the code (from the browser's secure random source) so the
   link can be shown the moment it is asked for, and saved behind the scenes.
   Anything malformed is ignored and a fresh one issued here instead. */
function suppliedKey_(v, prefix) {
  var k = String(v || '');
  var re = new RegExp('^' + prefix + '[a-z0-9]{10,24}$');
  return re.test(k) ? k : '';
}

/* ---- Costs: money spent to make the sales ----

   A card-machine fee, a bank charge — recorded against the place it belongs to
   so the totals can show what was actually kept. Kept out of the cash box on
   purpose: a card fee is taken by the processor, not from the till. */
/* The kinds of cost (b238: also the kinds of expense, since the two are one in
   practice — Record Costs and Expenses merged). Other stays last. */
var COST_CATEGORIES = ['Card machine fee', 'Bank fee', 'Travel', 'Food', 'Printing and shipping', 'Venue',
                       'Supplies', 'Other'];
function doSaveCost(p) {
  var amt = Number(p.amt);
  if (!(amt > 0)) throw new Error('Give the cost an amount.');
  var cur = String(p.cur || '').trim().toUpperCase();
  if (!cur) throw new Error('Pick a currency.');
  var loc = String(p.location || '');
  if (!loc) throw new Error('Pick where the cost belongs.');
  var cat = COST_CATEGORIES.indexOf(String(p.category)) >= 0 ? String(p.category) : 'Other';
  var id = String(p.id || '').replace(/[^A-Za-z0-9_\-]/g, '').slice(0, 40);
  // A cost may belong to a consignment group rather than to us.
  var pid = String(p.partnerId || '');
  if (pid && !partnerById_(pid)) throw new Error('That consignment group is no longer listed.');
  var obj = { id: id, ts: p.ts ? new Date(p.ts) : new Date(), location: loc, category: cat,
              payType: String(p.payType || ''), cur: cur, amt: amt,
              note: String(p.note || '').trim().slice(0, 200), partnerId: pid };
  // Created on first use, so recording a cost works even before initialize is run.
  dbCreate_('_costs', ['id','ts','location','category','payType','cur','amt','note','partnerId']);
  sheetMemoClear_();
  dbAddCols_('_costs', ['id','ts','location','category','payType','cur','amt','note','partnerId']);
  var at = id ? objectsOf_('_costs').findIndex(function (x) { return String(x.id) === id; }) : -1;
  if (at >= 0) {
    dbUpdate_('_costs', firstOnly_({ id: id }), obj);    // an edit
  } else {
    if (!obj.id) obj.id = 'C' + Utilities.getUuid().slice(0, 8);
    dbAddCols_('_costs', ['by', 'byId']);
    obj.by = String(_cashBy || ''); obj.byId = String(_meEmail || '').toLowerCase();   // who recorded it (b570); an edit keeps it
    dbInsert_('_costs', obj);                           // new (or a resend of a new one)
  }
  markDirtyRegions_([regionOfLoc_(loc)]);
  return obj.id;
}
function doDeleteCost(p) {
  var id = String(p.id || '');
  if (!dbHas_('_costs')) return;                        // nothing recorded yet
  var loc = '';
  objectsOf_('_costs').forEach(function (x) { if (String(x.id) === id) loc = String(x.location); });
  dbDelete_('_costs', { id: id });
  if (loc) markDirtyRegions_([regionOfLoc_(loc)]);
}

/* ---- Change: money borrowed to give to buyers ----

   It comes from somewhere — a coordinator, an event's takings, or a person who
   simply handed it over — and it goes back there. It travels with the cash it
   sits among, so it is tracked as its own thing: where it came from, where it
   is now, and whether it has gone home. */
/* Created on first use, so change works before initialize has been re-run. */
function changeRows_() {
  dbCreate_('_change', ['id','ts','amt','cur','source','sourceName','loc','returnedAt','by']);
  return objectsOf_('_change');
}

function doChangeWithdraw(p) {
  var amt = Number(p.amt);
  if (!(amt > 0)) throw new Error('Give the change an amount.');
  var cur = String(p.cur || '').trim().toUpperCase();
  if (!cur) throw new Error('Pick a currency.');
  var loc = String(p.loc || '');
  if (!loc) throw new Error('Say where the change will be kept.');
  var source = String(p.source || '');
  var sourceName = String(p.sourceName || '').trim().slice(0, 60);
  if (source === 'OTHER' && !sourceName) throw new Error('Say who the change came from.');
  if (!source) throw new Error('Say where the change came from.');

  var c = changeRows_();
  var id = String(p.id || '').replace(/[^A-Za-z0-9_\-]/g, '').slice(0, 40) || ('CH' + Utilities.getUuid().slice(0, 8));
  if (isDeleted_(id)) return id;                                                        // deleted on purpose
  for (var i = 0; i < c.length; i++) if (String(c[i].id) === id) return id;             // a resend
  dbInsert_('_change', { id: id, ts: p.ts ? new Date(p.ts) : new Date(), amt: amt, cur: cur,
                source: source, sourceName: sourceName, loc: loc, returnedAt: '', by: _cashBy });

  // The cash itself: out of the source (if the source is an account we keep), into the place.
  if (source === 'OTHER') {
    cashAppend_({ id: p.cashId, kind: 'ADJUST', toAcct: loc, cur: cur, amt: amt, purpose: 'FLOAT',
                  changeRef: id, note: 'Change from ' + sourceName });
  } else {
    cashAppend_({ id: p.cashId, kind: 'MOVE', fromAcct: source, toAcct: loc, cur: cur, amt: amt,
                  purpose: 'FLOAT', changeRef: id, note: 'Change withdrawn' });
  }
  markDirty_(loc);
  return id;
}

/** Give the change back to where it came from. */
function doChangeReturn(p) {
  var id = String(p.id || '');
  var hit = null;
  changeRows_().forEach(function (r) { if (String(r.id) === id) hit = r; });
  if (!hit) throw new Error('That change record is no longer listed.');
  if (String(hit.returnedAt || '')) return id;                 // already back — a resend
  var loc = String(hit.loc), source = String(hit.source);
  var amt = Number(hit.amt) || 0, cur = String(hit.cur);
  if (source === 'OTHER') {
    cashAppend_({ id: p.cashId, kind: 'ADJUST', toAcct: loc, cur: cur, amt: -amt, purpose: 'FLOAT_BACK',
                  changeRef: id, note: 'Change returned to ' + String(hit.sourceName || 'whoever lent it') });
  } else {
    cashAppend_({ id: p.cashId, kind: 'MOVE', fromAcct: loc, toAcct: source, cur: cur, amt: amt,
                  purpose: 'FLOAT_BACK', changeRef: id, note: 'Change returned' });
  }
  dbUpdate_('_change', { id: id }, { returnedAt: new Date() });
  markDirty_(loc);
  return id;
}

/* Remove a change entry outright, moving no money.

   For an entry that should never have been there — including one left behind
   from before movements and change records were linked, which showed in
   Withdrawn Change with no movement anywhere to match it. */
function doChangeDelete(p) {
  var id = String(p.id || '');
  if (!id) return '';
  changeRows_();
  dbDelete_('_change', { id: id });
  tombstone_(id);
  // Any movements that only existed to carry this change go with it.
  dbAddCols_('_cash', CASH_HEADERS);
  dbDelete_('_cash', function (r) { return String(r.changeRef || '') === id; });
  markDirtyAll_();
  return id;
}

/** The change traveled with the money. If it reached its source, it is home. */
function doChangeMove(p) {
  var ids = p.ids || [];
  if (!ids.length) return '';
  var to = String(p.toLoc || '');
  changeRows_();
  dbUpdate_('_change', function (r) {
    return ids.indexOf(String(r.id)) >= 0 && !String(r.returnedAt || '');
  }, function (r) {
    var set = { loc: to };
    if (to && to === String(r.source)) set.returnedAt = new Date();   // back where it came from
    return set;
  });
  return '';
}

/* Rewrite a piece of the app's wording, or put it back.

   Keyed by the original words, so a label that is never rewritten costs
   nothing and the app falls back to what it always said. */
/* ---- Wording built into the app (b201) ----

   Every rewording saved with the pencil up to b201 is now the app's own text,
   so the saved copies are retired: the code is the reference, and the old
   words are not remembered. Removed once, under the lock, on the first save
   after this is deployed — only where the saved text is still exactly what
   was built in, so anything reworded since is kept. */
var BUILT_IN_LABELS_ = {
  "(tap a type for the regional split)": "drop-down = regional totals",
  "(tap for the per-title breakdown)": "drop down = sales per title",
  "What each region has brought in: its own takings, less its costs. Consignment money is held for the groups and is shown in Consignment.": "*consignment sales and costs have been automatically subtracted",
  "(what each region has taken)": "net collections* for each region",
  "(where every title sits across the tour)": "total available stock + locations by region",
  "Click region to move cash": "to transfer cash, click regional name",
  "Who to contact about what in book distribution. Tap a number to message on WhatsApp.": "Useful Contacts for Books Sales",
  "Every spreadsheet the app keeps, and where it is filed. Tap a name to open it. Any folder can be pointed elsewhere; its spreadsheets move there on the next sync.": "These sheets are our database. Please view and use with caution.",
  "Card-machine fees and other costs of selling. They show beneath the payment totals, taken off to give the net. They do not touch the cash box.": "costs deducted from book sales are logged here",
  "This applies to one region at a time.": "click a region to transfer stock",
  "Put whatever is active at the top and anything finished at the bottom. This is the order they appear in everywhere.": "organize regions as needed for efficiency",
  "Panel: Total Sales by Title › sold / pre-ordered": "sold / pre-ordered / gifted",
  "Panel: Total Collections by Payment › (tap a type for the regional split)": "drop-down = regional totals",
  "Panel: Collections by Region › (what each region has taken)": "net sales* for each region",
  "Panel: Collections by Region › What each region has brought in: its own takings, less its costs. Consignment money is held for the groups and is shown in Consignment.": "*net sales = gross sales - (consignment + costs)",
  "Panel: Sales by Region › (tap for the per-title breakdown)": "drop down = sales by title",
  "Panel: Warehouse Overview › (where every title sits across the tour)": "inventory and inventory locations",
  "Panel: App Admin › (setup, stock movements and money handling)": "various settings for adminstering sales",
  "Panel: Total Sales by Title › Total Sales by Title": "Distribution by Title",
  "Dialog › Copy this and paste it into WhatsApp, or send it straight there.": "data reports designed for sending via text",
  "Panel: Distribution by Title › sold / pre-ordered": "sold / pre-ordered / gifted",
  "Panel: Sales by Title › sold / pre-ordered": "sold / pre-ordered / gifted",
  "Panel: Sales by Title › Sales by Title": "Distribution by Title",
  "Panel: Totals by Payment Type › (tap a type to see it event by event)": "drop down = totals by event",
  "Panel: Active Sales Log › Active Sales Log": "Sales Log",
  "Dialog › Card-machine fees and other costs of selling. They show beneath the payment totals, taken off to give the net. They do not touch the cash box.": "Enter any costs associated with book distribution here.",
  "Dialog › This place has its own list. Clear it to follow the tour again.": "select the forms of payment accepted in this region",
  "Dialog › Anything you add here can be used straight away. It stays on this region unless you add it elsewhere too.": "Payment types added here apply to this region only.",
  "Dialog › Send a link and that person can record sales straight away — no login. Anyone holding a link has that access, so reset it if a phone goes missing.": "Generate seller links with limited permissions. \nTurn off links when event or region is permanently closed.",
  "Dialog › Put whatever is active at the top and anything finished at the bottom. This is the order they appear in everywhere.": "Shift the order of events for efficiency of access.",
  "Dialog › Choose what to include.": "select reports you'd like to send",
  "Dialog › One link for everyone selling here. The link itself never changes, so nobody has to be sent a new one.": "generate a link for devotees selling books at events. when the event changes, you can change the event here. devotee sellers keep the same link throughout the ENTIRE regional event.",
  "Dialog › Whole region": "Region Link",
  "Dialog › Sellers": "Seller Link",
  "Dialog › Fill in every title you are carrying, then send the whole load at once. Transfers add to what is already there.": "Count all books brought to the event (twice or three times). Enter the numbers here to populate the event inventory.",
  "Dialog › How are they travelling?": "Journey To Be Taken",
  "Dialog › To which region": "To",
  "Dialog › Which books": "Select Books",
  "Dialog › For books that outlive a tour — what is left here at the end becomes the opening stock of the next one. Nothing travels; the books stay put and simply belong to the other season from now on.": "if books are being transferred outside the current season, enter the numbers here",
  "Dialog › Every time stock is added to a location, or moved between the warehouse and an event, it shows here.": "All stock movements are listed here. \nClick ↺ to reverse a stock movement.",
  "Dialog › Use": "To add stock to existing inventory, enter number next to the \"+\" sign. To subtract stock click the \"+\" sign (it will become a \"-\" sign) and then enter the number to be subtracted. To manually change the stock number, enter number in the \"updated\" column.",
  "Dialog › Following the tour at the moment. Change anything here and this place keeps its own list.": "Please select the payment types accepted in this region.",
  "Dialog › Books kept at devotees' homes. They count as their region's stock, and can be sold from directly or moved with the ordinary transfer.": "This is to help us understand where our books are held at a regional level.",
  "Dialog › Books belonging to a local group, sold from our table. Their sales and their money stay out of every tour total, and each group gets its own spreadsheet.": "Consignment books are those we sell on behalf of another party.\nPlease enter information about these books here.",
  "Dialog › Drag a row by its handle, or use the arrows. This is the order titles appear on every shelf and in every list, everywhere on the tour.": "Change book order for use efficiency.",
  "Dialog › A region has its own warehouse, its own currencies and its own prices.": "A region is the umbrella that contains all events in one locality.",
  "Dialog › Currencies": "Enter all accepted currencies by their official abbreviation.",
  "Dialog › fill all": "select relevant offerings",
  "Dialog › (comma separated — USD is always included)": "(Separate currencies with a comma.)",
  "Dialog › Untick a title this region won't offer and it stays out of the sale screens. Use the \"fill all\" row to price a whole category at once. Set a price in the": "1. Select books that will be available for sale in the region.\n2. When entering currency, fill in the price by local currency first. The price in other currencies will automatically populate. \n3. Set price in other currencies to a whole number (round down).",
  "Dialog › The 36 books still on its shelves": "Move Remaining Stock",
  "Dialog › to existing inventory, enter the amount to be added in the field next to the “+” sign.": ", enter the amount to be added in the field next to the “+” sign.",
  "Dialog › click the “+” sign (it will become a “−” sign) and then enter the number to be subtracted.": ", click the “+” sign, and then enter the number to be subtracted.",
  "Dialog › Recorded here — £23.46": "Entry Log",
  "Dialog › Who to contact about what in book distribution. Tap a number to message on WhatsApp.": "Contacts for issues and questions.",
  "Dialog › This applies to one region at a time.": "Click region name to make changes.",
  "Dialog › Click region to move cash": "Click region to transfer cash.",
  "Dialog › Everywhere on the tour": "Books Currently Between Locations",
  "Dialog › Nothing is on the road.": "Nothing at this time.",
  "Dialog › No devotee storage set up anywhere yet.": "No books are being stored with local devotees.",
  "Dialog › To add someone, open their region.": "To add a devotee storing books, navigate to their region.",
  "Dialog › Their card takings, sent back the same way they came in. Recording it here settles what we owe — our own money was never mixed with it.": "Click \"record delivery\" if:\n1. We used their credit card machine, and they already have the payout.\n2. We were cashed out for credit card charges and we gave them money for this cashout.",
  "Dialog › To add a group, open their region.": "To add consignment books, open the region where books will be sold.",
  "Dialog › Their cash takings, sent back the same way they came in. Recording it here settles what we owe — our own money was never mixed with it.": "Click \"record delivery\" when we have given consignees what we collected for their book sales.",
  "Dialog › Untick a title to keep it off this event's shelf. It can still be pre-ordered — use “Pre-order another title” beneath the shelf.": "Deselect a title to hide it from the sales inventory.",
  "Dialog › Add a group": "Add a consignee",
  "Panel: App Admin › 👁 Titles offered here (5 hidden)": "Hide Unused Titles",
  "Panel: App Admin › 🏠 Devotees storing books": "Devotee Book Storage",
  "Panel: App Admin › 💳 Payments taken here": "💳 Edit Payment Types",
  "Panel: App Admin › 🧾 Costs": "🧾 Record Costs",
  "Panel: App Admin › 📁 Spreadsheet folders": "📁 Spreadsheet Links",
  "Panel: App Admin › 👥 Org chart": "👥 App and Sales Support",
  "Panel: App Admin › 💵 Cash": "💵 Cash Tracker",
  "Dialog › Search for the region or event where you’d like to add inventory. If you do not see your region or event, please add it first.": "Enter the **region** or **event** where you’d like to add inventory.",
  "Panel: Event Inventory 📱 Digital Payment QRs 📋 › ＋ Pre-order another title (4 not offered here)": "+ Pre-Orders (Unlisted Titles)",
  "Panel: App Admin › 👁 Titles offered here (4 hidden)": "Hide Titles",
  "Panel: Event Inventory 📱 Digital Payment QRs 📋 › ＋ Multiple Books — one transaction": "+ Multiple Book Sale",
  "Dialog › Every spreadsheet the app keeps, and where it is filed. Tap a name to open it. Any folder can be pointed elsewhere; its spreadsheets move there on the next sync.": "Data from the sales tracker in spreadsheet form.",
  "Dialog › Top folder": "Top-Level Folder",
  "Dialog › A completely fresh start — no regions, events, stock, sales or money. Only the book titles carry over, since those belong to no single tour.": "Seasons are a period of time that serve as an umbrella for Gurudeva's travels to several regions in one area of the world.\nFor example, Book Tour is a season where Srila Gurudeva travels to several cities in India.",
  "Dialog › Moving it also moves the copy — it goes back on the old shelf and comes off the new one.": "\u0000hide",
  "Dialog › Checking for the latest…": "\u0000hide",
  "Dialog › Courier · 45678 · Outside the tour → Test Region. Enter how many of each actually arrived. Anything less than the full amount stays recorded as still travelling, so a batch that came in pieces stays honest.": "Enter how many books arrived.\nAnything left will still be coded as \"in transit.\"",
  "Dialog › Add a new one by clicking here.": "\u0000hide",
  "Dialog › Relates to payment type (optional)": "Payment Type (Optional)",
  "Dialog › Recorded here": "Cost Log",
  "Dialog › Set how many of each book are being bought (from stock) and how many pre-ordered. You can do both in one sale. The total fills in as you go.": "For one person buying multiple books in one transaction.",
  "Dialog › Everything done in Test Region except sales, which keep their own log — newest first. Delete undoes that change; entries that cannot safely be undone have no Delete.": "All activity from the app is logged here.\nDelete with care.",
  "Dialog › Outside the tour → Test Region · 12 books still coming": "\u0000hide",
  "Dialog › Change this if the books will meet the tour somewhere else.": "\u0000hide",
  "Dialog › India → Test Region · 7 books still coming": "\u0000hide",
  "Dialog › With Hari Haribol · India → Test Region. Set what is actually in the batch. The difference goes back to the sending region, so nothing disappears from the count.": "\u0000hide",
  "Panel: Books in Transit › Edit details": "Edit Details",
  "Panel: Books in Transit › # still coming": "# in transit",
  "Panel: Books in Transit › Correct contents": "Correct Contents",
  "Dialog: Correct what is traveling › With Hari Haribol · India → Test Region. Set what is actually in the batch. The difference goes back to the sending region, so nothing disappears from the count.": "\u0000hide",
  "Dialog: Correct what is traveling › Correct what is traveling": "Correct Contents",
  "Dialog: Partial Delivery Arrived › Courier · # · Outside the tour → Test Region. Enter how many of each actually arrived. Anything less than the full amount stays recorded as still traveling, so a batch that came in pieces stays honest.": "If only part of the delivery arrived, please enter that amount here.",
  "Panel: App Admin › 🔗 Share Links": "🔗 Sales Links",
  "Panel: App Admin › 💵 Cash Tracker": "💵 Track Cash",
  "Dialog: Record sale › Change we owe them": "CHANGE **WE** OWE",
  "Dialog: Record sale › (optional — if you couldn't break their note)": "(optional)",
  "Dialog: Record sale › Date & time (optional — defaults to now)": "Date & Time",
  "Dialog: Record sale › Still owed": "What They Still Owe"
};
function retireBuiltInLabels_() {
  if (String(getMeta_('labelsBuiltIn', '')) === 'b201') return;
  if (!dbHas_('_labels')) return;
  // (A small table; with nothing of these in it, nothing is written at all.)
  var gone = dbDelete_('_labels', function (r) {
    var k = String(r.key);
    return Object.prototype.hasOwnProperty.call(BUILT_IN_LABELS_, k) && String(r.text) === BUILT_IN_LABELS_[k];
  });
  if (gone) { setMeta_('labelsBuiltIn', 'b201'); cacheClear_(); }
}

function doSaveLabel(p) {
  var key = String(p.key || '').slice(0, 300);
  if (!key) throw new Error('Nothing to rewrite.');
  var text = String(p.text == null ? '' : p.text).slice(0, 600);
  dbCreate_('_labels', ['key', 'text']);
  sheetMemoClear_();
  var rows = objectsOf_('_labels');
  var at = -1;
  rows.forEach(function (x, i) { if (String(x.key) === key) at = i; });
  if (!text) {                       // emptied: back to the original wording
    if (at >= 0) rows.splice(at, 1);
  } else if (at >= 0) {
    rows[at].text = text;
  } else {
    rows.push({ key: key, text: text });
  }
  dbSave_('_labels', rows);
  return text;
}

/* The dollars actually received for a sale paid digitally.

   The sale still counts in the currency it was made in — nothing about the
   local totals changes. Only the USD column uses this figure in place of a
   converted estimate, so the tour's dollar figure is what the bank shows. */
/** The dollars received as typed: empty means "use the estimate". */
function usdActualIn_(v) {
  return (v === '' || v === null || v === undefined) ? '' : Math.round((Number(v) || 0) * 100) / 100;
}
/* One figure for a whole transaction, shared out over its books in proportion
   to what each was estimated at, so the parts always add up to it. */
function splitUsdActual_(total, perItemLegs) {
  if (total === '') return perItemLegs.map(function () { return ''; });
  var est = perItemLegs.map(function (L) { var t = 0; (L || []).forEach(function (l) { if (l.type !== 'Gift') t += toUSD_(l.amt, l.cur); }); return t; });
  var sum = est.reduce(function (a, b) { return a + b; }, 0);
  var out = [], running = 0;
  for (var i = 1; i < est.length; i++) {
    var share = Math.round((sum ? total * est[i] / sum : total / est.length) * 100) / 100;
    out[i] = share; running += share;
  }
  out[0] = Math.round((total - running) * 100) / 100;
  return out;
}

function doSetUsdActual(p) {
  var saleId = String(p.saleId || '');
  var v = (p.usd === '' || p.usd === null || p.usd === undefined) ? '' : (Number(p.usd) || 0);
  dbAddCols_('_sales', SALES_HEADERS);
  if (!dbUpdate_('_sales', { saleId: saleId }, { usdActual: v })) throw new Error('That sale is no longer in the log.');
  markDirtyAll_();
  return v;
}

function doSetKey(p) {
  var kind = String(p.kind || '');
  var id = String(p.id || '');
  var key = String(p.clear) === 'true' ? ''
    : (suppliedKey_(p.key, 'k') || ('k' + Utilities.getUuid().replace(/-/g, '').slice(0, 10)));
  // Seasons too (b304, Change Location Order).
  var sheetName = kind === 'event' ? '_events' : kind === 'season' ? '_seasons' : '_regions';
  var idCol = kind === 'event' ? 'eventId' : kind === 'season' ? 'seasonId' : 'regionId';
  if (dbCols_(sheetName).indexOf('key') < 0) throw new Error('This sheet has not been upgraded yet — run initialize.');
  var match = {}; match[idCol] = id;
  if (!dbUpdate_(sheetName, match, { key: key })) throw new Error('That no longer exists.');
  /* A link changes no figures, so there is nothing to redraw. This used to flag
     every spreadsheet on the tour, which is why issuing one took seconds. */
  cacheClear_();
  return key;
}

/* ---- Regions: the middle tier between the season and its events ---- */
/* ---- Seasons ---------------------------------------------------------------

   A season is one tour: Europe 2026, Europe 2027. Everything else already hangs
   off a region — sales, cash, stock, events, devotees, shipments all live at
   locations, and every location belongs to a region — so scoping the REGIONS to
   a season scopes the whole app with it. That is why this is a small change
   rather than a rewrite. */
var REGION_HEADERS = ['regionId','name','whLoc','sort','createdAt','currencies','books',
                      'key','closedAt','seasonId','payTypes','bankName','bookOrder',
                      'sellerKey','sellerScope','hidden'];

/* Append a region by column name, adding any column the sheet is missing.

   Rows were written by position, so a region created before this ran ended up
   without a season and belonged to none — the same silent drop that lost the
   change-owed figure. Writing by name closes it for good. */
function appendRegion_(row) {
  dbAddCols_('_regions', REGION_HEADERS);
  dbInsert_('_regions', row);
}

/* Seasons as every list shows them (b295, Gita: closed ones last, A to Z,
   as regions and events already are). */
function seasonsOrdered_() { return closedLast_(seasonsAll_()); }
function seasonsAll_() {
  /* Create the sheet if it isn't there. Without this, every request on a tour
     that hasn't been re-initialized failed at the first mention of a season —
     and a failure this early comes back as a page, not a message, which is why
     it read as "the server sent something unreadable". */
  if (!dbHas_('_seasons')) {
    dbCreate_('_seasons', ['seasonId','name','sort','createdAt','closedAt']);
    hideDataSheets_();
  }
  var rows = objectsOf_('_seasons').filter(function (x) { return x && x.seasonId; });
  if (!rows.length) {
    // First run, or an existing tour that predates seasons: adopt what is here.
    var id = 'sn_' + Utilities.getUuid().slice(0, 6);
    dbInsert_('_seasons', { seasonId: id, name: getSeasonName_(), sort: 0, createdAt: new Date(), closedAt: '' });
    /* Adopt everything that existed before seasons did. Done once, here, so no
       row is left unattached — an unattached region would otherwise appear in
       every season at once. */
    /* Adopt anything not attached to a season that exists — both regions from
       before seasons were introduced, and any left dangling if this sheet was
       ever lost. An unattached region belongs to no season and would simply
       disappear from the app, so this is the safety net for that. */
    dbUpdate_('_regions', function (r) { return String(r.seasonId || '') !== id; }, { seasonId: id });
    setMeta_('activeSeason', id);
    rows = objectsOf_('_seasons').filter(function (x) { return x && x.seasonId; });
  }
  return rows.map(function (x, i) {
    return { seasonId: String(x.seasonId), name: String(x.name || ''),
             sort: Number(x.sort) || 0, closedAt: x.closedAt || '', _i: i,
             // The exchange rates on the day it closed; its dollar figures stay at these.
             frozenRates: String(x.frozenRates || '') };
  }).sort(function (a, b) { return (a.sort - b.sort) || (a._i - b._i); });
}

/** Which season the app is currently showing. */
/* A share link is pinned to the season its own region belongs to.

   The active season is a single setting for the whole tour, so when the owner
   switched, every link followed — and a rep opened their page to find no
   region, no stock and no prices, because their region lived in the season that
   had just been left behind. A link should never move because someone else
   navigated. */
var _seasonOverride = '';
function setSeasonContext_(id) { _seasonOverride = String(id || ''); }

function activeSeasonId_() {
  if (_seasonOverride) return _seasonOverride;
  var want = String(getMeta_('activeSeason', ''));
  var all = seasonsAll_();
  for (var i = 0; i < all.length; i++) if (all[i].seasonId === want) return want;
  return all.length ? all[0].seasonId : '';
}
function seasonById_(id) {
  var all = seasonsAll_();
  for (var i = 0; i < all.length; i++) if (all[i].seasonId === String(id)) return all[i];
  return null;
}

function doSetSeason(p) {
  var id = String(p.seasonId || '');
  if (!seasonById_(id)) throw new Error('That season is no longer listed.');
  setMeta_('activeSeason', id);
  cacheClear_();
}

function doSaveSeason(p) {
  var name = String(p.name || '').trim();
  if (!name) throw new Error('Give the season a name.');
  var id = String(p.seasonId || '');
  if (id) {
    dbUpdate_('_seasons', { seasonId: id }, { name: name });
    cacheClear_(); markDirtyAll_();
    return id;
  }
  id = 'sn_' + Utilities.getUuid().slice(0, 6);
  dbInsert_('_seasons', { seasonId: id, name: name, sort: seasonsAll_().length, createdAt: new Date(), closedAt: '' });

  /* A new season is a genuinely blank slate: no regions, no events, no stock,
     no money, no prices carried over. Only the book catalog is shared, since
     the titles themselves don't belong to any one tour. Everything else is
     built fresh, which is the point of starting a season. */

  setMeta_('activeSeason', id);
  cacheClear_(); markDirtyAll_();
  return id;
}

function doDeleteSeason(p) {
  var id = String(p.seasonId || '');
  var all = seasonsAll_();
  if (all.length <= 1) throw new Error('This is the only season — there must always be one.');
  if (String(p.confirmName || '').trim() !== (seasonById_(id) || {}).name) {
    throw new Error('Type the season name exactly to confirm.');
  }
  // Every region at once, with everything that belongs to them.
  purgeRegions_(regionsOrdered_(id).map(function (r) { return r.regionId; }));
  dbDelete_('_seasons', { seasonId: id });
  setMeta_('seasonSheetId:' + id, '');
  setMeta_('activeSeason', seasonsAll_()[0].seasonId);
  cacheClear_(); markDirtyAll_();
}

function regionsOrdered_(seasonId) {
  var want = String(seasonId || activeSeasonId_());
  var list = objectsOf_('_regions').filter(function (r) {
    return String(r.seasonId || '') === want;
  }).map(function (r, i) {
    return { regionId: String(r.regionId), name: String(r.name),
             whLoc: String(r.whLoc || ''), sort: Number(r.sort) || 0,
             currencies: parseCurList_(r.currencies),
             books: parseBookList_(r.books), closedAt: r.closedAt || '',
             payTypes: String(r.payTypes || ''),
             bookOrder: String(r.bookOrder || ''), hidden: String(r.hidden || ''), _i: i };
  }).sort(function (a, b) { return (a.sort - b.sort) || (a._i - b._i); });
  // Closed regions below the open ones, A to Z (b228).
  return closedLast_(list)
    // Keep payTypes here too, or the region's own list never reaches the app.
    .map(function (r) { return { regionId: r.regionId, name: r.name, whLoc: r.whLoc,
                                 sort: r.sort, currencies: r.currencies, books: r.books,
                                 closedAt: r.closedAt, payTypes: r.payTypes || '',
                                 bookOrder: r.bookOrder || '', hidden: String(r.hidden || '') }; });
}
/* A region's currencies are stored as a simple comma list ("PLN,EUR,USD").
   USD is always present — it's the common translation currency every region
   reports back in, even once PLN and EUR disappear from the tour. */
/* Which titles a region carries. Empty means "all of them" — so every existing
   region keeps its full catalog without needing to be edited. */
function parseBookList_(raw) {
  var list = String(raw || '').split(',')
    .map(function (b) { return b.trim(); })
    .filter(function (b) { return b && bookById_(b); });
  return list;
}


function parseCurList_(raw) {
  var list = String(raw || '').split(',')
    .map(function (c) { return c.trim().toUpperCase(); })
    .filter(function (c) { return /^[A-Z]{3}$/.test(c); });
  if (list.indexOf('USD') < 0) list.push('USD');
  var seen = {}, out = [];
  list.forEach(function (c) { if (!seen[c]) { seen[c] = 1; out.push(c); } });
  return out;
}
/** Currencies a given region actually deals in. */
function currenciesOf_(regionId) {
  var r = regionById_(regionId);
  return r && r.currencies && r.currencies.length ? r.currencies : ['USD'];
}
/** Every currency anywhere in the season — what FX needs to fetch and what the
    cash ledger will accept. */
function allCurrencies_() {
  var seen = { USD: 1 }, out = ['USD'];
  /* At Global Level every season's money is added up, so every currency in use
     anywhere is needed — for the columns and for the exchange rates. */
  var regs = isHQ_()
    ? objectsOf_('_regions').map(function (r) { return { currencies: parseCurList_(r.currencies) }; })
    : regionsOrdered_();
  regs.forEach(function (r) {
    (r.currencies || []).forEach(function (c) { if (!seen[c]) { seen[c] = 1; out.push(c); } });
  });
  return out;
}

/* ============================ EARTHLY HQ ============================ */
function isHQ_() { return activeSeasonId_() === HQ_ID; }

/* Made the first time anyone opens HQ — never on a spreadsheet that has not
   asked for it. Under the lock, so two devices cannot make two. */
/* b399 (Gita, 13 Dec: "Can we have old history revert to the new words?"):
   once, the old names in past records become the new ones: the Activity Log's
   text, expense descriptions and places, and book-cost notes. Only rows that
   hold an old name are written. Undo journals and wording keys are left as
   they are, and so are the Activity Log's "Changed wording" lines, which quote
   the app's own text. */
function hqWordsNew_(v) {
  return String(v)
    .replace(/(Earthly HQ|Global HQ \(Delhi\)) \(Warehouse(, (Earthly HQ|Global HQ \(Delhi\)|Global Level))?\)/g, HQ_WH_NAME)
    .replace(/(Earthly HQ|Global HQ \(Delhi\))(’s|'s)? [Ww]arehouse/g, HQ_WH_NAME)
    .replace(/Earthly HQ|Global HQ \(Delhi\)/g, HQ_NAME);
}
function hqWordsFix_() {
  if (String(getMeta_('hqWords399', '') || '')) return;
  var old = /Earthly HQ|Global HQ \(Delhi\)/;
  var fix = function (t, cols, skip) {
    if (!dbHas_(t)) return;
    dbUpdate_(t, function (o) { return !(skip && skip(o)) && cols.some(function (c) { return old.test(String(o[c] == null ? '' : o[c])); }); },
      function (o) { var f = {}; cols.forEach(function (c) { var v = String(o[c] == null ? '' : o[c]); if (old.test(v)) f[c] = hqWordsNew_(v); }); return f; });
  };
  fix('_activity', ['text'], function (o) { return /^Changed wording:/.test(String(o.text || '')); });
  fix('_expenses', ['desc', 'placeLabel']);
  fix('_costs', ['note']);
  setMeta_('hqWords399', '1');
  markDirtyAll_(); cacheClear_(); bumpRev_();
}
function ensureHQ_() {
  var hq0 = regionById_(HQ_REGION);
  if (hq0) hqWordsFix_();
  if (hq0) {
    // b394: the old names become Global Level, once (one row written).
    if (HQ_OLD_NAMES_[String(hq0.name || '')]) {
      dbUpdate_('_regions', { regionId: HQ_REGION }, { name: HQ_NAME });
      markDirtyAll_(); cacheClear_(); bumpRev_();
    }
    return;
  }
  var lock = LockService.getScriptLock();
  lock.waitLock(25000);
  try {
    ensureReady();
    sheetMemoClear_();
    if (regionById_(HQ_REGION)) return;
    appendRegion_({ regionId: HQ_REGION, name: HQ_NAME, whLoc: HQ_WH, sort: 0,
                    createdAt: new Date(), currencies: 'INR,USD', books: '', bookOrder: '',
                    key: '', closedAt: '', seasonId: HQ_ID });
    cacheClear_();
    bumpRev_();
  } finally {
    lock.releaseLock();
  }
}

/* Everything, from every season and from HQ itself, for the Summaries Portal.
   Only admins at HQ get this; the Sales Portal uses the ordinary (HQ-scoped)
   state beside it. A closed season carries the rates it was frozen at, so its
   dollar figures add up at HQ exactly as they do in the season itself. */
function everywhere_(sales, inv) {
  return {
    seasons: seasonsOrdered_().map(function (x) {
      var rates = null;
      if (x.closedAt && x.frozenRates) { try { rates = (JSON.parse(x.frozenRates) || {}).RATES || null; } catch (e) {} }
      return { seasonId: x.seasonId, name: x.name, closedAt: x.closedAt ? dateText_(x.closedAt) : '', rates: rates };
    }),
    regions: objectsOf_('_regions').filter(function (r) { return r && r.regionId; }).map(function (r) {
      return { regionId: String(r.regionId), name: String(r.name), whLoc: String(r.whLoc || ''),
               seasonId: String(r.seasonId || ''), currencies: parseCurList_(r.currencies),
               closedAt: r.closedAt ? dateText_(r.closedAt) : '', rates: regionFrozenRates_(r) };
    }),
    events: objectsOf_('_events').filter(function (e) { return e && e.eventId; }).map(function (e) {
      return { eventId: String(e.eventId), name: String(e.name), regionId: String(e.regionId || ''), rates: eventFrozenRates_(e) };
    }),
    holders: objectsOf_('_holders').filter(function (h) { return h && h.holderId && !truthyCell_(h.archived); })
      .map(function (h) { return { holderId: String(h.holderId), regionId: String(h.regionId), name: String(h.name || '') }; }),
    partners: partnersAll_().map(function (pt) { return { partnerId: pt.partnerId, regionId: pt.regionId, name: pt.name }; }),
    shipments: shipmentsAll_(),
    costs: objectsOf_('_costs').filter(function (x) { return x && x.id; }).map(function (x) {
      return { id: String(x.id), location: String(x.location || ''), cur: String(x.cur || ''),
               amt: Number(x.amt) || 0, partnerId: String(x.partnerId || ''), category: String(x.category || '') };
    }),
    sales: sales,
    inventory: inv,
    currencies: allCurrencies_()
  };
}
/* ---- Per-region pricing ----
   `_prices` holds one row per region/book/currency. Falls back to the built-in
   BOOKS figures so a region with no prices set yet still sells at something
   sensible rather than zero. */
var _priceMemo = null;
function priceMap_() {
  if (_priceMemo) return _priceMemo;
  var m = {};
  objectsOf_('_prices').forEach(function (r) {
    var rid = String(r.regionId || ''), bid = String(r.bookId || '');
    var cur = String(r.cur || '').toUpperCase();
    var amt = Number(r.price);
    if (!rid || !bid || !cur || isNaN(amt)) return;
    m[rid + '|' + bid + '|' + cur] = amt;
  });
  _priceMemo = m;
  return m;
}
function priceFor_(regionId, bookId, cur) {
  cur = String(cur || '').toUpperCase();
  var hit = priceMap_()[String(regionId) + '|' + String(bookId) + '|' + cur];
  if (hit !== undefined) return hit;
  var b = bookById_(bookId);
  if (!b) return 0;
  if (cur === 'USD') return Number(b.usd) || 0;
  if (cur === 'PLN') return Number(b.pln) || 0;
  if (cur === 'EUR') return Number(b.eur) || 0;
  return 0;   // a currency this region hasn't priced yet
}
/* An event's own price (b225): rows in `_prices` whose regionId column holds
   the event's id. Set for one title and currency, it beats the region's for
   sales at that event only; anything not set there falls back to the region. */
function priceAtLoc_(loc, bookId, cur) {
  loc = String(loc || '');
  if (eventById_(loc)) {
    var hit = priceMap_()[loc + '|' + String(bookId) + '|' + String(cur || '').toUpperCase()];
    if (hit !== undefined) return hit;
  }
  return priceFor_(regionOfLoc_(loc), bookId, cur);
}
/** The events' own prices, only what is set: {eventId:{bookId:{cur:amt}}}. */
function eventPricesForState_() {
  var evs = {}, out = {}, any = false;
  regionsOrdered_().forEach(function (r) { evs[r.regionId] = 1; });
  objectsOf_('_events').forEach(function (e) { evs['ev:' + e.eventId] = !!evs[String(e.regionId || '')]; });
  objectsOf_('_prices').forEach(function (r) {
    var id = String(r.regionId || ''), amt = Number(r.price);
    if (!evs['ev:' + id] || isNaN(amt)) return;
    var bag = out[id] = out[id] || {};
    (bag[String(r.bookId)] = bag[String(r.bookId)] || {})[String(r.cur).toUpperCase()] = amt;
    any = true;
  });
  return any ? out : null;
}
/** Set or clear an event's own prices. A blank price goes back to the region's. */
function doSetEventPrices(p, who) {
  var eventId = String(p.eventId || '');
  var ev = eventById_(eventId);
  if (!ev) throw new Error('That event is no longer listed.');
  if (who && who.role === 'coordinator' && !whoHasRegion_(who, ev.regionId))
    throw new Error('That event is in another region.');
  var incoming = p.prices || {};
  var rows = objectsOf_('_prices').map(function (r) {
    return { regionId: String(r.regionId), bookId: String(r.bookId), cur: String(r.cur), price: Number(r.price) || 0 };
  });
  Object.keys(incoming).forEach(function (bookId) {
    var row = incoming[bookId] || {};
    Object.keys(row).forEach(function (cur) {
      var v = row[cur], cu = String(cur).toUpperCase();
      rows = rows.filter(function (r) { return !(r.regionId === eventId && r.bookId === String(bookId) && r.cur === cu); });
      if (v === null || v === undefined || String(v).trim() === '') return;     // back to the region's price
      var amt = Number(v);
      if (isNaN(amt) || amt < 0) throw new Error('A price must be a number.');
      rows.push({ regionId: eventId, bookId: String(bookId), cur: cu, price: amt });
    });
  });
  dbSave_('_prices', rows, ['regionId','bookId','cur','price']);
  _priceMemo = null;
  markDirtyRegions_([String(ev.regionId)]);
  return eventId;
}
/** Prices for the whole season, shaped for the client: {regionId:{bookId:{cur:amt}}} */
function pricesForState_() {
  var out = {};
  regionsOrdered_().forEach(function (r) {
    out[r.regionId] = {};
    allBooks_().forEach(function (b) {
      var row = {};
      (r.currencies || []).forEach(function (c) { row[c] = priceFor_(r.regionId, b.id, c); });
      out[r.regionId][b.id] = row;
    });
  });
  return out;
}

/** Currencies valid for a location (warehouse or event), via its region. */
function currenciesForLoc_(loc) {
  var rid = regionOfLoc_(loc);
  return rid ? currenciesOf_(rid) : allCurrencies_();
}

/* Looks across every season, not just the one being shown.

   Listing regions is season-scoped, but resolving one by id must not be:
   deleting a season has to reach regions that belong to it while you are
   standing somewhere else. */
function regionById_(id) {
  var rows = objectsOf_('_regions');
  for (var i = 0; i < rows.length; i++) {
    if (String(rows[i].regionId) !== String(id)) continue;
    var r = rows[i];
    return { regionId: String(r.regionId), name: String(r.name),
             whLoc: String(r.whLoc || ''), sort: Number(r.sort) || 0,
             currencies: parseCurList_(r.currencies), books: parseBookList_(r.books),
             closedAt: r.closedAt || '', seasonId: String(r.seasonId || ''),
             payTypes: String(r.payTypes || '') };
  }
  return null;
}
/** Which region does a location belong to? Works for a warehouse or an event. */
function regionOfLoc_(loc) {
  loc = String(loc);
  var regs = regionsOrdered_();
  for (var i = 0; i < regs.length; i++) if (regs[i].whLoc === loc) return regs[i].regionId;
  var evs = objectsOf_('_events');
  for (var j = 0; j < evs.length; j++) {
    if (String(evs[j].eventId) === loc) return String(evs[j].regionId || '');
  }
  return '';
}
/** Every location inside one region: its warehouse plus all of its events. */
/* ---- Books that aren't at a warehouse or an event -------------------------

   Two things the tour does constantly, and they turn out to be the same idea:
   stock sitting somewhere other than the obvious places.

   • A HOLDER is a devotee storing books at home. Those books are genuinely in
     the region — they just aren't centralised.
   • A SHIPMENT is books between regions, with a porter or a courier. Those books
     have LEFT the sending region and haven't ARRIVED at the receiving one, so
     they belong to neither until they land.

   Both are ordinary inventory locations, so selling, transferring and counting
   all work on them without special cases. What differs is only how they're
   totaled up, which is the point of holdersOfRegion_ / shipmentsInbound_.   */
/* One devotee who is storing books, by id.

   This was being called from the cash checks but never existed, so every cash
   move crashed with "holderById_ is not defined" before it could save. */
function holderById_(id) {
  id = String(id || '');
  if (!id) return null;
  var rows = objectsOf_('_holders');
  for (var i = 0; i < rows.length; i++) {
    var h = rows[i];
    if (h && String(h.holderId) === id && !truthyCell_(h.archived)) {
      return { holderId: String(h.holderId), regionId: String(h.regionId || ''),
               name: String(h.name || ''), phone: String(h.phone || ''),
               note: String(h.note || '') };
    }
  }
  return null;
}

function holdersOfRegion_(regionId) {
  return objectsOf_('_holders')
    .filter(function (h) {
      return h && h.holderId && String(h.regionId) === String(regionId) && !truthyCell_(h.archived);
    })
    .map(function (h) {
      return { holderId: String(h.holderId), regionId: String(h.regionId),
               name: String(h.name || ''), phone: String(h.phone || ''),
               note: String(h.note || '') };
    });
}
function truthyCell_(v) { return v === true || v === 'true' || v === 'TRUE'; }

function parseManifest_(raw) {
  if (!raw) return {};
  try { var o = JSON.parse(String(raw)); return (o && typeof o === 'object') ? o : {}; }
  catch (e) { return {}; }
}

function shipmentRows_() { return objectsOf_('_shipments').filter(function (x) { return x && x.shipId; }); }
function shipmentsAll_() {
  /* Never one on its way to or from a region that no longer exists: its books
     went with the region (purgeRegions_ removes such rows; this hides any an
     older build left behind until the sweep does). */
  var live = {};
  objectsOf_('_regions').forEach(function (r) { live[String(r.regionId)] = 1; });
  var ok = function (id) { id = String(id || ''); return !id || id === OUTSIDE_ORIGIN || !!live[id]; };
  return shipmentRows_().filter(function (x) { return ok(x.fromRegion) && ok(x.toRegion); })
    .map(function (x) {
      return { shipId: String(x.shipId), fromRegion: String(x.fromRegion || ''),
               toRegion: String(x.toRegion || ''), mode: String(x.mode || 'devotee'),
               carrier: String(x.carrier || ''), phone: String(x.phone || ''),
               tracking: String(x.tracking || ''), trackingUrl: String(x.trackingUrl || ''),
               eta: x.eta || '', note: String(x.note || ''),
               status: String(x.status || 'IN_TRANSIT'),
               createdAt: x.createdAt || '', arrivedAt: x.arrivedAt || '',
               // What was handed over at the start, so a part-delivered batch can
               // still say "4 of the 5 arrived" rather than only "1 left".
               manifest: parseManifest_(x.manifest),
               toLoc: String(x.toLoc || ''),
               // Where a batch came from when it started outside the tour — a
               // printer, a temple, another country we don't track as a region.
               origin: String(x.origin || ''),
               // Copies sent back (b320, practice): [{at, n, toLoc, mp, refund:{cur, amt}}].
               returns: bcList_(x.returns),
               // Who carries which books (b345): [{id, carrier, phone, items:{bookId:qty}, at, by}].
               parts: bcList_(x.parts),
               // b356: who receives a shipping company's books; the itemized boxes (practice).
               receiver: String(x.receiver || ''), receiverPhone: String(x.receiverPhone || ''),
               receiverId: String(x.receiverId || '').toLowerCase(),          // b455: the receiver's sign-in, when picked from the app's people
               sentBy: String(x.sentBy || ''), sentById: String(x.sentById || '').toLowerCase(),
               monitor: shipMonitor_(x),                                     // b505: who watches it now, once delegated
               boxes: bcList_(x.boxes),
               swb: truthyCell_(x.swb), dropHd: bcList_(x.dropHd),   // b462
               fromAdd: String(x.fromAdd || '') };                     // b494: Not Arrived Yet, from this Add Stock entry
    });
}
/** Shipments still on their way TO a region. */
function shipmentsInbound_(regionId) {
  return shipmentsAll_().filter(function (x) {
    return x.toRegion === String(regionId) && x.status !== 'ARRIVED';
  });
}
function shipmentById_(id) {
  var all = shipmentsAll_();
  for (var i = 0; i < all.length; i++) if (all[i].shipId === String(id)) return all[i];
  return null;
}

function locsInRegion_(regionId) {
  var out = [];
  var r = regionById_(regionId);
  if (r && r.whLoc) out.push(r.whLoc);
  objectsOf_('_events').forEach(function (e) {
    if (String(e.regionId || '') === String(regionId)) out.push(String(e.eventId));
  });
  // Books at a devotee's home are still the region's books.
  holdersOfRegion_(regionId).forEach(function (h) { out.push(h.holderId); });
  return out;
}


/* ============================ DATA STORE ============================
   Every read and write of the app's own records goes through this section.
   Nothing else in the file touches the hidden data sheets, the script
   properties or the script cache — so the records can move to a real
   database by replacing only what is here.

   The rest of the file speaks in rows as plain objects:
     objectsOf_(t)             every row of table t, in stored order
     dbHas_(t)                 does the table exist yet?
     dbCreate_(t, cols)        create it if it does not exist yet
     dbAddCols_(t, cols)       add any of these columns it lacks
     dbEnsure_(t, cols)        both
     dbInsert_(t, rows)        append one row or several, by column name
     dbUpdate_(t, match, set)  change fields on the matching rows only
     dbDelete_(t, match)       remove the matching rows only
     dbSave_(t, rows, cols)    make the table hold exactly these rows
   `match` is { column: value, … } (all must equal, compared as text) or a
   function(row) → true/false.

   Changing a row touches that row alone. Rewriting a whole sheet to change
   one field was the slowest part of every save, and the reason two people
   saving at once had to wait for each other for so long. */

/* Which column(s) name a row. dbSave_ uses it to work out which rows actually
   changed; a table whose rows cannot be told apart by it (old data with a
   repeated or missing id) is written out whole, exactly as it used to be. */
var TABLE_KEYS_ = {
  _meta: ['key'], _books: ['id'], _custombooks: ['id'], _partners: ['partnerId'],
  _payouts: ['id'], _costs: ['id'], _change: ['id'], _labels: ['key'], _qr: ['id'],
  _holders: ['holderId'], _shipments: ['shipId'], _regions: ['regionId'],
  _seasons: ['seasonId'], _prices: ['regionId', 'bookId', 'cur'], _events: ['eventId'],
  _inventory: ['location', 'bookId'], _sales: ['saleId'], _cash: ['id'], _org: ['id'],
  _stockmoves: ['id'], _activity: ['id'], _handovers: ['id'], _mismatches: ['id'], _recon: ['id'], _stockreqs: ['id'], _support: ['id'], _supmsg: ['id'], _supseen: ['id'], _exhibit: ['id'], _paytx: ['id'], _saleships: ['id'], _rchold: ['id'], _instplans: ['id'], _buildnotes: ['id'],
  _expenses: ['id']          // b238: kept by the server (server/src/expenses.js), never written here
};

/* Rows read during this request, per table. Any write drops the lot, so a
   read never sees data older than the last change. */
var _sheetMemo = {};
function sheetMemoClear_() { _sheetMemo = {}; bookMemoClear_(); _locFxMemo = null; _seasonFxMemo = null; }

/* { cols: [...], rows: [ {col: value} ] } for one table, read once per request. */
function storeRead_(t) {
  // Never read the movement log with entries still sitting in the buffer.
  if (t === '_stockmoves' && _moveBuffer.length) flushStockMoves_();
  if (_sheetMemo[t]) return _sheetMemo[t];
  var got = STORE_.read(t);
  var cols = got.cols.map(String);
  var rows = got.rows.map(function (arr) {
    var o = {};
    cols.forEach(function (h, i) { o[h] = arr[i]; });
    return o;
  });
  _sheetMemo[t] = { cols: cols, rows: rows };
  return _sheetMemo[t];
}

/** Every row of a table, as fresh objects (safe to change). [] if it doesn't exist yet. */
function objectsOf_(t) {
  if (!STORE_.has(t)) return [];
  return storeRead_(t).rows.map(function (r) {
    var o = {}; for (var k in r) o[k] = r[k]; return o;
  });
}
function dbHas_(t) { return STORE_.has(t); }
/** The table's own column order. */
function dbCols_(t) { return STORE_.has(t) ? storeRead_(t).cols.filter(function (h) { return h !== ''; }) : []; }

/** Create the table, with these columns, if it does not exist yet. */
function dbCreate_(t, cols) {
  if (!STORE_.has(t)) { STORE_.create(t, cols); sheetMemoClear_(); }
}
/** Add any of these columns an existing table lacks, after the ones it has.
    Rows written before a column existed simply read back blank, so this
    upgrades a live table without rewriting a single row. */
function dbAddCols_(t, cols) {
  if (!STORE_.has(t)) return;
  var live = storeRead_(t).cols.map(String);
  var missing = cols.filter(function (h) { return live.indexOf(h) < 0; });
  if (missing.length) { STORE_.addCols(t, missing); sheetMemoClear_(); }
}
/** Both: the table exists and carries at least these columns. */
function dbEnsure_(t, cols) { dbCreate_(t, cols); dbAddCols_(t, cols); }

/** Append rows by column name. A field with no column is left out — ensure it first. */
function dbInsert_(t, rows) {
  rows = Array.isArray(rows) ? rows : [rows];
  if (!rows.length) return;
  jrnTouch_(t);
  if (_realBy && t === '_activity') realStamp_(rows);   // b658
  if (_jrnSnap && t === '_activity') rows.forEach(function (r) { if (r && r.id) _jrnActs.push(String(r.id)); });
  var cols = storeRead_(t).cols;
  STORE_.append(t, rows.map(function (o) {
    return cols.map(function (h) { return (o[h] === undefined || o[h] === null) ? '' : o[h]; });
  }));
  sheetMemoClear_();
}

function dbMatcher_(match) {
  if (typeof match === 'function') return match;
  var keys = Object.keys(match);
  return function (o) {
    for (var i = 0; i < keys.length; i++) if (String(o[keys[i]]) !== String(match[keys[i]])) return false;
    return true;
  };
}

/** A match that stops at the first row it hits — for code that has always
    changed only the first of several rows sharing an id. */
function firstOnly_(match) {
  var test = dbMatcher_(match), done = false;
  return function (o) { if (done || !test(o)) return false; done = true; return true; };
}

/** A match for only the last row it hits (where the same id could, in old
    data, appear twice and the code has always meant the later one). */
function lastOnly_(t, match) {
  var test = dbMatcher_(match), want = -1;
  return function (o, i) {
    if (i === 0) { want = -1; storeRead_(t).rows.forEach(function (r, j) { if (test(r)) want = j; }); }
    return i === want;
  };
}

/** Set fields on every matching row. Only the fields that differ are written;
    a field whose column does not exist is skipped. Returns how many rows matched. */
function dbUpdate_(t, match, fields) {
  if (!STORE_.has(t)) return 0;
  jrnTouch_(t);
  var r = storeRead_(t), test = dbMatcher_(match), n = 0, edits = [];
  r.rows.forEach(function (o, i) {
    if (!test(o, i)) return;
    n++;
    var cells = {};
    var f = (typeof fields === 'function') ? fields(o) : fields;
    Object.keys(f || {}).forEach(function (k) {
      var c = r.cols.indexOf(k);
      if (c >= 0 && !dbSame_(o[k], f[k])) cells[c] = f[k];
    });
    if (Object.keys(cells).length) edits.push({ i: i, cells: cells });
  });
  if (edits.length) { STORE_.setCells(t, edits); sheetMemoClear_(); }
  return n;
}

/** Remove every matching row. Returns how many went. */
function dbDelete_(t, match) {
  if (!STORE_.has(t)) return 0;
  jrnTouch_(t);
  var r = storeRead_(t), test = dbMatcher_(match), gone = [];
  r.rows.forEach(function (o, i) { if (test(o, i)) gone.push(i); });
  if (!gone.length) return 0;
  // Rows next to each other go in one call, so what counts is how many runs.
  var runs = gone.filter(function (i, k) { return k === 0 || gone[k - 1] !== i - 1; }).length;
  if (!STORE_.rowWise && (gone.length > DB_BULK_ || runs > DB_RUNS_)) {
    STORE_.rewrite(t, r.cols, r.rows.filter(function (o, i) { return gone.indexOf(i) < 0; })
      .map(function (o) { return r.cols.map(function (h) { return h === '' ? '' : o[h]; }); }));
  } else {
    STORE_.removeRows(t, gone);
  }
  sheetMemoClear_();
  return gone.length;
}
/* Past this many rows at once, one rewrite is cheaper than row-by-row. */
var DB_BULK_ = 25;
/* ...or past this many separate stretches of rows: each is its own slow call. */
var DB_RUNS_ = 8;

/* Equal as stored: blank is blank, a date is its moment, anything else exact. */
function dbSame_(a, b) {
  if (a === undefined || a === null) a = '';
  if (b === undefined || b === null) b = '';
  if (a instanceof Date || b instanceof Date) {
    return (a instanceof Date) && (b instanceof Date) && a.getTime() === b.getTime();
  }
  return a === b;
}

/** Make the table hold exactly `rows` (columns as `cols`, plus any the table
    already has). Only what differs is written: changed fields, removed rows,
    rows added at the end. When the change is not that shape — rows reordered,
    ids repeated — the table is written out whole instead. */
function dbSave_(t, rows, cols) {
  jrnTouch_(t);
  var r = storeRead_(t);
  var want = r.cols.filter(function (h) { return h !== ''; });
  (cols || []).forEach(function (h) { if (want.indexOf(h) < 0) want.push(h); });
  var key = TABLE_KEYS_[t];
  var plan = key ? dbDiff_(r.rows, rows, key, want) : null;
  /* Written whole when the columns themselves change or have gaps, as well —
     so the names always sit over their own data. */
  if (!plan || (!STORE_.rowWise && plan.gone.length > DB_BULK_) || want.length !== r.cols.length ||
      want.some(function (h, i) { return r.cols[i] !== h; })) {
    STORE_.rewrite(t, want, rows.map(function (o) {
      return want.map(function (h) { return (o[h] === undefined || o[h] === null) ? '' : o[h]; });
    }));
    sheetMemoClear_();
    return;
  }
  if (plan.edits.length) STORE_.setCells(t, plan.edits);
  if (plan.gone.length) STORE_.removeRows(t, plan.gone);
  if (plan.added.length) STORE_.append(t, plan.added.map(function (o) {
    return want.map(function (h) { return (o[h] === undefined || o[h] === null) ? '' : o[h]; });
  }));
  sheetMemoClear_();
}

/* The row-level changes that turn `old` into `now`, or null when rows cannot
   be told apart (an id repeated or missing). Rows keep their places for as
   long as `now` lists them in their stored order; from the first one out of
   order (or new), the rest are written at the end — the same order a full
   rewrite would leave. */
function dbDiff_(old, now, key, cols) {
  var id0 = function (o) { return key.map(function (k) { return String(o[k] === undefined || o[k] === null ? '' : o[k]); }).join('\u0001'); };
  var blank = key.map(function () { return ''; }).join('\u0001');
  /* Old rows that share a key (two halves of an early split payment, contacts
     saved with a stand-in id) are told apart by their place: "#2", "#3"…
     (b364). Before, one such pair made every save write the whole table again:
     each ↶ of a sale rewrote all the sales, thousands of Cloudflare writes. */
  var idOf = function (list) {
    var n = {};
    return list.map(function (o) { var k = id0(o); if (k === blank) return null; n[k] = (n[k] || 0) + 1; return n[k] > 1 ? k + '\u0002' + n[k] : k; });
  };
  var oldK = idOf(old), nowK = idOf(now);
  var at = {};
  for (var i = 0; i < old.length; i++) {
    var k = oldK[i];
    if (k === null) return null;
    at[k] = i;
  }
  var seen = {}, kept = {}, edits = [], added = [], last = -1, tail = false;
  for (var j = 0; j < now.length; j++) {
    var kn = nowK[j];
    if (kn === null) return null;
    seen[kn] = 1;
    var oi = at[kn];
    if (!tail && oi !== undefined && oi > last) {
      last = oi; kept[oi] = 1;
      var cells = {};
      cols.forEach(function (h, c) { if (!dbSame_(old[oi][h], now[j][h])) cells[c] = now[j][h]; });
      if (Object.keys(cells).length) edits.push({ i: oi, cells: cells });
      continue;
    }
    tail = true;
    added.push(now[j]);
  }
  var gone = [];
  old.forEach(function (o, i) { if (!kept[i]) gone.push(i); });
  return { edits: edits, gone: gone, added: added };
}

/* ---- Small settings and short-lived memory ----
   Script properties hold settings that must last (the revision, what is
   waiting to be redrawn, deleted ids); the cache holds what may vanish
   (saves already done, the state snapshot). */
function propGet_(k) { return KV_.getProp(k); }
function propSet_(k, v) { jrnPropAuto_(k); KV_.setProp(k, String(v)); }
function propDel_(k) { jrnPropAuto_(k); KV_.delProp(k); }
/* A setting the person changed (e.g. the book sections) is part of the change,
   so ↶ can take it back (b361). The server's own bookkeeping never is. */
var JRN_PROP_SKIP_ = /^(rev|lastWriteAt|dirtyLocs|lastRenderError|CF_LIVE|deletedIds|cldraft:|rcdraft:|shareDirty|cfInFlight|fxHist|liveAccess|liveOwners|practiceSeeded|labelsBase|sheetsAskFrom)/;
function jrnPropAuto_(k) { if (_jrnSnap && !JRN_PROP_SKIP_.test(String(k))) { if (!_jrnProps) _jrnProps = {}; jrnPropTouch_(k); } }
function propAll_() { return KV_.allProps(); }
function tempGet_(k) { try { return KV_.getTemp(k); } catch (e) { return null; } }
function tempPut_(k, v, secs) { try { KV_.putTemp(k, v, secs); } catch (e) {} }
function tempDel_(k) { try { KV_.delTemp(k); } catch (e) {} }

/* ============================ GOOGLE SHEETS BACKEND ============================
   The one place that knows the records live in hidden sheets of this
   spreadsheet. Row i of a table is sheet row i + 2 (row 1 holds the column
   names). Replacing STORE_ and KV_ moves the data somewhere else. */
var STORE_ = {
  isSheets: true,                        // (the Sheets-only repairs check this)
  has: function (t) { return !!getSheet_(t); },
  read: function (t) {
    var sh = getSheet_(t);
    var last = sh.getLastRow(), width = sh.getLastColumn();
    if (width < 1) return { cols: [], rows: [] };
    var cols = sh.getRange(1, 1, 1, width).getValues()[0];
    return { cols: cols, rows: last < 2 ? [] : sh.getRange(2, 1, last - 1, width).getValues() };
  },
  create: function (t, cols) {
    var sh = SpreadsheetApp.getActive().insertSheet(t);
    sh.getRange(1, 1, 1, cols.length).setValues([cols]).setFontWeight('bold');
    sh.setFrozenRows(1);
    sh.hideSheet();
  },
  addCols: function (t, cols) {
    var sh = getSheet_(t);
    var at = Math.max(sh.getLastColumn(), 1);             // after everything, data included
    if (sh.getMaxColumns() < at + cols.length) sh.insertColumnsAfter(sh.getMaxColumns(), at + cols.length - sh.getMaxColumns());
    sh.getRange(1, at + 1, 1, cols.length).setValues([cols]);
  },
  append: function (t, arrays) {
    var sh = getSheet_(t);
    if (arrays.length === 1) { sh.appendRow(arrays[0]); return; }
    var start = sh.getLastRow() + 1, width = arrays[0].length;
    if (sh.getMaxRows() < start + arrays.length) sh.insertRowsAfter(sh.getMaxRows(), arrays.length + 10);
    sh.getRange(start, 1, arrays.length, width).setValues(arrays);
  },
  // edits: [{ i: row index, cells: { colIndex: value } }]
  setCells: function (t, edits) {
    var sh = getSheet_(t);
    edits.forEach(function (e) {
      Object.keys(e.cells).forEach(function (c) {
        sh.getRange(e.i + 2, Number(c) + 1).setValue(e.cells[c]);
      });
    });
  },
  removeRows: function (t, indexes) {
    var sh = getSheet_(t);
    // Sheets refuses to delete every row below the frozen header; keep a spare.
    if (sh.getMaxRows() - indexes.length < 2) sh.insertRowsAfter(sh.getMaxRows(), 1);
    // Bottom up, a stretch of neighbouring rows at a time.
    var desc = indexes.slice().sort(function (a, b) { return b - a; });
    for (var k = 0; k < desc.length;) {
      var low = desc[k], n = 1;
      while (k + n < desc.length && desc[k + n] === low - 1) { low--; n++; }
      if (n > 1) sh.deleteRows(low + 2, n); else sh.deleteRow(low + 2);
      k += n;
    }
  },
  /* The whole table at once, column names included. Clears any stale column
     names beyond the current set, so values can never sit under the wrong one. */
  rewrite: function (t, cols, arrays) {
    var sh = getSheet_(t);
    var wide = Math.max(sh.getLastColumn(), cols.length);
    if (sh.getMaxColumns() < cols.length) sh.insertColumnsAfter(sh.getMaxColumns(), cols.length - sh.getMaxColumns());
    var last = sh.getLastRow();
    if (last > 1) sh.getRange(2, 1, last - 1, wide).clearContent();
    if (wide > cols.length) sh.getRange(1, cols.length + 1, 1, wide - cols.length).clearContent();
    sh.getRange(1, 1, 1, cols.length).setValues([cols]);
    if (!arrays.length) return;
    if (sh.getMaxRows() < arrays.length + 1) sh.insertRowsAfter(sh.getMaxRows(), arrays.length + 1 - sh.getMaxRows());
    sh.getRange(2, 1, arrays.length, cols.length).setValues(arrays);
  }
};

var KV_ = {
  getProp: function (k) { return PropertiesService.getScriptProperties().getProperty(k); },
  setProp: function (k, v) { PropertiesService.getScriptProperties().setProperty(k, v); },
  delProp: function (k) { PropertiesService.getScriptProperties().deleteProperty(k); },
  allProps: function () { return PropertiesService.getScriptProperties().getProperties(); },
  getTemp: function (k) { return CacheService.getScriptCache().get(k); },
  putTemp: function (k, v, secs) { CacheService.getScriptCache().put(k, v, secs); },
  delTemp: function (k) { CacheService.getScriptCache().remove(k); },
  getTempAll: function (keys) { return CacheService.getScriptCache().getAll(keys); },
  putTempAll: function (obj, secs) { CacheService.getScriptCache().putAll(obj, secs); },
  delTempAll: function (keys) { CacheService.getScriptCache().removeAll(keys); }
};

function getSheet_(name) { return SpreadsheetApp.getActive().getSheetByName(name); }

/* Sheets-only housekeeping, run by ensureReady: phone columns as plain text
   (Sheets reads a leading "+" as a formula and eats the country code), and
   every data sheet hidden. A database has neither problem. */
function sheetsPrepare_() {
  if (!STORE_.isSheets) return;          // a Sheets repair; a database needs none
  [['_sales', 'phone'], ['_org', 'phone'], ['_holders', 'phone']].forEach(function (pair) {
    var sh = getSheet_(pair[0]);
    if (!sh) return;
    var c = dbCols_(pair[0]).indexOf(pair[1]) + 1;
    if (c < 1) return;
    sh.getRange(2, c, Math.max(sh.getMaxRows() - 1, 1), 1).setNumberFormat('@');
  });
}
function hideDataSheets_() {
  if (!STORE_.isSheets) return;          // a Sheets repair; a database needs none
  ['_meta','_seasons','_books','_custombooks','_partners','_payouts','_costs','_change','_labels','_qr','_holders','_shipments','_regions','_prices','_events','_inventory','_sales','_cash','_org','_stockmoves'].forEach(function (n) {
    var sh = getSheet_(n);
    if (sh && !sh.isSheetHidden()) sh.hideSheet();
  });
}

/* Keeps the _sales column names canonical — a Sheets repair.

   SALES_HEADERS has only ever grown by appending, so rewriting row 1 in full is
   always correct and is safe to repeat. An earlier version appended only the
   missing names at getLastColumn() + 1, which was subtly wrong: appendRow
   writes a value for every column in SALES_HEADERS whether or not the header
   row knows about it, so the data ran ahead of the names and the new names
   landed one block too far right. Values then read back under an empty name
   and vanished — a partial payment's balance silently became zero. Rewriting
   the row puts the names back over their own data and recovers those records. */
function migrateSales_() {
  if (!STORE_.isSheets) return;          // a Sheets repair; a database needs none
  var sh = getSheet_('_sales');
  if (!sh) return;                      // not stored in sheets
  var width = Math.max(sh.getLastColumn(), SALES_HEADERS.length);
  var headers = sh.getRange(1, 1, 1, width).getValues()[0];
  var correct = true;
  for (var i = 0; i < SALES_HEADERS.length; i++) {
    if (String(headers[i] || '') !== SALES_HEADERS[i]) { correct = false; break; }
  }
  for (var j = SALES_HEADERS.length; j < width; j++) {
    if (String(headers[j] || '') !== '') { correct = false; break; }
  }
  if (correct) return;
  sh.getRange(1, 1, 1, SALES_HEADERS.length).setValues([SALES_HEADERS]).setFontWeight('bold');
  if (width > SALES_HEADERS.length) {
    sh.getRange(1, SALES_HEADERS.length + 1, 1, width - SALES_HEADERS.length).clearContent();
  }
  sheetMemoClear_();
}

/* ============================ STATE ============================ */

function getWarehouseName_() {
  var m = objectsOf_('_meta');
  for (var i = 0; i < m.length; i++) if (m[i].key === 'warehouseName') return m[i].value;
  return '';
}

/* ---- Meta helpers ---- */
function getMeta_(key, dflt) {
  var m = objectsOf_('_meta');
  for (var i = 0; i < m.length; i++) if (String(m[i].key) === key) return m[i].value;
  return dflt === undefined ? '' : dflt;
}
function setMeta_(key, value) {
  if (!dbUpdate_('_meta', { key: key }, { value: value })) dbInsert_('_meta', { key: key, value: value });
}

/* ---- Spreadsheet registry ----
   Data always lives in THIS spreadsheet. These extra files are presentation only:
   one per region (shared with that region's team) and one for the whole season.
   Created lazily and remembered by id, so we never make duplicates.            */
/* Opening a spreadsheet by id is a slow round-trip, and a single sync writes
   several tabs into the same file. Hold each open file for the run. */
var _fileMemo = {};
function fileMemoClear_() { _fileMemo = {}; }

/* Open (or create) one of the generated spreadsheets, keep its name current,
   and file it in the right Drive folder.

   Names now carry the season — "Croatia — Europe Tour — Book Sales" — because
   the same region exists in more than one season and the files were otherwise
   indistinguishable. An existing file is renamed in place, so nothing is lost
   and every link to it keeps working. */
function openOrCreateSheetFile_(metaKey, title, folderFn) {
  if (_fileMemo[metaKey]) return _fileMemo[metaKey];
  var id = String(getMeta_(metaKey, ''));
  var ss = null;
  if (id) {
    try { ss = SpreadsheetApp.openById(id); } catch (e) { ss = null; }   // deleted
  }
  var made = false;
  if (!ss) {
    ss = SpreadsheetApp.create(title);
    setMeta_(metaKey, ss.getId());
    made = true;
  }
  try { if (ss.getName() !== title) ss.rename(title); } catch (e) { /* keep going */ }
  if (folderFn) placeInFolder_(ss, folderFn);
  if (made) setMeta_('driveMapStamp', String(Date.now()));   // a new file belongs on the map
  _fileMemo[metaKey] = ss;
  return ss;
}

/* ---- Drive folders ----

   Every generated spreadsheet lives in a folder of your choosing (set in the
   app), with one folder per season inside it:

     Transcendental Book Sales /
       Europe Tour /           ← region files + the season summary
         Consignment /         ← each consignment group's file
       Year-Round /

   With no folder chosen, one called "Transcendental Book Sales" is made in My
   Drive. Filing never blocks a spreadsheet from being written: if Drive refuses
   (for instance before the new permission is granted), the file is still
   updated and simply stays where it is. */
var DRIVE_ROOT_NAME = 'Transcendental Book Sales';
var _driveRoot = null, _folderMemo = {};

/* Folder ids and names are remembered, because every Drive lookup is a
   separate round trip to Google. Drawing the folder map used to look each one
   up again on every open — the root, then each season's folder, then each
   Consignment folder — which is what made it so slow. */
function rememberFolder_(key, folder) {
  try {
    setMeta_('fid:' + key, folder.getId());
    setMeta_('fnm:' + key, folder.getName());
  } catch (e) {}
  return folder;
}
/** The id and name we already know for a folder, without asking Drive. */
function knownFolder_(key) {
  var id = String(getMeta_('fid:' + key, ''));
  if (!id) return null;
  return { id: id, name: String(getMeta_('fnm:' + key, '')) || 'Folder' };
}

function driveRoot_() {
  if (_driveRoot) return _driveRoot;
  var id = String(getMeta_('driveRootFolderId', ''));
  var f = null;
  if (id) { try { f = DriveApp.getFolderById(id); } catch (e) { f = null; } }
  if (!f) {
    var it = DriveApp.getFoldersByName(DRIVE_ROOT_NAME);
    f = it.hasNext() ? it.next() : DriveApp.createFolder(DRIVE_ROOT_NAME);
    setMeta_('driveRootFolderId', f.getId());
    setMeta_('driveRootFolderName', f.getName());
  }
  return (_driveRoot = f);
}
function subFolder_(parent, name) {
  var key = parent.getId() + '/' + name;
  if (_folderMemo[key]) return _folderMemo[key];
  var it = parent.getFoldersByName(name);
  var f = it.hasNext() ? it.next() : parent.createFolder(name);
  rememberFolder_(key, f);
  return (_folderMemo[key] = f);
}
function seasonName_(sid) { return String((seasonById_(sid) || {}).name || getSeasonName_() || 'Season'); }

/* A season's folder, and its Consignment folder, can each be pointed at a
   folder of your choosing. Otherwise they are found (or made) by name inside
   the top folder — so changing the top folder carries them along with it. */
function chosenFolder_(key) {
  var id = String(getMeta_(key, ''));
  if (!id) return null;
  try { return DriveApp.getFolderById(id); } catch (e) { return null; }   // gone: fall back
}
function seasonFolder_(sid) {
  return chosenFolder_('seasonFolderOverride:' + sid) || subFolder_(driveRoot_(), seasonName_(sid));
}
function consignFolder_(sid) {
  return chosenFolder_('consignFolderOverride:' + sid) || subFolder_(seasonFolder_(sid), 'Consignment');
}
/** Find a folder by name without creating it (for the map). */
function findSubFolder_(parent, name) {
  var it = parent.getFoldersByName(name);
  return it.hasNext() ? it.next() : null;
}
function folderUrl_(f) { return 'https://drive.google.com/drive/folders/' + f.getId(); }
function sheetUrl_(id) { return 'https://docs.google.com/spreadsheets/d/' + id + '/edit'; }

/* The map shown in the app: the top folder, each season's folder and its
   Consignment folder, and every spreadsheet with its link. Spreadsheet links
   come straight from the ids the app already keeps, so they appear even if
   Drive filing has not been set up yet. Nothing is created by looking. */
function driveMap_() {
  // The finished map, kept for a few minutes: reopening it then costs nothing.
  /* Keyed by the folder only, NOT by the data revision: folders change when you
     move them, not every time a book is sold. Keying it to the revision meant
     any save threw the map away, so it was rebuilt on almost every open. */
  var ck = 'drivemap_' + String(getMeta_('driveRootFolderId', '')) + '_' + String(getMeta_('driveMapStamp', '0')) + '_' + SERVER_BUILD;
  try { var hit = tempGet_(ck); if (hit) return JSON.parse(hit); } catch (e) {}

  var out = { root: null, driveOk: true, seasons: [] };
  var root = null, rootId = String(getMeta_('driveRootFolderId', ''));
  var rootName = String(getMeta_('driveRootFolderName', ''));
  if (rootId && rootName) {
    // Known already — no need to ask Drive at all.
    out.root = { name: rootName, url: 'https://drive.google.com/drive/folders/' + rootId };
  } else {
    try {
      root = driveRoot_();
      rootId = root.getId();
      out.root = { name: root.getName(), url: folderUrl_(root) };
    } catch (e) { out.driveOk = false; }
  }
  /* Fetched only if some folder is not yet remembered — a folder made by an
     older version still needs finding, and would otherwise be reported as not
     created yet. Everything remembered means no lookup at all. */
  function rootFolder_() {
    if (root) return root;
    try { root = DriveApp.getFolderById(rootId); } catch (e) { root = null; }
    return root;
  }

  var parts = objectsOf_('_partners');
  seasonsAll_().forEach(function (se) {
    var sid = String(se.seasonId), nm = seasonName_(sid);
    var entry = { seasonId: sid, name: nm, folder: null, consign: null,
                  folderChosen: !!getMeta_('seasonFolderOverride:' + sid, ''),
                  consignChosen: !!getMeta_('consignFolderOverride:' + sid, ''),
                  files: [], consignFiles: [] };
    if (rootId) {
      try {
        // What we already know first; Drive is asked only for what we don't.
        var ov = String(getMeta_('seasonFolderOverride:' + sid, ''));
        var known = ov ? { id: ov, name: nm } : knownFolder_(rootId + '/' + nm);
        var sfId = known ? known.id : '';
        if (known) entry.folder = { name: known.name, url: 'https://drive.google.com/drive/folders/' + known.id };
        else if (rootFolder_()) {
          var sf = findSubFolder_(root, nm);
          if (sf) { rememberFolder_(rootId + '/' + nm, sf); sfId = sf.getId();
                    entry.folder = { name: sf.getName(), url: folderUrl_(sf) }; }
        }
        if (sfId) {
          var cov = String(getMeta_('consignFolderOverride:' + sid, ''));
          var kc = cov ? { id: cov, name: 'Consignment' } : knownFolder_(sfId + '/Consignment');
          if (kc) entry.consign = { name: kc.name, url: 'https://drive.google.com/drive/folders/' + kc.id };
          else {
            var parent = null;
            try { parent = DriveApp.getFolderById(sfId); } catch (e2) {}
            var cf = parent ? findSubFolder_(parent, 'Consignment') : null;
            if (cf) { rememberFolder_(sfId + '/Consignment', cf);
                      entry.consign = { name: cf.getName(), url: folderUrl_(cf) }; }
          }
        }
      } catch (e) { /* show what we can */ }
    }
    /* Each file says whose it is (b226), so the server can show a person only
       the files their roles reach (see people.js sheetsFor). */
    var file = function (metaKey, title, regionId) {
      var id = String(getMeta_(metaKey, ''));
      var f = { name: title, url: id ? sheetUrl_(id) : '' };
      if (regionId) f.regionId = regionId;
      return f;
    };
    entry.files.push(file('seasonSheetId:' + sid, nm + ' — Season Summary'));
    var regs = regionsOrdered_(sid);
    var regIds = {};
    regs.forEach(function (r) {
      regIds[r.regionId] = 1;
      entry.files.push(file('regionSheetId:' + r.regionId, r.name + ' — ' + nm + ' — Book Sales', r.regionId));
    });
    parts.forEach(function (pt) {
      if (!pt || !pt.partnerId || !regIds[String(pt.regionId)] || truthyCell_(pt.archived)) return;
      entry.consignFiles.push(file('partnerSheetId:' + pt.partnerId,
        String(pt.name) + ' — ' + nm + ' — Consignment Sales', String(pt.regionId)));
    });
    out.seasons.push(entry);
  });
  // Global Level's own file, at the top of the folder (once HQ has been opened).
  if (regionById_(HQ_REGION)) {
    var hqId = String(getMeta_('regionSheetId:' + HQ_REGION, ''));
    out.hq = { name: '0 — Global Level — Book Sales', url: hqId ? sheetUrl_(hqId) : '' };
  }
  tempPut_(ck, JSON.stringify(out), 1800);   // half an hour
  return out;
}

/** Point one season's folder, or its Consignment folder, somewhere else — or back to the default. */
function doSetSeasonFolder(p) {
  setMeta_('driveMapStamp', String(Date.now()));   // the map must be rebuilt
  var sid = String(p.seasonId || '');
  if (!seasonById_(sid)) throw new Error('That season is no longer listed.');
  var key = (String(p.which) === 'consign' ? 'consignFolderOverride:' : 'seasonFolderOverride:') + sid;
  if (String(p.reset) === 'true') { setMeta_(key, ''); _folderMemo = {}; markDirtyAll_(); return ''; }
  var raw = String(p.folder || '').trim();
  var m = raw.match(/folders\/([A-Za-z0-9_\-]{10,})/) || raw.match(/^([A-Za-z0-9_\-]{10,})$/);
  if (!m) throw new Error('Paste the link to a Google Drive folder.');
  var f;
  try { f = DriveApp.getFolderById(m[1]); }
  catch (e) { throw new Error('That folder could not be opened. Check the link, and that this account can edit it.'); }
  setMeta_(key, f.getId());
  _folderMemo = {};
  markDirtyAll_();               // the next sync moves that season's files there
  return f.getName();
}

/** Move a spreadsheet into its folder — once; a note is kept so it is not re-checked. */
function placeInFolder_(ss, folderFn) {
  try {
    var folder = folderFn();
    var key = 'placed:' + ss.getId();
    if (String(getMeta_(key, '')) === folder.getId()) return;
    DriveApp.getFileById(ss.getId()).moveTo(folder);
    setMeta_(key, folder.getId());
  } catch (e) {
    try { console.warn('Could not file spreadsheet in its folder:', e && e.message); } catch (e2) {}
  }
}

/* The spreadsheet of the app's own wording, for you to rewrite.

   The app sends what it actually shows on screen, so the list can never drift
   from the real thing. The file is named to sort near the top of the folder. */
function doDescriptionsSheet(p) {
  var rows = [];
  try { rows = JSON.parse(String(p.rows || '[]')); } catch (e) { rows = []; }
  if (!rows.length) throw new Error('Nothing to write — the app sent no wording.');

  var ss = openOrCreateSheetFile_('descSheetId', 'AI Descriptions',
    function () { return driveRoot_(); });
  var sh = ss.getSheetByName('Descriptions') || ss.insertSheet('Descriptions');
  sh.clear();
  var grid = [['Where it appears', 'Kind', 'Description', 'Your new wording']];
  rows.forEach(function (r) {
    grid.push([String(r.where || ''), String(r.kind || ''), String(r.text || ''), '']);
  });
  sh.getRange(1, 1, grid.length, 4).setValues(grid);
  sh.getRange(1, 1, 1, 4).setFontWeight('bold').setBackground('#3B2A45').setFontColor('#F6E7C1');
  sh.setFrozenRows(1);
  sh.setColumnWidth(1, 230); sh.setColumnWidth(2, 90);
  sh.setColumnWidth(3, 620); sh.setColumnWidth(4, 620);
  sh.getRange(2, 3, Math.max(grid.length - 1, 1), 2).setWrap(true);
  // A blank first sheet from a new file would otherwise sit beside it.
  ss.getSheets().forEach(function (other) {
    if (other.getName() !== 'Descriptions' && ss.getSheets().length > 1 && other.getLastRow() === 0) {
      try { ss.deleteSheet(other); } catch (e) {}
    }
  });
  return ss.getUrl();
}

/** Choose the top folder, from a Drive link or a folder id pasted in the app. */
function doSetDriveFolder(p) {
  setMeta_('driveMapStamp', String(Date.now()));   // the map must be rebuilt
  var raw = String(p.folder || '').trim();
  var m = raw.match(/folders\/([A-Za-z0-9_\-]{10,})/) || raw.match(/^([A-Za-z0-9_\-]{10,})$/);
  if (!m) throw new Error('Paste the link to a Google Drive folder.');
  var f;
  try { f = DriveApp.getFolderById(m[1]); }
  catch (e) { throw new Error('That folder could not be opened. Check the link, and that this account can edit it.'); }
  setMeta_('driveRootFolderId', f.getId());
  setMeta_('driveRootFolderName', f.getName());
  _driveRoot = null; _folderMemo = {};
  tempDel_('drivemap_' + f.getId() + '_' + getRev_());
  markDirtyAll_();               // the next sync files everything into the new place
  return f.getName();
}
function seasonSpreadsheet_() {
  var sid = activeSeasonId_();
  var nm = (seasonById_(sid) || {}).name || getSeasonName_();
  // One file per season, so last year's roll-up is not overwritten by this one.
  /* Named to sort first in the folder: Drive lists by name, and the summary is
     the file you want at the top of a season's folder. */
  return openOrCreateSheetFile_('seasonSheetId:' + sid, '1 — ' + nm + ' — Season Summary',
    function () { return seasonFolder_(sid); });
}
function regionSpreadsheet_(regionId) {
  /* Global Level has one file of its own, at the top of the folder: every season
     added up, then HQ's own warehouse and sales. */
  if (String(regionId) === HQ_REGION) {
    return openOrCreateSheetFile_('regionSheetId:' + HQ_REGION, '0 — Global Level — Book Sales',
      function () { return driveRoot_(); });
  }
  var r = regionById_(regionId);
  var name = r ? r.name : String(regionId);
  var sid = r ? r.seasonId : activeSeasonId_();
  return openOrCreateSheetFile_('regionSheetId:' + regionId,
    name + ' — ' + seasonName_(sid) + ' — Book Sales',
    function () { return seasonFolder_(sid); });
}
/** Shareable links, so the team can be pointed at their own file. */
function sheetLinks_() {
  var out = { season: String(getMeta_('seasonSheetId', '')), regions: {} };
  regionsOrdered_().forEach(function (r) {
    out.regions[r.regionId] = String(getMeta_('regionSheetId:' + r.regionId, ''));
  });
  return out;
}

function getSeasonName_() {
  var m = objectsOf_('_meta');
  for (var i = 0; i < m.length; i++) if (m[i].key === 'seasonName') return m[i].value;
  return 'First Season';
}

/* Single source of truth for event order: oldest first, so the tabs read
   left-to-right in the order they were created and a rename or a deletion can
   never shuffle them. Row order is the tie-break, for events created in the
   same second or predating the createdAt column. */
/* b604 (Gita, 26 Dec 2026: "It would be cool to have the app show how many books were sold at that location the previous
   year"; practice first): the Big Books sold at an event the year before, typed in Edit event (expenses.js placeMetaSet)
   and kept in one setting, `lastYear` ({ event id: number }). */
var LASTYEAR_ON_ = true;   // live since b610 (Gita, 26 Dec)
function setLastYearOn_(on) { LASTYEAR_ON_ = !!on; }
function lastYearAll_() { try { return JSON.parse(propGet_('lastYear') || '{}') || {}; } catch (e) { return {}; } }
/* b605 (Gita, 26 Dec 2026: "I want you to fill it out. I don't want to enter things by hand."; practice first): the list from
   last winter's sheets, kept in one setting, `lastYearList` ({ season: id, at: { 'region|event': number } }), and sent by
   Claude with the read-only key (core.js), because this repository is public and the numbers are not. An event of that
   season takes its number by its region's and its own name, so one made later has it at once and nothing is written.
   What a person typed wins; an emptied box is kept as '' so the list does not fill it again. */
function lastYearKey_(region, name) {
  var n = function (x) { return String(x || '').toLowerCase().replace(/[^a-z0-9\u00c0-\uffff]+/g, ''); };
  return n(region) + '|' + n(name);
}
function lastYearList_() { try { return JSON.parse(propGet_('lastYearList') || '{}') || {}; } catch (e) { return {}; } }
function lastYearListed_(L, regions, e) {
  if (!L.at) return undefined;
  var r = regions.filter(function (x) { return String(x.regionId) === String(e.regionId) && String(x.seasonId) === L.season; })[0];
  return r ? L.at[lastYearKey_(r.name, e.name)] : undefined;
}
/* The number an event shows: typed, else listed; undefined when neither. */
function lastYearOf_(ly, L, regions, e) {
  var own = ly[e.eventId];
  if (own !== undefined) return own === '' ? undefined : Number(own) || 0;
  return lastYearListed_(L, regions, e);
}
/* b674 (Gita, 28 Dec 2026: "I want to also be able to generate a last years gross sales comparison. This does not need to show
   anywhere but in whats app reports"; practice first): the same list may carry each event's money, in rupees (`gross`), kept in
   the same setting under `g`. It goes only to those with the whole season's records and its money, whose report it is
   (scopedStateBuild_ and logisticsStateJson_ take it out), as { event id: rupees }. */
var LYGROSS_ON_ = false;
function setLyGrossOn_(on) { LYGROSS_ON_ = !!on; }
function lastYearGross_(events) {
  var L = lastYearList_(), here = !!L.g && L.season === String(activeSeasonId_()), g = L.g || {}, regions = here ? objectsOf_('_regions') : [], out = {};
  if (here) events.forEach(function (e) {
    var n = lastYearListed_({ season: L.season, at: g }, regions, e); if (n !== undefined) out[e.eventId] = n;
  });
  return out;
}
/* list: [{ region, event, sold, gross? }]. Replaces the whole list; an empty one takes it away. Only when it differs is it written. */
function lastYearListSet_(season, list) {
  if (!objectsOf_('_seasons').some(function (s) { return String(s.seasonId) === String(season); })) throw new Error('No such season.');
  if (!Array.isArray(list) || list.length > 500) throw new Error('A list of up to 500 events, please.');
  var at = {}, g = {};
  list.forEach(function (x) {
    var k = lastYearKey_(x && x.region, x && x.event);
    if (/^\||\|$/.test(k) || !/^\d{1,6}$/.test(String(x.sold))) throw new Error('Each needs a region, an event and a whole number.');
    if (at[k] !== undefined) throw new Error('Listed twice: ' + String(x.region) + ', ' + String(x.event));
    at[k] = Number(x.sold);
    if (LYGROSS_ON_ && x.gross !== undefined) {
      if (!/^\d{1,10}(\.\d{1,2})?$/.test(String(x.gross))) throw new Error('Gross sales: an amount in rupees, please.');
      g[k] = Number(x.gross);
    }
  });
  var n = Object.keys(at).length, v = n ? JSON.stringify(Object.assign({ season: String(season), at: at }, Object.keys(g).length ? { g: g } : {})) : '{}', changed = v !== (propGet_('lastYearList') || '{}');
  if (changed) propSet_('lastYearList', v);
  var ly = lastYearAll_(), L = lastYearList_(), regions = objectsOf_('_regions');
  return { listed: n, changed: changed, shown: objectsOf_('_events').filter(function (e) { return lastYearOf_(ly, L, regions, e) !== undefined; })
    .map(function (e) { return { eventId: String(e.eventId), name: String(e.name), lastYear: lastYearOf_(ly, L, regions, e) }; }) };
}
function eventsOrdered_() {
  var ly = LASTYEAR_ON_ ? lastYearAll_() : {}, L = LASTYEAR_ON_ ? lastYearList_() : {}, lyRegs = L.at ? objectsOf_('_regions') : [];
  return closedLast_(objectsOf_('_events').map(function (e, i) {
    var t = e.createdAt instanceof Date ? e.createdAt.getTime() : Number(new Date(e.createdAt));
    return { eventId: String(e.eventId), name: String(e.name), createdAt: e.createdAt,
             payTypes: parsePayList_(e.payTypes),
             hidden: String(e.hidden || ''),          // titles not offered here
             regionId: String(e.regionId || ''), closedAt: e.closedAt || '',
             sort: (e.sort === '' || e.sort === null || e.sort === undefined) ? '' : Number(e.sort),
             rates: eventFrozenRates_(e),               // b470: the rates its dollars count at, once frozen
             _t: isNaN(t) ? 0 : t, _i: i };
  }).sort(function (a, b) {
    // A hand-picked order wins; anything unranked keeps its creation order
    // behind the ranked ones, so a new event appears at the end rather than
    // jumping to the top.
    var as = (a.sort === '' || a.sort === null || a.sort === undefined) ? null : Number(a.sort);
    var bs = (b.sort === '' || b.sort === null || b.sort === undefined) ? null : Number(b.sort);
    if (as !== null && bs !== null && as !== bs) return as - bs;
    if (as !== null && bs === null) return -1;
    if (as === null && bs !== null) return 1;
    return (a._t - b._t) || (a._i - b._i);
  }).map(function (e) {
    // Every field must be named here or the app never sees it — payTypes, and
    // hidden, which says which titles this event is not offering.
    var o = { eventId: e.eventId, name: e.name, createdAt: e.createdAt,
              payTypes: e.payTypes || [], hidden: e.hidden || '',
              regionId: e.regionId, closedAt: e.closedAt, sort: e.sort, rates: e.rates || null };
    var n = lastYearOf_(ly, L, lyRegs, e); if (n !== undefined) o.lastYear = n;   // b604
    return o;
  }));
}
/* Once a place has closed it drops below the open ones and takes its place in
   A-to-Z order there (b228, the owner's rule), so the lists lead with where
   work is still going on. The open ones keep the order chosen for them.
   Reopening puts it back where it was. */
function closedLast_(list) {
  var open = list.filter(function (x) { return !x.closedAt; });
  var shut = list.filter(function (x) { return !!x.closedAt; }).sort(function (a, b) {
    return String(a.name).toLowerCase() < String(b.name).toLowerCase() ? -1
         : String(a.name).toLowerCase() > String(b.name).toLowerCase() ? 1 : 0;
  });
  return open.concat(shut);
}

function readState() {
  ensureReady();
  var events = eventsOrdered_();
  // Books on a shipment that no longer exists are nowhere: never shown.
  var strayShip = strayShipLocs_();
  var inv = objectsOf_('_inventory').filter(function (r) { return !strayShip[String(r.location)]; }).map(function (r) {
    return { location: String(r.location), bookId: String(r.bookId), qty: Number(r.qty) || 0 };
  });
  var sales = objectsOf_('_sales').map(function (s) {
    return {
      saleId: String(s.saleId), ts: s.ts, location: String(s.location), type: String(s.type),
      bookId: String(s.bookId || ''), qty: Number(s.qty) || 0,
      p1type: String(s.p1type || ''), p1cur: String(s.p1cur || ''), p1amt: Number(s.p1amt) || 0,
      p2type: String(s.p2type || ''), p2cur: String(s.p2cur || ''), p2amt: Number(s.p2amt) || 0,
      pending: s.pending === true || s.pending === 'true' || s.pending === 'TRUE',
      paid: s.paid === true || s.paid === 'true' || s.paid === 'TRUE',
      delivered: s.delivered === true || s.delivered === 'true' || s.delivered === 'TRUE',
      dsource: String(s.dsource || ''),
      soldBy: String(s.soldBy || ''),
      editedBy: String(s.editedBy || ''),
      deliveredBy: String(s.deliveredBy || ''),
      changeamt: Number(s.changeamt) || 0,
      changecur: String(s.changecur || ''),
      disc: Number(s.disc) || 0,
      usdActual: (s.usdActual === '' || s.usdActual === null || s.usdActual === undefined)
        ? '' : Number(s.usdActual),        // dollars actually received, where entered
      partnerId: partnerOfBook_(String(s.bookId || '')),
      dueamt: Number(s.dueamt) || 0,
      duecur: String(s.duecur || ''),
      name: String(s.name || ''), phone: phoneRead_(s.phone), comments: String(s.comments || ''),
      email: String(s.email || ''),
      bundle: String(s.bundle || ''),
      fulfilBy: String(s.fulfilBy || ''), fulfilLoc: String(s.fulfilLoc || ''), fulfilAt: s.fulfilAt || '',
      fulfilDeclined: String(s.fulfilDeclined || ''),
      pmore: pmoreRead_(s.pmore),
      est: s.est === true || s.est === 'true' || s.est === 'TRUE',
      aqty: Number(s.aqty) || 0,
      aest: s.aest === '' || s.aest === undefined || s.aest === null ? (s.est === true || s.est === 'true' || s.est === 'TRUE')
        : (s.aest === true || s.aest === 'true' || s.aest === 'TRUE')
    };
  });
  return {
    warehouseName: getWarehouseName_(),
    books: allBooks_(),
    qr: objectsOf_('_qr').filter(function (q) { return q && q.id && q.src; })
      .map(function (q) {
        return { id: String(q.id), scope: String(q.scope || ''), label: String(q.label || ''),
                 caption: String(q.caption || ''), src: qrRef_(q.src), sort: Number(q.sort) || 0 };   // b606
      }).sort(function (a, b) { return a.sort - b.sort; }),
    qrOrder: qrOrderAll_(),
    openStock: openStockAll_(),
    stockMarks: stockMarksAll_(),   // b413
    ctPairs: ctPairsAll_(),   // b508
    ctFixes: ctFixesAll_(),   // b510
    renames: renamesAll_().map(function (x) { return { f: x.f, t: x.t, at: x.at }; }),   // b519: names changed in the last 30 days, for the notifications
    payTypes: tourPayTypes_(),
    closeDrafts: closeDrafts_(),
    rates: (function () { var r = getRates_();
      var R = r.RATES || {};
      return { perUsd: R, plnPerUsd: R.PLN || RATE_PLN_PER_USD, eurPerUsd: R.EUR || RATE_EUR_PER_USD,
               live: !!r.live, asOf: r.asOf || '', frozen: !!r.frozen }; })(),
    drOff: (function () { try { return !!(JSON.parse(propGet_('drOff') || '{}') || {})[activeSeasonId_()]; } catch (e) { return false; } })(),   // b470
    seasonName: isHQ_() ? 'Global Level' : ((seasonById_(activeSeasonId_()) || {}).name || getSeasonName_()),
    seasons: seasonsOrdered_().map(function (x) {
      return { seasonId: x.seasonId, name: x.name, closedAt: x.closedAt };
    }),
    // Every consignment group in every season, so a title is only "left over"
    // when its group is truly gone — not merely in another season.
    allPartnerIds: partnersAll_().map(function (pt) { return pt.partnerId; }),
    activeSeason: activeSeasonId_(),
    allRegions: allRegionsEverywhere_(),
    // Every season's events, only so that a place in another season can be named.
    goneTo: goneTo_(),   // b509: a deleted place goes by where its sales went
    allEvents: objectsOf_('_events').filter(function (e) { return e && e.eventId; })
      .map(function (e) { return { eventId: String(e.eventId), name: String(e.name), regionId: String(e.regionId || ''),
                                   closedAt: e.closedAt ? dateText_(e.closedAt) : '' }; }),
    holders: objectsOf_('_holders').filter(function (h) { return h && h.holderId && !truthyCell_(h.archived); })
      .map(function (h) {
        return { holderId: String(h.holderId), regionId: String(h.regionId),
                 name: String(h.name || ''), phone: String(h.phone || ''), note: String(h.note || '') };
      }),
    shipments: shipmentsAll_(),
    // Requests for more stock (b382).
    stockReqs: stockReqsAll_(),
    // Installment plans and payment reminders (b455).
    instPlans: instPlansAll_(),
    partners: partnersAll_().map(function (pt) {
      var t = partnerTally_(pt.partnerId);
      var o = { partnerId: pt.partnerId, regionId: pt.regionId, name: pt.name, note: pt.note,
               took: t.took, paid: t.paid, owed: t.owed, byMethod: t.byMethod,
               sold: t.sold, preordered: t.preordered };
      if (pt.eventId) o.eventId = pt.eventId;
      return o;
    }),
    /* Change taken out to give to buyers: where it came from, where it is now,
       and whether it has gone back. Kept apart from the cash movements so it
       stays a distinct thing wherever the money travels. */
    change: objectsOf_('_change').filter(function (c) { return c && c.id; })
      .map(function (c) {
        return { id: String(c.id), ts: c.ts, amt: Number(c.amt) || 0, cur: String(c.cur || ''),
                 source: String(c.source || ''), sourceName: String(c.sourceName || ''),
                 loc: String(c.loc || ''), returnedAt: c.returnedAt ? dateText_(c.returnedAt) : '',
                 by: String(c.by || '') };
      }),
    // Where the generated spreadsheets are filed (shown in the app's settings).
    serverBuild: SERVER_BUILD,
    // The season's own book order, used where a region has not set one.
    seasonBookOrder: String(getMeta_('bookOrder:' + activeSeasonId_(), '') || ''),
    // Titles hidden on the season's own page (b252).
    seasonHidden: String(getMeta_('hidden:' + activeSeasonId_(), '') || ''),
    // Sub-regions of each region, and which one each event is in (b280).
    subRegions: subRegionsGet_(),
    // What Finance's Dollars received fetched, place by place (b299).
    convFx: convFxMap_(),
    /* Wording you have rewritten in the app, keyed by the words it replaces.
       Anything not rewritten simply is not here. */
    labels: (function () {
      var out = {};
      objectsOf_('_labels').forEach(function (r) {
        if (r && String(r.key)) out[String(r.key)] = String(r.text == null ? '' : r.text);
      });
      return out;
    })(),
    driveFolder: String(getMeta_('driveRootFolderName', '') || ''),
    // Money spent to make sales — card-machine fees and the like.
    // Read only if the sheet exists: a new sheet must never stop the app loading
    // on a deployment where initialize has not been run yet.
    costs: objectsOf_('_costs').filter(function (x) { return x && x.id; })
      .map(function (x) {
        return { id: String(x.id), ts: x.ts, location: String(x.location || ''),
                 category: String(x.category || 'Other'), payType: String(x.payType || ''),
                 cur: String(x.cur || ''), amt: Number(x.amt) || 0, note: String(x.note || ''),
                 partnerId: String(x.partnerId || ''), by: String(x.by || ''), byId: String(x.byId || '') };
      }),
    payouts: objectsOf_('_payouts').filter(function (x) { return x && x.id; })
      .map(function (x) {
        return { id: String(x.id), partnerId: String(x.partnerId), ts: x.ts,
                 cur: String(x.cur), amt: Number(x.amt) || 0, note: String(x.note || ''),
                 by: String(x.by || ''), byId: String(x.byId || '') };
      }),
    outstanding: (function () {
      // Sales still owed or still to deliver, bucketed by location — so the app
      // can mark a closed place as finished or as still having work attached.
      var out = {};
      objectsOf_('_sales').forEach(function (r) {
        var loc = String(r.location);
        var o = out[loc] || (out[loc] = { owed: 0, undelivered: 0 });
        if (pendingFlag_(r) || (Number(r.dueamt) || 0) > 0) o.owed++;
        if (String(r.type) === 'PREORDER' && !isDelivered_(r)) o.undelivered++;
      });
      mismatchesAll_().forEach(function (m) {
        if (m.status !== 'open') return;
        var o = out[m.location] || (out[m.location] = { owed: 0, undelivered: 0 });
        o.counts = (o.counts || 0) + 1;
      });
      /* Reconcile is informational (b367): only books still short at the event
         (their phantom stock) and a raised Flag keep a place open. */
      var rInv = null, rAll = reconAll_(), rStill = reconStillHere_(rAll);
      rAll.forEach(function (r) {
        var keep = (r.kind === 'note' && r.answer === 'flagged') ||
          (r.kind === 'book' && r.status !== 'done' && r.counted < r.expected &&
           getQty_(rInv || (rInv = loadInvMap_()), r.location, r.bookId) > (rStill[r.id] ? rStill[r.id].here : 0));
        if (!keep) return;
        var o = out[r.location] || (out[r.location] = { owed: 0, undelivered: 0 });
        o.recon = (o.recon || 0) + 1;
      });
      return out;
    })(),
    regions: (function () {
      var im = regionImpacts_();          // one pass for the whole tour
      return regionsOrdered_().map(function (r) {
        return { regionId: r.regionId, name: r.name, whLoc: r.whLoc, sort: r.sort,
                 currencies: r.currencies, books: r.books || [],
                 // Without this the app never learned a region was closed, so
                 // closing one appeared to do nothing at all.
                 closedAt: r.closedAt || '',
                 payTypes: parsePayList_(r.payTypes),
                 bookOrder: parsePayList_(r.bookOrder),
                 hidden: String(r.hidden || ''),      // titles this region does not offer
                 counts: im[r.regionId] || { events: 0, sales: 0, books: 0 } };
      }).map(function (r) {
        // A closed region's dollars are counted at the rates of its closing day.
        var fx = ratesForLoc_(r.whLoc);
        if (fx) r.rates = fx;
        return r;
      });
    })(),
    prices: pricesForState_(),
    sheetLinks: sheetLinks_(),
    keys: (function () {
      var out = { regions: {}, events: {} };
      objectsOf_('_regions').forEach(function (r) {
        out.regions[String(r.regionId)] = String(r.key || '');
        out.sellers = out.sellers || {};
        out.sellers[String(r.regionId)] = { key: String(r.sellerKey || ''),
                                            scope: String(r.sellerScope || '') };
      });
      objectsOf_('_events').forEach(function (e) { out.events[String(e.eventId)] = String(e.key || ''); });
      return out;
    })(),
    role: 'admin',
    currencies: allCurrencies_(),
    events: events,
    inventory: inv,
    sales: sales,
    /* Pre-orders another region was asked to deliver, from any season, with a
       readable "where it was ordered". Trimmed to the fulfilling season below. */
    remote: sales.filter(function (x) { return x.fulfilBy; }).map(function (x) {
      var o = {}; Object.keys(x).forEach(function (k) { o[k] = x[k]; });
      o.origin = placePath_(x.location); o.fulfilLabel = x.fulfilLoc ? locLabel_(x.fulfilLoc) : '';
      return o;
    }),
    // NOTE: everything above and below is trimmed to the active season by
    // scopeToSeason_() before it leaves. Regions are already filtered; the rest
    // hangs off locations, which is what that pass uses.

    org: objectsOf_('_org').map(function (r) {
      return { id: String(r.id), scope: String(r.scope || ''), category: String(r.category),
               sort: Number(r.sort) || 0,
               name: String(r.name || ''), phone: String(r.phone || '') };
    }),
    cash: objectsOf_('_cash')
      // Keep any row that carries a real amount + currency. REPAIR rather than drop:
      // backfill a missing id or kind so the movement still shows and stays editable.
      .filter(function (c) { return c && c.cur && (Number(c.amt) || 0) !== 0; })
      .map(function (c) {
        var kind = String(c.kind || '') || (String(c.fromAcct || '') ? 'MOVE' : 'ADJUST');
        return { id: String(c.id || ('C' + Utilities.getUuid().slice(0, 7))),
                 ts: c.ts, kind: kind,
                 fromAcct: String(c.fromAcct || ''), toAcct: String(c.toAcct || ''),
                 cur: String(c.cur), amt: Number(c.amt) || 0, note: String(c.note || ''),
                 purpose: String(c.purpose || ''), by: String(c.by || ''),
                 changeAmt: Number(c.changeAmt) || 0, changeIds: String(c.changeIds || ''),
                 changeRef: String(c.changeRef || ''), ofId: c.ofId ? String(c.ofId) : undefined };   // b587: whose own cash it was
      }),
    stockMoves: objectsOf_('_stockmoves')
      // Same repair-not-drop approach as cash: keep anything with a real book +
      // quantity, backfilling id/kind so a stray row never disappears silently.
      .filter(function (m) { return m && m.bookId && (Number(m.qty) || 0) !== 0; })
      .map(function (m) {
        var kind = String(m.kind || '') || (String(m.fromLoc || '') ? 'TRANSFER' : 'ADJUST');
        return { id: String(m.id || ('M' + Utilities.getUuid().slice(0, 7))),
                 ts: m.ts, kind: kind,
                 fromLoc: String(m.fromLoc || ''), toLoc: String(m.toLoc || ''),
                 bookId: String(m.bookId), qty: Number(m.qty) || 0, note: String(m.note || ''),
                 fromBefore: m.fromBefore, fromAfter: m.fromAfter,
                 toBefore: m.toBefore, toAfter: m.toAfter,
                 by: String(m.by || ''), byId: String(m.byId || '') };
      }),
    byOn: true,                 // b570: movements, costs and hand-overs say who did them
    serverTime: new Date().toISOString()
  };
}

/* ============================ INVENTORY HELPERS ============================ */

function invKey_(loc, book) { return loc + '||' + book; }

function loadInvMap_() {
  var map = {};
  objectsOf_('_inventory').forEach(function (r) {
    map[invKey_(String(r.location), String(r.bookId))] = Number(r.qty) || 0;
  });
  return map;
}

function saveInvMap_(map) {
  var objs = [];
  Object.keys(map).forEach(function (k) {
    var parts = k.split('||');
    objs.push({ location: parts[0], bookId: parts[1], qty: map[k] });
  });
  dbSave_('_inventory', objs, ['location','bookId','qty']);
}

/* A pre-order that has not been handed over yet holds a copy back. On-hand
   always means "physically here"; available is what may still be sold to
   someone walking up to the table. */
function isDelivered_(s) { return s.delivered === true || s.delivered === 'true' || s.delivered === 'TRUE'; }

/* Where a delivered pre-order's copy came from. The wording changed once, so
   the older values are still recognized when reading. */
var DSRC_WAREHOUSE = 'Regional warehouse';
var DSRC_OUTSIDE   = 'Outside the region';
var DSRC_REMOTE    = 'Another region';
function fromOutside_(s) {
  var v = String(s.dsource || '');
  return v === DSRC_OUTSIDE || v === 'Other warehouse' || v === DSRC_REMOTE;
}
function isDelivery_(s) { return !!String(s.dsource || ''); }

/* Once delivered, a pre-order becomes an ordinary SALE row, so without a marker
   its history disappears. dsource is only ever set by a delivery, which makes it
   a reliable flag. */
function preorderNote_(s) {
  if (!isDelivery_(s)) return '';
  var from = deliveredFrom_(s);
  return 'Fulfilled pre-order — ' +
    (fromOutside_(s) ? 'sourced from outside the region'
                     : 'from ' + (from ? locLabel_(from) : 'the region\'s own stock'));
}

/* ---- No default warehouse ----
   Every region has its own warehouse; none of them is "the" warehouse. The
   original region still uses the literal id WAREHOUSE, but only as its id —
   nothing may treat it as a default. */

/** The warehouse of the region a place belongs to, in any season ('' if none). */
function homeWarehouse_(loc) {
  var r = regionById_(regionOfAnyLoc_(String(loc || '')));
  return r ? r.whLoc : '';
}
/** Is this place a region's warehouse (any season)? */
function isRegionWarehouse_(loc) {
  loc = String(loc || '');
  return !!loc && allRegionsEverywhere_().some(function (r) { return r.whLoc === loc; });
}
/** The shelf a delivered pre-order's copy came off: as recorded (dfrom, since
    b194), else its own region's warehouse — never another region's. */
function deliveredFrom_(s) {
  return String(s.dfrom || '') || homeWarehouse_(s.location);
}
/** The place a request names. There is no default warehouse to fall back on. */
function placeOf_(loc) {
  loc = String(loc || '');
  if (!loc) throw new Error('Pick where this happened.');
  return loc;
}
/** Where a deleted sale's copy goes back to: '' when it never came off one of
    our shelves (sourced from outside, or delivered by another region). */
function restoreLocOf_(s) {
  if (String(s.type) !== 'SALE' || !s.bookId || fromOutside_(s)) return '';
  return isDelivery_(s) ? deliveredFrom_(s) : String(s.location);
}

/**
 * Every undelivered pre-order is a claim on its OWN region's warehouse. An
 * event only takes pre-orders once it has sold out of that title, so there is
 * never event stock to hold back — the copy will come from that warehouse or
 * from outside the region. (It was a claim on the original region's warehouse
 * alone, wherever it was taken, so one region's shelf was held back for every
 * other region's pre-orders.)
 */
function reservedMap_(sales) {
  var m = {}, wh = {};
  sales.forEach(function (s) {
    if (String(s.type) !== 'PREORDER' || isDelivered_(s) || !s.bookId) return;
    var loc = String(s.location);
    if (!(loc in wh)) wh[loc] = homeWarehouse_(loc);
    if (!wh[loc]) return;
    var k = invKey_(wh[loc], String(s.bookId));
    m[k] = (m[k] || 0) + 1;
  });
  return m;
}
function getReserved_(rmap, loc, book) { var v = rmap[invKey_(loc, book)]; return v === undefined ? 0 : v; }

/**
 * How many pre-orders a warehouse would be unable to fill if it were left
 * holding `after` copies of a title. Pre-order holds are advisory, not a lock —
 * stock is sometimes needed elsewhere and that call is the user's to make. The
 * server refuses only until the warning has been seen and acknowledged.
 */
function shortfall_(rmap, bookId, after, wh) {
  var held = getReserved_(rmap, wh, bookId);
  return Math.max(0, held - Math.max(0, after));
}
function breaksPreorders_(bookId, after, rmap, wh) {
  var short = shortfall_(rmap, bookId, after, wh);
  if (!short) return '';
  var b = bookById_(bookId) || { name: bookId };
  var held = getReserved_(rmap, wh, bookId);
  return short + ' of the ' + held + ' pre-order' + (held === 1 ? '' : 's') +
         ' for ' + b.name + ' could no longer be filled from ' + locLabel_(wh) + '.';
}

function getQty_(map, loc, book) { var v = map[invKey_(loc, book)]; return v === undefined ? 0 : v; }
function setQty_(map, loc, book, qty) { map[invKey_(loc, book)] = Math.max(0, Math.round(qty)); }
/* b595: a shelf goes below 0 only by the extra books counted there in Reconcile, and comes back up one by one. */
function addQty_(map, loc, book, delta) {
  var was = getQty_(map, loc, book), to = Math.round(was + delta);
  if (to < 0 && delta < 0) to = Math.max(to, Math.min(0, was, -reconSpare_(loc, book)));
  map[invKey_(loc, book)] = to;
}

/* ============================ DIRTY TRACKING ============================ */
/* Writes are fast because they only flag which readable tabs need rebuilding. */

function markDirty_(loc) {
  var set = {};
  try { set = JSON.parse(propGet_('dirtyLocs') || '{}'); } catch (err) { set = {}; }
  if (loc) set[String(loc)] = 1;
  propSet_('dirtyLocs', JSON.stringify(set));
}

function markDirtyAll_() {
  var set = {};
  set[SUMMARY] = 1;
  regionsOrdered_().forEach(function (r) { if (r.whLoc) set[r.whLoc] = 1; });
  objectsOf_('_events').forEach(function (e) { set[String(e.eventId)] = 1; });
  propSet_('dirtyLocs', JSON.stringify(set));
}

/* Flag only the regions a change actually touched.

   markDirtyAll_ queues every tab in every regional file plus the season roll-up,
   and each of those files is a separate spreadsheet that has to be opened —
   seconds apiece. A shipment concerns two regions, so saying so keeps the
   background rebuild proportionate instead of redoing the whole tour. */
function markDirtyRegions_(regionIds) {
  var set = {};
  try { set = JSON.parse(propGet_('dirtyLocs') || '{}'); } catch (e) { set = {}; }
  // Deliberately NOT flagging SUMMARY: the sync reads that as "every region",
  // which would rebuild the whole tour. The season file is rewritten at the end
  // of every run anyway, so it stays current without asking.
  (regionIds || []).forEach(function (rid) {
    if (!rid) return;
    locsInRegion_(rid).forEach(function (l) { set[l] = 1; });
  });
  propSet_('dirtyLocs', JSON.stringify(set));
}

/**
 * Runs every minute from a trigger, and on demand from the "Sync sheet" button.
 * Deliberately does NOT take the script lock — rebuilding a big tab can take a
 * few seconds and must never make someone wait to record a sale. The readable
 * tabs are a report; the hidden data sheets are the truth.
 */
var QUIET_MS = 25 * 1000;   // how long after a save to leave the sheets alone

/* The minute-by-minute background redraw, for EVERY season.

   It used to run under whichever single season was current on the server. It
   cleared the whole queue and redrew only that season's places — so anything
   waiting from another season was silently dropped, and a Year-Round change
   could never reach its spreadsheet except by a manual Sync from Year-Round.
   Now the queue is taken once, split by season, and each season's changes are
   redrawn under that season, sharing one time budget. */
var _presetDirty = null, _syncStarted = 0;
function syncEverySeason_() {
  /* Now and then, fill in the frozen rates of regions that closed before they
     were kept. At most once an hour, and only when nobody is saving. */
  if (!MIRROR_ && !tempGet_('orphan_sweep')) {
    tempPut_('orphan_sweep', '1', 3600);
    var ol = LockService.getScriptLock();
    if (ol.tryLock(1000)) { try { purgeOrphans_(); } catch (e) {} finally { ol.releaseLock(); } }
  }
  if (!MIRROR_ && !tempGet_('fx_backfill')) {
    tempPut_('fx_backfill', '1', 3600);
    var bl = LockService.getScriptLock();
    if (bl.tryLock(1000)) { try { backfillRegionRates_(); } catch (e) {} finally { bl.releaseLock(); } }
  }
  var raw = propGet_('dirtyLocs');
  if (!raw || raw === '{}') return;
  var lastWrite = Number(propGet_('lastWriteAt') || 0);
  if (lastWrite && (Date.now() - lastWrite) < QUIET_MS) return;     // someone is working
  if (tempGet_('tbs_rendering')) return;   // already running
  var set = {};
  try { set = JSON.parse(raw); } catch (e) { return; }
  propSet_('dirtyLocs', '{}');          // anything written from here on re-flags

  var events = objectsOf_('_events');
  var groups = [];
  var hasHQ = !!regionById_(HQ_REGION);
  seasonsAll_().concat(hasHQ ? [{ seasonId: HQ_ID }] : []).forEach(function (se) {
    setSeasonContext_(se.seasonId);
    var mine = {};
    regionsOrdered_().forEach(function (r) {
      if (r.whLoc) mine[r.whLoc] = 1;
      events.forEach(function (e) { if (String(e.regionId) === r.regionId) mine[String(e.eventId)] = 1; });
    });
    var group = {};
    Object.keys(set).forEach(function (k) { if (mine[k]) group[k] = 1; });
    // Global Level adds up every season: whatever was redrawn, redraw it too.
    if (se.seasonId === HQ_ID && groups.length) group[SUMMARY] = 1;
    if (Object.keys(group).length) groups.push({ sid: se.seasonId, set: group });
  });
  setSeasonContext_('');

  _syncStarted = Date.now();
  try {
    groups.forEach(function (g) {
      _presetDirty = g.set;
      setSeasonContext_(g.sid);
      try { syncSheets(false); }
      catch (err) { console.error('Background redraw failed for a season: ' + err); }
    });
  } finally {
    _presetDirty = null; _syncStarted = 0;
    setSeasonContext_('');
  }
}

function syncSheets(force) {
  /* Only an explicit call counts as "force". A time-driven trigger passes an
     event object, which is truthy — so the minute job had been doing a FULL
     rebuild of every spreadsheet, every minute, skipping the wait-until-quiet
     rule meant to keep it out of the way of your saves. */
  force = (force === true);
  /* Connected to the Cloudflare server: the records live there, and the
     spreadsheets are drawn from a copy of them (see cfTick_). */
  if (!MIRROR_ && cfLive_()) return cfTick_(force);
  if (!force && !_presetDirty) return syncEverySeason_();

  flushStockMoves_();                    // nothing left waiting before we render
  var dirtyRaw = _presetDirty ? JSON.stringify(_presetDirty) : propGet_('dirtyLocs');
  // A manual "Sync sheet" (and the first run after an update) rebuilds
  // everything: nothing is flagged dirty then, and silently doing nothing looks
  // exactly like a broken sync — which is how a new event's tab went missing.
  if (force) {
    var all = {};
    regionsOrdered_().forEach(function (r) { all[r.whLoc] = 1; });
    objectsOf_('_events').forEach(function (e) { all[String(e.eventId)] = 1; });
    all[SUMMARY] = 1;
    dirtyRaw = JSON.stringify(all);
  }
  if (!dirtyRaw || dirtyRaw === '{}') return;

  /* Never render while someone is working.

     Apps Script runs one execution at a time per user, so a rebuild that takes
     several seconds makes the next save queue behind it. Sending books in
     transit flags two regions, which is a bigger rebuild than a sale — which is
     why that in particular felt slow. Rendering waits for a quiet moment
     instead; nothing is lost, because the work stays flagged.

     Checked BEFORE claiming the in-flight flag: standing aside is not the same
     as rendering, and claiming it here would block the catch-up run. */
  // (A per-season pass skips this: the loop already checked, and bailing here
  // would lose the share of the queue it was handed.)
  if (!force && !_presetDirty) {
    var lastWrite = Number(propGet_('lastWriteAt') || 0);
    if (lastWrite && (Date.now() - lastWrite) < QUIET_MS) return;
  }

  if (!force && !_presetDirty && tempGet_('tbs_rendering')) return;   // a render is already in flight
  tempPut_('tbs_rendering', '1', 300);

  // Apps Script kills a script at six minutes. Stop well short of that and hand
  // the remainder back to the next pass, so a big tour finishes across a few
  // runs instead of dying part-way and losing the queue.
  fileMemoClear_();                      // fresh handles for this run
  var started = _syncStarted || Date.now();     // one budget across every season
  var BUDGET_MS = 4 * 60 * 1000;
  var ranOut = false;
  function timeLeft() { return (Date.now() - started) < BUDGET_MS; }

  try {
    // A per-season pass was handed its share; the queue was already cleared once.
    if (!_presetDirty) propSet_('dirtyLocs', '{}');   // anything written from here on re-flags
    var set = {};
    try { set = JSON.parse(dirtyRaw); } catch (err) { set = {}; }
    var live = {};
    objectsOf_('_events').forEach(function (e) { live[String(e.eventId)] = 1; });

    // The Summary aggregates everything, so any change touches it.
    set[SUMMARY] = 1;

    // Summary first: it is the largest tab, so if anything is going to run out
    // of time it must not be this one.
    var order = Object.keys(set).sort(function (a, b) {
      return (a === SUMMARY ? -1 : 0) - (b === SUMMARY ? -1 : 0);
    });

    var regions = regionsOrdered_();
    var whOf = {};                       // warehouse loc -> region
    regions.forEach(function (r) { whOf[r.whLoc] = r; });

    // Which region does a dirty location belong to? Summary means "every region".
    function regionFor(loc) {
      if (whOf[loc]) return whOf[loc];
      var rid = regionOfLoc_(loc);
      return rid ? regionById_(rid) : null;
    }

    var failed = {}, lastErr = '';
    var touched = {};                    // regions needing their Summary rebuilt
    order.forEach(function (loc) {
      if (!timeLeft()) { failed[loc] = 1; ranOut = true; return; }   // finish next pass
      if (loc === SUMMARY) { regions.forEach(function (r) { touched[r.regionId] = 1; }); return; }
      if (!whOf[loc] && !live[loc]) return;                 // event was deleted
      var reg = regionFor(loc);
      if (!reg) return;
      touched[reg.regionId] = 1;
      try {
        renderView_(loc, reg.regionId);
      } catch (err) {
        failed[loc] = 1;
        lastErr = String(err && err.message ? err.message : err);
        console.error('renderView_ failed for ' + loc + ': ' + lastErr);
      }
    });

    // Each touched region's own Summary, in that region's own file.
    Object.keys(touched).forEach(function (rid) {
      if (!timeLeft()) { failed[SUMMARY] = 1; ranOut = true; return; }
      try { renderView_(SUMMARY, rid); }
      catch (err) {
        failed[SUMMARY] = 1;
        lastErr = String(err && err.message ? err.message : err);
        console.error('region summary failed for ' + rid + ': ' + lastErr);
      }
      try { orderTabs_(rid); } catch (err) { console.error('orderTabs_ failed: ' + err); }
    });

    // Each consignment partner gets their own file.
    partnersAll_().forEach(function (pt) {
      if (!timeLeft()) { ranOut = true; return; }
      try { renderPartnerSheet_(pt.partnerId); }
      catch (err) { console.error('partner sheet failed for ' + pt.name + ': ' + err); }
    });

    // The season file rolls everything up. If that fails, say so IN the sheet —
    // a silently blank summary is worse than an honest error message.
    try { if (!timeLeft()) { ranOut = true; throw new Error('Out of time — will finish on the next pass.'); }
          if (isHQ_()) renderHQSheet_(); else renderSeasonSheet_();
          // Global Level adds up every season, so a full sync of one refreshes it.
          if (force && !isHQ_() && regionById_(HQ_REGION) && timeLeft()) {
            var ctxHQ = _seasonOverride;
            try { setSeasonContext_(HQ_ID); renderHQSheet_(); }
            catch (e3) { console.error('HQ sheet failed: ' + e3); }
            finally { setSeasonContext_(ctxHQ); }
          } }
    catch (err) {
      lastErr = String(err && err.message ? err.message : err);
      console.error('renderSeasonSheet_ failed: ' + lastErr);
      try {
        var ss = isHQ_() ? regionSpreadsheet_(HQ_REGION) : seasonSpreadsheet_();
        var sh = ss.getSheetByName('Summary') || ss.insertSheet('Summary');
        if (sh.getLastRow() < 2) {          // only if it is empty anyway
          sh.getRange(1, 1, 3, 1).setValues([
            ['Could not build the season summary'],
            [lastErr],
            ['Press "Rebuild spreadsheets now" in Spreadsheet Links to try again. The regional files are unaffected.']
          ]);
        }
      } catch (e2) { /* nothing more we can do */ }
    }

    if (lastErr) propSet_('lastRenderError', lastErr);
    else propDel_('lastRenderError');

    if (Object.keys(failed).length) {
      var still = {};
      try { still = JSON.parse(propGet_('dirtyLocs') || '{}'); } catch (e2) { still = {}; }
      Object.keys(failed).forEach(function (k) { still[k] = 1; });
      propSet_('dirtyLocs', JSON.stringify(still));
    }
  } finally {
    tempDel_('tbs_rendering');
  }
}

/* ============ PHASE 2: THE SPREADSHEETS, FOR THE CLOUDFLARE SERVER ============

   Once the records move to the Cloudflare server (server/), this script
   still builds the readable spreadsheets, with exactly the same code: it asks
   the server for a copy of the records, holds it in memory in place of the
   hidden sheets (MIRROR_), draws, and sends back only what it learned — the
   spreadsheet and folder ids, the Activity Log lines of spreadsheet actions,
   the last error, and any place it could not finish. See server/src/core.js,
   "the bridge", for the other side.

   Connected by two Script Properties (Project Settings › Script properties):
     CF_URL     the Cloudflare server's address
     CF_SECRET  the same secret the server was given as REPORT_SECRET
   The spreadsheets are drawn from the server only once switched (CF_LIVE,
   see PHASE 3 below); until then the app works on the sheets as ever. */
var MIRROR_ = false;

function cfConfig_() {
  var url = String(propGet_('CF_URL') || ''), secret = String(propGet_('CF_SECRET') || '');
  return (url && secret) ? { url: url, secret: secret } : null;
}
function cfCall_(cfg, body) {
  var resp = UrlFetchApp.fetch(cfg.url, { method: 'post', contentType: 'text/plain', muteHttpExceptions: true,
    payload: JSON.stringify(Object.assign({ secret: cfg.secret }, body)) });
  var d = JSON.parse(resp.getContentText());
  if (!d.ok) throw new Error('Cloudflare server: ' + (d.error || 'refused'));
  return d.result;
}

/* A table store over the copy, in memory — the same contract as STORE_. */
function cfDecode_(v) {
  return (v && typeof v === 'object' && '$d' in v) ? (v.$d === null ? new Date(NaN) : new Date(v.$d)) : v;
}
function cfEncode_(v) {
  if (v instanceof Date) return { $d: isNaN(v) ? null : v.toISOString() };
  return (v === null || v === undefined) ? '' : v;
}
function mirrorStore_(tables) {
  var t = {};
  Object.keys(tables || {}).forEach(function (n) {
    t[n] = { cols: tables[n].cols.slice(), rows: tables[n].rows.map(function (r) { return r.map(cfDecode_); }) };
  });
  var pad = function (row, n) { var r = row.slice(); while (r.length < n) r.push(''); return r; };
  return {
    tables: t,
    has: function (n) { return !!t[n]; },
    read: function (n) { return { cols: t[n].cols.slice(), rows: t[n].rows.map(function (r) { return r.slice(); }) }; },
    create: function (n, cols) { t[n] = { cols: cols.slice(), rows: [] }; },
    addCols: function (n, cols) { t[n].cols = t[n].cols.concat(cols); t[n].rows = t[n].rows.map(function (r) { return pad(r, t[n].cols.length); }); },
    append: function (n, arrays) { arrays.forEach(function (a) { t[n].rows.push(pad(a, t[n].cols.length)); }); },
    setCells: function (n, edits) { edits.forEach(function (e) { Object.keys(e.cells).forEach(function (c) { t[n].rows[e.i][Number(c)] = e.cells[c]; }); }); },
    removeRows: function (n, idx) { idx.slice().sort(function (a, b) { return b - a; }).forEach(function (i) { t[n].rows.splice(i, 1); }); },
    rewrite: function (n, cols, arrays) { t[n] = { cols: cols.slice(), rows: arrays.map(function (a) { return pad(a, cols.length); }) }; }
  };
}

/* Run fn with the server's copy in place of the hidden sheets; returns fn's
   answer and what to send back. */
function withMirror_(ex, fn) {
  var saved = { store: STORE_, kv: KV_ };
  var props = {}; Object.keys(ex.props || {}).forEach(function (k) { props[k] = String(ex.props[k]); });
  var metaBefore = {}, actBefore = {};
  var mirror = mirrorStore_(ex.tables);
  if (mirror.has('_meta')) {
    var mc = mirror.tables._meta.cols, ki = mc.indexOf('key'), vi = mc.indexOf('value');
    mirror.tables._meta.rows.forEach(function (r) { metaBefore[String(r[ki])] = String(r[vi]); });
  }
  STORE_ = mirror;
  KV_ = {
    getProp: function (k) { return Object.prototype.hasOwnProperty.call(props, k) ? props[k] : null; },
    setProp: function (k, v) { props[k] = String(v); },
    delProp: function (k) { delete props[k]; },
    allProps: function () { return Object.assign({}, props); },
    // Short-lived memory stays this script's own.
    getTemp: saved.kv.getTemp, putTemp: saved.kv.putTemp, delTemp: saved.kv.delTemp,
    getTempAll: saved.kv.getTempAll, putTempAll: saved.kv.putTempAll, delTempAll: saved.kv.delTempAll
  };
  MIRROR_ = true;
  sheetMemoClear_(); fileMemoClear_(); _priceMemo = null;
  var out, back;
  try {
    if (mirror.has('_activity')) objectsOf_('_activity').forEach(function (r) { actBefore[String(r.id)] = 1; });
    out = fn();
    flushStockMoves_();
    // Who may open each spreadsheet, as the server wants it (b226).
    if (ex.share) { try { shareSpreadsheets_(ex.share); } catch (e) { _shareAgain = true; } }
    var meta = {};
    if (mirror.has('_meta')) objectsOf_('_meta').forEach(function (r) {
      var k = String(r.key); if (k && metaBefore[k] !== String(r.value)) meta[k] = String(r.value);
    });
    var activity = [];
    if (mirror.has('_activity')) {
      var cols = mirror.tables._activity.cols;
      mirror.tables._activity.rows.forEach(function (r) {
        var o = {}; cols.forEach(function (c, i) { if (c) o[c] = cfEncode_(r[i]); });
        if (o.id && !actBefore[String(o.id)]) activity.push(o);
      });
    }
    var failed = {}; try { failed = JSON.parse(props.dirtyLocs || '{}'); } catch (e) {}
    back = { claim: ex.claim || '', meta: meta, activity: activity, failed: failed,
             props: { lastRenderError: props.lastRenderError || '' } };
    if (_shareAgain) back.shareAgain = true;
  } finally {
    STORE_ = saved.store; KV_ = saved.kv; MIRROR_ = false;
    sheetMemoClear_(); fileMemoClear_(); _priceMemo = null;
  }
  return { out: out, back: back };
}

/* The minute trigger, and "Sync sheet", when connected: draw what the server
   says needs drawing (or everything, for Sync sheet), and report back. */
function cfTick_(force) {
  var cfg = cfConfig_();
  // b385 (Gita): emails go out from a separate account (mailer/Mailer.gs), unless SEND_EMAILS is 'yes' here.
  if (String(propGet_('SEND_EMAILS') || '') === 'yes') { try { cfMail_(cfg); } catch (e) { console.log('notification emails: ' + e); } }
  try { poFeedTick_(cfg); } catch (e) { console.log('pre-order sheets: ' + e); }   // b464
  var ex = cfCall_(cfg, { action: 'reportExport', mode: force ? 'sync' : 'tick' });
  if (ex.idle) return;
  var r = withMirror_(ex, function () { return force ? syncSheets(true) : syncEverySeason_(); });
  cfCall_(cfg, { action: 'reportWriteBack', back: r.back });
}

/* Notification emails (b382): the Cloudflare server keeps them in its outbox;
   each minute they are taken and sent from this account with MailApp, which
   is free (a Gmail account may send to 100 people a day, Google Workspace
   1,500). Since b385 they are sent by a separate small script in the account
   the emails should come from (mailer/Mailer.gs); this one sends them only
   when its Script property SEND_EMAILS is 'yes'. */
function cfMail_(cfg) {
  var left = 0;
  try { left = MailApp.getRemainingDailyQuota(); } catch (e) { return; }   // not allowed to send yet
  if (left < 1) return;
  var mails = cfCall_(cfg, { action: 'mailTake', max: Math.min(left, 40) }) || [];
  mails.forEach(function (m) {
    // b472: a receipt's PDF is attached (Gita: "The receipt email should contain a PDF of the receipt").
    var mail = { to: m.to, subject: m.subject, body: m.body, name: 'Transcendental Book Sales' };
    try { if (m.pdf && m.pdf.b64) mail.attachments = [Utilities.newBlob(Utilities.base64Decode(m.pdf.b64), 'application/pdf', m.pdf.name || 'Receipt.pdf')]; }
    catch (e) { console.log('receipt PDF for ' + m.to + ': ' + e); }
    try { MailApp.sendEmail(mail); }
    catch (e) { console.log('email to ' + m.to + ': ' + e); }
  });
}

/* A spreadsheet request from the app, passed on by the server with the shared
   secret: done here on a fresh copy, answered as the app expects. */
function cfForwarded_(p) {
  var cfg = cfConfig_();
  if (!cfg || String(p.secret || '') !== cfg.secret) return JSON.stringify({ ok: false, error: 'Not allowed.' });
  var inner = p.params || {};
  var ex = cfCall_(cfg, { action: 'reportExport', mode: inner.action === 'syncSheets' ? 'sync' : 'forward' });
  var r = withMirror_(ex, function () {
    return handle({ postData: { contents: JSON.stringify(inner) } }).getContent();
  });
  cfCall_(cfg, { action: 'reportWriteBack', back: r.back });
  return r.out;
}

/* ============ PHASE 3: MOVING THE RECORDS TO THE CLOUDFLARE SERVER ============

   Run from the Apps Script editor (choose the function, press Run; the
   Execution log shows what happened). Needs CF_URL and CF_SECRET in Script
   properties (see PHASE 2 above).

     copyToCloudflare()      Copy every record to the server, replacing what
                             is there, and compare every season. A rehearsal:
                             the app keeps working on Google. Run it as often
                             as you like, until the switch.
     compareWithCloudflare() Compare every season again, without copying.
     switchToCloudflare()    The switch: a last copy and comparison, holding
                             every save back while it runs. From then on,
                             phones still pointed here are passed on to the
                             server (relayed), so nothing is lost while they
                             catch up; the spreadsheets are drawn from the
                             server's records. If the copy does not match,
                             nothing switches.
     copyBackFromCloudflare() The way back: every record copied from the
                             server into these sheets, and the relay turned
                             off. (Point config.js back at Google first.)

   CF_LIVE = "yes" in Script properties is what "switched" means. */
function cfLive_() { return !!cfConfig_() && String(propGet_('CF_LIVE') || '') === 'yes'; }

function copyToCloudflare() {
  var cfg = cfConfig_();
  if (!cfg) throw new Error('First add CF_URL and CF_SECRET in Project Settings › Script properties.');
  if (cfLive_()) throw new Error('Already switched: the server has newer records than these sheets, and copying would erase them. (To go back to Google, run copyBackFromCloudflare.)');
  var got = cfCopy_(cfg);
  Logger.log('Copied ' + got.rows + ' records in ' + got.tables + ' tables to ' + cfg.url);
  var cmp = compareWithCloudflare();
  return cmp.ok ? 'Copied and identical.' : 'Copied, but NOT identical — see the log.';
}

/* Every hidden table and setting, sent to the server to replace its own. */
function cfCopy_(cfg) {
  ensureReady(); flushStockMoves_(); sheetMemoClear_();
  var tables = {};
  Object.keys(TABLE_KEYS_).forEach(function (t) {
    if (!dbHas_(t)) return;
    var r = STORE_.read(t);
    tables[t] = { cols: r.cols.map(String), rows: r.rows.map(function (row) { return row.map(cfEncode_); }) };
  });
  var props = Object.assign({}, propAll_());
  ['CF_URL', 'CF_SECRET', 'CF_LIVE'].forEach(function (k) { delete props[k]; });
  return cfCall_(cfg, { action: 'reportImport', tables: tables, props: props });
}

/* Season by season, what the owner's app is shown here and there: every
   sale, every count, every total — the same, or where they first differ.
   (Exchange rates are left out: each side fetches today's for itself.) */
function compareWithCloudflare() {
  var cfg = cfConfig_();
  if (!cfg) throw new Error('First add CF_URL and CF_SECRET in Project Settings › Script properties.');
  var clean = function (st) {
    var o = JSON.parse(JSON.stringify(st));
    delete o.serverTime; delete o.rates;
    return o;
  };
  // Up to three places where they differ, each with both values.
  var show = function (v) { var t = JSON.stringify(v); return t === undefined ? '(missing)' : (t.length > 120 ? t.slice(0, 120) + '…' : t); };
  var diffs = function (a, b, at, out) {
    if (out.length >= 3 || a === b) return out;
    if (typeof a !== typeof b || a === null || b === null || typeof a !== 'object' || Array.isArray(a) !== Array.isArray(b)) {
      out.push((at || '(top)') + ' — here ' + show(a) + ', there ' + show(b));
      return out;
    }
    var keys = {}; Object.keys(a).concat(Object.keys(b)).forEach(function (k) { keys[k] = 1; });
    for (var k in keys) diffs(a[k], b[k], at + (Array.isArray(a) ? '[' + k + ']' : '.' + k), out);
    return out;
  };
  var ids = seasonsAll_().map(function (s) { return { id: s.seasonId, name: s.name }; });
  if (regionById_(HQ_REGION)) ids.push({ id: HQ_ID, name: 'Global Level' });
  var lines = [], ok = true;
  ids.forEach(function (s) {
    setSeasonContext_(s.id); sheetMemoClear_();
    var mine = JSON.parse(stateJson_());
    var theirs = cfCall_(cfg, { action: 'reportState', season: s.id });
    var found = diffs(clean(mine), clean(theirs), '', []);
    // What a person would check: how many sales, and the money in each currency.
    var money = {};
    (mine.sales || []).forEach(function (x) {
      if (!received_(x)) return;
      eachLeg_(x, function (l) { if (l.amt) money[l.cur] = (money[l.cur] || 0) + l.amt; });
    });
    var sum = plural_((mine.sales || []).length, 'sale') + Object.keys(money).sort().map(function (c) {
      return ' · ' + round2_(money[c]) + ' ' + c; }).join('');
    if (found.length) ok = false;
    lines.push(s.name + ': ' + (found.length ? 'DIFFERENT' : 'identical') + ' — ' + sum);
    found.forEach(function (f) { lines.push('    ' + f); });
  });
  setSeasonContext_(''); sheetMemoClear_();
  Logger.log((ok ? 'Every season is identical on the server.' : 'NOT identical:') + '\n' + lines.join('\n'));
  return { ok: ok, lines: lines };
}

function switchToCloudflare() {
  var cfg = cfConfig_();
  if (!cfg) throw new Error('First add CF_URL and CF_SECRET in Project Settings › Script properties.');
  if (cfLive_()) { Logger.log('Already switched to Cloudflare.'); return 'Already switched.'; }
  // Every save waits while the last copy is made, so none can fall between.
  var lock = LockService.getScriptLock();
  lock.waitLock(30000);
  try {
    propSet_('CF_LIVE', 'yes');
    try {
      var got = cfCopy_(cfg);
      Logger.log('Copied ' + got.rows + ' records in ' + got.tables + ' tables.');
      var cmp = compareWithCloudflare();
      if (!cmp.ok) throw new Error('The copy did not match, so nothing was switched. See the log.');
    } catch (e) {
      propDel_('CF_LIVE');                     // still on Google, exactly as before
      throw e;
    }
  } finally {
    lock.releaseLock();
  }
  Logger.log('Switched. The records now live on ' + cfg.url + '. Point config.js at it; ' +
             'until each phone reloads, its requests are passed on from here.');
  return 'Switched.';
}

/* A request from a phone still pointed at Google, once switched: passed on to
   the server and its answer handed back, so the phone works as before. It
   waits for a switch in progress (which holds the lock while it copies). */
function cfRelay_(params) {
  var lock = LockService.getScriptLock();
  try { lock.waitLock(30000); lock.releaseLock(); } catch (e) { /* go on; the server decides */ }
  var cfg = cfConfig_();
  var resp = UrlFetchApp.fetch(cfg.url, { method: 'post', contentType: 'text/plain', muteHttpExceptions: true,
    payload: JSON.stringify({ action: 'relay', secret: cfg.secret, params: params }) });
  return resp.getContentText();
}

function copyBackFromCloudflare() {
  var cfg = cfConfig_();
  if (!cfg) throw new Error('First add CF_URL and CF_SECRET in Project Settings › Script properties.');
  var lock = LockService.getScriptLock();
  lock.waitLock(30000);
  try {
    var ex = cfCall_(cfg, { action: 'reportExport', mode: 'forward' });
    var rows = 0;
    Object.keys(ex.tables || {}).forEach(function (t) {
      var tb = ex.tables[t];
      if (!STORE_.has(t)) STORE_.create(t, tb.cols);
      STORE_.rewrite(t, tb.cols, tb.rows.map(function (r) { rows++; return r.map(cfDecode_); }));
    });
    var theirRev = Number((ex.props || {}).rev || 0);
    Object.keys(ex.props || {}).forEach(function (k) {
      if (k === 'rev' || k === 'dirtyLocs' || k === 'cfInFlight' || /^CF_/.test(k)) return;
      propSet_(k, ex.props[k]);
    });
    propSet_('rev', String(Math.max(getRev_(), theirRev) + 1));
    propDel_('CF_LIVE');
    sheetMemoClear_(); cacheClear_(); markDirtyAll_();
    Logger.log('Copied ' + rows + ' records back from the server. The app works on these sheets again.');
  } finally {
    lock.releaseLock();
  }
  return 'Copied back.';
}

/* ============================ ACTION HANDLERS ============================ */

/* ============================ CASH LEDGER ============================
   A running record of physical cash and bank balances. Every entry is a signed
   movement, so balances are just the fold of all entries. Accounts are:
   'WAREHOUSE', 'BANK', or an event id. Currencies match the rest of the app.  */


/* Two banks, deliberately.

   A region keeps its own account — the one its coordinator actually pays into —
   and the tour keeps a global account where money finally lands. A regional
   bank belongs to its region and is shown nowhere else; the global bank is
   visible everywhere because it concerns everyone. */
function regionBankId_(regionId) { return 'BANK_' + String(regionId); }
function isRegionBank_(acct) { return String(acct).indexOf('BANK_') === 0; }
function regionOfBank_(acct) { return String(acct).slice(5); }

function bankLabel_(acct) {
  if (String(acct) === 'BANK') return 'Rasika';   // b605 (Gita: "change Global Coordinator in the app to Rasika")
  if (isRegionBank_(acct)) {
    var r = regionById_(regionOfBank_(acct));
    var nm = r ? String(r.bankName || '').trim() : '';
    return nm || ((r ? r.name : 'Region') + ' bank');
  }
  return '';
}

function cashValidAcct_(a) {
  a = String(a || '');
  if (a === 'BANK') return true;
  if (isRegionBank_(a)) return !!regionById_(regionOfBank_(a));
  // Every region has its own warehouse, not just the original one.
  var isWh = regionsOrdered_().some(function (r) { return r.whLoc === a; });
  if (isWh) return true;
  if (holderById_(a)) return true;          // a devotee can hold money too
  return !!eventById_(a);
}
/* Read cash rows as objects keyed by the sheet's own headers, and write them
   back the same way.

   Every one of these used to rebuild rows from fixed column positions, so a
   column added later was wiped from the entire sheet by any edit or delete.
   Doing it by name means the sheet can grow without old code quietly destroying
   the new field. */
function cashRows_() {
  dbAddCols_('_cash', CASH_HEADERS);
  return objectsOf_('_cash');
}

/* 'by' records who made the entry. Without it, a movement nobody recognized
   could not be traced to a person or a link — which is exactly the position a
   transfer into a regional account left us in. */
var CASH_HEADERS = ['id','ts','kind','fromAcct','toAcct','cur','amt','note','purpose','by','changeAmt','changeIds','changeRef','ofId'];   // b587: ofId, whose own cash a move was
var _cashBy = '';
/* Who is asking, by sign-in (b223): set by the Cloudflare server for a signed-in
   person (see setTrustedWho_), empty on a link and on Google. */
var _meEmail = '';
var _meNotes = false;   // b569: may this request see the Reconcile notes (reconForMe_)
var _meGrant = '';
var _meElEvents = [];   // b568: the events this person is Event Lead of, whichever of their roles is at work

/* What has been deliberately deleted, and must never come back.

   A save can arrive twice — a retry, or a page that closed before the reply and
   re-sent on opening. If it arrives AFTER the thing was deleted, the id is free
   again and the row would be written a second time: a deleted movement
   reappearing, and its money counted twice. These ids are remembered so a late
   arrival is recognized as something already dealt with. */
var TOMB_KEY = 'deletedIds';
function tombstones_() {
  try { return JSON.parse(propGet_(TOMB_KEY) || '[]'); }
  catch (e) { return []; }
}
function tombstone_(id) {
  if (!id) return;
  var list = tombstones_();
  if (list.indexOf(String(id)) >= 0) return;
  list.push(String(id));
  if (list.length > 800) list = list.slice(list.length - 800);   // keep it small
  try { propSet_(TOMB_KEY, JSON.stringify(list)); } catch (e) {}
}
function isDeleted_(id) { return !!id && tombstones_().indexOf(String(id)) >= 0; }

/* Editing a transaction deletes its members and builds them again under the
   same ids. Those deletions are part of the edit, not a removal, so they must
   NOT be remembered as deleted — otherwise the rebuild is refused and the
   transaction comes back empty. */
var _rebuilding = false;

function cashAppend_(o) {
  // Written by name against the sheet's own columns, adding any that are
  // missing — the same self-healing as sales, so a new field can never be
  // silently dropped for want of running initialize.
  dbAddCols_('_cash', CASH_HEADERS);
  /* The app may name the row itself. Without that, a movement made moments ago
     still carried a temporary name, so the first attempt to remove it was
     refused — "no longer in the ledger" — and only worked on a second try. */
  var wanted = String(o.id || '').replace(/[^A-Za-z0-9_\-]/g, '').slice(0, 40);
  if (wanted) {
    if (isDeleted_(wanted)) return wanted;          // deleted on purpose: never write it again
    var have = cashRows_();
    for (var i = 0; i < have.length; i++) if (String(have[i].id) === wanted) return wanted;
  }
  var row = {
    id: wanted || ('C' + Utilities.getUuid().slice(0, 7)),
    ts: o.ts ? new Date(o.ts) : new Date(),
    kind: String(o.kind),
    fromAcct: String(o.fromAcct || ''),
    toAcct: String(o.toAcct || ''),
    cur: String(o.cur),
    amt: Math.round((Number(o.amt) || 0) * 100) / 100,
    note: String(o.note || ''),
    by: String(o.by || _cashBy || ''),
    changeAmt: Number(o.changeAmt) || 0,     // how much of this movement was change
    changeIds: String(o.changeIds || ''),    // which change traveled with it
    changeRef: String(o.changeRef || ''),    // the change this row withdrew or returned
    purpose: String(o.purpose || ''),
    ofId: String(o.ofId || '').toLowerCase().slice(0, 200)
  };
  _cashIds.push(row.id);             // for the activity log's undo
  dbInsert_('_cash', row);
}

/* ============================ NEVER MORE COPIES THAN WERE ENTERED (b569) ============================
   Gita, 24 Dec 12:09 PM IST: "when stock is added with a publishing price - the total count of books should NEVER go
   above what was entered. Please go through all of our functionality and ensure that nothing within it can ever create
   this outcome again."

   One check behind every change, whatever the change is. A title's total = every copy on a shelf or travelling, plus
   every copy sold or given. Moving, selling, editing, undoing never raise it; only entering stock does (CAP_ENTRY_).
   When anything else raises it, the change is refused and everything it had written is put back.
   ONLY titles with a printing cost (Gita, 24 Dec 1:06 PM IST: "For books without attached printing costs, we don't need
   these protections, as sometimes things aren't yet within the sysem."): printedBooks_. A title is protected from the
   moment a printing cost is attached to its stock, with nothing to switch on. A count accepted above the records is
   also refused for it, and a copy "from outside the system", unless its total stays within what was entered.
   Extra books counted in Reconcile wait outside the total until their extra sale is deleted (doReconExtraDel). */
var CAP_ENTRY_ = { adjustStockBulk: 1, setStockBulk: 1, saveConsignBook: 1 };
var CAP_UNDO_ = { undoLast: 1, redoLast: 1, undoActivity: 1, undoActivityPart: 1 };   // back to what was
var CAP_COUNT_ = { mismatchAnswer: 1, reconExtraDel: 1, reconFix: 1, closeCount: 1, transferExternal: 1, undoStockMove: 1 };   // b676: undoing a missing copy that was found since
var CAP_COUNT_NOTE_ = /^(Count at Close|Closing count accepted|Fulfilled a pre-order for)/;
var FULFIL_NOTE_ = 'Fulfilled a pre-order for ';
var FULFIL_UNDO_ = 'This copy was handed over for a pre-order. Delete that sale to put the book back on its shelf.';

/* The titles entered with a printing cost: {bookId: 1}. Kept as one setting, so a refresh reads one line, not every
   expense; worked out again after an expense changes. */
var _printed = null;
function printedForget_() { _printed = null; KV_.delProp('printedBooks'); }
function printedBooks_() {
  if (_printed) return _printed;
  var kept = bcJson_(KV_.getProp('printedBooks'));
  if (kept) return (_printed = kept);
  var src = [], out = {};
  if (dbHas_('_expenses')) objectsOf_('_expenses').forEach(function (x) {
    var L = x && x.id && x.bookLink && String(x.status || '') !== 'declined' ? bcJson_(x.bookLink) : null;
    if (L && L.k === 'print' && L.src && Number(x.amt) > 0) src.push(L.src);
  });
  if (src.length && dbHas_('_stockmoves')) objectsOf_('_stockmoves').forEach(function (m) {
    if (String(m.kind) === 'ADJUST' && Number(m.qty) > 0 && src.some(function (s) { return bcSrcHas_(s, m); })) out[String(m.bookId)] = 1;
  });
  KV_.setProp('printedBooks', JSON.stringify(out));
  return (_printed = out);
}

/* A title's copies: on shelves and travelling, plus sold; `outside` counts the sold ones no shelf gave. */
function capTotals_(rowsOf) {
  var T = {}, at = function (b) { return T[b] || (T[b] = { n: 0, outside: 0 }); };
  rowsOf('_inventory').forEach(function (r) { if (r.bookId) at(String(r.bookId)).n += Number(r.qty) || 0; });
  rowsOf('_sales').forEach(function (s) {
    if (String(s.type) !== 'SALE' || !s.bookId) return;
    var q = Math.max(1, Math.round(Number(s.qty) || 0)), v = String(s.dsource || '');
    if (v === DSRC_OUTSIDE || v === 'Other warehouse') at(String(s.bookId)).outside += q; else at(String(s.bookId)).n += q;
  });
  rowsOf('_recon').forEach(function (r) {
    var x = Number(r.counted) - Number(r.expected);
    if (String(r.kind) === 'book' && String(r.ptype) !== MINUS_ &&   // b595: those were never added
         String(r.status) !== 'done' && x > 0) at(String(r.bookId)).n -= x;
  });
  return T;
}
/* What was entered of a title: every entry and correction of its stock, without counts and deliveries. */
function capEntered_(bookId) {
  var n = 0;
  if (dbHas_('_stockmoves')) objectsOf_('_stockmoves').forEach(function (m) {
    if (String(m.bookId) === bookId && String(m.kind) === 'ADJUST' && !CAP_COUNT_NOTE_.test(String(m.note || ''))) n += Math.round(Number(m.qty) || 0);
  });
  return n;
}
function capCheck_(action, p) {
  if (!STORE_.before) return;
  if (CAP_ENTRY_[action] || (action === 'sendShipment' && shipFromOutside_(action, p))) return printedForget_();   // its printing cost may have been saved first
  if (CAP_UNDO_[action]) return;
  var tabs = ['_inventory', '_sales', '_recon'];
  if (!tabs.some(function (t) { return STORE_.before(t); })) return;          // no count was touched
  var printed = Object.keys(printedBooks_());
  if (!printed.length) return;
  var now = capTotals_(objectsOf_);
  var was = capTotals_(function (t) {
    var b = STORE_.before(t);
    return b ? b.rows.map(function (a) { var o = {}; b.cols.forEach(function (h, i) { o[h] = a[i]; }); return o; }) : objectsOf_(t);
  });
  var outside = shipFromOutside_(action, p);
  printed.forEach(function (b) {
    if (!now[b]) return;
    var o = was[b] || { n: 0, outside: 0 }, up = now[b].n - o.n, all = up + now[b].outside - o.outside;
    if (up <= 0 && all <= 0) return;
    if (outside === true || (outside && outside[b])) return;                   // stock entering, on its way from a printer
    if (CAP_COUNT_[action] && now[b].n + now[b].outside <= capEntered_(b)) return;   // a lost copy found again
    throw new Error('This would make more copies of ' + bookName_(b) + ' than were ever entered, so nothing was changed.' +
      (CAP_COUNT_[action] && action !== 'undoStockMove' ? ' One of its sales here must be the extra one.' : ''));
  });
}
/* A batch from outside the app is stock entering; so is a brand new title found in a batch. */
function shipFromOutside_(action, p) {
  if (action === 'sendShipment') return String(p.fromRegion || '') === OUTSIDE_ORIGIN;
  if (action === 'reshipShipment' || action === 'adjustShipment') {
    var id = String(p.shipId || ''), k = STORE_.before('_shipments'), at = k ? k.cols.indexOf('shipId') : -1;   // as it was: sending again replaces it
    var s = (k && k.rows.filter(function (a) { return String(a[at]) === id; }).map(function (a) { return { fromRegion: a[k.cols.indexOf('fromRegion')] }; })[0]) || shipmentById_(id);
    if (s && String(s.fromRegion) === OUTSIDE_ORIGIN) return true;
    var f = {}; (p.fresh || []).forEach(function (b) { if (!printedBooks_()[String(b)]) f[String(b)] = 1; });
    return f;
  }
  return false;
}
/* The copy of a printed title always comes off a shelf. */
function mustHaveShelf_(bookId) {
  if (printedBooks_()[String(bookId)]) throw new Error('Every copy of ' + bookName_(bookId) +
    ' was entered in the app, so this one came off a shelf. Choose which one. Nothing was changed.');
}
/* A change that failed part way: nothing of it stays. */
function undoHalf_() {
  if (!STORE_.rewind) return;
  STORE_.rewind();
  _moveBuffer = []; _movesById = null; _printed = null;
  sheetMemoClear_();
}

/* ============================ STOCK MOVEMENTS ============================
   A running record of where physical books came from and went — mirrors the
   cash ledger's shape. Two kinds:
     • ADJUST — stock entering or leaving the system at one location (new
       stock arriving, a recount, damage/loss). fromLoc is blank; qty is signed
       (positive = added, negative = removed).
     • TRANSFER — stock moving between two locations (warehouse ↔ event).
       qty is always positive; fromLoc/toLoc are both set.                   */
/* Undo a movement: put the books back where they were and drop the log entry.
   Only TRANSFER and ADJUST can be reversed — an EXTERNAL send has no second side
   inside the tour to take the books back from. */
function doUndoStockMove(p) {
  var id = String(p.id || '');
  var rows = objectsOf_('_stockmoves');
  var target = null;
  rows.forEach(function (m) { if (String(m.id) === id) target = m; });
  if (!target) throw new Error('That movement is no longer in the log.');

  var kind = String(target.kind || '');
  if (String(target.note || '').indexOf(FULFIL_NOTE_) === 0 && printedBooks_()[String(target.bookId)]) throw new Error(FULFIL_UNDO_);   // b569
  var bookId = String(target.bookId);
  var qty = Math.round(Number(target.qty) || 0);
  var map = loadInvMap_();

  if (kind === 'TRANSFER') {
    var to = String(target.toLoc), from = String(target.fromLoc);
    if (getQty_(map, to, bookId) < qty) {
      throw new Error('Only ' + getQty_(map, to, bookId) + ' left at ' + locLabel_(to) +
        ' — not enough to undo a move of ' + qty + '. Nothing was changed.');
    }
    addQty_(map, to, bookId, -qty);
    addQty_(map, from, bookId, qty);
    markDirty_(from); markDirty_(to);
  } else if (kind === 'ADJUST') {
    var loc = String(target.toLoc);
    if (qty > 0 && getQty_(map, loc, bookId) < qty) {
      throw new Error('Only ' + getQty_(map, loc, bookId) + ' left at ' + locLabel_(loc) +
        ' — not enough to undo adding ' + qty + '. Nothing was changed.');
    }
    addQty_(map, loc, bookId, -qty);
    markDirty_(loc);
  } else {
    throw new Error('A transfer out of the tour cannot be undone here — record a matching one back in instead.');
  }
  saveInvMap_(map);

  dbDelete_('_stockmoves', { id: id });
  markDirtyAll_();
}

/* Movement entries are buffered and written in one go.

   Each row used to be appended on its own, and every append is a separate
   round-trip to Sheets — so a nine-title shipment paid for ten of them and felt
   noticeably slower than a single sale. Collecting them costs nothing and turns
   the whole batch into one write. */
var _moveBuffer = [];

function stockMoveAppend_(o) {
  var qty = Math.round(Number(o.qty) || 0);
  if (!qty) return;   // nothing actually moved — don't log a no-op
  var blank = function (v) { return (v === undefined || v === null) ? '' : v; };
  /* The app may name the movement, so it can appear in the log the instant it
     is made — and be undone straight away — instead of waiting for a refresh
     to learn what the server called it. */
  var wanted = String(o.id || '').replace(/[^A-Za-z0-9_\-]/g, '').slice(0, 40);
  _moveBuffer.push([
    wanted || ('M' + Utilities.getUuid().slice(0, 7)),
    o.ts ? new Date(o.ts) : new Date(),
    String(o.kind),
    String(o.fromLoc || ''),
    String(o.toLoc || ''),
    String(o.bookId),
    qty,
    String(o.note || ''),
    // Counts either side of the move, so the log can show 2 → 1 / 6 → 7 and you
    // can see at a glance that it really happened.
    blank(o.fromBefore), blank(o.fromAfter), blank(o.toBefore), blank(o.toAfter),
    String(_cashBy || ''), String(_meEmail || '').toLowerCase()      // who did it (b570)
  ]);
}

/* The buffer holds each movement as a list in this order. */
var MOVE_FIELDS_ = ['id','ts','kind','fromLoc','toLoc','bookId','qty','note','fromBefore','fromAfter','toBefore','toAfter','by','byId'];

/** Write everything buffered so far. Safe to call at any time. */
function flushStockMoves_() {
  if (!_moveBuffer.length) return;
  var rows = _moveBuffer;
  _moveBuffer = [];                       // cleared first, so a failure can't double-write
  if (_jrnSnap) _jrnMoves = _jrnMoves.concat(rows);   // the undo journal keeps them (b347)
  if (!dbHas_('_stockmoves')) return;
  dbAddCols_('_stockmoves', ['by', 'byId']);
  dbInsert_('_stockmoves', rows.map(function (r) {
    var o = {}; MOVE_FIELDS_.forEach(function (h, i) { o[h] = r[i]; }); return o;
  }));
}
/** Physical cash actually collected at a location — the same basis as the
    Collections figures, but limited to Cash payments (Zelle/PayPal/Wise are not
    physical cash, and Gift is nothing). This is the baseline every account's
    cash balance builds on. The bank has no sales, so its baseline is zero. */
function cashCollected_(acct, cur) {
  if (acct === 'BANK') return 0;
  var total = 0;
  objectsOf_('_sales').forEach(function (s) {
    s = moneyAt_(s);   // b647
    /* Consignment notes go into the same box, so they are counted here — the
       box really does hold them. Honesty comes from the other end: handing that
       money over is recorded as cash leaving, so the balance drops when it
       does. The app used to count it and the server not, which is why moving
       all cash left a residue that looked like money appearing from nowhere. */
    if (String(s.location) !== acct) return;
    if (!received_(s)) return;                 // pending: nothing in hand yet
    eachLeg_(s, function (leg) {
      if (leg.type === 'Cash' && leg.cur === cur) total += leg.amt;
    });
  });
  return total;
}

/** An account's cash balance: what was collected there, plus every cash
    movement in, minus movements out, plus manual corrections. */
/* What one region has handed to the bank, per currency.

   The bank account belongs to the whole tour, so quoting its balance on a
   region's own sheet mixed in money that had nothing to do with that region.
   This is that region's contribution and nothing else. */
function bankFromRegion_(regionId, cur) {
  var mine = {};
  locsInRegion_(regionId).forEach(function (l) { mine[String(l)] = 1; });
  var total = 0;
  objectsOf_('_cash').forEach(function (c) {
    if (!c || String(c.kind) !== 'MOVE' || String(c.cur) !== cur) return;
    // Change withdrawn for the till is reported separately, not as money sent.
    var purpose = String(c.purpose || '');
    if (purpose === 'FLOAT' || purpose === 'FLOAT_BACK') return;
    var amt = Number(c.amt) || 0;
    if (String(c.toAcct) === 'BANK' && mine[String(c.fromAcct)]) total += amt;
    if (String(c.fromAcct) === 'BANK' && mine[String(c.toAcct)]) total -= amt;
  });
  return round2_(total);
}

/* Which region an account belongs to, for scoping. A regional bank belongs to
   its own region; the global bank belongs to no one region. */
function regionOfAcct_(acct) {
  if (isRegionBank_(acct)) return regionOfBank_(acct);
  return regionOfLoc_(String(acct));
}

function cashBalance_(acct, cur) {
  var bal = cashCollected_(acct, cur);
  objectsOf_('_cash').forEach(function (c) {
    if (String(c.cur) !== cur) return;
    var amt = Number(c.amt) || 0;
    if (String(c.kind) === 'MOVE') {
      if (String(c.fromAcct) === acct) bal -= amt;
      if (String(c.toAcct) === acct) bal += amt;
    } else { // ADJUST
      if (String(c.toAcct) === acct) bal += amt;
    }
  });
  return Math.round(bal * 100) / 100;
}

/** Move cash from one account to another. */
/* A change float: cash drawn from the bank purely to make change, which goes
   straight back once the selling is done.

   It is an ordinary move, marked so the app can say how much is still out. That
   matters because the money is sitting in the box looking like takings when it
   is really the bank's. */
/* A withdrawal or deposit of change, in as many currencies as you like, as ONE
   request.

   It used to be one call per currency, which meant the confirmation appeared
   again for each, and balances were re-checked against a moving target between
   them — so a perfectly good deposit could be refused for want of cash that the
   previous call had just moved. */
function doFloat(p) {
  var loc = String(p.loc || '');
  var back = String(p.back) === 'true';
  if (!cashValidAcct_(loc)) throw new Error('Pick where the change is going.');

  var items = (p.items && p.items.length) ? p.items : [{ cur: p.cur, amt: p.amt }];
  var clean = items.map(function (it) {
    return { cur: String(it.cur || '').toUpperCase(),
             amt: Math.round((Number(it.amt) || 0) * 100) / 100 };
  }).filter(function (it) { return it.amt > 0; });
  if (!clean.length) throw new Error('Enter an amount greater than zero.');

  var known = allCurrencies_();
  clean.forEach(function (it) {
    if (known.indexOf(it.cur) < 0) throw new Error(it.cur + ' is not one of the tour currencies.');
  });

  clean.forEach(function (it) {
    cashAppend_({
      kind: 'MOVE',
      fromAcct: back ? loc : 'BANK',
      toAcct:   back ? 'BANK' : loc,
      cur: it.cur, amt: it.amt,
      note: (p.note ? p.note + ' — ' : '') + (back ? 'Change deposited back' : 'Change withdrawn'),
      purpose: back ? 'FLOAT_BACK' : 'FLOAT',
      ts: p.ts
    });
  });
  markDirtyRegions_([regionOfLoc_(loc)]);
}

/** How much float is still out, per currency, for these locations. */
function floatOutstanding_(locs) {
  var mine = {}; (locs || []).forEach(function (l) { mine[String(l)] = 1; });
  var out = {};
  objectsOf_('_cash').forEach(function (c) {
    if (!c) return;
    var purpose = String(c.purpose || '');
    if (purpose !== 'FLOAT' && purpose !== 'FLOAT_BACK') return;
    var cur = String(c.cur), amt = Number(c.amt) || 0;
    if (purpose === 'FLOAT'      && mine[String(c.toAcct)])   out[cur] = (out[cur] || 0) + amt;
    if (purpose === 'FLOAT_BACK' && mine[String(c.fromAcct)]) out[cur] = (out[cur] || 0) - amt;
  });
  Object.keys(out).forEach(function (c) { if (Math.abs(out[c]) < 0.005) delete out[c]; });
  return out;
}

function doCashMove(p) {
  var from = String(p.fromAcct || ''), to = String(p.toAcct || '');
  var cur = String(p.cur || ''), amt = Math.round((Number(p.amt) || 0) * 100) / 100;
  if (!cashValidAcct_(from) || !cashValidAcct_(to)) throw new Error('Pick both a source and a destination.');
  if (from === to) throw new Error('The source and destination are the same.');
  if (allCurrencies_().indexOf(cur) < 0) throw new Error('Pick a currency.');
  if (amt <= 0) throw new Error('Enter an amount greater than zero.');
  // The bank is the tour's own account and may legitimately run negative on
  // paper; a physical cash box cannot hand over more than it holds.
  if (from !== 'BANK') {
    var have = cashBalance_(from, cur);
    if (amt > have + 0.005) {
      throw new Error(locLabel_(from) + ' only has ' + fmtMoney_(have, cur) +
        ' — you asked to move ' + fmtMoney_(amt, cur) + '.');
    }
  }
  /* b587 (live Build Note #7, Gita 25 Dec: "Move all the cash in my possession"): a move of the cash the person
     themself holds says whose it was, so it comes out of what they hold, not out of everyone's. */
  cashAppend_({ id: p.cashId, kind: 'MOVE', fromAcct: from, toAcct: to, cur: cur, amt: amt,
                note: p.note, ts: p.ts, ofId: p.mine && _meEmail ? _meEmail : '' });
  markDirtyAll_();
}

/* ============================ WHO HOLDS THE CASH (b619, practice first) ============================
   Gita, 27 Dec 2026: "Cash tracker needs to be more personal." The Cash Tracker shows the cash by the person who holds
   it. Nothing new is stored: an event's cash is with the person who reconciles its cash once its count is in (worked out
   from the counts), a region's coordinator account (BANK_…) is what the region's Cash person holds, and BANK is Rasika.
   cashPass is their Transfer: one request, one Undo, one row for each place and currency the money came from, so an
   event still closes by itself once all of its own cash is with Rasika. */
var CASH_PEOPLE_ON_ = false;
function setCashPeople_(v) { CASH_PEOPLE_ON_ = !!v; }
function cashPersonLoc_(acct) {
  acct = String(acct || '');
  return isRegionBank_(acct) ? String((regionById_(regionOfBank_(acct)) || {}).whLoc || '') : acct;
}
function cashPersonOf_(loc) { return loc ? reconOwnerOf_(loc, 'cash') || reconOwnerOf_(loc) : null; }
function cashPersonIs_(acct, email) {
  var o = email ? cashPersonOf_(cashPersonLoc_(acct)) : null;
  return !!(o && o.email === String(email).toLowerCase());
}
function assertCashPass_(who, params) {
  if (!CASH_PEOPLE_ON_) throw new Error('This transfer is in the practice app for now.');
  var allowed = {};
  if (who.role === 'seller') (who.eventIds || [who.eventId]).forEach(function (id) { if (id) allowed[id] = 1; });
  else if (who.role !== 'admin') whoLocs_(who).forEach(function (l) { allowed[l] = 1; });
  (params.items || []).forEach(function (it) {
    // A sub-warehouse's cash goes with its region's.
    var a = String((it || {}).fromAcct || ''), h = holderById_(a), at = h ? String((regionById_(String(h.regionId)) || {}).whLoc || '') : a;
    if (cashPersonIs_(at, _meEmail)) return;
    if (passedTo_(a, _meEmail)) return;   // b629: cash passed to them by name, from the Cash Tracker
    if (who.inventory || (who.role === 'seller' && !who.eventLead)) throw new Error('Only the person who reconciles the cash there, a lead or Finance can transfer it.');
    if (who.role !== 'admin') assertCashAllowed_(who, 'cashMove', { fromAcct: a, toAcct: it.toAcct }, allowed);
  });
}
function passedTo_(acct, email) {
  return !!email && dbHas_('_handovers') && handoversAll_().some(function (h) { return h.flag === 'pass' && h.status === 'received' && h.location === String(acct) && String(h.toId || '').toLowerCase() === email; });
}
function doCashPass(p) {
  var need = {}, seen = {}, regs = {}, whOf = {};   // every season's places: Finance and Global Level transfer from any of them
  objectsOf_('_regions').forEach(function (r) { regs[String(r.regionId)] = 1; if (r.whLoc) whOf[String(r.whLoc)] = String(r.regionId); });
  var items = (p.items || []).map(function (it) {
    return { id: String((it || {}).id || ''), from: String((it || {}).fromAcct || ''), to: String((it || {}).toAcct || ''), cur: String((it || {}).cur || ''), amt: round2_((it || {}).amt) };
  }).filter(function (it) { return it.amt !== 0; });
  if (!items.length) throw new Error('Enter an amount greater than zero.');
  if (items.length > 400) throw new Error('That is too many parts for one transfer.');
  var dup = {}; cashRows_().forEach(function (c) { dup[String(c.id)] = 1; });
  items = items.filter(function (it) { return !(it.id && dup[it.id]); });   // a resend
  // Everything is checked before anything is written.
  items.forEach(function (it) {
    var h = holderById_(it.from), reg = whOf[it.from] || (h ? h.regionId : ''), bank = isRegionBank_(it.from) && regs[regionOfBank_(it.from)];
    if (!reg && !bank && !eventById_(it.from)) throw new Error('Choose whose cash to transfer.');
    // On to Rasika, or from a region's own warehouse to the person who holds that region's cash.
    if (it.to !== 'BANK' && !(reg && isRegionBank_(it.to) && regionOfBank_(it.to) === reg)) throw new Error('Cash goes to the person who reconciles it, and from them to Rasika.');
    if (it.amt < 0) throw new Error('Enter an amount greater than zero.');
    var k = it.from + '|' + it.cur; need[k] = round2_((need[k] || 0) + it.amt);
    if (seen[k] === undefined) seen[k] = cashBalance_(it.from, it.cur);
    if (need[k] > seen[k] + 0.005) throw new Error(locLabel_(it.from) + ' only has ' + fmtMoney_(seen[k], it.cur) + '. Nothing was transferred.');
  });
  items.forEach(function (it) { cashAppend_({ id: it.id, kind: 'MOVE', fromAcct: it.from, toAcct: it.to, cur: it.cur, amt: it.amt, note: p.note, ts: p.ts }); });
  markDirtyAll_();
}
/* The Cash Tracker's figures for those whose app does not hold them: Global Level and Finance (every season), and a Cash
   person who is a seller (only the places whose cash is theirs). Read when the Cash Tracker is opened; nothing written.
   email '' = everything. Only cash: no other payment, and no buyer's name. */
function cashStateFor_(email) {
  setSeasonContext_(HQ_ID);
  var st, ev;
  try { st = JSON.parse(stateJson_()); } finally { setSeasonContext_(''); }
  ev = st.everywhere || {};
  var bank = {}; objectsOf_('_regions').forEach(function (r) { bank[String(r.regionId)] = String(r.bankName || ''); });
  var regions = (ev.regions || []).map(function (r) { return { regionId: r.regionId, name: r.name, whLoc: r.whLoc, seasonId: r.seasonId, currencies: r.currencies, closedAt: r.closedAt, bankName: bank[r.regionId] || '' }; });
  var events = st.allEvents || [], holders = ev.holders || [], mine = null, isCash = function (t) { return t === 'Cash'; };
  if (email) {
    mine = {};
    events.forEach(function (e) { if (cashPersonIs_(e.eventId, email) || passedTo_(e.eventId, email)) mine[e.eventId] = 1; });
    regions.forEach(function (r) { if (r.whLoc && cashPersonIs_(r.whLoc, email)) { mine[r.whLoc] = mine['BANK_' + r.regionId] = 1; holders.forEach(function (h) { if (h.regionId === r.regionId) mine[h.holderId] = 1; }); } });
    events = events.filter(function (e) { return mine[e.eventId]; }); holders = holders.filter(function (h) { return mine[h.holderId]; });
  }
  var at = function (l) { return !mine || !!mine[String(l)]; }, wh = {}, useReg = {};
  events.forEach(function (e) { useReg[e.regionId] = 1; });
  regions = regions.filter(function (r) { return !mine || useReg[r.regionId] || mine[r.whLoc]; });
  regions.forEach(function (r) { wh[r.whLoc] = 1; });
  return {
    seasons: (ev.seasons || []).map(function (s) { return { seasonId: s.seasonId, name: s.name }; }), regions: regions, events: events, holders: holders, currencies: ev.currencies || [],
    sales: (ev.sales || []).map(function (x) { return x.payAt ? Object.assign({}, x, { location: x.payAt.l, soldBy: x.payAt.b, soldById: x.payAt.i, ts: x.payAt.t }) : x; }).filter(function (x) { return at(x.location) && (isCash(x.p1type) || isCash(x.p2type) || (x.pmore || []).some(function (l) { return l && isCash(l.type); })); }).map(function (x) {
      return { saleId: x.saleId, ts: x.ts, location: x.location, type: x.type, bundle: x.bundle, pending: x.pending, paid: x.paid, soldBy: x.soldBy, soldById: x.soldById, con: isPartnerSale_(x) || undefined,
               p1type: x.p1type, p1cur: x.p1cur, p1amt: x.p1amt, p2type: x.p2type, p2cur: x.p2cur, p2amt: x.p2amt, pmore: x.pmore }; }),
    cash: (ev.cash || []).filter(function (c) { return at(c.fromAcct) || at(c.toAcct); }), change: (ev.change || []).filter(function (c) { return at(c.loc) || at(c.source); }),
    handovers: (ev.handovers || []).filter(function (h) { return at(h.location); }),
    recon: (st.recon || []).filter(function (r) { return (at(r.location) && (/^(before|after|count|owner)$/.test(r.kind) || (/^(pay|got)$/.test(r.kind) && isCash(r.ptype)))) || (r.kind === 'owner' && wh[r.location]); })
      .map(function (r) { return Object.assign({}, r, { note: '', files: '' }); }),
    rcHolds: (dbHas_('_rchold') ? rcHoldAll_() : []).filter(function (r) { return r.status === 'held' && at(r.location); }).map(function (r) {
      return { id: r.id, at: r.at, location: r.location, by: r.by, status: r.status, sum: { money: (((r.sum || {}).money) || []).filter(function (m) { return isCash(m[0]); }) } }; })
  };
}

/* b642 (Gita's live note, 27 Dec 4:18 PM IST: "universal roles and finance and Seasonal lead and regional lead - should be
   able to see all the money moving, not just theirs"): the Cash Tracker's Movement log for those people, read when it is
   opened, nothing written. seasons/regions = the places a Season Lead or Regional Lead leads; all = everything. Only the
   names needed to read each line. */
function cashLogFor_(all, seasons, regions) {
  setSeasonContext_(HQ_ID);
  var st, ev;
  try { st = JSON.parse(stateJson_()); } finally { setSeasonContext_(''); }
  ev = st.everywhere || {};
  var sIn = {}, rIn = {}; (seasons || []).forEach(function (x) { sIn[x] = 1; }); (regions || []).forEach(function (x) { rIn[x] = 1; });
  var regs = (ev.regions || []).filter(function (r) { return all || sIn[r.seasonId] || rIn[r.regionId]; }), useR = {};
  regs.forEach(function (r) { useR[r.regionId] = 1; });
  var events = (st.allEvents || []).filter(function (e) { return useR[e.regionId]; }), holders = (ev.holders || []).filter(function (h) { return useR[h.regionId]; }), acct = {};
  regs.forEach(function (r) { acct[r.whLoc] = acct['BANK_' + r.regionId] = r.regionId; });
  events.forEach(function (e) { acct[e.eventId] = e.regionId; }); holders.forEach(function (h) { acct[h.holderId] = h.regionId; });
  return {
    regions: regs.map(function (r) { return { regionId: r.regionId, name: r.name, whLoc: r.whLoc, seasonId: r.seasonId }; }),
    events: events.map(function (e) { return { eventId: e.eventId, name: e.name, regionId: e.regionId }; }),
    holders: holders.map(function (h) { return { holderId: h.holderId, name: h.name, regionId: h.regionId }; }),
    cash: (ev.cash || []).filter(function (c) { return all || acct[c.fromAcct] || acct[c.toAcct]; })
  };
}

function fmtMoney_(n, cur) { return (Math.round(n * 100) / 100) + ' ' + cur; }

/** Move ALL cash — every currency with a positive balance — from one account to
    another in a single action. Skips currencies that are empty. */
function doCashMoveAll(p) {
  var from = String(p.fromAcct || ''), to = String(p.toAcct || '');
  if (!cashValidAcct_(from) || !cashValidAcct_(to)) throw new Error('Pick both a source and a destination.');
  if (from === to) throw new Error('The source and destination are the same.');

  /* Read every balance BEFORE writing anything.

     Each append invalidates the cached read of the cash sheet, so working out
     the next currency's balance mid-loop was measuring a moving target — which
     is how this could report "no cash to move" for an account that plainly had
     some. */
  var plan = [];
  allCurrencies_().forEach(function (cur) {
    var bal = cashBalance_(from, cur);
    if (bal > 0.005) plan.push({ cur: cur, amt: bal });
  });
  if (!plan.length) throw new Error(locLabel_(from) + ' has no cash to move.');

  /* Change swept along with the takings stays marked as change: the movement
     records how much of it was change, and the change itself now lives at the
     destination — or is home, if that is where it came from. */
  var ids = String(p.changeIds || '').split(',').map(function (x) { return x.trim(); })
    .filter(function (x) { return x; });
  var chgBy = {};
  if (ids.length) {
    objectsOf_('_change').forEach(function (r) {
      if (ids.indexOf(String(r.id)) < 0 || String(r.returnedAt || '')) return;
      chgBy[String(r.cur)] = (chgBy[String(r.cur)] || 0) + (Number(r.amt) || 0);
    });
  }
  plan.forEach(function (it) {
    cashAppend_({ id: p.idPrefix ? (p.idPrefix + '_' + it.cur) : '',
                  kind: 'MOVE', fromAcct: from, toAcct: to, cur: it.cur, amt: it.amt,
                  changeAmt: chgBy[it.cur] || 0,
                  changeIds: (chgBy[it.cur] ? ids.join(',') : ''),
                  note: p.note || 'Moved all cash', ts: p.ts });
  });
  if (ids.length) doChangeMove({ ids: ids, toLoc: to });
  markDirtyAll_();
}

/** Reset the whole tracker: remove every manual entry so all balances fall back
    to exactly what was collected. Collections (from sales) are never touched. */
function doCashResetAll(p) {
  cashRows_();
  dbDelete_('_cash', function () { return true; });
  markDirtyAll_();
}

/** Add to or subtract from one account (a correction, found/lost cash). */
function doCashAdjust(p) {
  var acct = String(p.toAcct || '');
  var cur = String(p.cur || ''), amt = Math.round((Number(p.amt) || 0) * 100) / 100;
  if (!cashValidAcct_(acct)) throw new Error('Pick an account.');
  if (allCurrencies_().indexOf(cur) < 0) throw new Error('Pick a currency.');
  if (!amt) throw new Error('Enter an amount (use a minus sign to remove cash).');
  cashAppend_({ kind: 'ADJUST', toAcct: acct, cur: cur, amt: amt, note: p.note, ts: p.ts });
  markDirtyAll_();
}

/** Set an account's balance to an exact figure — recorded as the adjustment
    needed to get there, so the fold stays simple and the history is honest. */
function doCashSet(p) {
  var acct = String(p.toAcct || ''), cur = String(p.cur || '');
  var target = Math.round((Number(p.amt) || 0) * 100) / 100;
  if (!cashValidAcct_(acct)) throw new Error('Pick an account.');
  if (allCurrencies_().indexOf(cur) < 0) throw new Error('Pick a currency.');
  var delta = Math.round((target - cashBalance_(acct, cur)) * 100) / 100;
  if (delta === 0) return;
  cashAppend_({ kind: 'ADJUST', toAcct: acct, cur: cur, amt: delta,
    note: p.note || ('Set to ' + target + ' ' + cur), ts: p.ts });
  markDirtyAll_();
}

/* Edit an existing ledger entry in place — change its kind, accounts, currency,
   amount or note. Balances recompute from the ledger, so the change ripples
   through instantly. */
function doCashEdit(p) {
  var id = String(p.id);
  var kind = String(p.kind || 'MOVE');
  var cur = String(p.cur || '');
  var amt = Math.round((Number(p.amt) || 0) * 100) / 100;
  if (allCurrencies_().indexOf(cur) < 0) throw new Error('Pick a currency.');
  if (kind === 'MOVE') {
    if (!cashValidAcct_(p.fromAcct) || !cashValidAcct_(p.toAcct)) throw new Error('Pick both accounts.');
    if (String(p.fromAcct) === String(p.toAcct)) throw new Error('The source and destination are the same.');
    if (amt <= 0) throw new Error('Enter an amount greater than zero.');
  } else {
    if (!cashValidAcct_(p.toAcct)) throw new Error('Pick an account.');
    if (!amt) throw new Error('Enter an amount.');
  }
  /* Read and write by COLUMN NAME.

     This rebuilt every row from fixed positions, so any column added later was
     silently dropped from the whole sheet — editing one note erased 'purpose'
     from every entry, which is exactly why change withdrawn from the bank
     stopped showing. Reading by name keeps whatever the sheet carries, now and
     in future. */
  dbAddCols_('_cash', CASH_HEADERS);
  // purpose, and anything else on the row, is left exactly as it was.
  var found = dbUpdate_('_cash', { id: id }, {
    kind: kind, fromAcct: (kind === 'MOVE' ? String(p.fromAcct) : ''), toAcct: String(p.toAcct),
    cur: cur, amt: amt, note: String(p.note || '') });
  if (!found) throw new Error('That entry is no longer in the ledger.');
  var touched = [regionOfLoc_(String(p.toAcct))];
  if (p.fromAcct) touched.push(regionOfLoc_(String(p.fromAcct)));
  markDirtyRegions_(touched);
}

function doCashDelete(p) {
  var id = String(p.id);
  var gone = null;
  cashRows_().forEach(function (o) { if (String(o.id) === id) gone = o; });
  if (!gone) return;                       // already removed — a resend, not a failure
  dbDelete_('_cash', { id: id });
  tombstone_(id);                          // and it must not come back on a resend

  /* Change is change wherever it goes, so removing a movement puts it back the
     way it was: a withdrawal undone removes the change entirely, a return
     undone makes it outstanding again, and a transfer undone brings the change
     back to where it started. */
  var ref = String(gone.changeRef || '');
  var ids = String(gone.changeIds || '').split(',').map(function (x) { return x.trim(); })
    .filter(function (x) { return x; });
  if (ref || ids.length) {
    changeRows_();
    // A withdrawal undone: the change was never taken.
    if (ref && String(gone.purpose) === 'FLOAT') dbDelete_('_change', { id: ref });
    // A return undone: out again. A transfer undone: back where it was.
    dbUpdate_('_change', function (r) {
      return (ref && String(r.id) === ref && String(gone.purpose) === 'FLOAT_BACK') ||
             ids.indexOf(String(r.id)) >= 0;
    }, function (r) { return { returnedAt: '', loc: String(gone.fromAcct || r.loc) }; });
  }
  markDirtyAll_();
}

/* Remove every manual ledger entry that touches the bank, so the bank falls back
   to what the tracker has actually moved into it. Collections and event/
   warehouse transfers are untouched. */
/* Reset a single account to what the tracker collected: drop every manual entry
   that touches it, leaving collections as the only source. */
function doCashResetAcct(p) {
  var acct = String(p.acct || '');
  if (!cashValidAcct_(acct)) throw new Error('Pick an account.');
  cashRows_();
  dbDelete_('_cash', function (o) { return String(o.fromAcct) === acct || String(o.toAcct) === acct; });
  markDirtyAll_();
}

function doCashResetBank(p) {
  cashRows_();
  dbDelete_('_cash', function (o) { return String(o.fromAcct) === 'BANK' || String(o.toAcct) === 'BANK'; });
  markDirtyAll_();
}

/* The org chart / contact list. Edited and saved as a whole, since it is small
   and changes rarely — the client sends the full set of rows, we rewrite. */
function doOrgSave(p) {
  var scope = String(p.scope || SEASON);
  // Every page keeps its own chart, so a save only replaces this scope's rows and
  // leaves every other level untouched.
  var kept = objectsOf_('_org')
    .filter(function (r) { return String(r.scope || '') !== scope; })
    .map(function (r) {
      return { id: String(r.id), scope: String(r.scope || ''), category: String(r.category),
               sort: Number(r.sort) || 0, name: String(r.name || ''), phone: String(r.phone || '') };
    });
  var mine = (p.rows || []).map(function (r, i) {
    return {
      id: String(r.id || ('O' + Utilities.getUuid().slice(0, 7))),
      scope: scope,
      category: String(r.category || '').trim(),
      sort: Number(r.sort) || i,
      name: String(r.name || '').trim(),
      phone: String(r.phone || '').trim()
    };
  }).filter(function (r) { return r.category && (r.name || r.phone); });
  dbSave_('_org', kept.concat(mine), ['id','scope','category','sort','name','phone']);
  markDirtyAll_();
}

/* ---- Regions ---- */
function doCreateRegion(p) {
  if (isHQ_()) throw new Error('Regions belong to a season — choose a season first.');
  var name = String(p.name || '').trim();
  if (!name) throw new Error('Give the region a name.');
  var curs = parseCurList_(p.currencies);
  // Named by the app where it supplied one; a repeat of the same request is ignored.
  var wantR = String(p.regionId || '').replace(/[^A-Za-z0-9_\-]/g, '').slice(0, 40);
  if (wantR && regionById_(wantR)) return wantR;
  var regionId = wantR || ('rg_' + Utilities.getUuid().slice(0, 6));
  // A book order may be set as the region is made, rather than afterwards.
  var order = String(p.bookOrder || '').split(',').map(function (x) { return x.trim(); })
    .filter(function (x) { return x; }).join(',');
  var whLoc = String(p.whLoc || '').replace(/[^A-Za-z0-9_\-]/g, '').slice(0, 40)
              || ('wh_' + Utilities.getUuid().slice(0, 6));
  var sort = regionsOrdered_().length;
  var bookIds = parseBookList_(p.books);
  appendRegion_({ regionId: regionId, name: name, whLoc: whLoc, sort: sort,
                  createdAt: new Date(), currencies: curs.join(','), books: bookIds.join(','),
                  bookOrder: order,
                  key: '', closedAt: '', seasonId: activeSeasonId_() });

  // Prices for the new region, if supplied: { bookId: { CUR: amount } }
  savePrices_(regionId, p.prices || {});
  markDirtyAll_();
  return regionId;
}

/* b426 (Gita, 16 Dec, practice first): "transfer an entire region (Rishikesh) and put it in a
   different season (India '26)". The region moves with everything that belongs to it: its
   events, warehouse, stock, sales and prices follow its id; its expenses get the new season.
   Only Universal (admins); the menu offers it in practice only for now. Undoable like every write. */
function doMoveRegionSeason(p) {
  var regionId = String(p.regionId || ''), r = regionById_(regionId);
  if (!r) throw new Error('That region no longer exists.');
  if (regionId === HQ_REGION) throw new Error('Global Level cannot move.');
  var row = objectsOf_('_regions').filter(function (x) { return String(x.regionId) === regionId; })[0] || {};
  var from = String(row.seasonId || ''), to = String(p.toSeason || '');
  var sn = seasonById_(to);
  if (!sn || to === HQ_ID) throw new Error('Choose the season to move it to.');
  if (to === from) throw new Error(r.name + ' is already in that season.');
  if (sn.closedAt) throw new Error('That season is closed. Reopen it first.');
  dbUpdate_('_regions', { regionId: regionId }, { seasonId: to, sort: regionsOrdered_(to).length });
  var exps = 0;
  objectsOf_('_expenses').forEach(function (x) {
    if (String(x.regionId || '') === regionId && String(x.seasonId || '') !== to) { dbUpdate_('_expenses', { id: x.id }, { seasonId: to }); exps++; }
  });
  markDirtyAll_();
  return { from: from, to: to, expenses: exps };
}
function doEditRegion(p) {
  var regionId = String(p.regionId || '');
  var r = regionById_(regionId);
  if (!r) throw new Error('That region no longer exists.');
  var name = String(p.name || '').trim();
  if (!name) throw new Error('Give the region a name.');
  // Only what was sent changes (Gita, 28 Dec 2026).
  var bookIds = (p.books === undefined) ? null : parseBookList_(p.books);
  var rSet = { name: name };
  if (p.currencies !== undefined) rSet.currencies = parseCurList_(p.currencies).join(',');
  if (bookIds) rSet.books = bookIds.join(',');
  dbUpdate_('_regions', { regionId: regionId }, rSet);
  if (p.prices) savePrices_(regionId, p.prices);
  markDirtyAll_();
}

/* Switch existing titles on for a region — what ticking them in Edit region
   does, and nothing else: names, currencies and prices are left alone, so the
   title picks up whatever price the region already has for it. A region whose
   list is blank already carries every title, so there is nothing to add. */
/* Make sure the region holding this place carries the title (b218). A region
   that has never narrowed its list already carries everything; a consignment
   title stays with its own group's region. */
function offerTitleInRegion_(loc, bookId) {
  var regionId = regionOfLoc_(loc);
  var book = bookById_(bookId);
  if (!regionId || !book || book.partnerId) return;
  var reg = regionById_(regionId);
  if (!reg || !reg.books || !reg.books.length || reg.books.indexOf(bookId) >= 0) return;
  doRegionAddBooks({ regionId: regionId, bookIds: bookId });
}

/* b328 (Gita, 3 Nov): books transferred to a place are carried there from
   then on, so they appear in its Change Book Prices even when the region had
   narrowed its list ("Seasons" from Vrindavana to Mayapur). Any season; an
   event or a sub-warehouse counts as its region. */
/* b389 (Gita, 11 Dec: "Stock isn't showing in Mayapur. When I go to add stock,
   it says that there is already stock there, but I'm not being shown said
   stock. Volume 7 and Volume 10"): a title hidden by hand at a place (Hidden
   here) comes back into view there when copies arrive, so stock is never out
   of sight. Only the row that changes is written. */
function unhideTitlesAt_(loc, regionId, bookIds) {
  var ids = {}; (bookIds || []).forEach(function (id) { ids[String(id)] = 1; });
  if (!Object.keys(ids).length) return;
  var drop = function (raw) {
    var list = String(raw || '').split(',').map(function (x) { return x.trim(); }).filter(function (x) { return x; });
    var kept = list.filter(function (x) { return !ids[x]; });
    return kept.length === list.length ? null : kept.join(',');
  };
  var reg = null;
  objectsOf_('_regions').some(function (r) { if (String(r.regionId) === String(regionId)) { reg = r; return true; } return false; });
  if (reg && (String(reg.whLoc || '') === loc || String(reg.regionId) === loc)) {
    var nr = drop(reg.hidden);
    if (nr !== null) { dbUpdate_('_regions', { regionId: String(regionId) }, { hidden: nr }); markDirtyAll_(); }
    return;
  }
  var ev = null;
  objectsOf_('_events').some(function (e) { if (String(e.eventId) === loc) { ev = e; return true; } return false; });
  if (ev) { var ne = drop(ev.hidden); if (ne !== null) { dbUpdate_('_events', { eventId: loc }, { hidden: ne }); markDirty_(loc); } }
}
function offerTitlesAt_(loc, bookIds) {
  loc = String(loc || '');
  var regionId = '';
  objectsOf_('_regions').some(function (r) { if (String(r.whLoc || '') === loc) { regionId = String(r.regionId); return true; } });
  if (!regionId) objectsOf_('_events').some(function (e) { if (String(e.eventId) === loc) { regionId = String(e.regionId || ''); return true; } });
  if (!regionId) objectsOf_('_holders').some(function (h) { if (String(h.holderId) === loc) { regionId = String(h.regionId || ''); return true; } });
  if (!regionId && regionById_(loc)) regionId = loc;
  if (!regionId) return;
  unhideTitlesAt_(loc, regionId, bookIds);
  var reg = regionById_(regionId);
  if (!reg || !reg.books || !reg.books.length) return;   // blank = every title already
  var add = (bookIds || []).filter(function (id) { var b = bookById_(id); return b && !b.partnerId && reg.books.indexOf(id) < 0; });
  if (add.length) doRegionAddBooks({ regionId: regionId, bookIds: add.join(',') });
  add.forEach(function (id) { fillCatPrices_(id, [regionId]); });
}

function doRegionAddBooks(p) {
  var regionId = String(p.regionId || '');
  if (!regionById_(regionId)) throw new Error('That region no longer exists.');
  var add = parseBookList_(p.bookIds).filter(function (id) { return bookById_(id); });
  if (!add.length) return;
  if (dbCols_('_regions').indexOf('books') < 0) return;
  dbUpdate_('_regions', { regionId: regionId }, function (row) {
    var have = parseBookList_(row.books);
    if (!have.length) return {};                    // blank = every title already
    add.forEach(function (id) { if (have.indexOf(id) < 0) have.push(id); });
    return { books: have.join(',') };
  });
  markDirtyRegions_([regionId]);
}

/* Delete a whole region: its warehouse, its events, and every record attached to
   them. This is the most destructive action in the app, so it is deliberately
   hard to trigger by accident:
     • the exact region name must be typed back,
     • the last remaining region can never be deleted,
     • leftover physical books can be moved to another region rather than
       vanishing, because the books still exist even if the record doesn't.   */
function doDeleteRegion(p) {
  var regionId = String(p.regionId || '');
  if (regionId === HQ_REGION) throw new Error('Global Level is always there; it cannot be deleted.');
  var reg = regionById_(regionId);
  if (!reg) throw new Error('That region no longer exists.');

  var all = regionsOrdered_();
  // A season being deleted takes its regions with it, including the last one.
  if (all.length <= 1 && String(p.force) !== 'true' && p.force !== true) {
    throw new Error('This is the only region — the tour needs at least one.');
  }

  if (String(p.confirmName || '').trim().toLowerCase() !== reg.name.trim().toLowerCase()) {
    throw new Error('Type the region name exactly to confirm.');
  }

  var locs = locsInRegion_(regionId);
  var isMine = {}; locs.forEach(function (l) { isMine[l] = true; });

  // Optionally hand the remaining physical stock to another region first.
  var moveTo = String(p.moveStockTo || '');
  var map = loadInvMap_();
  if (moveTo) {
    var target = regionById_(moveTo);
    if (!target || !target.whLoc) throw new Error('Pick a region to move the books to.');
    if (moveTo === regionId) throw new Error('Pick a different region to move the books to.');
    // Books still on their way to or from it go to the chosen region as well.
    var moving = locs.concat(shipmentRows_().filter(function (x) {
      return (String(x.fromRegion) === regionId || String(x.toRegion) === regionId) && String(x.status) !== 'ARRIVED';
    }).map(function (x) { return String(x.shipId); }));
    allBooks_().forEach(function (b) {
      var total = 0;
      moving.forEach(function (l) {
        var q = getQty_(map, l, b.id);
        if (q > 0) { total += q; setQty_(map, l, b.id, 0); }
      });
      if (total > 0) {
        addQty_(map, target.whLoc, b.id, total);
        // Record against the region NAME, not its location id: the id is about to
        // be purged, and a rescue of real books must leave a trace that survives.
        stockMoveAppend_({ kind: 'EXTERNAL', fromLoc: reg.name, toLoc: target.whLoc,
          bookId: b.id, qty: total, note: 'Region "' + reg.name + '" closed' });
      }
    });
    saveInvMap_(map);
  }
  purgeRegions_([regionId]);
  /* Only the season roll-up and wherever the stock went need rebuilding. Asking
     for the whole tour meant deleting one region rewrote every other region's
     file as well, which is what made it slow. */
  markDirtyRegions_(p.moveStockTo ? [String(p.moveStockTo)] : []);
}

/* Remove regions and EVERYTHING that belongs to them, in one pass per table.

   Its warehouse, events and devotees' shelves, and every book on them; books in
   transit to or from it (they were on their way to a place that no longer
   exists); its sales, cash, costs, change, stock movements, contacts, prices,
   consignment groups and their payouts. Deleting a season used to do this one
   region at a time, deleting rows one by one — minutes of work — and it left
   the books in transit, the devotees and the costs behind, which is why a
   deleted test season's shipments still showed at Global Level. Works from ids
   alone, so it also sweeps up after regions deleted before it existed. */
function purgeRegions_(regionIds) {
  var gone = {}; (regionIds || []).forEach(function (id) { if (id && id !== HQ_REGION) gone[String(id)] = 1; });
  if (!Object.keys(gone).length) return 0;
  var loc = {};                         // every place that goes with them
  objectsOf_('_regions').forEach(function (r) { if (gone[String(r.regionId)] && r.whLoc) loc[String(r.whLoc)] = 1; });
  objectsOf_('_events').forEach(function (e) { if (gone[String(e.regionId || '')]) loc[String(e.eventId)] = 1; });
  objectsOf_('_holders').forEach(function (h) { if (gone[String(h.regionId || '')]) loc[String(h.holderId)] = 1; });
  var ships = {};
  shipmentRows_().forEach(function (x) {
    if (gone[String(x.fromRegion || '')] || gone[String(x.toRegion || '')] || loc[String(x.toLoc || '')]) {
      ships[String(x.shipId)] = 1; loc[String(x.shipId)] = 1;
    }
  });
  var partners = {};
  objectsOf_('_partners').forEach(function (pt) { if (gone[String(pt.regionId || '')]) partners[String(pt.partnerId)] = 1; });
  var here = function (v) { return !!loc[String(v || '')]; };

  dbDelete_('_inventory', function (r) { return here(r.location); });
  if (dbHas_('_sales')) { payPlaceDrop_(here); dbDelete_('_sales', function (r) { return here(r.location); }); }
  if (dbHas_('_cash')) dbDelete_('_cash', function (c) { return here(c.fromAcct) || here(c.toAcct); });
  flushStockMoves_();
  dbDelete_('_stockmoves', function (m) { return here(m.fromLoc) || here(m.toLoc); });
  dbDelete_('_costs', function (c) { return here(c.location) || !!partners[String(c.partnerId || '')]; });
  dbDelete_('_change', function (c) { return here(c.loc); });
  dbDelete_('_org', function (r) { return here(r.scope) || !!gone[String(r.scope || '')]; });
  dbDelete_('_prices', function (r) { return !!gone[String(r.regionId || '')] || here(r.regionId); });
  dbDelete_('_payouts', function (r) { return !!partners[String(r.partnerId || '')]; });
  dbDelete_('_partners', function (r) { return !!partners[String(r.partnerId)]; });
  dbDelete_('_holders', function (r) { return !!gone[String(r.regionId || '')]; });
  dbDelete_('_shipments', function (r) { return !!ships[String(r.shipId)]; });
  dbDelete_('_events', function (e) { return !!gone[String(e.regionId || '')]; });
  dbDelete_('_regions', function (r) { return !!gone[String(r.regionId)]; });

  // Forget their spreadsheets and half-finished closings.
  Object.keys(gone).forEach(function (id) {
    setMeta_('regionSheetId:' + id, '');
    propDel_(CLOSE_DRAFT_PREFIX + 'region:' + id);
  });
  Object.keys(partners).forEach(function (id) { setMeta_('partnerSheetId:' + id, ''); });
  Object.keys(loc).forEach(function (l) { propDel_(CLOSE_DRAFT_PREFIX + 'event:' + l); });
  _priceMemo = null;
  return Object.keys(gone).length;
}

/* Records that still point at a region that no longer exists — left behind by
   deletions before purgeRegions_ — are removed. Cheap when there are none. */
/* b642 (Gita's practice note, 27 Dec 3:53 PM IST: "Keep the reconcilation gpay screenshots until 2 months after the season is
   closed."): once a season has been closed for 60 days, its Reconcile money screenshots come off the counts (only the rows
   that hold one change) and their ids go back, for the files themselves to be deleted. A season re-opened is a season open:
   nothing goes. Run from the hourly housekeeping, at most once a day; practice only until Gita says (RCSHOT_SWEEP_ON in core.js). */
var RCSHOT_KEEP_DAYS = 60;
function reconShotsExpired_(now) {
  if (!dbHas_('_recon')) return [];
  now = Number(now) || Date.now();
  var old = {}, sea = {};
  objectsOf_('_seasons').forEach(function (s) { var t = s.closedAt ? new Date(s.closedAt).getTime() : NaN; if (!isNaN(t) && now - t > RCSHOT_KEEP_DAYS * 864e5) sea[String(s.seasonId)] = 1; });
  if (!Object.keys(sea).length) return [];
  var regs = {};
  objectsOf_('_regions').forEach(function (r) { if (sea[String(r.seasonId)]) { regs[String(r.regionId)] = 1; if (r.whLoc) old[String(r.whLoc)] = 1; } });
  objectsOf_('_events').forEach(function (e) { if (regs[String(e.regionId)]) old[String(e.eventId)] = 1; });
  var ids = [];
  reconAll_().forEach(function (r) {
    if (r.kind !== 'pay' || !r.files || !old[r.location]) return;
    String(r.files).split(/\s+/).forEach(function (f) { if (f) ids.push(f); });
    dbUpdate_('_recon', { id: r.id }, { files: '' });
  });
  if (ids.length) { cacheClear_(); bumpRev_(); }
  return ids;
}

function purgeOrphans_() {
  var live = {};
  objectsOf_('_regions').forEach(function (r) { live[String(r.regionId)] = 1; });
  var dead = {};
  // (OUTSIDE is not a region: books from beyond the tour, e.g. a printer.)
  var check = function (id) { id = String(id || ''); if (id && id !== OUTSIDE_ORIGIN && !live[id]) dead[id] = 1; };
  shipmentRows_().forEach(function (x) { check(x.fromRegion); check(x.toRegion); });
  objectsOf_('_events').forEach(function (e) { check(e.regionId); });
  objectsOf_('_holders').forEach(function (h) { check(h.regionId); });
  objectsOf_('_partners').forEach(function (pt) { check(pt.regionId); });
  var ids = Object.keys(dead);
  if (ids.length) purgeRegions_(ids);
  // Books left on a shipment whose record is gone (a season deleted before b200).
  var stray = strayShipLocs_();
  var n = Object.keys(stray).length ? dbDelete_('_inventory', function (r) { return !!stray[String(r.location)]; }) : 0;
  if (!ids.length && !n) return 0;
  cacheClear_(); bumpRev_();
  return ids.length + n;
}

/* Shipment places ("sh_…") holding books with no shipment to go with them, or
   only one to or from a region that no longer exists. */
function strayShipLocs_() {
  var live = {};
  shipmentsAll_().forEach(function (x) { live[String(x.shipId)] = 1; });
  var out = {};
  objectsOf_('_inventory').forEach(function (r) {
    var l = String(r.location);
    if (/^sh_/.test(l) && !live[l]) out[l] = 1;
  });
  return out;
}

/** What deleting a region would destroy — shown to the user before they commit. */
/* Impact figures for EVERY region in one pass.

   The per-region version re-read the events, inventory and sales sheets once
   per region, so a three-region tour paid for nine full sheet reads every time
   the app fetched its state — and the app fetches its state after every save.
   One pass over each sheet, results bucketed by region. */
function regionImpacts_() {
  var out = {};
  var ofLoc = {};                       // location -> regionId
  regionsOrdered_().forEach(function (r) {
    out[r.regionId] = { events: 0, sales: 0, books: 0 };
    if (r.whLoc) ofLoc[r.whLoc] = r.regionId;
  });
  objectsOf_('_events').forEach(function (e) {
    var rid = String(e.regionId || '');
    if (!out[rid]) return;
    out[rid].events++;
    ofLoc[String(e.eventId)] = rid;
  });
  objectsOf_('_inventory').forEach(function (r) {
    var rid = ofLoc[String(r.location)];
    if (rid) out[rid].books += Number(r.qty) || 0;
  });
  objectsOf_('_sales').forEach(function (r) {
    var rid = ofLoc[String(r.location)];
    if (rid) out[rid].sales++;
  });
  return out;
}
function regionImpact_(regionId) {
  return regionImpacts_()[String(regionId)] || { events: 0, sales: 0, books: 0 };
}

/** Replace one region's price rows, leaving every other region's alone. */
/* Set the price of one or two titles without disturbing the rest.

   savePrices_ replaces a region's whole price list, which is right when the
   region editor submits every book at once — but would silently wipe every
   other title if used to price a single one. */
function doSetPrices(p) {
  var regionId = String(p.regionId || '');
  if (!regionById_(regionId)) throw new Error('Pick a region.');
  var incoming = p.prices || {};
  var rows = objectsOf_('_prices').map(function (r) {
    return { regionId: String(r.regionId), bookId: String(r.bookId),
             cur: String(r.cur), price: Number(r.price) || 0 };
  });
  Object.keys(incoming).forEach(function (bookId) {
    var row = incoming[bookId] || {};
    Object.keys(row).forEach(function (cur) {
      var amt = Number(row[cur]);
      if (isNaN(amt)) return;
      cur = String(cur).toUpperCase();
      var found = false;
      rows.forEach(function (r) {
        if (r.regionId === regionId && r.bookId === String(bookId) && r.cur === cur) {
          r.price = amt; found = true;
        }
      });
      if (!found) rows.push({ regionId: regionId, bookId: String(bookId), cur: cur, price: amt });
    });
  });
  dbSave_('_prices', rows, ['regionId','bookId','cur','price']);
  _priceMemo = null;
  markDirtyRegions_([regionId]);
}

/* The regions of this season among those asked for: never Global Level, never
   another season's (b386). */
function seasonRegionIds_(list) {
  var sn = activeSeasonId_(), seen = {};
  return (Array.isArray(list) ? list : String(list || '').split(',')).map(function (x) { return String(x).trim(); })
    .filter(function (rid) {
      if (!rid || seen[rid] || rid === HQ_REGION) return false;
      seen[rid] = 1;
      var r = regionById_(rid);
      return !!r && (!r.seasonId || !sn || r.seasonId === sn);
    });
}

/* Prices for a whole season, trickling down to the regions ticked (b386,
   Gita). A price typed for a currency goes to each ticked region that takes
   that currency and carries that title; a blank leaves every region's price as
   it was. One save of the price table, so only the rows that change are
   written. */
function doSetSeasonPrices(p) {
  var rids = seasonRegionIds_(p.regionIds);
  if (!rids.length) throw new Error('Tick at least one region.');
  var incoming = p.prices || {};
  var rows = objectsOf_('_prices').map(function (r) {
    return { regionId: String(r.regionId), bookId: String(r.bookId), cur: String(r.cur), price: Number(r.price) || 0 };
  });
  var at = {};
  rows.forEach(function (r, i) { at[r.regionId + '\u0001' + r.bookId + '\u0001' + r.cur] = i; });
  var changed = {}, n = 0;
  rids.forEach(function (rid) {
    var reg = regionById_(rid), takes = {};
    (reg.currencies || []).forEach(function (c) { takes[String(c).toUpperCase()] = 1; });
    Object.keys(incoming).forEach(function (bookId) {
      if (reg.books && reg.books.length && reg.books.indexOf(String(bookId)) < 0) return;   // not sold there
      var row = incoming[bookId] || {};
      Object.keys(row).forEach(function (cur) {
        var v = row[cur];
        if (v === '' || v === null || v === undefined) return;
        var amt = Number(v);
        cur = String(cur).toUpperCase();
        if (isNaN(amt) || amt < 0 || !takes[cur]) return;
        var k = rid + '\u0001' + String(bookId) + '\u0001' + cur;
        if (at[k] !== undefined) { if (rows[at[k]].price === amt) return; rows[at[k]].price = amt; }
        else { at[k] = rows.length; rows.push({ regionId: rid, bookId: String(bookId), cur: cur, price: amt }); }
        changed[rid] = 1; n++;
      });
    });
  });
  if (n) {
    dbSave_('_prices', rows, ['regionId','bookId','cur','price']);
    _priceMemo = null;
    markDirtyRegions_(Object.keys(changed));
  }
  return { prices: n, regions: Object.keys(changed).length };
}

function savePrices_(regionId, prices) {
  var kept = objectsOf_('_prices')
    .filter(function (r) { return String(r.regionId || '') !== String(regionId); })
    .map(function (r) {
      return { regionId: String(r.regionId), bookId: String(r.bookId),
               cur: String(r.cur), price: Number(r.price) || 0 };
    });
  var mine = [];
  Object.keys(prices || {}).forEach(function (bookId) {
    var row = prices[bookId] || {};
    Object.keys(row).forEach(function (cur) {
      var amt = Number(row[cur]);
      if (isNaN(amt)) return;
      mine.push({ regionId: String(regionId), bookId: String(bookId),
                  cur: String(cur).toUpperCase(), price: amt });
    });
  });
  dbSave_('_prices', kept.concat(mine), ['regionId','bookId','cur','price']);
  _priceMemo = null;
}

function doSetWarehouseName(p) {
  var name = String(p.name || '').trim();
  if (!name) throw new Error('Enter a warehouse name.');
  setMeta_('warehouseName', name);
  markDirtyAll_();
}

/** Absolute counts: "this location now holds exactly N of each." */
/* Shared advisory check for anything that reduces warehouse stock. */
function warnPreorders_(p, loc, items, afterFn, verbs) {
  if (p.override || !isRegionWarehouse_(loc)) return;
  var rmap = reservedMap_(objectsOf_('_sales'));
  var warnings = [];
  (items || []).forEach(function (it) {
    if (!bookById_(String(it.bookId))) return;
    var why = breaksPreorders_(String(it.bookId), afterFn(it), rmap, loc);
    if (why) warnings.push(why);
  });
  if (warnings.length) {
    var one = warnings.length === 1;
    throw new Error('There are currently pre-orders for ' + (one ? 'this book' : 'these books') +
      ' that you would no longer be able to fulfill if you ' + (one ? verbs[0] : verbs[1]) + '. ' +
      warnings.join(' '));
  }
}

function doSetStockBulk(p) {
  var loc = placeOf_(p.location);
  var items = p.items || [];
  var map = loadInvMap_();

  warnPreorders_(p, loc, items, function (it) {
    return Math.max(0, Math.round(Number(it.qty)));
  }, ['set this count', 'set these counts']);
  items.forEach(function (it) {
    var b = bookById_(String(it.bookId));
    if (!b) return;
    var before = getQty_(map, loc, b.id);
    var after = Math.max(0, Math.round(Number(it.qty)));
    setQty_(map, loc, b.id, after);
    stockMoveAppend_({ kind: 'ADJUST', toLoc: loc, bookId: b.id, qty: after - before,
      note: p.note || ('Set to ' + after), toBefore: before, toAfter: after });
  });
  saveInvMap_(map);
  markDirty_(loc);
}

/** Relative counts: "add 12 to what's already there" (negative to remove). */
function doAdjustStockBulk(p, who) {
  if (p.replaces) return editAddStock_(p, who);   // Edit from the Activity Log
  /* Already entered? A save can be sent twice, even hours later (a phone that
     was offline), and the same copies must never be added twice (b569). */
  if (p.movePrefix) {
    var sent = {};
    (p.items || []).forEach(function (it) { sent[p.movePrefix + '_' + String(it.bookId)] = 1; });
    if (objectsOf_('_stockmoves').some(function (m) { return sent[String(m.id)]; })) return;
  }
  var loc = placeOf_(p.location);
  var items = p.items || [];
  var map = loadInvMap_();

  // Validate the whole batch before touching anything.
  items.forEach(function (it) {
    var b = bookById_(String(it.bookId));
    if (!b) return;
    var delta = Math.round(Number(it.delta) || 0);
    if (delta < 0 && getQty_(map, loc, b.id) + delta < 0) {
      throw new Error('Cannot remove ' + Math.abs(delta) + ' × ' + b.name +
        ' — only ' + getQty_(map, loc, b.id) + ' on hand at ' + locLabel_(loc) + '.');
    }
  });

  warnPreorders_(p, loc, items, function (it) {
    return getQty_(map, loc, String(it.bookId)) + Math.round(Number(it.delta) || 0);
  }, ['remove it', 'remove them']);

  var changed = false;
  items.forEach(function (it) {
    var b = bookById_(String(it.bookId));
    if (!b) return;
    var delta = Math.round(Number(it.delta) || 0);
    if (!delta) return;
    var tB = getQty_(map, loc, b.id);
    addQty_(map, loc, b.id, delta);
    stockMoveAppend_({ id: p.movePrefix ? (p.movePrefix + '_' + b.id) : '',
      kind: 'ADJUST', toLoc: loc, bookId: b.id, qty: delta, note: p.note,
      toBefore: tB, toAfter: getQty_(map, loc, b.id) });
    changed = true;
  });
  if (!changed) throw new Error('Nothing to change — enter at least one amount.');
  saveInvMap_(map);
  markDirty_(loc);
  // Stock added here is carried here, and priced like its kind (b328).
  offerTitlesAt_(loc, items.filter(function (it) { return Math.round(Number(it.delta) || 0) > 0; })
    .map(function (it) { return String(it.bookId); }));
}

function doSell(p, who) {
  /* Already recorded? A save can be sent twice — a retry, or a page closed
     before the reply arrived and re-sent on reopening. The sale's own name
     tells us, however much later it comes, so it is never recorded twice. */
  if (p.saleId && (saleIdTaken_(String(p.saleId)) ||
      (!_rebuilding && isDeleted_(String(p.saleId))))) return;
  var loc = placeOf_(p.location);
  var bookId = String(p.bookId);
  var isPreorder = !!p.isPreorder;
  var book = bookById_(bookId);
  if (!book) throw new Error('Unknown book.');

  if (!isPreorder) {
    var map = loadInvMap_();
    var rmap = reservedMap_(objectsOf_('_sales'));
    var onHand = getQty_(map, loc, bookId);
    var held = getReserved_(rmap, loc, bookId);
    // Server-side guard. The page's copy of stock can be up to a poll old, so
    // two devices could both believe they hold the last copy.
    // Physical stock is absolute — you cannot sell a book that is not there.
    if (onHand <= 0) {
      throw new Error('No copies of ' + book.name + ' left at ' + locLabel_(loc) +
        '. Someone else may have just sold it — refresh to see current stock.');
    }
    // b587: copies being exhibited are sold from Exhibition Books, not from the shelf.
    if (!p.exhibitId && dbHas_('_exhibit') && onHand - exhibitOutHere_(loc, bookId).length <= 0) {
      throw new Error('Every ' + book.name + ' at ' + locLabel_(loc) + ' is being exhibited. Sell it from Books \u203A Exhibition Books.');
    }
    // Pre-order holds are advisory. Refuse once, with the reason, so that a page
    // which has not shown the warning cannot quietly break a promise.
    if (!p.override && isRegionWarehouse_(loc) && held > 0) {
      var why = breaksPreorders_(bookId, onHand - 1, rmap, loc);
      if (why) {
        throw new Error('There are currently pre-orders for this book that you would no longer ' +
          'be able to fulfill if you sell it. ' + why);
      }
    }
    addQty_(map, loc, bookId, -1);
    saveInvMap_(map);
  }

  /* A pre-order for a title this region does not carry (b218: "Pre-Orders
     (Unlisted Titles)" offers the whole catalogue) switches it on here, as
     ordering a hidden title puts it back on the shelf: someone here wants it,
     so it belongs on the region's list, its shelf, its totals and its sheet.
     Part of the sale itself, so a sales link may do it too. */
  if (isPreorder) offerTitleInRegion_(loc, bookId);

  var exSaleId = exhibitSold_(p, loc, bookId, isPreorder);   // b587: a sale of a copy being exhibited
  var newId = appendSale_({
    saleId: p.saleId || exSaleId,   // the app's own name for it, if it gave one
    soldBy: p.by, soldById: _meEmail,
    changeamt: p.changeamt, changecur: p.changecur,
    disc: p.disc,
    location: loc,
    type: isPreorder ? 'PREORDER' : 'SALE',
    bookId: bookId,
    qty: 1,
    legs: p.legs || [],
    pending: !!p.pending,
    dueamt: p.dueamt, duecur: p.duecur,
    name: p.name, phone: p.phone, comments: p.comments,
    ts: p.ts,
    usdActual: p.usdActual,
    // Another region asked to deliver it — one that exists, is not this one, and has a copy.
    fulfilBy: (isPreorder && p.fulfilBy) ? (assertMayAskRegion_(who || { role: 'admin' }), checkCanFulfill_(String(p.fulfilBy), bookId, loc)) : ''
  });
  if (p.withRasika) rasikaSync_(newId, true, p.by);   // b620
  markDirty_(loc);
}

/**
 * Several books bought together in one transaction.
 *
 * On disk this is genuinely several sales — one row per book, so every existing
 * consumer (sold counts, stock, the sheet's per-book logs) works untouched. What
 * ties them together is a shared `bundle` id; the app groups rows sharing it into
 * a single "N Books" line, and the sheet stamps each row's comment "N book sale".
 *
 * The one payment is split across the books in proportion to their list price,
 * with any rounding remainder landing on the first book, so the parts always sum
 * back to exactly what was taken.
 */
function doSellBundle(p) {
  // Already recorded under this name (a resend)? Then there is nothing to do.
  if (p.keepBundleId &&
      (bundleIdTaken_(String(p.keepBundleId)) ||
       (!_rebuilding && isDeleted_(String(p.keepBundleId))))) return;
  var loc = placeOf_(p.location);

  // New format: items = [{bookId, pre}] — one entry per copy, each flagged buy
  // or pre-order, so a single transaction can mix the two. The old bookIds/
  // isPreorder format is still accepted for safety.
  var items = p.items;
  if (!items || !items.length) {
    items = (p.bookIds || []).map(function (id) {
      return { bookId: String(id), pre: !!p.isPreorder };
    });
  }
  items = items.map(function (it) {
    var b = bookById_(String(it.bookId));
    if (!b) throw new Error('Unknown book in the selection.');
    return { bookId: b.id, pre: !!it.pre, book: b };
  });
  var extraDon = extraDon_(p);
  if (items.length < (extraDon > 0 ? 1 : 2)) throw new Error('A multiple-book transaction needs at least two books.');

  // --- stock checks up front (only the BUY copies draw down stock) ---
  var map = loadInvMap_();
  var rmap = reservedMap_(objectsOf_('_sales'));
  var need = {};
  items.forEach(function (it) { if (!it.pre) need[it.bookId] = (need[it.bookId] || 0) + 1; });
  Object.keys(need).forEach(function (id) {
    var b = bookById_(id);
    var onHand = getQty_(map, loc, id);
    if (onHand < need[id]) {
      throw new Error('Only ' + onHand + ' \u00d7 ' + b.name + ' at ' + locLabel_(loc) +
        ', but the sale needs ' + need[id] + '. Nothing was recorded.');
    }
    if (!p.override && isRegionWarehouse_(loc)) {
      var why = breaksPreorders_(id, onHand - need[id], rmap, loc);
      if (why) {
        throw new Error('There are currently pre-orders for these books that you would no ' +
          'longer be able to fulfill if you sell them. ' + why);
      }
    }
  });
  items.forEach(function (it) { if (!it.pre) addQty_(map, loc, it.bookId, -1); });
  saveInvMap_(map);

  var sp = bundleSplit_(p, items, loc), perItem = sp.perItem, donLegs = sp.donLegs;

  var bundleId = String(p.keepBundleId || '') || ('B' + Utilities.getUuid().slice(0, 7));
  /* The app now names a new transaction itself, so that what it shows and what
     is stored carry the same id from the first moment. The one thing that must
     never happen is two sales sharing an id — that would fuse them — so a
     fresh sale naming an id already in use is given a new one instead. */

  var n = items.length;
  var noteBase = n + ' book sale';   // one label for the whole transaction
  var usdParts = splitUsdActual_(usdActualIn_(p.usdActual), donLegs.length ? perItem.concat([donLegs]) : perItem);

  // A discount on the whole sale (b613), shared over its books by price, so each book's price less its share is what it brought in.
  var discs = splitDisc_(p.disc, sp.weights);
  items.forEach(function (it, i) {
    appendSale_({
      // Members are named from their transaction, so the app knows each one's
      // id without waiting to be told.
      saleId: bundleId + '_' + i,
      soldBy: p.by, soldById: _meEmail,
      // Change owed belongs to the transaction, not to each book in it, so it
      // rides on the first line and the bundle reports it once.
      changeamt: i === 0 ? p.changeamt : 0,
      changecur: i === 0 ? p.changecur : '',
      disc: discs[i],
      location: loc,
      type: it.pre ? 'PREORDER' : 'SALE',
      bookId: it.bookId,
      qty: 1,
      ts: p.ts,                       // undefined = now
      legs: perItem[i],
      pending: !!p.pending,
      dueamt: i === 0 ? sp.bookDue : 0,
      duecur: i === 0 && sp.bookDue > 0 ? p.duecur : '',
      name: p.name, phone: p.phone,
      comments: p.comments ? (noteBase + ' \u00b7 ' + p.comments) : noteBase,
      bundle: bundleId,
      usdActual: usdParts[i]
    });
  });
  // The extra paid, as a donation in the same transaction (b371).
  if (donLegs.length) {
    appendSale_({
      saleId: bundleId + (p.extraShip ? '_s' : '_d'),   // b642: _s = what the buyer paid for shipping
      soldBy: p.by, soldById: _meEmail,
      location: loc, type: 'DONATION', bookId: '', qty: 0, ts: p.ts,
      legs: donLegs, pending: !!p.pending, dueamt: sp.donDue, duecur: sp.donDue > 0 ? p.duecur : '',
      name: p.name, phone: p.phone,
      comments: 'Extra paid on a ' + noteBase + (p.extraShip ? ', paid by the buyer for shipping' : ', counted as a donation'),
      bundle: bundleId,
      usdActual: usdParts[items.length]
    });
  }
  markDirty_(loc);
  if (p.withRasika) rasikaSync_(bundleId, true, p.by);   // b620
}
/* The one payment of a multiple-book sale, shared over its copies (items: [{ book }]), with the extra over the price
   taken off as its own legs (donLegs) and its own part of a balance still owed (donDue). Used by a new sale and an edit. */
function bundleSplit_(p, items, loc) {
  /* --- split the one payment across every copy ---

     Proportional to what each book costs IN THE CURRENCY PAID. Weighting by the
     USD figure gave each title the wrong share whenever local prices were not
     in the same proportion: the transaction total came out right, but the money
     credited to each title did not. */
  var legs = normalizeLegs_(p.legs || []);
  /* Paid more than the books cost (b371, Gita: "someone paid 13000 for 6 books
     using UPI. The total should've been 12900… I want to keep the UPI entry as
     13000, but I want the numbers to show 12900 for the books and then 100 as
     donation"). The extra comes off each payment in proportion and becomes a
     donation inside the same transaction, so the transaction still totals what
     was paid (and the UPI screenshots still match it). */
  var donLegs = [], due = p.pending ? 0 : Math.max(0, Number(p.dueamt) || 0), donDue = 0, extraDon = extraDon_(p);
  if (extraDon > 0) {
    var paidTot = legs.reduce(function (t, l) { return t + (Number(l.amt) || 0); }, 0);
    if (!(paidTot + due > extraDon)) throw new Error(p.extraShip ? 'The extra paid for shipping must be less than what was paid.' : 'The extra counted as a donation must be less than what was paid.');
    var curSeen = {}; legs.forEach(function (l) { if (Number(l.amt) > 0) curSeen[l.cur] = 1; });
    if (due > 0) curSeen[String(p.duecur || '')] = 1;
    if (Object.keys(curSeen).length > 1) throw new Error('An extra donation can only be split from payments in one currency.');
    /* b676: a part payment goes to the books first, so the extra comes off what is still owed, then off what was paid. */
    donDue = round2_(Math.min(extraDon, due));
    var fromPaid = round2_(extraDon - donDue), left = fromPaid;
    if (!(fromPaid > 0)) donLegs.push({ type: legs[0].type, cur: legs[0].cur, amt: 0 });
    else legs = legs.map(function (l, i) {
      var cut = i === legs.length - 1 ? round2_(left) : round2_(fromPaid * (Number(l.amt) || 0) / paidTot);
      left -= cut;
      if (cut > 0) donLegs.push({ type: l.type, cur: l.cur, amt: cut });
      return { type: l.type, cur: l.cur, amt: round2_((Number(l.amt) || 0) - cut) };
    });
  }
  var payCur = (legs[0] && legs[0].cur) || 'USD';
  // At an event with its own prices, those are what the buyer was asked (b225).
  var weights = items.map(function (it) {
    return Number(priceAtLoc_(loc, it.book.id, payCur)) || Number(it.book.usd) || 1;
  });
  var wSum = weights.reduce(function (a, c) { return a + c; }, 0) || items.length;
  var perItem = items.map(function () { return []; });
  legs.forEach(function (leg) {
    var running = 0;
    for (var i = 1; i < items.length; i++) {
      var share = Math.round((leg.amt * weights[i] / wSum) * 100) / 100;
      perItem[i].push({ type: leg.type, cur: leg.cur, amt: share });
      running += share;
    }
    perItem[0].push({ type: leg.type, cur: leg.cur, amt: Math.round((leg.amt - running) * 100) / 100 });
  });
  return { legs: legs, perItem: perItem, weights: weights, donLegs: donLegs, donDue: donDue, bookDue: round2_(due - donDue) };
}
/* A multiple-book sale's discount over its copies, by weight; the parts always add up to it (b613). */
function splitDisc_(disc, weights) {
  disc = Number(discIn_(disc)) || 0;
  var sum = weights.reduce(function (a, c) { return a + c; }, 0) || 1, cum = 0, had = 0;
  return weights.map(function (w) { cum += w; var upTo = round2_(disc * cum / sum), part = round2_(upTo - had); had = upTo; return part; });
}
/* b642 (Gita chose 27 Dec 2026, 6:04 PM IST: "Its own line: Shipping paid by buyer"): the extra over the books' price on a
   sale shipped to its buyer. A DONATION row named _s: its money is counted, but not as books or a donation. */
function isShipFee_(s) { return !!s && String(s.type) === 'DONATION' && /_s$/.test(String(s.saleId || '')); }
/* The extra over the books' price, kept as a donation (b371) or the buyer's shipping (b642); b676 (Gita, 28 Dec 2026:
   "these should always fire when it is their time to fire"): with the payment still pending too. */
function extraDon_(p) {
  var n = Math.round((Number(p && p.extraDon) || 0) * 100) / 100;
  return n > 0 ? n : 0;
}

/* Fan a bundle action out over its member rows. Each member is a normal sale,
   so these just reuse the single-row handlers, then rebuild once. */
/** Is this transaction id already in use? (Unlike bundleMembers_, never throws.) */
function bundleIdTaken_(id) {
  var rows = objectsOf_('_sales');
  for (var i = 0; i < rows.length; i++) if (String(rows[i].bundle) === String(id)) return true;
  return false;
}

function bundleMembers_(bundle) {
  var out = [];
  objectsOf_('_sales').forEach(function (s) { if (String(s.bundle) === String(bundle)) out.push(s); });
  if (!out.length) throw new Error('That transaction is no longer in the log.');
  return out;
}

/* Editing a multi-book transaction, in place.
   b676 (Gita's rule, 28 Dec 2026: "When I change information, only the information I changed is updated. Nothing else is
   duplicated, recreated, or deleted. Just what changes, changes."): it used to delete every row and write them all again.
   A copy still in the sale keeps its own row, a copy taken off goes back to its shelf, a copy added gets a new row, and
   the payment is shared out again only when the payment or the books changed. Everything that can refuse the edit is
   checked before anything is written. */
function doEditBundle(p) {
  var all = bundleMembers_(p.bundle), bundle = String(p.bundle), loc = placeOf_(p.location);
  var isDon = function (m) { return String(m.type) === 'DONATION'; };
  var books = all.filter(function (m) { return !isDon(m); }), extras = all.filter(isDon);
  p._oneOk = books.length === 1;                 // one book with its shipping or donation: the extra may go, the book stays
  validateBundle_(p);
  var items = p.items.map(function (it) { return { pre: !!it.pre, book: bookById_(String(it.bookId)) }; });

  // Each chosen copy keeps the row it already has.
  var pool = books.slice(), fresh = [], rows = [];
  items.forEach(function (it, i) {
    for (var k = 0; k < pool.length; k++) {
      var m = pool[k], waits = String(m.type) === 'PREORDER' && !isDelivered_(m);
      if (String(m.bookId) === it.book.id && waits === it.pre && String(m.location) === loc) { rows[i] = m; pool.splice(k, 1); return; }
    }
    fresh.push(i);
  });
  var sameBooks = !fresh.length && !pool.length;
  var need = {}, map = loadInvMap_();
  fresh.forEach(function (i) { if (!items[i].pre) need[items[i].book.id] = (need[items[i].book.id] || 0) + 1; });
  Object.keys(need).forEach(function (id) {
    var have = getQty_(map, loc, id) + pool.filter(function (m) { return String(m.bookId) === id && restoreLocOf_(m) === loc; }).length;
    if (need[id] > have && need[id] > have + reconSpare_(loc, id))      // b595: an edit where the stock is below 0
      throw new Error('Only ' + have + ' \u00d7 ' + bookName_(id) + ' available at ' + locLabel_(loc) + ', but the transaction needs ' + need[id] + ' more. Nothing was changed.');
  });

  // What changed about the money?
  var sumLegs = function (list) { var o = {}; list.forEach(function (l) { if (l.amt || l.type === 'Gift') { var k = l.type + '|' + (l.type === 'Gift' ? '' : l.cur); o[k] = round2_((o[k] || 0) + (Number(l.amt) || 0)); } }); return o; };
  var had = []; all.forEach(function (m) { eachLeg_(m, function (l) { had.push(l); }); });
  var a = sumLegs(had), b = sumLegs(normalizeLegs_(p.legs)), sum = function (list, f) { return round2_(list.reduce(function (t, m) { return t + f(m); }, 0)); };
  var pending = !!p.pending, due = pending ? 0 : Math.max(0, Number(p.dueamt) || 0), extra = extraDon_(p);
  var owing = all.filter(function (m) { return dueAmt_(m) > 0; });
  var extraWas = sum(extras, function (m) { var t = dueAmt_(m); eachLeg_(m, function (l) { t += l.amt; }); return t; });
  var sameMoney = sameBooks && Object.keys(a).length === Object.keys(b).length && Object.keys(a).every(function (k) { return a[k] === b[k]; }) &&
    all.some(pendingFlag_) === pending && sum(owing, dueAmt_) === round2_(due) && (!due || dueCur_(owing[0]) === String(p.duecur || '')) &&
    extraWas === extra && (!extra || extras.some(function (m) { return isShipFee_(m) === !!p.extraShip; }));
  var discWas = sum(books, function (m) { return Number(m.disc) || 0; });
  if (p.disc === undefined) p.disc = discWas;      // so does a discount (b613)
  var sameDisc = sameBooks && discWas === (Number(discIn_(p.disc)) || 0);
  var sp = bundleSplit_(p, items, loc), discs = splitDisc_(p.disc, sp.weights);
  // The dollars received survive an edit that does not speak to them.
  var usdHad = all.filter(function (m) { return usdActualIn_(m.usdActual) !== ''; });
  var usd = p.usdActual !== undefined ? usdActualIn_(p.usdActual) : usdHad.length ? sum(usdHad, function (m) { return Number(m.usdActual) || 0; }) : '';
  var usdParts = splitUsdActual_(usd, sp.donLegs.length ? sp.perItem.concat([sp.donLegs]) : sp.perItem);

  // Whoever made the sale still made it (b223), and never the editor in place of a seller nobody recorded (b258).
  var seller = all.filter(function (m) { return m.soldBy || m.soldById; })[0] || all[0];
  var keep = { by: String(seller.soldBy || ''), id: String(seller.soldById || '') };
  var note = editedByNote_(p.by, keep, String((all.filter(function (m) { return m.editedBy; })[0] || {}).editedBy || ''));
  var tsWas = all.reduce(function (min, m) { var t = m.ts ? new Date(m.ts).getTime() : Infinity; return t < min ? t : min; }, Infinity);
  var ts = p.ts ? new Date(p.ts) : tsWas === Infinity ? new Date() : new Date(tsWas), newTs = !!p.ts && ts.getTime() !== tsWas;
  var typed = p.comments === undefined ? null : String(p.comments || '').trim(), n = items.length;
  var noteOf = function (old) {
    var head = /^\d+ book (sale|pre-order)( · )?/, bare = String(old || ''), was = bare.replace(head, '').trim(), now = typed === null ? was : typed;
    if (now === was && n === books.length) return bare;
    return n === 1 && !head.test(bare) ? now : n + ' book sale' + (now ? ' \u00b7 ' + now : '');
  };
  var moneyOf = function (legs, dueamt, usdPart) {
    legs = normalizeLegs_(legs);
    return { p1type: legs[0].type, p1cur: legs[0].cur, p1amt: legs[0].amt, p2type: legs[1] ? legs[1].type : '', p2cur: legs[1] ? legs[1].cur : '',
      p2amt: legs[1] ? legs[1].amt : 0, pmore: pmoreJson_(legs), pending: pending, paid: !pending && !(dueamt > 0),
      dueamt: dueamt, duecur: dueamt > 0 ? String(p.duecur || '') : '', usdActual: usdPart };
  };
  var kept = rows.filter(Boolean), lead = function (f) { var hit = kept.filter(f)[0]; return hit ? rows.indexOf(hit) : 0; };
  var dueAt = lead(function (m) { return dueAmt_(m) > 0; }), chgAt = lead(function (m) { return Number(m.changeamt) > 0; });
  dbAddCols_('_sales', SALES_HEADERS);
  // Only the fields that differ are written; the note of who edited goes on the rows that changed.
  var wrote = false, put = function (m, set) {
    if (newTs) set.ts = ts;
    if (p.name !== undefined) set.name = p.name || '';
    if (p.phone !== undefined) set.phone = p.phone || '';
    if (pending && m.payPlace) set.payPlace = '';   // b647: not paid any more
    if (!Object.keys(set).some(function (k) { return !dbSame_(m[k], set[k]); })) return;
    set.editedBy = note; wrote = true;
    dbUpdate_('_sales', firstOnly_({ saleId: String(m.saleId) }), set);
  };

  // Copies taken off the sale go back where they came from; these deletions are part of the edit.
  var takeOff = function (m) { var before = _rebuilding; _rebuilding = true; try { doDeleteSale({ saleId: String(m.saleId) }); } finally { _rebuilding = before; } };
  pool.forEach(takeOff);
  if (Object.keys(need).length) {
    map = loadInvMap_();
    Object.keys(need).forEach(function (id) { addQty_(map, loc, id, -need[id]); });
    saveInvMap_(map);
  }
  var used = {}, next = 0; all.forEach(function (m) { used[String(m.saleId)] = 1; });
  items.forEach(function (it, i) {
    var m = rows[i], dueamt = i === dueAt ? sp.bookDue : 0;
    if (m) {
      var set = sameMoney ? {} : moneyOf(sp.perItem[i], dueamt, usdParts[i]);
      if (!sameDisc) set.disc = discIn_(discs[i]);
      if (p.changeamt !== undefined) { var chg = i === chgAt ? Number(p.changeamt) || 0 : 0;
        if (chg !== (Number(m.changeamt) || 0)) set.changeamt = chg;
        if (chg > 0 || set.changeamt === 0) set.changecur = chg > 0 ? String(p.changecur || '') : ''; }
      set.comments = noteOf(m.comments);
      put(m, set);
      return;
    }
    while (used[bundle + '_' + next]) next++;
    used[bundle + '_' + next] = 1; wrote = true;
    appendSale_({ saleId: bundle + '_' + next, soldBy: keep.by, soldById: keep.id, editedBy: note, location: loc,
      type: it.pre ? 'PREORDER' : 'SALE', bookId: it.book.id, qty: 1, ts: ts, legs: sp.perItem[i], pending: pending,
      dueamt: dueamt, duecur: dueamt > 0 ? p.duecur : '', disc: discs[i], usdActual: usdParts[i], bundle: bundle,
      changeamt: i === chgAt ? p.changeamt : 0, changecur: i === chgAt ? p.changecur : '',
      name: p.name !== undefined ? p.name : books[0].name, phone: p.phone !== undefined ? p.phone : books[0].phone,
      comments: noteOf(books[0].comments) });
  });
  // The extra: its own row stays, changes its amount, or goes.
  if (sameMoney) extras.forEach(function (m) { put(m, {}); });
  else {
    var mine = extra > 0 ? extras.filter(function (m) { return isShipFee_(m) === !!p.extraShip; })[0] : null;
    extras.forEach(function (m) { if (m !== mine) takeOff(m); });
    if (mine) put(mine, moneyOf(sp.donLegs, sp.donDue, usdParts[n]));
    else if (extra > 0) appendSale_({ saleId: bundle + (p.extraShip ? '_s' : '_d'), soldBy: keep.by, soldById: keep.id, editedBy: note,
      location: loc, type: 'DONATION', bookId: '', qty: 0, ts: ts, legs: sp.donLegs, pending: pending, dueamt: sp.donDue, duecur: sp.donDue > 0 ? p.duecur : '',
      usdActual: usdParts[n], bundle: bundle, name: p.name !== undefined ? p.name : books[0].name, phone: p.phone !== undefined ? p.phone : books[0].phone,
      comments: 'Extra paid on a ' + n + ' book sale' + (p.extraShip ? ', paid by the buyer for shipping' : ', counted as a donation') });
  }
  // Only a copy or the extra was taken off: the sale still says who edited it.
  if (!wrote && (pool.length || extras.length && !extra) && kept[0]) dbUpdate_('_sales', firstOnly_({ saleId: String(kept[0].saleId) }), { editedBy: note });
  markDirty_(loc);
  rasikaSync_(bundle, p.withRasika, p.by);   // b620
}

/* The note on an edited sale (b258): who edited it, when that was someone
   other than the seller. The seller editing their own sale leaves any earlier
   note as it was. */
function editedByNote_(by, seller, before) {
  by = String(by || '').trim();
  var mine = (_meEmail && seller.id) ? _meEmail === seller.id : (!!by && by === seller.by);
  return (by && !mine) ? by.slice(0, 40) : String(before || '');
}

/** The same guards doSellBundle applies, run before an edit changes anything. */
function validateBundle_(p) {
  var items = p.items || [];
  if (items.length < (extraDon_(p) > 0 || p._oneOk ? 1 : 2)) throw new Error('A multiple-book transaction needs at least two books.');
  items.forEach(function (it) {
    if (!it || !it.bookId || !bookById_(String(it.bookId)))
      throw new Error('One of those titles is no longer in the catalog.');
  });
}

function doDeleteBundle(p) {
  var members = bundleMembers_(p.bundle);
  members.forEach(function (m) { doDeleteSale({ saleId: String(m.saleId), poBack: p.poBack }); });
}

function doMarkPaidBundle(p) {
  var members = bundleMembers_(p.bundle);
  members.forEach(function (m) { doMarkPaid({ saleId: String(m.saleId), payType: p.payType, setType: p.setType, payLoc: p.payLoc }); });
}
/* The stand-in type a pending sale carries until it is paid (b372). */
var PENDING_TYPE_ = 'Pending';

function doMarkDeliveredBundle(p) {
  var members = bundleMembers_(p.bundle);
  // Deliver each undelivered pre-order in the bundle from the chosen source.
  members.forEach(function (m) {
    if (String(m.type) === 'PREORDER' && !isDelivered_(m)) {
      doMarkDelivered({ saleId: String(m.saleId), fromStock: !!p.fromStock, fromLoc: p.fromLoc });
    }
  });
}

/* b576 (Gita, 24 Dec 2026: "When I click "deliver" on an unpaid pre-order, it should automatically ask me for payment
   type, instead of me having to click twice."): the type chosen on Deliver marks it paid in the same save, so it is one
   line in the Activity Log and one ↶. No type (not paid yet) leaves it pending. */
function payOnDeliver_(p) {
  var t = String(p.payType || '').trim();
  if (!t) return;
  (p.bundle ? bundleMembers_(p.bundle) : objectsOf_('_sales').filter(function (s) { return String(s.saleId) === String(p.saleId); }))
    .forEach(function (s) { if (pendingFlag_(s)) doMarkPaid({ saleId: String(s.saleId), payType: t, payLoc: p.payLoc }); });
}

/* ---- Cash already with Rasika (b620, practice first) ----
   Gita, 27 Dec 2026, 9:14 AM IST: "Sometimes I log a sale or donation on behalf of Rasika, there needs to be an option in
   specialized sales when cash is selected that says, "Already with Rasika"". The sale stays where it was made; its cash
   is one movement a currency from there to Rasika, tied to the sale (changeRef: the sale, or the whole transaction), so
   an edit, a delete or an undo of the sale takes its cash along. on: true, false, or undefined for "as it was". */
function rasikaSync_(key, on, by) {
  key = String(key || ''); if (!key || !dbHas_('_cash')) return;
  var had = objectsOf_('_cash').filter(function (c) { return String(c.purpose || '') === 'RASIKA' && String(c.changeRef || '') === key; });
  if (on === undefined || on === null) on = had.length > 0;
  if (!on && !had.length) return;
  var need = {}, first = null;
  if (on) objectsOf_('_sales').forEach(function (x) {
    if ((String(x.bundle || '') || String(x.saleId)) !== key || !received_(x)) return;
    eachLeg_(x, function (leg) {
      if (leg.type !== 'Cash' || !(Number(leg.amt) > 0)) return;
      first = first || x; var k = String(x.location) + '|' + leg.cur; need[k] = round2_((need[k] || 0) + Number(leg.amt)); });
  });
  // Only what changed is written.
  var drop = {}, n = 0;
  had.forEach(function (c) { var k = String(c.fromAcct) + '|' + String(c.cur);
    if (need[k] !== undefined && Math.abs(need[k] - Number(c.amt)) < 0.005) delete need[k]; else { drop[String(c.id)] = 1; n++; } });
  if (n) dbDelete_('_cash', function (c) { return !!drop[String(c.id)]; });
  Object.keys(need).forEach(function (k) {
    var at = k.split('|'), have = cashBalance_(at[0], at[1]);
    if (need[k] > have + 0.005 && !had.length) throw new Error(locLabel_(at[0]) + ' only has ' + fmtMoney_(have, at[1]) + ' in cash, so this sale\u2019s cash was already moved on.');
    dbAddCols_('_cash', CASH_HEADERS);
    var row = { id: 'RK' + Utilities.getUuid().slice(0, 8), ts: first.ts ? new Date(first.ts) : new Date(), kind: 'MOVE', fromAcct: at[0], toAcct: 'BANK',
      cur: at[1], amt: need[k], note: 'Already with Rasika', by: String(by || _cashBy || ''), changeAmt: 0, changeIds: '', changeRef: key,
      purpose: 'RASIKA', ofId: String(first.soldById || '').toLowerCase().slice(0, 200) };
    dbInsert_('_cash', row);
    markDirty_(at[0]);
  });
  markDirtyAll_();
}

function doDonate(p) {
  if (p.saleId && (saleIdTaken_(String(p.saleId)) ||
      (!_rebuilding && isDeleted_(String(p.saleId))))) return;   // already recorded
  var loc = placeOf_(p.location);
  /* b666 (Gita, practice Build Note 28 Dec 2026: "Rather than two sales boxes, it should show just one sales box, and show up like
     mixed sale. 2500 + 300 shipping."): the extra taken off an edited sale (b645) joins that sale's transaction, as a new sale's
     extra already does; a single sale becomes a transaction under its own id. One more row written, the sale's. */
  var bun = '';
  if (p.joinSale) {
    var hit = saleRowById_(String(p.joinSale)), par = hit && hit.o;
    if (par && String(par.type) !== 'DONATION') {
      bun = String(par.bundle || '') || String(par.saleId);
      if (!par.bundle) dbUpdate_('_sales', function (o) { return String(o.saleId) === String(par.saleId); }, { bundle: bun });
    }
  }
  var newId = appendSale_({
    bundle: bun,
    saleId: p.saleId,               // the app's own name for it, if it gave one
    soldBy: p.by, soldById: _meEmail,
    changeamt: p.changeamt, changecur: p.changecur,
    location: loc, type: 'DONATION', bookId: '', qty: 0,
    legs: p.legs || [], pending: !!p.pending,
    dueamt: p.dueamt, duecur: p.duecur,
    name: p.name, phone: p.phone, comments: p.comments,
    ts: p.ts
  });
  if (p.withRasika) rasikaSync_(newId, true, p.by);   // b620
  markDirty_(loc);
}

/**
 * Uncategorized sales (b293, practice first; Gita): money taken for books
 * without knowing which titles. One row of type UNCAT with no title: qty is
 * how many books (counted as Big Books sold), est says that number is an
 * estimate. Nothing comes off a shelf. editId replaces an earlier one in place.
 */
function doUncatSale(p) {
  var loc = placeOf_(p.location);
  var n = Math.floor(Number(p.qty) || 0);
  var a = Math.floor(Number(p.aqty) || 0);
  if (n < 0 || n > 100000 || a < 0 || a > 100000) throw new Error('How many books were sold?');
  var legs = normalizeLegs_(p.legs);
  if (!legs.some(function (l) { return Number(l.amt) > 0; })) throw new Error('Enter the total taken.');
  var editId = String(p.editId || '');
  if (editId) {
    var old = objectsOf_('_sales').filter(function (s) { return String(s.saleId) === editId; })[0];
    if (!old || String(old.type) !== 'UNCAT') throw new Error('That record is no longer there. Refresh to see the latest.');
    dbAddCols_('_sales', SALES_HEADERS);
    /* The same line, with only what was changed (Gita, 28 Dec 2026: "Just what changes, changes."). */
    var set = { qty: n, aqty: a || '', est: p.est ? 'TRUE' : '', comments: String(p.comments || '') };
    if (p.aest !== undefined) set.aest = p.aest ? 'TRUE' : 'FALSE';
    if (p.ts) set.ts = new Date(p.ts);
    [0, 1].forEach(function (i) { var l = legs[i] || { type: '', cur: '', amt: 0 }, k = 'p' + (i + 1); set[k + 'type'] = l.type; set[k + 'cur'] = l.cur; set[k + 'amt'] = l.amt; });
    set.pmore = pmoreJson_(legs);
    var norm = function (v) { return v === undefined || v === null ? '' : v instanceof Date ? v.getTime() : String(v); };
    Object.keys(set).forEach(function (k) { if (norm(old[k]) === norm(set[k]) || (norm(old[k]) === '' && (set[k] === 0 || (k === 'aest' && set[k] === 'FALSE' && !old.aest && !a)))) delete set[k]; });
    if (!Object.keys(set).length) return;
    set.editedBy = editedByNote_(p.by, { by: old.soldBy, id: String(old.soldById || '') }, old.editedBy);
    sheetMemoClear_();
    dbUpdate_('_sales', firstOnly_({ saleId: editId }), set);
    markDirty_(String(old.location));
    return;
  }
  if (p.saleId && (saleIdTaken_(String(p.saleId)) ||
      (!_rebuilding && isDeleted_(String(p.saleId))))) return;   // already recorded
  appendSale_({ saleId: p.saleId, soldBy: p.by, soldById: _meEmail, location: loc, type: 'UNCAT',
    bookId: '', qty: n, aqty: a, legs: legs, est: !!p.est,
    aest: p.aest === undefined ? undefined : !!p.aest, comments: p.comments, ts: p.ts });
  markDirty_(loc);
}

/**
 * A sales spreadsheet uploaded into one place (b288, practice first).
 *
 * The page has already read the file, matched its titles and payment types,
 * and left out what was not wanted; each row arrives as a sale, a pre-order or
 * a donation with its own id. Stock is checked for the whole file before
 * anything is written, so a file either goes in whole or not at all. Each row
 * is then recorded exactly as if it had been entered by hand, and a resend
 * changes nothing (every row's id is remembered).
 */
function doImportSales(p) {
  var loc = placeOf_(p.location);
  var rows = (p.rows || []).filter(function (r) { return r && r.saleId; });
  if (!rows.length) throw new Error('There is nothing to upload.');
  if (rows.length > 2000) throw new Error('That is more rows than one upload can take (2000).');
  var fresh = rows.filter(function (r) {
    return !saleIdTaken_(String(r.saleId)) && (_rebuilding || !isDeleted_(String(r.saleId)));
  });
  var need = {};
  fresh.forEach(function (r) {
    if (r.kind === 'donation') return;
    if (!bookById_(String(r.bookId))) throw new Error('A title in the file is no longer in the catalogue. Check the titles again.');
    if (r.kind === 'sale') need[r.bookId] = (need[r.bookId] || 0) + 1;
  });
  var map = loadInvMap_(), short = [];
  Object.keys(need).forEach(function (b) {
    var have = getQty_(map, loc, b);
    if (have < need[b]) short.push(bookName_(b) + ': ' + need[b] + ' sold, ' + Math.max(0, have) + ' on hand');
  });
  if (short.length) {
    throw new Error('Not enough copies at ' + locLabel_(loc) + ' for every sale in the file (' + short.join('; ') +
      '). Add or transfer the stock first, then upload again.');
  }
  fresh.forEach(function (r) {
    var q = { saleId: r.saleId, location: loc, legs: r.legs || [], name: r.name, phone: r.phone,
              comments: r.comments, ts: r.ts, by: p.by, override: true };
    if (r.kind === 'donation') doDonate(q);
    else doSell(Object.assign(q, { bookId: r.bookId, isPreorder: r.kind === 'preorder' }));
  });
  return rows.map(function (r) { return String(r.saleId); });
}

/** Is this sale id already in the log? */
function saleIdTaken_(id) {
  var rows = objectsOf_('_sales');
  for (var i = 0; i < rows.length; i++) if (String(rows[i].saleId) === String(id)) return true;
  return false;
}

function appendSale_(o) {
  sheetMemoClear_();
  var legs = normalizeLegs_(o.legs);
  var pending = !!o.pending;
  /* The app may name a sale itself, so the id on screen and the id stored are
     the same from the first moment — which is what lets a sale be edited
     before its save has even come back. A supplied id is only adopted if it is
     free: two sales must never share one. */
  var wanted = String(o.saleId || '').replace(/[^A-Za-z0-9_\-]/g, '').slice(0, 40);
  if (wanted && !_rebuilding && isDeleted_(wanted)) return wanted;   // deleted on purpose
  if (wanted && saleIdTaken_(wanted)) wanted = '';
  var row = {
    saleId: wanted || Utilities.getUuid().slice(0, 8),
    ts: o.ts ? new Date(o.ts) : new Date(),
    // Who recorded it. Self-declared on a share link, so it's a trail to follow
    // up, not proof — but it answers "who should I ask about this?".
    soldBy: String(o.soldBy || '').trim().slice(0, 40),
    soldById: String(o.soldById || '').slice(0, 120),
    editedBy: String(o.editedBy || '').trim().slice(0, 40),
    /* The reverse of a pending payment: they handed over more than the price
       and we could not break it, so we owe them the difference. */
    changeamt: Number(o.changeamt) || 0,
    changecur: String(o.changecur || ''),
    location: o.location,
    type: o.type,
    bookId: o.bookId || '',
    qty: o.qty || 0,
    p1type: legs[0] ? legs[0].type : '',
    p1cur:  legs[0] ? legs[0].cur  : '',
    p1amt:  legs[0] ? legs[0].amt  : 0,
    p2type: legs[1] ? legs[1].type : '',
    p2cur:  legs[1] ? legs[1].cur  : '',
    p2amt:  legs[1] ? legs[1].amt  : 0,
    pmore:  pmoreJson_(legs),
    pending: pending,
    paid: !pending && !(Number(o.dueamt) > 0),
    delivered: o.type === 'PREORDER' ? false : true,
    dsource: '',
    dueamt: pending ? 0 : Math.max(0, Number(o.dueamt) || 0),
    duecur: pending ? '' : String(o.duecur || ''),
    name: o.name || '', phone: o.phone || '', comments: o.comments || '',
    bundle: o.bundle || '',
    fulfilBy: String(o.fulfilBy || ''), fulfilLoc: '', fulfilAt: '',
    usdActual: usdActualIn_(o.usdActual),
    est: o.est ? 'TRUE' : '',
    aqty: Number(o.aqty) || '',
    aest: o.aest === undefined ? '' : (o.aest ? 'TRUE' : 'FALSE'),
    disc: discIn_(o.disc),
    email: String(o.email || '').trim().slice(0, 120)
  };
  /* Written by position, so the sheet must carry every column first. */
  dbAddCols_('_sales', SALES_HEADERS);
  dbInsert_('_sales', row);
  return row.saleId;
}

function discIn_(v) { var n = Math.round((Number(v) || 0) * 100) / 100; return n > 0 && n < 1e9 ? n : ''; }
/* Payments past the second, as stored in the pmore column. */
function pmoreJson_(legs) { return legs.length > 2 ? JSON.stringify(legs.slice(2)) : ''; }
function pmoreRead_(v) {
  if (Array.isArray(v)) return v;
  if (!v) return [];
  try { var a = JSON.parse(String(v)); return Array.isArray(a) ? a : []; } catch (e) { return []; }
}

function normalizeLegs_(legs) {
  var out = [];
  (legs || []).forEach(function (l) {
    if (!l) return;
    var t = String(l.type || '');
    if (t === '') return;
    var amt = Number(l.amt);
    if (isNaN(amt)) amt = 0;
    out.push({ type: t, cur: String(l.cur || 'USD'), amt: amt });
  });
  if (!out.length) out.push({ type: 'Cash', cur: 'USD', amt: 0 });
  return out.slice(0, 8);
}

/* ---- Payment types per place --------------------------------------------

   The tour has a default list, a region may narrow or widen it, and a single
   event may do the same. Blank means "use whatever the level above offers", so
   nothing has to be set up in advance — you only record a difference when there
   IS one. That matters at a festival where a card machine turns up unannounced:
   you add Card there and then, without touching anywhere else. */
function parsePayList_(v) {
  return String(v || '').split(',').map(function (x) { return x.trim(); })
    .filter(function (x) { return x; });
}

/** What can be taken at this place, following the chain upwards. */
function payTypesFor_(loc) {
  var ev = eventById_(String(loc));
  if (ev) {
    var own = parsePayList_(ev.payTypes);
    if (own.length) return own;
  }
  var regionId = ev ? String(ev.regionId) : regionOfLoc_(String(loc));
  var reg = regionById_(regionId);
  if (reg) {
    var rOwn = parsePayList_(reg.payTypes);
    if (rOwn.length) return rOwn;
  }
  return tourPayTypes_();
}

/* The currency each payment type always arrives in, across the whole tour —
   Zelle in dollars, UPI in rupees. A type with a currency is a digital
   account; one without (cash, card) is not. Only for a dollar account is the
   amount actually received worth entering: that is what the app offers
   "$ Received" for. Kept as { type: 'USD' | ... | 'none' }; 'none' overrides the
   app's own starting guesses (see PAY_CUR_DEFAULTS in index.html). */
function payTypeCurrencies_() {
  try { return JSON.parse(String(getMeta_('payTypeCur', '') || '{}')) || {}; } catch (e) { return {}; }
}
function doSetPayTypeCurrency(p) {
  var type = String(p.type || '').trim().slice(0, 40);
  if (!type) throw new Error('Which payment type?');
  var cur = String(p.cur || '').trim().toUpperCase();
  if (cur && cur !== 'NONE' && !/^[A-Z]{3}$/.test(cur)) throw new Error('Choose a currency.');
  var map = payTypeCurrencies_();
  map[type] = cur && cur !== 'NONE' ? cur : 'none';
  setMeta_('payTypeCur', JSON.stringify(map));
  return map;
}

function doSetPayTypes(p) {
  var kind = String(p.kind || '');
  var id = String(p.id || '');
  var list = (p.types || []).map(function (x) { return String(x).trim(); })
    .filter(function (x) { return x; });
  /* The order given is the order kept.

     This used to re-sort the list into the tour's own order, so arranging the
     payment types in a region silently came back exactly as it was. */
  var seen = {};
  var ordered = list.filter(function (t) {
    var k = t.toLowerCase();
    if (seen[k]) return false;
    seen[k] = 1;
    return true;
  });
  var value = ordered.join(',');

  var sheetName = (kind === 'event') ? '_events' : '_regions';
  var idField   = (kind === 'event') ? 'eventId' : 'regionId';
  if (dbCols_(sheetName).indexOf('payTypes') < 0) {
    dbAddCols_(sheetName, sheetName === '_events'
      ? ['eventId','name','createdAt','regionId','key','closedAt','sort','payTypes']
      : REGION_HEADERS);
  }
  var match = {}; match[idField] = id;
  if (!dbUpdate_(sheetName, match, { payTypes: value })) throw new Error('That place is no longer listed.');
  /* Which of them stand on their own rather than under "Digital Payments"
     (b284, Gita): kept per place beside the list; anything else, a type added
     later included, goes under Digital Payments. Not sent (an older phone)
     leaves it as it was; following the level above again forgets it. */
  if (p.top !== undefined || !ordered.length) {
    var map = payTop_();
    if (!ordered.length || !p.top) delete map[id];
    else {
      var on = {}; ordered.forEach(function (t) { on[t.toLowerCase()] = t; });
      map[id] = (p.top || []).map(function (x) { return on[String(x).trim().toLowerCase()]; }).filter(Boolean);
    }
    setMeta_('payTop', JSON.stringify(map));
  }
  markDirtyRegions_([kind === 'event' ? regionOfLoc_(id) : id]);
}
function payTop_() {
  try { var o = JSON.parse(String(getMeta_('payTop', '') || '{}')); return o && typeof o === 'object' ? o : {}; } catch (e) { return {}; }
}

/* A new payment type, typed into the sale form's search (b283, Gita: "the
   same way we can add types of expenses"). It joins the list where the sale is
   being made: the event's own list if it has one, else its region's; a place
   still following the tour starts from the tour's list. It goes in before
   Other and Gift. Universal, Finance and the region's coordinator may add. */
function doAddPayType(p) {
  var name = String(p.name || '').replace(/[,\s]+/g, ' ').trim().slice(0, 40);
  if (!name) throw new Error('Type the name of the payment type.');
  if (/^mixed$/i.test(name)) throw new Error('“Mixed” is already how several payments are recorded.');
  var loc = String(p.location || '');
  var ev = eventById_(loc), kind, id, list;
  if (ev && parsePayList_(ev.payTypes).length) { kind = 'event'; id = ev.eventId; list = parsePayList_(ev.payTypes); }
  else {
    var reg = regionById_(ev ? ev.regionId : (regionOfLoc_(loc) || loc));
    if (!reg) throw new Error('Which place is this for?');
    kind = 'region'; id = reg.regionId;
    list = parsePayList_(reg.payTypes);
    if (!list.length) list = tourPayTypes_();
  }
  var same = list.filter(function (t) { return t.toLowerCase() === name.toLowerCase(); })[0];
  if (same) return { type: same, kind: kind, id: id, types: list };
  var at = list.length;
  for (var i = 0; i < list.length; i++) if (/^(other|gift)$/i.test(list[i])) { at = i; break; }
  list.splice(at, 0, name);
  doSetPayTypes({ kind: kind, id: id, types: list });
  return { type: name, kind: kind, id: id, types: list };
}

/* One payment type under one name (b350, Gita: "a one-time merge of the
   duplicates", after "Gpay" was added beside "GPay"). Every sale's payment,
   cost and expense that says `from` says `to` instead; each place's list and
   its Digital Payments setting keep one of them, where `from` stood; the
   currency setting follows. Amounts and dates stay as they were. Owner only;
   one Activity Log line, undone from there. */
function doMergePayType(p, who) {
  if (!who || who.role !== 'admin') throw new Error('Only the owner can merge payment types.');
  var from = String(p.from || '').trim(), to = String(p.to || '').trim();
  if (!from || !to || from === to) throw new Error('Which payment type goes into which?');
  if (/^(mixed|gift)$/i.test(from)) throw new Error('“' + from + '” cannot be merged away.');
  var n = { payments: 0, places: 0, costs: 0 };
  n.payments += dbUpdate_('_sales', { p1type: from }, { p1type: to });
  n.payments += dbUpdate_('_sales', { p2type: from }, { p2type: to });
  ['_costs', '_expenses'].forEach(function (t) { n.costs += dbUpdate_(t, { payType: from }, { payType: to }); });
  var swap = function (list) {
    var out = [];
    list.forEach(function (t) { t = (t === from) ? to : t; if (out.indexOf(t) < 0) out.push(t); });
    return out;
  };
  [['_regions', 'regionId'], ['_events', 'eventId']].forEach(function (x) {
    n.places += dbUpdate_(x[0], function (o) { return parsePayList_(o.payTypes).indexOf(from) >= 0; },
      function (o) { return { payTypes: swap(parsePayList_(o.payTypes)).join(',') }; });
  });
  var top = payTop_(), topHit = false;
  Object.keys(top).forEach(function (k) { if ((top[k] || []).indexOf(from) >= 0) { top[k] = swap(top[k]); topHit = true; } });
  if (topHit) setMeta_('payTop', JSON.stringify(top));
  // A built-in type renamed or merged away keeps its new name in the tour's list (b358).
  var ren = {};
  try { ren = JSON.parse(String(getMeta_('payRename', '') || '{}')) || {}; } catch (e) { ren = {}; }
  var renHit = false;
  PAY_TYPES.forEach(function (t) { if (String(ren[t] || t) === from) { ren[t] = to; renHit = true; } });
  if (renHit) setMeta_('payRename', JSON.stringify(ren));
  var cur = payTypeCurrencies_();
  if (Object.prototype.hasOwnProperty.call(cur, from)) {
    if (!cur[to]) cur[to] = cur[from];
    delete cur[from];
    setMeta_('payTypeCur', JSON.stringify(cur));
  }
  return n;
}

/* The left-hand menu, arranged by hand (b283, Gita: "a Reorganize Menu
   function, whereby I can organize the menu by hand"). Owner only (no link
   may run it). Kept as { sections: [key, ...], items: { sectionKey: [act, ...] } };
   an empty order goes back to the app's own. */
function menuOrder_() {
  try { var o = JSON.parse(String(getMeta_('menuOrder', '') || 'null')); return o && o.sections ? o : null; } catch (e) { return null; }
}
function doSetMenuOrder(p) {
  var key = function (x) { return String(x || '').replace(/[^a-z0-9_]/gi, '').slice(0, 40); };
  var o = p.order || null;
  if (!o || (!o.sections && !(o.hidden && o.hidden.length))) { setMeta_('menuOrder', ''); return null; }
  var out = { sections: [], items: {} };
  // b458 (Gita): items hidden from the menu for now (kept for the future), for everyone.
  var hid = [];
  (o.hidden || []).slice(0, 80).forEach(function (a) { a = key(a); if (a && a !== 'menuorder' && hid.indexOf(a) < 0) hid.push(a); });
  if (hid.length) out.hidden = hid;
  (o.sections || []).slice(0, 40).forEach(function (k) { k = key(k); if (k && out.sections.indexOf(k) < 0) out.sections.push(k); });
  var seen = {};
  Object.keys(o.items || {}).slice(0, 40).forEach(function (sk) {
    var list = [];
    (o.items[sk] || []).slice(0, 80).forEach(function (a) { a = key(a); if (a && !seen[a]) { seen[a] = 1; list.push(a); } });
    out.items[key(sk)] = list;
  });
  setMeta_('menuOrder', JSON.stringify(out));
  return out;
}

/* Titles an event is not offering.

   Hidden only for selling: a hidden title can still be pre-ordered, because
   people ask for books that were never on the table. */
/* Titles a REGION does not offer. The same idea as an event's, kept on the
   region so its warehouse shelf matches what is actually sold there. */
function doSetRegionHidden(p) {
  var regionId = String(p.regionId || '');
  var reg = regionById_(regionId);
  if (!reg) throw new Error('That region is no longer listed.');
  var ids = String(p.hidden || '').split(',').map(function (x) { return String(x).trim(); })
    .filter(function (x) { return x; });
  dbAddCols_('_regions', REGION_HEADERS);
  dbUpdate_('_regions', { regionId: regionId }, { hidden: ids.join(',') });
  markDirtyAll_();
  return ids.join(',');
}

/* Titles hidden on the season's own page (b252): Distribution by Title and the
   Warehouse Overview. Regions and events keep their own lists. */
function doSetSeasonHidden(p) {
  var ids = String(p.hidden || '').split(',').map(function (x) { return String(x).trim(); })
    .filter(function (x) { return x; });
  setMeta_('hidden:' + activeSeasonId_(), ids.join(','));
  markDirtyAll_();
  return ids.join(',');
}

function doSetEventHidden(p) {
  var id = String(p.eventId || '');
  var ev = eventById_(id);
  if (!ev) throw new Error('That event is no longer listed.');
  var ids = String(p.hidden || '').split(',').map(function (x) { return x.trim(); })
    .filter(function (x) { return x; });
  dbAddCols_('_events', ['hidden']);
  dbUpdate_('_events', { eventId: id }, { hidden: ids.join(',') });
  markDirty_(id);
  return ids.join(',');
}

/* ---- Sub-regions (b280, Gita: Spain -> Madrid, Barcelona) ----
   A region can be split into sub-regions: one warehouse, one set of prices and
   one closing, but each event belongs to one sub-region (or to none, "general"),
   so a city's sales can be looked at on their own. Kept in one setting rather
   than new columns: { regions: { rg_…: [{id:'sr_…', name}] }, events: { ev_…: 'sr_…' } }. */
function subRegionsGet_() {
  var v = {};
  try { v = JSON.parse(String(getMeta_('subRegions', '') || '{}')) || {}; } catch (e) { v = {}; }
  if (!v.regions || typeof v.regions !== 'object') v.regions = {};
  if (!v.events || typeof v.events !== 'object') v.events = {};
  if (!v.sales || typeof v.sales !== 'object') v.sales = {};
  return v;
}
/* A sale straight from a region's warehouse says which sub-region it is for
   (b289, Gita: "Yes, always ask"). Kept by the sale's id, or its bundle's,
   in the same setting: { sales: { S…|B…: 'sr_…' } }. A sale anywhere else
   counts for its event's sub-region, so it keeps no tag. */
var SALE_SUB_KEY_ = { sell: 'saleId', donate: 'saleId', editSale: 'saleId', sellBundle: 'keepBundleId', editBundle: 'bundle' };
function tagSaleSub_(action, p) {
  var key = String(p[SALE_SUB_KEY_[action]] || '');
  if (!key) return;
  var v = subRegionsGet_(), loc = String(p.location || ''), sr = String(p.subRegion || '');
  var ok = sr && isRegionWarehouse_(loc) && (v.regions[regionOfLoc_(loc)] || []).some(function (x) { return x.id === sr; });
  if (ok) v.sales[key] = sr; else if (v.sales[key]) delete v.sales[key]; else return;
  setMeta_('subRegions', JSON.stringify(v));
}
/* Save a region's sub-regions (names, added, removed) and/or which sub-region
   its events are in. A removed sub-region's events go back to "general". */
function doSetSubRegions(p) {
  var regionId = String(p.regionId || '');
  if (!regionById_(regionId)) throw new Error('That region is no longer listed.');
  var v = subRegionsGet_();
  if (p.list !== undefined) {
    var list = typeof p.list === 'string' ? JSON.parse(p.list || '[]') : (p.list || []);
    var seen = {}, out = [];
    list.forEach(function (x) {
      var name = String((x && x.name) || '').trim().slice(0, 60);
      var id = String((x && x.id) || '').replace(/[^A-Za-z0-9_\-]/g, '').slice(0, 40) ||
               ('sr_' + Utilities.getUuid().slice(0, 6));
      if (!name || seen[id]) return;
      seen[id] = 1; out.push({ id: id, name: name });
    });
    if (out.length) v.regions[regionId] = out; else delete v.regions[regionId];
    Object.keys(v.events).forEach(function (ev) {
      var e = eventById_(ev);
      if (e && String(e.regionId) === regionId && !seen[v.events[ev]]) delete v.events[ev];
    });
  }
  // A removed sub-region's warehouse sales go back to "general" too.
  var live = {}; Object.keys(v.regions).forEach(function (r) { (v.regions[r] || []).forEach(function (x) { live[x.id] = 1; }); });
  Object.keys(v.sales).forEach(function (k) { if (!live[v.sales[k]]) delete v.sales[k]; });
  if (p.events) {
    var evs = typeof p.events === 'string' ? JSON.parse(p.events || '{}') : p.events;
    var mine = {}; (v.regions[regionId] || []).forEach(function (x) { mine[x.id] = 1; });
    Object.keys(evs).forEach(function (ev) {
      var e = eventById_(ev);
      if (!e || String(e.regionId) !== regionId) return;
      var sr = String(evs[ev] || '');
      if (sr && mine[sr]) v.events[ev] = sr; else delete v.events[ev];
    });
  }
  setMeta_('subRegions', JSON.stringify(v));
  markDirtyRegions_([regionId]);
  return { regions: v.regions[regionId] || [] };
}

/* ---- Merging a region into another as a sub-region (b284, Gita: "add the
   already-populated regions") ----
   Madrid and Barcelona were made as two regions, each with its own warehouse.
   Merging Madrid into Barcelona (renamed Spain):
     • Madrid's events move to Spain, in a sub-region "Madrid"; Spain's own
       events go in a sub-region of their own ("Barcelona").
     • Madrid's warehouse becomes a place of Spain's, in the Madrid sub-region,
       so whatever was sold, spent or handed over there stays Madrid's. Its
       books go to Spain's warehouse: one warehouse from then on.
     • Its devotees' homes, shipments, consignment groups, cash, expenses and
       pre-orders it was asked to fulfil all point at Spain instead.
     • The Madrid region itself goes; its prices, links and settings go with it.
   Everything changed is written down (setting 'mergeUndo:<id>'), so the
   Activity Log can put it all back. */
function doMergeRegion(p) {
  var fromId = String(p.fromRegion || ''), intoId = String(p.intoRegion || '');
  var from = regionById_(fromId), into = regionById_(intoId);
  if (!from || !into) throw new Error('That region is no longer listed.');
  if (fromId === intoId) throw new Error('Choose a different region to merge into.');
  if (fromId === HQ_REGION || intoId === HQ_REGION) throw new Error('Global Level cannot be merged.');
  if (String(from.seasonId || '') !== String(into.seasonId || '')) throw new Error('Both regions must be in the same season.');
  if (String(p.confirmName || '').trim().toLowerCase() !== String(from.name).trim().toLowerCase())
    throw new Error('Type the name of the region being merged, exactly, to confirm.');
  var fromSub = String(p.fromSub || from.name).trim().slice(0, 60) || from.name;
  var intoSub = String(p.intoSub || '').trim().slice(0, 60);
  var newName = String(p.newName || '').trim().slice(0, 80) || into.name;
  var U = { fromId: fromId, intoId: intoId, intoName: into.name, sets: [], dels: {}, adds: [], stock: [],
            sub: String(getMeta_('subRegions', '') || '') };
  var fromRow = null;
  objectsOf_('_regions').forEach(function (r) { if (String(r.regionId) === fromId) fromRow = r; });
  U.dels._regions = [fromRow];

  // Every column that names the region (or its money holder) is pointed at Spain.
  var repoint = function (t, key, cols, a, b) {
    if (!dbHas_(t)) return;
    var hit = function (o) { return cols.some(function (c) { return String(o[c] == null ? '' : o[c]) === a; }); };
    objectsOf_(t).forEach(function (o) {
      cols.forEach(function (c) { if (String(o[c] == null ? '' : o[c]) === a) U.sets.push([t, key, String(o[key]), c, o[c]]); });
    });
    dbUpdate_(t, hit, function (o) {
      var f = {}; cols.forEach(function (c) { if (String(o[c] == null ? '' : o[c]) === a) f[c] = b; }); return f;
    });
  };
  repoint('_events', 'eventId', ['regionId'], fromId, intoId);
  repoint('_holders', 'holderId', ['regionId'], fromId, intoId);
  repoint('_shipments', 'shipId', ['fromRegion', 'toRegion'], fromId, intoId);
  repoint('_partners', 'partnerId', ['regionId'], fromId, intoId);
  repoint('_sales', 'saleId', ['fulfilBy'], fromId, intoId);
  repoint('_org', 'id', ['scope'], fromId, intoId);
  repoint('_mismatches', 'id', ['placeId'], fromId, intoId);
  repoint('_cash', 'id', ['fromAcct', 'toAcct'], 'BANK_' + fromId, 'BANK_' + intoId);
  repoint('_change', 'id', ['loc'], 'BANK_' + fromId, 'BANK_' + intoId);
  /* Expenses are Finance's (server/src/expenses.js); a merge is the one time
     they are touched from here. A region-wide Madrid expense goes on Madrid's
     old warehouse, so it stays Madrid's, and the place names follow. */
  if (dbHas_('_expenses')) {
    var relabel = function (lbl) {
      return String(lbl || '').split(' · ').map(function (x) { return x === from.name || x === into.name ? newName : x; }).join(' · ');
    };
    objectsOf_('_expenses').forEach(function (x) {
      var rid = String(x.regionId || '');
      if (rid !== fromId && rid !== intoId) return;
      var f = {};
      if (rid === fromId) f.regionId = intoId;
      if (String(x.location || '') === fromId) { f.location = from.whLoc; f.placeLabel = fromSub + ' (warehouse) · ' + relabel(x.placeLabel); }
      else if (relabel(x.placeLabel) !== String(x.placeLabel || '')) f.placeLabel = relabel(x.placeLabel);
      Object.keys(f).forEach(function (c) { U.sets.push(['_expenses', 'id', String(x.id), c, x[c]]); });
      if (Object.keys(f).length) dbUpdate_('_expenses', { id: String(x.id) }, f);
    });
  }
  // Its prices go; Spain's apply.
  U.dels._prices = dbHas_('_prices') ? objectsOf_('_prices').filter(function (r) { return String(r.regionId) === fromId; }) : [];
  if (U.dels._prices.length) dbDelete_('_prices', function (r) { return String(r.regionId) === fromId; });

  // The old warehouse becomes one of Spain's places, with its books moved to Spain's warehouse.
  dbInsert_('_events', { eventId: from.whLoc, name: fromSub + ' (warehouse)', createdAt: from.createdAt || new Date(),
                         regionId: intoId, closedAt: from.closedAt || '' });
  U.adds.push(['_events', 'eventId', from.whLoc]);
  var map = loadInvMap_();
  allBooks_().forEach(function (b) {
    var q = getQty_(map, from.whLoc, b.id);
    if (q > 0) {
      setQty_(map, from.whLoc, b.id, 0); addQty_(map, into.whLoc, b.id, q);
      U.stock.push([b.id, q]);
      stockMoveAppend_({ kind: 'TRANSFER', fromLoc: from.whLoc, toLoc: into.whLoc, bookId: b.id, qty: q,
                         note: 'Merged ' + from.name + ' into ' + newName });
    }
  });
  saveInvMap_(map);
  dbDelete_('_regions', function (r) { return String(r.regionId) === fromId; });
  if (newName !== into.name) dbUpdate_('_regions', { regionId: intoId }, { name: newName });

  // Sub-regions: Madrid's places in "Madrid", Spain's own events in theirs.
  var v = subRegionsGet_(), list = (v.regions[intoId] || []).slice();
  var subId = function (name) {
    var have = list.filter(function (x) { return x.name.toLowerCase() === name.toLowerCase(); })[0];
    if (have) return have.id;
    var id = 'sr_' + Utilities.getUuid().slice(0, 6); list.push({ id: id, name: name }); return id;
  };
  var fromSr = subId(fromSub), intoSr = intoSub ? subId(intoSub) : '';
  objectsOf_('_events').forEach(function (e) {
    var id = String(e.eventId);
    if (String(e.regionId) !== intoId) return;
    var wasFrom = U.sets.some(function (s) { return s[0] === '_events' && s[2] === id; }) || id === from.whLoc;
    if (wasFrom) v.events[id] = fromSr;
    else if (intoSr && !v.events[id]) v.events[id] = intoSr;
  });
  v.regions[intoId] = list;
  delete v.regions[fromId];
  setMeta_('subRegions', JSON.stringify(v));
  setMeta_('regionSheetId:' + fromId, '');
  propDel_(CLOSE_DRAFT_PREFIX + 'region:' + fromId);

  setMeta_('mergeUndo:' + fromId, JSON.stringify(U));
  markDirtyAll_();
  return { into: intoId, name: newName };
}

/* Put a merge back exactly as it was (from the Activity Log). */
function undoMerge_(fromId) {
  var U = null;
  try { U = JSON.parse(String(getMeta_('mergeUndo:' + fromId, '') || '')); } catch (e) { U = null; }
  if (!U || !U.fromId) throw new Error('This merge can no longer be undone.');
  if (regionById_(U.fromId)) return;                               // already back
  var fromRow = U.dels._regions[0];
  var whLoc = String(fromRow.whLoc);
  var held = 0, map = loadInvMap_();
  allBooks_().forEach(function (b) { held += getQty_(map, whLoc, b.id); });
  // Its books come back off Spain's warehouse (as many as are still there).
  var into = regionById_(U.intoId);
  (U.stock || []).forEach(function (x) {
    var q = Math.min(Number(x[1]) || 0, into ? getQty_(map, into.whLoc, x[0]) : 0);
    if (q > 0 && into) {
      addQty_(map, into.whLoc, x[0], -q); addQty_(map, whLoc, x[0], q);
      stockMoveAppend_({ kind: 'TRANSFER', fromLoc: into.whLoc, toLoc: whLoc, bookId: x[0], qty: q, note: 'Undid the merge of ' + fromRow.name });
    }
  });
  saveInvMap_(map);
  dbDelete_('_events', function (e) { return String(e.eventId) === whLoc; });
  dbAddCols_('_regions', REGION_HEADERS);
  dbInsert_('_regions', fromRow);
  (U.dels._prices || []).forEach(function (r) { dbInsert_('_prices', r); });
  // Newest change first, so a row touched twice ends where it began.
  (U.sets || []).slice().reverse().forEach(function (s) {
    if (!dbHas_(s[0])) return;
    var m = {}; m[s[1]] = s[2]; var f = {}; f[s[3]] = s[4] == null ? '' : s[4];
    dbUpdate_(s[0], m, f);
  });
  if (U.intoName) dbUpdate_('_regions', { regionId: U.intoId }, { name: U.intoName });
  setMeta_('subRegions', U.sub || '');
  setMeta_('mergeUndo:' + fromId, '');
  void held;
  markDirtyAll_();
}

/* ---- Moving a warehouse's sales into an event (b324, practice, Gita:
   "she's been selling out of the warehouse as if it is Parikrama") ----
   Every sale, pre-order, donation and uncategorized sale written at a
   region's warehouse (or only one seller's) goes to an event of the same
   region, a new one if a name is given. The books those sales took off the
   warehouse shelf are written down as having gone to the event first (one
   transfer per title), so the warehouse still holds what it holds, and the
   event shows them arriving and selling. The cash records made at the
   warehouse (by everyone, or by that seller) follow the money. Written
   down under 'whMoveUndo:<id>' so the Activity Log can put it all back. */
function doMoveWhSales(p) {
  if (!WHMOVE_ON_) throw new Error('Moving sales into an event is in the practice space only, for now.');
  /* b422 (Gita, 14 Dec): "transfer sales from any place in the app to another
     place": fromLoc may be an event or a region's warehouse; toLoc any event or
     warehouse in the same season. regionId/eventId/toRegion still work. */
  var fromLoc = String(p.fromLoc || ''), fromEv = fromLoc ? eventById_(fromLoc) : null;
  // b480: a warehouse of any season (regionOfLoc_ only looks in the season open).
  var whRegion = function (loc) { var id = regionOfLoc_(loc); if (id) return id;
    var rows = objectsOf_('_regions'); for (var i = 0; i < rows.length; i++) if (String(rows[i].whLoc) === String(loc)) return String(rows[i].regionId);
    return String(loc) === HQ_WH ? HQ_REGION : ''; };
  var r = fromEv ? regionById_(String(fromEv.regionId || '')) : regionById_(fromLoc ? whRegion(fromLoc) : String(p.regionId || ''));
  if (!r || !r.whLoc) throw new Error('That place is no longer listed.');
  if (fromLoc && !fromEv && r.whLoc !== fromLoc) throw new Error('That place is no longer listed.');
  /* b480 (Gita, 19 Dec 15:42 IST): "I should be able to transfer sales wherever I want to" (within her permissions,
     Universal): Global Level, closed places and other seasons are all allowed now. */
  var wh = fromEv ? fromLoc : r.whLoc, srcName = fromEv ? String(fromEv.name) : (r.regionId === HQ_REGION ? HQ_WH_NAME : r.name + "'s warehouse");
  var id = String(p.moveId || '').replace(/[^A-Za-z0-9_\-]/g, '').slice(0, 40) || ('wm_' + Utilities.getUuid().slice(0, 8));
  if (String(getMeta_('whMoveUndo:' + id, '') || '')) return { moveId: id };      // a resend
  var seller = String(p.seller || '');
  var mine = function (s) { return !seller || String(s.soldById || '') === seller || (!s.soldById && 'name:' + String(s.soldBy || '') === seller); };
  var sales = objectsOf_('_sales').filter(function (s) { return String(s.location) === wh && mine(s); });
  if (!sales.length) throw new Error('There are no sales at ' + srcName + ' to move.');

  // Where they go: an event of this region, or a new one.
  var evId = String(p.eventId || ''), created = false, ev = evId ? eventById_(evId) : null;
  /* b398 (Gita, 13 Dec): or another region's warehouse in the same season,
     for a region with no events. */
  var toR = p.toRegion ? regionById_(String(p.toRegion)) : null;
  if (p.toLoc) {
    var tl = String(p.toLoc), tev = eventById_(tl);
    if (tl === wh) throw new Error('Pick a different place.');
    if (tev) { evId = tl; ev = tev; }
    else {
      var tr = regionById_(whRegion(tl));
      if (!tr || tr.whLoc !== tl) throw new Error('That place is no longer listed.');
      evId = tl; ev = { name: tr.regionId === HQ_REGION ? HQ_WH_NAME : tr.name + "'s warehouse", regionId: tr.regionId };
    }
  } else if (p.toRegion) {
    if (!toR || !toR.whLoc) throw new Error('That region is no longer listed.');
    if (toR.regionId === r.regionId) throw new Error('Pick a different region.');
    evId = toR.whLoc; ev = { name: toR.name + "'s warehouse", regionId: r.regionId };
  } else if (p.newName) {
    var nm = String(p.newName).trim().slice(0, 80);
    evId = doCreateEvent({ name: nm, regionId: r.regionId, eventId: evId });
    ev = eventById_(evId); created = true;
  }
  // b398: an event in any region of the same season will do (Gita: "cross category if needed").
  if (!ev) throw new Error('Pick where the sales go.');

  var U = { id: id, regionId: r.regionId, wh: wh, ev: evId, created: created, sales: [], cash: [], change: [], hand: [], moves: [], tags: {}, evSub: null };
  // The books that came off the warehouse shelf for these sales.
  var took = {}, first = {};
  sales.forEach(function (s) {
    U.sales.push(String(s.saleId));
    if (restoreLocOf_(s) === wh && !isDelivery_(s)) {
      var b = String(s.bookId), q = Math.round(Number(s.qty) || 0);
      took[b] = (took[b] || 0) + q;
      var t = new Date(s.ts).getTime();
      if (!isNaN(t) && (!first[b] || t < first[b])) first[b] = t;
    }
  });
  var ids = {}; U.sales.forEach(function (x) { ids[x] = 1; });
  dbUpdate_('_sales', function (o) { return !!ids[String(o.saleId)]; }, { location: evId });
  Object.keys(took).forEach(function (b) {
    var mid = 'M' + Utilities.getUuid().slice(0, 7);
    stockMoveAppend_({ id: mid, kind: 'TRANSFER', fromLoc: wh, toLoc: evId, bookId: b, qty: took[b],
                       ts: first[b] ? new Date(first[b] - 1000) : new Date(),
                       note: (fromEv ? 'Sold at ' + srcName : 'Sold at the warehouse') + ', moved to ' + ev.name });
    U.moves.push(mid);
  });
  // The money follows: cash records written at the warehouse (that seller's only, when one is picked).
  var sellerName = seller ? String((sales[0] || {}).soldBy || '') : '';
  var byOk = function (o) { return !seller || (sellerName && String(o.by || o.fromName || '') === sellerName); };
  var movedKeys = {}; sales.forEach(function (x) { movedKeys[String(x.bundle || '') || String(x.saleId)] = 1; });
  if (dbHas_('_cash')) objectsOf_('_cash').forEach(function (c) {
    // b620: cash already with Rasika follows its own sale.
    if (String(c.purpose) === 'RASIKA') { if (String(c.fromAcct) === wh && movedKeys[String(c.changeRef)]) U.cash.push(String(c.id)); return; }
    if ((String(c.fromAcct) === wh || String(c.toAcct) === wh) && byOk(c)) U.cash.push(String(c.id));
  });
  if (U.cash.length) {
    var cids = {}; U.cash.forEach(function (x) { cids[x] = 1; });
    dbUpdate_('_cash', function (o) { return !!cids[String(o.id)]; }, function (o) {
      var f = {}; if (String(o.fromAcct) === wh) f.fromAcct = evId; if (String(o.toAcct) === wh) f.toAcct = evId; return f; });
  }
  if (dbHas_('_change')) objectsOf_('_change').forEach(function (c) { if (String(c.loc) === wh && byOk(c)) U.change.push(String(c.id)); });
  if (U.change.length) { var gids = {}; U.change.forEach(function (x) { gids[x] = 1; });
    dbUpdate_('_change', function (o) { return !!gids[String(o.id)]; }, { loc: evId }); }
  if (dbHas_('_handovers')) objectsOf_('_handovers').forEach(function (h) { if (String(h.location) === wh && byOk(h)) U.hand.push(String(h.id)); });
  if (U.hand.length) { var hids = {}; U.hand.forEach(function (x) { hids[x] = 1; });
    dbUpdate_('_handovers', function (o) { return !!hids[String(o.id)]; }, { location: evId }); }

  // Sub-regions: a sale at an event counts for the event's sub-region, so the sales' own tags go.
  var v = subRegionsGet_(), subs = v.regions[r.regionId] || [];
  sales.forEach(function (s) {
    [String(s.saleId), String(s.bundle || '')].forEach(function (k) {
      if (k && v.sales[k] && U.tags[k] === undefined) { U.tags[k] = v.sales[k]; delete v.sales[k]; }
    });
  });
  var sr = String(p.subRegion || '');
  if (created && sr && subs.some(function (x) { return x.id === sr; })) { U.evSub = ''; v.events[evId] = sr; }
  setMeta_('subRegions', JSON.stringify(v));

  setMeta_('whMoveUndo:' + id, JSON.stringify(U));
  markDirty_(wh); markDirty_(evId); markDirtyAll_();
  return { moveId: id, eventId: evId, sales: U.sales.length, books: Object.keys(took).reduce(function (t, b) { return t + took[b]; }, 0),
           cash: U.cash.length + U.change.length + U.hand.length, eventName: ev.name, regionName: r.name, fromName: srcName };
}

/* Put a move back (from the Activity Log): the sales and cash records go back
   to the warehouse, the transfers written for them go, and a new event made
   for them goes too if nothing else has happened there since. */
function undoWhMove_(id) {
  var U = null;
  try { U = JSON.parse(String(getMeta_('whMoveUndo:' + id, '') || '')); } catch (e) { U = null; }
  if (!U || !U.id) throw new Error('This move can no longer be undone.');
  var wh = U.wh, ev = U.ev, set = function (a) { var m = {}; (a || []).forEach(function (x) { m[x] = 1; }); return m; };
  var S = set(U.sales), C = set(U.cash), G = set(U.change), H = set(U.hand), M = set(U.moves);
  dbUpdate_('_sales', function (o) { return !!S[String(o.saleId)] && String(o.location) === ev; }, { location: wh });
  if (dbHas_('_cash')) dbUpdate_('_cash', function (o) { return !!C[String(o.id)]; }, function (o) {
    var f = {}; if (String(o.fromAcct) === ev) f.fromAcct = wh; if (String(o.toAcct) === ev) f.toAcct = wh; return f; });
  if (dbHas_('_change')) dbUpdate_('_change', function (o) { return !!G[String(o.id)] && String(o.loc) === ev; }, { loc: wh });
  if (dbHas_('_handovers')) dbUpdate_('_handovers', function (o) { return !!H[String(o.id)] && String(o.location) === ev; }, { location: wh });
  flushStockMoves_();
  if (dbHas_('_stockmoves')) dbDelete_('_stockmoves', function (m) { return !!M[String(m.id)]; });
  var v = subRegionsGet_();
  Object.keys(U.tags || {}).forEach(function (k) { v.sales[k] = U.tags[k]; });
  // The event made for the move goes, if it is empty again.
  if (U.created) {
    var busy = objectsOf_('_sales').some(function (s) { return String(s.location) === ev; }) ||
      (dbHas_('_stockmoves') && objectsOf_('_stockmoves').some(function (m) { return String(m.fromLoc) === ev || String(m.toLoc) === ev; })) ||
      (dbHas_('_cash') && objectsOf_('_cash').some(function (c) { return String(c.fromAcct) === ev || String(c.toAcct) === ev; }));
    var map = loadInvMap_(), held = 0;
    allBooks_().forEach(function (b) { held += getQty_(map, ev, b.id); });
    if (!busy && !held) { dbDelete_('_events', function (e) { return String(e.eventId) === ev; }); delete v.events[ev]; }
  }
  setMeta_('subRegions', JSON.stringify(v));
  setMeta_('whMoveUndo:' + id, '');
  markDirty_(wh); markDirtyAll_();
}

function doCreateEvent(p) {
  var name = String(p.name || '').trim();
  if (!name) throw new Error('Enter an event name.');
  // An event belongs to a region, so the same name may exist in two regions —
  // only clash-check within the region we're adding to.
  var regionId = String(p.regionId || '');
  if (!regionId) {
    var first = regionsOrdered_()[0];
    regionId = first ? first.regionId : '';
  }
  if (regionId === HQ_REGION) throw new Error('Global Level has no events; it sells from its own warehouse.');
  var events = objectsOf_('_events');
  for (var i = 0; i < events.length; i++) {
    if (String(events[i].regionId || '') === regionId &&
        String(events[i].name).toLowerCase() === name.toLowerCase())
      throw new Error('An event called "' + name + '" already exists in this region.');
  }
  /* The app may name the event itself, so it can appear at once and save in
     the background — it no longer waits for the whole tour's data to come
     back, which is what made this slow enough to time out. A name already in
     use means this is the same request arriving twice. */
  var wanted = String(p.eventId || '').replace(/[^A-Za-z0-9_\-]/g, '').slice(0, 40);
  if (wanted) {
    for (var j = 0; j < events.length; j++) if (String(events[j].eventId) === wanted) return wanted;
  }
  var eventId = wanted || ('ev_' + Utilities.getUuid().slice(0, 6));
  dbInsert_('_events', { eventId: eventId, name: name, createdAt: new Date(), regionId: regionId });
  markDirty_(eventId);
  return eventId;
}

function doRenameEvent(p) {
  var eventId = String(p.eventId);
  var name = String(p.name || '').trim();
  if (!name) throw new Error('Enter an event name.');
  // Change only the name; every other field on the row travels untouched, so a
  // rename can't quietly discard the event's region or its share link.
  var oldName = '';
  objectsOf_('_events').forEach(function (e) { if (String(e.eventId) === eventId) oldName = String(e.name); });
  dbUpdate_('_events', { eventId: eventId }, { name: name });
  if (REPORTS_HERE_) {
    var ss = SpreadsheetApp.getActive();
    var old = ss.getSheetByName(displayTabName_(oldName));
    if (old) ss.deleteSheet(old);
  }
  markDirty_(eventId);
}

function doDeleteEvent(p) {
  var eventId = String(p.eventId);
  var ev = eventById_(eventId);
  if (!ev) throw new Error('Event not found.');

  // Books come home to THIS event's own regional warehouse.
  var evRegion = String(ev.regionId || regionOfLoc_(eventId) || '');
  var evReg = evRegion ? regionById_(evRegion) : null;
  var homeWh = evReg ? evReg.whLoc : '';
  if (!homeWh) throw new Error('That event belongs to no region, so there is nowhere to send its books.');

  var map = loadInvMap_();

  // Books sold at the event left the shelf for good, so by default they stay
  // gone and only what is left over comes home. Deleting a test event is the
  // opposite case: nothing really moved, so every copy is put back.
  if (p.restoreSold) {
    objectsOf_('_sales').forEach(function (s) {
      if (String(s.location) !== eventId) return;
      if (String(s.type) !== 'SALE' || !s.bookId) return;
      if (fromOutside_(s)) return;                       // never came off our shelves
      // A delivered pre-order was taken off the warehouse shelf; an ordinary
      // sale came off the event's table. Put each back where it came from.
      if (isDelivery_(s)) addQty_(map, homeWh, String(s.bookId), 1);
      else addQty_(map, eventId, String(s.bookId), 1);
    });
  }

  allBooks_().forEach(function (b) {
    var q = getQty_(map, eventId, b.id);
    if (q > 0) { addQty_(map, homeWh, b.id, q); setQty_(map, eventId, b.id, 0); }
  });
  saveInvMap_(map);

  // Whole rows, untouched — rebuilding them field by field is what used to wipe
  // the share links stored alongside them.
  dbDelete_('_events', { eventId: eventId });
  setMeta_('gone:' + eventId, String(ev.name || ''));   // b524: its former name, for the moves that named it
  // Its own prices go with it; a consignment group kept for it serves the region again (b225).
  dbDelete_('_prices', function (r) { return String(r.regionId) === eventId; });
  _priceMemo = null;
  if (dbCols_('_partners').indexOf('eventId') >= 0)
    objectsOf_('_partners').forEach(function (pt) {
      if (String(pt.eventId || '') === eventId) dbUpdate_('_partners', { partnerId: String(pt.partnerId) }, { eventId: '' });
    });
  dbAddCols_('_sales', SALES_HEADERS);
  payPlaceDrop_(function (l) { return l === eventId; });   // b647
  dbDelete_('_sales', { location: eventId });

  // The tab lives in that region's own spreadsheet.
  if (REPORTS_HERE_) try {
    var ss = evReg ? regionSpreadsheet_(evReg.regionId) : SpreadsheetApp.getActive();
    var tab = ss.getSheetByName(displayTabName_(ev.name));
    if (tab) ss.deleteSheet(tab);
  } catch (err) { /* the file may not exist yet — nothing to clean up */ }
  markDirty_(homeWh);
}

/** One trip moves many titles at once. All-or-nothing: nothing moves if any line is short. */
/* b467 (Gita, 18 Dec): "Books can't be transferred to an event that is in active reconciliation."
   An event is being reconciled once its Count at Close is saved (a 'count' row in _recon). */
var RECON_BUSY_MSG = 'This event is currently being reconciled, which means that it is over. Please select an active event.';
function reconBusy_(loc) {
  loc = String(loc || '');
  // b641: only an event is over once counted. A region's warehouse that was counted still receives books.
  if (!loc || !dbHas_('_recon') || !eventById_(loc)) return false;
  return objectsOf_('_recon').some(function (r) { return r && String(r.location) === loc && String(r.kind) === 'count'; });
}
function doTransferBulk(p) {
  var from = String(p.from);
  var to = String(p.to);
  var items = p.items || [];
  if (from === to) throw new Error('Pick two different locations.');
  if (reconBusy_(to)) throw new Error(RECON_BUSY_MSG);

  var map = loadInvMap_();
  var moves = [];
  items.forEach(function (it) {
    var b = bookById_(String(it.bookId));
    if (!b) return;
    var qty = Math.max(0, Math.round(Number(it.qty) || 0));
    if (!qty) return;
    var have = getQty_(map, from, b.id);
    if (have < qty) {
      throw new Error('Only ' + have + ' × ' + b.name + ' at ' + locLabel_(from) +
        ' — you asked for ' + qty + '. Nothing was moved.');
    }
    moves.push({ id: b.id, qty: qty });
  });
  if (!moves.length) throw new Error('Enter a quantity for at least one title.');

  // Moving stock out of the warehouse can strand pre-orders. Advisory only.
  if (!p.override && isRegionWarehouse_(from)) {
    var rmap = reservedMap_(objectsOf_('_sales'));
    var warnings = [];
    moves.forEach(function (m) {
      var why = breaksPreorders_(m.id, getQty_(map, from, m.id) - m.qty, rmap, from);
      if (why) warnings.push(why);
    });
    if (warnings.length) {
      var oneT = warnings.length === 1;
      throw new Error('There are currently pre-orders for ' + (oneT ? 'this book' : 'these books') +
        ' that you would no longer be able to fulfill if you ' +
        (oneT ? 'transfer it' : 'transfer them') + '. ' + warnings.join(' '));
    }
  }

  moves.forEach(function (m) {
    var fB = getQty_(map, from, m.id), tB = getQty_(map, to, m.id);
    addQty_(map, from, m.id, -m.qty);
    addQty_(map, to,   m.id,  m.qty);   // adds to what's already there, never resets
    stockMoveAppend_({ id: p.movePrefix ? (p.movePrefix + '_' + m.id) : '',
      kind: 'TRANSFER', fromLoc: from, toLoc: to, bookId: m.id, qty: m.qty, note: p.note,
      fromBefore: fB, fromAfter: getQty_(map, from, m.id),
      toBefore: tB,   toAfter: getQty_(map, to, m.id) });
  });
  saveInvMap_(map);
  markDirty_(from);
  markDirty_(to);
  // Carried where they went, and back in view there if hidden by hand (b389).
  offerTitlesAt_(to, moves.map(function (m) { return m.id; }));
}

/* Send stock out of THIS warehouse to another warehouse outside the system, or
   receive stock back in from one — before those warehouses are connected here,
   this is just a labeled entry/exit against our own stock. Only this
   warehouse's inventory changes; there is no bucket for the other warehouse
   to add to (or subtract from) yet. */
function doTransferExternal(p) {
  var dir = String(p.direction || 'out');
  // Sending to a region that IS in this season is a real two-sided move: books
  // leave here and arrive there. "Other" still just records the departure,
  // because there's nowhere in the system for them to land yet.
  var toRegionId = String(p.toRegionId || '');
  var target = toRegionId ? regionById_(toRegionId) : null;
  var here = regionById_(regionOfLoc_(placeOf_(p.fromLoc)));
  if (!here) throw new Error('Pick which warehouse the books leave from.');
  var hereWh = here.whLoc;
  if (target && target.regionId === (here && here.regionId)) {
    throw new Error('That is this same region — pick another one.');
  }
  var label = target ? target.name : String(p.label || '').trim();
  if (!label) throw new Error("Enter the other warehouse's name.");
  var items = p.items || [];
  var map = loadInvMap_();

  var moves = [];
  items.forEach(function (it) {
    var b = bookById_(String(it.bookId));
    if (!b) return;
    var qty = Math.max(0, Math.round(Number(it.qty) || 0));
    if (!qty) return;
    if (dir === 'out' || target) {   // b569: a printed title received from another region's warehouse must be there too
      var src = dir === 'out' ? hereWh : target.whLoc, have = getQty_(map, src, b.id);
      if (have < qty && (dir === 'out' || printedBooks_()[b.id])) {
        throw new Error('Only ' + have + ' × ' + b.name + ' at ' + locLabel_(src) +
          ' — you asked to send ' + qty + '. Nothing was sent.');
      }
    }
    moves.push({ id: b.id, qty: qty });
  });
  if (!moves.length) throw new Error('Enter a quantity for at least one title.');

  // Sending stock away can strand pre-orders here. Advisory only, like a normal transfer.
  if (dir === 'out') {
    warnPreorders_(p, hereWh, moves.map(function (m) { return { bookId: m.id, delta: -m.qty }; }),
      function (it) { return getQty_(map, hereWh, it.bookId) + it.delta; },
      ['send it', 'send them']);
  }

  moves.forEach(function (m) {
    addQty_(map, hereWh, m.id, dir === 'out' ? -m.qty : m.qty);
    // Inside the season the books really land somewhere, so credit that warehouse.
    if (target) addQty_(map, target.whLoc, m.id, dir === 'out' ? m.qty : -m.qty);
    stockMoveAppend_({
      kind: target ? 'TRANSFER' : 'EXTERNAL',
      fromLoc: dir === 'out' ? hereWh : (target ? target.whLoc : label),
      toLoc:   dir === 'out' ? (target ? target.whLoc : label) : hereWh,
      bookId: m.id, qty: m.qty, note: p.note
    });
  });
  saveInvMap_(map);
  markDirty_(hereWh);
  if (target) markDirty_(target.whLoc);
}

function doDeleteSale(p, noShelf) {   // noShelf (b569): an extra sale, its book was never gone
  var saleId = String(p.saleId);
  var target = null;
  objectsOf_('_sales').forEach(function (s) { if (String(s.saleId) === saleId) target = s; });
  if (target && p.poBack && PO_BACK_ON_ && poBaseOf_(saleId)) { poBackToDo_(target); return; }   // b648
  // Already gone: the page's optimistic delete beat us here, or the write was
  // retried. Either way the end state is what the caller wanted, so succeed
  // quietly instead of throwing a scary error at them.
  if (!target) return;
  if (!_rebuilding) {                     // a late resend must not bring it back
    tombstone_(saleId);
    if (String(target.bundle || '')) tombstone_(String(target.bundle));
  }

  /* Put the copy back where it actually came from (restoreLocOf_):
       • sourced from outside, or by another region → nothing to restore
       • a delivered pre-order → the shelf it was taken off (was: always the
         original region's warehouse, whichever region it belonged to)
       • an ordinary sale → its own location's table */
  var restoreLoc = noShelf ? '' : restoreLocOf_(target);
  if (restoreLoc) {
    var map = loadInvMap_();
    addQty_(map, restoreLoc, String(target.bookId), 1);
    saveInvMap_(map);
    if (restoreLoc !== String(target.location)) markDirty_(restoreLoc);
  }
  dbAddCols_('_sales', SALES_HEADERS);
  dbDelete_('_sales', { saleId: saleId });
  markDirty_(String(target.location));
  if (!_rebuilding) rasikaSync_(String(target.bundle || '') || saleId);   // b620: its cash goes with it
  if (!_rebuilding) saleShipDrop_(String(target.bundle || '') || saleId);   // b633: and its shipping
}

function doEditSale(p) {
  var saleId = String(p.saleId);
  var old = null;
  var all = objectsOf_('_sales');
  for (var i = 0; i < all.length; i++) {
    if (String(all[i].saleId) === saleId) { old = all[i]; break; }
  }
  if (!old) throw new Error('That sale is no longer in the log.');

  var newType = String(p.type || old.type);
  var newLoc = String(p.location || old.location);
  var newBook = (p.bookId !== undefined) ? String(p.bookId) : String(old.bookId || '');

  var oldWasPhysical = String(old.type) === 'SALE' && old.bookId;
  var newIsPhysical = newType === 'SALE' && newBook;
  if (oldWasPhysical || newIsPhysical) {
    var map = loadInvMap_();
    /* b569: the copy goes back to the shelf it came off (none, for one from outside), and the new one must be there:
       a shelf with none used to stay at 0, which made a copy that never existed. (Refused for printed titles only.) */
    var oldShelf = oldWasPhysical ? restoreLocOf_(old) : '';
    var newShelf = !newIsPhysical ? '' : oldWasPhysical && isDelivery_(old) ? oldShelf : newLoc;
    if (oldShelf) { addQty_(map, oldShelf, String(old.bookId), 1); markDirty_(oldShelf); }
    if (newShelf) {
      if (getQty_(map, newShelf, newBook) < 1 && !(newShelf === oldShelf && newBook === String(old.bookId)) && printedBooks_()[newBook]) throw new Error('No copies of ' + bookName_(newBook) + ' left at ' + locLabel_(newShelf) + '. Nothing was changed.');
      addQty_(map, newShelf, newBook, -1); markDirty_(newShelf);
    }
    saveInvMap_(map);
  }

  var legs = normalizeLegs_(p.legs || []);
  var pending = !!p.pending;
  var vals = {
    saleId: saleId,
    ts: p.ts ? new Date(p.ts) : (old.ts || new Date()),
    location: newLoc,
    type: newType,
    bookId: newType === 'DONATION' ? '' : newBook,
    qty: newType === 'DONATION' ? 0 : (Number(old.qty) || 1),
    p1type: legs[0] ? legs[0].type : '',
    p1cur:  legs[0] ? legs[0].cur  : '',
    p1amt:  legs[0] ? legs[0].amt  : 0,
    p2type: legs[1] ? legs[1].type : '',
    p2cur:  legs[1] ? legs[1].cur  : '',
    p2amt:  legs[1] ? legs[1].amt  : 0,
    pmore:  pmoreJson_(legs),
    pending: pending,
    paid: (pending || Number(p.dueamt) > 0) ? false : true,
    delivered: newType === 'PREORDER' ? isDelivered_(old) : true,
    dsource: old.dsource || '',
    dueamt: pending ? 0 : Math.max(0, Number(p.dueamt) || 0),
    duecur: pending ? '' : String(p.duecur || ''),
    name: p.name !== undefined ? p.name : old.name,
    phone: p.phone !== undefined ? p.phone : old.phone,
    comments: p.comments !== undefined ? p.comments : old.comments,
    // Who originally recorded it stays put — an edit shouldn't rewrite history.
    soldBy: old.soldBy || '',
    soldById: old.soldById || '',
    editedBy: editedByNote_(p.by, { by: String(old.soldBy || ''), id: String(old.soldById || '') }, String(old.editedBy || '')),
    changeamt: p.changeamt !== undefined ? (Number(p.changeamt) || 0) : (Number(old.changeamt) || 0),
    changecur: p.changecur !== undefined ? String(p.changecur) : String(old.changecur || ''),
    disc: p.disc !== undefined ? discIn_(p.disc) : (old.disc === undefined ? '' : old.disc),
    usdActual: p.usdActual !== undefined ? usdActualIn_(p.usdActual) : old.usdActual
  };
  /* Written against the sheet's OWN column order, adding any it lacks. Writing
     by position here would scramble a sheet whose columns differ — the same
     fault that has cost us data before. */
  dbAddCols_('_sales', SALES_HEADERS);
  // Anything the edit does not speak to (the dollars actually received, the
  // transaction it belongs to, a request to another region) stays as it was.
  var set = {};
  Object.keys(vals).forEach(function (h) { if (vals[h] !== undefined) set[h] = vals[h]; });
  if (pending && old.payPlace) set.payPlace = '';   // b647: not paid any more
  dbUpdate_('_sales', firstOnly_({ saleId: saleId }), set);

  markDirty_(String(old.location));
  if (newLoc !== String(old.location)) markDirty_(newLoc);
  rasikaSync_(String(old.bundle || '') || saleId, p.withRasika, p.by);   // b620
}

/* The words on a sale, and nothing else (b322, Gita: "Closing a region closes
   the sales and the money, but things like notes you can still have access to
   for pending things"). Only the buyer's name, phone and the comments change:
   the book, the date, the place and every amount stay exactly as they are. So
   it is not in MUTATING_ACTIONS, and works at a closed place too. A
   multi-book transaction (bundle) changes on every one of its books. */
function doEditSaleNotes(p) {
  var bundle = String(p.bundle || ''), saleId = String(p.saleId || '');
  var rows = objectsOf_('_sales').filter(function (r) {
    return bundle ? String(r.bundle) === bundle : String(r.saleId) === saleId;
  });
  if (!bundle && !saleId || !rows.length) throw new Error('That sale is no longer in the log.');
  var set = {};
  if (p.name !== undefined) set.name = String(p.name).trim().slice(0, 200);
  if (p.phone !== undefined) set.phone = String(p.phone).trim().slice(0, 60);
  if (p.comments !== undefined) set.comments = String(p.comments).trim().slice(0, 2000);
  if (!Object.keys(set).length) return;
  dbAddCols_('_sales', SALES_HEADERS);
  var o = rows[0];
  set.editedBy = editedByNote_(p.by, { by: String(o.soldBy || ''), id: String(o.soldById || '') }, String(o.editedBy || ''));
  var locs = {};
  rows.forEach(function (r) {
    dbUpdate_('_sales', firstOnly_({ saleId: String(r.saleId) }), set);
    locs[String(r.location)] = 1;
  });
  Object.keys(locs).forEach(function (l) { markDirty_(l); });
}

/* Handing the book over: the pre-order becomes an ordinary sale. Payment state
   is untouched — a pre-order can be delivered before it is paid, and paid
   before it is delivered, in either order.
   fromStock says where the physical copy came from. Delivered from this
   warehouse, a copy leaves the shelf. Delivered from somewhere else, stock here
   is correctly left alone — but the sale still counts, so the source is
   recorded or the numbers would look like they had drifted. */
function doMarkDelivered(p) {
  var saleId = String(p.saleId);
  var fromStock = (p.fromStock === undefined) ? true : !!p.fromStock;
  var all = objectsOf_('_sales');
  for (var i = 0; i < all.length; i++) {
    if (String(all[i].saleId) !== saleId) continue;
    var o = all[i];
    if (String(o.type) !== 'PREORDER') throw new Error('That record is already a completed sale.');

    var loc = String(o.location), bookId = String(o.bookId);
    var book = bookById_(bookId) || { name: bookId };

    /* The copy comes off a shelf you choose — usually this region's warehouse,
       but the tour has many now, and a title may only be left in another one.
       Defaults to the home warehouse so older callers behave as before. */
    var src = String(p.fromLoc || '');
    if (fromStock) {
      if (!src) src = homeWarehouse_(loc);
      if (!src) throw new Error('Choose which shelf the copy comes from.');
      var map = loadInvMap_();
      if (getQty_(map, src, bookId) <= 0) {
        throw new Error('There are no copies of ' + book.name + ' left at ' +
          locLabel_(src) + '. Choose somewhere else, or source it from outside.');
      }
      addQty_(map, src, bookId, -1);
      saveInvMap_(map);
    } else mustHaveShelf_(bookId);

    // The shelf is recorded, so a later delete puts the copy back on it.
    dbAddCols_('_sales', SALES_HEADERS);
    dbUpdate_('_sales', firstOnly_({ saleId: saleId }),
      { type: 'SALE', delivered: true, dsource: fromStock ? DSRC_WAREHOUSE : DSRC_OUTSIDE,
        dfrom: fromStock ? src : '', deliveredBy: String(_cashBy || '') });
    markDirty_(loc);
    if (fromStock && src && src !== loc) markDirty_(src);
    return;
  }
  throw new Error('That pre-order is no longer in the log.');
}

/* Settling up. For a fully pending sale the legs already say what was owed, so
   clearing the flag is enough. For a partial, the outstanding amount has now
   arrived and has to join the money already banked, or collections would stay
   short by the balance. */
/* Change handed back, so the debt is cleared. */
function doGiveChange(p) {
  var saleId = String(p.saleId);
  dbAddCols_('_sales', SALES_HEADERS);
  if (dbCols_('_sales').indexOf('changeamt') < 0) return;   // nothing to clear
  var found = dbUpdate_('_sales', { saleId: saleId }, { changeamt: 0, changecur: '' });
  if (!found) return;                       // already cleared; nothing to do
  markDirtyRegions_([regionOfLoc_(String(p.location || ''))]);
}

/* ---- Cash handed from a seller to their Event Lead (b223) ----
   Two taps: the seller says "I am handing you this", the Event Lead confirms
   they received it (or declines, if it never reached them). Nothing moves in
   the Cash Tracker — the cash was already the event's; this records which
   person has it, so a seller's "cash with me" goes down only once confirmed. */
var HANDOVER_HEADERS = ['id','ts','location','fromId','fromName','toId','toName','amounts','status','answeredAt','answeredBy',
                        'expected','flag','sortedBy','sortedAt'];
function handoversAll_() {
  if (!dbHas_('_handovers')) return [];
  return objectsOf_('_handovers').filter(function (h) { return h && h.id; }).map(function (h) {
    var a = {}; try { a = JSON.parse(String(h.amounts || '{}')) || {}; } catch (e) { a = {}; }
    return { id: String(h.id), ts: h.ts, location: String(h.location || ''),
             fromId: String(h.fromId || ''), fromName: String(h.fromName || ''),
             toId: String(h.toId || ''), toName: String(h.toName || ''), amounts: a,
             status: String(h.status || 'waiting'), answeredAt: h.answeredAt ? dateText_(h.answeredAt) : '',
             answeredBy: String(h.answeredBy || ''), expected: handoverExp_(h.expected), flag: String(h.flag || ''),
             sortedBy: String(h.sortedBy || ''), sortedAt: h.sortedAt ? dateText_(h.sortedAt) : '' };
  });
}
function handoverExp_(v) {
  if (!v) return null;
  try { var o = JSON.parse(String(v)); return o && typeof o === 'object' ? o : null; } catch (e) { return null; }
}
function cleanAmounts_(o) {
  var out = {};
  Object.keys(o || {}).forEach(function (c) {
    var n = Math.round((Number(o[c]) || 0) * 100) / 100;
    if (n > 0 && /^[A-Z]{3}$/.test(c)) out[c] = n;
  });
  return out;
}
/* b457 (Gita 17 Dec: "If I'm a sales person, I type in the amount I have to
   hand over, if it matches, then all good. If it doesn't match, it goes into my
   sales lead's to-do list, and the data gets sent to the reconciliation
   function"): the seller types what they hand over; the page sends what the
   records say they hold. Any difference flags the handover ('mismatch'); the
   seller is never stopped. */
function handoverDiffers_(amounts, expected) {
  if (!expected) return false;
  var keys = {}; Object.keys(amounts).concat(Object.keys(expected)).forEach(function (c) { keys[c] = 1; });
  return Object.keys(keys).some(function (c) { return Math.abs((Number(amounts[c]) || 0) - (Number(expected[c]) || 0)) >= 0.005; });
}
/* Does this request's role cover this place? (A link: its events or region.) */
function whoCovers_(who, loc) {
  if (who.role === 'admin') return true;
  if (who.role === 'seller') return (who.eventIds || [who.eventId]).indexOf(String(loc)) >= 0;
  return whoLocs_(who).indexOf(String(loc)) >= 0;
}
function doHandoverCash(p, who) {
  var id = String(p.id || '').replace(/[^A-Za-z0-9_\-]/g, '').slice(0, 40);
  if (!id) throw new Error('That handover has no name; try again.');
  if (!dbHas_('_handovers')) dbCreate_('_handovers', HANDOVER_HEADERS);
  dbAddCols_('_handovers', HANDOVER_HEADERS);
  if (objectsOf_('_handovers').some(function (h) { return String(h.id) === id; })) return id;   // a resend
  var loc = placeOf_(p.location);
  var amounts = cleanAmounts_(p.amounts);
  if (!Object.keys(amounts).length) throw new Error('Enter how much cash you are handing over.');
  var expected = p.expected && typeof p.expected === 'object' ? cleanAmounts_(p.expected) : null;
  var flag = handoverDiffers_(amounts, expected) ? 'mismatch' : '';
  /* b629 (Gita, live Build Note 27 Dec 3:28 PM IST: "Cash needs to be able to be transferred between people in the cash
     tracker"): cash already counted, passed to a person from the Cash Tracker. It goes to someone by name, and only moves who
     holds it there. */
  var pass = !!p.pass;
  if (pass) { flag = 'pass'; expected = null; if (!String(p.toId || '')) throw new Error('Choose who you are giving it to.'); if (String(p.toId).toLowerCase() === _meEmail) throw new Error('Choose someone other than yourself.'); }
  /* b457 (Gita: "If the sales lead collected any cash, they can add this in
     manually"): a lead's own cash goes into Reconcile as already received. */
  var self = !!p.self;
  // b629: also the person in charge of the cash there, confirming their own (Reconcile's ✓ Confirm my cash).
  var cashMe = function () { var o = reconOwnerOf_(loc, 'cash'); return !!(o && _meEmail && o.email === _meEmail); };
  if (self && !(who.role === 'admin' || who.role === 'coordinator' || who.eventLead || cashMe())) throw new Error('Only a lead adds their own cash here.');
  /* b628 (Gita, 27 Dec: "No more titles, just people."): cash handed to nobody by name goes to whoever is in charge of the
     cash there, else of reconciling it, so it never waits on "the Event Lead". */
  var toId = self ? _meEmail : String(p.toId || '').toLowerCase().slice(0, 120), toName = self ? _cashBy : String(p.toName || '').slice(0, 40);
  if (!toId) { var hw = handWho_(loc); if (hw) { toId = hw.email.slice(0, 120); toName = String(hw.name || '').slice(0, 40); } }
  // Allowed after the event closes, like settling a debt: the cash still has to change hands.
  dbInsert_('_handovers', { id: id, ts: new Date(), location: loc, fromId: _meEmail, fromName: _cashBy,
    toId: toId, toName: toName,
    amounts: JSON.stringify(amounts), status: self ? 'received' : 'waiting', answeredAt: self ? new Date() : '', answeredBy: self ? _cashBy : '',
    expected: expected ? JSON.stringify(expected) : '', flag: flag, sortedBy: '', sortedAt: '' });
  markDirty_(loc);
  return id;
}
/* b628: whoever is in charge of the cash at a place, else of reconciling it; never the one handing it over. */
function handWho_(loc) {
  var parts = ['cash', ''];
  for (var i = 0; i < parts.length; i++) { var o = reconOwnerOf_(loc, parts[i]); if (o && o.email && o.email !== _meEmail) return o; }
  return null;
}
function doHandoverAnswer(p, who) {
  var id = String(p.id || '');
  var h = handoversAll_().filter(function (x) { return x.id === id; })[0];
  if (!h) throw new Error('That handover is no longer listed.');
  if (h.status !== 'waiting') return h.status;                     // already answered (a resend)
  var mine = _meEmail && h.toId === _meEmail;
  // b568: an Event Lead there, also when a wider role is the one at work.
  var anyLead = !h.toId && ((_meGrant === 'EL' && whoCovers_(who, h.location)) || _meElEvents.indexOf(h.location) >= 0
    || ['cash', ''].some(function (pt) { var o = reconOwnerOf_(h.location, pt); return !!(o && _meEmail && o.email === _meEmail); }));   // b628
  if (!(who.role === 'admin' || mine || anyLead)) throw new Error('Only the person it was handed to can confirm it.');
  if (_meEmail && h.fromId === _meEmail && who.role !== 'admin') throw new Error('You cannot confirm your own handover.');
  var status = p.accept === false || String(p.accept) === 'false' ? 'declined' : 'received';
  dbUpdate_('_handovers', { id: id }, { status: status, answeredAt: new Date(), answeredBy: _cashBy });
  markDirty_(h.location);
  return status;
}
/* Who is in charge of reconciling a place (b457, Gita: "We also need a way to
   designate who is in charge of reconciliation for each event so that the
   notifications go to the right person"): one _recon row of kind 'owner'
   (byId = their email, by = their name). Nobody named = the lead the cash was
   handed to. */
/* b615 (Gita, 27 Dec 7:33 AM IST: "one person takes care of logging the cash, one digital sales, inventory takes care of the
   inventory, and then I take care of accepting it"): practice. Owner rows carry a part in ptype: '' the person in charge
   (who accepts), 'cash', 'digital'. Each part filters down from the region like the person in charge. */
var RC_PARTS_ = { '': 1, cash: 1, digital: 1 };
var RCFLAG_ON_ = false;   // b629: switched on by core.js; a flag goes onto the To Do of the person in charge
function setRcFlag_(v) { RCFLAG_ON_ = !!v; }
function reconOwnerOf_(loc, part) {
  var all = reconAll_(); part = String(part || '');
  var own = function (l) { var r = all.filter(function (x) { return x.location === String(l) && x.kind === 'owner' && String(x.ptype || '') === part; })[0];
    return r && r.answer ? { email: String(r.answer).toLowerCase(), name: r.answeredBy } : null; };
  var o = own(loc);
  if (o) return o;
  /* b460 (Gita 17 Dec): "For setting reconciliation lead - it should filter down from the region into
     the events. It can be changed at the event level, and it won't change the region." An event with
     nobody of its own takes its region's. */
  var ev = objectsOf_('_events').filter(function (e) { return e && String(e.eventId) === String(loc); })[0];
  var reg = ev && regionById_(String(ev.regionId || ''));
  if (reg && reg.whLoc && reg.whLoc !== String(loc)) { o = own(reg.whLoc); if (o) return Object.assign({ fromRegion: true }, o); }
  return null;
}
function mayLeadRecon_(who, loc) {
  return who.role === 'admin' || ((who.role === 'coordinator' || who.eventLead) && whoCovers_(who, loc));
}
/* b472 (Gita, 19 Dec 03:48 IST): "The Regional Inventory Lead needs a 'Ready for Sales Team' button after
   transferring stock to an event. It notifies the regional lead and all the sellers." One prop, one write:
   { eventId: { at, by } }; each person's notices show it (noticesFor_) until the event closes or 3 days pass. */
var SALES_READY_DAYS_ = 3;
function salesReadyAll_() { try { return JSON.parse(propGet_('salesReady') || '{}') || {}; } catch (e) { return {}; } }
function doSalesReady(p, who) {
  var loc = String(p.location || ''), ev = eventById_(loc);
  if (!ev) throw new Error('Ready for Sales Team is for an event.');
  if (ev.closedAt) throw new Error('That event is closed.');
  var all = salesReadyAll_(), now = Date.now(), keep = {};
  Object.keys(all).forEach(function (k) { if (now - Number(all[k].at || 0) < SALES_READY_DAYS_ * 864e5) keep[k] = all[k]; });
  keep[loc] = { at: now, by: _cashBy || (who && who.name) || '' };
  propSet_('salesReady', JSON.stringify(keep));
  return keep[loc];
}

function doReconOwner(p, who) {
  var loc = String(p.location || '');
  if (!reconPlaceOk_(loc)) throw new Error('Reconcile is for an event or a region.');
  if (who && who.inventory) throw new Error('The inventory team does not choose who reconciles the money.');   // b475
  if (!mayLeadRecon_(who, loc)) throw new Error('Only a lead here can choose who reconciles.');
  var email = String(p.email || '').toLowerCase().slice(0, 120), name = String(p.name || '').slice(0, 60);
  if (email && !/^[^@\s]+@[^@\s]+$/.test(email)) throw new Error('Choose a person from the list.');
  reconEnsure_();
  var part = String(p.part || '');
  if (!RC_PARTS_.hasOwnProperty(part)) throw new Error('Choose what they reconcile.');
  var row = reconAll_().filter(function (r) { return r.location === loc && r.kind === 'owner' && String(r.ptype || '') === part; })[0];
  var set = { answer: email, answeredBy: email ? name : '', answeredAt: new Date(), by: _cashBy, byId: _meEmail };
  if (row) dbUpdate_('_recon', { id: row.id }, set);
  else dbInsert_('_recon', [Object.assign({ id: reconId_(p.id), ts: new Date(), location: loc, kind: 'owner', bookId: '', ptype: '', cur: '',
    expected: 0, counted: 0, status: 'done', note: '', dest: '', files: '' }, set, { ptype: part })]);
  markDirtyRegions_([regionOfLoc_(loc)]);
}
/* A flagged handover looked into (b457): off the To Do, still listed in Reconcile. */
function doHandoverSort(p, who) {
  var id = String(p.id || '');
  var h = handoversAll_().filter(function (x) { return x.id === id; })[0];
  if (!h) throw new Error('That handover is no longer listed.');
  var owner = reconOwnerOf_(h.location);
  if (!(mayLeadRecon_(who, h.location) || (owner && _meEmail && owner.email === _meEmail))) throw new Error('Only the person reconciling here can mark it sorted.');
  var on = !(p.sorted === false || String(p.sorted) === 'false');
  if (on && h.flag !== 'mismatch') return h.flag;
  if (!on && h.flag !== 'sorted') return h.flag;
  dbUpdate_('_handovers', { id: id }, on ? { flag: 'sorted', sortedBy: _cashBy, sortedAt: new Date() } : { flag: 'mismatch', sortedBy: '', sortedAt: '' });
  markDirty_(h.location);
  return on ? 'sorted' : 'mismatch';
}

/* b647 (Gita, 28 Dec 2026, 12:21 PM IST, practice first): a spreadsheet pre-order "should not count as being sold" at an event, so
   the sale stays its city's. "However, when the pre-order is paid for at the event, that does need to be considered for
   reconciliation": where and by whom the money was taken is kept with it (payPlace: l = the event, b / i = the person, t = when), and
   its money, never its book, is that event's in Reconcile, Track Cash and My cash. Paid before the event: no payPlace, not there. */
var PO_PAY_ON_ = false;
function setPoPay_(v) { PO_PAY_ON_ = !!v; }
function payPlace_(s) {
  if (!PO_PAY_ON_ || !s || !s.payPlace || !received_(s)) return null;
  try { var o = JSON.parse(String(s.payPlace)); return o && o.l ? o : null; } catch (e) { return null; }
}
/** The sale as its money sees it: at the place, by the person and at the time it was paid. */
function moneyAt_(s) {
  var o = payPlace_(s);
  return o ? Object.assign({}, s, { location: String(o.l), soldBy: String(o.b || ''), soldById: String(o.i || ''), ts: o.t }) : s;
}
/** Marks where a spreadsheet pre-order's money was taken: set = the fields being saved. */
function payPlaceSet_(o, at, set) {
  if (!PO_PAY_ON_ || !poBaseOf_(o.saleId)) return;
  at = String(at || '');
  var ok = at && at !== String(o.location) && !isClosedLoc_(at) && objectsOf_('_events').some(function (e) { return String(e.eventId) === at; });
  if (!ok && !o.payPlace) return;
  if (ok) dbAddCols_('_sales', ['payPlace']);
  set.payPlace = ok ? JSON.stringify({ l: at, b: String(_cashBy || ''), i: String(_meEmail || '').toLowerCase(), t: new Date().toISOString() }) : '';
  if (ok) markDirty_(at);
}
/** An event that goes takes no money with it: what was paid there is its city's again. */
function payPlaceDrop_(gone) {
  if (dbCols_('_sales').indexOf('payPlace') < 0) return;
  dbUpdate_('_sales', function (s) { if (!s.payPlace) return false; try { return !!gone(String(JSON.parse(String(s.payPlace)).l)); } catch (e) { return false; } }, { payPlace: '' });
}
/** For the app: the payments taken at events for pre-orders kept elsewhere, as money only (no title). */
function poPaysFor_(sales) {
  return (sales || []).filter(function (x) { return x.payAt; }).map(function (x) {
    return { saleId: x.saleId, bundle: x.bundle, ts: x.payAt.t, location: x.payAt.l, soldBy: x.payAt.b, soldById: x.payAt.i, type: 'SALE', bookId: '', qty: 1, name: x.name,
      p1type: x.p1type, p1cur: x.p1cur, p1amt: x.p1amt, p2type: x.p2type, p2cur: x.p2cur, p2amt: x.p2amt, pmore: x.pmore, pending: false, paid: true, delivered: !!x.delivered, poPay: true };
  });
}
function doMarkPaid(p) {
  var saleId = String(p.saleId);
  var all = objectsOf_('_sales');
  for (var i = 0; i < all.length; i++) {
    if (String(all[i].saleId) !== saleId) continue;
    var o = all[i];
    var set = {};

    /* A pending sale is recorded without a payment type (b372, Gita: "When you
       mark a payment as pending it should omit the payment type. When you mark
       the sale as paid the app should ask you for the type of payment"). The
       type chosen when it is marked paid goes on every payment of the sale. */
    var payType = String(p.payType || '').trim();
    if (pendingFlag_(o) && !payType && [o.p1type, o.p2type].concat(pmoreRead_(o.pmore).map(function (l) { return l && l.type; }))
          .some(function (t) { return String(t || '') === PENDING_TYPE_; }))
      throw new Error('Choose how it was paid.');
    if (pendingFlag_(o) && payType) {
      if (payType === PENDING_TYPE_ || payType === 'Gift') throw new Error('Choose how it was paid.');
      if (String(o.p1type)) set.p1type = payType;
      payPlaceSet_(o, p.payLoc, set);   // b647
      if (String(o.p2type)) set.p2type = payType;
      var more = pmoreRead_(o.pmore);
      if (more.length) set.pmore = JSON.stringify(more.map(function (l) { return { type: payType, cur: l.cur, amt: l.amt }; }));
    }
    var due = dueAmt_(o), dueCur = dueCur_(o);
    /* b550 (Gita, 22 Dec 5:06 PM IST: "When I click "settle" have it ask me the payment type for how the buyer is
       settling. This way, if they originally paid in cash, but settled with another form of payment, we can record
       this accurately."): the balance goes in as a payment of the type chosen (p.setType), in the currency owed. */
    var setType = String(p.setType || '').trim();
    if (!pendingFlag_(o) && due > 0 && setType && setType !== PENDING_TYPE_ && setType !== 'Gift') {
      if (String(o.p1type) === setType && String(o.p1cur) === dueCur) set.p1amt = round2_((Number(o.p1amt) || 0) + due);
      else if (String(o.p2type) === setType && String(o.p2cur) === dueCur) set.p2amt = round2_((Number(o.p2amt) || 0) + due);
      else if (!String(o.p1type)) { set.p1type = setType; set.p1cur = dueCur; set.p1amt = due; }
      else if (!String(o.p2type)) { set.p2type = setType; set.p2cur = dueCur; set.p2amt = due; }
      else {
        var mo = pmoreRead_(o.pmore).slice(), hit = null;
        mo.forEach(function (l) { if (!hit && l && String(l.type) === setType && String(l.cur) === dueCur) hit = l; });
        if (hit) hit.amt = round2_((Number(hit.amt) || 0) + due); else mo.push({ type: setType, cur: dueCur, amt: due });
        set.pmore = JSON.stringify(mo);
      }
    } else if (!pendingFlag_(o) && due > 0) {
      if (String(o.p1cur) === dueCur) {
        set.p1amt = (Number(o.p1amt) || 0) + due;
      } else if (String(o.p2type) && String(o.p2cur) === dueCur) {
        set.p2amt = (Number(o.p2amt) || 0) + due;
      } else if (!String(o.p2type)) {
        set.p2type = String(o.p1type) || 'Cash';
        set.p2cur = dueCur;
        set.p2amt = due;
      } else {
        // Both slots taken and neither is in the right currency. Convert into
        // the first leg's currency so the money is not simply lost.
        // (Any currency: pounds used to be converted at the euro rate. b214)
        var conv = toUSD_(due, dueCur);
        var c1 = String(o.p1cur);
        var per = c1 === 'USD' ? 1 : c1 === 'PLN' ? plnPerUsd_() : c1 === 'EUR' ? eurPerUsd_() : perUsd_(c1);
        if (!(per > 0) || !(conv > 0)) throw new Error('No exchange rate for ' + (per > 0 ? dueCur : c1) + ' yet, so the balance cannot be added to this sale. Try again in a minute.');
        set.p1amt = round2_((Number(o.p1amt) || 0) + conv * per);
      }
    }

    set.pending = false;
    set.paid = true;
    set.dueamt = 0;
    set.duecur = '';
    dbUpdate_('_sales', firstOnly_({ saleId: saleId }), set);
    markDirty_(String(o.location));
    return;
  }
  throw new Error('That sale is no longer in the log.');
}

/* b464 (Gita, 18 Dec): "Rather than just 'settled' it needs to have 'Next payment' button. When pressed, it pops
   up a window where you can enter the amount paid, and then it will automatically calculate how much is left/when
   the next payment is due, etc. (Sometimes we may not get the promised installment, so this needs to be flexible.)"
   One payment of any size towards a sale (or each sale of a multi-book sale in turn), in the currency owed.
   A sale with nothing collected yet becomes part paid; what is left stays owed; paid off, it is paid. Only the
   sale rows touched are written. */
function doInstPay(p) {
  var payType = String(p.payType || '').trim();
  if (!payType || payType === PENDING_TYPE_ || payType === 'Gift') throw new Error('Choose how it was paid.');
  var amt = round2_(Number(p.amt) || 0);
  if (!(amt > 0)) throw new Error('Type the amount paid.');
  var cur = String(p.cur || '').toUpperCase();
  var bundle = String(p.bundle || ''), id = String(p.saleId || '');
  var rows = objectsOf_('_sales').filter(function (x) { return bundle ? String(x.bundle || '') === bundle : String(x.saleId) === id; });
  if (!rows.length) throw new Error('That sale is no longer in the log.');
  var owedOf = function (o) {
    if (pendingFlag_(o)) {
      var t = 0, c = '';
      normalizeLegs_([{ type: o.p1type, cur: o.p1cur, amt: o.p1amt }, { type: o.p2type, cur: o.p2cur, amt: o.p2amt }].concat(pmoreRead_(o.pmore)))
        .forEach(function (l) { if (l.type === 'Gift') return; c = c || String(l.cur); if (String(l.cur) === c) t += Number(l.amt) || 0; });
      return { amt: round2_(t), cur: c || cur };
    }
    return { amt: dueAmt_(o), cur: dueCur_(o) };
  };
  var left = amt, owedAll = 0, owedCur = '';
  rows.forEach(function (o) {
    var w = owedOf(o); if (!(w.amt > 0)) return;
    owedCur = owedCur || w.cur;
    if (w.cur === owedCur) owedAll += w.amt;
  });
  if (!(owedAll > 0)) throw new Error('Nothing is owed on this sale.');
  if (cur && cur !== owedCur) throw new Error('Type the payment in ' + owedCur + ', the currency it is owed in.');
  if (amt > owedAll + 0.005) throw new Error('That is more than is owed (' + round2_(owedAll) + ' ' + owedCur + ').');
  rows.forEach(function (o) {
    if (!(left > 0.004)) return;
    var w = owedOf(o); if (!(w.amt > 0) || w.cur !== owedCur) return;
    var pay = Math.min(left, w.amt), rest = round2_(w.amt - pay), set = {};
    left = round2_(left - pay);
    if (pendingFlag_(o)) {
      set = { p1type: payType, p1cur: owedCur, p1amt: round2_(pay), p2type: '', p2cur: '', p2amt: '', pmore: '', pending: false };
      payPlaceSet_(o, p.payLoc, set);   // b647
    } else {
      var more = pmoreRead_(o.pmore); more.push({ type: payType, cur: owedCur, amt: round2_(pay) });
      set = { pmore: JSON.stringify(more) };
    }
    if (rest > 0.004) { set.paid = false; set.dueamt = rest; set.duecur = owedCur; }
    else { set.paid = true; set.dueamt = 0; set.duecur = ''; }
    dbUpdate_('_sales', firstOnly_({ saleId: String(o.saleId) }), set);
    markDirty_(String(o.location));
  });
  return { left: round2_(owedAll - amt), cur: owedCur };
}

/* ============================ LOOKUPS ============================ */

/* Titles added after the app shipped — a Spanish edition, a Macedonian
   Adventures. They behave exactly like the built-in list from here on. */
/* ---- Consignment ----------------------------------------------------------

   Sometimes a local group prints their own translation and we sell it alongside
   ours: same table, same sellers, same cash box. The books are theirs, so their
   sales must stay out of every tour total, and their share of the takings has to
   be tracked until it is handed over.

   Modeled as ownership on the title itself, so a seller taps the book exactly
   as they would any other and the separation happens behind them. */
function partnersAll_() {
  return objectsOf_('_partners')
    .filter(function (x) { return x && x.partnerId && !truthyCell_(x.archived); })
    .map(function (x) {
      var o = { partnerId: String(x.partnerId), regionId: String(x.regionId || ''),
                name: String(x.name || ''), note: String(x.note || '') };
      // A group can belong to one event only (b225); sent only when it does.
      if (x.eventId) o.eventId = String(x.eventId);
      return o;
    });
}
function partnerById_(id) {
  var all = partnersAll_();
  for (var i = 0; i < all.length; i++) if (all[i].partnerId === String(id)) return all[i];
  return null;
}
/** Which partner owns this title, or '' when it is the tour's own. */
function partnerOfBook_(bookId) {
  var b = bookById_(bookId);
  return (b && b.partnerId) ? String(b.partnerId) : '';
}
function isPartnerBook_(bookId) { return !!partnerOfBook_(bookId); }
/** A sale that belongs to a consignment partner rather than the tour. */
function isPartnerSale_(sale) {
  return sale && sale.bookId ? isPartnerBook_(String(sale.bookId)) : false;
}
/** Only the tour's own sales — what every total should be built from. */
function tourSales_() {
  return objectsOf_('_sales').filter(function (r) { return !isPartnerSale_(r); });
}

/* Save a consignment title — name, kind, prices and stock — in ONE request.

   The dialog used to fire up to four separate calls in sequence: rename, then
   add, then prices, then stock. Each round trip to Apps Script costs a second
   or more, so a save that does milliseconds of work took several seconds, and
   any one of the four failing left the rest half-done. */
function doSaveConsignBook(p) {
  var bookId = String(p.bookId || '');
  var name = String(p.name || '').trim();
  if (!name) throw new Error('Give the title a name.');
  var cat = normCat_(p.cat);

  if (bookId) {
    doRenameBook({ bookId: bookId, name: name, cat: cat });
  } else {
    bookId = doAddBook({ name: name, cat: cat, partnerId: String(p.partnerId || '') });
  }

  if (p.prices && Object.keys(p.prices).length) {
    var pr = {}; pr[bookId] = p.prices;
    doSetPrices({ regionId: String(p.regionId || ''), prices: pr });
  }
  if (p.stock !== undefined && p.stock !== null && p.stock !== '') {
    doSetStockBulk({ location: String(p.location || ''),
                     items: [{ bookId: bookId, qty: Number(p.stock) || 0 }],
                     override: true });
  }
  return bookId;
}

function doSavePartner(p) {
  var name = String(p.name || '').trim();
  if (!name) throw new Error('Give the partner a name.');
  var regionId = String(p.regionId || '');
  if (!regionById_(regionId)) throw new Error('Pick a region.');
  var id = String(p.partnerId || '');
  /* Which event it belongs to, if just one (b225): its titles are then offered
     there and not at the region's other events. '' is the whole region. */
  var eventId = (p.eventId === undefined || p.eventId === null) ? null : String(p.eventId);
  if (eventId) {
    var ev = eventById_(eventId);
    if (!ev || String(ev.regionId) !== regionId) throw new Error('That event is not in this region.');
  }
  if (eventId !== null && (eventId || dbCols_('_partners').indexOf('eventId') >= 0)) dbAddCols_('_partners', ['eventId']);
  else eventId = null;
  if (id) {
    var pSet = { name: name, note: String(p.note || '').trim() };
    if (p.archived !== undefined) pSet.archived = !!p.archived;
    if (eventId !== null) pSet.eventId = eventId;
    dbUpdate_('_partners', { partnerId: id }, pSet);
  } else {
    id = 'pt_' + Utilities.getUuid().slice(0, 6);
    var row = { partnerId: id, regionId: regionId, name: name, note: String(p.note || '').trim(),
                createdAt: new Date(), archived: false };
    if (eventId !== null) row.eventId = eventId;
    dbInsert_('_partners', row);
  }
  markDirtyRegions_([regionId]);
  return id;
}

/** Record money handed over to a partner. */
/* Money handed to a consignment group — several currencies in one request, for
   the same reason as above. */
function doPartnerPayout(p) {
  var partnerId = String(p.partnerId || '');
  if (!partnerById_(partnerId)) throw new Error('That partner is no longer listed.');
  var items = (p.items && p.items.length) ? p.items : [{ cur: p.cur, amt: p.amt }];
  var known = allCurrencies_();
  var clean = items.map(function (it) {
    return { cur: String(it.cur || '').toUpperCase(), amt: Number(it.amt) || 0 };
  }).filter(function (it) { return it.amt > 0; });
  if (!clean.length) throw new Error('Enter an amount.');
  clean.forEach(function (it) {
    if (known.indexOf(it.cur) < 0) throw new Error(it.cur + ' is not one of the tour currencies.');
  });
  var pt = partnerById_(partnerId);
  var reg = pt ? regionById_(pt.regionId) : null;
  var fromLoc = String(p.fromLoc || (reg ? reg.whLoc : ''));
  var isCash = String(p.method || 'Cash') === 'Cash';

  /* Named by the app where it gave a name, so a hand-over re-sent after a slow
     reply is recognized rather than paid a second time. */
  var payBase = String(p.payoutId || '').replace(/[^A-Za-z0-9_\-]/g, '').slice(0, 40);
  clean.forEach(function (it, i) {
    var rowId = payBase ? (payBase + '_' + i) : ('P' + Utilities.getUuid().slice(0, 7));
    if (payBase) {
      var seen = objectsOf_('_payouts').some(function (x) { return String(x.id) === rowId; });
      if (seen) return;                      // already recorded — a resend
    }
    dbAddCols_('_payouts', ['by', 'byId']);
    dbInsert_('_payouts', { by: String(_cashBy || ''), byId: String(_meEmail || '').toLowerCase(), id: rowId, partnerId: partnerId, ts: new Date(), cur: it.cur, amt: it.amt,
                            note: String(p.note || '').trim(), method: String(p.method || 'Cash') });
    /* Cash handed over physically leaves the box, so the tracker has to see it
       go. A digital hand-over never touched the box, so it doesn't. */
    if (isCash && fromLoc && cashValidAcct_(fromLoc)) {
      cashAppend_({ kind: 'MOVE', fromAcct: fromLoc, toAcct: 'BANK',
        cur: it.cur, amt: it.amt,
        note: 'Handed to ' + (pt ? pt.name : 'consignment') + (p.note ? ' — ' + p.note : ''),
        purpose: 'CONSIGN_OUT' });
    }
  });
  sheetMemoClear_();
  markDirtyRegions_(pt ? [pt.regionId] : []);
}

/** Taken in for a partner, handed over, and what is still owed to them. */
/* What a partner is owed, broken down by how the money arrived.

   Cash gets handed back as cash; a PayPal payment has to be sent on by PayPal.
   Tracking each method separately means the app can offer "Deliver Cash",
   "Deliver PayPal" and so on, and know what is outstanding on each. */
/* Every group's figures in one pass over the sales.

   partnerTally_ walks the whole sales list per group, so three groups meant
   three full passes. Building them together keeps it to one however many groups
   there are. */
var _tallyMemo = null;
function partnerTallies_() {
  if (_tallyMemo) return _tallyMemo;
  var out = {};
  partnersAll_().forEach(function (pt) {
    out[pt.partnerId] = { took: {}, paid: {}, owed: {}, byMethod: {}, sold: 0, preordered: 0 };
  });
  function bag(t, method) {
    return t.byMethod[method] || (t.byMethod[method] = { took: {}, paid: {}, owed: {} });
  }
  objectsOf_('_sales').forEach(function (r) {
    var pid = partnerOfBook_(String(r.bookId));
    var t = pid && out[pid];
    if (!t) return;
    if (String(r.type) === 'PREORDER') t.preordered++; else t.sold++;
    if (!received_(r)) return;
    eachLeg_(r, function (leg) {
      t.took[leg.cur] = (t.took[leg.cur] || 0) + leg.amt;
      var mm = bag(t, leg.type);
      mm.took[leg.cur] = (mm.took[leg.cur] || 0) + leg.amt;
    });
  });
  objectsOf_('_payouts').forEach(function (x) {
    var t = out[String(x.partnerId)];
    if (!t) return;
    var cur = String(x.cur), amt = Number(x.amt) || 0;
    t.paid[cur] = (t.paid[cur] || 0) + amt;
    var mm = bag(t, String(x.method || 'Cash'));
    mm.paid[cur] = (mm.paid[cur] || 0) + amt;
  });
  /* A cost that belongs to a consignment group — its share of a card fee, say —
     comes off what the group is owed, not off our own net. Tagged with a
     payment type, it also comes off that method's figure (a card fee against
     Card), which is what the Deliver buttons hand over. */
  objectsOf_('_costs').forEach(function (c) {
    var t = out[String(c.partnerId || '')];
    if (!t) return;
    var cur = String(c.cur), amt = Number(c.amt) || 0;
    t.costs = t.costs || {};
    t.costs[cur] = (t.costs[cur] || 0) + amt;
    if (c.payType) {
      var mm = bag(t, String(c.payType));
      mm.costs = mm.costs || {};
      mm.costs[cur] = (mm.costs[cur] || 0) + amt;
    }
  });
  Object.keys(out).forEach(function (pid) {
    var t = out[pid];
    var cost = t.costs || {};
    var owe = function (took, paid, cst) {
      var o2 = {};
      Object.keys(took).concat(Object.keys(paid), Object.keys(cst)).forEach(function (c) {
        o2[c] = (took[c] || 0) - (paid[c] || 0) - (cst[c] || 0);
      });
      return o2;
    };
    t.owed = owe(t.took, t.paid, cost);
    t.costs = cost;
    Object.keys(t.byMethod).forEach(function (mth) {
      var mm = t.byMethod[mth];
      mm.owed = owe(mm.took, mm.paid, mm.costs || {});
      mm.costs = mm.costs || {};
    });
  });
  _tallyMemo = out;
  return out;
}

function partnerTally_(partnerId) {
  return partnerTallies_()[String(partnerId)] ||
         { took: {}, paid: {}, owed: {}, byMethod: {}, sold: 0, preordered: 0 };
}

function customBooks_() {
  return objectsOf_('_custombooks').filter(function (b) { return b && b.id && b.name; })
    .map(function (b) {
      return { id: String(b.id), name: String(b.name),
               cat: normCat_(b.cat), usd: 0, pln: 0, eur: 0,
               partnerId: String(b.partnerId || '') };
    });
}
/* The catalog, built once per request and looked up by id.

   It used to be rebuilt on every single lookup, and every lookup then scanned
   it from the start. Consignment made that expensive: working out what a group
   is owed asks "whose book is this?" for every sale, so the whole catalog was
   reassembled once per sale per group. An index turns that into one build and a
   direct lookup. */
var _bookMemo = null, _bookIndex = null;
function bookMemoClear_() { _bookMemo = null; _bookIndex = null; _tallyMemo = null; }

/* The catalog in the order it should be shown.

   A book carries a 'sort' if it has been placed by hand; anything unplaced
   keeps its natural order behind the placed ones, so adding a title puts it at
   the end rather than somewhere arbitrary. */
function bookOrder_() {
  var o = {};
  objectsOf_('_books').forEach(function (b) {
    if (b && b.id && b.sort !== '' && b.sort !== null && b.sort !== undefined) o[String(b.id)] = Number(b.sort);
  });
  objectsOf_('_custombooks').forEach(function (b) {
    if (b && b.id && b.sort !== '' && b.sort !== null && b.sort !== undefined) o[String(b.id)] = Number(b.sort);
  });
  return o;
}

/* The app's standard titles, with any new name or section given them in the
   app (b412, Gita: "this should also be where we can edit titles of books").
   One _meta row, 'bookEdits' = {id: {name, cat}}, so a rename writes one row. */
function bookEdits_() {
  var raw = getMeta_('bookEdits', '');
  if (!raw) return {};
  try { var o = typeof raw === 'string' ? JSON.parse(raw) : raw; return o && typeof o === 'object' ? o : {}; } catch (e) { return {}; }
}
function stdBooks_() {
  var ed = bookEdits_();
  if (!Object.keys(ed).length) return BOOKS;
  return BOOKS.map(function (b) {
    var e = ed[b.id]; if (!e) return b;
    var c = {}; Object.keys(b).forEach(function (k) { c[k] = b[k]; });
    if (e.name) c.name = String(e.name);
    if (e.cat) c.cat = normCat_(e.cat);
    return c;
  });
}
function allBooks_() {
  if (!_bookMemo) _bookMemo = stdBooks_().concat(customBooks_());
  return _bookMemo;
}

/* The catalog as a given region wants it shown.

   Order lives on the region, so Poland can lead with what sells in Poland
   without rearranging Macedonia. A title the region has not placed keeps its
   natural position behind the ones it has. */
/* The titles a region offers, in the order it has chosen.

   Two functions of this name existed — one limiting a region to its chosen
   titles, one putting them in its chosen order — and the later silently
   replaced the earlier. This one does both. */
function booksForRegion_(regionId) {
  var reg = regionById_(String(regionId || ''));
  var list = allBooks_();
  if (reg && reg.books && reg.books.length) {
    list = list.filter(function (b) { return reg.books.indexOf(b.id) >= 0; });
  }
  var raw = reg ? String(reg.bookOrder || '') : '';
  if (!raw) return list;
  var rank = {};
  raw.split(',').forEach(function (id, i) { rank[String(id).trim()] = i; });
  return list.map(function (b, i) { return { b: b, i: i }; })
    .sort(function (x, y) {
      var a = rank[x.b.id], c = rank[y.b.id];
      var aHas = a !== undefined, cHas = c !== undefined;
      if (aHas && cHas && a !== c) return a - c;
      if (aHas && !cHas) return -1;
      if (!aHas && cHas) return 1;
      return x.i - y.i;
    })
    .map(function (x) { return x.b; });
}

/* Record a hand-picked order for the books, for ONE region.

   Each region sells differently — what moves in Poland is not what moves in
   Macedonia — so the order is kept per region rather than tour-wide. It is
   stored on the region itself, as a list of ids; anything not in that list
   keeps its natural place behind the ones that are. */
function doReorderBooks(p) {
  var ids = (p.ids || []).map(String);
  if (!ids.length) throw new Error('Nothing to reorder.');
  var regionId = String(p.regionId || '');
  /* The whole season, trickling down to the regions ticked (b386, Gita: "a
     trickle down effect ... the ability to choose which regions changes
     trickle down to"). The season keeps the order too, for regions without
     one of their own; each ticked region whose order differs is rewritten,
     and no other row is touched. */
  if (p.regionIds) {
    var want = ids.join(','), done = [];
    setMeta_('bookOrder:' + activeSeasonId_(), want);
    dbAddCols_('_regions', REGION_HEADERS);
    seasonRegionIds_(p.regionIds).forEach(function (rid) {
      var row = null;
      objectsOf_('_regions').some(function (r) { if (String(r.regionId) === rid) { row = r; return true; } return false; });
      if (!row || String(row.bookOrder || '') === want) return;
      dbUpdate_('_regions', { regionId: rid }, { bookOrder: want });
      done.push(rid);
    });
    bookMemoClear_();
    markDirtyAll_();
    return { regions: done.length };
  }
  /* No region means the whole season: the order every region falls back to
     when it has not set one of its own. */
  if (!regionId) {
    setMeta_('bookOrder:' + activeSeasonId_(), ids.join(','));
    bookMemoClear_();
    markDirtyAll_();
    return ids.join(',');
  }
  if (!regionById_(regionId)) throw new Error('Pick a region.');

  dbAddCols_('_regions', REGION_HEADERS);
  dbUpdate_('_regions', { regionId: regionId }, { bookOrder: ids.join(',') });
  bookMemoClear_();
  markDirtyRegions_([regionId]);
}
function bookIndex_() {
  if (!_bookIndex) {
    _bookIndex = {};
    allBooks_().forEach(function (b) { _bookIndex[b.id] = b; });
  }
  return _bookIndex;
}

/* Payment QR codes. Scope 'SEASON' means every region can show it; a regionId
   scopes it to that region alone. Images are stored as data URLs so there is no
   second place for files to live (and nothing to break when a link rots). */
/* b606 (Gita, 26 Dec 2026, "Yes to both"): the pictures no longer travel with every refresh (4.4 MB each time anyone
   saved). The page is sent a short name for each, made from the picture itself, and asks for a picture only when it does
   not have it yet (qrPics). The same picture always has the same name; a changed one has a new name. index.html's
   qrRefOf makes the same names. */
var QR_REF_MIN = 2000;                    // a tiny picture is sent as it is
var _qrRefMemo = new Map(), _qrShort = false;
function qrRef_(src) {
  src = String(src || '');
  if (src.length <= QR_REF_MIN || src.slice(0, 5) !== 'data:') return src;
  if (_qrRefMemo.has(src)) return _qrRefMemo.get(src);
  var a = 2166136261, b = 5381;
  for (var i = 0; i < src.length; i++) { var c = src.charCodeAt(i); a = Math.imul(a ^ c, 16777619); b = Math.imul(b, 33) + c | 0; }
  if (_qrRefMemo.size >= 20) _qrRefMemo.clear();     // they are big: only a few are kept in memory
  var ref = 'qr:' + (a >>> 0).toString(36) + '.' + (b >>> 0).toString(36) + '.' + src.length;
  _qrRefMemo.set(src, ref);
  return ref;
}
/* A page from before b606 does not know the short names: it is sent the pictures themselves, as before. */
function qrFull_(json) {
  if (_qrShort || json.indexOf('"src":"qr:') < 0) return json;
  var by = {};
  objectsOf_('_qr').forEach(function (q) { if (q && q.src) by[qrRef_(q.src)] = String(q.src); });
  return json.replace(/"src":"(qr:[a-z0-9.]+)"/g, function (m, ref) { return by[ref] ? '"src":' + JSON.stringify(by[ref]) : m; });
}
function doQrSave(p) {
  var scope = String(p.scope || SEASON);
  // b606: a picture that has not changed comes back by its short name.
  var full = {};
  objectsOf_('_qr').forEach(function (q) { if (q && q.src) full[qrRef_(q.src)] = String(q.src); });
  p.rows = (p.rows || []).map(function (r) {
    var src = String(r.src || '');
    if (src.slice(0, 3) === 'qr:') {
      if (!full[src]) throw new Error('The picture of "' + String(r.label || 'a code') + '" is no longer saved. Remove it and add it again.');
      src = full[src];
    }
    return { id: r.id, label: r.label, caption: r.caption, src: src };
  });
  var kept = objectsOf_('_qr')
    .filter(function (q) { return q && q.id && String(q.scope || '') !== scope; })
    .map(function (q) {
      return { id: String(q.id), scope: String(q.scope || ''), label: String(q.label || ''),
               caption: String(q.caption || ''), src: String(q.src || ''), sort: Number(q.sort) || 0 };
    });
  var mine = (p.rows || []).map(function (r, i) {
    return { id: String(r.id || ('Q' + Utilities.getUuid().slice(0, 7))),
             scope: scope, label: String(r.label || '').trim(),
             caption: String(r.caption || '').trim(), src: String(r.src || ''), sort: i };
  }).filter(function (r) { return r.label && r.src; });
  dbSave_('_qr', kept.concat(mine), ['id','scope','label','caption','src','sort']);
  markDirtyAll_();
}

/* The order the QR codes are shown in on one page (b355, Gita: "change the
   order of the QR codes at any time at event lead and higher"). Kept per page
   (a region, or the tour-wide page as SEASON), as a list of code ids in _meta
   "qrOrder:<scope>", so a region can put a tour-wide code where it likes
   without moving it anywhere else. Codes not in the list keep their own order
   after the listed ones. Works at a closed place too. */
function qrOrderAll_() {
  var out = {};
  objectsOf_('_meta').forEach(function (r) {
    var k = String(r.key || '');
    if (k.indexOf('qrOrder:') !== 0) return;
    try { var v = JSON.parse(String(r.value || '[]')); if (v && v.length) out[k.slice(8)] = v.map(String); } catch (e) {}
  });
  return out;
}
function doQrOrder(p) {
  var scope = String(p.scope || SEASON);
  var ids = (p.ids || []).map(String).filter(Boolean);
  setMeta_('qrOrder:' + scope, JSON.stringify(ids));
  markDirtyAll_();
}

/* ---- Set Opening Stock (b376, practice first; Gita, 8 Dec 2026) ----
   "How much stock did we bring? How much did we sell?" The app works out what
   each place was brought from its own stock movements; this keeps only the
   numbers someone typed over it, and the opening date, for one place (an
   event, a region, a season or Global Level) in ONE _meta row,
   "openStk:<place>" = {d:'YYYY-MM-DD', o:{bookId:n}, l:{bookId:n}}: o is the
   opening stock, l the stock added later. Informational only: the shelf
   never changes. One row written per save (Cloudflare rows-written rule). */
function openStockAll_() {
  var out = {};
  objectsOf_('_meta').forEach(function (r) {
    var k = String(r.key || '');
    if (k.indexOf('openStk:') !== 0) return;
    try { var v = JSON.parse(String(r.value || '{}')); if (v && typeof v === 'object') out[k.slice(8)] = v; } catch (e) {}
  });
  return out;
}
/* Contact pairings (b508, practice; Gita, 20 Dec: "if this happens again, and there are two numbers with two
   separate names, please build something where you can choose what is correct. ... the newest pairing should not
   always win."). When a typed name and number clash with a saved contact, the person chooses which pairing is right;
   that choice is one _meta row, "ctPair:<last 8 digits>" = {n, p}, and from then on it beats every typed pairing for
   that number and that name, for everyone. A Profile in the app still beats it (the client applies that). */
function ctPairsAll_() {
  var out = [];
  objectsOf_('_meta').forEach(function (r) {
    var k = String(r.key || ''); if (k.indexOf('ctPair:') !== 0) return;
    var v; try { v = JSON.parse(String(r.value || '')); } catch (e) { return; }
    if (v && v.n && v.p) out.push({ n: String(v.n), p: String(v.p), t: String(v.t || '') });
  });
  return out;
}
function doCtPair(p) {
  var name = String(p.name || '').replace(/\s+/g, ' ').trim().slice(0, 80), phone = String(p.phone || '').trim().slice(0, 30);
  var dg = phone.replace(/\D/g, '').slice(-8);
  if (!name || dg.length < 7) throw new Error('A name and a phone number are needed.');
  var key = 'ctPair:' + dg, old = String(getMeta_(key, ''));
  try { var o = JSON.parse(old || '{}'); if (o && o.n === name && o.p === phone) return 'same'; } catch (e) {}   // the same: write nothing
  setMeta_(key, JSON.stringify({ n: name, p: phone, t: new Date().toISOString() }));
  markDirtyAll_();
}
/* Saved Contacts (b510, practice; Gita, 20 Dec: "Is there somewhere where app developer can see/edit/modify saved
   contacts?"). The typed-in contacts are still read from the batches, shipments and sub-warehouses; an App Developer's
   correction is one _meta row, "ctFix:<the contact's name, letters and digits only>" = {fn, fp, n, p, h, t}: the
   contact as it was (fn, fp), what it should be (n, p), or h = removed from the list. The saved records are never
   rewritten, so an edit writes one row, and ↶ puts the row back. */
function ctFixesAll_() {
  var out = [];
  objectsOf_('_meta').forEach(function (r) {
    var k = String(r.key || ''); if (k.indexOf('ctFix:') !== 0) return;
    var v; try { v = JSON.parse(String(r.value || '')); } catch (e) { return; }
    if (v && v.fn) out.push({ fn: String(v.fn), fp: String(v.fp || ''), n: String(v.n || ''), p: String(v.p || ''), h: !!v.h, t: String(v.t || '') });
  });
  return out;
}
function doCtFix(p) {
  var fn = String(p.fromName || '').replace(/\s+/g, ' ').trim().slice(0, 80), fp = String(p.fromPhone || '').trim().slice(0, 30);
  var name = String(p.name || '').replace(/\s+/g, ' ').trim().slice(0, 80), phone = String(p.phone || '').trim().slice(0, 30), hide = !!p.hide;
  var k = fn.toLowerCase().replace(/[^a-z0-9]/g, '') || fn.toLowerCase().replace(/\s+/g, '');
  if (!k) throw new Error('Which contact?');
  if (!hide && !name) throw new Error('Give the contact a name.');
  var key = 'ctFix:' + k.slice(0, 60), old = String(getMeta_(key, ''));
  try { var o = JSON.parse(old || '{}'); if (o && o.fn === fn && o.fp === fp && o.n === (hide ? '' : name) && o.p === (hide ? '' : phone) && !!o.h === hide) return 'same'; } catch (e) {}
  setMeta_(key, JSON.stringify({ fn: fn, fp: fp, n: hide ? '' : name, p: hide ? '' : phone, h: hide, t: new Date().toISOString() }));
  markDirtyAll_();
}
/* A person's new name, everywhere it is attached (b519, Gita, 21 Dec: "If I go and change my name, it saves, and
   all the registry information attached to it changes. If I am marked as being a courier or receiver, it also
   changes this information on the card AND notifies anyone who has a notification currently active with my name
   on."). Called by the server when someone saves a new name in Profile (or an App Developer changes it in App
   Access), inside the same ↶ as the name itself. Rewritten: the name beside their sign-in wherever the app keeps
   both (batches sent or received, delegations, sales, expenses, cash handovers, stock requests, calls for help),
   and the old name where it was typed by hand as a courier, a receiver or a sub-warehouse keeper (Saved Contacts
   read from those, and their pairings and corrections follow). Only the rows that change are written. The
   Activity Log keeps the names as they were. One _meta row, "rn:<email>" = {f, t, at}, remembers the change for
   30 days, so their active notifications can say so. */
var RENAME_DAYS_ = 30;
function renameKey_(t) {
  var s = String(t || '');
  try { s = s.normalize('NFD').replace(/[\u0300-\u036f]/g, ''); } catch (e) {}
  return s.toLowerCase().replace(/[-\u2010\u2013\u2014_.,'\u2019]+/g, ' ').replace(/\s+/g, ' ').trim();
}
function renamesAll_() {
  var out = [], since = Date.now() - RENAME_DAYS_ * 864e5;
  objectsOf_('_meta').forEach(function (r) {
    var k = String(r.key || ''); if (k.indexOf('rn:') !== 0) return;
    var v; try { v = JSON.parse(String(r.value || '')); } catch (e) { return; }
    if (v && v.f && v.t && (Number(v.at) || 0) >= since && renameKey_(v.f) !== renameKey_(v.t))
      out.push({ e: k.slice(3), f: String(v.f), t: String(v.t), at: Number(v.at) || 0 });
  });
  return out;
}
function renamePerson_(email, from, to) {
  email = String(email || '').toLowerCase();
  from = String(from || '').replace(/\s+/g, ' ').trim(); to = String(to || '').replace(/\s+/g, ' ').trim();
  var F = renameKey_(from);
  if (!email || !F || !to || F === renameKey_(to)) return 0;
  var was = function (x) { return renameKey_(x) === F; };
  var mine = function (id) { return String(id || '').toLowerCase() === email; };
  var json = function (v) { if (v && typeof v === 'object') return v; try { return JSON.parse(String(v || '')); } catch (e) { return null; } };
  var n = 0;
  var upd = function (t, fieldsOf) {
    if (!dbHas_(t)) return;
    var cols = dbCols_(t);
    var want = function (o) { var f = fieldsOf(o) || {}, c = {}; Object.keys(f).forEach(function (k) { if (cols.indexOf(k) >= 0 && String(o[k] == null ? '' : o[k]) !== String(f[k])) c[k] = f[k]; }); return c; };
    n += dbUpdate_(t, function (o) { return Object.keys(want(o)).length > 0; }, want);
  };
  // Batches: who sent it, who receives it (by sign-in, or by the name typed before they joined), the courier,
  // each courier's part and its receiver, and the names of those watching it.
  upd('_shipments', function (o) {
    var f = {};
    if (mine(o.sentById) || (!o.sentById && was(o.sentBy))) { if (o.sentBy) f.sentBy = to; }
    if (mine(o.receiverId) || (!o.receiverId && was(o.receiver))) { if (o.receiver) f.receiver = to; }
    if (was(o.carrier)) f.carrier = to;
    var parts = json(o.parts);
    if (Array.isArray(parts)) {
      var ch = false;
      parts.forEach(function (x) {
        if (!x) return;
        if (was(x.carrier)) { x.carrier = to; ch = true; }
        if (x.receiver && (mine(x.receiverId) || (!x.receiverId && was(x.receiver)))) { x.receiver = to; ch = true; }
      });
      if (ch) f.parts = JSON.stringify(parts);
    }
    var m = json(o.monitor);
    if (m && typeof m === 'object') {
      var mc = false;
      if (m.names && m.names[email] && m.names[email] !== to) { m.names[email] = to; mc = true; }
      (Array.isArray(m.notes) ? m.notes : []).forEach(function (x) {
        if (!x) return;
        if (mine(x.toId) && x.to !== to) { x.to = to; mc = true; }
        if (was(x.by)) { x.by = to; mc = true; }
      });
      if (mc) f.monitor = JSON.stringify(m);
    }
    return f;
  });
  // Sub-warehouses kept by them (named for the keeper).
  upd('_holders', function (o) { return was(o.name) ? { name: to } : null; });
  upd('_sales', function (o) { return mine(o.soldById) && o.soldBy ? { soldBy: to } : null; });
  // (b570: stock movements, costs and hand-overs keep the name as it was, like the Activity Log; tapping it finds them all the same.)
  upd('_expenses', function (o) {
    var f = {};
    if (mine(o.byEmail) && o.byName) f.byName = to;
    if (mine(o.forEmail) && o.forName) f.forName = to;
    return f;
  });
  upd('_handovers', function (o) {
    var f = {};
    if (mine(o.fromId) && o.fromName) f.fromName = to;
    if (mine(o.toId) && o.toName) f.toName = to;
    return f;
  });
  upd('_stockreqs', function (o) {
    var f = {};
    if (mine(o.byId) && o.by) f.by = to;
    if (mine(o.toPerson) && o.toName) f.toName = to;
    return f;
  });
  upd('_support', function (o) {
    var f = {};
    if (mine(o.byId) && o.by) f.by = to;
    if (mine(o.toPerson) && o.toName) f.toName = to;
    return f;
  });
  // Saved Contacts: a pairing chosen for them, and a contact merged into their profile, follow the new name.
  objectsOf_('_meta').forEach(function (r) {
    var k = String(r.key || '');
    if (k.indexOf('ctPair:') !== 0 && k.indexOf('ctFix:') !== 0) return;
    var v = json(r.value); if (!v || !v.n || !was(v.n)) return;
    v.n = to; setMeta_(k, JSON.stringify(v)); n++;
  });
  // Remembered for their notifications; renamed again within the 30 days, the oldest name is kept.
  var key = 'rn:' + email, old = json(getMeta_(key, ''));
  var keepOld = old && old.f && (Number(old.at) || 0) >= Date.now() - RENAME_DAYS_ * 864e5;
  setMeta_(key, JSON.stringify({ f: keepOld ? String(old.f) : from, t: to, at: Date.now() }));
  if (n) markDirtyAll_();
  return n;
}
/* Stock Markers (b413, practice; Gita, 13 Dec: "Set opening stock should be 'Set Stock Marker'. I
   should be able to set multiple markers and name them. Opening stock for Delhi, Stock for Delhi
   day 2, Day 3"). The opening one stays in "openStk:<place>" (id 'open'); each other marker is one
   _meta row of its own, "stkMark:<place>:<id>" = {n, d, o, l}, so a save writes one row. */
function stockMarksAll_() {
  var out = {};
  objectsOf_('_meta').forEach(function (r) {
    var k = String(r.key || ''), place = '', id = '';
    if (k.indexOf('openStk:') === 0) { place = k.slice(8); id = 'open'; }
    else if (k.indexOf('stkMark:') === 0) { var rest = k.slice(8), i = rest.lastIndexOf(':'); if (i <= 0) return; place = rest.slice(0, i); id = rest.slice(i + 1); }
    else return;
    var v; try { v = JSON.parse(String(r.value || '')); } catch (e) { return; }
    if (!v || typeof v !== 'object') return;
    (out[place] = out[place] || []).push({ id: id, n: String(v.n || ''), d: String(v.d || ''), o: v.o || {}, l: v.l || {} });
  });
  return out;
}
function openStockClean_(m) {
  var out = {};
  Object.keys(m || {}).forEach(function (b) {
    var n = Math.round(Number(m[b]));
    if (b && bookById_(b) && isFinite(n) && n >= 0 && n <= 1000000) out[b] = n;
  });
  return out;
}
function openStockPlaceName_(place) {
  place = String(place || '');
  if (place === HQ_ID || place === 'rg_hq') return 'Global Level';
  var r = regionById_(place); if (r) return r.name;
  var e = eventById_(place); if (e) return e.name;
  var s = seasonById_(place); if (s) return s.name;
  return place;
}
function doOpenStock(p) {
  var place = String(p.place || '').replace(/[^A-Za-z0-9_\-]/g, '').slice(0, 40);
  if (!place) throw new Error('Choose a place first.');
  if (!(place === HQ_ID || regionById_(place) || eventById_(place) || seasonById_(place))) throw new Error('That place is no longer listed.');
  var d = /^\d{4}-\d{2}-\d{2}$/.test(String(p.date || '')) ? String(p.date) : '';
  // b413: which marker ('open' = the opening stock, kept where it always was), and its name.
  var mark = String(p.mark || 'open').replace(/[^A-Za-z0-9_\-]/g, '').slice(0, 24) || 'open';
  var key = mark === 'open' ? 'openStk:' + place : 'stkMark:' + place + ':' + mark;
  if (p.remove) {
    // b426 (Gita, 16 Dec): the opening stock can be taken away too; the app's own numbers come back.
    if (dbDelete_('_meta', { key: key })) markDirtyAll_();
    return;
  }
  /* b426 (Gita, 16 Dec): "you should not be able to overwrite an existing marker (you should be able
     to delete one, but not overwrite one)". */
  if (String(getMeta_(key, '')) !== '') throw new Error('That stock marker is already saved. Take it away first to make it again.');
  var n = String(p.name || '').replace(/\s+/g, ' ').trim().slice(0, 60);
  if (mark !== 'open' && !n) throw new Error('Give the marker a name, e.g. Day 2.');
  var v = { d: d, o: openStockClean_(p.o), l: openStockClean_(p.l) };
  if (n) v.n = n;
  var json = JSON.stringify(v);
  // Nothing changed: write nothing.
  if (String(getMeta_(key, '')) === json) return;
  setMeta_(key, json);
  markDirtyAll_();
}

/* Remove a title from the catalog.

   Only ever a custom or consignment title — the eight standard books stay. A
   title that has been sold is kept, because deleting it would orphan the sales
   that reference it; the honest fix there is to delete those sales first. */
/* Rename a title, or change which kind it is.

   Only ever a custom or consignment title — the standard eight keep their
   names. Sales reference a book by id, so a rename is safe: every past sale
   follows the new name automatically. */
function doRenameBook(p) {
  var id = String(p.bookId || '');
  var name = String(p.name || '').trim();
  if (!name) throw new Error('Give the title a name.');
  var bSet = { name: name };
  if (p.cat) bSet.cat = normCat_(p.cat);
  var found = dbUpdate_('_custombooks', { id: id }, bSet);
  if (!found) {
    // A standard title (b412): its new name and section are kept in one _meta row.
    var std = BOOKS.filter(function (b) { return b.id === id; })[0];
    if (!std) throw new Error('That title is not in the catalogue.');
    var ed = bookEdits_(), e = {};
    if (name !== std.name) e.name = name;
    var cat = bSet.cat || (ed[id] && ed[id].cat) || '';
    if (cat && cat !== std.cat) e.cat = cat;
    if (Object.keys(e).length) ed[id] = e; else delete ed[id];
    setMeta_('bookEdits', JSON.stringify(ed));
  }
  bookMemoClear_();
  markDirtyRegions_(regionsTouchedByBook_(partnerOfBook_(id)));
}

function doDeleteBook(p) {
  var id = String(p.bookId || '');
  var custom = objectsOf_('_custombooks').filter(function (b) { return b && b.id; });
  if (!custom.some(function (b) { return String(b.id) === id; })) {
    throw new Error('That is one of the standard titles and cannot be removed.');
  }
  var sold = objectsOf_('_sales').filter(function (r) { return String(r.bookId) === id; }).length;
  if (sold) {
    throw new Error('This title has ' + sold + ' sale' + (sold === 1 ? '' : 's') +
      ' recorded against it. Delete those first if you really mean to remove it.');
  }
  /* Any stock it still shows is notional once the title is gone, so clear it.
     The map is keyed "location|bookId", so match on the book half rather than
     treating the keys as bare locations. */
  var map = loadInvMap_();
  var held = 0;
  Object.keys(map).forEach(function (key) {
    var bits = String(key).split('|');
    if (bits[bits.length - 1] !== id) return;
    held += Number(map[key]) || 0;
    map[key] = 0;
  });
  if (held) saveInvMap_(map);

  dbSave_('_custombooks', custom.filter(function (b) { return String(b.id) !== id; }));
  // Its prices go with it.
  dbSave_('_prices', objectsOf_('_prices').filter(function (r) { return String(r.bookId) !== id; })
      .map(function (r) {
        return { regionId: String(r.regionId), bookId: String(r.bookId),
                 cur: String(r.cur), price: Number(r.price) || 0 };
      }), ['regionId','bookId','cur','price']);
  // Only where the title actually was needs redrawing.
  markDirtyRegions_(regionsOrdered_().map(function (r) { return r.regionId; }));
  return { removedStock: held };
}

/* The three kinds a title can be. 'other' is for things that are neither a Big
   Book nor an Adventures — it was being silently turned into 'big', so choosing
   it appeared to do nothing. */
function normCat_(v) {
  v = String(v || '').toLowerCase();
  if (v === 'aotm' || v === 'other') return v;
  // b331: a section made in Edit Sections.
  if (/^s_[a-z0-9]{3,20}$/.test(v) && sections_().some(function (x) { return x.id === v; })) return v;
  return 'big';
}

/* ---- Sections (b331, practice first; Gita, 3 Nov) ----
   The kinds of book, in order: Big Books, Adventures and Other always, and any
   Gita makes (Diaries…), each counted on its own. Kept for the whole app (not
   per season), as the catalogue is: [{id, name, color}]. */
var SEC_BUILTIN_ = [{ id: 'big', name: 'Big Books', color: '' }, { id: 'aotm', name: 'Adventures', color: '' }, { id: 'other', name: 'Other', color: '' }];
function sections_() {
  var raw = null;
  try { raw = JSON.parse(String(propGet_('sections') || 'null')); } catch (e) { raw = null; }
  var out = [], seen = {};
  (Array.isArray(raw) ? raw : []).forEach(function (x) {
    if (!x || seen[x.id]) return;
    var id = String(x.id || '');
    if (!(id === 'big' || id === 'aotm' || id === 'other' || /^s_[a-z0-9]{3,20}$/.test(id))) return;
    seen[id] = 1;
    out.push({ id: id, name: String(x.name || '').slice(0, 40) || id, color: /^#[0-9a-fA-F]{6}$/.test(String(x.color || '')) ? String(x.color) : '' });
  });
  SEC_BUILTIN_.forEach(function (b) { if (!seen[b.id]) out.push({ id: b.id, name: b.name, color: '' }); });
  return out;
}
/* The sections as set in Edit Sections: names, colours and order. A section
   left out is gone, and its titles go to Other. */
function doSetSections(p) {
  var old = sections_(), list = Array.isArray(p.sections) ? p.sections.slice(0, 30) : [];
  var out = [], seen = {};
  list.forEach(function (x) {
    if (!x) return;
    var id = String(x.id || '').toLowerCase();
    if (!id || id === 'new') id = 's_' + Math.random().toString(36).slice(2, 10);
    if (!(id === 'big' || id === 'aotm' || id === 'other' || /^s_[a-z0-9]{3,20}$/.test(id)) || seen[id]) return;
    var name = String(x.name || '').replace(/\s+/g, ' ').trim().slice(0, 40);
    if (!name) throw new Error('Every section needs a name.');
    seen[id] = 1;
    out.push({ id: id, name: name, color: /^#[0-9a-fA-F]{6}$/.test(String(x.color || '')) ? String(x.color) : '' });
  });
  SEC_BUILTIN_.forEach(function (b) { if (!seen[b.id]) out.push({ id: b.id, name: b.name, color: '' }); });
  propSet_('sections', JSON.stringify(out));
  // A section taken away: its titles become Other.
  var gone = {};
  old.forEach(function (x) { if (!out.some(function (y) { return y.id === x.id; })) gone[x.id] = 1; });
  if (Object.keys(gone).length) {
    objectsOf_('_custombooks').forEach(function (b) {
      if (b && b.id && gone[String(b.cat || '')]) dbUpdate_('_custombooks', { id: b.id }, { cat: 'other' });
    });
    bookMemoClear_();
  }
  markDirtyAll_();
  return out;
}

/* Which regions a title actually affects.

   A consignment title belongs to one group in one region, so only that region's
   spreadsheet needs redrawing. Flagging the whole tour meant adding one
   Macedonian pamphlet queued a rebuild of every regional file — and because
   Apps Script runs one script at a time, the next thing you did then waited
   behind all of it. That is what made saving feel slow when the work itself is
   milliseconds. */
function regionsTouchedByBook_(partnerId) {
  if (partnerId) {
    var pt = partnerById_(String(partnerId));
    if (pt && pt.regionId) return [String(pt.regionId)];
  }
  return regionsOrdered_().map(function (r) { return r.regionId; });
}

function doAddBook(p) {
  var name = String(p.name || '').trim();
  if (!name) throw new Error('Give the book a title.');
  var cat = normCat_(p.cat);
  var existing = allBooks_();
  for (var i = 0; i < existing.length; i++) {
    if (existing[i].name.toLowerCase() !== name.toLowerCase()) continue;
    /* Add Stock asks "this title, whether new or not" (b245): a device whose
       copy of the catalogue is behind cannot see a title added elsewhere, and
       being told only that it "already exists" left it with no way to choose
       it. The existing one's id is the answer it needs. */
    if (p.orExisting) {
      /* The device named it already (b304) and its stock is queued under that
         name: point the device's id at the title that exists. */
      if (p.id && String(p.id) !== existing[i].id) setMeta_('bookAlias:' + String(p.id), existing[i].id);
      return existing[i].id;
    }
    throw new Error('A book called "' + name + '" already exists.');
  }
  /* Add Stock names the new title itself (b304), so its stock is saved straight
     behind it without waiting for this answer. */
  var want = String(p.id || '');
  var id = /^bk_[a-z0-9]{6,12}$/.test(want) && !bookById_(want) ? want : 'bk_' + Utilities.getUuid().slice(0, 6);
  dbAddCols_('_custombooks', ['id','name','cat','createdAt','partnerId','sort']);
  var rowB = { id: id, name: name, cat: cat, createdAt: new Date(),
               partnerId: String(p.partnerId || ''), sort: '' };
  dbInsert_('_custombooks', rowB);
  bookMemoClear_();
  if (!rowB.partnerId) fillCatPrices_(id, null);
  markDirtyRegions_(regionsTouchedByBook_(p.partnerId));
  return id;
}

/* b328 (Gita, 3 Nov): "when a book is added in any place, it should
   automatically take up the price of the books in the similar category." In
   each region (every season), each currency where every priced title of the
   same kind has one and the same price, the new title gets that price. Where
   the kind's prices differ, or nothing is priced, it is left for a person.
   A price already set is never changed. regionIds null = every region. */
function fillCatPrices_(bookId, regionIds) {
  var book = bookById_(bookId);
  if (!book || book.partnerId || !dbHas_('_prices')) return;
  var cat = book.cat, isReg = {}, only = null;
  objectsOf_('_regions').forEach(function (r) { if (r.regionId) isReg[String(r.regionId)] = 1; });
  if (regionIds) { only = {}; regionIds.forEach(function (r) { only[String(r)] = 1; }); }
  var seen = {}, has = {};
  objectsOf_('_prices').forEach(function (r) {
    var rid = String(r.regionId || ''), bid = String(r.bookId || ''), cur = String(r.cur || '').toUpperCase();
    if (!isReg[rid] || (only && !only[rid]) || !cur) return;
    var amt = Number(r.price);
    if (bid === String(bookId)) { has[rid + '|' + cur] = 1; return; }
    var b = bookById_(bid);
    if (!b || b.partnerId || b.cat !== cat || isNaN(amt) || amt <= 0) return;
    var k = rid + '|' + cur;
    if (!seen[k]) seen[k] = {};
    seen[k][String(amt)] = 1;
  });
  var rows = [], dirty = {};
  Object.keys(seen).forEach(function (k) {
    if (has[k]) return;
    var vals = Object.keys(seen[k]);
    if (vals.length !== 1) return;
    var bits = k.split('|');
    rows.push({ regionId: bits[0], bookId: String(bookId), cur: bits[1], price: Number(vals[0]) });
    dirty[bits[0]] = 1;
  });
  if (!rows.length) return;
  dbInsert_('_prices', rows);
  _priceMemo = null;
  markDirtyRegions_(Object.keys(dirty));
}

function bookById_(id) { return bookIndex_()[id] || null; }
/* A title a device named while another device added the same one (b304): the
   stock saved under the device's id goes to the title that exists. Only ids
   the catalogue does not know are looked up. */
function unaliasBooks_(p) {
  if (!p) return;
  var fix = function (id) {
    id = String(id || '');
    if (!/^bk_/.test(id) || bookById_(id)) return id;
    return String(getMeta_('bookAlias:' + id, '') || id);
  };
  if (p.bookId) p.bookId = fix(p.bookId);
  if (p.items && p.items.forEach) p.items.forEach(function (it) { if (it && it.bookId) it.bookId = fix(it.bookId); });
  if (typeof p.bookIds === 'string' && p.bookIds) p.bookIds = p.bookIds.split(',').map(fix).join(',');
  if (p.fresh && p.fresh.map) p.fresh = p.fresh.map(fix);
  if (p.counts && typeof p.counts === 'object') {
    var c = {};
    Object.keys(p.counts).forEach(function (k) { c[fix(k)] = p.counts[k]; });
    p.counts = c;
  }
}
/* The tour's own catalog. A consignment title is left out of these, so it
   never appears in our stock tables or sales blocks — it has its own sheet.
   allBooks_() still carries everything, so lookups by id always resolve. */
function tourBooks_()  { return allBooks_().filter(function (b) { return !b.partnerId; }); }
function bigBooks_()   { return tourBooks_().filter(function (b) { return b.cat === 'big'; }); }
function bigBooksFor_(regionId) {
  return booksForRegion_(regionId).filter(function (b) { return !b.partnerId && b.cat === 'big'; });
}
function aotmBooks_()  { return tourBooks_().filter(function (b) { return b.cat === 'aotm'; }); }
/* The third kind. Without this, a pamphlet was reported as a Big Book on every
   spreadsheet. */
function otherBooks_() { return tourBooks_().filter(function (b) { return b.cat === 'other'; }); }
function catOf_(id)    { var b = bookById_(id); return b ? b.cat : 'big'; }

/* Returns the whole event, not just its name.

   This used to hand back only the id and name, so anything else on the row —
   which region it belongs to, whether it is closed, which payments it takes —
   was invisible to every caller that used it. */
function eventById_(id) {
  var e = objectsOf_('_events');
  for (var i = 0; i < e.length; i++) {
    if (String(e[i].eventId) !== String(id)) continue;
    var row = e[i];
    return { eventId: String(row.eventId), name: String(row.name),
             regionId: String(row.regionId || ''), closedAt: row.closedAt || '',
             payTypes: String(row.payTypes || '') };
  }
  return null;
}

function locLabel_(loc) {
  // Every kind of place gets a readable name — a warehouse, an event, a devotee
  // storing books, or a batch on the road — so messages and the spreadsheet
  // never fall back to an internal id.
  var regs = regionsOrdered_();
  // b475 (Gita, 19 Dec 12:46 IST): stock additions and transfers name Delhi's warehouse, not "Global Level".
  if (String(loc) === HQ_WH) return HQ_WH_NAME;
  for (var i = 0; i < regs.length; i++) {
    if (regs[i].whLoc === loc) return regs[i].name + ' (Warehouse)';
  }
  // A warehouse in another season (checked before the original id below, which
  // the first region still uses) is named with its season.
  var otherWh = allRegionsEverywhere_().filter(function (r) { return r.whLoc === String(loc); })[0];
  if (otherWh) return otherWh.name + ' (Warehouse, ' + otherWh.seasonName + ')';
  var ev = eventById_(loc);
  if (ev) return ev.name;
  var hs = objectsOf_('_holders');
  for (var j = 0; j < hs.length; j++) {
    if (String(hs[j].holderId) === String(loc)) return String(hs[j].name) + ' (storing books)';
  }
  if (String(loc) === 'BANK' || isRegionBank_(loc)) return bankLabel_(loc);
  var sp = shipmentById_(loc);
  if (sp) {
    var who = sp.mode === 'shipping'
      ? (sp.tracking ? 'courier ' + sp.tracking : 'courier')
      : (sp.carrier || 'a devotee');
    return 'In transit with ' + who +
      (sp.fromRegion === OUTSIDE_ORIGIN ? ' from ' + (sp.origin || 'outside the system') : sp.fromAdd && sp.origin ? ' from ' + sp.origin : '');
  }
  /* A place in ANOTHER season — stock handed over from Europe Tour, say. The
     lookups above only know the current season, so these showed as raw ids
     like "wh_35217d". Named with their season so it is clear where they are. */
  var other = allRegionsEverywhere_().filter(function (r) { return r.whLoc === String(loc); })[0];
  if (other) return other.name + ' (Warehouse, ' + other.seasonName + ')';
  var evAll = objectsOf_('_events').filter(function (e) { return String(e.eventId) === String(loc); })[0];
  if (evAll) {
    var er = allRegionsEverywhere_().filter(function (r) { return r.regionId === String(evAll.regionId); })[0];
    return String(evAll.name) + (er ? ' (' + er.seasonName + ')' : '');
  }
  var gt = goneTo_()[String(loc)];   // b509: a deleted place goes by where its sales went
  if (gt) return locLabel_(gt);
  return loc;
}

function toUSD_(amt, cur) {
  amt = Number(amt) || 0;
  if (!amt) return 0;
  cur = String(cur || '').toUpperCase();
  if (cur === 'USD') return amt;
  var per = perUsd_(cur);
  return per > 0 ? amt / per : 0;
}

/* ---- Dollars from the truth ----

   Local amounts never change; only their dollar value can. In order of trust:
     1. dollars actually received, where entered on the sale (usdActual);
     2. the rates a closed REGION was frozen at, the day it closed;
     3. the rates a closed SEASON was frozen at (getRates_ already returns them);
     4. today's rates, as an estimate.
   Every dollar figure in the spreadsheets goes through the helpers below, so a
   closed region's totals stop moving and add up the same everywhere. */
var _locFxMemo = null;
/** The rates a closed region was frozen at, or null. */
function regionFrozenRates_(r) {
  if (!r || !r.closedAt || !r.frozenRates) return null;
  try { var fr = JSON.parse(r.frozenRates); return (fr && fr.RATES) ? fr.RATES : null; } catch (e) { return null; }
}
/* b470 (Gita 19 Dec): "If dates for the event have been entered, the conversion for dollars should freeze on
   the last day of the event." / "If no date has been entered for the event, this is when [it closes by itself]
   the dollar conversion amounts can freeze." An event's own rates, kept on its row. */
function eventFrozenRates_(e) {
  if (!e || !e.frozenRates) return null;
  try { var fr = JSON.parse(e.frozenRates); return (fr && fr.RATES) ? fr.RATES : null; } catch (x) { return null; }
}
function freezeEventRates_(eventId, given, asOf) {
  var ev = eventById_(String(eventId)); if (!ev) return false;
  var curs = regionCurrencies_(ev.regionId), src = given, when = asOf || '';
  if (!src) { var fx = getRates_(); if (!fx || !(fx.live || fx.frozen)) return false; src = fx.RATES || {}; when = fx.asOf || ''; }
  var out = { USD: 1 };
  for (var i = 0; i < curs.length; i++) { var v = Number(src[curs[i]]); if (!(v > 0)) { if (String(curs[i]).toUpperCase() === 'USD') continue; return false; } out[curs[i]] = v; }
  dbAddCols_('_events', ['frozenRates']);
  dbUpdate_('_events', { eventId: String(eventId) }, { frozenRates: JSON.stringify({ RATES: out, asOf: String(when), frozenAt: new Date().toISOString() }) });
  _locFxMemo = null;
  return true;
}
/* Events whose last day (Finance's dates) has passed and whose rates are not frozen yet, with their
   currencies, for the server to look up that day's rates. */
function eventsToFreeze_(todayIso) {
  var d = {}; try { d = (JSON.parse(propGet_('placeDates') || '{}') || {}).events || {}; } catch (e) { d = {}; }
  var out = [];
  objectsOf_('_events').forEach(function (e) {
    if (!e || !e.eventId || e.frozenRates) return;
    var to = (d[String(e.eventId)] || {}).to || '';
    if (!/^\d{4}-\d{2}-\d{2}$/.test(to) || to >= String(todayIso)) return;
    out.push({ id: String(e.eventId), on: to, curs: regionCurrencies_(e.regionId).filter(function (c) { return String(c).toUpperCase() !== 'USD'; }) });
  });
  return out;
}
/* b470 (Gita 19 Dec): "Once an event has zero stock, all payments are reconciled, and all to-dos are gone, it
   can automatically close." Of the events given, the open ones that are finished: no books on the shelf or on
   their way to it, nothing owed or to deliver, no count or Reconcile gap left, no stock request or cash handover
   waiting, and (if anything was sold there) its money reconciled. */
function autoCloseFind_(ids) {
  var want = {}; (ids || []).forEach(function (id) { if (id) want[String(id)] = 1; });
  var ro0 = autoReopened_();   // b499: reopened by a lead: closed by hand only from then on
  var evs = objectsOf_('_events').filter(function (e) { return e && want[String(e.eventId)] && !e.closedAt && !ro0[String(e.eventId)]; });
  if (!evs.length) return [];
  var map = loadInvMap_(), rec = reconAll_(), ships = shipmentsAll_(), reqs = stockReqsAll_(), hands = handoversAll_(), sales = tourSales_();
  var chg = dbHas_('_change') ? objectsOf_('_change') : [];
  return evs.map(function (e) { return String(e.eventId); }).filter(function (id) {
    for (var k in map) if (k.indexOf(id + '||') === 0 && (Number(map[k]) || 0) > 0) return false;
    if (ships.some(function (x) { return x.status !== 'ARRIVED' && x.toLoc === id; })) return false;
    var o = outstandingAt_([id]); if (o.owed || o.undelivered || o.counts || o.recon) return false;
    if (saleShipOpenAt_([id])) return false;   // b633: a sale not with its buyer yet
    if (reqs.some(function (r) { return r.status === 'open' && r.location === id; })) return false;
    if (hands.some(function (h) { return h.location === id && (h.status === 'waiting' || (h.flag === 'mismatch' && h.status !== 'declined')); })) return false;
    /* b499 (Gita, 20 Dec: "only ... when there is NOTHING pending. No books, no payments pending, no money to be
       reconciled, no pre-orders."): change still owed back from the event is pending too (the app lists it with
       payments owed and pre-orders). */
    if (chg.some(function (c) { return String(c.loc) === id && !String(c.returnedAt || ''); })) return false;
    if (eventCashNotGivenText_(id)) return false;   // b605: its cash not yet given to Rasika
    /* b472 (Gita 19 Dec: "Under the new rules for closing events, Madurai should be closed"): payments
       reconciled = nothing owed and no money gap left (above), not a Reconcile count, which older events never had. */
    var sold = sales.some(function (x) { return String(x.location) === id; });
    if (!sold && !rec.some(function (r) { return r.location === id; }) && !stockEverAt_(id)) return false;   // nothing ever happened there
    return true;
  });
}
/* b472 (Gita 19 Dec): a region closes by itself too, once every event in it is closed and its own warehouse and
   sub-warehouses are as finished as an event must be. */
function autoCloseRegions_(regionIds) {
  var want = {}; (regionIds || []).forEach(function (id) { if (id) want[String(id)] = 1; });
  var regs = objectsOf_('_regions').filter(function (r) { return r && want[String(r.regionId)] && !r.closedAt && String(r.regionId) !== HQ_REGION; });
  if (!regs.length) return [];
  var evs = objectsOf_('_events'), map = loadInvMap_(), ships = shipmentsAll_(), reqs = stockReqsAll_(), hands = handoversAll_();
  var holders = dbHas_('_holders') ? objectsOf_('_holders') : [];
  var ro = autoReopened_();
  return regs.filter(function (r) {
    var rid = String(r.regionId), mine = evs.filter(function (e) { return String(e.regionId) === rid; });
    if (!mine.length || mine.some(function (e) { return !e.closedAt; })) return false;
    if (ro[rid]) return false;   // b499: reopened by a lead: closed by hand only from then on
    var locs = [String(r.whLoc)].concat(holders.filter(function (h) { return String(h.regionId) === rid; }).map(function (h) { return String(h.holderId); }));
    for (var k in map) if ((Number(map[k]) || 0) > 0 && locs.indexOf(k.split('||')[0]) >= 0) return false;
    if (ships.some(function (x) { return x.status !== 'ARRIVED' && (x.toRegion === rid || x.fromRegion === rid); })) return false;
    var o = outstandingAt_(locs.concat(mine.map(function (e) { return String(e.eventId); })));
    if (o.owed || o.undelivered || o.counts || o.recon) return false;
    if (saleShipOpenAt_(locs.concat(mine.map(function (e) { return String(e.eventId); })))) return false;   // b633: a sale not with its buyer yet
    if (reqs.some(function (q) { return q.status === 'open' && (locs.indexOf(q.location) >= 0 || q.toRegion === rid); })) return false;
    if (hands.some(function (h) { return locs.indexOf(h.location) >= 0 && (h.status === 'waiting' || (h.flag === 'mismatch' && h.status !== 'declined')); })) return false;
    return true;
  }).map(function (r) { return String(r.regionId); });
}
/* The hourly look over this season: its open events, then its regions (an event closed now counts at once). */
function autoCloseSweep_() {
  var sid = activeSeasonId_(), regs = objectsOf_('_regions').filter(function (r) { return r && String(r.seasonId) === String(sid) && !r.closedAt; });
  var rids = {}; regs.forEach(function (r) { rids[String(r.regionId)] = 1; });
  var ro = autoReopened_();   // b499: reopened by a person: not closed again by the hourly look
  var evIds = objectsOf_('_events').filter(function (e) { return e && rids[String(e.regionId)] && !e.closedAt && !ro[String(e.eventId)]; }).map(function (e) { return String(e.eventId); });
  return { events: autoCloseFind_(evIds), regions: Object.keys(rids) };
}
/* The events an action touched (its places, its moves, the sale it named), to check for closing. */
function autoCloseCands_(p) {
  p = p || {}; var ids = {};
  ['location', 'fromLoc', 'toLoc', 'from', 'to', 'dest'].forEach(function (k) { if (p[k]) ids[String(p[k])] = 1; });
  if (p.kind === 'event' && p.id) ids[String(p.id)] = 1;
  (Array.isArray(p.moves) ? p.moves : []).forEach(function (m) { if (m && m.from) ids[String(m.from)] = 1; if (m && m.to) ids[String(m.to)] = 1; });
  var sid = String(p.saleId || p.id || ''), bun = String(p.bundle || '');
  if (sid || bun) tourSales_().forEach(function (x) { if ((sid && String(x.saleId) === sid) || (bun && String(x.bundle) === bun)) ids[String(x.location)] = 1; });
  if (p.shipId) { var sh = shipmentById_(String(p.shipId)); if (sh && sh.toLoc) ids[String(sh.toLoc)] = 1; }
  /* b605: cash given on to Rasika may let an event close: the accounts it moved between, and the events whose cash
     went to them first (an event's cash passed to the regional warehouse, which now gives it to Rasika). */
  if (p.action === 'cashMove' || p.action === 'cashMoveAll') {
    var accts = {}; [p.fromAcct, p.toAcct].forEach(function (a) { if (a && String(a) !== 'BANK') accts[String(a)] = ids[String(a)] = 1; });
    objectsOf_('_cash').forEach(function (c) { if (c && String(c.kind) === 'MOVE' && accts[String(c.toAcct)]) ids[String(c.fromAcct)] = 1; });
  }
  if (p.action === 'cashPass') {   // b619: the same, for each part of the transfer
    var pf = {}; (Array.isArray(p.items) ? p.items : []).forEach(function (it) { if (it && it.fromAcct) pf[String(it.fromAcct)] = ids[String(it.fromAcct)] = 1; });
    objectsOf_('_cash').forEach(function (c) { if (c && String(c.kind) === 'MOVE' && pf[String(c.toAcct)]) ids[String(c.fromAcct)] = 1; });
  }
  return autoCloseFind_(Object.keys(ids));
}
function stockEverAt_(loc) {
  try { return objectsOf_('_stockmoves').some(function (m) { return String(m.toLoc) === loc || String(m.fromLoc) === loc; }); } catch (e) { return false; }
}
/** Location -> frozen rates, for every place in a closed region (any season). */
function locFxMap_() {
  if (_locFxMemo) return _locFxMemo;
  var byRegion = {}, out = {};
  objectsOf_('_regions').forEach(function (r) {
    var fx = regionFrozenRates_(r);
    if (!fx) return;
    byRegion[String(r.regionId)] = fx;
    if (r.whLoc) out[String(r.whLoc)] = fx;
  });
  if (Object.keys(byRegion).length) {
    objectsOf_('_events').forEach(function (e) { var fx = byRegion[String(e.regionId || '')]; if (fx) out[String(e.eventId)] = fx; });
    objectsOf_('_holders').forEach(function (h) { var fx = byRegion[String(h.regionId || '')]; if (fx) out[String(h.holderId)] = fx; });
  }
  // b470: an event frozen on its own last day (or when it closed by itself) counts at those rates.
  if (dbCols_('_events').indexOf('frozenRates') >= 0)
    objectsOf_('_events').forEach(function (e) { var fx = eventFrozenRates_(e); if (fx) out[String(e.eventId)] = fx; });
  _locFxMemo = out;
  return out;
}
function ratesForLoc_(loc) { return locFxMap_()[String(loc)] || null; }
/* Dollars received, written down in Finance (b267, several currencies b298):
   location -> {currency: units per dollar} at what the money actually fetched,
   the nearest place's winning (an event's over its region's over its
   season's). The sales side counts at these too (b299, Gita: "make sure those
   two things communicate"). */
function convFxMap_() {
  var list = [];
  try { list = JSON.parse(propGet_('finConv') || '[]') || []; } catch (e) { list = []; }
  if (!list.length) return {};
  var by = {};
  list.forEach(function (c) {
    (Array.isArray(c.parts) ? c.parts : [{ cur: c.cur, amt: c.amt, usd: c.usd }]).forEach(function (x) {
      var cur = String(x.cur || '').toUpperCase(); if (!cur || cur === 'USD') return;
      var o = by[String(c.place)] || (by[String(c.place)] = {}), q = o[cur] || (o[cur] = { amt: 0, usd: 0 });
      q.amt += Number(x.amt) || 0; q.usd += Number(x.usd) || 0;
    });
  });
  var regs = {}, out = {};
  objectsOf_('_regions').forEach(function (r) { if (r && r.regionId) regs[String(r.regionId)] = r; });
  var put = function (loc, ids) {
    var m = {};
    ids.forEach(function (id) { var o = by[id]; if (!o) return; Object.keys(o).forEach(function (cur) {
      if (!(cur in m) && o[cur].amt > 0 && o[cur].usd > 0) m[cur] = o[cur].amt / o[cur].usd; }); });
    if (Object.keys(m).length) out[String(loc)] = m;
  };
  Object.keys(regs).forEach(function (k) { var r = regs[k]; if (r.whLoc) put(r.whLoc, [k, String(r.seasonId || '')]); });
  objectsOf_('_events').forEach(function (e) { var r = regs[String(e.regionId || '')]; if (r && e.eventId) put(e.eventId, [String(e.eventId), String(r.regionId), String(r.seasonId || '')]); });
  objectsOf_('_holders').forEach(function (h) { var r = regs[String(h.regionId || '')]; if (r && h.holderId) put(h.holderId, [String(r.regionId), String(r.seasonId || '')]); });
  return out;
}
/* Location -> a closed season's frozen rates, for every place in it. Inside a
   season getRates_ already returns them; this is for Global Level, which counts
   every season at once. */
var _seasonFxMemo = null;
function seasonFxMap_() {
  if (_seasonFxMemo) return _seasonFxMemo;
  var bySeason = {}, byRegion = {}, out = {};
  if (dbHas_('_seasons')) objectsOf_('_seasons').forEach(function (x) {
    if (!x || !x.closedAt || !x.frozenRates) return;
    try { var fr = JSON.parse(x.frozenRates); if (fr && fr.RATES) bySeason[String(x.seasonId)] = fr.RATES; } catch (e) {}
  });
  if (Object.keys(bySeason).length) {
    objectsOf_('_regions').forEach(function (r) {
      var fx = bySeason[String(r.seasonId || '')];
      if (!fx) return;
      byRegion[String(r.regionId)] = fx;
      if (r.whLoc) out[String(r.whLoc)] = fx;
    });
    objectsOf_('_events').forEach(function (e) { var fx = byRegion[String(e.regionId || '')]; if (fx) out[String(e.eventId)] = fx; });
    objectsOf_('_holders').forEach(function (h) { var fx = byRegion[String(h.regionId || '')]; if (fx) out[String(h.holderId)] = fx; });
  }
  _seasonFxMemo = out;
  return out;
}
/** The frozen rates a place counts at: its closed region's, else its closed season's. */
function truthFxForLoc_(loc) { return ratesForLoc_(loc) || seasonFxMap_()[String(loc)] || null; }
/** Dollars at a place's own rates: a closed region's if it has them, else as usual. */
function toUsdAt_(amt, cur, loc) {
  amt = Number(amt) || 0;
  if (!amt) return 0;
  cur = String(cur || '').toUpperCase();
  if (cur === 'USD') return amt;
  var fx = truthFxForLoc_(loc);
  var per = fx ? Number(fx[cur]) : 0;
  return per > 0 ? amt / per : toUSD_(amt, cur);
}
function hasUsdActual_(s) {
  var v = s ? s.usdActual : '';
  return v !== '' && v !== null && v !== undefined && !isNaN(Number(v)) && Number(v) > 0;
}
/* How far the dollars received move this sale from its estimate: every leg is
   scaled by the same factor, so a breakdown still adds up to the whole. */
function saleFactor_(s) {
  if (!hasUsdActual_(s) || !received_(s)) return 1;
  var est = 0;
  eachLeg_(s, function (l) { if (l.type !== 'Gift') est += toUsdAt_(l.amt, l.cur, s.location); });
  return est > 0 ? Number(s.usdActual) / est : 1;
}
/** One payment leg of a sale, in dollars, from the truth. */
function legTruthUsd_(s, leg, factor) {
  return toUsdAt_(leg.amt, leg.cur, s.location) * (factor === undefined ? saleFactor_(s) : factor);
}
/** A cost, in dollars at its place's rates. */
function costUsd_(c) { return toUsdAt_(c.amt, c.cur, c.location); }

function eachLeg_(s, fn) {
  if (s.p1type) fn({ type: String(s.p1type), cur: String(s.p1cur), amt: Number(s.p1amt) || 0 });
  if (s.p2type) fn({ type: String(s.p2type), cur: String(s.p2cur), amt: Number(s.p2amt) || 0 });
  pmoreRead_(s.pmore).forEach(function (l) { if (l && l.type) fn({ type: String(l.type), cur: String(l.cur), amt: Number(l.amt) || 0 }); });
}
function legsUsd_(s) { var t = 0, f = saleFactor_(s); eachLeg_(s, function (l) { t += legTruthUsd_(s, l, f); }); return t; }

/* Three payment states, from two stored fields:
     pending = true          nothing received; the legs are what is owed
     dueamt  > 0             the legs ARE in hand, and this much is still owed
     neither                 settled
   Rows written before partial payments existed have an empty dueamt, so they
   read exactly as they always did. */
function pendingFlag_(s) {
  return (s.pending === true || s.pending === 'true' || s.pending === 'TRUE') &&
         !(s.paid === true || s.paid === 'true' || s.paid === 'TRUE');
}
function dueAmt_(s) { return Math.max(0, Number(s.dueamt) || 0); }
function dueCur_(s) { return String(s.duecur || 'USD'); }

/** Has the money in the legs actually been collected? */
function received_(s) { return !pendingFlag_(s); }

/* USD helpers used by the season rollup. Kept alongside received_/eachLeg_ so
   every sheet values money the same way. */
function legsUSD_(s) { return legsUsd_(s); }
function dueUSD_(s) { return dueUsd_(s); }

/** Everything still owed on this sale, in USD. */
function dueUsd_(s) {
  if (pendingFlag_(s)) {
    // Nothing paid yet: the whole ticket is outstanding, at the place's rates.
    var t = 0;
    eachLeg_(s, function (l) { t += toUsdAt_(l.amt, l.cur, s.location); });
    return t;
  }
  return toUsdAt_(dueAmt_(s), dueCur_(s), s.location);
}

/** What is still owed, as amounts in the currencies they are owed in. */
function outstanding_(s) {
  var out = [];
  if (pendingFlag_(s)) {
    eachLeg_(s, function (l) { if (l.amt > 0) out.push({ amt: l.amt, cur: l.cur }); });
  } else if (dueAmt_(s) > 0) {
    out.push({ amt: dueAmt_(s), cur: dueCur_(s) });
  }
  return out;
}

function isPaid_(s) { return !pendingFlag_(s) && dueAmt_(s) <= 0; }
function payLabel_(s) {
  var parts = [];
  eachLeg_(s, function (l) { parts.push(l.type + ' ' + l.amt + ' ' + l.cur); });
  return parts.join(' + ');
}
/* The logs keep these in separate columns so the sheet can be sorted and
   filtered by either one. A mixed payment joins both sides with " + ". */
function payTypes_(s) {
  var a = [];
  eachLeg_(s, function (l) { a.push(l.type); });
  return a.join(' + ');
}
/* b368 (Gita, 7 Dec: "the currency amount and type of currency need to be in
   two separate columns… for all spreadsheets"): the amount on its own, a plain
   number when there is one payment (so the sheet can add it up), and the
   currency in the next column. A mixed payment lists each side with " + ",
   and the currency once when both sides share it. */
function payAmounts_(s) {
  var a = [];
  eachLeg_(s, function (l) { a.push(round2_(l.amt)); });
  return a.length === 1 ? a[0] : a.join(' + ');
}
function payCurs_(s) {
  var a = [];
  eachLeg_(s, function (l) { a.push(String(l.cur || '')); });
  var one = a.filter(function (c, i) { return a.indexOf(c) === i; });
  return one.length <= 1 ? (one[0] || '') : a.join(' + ');
}
function round2_(n) { return Math.round((Number(n) || 0) * 100) / 100; }

/* Utilities.formatDate follows the script's locale, so on a Polish-configured
   account "Aug" came out as "sie". Build the stamp from an explicit English
   month list so the sheet reads the same wherever the tour is. */
var EN_MONTHS = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
function stamp_(d) {
  d = d || new Date();
  var tz = Session.getScriptTimeZone();
  var day = Utilities.formatDate(d, tz, 'd');
  var mon = EN_MONTHS[Number(Utilities.formatDate(d, tz, 'M')) - 1] || '';
  var rest = Utilities.formatDate(d, tz, 'yyyy, HH:mm');
  return day + ' ' + mon + ' ' + rest;
}
// Leading apostrophe keeps Sheets from mangling a +48… number into a formula.
function phoneCell_(v) { v = String(v || ''); return v ? "'" + v : ''; }

/* Numbers stored before the column was forced to text come back without their
   leading "+". Nothing can recover it for certain, but a bare number long
   enough to carry a country code almost certainly had one. */
function phoneRead_(v) {
  if (v === null || v === undefined || v === '') return '';
  if (typeof v === 'number') {
    var d = String(Math.round(v));
    return d.length > 9 ? '+' + d : d;
  }
  return String(v).replace(/^'/, '');
}

/* ============================ READABLE TABS ============================ */

function renderAll() {
  markDirtyAll_();
  syncSheets();
}

function displayTabName_(name) {
  var clean = String(name).replace(/[\[\]\*\/\\\?:]/g, ' ').trim().slice(0, 90);
  return clean || 'Event';
}

function colLetter_(n) {
  var s = '';
  while (n > 0) { var m = (n - 1) % 26; s = String.fromCharCode(65 + m) + s; n = Math.floor((n - m) / 26); }
  return s;
}


/* The line at the top of every tab the app draws (b226, the owner's words).
   These files are rebuilt from the app's records, so a change typed into one is
   lost at the next rebuild; anyone who wants to work on the figures makes a copy. */
var SHEET_NOTE_ = 'If you wish to edit this sheet, please make a copy. Note that this sheet is being created ' +
  'from the app. If you wish for any changes you make to be reflected permanently, you must change them in the app itself.';

/* One place that turns rows + styling hints into a finished tab, so the season
   file and every regional file look identical. */
function paintSheet_(sh, rows, band, head, tot, money, ints) {
  /* ---- The note goes first; everything else moves down a row ---- */
  var down = function (n) { return n + 1; };
  var downA1 = function (a1) { return String(a1).replace(/([A-Z]+)(\d+)/g, function (x, c, n) { return c + (Number(n) + 1); }); };
  rows = [[SHEET_NOTE_]].concat(rows);
  band = band.map(down); head = head.map(down); tot = tot.map(down);
  money = money.map(downA1); ints = (ints || []).map(downA1);

  /* ---- Write values in one call ---- */
  var width = rows.reduce(function (m, x) { return Math.max(m, x.length); }, 1);
  var padded = rows.map(function (x) { while (x.length < width) x.push(''); return x; });

  // Make sure the sheet is big enough BEFORE clearing: a fresh spreadsheet has
  // 26 columns, and writing wider than that throws — which used to happen after
  // the clear, leaving an empty sheet behind.
  if (sh.getMaxColumns() < width) sh.insertColumnsAfter(sh.getMaxColumns(), width - sh.getMaxColumns());
  if (sh.getMaxRows() < padded.length) sh.insertRowsAfter(sh.getMaxRows(), padded.length - sh.getMaxRows());
  sh.clear();

  // sh.clear() leaves merged cells behind, and a merge left over the masthead
  // would make setValues fail on the next rebuild.
  sh.getRange(1, 1, sh.getMaxRows(), sh.getMaxColumns()).breakApart();
  if (sh.getMaxRows() < padded.length) sh.insertRowsAfter(sh.getMaxRows(), padded.length - sh.getMaxRows() + 20);
  if (sh.getMaxColumns() < width) sh.insertColumnsAfter(sh.getMaxColumns(), width - sh.getMaxColumns() + 2);

  sh.getRange(1, 1, padded.length, width).setValues(padded);

  /* ---- Style ---- */
  var last = colLetter_(width);
  var all = sh.getRange(1, 1, padded.length, width);
  all.setFontFamily('Arial').setFontSize(10).setFontColor(TH.ink).setBackground(TH.paper)
     .setVerticalAlignment('middle');

  // The note: one wrapped line across the top, plain to see and never mistaken for data.
  sh.getRange('A1:' + last + '1').merge()
    .setBackground('#FFF1C9').setFontColor(TH.ink).setFontSize(10).setFontWeight('bold')
    .setWrap(true).setHorizontalAlignment('left').setVerticalAlignment('middle');
  sh.setRowHeight(1, 40);
  // Masthead
  sh.getRange('A2:' + last + '2').merge()
    .setBackground(TH.plum).setFontColor(TH.gold)
    .setFontFamily('Georgia').setFontSize(15).setFontWeight('bold')
    .setHorizontalAlignment('left').setVerticalAlignment('middle');
  sh.setRowHeight(2, 36);
  sh.getRange('A3:' + last + '3').merge()
    .setBackground(TH.cream).setFontColor(TH.goldD)
    .setFontFamily('Georgia').setFontStyle('italic').setFontSize(11);
  sh.getRange('A4:' + last + '4').setBackground(TH.cream).setFontColor(TH.muted).setFontSize(9);

  if (band.length) {
    sh.getRangeList(band.map(function (n) { return 'A' + n + ':' + last + n; }))
      .setBackground(TH.plum).setFontColor(TH.gold)
      .setFontFamily('Georgia').setFontSize(11).setFontWeight('bold');
  }
  if (head.length) {
    sh.getRangeList(head.map(function (n) { return 'A' + n + ':' + last + n; }))
      .setBackground(TH.paper2).setFontColor(TH.muted)
      .setFontSize(9).setFontWeight('bold')
      .setBorder(null, null, true, null, null, null, TH.line, SpreadsheetApp.BorderStyle.SOLID);
  }
  if (tot.length) {
    sh.getRangeList(tot.map(function (n) { return 'A' + n + ':' + last + n; }))
      .setBackground(TH.cream).setFontColor(TH.plum).setFontWeight('bold')
      .setBorder(true, null, null, null, null, null, TH.line, SpreadsheetApp.BorderStyle.SOLID);
  }
  if (money.length) sh.getRangeList(money).setNumberFormat('#,##0.00');
  // Book counts are things you can hold — never show them with decimals.
  if (ints && ints.length) sh.getRangeList(ints).setNumberFormat('#,##0');

  sh.setColumnWidth(1, 250);
  for (var c = 2; c <= width; c++) sh.setColumnWidth(c, 128);
  sh.setFrozenRows(4);
  if (sh.getMaxRows() > padded.length + 2) {
    sh.getRange(padded.length + 1, 1, sh.getMaxRows() - padded.length, sh.getMaxColumns())
      .setBackground(TH.paper);
  }
}

/* ---- BE1: the season spreadsheet ----
   Its own file, laid out like a regional Summary but rolled up across the whole
   tour, plus two sections that only make sense at this level: book sales by
   region and collections by region. Cash is shown per region, never per event. */
/* A partner's own file: their books, their money, nothing of ours. This is the
   thing they can be handed at the end of the event. */
function renderPartnerSheet_(partnerId) {
  var pt = partnerById_(partnerId);
  if (!pt) return;
  var ptRegion = regionById_(pt.regionId);
  var ptSid = ptRegion ? ptRegion.seasonId : activeSeasonId_();
  var ss = openOrCreateSheetFile_('partnerSheetId:' + partnerId,
    pt.name + ' — ' + seasonName_(ptSid) + ' — Consignment Sales',
    function () { return consignFolder_(ptSid); });
  var sh = ss.getSheetByName('Summary') || ss.insertSheet('Summary');

  var rows = [], band = [], head = [], tot = [], money = [], ints = [];
  function put(r) { rows.push(r); return rows.length; }
  function blank() { put(['']); }

  put([pt.name + ' — Book Sales']);
  put(['Sold alongside ' + getSeasonName_() + '. These are your books and your takings.']);
  put(['Last updated', stamp_()]);
  blank();

  var mine = objectsOf_('_sales').filter(function (r) {
    return partnerOfBook_(String(r.bookId)) === partnerId;
  });
  var books = allBooks_().filter(function (b) { return String(b.partnerId || '') === partnerId; });

  band.push(put(['BOOKS SOLD']));
  head.push(put(['Title', 'Sold', 'Pre-ordered', 'Total']));
  var iStart = rows.length + 1;
  var gs = 0, gp = 0;
  books.forEach(function (b) {
    var sold = mine.filter(function (r) { return String(r.bookId) === b.id && String(r.type) === 'SALE'; }).length;
    var pre  = mine.filter(function (r) { return String(r.bookId) === b.id && String(r.type) === 'PREORDER'; }).length;
    gs += sold; gp += pre;
    put([b.name, sold, pre, sold + pre]);
  });
  tot.push(put(['TOTAL', gs, gp, gs + gp]));
  ints.push('B' + iStart + ':D' + rows.length);
  blank();

  var t = partnerTally_(partnerId);
  var curs = allCurrencies_();
  band.push(put(['MONEY']));
  // Costs taken off before handing over (their share of card fees and the like).
  head.push(put(['Currency', 'Taken in', 'Expenses', 'Handed over', 'Still to hand over']));
  var mStart = rows.length + 1;
  curs.forEach(function (c) {
    var cst = (t.costs || {})[c] || 0;
    if (!t.took[c] && !t.paid[c] && !cst) return;
    put([c, round2_(t.took[c] || 0), round2_(cst), round2_(t.paid[c] || 0), round2_(t.owed[c] || 0)]);
  });
  if (rows.length < mStart) put(['—', 0, 0, 0]);
  money.push('B' + mStart + ':E' + rows.length);
  blank();

  band.push(put(['EVERY SALE']));
  head.push(put(['Title', 'Type', 'Payment', 'Amount', 'Currency', 'Where', 'When', 'Recorded by']));
  mine.slice().sort(function (a, b) { return new Date(b.ts) - new Date(a.ts); }).forEach(function (r) {
    put([(bookById_(String(r.bookId)) || {}).name || r.bookId,
         String(r.type) === 'PREORDER' ? 'Pre-order' : 'Sale',
         payTypes_(r), payAmounts_(r), payCurs_(r), locLabel_(String(r.location)), r.ts, String(r.soldBy || '')]);
  });
  if (!mine.length) put(['Nothing sold yet']);

  paintSheet_(sh, rows, band, head, tot, money, ints);
}

function renderSeasonSheet_() {
  var ss = seasonSpreadsheet_();
  var sh = ss.getSheetByName('Summary') || ss.insertSheet('Summary');
  // NB: the sheet is deliberately NOT cleared here. Everything is assembled
  // first and cleared only at the moment of writing, so a failure part-way
  // through can never leave the file blank.

  var regions = regionsOrdered_();
  /* Only this season's sales. This used to read every sale on record, so the
     Year-Round summary's headline totals and collections included all of
     Europe Tour's — only the per-region sections below were limited properly. */
  var seasonLocs = {};
  regions.forEach(function (r) { locsInRegion_(r.regionId).forEach(function (l) { seasonLocs[l] = 1; }); });
  var allSales = tourSales_().filter(function (s) { return seasonLocs[String(s.location)]; });
  var invMap = loadInvMap_();

  var rows = [], band = [], head = [], tot = [], money = [], ints = [];
  function put(row) { rows.push(row); return rows.length; }
  function blank() { put(['']); }

  put([getSeasonName_() + ' \u2014 Season Summary (all regions)']);
  put(['gop\u012b-bhartu\u1e25 pada-kamalayor d\u0101sa-d\u0101s\u0101nud\u0101sa\u1e25']);
  put(['Last updated', stamp_()]);
  var fx = getRates_();
  put([(fx.frozen ? 'Exchange rates \u2014 FROZEN when this season closed'
        : fx.live ? 'Exchange rates \u2014 LIVE' : 'Exchange rates \u2014 OFFLINE FALLBACK (live fetch failed)'),
       'USD is the common currency' + (fx.live && fx.asOf ? '  (as of ' + fx.asOf + ')' : '')
       + (regions.some(function (r) { return ratesForLoc_(r.whLoc); })
          ? ' \u2014 a closed region counts at the rates of the day it closed' : '')]);
  blank();

  /* ---- Headline totals ---- */
  function catCount(sales, cat, type) {
    return sales.filter(function (s) {
      return s.bookId && catOf_(String(s.bookId)) === cat && String(s.type) === type;
    }).length;
  }
  band.push(put(['SUMMARY']));
  head.push(put(['', 'Sold', 'Pre-ordered', 'Total']));
  var bs = catCount(allSales, 'big', 'SALE'), bp = catCount(allSales, 'big', 'PREORDER');
  var as = catCount(allSales, 'aotm', 'SALE'), ap = catCount(allSales, 'aotm', 'PREORDER');
  put(['Big Books', bs, bp, bs + bp]);
  put(['AoTM (Adventures)', as, ap, as + ap]);
  tot.push(put(['All titles', bs + as, bp + ap, bs + bp + as + ap]));
  blank();

  var totUsd = 0, pendUsd = 0, donUsd = 0;
  allSales.forEach(function (s) {
    if (received_(s)) {
      totUsd += legsUSD_(s);
      if (String(s.type) === 'DONATION' && !isShipFee_(s)) donUsd += legsUSD_(s);
    }
    pendUsd += dueUSD_(s);
  });
  head.push(put(['Total collections (USD)', 'Donations (USD)', 'Pending (USD)']));
  var mStart = rows.length + 1;
  put([round2_(totUsd), round2_(donUsd), round2_(pendUsd)]);
  money.push('A' + mStart + ':C' + mStart);
  blank();

  /* ---- Where the books are, region by region ---- */
  // Books down column A, regions across — same shape as STOCK BY REGION.
  function salesBlock(label, list) {
    band.push(put([label + ' \u2014 SALES BY REGION']));
    head.push(put(['Book'].concat(regions.map(function (r) { return r.name; })).concat(['Total'])));
    var blkStart = rows.length + 1;
    var regSales = regions.map(function (r) {
      var mine = {}; locsInRegion_(r.regionId).forEach(function (l) { mine[l] = 1; });
      return allSales.filter(function (s) { return mine[String(s.location)] && s.bookId; });
    });
    var colTot = regions.map(function () { return 0; }), grand = 0;
    list.forEach(function (b) {
      var per = regSales.map(function (rs, i) {
        var n = rs.filter(function (s) { return String(s.bookId) === b.id; }).length;
        colTot[i] += n; grand += n; return n;
      });
      put([b.name].concat(per).concat([per.reduce(function (t, n) { return t + n; }, 0)]));
    });
    tot.push(put(['TOTAL'].concat(colTot).concat([grand])));
    var blkEnd = rows.length;
    // Sold vs pre-ordered, same orientation.
    ['SALE', 'PREORDER'].forEach(function (ty) {
      var lbl = ty === 'SALE' ? 'of which sold' : 'of which pre-ordered';
      var per = regSales.map(function (rs) {
        return rs.filter(function (s) {
          return String(s.type) === ty && list.some(function (b) { return b.id === String(s.bookId); });
        }).length;
      });
      put([lbl].concat(per).concat([per.reduce(function (t, n) { return t + n; }, 0)]));
    });
    ints.push('B' + (blkStart) + ':' + colLetter_(regions.length + 2) + rows.length);
    blank();
  }
  salesBlock('BIG BOOKS', bigBooks_());
  salesBlock('AoTM', aotmBooks_());

  /* ---- BE1: collections by region, per currency + USD ---- */
  var curs = allCurrencies_();
  band.push(put(['COLLECTIONS BY REGION']));
  head.push(put(['Currency'].concat(regions.map(function (r) { return r.name; })).concat(['Total'])));
  var cStart = rows.length + 1;
  // region -> currency -> amount, plus each region's USD equivalent
  var byReg = regions.map(function (r) {
    var mine = {}; locsInRegion_(r.regionId).forEach(function (l) { mine[l] = 1; });
    var acc = { usd: 0, cur: {} };
    allSales.forEach(function (s) {
      if (!mine[String(s.location)] || !received_(s)) return;
      eachLeg_(s, function (leg) {
        acc.cur[leg.cur] = (acc.cur[leg.cur] || 0) + leg.amt;
        acc.usd += legTruthUsd_(s, leg);
      });
    });
    return acc;
  });
  curs.forEach(function (c) {
    var per = byReg.map(function (a) { return round2_(a.cur[c] || 0); });
    put([c].concat(per).concat([round2_(per.reduce(function (t, n) { return t + n; }, 0))]));
  });
  var usdRow = byReg.map(function (a) { return round2_(a.usd); });
  tot.push(put(['USD equivalent'].concat(usdRow)
    .concat([round2_(usdRow.reduce(function (t, n) { return t + n; }, 0))])));
  money.push('B' + cStart + ':' + colLetter_(regions.length + 2) + rows.length);
  blank();

  /* ---- Cash on hand: regions only, never per event ---- */
  band.push(put(['STOCK BY REGION']));
  head.push(put(['Book'].concat(regions.map(function (r) { return r.name; })).concat(['Total'])));
  var stockStart = rows.length + 1;
  allBooks_().forEach(function (b) {
    var per = regions.map(function (r) {
      return locsInRegion_(r.regionId).reduce(function (t, l) { return t + getQty_(invMap, l, b.id); }, 0);
    });
    var total = per.reduce(function (t, n) { return t + n; }, 0);
    put([b.name].concat(per).concat([total]));
  });
  ints.push('B' + stockStart + ':' + colLetter_(regions.length + 2) + rows.length);
  blank();

  /* ---- BE1: book sales by region, Big Books and Adventures separately ---- */
  band.push(put(['CASH ON HAND (BY REGION)']));
  head.push(put(['Currency'].concat(regions.map(function (r) { return r.name; })).concat(['Bank', 'Total'])));
  var kStart = rows.length + 1;
  curs.forEach(function (c) {
    var per = regions.map(function (r) {
      return round2_(locsInRegion_(r.regionId).reduce(function (t, l) { return t + cashBalance_(l, c); }, 0));
    });
    var bank = round2_(cashBalance_('BANK', c));
    put([c].concat(per).concat([bank,
      round2_(per.reduce(function (t, n) { return t + n; }, 0) + bank)]));
  });
  money.push('B' + kStart + ':' + colLetter_(regions.length + 3) + rows.length);

  paintSheet_(sh, rows, band, head, tot, money, ints);
}

/* ---- Global Level: every season, added up ----

   The first tab of the Global Level file, the spreadsheet twin of the app's
   Summaries Portal: Distribution by Title, Collections by Season, Sales by
   Season, Collections by Payment Type and the Seasonal Warehouse Overview,
   each with a column per season and one for HQ itself. Dollars follow the
   truth (see toUsdAt_): received, else a closed region's or season's frozen
   rates, else today's. The file's other tabs are HQ's own, as for a region. */
var HQ_ALL_TAB = 'All Seasons';
function renderHQSheet_() {
  var ss = regionSpreadsheet_(HQ_REGION);
  var sh = ss.getSheetByName(HQ_ALL_TAB) || ss.insertSheet(HQ_ALL_TAB);

  // One column per season, then Global Level.
  var allRegions = objectsOf_('_regions').filter(function (r) { return r && r.regionId; });
  var units = seasonsAll_().map(function (x) { return { id: String(x.seasonId), name: String(x.name) }; })
    .concat([{ id: HQ_ID, name: 'Global Level' }]);
  var unitOf = {};
  var regionUnit = {};
  allRegions.forEach(function (r) {
    var u = String(r.regionId) === HQ_REGION ? HQ_ID : String(r.seasonId || '');
    regionUnit[String(r.regionId)] = u;
    if (r.whLoc) unitOf[String(r.whLoc)] = u;
  });
  objectsOf_('_events').forEach(function (e) { var u = regionUnit[String(e.regionId || '')]; if (u) unitOf[String(e.eventId)] = u; });
  objectsOf_('_holders').forEach(function (h) {
    if (truthyCell_(h.archived)) return;
    var u = regionUnit[String(h.regionId || '')]; if (u) unitOf[String(h.holderId)] = u;
  });
  var col = {}; units.forEach(function (u, i) { col[u.id] = i; });
  var zeros = function () { return units.map(function () { return 0; }); };
  var sum = function (a) { return a.reduce(function (t, n) { return t + n; }, 0); };

  var sales = tourSales_().filter(function (x) { return col[unitOf[String(x.location)]] !== undefined; });
  var costs = objectsOf_('_costs').filter(function (c) {
    return c && c.id && !String(c.partnerId || '') && col[unitOf[String(c.location)]] !== undefined;
  });
  var invMap = loadInvMap_();

  var rows = [], band = [], head = [], tot = [], money = [], ints = [];
  function put(row) { rows.push(row); return rows.length; }
  function blank() { put(['']); }
  var W = units.length + 2;               // label, one per unit, Total
  var names = units.map(function (u) { return u.name; });

  put(['Transcendental Book Sales \u2014 Global Level \u2014 All Seasons']);
  put(['gop\u012b-bhartu\u1e25 pada-kamalayor d\u0101sa-d\u0101s\u0101nud\u0101sa\u1e25']);
  put(['Last updated', stamp_()]);
  var fx = getRates_();
  put(['Dollars', 'as received where entered; a closed region or season at the rates of the day it closed; '
       + 'otherwise today\u2019s' + (fx.live ? (fx.asOf ? ' (as of ' + fx.asOf + ')' : '') : ' (OFFLINE FALLBACK \u2014 live fetch failed)')]);
  blank();

  /* ---- Headline ---- */
  var totUsd = 0, donUsd = 0, pendUsd = 0, costUsd = 0;
  sales.forEach(function (x) {
    if (received_(x)) { var u = legsUsd_(x); totUsd += u; if (String(x.type) === 'DONATION' && !isShipFee_(x)) donUsd += u; }
    pendUsd += dueUsd_(x);
  });
  costs.forEach(function (c) { costUsd += costUsd_(c); });
  band.push(put(['SUMMARY']));
  head.push(put(['Total collections (USD)', 'Donations (USD)', 'Pending (USD)', 'Expenses (USD)', 'Net (USD)']));
  var r0 = put([round2_(totUsd), round2_(donUsd), round2_(pendUsd), round2_(costUsd), round2_(totUsd - costUsd)]);
  tot.push(r0);
  money.push('A' + r0 + ':E' + r0);
  blank();

  /* ---- 1. Distribution by Title ---- */
  band.push(put(['DISTRIBUTION BY TITLE']));
  head.push(put(['Book'].concat(names).concat(['Total'])));
  var tStart = rows.length + 1;
  var colTot = zeros();
  allBooks_().forEach(function (b) {
    var per = zeros();
    sales.forEach(function (x) {
      if (String(x.bookId) !== b.id || (x.type !== 'SALE' && x.type !== 'PREORDER')) return;
      per[col[unitOf[String(x.location)]]]++;
    });
    if (!sum(per)) return;
    per.forEach(function (n, i) { colTot[i] += n; });
    put([b.name].concat(per).concat([sum(per)]));
  });
  tot.push(put(['TOTAL'].concat(colTot).concat([sum(colTot)])));
  ints.push('B' + tStart + ':' + colLetter_(W) + rows.length);
  blank();

  /* ---- 2. Collections by Season ---- */
  var curSeen = {};
  sales.forEach(function (x) { if (received_(x)) eachLeg_(x, function (l) { if (l.amt) curSeen[l.cur] = 1; }); });
  costs.forEach(function (c) { curSeen[String(c.cur)] = 1; });
  var curs = Object.keys(curSeen).sort();
  band.push(put(['COLLECTIONS BY SEASON']));
  head.push(put(['Currency'].concat(names).concat(['Total'])));
  var cStart = rows.length + 1;
  var got = {}; curs.forEach(function (c) { got[c] = zeros(); });
  var usdIn = zeros(), usdCost = zeros();
  sales.forEach(function (x) {
    if (!received_(x)) return;
    var i = col[unitOf[String(x.location)]], f = saleFactor_(x);
    eachLeg_(x, function (l) {
      if (!l.amt || l.type === 'Gift') return;
      got[l.cur][i] += l.amt;
      usdIn[i] += legTruthUsd_(x, l, f);
    });
  });
  curs.forEach(function (c) {
    var per = got[c].map(round2_);
    put([c].concat(per).concat([round2_(sum(got[c]))]));
  });
  costs.forEach(function (c) { usdCost[col[unitOf[String(c.location)]]] += costUsd_(c); });
  tot.push(put(['Collected (USD)'].concat(usdIn.map(round2_)).concat([round2_(sum(usdIn))])));
  put(['Expenses (USD)'].concat(usdCost.map(function (n) { return round2_(-n); })).concat([round2_(-sum(usdCost))]));
  var net = usdIn.map(function (n, i) { return n - usdCost[i]; });
  tot.push(put(['Net (USD)'].concat(net.map(round2_)).concat([round2_(sum(net))])));
  money.push('B' + cStart + ':' + colLetter_(W) + rows.length);
  blank();

  /* ---- 3. Sales by Season ---- */
  band.push(put(['SALES BY SEASON']));
  head.push(put([''].concat(names).concat(['Total'])));
  var sStart = rows.length + 1;
  [['SALE', 'Sold'], ['PREORDER', 'Pre-ordered'], ['DONATION', 'Donations']].forEach(function (pr) {
    var per = zeros();
    sales.forEach(function (x) { if (String(x.type) === pr[0]) per[col[unitOf[String(x.location)]]]++; });
    put([pr[1]].concat(per).concat([sum(per)]));
  });
  ints.push('B' + sStart + ':' + colLetter_(W) + rows.length);
  blank();

  /* ---- 4. Collections by Payment Type ---- */
  band.push(put(['COLLECTIONS BY PAYMENT TYPE (USD)']));
  head.push(put(['Type'].concat(names).concat(['Total'])));
  var pStart = rows.length + 1;
  var byType = {};
  sales.forEach(function (x) {
    if (!received_(x)) return;
    var i = col[unitOf[String(x.location)]], f = saleFactor_(x);
    eachLeg_(x, function (l) {
      if (!l.amt || l.type === 'Gift') return;
      (byType[l.type] = byType[l.type] || zeros())[i] += legTruthUsd_(x, l, f);
    });
  });
  var pTot = zeros();
  Object.keys(byType).sort().forEach(function (t) {
    byType[t].forEach(function (n, i) { pTot[i] += n; });
    put([t].concat(byType[t].map(round2_)).concat([round2_(sum(byType[t]))]));
  });
  tot.push(put(['TOTAL'].concat(pTot.map(round2_)).concat([round2_(sum(pTot))])));
  money.push('B' + pStart + ':' + colLetter_(W) + rows.length);
  blank();

  /* ---- 5. Seasonal Warehouse Overview ---- */
  band.push(put(['SEASONAL WAREHOUSE OVERVIEW (books on hand)']));
  head.push(put(['Book'].concat(names).concat(['Total'])));
  var wStart = rows.length + 1;
  var places = Object.keys(unitOf);
  var wTot = zeros();
  allBooks_().forEach(function (b) {
    var per = zeros();
    places.forEach(function (l) { per[col[unitOf[l]]] += getQty_(invMap, l, b.id); });
    if (!sum(per)) return;
    per.forEach(function (n, i) { wTot[i] += n; });
    put([b.name].concat(per).concat([sum(per)]));
  });
  tot.push(put(['TOTAL'].concat(wTot).concat([sum(wTot)])));
  ints.push('B' + wStart + ':' + colLetter_(W) + rows.length);

  paintSheet_(sh, rows, band, head, tot, money, ints);
  try { orderTabs_(HQ_REGION); } catch (e) { /* the tabs keep their order */ }
}

function renderView_(loc, regionId, ssOverride) {
  // Three kinds of tab now:
  //   Summary   — aggregates the REGION; stock + money only, no sales logs.
  //   Warehouse — an ordinary location tab for sales made directly at the
  //               region's warehouse, exactly like an event.
  //   Event     — one event.
  // Each region renders into its own spreadsheet, so a regional team only ever
  // sees their own file.
  var isSummary = (loc === SUMMARY);
  var region = regionId ? regionById_(regionId) : (regionsOrdered_()[0] || null);
  if (!region) return;
  var regionWh = region.whLoc;
  var isWarehouse = (loc === regionWh);
  var whName = region.name;
  var tabName = isSummary ? 'Summary'
              : isWarehouse ? (whName + ' — Warehouse Sales')
              : displayTabName_((eventById_(loc) || { name: loc }).name);

  var ss = ssOverride || regionSpreadsheet_(region.regionId);
  var sh = ss.getSheetByName(tabName) || ss.insertSheet(tabName);
  // Cleared inside paintSheet_, immediately before the write — see above.

  var regionLocs = locsInRegion_(region.regionId);
  var inRegion = {}; regionLocs.forEach(function (l) { inRegion[l] = 1; });
  // Only this region's records reach this file.
  var sales = tourSales_().filter(function (s) { return inRegion[String(s.location)]; });
  var scoped = isSummary ? sales : sales.filter(function (s) { return String(s.location) === loc; });
  var invMap = loadInvMap_();
  var rmap = reservedMap_(objectsOf_('_sales'));
  var stockLoc = isSummary ? regionWh : loc;

  // Built once. locLabel_ reads two sheets every time it is called, and the
  // master tab needs a label for every row in the log — that alone was enough
  // to push this render past its time budget and leave the tab unwritten.
  var evName = {};
  var evIds = [];
  objectsOf_('_events').forEach(function (e) {
    if (String(e.regionId || '') !== region.regionId) return;
    evName[String(e.eventId)] = String(e.name); evIds.push(String(e.eventId));
  });

  // Every physical copy still in the region for a title: the warehouse plus all
  // event tables. This is what "unsold in the region" counts.
  function regionStock_(bookId) {
    // Everywhere the region's books actually are: its warehouse, its events, and
    // whatever devotees are storing at home.
    var t = getQty_(invMap, regionWh, bookId);
    evIds.forEach(function (id) { t += getQty_(invMap, id, bookId); });
    holdersOfRegion_(region.regionId).forEach(function (h) {
      t += getQty_(invMap, h.holderId, bookId);
    });
    return t;
  }
  var whLabel = whName + ' (Warehouse)';
  var label_ = function (l) { return l === regionWh ? whLabel : (evName[l] || l); };

  var rows = [];
  var band = [];    // dark section headers
  var head = [];    // pale table headers
  var tot  = [];    // emphasised total lines
  var money = [];   // ranges to format as 2dp numbers

  function put(row) { rows.push(row); return rows.length; }
  function blank() { rows.push([]); }

  /* ---- Masthead ---- */
  var title = isSummary ? (whName + ' — Summary (all locations)')
            : isWarehouse ? (whName + ' — Warehouse Sales')
            : (eventById_(loc) || { name: loc }).name;
  put(['Transcendental Book Sales — ' + title]);
  put(['gopī-bhartuḥ pada-kamalayor dāsa-dāsānudāsaḥ']);
  put(['Last updated', stamp_()]);
  var fx = getRates_();
  // A closed region keeps the rates of the day it closed.
  var regFx = ratesForLoc_(region.whLoc);
  var perOf = function (c) { return regFx && Number(regFx[c]) > 0 ? Number(regFx[c]) : perUsd_(c); };
  // Show the rate for whatever currencies THIS region actually deals in.
  put([(regFx ? 'Exchange rates — FROZEN when this region closed'
        : fx.frozen ? 'Exchange rates — FROZEN when this season closed'
        : fx.live ? 'Exchange rates — LIVE' : 'Exchange rates — OFFLINE FALLBACK (live fetch failed)'),
       '$1 = ' + (region.currencies || []).filter(function (c) { return c !== 'USD'; })
         .map(function (c) { return round2_(perOf(c)) + ' ' + c; }).join(' / ')
       + (!regFx && fx.live && fx.asOf ? '  (as of ' + fx.asOf + ')' : '')]);
  blank();

  /* ---- Counts, split big books vs AoTM ---- */
  function count(type, cat) {
    return scoped.filter(function (s) {
      return s.type === type && s.bookId && catOf_(String(s.bookId)) === cat;
    }).length;
  }
  var bigSold = count('SALE', 'big'),  bigPre = count('PREORDER', 'big');
  var aotmSold = count('SALE', 'aotm'), aotmPre = count('PREORDER', 'aotm');

  var totalUsd = 0, pendingUsd = 0, donationUsd = 0;
  scoped.forEach(function (s) {
    // A partly paid sale contributes to both columns at once.
    if (received_(s)) {
      var usd = legsUsd_(s);
      totalUsd += usd;
      if (s.type === 'DONATION' && !isShipFee_(s)) donationUsd += usd;
    }
    pendingUsd += dueUsd_(s);
  });

  band.push(put(['SUMMARY']));
  head.push(put(['', 'Sold', 'Pre-ordered', 'Total']));
  put(['Big Books', bigSold, bigPre, bigSold + bigPre]);
  put(['AoTM (Adventures)', aotmSold, aotmPre, aotmSold + aotmPre]);
  tot.push(put(['All titles', bigSold + aotmSold, bigPre + aotmPre, bigSold + aotmSold + bigPre + aotmPre]));
  blank();

  head.push(put(['Total collections (USD)', 'Donations (USD)', 'Pending (USD)']));
  var r = put([round2_(totalUsd), round2_(donationUsd), round2_(pendingUsd)]);
  tot.push(r);
  money.push('A' + r + ':C' + r);
  blank();

  /* ---- Physical stock ----
     Summary: the region-wide picture you asked for, per title —
       In Warehouse · At Events · Total Unsold · Total Sold · Total
     Location tab: just what is on this table right now. */
  function invBlock(label, list, withTotal) {
    band.push(put([label]));
    if (isSummary) {
      // "In Transit" is what is still traveling here — expected, not yet stock.
      head.push(put(['Book', 'In Warehouse', 'At Events', 'With Devotees',
                     'Total Unsold', 'In Transit', 'Expected Total', 'Total Sold', 'Total']));
      var sWh = 0, sEv = 0, sHold = 0, sUnsold = 0, sTransit = 0, sSold = 0, sAll = 0;
      var inbound = shipmentsInbound_(region.regionId);
      var holderLocs = holdersOfRegion_(region.regionId).map(function (h) { return h.holderId; });
      list.forEach(function (b) {
        var wh = getQty_(invMap, regionWh, b.id);
        var inRegionTotal = regionStock_(b.id);
        var withHolders = holderLocs.reduce(function (t, l) { return t + getQty_(invMap, l, b.id); }, 0);
        var atEvents = inRegionTotal - wh - withHolders;
        var transit = inbound.reduce(function (t, x) { return t + getQty_(invMap, x.shipId, b.id); }, 0);
        // Every sale of this title...
        var sold = sales.filter(function (s) { return s.type === 'SALE' && s.bookId === b.id; }).length;
        // ...but a pre-order fulfilled from OUTSIDE the region was never part of
        // our stock, so it must not inflate the regional total.
        var soldFromRegion = sales.filter(function (s) {
          return s.type === 'SALE' && s.bookId === b.id && !fromOutside_(s);
        }).length;
        sWh += wh; sEv += atEvents; sHold += withHolders; sUnsold += inRegionTotal;
        sTransit += transit; sSold += sold; sAll += inRegionTotal + soldFromRegion;
        put([b.name, wh, atEvents, withHolders, inRegionTotal, transit,
             inRegionTotal + transit, sold, inRegionTotal + soldFromRegion]);
      });
      if (withTotal) tot.push(put(['TOTAL ' + label, sWh, sEv, sHold, sUnsold, sTransit,
                                   sUnsold + sTransit, sSold, sAll]));
    } else {
      head.push(put(['Book', 'In stock here', 'Pre-ordered', 'Available', 'Sold', 'Status']));
      var sumHand = 0, sumPre = 0, sumAvail = 0, sumSold = 0;
      list.forEach(function (b) {
        var onHand = getQty_(invMap, stockLoc, b.id);
        var held = getReserved_(rmap, stockLoc, b.id);
        var avail = Math.max(0, onHand - held);
        var sold = scoped.filter(function (s) { return s.type === 'SALE' && s.bookId === b.id; }).length;
        sumHand += onHand; sumPre += held; sumAvail += avail; sumSold += sold;
        var status = avail <= 0 ? (onHand > 0 ? 'ALL PRE-ORDERED' : 'SOLD OUT')
                                : (avail === 1 ? 'DISPLAY BOOK (last copy)' : '');
        put([b.name, onHand, held, avail, sold, status]);
      });
      if (withTotal) tot.push(put(['TOTAL ' + label, sumHand, sumPre, sumAvail, sumSold, '']));
    }
    blank();
  }
  invBlock('BIG BOOKS', bigBooks_(), true);
  invBlock('AoTM — ADVENTURES', aotmBooks_(), false);

  /* ---- Cash on hand (Summary only): where physical cash and bank money sits.
     One row per account, a column per currency, folded from the cash ledger. */
  if (isSummary) {
    var cashAccts = [{ id: regionWh, name: whName }];
    evIds.forEach(function (id) { cashAccts.push({ id: id, name: evName[id] }); });
    // Not the bank's balance — what this region has sent there.
    cashAccts.push({ id: regionBankId_(region.regionId), name: bankLabel_(regionBankId_(region.regionId)) });
    cashAccts.push({ id: 'BANK', name: 'Rasika', bankOf: region.regionId });
    // A column for every currency in the season — London's pounds were missing
    // when this was fixed at PLN/EUR/USD.
    var cashCurs = allCurrencies_();
    // Show the section if any cash has moved OR any cash was collected anywhere.
    var anyCash = objectsOf_('_cash').length > 0 || cashAccts.some(function (a) {
      return cashCurs.some(function (c) { return cashCollected_(a.id, c); });
    });
    if (anyCash) {
      band.push(put(['CASH ON HAND']));
      head.push(put(['Account'].concat(cashCurs)));
      var cashStart = rows.length + 1;
      function acctAmt(a, cur) {
        return a.bankOf ? bankFromRegion_(a.bankOf, cur) : cashBalance_(a.id, cur);
      }
      cashAccts.forEach(function (a) {
        put([a.name].concat(cashCurs.map(function (c) { return acctAmt(a, c); })));
      });
      // totals row
      tot.push(put(['TOTAL'].concat(cashCurs.map(function (c) {
        return round2_(cashAccts.reduce(function (t, a) { return t + acctAmt(a, c); }, 0));
      }))));
      money.push('B' + cashStart + ':' + colLetter_(cashCurs.length + 1) + (cashStart + cashAccts.length));
      blank();
    }
  }

  /* ---- Money by currency ---- */
  band.push(put(['COLLECTIONS BY CURRENCY']));
  head.push(put(['Currency', 'Books & pre-orders', 'Donations', 'Total collected', 'USD equivalent']));
  var curStart = rows.length + 1;
  allCurrencies_().forEach(function (cur) {
    var bookAmt = 0, donAmt = 0, usdAmt = 0;
    scoped.forEach(function (s) {
      if (!received_(s)) return;
      eachLeg_(s, function (leg) {
        if (leg.cur !== cur) return;
        if (isShipFee_(s)) { /* b642: in Total collected only */ } else if (s.type === 'DONATION') donAmt += leg.amt; else bookAmt += leg.amt;
        usdAmt += legTruthUsd_(s, leg);
      });
    });
    var total = bookAmt + donAmt;
    put([cur, round2_(bookAmt), round2_(donAmt), round2_(total), round2_(usdAmt)]);
  });
  money.push('B' + curStart + ':E' + (rows.length));
  blank();

  /* ---- Money by kind of book ----

     What each kind of title actually brought in, currency by currency. The
     section above answers "how much came in"; this one answers "from what".
     Donations belong to no title, so they get their own line rather than being
     folded into Big Books and quietly inflating it. */
  band.push(put(['COLLECTIONS BY BOOK TYPE']));
  var curList = allCurrencies_();
  head.push(put(['Type'].concat(curList).concat(['USD equivalent'])));
  var typeStart = rows.length + 1;

  var KINDS = [['big', 'Big Books'], ['aotm', 'Adventures'], ['other', 'Other']];
  var totalsByCur = {}, totalUsdEq = 0;
  curList.forEach(function (c) { totalsByCur[c] = 0; });

  KINDS.forEach(function (pair) {
    var kind = pair[0];
    var byCur = {}, usdEq = 0;
    curList.forEach(function (c) { byCur[c] = 0; });
    scoped.forEach(function (s) {
      if (!received_(s) || s.type === 'DONATION' || !s.bookId) return;
      var b = bookById_(s.bookId);
      if (!b || normCat_(b.cat) !== kind) return;
      eachLeg_(s, function (leg) {
        if (byCur[leg.cur] === undefined) return;
        byCur[leg.cur] += leg.amt; totalsByCur[leg.cur] += leg.amt;
        var u = legTruthUsd_(s, leg); usdEq += u; totalUsdEq += u;
      });
    });
    put([pair[1]].concat(curList.map(function (c) { return round2_(byCur[c]); }))
        .concat([round2_(usdEq)]));
  });

  // Donations, kept separate because they are not a book sale.
  var donByCur = {}, donUsdEq = 0;
  curList.forEach(function (c) { donByCur[c] = 0; });
  scoped.forEach(function (s) {
    if (!received_(s) || s.type !== 'DONATION' || isShipFee_(s)) return;
    eachLeg_(s, function (leg) {
      if (donByCur[leg.cur] === undefined) return;
      donByCur[leg.cur] += leg.amt; totalsByCur[leg.cur] += leg.amt;
      var u = legTruthUsd_(s, leg); donUsdEq += u; totalUsdEq += u;
    });
  });
  put(['Donations'].concat(curList.map(function (c) { return round2_(donByCur[c]); }))
      .concat([round2_(donUsdEq)]));

  put(['Total'].concat(curList.map(function (c) { return round2_(totalsByCur[c]); }))
      .concat([round2_(totalUsdEq)]));

  money.push('B' + typeStart + ':' + colLetter_(curList.length + 2) + (typeStart + KINDS.length + 1));
  blank();

  /* ---- Money by payment type ---- */
  band.push(put(['COLLECTIONS BY PAYMENT TYPE']));
  // Every currency in the season, as in the tables above (not just PLN/EUR/USD).
  var payCurs = allCurrencies_();
  head.push(put(['Type'].concat(payCurs).concat(['USD equivalent'])));
  var payStart = rows.length + 1;
  var tourPT_ = tourPayTypes_();
  tourPT_.forEach(function (t) {
    var byCur = {}, usdEq = 0;
    payCurs.forEach(function (c) { byCur[c] = 0; });
    scoped.forEach(function (s) {
      if (!received_(s)) return;
      eachLeg_(s, function (leg) {
        if (leg.type === t && byCur[leg.cur] !== undefined) { byCur[leg.cur] += leg.amt; usdEq += legTruthUsd_(s, leg); }
      });
    });
    put([t].concat(payCurs.map(function (c) { return round2_(byCur[c]); })).concat([round2_(usdEq)]));
  });
  money.push('B' + payStart + ':' + colLetter_(payCurs.length + 2) + (payStart + tourPT_.length - 1));
  blank();

  /* ---- Costs, and what was kept after them (Summary only) ----

     Card-machine fees and other costs of selling, recorded in the app against
     a place in this region. Listed one by one, totaled by currency, then set
     against what was collected to give the net. Consignment money is not ours,
     so — as in the collections above — it is not part of the net either. */
  if (isSummary) {
    var costCurs = allCurrencies_();
    var regionCosts = objectsOf_('_costs')
      // Our own costs only: a consignment group's costs come off what it is owed.
      .filter(function (c) { return c && c.id && inRegion[String(c.location)] && !String(c.partnerId || ''); })
      .sort(function (a, b) { return new Date(a.ts) - new Date(b.ts); });

    band.push(put(['COSTS']));
    if (!regionCosts.length) {
      put(['No costs recorded.']);
    } else {
      head.push(put(['When', 'What for', 'Payment type', 'Where', 'Note'].concat(costCurs).concat(['USD equivalent'])));
      var costStart = rows.length + 1;
      var costTotal = {}, costUsd = 0; costCurs.forEach(function (c) { costTotal[c] = 0; });
      regionCosts.forEach(function (c) {
        var cur = String(c.cur), amt = Number(c.amt) || 0;
        if (costTotal[cur] !== undefined) { costTotal[cur] += amt; costUsd += costUsd_(c); }
        put([c.ts, String(c.category || 'Other'), String(c.payType || ''), locLabel_(String(c.location)),
             String(c.note || '')]
          .concat(costCurs.map(function (k) { return k === cur ? round2_(amt) : 0; }))
          .concat([round2_(costUsd_(c))]));
      });
      put(['Total costs', '', '', '', ''].concat(costCurs.map(function (k) { return round2_(costTotal[k]); }))
        .concat([round2_(costUsd)]));
      money.push(colLetter_(6) + costStart + ':' + colLetter_(6 + costCurs.length) + (costStart + regionCosts.length));
      blank();

      // What was kept: collected (our own sales, received) less the costs.
      var got = {}, gotUsd = 0; costCurs.forEach(function (k) { got[k] = 0; });
      scoped.forEach(function (sl) {
        if (!received_(sl)) return;
        eachLeg_(sl, function (leg) { if (got[leg.cur] !== undefined) { got[leg.cur] += leg.amt; gotUsd += legTruthUsd_(sl, leg); } });
      });
      band.push(put(['NET AFTER COSTS']));
      head.push(put([''].concat(costCurs).concat(['USD equivalent'])));
      var netStart = rows.length + 1;
      put(['Collected'].concat(costCurs.map(function (k) { return round2_(got[k]); })).concat([round2_(gotUsd)]));
      put(['Expenses'].concat(costCurs.map(function (k) { return round2_(-costTotal[k]); })).concat([round2_(-costUsd)]));
      put(['Net'].concat(costCurs.map(function (k) { return round2_(got[k] - costTotal[k]); }))
        .concat([round2_(gotUsd - costUsd)]));
      money.push('B' + netStart + ':' + colLetter_(2 + costCurs.length) + (netStart + 2));
    }
    blank();
  }

  /* ---- The Summary is a pure aggregator: stock and money only, no per-sale
     logs. Everything below belongs to a location tab. ---- */
  if (!isSummary) {

  /* ---- Pre-orders still to hand over ---- */
  var owed = scoped.filter(function (s) { return s.type === 'PREORDER' && !isDelivered_(s); });
  band.push(put(['PRE-ORDERS AWAITING DELIVERY']));
  head.push(put(['Book', 'Paid?', 'Payment type', 'Amount', 'Currency', 'Name', 'Phone', 'Ordered']));
  if (!owed.length) {
    put(['Nothing awaiting delivery.']);
  } else {
    owed.forEach(function (s) {
      var b = bookById_(s.bookId) || { name: s.bookId };
      var payState = isPaid_(s) ? 'PAID'
        : (pendingFlag_(s) ? 'AWAITING PAYMENT'
                           : 'PART PAID — ' + dueAmt_(s) + ' ' + dueCur_(s) + ' OWED');
      put([b.name, payState, payTypes_(s), payAmounts_(s), payCurs_(s), s.name, phoneCell_(s.phone), s.ts]);
    });
  }
  blank();

  /* ---- Pending ---- */
  var pendingRows = scoped.filter(function (s) { return !isPaid_(s); });
  band.push(put(['PENDING PAYMENTS']));
  head.push(put(['Item', 'What They Still Owe', 'Currency', 'Already paid', 'Currency paid', 'Name', 'Phone', 'When']));
  if (!pendingRows.length) {
    put(['Nothing outstanding.']);
  } else {
    pendingRows.forEach(function (s) {
      var label = s.type === 'DONATION'
        ? 'Donation'
        : ((bookById_(s.bookId) || { name: s.bookId }).name + (s.type === 'PREORDER' ? ' (pre-order)' : ''));
      var banked = received_(s) ? payAmounts_(s) : '', bankedCur = received_(s) ? payCurs_(s) : '';
      outstanding_(s).forEach(function (d) {
        put([label, d.amt, d.cur, banked, bankedCur, s.name, phoneCell_(s.phone), s.ts]);
      });
    });
  }
  blank();

  /* ---- Logs ---- */
  band.push(put(['SALES LOG — BOOKS']));
  head.push(put(['Book', 'Category', 'Payment type', 'Amount', 'Currency', 'USD equivalent', 'Pending?',
                 'Pre-order', 'Name', 'Phone', 'Comments', 'When', 'Recorded by']));
  logRows_(scoped, 'SALE').forEach(put);
  blank();

  band.push(put(['SALES LOG — PRE-ORDERS']));
  head.push(put(['Book', 'Category', 'Payment type', 'Amount', 'Currency', 'USD equivalent', 'Pending?',
                 'Name', 'Phone', 'When', 'Recorded by']));
  logRows_(scoped, 'PREORDER').forEach(put);
  blank();

  band.push(put(['SALES LOG — DONATIONS']));
  head.push(put(['Payment type', 'Amount', 'Currency', 'USD equivalent', 'Name', 'Phone', 'Comments', 'When', 'Recorded by']));
  scoped.filter(function (s) { return s.type === 'DONATION' && !isShipFee_(s); }).forEach(function (s) {
    put([payTypes_(s), payAmounts_(s), payCurs_(s), round2_(legsUsd_(s)), s.name, phoneCell_(s.phone),
         s.comments, s.ts, s.soldBy || '']);
  });

  } // end if (!isSummary)

  paintSheet_(sh, rows, band, head, tot, money);
}

/**
 * Puts the readable tabs in a predictable left-to-right order: warehouse first,
 * then events in the order they were created. New sheets otherwise land wherever
 * Google inserts them, which is usually beside whatever tab was active.
 *
 * Anything else in the Sheet — tabs you made by hand — is left alone and simply
 * ends up to the right of ours.
 */
function orderTabs_(regionId) {
  var reg = regionId ? regionById_(regionId) : regionsOrdered_()[0];
  if (!reg) return;
  var ss = regionSpreadsheet_(reg.regionId);
  var wanted = ['Summary', reg.name + ' — Warehouse Sales'];
  if (reg.regionId === HQ_REGION) wanted.unshift(HQ_ALL_TAB);
  eventsOrdered_().forEach(function (e) {
    if (String(e.regionId || '') !== reg.regionId) return;
    wanted.push(displayTabName_(String(e.name)));
  });

  var active = ss.getActiveSheet();
  var pos = 1;
  wanted.forEach(function (name) {
    var sh = ss.getSheetByName(name);
    if (!sh || sh.isSheetHidden()) return;
    if (sh.getIndex() !== pos) {
      ss.setActiveSheet(sh);
      ss.moveActiveSheet(pos);
    }
    pos++;
  });
  removeStaleRegionTabs_(ss, wanted);
  // Leave whoever was looking at the Sheet where they were.
  try { if (active && !active.isSheetHidden()) ss.setActiveSheet(active); } catch (e) { /* it was removed */ }
}

/* Remove tabs this app made that no longer belong in the file.

   Tabs are named after their region and events, so renaming a region (Poland to
   Warsaw, Macedonia to Skopje) or an event started a tab under the new name and
   left the old one behind, frozen at its last update. A tab is only removed if
   the app itself wrote it — its first cell reads "Transcendental Book Sales —" —
   so anything you added yourself is never touched. The blank "Sheet1" Google
   creates with a new file goes too, but only while it is empty. */
function removeStaleRegionTabs_(ss, wanted) {
  var keep = {}; wanted.forEach(function (n) { keep[n] = 1; });
  var DEFAULT_NAME = /^(Sheet|Blad|Tabelle|Hoja|Feuille|Foglio|Planilha|Arkusz|Лист)\s?\d+$/i;
  ss.getSheets().forEach(function (sh) {
    var name = sh.getName();
    if (keep[name]) return;
    if (ss.getSheets().length <= 1) return;          // a file must keep one tab
    var ours = false, empty = false;
    try {
      ours = /^Transcendental Book Sales — /.test(String(sh.getRange(1, 1).getValue()));
      empty = DEFAULT_NAME.test(name) && sh.getLastRow() === 0;
    } catch (e) { return; }
    if (ours || empty) {
      try { ss.deleteSheet(sh); } catch (e) { /* leave it rather than fail the sync */ }
    }
  });
}

function logRows_(scoped, type) {
  return scoped.filter(function (s) { return s.type === type; }).map(function (s) {
    var b = bookById_(s.bookId) || { name: s.bookId, cat: 'big' };
    var cat = b.cat === 'aotm' ? 'AoTM' : (b.cat === 'other' ? 'Other' : 'Big Book');
    var row = [b.name, cat, payTypes_(s), payAmounts_(s), payCurs_(s), round2_(legsUsd_(s)),
               isPaid_(s) ? '' : (pendingFlag_(s) ? 'PENDING'
                 : 'PART PAID — ' + dueAmt_(s) + ' ' + dueCur_(s) + ' owed')];
    // No more double-marking. The Pre-order column just says FULFILLED; the
    // source (which warehouse the copy came from) goes in the comments, in front
    // of anything the user typed. Display only — the stored comment is untouched,
    // since these tabs are rebuilt from the hidden data each sync.
    if (type === 'SALE') {
      var isFilled = isDelivery_(s);
      var source = !isFilled ? '' :
        (fromOutside_(s) ? 'Sourced from outside the region'
                         : (deliveredFrom_(s) ? locLabel_(deliveredFrom_(s)) : 'Own stock'));
      var shownComments = source
        ? (s.comments ? source + ' · ' + s.comments : source)
        : s.comments;
      row = row.concat([isFilled ? 'FULFILLED' : '', s.name, phoneCell_(s.phone), shownComments,
                        s.ts, s.soldBy || '']);
    } else {
      row = row.concat([s.name, phoneCell_(s.phone), s.ts, s.soldBy || '']);
    }
    return row;
  });
}

/* ============================ ACTIVITY LOG ============================
   One record of everything done in the app except sales (they keep their own
   log). Every write is described in plain words as it happens — by the server,
   so nothing can slip past because a screen forgot to log it — and, where it
   is safe, carries what is needed to undo it. "Delete" in the log means undo. */

var ACTIVITY_HEADERS = ['id','ts','season','who','action','text','locs','regions','moves','undo','undoneAt','undoneBy',
                        'parts','undoneParts', 'jrn', 'quiet', 'redo', 'whoKey'];
/* Sales have their own log; these are not repeated here. */
var ACTIVITY_SKIP = {
  /* Edits to a sale and marking one paid are logged since b295 (Gita: an edited
     payment "did not show up in the activity log"); a new sale stays in the sales log only. */
  /* Delivering a pre-order is logged since b339 (Gita: "Pre-order fulfillments
     need to be in the activity log"). */
  sell:1, sellBundle:1, deleteBundle:1,
  donate:1, uncatSale:1, deleteSale:1, giveChange:1, setUsdActual:1,
  settle:1, deliver:1, undoActivity:1, undoActivityPart:1, saveCloseDraft:1, rcDraft:1, undoLast:1, redoLast:1,
  handoverCash:1, handoverAnswer:1,   // a record of its own, like a sale
  supportMsg:1,                       // b460: a message in a call for help
  supportSeen:1,                      // b587: having read one
  payTxSent:1, payTxRecv:1            // b588: the steps of a transfer (the request itself is logged)
};
var _cashIds = [];            // cash rows written by the current request
var _activityBefore = null;   // what a change replaced, noted just before it runs

function activitySheet_() {
  return dbCreate_('_activity', ACTIVITY_HEADERS);
}

/* The region a place belongs to, in any season: warehouse, event, sub-warehouse. */
function regionOfAnyLoc_(loc) {
  loc = String(loc || '');
  if (!loc) return '';
  var r = allRegionsEverywhere_().filter(function (x) { return x.whLoc === loc; })[0];
  if (r) return r.regionId;
  var ev = objectsOf_('_events').filter(function (e) { return String(e.eventId) === loc; })[0];
  if (ev) return String(ev.regionId || '');
  var h = objectsOf_('_holders').filter(function (x) { return String(x.holderId) === loc; })[0];
  if (h) return String(h.regionId || '');
  return '';
}
function bookName_(id) { var b = bookById_(id); return b ? b.name : 'a title'; }
function plural_(n, one, many) { return n + ' ' + (n === 1 ? one : (many || one + 's')); }
function titlesText_(byBook) {
  return Object.keys(byBook).map(function (id) { return bookName_(id) + ' ×' + byBook[id]; }).join(', ');
}
/* Stock movements in words, as the log's headline: how many books, what
   happened, and where — "49 Books Transferred from Poland (Warehouse) to
   Summer Festival", "12 Books Added to Italy (Warehouse)", "3 Books Subtracted
   from …". Which titles they were is the entry's dropdown (partsJson_), so it
   is not repeated here. Transferred = the Transfer protocol; Added and
   Subtracted = Add Stock (and closing counts). */
function booksN_(n) { return n + ' Book' + (n === 1 ? '' : 's'); }
function namesList_(names) {
  if (names.length < 2) return names.join('');
  return names.slice(0, -1).join(', ') + ' and ' + names[names.length - 1];
}
function movesText_(moves) {
  var out = [];
  var byLoc = {}, locOrder = [];
  moves.filter(function (m) { return m.kind === 'ADJUST'; }).forEach(function (m) {
    if (!byLoc[m.to]) { byLoc[m.to] = { up: 0, down: 0 }; locOrder.push(m.to); }
    if (m.qty > 0) byLoc[m.to].up += m.qty; else byLoc[m.to].down -= m.qty;
  });
  locOrder.forEach(function (loc) {
    if (byLoc[loc].up) out.push(booksN_(byLoc[loc].up) + ' Added to ' + locLabel_(loc));
    if (byLoc[loc].down) out.push(booksN_(byLoc[loc].down) + ' Subtracted from ' + locLabel_(loc));
  });
  var xfers = moves.filter(function (m) { return m.kind === 'TRANSFER'; });
  if (xfers.length) {
    var total = 0, froms = [], tos = [];
    xfers.forEach(function (m) {
      total += m.qty;
      if (froms.indexOf(m.from) < 0) froms.push(m.from);
      if (tos.indexOf(m.to) < 0) tos.push(m.to);
    });
    out.push(booksN_(total) + ' Transferred from ' + namesList_(froms.map(locLabel_)) + ' to ' + namesList_(tos.map(locLabel_)));
  }
  return out.join('; ');
}

/* The entry's dropdown: one line per title — just the title and how many.
   Where they went is already the headline. */
function partsJson_(moves) {
  var by = {}, order = [];
  moves.forEach(function (m) {
    if (!by[m.bookId]) { by[m.bookId] = []; order.push(m.bookId); }
    by[m.bookId].push(m);
  });
  if (!order.length) return '';
  return JSON.stringify(order.map(function (b) {
    var ms = by[b], n = ms.reduce(function (t, m) { return t + Math.abs(m.qty); }, 0);
    return { id: 'b:' + b, ids: ms.map(function (m) { return m.id; }), text: bookName_(b) + ' ×' + n };
  }));
}
/* A line written before b197 ("Sri Radha ×6 transferred → Festival"), trimmed
   to the same title-and-count. */
function partText_(t) {
  var m = String(t || '').match(/^(.*? ×\d+)(?: (?:transferred|added|removed)\b[\s\S]*)?$/);
  return m ? m[1] : String(t || '');
}

/* One movement in words, for the lines inside a multi-line entry. */
function moveLine_(m) {
  if (m.kind === 'ADJUST') return (m.qty > 0 ? 'Added ' : 'Removed ') + Math.abs(m.qty) + ' × ' + bookName_(m.bookId) + ' at ' + locLabel_(m.to);
  return m.qty + ' × ' + bookName_(m.bookId) + ': ' + locLabel_(m.from) + ' → ' + locLabel_(m.to);
}

/* Noted just before a change runs, for the few things whose undo needs it. */
function activityBefore_(action, p) {
  _activityBefore = null; _saleShipDid = '';
  if (!_jrnOuter) {
    _jrnSnap = JRN_OFF_[action] ? null : {};
    _jrnMoves = [];
    _jrnProps = _jrnSnap ? {} : null;
    _jrnActs = []; _jrnEdit = [];
  }
  _editDid = null; _editOf = '';
  try {
    if (action === 'saveLabel') {
      var hit = objectsOf_('_labels').filter(function (r) { return String(r.key) === String(p.key); })[0];
      _activityBefore = { text: hit ? String(hit.text) : '' };
    }
    if (action === 'saveCost') {
      var cid = String(p.id || '');
      _activityBefore = { existed: !!cid && dbHas_('_costs') &&
        objectsOf_('_costs').some(function (c) { return String(c.id) === cid; }) };
    }
    if (action === 'addBook') {
      var nm = String(p.name || '').trim().toLowerCase();
      _activityBefore = { existed: allBooks_().some(function (b) { return b.name.toLowerCase() === nm; }) };
    }
    if (action === 'regionAddBooks') {
      var r = regionById_(String(p.regionId || ''));
      _activityBefore = { books: r ? (r.books || []).slice() : [] };
    }
    if (SALE_EDITS_[action]) _activityBefore = { sale: saleSnap_(action, p) };
    if (action === 'markDeliveredBundle') {
      _activityBefore = { pre: bundleMembers_(p.bundle).filter(function (m) {
        return String(m.type) === 'PREORDER' && !isDelivered_(m); }).map(function (m) { return String(m.saleId); }) };
    }
  } catch (e) { _activityBefore = null; }
}

/* A sale as the Activity Log words it (b295): what, for whom, where, and its payment. */
var SALE_EDITS_ = { editSale: 1, markPaid: 1, editBundle: 1, markPaidBundle: 1, uncatSale: 1 };
function saleSnap_(action, p) {
  var bundle = /Bundle$/.test(action) ? String(p.bundle || '') : '';
  var id = String(p.editId || p.saleId || '');
  var rows = objectsOf_('_sales').filter(function (x) { return bundle ? String(x.bundle) === bundle : String(x.saleId) === id; });
  if (!rows.length) return null;
  var o = rows[0], legs = [];
  rows.forEach(function (x) { eachLeg_(x, function (l) { if (l.type) legs.push((l.amt ? r2Text_(l.amt) + ' ' + l.cur + ' ' : '') + l.type); }); });
  var type = String(o.type);
  var what = bundle ? plural_(rows.length, 'book') : type === 'DONATION' ? 'a donation' : type === 'UNCAT' ? 'uncategorized sales'
    : bookName_(String(o.bookId || ''));
  return { what: what + (o.name ? ' for ' + o.name : ''), loc: String(o.location || ''),
    pay: (legs.join(' + ') || 'no payment') + (pendingFlag_(o) ? ' (pending)' : Number(o.dueamt) > 0 ? ' (' + r2Text_(o.dueamt) + ' ' + o.duecur + ' still owed)' : '') };
}
function r2Text_(n) { n = Math.round(Number(n) * 100) / 100; return String(n); }

/* What was done, in words; where; and how to undo it (null = not safely). */
function describe_(action, p, result, moves, who) {
  who = who || { role: 'admin' };
  var mv = movesText_(moves);
  var ids = moves.map(function (m) { return m.id; });
  var locs = {};
  moves.forEach(function (m) { if (m.from) locs[m.from] = 1; if (m.to) locs[m.to] = 1; });
  ['location', 'from', 'to', 'fromLoc', 'toLoc', 'eventId'].forEach(function (f) { if (p[f]) locs[String(p[f])] = 1; });
  var regions = {};
  ['regionId', 'fromRegion', 'toRegion'].forEach(function (f) {
    if (p[f] && p[f] !== OUTSIDE_ORIGIN) regions[String(p[f])] = 1; });
  var note = p.note ? ' — “' + String(p.note) + '”' : '';
  var movesUndo = ids.length ? { type: 'moves', ids: ids } : null;
  var reg = function (id) { if (String(id || '') === HQ_REGION) return HQ_WH_NAME; var r = regionById_(String(id || '')); return r ? r.name : 'a region'; };   // b475: Delhi's warehouse by its name
  var d = { text: '', undo: null };

  switch (action) {
    case 'adjustStockBulk': case 'setStockBulk': case 'transferBulk': case 'transferMulti':
    case 'transferExternal': case 'seasonTransfer':
      d = { text: (mv || 'Stock changed') + note, undo: movesUndo }; break;
    case 'undoStockMove':
      d = { text: 'Undid a stock movement from the old transfer record', undo: null }; break;
    case 'sendShipment':
      if (String(p.mode) === 'direct' || !result) { d = { text: (mv || 'Stock sent') + note, undo: movesUndo }; break; }
      var sent = {}; (p.items || []).forEach(function (it) { sent[it.bookId] = (sent[it.bookId] || 0) + (Number(it.qty) || 0); });
      var total = Object.keys(sent).reduce(function (t, k) { return t + sent[k]; }, 0);
      var how = String(p.mode) === 'shipping' ? ('by shipping company' + (p.tracking ? ' (tracking ' + p.tracking + ')' : ''))
                                               : ('with ' + (p.carrier || 'a devotee'));
      if (p.fromAdd) { d = { text: 'Marked ' + plural_(total, 'book') + ' as not arrived yet (' + titlesText_(sent) + '): back in transit to ' +
                  (p.toLoc ? locLabel_(p.toLoc) : reg(p.toRegion)) + ', ' + how + note, undo: { type: 'ship', shipId: String(result) } }; break; }
      d = { text: 'Put ' + plural_(total, 'book') + ' in transit (' + titlesText_(sent) + ') from ' +
                  (String(p.fromRegion) === OUTSIDE_ORIGIN ? 'outside the system' : reg(p.fromRegion)) + ' → ' +
                  (p.toLoc ? locLabel_(p.toLoc) : reg(p.toRegion)) + ', ' + how + note,
            undo: { type: 'ship', shipId: String(result) } };
      break;
    case 'receiveShipment':
      d = { text: 'Books arrived: ' + (mv || 'nothing') + note, undo: ids.length ? { type: 'receive', shipId: String(p.shipId), ids: ids } : null }; break;
    case 'returnShipment': {
      var rf = Number(p.refundAmt) > 0 ? ', refund ' + fmtMoney_(Number(p.refundAmt), String(p.refundCur || '')) : ', no refund';
      d = { text: 'Shipment returned: ' + (mv || 'nothing') + rf + note, undo: ids.length ? { type: 'receive', shipId: String(p.shipId), ids: ids } : null }; break;
    }
    case 'adjustShipment': d = { text: 'Corrected what a shipment holds: ' + (mv || 'no change') + note }; break;
    case 'deleteShipment': d = { text: 'Deleted a shipment' + (mv ? ': ' + mv : '') }; break;
    case 'reshipShipment': {   // b528: ↶ through the journal
      var rs = p.send || null, rt = {}, ra = p.adjust || null;
      (rs ? rs.items || [] : ra ? (ra.items || []).map(function (it) { return { bookId: it.bookId, qty: it.delta }; }) : ((p.move || {}).moves || []))
        .forEach(function (it) { rt[it.bookId] = (rt[it.bookId] || 0) + (Number(it.qty) || 0); });
      var rn = Object.keys(rt).reduce(function (t, k) { return t + rt[k]; }, 0);
      if (p.arrive) { d = { text: 'Changed a batch not arrived yet: its books are on their shelf after all' }; break; }
      var rto = rs ? (rs.toLoc ? locLabel_(rs.toLoc) : reg(rs.toRegion)) : ra ? locLabel_(ra.location) : (((p.move || {}).moves || [])[0] ? locLabel_(p.move.moves[0].to) : 'its shelf');
      var rhow = rs ? (String(rs.mode) === 'shipping' ? 'by shipping company' + (rs.tracking ? ' (tracking ' + rs.tracking + ')' : '') : 'with ' + (rs.carrier || 'a devotee')) : '';
      d = { text: 'Changed a batch in transit: now ' + plural_(rn, 'book') + ' (' + titlesText_(rt) + ') ' +
                  (rs ? 'in transit to ' + rto + ', ' + rhow + (rs.origin && String(rs.fromRegion) === OUTSIDE_ORIGIN ? ', from ' + rs.origin : '') : (ra ? 'added straight to ' : 'moved straight to ') + rto) +
                  (rs && rs.note ? ' — “' + String(rs.note) + '”' : '') };
      break; }
    case 'setFulfilBy': {
      var fs = saleRowById_(p.remoteSaleId), fo = fs ? fs.o : {};
      var what = bookName_(String(fo.bookId || '')) + (fo.name ? ' for ' + fo.name : '') + ', ordered at ' + placePath_(fo.location);
      d = { text: p.fulfilBy ? ('Asked ' + placePath_((regionById_(p.fulfilBy) || {}).whLoc) + ' to fulfill a pre-order: ' + what)
                             : ((p.declined || who.role !== 'admin' ? 'Declined' : 'Withdrew') + ' the request to fulfill a pre-order: ' + what) };
      if (fo.location) locs[String(fo.location)] = 1;
      if (p.fulfilBy) regions[String(p.fulfilBy)] = 1;
      break;
    }
    case 'stockRequest': {
      var sq = stockReqsAll_().filter(function (x) { return x.id === String(result || p.id || ''); })[0];
      d = { text: 'Asked ' + (sq && sq.toName ? sq.toName : (String(p.toRegion) === HQ_REGION ? 'Global Level' : reg(p.toRegion))) + ' for more stock for ' +
                  locLabel_(p.location) + (sq ? ': ' + stockReqText_(sq) : ''), undo: null };
      if (p.toRegion) regions[String(p.toRegion)] = 1;
      break;
    }
    case 'stockRequestSet': {
      var sr = stockReqsAll_().filter(function (x) { return x.id === String(p.id || ''); })[0] || {};
      var verb = { sent: 'Marked as sent', declined: 'Declined', withdrawn: 'Withdrew', open: 'Reopened', changed: 'Changed', delegated: 'Delegated' }[String(p.status)] || 'Answered';
      d = { text: verb + ' the request for more stock from ' + locLabel_(sr.location || '') + (sr.items ? ': ' + stockReqText_(sr) : ''), undo: null };
      if (sr.location) locs[String(sr.location)] = 1;
      if (sr.toRegion) regions[String(sr.toRegion)] = 1;
      break;
    }
    case 'instDelegate': {
      var dr = instRows_(p.id)[0] || {};
      d = { text: 'Delegated the payment plan' + (dr.name ? ' for ' + dr.name : '') + ' to ' + (p.contact || 'someone'), undo: null };
      if (dr.location) locs[String(dr.location)] = 1;
      break;
    }
    case 'shipDelegate': {
      var sx = shipmentById_(String(p.shipId || '')) || {}, sm = shipMonitor_(sx) || { notes: [] }, sn = sm.notes[sm.notes.length - 1] || {};
      d = { text: 'Delegated watching the books sent to ' + (sx.receiver || locLabel_(sx.toLoc || '') || 'the receiver') + ' to ' + (p.toName || 'someone') +
                  (sn.keep ? ' (still watching it too)' : '') + (sn.note ? ': “' + sn.note.slice(0, 120) + '”' : ''), undo: null };
      if (sx.toLoc) locs[String(sx.toLoc)] = 1;
      if (sx.toRegion) regions[String(sx.toRegion)] = 1;
      break;
    }
    case 'instSet': {
      var ir = instRows_(p.id)[0] || {};
      d = { text: (p.stopped ? 'Stopped the payment reminders for ' : 'Set the payment plan for ') + (ir.bookId ? bookName_(String(ir.bookId)) : 'a sale') + (ir.name ? ' for ' + ir.name : '') +
                  (!p.stopped && (p.dates || []).length > 1 ? ': ' + p.dates.length + ' installments of ' + r2Text_(p.amt) + ' ' + p.cur : ''), undo: null };
      if (ir.location) locs[String(ir.location)] = 1;
      break;
    }
    case 'saleShipSet': {   // b633
      var ssr = instRows_(p.id), ss0 = ssr[0] || {}, ssn = ssr.filter(function (x) { return x.bookId; });
      if (!_saleShipDid) return null;
      d = { text: _saleShipDid + ': ' + (ssn.length > 1 ? plural_(ssn.length, 'book') : bookName_(String((ssn[0] || ss0).bookId || ''))) +
                  (ss0.name ? ' for ' + ss0.name : '') + ', sold at ' + locLabel_(String(ss0.location || '')), undo: null };
      if (ss0.location) locs[String(ss0.location)] = 1;
      break;
    }
    case 'supportRequest': {
      var su = supportAll_().filter(function (x) { return x.id === String(result || p.id || ''); })[0] || {};
      d = { text: su.upg ? 'Sent an App Improvement to ' + (su.toName || 'the app\u2019s owner') + ': “' + su.subject.slice(0, 120) + '”'
                : 'Asked ' + (su.toName || 'someone') + ' for help' + (su.catName ? ' (' + su.catName + ')' : '') + (su.text ? ': “' + su.text.slice(0, 120) + '”' : ''), undo: null };
      if (su.loc) locs[String(su.loc)] = 1;
      break;
    }
    case 'supportSet': {
      var sv = supportAll_().filter(function (x) { return x.id === String(p.id || ''); })[0] || {};
      var sverb = { done: 'Fulfilled', declined: 'Denied', withdrawn: 'Withdrew', passed: 'Delegated', solved: 'Marked solved', open: 'Re-opened' }[String(p.status)] || 'Answered';
      d = { text: sverb + ' a call for help from ' + (sv.by || 'someone') + (sv.text ? ': “' + sv.text.slice(0, 120) + '”' : ''), undo: null };
      if (sv.loc) locs[String(sv.loc)] = 1;
      break;
    }
    /* b492: Build Notes are the App Developers' own; the log says what was done, never the note's words. */
    case 'buildNoteSave': {
      var bn = buildNotesAll_().filter(function (x) { return x.id === String(result || p.id || ''); })[0] || {};
      var bverb = p.status === 'deleted' ? 'Deleted a build note' : p.status === 'built' ? 'Marked a build note built' : p.status === 'building' ? 'Moved a build note to Being Built'
        : p.status === 'open' && !p.isNew && p.text === undefined ? 'Put a build note back on the list'
        : p.isNew ? (bn.src ? 'Put an App Improvement' + (bn.srcBy ? ' from ' + bn.srcBy : '') + ' in the build notes' : 'Added a build note') : 'Edited a build note';
      d = { text: _bnSame ? '' : bverb, undo: null };
      break;
    }
    case 'fulfilRemote': {
      var fr = saleRowById_(p.remoteSaleId), fro = fr ? fr.o : {};
      d = { text: 'Fulfilled a pre-order for ' + placePath_(fro.location) + ': ' + bookName_(String(fro.bookId || '')) +
                  (fro.name ? ' for ' + fro.name : '') + ', from ' + locLabel_(p.fromLoc) +
                  ' (not counted in this region’s sales or cash)',
            undo: { type: 'fulfill', saleId: String(p.remoteSaleId), ids: ids } };
      if (fro.location) locs[String(fro.location)] = 1;
      break;
    }
    case 'poSheetSync': {
      var por = result || {};
      d = { text: 'Pre-order spreadsheet' + (por.title ? ' (' + por.title + ')' : '') + ': ' + (por.summary || 'brought up to date'), undo: null };
      break;
    }
    case 'markDelivered': case 'markDeliveredBundle': {
      var dIds = action === 'markDelivered' ? [String(p.saleId || '')] : ((_activityBefore && _activityBefore.pre) || []);
      var dRows = objectsOf_('_sales').filter(function (x) { return dIds.indexOf(String(x.saleId)) >= 0; });
      if (!dRows.length) return null;
      var dt = {};
      dRows.forEach(function (x) { dt[String(x.bookId)] = (dt[String(x.bookId)] || 0) + 1; });
      var d0 = dRows[0];
      var dWhat = dRows.length > 1 ? plural_(dRows.length, 'pre-order') + ' (' + titlesText_(dt) + ')'
                                   : 'a pre-order: ' + bookName_(String(d0.bookId || ''));
      d = { text: 'Delivered ' + dWhat + (d0.name ? ' for ' + d0.name : '') + ' at ' + locLabel_(String(d0.location)) +
                  (p.fromStock === false || p.fromStock === 'false' ? ', from outside the system'
                    : ', from ' + locLabel_(String(d0.dfrom || p.fromLoc || homeWarehouse_(String(d0.location))))) +
                  (String(p.payType || '').trim() ? ' — marked paid: ' + String(p.payType).trim() : '') };
      locs[String(d0.location)] = 1;
      if (d0.dfrom) locs[String(d0.dfrom)] = 1;
      break;
    }
    case 'editShipment':   d = { text: 'Changed a shipment’s details' }; break;
    case 'setShipParts': {
      var sp = (Array.isArray(p.parts) ? p.parts : []).filter(function (x) { return x && x.carrier; });
      d = { text: sp.length ? 'Said who carries the books of a shipment: ' + sp.map(function (x) {
              var n = 0; Object.keys(x.items || {}).forEach(function (b) { n += Math.round(Number(x.items[b]) || 0); });
              return String(x.carrier).trim() + ' (' + plural_(n, 'book') + ')'; }).join(', ')
            : 'Cleared the carriers of a shipment' };
      break;
    }
    case 'editSaleNotes': {
      var sn = saleSnap_(p.bundle ? 'editBundle' : 'editSale', p);
      if (!sn) return null;
      d = { text: 'Edited the name, phone or notes on a sale: ' + sn.what + ' at ' + locLabel_(sn.loc) };
      locs[sn.loc] = 1;
      break;
    }
    case 'instPay': {
      var ip = saleSnap_(p.bundle ? 'markPaidBundle' : 'markPaid', p);
      if (!ip) return null;
      d = { text: 'Installment paid: ' + round2_(Number(p.amt) || 0) + ' ' + String(p.cur || '') + ' (' + String(p.payType || '') + ') for ' + ip.what + ' at ' + locLabel_(ip.loc) +
        ((result && result.left > 0) ? ' — ' + result.left + ' ' + result.cur + ' still owed' : ' — paid in full') };
      locs[ip.loc] = 1;
      break;
    }
    case 'editSale': case 'editBundle': case 'markPaid': case 'markPaidBundle': case 'uncatSale': {
      var sb = _activityBefore && _activityBefore.sale, sa = saleSnap_(action, p) || sb;
      if (!sa) return null;
      var paid = /^markPaid/.test(action);
      d = { text: (paid ? 'Marked as paid: ' : 'Edited a sale: ') + sa.what + ' at ' + locLabel_(sa.loc) +
                  (sb && sb.pay !== sa.pay ? ' — payment ' + sb.pay + ' → ' + sa.pay : ' — ' + sa.pay) };
      locs[sa.loc] = 1;
      break;
    }
    case 'importSales': {
      var cnt = { sale: 0, preorder: 0, donation: 0 };
      (p.rows || []).forEach(function (r) { if (cnt[r.kind] !== undefined) cnt[r.kind]++; });
      var bits = [];
      if (cnt.sale) bits.push(plural_(cnt.sale, 'sale'));
      if (cnt.preorder) bits.push(plural_(cnt.preorder, 'pre-order'));
      if (cnt.donation) bits.push(plural_(cnt.donation, 'donation'));
      d = { text: 'Uploaded ' + (namesList_(bits) || 'nothing') + ' from a spreadsheet' +
                  (p.fileName ? ' (' + String(p.fileName).slice(0, 80) + ')' : '') + ' into ' + locLabel_(p.location),
            undo: result && result.length ? { type: 'sales', ids: result } : null };
      break;
    }
    case 'createEvent':
      d = { text: 'Created event “' + p.name + '” in ' + reg(p.regionId), undo: { type: 'event', eventId: String(result || p.eventId) } };
      locs[String(result || p.eventId)] = 1; break;
    case 'renameEvent':  d = { text: 'Renamed an event to “' + p.name + '”' }; break;
    case 'deleteEvent':  d = { text: 'Deleted an event' + (mv ? ': ' + mv : '') }; break;
    case 'setEventHidden': case 'setRegionHidden': d = { text: 'Changed what is shown for ' + (p.eventId ? locLabel_(p.eventId) : reg(p.regionId)) }; break;
    case 'setSeasonHidden': d = { text: 'Changed which titles the season page shows' }; break;
    case 'setSubRegions': d = { text: 'Changed the sub-regions of ' + reg(p.regionId) }; break;
    case 'mergeRegion': d = { text: 'Merged ' + String(p.confirmName || 'a region') + ' into ' + String((result && result.name) || reg(p.intoRegion)) + ' as a sub-region',
      undo: { type: 'merge', fromRegion: String(p.fromRegion) } }; regions[String(p.intoRegion)] = 1; break;
    case 'moveWhSales': d = { text: 'Moved ' + plural_((result && result.sales) || 0, 'sale') + ' from ' +
        ((result && result.fromName) ? String(result.fromName) : String((result && result.regionName) || reg(p.regionId)) + "'s warehouse") +
        ' to ' + String((result && result.eventName) || p.newName || 'an event') +
        ((result && result.books) ? ' (' + plural_(result.books, 'book') + ' counted as sent there first)' : '') +
        ((result && result.cash) ? ', with ' + plural_(result.cash, 'cash record') : ''),
      undo: result && result.moveId ? { type: 'whmove', id: String(result.moveId) } : null }; regions[String(p.regionId)] = 1;
      if (result && result.eventId) locs[String(result.eventId)] = 1; break;
    case 'createRegion': d = { text: 'Created region “' + p.name + '”' }; regions[String(result || p.regionId)] = 1; break;
    case 'moveRegionSeason': d = { text: 'Moved ' + reg(p.regionId) + ' from ' + ((seasonById_((result || {}).from) || {}).name || 'its season') + ' to ' + ((seasonById_(p.toSeason) || {}).name || 'another season') }; break;
    case 'editRegion':   d = { text: 'Changed the settings of ' + (p.name || reg(p.regionId)) + ' (name, currencies, titles or prices)' }; break;
    case 'deleteRegion': d = { text: 'Deleted a region' + (mv ? ': ' + mv : '') }; break;
    case 'regionAddBooks':
      var added = parseBookList_(p.bookIds).filter(function (id) {
        return _activityBefore && _activityBefore.books.length && _activityBefore.books.indexOf(id) < 0; });
      d = { text: 'Switched on ' + (added.length ? added.map(bookName_).join(', ') : 'titles') + ' for ' + reg(p.regionId),
            undo: added.length ? { type: 'regionBooks', regionId: String(p.regionId), ids: added } : null }; break;
    case 'saveSeason':   d = { text: p.seasonId ? 'Renamed a season to “' + p.name + '”' : 'Created season “' + p.name + '”' }; break;
    case 'closeSeason':  d = { text: 'Closed season ' + ((seasonById_(p.seasonId) || {}).name || '') + (p.auto ? ' automatically (every region closed, no books left)' : '') + ' — its dollar figures are now fixed at that day’s exchange rates' }; break;
    case 'reopenSeason': d = { text: 'Reopened season ' + ((seasonById_(p.seasonId) || {}).name || '') }; break;
    case 'deleteSeason': d = { text: 'Deleted a season' }; break;
    case 'closeLocation':  d = { text: 'Closed ' + (p.kind === 'region' ? reg(p.id) : locLabel_(p.id)) + (p.auto ? ' automatically (no books left, reconciled, nothing left to do)' : '') + (mv ? ' — ' + mv : '') }; break;
    case 'reopenLocation': d = { text: 'Reopened ' + (p.kind === 'region' ? reg(p.id) : locLabel_(p.id)) }; break;
    case 'autoCloseAnswer': d = { text: (result === 'reopened' ? 'Reopened ' : 'Approved the automatic closing of ') + (seasonById_(p.id) ? 'season ' + seasonById_(p.id).name : regionById_(p.id) ? reg(p.id) : locLabel_(p.id)) }; break;
    case 'reorder':      d = { text: 'Changed the order of ' + (p.kind === 'event' ? 'events' : p.kind === 'season' ? 'seasons' : 'regions') }; break;
    case 'reorderBooks': d = { text: 'Changed the order of the titles' + (p.regionIds ? ' for the season' : '') }; break;
    case 'setSeasonPrices': d = { text: 'Changed prices for the season' }; break;
    case 'setPrices':    d = { text: 'Changed prices' + (p.regionId ? ' in ' + reg(p.regionId) : '') }; break;
    case 'setEventPrices': d = { text: 'Changed the prices at ' + locLabel_(p.eventId) }; locs[String(p.eventId)] = 1; break;
    case 'addBook':
      // Add Stock asks for a title "new or not" (b245); an existing one is no change.
      if (_activityBefore && _activityBefore.existed) return null;
      d = { text: 'Added a new title: “' + p.name + '”',
            undo: result ? { type: 'book', bookId: String(result) } : null }; break;
    case 'renameBook':   d = { text: 'Renamed a title to “' + p.name + '”' }; break;
    case 'deleteBook':   d = { text: 'Deleted a title' }; break;
    case 'saveConsignBook': d = { text: 'Saved a consignment title' + (p.name ? ': “' + p.name + '”' : '') }; break;
    case 'savePartner':  d = { text: (p.partnerId ? 'Changed' : 'Added') + ' consignment group “' + (p.name || '') + '”' }; break;
    case 'partnerPayout': d = { text: 'Handed money to a consignment group' + note }; break;
    case 'deletePayout': d = { text: 'Removed a consignment hand-over' }; break;
    case 'saveHolder':
      if (p.archived) { d = { text: 'Removed sub-warehouse ' + (p.name || '') + ' from ' + reg(p.regionId) }; break; }
      d = { text: (p.holderId ? 'Changed sub-warehouse ' : 'Added sub-warehouse ') + (p.name || '') +
                  (p.phone ? ' (' + p.phone + ')' : '') + ' in ' + reg(p.regionId),
            undo: p.holderId ? null : { type: 'holder', holderId: String(result) } };
      locs[String(result || p.holderId)] = 1; break;
    case 'deleteHolder': d = { text: 'Deleted a sub-warehouse' + (mv ? ': ' + mv : '') }; break;
    case 'saveLabel':
      d = { text: 'Changed wording: “' + String(p.key || '').split(' › ').slice(1).join(' › ') + '” → “' + (p.text || '(original)') + '”',
            undo: _activityBefore ? { type: 'label', key: String(p.key), text: _activityBefore.text } : null }; break;
    case 'cashMove': case 'cashFloat': case 'cashAdjust': case 'cashSet': case 'cashMoveAll':
      d = { text: cashText_(action, p) + note, undo: _cashIds.length ? { type: 'cash', ids: _cashIds.slice() } : null };
      [p.from, p.to, p.acct, p.loc].forEach(function (l) { if (l) locs[String(l)] = 1; }); break;
    case 'cashPass':   // b619
      var cpT = {}, cpF = {}, cpTo = '';
      (p.items || []).forEach(function (it) { var c = String(it.cur), a = String(it.fromAcct); cpT[c] = round2_((cpT[c] || 0) + (Number(it.amt) || 0)); cpF[locLabel_(a)] = 1; cpTo = String(it.toAcct);
        locs[isRegionBank_(a) ? String((regionById_(regionOfBank_(a)) || {}).whLoc || '') : a] = 1; });
      d = { text: 'Transferred ' + Object.keys(cpT).map(function (c) { return cpT[c] + ' ' + c; }).join(' and ') + ' cash to ' + (cpTo === 'BANK' ? 'Rasika' : (cashPersonOf_(cashPersonLoc_(cpTo)) || {}).name || locLabel_(cpTo)) + ' (from ' + Object.keys(cpF).join(', ') + ')' + note,
            undo: _cashIds.length ? { type: 'cash', ids: _cashIds.slice() } : null }; break;
    case 'cashDelete':   d = { text: 'Deleted a cash entry' }; break;
    case 'cashEdit':     d = { text: 'Changed a cash entry' }; break;
    case 'cashResetBank': case 'cashResetAcct': case 'cashResetAll': d = { text: 'Reset cash records' }; break;
    case 'changeWithdraw': d = { text: 'Took ' + p.amt + ' ' + p.cur + ' as change for ' + locLabel_(p.loc),
                                 undo: result ? { type: 'change', id: String(result) } : null }; locs[String(p.loc)] = 1; break;
    case 'changeReturn': d = { text: 'Returned change' }; break;
    case 'changeDelete': d = { text: 'Deleted a change entry' }; break;
    case 'changeMove':   d = { text: 'Moved change' }; break;
    case 'saveCost':
      d = { text: 'Recorded a cost: ' + p.amt + ' ' + p.cur + ' (' + (p.category || 'Other') + ') at ' + locLabel_(p.location) + note,
            undo: (!(_activityBefore && _activityBefore.existed) && (result || p.id)) ? { type: 'cost', id: String(result || p.id) } : null }; break;
    case 'deleteCost':   d = { text: 'Deleted a cost' }; break;
    case 'setPayTypes':  d = { text: 'Changed the payment types taken' + (p.location ? ' at ' + locLabel_(p.location) : '') }; break;
    case 'setSections': d = { text: 'Changed the sections of books' }; break;
    case 'setMenuOrder': d = { text: p.order ? 'Rearranged the left-hand menu' : 'Put the left-hand menu back to the app\'s own order' }; break;
    case 'mergePayType': d = { text: (p.rename ? 'Renamed the payment type “' + String(p.from || '') + '” to “' : 'Merged the payment type “' + String(p.from || '') + '” into “') + String(p.to || '') + '”' +
        (result ? ' (' + plural_(result.payments || 0, 'payment') + ', ' + plural_(result.places || 0, 'payment list') +
          (result.costs ? ', ' + plural_(result.costs, 'expense') : '') + ')' : '') }; break;
    case 'addPayType':   d = { text: 'Added “' + String(p.name || '').trim() + '” as a payment type' + (p.location ? ' at ' + locLabel_(p.location) : '') }; break;
    case 'setPayTypeCurrency':
      d = { text: (p.cur && String(p.cur).toUpperCase() !== 'NONE')
        ? p.type + ' payments now arrive in ' + String(p.cur).toUpperCase()
        : p.type + ' is no longer a digital account' }; break;
    case 'setWarehouseName': d = { text: 'Renamed the warehouse to “' + p.name + '”' }; break;
    case 'orgSave':      d = { text: 'Changed the org chart' }; break;
    case 'qrSave':       d = { text: p.small ? 'Made a payment QR picture smaller' : 'Changed a payment QR' }; break;
    case 'qrOrder':      d = { text: 'Changed the order of the payment QRs' }; break;
    case 'ctFix':        if (result === 'same') return null; d = { text: p.merge ? 'Merged the saved contact ' + String(p.fromName || '').trim().slice(0, 80) + ' with the app profile of ' + String(p.name || '').trim().slice(0, 80) : p.hide ? 'Removed the saved contact ' + String(p.fromName || '').trim().slice(0, 80)
                           : 'Changed the saved contact ' + String(p.fromName || '').trim().slice(0, 80) + ' to ' + String(p.name || '').replace(/\s+/g, ' ').trim().slice(0, 80) + (String(p.phone || '').trim() ? ' with ' + String(p.phone || '').trim().slice(0, 30) : '') }; break;
    case 'ctPair':       if (result === 'same') return null; d = { text: 'Chose the right contact: ' + String(p.name || '').replace(/\s+/g, ' ').trim().slice(0, 80) + ' with ' + String(p.phone || '').trim().slice(0, 30) }; break;
    case 'openStock':    d = { text: (p.remove ? 'Took away the stock marker “' + String(p.name || '') + '” for ' : p.mark && p.mark !== 'open' ? 'Set the stock marker “' + String(p.name || '') + '” for ' : 'Set the opening stock for ') + openStockPlaceName_(p.place) }; break;
    case 'setKey': case 'sellerLink': d = { text: 'Changed a share link' }; break;
    case 'setDriveFolder': case 'setSeasonFolder': d = { text: 'Changed where the spreadsheets are filed' }; break;
    case 'descriptionsSheet': d = { text: 'Made the AI Descriptions spreadsheet' }; break;
    case 'closeCount':
      if (p.edit) { if (!result || !result.edit || !result.edit.length) return null; d = { text: 'Edited the reconciliation of ' + locLabel_(p.location) + ': ' + result.edit.join(', ') }; break; }
      d = { text: 'Count at Close at ' + locLabel_(p.location) + (p.dest === p.location ? ': books counted, kept there' : ': books forwarded to ' + locLabel_(p.dest)) +
                  (result && result.gaps ? ' (' + plural_(result.gaps, 'title') + ' to reconcile)' : ' (everything matched)') }; break;
    case 'reconPay': d = { text: 'Counted the money at ' + locLabel_(p.location) }; break;
    case 'payTxAsk': d = { text: p.done ? 'Marked ' + String(p.fromType || '') + ' ' + String(p.amt || '') + ' ' + String(p.cur || '') + ' at ' + locLabel_(p.location) + ' as already transferred to an in-house account'
      : 'Asked for ' + String(p.fromType || '') + ' ' + String(p.amt || '') + ' ' + String(p.cur || '') + ' at ' + locLabel_(p.location) + ' to be transferred to ' + String(p.toType || '') }; break;
    case 'rcHold': d = { text: 'Sent the reconciliation of ' + locLabel_(p.location) + ' for review' + (p.ownerName ? ' to ' + String(p.ownerName).slice(0, 60) : '') }; break;
    case 'rcHoldSet': d = { text: (p.status === 'passed' ? 'Passed' : p.status === 'back' ? 'Sent back to recount' : 'Closed') + ' the reconciliation of ' + locLabel_(p.location || (result || '')) }; break;
    case 'salesReady': d = { text: 'Told the sales team the books at ' + locLabel_(p.location) + ' are ready' }; break;
    case 'reconOwner': var rcPart = p.part === 'cash' ? 'the cash' : p.part === 'digital' ? 'the digital payments' : '';   // b615
      d = { text: (p.email ? 'Put ' + String(p.name || p.email) + ' in charge of ' + (rcPart ? 'reconciling ' + rcPart + ' at ' : 'reconciling ') : 'Cleared who reconciles ' + (rcPart ? rcPart + ' at ' : '')) + locLabel_(p.location) }; break;
    case 'handoverSort': d = { text: (p.sorted === false ? 'Reopened' : 'Marked sorted') + ' a cash handover that did not match' }; break;
    case 'reconFileDel': d = { text: 'Deleted a screenshot from the money count at ' + locLabel_(p.location) }; break;
    case 'reconNote': d = { text: p.before ? (p.on === false ? 'Marked a sale as made after the count at ' : 'Marked a sale as made before the count at ') + locLabel_(p.location) : p.flag !== undefined ? (p.flag ? 'Flagged the reconciliation at ' : 'Removed the reconciliation flag at ') + locLabel_(p.location)
                  : 'Changed the Reconcile notes at ' + locLabel_(p.location) }; break;
    case 'reconExtraDel': if (result === 'done' && !p.saleId) { d = { text: 'No extra sale found at ' + locLabel_(p.location) + ', the counted books stay' }; break; }
      d = { text: 'Deleted an extra sale at ' + locLabel_(p.location) + ' (no book put back on the shelf)' }; break;
    case 'reconFix': d = { text: 'Reconciled a gap at ' + locLabel_(p.location) + ': ' + String((p.fix || {}).type || '') +
                  ((p.fix || {}).text ? ' — “' + String(p.fix.text) + '”' : '') }; break;
    case 'mismatchAnswer':
      d = { text: (String(p.accept) === 'true' || p.accept === true ? 'Accepted a closing count' : 'Settled a closing count') +
                  ' — “' + String(p.answer || '') + '”' + (mv ? ' (' + mv + ')' : ''), undo: movesUndo }; break;
    default: d = { text: (mv || ('Changed: ' + action)) + note, undo: movesUndo };
  }
  Object.keys(locs).forEach(function (l) { var r = regionOfAnyLoc_(l); if (r) regions[r] = 1; });
  d.locs = Object.keys(locs);
  d.regions = Object.keys(regions);
  return d;
}
function cashText_(action, p) {
  // b570: the cash window names its accounts fromAcct and toAcct; these lines read "from undefined → undefined".
  p = Object.assign({}, p, { from: p.from || p.fromAcct, to: p.to || p.toAcct, acct: p.acct || p.toAcct });
  var amt = (p.amt !== undefined ? p.amt : '') + (p.cur ? ' ' + p.cur : '');
  if (action === 'cashMove') return 'Moved ' + amt + ' cash from ' + locLabel_(p.from) + ' → ' + locLabel_(p.to);
  if (action === 'cashMoveAll') return 'Moved all cash from ' + locLabel_(p.from) + ' → ' + locLabel_(p.to);
  if (action === 'cashFloat') return 'Gave change (float) to ' + locLabel_(p.loc || p.to);
  if (action === 'cashSet') return 'Set the cash at ' + locLabel_(p.acct) + ' to ' + amt;
  return (Number(p.amt) < 0 ? 'Removed ' : 'Added ') + String(amt).replace('-', '') + ' cash at ' + locLabel_(p.acct);
}

/* Changes that only ever edit something already there. */
var EDIT_ONLY_ = { setShipParts: 1, editShipment: 1, editRegion: 1, renameEvent: 1, saveSeason: 1, editSale: 1, editBundle: 1, uncatSale: 1, saveConsignBook: 1, savePartner: 1, saveHolder: 1, saveCost: 1, renameBook: 1 };
/* Called after every successful write. Never allowed to fail the write itself. */
function activityRecord_(action, p, result, who) {
  var jrn = '';
  // Inside a Finance change, the journal is closed by that change, not here.
  var same = false;
  if (!_jrnOuter) { try { jrn = jrnDiff_(); same = !!_jrnSnap && !jrn && !_jrnBig; } catch (e) { jrn = ''; } _jrnSnap = null; }
  if (same && EDIT_ONLY_[action]) return;       // an Edit saved with nothing changed leaves no line (Gita, 28 Dec 2026)
  if (ACTIVITY_SKIP[action] && !(action === 'uncatSale' && p.editId)) {
    // Not in the Activity Log, but the ↶ arrow can still take it back (b347).
    if (jrn) try { jrnQuiet_(action, p, result, who, jrn); } catch (e) {}
    return;
  }
  try {
    /* b591: movements already written during this change count too. Something that reads the movement log mid-change
       (a printing cost tied to movements, when the cap check runs) writes the buffer out early, and the entry then lost
       its movements ("Stock changed", no Delete). */
    var moves = (_jrnOuter ? [] : _jrnMoves).concat(_moveBuffer).map(function (r) {
      return { id: String(r[0]), kind: String(r[2]), from: String(r[3] || ''), to: String(r[4] || ''),
               bookId: String(r[5]), qty: Number(r[6]) || 0 };
    });
    var d = _editDid || describe_(action, p, result, moves, who);
    if (_editDid && action !== 'reshipShipment') action = 'stockEdit';
    // Nothing to say in the log: ↶ can still take it back (b361).
    if (!d || !d.text) { if (jrn) jrnQuiet_(action, p, result, who, jrn); return; }
    if (p.withRasika && /^(sell|sellBundle|donate|editSale|editBundle)$/.test(action)) d.text += ', cash already with Rasika';   // b620
    if (_saleShipDid && (action === 'editSale' || action === 'editBundle')) d.text += '. ' + _saleShipDid;   // b633
    activitySheet_();
    dbAddCols_('_activity', ACTIVITY_HEADERS);
    jrnRedoClear_();
    var row = { id: 'A' + Utilities.getUuid().replace(/-/g, '').slice(0, 10), ts: new Date(),
      season: String(p.season || activeSeasonId_()), who: _cashBy || '', action: action,
      text: String(d.text).slice(0, 900), locs: d.locs.join(','), regions: d.regions.join(','),
      moves: moves.map(function (m) { return m.id; }).join(','),
      undo: d.undo ? JSON.stringify(d.undo) : '', undoneAt: '', undoneBy: '',
      // Several titles in one change: one line per title, so each can be undone on its own.
      parts: (d.undo && d.undo.type === 'moves') ? partsJson_(moves) : '',
      undoneParts: '', jrn: jrn, whoKey: _undoKey };
    // Anything else can be taken back too, exactly as it was (b347).
    if (!row.undo && jrn) row.undo = JSON.stringify(_editOf ? { type: 'jrn', of: _editOf } : { type: 'jrn' });
    dbInsert_('_activity', row);
  } catch (e) {
    /* the log must never cost anyone their change; ↶ still gets it (b361) */
    if (jrn) try { jrnQuiet_(action, p, result, who, jrn); } catch (x) {}
  }
}

/* The title an "Added a new title" entry made, while it is still there to undo.
   Entries written before b248 carry no undo, so the title is found by name. */
function addedBookId_(r) {
  if (String(r.action || '') !== 'addBook') return '';
  var u = null; try { u = JSON.parse(String(r.undo || '')); } catch (x) { u = null; }
  var custom = customBooks_();
  if (u && u.type === 'book') return custom.some(function (b) { return b.id === String(u.bookId); }) ? String(u.bookId) : '';
  var m = String(r.text || '').match(/“([\s\S]*)”/);
  if (!m) return '';
  var hit = custom.filter(function (b) { return b.name.toLowerCase() === m[1].toLowerCase(); })[0];
  return hit ? hit.id : '';
}

/* ============================ UNDO / REDO (b347) ============================
   Gita (3 Dec): "Any activity should be able to be redacted… What is the
   possibility of having an undo, redo function?" then "a simpler undo, redo.
   Like in Google Docs mobile… two arrows… at the top of every page."

   Every change notes, row by row, what it replaced (the journal): each table
   it wrote is copied the first time it is written, and when the change is done
   the rows that differ are kept with the change's Activity Log line, before and
   after. ↶ puts the "before" back, ↷ the "after". Either is refused when the
   rows have been changed again since, so an undo never wipes out a later
   change. Sales and the like, which the Activity Log leaves out, get a hidden
   line of their own so ↶ can take them back too. */
var _jrnSnap = null;          // table -> its rows before this change first wrote it
var _jrnMoves = [];           // movement rows already written by this change
var _jrnProps = null;         // Finance settings (stored as properties) before this change
var _jrnActs = [];            // Activity Log lines this change wrote
var _jrnEdit = [];            // movements and log lines an Edit changed in place (p = only the fields listed)
var JRN_OFF_ = { undoActivity: 1, undoActivityPart: 1, undoLast: 1, redoLast: 1, undoStockMove: 1,
                 saveCloseDraft: 1, rcDraft: 1, ping: 1, getState: 1, poSheetSync: 1 };
var JRN_SKIP_ = { _activity: 1, _stockmoves: 1, _supmsg: 1, _supseen: 1 };   // b587: nor is having read it   // b460: help messages are a conversation, not a change
var JRN_MAX_ = 1500000;
// The server's own bookkeeping (spreadsheet and folder ids): never part of a change.
var JRN_META_SKIP_ = /^(drive|sheet|labelsBuiltIn|fid:|fnm:|placed:)|SheetId/;

/* Finance (b347, Gita: "All changes across the entire app"): its changes are
   made by the Cloudflare server's own code, which opens and closes the journal
   around each one and notes its settings before they change. */
var _jrnOuter = false;        // a Finance change holds the journal open, even through the main code it calls
function jrnBegin_() { _jrnSnap = {}; _jrnMoves = []; _jrnEdit = []; _jrnProps = {}; _jrnActs = []; _jrnOuter = true; }
function jrnAbort_() { _jrnSnap = null; _jrnProps = null; _jrnActs = []; _jrnOuter = false; }
function jrnPropTouch_(k) {
  if (_jrnSnap && _jrnProps && !Object.prototype.hasOwnProperty.call(_jrnProps, k)) _jrnProps[k] = propGet_(k);
}
function jrnFinish_(who, season, action) {
  var jrn = '';
  try { jrn = jrnDiff_(); } catch (e) { jrn = ''; }
  var acts = _jrnActs.slice();
  jrnAbort_();
  if (!jrn) return '';
  var was = _cashBy;
  _cashBy = String(who || '');
  try {
    activitySheet_();
    dbAddCols_('_activity', ACTIVITY_HEADERS);
    var last = acts[acts.length - 1];
    if (last) {
      jrnRedoClear_();
      dbUpdate_('_activity', lastOnly_('_activity', { id: last }), function (o) {
        var f = { jrn: jrn };
        if (!String(o.undo || '')) f.undo = JSON.stringify({ type: 'jrn' });
        return f;
      });
    } else jrnQuiet_(action, { season: season }, null, null, jrn);
  } finally { _cashBy = was; }
  return jrn;
}
/* Changes kept outside these tables (who has access, roles, each person's own
   settings), made by the Cloudflare server: it hands over the rows before and
   after, and how to read and put them back (b361, Gita: "ABSOLUTELY EVERY
   ACTION SHOULD BE ABLE TO BE UNDONE OR REDONE"). */
var JRN_EXT_ = null;
function jrnExtSet_(x) { JRN_EXT_ = x || null; }
function jrnRecord_(who, season, action, changes, text) {
  if (!changes || !changes.length) return '';
  var jrn = JSON.stringify(changes);
  if (jrn.length > JRN_MAX_) return '';
  var was = _cashBy;
  _cashBy = String(who || '');
  try {
    activitySheet_();
    dbAddCols_('_activity', ACTIVITY_HEADERS);
    jrnRedoClear_();
    dbInsert_('_activity', { id: jrnId_(action + jrn), ts: new Date(),
      season: String(season || activeSeasonId_()), who: _cashBy, action: String(action || ''),
      text: String(text || jrnQuietText_(action, {}, null)).slice(0, 900), locs: '', regions: '',
      moves: '', undo: JSON.stringify({ type: 'jrn' }), undoneAt: '', undoneBy: '', parts: '', undoneParts: '',
      jrn: jrn, quiet: '1', redo: '', whoKey: _undoKey });
  } finally { _cashBy = was; }
  return jrn;
}
function jrnTouch_(t) {
  if (t === '_expenses') printedForget_();   // b569
  if (!_jrnSnap || _jrnSnap[t] || JRN_SKIP_[t] || !TABLE_KEYS_[t]) return;
  _jrnSnap[t] = STORE_.has(t) ? storeRead_(t).rows.map(jrnPlain_) : [];
}
function jrnKey_(t, o) {
  return (TABLE_KEYS_[t] || ['id']).map(function (k) { return String(o[k] === undefined || o[k] === null ? '' : o[k]); }).join('\u0001');
}
/* Every row's key, in order. Old rows that share one (two halves of an early
   split payment, contacts saved with a stand-in id) get "#2", "#3"… by their
   place, so a change touching them can still be taken back (b361: before,
   one such pair stopped ↶ for every sale and sale edit). */
function jrnKeys_(t, rows) {
  var n = {};
  return rows.map(function (o) {
    var k = jrnKey_(t, o);
    n[k] = (n[k] || 0) + 1;
    return n[k] > 1 ? k + '\u0002' + n[k] : k;
  });
}
function jrnVal_(v) { return (v instanceof Date) ? (isNaN(v) ? '' : v.toISOString()) : v; }
/* A row as plain data, blanks left out. */
function jrnPlain_(o) {
  if (!o) return null;
  var c = {};
  Object.keys(o).forEach(function (k) {
    if (k === '') return;
    var v = jrnVal_(o[k]);
    if (v === '' || v === null || v === undefined) return;
    c[k] = v;
  });
  return c;
}
/* Two rows are the same when every field reads the same. */
function jrnNorm_(o) {
  if (!o) return '';
  var p = jrnPlain_(o), out = {};
  Object.keys(p).sort().forEach(function (k) { out[k] = String(p[k]); });
  return JSON.stringify(out);
}
/* b570: who did it is filled in on older rows from the Activity Log (whoFill_), after their changes were noted
   for ↶ ↷. That alone never counts as "changed again afterwards". */
var JRN_WHO_ = { _stockmoves: ['by', 'byId'], _costs: ['by', 'byId'], _payouts: ['by', 'byId'], _shipments: ['sentBy'], _cash: ['by'] };
function jrnNoWho_(t, o) {
  if (!o || !JRN_WHO_[t]) return o;
  var c = {}; Object.keys(o).forEach(function (k) { if (JRN_WHO_[t].indexOf(k) < 0) c[k] = o[k]; });
  return c;
}
var _jrnBig = false;          // it changed something, but too much to keep
function jrnDiff_() {
  _jrnBig = false;
  if (!_jrnSnap) return '';
  var out = [];
  Object.keys(_jrnSnap).forEach(function (t) {
    var before = {}, seen = {};
    var bk = jrnKeys_(t, _jrnSnap[t]);
    _jrnSnap[t].forEach(function (o, i) { before[bk[i]] = o; });
    var now = STORE_.has(t) ? storeRead_(t).rows : [], nk = jrnKeys_(t, now);
    now.forEach(function (o, i) {
      var k = nk[i];
      seen[k] = 1;
      var b = before[k] || null;
      if (jrnNorm_(b) !== jrnNorm_(o)) out.push({ t: t, k: k, b: b, a: jrnPlain_(o) });
    });
    Object.keys(before).forEach(function (k) { if (!seen[k]) out.push({ t: t, k: k, b: before[k], a: null }); });
  });
  out = out.filter(function (c) { return !(c.t === '_meta' && JRN_META_SKIP_.test(String((c.a || c.b).key || ''))); });
  _jrnMoves.concat(_moveBuffer).forEach(function (r) {
    var o = {}; MOVE_FIELDS_.forEach(function (h, i) { o[h] = r[i]; });
    out.push({ t: '_stockmoves', k: jrnKey_('_stockmoves', o), b: null, a: jrnPlain_(o) });
  });
  _jrnEdit.forEach(function (c) { out.push(c); });
  Object.keys(_jrnProps || {}).forEach(function (k) {
    var b = _jrnProps[k], a = propGet_(k);
    b = (b === null || b === undefined) ? '' : String(b); a = (a === null || a === undefined) ? '' : String(a);
    if (a !== b) out.push({ t: '_props', k: k, b: b ? { v: b } : null, a: a ? { v: a } : null });
  });
  if (!out.length) return '';
  var js = JSON.stringify(out);
  // Room for pictures, e.g. a payment QR (b361: was 400,000, too small for one).
  _jrnBig = js.length > JRN_MAX_;
  return _jrnBig ? '' : js;
}
function jrnOf_(e) { try { return JSON.parse(String(e.jrn || '')) || null; } catch (x) { return null; } }

/* Put the rows back as they were before (undo) or after (redo) the change. */
function jrnApply_(J, dir) {
  if (!J || !J.length) throw new Error('This one cannot be undone here.');
  var want = dir === 'undo' ? 'b' : 'a', have = dir === 'undo' ? 'a' : 'b';
  var byT = {}, props = [], ext = [];
  J.forEach(function (c) {
    if (c.t === '_props') props.push(c);
    else if (String(c.t).charAt(0) === '@') ext.push(c);
    else if (TABLE_KEYS_[c.t]) (byT[c.t] = byT[c.t] || []).push(c);
  });
  // People, roles and each person's own settings live on the Cloudflare server itself (b361).
  if (ext.length && !JRN_EXT_) throw new Error('This one cannot be undone here.');
  ext.forEach(function (c) {
    if (jrnNorm_(JRN_EXT_.get(c.t, c.k)) !== jrnNorm_(c[have])) {
      throw new Error(dir === 'undo'
        ? 'This was changed again afterwards, so it can’t be undone on its own. Undo the newer change first.'
        : 'Something has changed since, so this can’t be redone.');
    }
  });
  props.forEach(function (c) {
    var now = propGet_(c.k);
    if (String(now === null || now === undefined ? '' : now) !== String((c[have] || {}).v || '')) {
      throw new Error(dir === 'undo'
        ? 'This was changed again afterwards, so it can’t be undone on its own. Undo the newer change first.'
        : 'Something has changed since, so this can’t be redone.');
    }
  });
  var plans = Object.keys(byT).map(function (t) {
    var rows = STORE_.has(t) ? storeRead_(t).rows.slice() : [];
    var idx = {}, ks = jrnKeys_(t, rows);
    rows.forEach(function (o, i) { idx[ks[i]] = i; });
    byT[t].forEach(function (c) {
      var i = idx[c.k];
      /* Counts on a shelf move by the amount the change moved them, so a sale
         made since does not block undoing the stock that was added. */
      if (t === '_inventory') {
        var now = i === undefined ? 0 : Math.round(Number(rows[i].qty) || 0);
        var to = now + Math.round(Number((c[want] || {}).qty) || 0) - Math.round(Number((c[have] || {}).qty) || 0);
        var bits = c.k.split('\u0002')[0].split('\u0001');
        // b595: back to the negative number it was; ↷ also as far as the extras counted there went.
        var low = Math.min(0, Math.round(Number((c[want] || {}).qty) || 0));
        if (to < low && dir === 'redo') reconMinus_(bits[0], bits[1]).forEach(function (r) { low = Math.min(low, Number(r.cur) - r.counted); });
        if (to < low) {
          throw new Error('Only ' + now + ' × ' + bookName_(bits[1]) + ' left at ' + locLabel_(bits[0]) +
            ' — not enough to ' + (dir === 'undo' ? 'undo' : 'redo') + ' this. Nothing was changed.');
        }
        c._qty = to;
        return;
      }
      var is = i === undefined ? null : rows[i];
      if (c.p && is) { is = {}; Object.keys(c[have] || {}).forEach(function (h) { is[h] = rows[i][h]; }); }   // an edited log line: only what the edit changed in it
      if (jrnNorm_(jrnNoWho_(c.t, is)) !== jrnNorm_(jrnNoWho_(c.t, c[have]))) {
        throw new Error(dir === 'undo'
          ? 'This was changed again afterwards, so it can’t be undone on its own. Undo the newer change first.'
          : 'Something has changed since, so this can’t be redone.');
      }
    });
    return { t: t, rows: rows, idx: idx, list: byT[t] };
  });
  plans.forEach(function (pl) {
    var rows = pl.rows.slice(), drop = {}, cols = dbCols_(pl.t).slice();
    pl.list.forEach(function (c) {
      var tgt = c[want], i = pl.idx[c.k];
      if (pl.t === '_inventory') {
        var bits = c.k.split('\u0002')[0].split('\u0001');
        tgt = { location: bits[0], bookId: bits[1], qty: c._qty };
      }
      // A name filled in since (b570) stays on the row it was filled in on.
      if (tgt && i !== undefined && JRN_WHO_[pl.t]) JRN_WHO_[pl.t].forEach(function (f) { if (!tgt[f] && rows[i][f]) tgt[f] = rows[i][f]; });
      if (tgt) Object.keys(tgt).forEach(function (h) { if (cols.indexOf(h) < 0) cols.push(h); });
      if (!tgt) { if (i !== undefined) drop[i] = 1; }
      else if (i !== undefined) rows[i] = c.p ? Object.assign({}, rows[i], tgt) : tgt;
      else rows.push(tgt);
    });
    rows = rows.filter(function (o, i) { return !drop[i]; });
    if (!STORE_.has(pl.t)) dbCreate_(pl.t, cols);
    dbSave_(pl.t, rows, cols);
  });
  props.forEach(function (c) { var v = (c[want] || {}).v; if (v) propSet_(c.k, v); else propDel_(c.k); });
  ext.forEach(function (c) { JRN_EXT_.put(c.t, c.k, c[want] || null); });
  markDirtyAll_();
}

/* A new change of yours means ↷ has nothing to bring back (as in Google Docs). */
function jrnRedoClear_() {
  if (!dbHas_('_activity')) return;
  var me = String(_cashBy || '');
  dbUpdate_('_activity', function (o) { return String(o.redo) === '1' && undoMine_(o); }, { redo: '' });
}
function jrnQuietText_(action, p, result) {
  var sn = null;
  try {
    if (action === 'sellBundle') sn = saleSnap_('editBundle', { bundle: String(p.keepBundleId || p.bundle || result || '') });
    else if (/^(sell|donate|uncatSale|setUsdActual|settle|deliver)$/.test(action))
      sn = saleSnap_('editSale', { saleId: String(p.saleId || p.editId || (typeof result === 'string' ? result : '') || '') });
  } catch (e) { sn = null; }
  var w = { sell: 'Recorded a sale', sellBundle: 'Recorded a multi-book sale', donate: 'Recorded a donation',
            uncatSale: 'Recorded uncategorized sales', deleteSale: 'Deleted a sale', deleteBundle: 'Deleted a multi-book sale',
            giveChange: 'Recorded change given', setUsdActual: 'Set the dollars received', settle: 'Settled a payment',
            deliver: 'Delivered a pre-order', handoverCash: 'Handed over cash', handoverAnswer: 'Answered a cash handover',
            finPlaceAdd: 'Added a Finance-only place', finPlaceEdit: 'Changed a Finance-only place', finPlaceGone: 'Removed a Finance-only place',
            expCatAdd: 'Added a kind of expense', expCatGone: 'Removed a kind of expense', expPayAdd: 'Added a way expenses are paid',
            expPayGone: 'Removed a way expenses are paid', finConvSet: 'Recorded dollars received', finConvDel: 'Deleted dollars received',
            expRulesSet: 'Changed the reimbursement settings', placeMetaSet: 'Changed Finance dates for a place',
            bookWeightSet: 'Changed book weights' }[action] || (/^(exp|fin|reimb|placeMeta|book)/.test(String(action)) ? 'Changed something in Finance' : 'A change');
  return w + (sn ? ': ' + sn.what + (sn.loc ? ' at ' + locLabel_(sn.loc) : '') : '');
}
/* An id for a hidden line, made without drawing on the id generator, so
   everything else is named exactly as before. */
function jrnId_(seed) {
  var h = 2166136261;
  seed = String(seed) + '|' + new Date().getTime() + '|' + (dbHas_('_activity') ? storeRead_('_activity').rows.length : 0);
  for (var i = 0; i < seed.length; i++) { h ^= seed.charCodeAt(i); h = (h * 16777619) >>> 0; }
  return 'Q' + ('0000000' + h.toString(16)).slice(-8) + ((h ^ seed.length) >>> 0).toString(36).slice(0, 2);
}
function jrnQuiet_(action, p, result, who, jrn) {
  activitySheet_();
  dbAddCols_('_activity', ACTIVITY_HEADERS);
  jrnRedoClear_();
  var locs = {}, regions = {};
  ['location', 'loc', 'acct', 'from', 'to', 'fromLoc', 'toLoc'].forEach(function (f) { if (p[f]) locs[String(p[f])] = 1; });
  Object.keys(locs).forEach(function (l) { var r = regionOfAnyLoc_(l); if (r) regions[r] = 1; });
  dbInsert_('_activity', { id: jrnId_(action + jrn), ts: new Date(),
    season: String(p.season || activeSeasonId_()), who: _cashBy || '', action: action,
    text: (jrnQuietText_(action, p, result) + (p.withRasika && /^(sell|sellBundle|donate)$/.test(action) ? ', cash already with Rasika' : '')).slice(0, 900), locs: Object.keys(locs).join(','), regions: Object.keys(regions).join(','),
    moves: '', undo: JSON.stringify({ type: 'jrn' }), undoneAt: '', undoneBy: '', parts: '', undoneParts: '',
    jrn: jrn, quiet: '1', redo: '', whoKey: _undoKey });
}
function jrnTs_(v) { var n = new Date(v).getTime(); return isNaN(n) ? 0 : n; }
function jrnLogLine_(e, pre) {
  dbInsert_('_activity', { id: 'A' + Utilities.getUuid().replace(/-/g, '').slice(0, 10), ts: new Date(),
    season: String(e.season || ''), who: _cashBy || '', action: 'undoActivity',
    text: (pre + String(e.text || '')).slice(0, 900), locs: String(e.locs || ''), regions: String(e.regions || ''),
    moves: '', undo: '', undoneAt: '', undoneBy: '', parts: '', undoneParts: '' });
}
/* ↶ : your most recent change that is still in place. */
function doUndoLast(p, who) {
  if (!dbHas_('_activity')) return { text: '' };
  dbAddCols_('_activity', ACTIVITY_HEADERS);
  var me = String(_cashBy || ''), best = null;
  objectsOf_('_activity').forEach(function (r) {
    if (!r || !r.id || r.undoneAt || !String(r.jrn || '') || !undoMine_(r)) return;
    if (!best || jrnTs_(r.ts) >= jrnTs_(best.ts)) best = r;
  });
  if (!best) return { text: '' };
  farQuiet_(who, function () { jrnApply_(jrnOf_(best), 'undo'); });
  _priceMemo = null; bookMemoClear_();   // b386: prices and book order read fresh after ↶/↷
  dbUpdate_('_activity', lastOnly_('_activity', { id: best.id }), { undoneAt: new Date(), undoneBy: me, redo: '1' });
  jrnLogLine_(best, 'Undid: ');
  return { text: String(best.text || '') };
}
/* ↷ : the change ↶ took back most recently, if nothing new has been done since. */
function doRedoLast(p, who) {
  if (!dbHas_('_activity')) return { text: '' };
  dbAddCols_('_activity', ACTIVITY_HEADERS);
  var me = String(_cashBy || ''), best = null;
  objectsOf_('_activity').forEach(function (r) {
    if (!r || !r.id || String(r.redo) !== '1' || !r.undoneAt || !String(r.jrn || '') || !undoMine_(r)) return;
    /* Two undone in the same millisecond: the one undone last is the older change
       (↶ goes newest first), so ↷ brings that one back first (b368). */
    var d = best ? jrnTs_(r.undoneAt) - jrnTs_(best.undoneAt) : 1;
    if (d > 0 || (d === 0 && jrnTs_(r.ts) < jrnTs_(best.ts))) best = r;
  });
  if (!best) return { text: '' };
  farQuiet_(who, function () { jrnApply_(jrnOf_(best), 'redo'); });
  _priceMemo = null; bookMemoClear_();   // b386: prices and book order read fresh after ↶/↷
  dbUpdate_('_activity', lastOnly_('_activity', { id: best.id }), { undoneAt: '', undoneBy: '', redo: '' });
  jrnLogLine_(best, 'Redid: ');
  return { text: String(best.text || '') };
}

/* The log, for one season (and, on a regional link, one region), or with no
   season the whole of it. Newest first. */
function activityList_(who, seasonId, only) {
  if (!dbHas_('_activity')) return [];
  var seasonRegions = {};
  allRegionsEverywhere_().forEach(function (r) { if (r.seasonId === seasonId) seasonRegions[r.regionId] = 1; });
  var out = [];
  objectsOf_('_activity').forEach(function (r) {
    if (!r || !r.id) return;
    if (only && !only(whoKeyMail_(r.whoKey), r.who)) return;   // b570: one person's
    if (String(r.quiet) === '1') return;          // a sale and the like: kept for ↶ only (b347)
    var regions = String(r.regions || '').split(',').filter(Boolean);
    var mine = !seasonId || String(r.season) === seasonId || regions.some(function (x) { return seasonRegions[x]; });
    if (!mine) return;
    if (who.role !== 'admin' && !regions.some(function (x) { return whoHasRegion_(who, x); })) return;
    out.push({ id: String(r.id), ts: r.ts, who: String(r.who || ''), whoId: whoKeyMail_(r.whoKey), action: String(r.action || ''), season: String(r.season || ''),
      text: hqWhText_(stockEntryText_(r)), locs: String(r.locs || '').split(',').filter(Boolean), regions: regions,
      moves: String(r.moves || '').split(',').filter(Boolean),
      facts: actFacts_(r, who), real: who.appDev && String(r.realBy || '') ? String(r.realName || r.realBy) : undefined,   // b658: App Developers only
      canUndo: (String(r.action) === 'addBook' ? !!addedBookId_(r) : !!String(r.undo || '')) && !r.undoneAt, undoneAt: r.undoneAt || '', undoneBy: String(r.undoneBy || ''),
      parts: (function () {
        var gone = String(r.undoneParts || '').split(',').filter(Boolean);
        var list = []; try { list = JSON.parse(String(r.parts || '[]')) || []; } catch (e) { list = []; }
        /* Entries written before lines were grouped by title: rebuild them from
           the movements still on record, so every transfer gets its dropdown. */
        var ids = String(r.moves || '').split(',').filter(Boolean);
        var older = !list.length || list.some(function (x) { return !x.ids; });
        if (older && ids.length >= 1 && String(r.undo || '').indexOf('"moves"') >= 0) {
          var rec = movesById_();
          var ms = ids.map(function (i) { return rec[i]; }).filter(Boolean);
          var rebuilt = ms.length ? partsJson_(ms) : '';
          if (rebuilt) {
            list = JSON.parse(rebuilt);
            // A line counts as undone once every movement in it has been undone.
            list.forEach(function (x) { if (x.ids.every(function (i) { return gone.indexOf(i) >= 0 || !rec[i]; })) gone.push(x.id); });
          }
        }
        return list.map(function (x) { return { id: String(x.id), text: partText_(x.text), ids: (x.ids || []).map(String),
                                                undone: gone.indexOf(String(x.id)) >= 0 }; });
      })(),
      // What kind of undo it is, so the app can show a stock undo straight away.
      undoType: (function () { try { return (JSON.parse(String(r.undo || '')) || {}).type || ''; } catch (e) { return ''; } })() ||
        (addedBookId_(r) ? 'book' : ''),
      // b431: the shipment it undoes, so the app can drop that shipment's pending cost too.
      undoShip: (function () { try { var u = JSON.parse(String(r.undo || '')) || {}; return u.type === 'ship' ? String(u.shipId || '') : ''; } catch (e) { return ''; } })(),
      undoBook: addedBookId_(r),
      tgt: actTarget_(r) });
  });
  return out.reverse().slice(0, 1500);
}
/* b592 (Gita, 26 Dec: "Edit should be for everythign in acitivy log"): the record an entry changed, so ✏️ Edit can open
   the screen where that record is edited. Read from what the change itself kept (its undo, then its journal); a record
   the change deleted is not offered (Delete puts it back). Nothing is written. */
var ACT_TGT_T_ = ['_sales', '_shipments', '_expenses', '_holders', '_events', '_regions', '_custombooks', '_seasons', '_cash',
  '_handovers', '_support', '_buildnotes', '_labels', '_recon', '_prices'];
function actTarget_(r) {
  var u = null; try { u = JSON.parse(String(r.undo || '')); } catch (e) { u = null; }
  if (u) {
    if (String(r.action) === 'stockEdit' && u.of) return { t: '_activity', k: String(u.of) };
    if (u.type === 'exp' && u.id && u.op !== 'delete' && u.op !== 'convSet') return { t: '_expenses', k: String(u.id) };
    if (u.type === 'cost' && u.id) return { t: '_expenses', k: String(u.id) };
    if (u.type === 'ship' && u.shipId) return { t: '_shipments', k: String(u.shipId) };
    if (u.type === 'holder' && u.holderId) return { t: '_holders', k: String(u.holderId) };
    if (u.type === 'event' && u.eventId) return { t: '_events', k: String(u.eventId) };
    if (u.type === 'regionBooks' && u.regionId) return { t: '_regions', k: String(u.regionId) };
    if (u.type === 'cash') return { t: '_cash', k: String((u.ids || [])[0] || '') };
    if (u.type === 'label' && u.key) return { t: '_labels', k: String(u.key) };
  }
  if (addedBookId_(r)) return { t: '_custombooks', k: String(addedBookId_(r)) };
  var J = jrnOf_(r) || [];
  for (var i = 0; i < ACT_TGT_T_.length; i++) {
    var t = ACT_TGT_T_[i];
    for (var j = 0; j < J.length; j++) {
      var c = J[j];
      if (c && c.t === t && c.a) return { t: t, k: String(c.k || '').split('\u0001')[0].split('\u0002')[0] };
    }
  }
  if (J.some(function (c) { return c && (/^@(person|grant|request)$/.test(String(c.t)) || (c.t === '_props' && String(c.k) === 'permPeople')); })) return { t: '@people', k: '' };
  if (J.some(function (c) { return c && c.t === '_meta' && /^bookOrder:/.test(String(c.k)); })) return { t: '@bookorder', k: '' };
  return null;
}

/* What an entry's sentence leaves out, read from what the change itself kept (b573; Gita, 24 Dec: "I need for the activity
   log to be much more intelligible"): where a batch came from, the name of what was deleted or renamed, which settings
   changed, which cash accounts. Worked out when the log is read, so older entries have it too; nothing is written. */
var ACT_FACTS_ = { deleteEvent: '_events', deleteRegion: '_regions', deleteSeason: '_seasons', deleteBook: '_custombooks', renameEvent: '_events',
  renameBook: '_custombooks', saveSeason: '_seasons', editRegion: '_regions', setPayTypes: '_regions', setRegionHidden: '_regions', cashMove: '_cash', cashMoveAll: '_cash',
  editShipment: '_shipments', deleteCost: '_costs', cashDelete: '_cash' };
var ACT_SHIP_FIELDS_ = { receiver: 'receiver', receiverPhone: 'receiver’s phone', carrier: 'carrier', phone: 'carrier’s phone', tracking: 'tracking', eta: 'expected date', note: 'note', boxes: 'boxes', toLoc: 'destination', origin: 'origin' };
var ACT_FIELDS_ = { name: 'name', currencies: 'currencies', books: 'titles', payTypes: 'payment types', bookOrder: 'order of titles', hidden: 'titles shown' };
var _actSent = null;          // shipment -> where its "in transit" line says it went from; per request
function actSentFrom_(shipId) {
  if (!_actSent) {
    _actSent = {};
    objectsOf_('_activity').forEach(function (a) {
      if (String(a.action) !== 'sendShipment') return;
      var u = null; try { u = JSON.parse(String(a.undo || '')); } catch (e) { return; }
      var m = String(a.text || '').match(/ from (.+?) → /);
      if (u && u.shipId && m) _actSent[String(u.shipId)] = m[1];
    });
  }
  var sp = shipmentById_(shipId);
  if (sp && sp.origin) return sp.origin;
  if (_actSent[shipId]) return hqWhText_('book from ' + _actSent[shipId]).slice(10);
  if (!sp || sp.fromRegion === OUTSIDE_ORIGIN) return '';
  return sp.fromRegion === HQ_REGION ? HQ_WH_NAME : (regionById_(sp.fromRegion) || {}).name || '';
}
function actFacts_(r, who) {
  try {
    var a = String(r.action || ''), f = {};
    if (a === 'receiveShipment' || a === 'returnShipment') {
      var u = JSON.parse(String(r.undo || '{}')) || {}, rec = movesById_();
      var from = u.shipId ? actSentFrom_(String(u.shipId)) : '';
      if (from) f.from = from;
      var ms = String(r.moves || '').split(',').map(function (i) { return rec[i]; });
      if (ms.length && ms.every(Boolean)) f.titles = JSON.parse(partsJson_(ms) || '[]').map(function (x) { return x.text; });
      return f.from || f.titles ? f : undefined;
    }
    if (!ACT_FACTS_[a] || !String(r.jrn || '')) return undefined;
    var J = (jrnOf_(r) || []), rows = J.filter(function (c) { return c.t === ACT_FACTS_[a]; });
    if (ACT_FACTS_[a] === '_regions' && who.role !== 'admin') rows = rows.filter(function (c) { return whoHasRegion_(who, String((c.a || c.b || {}).regionId || '')); });
    if (!rows.length && a !== 'editRegion') return undefined;
    var b0 = (rows[0] || {}).b || {}, a0 = (rows[0] || {}).a || {};
    if (a === 'cashMove' || a === 'cashMoveAll') {
      if (!a0.fromAcct || !a0.toAcct) return undefined;
      return { from: locLabel_(String(a0.fromAcct)), to: locLabel_(String(a0.toAcct)) };
    }
    if (a === 'editShipment') {
      f.fields = Object.keys(ACT_SHIP_FIELDS_).filter(function (k) { return String(b0[k] || '') !== String(a0[k] || ''); });
      f.lines = f.fields.filter(function (k) { return /^(receiver|carrier|tracking|origin|toLoc)$/.test(k); }).map(function (k) {
        var say = function (v) { return !v ? 'none' : k === 'toLoc' ? locLabel_(String(v)) : String(v); };
        return [ACT_SHIP_FIELDS_[k].charAt(0).toUpperCase() + ACT_SHIP_FIELDS_[k].slice(1), say(b0[k]) + ' → ' + say(a0[k])]; });
      f.fields = f.fields.map(function (k) { return ACT_SHIP_FIELDS_[k]; });
      var dest = String(a0.toLoc || (regionById_(a0.toRegion) || {}).whLoc || '');
      if (dest) f.batch = locLabel_(dest);
      return f.fields.length || f.batch ? f : undefined;
    }
    if (a === 'deleteCost' || a === 'cashDelete') {
      var x0 = rows.filter(function (c) { return c.b && !c.a && c.b.amt !== undefined; })[0];
      return x0 ? { was: fmtMoney_(Number(x0.b.amt) || 0, String(x0.b.cur || '')) + (x0.b.category ? ' (' + x0.b.category + ')' : '') } : undefined;
    }
    if (/^delete/.test(a)) {
      var gone = rows.filter(function (c) { return c.b && !c.a && c.b.name; });
      return gone.length ? { was: String(gone[0].b.name) } : undefined;
    }
    if (/^rename|^saveSeason/.test(a)) return b0.name && a0.name ? { was: String(b0.name), now: String(a0.name) } : undefined;
    // Settings of a place: which of them, and what came and went.
    var fields = {}, lines = [], list = function (v) { return String(v || '').split(',').filter(Boolean); };
    rows.forEach(function (c) {
      if (!c.a || !c.b) return;
      Object.keys(ACT_FIELDS_).forEach(function (k) {
        var x = String(c.b[k] || ''), y = String(c.a[k] || '');
        if (x === y) return;
        fields[ACT_FIELDS_[k]] = 1;
        if (k === 'name') { lines.push(['Name', x + ' → ' + y]); return; }
        if (k === 'bookOrder') return;
        var nm = (k === 'books' || k === 'hidden') ? bookName_ : String, X = list(x), Y = list(y);
        var plus = Y.filter(function (i) { return X.indexOf(i) < 0; }).map(nm), less = X.filter(function (i) { return Y.indexOf(i) < 0; }).map(nm);
        if (k === 'hidden') { var t = plus; plus = less; less = t; }
        var at = rows.length > 1 ? ' at ' + String(c.a.name || '') : '';
        if (plus.length) lines.push([({ hidden: 'Shown', books: 'Titles added', payTypes: 'Payment types added', currencies: 'Currencies added' })[k] + at, plus.join(', ')]);
        if (less.length) lines.push([({ hidden: 'Hidden', books: 'Titles taken off', payTypes: 'Payment types taken off', currencies: 'Currencies taken off' })[k] + at, less.join(', ')]);
      });
    });
    var pr = {}; J.forEach(function (c) { if (c.t === '_prices') pr[String((c.a || c.b || {}).bookId || '')] = 1; });
    pr = Object.keys(pr).filter(Boolean);
    if (a === 'editRegion' && pr.length) { fields.prices = 1; lines.push(['Prices', pr.map(bookName_).join(', ')]); }
    f.fields = Object.keys(fields); f.lines = lines.slice(0, 24);
    f.places = rows.map(function (c) { return String((c.a || c.b || {}).name || ''); }).filter(Boolean);
    return f.fields.length ? f : undefined;
  } catch (e) { return undefined; }     // the log reads on without it
}

/* ============================ WHO DID IT (b570) ============================
   Gita, 24 Dec 1:38 PM IST: "Ever action that is deisplayed in the app needs to be connected ot the person who did it.
   Transfer log, activity log, everything, We also need to be able to track the action back to the person."

   Each stock movement, cost, consignment hand-over and pre-order delivery now keeps the name and sign-in of whoever
   did it, on the row it writes anyway (no row more). A name is never guessed: what was done before people signed in
   (9 October 2026) has none. */
var WHO_NONE_ = /^(main app|coordinator link|seller link|reimbursement link)?$/;   // a link or the old shared app, not a person
function whoKeyMail_(k) {
  k = String(k || '');
  return k.indexOf('e:') === 0 && k.indexOf('|va:') < 0 ? k.slice(2).split('|')[0] : '';   // View as: the name shown is not the person signed in
}

/* Once: older movements, costs, batches and cash get the name their own Activity Log line holds. Only rows without a
   name are written, and one setting so it never runs again. */
var WHO_FILL_KEY = 'whoFill570';
function whoFill_() {
  if (propGet_(WHO_FILL_KEY) || !dbHas_('_activity')) return 0;
  propSet_(WHO_FILL_KEY, new Date().toISOString());
  var mv = {}, co = {}, sh = {}, ca = {}, n = 0;
  objectsOf_('_activity').forEach(function (a) {
    var nm = String(a.who || '').trim();
    if (!a.id || WHO_NONE_.test(nm) || String(a.action) === 'undoActivity') return;
    var w = { by: nm, byId: whoKeyMail_(a.whoKey) }, u = null;
    String(a.moves || '').split(',').forEach(function (i) { if (i && !mv[i]) mv[i] = w; });
    try { (JSON.parse(String(a.jrn || '[]')) || []).forEach(function (c) {
      if (c && c.t === '_stockmoves' && !c.b && c.a && !mv[String(c.a.id)]) mv[String(c.a.id)] = w; }); } catch (e) {}
    try { u = JSON.parse(String(a.undo || '')); } catch (e) {}
    if (!u) return;
    if (u.type === 'cost' && u.id && !co[u.id]) co[u.id] = w;
    if (u.type === 'ship' && u.shipId && String(a.action) === 'sendShipment') sh[u.shipId] = { sentBy: nm };
    if (u.type === 'cash') (u.ids || []).forEach(function (i) { ca[i] = { by: nm }; });
  });
  var fill = function (t, id, by, map, cols) {
    if (!dbHas_(t) || !Object.keys(map).length) return;
    dbAddCols_(t, cols);
    n += dbUpdate_(t, function (o) { return !String(o[by] || '') && !!map[String(o[id])]; }, function (o) { return map[String(o[id])]; });
  };
  fill('_stockmoves', 'id', 'by', mv, ['by', 'byId']);
  fill('_costs', 'id', 'by', co, ['by', 'byId']);
  fill('_shipments', 'shipId', 'sentBy', sh, ['sentBy']);
  fill('_cash', 'id', 'by', ca, ['by']);
  if (n) { bumpRev_(); cacheClear_(); }
  return n;
}

/* Everything one person did, newest first, within what the asker may see: their Activity Log lines, and what keeps a
   log of its own (sales, donations, cash handed over) without amounts or buyers. A person is their sign-in, whatever
   name they had then; a line with only a name counts when that name is theirs alone. Read when a name is tapped. */
function personLog_(who, seasonId, person) {
  var id = String((person && person.id) || '').toLowerCase(), nk = renameKey_(person && person.name);
  if (!id && !nk) return [];
  var acts = dbHas_('_activity') ? objectsOf_('_activity') : [], sales = objectsOf_('_sales');
  var mails = {};                                  // name, folded -> the sign-ins that used it
  var note = function (mail, name) { var k = renameKey_(name); mail = String(mail || '').toLowerCase();
    if (mail && k) (mails[k] = mails[k] || {})[mail] = 1; };
  acts.forEach(function (a) { note(whoKeyMail_(a.whoKey), a.who); });
  sales.forEach(function (s) { note(s.soldById, s.soldBy); });
  renamesAll_().forEach(function (x) { note(x.e, x.f); note(x.e, x.t); });
  if (!id && mails[nk] && Object.keys(mails[nk]).length === 1) id = Object.keys(mails[nk])[0];
  var only = function (mail, name) {
    mail = String(mail || '').toLowerCase(); var k = renameKey_(name);
    if (!id) return k === nk;
    if (mail) return mail === id;
    var m = mails[k] || {};
    return !!k && (!!m[id] ? Object.keys(m).length === 1 : (k === nk && !Object.keys(m).length));
  };
  var regOf = {}, regs = {}, may = {};
  allRegionsEverywhere_().forEach(function (r) { regs[r.regionId] = r; });
  var place = function (loc) {
    loc = String(loc || '');
    if (regOf[loc] === undefined) regOf[loc] = regionOfAnyLoc_(loc);
    var r = regOf[loc];
    if (may[r] === undefined) may[r] = (!seasonId || String((regs[r] || {}).seasonId || '') === seasonId) && (who.role === 'admin' || whoHasRegion_(who, r));
    return may[r] ? { season: String((regs[r] || {}).seasonId || ''), regions: r ? [r] : [] } : null;
  };
  var out = activityList_(who, seasonId, only);
  var add = function (key, ts, loc, name, mail, text) {
    var pl = place(loc); if (!pl) return;
    out.push({ id: key, ts: ts, who: String(name || ''), whoId: String(mail || ''), action: '', season: pl.season, text: text,
      locs: [String(loc || '')], regions: pl.regions, moves: [], canUndo: false, undoneAt: '', undoneBy: '', parts: [], own: true });
  };
  var at = function (loc) { return loc ? ' at ' + locLabel_(String(loc)) : ''; };
  var groups = {}, order = [];
  // The inventory roles look after books only: no sales, no cash.
  if (!who.inventory) sales.forEach(function (s) {
    if (!only(s.soldById, s.soldBy)) return;
    var k = String(s.bundle || s.saleId); if (!groups[k]) { groups[k] = []; order.push(k); } groups[k].push(s);
  });
  order.forEach(function (k) {
    var g = groups[k], s = g[0], by = {}, books = g.filter(function (x) { return String(x.bookId || ''); });
    books.forEach(function (x) { by[String(x.bookId)] = (by[String(x.bookId)] || 0) + (Number(x.qty) || 1); });
    var pre = books.length && books.every(function (x) { return String(x.type) === 'PREORDER' || !!String(x.dsource || ''); });
    var what = books.length ? (pre ? 'Took a pre-order: ' : String(s.p1type) === 'Gift' ? 'Gave ' : 'Sold ') + titlesText_(by)
      : String(s.type) === 'DONATION' ? 'Recorded a donation' : 'Recorded uncategorized sales';
    add('SL:' + k, s.ts, s.location, s.soldBy, s.soldById, what + at(s.location));
  });
  if (!who.inventory && dbHas_('_handovers')) objectsOf_('_handovers').forEach(function (h) {
    if (only(h.fromId, h.fromName)) add('HO:' + h.id, h.ts, h.location, h.fromName, h.fromId, 'Handed over cash' + at(h.location) + (h.toName ? ' to ' + h.toName : ''));
    else if (h.answeredAt && only('', h.answeredBy)) add('HO:' + h.id, h.answeredAt, h.location, h.answeredBy, '', 'Marked cash from ' + (h.fromName || 'a seller') + ' as ' + (String(h.status) === 'received' ? 'received' : 'not received') + at(h.location));
  });
  // A movement with no Activity Log line of its own.
  var known = {};
  acts.forEach(function (a) { String(a.moves || '').split(',').forEach(function (i) { if (i) known[i] = 1; }); });
  objectsOf_('_stockmoves').forEach(function (m) {
    if (known[String(m.id)] || !String(m.by || '') || !only(m.byId, m.by)) return;
    var loc = place(m.toLoc) ? m.toLoc : m.fromLoc;
    add('MV:' + m.id, m.ts, loc, m.by, m.byId, moveLine_({ kind: String(m.kind), from: String(m.fromLoc || ''), to: String(m.toLoc || ''), bookId: String(m.bookId), qty: Number(m.qty) || 0 }));
  });
  return out.sort(function (a, b) { return jrnTs_(b.ts) - jrnTs_(a.ts); }).slice(0, 1500);
}

/* A stock entry's headline in today's words, however long ago it was written:
   rebuilt from its movements while they are all still on record, keeping any
   note that was typed with it. Other entries read as they were written. */
var STOCK_ENTRY_ACTIONS_ = { adjustStockBulk: 1, setStockBulk: 1, transferBulk: 1, transferMulti: 1,
                             transferExternal: 1, seasonTransfer: 1, sendShipment: 1 };
/* b475 (Gita, 19 Dec 12:46 IST): "When looking at stock additions or transfers, it should say Delhi Global
   Warehouse rather than Global Level." Past entries are read with the new name (nothing rewritten). */
function hqWhText_(t) {
  return String(t || '')
    .replace(/Global Level \(Warehouse(, [^)]*)?\)/g, HQ_WH_NAME)
    .replace(/(from|to|at) Global Level(?= →| to |,|$)/g, function (m, w) {
      // Only stock lines: an expense or a price at Global Level stays "at Global Level".
      return /stock|book|transfer|shipment|batch|count/i.test(t) && !/^expense/i.test(t) ? w + ' ' + HQ_WH_NAME : m;
    });
}
function stockEntryText_(r) {
  var text = String(r.text || '');
  if (!STOCK_ENTRY_ACTIONS_[String(r.action)] || String(r.undo || '').indexOf('"moves"') < 0) return text;
  var ids = String(r.moves || '').split(',').filter(Boolean);
  if (!ids.length) return text;
  var rec = movesById_();
  var ms = ids.map(function (i) { return rec[i]; });
  if (ms.some(function (m) { return !m; })) return text;       // partly undone: as written
  var mv = movesText_(ms);
  if (!mv) return text;
  var note = text.match(/ — “[\s\S]*”$/);
  return mv + (note ? note[0] : '');
}

/* The movement record by id, in the shape the log uses — read once per request. */
var _movesById = null;
function movesById_() {
  if (_movesById) return _movesById;
  _movesById = {};
  objectsOf_('_stockmoves').forEach(function (m) {
    if (!m || !m.id) return;
    _movesById[String(m.id)] = { id: String(m.id), kind: String(m.kind), from: String(m.fromLoc || ''),
      to: String(m.toLoc || ''), bookId: String(m.bookId), qty: Number(m.qty) || 0 };
  });
  return _movesById;
}

/* Reverse a set of stock movements together: all checked first, then all done,
   so an undo never leaves half its books behind. */
function undoMoves_(ids, cascade) {
  var want = {}; ids.forEach(function (id) { want[String(id)] = 1; });
  var rows = objectsOf_('_stockmoves');
  var hit = rows.filter(function (m) { return want[String(m.id)]; });
  if (!hit.length) throw new Error('Those movements are no longer in the record — nothing to undo.');
  if (hit.some(function (m) { return String(m.note || '').indexOf(FULFIL_NOTE_) === 0 && printedBooks_()[String(m.bookId)]; })) throw new Error(FULFIL_UNDO_);   // b569
  /* b429 (Gita, 16 Dec, practice): "if something is deleted back to the level of a transfer (even if the
     book was sold), everything following that transfer should be deleted." What has since been sold or
     moved on from where these books went is taken back first, newest first, as much as is needed. */
  if (cascade && CASCADE_ON_) cascadeClear_(hit, want);
  var map = loadInvMap_();
  var need = {};
  hit.forEach(function (m) {
    var q = Math.round(Number(m.qty) || 0), kind = String(m.kind);
    if (kind === 'TRANSFER') { var k = m.toLoc + '||' + m.bookId; need[k] = (need[k] || 0) + q; }
    else if (kind === 'ADJUST') { if (q > 0) { var k2 = m.toLoc + '||' + m.bookId; need[k2] = (need[k2] || 0) + q; } }
    else throw new Error('This movement cannot be undone here.');
  });
  Object.keys(need).forEach(function (k) {
    var bits = k.split('||'), have = getQty_(map, bits[0], bits[1]);
    if (have < need[k]) throw new Error('Only ' + have + ' × ' + bookName_(bits[1]) + ' left at ' + locLabel_(bits[0]) +
      ' — not enough to undo this. Nothing was changed.');
  });
  hit.forEach(function (m) {
    var q = Math.round(Number(m.qty) || 0), b = String(m.bookId);
    if (String(m.kind) === 'TRANSFER') { addQty_(map, String(m.toLoc), b, -q); addQty_(map, String(m.fromLoc), b, q); markDirty_(m.fromLoc); }
    else addQty_(map, String(m.toLoc), b, -q);
    markDirty_(m.toLoc);
  });
  saveInvMap_(map);
  dbDelete_('_stockmoves', function (m) { return !!want[String(m.id)]; });
  markDirtyAll_();
  dropShipCosts_(hit.map(function (m) { return String(m.id); }), '');
}
var CASCADE_ON_ = true;   // b454: live too (Gita, 17 Dec)
function setCascadeOn_(v) { CASCADE_ON_ = !!v; }
var _cascadeLog = [];
var msOf_ = function (t) { var n = new Date(t).getTime(); return isNaN(n) ? 0 : n; };
function cascadeClear_(hit, want) {
  var need = {}, since = {}, plan = [];
  hit.forEach(function (m) {
    var q = Math.round(Number(m.qty) || 0), kind = String(m.kind);
    if (!(kind === 'TRANSFER' || (kind === 'ADJUST' && q > 0))) return;
    var k = m.toLoc + '||' + m.bookId; need[k] = (need[k] || 0) + q;
    since[k] = Math.min(since[k] === undefined ? Infinity : since[k], msOf_(m.ts));
  });
  Object.keys(need).forEach(function (k) {
    var bits = k.split('||'), loc = bits[0], b = bits[1];
    var short = need[k] - getQty_(loadInvMap_(), loc, b);
    if (short <= 0) return;
    var t0 = since[k];
    var later = [];
    objectsOf_('_stockmoves').forEach(function (m) {
      if (want[String(m.id)] || String(m.bookId) !== b || msOf_(m.ts) < t0) return;
      var q = Math.round(Number(m.qty) || 0);
      if (String(m.kind) === 'TRANSFER' && String(m.fromLoc) === loc && q > 0) later.push({ kind: 'move', t: msOf_(m.ts), m: m, q: q });
      if (String(m.kind) === 'ADJUST' && String(m.toLoc) === loc && q < 0) later.push({ kind: 'move', t: msOf_(m.ts), m: m, q: -q });
    });
    /* b431 (Gita: "I changed my mind about deleting a sale … remove that function. If a book has been
       sold, and that is the only book available to delete the transfer, allow that book to be deleted by
       hand"): sales are never taken back here; only later transfers are. */
    later.sort(function (a, c) { return c.t - a.t; });
    plan.push({ loc: loc, b: b, short: short, later: later });
  });
  /* Check first, change nothing: if later transfers can't cover it, the sold books must be deleted by hand. */
  plan.forEach(function (p) {
    var can = p.later.reduce(function (s, it) { return s + it.q; }, 0);
    if (can < p.short) throw new Error('Sold since: ' + (p.short - can) + ' × ' + bookName_(p.b) + ' at ' + locLabel_(p.loc)
      + '. Delete ' + (p.short - can === 1 ? 'that sale' : 'those sales') + ' by hand first. Nothing was changed.');
  });
  plan.forEach(function (p) {
    var loc = p.loc, b = p.b, short = p.short, later = p.later;
    for (var i = 0; i < later.length && short > 0; i++) {
      var it = later[i];
      {
        undoMoves_([String(it.m.id)], true);
        markMovesUndone_([String(it.m.id)]);
        _cascadeLog.push(String(it.m.kind) === 'ADJUST' ? it.q + ' × ' + bookName_(b) + ' taken off at ' + locLabel_(loc)
          : 'the transfer of ' + it.q + ' × ' + bookName_(b) + ' from ' + locLabel_(loc) + ' to ' + locLabel_(it.m.toLoc));
      }
      short -= it.q;
    }
  });
}
/* A later movement taken back by a cascade: its own Activity Log line shows as undone too. */
function markMovesUndone_(ids) {
  if (!dbHas_('_activity')) return;
  objectsOf_('_activity').forEach(function (e) {
    var ms = String(e.moves || '').split(',').filter(Boolean);
    if (!ms.some(function (i) { return ids.indexOf(i) >= 0; })) return;
    var gone = String(e.undoneParts || '').split(',').filter(Boolean);
    ids.forEach(function (i) { if (ms.indexOf(i) >= 0 && gone.indexOf(i) < 0) gone.push(i); });
    var set = { undoneParts: gone.join(',') };
    if (ms.every(function (i) { return gone.indexOf(i) >= 0; })) { set.undoneAt = new Date(); set.undoneBy = _cashBy || ''; }
    dbUpdate_('_activity', lastOnly_('_activity', { id: e.id }), set);
  });
}
/* b429 (Gita, 16 Dec): "If a transfer logs a shipping cost, and the transfer is deleted, the shipping
   cost should also be deleted." Costs tied to these movements (bookLink tx 'm:<prefix>') or to this
   shipment (bookLink ship) go with them. */
var _shipCostsGone = 0;
function dropShipCosts_(moveIds, shipId) {
  if (!dbHas_('_expenses')) return;
  var gone = objectsOf_('_expenses').filter(function (x) {
    var L = null; try { L = typeof x.bookLink === 'string' ? JSON.parse(x.bookLink || 'null') : x.bookLink; } catch (e) { L = null; }
    if (!L) return false;
    if (shipId && String(L.k) === 'ship' && String(L.sh) === String(shipId)) return true;
    if (String(L.k) !== 'tx' || !/^m:/.test(String(L.src || ''))) return false;
    var pre = String(L.src).slice(2);
    return moveIds.some(function (id) { return id.indexOf(pre + '_') === 0; });
  });
  gone.forEach(function (x) { dbDelete_('_expenses', { id: x.id }); _shipCostsGone++; });
  /* b431 (Gita: "the shipping cost needs to be deleted from the activity log and the expense report …
     everything related to that transfer should no longer exist"): its own log line shows undone too. */
  if (gone.length && dbHas_('_activity')) {
    var ids = gone.map(function (x) { return String(x.id); });
    objectsOf_('_activity').forEach(function (e) {
      if (e.undoneAt) return;
      var u = null; try { u = JSON.parse(String(e.undo || '')); } catch (x) { u = null; }
      if (u && u.type === 'exp' && ids.indexOf(String(u.id)) >= 0) dbUpdate_('_activity', lastOnly_('_activity', { id: e.id }), { undoneAt: new Date(), undoneBy: _cashBy || '' });
    });
  }
}

/* Undo one line of a multi-line entry. When the last line goes, the entry
   itself counts as undone. */
function doUndoActivityPart(p, who) {
  var id = String(p.id || ''), part = String(p.part || '');
  if (!dbHas_('_activity')) throw new Error('That entry is no longer in the log.');
  var e = null;
  objectsOf_('_activity').forEach(function (r) { if (String(r.id) === id) e = r; });
  if (!e) throw new Error('That entry is no longer in the log.');
  var mine = lastOnly_('_activity', { id: id });
  if (e.undoneAt) return 'already';
  var parts = []; try { parts = JSON.parse(String(e.parts || '[]')) || []; } catch (x) { parts = []; }
  // Older entries: their lines are rebuilt the same way the log shows them.
  if (!parts.length || parts.some(function (x) { return !x.ids; })) {
    var rec = movesById_();
    var ms = String(e.moves || '').split(',').filter(Boolean).map(function (i) { return rec[i]; }).filter(Boolean);
    var rb = ms.length ? partsJson_(ms) : '';
    if (rb) parts = JSON.parse(rb);
  }
  var line = parts.filter(function (x) { return String(x.id) === part; })[0];
  if (!line) throw new Error('That line is no longer in this entry.');
  /* Keep the lines as they are now. Undoing takes the movements off the record,
     so an older entry rebuilt from the record afterwards would lose (or, with
     one title left, fall back to its old list and show again) the line just
     undone. */
  dbAddCols_('_activity', ACTIVITY_HEADERS);
  if (parts.every(function (x) { return x.ids; })) dbUpdate_('_activity', mine, { parts: JSON.stringify(parts) });
  var gone = String(e.undoneParts || '').split(',').filter(Boolean);
  if (gone.indexOf(part) >= 0) return 'already';
  var far = farMine_(e, who);   // b683: their own transfer out; what was done with the books there since is not theirs to take back
  if (who.role !== 'admin' && !far) {
    var regs = String(e.regions || '').split(',').filter(Boolean);
    if (!regs.length || regs.some(function (r) { return !whoHasRegion_(who, r); })) {
      throw new Error('This link can only undo stock changes in its own region.');
    }
  }
  var gonePrev = gone.slice();
  _cascadeLog = []; _shipCostsGone = 0;
  farQuiet_(who, function () { undoMoves_((line.ids || [part]).filter(function (i) { return gonePrev.indexOf(i) < 0; }), !!p.cascade && !far); });
  gone.push(part);
  (line.ids || []).forEach(function (i) { if (gone.indexOf(i) < 0) gone.push(i); });
  var set = { undoneParts: gone.join(',') };
  if (parts.every(function (x) { return gone.indexOf(String(x.id)) >= 0; })) {
    set.undoneAt = new Date();
    set.undoneBy = _cashBy || '';
  }
  dbUpdate_('_activity', mine, set);
  dbInsert_('_activity', { id: 'A' + Utilities.getUuid().replace(/-/g, '').slice(0, 10), ts: new Date(),
    season: String(e.season || ''), who: _cashBy || '', action: 'undoActivity',
    text: 'Undid one line: ' + String(line.text) + cascadeWords_(), locs: String(e.locs || ''), regions: String(e.regions || ''),
    moves: '', undo: '', undoneAt: '', undoneBy: '', parts: '', undoneParts: '' });
  return 'undone';
}

function cascadeWords_() {
  var w = '';
  if (_cascadeLog.length) w += '. Also taken back: ' + _cascadeLog.join('; ');
  if (_shipCostsGone) w += '. Its shipping cost' + (_shipCostsGone > 1 ? 's were' : ' was') + ' deleted too';
  return w;
}
function doUndoActivity(p, who) {
  var id = String(p.id || '');
  if (!dbHas_('_activity')) throw new Error('That entry is no longer in the log.');
  var e = null;
  objectsOf_('_activity').forEach(function (r) { if (String(r.id) === id) e = r; });
  if (!e) throw new Error('That entry is no longer in the log.');
  if (e.undoneAt) return 'already';                          // a resend: done already
  var u = null; try { u = JSON.parse(String(e.undo || '')); } catch (x) { u = null; }
  if (!u && addedBookId_(e)) u = { type: 'book', bookId: addedBookId_(e) };
  if (!u) throw new Error('This one cannot be undone here.');
  var far = farMine_(e, who);   // b683
  if (who.role !== 'admin' && !far) {
    var regs = String(e.regions || '').split(',').filter(Boolean);
    if (!regs.length || regs.some(function (r) { return !whoHasRegion_(who, r); }) ||
        (['moves', 'ship', 'receive', 'holder', 'event', 'regionBooks', 'fulfill'].indexOf(u.type) < 0 &&
         !(u.type === 'jrn' && /^(closeCount|stockEdit)$/.test(String(e.action))))) {   // b626: a lead's ✏️ Edit reconciliation takes back their region's count
      throw new Error('This link can only undo stock changes in its own region.');
    }
  }

  var goneParts = String(e.undoneParts || '').split(',').filter(Boolean);
  _cascadeLog = []; _shipCostsGone = 0;
  if (u.type === 'moves') farQuiet_(who, function () { undoMoves_((u.ids || []).filter(function (x) { return goneParts.indexOf(String(x)) < 0; }), !!p.cascade && !far); });
  else if (u.type === 'ship') {
    var s = shipmentById_(u.shipId);
    if (!s) throw new Error('That shipment is already gone.');
    if (s.status !== 'IN_TRANSIT') throw new Error('Some of it has already arrived — undo those arrivals first.');
    doDeleteShipment({ shipId: u.shipId });
    dropShipCosts_([], u.shipId);
  }
  else if (u.type === 'receive') {
    undoMoves_(u.ids || [], !!p.cascade);
    // Back on the road: in transit again, or partly delivered if other copies had arrived.
    var sp = shipmentById_(u.shipId);
    if (sp) {
      var map = loadInvMap_(), left = 0, sentTotal = 0;
      allBooks_().forEach(function (b) { left += getQty_(map, sp.shipId, b.id); });
      Object.keys(sp.manifest || {}).forEach(function (k) { sentTotal += Number(sp.manifest[k]) || 0; });
      var status = (sentTotal && left < sentTotal) ? 'PARTIAL' : 'IN_TRANSIT';
      dbUpdate_('_shipments', { shipId: sp.shipId }, { status: status, arrivedAt: '' });
    }
  }
  else if (u.type === 'fulfill') {
    // The copy goes back on the fulfilling shelf; the pre-order is waiting again.
    var fh = saleRowById_(u.saleId);
    if (!fh) throw new Error('That pre-order is no longer in the log.');
    undoMoves_(u.ids || []);
    setSaleFields_(fh, { type: 'PREORDER', delivered: false, dsource: '', fulfilLoc: '', fulfilAt: '' });
    markDirty_(fh.o.location);
  }
  // A spreadsheet uploaded by mistake (b288): every row it made comes out again, copies back on the shelf.
  else if (u.type === 'sales') (u.ids || []).forEach(function (sid) { doDeleteSale({ saleId: sid }); });
  else if (u.type === 'cash') (u.ids || []).forEach(function (cid) { doCashDelete({ id: cid }); });
  else if (u.type === 'cost') doDeleteCost({ id: u.id });
  else if (u.type === 'book') {
    // A title added by mistake (b247): gone from the catalogue, with any copies entered for it.
    if (allBooks_().some(function (b) { return b.id === String(u.bookId); })) doDeleteBook({ bookId: u.bookId });
  }
  else if (u.type === 'change') doChangeDelete({ id: u.id });
  else if (u.type === 'merge') undoMerge_(String(u.fromRegion));
  else if (u.type === 'whmove') undoWhMove_(String(u.id));
  else if (u.type === 'jrn') jrnApply_(jrnOf_(e), 'undo');
  else if (u.type === 'label') doSaveLabel({ key: u.key, text: u.text || '' });
  else if (u.type === 'regionBooks') {
    dbUpdate_('_regions', { regionId: String(u.regionId) }, function (row) {
      var list = parseBookList_(row.books).filter(function (b) { return (u.ids || []).indexOf(b) < 0; });
      return list.length ? { books: list.join(',') } : {};
    });
    markDirtyRegions_([u.regionId]);
  }
  else if (u.type === 'holder' || u.type === 'event') {
    var loc = u.type === 'holder' ? u.holderId : u.eventId;
    var inv = loadInvMap_(), held = 0;
    allBooks_().forEach(function (b) { held += getQty_(inv, loc, b.id); });
    if (held) throw new Error(locLabel_(loc) + ' is holding ' + plural_(held, 'book') + ' — move them first.');
    if (u.type === 'event') {
      var sold = objectsOf_('_sales').some(function (x) { return String(x.location) === String(loc); });
      if (sold) throw new Error('There are sales at ' + locLabel_(loc) + ', so it cannot simply be removed.');
      doDeleteEvent({ eventId: loc });
    } else {
      var hh = objectsOf_('_holders').filter(function (x) { return String(x.holderId) === String(loc); })[0];
      if (hh) doSaveHolder({ holderId: loc, regionId: hh.regionId, name: hh.name, phone: hh.phone, note: hh.note, archived: true });
    }
  }
  else throw new Error('This one cannot be undone here.');

  // The edits made to it went with it: there is nothing left for ↶ to take back in them.
  objectsOf_('_activity').forEach(function (r) {
    if (r.undoneAt || String(r.undo || '').indexOf('"of":"' + id + '"') < 0) return;
    dbUpdate_('_activity', lastOnly_('_activity', { id: r.id }), { undoneAt: new Date(), undoneBy: _cashBy || '', redo: '' });
  });
  // Kept in the log, marked undone — and the undo is itself recorded.
  dbUpdate_('_activity', lastOnly_('_activity', { id: id }), { undoneAt: new Date(), undoneBy: _cashBy || '' });
  dbInsert_('_activity', { id: 'A' + Utilities.getUuid().replace(/-/g, '').slice(0, 10), ts: new Date(),
    season: String(e.season || ''), who: _cashBy || '', action: 'undoActivity',
    text: 'Undid: ' + String(e.text || '') + cascadeWords_(), locs: String(e.locs || ''), regions: String(e.regions || ''),
    moves: '', undo: '', undoneAt: '', undoneBy: '' });
  return 'undone';
}

/* ============================ PRE-ORDERS FULFILLED BY ANOTHER REGION ============================
   A pre-order taken in one region (say Europe Tour › Italy) can be delivered by
   another, in any season (Year-Round › Barcelona). The copy comes off the
   fulfilling region's stock — as if transferred out — and the pre-order is
   marked delivered where it was sold, where it still counts as that region's
   sale and money. The fulfilling region's sales log gets a note, never a sale. */

/* "Europe Tour › Italy › Mela — Day 2": where something is, in words, any season. */
function placePath_(loc) {
  loc = String(loc || '');
  var regs = allRegionsEverywhere_();
  var rid = regionOfAnyLoc_(loc);
  var r = regs.filter(function (x) { return x.regionId === rid; })[0];
  if (!r) return locLabel_(loc);
  var parts = [r.seasonName || '', r.name];
  if (loc !== r.whLoc) {
    var ev = objectsOf_('_events').filter(function (e) { return String(e.eventId) === loc; })[0];
    parts.push(ev ? String(ev.name) : locLabel_(loc));
  }
  return parts.filter(Boolean).join(' › ');
}

function saleRowById_(id) {
  var all = objectsOf_('_sales');
  for (var i = 0; i < all.length; i++) {
    if (String(all[i].saleId) === String(id)) return { o: all[i] };
  }
  return null;
}
function setSaleFields_(hit, fields) {
  dbAddCols_('_sales', SALES_HEADERS);
  dbUpdate_('_sales', firstOnly_({ saleId: String(hit.o.saleId) }), fields);
}
function isOpenPreorder_(o) {
  return String(o.type) === 'PREORDER' && !(o.delivered === true || String(o.delivered).toUpperCase() === 'TRUE');
}

function openPreorders_() {
  return objectsOf_('_sales').filter(isOpenPreorder_).map(function (o) {
    return { saleId: String(o.saleId), ts: o.ts, location: String(o.location), bookId: String(o.bookId),
      bookName: bookName_(String(o.bookId)), name: String(o.name || ''), phone: phoneRead_(o.phone),
      comments: String(o.comments || ''), soldBy: String(o.soldBy || ''),
      fulfilBy: String(o.fulfilBy || ''), origin: placePath_(o.location),
      originRegion: regionOfAnyLoc_(o.location) };
  }).reverse();
}

/* Ask another region to deliver a pre-order — or, with no region, withdraw the
   request (the fulfilling region declining it, or the seller changing plans). */
function doSetFulfilBy(p, who) {
  var hit = saleRowById_(p.remoteSaleId);
  if (!hit) throw new Error('That pre-order is no longer in the log.');
  if (!isOpenPreorder_(hit.o)) throw new Error('That pre-order has already been delivered.');
  var to = String(p.fulfilBy || '');
  var home = regionOfAnyLoc_(hit.o.location);
  if (to) assertMayAskRegion_(who);
  if (to) checkCanFulfill_(to, String(hit.o.bookId), hit.o.location);
  if (who.role !== 'admin') {
    var ok = whoHasRegion_(who, home) || (!to && whoHasRegion_(who, hit.o.fulfilBy));
    if (!ok) throw new Error('This link can only change its own region’s pre-orders.');
  }
  /* Declined by the region that was asked: remembered, so the region that took
     the pre-order sees it in red. A new request clears it. */
  var declined = (!to && String(hit.o.fulfilBy) && (who.role === 'admin' ? !!p.declined : whoHasRegion_(who, hit.o.fulfilBy)))
    ? String(hit.o.fulfilBy) : '';
  setSaleFields_(hit, { fulfilBy: to, fulfilDeclined: to ? '' : declined });
  markDirty_(hit.o.location);
  return to;
}

/* ---- Requests and notifications (b382, practice first) ----------------------
   Gita (8 Dec): "When something is on someone's to-do list, they get notified.
   When a request is made of someone, they get notified. People can opt into
   getting notifications forwarded to their email."

   A request for more stock goes UP the hierarchy only: an event asks its own
   region's warehouse or Global Level; a region's warehouse asks Global Level. The
   region (or HQ) that was asked marks it sent, or declines it; the place that
   asked may withdraw it. One row per request; answering changes that row only. */
var STOCKREQ_HEADERS = ['id','ts','location','toRegion','items','note','by','byId','status','answeredAt','answeredBy','answer','toPerson','toName','changedAt','changedBy','changedFrom','passedBy','passedFrom'];   // toPerson/toName (b433): the person asked; changed* (b440): Modify
function stockReqsAll_() {
  if (!dbHas_('_stockreqs')) return [];
  return objectsOf_('_stockreqs').filter(function (r) { return r && r.id; }).map(function (r) {
    var items = {}; try { items = JSON.parse(String(r.items || '{}')) || {}; } catch (e) {}
    return { id: String(r.id), ts: r.ts, location: String(r.location || ''), toRegion: String(r.toRegion || ''),
             items: items, note: String(r.note || ''), by: String(r.by || ''), byId: String(r.byId || ''),
             status: String(r.status || 'open'), answeredAt: r.answeredAt ? dateText_(r.answeredAt) : '',
             answeredBy: String(r.answeredBy || ''), answer: String(r.answer || ''),
             toPerson: String(r.toPerson || '').toLowerCase(), toName: String(r.toName || ''),
             changedAt: r.changedAt ? dateText_(r.changedAt) : '', changedBy: String(r.changedBy || ''), changedFrom: String(r.changedFrom || ''),
             passedBy: String(r.passedBy || '').toLowerCase(), passedFrom: String(r.passedFrom || '') };
  });
}
/* Where a place may ask for stock: the regions above it, nearest first. */
function stockReqTargets_(loc) {
  loc = String(loc || '');
  var out = [], rid = regionOfAnyLoc_(loc), r = rid && regionById_(rid);
  if (!r) return out;
  if (loc !== r.whLoc && rid !== HQ_REGION) out.push(rid);        // an event: its own region's warehouse
  if (rid !== HQ_REGION && regionById_(HQ_REGION)) out.push(HQ_REGION);
  return out;
}
/* Where a place sits, for choosing the people above it (b433): its region and
   season, and the levels it may ask (the server picks people from these). */
function stockReqPlace_(loc) {
  loc = placeOf_(loc);
  var rid = regionOfAnyLoc_(loc), r = rid && regionById_(rid);
  return { loc: loc, regionId: rid || '', seasonId: r ? String(r.seasonId || '') : '', isWh: !!r && loc === r.whLoc,
           targets: stockReqTargets_(loc), closed: isClosedLoc_(loc) };
}
/* The stock requests a person made (b435, Gita 17 Dec: "My requests should have three tabs.
   Active, Resolved and Withdrawn"), each as one line with its details underneath. */
function stockReqsMine_(email) {
  email = String(email || '').toLowerCase();
  if (!email) return [];
  return stockReqsAll_().filter(function (r) { return String(r.byId || '').toLowerCase() === email; }).map(function (r) {
    var n = 0, lines = Object.keys(r.items || {}).map(function (b) { n += Number(r.items[b]) || 0; return bookName_(b) + ' × ' + r.items[b]; });
    if (r.note) lines.push('Note: “' + r.note + '”');
    lines.push('For: ' + placePath_(r.location));
    var to = r.toName || (r.toRegion === HQ_REGION ? 'Global Level' : ((regionById_(r.toRegion) || {}).name || 'the region'));
    var what = n ? n + (n === 1 ? ' Book' : ' Books') : 'more books';
    if (r.changedFrom) lines.push('You first asked for: ' + r.changedFrom);
    if (r.answer) lines.push((r.status === 'withdrawn' ? 'Why: “' : 'Their answer: “') + r.answer + '”');
    var t = r.ts ? new Date(r.ts).getTime() : 0;
    return { id: r.id, at: isNaN(t) ? 0 : t, status: r.status, location: r.location, to: to, what: what, lines: lines,
             answeredBy: r.answeredBy, answeredAt: r.answeredAt ? new Date(r.answeredAt).getTime() || 0 : 0,
             changedBy: r.changedBy, changedAt: r.changedAt ? new Date(r.changedAt).getTime() || 0 : 0,
             text: 'You requested ' + what + ' from ' + to + '.' };
  }).sort(function (a, b) { return b.at - a.at; });
}
/* Every open place that can ask for stock (b433, Gita chose: at Global Level, pick
   the place, then the person): each region's warehouse, then its events, in the app's order. */
function stockReqPlaces_() {
  var out = [];
  allRegionsEverywhere_().forEach(function (r) {
    if (!r || r.regionId === HQ_REGION || !r.whLoc) return;
    if (!isClosedLoc_(r.whLoc) && stockReqTargets_(r.whLoc).length) out.push({ loc: r.whLoc, name: placePath_(r.whLoc) });
    objectsOf_('_events').forEach(function (e) {
      if (!e || String(e.regionId) !== r.regionId || e.closedAt) return;
      var loc = String(e.eventId);
      if (!isClosedLoc_(loc) && stockReqTargets_(loc).length) out.push({ loc: loc, name: placePath_(loc) });
    });
  });
  return out;
}
/* May this person answer requests made of this region (or of them by name, b433)? */
function stockReqAnswerer_(who, toRegion, toPerson) {
  if (who.role === 'admin') return true;
  if (toPerson) return !!_meEmail && String(_meEmail).toLowerCase() === toPerson;
  return toRegion !== HQ_REGION && who.role === 'coordinator' && whoHasRegion_(who, toRegion);
}
function doStockRequest(p, who) {
  var id = String(p.id || '').replace(/[^A-Za-z0-9_\-]/g, '').slice(0, 40);
  if (!id) throw new Error('That request has no name; try again.');
  if (!dbHas_('_stockreqs')) dbCreate_('_stockreqs', STOCKREQ_HEADERS);
  if (objectsOf_('_stockreqs').some(function (r) { return String(r.id) === id; })) return id;   // a resend
  var loc = placeOf_(p.location);
  if (!whoCovers_(who, loc)) throw new Error('You can ask for stock only for your own places.');
  if (isClosedLoc_(loc)) throw new Error(locLabel_(loc) + ' is closed.');
  var to = String(p.toRegion || '');
  if (stockReqTargets_(loc).indexOf(to) < 0) throw new Error('Stock can only be requested from a place above this one.');
  // The person asked (b433), already checked by the server against the people above this place.
  var toPerson = String(p.toPerson || '').toLowerCase().slice(0, 200), toName = toPerson ? String(p.toName || '').slice(0, 80) : '';
  var items = {}, n = 0;
  Object.keys(p.items || {}).forEach(function (b) {
    var q = Math.floor(Number(p.items[b]) || 0);
    if (q > 0 && q < 100000 && bookById_(b)) { items[b] = q; n += q; }
  });
  var note = String(p.note || '').trim().slice(0, 500);
  if (!n && !note) throw new Error('Type how many of each book you need, or a note saying what you need.');
  dbAddCols_('_stockreqs', STOCKREQ_HEADERS);
  dbInsert_('_stockreqs', { id: id, ts: new Date(), location: loc, toRegion: to, items: JSON.stringify(items), note: note,
    by: String(p.by || _cashBy || '').slice(0, 60), byId: _meEmail, status: 'open', answeredAt: '', answeredBy: '', answer: '',
    toPerson: toPerson, toName: toName });
  markDirty_(loc);
  return id;
}
/* Sent, declined (by the region asked) or withdrawn (by the place that asked). */
function doStockRequestSet(p, who) {
  var r = stockReqsAll_().filter(function (x) { return x.id === String(p.id || ''); })[0];
  if (!r) throw new Error('That request is no longer listed.');
  var st = String(p.status || '');
  if (st === 'changed') return stockReqChange_(r, p, who);
  /* b468 (Gita, 18 Dec 22:06 IST): "There needs to be a delegate button on all items within requests that have a
     'Delegate' tab." The one asked hands it to someone else in the app (checked by the server against the app's
     people); who delegated it is kept, so it shows in their Delegated tab. One row updated. */
  if (st === 'delegated') {
    if (!stockReqAnswerer_(who, r.toRegion, r.toPerson)) throw new Error('Only the one asked can delegate this request.');
    if (r.status !== 'open') throw new Error('Only a request still waiting can be delegated.');
    var to = String(p.toPerson || '').toLowerCase();
    if (!to || to === r.toPerson) throw new Error('Choose someone else to delegate it to.');
    dbAddCols_('_stockreqs', STOCKREQ_HEADERS);
    var me = String(_meEmail || '').toLowerCase(), pb = r.passedBy ? r.passedBy.split(',') : [];
    if (me && pb.indexOf(me) < 0) pb.push(me);
    dbUpdate_('_stockreqs', firstOnly_({ id: r.id }), { toPerson: to, toName: String(p.toName || '').slice(0, 80), passedBy: pb.join(',').slice(0, 500),
      passedFrom: String(p.by || _cashBy || '').slice(0, 60) });
    markDirty_(r.location);
    return r.id;
  }
  if (['sent', 'declined', 'withdrawn', 'open'].indexOf(st) < 0) throw new Error('That answer is not known.');
  var ok = st === 'withdrawn' ? (whoCovers_(who, r.location) || who.role === 'admin')
         : st === 'open' ? (whoCovers_(who, r.location) || stockReqAnswerer_(who, r.toRegion, r.toPerson))
         : stockReqAnswerer_(who, r.toRegion, r.toPerson);
  if (!ok) throw new Error(st === 'withdrawn' ? 'Only the place that asked can withdraw it.'
    : 'Only ' + (r.toName || (r.toRegion === HQ_REGION ? 'Global Level' : ((regionById_(r.toRegion) || {}).name || 'the region asked'))) + ' can answer it.');
  if (r.status === st) return r.id;
  dbUpdate_('_stockreqs', firstOnly_({ id: r.id }), st === 'open'
    ? { status: 'open', answeredAt: '', answeredBy: '', answer: '' }
    : { status: st, answeredAt: new Date(), answeredBy: String(p.by || _cashBy || '').slice(0, 60), answer: String(p.answer || '').trim().slice(0, 300) });
  markDirty_(r.location);
  return r.id;
}
/* Modify (b440, Gita chose "Change it and send it back"): the one asked changes the books
   and numbers; it stays open, and the person who asked is told what changed. One row updated. */
function stockReqChange_(r, p, who) {
  if (!stockReqAnswerer_(who, r.toRegion, r.toPerson)) throw new Error('Only the one asked can change this request.');
  if (r.status !== 'open') throw new Error('Only a request still waiting can be changed.');
  var items = {}, n = 0;
  Object.keys(p.items || {}).forEach(function (b) {
    var q = Math.floor(Number(p.items[b]) || 0);
    if (q > 0 && q < 100000 && bookById_(b)) { items[b] = q; n += q; }
  });
  if (!n) throw new Error('Leave at least one book, or use Deny.');
  if (JSON.stringify(items) === JSON.stringify(r.items)) return r.id;
  dbAddCols_('_stockreqs', STOCKREQ_HEADERS);
  dbUpdate_('_stockreqs', firstOnly_({ id: r.id }), { items: JSON.stringify(items), changedAt: new Date(),
    changedBy: String(p.by || _cashBy || '').slice(0, 60), changedFrom: r.changedFrom || stockReqText_({ items: r.items }),
    answer: String(p.answer || '').trim().slice(0, 300) });
  markDirty_(r.location);
  return r.id;
}
function stockReqText_(r) {
  var parts = Object.keys(r.items || {}).map(function (b) { return bookName_(b) + ' ×' + r.items[b]; });
  return parts.join(', ') + (r.note ? (parts.length ? ' — ' : '') + '“' + r.note + '”' : '');
}

/* ---- Installments and payment reminders (b455, practice first) -------------
   Gita (17 Dec): "Need to have an installment option. (Pay off over the course of several
   payments. Have automatic reminders to the person to pay via email.) This can activate under
   'partial payment' or 'payment pending'. It should have 'Installment' - Duration, Payment Amount
   Per Installment." And: "a way to collect email and to have automatic reminders sent to the
   person when their payment is due … a field … listing the local contact's information (if
   they're paying cash). Or there should be a way to send a QR code for payment."
   One row per sale (or multi-book sale): the dates each payment is due, the amount of each, the
   buyer's email, the local contact for cash, and a token for the payment page (pay.html), which
   shows what is owed and the payment QR codes without signing in. Each reminder sent is one
   small server setting (instSent:<id>), so nothing here is rewritten. */
var INST_HEADERS = ['id','location','token','email','contact','contactPhone','amt','cur','dates','total','by','at','stopped','contactId','passedBy'];
function instPlansAll_() {
  if (!dbHas_('_instplans')) return [];
  return objectsOf_('_instplans').filter(function (r) { return r && r.id; }).map(function (r) {
    var d = []; try { d = JSON.parse(String(r.dates || '[]')) || []; } catch (e) {}
    return { id: String(r.id), location: String(r.location || ''), token: String(r.token || ''), email: String(r.email || ''),
      contact: String(r.contact || ''), contactId: String(r.contactId || '').toLowerCase(), contactPhone: String(r.contactPhone || ''), amt: Number(r.amt) || 0, cur: String(r.cur || ''),
      dates: d.map(String), total: Number(r.total) || 0, by: String(r.by || ''), stopped: truthyCell_(r.stopped), passedBy: String(r.passedBy || '').toLowerCase() };
  });
}
/* The rows of the sale a plan is for: one sale, or every book of a multi-book sale. */
function instRows_(id) {
  id = String(id || '');
  return objectsOf_('_sales').filter(function (x) { return String(x.saleId) === id || (String(x.bundle || '') === id); });
}
/* What is still owed on it, in the plan's currency (0 once it is paid). */
function instOwed_(rows, cur) {
  var owed = 0;
  rows.forEach(function (x) {
    if (pendingFlag_(x)) eachLeg_(x, function (l) { if (String(l.cur) === cur) owed += Number(l.amt) || 0; });
    else if (dueAmt_(x) > 0 && String(x.duecur || '') === cur) owed += dueAmt_(x);
  });
  return Math.round(owed * 100) / 100;
}
function doInstSet(p) {
  var id = String(p.id || '').slice(0, 60);
  var rows = instRows_(id);
  if (!rows.length) throw new Error('That sale is no longer in the log.');
  var loc = String(rows[0].location || '');
  if (String(p.location || '') !== loc) throw new Error('That sale is at another place.');
  var old = instPlansAll_().filter(function (x) { return x.id === id; })[0];
  if (p.stopped) {
    if (old) dbUpdate_('_instplans', firstOnly_({ id: id }), { stopped: true });
    return id;
  }
  var email = String(p.email || '').trim().slice(0, 200);
  if (email && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) throw new Error('That email address does not look right.');
  var cur = String(p.cur || '').slice(0, 8);
  var dates = (Array.isArray(p.dates) ? p.dates : []).slice(0, 60).map(function (d) { return String(d || '').slice(0, 10); })
    .filter(function (d) { return /^\d{4}-\d{2}-\d{2}$/.test(d); }).sort();
  var amt = Math.max(0, Math.round((Number(p.amt) || 0) * 100) / 100);
  if (dates.length > 1 && !(amt > 0)) throw new Error('Type the amount of each installment.');
  /* b460 (Gita 17 Dec): installments need the buyer's name and number, and a contact in the app
     (checked against the app's people by the server) who is reminded to ask them for each payment. */
  if (dates.length > 1) {
    if (!String(rows[0].name || '').trim() || !String(rows[0].phone || '').trim()) throw new Error('For installments, type the buyer\u2019s name and phone number.');
    if (!String(p.contactId || '').trim()) throw new Error('Choose the local contact from the app\u2019s people.');
  }
  var vals = { id: id, location: loc, email: email, contactId: String(p.contactId || '').toLowerCase().slice(0, 200), contact: String(p.contact || '').trim().slice(0, 80),
    contactPhone: String(p.contactPhone || '').trim().slice(0, 40), amt: amt, cur: cur, dates: JSON.stringify(dates),
    total: Math.max(0, Math.round((Number(p.total) || instOwed_(rows, cur)) * 100) / 100), by: String(_cashBy || '').slice(0, 60), stopped: false };
  if (!dbHas_('_instplans')) dbCreate_('_instplans', INST_HEADERS);
  dbAddCols_('_instplans', INST_HEADERS);
  if (old) {
    var set = {};
    Object.keys(vals).forEach(function (k) { if (k !== 'id' && String(vals[k]) !== String(k === 'dates' ? JSON.stringify(old.dates) : old[k])) set[k] = vals[k]; });
    if (Object.keys(set).length) dbUpdate_('_instplans', firstOnly_({ id: id }), set);   // only what changed
  } else {
    vals.token = Utilities.getUuid().replace(/-/g, '').slice(0, 20);
    vals.at = new Date();
    dbInsert_('_instplans', vals);
  }
  return id;
}
/* ---- Sell to shipment (b633, practice first) -------------------------------
   Gita, 27 Dec 2026, 3:46 PM IST: "We make a sale, and from that sale, we need to ship the book. We need to mark if the
   buyer paid for shipping or if we are paying for shipping ... shipping information like we do when we transfer ... Or if
   it's a devotee, the devotee's information ... the Book in Transit feature should show the book at the warehouse itself
   ... confirm the buyer has received the book." And for an order paid later: Order in (Pending Payment), Courier assigned
   (Pending Delivery), Delivered (Delivery Complete), Invoice sent (Payment Incoming), Invoice paid (Sale Complete).

   _saleships: one row a shipped sale, named by the sale (or the whole multi-book sale), changed in place. The sale has
   already taken its books off the shelf, so nothing here touches stock or money. Where it was sold, what it holds, the
   buyer and whether it is paid are always read from the sale itself. Each step keeps when, and who did it. */
var SALESHIP_ON_ = false;
function setSaleShipOn_(v) { SALESHIP_ON_ = !!v; }
var SALESHIP_HEADERS = ['id','payer','mode','carrier','phone','tracking','trackingUrl','eta','address','note','at','by','byId',
                        'sentAt','sentBy','sentById','delAt','delBy','delById','invAt','invBy','invById',
                        'confId','confName','confById'];   // b642: the devotee in charge of delivery confirmation, and who chose them
var SALESHIP_TEXT_ = { carrier: 120, phone: 60, tracking: 120, trackingUrl: 500, eta: 10, address: 400, note: 500, confName: 120 };
var SALE_SHIP_KEY_ = { sell: 'saleId', editSale: 'saleId', sellBundle: 'keepBundleId', editBundle: 'bundle' };
var _saleShipDid = '';   // what the current request changed, for the Activity Log
function saleShipRow_(id) {
  if (!id || !dbHas_('_saleships')) return null;
  return objectsOf_('_saleships').filter(function (r) { return String(r.id) === String(id); })[0] || null;
}
function saleShipsAll_() {
  if (!dbHas_('_saleships')) return [];
  var rows = objectsOf_('_saleships').filter(function (r) { return r && r.id; });
  if (!rows.length) return [];
  var want = {}, by = {};
  rows.forEach(function (r) { want[String(r.id)] = 1; });
  objectsOf_('_sales').forEach(function (x) { var k = String(x.bundle || '') || String(x.saleId); if (want[k]) (by[k] = by[k] || []).push(x); });
  return rows.filter(function (r) { return by[String(r.id)]; }).map(function (r) {
    var sale = by[String(r.id)], items = {}, s0 = sale[0], o = { id: String(r.id), location: String(s0.location || ''), ts: dateText_(s0.ts || ''),
      name: String(s0.name || ''), buyerPhone: String(s0.phone || ''), multi: !!String(s0.bundle || '') };
    sale.forEach(function (x) { if (x.bookId) items[String(x.bookId)] = (items[String(x.bookId)] || 0) + (Number(x.qty) || 1); });
    o.items = items;
    o.paid = !sale.some(function (x) { return pendingFlag_(x) || dueAmt_(x) > 0; });
    SALESHIP_HEADERS.forEach(function (h) { if (h !== 'id') o[h] = /At$|^at$/.test(h) ? (r[h] ? dateText_(r[h]) : '') : String(r[h] || ''); });
    return o;
  });
}
/* For the roles that look after the books only: nothing about the payment. */
function saleShipNoMoney_(r) {
  var o = Object.assign({}, r); ['paid', 'invAt', 'invBy', 'invById', 'payer'].forEach(function (k) { delete o[k]; });
  return o;
}
function saleShipOpenAt_(locs) {
  if (!SALESHIP_ON_ || !dbHas_('_saleships')) return false;
  var here = {}; locs.forEach(function (l) { here[String(l)] = 1; });
  return saleShipsAll_().some(function (r) { return here[r.location] && !r.delAt; });
}
function saleShipDrop_(id) {
  if (!saleShipRow_(id) || instRows_(id).length) return;
  dbDelete_('_saleships', { id: String(id) });
}
/* Sent with a sale or its edit. ship: the shipping, or null for none any more. */
function saleShipWith_(action, p, who) {
  var id = String(p[SALE_SHIP_KEY_[action]] || '');
  if (action === 'editSale') { var one = saleRowById_(id); if (one && String(one.o.bundle || '')) id = String(one.o.bundle); }
  saleShipPut_(id, p.ship, who);
}
function doSaleShipSet(p, who) {
  var id = String(p.id || ''), rows = instRows_(id);
  if (!rows.length) throw new Error('That sale is no longer in the log.');
  /* b642: the devotee in charge of delivery confirmation may say the buyer has it, wherever the sale was made. Only that. */
  var mine = saleShipConfOnly_(p);
  if (!mine && rows.some(function (r) { return !whoCovers_(who, String(r.location)); })) throw new Error('That sale belongs to another location.');
  saleShipPut_(id, p.ship, who);
  return id;
}
/* b642: "the buyer has it", sent by the devotee in charge of delivery confirmation of that sale, and nothing else. */
function saleShipConfOnly_(p) {
  if (!SALESHIP_ON_ || !p || !p.ship) return false;
  var cf = saleShipRow_(String(p.id || '')), me = String(_meEmail || '').toLowerCase(), ks = Object.keys(p.ship);
  return !!cf && !!me && String(cf.confId || '').toLowerCase() === me && ks.length === 1 && ks[0] === 'delivered' && p.ship.delivered === true;
}
/* Only what v names changes; one row, and only its changed cells, is written. */
function saleShipPut_(id, v, who) {
  if (!SALESHIP_ON_) throw new Error('Shipping a sale to its buyer is not switched on here yet.');
  var old = saleShipRow_(id), rows = instRows_(id);
  if (!rows.length) return;
  var books = !!(who && who.inventory);
  if (v === null) {
    if (books) throw new Error('The inventory roles cannot take the shipping off a sale.');
    if (old) { dbDelete_('_saleships', { id: String(id) }); _saleShipDid = 'No longer shipped to the buyer'; markDirty_(String(rows[0].location)); }
    return;
  }
  v = v || {};
  if (!rows.some(function (x) { return x.bookId; })) throw new Error('There is no book on this sale to ship.');
  if (rows.some(function (x) { return String(x.type) === 'PREORDER' && !isDelivered_(x); }))
    throw new Error('A pre-order is shipped once its book is here: press Deliver on it first, then Ship to Buyer.');
  if (books && (v.invoiced !== undefined || !old)) throw new Error('The inventory roles look after the books only.');
  var now = new Date(), me = String(_cashBy || '').slice(0, 60), myId = String(_meEmail || '').toLowerCase().slice(0, 200);
  var had = old || {}, set = {}, did = [];
  var put = function (k, val) { if (String(had[k] === undefined || had[k] === null ? '' : had[k]) !== String(val)) set[k] = val; };
  var val = function (k) { return String(set[k] !== undefined ? set[k] : (had[k] === undefined || had[k] === null ? '' : had[k])); };
  var stamp = function (k, on) { set[k + 'At'] = on ? now : ''; set[k + 'By'] = on ? me : ''; set[k + 'ById'] = on ? myId : ''; };
  if (v.payer !== undefined && !books) put('payer', v.payer === 'us' || v.payer === 'buyer' || v.payer === 'none' ? v.payer : '');   // b644: none = no shipping cost
  if (v.mode !== undefined) put('mode', v.mode === 'shipping' || v.mode === 'devotee' ? v.mode : '');
  Object.keys(SALESHIP_TEXT_).forEach(function (k) { if (v[k] !== undefined) put(k, String(v[k] === null ? '' : v[k]).trim().slice(0, SALESHIP_TEXT_[k])); });
  // b642: someone in the app (their address) or a name typed in; whoever chose them is kept, for their Delegated list.
  if (v.confId !== undefined) { var cid = String(v.confId || '').trim().toLowerCase().slice(0, 200); if (cid && !/^[^@\s]+@[^@\s]+$/.test(cid)) cid = ''; put('confId', cid); }
  if (set.confId !== undefined || set.confName !== undefined) set.confById = (val('confId') || val('confName')) ? myId : '';
  if (!val('payer')) throw new Error('Choose who pays for the shipping.');
  if (val('trackingUrl') && !/^https?:\/\//i.test(val('trackingUrl'))) set.trackingUrl = 'https://' + val('trackingUrl');
  if (val('eta') && !/^\d{4}-\d{2}-\d{2}$/.test(val('eta'))) throw new Error('That arrival date does not look right.');
  if (v.mode === 'devotee' && !val('carrier')) throw new Error('Enter the name of the devotee taking it to the buyer.');
  var sent = val('mode') === 'shipping' || (val('mode') === 'devotee' && !!val('carrier'));
  var wasSent = !!had.sentAt, del = v.delivered === undefined ? !!had.delAt : !!v.delivered, inv = v.invoiced === undefined ? !!had.invAt : !!v.invoiced;
  if (v.delivered && !sent) throw new Error('Say who takes it to the buyer first.');
  if (!sent) del = false;
  if (v.invoiced && !del) throw new Error('The invoice is sent once the buyer has received the books.');
  if (!del) inv = false;
  if (Object.keys(set).length) did.push(old ? 'Changed the shipping to the buyer' : 'To be shipped to the buyer');
  if (sent !== wasSent) { stamp('sent', sent); did = [sent ? 'Courier assigned (' + (val('carrier') || val('tracking') || 'shipping company') + (val('carrier') && val('tracking') ? ', tracking ' + val('tracking') : '') + ')' : 'Courier taken off']; }
  if (del !== !!had.delAt) { stamp('del', del); did.push(del ? 'Buyer received the books' : 'Marked as not received yet'); }
  if (inv !== !!had.invAt) { stamp('inv', inv); did.push(inv ? 'Invoice sent' : 'Marked the invoice as not sent'); }
  if (!Object.keys(set).length && old) return;
  if (!dbHas_('_saleships')) dbCreate_('_saleships', SALESHIP_HEADERS);
  else if (set.confId !== undefined || set.confName !== undefined) dbAddCols_('_saleships', SALESHIP_HEADERS);   // b642: older tables
  if (old) dbUpdate_('_saleships', firstOnly_({ id: String(id) }), set);
  else dbInsert_('_saleships', Object.assign({ id: String(id), at: now, by: me, byId: myId }, set));
  _saleShipDid = did.join(', ').replace(/, ([A-Z])/g, function (m, c) { return ', ' + c.toLowerCase(); });
}
/* b468 (Gita, 18 Dec 22:06 IST): "a delegate button on all items within requests". The contact watching a
   payment plan hands it to someone else in the app; who delegated it is kept. One row updated. */
function doInstDelegate(p, who) {
  var pl = instPlansAll_().filter(function (x) { return x.id === String(p.id || ''); })[0];
  if (!pl || pl.stopped) throw new Error('That payment plan is no longer running.');
  var me = String(_meEmail || '').toLowerCase();
  if (!(who && who.role === 'admin') && pl.contactId !== me) throw new Error('Only ' + (pl.contact || 'its contact') + ' can delegate this payment plan.');
  var to = String(p.contactId || '').toLowerCase();
  if (!to || to === pl.contactId) throw new Error('Choose someone else to delegate it to.');
  dbAddCols_('_instplans', INST_HEADERS);
  var pb = pl.passedBy ? pl.passedBy.split(',') : [];
  if (me && pb.indexOf(me) < 0) pb.push(me);
  dbUpdate_('_instplans', firstOnly_({ id: pl.id }), { contactId: to, contact: String(p.contact || '').slice(0, 80), passedBy: pb.join(',').slice(0, 500) });
  markDirty_(pl.location);
  return pl.id;
}
/* b505 (Gita, 20 Dec 2:02 PM IST): "For tasks I create by doing an operation in the app, I should be able to
   delegate that task to someone else ... I sent 5 books to Vishal, I should be able to give that to someone
   else for monitoring." and "allow me to choose. Maybe it's active for both of us." The sender's "You sent
   stock to …" item can be delegated to anyone who uses the app; the one who delegates chooses whether it
   stays in their Active too. Kept in one cell of the batch's own row (one row written). Practice first. */
function shipMonitor_(x) {
  var m = x && x.monitor && typeof x.monitor === 'object' ? x.monitor : null;
  if (!m) try { m = JSON.parse(String((x && x.monitor) || '')); } catch (e) { m = null; }
  if (!m || !Array.isArray(m.ids)) return null;
  return { ids: m.ids.map(function (e) { return String(e || '').toLowerCase(); }).filter(Boolean),
           names: (m.names && typeof m.names === 'object') ? m.names : {},
           passed: (Array.isArray(m.passed) ? m.passed : []).map(function (e) { return String(e || '').toLowerCase(); }).filter(Boolean),
           notes: Array.isArray(m.notes) ? m.notes.slice(-10) : [] };
}
function doShipDelegate(p, who) {
  var x = shipmentById_(String(p.shipId || p.id || ''));
  if (!x) throw new Error('That batch is no longer in the app.');
  if (x.status === 'ARRIVED') throw new Error('Those books have already been received.');
  var me = String(_meEmail || '').toLowerCase();
  var m = shipMonitor_(x) || { ids: [String(x.sentById || '').toLowerCase()].filter(Boolean), names: {}, passed: [], notes: [] };
  if (!m.names[String(x.sentById || '').toLowerCase()] && x.sentBy) m.names[String(x.sentById).toLowerCase()] = String(x.sentBy);
  if (!(who && who.role === 'admin') && m.ids.indexOf(me) < 0) throw new Error('Only someone watching this batch can delegate it.');
  var to = String(p.toPerson || '').toLowerCase();
  if (!to || !/^[^@\s]+@[^@\s]+$/.test(to)) throw new Error('Choose someone who uses the app.');
  if (m.ids.indexOf(to) >= 0) throw new Error('They are already watching this batch.');
  var keep = p.keep === true || p.keep === 'true';
  if (!keep) m.ids = m.ids.filter(function (e) { return e !== me; });
  m.ids.push(to);
  m.names[to] = String(p.toName || '').slice(0, 80);
  if (me && !m.names[me]) m.names[me] = String(_cashBy || '').slice(0, 80);
  if (!keep && me && m.passed.indexOf(me) < 0) m.passed.push(me);
  if (keep) m.passed = m.passed.filter(function (e) { return e !== me; });
  m.notes.push({ by: String(_cashBy || '').slice(0, 60), to: m.names[to], toId: to, note: String(p.note || '').trim().slice(0, 300), at: Date.now(), keep: keep });
  dbAddCols_('_shipments', ['monitor']);
  dbUpdate_('_shipments', firstOnly_({ shipId: x.shipId }), { monitor: JSON.stringify(m) });
  return x.shipId;
}
/* Which payment is due on a day: the latest date passed, and what should be left after it. */
function instStep_(pl, owed, today) {
  var n = pl.dates.length, k = 0;
  pl.dates.forEach(function (d, i) { if (d <= today) k = i + 1; });
  if (!k || !(owed > 0)) return null;
  var left = n === 1 ? 0 : Math.max(0, Math.round((pl.total - k * pl.amt) * 100) / 100);
  if (owed <= left + 0.005) return null;                       // paid up to this one
  return { k: k, n: n, due: Math.round((owed - left) * 100) / 100, date: pl.dates[k - 1] };
}
function instWhat_(rows) {
  var b = rows.filter(function (x) { return x.bookId; }).map(function (x) { return bookName_(String(x.bookId)); });
  return b.length > 2 ? b.length + ' books' : b.join(' and ') || 'your books';
}
/* b460 (Gita 17 Dec): "The buyer doesn't get reminders, the local contact gets reminders to ask the
   person to make payments. It happens through the app." On the contact's To Do from the day a
   payment is due until it is paid: who, how much, their number. Read only. */
function instNotices_(email, today) {
  email = String(email || '').toLowerCase();
  var out = [];
  if (!email) return out;
  instPlansAll_().forEach(function (pl) {
    if (pl.stopped || pl.contactId !== email || pl.dates.length < 2) return;
    var rows = instRows_(pl.id); if (!rows.length) return;
    var owed = instOwed_(rows, pl.cur), step = instStep_(pl, owed, today);
    var nm = String(rows[0].name || '').trim() || 'The buyer', ph = String(rows[0].phone || '').trim(), loc = String(rows[0].location || '');
    var money = function (a) { return r2Text_(a) + ' ' + pl.cur; };
    /* b468 (Gita, 18 Dec 21:59 IST): the plan is in the contact's Requests, "You have been requested to monitor a
       payment plan for BUYER", while anything is still owed. */
    if (owed > 0) out.push({ key: 'instmon:' + pl.id, group: 'req', kind: 'instmon', loc: loc, place: placePath_(loc), at: new Date(pl.dates[0] + 'T12:00:00').getTime(),
      id: pl.id, phone: ph, lines: ['For: ' + instWhat_(rows), 'Payments: ' + pl.dates.length + ', still owed: ' + money(owed)].concat(ph ? ['Their phone: ' + ph] : []),
      text: 'You have been requested to monitor a payment plan for ' + nm });
    /* b468: "The day before a payment is due, a notification should fire to remind the devotee to check in about
       payments." On the To Do the day before (its own key, so it is a new notification). */
    var tmr = new Date(new Date(String(today) + 'T12:00:00Z').getTime() + 864e5).toISOString().slice(0, 10);
    var ti = pl.dates.indexOf(tmr), pre = ti >= 0 ? instStep_(pl, owed, tmr) : null;
    if (pre && pre.k === ti + 1) out.push({ key: 'instpre:' + pl.id + ':' + pre.k, group: 'todo', kind: 'inst', loc: loc, place: placePath_(loc), at: new Date(tmr + 'T00:00:00').getTime(),
      id: pl.id, phone: ph, lines: ['Payment ' + pre.k + ' of ' + pre.n + ', due tomorrow (' + tmr + '): ' + money(pre.due)].concat(ph ? ['Their phone: ' + ph] : []),
      text: 'Tomorrow: check in with ' + nm + ' about payment ' + pre.k + ' of ' + pre.n + ' (' + money(pre.due) + ')' });
    if (!step) return;
    var lines = ['Payment ' + step.k + ' of ' + step.n + ', due ' + step.date + ': ' + money(step.due)];
    if (ph) lines.push('Their phone: ' + ph);
    lines.push('For: ' + instWhat_(rows), 'Still owed in all: ' + money(owed));
    if (step.k < step.n) lines.push('Next payment: ' + pl.dates[step.k]);
    out.push({ key: 'inst:' + pl.id + ':' + step.k, group: 'todo', kind: 'inst', loc: loc, place: placePath_(loc), at: new Date(step.date + 'T12:00:00').getTime(),
      id: pl.id, phone: ph, lines: lines, text: 'Remind ' + nm + ' to pay installment ' + step.k + ' of ' + step.n + ': ' + money(step.due) });
  });
  return out;
}
/* b466 (Gita, 18 Dec: "I'm not getting a message when someone signs up for a payment plan. Nor an email."):
   what the message about a new plan says. b467 (Gita, 18 Dec 17:52 IST): in her own wording, so it also
   carries what is already paid, the period, the next date and the place (for the link). Read only. */
function instMailInfo_(pl, rows, today) {
  var loc = String(rows[0].location || ''), owed = instOwed_(rows, pl.cur), n = pl.dates.length;
  var t0 = new Date(pl.dates[0] + 'T12:00:00').getTime(), t1 = new Date(pl.dates[n - 1] + 'T12:00:00').getTime();
  var days = n > 1 ? Math.round((t1 - t0) / 864e5 / (n - 1) * n) : 0;
  var next = pl.dates.filter(function (d) { return d > String(today || ''); })[0] || pl.dates[n - 1];
  return { id: pl.id, loc: loc, contactId: pl.contactId, contact: pl.contact, by: pl.by, buyer: String(rows[0].name || '').trim() || 'A buyer',
    phone: String(rows[0].phone || '').trim(), place: placePath_(loc), what: instWhat_(rows), amt: pl.amt, cur: pl.cur,
    dates: pl.dates, n: n, days: days, owed: owed, total: pl.total, paid: instPaid_(rows, pl.cur), next: next,
    rid: instRegionOf_(loc), sid: (regionById_(instRegionOf_(loc)) || {}).seasonId || '' };
}
/* b469 (Gita, 18 Dec: "When I clicked the link to go to the transaction it did not take me to it"): the region of
   the sale's place, whatever the season, a sub-warehouse's too, so the link can open the right season and region. */
function instRegionOf_(loc) {
  loc = String(loc || '');
  var r = allRegionsEverywhere_().filter(function (x) { return x.whLoc === loc; })[0];
  if (r) return r.regionId;
  var e = eventById_(loc); if (e) return String(e.regionId || '');
  var h = holderById_(loc); if (h) return h.regionId;
  return '';
}
/* b468 (Gita, 18 Dec 21:59 IST: "The email for installments is not showing the proper amount received"): what is
   really in hand, in the plan's currency: the payments on every book of the sale that is not marked unpaid (a sale
   marked pending holds what is owed, not what was paid). Gifts are not money received. */
function instPaid_(rows, cur) {
  var paid = 0;
  rows.forEach(function (x) {
    if (pendingFlag_(x)) return;
    eachLeg_(x, function (l) { if (String(l.cur) === cur && String(l.type) !== 'Gift') paid += Number(l.amt) || 0; });
  });
  return Math.round(paid * 100) / 100;
}
function instNewInfo_(id, today) {
  var pl = instPlansAll_().filter(function (x) { return x.id === String(id || ''); })[0];
  if (!pl || pl.stopped || pl.dates.length < 2) return null;
  var rows = instRows_(pl.id); if (!rows.length) return null;
  return instMailInfo_(pl, rows, today || Utilities.formatDate(new Date(), 'Asia/Kolkata', 'yyyy-MM-dd'));
}
/* b468 (Gita, 18 Dec 21:59 IST: "Can you send me test emails for the follow up emails?"): the newest payment plan,
   as its sign-up email and the reminder for its next payment would show it. Read only. */
function instLatest_(today) {
  var all = instPlansAll_().filter(function (pl) { return !pl.stopped && pl.dates.length > 1; });
  for (var i = all.length - 1; i >= 0; i--) {
    var pl = all[i], rows = instRows_(pl.id); if (!rows.length) continue;
    var info = instMailInfo_(pl, rows, today), k = pl.dates.indexOf(info.next) + 1;
    var step = instStep_(pl, instOwed_(rows, pl.cur), info.next);
    info.k = step ? step.k : Math.max(1, k); info.due = step ? step.due : pl.amt;
    return info;
  }
  return null;
}
/* b467 (Gita): "Reminders are emailed 24 hours before each due date." Every payment due on `day` (the day
   after today) that is not paid yet: which one of how many, and what it is. Read only; the server keeps
   which reminders went out. */
function instDueOn_(day) {
  day = String(day || '');
  var out = [];
  instPlansAll_().forEach(function (pl) {
    if (pl.stopped || pl.dates.length < 2 || !pl.contactId) return;
    var i = pl.dates.indexOf(day); if (i < 0) return;
    var rows = instRows_(pl.id); if (!rows.length) return;
    var step = instStep_(pl, instOwed_(rows, pl.cur), day);
    if (!step || step.k !== i + 1) return;                     // already paid up to this one
    var info = instMailInfo_(pl, rows, day);
    info.k = step.k; info.due = step.due; info.next = day;
    out.push(info);
  });
  return out;
}
/* The public payment page (pay.html?t=…): what is owed and the QR codes to pay with. Nothing else. */
function payInfo_(token, today) {
  token = String(token || '');
  var pl = token && instPlansAll_().filter(function (x) { return x.token === token; })[0];
  if (!pl) return null;
  var rows = instRows_(pl.id); if (!rows.length) return null;
  var loc = String(rows[0].location || ''), rid = regionOfAnyLoc_(loc), owed = instOwed_(rows, pl.cur);
  var step = instStep_(pl, owed, today);
  var qr = objectsOf_('_qr').filter(function (q) { return q && q.src && (String(q.scope) === rid || String(q.scope) === SEASON); })
    .sort(function (a, b) { return (Number(a.sort) || 0) - (Number(b.sort) || 0); })
    // b579: a region's code also put on the whole season shows once.
    .filter(function (q, i, all) { return all.every(function (x, j) { return j >= i || x.src !== q.src || x.scope === q.scope; }); })
    .map(function (q) { return { label: String(q.label || ''), caption: String(q.caption || ''), src: String(q.src || '') }; });
  return { name: String(rows[0].name || ''), what: instWhat_(rows), place: placePath_(loc), owed: owed, cur: pl.cur,
    due: step ? step.due : 0, k: step ? step.k : 0, n: pl.dates.length, dates: pl.dates, amt: pl.amt,
    contact: pl.contact, contactPhone: pl.contactPhone, qr: qr };
}

/* ---- Support requests (b455, practice first) ------------------------------
   Gita (17 Dec): "There needs to be a 'Create support request' from any feature in the app. There
   should be categories and people assigned to those categories. App-related requests go to Gita
   Govinda. If I have an issue with a shipment, it is assigned to the sender of the shipment.
   Financial questions to Rasika. If the app doesn't know, the person can choose the person who
   they'd like to field the request."
   One row per request. The person it goes to is checked by the server (core.js) against the
   people in the app; answering changes that one row. */
var SUPPORT_HEADERS = ['id','ts','cat','catName','toPerson','toName','text','where','loc','shipId','by','byId','status','answeredAt','answeredBy','answer','passedFrom','byPhone','byEmail','subject','passedBy','solution'];
/* b460 (Gita 17 Dec): "This is a different functionality than a request. This is a call for help,
   and I need to be able to communicate with the person about it." Each message is one small row of
   its own (_supmsg), so a conversation never rewrites the request; either side can mark it solved. */
var SUPMSG_HEADERS = ['id','supId','ts','by','byId','text'];
function supportMsgs_() {
  var by = {};
  if (!dbHas_('_supmsg')) return by;
  objectsOf_('_supmsg').forEach(function (m) {
    if (!m || !m.supId) return;
    var t = m.ts ? new Date(m.ts).getTime() : 0;
    (by[String(m.supId)] = by[String(m.supId)] || []).push({ id: String(m.id), at: isNaN(t) ? 0 : t, by: String(m.by || ''),
      byId: String(m.byId || '').toLowerCase(), text: String(m.text || '') });
  });
  Object.keys(by).forEach(function (k) { by[k].sort(function (a, b) { return a.at - b.at; }); });
  return by;
}
/* b587 (live Build Note #4, Gita 25 Dec: "Is there a way for us to see when someone in help has read our message?"):
   when one side opens the conversation, the moment is kept, one small row per person per call for help (_supseen),
   written only when there is something new from the other side. The other side sees "Seen" under their message. */
var SUPSEEN_HEADERS = ['id','supId','byId','at'];
function supportSeen_() {
  var by = {};
  if (!dbHas_('_supseen')) return by;
  objectsOf_('_supseen').forEach(function (x) {
    if (!x || !x.supId) return;
    var t = x.at ? new Date(x.at).getTime() : 0;
    (by[String(x.supId)] = by[String(x.supId)] || {})[String(x.byId || '').toLowerCase()] = isNaN(t) ? 0 : t;
  });
  return by;
}
/* ============================ IN-HOUSE PAYMENT ACCOUNTS (b588) ============================
   Live Build Note #10 (Gita, 25 Dec, practice first): some GPay accounts are in-house (Kubera, Ganesha, Lakshmi Devi in
   Delhi), some are not (Anshu, Nishtha). An app user's payment type is linked to their account. Once the payments are
   reconciled, the person reconciling asks them to transfer the money to an in-house account they choose; they send a
   screenshot and press Transferred; we mark it Received. A payment type of someone without the app falls to the Regional
   Lead, who sees that the money is transferred.
   payAcct (one meta value): { 'type name in lower case': { inhouse: 1 } | { owner: email, ownerName } }.
   _paytx: one row a request, changed in place as it goes asked → sent → received. */
function payAcct_() {
  try { var o = JSON.parse(String(getMeta_('payAcct', '') || '{}')); return o && typeof o === 'object' ? o : {}; } catch (e) { return {}; }
}
function doSetPayAcct(p, who) {
  who = who || { role: 'admin' };
  if (!(who.role === 'admin' || who.role === 'coordinator')) throw new Error('Only leads can say whose payment accounts are whose.');
  var type = String(p.type || '').replace(/\s+/g, ' ').trim().slice(0, 40), k = type.toLowerCase();
  if (!type) throw new Error('Choose a payment type.');
  var map = payAcct_(), before = JSON.stringify(map[k] || null);
  if (p.inhouse) map[k] = p.qr ? { inhouse: 1, qr: String(p.qr).slice(0, 40) } : { inhouse: 1 };   // b621: the QR to pay into it
  else if (p.owner) map[k] = { owner: String(p.owner).toLowerCase().slice(0, 200), ownerName: String(p.ownerName || '').slice(0, 80) };
  else if (p.outside) map[k] = { outside: 1 };
  else delete map[k];
  if (JSON.stringify(map[k] || null) === before) return type;           // nothing changed: nothing written
  setMeta_('payAcct', JSON.stringify(map));
  return type;
}
/* ============================ RECONCILIATION REVIEW (b612) ============================
   Gita, 26 Dec 2026 6:22 PM IST: "The inventory people need to be able to enter their numbers as they are. The cash
   people need to be able to enter their numbers as they are. And be able to enter the transfer data as well. Then one
   brain needs to look at it all and pass it through." Asked how, she chose "Everything waits for Pass": nothing moves,
   not even the books, until the person in charge of reconciling presses Pass.
   _rchold: one row a submission. acts = the changes the submitter made, in order, kept (not done); sum = what the review
   screen shows. status held → passed | back (sent back to recount) | done (a later submission replaced it). */
var RCHOLD_HEADERS = ['id','ts','location','regionId','by','byId','ownerId','ownerName','status','acts','sum','answeredBy','answeredAt','note'];
function rcHoldAll_() {
  if (!dbHas_('_rchold')) return [];
  var t = function (v) { return v ? new Date(v).toISOString() : ''; };
  return objectsOf_('_rchold').filter(function (r) { return r && r.id; }).map(function (r) {
    var j = function (v, d) { try { return JSON.parse(String(v || '')) || d; } catch (e) { return d; } };
    return { id: String(r.id), at: t(r.ts), location: String(r.location || ''), regionId: String(r.regionId || ''), by: String(r.by || ''),
      byId: String(r.byId || '').toLowerCase(), ownerId: String(r.ownerId || '').toLowerCase(), ownerName: String(r.ownerName || ''),
      status: String(r.status || 'held'), acts: j(r.acts, []), sum: j(r.sum, {}), answeredBy: String(r.answeredBy || ''), answeredAt: t(r.answeredAt),
      note: String(r.note || '') };
  });
}
function rcHoldNoMoney_(r) {   // the books only, for those who never see the money
  var sum = Object.assign({}, r.sum || {}); delete sum.money; delete sum.ship;
  return Object.assign({}, r, { sum: sum, acts: (r.acts || []).filter(function (a) { return a && a.action !== 'reconPay' && a.action !== 'expSave'; }) });
}
function rcHoldMayPass_(who, loc) {
  if (!who) return false;
  var o = reconOwnerOf_(loc);
  if (o) return who.role === 'admin' || !!(_meEmail && o.email === String(_meEmail).toLowerCase());
  return !who.inventory && mayLeadRecon_(who, loc);   // nobody in charge: the leads of that place
}
function doRcHold(p, who) {
  var id = String(p.id || '').replace(/[^A-Za-z0-9_\-]/g, '').slice(0, 40), loc = String(p.location || '');
  if (!id) throw new Error('That reconciliation has no name; try again.');
  if (!reconPlaceOk_(loc)) throw new Error('Reconciling is for an event or a region.');
  if (!(who.role === 'admin' || whoCovers_(who, loc))) throw new Error('This link does not cover ' + locLabel_(loc) + '.');
  var all = rcHoldAll_();
  if (all.some(function (r) { return r.id === id; })) return id;    // a resend
  var acts = Array.isArray(p.acts) ? p.acts : [];
  if (!acts.length) throw new Error('Nothing was counted to send for review.');
  var o = reconOwnerOf_(loc);
  if (!dbHas_('_rchold')) dbCreate_('_rchold', RCHOLD_HEADERS);
  // An earlier one sent back (or still waiting) at this place is replaced by this one.
  // b615: one waiting per part (books, cash, digital); 'all' (or none given) is every part at once.
  var part = String((p.sum && p.sum.part) || 'all'), same = function (r) { var q = String((r.sum && r.sum.part) || 'all'); return part === 'all' || q === 'all' || q === part; };
  all.forEach(function (r) { if (r.location === loc && same(r) && (r.status === 'held' || r.status === 'back'))
    dbUpdate_('_rchold', firstOnly_({ id: r.id }), { status: 'done', answeredAt: new Date() }); });
  dbInsert_('_rchold', { id: id, ts: new Date(), location: loc, regionId: regionOfLoc_(loc), by: String(_cashBy || '').slice(0, 60),
    byId: String(_meEmail || '').toLowerCase(), ownerId: o ? o.email : '', ownerName: o ? String(o.name || '') : '', status: 'held',
    acts: JSON.stringify(acts).slice(0, 200000), sum: JSON.stringify(p.sum || {}).slice(0, 20000), answeredBy: '', answeredAt: '', note: '' });
  markDirtyRegions_([regionOfLoc_(loc)]);
  return id;
}
function doRcHoldSet(p, who) {
  var r = rcHoldAll_().filter(function (x) { return x.id === String(p.id || ''); })[0];
  if (!r) throw new Error('That reconciliation is no longer waiting.');
  var st = String(p.status || '');
  if (['passed', 'back', 'done'].indexOf(st) < 0) throw new Error('Pass it or send it back.');
  if (r.status === st) return r.location;                       // a resend
  var mine = _meEmail && r.byId === String(_meEmail).toLowerCase();
  if (st === 'done' ? !(mine || rcHoldMayPass_(who, r.location)) : !rcHoldMayPass_(who, r.location))
    throw new Error('Only the person in charge of reconciling ' + locLabel_(r.location) + ' can pass it or send it back.');
  if (st !== 'done' && r.status !== 'held') throw new Error('That reconciliation was already ' + (r.status === 'passed' ? 'passed.' : 'sent back.'));
  dbUpdate_('_rchold', firstOnly_({ id: r.id }), { status: st, answeredBy: String(_cashBy || '').slice(0, 60), answeredAt: new Date(),
    note: String(p.note || '').slice(0, 1000) });
  markDirtyRegions_([regionOfLoc_(r.location)]);
  return r.location;
}
/* b627 (Gita, 27 Dec 2026 11:50 AM IST: "We need a save option for reconcilation from a lead/admin screen ... Save and exit
   option."): what someone who does the whole reconciliation has typed so far, kept as one setting for each person and place
   and picked up again on any of their devices. Nothing is counted, moved or submitted by it, and only that person gets it back. It is
   gone once they submit, or start over. */
var RC_DRAFT_PREFIX = 'rcdraft:';
function rcDraftKey_(loc) { return RC_DRAFT_PREFIX + String(loc || '') + ':' + String(_meEmail || '').toLowerCase(); }
function doRcDraft(p, who) {
  var loc = String(p.location || '');
  if (!_meEmail) throw new Error('Sign in to save this reconciliation and come back to it.');
  if (!reconPlaceOk_(loc)) throw new Error('Reconciling is for an event or a region.');
  if (!(who.role === 'admin' || whoCovers_(who, loc))) throw new Error('This link does not cover ' + locLabel_(loc) + '.');
  if (p.clear) { propDel_(rcDraftKey_(loc)); return loc; }
  var s = JSON.stringify({ location: loc, at: new Date().toISOString(), draft: p.draft || {} });
  if (s.length > 60000) throw new Error('This reconciliation is too long to save part-way. Submit it instead.');
  propSet_(rcDraftKey_(loc), s);
  return loc;
}
/* Submitted: the saved one is finished with (not when passing what someone else sent in). */
function rcDraftDone_(p) {
  if (!_meEmail || p.rcHold) return;
  var k = rcDraftKey_(p.location); if (propGet_(k)) propDel_(k);
}
function rcDraftsIn_(json) {
  if (!_meEmail) return json;
  var all = propAll_(), end = ':' + String(_meEmail).toLowerCase(), out = [];
  Object.keys(all).forEach(function (k) { if (k.indexOf(RC_DRAFT_PREFIX) === 0 && k.slice(-end.length) === end) out.push(String(all[k])); });
  return out.length ? json.replace(/\}\s*$/, function () { return ',"rcDrafts":[' + out.join(',') + ']}'; }) : json;
}
var PAYTX_HEADERS = ['id','ts','location','regionId','fromType','cur','amt','toType','ownerId','ownerName','askedBy','askedById','status','shot','sentAt','sentBy','recvAt','recvBy'];
function payTxAll_() {
  if (!dbHas_('_paytx')) return [];
  var t = function (v) { var n = v ? new Date(v).getTime() : 0; return isNaN(n) ? 0 : n; };
  return objectsOf_('_paytx').filter(function (r) { return r && r.id; }).map(function (r) {
    return { id: String(r.id), at: t(r.ts), location: String(r.location || ''), regionId: String(r.regionId || ''), fromType: String(r.fromType || ''),
      cur: String(r.cur || ''), amt: Number(r.amt) || 0, toType: String(r.toType || ''), ownerId: String(r.ownerId || '').toLowerCase(),
      ownerName: String(r.ownerName || ''), askedBy: String(r.askedBy || ''), askedById: String(r.askedById || '').toLowerCase(),
      status: String(r.status || 'asked'), shot: String(r.shot || ''), sentAt: t(r.sentAt), sentBy: String(r.sentBy || ''),
      recvAt: t(r.recvAt), recvBy: String(r.recvBy || '') };
  });
}
function payTxMayAsk_(who, loc) {
  if (!who || who.role === 'admin') return true;
  var owner = reconOwnerOf_(loc);
  if (owner && _meEmail && owner.email === String(_meEmail).toLowerCase()) return true;
  return who.role === 'coordinator' && whoCovers_(who, loc);
}
function doPayTxAsk(p, who) {
  var id = String(p.id || '').replace(/[^A-Za-z0-9_\-]/g, '').slice(0, 40);
  if (!id) throw new Error('That request has no name; try again.');
  if (payTxAll_().some(function (r) { return r.id === id; })) return id;    // a resend
  var loc = placeOf_(p.location);
  if (!payTxMayAsk_(who, loc)) throw new Error('Only the person reconciling here, or a lead, can ask for this.');
  var from = String(p.fromType || '').trim(), to = String(p.toType || '').trim(), cur = String(p.cur || '').trim();
  var amt = Math.round((Number(p.amt) || 0) * 100) / 100;
  var acct = payAcct_(), fa = acct[from.toLowerCase()] || {}, ta = acct[to.toLowerCase()] || {};
  if (!from || fa.inhouse) throw new Error('Choose a payment account that is not in-house.');
  /* b621 (Gita, 27 Dec 9:10 AM IST: "when it auto-triggers, there needs to be a way to mark as 'already transferred'"): practice.
     Marked done at once, by whoever may ask; no in-house account needs naming. */
  var done = !!p.done;
  if (!done && (!to || !ta.inhouse)) throw new Error('Choose the in-house account to send it to.');
  if (amt <= 0) throw new Error('Enter an amount greater than zero.');
  if (!dbHas_('_paytx')) dbCreate_('_paytx', PAYTX_HEADERS);
  dbInsert_('_paytx', { id: id, ts: new Date(), location: loc, regionId: regionOfLoc_(loc), fromType: from, cur: cur, amt: amt, toType: to,
    ownerId: fa.owner || '', ownerName: fa.ownerName || '', askedBy: String(_cashBy || '').slice(0, 60), askedById: String(_meEmail || '').toLowerCase(),
    status: done ? 'received' : 'asked', shot: '', sentAt: done ? new Date() : '', sentBy: done ? String(_cashBy || '').slice(0, 60) : '',
    recvAt: done ? new Date() : '', recvBy: done ? String(_cashBy || '').slice(0, 60) : '' });
  markDirty_(loc);
  return id;
}
function payTxGet_(id) { return payTxAll_().filter(function (r) { return r.id === String(id || ''); })[0]; }
function doPayTxSent(p, who) {
  var r = payTxGet_(p.id); if (!r) throw new Error('That request is no longer listed.');
  var me = String(_meEmail || '').toLowerCase();
  var ok = (who && who.role === 'admin') || (r.ownerId ? me === r.ownerId : (who && who.role === 'coordinator' && whoHasRegion_(who, r.regionId)));
  if (!ok) throw new Error(r.ownerId ? 'Only ' + (r.ownerName || 'the account holder') + ' can mark this transferred.' : 'Only the Regional Lead can mark this transferred.');
  if (r.status === 'received') return r.id;
  var shot = String(p.shot || '').replace(/[^A-Za-z0-9_ ]/g, '').trim().slice(0, 200);
  if (!shot) throw new Error('Add a screenshot of the transfer first.');
  dbUpdate_('_paytx', firstOnly_({ id: r.id }), { status: 'sent', shot: shot, sentAt: new Date(), sentBy: String(_cashBy || '').slice(0, 60) });
  markDirty_(r.location);
  return r.id;
}
function doPayTxRecv(p, who) {
  var r = payTxGet_(p.id); if (!r) throw new Error('That request is no longer listed.');
  var me = String(_meEmail || '').toLowerCase();
  if (!((who && who.role === 'admin') || me === r.askedById || payTxMayAsk_(who, r.location))) throw new Error('Only the person who asked, or a lead, can mark this received.');
  if (r.status !== 'sent') throw new Error('It has not been marked transferred yet.');
  dbUpdate_('_paytx', firstOnly_({ id: r.id }), { status: 'received', recvAt: new Date(), recvBy: String(_cashBy || '').slice(0, 60) });
  markDirty_(r.location);
  return r.id;
}

/* ============================ EXHIBITION COPIES (b587) ============================
   Live Build Note #2 (Gita, 25 Dec): "We need a function to track the exhibition books. When books get deployed to
   Srila Gurudeva to exhibit, they need to be marked as 'Being Exibited'. I'd like to be able to sell directly from this
   functionality. Three buttons 'sell' - takes to sale protocol, 'gift' marks as a gift sale, 'return' - returns it to
   stock for sale. When it's recorded as a sale before returning to the stock, it should be put in the notes as 'sold
   (or) gifted as exhibition copy'."
   One row a copy. The copy stays in the place's stock (it is still theirs) but is not free to sell from the shelf.
   Sell and Gift are an ordinary sale naming the row (exhibitId); the row then carries the sale's id, so deleting the
   sale puts the copy back to Being Exhibited. Return closes the row. */
var EXHIBIT_HEADERS = ['id','ts','location','bookId','by','byId','status','saleId','closedAt','closedBy'];
function exhibitRows_() { return dbHas_('_exhibit') ? objectsOf_('_exhibit').filter(function (r) { return r && r.id; }) : []; }
function exhibitsOpen_() {
  var t = function (v) { var n = v ? new Date(v).getTime() : 0; return isNaN(n) ? 0 : n; };
  return exhibitRows_().filter(function (r) { return String(r.status || 'out') !== 'returned'; }).map(function (r) {
    return { id: String(r.id), at: t(r.ts), location: String(r.location || ''), bookId: String(r.bookId || ''), by: String(r.by || ''),
      status: String(r.status || 'out'), saleId: String(r.saleId || '') };
  });
}
function exhibitOutHere_(loc, bookId) {
  var sold = {}; objectsOf_('_sales').forEach(function (x) { if (x && x.saleId) sold[String(x.saleId)] = 1; });
  return exhibitRows_().filter(function (r) { return String(r.location) === loc && String(r.bookId) === bookId && String(r.status || 'out') !== 'returned'
    && !(r.saleId && sold[String(r.saleId)]); });
}
function doExhibitAdd(p, who) {
  var loc = placeOf_(p.location), bookId = String(p.bookId || ''), book = bookById_(bookId);
  if (!book) throw new Error('Unknown book.');
  var n = Math.max(1, Math.min(50, Math.round(Number(p.qty) || 1)));
  var ids = String(p.ids || '').split(',').map(function (x) { return x.replace(/[^A-Za-z0-9_\-]/g, '').slice(0, 40); }).filter(Boolean);
  if (ids.length && exhibitRows_().some(function (r) { return String(r.id) === ids[0]; })) return ids[0];   // a resend
  var free = getQty_(loadInvMap_(), loc, bookId) - exhibitOutHere_(loc, bookId).length;
  if (n > free) throw new Error(locLabel_(loc) + ' has ' + Math.max(0, free) + ' ' + book.name + ' that ' + (free === 1 ? 'is' : 'are') + ' not already being exhibited.');
  if (!dbHas_('_exhibit')) dbCreate_('_exhibit', EXHIBIT_HEADERS);
  var rows = [], now = new Date();
  for (var i = 0; i < n; i++) rows.push({ id: ids[i] || ('ex' + Utilities.getUuid().replace(/-/g, '').slice(0, 12)), ts: now, location: loc, bookId: bookId,
    by: String(_cashBy || p.by || '').slice(0, 60), byId: String(_meEmail || '').toLowerCase(), status: 'out', saleId: '', closedAt: '', closedBy: '' });
  dbInsert_('_exhibit', rows);
  markDirty_(loc);
  return rows[0].id;
}
function doExhibitReturn(p) {
  var r = exhibitRows_().filter(function (x) { return String(x.id) === String(p.id || ''); })[0];
  if (!r) throw new Error('That exhibition copy is no longer listed.');
  if (String(r.status) === 'returned') return r.id;
  placeOf_(r.location);
  dbUpdate_('_exhibit', firstOnly_({ id: String(r.id) }), { status: 'returned', closedAt: new Date(), closedBy: String(_cashBy || '').slice(0, 60) });
  markDirty_(String(r.location));
  return r.id;
}
/* Part of a sale (doSell): the copy it names, at the same place and title, still out. Returns the sale's id to use. */
function exhibitSold_(p, loc, bookId, isPreorder) {
  if (!p.exhibitId || isPreorder) return '';
  var r = exhibitOutHere_(loc, bookId).filter(function (x) { return String(x.id) === String(p.exhibitId); })[0];
  if (!r) throw new Error('That exhibition copy is no longer being exhibited.');
  var sid = String(p.saleId || '') || ('S' + Utilities.getUuid().replace(/-/g, '').slice(0, 10));
  p.saleId = sid;
  var gift = (p.legs || []).length && (p.legs || []).every(function (l) { return l && l.type === 'Gift'; });
  dbUpdate_('_exhibit', firstOnly_({ id: String(r.id) }), { status: gift ? 'gifted' : 'sold', saleId: sid });
  return sid;
}
function doSupportSeen(p) {
  var r = supportAll_().filter(function (x) { return x.id === String(p.id || ''); })[0];
  if (!r) return '';
  var me = String(_meEmail || '').toLowerCase();
  if (me !== r.byId && me !== r.toPerson) return '';
  var had = (supportSeen_()[r.id] || {})[me] || 0;
  var chat = supportChat_(r, me), newest = 0;
  chat.forEach(function (m) { if (!m.mine && m.at > newest) newest = m.at; });
  if (!newest || newest <= had) return r.id;                       // nothing new from them: nothing written
  var id = (r.id + ':' + me).slice(0, 240), now = new Date();
  if (!dbHas_('_supseen')) dbCreate_('_supseen', SUPSEEN_HEADERS);
  if (had) dbUpdate_('_supseen', firstOnly_({ id: id }), { at: now });
  else dbInsert_('_supseen', { id: id, supId: r.id, byId: me, at: now });
  return r.id;
}
function supportAll_() {
  if (!dbHas_('_support')) return [];
  var t = function (v) { var n = v ? new Date(v).getTime() : 0; return isNaN(n) ? 0 : n; };
  var msgs = supportMsgs_();
  return objectsOf_('_support').filter(function (r) { return r && r.id; }).map(function (r) {
    return { id: String(r.id), at: t(r.ts), cat: String(r.cat || ''), catName: String(r.catName || ''),
      toPerson: String(r.toPerson || '').toLowerCase(), toName: String(r.toName || ''), text: String(r.text || ''),
      where: String(r.where || ''), loc: String(r.loc || ''), shipId: String(r.shipId || ''),
      by: String(r.by || ''), byId: String(r.byId || '').toLowerCase(), status: String(r.status || 'open'),
      answeredAt: t(r.answeredAt), answeredBy: String(r.answeredBy || ''), answer: String(r.answer || ''), passedFrom: String(r.passedFrom || ''),
      byPhone: String(r.byPhone || ''), byEmail: String(r.byEmail || ''), subject: String(r.subject || ''), msgs: msgs[String(r.id)] || [],
      passedBy: String(r.passedBy || '').toLowerCase().split(',').filter(Boolean),
      solution: String(r.solution || ''), upg: String(r.cat || '') === 'upg' };
  });
}
function supportLines_(r) {
  var lines = [];
  if (r.catName) lines.push('About: ' + r.catName);
  if (r.where) lines.push('Asked from: ' + r.where);
  if (r.loc && locLabel_(r.loc)) lines.push('Place: ' + placePath_(r.loc));
  if (r.passedFrom) lines.push('Delegated by ' + r.passedFrom);
  return lines;
}
/* The conversation as each side sees it: the first message, then every reply, oldest first. */
function supportChat_(r, me) {
  // b483: an App Improvement opens with its three answers, each under its question.
  var first = r.upg ? 'What isn\u2019t working or could be improved?\n' + r.subject + '\n\nThe issue in detail:\n' + r.text + '\n\nProposed solution:\n' + r.solution : r.text;
  var out = [{ by: r.by || 'They', at: r.at, text: first, mine: r.byId === me }];
  r.msgs.forEach(function (m) { out.push({ by: m.by || 'Someone', at: m.at, text: m.text, mine: m.byId === me }); });
  if (r.answer && (r.status === 'done' || r.status === 'declined')) out.push({ by: r.answeredBy || r.toName, at: r.answeredAt, text: r.answer, mine: r.toPerson === me });
  // b587: when the other side last read it, on my own messages they have seen.
  var other = me === r.byId ? r.toPerson : r.byId, seen = other ? ((supportSeen_()[r.id] || {})[other] || 0) : 0;
  if (seen) out.forEach(function (m) { if (m.mine && m.at && m.at <= seen) m.seenAt = seen; });
  return out;
}
function doSupportRequest(p) {
  var id = String(p.id || '').replace(/[^A-Za-z0-9_\-]/g, '').slice(0, 40);
  if (!id) throw new Error('That request has no name; try again.');
  if (!_meEmail) throw new Error('Sign in to ask for help.');
  if (!dbHas_('_support')) dbCreate_('_support', SUPPORT_HEADERS);
  if (supportAll_().some(function (r) { return r.id === id; })) return id;    // a resend
  var to = String(p.toPerson || '').toLowerCase().slice(0, 200);
  if (!to) throw new Error('Choose who should help.');
  var text = String(p.text || '').trim().slice(0, 2000);
  if (!text) throw new Error(String(p.cat || '') === 'upg' ? 'Please describe the issue.' : 'Say what you need help with.');
  /* b462 (Gita 18 Dec): "There should be subjects in the calls for help", so two calls can be told apart. */
  var upg = String(p.cat || '') === 'upg';     // b483: App Improvement, three answers, all needed
  var subject = String(p.subject || '').replace(/\s+/g, ' ').trim().slice(0, upg ? 300 : 120);
  if (!subject) throw new Error(upg ? 'Say what isn\u2019t working or could be improved.' : 'Give your call for help a subject.');
  var solution = upg ? String(p.solution || '').trim().slice(0, 2000) : '';
  if (upg && !solution) throw new Error('Please propose a solution.');
  var mail = String(p.byEmail || '').trim().slice(0, 200);
  if (mail && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(mail)) throw new Error('That email address does not look right.');
  var loc = String(p.loc || ''); if (loc && !locLabel_(loc)) loc = '';
  dbAddCols_('_support', SUPPORT_HEADERS);
  dbInsert_('_support', { id: id, ts: new Date(), cat: String(p.cat || '').slice(0, 40), catName: String(p.catName || '').slice(0, 80),
    toPerson: to, toName: String(p.toName || '').slice(0, 80), text: text, where: String(p.where || '').slice(0, 120), loc: loc,
    shipId: String(p.shipId || '').slice(0, 40), by: String(_cashBy || p.by || '').slice(0, 60), byId: String(_meEmail).toLowerCase(),
    status: 'open', answeredAt: '', answeredBy: '', answer: '', passedFrom: '',
    byPhone: String(p.byPhone || '').trim().slice(0, 40), byEmail: mail, subject: subject, solution: solution });
  return id;
}
/* ---- Build Notes (b492, Gita, 20 Dec 9:34 AM IST) ----
   "I need a special communication line with you that is just me to you." "I want it to be in the app so I'm not
   having to switch screens to do it. And it's an App-Developer role feature." "When I like a suggestion from a user
   and it doesn't need editing, I'd like to be able to push it straight to this feature."
   One row per note; adding, editing, marking built or deleting changes that one row (deleted is kept, so it can be
   put back). Read only by App Developers (and by Claude, with the read-only key, when Gita says to build them). */
var BNOTE_HEADERS = ['id','ts','by','byId','text','status','src','srcBy','editedAt','doneAt','doneBy'];
function buildNotesAll_() {
  if (!dbHas_('_buildnotes')) return [];
  var t = function (v) { var n = v ? new Date(v).getTime() : 0; return isNaN(n) ? 0 : n; };
  return objectsOf_('_buildnotes').filter(function (r) { return r && r.id; }).map(function (r) {
    return { id: String(r.id), at: t(r.ts), by: String(r.by || ''), byId: String(r.byId || '').toLowerCase(), text: String(r.text || ''),
      status: String(r.status || 'open'), src: String(r.src || ''), srcBy: String(r.srcBy || ''), editedAt: t(r.editedAt),
      doneAt: t(r.doneAt), doneBy: String(r.doneBy || '') };
  }).sort(function (a, b) { return b.at - a.at; });
}
/* b515 (Gita, 20 Dec, Build Notes: "When you build things, you should move them to built here."): each build lists the
   notes it built. When that build reaches the practice server (on merge), those notes move to Built by themselves, once:
   one row each, and only a note still under To Build (one put back by hand stays put; a build is done only once). */
var BUILT_BY_CLAUDE_ = {
  b666: ['bnmy759gh5zuaf'],   // practice: an edited sale's shipping joins the sale, one box "2,500 + 300 shipping"
  b664: ['bnmy74urzb2t31', 'bnmy74qxbkf85l'],   // live: no .00 on whole amounts in any currency; practice: Rasika's row in the Cash Tracker splits what I handed her from what is already with her
  b657: ['bnmy6zebbf3oux'],   // practice: on a phone the drop-down arrows are half again as big
  b646: ['bnmy5w90oihpia', 'bnmy5wx330vq1q'],   // live: payment types reconciled together are one line at the top, against today's records; practice: a shipped sale's row is tinted in its step's colour
  b642: ['bnmy5q6ahsghai', 'bnmy5pvtgb2avv', 'bnmy5pu3hsj9dr', 'bnmy5proh5732x', 'bnmy5p9ohh5s17', 'bnmy5qh1zjbfap'],   // live: the whole Movement log for leads and Finance, notifications open where they are dealt with, the bell counts what is new; practice: search finds closed events, Reconcile screenshots kept 2 months after the season closes, Ship to buyer (shipping paid by buyer, delivery confirmation person, name and phone above the address)
  b629: ['bnmy5oe3o23v37', 'bnmy5nzhm24eht', 'bnmy5nfsys2nhz'],   // live: Transfer cash to a person in the Cash Tracker; screenshots paired with their sales; practice: one-page Cash / Digital, Flag to the To Do, Confirm my cash
  b628: ['bnmy5g7h47doph', 'bnmy5g6f4ld5d9'],   // live: Leave training goes back to Practice; cash is handed to a person, never "the Event Lead"
  b625: ['bnmy4htr8ctw55'],   // practice: roles at places apart work together, no Working as
  b621: ['bnmy58kjqsjwhy', 'bnmy4dlmv0gjbd', 'bnmy5ah22a6mrl', 'bnmy5ae2rdcmrn', 'bnmy4ie2lob0fk', 'bnmy4i656480y6', 'bnmy4i05qssatm', 'bnmy4e5qd3bmhs', 'bnmy4dzr9ig8cn'],   // live: Delhi's Reconciled line, Leave training back where you were; practice: Hand Cash Over in My cash, Reconcile Settings, exhibition books (already b587), delivered pre-orders mine, Seller filter, indented drop-downs, QRs for in-house accounts. Roles at places apart (bnmy4htr8ctw55) is its own PR next.
  b605: ['bnmy4bo4myg9xk', 'bnmy46gc8wekof', 'bnmy46fewd7unu', 'bnmy46933cge4x', 'bnmy49uco1n8jd'],   // live: Reconcile as Transfer for the inventory team, Rasika, cash given before closing, admins set Event Leads; practice: Edit reconciliation (instead of the Redo button asked first)
  b601: ['bnmy42ea0kjii6', 'bnmy3zbjus7p3c'],   // live: cash the handovers cover counts as counted; phone shows only new notifications
  b592: [],   // Gita in thread, 26 Dec: "Edit should be for everythign in acitivy log"
  b591: ['bnmy3cds75q84j'],   // live: Sales Screen has My cash and only your own sales
  b590: ['bnmy38d9v1g6z5', 'bnmy3c1haxkurk', 'bnmy3c819o996v'],   // live: sort with no Done; reconcile QRs together; Activity Log by place + Edit
  b588: ['bnmy37m8lsup75'],   // live #10, in-house payment accounts
  // b587 (25 Dec): live #1 to #8 and practice #201.
  b587: ['bnmy2t1usw8xay','bnmy32kao0p941','bnmy33eoqd0l85','bnmy33j5e0im3e','bnmy363q4ygfx3','bnmy3683sh3dss','bnmy36vxz18vvp','bnmy372fqruuat','bnmy1s33smvpmb'],
  b554: ['bnmxyz88pnifaq','bnmxyzbewlq7q4','bnmxyzgj3irn52'],
  b553: ['bnmxym396k1k15','bnmxyoyt3z9xpg','bnmxyyenrm00ir'],
  b550: ['bnmxylcjsh0fge','bnmxyl6rm5uzsw','bnmxyl4q2a413u'],
  b548: ['bnmxyjqmtllkq9','bnmxyjpletka62','bnmxyjl5rolhzk','bnmxyjhk7kr2iq','bnmxyje413h7j8','bnmxyjcjino3qi','bnmxyjae353t6h',
    'bnmxyj771ljwlv','bnmxyj5ef4l1ab','bnmxyj3v9j1twx','bnmxyj17m1y7q7','bnmxyiqxmn94x7','bnmxyil8a9bvtg'],
  b514: ['bnmxw1jq2jhdpa', 'bnmxw20ow7f01w', 'bnmxw254on0i37', 'bnmxw2cdifqg4p', 'bnmxw2dhwi1qf9'],
  b515: ['bnmxw3ta5yt5ym', 'bnmxw3nbl0o3fy', 'bnmxw3oqwtietw'],
  b518: ['bnmxw5rfdqzbz4', 'bnmxw5l5nsq10o', 'bnmxw5dre44inp', 'bnmxw570lqrnwh', 'bnmxw539o60xwf', 'bnmxw3ta5yt5ym'],
  b521: ['bnmxwv1pr3moji', 'bnmxwuzi1zj6ne', 'bnmxwuw7s35k6i', 'bnmxwuvee1n8ni', 'bnmxwutrj8xvyo', 'bnmxwurye73snl', 'bnmxwupowkth16',
    'bnmxwuoagrfmj6', 'bnmxwum2mwaukk', 'bnmxwuk90ahdne'],
  b524: ['bnmxx0tz4t93ke', 'bnmxx0rqkawuxu', 'bnmxx0pidj9b8v', 'bnmxx0nssb3lzp', 'bnmxx0kpvtiuk6', 'bnmxx0hjas5pib', 'bnmxx0h674ryb8',
    'bnmxx0ea9a7qy8', 'bnmxx0cv1em8sy', 'bnmxx0arvbg4w0', 'bnmxx07fzji9fj', 'bnmxx017jbm8tf', 'bnmxwzuw94ma7i', 'bnmxwztfskc35h'],
  b525: ['bnmxwzwsaabev9', 'bnmxwzw2iceo72'],
  b526: ['bnmxx05cpdpcv6'],
  b527: ['bnmxxdag6e3tzv','bnmxxd4681uyfe','bnmxxcy8dnt171','bnmxxcvplrwn88','bnmxxcut7cfozh','bnmxxct9m7g027','bnmxxcqr4xk7dp','bnmxxch56pv9ij','bnmxxcm6dbncan'],
  b531: ['bnmxxir7m8luf6','bnmxxidacloaav','bnmxxic8fn49sk','bnmxxi7dlhql9w','bnmxxhydm2hvcs','bnmxxh29kk5bgv','bnmxxgxaojxfk8','bnmxxgrkporh3o'],
  b532: ['bnmxxkmt2g6o26','bnmxxkgjubgsfp','bnmxxkfx26r6et','bnmxxk8496t336','bnmxxk3885his7','bnmxxigx733hm1'],
  b533: ['bnmxxm4zz4mgp9','bnmxxm6yvr3v5y','bnmxxlh3ae3s5v','bnmxxm9ualokg2','bnmxxlf0o5hexl','bnmxxmlxqak3gg','bnmxxmjmmdmgc5',
    'bnmxxmi6orvi7s','bnmxxmgqeak3x1','bnmxxme5mgn8ya','bnmxxlick9kqkb'],
  b534: ['bnmxxohcm65jzj','bnmxxoe6taoqb6','bnmxxnh0jzy3yw','bnmxxorsetr5fz','bnmxxouub4207t','bnmxxom6thqs9x','bnmxxoslfis8dy'],
  b535: ['bnmxxpxks37gc4','bnmxxpx2hsxp6z','bnmxxpuewd640k','bnmxxpqk6es78k'],
  b536: ['bnmxxrto714acr','bnmxxricjwxcqm','bnmxxrg4fibz3q','bnmxxreknvlplc','bnmxxqxe9j2bax','bnmxxqv3b866sc','bnmxxqsa1oedn7'],
  b537: ['bnmxxuxbyfxtys','bnmxxuu7f55i0k','bnmxxurx2tah37','bnmxxunqg3o29q','bnmxxulzochlsu','bnmxxugqzsmgj8','bnmxxud84viudn',
    'bnmxxubydy1plh','bnmxxub3qfd2pl','bnmxxu9lc73ctb','bnmxxu7abn86bi'],
  b545: ['bnmxyd0nh7fxqv','bnmxycym1v17lu','bnmxycxhx9vjdg','bnmxycs3s0cm3s','bnmxycnbtfs45l','bnmxyck2hy16zc','bnmxycf19whqbo','bnmxycc8ydntx7','bnmxyca2g0yqwk','bnmxyc8gdht3sk'],
  b543: ['bnmxybrym1g3ux','bnmxybpqem3g0t','bnmxybmfzdqrs5','bnmxybiv5vf1co','bnmxybgzunbozd','bnmxybco8ffh9d'],
  b540: ['bnmxy42yqvm8fr','bnmxy41cehc72n','bnmxy3w9ninmjl','bnmxy3u26ym5xi','bnmxy3rfa4ywjm','bnmxy3pi14k3cn','bnmxy3ogl3wes8','bnmxy3j6hqzyfd','bnmxy3gkr2z981'],
  b539: ['bnmxy1e37c51yp','bnmxy1bc7xrly9','bnmxy176pzqjv4','bnmxy13z03e38x','bnmxy10twjyukq','bnmxy0zv4zsidj','bnmxy0yk4yf5nr','bnmxy0wf1lzsap','bnmxy0ugw5gprr','bnmxy0t7f1f8yj','bnmxy0qnkws6p6','bnmxy0q2o4kh2n','bnmxy0mr7ies4o'],
  b538: ['bnmxxz56qg5l11','bnmxxyz1dgiix2','bnmxxyfybwjomw','bnmxxyc8jd8ya9','bnmxxya9ue1xju','bnmxxy8pz8xnyq','bnmxxy82249fj0',
    'bnmxxy6fkc76oj','bnmxxy1bmi8ace','bnmxxxzlsxalbe','bnmxxxx7a9mv04','bnmxxxwejfcacf']
};
/* b543 (Gita, 22 Dec: "If there are strange sentence fragments in build notes, it's likely because the note saved even
   though I deleted the text. You can ignore sentence fragments like this in the future, and just delete those notes."):
   the fragments a build drops move to Deleted (she can still bring one back from there), once per build. */
var DELETED_BY_CLAUDE_ = {
  b664: ['bnmy74z4nt5abi'],   // live: "So then my other question" (a fragment)
  b646: ['bnmy5u5n4fptr1'],   // practice, "When someone clicks ship to the buyer, then Name nad phone number should": a leftover fragment (built in b642)
  b591: ['bnmy3cb3jekf5d'],   // practice, "Sometimes when I save thing": a leftover fragment
  b587: ['bnmy37kojgqayu'],   // live #9, a half sentence that live #10 says in full
  b553: ['bnmxyob4oe80l9'],
  b543: ['bnmxy3vzeg64io'],
  b548: ['bnmxyjh87m4ymq']
};
/** The builds whose notes are not yet moved (done: the builds already moved); returns the builds now done. */
function buildNotesMarkBuilt_(done) {
  done = done || [];
  var todo = Object.keys(BUILT_BY_CLAUDE_).filter(function (b) { return done.indexOf(b) < 0; });
  var drop = Object.keys(DELETED_BY_CLAUDE_).filter(function (b) { return done.indexOf('del:' + b) < 0; });
  if ((!todo.length && !drop.length) || !dbHas_('_buildnotes')) return [];  // no notes yet: nothing to move, nothing written
  var all = buildNotesAll_();
  drop.forEach(function (b) {
    DELETED_BY_CLAUDE_[b].forEach(function (id) {
      var r = all.filter(function (x) { return x.id === id; })[0];
      if (r && (r.status === 'open' || r.status === 'building')) dbUpdate_('_buildnotes', firstOnly_({ id: id }), { status: 'deleted' });
    });
  });
  todo = todo.concat(drop.map(function (b) { return 'del:' + b; }));
  todo.filter(function (b) { return b.indexOf('del:') !== 0; }).forEach(function (b) {
    BUILT_BY_CLAUDE_[b].forEach(function (id) {
      var r = all.filter(function (x) { return x.id === id; })[0];
      if (r && (r.status === 'open' || r.status === 'building')) dbUpdate_('_buildnotes', firstOnly_({ id: id }), { status: 'built', doneAt: new Date(), doneBy: 'Claude (' + b + ')' });
    });
  });
  return todo;
}
/* b533 (Gita, 22 Dec Build Note: "To Build / Being Built / Built / Deleted. When I send build notes to Claude, Claude
   should automatically move all notes being built to the 'Being Built' tab."): when Claude takes the notes to build
   (read-live.sh buildnotes-take), every note still under To Build moves to Being Built. One row a note, only those. */
function buildNotesTake_() {
  if (!dbHas_('_buildnotes')) return [];
  var moved = [];
  buildNotesAll_().forEach(function (r) {
    if (r.status !== 'open') return;
    dbUpdate_('_buildnotes', firstOnly_({ id: r.id }), { status: 'building' });
    moved.push(r.id);
  });
  return moved;
}
var _bnSame = false;
function doBuildNoteSave(p, who) {
  _bnSame = false;
  if (who && who.role !== 'admin') throw new Error('Build Notes are for App Developers only.');
  var id = String(p.id || '').replace(/[^A-Za-z0-9_\-]/g, '').slice(0, 40);
  if (!id) throw new Error('That note has no name; try again.');
  var all = buildNotesAll_(), r = all.filter(function (x) { return x.id === id; })[0];
  var text = p.text === undefined ? null : String(p.text || '').trim().slice(0, 6000);
  if (p.isNew) {
    if (r) return id;                                                      // a resend
    var src = String(p.src || '').replace(/[^A-Za-z0-9_\-:]/g, '').slice(0, 60);
    // An App Improvement already in the list (and not deleted) is not added twice.
    var had = src && all.filter(function (x) { return x.src === src && x.status !== 'deleted'; })[0];
    if (had) return had.id;
    if (!text) throw new Error('Write the note first.');
    if (!dbHas_('_buildnotes')) dbCreate_('_buildnotes', BNOTE_HEADERS);
    dbInsert_('_buildnotes', { id: id, ts: new Date(), by: String(_cashBy || '').slice(0, 60), byId: String(_meEmail || '').toLowerCase(),
      text: text, status: 'open', src: src, srcBy: String(p.srcBy || '').slice(0, 80), editedAt: '', doneAt: '', doneBy: '' });
    return id;
  }
  if (!r) throw new Error('That note is no longer listed.');
  var f = {};
  if (text !== null) { if (!text) throw new Error('A note cannot be empty. Delete it instead.'); if (text !== r.text) { f.text = text; f.editedAt = new Date(); } }
  if (p.status !== undefined) {
    var st = String(p.status);
    if (['open', 'building', 'built', 'deleted'].indexOf(st) < 0) throw new Error('That is not a known state for a note.');
    if (st !== r.status) {
      f.status = st;
      if (st === 'built') { f.doneAt = new Date(); f.doneBy = String(_cashBy || '').slice(0, 60); }
      if (st !== 'built' && r.status === 'built') { f.doneAt = ''; f.doneBy = ''; }
    }
  }
  _bnSame = !Object.keys(f).length;                                        // nothing changed: nothing in the log either
  if (!_bnSame) dbUpdate_('_buildnotes', firstOnly_({ id: id }), f);      // that one row, only what changed
  return id;
}
/* A message from either side (b460). One row, nothing else written. */
function doSupportMsg(p) {
  var r = supportAll_().filter(function (x) { return x.id === String(p.id || ''); })[0];
  if (!r) throw new Error('That call for help is no longer listed.');
  var me = String(_meEmail || '').toLowerCase();
  if (me !== r.byId && me !== r.toPerson) throw new Error('Only the person who asked, and the person helping, can write here.');
  if (r.status !== 'open') throw new Error('This call for help has been closed.');
  var text = String(p.text || '').trim().slice(0, 2000);
  if (!text) throw new Error('Type a message.');
  var mid = String(p.mid || '').replace(/[^A-Za-z0-9_\-]/g, '').slice(0, 40) || ('m' + Utilities.getUuid().replace(/-/g, '').slice(0, 12));
  if (r.msgs.some(function (m) { return m.id === mid; })) return r.id;     // a resend
  if (!dbHas_('_supmsg')) dbCreate_('_supmsg', SUPMSG_HEADERS);
  dbInsert_('_supmsg', { id: mid, supId: r.id, ts: new Date(), by: String(_cashBy || '').slice(0, 60), byId: me, text: text });
  return r.id;
}
/* Solved (either side), passed on to someone else (the helper), withdrawn (the asker).
   done / declined are kept for requests answered before b460. */
function doSupportSet(p) {
  var r = supportAll_().filter(function (x) { return x.id === String(p.id || ''); })[0];
  if (!r) throw new Error('That call for help is no longer listed.');
  var me = String(_meEmail || '').toLowerCase(), st = String(p.status || '');
  /* b485 (Gita, 19 Dec: "People need to be able to re-open requests marked 'solved' if they don't think they're
     resolved."): either side re-opens a solved one. One row changed, and one message row saying so. */
  if (st === 'open') {
    if (me !== r.byId && me !== r.toPerson) throw new Error('Only the person who asked, and the person helping, can re-open it.');
    if (r.status === 'open') return r.id;                                  // a resend
    if (r.status !== 'solved') throw new Error('Only a call for help marked solved can be re-opened.');
    dbUpdate_('_support', firstOnly_({ id: r.id }), { status: 'open', answeredAt: '', answeredBy: '', answer: '' });
    var why = String(p.answer || '').trim().slice(0, 1900);
    var rmid = String(p.mid || '').replace(/[^A-Za-z0-9_\-]/g, '').slice(0, 40) || ('m' + Utilities.getUuid().replace(/-/g, '').slice(0, 12));
    if (!dbHas_('_supmsg')) dbCreate_('_supmsg', SUPMSG_HEADERS);
    dbInsert_('_supmsg', { id: rmid, supId: r.id, ts: new Date(), by: String(_cashBy || '').slice(0, 60), byId: me,
      text: 'Re-opened' + (why ? ': ' + why : ': not resolved yet.') });
    return r.id;
  }
  if (['done', 'declined', 'withdrawn', 'passed', 'solved'].indexOf(st) < 0) throw new Error('That answer is not known.');
  var ok = st === 'withdrawn' ? me === r.byId : st === 'solved' ? (me === r.byId || me === r.toPerson) : me === r.toPerson;
  if (!ok) throw new Error(st === 'withdrawn' ? 'Only the person who asked can withdraw it.' : 'Only ' + (r.toName || 'the person helping') + ' can do that.');
  if (r.status !== 'open') throw new Error('That call for help has already been ' + ({ done: 'answered', declined: 'denied', withdrawn: 'withdrawn', solved: 'solved' }[r.status] || 'closed') + '.');
  var by = String(_cashBy || '').slice(0, 60), answer = String(p.answer || '').trim().slice(0, 1000);
  if (st === 'passed') {
    var to = String(p.toPerson || '').toLowerCase().slice(0, 200);
    if (!to || to === r.toPerson) throw new Error('Choose someone else to delegate it to.');
    // b464: who passed it on, so it shows in their Delegated tab until it is resolved.
    dbAddCols_('_support', SUPPORT_HEADERS);
    dbUpdate_('_support', firstOnly_({ id: r.id }), { toPerson: to, toName: String(p.toName || '').slice(0, 80), passedFrom: by + (answer ? ': “' + answer + '”' : ''),
      passedBy: r.passedBy.filter(function (x) { return x !== me; }).concat([me]).join(',').slice(0, 1000) });
    return r.id;
  }
  dbUpdate_('_support', firstOnly_({ id: r.id }), { status: st, answeredAt: new Date(), answeredBy: by, answer: answer });
  return r.id;
}
/* What waits on one person: the calls for help made of them (open), and, on their own calls,
   each new reply from the helper and its closing (30 days). A new message makes a new key,
   so it shows as new (and is emailed or sent to the phone, if they chose that). */
function supportNotices_(email, since) {
  email = String(email || '').toLowerCase();
  var out = [];
  if (!email) return out;
  supportAll_().forEach(function (r) {
    var fromAsker = r.msgs.filter(function (m) { return m.byId === r.byId; }).length;
    var fromHelper = r.msgs.filter(function (m) { return m.byId !== r.byId; });
    if (r.status === 'open' && r.toPerson === email) {
      var last = fromAsker ? r.msgs.filter(function (m) { return m.byId === r.byId; }).pop() : null;
      out.push({ key: 'sup:' + r.id + (r.passedFrom ? ':' + r.toPerson : '') + (fromAsker ? ':' + fromAsker : ''), group: 'req', kind: 'support', help: true,
        loc: r.loc, place: r.where || 'Help', season: '', at: last ? last.at : r.at, id: r.id, by: r.by,
        lines: (last ? ['“' + last.text + '”'] : ['“' + r.text + '”']).concat(supportLines_(r)),
        chat: supportChat_(r, email), byPhone: r.byPhone, byEmail: r.byEmail || r.byId, status: r.status,
        subject: r.subject, upg: r.upg,
        text: last ? (r.by || 'They') + ' wrote again about ' + supportSubj_(r) + '.' : (r.by || 'Someone') + (r.upg ? ' sent an App Improvement: ' : ' has asked you for help: ') + supportSubj_(r) + '.' });
    }
    if (r.byId === email) {
      var lastH = fromHelper[fromHelper.length - 1], closed = r.status !== 'open' && r.status !== 'withdrawn' && r.answeredAt >= (since || 0);
      if (closed || (lastH && lastH.at >= (since || 0))) {
        // b485: solved again after a re-open is news again (keys of calls never re-opened stay as they were).
        var reop = r.msgs.filter(function (m) { return /^Re-opened/.test(m.text); }).length;
        var key = 'ans:sup:' + r.id + ':' + (closed ? r.status + (reop ? ':r' + reop : '') : 'm' + fromHelper.length);
        out.push({ key: key, group: 'ans', kind: 'answer', help: true, loc: r.loc, place: 'Help', season: '', at: closed ? r.answeredAt : lastH.at, id: r.id,
          status: r.status, lines: closed ? [] : ['“' + lastH.text + '”'], subject: r.subject, upg: r.upg,
          text: closed ? (r.answeredBy || r.toName || 'They') + (r.status === 'declined' ? ' has declined' : r.status === 'solved' ? ' marked solved' : ' has answered') + ' your call for help' + (r.subject ? ': \u201c' + r.subject + '\u201d' : r.catName ? ' (' + r.catName + ')' : '') + '.'
            : (lastH.by || r.toName || 'They') + ' replied about ' + supportSubj_(r, true) + '.' });
      }
    }
  });
  return out;
}
/* Their own calls for help, for the bell's "Your requests", with the conversation (b455, b460). */
/* b467 (Gita, 18 Dec: "There is a previous help item that I delegated that still shows as being in active"):
   who delegated a call. Calls delegated before b464 kept only the name ("Passed on by Gita…"), so that counts too. */
function supportDelegatedBy_(r, email, name) {
  if (r.passedBy.indexOf(email) >= 0) return true;
  name = String(name || '').trim();
  return !r.passedBy.length && !!name && r.passedFrom.indexOf(name) === 0;
}
function supportMine_(email, name) {
  email = String(email || '').toLowerCase();
  return supportAll_().filter(function (r) { return r.byId === email; }).map(function (r) {
    var fromHelper = r.msgs.filter(function (m) { return m.byId !== r.byId; }).length;
    var closed = r.status !== 'open' && r.status !== 'withdrawn';
    var lines = supportLines_(r);
    if (r.answer && r.status === 'withdrawn') lines.push('Why: “' + r.answer + '”');
    return { id: 'sup:' + r.id, sup: true, at: r.at, status: r.status, to: r.toName, what: 'help', subject: r.subject, upg: r.upg, toId: r.toPerson, delegated: supportDelegatedBy_(r, email, name),
      lines: lines, chat: supportChat_(r, email), answeredBy: r.answeredBy, answeredAt: r.answeredAt, changedAt: 0, location: r.loc,
      ansKey: 'ans:sup:' + r.id + ':' + (closed ? r.status : 'm' + fromHelper),
      text: r.upg ? 'You sent an App Improvement: ' + supportSubj_(r) + '.' : 'You asked ' + (r.toName || 'someone') + ' for help: ' + supportSubj_(r) + '.' };
  });
}
/* The subject in quotes, or what it was about for calls made before subjects (b462). */
function supportSubj_(r, yours) {
  if (r.subject) return '\u201c' + r.subject + '\u201d';
  return (yours ? 'your call for help' : 'their call for help') + (r.catName ? ' (' + r.catName + ')' : '');
}
/* b462 (Gita 18 Dec): "There should also be a different place to do this than notifications. It should go
   under Support - Help requests." Every call for help made of this person, open or closed, newest first,
   with the conversation. Read only. */
function supportForMe_(email, delegated, name) {
  email = String(email || '').toLowerCase();
  return supportAll_().filter(function (r) { return delegated ? (r.toPerson !== email && supportDelegatedBy_(r, email, name)) : r.toPerson === email; }).map(function (r) {
    return { id: 'sup:' + r.id, sup: true, at: r.at, status: r.status, by: r.by, byId: r.byId, subject: r.subject, upg: r.upg,
      byPhone: r.byPhone, byEmail: r.byEmail || r.byId, lines: supportLines_(r), chat: supportChat_(r, email),
      answeredBy: r.answeredBy, answeredAt: r.answeredAt, location: r.loc, to: r.toName, toId: r.toPerson,
      text: (r.by || 'Someone') + (r.upg ? ' sent an App Improvement: ' : ' asked you for help: ') + supportSubj_(r) + '.' };
  }).sort(function (a, b) { return b.at - a.at; });
}

/* ---- Low stock alerts (b459, practice first) ------------------------------
   Gita (17 Dec): "Low stock alert in multiple levels. 1. Review stock alert when
   stock reduces <250 in the main storehouse. Alert goes to you and me. 2. Critical
   low stock alert when stock reduces <150 in the main storehouse. Alert goes to
   Rasika Mataji, you and me."
   The main storehouse is Global Level's own warehouse (Delhi). Each title there
   is checked on its own, except titles hidden at Global Level and titles Gita
   took off the watch list (skip). Read only: nothing is written here. */
function lowStockAt_(review, critical, skip) {
  review = Number(review) || 0; critical = Number(critical) || 0;
  var hq = regionById_(HQ_REGION), out = { where: HQ_WH_NAME, all: [], low: [] };
  if (!hq || !hq.whLoc) return out;
  var wh = String(hq.whLoc), hid = {}, off = {}, qty = {};
  String((objectsOf_('_regions').filter(function (r) { return String(r.regionId) === HQ_REGION; })[0] || {}).hidden || '')
    .split(',').forEach(function (x) { x = String(x).trim(); if (x) hid[x] = 1; });
  (skip || []).forEach(function (x) { off[String(x)] = 1; });
  objectsOf_('_inventory').forEach(function (i) {
    if (String(i.location) !== wh) return;
    var b = String(i.bookId); qty[b] = (qty[b] || 0) + (Number(i.qty) || 0);
  });
  Object.keys(qty).forEach(function (b) {
    if (hid[b] || !bookById_(b)) return;
    var t = { id: b, name: bookName_(b), qty: qty[b], watch: !off[b] };
    t.level = qty[b] < critical ? 'crit' : qty[b] < review ? 'rev' : '';
    out.all.push(t);
    if (t.watch && t.level) out.low.push(t);
  });
  out.all.sort(function (a, b) { return a.qty - b.qty || a.name.localeCompare(b.name); });
  out.low.sort(function (a, b) { return a.qty - b.qty || a.name.localeCompare(b.name); });
  return out;
}

/* Everything waiting on one person, in one of their roles (who): what was
   asked of them, and what is on their To Do. Read only: nothing is written.
   Each item has a key that stays the same while it waits, so the page (and the
   email) can tell what is new. Universal, All Sales and Finance hold the whole
   tour, so their To Do is Global Level's own (a region's or event's To Do is its
   leads'); requests made of Global Level are theirs too. */
function noticesFor_(who, grant, email, opts) {
  who = who || {}; email = String(email || '').toLowerCase();
  var eye = !!(opts && opts.eye);   // b533: Universal sees every region's To Do (practice)
  var out = [], all = who.role === 'admin', money = !who.inventory;
  var regs = {}; allRegionsEverywhere_().forEach(function (r) { regs[r.regionId] = r; });
  var evs = {}; objectsOf_('_events').forEach(function (e) { if (e && e.eventId) evs[String(e.eventId)] = e; });
  var regionOf = function (loc) {
    loc = String(loc || '');
    if (evs[loc]) return String(evs[loc].regionId || '');
    for (var k in regs) if (regs[k].whLoc === loc) return k;
    return regionOfAnyLoc_(loc);
  };
  var paths = {};
  var path = function (loc) { return paths[loc] || (paths[loc] = placePath_(loc)); };
  var covers = function (loc) {
    var rid = regionOf(loc); if (!regs[rid]) return false;
    return all ? (eye || rid === HQ_REGION) : whoCovers_(who, loc);
  };
  var seasonOf = function (loc) { return (regs[regionOf(loc)] || {}).seasonId || ''; };
  var at = function (v) { var t = v ? new Date(v).getTime() : 0; return isNaN(t) ? 0 : t; };
  var add = function (o) {
    o.season = o.season || seasonOf(o.loc); o.place = o.place || path(o.loc);
    o.region = regionOf(o.loc); o.event = evs[o.loc] ? o.loc : '';            // where "Go ›" takes them
    out.push(o);
  };

  /* b588: transfers to an in-house account: asked of the account holder (or, with no app login, the Regional Lead);
     once transferred, to the person who asked, to mark received. */
  payTxAll_().forEach(function (r) {
    var money = function () { return fmtMoney_(r.amt, r.cur); };
    if (r.status === 'asked' && (r.ownerId ? r.ownerId === email : (who.role === 'coordinator' && whoHasRegion_(who, r.regionId)) || (all && !r.ownerId && covers(r.location))))
      add({ key: 'ptx:' + r.id, group: 'req', kind: 'paytx', loc: r.location, at: at(r.ts), id: r.id, step: 'send',
        text: (r.askedBy || 'The person reconciling') + ' has asked ' + (r.ownerId ? 'you' : 'for ' + r.fromType) + ' to transfer ' + money() + ' to ' + r.toType + '.',
        lines: ['From: ' + r.fromType + (r.ownerId ? '' : ' (not an app user: please see that the account holder transfers it)'), 'To: ' + r.toType, 'Amount: ' + money(), 'For: ' + path(r.location)] });
    if (r.status === 'sent' && (r.askedById === email || (all && covers(r.location))))
      add({ key: 'ptx:' + r.id + ':s', group: 'req', kind: 'paytx', loc: r.location, at: at(r.sentAt), id: r.id, step: 'recv', shot: r.shot,
        text: (r.sentBy || r.ownerName || 'They') + ' has transferred ' + money() + ' from ' + r.fromType + ' to ' + r.toType + '.',
        lines: ['Screenshot: ' + r.shot.split(' ').map(function (x) { return '[\uD83D\uDCCE' + x + ']'; }).join(' '), 'For: ' + path(r.location)] });
  });
  // Asked of them: stock (to their region, or to Global Level for the whole-tour roles).
  stockReqsAll_().forEach(function (r) {
    if (r.status !== 'open' || !regs[r.toRegion]) return;
    if (r.toPerson) { if (r.toPerson !== email) return; }          // b433: asked of one person, by name
    else if (!(all ? r.toRegion === HQ_REGION : (who.role === 'coordinator' && whoHasRegion_(who, r.toRegion)))) return;
    // b432 (Gita 17 Dec): one line ("NAME has requested 16 Books from you."), the books one per line underneath.
    var n = 0, lines = Object.keys(r.items || {}).map(function (b) { n += Number(r.items[b]) || 0; return bookName_(b) + ' × ' + r.items[b]; });
    var nm = r.by || path(r.location);
    if (r.note) lines.push('Note: “' + r.note + '”');
    lines.push('For: ' + path(r.location));
    if (r.passedFrom) lines.push('Delegated by ' + r.passedFrom);   // b468
    add({ key: 'stk:' + r.id, group: 'req', kind: 'stock', loc: regs[r.toRegion].whLoc, at: at(r.ts), id: r.id, by: nm, lines: lines,
          items: r.items, forLoc: r.location,                        // b438: Fulfill fills a transfer with these
          text: nm + ' has requested ' + (n ? n + (n === 1 ? ' Book' : ' Books') : 'more books') + ' from you.' });
  });
  var sales = objectsOf_('_sales');
  // Asked of them: pre-orders another region wants them to deliver.
  if (who.role === 'coordinator') sales.forEach(function (s) {
    if (!isOpenPreorder_(s) || !s.fulfilBy || !whoHasRegion_(who, s.fulfilBy) || !regs[String(s.fulfilBy)]) return;
    var q = Number(s.qty) || 1, nm = String(s.soldBy || '') || path(s.location);
    add({ key: 'ful:' + s.saleId, group: 'req', kind: 'fulfil', loc: regs[String(s.fulfilBy)].whLoc, at: at(s.ts), id: String(s.saleId), by: nm,
          lines: [bookName_(String(s.bookId)) + ' × ' + q, 'A pre-order' + (s.name ? ' for ' + s.name : '') + ', to deliver', 'Ordered at: ' + path(s.location)],
          text: nm + ' has requested ' + q + (q === 1 ? ' Book' : ' Books') + ' from you.' });
  });
  // On their To Do: payments owed, pre-orders to deliver, change we owe.
  var instIds = {}; try { instPlansAll_().forEach(function (pl) { if (!pl.stopped) instIds[String(pl.id)] = 1; }); } catch (e) {}
  if (money) sales.forEach(function (s) {
    var loc = String(s.location || '');
    if (!covers(loc)) return;
    var b = bookName_(String(s.bookId || '')), who2 = s.name ? ' — ' + s.name : '';
    if (pendingFlag_(s) || (Number(s.dueamt) || 0) > 0)
      add({ key: 'pay:' + s.saleId, group: 'todo', kind: 'pay', loc: loc, at: at(s.ts), text: 'Payment still owed: ' + b + who2,
            instPlan: !!(instIds[String(s.saleId)] || (s.bundle && instIds[String(s.bundle)])) });   // b470: its plan sends its own email
    if (String(s.type) === 'PREORDER' && !isDelivered_(s))
      add({ key: 'pre:' + s.saleId, group: 'todo', kind: 'pre', loc: loc, at: at(s.ts), text: 'Pre-order to deliver: ' + b + who2 });
    if ((Number(s.changeamt) || 0) > 0)
      add({ key: 'chg:' + s.saleId, group: 'todo', kind: 'change', loc: loc, at: at(s.ts),
            text: 'Change we owe: ' + r2Text_(s.changeamt) + ' ' + String(s.changecur || '') + who2 });
  });
  /* b633: sales to be shipped to their buyer: the next step of each, until the buyer has the books and, when the
     payment is still to come, the invoice is out. */
  if (SALESHIP_ON_ && dbHas_('_saleships') && !(opts && opts.trainee)) saleShipsAll_().forEach(function (r) {
    var step = !r.sentAt ? 'send' : !r.delAt ? 'road' : (!r.paid && !r.invAt && money) ? 'inv' : '';
    if (!step || !covers(r.location)) return;
    var nb = Object.keys(r.items).reduce(function (t, b) { return t + r.items[b]; }, 0), one = Object.keys(r.items)[0];
    var what = (nb > 1 ? plural_(nb, 'book') : bookName_(one || '')) + (r.name ? ' \u2014 ' + r.name : '');
    add({ key: 'osh:' + r.id + ':' + step, group: 'todo', kind: 'ordship', loc: r.location, at: at(step === 'send' ? r.at : step === 'road' ? r.sentAt : r.delAt), id: r.id,
          text: (step === 'send' ? 'Order to ship: ' : step === 'road' ? 'On its way to the buyer, to confirm: ' : 'Invoice to send: ') + what });
  });
  /* b642 (Gita's practice note, 27 Dec 4:26 PM IST: "a devotee in charge of delivery confirmation ... If in-app. This person
     will be assigned a to-do ... If the person chooses themselves, it will register as their own to-do."): on the To Do of
     the person named, wherever the sale was made, until the buyer has it. */
  var meE = String(email || '').toLowerCase();
  if (SALESHIP_ON_ && meE && dbHas_('_saleships') && !(opts && opts.trainee)) saleShipsAll_().forEach(function (r) {
    if (r.delAt || String(r.confId || '').toLowerCase() !== meE) return;
    var nb = Object.keys(r.items).reduce(function (t, b) { return t + r.items[b]; }, 0), one = Object.keys(r.items)[0];
    add({ key: 'ssc:' + r.id, group: 'todo', kind: 'ssconf', loc: r.location, at: at(r.at), id: r.id,
          text: 'Confirm the buyer received: ' + (nb > 1 ? plural_(nb, 'book') : bookName_(one || '')) + (r.name ? ' \u2014 ' + r.name : ''),
          lines: [r.sentAt ? 'With ' + (r.carrier || r.tracking || 'the courier') : 'No courier yet'].concat(function () { var c = String(r.confById || '').toLowerCase(), n = c === meE ? '' : c === String(r.byId || '').toLowerCase() ? r.by : c === String(r.sentById || '').toLowerCase() ? r.sentBy : '';
            return n ? ['Asked by ' + n] : []; }()) });
  });
  /* b574 (Gita, 24 Dec: "if this happens again (a city that is not one of the 6 book tour regions, send me a
     notification. Just me.)"): opts.owner is the owner's own login, nobody else's. */
  if (all && !who.inventory && opts && opts.owner) poCityUnmatched_(sales).forEach(function (x) {
    add({ key: 'poc:' + x.base + ':' + x.city.toLowerCase(), group: 'todo', kind: 'pocity', loc: x.loc, at: at(x.ts), id: x.base,
          text: (x.city ? '“' + x.city + '” is not a book tour region' : 'No city was given') + ': ' + x.name + '’s pre-order (' +
            bookName_(x.bookId) + ' × ' + x.qty + ') is at ' + HQ_WH_NAME });
  });
  // Counts to look into: the next person up answers (a Regional Lead an event's, a Season Lead or Universal a region's).
  mismatchesAll_().forEach(function (m) {
    if (m.status !== 'open' || !regs[regionOf(m.location)]) return;
    var mine = m.kind === 'event' ? (who.role === 'coordinator' && !who.inventory && whoCovers_(who, m.location))
                                  : ((who.seasonLead && whoCovers_(who, m.location)) || all);
    if (mine) add({ key: 'cnt:' + m.id, group: 'todo', kind: 'count', loc: m.location, at: at(m.ts),
                    text: 'Count to look into: ' + bookName_(m.bookId) + ' (counted ' + m.counted + ', expected ' + m.expected + ')' });
  });
  // Books in transit to receive.
  var onShip = {};
  objectsOf_('_inventory').forEach(function (i) { onShip[String(i.location)] = (onShip[String(i.location)] || 0) + (Number(i.qty) || 0); });
  shipmentsAll_().forEach(function (x) {
    if (x.status === 'ARRIVED' || !(onShip[x.shipId] > 0) || !regs[x.toRegion]) return;
    var loc = x.toLoc || regs[x.toRegion].whLoc;
    if (!covers(loc) && !(who.role === 'coordinator' && whoHasRegion_(who, x.toRegion))) return;
    /* b565 (Gita, 23 Dec: "Regional Inventory does not need notifications for books in transit unless they have been
       tagged as a recipient or they have transfered the books themselves."): a Regional Inventory Lead is told only of
       the batches they sent (or watch) or were named to receive (opts.rilOwn; live since b584, Gita, 25 Dec). */
    if (who.invLead && opts && opts.rilOwn) {
      var mon = (shipMonitor_(x) || {}).ids || [];
      var sentMe = !!email && (String(x.sentById || '').toLowerCase() === email || mon.indexOf(email) >= 0);
      if (!sentMe && !isShipReceiver_(x, email, opts.myName || '')) return;
    }
    add({ key: 'shp:' + x.shipId, group: 'todo', kind: 'transit', loc: loc, at: at(x.createdAt),
          text: onShip[x.shipId] + ' books on the way' + (x.fromRegion && regs[x.fromRegion] ? ' from ' + regs[x.fromRegion].name : '') + ', to receive' });
  });
  // b472: an event's stock is ready for the sales team: its sellers and the Regional Lead are told.
  var rdy = salesReadyAll_();
  Object.keys(rdy).forEach(function (loc) {
    var r = rdy[loc], t = Number(r.at) || 0;
    if (!evs[loc] || evs[loc].closedAt || Date.now() - t > SALES_READY_DAYS_ * 864e5 || who.inventory) return;
    var mineR = who.role === 'seller' ? (who.eventIds || [who.eventId]).indexOf(loc) >= 0
      : (who.role === 'coordinator' && !who.seasonLead && whoCovers_(who, loc));
    if (!mineR) return;
    add({ key: 'rdy:' + loc + ':' + t, group: 'todo', kind: 'ready', loc: loc, at: t,
          text: 'The books at ' + String(evs[loc].name || 'the event') + ' are ready for the sales team' + (r.by ? ' (' + r.by + ')' : '') + '.' });
  });
  /* b499 (practice): a place the app closed by itself, until a lead approves or re-opens it. */
  var acl = autoClosedAll_();
  Object.keys(acl).forEach(function (id) {
    var a = acl[id] || {}, isR = a.kind === 'region', isS = a.kind === 'season', sn = isS ? seasonById_(id) : null;
    if (isS ? !sn : isR ? !regs[id] : !evs[id]) return;
    if (!autoCloseMine_(who, id, a)) return;
    var nm = isS ? String(sn.name || 'The season') : isR ? String(regs[id].name || 'The region') : String(evs[id].name || 'The event');
    add({ key: 'acl:' + id + ':' + (Number(a.at) || 0), group: 'todo', kind: 'autoclosed', loc: isS ? '' : isR ? String(regs[id].whLoc || '') : id, at: Number(a.at) || 0,
          id: id, placeKind: a.kind || 'event', season: isS ? id : '', place: isS ? nm : '',
          text: nm + ' closed by itself: no books, payments, money to reconcile or pre-orders left. Approve or re-open?' });
  });
  // Cash handed to them, to confirm.
  if (money && email && dbHas_('_handovers')) objectsOf_('_handovers').forEach(function (h) {
    if (String(h.status || 'waiting') !== 'waiting' || String(h.toId || '').toLowerCase() !== email) return;
    var a = {}; try { a = JSON.parse(String(h.amounts || '{}')) || {}; } catch (e) {}
    add({ key: 'csh:' + h.id, group: 'todo', kind: 'cash', loc: String(h.location || ''), at: at(h.ts),
          text: (h.fromName || 'A seller') + ' handed you ' + Object.keys(a).map(function (c) { return r2Text_(a[c]) + ' ' + c; }).join(' + ') + ' — Received?' });
  });
  /* b457: a handover that did not match what the records say the seller held
     goes on the To Do of whoever reconciles that place (else the lead it was
     handed to), until it is marked sorted. */
  if (money && email && dbHas_('_handovers')) {
    var owners = {};
    handoversAll_().forEach(function (h) {
      if (h.flag !== 'mismatch' || h.status === 'declined') return;
      if (!(h.location in owners)) owners[h.location] = reconOwnerOf_(h.location);
      var o = owners[h.location], to = o ? o.email : h.toId;
      /* b460 (Gita 17 Dec): "when the cash is not reconciled, it should be seen all the way up the
         hierarchy": also on the To Do of every lead above the place, and Universal's. */
      if (String(to || '').toLowerCase() !== email && !(all || (who.role === 'coordinator' && whoCovers_(who, h.location)))) return;
      var line = function (m) { return Object.keys(m || {}).map(function (c) { return r2Text_(m[c]) + ' ' + c; }).join(' + ') || 'nothing'; };
      add({ key: 'chf:' + h.id, group: 'todo', kind: 'cashflag', loc: h.location, at: at(h.ts),
            text: 'Cash does not match: ' + (h.fromName || 'A seller') + ' handed over ' + line(h.amounts) + ', the records say ' + line(h.expected),
            lines: ['Handed over: ' + line(h.amounts), 'Records: ' + line(h.expected), 'At: ' + path(h.location)] });
    });
  }
  // b569: an extra sale to delete: to the person in charge of reconciling there; nobody chosen, its Event and Regional Leads.
  if (email && dbHas_('_recon')) {
    var inCharge = {};
    reconAll_().forEach(function (r) {
      if (r.kind !== 'book' || r.status === 'done' || !(r.counted > r.expected) || !regs[regionOf(r.location)]) return;
      if (!(r.location in inCharge)) inCharge[r.location] = reconOwnerOf_(r.location);
      var o = inCharge[r.location], n = r.counted - r.expected;
      if (o ? o.email !== email : !(!who.inventory && !who.seasonLead && (who.role === 'coordinator' || who.eventLead) && whoCovers_(who, r.location))) return;
      add({ key: 'xsl:' + r.id, group: 'todo', kind: 'extrasale', loc: r.location, at: at(r.ts), id: r.id,
            text: 'Possible logging error for ' + bookName_(r.bookId) + '. Please investigate if ' + (n === 1 ? 'one entry needs' : n + ' entries need') + ' to be deleted.' });   // her words, 24 Dec 10:25 AM IST
    });
  }
  /* b629 (Gita, practice Build Note 27 Dec 3:01 PM IST: "the "Flag it" button needs to be connected to something"): a flagged
     reconciliation goes onto the To Do of the person in charge of reconciling there (nobody chosen: the leads above it),
     never the one who flagged it, until the flag is taken off. */
  if (RCFLAG_ON_ && email && dbHas_('_recon')) reconAll_().forEach(function (r) {
    if (r.kind !== 'note' || r.answer !== 'flagged' || !regs[regionOf(r.location)]) return;
    var o = reconOwnerOf_(r.location);
    var myNm = String((opts && opts.myName) || ''); if (myNm && String(r.answeredBy || '') === myNm) return;
    if (o ? o.email !== email : !(!who.inventory && mayLeadRecon_(who, r.location) && who.role !== 'admin')) return;
    add({ key: 'rcf:' + r.id + ':' + (Number(new Date(r.answeredAt)) || 0), group: 'todo', kind: 'rcflag', loc: r.location, at: at(r.answeredAt),
          text: (r.answeredBy || 'Someone') + ' flagged the reconciliation of ' + locLabel_(r.location) + ': something there can\u2019t be resolved. Open Reconcile to look into it.' });
  });
  /* b612: a reconciliation waiting for the person in charge to pass it, and one sent back to whoever counted it. */
  if (email && dbHas_('_rchold')) rcHoldAll_().forEach(function (r) {
    if (!regs[regionOf(r.location)]) return;
    var o = reconOwnerOf_(r.location), nm = locLabel_(r.location);
    if (r.status === 'held' && (o ? o.email === email : (!who.inventory && mayLeadRecon_(who, r.location) && who.role !== 'admin')))
      add({ key: 'rch:' + r.id, group: 'todo', kind: 'rchold', loc: r.location, at: at(r.at), id: r.id,
            text: (r.by || 'Someone') + ' sent the reconciliation of ' + nm + ' for your review. Pass it or send it back.' });
    else if (r.status === 'back' && r.byId === email)
      add({ key: 'rcb:' + r.id, group: 'todo', kind: 'rcback', loc: r.location, at: at(r.answeredAt), id: r.id,
            text: (r.answeredBy || 'The person in charge') + ' sent the reconciliation of ' + nm + ' back to you. Count again and send it.' + (r.note ? ' “' + r.note + '”' : '') });
  });
  return out;
}

/* Asking another region to fulfil a pre-order (b382, Gita: "This request can
   only be made by regional leads or higher"): Regional Leads and Assistants,
   Season Leads, Universal, and a region's coordinator link. Never an Event
   Lead, a Seller, a seller link, or the Inventory role. */
function assertMayAskRegion_(who) {
  if (who && (who.role === 'admin' || (who.role === 'coordinator' && !who.inventory))) return;
  throw new Error('Only a Regional Lead or higher can ask another region to fulfill a pre-order.');
}

/* A request may only go to a region that exists, is not where it was ordered,
   and has at least one copy of the title on any of its shelves. */
function checkCanFulfill_(regionId, bookId, fromLoc) {
  var r = regionById_(regionId);
  if (!r) throw new Error('That region is no longer listed.');
  if (regionId === regionOfAnyLoc_(fromLoc)) throw new Error('That is the region it was ordered in.');
  var map = loadInvMap_(), have = 0;
  locsInRegion_(regionId).forEach(function (l) { have += getQty_(map, l, bookId); });
  if (have < 1) {
    throw new Error(r.name + ' has no copies of ' + bookName_(bookId) +
      ', so it cannot fulfill this pre-order. Choose a region that has it in stock.');
  }
  return regionId;
}

/* Deliver a pre-order from another region's shelf. */
function doFulfilRemote(p, who) {
  var hit = saleRowById_(p.remoteSaleId);
  if (!hit) throw new Error('That pre-order is no longer in the log.');
  if (!isOpenPreorder_(hit.o)) throw new Error('That pre-order has already been delivered.');
  var from = String(p.fromLoc || '');
  var region = regionOfAnyLoc_(from);
  if (!region) throw new Error('Choose where the copy comes from.');
  if (region === regionOfAnyLoc_(hit.o.location)) {
    throw new Error('That shelf is in the region it was ordered in — use Deliver there instead.');
  }
  if (who.role !== 'admin' && !whoHasRegion_(who, region)) {
    throw new Error('This link can only fulfill from its own region.');
  }
  var bookId = String(hit.o.bookId);
  var map = loadInvMap_();
  var have = getQty_(map, from, bookId);
  if (have < 1) throw new Error('There are no copies of ' + bookName_(bookId) + ' at ' + locLabel_(from) + '.');
  addQty_(map, from, bookId, -1);
  saveInvMap_(map);
  stockMoveAppend_({ kind: 'ADJUST', toLoc: from, bookId: bookId, qty: -1,
    note: FULFIL_NOTE_ + placePath_(hit.o.location) + (hit.o.name ? ' (' + hit.o.name + ')' : ''),
    toBefore: have, toAfter: have - 1 });
  setSaleFields_(hit, { type: 'SALE', delivered: true, dsource: DSRC_REMOTE,
    fulfilBy: region, fulfilLoc: from, fulfilAt: new Date(), deliveredBy: String(_cashBy || '') });
  markDirty_(from); markDirty_(hit.o.location);
  markDirtyRegions_([region, regionOfAnyLoc_(hit.o.location)]);
  return String(hit.o.saleId);
}

/* ============================ CLOSING A SEASON ============================
   Only once every region in it is closed and every book has been moved
   somewhere else. From then on its dollar figures use the exchange rates of the
   day it closed (see getRates_), so the tour's result stops moving. */
/* Books still on a season's shelves or on their way (Close Season's rule; b499 shares it with the auto close). */
function seasonBooksLeft_(regs) {
  var map = loadInvMap_(), left = 0;
  regs.forEach(function (r) {
    locsInRegion_(r.regionId).forEach(function (l) { allBooks_().forEach(function (b) { left += getQty_(map, l, b.id); }); });
  });
  shipmentsAll_().forEach(function (x) {
    if (x.status === 'ARRIVED') return;
    if (regs.some(function (r) { return r.regionId === x.toRegion || r.regionId === x.fromRegion; })) {
      allBooks_().forEach(function (b) { left += getQty_(map, x.shipId, b.id); });
    }
  });
  return left;
}
function doCloseSeason(p) {
  var id = String(p.seasonId || '');
  var season = seasonById_(id);
  if (!season) throw new Error('That season is no longer listed.');
  if (season.closedAt) return 'already';
  var regs = allRegionsEverywhere_().filter(function (r) { return r.seasonId === id; });
  var open = regs.filter(function (r) { return !r.closedAt; });
  if (open.length) {
    throw new Error('Close every region first — still open: ' + open.map(function (r) { return r.name; }).join(', ') + '.');
  }
  var left = seasonBooksLeft_(regs);
  if (left) throw new Error(plural_(left, 'book') + ' still belong to this season. Move them to another season or region first.');
  // Rates as they are today, frozen with it.
  var ctx = _seasonOverride;
  setSeasonContext_('');
  var live = null;
  try { _fxMemo = null; live = getRates_(); } finally { setSeasonContext_(ctx); }
  dbAddCols_('_seasons', ['seasonId','name','sort','createdAt','closedAt','frozenRates']);
  dbUpdate_('_seasons', { seasonId: id }, { closedAt: new Date(), frozenRates: JSON.stringify(live || {}) });
  autoClosedNote_('season', id, !!p.auto);   // b499: the Season Lead and higher hear of an automatic close
  cacheClear_(); markDirtyAll_();
  return 'closed';
}
function doReopenSeason(p) {
  var id = String(p.seasonId || '');
  dbUpdate_('_seasons', { seasonId: id }, { closedAt: '', frozenRates: '' });
  autoReopenedNote_([id]);   // b499: reopened by a person: closed by hand only from then on
  cacheClear_(); markDirtyAll_();
}


/* ================= PRE-ORDER SPREADSHEET (b462, practice first) =================

   Gita, 17 Dec 2026: "I have a spreadsheet tracking pre-orders that needs to
   auto-update to the app." A Google Form's responses sheet (one row per
   person: name, spiritual name, email, phone, number of books, the city they
   pick up in, payment yes/No, Book Handed over yes/No, remarks).

   A small script inside that spreadsheet (shown in the app, pasted once)
   sends every row here whenever the sheet changes, and every few minutes. Each
   row becomes a pre-order of the chosen title at the warehouse of the region
   named in its city column, in the chosen season:
     - "No" in payment: a pending payment; "No" in handed over: still to
       deliver (so both land in that region's To do);
     - a field changed in the sheet changes the pre-order; a row deleted from
       the sheet deletes it; anything missing reads "Unknown".
   The sheet only wins for what changed IN THE SHEET since its last visit
   (remembered in one prop, poSeen:<id>): a pre-order marked paid or delivered
   in the app stays so, and the reply tells the script to write it back into
   the sheet. A visit that changes nothing writes nothing.

   Ids: po<sheet id>_<row hash>_<n>, one sale per book; the row hash is the
   bundle when there are several books. */
var PO_SHEETS_KEY = 'poSheets';
var PO_SHEET_ACTS_ = { markPaid: 1, markPaidBundle: 1, markDelivered: 1, markDeliveredBundle: 1 };
var PO_UNKNOWN = 'Unknown';
var PO_PAID_TYPE = 'Unknown';

/* b464 (Gita, 18 Dec: "can we do this on the back end without having to have it be a menu item/visible
   on the app? Can we just have it run somehow?"): the sheets this script reads by itself every 5 minutes
   (poFeedTick_, from cfTick_), and what each holds. Nothing to set up in the sheet. */
var PO_FEEDS_ = [{ sheetId: '127x05oEh2nvcPjD9mheAhlIbAjy5_Fu7HqP3OcBI2gg', gid: '1576440545',
  seasonId: 'sn_f797bc', bookId: 'bk_mxaby09j', title: 'The Seasons of Vrindavan pre-orders' }];
/** The key of the connection for a fed sheet; connected here first when allowed (the practice space). */
function poFeedKey_(sheetId, connect) {
  sheetId = String(sheetId || '');
  var have = poSheetsAll_().filter(function (c) { return String(c.url || '').indexOf('/d/' + sheetId) >= 0; })[0];
  if (have) return have.key;
  var f = PO_FEEDS_.filter(function (x) { return x.sheetId === sheetId; })[0];
  if (!connect || !f || !seasonById_(f.seasonId) || !bookById_(f.bookId)) return '';
  doPoSheetSet({ seasonId: f.seasonId, bookId: f.bookId, title: f.title,
    url: 'https://docs.google.com/spreadsheets/d/' + f.sheetId + '/edit#gid=' + f.gid });
  return poFeedKey_(sheetId, false);
}
/** Google side, each minute from cfTick_: every 5th minute, each fed sheet's rows to the server. */
function poFeedTick_(cfg) {
  if (new Date().getMinutes() % 5) return;
  PO_FEEDS_.forEach(function (f) {
    try {
      var ss = SpreadsheetApp.openById(f.sheetId);
      var sh = ss.getSheets().filter(function (s) { return String(s.getSheetId()) === String(f.gid); })[0] || ss.getSheets()[0];
      var range = sh.getDataRange(), shown = range.getDisplayValues(), vals = range.getValues();
      var rows = shown.slice(1), iso = vals.slice(1).map(function (r) {
        for (var i = 0; i < r.length; i++) if (r[i] instanceof Date) return r[i].toISOString();
        return '';
      });
      var res = cfCall_(cfg, { action: 'poSheetFeed', sheetId: f.sheetId, header: shown[0] || [], rows: rows, iso: iso,
        rowNums: rows.map(function (r, i) { return i + 2; }) }) || {};
      (res.back || []).forEach(function (b) {
        if (sh.getRange(b.row, 1).getDisplayValue() !== shown[b.row - 1][0]) return;   // the rows moved: next time
        if (b.payCol != null) sh.getRange(b.row, b.payCol + 1).setValue(b.pay);
        if (b.handedCol != null) sh.getRange(b.row, b.handedCol + 1).setValue(b.handed);
      });
    } catch (e) { console.log('pre-order sheet ' + f.sheetId + ': ' + e); }
  });
}

function poSheetsAll_() {
  try { var a = JSON.parse(propGet_(PO_SHEETS_KEY) || '[]'); return Array.isArray(a) ? a : []; } catch (e) { return []; }
}
function poSheetsSave_(list) { propSet_(PO_SHEETS_KEY, JSON.stringify(list)); }
function poSheetByKey_(key) {
  key = String(key || '');
  if (key.length < 16) return null;
  return poSheetsAll_().filter(function (c) { return c.key === key; })[0] || null;
}
function poSheetById_(id) { return poSheetsAll_().filter(function (c) { return c.id === String(id || ''); })[0] || null; }
function poBaseOf_(saleId) {
  var m = /^(po[a-z0-9]{4}_[a-z0-9]+)_\d+$/.exec(String(saleId || ''));
  return m ? m[1] : '';
}
function poCfgOfBase_(base) {
  var m = /^po([a-z0-9]{4})_/.exec(String(base || ''));
  return m ? poSheetById_(m[1]) : null;
}
/** Is the sale (or bundle) in this request one of a pre-order sheet of season sid? */
function poSheetSaleInSeason_(params, sid) {
  var base = String(params.bundle || '') || poBaseOf_(params.saleId);
  if (!base || !sid) return false;
  var cfg = poCfgOfBase_(base);
  return !!cfg && String(cfg.seasonId) === String(sid);
}

/* b574 (Gita, 24 Dec: "everyone with regional access and below should only see pre-orders from this engine from their
   region"): the regions whose spreadsheet pre-orders these roles see; null = every region's (Season Lead and above).
   A Regional Inventory Lead moves books in its whole season, so its own region is asked for by itself. */
function poRegionsOf_(whos) {
  var regs = {}, all = false;
  whos.forEach(function (w) {
    if (!w) return;
    if (w.role === 'admin') { if (!w.inventory || whos.length === 1) all = true; return; }
    if (w.seasonLead) { all = true; return; }
    (w.invLead ? [String(w.regionId || '')] : whoRegions_(w)).forEach(function (r) { if (r) regs[r] = 1; });
  });
  return all ? null : regs;
}
function poSheetForRoles_(sheet, whos) {
  var regs = sheet ? poRegionsOf_(whos) : null;
  if (!regs) return sheet;
  return Object.assign({}, sheet, { items: (sheet.items || []).filter(function (x) { return regs[regionOfAnyLoc_(x.loc)]; }) });
}
/** May this role mark the sheet's sale (or bundle) paid or delivered: its season's, and one it is shown. */
function poSheetSaleFor_(params, who) {
  if (!poSheetSaleInSeason_(params, whoSeason_(who))) return false;
  var regs = poRegionsOf_([who]);
  if (!regs) return true;
  var base = String(params.bundle || '') || poBaseOf_(params.saleId);
  var legs = poLegs_(base);
  return !!legs.length && legs.every(function (s) { return regs[regionOfAnyLoc_(String(s.location))]; });
}
/* b574: open pre-orders the sheet put at Global Level because their city names no region of the season. Gone once the
   city is put right in the sheet, the pre-order is moved, or every copy is handed over. PO_CITY_KNOWN_: the one she
   asked about on 24 Dec, already known to her. Read only. */
var PO_CITY_KNOWN_ = { poca5f_qxl2q1k2capn: 'assam' };
function poCityUnmatched_(sales) {
  var g = {}, seen = {}, out = [];
  sales.forEach(function (s) {
    var b = poBaseOf_(s.saleId);
    if (b && regionOfAnyLoc_(String(s.location)) === HQ_REGION) (g[b] = g[b] || []).push(s);
  });
  Object.keys(g).forEach(function (b) {
    var cfg = poCfgOfBase_(b), left = g[b].filter(function (s) { return !isDelivered_(s); });
    if (!cfg || !left.length) return;
    var was = (seen[cfg.id] = seen[cfg.id] || poSeen_(cfg.id))[b.split('_')[1]];
    if (!was) return;
    var city = String(was.c || '').trim().slice(0, 60);
    if (poRegionFor_(cfg.seasonId, city) || PO_CITY_KNOWN_[b] === city.toLowerCase()) return;
    out.push({ base: b, city: city, name: String(left[0].name || PO_UNKNOWN), bookId: String(left[0].bookId), qty: left.length,
      loc: String(left[0].location), ts: left[0].ts });
  });
  return out;
}

/* A short, steady name for a row: its timestamp and email (a form response's
   own identity), else its name and phone. */
function poHash_(text) {
  var h1 = 0x811c9dc5, h2 = 0x1505;
  for (var i = 0; i < text.length; i++) {
    var c = text.charCodeAt(i);
    h1 = Math.imul(h1 ^ c, 16777619) >>> 0;
    h2 = (Math.imul(h2, 33) + c) >>> 0;
  }
  return (h1.toString(36) + h2.toString(36)).slice(0, 12);
}
function poCols_(header) {
  var cols = {};
  var tests = [
    ['ts', /time ?stamp|^date/],
    ['legal', /legal name|full name|^your name$|^name$/],
    ['spirit', /spiritual|initiated/],
    ['email', /e-?mail/],
    ['phone', /phone|mobile|whats ?app|contact/],
    ['qty', /number of books|how many|quantity|^qty|no\.? of books|copies/],
    ['handed', /handed|picked up|collected|delivered|received/],
    ['city', /city|pick ?up|location|where/],
    /* b484 (Gita, 19 Dec 17:44 IST): "There is now a new column on the sheet that says how the person paid."
       Read before the yes/No payment column, so a heading like "Payment method" is not taken for it. */
    ['how', /how.*\bpa(y|id)|pa(y|id) (by|via|with|through|using)|payment (method|type|mode)|(mode|method|type) of payment/],
    ['pay', /pay|paid/],
    ['remarks', /remark|note|comment/]
  ];
  (header || []).forEach(function (h, i) {
    var t = String(h || '').trim().toLowerCase();
    if (!t) return;
    for (var k = 0; k < tests.length; k++) {
      if (cols[tests[k][0]] === undefined && tests[k][1].test(t)) { cols[tests[k][0]] = i; return; }
    }
  });
  if (cols.legal === undefined) {
    (header || []).forEach(function (h, i) { if (cols.legal === undefined && /name/.test(String(h).toLowerCase()) && i !== cols.spirit) cols.legal = i; });
  }
  return cols;
}
/** How a row says it was paid, as the app's own payment type when it names one ('' when blank). */
function poPayType_(v) {
  var t = String(v || '').replace(/\s+/g, ' ').trim();
  if (!t) return '';
  var key = function (x) { return String(x).toLowerCase().replace(/[^a-z0-9]/g, ''); };
  var known = [];
  try { known = tourPayTypes_(); } catch (e) {}
  /* The regions' and events' own payment types too (UPI in India, say). b485: read from the regions and events
     themselves; the list used before carried no payment types, so "gpay" stayed "gpay" instead of GPay. */
  ['_regions', '_events'].forEach(function (tb) {
    try { objectsOf_(tb).forEach(function (r) { if (r) known = known.concat(parsePayList_(r.payTypes)); }); } catch (e) {}
  });
  var hit = known.filter(function (k) { return key(k) === key(t); })[0];
  if (hit) return hit;
  if (key(t) === key(PENDING_TYPE_) || key(t) === 'gift' || key(t) === 'no' || key(t) === 'unknown') return '';
  return t.slice(0, 40);
}
function poYes_(v) {
  var t = String(v || '').trim().toLowerCase();
  if (!t || /\bnot\b|^no\b|^n$|unpaid|pending|false/.test(t)) return false;
  return /^(y|yes|paid|done|true|ok|given|handed|delivered|collected|picked)/.test(t) || /[✓✔]/.test(t);
}
/** The sheet's rows, read: [{hash, row, ts, n, p, e, q, c, y, h, r}]. */
function poParse_(p) {
  var header = Array.isArray(p.header) ? p.header : [];
  var cols = poCols_(header);
  var get = function (row, k) { return cols[k] === undefined ? '' : String(row[cols[k]] == null ? '' : row[cols[k]]).trim(); };
  var seen = {}, out = [];
  (Array.isArray(p.rows) ? p.rows : []).forEach(function (row, i) {
    if (!Array.isArray(row) || !row.some(function (x) { return String(x == null ? '' : x).trim(); })) return;   // a blank row
    var legal = get(row, 'legal'), spirit = get(row, 'spirit');
    var name = legal && spirit ? legal + ' (' + spirit + ')' : (legal || spirit);
    var q = Math.round(Number(String(get(row, 'qty')).replace(/[^0-9.]/g, '')));
    var ts = get(row, 'ts'), email = get(row, 'email');
    var idText = ts ? ts + '|' + email.toLowerCase() : name.toLowerCase() + '|' + get(row, 'phone');
    var hash = poHash_(idText);
    seen[hash] = (seen[hash] || 0) + 1;
    if (seen[hash] > 1) hash = poHash_(idText + '#' + seen[hash]);
    var iso = Array.isArray(p.iso) ? String(p.iso[i] || '') : '';
    out.push({ hash: hash, row: Array.isArray(p.rowNums) ? Number(p.rowNums[i]) || 0 : i + 2,
      ts: iso && !isNaN(new Date(iso)) ? iso : ts,
      n: (name || PO_UNKNOWN).slice(0, 120), p: (get(row, 'phone') || PO_UNKNOWN).slice(0, 60), e: (email || PO_UNKNOWN).slice(0, 120),
      q: q > 0 && q < 100 ? q : 1, c: get(row, 'city'), y: poYes_(get(row, 'pay')), h: poYes_(get(row, 'handed')),
      r: get(row, 'remarks').slice(0, 300), t: poPayType_(get(row, 'how')) });
  });
  return { rows: out, cols: cols };
}
/** The region of the season whose name the city names ('' if none). */
function poRegionFor_(seasonId, city) {
  var c = String(city || '').trim().toLowerCase();
  if (!c) return null;
  var regs = allRegionsEverywhere_().filter(function (r) { return r.seasonId === String(seasonId) && r.whLoc; });
  var norm = function (x) { return String(x).toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim(); };
  var cn = norm(c);
  return regs.filter(function (r) { return norm(r.name) === cn; })[0] ||
         regs.filter(function (r) { var n = norm(r.name); return n && (cn.indexOf(n) === 0 || n.indexOf(cn) === 0); })[0] ||
         regs.filter(function (r) { var n = norm(r.name); return n && (cn.indexOf(n) >= 0 || n.indexOf(cn) >= 0); })[0] || null;
}
function poPlaceFor_(cfg, city) {
  var r = poRegionFor_(cfg.seasonId, city);
  if (r) return { loc: r.whLoc, regionId: r.regionId };
  var hq = regionById_(HQ_REGION);
  return { loc: hq ? hq.whLoc : 'wh_hq', regionId: HQ_REGION };
}
function poPrice_(cfg, regionId) {
  var reg = regionById_(regionId) || {};
  var cur = (reg.currencies || [])[0] || 'INR';
  var amt = priceFor_(regionId, cfg.bookId, cur) || priceFor_(HQ_REGION, cfg.bookId, cur) || 0;
  return { cur: cur, amt: amt };
}
function poGroups_(cfgId) {
  var pre = 'po' + cfgId + '_', g = {};
  objectsOf_('_sales').forEach(function (s) {
    var id = String(s.saleId || '');
    if (id.indexOf(pre) !== 0) return;
    var b = poBaseOf_(id);
    if (b) (g[b] = g[b] || []).push(s);
  });
  return g;
}
function poSeen_(cfgId) {
  try { return JSON.parse(propGet_('poSeen:' + cfgId) || '{}') || {}; } catch (e) { return {}; }
}
var PO_FIELDS = ['n', 'p', 'e', 'q', 'c', 'y', 'h', 'r', 't'];
function poVals_(r) { var o = {}; PO_FIELDS.forEach(function (k) { o[k] = r[k]; }); return o; }
/* b656: a sheet row as it will read once the app's write-back (r.wb) is in it. */
function poWb_(v, r) { if (r && r.wb) { if (r.wb.y !== undefined) v.y = r.wb.y; if (r.wb.h !== undefined) v.h = r.wb.h; } return v; }

/** What a visit from the sheet would change, without changing anything. */
function poSheetPlan_(cfg, p) {
  var parsed = poParse_(p);
  if (parsed.cols.legal === undefined && parsed.cols.email === undefined && parsed.cols.phone === undefined)
    throw new Error('The sheet has no name, email or phone column the app can read.');
  var groups = poGroups_(cfg.id), seen = poSeen_(cfg.id), ops = [], back = [], warn = '', waiting = 0;
  var present = {};
  parsed.rows.forEach(function (r) {
    var base = 'po' + cfg.id + '_' + r.hash;
    present[base] = 1;
    var legs = groups[base] || [], was = seen[r.hash] || null;
    var v = poVals_(r);
    if (!legs.length) {
      if (!was) ops.push({ op: 'create', base: base, r: r });
      // Deleted in the app on purpose: left deleted.
      else if (JSON.stringify(was) !== JSON.stringify(v)) ops.push({ op: 'seen', base: base, r: r });
      return;
    }
    var changed = function (k) { return !was || was[k] !== v[k]; };
    var o = legs[0], d = [];
    var place = poPlaceFor_(cfg, r.c);
    if ((changed('n') && String(o.name) !== r.n) || (changed('p') && String(o.phone) !== r.p) ||
        (changed('e') && String(o.email || '') !== r.e) || (changed('r') && String(o.comments || '') !== r.r)) d.push('fields');
    if (changed('c') && legs.some(function (x) { return String(x.location) !== place.loc; })) d.push('move');
    if (changed('q') && legs.length !== r.q) d.push('qty');
    var appPaid = legs.every(function (x) { return !pendingFlag_(x); });
    var appHanded = legs.every(isDelivered_);
    if (changed('y') && r.y !== appPaid) d.push(r.y ? 'paid' : 'unpaid');
    var waits = changed('h') && r.h && !appHanded && poWaits_(legs);   // b569
    if (waits) { waiting++; v.h = false; }
    else if (changed('h') && r.h !== appHanded) d.push(r.h ? 'deliver' : 'undeliver');
    /* b484: how it was paid, from the sheet. Its first visit since the column came only fills in "Unknown";
       after that, a change in the sheet changes the pre-order. */
    if (changed('t') && r.t && poTypeLegs_(legs, r.t, !was || was.t === undefined).length) d.push('paytype');
    // The app is ahead of the sheet (marked paid or delivered there): write it back.
    var wantY = changed('y') ? r.y : appPaid, wantH = waits || changed('h') ? r.h : appHanded;
    if ((wantY !== r.y && parsed.cols.pay !== undefined) || (wantH !== r.h && parsed.cols.handed !== undefined)) {
      back.push({ row: r.row, ts: r.ts, pay: wantY ? 'yes' : 'No', handed: wantH ? 'yes' : 'No',
                  payCol: parsed.cols.pay, handedCol: parsed.cols.handed });
      /* b656 (Gita, 28 Dec 2026, 1:52 PM IST: Ritika's pre-order, delivered with cash at Rohini, went back to unpaid and not
         handed over two minutes later): what the app writes into the sheet is remembered as seen, so the next visit does
         not take the app's own "No" (written while the sale was back in the To Do) as the sheet changing its mind. */
      r.wb = {}; if (parsed.cols.pay !== undefined) r.wb.y = wantY; if (parsed.cols.handed !== undefined) r.wb.h = wantH;
    }
    if (d.length) ops.push({ op: 'update', base: base, r: r, what: d });
    else if (!was || JSON.stringify(was) !== JSON.stringify(poWb_(Object.assign({}, v), r))) ops.push({ op: 'seen', base: base, r: r });
  });
  var gone = Object.keys(groups).filter(function (b) { return !present[b]; });
  var total = Object.keys(groups).length;
  /* A sheet that arrives empty or half-empty is more likely a bad read than a
     mass deletion: nothing is deleted then, and the app says so. */
  if (gone.length && (!parsed.rows.length || (gone.length > 3 && gone.length * 2 > total))) {
    warn = gone.length + ' pre-orders are missing from the sheet all at once, so none were deleted. Delete them in the app if that was meant.';
    gone = [];
  }
  if (waiting && !warn) warn = plural_(waiting, 'pre-order') + ' marked delivered in the sheet ' + (waiting === 1 ? 'is' : 'are') +
    ' waiting: there are not enough copies at the warehouse. Use Deliver on the pre-order to choose the shelf the book came from.';
  gone.forEach(function (b) { ops.push({ op: 'delete', base: b }); });
  Object.keys(seen).forEach(function (h) {
    if (!present['po' + cfg.id + '_' + h] && !groups['po' + cfg.id + '_' + h]) ops.push({ op: 'forget', hash: h });
  });
  return { ops: ops, back: back, warn: warn };
}

/** The paid, one-payment legs whose payment type the sheet's would change (b484). */
function poTypeLegs_(legs, t, unknownOnly) {
  return legs.filter(function (x) {
    return !pendingFlag_(x) && !String(x.p2type || '') && String(x.p1type || '') !== t &&
      (!unknownOnly || String(x.p1type || '') === PO_PAID_TYPE);
  });
}
function poNextId_(base, taken) {
  for (var n = 1; n < 1000; n++) {
    var id = base + '_' + n;
    if (!taken[id] && !isDeleted_(id)) { taken[id] = 1; return id; }
  }
  throw new Error('Too many books on one pre-order row.');
}
/* b569: a printed title marked delivered in the sheet, with too few copies at that warehouse, waits as a pre-order: it is
   handed over by itself once they are there, or from another shelf with Deliver. It used to count as sold from nowhere. */
function poWaits_(legs) {
  var open = legs.filter(function (s) { return !isDelivered_(s); });
  if (!open.length || !printedBooks_()[String(open[0].bookId)]) return false;
  var wh = homeWarehouse_(String(open[0].location));
  return !wh || getQty_(loadInvMap_(), wh, String(open[0].bookId)) < open.length;
}
function poSeenVals_(r, base) {
  var v = poVals_(r);
  if (v.h && !poLegs_(base).every(isDelivered_)) v.h = false;
  return v;
}
function poDeliver_(s) {
  var wh = homeWarehouse_(String(s.location));
  var has = wh && getQty_(loadInvMap_(), wh, String(s.bookId)) > 0;
  doMarkDelivered({ saleId: String(s.saleId), fromStock: !!has, fromLoc: has ? wh : '' });
}
function poUndeliver_(s) {
  if (!isDelivered_(s) || String(s.type) !== 'SALE') return;
  var src = String(s.dsource) === DSRC_WAREHOUSE ? deliveredFrom_(s) : '';
  if (src) { var map = loadInvMap_(); addQty_(map, src, String(s.bookId), 1); saveInvMap_(map); markDirty_(src); }
  dbUpdate_('_sales', firstOnly_({ saleId: String(s.saleId) }), { type: 'PREORDER', delivered: false, dsource: '', dfrom: '', deliveredBy: '' });
}
/* b648 (Gita, 28 Dec 2026, 1:17 PM IST: "When it is deleted from the Sales Log, it needs to return to the to-do section."
   and "When it is deleted from the to-do, it needs to be deleted and not return."): Delete on a pre-order sheet's sale in
   the Sales Log (poBack) takes back the handing over (the copy goes back on its shelf) and the payment taken in the app, so
   it is an open pre-order in the To Do again. A payment the sheet itself recorded stays (b650). The sheet is told "No" on
   its next visit. Deleted from the To Do it is deleted as before, for good. Practice first (core.js). */
var PO_BACK_ON_ = false;
function setPoBack_(v) { PO_BACK_ON_ = !!v; }
function poBackToDo_(s) {
  var id = String(s.saleId);
  var paidHere = poPaidInApp_(id);
  poUndeliver_(s);
  if (paidHere && !pendingFlag_(s)) {
    dbUpdate_('_sales', firstOnly_({ saleId: id }), { pending: true, paid: false, p1type: PENDING_TYPE_, p1amt: round2_((Number(s.p1amt) || 0) + (Number(s.p2amt) || 0)), p2type: '', p2cur: '', p2amt: 0, pmore: '',
      dueamt: 0, duecur: '', payPlace: '' });
    rasikaSync_(String(s.bundle || '') || id, false);
  }
  markDirty_(String(s.location));
}
/* b650 (Gita, 28 Dec 2026, 1:26 PM IST: "When the pre-order went back, it went back as "paid" instead of payment pending. It
   needs to go back to its same state of payment that it was at in the spreadsheet."): the sheet cannot say any more (the app
   wrote "yes" back into it), so the Activity Log does: was this sale last made paid by something done in the app (Deliver
   with a payment type, Mark paid) and not undone? Then it goes back to pending. Read only on this rare take-back. */
function poPaidInApp_(id) {
  if (!dbHas_('_activity')) return false;
  var acts = objectsOf_('_activity').filter(function (r) { return !String(r.undoneAt || '') && String(r.jrn || '').indexOf(id) >= 0; })
    .sort(function (a, b) { return new Date(a.ts) - new Date(b.ts); });
  var inApp = false;
  acts.forEach(function (r) {
    var j; try { j = JSON.parse(String(r.jrn || '[]')); } catch (e) { return; }
    (Array.isArray(j) ? j : []).forEach(function (e) {
      if (!e || e.t !== '_sales' || String(e.k) !== id || !e.b || !e.a) return;
      var was = !pendingFlag_(e.b), now = !pendingFlag_(e.a);
      if (!was && now) inApp = true; else if (was && !now) inApp = false;
    });
  });
  return inApp;
}
function poLegs_(base) {
  return objectsOf_('_sales').filter(function (s) { return poBaseOf_(s.saleId) === base; })
    .sort(function (a, b) { return Number(String(a.saleId).split('_').pop()) - Number(String(b.saleId).split('_').pop()); });
}
function poAddLegs_(cfg, base, r, n, bundle) {
  var place = poPlaceFor_(cfg, r.c), price = poPrice_(cfg, place.regionId);
  var taken = {}; objectsOf_('_sales').forEach(function (s) { taken[String(s.saleId)] = 1; });
  offerTitleInRegion_(place.loc, cfg.bookId);
  for (var i = 0; i < n; i++) {
    appendSale_({ saleId: poNextId_(base, taken), soldBy: 'Pre-order sheet', location: place.loc, type: 'PREORDER',
      bookId: cfg.bookId, qty: 1, legs: [{ type: r.y ? (r.t || PO_PAID_TYPE) : PENDING_TYPE_, cur: price.cur, amt: price.amt }],
      pending: !r.y, name: r.n, phone: r.p, email: r.e, comments: r.r, ts: r.ts && !isNaN(new Date(r.ts)) ? r.ts : '',
      bundle: bundle });
  }
  markDirty_(place.loc);
}

function doPoSheetSync(p) {
  var cfg = poSheetByKey_(p.key);
  if (!cfg) throw new Error('This spreadsheet is not connected to the app.');
  if (!bookById_(cfg.bookId)) throw new Error('The title chosen for this spreadsheet is no longer in the catalogue.');
  var plan = poSheetPlan_(cfg, p);
  var seen = poSeen_(cfg.id), seenWas = JSON.stringify(seen);
  var n = { add: 0, chg: 0, del: 0 };
  plan.ops.forEach(function (op) {
    var r = op.r;
    if (op.op === 'forget') { delete seen[op.hash]; return; }
    if (op.op === 'seen') { seen[r.hash] = poWb_(poVals_(r), r); return; }
    if (op.op === 'delete') {
      poLegs_(op.base).forEach(function (s) { doDeleteSale({ saleId: String(s.saleId) }); });
      n.del++; return;
    }
    if (op.op === 'create') {
      poAddLegs_(cfg, op.base, r, r.q, r.q > 1 ? op.base : '');
      if (r.h && !poWaits_(poLegs_(op.base))) poLegs_(op.base).forEach(poDeliver_);
      seen[r.hash] = poSeenVals_(r, op.base); n.add++; return;
    }
    // update
    var w = {}; op.what.forEach(function (k) { w[k] = 1; });
    var legs = poLegs_(op.base);
    if (w.qty) {
      if (r.q > legs.length) poAddLegs_(cfg, op.base, { c: r.c, y: legs.length ? !pendingFlag_(legs[0]) : r.y, t: r.t, n: legs[0].name, p: legs[0].phone,
        e: legs[0].email, r: legs[0].comments, ts: legs[0].ts }, r.q - legs.length, '');
      else {
        // The extra books go: those not yet handed over first.
        var drop = legs.slice().sort(function (a, b) { return (isDelivered_(a) ? 1 : 0) - (isDelivered_(b) ? 1 : 0); }).slice(0, legs.length - r.q);
        drop.forEach(function (s) { doDeleteSale({ saleId: String(s.saleId) }); });
      }
      legs = poLegs_(op.base);
      var bun = legs.length > 1 ? op.base : '';
      dbUpdate_('_sales', function (o) { return poBaseOf_(o.saleId) === op.base; }, { bundle: bun });
    }
    if (w.fields) dbUpdate_('_sales', function (o) { return poBaseOf_(o.saleId) === op.base; },
      { name: r.n, phone: r.p, email: r.e, comments: r.r });
    if (w.move) {
      var place = poPlaceFor_(cfg, r.c);
      legs.forEach(function (s) { markDirty_(String(s.location)); });
      dbUpdate_('_sales', function (o) { return poBaseOf_(o.saleId) === op.base; }, { location: place.loc });
      offerTitleInRegion_(place.loc, cfg.bookId);
      markDirty_(place.loc);
    }
    legs = poLegs_(op.base);
    if (w.paid) legs.forEach(function (s) { if (pendingFlag_(s)) doMarkPaid({ saleId: String(s.saleId), payType: r.t || PO_PAID_TYPE }); });
    if (w.paytype) {
      var was0 = seen[r.hash] || null, only = {};
      poTypeLegs_(poLegs_(op.base), r.t, !was0 || was0.t === undefined).forEach(function (s) { only[String(s.saleId)] = 1; });
      dbUpdate_('_sales', function (o) { return !!only[String(o.saleId)]; }, { p1type: r.t });
    }
    if (w.unpaid) dbUpdate_('_sales', function (o) { return poBaseOf_(o.saleId) === op.base; },
      { pending: true, paid: false, p1type: PENDING_TYPE_, dueamt: 0, duecur: '', payPlace: '' });
    if (w.deliver) poLegs_(op.base).forEach(function (s) { if (!isDelivered_(s)) poDeliver_(s); });
    if (w.undeliver) poLegs_(op.base).forEach(poUndeliver_);
    seen[r.hash] = poWb_(poSeenVals_(r, op.base), r); n.chg++;
  });
  if (JSON.stringify(seen) !== seenWas) propSet_('poSeen:' + cfg.id, JSON.stringify(seen));
  var parts = [];
  if (n.add) parts.push(plural_(n.add, 'new pre-order'));
  if (n.chg) parts.push(plural_(n.chg, 'pre-order') + ' changed');
  if (n.del) parts.push(plural_(n.del, 'pre-order') + ' deleted');
  var summary = parts.join(', ');
  if (parts.length || plan.warn !== String(cfg.warn || '')) {
    poSheetsSave_(poSheetsAll_().map(function (c) {
      if (c.id !== cfg.id) return c;
      return Object.assign({}, c, parts.length ? { lastAt: new Date().toISOString(), last: summary } : {}, { warn: plan.warn });
    }));
  }
  return { title: cfg.title, summary: summary || 'brought up to date', back: plan.back, warn: plan.warn, changed: n.add + n.chg + n.del };
}

/** Connect (or change) a spreadsheet: Universal only. Returns its id and key. */
function doPoSheetSet(p) {
  var list = poSheetsAll_();
  var id = String(p.id || '');
  var old = id ? list.filter(function (c) { return c.id === id; })[0] : null;
  if (id && !old) throw new Error('That spreadsheet is no longer connected.');
  var seasonId = String(p.seasonId || (old && old.seasonId) || '');
  if (!seasonById_(seasonId)) throw new Error('Choose the season these pre-orders belong to.');
  var bookId = String(p.bookId || (old && old.bookId) || '');
  if (!bookById_(bookId)) throw new Error('Choose the book being pre-ordered.');
  var url = String(p.url || (old && old.url) || '').trim().slice(0, 300);
  var m = /\/spreadsheets\/d\/([A-Za-z0-9_\-]{20,})/.exec(url);
  if (url && !m) throw new Error('That does not look like a Google Sheets link.');
  var title = String(p.title || (old && old.title) || '').trim().slice(0, 80) || 'Pre-orders';
  var uuid = function () { return Utilities.getUuid().replace(/[^a-z0-9]/gi, '').toLowerCase(); };
  if (!old) {
    var nid; do { nid = uuid().slice(0, 4).replace(/[^a-z0-9]/g, 'x'); } while (list.some(function (c) { return c.id === nid; }));
    old = { id: nid, key: 'pk' + uuid().slice(0, 12) + uuid().slice(0, 12), createdAt: new Date().toISOString() };
    list.push(old);
  }
  var cfg = Object.assign(old, { seasonId: seasonId, bookId: bookId, url: url, title: title });
  if (p.newKey) cfg.key = 'pk' + uuid().slice(0, 12) + uuid().slice(0, 12);
  poSheetsSave_(list.map(function (c) { return c.id === cfg.id ? cfg : c; }));
  return { id: cfg.id, key: cfg.key };
}
/** Disconnect a spreadsheet. Its pre-orders stay as ordinary pre-orders. */
function doPoSheetRemove(p) {
  var id = String(p.id || '');
  poSheetsSave_(poSheetsAll_().filter(function (c) { return c.id !== id; }));
  propDel_('poSeen:' + id);
}

/** The season's pre-order sheets and their pre-orders, for every seller (or null). */
function poSheetList_(seasonId) {
  // Earthly HQ sees every season's sheets.
  var cfgs = poSheetsAll_().filter(function (c) { return String(seasonId) === HQ_ID || c.seasonId === String(seasonId || ''); });
  if (!cfgs.length) return null;
  var names = {}; allRegionsEverywhere_().forEach(function (r) { names[r.whLoc] = r.name; });
  var items = [];
  cfgs.forEach(function (cfg) {
    var g = poGroups_(cfg.id);
    Object.keys(g).forEach(function (base) {
      var legs = g[base], o = legs[0], amt = 0, cur = '';
      legs.forEach(function (s) { eachLeg_(s, function (l) { amt += Number(l.amt) || 0; cur = cur || String(l.cur || ''); }); });
      items.push({ id: base, sheet: cfg.id, ids: legs.map(function (s) { return String(s.saleId); }),
        bundle: String(o.bundle || ''), name: String(o.name || ''), phone: phoneRead_(o.phone), email: String(o.email || ''),
        comments: String(o.comments || ''), loc: String(o.location), city: names[String(o.location)] || PO_UNKNOWN,
        bookId: String(o.bookId || ''), qty: legs.length,
        paid: legs.filter(function (s) { return !pendingFlag_(s); }).length,
        handed: legs.filter(isDelivered_).length,
        // b575: each copy handed over off a shelf, for the Sales Log of the event it came from ('' type: not paid yet).
        given: legs.filter(function (s) { return isDelivered_(s) && s.dfrom; }).map(function (s) {
          return { id: String(s.saleId), from: String(s.dfrom), by: String(s.deliveredBy || ''), type: pendingFlag_(s) ? '' : String(s.p1type || PO_PAID_TYPE) }; }),
        amt: Math.round(amt * 100) / 100, cur: cur, ts: o.ts });
    });
  });
  items.sort(function (a, b) { return (new Date(a.ts).getTime() || 0) - (new Date(b.ts).getTime() || 0); });
  return { sheets: cfgs.map(function (c) { return { id: c.id, title: c.title, bookId: c.bookId, url: c.url || '',
    lastAt: c.lastAt || '', last: c.last || '', warn: c.warn || '' }; }), items: items };
}
