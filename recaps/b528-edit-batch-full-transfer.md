# b528: Edit a batch in transit with the full Transfer Stock (LIVE)

Gita, 21 Dec 2026 9:50 PM IST: "When I edit a shipment in transit, just take me back to the full transfer protocol ... Let me edit every aspect, have everything already filled in, let me be able to go back and forth between the fields. Build this ASAP, send it to live."

- [x] Books in Transit › Edit Details opens "Edit Batch in Transit": the full Transfer Existing Stock with From, To, Books Need to Travel, every title and number (off the shelves or sub-warehouses they left), courier type, couriers and what each carries, receivers, tracking, expected arrival and note filled in. Its books count as back where they came from.
- [x] Save and Continue / Back move between the two pages and keep everything typed.
- [x] Transfer sends it again in one step (server reshipShipment): the books go back to their shelves and the new transfer is made, under the same batch id, so its shipping cost, sender and watchers stay with it. Choosing Books Arrive Immediately moves them straight onto the shelf. Everything is checked first; nothing changes unless all of it can.
- [x] One ↶ in the Activity Log puts the old batch back ("Changed a batch in transit: now 90 books (Adventures (English) ×90) in transit to Mumbai …").
- [x] The shipping cost question is not asked again (the recorded cost stays; change it in Expenses).
- Kept the short Edit Details for batches from outside the system, Not Arrived Yet batches and batches partly arrived.

Checked: live copy in the harness at 1400px and 390px: a shipping-company batch (100 → 90, new tracking, 10 back at Delhi Warehouse (Global)), ↶ restores it; a two-courier batch from a sub-warehouse round-trips couriers, carried counts, receivers, date and note. run-all and browser-transit pass.
