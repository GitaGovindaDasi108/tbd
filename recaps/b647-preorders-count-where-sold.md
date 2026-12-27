# b647: a delivered spreadsheet pre-order counts where it was sold (live)

Gita, 27 Dec 2026, 9:14 PM IST: "Please change this for Rohini and moving forward. The sale should be counted at the location where it was sold."

- [ ] Any event › To Do › Deliver on a spreadsheet pre-order: the sale and its money are now that event's (totals, Sales Log,
      Sales by Seller, cash, Reconcile), not its city's warehouse. Delivered from the region's or season's page off an event's
      shelf, it is that event's too. The region's total is the same as before.
- [ ] 🛒 Sales Screen: it is in My sales, Team sales and, if paid in cash, My cash of whoever delivered it.
- [ ] Sales Log: listed at the time it was delivered, not the day it was ordered. Its drop-down names the shelf the book came off.
- [ ] Rohini: the pre-order delivered on 27 Dec at 9:03 PM IST is counted there. One line in the Activity Log; ↶ takes it back.
- [ ] ↶ on a delivery puts the pre-order back at its city, waiting, with its order date.

Unchanged: spreadsheet pre-orders delivered at other events before this build; ordinary pre-orders; ones marked handed over in
the spreadsheet itself (nobody is known, so they stay the city's). A later change of city in the sheet no longer moves a sold one.
Sellers now have Edit and Delete on the ones sold at their event, as on any sale there.

Manual step: merge, wait a minute or two for the server, hard-refresh live.
Rows written: a delivery writes the same rows as before. The Rohini correction is 3 rows, once.
Tests: test/b647.js, test/browser-posell566.js (320, 360, 390, 1280). Not tried on a real iPhone or Android phone.
