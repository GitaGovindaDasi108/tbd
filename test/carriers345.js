/* b345 (Gita, 2026-12-03): one shipment, several carriers, one shipping bill.
   "Check boxes please." "I'd like to be able to put which books from the
   shipment they are carrying." "Someone promises to take 5, but they only take
   4. Need the capacity to be dynamic." */
const m = require(__dirname + '/mini.js');
m.init();
const t = [];
const st0 = m.call({ action: 'getState' }).state;
const SA = st0.activeSeason, R = st0.regions[0].regionId, WH = st0.regions[0].whLoc;
const A = p => m.call(Object.assign({ season: SA }, p));
const B1 = st0.books[0].id, B2 = st0.books[1].id;
const ship = () => A({ action: 'getState' }).state.shipments.find(s => s.shipId === 'sh_carry1') || {};
const acts = () => JSON.stringify((A({ action: 'activity' }) || {}).result || '');
A({ action: 'adjustStockBulk', location: WH, items: [{ bookId: B1, delta: 20 }, { bookId: B2, delta: 20 }], override: true });
A({ action: 'createRegion', regionId: 'rg_mad', whLoc: 'wh_mad', name: 'Madurai', currencies: 'INR' });
const s = A({ action: 'sendShipment', shipId: 'sh_carry1', mode: 'devotee', fromRegion: R, toRegion: 'rg_mad', toLoc: 'wh_mad', carrier: 'Several', items: [{ bookId: B1, qty: 10 }, { bookId: B2, qty: 6 }] });
t.push(['the shipment is sent', s.ok]);
const p1 = A({ action: 'setShipParts', shipId: 'sh_carry1', parts: [
  { id: 'cpA', carrier: 'Radha', phone: '+91 1', items: { [B1]: 5 } },
  { id: 'cpB', carrier: 'Madhava', items: { [B1]: 3, [B2]: 6 } }] });
if (!p1.ok) console.log(p1.error);
t.push(['carriers and the books each carries are saved', p1.ok && ship().parts.length === 2 && ship().parts[1].items[B2] === 6]);
t.push(['…and the Activity Log says who carries how many', /Said who carries the books of a shipment: Radha \(5 books\), Madhava \(9 books\)/.test(acts())]);
const over = A({ action: 'setShipParts', shipId: 'sh_carry1', parts: [{ id: 'cpA', carrier: 'Radha', items: { [B1]: 11 } }] });
t.push(['more copies than are on the way is refused', !over.ok && /still on the way/.test(over.error || '')]);
const noname = A({ action: 'setShipParts', shipId: 'sh_carry1', parts: [{ id: 'cpZ', carrier: '', items: { [B1]: 1 } }] });
t.push(['a carrier without a name is refused', !noname.ok && /name/.test(noname.error || '')]);
// Promised 5, took 4: the list changes while on the road.
const p2 = A({ action: 'setShipParts', shipId: 'sh_carry1', parts: [
  { id: 'cpA', carrier: 'Radha', phone: '+91 1', items: { [B1]: 4 } },
  { id: 'cpB', carrier: 'Madhava', items: { [B1]: 3, [B2]: 6 } }] });
t.push(['a carrier\'s list can be changed while in transit', p2.ok && ship().parts[0].items[B1] === 4]);
// Radha arrives.
const r1 = A({ action: 'receiveShipment', shipId: 'sh_carry1', toLoc: 'wh_mad', items: [{ bookId: B1, qty: 4 }], partId: 'cpA', note: 'Arrived with Radha' });
const sh1 = ship();
t.push(['ticking a carrier brings their books in and marks them arrived', r1.ok && !!sh1.parts[0].at && !sh1.parts[1].at]);
t.push(['…and the shipment stays in transit (partly delivered)', sh1.status === 'PARTIAL']);
// Radha's list is locked once arrived, even if a later save sends something else.
const p3 = A({ action: 'setShipParts', shipId: 'sh_carry1', parts: [
  { id: 'cpA', carrier: 'Radha', items: { [B1]: 9 } },
  { id: 'cpB', carrier: 'Madhava', items: { [B1]: 2, [B2]: 6 } },
  { id: 'cpC', carrier: 'Lalita', items: { [B1]: 4 } }] });
if (!p3.ok) console.log(p3.error);
t.push(['an arrived carrier keeps their list and tick; books can move to a new carrier', p3.ok && ship().parts[0].items[B1] === 4 && !!ship().parts[0].at && ship().parts.length === 3]);
A({ action: 'receiveShipment', shipId: 'sh_carry1', toLoc: 'wh_mad', items: [{ bookId: B1, qty: 2 }, { bookId: B2, qty: 6 }], partId: 'cpB' });
t.push(['still in transit while one carrier has not arrived', ship().status === 'PARTIAL']);
A({ action: 'receiveShipment', shipId: 'sh_carry1', toLoc: 'wh_mad', items: [{ bookId: B1, qty: 4 }], partId: 'cpC' });
t.push(['when the last carrier arrives, the shipment has arrived', ship().status === 'ARRIVED' && ship().parts.every(p => !!p.at)]);
const inv = A({ action: 'getState' }).state.inventory.filter(i => i.location === 'wh_mad');
const q = b => (inv.find(i => i.bookId === b) || {}).qty || 0;
t.push(['every book is on the Madurai shelf', q(B1) === 10 && q(B2) === 6]);

let bad = 0;
t.forEach(([what, pass]) => { if (!pass) bad++; console.log((pass ? 'PASS ' : 'FAIL ') + what); });
console.log(bad ? bad + ' failed' : 'all ' + t.length + ' passed');
process.exit(bad ? 1 : 0);
