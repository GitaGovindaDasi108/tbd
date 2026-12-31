/* Who may use the owner's app (Phase 2).

   On Google, the Apps Script address itself was the secret: anyone who sent a
   request without a link key was treated as the owner. A Cloudflare address is
   an ordinary web address, so the owner's app now signs in:

     - An admin signs in with Google once on a device. Google vouches for the
       email address (a signed "ID token"), the server checks it is on the
       admin list, and hands the device its own session, good for 90 days and
       renewed whenever it is used — so in practice a device stays signed in.
     - Regional coordinators and sellers keep their links. Nothing changes for
       them: a request carrying a link key goes straight through, and Code.gs
       decides what that link may do, as before (and refuses it once the
       region is closed).

   Sessions are kept in the database; signing out, or removing someone from
   the admin list, ends theirs at once.

   People and roles (b222, docs/PERMISSIONS.md): everyone signs in. A person
   holds any number of roles, each tied to a place — Seller at one event,
   Regional Lead for one region, Universal everywhere. An "admin" is now
   simply someone holding Universal; the old admin list was moved over. Who
   may give or remove which role, and where, is decided here (peopleRules). A
   role whose place has closed is kept but does nothing until it reopens.

   Who is an admin (b207):
     - the "owners", ADMIN_EMAILS in Cloudflare's settings: always admins,
       and not removable from the app, so nobody can ever be locked out;
     - anyone an admin adds in the app, by their Google address;
     - anyone who signs in, is not yet an admin, and is approved: their
       sign-in is kept as a request, shown to the admins to approve or
       decline. A declined request is not shown again (an admin can still
       add that address). */

const DAY = 24 * 3600 * 1000;
export const SESSION_DAYS = 90;
// The settings a person may keep with their login (b243): their book order on a computer, and on a phone (b244).
const PREF_KEYS = ['bookOrder', 'bookOrderPhone', 'finSaved', 'contact', 'stockOrder', 'pendExp', 'sheets', 'promCur', 'mail', 'myTodo', 'curShow', 'sig', 'finCur', 'curHide', 'push', 'help', 'lowOff', 'vaOrder', 'boxOrder'];   // boxOrder (b531): their own order of the boxes on each page, { flowId: [box keys] }   // vaOrder (b485): their own order of the roles in View as   // lowOff (b461): low stock titles they dismissed, { bookId: 'rev'|'crit' }   // help (b460): 'off' = no email or phone message for calls for help   // push (b430): phone notifications, 'req' or 'all'   // curHide (b428): currency codes they untick in Currency Options   // finCur (b404): the currency Finance shows its figures in   // sig (b403, b422): { on, name } the name they sign receipts with   // curShow (b391): how many currencies the book cards and Sell pop-up show, 1-3 or 0 = all   // myTodo (b387): their own To Dos, [{id, subj, desc, ts}]   // mail (b382): notifications forwarded by email, 'req' or 'all'   // promCur (b377): the totals bar's prominent currency   // sheets (b355): their answer about spreadsheet access   // pendExp (b328): Pending Expenses on their own To Do   // stockOrder (b312): the titles' order in Add Stock and Transfer   // contact (b304): { whatsapp, email } from their Profile
const GOOGLE_KEYS = 'https://www.googleapis.com/oauth2/v3/certs';
const GOOGLE_ISSUERS = ['accounts.google.com', 'https://accounts.google.com'];

export function makeAuth({ exec, clientId, adminEmails, fetchImpl, now, certsUrl, practice }) {
  now = now || (() => Date.now());
  exec('CREATE TABLE IF NOT EXISTS session (token TEXT PRIMARY KEY, email TEXT NOT NULL, exp INTEGER NOT NULL, made INTEGER NOT NULL)');
  exec('CREATE TABLE IF NOT EXISTS admin (email TEXT PRIMARY KEY, name TEXT NOT NULL, addedBy TEXT NOT NULL, addedAt INTEGER NOT NULL)');
  exec('CREATE TABLE IF NOT EXISTS access_request (email TEXT PRIMARY KEY, name TEXT NOT NULL, at INTEGER NOT NULL, status TEXT NOT NULL)');
  exec('CREATE TABLE IF NOT EXISTS person (email TEXT PRIMARY KEY, name TEXT NOT NULL, googleName TEXT NOT NULL, addedBy TEXT NOT NULL, addedAt INTEGER NOT NULL)');
  exec('CREATE TABLE IF NOT EXISTS grant_ (id TEXT PRIMARY KEY, email TEXT NOT NULL, role TEXT NOT NULL, placeId TEXT NOT NULL, addedBy TEXT NOT NULL, addedAt INTEGER NOT NULL)');
  // Each person's own settings, kept with their login so they follow them to any device (b243).
  exec('CREATE TABLE IF NOT EXISTS pref (email TEXT NOT NULL, key TEXT NOT NULL, value TEXT NOT NULL, at INTEGER NOT NULL, PRIMARY KEY (email, key))');
  // The admin list from before roles: each admin becomes Universal (once; the id makes it so).
  exec('SELECT email, name, addedBy, addedAt FROM admin').forEach(a => {
    if (!exec('SELECT email FROM person WHERE email = ?', a.email).length)
      exec('INSERT INTO person (email, name, googleName, addedBy, addedAt) VALUES (?, ?, ?, ?, ?)', a.email, a.name === a.email ? '' : a.name, '', a.addedBy, a.addedAt);
    if (!exec('SELECT id FROM grant_ WHERE id = ?', 'gU_' + a.email).length)
      exec('INSERT INTO grant_ (id, email, role, placeId, addedBy, addedAt) VALUES (?, ?, ?, ?, ?, ?)', 'gU_' + a.email, a.email, 'U', '', a.addedBy, a.addedAt);
  });
  exec('DELETE FROM admin');
  // (A function on the practice server: its owners are the live server's, b231.)
  const owners = () => String((typeof adminEmails === 'function' ? adminEmails() : adminEmails) || '').split(',').map(s => s.trim().toLowerCase()).filter(Boolean);
  /* Practice Only Access (b472, Gita 19 Dec: "I need a Practice Only Access for a group of trainees"): a role
     whose id starts gP_ works in the practice space only. The live app keeps it (so the practice copy brings it
     over, and it can be removed) but never lets it in or counts it. */
  const isPracticeOnly = g => String((g && g.id) || '').indexOf('gP_') === 0;
  const realGrant = g => !!practice || !isPracticeOnly(g);
  /* b677 (Gita, 28 Dec 2026, 7:03 PM IST: "Please allow me to add people to the app without roles"): someone added with
     no role yet has one row of role 'N' (id gN_<email>), which is not a role. It is kept out of every list of roles
     below, so nothing in the app counts it as access; it only lets them sign in, to a welcome page (core.js). Their
     first role takes its place. */
  const NONE = 'N';
  const noRoleOf = email => exec("SELECT id, email, addedBy, addedAt FROM grant_ WHERE email = ? AND role = 'N'", String(email || '').toLowerCase())[0] || null;
  const grantsAll = email => exec("SELECT id, email, role, placeId, addedBy, addedAt FROM grant_ WHERE email = ? AND role <> 'N' ORDER BY addedAt", String(email || '').toLowerCase());
  const grantsOf = email => grantsAll(email).filter(realGrant);
  const isOwner = email => owners().indexOf(String(email || '').toLowerCase()) >= 0;
  /* Universal: an owner, or holding the Universal role. (Never closes.) */
  const isAdmin = email => {
    email = String(email || '').toLowerCase();
    return !!email && (isOwner(email) || grantsOf(email).some(g => g.role === 'U' || g.role === 'AD'));
  };
  /* App Developer (b458): the owner, or holding the App Developer role. */
  const isDev = email => {
    email = String(email || '').toLowerCase();
    return !!email && (isOwner(email) || grantsOf(email).some(g => g.role === 'AD'));
  };
  /* May sign in at all: Universal, or any role (even one whose place is closed:
     the app then says so, rather than asking them to sign in again). */
  const mayEnter = email => isAdmin(email) || grantsOf(email).length > 0 || !!noRoleOf(email);
  const allGrantsAny = () => exec('SELECT g.id, g.email, g.role, g.placeId, g.addedBy, g.addedAt, p.name, p.googleName FROM grant_ g LEFT JOIN person p ON p.email = g.email WHERE g.role <> \'N\' ORDER BY g.addedAt')
    .map(g => Object.assign(g, { practiceOnly: isPracticeOnly(g) }));
  const EMAIL = /^[^\s@,]+@[^\s@,]+\.[^\s@,]+$/;

  let keys = null, keysAt = 0;
  async function googleKeys() {
    if (keys && now() - keysAt < 6 * 3600 * 1000) return keys;
    // (certsUrl: only for testing the whole thing locally, with a stand-in Google.)
    const r = await fetchImpl(certsUrl || GOOGLE_KEYS);
    if (!r.ok) throw new Error('Could not reach Google to check the sign-in. Try again.');
    keys = (await r.json()).keys || [];
    keysAt = now();
    return keys;
  }

  const b64 = s => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((s.length + 3) % 4)), c => c.charCodeAt(0));
  const json = s => JSON.parse(new TextDecoder().decode(b64(s)));

  /* A Google ID token, checked properly: Google's signature, meant for this
     app, not expired, and the email confirmed by Google. Returns the email. */
  async function verifyGoogle(idToken) {
    const parts = String(idToken || '').split('.');
    if (parts.length !== 3) throw new Error('That sign-in was not valid. Try again.');
    const head = json(parts[0]), body = json(parts[1]);
    if (head.alg !== 'RS256') throw new Error('That sign-in was not valid. Try again.');
    const jwk = (await googleKeys()).find(k => k.kid === head.kid);
    if (!jwk) { keys = null; throw new Error('That sign-in could not be checked. Try again.'); }
    const key = await crypto.subtle.importKey('jwk', jwk, { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['verify']);
    const ok = await crypto.subtle.verify('RSASSA-PKCS1-v1_5', key, b64(parts[2]),
      new TextEncoder().encode(parts[0] + '.' + parts[1]));
    if (!ok) throw new Error('That sign-in was not valid. Try again.');
    if (GOOGLE_ISSUERS.indexOf(body.iss) < 0) throw new Error('That sign-in was not from Google.');
    if (!clientId || body.aud !== clientId) throw new Error('That sign-in was meant for a different app.');
    if (!(Number(body.exp) * 1000 > now())) throw new Error('That sign-in has expired. Try again.');
    if (!body.email || body.email_verified === false || body.email_verified === 'false') throw new Error('Google has not confirmed that email address.');
    return { email: String(body.email).toLowerCase(), name: String(body.name || '').slice(0, 80) };
  }

  function newToken() {
    const a = new Uint8Array(32); crypto.getRandomValues(a);
    return 'S' + Array.from(a, x => x.toString(16).padStart(2, '0')).join('');
  }

  return {
    /* { idToken } -> a session for an admin; for anyone else, a request
       for the admins to approve ({ pending: true }), or { declined: true }. */
    async signIn(idToken) {
      const who = await verifyGoogle(idToken), email = who.email;
      // Remember Google's name for them; it is their display name until they set one.
      if (who.name) {
        if (exec('SELECT email FROM person WHERE email = ?', email).length) exec('UPDATE person SET googleName = ? WHERE email = ?', who.name, email);
        else if (isOwner(email)) exec('INSERT INTO person (email, name, googleName, addedBy, addedAt) VALUES (?, ?, ?, ?, ?)', email, '', who.name, 'owner', now());
      }
      if (!mayEnter(email)) {
        if (!practice && grantsAll(email).some(isPracticeOnly)) return { practiceOnly: true, email, name: who.name };
        const had = exec('SELECT status FROM access_request WHERE email = ?', email)[0];
        if (had && had.status === 'declined') return { declined: true, email };
        if (!had) exec('INSERT INTO access_request (email, name, at, status) VALUES (?, ?, ?, ?)', email, who.name || email, now(), 'pending');
        return { pending: true, email, name: who.name };
      }
      const token = newToken(), exp = now() + SESSION_DAYS * DAY;
      exec('INSERT INTO session (token, email, exp, made) VALUES (?, ?, ?, ?)', token, email, exp, now());
      return { session: token, email, expires: new Date(exp).toISOString() };
    },
    /* The admin a session belongs to, or null. Renewed while in use (at most once a day). */
    check(token) {
      if (!token) return null;
      const row = exec('SELECT email, exp FROM session WHERE token = ?', String(token))[0];
      if (!row || Number(row.exp) <= now()) return null;
      if (!mayEnter(String(row.email))) return null;                     // every role taken away
      if (Number(row.exp) - now() < (SESSION_DAYS - 1) * DAY) {
        exec('UPDATE session SET exp = ? WHERE token = ?', now() + SESSION_DAYS * DAY, String(token));
      }
      return String(row.email);
    },
    signOut(token) { exec('DELETE FROM session WHERE token = ?', String(token || '')); },

    /* ---- The Admins panel (for signed-in admins only; see core.js) ---- */
    list(me) {
      return {
        me,
        owners: owners(),
        admins: exec("SELECT g.email, g.addedBy, g.addedAt, p.name, p.googleName FROM grant_ g LEFT JOIN person p ON p.email = g.email WHERE g.role = 'U' ORDER BY g.addedAt").map(r => ({
          email: r.email, name: r.name || r.googleName || r.email, addedBy: r.addedBy, addedAt: new Date(Number(r.addedAt)).toISOString() })),
        requests: exec("SELECT email, name, at FROM access_request WHERE status = 'pending' ORDER BY at").map(r => ({
          email: r.email, name: r.name, at: new Date(Number(r.at)).toISOString() }))
      };
    },
    requestCount() { return Number((exec("SELECT COUNT(*) AS n FROM access_request WHERE status = 'pending'")[0] || {}).n || 0); },
    add(me, email, name) {
      email = String(email || '').trim().toLowerCase();
      if (!EMAIL.test(email)) throw new Error('Enter a full email address, like name@gmail.com.');
      if (isAdmin(email)) throw new Error(email + ' is already an admin.');
      const req = exec('SELECT name FROM access_request WHERE email = ?', email)[0];
      ensurePerson(email, String(name || (req && req.name) || ''), me);
      exec('INSERT INTO grant_ (id, email, role, placeId, addedBy, addedAt) VALUES (?, ?, ?, ?, ?, ?)', 'gU_' + email, email, 'U', '', me, now());
      exec('DELETE FROM access_request WHERE email = ?', email);
      exec("DELETE FROM grant_ WHERE email = ? AND role = 'N'", email);
      return email;
    },
    decline(email) {
      email = String(email || '').trim().toLowerCase();
      exec("UPDATE access_request SET status = 'declined' WHERE email = ?", email);
      return email;
    },
    remove(me, email) {
      email = String(email || '').trim().toLowerCase();
      if (owners().indexOf(email) >= 0) throw new Error(email + ' is a permanent admin (set in Cloudflare), so cannot be removed here.');
      if (email === String(me || '').toLowerCase()) throw new Error('You cannot remove yourself. Ask another admin.');
      exec("DELETE FROM grant_ WHERE email = ? AND role = 'U'", email);
      if (!mayEnter(email)) exec('DELETE FROM session WHERE email = ?', email);   // signed out everywhere, at once
      return email;
    },
    sweep() { exec('DELETE FROM session WHERE exp <= ?', now()); },

    /* ---- People and roles (b222) ---- */
    isAdmin, isDev, isOwner, grantsOf,
    nameOf(email) {
      const p = exec('SELECT name, googleName FROM person WHERE email = ?', String(email || '').toLowerCase())[0];
      return (p && (p.name || p.googleName)) || String(email || '').split('@')[0];
    },
    person(email) {
      email = String(email || '').toLowerCase();
      const p = exec('SELECT name, googleName FROM person WHERE email = ?', email)[0] || { name: '', googleName: '' };
      return { email, name: p.name || p.googleName || email.split('@')[0], googleName: p.googleName, owner: isOwner(email) };
    },
    setName(email, name) {
      email = String(email || '').toLowerCase();
      name = String(name || '').replace(/\s+/g, ' ').trim().slice(0, 40);
      if (!name) throw new Error('Type the name people know you by.');
      ensurePerson(email, '', 'self');
      exec('UPDATE person SET name = ? WHERE email = ?', name, email);
      return name;
    },
    /* Their WhatsApp number and email from their Profile (b304, Gita), so a
       form sent to them or filled in by them starts with them. */
    contactOf(email) {
      const r = exec("SELECT value FROM pref WHERE email = ? AND key = 'contact'", String(email || '').toLowerCase())[0];
      let c = {}; try { c = r ? JSON.parse(r.value) || {} : {}; } catch (e) {}
      return { whatsapp: String(c.whatsapp || ''), email: String(c.email || '') };
    },
    /* Their own settings (b243): { key: value }. Only the person themself reads or sets them (contact aside, above). */
    prefsOf(email) {
      const out = {};
      exec('SELECT key, value FROM pref WHERE email = ?', String(email || '').toLowerCase()).forEach(r => {
        try { out[r.key] = JSON.parse(r.value); } catch (e) {}
      });
      return out;
    },
    /* Everyone's value for one setting: { email: value } (b355, the spreadsheet answers). */
    prefAll(key) {
      const out = {};
      exec('SELECT email, value FROM pref WHERE key = ?', String(key || '')).forEach(r => {
        try { out[r.email] = JSON.parse(r.value); } catch (e) {}
      });
      return out;
    },
    /* b572 (Gita, 24 Dec: "Notifications/to-dos are not updated when practice resets to the live app"): the settings
       that are someone's To Do and bell (their own To Dos, Pending Expenses, dismissed low stock alerts), as rows for
       practice's copy. Their other settings stay in each app. Kept apart from peopleRows, which goes to phones (Solo). */
    todoPrefRows() {
      return exec("SELECT email, key, value FROM pref WHERE key IN ('myTodo', 'pendExp', 'lowOff')");
    },
    /* b736: everyone's settings, for the nightly copy in Google Drive. */
    prefRows() { return exec('SELECT email, key, value FROM pref'); },
    /* b736: a sign-in kept through a rewind (worker.js), for the person who made it. */
    sessionRow(token) { return exec('SELECT token, email, exp, made FROM session WHERE token = ?', String(token || ''))[0] || null; },
    sessionPut(r) { if (r && r.token) exec('INSERT OR REPLACE INTO session (token, email, exp, made) VALUES (?, ?, ?, ?)', String(r.token), String(r.email), Number(r.exp), Number(r.made)); },
    /* Practice takes them as live has them: what live no longer has goes; only rows that differ are written. */
    replaceTodoPrefs(rows) {
      const id = r => String(r.email) + '\n' + String(r.key), want = {}, have = {};
      (rows || []).forEach(r => { if (r && r.email && ['myTodo', 'pendExp', 'lowOff'].indexOf(r.key) >= 0) want[id(r)] = r; });
      this.todoPrefRows().forEach(r => { have[id(r)] = r;
        if (!want[id(r)]) exec('DELETE FROM pref WHERE email = ? AND key = ?', r.email, r.key); });
      Object.keys(want).forEach(k => { const r = want[k];
        if (!have[k] || have[k].value !== String(r.value)) exec('INSERT OR REPLACE INTO pref (email, key, value, at) VALUES (?, ?, ?, ?)', String(r.email), r.key, String(r.value), now()); });
    },
    /* When this person was first given a role (0 if never). */
    firstGrantAt(email) {
      const r = exec("SELECT MIN(addedAt) AS t FROM grant_ WHERE email = ? AND role <> 'N'", String(email || '').toLowerCase())[0];
      return r && r.t ? Number(r.t) : 0;
    },
    setPref(email, key, value) {
      email = String(email || '').toLowerCase(); key = String(key || '');
      if (!email) throw new Error('Sign in to keep your own settings.');
      if (PREF_KEYS.indexOf(key) < 0) throw new Error('That setting cannot be kept.');
      if (key === 'boxOrder' && value) {   // b531: a few short lists of box names
        const o = {};
        Object.keys(value).slice(0, 8).forEach(f => { if (/^[A-Za-z]{1,30}$/.test(f) && Array.isArray(value[f]))
          o[f] = value[f].map(String).filter(x => /^[A-Za-z0-9_-]{1,40}$/.test(x)).slice(0, 30); });
        value = Object.keys(o).length ? o : null;
      }
      if (key === 'contact' && value) {   // b304: just the two, kept short
        const w = String(value.whatsapp || '').trim().slice(0, 40), m = String(value.email || '').trim().toLowerCase().slice(0, 120);
        if (m && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(m)) throw new Error('That email address does not look right.');
        if (w && w.replace(/\D/g, '').length < 7) throw new Error('That WhatsApp number looks too short. Include the country code, e.g. +48.');
        value = (w || m) ? { whatsapp: w, email: m } : null;
      }
      if (key === 'sheets' && value !== null && value !== undefined) {   // b355: 'yes', 'no' or { pick: [file ids] }
        if (value !== 'yes' && value !== 'no') {
          const ids = (value && Array.isArray(value.pick) ? value.pick : []).map(String).filter(x => /^[A-Za-z0-9_\-]{10,}$/.test(x)).slice(0, 500);
          value = { pick: ids };
        }
      }
      // b462: 'req', 'all', or any of r (requests), t (To Do), h (help), each once, in that order
      if (key === 'mail' || key === 'push') { const v = String(value || ''); value = v === 'req' || v === 'all' ? v
        : /^[rth]{1,3}$/.test(v) ? ['r', 't', 'h'].filter(c => v.indexOf(c) >= 0).join('') : null; }
      if (key === 'lowOff' && value) {   // b461: { bookId: 'rev' | 'crit' }, at most 300
        const o = {}; Object.keys(value).slice(0, 300).forEach(k => { const id = String(k).replace(/[^A-Za-z0-9_\-]/g, '').slice(0, 40);
          if (id && (value[k] === 'rev' || value[k] === 'crit')) o[id] = value[k]; });
        value = Object.keys(o).length ? o : null;
      }
      if (key === 'finCur') { const c = String(value || '').toUpperCase(); value = /^[A-Z]{3}$/.test(c) && c !== 'USD' ? c : null; }
      if (key === 'sig' && value) {   // b403, b422: the name they sign with, typed in their Profile
        const name = String(value.name || '').replace(/\s+/g, ' ').trim().slice(0, 60);
        if (!name) throw new Error('Type the name you sign with.');
        value = { on: !!value.on, name };
      }
      if (key === 'curHide') {   // b428: the currencies they untick, as codes; [] = every one shown
        value = Array.isArray(value) ? [...new Set(value.map(c => String(c || '').toUpperCase()).filter(c => /^[A-Z]{3}$/.test(c)))].slice(0, 60) : null;
      }
      if (key === 'curShow') { const n = (value === null || value === undefined || value === '') ? NaN : Math.round(Number(value)); value = (n >= 0 && n <= 9) ? n : null; }
      if (key === 'myTodo') {   // b387: a subject line and a description each, kept short
        value = (Array.isArray(value) ? value : []).slice(0, 200).map(x => ({ id: String((x && x.id) || '').slice(0, 40),
          subj: String((x && x.subj) || '').trim().slice(0, 200), desc: String((x && x.desc) || '').slice(0, 4000), ts: String((x && x.ts) || '').slice(0, 40) }))
          .filter(x => x.id && x.subj);
        if (!value.length) value = null;
      }   // b382: off unless one of the two
      if (value === null || value === undefined) { exec('DELETE FROM pref WHERE email = ? AND key = ?', email, key); return; }
      const text = JSON.stringify(value);
      if (text.length > 20000) throw new Error('That setting is too long to keep.');
      exec('DELETE FROM pref WHERE email = ? AND key = ?', email, key);
      exec('INSERT INTO pref (email, key, value, at) VALUES (?, ?, ?, ?)', email, key, text, now());
    },
    /* Give a role. The rules (who may give what, where) are checked by the caller. */
    addGrant(me, email, name, role, placeId, practiceOnly) {
      email = String(email || '').trim().toLowerCase();
      if (!EMAIL.test(email)) throw new Error('Enter a full email address, like name@gmail.com.');
      practiceOnly = !!practiceOnly;   // b485: in the practice space too (Gita: "see the 'Practice Only access' in practice")
      if (grantsAll(email).some(g => g.role === role && g.placeId === String(placeId || '') && isPracticeOnly(g) === practiceOnly) || ((role === 'U' || role === 'AD') && isOwner(email)))
        throw new Error(practiceOnly ? 'They already have that role there in training.' : 'They already have that role there.');
      const req = exec('SELECT name FROM access_request WHERE email = ?', email)[0];
      ensurePerson(email, String(name || (req && req.name) || ''), me);
      const id = practiceOnly ? 'gP_' + newId() : role === 'U' ? 'gU_' + email : newId();
      exec('INSERT INTO grant_ (id, email, role, placeId, addedBy, addedAt) VALUES (?, ?, ?, ?, ?, ?)', id, email, role, String(placeId || ''), me, now());
      exec('DELETE FROM access_request WHERE email = ?', email);
      exec("DELETE FROM grant_ WHERE email = ? AND role = 'N'", email);   // b677: no longer waiting for a role
      return id;
    },
    /* b677: into the app with no role yet. */
    addNoRole(me, email, name) {
      email = String(email || '').trim().toLowerCase();
      if (!EMAIL.test(email)) throw new Error('Enter a full email address, like name@gmail.com.');
      if (isOwner(email) || grantsAll(email).length || noRoleOf(email)) throw new Error('They are already in the app.');
      const req = exec('SELECT name FROM access_request WHERE email = ?', email)[0];
      ensurePerson(email, String(name || (req && req.name) || ''), me);
      exec('INSERT INTO grant_ (id, email, role, placeId, addedBy, addedAt) VALUES (?, ?, ?, ?, ?, ?)', 'gN_' + email, email, NONE, '', me, now());
      exec('DELETE FROM access_request WHERE email = ?', email);
    },
    noRoleOf,
    noRoles() { return exec("SELECT g.id, g.email, g.addedBy, g.addedAt, p.name, p.googleName FROM grant_ g LEFT JOIN person p ON p.email = g.email WHERE g.role = 'N' ORDER BY g.addedAt"); },
    isEmail: e => EMAIL.test(String(e || '')),
    /* b489 (Gita, 19 Dec 21:34 IST): "I need a way to transform practice-only permissions to real permissions. Now
       that a batch has gone through the training, they are ready to be let into the real app." The role keeps its
       person, role and place; only its id changes (gP_… → a real one), one row. A real one already there: the
       practice one simply goes. */
    makeReal(id) {
      const g = exec('SELECT id, email, role, placeId FROM grant_ WHERE id = ?', String(id || ''))[0];
      if (!g || !isPracticeOnly(g)) return false;
      if (grantsAll(g.email).some(x => !isPracticeOnly(x) && x.role === g.role && x.placeId === g.placeId)) { exec('DELETE FROM grant_ WHERE id = ?', g.id); return true; }
      exec('UPDATE grant_ SET id = ? WHERE id = ?', g.role === 'U' ? 'gU_' + g.email : newId(), g.id);
      return true;
    },
    /* b567 (Gita, 23 Dec: "I need to be able to edit the roles/locations I've given"): the same grant with another role,
       place or Training only mark, one row. Its id stays, so whoever holds it simply goes on in the new role, unless
       the id itself says what it is (gP_ Training only, gU_ Universal). The caller checks the rules and doubles. */
    editGrant(id, role, placeId, practiceOnly) {
      const g = exec('SELECT id, email FROM grant_ WHERE id = ?', String(id || ''))[0];
      if (!g) throw new Error('That role has already been removed.');
      const kindOf = x => /^gP_/.test(x) ? 'P' : /^gU_/.test(x) ? 'U' : '';
      const want = practiceOnly ? 'P' : role === 'U' ? 'U' : '';
      const nid = kindOf(g.id) === want ? g.id : want === 'P' ? 'gP_' + newId() : want === 'U' ? 'gU_' + g.email : newId();
      exec('UPDATE grant_ SET id = ?, role = ?, placeId = ? WHERE id = ?', nid, role, String(placeId || ''), g.id);
      if (!mayEnter(g.email)) exec('DELETE FROM session WHERE email = ?', g.email);   // only Training only roles left: signed out of the real app
      return nid;
    },
    grantById(id) { return exec('SELECT id, email, role, placeId, addedBy, addedAt FROM grant_ WHERE id = ?', String(id || ''))[0] || null; },
    removeGrant(id) {
      const g = exec('SELECT email FROM grant_ WHERE id = ?', String(id || ''))[0];
      exec('DELETE FROM grant_ WHERE id = ?', String(id || ''));
      if (g && !mayEnter(g.email)) exec('DELETE FROM session WHERE email = ?', g.email);   // nothing left: signed out at once
    },
    /** The permanent admins (ADMIN_EMAILS): Universal everywhere, spreadsheets included. */
    ownerList() { return owners(); },
    /* The people and their roles, as rows — for the practice server's copy (b231). */
    peopleRows() {
      return { person: exec('SELECT email, name, googleName, addedBy, addedAt FROM person'),
               grants: exec('SELECT id, email, role, placeId, addedBy, addedAt FROM grant_') };
    },
    /* The practice server takes the live people and roles as they are. Its own
       sign-ins stay, so whoever pressed "Start over" is still signed in. */
    replacePeople(rows) {
      exec('DELETE FROM person'); exec('DELETE FROM grant_'); exec('DELETE FROM access_request');
      (rows.person || []).forEach(r => exec('INSERT INTO person (email, name, googleName, addedBy, addedAt) VALUES (?, ?, ?, ?, ?)',
        String(r.email), String(r.name || ''), String(r.googleName || ''), String(r.addedBy || ''), Number(r.addedAt) || 0));
      (rows.grants || []).forEach(r => exec('INSERT INTO grant_ (id, email, role, placeId, addedBy, addedAt) VALUES (?, ?, ?, ?, ?, ?)',
        String(r.id), String(r.email), String(r.role), String(r.placeId || ''), String(r.addedBy || ''), Number(r.addedAt) || 0));
    },
    /* One person from the live rows (b332, practice): added with their roles
       when this copy has none for them yet. */
    importPerson(rows, email) {
      email = String(email || '').toLowerCase();
      const pr = (rows.person || []).find(r => String(r.email).toLowerCase() === email);
      if (pr && !exec('SELECT email FROM person WHERE email = ?', email).length)
        exec('INSERT INTO person (email, name, googleName, addedBy, addedAt) VALUES (?, ?, ?, ?, ?)',
          email, String(pr.name || ''), String(pr.googleName || ''), String(pr.addedBy || ''), Number(pr.addedAt) || 0);
      (rows.grants || []).filter(r => String(r.email).toLowerCase() === email).forEach(r => {
        if (!exec('SELECT id FROM grant_ WHERE id = ?', String(r.id)).length)
          exec('INSERT INTO grant_ (id, email, role, placeId, addedBy, addedAt) VALUES (?, ?, ?, ?, ?, ?)',
            String(r.id), email, String(r.role), String(r.placeId || ''), String(r.addedBy || ''), Number(r.addedAt) || 0);
      });
      exec('DELETE FROM access_request WHERE email = ?', email);
    },
    allGrants() { return allGrantsAny().filter(realGrant); },
    // Practice-only roles too (b472), marked: for the People list and the practice space's own check.
    allGrantsAny,
    isPracticeOnly,
    requests() {
      return exec("SELECT email, name, at FROM access_request WHERE status = 'pending' ORDER BY at").map(r => ({
        email: r.email, name: r.name, at: new Date(Number(r.at)).toISOString() }));
    }
  };
  function ensurePerson(email, name, by) {
    if (exec('SELECT email FROM person WHERE email = ?', email).length) {
      if (name) exec("UPDATE person SET name = ? WHERE email = ? AND name = ''", String(name).slice(0, 40), email);
      return;
    }
    exec('INSERT INTO person (email, name, googleName, addedBy, addedAt) VALUES (?, ?, ?, ?, ?)', email, String(name || '').slice(0, 40), '', by, now());
  }
  function newId() {
    const a = new Uint8Array(8); crypto.getRandomValues(a);
    return 'g' + Array.from(a, x => x.toString(16).padStart(2, '0')).join('');
  }
}
