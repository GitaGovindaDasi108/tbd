# b613: Discount in Multiple Book Sale, 26 Dec 2026

Live once merged (practice too). It works as the single book sale's Discount does.

- [ ] **Recording it**: + Multiple Book Sale, choose the books, enter what was paid. When it is less than the full price, open Specialized Sales: Payment status shows a fourth button, **Discount**. Press it and the difference is filled in: "Price 6,450 ₹ − discount 450 ₹ = paid 6,000 ₹."
- [ ] **One discount for the whole sale**, not per title. It is shared over the books by price behind the scenes, so each title's money still adds up.
- [ ] **Changing the books or the amount**: the discount follows the new difference. At full price it goes away.
- [ ] **Several payments**: works when they are all in one currency. A gift, a partial and a pending payment have no discount.
- [ ] **Sales Log**: the sale shows the green "₹600.00 discount" badge, like a single sale.
- [ ] **Edit**: opens on Discount with its amount, which can be changed or taken off. ↶ and ↷ bring it back and forth.
- No extra rows are written to the server: the discount is kept on the sale's own rows.
- Manual step: merge, then hard-refresh.
- Tests: test/multidisc613.js and test/browser-b613.js (iPhone, Android and desktop sizes, rupees and dong). Not tried on a real phone. In test/run-all.js, 21 scripts fail; the same 21 fail on main without this change.
