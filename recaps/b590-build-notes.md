# b590: Build Notes round, 26 Dec 2026

From Gita's "build my build notes" (26 Dec, 12:10 AM IST): three new live Build Notes. The rest were built in PR 328.

- [ ] **Live: filter lists have no Done button** (bnmy38d9v1g6z5). Sales Log (Books, Status, Payment), Finance › Expenses, and Dollars Received: each tick already filters at once; Clear stays, and a tap anywhere else closes the list.
- [ ] **Practice: reconcile several payment types together** (bnmy3c1haxkurk). Reconcile › Money › 🔗 Reconcile several together: tick e.g. Lakshmi Devi, Kubera and Ganesha. They become one line with their records added up, one Counted box and one 📷 for the shared statement. Each type is still saved under its own name; any difference is put on the first one. "Separate them" undoes it. Remembered for the region on this device.
- [ ] **Practice: Activity Log by place, and Edit** (bnmy3c819o996v, Madhu Krishna). A Place drop-down above the list: Everywhere, or one warehouse, sub-warehouse or event. ✏️ Edit on a transfer opens Transfer Stock filled in (Gita: "take the user to the protocol"); pressing Transfer replaces the old entry in one step. The old entry stays, marked undone; if the new transfer is refused, nothing changes.
- Not built yet: Edit for Add Stock and for batches in transit (batches already have their own Edit).
- Tests: test/b590.js (10 checks, editing a transfer). Gate: workergolden, auth, bridge, readkey, buildtag 0 FAIL. Browser: buttons558, golive584 (537/537), xfandroid557, reconextra569, combo568 pass.
