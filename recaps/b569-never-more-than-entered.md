# b569: Books with a printing cost: never more copies than were entered (live)

Gita, 24 Dec 12:09 PM IST: "when stock is added with a publishing price - the total count of books should NEVER go above what was entered. Please go through all of our functionality and ensure that nothing within it can ever create this outcome again."

Gita, 24 Dec 1:06 PM IST: "Right now, we only need these protections for books with publishing costs. ... For books without attached printing costs, we don't need these protections, as sometimes things aren't yet within the sysem."

Only for titles with a known printing cost (today Seasons and Adventures, English). A title is protected from the moment a printing cost is attached to its stock, with nothing to switch on:
- [ ] One check behind every action: the total (shelves, on the way, and sold) goes up only by entering stock. If anything else would raise it, nothing is saved and the app says why.
- [ ] Deliver a pre-order: "Delivered from outside the system" is gone. Choose the shelf it came from.
- [ ] Pre-order spreadsheet: marked handed over while the region's warehouse has none, it waits as a pre-order. It is delivered by itself once a copy is there.
- [ ] Reconcile: a count above what was entered is not accepted. The extra waits until its extra sale is found, and "None of these" is refused.
- [ ] Editing a sale to a place, or a title, with no copy there is refused.
- [ ] A copy handed over for a pre-order can't be put back by undoing only its line in the stock log. Delete the sale instead.
- [ ] Correct Contents: adding more to a batch than its shelf has is refused.

For all titles (these refuse nothing):
- [ ] The same Add Stock sent twice by a phone that was offline is entered once.
- [ ] If a save fails halfway, all of it is put back.
- [ ] Editing a pre-order already delivered leaves every shelf as it was, and Correct Contents uses the shelf the batch was sent from.

Every other title: none of these new refusals. The app's older limits (selling or transferring more than a shelf shows) are as before, for every title.
No existing count was changed.

Manual step: merge, then hard-refresh the live app.

Tests: test/nevermore569.js (each gap, then 1,500 changes at random with undo and redo, counting every copy after each), test/browser-nevermore569.js (computer, iPhone and Android sizes). Everyday actions tried on a private copy of the live records: 0 to 3 more rows read each, at most 1 more written. Not tried on a real phone.
