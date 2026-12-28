# b676: shipping, donation and discount boxes always come up

Gita, 28 Dec 2026, 6:29 PM IST: "When you do payment pending, you lose the buyer pays shipping option where it shows up as the sale +
shipping. Also. These kinds of functions. Donations, Discount, Sales + Shipping - these should always fire when it is their time to
fire, even when something is being edited." And 6:31 PM IST: "When I change information, only the information I changed is updated.
Nothing else is duplicated, recreated, or deleted. Just what changes, changes."

Practice (as Ship to the buyer is)
- [ ] Sell › Ship to the buyer, 2,800 for a 2,500 book, Payment Pending: the shipping box stays, "Books 2,500 + shipping 300 =
      expected 2,800". The Sales Log and To Do read "2,500 ₹ + 300 ₹ shipping". Paid marks both. Partial Payment too.
- [ ] Edit a sale: the donation or shipping box comes up with every payment status.
- [ ] Add or take off a book in a Multiple Book Sale with shipping: the shipping stays on top of the new price.

Live and practice
- [ ] Payment Pending above the price: the donation box stays. Below the price: "Count the difference as a discount", ticked.
- [ ] Partial Payment: both are offered, not ticked (a balance typed too low looks the same). Shipping is ticked.
- [ ] Edit a Multiple Book Sale: a book that stays keeps its own record (it was deleted and made again); its exact time, and change
      we owe, stay (both used to be lost).
- [ ] A sale already over or under its price: Edit offers the box, not ticked, until the money is changed.
- [ ] Several payments, then Payment Pending: the expected amount is their total. Books added while pending raise it.
- [ ] A discount on a pre-order another region delivers is saved (it was dropped).
- [ ] Payment Pending hides the payment type but keeps its space, so the buttons stay still (from "Stop screens jumping on phones").
- Stock rule: undoing "copies missing" after they were found again could take a printed title above what was entered. Refused now.

Server (Code.gs): doEditBundle edits in place, bundleSplit_ shares the payment, extraDon_ with a pending payment. Fewer rows written.
Tests: test/b676.js (17), test/browser-b676.js (90 each at 360, 390 and 1280), browser-still675, b613, disc416, saleship633 (390).
The full list has the same 24 problems as main. Not tried on a real iPhone or Android phone.

After the merge (Gita, 28 Dec, 7:02 PM IST: "Yes to turning that feature live."): the donation box in Edit of a single sale is live.
- [ ] LIVE › Edit a sale, type more than the price: "Count the extra as a donation". Saved as one box in the Sales Log; one ↶ takes it back.
