/* b412 (Gita, 13 Dec): titles can be renamed (and moved to a section) in the app,
   the standard ones too, kept in one _meta row; ↶ takes it back. */
const m = require(__dirname + '/mini.js');
m.init();
const t = [];
const st0 = m.call({ action: 'getState' }).state, SA = st0.activeSeason;
const A = p => m.call(Object.assign({ season: SA, by: 'Gita' }, p));
const nameOf = id => (m.call({ action: 'getState', season: SA }).state.books.find(b => b.id === id) || {}).name;
const catOf = id => (m.call({ action: 'getState', season: SA }).state.books.find(b => b.id === id) || {}).cat;
let r = A({ action: 'renameBook', bookId: 'sr_ru', name: 'Sri Radha (Russian, 2nd ed.)' });
t.push(['a standard title can be renamed (' + (r.ok ? '' : r.error) + ')', r.ok && nameOf('sr_ru') === 'Sri Radha (Russian, 2nd ed.)']);
t.push(['other titles keep their names', nameOf('sr_en') === 'Sri Radha (English)']);
const rows = () => m.ev("objectsOf_('_meta').filter(function(x){return x.key==='bookEdits'}).length");
t.push(['kept in one _meta row', rows() === 1]);
A({ action: 'renameBook', bookId: 'we_ru', name: 'Western (Russian)', cat: 'other' }); m.clear();
t.push(['a standard title can move section, name kept', catOf('we_ru') === 'other' && nameOf('we_ru') === 'Western (Russian)' && rows() === 1]);
r = A({ action: 'undoLast' }); m.clear();
t.push(['↶ takes the section move back (' + (r.ok ? '' : r.error) + ')', catOf('we_ru') === 'big' && nameOf('sr_ru') === 'Sri Radha (Russian, 2nd ed.)']);
A({ action: 'renameBook', bookId: 'sr_ru', name: 'Sri Radha (Russian)' }); m.clear();
t.push(['renaming back to the standard name clears the edit', nameOf('sr_ru') === 'Sri Radha (Russian)' && JSON.stringify(m.ev("bookEdits_()")) === '{}']);
r = A({ action: 'renameBook', bookId: 'nope', name: 'X' });
t.push(['an unknown title is refused', !r.ok]);
r = A({ action: 'renameBook', bookId: 'sr_en', name: '  ' });
t.push(['an empty name is refused', !r.ok]);
let bad = 0; t.forEach(([n, ok]) => { if (!ok) bad++; console.log((ok ? '  ok  ' : '  FAIL ') + n); });
console.log('booktitles412: ' + (bad ? bad + ' failed' : 'all ' + t.length + ' passed')); process.exit(bad ? 1 : 0);
