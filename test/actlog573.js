/* node test/actlog573.js
   b573 (Gita, 24 Dec 2026): "I need for the activity log to be much more intelligible. Same thing one line summary - XX
   books in transit from Publisher to Mumbai marked arrived - then you can click dropdown for more information."
   actView words an entry; actFacts_ (Code.gs) supplies what the sentence never said. The record is never rewritten. */
const fs = require('fs'), path = require('path');
const src = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
const a = src.indexOf('const actPlace ='), b = src.indexOf('/* What a search looks through');
const actView = new Function('const LOCALE = "en-GB";' + src.slice(a, b) + ';return actView;')();
const V = (text, facts, parts) => actView({ text, facts, parts });
const t = [], ok = (n, v) => t.push([n, !!v]);
const says = (n, v, line, more) => { const good = v.line === line && (!more || more.every(([k, x]) => v.more.some(m => m[0] === k && m[1] === x)));
  if (!good) console.log('   got:', JSON.stringify(v)); ok(n, good); };

says('her own example', V('Books arrived: 50 Books Transferred from In transit with courier 123 from Publisher - Harper Collins to Mumbai (Warehouse) — “Full delivery”', { from: 'Publisher - Harper Collins' }),
  '50 books in transit from Publisher to Mumbai marked arrived', [['From', 'Publisher - Harper Collins'], ['To', 'Mumbai (Warehouse)'], ['Tracking', '123'], ['Note', 'Full delivery']]);
says('arrived, where it came from unknown', V('Books arrived: 1 Book Transferred from In transit with Manjari to Madurai (Warehouse)'), '1 book in transit to Madurai marked arrived', [['Carried by', 'Manjari']]);
const sent = V("Put 11 books in transit (Sri Radha (English) ×10, Seasons (English) ×1) from Global Level → Madurai (Warehouse, India - 2026/27 (Non-Kartika)), with N.R.");
says('sent', sent, '11 books put in transit from Global Level to Madurai', [['To', 'Madurai (Warehouse, India - 2026/27 (Non-Kartika))'], ['Carried by', 'N.R.']]);
ok('…its titles are in the drop-down', sent.titles.join('|') === 'Sri Radha (English) ×10|Seasons (English) ×1');
says('transferred', V("66 Books Transferred from Danvir (storing books) and Gopi (storing books) to Delhi (Warehouse, Book Tour '27)"), '66 books transferred from Danvir and Gopi to Delhi');
says('two places of one name keep their full names', V('397 Books Transferred from Vrindavana to Vrindavana (Warehouse)'), '397 books transferred from Vrindavana to Vrindavana (Warehouse)');
says('added and subtracted', V('5 Books Added to Italy (Warehouse); 3 Books Subtracted from Rome'), '5 books added to Italy; 3 books subtracted from Rome');
says('a sale edited', V('Edited a sale: 2 books for Rasika at Madurai (Warehouse) — payment 2500 INR Cash + 2500 INR Cash → Gift + Gift'), 'Edited a sale: 2 books for Rasika at Madurai',
  [['Payment before', '2 × 2500 INR Cash'], ['Payment now', '2 × Gift']]);
says('an expense', V("Expense added: Shipping: 1 book from Delhi Warehouse to India (Year-Round '26), 500 INR at India"), 'Expense added: Shipping, 500 INR at India', [['For', "Shipping: 1 book from Delhi Warehouse to India (Year-Round '26)"]]);
says('cash, its places known', V('Moved 200 EUR cash from undefined → undefined', { from: 'Rome', to: 'Global bank' }), 'Moved 200 EUR cash from Rome to Global bank');
ok('cash, not known: never the word undefined', !/undefined/.test(JSON.stringify(V('Moved 200 EUR cash from undefined → undefined'))));
says('undone', V('Undid: 2 Books Transferred from A to B (Warehouse). Also taken back: 1 × X taken off at B. Its shipping cost was deleted too'), 'Undid: 2 books transferred from A to B', [['Also taken back', '1 × X taken off at B'], ['Also', 'Its shipping cost was deleted too']]);
says('wording hidden', V('Changed wording: “New items” → “\u0000hide”'), 'Hid the wording “New items”');
says('unknown sentences stay as written', V('Rearranged the left-hand menu'), 'Rearranged the left-hand menu');
const long = 'Something new ' + 'and long '.repeat(30);
ok('a long one is cut, the whole of it below', V(long).line.length <= 101 && V(long).more[0][1] === long);

const m = require('./mini.js'); m.init();
const c = p => { const r = m.call(Object.assign({ season: SA }, p)); if (!r.ok) throw new Error(p.action + ': ' + r.error); return r; };
const st = m.call({ action: 'getState' }).state, SA = st.activeSeason, B = st.books.filter(x => !x.partnerId)[0].id;
c({ action: 'createRegion', regionId: 'rg_it', whLoc: 'wh_it', name: 'Italy', currencies: 'EUR,USD' });
c({ action: 'createRegion', regionId: 'rg_fr', whLoc: 'wh_fr', name: 'France', currencies: 'EUR' });
c({ action: 'createEvent', eventId: 'ev_r', name: 'Rome', regionId: 'rg_it' });
c({ action: 'adjustStockBulk', location: 'wh_it', items: [{ bookId: B, delta: 20 }], override: true });
const sh = c({ action: 'sendShipment', fromRegion: 'rg_it', toRegion: 'rg_fr', mode: 'devotee', carrier: 'Manjari', fromLoc: 'wh_it', items: [{ bookId: B, qty: 6 }] }).result;
c({ action: 'receiveShipment', shipId: sh, items: [{ bookId: B, qty: 6 }] });
c({ action: 'renameEvent', eventId: 'ev_r', name: 'Roma' });
c({ action: 'sell', location: 'wh_it', bookId: B, legs: [{ type: 'Cash', cur: 'EUR', amt: 50 }], override: true });
c({ action: 'cashMove', cashId: 'CMy', fromAcct: 'wh_it', toAcct: 'BANK', cur: 'EUR', amt: 20 });
c({ action: 'deleteEvent', eventId: 'ev_r' });
const log = c({ action: 'activity' }).result, find = x => log.find(e => e.action === x) || {};
const lines = log.map(e => actView(e).line); console.log('   ' + lines.join('\n   '));
ok('server: a batch that arrived says where it came from', lines.includes('6 books in transit from Italy to France marked arrived'));
ok('server: …and which titles', (find('receiveShipment').facts || {}).titles.length === 1);
ok('server: a renamed event gives both names', lines.includes('Renamed the event “Rome” to “Roma”'));
ok('server: a deleted event is named', lines.includes('Deleted the event “Roma”'));
ok('server: cash says from where to where', lines.some(x => /^Moved 20 EUR cash from Italy to Rasika/.test(x)));
ok('the record itself is as it was written', /^Books arrived: 6 Books Transferred/.test(find('receiveShipment').text));
t.forEach(([n, v]) => console.log(v ? 'PASS' : 'FAIL', n));
