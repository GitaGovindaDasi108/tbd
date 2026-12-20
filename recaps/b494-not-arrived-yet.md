# b494: Not Arrived Yet (books added as "already there" that are really still in transit)

Gita, 20 Dec 2026 (thread "Mark arrived stock as in transit"). Place chosen on a card: a new item in Advanced.

## Practice only
- [ ] **Advanced › 🚚 Not Arrived Yet**, next to − Subtract Stock, wherever Add Stock is offered (every level, Global Level included; Delhi Warehouse (Global) opens first there).
- [ ] Pick **Where**, then **Which Add Stock entry?** (searchable list of every Add Stock entry that put copies straight on that shelf, newest first: date, note such as "From Publisher - Harper Collins", copies).
- [ ] Table per title: **Added** (by that entry), **Not arrived** (type how many), **On shelf** (what stays). At most what the entry added, less anything already marked from it, and no more than is on the shelf.
- [ ] Courier as in Add Stock's "Not there yet": Devotee (name, WhatsApp, expected arrival) or Shipping Company (tracking, website, expected arrival), receiving devotee, note.
- [ ] **Mark in transit**: those copies leave the shelf and show in Books in Transit as "Publisher - Harper Collins → (that place)", until someone marks them arrived; then they are back on the shelf.
- [ ] The original Add Stock entry is never changed or deleted, so its printing or shipping cost keeps its split over all the copies it added (tested: cost per copy is the same before, during and after).
- [ ] Activity Log: "Marked 50 books as not arrived yet (…): back in transit to …". Undo ↶ puts them back on the shelf.
- [ ] The live server refuses it until Gita makes it live.

## Rows written (Cloudflare)
- One batch row, one movement row and two stock rows per title, one Activity Log row. Nothing is rewritten.

## Not done / found
- On a phone, a count of 6 or more digits (123,456) in the Added column runs under the input box; up to 5 digits (99,999) fits. Subtract Stock already does the same. Gita chose "Leave as is" (20 Dec) when told 6 digits fit; corrected in the thread afterwards.

## Manual steps
- Merge the PR, then hard-refresh practice.

## Tests
- test/notarrived493.js (10 checks): marks 50, 450 stay, entry untouched, Activity Log, caps, other places refused, arrival, undo.
- test/notarrivedcost493.js (5, real server): live refuses, printing still counts 500 copies, cost per copy unchanged.
- test/browser-b494.js at 390 px and 1150 px, practice and live: menu item only in practice, window, cap message, save, Books in Transit label, nothing spills (checked with a 5-digit count, 99,999).
- node test/run-all.js: all pass except appup483's row count check, which is flaky on main too.
- Not tested on a real phone.
