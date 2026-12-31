# b730: Book Tour '26 straight from Tour Totals (practice)

Gita, 31 Dec 2026, 10:26 AM IST: "Just the regions with their total counts, and the seasons with it's final count. You can separate regions
into "temples" and "Corporate". "Tour Totals" is the absolute truth and the app should reflect this spreadsheet's findings." 10:27 AM: "like
we did barcelona and madrid".

Practice only (App Developers), as b727. The figures are not in this repository (it is public); sent once after the merge:
`TBS_URL=https://tbs-practice.gitagovinda.workers.dev/ TBS_READ_KEY=dummy sh server/read-live.sh past <file outside the repo>`

- [ ] Book Tour '26 holds seven regions (GEV on its own, as in the sheet) and no events. It replaces the event-by-event records.
- [ ] Each region has Temples, and Corporate where the sheet has it, as sub-regions: in the place picker, in Collections by Region.
- [ ] Sales Log: one line a title with its count, one line a payment type with its money ("Money for books").
- [ ] Every total equals the sheet's: books by title, Adventures sold and given, each payment type, collections, costs, and dollars at the
      sheet's own two rates.
- [ ] Still to look at only, in 2026 only, and nothing in stock, cash, To Dos or pending. ↶ takes it back whole.

How: an event with `sub:true` in the file becomes "<name> (warehouse)" in a sub-region, as Barcelona is (subWarehouse, index.html); title
`*` is money for books, no payment is only a count; `fx` is the sheet's rate, so no rate is fetched.
Tests: test/past730.js, test/past727.js, test/browser-past727.js (made-up figures).
