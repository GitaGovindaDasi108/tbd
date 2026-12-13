/* b394 (Gita, 13 Dec): "Earthly HQ" is now "Global Level", and its warehouse
   "Delhi Warehouse". An HQ still under an old name is renamed once, on opening. */
const m = require(__dirname + '/mini.js');
m.init();
const t = [];
let r = m.call({ action: 'setSeason', seasonId: 'HQ' });
t.push(['a new HQ is made as Global Level', r.ok && r.state.regions[0].name === 'Global Level' && r.state.seasonName === 'Global Level']);
for (const old of ['Earthly HQ', 'Global HQ (Delhi)']) {
  r = m.call({ action: 'editRegion', season: 'HQ', regionId: 'rg_hq', name: old, currencies: 'INR,USD' });
  t.push(['(set to "' + old + '" by hand)', r.ok]);
  r = m.call({ action: 'setSeason', seasonId: 'HQ' });
  t.push(['…opening it renames "' + old + '" to Global Level', r.ok && r.state.regions[0].name === 'Global Level']);
}
r = m.call({ action: 'editRegion', season: 'HQ', regionId: 'rg_hq', name: 'My Own Name', currencies: 'INR,USD' });
m.call({ action: 'setSeason', seasonId: 'HQ' });
t.push(['a name chosen later in Edit Location is left alone', m.call({ action: 'getState', season: 'HQ' }).state.regions[0].name === 'My Own Name']);
let bad = 0; t.forEach(([n, ok]) => { if (!ok) bad++; console.log((ok ? '  ok  ' : '  FAIL ') + n); });
console.log('hqname394: ' + (bad ? bad + ' failed' : 'all ' + t.length + ' passed')); process.exit(bad ? 1 : 0);
