/* People and roles: the rules (b222). See docs/PERMISSIONS.md.

   Pure functions over two things: the places (every season, region and event,
   and whether each is closed — from Code.gs's placesForAuth_) and the roles
   people hold. Nothing here reads or writes the database, so the rules can be
   read, and tested, on their own. */

/* The ten roles, highest first, with the kind of place each is tied to. */
export const ROLES = {
  /* b458 (Gita, 17 Dec): App Developer = Universal and the App Development menu
     (Edit Wording, Reorganize Menu, Permissions, View as, Dates & Repeats, Bring from Practice).
     Only the owner, or another App Developer, gives it. */
  AD: { name: 'App Developer',      kind: 'all',    rank: 6 },
  U:  { name: 'Universal',          kind: 'all',    rank: 5 },
  /* b461 (Gita, 18 Dec): all logistics (shipping from the point of printing to the point of going to a
     region): Global Level's low stock alerts. b464 (Gita, 18 Dec): "Need a 'logistics' role. Able to add
     and subtract stock, able to transfer books (with all requisite adding of shipping, etc.) Need to be
     able to see the delhi warehouse. Doesn't need to see any of the money. Doesn't need to see sales."
     So no longer Universal: every place's books (as the Inventory role has its region's), never money. */
  LL: { name: 'Logistics',          kind: 'all',    rank: 1 },
  /* b712 (Gita, 30 Dec 2026, 12:37 AM IST): transfers books anywhere, as Logistics, and sells from the Global warehouse
     without seeing "all the money stuff": only their own sales and cash. Live since b720 (core.js GLOBSELL_ON). */
  GS: { name: 'Global Seller',      kind: 'all',    rank: 1 },
  F:  { name: 'Finance',            kind: 'all',    rank: 4 },
  FA: { name: 'Finance Assistant',  kind: 'all',    rank: 4 },
  // b354 (Gita): every sales level, Global Level to events, but not the Finance portal.
  AS: { name: 'All Sales',          kind: 'all',    rank: 4 },
  SL: { name: 'Seasonal Lead',      kind: 'season', rank: 3 },
  SA: { name: 'Seasonal Assistant', kind: 'season', rank: 3 },
  RL: { name: 'Regional Lead',      kind: 'region', rank: 2 },
  RA: { name: 'Regional Assistant', kind: 'region', rank: 2 },
  // b360 (Gita chose on a card): the inventory team, given per region; books only, never money.
  IN: { name: 'Inventory',          kind: 'region', rank: 1 },
  /* b470 (Gita, 19 Dec): "There needs to be a Regional Inventory Lead permission. Like logistics - but they can
     only see their region and other regions in the season. They can't see higher up. Also, no money." */
  RI: { name: 'Regional Inventory Lead', kind: 'region', rank: 1 },
  EL: { name: 'Event Lead',         kind: 'event',  rank: 1 },
  /* b486 (Gita, 19 Dec 19:25 IST): "We need a 'regional seller' role. They are sellers who will have access to
     every event in a region." A Seller, given per region: every open event of that region, and none above them.
     Practice first (core.js REGSELL_ON). */
  RS: { name: 'Regional Seller',    kind: 'region', rank: 0 },
  S:  { name: 'Seller',             kind: 'event',  rank: 0 },
};
/* Universal, or App Developer (which is Universal and more). */
export const isU = r => r === 'U' || r === 'AD';
export const ROLE_ORDER = ['AD', 'U', 'LL', 'GS', 'F', 'FA', 'AS', 'SL', 'SA', 'RL', 'RA', 'RI', 'IN', 'EL', 'RS', 'S'];

/* Which roles each role may give (section 3): any role below its own, and a
   lead its own level's assistant. Assistants and Finance give none. */
/* b605 (Gita, live Build Note, 26 Dec: "Only admins should be able to set event leads. Regional people should not be
   able to do this."): only App Developers and Universal give the Event Lead role; Season and Regional Leads no longer. */
const GIVES = {
  AD: ROLE_ORDER.slice(),
  U:  ROLE_ORDER.filter(r => r !== 'AD'),
  SL: ['SA', 'RL', 'RA', 'RI', 'IN', 'RS', 'S'],
  RL: ['RA', 'IN', 'RS', 'S'],
  EL: ['S'],
};
/* Who may see the people with roles in their reach (assistants see, not change). */
const SEES_PEOPLE = { AD: 1, U: 1, SL: 1, SA: 1, RL: 1, RA: 1, EL: 1 };

/* Until Stage 2 enforces every rule, a role works through the nearest
   permission set the app already had — never a wider one (PERMISSIONS.md §6). */
const WORKS_AS = { AD: 'admin', U: 'admin', RL: 'coordinator', EL: 'seller', S: 'seller' };

export function indexPlaces(pl) {
  const seasons = {}, regions = {}, events = {};
  (pl.seasons || []).forEach(s => { seasons[s.id] = s; });
  (pl.regions || []).forEach(r => { regions[r.id] = r; });
  (pl.events || []).forEach(e => { events[e.id] = e; });
  return { seasons, regions, events, raw: pl };
}

/* The season, region and event a place sits in (whichever apply). */
function chain(P, kind, id) {
  if (kind === 'event') {
    const e = P.events[id]; if (!e) return null;
    const r = P.regions[e.regionId]; const s = r && P.seasons[r.seasonId];
    return { event: e, region: r || null, season: s || null };
  }
  if (kind === 'region') {
    const r = P.regions[id]; if (!r) return null;
    return { event: null, region: r, season: P.seasons[r.seasonId] || null };
  }
  if (kind === 'season') {
    const s = P.seasons[id]; return s ? { event: null, region: null, season: s } : null;
  }
  return { event: null, region: null, season: null };          // 'all'
}

/* Is this role in force? Not when its place (or anything above it) has closed,
   or has gone. Reopening brings it back. */
export function activeState(P, g) {
  const kind = (ROLES[g.role] || {}).kind;
  if (!kind) return { active: false, why: 'This role is not known.' };
  if (kind === 'all') return { active: true };
  const c = chain(P, kind, g.placeId);
  if (!c) return { active: false, why: 'Its place no longer exists.' };
  const shut = (c.event && c.event.closed && c.event) || (c.region && c.region.closed && c.region) || (c.season && c.season.closed && c.season);
  if (shut) return { active: false, why: shut.name + ' is closed.' };
  return { active: true };
}

/* "Yoga Studio · Italy · Europe Tour" — a place as people read it. */
export function placeLabel(P, role, placeId) {
  const kind = (ROLES[role] || {}).kind;
  if (kind === 'all') return 'Everywhere';
  const c = chain(P, kind, placeId);
  if (!c) return '(a place that no longer exists)';
  return [c.event, c.region, c.season].filter(Boolean).map(x => x.name).join(' · ');
}

/* Is place (kind, id) inside the reach of grant g? */
function within(P, g, kind, id) {
  const gk = (ROLES[g.role] || {}).kind;
  if (gk === 'all') return true;
  const c = chain(P, kind, id);
  if (!c) return false;
  if (gk === 'season') return !!c.season && c.season.id === g.placeId;
  if (gk === 'region') return !!c.region && c.region.id === g.placeId;
  if (gk === 'event') return !!c.event && c.event.id === g.placeId;
  return false;
}

/* May someone holding these grants give role `role` at `placeId`? */
export function mayGive(P, myGrants, owner, role, placeId) {
  if (!ROLES[role]) return false;
  const kind = ROLES[role].kind;
  if (owner) return kind === 'all' ? !placeId : !!chain(P, kind, placeId);
  return myGrants.some(g => activeState(P, g).active && (GIVES[g.role] || []).indexOf(role) >= 0 &&
    (kind === 'all' ? (isU(g.role) && !placeId) : within(P, g, kind, placeId)));
}

/* May they take away grant `target`? The same people who could give it, and an
   Event Lead only the Sellers they added themselves. Nobody removes their own. */
export function mayRemove(P, myGrants, owner, me, target) {
  if (!target || target.email === me) return false;
  if (owner) return true;
  if (!mayGive(P, myGrants, false, target.role, target.placeId)) return false;
  const broader = myGrants.some(g => activeState(P, g).active && g.role !== 'EL' &&
    (GIVES[g.role] || []).indexOf(target.role) >= 0 &&
    (ROLES[target.role].kind === 'all' || within(P, g, ROLES[target.role].kind, target.placeId)));
  return broader || target.addedBy === me;
}

/* Is this grant visible to someone holding myGrants (People panel)? */
export function maySee(P, myGrants, owner, target) {
  if (owner) return true;
  return myGrants.some(g => {
    if (!SEES_PEOPLE[g.role] || !activeState(P, g).active) return false;
    if (isU(g.role)) return true;
    const kind = (ROLES[target.role] || {}).kind;
    if (!kind || kind === 'all') return false;
    return within(P, g, kind, target.placeId);
  });
}
export const seesPeople = (myGrants, owner) => owner || myGrants.some(g => SEES_PEOPLE[g.role]);
export const givesAny = (P, myGrants, owner) => owner || myGrants.some(g => GIVES[g.role] && activeState(P, g).active);

/* Every role and place this person may give, for the People panel's choices. */
export function giveChoices(P, myGrants, owner) {
  const out = [];
  ROLE_ORDER.forEach(role => {
    const kind = ROLES[role].kind;
    const places = kind === 'all' ? [{ id: '', label: 'Everywhere' }]
      : (kind === 'season' ? P.raw.seasons : kind === 'region' ? P.raw.regions : P.raw.events)
        .filter(x => activeState(P, { role, placeId: x.id }).active)
        .map(x => ({ id: x.id, label: placeLabel(P, role, x.id) }));
    const ok = places.filter(x => mayGive(P, myGrants, owner, role, x.id));
    if (ok.length) out.push({ role, name: ROLES[role].name, places: ok });
  });
  return out;
}

const GS_PARTS = [
  { role: 'seller', regionId: 'rg_hq', eventIds: ['wh_hq'], eventId: 'wh_hq', hqSeller: true, as: 'GS' },
  { role: 'admin', inventory: true, logistics: true, as: 'LL' }];
/* What this grant works as, in the rules Code.gs already enforces, until Stage 2. */
/* Season Lead (b317, Gita chose "Build it" on a card; the practice space
   first): a Regional Lead in every region of its season, and may add regions
   there. Code.gs knows it as a coordinator holding several regions. */
export function worksAs(P, g) {
  if (g.role === 'SL') {
    if (!P.seasons[g.placeId]) return null;
    const regionIds = Object.values(P.regions).filter(r => r.seasonId === g.placeId).map(r => r.id);
    return { role: 'coordinator', seasonLead: true, seasonId: g.placeId, regionIds, regionId: regionIds[0] || '' };
  }
  // All Sales (b354): Universal's sales app, everywhere; Code.gs keeps Universal's own setup back.
  if (g.role === 'AS') return { role: 'admin', allSales: true };
  // Inventory (b360): its region's books, as a Regional Lead moves them; Code.gs keeps the money and selling back.
  if (g.role === 'IN') return P.regions[g.placeId] ? { role: 'coordinator', regionId: g.placeId, inventory: true } : null;
  // Regional Inventory Lead (b470): the books of every region in its own season, as Logistics moves them; no money.
  if (g.role === 'RI') {
    const rg = P.regions[g.placeId]; if (!rg) return null;
    const regionIds = Object.values(P.regions).filter(r => r.seasonId === rg.seasonId).map(r => r.id);
    return { role: 'coordinator', regionId: g.placeId, regionIds, seasonId: rg.seasonId, inventory: true, logistics: true, invLead: true };
  }
  /* Regional Seller (b486): a Seller at every event of its region that is still open, so an event added later
     joins by itself and a closed one drops off. Code.gs already knows a seller with several events (a chooser). */
  if (g.role === 'RS') {
    if (!P.regions[g.placeId]) return null;
    const eventIds = Object.values(P.events).filter(e => e.regionId === g.placeId && !e.closed).map(e => e.id);
    return { role: 'seller', regionId: g.placeId, eventIds, eventId: eventIds[0] || '', regionSeller: true };
  }
  // Logistics (b464): every place's books, as Universal moves them; Code.gs keeps the money and selling back.
  if (g.role === 'LL') return { role: 'admin', inventory: true, logistics: true };
  /* Global Seller (b712): two parts that work together (b568): a seller at the Global warehouse, and Logistics' books
     everywhere. Code.gs shows the seller part its own sales only (hqSeller). */
  if (g.role === 'GS') return { role: 'admin', inventory: true, logistics: true, combo: GS_PARTS.map(x => Object.assign({}, x)) };
  const as = WORKS_AS[g.role];
  if (!as) return null;
  if (as === 'admin') return { role: 'admin' };
  if (as === 'coordinator') return { role: 'coordinator', regionId: g.placeId };
  const e = P.events[g.placeId];
  if (!e) return null;
  // An Event Lead also tracks its event's cash (b319); a Seller does not.
  return Object.assign({ role: 'seller', regionId: e.regionId, eventIds: [e.id], eventId: e.id },
    g.role === 'EL' ? { eventLead: true } : {});
}

/* ---- Several roles at one place (b568) ----
   Gita, 23 Dec 2026: "If I give someone two roles at a place, it needs to give them effortless and seamless access
   to all the permissions in the combined roles." Places sit inside one another (everywhere > season > region >
   event), so two roles share a place only when one's reach holds the other's. Those work together, with nothing to
   switch: each still counts only within its own reach. Roles at places apart (Seller in Italy, Lead in France) are
   chosen between in Profile, as before. */
/* A role's reach. A Regional Inventory Lead moves books in every region of its season, so that is its reach. */
function reach(P, g) {
  const kind = (ROLES[g.role] || {}).kind;
  if (g.role === 'RI') return { kind: 'season', id: (P.regions[g.placeId] || {}).seasonId || '' };
  return { kind, id: kind === 'all' ? '' : g.placeId };
}
const holds = (P, a, b) => { const r = reach(P, a), k = reach(P, b);
  return r.kind === 'all' || (k.kind !== 'all' && within(P, { role: { season: 'SL', region: 'RL', event: 'EL' }[r.kind], placeId: r.id }, k.kind, k.id)); };
const usableOf = (P, grants) => grants.filter(g => activeState(P, g).active && worksAs(P, g));
/* Which roles work together: every usable grant's id -> the widest reach it sits in. */
export function groupsOf(P, grants, apart) {
  const usable = usableOf(P, grants), out = {};
  const size = { all: 3, season: 2, region: 1, event: 0 };
  usable.forEach(g => {
    let top = g;
    usable.forEach(x => { if (holds(P, x, g) && size[reach(P, x).kind] > size[reach(P, top).kind]) top = x; });
    const r = reach(P, top);
    out[g.id] = r.kind + ':' + r.id;
  });
  /* b625 (Gita, practice Build Note 27 Dec: "People's roles should always just be seamless. Whatever permissions they have
     should just automatically generate. No switching should be needed."): roles at places apart work together
     too: one group, named by the widest of them; each role still keeps to its own places and its own rules. */
  if (apart && usable.length > 1) {
    let top = usable[0];
    usable.forEach(x => { if (size[reach(P, x).kind] > size[reach(P, top).kind]) top = x; });
    const k = out[top.id];
    usable.forEach(g => { out[g.id] = k; });
  }
  return out;
}
/* A role that already allows everything another does within its reach makes the other one add nothing. */
const COVERS = { AS: ['AS', 'GS', 'LL', 'SL', 'RL', 'RI', 'IN', 'EL', 'RS', 'S'], SL: ['SL', 'RL', 'IN', 'EL', 'RS', 'S'], RL: ['RL', 'IN', 'EL', 'RS', 'S'],
  GS: ['GS', 'LL', 'IN'], LL: ['LL', 'IN'], RI: ['IN'], IN: ['IN'], EL: ['EL', 'S'], RS: ['RS', 'S'], S: ['S'] };
/* Selling and money first, the highest first; then the books. The first role that allows an action does it. */
const TRY = ['U', 'AD', 'AS', 'SL', 'RL', 'EL', 'RS', 'S', 'GS', 'LL', 'RI', 'IN'];

/* Pick the roles a request acts in: the one asked for (by id) if it is theirs and usable, else their first usable
   one, together with every other role that shares its place. `who` is what Code.gs is told; with roles that add to
   each other it carries them all in `combo`, and its own fields are the widest one's. */
export function acting(P, grants, wantedId, apart) {
  const usable = usableOf(P, grants);
  const g = usable.find(x => x.id === wantedId) || usable[0] || null;
  if (!g) return { grant: null, who: null };
  const by = groupsOf(P, usable, apart), mine = usable.filter(x => by[x.id] === by[g.id]);
  if (mine.length === 1) return { grant: g, who: worksAs(P, g) };
  const parts = mine.filter((x, i) => !mine.some((y, j) => i !== j && (COVERS[y.role] || []).indexOf(x.role) >= 0 && holds(P, y, x) &&
    // Two that cover each other (the same role given twice): the first stays.
    !((COVERS[x.role] || []).indexOf(y.role) >= 0 && holds(P, x, y) && i < j)));
  const elEvents = mine.filter(x => x.role === 'EL').map(x => x.placeId);
  const extra = elEvents.length ? { elEvents } : {};
  if (parts.length === 1) return { grant: g, who: Object.assign(worksAs(P, parts[0]), extra) };
  parts.sort((a, b) => TRY.indexOf(a.role) - TRY.indexOf(b.role));
  // A Regional Seller opens the region's events only, so another role with the same reach goes first: it opens the region.
  const wide = parts.filter(x => by[x.id] === reach(P, x).kind + ':' + reach(P, x).id).concat(apart ? parts : []), top = wide.find(x => x.role !== 'RS') || wide[0];
  return { grant: g, who: Object.assign(worksAs(P, top), extra, { combo: [].concat(...parts.map(x => { const w = worksAs(P, x); return w.combo || [Object.assign(w, { as: x.role })]; })) }) };
}

/* A grant as the app shows it. */
export function describe(P, g) {
  const st = activeState(P, g);
  return { id: g.id, role: g.role, roleName: (ROLES[g.role] || {}).name || g.role, placeId: g.placeId,
    place: placeLabel(P, g.role, g.placeId), active: st.active, why: st.why || '',
    usable: st.active && !!worksAs(P, g), addedBy: g.addedBy || '' };
}

/* ---- The spreadsheets (b226, PERMISSIONS.md "Spreadsheets") ----
   Universal edits every file. Finance and its assistant see every file but the
   wording one; a Seasonal Lead or Assistant sees their season's (its summary,
   its regions', its consignment groups'); a Regional Lead or Assistant sees
   their region's and its consignment groups'. Event Leads and Sellers see none.
   Seeing is "view only": they can open a file and make their own copy, not
   change the one the app keeps rebuilding.

   Files are { id, kind: 'hq'|'season'|'region'|'partner'|'desc', seasonId, regionId }.
   A role keeps its view after its place closes: the records stay worth reading. */
const SHEET_VIEW = { F: 'all', FA: 'all', AS: 'all', SL: 'season', SA: 'season', RL: 'region', RA: 'region' };
function sheetInReach(g, f) {
  const k = SHEET_VIEW[g.role];
  if (!k || f.kind === 'desc') return false;
  if (k === 'all') return true;
  if (f.kind === 'hq') return false;
  if (k === 'season') return !!f.seasonId && f.seasonId === g.placeId;
  return (f.kind === 'region' || f.kind === 'partner') && !!f.regionId && f.regionId === g.placeId;
}
const lower = e => String(e || '').trim().toLowerCase();

/* Spreadsheet access is asked for (b355, Gita): when someone given access
   first signs in they answer "Would you like access to the google sheets
   backup?". Their answer is their own setting "sheets": 'yes' (every file
   their roles reach), 'no' (none, until they activate some), or { pick: [file
   ids] } (only those). Nothing answered: someone given access before the
   question began (askFrom) keeps every file, as before; anyone newer has none
   until they answer. Owners are never asked and keep every file. */
export function sheetOpt(pref, firstGrantAt, askFrom, owner) {
  if (owner) return 'all';
  if (pref === 'yes') return 'all';
  if (pref === 'no') return 'none';
  if (pref && Array.isArray(pref.pick)) return pref.pick.map(String);
  return (askFrom && Number(firstGrantAt) && Number(firstGrantAt) < Number(askFrom)) ? 'all' : 'none';
}
const optHas = (opt, id) => opt === 'all' || (Array.isArray(opt) && opt.indexOf(String(id)) >= 0);
/** Should this person be asked the question now? */
export function sheetAsk(grants, pref, firstGrantAt, askFrom, owner) {
  /* b472 (Gita, 19 Dec 03:55 IST): "don't give anyone spreadsheet access until they get curious enough to click
     the Spreadsheet button": nobody is asked on signing in any more; the Spreadsheets window still activates them. */
  return false;
  // eslint-disable-next-line no-unreachable
  if (owner || !seesSheets(grants)) return false;
  if (pref === 'yes' || pref === 'no' || (pref && Array.isArray(pref.pick))) return false;
  return sheetOpt(pref, firstGrantAt, askFrom, owner) === 'none';
}

/** Who should have each file, and how: { fileId: { e: [editors], v: [viewers] } }.
    optOf(email) is their own choice (sheetOpt above); without it, every file. */
export function sheetsWanted(grants, owners, files, optOf) {
  const opt = m => (optOf ? optOf(m) : 'all');
  const ownerSet = new Set((owners || []).map(lower).filter(Boolean));
  const editors = new Set(ownerSet);
  (grants || []).forEach(g => { if (isU(g.role)) editors.add(lower(g.email)); });
  const out = {};
  (files || []).forEach(f => {
    if (!f || !f.id) return;
    const e = [...editors].filter(m => ownerSet.has(m) || optHas(opt(m), f.id));
    const v = new Set();
    (grants || []).forEach(g => { const m = lower(g.email); if (!editors.has(m) && sheetInReach(g, f) && optHas(opt(m), f.id)) v.add(m); });
    out[f.id] = { e: e.sort(), v: [...v].sort() };
  });
  return out;
}
/* The file id inside a spreadsheet link (…/d/<id>/…). */
export const sheetIdOf = url => { const m = String(url || '').match(/\/d\/([A-Za-z0-9_\-]{10,})/); return m ? m[1] : ''; };
/* Marks each file in a Spreadsheet Links map that this person has not activated
   (f.off = true), so the page can offer "Activate Access to Spreadsheets". */
export function sheetsMarkOff(map, opt) {
  if (!map || opt === 'all') return map;
  const mark = f => { if (f && f.url) { const id = sheetIdOf(f.url); if (!optHas(opt, id)) f.off = true; } };
  mark(map.hq);
  (map.seasons || []).forEach(se => { (se.files || []).forEach(mark); (se.consignFiles || []).forEach(mark); });
  return map;
}
/** Does anyone with these roles get any spreadsheet at all? */
export const seesSheets = grants => (grants || []).some(g => isU(g.role) || SHEET_VIEW[g.role]);

/* The Spreadsheet Links map (Code.gs driveMap_) cut down to one person's own
   files, without folders (they are not shared, so their links would not open). */
export function sheetsMapFor(P, grants, map) {
  const regionSeason = id => ((P.regions[id] || {}).seasonId) || '';
  const sees = f => (grants || []).some(g => sheetInReach(g, f));
  const out = { root: null, driveOk: map.driveOk !== false, viewOnly: true, seasons: [] };
  if (map.hq && sees({ kind: 'hq' })) out.hq = map.hq;
  (map.seasons || []).forEach(se => {
    const asFile = (x, kind) => x.regionId
      ? { kind, regionId: x.regionId, seasonId: regionSeason(x.regionId) || se.seasonId }
      : { kind: 'season', seasonId: se.seasonId };
    const files = (se.files || []).filter(x => sees(asFile(x, 'region')));
    const consignFiles = (se.consignFiles || []).filter(x => sees(asFile(x, 'partner')));
    if (files.length || consignFiles.length)
      out.seasons.push({ seasonId: se.seasonId, name: se.name, folder: null, consign: null, files, consignFiles });
  });
  return out;
}

/* ---- Permissions, as Universal sets them (b234) ----
   The table of PERMISSIONS.md §4, one row per thing a person can do, one
   column per role, as the starting point: y can · o only their own · v see
   but not change · n no. Universal can change it for a whole level (a role),
   and for one person (an override that wins over their roles). It is kept
   now; the app follows it once Stage 2 enforces every rule. */
/* The def strings below follow PERM_DEF_ROLES. b472 (Gita, 19 Dec 03:48 IST: "The regional inventory lead
   position doesn't exist anywhere"): Regional Inventory Lead and Logistics join the table, starting from the
   Inventory column, and the columns follow the hierarchy (lowest first). */
const PERM_DEF_ROLES = ['S', 'EL', 'RL', 'RA', 'SL', 'SA', 'AS', 'F', 'FA', 'U', 'IN'];
const PERM_DEF_FROM = { RI: 'IN', LL: 'IN', RS: 'S', GS: 'S' };   // b486: Regional Seller starts as a Seller
export const PERM_ROLES = ['S', 'RS', 'EL', 'IN', 'RL', 'RA', 'RI', 'SL', 'SA', 'AS', 'F', 'FA', 'LL', 'GS', 'U'];
export const PERM_CAPS = [
  { group: "Selling", key: "sell_books_take_pre_orders_r", label: "Sell books, take pre-orders, record donations", def: "yyyvyvyvvyn" },
  { group: "Selling", key: "edit_or_delete_a_sale", label: "Edit or delete a sale", def: "oyynynynnyn" },
  { group: "Selling", key: "deliver_a_pre_order", label: "Deliver a pre-order", def: "oyynynynnyn" },
  { group: "Selling", key: "mark_a_pending_payment_as_pa", label: "Mark a pending payment as paid", def: "oyynynynnyn" },
  { group: "Selling", key: "hand_over_change_owed_to_a_c", label: "Hand over change owed to a customer", def: "oyynynynnyn" },
  { group: "Selling", key: "accept_or_decline_another_re", label: "Accept or decline another region’s pre-order request", def: "nnynynynnyn" },
  { group: "Selling", key: "my_sales_tile_on_the_top_bar", label: "“My sales” tile on the top bar", def: "ynnnnnnnnnn" },
  { group: "Money", key: "see_money_totals", label: "See money totals", def: "oyyvyvyyyyn" },
  { group: "Money", key: "deliver_cash_to_the_event_le", label: "Deliver cash to the Event Lead (two taps)", def: "yynnnnnnnnn" },
  { group: "Money", key: "cash_tracker", label: "Cash Tracker", def: "nyyvyvyyvyn" },
  { group: "Money", key: "change_owed_and_pending_paym", label: "Change owed and Pending Payments lists", def: "oyyvyvyvvyn" },
  { group: "Money", key: "received_the_dollars_that_ac", label: "“$ Received”: the dollars that actually arrived", def: "nyyyyyyyyyn" },
  { group: "Money", key: "record_a_cost", label: "Record a cost", def: "yyyyyyyyyyn" },
  { group: "Money", key: "see_cost_totals_and_money_af", label: "See cost totals and money after costs", def: "nnnnnnnyvyn", now: true },
  { group: "Stock", key: "see_stock_in_their_region", label: "See stock in their region", def: "nvvvvvvvvvy" },
  { group: "Stock", key: "see_stock_in_every_warehouse", label: "See stock in every warehouse, everywhere", def: "nnvvvvvvvvn" },
  { group: "Stock", key: "transfer_between_the_regions", label: "Transfer between the region’s warehouse and its events", def: "noyvyvyvvyy" },
  { group: "Stock", key: "move_stock_between_warehouse", label: "Move stock between warehouses (regions, seasons, Global Level)", def: "nnyvyvyvvyn" },
  { group: "Stock", key: "receive_books_in_transit", label: "Receive books in transit", def: "noyvyvyvvyy" },
  { group: "Stock", key: "add_stock_from_outside_the_t", label: "Add Stock from outside the system", def: "nnyvyvyvvyn" },
  { group: "Stock", key: "set_a_count_outright_correct", label: "Set a count outright; correct or delete a shipment", def: "nnnnnnynnyn" },
  { group: "Stock", key: "closing_counts", label: "Closing counts", def: "noyvyvyvvyy" },
  { group: "Stock", key: "devotee_storage_sub_warehous", label: "Devotee storage (sub-warehouses)", def: "noyvyvyvvyy" },
  { group: "Setup", key: "create_places", label: "Create places", def: "nnyvyvyvvyn" },
  { group: "Setup", key: "close_or_reopen_places", label: "Close or reopen places", def: "noyvyvynnyn" },
  { group: "Setup", key: "add_new_book_titles", label: "Add new book titles", def: "nnyvyvynnyn" },
  { group: "Setup", key: "prices_and_currencies", label: "Prices and currencies", def: "noyvyvyvvyn" },
  { group: "Setup", key: "payment_types", label: "Payment types", def: "noyvyvyvvyn" },
  { group: "Setup", key: "payment_qr_codes", label: "Payment QR codes", def: "noyvyvyvvyn" },
  { group: "Setup", key: "edit_book_display", label: "Edit Book Display", def: "noyvyvyvvyn" },
  { group: "Setup", key: "consignment_groups_books_pri", label: "Consignment: groups, books, prices, payouts", def: "noyvyvyvvyn" },
  { group: "Setup", key: "sell_consignment_books", label: "Sell consignment books", def: "yyyvyvyvvyn" },
  { group: "Setup", key: "edit_wording", label: "Edit Wording", def: "nnnnnnnnnyn" },
  // b332 (Gita): who may come into the practice space. Decided by the live app's table, at once.
  { group: "Setup", key: "use_the_practice_space", label: "Use the practice space", def: "nnnnnnnnnyn", now: true, live: true },
  { group: "People", key: "give_logins", label: "Give logins", def: "nyyvyvnnnyn" },
  // b521 (Gita, 21 Dec: "3. Yes"): the "Emergency sales links" row is gone; the links themselves went in b518.
  { group: "People", key: "remove_someones_access", label: "Remove someone’s access", def: "noyvyvnnnyn" },
  { group: "Records", key: "whatsapp_and_speciality_repo", label: "WhatsApp and Speciality Reports", def: "nyyyyyyyyyn" },
  { group: "Records", key: "see_the_activity_log", label: "See the Activity Log", def: "oyyvyvyvvyn" },
  { group: "Records", key: "undo_from_the_activity_log", label: "Undo from the Activity Log", def: "oyynynynnyn" },
  { group: "Records", key: "google_spreadsheets", label: "Google spreadsheets", def: "nnvvvvvvvyn" },
  /* b475 (Gita, 19 Dec 12:46 IST: "everytime a new feature is added a notification is sent to the App Developer
     (me!) to set permissions for that feature"): every new feature gets a row here with added: the day it came.
     The App Developer is told (a To Do) until Permissions is saved once after it arrived. */
  { group: "Stock", key: "request_stock_from_a_pre_ord", label: "Request Stock from a pre-order (asks the Logistics Lead)", def: "nyynynynnyn", added: "2026-12-19" },
  /* b581 (Gita, 25 Dec 2026: the "individual cash totals collected" as a permission "on a person-by-person basis";
     "the window in the totals bar that shows the cash total (like in the seller or regional seller function)"): each
     person's own cash. Starts as things were: Sellers and Regional Sellers have it. */
  { group: "Money", key: "my_cash_window", label: "“My cash” window in the totals bar (the cash they collected themselves)", def: "ynnnnnnnnnn", added: "2026-12-25", now: true },
];

export const PERM_VALUES = ['y', 'o', 'v', 'n'];
export function permDefaults() {
  const out = {};
  PERM_CAPS.forEach(c => { out[c.key] = {}; PERM_ROLES.forEach(r => { out[c.key][r] = c.def[PERM_DEF_ROLES.indexOf(r === 'GS' && c.group === 'Stock' ? 'AS' : PERM_DEF_FROM[r] || r)]; }); });   // b712: a Global Seller sells as a Seller and moves books everywhere
  return out;
}
/* Only known rows, roles and values are kept; anything else is dropped. */
export function cleanPermTable(t) {
  const out = {}, caps = new Set(PERM_CAPS.map(c => c.key));
  Object.keys(t || {}).forEach(k => {
    if (!caps.has(k)) return;
    Object.keys(t[k] || {}).forEach(r => {
      if (PERM_ROLES.indexOf(r) >= 0 && PERM_VALUES.indexOf(t[k][r]) >= 0) (out[k] = out[k] || {})[r] = t[k][r];
    });
  });
  return out;
}
export function cleanPermPeople(t) {
  const out = {}, caps = new Set(PERM_CAPS.map(c => c.key));
  Object.keys(t || {}).forEach(email => {
    const m = String(email).trim().toLowerCase();
    if (!/^[^@\s]+@[^@\s]+$/.test(m)) return;
    Object.keys(t[email] || {}).forEach(k => {
      if (caps.has(k) && PERM_VALUES.indexOf(t[email][k]) >= 0) (out[m] = out[m] || {})[k] = t[email][k];
    });
  });
  return out;
}
