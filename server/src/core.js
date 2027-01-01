/* The server, without Cloudflare: Code.gs on a SQLite database.

   worker.js puts this inside a Durable Object; the tests run it on Node's own
   SQLite. Either way one request is answered completely before the next
   starts, which is what the script lock did on Google. */
import { makeApp, CODE_BUILD } from './app.gen.js';
import { makeSqlStore } from './sqlstore.js';
import { makeGoogle, makeWebCache } from './google.js';
import { makeAuth } from './auth.js';
import * as people from './people.js';
import { makeExpenses } from './expenses.js';
import { makeNotify } from './notify.js';
import { makeWebPush } from './webpush.js';
import { soloHide } from './solohide.js';
import { DATES603 } from './dates603.js';

// Where the exchange rates come from (the first source Code.gs tries).
export const RATES_URL = 'https://open.er-api.com/v6/latest/USD';

// The app's requests about spreadsheets: Google does those (see the bridge below).
const SHEET_ACTIONS = /^(driveMap|syncSheets|setDriveFolder|setSeasonFolder|descriptionsSheet)$/;
const IN_FLIGHT_MS = 15 * 60 * 1000;          // a spreadsheet run that never reported back

export function makeServer({ exec, timeZone, fetchImpl, uuid, googleClientId, adminEmails, googleCertsUrl,
                             reportUrl, reportSecret, practice, liveUrl, liveSecret, practiceSecret, readKey, aiRun, lowOn, actAsOn, pitr }) {
  const { store, kv, forget, dump, exportAll, importAll, exportSome, importSome } = makeSqlStore(exec);
  const ROLES_APART = true;   // b625: roles at places apart work together; live since b632 (Gita, 27 Dec)
  /* On the practice server the owners are the live server's (copied with the
     records), unless ADMIN_EMAILS is set on it as well. */
  const owners = practice ? () => adminEmails || kv.getProp('liveOwners') || '' : adminEmails;
  const auth = makeAuth({ exec, clientId: googleClientId, adminEmails: owners, fetchImpl, certsUrl: googleCertsUrl, practice: !!practice });
  const web = makeWebCache(kv, 6 * 3600 * 1000);
  const app = makeApp(Object.assign(makeGoogle({ store, kv, web, timeZone, uuid }), { reportsHere: false }));
  // What each book cost (b320): practice first, live too since b335 (Gita, 24 Nov).
  app.setBookCostOn_(true);
  // b427: sellers change only their own sales, in practice first (Gita, 16 Dec).
  // app.setSellerOwnOn_: always on, live too (b454, b720)
  app.setPoBack_(true);   // b648, live since b651 (Gita, 28 Dec 2026, 1:35 PM IST: "push the pre-order fix live"): a pre-order sheet's sale deleted from the Sales Log goes back to the To Do
  app.setSaleShipOn_(true);   // b633: sales shipped to their buyer; live since b689 (Gita, 29 Dec 2026, 1:37 PM IST: "Push sell to shipping live")
  app.setPoPay_(true);   // b647: money for a spreadsheet pre-order counts where it was taken; live since b653 (Gita, 28 Dec 2026, 1:44 PM IST)
  app.setRcFlag_(true);   // b629: a Reconcile flag goes onto the To Do of the person in charge; live since b632 (Gita, 27 Dec)
  const CASH_PEOPLE_ON = true; app.setCashPeople_(CASH_PEOPLE_ON);   // b619: the Cash Tracker by person; live since b626 (Gita, 27 Dec)
  /* b718 (Gita, live Build Note #40, 30 Dec 2026: "Nothing from practice should show up in 'view as' 'training' for anyone except
     app developer. Go through every line of code and make sure this is true."): the server's practice-first rules are set again
     on every request, off for a trainee (Training, View as, everyone but App Developers), so they get the live app's rules. */
  let CASHTO = false;   // b745: who cash goes to next (Gita, 1 Jan 2027); practice first
  const practiceRules = on => { on = !!practice && on; app.setLyGrossOn_(on); app.setYears_(true, on); app.setPast_(on); app.setCashTo_(on); CASHTO = on; };   // setPast_: b727, a tour from before the app; practice first
  /* b720: not setSellerOwnOn_ here: that rule (a seller changes only their own sales) is live since b454, and b718 had switched
     it off for the live app and for trainees. */
  practiceRules(true);
  /* b724 (Gita, 30 Dec 2026, 10:01 PM IST: "Make 1, 2-4, 7, 8, 9, 10, 11, 12, 13, 16, 18, 19, 20 live"; 5 and 6 on a card, 10:03 PM) */
  app.setSwDropTop_(true);   // b688: only Global Level roles and Season Leads delete a sub-warehouse; live since b724
  app.setFarSend_(true);   // b683: a Regional Lead sends books to any region or season; live since b724
  app.setRasNow_(true);   // b684: cash given to Rasika by name is with her at once; live since b724
  app.setGpayClose_(true);   // b623: an event closes only once its out-of-house GPays are transferred; live since b626 (Gita, 27 Dec)
  app.setFreeAdv_(true);   // b741: a free Adventures with every Big Book sold; live since b743 (Gita, 1 Jan 2027)
  app.setEvPre_(true);   // b742: an event's own choices among its region's Pre-Settings; live since b744 (Gita, 1 Jan 2027)
  app.setXferPre_(true);   // b682: a region's Pre-Settings; live since b691 (Gita, 29 Dec 2026)
  // (in practiceRules) if (practice) app.setLyGrossOn_(true);   // b674: last year's gross sales, for the WhatsApp report; practice first
  // (in practiceRules) app.setYears_: b716, data years (2027 fresh, 2026 kept); live since b724, only practice is ahead of 1 January
  if (practice) app.setCascadeOn_(true);   // b429: undoing a transfer takes back what followed it
  app.setFakeStock_(!!practice);   // b730: Add fake stock, in the training space only (never live)

  /* ---- Undo / redo for people, roles and each person's own settings (b361) ----
     Gita: "ABSOLUTELY EVERY ACTION SHOULD BE ABLE TO BE UNDONE OR REDONE".
     These live in this server's own tables, not Code.gs's, so the rows before
     and after a change are handed to Code.gs's journal, with how to read and
     put them back. */
  const JX = { '@person': { table: 'person', keys: ['email'] }, '@grant': { table: 'grant_', keys: ['id'] },
               '@request': { table: 'access_request', keys: ['email'] }, '@pref': { table: 'pref', keys: ['email', 'key'] } };
  const jxKey = (t, r) => JX[t].keys.map(k => String(r[k] == null ? '' : r[k])).join('\u0001');
  const jxRow = (t, r) => { if (!r) return null; const o = Object.assign({}, r); if (t === '@pref') delete o.at; return o; };
  app.setActNames_({ role: r => (people.ROLES[r] || {}).name || 'a role', person: e => auth.nameOf(e) || e });   // b692
  app.jrnExtSet_({
    get(t, k) {
      const x = JX[t]; if (!x) return null;
      const v = String(k).split('\u0001');
      return jxRow(t, exec('SELECT * FROM ' + x.table + ' WHERE ' + x.keys.map(c => c + ' = ?').join(' AND '), ...v)[0] || null);
    },
    put(t, k, row) {
      const x = JX[t]; if (!x) return;
      const v = String(k).split('\u0001');
      exec('DELETE FROM ' + x.table + ' WHERE ' + x.keys.map(c => c + ' = ?').join(' AND '), ...v);
      if (row) {
        const o = Object.assign({}, row);
        if (t === '@pref') o.at = Date.now();
        const cols = Object.keys(o);
        exec('INSERT INTO ' + x.table + ' (' + cols.join(', ') + ') VALUES (' + cols.map(() => '?').join(', ') + ')', ...cols.map(c => o[c]));
      }
      if (t === '@grant' || t === '@request') kv.setProp('shareDirty', '1');
    }
  });
  const JX_PROPS = ['permTable', 'permPeople'];
  // b526: what "Push my settings" carries from Training Group into the Solo copies.
  const SOLO_SETUP_TABLES = ['_labels', '_prices', '_books', '_custombooks'];
  const SOLO_SETUP_PROPS = ['permTable', 'permPeople', 'permKnown', 'sections', 'bookWeights', 'supportCats', 'lowStock'];
  const SOLO_SETUP_META = /^(menuOrder$|bookOrder:)/;
  function jxSnap(me, onlyPrefs, other) {
    const out = {};
    const add = (t, rows) => { out[t] = {}; rows.forEach(r => { out[t][jxKey(t, r)] = jxRow(t, r); }); };
    // b513: an App Developer changing someone else's contact details: that person's settings are kept for ↶ too.
    // b677: or several people, added together with their phone numbers.
    [...new Set([me].concat(other || []).map(x => String(x || '').toLowerCase()))].forEach(m => exec('SELECT * FROM pref WHERE email = ?', m)
      .forEach(r => { (out['@pref'] = out['@pref'] || {})[jxKey('@pref', r)] = jxRow('@pref', r); }));
    out['@pref'] = out['@pref'] || {};
    if (!onlyPrefs) {
      add('@person', exec('SELECT * FROM person'));
      add('@grant', exec('SELECT * FROM grant_'));
      add('@request', exec('SELECT * FROM access_request'));
      JX_PROPS.forEach(k => { out['_props:' + k] = kv.getProp(k); });
    }
    return out;
  }
  const same = (a, b) => JSON.stringify(a == null ? null : Object.keys(a).sort().map(k => [k, String(a[k])])) ===
                         JSON.stringify(b == null ? null : Object.keys(b).sort().map(k => [k, String(b[k])]));
  function jxDiff(b, a) {
    const out = [];
    Object.keys(a).forEach(t => {
      if (t.indexOf('_props:') === 0) {
        const k = t.slice(7), x = b[t] == null ? '' : String(b[t]), y = a[t] == null ? '' : String(a[t]);
        if (x !== y) out.push({ t: '_props', k, b: x ? { v: x } : null, a: y ? { v: y } : null });
        return;
      }
      const B = b[t] || {}, A = a[t];
      Object.keys(A).forEach(k => { if (!same(B[k], A[k])) out.push({ t, k, b: B[k] || null, a: A[k] }); });
      Object.keys(B).forEach(k => { if (!(k in A)) out.push({ t, k, b: B[k], a: null }); });
    });
    return out;
  }
  const PREF_WORDS = { stockOrder: 'your stock title order', contact: 'your contact details', sheets: 'your spreadsheet choice',
    finSaved: 'your saved Finance views', pendExp: 'your Pending Expenses', promCur: 'your prominent currency', myTodo: 'your own To Dos', curShow: 'how many currencies you see', sig: 'your signature for receipts', finCur: 'the currency Finance shows', curHide: 'which currencies you see',
    boxOrder: 'the order of your boxes', vaOrder: 'the order of the roles in View as', push: 'your phone notifications', mail: 'your email notifications', lowOff: 'which low stock alerts you see' };
  function jxText(action, p) {
    const who = String(p.name || p.email || '').slice(0, 60);
    if (action === 'setMyPref') return 'Changed ' + (PREF_WORDS[p.key] || (/order/i.test(String(p.key)) ? 'your book order' : 'your own settings'));
    if (action === 'setMyName') return 'Changed your name';
    if (action === 'peopleAddMany') { const L = Array.isArray(p.people) ? p.people : [];
      return L.length === 1 ? jxText('peopleAdd', L[0] || {}) : 'Added ' + L.length + ' people to the app: ' + L.slice(0, 4).map(x => String(x.name || x.email || '').slice(0, 40)).join(', ') + (L.length > 4 ? ' and ' + (L.length - 4) + ' more' : ''); }
    if (action === 'peopleAdd' && !p.role) return 'Added ' + (who || 'someone') + ' to the app, with no role yet';
    if (action === 'peopleAdd') return 'Gave ' + (who || 'someone') + ' a role' + ((people.ROLES[p.role] || {}).name ? ' (' + people.ROLES[p.role].name + ')' : '');
    if (action === 'peopleRemove') return 'Removed a role';
    if (action === 'peopleSetName') return 'Changed a display name to ' + who;
    if (action === 'peopleSetDetails') return 'Changed the app details of ' + who;
    if (action === 'peopleEdit') return 'Changed the details or roles of ' + String(p.name || (p.email ? auth.nameOf(p.email) : '') || who || 'someone').slice(0, 60);
    if (action === 'peopleMakeReal') return Array.isArray(p.emails) ? 'Let ' + p.emails.length + ' ' + (p.emails.length === 1 ? 'person' : 'people') + ' out of training, into the real app'
      : p.all ? 'Let every Practice only role into the real app' : 'Let a Practice only role into the real app';
    if (action === 'peopleDecline' || action === 'adminsDecline') return 'Declined a sign-in request';
    if (action === 'permSet') return 'Changed Permissions';
    if (action === 'adminsRemove') return 'Took away Universal';
    return 'Gave Universal' + (who ? ' to ' + who : '');
  }
  /* Runs one change, and keeps it for ↶ when anything changed. Never costs the change itself. */
  /* b519 (Gita, 21 Dec: "If I go and change my name, it saves, and all the registry information attached to it
     changes."): a new name is also written wherever the person is named in the records (Code.gs renamePerson_),
     in the same ↶ as the name itself. */
  const ADD_MAX = 200;   // b677: people added in one go
  const RENAMES = /^(setMyName|peopleSetName|peopleSetDetails|peopleEdit)$/;
  function journaled(me, action, p, fn) {
    const onlyPrefs = action === 'setMyPref', other = action === 'peopleSetDetails' || action === 'peopleEdit' || action === 'peopleAdd' ? p.email
      : action === 'peopleAddMany' ? (Array.isArray(p.people) ? p.people : []).slice(0, ADD_MAX).map(x => x && x.email && String(x.email).trim()) : '';
    let b = null;
    try { b = jxSnap(me, onlyPrefs, other); } catch (e) { b = null; }
    const rn = RENAMES.test(action), whoE = String((action === 'setMyName' ? me : p.email) || '').toLowerCase();
    const was = rn && whoE ? auth.nameOf(whoE) : '';
    let r, tables = [];
    if (rn) { app.sheetMemoClear_(); app.setSeasonContext_(''); app.jrnBegin_(); }
    try {
      r = fn();
      if (rn && whoE) {
        const now = auth.nameOf(whoE);
        if (now !== was) {
          app.sheetMemoClear_(); app.setSeasonContext_('');
          try { app.renamePerson_(whoE, was, now); } catch (e) { console.log('rename: ' + e); }
          app.cacheClear_(); app.bumpRev_();     // every open app fetches the batches with the new name
          try { const d = app.jrnDiff_(); tables = d ? JSON.parse(d) : []; } catch (e) { tables = []; }
        }
      }
    } finally { if (rn) try { app.jrnAbort_(); } catch (e) {} }
    if (b) try {
      const ch = jxDiff(b, jxSnap(me, onlyPrefs, other)).concat(tables);
      if (ch.length) app.jrnRecord_(auth.nameOf(me), p.season, action, ch, jxText(action, p));
    } catch (e) {}
    return r;
  }

  /* Expenses and their receipts (b238): kept and decided here, where the people are. */
  const expenses = makeExpenses({ exec, app, auth, people, places: () => places(), kv, practice: !!practice, rateNow: (f, t) => rateNow(f, t),
    // A cost kept for an expense is written by Code.gs's own saveCost/deleteCost, as the owner's app would.
    asOwner: (params, name) => {
      app.setTrustedWho_({ role: 'admin', name: name || 'Expenses', email: '', grant: 'U' });
      const r = JSON.parse(answer({ postData: { contents: JSON.stringify(Object.assign({ opId: 'xc' + Date.now().toString(36) + Math.random().toString(36).slice(2, 8) }, params)) } }));
      if (!r.ok) throw new Error(r.error || 'The cost could not be kept.');
      return r;
    } });

  /* Notifications and their emails (b382). */
  /* Phone notifications (b430): the phones each person turned them on for, one row per phone. */
  let psReady = false;
  const psTable = () => { if (!psReady) { exec('CREATE TABLE IF NOT EXISTS pushsub (endpoint TEXT PRIMARY KEY, email TEXT NOT NULL, p256dh TEXT NOT NULL, auth TEXT NOT NULL, at INTEGER NOT NULL)'); psReady = true; } };
  const pushSubs = {
    of: email => { psTable(); return exec('SELECT * FROM pushsub WHERE email = ?', String(email || '').toLowerCase())
      .map(r => ({ endpoint: r.endpoint, keys: { p256dh: r.p256dh, auth: r.auth } })); },
    put: (email, sub) => {
      psTable();
      const ep = String(sub && sub.endpoint || ''), k = (sub && sub.keys) || {};
      if (!/^https:\/\/[^\s]{8,1000}$/.test(ep) || !/^[A-Za-z0-9_-]{40,200}$/.test(String(k.p256dh || '')) || !/^[A-Za-z0-9_-]{8,64}$/.test(String(k.auth || '')))
        throw new Error('This phone could not be set up for notifications.');
      const had = exec('SELECT email, p256dh, auth FROM pushsub WHERE endpoint = ?', ep)[0];
      if (had && had.email === email && had.p256dh === k.p256dh && had.auth === k.auth) return;   // nothing to write
      exec('INSERT OR REPLACE INTO pushsub (endpoint, email, p256dh, auth, at) VALUES (?, ?, ?, ?, ?)', ep, email, String(k.p256dh), String(k.auth), Date.now());
    },
    drop: endpoint => { psTable(); exec('DELETE FROM pushsub WHERE endpoint = ?', String(endpoint || '')); },
    dropMine: (email, endpoint) => { psTable(); exec('DELETE FROM pushsub WHERE endpoint = ? AND email = ?', String(endpoint || ''), email); }
  };
  const webPush = makeWebPush({ kv, fetchImpl, subject: 'https://gitagovindadasi108.github.io/tbd/' });

  /* The people a place may ask for stock (b433): up the hierarchy only. From an
     event: its region's Regional Leads, Assistants and Inventory, then its
     season's leads and Global Level's people; from a region's warehouse: the
     season's leads and Global Level's. Nearest first. */
  function stockReqPeople(location) {
    app.sheetMemoClear_(); app.setSeasonContext_('');
    const w = app.stockReqPlace_(String(location || ''));
    if (!w.targets.length) return [];
    const P = places(), HQ = w.targets[w.targets.length - 1], out = [], seen = {};
    const add = (email, name, roleName, level, toRegion) => {
      email = String(email || '').toLowerCase();
      if (!email || seen[email]) return;
      seen[email] = 1; out.push({ email, name: name || email.split('@')[0], role: roleName, level, toRegion });
    };
    const grants = auth.allGrants().filter(g => people.activeState(P, g).active && people.worksAs(P, g));   // only roles that can use the app
    const nm = g => g.name || g.googleName || '';
    const ROLES = people.ROLES;
    if (!w.isWh && w.targets.indexOf(w.regionId) >= 0)
      ['RL', 'RA', 'IN'].forEach(r => grants.filter(g => g.role === r && g.placeId === w.regionId)
        .forEach(g => add(g.email, nm(g), ROLES[r].name, 1, w.regionId)));
    ['SL', 'SA'].forEach(r => grants.filter(g => g.role === r && g.placeId === w.seasonId)
      .forEach(g => add(g.email, nm(g), ROLES[r].name, 2, HQ)));
    // b461 (Gita chose on a card, 18 Dec): stock asked of Global Level goes to the Logistics Lead first.
    grants.filter(g => g.role === 'LL').forEach(g => add(g.email, nm(g), ROLES.LL.name, 3, HQ));
    (auth.ownerList() || []).forEach(o => add(o, auth.nameOf(o), ROLES.U.name, 3, HQ));
    ['AD', 'U', 'AS'].forEach(r => grants.filter(g => g.role === r).forEach(g => add(g.email, nm(g), ROLES[r].name, 3, HQ)));
    return out;
  }

  /* ---- People in the app, and support (b455) ----
     Everyone who can use the app (an active role, or an owner): for the receiver of a
     batch and the person who fields a support request. Name, sign-in and a short label. */
  /* b721 (Gita's live Build Notes #41-#43, 30 Dec 2026): the courier and receiver boxes also offer the people in Training only
     (#42: "People in training mode should also be put in the list in live mode") and the people given app access with no role
     yet (#43: "People given app access are not listed here. Were is Ramlilia?"), each marked x: 1, so delegating, notices and
     "they will be notified" still go by the app's real people alone. rg: the regions each person has a role in (#41: the
     region's devotees first). Asked for with more: 1; the answer without it is as before. */
  const DIR_MORE_ON = true;
  function regionsOf(P, g) {
    const kind = (people.ROLES[g.role] || {}).kind, id = String(g.placeId || '');
    if (kind === 'region') return [id];
    if (kind === 'event') { const e = (P.events || {})[id]; return e && e.regionId ? [String(e.regionId)] : []; }
    /* b721 (Gita, 30 Dec 2026, 9:31 PM IST: "Anyone with a role in a region counts as being there."): a season role is in every
       region of that season. A role everywhere (Universal, Finance, ...) is in no one region. */
    if (kind === 'season') return Object.keys(P.regions || {}).filter(r => String((P.regions[r] || {}).seasonId || '') === id);
    return [];
  }
  function directory(withContact, more) {
    more = DIR_MORE_ON && !!more;
    const P = places(), ROLES = people.ROLES, by = {};
    const add = (email, name, label, lead, x, rgs) => {
      email = String(email || '').toLowerCase(); if (!email) return;
      const r = by[email] || (by[email] = { email, name: name || email.split('@')[0], labels: [], leads: [], x: !!x, rg: [] });
      if (!x) r.x = false;
      if (label && r.labels.indexOf(label) < 0 && r.labels.length < 3) r.labels.push(label);
      if (lead && r.leads.indexOf(lead) < 0) r.leads.push(lead);
      (rgs || []).forEach(id => { if (id && r.rg.indexOf(id) < 0) r.rg.push(id); });
    };
    (auth.ownerList() || []).forEach(o => add(o, auth.nameOf(o), 'Universal'));
    auth.allGrants().forEach(g => {
      if (!people.activeState(P, g).active) return;
      const pl = people.placeLabel(P, g.role, g.placeId);
      add(g.email, g.name || g.googleName || '', (ROLES[g.role] || {}).name + (pl && (ROLES[g.role] || {}).kind !== 'all' ? ' · ' + pl : ''),
        g.role === 'RL' ? g.placeId : '', false, more ? regionsOf(P, g) : null);
    });
    if (more) {
      auth.allGrantsAny().filter(g => g.practiceOnly).forEach(g => {
        if (!people.activeState(P, g).active) return;
        add(g.email, g.name || g.googleName || '', 'Training only', '', true, regionsOf(P, g));
      });
      (auth.noRoles() || []).forEach(g => add(g.email, g.name || g.googleName || '', 'No role yet', '', true, []));
    }
    /* b460 (Gita 17 Dec): "Anytime we fill a name from the app -- the phone numbers and/or email
       addresses on file should automatically populate." Only for people signed in to the app.
       leads = the regions they are Regional Lead of (the installment contact starts there). */
    return Object.values(by).map(r => {
      const o = { email: r.email, name: r.name, label: r.labels.join(', '), leads: r.leads };
      if (more) { if (r.x) o.x = 1; if (r.rg.length) o.rg = r.rg; }
      if (withContact) { let c = {}; try { c = auth.contactOf(r.email) || {}; } catch (e) {} o.phone = c.whatsapp || ''; o.mail = c.email || r.email; }
      return o;
    }).sort((a, b) => a.name.localeCompare(b.name));
  }
  /* The kinds of support request and who fields each (Universal changes them). "auto" ones
     work out the person from what the request is about: a shipment's sender, the place's leads. */
  const SUPPORT_DEFAULT = [
    { id: 'app', name: 'App problem or question', who: 'owner' },
    { id: 'ship', name: 'A shipment', who: 'sender' },
    { id: 'fin', name: 'Money, payments or reimbursements', who: 'finance' },
    { id: 'stock', name: 'Books and stock', who: 'leads' },
    { id: 'other', name: 'Something else', who: 'choose' }];
  function supportCats() {
    let c = null; try { c = JSON.parse(kv.getProp('supportCats') || 'null'); } catch (e) {}
    return Array.isArray(c) && c.length ? c : SUPPORT_DEFAULT;
  }
  /* Who fields a request of this kind, about this (a shipment, a place): nearest first. */
  function supportPeople(cat, ctx) {
    ctx = ctx || {};
    const dir = directory(), byE = {}; dir.forEach(d => { byE[d.email] = d; });
    const P = places(), out = [], seen = {};
    const add = e => { e = String(e || '').toLowerCase(); if (e && byE[e] && !seen[e]) { seen[e] = 1; out.push(byE[e]); } };
    const c = supportCats().find(x => x.id === cat) || {};
    (c.people || []).forEach(add);                              // named by Universal
    // b461 (Gita chose on a card, 18 Dec): help with a shipment goes to the Logistics Lead first.
    if (c.who === 'sender') auth.allGrants().filter(g => g.role === 'LL' && people.activeState(P, g).active).forEach(g => add(g.email));
    if (c.who === 'owner') (auth.ownerList() || []).forEach(add);
    if (c.who === 'finance') auth.allGrants().filter(g => (g.role === 'F' || g.role === 'FA') && people.activeState(P, g).active).forEach(g => add(g.email));
    if (c.who === 'sender' && ctx.shipId) {
      try { app.sheetMemoClear_(); app.setSeasonContext_(''); const x = app.shipmentById_(String(ctx.shipId)); if (x) add(x.sentById); } catch (e) {}
    }
    if ((c.who === 'leads' || c.who === 'sender') && ctx.loc) { try { stockReqPeople(ctx.loc).forEach(x => add(x.email)); } catch (e) {} }
    return out;
  }

  /* Who may be put in charge of reconciling a place (b457): its Event Leads,
     the region's Regional Leads and Assistants, the season's leads, and
     Universal. Nearest first. */
  function reconPeople(location, part) {
    app.sheetMemoClear_(); app.setSeasonContext_('');
    const w = app.stockReqPlace_(String(location || ''));
    if (!w.regionId) return [];
    const P = places(), out = [], seen = {}, ROLES = people.ROLES;
    const add = (email, name, roleName) => {
      email = String(email || '').toLowerCase();
      if (!email || seen[email]) return;
      seen[email] = 1; out.push({ email, name: name || email.split('@')[0], role: roleName });
    };
    const grants = auth.allGrants().filter(g => people.activeState(P, g).active && people.worksAs(P, g));
    const nm = g => g.name || g.googleName || '';
    if (!w.isWh) grants.filter(g => g.role === 'EL' && g.placeId === w.loc).forEach(g => add(g.email, nm(g), ROLES.EL.name));
    ['RL', 'RA'].forEach(r => grants.filter(g => g.role === r && g.placeId === w.regionId).forEach(g => add(g.email, nm(g), ROLES[r].name)));
    ['SL', 'SA'].forEach(r => grants.filter(g => g.role === r && g.placeId === w.seasonId).forEach(g => add(g.email, nm(g), ROLES[r].name)));
    (auth.ownerList() || []).forEach(o => add(o, auth.nameOf(o), ROLES.U.name));
    grants.filter(g => g.role === 'U').forEach(g => add(g.email, nm(g), ROLES.U.name));
    /* b617 (Gita, 27 Dec 8:07 AM IST: "I need to give anyone this permission, even if they aren't on an admin level"):
       the Cash and Digital payments parts can go to anyone working at the place or above it, sellers included. */
    if (part === 'cash' || part === 'digital') {
      const at = [w.isWh ? '' : w.loc, w.regionId, w.seasonId].filter(Boolean);
      grants.filter(g => at.indexOf(g.placeId) >= 0).forEach(g => add(g.email, nm(g), (ROLES[g.role] || {}).name || g.role));
    }
    /* b742 (Gita, 1 Jan 2027, 3:25 PM IST: "when setting pre-sets, eveyrone who has global permissions that show them across the
       whole system should be shown as options."): every whole-app role, for each part, Finance, Logistics and Global Seller too. */
    auth.allGrants().filter(g => (ROLES[g.role] || {}).kind === 'all' && people.activeState(P, g).active).forEach(g => add(g.email, nm(g), ROLES[g.role].name));
    return out;
  }

  /* ---- Low stock alerts (b459, practice first) ----
     Gita (17 Dec): Review under 250 to her; Critical under 150 to Rasika Mataji and her.
     One small setting (lowStock) holds the two lines, the people for each and the titles
     left off; it is written only when Universal saves the window. Until then: Review goes
     to the owners and Logistics Leads, Critical to them and anyone in the app named Rasika. */
  const LOW_ON = lowOn === undefined ? true : !!lowOn;   // b484 (Gita, 19 Dec): live too   // lowOn: the tests' own switch
  const LOW_DEF = { review: 250, critical: 150 };
  function lowStockCfg() {
    let c = null; try { c = JSON.parse(kv.getProp('lowStock') || 'null'); } catch (e) {}
    c = c && typeof c === 'object' ? c : {};
    // b461 (Gita, 18 Dec: "The 'I' is Madhu Krishna", a Logistics Lead): the owners and every Logistics Lead.
    const P = places(), owners = (auth.ownerList() || []).map(e => String(e).toLowerCase());
    auth.allGrants().forEach(g => { const e = String(g.email || '').toLowerCase();
      if (g.role === 'LL' && people.activeState(P, g).active && owners.indexOf(e) < 0) owners.push(e); });
    const review = Number(c.review) > 0 ? Number(c.review) : LOW_DEF.review;
    const critical = Number(c.critical) > 0 ? Math.min(Number(c.critical), review) : LOW_DEF.critical;
    let reviewTo = Array.isArray(c.reviewTo) ? c.reviewTo : null, critTo = Array.isArray(c.critTo) ? c.critTo : null;
    if (!reviewTo) reviewTo = owners.slice();
    if (!critTo) {
      critTo = owners.slice();
      try { directory().forEach(d => { if (/^rasika\b/i.test(d.name) && critTo.indexOf(d.email) < 0) critTo.push(d.email); }); } catch (e) {}
    }
    return { review, critical, reviewTo, critTo, skip: Array.isArray(c.skip) ? c.skip.map(String) : [], saved: !!c.review };
  }
  function lowStockNow() {
    if (!LOW_ON) return null;
    const cfg = lowStockCfg();
    app.sheetMemoClear_(); app.setSeasonContext_('');
    return Object.assign({ cfg }, app.lowStockAt_(cfg.review, cfg.critical, cfg.skip));
  }

  /* Notifications and their emails (b382), and phone notifications (b430). */
  const notify = makeNotify({ app, auth, people, places: () => places(), expenses, kv, practice: !!practice, fetchImpl, liveUrl, liveSecret,
    push: { subs: pushSubs, web: webPush }, lowStock: lowStockNow });

  /* ---- View as (b238, the practice space only) ----
     Universal sees the app as someone else would: a person (with their own
     roles), or a role at a place nobody holds. The page sends "va"; for that
     one request the server answers as that person — or as a stand-in holding
     only that role — so what is shown and what is allowed are exactly theirs.
     Never on the live server. */
  const PREVIEW = 'preview@practice.invalid';
  let VIEW = null;
  const realAuth = { grantsOf: auth.grantsOf, isAdmin: auth.isAdmin, isDev: auth.isDev, isOwner: auth.isOwner, nameOf: auth.nameOf, person: auth.person };
  auth.grantsOf = e => (VIEW && VIEW.grants && e === PREVIEW) ? VIEW.grants : realAuth.grantsOf(e);
  auth.isAdmin = e => (VIEW && e === PREVIEW) ? (VIEW.role === 'U' || VIEW.role === 'AD') : realAuth.isAdmin(e);
  auth.isDev = e => (VIEW && e === PREVIEW) ? VIEW.role === 'AD' : realAuth.isDev(e);
  auth.isOwner = e => (VIEW && e === PREVIEW) ? false : realAuth.isOwner(e);
  auth.nameOf = e => (VIEW && e === PREVIEW) ? VIEW.name : realAuth.nameOf(e);
  auth.person = e => (VIEW && e === PREVIEW) ? { email: PREVIEW, name: VIEW.name, googleName: '', owner: false } : realAuth.person(e);
  function viewAs(me, va) {
    if (!practice || !va || !realAuth.isDev(me)) return me;   // View as is App Development (b458)
    if (va.email) {
      const email = String(va.email).trim().toLowerCase();
      return realAuth.grantsOf(email).length || realAuth.isOwner(email) ? email : me;
    }
    const role = String(va.role || ''), kind = (people.ROLES[role] || {}).kind;
    if (!kind) return me;
    const placeId = kind === 'all' ? '' : String(va.placeId || '');
    VIEW = { role, name: 'Preview (' + people.ROLES[role].name + ')',
      grants: [{ id: 'gPREVIEW', email: PREVIEW, role, placeId, addedBy: '', addedAt: 0 }] };
    return PREVIEW;
  }

  /* ---- Act as someone (b658) ----
     Gita, 28 Dec: "I need an app developr override where I can actually operate as another user. (Fo rexmaple, I need ot
     be able to Do something only Sri Kunda can do, and I need the app to record it as if Sri Kunda did it.)"
     The page sends "as"; for that one request the server answers as that person and records everything as theirs, and
     Code.gs keeps, beside the Activity Log row, who really entered it (App Developers only are shown it). Checked here
     on every request: only an App Developer, only as someone who has access. Anything else is refused, never quietly
     done as yourself. Live since b662 (Gita, 28 Dec, 4:01 PM IST: "Make act as live"), as ACT_AS_ON in index.html. */
  const ACT_AS_ON = actAsOn === undefined ? true : !!actAsOn;   // (false in a test: switched off)
  function actAs(me, as) {
    if (!ACT_AS_ON) return { error: 'Acting as someone is switched off.' };
    if (!me || !realAuth.isDev(me)) return { error: 'Only an App Developer can act as someone else.' };
    const email = String(as.email || '').trim().toLowerCase();
    // The owner's private notes stay the owner's.
    if (realAuth.isOwner(email) && !realAuth.isOwner(me)) return { error: 'Nobody can act as the app\u2019s owner.' };
    if (!email || !(realAuth.grantsOf(email).length || realAuth.isOwner(email))) return { error: 'That person no longer has access, so you cannot act as them.' };
    return { email };
  }
  const noReal = tables => { const t = tables && tables._activity; if (!t) return tables;   // who really entered it, taken out of a copy
    const at = ['realBy', 'realName'].map(c => t.cols.indexOf(c)).filter(i => i >= 0);
    if (at.length) t.rows.forEach(r => at.forEach(i => { r[i] = ''; })); return tables; };

  /* One request, as Apps Script hands it to doPost/doGet: a POST's body, or a
     GET's parameters. Returns the reply text. */
  function answer(e) { return app.handle(e).getContent(); }

  /* A new database gets what initialize() gave a new spreadsheet — its tables
     and the book catalogue — before anything else is asked of it. */
  if (!store.has('_meta')) {
    app.sheetMemoClear_(); app.setSeasonContext_('');
    app.ensureReady(true); app.flushStockMoves_(); app.cacheClear_();
  }

  /* A request from the outside world: the sign-in gate, then the rules.
     Link holders go straight through (Code.gs decides what a link may do);
     the owner's app needs a signed-in admin's session. */
  const reply = o => JSON.stringify(o);
  /* b730 (Gita, 31 Dec 2026: "It's still sluggish"): a phone that opens sends a mark for each big part of the records it has kept ("have");
     the parts that are the very same are not sent again: {"~":1} stands there, and in a long list, cut in pieces of 80 lines, 1 for the piece. The mark is worked out the same way in index.html (partMark).
     Nothing is kept or written here. */
  const PART_ROWS = 80, PART_BIG = 20000;
  function partMark(v) {
    const x = JSON.stringify(v) || ''; if (x.length < 600) return '';
    let a = 2166136261, b = 5381;
    for (let i = 0; i < x.length; i++) { const c = x.charCodeAt(i); a = Math.imul(a ^ c, 16777619); b = Math.imul(b, 33) ^ c; }
    return (a >>> 0).toString(36) + '.' + (b >>> 0).toString(36);
  }
  function onlyNews(e, out) {
    if (LAST_ACT !== 'getState' || typeof out !== 'string' || !out.startsWith('{"ok":true') || !e.postData) return out;
    try {
      const have = JSON.parse(e.postData.contents).have; if (!have || typeof have !== 'object') return out;
      let kept = 0; const o = JSON.parse(out), same = (k, v) => Object.hasOwn(have, k) && partMark(v) === have[k] && !!++kept;
      const walk = (path, v, deep) => {
        if (!v || typeof v !== 'object') return v;
        if (Array.isArray(v)) {
          if (v.length <= PART_ROWS) return same(path, v) ? { '~': 1 } : v;
          const was = kept, bits = []; for (let i = 0; i * PART_ROWS < v.length; i++) { const x = v.slice(i * PART_ROWS, (i + 1) * PART_ROWS); bits.push(same(path + '#' + i, x) ? 1 : x); }
          return kept > was ? { '~': bits } : v;
        }
        if (deep && (deep >= 2 || JSON.stringify(v).length <= PART_BIG)) return same(path, v) ? { '~': 1 } : v;
        Object.keys(v).forEach(k => { v[k] = walk(path ? path + '/' + k : k, v[k], deep + 1); });
        return v; };
      o.state = walk('', o.state || {}, 0);
      return kept ? reply(Object.assign(o, { kept })) : out;
    } catch (err) { return out; }
  }
  async function request(e) {
    VIEW = null; LAST_ACT = ''; LAST_TRAINEE = false; TRAIN = false;
    practiceRules(true);   // b718: until we know who is asking
    try { app.setRealBy_(''); } catch (err) {}   // b658
    try { app.setUndoKey_(''); } catch (err) {}   // b539: nobody's ↶ ↷ until we know who is asking
    // b502: the one-time repair runs on the first request after this deploy, not an hour later.
    if (!REOPEN_FIXED) { REOPEN_FIXED = true; try { app.sheetMemoClear_(); app.setSeasonContext_(''); app.reopenParentsFix_(); } catch (err) { console.log('reopenParentsFix_: ' + err); }
      try { app.sheetMemoClear_(); app.setSeasonContext_(''); app.whoFill_(); } catch (err) { console.log('whoFill_: ' + err); } 
      try { app.sheetMemoClear_(); app.setSeasonContext_(''); datesFill(); } catch (err) { console.log('datesFill: ' + err); } }   // b570 and b603, once
    if (!YR_DONE) try { app.sheetMemoClear_(); app.setSeasonContext_(''); yearRoundName(); } catch (err) { console.log('yearRoundName: ' + err); }   // b716, once
    try {
      const out = onlyNews(e, await request1(e));
      try { app.setRealBy_(''); } catch (err) {}   // b658: what follows is the app's own work
      // b465: stock that went back up turns its dismissed low stock alert back on, at once.
      if (LOW_ON && STOCK_UP.test(LAST_ACT) && typeof out === 'string' && out.startsWith('{"ok":true')) {
        try { notify.lowSettle(); } catch (err) { console.log('low stock settle: ' + err); } }
      if (LAST_ACT === 'instSet' && typeof out === 'string' && out.startsWith('{"ok":true')) {
        try { await instTell(e); } catch (err) { console.log('payment plan message: ' + err); } }
      // b470: an event left with nothing to do closes by itself (practice first).
      if (AUTO_CLOSE_ON && !LAST_TRAINEE && AUTO_ACTS.test(LAST_ACT) && typeof out === 'string' && out.startsWith('{"ok":true')) {
        try { autoClose(e); } catch (err) { console.log('auto close: ' + err); } }
      return out;
    } finally { VIEW = null; }
  }
  let LAST_ACT = '', REOPEN_FIXED = false;
  /* b484 (Gita, 19 Dec 17:49 IST): "Practice-Only Permissions - currently needs to have only what is live in the
     app. It's a space to practice what already exists. I don't want to confuse people." Someone whose every role
     is Practice Only (a trainee) gets, in the practice space, only what the live app has. */
  let LAST_TRAINEE = false;
  /* b488 (Gita, 19 Dec 21:19 IST): "App developer still needs the practice space where they are testing features.
     Everyone else's practice space should be like the trainee space." So everyone but the owner and App Developers. */
  /* b505 (Gita, 20 Dec): an App Developer who switched the practice space to 🎓 Training ("tr") is a trainee there. */
  let TRAIN = false;
  /* b717 (Gita, practice Build Note #229: "when I'm viewing as someone I shoudl only see what they actually see in the training
     space"): a View as is a trainee too, whoever is viewed (Developer Override, "vo", is the App Developer's own powers). */
  let VA_TR = false;
  const isTrainee = me => !!practice && !!me && (TRAIN || VA_TR || !auth.isDev(me));
  /* b470 (Gita 19 Dec): "Once an event has zero stock, all payments are reconciled, and all to-dos are gone, it can
     automatically close." Checked only for the events an action just touched, so nothing is read otherwise; a close
     is an ordinary Close (in the Activity Log, undoable), made by "The app". */
  const AUTO_CLOSE_ON = true;   // b515: live (Gita, 20 Dec 10:53 PM IST)
  /* b486 (Gita, 19 Dec 19:25 IST): the Regional Seller role. Built practice first, then live at once (Gita, 19 Dec
     19:36 IST: "push this role live"). Turning this to !!practice takes it back to practice only. */
  const REGSELL_ON = true;
  /* b492 (Gita, 20 Dec): Build Notes, the App Developers' own list of what to build next. Practice first. */
  const RCSHOT_SWEEP_ON = true;   // b642: Reconcile screenshots deleted 60 days after their season closed; live since b724
  const BNOTE_ON = true;   // b559 (Gita, 23 Dec: "I would like to have build notes in live and in practice"): live too, App Developers only
  /* b533: Global Level's To Do sees every region (practice first). */
  const GLOBAL_EYE_ON = true;   // b626: live (Gita, 27 Dec)
  /* b505 (Gita, 20 Dec): delegate watching a batch you sent. Practice first. */
  const SHIPDEL_ON = true;   // b515: live (Gita, 20 Dec 10:53 PM IST)
  /* b581 (Gita, 25 Dec): the “My cash” window is a row of the Permissions table. Live since b583 (Gita, 25 Dec, 5:25 PM IST: "Push this permission live."). */
  const MYCASH_ON = true;
  const regSellOk = () => REGSELL_ON;
  /* b712 (Gita, 30 Dec 2026): the Global Seller role. Live since b720 (Gita, 30 Dec 2026, 12:46 PM IST:
     "Push global seller live."); !!practice takes it back to practice only. */
  const GLOBSELL_ON = true;
  const roleOn = role => role !== 'GS' || GLOBSELL_ON;
  const ADD_FREE_ON = true;   // b677: people with no role, several at once, and their phone numbers; live since b679 (Gita, 28 Dec 2026, 7:56 PM IST: "Make batch add to app permissions live.")
  /* b500: a Solo copy leaves the server with customers' and team members' names, phones and emails swapped for
     stand-ins (solohide.js), so a phone never holds anyone's contact details. */
  /* b510 (Gita, 20 Dec 8:29 PM IST: "I know I told you to hide people's details, but actually, the solo app should
     operate exactly like the app, it should just only affect that person's data without messing with the group field
     of data"): the Solo copy is the shared training copy as it is, real names and numbers. solohide.js stays, off. */
  const SOLO_HIDE = false;
  /* b605: cashMove and cashMoveAll too: an event closes once its cash is given to Rasika. */
  const AUTO_ACTS = /^(sell|sellMulti|editSale|editBundle|deleteSale|reconExtraDel|markPaid|markBundlePaid|deliver|deliverPreorder|fulfilRemote|transferMulti|transferBulk|adjustStockBulk|setStockBulk|closeCount|reconSave\w*|reconAnswer|reconFlag|mismatchAnswer|cashHandover\w*|cashMove|cashMoveAll|cashPass|handover\w*|stockRequestSet|receiveShipment|instPay|instSet|saleShipSet|undoActivity|undoActivityPart|payTxAsk|payTxRecv)$/;   // b623: a GPay transfer can be what lets an event close
  function autoShut(kind, id, season) {
    app.setTrustedWho_({ role: 'admin', name: 'The app', email: '', grant: 'U' });
    answer({ postData: { contents: JSON.stringify({ action: 'closeLocation', kind, id, auto: true, counts: {}, season: season || '',
      opId: 'ac' + Date.now().toString(36) + Math.random().toString(36).slice(2, 8) }) } });
  }
  // b472: once its events are closed, the region itself (Gita: "If the app auto-closes a region, there needs to be a way to re-open it").
  function autoShutRegions(rids, season) {
    app.sheetMemoClear_(); app.setSeasonContext_(String(season || ''));
    const shut = (app.autoCloseRegions_([...new Set(rids)]) || []).slice(0, 5);
    shut.forEach(id => autoShut('region', id, season));
    if (shut.length && season) autoShutSeason(season);
  }
  /* b503 (Gita, 20 Dec 1:31 PM IST: "Seasons should auto close as well, in practice."): once its regions are closed. */
  function autoShutSeason(season) {
    app.sheetMemoClear_(); app.setSeasonContext_(String(season || ''));
    (app.autoCloseSeasons_([String(season)]) || []).forEach(id => {
      app.setTrustedWho_({ role: 'admin', name: 'The app', email: '', grant: 'U' });
      answer({ postData: { contents: JSON.stringify({ action: 'closeSeason', seasonId: id, auto: true, season: id,
        opId: 'ac' + Date.now().toString(36) + Math.random().toString(36).slice(2, 8) }) } });
    });
  }
  function autoClose(e) {
    let p = {}; try { p = JSON.parse(e.postData.contents || '{}'); } catch (err) { return; }
    app.sheetMemoClear_(); app.setSeasonContext_(String(p.season || ''));
    const ids = app.autoCloseCands_(p) || [];
    ids.slice(0, 5).forEach(id => autoShut('event', id, p.season));
    if (ids.length) { const P = places(); autoShutRegions(ids.map(id => (P.events[id] || {}).regionId).filter(Boolean), p.season); }
  }
  /* b472: once an hour, every open season looked over, so a place finished before this existed closes too. */
  /* b517: the hourly jobs below (and the pre-order feed) remember when they last ran in one setting ("jobsAt"),
     not only in memory: a server woken from sleep ran every one of them again on its first ping, reading the
     whole database each time (20 Dec: the daily 5,000,000 rows read ran out and the app went offline). */
  let JOBS_AT = null;
  function jobDue(name, ms) {
    if (!JOBS_AT) { try { JOBS_AT = JSON.parse(kv.getProp('jobsAt') || '{}') || {}; } catch (err) { JOBS_AT = {}; } }
    if (!name) return false;
    const now = Date.now();
    if (now - (Number(JOBS_AT[name]) || 0) < ms) return false;
    JOBS_AT[name] = now; kv.setProp('jobsAt', JSON.stringify(JOBS_AT));
    return true;
  }
  const hashStr = x => { let h = 2166136261; for (let i = 0; i < x.length; i++) { h ^= x.charCodeAt(i); h = Math.imul(h, 16777619); } return (h >>> 0).toString(36) + '.' + x.length; };
  function mailDue() {
    jobDue('', 0);   // reads jobsAt once
    const now = Date.now(), at = Number(JOBS_AT.mail) || 0;
    return now - at >= 3600e3 || Number(JOBS_AT.mailRev) !== rev();
  }
  function mailDone() {   // after the work, so a revision it moved on itself does not count as new
    JOBS_AT.mail = Date.now(); JOBS_AT.mailRev = rev(); kv.setProp('jobsAt', JSON.stringify(JOBS_AT));
  }
  function autoSweep() {
    if (!AUTO_CLOSE_ON || !jobDue('sweep', 3600e3)) return;
    const P = places();
    P.raw.seasons.filter(x => !x.closed).forEach(x => {
      try {
        app.sheetMemoClear_(); app.setSeasonContext_(x.id);
        const r = app.autoCloseSweep_() || { events: [], regions: [] };
        r.events.slice(0, 20).forEach(id => autoShut('event', id, x.id));
        autoShutRegions(r.regions, x.id);
        autoShutSeason(x.id);   // b499: a season whose regions all closed earlier
      } catch (err) { console.log('auto close sweep: ' + err); }
    });
  }
  /* b603 (Gita, 26 Dec 2026: "Is there a way I can batch edit and then send back to you to have it update?"): the dates
     she filled in on her sheet go into the live app, once. A place whose dates were changed in the app after the sheet
     was made keeps them. Three rows are written: the dates, that it is done, and one Activity Log line in her name,
     which ↶ takes back whole. */
  const DATES_KEY = 'datesFill603';
  function datesFill() {
    if (practice || kv.getProp(DATES_KEY)) return;
    let d = {}; try { d = JSON.parse(kv.getProp('placeDates') || '{}') || {}; } catch (err) { d = {}; }
    const has = { seasons: ['_seasons', 'seasonId'], regions: ['_regions', 'regionId'], events: ['_events', 'eventId'] }, ids = {};
    Object.keys(has).forEach(k => { ids[k] = new Set(app.objectsOf_(has[k][0]).map(o => String(o[has[k][1]]))); });
    const here = DATES603.filter(x => ids[x[0]].has(x[1]));
    if (!here.length) return;                       // not Gita's records (a test, a new tour)
    let n = 0;
    here.forEach(([k, id, from0, to0, from, to]) => {
      const cur = (d[k] = d[k] || {})[id] || {};
      if ((cur.from || '') !== from0 || (cur.to || '') !== to0) return;
      d[k][id] = { from, to }; n++;
    });
    kv.setProp(DATES_KEY, new Date().toISOString());   // before the journal opens, so ↶ never makes it run again
    if (!n) return;
    app.jrnBegin_();
    let jrn = '';
    try { app.jrnPropTouch_('placeDates'); kv.setProp('placeDates', JSON.stringify(d)); jrn = app.jrnDiff_(); }
    finally { app.jrnAbort_(); }
    const own = auth.ownerList()[0] || '';
    app.activitySheet_();
    app.dbInsert_('_activity', { id: 'Adates603', ts: new Date(), season: app.activeSeasonId_(), who: own ? auth.nameOf(own) : 'The app',
      action: 'datesFill', text: 'Filled in the dates of ' + n + ' seasons, regions and events, from the dates sheet', locs: '', regions: '', moves: '',
      undo: JSON.stringify({ type: 'jrn' }), undoneAt: '', undoneBy: '', parts: '', undoneParts: '', jrn, redo: '', whoKey: own ? 'e:' + own : '' });
    app.cacheClear_();
  }
  /* b716: the Year-Round season is one season for every year, so "Year-Round '26" becomes "Year-Round", once
     (live too since b724; a practice start-over does it again if live's copy still has the old name). One row and
     one Activity Log line, which ↶ takes back. */
  const YR_KEY = 'yearRound716';
  let YR_DONE = false;
  function yearRoundName() {
    if (YR_DONE) return;
    YR_DONE = true;
    if (kv.getProp(YR_KEY) || !app.dbHas_('_seasons')) return;
    const x = app.yearRoundOld_();
    if (!x) return;
    kv.setProp(YR_KEY, new Date().toISOString());   // before the journal opens, so ↶ never makes it run again
    app.jrnBegin_();
    let jrn = '';
    try { app.dbUpdate_('_seasons', { seasonId: x.id }, { name: x.to }); jrn = app.jrnDiff_(); }
    finally { app.jrnAbort_(); }
    const own = auth.ownerList()[0] || '';
    app.activitySheet_();
    app.dbInsert_('_activity', { id: 'Ayearround716', ts: new Date(), season: x.id, who: 'The app',
      action: 'saveSeason', text: 'Renamed the season “' + x.from + '” to “' + x.to + '”, as it goes on every year', locs: '', regions: '', moves: '',
      undo: JSON.stringify({ type: 'jrn' }), undoneAt: '', undoneBy: '', parts: '', undoneParts: '', jrn, redo: '', whoKey: own ? 'e:' + own : '' });
    app.cacheClear_(); app.markDirtyAll_(); app.sheetMemoClear_();
  }
  /* b470: an event whose last day (Finance's dates) has passed counts its dollars at that day's rates. Looked at
     on the regular check at most once an hour; one row is written per event, once. */
  async function freezeDue() {
    if (!jobDue('freeze', 3600e3)) return;
    app.sheetMemoClear_(); app.setSeasonContext_('');
    const today = new Date(Date.now() + 5.5 * 3600e3).toISOString().slice(0, 10);   // today in India
    const due = app.eventsToFreeze_(today) || [];
    for (const ev of due.slice(0, 10)) {
      const rates = { USD: 1 };
      let ok = true;
      for (const c of ev.curs) { try { const r = await fxOn(ev.on, 'USD', c, true); if (r && r.rate > 0) rates[c] = r.rate; else ok = false; } catch (err) { ok = false; } }
      if (ok) { app.sheetMemoClear_(); app.setSeasonContext_(''); app.freezeEventRates_(ev.id, rates, ev.on); try { app.bumpRev_(); } catch (err) {} }
    }
  }
  /* b466: a new payment plan, told once (its id kept in one small setting, written only for a new plan). */
  async function instTell(e) {
    let p = {}; try { p = JSON.parse(e.postData.contents || '{}'); } catch (err) { return; }
    const id = String(p.id || ''); if (!id || p.stopped) return;
    const told = (() => { try { return JSON.parse(kv.getProp('instTold') || '[]'); } catch (err) { return []; } })();
    if (told.indexOf(id) >= 0) return;
    app.sheetMemoClear_(); app.setSeasonContext_(String(p.season || ''));
    const info = app.instNewInfo_(id, new Date(Date.now() + 5.5 * 3600e3).toISOString().slice(0, 10)); if (!info) return;   // today in India
    kv.setProp('instTold', JSON.stringify(told.concat(id).slice(-500)));
    const mails = notify.instNew(info) || [];
    await notify.sendOn(mails);
    try { await notify.sendPush(); } catch (err) { console.log('push: ' + err); }
  }
  const STOCK_UP = /^(adjustStockBulk|setStockBulk|regionAddBooks|addBook|receiveShipment|transferBulk|transferMulti|transferExternal|sendShipment|reshipShipment|openStock|closeCount|deleteSale|deleteBundle|editSale|editBundle|deleteHolder|fulfilRemote|undoActivity|undoActivityPart|undoStockMove|undoLast|redoLast)$/;
  async function request1(e) {
    let p = {};
    try { p = e.postData ? JSON.parse(e.postData.contents || '{}') : (e.parameter || {}); }
    catch (err) { return reply({ ok: false, error: 'That request could not be read.' }); }
    const action = String(p.action || 'getState');
    LAST_ACT = action;
    // The live server, asked for a copy by the practice server (b231).
    if (action === 'practiceExport') return reply(practiceExport(p));
    if (action === 'practiceAccess') return reply(practiceAccess(p));
    // Reading the records with the read-only key (b253): never a change.
    if (action === 'readOnly') return reply(await readOnly(p));
    // The practice server's notification emails, for Google to send with the live ones (b382).
    if (action === 'practiceMail') {
      if (!practiceSecret || String(p.secret || '') !== practiceSecret) return reply({ ok: false, error: 'Not allowed.' });
      try { return reply({ ok: true, result: notify.fromPractice(p.mails) }); } catch (err) { return reply({ ok: false, error: String(err && err.message || err) }); }
    }
    // The practice server fills itself from live the first time it is used.
    if (practice && !kv.getProp('practiceSeeded') && liveUrl && liveSecret) {
      try { await practiceReset(); } catch (err) { console.log('practice copy: ' + err); }
    }
    // b455: the payment page (pay.html) for a sale paid in installments. No sign-in: the token is the key.
    if (action === 'payInfo') {
      try { app.sheetMemoClear_(); app.setSeasonContext_('');
        const r = app.payInfo_(String(p.t || ''), new Date().toISOString().slice(0, 10));
        return reply(r ? { ok: true, result: r } : { ok: false, error: 'This payment link is no longer in use.' }); }
      catch (err) { return reply({ ok: false, error: String(err && err.message || err) }); }
    }
    /* b462: a pre-order spreadsheet's own script, calling in with its key (checked in Code.gs). */
    if (action === 'poSheetSync') {
      app.setTrustedWho_({ role: 'admin', name: 'Pre-order sheet', email: '', grant: 'U' });
      return answer(e);
    }
    if (action === 'practiceInfo') return reply({ ok: true, result: { practice: !!practice, copiedAt: Number(kv.getProp('practiceSeeded')) || 0 } });
    if (action === 'signIn') {
      if (!googleClientId) return reply({ ok: false, error: 'Sign-in is not set up on this server yet.' });
      try {
        let r = await auth.signIn(p.idToken);
        /* Practice (b332): someone given a role on live since the last copy, and
           the practice space, comes in with their live roles. */
        if (practice && r.pending && liveUrl && liveSecret) {
          const d = await liveAccess(true);
          if (d && d.rows && await mayPractice(r.email)) { auth.importPerson(d.rows, r.email); r = await auth.signIn(p.idToken); }
        }
        if (practice && r.session && !(await mayPractice(r.email))) {
          auth.signOut(r.session);
          return reply({ ok: false, noPractice: true, email: r.email, error: NO_PRACTICE });
        }
        // b472: Practice Only Access, signing in to the real app: sent to the practice space.
        if (r.practiceOnly) return reply({ ok: false, practiceOnly: true, email: r.email,
          error: 'You have Training Only Access, so you can use the training space but not the real app.' });
        if (r.pending) return reply({ ok: false, pending: true, email: r.email, name: r.name || '',
          error: 'Your request has been sent to the admins. You can come in once one of them approves it.' });
        if (r.declined) return reply({ ok: false, declined: true, email: r.email,
          error: 'This account has not been approved for the app. Ask an admin to add it.' });
        return reply({ ok: true, result: r });
      } catch (err) { return reply({ ok: false, error: String(err && err.message || err) }); }
    }
    if (action === 'signOut') { auth.signOut(p.s); return reply({ ok: true }); }
    // Google's spreadsheet side, calling in with the shared secret.
    if (/^(reportExport|reportWriteBack|reportImport|reportState|reportBackup|reportBackupDone|mailTake)$/.test(action)) {
      const out = bridge(p);
      if (action === 'mailTake' && out.ok) { try { await notify.sendPush(); } catch (err) { console.log('push: ' + err); } }   // b430: phones too, each minute
      return reply(out);
    }
    /* b464 (Gita, 18 Dec: "The pre-order spreadsheet - can we do this on the back end without having to have
       it be a menu item/visible on the app? Can we just have it run somehow?"): the app's own Google script
       reads the sheet every 5 minutes and hands the rows in here, with the shared secret. */
    if (action === 'poSheetFeed') {
      if (!reportSecret || String(p.secret || '') !== reportSecret) return reply({ ok: false, error: 'Not allowed.' });
      return reply(poFeedTake(p));
    }
    // The practice server reads the last rows from here (its own secret).
    if (action === 'poFeedGet') {
      if (!practiceSecret || String(p.secret || '') !== practiceSecret) return reply({ ok: false, error: 'Not allowed.' });
      return reply({ ok: true, result: poFeedsAll(Number(p.since) || 0) });
    }
    // A phone still pointed at Google, passed on by Google (Phase 3): answered as it always was.
    if (action === 'relay') return relay(p);
    const linkKey = String(p.k || '').trim();
    let me = linkKey ? null : auth.check(p.s);
    // The practice space, for those given it (b332).
    if (practice && me && !(await mayPractice(me)))
      return reply({ ok: false, noPractice: true, error: NO_PRACTICE, me: auth.person(me) });
    /* b677 (Gita chose "A short welcome page only", 28 Dec 2026, 7:05 PM IST): someone in the app with no role yet gets who they
       are and nothing else: no sales, stock, cash, names or notifications. Everything not named here is refused. */
    if (me && !auth.isAdmin(me) && auth.noRoleOf(me) && !auth.grantsOf(me).length && !/^(me|setMyName|ping)$/.test(action))
      return reply({ ok: false, noAccess: true, me: meInfo(me), error: 'You are signed in, but none of your roles can be used in the app yet: you have not been given one.' });
    // b500: Solo training, a copy for the phone to keep (practice only; read only here, nothing is written).
    if (action === 'soloCopy') {
      if (!practice || !me) return reply({ ok: false, error: 'Solo training is in the training space, signed in.' });
      app.sheetMemoClear_(); app.setSeasonContext_(''); app.flushStockMoves_();
      const props = kv.allProps();
      Object.keys(props).forEach(k => { if (/^(dirtyLocs|cfInFlight|shareDirty|CF_|lastRenderError|vapidJwk|liveAccess)/.test(k)) delete props[k]; });
      const copy = { tables: realAuth.isDev(me) ? exportAll() : noReal(exportAll()), props, people: auth.peopleRows(), owners: auth.ownerList(),
        admins: exec('SELECT email, name, addedBy, addedAt FROM admin') };
      return reply({ ok: true, result: SOLO_HIDE ? soloHide(copy, me) : copy });
    }
    /* b730 (Gita, 31 Dec 2026: "On solo practice, the person needs a "revert to live app" feature."): the same copy as soloCopy, but of
       the live app's records as they are now (read from live, as Start over does; nothing is written here or there). */
    if (action === 'soloCopyLive') {
      if (!practice || !me) return reply({ ok: false, error: 'Solo training is in the training space, signed in.' });
      if (!liveUrl || !liveSecret) return reply({ ok: false, error: 'The training space is not connected to the live app yet.' });
      let r;
      try { const res = await fetchImpl(liveUrl, { method: 'POST', body: JSON.stringify({ action: 'practiceExport', secret: liveSecret }) }); r = JSON.parse(await res.text()); }
      catch (err) { return reply({ ok: false, error: 'The live app could not be reached. Try again in a moment.' }); }
      if (!r || !r.ok) return reply({ ok: false, error: 'The live app would not share a copy: ' + ((r && r.error) || 'no answer') });
      const props = Object.assign({}, r.result.props || {});
      Object.keys(props).forEach(k => { if (/^(dirtyLocs|cfInFlight|shareDirty|CF_|lastRenderError|vapidJwk|liveAccess|mailSeen:|pushSeen:)/.test(k)) delete props[k]; });
      const tables = Object.assign({}, r.result.tables || {}); delete tables._buildnotes;
      const copy = { tables: realAuth.isDev(me) ? tables : noReal(tables), props, people: r.result.people || auth.peopleRows(), owners: r.result.owners || auth.ownerList(),
        admins: exec('SELECT email, name, addedBy, addedAt FROM admin') };
      return reply({ ok: true, result: SOLO_HIDE ? soloHide(copy, me) : copy });
    }
    /* b526 (Gita, 21 Dec Build Note: "Training for app developer - should be able to push settings to all the training
       spaces. If I'm in "group" mode, of course." — she chose "Setup: wording, menu, sections, prices"): an App Developer
       in Training Group stamps the setup (one setting written); each Solo copy, when it next opens, takes the shared
       copy's wording, menu order, sections, titles, prices and permissions, and keeps its own sales and stock. */
    if (action === 'soloPush') {
      if (!practice || !me || !realAuth.isDev(me)) return reply({ ok: false, error: 'Only an App Developer can push settings, in the training space.' });
      const at = Date.now(); kv.setProp('soloSetupAt', String(at));
      return reply({ ok: true, result: { at } });
    }
    // b736: Backups (App Development › Backups), App Developers only.
    if (/^(backupInfo|backupNow|backupLoad|rewindTo)$/.test(action)) {
      if (!me || !realAuth.isDev(me)) return reply({ ok: false, error: 'Only an App Developer can open Backups.' });
      try { return reply({ ok: true, result: await backupAct(me, action, p) }); }
      catch (err) { return reply({ ok: false, error: String(err && err.message || err) }); }
    }
    if (action === 'soloSetup') {
      if (!practice || !me) return reply({ ok: false, error: 'Solo training is in the training space, signed in.' });
      const at = Number(kv.getProp('soloSetupAt') || 0);
      if (!(at > Number(p.since || 0))) return reply({ ok: true, result: { at } });
      const props = {}; SOLO_SETUP_PROPS.forEach(k => { const v = kv.getProp(k); if (v !== null && v !== undefined && v !== '') props[k] = String(v); });
      const meta = app.dbHas_('_meta') ? app.objectsOf_('_meta').filter(m => m && SOLO_SETUP_META.test(String(m.key || '')))
        .map(m => ({ key: String(m.key), value: String(m.value || '') })) : [];
      return reply({ ok: true, result: { at, tables: exportSome(SOLO_SETUP_TABLES), props, meta } });
    }
    // View as someone else (practice only, Universal only).
    TRAIN = !!(practice && me && p.tr && realAuth.isDev(me));
    /* b539: ↶ ↷ belong to the person really signed in, even while they view the
       app as someone else; a link holder is told apart by link and name. */
    /* b547 (Gita, 22 Dec 3:20 PM IST: "The undo/redo buttons need to work EVERYWHERE and IN EVERY SITUATION. They need
       to only undo what's going on for that particular context. In training, they only undo/redo training things. In
       practice, they only undo/redo practice things. Live app, live app things. View as, view as things."): live and
       practice are separate servers already; on the practice server, Training and each View as get their own key,
       so ↶ there reaches only what was done there. */
    let ctx = '';
    if (me && TRAIN) ctx += '|tr';
    const vaCtx = p.va && typeof p.va === 'object' ? p.va : p.vo && typeof p.vo === 'object' ? p.vo : null;   // vo: Developer Override
    if (me && vaCtx) {
      const v = vaCtx;
      ctx += '|va:' + (v.email ? String(v.email).toLowerCase() : String(v.role || '') + '@' + String(v.placeId || '')).slice(0, 120);
    }
    try { app.setUndoKey_(me ? 'e:' + String(me).toLowerCase() + ctx
      : (linkKey && String(p.by || '').trim() ? 'k:' + linkKey + ':' + String(p.by).trim().toLowerCase().slice(0, 40) : '')); } catch (err) {}
    let real = '';                            // b658: the App Developer acting as someone
    const armAs = () => { try { if (real) app.setUndoKey_('e:' + me); app.setRealBy_(action === 'ping' ? '' : real, real ? realAuth.nameOf(real) : ''); } catch (err) {} };
    if (p.as && typeof p.as === 'object') {
      const r = actAs(me, p.as);
      if (r.error) return reply({ ok: false, actAs: false, error: r.error });
      if (/^push/.test(action)) return reply({ ok: false, error: 'Stop acting as someone to choose notifications for your own phone.' });
      if (action === 'supportSeen') return reply({ ok: true });   // looking does not mark their messages as read
      real = String(me).toLowerCase(); me = r.email; delete p.va; delete p.vo;
    }
    // Theirs to \u21b6 as well; the App Developer's own \u21b6 reaches only what they did as them (Code.gs undoMine_).
    armAs();
    VA_TR = false;
    if (me && p.va && typeof p.va === 'object') { me = viewAs(me, p.va); VA_TR = !!practice; }
    LAST_TRAINEE = isTrainee(me);
    practiceRules(!LAST_TRAINEE);   // b718
    // The people Universal may view the app as (practice only), or an App Developer may act as (b658), with what was done so.
    if (action === 'viewAsList' || action === 'actAsList') {
      if (action === 'actAsList') { if (!ACT_AS_ON || !me || !realAuth.isDev(me)) return reply({ ok: false, error: 'Acting as someone is for App Developers only.' }); }
      else if (!practice || !me || !realAuth.isAdmin(me)) return reply({ ok: false, error: 'View as is for Universal, in the practice space.' });
      const P = places(), by = {};
      auth.allGrants().forEach(g => { const x = (by[g.email] = by[g.email] || { email: g.email, name: g.name || g.googleName || g.email.split('@')[0], roles: [] });
        x.roles.push(people.describe(P, g)); if (auth.isPracticeOnly(g)) x.practiceOnly = true; });   // b475: trainees marked
      if (action === 'actAsList') {
        app.sheetMemoClear_(); app.setSeasonContext_('');
        return reply({ ok: true, result: { log: app.realList_(), people: Object.values(by).filter(x => x.email !== String(me).toLowerCase() && !realAuth.isOwner(x.email))
          .sort((a, b) => a.name.localeCompare(b.name)) } });
      }
      return reply({ ok: true, result: { people: Object.values(by).sort((a, b) => a.name.localeCompare(b.name)),
        roles: people.ROLE_ORDER.map(r => ({ role: r, name: people.ROLES[r].name, kind: people.ROLES[r].kind })),
        places: { seasons: P.raw.seasons, regions: P.raw.regions, events: P.raw.events } } });
    }
    if (action === 'ping') {                                       // the revision number, nothing more
      // Notification emails are worked out now and then, on someone's ping (b382).
      /* b517: worked out only when something was saved since the last time, and once an hour anyway (reminders
         that come with the date). Working it out reads most of the records. */
      try { if (mailDue()) { const m = notify.check(true); mailDone(); await notify.sendOn(m); } await notify.sendPush(); } catch (err) { console.log('mail tick: ' + err); }
      try { await poFeedPull(); } catch (err) { console.log('pre-order feed: ' + err); }
      try { await freezeDue(); } catch (err) { console.log('event rates: ' + err); }
      try { autoSweep(); } catch (err) { console.log('auto close sweep: ' + err); }
      const out = answer(e);
      // ...and, for someone who can give logins, how many sign-in requests are waiting.
      if (!me) return out;
      const o = JSON.parse(out);
      if (auth.isAdmin(me) || people.givesAny(places(), auth.grantsOf(me), false)) o.requests = auth.requestCount();
      return reply(o);
    }
    // The exchange rate on a day (b260): for an expense paid back in another currency.
    if (action === 'fxOn') {
      if (!linkKey && !me) return reply({ ok: false, signIn: true, error: 'Please sign in with Google to use the app.' });
      try { return reply({ ok: true, result: await fxOn(p.date, p.from, p.to) }); }
      catch (err) { return reply({ ok: false, error: String(err && err.message || err) }); }
    }
    if (!linkKey && !me) {
      return reply({ ok: false, signIn: true, error: 'Please sign in with Google to use the app.' });
    }
    /* What waits on me (b382): requests made of me and my To Do, in every role I hold. Read only. */
    if (action === 'notices') {
      if (!me) return reply({ ok: false, error: 'Sign in to see your notifications.' });
      try { const pr = auth.prefsOf(me) || {}, lc = String(me).toLowerCase();
        /* b517: the answer is kept (one row a person) until something it depends on changes: any save (the
           revision), roles, this person's settings, sign-in requests, permissions, low stock lines, view as, or the hour. Working it out
           on a server just woken from sleep read about 2,000 rows; the kept answer is one. */
        const stamp = hashStr([rev(), Math.floor(Date.now() / 3600e3), JSON.stringify(exec('SELECT id, email, role, placeId FROM grant_ ORDER BY id')),
          JSON.stringify(pr), auth.isAdmin(me) ? 1 : 0, auth.requestCount(), JSON.stringify(p.va || ''), TRAIN ? 1 : 0, LAST_TRAINEE ? 1 : 0, CODE_BUILD]
          .concat(['permKnown', 'permTable', 'permPeople', 'lowStock', 'supportCats', 'liveOwners'].map(k => kv.getProp(k) || '')).join('|'));
        let body = null;
        try { const o = JSON.parse(kv.getTemp('ntc:' + lc) || 'null'); if (o && o.h === stamp) body = o.b; } catch (err) {}
        if (!body) {
          /* b533 (Gita, 22 Dec: "Global sees EVERYTHING, knows EVERYTHING, EVERYWHERE ... Everything happening should be
             visible on that page."): Universal's own 🔔 To Do covers every region, not only Global Level's own place.
             Practice first; only this list (the emails and pushes keep their own reach). */
          const items = notify.forPerson(me, { eye: GLOBAL_EYE_ON });
          app.sheetMemoClear_(); app.setSeasonContext_('');
          body = { items, mine: app.stockReqsMine_(lc).concat(app.supportMine_(lc)), lowOff: notify.lowDismissed(me) };
          try { kv.putTemp('ntc:' + lc, JSON.stringify({ h: stamp, b: body }), 3600); } catch (err) {}
        }
        return reply({ ok: true, result: { items: body.items, mail: pr.mail || '', push: pr.push || '', mine: body.mine, lowOff: body.lowOff, lowOffMap: (pr.lowOff && typeof pr.lowOff === 'object') ? pr.lowOff : {} } }); }
      catch (err) { return reply({ ok: false, error: String(err && err.message || err) }); }
    }
    /* b492: Build Notes, read when opened. App Developers only. */
    if (action === 'buildNotes') {
      if (!BNOTE_ON) return reply({ ok: false, error: 'Build Notes are in the practice app for now.' });
      if (!me || !auth.isDev(me)) return reply({ ok: false, error: 'Build Notes are for App Developers only.' });
      try { app.sheetMemoClear_(); app.setSeasonContext_(''); bnAutoBuilt(); return reply({ ok: true, result: app.buildNotesAll_() }); }
      catch (err) { return reply({ ok: false, error: String(err && err.message || err) }); }
    }
    /* b619: the Cash Tracker's figures. Every season for Universal, All Sales and Finance; anyone else, only the cash they reconcile. */
    if (action === 'cashState') {
      if (!CASH_PEOPLE_ON) return reply({ ok: false, error: 'This is in the practice app for now.' });
      if (!me) return reply({ ok: false, error: 'Sign in to see the Cash Tracker.' });
      try { app.sheetMemoClear_();
        const all = auth.isAdmin(me) || auth.grantsOf(me).some(g => ['F', 'FA', 'AS'].indexOf(g.role) >= 0);
        return reply({ ok: true, result: app.cashStateFor_(all ? '' : String(me).toLowerCase()) }); }
      catch (err) { return reply({ ok: false, error: String(err && err.message || err) }); }
    }
    /* b642: the Cash Tracker's Movement log, all of it: Universal, Finance and All Sales everywhere; a Season Lead or
       Regional Lead, everything in the seasons or regions they lead. Anyone else gets nothing extra. */
    if (action === 'cashLog') {
      if (!me) return reply({ ok: false, error: 'Sign in to see the Cash Tracker.' });
      try { app.sheetMemoClear_();
        const gs = auth.grantsOf(me), all = auth.isAdmin(me) || gs.some(g => ['F', 'FA', 'AS'].indexOf(g.role) >= 0);
        const sl = gs.filter(g => g.role === 'SL').map(g => g.placeId), rl = gs.filter(g => g.role === 'RL').map(g => g.placeId);
        if (!all && !sl.length && !rl.length) return reply({ ok: true, result: null });
        return reply({ ok: true, result: app.cashLogFor_(all, sl, rl) }); }
      catch (err) { return reply({ ok: false, error: String(err && err.message || err) }); }
    }
    /* b462: Support › Help Requests — every call for help made of me, and every one I made, open or closed. */
    if (action === 'supportList') {
      if (!me) return reply({ ok: false, error: 'Sign in to see your calls for help.' });
      try { const em = String(me).toLowerCase(); app.sheetMemoClear_(); app.setSeasonContext_('');
        const nm = (() => { try { return auth.nameOf(em) || ''; } catch (err) { return ''; } })();
        return reply({ ok: true, result: { forMe: app.supportForMe_(em), mine: app.supportMine_(em, nm).sort((a, b) => b.at - a.at), passed: app.supportForMe_(em, true, nm) } }); }
      catch (err) { return reply({ ok: false, error: String(err && err.message || err) }); }
    }
    // b455: the people in the app (receivers, support), the kinds of support request and who fields them.
    if (action === 'peopleDir' || action === 'supportInfo') {
      try {
        const dir = directory(!!me, action === 'peopleDir' && !!me && !!p.more);
        if (action === 'peopleDir') return reply({ ok: true, result: dir });
        const cats = supportCats().map(c => ({ id: c.id, name: c.name, who: c.who || 'choose',
          people: (c.people || []).map(e => dir.find(d => d.email === e)).filter(Boolean) }));
        const sug = p.cat ? supportPeople(String(p.cat), { shipId: p.shipId, loc: p.loc }) : [];
        return reply({ ok: true, result: { cats, dir, suggest: sug, may: auth.isAdmin(me) } });
      } catch (err) { return reply({ ok: false, error: String(err && err.message || err) }); }
    }
    /* Low stock alerts (b459): the window's figures, and saving it (Universal only). */
    if (action === 'lowStockInfo' || action === 'lowStockSet') {
      if (!LOW_ON) return reply({ ok: false, error: 'Low stock alerts are in the practice app for now.' });
      if (!auth.isAdmin(me)) return reply({ ok: false, error: 'Only Universal can change the low stock alerts.' });
      try {
        if (action === 'lowStockSet') {
          const known = {}; directory().forEach(d => { known[d.email] = 1; });
          const ppl = v => (Array.isArray(v) ? v : []).map(e => String(e || '').toLowerCase()).filter(e => known[e]).slice(0, 20);
          const review = Math.round(Number(p.review)), critical = Math.round(Number(p.critical));
          if (!(review > 0) || !(critical > 0)) throw new Error('Type a number above 0 for both alerts.');
          if (critical >= review) throw new Error('The Critical number must be lower than the Review number.');
          const cfg = { review, critical, reviewTo: ppl(p.reviewTo), critTo: ppl(p.critTo),
            skip: (Array.isArray(p.skip) ? p.skip : []).map(x => String(x).replace(/[^A-Za-z0-9_\-]/g, '').slice(0, 40)).filter(Boolean).slice(0, 300) };
          const raw = JSON.stringify(cfg);
          if (kv.getProp('lowStock') !== raw) { kv.setProp('lowStock', raw); app.realNote_(action, '', auth.nameOf(me)); }      // one small setting, only when it changed
        }
        const d = lowStockNow();
        return reply({ ok: true, result: { review: d.cfg.review, critical: d.cfg.critical, reviewTo: d.cfg.reviewTo, critTo: d.cfg.critTo,
          where: d.where, titles: d.all, dir: directory() } });
      } catch (err) { return reply({ ok: false, error: String(err && err.message || err) }); }
    }
    if (action === 'supportCatsSet') {
      if (!auth.isAdmin(me)) return reply({ ok: false, error: 'Only Universal and App Developers can change who helps with what.' });
      try {
        const known = {}; directory().forEach(d => { known[d.email] = 1; });
        const list = (Array.isArray(p.cats) ? p.cats : []).slice(0, 20).map((c, i) => ({
          id: String(c.id || ('c' + i + Date.now().toString(36))).replace(/[^A-Za-z0-9_\-]/g, '').slice(0, 30),
          name: String(c.name || '').trim().slice(0, 60),
          who: ['owner', 'sender', 'finance', 'leads', 'choose'].indexOf(c.who) >= 0 ? c.who : 'choose',
          people: (Array.isArray(c.people) ? c.people : []).map(e => String(e || '').toLowerCase()).filter(e => known[e]).slice(0, 5) }))
          .filter(c => c.name);
        if (!list.length) throw new Error('Keep at least one kind of request.');
        kv.setProp('supportCats', JSON.stringify(list)); app.realNote_(action, '', auth.nameOf(me));
        return reply({ ok: true, result: list });
      } catch (err) { return reply({ ok: false, error: String(err && err.message || err) }); }
    }
    if (action === 'instSet' && p.contactId && !linkKey) {
      const pick = directory().find(d => d.email === String(p.contactId).toLowerCase());
      if (!pick) return reply({ ok: false, error: 'Choose the local contact from the app\u2019s people.' });
      p.contactId = pick.email; p.contact = pick.name;
      e = { postData: { contents: JSON.stringify(p) } };
    }
    if (action === 'shipDelegate') {
      if (!SHIPDEL_ON) return reply({ ok: false, error: 'Delegating a batch you sent is in the practice app for now.' });
      if (linkKey) return reply({ ok: false, error: 'Sign in to delegate.' });
      const pick = directory().find(d => d.email === String(p.toPerson || '').toLowerCase());
      if (!pick) return reply({ ok: false, error: 'Choose someone who uses the app.' });
      p.toPerson = pick.email; p.toName = pick.name;
      e = { postData: { contents: JSON.stringify(p) } };
    }
    // b468: delegating a stock request or a payment plan: only to someone who uses the app.
    if (((action === 'stockRequestSet' && p.status === 'delegated') || action === 'instDelegate') && !linkKey) {
      const k = action === 'instDelegate' ? 'contactId' : 'toPerson';
      const pick = directory().find(d => d.email === String(p[k] || '').toLowerCase());
      if (!pick) return reply({ ok: false, error: 'Choose someone who uses the app.' });
      p[k] = pick.email; if (k === 'contactId') p.contact = pick.name; else p.toName = pick.name;
      e = { postData: { contents: JSON.stringify(p) } };
    }
    /* App Improvement (b483, practice first; Gita, 19 Dec): "When someone fills it out, I get notified in a
       special category called App Upgrades." It always goes to the app's owner, whatever the page sent. */
    if (action === 'supportRequest' && String(p.cat || '') === 'upg' && !linkKey) {
      // b488 (Gita, 19 Dec): live.
      const dir = directory(), owner = (auth.ownerList() || []).map(o => dir.find(d => d.email === String(o || '').toLowerCase())).filter(Boolean)[0];
      if (!owner) return reply({ ok: false, error: 'The app\u2019s owner could not be found.' });
      p.toPerson = owner.email; p.catName = 'App Upgrades';
    }
    // b494: Not Arrived Yet (an Add Stock entry's copies back in transit). Live since b496 (Gita, 20 Dec 10:08 AM IST: "Push live.").
    const NOTARR_ON = true;
    if (action === 'sendShipment' && p.fromAdd && !practice && !NOTARR_ON)
      return reply({ ok: false, error: 'Not Arrived Yet is in the practice app for now.' });
    // b508: choosing the right contact pairing is practice first.
    const CT_PICK_ON = true;   // b515: live (Gita, 20 Dec 10:53 PM IST)
    if (action === 'ctPair' && !CT_PICK_ON) return reply({ ok: false, error: 'Choosing the right contact is in the practice app for now.' });
    // b510: App Development › Saved Contacts: App Developers only, signed in, practice first (not in Training).
    const CT_FIX_ON = true;   // b512: live (Gita, 20 Dec 8:55 PM IST)
    if (action === 'ctFix') {
      if (!CT_FIX_ON) return reply({ ok: false, error: 'Saved Contacts is in the practice app for now.' });
      if (linkKey || !me || !realAuth.isDev(me)) return reply({ ok: false, error: 'Saved Contacts is for App Developers only.' });
    }
    // b492: Build Notes are changed by App Developers only, signed in (never a link).
    if (action === 'buildNoteSave') {
      if (!BNOTE_ON) return reply({ ok: false, error: 'Build Notes are in the practice app for now.' });
      if (linkKey || !me || !auth.isDev(me)) return reply({ ok: false, error: 'Build Notes are for App Developers only.' });
    }
    // b485: re-opening a solved call for help; live since b497 (Gita, 20 Dec: "You can push re-open requests live").
    if ((action === 'supportRequest' || (action === 'supportSet' && p.status === 'passed')) && !linkKey) {
      const pick = directory().find(d => d.email === String(p.toPerson || '').toLowerCase());
      if (!pick) return reply({ ok: false, error: 'Choose someone who uses the app.' });
      p.toPerson = pick.email; p.toName = pick.name;
      e = { postData: { contents: JSON.stringify(p) } };
    }
    /* Request More Stock (b433, Gita 17 Dec: "the requests should go to people, not locations"):
       the people above a place, and a request checked against them. */
    if (action === 'stockReqPlaces') {
      try { app.sheetMemoClear_(); app.setSeasonContext_(''); return reply({ ok: true, result: app.stockReqPlaces_() }); }
      catch (err) { return reply({ ok: false, error: String(err && err.message || err) }); }
    }
    if (action === 'reconPeople') {
      try { return reply({ ok: true, result: reconPeople(p.location, String(p.part || '')) }); }
      catch (err) { return reply({ ok: false, error: String(err && err.message || err) }); }
    }
    if (action === 'reconOwner' && p.email) {
      const pick = reconPeople(p.location, String(p.part || '')).find(x => x.email === String(p.email).toLowerCase());
      if (!pick) return reply({ ok: false, error: 'Choose someone who leads this place or the levels above it.' });
      p.email = pick.email; p.name = pick.name;
      e = { postData: { contents: JSON.stringify(p) } };
    }
    // b742: the team a new event is made with, chosen among the people of its region.
    if (action === 'createEvent' && p.own && Array.isArray(p.own.team) && p.own.team.length) {
      app.sheetMemoClear_(); app.setSeasonContext_('');
      const wh = (app.regionById_(String(p.regionId || '')) || {}).whLoc;
      for (const t of p.own.team) {
        const pick = wh && reconPeople(wh, String(t.part || '')).find(x => x.email === String(t.email).toLowerCase());
        if (!pick) return reply({ ok: false, error: 'Choose someone who leads this place or the levels above it.' });
        t.email = pick.email; t.name = pick.name;
      }
      e = { postData: { contents: JSON.stringify(p) } };
    }
    if (action === 'stockReqPeople') {
      try { return reply({ ok: true, result: stockReqPeople(p.location) }); }
      catch (err) { return reply({ ok: false, error: String(err && err.message || err) }); }
    }
    if (action === 'stockRequest' && p.toPerson) {
      const pick = stockReqPeople(p.location).find(x => x.email === String(p.toPerson).toLowerCase());
      if (!pick) return reply({ ok: false, error: 'Stock can only be requested from someone above this place.' });
      p.toPerson = pick.email; p.toName = pick.name; p.toRegion = pick.toRegion;
      e = { postData: { contents: JSON.stringify(p) } };
    }
    /* Phone notifications (b430): the server's public key, and this phone on or off. */
    if (/^push(Key|Sub|Off|Test)$/.test(action)) {
      if (!me) return reply({ ok: false, error: 'Sign in to get notifications on this phone.' });
      try {
        if (action === 'pushKey') return reply({ ok: true, result: { key: await webPush.publicKey() } });
        if (action === 'pushSub') { pushSubs.put(String(me).toLowerCase(), p.sub); return reply({ ok: true }); }
        if (action === 'pushTest') return reply({ ok: true, result: await notify.pushTest(String(me).toLowerCase(), p.endpoint) });
        pushSubs.dropMine(String(me).toLowerCase(), p.endpoint); return reply({ ok: true });
      } catch (err) { return reply({ ok: false, error: String(err && err.message || err) }); }
    }
    /* b472 (Gita, 19 Dec 03:48 IST: "I still did not get the test emails"): a test email to me, now, through the
       same outbox as every other email, and when Google's mailer last collected emails from it. */
    if (action === 'mailTest') {
      if (!me) return reply({ ok: false, error: 'Sign in to get a test email.' });
      const to = notify.addressOf(String(me).toLowerCase());
      await notify.sendOn([{ to, subject: (practice ? '[Practice] ' : '') + 'Test email from Transcendental Book Sales',
        body: 'This is the test email you asked for from the app. If you can read this, the app\'s emails reach you.\n\n' +
          'Sent ' + new Date().toISOString().replace('T', ' ').slice(0, 16) + ' UTC.' }]);
      return reply({ ok: true, result: { to, takenAt: Number(kv.getProp('mailTakenAt')) || 0, practice: !!practice } });
    }
    /* b470 (Gita: "Receipts in Desktop - just have print and email. Make sure email deploys."): the receipt,
       sent by the app's own mail (the same outbox as the notification emails), to one address. */
    if (action === 'receiptMail') {
      if (!me) return reply({ ok: false, error: 'Sign in to email a receipt.' });
      const to = String(p.to || '').trim();
      if (!/^[^@\s,;]+@[^@\s,;]+\.[^@\s,;]+$/.test(to)) return reply({ ok: false, error: 'That email address does not look right.' });
      const subject = String(p.subject || 'Receipt').replace(/\s+/g, ' ').slice(0, 150);
      const body = String(p.body || '').slice(0, 8000);
      if (!body.trim()) return reply({ ok: false, error: 'The receipt is empty.' });
      // b472: the receipt's PDF, attached (base64, kept small; anything else is dropped, the text still goes).
      const pf = p.pdf && typeof p.pdf === 'object' ? p.pdf : null;
      const pdf = pf && typeof pf.b64 === 'string' && pf.b64.length <= 700000 && /^[A-Za-z0-9+/=]+$/.test(pf.b64)
        ? { name: String(pf.name || 'Receipt.pdf').replace(/[^\w .()\-]/g, '').slice(0, 80).replace(/(\.pdf)?$/i, '.pdf'), b64: pf.b64 } : null;
      try { await notify.sendOn([Object.assign({ to, subject: /receipt/i.test(subject) ? subject : 'Receipt: ' + subject, body }, pdf ? { pdf } : {})]); return reply({ ok: true, result: { to, pdf: !!pdf } }); }
      catch (err) { return reply({ ok: false, error: String(err && err.message || err) }); }
    }
    // Permissions (b234): Universal reads and changes the table.
    if (!linkKey && /^perm(Get|Set)$/.test(action)) {
      if (!auth.isAdmin(me)) return reply({ ok: false, error: 'Only Universal can change permissions.' });
      // b458: Permissions is in App Development, the App Developer's.
      if (action === 'permSet' && !auth.isDev(me)) return reply({ ok: false, error: 'Only an App Developer can change permissions.' });
      const parse = (k, d) => { try { return JSON.parse(kv.getProp(k) || '') || d; } catch (e) { return d; } };
      if (action === 'permSet') journaled(me, action, p, () => {
        const t = people.cleanPermTable(p.table), pp = people.cleanPermPeople(p.people);
        /* In practice, who may use the practice space is the live app's to say
           (b332): this copy keeps its own, untouched. */
        if (practice) {
          const ot = parse('permTable', {}), op = parse('permPeople', {});
          delete t[PRACTICE_KEY]; if (ot[PRACTICE_KEY]) t[PRACTICE_KEY] = ot[PRACTICE_KEY];
          Object.keys(pp).forEach(m => { delete pp[m][PRACTICE_KEY]; if (!Object.keys(pp[m]).length) delete pp[m]; });
          Object.keys(op).forEach(m => { if (op[m][PRACTICE_KEY]) (pp[m] = pp[m] || {})[PRACTICE_KEY] = op[m][PRACTICE_KEY]; });
        }
        kv.setProp('permTable', JSON.stringify(t));
        kv.setProp('permPeople', JSON.stringify(pp));
        // b475: saving Permissions answers the "set permissions for the new feature" To Do (one row, only when it changes).
        const added = people.PERM_CAPS.filter(c => c.added).map(c => c.key), known = parse('permKnown', []);
        if (added.some(k => known.indexOf(k) < 0)) kv.setProp('permKnown', JSON.stringify(added));
      });
      const persons = {};
      auth.allGrants().forEach(g => { const x = persons[g.email] || (persons[g.email] = { email: g.email, name: g.name || g.googleName || g.email, roles: [] });
        if (x.roles.indexOf(g.role) < 0) x.roles.push(g.role); });
      const table = parse('permTable', {}), ppl = parse('permPeople', {});
      // In practice, the live app's answer for the practice space is shown (b332).
      const live = practice ? await liveAccess(true) : null;
      if (live) {
        delete table[PRACTICE_KEY]; if ((live.table || {})[PRACTICE_KEY]) table[PRACTICE_KEY] = live.table[PRACTICE_KEY];
        Object.keys(ppl).forEach(m => { delete ppl[m][PRACTICE_KEY]; if (!Object.keys(ppl[m]).length) delete ppl[m]; });
        Object.keys(live.people || {}).forEach(m => { const v = (live.people[m] || {})[PRACTICE_KEY]; if (v) (ppl[m] = ppl[m] || {})[PRACTICE_KEY] = v; });
      }
      const permRoles = people.PERM_ROLES.filter(r => (r !== 'RS' || REGSELL_ON) && roleOn(r));   // b486: Regional Seller (live since Gita's word, 19 Dec 19:36 IST)
      return reply({ ok: true, result: { caps: people.PERM_CAPS.filter(c => MYCASH_ON || c.key !== MYCASH_KEY), roles: permRoles, names: Object.fromEntries(permRoles.map(r => [r, people.ROLES[r].name])),
        defaults: people.permDefaults(), table, people: ppl, persons: Object.values(persons), practice: !!practice } });
    }
    /* Photos and files on notes (b356, Gita: "Anywhere there is a note, allow
       the user to add a picture"): kept here, in parts like receipts, and named
       in the note's own words as [📎n_…]. Anyone who can use the app (signed in
       with a role, or holding a working link) may add one or open one. */
    if (action === 'noteFilePut' || action === 'noteFileGet') {
      try {
        const okKey = linkKey && (app.roleFor_(linkKey).role !== 'invalid' || /^rb_[A-Za-z0-9]{8,40}$/.test(linkKey));
        if (!(okKey || me)) throw new Error('Sign in to add or open files.');
        return reply({ ok: true, result: action === 'noteFilePut' ? noteFilePut(p) : noteFileGet(p) });
      } catch (err) { return reply({ ok: false, error: String(err && err.message || err) }); }
    }
    /* UPI statement screenshots (b360, Gita: "There has to be a free image
       reader that works better"): read by Cloudflare's own image model, on the
       free daily allowance, no key and nothing to pay. Only the amounts and
       who they were with come back; the picture is not kept here. */
    if (action === 'readShot') {
      try {
        const okKey = linkKey && app.roleFor_(linkKey).role !== 'invalid';
        if (!(okKey || me)) throw new Error('Sign in to read screenshots.');
        return reply({ ok: true, result: await readShot(p) });
      } catch (err) { return reply({ ok: false, error: String(err && err.message || err) }); }
    }
    /* Expenses (b238): anyone signed in, in any role (even one the rest of the
       app cannot use yet), and any link. expenses.js decides who may do what. */
    if (expenses.isAction(action)) {
      // b458: Bring Wording & Settings from Practice is in App Development.
      if (/^finCarry(In|Out)$/.test(action) && !linkKey && !auth.isDev(me))
        return reply({ ok: false, error: 'Only an App Developer can bring settings from practice.' });
      /* An expense's dollars at the rate on its day (b265), looked up here
         (the page's own figure is never taken). */
      if (action === 'expSave') {
        delete p.usdDay; delete p.payDay;
        const cur = String(p.cur || '').toUpperCase(), rc = String(p.reimbCur || '').toUpperCase();
        const day = /^\d{4}-\d{2}-\d{2}$/.test(String(p.date || '')) ? p.date : new Date().toISOString().slice(0, 10);
        const ask = (to, skip) => skip ? Promise.resolve(null) : fxOn(day, cur, to).catch(() => null);
        // Both at once (b267): dollars, and what to pay back in when that is another currency.
        [p.usdDay, p.payDay] = await Promise.all([ask('USD', !cur || cur === 'USD' || Number(p.usdAmt) > 0),
          ask(rc, p.kind !== 'reimburse' || !rc || rc === cur || !/^[A-Z]{3}$/.test(rc))]);
      }
      // Dollars received for several currencies at once (b298): each one's worth that day splits the dollars between them.
      if (action === 'finConvSet') {
        const day = /^\d{4}-\d{2}-\d{2}$/.test(String(p.date || '')) ? p.date : new Date().toISOString().slice(0, 10);
        const curs = [...new Set((Array.isArray(p.parts) ? p.parts : []).map(x => String((x && x.cur) || '').toUpperCase()).filter(c => /^[A-Z]{3}$/.test(c) && c !== 'USD'))].slice(0, 12);
        p.rates = {};
        if (curs.length > 1) (await Promise.all(curs.map(c => fxOn(day, c, 'USD').catch(() => null)))).forEach((r, i) => {
          const x = r && r.rate > 0 ? r : rateNow(curs[i], 'USD', day);       // the nearest day's rate when that day has none
          if (x && x.rate > 0) p.rates[curs[i]] = x.rate; });
      }
      // Undo / redo (b347): a Finance change is journaled like any other, so ↶ can take it back.
      const writes = !expenses.isRead(action) && action !== 'expUndo';
      armAs();   // b658: again, since another request may have been answered while the rates were fetched
      if (writes) { try { app.jrnBegin_(); } catch (e) {} }
      try {
        const result = expenses.handle(action, p, me, linkKey);
        if (writes) { try { app.jrnFinish_(me ? auth.nameOf(me) : String(p.by || 'reimbursement link').slice(0, 60), p.season, action); } catch (e) {} }
        return reply({ ok: true, result });
      }
      catch (err) { if (writes) { try { app.jrnAbort_(); } catch (e) {} } return reply({ ok: false, error: String(err && err.message || err) }); }
    }
    // Who I am, my roles, and the People panel (b222).
    if (!linkKey && /^(me|setMyName|setMyPref|people(List|Add|AddMany|Remove|Decline|MakeReal|SetName|SetDetails|Edit)|emergencyLink)$/.test(action)) {
      try { return reply({ ok: true, result: /^(me|peopleList|emergencyLink)$/.test(action) ? peopleAction(me, action, p)
        : journaled(me, action, p, () => peopleAction(me, action, p)) }); }
      catch (err) { return reply({ ok: false, error: String(err && err.message || err) }); }
    }
    const universal = !linkKey && auth.isAdmin(me);
    /* Anyone else signed in acts in one of their roles: the one the page asks
       for (g), or their first usable one. Code.gs is told who that is directly
       (setTrustedWho_), so nothing in the request can claim more. */
    let acting = null;
    /* Finance may add a payment type from the sale form (b283, Gita), though it
       has no selling role of its own: that one action, as the owner would. */
    /* b619: and transfer cash in the Cash Tracker ("Finance needs access to cash tracker"). A Finance Assistant looks only. */
    const finAdd = !linkKey && !universal && (action === 'addPayType' || (CASH_PEOPLE_ON && action === 'cashPass')) && auth.grantsOf(me).some(g => g.role === 'F');
    let ownUndo = false;
    if (!linkKey && !universal && !finAdd) {
      acting = people.acting(places(), auth.grantsOf(me), String(p.g || ''), ROLES_APART);   // b625
      /* b715 (Gita, Build Note #226: "If I do something from my permission level whatever it is, the undo button should just
         work"): Finance and Finance Assistant (and anyone else with no place in the app) change things in Finance and the Cash
         Tracker, so their own ↶ ↷ go through too. Only their own changes (undoMine_ on the signed-in address), and no state back. */
      if (!acting.who && /^(undo|redo)Last$/.test(action) && auth.grantsOf(me).length) { acting = null; ownUndo = true; delete p.wantState; }
      else if (!acting.who) {
        return reply({ ok: false, noAccess: true, me: meInfo(me),
          error: 'You are signed in, but none of your roles can be used in the app yet. ' +
                 'Your access starts with the next update — or ask the person who added you.' });
      }
    }
    // A signed-in person's own name goes on what they record (sales, cash, the Activity Log).
    if (!linkKey) {
      p.by = auth.nameOf(me);
      delete p.k;
      e = e.postData ? { postData: { contents: JSON.stringify(p) } } : { parameter: p };
    }
    // The Admins panel: who may use the owner's app.
    if (!universal && /^admins(List|Add|Approve|Decline|Remove)$/.test(action)) {
      return reply({ ok: false, error: 'Only Universal can do that.' });
    }
    if (universal && /^admins(List|Add|Approve|Decline|Remove)$/.test(action)) {
      try {
        if (action !== 'adminsList') journaled(me, action, p, () => {
          if (action === 'adminsAdd') auth.add(me, p.email);
          if (action === 'adminsApprove') auth.add(me, p.email);
          if (action === 'adminsDecline') auth.decline(p.email);
          if (action === 'adminsRemove') auth.remove(me, p.email);
        });
        if (action !== 'adminsList') kv.setProp('shareDirty', '1');       // who may open the spreadsheets changed
        return reply({ ok: true, result: auth.list(me) });
      } catch (err) { return reply({ ok: false, error: String(err && err.message || err) }); }
    }
    // Practice: start over from a fresh copy of the live records (Universal).
    if (action === 'practiceReset') {
      if (!practice) return reply({ ok: false, error: 'This is the live app, not the practice space.' });
      if (!universal) return reply({ ok: false, error: 'Only Universal can start the practice space over.' });
      try { await practiceReset(); return reply({ ok: true, result: { copiedAt: Number(kv.getProp('practiceSeeded')) } }); }
      catch (err) { return reply({ ok: false, error: String(err && err.message || err) }); }
    }
    if (practice && SHEET_ACTIONS.test(action))
      return reply({ ok: false, error: 'The practice space does not build spreadsheets. Your real spreadsheets are untouched.' });
    // The owner's spreadsheet requests are passed to Google, which does them.
    /* A Universal who said "no" (or chose some) to spreadsheet access (b355):
       the same map, with the files they have not activated marked. */
    if (universal && action === 'driveMap' && !auth.isOwner(me)) {
      const text = await forwardToGoogle(p);
      try {
        const o = JSON.parse(text);
        if (o && o.ok && o.result) { o.result = people.sheetsMarkOff(o.result, sheetOptOf(me)); o.result.opt = sheetPref(me); }
        return reply(o);
      } catch (err) { return text; }
    }
    if (universal && SHEET_ACTIONS.test(action)) return forwardToGoogle(p);
    /* Anyone else signed in sees only their own files, without the folders (b226). */
    if (!linkKey && !universal && action === 'driveMap') {
      const mine = auth.grantsOf(me);
      if (!people.seesSheets(mine)) return reply({ ok: false, error: 'There are no spreadsheets for your roles.' });
      const text = await forwardToGoogle(p);
      try {
        const o = JSON.parse(text);
        if (o && o.ok && o.result) {
          o.result = people.sheetsMarkOff(people.sheetsMapFor(places(), mine, o.result), sheetOptOf(me));
          o.result.opt = sheetPref(me);
        }
        return reply(o);
      } catch (err) { return text; }
    }
    // Who is asking, told to Code.gs directly: the role acted in, their name, their address (b223).
    if (universal || finAdd || ownUndo) app.setTrustedWho_({ role: 'admin', name: auth.nameOf(me), email: me, owner: auth.isOwner(me), grant: universal ? 'U' : 'F',
      appDev: !!(universal && auth.isDev(me)) });   // b458: Code.gs keeps App Development's actions for App Developers
    if (acting) {
      app.setTrustedWho_(Object.assign({ name: auth.nameOf(me), email: me, grant: acting.grant.role }, acting.who));
      const out = answer(e);
      // Which role this was answered in, so the page can show it.
      if (action === 'getState' || action === 'setSeason') {
        try { const o = JSON.parse(out); if (o && o.ok) { o.acting = acting.grant.id; return reply(o); } } catch (err) {}
      }
      return out;
    }
    return answer(e);
  }

  /* ---- Pre-order spreadsheets, fed from the back (b464) ----
     The rows are kept (one setting per sheet, written only when they change) so the practice
     server can read them too. A sheet connected here is brought up to date at once, as when the
     sheet's own script called in (b462). Practice connects the known sheet by itself; live only
     once someone connects it. */
  const feedRowsKey = id => 'poFeed:' + String(id).replace(/[^A-Za-z0-9_\-]/g, '').slice(0, 80);
  /* b521 (Gita, 21 Dec: "I want pre-order sheets to be completely back-end, nothing on the front end, no menu items"):
     live connects the known sheet (PO_FEEDS_) by itself too, as practice already did. */
  function poFeedRun(sheetId, d) {
    let key = '';
    try { app.sheetMemoClear_(); app.setSeasonContext_(''); key = app.poFeedKey_(sheetId, true); } catch (err) { console.log('pre-order feed key: ' + err); }
    if (!key) return { back: [], changed: 0, connected: false };
    app.setTrustedWho_({ role: 'admin', name: 'Pre-order sheet', email: '', grant: 'U' });
    const out = JSON.parse(answer({ postData: { contents: JSON.stringify({ action: 'poSheetSync', key, header: d.header, rows: d.rows, iso: d.iso, rowNums: d.rowNums }) } }));
    if (!out.ok) throw new Error(out.error || 'The pre-order sheet could not be read.');
    return Object.assign({ connected: true }, out.result || {});
  }
  function poFeedTake(p) {
    try {
      const sheetId = String(p.sheetId || ''); if (!sheetId) throw new Error('Which sheet?');
      const d = { header: Array.isArray(p.header) ? p.header : [], rows: Array.isArray(p.rows) ? p.rows : [], iso: Array.isArray(p.iso) ? p.iso : [], rowNums: Array.isArray(p.rowNums) ? p.rowNums : [] };
      const k = feedRowsKey(sheetId), was = parse(kv.getProp(k), null), body = JSON.stringify(d);
      if (!was || JSON.stringify({ header: was.header, rows: was.rows, iso: was.iso, rowNums: was.rowNums }) !== body)
        kv.setProp(k, JSON.stringify(Object.assign({ at: Date.now() }, d)));
      /* b606 (Gita, 26 Dec: "Yes to both"): live too goes through the pre-orders only when the sheet, or anything saved
         in the app, changed since the last look (b577 did this for practice). Google hands the sheet in every 5 minutes,
         and each look read about 1,800 rows. A look that had something to write in the sheet is always done again. */
      const mark = 'fed:' + sheetId, stamp = () => hashStr(JSON.stringify([CODE_BUILD, rev(), body]));
      jobDue('', 0);   // reads jobsAt once
      if (JOBS_AT[mark] === stamp()) return { ok: true, result: { back: [], changed: 0, connected: true, summary: 'brought up to date' } };
      const out = poFeedRun(sheetId, d);
      if (out.connected && !(out.back || []).length) { JOBS_AT[mark] = stamp(); kv.setProp('jobsAt', JSON.stringify(JOBS_AT)); }
      return { ok: true, result: out };
    } catch (err) { return { ok: false, error: String(err && err.message || err) }; }
  }
  function poFeedsAll(since) {
    const out = {};
    (app.PO_FEEDS_ || []).forEach(f => { const d = parse(kv.getProp(feedRowsKey(f.sheetId)), null); if (d && d.at > since) out[f.sheetId] = d; });
    return out;
  }
  async function poFeedPull() {
    if (!practice || !liveUrl || !liveSecret || !jobDue('po', 180000)) return;
    // Every few minutes the whole (small) sheet; the sync writes only what changed.
    const res = await fetchImpl(liveUrl, { method: 'POST', body: JSON.stringify({ action: 'poFeedGet', secret: liveSecret, since: 0 }) });
    const r = JSON.parse(await res.text());
    if (!r || !r.ok || !r.result) return;
    /* b577 (Gita, 24 Dec: "please make practice a lighter load, as I have it open quite often"): the same sheet, and
       nothing saved here since the last look: there is nothing to bring up to date. Looking read about 1,700 rows. */
    const stamp = () => hashStr(JSON.stringify([CODE_BUILD, rev(), r.result]));
    if (JOBS_AT.poDone === stamp()) return;
    Object.keys(r.result).forEach(id => poFeedRun(id, r.result[id]));
    JOBS_AT.poDone = stamp(); kv.setProp('jobsAt', JSON.stringify(JOBS_AT));   // after the work, which may move the revision on
  }

  /* ---- People and roles (b222; the rules are in people.js) ---- */
  let placesMemo = null;
  function places() {
    const r = rev();
    if (placesMemo && placesMemo.rev === r) return placesMemo.P;
    app.sheetMemoClear_(); app.setSeasonContext_('');
    const P = people.indexPlaces(app.placesForAuth_());
    placesMemo = { rev: r, P };
    return P;
  }
  /* b677 (Gita, 28 Dec 2026, 7:06 PM IST: "please get in touch with [APP DEVELOPER NAME + WHATSAPP]"): the App Developer who
     added them, else the owner; the first of them with a WhatsApp number on their Profile. */
  function devFor(me) {
    const by = String((auth.noRoleOf(me) || {}).addedBy || '').toLowerCase(), own = auth.ownerList() || [];
    const L = [by].filter(e => e && auth.isDev(e)).concat(own.filter(e => e !== by)), num = e => auth.contactOf(e).whatsapp;
    const e = L.find(num) || L[0];
    return e ? { name: auth.nameOf(e), whatsapp: num(e) } : {};
  }
  function meInfo(me) {
    const P = places(), mine = auth.grantsOf(me), owner = auth.isOwner(me);
    const all = auth.allGrants();
    const together = people.groupsOf(P, mine, ROLES_APART), whole = auth.isAdmin(me);   // b568: roles that share a place work together
    /* b745 (Gita, 1 Jan 2027: "When there is no person set, it should say the name of the Regional Lead."): the Regional Leads of the
       regions a role sells in, its Season Leads where a region has none. */
    const rlsOf = rid => { const r = P.regions[rid]; if (!r) return []; const of = (role, id) => all.filter(x => x.role === role && x.placeId === id);
      const L = of('RL', rid); return (L.length ? L : of('SL', r.seasonId)).map(x => ({ email: x.email, name: x.name || x.googleName || x.email.split('@')[0], regionId: rid })); };
    const grants = mine.map(g => {
      const d = people.describe(P, g);
      if (CASHTO && !isTrainee(me)) { const k = (people.ROLES[g.role] || {}).kind, L = (k === 'event' ? [(P.events[g.placeId] || {}).regionId] : k === 'region' ? [g.placeId] : g.role === 'GS' ? Object.keys(P.regions) : []).flatMap(rlsOf); if (L.length) d.rls = L; }
      if (d.usable) d.group = whole ? 'all:' : together[g.id];
      // At an event: its Event Leads by name, so a Seller can "Hand your cash to Gita" (b223).
      if ((people.ROLES[g.role] || {}).kind === 'event') d.leads = all.filter(x => x.role === 'EL' && x.placeId === g.placeId && x.email !== me)
        .map(x => ({ email: x.email, name: x.name || x.googleName || x.email.split('@')[0] }));
      /* b486: a Regional Seller hands its cash to the Event Lead of the event it is at, so each lead says where. */
      if (g.role === 'RS') d.leads = all.filter(x => x.role === 'EL' && x.email !== me && P.events[x.placeId] && P.events[x.placeId].regionId === g.placeId)
        .map(x => ({ email: x.email, name: x.name || x.googleName || x.email.split('@')[0], eventId: x.placeId }));
      /* b712: a Global Seller hands their cash to someone at Global Level: the owner and those with Universal. */
      // b733: at an event, its Event Leads too.
      if (g.role === 'GS') { const seen = {}, els = all.filter(x => x.role === 'EL' && x.email !== me && P.events[x.placeId])
          .map(x => ({ email: x.email, name: x.name || x.googleName || x.email.split('@')[0], eventId: x.placeId })); d.leads = (auth.ownerList() || []).concat(all.filter(x => people.isU(x.role)).map(x => x.email))
        .map(e => String(e).toLowerCase()).filter(e => e && e !== me && !seen[e] && (seen[e] = 1)).map(e => ({ email: e, name: auth.nameOf(e) })).sort((a, b) => a.name.localeCompare(b.name)).concat(els); }
      return d;
    });
    if (owner) grants.unshift({ id: '', role: 'AD', roleName: 'App Developer', placeId: '', place: 'Everywhere',   // b460: Gita's own access, named as it is
      group: 'all:', active: true, why: '', usable: true, owner: true });
    return Object.assign(auth.person(me), mine.length || owner || !me || !auth.noRoleOf(me) ? {} : { noRole: true, devContact: devFor(me) }, {   // b677
      universal: auth.isAdmin(me), grants,
      // b458: App Developer (the owner, or the role): the App Development menu.
      appDev: !!me && auth.isDev(me),
      trainee: isTrainee(me),   // b484: Practice Only Access sees only what is live
      netSales: seesNet(me, mine),
      myCashWin: myCashWin(me, mine),   // b581
      // b488 (Gita, 19 Dec 21:17 IST): "All permissions should have access to the practice space."
      practiceOk: !practice && !!me && (auth.isAdmin(me) || mine.length > 0),
      prefs: me ? auth.prefsOf(me) : {},
      // b355: ask about the spreadsheet backup the first time they sign in (not Sellers or Event Leads).
      sheetsAsk: !!me && people.sheetAsk(mine, (auth.prefsOf(me) || {}).sheets, auth.firstGrantAt(me), sheetsAskFrom(), owner),
      sheetsOpt: me ? (owner ? 'all' : sheetOptOf(me)) : 'none',
      seesPeople: people.seesPeople(mine, owner),
      givesLogins: people.givesAny(P, mine, owner),
      // Events they may hand an emergency link for.
      linkEvents: emLinkOff() ? [] : P.raw.events.filter(ev => mayLink(P, me, ev.id)).map(ev => ({ id: ev.id, label: people.placeLabel(P, 'S', ev.id) }))
    });
  }
  /* Net Sales on the sales side (b328, Gita): Universal and Finance, and anyone
     the Permissions table gives "See cost totals and money after costs" (a
     person's own setting wins over their roles). */
  function seesNet(me, mine) {
    if (!me) return false;
    if (auth.isAdmin(me)) return true;
    const parse = (k) => { try { return JSON.parse(kv.getProp(k) || '') || {}; } catch (e) { return {}; } };
    return permAllows(me, (mine || []).map(g => g.role), 'see_cost_totals_and_money_af', parse('permTable'), parse('permPeople'));
  }
  /* The "My cash" window in the totals bar (b581): their own setting, which wins everywhere, and what each of their
     roles gives, since a role only counts at its own places (App Developers follow Universal's column). Nothing while
     the row is not in use: the page then shows it to Sellers, as before. */
  const MYCASH_KEY = 'my_cash_window';
  function myCashWin(me, mine) {
    if (!MYCASH_ON || !me) return undefined;
    const row = propJSON('permTable')[MYCASH_KEY] || {}, defs = people.permDefaults()[MYCASH_KEY], roles = {};
    (mine || []).map(g => g.role).concat(auth.isAdmin(me) ? ['U', 'AD'] : []).forEach(r => { const k = r === 'AD' ? 'U' : r; roles[r] = row[k] || defs[k] || 'n'; });
    return { own: (propJSON('permPeople')[String(me).toLowerCase()] || {})[MYCASH_KEY] || '', roles };
  }
  /* One row of the Permissions table for one person: their own setting wins,
     else the most any of their roles gives (anything but "no" allows). */
  function propJSON(k) { try { return JSON.parse(kv.getProp(k) || '') || {}; } catch (e) { return {}; } }
  function permAllows(me, roles, KEY, table, ppl) {
    const own = ((ppl || {})[String(me).toLowerCase()] || {})[KEY];
    if (own) return own !== 'n';
    const defs = people.permDefaults();
    return (roles || []).some(r => { const v = ((table || {})[KEY] && table[KEY][r]) || (defs[KEY] || {})[r];
      return v && v !== 'n'; });
  }
  /* The practice space (b332, Gita): Universal, and whoever the LIVE app's
     Permissions give "Use the practice space" (by their live roles, or for
     them by name). Asked of the live app at most once a minute; when it cannot
     be reached, the last answer it gave (or, never asked, this copy's own). */
  const PRACTICE_KEY = 'use_the_practice_space';
  let ACCESS = null;
  async function liveAccess(fresh) {
    if (!practice || !liveUrl || !liveSecret) return null;
    if (!fresh && ACCESS && Date.now() - ACCESS.at < 60000) return ACCESS.d;
    try {
      const res = await fetchImpl(liveUrl, { method: 'POST', body: JSON.stringify({ action: 'practiceAccess', secret: liveSecret }) });
      const r = JSON.parse(await res.text());
      if (r && r.ok && r.result) {
        ACCESS = { at: Date.now(), d: r.result };
        const keep = JSON.stringify({ table: r.result.table, people: r.result.people, grants: r.result.grants, owners: r.result.owners });
        if (kv.getProp('liveAccess') !== keep) kv.setProp('liveAccess', keep);
        return ACCESS.d;
      }
    } catch (err) { /* the live app is out of reach for now */ }
    if (ACCESS) return ACCESS.d;
    try { return JSON.parse(kv.getProp('liveAccess') || '') || null; } catch (e) { return null; }
  }
  async function mayPractice(email) {
    // A practice server not joined to a live app (a test copy) is open as before.
    if (!practice || !email || !liveUrl || !liveSecret) return true;
    email = String(email).toLowerCase();
    if (realAuth.isAdmin(email)) return true;
    // A "no" is asked again of live straight away, so a box just ticked there works at once.
    return practiceBy(email, await liveAccess()) || practiceBy(email, await liveAccess(true));
  }
  function practiceBy(email, d) {
    if (!d) {
      const parse = (k) => { try { return JSON.parse(kv.getProp(k) || '') || {}; } catch (e) { return {}; } };
      if (realAuth.grantsOf(email).length) return true;   // b488: every role (and Practice Only Access, b472)
      return permAllows(email, realAuth.grantsOf(email).map(g => g.role), PRACTICE_KEY, parse('permTable'), parse('permPeople'));
    }
    if ((d.owners || []).indexOf(email) >= 0) return true;
    const mineG = (d.grants || []).filter(g => String(g.email).toLowerCase() === email);
    if (mineG.length) return true;   // b488 (Gita): every role may use the practice space
    if (mineG.some(g => String(g.id || '').indexOf('gP_') === 0)) return true;   // b472: Practice Only Access
    const roles = mineG.map(g => g.role);
    if (roles.indexOf('U') >= 0 || roles.indexOf('AD') >= 0) return true;
    return permAllows(email, roles, PRACTICE_KEY, d.table, d.people);
  }
  const NO_PRACTICE = 'The practice space is only for the people who have been given it. ' +
    'Ask Universal to give you "Use the practice space" in Permissions. The real app is open to you as always.';
  /* The live side of that question: the Permissions table and who holds which
     role, for the practice server (with the practice phrase, as practiceExport). */
  function practiceAccess(p) {
    if (!practiceSecret || String(p.secret || '') !== practiceSecret) return { ok: false, error: 'Not allowed.' };
    const parse = (k) => { try { return JSON.parse(kv.getProp(k) || '') || {}; } catch (e) { return {}; } };
    const rows = auth.peopleRows();
    return { ok: true, result: { table: parse('permTable'), people: parse('permPeople'), owners: auth.ownerList(),
      grants: rows.grants.filter(g => g.role !== 'N').map(g => ({ id: g.id, email: g.email, role: g.role })), rows } };
  }
  /* b518 (Gita, 20 Dec Build Note: "You can remove "Emergency sales link" from app access we will no longer need that
     functionality. If there are any remnants of that functionality that would impact operations, speed, or cloudflare
     usage, please remove it."): no more emergency links are made, and "who may make one" is no longer worked out for
     every event on each sign-in. Practice first (trainees still see the live app). Links already given keep working
     until their event closes, as before. */
  const emLinkOff = () => true;   // b521 (Gita, 21 Dec): the Emergency sales link is gone on live too
  /* An emergency link (Seller permissions, one event): Event Leads and above. */
  function mayLink(P, me, eventId) {
    if (auth.isAdmin(me)) return !!P.events[eventId];
    if (!P.events[eventId] || people.activeState(P, { role: 'S', placeId: eventId }).active === false) return false;
    return auth.grantsOf(me).some(g => ['EL', 'RL', 'SL'].indexOf(g.role) >= 0 &&
      people.activeState(P, g).active && people.mayGive(P, [g], false, 'S', eventId));
  }
  /* A person's name, WhatsApp number and contact email, as their own Profile holds them; only what changed is written.
     b515: a field not sent stays as it is (merging a saved contact sends only the missing WhatsApp number). */
  function setDetails(email, p) {
    const nm = String(p.name || '').replace(/\s+/g, ' ').trim();
    const was = auth.contactOf(email), w = p.phone === undefined ? was.whatsapp : String(p.phone || '').trim(), m = p.mail === undefined ? was.email : String(p.mail || '').trim().toLowerCase();
    // The contact first: it is the one that can be refused.
    if (w !== was.whatsapp || m !== was.email) auth.setPref(email, 'contact', (w || m) ? { whatsapp: w, email: m } : null);
    if (nm && nm !== auth.nameOf(email)) auth.setName(email, nm);
  }
  function peopleAction(me, action, p) {
    const P = places(), mine = auth.grantsOf(me), owner = auth.isOwner(me) || mine.some(g => g.role === 'U' || g.role === 'AD');
    const dev = auth.isDev(me);   // b458: only an App Developer gives or takes App Developer
    if (action === 'me') return meInfo(me);
    if (action === 'setMyName') { auth.setName(me, p.name); return meInfo(me); }
    // Their own settings, e.g. the order they like the books in (b243).
    if (action === 'setMyPref') { if (!me) throw new Error('Sign in to keep your own settings.'); auth.setPref(me, p.key, p.value);
      if (p.key === 'sheets') kv.setProp('shareDirty', '1');        // b355: their spreadsheets are shared, or not, on the next pass
      if (p.key === 'mail') notify.baseline(me, p.value);            // b382: email starts from what is waiting now
      if (p.key === 'push') notify.pushBaseline(me, (auth.prefsOf(me) || {}).push);   // b430: so do phone notifications
      return meInfo(me); }
    if (action === 'emergencyLink') {
      if (emLinkOff()) throw new Error('Emergency sales links are no longer made.');
      const id = String(p.eventId || '');
      if (!mayLink(P, me, id)) throw new Error('You cannot make a link for that event.');
      let key = P.events[id].key;
      if (!key || p.regenerate) {
        // Made as the owner's app would (Code.gs's own setKey), for this one event only.
        const r = JSON.parse(answer({ postData: { contents: JSON.stringify({ action: 'setKey', kind: 'event', id, by: auth.nameOf(me) }) } }));
        if (!r.ok) throw new Error(r.error || 'The link could not be made.');
        key = r.result;
      }
      return { eventId: id, key, label: people.placeLabel(P, 'S', id) };
    }
    if (!people.seesPeople(mine, owner)) throw new Error('You cannot see who has access.');
    /* b677 (Gita, 28 Dec 2026, 7:03 PM IST: "Please allow me to add people to the app without roles, also please allow me to
       batch add people to app", and "if I have phone numbers, please auto-fill that in their profiles"): one person or many,
       each with a role or none, and a phone number for their Profile. Everyone is checked before anything is written;
       all of it is one ↶. A number (or name) someone already has on their Profile is never changed. Live since b679. */
    if (ADD_FREE_ON && (action === 'peopleAddMany' || (action === 'peopleAdd' && (!p.role || p.phone)))) {
      const L = action === 'peopleAdd' ? [p] : Array.isArray(p.people) ? p.people : [];
      if (!people.givesAny(P, mine, owner)) throw new Error('You cannot add people to the app.');
      if (!L.length) throw new Error('There is nobody to add.');
      if (L.length > ADD_MAX) throw new Error('Add up to ' + ADD_MAX + ' people at a time.');
      const seen = {}, nums = {};
      const all = L.map(x => {
        x = x || {};
        const email = String(x.email || '').trim().toLowerCase(), role = String(x.role || ''), who = String(x.name || email || 'someone').slice(0, 60) + ': ';
        if (!auth.isEmail(email)) throw new Error(who + 'enter a full email address, like name@gmail.com.');
        const kind = (people.ROLES[role] || {}).kind, placeId = !role || kind === 'all' ? '' : String(x.placeId || ''), po = !!(role && x.practiceOnly);
        const phone = String(x.phone || '').trim(), dg = phone.replace(/\D/g, '');
        if (phone && (phone[0] !== '+' || dg.length < 8 || dg.length > 15)) throw new Error(who + 'that phone number needs its country code, like +91, and all its digits.');
        if (role) {
          if (!kind) throw new Error(who + 'that role is not known.');
          if (kind !== 'all' && !placeId) throw new Error(who + 'choose where for the role.');
          if (!people.mayGive(P, mine, owner, role, placeId) || (role === 'AD' && !dev) || (role === 'RS' && !regSellOk(me)) || !roleOn(role)) throw new Error(who + 'you cannot give that role there.');
          if (kind !== 'all' && !people.activeState(P, { role, placeId }).active) throw new Error(who + 'that place is closed, so a role there would do nothing.');
          if (((role === 'U' || role === 'AD') && auth.isOwner(email)) || auth.allGrantsAny().some(g => g.email === email && g.role === role && g.placeId === placeId && !!g.practiceOnly === po))
            throw new Error(who + 'they already have that role there.');
        }
        // The same person on two lines: two roles are fine, the same line twice is not.
        const k = [email, role, placeId, po].join('|');
        if (seen[k] || (seen[email] && (!role || !seen[email].role))) throw new Error(who + 'they are in the list twice.');
        const isIn = auth.isOwner(email) || !!auth.noRoleOf(email) || auth.allGrantsAny().some(g => g.email === email);
        if (!role && isIn && !(phone && !auth.contactOf(email).whatsapp)) throw new Error(who + 'they are already in the app.');
        const key = dg.slice(-9);
        if (key && nums[key] && nums[key] !== email) throw new Error(who + 'two people in the list have the same phone number.');
        if (key) nums[key] = email;
        seen[k] = 1; seen[email] = seen[email] || { role };
        return { email, name: String(x.name || '').replace(/\s+/g, ' ').trim(), role, placeId, po, phone, isIn };
      });
      all.forEach(x => {
        if (x.role) auth.addGrant(me, x.email, x.name, x.role, x.placeId, x.po);
        else if (!x.isIn) auth.addNoRole(me, x.email, x.name);
        const c = auth.contactOf(x.email);
        if (x.phone && !c.whatsapp) auth.setPref(x.email, 'contact', { whatsapp: x.phone, email: c.email });
      });
      if (all.some(x => x.role)) kv.setProp('shareDirty', '1');
    } else if (action === 'peopleAdd') {
      const role = String(p.role || ''), placeId = (people.ROLES[role] || {}).kind === 'all' ? '' : String(p.placeId || '');
      if (!people.mayGive(P, mine, owner, role, placeId)) throw new Error('You cannot give that role there.');
      if (role === 'AD' && !dev) throw new Error('Only an App Developer can give App Developer.');
      if (role === 'RS' && !regSellOk(me)) throw new Error('The Regional Seller role is in the practice app for now.');
      if (!roleOn(role)) throw new Error('The Global Seller role is in the practice app for now.');
      if (people.ROLES[role].kind !== 'all' && !people.activeState(P, { role, placeId }).active)
        throw new Error('That place is closed, so a role there would do nothing.');
      auth.addGrant(me, p.email, p.name, role, placeId, !!p.practiceOnly);   // b485: Practice only can be tried in practice too
      kv.setProp('shareDirty', '1');           // the spreadsheets may have someone new to share with (b226)
    }
    const mayDrop = n => !!n && n.email !== me && (owner || n.addedBy === me);   // b677: someone with no role yet
    if (action === 'peopleRemove') {
      const g = auth.grantById(p.id);
      if (g && g.role === 'N') { if (!mayDrop(g)) throw new Error('You cannot remove that person.'); auth.removeGrant(g.id); } else {
      if (!g) throw new Error('That role has already been removed.');
      if (g.role === 'AD' && !dev) throw new Error('Only an App Developer can remove App Developer.');
      if (!people.mayRemove(P, mine, owner, me, g)) throw new Error(g.email === me
        ? 'You cannot remove your own role. Ask someone above you.' : 'You cannot remove that role.');
      auth.removeGrant(g.id);
      kv.setProp('shareDirty', '1'); }
    }
    /* b489: Practice only → real: one role (id), or every one this person may give (all). */
    if (action === 'peopleMakeReal') {
      const mayReal = g => auth.isPracticeOnly(g) && people.mayGive(P, mine, owner, g.role, g.placeId) && (g.role !== 'AD' || dev) && (g.role !== 'RS' || regSellOk(me)) && roleOn(g.role);
      /* b721 (Gita's live Build Note #44, 30 Dec 2026: "I need to be able to select with checkboxes multiple people to take out of
         training mode in the App Access prtocol"): emails = the people ticked; every Training only role of theirs that I may
         give goes, in one ↶. */
      const ticked = Array.isArray(p.emails) ? p.emails.slice(0, 200).map(e => String(e || '').toLowerCase()).filter(Boolean) : null;
      if (ticked) {
        const list2 = auth.allGrantsAny().filter(g => ticked.indexOf(String(g.email).toLowerCase()) >= 0 && mayReal(g));
        if (!list2.length) throw new Error('None of the ticked people has a Training only role you can let in.');
        list2.forEach(g => auth.makeReal(g.id));
        kv.setProp('shareDirty', '1');
      }
      const list = ticked ? [] : p.all ? auth.allGrantsAny().filter(mayReal) : [auth.grantById(p.id)].filter(Boolean);
      if (ticked) { /* done above */ } else {
      if (!p.all && !list.length) throw new Error('That role is no longer listed.');
      if (!p.all && !mayReal(list[0])) throw new Error(auth.isPracticeOnly(list[0]) ? 'You cannot give that role there.' : 'That role is already real.');
      if (!list.length) throw new Error('There are no Practice only roles you can let in.');
      list.forEach(g => auth.makeReal(g.id));
      kv.setProp('shareDirty', '1');
      }
    }
    /* b490 (Gita, 20 Dec: "I need the ability as an app developer to edit people's display names in the App."):
       an App Developer changes the name anyone sees for a person (their Profile name). One row; undoable.
       Practice only for now. */
    if (action === 'peopleSetName') {
      if (!dev) throw new Error('Only App Developers can edit display names.');
      const email = String(p.email || '').toLowerCase();
      if (!email || !(auth.allGrantsAny().some(g => g.email === email) || auth.isOwner(email) || auth.noRoleOf(email))) throw new Error('That person is no longer listed.');
      auth.setName(email, p.name);
    }
    /* b513 (Gita, 20 Dec 9:24 PM IST: "where can I edit app people's information? Please reveal that function in
       practice."): an App Developer changes a person's name, WhatsApp number and contact email (what their own Profile
       holds), in People › ✎. Only what changed is written (the person row, the contact setting); ↶ takes it back. */
    if (action === 'peopleSetDetails') {
      if (!dev) throw new Error('Only App Developers can edit people\u2019s details.');
      const email = String(p.email || '').toLowerCase();
      if (!email || !(auth.allGrantsAny().some(g => g.email === email) || auth.isOwner(email) || auth.noRoleOf(email))) throw new Error('That person is no longer listed.');
      setDetails(email, p);
    }
    /* b567 (Gita, 23 Dec 8:36 PM IST: "I need to be able delete roles for people in app access. I need to be able to edit
       the roles/locations I've given. New Rule: When I ask for an edit function, it means I need to be able to edit
       everything."): App Access › ✎ saves a person's details and roles together, as one change and one ↶. roles: the
       ones changed ({id, role, placeId, practiceOnly}) and new ones (no id); removed: the ids deleted. A role is
       changed by whoever may remove it and may give the new one. Everything is checked before anything is written. */
    if (action === 'peopleEdit') {
      const email = String(p.email || '').toLowerCase(), had = auth.allGrantsAny().filter(g => g.email === email);
      // b677: "No role yet" in the window is a row of its own: given a role it goes by itself, deleted they leave the app.
      const nr = auth.noRoleOf(email), dropNr = !!nr && (Array.isArray(p.removed) ? p.removed : []).indexOf(nr.id) >= 0;
      if (dropNr && !mayDrop(nr)) throw new Error('You cannot remove that person.');
      if (nr) p = Object.assign({}, p, { removed: (Array.isArray(p.removed) ? p.removed : []).filter(id => id !== nr.id),
        roles: (Array.isArray(p.roles) ? p.roles : []).map(x => x && x.id === nr.id ? Object.assign({}, x, { id: '' }) : x) });
      if (!email || !(had.length || nr || auth.isOwner(email))) throw new Error('That person is no longer listed.');
      const details = ['name', 'phone', 'mail'].some(k => p[k] !== undefined);
      if (details && !dev) throw new Error('Only App Developers can edit people\u2019s details.');
      const mine1 = id => {
        const g = had.find(x => x.id === String(id));
        if (!g) throw new Error('One of those roles has changed since. Close this and open it again.');
        if (g.role === 'AD' && !dev) throw new Error('Only an App Developer can change App Developer.');
        if (!people.mayRemove(P, mine, owner, me, g)) throw new Error(email === me ? 'You cannot change your own role. Ask someone above you.' : 'You cannot change that role.');
        return g;
      };
      const gone = (Array.isArray(p.removed) ? p.removed : []).slice(0, 50).map(mine1).map(g => g.id);
      const sets = (Array.isArray(p.roles) ? p.roles : []).slice(0, 50).map(x => {
        const g = x.id ? mine1(x.id) : null, role = String(x.role || ''), kind = (people.ROLES[role] || {}).kind;
        const placeId = kind === 'all' ? '' : String(x.placeId || '');
        if (kind && kind !== 'all' && !placeId) throw new Error('Choose where for each role.');
        if (!(g && g.role === role && g.placeId === placeId)) {      // only the Training only mark changed: its place may since have closed
          if (!people.mayGive(P, mine, owner, role, placeId)) throw new Error('You cannot give that role there.');
          if (role === 'AD' && !dev) throw new Error('Only an App Developer can give App Developer.');
          if (role === 'RS' && !regSellOk(me)) throw new Error('The Regional Seller role is in the practice app for now.');
          if (!roleOn(role)) throw new Error('The Global Seller role is in the practice app for now.');
          if (kind !== 'all' && !people.activeState(P, { role, placeId }).active) throw new Error('That place is closed, so a role there would do nothing.');
        }
        if ((role === 'U' || role === 'AD') && auth.isOwner(email)) throw new Error('They already have that role there.');
        return { id: g ? g.id : '', role, placeId, practiceOnly: !!x.practiceOnly };
      });
      const after = had.filter(g => gone.indexOf(g.id) < 0 && !sets.some(x => x.id === g.id)).concat(sets), seen = {};
      after.forEach(g => { const k = [g.role, g.placeId, !!g.practiceOnly].join('|'); if (seen[k]) throw new Error('They would have the same role in the same place twice.'); seen[k] = 1; });
      if (details) setDetails(email, p);
      // Deleted ones last, so a person is signed out only when nothing usable is left.
      sets.filter(x => !x.id).forEach(x => auth.addGrant(me, email, '', x.role, x.placeId, x.practiceOnly));
      sets.filter(x => x.id).forEach(x => auth.editGrant(x.id, x.role, x.placeId, x.practiceOnly));
      gone.forEach(id => auth.removeGrant(id));
      if (dropNr && !sets.length) auth.removeGrant(nr.id);
      if (sets.length || gone.length) kv.setProp('shareDirty', '1');
    }
    if (action === 'peopleDecline') {
      if (!people.givesAny(P, mine, owner)) throw new Error('You cannot answer sign-in requests.');
      auth.decline(p.email);
    }
    // The list: everyone with a role within my reach, and only those roles.
    const byEmail = {};
    /* b460 (Gita 17 Dec): "people should only be able to see/give permissions to their level and
       lower": App Developer (and the app's owners) only to App Developers. */
    auth.allGrantsAny().forEach(g => {
      if (!people.maySee(P, mine, owner, g)) return;
      if (g.role === 'AD' && !dev) return;
      const d = people.describe(P, g);
      if (g.practiceOnly) d.practiceOnly = true;   // b472: Practice Only Access, shown with its role
      if (g.practiceOnly && people.mayGive(P, mine, owner, g.role, g.placeId) && (g.role !== 'AD' || dev) && (g.role !== 'RS' || regSellOk(me)) && roleOn(g.role)) d.realable = true;   // b489
      d.removable = people.mayRemove(P, mine, owner, me, g) && (g.role !== 'AD' || dev);
      (byEmail[g.email] = byEmail[g.email] || { email: g.email, name: g.name || g.googleName || g.email.split('@')[0], grants: [] }).grants.push(d);
    });
    /* b677: those with no role yet have no place, so Universal and App Developers see them, and whoever added them. */
    auth.noRoles().forEach(n => { if (byEmail[n.email] || !(owner || n.addedBy === me)) return;
      byEmail[n.email] = { email: n.email, name: n.name || n.googleName || n.email.split('@')[0], grants: [{ id: n.id, role: '', roleName: 'No role yet', placeId: '', place: '',
        active: true, why: '', usable: true, noRole: true, addedBy: n.addedBy, removable: mayDrop(n) }] }; });
    const list = Object.values(byEmail).sort((a, b) => a.name.localeCompare(b.name));
    if (owner && dev) auth.list(me).owners.forEach(o => {
      if (!byEmail[o]) list.unshift({ email: o, name: auth.nameOf(o), grants: [] });
      const row = list.find(x => x.email === o);
      row.owner = true;
    });
    /* b513: App Developers see each person's contact details, to edit them. b567: on live too. ✎ has been live since
       b515 but this was not, so it opened with those boxes empty, and saving emptied what the person had. */
    if (dev) list.forEach(x => { const c = auth.contactOf(x.email); x.phone = c.whatsapp; x.mail = c.email; });
    return { me: meInfo(me), people: list, nameEdit: dev, addFree: ADD_FREE_ON,
      requests: people.givesAny(P, mine, owner) ? auth.requests() : [],
      choices: people.giveChoices(P, mine, owner).filter(c => (c.role !== 'AD' || dev) && (c.role !== 'RS' || regSellOk(me)) && roleOn(c.role)) };
  }

  /* ---- The spreadsheets, still made by Google ----

     Google's Apps Script keeps building the readable spreadsheets, exactly as
     before, from a copy of the records it asks for here ("reportExport"). It
     sends back only what it learned while doing it ("reportWriteBack"): the
     spreadsheet and folder ids it keeps in _meta, the Activity Log lines of the
     spreadsheet actions, the last error, and which places still need
     redrawing. Everything else in its copy is thrown away, so it can never
     overwrite a sale made in the meantime.

     Which places need redrawing is handed over, not copied: when Google takes
     them (a "claim") they are cleared here, and a run that never reports back
     is given back after 15 minutes. */
  function bridge(p) {
    if (!reportSecret || String(p.secret || '') !== reportSecret) return { ok: false, error: 'Not allowed.' };
    try {
      app.sheetMemoClear_(); app.setSeasonContext_('');
      app.flushStockMoves_();
      // Notification emails (b382): made now, and handed to Google to send (at most what its daily allowance has left).
      if (p.action === 'mailTake') {
        /* b517: Google asks every minute. The emails are worked out on the same schedule as on a ping (when
           something was saved, else hourly); before, every minute's ask read most of the records. */
        if (mailDue()) { notify.queue(notify.check(true)); mailDone(); }
        return { ok: true, result: notify.take(p.max) };
      }
      if (p.action === 'reportImport') return { ok: true, result: reportImport(p) };
      if (p.action === 'reportBackup') return { ok: true, result: backupCopy() };
      if (p.action === 'reportBackupDone') return { ok: true, result: backupDone(p) };
      if (p.action === 'reportState') return { ok: true, result: reportState(p) };
      return { ok: true, result: p.action === 'reportExport' ? reportExport(String(p.mode || 'tick')) : reportWriteBack(p.back || {}) };
    } catch (err) { return { ok: false, error: String(err && err.message || err) }; }
  }
  const parse = (raw, dflt) => { try { return raw ? JSON.parse(raw) : dflt; } catch (e) { return dflt; } };
  function reportExport(mode) {
    // A run that never came back: its places need drawing still.
    const flying = parse(kv.getProp('cfInFlight'), null);
    if (flying && Date.now() - flying.at > IN_FLIGHT_MS) {
      const d = parse(kv.getProp('dirtyLocs'), {});
      Object.keys(flying.set || {}).forEach(k => { d[k] = 1; });
      kv.setProp('dirtyLocs', JSON.stringify(d));
      if (flying.share) kv.setProp('shareDirty', '1');
      kv.delProp('cfInFlight');
    }
    const dirty = parse(kv.getProp('dirtyLocs'), {});
    const quiet = Date.now() - Number(kv.getProp('lastWriteAt') || 0) >= app.QUIET_MS;
    const reshare = !!kv.getProp('shareDirty');
    // tick: the minute check — only when something needs drawing (or sharing) and nobody is saving.
    if (mode === 'tick' && ((!Object.keys(dirty).length && !reshare) || !quiet || kv.getProp('cfInFlight'))) return { idle: true };
    let claim = '';
    const props = kv.allProps();
    if (mode === 'tick' || mode === 'sync') {
      claim = 'c' + Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
      kv.setProp('cfInFlight', JSON.stringify({ id: claim, at: Date.now(), set: dirty, share: reshare }));
      kv.setProp('dirtyLocs', '{}');
      props.dirtyLocs = JSON.stringify(dirty);
    } else {
      props.dirtyLocs = '{}';          // (a forwarded request draws nothing by itself)
    }
    delete props.cfInFlight;
    delete props.shareDirty;
    if (mode !== 'forward') kv.delProp('shareDirty');
    return { claim, tables: noReal(exportAll()), props, share: sheetShare() };
  }
  /* Who should have each spreadsheet (b226): worked out here, where the roles
     are; Google only makes Drive match it (Code.gs shareSpreadsheets_). */
  function sheetShare() {
    try {
      const prefs = auth.prefAll('sheets'), from = sheetsAskFrom(), firsts = {};
      auth.allGrants().forEach(g => { const m = String(g.email).toLowerCase(); const t = Number(g.addedAt) || 0;
        if (t && (!firsts[m] || t < firsts[m])) firsts[m] = t; });
      return people.sheetsWanted(auth.allGrants(), auth.ownerList(), app.sheetFilesForAuth_(),
        m => people.sheetOpt(prefs[m], firsts[m], from, auth.isOwner(m)));
    } catch (e) { return null; }
  }
  /* Note files (b356). */
  let nfReady = false;
  function nfTable() {
    if (nfReady) return;
    exec('CREATE TABLE IF NOT EXISTS notefile (id TEXT NOT NULL, part INTEGER NOT NULL, parts INTEGER NOT NULL, name TEXT NOT NULL, mime TEXT NOT NULL, size INTEGER NOT NULL, at INTEGER NOT NULL, data TEXT NOT NULL, PRIMARY KEY (id, part))');
    nfReady = true;
  }
  const NF_PART = 500000, NF_MAX = 8 * 1024 * 1024;
  function noteFilePut(p) {
    nfTable();
    const id = String(p.id || '');
    if (!/^n_[a-z0-9]{8,16}$/.test(id)) throw new Error('That file could not be named.');
    const name = String(p.name || 'file').slice(0, 120), mime = String(p.mime || '').slice(0, 80);
    if (!/^(image\/|application\/pdf$)/.test(mime) && !/^(text\/plain|application\/(msword|vnd\.))/.test(mime)) throw new Error('Notes can carry photos, PDFs and documents.');
    let data = String(p.data || ''); const c = data.indexOf(','); if (/^data:/.test(data) && c > 0) data = data.slice(c + 1);
    if (!/^[A-Za-z0-9+/]+=*$/.test(data)) throw new Error('That file could not be read.');
    const size = Math.floor(data.length * 3 / 4);
    if (size > NF_MAX) throw new Error('That file is too big (over 8 MB).');
    if (exec('SELECT id FROM notefile WHERE id = ? AND part = 0', id).length) return { id, name, mime, size };
    const parts = Math.max(1, Math.ceil(data.length / NF_PART));
    for (let i = 0; i < parts; i++) exec('INSERT INTO notefile (id, part, parts, name, mime, size, at, data) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
      id, i, parts, name, mime, size, Date.now(), data.slice(i * NF_PART, (i + 1) * NF_PART));
    return { id, name, mime, size };
  }
  const SHOT_MODELS = ['@cf/mistralai/mistral-small-3.1-24b-instruct', '@cf/meta/llama-4-scout-17b-16e-instruct'];
  const SHOT_ASK = 'This is a screenshot of a UPI / payments app (Google Pay, PhonePe, Paytm, BHIM or a bank app) showing payments. ' +
    'List EVERY payment amount visible, top to bottom, exactly as written. For each give: amount (a number, no commas or currency sign), ' +
    'dir ("in" if money was received or credited, "out" if paid, sent or debited; green or + amounts are usually in, - amounts are out), ' +
    'who (the name of the other person, short), when (the date or time shown, as written, or ""). ' +
    'Two payments that look the same (same person, same amount, even the same time) are separate payments: list each one. ' +
    'Leave out balances, totals, offers, rewards and cashback. If an amount is cut off at the top or bottom edge, leave it out. ' +
    'Answer with JSON only, no other words: {"items":[{"amount":500,"dir":"in","who":"Ravi Kumar","when":"5 Dec, 4:10 pm"}]}';
  function shotItems(text) {
    if (text && typeof text === 'object') return text.items || [];
    const t = String(text || ''), a = t.indexOf('{'), b = t.lastIndexOf('}');
    if (a < 0 || b <= a) return [];
    try { return JSON.parse(t.slice(a, b + 1)).items || []; } catch (e) { return []; }
  }
  async function readShot(p) {
    if (!aiRun) throw new Error('The screenshot reader is not switched on for this server yet.');
    const data = String(p.data || '');
    if (!/^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/]+=*$/.test(data)) throw new Error('That screenshot could not be read.');
    if (data.length > 6 * 1024 * 1024) throw new Error('That screenshot is too big.');
    let last = null;
    for (const model of SHOT_MODELS) {
      try {
        const r = await aiRun(model, { max_tokens: 1500, temperature: 0,
          messages: [{ role: 'user', content: [{ type: 'text', text: SHOT_ASK }, { type: 'image_url', image_url: { url: data } }] }] });
        const items = shotItems(r && r.response !== undefined ? r.response : r).map(x => ({
          amt: Math.round(Number(String((x && x.amount) ?? '').replace(/[^\d.]/g, '')) * 100) / 100,
          dir: /out|paid|sent|debit/i.test(String(x && x.dir)) ? 'out' : 'in',
          who: String((x && x.who) || '').slice(0, 60), when: String((x && x.when) || '').slice(0, 40)
        })).filter(x => x.amt > 0 && x.amt < 1e7).slice(0, 200);
        return { items, model };
      } catch (err) { last = err; console.log('readShot ' + model + ': ' + err); }
    }
    throw new Error('The screenshot reader is busy or has used up today\'s free allowance. Try again later, or add the amounts by hand.' + (last ? '' : ''));
  }
  function noteFileGet(p) {
    nfTable();
    const id = String(p.id || '');
    const head = exec('SELECT name, mime, size FROM notefile WHERE id = ? AND part = 0', id)[0];
    if (!head) throw new Error('That file is no longer kept.');
    if (p.meta) return { id, name: head.name, mime: head.mime, size: head.size };
    const data = exec('SELECT data FROM notefile WHERE id = ? ORDER BY part', id).map(r => r.data).join('');
    return { id, name: head.name, mime: head.mime, size: head.size, data };
  }
  /* Spreadsheet access is asked for from b355 on: anyone given access before
     this moment keeps what they had without being asked. */
  function sheetsAskFrom() {
    let v = Number(kv.getProp('sheetsAskFrom') || 0);
    if (!v) { v = Date.now(); kv.setProp('sheetsAskFrom', String(v)); }
    return v;
  }
  function sheetPref(me) { return (auth.prefsOf(me) || {}).sheets; }
  function sheetOptOf(me) { return people.sheetOpt(sheetPref(me), auth.firstGrantAt(me), sheetsAskFrom(), auth.isOwner(me)); }
  /* Phase 3: the records copied across from Google, replacing what is here.
     The revision moves on past Google's, so every phone fetches afresh. */
  function reportImport(p) {
    const got = importAll(p.tables || {}, p.props || {});
    app.sheetMemoClear_(); app.setSeasonContext_('');
    kv.setProp('rev', String(Number((p.props || {}).rev || 0) + 1));
    app.cacheClear_();
    return got;
  }
  /* One season's state, as the owner's app would see it — to compare with Google's. */
  function reportState(p) {
    const r = JSON.parse(answer({ postData: { contents: JSON.stringify({ action: 'getState', season: String(p.season || '') }) } }));
    if (!r.ok) throw new Error(r.error || 'Could not read that season.');
    return r.state;
  }
  /* A request that reached Google from a phone not yet switched over. Google
     vouches for it with the shared secret, and it is answered exactly as the
     phone expects — so nothing is lost while phones catch up. */
  function relay(p) {
    if (!reportSecret || String(p.secret || '') !== reportSecret) return reply({ ok: false, error: 'Not allowed.' });
    return answer({ postData: { contents: JSON.stringify(p.params || {}) } });
  }
  function reportWriteBack(back) {
    Object.keys(back.meta || {}).forEach(k => {
      if (String(app.getMeta_(k, '')) !== String(back.meta[k])) app.setMeta_(k, back.meta[k]);
    });
    if ((back.activity || []).length) {
      app.activitySheet_();
      const have = new Set(app.objectsOf_('_activity').map(r => String(r.id)));
      back.activity.forEach(row => {
        if (row && row.id && !have.has(String(row.id))) {
          const o = {};
          Object.keys(row).forEach(k => { const v = row[k]; o[k] = (v && typeof v === 'object' && '$d' in v) ? new Date(v.$d) : v; });
          app.dbInsert_('_activity', o);
        }
      });
    }
    if (back.props && 'lastRenderError' in back.props) {
      if (back.props.lastRenderError) kv.setProp('lastRenderError', String(back.props.lastRenderError));
      else kv.delProp('lastRenderError');
    }
    // What Google could not finish: back on the list.
    const failed = back.failed || {};
    if (Object.keys(failed).length) {
      const d = parse(kv.getProp('dirtyLocs'), {});
      Object.keys(failed).forEach(k => { d[k] = 1; });
      kv.setProp('dirtyLocs', JSON.stringify(d));
    }
    const flying = parse(kv.getProp('cfInFlight'), null);
    if (flying && back.claim && flying.id === back.claim) kv.delProp('cfInFlight');
    // Sharing left half done, or a new spreadsheet made: share on the next minute (b226).
    if (back.shareAgain || Object.keys(back.meta || {}).some(k => /SheetId(:|$)/.test(k))) kv.setProp('shareDirty', '1');
    app.cacheClear_(); app.bumpRev_();
    return { done: true };
  }
  /* The owner asked for something only Google can do (build every spreadsheet,
     change where they are filed...): Google does it with a fresh copy of the
     records, reports back through the bridge, and the app gets its answer. */
  async function forwardToGoogle(p) {
    if (!reportUrl || !reportSecret) return reply({ ok: false, error: 'The spreadsheets are not connected to this server yet.' });
    const params = Object.assign({}, p); delete params.s;
    let text;
    try {
      const r = await fetchImpl(reportUrl, { method: 'POST', body: JSON.stringify({ cfForward: true, secret: reportSecret, params }) });
      text = await r.text();
      JSON.parse(text);
    } catch (err) {
      return reply({ ok: false, error: 'Google could not be reached to do that. Try again in a moment.' });
    }
    // "Sync sheet" answers with the state, as it did on Google: this server's own, now.
    if (p.action === 'syncSheets') {
      const r = JSON.parse(text);
      if (!r.ok) return text;
      return answer({ postData: { contents: JSON.stringify({ action: 'getState', season: p.season }) } });
    }
    return text;
  }

  /* ---- The practice space (b231) ----
     A second server, the same code, with its own database. It fills itself
     with a copy of the live records and people, read from the live server
     with a phrase that allows reading a copy and nothing else (PRACTICE_SECRET
     on live, LIVE_SECRET on practice). Nothing is ever sent back, and the
     practice server never reaches the spreadsheets. */
  function practiceExport(p) {
    if (!practiceSecret || String(p.secret || '') !== practiceSecret) return { ok: false, error: 'Not allowed.' };
    app.sheetMemoClear_(); app.setSeasonContext_(''); app.flushStockMoves_();
    const props = kv.allProps();
    Object.keys(props).forEach(k => { if (/^(dirtyLocs|cfInFlight|shareDirty|CF_|lastRenderError|vapidJwk)/.test(k)) delete props[k]; });
    return { ok: true, result: { tables: exportAll(), props, people: auth.peopleRows(), owners: auth.ownerList(),
      todoPrefs: auth.todoPrefRows() } };   // b572: their To Dos, Pending Expenses and dismissed alerts
  }
  /* ---- The read-only key (b253) ----
     Lets Claude, working on the app, read the live records to check its work
     against them: READ_KEY on the server, sent as "key" (or as the
     Authorization header). It can only read: "export" gives every table, the
     settings and the people with their roles (never sign-ins or receipts);
     "state" gives a season as Universal sees it in the app. The only things it
     can change are named below: Build Notes taken to build (b533), the
     list of last year's Big Books (b605) and a tour from before the app (b727). */
  function readOnly(p) {
    const key = String(p.key || '');
    if (!readKey || readKey.length < 24 || key !== readKey) return { ok: false, error: 'Not allowed.' };
    app.sheetMemoClear_(); app.setSeasonContext_('');
    if (p.what === 'export') {
      const props = kv.allProps();
      Object.keys(props).forEach(k => { if (/^(dirtyLocs|cfInFlight|shareDirty|CF_|lastRenderError|vapidJwk)/.test(k)) delete props[k]; });
      return { ok: true, result: { tables: exportAll(), props, people: auth.peopleRows(), owners: auth.ownerList() } };
    }
    if (p.what === 'state') {
      app.setTrustedWho_({ role: 'admin', name: 'Read only', email: '', grant: 'U' });
      const q = { action: 'getState' };
      if (p.season) q.season = String(p.season);
      return JSON.parse(answer({ postData: { contents: JSON.stringify(q) } }));
    }
    /* b492: the Build Notes alone, and a screenshot named in one of them, for building what Gita asked. */
    if (p.what === 'buildnotes') return { ok: true, result: app.buildNotesAll_() };
    /* b533 (Gita, 22 Dec): Claude takes the notes to build: those still under To Build move to Being Built (practice,
       and, since b559, live too; one row a note). With lastyear-list below, the only changes this key can make. */
    if (p.what === 'buildnotes-take') {
      const moved = app.buildNotesTake_();
      if (moved.length) try { app.bumpRev_(); } catch (e) {}
      return { ok: true, result: { moved, notes: app.buildNotesAll_() } };
    }
    /* b605 (Gita, 26 Dec 2026: "I want you to fill it out"): the Big Books sold at last winter's events, which Claude sends
       from her sheets, since the code is public. It changes that one setting and nothing else. Live too since b610 (Gita: "Make this live"). */
    if (p.what === 'lastyear-list') {
      try {
        const r = app.lastYearListSet_(String(p.season || ''), p.list);
        if (r.changed) try { app.bumpRev_(); } catch (e) {}
        return { ok: true, result: r };
      } catch (e) { return { ok: false, error: String(e && e.message || e) }; }
    }
    if (p.what === 'past-tour') return pastTour(p.tour);
    if (p.what === 'rewind-check') return canRewind().then(result => ({ ok: true, result }));   // b736: can this server go back in time? Changes nothing.
    if (p.what === 'file') {
      const id = String(p.id || '');
      if (!app.buildNotesAll_().some(n => n.text.indexOf('[\u{1F4CE}' + id + ']') >= 0)) return { ok: false, error: 'Only files in the Build Notes can be read here.' };
      return { ok: true, result: noteFileGet({ id }) };
    }
    return { ok: false, error: 'Ask for "export", "state", "buildnotes", "buildnotes-take" or "file".' };
  }
  /* b727 (Gita, 30 Dec 2026: "could you generate records here inside that app?"): last winter's Book Tour, which Claude sends from
     her sheets. Each event's dollars at its last day's rates. One Activity Log line in the owner's name, which ↶ takes back whole. */
  async function pastTour(T) {
    try {
      const cur = String((T || {}).cur || ''), days = new Set(), rates = {};
      ((T || {}).regions || []).forEach(r => (r.events || []).forEach(e => { const d = (e.days || []).slice().sort().pop(); if (d && !(e.fx > 0)) days.add(String(d)); }));
      if (days.size > 200) throw new Error('Too many different days.');
      for (const d of days) { const r = await fxOn(d, 'USD', cur, true); if (r && r.rate > 0) rates[d] = { [cur]: r.rate }; }
      practiceRules(true); app.sheetMemoClear_(); app.setSeasonContext_('');
      const own = auth.ownerList()[0] || '', by = own ? auth.nameOf(own) : 'The app';
      let r = null, jrn = '';
      app.jrnBegin_();
      try { r = app.pastTourSet_(T, rates, by); if (r.wrote) jrn = app.jrnDiff_(); }
      finally { app.jrnAbort_(); }
      if (r.wrote) {
        app.activitySheet_();
        app.dbInsert_('_activity', { id: 'Apast' + Date.now().toString(36), ts: new Date(), season: r.seasonId, who: by,
          action: 'pastTour', text: 'Added the season “' + r.name + '” from last year’s sheets: ' + r.regions + ' regions, ' + r.books + ' books sold and given', locs: '', regions: '', moves: '',
          undo: JSON.stringify({ type: 'jrn' }), undoneAt: '', undoneBy: '', parts: '', undoneParts: '', jrn, redo: '', whoKey: own ? 'e:' + own : '' });
        app.sheetMemoClear_(); app.cacheClear_(); app.bumpRev_();
      }
      return { ok: true, result: r };
    } catch (e) { app.sheetMemoClear_(); return { ok: false, error: String(e && e.message || e) }; }
  }
  /* The past tours practice has and live's copy does not, put into the copy, so "Start practice over" keeps them (b727). */
  function pastKeep(tables, props) {
    const ids = app.pastSeasons_(), got = (tables._past || {}).rows || [];
    if (!ids.length || got.length || !app.dbHas_('_past')) return;
    const all = exportAll(), at = (t, c) => all[t] ? all[t].cols.indexOf(c) : -1, S = new Set(ids), R = new Set(), E = new Set();
    const of = (t, c, set) => { const i = at(t, c); return i < 0 ? [] : all[t].rows.filter(r => set.has(String(r[i]))); };
    of('_regions', 'seasonId', S).forEach(r => R.add(String(r[at('_regions', 'regionId')])));
    of('_events', 'regionId', R).forEach(r => E.add(String(r[at('_events', 'eventId')])));
    const add = (t, rows) => {
      if (!rows.length) return;
      const from = all[t].cols, to = tables[t] = tables[t] ? { cols: tables[t].cols.slice(), rows: tables[t].rows.slice() } : { cols: from.slice(), rows: [] };
      from.forEach(c => { if (to.cols.indexOf(c) < 0) { to.cols.push(c); to.rows = to.rows.map(r => r.concat([''])); } });
      rows.forEach(r => to.rows.push(to.cols.map(c => { const i = from.indexOf(c); return i < 0 ? '' : r[i]; })));
    };
    add('_seasons', of('_seasons', 'seasonId', S)); add('_regions', of('_regions', 'seasonId', S)); add('_events', of('_events', 'regionId', R));
    add('_past', of('_past', 'seasonId', S)); add('_expenses', of('_expenses', 'seasonId', S)); add('_costs', of('_costs', 'location', E));
    let a = {}, b = {}; try { a = JSON.parse(kv.getProp('placeDates') || '{}') || {}; b = JSON.parse(props.placeDates || '{}') || {}; } catch (e) {}
    [['seasons', S], ['regions', R], ['events', E]].forEach(([k, set]) => { b[k] = b[k] || {}; set.forEach(id => { if ((a[k] || {})[id]) b[k][id] = a[k][id]; }); });
    props.placeDates = JSON.stringify(b); props.pastSeasons = JSON.stringify(ids);
    // Its sub-regions (Temples, Corporate; b730), beside the ones live has.
    const M = tables._meta, mine = app.subRegionsGet_(), rs = Object.keys(mine.regions).filter(x => R.has(x));
    if (rs.length) {
      const m = M || (tables._meta = { cols: ['key', 'value'], rows: [] }), ki = m.cols.indexOf('key'), vi = m.cols.indexOf('value'), row = m.rows.find(x => x[ki] === 'subRegions');
      let v = {}; try { v = JSON.parse(row ? row[vi] : '{}') || {}; } catch (e) {}
      v.regions = Object.assign({}, v.regions); v.events = Object.assign({}, v.events); v.sales = v.sales || {};
      rs.forEach(x => { v.regions[x] = mine.regions[x]; }); Object.keys(mine.events).forEach(x => { if (E.has(x)) v.events[x] = mine.events[x]; });
      if (row) row[vi] = JSON.stringify(v); else m.rows.push(m.cols.map((c, i) => i === ki ? 'subRegions' : i === vi ? JSON.stringify(v) : ''));
    }
  }
  /* b736 (Gita, 31 Dec 2026: "Let's build both"): the nightly full copy in Google Drive, loading one back, and going back in time.
     The copy: every record, setting, person and role. Read only: making it writes nothing. Google's script asks for it once a
     night (backupTick_ in Code.gs) and says when it is saved (one row written), so Backups can show it. The pictures
     (screenshots and receipts) are counted, not copied. */
  function backupCopy() {
    const props = kv.allProps();
    Object.keys(props).forEach(k => { if (/^(dirtyLocs|cfInFlight|shareDirty|CF_|lastRenderError|vapidJwk|lastBackup|rewindLog)/.test(k)) delete props[k]; });
    const pics = t => { try { const r = exec('SELECT COUNT(*) AS n, SUM(size) AS bytes FROM ' + t + ' WHERE part = 0')[0]; return { n: Number(r.n) || 0, bytes: Number(r.bytes) || 0 }; } catch (e) { return { n: 0, bytes: 0 }; } };
    return { kind: 'tbs-backup', v: 1, at: Date.now(), build: CODE_BUILD, tables: exportAll(), props, people: auth.peopleRows(),
      owners: auth.ownerList(), prefs: auth.prefRows(), pictures: { screenshots: pics('notefile'), receipts: pics('receipt') } };
  }
  function backupDone(p) {
    const s = (v, n) => String(v == null ? '' : v).slice(0, n);
    let was = null; try { was = JSON.parse(kv.getProp('lastBackup') || 'null'); } catch (e) {}
    const by = s(p.by, 60), nightAt = by ? Number(was && (was.nightAt || (!was.by && was.at))) || 0 : Date.now();   // b737: a missed night still shows
    kv.setProp('lastBackup', JSON.stringify({ at: Date.now(), by, nightAt, name: s(p.name, 80), rows: Number(p.rows) || 0, size: Number(p.size) || 0,
      kept: Number(p.kept) || 0, small: !!p.small, folder: /^https:\/\/drive\.google\.com\//.test(String(p.folder || '')) ? s(p.folder, 200) : '' }));
    return { saved: true };
  }
  /* Going back in time is Cloudflare's own (worker.js hands it in as pitr): the whole server, in place, to any moment of the last 30 days. */
  const REWIND_DAYS = 30;
  let REWIND = null;
  async function canRewind() {
    if (!pitr) return { can: false, why: 'This server has no way to go back in time.' };
    try { const b = await pitr.mark() && await pitr.at(Date.now() - 60000); return { can: !!b, why: b ? '' : 'Cloudflare gave no point to go back to.' }; }
    catch (err) { return { can: false, why: String(err && err.message || err).slice(0, 300) }; }
  }
  const rewindLog = () => { try { const l = JSON.parse(kv.getProp('rewindLog') || '[]'); return Array.isArray(l) ? l : []; } catch (e) { return []; } };
  const noteRewind = x => kv.setProp('rewindLog', JSON.stringify([x].concat(rewindLog()).slice(0, 10)));
  const backupLine = (email, action, text) => {
    app.activitySheet_();
    app.dbInsert_('_activity', { id: 'Abk' + Date.now().toString(36), ts: new Date(), season: '', who: auth.nameOf(email), action, text, locs: '', regions: '', moves: '',
      undo: '', undoneAt: '', undoneBy: '', parts: '', undoneParts: '', jrn: '', redo: '', whoKey: 'e:' + String(email).toLowerCase() });
  };
  async function backupAct(me, action, p) {
    const dev = String(me).toLowerCase();
    if (action === 'backupInfo') {
      let last = null; try { last = JSON.parse(kv.getProp('lastBackup') || 'null'); } catch (e) {}
      const out = { practice: !!practice, now: Date.now(), last };
      // The bookmarks themselves stay here.
      if (practice) Object.assign(out, await canRewind(), { days: REWIND_DAYS, log: rewindLog().map(x => ({ id: x.id, kind: x.kind, who: x.who, at: x.at, to: x.to, can: !!x.undo && Date.now() - x.at < REWIND_DAYS * 864e5 })) });
      return out;
    }
    /* b737 (Gita, 31 Dec 2026: "Can we add a "Backup now" option in app developer?"): the same copy, now. Google makes it, as at night. */
    if (action === 'backupNow') {
      if (practice) throw new Error('The copies are of the live app. Open Backups there.');
      const r = JSON.parse(await forwardToGoogle({ action: 'backupNow', by: auth.nameOf(dev) }));
      if (r.ok && r.result && r.result.saved) return { saved: true };
      throw new Error(!r.ok && /could not be reached|not connected/.test(r.error || '') ? r.error
        : !r.ok && !/unknown/i.test(r.error || '') ? 'Google could not save the copy: ' + (r.error || 'no answer')
        : 'Google does not have the newest Code.gs yet. Paste it into Apps Script and deploy a new version, then try again.');
    }
    if (!practice) throw new Error('This can only be done in the practice space for now.');
    if (action === 'backupLoad') {
      const c = p.copy;
      if (!c || c.kind !== 'tbs-backup' || !c.tables || !c.props || !c.people || !(c.people.person || []).length || !(c.tables._seasons && c.tables._books))
        throw new Error('That file is not a full copy of the app.');
      let undo = ''; try { undo = pitr ? await pitr.mark() : ''; } catch (e) {}   // the moment before, so it can be taken back
      fillPractice({ tables: c.tables, props: c.props, people: c.people, owners: c.owners || [], todoPrefs: c.prefs || [] });
      noteRewind({ id: 'R' + Date.now().toString(36), kind: 'load', who: auth.nameOf(dev), at: Date.now(), to: Number(c.at) || 0, undo });
      return { rows: Object.keys(c.tables).reduce((n, t) => n + (c.tables[t].rows || []).length, 0), at: Number(c.at) || 0 };
    }
    // rewindTo: a moment (at), or the moment before one of the changes listed (undo: its id).
    const was = p.undo ? rewindLog().find(x => x.id === String(p.undo)) : null, to = was ? was.at : Number(p.at);
    if (p.undo && !(was && was.undo)) throw new Error('That one can no longer be undone.');
    if (!was && !(to > Date.now() - REWIND_DAYS * 864e5 && to <= Date.now())) throw new Error('Choose a moment in the last ' + REWIND_DAYS + ' days.');
    if (!pitr) throw new Error('This server has no way to go back in time.');
    if (REWIND) throw new Error('The practice space is already going back in time. Try again in a moment.');
    const log = rewindLog(), session = auth.sessionRow(p.s), who = auth.nameOf(dev);
    const mark = was ? was.undo : await pitr.at(to);
    const undo = await pitr.restore(mark);
    REWIND = { kind: was ? 'undo' : 'rewind', me: dev, who, at: Date.now(), to, undo, log, session, rev: Number(kv.getProp('rev') || 0) };
    return { to };
  }
  /* The server restarts into the past, which knows nothing of what came after; the Worker hands these back to it then. */
  let takenAt = 0;                                                    // one request carries it out; another may if that one never did
  const rewindTake = () => { if (!REWIND || Date.now() - takenAt < 15000) return null; takenAt = Date.now(); return REWIND; };
  function rewindFinish(d) {
    const id = 'R' + Number(d.at).toString(36);
    if ((rewindLog()[0] || {}).id === id) return { ok: true };       // told twice
    app.sheetMemoClear_(); app.setSeasonContext_('');
    kv.setProp('rewindLog', JSON.stringify(d.log || []));
    noteRewind({ id, kind: d.kind, who: d.who, at: d.at, to: d.to, undo: d.undo });
    auth.sessionPut(d.session);                                       // who did it stays signed in
    // Past the revision it had, so every phone fetches afresh.
    kv.setProp('rev', String(Math.max(Number(d.rev) || 0, Number(kv.getProp('rev') || 0)) + 1));
    app.cacheClear_();
    const day = new Date(d.to).toLocaleString('en-GB', { timeZone: 'Asia/Kolkata', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit', hour12: true });
    backupLine(d.me, 'rewind', d.kind === 'undo' ? 'Undid a change made in Backups: everything is as it was at ' + day + ' IST' : 'Took everything back to ' + day + ' IST');
    app.sheetMemoClear_(); app.cacheClear_();
    return { ok: true };
  }
  async function practiceReset() {
    if (!practice || !liveUrl || !liveSecret) throw new Error('The practice space is not connected to the live app yet (LIVE_URL and LIVE_SECRET).');
    let r;
    try {
      const res = await fetchImpl(liveUrl, { method: 'POST', body: JSON.stringify({ action: 'practiceExport', secret: liveSecret }) });
      r = JSON.parse(await res.text());
    } catch (err) { throw new Error('The live app could not be reached. Try again in a moment.'); }
    if (!r || !r.ok) throw new Error('The live app would not share a copy: ' + ((r && r.error) || 'no answer'));
    fillPractice(r.result);
  }
  /* Practice becomes this copy: the live app as it is now (above), or a nightly copy from Google Drive (b736). */
  function fillPractice(copy) {
    const keepLog = kv.getProp('rewindLog');                   // b736: what Backups can still take back
    const rev = Number(kv.getProp('rev') || 0);
    const vapid = kv.getProp('vapidJwk');                      // b430: this server's own phone-notification key stays
    /* b511 (Gita, 20 Dec: her practice Build Notes were erased by "Start practice over"): the notes live only
       in practice and wait there to be built, so the copy from live keeps them. Their unchanged rows are not
       rewritten (importAll writes only what differs), and their screenshots (notefile) were never touched. */
    const tables = Object.assign({}, copy.tables || {});
    /* b557: live has Build Notes of its own now (Gita, 23 Dec: "build notes in live and in practice"); practice keeps
       its own and never takes live's. */
    delete tables._buildnotes;
    if (app.dbHas_('_buildnotes')) { const keep = exportAll()._buildnotes; if (keep) tables._buildnotes = keep; }
    /* b572: what each person was already told about is worked out afresh from the new copy (notify.js check and
       checkPush), so a start-over never emails or pushes the live items it brings in. */
    const props = Object.assign({}, copy.props || {});
    Object.keys(props).forEach(k => { if (/^(mailSeen|pushSeen):/.test(k)) delete props[k]; });
    /* b674: last year's gross sales are only in practice so far, so a start-over keeps them. */
    try {
      const own = JSON.parse(kv.getProp('lastYearList') || '{}'), L = JSON.parse(props.lastYearList || '{}');
      if (own.g && !L.g && own.season === L.season) props.lastYearList = JSON.stringify(Object.assign(L, { g: own.g }));
    } catch (e) {}
    try { pastKeep(tables, props); } catch (e) { console.log('past tour kept: ' + e); }   // b727
    importAll(tables, props);
    if (vapid) kv.setProp('vapidJwk', vapid);
    if (keepLog) kv.setProp('rewindLog', keepLog);
    auth.replacePeople(copy.people || {});
    if (Array.isArray(copy.todoPrefs)) auth.replaceTodoPrefs(copy.todoPrefs);
    kv.setProp('liveOwners', (copy.owners || []).join(','));
    kv.setProp('practiceSeeded', String(Date.now()));
    // On past both copies' revisions, so every phone in practice fetches afresh.
    kv.setProp('rev', String(Math.max(rev, Number((copy.props || {}).rev || 0)) + 1));
    app.sheetMemoClear_(); app.setSeasonContext_(''); app.cacheClear_();
    /* The wording as live had it at this copy (b288), so bringing wording back
       to live can tell which side changed a word since: practice, live, or both. */
    const base = {};
    (app.dbHas_('_labels') ? app.objectsOf_('_labels') : []).forEach(x => { if (x && String(x.key)) base[String(x.key)] = String(x.text == null ? '' : x.text); });
    kv.setProp('labelsBase', JSON.stringify(base));
    kv.delProp(YR_KEY); YR_DONE = false;   // b716: live's copy has the old name again
  }

  /* Fetch what the rules asked for and could not have (see google.js). */
  async function fetchWanted() {
    const urls = [...web.wanted];
    web.wanted.clear();
    for (const url of urls) {
      try {
        const r = await fetchImpl(url);
        web.put(url, r.status, await r.text());
      } catch (e) { /* unreachable: the rules carry on without it, as on Google */ }
    }
  }
  /* One currency in another on a given day (b260), as the sales side fetches
     its rates: from the server, never the phone. The European Central Bank's
     day (Frankfurter; a weekend or holiday gives the last working day), and
     for currencies it does not carry (MKD, …) the open currency-api, which has
     every day too. Kept in the web cache, so each day is asked for once. */
  /* The exchange rate on a day (b260), quicker (b267, Gita: "very slow on
     checking the exchange rate"): the three sources are asked at once, each
     given a few seconds, and an answer is kept. When none answers, the
     fallback: the latest rate this server has for the pair (kept fresh every
     hour by the same lookup, refreshFx), else today's rate from the rates the
     sales side already keeps (open.er-api). A fallback says so. */
  const FX_WAIT = 3500;
  const fxKey = (from, to) => from + '>' + to;
  /* Every day's rate this server has found, pair by pair (b269), so a missing
     day can take the rate nearest to it (Gita: "a rate closest to that date"). */
  const fxHist = () => {
    let h = {}; try { h = JSON.parse(kv.getProp('fxHist') || '{}') || {}; } catch (e) { h = {}; }
    // b267 kept only the latest rate a pair (fxLast): each becomes that day's entry.
    if (!Object.keys(h).length) { try { const L = JSON.parse(kv.getProp('fxLast') || '{}') || {};
      Object.keys(L).forEach(k => { if (L[k] && L[k].rate > 0 && L[k].on) h[k] = { [L[k].on]: L[k].rate }; }); } catch (e) {} }
    return h;
  };
  function fxKeep(from, to, r) {
    const all = fxHist(), k = fxKey(from, to), h = all[k] || (all[k] = {});
    if (h[r.on] === r.rate) return;
    h[r.on] = r.rate;
    const days = Object.keys(h).sort(); if (days.length > 400) days.slice(0, days.length - 400).forEach(d => { delete h[d]; });
    const keys = Object.keys(all); if (keys.length > 200) delete all[keys[0]];
    kv.setProp('fxHist', JSON.stringify(all));
  }
  const dayNo = d => Math.round(Date.parse(d + 'T00:00:00Z') / 864e5);
  function rateNow(from, to, date) {
    from = String(from || '').toUpperCase(); to = String(to || '').toUpperCase();
    if (!from || !to) return null;
    if (from === to) return { rate: 1, on: '', src: '' };
    const h = fxHist()[fxKey(from, to)] || {}, days = Object.keys(h).filter(d => h[d] > 0);
    if (days.length) {
      // The nearest day to the one asked for (the later one on a tie); no day asked for: the latest.
      const want = /^\d{4}-\d{2}-\d{2}$/.test(String(date || '')) ? dayNo(date) : Infinity;
      const best = days.sort().reduce((b, d) => !b ? d : (Math.abs(dayNo(d) - want) <= Math.abs(dayNo(b) - want) ? d : b), '');
      return { rate: h[best], on: best, src: 'nearest day found', fallback: true };
    }
    const hit = web.get(RATES_URL);
    let j = null; try { j = hit && hit.code === 200 ? JSON.parse(hit.text) : null; } catch (e) { j = null; }
    const R = j && j.rates;
    if (R && Number(R[from]) > 0 && Number(R[to]) > 0)
      return { rate: Number(R[to]) / Number(R[from]), on: new Date().toISOString().slice(0, 10), src: 'open.er-api', fallback: true };
    return null;
  }
  async function fxOn(date, from, to, noFallback) {
    date = String(date || ''); from = String(from || '').toUpperCase(); to = String(to || '').toUpperCase();
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !/^[A-Z]{3}$/.test(from) || !/^[A-Z]{3}$/.test(to)) throw new Error('That exchange rate could not be asked for.');
    const today = new Date().toISOString().slice(0, 10);
    if (date > today) date = today;
    if (from === to) return { rate: 1, on: date, src: '' };
    const getJson = async url => {
      let hit = web.get(url);
      if (!hit) {
        try {
          let tm;
          const r = await Promise.race([fetchImpl(url), new Promise((_, no) => { tm = setTimeout(() => no(new Error('slow')), FX_WAIT); })])
            .finally(() => clearTimeout(tm));
          hit = { code: r.status, text: await r.text() }; if (r.status === 200) web.put(url, r.status, hit.text);
        } catch (e) { return null; }
      }
      if (!hit || hit.code !== 200) return null;
      try { return JSON.parse(hit.text); } catch (e) { return null; }
    };
    const f = from.toLowerCase(), t = to.toLowerCase();
    const [ecb, a, b] = await Promise.all([
      getJson('https://api.frankfurter.app/' + date + '?from=' + from + '&to=' + to),
      getJson('https://cdn.jsdelivr.net/npm/@fawazahmed0/currency-api@' + date + '/v1/currencies/' + f + '.json'),
      getJson('https://' + date + '.currency-api.pages.dev/v1/currencies/' + f + '.json')]);
    let r = null;
    if (ecb && ecb.rates && Number(ecb.rates[to]) > 0) r = { rate: Number(ecb.rates[to]), on: String(ecb.date || date), src: 'European Central Bank' };
    else for (const j of [a, b]) if (j && j[f] && Number(j[f][t]) > 0) { r = { rate: Number(j[f][t]), on: String(j.date || date), src: 'currency-api' }; break; }
    if (r) { try { fxKeep(from, to, r); } catch (e) {} return r; }
    return noFallback ? null : rateNow(from, to, date);
  }
  /* Every hour (worker.js's alarm): today's rate for each pair asked for
     before, so the fallback is never old. */
  async function refreshFx() {
    const today = new Date().toISOString().slice(0, 10);
    const H = fxHist(), pairs = Object.keys(H).filter(k => !H[k][today]).slice(0, 30);
    await Promise.all(pairs.map(k => { const [f, t] = k.split('>'); return fxOn(today, f, t, true).catch(() => null); }));
  }
  /* The rates, fetched ahead of the request that will want them. */
  async function warm() {
    if (!web.get(RATES_URL)) { web.wanted.add(RATES_URL); await fetchWanted(); }
  }
  /* The background jobs Google's minute trigger used to run that are about the
     records, not the spreadsheets: clearing leftovers of deleted seasons, and
     filling in the rates of regions closed before rates were kept. */
  /* b515: the notes a build says it built move to Built, once per build (practice, where Build Notes live). */
  function bnAutoBuilt() {
    if (!BNOTE_ON) return;
    const done = String(kv.getProp('bnAutoBuilt') || '').split(',').filter(Boolean);
    const now = app.buildNotesMarkBuilt_(done);
    if (now.length) kv.setProp('bnAutoBuilt', done.concat(now).join(','));
    bnFilesSweep();
  }
  /* b531 (Gita, 21 Dec Build Note: "these screenshots I'm sending through the app. Are they getting saved in app storage?
     If they are, please delete them from storage after you have uploaded them"): once a note is Built (Claude has read
     its screenshots), its screenshots leave the practice storage. Each note is done once (prop bnFilesGone), so nothing
     is read again on the next opening. */
  function bnFilesSweep() {
    const gone = new Set(String(kv.getProp('bnFilesGone') || '').split(',').filter(Boolean));
    const todo = app.buildNotesAll_().filter(n => n.status === 'built' && !gone.has(n.id));
    if (!todo.length) return;
    nfTable();
    todo.forEach(n => {
      const ids = [...String(n.text || '').matchAll(/\[\u{1F4CE}([A-Za-z0-9_-]{3,40})\]/gu)].map(m => m[1]);
      ids.forEach(id => { try { exec('DELETE FROM notefile WHERE id = ?', id); } catch (e) {} });
      gone.add(n.id);
    });
    kv.setProp('bnFilesGone', [...gone].join(','));
  }
  /* b642: Reconcile's money screenshots are kept until a season has been closed two months, then deleted.
     Once a day: the counts are read once, and only the screenshots that go are written. */
  function rcShotsSweep() {
    if (!RCSHOT_SWEEP_ON) return;
    const at = Number(kv.getProp('rcShotsAt')) || 0, t = Date.now();
    if (t - at < 864e5) return;
    kv.setProp('rcShotsAt', String(t));
    const ids = app.reconShotsExpired_(t);
    if (!ids.length) return;
    nfTable();
    ids.forEach(id => { try { exec('DELETE FROM notefile WHERE id = ?', id); } catch (e) {} });
  }
  function housekeeping() {
    app.sheetMemoClear_(); app.setSeasonContext_('');
    try { bnAutoBuilt(); } catch (e) { console.log('bnAutoBuilt: ' + e); }
    try { app.purgeOrphans_(); } catch (e) { console.log('purgeOrphans_: ' + e); }
    try { rcShotsSweep(); } catch (e) { console.log('rcShotsSweep: ' + e); }   // b642
    try { app.backfillRegionRates_(); } catch (e) { console.log('backfillRegionRates_: ' + e); }
    try { app.reopenParentsFix_(); } catch (e) { console.log('reopenParentsFix_: ' + e); }   // b502, once
    try { app.flushStockMoves_(); } catch (e) {}
    kv.sweepTemp();
    auth.sweep();
    try { expenses.sweep(); } catch (e) { console.log('expenses.sweep: ' + e); }
  }
  /* The revision number: it changes on every save (Phase 4 sends it to the
     phones the moment it does). */
  function rev() { return Number(app.getRev_()) || 0; }
  /* b500 (Gita, 20 Dec: "in the training space - have two settings: Solo, Group. This way if someone is training solo
     they can do whatever they want with data without affecting others."): Solo runs this same server on the phone
     (solo.js), on its own copy, so it writes nothing to Cloudflare. soloSeed fills that copy once. */
  /* b526: Training's pushed setup, into this Solo copy (its own sales, stock and moves stay). */
  function soloApply(setup) {
    importSome(setup.tables || {});
    Object.keys(setup.props || {}).forEach(k => kv.setProp(k, String(setup.props[k])));
    (setup.meta || []).forEach(m => app.setMeta_(m.key, m.value));
    kv.setProp('rev', String(Number(kv.getProp('rev') || 0) + 1));
    app.sheetMemoClear_(); app.setSeasonContext_(''); app.cacheClear_();
  }
  function soloSeed(copy, email, token) {
    importAll(copy.tables || {}, copy.props || {});
    auth.replacePeople(copy.people || {});
    kv.setProp('liveOwners', (copy.owners || []).join(','));
    kv.setProp('practiceSeeded', String(Date.now()));
    kv.setProp('rev', String(Number((copy.props || {}).rev || 0) + 1));
    app.sheetMemoClear_(); app.setSeasonContext_(''); app.cacheClear_();
    (copy.admins || []).forEach(r => exec('INSERT OR REPLACE INTO admin (email, name, addedBy, addedAt) VALUES (?, ?, ?, ?)',
      String(r.email), String(r.name || ''), String(r.addedBy || ''), Number(r.addedAt) || 0));
    if (token) soloSession(email, token);
  }
  /* The phone's own sign-in, so the page's requests are answered as the person signed in to the practice server. */
  function soloSession(email, token) {
    exec('DELETE FROM session WHERE token = ?', String(token));
    exec('INSERT INTO session (token, email, exp, made) VALUES (?, ?, ?, ?)', String(token), String(email).toLowerCase(), Date.now() + 400 * 864e5, Date.now());
  }
  return { rewindTake, rewindFinish, soloSeed, soloSession, soloApply, answer, request, bridge, relay, auth, warm, refreshFx, rateNow, fxOn, fetchWanted, housekeeping, rev, kv, store, forget, dump, build: CODE_BUILD, web, app };
}
