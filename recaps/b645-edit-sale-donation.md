# b645: editing a sale to a higher amount offers the donation box (practice)

Gita, 27 Dec 2026, 7:23 PM IST: "When I edit a sale and put in a higher number, the donation protocol should fire."

- [ ] Practice › Sales Log › Edit on a one-book sale: raise the amount above the price and above what the sale held, and
      "Count the extra as a donation" appears, as on a new sale. Saving keeps the sale at the book's price and adds the extra as
      its own Donation with the buyer's name. With Ship to the buyer ticked it counts as "Shipping paid by buyers" instead.
- [ ] Opening an edit and saving without raising the amount adds nothing. Live is unchanged.

Not covered: a sale with change owed, and books sold together (their Edit already had the box).
Rows written: one more (the donation row) only when the extra is counted.
Tests: browser run at 390 and 1400 (practice) and 390 (live), test/extradon371.js, workergolden, auth, bridge, readkey, buildtag.
Not tested on a real iPhone or Android phone.
