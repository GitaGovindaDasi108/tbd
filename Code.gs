/* ==================================================================
   Book Sales — the server (Google Apps Script)
   ------------------------------------------------------------------
   Paste this whole file into your Google Sheet:
     Extensions › Apps Script › replace everything in Code.gs › Save.
   Then: Deploy › New deployment › Web app
     Execute as: Me      Who has access: Anyone
   Copy the web app address (ends in /exec) into config.js.

   Every record lives in this Sheet, one tab each (Books, Regions,
   Events, Stock Moves, Sales, Expenses, People, Activity Log,
   Settings). The tabs are made automatically the first time the
   app is opened. You can read them any time; please don't edit
   the ID columns by hand.
   ================================================================== */

var TIME_ZONE = 'Asia/Kolkata';           // all dates and times are kept in IST
var SESSION_DAYS = 60;                     // how long a sign-in lasts on a device

/* Each tab: [key used by the app, column heading in the Sheet] */
var TABS = {
  'People':      [['name','Name'],['login','Login'],['pass','Password (scrambled)'],['added','Added'],['active','Active']],
  'Books':       [['id','Book ID'],['title','Title'],['lang','Language'],['cat','Category'],['price','Price (₹)'],['active','Active'],['added','Added']],
  'Regions':     [['id','Region ID'],['name','Name'],['closed','Closed'],['added','Added']],
  'Events':      [['id','Event ID'],['region','Region ID'],['name','Name'],['start','Start'],['end','End'],['closed','Closed'],['added','Added']],
  'Stock Moves': [['id','Move ID'],['when','When'],['book','Book ID'],['title','Title'],['from','From ID'],['fromName','From'],
                  ['to','To ID'],['toName','To'],['qty','Copies'],['kind','Kind'],['note','Note'],['by','By'],['deleted','Deleted']],
  'Sales':       [['id','Sale ID'],['when','When'],['place','Place ID'],['placeName','Place'],['book','Book ID'],['title','Title'],
                  ['qty','Copies'],['price','Price (₹)'],['amount','Amount (₹)'],['pay','Payment'],['status','Status'],
                  ['buyer','Buyer'],['note','Note'],['by','By'],['paidOn','Paid on'],['deleted','Deleted']],
  'Expenses':    [['id','Expense ID'],['date','Date'],['place','Place ID'],['placeName','Place'],['cat','Category'],['desc','Description'],
                  ['amount','Amount (₹)'],['paidBy','Paid by'],['note','Note'],['by','Recorded by'],['when','Recorded'],['deleted','Deleted']],
  'Activity Log':[['when','When'],['by','By'],['what','What happened']],
  'Settings':    [['key','Setting'],['value','Value']]
};

var DEFAULT_SETTINGS = {
  appName: 'Book Sales',
  subtitle: '',
  bookCats: 'Big Books\nSmall Books\nOther',
  payTypes: 'Cash\nUPI\nCard\nBank Transfer',
  expenseCats: 'Printing\nShipping\nTravel\nFood\nVenue\nSupplies\nOther'
};

/* ---------------- web entry points ---------------- */

function doGet() {
  return ContentService.createTextOutput('The Book Sales server is running. Open the app from its web page.');
}

function doPost(e) {
  var out;
  try {
    var req = JSON.parse((e && e.postData && e.postData.contents) || '{}');
    out = handle_(req);
  } catch (err) {
    out = { ok: false, error: String(err && err.message || err) };
  }
  return ContentService.createTextOutput(JSON.stringify(out)).setMimeType(ContentService.MimeType.JSON);
}

/* Run this once from the editor if you like (the app also does it by itself). */
function setup() {
  var ss = ss_();
  ss.setSpreadsheetTimeZone(TIME_ZONE);
  Object.keys(TABS).forEach(function (n) { tab_(n); });
  var have = settings_();
  Object.keys(DEFAULT_SETTINGS).forEach(function (k) {
    if (have[k] === undefined) add_('Settings', { key: k, value: DEFAULT_SETTINGS[k] });
  });
  var first = ss.getSheetByName('Sheet1');
  if (first && ss.getSheets().length > 1 && first.getLastRow() === 0) ss.deleteSheet(first);
}

/* ---------------- request router ---------------- */

var PUBLIC = { hello: 1, firstPerson: 1, signIn: 1 };

function handle_(req) {
  var a = String(req.action || '');
  if (!ACTIONS[a]) throw new Error('Unknown request: ' + a);
  if (!PUBLIC[a]) {
    var me = who_(req.token);
    if (!me) return { ok: false, signedOut: true, error: 'Please sign in again.' };
    req.me = me;
  }
  if (a === 'state' || a === 'hello' || a === 'log' || a === 'ver') return ACTIONS[a](req);
  var lock = LockService.getScriptLock();
  lock.waitLock(30000);
  try {
    ensure_();
    var res = ACTIONS[a](req) || {};
    if (res.ok === undefined) res.ok = true;
    if (res.ok && !res.noBump) bump_();
    if (res.ok && req.me) res.state = state_(req.me);
    return res;
  } finally {
    lock.releaseLock();
  }
}

var ACTIONS = {
  hello: function () {
    ensure_();
    var st = settings_();
    return { ok: true, needsFirstPerson: people_().length === 0, appName: st.appName, subtitle: st.subtitle };
  },
  ver: function () { return { ok: true, ver: ver_() }; },

  /* --- signing in --- */
  firstPerson: function (r) {
    if (people_().length) throw new Error('The first login already exists. Please sign in.');
    var p = newPerson_(r.name, r.login, r.password);
    var tok = newSession_(p.login);
    logIt_(p.name, 'Created the first login (' + p.login + ')');
    return { token: tok, name: p.name };
  },
  signIn: function (r) {
    var login = norm_(r.login), p = people_().filter(function (x) { return x.login === login; })[0];
    if (!p || !checkPass_(r.password, p.pass)) { Utilities.sleep(800); return { ok: false, error: 'That login and password don’t match.' }; }
    var tok = newSession_(p.login);
    return { token: tok, name: p.name, noBump: true };
  },
  signOut: function (r) { PropertiesService.getScriptProperties().deleteProperty('S:' + r.token); return { noBump: true }; },

  state: function (r) { return { ok: true, state: state_(r.me) }; },
  log: function () {
    var all = rows_('Activity Log');
    return { ok: true, log: all.slice(-400).reverse().map(function (x) { return { when: x.when, by: x.by, what: x.what }; }) };
  },

  /* --- people --- */
  addPerson: function (r) {
    var p = newPerson_(r.name, r.login, r.password);
    logIt_(r.me.name, 'Added a login for ' + p.name + ' (' + p.login + ')');
  },
  setPassword: function (r) {
    var login = norm_(r.login || r.me.login), p = person_(login);
    if (!p) throw new Error('No such login.');
    if (String(r.password || '').length < 4) throw new Error('Please use at least 4 characters for the password.');
    p.pass = hashPass_(r.password); put_('People', p);
    logIt_(r.me.name, login === r.me.login ? 'Changed their own password' : 'Set a new password for ' + p.name);
  },
  removePerson: function (r) {
    var p = person_(norm_(r.login));
    if (!p) throw new Error('No such login.');
    if (p.login === r.me.login) throw new Error('You can’t remove your own login.');
    p.active = 'no'; put_('People', p);
    logIt_(r.me.name, 'Removed the login for ' + p.name);
  },

  /* --- settings --- */
  saveSettings: function (r) {
    var have = rows_('Settings'), changed = [];
    Object.keys(DEFAULT_SETTINGS).forEach(function (k) {
      if (r.settings[k] === undefined) return;
      var v = String(r.settings[k]).trim(), row = have.filter(function (x) { return x.key === k; })[0];
      if (row) { if (String(row.value) !== v) { row.value = v; put_('Settings', row); changed.push(k); } }
      else { add_('Settings', { key: k, value: v }); changed.push(k); }
    });
    if (changed.length) logIt_(r.me.name, 'Changed settings: ' + changed.join(', '));
  },

  /* --- books --- */
  saveBook: function (r) {
    var b = r.book || {}, title = clip_(b.title, 120);
    if (!title) throw new Error('Please give the book a title.');
    var price = num_(b.price);
    if (price < 0) throw new Error('The price can’t be below zero.');
    var row = b.id ? find_('Books', b.id) : null;
    var clash = rows_('Books').filter(function (x) { return x.id !== b.id && x.active !== 'no' &&
      x.title.toLowerCase() === title.toLowerCase() && String(x.lang).toLowerCase() === String(b.lang || '').trim().toLowerCase(); })[0];
    if (clash) throw new Error('"' + title + '" in ' + (b.lang || 'that language') + ' is already in the list.');
    if (row) {
      row.title = title; row.lang = clip_(b.lang, 40); row.cat = clip_(b.cat, 40); row.price = price;
      if (b.active !== undefined) row.active = b.active ? 'yes' : 'no';
      put_('Books', row);
      logIt_(r.me.name, 'Edited the book ' + title + ' (₹' + price + ')');
      return { id: row.id };
    }
    var id = nextId_('Books', 'B');
    add_('Books', { id: id, title: title, lang: clip_(b.lang, 40), cat: clip_(b.cat, 40), price: price, active: 'yes', added: now_() });
    logIt_(r.me.name, 'Added the book ' + title + (b.lang ? ' (' + b.lang + ')' : '') + ' at ₹' + price);
    return { id: id };
  },

  /* --- regions and events --- */
  saveRegion: function (r) {
    var name = clip_(r.name, 80);
    if (!name) throw new Error('Please give the region a name.');
    if (r.id) {
      var row = find_('Regions', r.id); if (!row) throw new Error('That region is gone.');
      var was = row.name; row.name = name; if (r.closed !== undefined) row.closed = r.closed ? 'yes' : '';
      put_('Regions', row);
      logIt_(r.me.name, r.closed !== undefined ? (r.closed ? 'Closed' : 'Reopened') + ' the region ' + name : 'Renamed the region ' + was + ' to ' + name);
      return { id: row.id };
    }
    if (rows_('Regions').some(function (x) { return x.name.toLowerCase() === name.toLowerCase(); })) throw new Error('There is already a region called ' + name + '.');
    var id = nextId_('Regions', 'R');
    add_('Regions', { id: id, name: name, closed: '', added: now_() });
    logIt_(r.me.name, 'Added the region ' + name);
    return { id: id };
  },
  saveEvent: function (r) {
    var name = clip_(r.name, 80);
    if (!name) throw new Error('Please give the event a name.');
    var reg = find_('Regions', r.region);
    if (!reg) throw new Error('Please choose the region this event belongs to.');
    if (r.id) {
      var row = find_('Events', r.id); if (!row) throw new Error('That event is gone.');
      row.name = name; row.region = reg.id; row.start = cleanDate_(r.start); row.end = cleanDate_(r.end);
      if (r.closed !== undefined) row.closed = r.closed ? 'yes' : '';
      put_('Events', row);
      logIt_(r.me.name, r.closed !== undefined ? (r.closed ? 'Closed' : 'Reopened') + ' the event ' + name : 'Edited the event ' + name);
      return { id: row.id };
    }
    var id = nextId_('Events', 'E');
    add_('Events', { id: id, region: reg.id, name: name, start: cleanDate_(r.start), end: cleanDate_(r.end), closed: '', added: now_() });
    logIt_(r.me.name, 'Added the event ' + name + ' in ' + reg.name);
    return { id: id };
  },
  deletePlace: function (r) {
    var id = String(r.id || ''), tabName = id.charAt(0) === 'R' ? 'Regions' : 'Events', row = find_(tabName, id);
    if (!row) throw new Error('That place is gone.');
    var used = rows_('Stock Moves').some(function (m) { return m.deleted !== 'yes' && (m.from === id || m.to === id); }) ||
      rows_('Sales').some(function (s) { return s.deleted !== 'yes' && s.place === id; }) ||
      rows_('Expenses').some(function (x) { return x.deleted !== 'yes' && x.place === id; }) ||
      (tabName === 'Regions' && rows_('Events').some(function (e) { return e.region === id; }));
    if (used) throw new Error(row.name + ' already has books, sales, expenses or events, so it can’t be deleted. You can close it instead.');
    del_(tabName, row._row);
    logIt_(r.me.name, 'Deleted ' + (tabName === 'Regions' ? 'the region ' : 'the event ') + row.name);
  },

  /* --- stock --- */
  moveStock: function (r) {
    var kind = r.kind; // add | transfer | remove
    if (['add', 'transfer', 'remove'].indexOf(kind) < 0) throw new Error('Unknown kind of stock change.');
    var from = kind === 'add' ? '' : String(r.from || ''), to = kind === 'remove' ? '' : String(r.to || '');
    var places = placeMap_(), books = bookMap_();
    if (from && !places[from]) throw new Error('Please choose where the books come from.');
    if (to && !places[to]) throw new Error('Please choose where the books go.');
    if (from && to && from === to) throw new Error('The books are already there.');
    if (to && places[to].closed) throw new Error(places[to].name + ' is closed. Reopen it first.');
    var items = (r.items || []).map(function (i) { return { book: String(i.book), qty: Math.round(num_(i.qty)) }; })
      .filter(function (i) { return i.qty > 0; });
    if (!items.length) throw new Error('Please type how many copies.');
    if (from) {
      var have = stockAt_(from);
      items.forEach(function (i) {
        if ((have[i.book] || 0) < i.qty) throw new Error('Only ' + (have[i.book] || 0) + ' of ' + (books[i.book] || {}).title + ' at ' + places[from].name + '.');
      });
    }
    var id = nextId_('Stock Moves', 'M', true), when = now_(), note = clip_(r.note, 200), total = 0;
    items.forEach(function (i, n) {
      if (!books[i.book]) throw new Error('Unknown book.');
      total += i.qty;
      add_('Stock Moves', { id: id + '-' + (n + 1), when: when, book: i.book, title: books[i.book].title, from: from, fromName: from ? places[from].name : '',
        to: to, toName: to ? places[to].name : '', qty: i.qty, kind: kind, note: note, by: r.me.name, deleted: '' });
    });
    var words = kind === 'add' ? 'Added ' + total + ' books to ' + places[to].name
      : kind === 'remove' ? 'Took ' + total + ' books out of ' + places[from].name
      : 'Moved ' + total + ' books from ' + places[from].name + ' to ' + places[to].name;
    logIt_(r.me.name, words + (note ? ' (' + note + ')' : ''));
    return { id: id };
  },
  undoMove: function (r) {
    var id = String(r.id || ''), lines = rows_('Stock Moves').filter(function (m) { return m.id.split('-')[0] === id && m.deleted !== 'yes'; });
    if (!lines.length) throw new Error('That stock change is gone.');
    // Taking books back out of the place they went to must not leave it below zero.
    var to = lines[0].to;
    if (to) {
      var have = stockAt_(to);
      lines.forEach(function (m) { if ((have[m.book] || 0) < m.qty) throw new Error('Some of those books were already sold or moved on from ' + lines[0].toName + ', so this can’t be undone.'); });
    }
    lines.forEach(function (m) { m.deleted = 'yes'; put_('Stock Moves', m); });
    logIt_(r.me.name, 'Undid a stock change: ' + lines.map(function (m) { return m.qty + ' × ' + m.title; }).join(', ') +
      (lines[0].fromName ? ' from ' + lines[0].fromName : '') + (lines[0].toName ? ' to ' + lines[0].toName : ''));
  },

  /* --- sales --- */
  sell: function (r) {
    var places = placeMap_(), books = bookMap_(), place = places[r.place];
    if (!place) throw new Error('Please choose where the sale happened.');
    var old = r.id ? rows_('Sales').filter(function (s) { return s.id === r.id && s.deleted !== 'yes'; }) : [];
    if (r.id && !old.length) throw new Error('That sale is gone.');
    if (place.closed && !r.id) throw new Error(place.name + ' is closed. Reopen it to record sales.');
    var lines = (r.lines || []).map(function (l) {
      return { book: String(l.book), qty: Math.round(num_(l.qty)), price: num_(l.price) };
    }).filter(function (l) { return l.book === 'DONATION' ? l.price > 0 : l.qty > 0; });
    if (!lines.length) throw new Error('Please choose at least one book (or an amount).');
    var pay = clip_(r.pay, 40);
    if (!pay) throw new Error('Please choose how it was paid.');
    var status = r.status === 'pending' ? 'pending' : 'paid';
    if (status === 'pending' && !clip_(r.buyer, 80)) throw new Error('For a payment still to come, please write who owes it.');
    var have = stockAt_(place.id, r.id || null);
    var need = {};
    lines.forEach(function (l) {
      if (l.book === 'DONATION') return;
      if (!books[l.book]) throw new Error('Unknown book.');
      if (l.price < 0) throw new Error('The price can’t be below zero.');
      need[l.book] = (need[l.book] || 0) + l.qty;
    });
    Object.keys(need).forEach(function (b) {
      if ((have[b] || 0) < need[b]) throw new Error('Only ' + (have[b] || 0) + ' of ' + books[b].title + ' in stock at ' + place.name + '. Add stock or transfer some here first.');
    });
    var id = r.id || nextId_('Sales', 'S', true);
    var when = old.length ? old[0].when : now_();
    var paidOn = status === 'paid' ? (old.length && old[0].paidOn ? old[0].paidOn : now_()) : '';
    // An edit rewrites the sale's rows in place (bottom up so row numbers stay right).
    old.slice().reverse().forEach(function (s) { del_('Sales', s._row); });
    var total = 0;
    lines.forEach(function (l) {
      var isDon = l.book === 'DONATION', amt = isDon ? l.price : l.qty * l.price;
      total += amt;
      add_('Sales', { id: id, when: when, place: place.id, placeName: place.name, book: l.book, title: isDon ? 'Donation' : books[l.book].title,
        qty: isDon ? 0 : l.qty, price: l.price, amount: amt, pay: pay, status: status, buyer: clip_(r.buyer, 80), note: clip_(r.note, 200),
        by: old.length ? old[0].by : r.me.name, paidOn: paidOn, deleted: '' });
    });
    var what = lines.map(function (l) { return l.book === 'DONATION' ? 'a donation' : l.qty + ' × ' + books[l.book].title; }).join(', ');
    logIt_(r.me.name, (old.length ? 'Edited a sale at ' : 'Sold at ') + place.name + ': ' + what + ' for ₹' + total + ' (' + pay + (status === 'pending' ? ', still to be paid by ' + r.buyer : '') + ')');
    return { id: id };
  },
  deleteSale: function (r) {
    var lines = rows_('Sales').filter(function (s) { return s.id === r.id && s.deleted !== 'yes'; });
    if (!lines.length) throw new Error('That sale is gone.');
    lines.forEach(function (s) { s.deleted = 'yes'; put_('Sales', s); });
    logIt_(r.me.name, 'Deleted a sale at ' + lines[0].placeName + ': ' + lines.map(function (s) { return s.book === 'DONATION' ? 'a donation' : s.qty + ' × ' + s.title; }).join(', ') +
      ' (₹' + lines.reduce(function (t, s) { return t + num_(s.amount); }, 0) + ')');
  },
  markPaid: function (r) {
    var lines = rows_('Sales').filter(function (s) { return s.id === r.id && s.deleted !== 'yes'; });
    if (!lines.length) throw new Error('That sale is gone.');
    var pay = clip_(r.pay, 40) || lines[0].pay;
    lines.forEach(function (s) { s.status = 'paid'; s.pay = pay; s.paidOn = now_(); put_('Sales', s); });
    logIt_(r.me.name, 'Marked as paid: ₹' + lines.reduce(function (t, s) { return t + num_(s.amount); }, 0) + ' from ' + (lines[0].buyer || 'a buyer') + ' at ' + lines[0].placeName + ' (' + pay + ')');
  },

  /* --- expenses --- */
  saveExpense: function (r) {
    var x = r.expense || {}, places = placeMap_();
    var amount = num_(x.amount);
    if (!(amount > 0)) throw new Error('Please type the amount.');
    var desc = clip_(x.desc, 200);
    if (!desc) throw new Error('Please say what the expense was for.');
    var date = cleanDate_(x.date);
    if (!date) throw new Error('Please give the date.');
    var place = x.place ? places[x.place] : null;
    if (x.place && !place) throw new Error('That place is gone.');
    var row = x.id ? find_('Expenses', x.id) : null;
    var rec = row || { id: nextId_('Expenses', 'X'), by: r.me.name, when: now_(), deleted: '' };
    rec.date = date; rec.place = place ? place.id : ''; rec.placeName = place ? place.name : 'General';
    rec.cat = clip_(x.cat, 40) || 'Other'; rec.desc = desc; rec.amount = amount; rec.paidBy = clip_(x.paidBy, 80); rec.note = clip_(x.note, 300);
    if (row) put_('Expenses', rec); else add_('Expenses', rec);
    logIt_(r.me.name, (row ? 'Edited an expense: ' : 'Added an expense: ') + desc + ', ₹' + amount + ' (' + rec.placeName + ')');
    return { id: rec.id };
  },
  deleteExpense: function (r) {
    var row = find_('Expenses', r.id);
    if (!row || row.deleted === 'yes') throw new Error('That expense is gone.');
    row.deleted = 'yes'; put_('Expenses', row);
    logIt_(r.me.name, 'Deleted an expense: ' + row.desc + ', ₹' + row.amount + ' (' + row.placeName + ')');
  }
};

/* ---------------- what the app sees ---------------- */

function state_(me) {
  var live = function (x) { return x.deleted !== 'yes'; };
  var strip = function (list, keys) { return list.map(function (x) { var o = {}; keys.forEach(function (k) { o[k] = x[k]; }); return o; }); };
  return {
    ver: ver_(),
    me: { name: me.name, login: me.login },
    settings: settings_(),
    people: people_().map(function (p) { return { name: p.name, login: p.login }; }),
    books: strip(rows_('Books'), ['id', 'title', 'lang', 'cat', 'price', 'active']),
    regions: strip(rows_('Regions'), ['id', 'name', 'closed']),
    events: strip(rows_('Events'), ['id', 'region', 'name', 'start', 'end', 'closed']),
    moves: strip(rows_('Stock Moves').filter(live), ['id', 'when', 'book', 'from', 'to', 'qty', 'kind', 'note', 'by']),
    sales: strip(rows_('Sales').filter(live), ['id', 'when', 'place', 'book', 'qty', 'price', 'amount', 'pay', 'status', 'buyer', 'note', 'by', 'paidOn']),
    expenses: strip(rows_('Expenses').filter(live), ['id', 'date', 'place', 'cat', 'desc', 'amount', 'paidBy', 'note', 'by', 'when'])
  };
}

function stockAt_(place, skipSale) {
  var have = {};
  rows_('Stock Moves').forEach(function (m) {
    if (m.deleted === 'yes') return;
    if (m.to === place) have[m.book] = (have[m.book] || 0) + num_(m.qty);
    if (m.from === place) have[m.book] = (have[m.book] || 0) - num_(m.qty);
  });
  rows_('Sales').forEach(function (s) {
    if (s.deleted === 'yes' || s.place !== place || s.book === 'DONATION' || (skipSale && s.id === skipSale)) return;
    have[s.book] = (have[s.book] || 0) - num_(s.qty);
  });
  return have;
}

function placeMap_() {
  var m = {};
  rows_('Regions').forEach(function (r) { m[r.id] = { id: r.id, name: r.name, closed: r.closed === 'yes' }; });
  rows_('Events').forEach(function (e) { m[e.id] = { id: e.id, name: e.name, closed: e.closed === 'yes' }; });
  return m;
}
function bookMap_() { var m = {}; rows_('Books').forEach(function (b) { m[b.id] = b; }); return m; }

/* ---------------- people and sessions ---------------- */

function people_() { return rows_('People').filter(function (p) { return p.active !== 'no' && p.login; }); }
function person_(login) { return people_().filter(function (p) { return p.login === login; })[0]; }

function newPerson_(name, login, password) {
  name = clip_(name, 60); login = norm_(login);
  if (!name) throw new Error('Please write the person’s name.');
  if (!login) throw new Error('Please choose a login (for example their first name or email).');
  if (String(password || '').length < 4) throw new Error('Please use at least 4 characters for the password.');
  if (person_(login)) throw new Error('The login "' + login + '" is already taken.');
  var gone = rows_('People').filter(function (p) { return p.login === login; })[0];
  if (gone) { gone.name = name; gone.pass = hashPass_(password); gone.active = 'yes'; put_('People', gone); return gone; }
  var p = { name: name, login: login, pass: hashPass_(password), added: now_(), active: 'yes' };
  add_('People', p);
  return p;
}

function newSession_(login) {
  var tok = Utilities.getUuid().replace(/-/g, '') + Utilities.getUuid().replace(/-/g, '');
  var props = PropertiesService.getScriptProperties();
  props.setProperty('S:' + tok, JSON.stringify({ login: login, exp: Date.now() + SESSION_DAYS * 864e5 }));
  // Tidy away long-expired sign-ins now and then.
  if (Math.random() < 0.1) {
    var all = props.getProperties(), t = Date.now();
    Object.keys(all).forEach(function (k) {
      if (k.indexOf('S:') !== 0) return;
      try { if (JSON.parse(all[k]).exp < t) props.deleteProperty(k); } catch (e) { props.deleteProperty(k); }
    });
  }
  return tok;
}

function who_(tok) {
  if (!tok) return null;
  var raw = PropertiesService.getScriptProperties().getProperty('S:' + tok);
  if (!raw) return null;
  var s; try { s = JSON.parse(raw); } catch (e) { return null; }
  if (s.exp < Date.now()) return null;
  return person_(s.login) || null;
}

function hashPass_(pw) {
  var salt = Utilities.getUuid().replace(/-/g, '').slice(0, 16);
  return salt + '$' + digest_(salt + String(pw));
}
function checkPass_(pw, stored) {
  stored = String(stored || '');
  var i = stored.indexOf('$');
  if (i < 0) return false;
  return digest_(stored.slice(0, i) + String(pw)) === stored.slice(i + 1);
}
function digest_(s) {
  var bytes = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, s, Utilities.Charset.UTF_8);
  return bytes.map(function (b) { return ('0' + (b & 255).toString(16)).slice(-2); }).join('');
}

/* ---------------- the Sheet ---------------- */

var CACHE_ = {};
function ss_() { return SpreadsheetApp.getActiveSpreadsheet(); }
function ensure_() {
  if (CACHE_.ensured) return;
  var ss = ss_();
  if (!ss.getSheetByName('Settings') || !ss.getSheetByName('Sales') || !ss.getSheetByName('People')) setup();
  CACHE_.ensured = true;
}
function tab_(name) {
  var ss = ss_(), s = ss.getSheetByName(name);
  if (!s) {
    s = ss.insertSheet(name);
    var heads = TABS[name].map(function (c) { return c[1]; });
    s.getRange(1, 1, 1, heads.length).setValues([heads]).setFontWeight('bold');
    s.setFrozenRows(1);
  }
  return s;
}
function rows_(name) {
  if (CACHE_[name]) return CACHE_[name];
  var cols = TABS[name], s = tab_(name), last = s.getLastRow(), out = [];
  if (last >= 2) {
    var vals = s.getRange(2, 1, last - 1, cols.length).getValues();
    for (var i = 0; i < vals.length; i++) {
      var r = vals[i], o = { _row: i + 2 }, blank = true;
      for (var c = 0; c < cols.length; c++) {
        var v = r[c];
        if (Object.prototype.toString.call(v) === '[object Date]') v = Utilities.formatDate(v, TIME_ZONE, cols[c][0] === 'start' || cols[c][0] === 'end' || cols[c][0] === 'date' ? 'yyyy-MM-dd' : 'yyyy-MM-dd HH:mm');
        if (v !== '' && v !== null) blank = false;
        o[cols[c][0]] = typeof v === 'number' ? v : String(v === null || v === undefined ? '' : v);
      }
      if (!blank) out.push(o);
    }
  }
  CACHE_[name] = out;
  return out;
}
function add_(name, obj) {
  tab_(name).appendRow(TABS[name].map(function (c) { return cell_(obj[c[0]]); }));
  delete CACHE_[name];
}
function put_(name, obj) {
  tab_(name).getRange(obj._row, 1, 1, TABS[name].length).setValues([TABS[name].map(function (c) { return cell_(obj[c[0]]); })]);
  delete CACHE_[name];
}
function del_(name, row) { tab_(name).deleteRow(row); delete CACHE_[name]; }
function find_(name, id) { return rows_(name).filter(function (x) { return x.id === String(id || ''); })[0] || null; }
function settings_() {
  var o = {};
  rows_('Settings').forEach(function (r) { o[r.key] = String(r.value); });
  Object.keys(DEFAULT_SETTINGS).forEach(function (k) { if (o[k] === undefined) o[k] = DEFAULT_SETTINGS[k]; });
  return o;
}
function nextId_(name, prefix, grouped) {
  var max = 0;
  rows_(name).forEach(function (x) {
    var n = parseInt(String(x.id).split('-')[0].slice(prefix.length), 10);
    if (n > max) max = n;
  });
  return prefix + (max + 1);
}
function logIt_(by, what) { add_('Activity Log', { when: now_(), by: by, what: what }); }
function ver_() { return Number(PropertiesService.getScriptProperties().getProperty('ver') || 0); }
function bump_() { PropertiesService.getScriptProperties().setProperty('ver', String(ver_() + 1)); }

/* ---------------- small helpers ---------------- */

function now_() { return Utilities.formatDate(new Date(), TIME_ZONE, 'yyyy-MM-dd HH:mm'); }
function num_(v) { var n = Number(String(v === undefined || v === null ? '' : v).replace(/[,₹\s]/g, '')); return isFinite(n) ? Math.round(n * 100) / 100 : 0; }
function norm_(s) { return String(s || '').trim().toLowerCase(); }
function clip_(s, n) { return String(s === undefined || s === null ? '' : s).replace(/\s+/g, ' ').trim().slice(0, n); }
function cleanDate_(s) { s = String(s || '').trim(); return /^\d{4}-\d{2}-\d{2}$/.test(s) ? s : ''; }
/* Text that starts like a formula is kept as plain text in the Sheet. */
function cell_(v) {
  if (v === undefined || v === null) return '';
  if (typeof v === 'string' && /^[=+@]/.test(v)) return "'" + v;
  return v;
}
