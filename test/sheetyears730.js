/* node test/sheetyears730.js
   b730 (Gita, 31 Dec 2026: "At the start of the new year, we get new spreadsheets for 2027 - they are named/labaled as such and 2026
   are named/labeled as such"; her answer: new 2027 files with only 2027, and "2026 spreadsheets may change if we reconcile accounts
   after the Jan 1 date"): Global Level and Year-Round have a file per year, each kept up to date; a season's file stays one file. */
const m = require(__dirname + '/mini.js');
m.init();
const t = [], ck = (n, ok, why) => t.push([n + (ok ? '' : ' ' + JSON.stringify(why)), !!ok]);
let st = m.call({ action: 'getState' }).state;
const SA = st.activeSeason, W = st.regions[0].whLoc, B = st.books[0].id;
const atHQ = p => m.call(Object.assign({ season: 'HQ' }, p));
const quiet = () => m.run("propDel_('lastWriteAt'); tempDel_('tbs_rendering')");
const files = re => Object.values(SpreadsheetApp._files).filter(f => re.test(f.getName())).map(f => f.getName()).sort();
const file = n => Object.values(SpreadsheetApp._files).find(f => f.getName() === n);
m.call({ action: 'setSeason', seasonId: 'HQ' });
atHQ({ action: 'adjustStockBulk', location: 'wh_hq', items: [{ bookId: B, delta: 20 }], override: true, note: 'printer' });
atHQ({ action: 'sell', saleId: 'H26', location: 'wh_hq', bookId: B, legs: [{ type: 'Card', cur: 'USD', amt: 25 }] });
atHQ({ action: 'sell', saleId: 'H27', location: 'wh_hq', bookId: B, legs: [{ type: 'Card', cur: 'USD', amt: 7 }] });
m.run("dbUpdate_('_sales', { saleId: 'H27' }, { ts: new Date('2027-01-01T03:00:00Z') }); sheetMemoClear_()");   // 1 January, 8:30 AM in India
m.clear();
// Before the year turns: one file, already called 2026, holding everything.
quiet(); m.sync(true);
ck('31 December: one Global Level file, named 2026', JSON.stringify(files(/Global Level/)) === JSON.stringify(['0 — Global Level 2026 — Book Sales']), files(/Global Level/));
// The year turns.
m.run("sheetYrList_ = function () { return [2026, 2027]; }");
quiet(); m.sync(true);
ck('1 January: a 2027 file beside the 2026 one', JSON.stringify(files(/Global Level/)) === JSON.stringify(['0 — Global Level 2026 — Book Sales', '0 — Global Level 2027 — Book Sales']), files(/Global Level/));
const coll = n => { const g = file(n).getSheetByName('All Seasons').grid, i = g.findIndex(r => r[0] === 'COLLECTIONS BY SEASON'), r = g.slice(i).find(r => r[0] === 'Collected (USD)'); return r && r[3]; };
ck('2027 file: only the sale of 1 January ($7)', coll('0 — Global Level 2027 — Book Sales') === 7, coll('0 — Global Level 2027 — Book Sales'));
ck('2026 file: only the 2026 sale ($25)', coll('0 — Global Level 2026 — Book Sales') === 25, coll('0 — Global Level 2026 — Book Sales'));
const head = n => file(n).getSheetByName('All Seasons').grid[1][0];
ck('each says its year at the top', /Global Level 2027/.test(head('0 — Global Level 2027 — Book Sales')) && /Global Level 2026/.test(head('0 — Global Level 2026 — Book Sales')), [head('0 — Global Level 2027 — Book Sales')]);
// A 2026 record changed after 1 January still reaches the 2026 file.
atHQ({ action: 'sell', saleId: 'H26b', location: 'wh_hq', bookId: B, legs: [{ type: 'Card', cur: 'USD', amt: 5 }] });   // dated 31 December
m.clear(); quiet(); m.sync(true);
ck('a 2026 change after 1 January shows in the 2026 file ($30)', coll('0 — Global Level 2026 — Book Sales') === 30, coll('0 — Global Level 2026 — Book Sales'));
ck('…and not in 2027 ($7)', coll('0 — Global Level 2027 — Book Sales') === 7, coll('0 — Global Level 2027 — Book Sales'));
const eu = m.run("setSeasonContext_('" + SA + "'); var n_ = regionSpreadsheet_('rg_poland').getName(); setSeasonContext_(''); n_");
ck('a season (Europe Tour) keeps one file, no year added', eu === 'Poland — Europe Tour — Book Sales', eu);
m.run("dbUpdate_('_seasons', { seasonId: '" + SA + "' }, { name: 'Year-Round' }); sheetMemoClear_(); fileMemoClear_()");
const yr = m.run("setSeasonContext_('" + SA + "'); var n_ = eachSheetYear_('" + SA + "', function () { return regionSpreadsheet_('rg_poland').getName(); }); setSeasonContext_(''); n_");
ck('a Year-Round region gets its 2027 file too', yr === 'Poland — Year-Round 2027 — Book Sales', yr);
if (0 && process.env.DUMP) { const g = file("0 — Global Level 2027 — Book Sales").getSheetByName("All Seasons").grid; console.log(JSON.stringify(g.slice(0, 30))); console.log(Object.values(SpreadsheetApp._files).map(f => f.getName())); }
t.forEach(([n, ok]) => console.log((ok ? 'PASS ' : 'FAIL ') + n));
const bad = t.filter(x => !x[1]).length; console.log(bad ? bad + ' FAILED' : 'sheetyears730: all ' + t.length + ' passed'); process.exit(bad ? 1 : 0);
