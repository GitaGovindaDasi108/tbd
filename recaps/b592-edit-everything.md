# b592: Edit on everything in the Activity Log (practice), 26 Dec 2026

Gita, 6:16 AM IST: "Edit should be for everythign in acitivy log" (and earlier: "have the edit button take the user to the protocol").

- [ ] ✏️ Edit is on every entry whose record is still there. It goes to that record's place and opens the screen where it is edited:
  - a sale or bundle: its Edit;
  - a batch in transit: Edit Batch in Transit; an arrived batch: Shipment details;
  - an expense or cost: Finance's expense form;
  - an event, region, sub-warehouse or season: its Edit window;
  - titles: Titles & Sections; cash: Cash Tracking; people: App Access;
  - a count: Reconcile; help requests, Build Notes, labels: their windows;
  - transfers and Add Stock: their forms filled in (b590/b591).
- [ ] An entry from another season (or Global Level) switches there first.
- No Edit where nothing is left to edit: deletions (Delete puts them back), undo lines, settings like menu order, preferences and payment-type setup, bundle edits from before records were kept, and records deleted since.
- Server: activityList_ adds `tgt` (the record changed, read from the entry's undo and journal; nothing written).
- Tests: test/b592.js (6 checks). Practice data: 713 of 1,114 entries have Edit, and each kind tried opened its window. Gate and browser tests pass. Not tried on a real phone.
