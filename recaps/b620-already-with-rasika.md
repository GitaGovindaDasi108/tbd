# b620: "Already with Rasika" on a cash sale or donation (practice only)

Gita, 27 Dec 2026, 9:14 AM IST: "Sometimes I log a sale or donation on behalf of Rasika, there needs to be an option in
specialized sales when cash is selected that says, "Already with Rasika"" and "It should only fire when cash is selected.
It should be toward the bottom of the protcol, underneath things like pending payment, etc."

- [ ] Sell › Specialized Sales, and + Multiple Book Sale › Specialized Sales: a tick box "Already with Rasika", below
      Change we owe and above Comments. It shows only when Cash is chosen, and not for Payment Pending.
- [ ] Record donation: the same tick box, above Comments.
- [ ] Ticked, the sale stays at its event and its cash is under Rasika Siromani in the Cash Tracker, from that event.
- [ ] Reconcile does not ask for that cash, and it is not in anyone's own cash.
- [ ] A mixed payment: only its cash part goes to Rasika.
- [ ] Edit shows the tick and can change it. Editing the amount or the event, deleting, ↶ and ↷ take the cash along.
- [ ] Leads and above have it; a Seller does not.

Going live: `RK_ON = true` in index.html. Rows written: one more for each currency of such a sale, none for other sales.

Tests: test/withrasika620.js, test/browser-withrasika620.js (320, 360, 390 and 1280 wide).
