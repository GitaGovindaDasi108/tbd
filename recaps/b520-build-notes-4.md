# b520: Build Notes round 4, 11 features live, pre-order sheet back end only

Folds in PR 270 (b519 Developer Override in View as, practice).

## Live (b520)
- Pushed live (Gita, 21 Dec 11:39 AM IST, "1 4 5 6 7 8 9 10 11 12 13 live"): Contacts "Did you mean…?" and auto-capitals (CT_MEAN_ON), Transfer Stock in the Books menu (XF_MENU_ON), ＋ To Do in the header (TOP_TODO_ON), merging a contact fills a missing profile number (CT_MERGE_PHONE_ON), boxes fill the gaps (MASONRY_ON), unfinished work kept and lighter photos (LOWMEM_ON), b518 round 3 (BN3_ON: name/WhatsApp boxes, even gaps, shorter title cards, drag windows), Emergency sales link gone (EMLINK_OFF, server emLinkOff on live too).
- Still practice: Multiple Destinations, Page N of M, View as, Arrange, Build Notes, Practice/Training spaces.
- Pre-order sheets back end only: live connects the known sheet (PO_FEEDS_) by itself, as practice did (core.js poFeedRun). The menu item was already hidden.
- Permissions: the "Emergency sales links" row is gone (people.js).
- Fix: b518's two-row title cards no longer apply in list view.

## Practice (BN4_ON = PRACTICE_NEW, html.bn4)
- 📝 Build Notes stay while viewing as someone; notes read and saved as you (va:null).
- Drop-downs and plain boxes with no style get the low-profile edge (no black browser border).
- A Global Level sub-warehouse shows its own name when chosen (placeLabel).
- Multiple Destinations: "Page N of M" in the title bar; review page one item per line (howRows).
- ＋ buttons never move the screen (capture-click guard keeps window and window-body scroll).
- A window floating over the page (Build Notes, a moved window): typing no longer scrolls the page underneath.
- List view: title lines 38px, 5px apart, language names above their first line.
- App Access one-line rows: 🎓 Training tag for anyone with a Training only role.
- Transfer Stock › ＋ Multiple Destinations (also from Reconcile, its counts as Destination 1): From, destinations, a page each (books off From's shelf with "N on the shelf", Immediately or Travel, couriers, receivers, shipping cost), review, submit (transferMulti or sendShipment per destination).
- Expenses: Amount gets the room; the currency box is 96px.

## Tests
- run-all: all clear (test/people.js now expects no emergency link).
- browser-b493 (66), browser-b516 (19) updated and passing; b519, b510, bnote492, drag, transfer, viewas417, override519, hq475, fold, addstock, b482, b485, b489, b490, b497, b494, b508 pass.
- browser-expenses, recon360, recon373 and 39 older browser tests fail the same way on main (8 compared line by line). About 70 browser tests were not run (time).
