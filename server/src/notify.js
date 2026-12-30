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
/* b462: a mail or push setting: 'req', 'all', or letters of r (requests), t (To Do), h (help). */
export const modeOk = v => v === 'req' || v === 'all' || (typeof v === 'string' && /^[rth]{1,3}$/.test(v));
const SYM = { USD: '$', EUR: '€', GBP: '£', INR: '₹' };
/* "$500", "€12.50", "300 PLN" (b432). */
const money = (amt, cur) => {
  const n = Math.round((Number(amt) || 0) * 100) / 100, t = n % 1 ? n.toFixed(2) : String(n);
  return SYM[cur] ? SYM[cur] + t : t + ' ' + String(cur || '');
};

export function makeNotify({ app, auth, people, places, expenses, kv, practice, fetchImpl, liveUrl, liveSecret, now, push, lowStock }) {
  const clock = now || (() => Date.now());
  const parse = (raw, d) => { try { return raw ? JSON.parse(raw) : d; } catch (e) { return d; } };

  /* Everything waiting on this person, in every role they hold. */
  function forPerson(email, opts) {
    email = String(email || '').toLowerCase();
    if (!email) return [];
    // b565: a Regional Inventory Lead hears only of the batches they sent or receive (live since b584; Gita, 25 Dec).
    opts = Object.assign({ rilOwn: true, myName: (() => { try { return String(auth.nameOf ? auth.nameOf(email) : '') || ''; } catch (e) { return ''; } })() }, opts || {});
    opts.owner = !!auth.isOwner(email);   // b574: pre-order cities that match no region, for the owner only
    opts.trainee = !!practice && !opts.owner && !auth.isDev(email);   // b633: only App Developers see what is still in practice
    const P = places(), grants = auth.grantsOf(email).filter(g => people.activeState(P, g).active);
    const universal = auth.isAdmin(email);
    const seen = {}, out = [];
    const take = list => (list || []).forEach(n => { if (!seen[n.key]) { seen[n.key] = 1; out.push(n); } });
    const run = (who, grant) => {
      try {
        app.sheetMemoClear_(); app.setSeasonContext_('');
        take(app.noticesFor_(who, grant, email, opts));
      } catch (e) { console.log('notices: ' + e); }
    };
    if (universal) run({ role: 'admin' }, 'U');
    grants.forEach(g => {
      if (universal && (g.role === 'U' || g.role === 'AD' || g.role === 'AS')) return;
      const who = people.worksAs(P, g);
      if (who) run(who, g.role);
    });
    // Finance: reimbursement claims to pay back.
    const fin = universal || grants.some(g => g.role === 'F' || g.role === 'FA');
    if (fin) {
      try {
        expenses.claimsWaiting().forEach(c => take([{ key: 'clm:' + c.id, group: 'req', kind: 'claim', loc: '', place: c.place || 'Finance',
          season: c.season || '', at: Date.parse(c.ts) || 0, id: c.id, by: c.name || 'Someone',
          lines: [...(c.desc ? ['For: ' + c.desc] : []), ...(c.place ? ['Where: ' + c.place] : [])],
          text: (c.name || 'Someone') + ' has requested ' + money(c.amt, c.cur) + ' in reimbursement from you.' }]));
      } catch (e) { console.log('notices claims: ' + e); }
    }
    // b475: a new feature's permissions to set, for the App Developer, until Permissions is saved.
    try {
      if (practice && auth.isDev(email)) {   // practice first
        const known = parse(kv.getProp('permKnown'), []);
        const fresh = people.PERM_CAPS.filter(c => c.added && known.indexOf(c.key) < 0);
        if (fresh.length) take([{ key: 'perm:' + fresh.map(c => c.key).join(','), group: 'todo', kind: 'permnew', loc: '', place: 'Permissions',
          season: '', at: Math.max(...fresh.map(c => Date.parse(c.added) || 0)), lines: fresh.map(c => c.label),
          text: fresh.length === 1 ? 'New feature: set who may use “' + fresh[0].label + '”.' : fresh.length + ' new features: set who may use them.' }]);
      }
    } catch (e) { console.log('notices perm: ' + e); }
    /* b716 (Gita, 29 Dec: "For this round, just have the app developer get notifications as to which events/regions/
       seasons need to be evaluated for closure so as to not overwhelm everyone else"). */
    try {
      if (auth.isDev(email)) {   // live since b724
        const pl = (n, w) => n + ' open ' + w + (n === 1 ? '' : 's');
        app.sheetMemoClear_(); app.setSeasonContext_('');
        take(app.yearCloseFind_().map(x => ({ key: 'yrc:' + x.season, group: 'todo', kind: 'yearclose', loc: '', place: x.name, season: x.season, region: '', event: '', at: 0,
          lines: x.lines, text: 'Evaluate for closing: ' + x.name + ' is still open' + (x.regions || x.events ? ' (' + [x.regions ? pl(x.regions, 'region') : '', x.events ? pl(x.events, 'event') : ''].filter(Boolean).join(', ') + ')' : '') + '.' })));
      }
    } catch (e) { console.log('notices year: ' + e); }
    // Sign-in requests, for those who can give roles.
    if (universal || people.givesAny(P, grants, false)) {
      try {
        auth.requests().forEach(r => take([{ key: 'sgn:' + r.email, group: 'req', kind: 'signin', loc: '', place: 'People',
          season: '', at: Date.parse(r.at) || 0, by: r.name || r.email, lines: [r.email],
          text: (r.name || r.email) + ' has requested to use the app.' }]));
      } catch (e) {}
    }
    // Answers to their own stock requests (b435, Gita: "I should get a notification in either case"), for 30 days.
    try {
      const since = clock() - 30 * 864e5;
      app.stockReqsMine_(email).forEach(r => {
        // Modify (b440): the one asked changed it; it is still open.
        if (r.status === 'open' && (r.changedAt || 0) >= since) {
          take([{ key: 'ans:' + r.id + ':changed:' + r.changedAt, group: 'ans', kind: 'answer', loc: r.location, place: '', season: '', at: r.changedAt, id: r.id,
            status: 'changed', lines: r.lines, text: (r.changedBy || r.to) + ' has changed your request to ' + r.what + '.' }]);
          return;
        }
        if ((r.status !== 'sent' && r.status !== 'declined') || (r.answeredAt || 0) < since) return;
        const who = r.answeredBy || r.to;
        take([{ key: 'ans:' + r.id + ':' + r.status, group: 'ans', kind: 'answer', loc: r.location, place: '', season: '', at: r.answeredAt, id: r.id,
          status: r.status, lines: r.lines,
          text: r.status === 'sent' ? who + ' has sent the ' + r.what + ' you requested.' : who + ' has declined your request for ' + r.what + '.' }]);
      });
    } catch (e) { console.log('notices answers: ' + e); }
    // b455: batches they were given to receive (by sign-in, or by name if typed before they joined),
    // support requests asked of them, and the answers to theirs (30 days).
    try {
      app.sheetMemoClear_(); app.setSeasonContext_('');
      take(app.receiverNotices_(email, (() => { try { return auth.nameOf(email); } catch (e) { return ''; } })()));
      take(app.supportNotices_(email, clock() - 30 * 864e5));
      // b460: installment payments due: on the local contact's To Do, to ask the buyer.
      take(app.instNotices_(email, istDay(clock())));
    } catch (e) { console.log('notices receive/support: ' + e); }
    // Their reimbursement claims that Finance changed (b440, Modify), for 30 days.
    try {
      expenses.claimsChangedFor(email, clock() - 30 * 864e5).forEach(c => take([{ key: 'ans:x:' + c.id + ':' + c.at, group: 'ans', kind: 'answer', loc: '', place: 'Finance', season: '', at: c.at, id: c.id,
        status: 'changed', lines: [...(c.desc ? ['For: ' + c.desc] : []), ...(c.from ? ['You asked for: ' + money(c.from.amt, c.from.cur)] : [])],
        text: c.by + ' has changed your reimbursement request to ' + money(c.amt, c.cur) + '.' }]));
    } catch (e) { console.log('notices claim changes: ' + e); }
    /* b550 (Gita, 22 Dec Build Note #185: "I am not receiving notifications to enter in the pending amount for printing or
       shipping, please make sure this is firing."): a cost not known yet (a Pending Expense, kept in their own settings)
       is on their To Do in the 🔔 too, so it reaches their push and email like any To Do. Nothing is stored for it.
       Live since b584 (Gita, 25 Dec). */
    try {
      (((auth.prefsOf(email) || {}).pendExp) || []).forEach(x => { if (!x || !x.id) return;
        const at0 = Array.isArray(x.at) && x.at[0] ? x.at[0] : {};
        take([{ key: 'pex:' + x.id, group: 'todo', kind: 'pexp', loc: String(at0.loc || ''), place: '', season: String(at0.seasonId || ''),
          at: Date.parse(x.ts) || 0, id: String(x.id), text: 'Enter the cost: ' + String(x.desc || (x.category || 'Shipping')) }]); });
    } catch (e) { console.log('notices pending expenses: ' + e); }
    // b459: low stock at the main storehouse, for the people chosen for each level.
    try { take(lowNotices(email)); } catch (e) { console.log('notices low stock: ' + e); }
    try { renameMark(out, email); } catch (e) { console.log('notices renames: ' + e); }
    return out.sort((a, b) => (b.at || 0) - (a.at || 0));
  }

  /* b519 (Gita, 21 Dec: "notifies anyone who has a notification currently active with my name on. I.e. You sent 4
     books where Mouli S is the receiver - they have changed their name to Syamasundari."): an active request or To Do
     item that names someone who changed their name (in the last 30 days, after the item began) says so, and counts
     as new again, so the bell, email and phone tell them once, as for any new item. Read only. */
  const rnFold = t => { let x = String(t || ''); try { x = x.normalize('NFD').replace(/[\u0300-\u036f]/g, ''); } catch (e) {}
    return ' ' + x.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim() + ' '; };
  function renameMark(out, email) {
    const R = (app.renamesAll_() || []).filter(x => x.e !== email && rnFold(x.t).trim());
    if (!R.length) return;
    out.forEach(n => {
      if ((n.group !== 'req' && n.group !== 'todo') || n.kind === 'signin') return;
      const hay = rnFold([n.text, n.by].concat(Array.isArray(n.lines) ? n.lines : []).join(' | '));
      const hit = R.filter(x => (n.at || 0) <= x.at && hay.indexOf(rnFold(x.t)) >= 0);
      if (!hit.length) return;
      const said = hit.map(x => x.f + ' has changed their name to ' + x.t + '.');
      n.renamed = said;
      n.text = String(n.text || '') + ' ' + said.join(' ');
      n.key = n.key + ':rn' + Math.max(...hit.map(x => x.at));
    });
  }

  /* ---- Low stock alerts (b459) ----
     Gita (17 Dec): Review when a title at the main storehouse goes under 250, Critical under
     150, each to the people chosen for it. In the bell for as long as it lasts; emailed (and
     sent to their phones) once, when the title crosses the line, whatever their email setting.
     The titles already alerted are one small setting (lowSent), written only when it changes. */
  const LOW_WORD = { crit: 'Critical low stock', rev: 'Review stock' };
  let lowMemo = null;                  // worked out once for a whole check, not kept after it
  const lowNow = () => {
    if (!lowStock) return null;
    if (lowMemo) return lowMemo.d;
    let d = null; try { d = lowStock(); } catch (e) { console.log('low stock: ' + e); }
    return d;
  };
  const lowLine = (t, d) => t.name + ': ' + (t.qty > 0 ? t.qty + ' left' : 'none left') + ' at ' + d.where;
  /* b461 (Gita, 18 Dec: "for each alert for each individual book, please allow me to dismiss the
     ones that aren't important", e.g. diaries): each person's own dismissals (setting lowOff,
     { bookId: 'rev' | 'crit' }). A dismissed Review alert comes back if the title falls to Critical;
     a dismissed Critical one stays away until they bring it back. */
  const lowOffOf = email => { try { const o = (auth.prefsOf(email) || {}).lowOff; return o && typeof o === 'object' ? o : {}; } catch (e) { return {}; } };
  const lowHidden = (off, t) => !!off[t.id] && (off[t.id] === 'crit' || t.level === 'rev');
  const lowFor = (d, email) => {
    const crit = d.cfg.critTo.indexOf(email) >= 0, rev = d.cfg.reviewTo.indexOf(email) >= 0;
    return d.low.filter(t => t.level === 'crit' ? crit : rev);
  };
  function lowNotices(email) {
    const d = lowNow(); if (!d || !d.low.length) return [];
    const off = lowOffOf(email);
    return lowFor(d, email).filter(t => !lowHidden(off, t)).map(t => ({
      key: 'low:' + t.level + ':' + t.id, group: 'alert', kind: t.level === 'crit' ? 'lowcrit' : 'lowrev',
      loc: '', region: 'rg_hq', event: '', season: '', place: d.where, at: 0, id: t.id, level: t.level,
      text: t.name + ': ' + (t.qty > 0 ? t.qty + ' left' : 'none left') + ' (under ' + (t.level === 'crit' ? d.cfg.critical : d.cfg.review) + ')' }));
  }
  /* What they dismissed that is still low, so the bell can offer to bring it back. */
  function lowDismissed(email) {
    const d = lowNow(); if (!d || !d.low.length) return [];
    const off = lowOffOf(email);
    return lowFor(d, email).filter(t => lowHidden(off, t)).map(t => ({ id: t.id, name: t.name, qty: t.qty, level: t.level }));
  }
  /* What crossed a line since the last check: one email per level to each of its people
     (leaving out what each of them dismissed). */
  function lowCheck() {
    const d = lowNow(); if (!d) return [];
    const sent = parse(kv.getProp('lowSent'), {}), next = {}, fresh = { crit: [], rev: [] };
    d.low.forEach(t => {
      next[t.id] = t.level;
      if (sent[t.id] !== t.level && !(sent[t.id] === 'crit' && t.level === 'rev')) fresh[t.level].push(t);
    });
    if (JSON.stringify(next) !== JSON.stringify(sent)) {
      if (Object.keys(next).length) kv.setProp('lowSent', JSON.stringify(next)); else kv.delProp('lowSent');
      /* b464 (Gita, 18 Dec): "If I dismiss a low stock alert -- when there is new stock added and it is
         higher than the thresholds, please turn the alert back on." A title back above both lines is
         taken off everyone's dismissed list, so its next fall alerts again. Only the people who had
         dismissed it are written. */
      const up = Object.keys(sent).filter(id => !next[id]);
      if (up.length) { try { const all = auth.prefAll('lowOff') || {};
        Object.keys(all).forEach(email => { const o = all[email]; if (!o || typeof o !== 'object' || !up.some(id => o[id])) return;
          const n = Object.assign({}, o); up.forEach(id => { delete n[id]; });
          auth.setPref(email, 'lowOff', Object.keys(n).length ? n : null); }); } catch (e) { console.log('low stock back on: ' + e); } }
    }
    const out = [], pre = practice ? '[Practice] ' : '', url = APP_URL + (practice ? '?practice' : '') + '#bell';
    ['crit', 'rev'].forEach(lv => {
      if (!fresh[lv].length) return;
      const line = lv === 'crit' ? d.cfg.critical : d.cfg.review;
      (lv === 'crit' ? d.cfg.critTo : d.cfg.reviewTo).forEach(email => {
        const off = lowOffOf(email), news = fresh[lv].filter(t => !lowHidden(off, t));
        if (!news.length) return;
        const others = d.low.filter(t => t.level === lv && news.indexOf(t) < 0 && !lowHidden(off, t));
        const subject = LOW_WORD[lv] + ': ' + (news.length === 1 ? lowLine(news[0], d) : news.length + ' titles under ' + line + ' at ' + d.where);
        const lines = ['Now under ' + line + ':', ...news.map(t => lowLine(t, d)),
          ...(others.length ? ['', 'Already under ' + line + ':', ...others.map(t => lowLine(t, d))] : [])];
        const name = (() => { try { return auth.nameOf(email); } catch (e) { return ''; } })();
        out.push({ to: addressOf(email), subject: pre + subject,
          body: ['Hare Krishna' + (name ? ' ' + name : '') + ',', '', subject, '', ...lines, '',
            'Open the app: ' + url, '', 'You get these because you were chosen for ' + LOW_WORD[lv] + ' alerts (Books › Low Stock Alerts). Dismiss a title in the bell to stop its alerts.'].join('\n') });
        /* b463 (Gita 18 Dec: "Alerts show why there is an alert, and then when I click it, it takes me to the
           specific alert itself"): one message per title, opening at that title's alert. */
        if (push && push.subs.of(email).length) news.slice(0, 6).forEach(t => pushOut.push({ email, message: { title: (pre + 'Stock Alert (' + t.name + ')').slice(0, 120), body: '', tag: 'tbs-low:' + lv + ':' + t.id + (practice ? '-p' : ''),
          url: linkTo({ key: 'low:' + lv + ':' + t.id }) } }));
      });
    });
    return out;
  }

  /* b465 (Gita, 18 Dec: "I tested to see if a dismissed low stock would retrigger after adding enough
     stock and then having the stock return to below the trigger threshold. It didn't."): the check above
     runs at most every 5 minutes, so stock that went up and came down again in between was never seen
     above the lines. Now, straight after any change that can add stock, a title no longer low is taken
     off everyone's dismissed list and off the alerted list, so its next fall alerts again. Written only
     when something changes. */
  function lowSettle() {
    if (!lowStock) return 0;
    const sent = parse(kv.getProp('lowSent'), {}), sentIds = Object.keys(sent);
    let offAll = null;
    if (!sentIds.length) { offAll = auth.prefAll('lowOff') || {}; if (!Object.keys(offAll).length) return 0; }
    const d = lowNow(); if (!d) return 0;
    const low = {}; d.low.forEach(t => { low[t.id] = 1; });
    let n = 0;
    offAll = offAll || auth.prefAll('lowOff') || {};
    Object.keys(offAll).forEach(email => { const o = offAll[email]; if (!o || typeof o !== 'object') return;
      const gone = Object.keys(o).filter(id => !low[id]); if (!gone.length) return;
      const k = Object.assign({}, o); gone.forEach(id => { delete k[id]; });
      auth.setPref(email, 'lowOff', Object.keys(k).length ? k : null); n++; });
    const up = sentIds.filter(id => !low[id]);
    if (up.length) { const k = {}; sentIds.forEach(id => { if (low[id]) k[id] = sent[id]; });
      if (Object.keys(k).length) kv.setProp('lowSent', JSON.stringify(k)); else kv.delProp('lowSent'); n++; }
    return n;
  }

  /* b466: someone has signed up to pay in installments. Their local contact and the owners hear at once, by
     email and on their phones, whatever their settings (it happens rarely and needs someone to follow it up).
     b467 (Gita, 18 Dec 17:52 IST): the emails in her own words, and a reminder email 24 hours before each payment. */
  const istDay = t => new Date(t + 5.5 * 3600e3).toISOString().slice(0, 10);       // the day in India
  const longDate = d => { try { return new Date(d + 'T12:00:00Z').toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }); } catch (e) { return d; } };
  const periodText = days => { const u = days >= 56 ? ['month', Math.round(days / 30.44)] : days >= 14 ? ['week', Math.round(days / 7)] : ['day', Math.max(1, days)];
    return u[1] + ' ' + u[0] + (u[1] === 1 ? '' : 's'); };
  const instLink = info => APP_URL + (practice ? '?practice' : '') + '#inst=' + encodeURIComponent(info.id) + '@' + encodeURIComponent(info.loc || '')
    + (info.rid ? '@' + encodeURIComponent(info.sid || '') + '@' + encodeURIComponent(info.rid) : '');   // b469: season and region
  /* b468 (Gita, 18 Dec 21:59 IST): her layout, a blank line between each part, and the link to the transaction.
     b469 (Gita, 18 Dec 23:06 IST: "The follow up emails should be drafted as I instructed ... with the email I
     drafted for you earlier"): the follow-up is the same email, only its subject differs. */
  const instFollowSubject = info => 'Please follow-up on payment ' + info.k + ' of ' + info.n + '.';
  function instBody(info, email) {
    const name = (() => { try { return auth.nameOf(email) || ''; } catch (e) { return ''; } })();
    return ['Hare Krishna' + (name ? ', ' + name : '') + '!', '',
      'A devotee in your region has signed up to pay for ' + info.what + ' in ' + info.n + ' installments over ' + periodText(info.days) + '.', '',
      'They have already paid ' + money(info.paid, info.cur) + '.', '',
      'Here is their contact information.', info.buyer, ...(info.phone ? [info.phone] : []), '',
      'Their next payment is due on ' + longDate(info.next) + '.', '',
      'You will receive an email 24 hours before this date so that you can remind them of the payment due.', '',
      'The transaction can be found at the following url:', instLink(info), '',
      'Thank you for your service!!', '', 'Your aspiring servants,', 'IDS Book Tour Team'].join('\n');
  }
  function instNew(info) {
    if (!info) return 0;
    const to = [];
    const add = e => { e = String(e || '').toLowerCase(); if (e && to.indexOf(e) < 0) to.push(e); };
    add(info.contactId); (auth.ownerList() || []).forEach(add);
    const pre = practice ? '[Practice] ' : '';
    const subject = pre + info.buyer + ' has signed up for an installment plan.';
    const mails = to.map(email => ({ to: addressOf(email), subject, body: instBody(info, email) }));
    if (push) to.forEach(email => { if (push.subs.of(email).length) pushOut.push({ email, message: { title: (pre + 'Payment Plan (' + info.buyer + ')').slice(0, 120), body: '',
      tag: 'tbs-instnew:' + info.id + (practice ? '-p' : ''), url: instLink(info) } }); });
    return mails;
  }
  /* b468 (Gita, 18 Dec 21:59 IST: "Can you send me test emails for the follow up emails?"): once, from the practice
     app, the newest plan's sign-up email and its next reminder, marked [Test], to Gita (the owner of that name, or
     the first owner). One small setting records that it was sent. */
  function instTest() {
    if (!practice || !app.instLatest_ || kv.getProp('instTest472')) return [];
    app.sheetMemoClear_(); app.setSeasonContext_('');
    const info = app.instLatest_(istDay(clock()));
    if (!info) return [];
    const owners = auth.ownerList() || [];
    const plain = x => String(x || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '');   // "Gīta" is Gita too
    const to = owners.find(e => { try { return /gita/i.test(plain(auth.nameOf(e))) || /gita/i.test(e); } catch (err) { return false; } }) || owners[0];
    if (!to) return [];
    kv.setProp('instTest472', '1');
    const pre = '[Practice] [Test] ';
    return [{ to: addressOf(to), subject: pre + info.buyer + ' has signed up for an installment plan.', body: instBody(info, info.contactId || to) },
      { to: addressOf(to), subject: pre + instFollowSubject(info), body: instBody(info, info.contactId || to) }];
  }
  /* 24 hours before a payment is due (the day before, in India), the local contact is emailed once for it.
     Which reminders went out is one small setting (instRem), written only when one is sent. */
  function instRemind() {
    if (!app.instDueOn_) return [];
    const tomorrow = istDay(clock() + 864e5);
    app.sheetMemoClear_(); app.setSeasonContext_('');
    const due = app.instDueOn_(tomorrow) || [];
    if (!due.length) return [];
    const sent = parse(kv.getProp('instRem'), []), out = [], pre = practice ? '[Practice] ' : '';
    due.forEach(info => {
      const key = info.id + ':' + info.k;
      if (sent.indexOf(key) >= 0 || !info.contactId) return;
      sent.push(key);
      const subject = pre + instFollowSubject(info);
      out.push({ to: addressOf(info.contactId), subject, body: instBody(info, info.contactId) });
      // b468: and a notification on their phone, whatever their settings.
      if (push && push.subs.of(info.contactId).length) pushOut.push({ email: info.contactId, message: { title: (pre + 'To Do (Payment Reminder)').slice(0, 120), body: '',
        tag: 'tbs-instrem:' + key + (practice ? '-p' : ''), url: instLink(info) } });
    });
    if (out.length) kv.setProp('instRem', JSON.stringify(sent.slice(-500)));
    return out;
  }

  /* ---- Email ---- */
  const mailPrefs = () => {
    const all = auth.prefAll('mail'), out = {};
    Object.keys(all).forEach(m => { if (modeOk(all[m])) out[m] = all[m]; });
    return out;
  };
  const isAsk = n => n.group === 'req' || n.group === 'ans';            // a request, or the answer to one of theirs
  /* b460 (Gita 17 Dec): "Notify me about help requests" (their own setting 'help', on unless 'off'):
     calls for help still show in the bell, but are not emailed or sent to the phone when it is off.
     b459: alerts mail themselves (lowCheck). */
  const helpOff = email => { try { return (auth.prefsOf(email) || {}).help === 'off'; } catch (e) { return false; } };
  /* b462 (Gita 18 Dec): "Notification options should show up as follows: Requests - Off, Push, Email; To Do - Off,
     Push, Email; Help - Off, Push, Email". A setting (mail or push) can now be any of the letters r (requests),
     t (To Do) and h (help). The older 'req' (requests and help) and 'all' (with the To Do) still work, with the
     b460 'help' switch. */
  const modeSet = (mode, email) => {
    if (mode === 'req' || mode === 'all') { const off = email && helpOff(email); return { r: true, t: mode === 'all', h: !off }; }
    const m = String(mode || ''); return { r: m.indexOf('r') >= 0, t: m.indexOf('t') >= 0, h: m.indexOf('h') >= 0 };
  };
  const kindOf = n => n.help ? 'h' : isAsk(n) ? 'r' : 't';
  /* b469 (Gita, 18 Dec: "You created an email about monitoring a payment plan. This should not be used ... When
     someone signs up for an installment: 1 notification in the app, 1 to the phone, 1 email. That's it."): a payment
     plan's own Requests item, and its day-before To Do, are never emailed or pushed on their own; instNew and
     instRemind send the one email and the one phone notification. */
  /* b470 (Gita, 19 Dec 00:21 IST: "I still got two emails about the installment"): the sale's own "Payment still
     owed" To Do and the plan's due-day To Do are not emailed or pushed either; the plan has its one email. */
  const ownMail = n => n.kind === 'instmon' || n.kind === 'inst' || n.instPlan || /^instpre:/.test(String(n.key || ''));
  const wanted = (list, mode, email) => { const s = modeSet(mode, email);
    return list.filter(n => n.group !== 'alert' && !ownMail(n) && (n.kind === 'pocity' ? s.r || s.t || s.h : s[kindOf(n)])); };   // b574: pocity, by whichever they turned on
  /* Straight to that request in the app (b435, Gita: "take someone directly to the request"). */
  const linkTo = n => APP_URL + (practice ? '?practice' : '') + (n ? '#req=' + encodeURIComponent(n.key) : '#bell');
  /* Turning email on starts from what is already waiting: only what arrives
     afterwards is sent, so nobody's first email is a list of everything. */
  function baseline(email, mode) {
    email = String(email || '').toLowerCase();
    if (!modeOk(mode)) { if (kv.getProp('mailSeen:' + email)) kv.delProp('mailSeen:' + email); return; }
    const keys = wanted(forPerson(email), mode, email).map(n => n.key);
    kv.setProp('mailSeen:' + email, JSON.stringify(keys));
  }
  function addressOf(email) {
    try { const c = auth.contactOf(email); if (c && c.email) return c.email; } catch (e) {}
    return email;
  }
  /* b432 (Gita 17 Dec): each request is its own email, its subject the request's
     one line ("Elena has requested 16 Books from you."), its books one per line.
     What is new on their To Do comes together in one more email. */
  function compose(email, fresh) {
    const name = (() => { try { return auth.nameOf(email); } catch (e) { return ''; } })();
    const to = addressOf(email), url = APP_URL + (practice ? '?practice' : '');
    const pre = practice ? '[Practice] ' : '';
    const foot = ['', 'Open the app: ' + url, '',
      'You get these emails because you turned them on in the app (Menu › your name › Notifications). You can turn them off there.'];
    const hello = ['Hare Krishna' + (name ? ' ' + name : '') + ',', ''];
    const out = fresh.filter(isAsk).map(n => ({ to, subject: pre + n.text,
      body: [...hello, n.text, '', ...(n.lines || []), '', 'Open this request: ' + linkTo(n), ...foot].join('\n') }));
    /* b470 (Gita, 19 Dec 00:21 IST: "One new item on To Do is showing up as one conversation in Gmail. Again. All
       emails need to be separate emails when notified."): each To Do item is its own email, its own subject (what
       it is, and where), opening at that item. */
    fresh.filter(n => !isAsk(n)).slice(0, LIST_MAX).forEach(n => out.push({ to,
      subject: (pre + n.text + (n.place ? ' (' + n.place + ')' : '')).slice(0, 190),
      body: [...hello, n.text, ...(n.place ? [n.place] : []), '', ...(n.lines || []), ...((n.lines || []).length ? [''] : []),
        'Open this To Do item: ' + linkTo(n), ...foot].join('\n') }));
    return out;
  }
  let lastCheck = 0;
  /* Compare and queue. Returns the emails made (the phone messages wait in pushOut for tick). */
  function check(force) {
    if (!force && clock() - lastCheck < CHECK_MS) return [];
    lastCheck = clock();
    const prefs = mailPrefs(), made = [], memo = {};
    lowMemo = null; lowMemo = { d: lowNow() };
    const listOf = email => memo[email] || (memo[email] = forPerson(email));
    checkPush(listOf);
    Object.keys(prefs).forEach(email => {
      try {
        const list = wanted(listOf(email), prefs[email], email);
        const raw = kv.getProp('mailSeen:' + email);
        if (!raw) { kv.setProp('mailSeen:' + email, JSON.stringify(list.map(n => n.key))); return; }
        const had = new Set(parse(raw, []));
        const fresh = list.filter(n => !had.has(n.key));
        if (!fresh.length) return;
        kv.setProp('mailSeen:' + email, JSON.stringify(list.map(n => n.key)));
        made.push(...compose(email, fresh));
      } catch (e) { console.log('mail check ' + email + ': ' + e); }
    });
    try { made.push(...lowCheck()); } catch (e) { console.log('low stock check: ' + e); }
    try { made.push(...instRemind()); } catch (e) { console.log('installment reminders: ' + e); }
    try { made.push(...instTest()); } catch (e) { console.log('installment test emails: ' + e); }
    lowMemo = null;
    return made;   // b460: installment reminders go to the local contact's To Do (instNotices_), not to the buyer
  }
  function queue(mails) {
    mails = (mails || []).filter(m => m && /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(String(m.to || '')));
    if (!mails.length) return 0;
    const box = parse(kv.getProp('mailOut'), []);
    mails.forEach(m => box.push(Object.assign({ to: String(m.to).slice(0, 200), subject: String(m.subject || '').slice(0, 200), body: String(m.body || '').slice(0, 20000) },
      // b472: a receipt's PDF rides along (base64), for the mailer to attach.
      m.pdf && typeof m.pdf.b64 === 'string' && m.pdf.b64.length <= 700000 && /^[A-Za-z0-9+/=]+$/.test(m.pdf.b64) ? { pdf: { name: String(m.pdf.name || 'Receipt.pdf').slice(0, 80), b64: m.pdf.b64 } } : {})));
    let keep = box.slice(-OUTBOX_MAX), text = JSON.stringify(keep);
    // The outbox stays well under the database's size for one value: the oldest PDFs go first (their text stays).
    for (let i = 0; text.length > 1500000 && i < keep.length; i++) if (keep[i].pdf) { delete keep[i].pdf; text = JSON.stringify(keep); }
    kv.setProp('mailOut', text);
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
    Object.keys(all).forEach(m => { if (modeOk(all[m])) out[m] = all[m]; });
    return out;
  };
  function pushBaseline(email, mode) {
    email = String(email || '').toLowerCase();
    if (!modeOk(mode)) { if (kv.getProp('pushSeen:' + email)) kv.delProp('pushSeen:' + email); return; }
    kv.setProp('pushSeen:' + email, JSON.stringify(wanted(forPerson(email), mode, email).map(n => n.key)));
  }
  /* b468 (Gita 18 Dec: "details on the phone notifications should be the human sounding line 'Madhu Krishna
     requested 8 books' 'Anshu asked for your help!' Don't put all the details in the notification"): one
     short line, nothing under it. The tap still opens that exact item. */
  /* b470 (Gita 19 Dec: "The phone app messages need to be even simpler: Just: Stock Alert (NAME) / Request
     (Stock, Help, etc.)"): what it is, and in brackets which kind. The tap still opens that exact item. */
  const PUSH_KIND = { stock: 'Request (Stock)', fulfil: 'Request (Pre-order)', support: 'Request (Help)', answer: 'Request (Reply)',
    instmon: 'Request (Payment Plan)', signin: 'Request (Sign-in)', claim: 'Request (Claim)',
    pay: 'To Do (Payment)', pre: 'To Do (Pre-order)', count: 'To Do (Count)', cash: 'To Do (Cash)', cashflag: 'To Do (Cash)', extrasale: 'To Do (Possible Logging Error)',
    change: 'To Do (Change)', receive: 'To Do (Receive Books)', transit: 'To Do (Receive Books)', inst: 'To Do (Payment Reminder)', ready: 'To Do (Ready for Sales)', ordship: 'To Do (Order to Ship)',
    permnew: 'To Do (Permissions)', yearclose: 'To Do (Evaluate for Closing)', pocity: 'To Do (Pre-order City)' };
  function pushLine(n) {
    if (n.kind === 'lowcrit' || n.kind === 'lowrev') return 'Stock Alert (' + String(n.text || '').split(': ')[0] + ')';
    return PUSH_KIND[n.kind] || (isAsk(n) ? 'Request' : 'To Do');
  }
  /* One message per request, its one line; new To Do items together in one more. */
  function pushMessages(fresh) {
    const title = (practice ? '[Practice] ' : '') + 'Book Sales', url = APP_URL + (practice ? '?practice' : '') + '#bell';
    /* b438 (Gita: "Can my app notification tell me what's happening?"): the heading is what
       happened ("Elena has requested 16 Books from you."), the details underneath. */
    const pre = practice ? '[Practice] ' : '';
    const out = fresh.filter(isAsk).map(n => ({ title: (pre + pushLine(n)).slice(0, 120), body: '', tag: 'tbs-' + n.key, url: linkTo(n) }));
    /* b463 (Gita 18 Dec: "Phone notifications are not specific and they do not take me to the specific
       request"): each new To Do item is its own message, saying what it is, and opens at that item. Only a
       long burst (more than 5) ends with one message for the rest. */
    const todo = fresh.filter(n => !isAsk(n));
    todo.slice(0, todo.length > 6 ? 5 : 6).forEach(n => out.push({ title: (pre + pushLine(n)).slice(0, 120), body: '', tag: 'tbs-' + n.key, url: linkTo(n) }));
    if (todo.length > 6) out.push({ url, tag: 'tbs-todo-' + (practice ? 'p' : 'l'),
      title: pre + (todo.length - 5) + ' more new items are on your To Do', body: '' });
    return out;
  }
  function checkPush(listOf) {
    if (!push) return;
    const prefs = pushPrefs();
    Object.keys(prefs).forEach(email => {
      try {
        const phones = push.subs.of(email).length;
        const list = wanted(listOf(email), prefs[email], email);
        const raw = kv.getProp('pushSeen:' + email);
        if (!raw) { kv.setProp('pushSeen:' + email, JSON.stringify(list.map(n => n.key))); return; }
        const had = new Set(parse(raw, []));
        const fresh = list.filter(n => !had.has(n.key));
        if (!fresh.length) return;
        kv.setProp('pushSeen:' + email, JSON.stringify(list.map(n => n.key)));
        if (!phones) return;                    // no phone turned on: nothing is kept back for later
        pushMessages(fresh).forEach(message => pushOut.push({ email, message }));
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
  /* "Send a test" from the bell (b432): straight to this one phone, and the push service's answer back. */
  async function pushTest(email, endpoint) {
    if (!push) return { status: 0 };
    const sub = push.subs.of(email).find(x => x.endpoint === String(endpoint || ''));
    if (!sub) return { status: 0, missing: true };
    const status = await push.web.send(sub, { title: (practice ? '[Practice] ' : '') + 'Book Sales', body: 'This is a test. Notifications work on this phone.',
      tag: 'tbs-test', url: APP_URL + (practice ? '?practice' : '') + '#bell' });
    if (status === 404 || status === 410) push.subs.drop(sub.endpoint);
    return { status };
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
    kv.setProp('mailTakenAt', String(Date.now()));   // b472: only when emails were actually collected (one row)
    return out;
  }
  /* The practice server's emails, handed over (checked by the caller's secret). */
  function fromPractice(mails) {
    const list = (Array.isArray(mails) ? mails : []).slice(0, 50).map(m => Object.assign({}, m, {
      subject: /^\[Practice\]/.test(String(m && m.subject || '')) ? m.subject : '[Practice] ' + String(m && m.subject || '') }));
    return queue(list);
  }
  return { addressOf, forPerson, lowDismissed, lowSettle, instNew, instRemind, instTest, sendOn, baseline, check, tick, take, fromPractice, queue, compose, pushBaseline, sendPush, pushMessages, pushTest };
}
