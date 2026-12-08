/* b375 (Gita, 8 Dec): a gifted Multiple Book Sale did not come up when the
   Sales Log was filtered by the "Gift" payment, and the Gift count looked
   bigger than the log. groupBundles dropped the zero-amount Gift legs. */
const fs = require('fs'), path = require('path'), vm = require('vm');
const src = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
function fn(name) {
  const i = src.indexOf('\nfunction ' + name + '(');
  if (i < 0) throw new Error('missing ' + name);
  let j = src.indexOf('{', i), d = 0;
  for (; j < src.length; j++) { if (src[j] === '{') d++; else if (src[j] === '}' && --d === 0) break; }
  return src.slice(i, j + 1);
}
const names = ['legs', 'isGift', 'legFields', 'groupBundles', 'pendingFlag', 'dueAmt', 'saleStatusTags', 'salePayTypes', 'passesLogFilter', 'saleBookIds'];
const ctx = { changeOwed: () => 0, catOf: () => 'big' };
vm.createContext(ctx);
vm.runInContext(names.map(fn).join('\n') + '\nvar LOG_FILTERS = { book:new Set(), status:new Set(), pay:new Set() };', ctx);
const g = (id, extra) => Object.assign({ saleId: id, type: 'SALE', bookId: 'sr_en', p1type: 'Gift', p1cur: 'INR', p1amt: 0, paid: true, delivered: true }, extra);
const sales = [
  g('S1'),
  g('B1_0', { bundle: 'B1' }), g('B1_1', { bundle: 'B1', bookId: 'adv_en' }),
  g('B2_0', { bundle: 'B2', p1type: 'Cash', p1amt: 2500 }), g('B2_1', { bundle: 'B2', bookId: 'adv_en' }),
  g('B3_0', { bundle: 'B3', p1type: 'Cash', p1amt: 2500 }), g('B3_1', { bundle: 'B3', p1type: 'Cash', p1amt: 400 })
];
const rows = ctx.groupBundles(sales);
const rep = id => rows.find(r => r.bundle === id);
const show = (facet, v) => { ['book', 'status', 'pay'].forEach(k => ctx.LOG_FILTERS[k].clear()); ctx.LOG_FILTERS[facet].add(v);
  return rows.filter(ctx.passesLogFilter).map(r => r.bundle || r.saleId).sort().join(','); };
const t = [];
t.push(['a gifted multiple-book sale is a gift', ctx.isGift(rep('B1'))]);
t.push(['Payment filter "Gift" shows the single gift, the gifted bundle and the part-gift bundle', show('pay', 'Gift') === 'B1,B2,S1']);
t.push(['Status filter "Gift" shows the single gift and the gifted bundle', show('status', 'gift') === 'B1,S1']);
t.push(['a paid bundle still sums its money (2900 Cash) and is not a gift', rep('B3').p1amt === 2900 && !rep('B3').p2type && !ctx.isGift(rep('B3'))]);
t.push(['a part-gift bundle keeps its 2500 Cash', ctx.legs(rep('B2')).some(l => l.type === 'Cash' && l.amt === 2500)]);
let f = 0; t.forEach(([n, ok]) => { console.log((ok ? '  ok  ' : '  FAIL ') + n); if (!ok) f++; });
console.log(f ? 'giftbundle375: ' + f + ' of ' + t.length + ' failed' : 'giftbundle375: all ' + t.length + ' passed');
process.exit(f ? 1 : 0);
