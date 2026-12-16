/* Notifications (b382, practice first).

   Gita (8 Dec): "When something is on someone's to-do list, they get notified.
   When a request is made of someone, they get notified. People can opt into
   getting notifications forwarded to their email."

   What waits on a person is worked out fresh each time it is asked for, from
   the records (Code.gs noticesFor_, once per role they hold) plus what lives
   here: reimbursement claims for Finance and sign-in requests for those who
   give roles. Nothing is stored for the bell, so it costs no database writes.

   Email is opt-in (their own setting "mail": 'req' = requests only, 'all' =
   requests and To Do). Every few minutes each opted-in person's list is
   compared with the keys they were last emailed about; anything new goes in
   one email. Only then is anything written: the new list of keys, and the
   email itself into the outbox. Google's Apps Script empties the outbox each
   minute and sends with MailApp, from the owner's own Gmail, for free. The
   practice server has no Apps Script of its own: it hands its emails to the
   live server's outbox, marked [Practice]. */

const APP_URL = 'https://gitagovindadasi108.github.io/tbd/';
const CHECK_MS = 5 * 60 * 1000;
const OUTBOX_MAX = 300;
const LIST_MAX = 25;

export function makeNotify({ app, auth, people, places, expenses, kv, practice, fetchImpl, liveUrl, liveSecret, now, push }) {
  const clock = now || (() => Date.now());
  const parse = (raw, d) => { try { return raw ? JSON.parse(raw) : d; } catch (e) { return d; } };

  /* Everything waiting on this person, in every role they hold. */
  function forPerson(email) {
    email = String(email || '').toLowerCase();
    if (!email) return [];
    const P = places(), grants = auth.grantsOf(email).filter(g => people.activeState(P, g).active);
    const universal = auth.isAdmin(email);
    const seen = {}, out = [];
    const take = list => (list || []).forEach(n => { if (!seen[n.key]) { seen[n.key] = 1; out.push(n); } });
    const run = (who, grant) => {
      try {
        app.sheetMemoClear_(); app.setSeasonContext_('');
        take(app.noticesFor_(who, grant, email));
      } catch (e) { console.log('notices: ' + e); }
    };
    if (universal) run({ role: 'admin' }, 'U');
    grants.forEach(g => {
      if (universal && (g.role === 'U' || g.role === 'AS')) return;
      const who = people.worksAs(P, g);
      if (who) run(who, g.role);
    });
    // Finance: reimbursement claims to pay back.
    const fin = universal || grants.some(g => g.role === 'F' || g.role === 'FA');
    if (fin) {
      try {
        expenses.claimsWaiting().forEach(c => take([{ key: 'clm:' + c.id, group: 'req', kind: 'claim', loc: '', place: c.place || 'Finance',
          season: c.season || '', at: Date.parse(c.ts) || 0, id: c.id,
          text: (c.name || 'Someone') + ' asks to be paid back ' + (Math.round(c.amt * 100) / 100) + ' ' + c.cur + (c.desc ? ' for ' + c.desc : '') }]));
      } catch (e) { console.log('notices claims: ' + e); }
    }
    // Sign-in requests, for those who can give roles.
    if (universal || people.givesAny(P, grants, false)) {
      try {
        auth.requests().forEach(r => take([{ key: 'sgn:' + r.email, group: 'req', kind: 'signin', loc: '', place: 'People',
          season: '', at: Date.parse(r.at) || 0, text: (r.name && r.name !== r.email ? r.name + ' (' + r.email + ')' : r.email) + ' asks to use the app' }]));
      } catch (e) {}
    }
    return out.sort((a, b) => (b.at || 0) - (a.at || 0));
  }

  /* ---- Email ---- */
  const mailPrefs = () => {
    const all = auth.prefAll('mail'), out = {};
    Object.keys(all).forEach(m => { if (all[m] === 'req' || all[m] === 'all') out[m] = all[m]; });
    return out;
  };
  const wanted = (list, mode) => list.filter(n => mode === 'all' || n.group === 'req');
  /* Turning email on starts from what is already waiting: only what arrives
     afterwards is sent, so nobody's first email is a list of everything. */
  function baseline(email, mode) {
    email = String(email || '').toLowerCase();
    if (mode !== 'req' && mode !== 'all') { if (kv.getProp('mailSeen:' + email)) kv.delProp('mailSeen:' + email); return; }
    const keys = wanted(forPerson(email), mode).map(n => n.key);
    kv.setProp('mailSeen:' + email, JSON.stringify(keys));
  }
  function addressOf(email) {
    try { const c = auth.contactOf(email); if (c && c.email) return c.email; } catch (e) {}
    return email;
  }
  function compose(email, fresh) {
    const name = (() => { try { return auth.nameOf(email); } catch (e) { return ''; } })();
    const reqs = fresh.filter(n => n.group === 'req'), todo = fresh.filter(n => n.group !== 'req');
    const bits = [];
    if (reqs.length) bits.push(reqs.length + (reqs.length === 1 ? ' new request' : ' new requests'));
    if (todo.length) bits.push(todo.length + ' new on your To Do');
    const line = n => '• ' + (n.place ? n.place + ': ' : '') + n.text;
    const block = (title, list) => list.length ? [title, ...list.slice(0, LIST_MAX).map(line),
      ...(list.length > LIST_MAX ? ['…and ' + (list.length - LIST_MAX) + ' more'] : []), ''] : [];
    const url = APP_URL + (practice ? '?practice' : '');
    const body = [
      'Hare Krishna' + (name ? ' ' + name : '') + ',', '',
      practice ? 'In the PRACTICE app, new since we last wrote:' : 'New since we last wrote:', '',
      ...block('Requests for you', reqs),
      ...block('On your To Do', todo),
      'Open the app: ' + url, '',
      'You get these emails because you turned them on in the app (the bell at the top › Email me). You can turn them off there.'
    ].join('\n');
    return { to: addressOf(email), subject: (practice ? '[Practice] ' : '') + 'Transcendental Book Sales: ' + bits.join(', '), body };
  }
  let lastCheck = 0;
  /* Compare and queue. Returns the emails made (the phone messages wait in pushOut for tick). */
  function check(force) {
    if (!force && clock() - lastCheck < CHECK_MS) return [];
    lastCheck = clock();
    const prefs = mailPrefs(), made = [], memo = {};
    const listOf = email => memo[email] || (memo[email] = forPerson(email));
    checkPush(listOf);
    Object.keys(prefs).forEach(email => {
      try {
        const list = wanted(listOf(email), prefs[email]);
        const raw = kv.getProp('mailSeen:' + email);
        if (!raw) { kv.setProp('mailSeen:' + email, JSON.stringify(list.map(n => n.key))); return; }
        const had = new Set(parse(raw, []));
        const fresh = list.filter(n => !had.has(n.key));
        if (!fresh.length) return;
        kv.setProp('mailSeen:' + email, JSON.stringify(list.map(n => n.key)));
        made.push(compose(email, fresh));
      } catch (e) { console.log('mail check ' + email + ': ' + e); }
    });
    return made;
  }
  function queue(mails) {
    mails = (mails || []).filter(m => m && /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(String(m.to || '')));
    if (!mails.length) return 0;
    const box = parse(kv.getProp('mailOut'), []);
    mails.forEach(m => box.push({ to: String(m.to).slice(0, 200), subject: String(m.subject || '').slice(0, 200), body: String(m.body || '').slice(0, 20000) }));
    kv.setProp('mailOut', JSON.stringify(box.slice(-OUTBOX_MAX)));
    return mails.length;
  }
  /* Practice: its emails go to the live server's outbox. */
  async function sendOn(mails) {
    if (!mails.length) return;
    if (!practice) { queue(mails); return; }
    if (!liveUrl || !liveSecret || !fetchImpl) return;
    try {
      await fetchImpl(liveUrl, { method: 'POST', body: JSON.stringify({ action: 'practiceMail', secret: liveSecret, mails }) });
    } catch (e) { console.log('practice mail: ' + e); }
  }
  /* ---- Phone notifications (b430, practice first) ----
     Their own setting "push" ('req' or 'all', like email) and the phones they
     turned it on for (push.subs). Same idea as email: only what is new since
     the last check is sent, as one short message per phone. */
  let pushOut = [];
  const pushPrefs = () => {
    const all = auth.prefAll('push'), out = {};
    Object.keys(all).forEach(m => { if (all[m] === 'req' || all[m] === 'all') out[m] = all[m]; });
    return out;
  };
  function pushBaseline(email, mode) {
    email = String(email || '').toLowerCase();
    if (mode !== 'req' && mode !== 'all') { if (kv.getProp('pushSeen:' + email)) kv.delProp('pushSeen:' + email); return; }
    kv.setProp('pushSeen:' + email, JSON.stringify(wanted(forPerson(email), mode).map(n => n.key)));
  }
  function pushMessage(fresh) {
    const one = n => (n.place ? n.place + ': ' : '') + n.text;
    const reqs = fresh.filter(n => n.group === 'req');
    const body = fresh.length === 1 ? one(fresh[0])
      : fresh.length + ' new' + (reqs.length ? ' (' + reqs.length + (reqs.length === 1 ? ' request' : ' requests') + ')' : '') + ': ' + one(fresh[0]);
    return { title: (practice ? '[Practice] ' : '') + 'Book Sales', body: body.slice(0, 180), tag: 'tbs-' + (practice ? 'p' : 'l'),
      url: APP_URL + (practice ? '?practice' : '') + '#bell' };
  }
  function checkPush(listOf) {
    if (!push) return;
    const prefs = pushPrefs();
    Object.keys(prefs).forEach(email => {
      try {
        if (!push.subs.of(email).length) return;
        const list = wanted(listOf(email), prefs[email]);
        const raw = kv.getProp('pushSeen:' + email);
        if (!raw) { kv.setProp('pushSeen:' + email, JSON.stringify(list.map(n => n.key))); return; }
        const had = new Set(parse(raw, []));
        const fresh = list.filter(n => !had.has(n.key));
        if (!fresh.length) return;
        kv.setProp('pushSeen:' + email, JSON.stringify(list.map(n => n.key)));
        pushOut.push({ email, message: pushMessage(fresh) });
      } catch (e) { console.log('push check ' + email + ': ' + e); }
    });
  }
  /* Send what checkPush made. A phone the push service says is gone (404/410) is forgotten. */
  async function sendPush() {
    if (!push || !pushOut.length) return 0;
    const out = pushOut; pushOut = [];
    let sent = 0;
    for (const { email, message } of out) {
      for (const sub of push.subs.of(email)) {
        try {
          const st = await push.web.send(sub, message);
          if (st === 404 || st === 410) push.subs.drop(sub.endpoint);
          else if (st >= 200 && st < 300) sent++;
          else console.log('push ' + st);
        } catch (e) { console.log('push send: ' + e); }
      }
    }
    return sent;
  }
  /* Now and then, on a request (the pages ask for "ping" every few seconds). */
  async function tick(force) { await sendOn(check(force)); await sendPush(); }
  /* Google's Apps Script, each minute: the emails to send, at most `max`. */
  function take(max) {
    const box = parse(kv.getProp('mailOut'), []);
    if (!box.length) return [];
    const n = Math.max(0, Math.min(box.length, Number(max) || 0));
    if (!n) return [];
    const out = box.slice(0, n), rest = box.slice(n);
    if (rest.length) kv.setProp('mailOut', JSON.stringify(rest)); else kv.delProp('mailOut');
    return out;
  }
  /* The practice server's emails, handed over (checked by the caller's secret). */
  function fromPractice(mails) {
    const list = (Array.isArray(mails) ? mails : []).slice(0, 50).map(m => Object.assign({}, m, {
      subject: /^\[Practice\]/.test(String(m && m.subject || '')) ? m.subject : '[Practice] ' + String(m && m.subject || '') }));
    return queue(list);
  }
  return { forPerson, baseline, check, tick, take, fromPractice, queue, compose, pushBaseline, sendPush, pushMessage };
}
