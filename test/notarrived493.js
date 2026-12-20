/* b493 (Gita, 20 Dec): Not Arrived Yet. Copies an Add Stock entry put straight on the shelf, but that are really
   still travelling, go back in transit to the same shelf. The Add Stock entry (and its cost split) stays as it is. */
const m = require(__dirname + '/mini.js');
m.init();
const t = [];
const st0 = m.call({ action: 'getState' }).state;
const SA = st0.activeSeason, R = st0.regions[0].regionId, WH = st0.regions[0].whLoc;
const A = p => m.call(Object.assign({ season: SA }, p));
const B1 = st0.books[0].id, B2 = st0.books[1].id;
const S = () => A({ action: 'getState' }).state;
const qty = (loc, b) => ((S().inventory || []).find(i => i.location === loc && i.bookId === b) || {}).qty || 0;
A({ action: 'adjustStockBulk', location: WH, items: [{ bookId: B1, delta: 100 }], override: true, movePrefix: 'Mearlier' });
const before1 = qty(WH, B1);
A({ action: 'adjustStockBulk', location: WH, items: [{ bookId: B1, delta: 500 }, { bookId: B2, delta: 20 }], override: true,
    movePrefix: 'Mhc500', note: 'From Publisher - Harper Collins' });
const add = (S().stockMoves || []).filter(x => String(x.id).indexOf('Mhc500_') === 0);
t.push(['the Add Stock entry is on record', add.length === 2]);
const send = (extra) => A(Object.assign({ action: 'sendShipment', local: true, mode: 'shipping', fromRegion: R, toRegion: R,
  fromLoc: WH, toLoc: WH, fromAdd: 'Mhc500', origin: 'Publisher - Harper Collins', receiver: 'Hari' }, extra));
const r1 = send({ shipId: 'sh_naaa1', items: [{ bookId: B1, qty: 50 }] });
if (!r1.ok) console.log(r1.error);
const sh = () => (S().shipments || []).find(s => s.shipId === 'sh_naaa1') || {};
t.push(['50 are marked not arrived', r1.ok && sh().status === 'IN_TRANSIT' && sh().fromAdd === 'Mhc500']);
t.push(['…they leave the shelf (450 stay)', qty(WH, B1) === before1 + 450 && qty('sh_naaa1', B1) === 50]);
t.push(['…the Add Stock entry is untouched', (S().stockMoves || []).filter(x => String(x.id).indexOf('Mhc500_') === 0).length === 2]);
const acts = JSON.stringify((A({ action: 'activity' }) || {}).result || '');
t.push(['the Activity Log says they were marked not arrived yet', /Marked 50 books as not arrived yet/.test(acts)]);
const over = send({ shipId: 'sh_naaa2', items: [{ bookId: B1, qty: 451 }] });
t.push(['more than the entry added (less what is marked) is refused', !over.ok && /at most 450/.test(over.error || '')]);
const wrongEntry = send({ shipId: 'sh_naaa3', fromAdd: 'Mnothere', items: [{ bookId: B1, qty: 1 }] });
t.push(['an entry that is not on record is refused', !wrongEntry.ok]);
const notLocal = A({ action: 'sendShipment', mode: 'shipping', fromRegion: R, toRegion: 'rg_x', fromLoc: WH, toLoc: WH, fromAdd: 'Mhc500',
  shipId: 'sh_naaa4', items: [{ bookId: B1, qty: 1 }] });
t.push(['it cannot be sent anywhere else', !notLocal.ok]);
// Marked arrived: back on the shelf.
const rc = A({ action: 'receiveShipment', shipId: 'sh_naaa1', toLoc: WH, items: [{ bookId: B1, qty: 50 }] });
t.push(['when they arrive they are back on the shelf', rc.ok && qty(WH, B1) === before1 + 500 && sh().status === 'ARRIVED']);
// Undo: a second batch, then undone from the Activity Log.
const r2 = send({ shipId: 'sh_naaa5', items: [{ bookId: B2, qty: 5 }] });
const log = (A({ action: 'activity' }) || {}).result || [];
const row = (Array.isArray(log) ? log : (log.items || [])).find(x => /Marked 5 books as not arrived yet/.test(x.text || ''));
const u = row ? A({ action: 'undoActivity', id: row.id }) : { ok: false };
if (!u.ok) console.log(u.error);
t.push(['undo puts them back on the shelf', r2.ok && u.ok && qty('sh_naaa5', B2) === 0 && !(S().shipments || []).some(s => s.shipId === 'sh_naaa5')]);
t.forEach(([n, ok]) => console.log((ok ? 'PASS' : 'FAIL'), n));
