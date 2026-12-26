# b590: Build Notes round, 26 Dec 2026

From Gita's "build my build notes" (26 Dec, 12:10 AM IST): three new live Build Notes. The rest were built in PR 328.

- [ ] **Live: filter lists have no Done button** (bnmy38d9v1g6z5). Sales Log (Books, Status, Payment), Finance › Expenses, and Dollars Received: each tick already filters at once; Clear stays, and a tap anywhere else closes the list.
- [ ] **Practice: reconcile several payment types together** (bnmy3c1haxkurk). Reconcile › Money › 🔗 Reconcile several together: tick e.g. Lakshmi Devi, Kubera and Ganesha. They become one line with their records added up, one Counted box and one 📷 for the shared statement. Each type is still saved under its own name; any difference is put on the first one. "Separate them" undoes it. Remembered for the region on this device.
- [ ] **Practice: Activity Log by place, and Edit** (bnmy3c819o996v, Madhu Krishna). A Place drop-down above the list: Everywhere, or one warehouse, sub-warehouse or event. ✏️ Edit on a transfer opens Transfer Stock filled in (Gita: "take the user to the protocol"); pressing Transfer replaces the old entry in one step. The old entry stays, marked undone; if the new transfer is refused, nothing changes.
- Not built yet: Edit for Add Stock and for batches in transit (batches already have their own Edit).
- Tests: test/b590.js (10 checks, editing a transfer). Gate: workergolden, auth, bridge, readkey, buildtag 0 FAIL. Browser: buttons558, golive584 (537/537), xfandroid557, reconextra569, combo568 pass.

## b591 (same PR), 26 Dec, 5:46 AM IST onward

Gita: "Yes fix sales log filter. Please make this for add stock as well." Also her new live Build Note.

- [ ] **Live: the Sales Log filter list stays on the screen on a phone.** It used to hang off the left edge; now it slides over to fit (`lfKeepOnScreen`). Checked at 390, 360 and 1400 widths for Books, Status and Payment.
- [ ] **Practice: ✏️ Edit on an Add Stock entry** (Activity Log). It opens Add Stock filled in: Coming From, the printing cost, the shipping cost, the destination, each title's number and the note. Its copies count as not added yet. Saving replaces the old entry in one step (`adjustStockBulk` with `replaces`). Offered only for Add Stock that put copies straight on one shelf. Batches in transit keep their own Edit.
- [ ] **Edits keep their costs.** For Add Stock and for transfers, the printing and shipping costs move to the new entry (server `replaceEntry_`). The form shows them, so they can be changed there. Before this, editing a transfer would have dropped its shipping cost.
- [ ] **Practice: Sales Screen** (live Build Note bnmy3cds75q84j). The My cash box is always shown, and the Sales Log lists only your own sales. ↩ Full Screen shows everyone's again.
- Server fix: an entry made while a printing cost was tied to movements could lose its movements ("Stock changed", no Delete). The log now keeps movements written early in the same change.
- Practice note "Sometimes when I save thing" is a fragment, so it moves to Deleted.
- Tests: test/b591.js (14 checks). Gate: workergolden all identical; auth, bridge, readkey, buildtag, b587, b588, b590, nevermore569, actlog573 0 FAIL. Browser: buttons558, golive584 (537/537), xfandroid557, reconextra569, combo568 pass.
