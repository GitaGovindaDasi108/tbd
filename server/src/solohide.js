/* b500: Solo training's copy, with people's details hidden (Gita chose on a card, 20 Dec).

   A Solo copy is the whole app's records, because the rules need all of them to work, so it holds more than the
   person usually sees. Before it leaves the server, every customer's and team member's name, phone and email is
   swapped for a stand-in ("Customer 12", "Team member 3", person-3@training.invalid), the same stand-in everywhere
   it appears, so sales, roles and the Activity Log still hang together. The person's own name and email stay, so
   they are still themselves in their copy. Stock, money, places and books are left as they are.

   (A module with no imports: the Worker bundles it, the tests and solo.js load it as it is.) */

const PHONE_COLS = /^(phone|receiverPhone|contactPhone|byPhone)$/;
const PHONE_IN_RE = /(\\*"(?:phone|receiverPhone|contactPhone|byPhone)\\*"\s*:\s*\\*")([^"\\]*)/g;   // inside saved JSON
const PLUS_PHONE_RE = /\+\d[\d\s-]{7,}\d/g;   // +91 98765 43210 written in a note
const EMAIL_RE = /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g;

export function soloHide(copy, me) {
  me = String(me || '').toLowerCase();
  const T = copy.tables || {};
  const col = (t, c) => { const x = T[t]; return x && x.cols ? x.cols.indexOf(c) : -1; };
  const vals = (t, c) => { const i = col(t, c); return i < 0 ? [] : T[t].rows.map(r => r[i]).filter(v => typeof v === 'string'); };
  const people = (copy.people && copy.people.person) || [];
  const mine = new Set(people.filter(p => String(p.email).toLowerCase() === me).flatMap(p => [p.name, p.googleName])
    .map(n => String(n || '').trim().toLowerCase()).filter(Boolean));
  // Words that must never be taken for a name: places, books, payment types and the like.
  const keep = new Set();
  [['_seasons', 'name'], ['_regions', 'name'], ['_events', 'name'], ['_books', 'name'], ['_custombooks', 'name'],
   ['_partners', 'name']].forEach(([t, c]) => vals(t, c).forEach(v => keep.add(v.trim().toLowerCase())));

  const names = new Map();               // lower-case name -> stand-in
  let nTeam = 0, nCust = 0;
  const add = (raw, kind) => {
    const n = String(raw || '').trim(), k = n.toLowerCase();
    if (n.length < 3 || names.has(k) || mine.has(k) || keep.has(k) || EMAIL_RE.test(n)) { EMAIL_RE.lastIndex = 0; return; }
    names.set(k, kind === 'team' ? 'Team member ' + (++nTeam) : 'Customer ' + (++nCust));
  };
  people.forEach(p => { add(p.name, 'team'); add(p.googleName, 'team'); });
  [['_org', 'name'], ['_holders', 'name'], ['_handovers', 'fromName'], ['_handovers', 'toName'],
   ['_expenses', 'byName'], ['_support', 'toName'], ['_sales', 'soldBy']].forEach(([t, c]) => vals(t, c).forEach(v => add(v, 'team')));
  [['_sales', 'name'], ['_shipments', 'receiver'], ['_expenses', 'forName'], ['_expenses', 'payTo']].forEach(([t, c]) => vals(t, c).forEach(v => add(v, 'cust')));

  const emails = new Map();              // lower-case email -> stand-in
  const mail = e => { const k = e.toLowerCase(); if (k === me) return e;
    if (!emails.has(k)) emails.set(k, 'person-' + (emails.size + 1) + '@training.invalid'); return emails.get(k); };
  const esc = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const list = [...names.keys()].sort((a, b) => b.length - a.length).map(esc);
  const NAME_RE = list.length ? new RegExp('(?<![\\p{L}\\p{N}])(' + list.join('|') + ')(?![\\p{L}\\p{N}])', 'giu') : null;
  const keeps = [...keep].filter(k => k.length >= 3).sort((a, b) => b.length - a.length).map(esc);
  const KEEP_RE = keeps.length ? new RegExp('(' + keeps.join('|') + ')', 'giu') : null;
  const hide = s => {
    if (typeof s !== 'string' || !s) return s;
    const whole = s.trim().toLowerCase();
    if (names.has(whole) && !keep.has(whole)) return names.get(whole);   // a cell that is just a name
    let out = s.replace(EMAIL_RE, mail).replace(PHONE_IN_RE, '$1').replace(PLUS_PHONE_RE, '');
    // Place and book names are never touched, even when they hold a person's name ("Gita Jayanti").
    if (NAME_RE) out = KEEP_RE ? out.split(KEEP_RE).map((part, i) => i % 2 ? part : part.replace(NAME_RE, m => names.get(m.toLowerCase()) || m)).join('')
      : out.replace(NAME_RE, m => names.get(m.toLowerCase()) || m);
    return out;
  };
  const deep = v => typeof v === 'string' ? hide(v) : Array.isArray(v) ? v.map(deep)
    : (v && typeof v === 'object') ? Object.fromEntries(Object.entries(v).map(([k, x]) => [hide(k), k === '$d' ? x : deep(x)])) : v;

  const tables = {};
  Object.keys(T).forEach(t => {
    const x = T[t]; if (!x || !x.cols) { tables[t] = x; return; }
    const ph = x.cols.map(c => PHONE_COLS.test(c));
    tables[t] = { cols: x.cols, rows: x.rows.map(r => r.map((v, i) => ph[i] && v ? '' : deep(v))) };
  });
  const props = {};
  Object.keys(copy.props || {}).forEach(k => { props[hide(k)] = deep(copy.props[k]); });
  const fixP = p => Object.assign({}, p, { email: mail(String(p.email)), name: hide(String(p.name || '')),
    googleName: hide(String(p.googleName || '')), addedBy: mail(String(p.addedBy || '')).replace(EMAIL_RE, mail) });
  return {
    tables, props,
    people: { person: people.map(fixP),
      grants: ((copy.people && copy.people.grants) || []).map(g => Object.assign({}, g, { id: hide(String(g.id)), email: mail(String(g.email)), addedBy: hide(String(g.addedBy || '')) })) },
    owners: (copy.owners || []).map(e => mail(String(e))),
    admins: (copy.admins || []).map(a => Object.assign({}, a, { email: mail(String(a.email)), name: hide(String(a.name || '')), addedBy: hide(String(a.addedBy || '')) })),
    hidden: true
  };
}
