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
- [ ] Left out by mistake, or wanted after all: Sales Log › Edit of that sale has the box, unticked. Tick it, Save changes: added as a gift, off the shelf, the price the same.
- [ ] Pre-orders: the box comes ticked in Pre-order and Multiple Book Sale. The Adventures waits with the Big Book; no stock leaves yet.
- [ ] Deliver (app and spreadsheet pre-orders): the box again, ticked, in the payment window or on its own when nothing is owed. Untick it and only the Big Book is given.
- Not for: a Big Book that is itself a gift, an exhibition copy, a pre-order another region will fulfill.
- Rows written: one sale row and one shelf row for each free copy; the pre-set is one cell.
- Tests: freeadv741 (66, real server code), browser-freeadv741 (iPhone 390 and 320, Android 360, desktop, and live unchanged); run-all: the same
  27 problems as main; the 2 more it showed were one fixed in this build (delivered339) and one that passes when run again (appup483).
- Not tested on a real phone.
