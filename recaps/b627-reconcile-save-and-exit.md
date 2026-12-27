# b627: Save and Exit in Reconcile (practice only)

Gita, 27 Dec 2026, 11:50 AM IST: "We need a save option for reconcilation from a lead/admin screen (where we get all three
options of inventory, cash and GPAY.) Save and exit option."

- [ ] Reconcile, for whoever does the books, the cash and the digital payments of a place: Save and Exit beside Next on every
      page (Books, Couriers, Money, Confirm), at events and warehouses.
- [ ] Nothing is counted, moved or submitted by it. The bar on the page says "Reconcile saved, not finished".
- [ ] Reconcile opens again on the page it was left, filled in, on any device that person signs in on. Only they see it.
- [ ] If anything was sold there since, it says how many sales, to check the counts again.
- [ ] Start over clears it. Submit clears it. Cancel leaves it as it was last saved.
- [ ] Someone who does only one part does not have the button.

Not kept: the reimbursement form for shipping costs (it opens after the couriers page and has no Save and Exit).
Rows written: one a save. Going live: `RC_DRAFT_ON = true` in index.html.

Tests: test/browser-rcsave627.js (320, 360, 390 and 1280 wide). Chromium at phone sizes, not real phones.
