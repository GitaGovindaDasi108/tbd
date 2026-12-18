/* b399 (Gita, 13 Dec): old records say the new words. Once, when Global Level
   is opened, "Earthly HQ" in past records becomes "Global Level", and its
   warehouse "Delhi Warehouse". */
const m = require(__dirname + '/mini.js');
m.init();
const t = [];
const SA = m.call({ action: 'getState' }).state.activeSeason;
const S = p => m.call(Object.assign({ season: SA }, p));
m.call({ action: 'setSeason', seasonId: 'HQ' });   // Global Level made first, as on live
S({ action: 'createRegion', regionId: 'rg_tmp', whLoc: 'wh_tmp', name: 'Temp', currencies: 'USD' });   // makes the Activity Log
const add = (id, text) => { m.ev(`dbInsert_('_activity', { id: '${id}', ts: new Date(), season: '${SA}', who: 'Test', action: 'x', text: ${JSON.stringify(text)}, locs: '', regions: '', moves: '', undo: '', undoneAt: '', undoneBy: '' })`); m.clear(); };
add('Aold1', '365 Books Transferred from Earthly HQ (Warehouse) to Mayapur (Warehouse, Kartika - 2026)');
add('Aold2', 'Expense added: Printing, 903054 INR at Earthly HQ');
add('Aold3', 'Changed the settings of Global HQ (Delhi) (name, currencies, titles or prices)');
add('Aold4', 'Changed wording: “(Earthly HQ\'s own warehouse, sales and money)” → “x”');
m.call({ action: 'setSeason', seasonId: 'HQ' });
const textOf = id => { const a = m.call({ action: 'activity' }).result; return ((a.rows || a || []).find(x => x.id === id) || {}).text; };
t.push(['"Earthly HQ (Warehouse)" becomes Delhi Warehouse (' + textOf('Aold1') + ')', textOf('Aold1') === '365 Books Transferred from Delhi Warehouse (Global) to Mayapur (Warehouse, Kartika - 2026)']);
t.push(['"at Earthly HQ" becomes "at Global Level"', textOf('Aold2') === 'Expense added: Printing, 903054 INR at Global Level']);
t.push(['"Global HQ (Delhi)" becomes Global Level', textOf('Aold3') === 'Changed the settings of Global Level (name, currencies, titles or prices)']);
t.push(['a "Changed wording" line keeps the text it quoted', /Earthly HQ's own warehouse/.test(textOf('Aold4') || '')]);
// Only once: a later "Earthly HQ" (typed on purpose) is left alone.
add('Aold5', 'Earthly HQ mugs');
m.call({ action: 'setSeason', seasonId: 'HQ' });
t.push(['it runs once only', textOf('Aold5') === 'Earthly HQ mugs']);
t.push(['the expense/cost rewrite is the same rule', m.ev("hqWordsNew_('Shipping: 96 books from Earthly HQ Warehouse to Vrindavana')") === 'Shipping: 96 books from Delhi Warehouse (Global) to Vrindavana'
  && m.ev("hqWordsNew_('Earthly HQ')") === 'Global Level' && m.ev("hqWordsNew_('Hungary · Earthly HQ')") === 'Hungary · Global Level']);
let bad = 0; t.forEach(([n, ok]) => { if (!ok) bad++; console.log((ok ? '  ok  ' : '  FAIL ') + n); });
console.log('hqwords399: ' + (bad ? bad + ' failed' : 'all ' + t.length + ' passed')); process.exit(bad ? 1 : 0);
