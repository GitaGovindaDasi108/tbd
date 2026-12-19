/* b474 (Gita, 19 Dec): single boxes of Govardhana (Hindi) and Govardhana (English) hold 10; other Big Books 12. */
const { T } = require(__dirname + '/clientsim.js');
T.setUp({ seasonName: 'Tour', activeSeason: 'sA', role: 'admin', payTypes: ['Cash'], currencies: ['INR'], rates: { perUsd: { INR: 85, USD: 1 } },
  books: [{ id: 'go_en', name: 'Govardhana (English)', cat: 'big' }, { id: 'bk_h', name: 'Govardhana (Hindi)', cat: 'big' },
          { id: 'go_ru', name: 'Govardhana (Russian)', cat: 'big' }, { id: 'sr', name: 'Sri Radha (English)', cat: 'big' }],
  seasons: [{ seasonId: 'sA', name: 'Tour', closedAt: '' }], regions: [{ regionId: 'r', name: 'R', whLoc: 'w', currencies: ['INR'], books: [], counts: {}, closedAt: '', bookOrder: [] }],
  events: [], holders: [], partners: [], payouts: [], prices: {}, cash: [], costs: [], stockMoves: [], org: [], outstanding: {}, qr: [], keys: {}, allRegions: [], sales: [], shipments: [], inventory: [] });
const per = b => T.boxPer({ cat: 'single', kind: 'big', b, n: '1', ns: false, per: '' });
const t = [
  ['Govardhana (English) single box = 10', per('go_en') === 10],
  ['Govardhana (Hindi) single box = 10', per('bk_h') === 10],
  ['Govardhana (Russian) stays 12', per('go_ru') === 12],
  ['Sri Radha stays 12', per('sr') === 12],
  ['a non-standard box keeps what was typed', T.boxPer({ cat: 'single', kind: 'big', b: 'go_en', ns: true, per: '7' }) === 7],
];
const sug = T.boxSuggest({ go_en: 25, sr: 25 });
const full = id => (sug.find(r => r.cat === 'single' && r.b === id) || {}).n;
t.push(['suggested scheme: 25 Govardhana (English) = 2 full boxes of 10', full('go_en') === '2']);
t.push(['suggested scheme: 25 Sri Radha = 2 full boxes of 12', full('sr') === '2']);
const tot = T.boxTotals(sug);
t.push(['suggested scheme still carries every book (' + JSON.stringify(tot) + ')', tot.go_en === 25 && tot.sr === 25]);
t.forEach(([n, ok]) => console.log((ok ? 'PASS' : 'FAIL'), n));
process.exit(t.every(x => x[1]) ? 0 : 1);
