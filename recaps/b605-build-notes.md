# b605: Build Notes round (26 Dec 2026)

From Gita's "Build my build notes" (26 Dec, 4:44 PM IST) and her messages in the thread that afternoon.

## Live
- **Rasika**: the central cash holder is called Rasika wherever the app said "Global Coordinator", and in Activity Log and report lines ("Global bank" before). `GC_NAME` in index.html, `bankLabel_` and the region cash list in Code.gs.
- **Only admins set Event Leads**: Season and Regional Leads can no longer give or change the Event Lead role (`GIVES` in server/src/people.js). App Developers and Universal still can.
- **Cash before closing**: an event is not closed (by hand or by itself) until its cash has been moved to Rasika in Track Cash. Cash moved first to the regional warehouse counts once the warehouse has passed it on. `eventCashNotGiven_` in Code.gs; cash moves now trigger the auto-close check (core.js `AUTO_ACTS`).
- **Region bar**: at a region, the bar no longer says "The warehouse's money still needs counting" because of its events' counts. It says so only once the warehouse itself has been counted.
- **Reconcile for the inventory team** (live note): at an event not yet counted, Reconcile opens the Transfer screen as "Reconcile <event>":
  - two buttons first: Transfer to Next Event (pick the event) and Return to Warehouse (filled in)
  - the event is the origin, and Books Need to Travel and Loose Books are ticked
  - the table is Records / Counted / Diff; a count that is off shows Gita's "COUNT AGAIN" message
  - then the courier page, then Check and Confirm with **Submit for Review**
  - the last message: "“NAME” has received your reconciliation data. Thank you!" (NAME is the person in charge of reconciling)
  - someone who counts the money too gets four pages: Transfer 1, Transfer 2, Money, Confirm. Nothing is saved until Submit.
  - Money-only people, the person in charge (money only), warehouses and places already counted keep the earlier Reconcile screens.

## Practice
- **Edit reconciliation** (instead of the Redo button): a counted event's Reconcile has ✏️ Edit reconciliation. It takes back the count and the books sent with it, as the Activity Log's Delete would, and opens Reconcile again with the counts filled in.

## Folded in
- b605 (other thread): last year's Big Books filled in by Claude, in practice (read-only key gains one practice-only write, "lastyear-list").
- b606 (other thread): live pre-order sheet check only when something changed; payment QR pictures downloaded once and smaller. Manual step: Delhi (Book Tour '27) › Digital Payment QRs › Manage codes › Save, once.

## Tests
- test/b605.js (11), test/people.js, test/pplroles567.js, test/actlog573.js updated; browser-negstock595 and browser-recongroup600 now test the older Reconcile screens with the new flow off.
