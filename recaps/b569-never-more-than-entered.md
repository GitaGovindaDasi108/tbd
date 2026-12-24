# b569: Never more copies than were entered (live)

Gita, 24 Dec 12:09 PM IST: "when stock is added with a publishing price - the total count of books should NEVER go above what was entered. Please go through all of our functionality and ensure that nothing within it can ever create this outcome again."

Every action that changes a book count now passes one check before it is saved. The total of a title (shelves, on the way, and sold) goes up only by entering stock. If anything else would raise it, nothing is saved and the app says why.

Titles entered with a printing cost (today Seasons and Adventures, English):
- [ ] Deliver a pre-order: "Delivered from outside the system" is gone. Choose the shelf it came from.
- [ ] Pre-order spreadsheet: marked handed over while the region's warehouse has none, it waits as a pre-order. It is delivered by itself once a copy is there.
- [ ] Reconcile: a count above what was entered is not accepted. The extra waits until its extra sale is found, and "None of these" is refused.

All titles:
- [ ] Editing a sale to a place, or a title, with no copy there is refused.
- [ ] Editing a pre-order already delivered from outside leaves every shelf as it was.
- [ ] A copy handed over for a pre-order can't be put back by undoing only its line in the stock log. Delete the sale instead.
- [ ] The same Add Stock sent twice by a phone that was offline is entered once.
- [ ] If a save fails halfway, all of it is put back.

Other titles can still be delivered from outside the system, and a higher count accepted in Reconcile, as before.
No existing count was changed.

Manual step: merge, then hard-refresh the live app.

Tests: test/nevermore569.js (each gap, then 1,500 changes at random with undo and redo, counting every copy after each), test/browser-nevermore569.js (computer, iPhone and Android sizes). Everyday actions tried on a private copy of the live records: 0 to 3 more rows read each, at most 1 more written. Not tried on a real phone.
