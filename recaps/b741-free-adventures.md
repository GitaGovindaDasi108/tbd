# b741: a free Adventures with every Big Book sold (1 Jan 2027, practice)

Practice only, App Developers (FREE_ADV_ON in index.html, setFreeAdv_ in practiceRules, core.js). Nothing changes in live.

- [ ] The pre-set: Location Admin › Pre-Settings › Free Adventures, "Give a free Adventures with every Big Book sold", with the title to give.
  At a region its events and sub-warehouses follow it; an event can turn it off or choose another title. Saved at once; leads and admins.
- [ ] Record sale of a Big Book: "Free Adventures with this Big Book" comes ticked. Untick it and only the Big Book is recorded.
- [ ] Multiple Book Sale: the same box, one for each Big Book bought; the number can be lowered.
- [ ] Taken off later: Sales Log › Edit, untick, Save changes. The Adventures goes back on the shelf; the payment stays as it was. Ticking it again gives it.
- [ ] Cost: the Big Book keeps the whole price. The Adventures is counted as a gift (+1 gift), never as money.
- [ ] Sales Log reads "Sri Radha (English) + Free Adventures"; the details say "(free)", the receipt "Gift".
- [ ] None in stock: the box comes unticked and says so, and the Big Book still sells.
- Not for: a pre-order, a Big Book that is itself a gift, an exhibition copy.
- A single sale recorded without the free Adventures has no box in Edit; one recorded with it, or a Multiple Book Sale, does.
- Rows written: one sale row and one shelf row for each free copy; the pre-set is one cell.
- Tests: freeadv741 (35, real server code), browser-freeadv741 (iPhone 390 and 320, Android 360, desktop, and live unchanged); run-all: the same
  27 problems as main without this change.
- Not tested on a real phone.
