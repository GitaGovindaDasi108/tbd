# b690: Reconcile uses the Pre-Settings by itself

Gita, 29 Dec 2026, 1:36 PM IST: "The reconcile button should use the presents for sending and eceviing when it's used."

- [ ] 🧮 Reconcile at an event that uses the region's Pre-Settings opens with their warehouse (or sub-warehouse) chosen and the count ready. No press on Return to Warehouse first.
- [ ] After the count it goes past the couriers page: the courier and receiver are filled in, shown on Confirm, with ✎ Edit.
- [ ] Count again's Return to Warehouse also goes to the Pre-Settings' warehouse.
- Transfer to Next Event is still one press away and asks its own courier (her rule: never event to event). An event with its own settings, or a region with nothing set, asks as before.
- [ ] Transfer and Reconcile no longer say "add shipping and receiving information" when the Pre-Settings already have both.

Test: test/browser-preset682.js. Not tried on a real phone.
