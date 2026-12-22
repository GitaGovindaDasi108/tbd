# b543: Build Notes round 17 (practice, BN17_ON = PRACTICE_NEW)

Folded into the same PR as b542 (no "In transit (sent)" at the sending place).

- [ ] First page of any form has only Cancel, no ‹ Back. Edit Batch in Transit (Transfer) showed a ‹ Back on page 1 that did nothing; it is gone (the books-going-back list was being read as a way back). Add Stock, Multiple Destinations, Reconcile already started with Cancel only.
- [ ] Add Stock › ＋ Multiple Destinations: with shipping reimbursement, after the last destination page "Next ›" opens the reimbursement form for each destination that asked for it, then Review (each with ✎ Edit), then Submit. The reimbursements are sent first and name the batch/entry they pay for; the end screen lists each place and each reimbursement.
- [ ] Add Stock › Multiple Destinations page 1, shipping reimbursement Yes: hint "Click “Next.” Reimbursement information will be collected after shipment information is entered."
- [ ] "These books are a new printing" and "I don't know the printing cost yet" (and the amount/currency) carry over from Add Stock into Multiple Destinations.
- [ ] Single shipping cost: the "Shipping: one cost for every destination…" note no longer shows on the destination pages.
- [ ] Stock cards at a warehouse: "In transit: N" stays beside the stock number; "Expected: N" sits underneath "In stock" (list and card view, phone and desktop).

Tests: buildtag, bnote492, boxstd474, transfer463, undoown539 pass. Browser tests fail only where main fails (transfer 4, addstock 1, bnote492 2). New: Add Stock multi flow end to end at 1100 and 390 (no overflow, no errors).

## Fragment notes (Gita, 22 Dec 12:11 PM IST)
- [ ] Notes that are only leftover fragments (saved after the text was deleted) are moved to Deleted by the build, once (new `DELETED_BY_CLAUDE_` list in Code.gs, beside `BUILT_BY_CLAUDE_`). This build: "I do need the". She can still bring one back from Deleted. Tested: one write per note, none on later reads.
