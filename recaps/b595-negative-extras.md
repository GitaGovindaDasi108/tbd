# b595: extra books show as negative stock (live), 26 Dec 2026

Gita, 8:15 AM IST: "reconcile, when there is an extra book logged in the system, it needs to appear as a negative number in the stock (so that when we fix the transaction we don't have to do anything extra using extra functionality.)" 8:19 AM IST: "actually, push it straight to live".

- [ ] Reconcile › Return to Warehouse (or the next event): counted 7, records 5: Current 5, Transfer 7, Updated -2.
- [ ] Event Inventory shows -2 in stock (red), on cards and in list view. The region's "At events" and "Total stock" include it.
- [ ] Sales Log › Delete (or Edit to another title or place) on the wrong sale: -1, then 0. The 🔔 note counts down and goes by itself.
- [ ] The "Delete extra sale" button is gone from the 🔔 and Reconcile, except on extras counted before b595.
- If no sale was wrong (copies never entered): Add Stock at the event settles it.
- Saved with the books still at the event: stock stays at what the records say, the extra is listed.
- One row is written per correction; none on the shelf at the count (before: one shelf row and one movement a title).
- Server: MINUS_ rows in _recon, reconSpare_, reconSettle_; addQty_ may go below 0 only by the open extra.
- Tests: test/negstock595.js (34), test/browser-negstock595.js (iPhone, Android, desktop sizes). Not tried on a real phone.
- Folded in: PR 333 (b594), Payment QRs open one at a time, live.
